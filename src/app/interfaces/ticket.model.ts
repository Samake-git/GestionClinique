
export interface PatientAccueil {
  id: number;
  nom: string;
  prenom: string;
  phone: string | null;
  numeroDossier?: string | null;
  sexe?: string | null;
  age?: number | null;
  ageEstime?: boolean | null;
  dateNaissance?: string | null;
  /** Inscrit en vitesse à l’accueil : sexe et âge restent à saisir. */
  ficheACompleter?: boolean | null;
}

export interface Ticket {
  patientId?: number;
  patientAccueil?: PatientAccueil | null;
  id: number; numero?: number;
  description: string;
  tel: string;
  motifConsultation: {  // Un objet avec l'ID du motif
    id: number;
    prix: number;
    description: string;
    nom: string;
  };
  etat?: string;  // Optionnel : "En attente", "Pris en charge", "Traité"
  userId?: number;  // Optionnel : ID de l'utilisateur qui crée le ticket
  estPaye?: boolean;
  dateCreation?: string;
  medecinId?: number;  // Optionnel : ID du médecin qui prend en charge le ticket
  /** Libellé de l'état, le même partout : En attente, Pris en charge, En consultation, Traité. */
  etatLibelle?: string;
  /** Médecin qui a pris le ticket (null tant qu'il est en attente). */
  priseEnCharge?: {medecinId: number; medecin: string; le?: string | null} | null;
  /** Vrai quand le ticket est pris par la personne connectée. */
  prisParMoi?: boolean;
  /** Triage déjà saisi / consultation déjà ouverte (liste de l'accueil). */
  trie?: boolean | null;
  /** Médecin demandé à l'accueil (0 à l'envoi : n'importe lequel). */
  medecinSouhaite?: {id: number; nom: string} | null;
  consulte?: boolean | null;
}

