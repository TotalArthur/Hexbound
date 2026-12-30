// Rooms for friends. The browser asks the server to act and watches its own view of the game. It never writes to the database.
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getFirestore, onSnapshot } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import type { GameView, Move } from '@/core/match';
import type { Room, RoomAction } from '@/core/room';
import { lastRoom } from './prefs';
import { app, type Lobby, type Table } from './store';

const firebase = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
});
const auth = getAuth(firebase), db = getFirestore(firebase), functions = getFunctions(firebase, 'europe-west2');
if (process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === '1') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080); connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}
interface Said { now: number; why?: string; code?: string }
const call = <T extends object>(name: string) => { const f = httpsCallable<T, Said>(functions, name, { timeout: 15_000 }); return async (data: T) => { const t = Date.now(), r = (await f(data)).data; skew = r.now - (t + Date.now()) / 2; return r; }; };
const create = call<{ name: string }>('create'), room = call<{ code: string; action: RoomAction }>('room'), move = call<{ code: string; move: Move }>('move'), nudge = call<{ code: string; version: number }>('nudge');
let skew = 0, off: (() => void)[] = [], timer: ReturnType<typeof setTimeout> | undefined;

const address = (code: string | null) => history.replaceState(null, '', code ? `?room=${code}` : location.pathname);
function close() { off.forEach(f => f()); off = []; clearTimeout(timer); address(null); lastRoom.set(null); app.set({ room: null, lobby: null, view: null, table: null, panel: null }); }

/** Asks the server for the next bot move or timeout. People take it in turns to ask, so one phone going to sleep doesn't matter. */
function plan(code: string, v: GameView) {
  clearTimeout(timer);
  if (!v.due) return;
  const queue = v.seats.flatMap((s, i) => (s.bot || s.away ? [] : [i])), place = Math.max(0, queue.indexOf(v.you));
  const ask = async () => { try { await nudge({ code, version: v.version }); } catch { /* try again below */ } if (app.get().view?.version === v.version) timer = setTimeout(ask, 4000); };
  timer = setTimeout(ask, Math.max(50, v.due - (Date.now() + skew)) + place * 1500);
}
function watch(code: string, me: string) {
  const say = async (action: RoomAction) => (await room({ code, action })).why ?? null;
  const lobby: Lobby = { me, send: say, leave() { void say({ do: 'leave' }).catch(() => {}); close(); } };
  const table: Table = {
    online: true, skew: () => skew, send: async m => (await move({ code, move: m })).why ?? null, leave: lobby.leave,
    again() { void say({ do: 'again' }).then(why => why && app.toast(why)); },
  };
  address(code); lastRoom.set(code);
  off.push(onSnapshot(doc(db, 'rooms', code), s => {
    const r = s.exists() ? (JSON.parse(s.get('json')) as Room) : null;
    if (!r || !r.spots.some(p => p.uid === me)) { close(); app.toast('You are no longer in that room.'); return; }
    app.set({ room: r, lobby, panel: r.open ? null : app.get().panel, ...(r.open && { view: null, table: null }) });
  }, () => { close(); app.toast('That room can’t be opened.'); }));
  off.push(onSnapshot(doc(db, 'matches', code, 'views', me), s => {
    if (!s.exists()) return;
    const v = JSON.parse(s.get('json')) as GameView, a = app.get();
    if (a.room?.open || (a.view && a.view.started === v.started && a.view.version > v.version)) return;
    if (!a.table) app.set({ table });
    app.show(v); plan(code, v);
  }));
}
const me = async () => { await auth.authStateReady(); return (auth.currentUser ?? (await signInAnonymously(auth)).user).uid; };

/** Opens a new room, or joins one by its code. Returns why it didn't work, or null. */
export async function enter(code: string | null, name: string): Promise<string | null> {
  const uid = await me(), r = code ? await room({ code, action: { do: 'join', name } }) : await create({ name });
  if (r.why) return r.why;
  off.forEach(f => f()); off = [];
  watch(code ?? r.code!, uid);
  return null;
}
