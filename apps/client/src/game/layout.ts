import type { Gem, Tier, TokenColor } from '@gemcrest/engine';
import { GEM_ORDER, TOKEN_ORDER } from '../theme';

/** World-space layout of the 3D table. Units are arbitrary (a card is 1.3 wide). */
export type Vec3 = [number, number, number];

export const CARD_W = 1.3;
export const CARD_H = 1.82;
export const CARD_T = 0.03;
export const CHIP_R = 0.4;
export const CHIP_H = 0.11;
export const PATRON_S = 1.5;

const COL_X = [-3.4, -1.7, 0, 1.7, 3.4];
const ROW_Z: Record<Tier, number> = { 3: -2.65, 2: -0.45, 1: 1.75 };

export const deckPos = (tier: Tier): Vec3 => [COL_X[0] - 0.2, 0, ROW_Z[tier]];
export const marketPos = (tier: Tier, slot: number): Vec3 => [COL_X[slot + 1], 0, ROW_Z[tier]];

export function patronPos(index: number, count: number): Vec3 {
  const spacing = 1.75;
  return [(index - (count - 1) / 2) * spacing + 0.4, 0, -5.05];
}

export const bankPos = (color: TokenColor): Vec3 => [5.75, 0, -4.35 + TOKEN_ORDER.indexOf(color) * 1.17];

/**
 * A player's area. Your own area sits in front of the camera at full size; opponents sit
 * along the far edge, scaled down. Everything faces the camera so it reads naturally.
 */
export interface Area {
  origin: Vec3;
  scale: number;
  isYou: boolean;
}

export function areaFor(seatIndexFromYou: number, opponents: number): Area {
  if (seatIndexFromYou === 0) return { origin: [0, 0, 3.85], scale: 1, isYou: true };
  const xs = opponents === 1 ? [0] : opponents === 2 ? [-4.4, 4.4] : [-6.4, 0, 6.4];
  return { origin: [xs[seatIndexFromYou - 1] ?? 0, 0, -7.75], scale: 0.58, isYou: false };
}

function at(area: Area, x: number, z: number): Vec3 {
  return [area.origin[0] + x * area.scale, area.origin[1], area.origin[2] + z * area.scale];
}

export function areaTokenPos(area: Area, color: TokenColor): Vec3 {
  const i = TOKEN_ORDER.indexOf(color);
  return area.isYou ? at(area, -3.4 + i * 1.0, 0) : at(area, -2.9 + i * 1.0, 1.15);
}

/**
 * Position of the n-th of `count` purchased cards of a colour. Cards fan towards the viewer,
 * squeezing together when a stack grows so it never runs off the table.
 */
export function areaCardPos(area: Area, gem: Gem, n: number, count = n + 1): Vec3 {
  const i = GEM_ORDER.indexOf(gem);
  const fan = Math.min(0.27, 1.0 / Math.max(1, count - 1));
  return area.isYou ? at(area, -3.4 + i * 1.7, 1.25 + n * fan) : at(area, -3.4 + i * 1.7, -1.35 + n * fan);
}

export function areaReservedPos(area: Area, index: number): Vec3 {
  return area.isYou ? at(area, 5.55 + index * 1.45, 0.8) : at(area, 5.2 + index * 0.75, -0.3);
}

export function areaPatronPos(area: Area, index: number): Vec3 {
  return area.isYou ? at(area, -5.75, 0.3 + index * 0.55) : at(area, -5.2, -0.9 + index * 0.55);
}

export function areaLabelPos(area: Area): Vec3 {
  return area.isYou ? at(area, -5.4, -0.75) : at(area, 0, -2.6);
}
