import {
  availableGemColors,
  bonuses,
  excessTokens,
  getLegalActions,
  paymentFor,
  points,
} from './rules';
import {
  GEMS,
  TOKEN_COLORS,
  WIN_POINTS,
  type Action,
  type AnyState,
  type Card,
  type GemCounts,
  type Patron,
  type PlayerState,
  type TokenCounts,
} from './types';

export type BotLevel = 'easy' | 'normal';

interface Sim {
  tokens: TokenCounts;
  bonus: GemCounts;
  points: number;
  reserved: Card[];
  reservedSlots: number;
  patrons: Patron[];
}

interface Ctx {
  market: Card[];
  patrons: Patron[];
  round: number;
  demand: GemCounts;
  opponents: AnyState['players'];
}

function simOf(p: AnyState['players'][number]): Sim {
  return {
    tokens: { ...p.tokens },
    bonus: bonuses(p),
    points: points(p),
    reserved: p.reserved.map((r) => r.card).filter((c): c is Card => !!c),
    reservedSlots: p.reserved.length,
    patrons: p.patrons.slice(),
  };
}

function missingFor(sim: Sim, card: Card): number {
  let missing = 0;
  for (const g of GEMS) missing += Math.max(0, card.cost[g] - sim.bonus[g] - sim.tokens[g]);
  return Math.max(0, missing - sim.tokens.gold);
}

function cardWorth(card: Card, ctx: Ctx): number {
  return 4 + card.points * 4 + ctx.demand[card.bonus] * 0.5;
}

function evaluate(sim: Sim, ctx: Ctx): number {
  let v = sim.points * 30;
  if (sim.points >= WIN_POINTS) v += 400;

  const engineWeight = Math.max(4, 16 - ctx.round * 0.5);
  for (const g of GEMS) v += sim.bonus[g] * engineWeight;

  const targets = [...ctx.market, ...sim.reserved]
    .map((c) => cardWorth(c, ctx) / Math.pow(1 + missingFor(sim, c), 1.4))
    .sort((a, b) => b - a)
    .slice(0, 3);
  v += targets.reduce((a, b) => a + b, 0) * 2.2;

  for (const n of ctx.patrons) {
    let have = 0;
    let need = 0;
    for (const g of GEMS) {
      have += Math.min(sim.bonus[g], n.req[g]);
      need += n.req[g];
    }
    const frac = need ? have / need : 0;
    v += frac * frac * 22;
  }

  let total = 0;
  for (const c of TOKEN_COLORS) total += sim.tokens[c];
  v += Math.min(total, 10) * 1.2 + sim.tokens.gold * 1.5;
  if (total > 10) v -= (total - 10) * 9;
  // Reserved cards that are far out of reach clog the hand.
  v -= sim.reservedSlots * 4;
  for (const c of sim.reserved) if (missingFor(sim, c) > 6) v -= 4;
  return v;
}

function simTotal(sim: Sim): number {
  let total = 0;
  for (const c of TOKEN_COLORS) total += sim.tokens[c];
  return total;
}

/** Greedily drops tokens down to 10, each time removing the token whose loss hurts least. */
function discardSim(sim: Sim, ctx: Ctx): Partial<TokenCounts> {
  const dropped: Partial<TokenCounts> = {};
  while (simTotal(sim) > 10) {
    let pick: (typeof TOKEN_COLORS)[number] | null = null;
    let best = -Infinity;
    for (const c of TOKEN_COLORS) {
      if (sim.tokens[c] <= 0) continue;
      sim.tokens[c]--;
      const v = evaluate(sim, ctx) - (c === 'gold' ? 6 : 0);
      sim.tokens[c]++;
      if (v > best) {
        best = v;
        pick = c;
      }
    }
    if (!pick) break;
    sim.tokens[pick]--;
    dropped[pick] = (dropped[pick] ?? 0) + 1;
  }
  return dropped;
}

function awardPatronsIfAny(sim: Sim, ctx: Ctx): void {
  const eligible = ctx.patrons.find((n) => GEMS.every((g) => sim.bonus[g] >= n.req[g]));
  if (eligible) {
    sim.points += eligible.points;
    sim.patrons.push(eligible);
  }
}

