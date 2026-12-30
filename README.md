# Hexbound

A bright island game of dice, trading and building, for two to four players or against bots. Made by AWD Labs for the browser first, with phones in mind from the start.

![A game in progress](docs/game.png)

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no Firebase keys set you can play bots, and the game is saved in your browser.

| Command | What it does |
|---|---|
| `npm test` | Rules, bots, timers and rooms |
| `npm run coverage` | The same, with a coverage report. The rules engine must stay above 90% of branches |
| `npm run sim -- 1000` | Plays 1,000 bot matches and checks the table after every move |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Static site in `out/` |
| `npm run art` | Re-renders every sprite and icon (needs Playwright with Chromium) |
| `npm run emulators` | Local Firebase, for trying rooms (needs a recent JDK) |
| `npm run test:cloud` | Plays a room game through the real functions and database rules, on the emulators |

## How it fits together

| Folder | Job |
|---|---|
| `src/core` | The rules. Pure functions with no clock, network or randomness of their own, shared by browser and server |
| `src/client` | Practice games on this device, rooms through Firebase, settings and sound |
| `src/game` | The Phaser 4 board |
| `src/ui` | React panels |
| `functions` | Four Cloud Functions: `create`, `room`, `move` and `nudge`. The only things that can change a room game |
| `tools/art` | The art. Every model is code, rendered to sprites with a toon shader |
| `design` | Style guide and colours |

The engine is a reducer. Given a state $S_k$ and a move $a_k$ it returns a new state or a reason why not:

$$S_{k+1} = f(S_k, a_k)$$

A match keeps its seed and its list of moves, so any game can be replayed exactly.

Each player is sent their own view with other hands, card types, the deck and the dice still to come taken out (`src/core/view.ts`). Bots get the same view, so they can't cheat.

A corner is worth the sum of the chances of the tiles $H$ around it, which is what bots look for and what the dots on the numbers show:

$$E = \sum_{h \in H} P(n_h), \qquad P(n) = \frac{6 - |n - 7|}{36}$$

There is no server ticking away in the background. When a bot's move or a slow turn is due, a player's browser asks `nudge` to do it. The server checks its own clock and ignores anyone who asks early or second.

## Turn on rooms

1. Create a Firebase project on the Blaze plan. Turn on Anonymous sign-in and Firestore.
2. Copy `.env.example` to `.env.local` and fill in the web app keys.
3. Install the functions' packages, build and deploy.

```bash
npm install --prefix functions
```

```bash
npm run build
```

```bash
npx firebase-tools deploy --project YOUR_PROJECT
```

Before sharing it widely: add a Firestore TTL policy on `expires` for the `rooms`, `matches` and `views` collections, turn on App Check, set a budget alert, and add terms and a privacy policy.

## Where it's up to

Every MVP feature in the build brief is in: rules engine, private rooms with an invite link, bots that also cover for people who drop out, turn timers, reconnecting, trading with counter offers, log, end screen and touch layout.

Not built yet: accounts, matchmaking, replay viewer, chat, tutorial, the Capacitor apps and store payments. The words, art, theme and cards are ours, but the core rules follow the genre closely. The brief asks for at least one mechanic of our own, and a legal check, before launch.
