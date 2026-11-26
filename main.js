/* =========================================================
   Saivinod Kotipalli — 3D Portfolio
   Three.js particle universe + GSAP scroll choreography
   ========================================================= */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

const TOUCH = matchMedia('(hover: none), (pointer: coarse)').matches;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = () => innerWidth < 900;
const gsap = window.gsap;
const ST = window.ScrollTrigger;
if (gsap && ST) gsap.registerPlugin(ST);

document.body.classList.add('loading');

/* =========================================================
   1. LOADER
   ========================================================= */
const loaderLines = [
  '<span class="p">$</span> terraform init',
  '<span class="g">✓</span> Initializing provider <span class="v">hashicorp/aws</span>',
  '<span class="p">$</span> terraform plan -out=portfolio.tfplan',
  'Plan: <span class="g">12 to add</span>, 0 to change, 0 to destroy.',
  '<span class="p">$</span> terraform apply portfolio.tfplan',
  'module.eks · module.observability · module.cicd …',
  '<span class="g">Apply complete!</span> Resources: 12 added.',
];
function runLoader() {
  return new Promise((resolve) => {
    const term = $('#ldTerm'), bar = $('#ldBar'), pct = $('#ldPct');
    if (!term) return resolve();
    const step = REDUCED ? 60 : 230;
    let i = 0;
    const tick = () => {
      if (i < loaderLines.length) {
        const d = document.createElement('div');
        d.innerHTML = loaderLines[i];
        term.appendChild(d);
        i++;
        const p = Math.round((i / loaderLines.length) * 100);
        bar.style.width = p + '%';
        pct.textContent = p + '%';
        setTimeout(tick, step + Math.random() * 90);
      } else setTimeout(resolve, 280);
    };
    tick();
  });
}

/* =========================================================
   2. WEBGL SCENE
   ========================================================= */
const canvas = $('#webgl');
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
} catch (e) { console.warn('WebGL unavailable', e); }

const COUNT = mobile() ? 5200 : 11000;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 0, 10);

const world = new THREE.Group();   // moved per section
scene.add(world);

/* ---------- Shape generators (all return Float32Array COUNT*3) ---------- */
const rand = (a = -1, b = 1) => a + Math.random() * (b - a);
function tiltX(arr, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  for (let i = 0; i < arr.length; i += 3) { const y = arr[i + 1], z = arr[i + 2]; arr[i + 1] = y * c - z * s; arr[i + 2] = y * s + z * c; }
  return arr;
}
const SHAPES = {
  sphere() {
    const a = new Float32Array(COUNT * 3), R = 2.35;
    for (let i = 0; i < COUNT; i++) {
      const k = i + 0.5, phi = Math.acos(1 - 2 * k / COUNT), th = Math.PI * (1 + Math.sqrt(5)) * k;
      const r = Math.random() < 0.82 ? R : R * (0.35 + Math.random() * 0.55);
      a[i * 3] = r * Math.cos(th) * Math.sin(phi); a[i * 3 + 1] = r * Math.sin(th) * Math.sin(phi); a[i * 3 + 2] = r * Math.cos(phi);
    }
    return a;
  },
  cloud() { // cumulus cloud from union of spheres — fitting for a cloud engineer
    const blobs = [[-1.6, -0.3, 0, 1.0], [-0.55, 0.35, 0.1, 1.35], [0.8, 0.15, -0.1, 1.2], [1.85, -0.35, 0, 0.9], [0.1, -0.55, 0.4, 1.0], [-0.2, 0.9, -0.3, 0.9]];
    const a = new Float32Array(COUNT * 3);
    let i = 0, guard = 0;
    while (i < COUNT && guard++ < COUNT * 40) {
      const b = blobs[(Math.random() * blobs.length) | 0];
      const u = rand(-1, 1), t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const x = b[0] + b[3] * s * Math.cos(t), y = b[1] + b[3] * u, z = b[2] + b[3] * s * Math.sin(t);
      let inside = false;
      for (const o of blobs) { if (o !== b && (x - o[0]) ** 2 + (y - o[1]) ** 2 + (z - o[2]) ** 2 < (o[3] * 0.98) ** 2) { inside = true; break; } }
      if (inside && Math.random() > 0.04) continue;
      a[i * 3] = x; a[i * 3 + 1] = y * 1.05; a[i * 3 + 2] = z; i++;
    }
    for (; i < COUNT; i++) { a[i * 3] = rand(-2, 2); a[i * 3 + 1] = rand(-1, 1); a[i * 3 + 2] = rand(-1, 1); }
    return a;
  },
  lattice() { // 3×3×3 rack of cube wireframes — infrastructure grid
    const a = new Float32Array(COUNT * 3), S = 1.32, h = 0.42;
    for (let i = 0; i < COUNT; i++) {
      const c = [((Math.random() * 3) | 0) - 1, ((Math.random() * 3) | 0) - 1, ((Math.random() * 3) | 0) - 1].map(v => v * S);
      const axis = (Math.random() * 3) | 0, p = [Math.random() < .5 ? -h : h, Math.random() < .5 ? -h : h, Math.random() < .5 ? -h : h];
      p[axis] = rand(-h, h);
      if (Math.random() < 0.08) { // inter-node "network links"
        const ax = (Math.random() * 3) | 0; p[0] = p[1] = p[2] = 0; p[ax] = rand(0, S);
      }
      a[i * 3] = c[0] + p[0]; a[i * 3 + 1] = c[1] + p[1]; a[i * 3 + 2] = c[2] + p[2];
    }
    return a;
  },
  helix() { // double helix — a pipeline / career timeline
    const a = new Float32Array(COUNT * 3), L = 7.5, R = 1.05, turns = 3.2;
    for (let i = 0; i < COUNT; i++) {
      const kind = Math.random();
      let u = Math.random(), x, y, z;
      if (kind < 0.8) {
        const ang = u * Math.PI * 2 * turns + (kind < 0.4 ? 0 : Math.PI), r = R + rand(-0.06, 0.06);
        x = (u - 0.5) * L; y = Math.cos(ang) * r; z = Math.sin(ang) * r;
      } else {
        u = Math.round(u * 46) / 46;
        const ang = u * Math.PI * 2 * turns, t = rand(-1, 1);
        x = (u - 0.5) * L; y = Math.cos(ang) * R * t; z = Math.sin(ang) * R * t;
      }
      a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
    }
    return tiltX(a, 0.35);
  },
  knot() {
    const a = new Float32Array(COUNT * 3), p = 2, q = 3, R = 1.25;
    for (let i = 0; i < COUNT; i++) {
      const u = Math.random() * Math.PI * 2 * p, qu = (q / p) * u, cs = Math.cos(qu);
      const r = 0.28 * Math.sqrt(Math.random());
      const t = Math.random() * Math.PI * 2, ph = Math.acos(rand(-1, 1));
      a[i * 3] = R * (2 + cs) * 0.5 * Math.cos(u) + r * Math.sin(ph) * Math.cos(t);
      a[i * 3 + 1] = R * (2 + cs) * 0.5 * Math.sin(u) + r * Math.sin(ph) * Math.sin(t);
      a[i * 3 + 2] = R * Math.sin(qu) * 0.5 + r * Math.cos(ph);
    }
    return a;
  },
  rings() { // gyroscope of three tilted rings + core
    const a = new Float32Array(COUNT * 3);
    const rots = [[0, 0], [1.1, 0.4], [-0.9, 1.2]];
    for (let i = 0; i < COUNT; i++) {
      let x, y, z;
      if (Math.random() < 0.12) { const R = 0.7 * Math.cbrt(Math.random()), u = rand(-1, 1), t = Math.random() * 6.283, s = Math.sqrt(1 - u * u); x = R * s * Math.cos(t); y = R * u; z = R * s * Math.sin(t); }
      else {
        const k = (Math.random() * 3) | 0, R = 2.0 + k * 0.45 + rand(-0.05, 0.05), t = Math.random() * 6.283;
        x = Math.cos(t) * R; y = rand(-0.04, 0.04); z = Math.sin(t) * R;
        const [rx, rz] = rots[k];
        let c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c];
        c = Math.cos(rz); s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c];
      }
      a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
    }
    return a;
  },
  galaxy() {
    const a = new Float32Array(COUNT * 3), arms = 4;
    for (let i = 0; i < COUNT; i++) {
      const r = Math.pow(Math.random(), 0.75) * 3.4, br = ((i % arms) / arms) * Math.PI * 2, sp = r * 1.15;
      const rr = () => Math.pow(Math.random(), 3) * (Math.random() < .5 ? 1 : -1) * 0.45 * (1 + r * 0.2);
      a[i * 3] = Math.cos(br + sp) * r + rr(); a[i * 3 + 1] = rr() * 0.5; a[i * 3 + 2] = Math.sin(br + sp) * r + rr();
    }
    return tiltX(a, 1.0);
  },
  gate() { // an arched doorway with light spilling out toward the viewer
    const a = new Float32Array(COUNT * 3), W = 2.3, H = 3.8, R = W / 2;
    for (let i = 0; i < COUNT; i++) {
      const r = Math.random();
      let x, y, z;
      if (r < 0.5) { // arched frame outline
        const s = Math.random();
        if (s < 0.3) { const th = Math.random() * Math.PI; x = Math.cos(th) * R; y = H / 2 - R + Math.sin(th) * R; }
        else if (s < 0.65) { x = -R; y = rand(-H / 2, H / 2 - R); }
        else { x = R; y = rand(-H / 2, H / 2 - R); }
        x += rand(-0.05, 0.05); y += rand(-0.05, 0.05); z = rand(-0.12, 0.12);
      } else if (r < 0.62) { // centre seam between the two doors
        x = rand(-0.03, 0.03); y = rand(-H / 2, H / 2 - 0.2); z = rand(-0.05, 0.05);
      } else { // light beams pouring out
        const t = Math.pow(Math.random(), 0.8);
        x = rand(-0.35, 0.35) * (1 + t * 3.2); y = rand(-H / 2, H / 2 - 0.4) * (1 + t * 0.5) - t * 0.6; z = t * 4.5;
      }
      a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
    }
    return a;
  },
  wave() {
    const a = new Float32Array(COUNT * 3), side = Math.ceil(Math.sqrt(COUNT)), W = 11;
    for (let i = 0; i < COUNT; i++) {
      const gx = (i % side) / side - 0.5, gz = Math.floor(i / side) / side - 0.5;
      const x = gx * W, z = gz * W;
      a[i * 3] = x; a[i * 3 + 1] = Math.sin(x * 0.9) * 0.35 + Math.cos(z * 1.1) * 0.35; a[i * 3 + 2] = z;
    }
    return tiltX(a, 0.42);
  },
};
const shapeCache = {};
const getShape = (n) => (shapeCache[n] ||= SHAPES[n]());

