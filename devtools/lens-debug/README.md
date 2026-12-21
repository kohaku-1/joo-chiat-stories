# Lens Debug Tools

Development tools for testing the Heritage Lens AR on a computer without a phone. These tools are excluded from the app build and require the dev server (`npm run dev`).

See [lens-v3-plan.md](../../docs/lens-v3-plan.md) for the findings from these tests.

## Fake Camera (`fakecam.js`)

Simulates a phone camera using a canvas, with adjustable movement and orientation. Run in the browser console before starting the camera:

```js
(0, eval)(await (await fetch('/devtools/lens-debug/fakecam.js')).text());
await window.__installFakecam({ w: 720, h: 1280, card: 'table' });
```

See the file for available settings and `window.__fakecam.truth()`.

## Tracker Probe (`probe.js`)

Displays live tracker state, matrices, camera positioning and canvas sizes.

```js
(0, eval)(await (await fetch('/devtools/lens-debug/probe.js')).text());
window.__probe();
```

Key fields:
- `stable`: Whether the detected pose is usable. Check `pose` for the reason if unstable.
- `grounded`: Whether the detection was aligned to the 8th Wall ground plane.
- `finder`: MindAR fallback used when 8th Wall cannot detect the card within 1.5 seconds. Disable with `?finder=0`.

## Debug Mode

Open `/?debug=1#/lens` to expose the tracker as `window.__lensTracker`. Check `tracker.debug` for engine status, load time, camera state and detection counts.

On `devtools/ar-test.html`, use `&tuning={"shortSide":480}` to override MindAR settings.

## Headless Chrome Tests

`cdp.mjs` runs headless Chrome in Android or iPhone mode (Node 22+).

```sh
# Test MindAR detection across different tunings
node devtools/lens-debug/run-mindar.mjs 20 stock,full,s480,s400

# Test the Lens tracker
node devtools/lens-debug/run8w-lens.mjs 40 8thwall android '{"dist":2.3}'
node devtools/lens-debug/run8w-lens.mjs 40 auto iphone

# Use an external 8th Wall script if its download hangs
HANG=external/xr/xr.js node devtools/lens-debug/run8w-lens.mjs 25 auto android

# Test card detection across different views
node devtools/lens-debug/run8w-views.mjs 15 8thwall android
```

## Video-Based Testing (`run8w.mjs`)

Test 8th Wall tracking using a generated video:

```sh
node devtools/lens-debug/make-y4m.cjs public/targets/koon-seng-facade.jpg devtools/lens-debug/facade.y4m
node devtools/lens-debug/run8w.mjs track 30
```

Requires `sharp` (`npm i -D sharp`). Chrome's executable path is configured in `run8w.mjs` and may need changing on other machines.

## Test Findings

Tests on 12 Dec showed that the MindAR fallback improved detection in difficult views where 8th Wall alone missed the card. Neither tracker could detect it at a 25° grazing angle.

Generated videos, screenshots and Chrome profiles are git-ignored.
