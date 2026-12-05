import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Briefcase,
  CalendarClock,
  Check,
  MessageCircle,
  Moon,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  db,
  formatFirestoreErrorMessage,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  formatDateFr,
  normalizePetSittingOffer,
  normalizeProAppointment,
  toMillis,
  type UnknownRecord,
} from '../../lib/normalizers';
import {
  PetSittingOffer,
  ProAppointment,
  RENNES_SECTORS,
  UserPrivateProfile,
} from '../../types/dogdate';

interface PetSittingViewProps {
  currentUid: string;
  myProfile: UserPrivateProfile | null;
  onOpenConversation: (conversationId: string) => void;
}

type PublishMode = 'offer_care' | 'request_care';
type FeedFilter = 'all' | 'sitters' | 'absences';

const SITTER_SERVICE_TYPES = [
  'Garde de soirée & nuit',
  'Garde à domicile',
  'Garde week-end & déplacement',
  'Promenade & sortie',
  'Visite quotidienne',
  'Éducation / bilan comportemental',
] as const;

const ABSENCE_NEED_TYPES = [
  'Besoin de garde · Soirée / sortie',
  'Besoin de garde · Week-end / déplacement',
  'Besoin de garde · Journée / travail',
  'Besoin de garde · Imprévu / urgence',
] as const;

function isAbsenceRequest(serviceType: string): boolean {
  return serviceType.toLowerCase().startsWith('besoin de garde');
}

