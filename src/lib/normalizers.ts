import type { User } from 'firebase/auth';
import type {
  AdminAnnouncement,
  BannedUser,
  ChatMessage,
  CollectiveWalk,
  Conversation,
  DatingProfile,
  DogEnergy,
  DogProfile,
  DogSize,
  LostDogAlert,
  ModerationReport,
  ParkCheckin,
  PetSittingOffer,
  ProAppointment,
  SupportRequest,
  SurveillanceActivityLog,
  SurveillanceProfile,
  SwipeRecord,
  UserPrivateProfile,
  WazeMapReport,
} from '../types/dogdate';
import { DOG_ENERGIES, DOG_SIZES, RENNES_SECTORS } from '../types/dogdate';

export type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Convertit n'importe quel format de date Firestore (Timestamp, Date, number, string)
 * en chaîne ISO 8601 sûre pour éviter les erreurs `.localeCompare` ou `Invalid Date`.
 */
export function toIsoString(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? trimmed : new Date(parsed).toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString();
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }
  if (isRecord(value)) {
    const maybeToDate = value.toDate;
    if (typeof maybeToDate === 'function') {
      try {
        const d = (maybeToDate as () => Date)();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : '';
      } catch {
        return '';
      }
    }
    const seconds =
      typeof value.seconds === 'number'
        ? value.seconds
        : typeof value._seconds === 'number'
          ? value._seconds
          : null;
    if (seconds !== null) {
      const d = new Date(seconds * 1000);
      return Number.isNaN(d.getTime()) ? '' : d.toISOString();
    }
  }
  return '';
}

