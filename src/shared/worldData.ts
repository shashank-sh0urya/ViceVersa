import { AvatarConfig, DemoNpc, DistrictDef, VehicleSpec, VenueDef } from '../types/game';

export const WORLD_BOUNDS = {
  minX: -200,
  maxX: 200,
  minZ: -200,
  maxZ: 200,
};

export const DISTRICTS: DistrictDef[] = [
  {
    id: 'downtown',
    name: 'Downtown',
    subtitle: 'Glass Towers & Corporate Skyline',
    center: [-75, 0, -75],
    radius: 65,
    accent: '#22d3ee',
  },
  {
    id: 'ocean_blvd',
    name: 'Ocean Boulevard',
    subtitle: 'Palm Promenade & Golden Sands',
    center: [95, 0, -20],
    radius: 65,
    accent: '#38bdf8',
  },
  {
    id: 'romance',
    name: 'Romance District',
    subtitle: 'Lantern Cafés & Waterfront Bistros',
    center: [-20, 0, 50],
    radius: 48,
    accent: '#f472b6',
  },
  {
    id: 'neon',
    name: 'Neon District',
    subtitle: 'Nightclubs, Arcades & Rooftop Lounges',
    center: [-95, 0, 75],
    radius: 55,
    accent: '#a855f7',
  },
  {
    id: 'luxury_hills',
    name: 'Luxury Hills',
    subtitle: 'Hillside Villas & Panorama Overlooks',
    center: [-125, 0, -145],
    radius: 58,
    accent: '#fbbf24',
  },
  {
    id: 'shopping',
    name: 'Shopping Avenue',
    subtitle: 'Atelier Boutiques & Auto Customizer',
    center: [25, 0, -85],
    radius: 50,
    accent: '#34d399',
  },
  {
    id: 'racing',
    name: 'Racing District',
    subtitle: 'Bayfront Circuit & Neon Gantry',
    center: [25, 0, 128],
    radius: 58,
    accent: '#f97316',
  },
  {
    id: 'marina',
    name: 'Marina',
    subtitle: 'Docked Yachts & Harbor Terrace',
    center: [128, 0, 88],
    radius: 55,
    accent: '#2dd4bf',
  },
];

export const VENUES: VenueDef[] = [
  {
    id: 'starlight_cafe',
    name: 'Starlight Espresso Café',
    districtId: 'romance',
    kind: 'cafe_date',
    position: [-20, 0, 44],
    description: 'Warm lantern terrace with artisan espresso and bay breeze seating.',
    interiorTheme: 'warm_espresso',
    accent: '#f472b6',
  },
  {
    id: 'ocean_boardwalk',
    name: 'Sunset Beach Walk',
    districtId: 'ocean_blvd',
    kind: 'beach_date',
    position: [115, 0, -20],
    description: 'Torches along the palm-lined shoreline overlooking Vice City Bay.',
    interiorTheme: 'tropical_shore',
    accent: '#38bdf8',
  },
  {
    id: 'skyline_rooftop',
    name: 'Skyline Sunset Rooftop',
    districtId: 'downtown',
    kind: 'rooftop_date',
    position: [-75, 0, -68],
    description: 'Elevated glass lounge with panoramic neon horizon views.',
    interiorTheme: 'rooftop_lounge',
    accent: '#22d3ee',
  },
  {
    id: 'pulse_nightclub',
    name: 'Club Mirage',
    districtId: 'neon',
    kind: 'nightclub_date',
    position: [-95, 0, 72],
    description: 'Illuminated dancefloor, synthwave light beams, and VIP velvet booths.',
    interiorTheme: 'neon_club',
    accent: '#c084fc',
  },
  {
    id: 'marina_yacht',
    name: 'Azure Horizon Yacht',
    districtId: 'marina',
    kind: 'yacht_date',
    position: [142, 0, 88],
    description: 'Private anchored deck with champagne lounge and ocean reflections.',
    interiorTheme: 'yacht_deck',
    accent: '#2dd4bf',
  },
  {
    id: 'velvet_bistro',
    name: 'Velvet Bistro',
    districtId: 'romance',
    kind: 'cafe_date',
    position: [-36, 0, 62],
    description: 'Candlelit courtyard tables framed by jasmine trellises.',
    interiorTheme: 'candle_bistro',
    accent: '#fb7185',
  },
];

