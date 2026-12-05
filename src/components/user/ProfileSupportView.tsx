import React, { useEffect, useState } from 'react';
import { User, deleteUser, signOut } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Save,
  Plus,
  Trash2,
  ShieldCheck,
  PauseCircle,
  PlayCircle,
  LifeBuoy,
  Mail,
  ExternalLink,
  MessageSquarePlus,
  HelpCircle,
  ChevronDown,
  Moon,
  Sun,
  SlidersHorizontal,
  Sparkles,
  Check,
} from 'lucide-react';
import { useBrandLogo } from '../../contexts/LogoContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useUiMode } from '../../contexts/UiModeContext';
import { BrandMark } from '../BrandLogo';
import {
  auth,
  db,
  formatFirestoreErrorMessage,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  normalizeSupportRequest,
  toMillis,
  type UnknownRecord,
} from '../../lib/normalizers';
import {
  buildSanitizedDatingProfile,
  checkUserBanned,
} from '../../lib/security';
import {
  DOG_ENERGIES,
  DOG_SIZES,
  DogEnergy,
  DogProfile,
  DogSize,
  RENNES_SECTORS,
  SupportRequest,
  UserPrivateProfile,
} from '../../types/dogdate';

interface ProfileSupportViewProps {
  firebaseUser: User;
  myProfile: UserPrivateProfile | null;
  onOpenOnboarding?: () => void;
}

const LOOKING_FOR_SUGGESTIONS = [
  'Rencontres & balades conviviales',
  'Rencontres sérieuses',
  'Nouvelles amitiés locales',
  'Sorties entre passionnés d’animaux',
];

