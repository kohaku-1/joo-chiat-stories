# Heritage Lens v3: plan and status

**Status (6 Dec 2026): paused, not started in the app.** This file holds the plan, what was found so
far and how to pick it up. The test tools mentioned here are in `devtools/lens-debug/`.

## What was asked

1. **Bug:** "When I scan the Heritage Lens card on my phone, nothing pops up. It looks like it
   successfully scans but there's nothing that pops up." Find the real cause and fix it.
2. **Steady tracking:** camera tracking must not be jittery.
3. **A4 sheet:** print an A4 sheet showing the Peranakan houses. When the Lens finds it, the whole
   street appears around the paper.
4. **Life size, 20 % real world:** the virtual street grows out of the paper to life size around the
   viewer. The virtual layer sits over the camera at about 80 %, so the real world shows through at
   about 20 % everywhere (sky included). The grow and fade take 3 to 4 seconds.
5. **Animation polish:** feet clip into the ground, and props clip into bodies and furniture (the
   newspaper inside the home). Fix them everywhere: street people, riders, the family inside.
6. **Road markings:** era-appropriate Singapore road markings.

## What we know about the bug so far

- The live site serves every file the AR engines need: `/external/xr/xr.js`, `xr-slam.js`,
  `resources/*`, `/image-targets/koon-seng-facade.json` with its luminance image, and
  `/targets/koon-seng.mind`. All return 200 with the right types.
- The 8th Wall pose conversion (`targetMatrixFromDetail` in `src/ar/eighthwall.js`) matches the maths
  in 8th Wall's own three.js renderer inside `xr.js`. The engine's event detail carries the crop
  `properties`, and its `scale` is the crop's longer side.
- 8th Wall's projection defaults to the canvas size (near 0.01, far 1000). The overlay canvas stacks
  above the engine's camera canvas.
- **8th Wall detects and tracks correctly in headless Chrome** (4 Dec, `devtools/lens-debug/run8w.mjs`
  on `devtools/ar-test.html?ar=8thwall` with a fake camera video). The projected card corners landed
  within about 1 px of where they should be.
- **MindAR, the fallback engine, works with a portrait phone feed** (6 Dec, `fakecam.js` at 720 x 1280
  on `#/lens` with `?ar=mindar`). The card was found, the street was placed, the overlay reached
  full opacity, and the street sat in front of the camera, filling the screen.
- **On the Lens page, the finder disappears only when `place()` runs.** So "it scans but nothing pops
  up" means either `place()` ran and the street ended up out of sight, or the scan never registered.
- **Still to test:**
  - **8th Wall on the Lens page itself** (`#/lens?ar=8thwall`, not the test page), headless with
    `run8w.mjs` pointed at the Lens.
  - **Things only a real phone has:**
    - A real gravity direction, which changes the table/wall choice and SLAM's start pose.
    - The iOS motion-permission prompt, and whether it still counts as a user tap.
    - The 6.5 MB engine download on mobile data (60 s timeout, then fallback to MindAR).
- **Fastest way to settle it:** add the `?debug` readout (below), then open the live site with
  `?debug=1` on the phone and screenshot it while scanning.

## Design

### A4 sheet (new primary target)

- A new illustration of the Koon Seng Road terrace houses, A4 landscape, in the app's pastel toon
  style. It is drawn as SVG in a script and rendered to PNG with `@resvg/resvg-js`, which is already a
  dev dependency.
- It needs high-contrast, non-repeating detail for tracking: each house's shutters, tiles, plants and
  signboard vary, plus a bicycle, a cat and lanterns. Add an asymmetric tile border with distinct
  corners, and avoid big flat areas.
- Put a small title "Joo Chiat Stories · Heritage Lens" and a one-line instruction on it.
- The physical width is known (for example A4 with a fixed 10 mm margin gives 0.277 m), which gives
  metric scale.
- `#/print` prints it at exactly that size (`@page size: A4 landscape`, "print at 100 %") and links the
  PNG.
- Compile a new MindAR `.mind` holding [sheet, facade] (`devtools/compile.html`) and the 8th Wall
  image-target JSON for the sheet (`npx @8thwall/image-target-cli@1.0.0`).
- **Keep the real-facade target** (11.2 m wide), so the Lens still works on site against the real
  houses. Both targets lead to the same life-size street, each with its own metric scale.
- Check trackability with MindAR on synthetic views: square-on near and far, 30° and 50° tilt,
  rotated 20°, 15 % covered. At least 5 of the 6 must pass.

### Life-size AR (replaces the table and wall dioramas)

