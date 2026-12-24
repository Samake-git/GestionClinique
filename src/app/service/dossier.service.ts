import { tap } from 'rxjs';
import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { RevisionTriage } from './triage.service';

export type CategorieAllergie = 'MEDICAMENT' | 'ALIMENT' | 'ENVIRONNEMENT' | 'AUTRE';
export type SeveriteAllergie = 'LEGERE' | 'MODEREE' | 'SEVERE';
export type CategorieAntecedent = 'MEDICAL' | 'CHIRURGICAL' | 'OBSTETRICAL' | 'FAMILIAL' | 'MODE_DE_VIE' | 'TRAITEMENT';
export type RangDiagnostic = 'PRINCIPAL' | 'SECONDAIRE';
export type CertitudeDiagnostic = 'SUSPECTE' | 'CONFIRME';

export interface IdentiteDossier {
  id: number;
  numeroDossier: string;
  nom: string;
  prenom: string;
  sexe: string | null;
  dateNaissance: string | null;
  dateNaissanceEstimee: boolean;
  age: number | null;
  ageLibelle: string | null;
  groupeSanguin: string | null;
  profession: string | null;
  phone: string | null;
  email: string | null;
  adresse: string | null;
  contactUrgenceNom: string | null;
  contactUrgenceTelephone: string | null;
  contactUrgenceLien: string | null;
  photo: string | null;
}

interface Tracee {
  id: number;
  saisiLe: string;
  auteur: string | null;
}

export interface AllergieDossier extends Tracee {
  agent: string;
  categorie: CategorieAllergie;
  severite: SeveriteAllergie;
  reaction: string | null;
  active: boolean;
  motifRetrait: string | null;
  dateRetrait: string | null;
}

export interface AntecedentDossier extends Tracee {
  categorie: CategorieAntecedent;
  libelle: string;
  codeCim10: string | null;
  depuis: string | null;
  precisions: string | null;
  actif: boolean;
  motifRetrait: string | null;
  dateRetrait: string | null;
}

export interface DiagnosticDossier extends Tracee {
  code: string;
  libelle: string;
  chapitre: string;
  rang: RangDiagnostic;
  certitude: CertitudeDiagnostic;
  date: string;
  note: string | null;
  consultationId: number | null; consultationNumero?: number;
  annule: boolean;
  motifAnnulation: string | null;
}

export interface ConsultationDossier {
  id: number; numero?: number;
  date: string | null;
  medecin: string | null;
  description: string | null;
  ticketId: number | null; ticketNumero?: number;
  diagnostics: string[];
}

export interface DossierPatient {
  identite: IdentiteDossier;
  allergies: AllergieDossier[];
  antecedents: AntecedentDossier[];
  diagnostics: DiagnosticDossier[];
  constantes: RevisionTriage[];
  consultations: ConsultationDossier[];
  nombreConsultations: number;
  hospitalisations: SejourDossier[];
}

export interface SejourDossier {
  id: number; entreeLe: string; sortieLe: string | null; enCours: boolean; unite: string; chambre: string; lit: string;
  motif: string; medecinReferent: string | null; modeSortie: string | null;
}

export interface CodeCim10 {
  code: string;
  libelle: string;
  chapitre: string;
}

export interface NouvelleAllergie {
  agent: string;
  categorie: CategorieAllergie;
  severite: SeveriteAllergie;
  reaction: string;
}

export interface NouvelAntecedent {
  categorie: CategorieAntecedent;
  libelle: string;
  codeCim10: string | null;
  depuis: string;
  precisions: string;
}

export interface NouveauDiagnostic {
  code: string;
  rang: RangDiagnostic;
  certitude: CertitudeDiagnostic;
  date: string | null;
  note: string;
  consultationId: number | null; consultationNumero?: number;
}

export const LIBELLES_ALLERGIE: Record<CategorieAllergie, string> = {
  MEDICAMENT: 'Médicament', ALIMENT: 'Aliment', ENVIRONNEMENT: 'Environnement', AUTRE: 'Autre',
};
export const LIBELLES_SEVERITE: Record<SeveriteAllergie, string> = {
  LEGERE: 'Légère', MODEREE: 'Modérée', SEVERE: 'Sévère',
};
export const LIBELLES_ANTECEDENT: Record<CategorieAntecedent, string> = {
  MEDICAL: 'Médical', CHIRURGICAL: 'Chirurgical', OBSTETRICAL: 'Gynéco-obstétrical', FAMILIAL: 'Familial',
  MODE_DE_VIE: 'Mode de vie', TRAITEMENT: 'Traitement au long cours',
};

