import type { Gem, TokenColor } from '@gemcrest/engine';

export interface GemStyle {
  label: string;
  /** Main colour of the token and card tint. */
  base: string;
  /** Lighter highlight colour. */
  light: string;
  /** Darker rim colour. */
  dark: string;
  /** Text colour that reads on top of `base`. */
  ink: string;
}

export const GEM_STYLE: Record<TokenColor, GemStyle> = {
  ruby: { label: 'Ruby', base: '#b3263b', light: '#f0607a', dark: '#5e0f1d', ink: '#fff4ef' },
  sapphire: { label: 'Sapphire', base: '#1f4fa8', light: '#6b9cf2', dark: '#0d2556', ink: '#f2f6ff' },
  emerald: { label: 'Emerald', base: '#17865a', light: '#5fd39f', dark: '#0a4229', ink: '#effff6' },
  amethyst: { label: 'Amethyst', base: '#7a3aa8', light: '#c48ef0', dark: '#3a1658', ink: '#fbf2ff' },
  pearl: { label: 'Pearl', base: '#e9e2d0', light: '#ffffff', dark: '#a69c84', ink: '#2b2116' },
  gold: { label: 'Gold', base: '#d4a63a', light: '#ffe08a', dark: '#7a5a12', ink: '#2b1b05' },
};

export const GEM_ORDER: Gem[] = ['ruby', 'sapphire', 'emerald', 'amethyst', 'pearl'];
export const TOKEN_ORDER: TokenColor[] = [...GEM_ORDER, 'gold'];

export const TIER_STYLE: Record<1 | 2 | 3, { name: string; frame: string; frameLight: string; numeral: string }> = {
  1: { name: 'Mines', frame: '#8a5a2b', frameLight: '#c98d4f', numeral: 'I' },
  2: { name: 'Guilds', frame: '#7d8592', frameLight: '#d5dbe4', numeral: 'II' },
  3: { name: 'Palaces', frame: '#a8801f', frameLight: '#f3d27a', numeral: 'III' },
};
