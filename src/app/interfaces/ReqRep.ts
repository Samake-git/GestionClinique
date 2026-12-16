
// req-rep.model.ts

import { RoleType } from "./user";
import { Permission } from './permission.model';


export class ReqRep {
  statusCode!: number;
  token!: string;
  roleType!: RoleType; // Assurez-vous que c'est de type RoleType complet
  permissions?: Permission[];
  refreshToken!: string;
  expirationTime!: string;
  nom!: string;
  prenom!: string;
  email!: string;
  phone!: string;
  message!: string;
  /** Mot de passe provisoire : le serveur refuse tout le reste tant qu'il n'est pas changé. */
  changementMotDePasse?: boolean;
  plateforme?: boolean;
}
