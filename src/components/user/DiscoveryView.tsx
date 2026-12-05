import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  addDoc,
  where,
} from 'firebase/firestore';
import {
  Heart,
  X,
  Star,
  Info,
  SlidersHorizontal,
  ShieldCheck,
  Flag,
  MessageCircle,
  RotateCcw,
  Layers,
  LayoutGrid,
  MapPin,
  Sparkles,
  HeartHandshake,
} from 'lucide-react';
import { BrandMark } from '../BrandLogo';
import { useUiMode } from '../../contexts/UiModeContext';
import {
  db,
  formatFirestoreErrorMessage,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  normalizeDatingProfile,
  normalizeSwipeRecord,
  type UnknownRecord,
} from '../../lib/normalizers';
import {
  DatingProfile,
  DOG_ENERGIES,
  DOG_SIZES,
  DogEnergy,
  DogSize,
  RENNES_SECTORS,
  UserPrivateProfile,
} from '../../types/dogdate';

const CENTRAL_RENNES_SECTORS = new Set([
  'Centre / Thabor',
  'Saint-Martin / Canal',
  'Gare / Sud-Gare',
  'Mail / Bourg-l’Évêque',
]);

interface DiscoveryViewProps {
  currentUid: string;
  myProfile: UserPrivateProfile | null;
  onOpenConversation: (conversationId: string) => void;
}

const FALLBACK_DOG_PHOTOS = [
  '/src/assets/images/dog_avatar_golden_1795694922106.jpg',
  '/src/assets/images/dog_avatar_aussie_1795694921350.jpg',
  '/src/assets/images/dog_avatar_frenchy_1795694922633.jpg',
];

function getFallbackPhoto(uid: string): string {
  let sum = 0;
  for (let i = 0; i < uid.length; i += 1) {
    sum += uid.charCodeAt(i);
  }
  return FALLBACK_DOG_PHOTOS[sum % FALLBACK_DOG_PHOTOS.length];
}

function computeCompatibility(
  me: UserPrivateProfile | null,
  other: DatingProfile
): number {
  let score = 52;
  if (me?.sector && other.sector && me.sector === other.sector) {
    score += 22;
  }
  if (me?.hasDog && other.hasDog) {
    score += 8;
  }
  const myDog = me?.dogs?.[0];
  const otherDog = other.dogs?.[0];
  if (myDog && otherDog) {
    if (myDog.energy === otherDog.energy) score += 10;
    if (myDog.size === otherDog.size) score += 5;
  }
  if (other.certifiedMaster) {
    score += 2;
  }
  return Math.min(99, Math.max(45, score));
}

