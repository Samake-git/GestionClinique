import { inject, Injectable } from '@angular/core';
import { Prescription, PrescriptionDetail } from '../interfaces/prescription.model';
import { phrasePosologie } from '../prescription/posologie';
import { AuthService } from '../service/auth.service';
import { RecuCaisse, titreLigne } from '../service/caisse-centrale.service';
import { enLettres } from '../shared/en-lettres';
import { coordonnees, PapierService, typeUtile } from '../shared/papier.service';
import { repereProvisoire } from './numero.pipe';

/** Ligne d'un reçu ou d'une facture simple : libellé, précision facultative et montant. */
export interface LigneImprimee { libelle: string; precision?: string; montant: number; }
export interface DocumentCaisse {
  titre: string; numero: string; date: string; infos: [string, string | null | undefined][]; lignes: LigneImprimee[];
  /** Lignes sous le tableau (total, prise en charge, reste à payer) ; la première est le total écrit en lettres. */
  totaux: [string, number][]; enLettres?: number; signature: string;
}

/**
 * Ordonnance et reçu imprimés par le poste lui-même, sans le serveur : le patient repart avec son papier même pendant une coupure.
 * La mise en page suit celle des documents officiels ; le repère « P-… » remplace le numéro, donné plus tard par le serveur.
 */
@Injectable({providedIn: 'root'})
export class ImpressionLocaleService {
  private readonly papier = inject(PapierService);
  private readonly auth = inject(AuthService);

  async ordonnance(o: Prescription & {lignes?: PrescriptionDetail[]}): Promise<void> {
    await this.papier.charger();
    const moi = this.auth.identite(), p = o.patient;
    const lignes = (o.lignes ?? []).map(l => `<li><strong>${texte(l.nomMedicament)}</strong>
      ${l.forme || l.voie ? `<em>${texte([l.forme, l.voie ? 'voie ' + l.voie.toLowerCase() : ''].filter(Boolean).join(' · '))}</em>` : ''}
      <p>${texte(phrasePosologie(l.dosage ?? '', l.frequence ?? '', l.duree ?? '', l.instructions ?? ''))}</p>
      <small>${texte([l.quantite ? 'Quantité : ' + l.quantite : '', l.nonSubstituable ? 'Non substituable' : '', l.renouvellements ? `À renouveler ${l.renouvellements} fois` : ''].filter(Boolean).join(' · '))}</small></li>`).join('');
    imprimer('Ordonnance', '@page { size: A5 portrait; margin: 11mm; }', `
      ${this.entete()}
      <div class="deux"><div><strong>Dr ${texte(moi?.prenom)} ${texte(moi?.nom)}</strong>${moi?.specialite ? `<br>${texte(moi.specialite)}` : ''}
        ${moi?.numeroOrdre ? `<br>Nº d’Ordre : ${texte(moi.numeroOrdre)}` : ''}</div>
        <div class="droite">Le ${jour(o.datePrescription)}<br><b>Ordonnance ${repereProvisoire(o.id)}</b></div></div>
      <p class="patient"><b>${texte(p?.prenom)} ${texte(p?.nom)}</b>${p?.age ? ` · ${texte(p.ageActuel ?? p.age)} ans` : ''}${p?.sexe ? ` · ${texte(p.sexe)}` : ''}${o.poidsPatient ? ` · ${texte(o.poidsPatient)} kg` : ''}</p>
      <ol>${lignes}</ol>
      ${o.commentaire ? `<p class="reco"><b>Recommandations :</b> ${texte(o.commentaire)}</p>` : ''}
      <p class="signature">Signature et cachet du prescripteur</p>
      ${this.pied()}`);
  }