export function toMillis(value: unknown): number {
  const iso = toIsoString(value);
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export function formatDateFr(
  value: unknown,
  mode: 'date' | 'time' | 'datetime' | 'shortDate' = 'date',
  fallback = 'Date inconnue'
): string {
  const ms = toMillis(value);
  if (!ms) {
    if (typeof value === 'string' && value.trim()) {
      return value.replace('T', ' à ');
    }
    return fallback;
  }
  const d = new Date(ms);
  if (mode === 'time') {
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  if (mode === 'shortDate') {
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  }
  if (mode === 'datetime') {
    return d.toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return d.toLocaleDateString('fr-FR');
}

export function pickString(
  sources: UnknownRecord[],
  keys: string[],
  fallback = ''
): string {
  for (const src of sources) {
    for (const key of keys) {
      const val = src[key];
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
      if (typeof val === 'number' && Number.isFinite(val)) {
        return String(val);
      }
    }
  }
  return fallback;
}

export function pickNumber(
  sources: UnknownRecord[],
  keys: string[],
  fallback: number
): number {
  for (const src of sources) {
    for (const key of keys) {
      const val = src[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        return val;
      }
      if (typeof val === 'string' && val.trim()) {
        const parsed = Number(val.trim().replace(',', '.'));
        if (Number.isFinite(parsed)) {
          return parsed;
        }
      }
    }
  }
  return fallback;
}

export function pickBoolean(
  sources: UnknownRecord[],
  keys: string[],
  fallback: boolean
): boolean {
  for (const src of sources) {
    for (const key of keys) {
      const val = src[key];
      if (typeof val === 'boolean') return val;
      if (val === 'true' || val === 1) return true;
      if (val === 'false' || val === 0) return false;
    }
  }
  return fallback;
}

function extractPhotoListFromRecord(src: UnknownRecord): string[] {
  const urls: string[] = [];
  const singleKeys = [
    'photoUrl',
    'photoURL',
    'photo',
    'avatarUrl',
    'avatar',
    'imageUrl',
    'imageURL',
    'image',
    'profilePhotoUrl',
    'profileImageUrl',
    'profilePicture',
    'picture',
    'mainPhoto',
    'coverPhoto',
    'url',
    'uri',
  ];

  for (const key of singleKeys) {
    const val = src[key];
    if (typeof val === 'string' && val.trim()) {
      urls.push(val.trim());
    }
  }

  const arrayKeys = ['photos', 'photoUrls', 'images', 'gallery', 'pictures'];
  for (const key of arrayKeys) {
    const arr = src[key];
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (typeof item === 'string' && item.trim()) {
          urls.push(item.trim());
        } else if (isRecord(item)) {
          const nested = pickString([item], ['url', 'uri', 'photoUrl', 'imageUrl', 'src']);
          if (nested) urls.push(nested);
        }
      }
    }
  }

  return Array.from(new Set(urls));
}

function collectProfileSources(raw: UnknownRecord): UnknownRecord[] {
  const sources: UnknownRecord[] = [raw];
  const nestedKeys = ['master', 'owner', 'profile', 'user', 'masterProfile', 'ownerProfile', 'info'];
  for (const key of nestedKeys) {
    const nested = raw[key];
    if (isRecord(nested)) {
      sources.push(nested);
    }
  }
  return sources;
}

function extractMasterDisplayName(sources: UnknownRecord[]): {
  displayName: string;
  firstName: string;
} {
  const explicit = pickString(sources, [
    'displayName',
    'display_name',
    'fullName',
    'full_name',
    'name',
    'nom',
    'masterName',
    'ownerName',
    'userName',
    'username',
    'pseudo',
    'nickname',
    'prenomNom',
  ]);

  const first = pickString(sources, [
    'firstName',
    'first_name',
    'prenom',
    'givenName',
  ]);
  const last = pickString(sources, [
    'lastName',
    'last_name',
    'nomDeFamille',
    'familyName',
  ]);

  const combined = [first, last].filter(Boolean).join(' ').trim();
  const displayName = explicit || combined;
  const firstName = first || (displayName ? displayName.split(' ')[0] : '');
  return { displayName, firstName };
}

function computeAgeFromSources(sources: UnknownRecord[], fallback = 28): number {
  const direct = pickNumber(
    sources,
    ['age', 'masterAge', 'ownerAge', 'userAge', 'ageMaitre'],
    -1
  );
  if (direct >= 18 && direct <= 110) {
    return Math.round(direct);
  }

  const birthYear = pickNumber(sources, ['birthYear', 'anneeNaissance'], -1);
  if (birthYear > 1900 && birthYear <= new Date().getFullYear() - 18) {
    return new Date().getFullYear() - Math.round(birthYear);
  }

  const dobStr = pickString(sources, ['birthDate', 'dateOfBirth', 'dateNaissance', 'dob']);
  if (dobStr) {
    const ms = Date.parse(dobStr);
    if (!Number.isNaN(ms)) {
      const age = Math.floor((Date.now() - ms) / (1000 * 60 * 60 * 24 * 365.25));
      if (age >= 18 && age <= 110) return age;
    }
  }

  return fallback;
}

export function normalizeDogSize(value: unknown): DogSize {
  if (typeof value !== 'string') return 'Moyen';
  const clean = value.trim().toLowerCase();
  const exact = DOG_SIZES.find((s) => s.toLowerCase() === clean);
  if (exact) return exact;
  if (clean.includes('très') || clean.includes('tres') || clean.includes('giant') || clean.includes('xl')) {
    return 'Très grand';
  }
  if (clean.includes('petit') || clean.includes('small') || clean === 's') {
    return 'Petit';
  }
  if (clean.includes('grand') || clean.includes('large') || clean === 'l') {
    return 'Grand';
  }
  return 'Moyen';
}

export function normalizeDogEnergy(value: unknown): DogEnergy {
  if (typeof value !== 'string') return 'Modéré';
  const clean = value.trim().toLowerCase();
  const exact = DOG_ENERGIES.find((e) => e.toLowerCase() === clean);
  if (exact) return exact;
  if (clean.includes('calm') || clean.includes('faible') || clean.includes('low') || clean.includes('tranquille')) {
    return 'Calme';
  }
  if (clean.includes('sport') || clean.includes('athlet') || clean.includes('très') || clean.includes('very')) {
    return 'Sportif';
  }
  if (clean.includes('energ') || clean.includes('énerg') || clean.includes('haut') || clean.includes('high') || clean.includes('actif')) {
    return 'Énergique';
  }
  return 'Modéré';
}

export function normalizeDog(raw: unknown, index = 0): DogProfile | null {
  if (!isRecord(raw)) return null;
  const photos = extractPhotoListFromRecord(raw);
  const name = pickString([raw], ['name', 'nom', 'dogName', 'nomChien', 'petName', 'prenom']);
  const breed = pickString([raw], ['breed', 'race', 'dogBreed', 'raceChien'], 'Croisé');
  const temperamentVal = raw.temperament ?? raw.character ?? raw.caractere ?? raw.personality ?? raw.traits;
  const temperament = Array.isArray(temperamentVal)
    ? temperamentVal.filter((t): t is string => typeof t === 'string').join(', ')
    : typeof temperamentVal === 'string'
      ? temperamentVal.trim()
      : '';

  if (!name && !raw.breed && !raw.race && photos.length === 0) {
    return null;
  }

  return {
    id: pickString([raw], ['id', 'dogId'], `dog_${index}`),
    name: name || 'Mon compagnon',
    breed,
    age: Math.max(0, Math.min(25, pickNumber([raw], ['age', 'dogAge', 'ageChien'], 2))),
    size: normalizeDogSize(raw.size ?? raw.gabarit ?? raw.taille ?? raw.dogSize),
    energy: normalizeDogEnergy(raw.energy ?? raw.energie ?? raw.energyLevel ?? raw.niveauEnergie ?? raw.dogEnergy),
    temperament,
    vaccinated: pickBoolean([raw], ['vaccinated', 'isVaccinated', 'vaccine', 'vaccines'], true),
    neutered: pickBoolean([raw], ['neutered', 'isNeutered', 'sterilized', 'sterilise', 'sterilised'], false),
    photoUrl: photos[0] || undefined,
  };
}

export function normalizeDogsList(sources: UnknownRecord[]): DogProfile[] {
  const dogs: DogProfile[] = [];
  const arrayKeys = ['dogs', 'chiens', 'pets', 'animals', 'companions'];

  for (const src of sources) {
    for (const key of arrayKeys) {
      const arr = src[key];
      if (Array.isArray(arr)) {
        arr.forEach((item, idx) => {
          const parsed = normalizeDog(item, idx);
          if (parsed) dogs.push(parsed);
        });
      }
    }
    if (dogs.length > 0) break;
  }

  if (dogs.length === 0) {
    for (const src of sources) {
      for (const singleKey of ['dog', 'chien', 'pet', 'mainDog']) {
        const single = src[singleKey];
        if (isRecord(single)) {
          const parsed = normalizeDog(single, 0);
          if (parsed) {
            dogs.push(parsed);
            break;
          }
        }
      }
      if (dogs.length > 0) break;
    }
  }

  // Fallback sur les champs plats hérités (dogName, dogBreed, dogAge, etc.)
  if (dogs.length === 0) {
    const flatName = pickString(sources, ['dogName', 'nomChien', 'petName', 'chienNom']);
    const flatBreed = pickString(sources, ['dogBreed', 'raceChien', 'breed', 'race']);
    const flatPhoto = pickString(sources, ['dogPhotoUrl', 'dogPhoto', 'photoChien']);
    if (flatName || flatBreed || flatPhoto) {
      dogs.push({
        id: 'dog_0',
        name: flatName || 'Compagnon',
        breed: flatBreed || 'Croisé',
        age: Math.max(0, Math.min(25, pickNumber(sources, ['dogAge', 'ageChien'], 2))),
        size: normalizeDogSize(pickString(sources, ['dogSize', 'gabarit', 'tailleChien'], 'Moyen')),
        energy: normalizeDogEnergy(pickString(sources, ['dogEnergy', 'energieChien', 'energyLevel'], 'Modéré')),
        temperament: pickString(sources, ['dogTemperament', 'temperamentChien', 'temperament']),
        vaccinated: pickBoolean(sources, ['dogVaccinated', 'vaccinated'], true),
        neutered: pickBoolean(sources, ['dogNeutered', 'neutered', 'sterilized'], false),
        photoUrl: flatPhoto || undefined,
      });
    }
  }

  return dogs;
}

export function normalizeDatingProfile(
  docId: string,
  raw: UnknownRecord
): DatingProfile {
  const sources = collectProfileSources(raw);
  const dogs = normalizeDogsList(sources);
  const photos = sources.flatMap(extractPhotoListFromRecord);
  const uniquePhotos = Array.from(new Set(photos));

  const { displayName, firstName } = extractMasterDisplayName(sources);
  const resolvedName =
    displayName ||
    (dogs[0]?.name ? `Maître de ${dogs[0].name}` : 'Membre DogDate');

  const lookingForVal = raw.lookingFor ?? raw.looking_for ?? raw.intent ?? raw.objectif ?? raw.recherche;
  const lookingFor = Array.isArray(lookingForVal)
    ? lookingForVal.filter((v): v is string => typeof v === 'string').join(' · ')
    : typeof lookingForVal === 'string' && lookingForVal.trim()
      ? lookingForVal.trim()
      : 'Balades et rencontres canines';

  const explicitPaused = pickBoolean(
    sources,
    ['isPaused', 'paused', 'pauseMode', 'isHidden', 'hidden'],
    false
  );
  const explicitActive = pickBoolean(
    sources,
    ['isActive', 'active', 'isVisible', 'visible', 'discoveryVisible'],
    true
  );

  const hasDogExplicit = pickBoolean(
    sources,
    ['hasDog', 'hasPet', 'hasDogs', 'withDog'],
    dogs.length > 0
  );

  return {
    uid: pickString([raw], ['uid', 'userId'], docId) || docId,
    displayName: resolvedName,
    firstName: firstName || resolvedName.split(' ')[0] || 'Membre',
    age: computeAgeFromSources(sources, 28),
    sector: pickString(
      sources,
      ['sector', 'secteur', 'district', 'quartier', 'neighborhood', 'zone', 'city', 'ville', 'location'],
      RENNES_SECTORS[0]
    ),
    bio: pickString(sources, ['bio', 'description', 'about', 'aboutMe', 'presentation', 'aPropos']),
    photoUrl: uniquePhotos[0] || dogs[0]?.photoUrl || undefined,
    photos: uniquePhotos,
    hasDog: hasDogExplicit || dogs.length > 0,
    dogs,
    isPaused: explicitPaused || !explicitActive,
    certifiedMaster: pickBoolean(
      sources,
      ['certifiedMaster', 'isCertified', 'certified', 'isMasterCertified', 'masterCertified', 'verified', 'isVerified'],
      false
    ),
    lookingFor,
    updatedAt: toIsoString(raw.updatedAt ?? raw.updated_at ?? raw.createdAt),
  };
}

export function normalizeUserPrivateProfile(
  uid: string,
  rawPrivate: UnknownRecord | null,
  options?: {
    authUser?: User | null;
    fallbackDating?: DatingProfile | null;
  }
): UserPrivateProfile {
  const raw = rawPrivate || {};
  const sources = collectProfileSources(raw);
  const dating = options?.fallbackDating || null;
  const authUser = options?.authUser || null;

  const { displayName: rawName, firstName: rawFirst } = extractMasterDisplayName(sources);
  const dogsFromPrivate = normalizeDogsList(sources);
  const dogs = dogsFromPrivate.length > 0 ? dogsFromPrivate : dating?.dogs || [];

  const photos = Array.from(
    new Set([
      ...sources.flatMap(extractPhotoListFromRecord),
      ...(dating?.photos || []),
      ...(dating?.photoUrl ? [dating.photoUrl] : []),
      ...(authUser?.photoURL ? [authUser.photoURL] : []),
    ])
  );

  const displayName =
    rawName ||
    dating?.displayName ||
    authUser?.displayName?.trim() ||
    (authUser?.email ? authUser.email.split('@')[0] : '') ||
    'Membre DogDate';

  const firstName =
    rawFirst || dating?.firstName || displayName.split(' ')[0] || 'Membre';

  const certifiedMaster =
    pickBoolean(
      sources,
      ['certifiedMaster', 'isCertified', 'certified', 'isMasterCertified', 'verified', 'isVerified'],
      false
    ) || Boolean(dating?.certifiedMaster);

  const rawCertStatus = pickString(sources, ['certificationStatus', 'certStatus']);
  const certificationStatus: UserPrivateProfile['certificationStatus'] =
    rawCertStatus === 'pending' ||
    rawCertStatus === 'approved' ||
    rawCertStatus === 'rejected' ||
    rawCertStatus === 'none'
      ? rawCertStatus
      : certifiedMaster
        ? 'approved'
        : 'none';

  const explicitPaused = pickBoolean(
    sources,
    ['isPaused', 'paused', 'pauseMode', 'isHidden', 'hidden'],
    false
  );
  const explicitActive = pickBoolean(
    sources,
    ['isActive', 'active', 'isVisible', 'visible'],
    true
  );

  return {
    uid,
    email: pickString(sources, ['email', 'mail'], authUser?.email || ''),
    phoneNumber: pickString(sources, ['phoneNumber', 'phone', 'telephone', 'tel', 'mobile']),
    displayName,
    firstName,
    age: computeAgeFromSources(sources, dating?.age || 28),
    sector: pickString(
      sources,
      ['sector', 'secteur', 'district', 'quartier', 'neighborhood', 'zone', 'city', 'ville'],
      dating?.sector || RENNES_SECTORS[0]
    ),
    bio: pickString(
      sources,
      ['bio', 'description', 'about', 'aboutMe', 'presentation', 'aPropos'],
      dating?.bio || ''
    ),
    photoUrl: photos[0] || '',
    hasDog:
      pickBoolean(sources, ['hasDog', 'hasPet', 'hasDogs'], dogs.length > 0 || Boolean(dating?.hasDog)) ||
      dogs.length > 0,
    dogs,
    isPaused: explicitPaused || !explicitActive || Boolean(dating?.isPaused && rawPrivate === null),
    certifiedMaster,
    certificationStatus,
    certificationNote: pickString(sources, ['certificationNote', 'certNote']),
    certificationProofRef: pickString(sources, ['certificationProofRef', 'proofRef', 'icadRef']),
    certificationReviewedBy: pickString(sources, ['certificationReviewedBy']),
    certificationRejectionReason: pickString(sources, ['certificationRejectionReason']),
    isBanned: pickBoolean(sources, ['isBanned', 'banned'], false),
    lookingFor: pickString(
      sources,
      ['lookingFor', 'looking_for', 'intent', 'objectif', 'recherche'],
      dating?.lookingFor || 'Balades et rencontres canines'
    ),
    createdAt: toIsoString(raw.createdAt ?? raw.created_at),
    updatedAt: toIsoString(raw.updatedAt ?? raw.updated_at ?? dating?.updatedAt),
  };
}

export function normalizeSwipeRecord(id: string, raw: UnknownRecord): SwipeRecord {
  const rawAction = pickString([raw], ['action', 'type', 'swipeType'], '').toLowerCase();
  const liked = raw.liked;
  let action: SwipeRecord['action'] = 'pass';
  if (rawAction.includes('super')) {
    action = 'super_like';
  } else if (rawAction === 'like' || rawAction === 'right' || liked === true) {
    action = 'like';
  }

  return {
    id,
    fromUid: pickString([raw], ['fromUid', 'fromUserId', 'swiperId', 'userId']),
    toUid: pickString([raw], ['toUid', 'toUserId', 'swipedId', 'targetUid', 'targetId']),
    action,
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp ?? raw.created_at),
  };
}