export const VEHICLES: VehicleSpec[] = [
  {
    id: 'breeze_cabrio',
    name: 'Solstice Cabrio',
    category: 'Convertible',
    price: 0,
    maxSpeed: 30,
    acceleration: 20,
    handling: 2.8,
    length: 4.3,
    width: 1.9,
    defaultColor: '#06b6d4',
    seats: 2,
    description: 'Open-top tropical coastal cruiser included with every player.',
  },
  {
    id: 'solaris_gt',
    name: 'Valkyrie GT',
    category: 'Sports Car',
    price: 1400,
    maxSpeed: 38,
    acceleration: 26,
    handling: 3.1,
    length: 4.5,
    width: 2.0,
    defaultColor: '#ec4899',
    seats: 2,
    description: 'Aerodynamic mid-engine coupé tuned for the Racing District.',
  },
  {
    id: 'sovereign_s',
    name: 'Monarch S-Class',
    category: 'Luxury Sedan',
    price: 1100,
    maxSpeed: 29,
    acceleration: 18,
    handling: 2.4,
    length: 4.9,
    width: 2.0,
    defaultColor: '#e2e8f0',
    seats: 2,
    description: 'Executive evening saloon for smooth dates across Downtown.',
  },
  {
    id: 'volt_moto',
    name: 'Kestrel R-750',
    category: 'Motorcycle',
    price: 850,
    maxSpeed: 39,
    acceleration: 30,
    handling: 3.6,
    length: 2.3,
    width: 0.85,
    defaultColor: '#a855f7',
    seats: 2,
    description: 'Agile twin-wheel street bike built to weave through Ocean Boulevard.',
  },
  {
    id: 'atlas_suv',
    name: 'Horizon X-Cruiser',
    category: 'SUV',
    price: 950,
    maxSpeed: 27,
    acceleration: 17,
    handling: 2.2,
    length: 4.7,
    width: 2.15,
    defaultColor: '#f59e0b',
    seats: 2,
    description: 'Elevated coastal SUV with panoramic glass roof.',
  },
];

export interface MarketplaceItem {
  id: string;
  category: 'outfit' | 'vehicle' | 'emote' | 'apartment';
  name: string;
  price: number;
  description: string;
  accent: string;
}

export const MARKETPLACE_ITEMS: MarketplaceItem[] = [
  { id: 'resort_linen', category: 'outfit', name: 'Resort Linen Set', price: 0, description: 'Breezy coastal evening wear.', accent: '#38bdf8' },
  { id: 'neon_jacket', category: 'outfit', name: 'Neon Synth Jacket', price: 350, description: 'Reflective trim tailored for the Neon District.', accent: '#a855f7' },
  { id: 'evening_silk', category: 'outfit', name: 'Midnight Silk Ensemble', price: 480, description: 'Signature Romance District dinner attire.', accent: '#f472b6' },
  { id: 'street_hoodie', category: 'outfit', name: 'Bayfront Streetwear', price: 240, description: 'Relaxed racing & boardwalk look.', accent: '#22d3ee' },
  { id: 'yacht_blazer', category: 'outfit', name: 'Marina Riviera Blazer', price: 600, description: 'Tailored crisp harbor blazer.', accent: '#2dd4bf' },

  { id: 'volt_moto', category: 'vehicle', name: 'Kestrel R-750 Bike', price: 850, description: 'Agile neon sportbike.', accent: '#a855f7' },
  { id: 'atlas_suv', category: 'vehicle', name: 'Horizon X-Cruiser SUV', price: 950, description: 'Panoramic coastal SUV.', accent: '#f59e0b' },
  { id: 'sovereign_s', category: 'vehicle', name: 'Monarch S-Class Sedan', price: 1100, description: 'Refined luxury evening sedan.', accent: '#cbd5e1' },
  { id: 'solaris_gt', category: 'vehicle', name: 'Valkyrie GT Supercar', price: 1400, description: 'High-speed bayfront coupé.', accent: '#ec4899' },

  { id: 'wave', category: 'emote', name: 'Friendly Wave', price: 0, description: 'Warm greeting gesture.', accent: '#38bdf8' },
  { id: 'dance', category: 'emote', name: 'Club Mirage Groove', price: 180, description: 'Rhythmic dance loop for nightlife & dates.', accent: '#c084fc' },
  { id: 'heart', category: 'emote', name: 'Heart Spark', price: 220, description: 'Warm affection gesture.', accent: '#f472b6' },
  { id: 'cheer', category: 'emote', name: 'Celebration Toast', price: 150, description: 'Celebrate milestones together.', accent: '#fbbf24' },

  { id: 'marina_loft', category: 'apartment', name: 'Marina Waterfront Loft', price: 1800, description: 'Harbor-view private social sanctuary.', accent: '#2dd4bf' },
  { id: 'hills_villa', category: 'apartment', name: 'Luxury Hills Villa', price: 3200, description: 'Infinity pool hillside estate.', accent: '#fbbf24' },
];

