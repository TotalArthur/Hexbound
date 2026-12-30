// Small synthesised effects, so there are no audio files to license or load.
import { prefs } from './prefs';
let ctx: AudioContext | null = null;

function note(freq: number, at: number, len: number, type: OscillatorType = 'triangle', gain = 0.12, slide = 1) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
}
const SOUNDS = {
  tap: () => note(520, 0, 0.05, 'triangle', 0.08, 0.9),
  build: () => [0, 1, 2].forEach(i => note(170, i * 0.11, 0.07, 'square', 0.05, 0.6)),
  dice: () => [0, 1, 2, 3, 4].forEach(i => note(240 + Math.random() * 180, i * 0.07 + Math.random() * 0.03, 0.05, 'square', 0.04, 0.7)),
  got: () => [0, 1].forEach(i => note([660, 880][i], i * 0.07, 0.13, 'triangle', 0.1)),
  crab: () => [0, 1, 2, 3].forEach(i => note(150 - i * 14, i * 0.09, 0.08, 'sawtooth', 0.05, 0.8)),
  turn: () => [0, 1].forEach(i => note([587, 784][i], i * 0.1, 0.18, 'triangle', 0.12)),
  trade: () => [0, 1, 2].forEach(i => note([784, 988, 1175][i], i * 0.06, 0.14, 'triangle', 0.09)),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * 0.1, 0.35, 'triangle', 0.12)),
};
export function play(name: keyof typeof SOUNDS) {
  if (!prefs.get().sound) return;
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); SOUNDS[name](); } catch { /* no audio here */ }
}
