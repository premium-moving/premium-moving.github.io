// Realistic cut-away apartment that fills with moving boxes. Three.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const W = 12, D = 9;          // footprint, metres
const WALL_H = 1.15;          // cut-away wall height

// rooms: [x, z, w, d, type] from the top-left corner of the footprint
const LAYOUTS = {
  2: [[0, 0, 7, 9, 'living'], [7, 0, 5, 5, 'bed'], [7, 5, 5, 4, 'kitchen']],
  3: [[0, 0, 6, 5.5, 'living'], [0, 5.5, 6, 3.5, 'kitchen'], [6, 0, 6, 4.5, 'bed'], [6, 4.5, 6, 4.5, 'kids']],
  4: [[0, 0, 6.5, 5, 'living'], [0, 5, 4, 4, 'kitchen'], [4, 5, 2.5, 4, 'bath'], [6.5, 0, 5.5, 3.2, 'bed'], [6.5, 3.2, 5.5, 2.9, 'kids'], [6.5, 6.1, 5.5, 2.9, 'work']],
  5: [[0, 0, 5, 5, 'living'], [5, 0, 3.5, 5, 'dining'], [0, 5, 3.5, 4, 'kitchen'], [3.5, 5, 2.5, 4, 'bath'], [8.5, 0, 3.5, 3, 'bed'], [8.5, 3, 3.5, 3, 'kids'], [6, 6, 6, 3, 'kids'], [6, 5, 2.5, 1, 'hall']],
  office: [[0, 0, 8, 9, 'open'], [8, 0, 4, 4, 'meeting'], [8, 4, 4, 2.5, 'manager'], [8, 6.5, 4, 2.5, 'kitchenette']]
};
const BOXES = { 2: 25, 3: 35, 4: 45, 5: 60, office: 80 };
const TILED = new Set(['kitchen', 'bath', 'kitchenette', 'hall']);

/* ---------- procedural textures ---------- */
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const parquetTex = () => canvasTex(1024, (g, s) => {
  const rowH = 64;
  for (let y = 0; y < s; y += rowH) {
    let x = -Math.floor(rnd() * 300);
    while (x < s) {
      const len = 260 + rnd() * 280;
      const l = 64 + rnd() * 9, sat = 34 + rnd() * 10, hue = 30 + rnd() * 6;
      g.fillStyle = `hsl(${hue} ${sat}% ${l}%)`; g.fillRect(x, y, len, rowH);
      g.strokeStyle = `hsl(${hue} ${sat}% ${l - 9}% / .35)`; g.lineWidth = 1;
      for (let k = 0; k < 5; k++) { const gy = y + 6 + rnd() * (rowH - 12); g.beginPath(); g.moveTo(x, gy); g.bezierCurveTo(x + len * .3, gy + rnd() * 6 - 3, x + len * .6, gy + rnd() * 6 - 3, x + len, gy); g.stroke(); }
      g.fillStyle = 'rgba(90,60,30,.35)'; g.fillRect(x, y, 2, rowH);
      x += len;
    }
    g.fillStyle = 'rgba(90,60,30,.3)'; g.fillRect(0, y, s, 2);
  }
});
const tileTex = () => canvasTex(512, (g, s) => {
  g.fillStyle = '#d5dbe2'; g.fillRect(0, 0, s, s);
  const n = 4, t = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const l = 92 + rnd() * 3; g.fillStyle = `hsl(210 14% ${l}%)`; g.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
  }
});
const rugTex = () => canvasTex(256, (g, s) => {
  g.fillStyle = '#d8d0c2'; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#c2b8a6'; g.lineWidth = 6; g.strokeRect(14, 14, s - 28, s - 28);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(120,105,85,${rnd() * .08})`; g.fillRect(rnd() * s, rnd() * s, 2, 2); }
});

