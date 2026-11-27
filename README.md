# DogDate — Rennes Métropole (Interface Web officielle)

Interface Web officielle de la communauté **DogDate (Rennes Métropole)**, synchronisée en temps réel avec l’application Android via Firebase Authentication et Cloud Firestore.

---

## Sommaire

1. [Présentation](#-présentation)
2. [Fonctionnalités principales](#-fonctionnalités-principales)
3. [Architecture & Stack technique](#-architecture--stack-technique)
4. [Configuration Firebase & Sécurité](#-configuration-firebase--sécurité)
5. [Installation et lancement](#-installation-et-lancement)
6. [Structure du projet](#-structure-du-projet)
7. [Retours de test & Assistance](#-retours-de-test--assistance)

---

## Présentation

DogDate met en relation les propriétaires de chiens et passionnés canins de **Rennes Métropole** (Thabor, Prairies Saint-Martin, Gayeulles, Beaulieu, Villejean, etc.) pour organiser des balades, échanger en temps réel et s’entraider au quotidien.

Cette application Web partage exactement les mêmes données que l’application mobile Android et propose deux espaces distincts :
- **Espace Utilisateurs** : découverte, messagerie, vie locale dans les parcs, pet-sitting, gestion du profil maître/chiens et support.
- **Console Superviseur** : modération communautaire, suivi sur 14 jours avec audit IA Gemini, validation des certifications Maître, bannissements et annonces officielles.

---

## Fonctionnalités principales

### Espace Utilisateurs
- **Authentification multi-fournisseurs** : connexion via **Google**, **GitHub** ou **E-mail / Mot de passe** (avec réinitialisation de mot de passe).
- **Découverte & Rencontres (`dating_profiles`, `swipes`)** : cartes style application mobile avec photos multiples, filtres par secteur rennais, âge, gabarit, niveau d’énergie et possession de chien, score de compatibilité, actions J’aime / Super Like / Passer / Retour.
- **Messagerie temps réel (`conversations`, `messages`)** : discussions instantanées synchronisées avec l’app Android et signalement direct.
- **Parcs & Vie locale** :
  - Check-ins en direct dans les parcs rennais (`park_checkins`)
  - Balades collectives (`collective_walks`)
  - Signalements terrain communautaires (`waze_map_reports`)
  - Alertes SOS chien perdu / trouvé (`lost_dog_alerts`)
- **Pet-Sitting (`pet_sitting_offers`, `pro_appointments`)** : publication d’offres de garde/promenade et prise de rendez-vous.
- **Mon Profil & Assistance (`users`, `support_requests`)** : édition du profil maître et de ses chiens, mode pause, demande de certification Maître, choix/personnalisation du logo de l’application et tickets d’assistance.

### Console Superviseur
*(Accessible uniquement au compte administrateur vérifié)*
- **Annuaire des membres** avec vue complète des fiches (maître, chiens, justificatifs privés).
- **Modération des signalements (`moderation_reports`)** : résolution, classement ou escalade.
- **Surveillance 14 jours & Audit IA Gemini (`surveillance_profiles`, `activity_logs`)** : journal d’activité et analyse comportementale générée côté serveur via `@google/genai`.
- **Validation des certifications Maître** : approbation ou révocation avec motif.
- **Bannissements définitifs (`banned_users`, `banned_identifiers`)** : blocage par UID et par empreintes SHA-256 (e-mail et numéro de téléphone normalisé).
- **Opérations & Communication** : réponses aux tickets support, modération des alertes SOS et diffusion d’annonces officielles (`admin_announcements`).

---

## Architecture & Stack technique

- **Frontend** : React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Motion
- **Build & Serveur** : Vite 8 + Express (`server.ts`)
- **Backend Firebase** : Firebase Auth + Cloud Firestore (base nommée dédiée)
- **IA Serveur** : SDK `@google/genai` (route authentifiée `/api/supervisor/gemini-audit`)

---

## Configuration Firebase & Sécurité

- **Projet Firebase** : `speedy-crane-465909-q6`
- **Base Firestore nommée** : `ai-studio-android-dogdate-6c78495a-191d-4d05-9f84-df62fee89095`  
  *(Initialisée explicitement via `getFirestore(app, "ai-studio-android-dogdate-6c78495a-191d-4d05-9f84-df62fee89095")` ; la base `(default)` n’est pas utilisée.)*
- **Règles Firestore (`firestore.rules`)** : les règles de sécurité déjà déployées sur le projet Android doivent être conservées intactes.
- **Séparation des données** : les informations privées (`email`, `phoneNumber`, justificatifs de certification) restent exclusivement dans `users/{uid}` et ne sont jamais écrites dans `dating_profiles`.
- **Contrôle des accès** : vérification des comptes et identifiants bannis (`banned_users` et `banned_identifiers`) à la connexion et à l’inscription.

---

## Installation et lancement

### Prérequis
- Node.js 20+
- Un fichier `.env` configuré à partir de `.env.example` :

```env
GEMINI_API_KEY="VOTRE_CLE_GEMINI_API"
APP_URL="http://localhost:3000"
```

### Commandes

```bash
# 1. Installer les dépendances
npm install

# 2. Lancer le serveur de développement (Express + Vite sur le port 3000)
npm run dev

# 3. Vérifier le typage TypeScript
npm run lint

# 4. Compiler pour la production
npm run build

# 5. Démarrer en mode production
npm start
```

---

## Structure du projet

```text
.
├── server.ts                          # Serveur Express, API audit Gemini & middleware Vite
├── firebase-applet-config.json        # Configuration Firebase Web (base nommée Android)
├── firebase-blueprint.json            # Schéma des collections Firestore
├── src/
│   ├── App.tsx                        # Point d'entrée UI, navigation & routage espaces
│   ├── contexts/
│   │   └── LogoContext.tsx            # Gestion unifiée du logo et du favicon
│   ├── lib/
│   │   ├── firebase.ts                # Initialisation Auth & Firestore nommé
│   │   ├── normalizers.ts             # Normalisation des schémas Android/Web Firestore
│   │   └── security.ts                # Vérification bannissements SHA-256 & sanitisation
│   ├── types/
│   │   └── dogdate.ts                 # Types TypeScript DogDate
│   └── components/
│       ├── AuthGate.tsx               # Page d'accueil & connexion
│       ├── BrandLogo.tsx              # Logo unifié & sélecteur de logo
│       ├── user/                      # Découverte, Messagerie, Parcs, Pet-Sitting, Compte
│       └── supervisor/                # Console Superviseur & Audit IA
└── README.md
```

---

## Retours de test & Assistance

Vous testez **DogDate — Rennes Métropole** ? Partagez vos retours, bugs rencontrés ou suggestions d’amélioration directement via notre formulaire de test :

- **Formulaire de retour de test** : [https://forms.gle/mZujSYMF34VerkMz6](https://forms.gle/mZujSYMF34VerkMz6)
- **Contact support** : [dogdate@netc.fr](mailto:dogdate@netc.fr)
