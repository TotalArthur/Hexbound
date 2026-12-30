// The rules. A pure reducer: S(k+1) = f(S(k), a(k)). No clock, no network, no Math.random, so a seed and a list of moves replays any match.
import { CORNERS, deal, DOCKS, EDGES, HEXES, RESOURCES, shuffle, type Board, type Pile, type Resource } from './board';

export type CardKind = 'net' | 'landmark' | 'carpenters' | 'ship' | 'tax';
export type Piece = 'path' | 'cottage' | 'house' | 'card';
/** What each thing costs, in the order timber, clay, wool, wheat, stone. */
export const COST: Record<Piece, Pile> = { path: [1, 1, 0, 0, 0], cottage: [1, 1, 1, 1, 0], house: [0, 0, 0, 2, 3], card: [0, 0, 1, 1, 1] };
export const LIMIT = { path: 15, cottage: 5, house: 4 } as const;
export const DECK: Record<CardKind, number> = { net: 14, landmark: 5, carpenters: 2, ship: 2, tax: 2 };
const BANK = 19, MAX_OFFERS = 6;

export interface Options {
  /** Points needed to win. */ target: number;
  /** Holding more cards than this when a 7 comes up costs you half. */ handLimit: number;
  dice: 'fair' | 'balanced';
  /** Players on fewer than 3 points can't be pinched. */ friendlyCrab: boolean;
  /** Seconds for each turn, or 0 for no limit. */ timer: number;
}
export const DEFAULTS: Options = { target: 10, handLimit: 7, dice: 'balanced', friendlyCrab: true, timer: 0 };

export interface Card { kind: CardKind; /** Turn it was bought on. It can't be played until a later one. */ turn: number }
export type Answer = { is: 'wait' | 'yes' | 'no' } | { is: 'counter'; give: Pile; get: Pile };
/** An open offer. give and get are from the point of view of the player whose turn it is, as they are in a counter. */
export interface Offer { give: Pile; get: Pile; answers: (Answer | null)[] }
export type Phase =
  | { is: 'setup'; round: 0 | 1; place: 'cottage' | 'path'; at: number }
  | { is: 'roll' } | { is: 'main' }
  | { is: 'discard'; owed: number[] }
  | { is: 'crab'; back: 'roll' | 'main' }
  | { is: 'steal'; from: number[]; back: 'roll' | 'main' }
  | { is: 'paths'; left: number; back: 'roll' | 'main' }
  | { is: 'over'; winner: number };

export type Event = { n: number } & (
  | { is: 'built'; seat: number; piece: 'path' | 'cottage' | 'house'; at: number }
  | { is: 'rolled'; seat: number; dice: [number, number] }
  | { is: 'got'; seat: number; pile: Pile }
  | { is: 'short'; resource: number }
  | { is: 'dropped'; seat: number; pile: Pile }
  | { is: 'crab'; seat: number; hex: number }
  | { is: 'stole'; seat: number; from: number; /** Only the two players involved can see this. */ resource: number | null }
  | { is: 'bought'; seat: number }
  | { is: 'played'; seat: number; kind: CardKind }
  | { is: 'taxed'; seat: number; resource: number; count: number }
  | { is: 'offered'; seat: number; give: Pile; get: Pile }
  | { is: 'traded'; seat: number; /** -1 is the bank. */ with: number; give: Pile; get: Pile }
  | { is: 'award'; seat: number; award: 'road' | 'patrol' }
  | { is: 'turn'; seat: number }
  | { is: 'won'; seat: number });
type News = Event extends infer E ? (E extends unknown ? Omit<E, 'n'> : never) : never;

export interface Player { name: string; hand: Pile; cards: Card[]; nets: number }
export interface Stats { rolls: number[]; got: number[]; stolen: number[]; lost: number[]; traded: number[]; dropped: number[] }
/** Everything on the table that all players can see. */
export interface Table {
  opts: Options; board: Board; crab: number;
  homes: Record<number, { seat: number; house: boolean }>;
  paths: Record<number, number>;
  bank: Pile; phase: Phase; turn: number; active: number; dice: [number, number] | null;
  played: boolean; offer: Offer | null; offers: number;
  road: { seat: number; length: number } | null; patrol: { seat: number; size: number } | null;
  events: Event[]; stats: Stats;
}
export interface State extends Table { v: 1; rng: number; deck: CardKind[]; diceDeck: number[]; players: Player[] }

