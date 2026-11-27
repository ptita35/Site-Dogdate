# DogDate — Rennes Métropole (Interface Web officielle)

Interface Web officielle de la communauté **DogDate (Rennes Métropole)**, synchronisée en temps réel avec l’application Android via Firebase Authentication et Cloud Firestore.

---

## Sommaire

1. [Présentation](#-présentation)
2. [Fonctionnalités principales](#-fonctionnalités-principales)
3. [Architecture & Stack technique](#-architecture--stack-technique)
4. [Configuration Firebase & Sécurité](#-configuration-firebase--sécurité)
5. [Structure du projet](#-structure-du-projet)
6. [Application Android (APK)](#-application-android-apk)
7. [Retours de test & Assistance](#-retours-de-test--assistance)

---

## Présentation

DogDate met en relation les propriétaires de chiens et passionnés canins de **Rennes Métropole** (Thabor, Prairies Saint-Martin, Gayeulles, Beaulieu, Villejean, etc.) pour organiser des balades, favoriser le bien-être de l’animal et du maître, échanger en temps réel et s’entraider au quotidien (y compris pour la garde lors de soirées ou déplacements).

Cette application Web partage en direct les mêmes données que l’application mobile Android et permet de retrouver toute l’expérience communautaire depuis un navigateur.

---

## Fonctionnalités principales

- **Authentification multi-fournisseurs** : connexion via **Google**, **GitHub** ou **E-mail / Mot de passe** (avec réinitialisation de mot de passe).
- **Découverte & Rencontres (`dating_profiles`, `swipes`)** : cartes style application mobile avec photos multiples, filtres par secteur rennais, âge, gabarit, niveau d’énergie et possession de chien, score de compatibilité, actions J’aime / Super Like / Passer / Retour.
- **Messagerie temps réel (`conversations`, `messages`)** : discussions instantanées synchronisées avec l’app Android.
- **Parcs & Vie locale** :
  - Check-ins en direct dans les parcs rennais (`park_checkins`)
  - Balades collectives (`collective_walks`)
  - Signalements terrain communautaires (`waze_map_reports`)
  - Alertes SOS chien perdu / trouvé (`lost_dog_alerts`)
- **Garde de chien & Pet-Sitting (`pet_sitting_offers`, `pro_appointments`)** : demandes de garde lors d’absences (soirées, week-ends, déplacements), propositions de garde, filtres dédiés et prise de rendez-vous.
- **Mon Profil & Assistance (`users`, `support_requests`)** : édition du profil maître et de ses chiens, mode pause, demande de certification Maître, choix/personnalisation du logo de l’application et tickets d’assistance.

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
- **Règles Firestore (`firestore.rules`)** : les règles de sécurité déjà déployées sur le projet Android doivent être conservées intactes.
- **Confidentialité des données** : les informations privées (`email`, `phoneNumber`, justificatifs de certification) restent exclusivement dans `users/{uid}` et ne sont jamais écrites dans `dating_profiles`.

---

## Structure du projet

```text
.
├── server.ts                          # Serveur Express & middleware Vite
├── firebase-applet-config.json        # Configuration Firebase Web (base nommée Android)
├── firebase-blueprint.json            # Schéma des collections Firestore
├── src/
│   ├── App.tsx                        # Point d'entrée UI & navigation
│   ├── contexts/
│   │   └── LogoContext.tsx            # Gestion unifiée du logo et du favicon
│   ├── lib/
│   │   ├── firebase.ts                # Initialisation Auth & Firestore nommé
│   │   ├── normalizers.ts             # Normalisation des schémas Android/Web Firestore
│   │   └── security.ts                # Vérifications d'accès & sanitisation des profils
│   ├── types/
│   │   └── dogdate.ts                 # Types TypeScript DogDate
│   └── components/
│       ├── AuthGate.tsx               # Page d'accueil & connexion
│       ├── BrandLogo.tsx              # Logo unifié & sélecteur de logo
│       └── user/                      # Découverte, Messagerie, Parcs, Pet-Sitting, Compte
└── README.md
```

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
