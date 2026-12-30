import { describe, expect, it } from 'vitest';
import { CORNERS, deal, DOCKS, EDGES, HEXES, hexesNear, pips, RESOURCES } from '@/core/board';
import {
  apply, cottageSpots, count, crabSpots, houseSpots, longestRun, newGame, none, pathSpots, piecesLeft, pileOf, points, rate, shownPoints, waitingFor, type Action, type State,
} from '@/core/engine';
import { viewFor } from '@/core/view';
import { check, playOut, seeded } from './play';

const game = (n = 4, opts = {}) => newGame(['Ann', 'Bo', 'Cy', 'Di'].slice(0, n), { dice: 'fair', friendlyCrab: false, ...opts }, 7);
const ok = (s: State, seat: number, a: Action) => { const r = apply(s, seat, a); if (!r.ok) throw new Error(`${JSON.stringify(a)}: ${r.why}`); return r.state; };
const no = (s: State, seat: number, a: unknown) => { const before = JSON.stringify(s), r = apply(s, seat, a as Action); expect(r.ok).toBe(false); expect(JSON.stringify(s)).toBe(before); return r.ok ? '' : r.why; };
/** Skips the setup, puts everyone in the main part of a turn and deals exact hands out of the bank. */
function mid(hands: number[][] = [], opts = {}, n = 4): State {
  const s = game(n, opts); s.phase = { is: 'main' }; s.turn = 5;
  hands.forEach((h, i) => { s.players[i].hand = [...h]; h.forEach((c, r) => { s.bank[r] -= c; }); });
  return s;
}
/** Corners joined one after another, for laying a path along. */
function trail(len: number, start = 0): { corners: number[]; edges: number[] } {
  const go = (c: number, seen: number[], used: number[]): { corners: number[]; edges: number[] } | null => {
    if (used.length === len) return { corners: seen, edges: used };
    for (const e of CORNERS[c].edges) { const o = EDGES[e].ends.find(x => x !== c)!; if (!seen.includes(o)) { const r = go(o, [...seen, o], [...used, e]); if (r) return r; } }
    return null;
  };
  return go(start, [start], [])!;
}
const sevens = (s: State) => { for (let rng = 0; ; rng++) { const r = apply({ ...s, rng }, s.active, { do: 'roll' }); if (r.ok && r.state.dice![0] + r.state.dice![1] === 7) return r.state; } };
const rolling = (s: State, total: number) => { for (let rng = 0; ; rng++) { const r = apply({ ...s, rng }, s.active, { do: 'roll' }); if (r.ok && r.state.dice![0] + r.state.dice![1] === total) return r.state; } };

describe('board', () => {
  it('has the right number of everything', () => { expect([HEXES.length, CORNERS.length, EDGES.length, DOCKS.length]).toEqual([19, 54, 72, 9]); expect(EDGES.filter(e => e.hexes.length === 1)).toHaveLength(30); });
  it('never lets two docks share a corner', () => expect(new Set(DOCKS.flatMap(d => d.ends)).size).toBe(18));
  it('keeps 6 and 8 apart on 300 islands', () => {
    for (let i = 1; i <= 300; i++) {
      const b = deal(seeded(i));
      b.numbers.forEach((n, h) => { if (pips(n) === 5) expect(hexesNear(h).some(o => pips(b.numbers[o]) === 5)).toBe(false); });
      expect(b.land.filter(t => t === 'cove')).toHaveLength(1); expect(b.numbers[b.land.indexOf('cove')]).toBe(0); expect(b.docks.filter(d => d === null)).toHaveLength(4);
    }
  });
  it('scores numbers by P(n) = (6 - |n - 7|) / 36', () => expect([2, 6, 7, 8, 12].map(pips)).toEqual([1, 5, 6, 5, 1]));
});

