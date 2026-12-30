import { useEffect, useState } from 'react';
import { app, useApp } from '@/client/store';
import { lastRoom, prefs, usePrefs } from '@/client/prefs';
import { hasSaved, lastSetup, resume, startPractice, type Setup } from '@/client/practice';
import { CODE, LEVELS, nameProblem, SEATS, TIMERS, type Room, type RoomAction } from '@/core/room';
import type { Level } from '@/core/bot';
import type { Options } from '@/core/engine';
import { Btn, Field, Icon, Sheet, Switch, Tabs } from './Bits';

export const ONLINE = !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const LEVEL: Record<Level, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const levels = LEVELS.map(l => [l, LEVEL[l]] as const);
const NICE = ['Sandy', 'Breezy', 'Salty', 'Sunny', 'Mossy', 'Pebble'], KIND = ['Gull', 'Otter', 'Turtle', 'Puffin', 'Pelican', 'Seal'];
const any = (a: string[]) => a[Math.floor(Math.random() * a.length)];
/** Everyone gets a name straight away, so nobody has to type to play. */
export const myName = () => { let { name } = prefs.get(); if (nameProblem(name)) { name = `${any(NICE)} ${any(KIND)}`; prefs.set({ name }); } return name; };

export function Home() {
  const [saved] = useState(hasSaved);
  return (
    <main className="home">
      <h1>Hexbound</h1>
      <p>Settle the island, swap with your neighbours and keep that crab off your land.</p>
      <div className="go">
        {saved && <Btn onClick={resume}>Carry on your game</Btn>}
        <Btn tone={saved ? 'wood' : 'green'} onClick={() => app.open('practice')}><Icon id="bot" size={34} />Play bots</Btn>
        <Btn tone="blue" onClick={() => app.open('friends')}><Icon id="friends" size={38} />Play with friends</Btn>
        <div className="row"><Btn tone="wood" small onClick={() => app.open('help')}>How to play</Btn><Btn tone="wood" small onClick={() => app.open('settings')}>Settings</Btn></div>
      </div>
      <small>Made by AWD Labs · v{process.env.NEXT_PUBLIC_VERSION}</small>
    </main>
  );
}
function Rules({ opts, set, locked, room }: { opts: Options; set: (o: Partial<Options>) => void; locked?: boolean; room?: boolean }) {
  const times = [...(room ? [] : [[0, 'Off'] as const]), ...TIMERS.map(t => [t, `${t}s`] as const)];
  return (
    <fieldset disabled={locked} className="rules">
      <Field title="Points to win"><Tabs label="Points to win" value={opts.target} options={[[8, '8'], [10, '10'], [12, '12']]} onChange={target => set({ target })} /></Field>
      <Field title="Turn timer"><Tabs label="Turn timer" value={opts.timer} options={times} onChange={timer => set({ timer })} /></Field>
      <Field title="Balanced dice" note="Dealt from a deck of all 36 rolls, so luck evens out sooner."><Switch label="Balanced dice" on={opts.dice === 'balanced'} onChange={on => set({ dice: on ? 'balanced' : 'fair' })} /></Field>
      <Field title="Friendly crab" note="Leaves anyone with fewer than 3 points alone."><Switch label="Friendly crab" on={opts.friendlyCrab} onChange={friendlyCrab => set({ friendlyCrab })} /></Field>
    </fieldset>
  );
}
export function Practice() {
  const [s, set] = useState<Setup>(lastSetup);
  return (
    <Sheet title="Play bots" icon="bot">
      <Field title="Bots play"><Tabs label="Bot level" value={s.level} options={levels} onChange={level => set({ ...s, level })} /></Field>
      <Field title="Rivals"><Tabs label="Rivals" value={s.rivals} options={[[1, '1'], [2, '2'], [3, '3']]} onChange={rivals => set({ ...s, rivals })} /></Field>
      <Rules opts={s.opts} set={o => set({ ...s, opts: { ...s.opts, ...o } })} />
      <div className="foot"><Btn onClick={() => startPractice(s, myName())}>Start game</Btn></div>
    </Sheet>
  );
}
const NameBox = ({ name, set }: { name: string; set: (s: string) => void }) => <label className="name"><h3>Your name</h3><input value={name} maxLength={14} autoComplete="off" onChange={e => set(e.target.value)} /></label>;
const invited = () => { const c = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('room')?.toUpperCase(); return c && CODE.test(c) ? c : ''; };
export const hasInvite = () => !!invited();

