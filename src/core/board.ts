// The shape of the island. Everything here is fixed: only what sits on the tiles and harbours changes between games.

export const RESOURCES = ['timber', 'clay', 'wool', 'wheat', 'stone'] as const;
export type Resource = (typeof RESOURCES)[number];
/** How many of each resource, in the order of RESOURCES. */
export type Pile = number[];
export type Terrain = Resource | 'cove';

export interface Point { x: number; z: number }
export interface Hex extends Point { q: number; r: number; corners: number[]; edges: number[] }
export interface Corner extends Point { hexes: number[]; edges: number[]; near: number[] }
export interface Edge extends Point { ends: [number, number]; hexes: number[]; /** 0 is upright, 1 leans right going up, 2 leans left. */ lean: 0 | 1 | 2 }
/** A dock joins two corners on the coast. out points away from the island. */
export interface Dock extends Point { edge: number; ends: [number, number]; out: Point }

const S3 = Math.sqrt(3);
const POINTS = Array.from({ length: 6 }, (_, i) => ({ x: Math.sin((i * Math.PI) / 3), z: -Math.cos((i * Math.PI) / 3) }));

function build() {
  const hexes: Hex[] = [], corners: Corner[] = [], edges: Edge[] = [];
  for (let r = -2; r <= 2; r++) for (let q = -2; q <= 2; q++) if (Math.abs(q + r) <= 2) hexes.push({ q, r, x: S3 * (q + r / 2), z: 1.5 * r, corners: [], edges: [] });
  const cornerAt = new Map<string, number>(), edgeAt = new Map<string, number>();
  hexes.forEach((h, id) => {
    h.corners = POINTS.map(p => {
      const x = h.x + p.x, z = h.z + p.z, key = `${Math.round(x * 100)},${Math.round(z * 100)}`;
      let c = cornerAt.get(key);
      if (c === undefined) { c = corners.length; cornerAt.set(key, c); corners.push({ x, z, hexes: [], edges: [], near: [] }); }
      corners[c].hexes.push(id);
      return c;
    });
    h.edges = h.corners.map((a, i) => {
      const b = h.corners[(i + 1) % 6], ends: [number, number] = a < b ? [a, b] : [b, a], key = ends.join();
      let e = edgeAt.get(key);
      if (e === undefined) {
        e = edges.length; edgeAt.set(key, e);
        const A = corners[a], B = corners[b], slope = (B.x - A.x) * (B.z - A.z);
        edges.push({ x: (A.x + B.x) / 2, z: (A.z + B.z) / 2, ends, hexes: [], lean: Math.abs(slope) < 1e-6 ? 0 : slope < 0 ? 1 : 2 });
        A.edges.push(e); B.edges.push(e); A.near.push(b); B.near.push(a);
      }
      edges[e].hexes.push(id);
      return e;
    });
  });
  // Walk round the coast clockwise and drop a harbour every three or four edges, so no two share a corner.
  const coast = edges.map((e, i) => ({ e, i })).filter(({ e }) => e.hexes.length === 1).sort((a, b) => Math.atan2(a.e.z, a.e.x) - Math.atan2(b.e.z, b.e.x));
  const docks: Dock[] = [0, 3, 7, 10, 13, 17, 20, 23, 27].map(n => {
    const { e, i } = coast[n], h = hexes[e.hexes[0]], d = Math.hypot(e.x - h.x, e.z - h.z);
    return { edge: i, ends: e.ends, x: e.x, z: e.z, out: { x: (e.x - h.x) / d, z: (e.z - h.z) / d } };
  });
  return { hexes, corners, edges, docks };
}
export const { hexes: HEXES, corners: CORNERS, edges: EDGES, docks: DOCKS } = build();

/** Tiles that share an edge with this one. */
export const hexesNear = (id: number) => HEXES[id].edges.flatMap(e => EDGES[e].hexes).filter(h => h !== id);

const LAND: Terrain[] = [...Array(4).fill('timber'), ...Array(4).fill('wool'), ...Array(4).fill('wheat'), ...Array(3).fill('clay'), ...Array(3).fill('stone'), 'cove'];
const NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
/** null is a harbour that swaps anything 3 for 1. */
const TRADERS: (Resource | null)[] = [...RESOURCES, null, null, null, null];

export interface Board { land: Terrain[]; numbers: number[]; docks: (Resource | null)[] }

/** Chance of two dice adding up to n, in 36ths: 6 - |n - 7|. The cove has no number, so it scores 0. */
export const pips = (n: number) => (n ? 6 - Math.abs(n - 7) : 0);

export function shuffle<T>(list: readonly T[], roll: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Deals a fresh island. The busy numbers, 6 and 8, never touch. */
export function deal(roll: () => number): Board {
  const land = shuffle(LAND, roll);
  for (;;) {
    const bag = shuffle(NUMBERS, roll), numbers = land.map(t => (t === 'cove' ? 0 : bag.pop()!));
    if (numbers.every((n, i) => pips(n) < 5 || hexesNear(i).every(h => pips(numbers[h]) < 5))) return { land, numbers, docks: shuffle(TRADERS, roll) };
  }
}
