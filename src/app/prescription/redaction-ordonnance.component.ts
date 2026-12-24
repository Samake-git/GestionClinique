import { messageErreur } from '../shared/message-erreur';
import { Component, DestroyRef, effect, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { debounceTime, finalize, Subject, switchMap, catchError, of } from 'rxjs';
import { AlerteOrdonnance, ContexteOrdonnance, MedicamentSuggere, Prescription, PrescriptionDetail } from '../interfaces/prescription.model';
import { HorsLigneService } from '../hors-ligne/hors-ligne.service';
import { alertesLocales } from './alertes-locales';
import { PrescriptionService } from '../service/prescription.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ModaleComponent } from '../shared/modale.component';
import { CONSIGNES, consigneEnLettres, DOSES, doseEnLettres, DUREES, dureeEnLettres, FORMES, FREQUENCES, frequenceEnLettres,
  phrasePosologie, quantiteCalculee, quantiteEnPresentations, VOIES } from './posologie';

/**
 * Rédaction d’une ordonnance complète en une étape : le patient, son âge, son poids et ses allergies sous les yeux,
 * les médicaments suggérés depuis le stock, la quantité calculée, les alertes (allergie, doublon, poids) avant l’enregistrement.
 */
@Component({
  selector: 'app-redaction-ordonnance',
  standalone: true,
  imports: [ReactiveFormsModule, MatIconModule, ModaleComponent, ChoixPatientComponent],
  templateUrl: './redaction-ordonnance.component.html',
  styleUrls: ['./redaction-ordonnance.component.css'],
})
export class RedactionOrdonnanceComponent {
  private readonly prescriptions = inject(PrescriptionService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly destroyRef = inject(DestroyRef);

  readonly ouverte = input(false);
  readonly patientInitial = input<PatientChoisi | null>(null);
  readonly consultationId = input<number | null>(null);
  readonly fermee = output<void>();
  readonly creee = output<Prescription>();

  readonly formes = FORMES;
  readonly voies = VOIES;
  readonly doses = DOSES;
  readonly frequences = FREQUENCES;
  readonly durees = DUREES;
  readonly consignes = CONSIGNES;

  patient: PatientChoisi | null = null;
  contexte?: ContexteOrdonnance;
  medicaments: MedicamentSuggere[] = [];
  alertes: AlerteOrdonnance[] = [];
  alertesLues = false;
  enregistrement = false;
  erreur = '';
  readonly lignes = this.fb.array([this.ligne()]);
  readonly entete = this.fb.group({
    poids: this.fb.control<number | null>(null, [Validators.min(0.3), Validators.max(400)]),
    commentaire: ['', Validators.maxLength(1000)],
  });
  private readonly controle = new Subject<void>();
  private readonly hl = inject(HorsLigneService);

  constructor() {
    effect(() => {
      if (!this.ouverte()) return;
      this.reinitialiser(this.patientInitial());
    }, {allowSignalWrites: true});
    this.prescriptions.medicaments().pipe(takeUntilDestroyed()).subscribe({next: liste => this.medicaments = liste, error: () => undefined});
    this.controle.pipe(debounceTime(400), switchMap(() => {
      const noms = this.lignes.controls.map(l => l.controls.nomMedicament.value.trim()).filter(Boolean);
      if (!this.patient || !noms.length) return of([] as AlerteOrdonnance[]);
      // Coupure : mêmes vérifications sur ce poste, avec les allergies déjà reçues pour ce patient.
      const poids = this.entete.controls.poids.value, local = () => of(alertesLocales(this.contexte, poids, noms));
      return this.hl.enLigne() && this.patient.id > 0 ? this.prescriptions.controler(this.patient.id, poids, noms).pipe(catchError(local)) : local();
    }), takeUntilDestroyed()).subscribe(alertes => {
      if (alertes.some(a => a.niveau === 'DANGER') && !this.alertes.some(a => a.niveau === 'DANGER')) this.alertesLues = false;
      this.alertes = alertes;
    });
  }

  private ligne(valeur?: Partial<PrescriptionDetail>) {
    return this.fb.group({
      nomMedicament: [valeur?.nomMedicament ?? '', [Validators.required, Validators.maxLength(150)]],
      forme: [valeur?.forme ?? '', Validators.maxLength(40)],
      voie: [valeur?.voie ?? 'Orale', Validators.maxLength(40)],
      dosage: [valeur?.dosage ?? '', [Validators.required, Validators.maxLength(80)]],
      frequence: [valeur?.frequence ?? '', [Validators.required, Validators.maxLength(80)]],
      duree: [valeur?.duree ?? '', [Validators.required, Validators.maxLength(80)]],
      quantite: [valeur?.quantite ?? '', Validators.maxLength(60)],
      renouvellements: [valeur?.renouvellements ?? 0, [Validators.min(0), Validators.max(12)]],
      nonSubstituable: [valeur?.nonSubstituable ?? false],
      instructions: [valeur?.instructions ?? '', Validators.maxLength(500)],
    });
  }

  private reinitialiser(patient: PatientChoisi | null): void {
    this.lignes.clear();
    this.lignes.push(this.ligne());
    this.entete.reset({poids: null, commentaire: ''});
    this.alertes = [];
    this.alertesLues = false;
    this.erreur = '';
    this.choisirPatient(patient);
  }

  choisirPatient(patient: PatientChoisi | null): void {
    this.patient = patient;
    this.contexte = undefined;
    if (!patient) return;
    this.prescriptions.contexte(patient.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next: contexte => {
      this.contexte = contexte;
      if (this.entete.controls.poids.value === null && contexte.poids) this.entete.controls.poids.setValue(contexte.poids);
      this.controle.next();
    }, error: () => this.controle.next()});
  }

  ajouterLigne(): void {
    this.lignes.push(this.ligne());
  }

  retirerLigne(index: number): void {
    if (this.lignes.length > 1) this.lignes.removeAt(index);
    this.controle.next();
  }

  /** Un médicament reconnu remplit sa forme et sa voie ; les alertes sont recalculées. */
  medicamentChoisi(index: number): void {
    const ligne = this.lignes.at(index);
    const nom = ligne.controls.nomMedicament.value.trim().toLowerCase();
    const connu = this.medicaments.find(m => m.nom.toLowerCase() === nom);
    if (connu) {
      if (connu.forme && !ligne.controls.forme.value) ligne.controls.forme.setValue(connu.forme);
      if (connu.voie) ligne.controls.voie.setValue(connu.voie);
      this.posologieModifiee(index);
    }
    this.controle.next();
  }

  /** La quantité à acheter (unités et boîtes ou flacons) est proposée dès que la dose, la fréquence et la durée le permettent. */
  posologieModifiee(index: number): void {
    const ligne = this.lignes.at(index);
    const v = ligne.getRawValue();
    const calcul = quantiteCalculee(doseEnLettres(v.dosage, v.forme), frequenceEnLettres(v.frequence), dureeEnLettres(v.duree),
      this.stock(v.nomMedicament)?.presentation, v.forme);
    if (calcul && (!v.quantite || ligne.controls.quantite.pristine)) ligne.controls.quantite.setValue(calcul);
  }

  /** En quittant un champ, la saisie abrégée s’écrit en toutes lettres : « 1 comp » → « 1 comprimé », « 3 » → « 3 jours ». */
  enLettres(index: number): void {
    const ligne = this.lignes.at(index);
    const v = ligne.getRawValue();
    const corriger = (champ: 'dosage' | 'frequence' | 'duree' | 'instructions', texte: string) => {
      if (texte !== v[champ]) ligne.controls[champ].setValue(texte);
    };
    corriger('dosage', doseEnLettres(v.dosage, v.forme));
    corriger('frequence', frequenceEnLettres(v.frequence));
    corriger('duree', dureeEnLettres(v.duree));
    corriger('instructions', consigneEnLettres(v.instructions));
    this.posologieModifiee(index);
  }

  /** Stock de la pharmacie insuffisant pour toute la quantité prescrite : le reste s’achètera dehors. */
  manque(index: number): number {
    const v = this.lignes.at(index).getRawValue();
    const produit = this.stock(v.nomMedicament);
    if (produit?.source !== 'STOCK' || !produit.stock || !v.quantite) return 0;
    const besoin = quantiteEnPresentations(v.quantite, produit.presentation ?? '');
    return besoin && besoin > produit.stock ? besoin - produit.stock : 0;
  }

  /** Ce que le patient lira sur l’ordonnance. */
  apercu(index: number): string {
    const v = this.lignes.at(index).getRawValue();
    return phrasePosologie(doseEnLettres(v.dosage, v.forme), frequenceEnLettres(v.frequence), dureeEnLettres(v.duree),
      consigneEnLettres(v.instructions));
  }

  stock(nom: string): MedicamentSuggere | undefined {
    const cle = nom.trim().toLowerCase();
    return cle ? this.medicaments.find(m => m.nom.toLowerCase() === cle) : undefined;
  }

  poidsModifie(): void {
    this.controle.next();
  }

  get danger(): boolean {
    return this.alertes.some(a => a.niveau === 'DANGER');
  }

  fermer(): void {
    if (!this.enregistrement) this.fermee.emit();
  }

  enregistrer(): void {
    if (this.enregistrement) return;
    if (!this.patient) { this.erreur = 'Choisissez le patient.'; return; }
    if (this.lignes.invalid || this.entete.invalid) {
      this.lignes.markAllAsTouched();
      this.entete.markAllAsTouched();
      this.erreur = 'Complétez chaque médicament : nom, dose par prise, fréquence et durée.';
      return;
    }
    if (this.danger && !this.alertesLues) {
      this.erreur = 'Une allergie connue concerne cette ordonnance : confirmez que vous l’avez vérifiée.';
      return;
    }
    this.lignes.controls.forEach((_, i) => this.enLettres(i));
    const entete = this.entete.getRawValue();
    this.erreur = '';
    this.enregistrement = true;
    this.prescriptions.creerComplete({
      patientId: this.patient.id, consultationId: this.consultationId(), poids: entete.poids,
      commentaire: entete.commentaire.trim(),
      lignes: this.lignes.getRawValue().map(l => ({...l, forme: l.forme || null, voie: l.voie || null,
        quantite: l.quantite || null, instructions: l.instructions || undefined})),
    }, {patient: {...this.patient, sexe: this.contexte?.sexe ?? this.patient.sexe, age: this.contexte?.ageAnnees ?? this.patient.ageActuel ?? this.patient.age}}).pipe(finalize(() => this.enregistrement = false)).subscribe({
      next: ordonnance => this.creee.emit(ordonnance),
      error: erreur => this.erreur = messageErreur(erreur, 'Enregistrement impossible. Vérifiez votre connexion et réessayez.'),
    });
  }
}
