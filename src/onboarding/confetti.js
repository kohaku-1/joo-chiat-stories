// One confetti burst in the brand colours, drawn on a throwaway full-screen canvas.
// Imperative on purpose: it does not belong to any React tree, so a remount (language
// switch) cannot restart or cut it. The canvas removes itself when the last piece fades.

const COLORS = ['#D1427F', '#E9579B', '#0F5E57', '#2E8C7E', '#E1B24C', '#F2C14E', '#1F4E8C', '#3B6FB6'];
const GRAVITY = 1500; // px/s²
const DRAG = 1.7; // per second

/**
 * @param {{x:number, y:number}} origin  viewport point the burst starts from
 * @param {{count?:number}} [opts]
 */
export function burstConfetti(origin, { count = 150 } = {}) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.className = 'ob-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  // Inline, so the canvas can never take up room in the page (it is outside every React tree).
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:95';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let w = 0;
  let h = 0;
  const size = () => {
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  window.addEventListener('resize', size);

  const rand = (a, b) => a + Math.random() * (b - a);
  const pieces = Array.from({ length: count }, (_, i) => {
    // Mostly an upward fan, a few thrown sideways, so it reads as a pop, not a fountain.
    const angle = i % 5 === 0 ? rand(-Math.PI, 0) : rand(-Math.PI * 0.82, -Math.PI * 0.18);
    const speed = rand(520, 1050);
    return {
      x: origin.x + rand(-24, 24),
      y: origin.y + rand(-8, 8),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color: COLORS[i % COLORS.length],
      shape: i % 3 === 0 ? 'dot' : 'strip',
      size: rand(6, 10),
      spin: rand(-9, 9),
      rot: rand(0, Math.PI * 2),
      flip: rand(0, Math.PI * 2),
      flipSpeed: rand(6, 13),
      sway: rand(0.6, 1.6),
      life: rand(1.6, 2.4),
      age: 0,
    };
  });

  let last = performance.now();
  let raf = 0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);
    let alive = 0;
    for (const p of pieces) {
      p.age += dt;
      if (p.age >= p.life) continue;
      alive++;
      p.vx -= p.vx * DRAG * dt;
      p.vy += GRAVITY * dt - p.vy * DRAG * dt;
      p.x += (p.vx + Math.sin(p.age * 6 * p.sway) * 40) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.flip += p.flipSpeed * dt;
      const fade = Math.min(1, (p.life - p.age) / (p.life * 0.3));
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.cos(p.flip)); // paper turning over
      if (p.shape === 'dot') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.38, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size * 0.22, p.size, p.size * 0.44);
      }
      ctx.restore();
    }
    if (alive) raf = requestAnimationFrame(frame);
    else {
      window.removeEventListener('resize', size);
      canvas.remove();
    }
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', size);
    canvas.remove();
  };
}