describe('setup', () => {
  it('goes round and back again, and the second cottage pays out', () => {
    let s = game(); const order: number[] = [];
    while (s.phase.is === 'setup') {
      const seat = s.active;
      if (s.phase.place === 'cottage') { order.push(seat); no(s, seat, { do: 'build', piece: 'path', at: 0 }); s = ok(s, seat, { do: 'build', piece: 'cottage', at: cottageSpots(s, seat)[0] }); }
      else { const at = s.phase.at; expect(pathSpots(s, seat).every(e => EDGES[e].ends.includes(at))).toBe(true); no(s, seat, { do: 'build', piece: 'path', at: 71 }); s = ok(s, seat, { do: 'build', piece: 'path', at: pathSpots(s, seat)[0] }); }
      check(s);
    }
    expect(order).toEqual([0, 1, 2, 3, 3, 2, 1, 0]); expect(s.phase.is).toBe('roll'); expect(s.active).toBe(0);
    expect(count(s.stats.got)).toBe(s.players.reduce((t, p) => t + count(p.hand), 0));
  });
  it('keeps cottages two corners apart', () => { const s = ok(game(), 0, { do: 'build', piece: 'cottage', at: 20 }); expect(cottageSpots(s, 1)).not.toContain(20); for (const n of CORNERS[20].near) expect(cottageSpots(s, 1)).not.toContain(n); });
  it('has no path spots before a cottage is down', () => expect(pathSpots(game(), 0)).toEqual([]));
});

describe('rolling', () => {
  it('pays one for a cottage and two for a house, but not under the crab', () => {
    const s = mid(); s.phase = { is: 'roll' };
    const h = s.board.numbers.findIndex(n => n === 9), r = RESOURCES.indexOf(s.board.land[h] as 'clay'), [a, , c] = HEXES[h].corners;
    s.homes = { [a]: { seat: 0, house: false }, [c]: { seat: 1, house: true } };
    const t = rolling(s, 9); expect(t.players[0].hand[r]).toBeGreaterThanOrEqual(1); expect(t.players[1].hand[r]).toBeGreaterThanOrEqual(2); expect(t.phase.is).toBe('main');
    const other = s.board.numbers.lastIndexOf(9); s.crab = h;
    expect(rolling(s, 9).players[0].hand[r]).toBe(HEXES[other].corners.includes(a) && s.board.land[other] === s.board.land[h] ? 1 : 0);
  });
  it('gives nobody anything when the bank can’t pay everyone, but lets one player empty it', () => {
    const s = mid(); s.phase = { is: 'roll' }; const h = s.board.numbers.indexOf(12), r = RESOURCES.indexOf(s.board.land[h] as 'clay'), [a, , c] = HEXES[h].corners;
    s.homes = { [a]: { seat: 0, house: true }, [c]: { seat: 1, house: false } }; s.bank[r] = 1;
    let t = rolling(s, 12); expect([t.players[0].hand[r], t.players[1].hand[r], t.bank[r]]).toEqual([0, 0, 1]);
    delete s.homes[c]; t = rolling(s, 12); expect([t.players[0].hand[r], t.bank[r]]).toEqual([1, 0]);
  });
  it('makes big hands put half back on a 7, all at once, then moves the crab', () => {
    const s = mid([[4, 4, 1, 0, 0], [7, 0, 0, 0, 0], [0, 0, 8, 0, 0]]); s.phase = { is: 'roll' };
    let t = sevens(s); expect(t.phase).toEqual({ is: 'discard', owed: [4, 0, 4, 0] }); expect(waitingFor(t)).toEqual([0, 2]);
    no(t, 1, { do: 'discard', pile: [1, 0, 0, 0, 0] }); no(t, 0, { do: 'discard', pile: [3, 0, 0, 0, 0] }); no(t, 0, { do: 'discard', pile: [0, 0, 4, 0, 0] }); no(t, 0, { do: 'discard', pile: [5, -1, 0, 0, 0] }); no(t, 0, { do: 'crab', hex: 3 });
    t = ok(t, 2, { do: 'discard', pile: [0, 0, 4, 0, 0] }); expect(t.phase.is).toBe('discard'); t = ok(t, 0, { do: 'discard', pile: [2, 2, 0, 0, 0] }); expect(t.phase.is).toBe('crab'); check(t);
  });
  it('deals balanced dice from all 36 rolls, reshuffling with 12 left', () => {
    let s = mid([], { dice: 'balanced' }); const seen: number[] = [];
    for (let i = 0; i < 24; i++) { s.phase = { is: 'roll' }; s = ok(s, s.active, { do: 'roll' }); seen.push(s.dice![0] * 10 + s.dice![1]); }
    expect(new Set(seen).size).toBe(24); expect(s.diceDeck).toHaveLength(12); s.phase = { is: 'roll' }; s = ok(s, s.active, { do: 'roll' }); expect(s.diceDeck).toHaveLength(35);
  });
  it('rolls fair dice close to the expected spread', () => { let s = mid(); for (let i = 0; i < 2000; i++) { s.events = []; s.phase = { is: 'roll' }; s = ok(s, s.active, { do: 'roll' }); } expect(Math.abs(s.stats.rolls[7] / 2000 - 1 / 6)).toBeLessThan(0.03); expect(s.stats.rolls[2]).toBeGreaterThan(20); });
});

