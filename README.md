# Ikra • Overpressure

A 3D physics game about a breakfast that builds up a little too much pressure. Throw the food, fly the plate between buildings, carve currents through a sea of roe, then turn the same ingredients into orbiting planets. Scrub the opening accident to choose where the energy lands.

## Play

Open [docs/index.html](docs/index.html) in a desktop WebGL 2 browser. Drag, hold or flick anywhere. Right-drag tilts objects and the wheel rotates them. The world moves on its own, while your interventions drive the transitions. There is no countdown, mandatory route or fail state.

The interface is in Ukrainian. Audio starts muted. The pause menu offers control hints, reduced motion, full screen and a frame-rate display.

## How it works

Three.js and cannon-es are bundled locally. Code generates the geometry, surface patterns, shader effects, music and audio. The tabletop uses a 120 Hz rigid-body solver and a separate model for the jar's contents. Later scenes use stylized steering, fluid and orbital dynamics. The rewind buffer stores actual object poses, velocities and roe positions from your run.

Serve [docs](docs/) as the GitHub Pages source. No build step, asset server or network requests to third parties are required. The reference photo and standalone HTML edition are excluded from Git.

[Design notes](DESIGN.md) summarize the two design reviews, including rejected ideas and spoilers.
