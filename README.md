# Ikra • Overpressure

A 3D physics game about a breakfast that builds up a little too much pressure. Throw the food, fly the plate between buildings, carve currents through a sea of roe, then turn the same ingredients into orbiting planets. Scrub the opening accident to choose where the energy lands.

## Play

Open [docs/index.html](docs/index.html) in a desktop WebGL 2 browser. Start by dragging the front tomato or any other object. The picture stays still until you move something. Release gently to set it down, or flick to throw. Right-drag tilts an object and the wheel rotates it during play.

A small movement sends a ripple across the plate. As you move more weight and build up pressure, grains of roe start to jump, other ingredients bounce and the tabletop opens. Pressure holds at the level you reached if you stop. The ride has no countdown or mandatory route.

The interface is in Ukrainian. Audio is on by default and begins with the first move. Use the speaker button to mute it. The pause menu offers control hints, reduced motion, full screen and a frame-rate display.

## How it works

Three.js and cannon-es are bundled locally. Code generates the geometry, surface patterns, shader effects, music and audio. The tabletop uses a 120 Hz rigid-body solver and a separate model for the jar's contents. Later scenes use stylized steering, fluid and orbital dynamics. The rewind buffer keeps the first physical gesture and the latest collisions. It skips quiet stretches and restores poses, velocities and roe positions from a recorded frame.

Serve [docs](docs/) as the GitHub Pages source. No build step, asset server or network requests to third parties are required. The reference photo and standalone HTML edition are excluded from Git.

[Design notes](DESIGN.md) summarize the three design reviews, including rejected ideas and spoilers.
