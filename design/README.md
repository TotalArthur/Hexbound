Hexbound shares its look with Farmstead Valley, also by AWD Labs: chunky, low-poly and hand-cut, like painted wooden toys on a table. Bright, simple and a bit funky.

## Voice

- Short, plain British English. Say what to do, then why if it helps.
- Sentence case. No em dashes, no emoji, and no exclamation marks in instructions.

## Interface

- `cream` panels in a `wood` frame, `ink` text. `green` is the one main action, `pink` closes or refuses, `plain` cancels.
- Lilita One for titles, numbers and buttons. Baloo 2 for anything longer. Nothing under 13px, and nothing tappable under 44px on its short side.
- Shadows are hard and flat. Motion is quick and springy, and stops with Less movement.
- Player colours always come with a name or a position, never alone. They differ in lightness as well as hue.
- Placing takes two taps: the first shows the piece, the second builds it.

## Drawing the world

- The camera looks from +z with the ground flattened to 0.74 (`src/game/camera.json`). 1 unit is the side of a tile, 170px. Changing it means running `npm run art` again.
- Big facets, three hard steps of light from the right, faint brush blotches. No gradients or gloss, and no outlines except on player pieces.
- **Player pieces come first.** Homes and paths use the brightest colours on the board and have a dark edge (`art-edge`). Homes are drawn in front of scenery and paths on top of shadows.
- Scenery stays lower than a cottage's roof. `LOW` in `tools/art/models.js` sets its size for each kind of tile.
- Shadows are `shadow`, multiplied over the ground. Never grey or black.
- Tiles are set into the sand so a channel is left between them. Paths run along the channels and homes stand where they meet.
- Keep the middle of every tile clear for its number, and check that a home on the corner below doesn't cover it. Tall things go at the back.
- Each tile has a ground colour of its own (`land-`), used again on its card.
- The crab is the only character. It wears a hat, looks cross, and never hides a number.

## Icons

- The same models, turned to face the light. No line icons.