export const ProfileSupportView: React.FC<ProfileSupportViewProps> = ({
  firebaseUser,
  myProfile,
  onOpenOnboarding,
}) => {
  const { openPicker } = useBrandLogo();
  const { isDark, toggleTheme } = useTheme();
  const { isSimplified, setUiMode } = useUiMode();
  const [displayName, setDisplayName] = useState(
    myProfile?.displayName || firebaseUser.displayName || ''
  );
  const [age, setAge] = useState<number>(myProfile?.age || 28);
  const [sector, setSector] = useState<string>(
    myProfile?.sector || RENNES_SECTORS[0]
  );
  const [phoneNumber, setPhoneNumber] = useState(myProfile?.phoneNumber || '');
  const [bio, setBio] = useState(myProfile?.bio || '');
  const [lookingFor, setLookingFor] = useState(
    myProfile?.lookingFor || 'Rencontres & balades conviviales'
  );
  const [photoUrl, setPhotoUrl] = useState(
    myProfile?.photoUrl || firebaseUser.photoURL || ''
  );
  const [hasDog, setHasDog] = useState<boolean>(
    myProfile?.hasDog ?? true
  );
  const [isPaused, setIsPaused] = useState<boolean>(
    myProfile?.isPaused ?? false
  );
  const [dogs, setDogs] = useState<DogProfile[]>(myProfile?.dogs || []);

  // Certification Maître (stockée uniquement dans users/{uid}, jamais dans dating_profiles)
  const [certNote, setCertNote] = useState(myProfile?.certificationNote || '');
  const [certProofRef, setCertProofRef] = useState(
    myProfile?.certificationProofRef || ''
  );

  // Nouveau chien (aligné avec les champs complets de l'application)
  const [newDogName, setNewDogName] = useState('');
  const [newDogBreed, setNewDogBreed] = useState('');
  const [newDogAge, setNewDogAge] = useState(2);
  const [newDogSize, setNewDogSize] = useState<DogSize>('Moyen');
  const [newDogEnergy, setNewDogEnergy] = useState<DogEnergy>('Énergique');
  const [newDogTemperament, setNewDogTemperament] = useState('');
  const [newDogVaccinated, setNewDogVaccinated] = useState(true);
  const [newDogNeutered, setNewDogNeutered] = useState(false);
  const [newDogPhotoUrl, setNewDogPhotoUrl] = useState('');

  // Support tickets
  const [tickets, setTickets] = useState<SupportRequest[]>([]);
  const [ticketCategory, setTicketCategory] = useState('Compte & Profil');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const FAQ_ITEMS = [
    {
      question: 'Comment fonctionnent les rencontres, le Super Like et l’onglet « Vous ont liké » ?',
      answer:
        'DogDate privilégie avant tout la rencontre entre personnes qui partagent l’amour des animaux. Le score de compatibilité tient compte de votre quartier à Rennes, de votre profil et de votre lien avec les animaux. L’onglet « Vous ont liké » affiche les personnes déjà intéressées, et un Like réciproque ouvre directement la discussion.',
    },
    {
      question: 'Puis-je utiliser DogDate si je n’ai pas de chien ?',
      answer:
        'Oui, tout à fait. Décochez simplement « J’ai un ou plusieurs chiens » dans vos paramètres ci-dessus : vous apparaîtrez comme passionné(e) des animaux et pourrez rencontrer les membres à Rennes librement.',
    },
    {
      question: 'Quelle est la différence entre Mode Basique et Mode Simplifié ?',
      answer:
        'Le Mode Basique donne accès à toutes les fonctionnalités (vue grille, filtres détaillés, parcs en direct, alertes, garde de chien). Le Mode Simplifié épure l’écran avec 3 onglets essentiels (Rencontres, Messages, Paramètres / Profil) et des boutons plus grands pour éviter de s’y perdre.',
    },
    {
      question: 'Comment fonctionne la garde de chien lors d’une soirée ou d’une absence ?',
      answer:
        'En Mode Basique, l’onglet Garde de chien vous permet de publier un besoin ponctuel (soirée, dîner, week-end) ou de proposer votre disponibilité comme garde de confiance à Rennes.',
    },
    {
      question: 'Mes coordonnées personnelles sont-elles visibles des autres membres ?',
      answer:
        'Non. Votre adresse e-mail, votre numéro de téléphone et vos justificatifs restent strictement privés dans votre compte et ne sont jamais affichés sur votre carte de rencontre.',
    },
    {
      question: 'Comment changer le logo, activer le mode sombre ou mettre mon profil en pause ?',
      answer:
        'Vous pouvez changer le thème (clair/sombre), choisir le logo de l’application ou mettre votre profil en pause à tout moment depuis cette page « Paramètres / Profil » ou via le menu 3 lignes en haut à gauche.',
    },
  ];

  useEffect(() => {
    if (!myProfile) return;
    setDisplayName(myProfile.displayName || firebaseUser.displayName || '');
    setAge(myProfile.age || 28);
    setSector(myProfile.sector || RENNES_SECTORS[0]);
    setPhoneNumber(myProfile.phoneNumber || '');
    setBio(myProfile.bio || '');
    setLookingFor(myProfile.lookingFor || 'Rencontres & balades conviviales');
    setPhotoUrl(myProfile.photoUrl || firebaseUser.photoURL || '');
    setHasDog(myProfile.hasDog ?? true);
    setIsPaused(myProfile.isPaused ?? false);
    setDogs(myProfile.dogs || []);
    setCertNote(myProfile.certificationNote || '');
    setCertProofRef(myProfile.certificationProofRef || '');
  }, [myProfile, firebaseUser.displayName, firebaseUser.photoURL]);

  useEffect(() => {
    const q = query(
      collection(db, 'support_requests'),
      where('uid', '==', firebaseUser.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SupportRequest[] = [];
        snap.forEach((d) =>
          list.push(normalizeSupportRequest(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setTickets(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'support_requests')
    );
    return () => unsub();
  }, [firebaseUser.uid]);

  useEffect(() => {
    if (!confirmDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmDelete(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDelete]);

  const LOCAL_AVATAR_PRESETS = [
    {
      label: 'Berger Australien',
      url: '/src/assets/images/dog_avatar_aussie_1795694921350.jpg',
    },
    {
      label: 'Bouledogue Français',
      url: '/src/assets/images/dog_avatar_frenchy_1795694922633.jpg',
    },
    {
      label: 'Golden Retriever',
      url: '/src/assets/images/dog_avatar_golden_1795694922106.jpg',
    },
  ];

  const completionSteps = [
    { label: 'Prénom / Pseudo', done: displayName.trim().length >= 2 },
    { label: 'Âge & Secteur', done: Boolean(age >= 18 && sector) },
    { label: 'Présentation', done: bio.trim().length >= 10 },
    { label: 'Photo', done: photoUrl.trim().length > 0 },
    {
      label: hasDog ? 'Fiche chien' : 'Préférence animale',
      done: !hasDog || dogs.length > 0,
    },
  ];
  const completedCount = completionSteps.filter((s) => s.done).length;
  const completionPct = Math.round((completedCount / completionSteps.length) * 100);
  const missingSteps = completionSteps.filter((s) => !s.done).map((s) => s.label);

  const handleSaveProfile = async (
    e?: React.FormEvent,
    overridePaused?: boolean,
    overrideCertPending?: boolean
  ) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);

    try {
      // Vérification anti-contournement par numéro de téléphone banni (SHA-256)
      if (phoneNumber.trim()) {
        const phoneBan = await checkUserBanned({ phoneNumber: phoneNumber.trim() });
        if (phoneBan.banned) {
          await signOut(auth);
          setErrorMsg(
            phoneBan.reason ||
              'Ce numéro de téléphone est suspendu. Contactez dogdate@netc.fr.'
          );
          setSaving(false);
          return;
        }
      }

      // Inclure automatiquement un chien saisi dans le formulaire même sans clic préalable sur "Ajouter"
      let finalDogs = [...dogs];
      if (newDogName.trim()) {
        const trimmedDogPhoto = newDogPhotoUrl.trim().slice(0, 1000);
        const pendingDog: DogProfile = {
          id: `dog_${Date.now()}`,
          name: newDogName.trim().slice(0, 60),
          breed: newDogBreed.trim().slice(0, 80) || 'Croisé',
          age: Math.max(0, Math.min(25, Number(newDogAge) || 1)),
          size: newDogSize,
          energy: newDogEnergy,
          temperament: newDogTemperament.trim().slice(0, 200),
          vaccinated: newDogVaccinated,
          neutered: newDogNeutered,
          ...(trimmedDogPhoto ? { photoUrl: trimmedDogPhoto } : {}),
        };
        finalDogs = [...finalDogs, pendingDog];
        setDogs(finalDogs);
        setNewDogName('');
        setNewDogBreed('');
        setNewDogTemperament('');
        setNewDogVaccinated(true);
        setNewDogNeutered(false);
        setNewDogPhotoUrl('');
      }

      const nextPaused =
        typeof overridePaused === 'boolean' ? overridePaused : isPaused;
      const now = new Date().toISOString();
      const cleanName = (displayName.trim() || 'Membre DogDate').slice(0, 80);

      const nextPrivateProfile: UserPrivateProfile = {
        uid: firebaseUser.uid,
        email: (firebaseUser.email || '').toLowerCase(),
        phoneNumber: phoneNumber.trim().slice(0, 32),
        displayName: cleanName,
        firstName: (cleanName.split(' ')[0] || 'Membre').slice(0, 60),
        age: Math.max(18, Math.min(99, Number(age) || 28)),
        sector,
        bio: bio.trim().slice(0, 800),
        photoUrl: photoUrl.trim().slice(0, 1000),
        hasDog: (hasDog || finalDogs.length > 0) && finalDogs.length > 0,
        dogs: finalDogs,
        isPaused: nextPaused,
        certifiedMaster: Boolean(myProfile?.certifiedMaster),
        certificationStatus: overrideCertPending
          ? 'pending'
          : myProfile?.certificationStatus || 'none',
        certificationNote: certNote.trim().slice(0, 1000),
        certificationProofRef: certProofRef.trim().slice(0, 500),
        lookingFor: lookingFor.trim().slice(0, 120),
        createdAt: myProfile?.createdAt || now,
        updatedAt: now,
      };

      await setDoc(doc(db, 'users', firebaseUser.uid), nextPrivateProfile, {
        merge: true,
      });

      // Synchronise STRICTEMENT les champs publics dans dating_profiles (aucune donnée privée)
      const publicDatingDoc = buildSanitizedDatingProfile(nextPrivateProfile);
      await setDoc(doc(db, 'dating_profiles', firebaseUser.uid), publicDatingDoc, {
        merge: true,
      });

      setStatusMsg(
        overrideCertPending
          ? 'Demande de certification envoyée au superviseur.'
          : nextPaused
            ? 'Profil mis en pause (masqué de la découverte).'
            : 'Profil maître et chiens enregistrés avec succès.'
      );
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible d’enregistrer votre profil pour le moment.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddDog = () => {
    if (!newDogName.trim()) return;
    const trimmedDogPhoto = newDogPhotoUrl.trim().slice(0, 1000);
    const added: DogProfile = {
      id: `dog_${Date.now()}`,
      name: newDogName.trim().slice(0, 60),
      breed: newDogBreed.trim().slice(0, 80) || 'Croisé',
      age: Math.max(0, Math.min(25, Number(newDogAge) || 1)),
      size: newDogSize,
      energy: newDogEnergy,
      temperament: newDogTemperament.trim().slice(0, 200),
      vaccinated: newDogVaccinated,
      neutered: newDogNeutered,
      ...(trimmedDogPhoto ? { photoUrl: trimmedDogPhoto } : {}),
    };
    setDogs((prev) => [...prev, added]);
    setHasDog(true);
    setNewDogName('');
    setNewDogBreed('');
    setNewDogTemperament('');
    setNewDogVaccinated(true);
    setNewDogNeutered(false);
    setNewDogPhotoUrl('');
  };

  const handleToggleDogFlag = (
    id: string,
    field: 'vaccinated' | 'neutered'
  ) => {
    setDogs((prev) =>
      prev.map((d) => (d.id === id ? { ...d, [field]: !d[field] } : d))
    );
  };

  const handleRemoveDog = (id: string) => {
    setDogs((prev) => prev.filter((d) => d.id !== id));
  };

  const handleDeleteAccount = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'dating_profiles', firebaseUser.uid));
      await deleteDoc(doc(db, 'users', firebaseUser.uid));
      await deleteUser(firebaseUser);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('requires-recent-login')) {
        setErrorMsg(
          'Par sécurité, reconnectez-vous juste avant de supprimer définitivement votre compte.'
        );
      } else {
        setErrorMsg(
          'Impossible de finaliser la suppression. Contactez dogdate@netc.fr si besoin.'
        );
      }
    } finally {
      setSaving(false);
      setConfirmDelete(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await addDoc(collection(db, 'support_requests'), {
        uid: firebaseUser.uid,
        userName: displayName || firebaseUser.email || 'Membre DogDate',
        category: ticketCategory,
        subject: ticketSubject.trim().slice(0, 160),
        message: ticketMessage.trim().slice(0, 2000),
        status: 'open',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setTicketSubject('');
      setTicketMessage('');
      setStatusMsg('Votre ticket d’assistance a bien été transmis.');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'support_requests');
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible de transmettre votre ticket d’assistance.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#00897B] dark:text-[#4DB6AC] mb-1">
            Réglages de l’application & fiche personnelle · Coordonnées privées protégées
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
            Paramètres / Profil
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !isPaused;
            setIsPaused(next);
            void handleSaveProfile(undefined, next);
          }}
          className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            isPaused
              ? 'border-[#00897B] bg-[#00897B]/10 text-[#00695C] dark:text-[#4DB6AC]'
              : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
          }`}
        >
          {isPaused ? (
            <>
              <PlayCircle className="w-4 h-4 shrink-0" />
              <span>Réactiver mon profil (en pause)</span>
            </>
          ) : (
            <>
              <PauseCircle className="w-4 h-4 shrink-0" />
              <span>Mettre mon profil en pause</span>
            </>
          )}
        </button>
      </div>

      {/* Choix du mode Basique vs Simplifié toujours accessible en haut des Paramètres */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-[#FF5A5F] shrink-0" />
              <span>Mode d’affichage de l’application</span>
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Choisissez entre toutes les options de la plateforme ou une interface épurée à 3 onglets pour aller droit au but sans vous perdre.
            </p>
          </div>
          {onOpenOnboarding && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FF5A5F] shrink-0" />
              <span>Relancer le guide de bienvenue</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setUiMode('basic')}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
              !isSimplified
                ? 'border-[#FF5A5F] bg-[#FF5A5F]/5 ring-2 ring-[#FF5A5F]/20'
                : 'border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-base font-bold text-zinc-900 dark:text-zinc-100">
                Mode Basique (Complet)
              </span>
              {!isSimplified && <Check className="w-4 h-4 text-[#FF5A5F] shrink-0" />}
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Toutes les fonctionnalités : cartes & grille, filtres avancés, parcs en direct, balades collectives, garde de chien et tickets support.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setUiMode('simplified')}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
              isSimplified
                ? 'border-[#00897B] bg-[#00897B]/5 ring-2 ring-[#00897B]/20'
                : 'border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-base font-bold text-zinc-900 dark:text-zinc-100">
                Mode Simplifié (Essentiel)
              </span>
              {isSimplified && <Check className="w-4 h-4 text-[#00897B] shrink-0" />}
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Seulement 3 rubriques simples (Rencontres, Messages, Paramètres), textes très lisibles et boutons agrandis avec légendes.
            </p>
          </button>
        </div>
      </section>

      {statusMsg && (
        <div className="p-4 rounded-2xl bg-[#00897B]/10 border border-[#00897B]/30 text-sm text-[#00695C] dark:text-[#4DB6AC] font-medium">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/30 text-sm text-[#C9383D] dark:text-[#FF8A8E] font-medium">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Formulaire Profil Personnel + Point commun animal */}
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100">
                Votre fiche personnelle
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Ce que les autres membres verront en premier pour faire connaissance avec vous.
              </p>
            </div>
            {myProfile?.certifiedMaster && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Profil vérifié
              </span>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-[#FAF9F7] dark:bg-zinc-800/70 border border-zinc-200/80 dark:border-zinc-700/80 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                Complétude du profil
              </span>
              <span className="font-bold text-[#00897B] dark:text-[#4DB6AC] tabular-nums">
                {completionPct} %
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-700 overflow-hidden">
              <div
                className="h-full bg-[#00897B] transition-all duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {missingSteps.length === 0
                ? 'Votre profil est complet et mis en valeur dans Découverte.'
                : `À compléter pour plus de visibilité : ${missingSteps.join(', ')}.`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Prénom / Pseudo public
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Âge
              </label>
              <input
                type="number"
                min={18}
                max={99}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Secteur à Rennes
              </label>
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
              >
                {RENNES_SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Téléphone (privé, jamais affiché)
              </label>
              <input
                type="tel"
                maxLength={32}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Ex. 06 12 34 56 78"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Photo de profil (URL ou portrait rapide)
            </label>
            <div className="flex items-center gap-3">
              {photoUrl.trim() && (
                <img
                  src={photoUrl}
                  alt="Aperçu du profil"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0 bg-zinc-100 dark:bg-zinc-800"
                />
              )}
              <input
                type="text"
                maxLength={1000}
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://… ou sélectionnez un portrait ci-dessous"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Portraits rapides :
              </span>
              {LOCAL_AVATAR_PRESETS.map((preset) => {
                const active = photoUrl === preset.url;
                return (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setPhotoUrl(preset.url)}
                    className={`px-2.5 py-1 rounded-xl border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#FF5A5F] bg-[#FF5A5F]/10 text-[#C9383D] dark:text-[#FF8A8E] font-semibold'
                        : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      className="w-4 h-4 rounded-full object-cover"
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Ce que vous recherchez sur DogDate
            </label>
            <input
              type="text"
              maxLength={120}
              value={lookingFor}
              onChange={(e) => setLookingFor(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {LOOKING_FOR_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setLookingFor(item)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    lookingFor === item
                      ? 'border-[#FF5A5F] bg-[#FF5A5F]/10 text-[#C9383D] dark:text-[#FF8A8E]'
                      : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Légende : indiquez si vous cherchez une relation amoureuse, amicale ou des balades conviviales.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Présentation personnelle
            </label>
            <textarea
              rows={3}
              maxLength={800}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Parlez de vous, de ce que vous aimez à Rennes et de votre lien avec les animaux…"
              className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
            />
          </div>

          {/* Section Point commun animal */}
          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  Votre lien avec les animaux ({dogs.length})
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Point commun affiché sur votre fiche — facultatif si vous n’avez pas d’animal.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasDog}
                  onChange={(e) => setHasDog(e.target.checked)}
                  className="w-4 h-4 accent-[#FF5A5F]"
                />
                J’ai un ou plusieurs chiens
              </label>
            </div>

            {dogs.length > 0 && (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                {dogs.map((dog) => (
                  <div
                    key={dog.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-zinc-900/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {dog.photoUrl && (
                        <img
                          src={dog.photoUrl}
                          alt={dog.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-xl object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {dog.name} · {dog.breed}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {dog.age} ans · {dog.size} · {dog.energy}
                          {dog.temperament ? ` · ${dog.temperament}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleDogFlag(dog.id, 'vaccinated')}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          dog.vaccinated
                            ? 'border-[#00897B] bg-[#00897B]/10 text-[#00695C] dark:text-[#4DB6AC]'
                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {dog.vaccinated ? 'Vacciné' : 'Non vacciné'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleDogFlag(dog.id, 'neutered')}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          dog.neutered
                            ? 'border-[#00897B] bg-[#00897B]/10 text-[#00695C] dark:text-[#4DB6AC]'
                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {dog.neutered ? 'Stérilisé' : 'Non stérilisé'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveDog(dog.id)}
                        className="p-2 text-zinc-400 hover:text-[#FF5A5F] cursor-pointer"
                        aria-label={`Retirer ${dog.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="p-4 rounded-xl bg-[#FAF9F7] dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/80 space-y-3">
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Ajouter un chien
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  maxLength={60}
                  value={newDogName}
                  onChange={(e) => setNewDogName(e.target.value)}
                  placeholder="Prénom (ex. Milo)"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={newDogBreed}
                  onChange={(e) => setNewDogBreed(e.target.value)}
                  placeholder="Race (ex. Berger Australien)"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={newDogAge}
                  onChange={(e) => setNewDogAge(Number(e.target.value))}
                  placeholder="Âge"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs tabular-nums"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  maxLength={200}
                  value={newDogTemperament}
                  onChange={(e) => setNewDogTemperament(e.target.value)}
                  placeholder="Tempérament (ex. Sociable, joueur, calme en laisse)"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                />
                <input
                  type="text"
                  maxLength={1000}
                  value={newDogPhotoUrl}
                  onChange={(e) => setNewDogPhotoUrl(e.target.value)}
                  placeholder="Photo du chien (URL optionnelle)"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={newDogSize}
                  onChange={(e) => setNewDogSize(e.target.value as DogSize)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                >
                  {DOG_SIZES.map((s) => (
                    <option key={s} value={s}>
                      Gabarit : {s}
                    </option>
                  ))}
                </select>
                <select
                  value={newDogEnergy}
                  onChange={(e) => setNewDogEnergy(e.target.value as DogEnergy)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs"
                >
                  {DOG_ENERGIES.map((en) => (
                    <option key={en} value={en}>
                      Énergie : {en}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddDog}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newDogVaccinated}
                    onChange={(e) => setNewDogVaccinated(e.target.checked)}
                    className="w-4 h-4 accent-[#00897B]"
                  />
                  Vaccins à jour
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newDogNeutered}
                    onChange={(e) => setNewDogNeutered(e.target.checked)}
                    className="w-4 h-4 accent-[#00897B]"
                  />
                  Chien stérilisé
                </label>
              </div>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="text-xs font-semibold text-[#C9383D] dark:text-[#FF8A8E] hover:underline cursor-pointer"
            >
              Supprimer mon compte
            </button>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              Enregistrer mon profil
            </button>
          </div>
        </form>

        {/* Colonne Apparence, Identité visuelle, Certification Maître & Tickets Support */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-amber-400 flex items-center justify-center shrink-0">
                {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Apparence · {isDark ? 'Mode sombre' : 'Mode clair'}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {isDark
                    ? 'Confort visuel nocturne activé'
                    : 'Interface lumineuse par défaut'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Mode clair</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Mode sombre</span>
                </>
              )}
            </button>
          </section>

          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <BrandMark size="md" />
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Logo de l’application
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Personnalisez l’icône affichée sur l’accueil et l’écran d’accueil de votre appareil.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openPicker}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 cursor-pointer shrink-0"
            >
              Choisir le logo
            </button>
          </section>

          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-[#00897B]/10 text-[#00897B] dark:text-[#4DB6AC] flex items-center justify-center shrink-0">
                <MessageSquarePlus className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Retour de test DogDate
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Signalez un bug ou partagez vos suggestions via notre formulaire.
                </p>
              </div>
            </div>
            <a
              href="https://forms.gle/mZujSYMF34VerkMz6"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <span>Donner mon avis</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </section>

          {!isSimplified && (
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Vérification & Certification
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Vos justificatifs restent strictement confidentiels dans votre dossier privé
                et ne sont jamais publiés sur votre fiche de rencontre.
              </p>
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Statut actuel :{' '}
                <span className="text-[#00897B] dark:text-[#4DB6AC]">
                  {myProfile?.certifiedMaster
                    ? 'Validé'
                    : myProfile?.certificationStatus === 'pending'
                      ? 'En cours de vérification'
                      : myProfile?.certificationStatus === 'rejected'
                        ? 'Refusé — à compléter'
                        : 'Non demandé'}
                </span>
              </p>

              {myProfile?.certificationRejectionReason && (
                <p className="text-xs text-[#C9383D] dark:text-[#FF8A8E]">
                  Motif : {myProfile.certificationRejectionReason}
                </p>
              )}

              <input
                type="text"
                maxLength={500}
                value={certProofRef}
                onChange={(e) => setCertProofRef(e.target.value)}
                placeholder="Référence I-CAD / numéro de puce ou attestation"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs"
              />
              <textarea
                rows={2}
                maxLength={1000}
                value={certNote}
                onChange={(e) => setCertNote(e.target.value)}
                placeholder="Précisions pour le superviseur…"
                className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveProfile(undefined, undefined, true)}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                Soumettre ma demande de vérification
              </button>
            </section>
          )}

          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                {isSimplified ? 'Besoin d’aide ?' : 'Assistance & Tickets'}
              </h2>
              <a
                href="mailto:dogdate@netc.fr"
                className="text-xs font-medium text-[#00897B] dark:text-[#4DB6AC] inline-flex items-center gap-1 hover:underline"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                dogdate@netc.fr
              </a>
            </div>

            {isSimplified ? (
              <div className="space-y-3 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                <p>
                  En cas de question ou de blocage, vous pouvez nous écrire directement par e-mail à{' '}
                  <a
                    href="mailto:dogdate@netc.fr"
                    className="font-semibold text-[#00897B] dark:text-[#4DB6AC] underline"
                  >
                    dogdate@netc.fr
                  </a>
                  .
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Astuce : passez en « Mode Basique » ci-dessus à tout moment pour envoyer un ticket suivi ou demander la vérification de votre profil.
                </p>
              </div>
            ) : (
              <>
                <form onSubmit={handleCreateTicket} className="space-y-3">
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="Compte & Profil">Compte & Profil</option>
                    <option value="Messagerie & Rencontres">Messagerie & Rencontres</option>
                    <option value="Parcs & Signalements">Parcs & Signalements</option>
                    <option value="Pet-Sitting">Pet-Sitting</option>
                  </select>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Objet de votre demande"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs"
                  />
                  <textarea
                    rows={3}
                    required
                    maxLength={2000}
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    placeholder="Expliquez-nous comment vous aider…"
                    className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-zinc-900 dark:border-zinc-700 bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <LifeBuoy className="w-4 h-4" />
                    Envoyer un ticket
                  </button>
                </form>

                {tickets.length > 0 && (
                  <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
                    {tickets.map((t) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl bg-[#FAF9F7] dark:bg-zinc-800/70 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {t.subject}
                          </span>
                          <span className="text-[#00897B] dark:text-[#4DB6AC] font-medium shrink-0">
                            {t.status === 'open'
                              ? 'Ouvert'
                              : t.status === 'in_progress'
                                ? 'En cours'
                                : 'Résolu'}
                          </span>
                        </div>
                        <p className="text-zinc-600 dark:text-zinc-300">{t.message}</p>
                        {t.adminReply && (
                          <p className="text-zinc-900 dark:text-zinc-100 font-medium pt-1 border-t border-zinc-200/70 dark:border-zinc-700">
                            Réponse équipe : {t.adminReply}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {/* Foire aux questions (FAQ) */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#00897B]/10 text-[#00897B] dark:text-[#4DB6AC] flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Questions fréquentes (FAQ)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tout comprendre sur les rencontres, la garde, les parcs et la confidentialité sur DogDate.
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
            {FAQ_ITEMS.length} réponses rapides
          </span>
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200/80 dark:border-zinc-800 rounded-xl overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div key={item.question} className="bg-white dark:bg-zinc-900">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-[#FAF9F7] dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
                >
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#FF5A5F]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 pt-1 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed bg-[#FAF9F7]/60 dark:bg-zinc-800/40 border-t border-zinc-100 dark:border-zinc-800">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Confirmation suppression compte */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-md w-full p-6 border border-zinc-200 dark:border-zinc-800 shadow-lg space-y-4">
            <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100">
              Supprimer définitivement votre compte ?
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Votre fiche publique et vos données privées seront supprimées de DogDate.
              Cette action est irréversible.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteAccount()}
                className="px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Confirmer la suppression
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