export const DEFAULT_AVATAR: AvatarConfig = {
  gender: 'female',
  skinTone: '#d49a73',
  hairStyle: 'waves',
  hairColor: '#1f1a24',
  outfit: 'resort_linen',
  outfitColor: '#0ea5e9',
  accessory: 'none',
  facePreset: 'warm',
};

export interface BuildingCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
  color: string;
  neonAccent?: string;
  district: string;
  label?: string;
}

// Deterministic architectural layout for Vice City Bay
export const CITY_BUILDINGS: BuildingCollider[] = [
  // Downtown skyscrapers (NW quadrant)
  { x: -85, z: -95, halfW: 9, halfD: 9, height: 52, color: '#162033', neonAccent: '#22d3ee', district: 'downtown', label: 'Apex Spire' },
  { x: -58, z: -95, halfW: 8, halfD: 8, height: 42, color: '#1b263b', neonAccent: '#38bdf8', district: 'downtown' },
  { x: -112, z: -72, halfW: 8, halfD: 10, height: 46, color: '#141e30', neonAccent: '#818cf8', district: 'downtown' },
  { x: -85, z: -48, halfW: 8, halfD: 7, height: 34, color: '#1c2942', neonAccent: '#22d3ee', district: 'downtown', label: 'Skyline Tower' },
  { x: -56, z: -52, halfW: 7, halfD: 8, height: 38, color: '#1e293b', neonAccent: '#a855f7', district: 'downtown' },

  // Shopping Avenue (N-Central)
  { x: 18, z: -102, halfW: 9, halfD: 6, height: 14, color: '#1e2436', neonAccent: '#34d399', district: 'shopping', label: 'Atelier Mode' },
  { x: 46, z: -102, halfW: 9, halfD: 6, height: 12, color: '#20283d', neonAccent: '#22d3ee', district: 'shopping', label: 'Bay Customs' },
  { x: 18, z: -68, halfW: 8, halfD: 6, height: 11, color: '#242c42', neonAccent: '#f472b6', district: 'shopping' },
  { x: 48, z: -68, halfW: 8, halfD: 6, height: 13, color: '#1f283b', neonAccent: '#34d399', district: 'shopping' },

  // Ocean Boulevard Luxury Hotels (East coast strip, west of beach)
  { x: 76, z: -48, halfW: 8, halfD: 11, height: 28, color: '#283148', neonAccent: '#38bdf8', district: 'ocean_blvd', label: 'Grand Coral Hotel' },
  { x: 76, z: -12, halfW: 8, halfD: 11, height: 24, color: '#2b344d', neonAccent: '#f472b6', district: 'ocean_blvd', label: 'Palms Resort' },
  { x: 76, z: 24, halfW: 8, halfD: 10, height: 22, color: '#252e45', neonAccent: '#22d3ee', district: 'ocean_blvd' },

  // Romance District (Central-South)
  { x: -20, z: 32, halfW: 6, halfD: 5, height: 8, color: '#31253a', neonAccent: '#f472b6', district: 'romance', label: 'Starlight Café' },
  { x: -42, z: 54, halfW: 6, halfD: 5, height: 9, color: '#2d2236', neonAccent: '#fb7185', district: 'romance', label: 'Velvet Bistro' },
  { x: 6, z: 54, halfW: 6, halfD: 5, height: 10, color: '#2a2438', neonAccent: '#f472b6', district: 'romance' },

  // Neon District (SW)
  { x: -95, z: 58, halfW: 9, halfD: 8, height: 16, color: '#18142c', neonAccent: '#c084fc', district: 'neon', label: 'Club Mirage' },
  { x: -124, z: 68, halfW: 8, halfD: 8, height: 22, color: '#1a1632', neonAccent: '#ec4899', district: 'neon' },
  { x: -95, z: 96, halfW: 8, halfD: 7, height: 18, color: '#16132a', neonAccent: '#22d3ee', district: 'neon' },
  { x: -66, z: 86, halfW: 7, halfD: 7, height: 15, color: '#1c1836', neonAccent: '#a855f7', district: 'neon' },

  // Luxury Hills Villas (Far NW)
  { x: -135, z: -140, halfW: 9, halfD: 7, height: 9, color: '#2d3242', neonAccent: '#fbbf24', district: 'luxury_hills', label: 'Villa Aurelia' },
  { x: -102, z: -152, halfW: 9, halfD: 7, height: 10, color: '#2b3040', neonAccent: '#fbbf24', district: 'luxury_hills', label: 'Villa Sol' },
  { x: -148, z: -110, halfW: 8, halfD: 7, height: 8, color: '#2f3545', neonAccent: '#f59e0b', district: 'luxury_hills' },

  // Racing District Grandstand (South)
  { x: 25, z: 102, halfW: 16, halfD: 5, height: 9, color: '#1e2638', neonAccent: '#f97316', district: 'racing', label: 'Bayfront Pit' },
];

