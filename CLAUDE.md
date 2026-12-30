# Hexbound: project rules

An island trading and building game by AWD Labs. Phaser 4, Next.js static export, Firebase. `README.md` explains how the code fits together. The owner is new to coding, so explain steps in plain words and give exact commands.

## Every change

1. Rules go in `src/core` with a test. Nothing in there may use the clock, the network or `Math.random`.
2. Run `npm run typecheck`, `npm test`, `npm run build` and `npm run functions:build`. After changing rules or bots, also run `npm run sim -- 1000`. After changing `functions`, `cloud.ts` or `firestore.rules`, also run `npm run test:cloud`.
3. Look at it in a real browser at desktop size and 360px wide.

## Never break these

- **Server decides:** the browser says what the player wants to do, never what happened. `firestore.rules` stays closed to browser writes.
- **Hidden information:** only `viewFor` may turn a game into something a player sees. Anything new and secret must be removed there and checked in the tests.
- **Saves:** practice games are saved in the browser. If `State` changes shape, raise its `v` so old saves are dropped cleanly.
- **Originality:** all names, words, art and sound are our own. Keep other games' names out of the game, the store pages and the keywords.
- **Fair play:** no loot boxes or pay to win.
- **Credit:** the author and publisher is AWD Labs.

## Art and design

- Read `design/README.md` before drawing or styling anything. Colours live in `design/tokens.json`.
- Models are code in `tools/art/models.js`. After changing one, run `npm run art -- <name>` (use `npm run art` on a fresh copy). It draws both the usual look and Bold pieces. Never edit the pictures by hand.
