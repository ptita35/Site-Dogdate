import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  updateDoc,
} from 'firebase/firestore';
import { Briefcase, CalendarClock, Check, X } from 'lucide-react';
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
}

export const PetSittingView: React.FC<PetSittingViewProps> = ({
  currentUid,
  myProfile,
}) => {
  const [offers, setOffers] = useState<PetSittingOffer[]>([]);
  const [appointments, setAppointments] = useState<ProAppointment[]>([]);

  // Création d'offre
  const [serviceType, setServiceType] = useState('Promenade & sortie');
  const [sector, setSector] = useState<string>(myProfile?.sector || RENNES_SECTORS[0]);
  const [priceLabel, setPriceLabel] = useState('15 € / balade');
  const [availability, setAvailability] = useState('Semaine et week-end');
  const [isPro, setIsPro] = useState(false);
  const [description, setDescription] = useState('');

  // Réservation
  const [bookingOffer, setBookingOffer] = useState<PetSittingOffer | null>(null);
  const [bookingDate, setBookingDate] = useState('');
  const [bookingNote, setBookingNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (myProfile?.sector) {
      setSector(myProfile.sector);
    }
  }, [myProfile?.sector]);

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

  const handlePublishOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await addDoc(collection(db, 'pet_sitting_offers'), {
        providerUid: currentUid,
        providerName: myProfile?.displayName || 'Membre DogDate',
        serviceType,
        sector,
        priceLabel: priceLabel.trim().slice(0, 40),
        availability: availability.trim().slice(0, 120),
        isPro,
        description: description.trim().slice(0, 600),
        createdAt: new Date().toISOString(),
      });
      setDescription('');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'pet_sitting_offers');
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de publier cette annonce.'));
    } finally {
      setBusy(false);
    }
  };

  const handleBookOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingOffer || !bookingDate) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await addDoc(collection(db, 'pro_appointments'), {
        offerId: bookingOffer.id,
        offerTitle: `${bookingOffer.serviceType} · ${bookingOffer.sector}`,
        clientUid: currentUid,
        clientName: myProfile?.displayName || 'Membre DogDate',
        providerUid: bookingOffer.providerUid,
        providerName: bookingOffer.providerName,
        requestedDate: bookingDate,
        note: bookingNote.trim().slice(0, 500),
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      setBookingOffer(null);
      setBookingDate('');
      setBookingNote('');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'pro_appointments');
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible d’envoyer la demande de rendez-vous.'));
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
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de mettre à jour ce rendez-vous.'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#00897B] mb-1">
          Entraide locale & professionnels vérifiés à Rennes
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900">
          Pet-Sitting & Rendez-vous
        </h1>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/30 text-sm text-[#C9383D] font-medium">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Publier une offre */}
        <form
          onSubmit={handlePublishOffer}
          className="lg:col-span-4 bg-white border border-zinc-200 rounded-2xl p-5 space-y-4 h-fit"
        >
          <h2 className="font-display text-lg font-bold text-zinc-900">
            Proposer mes services
          </h2>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Prestation
            </label>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm bg-white"
            >
              <option value="Promenade & sortie">Promenade & sortie</option>
              <option value="Garde à domicile">Garde à domicile</option>
              <option value="Visite quotidienne">Visite quotidienne</option>
              <option value="Éducation / bilan comportemental">
                Éducation / bilan comportemental
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Secteur Rennes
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Tarif indicatif
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Disponibilités
              </label>
              <input
                type="text"
                maxLength={120}
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isPro}
              onChange={(e) => setIsPro(e.target.checked)}
              className="w-4 h-4 accent-[#00897B]"
            />
            Professionnel déclaré (ACACED / SIRET)
          </label>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Présentation
            </label>
            <textarea
              rows={3}
              required
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Expérience avec les chiens, environnement (jardin, appartement), préférences…"
              className="w-full p-3 rounded-xl border border-zinc-200 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Briefcase className="w-4 h-4" />
            Publier l’annonce
          </button>
        </form>

        {/* Offres et rendez-vous */}
        <div className="lg:col-span-8 space-y-6">
          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-zinc-900">
              Offres disponibles ({offers.length})
            </h2>
            {offers.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center text-sm text-zinc-500">
                Aucune offre de pet-sitting publiée pour le moment à Rennes.
              </div>
            ) : (
              offers.map((offer) => (
                <article
                  key={offer.id}
                  className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span className="font-semibold text-[#00897B]">
                        {offer.isPro ? 'Professionnel' : 'Entraide locale'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{offer.sector}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-zinc-900 tabular-nums">
                        {offer.priceLabel}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-zinc-900">
                      {offer.serviceType} — {offer.providerName}
                    </h3>
                    <p className="text-sm text-zinc-600">{offer.description}</p>
                    {offer.availability && (
                      <p className="text-xs text-zinc-400">
                        Disponibilités : {offer.availability}
                      </p>
                    )}
                  </div>
                  {offer.providerUid !== currentUid && (
                    <button
                      type="button"
                      onClick={() => setBookingOffer(offer)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Demander un rendez-vous
                    </button>
                  )}
                </article>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-zinc-900">
              Mes rendez-vous ({appointments.length})
            </h2>
            {appointments.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-6 text-center text-sm text-zinc-500">
                Vous n’avez aucune demande de rendez-vous en cours.
              </div>
            ) : (
              appointments.map((appt) => {
                const isProvider = appt.providerUid === currentUid;
                return (
                  <div
                    key={appt.id}
                    className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        <span className="font-semibold text-zinc-900">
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
                          {formatDateFr(appt.requestedDate, 'datetime', 'Date à convenir')}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-900">
                        {appt.offerTitle}
                      </p>
                      <p className="text-xs text-zinc-600">
                        {isProvider
                          ? `Demande de ${appt.clientName}`
                          : `Prestataire : ${appt.providerName}`}
                        {appt.note ? ` — « ${appt.note} »` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isProvider && appt.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleUpdateAppointment(appt.id, 'confirmed')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#00897B] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Confirmer
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUpdateAppointment(appt.id, 'cancelled')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Refuser
                          </button>
                        </>
                      )}
                      {appt.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateAppointment(appt.id, 'completed')}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer"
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
        </div>
      </div>

      {/* Modale réservation */}
      {bookingOffer && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-zinc-200 shadow-lg">
            <h3 className="font-display text-xl font-bold text-zinc-900 mb-1">
              Réserver avec {bookingOffer.providerName}
            </h3>
            <p className="text-xs text-zinc-500 mb-4">
              {bookingOffer.serviceType} · {bookingOffer.priceLabel}
            </p>
            <form onSubmit={handleBookOffer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Date et heure souhaitées
                </label>
                <input
                  type="datetime-local"
                  required
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Message pour le pet-sitter
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={bookingNote}
                  onChange={(e) => setBookingNote(e.target.value)}
                  placeholder="Précisez la race, le tempérament et vos attentes…"
                  className="w-full p-3 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBookingOffer(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Envoyer la demande
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
