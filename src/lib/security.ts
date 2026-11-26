import { doc, getDoc } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from './firebase';
import type { DatingProfile, DogProfile, UserPrivateProfile } from '../types/dogdate';

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeEmailForBan(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhoneForBan(phone: string): string {
  const cleaned = phone.replace(/[\s.\-()]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return `+33${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith('00')) {
    return `+${cleaned.slice(2)}`;
  }
  return cleaned;
}

export async function hashEmailIdentifier(email: string): Promise<string> {
  const normalized = normalizeEmailForBan(email);
  return sha256Hex(`email:${normalized}`);
}

export async function hashPhoneIdentifier(phone: string): Promise<string> {
  const normalized = normalizePhoneForBan(phone);
  return sha256Hex(`phone:${normalized}`);
}

export interface BanCheckResult {
  banned: boolean;
  reason?: string;
}

export async function checkUserBanned(params: {
  uid?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
}): Promise<BanCheckResult> {
  const { uid, email, phoneNumber } = params;

  if (uid) {
    const path = `banned_users/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'banned_users', uid));
      if (snap.exists()) {
        const data = snap.data() as { reason?: string };
        return {
          banned: true,
          reason:
            data.reason ||
            'Votre compte a été suspendu suite à une décision de modération.',
        };
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('permission') && !msg.includes('PERMISSION_DENIED')) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  }

  if (email && email.trim()) {
    const emailHash = await hashEmailIdentifier(email);
    const path = `banned_identifiers/${emailHash}`;
    try {
      const snap = await getDoc(doc(db, 'banned_identifiers', emailHash));
      if (snap.exists()) {
        return {
          banned: true,
          reason:
            'Cette adresse e-mail n’est plus autorisée à accéder à DogDate.',
        };
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('permission') && !msg.includes('PERMISSION_DENIED')) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  }

  if (phoneNumber && normalizePhoneForBan(phoneNumber)) {
    const phoneHash = await hashPhoneIdentifier(phoneNumber);
    const path = `banned_identifiers/${phoneHash}`;
    try {
      const snap = await getDoc(doc(db, 'banned_identifiers', phoneHash));
      if (snap.exists()) {
        return {
          banned: true,
          reason:
            'Ce numéro de téléphone n’est plus autorisé à accéder à DogDate.',
        };
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('permission') && !msg.includes('PERMISSION_DENIED')) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  }

  return { banned: false };
}

/**
 * Construit un document public pour `dating_profiles` en excluant strictement
 * toute donnée privée (email, phoneNumber, justificatifs de certification).
 */
export function buildSanitizedDatingProfile(
  profile: UserPrivateProfile
): Omit<DatingProfile, 'updatedAt'> & { updatedAt: string } {
  const sanitizedDogs: DogProfile[] = (profile.dogs || []).slice(0, 6).map((dog, idx) => ({
    id: String(dog.id || `dog_${idx}`),
    name: String(dog.name || 'Compagnon').slice(0, 60),
    breed: String(dog.breed || 'Croisé').slice(0, 80),
    age: Number(dog.age) || 1,
    size: dog.size || 'Moyen',
    energy: dog.energy || 'Modéré',
    temperament: String(dog.temperament || '').slice(0, 200),
    vaccinated: Boolean(dog.vaccinated),
    neutered: Boolean(dog.neutered),
    photoUrl: String(dog.photoUrl || '').slice(0, 1000),
  }));

  const safeDisplayName = String(profile.displayName || 'Membre DogDate').trim() || 'Membre DogDate';
  const safeFirstName =
    String(profile.firstName || safeDisplayName.split(' ')[0] || 'Membre').trim() || 'Membre';

  return {
    uid: profile.uid,
    displayName: safeDisplayName.slice(0, 80),
    firstName: safeFirstName.slice(0, 60),
    age: Math.max(18, Math.min(110, Number(profile.age) || 28)),
    sector: String(profile.sector || 'Centre / Thabor').slice(0, 80),
    bio: String(profile.bio || '').slice(0, 800),
    photoUrl: String(profile.photoUrl || '').slice(0, 1000),
    hasDog: Boolean(profile.hasDog && sanitizedDogs.length > 0),
    dogs: sanitizedDogs,
    isPaused: Boolean(profile.isPaused),
    certifiedMaster: Boolean(profile.certifiedMaster),
    lookingFor: String(profile.lookingFor || 'Balades et rencontres canines').slice(0, 120),
    updatedAt: new Date().toISOString(),
  };
}