export type Action =
  | { do: 'build'; piece: 'path' | 'cottage' | 'house'; at: number }
  | { do: 'roll' } | { do: 'end' } | { do: 'buy' }
  | { do: 'discard'; pile: Pile }
  | { do: 'crab'; hex: number } | { do: 'steal'; from: number }
  | { do: 'play'; card: 'net' } | { do: 'play'; card: 'carpenters' } | { do: 'play'; card: 'ship'; take: Pile } | { do: 'play'; card: 'tax'; resource: Resource }
  | { do: 'bank'; give: Resource; get: Resource }
  | { do: 'offer'; give: Pile; get: Pile } | { do: 'withdraw' }
  | { do: 'answer'; is: 'yes' | 'no' } | { do: 'answer'; is: 'counter'; give: Pile; get: Pile }
  | { do: 'agree'; with: number };

// ---------- piles ----------
export const none = (): Pile => [0, 0, 0, 0, 0];
export const count = (p: Pile) => p.reduce((a, b) => a + b, 0);
export const covers = (hand: Pile, cost: Pile) => cost.every((n, i) => hand[i] >= n);
export const pileOf = (r: Resource, n = 1): Pile => RESOURCES.map(k => (k === r ? n : 0));
const move = (from: Pile, to: Pile, p: Pile) => p.forEach((n, i) => { from[i] -= n; to[i] += n; });
const isPile = (p: unknown): p is Pile => Array.isArray(p) && p.length === 5 && p.every(n => Number.isInteger(n) && n >= 0 && n <= 95);
const isResource = (r: unknown): r is Resource => RESOURCES.includes(r as Resource);
const isIndex = (n: unknown, list: readonly unknown[]): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < list.length;

// ---------- what is allowed where ----------
export const piecesLeft = (t: Table, seat: number) => {
  const mine = Object.values(t.homes).filter(h => h.seat === seat), houses = mine.filter(h => h.house).length;
  return { path: LIMIT.path - Object.values(t.paths).filter(s => s === seat).length, cottage: LIMIT.cottage - (mine.length - houses), house: LIMIT.house - houses };
};
const roomy = (t: Table, c: number) => !t.homes[c] && CORNERS[c].near.every(n => !t.homes[n]);
/** Corners where this player could put a cottage. */
export const cottageSpots = (t: Table, seat: number, setup = t.phase.is === 'setup') =>
  !setup && piecesLeft(t, seat).cottage < 1 ? [] : CORNERS.flatMap((c, i) => (roomy(t, i) && (setup || c.edges.some(e => t.paths[e] === seat)) ? [i] : []));
export const houseSpots = (t: Table, seat: number) => (piecesLeft(t, seat).house < 1 ? [] : Object.keys(t.homes).map(Number).filter(c => t.homes[c].seat === seat && !t.homes[c].house));
/** Edges where this player could lay a path. A path can't carry on through someone else's home. */
export function pathSpots(t: Table, seat: number): number[] {
  if (t.phase.is === 'setup') { const { at } = t.phase; return at < 0 ? [] : CORNERS[at].edges.filter(e => t.paths[e] === undefined); }
  if (piecesLeft(t, seat).path < 1) return [];
  return EDGES.flatMap((e, i) => (t.paths[i] === undefined && e.ends.some(c => (t.homes[c] ? t.homes[c].seat === seat : CORNERS[c].edges.some(o => t.paths[o] === seat))) ? [i] : []));
}
export const homesOn = (t: Table, hex: number) => HEXES[hex].corners.flatMap(c => (t.homes[c] ? [t.homes[c]] : []));
/** Points everyone can see. Landmark cards stay secret until the end. */
export function shownPoints(t: Table, seat: number) {
  const homes = Object.values(t.homes).reduce((s, h) => s + (h.seat === seat ? (h.house ? 2 : 1) : 0), 0);
  return homes + (t.road?.seat === seat ? 2 : 0) + (t.patrol?.seat === seat ? 2 : 0);
}
export const points = (s: State, seat: number) => shownPoints(s, seat) + s.players[seat].cards.filter(c => c.kind === 'landmark').length;
/** Tiles the crab may scuttle to. */
export function crabSpots(t: Table, seat: number): number[] {
  const all = HEXES.map((_, i) => i).filter(i => i !== t.crab);
  if (!t.opts.friendlyCrab) return all;
  const kind = all.filter(i => homesOn(t, i).every(h => h.seat === seat || shownPoints(t, h.seat) > 2));
  return kind.length ? kind : all;
}
/** Cards the bank or a harbour wants for one of anything else. */
export function rate(t: Table, seat: number, r: Resource): 2 | 3 | 4 {
  let best: 2 | 3 | 4 = 4;
  DOCKS.forEach((d, i) => { if (d.ends.some(c => t.homes[c]?.seat === seat)) { if (t.board.docks[i] === r) best = 2; else if (t.board.docks[i] === null && best > 3) best = 3; } });
  return best;
}
/** Longest unbroken run of one player's paths. Each path counts once, and someone else's home breaks the run. */
export function longestRun(t: Pick<Table, 'paths' | 'homes'>, seat: number): number {
  const used = new Set<number>();
  const from = (c: number): number => {
    let best = 0;
    for (const e of CORNERS[c].edges) if (t.paths[e] === seat && !used.has(e)) {
      const [a, b] = EDGES[e].ends, on = a === c ? b : a;
      used.add(e);
      best = Math.max(best, 1 + (t.homes[on] && t.homes[on].seat !== seat ? 0 : from(on)));
      used.delete(e);
    }
    return best;
  };
  return Math.max(0, ...new Set(Object.keys(t.paths).filter(e => t.paths[+e] === seat).flatMap(e => EDGES[+e].ends)).values().map(from));
}
/** Players who have to do something before the game can move on. */
export function waitingFor(t: Table): number[] {
  if (t.phase.is === 'over') return [];
  if (t.phase.is === 'discard') return t.phase.owed.flatMap((n, i) => (n ? [i] : []));
  const asked = t.offer?.answers.flatMap((a, i) => (a?.is === 'wait' ? [i] : [])) ?? [];
  return [...asked, t.active];
}

