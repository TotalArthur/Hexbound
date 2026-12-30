// Every object in the game, built from code. 1 unit = the side of a tile, y is up, and the camera looks from +z.
import { THREE, C, ball, bar, box, cyl, group, hull, lathe, leaf, mesh, pick, ring, rnd } from './kit.js';
const PI = Math.PI;
/** Draws the Bold pieces set: brighter homes and paths, lower scenery. The game offers it in Settings. */
let bold = false;
export const setBold = on => { bold = on; };
/** Turns models built to be seen from the corner so that corner faces the camera. */
const turned = (o, a = -PI / 4) => group([o], { r: [0, a, 0] });

// ---------- plants ----------
function palm(h, lean, turn) {
  const n = 6, k = [], pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lean * t * t, h * t, 0]); }
  for (let i = 0; i < n; i++) k.push(bar(pts[i], [pts[i + 1][0], pts[i + 1][1] + 0.02, 0], 0.15 - i * 0.017, i % 2 ? C.trunk : C.trunk2, { r1: 0.17 - i * 0.017, n: 7 }));
  const top = pts[n];
  k.push(group(ring(6, i => leaf(0.95, 0.46, i % 2 ? C.leaf : C.leaf2, { rise: 0.17, drop: 0.62, seg: 5 }), 0.3), { p: top }));
  k.push(...[0, 2.1, 4.2].map(a => ball(0.085, C.brown, { d: 0, p: [top[0] + Math.cos(a) * 0.12, top[1] - 0.09, Math.sin(a) * 0.12] })));
  return group(k, { r: [0, turn, 0] });
}
const pine = (h, c = C.leaf2) => group([cyl(0.05, 0.04, 0.2, C.trunk2, { n: 6 }), ...[0, 1, 2].map(i => cyl(0.21 - i * 0.05, 0.03, h * (0.5 - i * 0.05), i === 1 ? C.leaf : c, { n: 7, p: [0, 0.12 + i * h * 0.24, 0], r: [0, i * 0.7, 0] }))]);
const bushy = (h, c = C.leaf) => group([bar([0, 0, 0], [0.02, h * 0.55, 0], 0.045, C.trunk2, { r1: 0.035 }), ball(0.17, c, { jit: 0.1, s: [1, 1.15, 1], p: [0, h * 0.72, 0] }), ball(0.11, C.leaf3, { jit: 0.1, p: [0.1, h * 0.58, 0.06] })]);
const bush = (c, bits) => group([ball(0.11, c, { jit: 0.12, p: [0, 0.08, 0] }), ball(0.08, C.leaf3, { jit: 0.12, p: [0.1, 0.06, 0.03] }), bits && [[0, 0.17, 0.06], [0.08, 0.12, 0.08], [-0.06, 0.12, 0.08]].map(p => ball(0.024, bits, { d: 0, p }))]);
const tuft = (c = C.blade) => group(ring(4, i => leaf(0.11, 0.035, i % 2 ? C.leaf3 : c, { rise: 0.8, drop: 0, seg: 2 }), rnd(0, 2)));
const flower = c => group([bar([0, 0, 0], [0, 0.06, 0], 0.01, C.leaf), ball(0.028, c, { d: 0, p: [0, 0.075, 0] })]);
const stalk = () => { const l = rnd(-0.03, 0.03), h = rnd(0.15, 0.2); return group([bar([0, 0, 0], [l, h, 0], 0.011, C.gold), ...[0, 1, 2].map(i => ball(0.031 - i * 0.004, i % 2 ? C.yellow : C.straw, { d: 0, s: [1.1, 1.2, 1.1], p: [l, h + i * 0.038, 0], r: [0, i, 0] }))]); };
export const rock = (r, h, color) => mesh(hull(Array.from({ length: 26 }, () => { const a = rnd(0, 6.3), v = rnd(), q = Math.sqrt(1 - v * v * 0.85); return [Math.cos(a) * r * q, v * h, Math.sin(a) * r * 0.85 * q]; })), color, { paint: 0.07 });
export const plank = (l, w, o) => box(l, 0.05, w, pick([C.wood, C.wood2, C.wood3]), { c: 0.014, ...o });
const log = (l, r = 0.055) => group([cyl(r, r, l, C.trunk2, { n: 8 }), cyl(r * 0.8, r * 0.8, 0.012, C.wood3, { n: 8, p: [0, l, 0], paint: 0 }), cyl(r * 0.8, r * 0.8, 0.012, C.wood3, { n: 8, p: [0, -0.012, 0], paint: 0 })], { r: [0, 0, PI / 2] });
const logs = (l = 0.34) => group([[0, 0.055, 0], [0, 0.055, 0.115], [0, 0.15, 0.058]].map(([x, y, z], i) => group([log(l)], { p: [l / 2 + rnd(-0.02, 0.02) * i, y, z - 0.055] })));

