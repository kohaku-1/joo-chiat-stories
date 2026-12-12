# Lens debug tools

Development tools for testing the Heritage Lens AR without a phone. They are not part of the app
build. See `docs/lens-v3-plan.md` for what they were used to find.

## fakecam.js: fake phone camera in the page

Replaces `navigator.mediaDevices.getUserMedia` with a canvas stream. The canvas films the printed
target lying on a table (or taped to a wall), held like a phone: slow sway, some distance drift, a
little roll. The script also fires matching `deviceorientation` events. Run it before the Lens asks
for the camera, i.e. before tapping "Start the camera":

```js
(0, eval)(await (await fetch('/devtools/lens-debug/fakecam.js')).text());
await window.__installFakecam({ w: 720, h: 1280, card: 'table' }); // portrait phone
```

Options and the ground-truth readout (`window.__fakecam.truth()`) are documented at the top of the
file: distance, angle, an off-centre aim, and blur, noise, exposure and contrast to imitate a real
camera and a pale home print. Drawing runs on a timer, so it keeps going in a hidden preview pane.

## ?debug and window.__lensTracker

With `?debug` in the real query string (`/?debug=1#/lens`), `createTracker` puts the live tracker on
`window.__lensTracker`. `tracker.debug` is a plain object for the on-screen readout (engine, phase,
load time, camera status and feed size, last error, image found/updated/lost counts; for 8th Wall the
SLAM status, the camera height and the target's size in world units; for MindAR the input size it
processes, its crop size, fps and why MindAR was chosen). On `devtools/ar-test.html`,
`&tuning={"shortSide":480}` overrides MindAR's tuning (see `MINDAR_TUNING` in `src/ar/mindar.js`).

## probe.js: live engine state

```js
(0, eval)(await (await fetch('/devtools/lens-debug/probe.js')).text());
window.__probe(); // tracker state, matrices, street position relative to the camera, NDC box, canvas sizes
```

For 8th Wall the readout also has `grounded` (detections moved onto the SLAM ground: 8th Wall
reports the card below the floor until SLAM knows the depth) and the MindAR finder's state
(`finder`: idle, loading, looking, done, off or failed; `finderFound`; `finderScale`: ground or
assumed). `stable` is `frame().target.stable`: whether the pose may be placed on (`poseGate` in
`src/ar/tracker.js`); `pose` says why not (`depth unknown`: 8th Wall's placeholder pose, exactly 1.638
units wide, before SLAM knows the depth; `below floor`; `scale`; `settling`), `scaleEstimate` is the
metres per world unit the current pose implies and `rawWidth` the width 8th Wall reported when
`groundCard` changed it. The finder runs MindAR on 8th Wall's own camera picture when 8th Wall has not found the
card 1.5 s after the camera went live; `?finder=0` turns it off.

## cdp.mjs, run-mindar.mjs, run8w-lens.mjs, run8w-views.mjs: headless Chrome drivers

`cdp.mjs` starts headless Chrome (optionally as an Android or iPhone, with touch) and talks the
DevTools protocol; Node 22+ (global `WebSocket`). Profiles are deleted on exit. With the dev server
running:

```sh
# MindAR detection over tunings x card views (fakecam as the camera); prints one JSON line per run
node devtools/lens-debug/run-mindar.mjs 20 stock,full,s480,s400
# The Lens page itself as a phone: taps "Start the camera", logs tracker.frame() and tracker.debug every second
node devtools/lens-debug/run8w-lens.mjs 40 8thwall android '{"dist":2.3}'
node devtools/lens-debug/run8w-lens.mjs 40 auto iphone
# 'auto' when the 8th Wall download hangs (BLOCK= fails it instead)
HANG=external/xr/xr.js node devtools/lens-debug/run8w-lens.mjs 25 auto android
# How soon the card is found over a set of views (VIEWS=hard for far, edge, grazing, pale)
node devtools/lens-debug/run8w-views.mjs 15 8thwall android
```

Measured on 12 Dec (fakecam card 0.265 m, portrait 720 x 1280, 15 s per view):

| View | 8th Wall alone | 8th Wall + finder | MindAR 512 px input |
| --- | --- | --- | --- |
| table 30, 40, 60, 90 cm; wall 60 cm | found in 0-0.7 s | same (finder not needed) | found in 0.5-0.7 s |
| table 1.0 m | found, in view 50 % | | |
| table 1.2 m | not found | found after 4.3 s | found in 0.6-1.3 s |
| card near the frame edge | not found | found after 2.2 s | found in 0.7-1 s |
| pale print, dim, soft | found in 0.3 s | found | found |
| pale print, far, off-centre | not found | found after 2.2 s | found |
| grazing 25 deg | not found | not found | not found |
| table 1.6 m | | | not found (full frame: found) |

Both re-run or re-install the fake camera when Vite reloads the page (it does when another file in
the page's module graph changes).

## run8w.mjs + make-y4m.cjs: 8th Wall in headless Chrome

8th Wall only runs with a phone user agent and a camera. `run8w.mjs` starts headless Chrome with
phone emulation, using a fake camera fed from a Y4M video file. It opens
`devtools/ar-test.html?ar=8thwall` and logs the tracker state and screenshots over time.

```sh
node devtools/lens-debug/make-y4m.cjs public/targets/koon-seng-facade.jpg devtools/lens-debug/facade.y4m
npm run dev   # in another terminal
node devtools/lens-debug/run8w.mjs track 30
```

`make-y4m.cjs` needs `sharp` (`npm i -D sharp`, or run it where `@8thwall/image-target-cli` is
installed). `run8w.mjs` expects Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe`;
change the path at the top of the file on other machines. Generated videos, screenshots and Chrome
profiles are git-ignored.
