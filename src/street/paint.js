// Post-processing that turns the 3D street into an antique hand-painted
// "artist's impression": a painterly (Kuwahara) filter with sepia ink lines and a
// slight hand-drawn boil, then aged-paper grain, era toning and a vignette.
import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const noiseFns = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
`;

export const PaintShader = {
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
    time: { value: 0 },
    boil: { value: 1 },
    ink: { value: 0.9 },
  },
  vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float time;
    uniform float boil;
    uniform float ink;
    varying vec2 vUv;
    ${noiseFns}
    float lum(vec2 uv) { return dot(texture2D(tDiffuse, uv).rgb, vec3(0.299, 0.587, 0.114)); }
    void main() {
      vec2 px = 1.0 / resolution;
      // Hand-drawn "boil": the drawing re-wobbles a few times a second.
      float t = floor(time * 6.0);
      vec2 uv = vUv + boil * (vec2(noise(vUv * 38.0 + t * 3.1), noise(vUv * 41.0 - t * 1.7)) - 0.5) * px * 3.0;

      // Kuwahara: average of the calmest of four neighbouring regions = paint dabs.
      vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
      vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
      for (int j = 0; j <= 3; j++) {
        for (int i = 0; i <= 3; i++) {
          vec2 o = vec2(float(i), float(j)) * px * 1.6;
          vec3 c;
          c = texture2D(tDiffuse, uv + vec2(-o.x, -o.y)).rgb; m0 += c; s0 += c * c;
          c = texture2D(tDiffuse, uv + vec2(o.x, -o.y)).rgb; m1 += c; s1 += c * c;
          c = texture2D(tDiffuse, uv + vec2(o.x, o.y)).rgb; m2 += c; s2 += c * c;
          c = texture2D(tDiffuse, uv + vec2(-o.x, o.y)).rgb; m3 += c; s3 += c * c;
        }
      }
      m0 /= 16.0; m1 /= 16.0; m2 /= 16.0; m3 /= 16.0;
      float v0 = dot(s0 / 16.0 - m0 * m0, vec3(1.0));
      float v1 = dot(s1 / 16.0 - m1 * m1, vec3(1.0));
      float v2 = dot(s2 / 16.0 - m2 * m2, vec3(1.0));
      float v3 = dot(s3 / 16.0 - m3 * m3, vec3(1.0));
      vec3 col = m0; float mv = v0;
      if (v1 < mv) { mv = v1; col = m1; }
      if (v2 < mv) { mv = v2; col = m2; }
      if (v3 < mv) { mv = v3; col = m3; }

      // Sepia ink outlines (Sobel on brightness), slightly broken like a dip pen.
      vec2 e = px * 1.3;
      float tl = lum(uv + vec2(-e.x, e.y)), tc = lum(uv + vec2(0.0, e.y)), tr = lum(uv + vec2(e.x, e.y));
      float ml = lum(uv + vec2(-e.x, 0.0)), mr = lum(uv + vec2(e.x, 0.0));
      float bl = lum(uv + vec2(-e.x, -e.y)), bc = lum(uv + vec2(0.0, -e.y)), br = lum(uv + vec2(e.x, -e.y));
      float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
      float gy = (tl + 2.0 * tc + tr) - (bl + 2.0 * bc + br);
      float g = length(vec2(gx, gy));
      float broken = 0.65 + 0.35 * noise(vUv * resolution * 0.08 + t);
      float line = smoothstep(0.06, 0.28, g) * ink * broken;
      col = mix(col, col * vec3(0.30, 0.22, 0.15), line);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export const AntiqueShader = {
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
    time: { value: 0 },
    sepia: { value: 0.2 },
    sat: { value: 0.85 },
    paper: { value: new THREE.Color(0.82, 0.71, 0.53) },
  },
  vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float time;
    uniform float sepia;
    uniform float sat;
    uniform vec3 paper;
    varying vec2 vUv;
    ${noiseFns}
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, sat);
      vec3 sep = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));
      c = mix(c, sep, sepia);

      // Aged paper: soft blotches, fibres and a warm wash.
      vec2 p = vUv * resolution;
      float blot = fbm(p * 0.006);
      float fibre = fbm(vec2(p.x * 0.35, p.y * 0.04));
      float tooth = noise(p * 0.9);
      c *= 0.88 + 0.16 * blot + 0.04 * fibre + 0.03 * tooth;
      c = mix(c, paper, 0.1 + 0.06 * blot);

      // Darkened edges like an old print.
      float d = distance(vUv, vec2(0.5, 0.42));
      c *= mix(1.0, 0.72, smoothstep(0.38, 0.95, d));

      // Film/paper grain.
      c += (hash(p + floor(time * 10.0) * 17.0) - 0.5) * 0.03;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};
