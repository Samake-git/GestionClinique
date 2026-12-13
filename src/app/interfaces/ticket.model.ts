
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
}

export interface Ticket {
  patientId?: number;
  patientAccueil?: PatientAccueil | null;
  id: number;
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
  /** Triage déjà saisi / consultation déjà ouverte (liste de l'accueil). */
  trie?: boolean | null;
  consulte?: boolean | null;
}