/* ---------- Particle system ---------- */
const pGeo = new THREE.BufferGeometry();
const start = getShape('sphere');
const aRand = new Float32Array(COUNT);
for (let i = 0; i < COUNT; i++) aRand[i] = Math.random();
pGeo.setAttribute('position', new THREE.BufferAttribute(start.slice(), 3));
pGeo.setAttribute('aFrom', new THREE.BufferAttribute(start.slice(), 3));
pGeo.setAttribute('aTo', new THREE.BufferAttribute(start.slice(), 3));
pGeo.setAttribute('aRand', new THREE.BufferAttribute(aRand, 1));

const pMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 }, uProgress: { value: 1 }, uSize: { value: mobile() ? 30 : 34 },
    uPR: { value: 1 }, uMouse: { value: new THREE.Vector3(99, 99, 99) }, uMouseK: { value: 0 },
    uOpacity: { value: 1 }, uHover: { value: 0 },
    uColA: { value: new THREE.Color('#22d3ee') }, uColB: { value: new THREE.Color('#8b7cf8') }, uColC: { value: new THREE.Color('#ff9f1c') },
  },
  vertexShader: /* glsl */`
    uniform float uTime, uProgress, uSize, uPR, uMouseK, uHover;
    uniform vec3 uMouse;
    attribute vec3 aFrom; attribute vec3 aTo; attribute float aRand;
    varying float vRand; varying float vAlpha;
    void main(){
      float t = smoothstep(aRand * 0.35, aRand * 0.35 + 0.65, uProgress);
      vec3 pos = mix(aFrom, aTo, t);
      float mid = sin(t * 3.14159);
      pos += normalize(pos + 0.0001) * mid * 0.9 * (aRand - 0.3);
      pos += vec3(sin(uTime * 0.7 + aRand * 31.0), cos(uTime * 0.6 + aRand * 17.0), sin(uTime * 0.5 + aRand * 11.0)) * (0.035 + uHover * 0.05);
      pos *= 1.0 + uHover * (0.05 + 0.04 * sin(uTime * 3.0 + aRand * 6.283));
      vec3 d = pos - uMouse;
      float dist = length(d);
      pos += normalize(d + 0.0001) * smoothstep(1.5, 0.0, dist) * 0.75 * uMouseK;
      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = min(uSize * (0.35 + aRand * 0.95) * (1.0 + uHover * 0.35) * uPR / -mv.z, 30.0 * uPR);
      vRand = aRand;
      vAlpha = smoothstep(22.0, 5.0, -mv.z) * smoothstep(0.6, 3.2, -mv.z) * (0.55 + 0.45 * smoothstep(1.5, 0.0, dist) * uMouseK + 0.45);
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 uColA, uColB, uColC; uniform float uOpacity;
    varying float vRand; varying float vAlpha;
    void main(){
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      if (d > 0.5) discard;
      float a = pow(1.0 - d * 2.0, 2.0);
      vec3 col = mix(uColA, uColB, smoothstep(0.15, 0.85, vRand));
      col = mix(col, uColC, step(0.975, vRand));
      gl_FragColor = vec4(col, a * vAlpha * uOpacity * 0.85);
    }`,
});
const points = new THREE.Points(pGeo, pMat);
points.frustumCulled = false;
world.add(points);

/* ---------- Starfield ---------- */
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const DOT = dotTexture();
const STARS = mobile() ? 700 : 1600;
const sGeo = new THREE.BufferGeometry(), sPos = new Float32Array(STARS * 3);
for (let i = 0; i < STARS; i++) {
  const r = 14 + Math.random() * 26, u = rand(-1, 1), t = Math.random() * 6.283, s = Math.sqrt(1 - u * u);
  sPos[i * 3] = r * s * Math.cos(t); sPos[i * 3 + 1] = r * u; sPos[i * 3 + 2] = r * s * Math.sin(t) - 6;
}
sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
const stars = new THREE.Points(sGeo, new THREE.PointsMaterial({ size: 0.12, map: DOT, transparent: true, depthWrite: false, opacity: .7, color: '#b8c4ff', blending: THREE.AdditiveBlending }));
scene.add(stars);

