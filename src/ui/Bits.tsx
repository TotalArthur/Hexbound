import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { RESOURCES, type Pile } from '@/core/board';
import { icon } from '@/client/files';
import { play } from '@/client/sound';
import { usePrefs } from '@/client/prefs';
import { app } from '@/client/store';
import { NAMES } from './words';

/** Pictures that have a second version for Bold pieces. */
const PIECE = /^(cottage|house|path)\d$/;
export const Icon = ({ id, size = 32, alt = '' }: { id: string; size?: number; alt?: string }) => { const { bold } = usePrefs(); return <img src={icon(bold && PIECE.test(id) ? `${id}-bold` : id)} width={size} height={size} alt={alt} draggable={false} />; };
export function Btn({ tone = 'green', children, onClick, disabled, small, label }: { tone?: 'green' | 'blue' | 'pink' | 'plain' | 'wood'; children: ReactNode; onClick: () => void; disabled?: boolean; small?: boolean; label?: string }) {
  return <button className={`btn ${tone}${small ? ' small' : ''}`} disabled={disabled} aria-label={label} onClick={() => { play('tap'); onClick(); }}>{children}</button>;
}
/** A row of small pictures with numbers, such as a price. short marks anything the player hasn't got enough of. */
export const Price = ({ pile, have, size = 26, brief }: { pile: Pile; have?: Pile; size?: number; /** Leaves out the ones. */ brief?: boolean }) => (
  <span className="price">{pile.map((n, i) => (n ? <span key={i} className={have && have[i] < n ? 'short' : ''}><Icon id={RESOURCES[i]} size={size} alt={NAMES[i]} />{(!brief || n > 1) && <b>{n}</b>}</span> : null))}</span>
);
/** Five resource cards to tap. top is the most of each that can be picked. */
export function Picker({ pile, top, onChange, note }: { pile: Pile; top: Pile; onChange: (p: Pile) => void; note: (i: number) => string }) {
  const set = (i: number, n: number) => { play('tap'); onChange(pile.map((v, k) => (k === i ? n : v))); };
  return (
    <div className="picker">{RESOURCES.map((r, i) => (
      <div key={r} className={pile[i] ? 'pick on' : 'pick'}>
        <button className={`card ${r}`} disabled={pile[i] >= top[i]} aria-label={`Add ${NAMES[i]}, ${pile[i]} picked`} onClick={() => set(i, pile[i] + 1)}><Icon id={r} size={44} /><b>{pile[i] || note(i)}</b></button>
        <button className="less" disabled={!pile[i]} aria-label={`Remove ${NAMES[i]}`} onClick={() => set(i, pile[i] - 1)} />
      </div>))}
    </div>
  );
}
export function Tabs<T extends string | number>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return <div className="tabs" role="radiogroup" aria-label={label}>{options.map(([v, name]) => <button key={v} role="radio" aria-checked={v === value} onClick={() => { play('tap'); onChange(v); }}>{name}</button>)}</div>;
}
export const Field = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => <div className="field"><div><h3>{title}</h3>{note && <p className="muted">{note}</p>}</div>{children}</div>;
export const Switch = ({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) => <button className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => { play('tap'); onChange(!on); }}><i /></button>;

export function Sheet({ title, icon: pic, children, wide, onClose = () => app.open(null), stuck }: { title: string; icon?: string; children: ReactNode; wide?: boolean; onClose?: () => void; /** Has to be answered, so there is no X. */ stuck?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const last = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !stuck) close.current(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); last?.focus?.(); };
  }, [stuck]);
  return (
    <div className="veil" onPointerDown={e => { if (e.target === e.currentTarget && !stuck) onClose(); }}>
      <div className={wide ? 'sheet wide' : 'sheet'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header>{pic && <Icon id={pic} size={52} />}<h2>{title}</h2>{!stuck && <button className="close" aria-label="Close" onClick={() => { play('tap'); onClose(); }} />}</header>
        <div className="body">{children}</div>
      </div>
    </div>
  );
}
export const vars = (o: Record<string, string | number>) => o as CSSProperties;
