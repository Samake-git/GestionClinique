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
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]]
    });
    
  }

  onSubmit() {
    if (this.loginForm.invalid || this.isSubmitting) {
      return;
    }

    this.errorMessage = undefined;
    this.isSubmitting = true;
    this.http.post<ReqRep>(this.plateforme ? '/api/auth/plateforme' : '/api/auth/login', this.loginForm.value)
      .pipe(finalize(() => this.isSubmitting = false))
      .subscribe({
        next: response => {
          if (!response.token) {
            this.errorMessage = 'Identifiants incorrects.';
            return;
          }
          if (response.roleType?.nom === 'PATIENT') {
            this.errorMessage = 'Utilisez l’application patient Keneyaso pour accéder à votre dossier.';
            return;
          }
          this.auth.startSession(response);
          // Le kinésithérapeute arrive directement sur ses séances du jour.
          const accueil = this.plateforme ? '/plateforme' : response.roleType?.nom === 'KINESITHERAPEUTE' ? '/reeducation'
            : response.roleType?.nom === 'CAISSIER' ? '/caisse' : response.roleType?.nom === 'PHARMACIEN' ? '/pharmacie'
              : response.roleType?.nom === 'COMPTABLE' ? '/depenses' : '/dashboard';
          void this.router.navigate([accueil]);
        },
        error: error => {
          this.errorMessage = error.status === 401 || error.status === 403
            ? 'Identifiants incorrects.'
            : 'La connexion est indisponible. Réessayez dans quelques instants.';
        },
      });
  }
}
