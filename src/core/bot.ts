// Computer players. They see exactly what a person in their seat would see, so they can't peek at hands or dice.
import { CORNERS, DOCKS, EDGES, HEXES, pips, RESOURCES, type Pile, type Resource } from './board';
import {
  COST, cottageSpots, count, covers, crabSpots, homesOn, houseSpots, none, pathSpots, pileOf, rate, type Action, type Piece, type Table,
} from './engine';
import type { View } from './view';

export type Level = 'easy' | 'normal' | 'hard';
type Dice = () => number;
/** How loose each level is with its choices: they pick from this many of the best spots. */
const SLACK: Record<Level, number> = { easy: 7, normal: 2, hard: 1 };

/** Expected cards per roll of each resource for a player, in 36ths. */
export function income(t: Table, seat: number): Pile {
  const p = none();
  HEXES.forEach((_, h) => { const land = t.board.land[h]; if (land !== 'cove') for (const o of homesOn(t, h)) if (o.seat === seat) p[RESOURCES.indexOf(land)] += pips(t.board.numbers[h]) * (o.house ? 2 : 1); });
  return p;
}
/** E = sum of P(n) over the tiles round a corner, plus something for new resources and a useful harbour. */
export function cornerValue(t: Table, c: number, have: Pile): number {
  let v = 0; const seen = new Set<string>();
  for (const h of CORNERS[c].hexes) {
    const land = t.board.land[h], p = pips(t.board.numbers[h]);
    if (land === 'cove') continue;
    v += p; if (!seen.has(land) && !have[RESOURCES.indexOf(land)]) v += 1.6;
    seen.add(land);
  }
  const dock = DOCKS.findIndex(d => d.ends.includes(c));
  if (dock >= 0) { const r = t.board.docks[dock]; v += r === null ? 1 : 0.5 + have[RESOURCES.indexOf(r)] * 0.25; }
  return v;
}
const best = <T>(list: T[], score: (x: T) => number, slack: number, dice: Dice): T => list.map(x => [x, score(x)] as const).sort((a, b) => b[1] - a[1])[Math.min(list.length, Math.floor(dice() * slack) + 1) - 1][0];

/** How good a path is: what it reaches now, or one step further on. */
function pathValue(v: View, e: number, have: Pile): number {
  const free = (c: number) => !v.homes[c] && CORNERS[c].near.every(n => !v.homes[n]), mine = (c: number) => CORNERS[c].edges.some(o => v.paths[o] === v.you);
  let top = 0;
  for (const c of EDGES[e].ends) {
    if (mine(c) || (v.homes[c] && v.homes[c].seat !== v.you)) continue;
    if (free(c)) top = Math.max(top, cornerValue(v, c, have));
    for (const n of CORNERS[c].near) if (free(n)) top = Math.max(top, cornerValue(v, n, have) * 0.6);
  }
  return top;
}
interface Goal { piece: Piece; at: number; missing: Pile }
/** What to save up for, most wanted first. */
function goals(v: View, level: Level, dice: Dice): Goal[] {
  const have = income(v, v.you), out: Goal[] = [], add = (piece: Piece, at: number) => out.push({ piece, at, missing: COST[piece].map((n, i) => Math.max(0, n - v.hand[i])) });
  const houses = houseSpots(v, v.you), cottages = cottageSpots(v, v.you, false), paths = pathSpots(v, v.you);
  if (houses.length) add('house', best(houses, c => cornerValue(v, c, none()), 1, dice));
  if (cottages.length) add('cottage', best(cottages, c => cornerValue(v, c, have), SLACK[level], dice));
  if (!cottages.length && paths.length) { const at = best(paths, e => pathValue(v, e, have), SLACK[level], dice); if (pathValue(v, at, have) > 0) add('path', at); }
  if (v.deck) add('card', -1);
  // Nothing better to do with the wood and clay, so go for the longest boardwalk.
  if (!out.some(g => g.piece === 'path') && paths.length && v.hand[0] > 2 && v.hand[1] > 2) add('path', best(paths, () => dice(), 1, dice));
  return out.sort((a, b) => count(a.missing) - count(b.missing) || 0);
}
/** Cards worth hanging on to are worth more to this bot. */
function worth(v: View, goal: Goal | undefined): Pile {
  return RESOURCES.map((_, r) => { if (!goal) return 1; const need = COST[goal.piece][r]; return v.hand[r] < need ? 1.7 : v.hand[r] > need ? 0.6 : 1.2; });
}
const value = (p: Pile, w: Pile) => p.reduce((s, n, i) => s + n * w[i], 0);

function whereToCrab(v: View, level: Level, dice: Dice): number {
  const lead = Math.max(...v.seats.filter((_, i) => i !== v.you).map(s => s.points));
  return best(crabSpots(v, v.you), h => homesOn(v, h).reduce((s, o) => s + (o.seat === v.you ? -3 : (v.seats[o.seat].points === lead ? 1.5 : 1) * (v.seats[o.seat].cards ? 1 : 0.6)) * (o.house ? 2 : 1), 0) * (pips(v.board.numbers[h]) + 0.5), level === 'easy' ? 5 : 1, dice);
}
/** Gives up what is least useful for the goal, one card at a time. */
function drop(v: View, n: number, dice: Dice): Pile {
  const hand = [...v.hand], out = none(), goal = goals(v, 'hard', dice)[0];
  for (; n > 0; n--) { const r = best([0, 1, 2, 3, 4].filter(i => hand[i]), i => hand[i] - (goal ? COST[goal.piece][i] * 1.5 : 0), 1, dice); hand[r]--; out[r]++; }
  return out;
}