export interface OuvertureDossier { jeton: string; expireLe: string; proprietaire: boolean; }
export interface MembreDossier { id: number; nom: string; role: string | null; proprietaire: boolean; depuis: string | null;
  specialite: string | null; service: string | null; visites: number; derniereVisite: string | null; }
export interface AccesDossier { proprietaire: boolean; membres: MembreDossier[]; medecinsDisponibles: MembreDossier[]; }

/** Dossier patient structuré : /api/dossiers et référentiel /api/cim10. */
@Injectable({providedIn: 'root'})
export class DossierService {
  private readonly http = inject(HttpClient);
  /** Jetons d'ouverture (mot de passe retapé), gardés en mémoire seulement : un rechargement redemande le mot de passe. */
  private readonly ouvertures = new Map<number, string>();

  estOuvert(patientId: number): boolean { return this.ouvertures.has(patientId); }
  oublier(patientId: number): void { this.ouvertures.delete(patientId); }

  ouvrir(patientId: number, motDePasse: string) {
    return this.http.post<OuvertureDossier>(`/api/dossiers/${patientId}/ouvrir`, {motDePasse}, this.options())
      .pipe(tap(o => this.ouvertures.set(patientId, o.jeton)));
  }

  acces(patientId: number) { return this.http.get<AccesDossier>(`/api/dossiers/${patientId}/acces`, this.options(patientId)); }
  associer(patientId: number, medecinId: number) {
    return this.http.post<AccesDossier>(`/api/dossiers/${patientId}/acces`, {medecinId}, this.options(patientId));
  }
  retirer(patientId: number, medecinId: number) {
    return this.http.delete<AccesDossier>(`/api/dossiers/${patientId}/acces/${medecinId}`, this.options(patientId));
  }
  confier(patientId: number, medecinId: number) {
    return this.http.put<void>(`/api/dossiers/${patientId}/proprietaire`, {medecinId}, this.options(patientId));
  }

  consulter(patientId: number) {
    return this.http.get<DossierPatient>(`/api/dossiers/${patientId}`, this.options(patientId));
  }

  rechercherCim10(terme: string) {
    return this.http.get<CodeCim10[]>('/api/cim10', {...this.options(), params: {q: terme}});
  }

  ajouterAllergie(patientId: number, demande: NouvelleAllergie) {
    return this.http.post<AllergieDossier>(`/api/dossiers/${patientId}/allergies`, demande, this.options(patientId));
  }

  retirerAllergie(patientId: number, id: number, motif: string) {
    return this.http.post<AllergieDossier>(`/api/dossiers/${patientId}/allergies/${id}/retirer`, {motif}, this.options(patientId));
  }

  ajouterAntecedent(patientId: number, demande: NouvelAntecedent) {
    return this.http.post<AntecedentDossier>(`/api/dossiers/${patientId}/antecedents`, demande, this.options(patientId));
  }

  retirerAntecedent(patientId: number, id: number, motif: string) {
    return this.http.post<AntecedentDossier>(`/api/dossiers/${patientId}/antecedents/${id}/retirer`, {motif}, this.options(patientId));
  }

  ajouterDiagnostic(patientId: number, demande: NouveauDiagnostic) {
    return this.http.post<DiagnosticDossier>(`/api/dossiers/${patientId}/diagnostics`, demande, this.options(patientId));
  }

  confirmerDiagnostic(patientId: number, id: number) {
    return this.http.post<DiagnosticDossier>(`/api/dossiers/${patientId}/diagnostics/${id}/confirmer`, {}, this.options(patientId));
  }

  annulerDiagnostic(patientId: number, id: number, motif: string) {
    return this.http.post<DiagnosticDossier>(`/api/dossiers/${patientId}/diagnostics/${id}/annuler`, {motif}, this.options(patientId));
  }

  private options(patientId?: number) {
    const headers: Record<string, string> = {Authorization: `Bearer ${jetonWeb()}`};
    const jeton = patientId === undefined ? undefined : this.ouvertures.get(patientId);
    if (jeton) headers['X-Ouverture-Dossier'] = jeton;
    return {headers};
  }
}