describe('the crab', () => {
  const beside = (hex: number, hands: number[][]) => { const s = mid(hands); s.phase = { is: 'crab', back: 'main' }; const [a, , c, , e] = HEXES[hex].corners; s.homes = { [a]: { seat: 1, house: false }, [c]: { seat: 2, house: false }, [e]: { seat: 0, house: false } }; return s; };
  it('has to move somewhere new', () => { const s = mid(); s.phase = { is: 'crab', back: 'main' }; no(s, 0, { do: 'crab', hex: s.crab }); no(s, 0, { do: 'crab', hex: 19 }); no(s, 0, { do: 'end' }); });
  it('asks who to take from when there is a choice', () => {
    const hex = 9, s = beside(hex, [[0, 0, 0, 0, 0], [1, 0, 0, 0, 0], [0, 2, 0, 0, 0]]); if (s.crab === hex) s.crab = 0;
    let t = ok(s, 0, { do: 'crab', hex }); expect(t.phase).toEqual({ is: 'steal', from: expect.arrayContaining([1, 2]), back: 'main' }); no(t, 0, { do: 'steal', from: 3 }); t = ok(t, 0, { do: 'steal', from: 2 });
    expect(t.players[0].hand[1]).toBe(1); expect(t.phase.is).toBe('main'); check({ ...t, homes: {} });
    const see = (you: number) => viewFor(t, you, { version: 1, deadline: 0, bot: [], away: [] }).events.at(-1); expect(see(0)).toMatchObject({ is: 'stole', resource: 1 }); expect(see(2)).toMatchObject({ resource: 1 }); expect(see(3)).toMatchObject({ resource: null });
  });
  it('takes a card straight away from the only neighbour, and nothing from empty hands', () => {
    let s = beside(9, [[0, 0, 0, 0, 0], [0, 0, 3, 0, 0]]); if (s.crab === 9) s.crab = 0;
    expect(ok(s, 0, { do: 'crab', hex: 9 }).players[0].hand[2]).toBe(1); s = beside(9, []); if (s.crab === 9) s.crab = 0; expect(ok(s, 0, { do: 'crab', hex: 9 }).phase.is).toBe('main');
  });
  it('leaves small players alone when friendly, unless there is nowhere else', () => {
    const s = beside(9, []); s.opts.friendlyCrab = true; if (s.crab === 9) s.crab = 0;
    expect(crabSpots(s, 0)).not.toContain(9); no(s, 0, { do: 'crab', hex: 9 });
    s.homes = Object.fromEntries(HEXES.map(h => [h.corners[0], { seat: 1, house: false }])); expect(shownPoints(s, 1)).toBeGreaterThan(2); expect(crabSpots(s, 0)).toHaveLength(18);
  });
});