  async recu(r: RecuCaisse): Promise<void> {
    await this.papier.charger();
    const moi = this.auth.identite();
    const ticket = typeof localStorage !== 'undefined' && localStorage.getItem('keneyaso.recu.format') === 'TICKET';
    const reste = r.lignes.reduce((t, l) => t + (l.resteApres ?? 0), 0);
    imprimer('Reçu', ticket ? '@page { size: 80mm auto; margin: 3mm; } body { font-size: 11px; }' : '@page { size: A5 portrait; margin: 10mm; }', `
      ${this.entete()}
      <h1>Reçu de paiement provisoire</h1>
      <p class="patient"><b>${repereProvisoire(r.id)}</b> · ${jour(r.emisLe)} à ${heure(r.emisLe)}<br><b>${texte(r.patient.nom)}</b>${r.patient.numeroDossier ? ` · Dossier ${texte(r.patient.numeroDossier)}` : ''}<br>Payé en espèces</p>
      <table>${r.lignes.map(l => `<tr><td><b>${texte(l.service)}</b> ${texte(titreLigne(l))}${l.details.map(d => `<br><small>${texte(d.libelle)}${d.quantite ? ` × ${d.quantite}` : ''} : ${fcfa(d.montant)}</small>`).join('')}
        ${l.assurance ? `<br><small>Pris en charge par l’assurance : − ${fcfa(l.assurance)}</small>` : ''}${l.avance ? `<br><small>Avance sur les séances à venir : ${fcfa(l.avance)}</small>` : ''}
        ${l.resteApres ? `<br><small>Reste à payer : ${fcfa(l.resteApres)}</small>` : ''}</td><td class="n">${fcfa(l.montant)}</td></tr>`).join('')}
        <tr class="total"><td>Total payé</td><td class="n">${fcfa(r.total)}</td></tr></table>
      <p>Arrêté à la somme de <b>${texte(enLettres(r.total))} francs CFA</b>.${reste ? ` Reste à payer : <b>${fcfa(reste)}</b>.` : ''}</p>
      <p class="mention">Reçu établi pendant une coupure de connexion. Le numéro définitif sera donné au retour du réseau : gardez ce papier, il fait foi.</p>
      ${this.cachet(`Caissier : ${moi?.prenom ?? ''} ${moi?.nom ?? ''}`)}${this.pied()}`);
  }

  /** Reçu ou facture A5 d'un écran qui n'a pas sa propre feuille : même en-tête, mêmes mentions, mêmes signatures que les autres. */
  async documentCaisse(d: DocumentCaisse): Promise<void> {
    await this.papier.charger();
    const infos = d.infos.filter(([, v]) => v?.trim()).map(([k, v]) => `<div><small>${texte(k)}</small><br><b>${texte(v)}</b></div>`).join('');
    imprimer(`${d.titre} ${d.numero}`, '@page { size: A5 portrait; margin: 10mm; }', `
      ${this.entete()}
      <div class="deux"><h1>${texte(d.titre)}</h1><div class="droite"><b>Nº ${texte(d.numero)}</b><br>${jour(d.date)} à ${heure(d.date)}</div></div>
      <div class="infos">${infos}</div>
      <table>${d.lignes.map(l => `<tr><td>${texte(l.libelle)}${l.precision ? `<br><small>${texte(l.precision)}</small>` : ''}</td><td class="n">${fcfa(l.montant)}</td></tr>`).join('')}
        ${d.totaux.map(([k, n], i) => `<tr${i === 0 ? ' class="total"' : ''}><td>${texte(k)}</td><td class="n">${fcfa(n)}</td></tr>`).join('')}</table>
      ${d.enLettres === undefined ? '' : `<p>Arrêté à la somme de <b>${texte(enLettres(d.enLettres))} francs CFA</b>.</p>`}
      ${this.cachet(d.signature)}${this.pied()}`);
  }

  private entete(): string {
    const s = this.papier.structure(), logo = this.papier.logo();
    return `<header>${logo ? `<img src="${logo}" alt="">` : ''}<div><strong>${texte(s?.nom)}</strong>${typeUtile(s) ? `<br><b>${texte(typeUtile(s))}</b>` : ''}${coordonnees(s).map(l => `<br><small>${texte(l)}</small>`).join('')}</div></header>`;
  }

