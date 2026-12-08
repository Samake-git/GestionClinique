import { Analyse } from "./analyse.model";

export interface ResultatExamen {
  id: number;
  dateExamen?: Date | string;
  nomExamen: string;
  resultat: string;
  unite: string;
  norme: string;
  contexteReference?: string;
  commentaire?: string;
  analyse: Pick<Analyse, 'id'> & Partial<Analyse>;
}