export function createPlan(host, boxTextureUrl) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  if (!renderer.getContext()) return null;

  const COARSE = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, COARSE ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);
  host.classList.add('is-3d');

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const cam = new THREE.PerspectiveCamera(26, 1, 0.5, 200);
  const rig = new THREE.Group(); scene.add(rig);

  const sun = new THREE.DirectionalLight(0xfff4e6, 2.2);
  sun.position.set(-9, 18, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xeaf2ff, 0xcbb89a, 0.55));

  /* ---------- materials ---------- */
  const M = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const mat = {
    wall: M(0xf7f6f3, 0.95), cap: M(0x2c3a55, 0.6), slab: M(0xffffff, 1),
    oak: M(0xb98a5a, 0.55), oakDark: M(0x7b5a3c, 0.6), white: M(0xf4f4f2, 0.5), linen: M(0xf2efe8, 0.9),
    fabric: M(0x5f6f86, 0.95), fabric2: M(0x9aa7b5, 0.95), duvet: M(0xcfdcea, 0.95), blush: M(0xe3c9b6, 0.95),
    black: M(0x1d222b, 0.35), stone: M(0x3a3f47, 0.35), steel: M(0xb8bec6, 0.3, { metalness: 0.8 }),
    leaf: M(0x4f7d4f, 0.8), pot: M(0xd9cfc2, 0.7), ceramic: M(0xffffff, 0.15), water: M(0xd7e7f2, 0.1),
    screen: M(0x10141b, 0.2, { emissive: 0x16263f, emissiveIntensity: 0.4 }), chair: M(0x2f3540, 0.6)
  };
  const parquet = parquetTex(), tiles = tileTex();
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 1 });
  const boxTex = new THREE.TextureLoader().load(boxTextureUrl); boxTex.colorSpace = THREE.SRGBColorSpace;
  const boxMat = new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.85 });
  const crateMat = M(0x2f6fd6, 0.55);
  const boxGeo = new RoundedBoxGeometry(0.55, 0.42, 0.55, 2, 0.015);

  /* ---------- geometry helpers ---------- */
  const geoCache = new Map();
  function rb(w, h, d, r = 0.03) {
    const k = [w, h, d, r].join();
    if (!geoCache.has(k)) geoCache.set(k, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)));
    return geoCache.get(k);
  }
  function add(g, geo, m, x, y, z, ry = 0) {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry;
    o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
  }
  const cyl = (rt, rb_, h, s = 16) => new THREE.CylinderGeometry(rt, rb_, h, s);

  /* ---------- furniture (each built at origin, facing +z, back on z=0) ---------- */
  const F = {
    sofa(w = 2.3) {
      const g = new THREE.Group();
      add(g, rb(w, 0.22, 0.95, 0.05), mat.fabric, 0, 0.2, 0.48);
      add(g, rb(w, 0.5, 0.22, 0.08), mat.fabric, 0, 0.45, 0.11);
      add(g, rb(0.2, 0.32, 0.95, 0.07), mat.fabric, -w / 2 + 0.1, 0.36, 0.48);
      add(g, rb(0.2, 0.32, 0.95, 0.07), mat.fabric, w / 2 - 0.1, 0.36, 0.48);
      const n = 3, cw = (w - 0.44) / n;
      for (let i = 0; i < n; i++) add(g, rb(cw - 0.03, 0.12, 0.68, 0.05), mat.fabric2, -w / 2 + 0.22 + cw * (i + 0.5), 0.36, 0.56);
      add(g, rb(0.42, 0.3, 0.12, 0.05), mat.blush, -w / 2 + 0.45, 0.55, 0.3);
      for (const sx of [-1, 1]) for (const sz of [0.12, 0.85]) add(g, rb(0.05, 0.1, 0.05, 0.01), mat.oakDark, sx * (w / 2 - 0.12), 0.05, sz);
      return g;
    },
    coffee() {
      const g = new THREE.Group();
      add(g, rb(1.1, 0.05, 0.6, 0.02), mat.oak, 0, 0.4, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, cyl(0.02, 0.02, 0.38), mat.black, sx * 0.48, 0.19, sz * 0.24);
      add(g, rb(0.3, 0.05, 0.22, 0.01), mat.blush, 0.2, 0.45, 0.05);
      return g;
    },
    tvUnit(w = 1.8) {
      const g = new THREE.Group();
      add(g, rb(w, 0.42, 0.42, 0.02), mat.white, 0, 0.26, 0.21);
      add(g, rb(w * 0.75, 0.72, 0.05, 0.01), mat.screen, 0, 0.88, 0.1);
      return g;
    },
    plant(s = 1) {
      const g = new THREE.Group();
      add(g, cyl(0.17 * s, 0.13 * s, 0.32 * s), mat.pot, 0, 0.16 * s, 0);
      const leafGeo = new THREE.IcosahedronGeometry(0.2 * s, 1);
      [[0, 0.55, 0], [0.12, 0.7, 0.05], [-0.1, 0.75, -0.06], [0.03, 0.9, 0.02], [-0.06, 0.62, 0.1]].forEach(([x, y, z]) => add(g, leafGeo, mat.leaf, x * s, y * s, z * s));
      return g;
    },
    bed(w = 1.7) {
      const g = new THREE.Group();
      add(g, rb(w + 0.1, 0.28, 2.15, 0.03), mat.oak, 0, 0.14, 1.08);
      add(g, rb(w + 0.1, 0.85, 0.08, 0.03), mat.fabric2, 0, 0.43, 0.04);
      add(g, rb(w, 0.2, 2.0, 0.08), mat.linen, 0, 0.38, 1.1);
      add(g, rb(w + 0.04, 0.06, 1.35, 0.03), mat.duvet, 0, 0.5, 1.4);
      const p = w > 1.2 ? [-w / 4, w / 4] : [0];
      p.forEach(x => add(g, rb(w > 1.2 ? 0.62 : 0.7, 0.13, 0.38, 0.06), mat.white, x, 0.53, 0.35));
      return g;
    },
    nightstand() { const g = new THREE.Group(); add(g, rb(0.45, 0.46, 0.4, 0.02), mat.oak, 0, 0.23, 0.2); add(g, cyl(0.06, 0.08, 0.22), mat.pot, 0.08, 0.57, 0.18); return g; },
    wardrobe(w = 1.6) { const g = new THREE.Group(); add(g, rb(w, 1.05, 0.6, 0.02), mat.white, 0, 0.53, 0.3); add(g, rb(0.02, 0.9, 0.01, 0.005), mat.steel, 0, 0.55, 0.61); return g; },
    counter(w) {
      const g = new THREE.Group();
      add(g, rb(w, 0.82, 0.6, 0.01), mat.white, 0, 0.41, 0.3);
      add(g, rb(w + 0.02, 0.04, 0.63, 0.005), mat.stone, 0, 0.84, 0.31);
      add(g, rb(0.5, 0.02, 0.38, 0.01), mat.steel, w * 0.2, 0.865, 0.3);
      add(g, rb(0.55, 0.02, 0.48, 0.01), mat.black, -w * 0.25, 0.865, 0.3);
      return g;
    },
    fridge() { const g = new THREE.Group(); add(g, rb(0.7, 1.1, 0.65, 0.03), mat.steel, 0, 0.55, 0.33); return g; },
    chair(m = mat.chair) {
      const g = new THREE.Group();
      add(g, rb(0.44, 0.05, 0.44, 0.02), m, 0, 0.46, 0);
      add(g, rb(0.44, 0.42, 0.05, 0.02), m, 0, 0.7, -0.2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, cyl(0.015, 0.015, 0.45), mat.black, sx * 0.18, 0.22, sz * 0.18);
      return g;
    },
    table(w = 1.6, d = 0.9, chairs = 6) {
      const g = new THREE.Group();
      add(g, rb(w, 0.05, d, 0.02), mat.oak, 0, 0.74, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, rb(0.06, 0.72, 0.06, 0.01), mat.oakDark, sx * (w / 2 - 0.1), 0.36, sz * (d / 2 - 0.1));
      const per = Math.max(1, Math.floor(chairs / 2));
      for (let i = 0; i < per; i++) {
        const x = -w / 2 + (w / per) * (i + 0.5);
        const c1 = F.chair(); c1.position.set(x, 0, -d / 2 - 0.2); g.add(c1);
        const c2 = F.chair(); c2.position.set(x, 0, d / 2 + 0.2); c2.rotation.y = Math.PI; g.add(c2);
      }
      return g;
    },
    desk(monitor = true) {
      const g = new THREE.Group();
      add(g, rb(1.4, 0.04, 0.7, 0.01), mat.white, 0, 0.74, 0.35);
      for (const sx of [-1, 1]) add(g, rb(0.04, 0.72, 0.66, 0.01), mat.black, sx * 0.66, 0.36, 0.35);
      if (monitor) { add(g, rb(0.62, 0.38, 0.03, 0.01), mat.screen, 0, 1.0, 0.18); add(g, rb(0.05, 0.2, 0.05, 0.01), mat.black, 0, 0.84, 0.18); }
      const c = F.chair(mat.fabric); c.position.set(0, 0, 0.95); c.rotation.y = Math.PI; g.add(c);
      return g;
    },
    shelf(w = 1.2) {
      const g = new THREE.Group();
      add(g, rb(w, 1.0, 0.34, 0.01), mat.oak, 0, 0.5, 0.17);
      const cols = [mat.blush, mat.fabric, mat.white, mat.fabric2, mat.duvet];
      for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) add(g, rb(0.06, 0.22, 0.24, 0.005), cols[(i + r) % 5], -w / 2 + 0.16 + i * 0.09, 0.2 + r * 0.31, 0.2);
      return g;
    },
    tub() { const g = new THREE.Group(); add(g, rb(1.6, 0.55, 0.75, 0.08), mat.ceramic, 0, 0.28, 0.38); add(g, rb(1.4, 0.02, 0.55, 0.05), mat.water, 0, 0.5, 0.38); return g; },
    sink() { const g = new THREE.Group(); add(g, rb(0.8, 0.5, 0.45, 0.02), mat.oak, 0, 0.55, 0.23); add(g, rb(0.5, 0.08, 0.36, 0.04), mat.ceramic, 0, 0.84, 0.23); return g; },
    toilet() { const g = new THREE.Group(); add(g, rb(0.38, 0.4, 0.55, 0.12), mat.ceramic, 0, 0.2, 0.4); add(g, rb(0.4, 0.38, 0.18, 0.04), mat.ceramic, 0, 0.55, 0.09); return g; },
    rug(w, d) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), rugMat); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.receiveShadow = true; return m; }
  };
  const put = (g, obj, x, z, ry = 0) => { obj.position.set(x, 0, z); obj.rotation.y = ry; g.add(obj); return obj; };

  // each room: furniture along the far (top) wall and the start side; the near corner (x+w, z+d) is the box zone
  const FURNISH = {
    living(g, x, z, w, d) {
      const sw = Math.min(2.6, w - 2.4);
      put(g, F.sofa(sw), x + w * 0.42, z + 0.15);
      put(g, F.rug(Math.min(3, w - 2), Math.min(2, d - 2)), x + w * 0.42, z + 1.75);
      put(g, F.coffee(), x + w * 0.42, z + 1.75);
      put(g, F.tvUnit(1.7), x + 0.05, z + 1.8, Math.PI / 2);
      put(g, F.plant(1.2), x + 0.4, z + 0.4);
      put(g, F.plant(0.9), x + w * 0.42 + sw / 2 + 0.45, z + 0.4);
    },
    kitchen(g, x, z, w, d) {
      put(g, F.counter(w - 1.0), x + (w - 1.0) / 2 + 0.05, z + 0.05);
      put(g, F.fridge(), x + w - 0.45, z + 0.05);
      const t = F.table(1.2, 0.8, 4); t.position.set(x + 1.25, 0, z + d - 1.35); t.rotation.y = Math.PI / 2; g.add(t);
    },
    dining(g, x, z, w, d) { const t = F.table(1.8, 0.95, 6); t.position.set(x + w / 2, 0, z + 1.5); g.add(t); put(g, F.plant(1.1), x + 0.4, z + d - 0.5); },
    bed(g, x, z, w, d) {
      const bx = x + Math.min(w * 0.4, 2.2);
      put(g, F.bed(1.7), bx, z + 0.06);
      put(g, F.nightstand(), bx - 1.2, z + 0.06);
      put(g, F.nightstand(), bx + 1.2, z + 0.06);
      if (w > 5) put(g, F.wardrobe(1.5), x + 0.05, z + d - 0.85, Math.PI / 2);
    },
    kids(g, x, z, w, d) {
      put(g, F.bed(1.0), x + 0.65, z + 0.06);
      put(g, F.desk(false), x + Math.min(w * 0.55, 3.2), z + 0.05);
      put(g, F.plant(0.8), x + 1.55, z + 0.35);
      put(g, F.rug(1.4, 1), x + 2.0, z + d - 0.9);
    },
    work(g, x, z, w, d) {
      put(g, F.desk(true), x + 1.6, z + 0.05);
      put(g, F.shelf(1.2), x + 3.3, z + 0.05);
      put(g, F.plant(1), x + 0.4, z + 0.4);
    },
    bath(g, x, z, w, d) { put(g, F.tub(), x + w / 2, z + 0.06); put(g, F.sink(), x + 0.05, z + d - 0.8, Math.PI / 2); put(g, F.toilet(), x + w - 0.05, z + d - 0.7, -Math.PI / 2); },
    hall() {},
    open(g, x, z, w, d) {
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) put(g, F.desk(true), x + 1.2 + c * 1.75, z + 0.3 + r * 2.4);
      put(g, F.plant(1.3), x + 0.4, z + d - 0.5);
      put(g, F.shelf(1.6), x + 0.05, z + 5.6, Math.PI / 2);
    },
    meeting(g, x, z, w, d) { const t = F.table(2.2, 1.0, 6); t.position.set(x + w / 2, 0, z + 1.35); g.add(t); },
    manager(g, x, z, w, d) { put(g, F.desk(true), x + 1.2, z + 0.05); put(g, F.plant(0.9), x + w - 0.4, z + 0.4); },
    kitchenette(g, x, z, w, d) { put(g, F.counter(w - 0.9), x + (w - 0.9) / 2 + 0.05, z + 0.05); put(g, F.fridge(), x + w - 0.42, z + 0.05); }
  };

  /* ---------- shell ---------- */
  const slab = new THREE.Mesh(rb(W + 0.5, 0.3, D + 0.5, 0.06), mat.slab);
  slab.position.y = -0.15; slab.receiveShadow = true; rig.add(slab);

  // no lid: the home is drawn open from above, floor first, then walls, then furniture
  let introT0 = Infinity;
  // a sweep across the plan, from the far corner to the near one (0..1)
  const sweep = (x, z) => Math.min(1, Math.max(0, ((x + W / 2) / W) * 0.55 + ((z + D / 2) / D) * 0.45));

  let layoutGroup = null, boxes = [], current = null;
  let grows = [], base = 0, wallN = 0, firstBuild = true, opening = false;
  // quilted moving blanket (home) and stretch film (office)
  const blanketTex = canvasTex(256, (g, s) => {
    g.fillStyle = '#1f3561'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(255,255,255,' + (rnd() * 0.05) + ')'; g.fillRect(rnd() * s, rnd() * s, 2, 2); }
    g.strokeStyle = 'rgba(160,180,215,.35)'; g.lineWidth = 2; g.setLineDash([5, 4]);
    for (let k = -s; k < s * 2; k += 42) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + s, s); g.stroke(); g.beginPath(); g.moveTo(k + s, 0); g.lineTo(k, s); g.stroke(); }
  });
  blanketTex.repeat.set(1.6, 1.6);
  const blanketMat = new THREE.MeshStandardMaterial({ map: blanketTex, roughness: 0.95, transparent: true });
  const filmMat = new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.72 });
  const wrapGeo = new RoundedBoxGeometry(1, 1, 1, 3, 0.08);
  const DROP = 3.2;

  function wall(x1, z1, x2, z2, g) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ry = -Math.atan2(z2 - z1, x2 - x1);
    const cx = (x1 + x2) / 2 - W / 2, cz = (z1 + z2) / 2 - D / 2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(len + 0.14, WALL_H, 0.14), mat.wall);
    m.position.set(cx, WALL_H / 2, cz); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.14, 0.015, 0.14), mat.cap);
    cap.position.set(cx, WALL_H + 0.008, cz); cap.rotation.y = ry;
    // walls grow up from the floor (a group at y=0, so scale.y rises from the base)
    const wg = new THREE.Group(); wg.add(m, cap); g.add(wg);
    wg.scale.y = 0.001;
    grows.push({ o: wg, kind: 'wall', t0: base + (opening ? 350 + sweep(cx, cz) * 700 : 60 + sweep(cx, cz) * 380), dur: opening ? 900 : 700 });
  }

  function build(size) {
    if (layoutGroup) rig.remove(layoutGroup);
    boxes = []; grows = []; wallN = 0;
    opening = firstBuild && !reduce; firstBuild = false;
    // the first build waits for the intro curtain to clear, so the opening is seen
    // the curtain clears ~2.4 s after navigation (index.html intro); open just as it does
    base = performance.now() + (opening ? 60 : 0);
    if (opening) introT0 = base - 250;
    layoutGroup = new THREE.Group();
    const rooms = LAYOUTS[size];
    const isOffice = size === 'office';
    seed = 11;

    rooms.forEach(([x, z, w, d, type], ri) => {
      const tiled = TILED.has(type);
      const tex = (tiled ? tiles : parquet).clone();
      tex.needsUpdate = true;
      tex.repeat.set(tiled ? w / 1.2 : w / 2.6, tiled ? d / 1.2 : d / 2.6);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, roughness: tiled ? 0.35 : 0.6 }));
      f.rotation.x = -Math.PI / 2; f.position.set(x + w / 2 - W / 2, 0.004, z + d / 2 - D / 2); f.receiveShadow = true;
      layoutGroup.add(f);
      // each room's floor fades up and settles into place
      f.material.transparent = true; f.material.opacity = 0; f.scale.set(0.94, 0.94, 1);
      grows.push({ o: f, kind: 'floor', t0: base + sweep(f.position.x, f.position.z) * (opening ? 450 : 300), dur: opening ? 700 : 600 });
      const fg = new THREE.Group(); fg.position.set(-W / 2, 0, -D / 2);
      FURNISH[type]?.(fg, x, z, w, d);
      layoutGroup.add(fg);
      fg.updateMatrixWorld(true);
      fg.children.forEach((c, k) => {
        const bb = new THREE.Box3().setFromObject(c), size = bb.getSize(new THREE.Vector3()), mid = bb.getCenter(new THREE.Vector3());
        const t0 = base + (opening ? 1250 : 420) + ri * (opening ? 140 : 130) + k * (opening ? 45 : 45);
        const item = { o: c, kind: 'drop', y: c.position.y, t0, dur: opening ? 900 : 900, wrap: null };
        if (size.y > 0.12) {                                   // rugs and flat things just drop, unwrapped
          const m = (isOffice ? filmMat : blanketMat).clone(); m.userData.base = isOffice ? 0.72 : 1;
          const wrap = new THREE.Mesh(wrapGeo, m);
          wrap.scale.set(size.x + 0.08, size.y + 0.06, size.z + 0.08);
          wrap.position.copy(mid); wrap.castShadow = true;
          layoutGroup.add(wrap);
          item.wrap = wrap; item.wy = mid.y; item.ws = wrap.scale.clone();
        }
        grows.push(item);
      });
    });

    wall(0, 0, W, 0, layoutGroup); wall(0, 0, 0, D, layoutGroup);
    wall(0, D, W, D, layoutGroup); wall(W, 0, W, D, layoutGroup);
    const seen = new Set();
    rooms.forEach(([x, z, w, d]) => {
      [[x, z, x + w, z], [x, z, x, z + d]].forEach(([a, b, c, e]) => {
        if ((a === 0 && c === 0) || (b === 0 && e === 0)) return;
        const k = [a, b, c, e].join(); if (seen.has(k)) return; seen.add(k);
        const horiz = b === e, len = horiz ? c - a : e - b;
        if (len < 1.4) { wall(a, b, c, e, layoutGroup); return; }
        // door opening of 0.9 m near the far end of each partition
        if (horiz) { wall(a, b, c - 1.3, e, layoutGroup); wall(c - 0.4, b, c, e, layoutGroup); }
        else { wall(a, b, c, e - 1.3, layoutGroup); wall(a, e - 0.4, c, e, layoutGroup); }
      });
    });

    // boxes: stacked in each room's near corner
    const total = Math.round(BOXES[size] / 2);
    const hosts = rooms.filter(r => r[4] !== 'bath' && r[4] !== 'hall' && r[2] * r[3] > 6);
    const area = hosts.reduce((s, r) => s + r[2] * r[3], 0);
    let made = 0;
    hosts.forEach(([x, z, w, d], ri) => {
      const want = ri === hosts.length - 1 ? total - made : Math.round(total * (w * d) / area);
      const cols = Math.max(2, Math.min(4, Math.floor(w * 0.42 / 0.6)));
      const rows = Math.max(1, Math.min(3, Math.floor(d * 0.36 / 0.6)));
      let placed = 0;
      for (let i = 0; placed < want && i < cols * rows * 3; i++) {
        const per = cols * rows, layer = Math.floor(i / per), k = i % per;
        if (layer > 0 && (k % cols) >= cols - layer) continue; // stepped stacks
        const cx = x + w - 0.45 - (k % cols) * 0.6, cz = z + d - 0.45 - Math.floor(k / cols) * 0.6;
        const b = new THREE.Mesh(boxGeo, isOffice ? crateMat : boxMat);
        b.castShadow = true; b.receiveShadow = true;
        const y = 0.21 + layer * 0.43;
        b.position.set(cx - W / 2 + (rnd() - 0.5) * 0.04, y + 6, cz - D / 2 + (rnd() - 0.5) * 0.04);
        b.rotation.y = (rnd() - 0.5) * 0.14;
        b.userData = { y, t0: base + (opening ? 2300 : 1900) + made * 22, dur: 900 };
        layoutGroup.add(b); boxes.push(b); made++; placed++;
      }
    });
    rig.add(layoutGroup);
    current = size;
    if (!ready) precompile();
  }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let camDist = 26.5;
  const dir = new THREE.Vector3(1, 1.05, 1).normalize();
  let visible = true, dirty = true;
  function resize() {
    dirty = true;
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    camDist = 26.5 * Math.max(1, 1.25 / cam.aspect);
    cam.position.copy(dir).multiplyScalar(camDist);
    cam.lookAt(0.35, 0.2, 0.1);
    cam.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  // drag to turn the apartment a little
  let yaw = 0, target = 0, drag = null;
  host.addEventListener('pointerdown', e => { drag = { x: e.clientX, t: target }; host.setPointerCapture(e.pointerId); });
  host.addEventListener('pointermove', e => { if (drag) target = Math.max(-0.7, Math.min(0.7, drag.t + (e.clientX - drag.x) * 0.004)); });
  host.addEventListener('pointerup', () => { drag = null; });
  host.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    target = Math.max(-0.7, Math.min(0.7, target + (e.key === 'ArrowRight' ? 0.15 : -0.15)));
  });

  const ease = t => 1 - Math.pow(2, -10 * t);
  const soft = t => 1 - Math.pow(1 - t, 4);
  const back = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
  const inOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; dirty = true; }).observe(host);

  // shaders compile off the main thread first; nothing is drawn until they are ready
  let ready = false, compiling = false;
  function precompile() {
    if (compiling) return; compiling = true;
    const t0 = performance.now();
    const hidden = []; scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    let job;
    try { job = renderer.compileAsync ? renderer.compileAsync(scene, cam) : Promise.resolve(renderer.compile(scene, cam)); }
    catch (e) { job = Promise.resolve(); }
    hidden.forEach(o => { o.visible = false; });      // the scene is walked synchronously; restore at once
    const go = () => {
      // shift the opening so it starts now, not when the build was made
      const d = performance.now() - t0;
      grows.forEach(g => { g.t0 += d; }); boxes.forEach(b => { b.userData.t0 += d; });
      if (introT0 !== Infinity) introT0 += d;
      ready = true;
    };
    job.then(go, go);
  }
  function render(now) {
    if (!visible || !ready) return;
    // phones: no idle sway, and a frame is drawn only when something moves (keeps the scroll free)
    const idle = reduce || drag || COARSE ? 0 : Math.sin(now / 3000) * 0.06;
    const dy = target + idle - yaw;
    const busy = Math.abs(dy) > 1e-4 || introT0 !== Infinity || grows.some(g => !g.done) || boxes.some(b => now < b.userData.t0 + b.userData.dur) || dirty;
    if (!busy) return;
    dirty = false;
    yaw += dy * 0.08;
    rig.rotation.y = yaw;
    // opening: the camera glides in a little and the plan turns gently into place
    if (introT0 !== Infinity && !reduce) {
      const p = Math.min(1, Math.max(0, (now - introT0) / 3600)), e = inOut(p);
      cam.position.copy(dir).multiplyScalar(camDist * (1 + 0.16 * (1 - e)));
      cam.lookAt(0.35, 0.2, 0.1);
      rig.rotation.y = yaw - 0.42 * (1 - e);
      if (p >= 1) introT0 = Infinity;
    }
    for (const g of grows) {
      if (g.done) continue;
      const p = reduce ? 1 : Math.min(1, Math.max(0, (now - g.t0) / g.dur));
      if (g.kind === 'wall') { g.o.scale.y = Math.max(0.001, inOut(p)); if (p >= 1) g.done = true; continue; }
      if (g.kind === 'floor') {
        const e = soft(p); g.o.material.opacity = e; g.o.scale.set(0.94 + 0.06 * e, 0.94 + 0.06 * e, 1);
        if (p >= 1) { g.o.material.transparent = false; g.o.material.needsUpdate = true; g.done = true; }
        continue;
      }
      // drop: floats down and settles softly, no bounce
      const off = DROP * 0.45 * (1 - soft(p));
      g.o.position.y = g.y + off;
      if (!g.wrap) { g.o.visible = reduce || now >= g.t0; if (p >= 1) g.done = true; continue; }
      g.o.visible = false; g.wrap.visible = reduce || now >= g.t0;
      g.wrap.position.y = g.wy + off;
      // unwrap: after landing the blanket/film lifts off, swells a little and fades, the furniture is revealed
      const u = reduce ? 1 : Math.min(1, Math.max(0, (now - g.t0 - g.dur - 140) / 650));
      if (u > 0) {
        g.o.visible = true;
        const e = ease(u);
        g.wrap.position.y = g.wy + e * 0.6;
        g.wrap.scale.set(g.ws.x * (1 + e * 0.08), g.ws.y * (1 - e * 0.5), g.ws.z * (1 + e * 0.08));
        g.wrap.material.opacity = g.wrap.material.userData.base * (1 - e);
        g.wrap.castShadow = u < 0.3;
      }
      if (u >= 1) { g.wrap.visible = false; g.done = true; }
    }
    for (const b of boxes) {
      const { y, t0, dur } = b.userData;
      const p = reduce ? 1 : Math.min(1, Math.max(0, (now - t0) / dur));
      b.visible = reduce || now >= t0;   // wait out of sight, then drop
      b.position.y = y + 2.4 * (1 - soft(p));
    }
    renderer.render(scene, cam);
  }

  return { setSize(size) { if (size !== current) build(size); }, render };
}

export const BOX_COUNT = BOXES;
