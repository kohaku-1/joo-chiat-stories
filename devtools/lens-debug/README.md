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
file. Drawing runs on a timer, so it keeps going in a hidden preview pane.

## probe.js: live engine state

```js
(0, eval)(await (await fetch('/devtools/lens-debug/probe.js')).text());
window.__probe(); // tracker state, matrices, street position relative to the camera, NDC box, canvas sizes
```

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
