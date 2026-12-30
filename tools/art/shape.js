// Turns a distance field into chunky land with a soft lip.
import { THREE, mesh } from './kit.js';

/** Marching squares at an iso level, returned as closed loops. */
export function contour(f, iso, W, H, step = 0.0625) {
  const nx = Math.round((W + 4) / step), nz = Math.round((H + 4) / step), v = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) v[j * (nx + 1) + i] = f(i * step - 2, j * step - 2) - iso;
  const next = new Map(), P = new Map(), at = (i, j) => v[j * (nx + 1) + i];
  const edge = (i, j, horiz) => {
    const key = `${i},${j},${+horiz}`;
    if (!P.has(key)) { const a = at(i, j), b = horiz ? at(i + 1, j) : at(i, j + 1), t = a / (a - b); P.set(key, [(i + (horiz ? t : 0)) * step - 2, (j + (horiz ? 0 : t)) * step - 2]); }
    return key;
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c = (at(i, j) < 0) | ((at(i + 1, j) < 0) << 1) | ((at(i + 1, j + 1) < 0) << 2) | ((at(i, j + 1) < 0) << 3);
    if (!c || c === 15) continue;
    const T = edge.bind(0, i, j, true), R = edge.bind(0, i + 1, j, false), B = edge.bind(0, i, j + 1, true), L = edge.bind(0, i, j, false);
    const S = { 1: [[L, T]], 2: [[T, R]], 3: [[L, R]], 4: [[R, B]], 5: [[L, T], [R, B]], 6: [[T, B]], 7: [[L, B]], 8: [[B, L]], 9: [[B, T]], 10: [[T, R], [B, L]], 11: [[B, R]], 12: [[R, L]], 13: [[R, T]], 14: [[T, L]] }[c];
    for (const [a, b] of S) next.set(a(), b());
  }
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value, loop = [];
    for (let k = start; next.has(k);) { loop.push(P.get(k)); const n = next.get(k); next.delete(k); k = n; }
    if (loop.length > 8) loops.push(loop.filter((_, i) => i % 2 === 0));
  }
  return loops;
}
const area = l => l.reduce((s, [x, y], i) => { const [a, b] = l[(i + 1) % l.length]; return s + x * b - a * y; }, 0) / 2;
const inside = ([x, y], l) => l.reduce((c, [ax, ay], i) => { const [bx, by] = l[(i + 1) % l.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !c : c; }, false);
export function shapes(loops) {
  const big = loops.reduce((a, b) => (Math.abs(area(a)) > Math.abs(area(b)) ? a : b)), sign = Math.sign(area(big));
  const outer = loops.filter(l => Math.sign(area(l)) === sign), holes = loops.filter(l => Math.sign(area(l)) !== sign);
  return outer.map(o => { const s = new THREE.Shape(o.map(p => new THREE.Vector2(...p))); s.holes = holes.filter(h => inside(h[0], o)).map(h => new THREE.Path(h.map(p => new THREE.Vector2(...p)))); return s; });
}
/** Extrude loops lying on the ground plane from y0 up to y1 with a soft lip. */
export function extrude(loops, y0, y1, color, opts = {}) {
  const bevel = opts.bevel ?? 0.05;
  const g = new THREE.ExtrudeGeometry(shapes(loops), { depth: y1 - y0 - bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 1 });
  g.rotateX(Math.PI / 2); g.scale(1, -1, 1); g.translate(0, y0, 0);
  const idx = g.attributes.position; // mirrored above, so flip the winding back
  for (let i = 0; i < idx.count; i += 3) { const a = [idx.getX(i), idx.getY(i), idx.getZ(i)]; idx.setXYZ(i, idx.getX(i + 1), idx.getY(i + 1), idx.getZ(i + 1)); idx.setXYZ(i + 1, ...a); }
  return mesh(g, color, opts);
}

