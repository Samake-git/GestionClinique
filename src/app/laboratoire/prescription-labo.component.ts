import { DecimalPipe } from '@angular/common';
import { Component, effect, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { TypeAnalyse } from '../interfaces/type-analyse.model';
import { BilanLabo, duree, LaboratoireService, Prescription, Priorite } from '../service/laboratoire.service';
import { ModaleComponent } from '../shared/modale.component';

/** Prescription d’examens pour une consultation : bilans, examens à l’unité, priorité et renseignements cliniques. */
@Component({
  selector: 'app-prescription-labo',
  standalone: true,
  imports: [DecimalPipe, FormsModule, MatIconModule, ModaleComponent],
  templateUrl: './prescription-labo.component.html',
  styleUrl: './prescription-labo.component.css',
})
export class PrescriptionLaboComponent {
  readonly ouvert = input(false);
  readonly consultationId = input.required<number>();
  readonly types = input<TypeAnalyse[]>([]);
  /** Code catalogue du bilan à cocher d’office (ex. PRENATAL quand la prescription vient de la maternité). */
  readonly bilanPropose = input<string | null>(null);
  /** Renseignements cliniques préremplis par le service demandeur. */
  readonly renseignementsProposes = input<string>('');
  /** Nom du patient, pour retrouver la demande dans les saisies en attente. */
  readonly patientNom = input('');
  readonly fermee = output<void>();
  readonly prescrit = output<Prescription>();
  private readonly labo = inject(LaboratoireService);
  readonly duree = duree;

  bilans: BilanLabo[] = [];
  bilanId: number | null = null;
  choisis = new Set<number>();
  recherche = '';
  priorite: Priorite = 'ROUTINE';
  renseignements = '';
  envoi = false;
  erreur = '';

  constructor() {
    effect(() => {
      if (!this.ouvert()) return;
      this.bilanId = null;
      this.choisis.clear();
      this.recherche = '';
      this.priorite = 'ROUTINE';
      this.renseignements = this.renseignementsProposes();
      this.erreur = '';
      const propose = this.bilanPropose();
      this.labo.bilans().subscribe({next: bilans => {
        this.bilans = bilans.filter(b => b.actif);
        if (propose) this.bilanId = this.bilans.find(b => b.codeCatalogue === propose)?.id ?? null;
      }, error: () => this.bilans = []});
    });
  }

  get bilan(): BilanLabo | undefined {
    return this.bilans.find(b => b.id === this.bilanId);
  }

  choisirBilan(bilan: BilanLabo): void {
    this.bilanId = this.bilanId === bilan.id ? null : bilan.id;
  }

  /** Examens couverts par le bilan choisi : déjà comptés, la case est cochée et verrouillée. */
  dansBilan(type: TypeAnalyse): boolean {
    return !!this.bilan?.examens.some(e => e.typeId === type.id);
  }

  basculer(type: TypeAnalyse): void {
    if (this.dansBilan(type)) return;
    if (this.choisis.has(type.id)) this.choisis.delete(type.id);
    else this.choisis.add(type.id);
  }

  get groupes(): {discipline: string; types: TypeAnalyse[]}[] {
    const motif = this.recherche.trim().toLocaleLowerCase('fr');
    const visibles = this.types().filter(t => !motif || t.nom.toLocaleLowerCase('fr').includes(motif));
    const disciplines = [...new Set(visibles.map(t => t.discipline || 'Autres examens'))];
    return disciplines.map(discipline => ({discipline, types: visibles.filter(t => (t.discipline || 'Autres examens') === discipline)}));
  }

  get selection(): TypeAnalyse[] {
    const ids = new Set([...(this.bilan?.examens.map(e => e.typeId) ?? []), ...this.choisis]);
    return this.types().filter(t => ids.has(t.id));
  }

  get total(): number {
    return this.selection.reduce((somme, type) => somme + Math.round(type.prix), 0);
  }

  delai(type: TypeAnalyse): number {
    return this.priorite === 'URGENT' ? (type.delaiUrgence ?? 120) : (type.delaiRoutine ?? 1440);
  }

  prescrire(): void {
    if (!this.selection.length || this.envoi) return;
    this.envoi = true;
    this.erreur = '';
    this.labo.prescrire({consultationId: this.consultationId(), bilanId: this.bilanId, typeIds: [...this.choisis],
      priorite: this.priorite, renseignements: this.renseignements.trim()}, this.types().filter(t => this.choisis.has(t.id!)).map(t => t.nom), this.patientNom() || undefined)
      .pipe(finalize(() => this.envoi = false)).subscribe({
        next: prescription => this.prescrit.emit(prescription),
        error: erreur => this.erreur = erreur.error?.detail || 'Impossible d’enregistrer la prescription.',
      });
  }

  fermer(): void {
    if (!this.envoi) this.fermee.emit();
  }
}
