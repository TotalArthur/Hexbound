// The parts of the island that never change: beach, docks and sea rocks. Tiles are drawn on top.
import { DOCKS, HEXES } from '../../src/core/board.ts';
import { C, THREE, bar, box, group, mesh, pick, rnd, setSeed } from './kit.js';
import { contour, extrude, shapes } from './shape.js';
import { plank, rock } from './models.js';

export const SEA = -0.3;
const M = 6, foamy = () => new THREE.MeshBasicMaterial({ color: '#66e6b8', side: THREE.DoubleSide, toneMapped: false });
const hexDistance = (x, z) => { const a = Math.abs(x), b = Math.abs(z); return Math.max(a, a / 2 + b * 0.866) - 0.866; };
/** How far a spot is from the tiles, melted together so the coast has soft notches. */
const coast = (X, Z) => {
  const x = X - M, z = Z - M, k = 0.35; let d = 9;
  for (const h of HEXES) { const b = hexDistance(x - h.x, z - h.z), m = Math.max(k - Math.abs(d - b), 0) / k; d = Math.min(d, b) - (m * m * k) / 4; }
  return d + 0.05 * Math.sin(x * 2.3 + z * 1.7) + 0.035 * Math.sin(z * 4.1 - x * 3.3);
};
const disc = (x, z, r, material) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 12).rotateX(-Math.PI / 2), material); m.position.set(x, SEA + 0.008, z); return m; };

export function buildIsland() {
  setSeed(42);
  const foam = foamy(), land = [], sand = { paint: 0.05, scale: 2.4 };
  const flat = (loops, y) => { const g = new THREE.ShapeGeometry(shapes(loops)); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return new THREE.Mesh(g, foam); };
  const at = iso => contour(coast, iso, M * 2, M * 2, 0.08);
  land.push(flat(at(0.66), SEA + 0.005), extrude(at(0.56), SEA, -0.13, C.sandDeep, sand), extrude(at(0.34), -0.18, 0, C.sand, sand));
  const kids = [group(land, { p: [-M, 0, -M] })];
  for (const d of DOCKS) {
    const o = d.out, deck = { x: d.x + o.x * 1.0, z: d.z + o.z * 1.0 }, side = { x: -o.z, z: o.x }, a = Math.atan2(-o.z, o.x);
    // two gangways from the corners, meeting at a small deck
    for (const s of [-1, 1]) {
      const from = { x: d.x + side.x * s * 0.46 + o.x * 0.12, z: d.z + side.z * s * 0.46 + o.z * 0.12 }, to = { x: deck.x + side.x * s * 0.16 - o.x * 0.12, z: deck.z + side.z * s * 0.16 - o.z * 0.12 };
      const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz), n = Math.round(len / 0.105), turn = Math.atan2(-dz, dx);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; kids.push(plank(0.092, 0.2, { p: [from.x + dx * t, 0.0 - t * 0.02, from.z + dz * t], r: [0, turn + rnd(-0.06, 0.06), 0] })); }
      kids.push(bar([from.x + dx * 0.72 + side.x * s * 0.11, SEA - 0.05, from.z + dz * 0.72 + side.z * s * 0.11], [from.x + dx * 0.72 + side.x * s * 0.11, 0.1, from.z + dz * 0.72 + side.z * s * 0.11], 0.035, C.post, { n: 7 }), disc(from.x + dx * 0.72 + side.x * s * 0.11, from.z + dz * 0.72 + side.z * s * 0.11, 0.07, foam));
    }
    kids.push(group([...[-0.24, -0.08, 0.08, 0.24].map(x => plank(0.15, 0.56, { p: [x, 0, 0], r: [0, rnd(-0.03, 0.03), 0] })), ...[-0.22, 0.22].map(z => box(0.62, 0.05, 0.05, C.woodDark, { p: [0, -0.05, z] }))], { p: [deck.x, -0.02, deck.z], r: [0, a, 0] }));
    for (const s of [-1, 1]) { const x = deck.x + o.x * 0.24 + side.x * s * 0.27, z = deck.z + o.z * 0.24 + side.z * s * 0.27; kids.push(bar([x, SEA - 0.05, z], [x, 0.12, z], 0.045, C.post, { n: 7 }), disc(x, z, 0.085, foam)); }
  }
  for (const [x, z, r] of [[-5.7, -2.2, 0.2], [-5.35, -1.95, 0.12], [5.75, -1.7, 0.24], [5.4, 2.7, 0.16], [-4.6, 3.9, 0.2], [-4.25, 4.15, 0.12], [3.4, -4.7, 0.16], [0.75, 5.1, 0.14]]) { const g = group([rock(r, r * 0.8, pick([C.rock, C.rock2]))], { p: [x, SEA - 0.02, z] }); kids.push(g, disc(x, z, r + 0.07, foam)); }
  return group(kids);
}

