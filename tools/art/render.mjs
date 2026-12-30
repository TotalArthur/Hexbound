// npm run art              render everything
// npm run art -- crab die3 only refresh those sprites or icons (the sheet is always rebuilt from cache)
import { build } from 'esbuild';
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const root = new URL('../../', import.meta.url).pathname, cache = `${root}tools/art/.cache/`, out = `${root}public/assets/`;
const only = process.argv.slice(2), want = n => !only.length || only.includes(n);
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }

await Promise.all([mkdir(cache, { recursive: true }), mkdir(`${out}icons`, { recursive: true })]);
const { outputFiles } = await build({ entryPoints: [`${root}tools/art/page.js`], bundle: true, write: false, format: 'iife', loader: { '.json': 'json' } });
const buf = url => Buffer.from(url.split(',')[1], 'base64');
const browser = await pw.chromium.launch();
const open = async () => {
  const page = await browser.newPage();
  page.on('pageerror', e => { console.error('page error', e); process.exitCode = 1; });
  await page.setContent('<canvas></canvas>');
  await page.addScriptTag({ content: outputFiles[0].text });
  return page;
};
const main = await open(), { sprites, flat, icons, size, up } = await main.evaluate(() => ({ sprites: art.sprites, flat: art.flat, icons: art.icons, size: art.size, up: art.up }));

const jobs = [];
if (want('island')) jobs.push(async page => { const raw = sharp(buf(await page.evaluate(() => art.island()))), { width, height } = await raw.metadata(); await raw.resize(width / 2, height / 2, { kernel: 'lanczos3' }).webp({ quality: 90, alphaQuality: 92, effort: 5 }).toFile(`${out}island.webp`); });
for (const n of sprites) if (want(n)) jobs.push(async page => {
  for (const kind of flat.includes(n) ? ['sprite'] : ['sprite', 'shadow']) await writeFile(`${cache}${kind}_${n}.png`, await sharp(buf(await page.evaluate(([k, n]) => art[k](n), [kind, n]))).resize(size, size, { kernel: 'lanczos3' }).png().toBuffer());
});
for (const n of icons) if (want(n)) jobs.push(async page => {
  const png = await sharp(buf(await page.evaluate(n => art.icon(n), n))).trim().toBuffer();
  await sharp(png).resize(152, 152, { fit: 'contain', background: '#0000' }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: '#0000' }).webp({ quality: 92 }).toFile(`${out}icons/${n}.webp`);
});
if (want('water')) jobs.push(async page => { await sharp(buf(await page.evaluate(() => art.water()))).webp({ lossless: true }).toFile(`${out}water.webp`); });
if (want('app')) jobs.push(async page => {
  const png = await sharp(buf(await page.evaluate(() => art.icon('crab')))).trim().toBuffer();
  for (const n of [192, 512]) await sharp({ create: { width: n, height: n, channels: 4, background: '#00c49a' } }).composite([{ input: await sharp(png).resize(Math.round(n * 0.76), Math.round(n * 0.76), { fit: 'contain', background: '#0000' }).toBuffer() }]).png().toFile(`${root}public/icon-${n}.png`);
});
await Promise.all([main, await open(), await open()].map(async page => { while (jobs.length) await jobs.shift()(page); }));
await browser.close();

/** Smallest box holding every visible pixel. */
function bounds({ data, info }) {
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 6) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < x0 ? null : { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}
// ---------- pack sprites and shadows into one sheet ----------
const cells = [];
for (const n of sprites) for (const kind of ['sprite', 'shadow']) {
  if (kind === 'shadow' && flat.includes(n)) continue;
  const raw = await sharp(await readFile(`${cache}${kind}_${n}.png`)).raw().toBuffer({ resolveWithObject: true }), b = bounds(raw);
  if (!b) continue;
  if (b.left === 0 || b.top === 0 || b.left + b.width === size || b.top + b.height === size) throw new Error(`${kind} ${n} touches the edge of its picture`);
  if (kind === 'shadow') for (let i = 0; i < raw.data.length; i += 4) raw.data[i] = raw.data[i + 1] = raw.data[i + 2] = 255; // tinted in game
  cells.push({ name: kind === 'shadow' ? `${n}_shadow` : n, w: b.width, h: b.height, input: await sharp(raw.data, { raw: raw.info }).extract(b).png().toBuffer(), anchor: { x: +((size / 2 - b.left) / b.width).toFixed(4), y: +((size / 2 + up - b.top) / b.height).toFixed(4) } });
}
const PAD = 2, WIDTH = 2048, frames = {};
cells.sort((a, b) => b.h - a.h);
let x = PAD, y = PAD, row = 0;
for (const c of cells) {
  if (x + c.w + PAD > WIDTH) { x = PAD; y += row + PAD; row = 0; }
  Object.assign(c, { left: x, top: y }); x += c.w + PAD; row = Math.max(row, c.h);
  frames[c.name] = { frame: { x: c.left, y: c.top, w: c.w, h: c.h }, anchor: c.anchor };
}
const height = y + row + PAD;
if (height > 4096) throw new Error(`the sheet is ${height} tall, too big for phones`);
await sharp({ create: { width: WIDTH, height, channels: 4, background: '#0000' } }).composite(cells.map(({ input, left, top }) => ({ input, left, top }))).webp({ quality: 92, alphaQuality: 95 }).toFile(`${out}sprites.webp`);
await writeFile(`${out}sprites.json`, JSON.stringify({ frames, meta: { app: 'AWD Labs art pipeline', image: 'sprites.webp', size: { w: WIDTH, h: height }, scale: '1' } }));
console.log(`sprites ${WIDTH}x${height}, ${cells.length} frames, ${icons.length} icons`);
