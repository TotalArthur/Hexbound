import Phaser from 'phaser';
import { prefs, sharpness } from '@/client/prefs';
import { BoardScene } from './BoardScene';

/** Draws at the screen's real pixel density, which keeps the pre-rendered art crisp. */
export async function startBoard(parent: HTMLElement, ready: () => void) {
  await Promise.race([document.fonts.load("40px 'Lilita One'"), new Promise(r => setTimeout(r, 2500))]); // the numbers are drawn once, so the font has to be there
  const size = () => ({ width: Math.max(1, Math.round(parent.clientWidth * sharpness())), height: Math.max(1, Math.round(parent.clientHeight * sharpness())) });
  const phaser = new Phaser.Game({
    type: Phaser.WEBGL, parent, scene: BoardScene, banner: false, audio: { noAudio: true }, backgroundColor: '#00c49a',
    scale: { mode: Phaser.Scale.NONE, ...size(), zoom: 1 / sharpness() }, render: { antialias: true, roundPixels: false }, input: { activePointers: 2 },
  });
  phaser.events.once('ready', ready);
  const refit = () => { const s = size(); phaser.scale.setZoom(1 / sharpness()); phaser.scale.resize(s.width, s.height); };
  const fit = new ResizeObserver(refit); fit.observe(parent);
  // Panels come and go between the front page and a game, which changes the gap the island sits in.
  const root = parent.closest('.app'), watch = new MutationObserver(refit); if (root) watch.observe(root, { attributes: true, attributeFilter: ['class'] });
  let sharp = sharpness();
  const off = prefs.subscribe(() => { if (sharp !== sharpness()) { sharp = sharpness(); refit(); } });
  return () => { fit.disconnect(); watch.disconnect(); off(); phaser.destroy(true); };
}
