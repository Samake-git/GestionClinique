import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Cpn, sa } from '../service/maternite.service';

/** Repères cliniques, identiques à ceux du serveur (AlertesMaternite). */
export const HU_MAXIMUM = 35;
export const HU_MINIMUM_TERME = 29;

type Point = {x: number; y: number; valeur: number; libelle: string; anormal: boolean};

/** Hauteur utérine anormale : > 35 cm, < 29 cm à terme, ou discordante (± 4 cm de SA − 4) après 20 SA. */
export function huAnormale(hu: number, jours: number): boolean {
  return hu > HU_MAXIMUM || (jours >= 37 * 7 && hu < HU_MINIMUM_TERME) || (jours >= 20 * 7 && Math.abs(hu - (jours / 7 - 4)) > 4);
}

function ligne(points: Point[]): string { return points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '); }

/** Les deux courbes de la grossesse : BCF + hauteur utérine par CPN, et hauteur utérine selon les SA, avec alertes. */
@Component({
  selector: 'app-courbes-grossesse',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './courbes-grossesse.component.html',
  styleUrl: './courbes-grossesse.component.css',
})
export class CourbesGrossesseComponent {
  readonly consultations = input.required<Cpn[]>();
  readonly huMax = HU_MAXIMUM;
  readonly huMinTerme = HU_MINIMUM_TERME;

  /** Courbe 1 : BCF et hauteur utérine à chaque CPN (deux axes), avec les points anormaux en rouge. */
  get courbeBcfHu() {
    const cpn = this.consultations().filter(c => c.hauteurUterine !== null || c.bruitsCoeur !== null);
    const n = Math.max(cpn.length, 2);
    const x = (i: number) => 46 + i * (408 / (n - 1));
    const yHu = (cm: number) => 200 - Math.min(Math.max(cm, 0), 45) / 45 * 180;
    const yBcf = (b: number) => 200 - (Math.min(Math.max(b, 60), 200) - 60) / 140 * 180;
    const hu: Point[] = [];
    const bcf: Point[] = [];
    cpn.forEach((c, i) => {
      const s = Math.floor(c.ageGestationnel / 7);
      if (c.hauteurUterine !== null) {
        hu.push({x: x(i), y: yHu(c.hauteurUterine), valeur: c.hauteurUterine, libelle: `CPN ${c.numero} · ${s} SA`,
          anormal: huAnormale(c.hauteurUterine, c.ageGestationnel)});
      }
      if (c.bruitsCoeur !== null) {
        bcf.push({x: x(i), y: yBcf(c.bruitsCoeur), valeur: c.bruitsCoeur, libelle: `CPN ${c.numero} · ${s} SA`,
          anormal: c.bruitsCoeur < 110 || c.bruitsCoeur > 160});
      }
    });
    return {
      cpn: cpn.map((c, i) => ({x: x(i), numero: c.numero, sa: Math.floor(c.ageGestationnel / 7)})),
      hu, bcf, ligneHu: ligne(hu), ligneBcf: ligne(bcf),
      bandeBcf: {y: yBcf(160), h: yBcf(110) - yBcf(160)}, yHuMax: yHu(HU_MAXIMUM),
      gradHu: [0, 10, 20, 30, 40].map(v => ({v, y: yHu(v)})), gradBcf: [80, 110, 140, 160, 200].map(v => ({v, y: yBcf(v)})),
    };
  }

  /** Courbe 2 : hauteur utérine selon les semaines d'aménorrhée, zone attendue (SA − 4 ± 3 cm) et seuils d'alerte. */
  get courbeSaHu() {
    const x = (s: number) => 46 + (Math.min(Math.max(s, 12), 42) - 12) / 30 * 408;
    const y = (cm: number) => 200 - Math.min(Math.max(cm, 0), 45) / 45 * 180;
    const points: Point[] = this.consultations().filter(c => c.hauteurUterine !== null).map(c => ({
      x: x(c.ageGestationnel / 7), y: y(c.hauteurUterine!), valeur: c.hauteurUterine!,
      libelle: `${sa(c.ageGestationnel)} (CPN ${c.numero})`, anormal: huAnormale(c.hauteurUterine!, c.ageGestationnel),
    }));
    const haut = [16, 20, 24, 28, 32, 36, 40, 42].map(s => `${x(s)},${y(s - 4 + 3)}`).join(' ');
    const bas = [42, 40, 36, 32, 28, 24, 20, 16].map(s => `${x(s)},${y(s - 4 - 3)}`).join(' ');
    return {
      points, ligne: ligne(points), zone: `${haut} ${bas}`, mediane: [16, 42].map(s => `${x(s)},${y(s - 4)}`).join(' '),
      yMax: y(HU_MAXIMUM), yMinTerme: y(HU_MINIMUM_TERME), xTerme: x(37), xFin: x(42),
      gradSa: [12, 16, 20, 24, 28, 32, 36, 40].map(v => ({v, x: x(v)})), gradHu: [0, 10, 20, 30, 40].map(v => ({v, y: y(v)})),
    };
  }

  /** Points hors norme des deux courbes, expliqués en clair sous les graphiques. */
  get anomaliesCourbes(): string[] {
    const textes: string[] = [];
    for (const c of this.consultations()) {
      const s = sa(c.ageGestationnel);
      const hu = c.hauteurUterine;
      if (hu !== null && hu > HU_MAXIMUM) textes.push(`CPN ${c.numero} (${s}) : hauteur utérine ${hu} cm > ${HU_MAXIMUM} cm — macrosomie, hydramnios ou grossesse multiple à rechercher.`);
      else if (hu !== null && c.ageGestationnel >= 37 * 7 && hu < HU_MINIMUM_TERME) textes.push(`CPN ${c.numero} (${s}) : hauteur utérine ${hu} cm < ${HU_MINIMUM_TERME} cm à terme — retard de croissance ou oligoamnios à rechercher.`);
      else if (hu !== null && c.ageGestationnel >= 20 * 7 && Math.abs(hu - (c.ageGestationnel / 7 - 4)) > 4) textes.push(`CPN ${c.numero} (${s}) : hauteur utérine ${hu} cm discordante avec l’âge gestationnel.`);
      if (c.bruitsCoeur !== null && (c.bruitsCoeur < 110 || c.bruitsCoeur > 160)) textes.push(`CPN ${c.numero} (${s}) : BCF ${c.bruitsCoeur}/min hors de 110–160 — ${c.bruitsCoeur < 110 ? 'bradycardie' : 'tachycardie'} fœtale.`);
    }
    return textes;
  }
}