/* ---------- Orbiting AWS service nodes (hero) ---------- */
const SERVICES = [
  ['ROUTE 53', 'DNS routing & health checks for global traffic'],
  ['CLOUDFRONT', 'Edge CDN caching in front of the ALB'],
  ['ALB', 'Application Load Balancer across two AZs'],
  ['EKS', 'Managed Kubernetes — Helm, HPA & IRSA'],
  ['EC2 · ASG', 'Auto Scaling app tier in private subnets'],
  ['RDS', 'PostgreSQL Multi-AZ, KMS-encrypted'],
  ['S3', 'Terraform remote state, versioned & SSE-KMS'],
  ['CLOUDWATCH', 'Logs, metrics & alarms across the estate'],
  ['PROMETHEUS', 'Scrape jobs, recording & alerting rules'],
  ['GRAFANA', 'PromQL dashboards for infra & app health'],
  ['IAM', 'Least-privilege roles, OIDC for CI/CD'],
  ['ECR', 'Container registry with image scanning'],
  ['TERRAFORM', 'Reusable modules — 80% faster provisioning'],
  ['JENKINS', 'CI/CD — releases from weekly to daily'],
  ['DOCKER', 'Multi-stage builds for microservices'],
  ['ALERTMANAGER', 'Slack & email routing, deduplicated alerts'],
];
function labelTexture(text) {
  const dpr = 2, font = `600 ${22 * dpr}px JetBrains Mono, monospace`;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 44 * dpr, h = 44 * dpr;
  c.width = w; c.height = h;
  g.font = font;
  const r = h / 2;
  g.beginPath(); g.moveTo(r, 1); g.arcTo(w - 1, 1, w - 1, h - 1, r - 1); g.arcTo(w - 1, h - 1, 1, h - 1, r - 1); g.arcTo(1, h - 1, 1, 1, r - 1); g.arcTo(1, 1, w - 1, 1, r - 1); g.closePath();
  g.fillStyle = 'rgba(8,12,26,0.82)'; g.fill();
  g.lineWidth = 2 * dpr; g.strokeStyle = 'rgba(34,211,238,0.55)'; g.stroke();
  g.fillStyle = '#22d3ee'; g.beginPath(); g.arc(17 * dpr, h / 2, 4 * dpr, 0, 6.283); g.fill();
  g.fillStyle = '#e9edf9'; g.textBaseline = 'middle'; g.fillText(text, 28 * dpr, h / 2 + 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { tex: t, aspect: w / h };
}
const orbit = new THREE.Group();
world.add(orbit);
const RINGS = [
  { r: 3.35, tilt: [1.25, 0.15], speed: 0.10 },
  { r: 3.9, tilt: [1.75, -0.45], speed: -0.075 },
  { r: 4.45, tilt: [1.05, 0.65], speed: 0.06 },
];
const ringGroups = RINGS.map((cfg) => {
  const g = new THREE.Group();
  g.rotation.set(cfg.tilt[0], cfg.tilt[1], 0);
  const pts = [];
  for (let i = 0; i <= 128; i++) { const t = (i / 128) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * cfg.r, Math.sin(t) * cfg.r, 0)); }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#7c8cff', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(line);
  orbit.add(g); g.updateMatrix();
  return g;
});
const nodes = SERVICES.map(([name, desc], i) => {
  const { tex, aspect } = labelTexture(name);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, color: new THREE.Color(0.62, 0.66, 0.74) });
  const sp = new THREE.Sprite(mat);
  const hgt = 0.24;
  sp.scale.set(hgt * aspect, hgt, 1);
  sp.userData = { name, desc, ring: i % 3, angle: (i / SERVICES.length) * Math.PI * 2 * 3 + i * 0.4, base: new THREE.Vector2(hgt * aspect, hgt), hover: 0 };
  sp.renderOrder = 10;
  ringGroups[i % 3].add(sp);
  return sp;
});
// connection lines core → node
const linkPos = new Float32Array(nodes.length * 6);
const linkGeo = new THREE.BufferGeometry();
linkGeo.setAttribute('position', new THREE.BufferAttribute(linkPos, 3));
const linkMat = new THREE.LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false });
orbit.add(new THREE.LineSegments(linkGeo, linkMat));
// data packets travelling along links
const PACKETS = 40;
const pkGeo = new THREE.BufferGeometry(), pkPos = new Float32Array(PACKETS * 3);
pkGeo.setAttribute('position', new THREE.BufferAttribute(pkPos, 3));
const pkData = Array.from({ length: PACKETS }, () => ({ node: (Math.random() * nodes.length) | 0, t: Math.random(), v: 0.25 + Math.random() * 0.5, dir: Math.random() < 0.5 ? 1 : -1 }));
const pkMat = new THREE.PointsMaterial({ size: 0.14, map: DOT, color: '#ffb347', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
orbit.add(new THREE.Points(pkGeo, pkMat));
const nodeWorld = nodes.map(() => new THREE.Vector3());

/* ---------- Post-processing ---------- */
// Radial zoom blur + chromatic split, radiating from the particle core.
const ZoomBlurShader = {
  uniforms: { tDiffuse: { value: null }, uStrength: { value: 0 }, uCenter: { value: new THREE.Vector2(0.5, 0.5) } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uStrength; uniform vec2 uCenter; varying vec2 vUv;
    void main(){
      if (uStrength < 0.002) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
      vec2 dir = vUv - uCenter;
      vec4 acc = vec4(0.0); float tot = 0.0;
      for (int i = 0; i < 16; i++) {
        float t = float(i) / 15.0;
        float w = 1.0 - t * 0.75;
        acc += texture2D(tDiffuse, vUv - dir * t * uStrength) * w;
        tot += w;
      }
      vec4 col = acc / tot;
      float ca = uStrength * 0.06;
      col.r = mix(col.r, texture2D(tDiffuse, vUv - dir * ca).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, vUv + dir * ca).b, 0.6);
      gl_FragColor = col;
    }`,
};
// zoom state animated by GSAP (section pulses) and scroll (hero dive)
const zoom = { z: 0, fov: 0, blur: 0 };
const heroDive = { p: 0 };
const focus = { k: 0, node: null };
let zoomPass = null, sceneReady = false;
let composer = null, bloom = null;
function setupRenderer() {
  if (!renderer) return;
  const pr = Math.min(devicePixelRatio, mobile() ? 1.5 : 1.75);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);
  pMat.uniforms.uPR.value = pr;
  camera.aspect = innerWidth / innerHeight;
  camera.position.z = innerWidth < 700 ? 13 : 10;
  camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight); }
}
if (renderer) {
  renderer.setClearColor(0x000000, 0);
  setupRenderer();
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), mobile() ? 0.7 : 0.95, 0.55, 0.12);
  composer.addPass(bloom);
  zoomPass = new ShaderPass(ZoomBlurShader);
  zoomPass.enabled = !REDUCED;
  composer.addPass(zoomPass);
  composer.addPass(new OutputPass());
  setupRenderer();
}

/* ---------- Scene theming (dark = glowing additive, light = crisp ink) ---------- */
const SCENE_THEMES = {
  dark: { a: '#22d3ee', b: '#8b7cf8', c: '#ff9f1c', link: '#22d3ee', ring: '#7c8cff', pk: '#ffb347', blend: THREE.AdditiveBlending, bloom: 1, stars: 0.7, particles: 1 },
  light: { a: '#0e7490', b: '#5b21b6', c: '#c2410c', link: '#0e7490', ring: '#4f46e5', pk: '#c2410c', blend: THREE.NormalBlending, bloom: 0.18, stars: 0, particles: 1.5 },
};
const sceneTheme = { bloom: 1, particles: 1 };
function setSceneTheme(name, instant) {
  const th = SCENE_THEMES[name] || SCENE_THEMES.dark;
  const dur = instant || !gsap ? 0 : 0.9;
  const tweenColor = (col, hex) => {
    const to = new THREE.Color(hex);
    if (dur) gsap.to(col, { r: to.r, g: to.g, b: to.b, duration: dur, ease: 'power2.out' }); else col.copy(to);
  };
  tweenColor(pMat.uniforms.uColA.value, th.a);
  tweenColor(pMat.uniforms.uColB.value, th.b);
  tweenColor(pMat.uniforms.uColC.value, th.c);
  tweenColor(linkMat.color, th.link);
  tweenColor(pkMat.color, th.pk);
  ringGroups.forEach(g => tweenColor(g.children[0].material.color, th.ring));
  [pMat, linkMat, pkMat, ...ringGroups.map(g => g.children[0].material)].forEach((m) => { m.blending = th.blend; m.needsUpdate = true; });
  if (dur) {
    gsap.to(sceneTheme, { bloom: th.bloom, particles: th.particles, duration: dur });
    gsap.to(stars.material, { opacity: th.stars, duration: dur });
  } else { sceneTheme.bloom = th.bloom; sceneTheme.particles = th.particles; stars.material.opacity = th.stars; }
}

/* ---------- Morphing between shapes ---------- */
const morph = { v: 1 };
let currentShape = 'sphere';
function morphTo(name) {
  if (!SHAPES[name] || name === currentShape) return;
  currentShape = name;
  const from = pGeo.attributes.aFrom.array, to = pGeo.attributes.aTo.array, p = morph.v;
  for (let i = 0; i < COUNT; i++) {
    const t = smooth(aRand[i] * 0.35, aRand[i] * 0.35 + 0.65, p);
    const j = i * 3;
    from[j] += (to[j] - from[j]) * t; from[j + 1] += (to[j + 1] - from[j + 1]) * t; from[j + 2] += (to[j + 2] - from[j + 2]) * t;
  }
  to.set(getShape(name));
  pGeo.attributes.aFrom.needsUpdate = true;
  pGeo.attributes.aTo.needsUpdate = true;
  morph.v = 0;
  if (gsap && !REDUCED) { gsap.killTweensOf(morph); gsap.to(morph, { v: 1, duration: 2.4, ease: 'power2.inOut' }); }
  else morph.v = 1;
}
// target transform of the particle world, driven by active section
const target = { x: 2.35, y: 0.1, s: 1 };
const state = { x: 2.35, y: 0.1, s: 1, heroFade: 1, spin: 0 };

/* ---------- Pointer + raycasting ---------- */
const pointer = new THREE.Vector2(0, 0), pointerSmooth = new THREE.Vector2(0, 0);
let pointerActive = false;
const ray = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const hitPt = new THREE.Vector3();
const tip = $('#node-tip');
let hovered = null;
// hovering any interactive card/control "energises" the 3D particles
let uiHover = 0;
const HOVER_SEL = '.glass, .btn, .door-frame, .stat, .focus li, .marquee, .socials a, .contact-links a, .pill, .chip, .tags li, .job-stack span';
if (!TOUCH) document.addEventListener('pointerover', (e) => { uiHover = e.target.closest(HOVER_SEL) ? 1 : 0; });
addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  pointerActive = true;
  if (tip && !focus.node) { tip.style.transform = `translate(${e.clientX + 18}px, ${e.clientY + 18}px)`; }
}, { passive: true });
document.addEventListener('pointerleave', () => { pointerActive = false; });

/* ---------- Click a service node → camera zooms into it ---------- */
const cursorEl = $('.cursor'), cursorLabel = $('.cursor-label');
function zoomToNode(n) {
  focus.node = n; focus.leaving = false;
  tip.querySelector('strong').textContent = n.userData.name;
  tip.querySelector('span').textContent = n.userData.desc;
  tip.classList.add('show', 'pinned');
  document.body.classList.add('node-focus');
  if (gsap) { gsap.killTweensOf(focus); gsap.to(focus, { k: 1, duration: 1.6, ease: 'expo.inOut' }); } else focus.k = 1;
}
function zoomOut() {
  if (!focus.node || focus.leaving) return;
  focus.leaving = true;
  tip.classList.remove('show', 'pinned');
  document.body.classList.remove('node-focus');
  const done = () => { focus.node = null; focus.leaving = false; };
  if (gsap) { gsap.killTweensOf(focus); gsap.to(focus, { k: 0, duration: 1.3, ease: 'expo.inOut', onComplete: done }); } else { focus.k = 0; done(); }
}
document.addEventListener('click', (e) => {
  if (e.target.closest('a, button, input, textarea, label, form, .tagsphere')) return;
  if (hovered && state.heroFade > 0.5 && hovered !== focus.node) zoomToNode(hovered);
  else if (focus.node) zoomOut();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') zoomOut(); });
/* ---------- Render loop ---------- */
const clock = new THREE.Clock();
let scrollVel = 0, lastScroll = scrollY;
const tmpV = new THREE.Vector3(), tmpL = new THREE.Vector3(), tmpF = new THREE.Vector3(), tmpC = new THREE.Vector3();
function render() {
  requestAnimationFrame(render);
  if (!renderer || document.hidden || !innerWidth || !innerHeight) return;
  if (canvas.width === 0) setupRenderer();
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

  // scroll velocity
  const sv = scrollY - lastScroll; lastScroll = scrollY;
  scrollVel = lerp(scrollVel, clamp(sv, -80, 80), 0.1);

  // smooth targets
  const k = 1 - Math.pow(0.0016, dt);
  state.x = lerp(state.x, target.x, k * 0.9);
  state.y = lerp(state.y, target.y, k * 0.9);
  state.s = lerp(state.s, target.s, k * 0.9);
  world.position.set(state.x, state.y, 0);
  world.scale.setScalar(state.s);

  // ---- camera rig: parallax + hero dive + section dolly pulses + node focus
  pointerSmooth.lerp(pointer, 0.06);
  if (focus.node && scrollY > innerHeight * 0.25) zoomOut();
  const baseZ = innerWidth < 700 ? 13 : 10;
  const dp = heroDive.p;
  const dk = REDUCED ? 0 : Math.pow(Math.sin(clamp(dp, 0, 1) * Math.PI), 1.4) * (mobile() ? 0.65 : 1);
  let cx = pointerSmooth.x * 0.7 + world.position.x * dk, cy = pointerSmooth.y * 0.45 + world.position.y * dk;
  let cz = baseZ + zoom.z - 7.6 * dk;
  let lx = world.position.x * dk, ly = world.position.y * dk, lz = 0;
  const fk = focus.k;
  if (focus.node && fk > 0.0005) {
    focus.node.getWorldPosition(tmpF);
    cx = lerp(cx, tmpF.x * 1.04, fk); cy = lerp(cy, tmpF.y * 1.04, fk); cz = lerp(cz, tmpF.z + 2.4, fk);
    lx = lerp(lx, tmpF.x, fk); ly = lerp(ly, tmpF.y, fk); lz = lerp(lz, tmpF.z, fk);
  }
  camera.position.set(cx, cy, cz);
  camera.lookAt(lx, ly, lz);
  camera.fov = 42 + zoom.fov - fk * 8 + dk * 14 + Math.min(Math.abs(scrollVel) * 0.16, 12);
  camera.updateProjectionMatrix();

  const hv = pMat.uniforms.uHover.value = lerp(pMat.uniforms.uHover.value, uiHover, 0.06);
  state.spin += dt * (0.09 + Math.abs(scrollVel) * 0.004 + hv * 0.25);
  points.rotation.y = state.spin;
  points.rotation.x = Math.sin(t * 0.15) * 0.15 + scrollVel * 0.0015;
  stars.rotation.y = t * 0.008;
  stars.rotation.x = scrollY * 0.00005;

  // uniforms
  pMat.uniforms.uTime.value = t;
  pMat.uniforms.uProgress.value = morph.v;
  // phones: particles sit quieter behind text so copy stays readable
  pMat.uniforms.uOpacity.value = lerp(pMat.uniforms.uOpacity.value, (mobile() ? (scrollY > innerHeight * 0.6 ? 0.45 : 0.7) : 1) * sceneTheme.particles, 0.05);

  // mouse → local particle space
  ray.setFromCamera(pointer, camera);
  if (pointerActive && !TOUCH && ray.ray.intersectPlane(plane, hitPt)) {
    tmpL.copy(hitPt); points.worldToLocal(tmpL);
    pMat.uniforms.uMouse.value.copy(tmpL);
    pMat.uniforms.uMouseK.value = lerp(pMat.uniforms.uMouseK.value, 1, 0.08);
  } else pMat.uniforms.uMouseK.value = lerp(pMat.uniforms.uMouseK.value, 0, 0.08);

  // hero orbit
  const fade = state.heroFade = lerp(state.heroFade, clamp(1 - scrollY / (innerHeight * 0.7), 0, 1), 0.12);
  orbit.visible = fade > 0.01;
  if (orbit.visible) {
    orbit.rotation.y = Math.sin(t * 0.1) * 0.2;
    orbit.scale.setScalar(0.85 + fade * 0.15);
    nodes.forEach((n, i) => {
      const u = n.userData, cfg = RINGS[u.ring];
      const isFocus = focus.node === n;
      if (hovered !== n && !isFocus) u.angle += dt * cfg.speed * (1 - fk * 0.9);
      n.position.set(Math.cos(u.angle) * cfg.r, Math.sin(u.angle) * cfg.r, 0);
      u.hover = lerp(u.hover, hovered === n || isFocus ? 1 : 0, 0.15);
      const sc = 1 + u.hover * 0.35 - (isFocus ? fk * 0.45 : 0);
      n.scale.set(u.base.x * sc, u.base.y * sc, 1);
      n.material.opacity = fade * (0.75 + u.hover * 0.25) * (isFocus ? 1 : 1 - fk * 0.75);
      n.visible = !mobile(); // labels would sit on top of the hero text on phones
      // link endpoints in orbit space
      tmpV.copy(n.position).applyMatrix4(ringGroups[u.ring].matrix);
      nodeWorld[i].copy(tmpV);
      linkPos.set([0, 0, 0, tmpV.x, tmpV.y, tmpV.z], i * 6);
    });
    linkGeo.attributes.position.needsUpdate = true;
    linkMat.opacity = 0.13 * fade;
    ringGroups.forEach(g => (g.children[0].material.opacity = 0.16 * fade));
    pkData.forEach((p, i) => {
      p.t += dt * p.v * 0.5;
      if (p.t > 1) { p.t = 0; p.node = (Math.random() * nodes.length) | 0; p.dir = Math.random() < 0.5 ? 1 : -1; }
      const tt = p.dir > 0 ? p.t : 1 - p.t, e = nodeWorld[p.node];
      pkPos[i * 3] = e.x * tt; pkPos[i * 3 + 1] = e.y * tt; pkPos[i * 3 + 2] = e.z * tt;
    });
    pkGeo.attributes.position.needsUpdate = true;
    pkMat.opacity = fade;

    // hover detection on nodes
    if (!TOUCH && pointerActive && fade > 0.5) {
      const hits = ray.intersectObjects(nodes, false);
      const h = hits.length ? hits[0].object : null;
      if (h !== hovered) {
        hovered = h;
        document.body.classList.toggle('node-hover', !!h);
        if (cursorEl) { cursorEl.classList.toggle('label', !!h); cursorLabel.textContent = h ? (h === focus.node ? 'Back' : 'Zoom') : ''; }
        if (!focus.node) {
          if (h && tip) { tip.querySelector('strong').textContent = h.userData.name; tip.querySelector('span').textContent = h.userData.desc; }
          tip && tip.classList.toggle('show', !!h);
        }
      }
    } else if (hovered) {
      hovered = null; document.body.classList.remove('node-hover');
      if (cursorEl) { cursorEl.classList.remove('label'); cursorLabel.textContent = ''; }
      if (!focus.node) tip && tip.classList.remove('show');
    }
    // pin the tooltip beside the focused node on screen
    if (focus.node && tip) {
      focus.node.getWorldPosition(tmpC).project(camera);
      const sx = (tmpC.x * 0.5 + 0.5) * innerWidth, sy = (-tmpC.y * 0.5 + 0.5) * innerHeight;
      tip.style.transform = `translate(${Math.min(sx + 40, innerWidth - 260)}px, ${sy - 20}px)`;
    }
  }

  if (bloom) bloom.strength = (mobile() ? 0.55 : 0.95) * (1 - dk * 0.45) * sceneTheme.bloom;
  // radial zoom blur from the particle core (desktop only — keeps text crisp on phones)
  if (zoomPass) zoomPass.enabled = !REDUCED && !mobile();
  if (zoomPass && zoomPass.enabled) {
    tmpC.copy(world.position).project(camera);
    zoomPass.uniforms.uCenter.value.set(clamp(tmpC.x * 0.5 + 0.5, 0, 1), clamp(tmpC.y * 0.5 + 0.5, 0, 1));
    zoomPass.uniforms.uStrength.value = zoom.blur + dk * 0.26 + Math.sin(fk * Math.PI) * 0.22 + Math.min(Math.abs(scrollVel) * 0.0025, 0.1);
  }

  if (composer) composer.render(); else renderer.render(scene, camera);
}

/* =========================================================
   3. UI — cursor, magnetic, tilt, nav
   ========================================================= */
function initCursor() {
  if (TOUCH) return;
  const cur = $('.cursor'), dot = $('.cursor-dot'), ring = $('.cursor-ring'), label = $('.cursor-label');
  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y;
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; }, { passive: true });
  (function loop() {
    rx = lerp(rx, x, 0.18); ry = lerp(ry, y, 0.18);
    dot.style.transform = `translate(${x}px, ${y}px)`;
    ring.style.transform = `translate(${rx}px, ${ry}px)`;
    requestAnimationFrame(loop);
  })();
  document.addEventListener('pointerover', (e) => {
    const lab = e.target.closest('[data-cursor]');
    const hov = e.target.closest('a, button, input, textarea, label, [data-tilt]');
    cur.classList.toggle('label', !!lab);
    label.textContent = lab ? lab.dataset.cursor : '';
    cur.classList.toggle('hover', !!hov && !lab);
  });
  document.addEventListener('mouseleave', () => cur.classList.add('hidden'));
  document.addEventListener('mouseenter', () => cur.classList.remove('hidden'));
}

function initMagnetic() {
  if (TOUCH || REDUCED) return;
  $$('[data-magnetic]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      el.style.transform = `translate(${dx * 0.25}px, ${dy * 0.3}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

function initTilt() {
  // glow-follow on every glass panel
  $$('.glass').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });
  });
  if (TOUCH || REDUCED) return;
  $$('[data-tilt]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      el.style.transition = 'transform .12s linear';
      el.style.transform = `perspective(900px) rotateX(${-py * 8}deg) rotateY(${px * 10}deg) translateZ(0)`;
      el.style.setProperty('--hx', `${(px + 0.5) * 100}%`);
      el.style.setProperty('--hy', `${(py + 0.5) * 100}%`);
    });
    el.addEventListener('pointerleave', () => { el.style.transition = ''; el.style.transform = ''; });
  });
}

