// Dev probe for the Lens AR engine (paste or eval in the page; not shipped).
// window.__probe() -> a JSON-able report of the live AR engine: tracker state,
// matrices, the street root relative to the camera, its NDC bounding box,
// overlay canvas and feed sizes.
(() => {
  function findEngine() {
    const stage = document.querySelector('.lens-stage');
    if (!stage) return null;
    const key = Object.keys(stage).find((k) => k.startsWith('__reactFiber$'));
    let fiber = stage[key];
    while (fiber) {
      let hook = fiber.memoizedState;
      while (hook && typeof hook === 'object' && 'next' in hook) {
        const v = hook.memoizedState;
        if (v && typeof v === 'object' && 'current' in v && v.current && typeof v.current === 'object' && 'tracker' in v.current) return v.current;
        hook = hook.next;
      }
      fiber = fiber.return;
    }
    return null;
  }
  const r3 = (a) => Array.from(a, (x) => +(+x).toFixed(4));
  window.__findEngine = findEngine;
  window.__probe = function probe() {
    const engine = findEngine();
    const out = { time: +performance.now().toFixed(0) };
    const stage = document.querySelector('.lens-stage');
    out.stage = stage ? [stage.clientWidth, stage.clientHeight] : null;
    out.finder = document.querySelector('.lens-finder p')?.textContent ?? null;
    out.error = document.querySelector('.lens-error p')?.textContent ?? null;
    out.pill = document.querySelector('.lens-pill')?.textContent ?? null;
    const overlay = document.querySelector('.lens-canvas');
    if (overlay) out.overlay = { opacity: overlay.style.opacity, buffer: [overlay.width, overlay.height], css: [overlay.clientWidth, overlay.clientHeight] };
    out.feeds = [...(stage?.children || [])].filter((el) => el !== overlay && (el.tagName === 'VIDEO' || el.tagName === 'CANVAS')).map((el) => (el.tagName === 'VIDEO' ? `video ${el.videoWidth}x${el.videoHeight} css ${el.clientWidth}x${el.clientHeight}` : `canvas ${el.width}x${el.height} css ${el.clientWidth}x${el.clientHeight}`));
    if (!engine) return out;
    const tracker = engine.tracker;
    out.engine = tracker.engine;
    out.worldTracking = tracker.worldTracking;
    out.placement = engine.placement;
    const st = (window.__probeState ??= tracker.frame());
    out.target = { visible: st.target.visible, everSeen: st.target.everSeen, ageMs: st.target.lastSeenAt ? +(performance.now() - st.target.lastSeenAt).toFixed(0) : null, matrix: r3(st.target.matrix.elements) };
    out.camera = r3(st.camera.elements);
    out.projection = r3(st.projection.elements);
    const p = st.projection.elements;
    out.fovYdeg = +((2 * Math.atan(1 / p[5]) * 180) / Math.PI).toFixed(2);
    out.aspect = +(p[5] / p[0]).toFixed(4);
    out.up = st.up ? r3(st.up.toArray()) : null;
    const M4 = st.camera.constructor;
    const V3 = st.target.matrix.constructor === M4 ? null : null;
    void V3;
    const street = engine.street;
    if (!street) return out;
    const root = street.root;
    root.updateWorldMatrix(true, false);
    const view = new M4().copy(st.camera).invert();
    const rel = new M4().multiplyMatrices(view, root.matrixWorld);
    const e = rel.elements;
    const sx = Math.hypot(e[0], e[1], e[2]);
    out.rootFromCamera = { pos: r3([e[12], e[13], e[14]]), dist: +Math.hypot(e[12], e[13], e[14]).toFixed(4), scale: +sx.toFixed(6), metresPerUnit: +(1 / sx).toFixed(3) };
    let anchor = root.parent?.parent;
    out.anchorVisible = anchor?.visible;
    // NDC bounding box of every visible mesh's bounding box corners.
    const vp = new M4().multiplyMatrices(st.projection, view);
    const ve = vp.elements;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, behind = 0, front = 0, meshes = 0, inView = 0;
    const visibleChain = (o) => {
      for (let x = o; x; x = x.parent) if (!x.visible) return false;
      return true;
    };
    root.traverse((o) => {
      if (!o.isMesh || !o.geometry || !visibleChain(o)) return;
      if (o.material && o.material.visible === false) return;
      meshes++;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      const m = o.matrixWorld.elements;
      let anyIn = false;
      for (let i = 0; i < 8; i++) {
        const x = i & 1 ? b.max.x : b.min.x;
        const y = i & 2 ? b.max.y : b.min.y;
        const z = i & 4 ? b.max.z : b.min.z;
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
        const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        const cx = ve[0] * wx + ve[4] * wy + ve[8] * wz + ve[12];
        const cy = ve[1] * wx + ve[5] * wy + ve[9] * wz + ve[13];
        const cw = ve[3] * wx + ve[7] * wy + ve[11] * wz + ve[15];
        if (cw <= 0) {
          behind++;
          continue;
        }
        front++;
        const nx = cx / cw;
        const ny = cy / cw;
        if (Math.abs(nx) <= 1 && Math.abs(ny) <= 1) anyIn = true;
        minX = Math.min(minX, nx);
        maxX = Math.max(maxX, nx);
        minY = Math.min(minY, ny);
        maxY = Math.max(maxY, ny);
      }
      if (anyIn) inView++;
    });
    out.ndc = { meshes, meshesWithCornerInView: inView, cornersInFront: front, cornersBehind: behind, x: [+minX.toFixed(3), +maxX.toFixed(3)], y: [+minY.toFixed(3), +maxY.toFixed(3)] };
    return out;
  };
})();
