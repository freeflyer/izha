# Ikra • A Sneeze to the Stars

A photograph of toast, tomatoes, cheese and a jar of roe turns into a miniature rescue adventure. Follow the golden thread from a breakfast plate to a city, an ocean and a sky full of orbiting food. The same objects travel with you throughout the game.

## Play

Open [docs/index.html](docs/index.html) in a desktop browser with WebGL 2. Drag any piece of food to begin. The interface is in Ukrainian. Sound starts muted.

- Hold the left mouse button to pull an object. Release when the thread turns gold for a stronger response.
- Right-drag to tilt an object or the plate. Use the wheel to rotate.
- Follow the moving hints. You can collect several rings in one sweep. To loosen a loop quickly, pull it taut and ease back before letting go.
- The pause menu has hints, a reduced-motion option, full screen and a frame-rate display.

Progress follows your actions. There is no round timer or automatic loss. After returning home, touch the jar and select an object to replay the first gesture with a second hand.

## Implementation

The complete static site is in [docs](docs/). GitHub Pages can serve it directly. Three.js and cannon-es are bundled locally. The game generates its geometry, materials, textures, particles, music and sound effects in code.

Rigid bodies use a fixed 120 Hz step. A separate granular solver models the jar's contents. The elastic cheese, flying animals and planetary effects use stylized simulations. The reference photo and the optional standalone HTML are excluded from version control.
