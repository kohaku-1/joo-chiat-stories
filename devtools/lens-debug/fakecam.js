// Fake phone camera for the Heritage Lens (dev harness, not shipped).
//
// Replaces navigator.mediaDevices.getUserMedia with a stream from a canvas
// (canvas.captureStream(30)) on which a WebGL camera films the printed target
// lying on a textured table (or taped to a wall), held like a phone: slow sway,
// distance drift, a little roll. It also fires matching deviceorientation
// events (beta/gamma from the virtual camera's tilt) so orientation.js sees a
// real gravity direction, and exposes the ground truth for comparison.
//
// Use (paste the whole file into the page, BEFORE the engine asks for the
// camera, e.g. before tapping "Start" on #/lens or ar-test.html):
//   await window.__installFakecam({ w: 720, h: 1280, card: 'table' })
// Options (all optional):
//   w, h        feed size in pixels (720x1280 portrait phone, 1280x720 landscape)
//   card        'table' (lying flat, image top pointing away) | 'wall' (upright)
//   image       target image URL (default /targets/koon-seng-facade-print.jpg)
//   aspect      image height / width (default from the image)
//   dist        camera distance in target widths (2 = 0.6 m for a 0.3 m print)
//   elev        camera elevation above the card plane's horizon, degrees (table: 55)
//   sway        0..1 motion amount (default 1); 0 = still camera
//   fovLong     field of view across the long side of the frame, degrees (63 = phoneFocal)
//   orientation true to dispatch deviceorientation events (default true)
//   aim         [x, y] aim point offset in target widths (card off-centre in the frame)
//   blur        px of Gaussian blur on the output (soft focus / motion), default 0
//   noise       0..1 sensor noise amplitude (0.04 is a dim room), default 0
//   exposure    brightness multiplier (0.7 = dim, 1.3 = washed out), default 1
//   contrast    contrast multiplier (0.6 = a pale home print), default 1
// window.__fakecam then has:
//   truth()     { camFromTarget: number[16] (column-major, target widths, GL camera:
//                 x right, y up, looking down -z), f, w, h, up: [x,y,z] gravity up in camera frame,
//                 beta, gamma }
//   opts        the live options (change dist/elev/sway/card at runtime)
//   frames      frames drawn so far; calls: getUserMedia calls seen
//   stop()      stop drawing and restore getUserMedia
// Drawing runs on setInterval (33 ms), so it keeps going in a hidden pane where
// requestAnimationFrame is throttled.
(() => {
  window.__installFakecam = async function installFakecam(userOpts = {}) {
    if (window.__fakecam) window.__fakecam.stop();
    const opts = {
      w: 720,
      h: 1280,
      card: 'table',
      image: '/targets/koon-seng-facade-print.jpg',
      aspect: 0,
      dist: 2.0,
      elev: 0,
      sway: 1,
      fovLong: 63,
      orientation: true,
      aim: [0, 0],
      blur: 0,
      noise: 0,
      exposure: 1,
      contrast: 1,
      ...userOpts,
    };
    if (!opts.elev) opts.elev = opts.card === 'wall' ? 5 : 55;
    const DEG = Math.PI / 180;

    const img = new Image();
    img.src = opts.image;
    await img.decode();
    if (!opts.aspect) opts.aspect = img.naturalHeight / img.naturalWidth;

    const glCanvas = document.createElement('canvas');
    glCanvas.width = opts.w;
    glCanvas.height = opts.h;
    const gl = glCanvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: true });
    // What the "camera" streams: the GL picture after blur, exposure and noise.
    const canvas = document.createElement('canvas');
    canvas.width = opts.w;
    canvas.height = opts.h;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none';
    document.body.appendChild(canvas);
    const out2d = canvas.getContext('2d');
    const grain = document.createElement('canvas');
    grain.width = grain.height = 256;
    const grainCtx = grain.getContext('2d');
    const grainImg = grainCtx.createImageData(256, 256);
    function post() {
      out2d.filter = [opts.blur > 0 ? `blur(${opts.blur}px)` : '', opts.exposure !== 1 ? `brightness(${opts.exposure})` : '', opts.contrast !== 1 ? `contrast(${opts.contrast})` : ''].filter(Boolean).join(' ') || 'none';
      out2d.drawImage(glCanvas, 0, 0);
      out2d.filter = 'none';
      if (opts.noise > 0) {
        const a = grainImg.data;
        for (let i = 0; i < a.length; i += 4) {
          const v = Math.random() * 255;
          a[i] = a[i + 1] = a[i + 2] = v;
          a[i + 3] = 255 * opts.noise;
        }
        grainCtx.putImageData(grainImg, 0, 0);
        out2d.globalCompositeOperation = 'overlay';
        const ox = Math.random() * 256;
        const oy = Math.random() * 256;
        for (let y = -oy; y < opts.h; y += 256) for (let x = -ox; x < opts.w; x += 256) out2d.drawImage(grain, x, y);
        out2d.globalCompositeOperation = 'source-over';
      }
    }

    const vs = `attribute vec3 p; attribute vec2 uv; uniform mat4 mvp; varying vec2 v;
      void main(){ v = uv; gl_Position = mvp * vec4(p, 1.0); }`;
    const fs = `precision mediump float; varying vec2 v; uniform sampler2D tex; uniform vec4 tint;
      void main(){ gl_FragColor = texture2D(tex, v) * tint; }`;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const loc = { p: gl.getAttribLocation(prog, 'p'), uv: gl.getAttribLocation(prog, 'uv'), mvp: gl.getUniformLocation(prog, 'mvp'), tint: gl.getUniformLocation(prog, 'tint') };

    const texFrom = (source, repeat) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      if (repeat) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };
    // Table / wall: wood-ish grain with random flecks, so SLAM has corners to follow.
    const bg = document.createElement('canvas');
    bg.width = bg.height = 512;
    const g = bg.getContext('2d');
    g.fillStyle = '#8f6a4c';
    g.fillRect(0, 0, 512, 512);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${40 + rnd() * 120 | 0},${30 + rnd() * 80 | 0},${20 + rnd() * 50 | 0},${0.25 + rnd() * 0.5})`;
      g.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 14, 2 + rnd() * 6);
    }
    const white = document.createElement('canvas');
    white.width = white.height = 4;
    white.getContext('2d').fillStyle = '#f3f0e8';
    white.getContext('2d').fillRect(0, 0, 4, 4);
    const tex = { card: texFrom(img, false), table: texFrom(bg, true), paper: texFrom(white, false) };

    // Quads in target units (card width = 1), in the card's own plane (z = 0).
    const quad = (w, h, z, rep) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      const x = w / 2;
      const y = h / 2;
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-x, -y, z, 0, 0, x, -y, z, rep, 0, x, y, z, rep, rep * (h / w), -x, -y, z, 0, 0, x, y, z, rep, rep * (h / w), -x, y, z, 0, rep * (h / w)]), gl.STATIC_DRAW);
      return b;
    };
    const A = opts.aspect;
    const geo = { table: quad(12, 12, -0.004, 12), paper: quad(1.06, A + 0.06, -0.002, 1), card: quad(1, A, 0, 1) };
    // The card quad needs uv 0..1 on both axes.
    gl.bindBuffer(gl.ARRAY_BUFFER, geo.card);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -A / 2, 0, 0, 0, 0.5, -A / 2, 0, 1, 0, 0.5, A / 2, 0, 1, 1, -0.5, -A / 2, 0, 0, 0, 0.5, A / 2, 0, 1, 1, -0.5, A / 2, 0, 0, 1]), gl.STATIC_DRAW);

    // Tiny column-major matrix helpers.
    const mul = (a, b) => {
      const o = new Array(16).fill(0);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
      return o;
    };
    const norm = (v) => {
      const l = Math.hypot(...v);
      return v.map((x) => x / l);
    };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    // Card in the "room": table = lying flat (target +z = room up, image-up = room -z);
    // wall = upright facing +z. Room y is up.
    const cardRoom = () => (opts.card === 'wall' ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] : [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]);

    let t0 = performance.now();
    let last = null;
    function cameraPose(t) {
      const s = opts.sway;
      const az = s * (0.22 * Math.sin(0.5 * t) + 0.05 * Math.sin(1.3 * t + 1));
      const el = (opts.elev + s * 4 * Math.sin(0.37 * t + 2)) * DEG;
      const d = opts.dist * (1 + s * 0.1 * Math.sin(0.29 * t));
      const roll = s * 0.04 * Math.sin(0.41 * t);
      // Orbit around the card centre. Table: elevation above the table plane, from +z (the near edge).
      // Wall: elevation above the horizontal, from in front of the wall.
      const eye = [d * Math.sin(az) * Math.cos(el), d * Math.sin(el), d * Math.cos(az) * Math.cos(el)];
      // Aim offset in the card plane; table: image-up (+y) is room -z.
      const [ax, ay] = opts.aim || [0, 0];
      const aim = [ax + 0.01 * s * Math.sin(1.7 * t), 0.008 * s * Math.sin(2.3 * t + 1) + (opts.card === 'wall' ? ay : 0), opts.card === 'wall' ? 0 : -ay];
      const back = norm(eye.map((e, i) => e - aim[i])); // camera +z
      let right = norm(cross([0, 1, 0], back));
      let up = cross(back, right);
      // Roll about the viewing axis.
      const cr = Math.cos(roll);
      const sr = Math.sin(roll);
      [right, up] = [right.map((x, i) => x * cr + up[i] * sr), up.map((x, i) => x * cr - right[i] * sr)];
      const world = [...right, 0, ...up, 0, ...back, 0, ...eye, 1]; // camera -> room
      const view = [right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dot(right, eye), -dot(up, eye), -dot(back, eye), 1];
      return { world, view, gravityUp: [dot([0, 1, 0], right), dot([0, 1, 0], up), dot([0, 1, 0], back)] };
    }
    const focal = () => Math.max(opts.w, opts.h) / 2 / Math.tan((opts.fovLong * DEG) / 2);
    function projection() {
      const f = focal();
      const n = 0.01;
      const fa = 100;
      return [(2 * f) / opts.w, 0, 0, 0, 0, (2 * f) / opts.h, 0, 0, 0, 0, -(fa + n) / (fa - n), -1, 0, 0, (-2 * fa * n) / (fa - n), 0];
    }
    // deviceorientation beta/gamma for a portrait phone (screen angle 0) whose
    // camera frame sees gravity-up as u: inverse of orientation.js upFromOrientation.
    function betaGamma(u) {
      let b = Math.asin(Math.max(-1, Math.min(1, u[1])));
      let gm = Math.atan2(-u[0], u[2]);
      if (Math.abs(gm) > Math.PI / 2) {
        b = (b >= 0 ? Math.PI : -Math.PI) - b;
        gm -= Math.sign(gm) * Math.PI;
      }
      return [b / DEG, gm / DEG];
    }

    const api = { opts, canvas, frames: 0, calls: 0, truth: () => last };
    function draw() {
      const t = (performance.now() - t0) / 1000;
      const pose = cameraPose(t);
      const room = cardRoom();
      const camFromTarget = mul(pose.view, room);
      const vp = mul(projection(), pose.view);
      gl.viewport(0, 0, opts.w, opts.h);
      gl.clearColor(0.55, 0.5, 0.45, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.uniformMatrix4fv(loc.mvp, false, new Float32Array(mul(vp, room)));
      for (const [k, tint] of [['table', [1, 1, 1, 1]], ['paper', [1, 1, 1, 1]], ['card', [1, 1, 1, 1]]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER, geo[k]);
        gl.enableVertexAttribArray(loc.p);
        gl.vertexAttribPointer(loc.p, 3, gl.FLOAT, false, 20, 0);
        gl.enableVertexAttribArray(loc.uv);
        gl.vertexAttribPointer(loc.uv, 2, gl.FLOAT, false, 20, 12);
        gl.bindTexture(gl.TEXTURE_2D, tex[k]);
        gl.uniform4fv(loc.tint, tint);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      post();
      api.frames++;
      const [beta, gamma] = betaGamma(pose.gravityUp);
      last = { camFromTarget, cameraWorld: pose.world, f: focal(), w: opts.w, h: opts.h, up: pose.gravityUp, beta, gamma, t };
      if (opts.orientation) {
        try {
          window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma, absolute: false }));
        } catch {
          /* no DeviceOrientationEvent constructor */
        }
      }
    }
    draw();
    const timer = setInterval(draw, 33);

    const md = navigator.mediaDevices;
    const realGUM = md.getUserMedia.bind(md);
    const realEnum = md.enumerateDevices?.bind(md);
    md.getUserMedia = async (constraints) => {
      api.calls++;
      api.lastConstraints = constraints;
      if (!constraints?.video) return realGUM(constraints);
      return canvas.captureStream(30);
    };
    md.enumerateDevices = async () => [{ deviceId: 'fakecam', groupId: 'fakecam', kind: 'videoinput', label: 'Fake back camera (facing back)', toJSON() { return this; } }];
    api.stop = () => {
      clearInterval(timer);
      md.getUserMedia = realGUM;
      if (realEnum) md.enumerateDevices = realEnum;
      canvas.remove();
      if (window.__fakecam === api) window.__fakecam = null;
    };
    window.__fakecam = api;
    return `fakecam ${opts.w}x${opts.h} ${opts.card} dist ${opts.dist} elev ${opts.elev}`;
  };
})();