// ---------- running the game ----------
export function newGame(names: string[], opts: Partial<Options>, seed: number): State {
  const n = names.length, s = { rng: seed >>> 0 } as State, dice = () => roll(s);
  const board = deal(dice), deck = shuffle(Object.entries(DECK).flatMap(([k, c]) => Array<CardKind>(c).fill(k as CardKind)), dice);
  return {
    v: 1, rng: s.rng, opts: { ...DEFAULTS, ...opts }, board, crab: board.land.indexOf('cove'), homes: {}, paths: {}, bank: Array(5).fill(BANK),
    deck, diceDeck: [],
    players: names.map(name => ({ name, hand: none(), cards: [], nets: 0 })), phase: { is: 'setup', round: 0, place: 'cottage', at: -1 },
    turn: 0, active: 0, dice: null, played: false, offer: null, offers: 0, road: null, patrol: null, events: [],
    stats: { rolls: Array(13).fill(0), got: Array(n).fill(0), stolen: Array(n).fill(0), lost: Array(n).fill(0), traded: Array(n).fill(0), dropped: Array(n).fill(0) },
  };
}
/** Next number in the sequence, from 0 up to 1 (mulberry32). */
function roll(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export type Result = { ok: true; state: State } | { ok: false; why: string };
class Refused extends Error {}
const need: (ok: unknown, why: string) => asserts ok = (ok, why) => { if (!ok) throw new Refused(why); };

/** Plays one move. The state passed in is never changed. */
export function apply(state: State, seat: number, a: Action): Result {
  const s = structuredClone(state);
  try { act(s, seat, a); return { ok: true, state: s }; } catch (e) {
    if (e instanceof Refused) return { ok: false, why: e.message };
    throw e;
  }
}
const KEEP = 90; // events kept for the log
function tell(s: State, e: News) { s.events.push({ ...e, n: (s.events.at(-1)?.n ?? 0) + 1 } as Event); if (s.events.length > KEEP) s.events.shift(); }
const pay = (s: State, seat: number, p: Pile) => move(s.players[seat].hand, s.bank, p);
const canRest = (is: string): is is 'roll' | 'main' => is === 'roll' || is === 'main';

function act(s: State, seat: number, a: Action) {
  need(s.phase.is !== 'over', 'The game has finished.');
  need(isIndex(seat, s.players), 'You are not in this game.');
  const me = s.players[seat], phase = s.phase;

  if (a.do === 'discard') {
    need(phase.is === 'discard' && phase.owed[seat], 'You have nothing to put back.');
    need(isPile(a.pile) && count(a.pile) === phase.owed[seat] && covers(me.hand, a.pile), `Pick ${phase.owed[seat]} cards to put back.`);
    pay(s, seat, a.pile); s.stats.dropped[seat] += count(a.pile); phase.owed[seat] = 0;
    tell(s, { is: 'dropped', seat, pile: a.pile });
    if (!count(phase.owed)) s.phase = { is: 'crab', back: 'main' };
    return;
  }
  if (a.do === 'answer') {
    const { offer } = s;
    need(offer?.answers[seat], 'There is no offer to answer.');
    if (a.is === 'counter') {
      need(isPile(a.give) && isPile(a.get), 'That offer makes no sense.');
      fairSwap(a.give, a.get);
      need(covers(me.hand, a.get), 'You don’t have those cards.');
      offer.answers[seat] = { is: 'counter', give: a.give, get: a.get };
    } else {
      need(a.is === 'yes' || a.is === 'no', 'That answer makes no sense.');
      need(a.is === 'no' || covers(me.hand, offer.get), 'You don’t have those cards.');
      offer.answers[seat] = { is: a.is };
    }
    return;
  }

  need(seat === s.active, 'It isn’t your turn.');
  switch (a.do) {
    case 'build': build(s, seat, a.piece, a.at); break;
    case 'roll': need(phase.is === 'roll', 'You can’t roll now.'); rollDice(s); break;
    case 'crab':
      need(phase.is === 'crab', 'The crab is staying put.');
      need(crabSpots(s, seat).includes(a.hex), 'The crab can’t go there.');
      s.crab = a.hex; tell(s, { is: 'crab', seat, hex: a.hex });
      {
        const from = [...new Set(homesOn(s, a.hex).map(h => h.seat))].filter(o => o !== seat && count(s.players[o].hand) > 0);
        if (from.length > 1) s.phase = { is: 'steal', from, back: phase.back };
        else { s.phase = { is: phase.back }; if (from.length) steal(s, seat, from[0]); }
      }
      break;
    case 'steal':
      need(phase.is === 'steal' && phase.from.includes(a.from), 'You can’t take a card from them.');
      s.phase = { is: phase.back }; steal(s, seat, a.from); break;
    case 'play': playCard(s, seat, a); break;
    case 'buy': {
      need(phase.is === 'main', 'You can’t buy a card now.');
      need(s.deck.length, 'There are no cards left.');
      need(covers(me.hand, COST.card), 'You can’t afford a card yet.');
      pay(s, seat, COST.card); me.cards.push({ kind: s.deck.pop()!, turn: s.turn }); tell(s, { is: 'bought', seat }); break;
    }
    case 'bank': {
      need(phase.is === 'main', 'You can’t trade now.');
      need(isResource(a.give) && isResource(a.get) && a.give !== a.get, 'Pick two different things.');
      const give = pileOf(a.give, rate(s, seat, a.give)), get = pileOf(a.get);
      need(covers(me.hand, give), 'You need more cards for that.');
      need(covers(s.bank, get), 'The bank has run out of that.');
      pay(s, seat, give); move(s.bank, me.hand, get); s.stats.traded[seat]++;
      tell(s, { is: 'traded', seat, with: -1, give, get }); break;
    }
    case 'offer':
      need(phase.is === 'main', 'You can’t trade now.');
      need(isPile(a.give) && isPile(a.get), 'That offer makes no sense.');
      fairSwap(a.give, a.get);
      need(covers(me.hand, a.give), 'You don’t have those cards.');
      need(s.offers < MAX_OFFERS, 'That’s enough offers for one turn.');
      s.offers++; s.offer = { give: a.give, get: a.get, answers: s.players.map((_, i) => (i === seat ? null : { is: 'wait' })) };
      tell(s, { is: 'offered', seat, give: a.give, get: a.get }); break;
    case 'withdraw': need(s.offer, 'There is no offer to take back.'); s.offer = null; break;
    case 'agree': {
      const reply = s.offer?.answers[a.with];
      need(s.offer && (reply?.is === 'yes' || reply?.is === 'counter'), 'They haven’t agreed to that.');
      const { give, get } = reply.is === 'counter' ? reply : s.offer, them = s.players[a.with];
      need(covers(me.hand, give) && covers(them.hand, get), 'Someone no longer has those cards.');
      move(me.hand, them.hand, give); move(them.hand, me.hand, get); s.offer = null; s.stats.traded[seat]++; s.stats.traded[a.with]++;
      tell(s, { is: 'traded', seat, with: a.with, give, get }); break;
    }
    case 'end': need(phase.is === 'main', 'You can’t end your turn yet.'); nextTurn(s, (seat + 1) % s.players.length); break;
    default: need(false, 'That move makes no sense.');
  }
  // Anything but trading talk closes an open offer, as the cards behind it may be gone.
  if (a.do !== 'offer') s.offer = null;
  checkWin(s);
}
function fairSwap(give: Pile, get: Pile) {
  need(count(give) && count(get), 'Both sides have to give something.');
  need(!give.some((n, i) => n && get[i]), 'You can’t swap something for itself.');
}
function checkWin(s: State) {
  if (s.phase.is === 'setup' || s.phase.is === 'over' || points(s, s.active) < s.opts.target) return;
  s.phase = { is: 'over', winner: s.active }; s.offer = null; tell(s, { is: 'won', seat: s.active });
}
function nextTurn(s: State, seat: number) {
  Object.assign(s, { active: seat, turn: s.turn + 1, phase: { is: 'roll' }, dice: null, played: false, offer: null, offers: 0 });
  tell(s, { is: 'turn', seat });
}

function build(s: State, seat: number, piece: Piece, at: number) {
  const { phase } = s, me = s.players[seat];
  if (phase.is === 'setup') {
    need(piece === phase.place, `Place a ${phase.place} first.`);
    if (piece === 'cottage') {
      need(cottageSpots(s, seat).includes(at), 'A cottage can’t go there.');
      s.homes[at] = { seat, house: false }; tell(s, { is: 'built', seat, piece, at });
      if (phase.round === 1) {
        const pile = none();
        for (const h of CORNERS[at].hexes) { const t = s.board.land[h]; if (t !== 'cove') pile[RESOURCES.indexOf(t)]++; }
        move(s.bank, me.hand, pile); s.stats.got[seat] += count(pile); if (count(pile)) tell(s, { is: 'got', seat, pile });
      }
      s.phase = { ...phase, place: 'path', at };
    } else {
      need(pathSpots(s, seat).includes(at), 'A path can’t go there.');
      s.paths[at] = seat; tell(s, { is: 'built', seat, piece: 'path', at });
      // Snake order: 1 2 3 4 4 3 2 1.
      const last = s.players.length - 1, end = phase.round ? 0 : last;
      if (seat !== end) { s.active = seat + (phase.round ? -1 : 1); s.phase = { is: 'setup', round: phase.round, place: 'cottage', at: -1 }; }
      else if (!phase.round) s.phase = { is: 'setup', round: 1, place: 'cottage', at: -1 };
      else nextTurn(s, 0);
    }
    return;
  }
  const free = phase.is === 'paths' && piece === 'path';
  need(phase.is === 'main' || free, 'You can’t build now.');
  need(piece === 'path' || piece === 'cottage' || piece === 'house', 'That can’t be built.');
  need(free || covers(me.hand, COST[piece]), `You can’t afford a ${piece} yet.`);
  need({ path: pathSpots, cottage: cottageSpots, house: houseSpots }[piece](s, seat).includes(at), `A ${piece} can’t go there.`);
  if (!free) pay(s, seat, COST[piece]);
  if (piece === 'path') s.paths[at] = seat; else s.homes[at] = { seat, house: piece === 'house' };
  tell(s, { is: 'built', seat, piece, at });
  if (piece !== 'house') judgeRoad(s);
  if (phase.is === 'paths') { phase.left--; if (!phase.left || !pathSpots(s, seat).length) s.phase = { is: phase.back }; }
}
/** Longest boardwalk: 5 or more, and strictly the most. A tie leaves it with whoever has it, or with nobody. */
function judgeRoad(s: State) {
  const runs = s.players.map((_, i) => longestRun(s, i)), best = Math.max(...runs), held = s.road?.seat;
  if (best < 5) { s.road = null; return; }
  if (held !== undefined && runs[held] === best) { s.road = { seat: held, length: best }; return; }
  const top = runs.flatMap((r, i) => (r === best ? [i] : []));
  s.road = top.length === 1 ? { seat: top[0], length: best } : null;
  if (s.road) tell(s, { is: 'award', seat: s.road.seat, award: 'road' });
}

/** All 36 ways two dice can land. Balanced dice are dealt from this deck and reshuffled when 12 are left. */
const ALL_ROLLS = Array.from({ length: 36 }, (_, i) => i);
function throwDice(s: State): [number, number] {
  let k = Math.floor(roll(s) * 36);
  if (s.opts.dice === 'balanced') {
    if (s.diceDeck.length <= 12) s.diceDeck = shuffle(ALL_ROLLS, () => roll(s));
    k = s.diceDeck.pop()!;
  }
  return [Math.floor(k / 6) + 1, (k % 6) + 1];
}
function rollDice(s: State) {
  const dice = throwDice(s), total = dice[0] + dice[1];
  s.dice = dice; s.stats.rolls[total]++; tell(s, { is: 'rolled', seat: s.active, dice });
  if (total === 7) {
    const owed = s.players.map(p => { const n = count(p.hand); return n > s.opts.handLimit ? Math.floor(n / 2) : 0; });
    s.phase = count(owed) ? { is: 'discard', owed } : { is: 'crab', back: 'main' };
    return;
  }
  const due = s.players.map(none);
  s.board.numbers.forEach((n, h) => { if (n === total && h !== s.crab) for (const o of homesOn(s, h)) due[o.seat][RESOURCES.indexOf(s.board.land[h] as Resource)] += o.house ? 2 : 1; });
  for (let r = 0; r < 5; r++) {
    const want = due.reduce((t, p) => t + p[r], 0);
    if (want <= s.bank[r]) continue;
    // Not enough to go round: one player alone takes what is left, otherwise nobody gets any.
    const owed = due.filter(p => p[r]);
    owed.forEach(p => { p[r] = owed.length === 1 ? s.bank[r] : 0; }); tell(s, { is: 'short', resource: r });
  }
  due.forEach((pile, seat) => { if (count(pile)) { move(s.bank, s.players[seat].hand, pile); s.stats.got[seat] += count(pile); tell(s, { is: 'got', seat, pile }); } });
  s.phase = { is: 'main' };
}
function steal(s: State, seat: number, from: number) {
  const them = s.players[from].hand;
  let k = Math.floor(roll(s) * count(them)), r = 0;
  while (k >= them[r]) k -= them[r++];
  move(them, s.players[seat].hand, pileOf(RESOURCES[r])); s.stats.stolen[seat]++; s.stats.lost[from]++;
  tell(s, { is: 'stole', seat, from, resource: r });
}
function playCard(s: State, seat: number, a: Extract<Action, { do: 'play' }>) {
  const me = s.players[seat], back = s.phase.is;
  need(canRest(back), 'You can’t play a card now.');
  need(!s.played, 'You can only play one card each turn.');
  const i = me.cards.findIndex(c => c.kind === a.card && c.turn < s.turn);
  need(i >= 0 && (a.card as CardKind) !== 'landmark', 'You can’t play that card yet.');
  if (a.card === 'carpenters') need(pathSpots(s, seat).length, 'You have nowhere to lay a path.');
  if (a.card === 'ship') need(isPile(a.take) && count(a.take) === Math.min(2, count(s.bank)) && covers(s.bank, a.take), 'Pick two things the bank still has.');
  if (a.card === 'tax') need(isResource(a.resource), 'Pick what to collect.');
  me.cards.splice(i, 1); s.played = true; tell(s, { is: 'played', seat, kind: a.card });
  if (a.card === 'net') {
    me.nets++; s.phase = { is: 'crab', back };
    if (me.nets >= 3 && me.nets > (s.patrol?.size ?? 0)) { const fresh = s.patrol?.seat !== seat; s.patrol = { seat, size: me.nets }; if (fresh) tell(s, { is: 'award', seat, award: 'patrol' }); }
  } else if (a.card === 'carpenters') s.phase = { is: 'paths', left: Math.min(2, piecesLeft(s, seat).path), back };
  else if (a.card === 'ship') { move(s.bank, me.hand, a.take); s.stats.got[seat] += count(a.take); tell(s, { is: 'got', seat, pile: [...a.take] }); }
  else {
    const r = RESOURCES.indexOf(a.resource); let n = 0;
    s.players.forEach((p, o) => { if (o !== seat && p.hand[r]) { n += p.hand[r]; s.stats.lost[o] += p.hand[r]; move(p.hand, me.hand, pileOf(a.resource, p.hand[r])); } });
    s.stats.stolen[seat] += n; tell(s, { is: 'taxed', seat, resource: r, count: n });
  }
}
