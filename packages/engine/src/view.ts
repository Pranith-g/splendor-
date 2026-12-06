import type { GameEvent, GameState, GameView } from './types';

/**
 * What `viewerId` may see. Deck order is replaced by deck sizes, and other players'
 * blind reserves (taken from the top of a deck) are reduced to their tier.
 * Pass viewerId = null for a spectator. A card becomes public once it is bought.
 */
export function toPlayerView(s: GameState, viewerId: string | null): GameView {
  const players = s.players.map((p) => ({
    ...p,
    reserved: p.reserved.map((r) =>
      r.hidden && p.id !== viewerId ? { card: null, tier: r.tier, hidden: true } : r,
    ),
  }));

  const events: GameEvent[] = s.events.map((e) =>
    e.kind === 'reserve' && e.from === 'deck' && e.playerId !== viewerId ? { ...e, cardId: null } : e,
  );

  const { decks, ...rest } = s;
  return {
    ...rest,
    players,
    events,
    decks: decks.map((d) => d.length),
    viewerId,
  };
}
