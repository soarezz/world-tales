import type { RegionId, ResourceDefinition, ResourceId } from './types';

/**
 * Guia de Arte Oficial — Ilha Bruma (Etapa 1+)
 * Referência única de cores para cenário 3D, personagens, criaturas e interface.
 * Direção de arte: cores vivas e suaves, formas arredondadas, iluminação quente e clima acolhedor.
 */
export const ART_PALETTE = {
  // Base natural
  grassSun: '#4fa545',
  grassLush: '#3a863a',
  grassHighlight: '#6fbe4f',
  sandWarm: '#e0bf7a',
  sandWet: '#b7975f',
  pathSoil: '#b88e5a',
  cliffStone: '#737982',
  cliffMoss: '#52734d',
  waterShallow: '#1f9cb0',
  waterDeep: '#125673',
  waterFoam: '#e4f7fa',

  // Flora & props
  trunkWarm: '#6b4228',
  trunkLight: '#855536',
  pineDark: '#235a43',
  pineMid: '#2f7551',
  canopyWarm: '#4a9a3d',
  canopyGold: '#76b03e',
  blossomPink: '#e97f9a',
  flowerSun: '#ffc636',
  flowerSky: '#53bce8',
  flowerWhite: '#fff5df',

  // Personagem Explorador
  heroCloak: '#228d8a',
  heroCloakDark: '#176266',
  heroScarf: '#f9e8c3',
  heroHair: '#b85334',
  heroSkin: '#efc19e',
  heroLeather: '#593924',
  heroGold: '#eab035',

  // Ruínas & Santuário
  ruinStone: '#9e9788',
  ruinCarved: '#c4baa2',
  ruinRune: '#40e6d2',
  lanternGlow: '#ffbe4a',

  // Interface Pergaminho
  uiParchment: '#fbf4e4',
  uiParchmentDeep: '#efe2c6',
  uiInk: '#3b312b',
  uiInkSoft: '#6e5a4b',
  uiBorder: '#8e6d4e',
  uiGold: '#e8a838',
  uiTeal: '#2f9e9b',
} as const;

export const REGION_META: Record<RegionId, { label: string; accent: string }> = {
  bosque: { label: 'Bosque Brisa', accent: '#58b358' },
  praia: { label: 'Praia das Conchas', accent: '#3cc1c6' },
  ruinas: { label: 'Ruínas do Sol', accent: '#e2a944' },
  pico: { label: 'Pico da Bruma', accent: '#7e8ec9' },
};

export const KEY_DEFS = {
  chave_solar: {
    id: 'chave_solar' as const,
    name: 'Chave Solar',
    description: 'Relíquia antiga encontrada na Praia das Conchas. Abre o Portão do Pico da Bruma.',
    accentColor: '#f2be42',
    region: 'praia' as const,
  },
} as const;

export const RESOURCE_DEFS: Record<ResourceId, ResourceDefinition> = {
  madeira: {
    id: 'madeira',
    name: 'Madeira Firme',
    shortName: 'Madeira',
    description: 'Troncos macios e aromáticos caídos perto das árvores do bosque.',
    accentColor: '#b57b4a',
    respawnSeconds: 22,
    rarity: 'comum',
    category: 'Material',
  },
  pedra: {
    id: 'pedra',
    name: 'Pedra Lisa',
    shortName: 'Pedra',
    description: 'Seixos arredondados e resistentes, perfeitos para futuras construções.',
    accentColor: '#8d9aa6',
    respawnSeconds: 24,
    rarity: 'comum',
    category: 'Material',
  },
  fruta_brilha: {
    id: 'fruta_brilha',
    name: 'Fruta-Brilha',
    shortName: 'Fruta',
    description: 'Frutinha doce e alaranjada que guarda calor solar dentro da casca.',
    accentColor: '#f27f3d',
    respawnSeconds: 18,
    rarity: 'comum',
    category: 'Alimento',
  },
  cristal_bruma: {
    id: 'cristal_bruma',
    name: 'Cristal de Bruma',
    shortName: 'Cristal',
    description: 'Fragmento luminoso encontrado perto das ruínas antigas da ilha.',
    accentColor: '#48d6cf',
    respawnSeconds: 32,
    rarity: 'raro',
    category: 'Energia',
  },
  flor_solar: {
    id: 'flor_solar',
    name: 'Flor Solar',
    shortName: 'Flor',
    description: 'Pétalas douradas que desabrocham com o vento quente da ilha.',
    accentColor: '#f2c144',
    respawnSeconds: 20,
    rarity: 'incomum',
    category: 'Energia',
  },
};

