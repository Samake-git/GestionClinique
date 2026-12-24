import { libelleSexe } from '../shared/identite';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from '../shared/confirmation.service';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, filter, finalize, Observable, of, Subject, switchMap } from 'rxjs';
import { AuthService } from '../service/auth.service';
import {
  AccesDossier, AllergieDossier, AntecedentDossier, CategorieAllergie, CategorieAntecedent, CodeCim10, DiagnosticDossier,
  DossierPatient, DossierService, LIBELLES_ALLERGIE, MembreDossier, LIBELLES_ANTECEDENT, LIBELLES_SEVERITE, SeveriteAllergie,
} from '../service/dossier.service';
import { RevisionTriage } from '../service/triage.service';
import { ModaleComponent } from '../shared/modale.component';
import { CourbeConstanteComponent, PointConstante } from './courbe-constante.component';

type Onglet = 'synthese' | 'constantes' | 'diagnostics' | 'antecedents' | 'consultations';
type Saisie = 'allergie' | 'antecedent' | 'diagnostic' | null;
interface Retrait { type: 'allergie' | 'antecedent' | 'diagnostic'; id: number; titre: string; }

interface Courbe {
  cle: string;
  titre: string;
  unite: string;
  icone: string;
  norme: [number, number] | null;
  decimales: number;
  mesures: PointConstante[];
}

