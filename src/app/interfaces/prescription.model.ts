
export interface Prescription {
    id: number; numero?: number;
    datePrescription?: string;
    commentaire?: string;
    consultationId?: number | null; consultationNumero?: number;
    poidsPatient?: number | null;
    patient?: { id: number; nom: string; prenom: string;     phone: string; sexe: string; adresse: string;
      age: number; ageActuel?: number | null;
      poids: string;
      ethnie: string; };
    medecin?: { id: number; nom: string; prenom: string,  phone: string; email: string; specialite: string; numeroOrdre?: string | null;};
  }
  
  export interface PrescriptionDetail {
    id?: number;
    nomMedicament?: string;
    dosage?: string;
    frequence?: string;
    duree?: string;
    instructions?: string;
    datePremierDose?: string;
    heurePremierDose?: Date;
    forme?: string | null;
    voie?: string | null;
    quantite?: string | null;
    renouvellements?: number | null;
    nonSubstituable?: boolean | null;
  }

  /** Ce que le prescripteur doit voir avant d’écrire. */
  export interface ContexteOrdonnance {
    patientId: number; patient: string; numeroDossier?: string | null; age?: string | null; ageAnnees?: number | null;
    sexe?: string | null; poids?: number | null; poidsSource?: string | null; allergies: string[]; allergiesMedicamenteuses: string[];
  }
  export interface MedicamentSuggere { nom: string; forme?: string | null; voie?: string | null; source: 'STOCK' | 'CATALOGUE' | 'HISTORIQUE' | 'LISTE'; stock?: number | null; presentation?: string | null; }
  export interface AlerteOrdonnance { niveau: 'DANGER' | 'ATTENTION'; message: string; }