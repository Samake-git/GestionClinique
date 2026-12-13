// patient.model.ts
export interface Patient {
    id: number;
    nom: string;
    prenom: string;
    email: string;
    phone: string;
    username: string;
    motDePasse: string;
    sexe: string;
    adresse: string;
    /** Âge en années, calculé par le serveur depuis la date de naissance. */
    age: number;
    ageActuel?: number | null;
    numeroDossier?: string | null;
    /** Date de naissance au format AAAA-MM-JJ. */
    dateNaissance?: string | null;
    dateNaissanceEstimee?: boolean | null;
    groupeSanguin?: string | null;
    profession?: string | null;
    contactUrgenceNom?: string | null;
    contactUrgenceTelephone?: string | null;
    contactUrgenceLien?: string | null;
    poids: string;
    ethenie: string;
    /** Rendu une seule fois, à la création ou à la réinitialisation de l'accès au portail. */
    accesPortail?: {identifiant: string; motDePasse: string} | null;
  }
