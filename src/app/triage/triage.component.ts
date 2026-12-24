import { messageErreur } from '../shared/message-erreur';
import { estGardee } from '../hors-ligne/hors-ligne.interceptor';
import { estProvisoire } from '../hors-ligne/regles-hors-ligne';
import { CommonModule } from '@angular/common';
import { Component, inject, Input, OnInit } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ModaleComponent } from '../shared/modale.component';
import { finalize } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { FicheTriage, PrioriteTriage, RevisionTriage, TriageService } from '../service/triage.service';
import { GuideComponent } from '../shared/guide.component';

@Component({
  standalone: true,
  selector: 'app-triage',
  imports: [GuideComponent, CommonModule, ReactiveFormsModule, RouterLink, MatIconModule, ModaleComponent],
  templateUrl: './triage.component.html',
  styleUrl: './triage.component.css',
})
export class TriageComponent implements OnInit {
  @Input() ticketId?: number;
  @Input() lectureSeule = false;

  private readonly triages = inject(TriageService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  readonly priorites: Record<PrioriteTriage, string> = {ROUTINE: 'Routine', PRIORITAIRE: 'Prioritaire', URGENTE: 'Urgente'};
  readonly ordrePriorites: PrioriteTriage[] = ['ROUTINE', 'PRIORITAIRE', 'URGENTE'];
  readonly form = this.fb.nonNullable.group({
    priorite: this.fb.nonNullable.control<PrioriteTriage | ''>('', Validators.required),
    temperature: new FormControl<number | null>(null),
    systolique: new FormControl<number | null>(null),
    diastolique: new FormControl<number | null>(null),
    pouls: new FormControl<number | null>(null),
    saturation: new FormControl<number | null>(null, [Validators.min(0), Validators.max(100)]),
    poids: new FormControl<number | null>(null, [Validators.min(0.3), Validators.max(400)]),
    taille: new FormControl<number | null>(null, [Validators.min(20), Validators.max(260)]),
    frequenceRespiratoire: new FormControl<number | null>(null, [Validators.min(1), Validators.max(120)]),
    glycemie: new FormControl<number | null>(null, [Validators.min(0.1), Validators.max(10)]),
    observations: ['', Validators.maxLength(2000)],
    soins: ['', Validators.maxLength(2000)],
    motifCorrection: ['', Validators.maxLength(500)],
  });
  fiche?: FicheTriage;
  chargement = false;
  edition = false;
  sauvegarde = false;
  erreur = '';
  confirmation = '';
  private numero = 0;

  get derniere(): RevisionTriage | undefined {
    return this.fiche?.revisions[0];
  }

  get peutEcrire(): boolean {
    // Un triage gardé sur ce poste se corrige une fois parti.
    return !this.lectureSeule && !!this.fiche && !this.fiche.cloture && !estGardee(this.derniere)
      && this.auth.hasPermission(this.derniere ? 'TRIAGE.UPDATE' : 'TRIAGE.CREATE');
  }

  ngOnInit(): void {
    this.numero = this.ticketId ?? Number(this.route.snapshot.paramMap.get('ticketId'));
    if (Number.isSafeInteger(this.numero) && (this.numero > 0 || estProvisoire(this.numero))) this.charger();
    else this.erreur = 'Ticket introuvable.';
  }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    this.triages.consulter(this.numero).pipe(finalize(() => this.chargement = false)).subscribe({
      next: fiche => {
        this.fiche = fiche;
        this.edition = false;
      },
      error: e => this.erreur = messageErreur(e, 'Impossible de charger le triage de ce ticket.'),
    });
  }

  /** Ouvre la saisie : première fiche, ou correction de la dernière version. */
  modifier(): void {
    if (!this.peutEcrire) return;
    const revision = this.derniere;
    this.form.reset();
    if (revision) {
      this.form.patchValue({...revision, observations: revision.observations ?? '', soins: revision.soins ?? '', motifCorrection: ''});
    }
    this.form.controls.motifCorrection.setValidators(revision ? [Validators.required, Validators.maxLength(500)] : Validators.maxLength(500));
    this.form.controls.motifCorrection.updateValueAndValidity();
    this.edition = true;
    this.erreur = '';
    this.confirmation = '';
  }

  fermer(): void {
    if (this.sauvegarde) return;
    this.edition = false;
    this.erreur = '';
  }

  enregistrer(): void {
    if (!this.peutEcrire || !this.edition || this.sauvegarde || !this.fiche) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreur = this.form.controls.priorite.invalid ? 'Choisissez la priorité.'
        : this.form.controls.motifCorrection.invalid ? 'Indiquez le motif de la correction.' : 'Vérifiez les mesures saisies.';
      return;
    }
    this.erreur = '';
    this.confirmation = '';
    const {priorite, ...valeurs} = this.form.getRawValue();
    if (!priorite) return;
    if ((valeurs.systolique === null) !== (valeurs.diastolique === null)) {
      this.erreur = 'Renseignez les deux valeurs de tension ou laissez-les vides.';
      return;
    }
    if (this.derniere && !valeurs.motifCorrection.trim()) {
      this.erreur = 'Indiquez le motif de la correction.';
      return;
    }
    this.sauvegarde = true;
    this.triages.enregistrer(this.numero, {...valeurs, priorite}, this.derniere?.revision, `${this.fiche.prenom} ${this.fiche.nom}`.trim())
      .pipe(finalize(() => this.sauvegarde = false)).subscribe({
        next: revision => {
          this.edition = false;
          if (estGardee(revision)) {
            this.confirmation = 'Triage gardé sur ce poste : il partira seul au retour du réseau, avec l’heure de la saisie.';
            this.charger();
            return;
          }
          this.fiche?.revisions.unshift(revision);
          this.confirmation = 'Triage enregistré.';
        },
        error: error => this.erreur = messageErreur(error, error.status === 409
          ? 'Le ticket ou la fiche a changé. Rechargez la fiche avant de poursuivre.'
          : 'Impossible d’enregistrer le triage. Vérifiez les mesures et réessayez.'),
      });
  }
}
