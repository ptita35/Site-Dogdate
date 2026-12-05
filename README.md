# DogDate — Rennes Métropole (Interface Web officielle)

Interface Web officielle de la communauté **DogDate (Rennes Métropole)**, synchronisée en temps réel avec l’application Android via Firebase Authentication et Cloud Firestore.

---

## Sommaire

1. [Présentation](#présentation)
2. [Toutes les fonctionnalités du site](#toutes-les-fonctionnalités-du-site)
3. [Architecture & Stack technique](#architecture--stack-technique)
4. [Configuration Firebase & Sécurité](#configuration-firebase--sécurité)
5. [Structure du projet](#structure-du-projet)
6. [Application Android (APK)](#application-android-apk)
7. [Retours de test & Assistance](#retours-de-test--assistance)

---

## Présentation

DogDate met en relation les propriétaires de chiens et passionnés canins de **Rennes Métropole** (Thabor, Prairies Saint-Martin, Gayeulles, Beaulieu, Villejean, Beauregard, Maurepas, Bréquigny, Étangs d’Apigné, etc.) pour organiser des balades, favoriser le bien-être de l’animal et du maître, échanger en temps réel et s’entraider au quotidien (y compris pour la garde lors de soirées ou déplacements).

Cette application Web partage en direct les mêmes données et fonctionnalités que l’application mobile Android et permet de retrouver toute l’expérience communautaire depuis un ordinateur ou un mobile.

---

## Toutes les fonctionnalités du site

### 1. Accueil, Authentification & Navigation générale

- **Connexion & Création de compte multi-fournisseurs** : authentification sécurisée via **Google**, **GitHub** ou **E-mail / Mot de passe**, avec formulaire de **réinitialisation de mot de passe** par e-mail.
- **Menu Sommaire dans la barre des tâches** : menu déroulant numéroté accessible dès la page d’accueil et depuis l’espace connecté pour naviguer rapidement vers chaque rubrique, changer de thème, choisir le logo ou accéder au formulaire de retour de test.
- **Mode sombre / Mode clair** : thème adaptatif persistant (mémorisé localement et basé par défaut sur la préférence système), activable depuis la barre supérieure, le menu Sommaire, le pied de page et la carte Apparence du profil.
- **Personnalisation du logo de l’application** : galerie de logos vectoriels DogDate ou import d’un logo personnalisé (fichier PNG, JPG, SVG ou URL) appliqué uniformément dans l’en-tête, les écrans clés et le favicon du navigateur.
- **Section Bien-être de l’animal** : présentation des bénéfices des balades, de la socialisation et de la garde ponctuelle pour le maître (sérénité lors des absences, lien social, complicité apaisée) et pour l’animal domestiqué (réduction de l’anxiété de séparation, socialisation positive, stimulation physique et mentale).
- **Navigation responsive** : barre de navigation supérieure sur ordinateur et barre d’onglets fixe en bas d’écran sur mobile.

### 2. Découverte & Rencontres (`dating_profiles`, `swipes`)

- **Double mode d’affichage** :
  - **Vue Cartes** (style swipe mobile) avec navigation multi-photos et raccourcis clavier (`←` Passer, `→` J’aime, `↑` Super Like, `I` Fiche complète, `Échap` Fermer).
  - **Vue Grille** pour parcourir plusieurs profils simultanément.
- **Trois portées de recherche** :
  - **À découvrir** : profils non encore consultés.
  - **Vous ont liké** : compteur en direct et liste des membres ayant déjà envoyé un Like ou un Super Like à votre profil.
  - **Tous** : ensemble des membres actifs de la communauté.
- **Filtres multicritères** : secteur à Rennes Métropole, gabarit du chien (*Petit*, *Moyen*, *Grand*, *Très grand*), niveau d’énergie (*Calme*, *Modéré*, *Énergique*, *Très actif*), situation animale (*Avec ou sans chien*, *Avec chien uniquement*, *Sans animal*) et tranche d’âge du maître.
- **Score de compatibilité** : calcul automatique selon la proximité géographique à Rennes, la présence d’un compagnon, le gabarit et le niveau d’énergie.
- **Actions & Fiche détaillée** : boutons **J’aime**, **Super Like**, **Passer** et **Retour** (annulation du dernier swipe), modale de fiche complète (bio, objectif de rencontre, détails complets des chiens avec race, âge, gabarit, énergie, tempérament et statuts **Vacciné** / **Stérilisé**), bannière de **Match réciproque / Super Match** avec ouverture instantanée du chat, accès direct à la messagerie et **signalement** d’un profil.

### 3. Messagerie en temps réel (`conversations`, `messages`)

- **Discussions synchronisées** : liste des conversations triées par activité avec aperçu du dernier message, horodatage et photo/initiales du correspondant.
- **Chat instantané** : envoi de messages en direct, affichage du contexte partenaire (secteur, chiens), suggestions rapides de premier message (*« Balade au Thabor cette semaine ? »*, *« Dispo pour une sortie chien ? »*, etc.) et option de signalement depuis la conversation.

### 4. Parcs & Vie locale — Rennes Métropole

- **Annonces de la communauté** : affichage en tête de page des informations et communications locales actives.
- **Parcs en direct (`park_checkins`)** : indiquez votre présence en temps réel dans les parcs rennais (Parc du Thabor, Prairies Saint-Martin, Parc des Gayeulles, Parc Oberthür, Étangs d’Apigné, etc.) avec compteur d’affluence par parc, note rapide et retrait en un clic à la fin de la balade.
- **Balades collectives (`collective_walks`)** : création de sorties (titre, parc, date et heure, nombre de places maximum, consignes de laisse ou de rythme) et inscription / désinscription instantanée.
- **Alertes terrain (`waze_map_reports`)** : signalements communautaires par lieu (chenilles processionnaires, verre brisé, point d’eau hors service, clôture endommagée, forte affluence, chien non maîtrisé) avec niveau de vigilance (*Info*, *Attention*, *Danger*) et confirmation par les autres membres (*Toujours présent*).
- **SOS Chien perdu (`lost_dog_alerts`)** : diffusion rapide d’avis de recherche (prénom, race et signes distinctifs, secteur, dernier lieu vu, consignes et contact) et bouton pour marquer l’animal comme retrouvé.

### 5. Garde de chien & Pet-Sitting (`pet_sitting_offers`, `pro_appointments`)

- **Deux modes de publication** :
  - **Je m’absente** : publication d’un besoin de garde lors d’une soirée, d’un week-end, d’un déplacement, d’une journée de travail ou d’un imprévu, avec créneaux rapides, budget ou entraide/échange et bouton *Pré-remplir* reprenant automatiquement les informations de vos chiens.
  - **Je propose ma garde** : offres d’entraide locale ou de professionnel déclaré (ACACED / SIRET) pour soirées & nuits, garde à domicile, week-ends, promenades, visites ou éducation.
- **Consultation ciblée** : onglets *Tout*, *Gardiens dispos*, *Absences & Soirées*, filtre par secteur rennais et option *Soirées & week-ends*.
- **Réservation & suivi des gardes** : prise de contact directe par messagerie, modale pour réserver une garde ou proposer son aide (date/heure, motif d’absence, chien concerné, consignes) et suivi du statut des rendez-vous (*En attente*, *Confirmé*, *Terminé*, *Annulé*).
- **Bloc Bien-être animal** : rappel des apports de la garde ponctuelle pour le propriétaire et pour le chien.

### 6. Mon Profil, Fiches Chiens, FAQ & Assistance (`users`, `support_requests`)

- **Jauge de complétude du profil** : suivi en pourcentage et liste des éléments restants pour optimiser votre visibilité en Découverte.
- **Profil Maître** : prénom/pseudo public, âge, secteur à Rennes, numéro de téléphone privé (jamais publié), photo par URL ou sélection de portraits rapides, objectif de rencontre, présentation, bouton **Mettre mon profil en pause** (masquage temporaire de Découverte) et suppression définitive du compte.
- **Gestion complète des chiens** : ajout et retrait de fiches chiens avec prénom, race, âge, gabarit, énergie, tempérament, photo optionnelle et boutons interactifs pour indiquer les statuts **Vacciné** et **Stérilisé**.
- **Certification Maître** : dépôt d’une référence I-CAD ou d’un justificatif (strictement confidentiel) et suivi du statut de vérification.
- **Apparence & Personnalisation** : accès rapide au basculement **Mode sombre / Mode clair** et au choix du logo de l’application.
- **Questions fréquentes (FAQ)** : section accordéon interactive expliquant les rencontres et l’onglet *Vous ont liké*, l’utilisation sans chien, les fiches chiens, la garde lors d’absences, les parcs, la confidentialité des données et le mode sombre.
- **Assistance & Retours** : envoi et suivi de tickets d’assistance par catégorie, lien direct vers le support (`dogdate@netc.fr`) et accès au formulaire de retour de test.

---

## Architecture & Stack technique

- **Frontend** : React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Motion
- **Build & Serveur** : Vite 8 + Express (`server.ts`)
- **Backend Firebase** : Firebase Auth + Cloud Firestore (base nommée dédiée)

---

## Configuration Firebase & Sécurité

- **Projet Firebase** : `speedy-crane-465909-q6`
- **Base Firestore nommée** : `ai-studio-android-dogdate-6c78495a-191d-4d05-9f84-df62fee89095`  
  *(Initialisée explicitement via `getFirestore(app, "ai-studio-android-dogdate-6c78495a-191d-4d05-9f84-df62fee89095")` ; la base `(default)` n’est pas utilisée.)*
- **Règles Firestore (`firestore.rules`)** : les règles de sécurité déjà déployées sur le projet Android sont conservées intactes.
- **Confidentialité des données** : les informations privées (`email`, `phoneNumber`, justificatifs de certification) restent exclusivement dans `users/{uid}` et ne sont jamais écrites dans `dating_profiles`.

---

## Structure du projet

```text
.
├── .github/workflows/pages.yml          # Déploiement automatique vers GitHub Pages
├── docs/                                # Site statique compilé prêt pour GitHub Pages (index.html, 404.html, .nojekyll)
├── index.html                           # Page HTML d'entrée Vite (développement & build)
├── dogdate.html                         # Version HTML autonome prête à ouvrir
├── public/                              # Icône PWA & manifeste Web
├── scripts/
│   └── build-html.mjs                   # Génération de dogdate.html et du dossier /docs
├── server.ts                            # Serveur Express & middleware Vite
├── firebase-applet-config.json          # Configuration Firebase Web (base nommée Android)
├── firebase-blueprint.json              # Schéma des collections Firestore
├── src/
│   ├── App.tsx                          # Point d'entrée UI, navigation, Sommaire & barre mobile
│   ├── index.css                        # Styles globaux, thème clair/sombre & accessibilité
│   ├── assets/                          # Ressources visuelles locales (avatars & parcs)
│   ├── contexts/
│   │   ├── LogoContext.tsx              # Gestion unifiée du logo et du favicon
│   │   ├── ThemeContext.tsx             # Gestion persistante du mode sombre / clair
│   │   └── UiModeContext.tsx            # Bascule Mode Basique / Mode Simplifié
│   ├── lib/
│   │   ├── firebase.ts                  # Initialisation Auth & Firestore nommé
│   │   ├── normalizers.ts               # Normalisation des schémas Android/Web Firestore
│   │   └── security.ts                  # Vérifications d'accès & sanitisation des profils
│   ├── types/
│   │   └── dogdate.ts                   # Types TypeScript DogDate
│   └── components/
│       ├── AuthGate.tsx                 # Page d'accueil, connexion & section bien-être animal
│       ├── BrandLogo.tsx                # Logo unifié & sélecteur de logo
│       ├── OnboardingModal.tsx          # Guide de bienvenue & choix du logo post-inscription
│       └── user/                        # Découverte, Messagerie, Parcs, Pet-Sitting, Profil & FAQ
└── README.md
```

---

## Mise en ligne sur GitHub Pages (`nom-d-utilisateur.github.io`)

Le dépôt inclut déjà le dossier compilé **`docs/`** et le workflow **`.github/workflows/pages.yml`** pour héberger le site gratuitement sur `https://nom-d-utilisateur.github.io` :

1. Créez votre dépôt GitHub (par exemple `nom-d-utilisateur.github.io`) et poussez tout le code dessus.
2. Dans **Settings → Pages** sur GitHub :
   - **Option simple (sans compilation)** : choisissez **Deploy from a branch**, branche `main`, dossier **`/docs`**, puis enregistrez.
   - **Option automatique** : choisissez **Source : GitHub Actions** (le workflow inclus compile et déploie automatiquement à chaque push).
3. **Étape indispensable pour la connexion Firebase** : dans la console Firebase (**Authentication → Settings → Authorized domains**), ajoutez `nom-d-utilisateur.github.io` pour autoriser la connexion Google, GitHub et e-mail sur votre domaine GitHub Pages.

---

## Application Android (APK)

L’application mobile Android **DogDate** partage la même base Cloud Firestore et la même authentification Firebase que cette interface Web.

Pour distribuer l’APK sur GitHub :
1. Générez votre APK signé (`app-release.apk` / `dogdate-rennes.apk`) depuis Android Studio (`Build > Build Bundle(s) / APK(s) > Build APK(s)`).
2. Dans votre dépôt GitHub, ouvrez **Releases > Draft a new release**, créez un tag (ex. `v1.0.0`) et déposez le fichier `.apk` en pièce jointe (méthode recommandée pour les binaires Android).
3. Remplacez le lien ci-dessous par l’URL de votre release GitHub :
   - **Télécharger l’APK Android** : *(ajoutez ici le lien vers votre GitHub Release)*

---

## Retours de test & Assistance

Vous testez **DogDate — Rennes Métropole** ? Partagez vos retours, bugs rencontrés ou suggestions d’amélioration directement via notre formulaire de test :

- **Formulaire de retour de test** : [https://forms.gle/mZujSYMF34VerkMz6](https://forms.gle/mZujSYMF34VerkMz6)
- **Contact support** : [dogdate@netc.fr](mailto:dogdate@netc.fr)