describe('building', () => {
  it('charges the right price, and only when it can be paid', () => {
    const s = mid([[1, 1, 1, 1, 0]]); s.paths = { [CORNERS[0].edges[0]]: 0 }; const at = cottageSpots(s, 0)[0];
    const t = ok(s, 0, { do: 'build', piece: 'cottage', at }); expect(t.players[0].hand).toEqual(none()); expect(t.bank).toEqual([19, 19, 19, 19, 19]); expect(no(t, 0, { do: 'build', piece: 'path', at: pathSpots(t, 0)[0] })).toMatch(/afford/);
  });
  it('turns a cottage into a house and gives the piece back', () => {
    const s = mid([[0, 0, 0, 2, 3]]); s.homes = { 0: { seat: 0, house: false }, 20: { seat: 1, house: false } }; expect(houseSpots(s, 0)).toEqual([0]); no(s, 0, { do: 'build', piece: 'house', at: 20 });
    const t = ok(s, 0, { do: 'build', piece: 'house', at: 0 }); expect(points(t, 0)).toBe(2); expect(piecesLeft(t, 0)).toEqual({ path: 15, cottage: 5, house: 3 });
  });
  it('stops a path at someone else’s home', () => { const { corners, edges } = trail(1), s = mid(); s.paths = { [edges[0]]: 0 }; s.homes = { [corners[1]]: { seat: 1, house: false } }; expect(pathSpots(s, 0).some(e => EDGES[e].ends.includes(corners[1]))).toBe(false); });
  it('runs out of pieces', () => {
    const s = mid([[9, 9, 9, 9, 9]]); const { edges } = trail(15); s.paths = Object.fromEntries(edges.map(e => [e, 0])); expect(pathSpots(s, 0)).toEqual([]);
    const far = cottageSpots({ ...s, phase: { is: 'setup', round: 0, place: 'cottage', at: -1 } }, 0); const put: number[] = []; for (const c of far) if (!put.some(p => CORNERS[p].near.includes(c)) && put.length < 5) put.push(c);
    s.homes = Object.fromEntries(put.map(c => [c, { seat: 0, house: false }])); expect(cottageSpots(s, 0)).toEqual([]); put.slice(0, 4).forEach(c => { s.homes[c].house = true; }); expect(houseSpots(s, 0)).toEqual([]);
  });
  it('refuses nonsense', () => { const s = mid([[9, 9, 9, 9, 9]]); no(s, 0, { do: 'build', piece: 'castle', at: 0 }); no(s, 0, { do: 'build', piece: 'path', at: 'x' }); no(s, 0, { do: 'fly' }); no(s, 1, { do: 'end' }); no(s, 9, { do: 'end' }); no(s, 0, { do: 'roll' }); no(s, 0, { do: 'steal', from: 1 }); no(s, 0, { do: 'crab', hex: 1 }); s.phase = { is: 'roll' }; for (const a of [{ do: 'end' }, { do: 'buy' }, { do: 'bank', give: 'clay', get: 'wool' }, { do: 'offer', give: pileOf('clay'), get: pileOf('wool') }, { do: 'build', piece: 'path', at: 1 }]) no(s, 0, a); });
});

