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
} from 'lucide-react';
import { useBrandLogo } from '../../contexts/LogoContext';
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
}

export const ProfileSupportView: React.FC<ProfileSupportViewProps> = ({
  firebaseUser,
  myProfile,
}) => {
  const { openPicker } = useBrandLogo();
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
    myProfile?.lookingFor || 'Balades et rencontres canines'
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

  // Nouveau chien
  const [newDogName, setNewDogName] = useState('');
  const [newDogBreed, setNewDogBreed] = useState('');
  const [newDogAge, setNewDogAge] = useState(2);
  const [newDogSize, setNewDogSize] = useState<DogSize>('Moyen');
  const [newDogEnergy, setNewDogEnergy] = useState<DogEnergy>('Énergique');
  const [newDogTemperament, setNewDogTemperament] = useState('');

  // Support tickets
  const [tickets, setTickets] = useState<SupportRequest[]>([]);
  const [ticketCategory, setTicketCategory] = useState('Compte & Profil');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!myProfile) return;
    setDisplayName(myProfile.displayName || firebaseUser.displayName || '');
    setAge(myProfile.age || 28);
    setSector(myProfile.sector || RENNES_SECTORS[0]);
    setPhoneNumber(myProfile.phoneNumber || '');
    setBio(myProfile.bio || '');
    setLookingFor(myProfile.lookingFor || 'Balades et rencontres canines');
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
              'Ce numéro de téléphone est suspendu. Contact : dogdate@netc.fr.'
          );
          setSaving(false);
          return;
        }
      }

      // Inclure automatiquement un chien saisi dans le formulaire même sans clic préalable sur "Ajouter"
      let finalDogs = [...dogs];
      if (newDogName.trim()) {
        const pendingDog: DogProfile = {
          id: `dog_${Date.now()}`,
          name: newDogName.trim().slice(0, 60),
          breed: newDogBreed.trim().slice(0, 80) || 'Croisé',
          age: Math.max(0, Math.min(25, Number(newDogAge) || 1)),
          size: newDogSize,
          energy: newDogEnergy,
          temperament: newDogTemperament.trim().slice(0, 200),
          vaccinated: true,
          neutered: false,
        };
        finalDogs = [...finalDogs, pendingDog];
        setDogs(finalDogs);
        setNewDogName('');
        setNewDogBreed('');
        setNewDogTemperament('');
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
    const added: DogProfile = {
      id: `dog_${Date.now()}`,
      name: newDogName.trim().slice(0, 60),
      breed: newDogBreed.trim().slice(0, 80) || 'Croisé',
      age: Math.max(0, Math.min(25, Number(newDogAge) || 1)),
      size: newDogSize,
      energy: newDogEnergy,
      temperament: newDogTemperament.trim().slice(0, 200),
      vaccinated: true,
      neutered: false,
    };
    setDogs((prev) => [...prev, added]);
    setHasDog(true);
    setNewDogName('');
    setNewDogBreed('');
    setNewDogTemperament('');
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
        <div>
          <p className="text-xs font-medium text-[#00897B] mb-1">
            Coordonnées strictement privées dans votre compte · Profil public séparé
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900">
            Mon Profil & Assistance
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !isPaused;
            setIsPaused(next);
            void handleSaveProfile(undefined, next);
          }}
          className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            isPaused
              ? 'border-[#00897B] bg-[#00897B]/10 text-[#00695C]'
              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
          }`}
        >
          {isPaused ? (
            <>
              <PlayCircle className="w-4 h-4" />
              Réactiver mon profil (en pause)
            </>
          ) : (
            <>
              <PauseCircle className="w-4 h-4" />
              Mettre mon profil en pause
            </>
          )}
        </button>
      </div>

      {statusMsg && (
        <div className="p-4 rounded-2xl bg-[#00897B]/10 border border-[#00897B]/30 text-sm text-[#00695C] font-medium">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/30 text-sm text-[#C9383D] font-medium">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Formulaire Profil Maître + Chiens */}
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-6 space-y-6"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
            <h2 className="font-display text-xl font-bold text-zinc-900">
              Informations Maître
            </h2>
            {myProfile?.certifiedMaster && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00897B]">
                <ShieldCheck className="w-4 h-4" />
                Maître certifié
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Prénom / Pseudo public
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Âge
              </label>
              <input
                type="number"
                min={18}
                max={99}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Secteur à Rennes
              </label>
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
              >
                {RENNES_SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Téléphone (privé, jamais affiché)
              </label>
              <input
                type="tel"
                maxLength={32}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Ex. 06 12 34 56 78"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Photo de profil (URL)
            </label>
            <input
              type="url"
              maxLength={1000}
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="https://…"
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Ce que vous recherchez
            </label>
            <input
              type="text"
              maxLength={120}
              value={lookingFor}
              onChange={(e) => setLookingFor(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Présentation
            </label>
            <textarea
              rows={3}
              maxLength={800}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Parlez de vos habitudes de balade à Rennes, de votre chien ou de votre passion…"
              className="w-full p-3 rounded-xl border border-zinc-200 text-sm"
            />
          </div>

          {/* Section Chiens */}
          <div className="pt-4 border-t border-zinc-100 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-zinc-900">
                Mes chiens ({dogs.length})
              </h3>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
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
              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl">
                {dogs.map((dog) => (
                  <div
                    key={dog.id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">
                        {dog.name} · {dog.breed}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {dog.age} ans · {dog.size} · {dog.energy}
                        {dog.temperament ? ` · ${dog.temperament}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveDog(dog.id)}
                      className="p-2 text-zinc-400 hover:text-[#FF5A5F] cursor-pointer"
                      aria-label={`Retirer ${dog.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="p-4 rounded-xl bg-[#FAF9F7] border border-zinc-200/80 space-y-3">
              <p className="text-xs font-semibold text-zinc-800">
                Ajouter un chien
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  maxLength={60}
                  value={newDogName}
                  onChange={(e) => setNewDogName(e.target.value)}
                  placeholder="Prénom (ex. Milo)"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 bg-white text-xs"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={newDogBreed}
                  onChange={(e) => setNewDogBreed(e.target.value)}
                  placeholder="Race (ex. Berger Australien)"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 bg-white text-xs"
                />
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={newDogAge}
                  onChange={(e) => setNewDogAge(Number(e.target.value))}
                  placeholder="Âge"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 bg-white text-xs tabular-nums"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={newDogSize}
                  onChange={(e) => setNewDogSize(e.target.value as DogSize)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 bg-white text-xs"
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
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 bg-white text-xs"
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
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="text-xs font-semibold text-[#C9383D] hover:underline cursor-pointer"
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

        {/* Colonne Identité visuelle, Certification Maître & Tickets Support */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-zinc-200 rounded-2xl p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <BrandMark size="md" />
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-zinc-900">
                  Logo de l’application
                </h2>
                <p className="text-xs text-zinc-500 truncate">
                  Identique sur tout votre espace DogDate
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openPicker}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              Choisir le logo
            </button>
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#00897B]/10 text-[#00897B] flex items-center justify-center shrink-0">
                <MessageSquarePlus className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-zinc-900">
                  Retour de test DogDate
                </h2>
                <p className="text-xs text-zinc-500">
                  Signalez un bug ou partagez vos suggestions via notre formulaire.
                </p>
              </div>
            </div>
            <a
              href="https://forms.gle/mZujSYMF34VerkMz6"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Donner mon avis</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-zinc-900">
              Certification Maître DogDate
            </h2>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Vos justificatifs restent strictement confidentiels dans votre dossier privé
              et ne sont jamais publiés sur votre fiche de rencontre.
            </p>
            <p className="text-xs font-semibold text-zinc-800">
              Statut actuel :{' '}
              <span className="text-[#00897B]">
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
              <p className="text-xs text-[#C9383D]">
                Motif : {myProfile.certificationRejectionReason}
              </p>
            )}

            <input
              type="text"
              maxLength={500}
              value={certProofRef}
              onChange={(e) => setCertProofRef(e.target.value)}
              placeholder="Référence I-CAD / numéro de puce ou attestation"
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs"
            />
            <textarea
              rows={2}
              maxLength={1000}
              value={certNote}
              onChange={(e) => setCertNote(e.target.value)}
              placeholder="Précisions pour le superviseur…"
              className="w-full p-3 rounded-xl border border-zinc-200 text-xs"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveProfile(undefined, undefined, true)}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              Soumettre ma demande de certification
            </button>
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-zinc-900">
                Assistance & Tickets
              </h2>
              <a
                href="mailto:dogdate@netc.fr"
                className="text-xs font-medium text-[#00897B] inline-flex items-center gap-1 hover:underline"
              >
                <Mail className="w-3.5 h-3.5" />
                dogdate@netc.fr
              </a>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-3">
              <select
                value={ticketCategory}
                onChange={(e) => setTicketCategory(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs bg-white"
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
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs"
              />
              <textarea
                rows={3}
                required
                maxLength={2000}
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                placeholder="Expliquez-nous comment vous aider…"
                className="w-full p-3 rounded-xl border border-zinc-200 text-xs"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-zinc-900 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <LifeBuoy className="w-4 h-4" />
                Envoyer un ticket
              </button>
            </form>

            {tickets.length > 0 && (
              <div className="pt-3 border-t border-zinc-100 space-y-2.5">
                {tickets.map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-[#FAF9F7] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-900 truncate">
                        {t.subject}
                      </span>
                      <span className="text-[#00897B] font-medium shrink-0">
                        {t.status === 'open'
                          ? 'Ouvert'
                          : t.status === 'in_progress'
                            ? 'En cours'
                            : 'Résolu'}
                      </span>
                    </div>
                    <p className="text-zinc-600">{t.message}</p>
                    {t.adminReply && (
                      <p className="text-zinc-900 font-medium pt-1 border-t border-zinc-200/70">
                        Réponse équipe : {t.adminReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Confirmation suppression compte */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-zinc-200 shadow-lg space-y-4">
            <h3 className="font-display text-xl font-bold text-zinc-900">
              Supprimer définitivement votre compte ?
            </h3>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Votre fiche publique et vos données privées seront supprimées de DogDate.
              Cette action est irréversible.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer"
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
