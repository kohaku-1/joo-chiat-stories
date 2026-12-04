// Dev-only entry served by Vite at /devtools/inside.html: the walk-in house view on its own.
// ?raf=timer is for checking in a preview pane that pauses rAF and CSS
// animations: frames run from timers, CSS animations are skipped, and
// window.dev offers synthetic tap / drag / room helpers.
import '../index.css';
import { createRoot } from 'react-dom/client';
import InsideView from '../lens/InsideView.jsx';

if (new URLSearchParams(location.search).get('raf') === 'timer') {
  window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  const st = document.createElement('style');
  st.textContent = '.inside, .inside *{animation:none!important;transition:none!important}';
  document.head.appendChild(st);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const canvas = () => document.querySelector('.inside-canvas');
  const ev = (type, x, y, id) => canvas().dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', bubbles: true, clientX: x, clientY: y, button: 0 }));
  window.dev = {
    async tap(x, y) {
      ev('pointerdown', x, y, 7);
      ev('pointerup', x, y, 7);
      await wait(300);
    },
    async drag(dx, dy = 0) {
      ev('pointerdown', 400, 400, 8);
      for (let i = 1; i <= 10; i++) {
        await wait(20);
        ev('pointermove', 400 + (dx * i) / 10, 400 + (dy * i) / 10, 8);
      }
      await wait(200);
      ev('pointerup', 400 + dx, 400 + dy, 8);
      await wait(600);
    },
    async room(label, ms = 4000) {
      [...document.querySelectorAll('.inside-rooms button')].find((b) => b.textContent === label).click();
      await wait(ms);
    },
  };
}

createRoot(document.getElementById('root')).render(<InsideView onClose={() => {}} />);
