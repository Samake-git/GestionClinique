/**
 * Marche à suivre de chaque page, affichée par <app-guide cle="…">. Phrases courtes, à l’impératif,
 * dans l’ordre où le personnel travaille. Une étape = une action visible à l’écran.
 */
export interface EtapeGuide { titre: string; texte: string; lien?: {libelle: string; route: string}; }
export interface Guide {
  titre: string;
  icone: string;
  resume: string;
  prerequis?: string[];
  etapes: EtapeGuide[];
  astuces?: string[];
  automatique?: string[];
  liens?: {libelle: string; route: string; icone?: string}[];
}

export const GUIDES: Record<string, Guide> = {
  dashboard: {
    titre: 'Bien démarrer avec Keneyaso', icone: 'rocket_launch',
    resume: 'Préparez votre établissement en une fois. Chaque étape ouvre la bonne page ; cochez-la quand elle est faite.',
    etapes: [
      {titre: 'Complétez l’identité de l’établissement', texte: 'Nom, adresse, téléphone, agrément, logo et cachet : ils s’impriment sur les reçus, ordonnances et comptes rendus.',
        lien: {libelle: 'Paramètres de la structure', route: '/structure'}},
      {titre: 'Activez les modules utiles', texte: 'Accueil et caisse, consultations, laboratoire, pharmacie… Vous ne payez que ce que vous activez.',
        lien: {libelle: 'Mon abonnement', route: '/abonnement'}},
      {titre: 'Créez les comptes du personnel', texte: 'Un compte par personne, avec son rôle (médecin, infirmier, laborantin, caissier…). Pour un médecin, indiquez son numéro d’inscription à l’Ordre.',
        lien: {libelle: 'Comptes du personnel', route: '/utilisateurs'}},
      {titre: 'Vérifiez les droits d’accès', texte: 'Chaque rôle a des droits par défaut. Ajustez-les si une personne doit voir ou modifier plus, ou moins.',
        lien: {libelle: 'Droits d’accès', route: '/droits-acces'}},
      {titre: 'Fixez vos tarifs de consultation', texte: 'Créez les motifs de visite et leur prix : la caisse les reprend automatiquement.',
        lien: {libelle: 'Motifs de consultation', route: '/motifconsultation'}},
      {titre: 'Préparez le laboratoire et la pharmacie', texte: 'Importez le catalogue d’analyses de référence, puis enregistrez vos médicaments et vos premiers lots.',
        lien: {libelle: 'Laboratoire', route: '/laboratoire'}},
    ],
    astuces: ['Le bouton « Guide » en haut de chaque page explique la marche à suivre de cette page.',
      'Vos coches sont gardées sur ce poste : vous pouvez reprendre plus tard.'],
  },

  tickets: {
    titre: 'Accueillir un patient', icone: 'confirmation_number',
    resume: 'Le ticket ouvre la visite du jour : il suit le patient du triage à la caisse.',
    prerequis: ['Les motifs de consultation et leurs tarifs sont créés.'],
    etapes: [
      {titre: 'Cliquez sur « Nouveau ticket »', texte: 'Cherchez le patient par nom, téléphone ou numéro de dossier. S’il est nouveau et que la file est longue, choisissez « Inscription rapide » : motif, description et téléphone suffisent, la fiche se complète ensuite (étiquette « Fiche à compléter »).'},
      {titre: 'Choisissez le motif de la visite', texte: 'Le tarif du motif sera repris tel quel sur la facture de la visite.'},
      {titre: 'Envoyez le patient au triage', texte: 'Le bouton « Triage » ouvre la prise des constantes (tension, température, poids…).'},
      {titre: 'Faites régler la visite', texte: 'Le bouton « Caisse » ouvre la facture. Une fois payée, imprimez le reçu avec l’icône d’imprimante.'},
      {titre: 'Ouvrez la consultation', texte: 'Le médecin démarre la consultation depuis le ticket, sans ressaisir le patient.'},
    ],
    astuces: ['Recherchez un ticket par nom, téléphone ou numéro.', 'Un ticket payé ne peut plus être supprimé : la caisse garde la trace.'],
    liens: [{libelle: 'Patients', route: '/patient', icone: 'groups'}, {libelle: 'Facturation et caisse', route: '/caisse', icone: 'point_of_sale'}],
  },

  patients: {
    titre: 'Gérer les dossiers patients', icone: 'groups',
    resume: 'Chaque patient a un numéro de dossier unique (KY-année-numéro) et un dossier médical complet.',
    etapes: [
      {titre: 'Cherchez avant de créer', texte: 'Tapez le nom ou le téléphone : cela évite les doublons de dossier.'},
      {titre: 'Créez la fiche', texte: 'Nom, prénom, sexe, téléphone et date de naissance. Sans date exacte, un âge suffit : la date est alors estimée.'},
      {titre: 'Ouvrez le dossier médical', texte: 'Antécédents, allergies, diagnostics CIM-10, constantes et courbes : tout est au même endroit.'},
      {titre: 'Enregistrez les allergies', texte: 'Une allergie médicamenteuse déclenche une alerte quand un médecin prescrit un produit de la même famille.'},
    ],
    automatique: ['Le numéro de dossier est attribué à la création.', 'Le poids du dernier triage est repris sur les ordonnances.'],
    liens: [{libelle: 'Accueil et tickets', route: '/tickets', icone: 'confirmation_number'}],
  },

  consultation: {
    titre: 'Mener une consultation', icone: 'medical_services',
    resume: 'Consignez la visite, puis prescrivez ou demandez des analyses sans quitter le patient.',
    etapes: [
      {titre: 'Cliquez sur « Nouvelle consultation »', texte: 'Choisissez le patient. Depuis un ticket, il est déjà rempli.'},
      {titre: 'Notez antécédents et examen', texte: 'Antécédents (laissez « Aucun » si rien n’est connu), motif, examen clinique et conclusion.'},
      {titre: 'Prescrivez', texte: 'Le bouton « Prescrire » ouvre l’ordonnance avec le patient et la consultation déjà liés.',
        lien: {libelle: 'Prescriptions', route: '/prescription'}},
      {titre: 'Dites les soins à faire', texte: '« Consigne » : touchez le micro, parlez, réécoutez, envoyez. L’équipe de soins écoute votre message. Un médicament s’écrit toujours aussi sur l’ordonnance.'},
      {titre: 'Demandez les analyses', texte: 'Les analyses demandées partent au laboratoire et s’ajoutent à la facture de la visite.',
        lien: {libelle: 'Laboratoire', route: '/laboratoire'}},
      {titre: 'Prescrivez la rééducation si besoin', texte: 'Le bouton « Rééducation » de la consultation envoie la prescription (diagnostic CIM-10, côté, nombre de séances, techniques) au centre de kinésithérapie, qui l’accueille.',
        lien: {libelle: 'Kinésithérapie', route: '/reeducation'}},
    ],
    automatique: ['Après l’enregistrement, « Et maintenant ? » propose l’ordonnance, les analyses, la consigne, le contrôle ou le certificat.',
      'Sans connexion, tout est gardé sur ce poste et part seul au retour du réseau.'],
    astuces: ['Le dossier du patient (allergies, constantes, résultats) s’ouvre depuis sa fiche.'],
  },

  prescription: {
    titre: 'Rédiger une ordonnance', icone: 'medication',
    resume: 'Une ordonnance conforme en une seule fenêtre : patient, médicaments, posologie en toutes lettres, signature et cachet.',
    prerequis: ['Votre numéro d’inscription à l’Ordre est renseigné dans votre compte.', 'Votre cachet personnel est déposé (bouton « Mon cachet »).'],
    etapes: [
      {titre: 'Cliquez sur « Nouvelle ordonnance »', texte: 'Ou « Prescrire » depuis une consultation : le patient est déjà choisi.'},
      {titre: 'Vérifiez âge, poids et allergies', texte: 'Ils s’affichent en haut et s’impriment sur l’ordonnance. Pour un enfant, le poids est indispensable.'},
      {titre: 'Choisissez le médicament', texte: 'Tapez quelques lettres : les produits en stock à la pharmacie sont proposés en premier, avec leur forme et leur voie.'},
      {titre: 'Tapez la posologie en abrégé', texte: '« 1 comp », « 3 », « pendant 5 », « apres repas » deviennent « 1 comprimé, 3 fois par jour, pendant 5 jours. Après le repas. » en quittant le champ.'},
      {titre: 'Contrôlez la quantité à acheter', texte: 'Elle est calculée avec les boîtes ou flacons, par exemple « 21 gélules, soit 2 boîtes de 12 ». Vous pouvez la corriger.'},
      {titre: 'Enregistrez puis imprimez', texte: 'L’ordonnance part dans la file de la pharmacie. « Imprimer » donne le PDF signé avec votre cachet.'},
    ],
    automatique: ['Alerte si un médicament touche une allergie connue, s’il est prescrit deux fois, ou si le poids d’un enfant manque.',
      'Abréviations écrites en toutes lettres : comp, gel, sach, amp, cs, cc, 2x/j, 8h, m et s, 2 sem, aj…',
      'Votre cachet s’imprime sous votre signature, celui de la clinique à côté.'],
    astuces: ['Cochez « Non substituable » seulement si le pharmacien ne doit pas changer le produit.',
      'Une ordonnance déjà servie à la pharmacie ne peut plus être modifiée.'],
    liens: [{libelle: 'Pharmacie', route: '/pharmacie', icone: 'local_pharmacy'}, {libelle: 'Consultations', route: '/consultation', icone: 'medical_services'}],
  },

  'prescription-detail': {
    titre: 'Compléter une ordonnance', icone: 'edit_note',
    resume: 'Ajoutez, corrigez ou retirez une ligne tant que la pharmacie n’a rien délivré.',
    etapes: [
      {titre: 'Ajoutez un médicament', texte: 'Le nom en DCI avec son dosage, puis la forme et la voie (remplies seules pour un produit connu).'},
      {titre: 'Tapez la posologie en abrégé', texte: 'Dose, fréquence, durée et consigne s’écrivent en toutes lettres en quittant chaque champ.'},
      {titre: 'Vérifiez l’aperçu', texte: 'La ligne « Sur l’ordonnance » montre exactement ce que le patient lira.'},
      {titre: 'Imprimez', texte: 'Le bouton « Imprimer » génère le PDF à jour.'},
    ],
  },

  pharmacie: {
    titre: 'Servir une ordonnance', icone: 'local_pharmacy',
    resume: 'Délivrez les médicaments prescrits et suivez le stock lot par lot. Le patient paie à la caisse.',
    prerequis: ['Les médicaments sont dans le référentiel (onglet « Médicaments ») avec leur prix.', 'Au moins un lot est réceptionné (onglet « Stock des lots »).'],
    etapes: [
      {titre: 'Ouvrez l’ordonnance dans la file « À servir »', texte: 'Les ordonnances des 7 derniers jours non servies s’affichent : un clic suffit. Sinon, tapez son numéro.'},
      {titre: 'Cliquez sur « Délivrer » pour chaque médicament', texte: 'Le lot qui expire le premier est proposé, et les quantités sont reprises de l’ordonnance. Vérifiez-les.'},
      {titre: 'Enregistrez la délivrance', texte: 'Le stock du lot baisse aussitôt et le montant s’ajoute à la facture de l’ordonnance.'},
      {titre: 'Appliquez le tiers payant si besoin', texte: 'Pour un patient assuré, « Tiers payant » calcule la part de l’organisme et le reste à payer.'},
      {titre: 'Envoyez le patient à la caisse', texte: 'Le montant délivré part dans la file de la caisse. Le bandeau passe à « Rien à régler pour ce service » une fois payé.'},
    ],
    astuces: ['Un produit absent du stock peut être acheté à l’extérieur : l’ordonnance l’indique au patient.',
      'Pour corriger une délivrance déjà payée, annulez d’abord le règlement.',
      'L’onglet « Alertes » liste le stock bas, les péremptions proches et les lots périmés.',
      'Un produit périmé, cassé ou perdu : « Sortir » sur son lot. « Compter » corrige le stock après un inventaire. Tout reste noté dans « Sorties et inventaires ».'],
    liens: [{libelle: 'Prescriptions', route: '/prescription', icone: 'medication'}, {libelle: 'Assurances', route: '/assurances', icone: 'shield'}],
  },

  depenses: {
    titre: 'Gérer les dépenses de la structure', icone: 'request_quote',
    resume: 'Chaque sortie d’argent suit le même circuit : saisie avec la facture, validation par la direction, paiement tracé. Le tableau de bord montre le budget, les recettes et le résultat du mois.',
    etapes: [
      {titre: 'Saisissez la dépense', texte: '« Nouvelle dépense » : objet, montant, catégorie, service concerné, fournisseur. Joignez la photo ou le PDF de la facture.'},
      {titre: 'La direction valide', texte: 'Onglet « À valider » : la direction vérifie et valide ou rejette avec un motif. Les petites dépenses sous le seuil fixé sont validées d’office.'},
      {titre: 'Payez et tracez', texte: 'Onglet « À payer » : choisissez le mode (espèces, Mobile Money, chèque, virement) et notez la référence. Imprimez le bon de dépense et faites-le signer.'},
      {titre: 'Enregistrez les charges du mois', texte: 'Loyer, salaires, internet… : déclarez-les une fois dans « Charges mensuelles », puis un clic chaque mois suffit.'},
      {titre: 'Suivez le budget', texte: 'Fixez un budget mensuel par catégorie. Le tableau de bord signale les dépassements et compare recettes et dépenses sur 12 mois.'},
    ],
    astuces: ['On ne valide jamais une dépense qu’on a saisie soi-même (sauf l’administrateur).',
      'Les catégories suivent le plan comptable SYSCOHADA et sont adaptées aux services de votre structure ; vous pouvez les modifier.',
      'Le cadre « Espèces de la caisse aujourd’hui » donne ce qui doit rester dans le tiroir après les dépenses payées en espèces.',
      'Une dépense payée ne s’annule que par l’administrateur, avec un motif.'],
  },
  'caisse-centrale': {
    titre: 'Encaisser à la caisse', icone: 'point_of_sale',
    resume: 'Tous les paiements de la structure passent par la caisse. Les services enregistrent ce qui est dû, la caisse encaisse et remet un reçu unique.',
    etapes: [
      {titre: 'Choisissez le patient dans la file', texte: 'La file montre chaque patient qui doit de l’argent, le plus ancien en premier : consultation, analyses, médicaments, séjour, kinésithérapie, maternité.'},
      {titre: 'Vérifiez ce qu’il paie', texte: 'La fenêtre montre seulement ce qui reste à payer ; ce qu’il a déjà payé est replié en bas. Tout est coché d’office. Décochez ce que le patient ne paie pas aujourd’hui ou réduisez un montant pour un paiement partiel.'},
      {titre: 'Choisissez le mode de paiement', texte: 'Espèces : saisissez la somme remise, la monnaie à rendre s’affiche. Mobile Money ou virement : la référence de la transaction est obligatoire.'},
      {titre: 'Encaissez et remettez le reçu', texte: 'Un seul reçu pour tout le passage, avec seulement ce que le patient paie ce jour-là. Imprimez-le et remettez-le au patient.'},
      {titre: 'Retrouvez tous les reçus d’un patient', texte: 'Onglet « Reçus d’un patient » : cherchez son nom, puis imprimez tout sur une feuille, ou chaque reçu l’un après l’autre.'},
      {titre: 'Clôturez la journée', texte: 'L’onglet « Reçus du jour » donne le total par mode de paiement, par service et par caissier, à rapprocher du tiroir-caisse.'},
    ],
    astuces: ['Le médecin, le laborantin, le pharmacien, la sage-femme et le kinésithérapeute n’encaissent jamais : ils voient seulement « réglé » ou « à régler à la caisse ».',
      'Une analyse non réglée ne peut pas être prélevée (sauf urgence, tracée).',
      'Annuler un reçu remet la dette dans la file. Ce droit n’est jamais donné à l’accueil.'],
    liens: [{libelle: 'Factures des visites', route: '/caisse/visites', icone: 'receipt_long'}, {libelle: 'Accueil et tickets', route: '/tickets', icone: 'confirmation_number'}],
  },

  caisse: {
    titre: 'Encaisser une visite', icone: 'point_of_sale',
    resume: 'Une facture par visite : consultation, analyses et actes. Le reçu s’imprime après chaque règlement.',
    etapes: [
      {titre: 'Ouvrez la visite', texte: 'Cherchez le patient ou le numéro de ticket, puis « Ouvrir ».'},
      {titre: 'Ouvrez la facture', texte: 'Le tarif du motif de consultation est repris automatiquement.'},
      {titre: 'Ajoutez les actes', texte: 'Analyses et actes s’ajoutent avant le premier règlement. Les analyses validées peuvent encore s’ajouter après.'},
      {titre: 'Appliquez le tiers payant', texte: 'Pour un assuré, la part de l’organisme est déduite : le patient ne paie que sa part.'},
      {titre: 'Encaissez et imprimez le reçu', texte: 'Saisissez le montant reçu et le mode de paiement. « Tout le solde » remplit le montant restant.'},
    ],
    astuces: ['L’annulation d’un règlement demande un droit spécial, jamais donné à l’accueil.',
      'Le résultat d’analyse n’apparaît sur le téléphone du patient qu’une fois la facture soldée.'],
    liens: [{libelle: 'Accueil et tickets', route: '/tickets', icone: 'confirmation_number'}],
  },

  triage: {
    titre: 'Faire le triage', icone: 'monitor_heart',
    resume: 'Prenez les constantes avant la consultation : elles alimentent le dossier et les courbes du patient.',
    etapes: [
      {titre: 'Mesurez et saisissez', texte: 'Tension, pouls, température, fréquence respiratoire, saturation, poids et taille.'},
      {titre: 'Vérifiez les valeurs signalées', texte: 'Une valeur hors des limites habituelles est mise en évidence.'},
      {titre: 'Enregistrez', texte: 'L’IMC est calculé et le poids sera repris sur les ordonnances.'},
    ],
  },

  laboratoire: {
    titre: 'Traiter une demande d’analyse', icone: 'biotech',
    resume: 'Du prélèvement au compte rendu validé : chaque étape est tracée dans l’historique de la demande.',
    prerequis: ['Le catalogue d’analyses est importé ou vos examens sont créés avec leurs normes.'],
    etapes: [
      {titre: 'Prélevez et étiquetez', texte: 'Ouvrez la demande « À prélever » (réglée à la caisse), vérifiez l’identité du patient, enregistrez le prélèvement et collez les étiquettes code-barres. Les examens d’un même tube partagent un code.'},
      {titre: 'Réceptionnez l’échantillon', texte: 'Acceptez-le ou refusez-le avec un motif (hémolysé, insuffisant…). Le délai de rendu démarre à la réception.'},
      {titre: 'Saisissez les résultats', texte: 'Le contrôle qualité du jour de l’appareil doit être passé. La norme du patient (sexe, âge, grossesse) est choisie toute seule ; les paramètres calculés se remplissent.'},
      {titre: 'Faites valider par le biologiste', texte: 'Il relit, compare à l’antériorité, puis valide ou renvoie pour correction.'},
      {titre: 'Imprimez et remettez les résultats', texte: 'Depuis « Impression des résultats », imprimez ceux du jour en une fois. Le patient le télécharge sur son téléphone dès que l’analyse est réglée.'},
    ],
    automatique: ['Valeurs critiques signalées et suivies jusqu’à l’appel du prescripteur.',
      'Contrôle qualité Westgard : un appareil en échec ne peut pas servir à la saisie.',
      '« Valider en série » publie d’un coup les résultats entièrement normaux, après relecture.'],
    liens: [{libelle: 'Qualité et appareils', route: '/laboratoire/qualite', icone: 'verified'},
      {libelle: 'Suivis critiques', route: '/laboratoire/suivis-critiques', icone: 'priority_high'}],
  },

  'impression-resultats': {
    titre: 'Imprimer les résultats', icone: 'print',
    resume: 'Tous les comptes rendus validés d’une journée, imprimés en une fois : une feuille par patient, avec en-tête et cachet.',
    prerequis: ['Les examens sont validés par le biologiste.'],
    etapes: [
      {titre: 'Choisissez la journée', texte: 'Par défaut, aujourd’hui. L’onglet « À imprimer » montre ce qui n’a pas encore été imprimé.'},
      {titre: 'Vérifiez la sélection', texte: 'Sont cochés d’office les comptes rendus complets et réglés. « Non réglé » : ne remettez pas le résultat avant le passage à la caisse.'},
      {titre: 'Imprimez', texte: '« Imprimer la sélection » : chaque patient sur sa propre feuille. Le bouton imprimante d’une ligne imprime un seul patient.'},
      {titre: 'Classez ou remettez', texte: 'Une fois imprimé, le compte rendu passe en « Imprimé à hh:mm ». Un rectificatif le remet automatiquement à imprimer.'},
    ],
    automatique: ['Examens regroupés par discipline (hématologie, biochimie, parasitologie…) avec antériorités.',
      'Chaque impression est tracée dans le journal de l’examen.'],
    liens: [{libelle: 'Demandes et échantillons', route: '/laboratoire', icone: 'biotech'}],
  },

  analyse: {
    titre: 'Enregistrer une analyse', icone: 'science',
    resume: 'Les analyses réalisées s’ajoutent à la facture de la visite ; l’encaissement se fait à la caisse.',
    etapes: [
      {titre: 'Choisissez le patient et l’examen', texte: 'Le prix vient du type d’analyse.'},
      {titre: 'Enregistrez', texte: 'L’analyse apparaît dans la facture de la visite.'},
      {titre: 'Faites régler à la caisse', texte: 'Le résultat ne sera visible par le patient qu’après règlement.', lien: {libelle: 'Caisse', route: '/caisse'}},
    ],
  },

  resultats: {
    titre: 'Saisir un résultat hors circuit', icone: 'assignment',
    resume: 'Pour les analyses faites hors du circuit du laboratoire (sous-traitées, anciennes).',
    etapes: [
      {titre: 'Retrouvez l’analyse', texte: 'Cherchez par patient ou par examen.'},
      {titre: 'Saisissez ou corrigez le résultat', texte: 'Indiquez la valeur, l’unité et le commentaire.'},
    ],
    astuces: ['Pour le circuit complet (prélèvement, validation, compte rendu), utilisez la page Laboratoire.'],
    liens: [{libelle: 'Laboratoire', route: '/laboratoire', icone: 'biotech'}],
  },

  soins: {
    titre: 'Administrer les soins', icone: 'vaccines',
    resume: 'Les consignes des médecins et le plan de soins du jour, prise par prise.',
    etapes: [
      {titre: 'Écoutez les consignes du médecin', texte: 'Écoutez jusqu’au bout, touchez « J’ai compris », puis « Soin fait » quand c’est terminé. « Répondre » envoie au médecin un message vocal ou écrit : une question, ou ce que vous avez vu.'},
      {titre: 'Ouvrez la fiche de soins du patient', texte: 'Les prises du jour sont rangées par heure.'},
      {titre: 'Tracez chaque prise', texte: 'Administré, non administré ou refusé, avec un commentaire si besoin.'},
      {titre: 'Notez les constantes', texte: 'Elles complètent les courbes du dossier.'},
      {titre: 'Écrivez les transmissions', texte: 'L’équipe suivante voit ce qui s’est passé pendant votre garde.'},
    ],
    automatique: ['Sans connexion, chaque soin est gardé sur ce poste avec sa vraie heure et part seul au retour du réseau.',
      'Un médicament de la pharmacie est sorti du stock et facturé au séjour.',
      'Un médicament acheté dehors par le patient est tracé, jamais déstocké ni facturé.'],
    liens: [{libelle: 'Hospitalisation', route: '/hospitalisation', icone: 'bed'}],
  },

  hospitalisation: {
    titre: 'Gérer les lits et les séjours', icone: 'bed',
    resume: 'Le plan des lits en temps réel : admissions, transferts, sorties et facturation des nuitées.',
    prerequis: ['Les services, chambres et lits sont configurés, avec le tarif de nuitée.'],
    etapes: [
      {titre: 'Configurez vos services', texte: '« Configurer » crée services, chambres et lits.'},
      {titre: 'Admettez le patient', texte: 'Choisissez un lit libre : il passe à « Occupé ».'},
      {titre: 'Suivez le séjour', texte: 'Actes, soins et transferts s’ajoutent à la facture du séjour.'},
      {titre: 'Faites sortir le patient', texte: 'Le lit passe en nettoyage, puis redevient libre.'},
      {titre: 'Faites régler à la caisse', texte: 'Nuitées (par changement de date à Bamako, une nuit minimum) et actes partent dans la file de la caisse : acompte ou solde s’y paient.'},
    ],
    liens: [{libelle: 'Soins infirmiers', route: '/soins', icone: 'vaccines'}],
  },

  maternite: {
    titre: 'Suivre une grossesse', icone: 'pregnant_woman',
    resume: 'CPN, bilans, PTME, accouchement (recommandations OMS), suites de couches des 6 premières heures, CPoN et planification '
      + 'familiale dans un seul dossier, imprimable en carnet complet.',
    etapes: [
      {titre: 'Ouvrez une grossesse', texte: '« Nouvelle grossesse » : DDR ou terme échographique, antécédents cochés par grand type, dernier accouchement (l’IIG se calcule), VAT déjà reçues.'},
      {titre: 'Enregistrez chaque CPN', texte: 'Plaintes, constantes, hauteur utérine, BCF, présentation (céphalique ou siège et leurs variétés), TPI dès 13 SA, VAT 1 à 5, conseils donnés. Le crayon permet de corriger une CPN.'},
      {titre: 'Saisissez les bilans', texte: 'Onglet « Bilans » : groupe-rhésus, NFS, VIH, syphilis, AgHBs, échographies… Les bilans essentiels manquants sont signalés.'},
      {titre: 'Surveillez les deux courbes', texte: 'BCF + hauteur utérine par CPN, et hauteur utérine selon les SA : les points anormaux sont en rouge et expliqués.'},
      {titre: 'Admettez en salle de naissance', texte: 'L’admission reprend le dossier (taille, G/P, IIG, CPN, césarienne, VIH) et classe chaque élément en normal, alerte ou référence selon le guide GGTA, avec la conduite à tenir.'},
      {titre: 'Suivez le travail au partographe', texte: 'Une colonne par contrôle (30 min, 15 min au 2e stade) : les valeurs d’alerte passent en rouge, la stagnation de la dilatation et les contrôles en retard sont signalés.'},
      {titre: 'Déclarez l’accouchement', texte: 'Le formulaire reprend l’admission et le partographe : naissance, GATPA, pertes, complications et soins essentiels du nouveau-né.'},
      {titre: 'Suites de couches puis CPoN', texte: 'Surveillance pendant les 6 heures qui suivent l’accouchement, puis CPoN 1 (avant J3), CPoN 2 (J7 à J14) et 6 semaines.'},
      {titre: 'PTME et PF', texte: 'Le suivi PTME s’ouvre dès un VIH positif. La PF calcule le prochain rendez-vous et liste les femmes en retard.'},
    ],
    automatique: ['Alertes : HU > 35 cm, HU < 29 cm à terme, BCF hors 110–160, TPI dose 1 non donnée à 15 SA, VAT en retard, IIG < 2 ans, '
      + 'siège ou transverse en fin de grossesse, plaintes de danger, CPN en retard sur le calendrier OMS (sans rien bloquer), hémorragie, '
      + 'GATPA incomplète, hypothermie du nouveau-né, CPoN à faire.'],
  },

  reeducation: {
    titre: 'Faire tourner le centre de rééducation', icone: 'accessible_forward',
    resume: 'Le médecin prescrit depuis sa consultation, le centre accueille la prescription, le kiné fait le bilan selon la CIF de l’OMS, '
      + 'fixe les objectifs, note les séances, puis clôture avec un compte rendu pour le médecin. L’onglet « Résultats » montre ce que le centre apporte.',
    prerequis: ['Le module « Rééducation et kinésithérapie » est activé dans l’abonnement.',
      'Les kinésithérapeutes ont un compte avec le rôle « Kinésithérapeute ».'],
    etapes: [
      {titre: 'Accueillez les prescriptions', texte: 'Onglet « Prescriptions » : « Accueillir » ouvre le programme déjà rempli avec la prescription du médecin ; '
        + 'ajoutez le tarif et le kiné. Sans prescription, « Nouveau programme ».'},
      {titre: 'Faites le bilan initial', texte: 'Dans le programme : douleur, autonomie (Barthel), marche (TUG, 6 minutes), articulations, force (MRC) '
        + 'et fonctionnement selon la CIF de l’OMS (0 à 4). Ne remplissez que ce qui concerne le patient.'},
      {titre: 'Fixez les objectifs avec le patient', texte: 'Onglet « Objectifs » : précis et datés (ex. marcher 200 m sans canne en 4 semaines).'},
      {titre: 'Planifiez toute la série', texte: '« Planifier les séances » : cochez les jours (ex. lundi, mercredi, vendredi) et l’heure ; les dates sont créées d’un coup.'},
      {titre: 'Chaque jour, suivez le planning', texte: 'Onglet « Planning » : après chaque séance, « Faite » (techniques et douleur) ou « Absent ».'},
      {titre: 'Faites régler à la caisse', texte: 'Les séances faites (ou le forfait) partent dans la file de la caisse. Le kinésithérapeute n’encaisse pas : l’onglet « Paiements » montre ce qui est réglé.'},
      {titre: 'Clôturez avec le bilan final', texte: 'Bilan final, évaluation des objectifs, puis « Fin de prise en charge » : motif, état du patient, conclusion '
        + 'et exercices à la maison. Le compte rendu s’imprime pour le médecin.'},
    ],
    astuces: ['Une absence n’est jamais facturée : replanifiez une séance à la place.',
      'Le programme ne laisse pas planifier plus de séances que prescrites : pour prolonger, modifiez le nombre avec la nouvelle ordonnance.',
      'Le réceptionniste voit le planning mais ne note pas les séances. Tous les paiements se font à la caisse.',
      'L’onglet « Paiements » liste les patients qui doivent encore de l’argent ; pour un compte de caisse, « Encaisser à la caisse » ouvre la caisse sur ce patient.',
      'Le menu « Kinésithérapie » suit le parcours dans l’ordre : prescription, accueil, séances du jour, patients suivis, paiements, résultats.'],
    automatique: ['Alertes : deux absences de suite, douleur qui augmente ou ne baisse pas, fin de prescription proche, séance passée non renseignée, reste à payer.',
      'Un créneau déjà pris par le kiné ou par le patient est refusé avec le nom du rendez-vous en conflit.',
      'Les encaissements entrent dans la caisse du jour du tableau de bord.'],
    liens: [{libelle: 'Créer le compte d’un kinésithérapeute', route: '/utilisateurs', icone: 'badge'},
      {libelle: 'Activer le module', route: '/abonnement', icone: 'workspace_premium'}],
  },

  'reeducation-programme': {
    titre: 'Suivre un programme de rééducation', icone: 'accessible_forward',
    resume: 'Tout le parcours du patient : séances, douleur séance après séance, bilans comparés et paiements. Le cadre « Prochaine étape » en haut de la page dit toujours quoi faire ensuite.',
    etapes: [
      {titre: 'Bilan initial', texte: 'Onglet « Bilans et progrès », « Bilan initial » : échelles validées et cotation CIF. Il sert de point de départ.'},
      {titre: 'Objectifs', texte: 'Onglet « Objectifs » : choisissez un problème coté au bilan, le niveau visé et l’échéance.'},
      {titre: 'Planifiez les séances', texte: '« Planifier les séances » : jours de la semaine, heure, kiné. L’aperçu montre les dates avant d’enregistrer.'},
      {titre: 'Notez chaque séance', texte: '« Faite » : cochez les techniques, notez la douleur au début et à la fin (0 à 10), les exercices à faire à la maison.'},
      {titre: 'Envoyez le patient à la caisse', texte: 'Tout se paie à la caisse, qui remet un reçu unique. L’onglet « Paiements » montre « Réglé » ou « À régler à la caisse ».'},
      {titre: 'Bilan intermédiaire puis final', texte: 'Le nouveau bilan reprend le précédent : corrigez ce qui a changé. Les progrès se calculent seuls.'},
      {titre: 'Évaluez les objectifs', texte: '« Évaluer » : de −2 (bien moins que prévu) à +2 (bien au-delà) ; 0 = atteint.'},
      {titre: 'Fin de prise en charge', texte: 'Motif, état du patient (guéri, amélioré…), conclusion et exercices à la maison, puis « Compte rendu » pour le médecin.'},
    ],
    astuces: ['Annuler une séance déjà faite demande le droit « Rééducation : modifier » ; ce qui a été payé reste en avance pour le patient.',
      '« Suspendre » libère les créneaux planifiés ; « Reprendre » permet de replanifier.'],
    automatique: ['La courbe de douleur se trace d’elle-même à partir des séances faites.',
      'La prochaine séance proposée reprend les techniques et les exercices de la précédente.'],
  },

  assurances: {
    titre: 'Gérer le tiers payant', icone: 'shield',
    resume: 'Organismes, conventions, patients assurés, bordereaux et remboursements.',
    etapes: [
      {titre: 'Créez les organismes', texte: '« Configurer les organismes » puis une convention avec les taux (actes, pharmacie, hospitalisation).'},
      {titre: 'Déclarez les assurés', texte: 'Ajoutez la couverture du patient avec son numéro d’adhérent.'},
      {titre: 'Appliquez la prise en charge', texte: 'À la caisse, à la pharmacie ou sur le séjour : le patient ne paie que sa part.'},
      {titre: 'Préparez le bordereau', texte: 'Seuls les documents clos et dont la part patient est payée y entrent.'},
      {titre: 'Envoyez puis suivez le règlement', texte: 'Marquez le bordereau envoyé, puis enregistrez le paiement ou les rejets.'},
    ],
    astuces: ['Un rejet de l’assureur reste à la charge de l’établissement, jamais refacturé au patient.'],
  },

  emplois: {
    titre: 'Rendez-vous des médecins', icone: 'event',
    resume: 'L’agenda montre, pour chaque médecin, les patients attendus et les heures encore libres. Une heure ne peut pas être donnée deux fois.',
    etapes: [
      {titre: 'Publiez les heures de consultation', texte: 'Bouton « Publier des heures » : un jour précis, ou les mêmes jours chaque semaine.'},
      {titre: 'Donnez un rendez-vous', texte: 'Touchez une heure « Libre » dans la journée du médecin, ou « Nouveau rendez-vous ». Le patient au téléphone ou à l’accueil reçoit une heure tout de suite.'},
      {titre: 'Confirmez les demandes', texte: 'Onglet « À confirmer » : les rendez-vous demandés par les patients depuis leur téléphone.'},
      {titre: 'Rappelez la veille', texte: 'Ouvrez le rendez-vous puis « Rappeler par WhatsApp » ou « Appeler » : le message est déjà écrit.'},
      {titre: 'Le jour venu, touchez « Patient arrivé »', texte: 'Son ticket est créé avec le bon médecin, et la caisse s’ouvre.', lien: {libelle: 'Accueil et tickets', route: '/tickets'}},
    ],
    astuces: ['Un médecin gère ses propres heures ; l’accueil et la direction gèrent celles de tous.'],
  },
  motifs: {
    titre: 'Motifs de consultation et tarifs', icone: 'assignment',
    resume: 'Chaque motif a un tarif : c’est lui que la caisse encaisse quand l’accueil crée un ticket avec ce motif.',
    etapes: [
      {titre: 'Créez un motif par type de visite', texte: 'Ex. « Consultation générale », « Consultation prénatale », « Pansement ». Un nom ne peut servir qu’une fois.'},
      {titre: 'Indiquez le tarif en FCFA', texte: 'Un montant entier. Il est repris tel quel sur la facture de la visite.'},
      {titre: 'Utilisez-le à l’accueil', texte: 'Le motif se choisit dans « Nouveau ticket ».', lien: {libelle: 'Accueil et tickets', route: '/tickets'}},
    ],
  },
  departements: {
    titre: 'Départements de la structure', icone: 'domain',
    resume: 'Les services de votre structure (médecine générale, pédiatrie, maternité…) : chaque membre du personnel y est rattaché.',
    etapes: [
      {titre: 'Créez vos services', texte: 'Un nom par service, sans doublon.'},
      {titre: 'Rattachez le personnel', texte: 'À la création d’un compte, choisissez son département.', lien: {libelle: 'Personnel', route: '/utilisateurs'}},
    ],
  },
  'laboratoire-consultation': {
    titre: 'Analyses de votre patient', icone: 'biotech',
    resume: 'Les examens prescrits pendant cette consultation et où ils en sont : paiement, prélèvement, résultat.',
    etapes: [
      {titre: 'Prescrivez', texte: 'Bouton « Nouvelle demande » : choisissez l’examen. Il s’ajoute d’office à la facture de la visite.'},
      {titre: 'Envoyez le patient à la caisse', texte: 'Tant que l’examen porte « À régler à la caisse », le laboratoire ne prélève pas (sauf urgence).'},
      {titre: 'Lisez le résultat validé', texte: 'Quand l’examen est « Validée », ouvrez-le pour lire le compte rendu du biologiste.'},
    ],
  },

  utilisateurs: {
    titre: 'Créer les comptes du personnel', icone: 'badge',
    resume: 'Un compte nominatif par personne : chacun ne voit que ce que son rôle permet.',
    etapes: [
      {titre: 'Ajoutez la personne', texte: 'Nom, e-mail, téléphone, rôle. Pour un médecin, sa spécialité et son numéro d’Ordre.'},
      {titre: 'Communiquez ses identifiants', texte: 'Elle se connecte avec son e-mail et le mot de passe choisi.'},
      {titre: 'Ajustez ses droits si besoin', texte: 'Les droits par défaut du rôle s’appliquent.', lien: {libelle: 'Droits d’accès', route: '/droits-acces'}},
    ],
    astuces: ['Ne partagez jamais un compte : chaque action est tracée au nom de la personne.'],
  },

  'droits-acces': {
    titre: 'Régler les droits d’accès', icone: 'admin_panel_settings',
    resume: 'Choisissez, service par service, ce que chaque personne peut consulter, créer, modifier ou supprimer.',
    etapes: [
      {titre: 'Choisissez la personne', texte: 'Ses droits actuels s’affichent par service.'},
      {titre: 'Cochez ou décochez', texte: 'Lire, créer, modifier, supprimer : donnez le minimum nécessaire.'},
      {titre: 'Enregistrez', texte: 'La personne voit le changement à sa prochaine connexion.'},
    ],
    astuces: ['L’accueil ne peut jamais recevoir le droit d’annuler un règlement de caisse.'],
  },

  structure: {
    titre: 'Paramétrer l’établissement', icone: 'domain',
    resume: 'Ces informations s’impriment en tête des reçus, ordonnances et comptes rendus.',
    etapes: [
      {titre: 'Complétez l’identité', texte: 'Nom, type, adresse, téléphone, e-mail, agrément et pied de page.'},
      {titre: 'Ajoutez le logo', texte: 'Image PNG de 2 Mo au plus, sur fond clair.'},
      {titre: 'Ajoutez le cachet de l’établissement', texte: 'Il s’imprime sur les documents. Chaque médecin peut aussi déposer son propre cachet depuis la page Prescriptions.'},
    ],
    liens: [{libelle: 'Mon abonnement', route: '/abonnement', icone: 'workspace_premium'}],
  },

  abonnement: {
    titre: 'Gérer votre abonnement', icone: 'workspace_premium',
    resume: 'Vos modules, votre échéance, vos factures et vos paiements Keneyaso.',
    etapes: [
      {titre: 'Ajoutez un module', texte: 'Il est facturé au prorata des jours restants jusqu’à l’échéance commune.'},
      {titre: 'Réglez la facture', texte: 'Mobile Money en ligne, ou paiement déclaré avec la référence et la preuve.'},
      {titre: 'Suivez votre consommation', texte: 'Les actes au-delà de la franchise sont facturés le mois suivant.'},
    ],
    astuces: ['Un module résilié reste actif jusqu’à la fin de la période payée.'],
  },
};
