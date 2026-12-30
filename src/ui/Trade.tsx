import { useState } from 'react';
import { RESOURCES, type Pile } from '@/core/board';
import { count, covers, none, rate } from '@/core/engine';
import type { GameView } from '@/core/match';
import { send, useApp } from '@/client/store';
import { Btn, Icon, Picker, Price } from './Bits';

/** Splits a deal with the bank into single swaps, or null if the numbers don't work. */
export function bankSwaps(v: GameView, give: Pile, get: Pile): [number, number][] | null {
  const pay = give.flatMap((n, i) => { const r = rate(v, v.you, RESOURCES[i]); return n % r ? [NaN] : Array<number>(n / r).fill(i); }), want = get.flatMap((n, i) => Array<number>(n).fill(i));
  return pay.length && pay.length === want.length && !pay.some(Number.isNaN) && !give.some((n, i) => n && get[i]) && covers(v.bank, get) ? pay.map((p, i) => [p, want[i]]) : null;
}
/** Making an offer on your own turn, or a counter to someone else's. */
export function TradeTray({ v, counter, onClose }: { v: GameView; counter?: boolean; onClose: () => void }) {
  const { busy } = useApp(), o = v.offer, [give, setGive] = useState<Pile>(counter && o && covers(v.hand, o.get) ? o.get : none()), [get, setGet] = useState<Pile>(counter && o ? o.give : none());
  const swaps = counter ? null : bankSwaps(v, give, get), clash = give.some((n, i) => n && get[i]), ready = count(give) > 0 && count(get) > 0 && !clash;
  const bank = async () => { for (const [a, b] of swaps!) if (!(await send({ do: 'bank', give: RESOURCES[a], get: RESOURCES[b] }))) return; onClose(); };
  const ask = async () => { if (await send(counter ? { do: 'answer', is: 'counter', give: get, get: give } : { do: 'offer', give, get })) onClose(); };
  return (
    <section className="tray" aria-label="Trade">
      <header><Icon id="trade" size={40} /><h2>{counter ? 'Your counter offer' : 'Trade'}</h2><button className="close" aria-label="Close" onClick={onClose} /></header>
      <h3>You get</h3>
      <Picker pile={get} top={Array(5).fill(9)} onChange={setGet} note={() => '+'} />
      <h3>You give</h3>
      <Picker pile={give} top={v.hand} onChange={setGive} note={i => (counter ? `${v.hand[i]}` : `${rate(v, v.you, RESOURCES[i])}:1`)} />
      <p className="muted center">{clash ? 'You can’t swap something for itself.' : counter ? 'Only the cards you hold can go in.' : 'The small numbers are what the bank wants for one card.'}</p>
      <div className="foot">{!counter && <Btn tone="blue" disabled={!swaps || busy} onClick={() => void bank()}><Icon id="bank" size={30} />Bank</Btn>}<Btn disabled={!ready || busy} onClick={() => void ask()}>{counter ? 'Send it' : 'Ask players'}</Btn></div>
    </section>
  );
}
/** An open offer, seen by the player who made it or by someone being asked. */
export function OfferCard({ v }: { v: GameView }) {
  const { busy } = useApp(), [countering, setCountering] = useState(false), o = v.offer!, mine = v.active === v.you, reply = o.answers[v.you];
  if (!mine && (!reply || v.seats[v.you].away)) return null;
  if (countering && !mine) return <TradeTray v={v} counter onClose={() => setCountering(false)} />;
  const done = o.answers.every(a => !a || a.is === 'no');
  return (
    <section className="tray offer" aria-label="Offer">
      <header><Icon id="trade" size={40} /><h2>{mine ? 'Your offer' : `${v.seats[v.active].name} offers`}</h2></header>
      <div className="swap"><div><small>You get</small><Price pile={mine ? o.get : o.give} size={36} /></div><div><small>You give</small><Price pile={mine ? o.give : o.get} have={v.hand} size={36} /></div></div>
      {mine ? (
        <ul className="list">{o.answers.map((a, i) => a && (
          <li key={i}><Icon id={`cottage${i}`} size={34} /><b className="grow">{v.seats[i].name}{a.is === 'counter' && <span className="deal">gives <Price pile={a.get} size={24} /> for <Price pile={a.give} have={v.hand} size={24} /></span>}</b>
            {a.is === 'wait' ? <span className="muted">Thinking</span> : a.is === 'no' ? <Icon id="cross" size={26} alt="No" /> : <Btn small disabled={busy || (a.is === 'counter' && !covers(v.hand, a.give))} onClick={() => void send({ do: 'agree', with: i })}>Swap</Btn>}</li>))}</ul>
      ) : reply!.is !== 'wait' && <p className="center muted">{reply!.is === 'no' ? 'You said no.' : reply!.is === 'yes' ? 'You said yes. Waiting for them to pick.' : 'Your counter offer is with them.'}</p>}
      <div className="foot">{mine ? <Btn tone="plain" disabled={busy} onClick={() => void send({ do: 'withdraw' })}>{done ? 'Never mind' : 'Take it back'}</Btn>
        : reply!.is === 'wait' && <><Btn tone="pink" disabled={busy} onClick={() => void send({ do: 'answer', is: 'no' })}>No</Btn><Btn tone="wood" small disabled={busy} onClick={() => setCountering(true)}>Counter</Btn><Btn disabled={busy || !covers(v.hand, o.get)} onClick={() => void send({ do: 'answer', is: 'yes' })}>Yes</Btn></>}</div>
    </section>
  );
}
