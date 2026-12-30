// Games against bots, run and saved on this device. Works with no connection.
import { due, look, play, startMatch, tick, type Match, type Move } from '@/core/match';
import { botName, LEVELS } from '@/core/room';
import type { Level } from '@/core/bot';
import { DEFAULTS, type Options } from '@/core/engine';
import { app, type Table } from './store';

const KEY = 'hb:practice', SETUP = 'hb:setup';
/** The only person at the table. */
const mine = (m: Match) => m.chairs.findIndex(c => c.bot === null);
export interface Setup { level: Level; rivals: number; opts: Options }
let match: Match | null = null, timer: ReturnType<typeof setTimeout> | undefined;

export function lastSetup(): Setup {
  const start: Setup = { level: 'normal', rivals: 3, opts: DEFAULTS };
  try { const s = JSON.parse(localStorage.getItem(SETUP) ?? 'null') as Setup | null; if (s && LEVELS.includes(s.level)) return { level: s.level, rivals: s.rivals, opts: { ...DEFAULTS, ...s.opts } }; } catch { /* use the usual */ }
  return start;
}
function put(m: Match) {
  match = m;
  try { if (m.state.phase.is === 'over') localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* can't save here, play on */ }
  app.show(look(m, mine(m)));
  clearTimeout(timer);
  const at = due(m);
  if (at) timer = setTimeout(() => { const next = match && tick(match, Date.now()); if (next) put(next); else if (match) put(match); }, Math.max(30, at - Date.now()));
}
const table: Table = {
  online: false, skew: () => 0,
  async send(m: Move) { const next = match && play(match, mine(match), m, Date.now()); if (!next || typeof next === 'string') return next ?? 'The game has gone.'; put(next); return null; },
  leave() { clearTimeout(timer); match = null; app.set({ view: null, table: null, panel: null }); },
  again() { startPractice(lastSetup(), match ? match.chairs[mine(match)].name : 'You'); },
};
export function startPractice(s: Setup, name: string) {
  try { localStorage.setItem(SETUP, JSON.stringify(s)); } catch { /* fine */ }
  const chairs: { name: string; bot: Level | null }[] = [{ name, bot: null }];
  while (chairs.length <= s.rivals) chairs.push({ name: botName(chairs.map(c => c.name)), bot: s.level });
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  chairs.splice(seed % chairs.length, 0, chairs.shift()!); // nobody always goes first
  app.set({ table, panel: null, view: null, peek: false });
  put(startMatch(chairs, s.opts, seed, Date.now()));
}
function saved(): Match | null {
  try { const m = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Match | null; return m?.state?.v === 1 && m.state.phase.is !== 'over' ? m : null; } catch { return null; }
}
export const hasSaved = () => saved() !== null;
export function resume() {
  const m = saved(), now = Date.now();
  if (!m) return;
  app.set({ table, panel: null });
  put({ ...m, changed: now, askUntil: m.askUntil ? now + 20_000 : 0, deadline: m.deadline ? now + m.state.opts.timer * 1000 : 0 }); // closing the page pauses the clock
}
