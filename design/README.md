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
- Big facets, three hard steps of light from the right, faint brush blotches. No outlines, gradients or gloss.
- Players must always be able to find their pieces. Scenery is drawn in parts (`SCENERY` in `tools/art/models.js`), and any part that covers a home or a path turns see-through. Settings can switch that off.
- **Bold pieces** is a second look in Settings, off to begin with: `bold-` colours, a dark edge (`art-edge`), smaller scenery, and homes in front of everything. It lives in its own sheet, `bold.webp`, which only loads when someone wants it. Change a model and both looks are drawn again.
- Shadows are `shadow`, multiplied over the ground. Never grey or black.
- Tiles are set into the sand so a channel is left between them. Paths run along the channels and homes stand where they meet.
- Keep the middle front of every tile clear for its number. Tall things go at the back.
- Each tile has a ground colour of its own (`land-`), used again on its card.
- The crab is the only character. It wears a hat, looks cross, and never hides a number.

## Icons

- The same models, turned to face the light. No line icons.
