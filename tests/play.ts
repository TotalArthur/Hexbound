import { CORNERS, EDGES } from '@/core/board';
import { count, DECK, LIMIT, longestRun, piecesLeft, points, type State } from '@/core/engine';
import { startMatch, tick, type Match } from '@/core/match';

export function seeded(seed: number) { let s = (seed * 48271 + 11) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

/** Throws if anything on the table breaks the rules. */
export function check(s: State) {
  const bad = (why: string) => { throw new Error(`illegal state on turn ${s.turn}: ${why}`); };
  for (let r = 0; r < 5; r++) {
    if (s.bank[r] < 0 || s.players.some(p => p.hand[r] < 0)) bad('negative cards');
    if (s.bank[r] + s.players.reduce((t, p) => t + p.hand[r], 0) !== 19) bad('cards appeared or vanished');
  }
  for (const c of Object.keys(s.homes).map(Number)) if (CORNERS[c].near.some(n => s.homes[n])) bad('homes too close');
  if (s.phase.is !== 'setup') for (const [e, seat] of Object.entries(s.paths)) if (!EDGES[+e].ends.some(c => s.homes[c]?.seat === seat || CORNERS[c].edges.some(o => o !== +e && s.paths[o] === seat))) bad('path joined to nothing');
  s.players.forEach((p, i) => { const l = piecesLeft(s, i); if (l.path < 0 || l.cottage < 0 || l.house < 0 || l.path > LIMIT.path) bad('too many pieces'); if (p.cards.length + p.nets > 25) bad('too many cards'); });
  if (s.deck.length + s.players.reduce((t, p) => t + p.cards.length, 0) > count(Object.values(DECK))) bad('extra cards');
  if (s.road && (s.road.length < 5 || longestRun(s, s.road.seat) !== s.road.length || s.players.some((_, i) => i !== s.road!.seat && longestRun(s, i) > s.road!.length))) bad('wrong longest boardwalk');
  if (s.phase.is === 'over' ? points(s, s.phase.winner) < s.opts.target : points(s, s.active) >= s.opts.target && s.phase.is !== 'setup') bad('win missed');
}
/** Four bots play a whole match. */
export function playOut(seed: number, seats = 4, watch: (m: Match) => void = () => {}): Match {
  const dice = seeded(seed), levels = ['hard', 'normal', 'normal', 'easy'] as const;
  let m = startMatch(Array.from({ length: seats }, (_, i) => ({ name: `Bot ${i + 1}`, bot: levels[(i + seed) % 4] })), { dice: seed % 2 ? 'fair' : 'balanced', friendlyCrab: seed % 3 > 0 }, seed, 0), now = 0;
  while (m.state.phase.is !== 'over') {
    const next = tick(m, now += 60_000, dice);
    if (!next) throw new Error(`stuck in ${m.state.phase.is}`);
    if (next.log.length > 12_000) throw new Error('never ends');
    m = next; check(m.state); watch(m);
  }
  return m;
}
