import { useSyncExternalStore } from 'react';

/** How this player likes the game. Kept on this device only. */
export interface Prefs { sound: boolean; /** Stops bobbing and sliding. Starts as whatever the device asks for. */ calm: boolean; /** Draws fewer pixels, for old phones. */ saver: boolean; /** Trees and rocks turn see-through when they cover a home or a path. */ clear: boolean; /** Brighter homes and paths with a dark edge, and smaller scenery. */ bold: boolean; name: string }
const KEY = 'hb:settings', listeners = new Set<() => void>();
function load(): Prefs {
  const start: Prefs = { sound: true, calm: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, saver: false, clear: true, bold: false, name: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Record<string, unknown> | null;
    for (const k of ['sound', 'calm', 'saver', 'clear', 'bold'] as const) if (typeof saved?.[k] === 'boolean') start[k] = saved[k] as boolean;
    if (typeof saved?.name === 'string') start.name = saved.name.slice(0, 14);
  } catch { /* storage blocked or damaged */ }
  return start;
}
let state = load();
const show = () => { if (typeof document === 'undefined') return; for (const k of ['calm', 'bold'] as const) document.documentElement.classList.toggle(k, state[k]); };
show();
export const prefs = {
  get: () => state,
  set(patch: Partial<Prefs>) {
    state = { ...state, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* lasts until the page closes */ }
    show(); listeners.forEach(f => f());
  },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; },
};
export const usePrefs = () => useSyncExternalStore(prefs.subscribe, prefs.get, prefs.get);
/** Screen pixels drawn for each page pixel. */
export const sharpness = () => Math.min(devicePixelRatio || 1, state.saver ? 1 : 2.5);

/** The room this browser is in, so a refresh or a closed tab goes straight back to it. */
export const lastRoom = {
  /** Reads it once: coming back in saves it again. */
  take(): string | null { try { const c = localStorage.getItem('hb:room'); localStorage.removeItem('hb:room'); return c; } catch { return null; } },
  set(code: string | null) { try { if (code) localStorage.setItem('hb:room', code); else localStorage.removeItem('hb:room'); } catch { /* private window */ } },
};
