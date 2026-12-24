import { messageErreur } from '../shared/message-erreur';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, of, Subject, switchMap, tap } from 'rxjs';
import { Analyse } from '../interfaces/analyse.model';
import { ResultatExamen } from '../interfaces/resultatexamen.model';
import { AnalyseService } from '../service/analyse.service';
import { AuthService } from '../service/auth.service';
import { ResultatExamenService } from '../service/resultatExamen.service';
import { DictionnaireLabo, LaboratoireService, libelleReference, parametreConnu, parametreDExamen, referencePatient } from '../service/laboratoire.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ListePaginee } from '../shared/liste-paginee';
import { ModaleComponent } from '../shared/modale.component';
import { TablePagesComponent } from '../shared/table-pages.component';
import { GuideComponent } from '../shared/guide.component';

type AnalyseChoisie = Pick<Analyse, 'id'> & Partial<Analyse>;

@Component({
  selector: 'app-resultat-examen',
  standalone: true,
  imports: [GuideComponent, DatePipe, ReactiveFormsModule, MatIconModule, TablePagesComponent, ModaleComponent],
  templateUrl: './resultat-examen.component.html',
  styleUrl: './resultat-examen.component.css',
})
export class ResultatExamenComponent implements OnInit {
  readonly authService = inject(AuthService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly resultats = inject(ResultatExamenService);
  private readonly analyses = inject(AnalyseService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly labo = inject(LaboratoireService);
  dictionnaire: DictionnaireLabo | null = null;
  /** Examens du catalogue à un seul paramètre, proposés aussi par leur nom. */
  examensCatalogue: string[] = [];

  readonly liste = new ListePaginee<ResultatExamen>((q, page, taille) => this.resultats.getResultatsPage(q, page, taille), inject(DestroyRef));
  readonly form = inject(FormBuilder).nonNullable.group({
    nomExamen: ['', [Validators.required, Validators.maxLength(150)]],
    resultat: ['', [Validators.required, Validators.maxLength(150)]],
    unite: ['', Validators.maxLength(40)],
    norme: ['', Validators.maxLength(120)],
    commentaire: ['', Validators.maxLength(1000)],
  });

  modaleOuverte = false;
  selection: ResultatExamen | null = null;
  analyse: AnalyseChoisie | null = null;
  enregistrement = false;
  suppression?: number;
  erreurFormulaire = '';

  /** Recherche d'analyse dans la modale : 8 résultats au plus, jamais la liste complète. */
  termeAnalyse = '';
  analysesTrouvees: Analyse[] = [];
  messageAnalyse = '';
  private readonly saisiesAnalyse = new Subject<string>();

  constructor() {
    this.saisiesAnalyse.pipe(
      map(t => t.trim()),
      debounceTime(300),
      distinctUntilChanged(),
      tap(t => this.messageAnalyse = t.length < 2 ? '' : 'Recherche…'),
      switchMap(t => t.length < 2 ? of([]) : this.analyses.getAnalysesPage(t, 0, 8).pipe(
        map(r => r.contenu),
        tap(r => this.messageAnalyse = r.length ? '' : 'Aucune analyse trouvée.'),
        catchError(() => { this.messageAnalyse = 'La recherche a échoué. Réessayez.'; return of([]); }))),
      takeUntilDestroyed(),
    ).subscribe(r => this.analysesTrouvees = r);
  }

  get peutCreer(): boolean { return this.authService.hasPermission('LABORATOIRE.CREATE'); }
  get peutModifier(): boolean { return this.authService.hasPermission('LABORATOIRE.UPDATE'); }

  ngOnInit(): void {
    this.liste.charger();
    this.labo.dictionnaire().subscribe({
      next: dictionnaire => {
        this.dictionnaire = dictionnaire;
        const parExamen = new Map<string, number>();
        for (const p of dictionnaire.parametres) parExamen.set(p.examen, (parExamen.get(p.examen) ?? 0) + 1);
        const noms = new Set(dictionnaire.parametres.map(p => p.parametre));
        this.examensCatalogue = [...parExamen].filter(([nom, n]) => n === 1 && !noms.has(nom)).map(([nom]) => nom);
      },
      error: () => this.dictionnaire = null,
    });
  }

  /** Paramètre connu : unité et valeurs normales générales sont proposées si elles sont vides. */
  completerExamen(): void {
    const c = this.form.controls;
    const parametre = parametreConnu(this.dictionnaire, c.nomExamen.value);
    const connu = parametre ?? parametreDExamen(this.dictionnaire, c.nomExamen.value);
    if (!connu) return;
    c.nomExamen.setValue(parametre ? connu.parametre : connu.examen);
    if (!c.unite.value && connu.unite) c.unite.setValue(connu.unite);
    if (!c.norme.value) {
      const patient = this.analyse?.patient;
      const sexe = /^f/i.test(patient?.sexe ?? '') ? 'F' : /^[mh]/i.test(patient?.sexe ?? '') ? 'M' : null;
      const ans = patient?.ageActuel ?? patient?.age;
      const adaptee = connu.typeReference || !patient ? null
        : referencePatient(connu.references, {sexe, ageJours: ans == null ? null : Math.floor(ans * 365.25), enceinte: false});
      const norme = adaptee ? `${libelleReference(adaptee)} (${adaptee.contexte})`
        : connu.typeReference ? libelleReference({parametre: connu.parametre, unite: connu.unite, norme: connu.norme, contexte: '',
          typeReference: connu.typeReference, borneBasse: connu.borneBasse, borneHaute: connu.borneHaute, attendu: connu.attendu}) : connu.norme;
      if (norme && norme !== '—') c.norme.setValue(norme.slice(0, 120));
    }
  }

  chercherAnalyse(valeur: string): void {
    this.termeAnalyse = valeur;
    this.saisiesAnalyse.next(valeur);
  }

  choisirAnalyse(a: AnalyseChoisie | null): void {
    this.analyse = a;
    this.termeAnalyse = '';
    this.analysesTrouvees = [];
    this.messageAnalyse = '';
    this.saisiesAnalyse.next('');
    if (a?.typeAnalyse?.nom && !this.form.controls.nomExamen.value) {
      this.form.controls.nomExamen.setValue(a.typeAnalyse.nom);
      this.completerExamen();
    }
  }

  ouvrir(resultat: ResultatExamen | null): void {
    this.selection = resultat;
    this.erreurFormulaire = '';
    this.form.reset();
    this.choisirAnalyse(resultat?.analyse ?? null);
    if (resultat) {
      this.form.setValue({nomExamen: resultat.nomExamen ?? '', resultat: resultat.resultat ?? '', unite: resultat.unite ?? '',
        norme: resultat.norme ?? '', commentaire: resultat.commentaire ?? ''});
    }
    this.modaleOuverte = true;
  }

  fermer(): void { if (!this.enregistrement) this.modaleOuverte = false; }

  enregistrer(): void {
    if (this.enregistrement) return;
    if (!this.analyse || this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = this.analyse ? 'Indiquez au moins le nom de l’examen et le résultat.' : 'Choisissez l’analyse concernée.';
      return;
    }
    const v = this.form.getRawValue();
    const corps = {
      ...(this.selection ?? {id: 0}),
      nomExamen: v.nomExamen.trim(), resultat: v.resultat.trim(), unite: v.unite.trim(), norme: v.norme.trim(),
      commentaire: v.commentaire.trim(), analyse: {id: this.analyse.id},
    } as ResultatExamen;
    const selection = this.selection;
    const requete = selection ? this.resultats.updateResultatExamen(selection.id, corps) : this.resultats.createResultatExamen(corps);
    this.erreurFormulaire = '';
    this.enregistrement = true;
    requete.pipe(finalize(() => this.enregistrement = false)).subscribe({
      next: () => {
        this.modaleOuverte = false;
        this.snackBar.open(selection ? 'Résultat modifié.' : 'Résultat enregistré.', 'Fermer', {duration: 3000});
        this.liste.charger();
      },
      error: e => this.erreurFormulaire = messageErreur(e, 'Enregistrement impossible. Réessayez.'),
    });
  }

  supprimer(r: ResultatExamen): void {
    if (this.suppression) return;
    this.confirmations.confirmer({titre: `Supprimer le résultat « ${r.nomExamen} » ?`, bouton: 'Supprimer', danger: true,
      texte: 'Le résultat d’examen sera supprimé définitivement.'})
      .subscribe(ok => {
        if (!ok) return;
        this.suppression = r.id;
        this.resultats.deleteResultatExamen(r.id).pipe(finalize(() => this.suppression = undefined)).subscribe({
          next: () => { this.snackBar.open('Résultat supprimé.', 'Fermer', {duration: 3000}); this.liste.charger(); },
          error: e => this.snackBar.open(messageErreur(e, 'Suppression impossible. Réessayez.'), 'Fermer', {duration: 6000}),
        });
      });
  }
}