describe('longest boardwalk', () => {
  const lay = (edges: number[], seat = 0, s = mid([[5, 5, 0, 0, 0], [5, 5, 5, 5, 0]])) => { for (const e of edges) s.paths[e] = seat; return s; };
  it('counts a straight run, a loop and a fork', () => {
    expect(longestRun(lay(trail(7).edges), 0)).toBe(7); expect(longestRun(lay(HEXES[9].edges), 0)).toBe(6);
    const spur = CORNERS[HEXES[9].corners[0]].edges.find(e => !HEXES[9].edges.includes(e))!; expect(longestRun(lay([...HEXES[9].edges, spur]), 0)).toBe(7);
    const c = CORNERS.findIndex(k => k.edges.length === 3); expect(longestRun(lay(CORNERS[c].edges), 0)).toBe(2); expect(longestRun(mid(), 0)).toBe(0);
  });
  it('counts a figure of eight once round each loop', () => expect(longestRun(lay([...new Set([...HEXES[9].edges, ...HEXES[8].edges])]), 0)).toBe(11));
  it('is broken by someone else’s home but not your own', () => { const { corners, edges } = trail(6), s = lay(edges); s.homes = { [corners[2]]: { seat: 1, house: false } }; expect(longestRun(s, 0)).toBe(4); s.homes[corners[2]].seat = 0; expect(longestRun(s, 0)).toBe(6); });
  it('goes to the first with five, stays on a tie, moves when beaten, and is lost when cut', () => {
    const mine = trail(5), s = lay(mine.edges.slice(0, 4)); let t = ok(s, 0, { do: 'build', piece: 'path', at: mine.edges[4] }); expect(t.road).toEqual({ seat: 0, length: 5 }); expect(points(t, 0)).toBe(2);
    const theirs = trail(6, 53); lay(theirs.edges.slice(0, 4), 1, t); t.active = 1; t = ok(t, 1, { do: 'build', piece: 'path', at: theirs.edges[4] }); expect(t.road!.seat).toBe(0); t = ok(t, 1, { do: 'build', piece: 'path', at: theirs.edges[5] }); expect(t.road).toEqual({ seat: 1, length: 6 });
    const cut = lay(mine.edges, 0); cut.road = { seat: 0, length: 5 }; const mid2 = mine.corners[2], side = CORNERS[mid2].edges.find(e => !mine.edges.includes(e))!; cut.paths[side] = 1; cut.active = 1;
    t = ok(cut, 1, { do: 'build', piece: 'cottage', at: mid2 }); expect(t.road).toBeNull();
  });
  it('goes to nobody when the leader is cut and two others tie', () => {
    const s = mid([[], [5, 5, 5, 5, 0]].map(h => (h.length ? h : none()))), a = trail(5); a.edges.forEach(e => { s.paths[e] = 0; }); s.road = { seat: 0, length: 5 };
    const free = (e: number) => EDGES[e].ends.every(c => !a.corners.includes(c)), ring = HEXES.filter(h => h.edges.every(free)); ring[0].edges.slice(0, 5).forEach(e => { s.paths[e] = 2; }); ring.at(-1)!.edges.slice(0, 5).forEach(e => { s.paths[e] = 3; });
    const c = a.corners[2], side = CORNERS[c].edges.find(e => !a.edges.includes(e))!; s.paths[side] = 1; s.active = 1; expect(ok(s, 1, { do: 'build', piece: 'cottage', at: c }).road).toBeNull();
  });
});

describe('trading', () => {
  it('uses the best rate a player has reached', () => { const s = mid(); expect(rate(s, 0, 'clay')).toBe(4); const any = s.board.docks.indexOf(null), clay = s.board.docks.indexOf('clay'); s.homes[DOCKS[any].ends[0]] = { seat: 0, house: false }; expect(rate(s, 0, 'clay')).toBe(3); s.homes[DOCKS[clay].ends[1]] = { seat: 0, house: false }; expect([rate(s, 0, 'clay'), rate(s, 0, 'wool'), rate(s, 1, 'clay')]).toEqual([2, 3, 4]); });
  it('swaps with the bank', () => { const s = mid([[4, 0, 0, 0, 0]]), t = ok(s, 0, { do: 'bank', give: 'timber', get: 'stone' }); expect(t.players[0].hand).toEqual([0, 0, 0, 0, 1]); no(t, 0, { do: 'bank', give: 'timber', get: 'stone' }); no(s, 0, { do: 'bank', give: 'timber', get: 'timber' }); no(s, 0, { do: 'bank', give: 'gold', get: 'clay' }); s.bank[4] = 0; no(s, 0, { do: 'bank', give: 'timber', get: 'stone' }); });
  it('runs an offer through yes, no, counter and agree', () => {
    const s = mid([[2, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0]]); let t = ok(s, 0, { do: 'offer', give: pileOf('timber'), get: pileOf('clay') }); expect(waitingFor(t)).toEqual([1, 2, 3, 0]);
    no(t, 2, { do: 'answer', is: 'yes' }); no(t, 0, { do: 'answer', is: 'yes' }); no(t, 1, { do: 'answer', is: 'maybe' }); no(t, 0, { do: 'agree', with: 1 }); no(t, 0, { do: 'agree', with: 'length' });
    t = ok(t, 1, { do: 'answer', is: 'yes' }); t = ok(t, 3, { do: 'answer', is: 'no' }); no(t, 0, { do: 'agree', with: 3 }); no(t, 2, { do: 'answer', is: 'counter', give: pileOf('timber', 2), get: pileOf('stone') }); no(t, 2, { do: 'answer', is: 'counter', give: 'x', get: pileOf('stone') });
    t = ok(t, 2, { do: 'answer', is: 'counter', give: pileOf('timber', 2), get: pileOf('wool') }); expect(ok(t, 0, { do: 'agree', with: 1 }).players[0].hand).toEqual([1, 1, 0, 0, 0]); const u = ok(t, 0, { do: 'agree', with: 2 }); expect([u.players[0].hand, u.players[2].hand]).toEqual([[0, 0, 1, 0, 0], [2, 0, 0, 0, 0]]); expect(u.offer).toBeNull(); no(u, 1, { do: 'answer', is: 'yes' });
  });
  it('turns down gifts, swaps for the same thing, cards nobody has and pestering', () => {
    let s = mid([[3, 0, 0, 0, 0]]); no(s, 0, { do: 'offer', give: pileOf('timber'), get: none() }); no(s, 0, { do: 'offer', give: pileOf('timber'), get: pileOf('timber') }); no(s, 0, { do: 'offer', give: pileOf('clay'), get: pileOf('wool') }); no(s, 0, { do: 'offer', give: [1.5, 0, 0, 0, 0], get: pileOf('wool') }); no(s, 0, { do: 'withdraw' });
    for (let i = 0; i < 6; i++) { s = ok(s, 0, { do: 'offer', give: pileOf('timber'), get: pileOf('wool') }); s = ok(s, 0, { do: 'withdraw' }); } no(s, 0, { do: 'offer', give: pileOf('timber'), get: pileOf('wool') });
  });
  it('drops an offer when its owner spends the cards', () => { let s = mid([[4, 0, 0, 0, 0], [0, 1, 0, 0, 0]]); s = ok(s, 0, { do: 'offer', give: pileOf('timber'), get: pileOf('clay') }); expect(ok(s, 0, { do: 'bank', give: 'timber', get: 'wool' }).offer).toBeNull(); });
});