function initNav() {
  const nav = $('.nav'), bar = $('.progress span');
  const onScroll = () => {
    nav.classList.toggle('scrolled', scrollY > 40);
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const btn = $('.menu-btn'), menu = $('.mobile-menu');
  const close = () => { document.body.classList.remove('menu-open'); btn.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-hidden', 'true'); };
  btn.addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    btn.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-hidden', String(!open));
  });
  $$('a', menu).forEach(a => a.addEventListener('click', close));

  // section dots
  const dots = $('.dots');
  $$('main > .section').forEach((s) => {
    const a = document.createElement('a'); a.href = '#' + s.id; a.setAttribute('aria-label', s.dataset.name);
    a.innerHTML = `<span>${s.dataset.name}</span>`; dots.appendChild(a);
  });

  // clock
  const clock = $('#clock');
  const fmt = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
  const tick = () => { clock.textContent = 'IST ' + fmt.format(new Date()); };
  tick(); setInterval(tick, 15000);
}

/* active section → scene + nav + HUD */
const sections = $$('main > .section');
let lastActive = null;
function activate(sec) {
  const i = sections.indexOf(sec);
  // dolly-zoom pulse on every section change (the hero → about change uses the scroll dive instead)
  if (sceneReady && gsap && !REDUCED && lastActive && lastActive !== sec && i > 1) {
    gsap.killTweensOf(zoom);
    gsap.timeline()
      .to(zoom, { z: 3.2, fov: -9, blur: 0.28, duration: 0.55, ease: 'power2.in' })
      .to(zoom, { z: 0, fov: 0, blur: 0, duration: 1.6, ease: 'expo.out' });
  }
  lastActive = sec;
  morphTo(sec.dataset.shape);
  const m = mobile();
  target.x = m ? 0 : parseFloat(sec.dataset.x || 0);
  target.y = m ? (sec.id === 'home' ? 2.3 : 0) : parseFloat(sec.dataset.y || 0);
  target.s = (m ? 0.8 : 1) * parseFloat(sec.dataset.s || 1);
  $('#secNo').textContent = String(i + 1).padStart(2, '0');
  $('#secName').textContent = sec.dataset.name;
  $$('.dots a').forEach((a, j) => a.classList.toggle('active', j === i));
  $$('.nav-links a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + sec.id));
}

/* =========================================================
   4. CONTENT INTERACTIONS
   ========================================================= */
function initRoles() {
  const el = $('#roleText'); if (!el) return;
  const roles = ['automated cloud platforms', 'Terraform infrastructure', 'Kubernetes on Amazon EKS', 'CI/CD that ships daily', 'observability with Grafana', 'secure AWS architectures'];
  let r = 0, c = roles[0].length, del = true;
  if (REDUCED) return;
  const step = () => {
    const word = roles[r];
    if (del) { c--; if (c <= 0) { del = false; r = (r + 1) % roles.length; } }
    else { c++; if (c >= roles[r].length) { del = true; el.textContent = roles[r]; return setTimeout(step, 2200); } }
    el.textContent = (del ? word : roles[r]).slice(0, Math.max(c, 0));
    setTimeout(step, del ? 28 : 55);
  };
  setTimeout(step, 3200);
}

function initTagSphere() {
  const box = $('#tagsphere'); if (!box) return;
  const tags = ['AWS', 'Terraform', 'Kubernetes', 'Amazon EKS', 'Docker', 'Helm', 'Prometheus', 'Grafana', 'Jenkins', 'GitHub Actions', 'Python', 'Java', 'Bash', 'EC2', 'S3', 'Lambda', 'RDS', 'ECR', 'Auto Scaling', 'SNS', 'CloudWatch', 'VPC', 'Route 53', 'ALB / NLB', 'NAT Gateway', 'CloudFront', 'Direct Connect', 'IAM', 'KMS', 'Secrets Manager', 'WAF', 'Shield', 'GuardDuty', 'Security Hub', 'CloudTrail', 'AWS Config', 'CloudFormation', 'Ansible', 'Dynatrace', 'Alertmanager', 'PromQL', 'Node Exporter', 'Git', 'GitLab', 'CodePipeline', 'MySQL', 'PostgreSQL', 'Linux', 'GitOps', 'SRE', 'Argo CD', 'NGINX Ingress', 'ELK'];
  const key = new Set(['AWS', 'Terraform', 'Kubernetes', 'Prometheus', 'Grafana', 'Jenkins', 'Docker', 'Amazon EKS']);
  const n = tags.length;
  const items = tags.map((t, i) => {
    const s = document.createElement('span'); s.textContent = t; if (key.has(t)) s.classList.add('hl');
    box.appendChild(s);
    const k = i + 0.5, phi = Math.acos(1 - 2 * k / n), th = Math.PI * (1 + Math.sqrt(5)) * k;
    return { el: s, x: Math.cos(th) * Math.sin(phi), y: Math.sin(th) * Math.sin(phi), z: Math.cos(phi), w: 0 };
  });
  let zoomR = 0.4, ax = 0.0018, ay = 0.0032, drag = false, lx = 0, ly = 0, visible = false, hover = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(box);
  box.addEventListener('pointerenter', () => (hover = true));
  box.addEventListener('pointerleave', () => { hover = false; drag = false; });
  box.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; });
  addEventListener('pointerup', () => (drag = false));
  box.addEventListener('pointermove', (e) => {
    if (drag) { ay = (e.clientX - lx) * 0.0009; ax = -(e.clientY - ly) * 0.0009; lx = e.clientX; ly = e.clientY; }
    else if (!TOUCH) { const r = box.getBoundingClientRect(); ay = ((e.clientX - r.left) / r.width - 0.5) * 0.012; ax = -((e.clientY - r.top) / r.height - 0.5) * 0.012; }
  });
  const loop = () => {
    requestAnimationFrame(loop);
    if (!visible) return;
    zoomR = lerp(zoomR, hover || drag ? 0.47 : 0.4, 0.08); // sphere zooms toward you on hover
    const R = box.clientWidth * zoomR;
    if (!hover && !drag) { ax = lerp(ax, 0.0016, 0.02); ay = lerp(ay, 0.0028, 0.02); }
    const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay);
    for (const it of items) {
      let { x, y, z } = it;
      let y1 = y * cx - z * sx, z1 = y * sx + z * cx;
      let x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
      it.x = x2; it.y = y1; it.z = z2;
      const sc = 0.62 + (z2 + 1) * 0.3, op = 0.18 + (z2 + 1) * 0.41;
      it.el.style.transform = `translate(-50%,-50%) translate3d(${x2 * R}px, ${y1 * R}px, 0) scale(${sc})`;
      it.el.style.opacity = op.toFixed(2);
      it.el.style.zIndex = String(Math.round((z2 + 1) * 100));
    }
  };
  loop();
}

