export type Gender = 'female' | 'male';
export type HairStyle = 'waves' | 'bob' | 'pompadour' | 'fade' | 'ponytail' | 'afro';
export type OutfitStyle = 'resort_linen' | 'neon_jacket' | 'evening_silk' | 'street_hoodie' | 'yacht_blazer';
export type AccessoryStyle = 'none' | 'aviators' | 'neon_visor' | 'gold_chain';
export type FacePreset = 'warm' | 'sharp' | 'playful';
export type PlayerStatus = 'online' | 'idle' | 'offline';
export type AnimState = 'idle' | 'walk' | 'run' | 'jump' | 'dance' | 'wave' | 'sit' | 'drive';
export type RelationshipStage = 'friends' | 'getting_closer' | 'dating' | 'virtual_couple';
export type QualityPreset = 'low' | 'medium' | 'high';
export type TimeOfDay = 'sunrise' | 'day' | 'sunset' | 'night';

export interface AvatarConfig {
  gender: Gender;
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  outfit: OutfitStyle;
  outfitColor: string;
  accessory: AccessoryStyle;
  facePreset: FacePreset;
}

export interface PublicProfile {
  uid: string;
  username: string;
  bio: string;
  status: PlayerStatus;
  district: string;
  avatar: AvatarConfig;
  equippedVehicleId: string;
  equippedVehicleColor: string;
  isAgeVerified: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateAccount {
  uid: string;
  email: string;
  birthYear: number;
  isAgeVerified: boolean;
  viceCoins: number;
  ownedVehicles: string[];
  ownedOutfits: string[];
  ownedEmotes: string[];
  ownedApartments: string[];
  privacyAllowInvites: boolean;
  privacyShowOnline: boolean;
  qualityPreset: QualityPreset;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SocialRequestKind =
  | 'friend'
  | 'cafe_date'
  | 'beach_date'
  | 'rooftop_date'
  | 'nightclub_date'
  | 'city_ride'
  | 'yacht_date'
  | 'relationship_upgrade';

export type SocialRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface SocialRequest {
  id: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  kind: SocialRequestKind;
  status: SocialRequestStatus;
  locationId: string;
  targetStage: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RelationshipRecord {
  id: string;
  uidA: string;
  uidB: string;
  stage: RelationshipStage;
  affinityPoints: number;
  sharedMemories: string[];
  coupleTitle: string;
  initiatedBy: string;
  pendingStageProposal: string;
  proposalBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  text: string;
  kind: 'text' | 'suggested' | 'gift' | 'date_moment';
  createdAt?: unknown;
}

export interface RemotePlayerState {
  uid: string;
  username: string;
  avatar: AvatarConfig;
  x: number;
  y: number;
  z: number;
  rotY: number;
  animState: AnimState;
  status: PlayerStatus;
  district: string;
  inVehicleId: string | null;
  vehicleColor: string;
  isDriver: boolean;
  passengerOfUid: string | null;
  activeEmote: string | null;
  speed: number;
  updatedAtMs: number;
}

export interface DistrictDef {
  id: string;
  name: string;
  subtitle: string;
  center: [number, number, number];
  radius: number;
  accent: string;
}

export interface VenueDef {
  id: string;
  name: string;
  districtId: string;
  kind: SocialRequestKind;
  position: [number, number, number];
  description: string;
  interiorTheme: string;
  accent: string;
}

export interface VehicleSpec {
  id: string;
  name: string;
  category: 'Sports Car' | 'Luxury Sedan' | 'Motorcycle' | 'SUV' | 'Convertible';
  price: number;
  maxSpeed: number;
  acceleration: number;
  handling: number;
  length: number;
  width: number;
  defaultColor: string;
  seats: number;
  description: string;
}

export interface DemoNpc {
  id: string;
  label: string;
  district: string;
  anchor: [number, number, number];
  patrolRadius: number;
  speed: number;
  phase: number;
  avatar: AvatarConfig;
  activity: 'stroll' | 'dance' | 'cafe';
}

export interface ActiveDateSession {
  partnerUid: string;
  partnerName: string;
  venueId: string;
  kind: SocialRequestKind;
  startedAt: number;
  moments: string[];
}
