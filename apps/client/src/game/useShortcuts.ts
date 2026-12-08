import { useEffect } from 'react';
import { validateAction, type Action } from '@gemcrest/engine';
import { useStore } from '../store';
import { GEM_ORDER } from '../theme';

/** Keys that pick gems: 1 ruby, 2 sapphire, 3 emerald, 4 amethyst, 5 pearl. */
export const GEM_KEYS = ['1', '2', '3', '4', '5'] as const;

/**
 * Keyboard play for your turn: number keys pick gems, Enter takes the picked gems, Esc cancels the
 * pick or the selected card. (V, which switches the view, lives with the view toggle.)
 */
export function useShortcuts() {
  useEffect(() => {
    let sending = false;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

      const st = useStore.getState();
      const view = st.view;
      const youId = st.room?.youId;
      if (!view || !youId) return;

      if (e.key === 'Escape') {
        if (st.selected || st.picked.length) {
          st.select(null);
          st.clearPick();
        }
        return;
      }

      const myTurn = view.phase === 'turn' && view.players[view.current]?.id === youId;
      if (!myTurn) return;

      const i = GEM_KEYS.indexOf(e.key as (typeof GEM_KEYS)[number]);
      if (i >= 0) {
        st.pick(GEM_ORDER[i]);
        return;
      }

      // Enter on a focused button already clicks it; only handle Enter elsewhere.
      if (e.key === 'Enter' && !target?.closest('button') && st.picked.length && !sending) {
        const p = st.picked;
        const action: Action = p.length === 2 && p[0] === p[1] ? { type: 'takeSame', gem: p[0] } : { type: 'takeDifferent', gems: [...p] };
        const err = validateAction(view, youId, action);
        if (err) {
          st.notify(err);
          return;
        }
        sending = true;
        void st.act(action).finally(() => (sending = false));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