import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  selector: 'app-dossier-patient',
  standalone: true,
  imports: [CalendrierComponent, DatePipe, NgTemplateOutlet, FormsModule, ReactiveFormsModule, RouterLink, MatIconModule, ModaleComponent, CourbeConstanteComponent],
  templateUrl: './dossier-patient.component.html',
  styleUrls: ['./dossier-patient.component.css', './dossier-protection.component.css'],
})
export class DossierPatientComponent implements OnInit {
  readonly libelleSexe = libelleSexe;
  private readonly dossiers = inject(DossierService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly destroy = inject(DestroyRef);
  readonly auth = inject(AuthService);

  readonly libellesAllergie = LIBELLES_ALLERGIE;
  readonly libellesSeverite = LIBELLES_SEVERITE;
  readonly libellesAntecedent = LIBELLES_ANTECEDENT;
  readonly categoriesAllergie = Object.keys(LIBELLES_ALLERGIE) as CategorieAllergie[];
  readonly severites = Object.keys(LIBELLES_SEVERITE) as SeveriteAllergie[];
  readonly categoriesAntecedent = Object.keys(LIBELLES_ANTECEDENT) as CategorieAntecedent[];
  readonly onglets: {id: Onglet; libelle: string; icone: string}[] = [
    {id: 'synthese', libelle: 'Synthèse', icone: 'dashboard'},
    {id: 'constantes', libelle: 'Constantes', icone: 'monitor_heart'},
    {id: 'diagnostics', libelle: 'Diagnostics', icone: 'medical_information'},
    {id: 'antecedents', libelle: 'Antécédents et allergies', icone: 'history_edu'},
    {id: 'consultations', libelle: 'Consultations', icone: 'medical_services'},
  ];

  readonly dossier = signal<DossierPatient | null>(null);
  readonly onglet = signal<Onglet>('synthese');
  readonly afficherRetires = signal(false);
  readonly vueTableau = signal(false);
  chargement = true;
  erreur = '';
  /** Accès refusé : réessayer ne servirait à rien. */
  refuse = false;
  /** Dossier protégé : il faut retaper son mot de passe (« mdp »), ou l'accès est refusé (« refus »). */
  verrou: 'mdp' | 'refus' | null = null;
  readonly motDePasse = this.fb.nonNullable.control('', Validators.required);
  erreurVerrou = '';
  ouvertureEnCours = false;
  readonly acces = signal<AccesDossier | null>(null);
  gestionAcces = false;
  private readonly confirmations = inject(ConfirmationService);
  filtreMedecin = '';
  associationEnCours = false;
  confirmation = '';
  private patientId = 0;

  // ------------------------------------------------------------ dérivés

  readonly identite = computed(() => this.dossier()?.identite ?? null);
  readonly initiales = computed(() => {
    const i = this.identite();
    return i ? ((i.prenom?.[0] ?? '') + (i.nom?.[0] ?? '')).toUpperCase() : '';
  });
  readonly allergiesActives = computed(() => this.dossier()?.allergies.filter(a => a.active) ?? []);
  readonly allergiesSeveres = computed(() => this.allergiesActives().filter(a => a.severite === 'SEVERE'));
  readonly allergiesVisibles = computed(() => (this.dossier()?.allergies ?? []).filter(a => a.active || this.afficherRetires())
    .sort((a, b) => Number(b.active) - Number(a.active) || this.rangSeverite(b.severite) - this.rangSeverite(a.severite)));
  readonly antecedentsActifs = computed(() => this.dossier()?.antecedents.filter(a => a.actif) ?? []);
  readonly groupesAntecedents = computed(() => {
    const visibles = (this.dossier()?.antecedents ?? []).filter(a => a.actif || this.afficherRetires());
    return this.categoriesAntecedent
      .map(categorie => ({categorie, libelle: LIBELLES_ANTECEDENT[categorie], entrees: visibles.filter(a => a.categorie === categorie)}))
      .filter(g => g.entrees.length);
  });
  readonly diagnosticsValides = computed(() => this.dossier()?.diagnostics.filter(d => !d.annule) ?? []);
  readonly diagnosticsVisibles = computed(() => (this.dossier()?.diagnostics ?? []).filter(d => !d.annule || this.afficherRetires()));
  readonly problemesActifs = computed(() => this.diagnosticsValides().slice(0, 5));
  readonly derniereConstante = computed<RevisionTriage | null>(() => this.dossier()?.constantes[0] ?? null);
  readonly derniereVisite = computed(() => {
    const d = this.dossier();
    if (!d) return null;
    const dates = [...d.consultations.map(c => c.date), ...d.constantes.map(c => c.dateSaisie)].filter((x): x is string => !!x);
    return dates.sort().reverse()[0] ?? null;
  });

  readonly courbes = computed<Courbe[]>(() => {
    const c = this.dossier()?.constantes ?? [];
    const serie = (champ: keyof RevisionTriage) => c
      .filter(r => r[champ] !== null && r[champ] !== undefined)
      .map(r => ({date: r.dateSaisie, valeur: Number(r[champ])}));
    const enfant = (this.identite()?.age ?? 30) < 12;
    return [
      {cle: 'temperature', titre: 'Température', unite: '°C', icone: 'device_thermostat', norme: [36.1, 37.5], decimales: 1, mesures: serie('temperature')},
      {cle: 'tension', titre: 'Tension artérielle', unite: 'mmHg', icone: 'favorite', norme: [90, 139], decimales: 0,
        mesures: c.filter(r => r.systolique !== null && r.diastolique !== null)
          .map(r => ({date: r.dateSaisie, valeur: r.systolique!, bas: r.diastolique!}))},
      {cle: 'pouls', titre: 'Pouls', unite: 'bpm', icone: 'monitor_heart', norme: enfant ? [70, 140] : [60, 100], decimales: 0, mesures: serie('pouls')},
      {cle: 'saturation', titre: 'Saturation (SpO₂)', unite: '%', icone: 'bubble_chart', norme: [94, 100], decimales: 0, mesures: serie('saturation')},
      {cle: 'frequence', titre: 'Fréquence respiratoire', unite: '/min', icone: 'air', norme: enfant ? [20, 40] : [12, 20], decimales: 0, mesures: serie('frequenceRespiratoire')},
      {cle: 'glycemie', titre: 'Glycémie capillaire', unite: 'g/L', icone: 'opacity', norme: [0.7, 1.4], decimales: 2, mesures: serie('glycemie')},
      {cle: 'poids', titre: 'Poids', unite: 'kg', icone: 'monitor_weight', norme: null, decimales: 1, mesures: serie('poids')},
      {cle: 'imc', titre: 'Indice de masse corporelle', unite: 'kg/m²', icone: 'accessibility_new', norme: enfant ? null : [18.5, 24.9], decimales: 1, mesures: serie('imc')},
    ];
  });
  readonly courbesRenseignees = computed(() => this.courbes().filter(c => c.mesures.length));

  // ------------------------------------------------------------ saisies

  saisie: Saisie = null;
  retrait: Retrait | null = null;
  envoi = false;
  erreurSaisie = '';
  readonly suggestions = signal<CodeCim10[]>([]);
  readonly codeChoisi = signal<CodeCim10 | null>(null);
  rechercheEnCours = false;
  private readonly recherches = new Subject<string>();

  readonly formAllergie = this.fb.nonNullable.group({
    agent: ['', [Validators.required, Validators.maxLength(150)]],
    categorie: ['MEDICAMENT' as CategorieAllergie, Validators.required],
    severite: ['MODEREE' as SeveriteAllergie, Validators.required],
    reaction: ['', Validators.maxLength(300)],
  });
  readonly formAntecedent = this.fb.nonNullable.group({
    categorie: ['MEDICAL' as CategorieAntecedent, Validators.required],
    libelle: ['', Validators.maxLength(200)],
    depuis: ['', Validators.maxLength(40)],
    precisions: ['', Validators.maxLength(500)],
  });
  readonly formDiagnostic = this.fb.nonNullable.group({
    rang: ['PRINCIPAL' as 'PRINCIPAL' | 'SECONDAIRE'],
    certitude: ['CONFIRME' as 'CONFIRME' | 'SUSPECTE'],
    date: [''],
    note: ['', Validators.maxLength(500)],
    consultationId: [''],
  });
  readonly formMotif = this.fb.nonNullable.group({motif: ['', [Validators.required, Validators.maxLength(300)]]});
  readonly recherche = this.fb.nonNullable.control('');

  get peutAjouter(): boolean { return this.auth.hasPermission('DOSSIER.CREATE'); }
  get peutVoirSoins(): boolean { return this.auth.hasPermission('SOINS.READ'); }
  get peutVoirSejour(): boolean { return this.auth.hasPermission('HOSPITALISATION.READ'); }
  get peutModifier(): boolean { return this.auth.hasPermission('DOSSIER.UPDATE'); }
  get aujourdhui(): string { return new Date().toISOString().slice(0, 10); }

  ngOnInit(): void {
    this.patientId = Number(this.route.snapshot.paramMap.get('patientId'));
    const onglet = this.route.snapshot.queryParamMap.get('onglet') as Onglet | null;
    if (onglet && this.onglets.some(o => o.id === onglet)) this.onglet.set(onglet);
    this.recherches.pipe(
      debounceTime(220), distinctUntilChanged(),
      switchMap(terme => {
        if (terme.trim().length < 2) return of([] as CodeCim10[]);
        this.rechercheEnCours = true;
        return this.dossiers.rechercherCim10(terme.trim()).pipe(finalize(() => this.rechercheEnCours = false));
      }),
      takeUntilDestroyed(this.destroy),
    ).subscribe({next: codes => this.suggestions.set(codes), error: () => this.suggestions.set([])});
    this.recherche.valueChanges.pipe(takeUntilDestroyed(this.destroy)).subscribe(valeur => {
      if (this.codeChoisi() && valeur !== this.formatCode(this.codeChoisi()!)) this.codeChoisi.set(null);
      this.recherches.next(valeur);
    });
    if (Number.isSafeInteger(this.patientId) && this.patientId > 0) this.charger();
    else { this.chargement = false; this.erreur = 'Patient introuvable.'; }
  }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    this.dossiers.consulter(this.patientId).pipe(finalize(() => this.chargement = false)).subscribe({
      next: dossier => { this.verrou = null; this.dossier.set(dossier); this.chargerAcces(); },
      error: e => {
        if (e.status === 428) { this.dossiers.oublier(this.patientId); this.dossier.set(null); this.verrou = 'mdp'; return; }
        const texte = typeof e.error === 'object' && e.error?.detail ? String(e.error.detail) : '';
        this.refuse = e.status === 403;
        this.erreur = e.status === 403 ? (texte || 'Vous n’avez pas accès au dossier médical.')
          : e.status === 404 ? 'Ce patient n’existe pas dans votre structure.' : 'Impossible de charger le dossier.';
      },
    });
  }