export const PetSittingView: React.FC<PetSittingViewProps> = ({
  currentUid,
  myProfile,
  onOpenConversation,
}) => {
  const [offers, setOffers] = useState<PetSittingOffer[]>([]);
  const [appointments, setAppointments] = useState<ProAppointment[]>([]);

  // Mode de publication (Proposer une garde vs Chercher une garde lors d'une absence/soirée)
  const [publishMode, setPublishMode] = useState<PublishMode>('request_care');

  // Formulaire partagé
  const [serviceType, setServiceType] = useState<string>(ABSENCE_NEED_TYPES[0]);
  const [sector, setSector] = useState<string>(myProfile?.sector || RENNES_SECTORS[0]);
  const [priceLabel, setPriceLabel] = useState('15 € / soirée');
  const [availability, setAvailability] = useState('Vendredi ou samedi soir · 19h – 01h');
  const [isPro, setIsPro] = useState(false);
  const [description, setDescription] = useState('');

  // Filtres de consultation
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [eveningsOnly, setEveningsOnly] = useState(false);

  // Modale réservation / proposition de garde
  const [bookingOffer, setBookingOffer] = useState<PetSittingOffer | null>(null);
  const [bookingDate, setBookingDate] = useState('');
  const [bookingOccasion, setBookingOccasion] = useState('Soirée / sortie');
  const [bookingDogName, setBookingDogName] = useState(
    myProfile?.dogs?.[0]?.name || ''
  );
  const [bookingNote, setBookingNote] = useState('');

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (myProfile?.sector) {
      setSector(myProfile.sector);
    }
    if (myProfile?.dogs?.[0]?.name && !bookingDogName) {
      setBookingDogName(myProfile.dogs[0].name);
    }
  }, [myProfile?.sector, myProfile?.dogs, bookingDogName]);

  useEffect(() => {
    const unsubOffers = onSnapshot(
      collection(db, 'pet_sitting_offers'),
      (snap) => {
        const list: PetSittingOffer[] = [];
        snap.forEach((d) =>
          list.push(normalizePetSittingOffer(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setOffers(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'pet_sitting_offers')
    );

    const unsubAppts = onSnapshot(
      collection(db, 'pro_appointments'),
      (snap) => {
        const list: ProAppointment[] = [];
        snap.forEach((d) => {
          const item = normalizeProAppointment(d.id, d.data() as UnknownRecord);
          if (item.clientUid === currentUid || item.providerUid === currentUid) {
            list.push(item);
          }
        });
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setAppointments(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'pro_appointments')
    );

    return () => {
      unsubOffers();
      unsubAppts();
    };
  }, [currentUid]);

  const handleSwitchPublishMode = (nextMode: PublishMode) => {
    setPublishMode(nextMode);
    setErrorMsg(null);
    setStatusMsg(null);
    if (nextMode === 'request_care') {
      setServiceType(ABSENCE_NEED_TYPES[0]);
      setPriceLabel('15 € / soirée');
      setAvailability('Samedi soir · 19h30 – 01h00');
      setIsPro(false);
    } else {
      setServiceType(SITTER_SERVICE_TYPES[0]);
      setPriceLabel('15 € / soirée');
      setAvailability('Soirées, week-ends & imprévus');
    }
  };

  const handlePrefillDogDescription = () => {
    const dogs = myProfile?.dogs || [];
    if (dogs.length === 0) {
      setDescription(
        'Je m’absente pour la soirée et cherche une personne de confiance pour veiller sur mon chien, le sortir avant le coucher et lui tenir compagnie.'
      );
      return;
    }
    const summary = dogs
      .map(
        (d) =>
          `${d.name} (${d.breed}, ${d.age} ans, gabarit ${d.size}, énergie ${d.energy}${d.temperament ? ` — ${d.temperament}` : ''})`
      )
      .join(' ; ');
    setDescription(
      `Absence en soirée : je recherche une garde bienveillante pour ${summary}. Habitué aux sorties en laisse et très sociable.`
    );
  };

  const handlePublishOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await addDoc(collection(db, 'pet_sitting_offers'), {
        providerUid: currentUid,
        providerName: myProfile?.displayName || 'Membre DogDate',
        serviceType: serviceType.slice(0, 80),
        sector: sector.slice(0, 80),
        priceLabel: (priceLabel.trim() || 'À convenir').slice(0, 40),
        availability: availability.trim().slice(0, 120),
        isPro: publishMode === 'offer_care' ? isPro : false,
        description: description.trim().slice(0, 600),
        createdAt: new Date().toISOString(),
      });
      setDescription('');
      setStatusMsg(
        publishMode === 'request_care'
          ? 'Votre demande de garde pour votre absence a été publiée.'
          : 'Votre proposition de garde a été publiée.'
      );
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'pet_sitting_offers');
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible de publier cette annonce pour le moment.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOffer = async (offerId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'pet_sitting_offers', offerId));
      setStatusMsg('Annonce retirée.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `pet_sitting_offers/${offerId}`);
      setErrorMsg(
        formatFirestoreErrorMessage(err, 'Impossible de supprimer cette annonce.')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOpenChat = async (targetUid: string, targetName: string) => {
    setErrorMsg(null);
    const sortedIds = [currentUid, targetUid].sort();
    const convId = `${sortedIds[0]}_${sortedIds[1]}`;
    try {
      await setDoc(
        doc(db, 'conversations', convId),
        {
          participants: sortedIds,
          participantNames: {
            [currentUid]: myProfile?.displayName || 'Moi',
            [targetUid]: targetName || 'Membre DogDate',
          },
          updatedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
        },
        { merge: true }
      );
      onOpenConversation(convId);
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible d’ouvrir la messagerie avec ce membre.'
        )
      );
    }
  };

  const handleBookOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingOffer || !bookingDate) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);

    const isRequestListing = isAbsenceRequest(bookingOffer.serviceType);
    const contextPrefix = isRequestListing
      ? 'Proposition de garde'
      : `Motif : ${bookingOccasion}${bookingDogName ? ` · Chien : ${bookingDogName}` : ''}`;
    const fullNote = [contextPrefix, bookingNote.trim()]
      .filter(Boolean)
      .join(' — ')
      .slice(0, 500);

    try {
      await addDoc(collection(db, 'pro_appointments'), {
        offerId: bookingOffer.id,
        offerTitle: `${bookingOffer.serviceType} · ${bookingOffer.sector}`.slice(0, 120),
        clientUid: currentUid,
        clientName: (myProfile?.displayName || 'Membre DogDate').slice(0, 80),
        providerUid: bookingOffer.providerUid,
        providerName: (bookingOffer.providerName || 'Membre DogDate').slice(0, 80),
        requestedDate: bookingDate.slice(0, 60),
        note: fullNote,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      setBookingOffer(null);
      setBookingDate('');
      setBookingNote('');
      setStatusMsg(
        isRequestListing
          ? 'Votre proposition de garde a été envoyée au propriétaire.'
          : 'Votre demande de garde a été envoyée.'
      );
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'pro_appointments');
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible d’envoyer cette demande de garde.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateAppointment = async (
    id: string,
    status: ProAppointment['status']
  ) => {
    setErrorMsg(null);
    try {
      await updateDoc(doc(db, 'pro_appointments', id), { status });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `pro_appointments/${id}`);
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible de mettre à jour ce rendez-vous.'
        )
      );
    }
  };

  const sittersCount = useMemo(
    () => offers.filter((o) => !isAbsenceRequest(o.serviceType)).length,
    [offers]
  );
  const absencesCount = useMemo(
    () => offers.filter((o) => isAbsenceRequest(o.serviceType)).length,
    [offers]
  );

  const mySector = myProfile?.sector || RENNES_SECTORS[0];

  const filteredOffers = useMemo(() => {
    return offers.filter((offer) => {
      const absence = isAbsenceRequest(offer.serviceType);
      if (feedFilter === 'sitters' && absence) return false;
      if (feedFilter === 'absences' && !absence) return false;
      if (sectorFilter === 'NEAR_ME' && offer.sector !== mySector) return false;
      if (
        sectorFilter !== 'ALL' &&
        sectorFilter !== 'NEAR_ME' &&
        offer.sector !== sectorFilter
      ) {
        return false;
      }
      if (eveningsOnly) {
        const hay = `${offer.serviceType} ${offer.availability} ${offer.description}`.toLowerCase();
        if (
          !hay.includes('soir') &&
          !hay.includes('nuit') &&
          !hay.includes('weekend') &&
          !hay.includes('week-end')
        ) {
          return false;
        }
      }
      return true;
    });
  }, [offers, feedFilter, sectorFilter, mySector, eveningsOnly]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#00897B] dark:text-[#4DB6AC] mb-1">
            Garde ponctuelle lors d’absences, soirées, week-ends & entraide à Rennes
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
            Garde de chien & Pet-Sitting
          </h1>
        </div>
      </div>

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
        {/* Colonne gauche : Publier une demande d'absence (soirée...) ou proposer ses services */}
        <form
          onSubmit={handlePublishOffer}
          className="lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 h-fit"
        >
          <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
            <button
              type="button"
              onClick={() => handleSwitchPublishMode('request_care')}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                publishMode === 'request_care'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Je m’absente
            </button>
            <button
              type="button"
              onClick={() => handleSwitchPublishMode('offer_care')}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                publishMode === 'offer_care'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Je propose ma garde
            </button>
          </div>

          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {publishMode === 'request_care'
                ? 'Faire garder mon chien'
                : 'Proposer de garder un chien'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {publishMode === 'request_care'
                ? 'Soirée, restaurant, concert, déplacement ou imprévu : trouvez un membre de confiance.'
                : 'Indiquez vos créneaux (soirées, week-ends, balades) pour dépanner les propriétaires rennais.'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              {publishMode === 'request_care' ? 'Type d’absence' : 'Prestation'}
            </label>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
            >
              {(publishMode === 'request_care'
                ? ABSENCE_NEED_TYPES
                : SITTER_SERVICE_TYPES
              ).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Secteur Rennes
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
              {publishMode === 'request_care'
                ? 'Date & horaires de votre absence'
                : 'Disponibilités'}
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              placeholder={
                publishMode === 'request_care'
                  ? 'Ex. Samedi soir 19h30 – 01h00'
                  : 'Ex. Soirées en semaine et week-ends'
              }
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {(publishMode === 'request_care'
                ? [
                    'Ce soir · 19h – 00h',
                    'Vendredi soir · 19h30 – 01h',
                    'Samedi soir · 20h – 02h',
                    'Week-end complet',
                  ]
                : [
                    'Soirées & nuits',
                    'Week-ends & soirées',
                    'Semaine & imprévus',
                  ]
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAvailability(preset)}
                  className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              {publishMode === 'request_care'
                ? 'Budget ou échange'
                : 'Tarif indicatif'}
            </label>
            <input
              type="text"
              required
              maxLength={40}
              value={priceLabel}
              onChange={(e) => setPriceLabel(e.target.value)}
              placeholder="Ex. 15 € / soirée ou Entraide"
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {['Entraide / échange', '15 € / soirée', '25 € / nuit', '15 € / balade'].map(
                (p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriceLabel(p)}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer"
                  >
                    {p}
                  </button>
                )
              )}
            </div>
          </div>

          {publishMode === 'offer_care' && (
            <label className="flex items-center gap-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isPro}
                onChange={(e) => setIsPro(e.target.checked)}
                className="w-4 h-4 accent-[#00897B]"
              />
              Professionnel déclaré (ACACED / SIRET)
            </label>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {publishMode === 'request_care'
                  ? 'Votre chien & consignes de garde'
                  : 'Présentation'}
              </label>
              {publishMode === 'request_care' && (
                <button
                  type="button"
                  onClick={handlePrefillDogDescription}
                  className="text-[11px] font-semibold text-[#00897B] dark:text-[#4DB6AC] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  Pré-remplir
                </button>
              )}
            </div>
            <textarea
              rows={3}
              required
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                publishMode === 'request_care'
                  ? 'Race, caractère de votre chien, heure de sortie souhaitée, garde chez vous ou chez le pet-sitter…'
                  : 'Expérience avec les chiens, présence à domicile en soirée, logement (jardin, appartement)…'
              }
              className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
              publishMode === 'request_care'
                ? 'bg-[#FF5A5F] hover:bg-[#E8484D]'
                : 'bg-[#00897B] hover:bg-[#007569]'
            }`}
          >
            {publishMode === 'request_care' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Briefcase className="w-4 h-4" />
            )}
            {publishMode === 'request_care'
              ? 'Publier ma demande de garde'
              : 'Publier mon offre de garde'}
          </button>
        </form>

        {/* Colonne droite : Annonces et rendez-vous */}
        <div className="lg:col-span-8 space-y-6">
          <section className="space-y-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl w-full md:w-fit">
                <button
                  type="button"
                  onClick={() => setFeedFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    feedFilter === 'all'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Tout ({offers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFeedFilter('sitters')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    feedFilter === 'sitters'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Gardiens dispos ({sittersCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFeedFilter('absences')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    feedFilter === 'absences'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Absences & Soirées ({absencesCount})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                >
                  <option value="ALL">À proximité : Tous secteurs</option>
                  <option value="NEAR_ME">Autour de moi ({mySector})</option>
                  {RENNES_SECTORS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eveningsOnly}
                    onChange={(e) => setEveningsOnly(e.target.checked)}
                    className="w-4 h-4 accent-[#FF5A5F]"
                  />
                  Soirées & week-ends
                </label>
              </div>
            </div>

            {filteredOffers.length === 0 ? (
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Aucune annonce de garde ne correspond à ces filtres pour le moment.
              </div>
            ) : (
              filteredOffers.map((offer) => {
                const isNeed = isAbsenceRequest(offer.serviceType);
                const isMine = offer.providerUid === currentUid;
                return (
                  <article
                    key={offer.id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span
                          className={`font-semibold ${
                            isNeed
                              ? 'text-[#FF5A5F] dark:text-[#FF8A8E]'
                              : 'text-[#00897B] dark:text-[#4DB6AC]'
                          }`}
                        >
                          {isNeed
                            ? 'Propriétaire absent'
                            : offer.isPro
                              ? 'Professionnel'
                              : 'Entraide locale'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{offer.sector}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {offer.priceLabel}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                        {offer.serviceType} — {offer.providerName}
                      </h3>
                      <p className="text-sm text-zinc-600 dark:text-zinc-300">{offer.description}</p>
                      {offer.availability && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {isNeed ? 'Créneau d’absence : ' : 'Disponibilités : '}
                          <strong className="font-medium text-zinc-700 dark:text-zinc-200">
                            {offer.availability}
                          </strong>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isMine ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void handleOpenChat(
                                offer.providerUid,
                                offer.providerName
                              )
                            }
                            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Discuter
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBookingOffer(offer);
                              setBookingOccasion(
                                isNeed ? 'Garde pendant votre absence' : 'Soirée / sortie'
                              );
                            }}
                            className={`min-h-[42px] px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer whitespace-nowrap ${
                              isNeed
                                ? 'bg-[#00897B] hover:bg-[#007569]'
                                : 'bg-[#FF5A5F] hover:bg-[#E8484D]'
                            }`}
                          >
                            {isNeed ? 'Proposer ma garde' : 'Réserver cette garde'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteOffer(offer.id)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-[#FF5A5F] text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-[#C9383D] dark:hover:text-[#FF8A8E] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Retirer
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Mes gardes & rendez-vous ({appointments.length})
            </h2>
            {appointments.length === 0 ? (
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Vous n’avez aucune demande de garde en cours.
              </div>
            ) : (
              appointments.map((appt) => {
                const isProvider = appt.providerUid === currentUid;
                const partnerUid = isProvider ? appt.clientUid : appt.providerUid;
                const partnerName = isProvider ? appt.clientName : appt.providerName;
                return (
                  <div
                    key={appt.id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {appt.status === 'pending'
                            ? 'En attente'
                            : appt.status === 'confirmed'
                              ? 'Confirmé'
                              : appt.status === 'completed'
                                ? 'Terminé'
                                : 'Annulé'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <CalendarClock className="w-3.5 h-3.5" />
                          {formatDateFr(
                            appt.requestedDate,
                            'datetime',
                            'Date à convenir'
                          )}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {appt.offerTitle}
                      </p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        {isProvider
                          ? `Contact de ${appt.clientName}`
                          : `Annonce de ${appt.providerName}`}
                        {appt.note ? ` — « ${appt.note} »` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleOpenChat(partnerUid, partnerName)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Message
                      </button>

                      {isProvider && appt.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateAppointment(appt.id, 'confirmed')
                            }
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#00897B] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Confirmer
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateAppointment(appt.id, 'cancelled')
                            }
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Refuser
                          </button>
                        </>
                      )}
                      {appt.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateAppointment(appt.id, 'completed')
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 cursor-pointer"
                        >
                          Marquer terminé
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#00897B] dark:text-[#4DB6AC] mb-1">
                Bien-être animal lors de vos absences
              </p>
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Pourquoi confier votre chien pendant vos soirées et déplacements
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <div className="space-y-1.5">
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Ce que cela vous procure
                </h3>
                <p>
                  Tranquillité d’esprit pendant vos sorties, flexibilité en cas
                  d’imprévu et confiance dans une communauté locale rennaise
                  attentive.
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Ce que cela procure à l’animal domestiqué
                </h3>
                <p>
                  Moins de stress et de solitude, respect de ses heures de sortie
                  et de repas, présence rassurante et stimulation douce.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Modale réservation ou proposition de garde */}
      {bookingOffer && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-md w-full p-6 border border-zinc-200 dark:border-zinc-800 shadow-lg">
            <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100 mb-1">
              {isAbsenceRequest(bookingOffer.serviceType)
                ? `Proposer de garder le chien de ${bookingOffer.providerName}`
                : `Réserver une garde avec ${bookingOffer.providerName}`}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
              {bookingOffer.serviceType} · {bookingOffer.sector} ·{' '}
              {bookingOffer.priceLabel}
            </p>
            <form onSubmit={handleBookOffer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Date et heure de début souhaitées
                </label>
                <input
                  type="datetime-local"
                  required
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
                />
              </div>

              {!isAbsenceRequest(bookingOffer.serviceType) && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Occasion de votre absence
                    </label>
                    <select
                      value={bookingOccasion}
                      onChange={(e) => setBookingOccasion(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                    >
                      <option value="Soirée / sortie">Soirée / sortie</option>
                      <option value="Week-end / déplacement">
                        Week-end / déplacement
                      </option>
                      <option value="Journée de travail">
                        Journée de travail
                      </option>
                      <option value="Imprévu / rendez-vous">
                        Imprévu / rendez-vous
                      </option>
                    </select>
                  </div>

                  {(myProfile?.dogs || []).length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Chien à garder
                      </label>
                      <select
                        value={bookingDogName}
                        onChange={(e) => setBookingDogName(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                      >
                        {myProfile!.dogs.map((d) => (
                          <option key={d.id} value={d.name}>
                            {d.name} ({d.breed})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  {isAbsenceRequest(bookingOffer.serviceType)
                    ? 'Votre message pour le propriétaire'
                    : 'Consignes pour le pet-sitter'}
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={bookingNote}
                  onChange={(e) => setBookingNote(e.target.value)}
                  placeholder={
                    isAbsenceRequest(bookingOffer.serviceType)
                      ? 'Présentez votre expérience, votre logement et confirmez votre disponibilité sur ce créneau…'
                      : 'Heure de retour prévue, habitudes du chien, repas ou sortie du soir…'
                  }
                  className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBookingOffer(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isAbsenceRequest(bookingOffer.serviceType)
                    ? 'Envoyer ma proposition'
                    : 'Envoyer la demande'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
