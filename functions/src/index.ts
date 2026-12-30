import { randomInt } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, type Transaction } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { shuffle } from '../../src/core/board';
import { look, play, startMatch, tick, vacate, type Match, type Move } from '../../src/core/match';
import { changeRoom, CODE, CODE_LETTERS, nameProblem, newRoom, type Room, type RoomAction } from '../../src/core/room';

initializeApp();
const db = getFirestore(), where = { region: 'europe-west2', maxInstances: 20 };
const dice = () => randomInt(2 ** 32) / 2 ** 32;
const roomDoc = (code: string) => db.doc(`rooms/${code}`), matchDoc = (code: string) => db.doc(`matches/${code}`);
/** Rooms tidy themselves away after two days. Turn on a Firestore TTL policy for `expires` on rooms, matches and views. */
const expires = () => Timestamp.fromMillis(Date.now() + 2 * 86_400_000);

/** Everything about a live game. Only this server can read it. */
interface Held { match: Match; /** Who sits where. null is a bot. */ uids: (string | null)[] }

const who = (r: CallableRequest) => { if (!r.auth) throw new HttpsError('unauthenticated', 'Sign in first.'); return r.auth.uid; };
const codeOf = (r: CallableRequest<{ code?: unknown }>) => { const c = r.data?.code; if (typeof c !== 'string' || !CODE.test(c)) throw new HttpsError('invalid-argument', 'That isn’t a room code.'); return c; };
/** A move or room change, small and with a name. The rules check the rest. */
function command<T>(raw: unknown): T {
  if (!raw || typeof raw !== 'object' || typeof (raw as { do?: unknown }).do !== 'string' || JSON.stringify(raw).length > 500) throw new HttpsError('invalid-argument', 'That request was not understood.');
  return raw as T;
}
/** Saves the game and gives each person their own copy, with everyone else's cards taken out. */
function deal(tx: Transaction, code: string, held: Held) {
  tx.set(matchDoc(code), { json: JSON.stringify(held), expires: expires() });
  held.uids.forEach((uid, seat) => { if (uid) tx.set(matchDoc(code).collection('views').doc(uid), { json: JSON.stringify(look(held.match, seat)), expires: expires() }); });
}
const readMatch = async (tx: Transaction, code: string) => { const s = await tx.get(matchDoc(code)); return s.exists ? (JSON.parse(s.get('json')) as Held) : null; };
const saveRoom = (tx: Transaction, room: Room) => tx.set(roomDoc(room.code), { json: JSON.stringify(room), expires: expires() });

export const create = onCall<{ name?: unknown }>(where, async r => {
  const uid = who(r), name = r.data?.name, why = nameProblem(name);
  if (why) return { now: Date.now(), why };
  for (;;) {
    const code = Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    try { await roomDoc(code).create({ json: JSON.stringify(newRoom(code, uid, name as string)), expires: expires() }); return { now: Date.now(), code }; } catch (e) { if ((e as { code?: number }).code !== 6) throw e; } // 6: already taken
  }
});

/** Joining, leaving, bots, options and starting. */
export const room = onCall<{ code?: unknown; action?: unknown }>(where, async r => {
  const uid = who(r), code = codeOf(r), action = command<RoomAction>(r.data.action);
  return db.runTransaction(async tx => {
    const now = Date.now(), snap = await tx.get(roomDoc(code));
    if (!snap.exists) return { now, why: 'There is no room with that code.' };
    const old = JSON.parse(snap.get('json')) as Room, held = action.do === 'leave' || action.do === 'again' ? await readMatch(tx, code) : null;
    if (action.do === 'again' && held?.match.state.phase.is !== 'over') return { now, why: 'Finish this game first.' };
    const next = changeRoom(old, uid, action);
    if (typeof next === 'string') return { now, why: next };
    if (next === old) return { now };
    if (!next.spots.length) { tx.delete(roomDoc(code)); tx.delete(matchDoc(code)); tx.delete(matchDoc(code).collection('views').doc(uid)); return { now }; }
    if (action.do === 'leave' && !old.open && held) {
      const seat = held.uids.indexOf(uid);
      if (seat >= 0) { deal(tx, code, { match: vacate(held.match, seat, now), uids: held.uids.map((u, i) => (i === seat ? null : u)) }); tx.delete(matchDoc(code).collection('views').doc(uid)); }
    }
    if (action.do === 'start') {
      const chairs = shuffle(next.spots, dice); // nobody always goes first
      deal(tx, code, { match: startMatch(chairs.map(c => ({ name: c.name, bot: c.bot })), next.opts, randomInt(2 ** 32), now), uids: chairs.map(c => c.uid) });
    }
    saveRoom(tx, next);
    return { now };
  });
});

/** The only way to play. The client says what it wants to do and this server, with its own dice and clock, decides what happens. */
export const move = onCall<{ code?: unknown; move?: unknown }>(where, async r => {
  const uid = who(r), code = codeOf(r), wish = command<Move>(r.data.move);
  return db.runTransaction(async tx => {
    const now = Date.now(), held = await readMatch(tx, code), seat = held?.uids.indexOf(uid) ?? -1;
    if (!held || seat < 0) return { now, why: 'You are not in this game.' };
    const next = play(held.match, seat, wish, now);
    if (typeof next === 'string') return { now, why: next };
    if (next !== held.match) deal(tx, code, { ...held, match: next });
    return { now };
  });
});

/** Any player at the table can ask for a bot's move or an overdue turn. It does nothing if someone got there first or it isn't time yet. */
export const nudge = onCall<{ code?: unknown; version?: unknown }>(where, async r => {
  const uid = who(r), code = codeOf(r);
  return db.runTransaction(async tx => {
    const now = Date.now(), held = await readMatch(tx, code);
    if (!held?.uids.includes(uid) || held.match.version !== r.data.version) return { now };
    const next = tick(held.match, now, dice);
    if (next) deal(tx, code, { ...held, match: next });
    return { now };
  });
});