/* ---------- Hover interactions ---------- */
// Rolling text: a second copy slides up from below on hover
function initRollText() {
  $$('.nav-links a, .btn > span, .contact-links a, .footer a').forEach((el) => {
    const text = el.textContent;
    el.textContent = '';
    const roll = document.createElement('span'); roll.className = 'roll';
    const a = document.createElement('span'); a.textContent = text;
    const b = document.createElement('span'); b.textContent = text; b.setAttribute('aria-hidden', 'true');
    roll.append(a, b); el.appendChild(roll);
  });
}

// Hero name: letters ripple upward around the hovered letter
function initHeroHover() {
  if (TOUCH || REDUCED || !gsap) return;
  $$('.hero-name .split').forEach((line) => {
    const chars = $$('.char', line);
    chars.forEach((c, i) => c.addEventListener('pointerenter', () => {
      if (!$('.hero-name').classList.contains('intro-done')) return;
      chars.forEach((o, j) => {
        const d = Math.abs(i - j);
        if (d > 3) return;
        gsap.to(o, {
          yPercent: -(26 - d * 7), rotate: (j - i) * 4, scale: d === 0 ? 1.08 : 1, duration: 0.28, ease: 'power3.out', overwrite: 'auto',
          onComplete: () => gsap.to(o, { yPercent: 0, rotate: 0, scale: 1, duration: 1, ease: 'elastic.out(1, 0.35)' }),
        });
      });
    }));
  });
}

