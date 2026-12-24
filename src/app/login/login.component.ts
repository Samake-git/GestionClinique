import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { VitrineComponent } from '../acces/vitrine.component';
import { ReqRep } from '../interfaces/ReqRep';
import { AuthService } from '../service/auth.service';
import { finalize, throwError, timeout } from 'rxjs';
import { memoriserPourCoupure, ouvrirHorsConnexion } from '../hors-ligne/deverrouillage';
import { utilisateurDuJeton } from '../hors-ligne/hors-ligne.service';
import { AccessProfile } from '../service/auth.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, MatIconModule, VitrineComponent],
  styleUrls: ['../acces/acces.css']
})
export class LoginComponent {
  
  loginForm: FormGroup;
  errorMessage: string | undefined;
  infoCoupure: string | undefined;
  isSubmitting = false;
  plateforme = false;
  voirMotDePasse = false;

  constructor(private fb: FormBuilder, private http: HttpClient, private router: Router, private auth: AuthService) {
    this.loginForm = this.fb.group({
      // E-mail ou identifiant court (ex. awa.traore) donné par l'assistant à la création du compte.
      email: ['', [Validators.required]],
      password: ['', [Validators.required]],
      codeVerification: [''],
    });
    if (typeof history !== 'undefined' && history.state?.apresCoupure) {
      this.infoCoupure = 'Le réseau est revenu. Reconnectez-vous : les saisies faites pendant la coupure partiront juste après.';
    }
    
  }

  onSubmit() {
    if (this.isSubmitting) return;
    // Bouton toujours actif : grisé en attendant la saisie, il ignorait la touche Entrée sur un appareil lent.
    if (this.loginForm.invalid) {
      this.errorMessage = 'Saisissez votre identifiant et votre mot de passe.';
      return;
    }

    const {email, password, codeVerification} = this.loginForm.getRawValue();
    if (this.plateforme && !/^[0-9]{6}$/.test(codeVerification.trim())) {
      this.errorMessage = 'Saisissez le code à six chiffres de votre application d’authentification.';
      return;
    }

    this.errorMessage = undefined;
    this.isSubmitting = true;
    // Téléphone « connecté » sans que rien ne passe : au bout de 12 secondes on essaie la copie de ce poste, sans abandonner la demande.
    const secours = this.plateforme ? undefined : setTimeout(async () => {
      if (await this.ouvrirPendantCoupure(email, password, true)) demande.unsubscribe();
    }, 12_000);
    const demande = this.http.post<ReqRep>(this.plateforme ? '/api/auth/plateforme' : '/api/auth/login', {
      email: email.trim(), password, ...(this.plateforme ? {codeVerification: codeVerification.trim()} : {}),
    })
      .pipe(timeout({first: 60_000, with: () => throwError(() => new HttpErrorResponse({status: 0}))}),
        finalize(() => { clearTimeout(secours); this.isSubmitting = false; }))
      .subscribe({
        next: response => {
          if (!response.token) {
            this.errorMessage = 'Identifiants incorrects.';
            return;
          }
          if (response.roleType?.nom === 'PATIENT') {
            this.auth.revoquer(response.token);
            this.errorMessage = 'Utilisez l’application patient Keneyaso pour accéder à votre dossier.';
            return;
          }
          this.auth.startSession(response);
          const profil = this.auth.profilCourant();
          // Copie chiffrée par le mot de passe, pour rouvrir la session ici pendant une coupure (pas pour la console plateforme).
          if (!this.plateforme && profil && !profil.changementMotDePasse) void memoriserPourCoupure(email, utilisateurDuJeton() ?? '', password, {jeton: response.token, profil});
          void this.router.navigate([this.auth.accueil()]);
        },
        error: error => {
          if (!this.plateforme && (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504)) {
            void this.ouvrirPendantCoupure(email, password);
            return;
          }
          this.errorMessage = error.status === 429 ? 'Trop de tentatives. Réessayez dans quelques minutes.'
            : error.status === 401 || error.status === 403
            ? (this.plateforme ? 'Identifiants ou code de vérification incorrects.' : 'Identifiants incorrects.')
            : 'La connexion est indisponible. Réessayez dans quelques instants.';
        },
      });
  }

  /** Serveur injoignable : la personne qui s'est connectée ici ces 3 derniers jours peut rouvrir sa session. */
  private async ouvrirPendantCoupure(email: string, motDePasse: string, enAttendant = false): Promise<boolean> {
    if (!enAttendant) this.isSubmitting = true;
    try {
      const r = await ouvrirHorsConnexion<AccessProfile>(email, motDePasse);
      // La réponse du serveur a pu arriver pendant le calcul : elle passe avant la copie.
      if (enAttendant && (typeof r === 'string' || !this.isSubmitting)) return false;
      if (r === 'INCONNU') {
        this.errorMessage = 'Pas de connexion au serveur. Hors connexion, seuls les comptes déjà connectés sur ce poste ces 3 derniers jours peuvent s’ouvrir.';
      } else if (r === 'REFUSE') {
        this.errorMessage = 'Pas de connexion au serveur, et ce mot de passe ne correspond pas à la dernière connexion de ce compte sur ce poste.';
      } else {
        this.auth.reprendreHorsConnexion(r.jeton, r.profil);
        void this.router.navigate([this.auth.accueil()]);
        return true;
      }
      return false;
    } finally {
      if (!enAttendant) this.isSubmitting = false;
    }
  }
}
