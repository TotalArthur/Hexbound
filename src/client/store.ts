// What the page is showing right now. React and Phaser both listen to this.
import { useSyncExternalStore } from 'react';
import { cottageSpots, COST, crabSpots, houseSpots, pathSpots, covers, type Piece } from '@/core/engine';
import type { GameView, Move } from '@/core/match';
import type { Room, RoomAction } from '@/core/room';
import { play } from './sound';

/** A game someone is playing, on this device or in a room. */
export interface Table { online: boolean; send(m: Move): Promise<string | null>; /** Server time minus this device's time, in ms. */ skew(): number; leave(): void; again(): void }
export interface Lobby { me: string; send(a: RoomAction): Promise<string | null>; leave(): void }
export type Panel = 'practice' | 'friends' | 'help' | 'settings' | 'log' | 'trade' | 'cards' | null;
type Placing = Exclude<Piece, 'card'>;
export interface App {
  view: GameView | null; table: Table | null; room: Room | null; lobby: Lobby | null; panel: Panel;
  /** Piece the player tapped to build. */ building: Placing | null;
  /** Spot tapped once. Tapping it again builds there. */ ghost: number | null;
  busy: boolean; toast: string | null; /** Results put away to look at the map. */ peek: boolean;
}
let state: App = { view: null, table: null, room: null, lobby: null, panel: null, building: null, ghost: null, busy: false, toast: null, peek: false };
const listeners = new Set<() => void>();
let clear: ReturnType<typeof setTimeout> | undefined;
export const app = {
  get: () => state,
  set(patch: Partial<App>) { state = { ...state, ...patch }; listeners.forEach(f => f()); },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; },
  toast(toast: string) { clearTimeout(clear); app.set({ toast }); clear = setTimeout(() => app.set({ toast: null }), 3200); },
  open(panel: Panel) { app.set({ panel }); },
  /** A new picture of the game. Forgets anything half done that no longer applies. */
  show(view: GameView) {
    const old = state.view, moved = !old || old.turn !== view.turn || old.phase.is !== view.phase.is || old.active !== view.active;
    app.set({ view, ...(moved && { ghost: null, building: null, peek: view.phase.is === 'over' ? state.peek : false }), ...(moved && (state.panel === 'trade' || state.panel === 'cards') && { panel: null }) });
  },
};
export const useApp = () => useSyncExternalStore(app.subscribe, app.get, app.get);

export async function send(m: Move): Promise<boolean> {
  const { table, busy } = state;
  if (!table || busy) return false;
  app.set({ busy: true });
  const why = await table.send(m).catch(() => 'No connection. Check your internet and try again.');
  app.set({ busy: false, ...(why === null && { ghost: null, building: null }) });
  if (why) app.toast(why);
  return why === null;
}

export interface Choice { what: Placing | 'crab'; spots: number[] }
/** What the player is choosing a place for on the board, if anything. */
export function choice(a: App = state): Choice | null {
  const v = a.view;
  if (!v || v.active !== v.you || v.seats[v.you].away) return null;
  const { phase, you } = v;
  if (phase.is === 'setup') return { what: phase.place, spots: phase.place === 'cottage' ? cottageSpots(v, you) : pathSpots(v, you) };
  if (phase.is === 'crab') return { what: 'crab', spots: crabSpots(v, you) };
  if (phase.is === 'paths') return { what: 'path', spots: pathSpots(v, you) };
  return phase.is === 'main' && a.building ? { what: a.building, spots: spotsFor(v, a.building) } : null;
}
export const spotsFor = (v: GameView, piece: Placing) => ({ path: pathSpots, cottage: cottageSpots, house: houseSpots })[piece](v, v.you);
export const canBuild = (v: GameView, piece: Placing) => v.active === v.you && v.phase.is === 'main' && covers(v.hand, COST[piece]) && spotsFor(v, piece).length > 0;

/** A spot on the board was tapped. The first tap shows what would go there and the second builds it. */
export function tapSpot(at: number) {
  const c = choice();
  if (!c?.spots.includes(at)) { if (state.ghost !== null) app.set({ ghost: null }); return; }
  if (state.ghost !== at) { play('tap'); app.set({ ghost: at }); return; }
  confirmSpot();
}
export function confirmSpot() {
  const c = choice(), at = state.ghost;
  if (c && at !== null) void send(c.what === 'crab' ? { do: 'crab', hex: at } : { do: 'build', piece: c.what, at });
}
