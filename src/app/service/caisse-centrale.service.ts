import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ModeReglement } from './caisse.service';

export type SourceDu = 'VISITE' | 'PHARMACIE' | 'SEJOUR' | 'REEDUCATION' | 'PRESTATION';
export interface PatientCaisse { id: number; nom: string; numeroDossier: string | null; sexe: string | null; age: string | null; telephone: string | null; }
export interface Du {
  source: SourceDu; id: number; service: string; libelle: string; details: string[]; depuis: string | null;
  total: number; partAssureur: number; encaisse: number; reste: number; maximum: number; patientId: number;
  /** Éléments facturés (acte, analyse, médicament, nuitée, séance) avec quantité et prix unitaire. */
  elements: DetailFacture[];
}
export interface DetailFacture { libelle: string; quantite: number | null; prixUnitaire: number | null; montant: number; }
export interface PatientDu { patient: PatientCaisse; total: number; depuis: string | null; services: string[]; dettes: Du[]; }
export interface Totaux {
  total: number; recus: number; annules: number; parMode: Partial<Record<string, number>>; parService: Record<string, number>; parCaissier: Record<string, number>;
  parMoyen?: Record<string, number>;
}
export interface FileCaisse { patients: PatientDu[]; totalDu: number; aujourdhui: Totaux; }
export interface LigneRecu {
  source: SourceDu; service: string; sourceId: number; libelle: string; montant: number; resteApres: number;
  /** Détail figé au paiement (vide sur les reçus émis avant cette fonction). */
  details: DetailFacture[]; totalPrestation: number; partAssureur: number; dejaPaye: number;
}
export interface RecuCaisse {
  id: number; numero: string; patient: PatientCaisse; emisLe: string; mode: ModeReglement; referenceExterne: string | null; total: number;
  remis: number | null; monnaie: number | null; caissier: string | null; lignes: LigneRecu[]; annuleLe: string | null; motifAnnulation: string | null;
  modeLibelle?: string | null;
}
export interface Situation { patient: PatientCaisse; totalDu: number; dettes: Du[]; recus: RecuCaisse[]; }
export interface Journal { jour: string; recus: RecuCaisse[]; totaux: Totaux; }
export interface TarifActe { acte: string; libelle: string; module: string; montant: number; }
export interface DemandeEncaissement {
  mode: ModeReglement; reference: string; referenceExterne: string | null; remis: number | null;
  lignes: {source: SourceDu; id: number; montant: number}[];
  modePaiementId?: number | null;
}
/** Moyen de paiement accepté par la structure (id null : famille par défaut, rien de configuré). */
export interface ModePaiement {
  id: number | null; famille: ModeReglement; libelle: string; titulaire: string | null; numero: string | null;
  instructions: string | null; referenceObligatoire: boolean; actif: boolean; ordre: number;
  modifieLe?: string | null; modifiePar?: string | null;
}

export interface TotauxSession { especes: number; mobile: number; carte: number; virement: number; directs: number; sorties: number; recus: number; annules: number; }
export type StatutSession = 'OUVERTE' | 'CLOTUREE' | 'VISEE';
export interface SessionCaisse {
  id: number; statut: StatutSession; caissierId: number; caissier: string; ouverteLe: string; fondInitial: number; ouvertureAutomatique: boolean;
  encaisse: TotauxSession; attenduEspeces: number; clotureLe: string | null; billetage: Record<string, number>; especesComptees: number;
  mobileDeclare: number; carteDeclare: number; virementDeclare: number; ecartEspeces: number; ecartElectronique: number;
  justification: string | null; fondLaisse: number; versement: number; signatureCaissier: string | null;
  viseLe: string | null; viseParNom: string | null; commentaireVisa: string | null; recus: RecuCaisse[];
}
export interface SessionCourante { session: SessionCaisse | null; fondPropose: number; coupures: Record<string, number>; }
export interface ResumeSessions { du: string; au: string; sessions: number; ouvertes: number; aViser: number; encaisse: number; ecartEspeces: number;
  sessionsAvecEcart: number; liste: SessionCaisse[]; }
