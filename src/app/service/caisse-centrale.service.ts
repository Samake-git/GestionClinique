import { ContexteSaisie, saisieDe } from '../hors-ligne/regles-hors-ligne';
import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ModeReglement } from './caisse.service';

export type SourceDu = 'VISITE' | 'PHARMACIE' | 'SEJOUR' | 'REEDUCATION' | 'PRESTATION';
export interface PatientCaisse { id: number; nom: string; numeroDossier: string | null; sexe: string | null; age: string | null; telephone: string | null; }
export interface Du {
  source: SourceDu; id: number; service: string; libelle: string; details: string[]; depuis: string | null;
  /** Numéro du document dans la structure (ticket, ordonnance, séjour…). */
  numero?: number;
  total: number; partAssureur: number; encaisse: number; reste: number; maximum: number; patientId: number;
  /** Éléments facturés (acte, analyse, médicament, nuitée, séance) avec quantité et prix unitaire. */
  elements: DetailFacture[];
  /** Ce que le patient doit payer maintenant : les éléments déjà réglés n'y sont plus (absent des copies reçues avant cette fonction). */
  aPayer?: DetailFacture[];
  /** Part de l'assurance sur ces éléments. */
  assurance?: number;
}
export interface DetailFacture { libelle: string; quantite: number | null; prixUnitaire: number | null; montant: number; }
export interface PatientDu { patient: PatientCaisse; total: number; depuis: string | null; services: string[]; dettes: Du[]; }
export interface Totaux {
  total: number; recus: number; annules: number; parMode: Partial<Record<string, number>>; parService: Record<string, number>; parCaissier: Record<string, number>;
  parMoyen?: Record<string, number>;
}
export type OrdreFile = 'recent' | 'ancien' | 'montant';
/** Le serveur n'envoie que les premiers patients : {@code nombre}, {@code totalDu} et {@code services} comptent toute la file, {@code trouves} ceux qui répondent à la recherche. */
export interface FileCaisse { patients: PatientDu[]; totalDu: number; aujourdhui: Totaux; nombre: number; services: Record<string, number>; trouves: number; }
export interface LigneRecu {
  source: SourceDu; service: string; sourceId: number; sourceNumero?: number; libelle: string; montant: number; resteApres: number;
  /** Seulement ce que le patient avait à payer ce jour-là (vide sur les tout premiers reçus). */
  details: DetailFacture[]; totalPrestation: number; partAssureur: number; dejaPaye: number;
  assurance?: number; avance?: number;
}
export interface RecuCaisse {
  id: number; numero: string; patient: PatientCaisse; emisLe: string; mode: ModeReglement; referenceExterne: string | null; total: number;
  remis: number | null; monnaie: number | null; caissier: string | null; lignes: LigneRecu[]; annuleLe: string | null; motifAnnulation: string | null;
  modeLibelle?: string | null;
  /** Paiement reçu pendant une coupure : reçu provisoire, le numéro définitif est donné à l'envoi. */
  gardee?: boolean;
}
export interface Situation { patient: PatientCaisse; totalDu: number; dettes: Du[]; recus: RecuCaisse[]; }
/** Paiement enregistré par un ancien écran, sans reçu de la caisse centrale. */
export interface PaiementSansRecu { le: string; service: string; libelle: string; montant: number; modeLibelle: string; }
export interface RecusPatient { patient: PatientCaisse; recus: RecuCaisse[]; autres: PaiementSansRecu[]; total: number; totalDu: number; }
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
  id: number; numero?: number; statut: StatutSession; caissierId: number; caissierAffiche?: string; caissier: string; ouverteLe: string; fondInitial: number; ouvertureAutomatique: boolean;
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

  file(recherche = '', ordre: OrdreFile = 'recent', service = '') {
    return this.http.get<FileCaisse>(`${this.base}/file`, {...this.options(), params: {recherche, ordre: ordre.toUpperCase(), service}});
  }
  patient(id: number) { return this.http.get<Situation>(`${this.base}/patients/${id}`, this.options()); }
  /** Lecture seule, pour les services qui veulent savoir si le patient a payé. */
  situation(id: number) { return this.http.get<Situation>(`${this.base}/patients/${id}/situation`, this.options()); }
  encaisser(patientId: number, demande: DemandeEncaissement, contexte: ContexteSaisie = {}) {
    return this.http.post<RecuCaisse>(`${this.base}/patients/${patientId}/encaissements`, demande, {...this.options(), context: saisieDe(contexte)});
  }
  /** Tous les reçus d'un patient, du plus récent au plus ancien. */
  recusDuPatient(id: number) { return this.http.get<RecusPatient>(`${this.base}/patients/${id}/recus`, this.options()); }
  /** Patients qui ont déjà payé, même s'ils ne doivent plus rien ; sans recherche, les derniers venus. */
  payeurs(recherche: string) { return this.http.get<PatientCaisse[]>(`${this.base}/recus/patients`, {...this.options(), params: {recherche}}); }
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

/** Ce qui reste à payer d'une dette, élément par élément. */
export function aPayer(du: Du): DetailFacture[] { return du.aPayer ?? du.elements ?? []; }
/** « Visite nº 12 » : le motif et les analyses sont déjà écrits dessous, s'ils sont à payer. */
export function titreLigne(l: {source: SourceDu; libelle: string; details?: DetailFacture[]}): string {
  return l.source === 'VISITE' && l.details?.length ? l.libelle.split(' · ')[0] : l.libelle;
}
/** Ce qui a été payé sur un reçu, en quelques mots. */
export function resumeRecu(r: RecuCaisse): string {
  return r.lignes.flatMap(l => l.details?.length ? l.details.map(d => d.libelle + (d.quantite && d.quantite > 1 ? ` × ${d.quantite}` : '')) : [l.libelle]).join(', ');
}

export const ICONES_SOURCE: Record<SourceDu, string> = {
  VISITE: 'medical_services', PHARMACIE: 'medication', SEJOUR: 'bed', REEDUCATION: 'accessible_forward', PRESTATION: 'pregnant_woman',
};
