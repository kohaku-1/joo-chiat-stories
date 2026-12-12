// MindAR input sizing and detection window. Run: node src/ar/mindar.check.mjs
import assert from 'node:assert/strict';
import { MINDAR_TUNING, detectionWindow, mindarCropSize, processSize } from './mindar.js';
import { phoneFocal } from './tracker.js';
import { TARGET } from '../world/units.js';

// 1. Crop size, as MindAR's CropDetector computes it.
assert.equal(mindarCropSize(720, 1280), 256);
assert.equal(mindarCropSize(1280, 720), 256);
assert.equal(mindarCropSize(640, 480), 256);
assert.equal(mindarCropSize(360, 640), 128); // just under the rounding edge
assert.equal(mindarCropSize(400, 711), 256);
assert.equal(mindarCropSize(512, 910), 256);
assert.equal(mindarCropSize(726, 1290), 512); // the next step up
assert.equal(mindarCropSize(1080, 1920), 512);

// 2. Detection window of a full portrait frame: the central 512 px square only.
{
  const w = detectionWindow(720, 1280);
  assert.deepEqual([w.crop, w.x0, w.x1, w.y0, w.y1], [256, 104, 616, 384, 896]);
}

// 3. The tuned input: short side 512, aspect kept, never upscaled.
{
  const s = MINDAR_TUNING.shortSide;
  for (const [fw, fh] of [[720, 1280], [1280, 720], [1080, 1920], [480, 640], [1440, 1080], [720, 960]]) {
    const [iw, ih] = processSize(fw, fh);
    assert.ok(Math.min(iw, ih) <= Math.max(s, Math.min(fw, fh)) && Math.min(iw, ih) <= Math.min(fw, fh), `no upscale ${fw}x${fh}`);
    assert.ok(Math.abs(iw / ih - fw / fh) < 0.01, `aspect kept ${fw}x${fh}`);
    // The crop stays 256 px and the window covers the whole short side and
    // at least 55 % of the long side, so the card is found away from the centre.
    const win = detectionWindow(iw, ih);
    if (Math.min(fw, fh) >= s) {
      assert.equal(win.crop, 256, `crop ${fw}x${fh}`);
      const across = iw < ih ? (win.x1 - win.x0) / iw : (win.y1 - win.y0) / ih;
      const along = iw < ih ? (win.y1 - win.y0) / ih : (win.x1 - win.x0) / iw;
      assert.ok(across > 0.99, `short side covered ${fw}x${fh}: ${across}`);
      assert.ok(along >= 0.55, `long side ${fw}x${fh}: ${along}`);
    }
  }
  // Full frame for comparison: 71 % across, 40 % along.
  const full = detectionWindow(720, 1280);
  assert.ok((full.x1 - full.x0) / 720 < 0.72 && (full.y1 - full.y0) / 1280 < 0.41);
}

// 4. Scaling the input leaves the pose maths alone: the focal length scales
// with the frame, so the field of view (and the projection) is unchanged.
{
  const [iw, ih] = processSize(720, 1280);
  const fovFull = 2 * Math.atan(1280 / 2 / phoneFocal(720, 1280));
  const fovIn = 2 * Math.atan(ih / 2 / phoneFocal(iw, ih));
  assert.ok(Math.abs(fovFull - fovIn) < 1e-12);
}

// 5. How much of the card one crop sees, for a 26.5 cm print (A4 from
// #/print) held 40 cm away on a portrait 720 x 1280 feed (63 deg long side).
{
  const cardW = 0.265;
  const dist = 0.4;
  const cardPx = (fw, fh) => (phoneFocal(fw, fh) * cardW) / dist; // card width in frame px
  const fullShare = 256 / cardPx(720, 1280);
  const [iw, ih] = processSize(720, 1280);
  const tunedShare = 256 / cardPx(iw, ih);
  // Full frame: a crop sees about 35 % of the card width; tuned: about half.
  assert.ok(fullShare < 0.4, `full ${fullShare}`);
  assert.ok(tunedShare > 0.5, `tuned ${tunedShare}`);
  // And the card is still at least 100 px tall in the input, MindAR's smallest
  // compiled key frame (min side 100 px), so it can be matched.
  const cardTall = (cardPx(iw, ih) * TARGET.pixels[1]) / TARGET.pixels[0];
  assert.ok(cardTall >= 100, `card height ${cardTall}`);
}

// 6. The tuned input on a portrait phone frame is 512 x 910 with a 256 px
// crop: more of the frame searched than the full frame, and the short side
// stays below 725 px, where the crop would jump to 512 and cover less.
{
  assert.deepEqual(processSize(720, 1280), [512, 910]);
  assert.deepEqual(processSize(1080, 1920), [512, 910]);
  const w = detectionWindow(512, 910);
  assert.equal(w.crop, 256);
  assert.ok(MINDAR_TUNING.shortSide < 725);
}

console.log('mindar.check: ok');
