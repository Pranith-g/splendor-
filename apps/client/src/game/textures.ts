import * as THREE from 'three';
import type { Card, Patron, Tier } from '@gemcrest/engine';
import { cardBackCanvas, cardFaceCanvas, patronCanvas } from '../art/cardArt';

const cache = new Map<string, THREE.Texture>();

function fromCanvas(key: string, make: () => HTMLCanvasElement): THREE.Texture {
  let t = cache.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(make());
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    t.needsUpdate = true;
    cache.set(key, t);
  }
  return t;
}

export const cardFaceTexture = (card: Card) => fromCanvas(`face:${card.id}`, () => cardFaceCanvas(card));
export const cardBackTexture = (tier: Tier) => fromCanvas(`back:${tier}`, () => cardBackCanvas(tier));
export const patronTexture = (p: Patron) => fromCanvas(`patron:${p.id}`, () => patronCanvas(p));

function noiseRand(seed: number) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

/** Walnut table top. */
export function woodTexture(): THREE.Texture {
  return fromCanvas('wood', () => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1024;
    const ctx = c.getContext('2d')!;
    const rand = noiseRand(12345);
    ctx.fillStyle = '#4a2c18';
    ctx.fillRect(0, 0, 1024, 1024);
    // planks
    const plank = 128;
    for (let p = 0; p < 1024 / plank; p++) {
      const base = 60 + rand() * 20;
      ctx.fillStyle = `hsl(24, 45%, ${base / 3.2}%)`;
      ctx.fillRect(0, p * plank, 1024, plank);
      for (let i = 0; i < 40; i++) {
        const y = p * plank + rand() * plank;
        ctx.strokeStyle = `rgba(${30 + rand() * 30}, ${15 + rand() * 15}, 5, ${0.15 + rand() * 0.25})`;
        ctx.lineWidth = 1 + rand() * 2.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= 1024; x += 64) ctx.lineTo(x, y + Math.sin(x / (80 + rand() * 60) + i) * (2 + rand() * 4));
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, p * plank, 1024, 3);
    }
    return c;
  });
}

/** Deep velvet play mat with a gilt border. */
export function matTexture(): THREE.Texture {
  return fromCanvas('mat', () => {
    const W = 1400;
    const H = 1160;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, '#5a1d2b');
    g.addColorStop(1, '#2a0c14');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const rand = noiseRand(777);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rand() * 0.025})`;
      ctx.fillRect(rand() * W, rand() * H, 2, 2);
    }
    ctx.strokeStyle = '#c99a3e';
    ctx.lineWidth = 10;
    ctx.strokeRect(22, 22, W - 44, H - 44);
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 44, W - 88, H - 88);
    // corner flourishes
    ctx.fillStyle = '#c99a3e';
    for (const [x, y] of [
      [44, 44],
      [W - 44, 44],
      [44, H - 44],
      [W - 44, H - 44],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  });
}
