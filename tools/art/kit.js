// Shared look for every Hexbound render, from the same toolkit as Farmstead Valley: flat colour, three hard light bands, mauve shadows.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import tokens from '../../design/tokens.json';
export { THREE };
THREE.ColorManagement.enabled = false;

/** The art palette. Colours live in design/tokens.json, nowhere else. */
export const C = Object.fromEntries(tokens.color.tokens.filter(t => /^(art|land|seat|bold)-/.test(t.name)).map(t => [t.name.replace(/^art-/, ''), t.value]));
export const SHADOW = [0.66, 0.6, 0.78];
export const LIGHT = new THREE.Vector3(0.62, 0.8, 0.14).normalize();

let seed = 1;
export const setSeed = n => { seed = n * 7919 + 13; };
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((seed - 1) / 2147483646) * (b - a); };
export const pick = a => a[Math.floor(rnd() * a.length)];

const ramp = new Uint8Array(32).map((_, i) => { const d = ((i + 0.5) / 32) * 2 - 1; return d < 0.1 ? 0 : d < 0.62 ? 150 : 255; });
const gradientMap = new THREE.DataTexture(ramp, 32, 1, THREE.RedFormat);
gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
gradientMap.needsUpdate = true;

const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const mats = new Map();
/** paint: strength of the blotchy brush marks, scale: their size, checker: second colour for the grass squares, cell: their size. */
export function mat(color, { paint = 0.05, scale = 3.2, checker = null, cell = 1, side = THREE.DoubleSide } = {}) {
  const key = [color, paint, scale, checker, cell, side].join();
  if (mats.has(key)) return mats.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap, side, toneMapped: false });
  m.onBeforeCompile = s => {
    s.uniforms.uChk = { value: new THREE.Color(checker ?? color) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;uniform vec3 uChk;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${checker ? `vec2 q=mat2(.7071,.7071,-.7071,.7071)*vWp.xz/${cell.toFixed(3)}+.09*(vec2(vn(vWp*3.),vn(vWp*3.+9.))-.5);if(mod(floor(q.x)+floor(q.y),2.)>.5)diffuseColor.rgb=uChk;` : ''}
        float b=vn(vWp*vec3(${scale.toFixed(2)})+vec3(3.7));
        diffuseColor.rgb*=1.-${paint.toFixed(3)}*(step(.62,b)+step(.76,b));diffuseColor.rgb*=1.+${(paint * 0.5).toFixed(3)}*step(b,.25);`);
  };
  m.customProgramCacheKey = () => key;
  mats.set(key, m);
  return m;
}

const flat = g => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };
export function mesh(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, ...o } = {}) {
  const m = new THREE.Mesh(flat(geo), mat(color, o));
  m.position.set(...p); m.rotation.set(...r);
  Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s);
  m.castShadow = m.receiveShadow = true;
  return m;
}
export const group = (kids = [], { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) => {
  const g = new THREE.Group(); g.add(...kids.flat(9).filter(Boolean));
  g.position.set(...p); g.rotation.set(...r); Array.isArray(s) ? g.scale.set(...s) : g.scale.setScalar(s); return g;
};
export const hull = pts => new ConvexGeometry(pts.map(q => new THREE.Vector3(...q)));
/** Box with chamfered edges. top scales the upper face, base sits at y = 0. */
export function slab(w, h, d, c = 0.03, top = 1, jit = 0) {
  const pts = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, 1]) {
    const k = y ? top : 1, X = (sx * w * k) / 2, Z = (sz * d * k) / 2, Y = y * h, j = () => (jit ? rnd(-jit, jit) : 0);
    const iy = y ? Y - c : Y + c;
    pts.push([X - sx * c + j(), Y, Z - sz * c + j()], [X + j(), iy, Z - sz * c + j()], [X - sx * c + j(), iy, Z + j()]);
  }
  return hull(pts);
}
export const box = (w, h, d, color, o = {}) => mesh(slab(w, h, d, o.c ?? Math.min(w, h, d) * 0.16, o.top ?? 1, o.jit ?? 0), color, o);
/** Cylinder/cone standing on y = 0. */
export const cyl = (r0, r1, h, color, o = {}) => { const g = new THREE.CylinderGeometry(r1, r0, h, o.n ?? 8); g.translate(0, h / 2, 0); return mesh(g, color, o); };
/** Lumpy low-poly ball. */
export function ball(r, color, o = {}) {
  const g = new THREE.IcosahedronGeometry(r, o.d ?? 1), a = g.attributes.position, seen = new Map();
  if (o.jit) for (let i = 0; i < a.count; i++) {
    const k = [a.getX(i), a.getY(i), a.getZ(i)].map(v => v.toFixed(3)).join();
    if (!seen.has(k)) seen.set(k, 1 + rnd(-o.jit, o.jit));
    const f = seen.get(k); a.setXYZ(i, a.getX(i) * f, a.getY(i) * f, a.getZ(i) * f);
  }
  return mesh(g, color, o);
}
export const lathe = (pts, color, o = {}) => mesh(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), o.n ?? 9), color, o);
/** Folded leaf from the origin along +x, drooping at the tip. */
export function leaf(len, wid, color, o = {}) {
  const drop = o.drop ?? 0.35, rise = o.rise ?? 0.12, n = o.seg ?? 4, v = [], prof = o.prof ?? (t => Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) ** 0.7);
  const P = (t, e) => { const w = wid * prof(t) * 0.5; return [len * t * (1 - 0.16 * t), rise * Math.sin(t * Math.PI * 0.8) * len * 2 - drop * len * t * t - Math.abs(e) * w * 0.55, e * w]; };
  for (let i = 0; i < n; i++) for (const e of [-1, 1]) {
    const a = P(i / n, 0), b = P((i + 1) / n, 0), c = P((i + 1) / n, e), d = P(i / n, e);
    const q = e > 0 ? [a, d, c, a, c, b] : [a, c, d, a, b, c];
    v.push(...q.flat());
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return mesh(g, color, o);
}
/** Ring of n copies turned round the y axis. */
export const ring = (n, f, off = 0) => Array.from({ length: n }, (_, i) => group([f(i)], { r: [0, off + (i / n) * Math.PI * 2, 0] }));
export const bar = (a, b, r, color, o = {}) => { // rod between two points
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const m = cyl(r, o.r1 ?? r, d.length(), color, { n: 6, ...o }); m.position.copy(A);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
};