  /** Retaper son mot de passe pour ouvrir le dossier (secret médical). */
  deverrouiller(): void {
    if (this.motDePasse.invalid || this.ouvertureEnCours) { this.motDePasse.markAsTouched(); return; }
    this.ouvertureEnCours = true;
    this.erreurVerrou = '';
    this.dossiers.ouvrir(this.patientId, this.motDePasse.value).pipe(finalize(() => this.ouvertureEnCours = false)).subscribe({
      next: () => { this.motDePasse.reset(''); this.charger(); },
      error: e => {
        const texte = typeof e.error === 'object' && e.error?.detail ? String(e.error.detail) : '';
        if (e.status === 403) { this.verrou = 'refus'; this.erreurVerrou = texte || 'Ce dossier est réservé à son médecin.'; }
        else this.erreurVerrou = e.status === 401 ? 'Mot de passe incorrect.' : texte || 'Ouverture impossible. Réessayez.';
      },
    });
  }

  private chargerAcces(): void {
    this.dossiers.acces(this.patientId).subscribe({next: a => this.acces.set(a), error: () => this.acces.set(null)});
  }

  initialesDe(nom: string): string { return nom.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase(); }

  /** Spécialité et service : ce qui permet de savoir quel médecin choisir. */
  descriptionMedecin(m: MembreDossier): string {
    return [m.specialite || 'Spécialité non renseignée', m.service].filter(Boolean).join(' · ');
  }