// Skills: category cards → chips, linked to the 3D tag sphere
function initSkillLinks() {
  const sphere = $('#tagsphere'); if (!sphere) return;
  const tags = $$('span', sphere);
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const match = (t) => {
    const n = norm(t);
    return tags.filter((g) => { const m = norm(g.textContent); return m === n || (n.length > 2 && m.length > 2 && (m.includes(n) || n.includes(m))); });
  };
  $$('.cat').forEach((cat) => {
    const p = $('p', cat);
    const items = p.textContent.split('·').map(s => s.trim()).filter(Boolean);
    p.textContent = ''; p.classList.add('chips');
    const all = new Set();
    items.forEach((t) => {
      const ch = document.createElement('span'); ch.className = 'chip'; ch.textContent = t; p.appendChild(ch);
      const m = match(t); m.forEach(g => all.add(g));
      ch.addEventListener('pointerenter', () => m.forEach(g => g.classList.add('hit')));
      ch.addEventListener('pointerleave', () => m.forEach(g => g.classList.remove('hit')));
    });
    if (TOUCH) return;
    cat.addEventListener('pointerenter', () => { sphere.classList.add('focusing'); all.forEach(g => g.classList.add('focus')); });
    cat.addEventListener('pointerleave', () => { sphere.classList.remove('focusing'); tags.forEach(g => g.classList.remove('focus', 'hit')); });
  });
}

// Code blocks: one span per line so each line highlights on hover
function initCodeLines() {
  $$('pre.code').forEach((pre) => {
    pre.innerHTML = pre.innerHTML.split('\n').map(l => `<span class="ln">${l || ' '}</span>`).join('');
  });
}

/* ---------- Résumé: full-screen double doors swing open ---------- */
function initDoors() {
  const ov = $('#doorOverlay'); if (!ov) return;
  const room = $('.dv-room', ov), dv = $('.dv-doors', ov), [dl, dr] = $$('.dv-doors .door', ov);
  const seam = $('.dv-seam', ov), light = $('.dv-light', ov), rays = $('.dv-rays', ov), handles = $$('.dv-doors .door-handle', ov);
  const closeBtn = $('.dv-close', ov);
  let isOpen = false, lastFocus = null, tl = null;

  const finishClose = () => {
    ov.hidden = true;
    document.documentElement.classList.remove('door-open');
    document.body.classList.remove('door-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };

  if (gsap && !REDUCED) {
    tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.inOut' }, onReverseComplete: finishClose })
      .fromTo(ov, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power1.out' })
      .fromTo(dv, { scale: 0.78 }, { scale: 1, duration: 0.7, ease: 'expo.out' }, 0)          // doors rush toward you
      .fromTo([dl, dr], { rotateY: 0 }, { rotateY: 0, duration: 0.01 }, 0)
      .fromTo(seam, { scaleY: 0, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.3)  // light leaks through the seam
      .to(handles, { rotate: -38, duration: 0.25, ease: 'power2.in' }, 0.6)                    // handles turn
      .addLabel('swing', 0.85)
      .to(dl, { rotateY: 108, duration: 1.5 }, 'swing')                                        // doors swing inward
      .to(dr, { rotateY: -108, duration: 1.5 }, 'swing')
      .to(dv, { scale: 1.45, duration: 1.5 }, 'swing')                                         // camera walks through
      .to(seam, { opacity: 0, duration: 0.3 }, 'swing')
      .fromTo(light, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1.5, duration: 0.9, ease: 'power2.out' }, 'swing')
      .to(light, { opacity: 0, duration: 1.1, ease: 'power2.inOut' }, 'swing+=0.8')
      .fromTo(rays, { opacity: 0, scale: 0.5, rotate: -12 }, { opacity: 1, scale: 1.4, rotate: 8, duration: 1.4, ease: 'power2.out' }, 'swing')
      .to(rays, { opacity: 0, duration: 0.7 }, 'swing+=1.05')
      .fromTo(room, { opacity: 0, scale: 0.8, y: 40, filter: 'blur(14px)' }, { opacity: 1, scale: 1, y: 0, filter: 'blur(0px)', duration: 1.2, ease: 'expo.out' }, 'swing+=0.45')
      .fromTo('.resume-doc > *', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.06, ease: 'power3.out' }, 'swing+=0.75')
      .fromTo(closeBtn, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.5 }, 'swing+=1');
  }

  const open = () => {
    if (isOpen) return;
    isOpen = true; lastFocus = document.activeElement;
    zoomOut();
    ov.hidden = false; room.scrollTop = 0;
    document.documentElement.classList.add('door-open');
    document.body.classList.add('door-open');
    if (tl) { tl.timeScale(1).play(0); } else { ov.style.opacity = 1; }
    setTimeout(() => closeBtn.focus({ preventScroll: true }), tl ? 1600 : 0);
  };
  const close = () => {
    if (!isOpen) return;
    isOpen = false;
    if (tl) tl.timeScale(1.7).reverse(); else finishClose();
  };

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-door]');
    if (trigger) { e.preventDefault(); document.body.classList.remove('menu-open'); open(); }
  });
  closeBtn.addEventListener('click', close);
  addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') { // keep keyboard focus inside the dialog
      const f = $$('a[href], button:not([disabled])', ov).filter(el => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  // deep link: saivinodportfolio.site/#resume-open opens the door straight away
  if (location.hash === '#resume-open') setTimeout(open, 600);
}