export const RESOURCE_ORDER: ResourceId[] = [
  'madeira',
  'pedra',
  'fruta_brilha',
  'flor_solar',
  'cristal_bruma',
];

export interface LightingKeyframe {
  t: number; // 0..1 ao longo do dia (0.25 = nascer do sol, 0.5 = meio-dia, 0.75 = pôr do sol, 0/1 = meia-noite)
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  exposure: number;
  ambientStars: number;
}

export type WeatherKind = 'sol' | 'brisa' | 'nevoa' | 'garoa';

export const WEATHER_META: Record<
  WeatherKind,
  { label: string; fogMult: number; sunMult: number; windMult: number; fogTint: string; tintStrength: number }
> = {
  sol: {
    label: 'Sol Radiante',
    fogMult: 1.0,
    sunMult: 1.06,
    windMult: 1.0,
    fogTint: '#c8ecfa',
    tintStrength: 0.0,
  },
  brisa: {
    label: 'Brisa Dourada',
    fogMult: 0.92,
    sunMult: 0.98,
    windMult: 1.65,
    fogTint: '#ffe3b3',
    tintStrength: 0.16,
  },
  nevoa: {
    label: 'Névoa Mística',
    fogMult: 0.72,
    sunMult: 0.84,
    windMult: 0.85,
    fogTint: '#cbe0e6',
    tintStrength: 0.34,
  },
  garoa: {
    label: 'Garoa Serena',
    fogMult: 0.66,
    sunMult: 0.72,
    windMult: 1.45,
    fogTint: '#8da9c4',
    tintStrength: 0.44,
  },
};

export const DAY_NIGHT_KEYFRAMES: LightingKeyframe[] = [
  {
    t: 0.0,
    skyTop: '#0b1838',
    skyHorizon: '#234273',
    fogColor: '#1a3259',
    sunColor: '#9fc7ff',
    sunIntensity: 0.78,
    hemiSky: '#4e72b5',
    hemiGround: '#1a2735',
    hemiIntensity: 0.62,
    exposure: 0.98,
    ambientStars: 1.0,
  },
  {
    t: 0.22,
    skyTop: '#26468a',
    skyHorizon: '#f29f74',
    fogColor: '#e2a384',
    sunColor: '#ffbe7d',
    sunIntensity: 1.55,
    hemiSky: '#98a4de',
    hemiGround: '#544236',
    hemiIntensity: 0.68,
    exposure: 1.0,
    ambientStars: 0.32,
  },
  {
    t: 0.34,
    skyTop: '#1c6bd1',
    skyHorizon: '#a4e1fa',
    fogColor: '#a6dcf2',
    sunColor: '#fff0cf',
    sunIntensity: 1.82,
    hemiSky: '#7acbf9',
    hemiGround: '#4a6b35',
    hemiIntensity: 0.72,
    exposure: 1.02,
    ambientStars: 0.0,
  },
  {
    t: 0.55,
    skyTop: '#1863c9',
    skyHorizon: '#98d9f8',
    fogColor: '#9ed5ef',
    sunColor: '#fff4d9',
    sunIntensity: 1.9,
    hemiSky: '#82cffb',
    hemiGround: '#496a33',
    hemiIntensity: 0.74,
    exposure: 1.02,
    ambientStars: 0.0,
  },
  {
    t: 0.72,
    skyTop: '#3e428c',
    skyHorizon: '#f78e4d',
    fogColor: '#e39062',
    sunColor: '#ffb15c',
    sunIntensity: 1.75,
    hemiSky: '#eba080',
    hemiGround: '#4c382c',
    hemiIntensity: 0.68,
    exposure: 1.02,
    ambientStars: 0.16,
  },
  {
    t: 0.84,
    skyTop: '#162452',
    skyHorizon: '#5f4d87',
    fogColor: '#3f3d6c',
    sunColor: '#a8c8ff',
    sunIntensity: 0.92,
    hemiSky: '#586db0',
    hemiGround: '#202636',
    hemiIntensity: 0.62,
    exposure: 0.98,
    ambientStars: 0.85,
  },
  {
    t: 1.0,
    skyTop: '#0b1838',
    skyHorizon: '#234273',
    fogColor: '#1a3259',
    sunColor: '#9fc7ff',
    sunIntensity: 0.78,
    hemiSky: '#4e72b5',
    hemiGround: '#1a2735',
    hemiIntensity: 0.62,
    exposure: 0.98,
    ambientStars: 1.0,
  },
];

