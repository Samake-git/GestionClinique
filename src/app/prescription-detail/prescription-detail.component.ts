import { DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { MedicamentSuggere, Prescription, PrescriptionDetail } from '../interfaces/prescription.model';
import { CONSIGNES, consigneEnLettres, DOSES, doseEnLettres, DUREES, dureeEnLettres, FORMES, FREQUENCES, frequenceEnLettres, ouvrirPdf,
  phrasePosologie, quantiteCalculee, VOIES } from '../prescription/posologie';
import { AuthService } from '../service/auth.service';
import { PrescriptionService } from '../service/prescription.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';
import { TablePagesComponent } from '../shared/table-pages.component';
import { GuideComponent } from '../shared/guide.component';

/** Médicaments d'une ordonnance : ajout et modification en fenêtre modale. */
import { CalendrierComponent } from '../shared/calendrier.component';
import { messageErreur } from '../shared/message-erreur';
@Component({
  selector: 'app-prescription-detail',
  standalone: true,
  imports: [CalendrierComponent, GuideComponent, DatePipe, ReactiveFormsModule, MatIconModule, RouterLink, TablePagesComponent, ModaleComponent],
  templateUrl: './prescription-detail.component.html',
  styleUrls: ['./prescription-detail.component.css'],
})
export class PrescriptionDetailComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly prescriptions = inject(PrescriptionService);
  private readonly route = inject(ActivatedRoute);
  private readonly snackBar = inject(MatSnackBar);

  readonly form = inject(FormBuilder).nonNullable.group({
    nomMedicament: ['', [Validators.required, Validators.maxLength(150)]],
    dosage: ['', [Validators.required, Validators.maxLength(80)]],
    frequence: ['', [Validators.required, Validators.maxLength(80)]],
    duree: ['', [Validators.required, Validators.maxLength(80)]],
    instructions: ['', Validators.maxLength(500)],
    forme: ['', Validators.maxLength(40)],
    voie: ['Orale', Validators.maxLength(40)],
    quantite: ['', Validators.maxLength(60)],
    renouvellements: [0, [Validators.min(0), Validators.max(12)]],
    nonSubstituable: [false],
    datePremierDose: [''],
    heurePremierDose: [''],
  });

  readonly formes = FORMES;
  readonly voies = VOIES;
  readonly doses = DOSES;
  readonly frequences = FREQUENCES;
  readonly durees = DUREES;
  readonly consignes = CONSIGNES;
  medicaments: MedicamentSuggere[] = [];
  impression = false;
  prescriptionId = 0;
  prescription?: Prescription;
  lignes: PrescriptionDetail[] = [];
  chargement = true;
  erreur = false;
  modaleOuverte = false;
  selection: PrescriptionDetail | null = null;
  enregistrement = false;
  suppression?: number;
  erreurFormulaire = '';

  ngOnInit(): void {
    this.prescriptionId = Number(this.route.snapshot.paramMap.get('id'));
    this.prescriptions.getPrescriptionById(this.prescriptionId).subscribe({next: p => this.prescription = p});
    this.charger();
    this.prescriptions.medicaments().subscribe({next: liste => this.medicaments = liste, error: () => undefined});
  }

  /** Médicament reconnu : forme et voie remplies. */
  medicamentChoisi(): void {
    const nom = this.form.controls.nomMedicament.value.trim().toLowerCase();
    const connu = this.medicaments.find(m => m.nom.toLowerCase() === nom);
    if (!connu) return;
    if (connu.forme && !this.form.controls.forme.value) this.form.controls.forme.setValue(connu.forme);
    if (connu.voie) this.form.controls.voie.setValue(connu.voie);
    this.posologieModifiee();
  }

  stock(nom: string): MedicamentSuggere | undefined {
    const cle = nom.trim().toLowerCase();
    return cle ? this.medicaments.find(m => m.nom.toLowerCase() === cle) : undefined;
  }

  /** Quantité à délivrer proposée à partir de la dose, de la fréquence et de la durée. */
  posologieModifiee(): void {
    const v = this.form.getRawValue();
    const calcul = quantiteCalculee(doseEnLettres(v.dosage, v.forme), frequenceEnLettres(v.frequence), dureeEnLettres(v.duree),
      this.stock(v.nomMedicament)?.presentation);
    if (calcul && (!v.quantite || this.form.controls.quantite.pristine)) this.form.controls.quantite.setValue(calcul);
  }

  /** Saisie abrégée écrite en toutes lettres en quittant le champ. */
  enLettres(): void {
    const v = this.form.getRawValue();
    const corriger = (champ: 'dosage' | 'frequence' | 'duree' | 'instructions', texte: string) => {
      if (texte !== v[champ]) this.form.controls[champ].setValue(texte);
    };
    corriger('dosage', doseEnLettres(v.dosage, v.forme));
    corriger('frequence', frequenceEnLettres(v.frequence));
    corriger('duree', dureeEnLettres(v.duree));
    corriger('instructions', consigneEnLettres(v.instructions));
    this.posologieModifiee();
  }

  apercu(): string {
    const v = this.form.getRawValue();
    return phrasePosologie(doseEnLettres(v.dosage, v.forme), frequenceEnLettres(v.frequence), dureeEnLettres(v.duree),
      consigneEnLettres(v.instructions));
  }

  imprimer(): void {
    if (this.impression) return;
    this.impression = true;
    this.prescriptions.pdf(this.prescriptionId).pipe(finalize(() => this.impression = false)).subscribe({
      next: pdf => ouvrirPdf(pdf, 'ordonnance.pdf'),
      error: () => this.snackBar.open('Impossible de préparer le PDF.', 'Fermer', {duration: 4000}),
    });
  }

  charger(): void {
    this.chargement = true;
    this.erreur = false;
    this.prescriptions.getPrescriptionDetails(this.prescriptionId).pipe(finalize(() => this.chargement = false)).subscribe({
      next: lignes => this.lignes = Array.isArray(lignes) ? lignes : [lignes],
      error: () => this.erreur = true,
    });
  }

  /** « 08:00:00 » → « 08:00 ». */
  heure(valeur: unknown): string {
    return typeof valeur === 'string' ? valeur.slice(0, 5) : '';
  }

  ouvrir(ligne: PrescriptionDetail | null): void {
    this.selection = ligne;
    this.erreurFormulaire = '';
    this.form.reset();
    if (ligne) {
      this.form.setValue({
        nomMedicament: ligne.nomMedicament ?? '', dosage: ligne.dosage ?? '', frequence: ligne.frequence ?? '',
        duree: ligne.duree ?? '', instructions: ligne.instructions ?? '',
        datePremierDose: (ligne.datePremierDose ?? '').slice(0, 10), heurePremierDose: this.heure(ligne.heurePremierDose),
        forme: ligne.forme ?? '', voie: ligne.voie ?? 'Orale', quantite: ligne.quantite ?? '',
        renouvellements: ligne.renouvellements ?? 0, nonSubstituable: !!ligne.nonSubstituable,
      });
    }
    this.modaleOuverte = true;
  }

  fermer(): void { if (!this.enregistrement) this.modaleOuverte = false; }

  enregistrer(): void {
    if (this.enregistrement) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = 'Renseignez le médicament, la dose par prise, la fréquence et la durée.';
      return;
    }
    const v = this.form.getRawValue();
    const corps = {
      ...v,
      forme: v.forme || null, voie: v.voie || null, quantite: v.quantite || null,
      datePremierDose: v.datePremierDose || undefined,
      heurePremierDose: (v.heurePremierDose || undefined) as unknown as Date | undefined,
    } as PrescriptionDetail;
    const selection = this.selection;
    const requete = selection?.id
      ? this.prescriptions.updatePrescriptionDetail(selection.id, {...corps, id: selection.id})
      : this.prescriptions.createPrescriptionDetail(corps, this.prescriptionId);
    this.erreurFormulaire = '';
    this.enregistrement = true;
    requete.pipe(finalize(() => this.enregistrement = false)).subscribe({
      next: () => {
        this.modaleOuverte = false;
        this.snackBar.open(selection ? 'Médicament modifié.' : 'Médicament ajouté.', 'Fermer', {duration: 3000});
        this.charger();
      },
      error: e => this.erreurFormulaire = messageErreur(e, 'Enregistrement impossible : l’ordonnance a peut-être déjà été délivrée en pharmacie.'),
    });
  }

  supprimer(ligne: PrescriptionDetail): void {
    if (!ligne.id || this.suppression) return;
    const id = ligne.id;
    this.confirmations.confirmer({titre: `Retirer ${ligne.nomMedicament || 'ce médicament'} ?`, bouton: 'Retirer', danger: true,
      texte: 'La ligne sera retirée de l’ordonnance.'}).subscribe(ok => {
      if (!ok) return;
      this.suppression = id;
      this.prescriptions.deletePrescriptionDetail(id).pipe(finalize(() => this.suppression = undefined)).subscribe({
        next: () => { this.snackBar.open('Médicament retiré.', 'Fermer', {duration: 3000}); this.charger(); },
        error: e => this.snackBar.open(messageErreur(e, 'Impossible de retirer cette ligne (déjà délivrée ?).'), 'Fermer', {duration: 5000}),
      });
    });
  }
}
