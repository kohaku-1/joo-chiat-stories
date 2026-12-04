// Dev-only turntable for checking 3D modules: /devtools/gallery.html?m=people
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createRenderer, addLights, flat } from '../world/toon';

// Only modules that exist are listed, so this page never breaks the build.
const MODULES = import.meta.glob(['../world/house.js', '../world/vehicles.js', '../world/props.js', '../world/people.js']);
const names = Object.keys(MODULES).map((p) => p.match(/world\/(\w+)\.js/)[1]);

export default function Gallery() {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const initial = new URLSearchParams(location.search || location.hash.split('?')[1] || '').get('m') || names[0];
  const [mod, setMod] = useState(initial);
  const [err, setErr] = useState('');
  const [stats, setStats] = useState('');

  useEffect(() => {
    let alive = true;
    let raf = 0;
    const { renderer, effect } = createRenderer(canvas.current);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EAF3F8');
    addLights(scene);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), flat('#E6DCCB'));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400);
    camera.position.set(6, 4, 12);
    const controls = new OrbitControls(camera, canvas.current);
    controls.target.set(0, 1.2, 0);
    controls.enableDamping = true;
    const clock = new THREE.Clock();
    let show = null;

    const resize = () => {
      const w = wrap.current.clientWidth;
      const h = wrap.current.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    (async () => {
      try {
        const m = await MODULES[`../world/${mod}.js`]();
        if (!alive) return;
        show = m.showcase();
        scene.add(show);
        const box = new THREE.Box3().setFromObject(show);
        const size = box.getSize(new THREE.Vector3());
        const c = box.getCenter(new THREE.Vector3());
        controls.target.copy(c);
        camera.position.set(c.x + size.x * 0.25, c.y + size.y * 0.6 + 1, c.z + Math.max(size.x, size.z) * 0.9 + 3);
        setErr('');
      } catch (e) {
        console.error(e);
        setErr(String(e?.stack || e));
      }
    })();

    const updaters = () => {
      const list = [];
      show?.traverse((o) => o.userData?.update && list.push(o.userData.update));
      return list;
    };
    let frames = 0;
    let last = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      // showcase() groups expose per-item update via userData.update(dt, t)
      for (const u of updaters()) u(dt, t);
      controls.update();
      effect.render(scene, camera);
      frames++;
      const now = performance.now();
      if (now - last > 1000) {
        const info = renderer.info.render;
        setStats(`${frames} fps · ${info.calls} calls · ${Math.round(info.triangles / 1000)}k tris`);
        frames = 0;
        last = now;
      }
    };
    loop();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      controls.dispose();
      renderer.dispose();
    };
  }, [mod]);

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: '#EAF3F8' }}>
      <div style={{ display: 'flex', gap: 8, padding: 8, alignItems: 'center', fontFamily: 'system-ui', fontSize: 13 }}>
        {names.map((n) => (
          <button key={n} type="button" onClick={() => setMod(n)} style={{ padding: '6px 10px', fontWeight: n === mod ? 700 : 400 }}>
            {n}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', opacity: 0.7 }}>{stats}</span>
      </div>
      <div ref={wrap} style={{ flex: 1, position: 'relative' }}>
        <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block' }} />
        {err && <pre style={{ position: 'absolute', inset: 8, color: '#a00', whiteSpace: 'pre-wrap', fontSize: 12 }}>{err}</pre>}
      </div>
    </div>
  );
}
