
export interface Consultation {
  ticketId?: number | null;
  id: number;
  description: string;
  note: string;
  dateCreation: string;
  medecin?: { id?: number; nom: string; prenom: string } | null;
  patient: {
    id: number;
    nom: string;
    prenom: string;
  };
}
