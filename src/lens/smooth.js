// One Euro filter (Casiez et al., 2012): heavy smoothing when the box is still,
// light smoothing when it moves fast. Removes jitter without making the overlay lag.

const alpha = (cutoff, dt) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

class OneEuro {
  constructor(minCutoff, beta, dCutoff = 1) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }

  reset() {
    this.x = null;
    this.dx = 0;
    this.t = null;
  }

  filter(v, t) {
    if (this.x === null) {
      this.x = v;
      this.t = t;
      return v;
    }
    const dt = Math.max(1e-3, (t - this.t) / 1000);
    this.t = t;
    const d = (v - this.x) / dt;
    this.dx += alpha(this.dCutoff, dt) * (d - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (v - this.x);
    return this.x;
  }
}

// Smooths a normalized box { x0, y0, x1, y1 }.
export function createBoxSmoother({ minCutoff = 1.2, beta = 6 } = {}) {
  const keys = ['x0', 'y0', 'x1', 'y1'];
  const f = Object.fromEntries(keys.map((k) => [k, new OneEuro(minCutoff, beta)]));
  return {
    reset: () => keys.forEach((k) => f[k].reset()),
    filter: (box, t) => Object.fromEntries(keys.map((k) => [k, f[k].filter(box[k], t)])),
  };
}
