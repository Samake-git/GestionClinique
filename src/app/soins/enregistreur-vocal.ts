import { computed, signal } from '@angular/core';

/** Trois minutes suffisent à une consigne ; au-delà, plus personne n'écoute jusqu'au bout. */
export const DUREE_MAX = 180;
const FORMATS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

export interface MessageVocal { audio: string; type: string; duree: number; url: string; }

/**
 * Micro du poste ou du téléphone : un bouton pour parler, un pour finir. La voix est enregistrée sur l'appareil et ne part
 * que vers le serveur de la clinique : aucun service extérieur ne l'entend.
 */
export class EnregistreurVocal {
  readonly etat = signal<'pret' | 'attente' | 'enregistre' | 'fini'>('pret');
  readonly secondes = signal(0);
  /** Volume entendu, de 0 à 1 : la personne voit que le micro capte sa voix. */
  readonly volume = signal(0);
  readonly erreur = signal('');
  readonly message = signal<MessageVocal | null>(null);
  readonly silencieux = signal(false);
  readonly occupe = computed(() => this.etat() === 'attente' || this.etat() === 'enregistre');

  private micro?: MediaStream;
  private enregistreur?: MediaRecorder;
  private morceaux: Blob[] = [];
  private minuterie?: ReturnType<typeof setInterval>;
  private contexte?: AudioContext;
  private debut = 0;
  private volumeMax = 0;
  private jeter = false;

  static possible(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
  }

  async demarrer(): Promise<void> {
    if (this.occupe()) return;
    this.effacer();
    if (!EnregistreurVocal.possible()) {
      this.erreur.set(typeof window !== 'undefined' && !window.isSecureContext
        ? 'Le micro ne marche que si l’adresse du site commence par « https ». En attendant, écrivez votre message.'
        : 'Ce navigateur ne permet pas d’enregistrer la voix. Écrivez votre message.');
      return;
    }
    this.etat.set('attente');
    this.jeter = false;
    try {
      this.micro = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}});
    } catch (e) {
      this.etat.set('pret');
      const nom = (e as DOMException)?.name;
      this.erreur.set(nom === 'NotAllowedError' || nom === 'SecurityError'
        ? 'Le micro est bloqué. Touchez le cadenas à côté de l’adresse du site, autorisez le micro, puis recommencez.'
        : nom === 'NotFoundError' ? 'Aucun micro trouvé sur ce poste. Écrivez votre message, ou parlez depuis votre téléphone.'
        : 'Le micro est déjà utilisé par une autre application. Fermez-la, puis recommencez.');
      return;
    }
    if (this.jeter) { this.liberer(); this.etat.set('pret'); return; }
    const type = FORMATS.find(f => MediaRecorder.isTypeSupported(f));
    this.enregistreur = new MediaRecorder(this.micro, {...(type ? {mimeType: type} : {}), audioBitsPerSecond: 24000});
    this.morceaux = [];
    this.enregistreur.ondataavailable = e => { if (e.data.size) this.morceaux.push(e.data); };
    this.enregistreur.onstop = () => void this.terminer();
    this.enregistreur.start(1000);
    this.debut = Date.now();
    this.volumeMax = 0;
    this.etat.set('enregistre');
    this.ecouterVolume(this.micro);
    this.minuterie = setInterval(() => {
      this.secondes.set(Math.floor((Date.now() - this.debut) / 1000));
      if (this.secondes() >= DUREE_MAX) this.arreter();
    }, 200);
  }

  arreter(): void { if (this.enregistreur?.state === 'recording') this.enregistreur.stop(); }

  /** Efface le message et rend le micro (fermeture de la fenêtre ou nouvel essai). */
  effacer(): void {
    this.jeter = true;
    this.arreter();
    this.liberer();
    const url = this.message()?.url;
    if (url) URL.revokeObjectURL(url);
    this.message.set(null);
    this.secondes.set(0);
    this.erreur.set('');
    this.silencieux.set(false);
    this.etat.set('pret');
  }

  private async terminer(): Promise<void> {
    const duree = Math.max(1, Math.min(DUREE_MAX, Math.round((Date.now() - this.debut) / 1000)));
    const type = this.enregistreur?.mimeType || 'audio/webm';
    this.liberer();
    if (this.jeter) return;
    const son = new Blob(this.morceaux, {type});
    this.morceaux = [];
    if (son.size < 200) {
      this.etat.set('pret');
      this.erreur.set('Rien n’a été enregistré. Recommencez.');
      return;
    }
    this.message.set({audio: await enBase64(son), type, duree, url: URL.createObjectURL(son)});
    this.secondes.set(duree);
    this.silencieux.set(this.volumeMax < 0.015);
    this.etat.set('fini');
  }

  private ecouterVolume(micro: MediaStream): void {
    try {
      this.contexte = new AudioContext();
      const analyse = this.contexte.createAnalyser();
      analyse.fftSize = 512;
      this.contexte.createMediaStreamSource(micro).connect(analyse);
      const mesures = new Uint8Array(analyse.fftSize);
      const lire = () => {
        if (this.etat() !== 'enregistre') return;
        analyse.getByteTimeDomainData(mesures);
        let somme = 0;
        for (const m of mesures) somme += ((m - 128) / 128) ** 2;
        const v = Math.sqrt(somme / mesures.length);
        this.volumeMax = Math.max(this.volumeMax, v);
        this.volume.set(Math.min(1, v * 5));
        setTimeout(lire, 90);
      };
      lire();
    } catch { this.volumeMax = 1; /* pas d'indicateur de volume : l'enregistrement continue */ }
  }

  private liberer(): void {
    clearInterval(this.minuterie);
    this.micro?.getTracks().forEach(t => t.stop());
    this.micro = undefined;
    void this.contexte?.close().catch(() => undefined);
    this.contexte = undefined;
    this.volume.set(0);
  }
}

function enBase64(son: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result).split(',')[1] ?? '');
    lecteur.onerror = () => reject(lecteur.error);
    lecteur.readAsDataURL(son);
  });
}

/** Son reçu du serveur (base64) prêt à être joué. */
export function urlDuSon(type: string, base64: string): string {
  const octets = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([octets], {type}));
}
