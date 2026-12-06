import { describe, expect, it } from 'vitest';
import {
  ALL_CARDS,
  ALL_PATRONS,
  CARD_BY_ID,
  GEMS,
  applyAction,
  chooseBotAction,
  computeWinners,
  createGame,
  emptyGems,
  getLegalActions,
  points,
  toPlayerView,
  validateAction,
  type Card,
  type GameState,
} from '../src';

const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Player ${i}` }));
const card = (id: string): Card => CARD_BY_ID.get(id)!;

function game(n = 2, seed = 1): GameState {
  return createGame(seats(n), seed);
}

describe('card table', () => {
  it('has 40 / 30 / 20 cards and 10 patrons, balanced by colour', () => {
    expect(ALL_CARDS.filter((c) => c.tier === 1)).toHaveLength(40);
    expect(ALL_CARDS.filter((c) => c.tier === 2)).toHaveLength(30);
    expect(ALL_CARDS.filter((c) => c.tier === 3)).toHaveLength(20);
    expect(ALL_PATRONS).toHaveLength(10);
    for (const g of GEMS) expect(ALL_CARDS.filter((c) => c.bonus === g)).toHaveLength(18);
    expect(new Set(ALL_CARDS.map((c) => c.id)).size).toBe(90);
  });
});

describe('setup', () => {
  it.each([
    [2, 4],
    [3, 5],
    [4, 7],
  ])('%i players get %i gems per colour, 5 gold, players+1 patrons', (n, per) => {
    const s = game(n);
    for (const g of GEMS) expect(s.bank[g]).toBe(per);
    expect(s.bank.gold).toBe(5);
    expect(s.patrons).toHaveLength(n + 1);
    expect(s.market.every((row) => row.length === 4 && row.every(Boolean))).toBe(true);
    expect(s.decks.map((d) => d.length)).toEqual([36, 26, 16]);
  });

  it('is reproducible from the seed', () => {
    expect(game(3, 42).market).toEqual(game(3, 42).market);
    expect(game(3, 42).market).not.toEqual(game(3, 43).market);
  });
});

describe('taking gems', () => {
  it('takes three different gems and passes the turn', () => {
    const s = applyAction(game(), 'p0', { type: 'takeDifferent', gems: ['ruby', 'sapphire', 'emerald'] });
    expect(s.players[0].tokens).toMatchObject({ ruby: 1, sapphire: 1, emerald: 1 });
    expect(s.bank.ruby).toBe(3);
    expect(s.current).toBe(1);
  });

  it('rejects duplicates, wrong counts and moves out of turn', () => {
    const s = game();
    expect(validateAction(s, 'p0', { type: 'takeDifferent', gems: ['ruby', 'ruby', 'pearl'] })).toMatch(/different/);
    expect(validateAction(s, 'p0', { type: 'takeDifferent', gems: ['ruby', 'pearl'] })).toMatch(/Take 3/);
    expect(validateAction(s, 'p1', { type: 'takeDifferent', gems: ['ruby', 'pearl', 'emerald'] })).toMatch(/not your turn/);
  });

  it('allows fewer than three only when fewer colours remain', () => {
    const s = game();
    s.bank = { ...s.bank, ruby: 0, sapphire: 0, emerald: 0 };
    expect(validateAction(s, 'p0', { type: 'takeDifferent', gems: ['amethyst', 'pearl'] })).toBeNull();
    expect(validateAction(s, 'p0', { type: 'takeDifferent', gems: ['amethyst'] })).toMatch(/Take 2/);
  });

  it('takes two of a colour only from a pile of at least four', () => {
    const s = game();
    expect(validateAction(s, 'p0', { type: 'takeSame', gem: 'ruby' })).toBeNull();
    s.bank.ruby = 3;
    expect(validateAction(s, 'p0', { type: 'takeSame', gem: 'ruby' })).toMatch(/at least 4/);
  });
});

describe('reserving', () => {
  it('reserves from the market, gains gold and refills the slot', () => {
    const s0 = game();
    const target = s0.market[0][2]!;
    const nextTop = s0.decks[0][s0.decks[0].length - 1];
    const s = applyAction(s0, 'p0', { type: 'reserve', source: { kind: 'market', tier: 1, slot: 2 } });
    expect(s.players[0].reserved[0]).toEqual({ card: target, tier: 1, hidden: false });
    expect(s.players[0].tokens.gold).toBe(1);
    expect(s.bank.gold).toBe(4);
    expect(s.market[0][2]).toEqual(nextTop);
  });

  it('still allows a reserve with no gold left, and caps reserves at 3', () => {
    const s = game();
    s.bank.gold = 0;
    const r = applyAction(s, 'p0', { type: 'reserve', source: { kind: 'deck', tier: 3 } });
    expect(r.players[0].tokens.gold).toBe(0);
    expect(r.players[0].reserved).toHaveLength(1);
    const full = game();
    full.players[0].reserved = [0, 1, 2].map(() => ({ card: card('t1-ruby-0'), tier: 1 as const, hidden: false }));
    expect(validateAction(full, 'p0', { type: 'reserve', source: { kind: 'deck', tier: 1 } })).toMatch(/3 reserved/);
  });

  it('hides blind reserves from other players only', () => {
    const s = applyAction(game(), 'p0', { type: 'reserve', source: { kind: 'deck', tier: 2 } });
    expect(toPlayerView(s, 'p0').players[0].reserved[0].card).not.toBeNull();
    const other = toPlayerView(s, 'p1');
    expect(other.players[0].reserved[0]).toEqual({ card: null, tier: 2, hidden: true });
    expect(other.decks).toEqual([36, 25, 16]);
    const ev = other.events.find((e) => e.kind === 'reserve');
    expect(ev && 'cardId' in ev ? ev.cardId : 'x').toBeNull();
  });
});

describe('buying', () => {
  it('applies bonuses as discounts and uses gold for the shortfall', () => {
    const s = game();
    const target: Card = { ...card('t2-ruby-3'), cost: { ...emptyGems(), emerald: 5 } };
    s.market[1][0] = target;
    const p = s.players[0];
    p.cards = [card('t1-emerald-0'), card('t1-emerald-1')]; // 2 emerald bonuses
    p.tokens = { ...p.tokens, emerald: 2, gold: 1 };
    const r = applyAction(s, 'p0', { type: 'buy', source: { kind: 'market', tier: 2, slot: 0 } });
    expect(r.players[0].tokens.emerald).toBe(0);
    expect(r.players[0].tokens.gold).toBe(0);
    expect(r.bank.emerald).toBe(s.bank.emerald + 2);
    expect(r.bank.gold).toBe(s.bank.gold + 1);
    expect(r.players[0].cards.map((c) => c.id)).toContain(target.id);
  });

  it('rejects a card the player cannot afford', () => {
    const s = game();
    expect(validateAction(s, 'p0', { type: 'buy', source: { kind: 'market', tier: 3, slot: 0 } })).toMatch(/afford/);
  });

  it('buys a reserved card', () => {
    const s = game();
    const c = card('t1-pearl-0');
    s.players[0].reserved = [{ card: c, tier: 1, hidden: true }];
    s.players[0].tokens = { ...s.players[0].tokens, ruby: 1, sapphire: 1, emerald: 1, amethyst: 1, pearl: 1 };
    const r = applyAction(s, 'p0', { type: 'buy', source: { kind: 'reserved', index: 0 } });
    expect(r.players[0].reserved).toHaveLength(0);
    expect(r.players[0].cards[0].id).toBe(c.id);
  });
});

describe('end of turn', () => {
  it('forces a discard down to 10 tokens before the turn ends', () => {
    const s = game();
    s.players[0].tokens = { ruby: 2, sapphire: 2, emerald: 2, amethyst: 2, pearl: 1, gold: 0 };
    const r = applyAction(s, 'p0', { type: 'takeDifferent', gems: ['ruby', 'sapphire', 'emerald'] });
    expect(r.phase).toBe('discard');
    expect(r.current).toBe(0);
    expect(getLegalActions(r, 'p0')).toEqual([]);
    expect(validateAction(r, 'p0', { type: 'discard', tokens: { ruby: 1 } })).toMatch(/exactly 2/);
    const d = applyAction(r, 'p0', { type: 'discard', tokens: { ruby: 1, pearl: 1 } });
    expect(d.phase).toBe('turn');
    expect(d.current).toBe(1);
  });

  it('awards a single qualifying patron automatically', () => {
    const s = game();
    const patron = { id: 'p-test', name: 'Test', points: 3, req: { ...emptyGems(), ruby: 1 } };
    s.patrons = [patron];
    s.players[0].cards = [card('t1-ruby-0')];
    const r = applyAction(s, 'p0', { type: 'takeDifferent', gems: ['sapphire', 'emerald', 'pearl'] });
    expect(r.players[0].patrons).toEqual([patron]);
    expect(r.patrons).toEqual([]);
    expect(points(r.players[0])).toBe(3);
  });

  it('lets the player choose when several patrons qualify', () => {
    const s = game();
    const a = { id: 'pa', name: 'A', points: 3, req: { ...emptyGems(), ruby: 1 } };
    const b = { id: 'pb', name: 'B', points: 3, req: { ...emptyGems(), ruby: 1 } };
    s.patrons = [a, b];
    s.players[0].cards = [card('t1-ruby-0')];
    const r = applyAction(s, 'p0', { type: 'takeDifferent', gems: ['sapphire', 'emerald', 'pearl'] });
    expect(r.phase).toBe('patron');
    expect(getLegalActions(r, 'p0')).toEqual([
      { type: 'choosePatron', patronId: 'pa' },
      { type: 'choosePatron', patronId: 'pb' },
    ]);
    const c = applyAction(r, 'p0', { type: 'choosePatron', patronId: 'pb' });
    expect(c.players[0].patrons.map((p) => p.id)).toEqual(['pb']);
    expect(c.patrons.map((p) => p.id)).toEqual(['pa']);
    expect(c.current).toBe(1);
  });
});

describe('game end', () => {
  it('finishes the round after someone reaches 15', () => {
    const s = game(3);
    s.players[1].cards = Array.from({ length: 3 }, () => card('t3-ruby-3')); // 15 points
    s.current = 1;
    const r1 = applyAction(s, 'p1', { type: 'takeDifferent', gems: ['ruby', 'sapphire', 'emerald'] });
    expect(r1.finalRound).toBe(true);
    expect(r1.phase).toBe('turn');
    expect(r1.current).toBe(2);
    const r2 = applyAction(r1, 'p2', { type: 'takeDifferent', gems: ['ruby', 'sapphire', 'emerald'] });
    expect(r2.phase).toBe('finished');
    expect(r2.winners).toEqual(['p1']);
  });

  it('breaks ties by fewest cards, then shares the win', () => {
    const big = card('t3-ruby-3'); // 5 points
    const small = card('t1-ruby-7'); // 1 point
    const a = { id: 'a', cards: [big, big, big], patrons: [] };
    const b = { id: 'b', cards: [big, big, small, small, small, small, small], patrons: [] };
    expect(computeWinners([a, b])).toEqual(['a']);
    expect(computeWinners([a, { ...a, id: 'c' }])).toEqual(['a', 'c']);
  });

  it('allows pass only when nothing else is possible, and ends if everyone is stuck', () => {
    const s = game(2);
    expect(validateAction(s, 'p0', { type: 'pass' })).toMatch(/only pass/);
    for (const g of GEMS) s.bank[g] = 0;
    s.bank.gold = 0;
    for (const p of s.players) p.reserved = [0, 1, 2].map(() => ({ card: card('t3-ruby-0'), tier: 3 as const, hidden: false }));
    expect(getLegalActions(s, 'p0')).toEqual([{ type: 'pass' }]);
    const r1 = applyAction(s, 'p0', { type: 'pass' });
    const r2 = applyAction(r1, 'p1', { type: 'pass' });
    expect(r2.phase).toBe('finished');
  });
});

describe('bot', () => {
  it('always returns a legal action and finishes games', () => {
    let rngState = 7;
    const rand = () => ((rngState = (rngState * 16807) % 2147483647) / 2147483647);
    for (let seed = 1; seed <= 20; seed++) {
      let s = createGame(seats(2 + (seed % 3)), seed);
      let steps = 0;
      while (s.phase !== 'finished' && steps < 2000) {
        const p = s.players[s.current];
        const view = toPlayerView(s, p.id);
        const action = chooseBotAction(view, p.id, seed % 2 ? 'normal' : 'easy', rand);
        expect(validateAction(s, p.id, action)).toBeNull();
        s = applyAction(s, p.id, action);
        steps++;
      }
      expect(s.phase).toBe('finished');
    }
  });
});
