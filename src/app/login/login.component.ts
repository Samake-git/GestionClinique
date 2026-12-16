import { HttpClient } from '@angular/common/http';
import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { VitrineComponent } from '../acces/vitrine.component';
import { ReqRep } from '../interfaces/ReqRep';
import { AuthService } from '../service/auth.service';
import { finalize } from 'rxjs';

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
    
  }

  onSubmit() {
    if (this.loginForm.invalid || this.isSubmitting) {
      return;
    }

    const {email, password, codeVerification} = this.loginForm.getRawValue();
    if (this.plateforme && !/^[0-9]{6}$/.test(codeVerification.trim())) {
      this.errorMessage = 'Saisissez le code à six chiffres de votre application d’authentification.';
      return;
    }

    this.errorMessage = undefined;
    this.isSubmitting = true;
    this.http.post<ReqRep>(this.plateforme ? '/api/auth/plateforme' : '/api/auth/login', {
      email: email.trim(), password, ...(this.plateforme ? {codeVerification: codeVerification.trim()} : {}),
    })
      .pipe(finalize(() => this.isSubmitting = false))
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
          void this.router.navigate([this.auth.accueil()]);
        },
        error: error => {
          this.errorMessage = error.status === 429 ? 'Trop de tentatives. Réessayez dans quelques minutes.'
            : error.status === 401 || error.status === 403
            ? (this.plateforme ? 'Identifiants ou code de vérification incorrects.' : 'Identifiants incorrects.')
            : 'La connexion est indisponible. Réessayez dans quelques instants.';
        },
      });
  }
}