// ---------- animals, facing +x ----------
const eye = (x, y, z, r = 0.024) => ball(r, C.dark, { d: 0, p: [x, y, z] });
const legs = (x, z, h, c, r = 0.03) => [[-x, -z], [x, -z], [-x, z], [x, z]].map(([a, b]) => cyl(r, r, h, c, { n: 6, p: [a, 0, b] }));
const sheep = () => group([...legs(0.12, 0.08, 0.14, C.dark), ball(0.2, C.white, { jit: 0.09, s: [1.2, 0.95, 0.95], p: [0, 0.25, 0] }), ball(0.12, C.white, { jit: 0.1, p: [-0.12, 0.33, 0.05] }), ball(0.12, C.white, { jit: 0.1, p: [0.05, 0.36, -0.04] }),
  ball(0.1, C.dark, { s: [1.15, 1, 0.85], p: [0.25, 0.31, 0] }), ball(0.075, C.white, { jit: 0.1, p: [0.21, 0.41, 0] }), ...[-1, 1].map(s => [ball(0.045, C.dark, { d: 0, s: [0.6, 0.6, 1.4], p: [0.2, 0.34, s * 0.11] }), ball(0.022, C.white, { d: 1, p: [0.325, 0.345, s * 0.045], paint: 0 })])]);
const hen = () => group([ball(0.17, C.white, { s: [1.15, 1, 0.92], p: [0, 0.22, 0] }), ball(0.11, C.white, { p: [0.13, 0.38, 0] }), ...[-0.06, 0, 0.06].map((z, i) => ball(0.075, i % 2 ? C.white : C.cream, { s: [1.3, 1.1, 0.7], p: [-0.2, 0.32 + (i % 2) * 0.05, z] })), cyl(0.04, 0, 0.1, C.orange, { n: 4, p: [0.22, 0.37, 0], r: [0, 0, -PI / 2] }), ...[0.1, 0.15, 0.2].map((x, i) => ball(0.04, C.red, { d: 0, p: [x - 0.02, 0.49 + (i === 1 ? 0.02 : 0), 0] })), ball(0.03, C.red, { d: 0, p: [0.22, 0.31, 0] }), eye(0.2, 0.41, 0.065), eye(0.2, 0.41, -0.065), ...[-0.05, 0.05].map(z => bar([0, 0, z], [0, 0.1, z], 0.015, C.orange))]);
/** The one troublemaker on the island: a big crab in a pirate hat. Faces the camera. */
const crab = () => {
  const R = C.red, D = C.terraDark;
  return group([
    ball(0.27, R, { s: [1.25, 0.72, 0.9], p: [0, 0.23, 0] }), ball(0.2, C.orange, { s: [1.25, 0.5, 0.8], p: [0, 0.13, 0.08] }),
    ...[-1, 1].flatMap(s => [
      ...[-0.12, 0.02, 0.15].map((z, i) => [bar([s * 0.26, 0.2, z], [s * (0.45 + i * 0.01), 0.25, z * 1.7], 0.035, D, { r1: 0.03 }), bar([s * (0.45 + i * 0.01), 0.25, z * 1.7], [s * 0.53, 0, z * 2.1], 0.03, D, { r1: 0.012 })]),
      bar([s * 0.27, 0.25, 0.13], [s * 0.47, 0.44, 0.24], 0.055, D),
      group([mesh(hull([[-0.09, 0, -0.05], [0.09, 0, -0.05], [-0.09, 0, 0.05], [0.09, 0, 0.05], [-0.15, 0.13, 0.05], [-0.15, 0.13, -0.05], [-0.07, 0.31, 0], [0.0, 0.13, 0.06], [0.0, 0.13, -0.06]]), R), mesh(hull([[0.0, 0.07, 0.05], [0.0, 0.07, -0.05], [0.1, 0.07, 0.05], [0.1, 0.07, -0.05], [0.15, 0.17, 0], [0.09, 0.28, 0]]), C.orange)], { p: [s * 0.47, 0.42, 0.24], s: [s * 1.45, 1.45, 1.45], r: [-0.35, 0, s * -0.25] }),
      bar([s * 0.09, 0.36, 0.13], [s * 0.1, 0.5, 0.17], 0.024, R), ball(0.07, C.white, { d: 2, paint: 0, p: [s * 0.1, 0.53, 0.17] }), ball(0.034, C.dark, { d: 1, paint: 0, p: [s * 0.095, 0.535, 0.228] }),
      bar([s * 0.03, 0.64, 0.23], [s * 0.17, 0.6 + 0.05, 0.22], 0.016, D),
    ]),
    bar([-0.07, 0.235, 0.275], [0.07, 0.25, 0.275], 0.013, C.dark),
    group([mesh(hull([[-0.27, 0, 0.05], [0.27, 0, 0.05], [-0.27, 0, -0.05], [0.27, 0, -0.05], [-0.29, 0.07, 0], [0.29, 0.07, 0], [-0.13, 0.2, 0], [0.13, 0.2, 0], [0, 0.26, 0.03], [0, 0.26, -0.03], [0, 0, 0.13], [0, 0, -0.13]]), C.plum), ball(0.05, C.white, { d: 1, paint: 0, s: [1, 1, 0.5], p: [0, 0.12, 0.085] }), ...[-1, 1].map(s => eye(s * 0.018, 0.125, 0.11, 0.012))], { p: [0, 0.6, 0.02], r: [-0.12, 0, 0.09] }),
  ]);
};

