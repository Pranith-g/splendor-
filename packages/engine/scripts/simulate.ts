/**
 * Headless bot-vs-bot simulator: checks the engine never reaches an illegal state,
 * that every game ends, and reports balance statistics for the card table.
 *
 *   npm run simulate -- 1000          (1000 games, mixed 2/3/4 players)
 *   npm run simulate -- 200 --verbose
 */
import {
  ALL_CARDS,
  applyAction,
  chooseBotAction,
  createGame,
  mulberry32,
  points,
  toPlayerView,
  validateAction,
  type BotLevel,
} from '../src';

const args = process.argv.slice(2);
const games = Number(args.find((a) => /^\d+$/.test(a)) ?? 300);
const verbose = args.includes('--verbose');
const duel = args.includes('--duel');
const MAX_STEPS = 3000;

const cardBuys = new Map<string, number>();
const patronVisits = new Map<string, number>();
const roundsByPlayers: Record<number, number[]> = { 2: [], 3: [], 4: [] };
const winnerPoints: number[] = [];
let stuck = 0;
let errors = 0;
let firstSeatWins = 0;
let normalVsEasyWins = { normal: 0, easy: 0 };

for (let g = 0; g < games; g++) {
  const n = 2 + (g % 3);
  const seed = 1000 + g;
  const rand = mulberry32(seed * 7 + 3);
  const levels: BotLevel[] = Array.from({ length: n }, (_, i) => ((duel || g % 5 === 4) && (i + g) % 2 === 1 ? 'easy' : 'normal'));
  let s = createGame(
    Array.from({ length: n }, (_, i) => ({ id: `b${i}`, name: `Bot ${i}` })),
    seed,
  );
  let steps = 0;
  try {
    while (s.phase !== 'finished' && steps < MAX_STEPS) {
      const p = s.players[s.current];
      const action = chooseBotAction(toPlayerView(s, p.id), p.id, levels[s.current], rand);
      const err = validateAction(s, p.id, action);
      if (err) throw new Error(`illegal bot action ${JSON.stringify(action)}: ${err}`);
      s = applyAction(s, p.id, action);
      steps++;
      for (const pl of s.players) {
        for (const v of Object.values(pl.tokens)) if (v < 0) throw new Error('negative tokens');
      }
      for (const v of Object.values(s.bank)) if (v < 0) throw new Error('negative bank');
    }
  } catch (e) {
    errors++;
    console.error(`game ${g} (seed ${seed}):`, (e as Error).message);
    continue;
  }
  if (s.phase !== 'finished') {
    stuck++;
    if (verbose) {
      console.log(`STUCK game ${g} seed ${seed} round ${s.round} phase ${s.phase}`);
      console.log(s.log.slice(-12).map((l) => l.text).join('\n'));
    }
    continue;
  }
  roundsByPlayers[n].push(s.round);
  for (const pl of s.players) for (const c of pl.cards) cardBuys.set(c.id, (cardBuys.get(c.id) ?? 0) + 1);
  for (const pl of s.players) for (const pt of pl.patrons) patronVisits.set(pt.id, (patronVisits.get(pt.id) ?? 0) + 1);
  const w = s.players.find((p) => p.id === s.winners[0])!;
  winnerPoints.push(points(w));
  if (s.winners.includes('b0')) firstSeatWins++;
  if (levels.includes('easy')) {
    for (const id of s.winners) {
      const idx = s.players.findIndex((p) => p.id === id);
      normalVsEasyWins[levels[idx]]++;
    }
  }
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
console.log(`\nGames: ${games}   errors: ${errors}   stuck (>${MAX_STEPS} steps): ${stuck}`);
for (const n of [2, 3, 4]) {
  const r = roundsByPlayers[n];
  if (r.length) console.log(`  ${n} players: ${r.length} games, avg ${avg(r).toFixed(1)} rounds (min ${Math.min(...r)}, max ${Math.max(...r)})`);
}
console.log(`  winner avg points: ${avg(winnerPoints).toFixed(1)}`);
console.log(`  first seat win rate: ${((firstSeatWins / Math.max(1, games - stuck - errors)) * 100).toFixed(1)}%`);
console.log(`  games with easy bots — wins: normal ${normalVsEasyWins.normal}, easy ${normalVsEasyWins.easy}`);

const byTier = [1, 2, 3].map((t) => ALL_CARDS.filter((c) => c.tier === t).map((c) => ({ c, n: cardBuys.get(c.id) ?? 0 })));
byTier.forEach((rows, i) => {
  const counts = rows.map((r) => r.n);
  const mean = avg(counts);
  rows.sort((a, b) => b.n - a.n);
  console.log(
    `  tier ${i + 1}: mean buys ${mean.toFixed(1)}; most ${rows[0].c.id} (${rows[0].n}), least ${rows[rows.length - 1].c.id} (${rows[rows.length - 1].n})`,
  );
});
console.log('  patron visits:', [...patronVisits.entries()].map(([k, v]) => `${k.slice(2)}:${v}`).join(' '));

if (errors > 0 || stuck > 0) process.exitCode = 1;
