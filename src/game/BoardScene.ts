import Phaser from 'phaser';
import camera from './camera.json';
import { CORNERS, DOCKS, EDGES, HEXES, pips, RESOURCES } from '@/core/board';
import type { Event } from '@/core/engine';
import type { GameView } from '@/core/match';
import { app, choice, tapSpot, type Choice } from '@/client/store';
import { BASE, file, icon } from '@/client/files';
import { prefs } from '@/client/prefs';
import { play } from '@/client/sound';

type Img = Phaser.GameObjects.Image;
type Point = { x: number; y: number };
const { scale: S, squash } = camera, LIFT = Math.sqrt(1 - squash * squash) * S;
/** A spot on the island to a spot in the picture. */
const iso = (x: number, z: number, up = 0): Point => ({ x: x * S, y: z * S * squash - up * LIFT });
const D = { sea: -100, island: -50, ground: -40, pathShadow: -35, shadow: -20, path: -15, token: -10, standing: 1000, sign: 3000, mark: 4000, fx: 5000, cloud: 6000 };
const C = { shadow: 0xa999c7, sea: 0x00c49a, cream: 0xfff4dc, green: 0x7fbf4d, greenD: 0x528c3a, gold: 0xf8d24a, ink: 0x54384c, pink: 0xd9486f };
/** Where the number sits on its tile, and the crab just behind it. With Bold pieces, homes and the crab also go in front of all scenery. */
const LOOK = { usual: { token: 0.2, crab: -0.27, home: 1000, crabUp: (y: number) => 1040 + y }, bold: { token: 0.05, crab: -0.42, home: 2000, crabUp: () => 1450 } };
/** How solid scenery stays when it covers a piece. */
const FADED = 0.4;
/** Half the width and height of the part that must fit on screen. */
const FIT = { w: 5.15 * S, h: 4.95 * S * squash };
const calm = () => prefs.get().calm;

export class BoardScene extends Phaser.Scene {
  private anchors: Record<string, Record<string, Point>> = {};
  private bold = false;
  private clear = true;
  /** Every bit of scenery standing on a tile. */
  private scenery: { img: Img; hex: number }[] = [];
  private fadedFor = '';
  /** Which pixels of a sheet are solid, at a quarter of its size. */
  private solid: Record<string, { w: number; data: Uint8ClampedArray }> = {};
  private land = '';
  private tiles: Phaser.GameObjects.GameObject[] = [];
  private tokens: (Phaser.GameObjects.Container | null)[] = [];
  private pieces = new Map<string, { img: Img; shadow: Img; frame: string }>();
  private crab: { img: Img; shadow: Img; hex: number } | null = null;
  private marks: { at: number; box: Phaser.GameObjects.Container }[] = [];
  private marksFor = '';
  private ghost: Img | null = null;
  private waves: Phaser.GameObjects.TileSprite[] = [];
  private seen = 0;
  private started = 0;
  private fit = { zoom: 1, x: 0, y: 0 };
  /** How far the player has zoomed in and moved, on top of the fit. */
  private view = { k: 1, x: 0, y: 0 };
  private drag: { x: number; y: number; moved: boolean } | null = null;
  private pinch: { span: number; x: number; y: number } | null = null;
  private off: (() => void)[] = [];

  constructor() { super('board'); }

