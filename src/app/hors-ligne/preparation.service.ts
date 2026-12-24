import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, firstValueFrom, of, timeout } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { Permission } from '../interfaces/permission.model';
import { jetonWeb } from '../service/session-web';
import { aujourdhui } from '../service/soins.service';
import { EN_SILENCE } from './hors-ligne.interceptor';
import { HorlogeService } from './horloge.service';
import { HorsLigneService, utilisateurDuJeton } from './hors-ligne.service';

const PAUSE_MS = 30 * 60_000;
/** Au plus tant de fiches ouvertes d'avance : un poste de clinique n'a pas à recopier toute la base. */
const FICHES_MAX = 25;

/**
 * Prépare le poste à une coupure : toutes les trente minutes, il relit en silence ce dont ce métier aura besoin (file du jour,
 * motifs, médicaments, plans de soins, dettes en caisse…). Le service worker en garde la copie. Rien si l'appareil économise ses données.
 */
@Injectable({providedIn: 'root'})
export class PreparationService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly hl = inject(HorsLigneService);
  private readonly horloge = inject(HorlogeService);
  readonly preparee = signal<Date | null>(null);
  private enCours = false;
  private faitePour = '';
  private faiteLe = 0;

  async preparer(): Promise<void> {
    const compte = utilisateurDuJeton();
    if (this.enCours || !compte || !jetonWeb() || !this.hl.enLigne() || typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return;
    if ((navigator as {connection?: {saveData?: boolean}}).connection?.saveData) return;
    if (this.faitePour === compte && Date.now() - this.faiteLe < PAUSE_MS) return;
    this.enCours = true;
    try {
      const a = (p: Permission) => this.auth.hasPermission(p), jour = aujourdhui();
      const adresses: string[] = ['/api/tableau-de-bord/a-traiter'];
      this.horloge.regler((await this.lire<{fuseauHoraire?: string}>('/api/structure'))?.fuseauHoraire);
      const fileDuJour = '/api/receptionniste/ticket/page?q=&page=0&taille=25&etat=&periode=jour&ordre=recent';
      if (a('ACCUEIL.READ')) adresses.push(fileDuJour, '/api/receptionniste/ticket/page?q=&page=0&taille=25&etat=ATTENTE&periode=jour&ordre=ancien',
        '/api/receptionniste/ticket/compteurs?periode=jour');
      if (a('ACCUEIL.CREATE')) adresses.push('/api/receptionniste/motifconsultation/afficherTous', '/api/personnel/medecins?sagesFemmes=false');
      if (a('CONSULTATIONS.READ')) adresses.push('/api/medecin/Consultation/page?q=&page=0&taille=25');
      if (a('PRESCRIPTIONS.CREATE')) adresses.push('/api/medecin/prescriptions/medicaments', '/api/medecin/prescriptions/page?q=&page=0&taille=25');
      if (a('LABORATOIRE.CREATE')) adresses.push('/api/laborantin/type-analyses/AfficherTous', '/api/laboratoire/bilans');
      // La caisse garde une liste longue : pendant une coupure, on doit pouvoir y retrouver un patient qui n'est pas parmi les premiers.
      if (a('CAISSE.READ')) adresses.push('/api/caisse/file?recherche=&taille=500', '/api/caisse/modes');
      // L'infirmier a d'abord besoin des fiches de soins et des consignes : elles passent avant le reste.
      if (a('SOINS.READ') && a('SOINS.CREATE')) await this.soins(jour);
      for (const adresse of adresses) await this.lire(adresse);

      if (a('CONSULTATIONS.CREATE') && a('PRESCRIPTIONS.CREATE')) {
        const file = await this.lire<{contenu?: {patientAccueil?: {id: number} | null; etat?: string}[]}>(fileDuJour);
        const patients = [...new Set((file?.contenu ?? []).filter(t => t.etat !== 'Traiter').map(t => t.patientAccueil?.id).filter(id => !!id))].slice(0, FICHES_MAX);
        for (const id of patients) await this.lire(`/api/medecin/prescriptions/contexte/${id}`);
      }
      if (a('TRIAGE.READ')) {
        const file = await this.lire<{contenu?: {id: number; etat?: string}[]}>(fileDuJour);
        for (const t of (file?.contenu ?? []).filter(x => x.etat !== 'Traiter').slice(0, FICHES_MAX)) await this.lire(`/api/triage/tickets/${t.id}`);
      }
      if (a('SOINS.READ') && !a('SOINS.CREATE')) await this.soins(jour);
      if (!this.hl.enLigne()) return;
      this.faitePour = compte;
      this.faiteLe = Date.now();
      this.preparee.set(new Date());
    } finally {
      this.enCours = false;
    }
  }

  private async soins(jour: string): Promise<void> {
    const tableau = await this.lire<{sejourId: number}[]>(`/api/soins/tableau?jour=${jour}`);
    for (const l of (tableau ?? []).slice(0, FICHES_MAX)) await this.lire(`/api/soins/sejours/${l.sejourId}?jour=${jour}`);
    type Vocal = {id: number; vocale: boolean};
    const consignes = (await this.lire<(Vocal & {messages?: Vocal[]})[]>('/api/soins/consignes') ?? []);
    const sons = [...consignes.filter(c => c.vocale).map(c => `${c.id}/audio`), ...consignes.flatMap(c => c.messages ?? []).filter(m => m.vocale).map(m => `messages/${m.id}/audio`)];
    for (const son of sons.slice(0, 2 * FICHES_MAX)) await this.lire(`/api/soins/consignes/${son}`);
  }

  /** Une adresse à la fois, sans gêner l'écran ; un refus ou une absence n'a aucune conséquence. */
  private async lire<T>(adresse: string): Promise<T | null> {
    if (!this.hl.enLigne() || !jetonWeb()) return null;
    return firstValueFrom(this.http.get<T>(adresse, {headers: {Authorization: `Bearer ${jetonWeb()}`}, context: new HttpContext().set(EN_SILENCE, true)})
      .pipe(timeout(20_000), catchError(() => of(null))));
  }
}
