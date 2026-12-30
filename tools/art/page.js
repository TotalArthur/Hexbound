// Runs inside headless Chromium. window.art.* is called by render.mjs.
import view from '../../src/game/camera.json';
import { C, LIGHT, SHADOW, THREE, setSeed } from './kit.js';
import { ICONS, LANDS, NO_SHADOW, PIECES, SCENERY, setBold, SPRITES } from './models.js';
import { buildIsland, patch } from './island.js';

const SS = 2, { scale: S, squash } = view; // px per world unit, and how much the ground is flattened
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setClearColor(0, 0);

function stage(object, { w, h, cx = 0, cy = 0, target = [0, 0, 0], reach, map = 2048, scale = S, tint = SHADOW, light = LIGHT, ss = SS }) {
  const scene = new THREE.Scene();
  scene.add(object, new THREE.AmbientLight(new THREE.Color(...tint), Math.PI));
  const sun = new THREE.DirectionalLight(new THREE.Color(...tint.map(v => 1 - v)), Math.PI);
  sun.position.set(...target).addScaledVector(light, 40); sun.target.position.set(...target);
  sun.castShadow = true; sun.shadow.mapSize.set(map, map); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.008; sun.shadow.radius = 1;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 80 });
  scene.add(sun, sun.target);
  const cam = new THREE.OrthographicCamera((-w / 2 + cx) / scale, (w / 2 + cx) / scale, (h / 2 + cy) / scale, (-h / 2 + cy) / scale, 0.1, 200);
  const t = new THREE.Vector3(...target);
  cam.position.copy(t).add(new THREE.Vector3(0, squash, Math.sqrt(1 - squash * squash)).multiplyScalar(80)); cam.lookAt(t);
  renderer.setSize(w * ss, h * ss, false);
  const gl = renderer.getContext(); // browsers quietly shrink huge canvases, which would crop the picture
  if (gl.drawingBufferWidth < Math.floor(w * ss) || gl.drawingBufferHeight < Math.floor(h * ss)) throw new Error(`canvas capped at ${gl.drawingBufferWidth}x${gl.drawingBufferHeight}, lower ss`);
  return { scene, cam };
}
const shot = ({ scene, cam }) => { renderer.render(scene, cam); return renderer.domElement.toDataURL('image/png'); };
/** The last picture again with a dark edge this many px wide round it. */
function edged(px, color) {
  const src = renderer.domElement, make = () => Object.assign(document.createElement('canvas'), { width: src.width, height: src.height }), a = make(), b = make(), x = a.getContext('2d'), y = b.getContext('2d'), n = 40;
  for (let i = 0; i < n; i++) x.drawImage(src, Math.cos((i / n) * 2 * Math.PI) * px * SS, Math.sin((i / n) * 2 * Math.PI) * px * SS);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, a.width, a.height);
  y.drawImage(a, 0, 0); y.drawImage(src, 0, 0);
  return b.toDataURL('image/png');
}
const shadowOnly = object => object.traverse(o => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }); });
const floor = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 1 })); m.receiveShadow = true; return m; };

const SOFT = [0.8, 0.71, 0.76], FRONT = new THREE.Vector3(0.45, 0.75, 0.72).normalize();
const SIZE = 640, UP = 120, seedFor = name => setSeed(name.length * 31 + name.charCodeAt(0) + name.charCodeAt(name.length - 1));
const grounds = LANDS.map(l => `ground_${l}`);
/** Hides an object but keeps its shadow falling on the others. */
const UNSEEN = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), unseen = o => o.traverse(m => { if (m.isMesh) m.material = UNSEEN; });
const make = (name, part) => {
  if (name.startsWith('ground_')) return patch(name.slice(7));
  if (!SCENERY[name]) return SPRITES[name]();
  const g = new THREE.Group(), parts = SCENERY[name](); g.add(...parts);
  if (part !== undefined) parts.forEach((p, i) => { if (i !== part) unseen(p); });
  return g;
};
window.art = {
  icons: Object.keys(ICONS), boldIcons: PIECES.filter(n => !n.includes('_')).concat([0, 1, 2, 3].map(i => `path${i}`)), size: SIZE, up: UP,
  /** Every picture in a sheet. The bold sheet only holds what looks different. */
  list(bold) {
    const out = [], add = (of, shadow = true) => { out.push({ name: of, of }); if (shadow) out.push({ name: `${of}_shadow`, of, shadow }); };
    setBold(bold);
    for (const of of Object.keys(SCENERY)) { seedFor(of); SCENERY[of]().forEach((_, part) => out.push({ name: `${of}~${part}`, of, part })); out.push({ name: `${of}_shadow`, of, shadow: true }); }
    if (bold) PIECES.forEach(n => add(n)); else { grounds.forEach(n => add(n, false)); Object.keys(SPRITES).forEach(n => add(n, !NO_SHADOW.includes(n))); }
    return out;
  },
  draw({ of: name, part, shadow }, bold) {
    setBold(bold); seedFor(name);
    const o = make(name, part), piece = bold && PIECES.includes(name);
    if (shadow) { shadowOnly(o); const g = new THREE.Group(); g.add(o, floor()); return shot(stage(g, { w: SIZE, h: SIZE, cy: UP, reach: 2.6 })); }
    const png = shot(stage(o, { w: SIZE, h: SIZE, cy: UP, reach: 2.6, tint: NO_SHADOW.includes(name) ? [0.93, 0.87, 0.89] : name === 'crab' || piece ? SOFT : SHADOW }));
    return piece ? edged(7, C.edge) : png;
  },
  icon(name, bold = false) {
    setBold(bold); setSeed(5);
    const o = new THREE.Group(); o.add(ICONS[name]());
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), r = b.getBoundingSphere(new THREE.Sphere()).radius;
    return shot(stage(o, { w: 260, h: 260, target: c.toArray(), reach: r * 1.6, map: 1024, scale: 125 / r, tint: SOFT, light: FRONT }));
  },
  island: () => shot(stage(buildIsland(), { w: view.island.w, h: view.island.h, reach: 8, map: 8192 })),
  /** Tileable sea: broken strands where cells meet, like light on shallow water. */
  water() {
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), cells = 7;
    let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pts = Array.from({ length: cells * cells }, (_, i) => [(i % cells) + 0.1 + r() * 0.8, Math.floor(i / cells) + 0.1 + r() * 0.8]);
    const wave = (u, v) => Math.sin(2 * Math.PI * (2 * u + v) + 1) + Math.sin(2 * Math.PI * (u - 3 * v)) + Math.sin(2 * Math.PI * (3 * u + 2 * v) + 2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const U = i / N, V = j / N, px = (U + 0.012 * Math.sin(2 * Math.PI * 3 * V)) * cells, py = (V + 0.012 * Math.sin(2 * Math.PI * 4 * U)) * cells;
      let a = 9, b = 9;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const gi = Math.floor(px) + di, gj = Math.floor(py) + dj, q = pts[((gj % cells) + cells) % cells * cells + (((gi % cells) + cells) % cells)];
        const X = gi - (((gi % cells) + cells) % cells) + q[0] - px, Y = (gj - (((gj % cells) + cells) % cells) + q[1] - py), d = Math.hypot(X, Y);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      const on = b - a < 0.085 * (wave(U, V) - 0.35), k = (j * N + i) * 4;
      im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = on ? 255 : 0;
    }
    x.putImageData(im, 0, 0); return c.toDataURL();
  },
};
