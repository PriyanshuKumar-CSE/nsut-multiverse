# Credits — Hostel Mission ("Maggi at 2 AM")

All visual and audio assets used by this mission are 100% original and created specifically for **NSUT: The Multiverse (Brainrot Edition)** with zero third-party copyrighted material.

## Visual Assets
- `public/assets/hostel/card.svg` — Original hand-authored SVG illustration ("The Warden · 2 AM"). License: CC0 / Project-original.
- In-scene sprites and UI (`hostel-player`, `hostel-kettle`, `hostel-maggi`, `hostel-water`, furniture, creaky floorboards, corridor radar, warden door, hostel mate cards) — Programmatically rendered at runtime using Phaser 3 Graphics & Canvas primitives. License: CC0 / Project-original.

## Audio Assets
- All sound effects (floorboard creak, item pickup chime, kettle simmer, warning footsteps, kettle whistle, warden door knock, mate slurp, shout alert, stage clear fanfare) — Synthesized in real time via the browser Web Audio API (`AudioContext` oscillators and noise buffers) inside `src/missions/hostel/scene.ts`, with full visual fallbacks for muted play. License: CC0 / Project-original.