// ---------- homes, one set for each player ----------
export const SEATS = ['red', 'blue', 'cream', 'plum'];
const shades = s => { const k = bold ? 'bold' : 'seat', c = C[`${k}-${s}`]; return [c, c, new THREE.Color(c).lerp(new THREE.Color(C[`${k}-${s}-d`]), 0.45).getStyle()]; };
/** Gable roof whose ridge runs along x, made from overlapping rows of chunky shingles. */
function gable(w, d, rise, cols, { y = 0, over = 0.12, n = 3, thick = 0.075 } = {}) {
  const run = d / 2 + over, len = Math.hypot(run, rise * (run / (d / 2))), ang = Math.atan2(rise, d / 2), kids = [];
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, z = side * run * t, yy = y + rise - Math.tan(ang) * run * t, end = w / 2 + over;
    let x = -end;
    while (x < end - 0.02) {
      let l = Math.min(rnd(0.3, 0.5), end - x); if (end - x - l < 0.16) l = end - x;
      kids.push(box(l - 0.012, thick, (len / n) * 1.16, pick(cols), { c: 0.018, p: [x + l / 2, yy + 0.02 + rnd(0, 0.014), z], r: [side * ang + side * 0.05, 0, 0] }));
      x += l;
    }
  }
  kids.push(bar([-w / 2 - over - 0.03, y + rise + 0.06, 0], [w / 2 + over + 0.03, y + rise + 0.06, 0], 0.06, cols[2], { n: 6 }));
  return group(kids);
}
const walls = (w, d, h, rise, color, k = 1.05) => { const X = w / 2, Z = d / 2, R = rise - 0.03; return mesh(hull([[-X, 0, -Z], [X, 0, -Z], [-X, 0, Z], [X, 0, Z], [-X * k, h, -Z * k], [X * k, h, -Z * k], [-X * k, h, Z * k], [X * k, h, Z * k], [-X * k, h + R, 0], [X * k, h + R, 0]]), color, { paint: 0.04, scale: 2.6 }); };
// Fittings face +x. side 'z' turns them to face +z.
const face = (kids, side, a, y, out) => group(kids, side === 'x' ? { p: [out, y, -a] } : { p: [a, y, out], r: [0, -PI / 2, 0] });
const door = (color, h = 0.42, w = 0.28) => [box(0.05, h + 0.06, w + 0.1, C.wood3), box(0.075, h, w, color), ball(0.028, C.gold, { d: 0, p: [0.05, h * 0.45, w * 0.3] })];
const win = (w = 0.24, h = 0.24) => [box(0.05, h + 0.09, w + 0.09, C.white), box(0.07, h, w, C.blue, { p: [0, 0.045, 0] }), box(0.085, h, 0.035, C.white, { p: [0, 0.045, 0] }), box(0.085, 0.035, w, C.white, { p: [0, 0.045 + h / 2, 0] })];
const chimney = (x, z, y0, h) => group([box(0.2, h, 0.2, C.terraDark, { paint: 0.12, scale: 9 }), box(0.27, 0.08, 0.27, C.terra, { p: [0, h, 0] })], { p: [x, y0, z] });
const flag = (color, h = 0.5) => group([bar([0, 0, 0], [0, h, 0], 0.025, C.post), mesh(hull([[0, h, 0.012], [0, h - 0.22, 0.012], [0.3, h - 0.09, 0], [0, h, -0.012], [0, h - 0.22, -0.012]]), color)]);
const wallOf = s => (s === 'cream' ? C.woodDark : C.cream);
const cottage = s => {
  const c = shades(s), w = 0.95, d = 0.84, h = 0.44;
  return turned(group([box(w + 0.16, 0.08, d + 0.16, C.rock), group([walls(w, d, h, 0.5, wallOf(s)), gable(w, d, 0.5, c, { y: h }), face(door(c[2]), 'z', -0.2, 0, d / 2), face(win(0.2, 0.2), 'z', 0.25, 0.14, d / 2 + 0.01), face(win(), 'x', 0, 0.17, w / 2 + 0.01)], { p: [0, 0.07, 0] }), chimney(-0.28, -0.2, 0.6, 0.52)], { s: bold ? 0.47 : 0.46 }));
};
const house = s => {
  const c = shades(s), w = 1.05, d = 0.9, h = 0.86, W = wallOf(s), T = bold ? 1.2 : 1.42, cap = bold ? 0.5 : 0.56;
  return turned(group([box(1.56, 0.1, 1.24, C.rock, { p: [-0.12, 0, 0] }), group([
    walls(w, d, h, 0.52, W), gable(w, d, 0.52, c, { y: h }), box(w * 1.06, 0.06, d * 1.06, C.wood2, { p: [0, 0.43, 0] }),
    face(door(c[2]), 'z', 0.0, 0, d / 2), face(win(0.2, 0.22), 'z', -0.3, 0.55, d / 2 + 0.02), face(win(0.2, 0.22), 'z', 0.3, 0.55, d / 2 + 0.02), face(win(0.26, 0.24), 'x', 0, 0.56, w / 2 + 0.02), face(win(0.26, 0.2), 'x', 0, 0.12, w / 2 + 0.01),
    group([cyl(0.33, 0.29, T, W, { n: 8 }), cyl(0.33, 0.33, 0.07, C.wood2, { n: 8, p: [0, T - 0.06, 0] }), cyl(0.44, 0.02, cap, c[0], { n: 8, p: [0, T, 0] }), group(win(0.16, 0.24), { p: [0.21, T - 0.47, 0.21], r: [0, -PI / 4, 0] }), group([flag(c[0], bold ? 0.36 : 0.42)], { p: [0, T + cap - 0.1, 0] })], { p: [-0.6, 0, 0.12] }),
  ], { p: [0, 0.08, 0] })], { s: bold ? 0.45 : 0.46 }));
};
const path = (s, turn) => { const c = shades(s); return group(bold ? [...[-0.09, 0.09].map(z => box(0.8, 0.045, 0.04, C.woodDark, { p: [0, 0, z] })), ...Array.from({ length: 6 }, (_, i) => box(0.125, 0.07, 0.3 + rnd(-0.015, 0.02), c[i % 3 === 1 ? 2 : 0], { c: 0.016, p: [-0.34 + i * 0.136, 0.035, rnd(-0.008, 0.008)], r: [0, rnd(-0.04, 0.04), 0] }))] : [...[-0.065, 0.065].map(z => box(0.76, 0.035, 0.035, C.woodDark, { p: [0, 0, z] })), ...Array.from({ length: 7 }, (_, i) => box(0.094, 0.05, 0.225 + rnd(-0.015, 0.02), c[i % 3 === 1 ? 2 : 0], { c: 0.014, p: [-0.324 + i * 0.108, 0.025, rnd(-0.008, 0.008)], r: [0, rnd(-0.05, 0.05), 0] }))], { r: [0, turn, 0] }); };