  medecinsFiltres(a: AccesDossier): MembreDossier[] {
    const t = this.filtreMedecin.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!t) return a.medecinsDisponibles;
    return a.medecinsDisponibles.filter(m => [m.nom, m.specialite, m.service].join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(t));
  }

  associerMedecin(m: MembreDossier): void {
    this.associationEnCours = true;
    this.dossiers.associer(this.patientId, m.id).pipe(finalize(() => this.associationEnCours = false)).subscribe({
      next: a => { this.acces.set(a); this.filtreMedecin = ''; this.confirmation = `Dr ${m.nom} est associé : il peut maintenant ouvrir ce dossier avec son mot de passe.`; },
      error: e => this.erreur = e.error?.detail ?? 'Association impossible.',
    });
  }

  confierDossier(m: MembreDossier): void {
    this.confirmations.confirmer({titre: `Confier le dossier au Dr ${m.nom} ?`, bouton: 'Confier le dossier', icone: 'swap_horiz',
      texte: 'Il deviendra le médecin du dossier et pourra gérer les médecins associés. Vous garderez l’accès comme médecin associé.'})
      .pipe(filter(Boolean), switchMap(() => this.dossiers.confier(this.patientId, m.id))).subscribe({
      next: () => { this.gestionAcces = false; this.chargerAcces(); this.confirmation = `Dossier confié au Dr ${m.nom}.`; },
      error: e => this.erreur = e.error?.detail ?? 'Transfert impossible.',
    });
  }

  retirerMedecin(id: number): void {
    this.dossiers.retirer(this.patientId, id).subscribe({
      next: a => { this.acces.set(a); this.confirmation = 'Médecin retiré du dossier.'; },
      error: e => this.erreur = e.error?.detail ?? 'Retrait impossible.',
    });
  }

  ouvrir(type: Exclude<Saisie, null>): void {
    this.erreurSaisie = '';
    this.confirmation = '';
    this.codeChoisi.set(null);
    this.suggestions.set([]);
    this.recherche.reset('', {emitEvent: false});
    if (type === 'allergie') this.formAllergie.reset();
    if (type === 'antecedent') this.formAntecedent.reset();
    if (type === 'diagnostic') this.formDiagnostic.reset({rang: this.diagnosticsValides().length ? 'SECONDAIRE' : 'PRINCIPAL',
      certitude: 'CONFIRME', date: this.aujourdhui, note: '', consultationId: ''});
    this.saisie = type;
  }

  fermer(): void {
    if (this.envoi) return;
    this.saisie = null;
    this.retrait = null;
    this.erreurSaisie = '';
  }

  choisirCode(code: CodeCim10): void {
    this.codeChoisi.set(code);
    this.recherche.setValue(this.formatCode(code), {emitEvent: false});
    this.suggestions.set([]);
  }

  formatCode(code: CodeCim10): string { return `${code.code} — ${code.libelle}`; }

  enregistrerAllergie(): void {
    if (this.envoi) return;
    if (this.formAllergie.invalid) { this.formAllergie.markAllAsTouched(); this.erreurSaisie = 'Indiquez l’allergène.'; return; }
    this.envoyer(this.dossiers.ajouterAllergie(this.patientId, this.formAllergie.getRawValue()), 'Allergie ajoutée au dossier.');
  }

  enregistrerAntecedent(): void {
    if (this.envoi) return;
    const v = this.formAntecedent.getRawValue();
    const code = this.codeChoisi();
    if (!code && !v.libelle.trim()) { this.erreurSaisie = 'Décrivez l’antécédent ou choisissez une maladie dans la CIM-10.'; return; }
    this.envoyer(this.dossiers.ajouterAntecedent(this.patientId, {...v, codeCim10: code?.code ?? null}), 'Antécédent ajouté au dossier.');
  }

  enregistrerDiagnostic(): void {
    if (this.envoi) return;
    const code = this.codeChoisi();
    if (!code) { this.erreurSaisie = 'Recherchez puis choisissez un code CIM-10 dans la liste.'; return; }
    const v = this.formDiagnostic.getRawValue();
    this.envoyer(this.dossiers.ajouterDiagnostic(this.patientId, {
      code: code.code, rang: v.rang, certitude: v.certitude, date: v.date || null, note: v.note,
      consultationId: v.consultationId ? Number(v.consultationId) : null,
    }), 'Diagnostic enregistré.');
  }

  confirmer(diagnostic: DiagnosticDossier): void {
    this.envoyer(this.dossiers.confirmerDiagnostic(this.patientId, diagnostic.id), `${diagnostic.code} confirmé.`);
  }

  demanderRetrait(type: Retrait['type'], entree: AllergieDossier | AntecedentDossier | DiagnosticDossier): void {
    const titre = 'agent' in entree ? entree.agent : 'code' in entree ? `${entree.code} — ${entree.libelle}` : entree.libelle;
    this.formMotif.reset();
    this.erreurSaisie = '';
    this.confirmation = '';
    this.retrait = {type, id: entree.id, titre};
  }

  validerRetrait(): void {
    const r = this.retrait;
    if (!r || this.envoi) return;
    if (this.formMotif.invalid) { this.erreurSaisie = 'Indiquez le motif : il reste visible dans l’historique du dossier.'; return; }
    const motif = this.formMotif.getRawValue().motif;
    const appel = r.type === 'allergie' ? this.dossiers.retirerAllergie(this.patientId, r.id, motif)
      : r.type === 'antecedent' ? this.dossiers.retirerAntecedent(this.patientId, r.id, motif)
      : this.dossiers.annulerDiagnostic(this.patientId, r.id, motif);
    this.envoyer(appel, r.type === 'diagnostic' ? 'Diagnostic annulé.' : 'Entrée retirée ; elle reste dans l’historique.');
  }

  private envoyer(appel: Observable<unknown>, message: string): void {
    this.envoi = true;
    this.erreurSaisie = '';
    appel.pipe(finalize(() => this.envoi = false)).subscribe({
      next: () => {
        this.saisie = null;
        this.retrait = null;
        this.confirmation = message;
        this.charger();
      },
      error: e => {
        const texte = typeof e.error === 'object' && e.error?.detail ? String(e.error.detail) : '';
        if (e.status === 428) { this.saisie = null; this.retrait = null; this.dossiers.oublier(this.patientId); this.dossier.set(null); this.verrou = 'mdp'; return; }
        this.erreurSaisie = e.status === 403 ? (texte || 'Vous n’avez pas le droit de modifier le dossier médical.')
          : e.status === 409 ? 'Le dossier a changé entre-temps. Rechargez la page.'
          : texte || 'Enregistrement impossible. Vérifiez la saisie et réessayez.';
        if (!this.saisie && !this.retrait) this.erreur = this.erreurSaisie;
      },
    });
  }

  rangSeverite(s: SeveriteAllergie): number {
    return s === 'SEVERE' ? 2 : s === 'MODEREE' ? 1 : 0;
  }

  severiteClasse(s: SeveriteAllergie): string {
    return s === 'SEVERE' ? 'danger' : s === 'MODEREE' ? 'warning' : 'neutral';
  }

  telephone(numero: string | null): string {
    return numero ? 'tel:' + numero.replace(/\s/g, '') : '';
  }
}
