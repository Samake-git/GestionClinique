import { Department } from './department.model';
import { Permission } from './permission.model';
import { RoleType } from './user';
export interface Utilisateurs {
    id: number;
    nom: string;
    prenom: string;
    username: string;
    phone: string;
    email: string;
    sexe: string;
    adresse: string;
    specialite: string;
    numeroOrdre?: string | null;
    roleType: RoleType | null;
    departement: Department | null;
    permissions: Permission[];
    permissionsPersonnalisees: boolean;
    file?: FileInfo[];
  }


 export interface FileInfo {

  id?: number;
  name: string;
  url: string;

  }