  preload() {
    this.load.setPath(`${BASE}assets/`);
    this.load.image('island', file('island.webp')); this.load.image('water', file('water.webp'));
    this.loadSheet('sprites'); this.bold = prefs.get().bold; this.clear = prefs.get().clear;
    if (this.bold) this.loadSheet('bold');
    this.load.setPath('');
    for (const r of [...RESOURCES, 'trade']) this.load.image(`i_${r}`, icon(r));
  }
  private loadSheet(name: string) { this.load.atlas(name, file(`${name}.webp`), file(`${name}.json`)); this.load.json(`${name}Info`, file(`${name}.json`)); }
  private readSheet(name: string) {
    this.anchors[name] = Object.fromEntries(Object.entries((this.cache.json.get(`${name}Info`) as { frames: Record<string, { anchor: Point }> }).frames).map(([k, f]) => [k, f.anchor]));
    const src = this.textures.get(name).getSourceImage() as HTMLImageElement, c = document.createElement('canvas'), w = (c.width = Math.ceil(src.width / 4)); c.height = Math.ceil(src.height / 4);
    const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(src, 0, 0, w, c.height);
    this.solid[name] = { w, data: x.getImageData(0, 0, w, c.height).data };
  }
  /** Someone changed how the board looks in Settings. */
  private restyle() {
    const { bold, clear } = prefs.get();
    if (clear !== this.clear) { this.clear = clear; this.fade(); }
    if (bold === this.bold) return;
    if (bold && !this.textures.exists('bold')) {
      if (this.load.isLoading()) return;
      this.load.setPath(`${BASE}assets/`); this.loadSheet('bold'); this.load.setPath('');
      this.load.once('complete', () => { if (this.textures.exists('bold')) { this.readSheet('bold'); this.restyle(); } });
      this.load.start();
      return;
    }
    this.bold = bold; const v = this.view; this.wipe(); this.sync(); this.view = v; this.look();
  }
  private get style() { return this.bold ? LOOK.bold : LOOK.usual; }
  create() {
    this.readSheet('sprites'); if (this.bold) this.readSheet('bold');
    this.cameras.main.setBackgroundColor(C.sea);
    for (const [scale, color, alpha] of [[2.7, 0x00bb95, 0.75], [1.25, 0x4fdcb6, 0.6]] as const) this.waves.push(this.add.tileSprite(0, 0, 9000, 7000, 'water').setTileScale(scale, scale * 0.66).setTint(color).setAlpha(alpha).setDepth(D.sea));
    this.add.image(0, 0, 'island').setDepth(D.island);
    for (const [n, x, z] of [['boat1', -5.0, 2.9], ['boat2', 5.5, 0.9], ['boat3', -6.3, -3.4], ['boat2', -8.4, 1.2], ['boat3', 8.6, -2.6], ['boat1', 7.4, 3.8], ['boat2', 2.6, 7.4], ['boat3', -3.2, -7.4]] as const) {
      const p = iso(x, z, -0.3), img = this.sprite(n, p).setDepth(D.ground);
      this.idle({ targets: img, y: img.y + 7, angle: 1.6, duration: 1900 + (x * 97) % 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    for (const [n, x, z, w] of [['cloud1', -11.5, -5.4, 1], ['cloud2', 11.6, -5.6, 1.1], ['cloud1', 12, 6.4, 1.2], ['cloud2', -12.4, 5.8, 1.2], ['cloud1', -3, -10.4, 1.1], ['cloud2', 4, 11.8, 1.2]] as const) {
      const p = iso(x, z), img = this.sprite(n, p).setDepth(D.cloud).setScale(w * 1.25);
      this.idle({ targets: img, x: img.x + 70, duration: 14000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    this.input.addPointer(1);
    this.input.on('pointerdown', this.down, this); this.input.on('pointermove', this.move, this); this.input.on('pointerup', this.up, this);
    this.input.on('pointerupoutside', () => { this.drag = null; this.pinch = null; });
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _x: number, dy: number) => this.zoomAt(p, Math.exp(-dy * 0.0012)));
    this.scale.on('resize', () => this.refit());
    this.refit();
    this.off.push(app.subscribe(() => this.sync()), prefs.subscribe(() => this.restyle()));
    this.events.once('shutdown', () => this.off.forEach(f => f()));
    this.sync();
    this.game.events.emit('ready');
  }
  update(_t: number, dt: number) {
    if (calm()) return;
    this.waves.forEach((w, i) => { w.tilePositionX += dt * 0.004 * (i ? 1.4 : -1); w.tilePositionY += dt * 0.003; });
  }

  // ---------- camera ----------
  private refit() {
    const { width: W, height: H } = this.scale, root = document.querySelector<HTMLElement>('.app'), z = 1 / this.scale.zoom;
    // Panels say how much room they take, so the island always sits in the gap between them.
    const css = root ? getComputedStyle(root) : null, pad = (n: string) => (parseFloat(css?.getPropertyValue(n) ?? '') || 0) * z;
    const l = pad('--pad-l'), r = pad('--pad-r'), t = pad('--pad-t'), b = pad('--pad-b');
    const zoom = Math.min((W - l - r) / (FIT.w * 2), (H - t - b) / (FIT.h * 2));
    this.fit = { zoom, x: (W / 2 - (l + (W - r)) / 2) / zoom, y: (H / 2 - (t + (H - b)) / 2) / zoom };
    this.look();
  }
  private look() {
    const v = this.view, cam = this.cameras.main, reach = 1 - 1 / v.k;
    v.x = Phaser.Math.Clamp(v.x, -FIT.w * reach, FIT.w * reach); v.y = Phaser.Math.Clamp(v.y, -FIT.h * reach, FIT.h * reach);
    cam.setZoom(this.fit.zoom * v.k); cam.centerOn(v.x + this.fit.x / v.k, v.y + this.fit.y / v.k);
  }
  private zoomAt(p: Point, by: number) {
    const v = this.view, k = Phaser.Math.Clamp(v.k * by, 1, 3.2), z0 = this.fit.zoom * v.k, z1 = this.fit.zoom * k, dx = p.x - this.scale.width / 2, dy = p.y - this.scale.height / 2;
    v.x += dx / z0 - dx / z1 + this.fit.x / v.k - this.fit.x / k; v.y += dy / z0 - dy / z1 + this.fit.y / v.k - this.fit.y / k; v.k = k; this.look();
  }
  private down(p: Phaser.Input.Pointer) { this.drag = { x: p.x, y: p.y, moved: false }; }
  private move(p: Phaser.Input.Pointer) {
    const { pointer1: a, pointer2: b } = this.input;
    if (a.isDown && b.isDown) {
      const now = { span: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (this.pinch) { this.zoomAt(now, now.span / Math.max(1, this.pinch.span)); this.pan(now.x - this.pinch.x, now.y - this.pinch.y); }
      this.pinch = now; if (this.drag) this.drag.moved = true;
      return;
    }
    this.pinch = null;
    if (!p.isDown || !this.drag) { this.game.canvas.style.cursor = this.spotAt(p) === null ? '' : 'pointer'; return; }
    if (!this.drag.moved && Math.hypot(p.x - this.drag.x, p.y - this.drag.y) < 9 / this.scale.zoom) return;
    this.pan(p.x - p.prevPosition.x, p.y - p.prevPosition.y); this.drag.moved = true;
  }
  private pan(dx: number, dy: number) { const z = this.cameras.main.zoom; this.view.x -= dx / z; this.view.y -= dy / z; this.look(); }
  private up(p: Phaser.Input.Pointer) {
    const tapped = this.drag && !this.drag.moved;
    this.drag = null; this.pinch = null;
    if (tapped) { const at = this.spotAt(p); tapSpot(at ?? -1); }
  }
  /** Nearest lit spot to a finger, if one is close enough. */
  private spotAt(p: Point): number | null {
    if (!this.marks.length) return null;
    const w = this.cameras.main.getWorldPoint(p.x, p.y), reach = Math.max(62, Math.min(24 / this.scale.zoom / this.cameras.main.zoom, 95));
    let best: number | null = null, near = reach;
    for (const m of this.marks) { const d = Math.hypot(m.box.x - w.x, (m.box.y - w.y) * 1.15); if (d < near) { near = d; best = m.at; } }
    return best;
  }

  // ---------- drawing ----------
  private sprite(frame: string, p: Point): Img { const sheet = this.bold && this.anchors.bold[frame] ? 'bold' : 'sprites', a = this.anchors[sheet][frame]; return this.add.image(p.x, p.y, sheet, frame).setOrigin(a.x, a.y); }
  private shadow(frame: string, p: Point, depth = D.shadow): Img { return this.sprite(`${frame}_shadow`, p).setTint(C.shadow).setBlendMode(Phaser.BlendModes.MULTIPLY).setDepth(depth); }
  private idle(o: Phaser.Types.Tweens.TweenBuilderConfig) { if (!calm()) this.tweens.add(o); }
  private text(x: number, y: number, s: string, size: number, color: string) { return this.add.text(x, y, s, { fontFamily: "'Lilita One', sans-serif", fontSize: size, color }).setOrigin(0.5).setResolution(2); }

  private sync() {
    const { view: v, ghost } = app.get();
    if (!v) { if (this.started) this.wipe(); if (!this.land) this.demo(); return; }
    if (v.started !== this.started || this.land === 'demo') { this.wipe(); this.started = v.started; this.seen = v.events.at(-1)?.n ?? 0; this.view = { k: 1, x: 0, y: 0 }; this.refit(); }
    const key = JSON.stringify(v.board);
    if (key !== this.land) this.lay(v.board, key);
    const fresh = v.events.filter(e => e.n > this.seen), pop = fresh.length > 0;
    this.seen = v.events.at(-1)?.n ?? this.seen;
    this.standPieces(v, pop); this.fade(); this.moveCrab(v.crab, pop); this.mark(choice(), v, ghost);
    fresh.forEach(e => this.react(e, v));
  }
  private wipe() {
    this.tiles.forEach(t => t.destroy()); this.tiles = []; this.scenery = []; this.fadedFor = ''; this.tokens = []; this.land = ''; this.started = 0; this.seen = 0;
    this.pieces.forEach(p => { p.img.destroy(); p.shadow.destroy(); }); this.pieces.clear();
    this.crab?.img.destroy(); this.crab?.shadow.destroy(); this.crab = null; this.clearMarks();
  }
  /** The island behind the front page: always the same, and already lived in. */
  private demo() {
    const land = ['timber', 'wool', 'wheat', 'clay', 'stone', 'wool', 'timber', 'wheat', 'timber', 'cove', 'wheat', 'stone', 'wool', 'clay', 'wheat', 'wool', 'timber', 'clay', 'stone'] as const;
    this.lay({ land: [...land], numbers: [11, 4, 9, 6, 3, 10, 12, 5, 8, 0, 11, 4, 10, 9, 5, 2, 8, 3, 6], docks: [null, 'wool', null, 'clay', 'timber', null, 'wheat', 'stone', null] }, 'demo');
    ([[14, 0, 1], [20, 1, 0], [31, 2, 0], [36, 3, 1], [9, 2, 0], [43, 0, 0]] as const).forEach(([c, seat, big]) => this.stand(`h${c}`, `${big ? 'house' : 'cottage'}${seat}`, CORNERS[c].x, CORNERS[c].z, false));
    ([[14, 0], [20, 1], [31, 2], [36, 3], [43, 0]] as const).forEach(([c, seat]) => CORNERS[c].edges.slice(0, 2).forEach(e => this.stand(`p${e}`, `path${seat}_${EDGES[e].lean}`, EDGES[e].x, EDGES[e].z, false, true)));
    this.fade(); this.moveCrab(9, false);
  }
  private lay(board: GameView['board'], key: string) {
    this.tiles.forEach(t => t.destroy()); this.tiles = []; this.scenery = []; this.fadedFor = ''; this.tokens = []; this.land = key;
    const used: Record<string, number> = {};
    HEXES.forEach((h, i) => {
      const land = board.land[i], p = iso(h.x, h.z), n = (used[land] = (used[land] ?? 0) + 1), look = `${land}${land === 'cove' ? 1 : (n % 2) + 1}`;
      this.tiles.push(this.sprite(`ground_${land}`, p).setDepth(D.ground), this.shadow(look, p));
      const parts = this.anchors[this.bold ? 'bold' : 'sprites'];
      for (let k = 0; parts[`${look}~${k}`]; k++) { const img = this.sprite(`${look}~${k}`, p).setDepth(D.standing + p.y + k * 0.01); this.scenery.push({ img, hex: i }); this.tiles.push(img); }
      const num = board.numbers[i];
      if (!num) { this.tokens.push(null); return; }
      const hot = pips(num) === 5, disc = this.sprite('token', { x: 0, y: 0 }), color = hot ? '#c92f45' : '#54384c', dots = this.add.graphics().fillStyle(hot ? 0xc92f45 : C.ink);
      for (let k = 0; k < pips(num); k++) dots.fillCircle((k - (pips(num) - 1) / 2) * 10, 13, 3.6);
      const t = iso(h.x, h.z + this.style.token, 0.05), under = this.shadow('token', t), box = this.add.container(t.x, t.y, [disc, this.text(0, -13, `${num}`, hot ? 48 : 42, color), dots]).setDepth(D.token);
      this.tiles.push(under, box); this.tokens.push(box);
    });
    DOCKS.forEach((d, i) => {
      const r = board.docks[i], p = iso(d.x + d.out.x, d.z + d.out.z, 0.16), bg = this.add.graphics().fillStyle(C.ink, 0.22).fillRoundedRect(-52, -58, 104, 72, 22).fillStyle(C.cream).fillRoundedRect(-52, -64, 104, 72, 22).fillTriangle(-12, 6, 12, 6, 0, 22);
      const box = this.add.container(p.x, p.y - 12, r ? [bg, this.add.image(-22, -28, `i_${r}`).setDisplaySize(52, 52), this.text(25, -28, '2:1', 32, '#54384c')] : [bg, this.text(0, -28, '3:1', 42, '#54384c')]).setDepth(D.sign + p.y);
      this.tiles.push(box);
    });
  }
  private stand(key: string, frame: string, x: number, z: number, pop: boolean, flat = false) {
    const old = this.pieces.get(key);
    if (old?.frame === frame) return;
    old?.img.destroy(); old?.shadow.destroy();
    const p = iso(x, z), img = this.sprite(frame, p).setDepth(flat ? D.path : this.style.home + p.y), shadow = this.shadow(frame, p, flat ? D.pathShadow : D.shadow);
    this.pieces.set(key, { img, shadow, frame });
    if (!pop || calm()) return;
    shadow.setAlpha(0); this.tweens.add({ targets: shadow, alpha: 1, duration: 300 });
    img.y -= flat ? 50 : 150; img.setAlpha(0); this.tweens.add({ targets: img, alpha: 1, duration: 100 });
    this.tweens.add({ targets: img, y: p.y, duration: flat ? 300 : 460, ease: 'Bounce.out' });
    this.tweens.add({ targets: img, scaleY: { from: 1.12, to: 1 }, duration: 460, ease: 'Back.out' });
    this.time.delayedCall(170, () => this.dust(p));
  }
  private standPieces(v: GameView, pop: boolean) {
    for (const [c, h] of Object.entries(v.homes)) this.stand(`h${c}`, `${h.house ? 'house' : 'cottage'}${h.seat}`, CORNERS[+c].x, CORNERS[+c].z, pop);
    for (const [e, seat] of Object.entries(v.paths)) this.stand(`p${e}`, `path${seat}_${EDGES[+e].lean}`, EDGES[+e].x, EDGES[+e].z, pop, true);
  }
  /** Is this spot in the picture covered by a solid bit of the sprite? */
  private covers(img: Img, x: number, y: number) {
    const f = img.frame, u = x - (img.x - img.originX * f.width), v = y - (img.y - img.originY * f.height), s = this.solid[img.texture.key];
    return u >= 0 && v >= 0 && u < f.width && v < f.height && s.data[(Math.floor((f.cutY + v) / 4) * s.w + Math.floor((f.cutX + u) / 4)) * 4 + 3] > 120;
  }
  /** Scenery in front of a home or a path turns see-through, so nobody has to hunt for their pieces. */
  private fade() {
    const key = `${this.clear}|${[...this.pieces].map(([k, p]) => k + p.frame).join()}`;
    if (key === this.fadedFor) return;
    this.fadedFor = key;
    const hide = new Set<Img>();
    if (this.clear) for (const [k, { img }] of this.pieces) {
      const o = k[0] === 'p' ? EDGES[+k.slice(1)] : CORNERS[+k.slice(1)], at = iso(o.x, o.z), f = img.frame, x0 = at.x - img.originX * f.width, y0 = at.y - img.originY * f.height, dots: Point[] = [], y = img.y;
      img.y = at.y; // it may still be dropping in
      for (let j = 0.5; j < 12; j++) for (let i = 0.5; i < 12; i++) { const p = { x: x0 + (i / 12) * f.width, y: y0 + (j / 12) * f.height }; if (this.covers(img, p.x, p.y)) dots.push(p); }
      img.y = y;
      const near = this.scenery.filter(s => s.img.depth > img.depth && Math.hypot(HEXES[s.hex].x - o.x, HEXES[s.hex].z - o.z) < 1.9).map(s => ({ s, n: dots.filter(p => this.covers(s.img, p.x, p.y)).length })).filter(h => h.n);
      // a leaf over the corner of a roof is fine, so only clear the way when a real share of the piece is hidden
      if (near.reduce((t, h) => t + h.n, 0) > dots.length * 0.1) near.forEach(h => { if (h.n > dots.length * 0.03) hide.add(h.s.img); });
    }
    for (const { img } of this.scenery) {
      const alpha = hide.has(img) ? FADED : 1;
      this.tweens.killTweensOf(img);
      if (calm()) img.setAlpha(alpha); else if (img.alpha !== alpha) this.tweens.add({ targets: img, alpha, duration: 350 });
    }
  }
  private dust(p: Point) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, d = this.add.circle(p.x, p.y, 9, 0xffe9bd, 0.95).setDepth(D.fx);
      this.tweens.add({ targets: d, x: p.x + Math.cos(a) * 62, y: p.y + Math.sin(a) * 38, scale: 0.2, alpha: 0, duration: 420, ease: 'Quad.out', onComplete: () => d.destroy() });
    }
  }
  private moveCrab(hex: number, hop: boolean) {
    const h = HEXES[hex], p = iso(h.x, h.z + this.style.crab, 0.05);
    if (!this.crab) {
      this.crab = { img: this.sprite('crab', p).setDepth(this.style.crabUp(p.y)), shadow: this.shadow('crab', p), hex };
      this.idle({ targets: this.crab.img, scaleY: 1.04, scaleX: 0.98, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    } else if (this.crab.hex !== hex) {
      const { img, shadow } = this.crab, from = { x: img.x, y: img.y };
      this.crab.hex = hex; shadow.setPosition(p.x, p.y);
      if (!hop || calm()) img.setPosition(p.x, p.y).setDepth(this.style.crabUp(p.y));
      else {
        img.setDepth(D.fx); shadow.setAlpha(0);
        this.tweens.addCounter({ from: 0, to: 1, duration: 620, ease: 'Sine.inOut', onUpdate: t => { const k = t.getValue() ?? 1; img.setPosition(from.x + (p.x - from.x) * k, from.y + (p.y - from.y) * k - Math.sin(k * Math.PI) * 170); },
          onComplete: () => { img.setPosition(p.x, p.y).setDepth(this.style.crabUp(p.y)); shadow.setAlpha(1); this.dust(p); if (!calm()) this.cameras.main.shake(120, 0.003); } });
      }
    }
    this.tokens.forEach((t, i) => t?.setAlpha(i === hex ? 0.62 : 1));
  }

  // ---------- choosing a spot ----------
  private clearMarks() { this.marks.forEach(m => { this.tweens.killTweensOf(m.box); m.box.destroy(); }); this.marks = []; this.marksFor = ''; this.ghost?.destroy(); this.ghost = null; }
  private mark(c: Choice | null, v: GameView, ghost: number | null) {
    const key = c ? `${c.what}|${c.spots.join()}|${ghost}` : '';
    if (key === this.marksFor) return;
    this.clearMarks(); this.marksFor = key;
    if (!c) return;
    for (const at of c.spots) {
      const o = c.what === 'path' ? EDGES[at] : c.what === 'crab' ? { x: HEXES[at].x, z: HEXES[at].z + this.style.token } : CORNERS[at], p = iso(o.x, o.z, c.what === 'house' ? 0.25 : 0.05), g = this.add.graphics(), on = ghost === at;
      const w = c.what === 'crab' ? 62 : c.what === 'path' ? 25 : c.what === 'house' ? 74 : 30, h = w * (c.what === 'path' ? 1 : 0.78), color = c.what === 'crab' ? C.pink : C.green;
      if (c.what === 'crab' || c.what === 'house') g.lineStyle(13, C.cream).strokeEllipse(0, 0, w * 2, h * 2).lineStyle(6, color).strokeEllipse(0, 0, w * 2, h * 2);
      else g.fillStyle(C.ink, 0.25).fillEllipse(0, 5, w * 2, h * 2).fillStyle(C.cream).fillEllipse(0, 0, w * 2, h * 2).fillStyle(on ? C.gold : color).fillEllipse(0, 0, w * 1.35, h * 1.35);
      const box = this.add.container(p.x, p.y, [g]).setDepth(D.mark).setAlpha(ghost !== null && !on ? 0.55 : 1);
      if (on && c.what !== 'crab' && c.what !== 'house') box.setVisible(false);
      this.marks.push({ at, box });
      if (!calm()) this.tweens.add({ targets: box, scale: { from: on ? 1.1 : 0.88, to: on ? 1.3 : 1.1 }, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    if (ghost === null || !c.spots.includes(ghost)) return;
    const o = c.what === 'path' ? EDGES[ghost] : c.what === 'crab' ? { x: HEXES[ghost].x, z: HEXES[ghost].z + this.style.crab } : CORNERS[ghost], frame = c.what === 'crab' ? 'crab' : c.what === 'path' ? `path${v.you}_${EDGES[ghost].lean}` : `${c.what}${v.you}`, p = iso(o.x, o.z);
    this.ghost = this.sprite(frame, p).setDepth(D.mark + 1).setAlpha(0.86);
    this.idle({ targets: this.ghost, y: p.y - 12, duration: 430, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  // ---------- making things feel alive ----------
  private react(e: Event, v: GameView) {
    switch (e.is) {
      case 'built': play('build'); break;
      case 'crab': play('crab'); break;
      case 'traded': play('trade'); break;
      case 'won': play('win'); break;
      case 'turn': if (e.seat === v.you) play('turn'); break;
      case 'rolled': {
        play('dice');
        const total = e.dice[0] + e.dice[1], hit = v.board.numbers.flatMap((n, i) => (n === total && i !== v.crab ? [i] : []));
        this.time.delayedCall(calm() ? 0 : 650, () => {
          if (hit.length) play('got');
          for (const i of hit) {
            const t = this.tokens[i], h = HEXES[i], p = iso(h.x, h.z + this.style.token);
            if (t?.active && !calm()) this.tweens.add({ targets: t, scale: 1.35, duration: 190, yoyo: true, ease: 'Back.out' });
            const pic = this.add.image(p.x, p.y - 30, `i_${v.board.land[i]}`).setDisplaySize(104, 104).setDepth(D.fx);
            this.tweens.add({ targets: pic, y: p.y - 165, duration: 950, ease: 'Quad.out' }); this.tweens.add({ targets: pic, alpha: 0, delay: 640, duration: 330, onComplete: () => pic.destroy() });
          }
        });
      }
    }
  }
}