export const DiscoveryView: React.FC<DiscoveryViewProps> = ({
  currentUid,
  myProfile,
  onOpenConversation,
}) => {
  const { isSimplified } = useUiMode();
  const [profiles, setProfiles] = useState<DatingProfile[]>([]);
  const [mySwipes, setMySwipes] = useState<
    Record<string, 'like' | 'pass' | 'super_like'>
  >({});
  const [incomingLikes, setIncomingLikes] = useState<
    Record<string, 'like' | 'super_like'>
  >({});
  const [swipeHistory, setSwipeHistory] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filtres, proximité & mode d'affichage
  const [proximityMode, setProximityMode] = useState<string>('ALL');
  const [showFilters, setShowFilters] = useState(false);
  const [sectorFilter, setSectorFilter] = useState<string>('Tous');
  const [sizeFilter, setSizeFilter] = useState<string>('Tous');
  const [energyFilter, setEnergyFilter] = useState<string>('Toutes');
  const [petFilter, setPetFilter] = useState<'all' | 'with_dog' | 'no_dog'>('all');
  const [minAge, setMinAge] = useState<number>(18);
  const [maxAge, setMaxAge] = useState<number>(80);
  const [discoveryScope, setDiscoveryScope] = useState<
    'unseen' | 'all' | 'likes_received'
  >('unseen');
  const [viewMode, setViewMode] = useState<'deck' | 'grid'>('deck');
  const [deckIndex, setDeckIndex] = useState<number>(0);
  const [photoIndex, setPhotoIndex] = useState<number>(0);

  const effectiveViewMode = isSimplified ? 'deck' : viewMode;

  // Modales Match, Info profil complet & Signalement
  const [matchedUser, setMatchedUser] = useState<{
    profile: DatingProfile;
    conversationId: string;
    isSuperLike?: boolean;
  } | null>(null);
  const [infoProfile, setInfoProfile] = useState<DatingProfile | null>(null);
  const [reportingProfile, setReportingProfile] = useState<DatingProfile | null>(null);
  const [reportReason, setReportReason] = useState('Comportement inapproprié');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSent, setReportSent] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    const unsubProfiles = onSnapshot(
      collection(db, 'dating_profiles'),
      (snap) => {
        const list: DatingProfile[] = [];
        snap.forEach((docSnap) => {
          const normalized = normalizeDatingProfile(
            docSnap.id,
            docSnap.data() as UnknownRecord
          );
          if (
            docSnap.id !== currentUid &&
            normalized.uid !== currentUid &&
            !normalized.isPaused
          ) {
            list.push(normalized);
          }
        });
        setProfiles(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        logFirestoreError(err, OperationType.LIST, 'dating_profiles');
        setErrorMsg(
          formatFirestoreErrorMessage(
            err,
            'Impossible de charger les profils de découverte pour le moment.'
          )
        );
      }
    );

    const unsubMySwipes = onSnapshot(
      query(collection(db, 'swipes'), where('fromUid', '==', currentUid)),
      (snap) => {
        const map: Record<string, 'like' | 'pass' | 'super_like'> = {};
        snap.forEach((d) => {
          const data = normalizeSwipeRecord(d.id, d.data() as UnknownRecord);
          if (data.toUid) map[data.toUid] = data.action;
        });
        setMySwipes(map);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'swipes (sortants)');
      }
    );

    const unsubIncoming = onSnapshot(
      query(collection(db, 'swipes'), where('toUid', '==', currentUid)),
      (snap) => {
        const likes: Record<string, 'like' | 'super_like'> = {};
        snap.forEach((d) => {
          const data = normalizeSwipeRecord(d.id, d.data() as UnknownRecord);
          if (
            data.fromUid &&
            (data.action === 'like' || data.action === 'super_like')
          ) {
            likes[data.fromUid] = data.action;
          }
        });
        setIncomingLikes(likes);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'swipes (entrants)');
      }
    );

    return () => {
      unsubProfiles();
      unsubMySwipes();
      unsubIncoming();
    };
  }, [currentUid]);

  const likesReceivedCount = useMemo(
    () => profiles.filter((p) => Boolean(incomingLikes[p.uid])).length,
    [profiles, incomingLikes]
  );

  const mySector = myProfile?.sector || 'Centre / Thabor';

  const filteredProfiles = useMemo(() => {
    return profiles
      .filter((p) => {
        if (discoveryScope === 'unseen' && mySwipes[p.uid]) return false;
        if (discoveryScope === 'likes_received' && !incomingLikes[p.uid]) return false;

        // Menu déroulant "À proximité · Autour de moi"
        if (proximityMode === 'NEAR_ME' && p.sector !== mySector) return false;
        if (proximityMode === 'CENTRAL' && !CENTRAL_RENNES_SECTORS.has(p.sector)) {
          return false;
        }
        if (
          proximityMode !== 'ALL' &&
          proximityMode !== 'NEAR_ME' &&
          proximityMode !== 'CENTRAL' &&
          p.sector !== proximityMode
        ) {
          return false;
        }

        if (!isSimplified) {
          const age = Number(p.age) || 28;
          if (age < minAge || age > maxAge) return false;
          if (sectorFilter !== 'Tous' && p.sector !== sectorFilter) return false;
          if (petFilter === 'with_dog' && (!p.hasDog || (p.dogs || []).length === 0)) {
            return false;
          }
          if (petFilter === 'no_dog' && p.hasDog && (p.dogs || []).length > 0) {
            return false;
          }
          if (sizeFilter !== 'Tous') {
            const hasMatchingSize = (p.dogs || []).some(
              (d) => d.size === (sizeFilter as DogSize)
            );
            if (!hasMatchingSize) return false;
          }
          if (energyFilter !== 'Toutes') {
            const hasMatchingEnergy = (p.dogs || []).some(
              (d) => d.energy === (energyFilter as DogEnergy)
            );
            if (!hasMatchingEnergy) return false;
          }
        }
        return true;
      })
      .sort(
        (a, b) =>
          computeCompatibility(myProfile, b) - computeCompatibility(myProfile, a)
      );
  }, [
    profiles,
    mySwipes,
    incomingLikes,
    discoveryScope,
    proximityMode,
    mySector,
    isSimplified,
    minAge,
    maxAge,
    sectorFilter,
    petFilter,
    sizeFilter,
    energyFilter,
    myProfile,
  ]);

  const advanceDeckAfterDecision = () => {
    setPhotoIndex(0);
    if (discoveryScope === 'unseen') {
      setDeckIndex((i) => Math.min(i, Math.max(0, filteredProfiles.length - 2)));
    } else {
      setDeckIndex((i) =>
        filteredProfiles.length > 1 ? (i + 1) % filteredProfiles.length : 0
      );
    }
  };

  const handleSwipe = async (
    target: DatingProfile,
    action: 'like' | 'pass' | 'super_like',
    advanceDeck = false
  ) => {
    setActionBusy(true);
    setErrorMsg(null);
    const swipeId = `${currentUid}_${target.uid}`;
    try {
      await setDoc(doc(db, 'swipes', swipeId), {
        fromUid: currentUid,
        toUid: target.uid,
        action,
        createdAt: new Date().toISOString(),
      });

      setSwipeHistory((prev) => [
        ...prev.filter((id) => id !== target.uid),
        target.uid,
      ]);

      const isPositive = action === 'like' || action === 'super_like';
      if (isPositive && incomingLikes[target.uid]) {
        const sortedIds = [currentUid, target.uid].sort();
        const convId = `${sortedIds[0]}_${sortedIds[1]}`;
        await setDoc(
          doc(db, 'conversations', convId),
          {
            participants: sortedIds,
            participantNames: {
              [currentUid]: myProfile?.displayName || 'Moi',
              [target.uid]: target.displayName || 'Membre DogDate',
            },
            lastMessage:
              action === 'super_like'
                ? 'Nouveau match Super Like DogDate à Rennes !'
                : 'Nouveau match DogDate à Rennes !',
            updatedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          },
          { merge: true }
        );
        setMatchedUser({
          profile: target,
          conversationId: convId,
          isSuperLike: action === 'super_like',
        });
      }

      if (advanceDeck) {
        advanceDeckAfterDecision();
      }
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, `swipes/${swipeId}`);
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible d’enregistrer votre choix pour le moment.'
        )
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleRewind = async () => {
    setErrorMsg(null);
    setPhotoIndex(0);
    if (swipeHistory.length === 0) {
      setDeckIndex((i) =>
        filteredProfiles.length > 1
          ? i <= 0
            ? filteredProfiles.length - 1
            : i - 1
          : 0
      );
      return;
    }

    const lastTargetUid = swipeHistory[swipeHistory.length - 1];
    const swipeId = `${currentUid}_${lastTargetUid}`;
    setActionBusy(true);
    try {
      await deleteDoc(doc(db, 'swipes', swipeId));
      setSwipeHistory((prev) => prev.slice(0, -1));
      setDeckIndex(0);
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `swipes/${swipeId}`);
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible de revenir au profil précédent.'
        )
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleDirectChat = async (target: DatingProfile) => {
    setErrorMsg(null);
    const sortedIds = [currentUid, target.uid].sort();
    const convId = `${sortedIds[0]}_${sortedIds[1]}`;
    try {
      await setDoc(
        doc(db, 'conversations', convId),
        {
          participants: sortedIds,
          participantNames: {
            [currentUid]: myProfile?.displayName || 'Moi',
            [target.uid]: target.displayName || 'Membre DogDate',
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
          'Impossible d’ouvrir cette conversation pour le moment.'
        )
      );
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingProfile) return;
    setActionBusy(true);
    setErrorMsg(null);
    try {
      await addDoc(collection(db, 'moderation_reports'), {
        reporterUid: currentUid,
        reporterName: myProfile?.displayName || 'Membre DogDate',
        reportedUid: reportingProfile.uid,
        reportedName: reportingProfile.displayName || 'Profil signalé',
        reason: reportReason,
        details: reportDetails.trim().slice(0, 1000),
        contextType: 'dating_profile',
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      setReportSent(true);
      setTimeout(() => {
        setReportingProfile(null);
        setReportDetails('');
        setReportSent(false);
      }, 1500);
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'moderation_reports');
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible d’envoyer ce signalement pour le moment.'
        )
      );
    } finally {
      setActionBusy(false);
    }
  };

  const resetFilters = () => {
    setProximityMode('ALL');
    setSectorFilter('Tous');
    setSizeFilter('Tous');
    setEnergyFilter('Toutes');
    setPetFilter('all');
    setMinAge(18);
    setMaxAge(80);
    setDiscoveryScope('unseen');
  };

  const activeDeckProfile =
    effectiveViewMode === 'deck' && filteredProfiles.length > 0
      ? filteredProfiles[deckIndex >= filteredProfiles.length ? 0 : deckIndex]
      : null;

  const keyHandlerRef = useRef({
    activeDeckProfile,
    viewMode: effectiveViewMode,
    actionBusy,
    infoProfile,
    reportingProfile,
    matchedUser,
    handleSwipe,
  });
  keyHandlerRef.current = {
    activeDeckProfile,
    viewMode: effectiveViewMode,
    actionBusy,
    infoProfile,
    reportingProfile,
    matchedUser,
    handleSwipe,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      const state = keyHandlerRef.current;

      if (e.key === 'Escape') {
        if (state.reportingProfile) {
          setReportingProfile(null);
          return;
        }
        if (state.infoProfile) {
          setInfoProfile(null);
          return;
        }
        if (state.matchedUser) {
          setMatchedUser(null);
        }
        return;
      }

      if (
        state.viewMode !== 'deck' ||
        !state.activeDeckProfile ||
        state.actionBusy ||
        state.infoProfile ||
        state.reportingProfile ||
        state.matchedUser
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        void state.handleSwipe(state.activeDeckProfile, 'pass', true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        void state.handleSwipe(state.activeDeckProfile, 'like', true);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        void state.handleSwipe(state.activeDeckProfile, 'super_like', true);
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        setInfoProfile(state.activeDeckProfile);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="space-y-6">
      {/* En-tête de section & barre d'outils */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#00897B] dark:text-[#4DB6AC] mb-1">
              Rennes Métropole · Rencontres entre personnes ayant l’amour des animaux en commun
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
              {isSimplified ? 'Rencontres autour de vous' : 'Rencontres & Découverte'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isSimplified && (
              <div className="flex flex-wrap items-center p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => setViewMode('deck')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    effectiveViewMode === 'deck'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  Cartes
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    effectiveViewMode === 'grid'
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  Grille
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => {
                  setDiscoveryScope('unseen');
                  setDeckIndex(0);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  discoveryScope === 'unseen'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                À découvrir
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscoveryScope('likes_received');
                  setDeckIndex(0);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer tabular-nums ${
                  discoveryScope === 'likes_received'
                    ? 'bg-white dark:bg-zinc-900 text-[#FF5A5F] shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Vous ont liké ({likesReceivedCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscoveryScope('all');
                  setDeckIndex(0);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  discoveryScope === 'all'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Tous
              </button>
            </div>

            {!isSimplified && (
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  showFilters
                    ? 'border-[#FF5A5F] bg-[#FF5A5F]/10 text-[#FF5A5F]'
                    : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span>Filtres détaillés</span>
              </button>
            )}
          </div>
        </div>

        {/* Barre À proximité avec menu déroulant "Autour de moi" + légende claire */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin className="w-4 h-4 text-[#FF5A5F] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                À proximité · Autour de moi
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Légende : ciblez les personnes proches de votre quartier à Rennes ou explorez toute la métropole.
              </p>
            </div>
          </div>

          <div className="sm:w-72 w-full shrink-0">
            <label htmlFor="proximity-select" className="sr-only">
              Zone de proximité autour de moi
            </label>
            <select
              id="proximity-select"
              value={proximityMode}
              onChange={(e) => {
                setProximityMode(e.target.value);
                setDeckIndex(0);
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-[#FAF9F7] dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm font-medium focus:outline-none focus:border-[#FF5A5F]"
            >
              <option value="ALL">Autour de moi : Toute la métropole</option>
              <option value="NEAR_ME">Autour de moi : Mon quartier ({mySector})</option>
              <option value="CENTRAL">Autour de moi : Rennes centre & proche</option>
              {RENNES_SECTORS.map((s) => (
                <option key={s} value={s}>
                  Secteur · {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Bannière nouveau match */}
      {matchedUser && (
        <div className="bg-white dark:bg-zinc-900 border border-[#00897B]/40 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#00897B] dark:text-[#4DB6AC] mb-1">
              {matchedUser.isSuperLike
                ? 'Super Match DogDate !'
                : 'Nouveau match réciproque'}
            </p>
            <p className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Vous et {matchedUser.profile.displayName} souhaitez vous rencontrer à
              Rennes !
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenConversation(matchedUser.conversationId)}
              className="px-4 py-2.5 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              Ouvrir la discussion
            </button>
            <button
              type="button"
              onClick={() => setMatchedUser(null)}
              className="px-3 py-2 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* Panneau de filtres (uniquement en Mode Basique) */}
      {showFilters && !isSimplified && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Secteur Rennes
              </label>
              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF5A5F]"
              >
                <option value="Tous">Tous les secteurs</option>
                {RENNES_SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Gabarit du compagnon
              </label>
              <select
                value={sizeFilter}
                onChange={(e) => setSizeFilter(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF5A5F]"
              >
                <option value="Tous">Tous gabarits</option>
                {DOG_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Rythme / énergie
              </label>
              <select
                value={energyFilter}
                onChange={(e) => setEnergyFilter(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF5A5F]"
              >
                <option value="Toutes">Toutes énergies</option>
                {DOG_ENERGIES.map((en) => (
                  <option key={en} value={en}>
                    {en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Point commun animal
              </label>
              <select
                value={petFilter}
                onChange={(e) =>
                  setPetFilter(e.target.value as 'all' | 'with_dog' | 'no_dog')
                }
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#FF5A5F]"
              >
                <option value="all">Avec ou sans animal</option>
                <option value="with_dog">Avec chien uniquement</option>
                <option value="no_dog">Sans animal</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Âge de la personne ({minAge}–{maxAge} ans)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={18}
                  max={99}
                  value={minAge}
                  onChange={(e) =>
                    setMinAge(Math.max(18, Number(e.target.value) || 18))
                  }
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm tabular-nums"
                />
                <span className="text-zinc-400">–</span>
                <input
                  type="number"
                  min={18}
                  max={99}
                  value={maxAge}
                  onChange={(e) =>
                    setMaxAge(Math.min(99, Number(e.target.value) || 80))
                  }
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser les filtres
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/30 text-sm text-zinc-900 dark:text-zinc-100">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="w-full max-w-[440px] mx-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden animate-pulse">
          <div className="aspect-[4/4] sm:aspect-[5/4] bg-zinc-100 dark:bg-zinc-800" />
          <div className="p-5 space-y-3">
            <div className="h-4 w-2/3 rounded bg-zinc-100 dark:bg-zinc-800" />
            <div className="h-3 w-full rounded bg-zinc-100 dark:bg-zinc-800" />
          </div>
        </div>
      ) : filteredProfiles.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-8 sm:p-10 text-center max-w-xl mx-auto">
          <div className="flex justify-center mb-4">
            <BrandMark size="lg" />
          </div>
          <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100 mb-2">
            {discoveryScope === 'likes_received'
              ? 'Aucun like reçu ne correspond à ces filtres pour l’instant'
              : 'Aucun profil ne correspond à vos critères actuels'}
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6">
            Élargissez votre zone dans « À proximité · Autour de moi » ou réaffichez tous les profils.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
            <button
              type="button"
              onClick={() => setDiscoveryScope('all')}
              className="min-h-[42px] px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              Voir tous les profils
            </button>
          </div>
        </div>
      ) : effectiveViewMode === 'deck' ? (
        (() => {
          const safeIndex = deckIndex >= filteredProfiles.length ? 0 : deckIndex;
          const activeProfile = filteredProfiles[safeIndex];
          const compatibility = computeCompatibility(myProfile, activeProfile);
          const mainDog = activeProfile.dogs?.[0];
          const myDecision = mySwipes[activeProfile.uid];
          const receivedLike = incomingLikes[activeProfile.uid];

          const allPhotos = Array.from(
            new Set(
              [
                activeProfile.photoUrl,
                ...(activeProfile.photos || []),
                ...(activeProfile.dogs || []).map((d) => d.photoUrl),
              ].filter((url): url is string => Boolean(url && url.trim()))
            )
          );
          if (allPhotos.length === 0) {
            allPhotos.push(getFallbackPhoto(activeProfile.uid));
          }
          const safePhotoIdx = photoIndex >= allPhotos.length ? 0 : photoIndex;
          const photoSrc = allPhotos[safePhotoIdx];

          return (
            <div className="w-full max-w-[440px] mx-auto space-y-4">
              {/* Carte flashcard mieux proportionnée & adaptée aux grandes polices système */}
              <article className="bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-[28px] overflow-hidden shadow-md">
                <div className="relative aspect-[4/4] sm:aspect-[5/4] bg-zinc-900 overflow-hidden select-none">
                  <img
                    src={photoSrc}
                    alt={activeProfile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />

                  {/* Zones de tap gauche/droite pour défiler les photos si plusieurs */}
                  {allPhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Photo précédente"
                        onClick={() =>
                          setPhotoIndex((p) =>
                            p <= 0 ? allPhotos.length - 1 : p - 1
                          )
                        }
                        className="absolute inset-y-12 left-0 w-1/3 z-10 cursor-pointer"
                      />
                      <button
                        type="button"
                        aria-label="Photo suivante"
                        onClick={() =>
                          setPhotoIndex((p) => (p + 1) % allPhotos.length)
                        }
                        className="absolute inset-y-12 right-0 w-1/3 z-10 cursor-pointer"
                      />
                      <div className="absolute top-2.5 left-4 right-4 z-20 flex items-center gap-1.5">
                        {allPhotos.map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-1 flex-1 rounded-full transition-colors ${
                              idx === safePhotoIdx ? 'bg-white' : 'bg-white/40'
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {/* Barre supérieure discrète sur photo */}
                  <div className="absolute top-0 left-0 right-0 pt-5 px-4 pb-4 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-black/60 to-transparent">
                    <div className="text-xs font-semibold text-white/95 tabular-nums">
                      <span>{compatibility} % affinité</span>
                      {receivedLike === 'super_like' && (
                        <span> · Vous a Super Liké</span>
                      )}
                      {receivedLike === 'like' && (
                        <span> · Vous a liké</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setInfoProfile(activeProfile)}
                      title="Ouvrir la fiche détaillée"
                      aria-label={`Voir les informations complètes de ${activeProfile.displayName}`}
                      className="min-w-[40px] min-h-[40px] px-2.5 rounded-full bg-black/50 backdrop-blur-md hover:bg-black/70 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline">Fiche</span>
                    </button>
                  </div>

                  {/* Identité de la personne uniquement sur la photo pour préserver le cadrage */}
                  <div className="absolute bottom-0 left-0 right-0 z-20 p-4 sm:p-5 pt-14 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="font-display text-2xl sm:text-3xl font-bold break-words">
                        {activeProfile.displayName}
                        {activeProfile.age ? `, ${activeProfile.age} ans` : ''}
                      </h2>
                      {activeProfile.certifiedMaster && (
                        <span
                          title="Profil vérifié"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#4DB6AC] shrink-0"
                        >
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          Vérifié
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-white/90 mt-1 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{activeProfile.sector || 'Rennes Métropole'}</span>
                    </p>
                  </div>
                </div>

                {/* Corps de la flashcard sous la photo : lisible et extensible pour grandes polices */}
                <div className="p-4 sm:p-5 space-y-3 bg-white dark:bg-zinc-900 border-b border-zinc-100 dark:border-zinc-800">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-[#FF5A5F]">
                      Ce qu’elle / il recherche
                    </p>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {activeProfile.lookingFor || 'Rencontres & balades conviviales'}
                    </p>
                  </div>

                  <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {activeProfile.bio ||
                      'Enthousiaste à l’idée de faire de belles rencontres à Rennes autour d’une passion commune pour les animaux.'}
                  </p>

                  <div className="p-3 rounded-2xl bg-[#FAF9F7] dark:bg-zinc-800/70 border border-zinc-200/70 dark:border-zinc-700/70 flex items-start gap-2.5">
                    <HeartHandshake className="w-4 h-4 text-[#00897B] dark:text-[#4DB6AC] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                        Point commun animal
                      </p>
                      <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-snug">
                        {mainDog
                          ? `Partage son quotidien avec ${mainDog.name} (${mainDog.breed || 'Chien'}, ${mainDog.size}, ${mainDog.energy})`
                          : 'Aime les animaux · sans chien actuellement'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Barre d'actions tactiles avec légendes claires sous chaque bouton */}
                <div className="px-3 sm:px-5 py-4 bg-white dark:bg-zinc-900 flex flex-wrap items-start justify-around sm:justify-center gap-2 sm:gap-4">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleRewind()}
                    title="Revenir en arrière"
                    aria-label="Revenir au profil précédent"
                    className="flex flex-col items-center gap-1 group cursor-pointer disabled:opacity-40"
                  >
                    <span
                      className={`${
                        isSimplified ? 'w-12 h-12' : 'w-11 h-11'
                      } rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 group-hover:bg-zinc-50 dark:group-hover:bg-zinc-700 text-amber-500 flex items-center justify-center transition-transform active:scale-95`}
                    >
                      <RotateCcw className="w-4 h-4" />
                    </span>
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Retour
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSwipe(activeProfile, 'pass', true)}
                    title="Passer ce profil"
                    aria-label="Passer ce profil"
                    className="flex flex-col items-center gap-1 group cursor-pointer disabled:opacity-40"
                  >
                    <span
                      className={`${
                        isSimplified ? 'w-15 h-15' : 'w-14 h-14'
                      } rounded-full border flex items-center justify-center transition-transform active:scale-95 shadow-sm ${
                        myDecision === 'pass'
                          ? 'border-zinc-400 bg-zinc-100 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100'
                          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 group-hover:bg-zinc-50 dark:group-hover:bg-zinc-700 text-[#FF5A5F]'
                      }`}
                    >
                      <X className="w-7 h-7" />
                    </span>
                    <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                      Passer
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSwipe(activeProfile, 'super_like', true)}
                    title="Envoyer un coup de cœur Super Like"
                    aria-label="Envoyer un Super Like"
                    className="flex flex-col items-center gap-1 group cursor-pointer disabled:opacity-40"
                  >
                    <span
                      className={`${
                        isSimplified ? 'w-13 h-13' : 'w-12 h-12'
                      } rounded-full border flex items-center justify-center transition-transform active:scale-95 shadow-sm ${
                        myDecision === 'super_like'
                          ? 'bg-[#00897B] border-[#00897B] text-white'
                          : 'border-[#00897B]/30 bg-[#00897B]/10 group-hover:bg-[#00897B]/20 text-[#00897B] dark:text-[#4DB6AC]'
                      }`}
                    >
                      <Star className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                      Super
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSwipe(activeProfile, 'like', true)}
                    title="J'aime ce profil"
                    aria-label="Aimer ce profil"
                    className="flex flex-col items-center gap-1 group cursor-pointer disabled:opacity-40"
                  >
                    <span
                      className={`${
                        isSimplified ? 'w-16 h-16' : 'w-15 h-15'
                      } rounded-full flex items-center justify-center transition-transform active:scale-95 shadow-md ${
                        myDecision === 'like'
                          ? 'bg-[#00897B] text-white'
                          : 'bg-[#FF5A5F] group-hover:bg-[#E8484D] text-white'
                      }`}
                    >
                      <Heart className="w-7 h-7" />
                    </span>
                    <span className="text-[11px] font-semibold text-[#FF5A5F]">
                      J’aime
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDirectChat(activeProfile)}
                    title="Écrire un message directement"
                    aria-label={`Écrire à ${activeProfile.displayName}`}
                    className="flex flex-col items-center gap-1 group cursor-pointer"
                  >
                    <span
                      className={`${
                        isSimplified ? 'w-12 h-12' : 'w-11 h-11'
                      } rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 group-hover:bg-zinc-50 dark:group-hover:bg-zinc-700 text-[#00897B] dark:text-[#4DB6AC] flex items-center justify-center transition-transform active:scale-95`}
                    >
                      <MessageCircle className="w-4 h-4" />
                    </span>
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Écrire
                    </span>
                  </button>
                </div>
              </article>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400 px-2">
                <span className="tabular-nums">
                  Profil {safeIndex + 1} sur {filteredProfiles.length}
                </span>
                <button
                  type="button"
                  onClick={() => setInfoProfile(activeProfile)}
                  className="font-semibold text-[#00897B] dark:text-[#4DB6AC] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Voir toute la fiche & signaler</span>
                </button>
              </div>
              {!isSimplified && (
                <p className="hidden sm:block text-center text-[11px] text-zinc-400 dark:text-zinc-500">
                  Légende raccourcis : ← Passer · ↑ Super Like · → J’aime · I Fiche complète
                </p>
              )}
            </div>
          );
        })()
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProfiles.map((profile) => {
            const compatibility = computeCompatibility(myProfile, profile);
            const mainDog = profile.dogs?.[0];
            const myDecision = mySwipes[profile.uid];
            const receivedLike = incomingLikes[profile.uid];
            const photoSrc =
              profile.photoUrl ||
              mainDog?.photoUrl ||
              getFallbackPhoto(profile.uid);

            return (
              <article
                key={profile.uid}
                className="bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-3xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[4/3] bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <img
                      src={photoSrc}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-white bg-black/45 backdrop-blur-sm px-2.5 py-1 rounded-lg tabular-nums">
                        Compatibilité {compatibility} %
                        {receivedLike === 'super_like'
                          ? ' · Super Liké'
                          : receivedLike === 'like'
                            ? ' · Vous a liké'
                            : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => setInfoProfile(profile)}
                        title="Infos complètes"
                        aria-label={`Infos de ${profile.displayName}`}
                        className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-sm hover:bg-black/65 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Info className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex flex-col justify-end p-4 pt-10 text-white">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="font-display text-xl font-bold truncate">
                          {profile.displayName}
                          {profile.age ? `, ${profile.age} ans` : ''}
                        </h2>
                        {profile.certifiedMaster && (
                          <span className="inline-flex items-center gap-1 text-xs text-[#4DB6AC] font-semibold shrink-0">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Certifié
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/85 truncate mt-0.5">
                        {profile.sector || 'Rennes Métropole'}
                      </p>
                    </div>
                  </div>

                  <div className="p-5 space-y-2.5">
                    <p className="text-xs font-semibold text-[#FF5A5F]">
                      {profile.lookingFor || 'Rencontres & balades conviviales'}
                    </p>

                    <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed line-clamp-3">
                      {profile.bio ||
                        'Enthousiaste à l’idée de faire de belles rencontres à Rennes autour d’une passion commune pour les animaux.'}
                    </p>

                    {mainDog ? (
                      <div className="text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                        <span className="font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                          Point commun :
                        </span>
                        <span>
                          {mainDog.name} ({mainDog.breed || 'Chien'}) · {mainDog.size} · {mainDog.energy}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-[#00897B] dark:text-[#4DB6AC] pt-1 border-t border-zinc-100 dark:border-zinc-800">
                        Passionné(e) des animaux sans chien
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-5 pt-1 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSwipe(profile, 'pass')}
                    title="Passer"
                    aria-label={`Passer ${profile.displayName}`}
                    className={`min-h-[42px] min-w-[42px] px-2.5 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                      myDecision === 'pass'
                        ? 'border-zinc-400 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSwipe(profile, 'super_like')}
                    title="Super Like"
                    aria-label={`Super Liker ${profile.displayName}`}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      myDecision === 'super_like'
                        ? 'bg-[#00897B] border-[#00897B] text-white'
                        : 'border-[#00897B]/30 bg-[#00897B]/10 hover:bg-[#00897B]/20 text-[#00897B] dark:text-[#4DB6AC]'
                    }`}
                  >
                    <Star className="w-4 h-4 shrink-0" />
                    Super
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSwipe(profile, 'like')}
                    className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      myDecision === 'like'
                        ? 'bg-[#00897B] text-white'
                        : 'bg-[#FF5A5F] hover:bg-[#E8484D] text-white'
                    }`}
                  >
                    <Heart className="w-4 h-4 shrink-0" />
                    {myDecision === 'like' ? 'Liké' : 'J’aime'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDirectChat(profile)}
                    title="Envoyer un message"
                    aria-label={`Écrire à ${profile.displayName}`}
                    className="min-h-[42px] min-w-[42px] px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modale Fiche Info complète (bouton Info) */}
      {infoProfile && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-zinc-200 dark:border-zinc-800 shadow-xl">
            <div className="relative aspect-[16/10] bg-zinc-100 dark:bg-zinc-800">
              <img
                src={
                  infoProfile.photoUrl ||
                  infoProfile.dogs?.[0]?.photoUrl ||
                  getFallbackPhoto(infoProfile.uid)
                }
                alt={infoProfile.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setInfoProfile(null)}
                aria-label="Fermer la fiche"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                    {infoProfile.displayName}
                    {infoProfile.age ? `, ${infoProfile.age} ans` : ''}
                  </h3>
                  <span className="text-xs font-semibold text-[#00897B] dark:text-[#4DB6AC] tabular-nums">
                    Compatibilité {computeCompatibility(myProfile, infoProfile)} %
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  {infoProfile.sector || 'Rennes Métropole'} ·{' '}
                  {infoProfile.lookingFor || 'Balades & rencontres'}
                  {infoProfile.certifiedMaster ? ' · Maître certifié' : ''}
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  À propos
                </h4>
                <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {infoProfile.bio ||
                    'Aucune présentation renseignée pour le moment.'}
                </p>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Compagnon(s) à quatre pattes ({(infoProfile.dogs || []).length})
                </h4>
                {(infoProfile.dogs || []).length === 0 ? (
                  <p className="text-xs text-[#00897B] dark:text-[#4DB6AC] font-medium">
                    Passionné des chiens sans animal actuellement.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {infoProfile.dogs.map((dog) => (
                      <div
                        key={dog.id}
                        className="p-3.5 rounded-2xl bg-[#FAF9F7] dark:bg-zinc-800/70 border border-zinc-200/80 dark:border-zinc-700 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                            {dog.name} ({dog.breed || 'Chien'})
                          </span>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {dog.age} ans
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300">
                          Gabarit : {dog.size} · Énergie : {dog.energy}
                          {dog.vaccinated ? ' · Vacciné' : ''}
                          {dog.neutered ? ' · Stérilisé' : ''}
                        </p>
                        {dog.temperament && (
                          <p className="text-xs text-zinc-600 dark:text-zinc-400">
                            Tempérament : {dog.temperament}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = infoProfile;
                    setInfoProfile(null);
                    setReportingProfile(target);
                  }}
                  className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-[#FF5A5F]/40 hover:text-[#FF5A5F] text-xs font-semibold text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Signaler ce profil
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = infoProfile;
                      setInfoProfile(null);
                      void handleSwipe(target, 'super_like');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5" />
                    Super Like
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = infoProfile;
                      setInfoProfile(null);
                      void handleSwipe(target, 'like');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    J’aime
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modale de signalement */}
      {reportingProfile && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-md w-full p-6 border border-zinc-200 dark:border-zinc-800 shadow-lg">
            <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100 mb-1">
              Signaler {reportingProfile.displayName}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
              Votre signalement est transmis de façon confidentielle à l’équipe de
              supervision DogDate.
            </p>

            {reportSent ? (
              <div className="p-4 rounded-xl bg-[#00897B]/10 text-[#00695C] dark:text-[#4DB6AC] text-sm font-medium">
                Signalement enregistré. Merci de veiller à la bienveillance de la
                communauté.
              </div>
            ) : (
              <form onSubmit={handleSubmitReport} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Motif
                  </label>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm bg-white dark:bg-zinc-900"
                  >
                    <option value="Comportement inapproprié">
                      Comportement inapproprié
                    </option>
                    <option value="Faux profil ou usurpation">
                      Faux profil ou usurpation
                    </option>
                    <option value="Sécurité animale préoccupante">
                      Sécurité animale préoccupante
                    </option>
                    <option value="Démarchage commercial non autorisé">
                      Démarchage commercial non autorisé
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Précisions
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={1000}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Décrivez les faits constatés…"
                    className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm focus:outline-none focus:border-[#FF5A5F]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportingProfile(null)}
                    className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={actionBusy}
                    className="px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Envoyer le signalement
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