// ---------- what grows, grazes and gets dug up on each tile ----------
const at = (x, z, o, a = 0, s = 1) => group([o], { p: [x, 0, z], r: [0, a, 0], s });
const bricks = (n = 3) => group(Array.from({ length: n }, (_, y) => [0, 1].map(i => box(0.13, 0.055, 0.1, pick([C.terra, C.terraDark, '#ee9a66']), { c: 0.01, p: [(i - 0.5) * 0.14 + (y % 2) * 0.03, y * 0.058, rnd(-0.008, 0.008)] }))));
const fence = n => group([...Array.from({ length: n + 1 }, (_, i) => box(0.035, 0.17, 0.035, C.post, { p: [i * 0.17, 0, 0] })), ...[0.05, 0.11].map(y => box(n * 0.17 + 0.05, 0.026, 0.02, C.wood, { p: [n * 0.085, y, 0.01], r: [0, 0, rnd(-0.02, 0.02)] }))]);
const crystal = c => group([[0, 0, 0.2, 0], [0.06, 0.02, 0.13, -0.35], [-0.05, 0.02, 0.12, 0.35]].map(([x, z, h, a]) => cyl(0.035, 0.004, h, c, { n: 5, p: [x, 0, z], r: [0, 0, a] })));
/** How big Bold pieces draws the scenery, and how tall on top of that. */
const LOW = { timber: [0.68, 0.95], wool: [0.84, 1], wheat: [1, 0.62], clay: [0.78, 0.9], stone: [0.74, 0.72], cove: [0.7, 1] };
const low = (land, o) => { const [k, tall] = LOW[land]; o.scale.multiply(new THREE.Vector3(k, k * tall, k)); o.position.x *= 0.95; o.position.z *= 0.95; return o; };
const clearing = 0.33; // kept free in the middle of the tile for the number
const props = {
  timber: [
    () => [[-0.5, -0.32, 0.62], [-0.18, -0.55, 0.7], [0.16, -0.42, 0.56], [0.5, -0.34, 0.66]].map(([x, z, h], i) => at(x, z, i % 2 ? pine(h + 0.06) : bushy(h))).concat([at(0.62, 0.02, pine(0.46, C.leaf)), at(-0.6, 0.06, pine(0.5)), at(-0.56, 0.34, logs(0.26), 0.4), at(0.55, 0.34, bush(C.leaf2, C.magenta)), at(0.32, -0.12, tuft())]),
    () => [at(-0.46, -0.28, palm(1.5, 0.3, 2.5), 0, 0.42), at(0.0, -0.52, pine(0.72)), at(0.34, -0.36, bushy(0.62, C.leaf2)), at(0.6, -0.16, pine(0.56)), at(-0.62, 0.1, bushy(0.44)), at(0.52, 0.26, logs(0.28), -0.5), at(-0.5, 0.4, bush(C.leaf, C.yellow)), at(-0.24, -0.24, pine(0.42, C.leaf))],
  ],
  wool: [
    () => [at(-0.34, -0.26, sheep(), 0.3, 0.86), at(0.3, -0.38, sheep(), 2.7, 0.8), at(0.56, 0.12, sheep(), -2.2, 0.68), at(-0.66, 0.02, tuft()), at(-0.5, 0.36, bush(C.leaf3, C.pink)), at(-0.16, -0.62, fence(3), -0.05), ...[[0.0, -0.32], [0.44, 0.42], [-0.62, 0.22], [0.62, -0.18]].map(([x, z], i) => at(x, z, flower([C.white, C.magenta, C.yellow][i % 3])))],
    () => [at(0.05, -0.38, sheep(), 0.9, 0.9), at(-0.5, -0.06, sheep(), -0.4, 0.78), at(0.44, -0.62 + 0.18, bushy(0.5, C.leaf3)), at(-0.62, -0.34, fence(3), 0.5), at(0.6, 0.06, bush(C.leaf, C.magenta)), at(-0.42, 0.42, tuft()), ...[[0.42, 0.42], [-0.6, 0.24], [0.3, -0.16], [-0.24, -0.6]].map(([x, z], i) => at(x, z, flower([C.pink, C.white, C.yellow][i % 3])))],
  ],
  wheat: [0, 1].map(v => () => {
    const k = [];
    for (let z = -0.62; z < 0.5; z += 0.135) for (let x = -0.68; x < 0.7; x += 0.095) {
      const X = x + rnd(-0.015, 0.015), Z = z + rnd(-0.01, 0.01), edge = Math.max(Math.abs(X), Math.abs(X) / 2 + Math.abs(Z) * 0.866);
      if (edge > 0.66 || Math.hypot(X, (Z - (bold ? 0.06 : 0.2)) * 1.02) < clearing + 0.02 || (v && Math.hypot(X - 0.45, Z - 0.12) < 0.2)) continue;
      k.push(at(X, Z, stalk(), rnd(0, 6)));
    }
    if (v) k.push(group([cyl(0.12, 0.12, 0.2, C.straw, { n: 10, paint: 0.1, scale: 14 }), cyl(0.085, 0.085, 0.01, C.gold, { n: 10, p: [0, 0.2, 0] })], { p: [0.52, 0.12, 0.05], r: [PI / 2, 0, -0.35] }));
    return k;
  }),
  clay: [
    () => [at(-0.26, -0.4, group([rock(0.34, 0.2, C.terra), at(0.02, -0.02, group([rock(0.22, 0.17, '#ee9a66')], { p: [0, 0.16, 0] }))])), at(0.36, -0.36, bricks(4), 0.3), at(0.58, -0.08, bricks(2), -0.4), at(-0.58, 0.1, group([lathe([[0, 0], [0.07, 0], [0.105, 0.09], [0.06, 0.17], [0.08, 0.2], [0.05, 0.2]], C.terraDark, { n: 9 })])), at(-0.46, 0.38, bricks(2), 0.7), at(0.5, 0.36, rock(0.1, 0.09, C.terraDark)), at(0.1, -0.6, tuft(C.lime))],
    () => [at(0.28, -0.4, group([rock(0.36, 0.17, C.terraDark), group([rock(0.24, 0.17, C.terra)], { p: [0.03, 0.14, 0] })])), at(-0.36, -0.4, bricks(5), -0.2), at(-0.58, -0.08, bricks(3), 0.3), at(0.6, 0.08, rock(0.12, 0.12, '#ee9a66')), at(0.46, 0.38, bricks(2), -0.5), at(-0.5, 0.36, group([plank(0.3, 0.09, { r: [0, 0.4, 0] }), bar([0.02, 0.05, -0.05], [0.09, 0.36, -0.06], 0.014, C.wood3), box(0.07, 0.09, 0.03, C.metal, { p: [0, 0.0, -0.05] })]))],
  ],
  stone: [
    () => [at(-0.32, -0.38, rock(0.32, 0.56, C.rock2)), at(0.12, -0.5, rock(0.27, 0.42, C.rock)), at(0.48, -0.26, rock(0.22, 0.32, C.rock2)), at(-0.62, 0.08, rock(0.13, 0.15, C.rock)), at(0.6, 0.14, rock(0.1, 0.1, C.rock2)), at(0.3, -0.2, crystal(C.blue)), at(-0.5, 0.36, crystal(C.blue), 0.6, 0.8), at(0.46, 0.4, rock(0.09, 0.08, C.rock))],
    () => [at(0.26, -0.42, rock(0.36, 0.62, C.rock)), at(-0.22, -0.48, rock(0.26, 0.36, C.rock2)), at(-0.54, -0.18, rock(0.2, 0.28, C.rock)), at(0.62, -0.04, rock(0.13, 0.17, C.rock2)), at(-0.6, 0.18, crystal(C.blue), 0, 0.9), at(0.54, 0.32, rock(0.13, 0.12, C.rock)), at(-0.06, -0.2, rock(0.08, 0.07, C.rock2)), at(-0.44, 0.42, rock(0.08, 0.07, C.rock))],
  ],
  cove: [() => [at(...(bold ? [-0.5, 0.02] : [-0.44, -0.34]), palm(1.6, 0.42, 0.5), 0, 0.46), at(...(bold ? [0.5, -0.1] : [0.42, -0.42]), palm(1.2, -0.3, 0.3), 0, 0.42), at(0.56, 0.2, group([log(0.34, 0.045)], { p: [0.1, 0.045, 0] }), 0.5), at(-0.56, 0.24, rock(0.12, 0.12, C.rock)), at(-0.4, 0.4, group(ring(5, () => leaf(0.09, 0.05, C.orange, { rise: 0, drop: 0, seg: 2 })), { p: [0, 0.02, 0] })), at(0.36, 0.46, ball(0.045, C.pink, { d: 0, s: [1, 0.6, 1], p: [0, 0.02, 0] })), at(0.06, -0.58, tuft(C.lime))]],
};
const boat = () => group([mesh(hull([[-0.3, 0.3, -0.45], [0.3, 0.3, -0.45], [-0.34, 0.3, 0.2], [0.34, 0.3, 0.2], [0, 0.34, 0.66], [-0.2, 0, -0.4], [0.2, 0, -0.4], [-0.2, 0, 0.2], [0.2, 0, 0.2], [0, 0.02, 0.5]]), C.wood2), mesh(hull([[-0.23, 0.305, -0.38], [0.23, 0.305, -0.38], [-0.26, 0.305, 0.17], [0.26, 0.305, 0.17], [0, 0.335, 0.52]]), C.brown), box(0.54, 0.05, 0.14, C.wood3, { p: [0, 0.29, -0.2] }), box(0.54, 0.05, 0.14, C.wood3, { p: [0, 0.29, 0.14] })], { p: [0, -0.1, 0] });
const sail = (c = C.magenta) => group([boat(), bar([0, 0.2, 0.05], [0, 1.25, 0.05], 0.035, C.post), mesh(hull([[0.02, 0.42, 0.09], [0.02, 1.2, 0.07], [0.62, 0.45, -0.2], [0.02, 0.42, 0.05], [0.02, 1.2, 0.05]]), C.white), mesh(hull([[-0.03, 0.5, 0.09], [-0.03, 1.02, 0.07], [-0.36, 0.52, 0.3], [-0.03, 0.5, 0.05]]), c)]);
const cloud = puffs => group(puffs.map(([x, y, z, r]) => ball(r, C.white, { d: 2, jit: 0.02, s: [1, 0.72, 1], p: [x, y + r * 0.5, z], paint: 0 })));
const token = () => group([cyl(0.29, 0.3, 0.05, C.woodDark, { n: 24 }), cyl(0.265, 0.265, 0.02, C.white, { n: 24, p: [0, 0.045, 0], paint: 0.02 })]);

