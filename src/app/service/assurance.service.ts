import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ModeReglement } from './caisse.service';

export type TypeOrganisme = 'AMO' | 'INPS' | 'MUTUELLE' | 'ENTREPRISE' | 'ASSUREUR_PRIVE' | 'AUTRE';
export type QualiteAssure = 'ASSURE_PRINCIPAL' | 'CONJOINT' | 'ENFANT' | 'AUTRE_AYANT_DROIT';
export type SourcePriseEnCharge = 'FACTURE' | 'ORDONNANCE' | 'SEJOUR';
export type StatutBordereau = 'EN_PREPARATION' | 'ENVOYE' | 'REGLE';

/** Prise en charge affichée sur une facture, une ordonnance ou un séjour. */
export interface PriseEnChargeVue {
  id: number; organisme: string; convention: string; numeroAssure: string; qualite: QualiteAssure; taux: number;
  plafond: number | null; numeroBon: string | null; partAssureur: number; bordereau: string | null; montantRejete: number;
  finDroits: string | null;
}
export interface Convention {
  id: number; organismeId: number; nom: string; tauxActes: number; tauxPharmacie: number; tauxHospitalisation: number;
  plafondParDocument: number | null; actif: boolean;
}
export interface Organisme {
  id: number; nom: string; type: TypeOrganisme; telephone: string | null; email: string | null; adresse: string | null;
  delaiPaiementJours: number; actif: boolean; conventions: Convention[];
}
export interface Couverture {
  id: number; conventionId: number; organisme: string; convention: string; numeroAssure: string; qualite: QualiteAssure;
  assurePrincipal: string | null; debut: string; fin: string | null; resiliee: boolean; valide: boolean;
  tauxActes: number; tauxPharmacie: number; tauxHospitalisation: number; plafondParDocument: number | null;
}
export interface LigneBordereau {
  id: number; source: SourcePriseEnCharge; sourceId: number; sourceNumero?: number; patient: string; numeroAssure: string; numeroBon: string | null;
  date: string; taux: number; montantDocument: number; montantAssureur: number; montantRejete: number; motifRejet: string | null; pret: boolean;
  qualite?: QualiteAssure; assurePrincipal?: string | null; convention?: string;
}
export interface ResumeBordereau {
  id: number; numero: string; organismeId: number; organisme: string; debut: string; fin: string; statut: StatutBordereau;
  nombre: number; montant: number; rejete: number; accepte: number; recu: number; reste: number; creeLe: string;
  envoyeLe: string | null; echeance: string | null; enRetard: boolean;
}
export interface RecuOrganisme {
  id: number; montant: number; mode: ModeReglement; datePaiement: string; referenceExterne: string | null;
  annuleLe: string | null; motifAnnulation: string | null;
}
export interface DetailBordereau { resume: ResumeBordereau; adresseOrganisme: string | null;
  destinataire?: {type: TypeOrganisme; telephone: string | null; email: string | null; delaiPaiementJours: number} | null; lignes: LigneBordereau[]; paiements: RecuOrganisme[]; }
export interface Creance {
  organismeId: number; organisme: string; type: TypeOrganisme; aFacturer: number; documentsAFacturer: number;
  enAttente: number; enRetard: number; recu: number;
}
export interface FicheOrganisme {
  nom: string; type: TypeOrganisme; telephone: string | null; email: string | null; adresse: string | null;
  delaiPaiementJours: number | null; actif: boolean;
}
export interface FicheConvention {
  organismeId?: number; nom: string; tauxActes: number | null; tauxPharmacie: number | null; tauxHospitalisation: number | null;
  plafondParDocument: number | null; actif: boolean;
}
export interface FicheCouverture {
  conventionId: number | null; numeroAssure: string; qualite: QualiteAssure; assurePrincipal: string | null; debut: string | null; fin: string | null;
}

export const libellesTypes: Record<TypeOrganisme, string> = {
  AMO: 'AMO (CANAM)', INPS: 'INPS', MUTUELLE: 'Mutuelle', ENTREPRISE: 'Entreprise', ASSUREUR_PRIVE: 'Assureur privé', AUTRE: 'Autre',
};
export const libellesQualites: Record<QualiteAssure, string> = {
  ASSURE_PRINCIPAL: 'Assuré principal', CONJOINT: 'Conjoint', ENFANT: 'Enfant', AUTRE_AYANT_DROIT: 'Autre ayant droit',
};
export const libellesSources: Record<SourcePriseEnCharge, string> = {FACTURE: 'Facture', ORDONNANCE: 'Ordonnance', SEJOUR: 'Séjour'};
export const libellesStatuts: Record<StatutBordereau, string> = {EN_PREPARATION: 'En préparation', ENVOYE: 'Envoyé', REGLE: 'Réglé'};