- **Placement:** on first detection, place the street once in world space at metric scale and keep
  it world-locked.
  - **Sheet flat on a table or floor** (normal within about 40° of up): the viewer stands in the road,
    facing the Koon Seng row. The facade line runs across the sheet's image-up direction, a few metres
    beyond the sheet.
  - **Sheet or facade on a wall:** the near row's facade stands at the wall.
  - **Ground level:** SLAM's ground if it has one, otherwise the camera height minus about 1.45 m.
- **Grow-in, 3 to 4 s:** the street starts at the sheet's size and expands to life size around the
  viewer. Houses rise out of the paper, people step out and vehicles arrive. At the same time an
  opaque virtual sky and ground fill the view, and the virtual layer fades from 0 to 0.8 over the
  camera. Replay runs it again.
- **8th Wall (phones):** 6DoF world tracking. After placement, ignore per-frame image updates; only a
  large, lasting drift re-anchors, eased over about 1 s.
- **MindAR, or no motion permission:** after placement, switch to 3DoF. The camera position stays at
  the placement point and the view turns with the phone's gyroscope (`src/ar/orientation.js`). On a
  desktop, drag to look around. A new detection re-anchors smoothly.
- **Jitter:** a One-Euro filter on any pose still taken from the image tracker. Tune MindAR's
  `filterMinCF` and `filterBeta`. Never move the anchor every frame after placement.
- **Performance:** about 30 fps or more on a mid-range phone. Use quality "low" on phones, pixel ratio
  at most 1.5, frustum culling, and no per-frame allocations.
- **Must keep working:** taps on people (fact cards), taps on doors (walk in), the era clock and the
  EraBar.
- **`?debug` readout** (off by default; `/?debug=1#/lens`): a small monospace panel showing the engine,
  tracker state, whether the target is visible or was ever seen, the placement, metric scale, overlay
  opacity, fps, camera-feed size against canvas size, the street root's position relative to the
  camera, and the last error. It must not block taps, so it can be screenshotted on a real phone.

### Animation polish

- **Feet:** planted feet never slide, sink more than 1 cm or float. They follow kerbs, steps, yards
  and interior floors. Riders' feet stay on the pedals or footrests, and seated feet rest on the
  floor.
- **Props and limbs:** nothing passes through anything. The newspaper stays in front of the reader's
  torso and hands, never through the chair, legs or face. Check reading, beads, serving, fanning,
  pounding, boxes, painting, photographing, playing, firecrackers, the shoulder pole, the trishaw or
  rickshaw and the bicycle.
- **Checks:** extend `src/world/people.check.mjs` and `interior.check.mjs` to sample each animation
  over time. Assert no foot sits below the ground by more than about 1 cm, and key props stay outside
  the body's capsules and nearby furniture.

### Road markings (new `src/world/markings.js`, used by `src/lens/street.js`)

- **1930s:** laterite road with no paint (worn wheel ruts at most).
- **1950s to 60s:** a simple white centre line.
- **1980s, 1990s and 2020s:**
  - a white dashed centre line;
  - double yellow lines along both kerbs;
  - a zebra crossing with zig-zag approach lines;
  - in the 2020s only, a "SLOW" marking or speed-hump chevrons near the crossing.
- **Placement rules:** keep them clear of parked cars and house yards.
- **Build:** thin merged decals with no z-fighting, fading in and out with the era changes.

## Languages

All new user-facing text goes through `t()` in all four languages (see `src/i18n/README.md`), and
must fit at 375 px at "largest". The `?debug` readout is a developer tool and stays English.
Wherever the copy says "printed card" and now means the A4 sheet, change it too, including the
tutorial's Lens step in `src/i18n/tour/*.js`.

## Suggested split of the work

These parts touch different files, so they can run in parallel:

| Part | Files |
| --- | --- |
| Diagnose + `?debug` | `src/ar/*`, `src/lens/engines.js`, new `src/lens/debug.js`, `src/screens/Lens.jsx`, `lens.css` |
| A4 sheet | new `scripts/make-a4-target.mjs`, new files in `public/targets/` and `public/image-targets/`, `devtools/compile.html`, `src/screens/PrintMarker.jsx`, a new `SHEET` export in `src/world/units.js` |
| Animation + markings | `src/world/people.js`, `props.js`, `vehicles.js`, `interior.js`, new `markings.js`, `src/lens/street.js`, the world checks |
| Life-size AR (after the three above) | everything in the diagnose row, plus `src/world/units.js` |

## Testing on a desktop

- `?ar=sim` shows a simulated camera with the card on a table (`&card=wall` for a wall).
  `?ar=sim-mindar` runs real MindAR detection on that simulated feed.
- `devtools/lens-debug/fakecam.js` fakes a phone camera in the page (portrait or landscape, with
  orientation events). `probe.js` reports the live engine state. See `devtools/lens-debug/README.md`.
- In a hidden preview pane, `requestAnimationFrame` slows to about 1 fps. Override it with
  `setTimeout(16)` before judging motion.
