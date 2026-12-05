import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  Choix, Cpn, DossierGrossesse, libelle, libellesAlimentation, libellesAllaitement, libellesAnesthesie, libellesCicatrice, libellesCordon,
  libellesDelivrance, libellesEtatMere, libellesGlobe, libellesInterpretation, libellesIssues, libellesLiquide, libellesLochies, libellesModes,
  libellesObservance, libellesPerinee, libellesProteinurie, libellesQualification, libellesResultat, libellesRisques, libellesSaignement,
  libellesSeins, libellesSexes, libellesStatuts, libellesUterotonique, MaterniteService, Referentiels, sa,
} from '../service/maternite.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';
import { CourbesGrossesseComponent, huAnormale } from './courbes-grossesse.component';

/** Carnet de santé de la mère et de l'enfant : tout le dossier de grossesse, prêt à imprimer. */
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, RouterLink, CourbesGrossesseComponent],
  templateUrl: './carnet.component.html',
  styleUrl: './carnet.component.css',
})
export class CarnetComponent implements OnInit, OnDestroy {
  private readonly service = inject(MaterniteService);
  private readonly structures = inject(StructureService);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private stylePage?: HTMLStyleElement;
  readonly sa = sa;
  readonly libelle = libelle;
  readonly huAnormale = huAnormale;
  readonly l = {
    risques: libellesRisques, statuts: libellesStatuts, proteinuries: libellesProteinurie, modes: libellesModes, delivrances: libellesDelivrance,
    perinees: libellesPerinee, etatsMere: libellesEtatMere, sexes: libellesSexes, issues: libellesIssues, lochies: libellesLochies,
    allaitements: libellesAllaitement, liquides: libellesLiquide, qualifications: libellesQualification, uterotoniques: libellesUterotonique,
    anesthesies: libellesAnesthesie, seins: libellesSeins, cicatrices: libellesCicatrice, cordons: libellesCordon, globes: libellesGlobe,
    saignements: libellesSaignement, interpretations: libellesInterpretation, resultats: libellesResultat, observances: libellesObservance,
    alimentations: libellesAlimentation,
  };
  readonly imprimeLe = new Date();

  dossier?: DossierGrossesse;
  ref?: Referentiels;
  structure?: StructureOfficielle;
  logoUrl?: string;
  erreur = '';
  /** Le statut VIH est confidentiel : la section PTME peut être retirée de l'impression. */
  avecPtme = true;

  get cpn(): Cpn[] { return (this.dossier?.consultations ?? []).filter(c => !c.annuleLe); }

  /** Préventions datées : doses de TPI et de VAT données en CPN. */
  get preventions(): {date: string; sa: number; quoi: string}[] {
    const liste: {date: string; sa: number; quoi: string}[] = [];
    for (const c of this.cpn) {
      if (c.dosePaludisme) liste.push({date: c.faiteLe, sa: c.ageGestationnel, quoi: `TPI (SP) dose ${c.dosePaludisme}`});
      if (c.doseTetanos) liste.push({date: c.faiteLe, sa: c.ageGestationnel, quoi: `VAT ${c.doseTetanos}`});
    }
    return liste;
  }

  /** Conseils donnés au fil des CPN, sans doublon, avec la date de la première fois. */
  get conseils(): {libelle: string; date: string}[] {
    const vus = new Map<string, string>();
    for (const c of this.cpn) for (const code of c.conseils) if (!vus.has(code)) vus.set(code, c.faiteLe);
    return [...vus].map(([code, date]) => ({libelle: libelle(this.ref?.conseils, code), date}));
  }

  get antecedentsGroupes(): {nom: string; libelles: string[]}[] {
    const groupes: {nom: string; libelles: string[]}[] = [];
    for (const code of this.dossier?.antecedentsCoches ?? []) {
      const c = this.ref?.antecedents.find(x => x.code === code);
      const nom = c?.groupe ?? 'Autres';
      let g = groupes.find(x => x.nom === nom);
      if (!g) groupes.push(g = {nom, libelles: []});
      g.libelles.push(c?.libelle ?? code);
    }
    return groupes;
  }

  /** A5 par défaut, comme les carnets standard ; A4 reste possible pour l'archive. */
  format: 'A5' | 'A4' = 'A5';

  /** Signes de danger rappelés à la mère sur la page de garde. */
  readonly signesDanger = [
    'Saignement par le vagin', 'Maux de tête violents, vision trouble', 'Convulsions ou perte de connaissance',
    'Fièvre, grande fatigue', 'Douleurs fortes au ventre', 'Perte des eaux avant le travail',
    'Le bébé bouge moins ou ne bouge plus', 'Gonflement du visage et des mains', 'Respiration difficile',
  ];

  /** Calendrier OMS des 8 contacts : date de chaque contact d'après le début de la grossesse, coché s'il a eu lieu. */
  get rendezVousOms(): {sa: number; date: Date; fait: boolean}[] {
    const debut = this.dossier?.debut;
    if (!debut) return [];
    const faites = this.cpn.map(c => Math.floor(c.ageGestationnel / 7));
    // Un contact est fait si une CPN tombe dans sa fenêtre : après le contact précédent, jusqu'à une semaine après la date prévue.
    return (this.ref?.calendrierCpn ?? [12, 20, 26, 30, 34, 36, 38, 40]).map((sa, i, liste) => {
      const apres = i === 0 ? -1 : liste[i - 1] + 1;
      return {sa, date: new Date(Date.parse(`${debut}T12:00:00Z`) + sa * 7 * 86_400_000),
        fait: faites.some(f => f > apres && f <= sa + 1)};
    });
  }

  changerFormat(f: 'A5' | 'A4'): void { this.format = f; this.reglerPage(); }

  private reglerPage(): void {
    if (!this.stylePage) {
      this.stylePage = this.document.createElement('style');
      this.document.head.appendChild(this.stylePage);
    }
    this.stylePage.textContent = this.format === 'A5' ? '@page { size: A5 portrait; margin: 8mm; }' : '@page { size: A4 portrait; margin: 12mm; }';
  }

  ngOnInit(): void {
    this.reglerPage();
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.service.referentiels().subscribe({next: r => this.ref = r});
    this.service.dossier(id).subscribe({
      next: d => this.dossier = d,
      error: e => this.erreur = e.status === 404 ? 'Cette grossesse n’existe pas.' : 'Impossible de charger le carnet.',
    });
    this.structures.lire().subscribe({next: s => {
      this.structure = s;
      if (s.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
    }});
  }

  ngOnDestroy(): void { if (this.logoUrl) URL.revokeObjectURL(this.logoUrl); this.stylePage?.remove(); }

  libelles(liste: Choix[] | undefined, codes: string[] | null | undefined): string {
    return (codes ?? []).map(c => libelle(liste, c)).join(', ') || '—';
  }

  ta(s: number | null | undefined, d: number | null | undefined): string { return s == null ? '—' : `${s}/${d}`; }

  oui(v: boolean | null | undefined): string { return v == null ? '—' : v ? 'Oui' : 'Non'; }

  duree(minutes: number | null | undefined): string {
    if (minutes == null) return '—';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : `${m} min`;
  }

  preventionsDe(c: Cpn): string {
    return [c.dosePaludisme ? `TPI ${c.dosePaludisme}` : null, c.doseTetanos ? `VAT ${c.doseTetanos}` : null, c.ferAcideFolique ? 'Fer' : null,
      c.moustiquaire ? 'MILDA' : null, c.deparasitage ? 'Déparas.' : null].filter(Boolean).join(' · ') || '—';
  }

  imprimer(): void { window.print(); }
}