// Clearly marked Demo Environmental Background NPCs (NOT real human players)
export const DEMO_NPCS: DemoNpc[] = [
  {
    id: 'demo_npc_1',
    label: 'Barista Leo [Demo NPC]',
    district: 'Romance District',
    anchor: [-16, 0, 44],
    patrolRadius: 3.5,
    speed: 0.9,
    phase: 0.4,
    activity: 'cafe',
    avatar: {
      gender: 'male',
      skinTone: '#c6865c',
      hairStyle: 'pompadour',
      hairColor: '#2a1d17',
      outfit: 'resort_linen',
      outfitColor: '#f472b6',
      accessory: 'none',
      facePreset: 'warm',
    },
  },
  {
    id: 'demo_npc_2',
    label: 'DJ Maya [Demo NPC]',
    district: 'Neon District',
    anchor: [-95, 0, 74],
    patrolRadius: 2.5,
    speed: 1.4,
    phase: 1.2,
    activity: 'dance',
    avatar: {
      gender: 'female',
      skinTone: '#8d5524',
      hairStyle: 'afro',
      hairColor: '#1b1622',
      outfit: 'neon_jacket',
      outfitColor: '#a855f7',
      accessory: 'neon_visor',
      facePreset: 'playful',
    },
  },
  {
    id: 'demo_npc_3',
    label: 'Boardwalk Jogger [Demo NPC]',
    district: 'Ocean Boulevard',
    anchor: [106, 0, -25],
    patrolRadius: 12,
    speed: 1.8,
    phase: 2.1,
    activity: 'stroll',
    avatar: {
      gender: 'female',
      skinTone: '#e0ac8b',
      hairStyle: 'ponytail',
      hairColor: '#5c3c24',
      outfit: 'street_hoodie',
      outfitColor: '#38bdf8',
      accessory: 'aviators',
      facePreset: 'sharp',
    },
  },
  {
    id: 'demo_npc_4',
    label: 'Harbor Host [Demo NPC]',
    district: 'Marina',
    anchor: [122, 0, 86],
    patrolRadius: 4,
    speed: 0.8,
    phase: 3.5,
    activity: 'stroll',
    avatar: {
      gender: 'male',
      skinTone: '#f1c29d',
      hairStyle: 'fade',
      hairColor: '#3b2b20',
      outfit: 'yacht_blazer',
      outfitColor: '#2dd4bf',
      accessory: 'gold_chain',
      facePreset: 'warm',
    },
  },
];

export function resolveDistrictAt(x: number, z: number): DistrictDef {
  let closest = DISTRICTS[0];
  let bestDist = Infinity;
  for (const d of DISTRICTS) {
    const dx = x - d.center[0];
    const dz = z - d.center[2];
    const dist = Math.hypot(dx, dz);
    if (dist < bestDist) {
      bestDist = dist;
      closest = d;
    }
  }
  return closest;
}

export function resolveTerrainHeight(x: number, z: number): number {
  // Gentle elevation in Luxury Hills (NW corner)
  const dx = x - -130;
  const dz = z - -145;
  const dist = Math.hypot(dx, dz);
  if (dist < 65) {
    const factor = Math.max(0, 1 - dist / 65);
    return Math.pow(factor, 1.6) * 4.5;
  }
  return 0;
}
