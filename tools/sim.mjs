// npm run sim -- 1000     plays that many bot matches and checks the table after every move.
import { build } from 'esbuild';
import { writeFile, mkdir } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const root = new URL('../', import.meta.url).pathname, file = `${root}node_modules/.cache/sim.mjs`;
if (isMainThread) {
  const games = Number(process.argv[2] ?? 1000), n = Math.min(availableParallelism(), 8), t0 = Date.now();
  await mkdir(`${root}node_modules/.cache`, { recursive: true });
  const { outputFiles } = await build({ entryPoints: [`${root}tests/play.ts`], bundle: true, write: false, format: 'esm', platform: 'node', alias: { '@': `${root}src` } });
  await writeFile(file, outputFiles[0].text);
  const parts = await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, bad) => { const w = new Worker(new URL(import.meta.url), { workerData: { k, n, games } }); w.on('message', ok); w.on('error', bad); })));
  const all = parts.flat(), turns = all.map(g => g.turns).sort((a, b) => a - b), wins = [0, 0, 0, 0];
  all.forEach(g => wins[g.winner]++);
  console.log(`${all.length} matches finished with no illegal states in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log(`turns: median ${turns[turns.length >> 1]}, longest ${turns.at(-1)}; wins by seat: ${wins.join(', ')}`);
} else {
  const { playOut } = await import(file), { k, n, games } = workerData, out = [];
  for (let i = k; i < games; i += n) { const { state } = playOut(i + 1); out.push({ turns: state.turn, winner: state.phase.winner }); }
  parentPort.postMessage(out);
}