export const LANDS = Object.keys(props);
/** What stands on each tile, in parts from back to front. The game draws every part by itself, so one tree can turn see-through while the rest stay solid. */
export const SCENERY = Object.fromEntries(LANDS.flatMap(l => props[l].map((f, i) => [`${l}${i + 1}`, () => {
  const kids = f().flat(9).filter(Boolean).map(o => (bold ? low(l, o) : o)), parts = new Map();
  kids.forEach((o, n) => { const { x, z } = o.position, key = l === 'wheat' ? `${z < -0.4 ? 0 : z < -0.1 ? 1 : 2},${x < -0.25 ? 0 : x < 0.25 ? 1 : 2}` : n; parts.set(key, [...(parts.get(key) ?? []), o]); });
  return [...parts.values()].sort((a, b) => Math.max(...a.map(o => o.position.z)) - Math.max(...b.map(o => o.position.z))).map(p => group(p, { p: [0, 0.05, 0] }));
}])));
/** Sprites standing on the board. The game sorts these by how near they are. */
export const SPRITES = {
  ...Object.fromEntries(SEATS.flatMap((s, i) => [[`cottage${i}`, () => cottage(s)], [`house${i}`, () => house(s)], ...[PI / 2, PI / 6, -PI / 6].map((a, k) => [`path${i}_${k}`, () => path(s, a)])])),
  crab, token, boat1: () => group([boat()], { s: 0.62, r: [0, 0.9, 0] }), boat2: () => group([sail()], { s: 0.6, r: [0, -0.8, 0] }), boat3: () => group([sail(C.orange)], { s: 0.6, r: [0, 0.7, 0] }),
  cloud1: () => group([cloud([[0, 0, 0, 0.85], [0.95, 0, 0.1, 0.62], [-0.95, 0, 0.05, 0.66], [1.6, 0, 0, 0.36], [-1.6, 0, 0.1, 0.4], [0.4, 0.3, -0.2, 0.6]])], { s: 0.8 }), cloud2: () => group([cloud([[0.2, 0, 0, 0.7], [-0.7, 0, 0.1, 0.5], [0.95, 0, 0.05, 0.44], [-1.2, 0, 0, 0.3]])], { s: 0.8 }),
};
/** What belongs to a player. */
export const PIECES = Object.keys(SPRITES).filter(n => /^(cottage|house|path)\d/.test(n));
export const NO_SHADOW = ['cloud1', 'cloud2'];

