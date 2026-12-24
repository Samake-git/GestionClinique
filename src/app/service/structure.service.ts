import { jetonWeb } from './session-web';
import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface StructureOfficielle {
  nom: string;
  typeStructure?: string;
  logo?: string;
  cachet?: string;
  adresse?: string;
  telephone?: string;
  email?: string;
  agrement?: string;
  nif?: string;
  rccm?: string;
  compteBancaire?: string;
  responsable?: string;
  piedDePage?: string;
  devise: string;
  fuseauHoraire: string;
}

@Injectable({providedIn: 'root'})
export class StructureService {
  private readonly http = inject(HttpClient);
  lire(): Observable<StructureOfficielle> { return this.http.get<StructureOfficielle>('/api/structure', {headers: this.entetes()}); }
  image(type: 'logo' | 'cachet'): Observable<Blob> {
    return this.http.get(`/api/structure/${type}`, {headers: this.entetes(), responseType: 'blob'});
  }
  private entetes(): Record<string, string> {
    const jeton = jetonWeb();
    return jeton ? {Authorization: `Bearer ${jeton}`} : {};
  }
}
