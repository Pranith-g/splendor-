import type { TokenColor } from '@gemcrest/engine';
import { GEM_STYLE } from '../theme';

/** Small vector gem used in the UI (matches the canvas card art). */
export function GemMark({ size = 20, color = 'ruby' as TokenColor }: { size?: number; color?: TokenColor }) {
  const s = GEM_STYLE[color];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M12 9 H28 L37 17 L20 37 L3 17 Z" fill={s.base} stroke={s.dark} strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 9 H28 L37 17 H3 Z" fill={s.light} />
      <path d="M16 9 H24 L26 17 H14 Z" fill={s.base} opacity="0.5" />
      <path d="M20 17 L37 17 L20 37 Z" fill={s.dark} opacity="0.45" />
      <circle cx="14" cy="12.5" r="1.6" fill="#fff" opacity="0.9" />
    </svg>
  );
}

/** A round token chip with a count, for HUD panels. */
export function Chip({ color, n, size = 26, dim = false }: { color: TokenColor; n: number | string; size?: number; dim?: boolean }) {
  const s = GEM_STYLE[color];
  return (
    <span
      className="chip"
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 35% 30%, ${s.light}, ${s.base} 55%, ${s.dark})`,
        color: s.ink,
        opacity: dim ? 0.35 : 1,
        fontSize: size * 0.5,
      }}
      title={s.label}
    >
      {n}
    </span>
  );
}