function scoreAction(s: AnyState, p: AnyState['players'][number], action: Action, ctx: Ctx): number {
  const sim = simOf(p);
  let localCtx = ctx;
  switch (action.type) {
    case 'takeDifferent':
    case 'takeSame': {
      const before = { ...sim.tokens };
      if (action.type === 'takeDifferent') for (const g of action.gems) sim.tokens[g]++;
      else sim.tokens[action.gem] += 2;
      discardSim(sim, ctx);
      // A take that ends with exactly the tokens we started with is a wasted turn.
      const unchanged = TOKEN_COLORS.every((c) => sim.tokens[c] === before[c]);
      return evaluate(sim, ctx) - (unchanged ? 25 : 0);
    }
    case 'reserve': {
      if (s.bank.gold > 0) sim.tokens.gold++;
      sim.reservedSlots++;
      if (action.source.kind === 'market') {
        const card = s.market[action.source.tier - 1][action.source.slot]!;
        sim.reserved.push(card);
        localCtx = { ...ctx, market: ctx.market.filter((c) => c.id !== card.id) };
        // Deny an opponent a strong card they could buy right now.
        let denial = 0;
        for (const o of ctx.opponents) {
          if (card.points >= 3 && paymentFor(o as PlayerState, card)) denial = Math.max(denial, card.points * 4);
          if (points(o) + card.points >= WIN_POINTS && paymentFor(o as PlayerState, card)) denial += 120;
        }
        return evaluate(sim, localCtx) + denial;
      }
      // Blind reserve: we cannot know the card, value it as an average future option.
      return evaluate(sim, ctx) + 2 + action.source.tier;
    }
    case 'buy': {
      const card =
        action.source.kind === 'market'
          ? s.market[action.source.tier - 1][action.source.slot]!
          : p.reserved[action.source.index].card!;
      const pay = paymentFor(p as PlayerState, card)!;
      for (const c of TOKEN_COLORS) sim.tokens[c] -= pay[c] ?? 0;
      sim.bonus[card.bonus]++;
      sim.points += card.points;
      if (action.source.kind === 'reserved') {
        sim.reserved = sim.reserved.filter((c) => c.id !== card.id);
        sim.reservedSlots--;
      } else {
        localCtx = { ...ctx, market: ctx.market.filter((c) => c.id !== card.id) };
      }
      awardPatronsIfAny(sim, localCtx);
      // Buying is what wins: reward it directly so the bot does not hoard tokens.
      return evaluate(sim, localCtx) + 18 + card.points * 12;
    }
    case 'pass':
      return -1e6;
    default:
      break;
  }
  return evaluate(sim, localCtx);
}

function buildCtx(s: AnyState, p: AnyState['players'][number]): Ctx {
  const market = s.market.flat().filter((c): c is Card => !!c);
  const demand: GemCounts = { ruby: 0, sapphire: 0, emerald: 0, amethyst: 0, pearl: 0 };
  for (const c of market) for (const g of GEMS) demand[g] += c.cost[g] > 0 ? 1 : 0;
  for (const n of s.patrons) for (const g of GEMS) demand[g] += n.req[g] > 0 ? 2 : 0;
  return {
    market,
    patrons: s.patrons,
    round: s.round,
    demand,
    opponents: s.players.filter((o) => o.id !== p.id),
  };
}

export function chooseDiscard(s: AnyState, playerId: string): Partial<TokenCounts> {
  const p = s.players.find((x) => x.id === playerId)!;
  if (excessTokens(p) === 0) return {};
  return discardSim(simOf(p), buildCtx(s, p));
}

/**
 * Picks an action for `playerId`. Works on a GameView, so the bot never sees hidden cards.
 * `rand` lets callers make bots deterministic in tests.
 */
export function chooseBotAction(s: AnyState, playerId: string, level: BotLevel = 'normal', rand: () => number = Math.random): Action {
  const p = s.players.find((x) => x.id === playerId);
  if (!p) throw new Error('Unknown bot player');

  if (s.phase === 'discard') return { type: 'discard', tokens: chooseDiscard(s, playerId) };
  const legal = getLegalActions(s, playerId);
  if (legal.length === 0) throw new Error('Bot has no legal action');
  if (s.phase === 'patron') return legal[0];
  if (legal.length === 1) return legal[0];

  if (level === 'easy' && rand() < 0.25) {
    const buys = legal.filter((a) => a.type === 'buy');
    const pool = buys.length && rand() < 0.6 ? buys : legal.filter((a) => a.type !== 'reserve' || rand() < 0.3);
    return pool[Math.floor(rand() * pool.length)] ?? legal[0];
  }

  const ctx = buildCtx(s, p);
  const noise = level === 'easy' ? 35 : 1.5;
  let best = legal[0];
  let bestScore = -Infinity;
  for (const a of legal) {
    let score = scoreAction(s, p, a, ctx) + rand() * noise;
    // Blind reserves are a last resort for the bot unless nothing useful is on offer.
    if (a.type === 'reserve' && a.source.kind === 'deck' && availableGemColors(s).length > 0) score -= 6;
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}
