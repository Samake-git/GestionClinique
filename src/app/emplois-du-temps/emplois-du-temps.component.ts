import { Component, inject, OnInit } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { EmploiDuTemps } from '../interfaces/emploi-du-temps.model';
import { AuthService } from '../service/auth.service';
import { EmploiDuTempsService } from '../service/emploi-du-temps.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';
import { TablePagesComponent } from '../shared/table-pages.component';
import { GuideComponent } from '../shared/guide.component';

/** L'API échange les jours au format jj/mm/aaaa ; le champ date du navigateur attend aaaa-mm-jj. */
const versSaisie = (jour: string) => /^\d{2}\/\d{2}\/\d{4}$/.test(jour) ? jour.split('/').reverse().join('-') : jour;
const versApi = (jour: string) => /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour.split('-').reverse().join('/') : jour;
const heure = (h: string | null | undefined) => (h ?? '').slice(0, 5);

function finApresDebut(groupe: AbstractControl): ValidationErrors | null {
  const {heureDebut, heureFin} = groupe.value as {heureDebut: string; heureFin: string};
  return heureDebut && heureFin && heureFin <= heureDebut ? {ordre: true} : null;
}

import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  selector: 'app-emplois-du-temps',
  standalone: true,
  imports: [CalendrierComponent, GuideComponent, ReactiveFormsModule, MatIconModule, RouterLink, TablePagesComponent, ModaleComponent],
  templateUrl: './emplois-du-temps.component.html',
  styleUrls: ['./emplois-du-temps.component.css'],
})
export class EmploisDuTempsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly service = inject(EmploiDuTempsService);
  private readonly snackBar = inject(MatSnackBar);
  readonly heure = heure;

  readonly form = inject(FormBuilder).nonNullable.group({
    jour: ['', Validators.required],
    heureDebut: ['', Validators.required],
    heureFin: ['', Validators.required],
  }, {validators: finApresDebut});

  creneaux: EmploiDuTemps[] = [];
  chargement = true;
  erreur = false;
  modaleOuverte = false;
  selection: EmploiDuTemps | null = null;
  enregistrement = false;
  suppression?: number;
  erreurFormulaire = '';

  ngOnInit(): void { this.charger(); }

  charger(): void {
    this.chargement = true;
    this.erreur = false;
    this.service.afficherDisponibilitesMedecin().pipe(finalize(() => this.chargement = false)).subscribe({
      next: data => this.creneaux = [...data].sort((a, b) =>
        (versSaisie(b.jour) + heure(b.heureDebut)).localeCompare(versSaisie(a.jour) + heure(a.heureDebut))),
      error: () => this.erreur = true,
    });
  }

  libelleJour(jour: string): string {
    const d = new Date(versSaisie(jour) + 'T00:00:00');
    return isNaN(d.getTime()) ? jour : d.toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  }

  ouvrir(creneau: EmploiDuTemps | null): void {
    this.selection = creneau;
    this.erreurFormulaire = '';
    this.form.reset();
    if (creneau) {
      this.form.setValue({jour: versSaisie(creneau.jour), heureDebut: heure(creneau.heureDebut), heureFin: heure(creneau.heureFin)});
    }
    this.modaleOuverte = true;
  }

  fermer(): void { if (!this.enregistrement) this.modaleOuverte = false; }

  enregistrer(): void {
    if (this.enregistrement) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = this.form.hasError('ordre')
        ? 'L’heure de fin doit être après l’heure de début.' : 'Indiquez le jour et les heures du créneau.';
      return;
    }
    const v = this.form.getRawValue();
    const corps: EmploiDuTemps = {...(this.selection ?? {}), jour: versApi(v.jour), heureDebut: v.heureDebut, heureFin: v.heureFin};
    const selection = this.selection;
    const requete = selection?.id
      ? this.service.modifierDisponibilite(selection.id, corps)
      : this.service.ajouterDisponibilite(corps);
    this.erreurFormulaire = '';
    this.enregistrement = true;
    requete.pipe(finalize(() => this.enregistrement = false)).subscribe({
      next: () => {
        this.modaleOuverte = false;
        this.snackBar.open(selection ? 'Créneau modifié.' : 'Créneau ajouté.', 'Fermer', {duration: 3000});
        this.charger();
      },
      error: e => this.erreurFormulaire = e?.error?.message || (typeof e?.error === 'string' && e.error)
        || 'Enregistrement impossible. Vérifiez qu’il ne chevauche pas un autre créneau.',
    });
  }

  supprimer(creneau: EmploiDuTemps): void {
    if (!creneau.id || this.suppression) return;
    const id = creneau.id;
    this.confirmations.confirmer({titre: 'Supprimer ce créneau ?', bouton: 'Supprimer', danger: true,
      texte: `${this.libelleJour(creneau.jour)}, ${heure(creneau.heureDebut)} – ${heure(creneau.heureFin)} ne sera plus proposé.`})
      .subscribe(ok => {
        if (!ok) return;
        this.suppression = id;
        this.service.supprimerDisponibilite(id).pipe(finalize(() => this.suppression = undefined)).subscribe({
          next: () => { this.snackBar.open('Créneau supprimé.', 'Fermer', {duration: 3000}); this.charger(); },
          error: () => this.snackBar.open('Suppression impossible : des rendez-vous y sont peut-être rattachés.', 'Fermer', {duration: 5000}),
        });
      });
  }
}
