
export interface Consultation {
  ticketId?: number | null;
  id: number;
  description: string;
  note: string;
  dateCreation: string;
  patient: {
    id: number;
    nom: string;
    prenom: string;
  };
}