export function Friends() {
  const [name, setName] = useState(myName), [code, setCode] = useState(invited), [busy, setBusy] = useState(false), [why, setWhy] = useState('');
  if (!ONLINE) return <Sheet title="Play with friends" icon="friends"><p>Rooms run on our game server, and it isn’t switched on in this version yet. You can still play bots, with no connection needed.</p><div className="foot"><Btn onClick={() => app.open('practice')}>Play bots</Btn></div></Sheet>;
  const go = async (c: string | null) => {
    const wrong = nameProblem(name.trim()) ?? (c !== null && !CODE.test(c) ? 'Room codes are six letters and numbers.' : null);
    if (wrong) { setWhy(wrong); return; }
    setBusy(true); setWhy(''); prefs.set({ name: name.trim() });
    try { setWhy((await (await import('@/client/cloud')).enter(c, name.trim())) ?? ''); } catch (e) { console.warn(e); setWhy('No connection. Check your internet and try again.'); }
    setBusy(false);
  };
  useEffect(() => { if (code && lastRoom.take() === code) void go(code); }, []);
  return (
    <Sheet title="Play with friends" icon="friends">
      <NameBox name={name} set={setName} />
      <label className="name"><h3>Got a room code?</h3><span className="row"><input value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" placeholder="ABC234" onChange={e => setCode(e.target.value.toUpperCase().trim())} /><Btn tone="blue" disabled={busy || !code} onClick={() => void go(code)}>Join</Btn></span></label>
      {why && <p className="bad" role="alert">{why}</p>}
      <div className="foot"><Btn disabled={busy} onClick={() => void go(null)}>{busy ? 'One moment' : 'Open a new room'}</Btn></div>
    </Sheet>
  );
}
export function Lobby({ room }: { room: Room }) {
  const { lobby } = useApp(), [copied, setCopied] = useState(false), host = room.host === lobby?.me, link = `${location.origin}${location.pathname}?room=${room.code}`;
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(t); }, [copied]);
  const act = async (a: RoomAction) => { const why = await lobby?.send(a).catch(() => 'No connection. Check your internet and try again.'); if (why) app.toast(why); };
  const share = async () => { try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Hexbound', text: 'Come and play Hexbound', url: link }); else { await navigator.clipboard.writeText(link); setCopied(true); } } catch { /* they closed it */ } };
  return (
    <Sheet title={`Room ${room.code}`} icon="friends" wide stuck>
      <div className="invite"><span>{link}</span><Btn tone="blue" small onClick={() => void share()}>{copied ? 'Copied' : 'Share link'}</Btn></div>
      <div className="two">
        <ul className="list">
          {Array.from({ length: SEATS }, (_, i) => { const s = room.spots[i]; return s ? (
            <li key={i}><Icon id={s.bot ? 'bot' : `cottage${i}`} size={44} /><b className="grow">{s.name}{s.uid === room.host && <span className="muted"> host</span>}{s.uid === lobby?.me && <span className="muted"> you</span>}</b>
              {s.bot && (host ? <button className="cycle" aria-label={`${s.name} plays ${LEVEL[s.bot]}. Tap to change.`} onClick={() => void act({ do: 'level', spot: i, level: LEVELS[(LEVELS.indexOf(s.bot!) + 1) % 3] })}>{LEVEL[s.bot]}</button> : <span className="muted">{LEVEL[s.bot]}</span>)}
              {host && s.uid !== lobby?.me && <button className="close mini" aria-label={`Remove ${s.name}`} onClick={() => void act({ do: 'remove', spot: i })} />}</li>
          ) : <li key={i} className="empty">{host ? <Btn tone="wood" small onClick={() => void act({ do: 'bot', level: 'normal' })}>Add a bot</Btn> : 'Free seat'}</li>; })}
        </ul>
        <Rules room opts={room.opts} locked={!host} set={opts => void act({ do: 'opts', opts })} />
      </div>
      <div className="foot"><Btn tone="plain" onClick={() => lobby?.leave()}>Leave</Btn>{host ? <Btn disabled={room.spots.length < 2} onClick={() => void act({ do: 'start' })}>Start game</Btn> : <p className="muted">Waiting for the host to start.</p>}</div>
    </Sheet>
  );
}
export function Settings() {
  const p = usePrefs(), { table } = useApp();
  return (
    <Sheet title="Settings">
      <Field title="Sound"><Switch label="Sound" on={p.sound} onChange={sound => prefs.set({ sound })} /></Field>
      <Field title="See-through trees" note="Trees and rocks fade when they cover a house or path."><Switch label="See-through trees" on={p.clear} onChange={clear => prefs.set({ clear })} /></Field>
      <Field title="Bold pieces" note="Brighter houses and paths with a dark edge, and smaller trees."><Switch label="Bold pieces" on={p.bold} onChange={bold => prefs.set({ bold })} /></Field>
      <Field title="Less movement" note="Stops the bobbing, sliding and shaking."><Switch label="Less movement" on={p.calm} onChange={calm => prefs.set({ calm })} /></Field>
      <Field title="Save battery" note="Draws a little less sharply."><Switch label="Save battery" on={p.saver} onChange={saver => prefs.set({ saver })} /></Field>
      <div className="foot"><Btn tone="wood" onClick={() => app.open('help')}>How to play</Btn>{table && <Btn tone="pink" onClick={() => table.leave()}>{table.online ? 'Leave game' : 'Save and quit'}</Btn>}</div>
      <p className="muted center">Hexbound v{process.env.NEXT_PUBLIC_VERSION} by AWD Labs</p>
    </Sheet>
  );
}
