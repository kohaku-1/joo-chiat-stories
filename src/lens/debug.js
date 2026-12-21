// ?debug readout for the Heritage Lens: why the card was or was not found,
// readable in a phone screenshot. Mounted by Lens.jsx only when the real
// query string has `debug` (https://.../?debug=1#/lens). A developer tool, so
// English and outside the dictionaries. It updates 4 times a second from
// engine.debugInfo() and never takes taps (pointer-events: none).

export function debugWanted() {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');
}

const fmt = (v) => {
  if (v == null) return '-';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(3);
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
};

// getInfo() -> a plain object (or null while nothing is running).
export function mountDebug(container, getInfo) {
  const el = document.createElement('pre');
  el.className = 'lens-debug';
  el.setAttribute('aria-hidden', 'true');
  container.appendChild(el);
  let last = '';
  const tick = () => {
    let text;
    try {
      const info = getInfo();
      text = info ? Object.entries(info).map(([k, v]) => `${k.padEnd(14)} ${fmt(v)}`).join('\n') : 'lens: no engine';
    } catch (err) {
      text = `debug readout failed: ${err?.message || err}`;
    }
    text = `JCS Lens debug  ${new Date().toISOString().slice(11, 19)}\n${text}`;
    if (text !== last) {
      el.textContent = text;
      last = text;
    }
  };
  tick();
  const id = setInterval(tick, 250);
  return () => {
    clearInterval(id);
    el.remove();
  };
}
