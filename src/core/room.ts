// A private room before the game starts. Pure, so the server and the tests share it.
import { DEFAULTS, type Options } from './engine';
import type { Level } from './bot';

export interface Spot { /** null for a bot. */ uid: string | null; name: string; bot: Level | null }
export interface Room { code: string; host: string; spots: Spot[]; opts: Options; open: boolean; /** How many games this room has started. */ game: number }
export type RoomAction =
  | { do: 'join'; name: string } | { do: 'leave' } | { do: 'remove'; spot: number } | { do: 'bot'; level: Level } | { do: 'level'; spot: number; level: Level }
  | { do: 'opts'; opts: Partial<Options> } | { do: 'start' } | { do: 'again' };

export const SEATS = 4, LEVELS: Level[] = ['easy', 'normal', 'hard'], TIMERS = [45, 90, 150];
const BOTS = ['Hetty', 'Truffle', 'Buttons', 'Woolly', 'Barnaby', 'Clementine'];
/** No letters or digits that look alike. */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE = /^[A-HJKMNP-Z2-9]{6}$/;

/** What is wrong with a name, or null if it's fine. */
export function nameProblem(name: unknown): string | null {
  if (typeof name !== 'string') return 'Type a name.';
  if (name.trim() !== name || name.length < 2 || name.length > 14) return 'Names are 2 to 14 letters long.';
  return /^[\p{L}\p{N}][\p{L}\p{N} '-]*$/u.test(name) ? null : 'Use letters, numbers and spaces.';
}
/** Fills in anything missing and throws away anything that isn't on the menu. */
export function readOptions(raw: unknown, base: Options = DEFAULTS): Options {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Options>, whole = (n: unknown, lo: number, hi: number, or: number) => (Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi ? (n as number) : or);
  return {
    target: whole(o.target, 5, 15, base.target), handLimit: whole(o.handLimit, 5, 12, base.handLimit), timer: o.timer !== undefined && [0, ...TIMERS].includes(o.timer) ? o.timer : base.timer,
    dice: o.dice === 'fair' || o.dice === 'balanced' ? o.dice : base.dice, friendlyCrab: typeof o.friendlyCrab === 'boolean' ? o.friendlyCrab : base.friendlyCrab,
  };
}
export const newRoom = (code: string, host: string, name: string): Room => ({ code, host, spots: [{ uid: host, name, bot: null }], opts: { ...DEFAULTS, timer: 90 }, open: true, game: 0 });
export const botName = (taken: string[]) => BOTS.find(b => !taken.includes(b)) ?? 'Bot';

/** Returns the new room, or why it wasn't allowed. A room with no people left comes back with no spots. */
export function changeRoom(room: Room, uid: string, a: RoomAction): Room | string {
  const at = room.spots.findIndex(s => s.uid === uid), host = room.host === uid, names = room.spots.map(s => s.name);
  if (a.do === 'join') {
    const wrong = nameProblem(a.name);
    if (wrong) return wrong;
    if (at >= 0) return room;
    if (!room.open) return 'That game has already started.';
    if (room.spots.length >= SEATS) return 'That room is full.';
    let name = a.name;
    for (let n = 2; names.includes(name); n++) name = `${a.name.slice(0, 12)} ${n}`;
    return { ...room, spots: [...room.spots, { uid, name, bot: null }] };
  }
  if (at < 0) return 'You are not in this room.';
  if (a.do === 'leave') {
    // During a game the seat stays, with a bot in it.
    const spots = room.open ? room.spots.filter((_, i) => i !== at) : room.spots.map((s, i) => (i === at ? { ...s, uid: null, bot: 'normal' as const } : s)), next = spots.find(s => s.uid);
    return next ? { ...room, spots, host: host ? next.uid! : room.host } : { ...room, spots: [] };
  }
  if (!host) return 'Only the host can do that.';
  if (a.do === 'again') return room.open ? 'The game hasn’t started yet.' : { ...room, open: true };
  if (!room.open) return 'That game has already started.';
  switch (a.do) {
    case 'bot':
      if (room.spots.length >= SEATS) return 'That room is full.';
      return LEVELS.includes(a.level) ? { ...room, spots: [...room.spots, { uid: null, name: botName(names), bot: a.level }] } : 'Pick a level.';
    case 'level': return room.spots[a.spot]?.bot && LEVELS.includes(a.level) ? { ...room, spots: room.spots.map((s, i) => (i === a.spot ? { ...s, bot: a.level } : s)) } : 'That isn’t a bot.';
    case 'remove': return a.spot !== at && room.spots[a.spot] ? { ...room, spots: room.spots.filter((_, i) => i !== a.spot) } : 'You can’t remove them.';
    // Rooms always have a timer, so one person walking off can't freeze everyone else.
    case 'opts': { const opts = readOptions(a.opts, room.opts); return { ...room, opts: { ...opts, timer: opts.timer || room.opts.timer } }; }
    case 'start': return room.spots.length < 2 ? 'You need at least two players. Add a bot or share the link.' : { ...room, open: false, game: room.game + 1 };
    default: return 'That move makes no sense.';
  }
}