export interface DemandeCloture { billetage: Record<string, number>; mobileDeclare: number; carteDeclare: number; virementDeclare: number;
  justification: string; fondLaisse: number; signature: string; }

/** Caisse centrale : tous les paiements de tous les services passent par ici. */
@Injectable({providedIn: 'root'})
export class CaisseCentraleService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/caisse';

  file(recherche = '') { return this.http.get<FileCaisse>(`${this.base}/file`, {...this.options(), params: {recherche}}); }
  patient(id: number) { return this.http.get<Situation>(`${this.base}/patients/${id}`, this.options()); }
  /** Lecture seule, pour les services qui veulent savoir si le patient a payé. */
  situation(id: number) { return this.http.get<Situation>(`${this.base}/patients/${id}/situation`, this.options()); }
  encaisser(patientId: number, demande: DemandeEncaissement) {
    return this.http.post<RecuCaisse>(`${this.base}/patients/${patientId}/encaissements`, demande, this.options());
  }
  journal(jour?: string) { return this.http.get<Journal>(`${this.base}/recus`, {...this.options(), params: jour ? {jour} : {}}); }
  recu(id: number) { return this.http.get<RecuCaisse>(`${this.base}/recus/${id}`, this.options()); }
  annuler(id: number, motif: string) { return this.http.post<RecuCaisse>(`${this.base}/recus/${id}/annuler`, {motif}, this.options()); }
  /** Moyens que la caisse propose (ceux de la structure, sinon les quatre familles). */
  modes() { return this.http.get<ModePaiement[]>(`${this.base}/modes`, this.options()); }
  // Sessions de caisse : ouverture, clôture (billetage, écarts, signature) et visa de la direction.
  sessionCourante() { return this.http.get<SessionCourante>(`${this.base}/sessions/courante`, this.options()); }
  ouvrirSession(fondInitial: number) { return this.http.post<SessionCaisse>(`${this.base}/sessions/ouvrir`, {fondInitial}, this.options()); }
  cloturerSession(id: number, demande: DemandeCloture) { return this.http.post<SessionCaisse>(`${this.base}/sessions/${id}/cloturer`, demande, this.options()); }
  sessions(du?: string, au?: string) {
    const params: Record<string, string> = {};
    if (du) params['du'] = du;
    if (au) params['au'] = au;
    return this.http.get<ResumeSessions>(`${this.base}/sessions`, {...this.options(), params});
  }
  session(id: number) { return this.http.get<SessionCaisse>(`${this.base}/sessions/${id}`, this.options()); }
  viserSession(id: number, commentaire: string) { return this.http.post<SessionCaisse>(`${this.base}/sessions/${id}/viser`, {commentaire}, this.options()); }
  tarifs() { return this.http.get<TarifActe[]>(`${this.base}/tarifs`, this.options()); }
  fixerTarifs(tarifs: TarifActe[]) { return this.http.put<TarifActe[]>(`${this.base}/tarifs`, tarifs, this.options()); }

  private options() { return {headers: {Authorization: `Bearer ${jetonWeb()}`}}; }
}

export const MODES_REGLEMENT: {cle: ModeReglement; libelle: string; icone: string}[] = [
  {cle: 'ESPECES', libelle: 'Espèces', icone: 'payments'}, {cle: 'MOBILE_MONEY', libelle: 'Mobile Money', icone: 'smartphone'},
  {cle: 'CARTE', libelle: 'Carte', icone: 'credit_card'}, {cle: 'VIREMENT', libelle: 'Virement', icone: 'account_balance'},
];

export const ICONE_FAMILLE: Record<ModeReglement, string> = {
  ESPECES: 'payments', MOBILE_MONEY: 'smartphone', CARTE: 'credit_card', VIREMENT: 'account_balance',
};

export const ICONES_SOURCE: Record<SourceDu, string> = {
  VISITE: 'medical_services', PHARMACIE: 'medication', SEJOUR: 'bed', REEDUCATION: 'accessible_forward', PRESTATION: 'pregnant_woman',
};
