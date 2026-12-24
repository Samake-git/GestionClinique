import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PapierService } from '../shared/papier.service';
import { SoinsService } from '../service/soins.service';
import { FeuilleTemperatureComponent } from './feuille-temperature.component';

/** Exercice d'application donné par l'institut (05/10/2026) : T°, pouls, respiration, T.A. et diurèse. */
const releve = (id: number, priseLe: string, v: object) => ({id, priseLe, temperature: null, tensionSystolique: null, tensionDiastolique: null,
  pouls: null, frequenceRespiratoire: null, saturation: null, glycemie: null, diurese: null, douleur: null, commentaire: null, auteur: null, ...v});

describe('Feuille de température', () => {
  const ouvrir = (constantes: object[]) => {
    TestBed.configureTestingModule({imports: [FeuilleTemperatureComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      {provide: ActivatedRoute, useValue: {snapshot: {paramMap: new Map([['id', '1']])}}},
      {provide: PapierService, useValue: {charger: () => Promise.resolve(), structure: () => null}},
      {provide: SoinsService, useValue: {feuilleTemperature: () => of({sejourId: 1, entreeLe: '2026-10-05T07:00:00Z', sortieLe: '2026-10-09T20:00:00Z', constantes, lignes: []})}}]});
    const page = TestBed.createComponent(FeuilleTemperatureComponent);
    page.detectChanges();
    return page;
  };

  it('trace comme sur le papier : milieu des cases M et S, diurèse sur la journée', () => {
    const page = ouvrir([
      releve(1, '2026-10-05T07:10:00Z', {temperature: 39.8, pouls: 96, frequenceRespiratoire: 20, tensionSystolique: 130, tensionDiastolique: 80, diurese: 1200}),
      releve(2, '2026-10-05T18:00:00Z', {temperature: 39.2, pouls: 104, frequenceRespiratoire: 22, tensionSystolique: 120, tensionDiastolique: 70})]);
    const c = page.componentInstance, t = c.pages[0].trace;
    expect(t.temperature.map(p => p.x)).toEqual([8, 24]);
    expect(t.temperature[0].y).toBeCloseTo(c.y(39.8));
    expect(t.pouls[0].y).toBeCloseTo(c.y(37.8));
    expect(t.respiration[0].y).toBeCloseTo(c.y(38));
    expect(t.tension[0].y).toBeCloseTo(c.y(37.6));
    expect(t.tension[0].y + t.tension[0].hauteur).toBeCloseTo(c.y(36.6));
    expect(t.diurese.length).toBe(1);
    expect(t.diurese[0].y).toBeCloseTo(c.y(37.4));
    expect(page.nativeElement.querySelectorAll('ellipse.normale').length).toBe(5);
  });

  it('garde le dernier relevé de la case, mesure par mesure, et additionne la diurèse du jour', () => {
    const t = ouvrir([
      releve(3, '2026-10-06T10:00:00Z', {pouls: 90, diurese: 500}),
      releve(1, '2026-10-06T06:00:00Z', {temperature: 39, pouls: 110, diurese: 400}),
      releve(2, '2026-10-06T12:00:00Z', {diurese: 300})]).componentInstance.pages[0].trace;
    expect(t.temperature.length).toBe(1);
    expect(t.pouls.length).toBe(1);
    expect(t.pouls[0].bulle).toContain('Pouls 90');
    expect(t.diurese[0].ml).toBe(1200);
  });
});