@Injectable({providedIn: 'root'})
export class AssuranceService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/assurances';

  organismes() { return this.http.get<Organisme[]>(`${this.base}/organismes`, this.options()); }
  creerOrganisme(fiche: FicheOrganisme) { return this.http.post<Organisme[]>(`${this.base}/organismes`, fiche, this.options()); }
  modifierOrganisme(id: number, fiche: FicheOrganisme) { return this.http.put<Organisme[]>(`${this.base}/organismes/${id}`, fiche, this.options()); }
  creerConvention(fiche: FicheConvention) { return this.http.post<Organisme[]>(`${this.base}/conventions`, fiche, this.options()); }
  modifierConvention(id: number, fiche: FicheConvention) {
    return this.http.put<Organisme[]>(`${this.base}/conventions/${id}`, fiche, this.options());
  }

  couvertures(patientId: number) { return this.http.get<Couverture[]>(`${this.base}/patients/${patientId}/couvertures`, this.options()); }
  ajouterCouverture(patientId: number, fiche: FicheCouverture) {
    return this.http.post<Couverture[]>(`${this.base}/patients/${patientId}/couvertures`, fiche, this.options());
  }
  resilierCouverture(id: number) { return this.http.post<Couverture[]>(`${this.base}/couvertures/${id}/resilier`, {}, this.options()); }

  priseEnCharge(source: SourcePriseEnCharge, id: number) {
    return this.http.get<PriseEnChargeVue | null>(`${this.base}/prises-en-charge/${source}/${id}`, this.options());
  }
  appliquer(source: SourcePriseEnCharge, id: number, couvertureId: number, numeroBon: string | null) {
    return this.http.post<PriseEnChargeVue>(`${this.base}/prises-en-charge/${source}/${id}`, {couvertureId, numeroBon}, this.options());
  }
  retirer(source: SourcePriseEnCharge, id: number) {
    return this.http.delete<void>(`${this.base}/prises-en-charge/${source}/${id}`, this.options());
  }

  creances() { return this.http.get<Creance[]>(`${this.base}/creances`, this.options()); }
  aFacturer(organismeId: number) { return this.http.get<LigneBordereau[]>(`${this.base}/organismes/${organismeId}/a-facturer`, this.options()); }
  bordereaux() { return this.http.get<ResumeBordereau[]>(`${this.base}/bordereaux`, this.options()); }
  bordereau(id: number) { return this.http.get<DetailBordereau>(`${this.base}/bordereaux/${id}`, this.options()); }
  creerBordereau(organismeId: number, debut: string, fin: string) {
    return this.http.post<DetailBordereau>(`${this.base}/bordereaux`, {organismeId, debut, fin}, this.options());
  }
  retirerLigne(id: number, ligne: number) {
    return this.http.post<DetailBordereau | null>(`${this.base}/bordereaux/${id}/lignes/${ligne}/retirer`, {}, this.options());
  }
  abandonner(id: number) { return this.http.post<void>(`${this.base}/bordereaux/${id}/abandonner`, {}, this.options()); }
  envoyer(id: number) { return this.http.post<DetailBordereau>(`${this.base}/bordereaux/${id}/envoyer`, {}, this.options()); }
  rejeter(id: number, ligne: number, montant: number, motif: string | null) {
    return this.http.post<DetailBordereau>(`${this.base}/bordereaux/${id}/lignes/${ligne}/rejet`, {montant, motif}, this.options());
  }
  encaisser(id: number, reglement: {montant: number; mode: ModeReglement; reference: string; referenceExterne: string | null}) {
    return this.http.post<DetailBordereau>(`${this.base}/bordereaux/${id}/paiements`, reglement, this.options());
  }
  annulerPaiement(id: number, paiement: number, motif: string) {
    return this.http.post<DetailBordereau>(`${this.base}/bordereaux/${id}/paiements/${paiement}/annuler`, {motif}, this.options());
  }

  private options() {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}};
  }
}
