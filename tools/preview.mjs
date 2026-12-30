// Bundles the game as plain files with relative paths, for hosts that can't serve a Next.js export.
// node tools/preview.mjs <output folder>
import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
const out = process.argv[2] ?? 'preview', root = new URL('../', import.meta.url).pathname;
await mkdir(out, { recursive: true });
const { version } = JSON.parse(await readFile(`${root}package.json`, 'utf8'));
await build({
  stdin: { contents: `import '@fontsource/lilita-one/latin.css';import '@fontsource-variable/baloo-2';import './src/app/globals.css';import { createRoot } from 'react-dom/client';import { createElement } from 'react';import Game from './src/ui/Game';createRoot(document.getElementById('root')).render(createElement(Game));`, resolveDir: root, loader: 'tsx' },
  bundle: true, minify: true, format: 'esm', outfile: `${out}/game.js`, jsx: 'automatic', external: ['./firebase'], alias: { '@': `${root}src` },
  loader: { '.woff2': 'dataurl', '.woff': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_VERSION': JSON.stringify(version), 'process.env.NEXT_PUBLIC_BASE': '"./"', 'process.env.NEXT_PUBLIC_FIREBASE_API_KEY': '""', 'process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID': '""', 'process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN': '""', 'process.env.NEXT_PUBLIC_FIREBASE_APP_ID': '""', 'process.env.NEXT_PUBLIC_FIREBASE_EMULATORS': '""' },
});
await cp(`${root}public/assets`, `${out}/assets`, { recursive: true });
await writeFile(`${out}/index.html`, `<!DOCTYPE html>
<html lang="en-GB"><head><meta charset="utf-8"><title>Hexbound</title>
<meta name="claude:search" content="A playable island board game of dice, trading and building against bots. Place cottages and paths on hex tiles, collect timber, clay, wool, wheat and stone, swap cards and move a pirate crab. Chunky low-poly art with teal sea and sand.">
<meta name="author" content="AWD Labs"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="./game.css"></head><body><div id="root"></div><script type="module" src="./game.js"></script></body></html>
`);
