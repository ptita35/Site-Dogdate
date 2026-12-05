import React, { useEffect, useState } from 'react';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  increment,
  onSnapshot,
  updateDoc,
} from 'firebase/firestore';
import {
  MapPin,
  Users,
  AlertTriangle,
  Megaphone,
  Plus,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import {
  db,
  formatFirestoreErrorMessage,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  formatDateFr,
  normalizeAdminAnnouncement,
  normalizeCollectiveWalk,
  normalizeLostDogAlert,
  normalizeParkCheckin,
  normalizeWazeMapReport,
  toMillis,
  type UnknownRecord,
} from '../../lib/normalizers';
import {
  AdminAnnouncement,
  CollectiveWalk,
  LostDogAlert,
  ParkCheckin,
  RENNES_PARKS,
  RENNES_SECTORS,
  UserPrivateProfile,
  WazeMapReport,
} from '../../types/dogdate';

interface ParksLocalViewProps {
  currentUid: string;
  myProfile: UserPrivateProfile | null;
}

type LocalTab = 'checkins' | 'walks' | 'reports' | 'lost';

export const ParksLocalView: React.FC<ParksLocalViewProps> = ({
  currentUid,
  myProfile,
}) => {
  const [subTab, setSubTab] = useState<LocalTab>('checkins');
  const [proximitySector, setProximitySector] = useState<string>('ALL');
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [checkins, setCheckins] = useState<ParkCheckin[]>([]);
  const [walks, setWalks] = useState<CollectiveWalk[]>([]);
  const [reports, setReports] = useState<WazeMapReport[]>([]);
  const [lostAlerts, setLostAlerts] = useState<LostDogAlert[]>([]);

  // Formulaires
  const [checkinPark, setCheckinPark] = useState<string>(RENNES_PARKS[0].name);
  const [checkinNote, setCheckinNote] = useState('');

  const [walkTitle, setWalkTitle] = useState('');
  const [walkPark, setWalkPark] = useState<string>(RENNES_PARKS[1].name);
  const [walkDate, setWalkDate] = useState('');
  const [walkMax, setWalkMax] = useState(8);
  const [walkDesc, setWalkDesc] = useState('');

  const [repCategory, setRepCategory] = useState('Chenilles processionnaires');
  const [repPlace, setRepPlace] = useState<string>(RENNES_PARKS[0].name);
  const [repSeverity, setRepSeverity] = useState<'info' | 'attention' | 'danger'>('attention');
  const [repDesc, setRepDesc] = useState('');

  const [sosDog, setSosDog] = useState('');
  const [sosBreed, setSosBreed] = useState('');
  const [sosSector, setSosSector] = useState<string>(RENNES_SECTORS[0]);
  const [sosPlace, setSosPlace] = useState('');
  const [sosDesc, setSosDesc] = useState('');
  const [sosContact, setSosContact] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsubAnn = onSnapshot(
      collection(db, 'admin_announcements'),
      (snap) => {
        const list: AdminAnnouncement[] = [];
        snap.forEach((d) => {
          const item = normalizeAdminAnnouncement(d.id, d.data() as UnknownRecord);
          if (item.active !== false) list.push(item);
        });
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setAnnouncements(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'admin_announcements')
    );

    const unsubCheckins = onSnapshot(
      collection(db, 'park_checkins'),
      (snap) => {
        const list: ParkCheckin[] = [];
        snap.forEach((d) => {
          const item = normalizeParkCheckin(d.id, d.data() as UnknownRecord);
          if (item.active !== false) list.push(item);
        });
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setCheckins(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'park_checkins')
    );

    const unsubWalks = onSnapshot(
      collection(db, 'collective_walks'),
      (snap) => {
        const list: CollectiveWalk[] = [];
        snap.forEach((d) =>
          list.push(normalizeCollectiveWalk(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(a.scheduledAt) - toMillis(b.scheduledAt));
        setWalks(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'collective_walks')
    );

    const unsubReports = onSnapshot(
      collection(db, 'waze_map_reports'),
      (snap) => {
        const list: WazeMapReport[] = [];
        snap.forEach((d) => {
          const item = normalizeWazeMapReport(d.id, d.data() as UnknownRecord);
          if (item.status !== 'resolved') list.push(item);
        });
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setReports(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'waze_map_reports')
    );

    const unsubLost = onSnapshot(
      collection(db, 'lost_dog_alerts'),
      (snap) => {
        const list: LostDogAlert[] = [];
        snap.forEach((d) =>
          list.push(normalizeLostDogAlert(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setLostAlerts(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'lost_dog_alerts')
    );

    return () => {
      unsubAnn();
      unsubCheckins();
      unsubWalks();
      unsubReports();
      unsubLost();
    };
  }, []);

  const findSectorForPark = (parkName: string): string => {
    const found = RENNES_PARKS.find((p) => p.name === parkName);
    return found ? found.sector : myProfile?.sector || 'Centre / Thabor';
  };

  const handleCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      await addDoc(collection(db, 'park_checkins'), {
        uid: currentUid,
        displayName: myProfile?.displayName || 'Membre DogDate',
        dogName: myProfile?.dogs?.[0]?.name || 'En balade',
        parkName: checkinPark,
        sector: findSectorForPark(checkinPark),
        note: checkinNote.trim().slice(0, 300),
        active: true,
        createdAt: new Date().toISOString(),
      });
      setCheckinNote('');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'park_checkins');
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible d’enregistrer votre check-in.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckout = async (checkinId: string) => {
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'park_checkins', checkinId));
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `park_checkins/${checkinId}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de terminer votre présence.'));
    }
  };

  const handleCreateWalk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkTitle.trim() || !walkDate) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await addDoc(collection(db, 'collective_walks'), {
        organizerUid: currentUid,
        organizerName: myProfile?.displayName || 'Membre DogDate',
        title: walkTitle.trim().slice(0, 120),
        parkName: walkPark,
        sector: findSectorForPark(walkPark),
        scheduledAt: walkDate,
        description: walkDesc.trim().slice(0, 600),
        maxParticipants: Math.max(2, Math.min(30, Number(walkMax) || 8)),
        participants: [currentUid],
        createdAt: new Date().toISOString(),
      });
      setWalkTitle('');
      setWalkDesc('');
      setWalkDate('');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'collective_walks');
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de publier cette balade.'));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleWalk = async (walk: CollectiveWalk) => {
    const joined = (walk.participants || []).includes(currentUid);
    setErrorMsg(null);
    try {
      await updateDoc(doc(db, 'collective_walks', walk.id), {
        participants: joined ? arrayRemove(currentUid) : arrayUnion(currentUid),
      });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `collective_walks/${walk.id}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de modifier votre inscription.'));
    }
  };

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repDesc.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await addDoc(collection(db, 'waze_map_reports'), {
        authorUid: currentUid,
        authorName: myProfile?.displayName || 'Membre DogDate',
        category: repCategory,
        parkOrStreet: repPlace,
        sector: findSectorForPark(repPlace),
        description: repDesc.trim().slice(0, 500),
        severity: repSeverity,
        confirmations: 1,
        confirmedBy: [currentUid],
        status: 'active',
        createdAt: new Date().toISOString(),
      });
      setRepDesc('');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'waze_map_reports');
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de publier l’alerte terrain.'));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReport = async (rep: WazeMapReport) => {
    if ((rep.confirmedBy || []).includes(currentUid)) return;
    setErrorMsg(null);
    try {
      await updateDoc(doc(db, 'waze_map_reports', rep.id), {
        confirmations: increment(1),
        confirmedBy: arrayUnion(currentUid),
      });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `waze_map_reports/${rep.id}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de confirmer cette alerte.'));
    }
  };

  const handleCreateLostAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sosDog.trim() || !sosPlace.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await addDoc(collection(db, 'lost_dog_alerts'), {
        ownerUid: currentUid,
        ownerName: myProfile?.displayName || 'Membre DogDate',
        dogName: sosDog.trim().slice(0, 60),
        breed: sosBreed.trim().slice(0, 80),
        sector: sosSector,
        lastSeenPlace: sosPlace.trim().slice(0, 160),
        description: sosDesc.trim().slice(0, 600),
        contactNote: sosContact.trim().slice(0, 200),
        status: 'active',
        createdAt: new Date().toISOString(),
      });
      setSosDog('');
      setSosBreed('');
      setSosPlace('');
      setSosDesc('');
      setSosContact('');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'lost_dog_alerts');
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de publier l’alerte SOS.'));
    } finally {
      setBusy(false);
    }
  };

  const handleMarkFound = async (alertId: string) => {
    setErrorMsg(null);
    try {
      await updateDoc(doc(db, 'lost_dog_alerts', alertId), {
        status: 'found',
      });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `lost_dog_alerts/${alertId}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de mettre à jour cette alerte.'));
    }
  };

  const mySector = myProfile?.sector || RENNES_SECTORS[0];
  const matchesProximity = (sectorValue?: string) => {
    if (proximitySector === 'ALL') return true;
    if (proximitySector === 'NEAR_ME') return sectorValue === mySector;
    return sectorValue === proximitySector;
  };

  const visibleCheckins = checkins.filter((c) => matchesProximity(c.sector));
  const visibleWalks = walks.filter((w) => matchesProximity(w.sector));
  const visibleReports = reports.filter((r) => matchesProximity(r.sector));
  const visibleLostAlerts = lostAlerts.filter((a) => matchesProximity(a.sector));

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/30 text-sm text-[#C9383D] dark:text-[#FF8A8E] font-medium">
          {errorMsg}
        </div>
      )}
      {/* Annonces officielles */}
      {announcements.length > 0 && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-2">
          {announcements.slice(0, 2).map((ann) => (
            <div key={ann.id} className="flex items-start gap-3">
              <Megaphone className="w-4 h-4 text-[#00897B] dark:text-[#4DB6AC] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {ann.title}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {ann.message}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Hero visuel des parcs rennais */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-[#00897B] dark:text-[#4DB6AC] mb-1.5">
              Vie locale & rencontres · Rennes Métropole
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100 mb-2">
              Parcs, balades collectives et vigilance terrain
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Signalez votre présence dans les parcs rennais, organisez des sorties en groupe,
              partagez les alertes terrain et mobilisez la communauté en cas de chien perdu.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl w-full sm:w-fit">
              <button
                type="button"
                onClick={() => setSubTab('checkins')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  subTab === 'checkins'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Parcs en direct ({visibleCheckins.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('walks')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  subTab === 'walks'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Balades collectives ({visibleWalks.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('reports')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  subTab === 'reports'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Alertes terrain ({visibleReports.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('lost')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  subTab === 'lost'
                    ? 'bg-white dark:bg-zinc-900 text-[#FF5A5F] shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                SOS Chien perdu ({visibleLostAlerts.filter((a) => a.status === 'active').length})
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <label
                htmlFor="parks-proximity-select"
                className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 shrink-0"
              >
                À proximité :
              </label>
              <select
                id="parks-proximity-select"
                value={proximitySector}
                onChange={(e) => setProximitySector(e.target.value)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-[#FAF9F7] dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-medium"
              >
                <option value="ALL">Autour de moi : Tous les secteurs</option>
                <option value="NEAR_ME">Autour de moi : Mon quartier ({mySector})</option>
                {RENNES_SECTORS.map((s) => (
                  <option key={s} value={s}>
                    Secteur · {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[200px]">
          <img
            src="/src/assets/images/park_thabor_meetup_1795694920534.jpg"
            alt="Chiens jouant dans un parc à Rennes"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Contenu par sous-onglet */}
      {subTab === 'checkins' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCheckin}
            className="lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Signaler ma présence au parc
            </h2>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Parc ou espace vert
              </label>
              <select
                value={checkinPark}
                onChange={(e) => setCheckinPark(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
              >
                {RENNES_PARKS.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} ({p.sector})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Note rapide (optionnel)
              </label>
              <input
                type="text"
                maxLength={300}
                value={checkinNote}
                onChange={(e) => setCheckinNote(e.target.value)}
                placeholder="Ex. Près de l’entrée est pendant 45 min"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <MapPin className="w-4 h-4" />
              Je suis au parc maintenant
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Affluence en direct par parc (cliquez pour sélectionner)
                </p>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {checkins.length} actif{checkins.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {RENNES_PARKS.map((park) => {
                  const count = checkins.filter((c) => c.parkName === park.name).length;
                  const isSelected = checkinPark === park.name;
                  return (
                    <button
                      key={park.name}
                      type="button"
                      onClick={() => setCheckinPark(park.name)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                        isSelected
                          ? 'border-[#00897B] bg-[#00897B]/10 text-[#00695C] dark:text-[#4DB6AC] font-semibold'
                          : 'border-zinc-200 dark:border-zinc-700 bg-[#FAF9F7] dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                      }`}
                    >
                      <span>{park.name}</span>
                      {count > 0 && (
                        <span className="text-[11px] font-bold text-[#00897B] dark:text-[#4DB6AC] tabular-nums">
                          · {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {visibleCheckins.length === 0 ? (
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Aucun check-in actif dans cette zone pour le moment. Soyez le premier à indiquer votre balade à Rennes !
              </div>
            ) : (
              visibleCheckins.map((item) => {
                const isMine = item.uid === currentUid;
                return (
                  <div
                    key={item.id}
                    className={`bg-white dark:bg-zinc-900 border rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isMine
                        ? 'border-[#00897B]/50 bg-[#00897B]/[0.03] dark:bg-[#00897B]/10'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                        <span className="font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                          {item.parkName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.sector}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatDateFr(item.createdAt, 'time', '')}
                        </span>
                        {isMine && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                              Votre présence
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {item.displayName} avec {item.dogName}
                      </p>
                      {item.note && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{item.note}</p>
                      )}
                    </div>
                    {isMine && (
                      <button
                        type="button"
                        onClick={() => void handleCheckout(item.id)}
                        className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer self-start sm:self-center"
                      >
                        Terminer ma présence
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {subTab === 'walks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateWalk}
            className="lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Proposer une balade collective
            </h2>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Titre de la sortie
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={walkTitle}
                onChange={(e) => setWalkTitle(e.target.value)}
                placeholder="Ex. Balade sociabilisation chiots & doux"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Lieu de rendez-vous
              </label>
              <select
                value={walkPark}
                onChange={(e) => setWalkPark(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
              >
                {RENNES_PARKS.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Date et heure
                </label>
                <input
                  type="datetime-local"
                  required
                  value={walkDate}
                  onChange={(e) => setWalkDate(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Places max
                </label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={walkMax}
                  onChange={(e) => setWalkMax(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Consignes (laisse, rythme, niveau)
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={walkDesc}
                onChange={(e) => setWalkDesc(e.target.value)}
                placeholder="Précisez le point exact de rencontre et les chiens bienvenus…"
                className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Publier la balade
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            {visibleWalks.length === 0 ? (
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Aucune balade collective planifiée dans ce secteur pour l’instant. Créez le prochain rendez-vous rennais !
              </div>
            ) : (
              visibleWalks.map((walk) => {
                const participants = walk.participants || [];
                const joined = participants.includes(currentUid);
                const full = participants.length >= (walk.maxParticipants || 10);
                return (
                  <article
                    key={walk.id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                          {walk.parkName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5" />
                          {walk.scheduledAt
                            ? formatDateFr(walk.scheduledAt, 'datetime', walk.scheduledAt)
                            : 'À définir'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Users className="w-3.5 h-3.5" />
                          {participants.length}/{walk.maxParticipants}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                        {walk.title}
                      </h3>
                      <p className="text-sm text-zinc-600 dark:text-zinc-300">{walk.description}</p>
                      <p className="text-xs text-zinc-400 dark:text-zinc-500">
                        Organisée par {walk.organizerName}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!joined && full}
                      onClick={() => void handleToggleWalk(walk)}
                      className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        joined
                          ? 'bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200'
                          : full
                            ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
                            : 'bg-[#00897B] hover:bg-[#007569] text-white'
                      }`}
                    >
                      {joined ? 'Se désinscrire' : full ? 'Complet' : 'Rejoindre'}
                    </button>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {subTab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateReport}
            className="lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Signaler un danger ou info terrain
            </h2>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Type de signalement
              </label>
              <select
                value={repCategory}
                onChange={(e) => setRepCategory(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
              >
                <option value="Chenilles processionnaires">Chenilles processionnaires</option>
                <option value="Verre brisé / déchet dangereux">Verre brisé / déchet dangereux</option>
                <option value="Point d’eau hors service">Point d’eau hors service</option>
                <option value="Clôture endommagée">Clôture endommagée</option>
                <option value="Forte affluence / événement">Forte affluence / événement</option>
                <option value="Chien non maîtrisé signalé">Chien non maîtrisé signalé</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Parc ou rue à Rennes
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={repPlace}
                onChange={(e) => setRepPlace(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Niveau de vigilance
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['info', 'attention', 'danger'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setRepSeverity(lvl)}
                    className={`min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer ${
                      repSeverity === lvl
                        ? lvl === 'danger'
                          ? 'border-[#FF5A5F] bg-[#FF5A5F]/10 text-[#C9383D] dark:text-[#FF8A8E]'
                          : 'border-[#00897B] bg-[#00897B]/10 text-[#00695C] dark:text-[#4DB6AC]'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {lvl === 'info' ? 'Info' : lvl === 'attention' ? 'Attention' : 'Danger'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Précisions
              </label>
              <textarea
                rows={3}
                required
                maxLength={500}
                value={repDesc}
                onChange={(e) => setRepDesc(e.target.value)}
                placeholder="Ex. Sous les pins côté nord, zone à contourner…"
                className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              Publier l’alerte terrain
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {visibleReports.length === 0 ? (
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Aucun incident actif signalé dans cette zone.
              </div>
            ) : (
              visibleReports.map((rep) => {
                const alreadyConfirmed = (rep.confirmedBy || []).includes(currentUid);
                return (
                  <div
                    key={rep.id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span
                          className={`font-semibold ${
                            rep.severity === 'danger'
                              ? 'text-[#C9383D] dark:text-[#FF8A8E]'
                              : 'text-[#00897B] dark:text-[#4DB6AC]'
                          }`}
                        >
                          {rep.severity === 'danger'
                            ? 'Danger'
                            : rep.severity === 'attention'
                              ? 'Vigilance'
                              : 'Information'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{rep.parkOrStreet}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {rep.confirmations || 1} confirmation(s)
                        </span>
                      </div>
                      <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                        {rep.category}
                      </h3>
                      <p className="text-sm text-zinc-600 dark:text-zinc-300">{rep.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyConfirmed}
                      onClick={() => void handleConfirmReport(rep)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                        alreadyConfirmed
                          ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 text-zinc-400 dark:text-zinc-500 cursor-default'
                          : 'border-zinc-200 dark:border-zinc-700 hover:border-[#00897B] text-zinc-800 dark:text-zinc-200'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#00897B] dark:text-[#4DB6AC]" />
                      {alreadyConfirmed ? 'Confirmé' : 'Toujours présent'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {subTab === 'lost' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateLostAlert}
            className="lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold text-[#C9383D] dark:text-[#FF8A8E]">
              Diffuser une alerte SOS Chien perdu
            </h2>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Prénom du chien
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={sosDog}
                onChange={(e) => setSosDog(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Race / signes distinctifs
              </label>
              <input
                type="text"
                maxLength={80}
                value={sosBreed}
                onChange={(e) => setSosBreed(e.target.value)}
                placeholder="Ex. Beagle tricolore, collier rouge"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Secteur Rennes
              </label>
              <select
                value={sosSector}
                onChange={(e) => setSosSector(e.target.value)}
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
                Dernier lieu vu
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={sosPlace}
                onChange={(e) => setSosPlace(e.target.value)}
                placeholder="Ex. Mail François Mitterrand vers 17h30"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Précisions & moyen de contact
              </label>
              <textarea
                rows={2}
                maxLength={600}
                value={sosDesc}
                onChange={(e) => setSosDesc(e.target.value)}
                placeholder="Comportement (craintif ?), consigne en cas de repérage…"
                className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm mb-2"
              />
              <input
                type="text"
                maxLength={200}
                value={sosContact}
                onChange={(e) => setSosContact(e.target.value)}
                placeholder="Contact rapide (messagerie DogDate ou téléphone)"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <AlertTriangle className="w-4 h-4" />
              Publier l’alerte SOS
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {visibleLostAlerts.length === 0 ? (
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Aucune alerte chien perdu en cours dans ce secteur.
              </div>
            ) : (
              visibleLostAlerts.map((alert) => (
                <article
                  key={alert.id}
                  className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span
                        className={`font-semibold ${
                          alert.status === 'active'
                            ? 'text-[#C9383D] dark:text-[#FF8A8E]'
                            : 'text-[#00897B] dark:text-[#4DB6AC]'
                        }`}
                      >
                        {alert.status === 'active'
                          ? 'Recherche active'
                          : alert.status === 'found'
                            ? 'Retrouvé'
                            : 'Clôturée'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{alert.sector}</span>
                      <span aria-hidden="true">·</span>
                      <span>{alert.lastSeenPlace}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                      {alert.dogName} {alert.breed ? `(${alert.breed})` : ''}
                    </h3>
                    {alert.description && (
                      <p className="text-sm text-zinc-600 dark:text-zinc-300">{alert.description}</p>
                    )}
                    {alert.contactNote && (
                      <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                        Contact : {alert.contactNote}
                      </p>
                    )}
                  </div>
                  {alert.ownerUid === currentUid && alert.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => void handleMarkFound(alert.id)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Marquer retrouvé
                    </button>
                  )}
                </article>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