describe('cards', () => {
  const held = (kind: string, hands: number[][] = [], turn = 1) => { const s = mid(hands); s.players[0].cards = [{ kind: kind as 'net', turn }]; return s; };
  it('are bought, kept a turn, then played once', () => {
    let s = mid([[0, 0, 2, 2, 2]]); s.deck = ['net', 'net']; s = ok(s, 0, { do: 'buy' }); s = ok(s, 0, { do: 'buy' }); no(s, 0, { do: 'buy' }); no(s, 0, { do: 'play', card: 'net' }); s.turn = 6; s = ok(s, 0, { do: 'play', card: 'net' }); no(s, 0, { do: 'end' }); s = ok(s, 0, { do: 'crab', hex: crabSpots(s, 0)[0] }); no(s, 0, { do: 'play', card: 'net' }); s = mid([[0, 0, 0, 1, 1]]); no(s, 0, { do: 'buy' });
  });
  it('let a net be played before rolling, then go back to the roll', () => { const s = held('net'); s.phase = { is: 'roll' }; const t = ok(ok(s, 0, { do: 'play', card: 'net' }), 0, { do: 'crab', hex: (s.crab + 1) % 19 }); expect(t.phase.is).toBe('roll'); });
  it('give the Crab Patrol to the first with three nets, and move it when beaten', () => {
    const s = held('net'); s.players[0].nets = 2; let t = ok(s, 0, { do: 'play', card: 'net' }); expect(t.patrol).toEqual({ seat: 0, size: 3 }); expect(points(t, 0)).toBe(2);
    t = structuredClone(t); t.phase = { is: 'main' }; t.active = 1; t.played = false; t.players[1].nets = 2; t.players[1].cards = [{ kind: 'net', turn: 1 }, { kind: 'net', turn: 1 }]; t = ok(t, 1, { do: 'play', card: 'net' }); expect(t.patrol!.seat).toBe(0); t.phase = { is: 'main' }; t.played = false; t = ok(t, 1, { do: 'play', card: 'net' }); expect(t.patrol).toEqual({ seat: 1, size: 4 });
  });
  it('lay two free paths with carpenters', () => { const s = held('carpenters'); no(s, 0, { do: 'play', card: 'carpenters' }); s.homes = { 20: { seat: 0, house: false } }; let t = ok(s, 0, { do: 'play', card: 'carpenters' }); no(t, 0, { do: 'build', piece: 'cottage', at: 0 }); t = ok(t, 0, { do: 'build', piece: 'path', at: pathSpots(t, 0)[0] }); expect(t.phase).toMatchObject({ is: 'paths', left: 1 }); t = ok(t, 0, { do: 'build', piece: 'path', at: pathSpots(t, 0)[0] }); expect(t.phase.is).toBe('main'); expect(t.bank).toEqual(s.bank); });
  it('bring two cards on the supply ship', () => { const s = held('ship'); expect(ok(s, 0, { do: 'play', card: 'ship', take: [1, 0, 0, 0, 1] }).players[0].hand).toEqual([1, 0, 0, 0, 1]); no(s, 0, { do: 'play', card: 'ship', take: [3, 0, 0, 0, 0] }); no(s, 0, { do: 'play', card: 'ship' }); s.bank = [1, 0, 0, 0, 0]; no(s, 0, { do: 'play', card: 'ship', take: [0, 1, 0, 0, 0] }); expect(ok(s, 0, { do: 'play', card: 'ship', take: [1, 0, 0, 0, 0] }).bank).toEqual(none()); });
  it('collect everything of one kind with harbour tax', () => { const s = held('tax', [none(), [3, 1, 0, 0, 0], [2, 0, 0, 0, 0]]), t = ok(s, 0, { do: 'play', card: 'tax', resource: 'timber' }); expect(t.players.map(p => p.hand[0])).toEqual([5, 0, 0, 0]); check({ ...t, homes: {} }); no(s, 0, { do: 'play', card: 'tax', resource: 'gold' }); });
  it('never let a lighthouse be played', () => { no(held('landmark'), 0, { do: 'play', card: 'landmark' }); });
});

