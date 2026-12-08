/**
 * Whether the player asked their system for reduced motion. Read inside animation loops, so it is
 * a plain getter kept up to date by a media-query listener rather than React state.
 */
const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
let reduced = query?.matches ?? false;
query?.addEventListener('change', (e) => (reduced = e.matches));

export function prefersReducedMotion(): boolean {
  return reduced;
}
