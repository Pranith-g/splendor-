import { GEMS, type Card, type Gem, type Patron, type Tier, type TokenColor } from '@gemcrest/engine';
import { GEM_STYLE, TIER_STYLE } from '../theme';

/**
 * All Gemcrest artwork is drawn procedurally at runtime on canvases:
 * no image files, and nothing taken from any other game.
 */

export const CARD_W = 320;
export const CARD_H = 448;
const DISPLAY = '"Cinzel", "Trajan Pro", Georgia, serif';
const BODY = '"EB Garamond", Garamond, Georgia, serif';

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seeded(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A cut gemstone seen from the side: table, crown facets and pavilion. */
export function drawGem(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: TokenColor) {
  const s = GEM_STYLE[color];
  const top = cy - r * 0.62;
  const girdle = cy - r * 0.1;
  const bottom = cy + r * 0.95;
  const w = r;
  const tw = r * 0.5;
  ctx.save();
  ctx.lineJoin = 'round';
  // pavilion
  ctx.beginPath();
  ctx.moveTo(cx - w, girdle);
  ctx.lineTo(cx + w, girdle);
  ctx.lineTo(cx, bottom);
  ctx.closePath();
  ctx.fillStyle = s.base;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx, girdle);
  ctx.lineTo(cx + w, girdle);
  ctx.lineTo(cx, bottom);
  ctx.closePath();
  ctx.fillStyle = s.dark;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  // crown
  ctx.beginPath();
  ctx.moveTo(cx - tw, top);
  ctx.lineTo(cx + tw, top);
  ctx.lineTo(cx + w, girdle);
  ctx.lineTo(cx - w, girdle);
  ctx.closePath();
  ctx.fillStyle = s.light;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - tw * 0.4, top);
  ctx.lineTo(cx + tw * 0.4, top);
  ctx.lineTo(cx + tw * 0.7, girdle);
  ctx.lineTo(cx - tw * 0.7, girdle);
  ctx.closePath();
  ctx.fillStyle = s.base;
  ctx.globalAlpha = 0.5;
  ctx.fill();
  ctx.globalAlpha = 1;
  // outline + sparkle
  ctx.beginPath();
  ctx.moveTo(cx - tw, top);
  ctx.lineTo(cx + tw, top);
  ctx.lineTo(cx + w, girdle);
  ctx.lineTo(cx, bottom);
  ctx.lineTo(cx - w, girdle);
  ctx.closePath();
  ctx.strokeStyle = s.dark;
  ctx.lineWidth = Math.max(1.5, r * 0.08);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - w, girdle);
  ctx.lineTo(cx + w, girdle);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(cx - tw * 0.45, top + r * 0.18, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function parchment(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#f4e7c8');
  g.addColorStop(1, '#e3cfa3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const rand = seeded(seed);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(120, 80, 30, ${rand() * 0.05})`;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, rand() * 18 + 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function sceneSky(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gem: Gem, rand: () => number) {
  const s = GEM_STYLE[gem];
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#f8edd2');
  g.addColorStop(1, s.light);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = s.base;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  // sun
  ctx.fillStyle = 'rgba(255, 236, 170, 0.9)';
  ctx.beginPath();
  ctx.arc(x + w * (0.2 + rand() * 0.6), y + h * (0.18 + rand() * 0.15), 16 + rand() * 10, 0, Math.PI * 2);
  ctx.fill();
}

function drawMine(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gem: Gem, rand: () => number) {
  sceneSky(ctx, x, y, w, h, gem, rand);
  const s = GEM_STYLE[gem];
  const ground = y + h * 0.72;
  // mountains
  const peaks = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < peaks; i++) {
    const px = x + (w / peaks) * (i + 0.5) + (rand() - 0.5) * 30;
    const ph = h * (0.35 + rand() * 0.3);
    ctx.fillStyle = i % 2 ? '#7b6a55' : '#8f7c63';
    ctx.beginPath();
    ctx.moveTo(px - w * 0.45, ground);
    ctx.lineTo(px, ground - ph);
    ctx.lineTo(px + w * 0.45, ground);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(px - 18, ground - ph + 22);
    ctx.lineTo(px, ground - ph);
    ctx.lineTo(px + 18, ground - ph + 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#5d4a33';
  ctx.fillRect(x, ground, w, h - (ground - y));
  // mine entrance
  const mx = x + w * (0.3 + rand() * 0.4);
  ctx.fillStyle = '#20150c';
  ctx.beginPath();
  ctx.moveTo(mx - 26, ground);
  ctx.lineTo(mx - 26, ground - 30);
  ctx.arc(mx, ground - 30, 26, Math.PI, 0);
  ctx.lineTo(mx + 26, ground);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#9b6b3a';
  ctx.lineWidth = 6;
  ctx.stroke();
  // crystals poking out of the ground
  for (let i = 0; i < 5; i++) {
    const cx = x + 20 + rand() * (w - 40);
    const cy = ground + 10 + rand() * (h - (ground - y) - 20);
    const r = 6 + rand() * 7;
    ctx.fillStyle = i % 2 ? s.base : s.light;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.6);
    ctx.lineTo(cx + r * 0.7, cy);
    ctx.lineTo(cx, cy + r * 0.4);
    ctx.lineTo(cx - r * 0.7, cy);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGuild(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gem: Gem, rand: () => number) {
  sceneSky(ctx, x, y, w, h, gem, rand);
  const s = GEM_STYLE[gem];
  const ground = y + h * 0.82;
  ctx.fillStyle = '#a99677';
  ctx.fillRect(x, ground, w, h - (ground - y));
  // building
  const bx = x + w * 0.12;
  const bw = w * 0.76;
  const bh = h * (0.5 + rand() * 0.12);
  ctx.fillStyle = '#d9c39a';
  ctx.fillRect(bx, ground - bh, bw, bh);
  ctx.fillStyle = '#b5523a';
  ctx.beginPath();
  ctx.moveTo(bx - 10, ground - bh);
  ctx.lineTo(bx + bw / 2, ground - bh - 34);
  ctx.lineTo(bx + bw + 10, ground - bh);
  ctx.closePath();
  ctx.fill();
  // arcade of arches
  const arches = 4;
  const aw = bw / arches;
  for (let i = 0; i < arches; i++) {
    const ax = bx + aw * i + aw / 2;
    ctx.fillStyle = '#3a2a1b';
    ctx.beginPath();
    ctx.moveTo(ax - aw * 0.32, ground);
    ctx.lineTo(ax - aw * 0.32, ground - bh * 0.42);
    ctx.arc(ax, ground - bh * 0.42, aw * 0.32, Math.PI, 0);
    ctx.lineTo(ax + aw * 0.32, ground);
    ctx.closePath();
    ctx.fill();
    // upper windows
    ctx.fillStyle = '#4a3523';
    ctx.fillRect(ax - 6, ground - bh * 0.85, 12, 18);
  }
  // guild banners in the bonus colour
  for (const fx of [bx + 8, bx + bw - 24]) {
    ctx.fillStyle = s.base;
    ctx.beginPath();
    ctx.moveTo(fx, ground - bh + 6);
    ctx.lineTo(fx + 16, ground - bh + 6);
    ctx.lineTo(fx + 16, ground - bh + 50);
    ctx.lineTo(fx + 8, ground - bh + 42);
    ctx.lineTo(fx, ground - bh + 50);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPalace(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gem: Gem, rand: () => number) {
  sceneSky(ctx, x, y, w, h, gem, rand);
  const s = GEM_STYLE[gem];
  const ground = y + h * 0.84;
  ctx.fillStyle = '#7f9a5a';
  ctx.fillRect(x, ground, w, h - (ground - y));
  const cx = x + w / 2;
  // side towers
  for (const tx of [x + w * 0.14, x + w * 0.86]) {
    const th = h * (0.55 + rand() * 0.1);
    ctx.fillStyle = '#e6d6b4';
    ctx.fillRect(tx - 13, ground - th, 26, th);
    ctx.fillStyle = s.dark;
    ctx.beginPath();
    ctx.moveTo(tx - 17, ground - th);
    ctx.lineTo(tx, ground - th - 26);
    ctx.lineTo(tx + 17, ground - th);
    ctx.closePath();
    ctx.fill();
  }
  // main body
  const bw = w * 0.56;
  const bh = h * 0.38;
  ctx.fillStyle = '#efe2c4';
  ctx.fillRect(cx - bw / 2, ground - bh, bw, bh);
  // dome
  const dr = bw * 0.3;
  const domeGrad = ctx.createLinearGradient(cx - dr, 0, cx + dr, 0);
  domeGrad.addColorStop(0, s.light);
  domeGrad.addColorStop(1, s.dark);
  ctx.fillStyle = domeGrad;
  ctx.beginPath();
  ctx.arc(cx, ground - bh, dr, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f3d27a';
  ctx.fillRect(cx - 2, ground - bh - dr - 16, 4, 16);
  ctx.beginPath();
  ctx.arc(cx, ground - bh - dr - 18, 5, 0, Math.PI * 2);
  ctx.fill();
  // columns
  ctx.fillStyle = '#d7c6a2';
  for (let i = 0; i < 6; i++) {
    const colX = cx - bw / 2 + 10 + (i * (bw - 20)) / 5;
    ctx.fillRect(colX - 3, ground - bh + 12, 6, bh - 12);
  }
  ctx.fillStyle = '#3a2a1b';
  ctx.fillRect(cx - 9, ground - 30, 18, 30);
}

function pip(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: TokenColor, n: number) {
  const s = GEM_STYLE[color];
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = s.base;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = s.dark;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = `700 ${Math.round(r * 1.45)}px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, r * 0.16);
  ctx.strokeStyle = s.ink.startsWith('#f') ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.7)';
  ctx.strokeText(String(n), cx, cy + 2);
  ctx.fillStyle = s.ink;
  ctx.fillText(String(n), cx, cy + 2);
}

/** Art is drawn in a 320-wide coordinate space but rendered at 2x so text stays sharp up close. */
const RES = 2;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w * RES;
  c.height = h * RES;
  const ctx = c.getContext('2d')!;
  ctx.scale(RES, RES);
  return [c, ctx];
}

const faceCache = new Map<string, HTMLCanvasElement>();

export function cardFaceCanvas(card: Card): HTMLCanvasElement {
  const hit = faceCache.get(card.id);
  if (hit) return hit;
  const [c, ctx] = makeCanvas(CARD_W, CARD_H);
  const tier = TIER_STYLE[card.tier];
  const s = GEM_STYLE[card.bonus];
  const rand = seeded(hash(card.id));

  ctx.save();
  roundRect(ctx, 0, 0, CARD_W, CARD_H, 22);
  ctx.clip();
  parchment(ctx, CARD_W, CARD_H, hash(card.id + 'p'));

  // illustration fills everything under the header
  const HEADER = 96;
  const ix = 18;
  const iy = HEADER + 6;
  const iw = CARD_W - 36;
  const ih = CARD_H - iy - 18;
  ctx.save();
  roundRect(ctx, ix, iy, iw, ih, 10);
  ctx.clip();
  if (card.tier === 1) drawMine(ctx, ix, iy, iw, ih, card.bonus, rand);
  else if (card.tier === 2) drawGuild(ctx, ix, iy, iw, ih, card.bonus, rand);
  else drawPalace(ctx, ix, iy, iw, ih, card.bonus, rand);
  ctx.restore();
  roundRect(ctx, ix, iy, iw, ih, 10);
  ctx.strokeStyle = tier.frame;
  ctx.lineWidth = 3;
  ctx.stroke();

  // header band: big prestige number on the left, the bonus gem on the right
  const band = ctx.createLinearGradient(0, 0, 0, HEADER);
  band.addColorStop(0, s.base);
  band.addColorStop(1, s.dark);
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, CARD_W, HEADER);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(0, 0, CARD_W, 4);
  if (card.points > 0) {
    ctx.font = `700 84px ${DISPLAY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(20,10,4,0.75)';
    ctx.strokeText(String(card.points), 26, 54);
    ctx.fillStyle = '#fff6df';
    ctx.fillText(String(card.points), 26, 54);
  }
  drawGem(ctx, CARD_W - 54, 48, 34, card.bonus);

  // cost: large chips in a 2-wide grid at the bottom left, readable from across the table
  const costs = GEMS.filter((g) => card.cost[g] > 0);
  const r = 50;
  const gap = 8;
  const cols = Math.min(2, costs.length);
  const rows = Math.ceil(costs.length / 2);
  const pad = 7;
  const gridW = cols * r * 2 + (cols - 1) * gap;
  const gridH = rows * r * 2 + (rows - 1) * gap;
  const gx = ix + 4 + pad;
  const gy = CARD_H - 24 - pad - gridH;
  roundRect(ctx, gx - pad, gy - pad, gridW + pad * 2, gridH + pad * 2, r + pad);
  ctx.fillStyle = 'rgba(250,240,215,0.88)';
  ctx.fill();
  ctx.strokeStyle = tier.frame;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  costs.forEach((g, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    pip(ctx, gx + r + col * (r * 2 + gap), gy + r + row * (r * 2 + gap), r, g, card.cost[g]);
  });
  ctx.restore();

  // frame
  roundRect(ctx, 4, 4, CARD_W - 8, CARD_H - 8, 19);
  ctx.strokeStyle = tier.frame;
  ctx.lineWidth = 8;
  ctx.stroke();
  roundRect(ctx, 11, 11, CARD_W - 22, CARD_H - 22, 14);
  ctx.strokeStyle = tier.frameLight;
  ctx.lineWidth = 2;
  ctx.stroke();

  faceCache.set(card.id, c);
  return c;
}

const backCache = new Map<number, HTMLCanvasElement>();

export function cardBackCanvas(tierNum: Tier): HTMLCanvasElement {
  const hit = backCache.get(tierNum);
  if (hit) return hit;
  const [c, ctx] = makeCanvas(CARD_W, CARD_H);
  const tier = TIER_STYLE[tierNum];
  const bg = { 1: ['#3f2614', '#6b4122'], 2: ['#25303f', '#46576d'], 3: ['#3a1424', '#6e2a43'] }[tierNum];
  ctx.save();
  roundRect(ctx, 0, 0, CARD_W, CARD_H, 22);
  ctx.clip();
  const g = ctx.createRadialGradient(CARD_W / 2, CARD_H / 2, 20, CARD_W / 2, CARD_H / 2, CARD_H * 0.7);
  g.addColorStop(0, bg[1]);
  g.addColorStop(1, bg[0]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  // lattice pattern
  ctx.strokeStyle = tier.frameLight;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 2;
  for (let i = -CARD_H; i < CARD_W + CARD_H; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + CARD_H, CARD_H);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, CARD_H);
    ctx.lineTo(i + CARD_H, 0);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // medallion
  ctx.beginPath();
  ctx.arc(CARD_W / 2, CARD_H / 2 - 10, 78, 0, Math.PI * 2);
  ctx.fillStyle = bg[0];
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = tier.frameLight;
  ctx.stroke();
  ctx.fillStyle = tier.frameLight;
  ctx.font = `700 64px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tier.numeral, CARD_W / 2, CARD_H / 2 - 8);
  ctx.font = `700 26px ${DISPLAY}`;
  ctx.fillText('GEMCREST', CARD_W / 2, CARD_H - 70);
  ctx.font = `500 20px ${BODY}`;
  ctx.fillText(tier.name, CARD_W / 2, CARD_H - 42);
  ctx.restore();
  roundRect(ctx, 4, 4, CARD_W - 8, CARD_H - 8, 19);
  ctx.strokeStyle = tier.frame;
  ctx.lineWidth = 8;
  ctx.stroke();
  backCache.set(tierNum, c);
  return c;
}

export const PATRON_SIZE = 320;
const patronCache = new Map<string, HTMLCanvasElement>();

export function patronCanvas(patron: Patron): HTMLCanvasElement {
  const hit = patronCache.get(patron.id);
  if (hit) return hit;
  const S = PATRON_SIZE;
  const [c, ctx] = makeCanvas(S, S);
  const rand = seeded(hash(patron.id));
  const reqs = GEMS.filter((g) => patron.req[g] > 0);
  const main = GEM_STYLE[reqs[0]];

  ctx.save();
  roundRect(ctx, 0, 0, S, S, 24);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#4a2a1a');
  g.addColorStop(1, '#22140c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // portrait niche
  const nx = 112;
  const ny = 26;
  const nw = 186;
  const nh = 268;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(nx, ny + nh);
  ctx.lineTo(nx, ny + nw / 2);
  ctx.arc(nx + nw / 2, ny + nw / 2, nw / 2, Math.PI, 0);
  ctx.lineTo(nx + nw, ny + nh);
  ctx.closePath();
  ctx.clip();
  const ng = ctx.createLinearGradient(0, ny, 0, ny + nh);
  ng.addColorStop(0, main.light);
  ng.addColorStop(1, main.dark);
  ctx.fillStyle = ng;
  ctx.fillRect(nx, ny, nw, nh);
  // figure: shoulders, robe, head, headwear
  const cx = nx + nw / 2;
  const robe = ['#5b1a24', '#1f2f5a', '#204a32', '#4a2163', '#5a4a2a'][Math.floor(rand() * 5)];
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(cx - 90, ny + nh);
  ctx.quadraticCurveTo(cx - 80, ny + 170, cx, ny + 160);
  ctx.quadraticCurveTo(cx + 80, ny + 170, cx + 90, ny + nh);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f3e3c3';
  ctx.beginPath();
  ctx.moveTo(cx - 22, ny + 165);
  ctx.lineTo(cx, ny + 200);
  ctx.lineTo(cx + 22, ny + 165);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e5b98f';
  ctx.beginPath();
  ctx.ellipse(cx, ny + 120, 34, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  const hat = Math.floor(rand() * 3);
  ctx.fillStyle = hat === 0 ? '#2a1a12' : hat === 1 ? '#a8263b' : '#f3d27a';
  if (hat === 0) {
    ctx.beginPath();
    ctx.ellipse(cx, ny + 84, 52, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 30, ny + 52, 60, 32);
  } else if (hat === 1) {
    ctx.beginPath();
    ctx.ellipse(cx, ny + 86, 44, 26, 0, Math.PI, 0);
    ctx.fill();
  } else {
    // circlet
    ctx.fillRect(cx - 34, ny + 82, 68, 8);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 14 - 5, ny + 82);
      ctx.lineTo(cx + i * 14, ny + 66);
      ctx.lineTo(cx + i * 14 + 5, ny + 82);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#c99a3e';
  ctx.beginPath();
  ctx.moveTo(nx, ny + nh);
  ctx.lineTo(nx, ny + nw / 2);
  ctx.arc(nx + nw / 2, ny + nw / 2, nw / 2, Math.PI, 0);
  ctx.lineTo(nx + nw, ny + nh);
  ctx.stroke();

  // points
  ctx.font = `700 64px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3d27a';
  ctx.fillText(String(patron.points), 54, 62);

  // requirements as little card shapes
  const rh = 58;
  const rgap = 8;
  let ry = S - 22 - reqs.length * rh - (reqs.length - 1) * rgap;
  for (const gem of reqs) {
    const s = GEM_STYLE[gem];
    roundRect(ctx, 20, ry, 74, rh, 8);
    ctx.fillStyle = s.base;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = s.dark;
    ctx.stroke();
    ctx.font = `700 46px ${DISPLAY}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = s.ink.startsWith('#f') ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.7)';
    ctx.strokeText(String(patron.req[gem]), 57, ry + rh / 2 + 2);
    ctx.fillStyle = s.ink;
    ctx.fillText(String(patron.req[gem]), 57, ry + rh / 2 + 2);
    ry += rh + rgap;
  }
  ctx.restore();
  roundRect(ctx, 4, 4, S - 8, S - 8, 21);
  ctx.strokeStyle = '#c99a3e';
  ctx.lineWidth = 8;
  ctx.stroke();
  patronCache.set(patron.id, c);
  return c;
}

const urlCache = new Map<HTMLCanvasElement, string>();
export function canvasUrl(c: HTMLCanvasElement): string {
  let url = urlCache.get(c);
  if (!url) {
    url = c.toDataURL('image/png');
    urlCache.set(c, url);
  }
  return url;
}

/** Canvases are drawn once; call after web fonts have loaded so text uses them. */
export async function loadArtFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  try {
    await Promise.all([
      document.fonts.load(`700 40px ${DISPLAY}`),
      document.fonts.load(`600 22px ${BODY}`),
      document.fonts.load(`500 20px ${BODY}`),
    ]);
  } catch {
    /* fall back to system serif */
  }
}