// ---------- icons ----------
const sheaf = () => group([...Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, r = 0.03 * Math.sqrt(i), x = Math.cos(a) * r, z = Math.sin(a) * r; return group([bar([x, 0, z], [x * 3.4, 0.62, z * 3.4], 0.018, C.gold), ...[0, 1, 2, 3].map(k => ball(0.052 - k * 0.006, k % 2 ? C.yellow : C.gold, { d: 0, p: [x * (3.4 + k * 0.25), 0.62 + k * 0.062, z * (3.4 + k * 0.25)] }))]); }), cyl(0.12, 0.12, 0.09, C.magenta, { n: 9, p: [0, 0.26, 0] })]);
const slip = (c, mark, r, p) => group([box(0.56, 0.78, 0.035, C.white, { c: 0.05, paint: 0 }), box(0.44, 0.64, 0.02, c, { c: 0.04, p: [0, 0.07, 0.02], paint: 0.03 }), group([mark], { p: [0, 0.39, 0.05] })], { r: [0, 0, r], p });
const star = (r = 0.17, c = C.gold) => mesh((() => { const s = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const a = (i * PI) / 5 + PI / 2, q = i % 2 ? r * 0.5 : r; return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q); })); return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }); })(), c, { paint: 0 });
const arrow = c => mesh((() => new THREE.ExtrudeGeometry(new THREE.Shape([[-0.42, -0.1], [0.08, -0.1], [0.08, -0.26], [0.46, 0.02], [0.08, 0.3], [0.08, 0.14], [-0.42, 0.14]].map(p => new THREE.Vector2(...p))), { depth: 0.12, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }))(), c, { paint: 0.02 });
const coin = p => group([cyl(0.13, 0.13, 0.05, C.gold, { n: 14, paint: 0 }), cyl(0.09, 0.09, 0.01, C.yellow, { n: 14, p: [0, 0.05, 0], paint: 0 })], { p });
const chest = () => group([box(0.8, 0.38, 0.5, C.wood2, { c: 0.03 }), ...[-0.3, 0.3].map(x => box(0.09, 0.4, 0.53, C.plum, { p: [x, 0, 0], c: 0.01 })), group([box(0.8, 0.2, 0.5, C.wood, { c: 0.08, top: 0.9 }), ...[-0.3, 0.3].map(x => box(0.09, 0.215, 0.52, C.plum, { p: [x, 0, 0], c: 0.02, top: 0.92 }))], { p: [0, 0.52, -0.2], r: [-0.75, 0, 0] }), ...[[-0.2, 0.36, 0.05], [0.05, 0.38, 0.08], [0.24, 0.35, 0], [-0.05, 0.36, -0.1], [0.13, 0.42, -0.06]].map((p, i) => group([coin([0, 0, 0])], { p, r: [i * 0.2 - 0.3, 0, i * 0.15 - 0.3] })), box(0.14, 0.16, 0.05, C.gold, { p: [0, 0.18, 0.25], c: 0.02 })], { r: [0, -0.45, 0] });
const net = () => group([bar([-0.5, 0, 0], [0.02, 0.66, 0], 0.05, C.wood2, { n: 7 }), group([
  ...Array.from({ length: 14 }, (_, i) => { const q = k => [Math.cos((k / 14) * 2 * PI) * 0.3, 0, Math.sin((k / 14) * 2 * PI) * 0.3]; return bar(q(i), q(i + 1), 0.045, C.magenta, { n: 6, paint: 0 }); }),
  // the bag: strings running down to a point, tied round three times
  ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 2 * PI, q = [[0.3, 0], [0.27, -0.2], [0.19, -0.38], [0.04, -0.52]].map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]); return [0, 1, 2].map(k => bar(q[k], q[k + 1], 0.02, C.white, { n: 5, paint: 0 })); }),
  ...[[0.27, -0.2], [0.19, -0.38]].flatMap(([r, y]) => Array.from({ length: 9 }, (_, i) => { const q = k => [Math.cos((k / 9) * 2 * PI) * r, y, Math.sin((k / 9) * 2 * PI) * r]; return bar(q(i), q(i + 1), 0.018, C.cream, { n: 5, paint: 0 }); })),
], { p: [0.27, 0.86, 0], r: [0.25, 0, 0.25] })]);
const lighthouse = () => group([rock(0.42, 0.16, C.rock2), ...[C.white, C.red, C.white, C.red].map((c, i) => cyl(0.25 - i * 0.03, 0.225 - i * 0.03, 0.23, c, { n: 10, p: [0, 0.12 + i * 0.225, 0], paint: 0.02 })), cyl(0.2, 0.2, 0.05, C.plum, { n: 10, p: [0, 1.02, 0] }), cyl(0.11, 0.11, 0.17, C.yellow, { n: 8, p: [0, 1.07, 0], paint: 0 }), cyl(0.19, 0.02, 0.18, C.red, { n: 10, p: [0, 1.24, 0] })]);
const hammer = () => group([bar([0, 0, 0], [0, 0.82, 0], 0.05, C.wood2, { n: 7 }), box(0.46, 0.2, 0.2, C.metal, { p: [0, 0.76, 0], c: 0.035 }), box(0.08, 0.22, 0.22, C.plum, { p: [0.2, 0.75, 0], c: 0.02 })], { r: [0, 0, -0.55] });
const cup = () => group([box(0.42, 0.12, 0.42, C.plum), cyl(0.06, 0.05, 0.22, C.gold, { p: [0, 0.12, 0] }), lathe([[0, 0], [0.12, 0.02], [0.28, 0.2], [0.31, 0.46], [0.25, 0.46], [0, 0.4]], C.gold, { n: 12, p: [0, 0.3, 0], paint: 0 }), ...[-1, 1].flatMap(s => Array.from({ length: 5 }, (_, i) => { const q = k => { const a = -1.2 + k * 0.5; return [s * (0.28 + Math.cos(a) * 0.13), 0.57 + Math.sin(a) * 0.14, 0]; }; return bar(q(i), q(i + 1), 0.03, C.orange, { paint: 0 }); })), group([star(0.12, C.white)], { p: [0, 0.55, 0.29] })]);
const glass = () => group([cyl(0.28, 0.28, 0.08, C.wood2, { n: 8 }), cyl(0.28, 0.28, 0.08, C.wood2, { n: 8, p: [0, 0.82, 0] }), ...[0, 1, 2].map(i => { const a = i * 2.09 + 0.5; return bar([Math.cos(a) * 0.23, 0.05, Math.sin(a) * 0.23], [Math.cos(a) * 0.23, 0.85, Math.sin(a) * 0.23], 0.025, C.woodDark); }), lathe([[0, 0], [0.2, 0.02], [0.18, 0.2], [0.03, 0.36], [0.18, 0.54], [0.2, 0.72], [0, 0.74]], C.gold, { n: 10, p: [0, 0.08, 0], paint: 0 })]);
const book = () => group([box(0.8, 0.09, 1, C.magenta, { c: 0.03 }), box(0.72, 0.14, 0.92, C.white, { c: 0.01, p: [0.03, 0.06, 0], paint: 0 }), box(0.8, 0.07, 1, C.magenta, { c: 0.03, p: [0, 0.18, 0] }), group([star(0.24, C.gold)], { p: [0.02, 0.24, 0.02], r: [-PI / 2, 0, 0] })], { r: [0.75, -0.35, 0] });
const tasks = () => group([box(0.72, 0.94, 0.07, C.wood2, { c: 0.03 }), box(0.58, 0.74, 0.03, C.white, { p: [0, 0.07, 0.04], c: 0.01, paint: 0 }), box(0.3, 0.11, 0.09, C.magenta, { p: [0, 0.83, 0.04], c: 0.025 }), ...[0.62, 0.45, 0.28, 0.14].map((y, i) => box([0.42, 0.34, 0.44, 0.26][i], 0.06, 0.02, [C.leaf, C.plum, C.orange, C.plum][i], { p: [-0.03 - (i % 2) * 0.04, y, 0.06], c: 0.005, paint: 0 }))], { r: [-0.25, -0.35, 0] });
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
/** A die showing n on top, with believable sides. */
const die = n => {
  const spot = n === 1 ? 0.13 : 0.085, front = n === 2 || n === 5 ? 3 : 2, side = [1, 6].includes(n) ? 3 : n === 3 || n === 4 ? (front === 2 ? 1 : 2) : 1;
  const on = (k, put, r = 0.07) => PIPS[k].map(([a, b]) => group([cyl(r, r, 0.012, k === 1 ? C.magenta : C.dark, { n: 12, paint: 0 })], put(a * 0.23, b * 0.23)));
  return group([box(0.9, 0.9, 0.9, C.white, { c: 0.1, paint: 0.02 }), on(n, (a, b) => ({ p: [a, 0.898, b] }), spot), on(front, (a, b) => ({ p: [a, 0.45 + b, 0.448], r: [PI / 2, 0, 0] })), on(side, (a, b) => ({ p: [0.448, 0.45 + b, a], r: [0, 0, -PI / 2] }))], { r: [0, -0.5, 0] });
};
const fluff = () => group([ball(0.34, C.white, { jit: 0.1, p: [0, 0.3, 0] }), ...[[0.28, 0.26, 0.12], [-0.28, 0.27, 0.1], [0.12, 0.5, 0.05], [-0.13, 0.5, 0], [0.02, 0.24, 0.27], [0.2, 0.15, 0.2], [-0.2, 0.15, 0.2]].map(p => ball(0.18, C.white, { jit: 0.1, p })), box(0.72, 0.1, 0.1, C.magenta, { c: 0.02, p: [0, 0.27, 0.36] })]);
const facing = (o, a = -0.75) => group([o], { r: [0, a, 0] });
export const ICONS = {
  timber: () => group([logs(0.62)], { r: [0, -0.6, 0], s: [1, 1.6, 1.6] }), clay: () => group([[-0.17, 0, 0], [0.17, 0, 0], [0, 0.17, 0]].map((p, i) => box(0.32, 0.16, 0.22, [C.terra, C.terraDark, '#ee9a66'][i], { c: 0.02, p })), { r: [0, -0.5, 0] }), wool: fluff, wheat: sheaf,
  stone: () => group([group([rock(0.34, 0.42, C.rock2)]), group([rock(0.24, 0.28, C.rock)], { p: [0.36, 0, 0.16] }), group([crystal(C.blue)], { p: [-0.12, 0, 0.36], s: 1.3 })]),
  ...Object.fromEntries(SEATS.flatMap((s, i) => [[`cottage${i}`, () => cottage(s)], [`house${i}`, () => house(s)], [`path${i}`, () => path(s, PI / 6)]])),
  card: () => group([slip(C.magenta, star(), 0.16, [-0.16, 0.02, -0.06]), slip(C.blueDark, star(0.17, C.yellow), -0.12, [0.14, 0, 0.04])], { r: [-0.35, 0, 0] }),
  net, landmark: lighthouse, carpenters: () => group([hammer(), ...[0, 1].map(i => plank(0.85, 0.2, { p: [0.05, i * 0.055, 0.22 - i * 0.05], r: [0, 0.25 - i * 0.35, 0] }))]), ship: () => facing(sail(), -0.9), tax: chest,
  crab, trade: () => group([group([arrow(C.leaf3)], { p: [0, 0.36, 0] }), group([arrow(C.magenta)], { p: [0, -0.2, 0.05], r: [0, PI, 0] })], { r: [-0.4, -0.25, 0] }),
  bank: chest, cup, glass, book, log: tasks, ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [`die${n}`, () => die(n)])),
  hen: () => facing(hen()), sheep: () => facing(sheep()), bot: () => facing(hen()), friends: () => group([group([sheep()], { p: [-0.22, 0, -0.1], r: [0, -0.5, 0] }), group([hen()], { p: [0.25, 0, 0.1], r: [0, -1.8, 0] })]),
  tick: () => group([group([box(0.18, 0.42, 0.16, C.leaf3, { c: 0.03, paint: 0 })], { r: [0, 0, 0.8], p: [0, 0, 0] }), group([box(0.18, 0.84, 0.16, C.leaf3, { c: 0.03, paint: 0 })], { r: [0, 0, -0.65], p: [-0.07, 0.02, 0] })], { r: [-0.3, 0, 0] }),
  cross: () => group([-1, 1].map(s => group([box(0.18, 0.9, 0.16 - s * 0.01, C.red, { c: 0.03, paint: 0, p: [0, -0.45, 0] })], { r: [0, 0, s * 0.785] })), { r: [-0.4, 0, 0] }),
};
