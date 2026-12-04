
import { Permission } from './permission.model';

export interface Utilisateur {
  id?: number;
  nom: string;
  prenom: string;
  username: string;
  motDePasse: string;
  phone: string;
  email: string;
  sexe: string;
  adresse: string;
  specialite: string;
  numeroOrdre?: string | null;
  RoleType: {
    id: number;
  };
  Department : {
    id: number;
  };
  permissions?: Permission[] | null;
}