/* ---------- Theme switch with circular reveal ---------- */
function initTheme() {
  const root = document.documentElement, btn = $('.theme-btn'), meta = $('meta[name="theme-color"]');
  const apply = (t) => {
    root.dataset.theme = t;
    try { localStorage.setItem('theme', t); } catch (e) { /* storage blocked — theme still applies */ }
    if (meta) meta.setAttribute('content', t === 'light' ? '#f3f5fb' : '#04050a');
    btn.setAttribute('aria-label', t === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
    btn.setAttribute('aria-pressed', String(t === 'light'));
    setSceneTheme(t);
  };
  setSceneTheme(root.dataset.theme || 'dark', true);
  btn.setAttribute('aria-pressed', String(root.dataset.theme === 'light'));
  btn.addEventListener('click', (e) => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    const r = btn.getBoundingClientRect();
    const x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    btn.classList.remove('spin'); void btn.offsetWidth; btn.classList.add('spin');
    if (!document.startViewTransition || REDUCED) {
      // fallback: cross-fade colours
      root.classList.add('theme-anim'); apply(next);
      setTimeout(() => root.classList.remove('theme-anim'), 700);
      return;
    }
    root.classList.add('vt-run');
    const vt = document.startViewTransition(() => apply(next));
    vt.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 950, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {});
    vt.finished.finally(() => root.classList.remove('vt-run'));
  });
}

function initPipeline() {
  const steps = $$('#pipeline li'), status = $('#pipeStatus'); if (!steps.length) return;
  let i = -1, visible = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.2 }).observe($('#pipeline'));
  setInterval(() => {
    if (!visible) return;
    i++;
    if (i > steps.length + 2) { i = -1; steps.forEach(s => s.className = ''); status.textContent = 'idle'; return; }
    steps.forEach((s, j) => { s.className = j < i ? 'done' : j === i ? 'run' : ''; });
    status.textContent = i < steps.length ? `running · ${steps[i].textContent.replace(/^\d+/, '').trim()}` : '✓ deployed · health check passed';
  }, 750);
}

function initCerts() {
  const btns = $$('.filters button'), cards = $$('.cert');
  btns.forEach((b) => b.addEventListener('click', () => {
    btns.forEach(x => x.classList.toggle('active', x === b));
    const f = b.dataset.filter;
    cards.forEach(c => c.classList.toggle('out', f !== 'all' && c.dataset.issuer !== f));
  }));
}

function initContact() {
  const email = 'saivinodkotipalli2003@gmail.com';
  const copyBtn = $('.email-copy'), state = $('#copyState');
  copyBtn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(email); state.textContent = 'copied ✓'; }
    catch { location.href = 'mailto:' + email; }
    setTimeout(() => (state.textContent = 'copy ⧉'), 2000);
  });
  const form = $('#contactForm'), note = $('#formNote'), submit = $('button[type="submit"]', form);
  const setNote = (text, cls) => { note.textContent = text; note.className = `form-note mono ${cls || ''}`; };
  const mailtoFallback = (d) => {
    const name = `${d.first} ${d.last || ''}`.trim();
    const subject = `Opportunity Inquiry – ${name}`;
    const body = `Hello Saivinod,\n\n${d.message}\n\nBest regards,\n${name}\n${d.email}`;
    location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.classList.contains('sending')) return;
    let ok = true;
    $$('[required]', form).forEach((f) => {
      const bad = f.type === 'checkbox' ? !f.checked : !f.value.trim() || (f.type === 'email' && !/^\S+@\S+\.\S+$/.test(f.value));
      f.classList.toggle('invalid', bad); if (bad) ok = false;
    });
    if (!ok) { setNote('Please complete the required fields.', 'err'); return; }
    const d = Object.fromEntries(new FormData(form));
    d.consent = form.consent.checked;

    form.classList.add('sending'); submit.disabled = true;
    setNote('Sending your message…');
    try {
      const r = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      const out = await r.json().catch(() => ({}));
      if (r.ok && out.ok) {
        form.reset();
        form.classList.add('sent');
        setNote(`✓ Sent! ${out.autoReplied === false ? "I'll reply soon." : 'A confirmation is on its way to your inbox.'}`, 'okk');
        setTimeout(() => form.classList.remove('sent'), 4000);
      } else if (r.status === 422 && out.errors) {
        Object.keys(out.errors).forEach((k) => form[k] && form[k].classList.add('invalid'));
        setNote(Object.values(out.errors)[0], 'err');
      } else if (r.status === 429) {
        setNote(out.error || 'Too many messages — please try again later.', 'err');
      } else {
        throw new Error(out.error || `HTTP ${r.status}`);
      }
    } catch (err) {
      // endpoint unavailable (e.g. local static preview) → open the visitor's email app instead
      setNote('Could not send from here — opening your email app instead…', 'err');
      mailtoFallback(d);
    } finally {
      form.classList.remove('sending'); submit.disabled = false;
    }
  });
}

/* =========================================================
   5. GSAP SCROLL CHOREOGRAPHY
   ========================================================= */
function splitHero() {
  $$('.hero-name .split').forEach((el) => {
    el.innerHTML = [...el.textContent].map(ch => `<span class="char">${ch}</span>`).join('');
  });
}
function splitWords() {
  $$('[data-split]').forEach((el) => {
    const walk = (node) => {
      [...node.childNodes].forEach((ch) => {
        if (ch.nodeType === 3) {
          const frag = document.createDocumentFragment();
          ch.textContent.split(/(\s+)/).forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(' ')); return; }
            const o = document.createElement('span'); o.className = 'word';
            const i = document.createElement('span'); i.textContent = w; o.appendChild(i); frag.appendChild(o);
          });
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1) walk(ch);
      });
    };
    walk(el);
  });
}
function countUp(el) {
  const end = parseFloat(el.dataset.count), dec = parseInt(el.dataset.dec || '0', 10);
  if (!gsap || REDUCED) { el.textContent = end.toFixed(dec); return; }
  const o = { v: 0 };
  gsap.to(o, { v: end, duration: 1.8, ease: 'power3.out', onUpdate: () => (el.textContent = o.v.toFixed(dec)) });
}