  private cachet(role: string): string {
    const image = this.papier.cachet();
    return `<div class="cachet"><small>${texte(role)}<br>Cachet et signature</small>${image ? `<img src="${image}" alt="">` : ''}</div>`;
  }

  private pied(): string {
    const s = this.papier.structure();
    return `<p class="pied">${s?.piedDePage ? texte(s.piedDePage) + '<br>' : ''}Imprimé le ${jour()} à ${heure(new Date().toISOString())}</p>`;
  }
}

/** Impression depuis un cadre caché : aucune fenêtre bloquée par le navigateur, et l'écran en cours ne bouge pas. */
function imprimer(titre: string, page: string, corps: string): void {
  const cadre = document.createElement('iframe');
  cadre.setAttribute('aria-hidden', 'true');
  cadre.title = titre;
  cadre.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(cadre);
  const doc = cadre.contentDocument!, style = doc.createElement('style');
  doc.title = titre;
  style.textContent = `body { font: 13px/1.45 system-ui, "Segoe UI", sans-serif; color: #111; margin: 0; } header { border-bottom: 2px solid #0f766e; padding-bottom: 6px; margin-bottom: 10px; }
    header { display: flex; align-items: center; gap: 12px; } header img { width: 56px; height: 56px; object-fit: contain; } header strong { font-size: 1.35em; } small { color: #444; }
    .infos { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 14px; margin: 8px 0; padding: 7px 9px; border: 1px solid #9fb3ae; border-radius: 6px; }
    .cachet { position: relative; width: 48%; min-height: 80px; margin: 16px 0 0 auto; padding: 5px 7px; border: 1px solid #9fb3ae; border-radius: 6px; } .cachet img { position: absolute; right: 6px; bottom: 4px; max-width: 60%; max-height: 52px; } h1 { font-size: 1.2em; margin: 6px 0; } .deux { display: flex; justify-content: space-between; gap: 12px; } .droite { text-align: right; }
    .patient { border: 1px solid #999; border-radius: 6px; padding: 6px 8px; } ol { padding-left: 20px; } li { margin-bottom: 10px; } li p { margin: 2px 0; } li em { margin-left: 6px; color: #444; }
    table { width: 100%; border-collapse: collapse; } td { padding: 5px 0; border-bottom: 1px solid #ccc; vertical-align: top; } .n { text-align: right; white-space: nowrap; } .total td { font-weight: 700; font-size: 1.15em; }
    .mention { font-size: .88em; border: 1px dashed #888; padding: 6px; } .signature { margin-top: 26px; text-align: right; } .pied { font-size: .8em; color: #555; border-top: 1px solid #ccc; padding-top: 4px; } ${page}`;
  doc.head.appendChild(style);
  doc.body.innerHTML = corps;
  const fini = () => setTimeout(() => cadre.remove(), 500);
  cadre.contentWindow!.addEventListener('afterprint', fini);
  // Le logo et le cachet doivent être affichés avant d'ouvrir l'impression, sinon ils manquent sur le papier.
  void Promise.all(Array.from(doc.images).map(i => i.decode().catch(() => undefined)))
    .then(() => setTimeout(() => { cadre.contentWindow!.focus(); cadre.contentWindow!.print(); }, 60));
  setTimeout(() => cadre.remove(), 120_000);
}

/** Tout ce qui est saisi est échappé : un nom ne peut pas devenir du code dans la page imprimée. */
function texte(v: unknown): string { return String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`); }
function fcfa(n: number): string { return `${Math.round(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
function jour(d?: string | null): string { return new Date(d ?? Date.now()).toLocaleDateString('fr-FR'); }
function heure(d: string): string { return new Date(d).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}); }
