// The plausibility gate on world-tracked card poses (poseGate in tracker.js),
// fed with the numbers headless 8th Wall runs produced. Run: node src/ar/pose.check.mjs
import assert from 'node:assert/strict';
import { emptyState, impliedMetresPerUnit, poseGate, UNSCALED_WIDTH } from './tracker.js';
import { PRINT_W, TARGET } from '../world/units.js';

const close = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} vs ${b}`);
const CAM_Y = 1.45; // 8th Wall starts the camera this many units above the SLAM ground (y = 0)

// Feeds detections every 33 ms; returns the gate's answer after each.
function run(gate, samples, t0 = 0) {
  return samples.map((s, i) => ({ ...gate.update({ now: t0 + i * 33, groundY: 0, camY: CAM_Y, x: 0.1, z: -0.8, ...s }) }));
}
const repeat = (n, s) => Array.from({ length: n }, (_, i) => (typeof s === 'function' ? s(i) : s));

assert.equal(emptyState().target.stable, false, 'emptyState has stable');
close(impliedMetresPerUnit(0.747), PRINT_W / 0.747, 1e-12, 'printed card');
close(impliedMetresPerUnit(10), TARGET.width / 10, 1e-12, 'real facade');
assert.equal(impliedMetresPerUnit(0), null);

// Table, 60 cm: the card grounded from first sight at 0.747 units, steady.
// Stable once 300 ms of detections agree, not before.
{
  const gate = poseGate();
  const out = run(gate, repeat(15, (i) => ({ width: 0.747 + 0.001 * Math.sin(i), rawWidth: UNSCALED_WIDTH, corrected: true, y: 0.001 })));
  assert.equal(out[0].stable, false, 'not on the first detection');
  assert.equal(out[5].why, 'settling');
  const first = out.findIndex((o) => o.stable);
  assert.ok(first >= 9 && first <= 10, `stable after ~300 ms (detection ${first})`);
  assert.ok(out.slice(first).every((o) => o.stable && o.why === 'ok'), 'stays stable');
  close(out.at(-1).scale, PRINT_W / 0.747, 0.001, 'scale estimate');
}

// Wall, 60 cm: 8th Wall's placeholder (exactly UNSCALED_WIDTH, not corrected)
// for seconds, then its real pose at 1.038 units. Held back, then stable.
{
  const gate = poseGate();
  const held = run(gate, repeat(60, { width: UNSCALED_WIDTH, y: 1.07 }));
  assert.ok(held.every((o) => !o.stable && o.why === 'depth unknown'), 'placeholder never stable');
  const after = run(gate, repeat(15, { width: 1.038, y: 1.315 }), 60 * 33);
  assert.equal(after[0].stable, false);
  assert.ok(after.at(-1).stable, 'stable on the real pose');
  // The same width after a correction (a card grounded along the ray) is fine.
  const g2 = poseGate();
  assert.ok(run(g2, repeat(15, { width: UNSCALED_WIDTH, corrected: true, y: 0 })).at(-1).stable);
  // Near but not at the placeholder: a real reading.
  const g3 = poseGate();
  assert.ok(run(g3, repeat(15, { width: UNSCALED_WIDTH * 1.02, y: 0 })).at(-1).stable);
}

// Below the floor (an upright card groundCard leaves alone): held back. Up
// to 10 % of the camera's height below is tolerated (SLAM ground noise).
{
  const gate = poseGate();
  assert.ok(run(gate, repeat(15, { width: 0.6, y: -0.5 })).every((o) => o.why === 'below floor'));
  assert.ok(run(poseGate(), repeat(15, { width: 0.6, y: -0.1 })).at(-1).stable, 'slightly below is noise');
  // No ground known: the floor test is skipped.
  assert.ok(run(poseGate(), repeat(15, { width: 0.6, y: -3, groundY: null })).at(-1).stable);
}

// Width implying the camera under 5 cm or over 2.5 m above the SLAM ground.
{
  // Camera lowered to 0.5 units up, card 3.9 units wide: 0.5 * 0.26 / 3.9 = 3 cm.
  assert.ok(run(poseGate(), repeat(15, { width: 3.9, y: 0, camY: 0.5 })).every((o) => o.why === 'scale'));
  // The same card from the start height: 1.45 * 0.26 / 3.9 = 9.7 cm, a phone close over a card.
  assert.ok(run(poseGate(), repeat(15, { width: 3.9, y: 0 })).at(-1).stable);
  // 1.45 * 0.26 / 0.1 = 3.8 m: implausible.
  assert.ok(run(poseGate(), repeat(15, { width: 0.1, y: 0 })).every((o) => o.why === 'scale'));
  // The real facade (width over 4 units) is not checked against the print size.
  assert.ok(run(poseGate(), repeat(15, { width: 10, y: 5 })).at(-1).stable);
}

// Scale still changing (SLAM revising its ground) or the card moving in the
// world (a pose not locked yet): not stable until 300 ms agree again.
{
  const gate = poseGate();
  const out = run(gate, [...repeat(12, { width: 0.75, y: 0 }), ...repeat(12, (i) => ({ width: 0.75 * (1 + 0.05 * (i + 1)), y: 0 }))]);
  assert.ok(out[11].stable, 'steady first');
  assert.ok(out.slice(14).every((o) => !o.stable && o.why === 'settling'), 'growing width: settling');
  const g2 = poseGate();
  const moving = run(g2, repeat(24, (i) => ({ width: 1.0, y: 1.07 + 0.03 * i })));
  assert.ok(moving.slice(8).every((o) => !o.stable), 'drifting card never stable');
  // A jump, then steady: stable again 300 ms after it.
  const g3 = poseGate();
  const jump = run(g3, [...repeat(12, { width: 1.0, y: 1.0 }), ...repeat(12, { width: 1.0, y: 1.3 })]);
  assert.ok(jump[11].stable && !jump[12].stable && jump.at(-1).stable, 'recovers after a jump');
}

// reset (target lost): starts over.
{
  const gate = poseGate();
  run(gate, repeat(15, { width: 0.75, y: 0 }));
  assert.ok(gate.state.stable);
  gate.reset();
  assert.equal(gate.state.stable, false);
  assert.equal(gate.state.why, 'not seen');
  assert.equal(run(gate, [{ width: 0.75, y: 0 }], 2000)[0].stable, false, 'first detection after a loss');
}

console.log('pose.check: ok');