/** One tile's ground: a rounded patch with a bright rim, set into the sand so a channel is left for paths. */
export function patch(land) {
  const loop = (r, wob) => Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2, k = ((a + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6, q = Math.min((r * 0.866) / Math.cos(k), r * 0.95) + wob * Math.sin(a * 7 + 1) + wob * 0.7 * Math.sin(a * 13);
    return [Math.cos(a) * q, Math.sin(a) * q];
  }).reverse();
  const base = C[`land-${land}`], rim = { timber: C.grass, wool: C.grassRim, wheat: C.straw, clay: '#ee9a66', stone: '#c9b9bd', cove: C.sandDeep }[land];
  const look = { timber: { paint: 0.05, scale: 2.2, checker: '#569854', cell: 0.5 }, wool: { paint: 0.02, scale: 1.5, checker: C.grassDark, cell: 0.5 }, wheat: { paint: 0.07, scale: 5 }, clay: { paint: 0.07, scale: 4 }, stone: { paint: 0.06, scale: 3 }, cove: { paint: 0.05, scale: 3 } }[land];
  const kids = [extrude([loop(0.885, 0.006)], 0, 0.032, rim, { bevel: 0.01, paint: 0 }), extrude([loop(0.845, 0.006)], 0.01, 0.05, base, { bevel: 0.008, ...look })];
  if (land === 'wheat') for (let z = -0.62; z < 0.62; z += 0.135) { const w = Math.min(0.68, (0.8 - Math.abs(z) * 0.9) * 1.02); kids.push(box(w * 2, 0.02, 0.05, C.woodDark, { p: [0, 0.042, z + 0.05], c: 0.008, paint: 0.1, scale: 8 })); }
  if (land === 'clay') for (const [x, z, l, a] of [[-0.35, 0.05, 0.3, 0.4], [0.35, 0.2, 0.26, -0.5], [0, -0.3, 0.34, 0.1], [-0.12, 0.62, 0.3, -0.2]]) kids.push(box(l, 0.015, 0.03, C.terraDark, { p: [x, 0.044, z], r: [0, a, 0], c: 0.004, paint: 0 }));
  if (land === 'cove') kids.push(mesh(new THREE.CircleGeometry(0.3, 14).rotateX(-Math.PI / 2), C.blue, { p: [0.05, 0.056, -0.32], s: [1.15, 1, 0.62], paint: 0.06 }), mesh(new THREE.CircleGeometry(0.34, 14).rotateX(-Math.PI / 2), '#8fe0d0', { p: [0.05, 0.053, -0.32], s: [1.15, 1, 0.64], paint: 0 }));
  const blades = { timber: [C.grass, C.blade], wool: [C.blade, C.grassRim] }[land];
  if (blades) for (const [i, [x, z]] of loop(0.87, 0.006).entries()) if (i % 5 === 1 && rnd() < 0.85) {
    const pts = []; for (let k = 0; k < 3; k++) { const a = x + rnd(-0.05, 0.05), b = z + rnd(-0.03, 0.03); pts.push(a - 0.018, 0.02, b, a + 0.018, 0.02, b, a + rnd(-0.02, 0.02), rnd(0.06, 0.11), b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const m = mesh(g, pick(blades), { paint: 0 }), n = m.geometry.attributes.normal; for (let q = 0; q < n.count; q++) n.setXYZ(q, 0, 1, 0);
    m.castShadow = false; kids.push(m);
  }
  return group(kids);
}
