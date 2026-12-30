import { useEffect, useState } from 'react';
import { CORNERS, EDGES, HEXES, RESOURCES, type Pile } from '@/core/board';
import { COST, count, covers, none, pathSpots, type CardKind } from '@/core/engine';
import type { GameView } from '@/core/match';
import { app, canBuild, choice, confirmSpot, send, spotsFor, tapSpot, useApp } from '@/client/store';
import { play } from '@/client/sound';
import { Btn, Icon, Picker, Price, Sheet, vars } from './Bits';
import { OfferCard, TradeTray } from './Trade';
import { CARDS, NAMES, say, SEAT } from './words';

const PIECE = { path: 'path', cottage: 'cottage', house: 'harbour house' };
/** Seconds left on this turn, or null with no timer. */
function useClock(v: GameView, skew: () => number) {
  const [now, tick] = useState(Date.now);
  useEffect(() => { if (!v.deadline) return; tick(Date.now()); const t = setInterval(() => tick(Date.now()), 500); return () => clearInterval(t); }, [v.deadline]);
  return v.deadline ? Math.max(0, Math.ceil((v.deadline - now - skew()) / 1000)) : null;
}
function prompt(v: GameView, building: string | null): { title: string; note?: string } {
  const { phase: p, active, you } = v, mine = active === you, them = v.seats[active].name;
  if (p.is === 'over') return { title: p.winner === you ? 'You won' : `${v.seats[p.winner].name} won` };
  if (p.is === 'discard') return p.owed[you] ? { title: `Put back ${p.owed[you]} cards` } : { title: 'Waiting for cards to go back' };
  if (v.offer?.answers[you]?.is === 'wait') return { title: `${them} wants to trade` };
  if (!mine) return { title: `${them}’s turn`, note: p.is === 'setup' ? `Placing a ${p.place}` : p.is === 'crab' ? 'Moving the crab' : undefined };
  switch (p.is) {
    case 'setup': return p.place === 'path' ? { title: 'Lay a path beside it', note: 'Tap a spot, then tap again to build.' } : { title: `Place your ${p.round ? 'second' : 'first'} cottage`, note: p.round ? 'You get one card from each tile it touches.' : 'Look for busy numbers and a good mix.' };
    case 'roll': return { title: 'Your turn', note: 'Roll the dice.' };
    case 'crab': return { title: 'Move the crab', note: 'It blocks the tile and pinches a card.' };
    case 'steal': return { title: 'Who loses a card?' };
    case 'paths': return { title: `Lay ${p.left === 2 ? 'two free paths' : 'one more free path'}` };
    default: return building ? { title: `Place your ${PIECE[building as 'path']}`, note: 'Tap a spot, then tap again to build.' } : { title: 'Your turn', note: 'Trade, build or end your turn.' };
  }
}
function Prompt({ v }: { v: GameView }) {
  const a = useApp(), left = useClock(v, a.table!.skew), p = prompt(v, a.building), c = choice(a);
  return (
    <div className={`prompt seat-${SEAT[v.active]}`} role="status">
      <Icon id={v.phase.is === 'crab' ? 'crab' : `cottage${v.active}`} size={40} />
      <div><b>{p.title}</b>{p.note && <span>{p.note}</span>}</div>
      {left !== null && v.phase.is !== 'over' && <em className={left <= 10 ? 'low' : ''} aria-label={`${left} seconds left`}>{left}</em>}
      {c && a.ghost !== null && <Btn small disabled={a.busy} onClick={confirmSpot}>{c.what === 'crab' ? 'Go' : 'Build'}</Btn>}
      {a.building && a.ghost === null && <Btn small tone="plain" onClick={() => app.set({ building: null })}>Cancel</Btn>}
    </div>
  );
}
function Players({ v }: { v: GameView }) {
  return (
    <ul className="players" aria-label="Players">{v.seats.map((s, i) => (
      <li key={i} className={`seat-${SEAT[i]}${i === v.active ? ' now' : ''}${i === v.you ? ' me' : ''}`}>
        <div className="who"><Icon id={s.bot || s.away ? 'bot' : `cottage${i}`} size={34} /><b>{s.name}</b><span className="pts" aria-label={`${s.points} points`}>{s.points}</span></div>
        <div className="has">
          <span title="Cards in hand" className={s.cards > v.opts.handLimit ? 'many' : ''}><i className="mini-card" />{s.cards}</span><span title="Secret cards"><Icon id="card" size={20} alt="Secret cards" />{s.secrets}</span>
          <span title="Crab nets played" className={v.patrol?.seat === i ? 'star' : ''}><Icon id="net" size={20} alt="Crab nets played" />{s.nets}</span>
          {v.road?.seat === i && <span title="Longest boardwalk" className="star"><Icon id={`path${i}`} size={22} alt="Longest boardwalk" />{v.road.length}</span>}
        </div>
      </li>))}
    </ul>
  );
}
function Dice({ v }: { v: GameView }) {
  const n = v.events.findLast(e => e.is === 'rolled')?.n ?? 0, [face, setFace] = useState<[number, number] | null>(v.dice);
  useEffect(() => {
    if (!v.dice) return;
    const [a, b] = v.dice, any = () => 1 + Math.floor(Math.random() * 6), t0 = Date.now();
    if (document.documentElement.classList.contains('calm')) { setFace([a, b]); return; }
    const t = setInterval(() => { if (Date.now() - t0 > 520) { clearInterval(t); setFace([a, b]); } else setFace([any(), any()]); }, 80);
    return () => clearInterval(t);
  }, [n]); // eslint-disable-line
  return face && <div className="dice" key={n} role="img" aria-label={v.dice ? `Rolled ${v.dice[0] + v.dice[1]}` : 'Last roll'}><Icon id={`die${face[0]}`} size={58} /><Icon id={`die${face[1]}`} size={58} /></div>;
}
const Hand = ({ v }: { v: GameView }) => (
  <div className="hand" aria-label="Your cards">
    {RESOURCES.map((r, i) => <div key={r} className={`card ${r}${v.hand[i] ? '' : ' none'}`} title={NAMES[i]}><Icon id={r} size={44} alt={NAMES[i]} /><b>{v.hand[i]}</b></div>)}
    <button className={`card secret${v.mine.length ? '' : ' none'}`} aria-label={`Your secret cards, ${v.mine.length}`} onClick={() => { play('tap'); app.open('cards'); }}><Icon id="card" size={44} /><b>{v.mine.length}</b></button>
  </div>
);
function Dock({ v }: { v: GameView }) {
  const { building, busy, panel } = useApp(), mine = v.active === v.you, main = mine && v.phase.is === 'main' && !v.offer;
  const why = (p: 'path' | 'cottage' | 'house') => (main && covers(v.hand, COST[p]) && !spotsFor(v, p).length ? 'Nowhere to put one' : undefined);
  return (
    <div className="dock">
      <button className={panel === 'trade' ? 'on' : ''} disabled={!main} onClick={() => { play('tap'); app.set({ panel: panel === 'trade' ? null : 'trade', building: null, ghost: null }); }}><Icon id="trade" size={46} /><span>Trade</span></button>
      {(['path', 'cottage', 'house'] as const).map(p => (
        <button key={p} className={building === p ? 'on' : ''} disabled={!main || !canBuild(v, p)} title={why(p)} aria-label={`Build a ${PIECE[p]}`} onClick={() => { play('tap'); app.set({ building: building === p ? null : p, ghost: null, panel: null }); }}><Icon id={`${p}${v.you}`} size={46} /><Price pile={COST[p]} size={17} brief /></button>))}
      <button disabled={!main || !v.deck || !covers(v.hand, COST.card)} aria-label={`Buy a card, ${v.deck} left`} onClick={() => { play('tap'); void send({ do: 'buy' }); }}><Icon id="card" size={46} /><Price pile={COST.card} size={17} brief /></button>
      {mine && v.phase.is === 'roll' ? <button className="main" disabled={busy} onClick={() => void send({ do: 'roll' })}><Icon id="die5" size={52} /><span>Roll</span></button>
        : <button className="main" disabled={!main || busy} onClick={() => { play('tap'); void send({ do: 'end' }); }}><Icon id="glass" size={48} /><span>End turn</span></button>}
    </div>
  );
}
function Cards({ v }: { v: GameView }) {
  const [on, setOn] = useState<CardKind | null>(null), [take, setTake] = useState<Pile>(none()), { busy } = useApp();
  const mine = v.active === v.you && (v.phase.is === 'roll' || v.phase.is === 'main') && !v.offer, kinds = (Object.keys(CARDS) as CardKind[]).map(k => ({ k, all: v.mine.filter(c => c.kind === k) })).filter(x => x.all.length);
  const why = (k: CardKind) => (k === 'landmark' ? 'Counts by itself' : !mine ? 'Wait for your turn' : v.played ? 'One card each turn' : !v.mine.some(c => c.kind === k && c.turn < v.turn) ? 'Ready next turn' : k === 'carpenters' && !pathSpots(v, v.you).length ? 'Nowhere to lay a path' : null);
  const go = async (m: Parameters<typeof send>[0]) => { if (await send(m)) app.open(null); }, need = Math.min(2, count(v.bank));
  if (on === 'ship') return <Sheet title="Supply ship" icon="ship" onClose={() => setOn(null)}><p>Pick two cards from the bank.</p><Picker pile={take} top={v.bank.map((n, i) => (count(take) < need ? n : take[i]))} onChange={setTake} note={i => `${v.bank[i]}`} /><div className="foot"><Btn disabled={busy || count(take) !== need} onClick={() => void go({ do: 'play', card: 'ship', take })}>Take them</Btn></div></Sheet>;
  if (on === 'tax') return <Sheet title="Harbour tax" icon="tax" onClose={() => setOn(null)}><p>What should everyone hand over?</p><div className="picker">{RESOURCES.map((r, i) => <button key={r} className={`card ${r}`} disabled={busy} onClick={() => void go({ do: 'play', card: 'tax', resource: r })}><Icon id={r} size={44} /><b className="word">{NAMES[i]}</b></button>)}</div></Sheet>;
  return (
    <Sheet title="Your secret cards" icon="card">
      {!kinds.length && <p className="center">You don’t have any yet. Buy one for <Price pile={COST.card} />.</p>}
      <ul className="list">{kinds.map(({ k, all }) => { const no = why(k); return <li key={k}><Icon id={k} size={56} /><div className="grow"><b>{CARDS[k].name}{all.length > 1 && ` ×${all.length}`}</b><p className="muted">{CARDS[k].does}</p></div>{no ? <span className="muted tag">{no}</span> : <Btn small disabled={busy} onClick={() => (k === 'ship' || k === 'tax' ? setOn(k) : void go({ do: 'play', card: k as 'net' }))}>Play</Btn>}</li>; })}</ul>
    </Sheet>
  );
}
function Discard({ v, n }: { v: GameView; n: number }) {
  const [pile, set] = useState<Pile>(none()), { busy } = useApp(), left = n - count(pile);
  return <Sheet title="Too many cards" icon="crab" stuck><p>A 7 was rolled and you hold more than {v.opts.handLimit}. Pick {n} to put back.</p><Picker pile={pile} top={v.hand.map((h, i) => (left > 0 ? h : pile[i]))} onChange={set} note={i => `${v.hand[i]}`} /><div className="foot"><Btn disabled={left !== 0 || busy} onClick={() => void send({ do: 'discard', pile })}>{left ? `${left} more to pick` : 'Put them back'}</Btn></div></Sheet>;
}
function Log({ v }: { v: GameView }) {
  const name = (i: number) => (i === v.you ? 'you' : v.seats[i].name), lines = v.events.flatMap(e => { const l = say(e, name); return l ? [{ ...l, n: e.n }] : []; }).reverse();
  return (
    <Sheet title="What happened" icon="log">
      <div className="bank"><Icon id="bank" size={36} alt="Bank" />{v.bank.map((n, i) => <span key={i}><Icon id={RESOURCES[i]} size={26} alt={NAMES[i]} /><b>{n}</b></span>)}<span><Icon id="card" size={26} alt="Cards left" /><b>{v.deck}</b></span></div>
      <ul className="log">{lines.map(l => <li key={l.n}>{l.seat >= 0 && <b className={`dot seat-${SEAT[l.seat]}`}>{l.seat === v.you ? 'You' : v.seats[l.seat].name}</b>} {l.words} {l.pile && <Price pile={l.pile} size={22} />}{l.to && <> for <Price pile={l.to} size={22} /></>}</li>)}</ul>
    </Sheet>
  );
}
/** Buttons for every open spot, so the board also works from a keyboard or a screen reader. */
function Spots({ v }: { v: GameView }) {
  const a = useApp(), c = choice(a);
  if (!c) return null;
  const tile = (h: number) => (v.board.numbers[h] ? `${v.board.land[h]} ${v.board.numbers[h]}` : 'the cove'), where = (at: number) => (c.what === 'crab' ? [at] : c.what === 'path' ? EDGES[at].hexes : CORNERS[at].hexes).filter(h => HEXES[h]).map(tile).join(', ');
  return <div className="sr" role="group" aria-label={c.what === 'crab' ? 'Places for the crab' : `Places for a ${PIECE[c.what]}`}>{c.spots.map(at => <button key={at} data-spot={at} aria-pressed={a.ghost === at} onClick={() => tapSpot(at)}>{where(at)}</button>)}</div>;
}
function Results({ v }: { v: GameView }) {
  const { table, room, lobby } = useApp(), [tab, setTab] = useState<'points' | 'dice' | 'cards'>('points'), order = v.seats.map((s, i) => ({ ...s, i })).sort((a, b) => (v.phase.is === 'over' && a.i === v.phase.winner ? -1 : v.phase.is === 'over' && b.i === v.phase.winner ? 1 : b.points - a.points));
  const place = order.findIndex(s => s.i === v.you), rolls = v.stats.rolls.slice(2), total = Math.max(1, count(rolls)), top = Math.max(...rolls.map((n, k) => Math.max(n, (total * (6 - Math.abs(k - 5))) / 36))), host = !table?.online || room?.host === lobby?.me;
  const homes = (i: number, house: boolean) => Object.values(v.homes).filter(h => h.seat === i && h.house === house).length;
  return (
    <Sheet title={place ? `You came ${['', 'second', 'third', 'fourth'][place]}` : 'You won!'} icon="cup" wide stuck>
      <p className="center">{order[0].name} settled the island in {v.turn} turns.</p>
      <div className="tabs" role="tablist">{([['points', 'Points'], ['dice', 'Dice'], ['cards', 'Cards']] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={k === tab} onClick={() => { play('tap'); setTab(k); }}>{n}</button>)}</div>
      {tab === 'points' && <table><thead><tr><th>Player</th><th><Icon id="cottage0" size={26} alt="Cottages" /></th><th><Icon id="house0" size={26} alt="Harbour houses" /></th><th><Icon id="landmark" size={26} alt="Lighthouses" /></th><th><Icon id="path0" size={26} alt="Longest boardwalk" /></th><th><Icon id="net" size={26} alt="Crab Patrol" /></th><th>Points</th></tr></thead>
        <tbody>{order.map(s => { const c = homes(s.i, false), h = homes(s.i, true), r = v.road?.seat === s.i ? 2 : 0, p = v.patrol?.seat === s.i ? 2 : 0; return <tr key={s.i}><th><b className={`dot seat-${SEAT[s.i]}`}>{s.name}</b></th><td>{c}</td><td>{h * 2}</td><td>{s.points - c - h * 2 - r - p}</td><td>{r}</td><td>{p}</td><td className="sum">{s.points}</td></tr>; })}</tbody></table>}
      {tab === 'dice' && <><div className="bars">{rolls.map((n, k) => <div key={k}><b>{n}</b><i style={vars({ '--h': n / top })}><u style={vars({ '--e': (total * (6 - Math.abs(k - 5))) / 36 / top })} /></i><span className={k === 4 || k === 6 ? 'hot' : ''}>{k + 2}</span></div>)}</div><p className="muted center">How often each number came up. The lines show what you’d expect from {total} rolls.</p></>}
      {tab === 'cards' && <table><thead><tr><th>Player</th><th>Got</th><th>Took</th><th>Lost</th><th>Put back</th><th>Swaps</th></tr></thead><tbody>{order.map(s => <tr key={s.i}><th><b className={`dot seat-${SEAT[s.i]}`}>{s.name}</b></th>{(['got', 'stolen', 'lost', 'dropped', 'traded'] as const).map(k => <td key={k}>{v.stats[k][s.i]}</td>)}</tr>)}</tbody></table>}
      <div className="foot"><Btn tone="plain" onClick={() => table?.leave()}>Home</Btn><Btn tone="wood" onClick={() => app.set({ peek: true })}>See the map</Btn>{host ? <Btn onClick={() => table?.again()}>Play again</Btn> : <p className="muted">The host can start another.</p>}</div>
    </Sheet>
  );
}
export function Table({ v }: { v: GameView }) {
  const a = useApp(), { phase, you } = v, over = phase.is === 'over', owed = phase.is === 'discard' ? phase.owed[you] : 0, away = v.seats[you].away;
  return (
    <>
      <Players v={v} />
      <div className="tools"><button aria-label="What happened" onClick={() => { play('tap'); app.open('log'); }}><Icon id="log" size={36} /></button><button aria-label="Menu" className="menu" onClick={() => { play('tap'); app.open('settings'); }}><i /><i /><i /></button></div>
      <Prompt v={v} />
      <Dice v={v} />
      <div className="bottom"><Hand v={v} /><Dock v={v} /></div>
      <Spots v={v} />
      {!over && v.offer && <OfferCard key={v.offers} v={v} />}
      {a.panel === 'trade' && !v.offer && phase.is === 'main' && v.active === you && <TradeTray v={v} onClose={() => app.open(null)} />}
      {phase.is === 'steal' && v.active === you && !away && <Sheet title="Take a card from" icon="crab" stuck><ul className="list">{phase.from.map(i => <li key={i}><Icon id={`cottage${i}`} size={44} /><b className="grow">{v.seats[i].name}</b><span className="muted">{v.seats[i].cards} cards</span><Btn small tone="pink" disabled={a.busy} onClick={() => void send({ do: 'steal', from: i })}>Take one</Btn></li>)}</ul></Sheet>}
      {owed > 0 && !away && <Discard v={v} n={owed} />}
      {away && !over && <Sheet title="Are you still there?" icon="bot" stuck><p>Your time ran out, so a bot is playing for you.</p><div className="foot"><Btn onClick={() => void send({ do: 'back' })}>I’m back</Btn></div></Sheet>}
      {a.panel === 'cards' && <Cards v={v} />}
      {a.panel === 'log' && <Log v={v} />}
      {over && !a.peek && <Results v={v} />}
      {over && a.peek && <div className="peek"><Btn onClick={() => app.set({ peek: false })}>Back to results</Btn></div>}
    </>
  );
}