function setupScroll() {
  if (!gsap || !ST) {
    // graceful fallback: IntersectionObserver for sections + counters
    const io = new IntersectionObserver((es) => es.forEach(e => e.isIntersecting && activate(e.target)), { rootMargin: '-45% 0px -45% 0px' });
    sections.forEach(s => io.observe(s));
    $$('[data-count]').forEach(countUp);
    return;
  }

  // 1) Pinned horizontal projects (desktop) — created first so later triggers account for pin spacing
  const mm = gsap.matchMedia();
  mm.add('(min-width: 1024px) and (min-height: 700px)', () => {
    const sec = $('#projects'), track = $('.proj-track'), cards = $$('.proj', track);
    sec.classList.add('pinned');
    const dist = () => Math.max(0, track.scrollWidth - innerWidth);
    const tw = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: {
        trigger: sec, pin: true, scrub: 0.8, start: 'top top', end: () => '+=' + dist(), invalidateOnRefresh: true, anticipatePin: 1,
        onUpdate: (self) => {
          $('.pp-bar span').style.transform = `scaleX(${0.2 + self.progress * 0.8})`;
          $('#projIdx').textContent = String(Math.min(cards.length, Math.floor(self.progress * cards.length) + 1)).padStart(2, '0');
          state.spin += self.getVelocity() * 0.00002;
        },
      },
    });
    cards.forEach((c) => {
      gsap.fromTo(c.querySelectorAll('.proj-info > *, .proj-viz > *'), { opacity: 0, y: 30 }, {
        opacity: 1, y: 0, stagger: 0.05, duration: 0.8, ease: 'power3.out',
        scrollTrigger: { trigger: c, containerAnimation: tw, start: 'left 85%', toggleActions: 'play none none reverse' },
      });
      if (REDUCED) return;
      // focus zoom: each card zooms up to full size at the centre of the screen, then recedes
      gsap.fromTo(c, { scale: 0.82, opacity: 0.45, rotateY: -8 }, {
        scale: 1, opacity: 1, rotateY: 0, ease: 'none', transformPerspective: 1400,
        scrollTrigger: { trigger: c, containerAnimation: tw, start: 'left right', end: 'center center', scrub: true },
      });
      gsap.fromTo(c, { scale: 1, opacity: 1, rotateY: 0 }, {
        scale: 0.82, opacity: 0.45, rotateY: 8, ease: 'none', transformPerspective: 1400, immediateRender: false,
        scrollTrigger: { trigger: c, containerAnimation: tw, start: 'center center', end: 'right left', scrub: true },
      });
    });
    return () => sec.classList.remove('pinned');
  });

  // 2) Section → 3D scene
  sections.forEach((s) => ST.create({ trigger: s, start: 'top 55%', end: 'bottom 55%', onToggle: (self) => self.isActive && activate(s) }));

  // 3) Word-split headings
  $$('[data-split]').forEach((h) => {
    gsap.fromTo(h.querySelectorAll('.word > span'), { yPercent: 110, rotate: 4 }, { yPercent: 0, rotate: 0, duration: 1.1, ease: 'expo.out', stagger: 0.04, scrollTrigger: { trigger: h, start: 'top 85%' } });
  });

  // 4) Generic reveals
  ST.batch('[data-reveal]', {
    start: 'top 88%',
    // phones skip the blur so text is never smeared mid-scroll
    onEnter: (els) => gsap.fromTo(els, { opacity: 0, y: mobile() ? 24 : 50, scale: mobile() ? 0.97 : 0.9, filter: mobile() ? 'none' : 'blur(8px)' }, { opacity: 1, y: 0, scale: 1, filter: mobile() ? 'none' : 'blur(0px)', duration: mobile() ? 0.7 : 1.1, ease: 'power3.out', stagger: 0.08, overwrite: true, clearProps: 'transform,filter' }),
  });
  gsap.set('[data-reveal]', { opacity: 0 });

  // 5) Counters (outside hero; hero counters run after intro)
  $$('[data-count]').forEach((el) => {
    if (el.closest('.hero')) return;
    ST.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => countUp(el) });
  });

  // 6) Timeline fill
  gsap.to('.tl-line span', { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.timeline', start: 'top 70%', end: 'bottom 60%', scrub: true } });
  gsap.fromTo('.job-list li', { opacity: 0, x: -20 }, { opacity: 1, x: 0, stagger: 0.06, duration: 0.7, ease: 'power2.out', clearProps: 'transform', scrollTrigger: { trigger: '.job-list', start: 'top 80%' } });

  // 7) ZOOM CHOREOGRAPHY
  // 3D camera dives into the hero sphere while the hero scrolls away
  ST.create({ trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true, onUpdate: (s) => { heroDive.p = s.progress; }, onLeave: () => { heroDive.p = 1; }, onLeaveBack: () => { heroDive.p = 0; } });

  if (!REDUCED) {
    // hero text flies past the camera (zoom-through)
    // phones: a gentle zoom that stays inside the screen width
    const mHero = mobile();
    gsap.fromTo('.hero-wrap', { scale: 1, opacity: 1, yPercent: 0 }, { scale: mHero ? 1.06 : 1.45, opacity: 0, yPercent: mHero ? -3 : -6, ease: 'power1.in', transformOrigin: mHero ? '50% 30%' : '25% 45%', scrollTrigger: { trigger: '.hero', start: 'top top', end: '85% top', scrub: true } });
    gsap.fromTo('.scroll-cue, .hero-hint', { scale: 1 }, { scale: 0.6, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: '30% top', scrub: true } });

    // marquee zooms up as it crosses the screen
    gsap.fromTo('.marquee', { xPercent: 0, scale: 0.9 }, { xPercent: mHero ? 0 : -6, scale: mHero ? 1 : 1.14, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: true } });

    // every section zooms in as it arrives and zooms back out as it leaves
    sections.forEach((s) => {
      if (s.id === 'home' || s.id === 'projects') return;
      const w = $('.wrap', s);
      // phones: gentler zoom and no fading, so text is always readable while scrolling
      const m = mobile(), inS = m ? 0.95 : 0.84, inO = m ? 1 : 0.25, outS = m ? 0.97 : 0.9, outO = m ? 1 : 0.3;
      gsap.fromTo(w, { scale: inS, opacity: inO }, { scale: 1, opacity: 1, ease: 'none', transformOrigin: '50% 0%', scrollTrigger: { trigger: s, start: 'top bottom', end: 'top 35%', scrub: true } });
      gsap.fromTo(w, { scale: 1, opacity: 1 }, { scale: outS, opacity: outO, ease: 'none', transformOrigin: '50% 100%', immediateRender: false, scrollTrigger: { trigger: s, start: 'bottom 45%', end: 'bottom top', scrub: true } });
    });
    $$('.proj-head').forEach((h) => gsap.fromTo(h, { scale: 0.85, opacity: 0.3 }, { scale: 1, opacity: 1, ease: 'none', transformOrigin: '0% 50%', scrollTrigger: { trigger: '#projects', start: 'top bottom', end: 'top 30%', scrub: true } }));

    // contact: portal rings zoom past the viewer, the headline zooms down from huge
    gsap.timeline({ scrollTrigger: { trigger: '#contact', start: 'top bottom', end: 'top 15%', scrub: true } })
      .fromTo('.portal i', { scale: 0.05, opacity: 0 }, { scale: 3.2, opacity: 1, stagger: 0.15, ease: 'power2.in', duration: 1 })
      .to('.portal i', { opacity: 0, stagger: 0.15, duration: 0.4 }, 0.75);
    gsap.fromTo('.mega', { scale: 2.6, opacity: 0, filter: 'blur(14px)' }, { scale: 1, opacity: 1, filter: 'blur(0px)', ease: 'power2.out', transformOrigin: '0% 60%', scrollTrigger: { trigger: '#contact', start: 'top 85%', end: 'top 20%', scrub: true } });

    // achievement & education numbers punch in with a zoom
    $$('.achieve .big, .edu-stats b').forEach((b) => gsap.fromTo(b, { scale: mHero ? 1.25 : 1.8, opacity: 0, transformOrigin: '0% 50%' }, { scale: 1, opacity: 1, ease: 'expo.out', duration: 1.2, clearProps: 'transform', scrollTrigger: { trigger: b, start: 'top 88%' } }));
  }

  addEventListener('load', () => ST.refresh());
  document.fonts && document.fonts.ready.then(() => ST.refresh());
}

function heroIntro() {
  const chars = $$('.hero-name .char'), bits = $$('[data-hero]');
  const counters = () => $$('.hero [data-count]').forEach(countUp);
  const done = () => $('.hero-name').classList.add('intro-done');
  if (!gsap || REDUCED) { counters(); done(); return; }
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.fromTo(chars, { yPercent: 115, rotate: 8 }, { yPercent: 0, rotate: 0, duration: 1.4, stagger: 0.035, onComplete: done })
    .fromTo(bits, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 1.1, stagger: 0.08, clearProps: 'transform' }, '-=1.0')
    .fromTo('.nav', { opacity: 0, y: -20 }, { opacity: 1, y: 0, duration: 1 }, '-=1.1')
    .fromTo('.hud, .dots, .scroll-cue', { opacity: 0 }, { opacity: 1, duration: 1 }, '-=.8')
    .add(counters, '-=.9');
  // 3D entrance: scale up from nothing
  state.s = 0.2; world.scale.setScalar(0.2);
}

/* =========================================================
   6. BOOT
   ========================================================= */
// Per-char gradient: each char shows its slice of one continuous gradient,
// so background-clip:text survives the per-char transforms.
function gradChars() {
  $$('.hero-name .grad-text').forEach((line) => {
    const w = line.getBoundingClientRect().width;
    $$('.char', line).forEach((c) => {
      c.style.backgroundSize = `${w}px 100%`;
      c.style.backgroundPosition = `${-c.offsetLeft}px 0`;
    });
  });
}

(async function boot() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (ST) ST.clearScrollMemory('manual');
  if (!location.hash || location.hash === '#top') scrollTo(0, 0);
  splitHero();
  gradChars();
  document.fonts && document.fonts.ready.then(gradChars);
  splitWords();
  if (gsap && !REDUCED) {
    gsap.set('[data-hero], .nav, .hud, .dots, .scroll-cue', { opacity: 0 });
    gsap.set('.hero-name .char', { yPercent: 115 });
  }

  initRollText(); initCodeLines(); initTheme(); initDoors();
  initNav(); initCursor(); initMagnetic(); initTilt(); initRoles(); initTagSphere(); initSkillLinks(); initHeroHover(); initPipeline(); initCerts(); initContact();

  if (renderer) {
    // pre-compute shapes during loader so morphs never hitch
    Object.keys(SHAPES).forEach(getShape);
    renderer.compile(scene, camera);
    render();
  } else {
    document.documentElement.classList.add('no-webgl');
  }

  let rT, booted = false;
  addEventListener('resize', () => {
    clearTimeout(rT);
    rT = setTimeout(() => {
      setupRenderer();
      if (bloom) bloom.setSize(innerWidth, innerHeight);
      gradChars();
      if (!booted) return;
      const act = sections.find(s => { const r = s.getBoundingClientRect(); return r.top < innerHeight * 0.55 && r.bottom > innerHeight * 0.55; });
      if (act) activate(act);
    }, 150);
  });

  await runLoader();
  window.__booted = true;
  // the inline safety net may already have removed the loader on a slow connection
  $('#loader')?.classList.add('done');
  document.body.classList.remove('loading');
  setTimeout(() => $('#loader')?.remove(), 900);

  setupRenderer();
  setupScroll();
  heroIntro();
  activate(sections[0]);
  booted = true;
  sceneReady = true;
})();
