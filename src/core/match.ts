// A game in progress: the rules plus who is sitting where, turn timers and bots. The browser runs this for practice games and the server runs it for rooms.
import { apply, newGame, waitingFor, type Action, type Options, type State } from './engine';
import { botMove, type Level } from './bot';
import { viewFor, type View } from './view';

export interface Chair { name: string; /** null for a person. */ bot: Level | null; away: boolean; /** Turns in a row that ran out of time. */ slow: number }
export interface Match {
  state: State; chairs: Chair[]; version: number;
  /** Seed and moves so far. Enough to replay the whole game. */ seed: number; log: [number, Action][];
  changed: number; deadline: number; /** When an unanswered offer counts as a no. */ askUntil: number; started: number;
}
/** How long a bot thinks, so people can follow along, in ms. */
const PACE = 950, ASK = 20_000, EXTRA = 30_000;
export type Move = Action | { do: 'back' };

export function startMatch(chairs: Pick<Chair, 'name' | 'bot'>[], opts: Partial<Options>, seed: number, now: number): Match {
  const state = newGame(chairs.map(c => c.name), opts, seed);
  return { state, chairs: chairs.map(c => ({ ...c, away: false, slow: 0 })), version: 1, seed, log: [], changed: now, deadline: state.opts.timer ? now + state.opts.timer * 1000 : 0, askUntil: 0, started: now };
}
const auto = (c: Chair) => c.bot !== null || c.away;

function commit(m: Match, seat: number, a: Action, now: number): Match | string {
  const r = apply(m.state, seat, a);
  if (!r.ok) return r.why;
  const s = r.state, old = m.state, limit = s.opts.timer * 1000;
  let { deadline, askUntil } = m;
  if (s.phase.is === 'over' || !limit) deadline = 0;
  else if (s.turn !== old.turn || s.active !== old.active || s.phase.is === 'setup') deadline = now + limit;
  else if (s.phase.is !== old.phase.is) deadline = Math.max(deadline, now + Math.min(limit, EXTRA)); // a 7 near the end of a turn shouldn't cost you the turn
  if (a.do === 'offer') { askUntil = now + ASK; if (limit) deadline = Math.max(deadline, askUntil + 5000); }
  return { ...m, state: s, version: m.version + 1, log: [...m.log, [seat, a]], changed: now, deadline, askUntil };
}
/** A person makes a move. Returns the new match, or why it wasn't allowed. */
export function play(m: Match, seat: number, move: Move, now: number): Match | string {
  const chair = m.chairs[seat];
  if (!chair || chair.bot) return 'You are not in this game.';
  const here = { ...m, chairs: m.chairs.map((c, i) => (i === seat ? { ...c, away: false, slow: 0 } : c)) };
  if (move.do === 'back') return chair.away ? { ...here, version: m.version + 1, changed: now, deadline: m.deadline && m.state.active === seat ? Math.max(m.deadline, now + EXTRA) : m.deadline } : m;
  return commit(here, seat, move, now);
}
/** What happens by itself next, and when. */
function upcoming(m: Match): { at: number; seat: number; late: boolean } | null {
  const waiting = waitingFor(m.state), { offer, active } = m.state, asking = offer?.answers.some(a => a?.is === 'wait');
  const bot = waiting.find(i => auto(m.chairs[i]) && !(asking && i === active));
  if (bot !== undefined) return { at: m.changed + PACE, seat: bot, late: false };
  const silent = waiting.find(i => i !== active && offer?.answers[i]?.is === 'wait');
  if (silent !== undefined) return { at: m.askUntil, seat: silent, late: false };
  return m.deadline && waiting.length ? { at: m.deadline, seat: waiting[0], late: true } : null;
}
/** When the next automatic step is due, or 0 if the game is waiting on a person with no time limit. */
export const due = (m: Match) => upcoming(m)?.at ?? 0;

/** Takes one automatic step if it is due: a bot's move, an unanswered offer or a turn that ran out. */
export function tick(m: Match, now: number, dice: () => number = Math.random): Match | null {
  const next = upcoming(m);
  if (!next || now < next.at) return null;
  const { seat } = next, chair = m.chairs[seat], done = (r: Match | string) => (typeof r === 'string' ? null : r);
  if (!auto(chair)) {
    if (!next.late) return done(commit(m, seat, { do: 'answer', is: 'no' }, now));
    const slow = chair.slow + 1, main = m.state.phase.is === 'main';
    const after = { ...m, chairs: m.chairs.map((c, i) => (i === seat ? { ...c, slow, away: !main || slow > 1 } : c)) };
    return main ? done(commit(after, seat, { do: 'end' }, now)) : step(after, seat, 'normal', now, dice);
  }
  return step(m, seat, chair.bot ?? 'normal', now, dice);
}
function step(m: Match, seat: number, level: Level, now: number, dice: () => number): Match | null {
  const move = botMove(look(m, seat), level, dice), r = move && commit(m, seat, move, now);
  if (r && typeof r !== 'string') return r;
  // A bot should never get here. If one does, keep the game moving.
  const rest = commit(m, seat, { do: 'end' }, now);
  return typeof rest === 'string' ? null : rest;
}
/** Someone leaves for good and a bot takes the seat. */
export const vacate = (m: Match, seat: number, now: number): Match => ({ ...m, version: m.version + 1, changed: now, chairs: m.chairs.map((c, i) => (i === seat ? { ...c, bot: 'normal', away: false } : c)) });

export interface GameView extends View { /** When to ask for the next automatic step, or 0. */ due: number; started: number }
export const look = (m: Match, seat: number): GameView => ({ ...viewFor(m.state, seat, { version: m.version, deadline: m.deadline, bot: m.chairs.map(c => c.bot !== null), away: m.chairs.map(c => c.away) }), due: due(m), started: m.started });
