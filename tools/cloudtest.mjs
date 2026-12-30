// npm run test:cloud     plays a room game through the real functions and rules, on the local Firebase emulators.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, setDoc } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
const root = new URL('../', import.meta.url).pathname, file = `${root}node_modules/.cache/bot.mjs`;
await mkdir(`${root}node_modules/.cache`, { recursive: true });
await writeFile(file, (await build({ entryPoints: [`${root}src/core/bot.ts`], bundle: true, write: false, format: 'esm' })).outputFiles[0].text);
const { botMove } = await import(file);

async function person(name) {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-hexbound' }, name), auth = getAuth(app), db = getFirestore(app), fn = getFunctions(app, 'europe-west2');
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080); connectFunctionsEmulator(fn, '127.0.0.1', 5001);
  const uid = (await signInAnonymously(auth)).user.uid, call = n => async d => (await httpsCallable(fn, n)(d)).data;
  return { name, uid, db, create: call('create'), room: call('room'), move: call('move'), nudge: call('nudge'), view: async (code, who = uid) => JSON.parse((await getDoc(doc(db, 'matches', code, 'views', who))).get('json')) };
}
const [ann, bo, cy] = await Promise.all(['Ann', 'Bo', 'Cy'].map(person)), denied = p => assert.rejects(p, e => e.code === 'permission-denied');

const { code } = await ann.create({ name: 'Ann' });
assert.match(code, /^[A-Z2-9]{6}$/);
assert.equal((await bo.room({ code, action: { do: 'join', name: 'Bo' } })).why, undefined);
assert.match((await bo.room({ code, action: { do: 'start' } })).why, /host/);
await ann.room({ code, action: { do: 'opts', opts: { target: 5 } } });
await ann.room({ code, action: { do: 'start' } });
assert.match((await cy.room({ code, action: { do: 'join', name: 'Cy' } })).why, /started/);
console.log('ok  rooms open, fill and start');

await denied(getDoc(doc(ann.db, 'matches', code)));
await denied(getDoc(doc(ann.db, 'matches', code, 'views', bo.uid)));
await denied(getDocs(collection(ann.db, 'rooms')));
await denied(setDoc(doc(ann.db, 'matches', code, 'views', ann.uid), { json: '{}' }));
await denied(setDoc(doc(ann.db, 'rooms', code), { json: '{}' }));
const first = await ann.view(code);
for (const k of ['players', 'rng', 'diceDeck']) assert.ok(!(k in first), `${k} leaked`);
assert.match((await cy.move({ code, move: { do: 'roll' } })).why, /not in this game/);
await assert.rejects(ann.move({ code, move: 'roll' }), e => e.code === 'functions/invalid-argument');
await assert.rejects(ann.move({ code: '../x', move: { do: 'roll' } }), e => e.code === 'functions/invalid-argument');
console.log('ok  nobody can see or change what they shouldn’t');

let moves = 0, slowest = 0;
for (let v = first; v.phase.is !== 'over'; v = await ann.view(code)) {
  assert.ok(moves < 1500, 'game never ended');
  let acted = false;
  for (const p of [ann, bo]) { const m = botMove(await p.view(code), 'hard'); if (m) { const t = Date.now(), r = await p.move({ code, move: m }); slowest = Math.max(slowest, Date.now() - t); assert.equal(r.why, undefined, `${JSON.stringify(m)}: ${r.why}`); moves++; acted = true; break; } }
  assert.ok(acted, `stuck in ${v.phase.is}`);
}
console.log(`ok  a two player game finished in ${moves} moves, slowest ${slowest} ms`);

await ann.room({ code, action: { do: 'again' } }); await ann.room({ code, action: { do: 'bot', level: 'hard' } }); await ann.room({ code, action: { do: 'start' } });
await bo.room({ code, action: { do: 'leave' } });
let v = await ann.view(code);
assert.equal(v.seats.filter(s => s.bot).length, 2);
for (let i = 0; v.active === v.you && i < 4; i++) { await ann.move({ code, move: botMove(v) }); v = await ann.view(code); }
const at = v.version; await ann.nudge({ code, version: at }); await new Promise(r => setTimeout(r, 1000));
await Promise.all([ann.nudge({ code, version: at }), ann.nudge({ code, version: at })]);
assert.equal((await ann.view(code)).version, at + 1, 'two people asking at once should move a bot once');
console.log('ok  rematch, leaving and bots');
process.exit(0);