export function normalizeConversation(id: string, raw: UnknownRecord): Conversation {
  const rawParticipants = raw.participants ?? raw.participantIds ?? raw.members ?? raw.userIds;
  const participants = Array.isArray(rawParticipants)
    ? rawParticipants.filter((p): p is string => typeof p === 'string')
    : [];

  const participantNames: Record<string, string> = {};
  if (isRecord(raw.participantNames)) {
    for (const [k, v] of Object.entries(raw.participantNames)) {
      if (typeof v === 'string' && v.trim()) participantNames[k] = v.trim();
    }
  }

  const participantPhotos: Record<string, string> = {};
  if (isRecord(raw.participantPhotos)) {
    for (const [k, v] of Object.entries(raw.participantPhotos)) {
      if (typeof v === 'string' && v.trim()) participantPhotos[k] = v.trim();
    }
  }

  const lastMessageRaw = raw.lastMessage ?? raw.lastMsg ?? raw.lastMessageText;
  const lastMessage = isRecord(lastMessageRaw)
    ? pickString([lastMessageRaw], ['text', 'content', 'message', 'body'])
    : typeof lastMessageRaw === 'string'
      ? lastMessageRaw
      : '';

  return {
    id,
    participants,
    participantNames,
    participantPhotos,
    lastMessage,
    lastSenderId: pickString([raw], ['lastSenderId', 'lastMessageSenderId']),
    updatedAt: toIsoString(raw.updatedAt ?? raw.lastMessageAt ?? raw.timestamp ?? raw.createdAt),
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizeChatMessage(id: string, raw: UnknownRecord): ChatMessage {
  return {
    id,
    senderId: pickString([raw], ['senderId', 'senderUid', 'authorId', 'fromUid', 'userId']),
    senderName: pickString([raw], ['senderName', 'authorName', 'name', 'displayName'], 'Membre DogDate'),
    text: pickString([raw], ['text', 'content', 'message', 'body']),
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp ?? raw.sentAt),
  };
}

export function normalizeParkCheckin(id: string, raw: UnknownRecord): ParkCheckin {
  return {
    id,
    uid: pickString([raw], ['uid', 'userId']),
    displayName: pickString([raw], ['displayName', 'userName', 'name', 'nom'], 'Membre DogDate'),
    dogName: pickString([raw], ['dogName', 'chien', 'petName'], 'En balade'),
    parkName: pickString([raw], ['parkName', 'park', 'parc'], 'Parc de Rennes'),
    sector: pickString([raw], ['sector', 'secteur'], RENNES_SECTORS[0]),
    note: pickString([raw], ['note', 'message', 'comment']),
    active: pickBoolean([raw], ['active', 'isActive'], true),
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizeCollectiveWalk(id: string, raw: UnknownRecord): CollectiveWalk {
  const participants = Array.isArray(raw.participants)
    ? raw.participants.filter((p): p is string => typeof p === 'string')
    : [];
  return {
    id,
    organizerUid: pickString([raw], ['organizerUid', 'organizerId', 'authorUid', 'uid']),
    organizerName: pickString([raw], ['organizerName', 'authorName', 'displayName', 'name'], 'Membre DogDate'),
    title: pickString([raw], ['title', 'titre', 'name'], 'Balade collective'),
    parkName: pickString([raw], ['parkName', 'park', 'parc', 'location'], 'Parc de Rennes'),
    sector: pickString([raw], ['sector', 'secteur'], RENNES_SECTORS[0]),
    scheduledAt: toIsoString(raw.scheduledAt ?? raw.date ?? raw.walkDate ?? raw.createdAt) || pickString([raw], ['scheduledAt', 'date']),
    description: pickString([raw], ['description', 'details', 'note']),
    maxParticipants: pickNumber([raw], ['maxParticipants', 'maxPlaces'], 10),
    participants,
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizeWazeMapReport(id: string, raw: UnknownRecord): WazeMapReport {
  const severityRaw = pickString([raw], ['severity', 'level'], 'attention').toLowerCase();
  const severity: WazeMapReport['severity'] =
    severityRaw === 'danger' || severityRaw === 'high'
      ? 'danger'
      : severityRaw === 'info' || severityRaw === 'low'
        ? 'info'
        : 'attention';
  const statusRaw = pickString([raw], ['status'], 'active').toLowerCase();
  const status: WazeMapReport['status'] = statusRaw === 'resolved' ? 'resolved' : 'active';
  const confirmedBy = Array.isArray(raw.confirmedBy)
    ? raw.confirmedBy.filter((c): c is string => typeof c === 'string')
    : [];

  return {
    id,
    authorUid: pickString([raw], ['authorUid', 'authorId', 'uid', 'userId']),
    authorName: pickString([raw], ['authorName', 'displayName', 'userName', 'name'], 'Membre DogDate'),
    category: pickString([raw], ['category', 'type', 'title'], 'Signalement terrain'),
    parkOrStreet: pickString([raw], ['parkOrStreet', 'location', 'parkName', 'place'], 'Rennes Métropole'),
    sector: pickString([raw], ['sector', 'secteur'], RENNES_SECTORS[0]),
    description: pickString([raw], ['description', 'details', 'message']),
    severity,
    confirmations: pickNumber([raw], ['confirmations', 'upvotes', 'count'], Math.max(1, confirmedBy.length)),
    confirmedBy,
    status,
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizeLostDogAlert(id: string, raw: UnknownRecord): LostDogAlert {
  const statusRaw = pickString([raw], ['status'], 'active').toLowerCase();
  const status: LostDogAlert['status'] =
    statusRaw === 'found' || statusRaw === 'retrouve'
      ? 'found'
      : statusRaw === 'closed' || statusRaw === 'cloture'
        ? 'closed'
        : 'active';

  return {
    id,
    ownerUid: pickString([raw], ['ownerUid', 'ownerId', 'uid', 'userId']),
    ownerName: pickString([raw], ['ownerName', 'displayName', 'userName', 'name'], 'Membre DogDate'),
    dogName: pickString([raw], ['dogName', 'name', 'nom'], 'Chien perdu'),
    breed: pickString([raw], ['breed', 'race'], 'Non précisé'),
    sector: pickString([raw], ['sector', 'secteur'], RENNES_SECTORS[0]),
    lastSeenPlace: pickString([raw], ['lastSeenPlace', 'lastSeen', 'location', 'place'], 'Rennes Métropole'),
    description: pickString([raw], ['description', 'details']),
    contactNote: pickString([raw], ['contactNote', 'contact', 'phone']),
    status,
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizePetSittingOffer(id: string, raw: UnknownRecord): PetSittingOffer {
  return {
    id,
    providerUid: pickString([raw], ['providerUid', 'providerId', 'uid', 'userId']),
    providerName: pickString([raw], ['providerName', 'displayName', 'userName', 'name'], 'Membre DogDate'),
    serviceType: pickString([raw], ['serviceType', 'service', 'title'], 'Promenade & sortie'),
    sector: pickString([raw], ['sector', 'secteur'], RENNES_SECTORS[0]),
    priceLabel: pickString([raw], ['priceLabel', 'price', 'tarif'], 'À convenir'),
    description: pickString([raw], ['description', 'details']),
    isPro: pickBoolean([raw], ['isPro', 'pro', 'isProfessional'], false),
    availability: pickString([raw], ['availability', 'disponibilites']),
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizeProAppointment(id: string, raw: UnknownRecord): ProAppointment {
  const statusRaw = pickString([raw], ['status'], 'pending').toLowerCase();
  const status: ProAppointment['status'] =
    statusRaw === 'confirmed' || statusRaw === 'completed' || statusRaw === 'cancelled'
      ? statusRaw
      : 'pending';

  return {
    id,
    offerId: pickString([raw], ['offerId']),
    offerTitle: pickString([raw], ['offerTitle', 'serviceType', 'title'], 'Rendez-vous Pet-Sitting'),
    clientUid: pickString([raw], ['clientUid', 'clientId', 'requesterUid']),
    clientName: pickString([raw], ['clientName', 'requesterName'], 'Client DogDate'),
    providerUid: pickString([raw], ['providerUid', 'providerId']),
    providerName: pickString([raw], ['providerName'], 'Pet-sitter'),
    requestedDate: toIsoString(raw.requestedDate ?? raw.date ?? raw.createdAt) || pickString([raw], ['requestedDate', 'date']),
    note: pickString([raw], ['note', 'message']),
    status,
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizeSupportRequest(id: string, raw: UnknownRecord): SupportRequest {
  const statusRaw = pickString([raw], ['status'], 'open').toLowerCase();
  const status: SupportRequest['status'] =
    statusRaw === 'in_progress' || statusRaw === 'resolved' ? statusRaw : 'open';

  return {
    id,
    uid: pickString([raw], ['uid', 'userId']),
    userName: pickString([raw], ['userName', 'displayName', 'name', 'email'], 'Membre DogDate'),
    category: pickString([raw], ['category', 'type'], 'Assistance'),
    subject: pickString([raw], ['subject', 'objet', 'title'], 'Demande d’assistance'),
    message: pickString([raw], ['message', 'description', 'content']),
    status,
    adminReply: pickString([raw], ['adminReply', 'reply']),
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

export function normalizeModerationReport(id: string, raw: UnknownRecord): ModerationReport {
  const statusRaw = pickString([raw], ['status'], 'pending').toLowerCase();
  const status: ModerationReport['status'] =
    statusRaw === 'reviewed' || statusRaw === 'resolved' || statusRaw === 'dismissed'
      ? statusRaw
      : 'pending';

  return {
    id,
    reporterUid: pickString([raw], ['reporterUid', 'reporterId', 'fromUid']),
    reporterName: pickString([raw], ['reporterName', 'reporterDisplayName'], 'Membre'),
    reportedUid: pickString([raw], ['reportedUid', 'reportedId', 'targetUid', 'userId']),
    reportedName: pickString([raw], ['reportedName', 'targetName', 'displayName'], 'Profil signalé'),
    reason: pickString([raw], ['reason', 'motif', 'category'], 'Signalement'),
    details: pickString([raw], ['details', 'description', 'message']),
    contextType: pickString([raw], ['contextType', 'context', 'source'], 'profil'),
    status,
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizeSurveillanceProfile(id: string, raw: UnknownRecord): SurveillanceProfile {
  const statusRaw = pickString([raw], ['status'], 'active').toLowerCase();
  const status: SurveillanceProfile['status'] =
    statusRaw === 'completed' || statusRaw === 'escalated' ? statusRaw : 'active';
  const startDate = toIsoString(raw.startDate ?? raw.createdAt) || new Date().toISOString();
  const endDate =
    toIsoString(raw.endDate) ||
    new Date(new Date(startDate).getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

  return {
    id,
    userId: pickString([raw], ['userId', 'uid'], id),
    displayName: pickString([raw], ['displayName', 'name', 'nom', 'userName']),
    reason: pickString([raw], ['reason', 'motif'], 'Suivi de modération'),
    status,
    startDate,
    endDate,
    lastAiAudit: isRecord(raw.lastAiAudit)
      ? (raw.lastAiAudit as unknown as SurveillanceProfile['lastAiAudit'])
      : undefined,
    createdAt: toIsoString(raw.createdAt) || startDate,
  };
}

export function normalizeSurveillanceActivityLog(
  id: string,
  raw: UnknownRecord
): SurveillanceActivityLog {
  const sevRaw = pickString([raw], ['severity'], 'medium').toLowerCase();
  const severity: SurveillanceActivityLog['severity'] =
    sevRaw === 'low' || sevRaw === 'high' ? sevRaw : 'medium';

  return {
    id,
    action: pickString([raw], ['action', 'title', 'event'], 'Observation'),
    details: pickString([raw], ['details', 'description', 'message']),
    severity,
    createdBy: pickString([raw], ['createdBy', 'author']),
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizeBannedUser(id: string, raw: UnknownRecord): BannedUser {
  const hashes = Array.isArray(raw.identifierHashes)
    ? raw.identifierHashes.filter((h): h is string => typeof h === 'string')
    : [];

  return {
    id,
    uid: pickString([raw], ['uid', 'userId'], id),
    reason: pickString([raw], ['reason', 'motif'], 'Décision de modération'),
    bannedBy: pickString([raw], ['bannedBy', 'adminEmail'], 'Superviseur'),
    identifierHashes: hashes,
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}

export function normalizeAdminAnnouncement(id: string, raw: UnknownRecord): AdminAnnouncement {
  const prioRaw = pickString([raw], ['priority'], 'info').toLowerCase();
  const priority: AdminAnnouncement['priority'] =
    prioRaw === 'important' || prioRaw === 'urgent' ? prioRaw : 'info';

  return {
    id,
    title: pickString([raw], ['title', 'titre'], 'Annonce DogDate'),
    message: pickString([raw], ['message', 'content', 'body']),
    priority,
    active: pickBoolean([raw], ['active', 'isActive'], true),
    authorEmail: pickString([raw], ['authorEmail', 'author']),
    createdAt: toIsoString(raw.createdAt ?? raw.timestamp),
  };
}
