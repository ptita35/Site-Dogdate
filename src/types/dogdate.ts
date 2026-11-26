export type DogSize = 'Petit' | 'Moyen' | 'Grand' | 'Très grand';
export type DogEnergy = 'Calme' | 'Modéré' | 'Énergique' | 'Sportif';
export type CertificationStatus = 'none' | 'pending' | 'approved' | 'rejected';

export const RENNES_SECTORS = [
  'Centre / Thabor',
  "Beaulieu / Jeanne d'Arc",
  'Villejean / Beauregard',
  'Cleunay / Arsenal-Redon',
  'Sud-Gare / Sainte-Thérèse',
  'Cesson-Sévigné / Chantepie',
  'Saint-Grégoire / Betton',
  'Bruz / Saint-Jacques',
] as const;

export const RENNES_PARKS = [
  { name: 'Parc du Thabor', sector: 'Centre / Thabor' },
  { name: 'Parc des Gayeulles', sector: "Beaulieu / Jeanne d'Arc" },
  { name: 'Prairies Saint-Martin', sector: 'Centre / Thabor' },
  { name: 'Parc de Maurepas', sector: "Beaulieu / Jeanne d'Arc" },
  { name: 'Parc de Bréquigny', sector: 'Sud-Gare / Sainte-Thérèse' },
  { name: "Étang des Apigné", sector: 'Cleunay / Arsenal-Redon' },
  { name: 'Parc Oberthür', sector: 'Centre / Thabor' },
  { name: "Halage Canal d'Ille-et-Rance", sector: 'Saint-Grégoire / Betton' },
] as const;

export const DOG_SIZES: DogSize[] = ['Petit', 'Moyen', 'Grand', 'Très grand'];
export const DOG_ENERGIES: DogEnergy[] = ['Calme', 'Modéré', 'Énergique', 'Sportif'];

export interface DogProfile {
  id: string;
  name: string;
  breed: string;
  age: number;
  size: DogSize;
  energy: DogEnergy;
  temperament: string;
  vaccinated: boolean;
  neutered: boolean;
  photoUrl?: string;
}

export interface UserPrivateProfile {
  uid: string;
  email: string;
  phoneNumber?: string;
  displayName: string;
  firstName?: string;
  age?: number;
  sector?: string;
  bio?: string;
  photoUrl?: string;
  hasDog: boolean;
  dogs: DogProfile[];
  isPaused: boolean;
  certifiedMaster: boolean;
  certificationStatus: CertificationStatus;
  certificationNote?: string;
  certificationProofRef?: string;
  certificationReviewedBy?: string;
  certificationRejectionReason?: string;
  isBanned?: boolean;
  lookingFor?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DatingProfile {
  uid: string;
  displayName: string;
  firstName?: string;
  age: number;
  sector: string;
  bio: string;
  photoUrl?: string;
  photos?: string[];
  hasDog: boolean;
  dogs: DogProfile[];
  isPaused: boolean;
  certifiedMaster: boolean;
  lookingFor: string;
  updatedAt?: string;
}

export interface SwipeRecord {
  id?: string;
  fromUid: string;
  toUid: string;
  action: 'like' | 'pass' | 'super_like';
  createdAt: string;
}

export interface Conversation {
  id: string;
  participants: string[];
  participantNames?: Record<string, string>;
  participantPhotos?: Record<string, string>;
  lastMessage?: string;
  lastSenderId?: string;
  updatedAt?: string;
  createdAt?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface ParkCheckin {
  id: string;
  uid: string;
  displayName: string;
  dogName: string;
  parkName: string;
  sector: string;
  note?: string;
  active: boolean;
  createdAt: string;
}

export interface CollectiveWalk {
  id: string;
  organizerUid: string;
  organizerName: string;
  title: string;
  parkName: string;
  sector: string;
  scheduledAt: string;
  description: string;
  maxParticipants: number;
  participants: string[];
  createdAt: string;
}

export interface WazeMapReport {
  id: string;
  authorUid: string;
  authorName: string;
  category: string;
  parkOrStreet: string;
  sector: string;
  description: string;
  severity: 'info' | 'attention' | 'danger';
  confirmations: number;
  confirmedBy?: string[];
  status: 'active' | 'resolved';
  createdAt: string;
}

export interface LostDogAlert {
  id: string;
  ownerUid: string;
  ownerName: string;
  dogName: string;
  breed: string;
  sector: string;
  lastSeenPlace: string;
  description: string;
  contactNote: string;
  status: 'active' | 'found' | 'closed';
  createdAt: string;
}

export interface PetSittingOffer {
  id: string;
  providerUid: string;
  providerName: string;
  serviceType: string;
  sector: string;
  priceLabel: string;
  description: string;
  isPro: boolean;
  availability: string;
  createdAt: string;
}

export interface ProAppointment {
  id: string;
  offerId: string;
  offerTitle: string;
  clientUid: string;
  clientName: string;
  providerUid: string;
  providerName: string;
  requestedDate: string;
  note: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  createdAt: string;
}

export interface SupportRequest {
  id: string;
  uid: string;
  userName: string;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ModerationReport {
  id: string;
  reporterUid: string;
  reporterName: string;
  reportedUid: string;
  reportedName: string;
  reason: string;
  details: string;
  contextType: string;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface GeminiAuditReport {
  niveauRisque: string;
  scoreConfiance: number;
  resumeExecutif: string;
  signauxComportementaux: string[];
  recommandationAction: string;
  mesuresPreventives: string[];
  generatedAt: string;
  model: string;
}

export interface SurveillanceProfile {
  id: string;
  userId: string;
  displayName: string;
  reason: string;
  status: 'active' | 'completed' | 'escalated';
  startDate: string;
  endDate: string;
  lastAiAudit?: GeminiAuditReport;
  createdAt: string;
}

export interface SurveillanceActivityLog {
  id: string;
  action: string;
  details: string;
  severity: 'low' | 'medium' | 'high';
  createdBy: string;
  createdAt: string;
}

export interface BannedUser {
  id: string;
  uid: string;
  reason: string;
  bannedBy: string;
  identifierHashes?: string[];
  createdAt: string;
}

export interface AdminAnnouncement {
  id: string;
  title: string;
  message: string;
  priority: 'info' | 'important' | 'urgent';
  active: boolean;
  authorEmail: string;
  createdAt: string;
}