/** The next move for the player looking at this view, or null if they have nothing to do. */
export function botMove(v: View, level: Level = 'normal', dice: Dice = Math.random): Action | null {
  const { phase } = v, mine = v.active === v.you;
  if (phase.is === 'discard') return phase.owed[v.you] ? { do: 'discard', pile: drop(v, phase.owed[v.you], dice) } : null;
  if (v.offer?.answers[v.you]?.is === 'wait') return answer(v, level, dice);
  if (!mine || phase.is === 'over') return null;
  const have = income(v, v.you), slack = SLACK[level];
  switch (phase.is) {
    case 'setup':
      if (phase.place === 'cottage') return { do: 'build', piece: 'cottage', at: best(cottageSpots(v, v.you), c => cornerValue(v, c, have), slack, dice) };
      return { do: 'build', piece: 'path', at: best(pathSpots(v, v.you), e => pathValue(v, e, have), slack, dice) };
    case 'crab': return { do: 'crab', hex: whereToCrab(v, level, dice) };
    case 'steal': return { do: 'steal', from: best(phase.from, s => v.seats[s].points * 2 + v.seats[s].cards, 1, dice) };
    case 'paths': return { do: 'build', piece: 'path', at: best(pathSpots(v, v.you), e => pathValue(v, e, have), slack, dice) };
  }
  const plan = goals(v, level, dice), ready = (k: string) => !v.played && v.mine.some(c => c.kind === k && c.turn < v.turn);
  if (ready('net') && (homesOn(v, v.crab).some(h => h.seat === v.you) || (phase.is === 'main' && dice() < 0.4))) return { do: 'play', card: 'net' };
  if (phase.is === 'roll') return { do: 'roll' };

  if (v.offer) { // everyone has answered, or time is up
    const w = worth(v, plan[0]), yes = v.offer.answers.flatMap((a, i) => {
      if (a?.is === 'yes') return [{ i, gain: value(v.offer!.get, w) - value(v.offer!.give, w) }];
      if (a?.is === 'counter' && covers(v.hand, a.give)) return [{ i, gain: value(a.get, w) - value(a.give, w) }];
      return [];
    }).filter(o => o.gain > 0 && v.seats[o.i].points < v.opts.target - 2);
    return yes.length ? { do: 'agree', with: best(yes, o => o.gain - v.seats[o.i].points * 0.1, 1, dice).i } : { do: 'withdraw' };
  }
  const now = plan.find(g => !count(g.missing));
  if (now && !(level === 'easy' && dice() < 0.25)) return now.piece === 'card' ? { do: 'buy' } : { do: 'build', piece: now.piece, at: now.at };
  if (ready('carpenters') && pathSpots(v, v.you).length) return { do: 'play', card: 'carpenters' };
  for (const g of plan) {
    const short = count(g.missing), spare = v.hand.map((n, i) => Math.max(0, n - COST[g.piece][i]));
    if (ready('ship') && short <= 2 && count(v.bank) > 1) {
      const take = [...g.missing];
      for (let i = 0; count(take) < 2 && i < 10; i++) if (v.bank[i % 5] > take[i % 5]) take[i % 5]++;
      if (covers(v.bank, take)) return { do: 'play', card: 'ship', take };
    }
    if (ready('tax') && short) { const r = g.missing.findIndex(n => n); if (v.bank[r] < 14) return { do: 'play', card: 'tax', resource: RESOURCES[r] }; }
    // Only go to the bank if it finishes the job.
    const swaps = spare.reduce((s, n, i) => s + Math.floor(n / rate(v, v.you, RESOURCES[i])), 0), want = g.missing.findIndex((n, i) => n > 0 && v.bank[i] > 0);
    if (short && swaps >= short && want >= 0) { const give = RESOURCES.find((r, i) => spare[i] >= rate(v, v.you, r) && i !== want); if (give) return { do: 'bank', give, get: RESOURCES[want] }; }
  }
  const g = plan[0], chatty = { easy: 0.15, normal: 0.45, hard: 0.6 }[level];
  if (g && v.offers < 1 && count(g.missing) <= 2 && dice() < chatty) {
    const want = g.missing.findIndex(n => n), spare = RESOURCES.findIndex((_, i) => i !== want && v.hand[i] > COST[g.piece][i]);
    if (spare >= 0 && want >= 0 && v.seats.some((s, i) => i !== v.you && s.cards)) return { do: 'offer', give: pileOf(RESOURCES[spare]), get: pileOf(RESOURCES[want] as Resource) };
  }
  return { do: 'end' };
}
/** Says yes only when the swap helps and nobody is taking the mick: no lopsided deals, and nothing for a player about to win. */
function answer(v: View, level: Level, dice: Dice): Action {
  const { give, get } = v.offer!, no: Action = { do: 'answer', is: 'no' }, w = worth(v, goals(v, level, dice)[0]);
  if (!covers(v.hand, get) || v.seats[v.active].points >= v.opts.target - 2 || count(get) > count(give) + 1) return no;
  const gain = value(give, w) - value(get, w), wants = level === 'easy' ? -0.1 : level === 'normal' ? 0.35 : 0.55;
  return gain >= wants ? { do: 'answer', is: 'yes' } : no;
}