describe('winning', () => {
  it('counts secret lighthouses, ends the game and shows them', () => {
    const s = mid([[0, 0, 0, 2, 3]], { target: 3 }); s.homes = { 0: { seat: 0, house: false } }; s.players[0].cards = [{ kind: 'landmark', turn: 5 }]; const see = (t: State) => viewFor(t, 1, { version: 1, deadline: 0, bot: [], away: [] }).seats[0].points; expect(see(s)).toBe(1);
    const t = ok(s, 0, { do: 'build', piece: 'house', at: 0 }); expect(t.phase).toEqual({ is: 'over', winner: 0 }); expect(see(t)).toBe(3); expect(waitingFor(t)).toEqual([]); no(t, 0, { do: 'end' });
  });
  it('only happens on your own turn', () => { const s = mid([], { target: 3 }); s.homes = Object.fromEntries([0, 10, 20].map(c => [c, { seat: 1, house: false }])); s.active = 0; const t = ok(s, 0, { do: 'end' }); expect(t.phase).toEqual({ is: 'over', winner: 1 }); });
});

describe('what players can see', () => {
  it('never includes other hands, card kinds, the deck, the dice or the seed', () => {
    const s = mid([[1, 2, 0, 0, 0], [0, 0, 3, 0, 0]]); s.players[1].cards = [{ kind: 'tax', turn: 1 }]; const v = viewFor(s, 0, { version: 3, deadline: 0, bot: [], away: [] });
    expect(Object.keys(v)).not.toEqual(expect.arrayContaining(['players'])); for (const k of ['players', 'rng', 'diceDeck']) expect(k in v).toBe(false); expect(v.deck).toBe(25); expect(v.seats[1]).toMatchObject({ cards: 3, secrets: 1, points: 0 }); expect(JSON.stringify(v)).not.toContain('"tax"'); expect(v.hand).toEqual([1, 2, 0, 0, 0]);
  });
});

describe('whole matches', () => {
  it('replays to the same end from the seed and moves', () => { const m = playOut(12); let s = newGame(m.chairs.map(c => c.name), { dice: 'balanced', friendlyCrab: false }, 12); for (const [seat, a] of m.log) s = ok(s, seat, a); expect(s).toEqual(m.state); });
  it.each([2, 3, 4])('finishes 12 games with %i players and no illegal states', n => { for (let i = 1; i <= 12; i++) expect(playOut(i * 7, n).state.phase.is).toBe('over'); });
});
