import * as THREE from 'three';
import { pages, profile, bot, knowledge } from './content.js';

/* =====================================================================
   WORLD CONSTANTS
   Every page = one "station" (a cliff). Stations are joined by old rope
   bridges at the top (deck). Each page content lives on the lower ledge,
   reached by a ladder.
   ===================================================================== */
const SPACING = 26;          // distance between stations
const H = 9;                 // cliff height (ladder length)
const DECK_Y = H + 0.2;      // walking surface on top of cliff
const DECK_HALF = 5;         // half width of cliff top
const LADDER_DX = -1.2;      // ladder x offset from station centre
const STAND_DX = -2.6;       // where Pico stands on the lower ledge
const VISITOR_DX = -0.5;     // where the visitor stands on the lower ledge
const LEDGE_HALF = 5.4;      // walkable half-width on the lower ledge
const LADDER_Z = 1.9;
const STAND_Z = 2.8;
const N = pages.length;

const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = THREE.MathUtils.clamp;
const stationX = (i) => i * SPACING;
const ladderX = (i) => stationX(i) + LADDER_DX;
const standX = (i) => stationX(i) + STAND_DX;
const visitorStandX = (i) => stationX(i) + VISITOR_DX;
const edgeX = (i, dir) => stationX(i) + dir * (DECK_HALF - 0.3);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(11);

/* =====================================================================
   RENDERER / SCENE / CAMERA
   ===================================================================== */
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x6b3f7a, 0.0135);

function gradientTexture() {
  const c = document.createElement('canvas');
  c.width = 2; c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#0d0a24');
  gr.addColorStop(0.42, '#3b2466');
  gr.addColorStop(0.74, '#c2527a');
  gr.addColorStop(1, '#ffb36b');
  g.fillStyle = gr; g.fillRect(0, 0, 2, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
scene.background = gradientTexture();

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
scene.add(camera);

// lights
scene.add(new THREE.HemisphereLight(0xffc9a8, 0x2c1b4d, 0.95));
const sun = new THREE.DirectionalLight(0xffd7a8, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 80;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);

/* ---------- helpers ---------- */
const mat = (color, o = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: true, ...o });
const glowMat = (color, k = 2) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4 });
function mesh(geo, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}
function hash2(x, y, z) {
  const s = (a) => { const v = Math.sin(a) * 43758.5453; return v - Math.floor(v); };
  return [s(x * 12.9898 + y * 78.233 + z * 37.719), s(x * 39.346 + y * 11.135 + z * 83.155)];
}
function roughBox(w, h, d, sx, sy, sz, amt, protectTopLocalY) {
  const geo = new THREE.BoxGeometry(w, h, d, sx, sy, sz);
  const p = geo.attributes.position;
  const cols = new Float32Array(p.count * 3);
  const lo = new THREE.Color(0x24192f), hi = new THREE.Color(0x73587a), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < protectTopLocalY) {
      const hh = hash2(x, y, z);
      p.setX(i, x + (hh[0] - 0.5) * amt);
      p.setZ(i, z + (hh[1] - 0.5) * amt);
    }
    c.copy(lo).lerp(hi, clamp((y + h / 2) / h, 0, 1));
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}
function makeSign(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = '#6b4423'; g.fillRect(0, 0, 512, 200);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = i % 2 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.05)';
    g.fillRect(0, i * 23, 512, 23);
  }
  g.strokeStyle = '#3a2410'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 190);
  g.fillStyle = '#ffe2a8';
  g.font = 'bold ' + (text.length > 7 ? 74 : 92) + 'px Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 106);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function bambooClump(x, y, z, count, scale = 1) {
  const g = new THREE.Group();
  const m1 = mat(0x7fa34a, { flatShading: false, roughness: 0.7 });
  const m2 = mat(0x5f8a38, { flatShading: false, roughness: 0.7 });
  for (let i = 0; i < count; i++) {
    const h = (3 + rand() * 3) * scale;
    const stalk = mesh(new THREE.CylinderGeometry(0.07, 0.09, h, 6), i % 2 ? m1 : m2);
    stalk.position.set(x + (rand() - 0.5) * 0.9, y + h / 2, z + (rand() - 0.5) * 0.7);
    stalk.rotation.z = (rand() - 0.5) * 0.18;
    stalk.userData.sway = rand() * 6.28;
    g.add(stalk);
    bamboos.push(stalk);
  }
  return g;
}
const bamboos = [];

/* =====================================================================
   BACKDROP: sky objects, mountains, pillars, river
   ===================================================================== */
const starGroup = new THREE.Group();
camera.add(starGroup);
{
  const n = 450, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rand() - 0.5) * 260;
    pos[i * 3 + 1] = (rand() - 0.1) * 120;
    pos[i * 3 + 2] = -190 - rand() * 40;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
  starGroup.add(stars);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshBasicMaterial({ color: 0xfff1d0, fog: false }));
  moon.position.set(-48, 46, -170);
  starGroup.add(moon);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(22, 40), new THREE.MeshBasicMaterial({ color: 0xffc9a0, fog: false, transparent: true, opacity: 0.12, depthWrite: false }));
  halo.position.set(-48, 46, -171);
  starGroup.add(halo);
}

const worldMinX = -70, worldMaxX = (N - 1) * SPACING + 70;
for (let i = 0; i < 26; i++) {
  const r = 14 + rand() * 20, h = 26 + rand() * 38;
  const m = mesh(new THREE.ConeGeometry(r, h, 5), mat(i % 2 ? 0x2d2152 : 0x3a2a63), { cast: false, receive: false });
  m.position.set(worldMinX + (worldMaxX - worldMinX) * (i / 25) + (rand() - 0.5) * 10, h / 2 - 22, -85 - rand() * 45);
  m.rotation.y = rand() * 3;
  scene.add(m);
}
for (let i = 0; i < 34; i++) {
  const w = 4 + rand() * 5, h = 16 + rand() * 24;
  const geo = roughBox(w, h, w, 2, 4, 2, 1.0, h / 2 - 0.1);
  const m = mesh(geo, mat(0xffffff, { vertexColors: true }), { cast: false, receive: false });
  m.position.set(worldMinX + (worldMaxX - worldMinX) * (i / 33) + (rand() - 0.5) * 8, h / 2 - 16, -16 - rand() * 22);
  scene.add(m);
}
{
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 260),
    new THREE.MeshStandardMaterial({ color: 0x1a4a6a, emissive: 0x0f2a44, emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.5 })
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set((N - 1) * SPACING / 2, -13, -20);
  scene.add(river);
}

/* =====================================================================
   STATIONS (cliff + deck + ladder + ledge + props)
   ===================================================================== */
const woodMat = mat(0x7a5230);
const darkWood = mat(0x4a301b);
const bambooMat = mat(0xc9a24a, { flatShading: false, roughness: 0.6 });
const rungMat = mat(0xb88a3a, { flatShading: false, roughness: 0.6 });
const stoneMat = mat(0x6b5a6a);
const grassMat = mat(0x587c3a);
const warm = glowMat(0xffb35a, 2.6);

function buildStation(i) {
  const g = new THREE.Group();
  const x0 = stationX(i);

  const rockH = H + 14;
  const rock = mesh(roughBox(10.6, rockH, 8, 5, 9, 3, 0.9, rockH / 2 - 0.1), mat(0xffffff, { vertexColors: true }));
  rock.position.set(x0, H - rockH / 2, -3);
  g.add(rock);

  const cap = mesh(new THREE.BoxGeometry(10.4, 0.3, 7.6), grassMat);
  cap.position.set(x0, H + 0.05, -2.9);
  g.add(cap);

  const ledge = mesh(new THREE.BoxGeometry(13, 1, 4.6), stoneMat);
  ledge.position.set(x0, -0.5, 3.1);
  g.add(ledge);
  const plankTop = mesh(new THREE.BoxGeometry(12.4, 0.12, 4.2), woodMat);
  plankTop.position.set(x0, 0.02, 3.1);
  g.add(plankTop);
  for (let k = -5; k <= 5; k++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 4.2), darkWood);
    line.position.set(x0 + k * 1.1, 0.09, 3.1);
    g.add(line);
  }

  const lx = ladderX(i), ladH = DECK_Y + 0.9;
  for (const s of [-1, 1]) {
    const rail = mesh(new THREE.CylinderGeometry(0.07, 0.07, ladH, 8), bambooMat);
    rail.position.set(lx + s * 0.4, ladH / 2, 1.55);
    g.add(rail);
  }
  for (let y = 0.4; y < ladH - 0.2; y += 0.55) {
    const rung = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.84, 6), rungMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(lx, y, 1.55);
    g.add(rung);
  }

  const signX = x0 - 4.7;
  for (const s of [-1, 1]) {
    const post = mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.4, 6), darkWood);
    post.position.set(signX + s * 1.25, 1.2, 1.9);
    g.add(post);
  }
  const board = mesh(new THREE.BoxGeometry(2.9, 1.15, 0.14), woodMat);
  board.position.set(signX, 1.75, 1.9);
  g.add(board);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.05), new THREE.MeshStandardMaterial({ map: makeSign(pages[i].sign), roughness: 0.8 }));
  face.position.set(signX, 1.75, 1.98);
  g.add(face);

  const crate = mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), mat(0x946a3b));
  crate.position.set(x0 + 4.2, 0.55, 2.2); crate.rotation.y = 0.3;
  g.add(crate);
  const crate2 = mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), mat(0xa57a46));
  crate2.position.set(x0 + 4.35, 1.38, 2.2); crate2.rotation.y = -0.4;
  g.add(crate2);
  const barrel = mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.9, 10), darkWood);
  barrel.position.set(x0 + 5.3, 0.5, 3.4);
  g.add(barrel);
  const lampPole = mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.5, 6), darkWood);
  lampPole.position.set(x0 + 5.6, 1.25, 1.9);
  g.add(lampPole);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), warm);
  lamp.position.set(x0 + 5.6, 2.65, 1.9);
  g.add(lamp);

  const dPole = mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6), darkWood);
  dPole.position.set(x0 + 3.2, DECK_Y + 1.2, -1.2);
  g.add(dPole);
  const dLamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), warm);
  dLamp.position.set(x0 + 3.2, DECK_Y + 2.5, -1.2);
  g.add(dLamp);
  g.add(bambooClump(x0 - 4.2, DECK_Y, -2.4, 6));
  g.add(bambooClump(x0 + 4.4, DECK_Y, -3.4, 5, 1.2));

  for (let k = 0; k < 4; k++) {
    const b = mesh(new THREE.IcosahedronGeometry(0.5 + rand() * 0.7, 0), mat(0x5a4a60));
    b.position.set(x0 + (rand() - 0.5) * 11, -0.9 + rand() * 0.3, 5.2 + rand());
    b.scale.y = 0.7;
    g.add(b);
  }

  scene.add(g);
}
for (let i = 0; i < N; i++) buildStation(i);

/* =====================================================================
   BRIDGES (old rope + bamboo, swaying)
   ===================================================================== */
const bridges = [];
const plankMats = [mat(0xb48a3c), mat(0x9c7430), mat(0xc29a4e), mat(0x8a6a34)];
const ropeMat = mat(0xcbb78a, { flatShading: false, roughness: 1 });
const SAG = 1.3;

function bridgeInfo(i) {
  const xa = stationX(i) + DECK_HALF, xb = stationX(i + 1) - DECK_HALF;
  return { xa, xb, len: xb - xa };
}
const bridgeY = (t) => DECK_Y - SAG * 4 * t * (1 - t);

function surfaceYOnUpper(x) {
  for (let i = 0; i < N - 1; i++) {
    const { xa, xb, len } = bridgeInfo(i);
    if (x > xa && x < xb) {
      return bridgeY((x - xa) / len);
    }
  }
  return DECK_Y;
}

function nearestStationIndex(x) {
  return clamp(Math.round(x / SPACING), 0, N - 1);
}

function buildBridge(i) {
  const { xa, xb, len } = bridgeInfo(i);
  const g = new THREE.Group();
  const planks = [];
  const count = Math.floor(len / 0.62);
  const plankGeo = new THREE.BoxGeometry(0.5, 0.1, 1.9);

  for (let k = 0; k <= count; k++) {
    const t = k / count;
    if (k > 1 && k < count - 1 && rand() < 0.1) continue;
    const p = mesh(plankGeo, plankMats[k % plankMats.length]);
    const slope = (-4 * SAG * (1 - 2 * t)) / len;
    p.position.set(xa + len * t, bridgeY(t) - 0.06, 0);
    p.rotation.z = Math.atan(slope) + (rand() < 0.14 ? (rand() - 0.5) * 0.35 : 0);
    p.rotation.y = (rand() - 0.5) * 0.1;
    p.scale.z = 0.85 + rand() * 0.15;
    p.userData = { t, by: p.position.y, rz: p.rotation.z, ph: rand() * 6.28 };
    planks.push(p);
    g.add(p);
  }

  const pts = (yo, z) => {
    const a = [];
    for (let s = 0; s <= 24; s++) { const t = s / 24; a.push(new THREE.Vector3(xa + len * t, bridgeY(t) + yo, z)); }
    return new THREE.CatmullRomCurve3(a);
  };
  for (const z of [-0.95, 0.95]) {
    g.add(mesh(new THREE.TubeGeometry(pts(1.15, z), 48, 0.045, 6), ropeMat, { receive: false }));
    g.add(mesh(new THREE.TubeGeometry(pts(0.04, z), 48, 0.05, 6), ropeMat, { receive: false }));
    for (let k = 2; k < count - 1; k += 3) {
      const t = k / count;
      const v = mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.1, 5), ropeMat, { receive: false });
      v.position.set(xa + len * t, bridgeY(t) + 0.6, z);
      g.add(v);
    }
  }
  for (const [x, dir] of [[xa, 1], [xb, -1]]) {
    for (const z of [-0.95, 0.95]) {
      const post = mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.2, 8), bambooMat);
      post.position.set(x - dir * 0.15, DECK_Y + 1.0, z);
      g.add(post);
      const ring = mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 10), ropeMat, { receive: false });
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x - dir * 0.15, DECK_Y + 1.8, z);
      g.add(ring);
    }
  }
  scene.add(g);
  bridges.push({ planks });
}
for (let i = 0; i < N - 1; i++) buildBridge(i);

/* ---------- fireflies ---------- */
const FLY = 220;
const flyPos = new Float32Array(FLY * 3);
const flySeed = [];
for (let i = 0; i < FLY; i++) {
  const x = -10 + rand() * ((N - 1) * SPACING + 20), y = rand() * 16 - 2, z = -6 + rand() * 14;
  flyPos[i * 3] = x; flyPos[i * 3 + 1] = y; flyPos[i * 3 + 2] = z;
  flySeed.push({ x, y, z, p: rand() * 6.28, s: 0.4 + rand() * 0.8 });
}
const flyGeo = new THREE.BufferGeometry();
flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,240,170,1)'); gr.addColorStop(0.4, 'rgba(255,210,110,.5)'); gr.addColorStop(1, 'rgba(255,200,100,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const flies = new THREE.Points(flyGeo, new THREE.PointsMaterial({ map: dotTexture(), size: 0.45, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(flies);

/* =====================================================================
   TASK 2: UPGRADED HERO ROBOT — "Pico" + OPTIONAL GLTFLoader SUPPORT
   (All meshes separated in depth so there is zero Z-fighting/flicker)
   ===================================================================== */
const hero = new THREE.Group();
scene.add(hero);
hero.userData = {
  mode: 'idle',
  freq: 8,
  phase: 0,
  faceY: 0,
  talking: false,
  wave: 0,
  floor: 'deck',     // 'ledge' | 'ladder' | 'deck'
  station: 0,
  moving: false,
};
const rig = {};
let gltfMixer = null;
const gltfActions = {};
let activeGltfAction = null;

(function buildHero() {
  const fallbackRoot = new THREE.Group();
  hero.add(fallbackRoot);
  rig.fallbackRoot = fallbackRoot;

  // Stylized low-poly robot palette
  const white = mat(0xf2f5fc, { flatShading: true, roughness: 0.35, metalness: 0.2 });
  const grey = mat(0xb8c3d6, { flatShading: true, roughness: 0.45, metalness: 0.3 });
  const slate = mat(0x6e7b94, { flatShading: true, roughness: 0.5, metalness: 0.35 });
  const dark = mat(0x1f253d, { flatShading: true, roughness: 0.55, metalness: 0.2 });
  const visorMat = mat(0x090d1e, { flatShading: false, roughness: 0.15, metalness: 0.7 });
  const cyan = glowMat(0x59e0ff, 2.5);
  const softCyan = glowMat(0x38bdf8, 1.5);
  const orange = glowMat(0xff9436, 2.4);
  const blue = mat(0x2859c9, { flatShading: true, roughness: 0.55 });
  const blueDark = mat(0x1b3f91, { flatShading: true, roughness: 0.65 });
  const strapMat = mat(0x4d3420, { flatShading: true, roughness: 0.75 });
  const brass = mat(0xd9a441, { flatShading: true, roughness: 0.35, metalness: 0.6 });
  const roll = mat(0xe3ba66, { flatShading: true, roughness: 0.7 });
  const red = mat(0xe8483c, { flatShading: true, roughness: 0.6 });
  const redDark = mat(0xc23329, { flatShading: true, roughness: 0.65 });

  const cMesh = (geo, material) => mesh(geo, material, { cast: true, receive: false });

  const upper = new THREE.Group();
  fallbackRoot.add(upper);
  rig.upper = upper;

  // Pelvis + waist ring
  const pelvis = cMesh(new THREE.CylinderGeometry(0.24, 0.2, 0.16, 8), grey);
  pelvis.position.y = 0.68;
  upper.add(pelvis);

  const waist = cMesh(new THREE.CylinderGeometry(0.19, 0.21, 0.1, 8), dark);
  waist.position.y = 0.81;
  upper.add(waist);

  // Sculpted low-poly chest chassis (front at z ~ 0.27)
  const torso = cMesh(new THREE.CylinderGeometry(0.32, 0.25, 0.5, 8), white);
  torso.position.y = 1.11;
  torso.scale.set(1.05, 1, 0.85);
  upper.add(torso);

  // Chest screen with glowing cyan core (strictly separated along Z)
  const chestFrame = cMesh(new THREE.BoxGeometry(0.3, 0.2, 0.04), dark);
  chestFrame.position.set(0, 1.12, 0.28);
  upper.add(chestFrame);

  const chestScreen = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.015), cyan);
  chestScreen.position.set(0, 1.12, 0.312);
  upper.add(chestScreen);
  rig.chestScreen = chestScreen;

  // Shoulder pauldrons
  for (const s of [-1, 1]) {
    const pauldron = cMesh(new THREE.OctahedronGeometry(0.135, 1), white);
    pauldron.scale.set(1.1, 0.75, 1.0);
    pauldron.position.set(s * 0.39, 1.31, 0);
    upper.add(pauldron);
  }

  // Cozy red scarf + fluttering tails
  const scarfRing = cMesh(new THREE.TorusGeometry(0.25, 0.072, 8, 14), red);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.y = 1.42;
  upper.add(scarfRing);

  const scarfTailGroup = new THREE.Group();
  scarfTailGroup.position.set(-0.18, 1.37, -0.19);
  upper.add(scarfTailGroup);
  rig.scarfTail = scarfTailGroup;

  const tail1 = cMesh(new THREE.BoxGeometry(0.11, 0.32, 0.035), red);
  tail1.position.set(-0.04, -0.14, -0.03);
  tail1.rotation.set(0.25, 0, 0.18);
  scarfTailGroup.add(tail1);

  const tail2 = cMesh(new THREE.BoxGeometry(0.09, 0.24, 0.03), redDark);
  tail2.position.set(0.05, -0.11, -0.05);
  tail2.rotation.set(0.32, 0, -0.12);
  scarfTailGroup.add(tail2);

  // Blue expedition backpack + straps + top flap + pockets + bedroll
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 1.05, -0.35);
  upper.add(packGroup);

  const packBody = cMesh(new THREE.BoxGeometry(0.45, 0.5, 0.22), blue);
  packGroup.add(packBody);

  const packFlap = cMesh(new THREE.BoxGeometry(0.47, 0.1, 0.24), blueDark);
  packFlap.position.set(0, 0.29, 0);
  packGroup.add(packFlap);

  const backPocket = cMesh(new THREE.BoxGeometry(0.3, 0.22, 0.07), blueDark);
  backPocket.position.set(0, -0.07, -0.15);
  packGroup.add(backPocket);

  for (const s of [-1, 1]) {
    const sidePocket = cMesh(new THREE.BoxGeometry(0.06, 0.2, 0.15), blueDark);
    sidePocket.position.set(s * 0.26, -0.07, 0);
    packGroup.add(sidePocket);

    const buckle = cMesh(new THREE.BoxGeometry(0.045, 0.07, 0.02), brass);
    buckle.position.set(s * 0.13, 0.15, -0.125);
    packGroup.add(buckle);
  }

  // Bedroll strapped on top of backpack
  const bed = cMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.52, 10), roll);
  bed.rotation.z = Math.PI / 2;
  bed.position.set(0, 0.43, -0.01);
  packGroup.add(bed);
  for (const s of [-1, 1]) {
    const rollStrap = cMesh(new THREE.TorusGeometry(0.108, 0.016, 6, 12), strapMat);
    rollStrap.rotation.y = Math.PI / 2;
    rollStrap.position.set(s * 0.16, 0.43, -0.01);
    packGroup.add(rollStrap);
  }

  // Warm hanging lantern on bracket
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(0.28, 0.18, -0.08);
  packGroup.add(lanternPivot);
  rig.lantern = lanternPivot;

  const hook = cMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.13, 6), dark);
  hook.position.set(0, -0.06, -0.04);
  lanternPivot.add(hook);

  const lanternCap = cMesh(new THREE.ConeGeometry(0.11, 0.07, 8), dark);
  lanternCap.position.set(0, -0.13, -0.04);
  lanternPivot.add(lanternCap);

  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.14, 8), glowMat(0xffc878, 3.2));
  lanternGlass.position.set(0, -0.21, -0.04);
  lanternPivot.add(lanternGlass);

  const lanternBase = cMesh(new THREE.CylinderGeometry(0.075, 0.085, 0.04, 8), dark);
  lanternBase.position.set(0, -0.29, -0.04);
  lanternPivot.add(lanternBase);

  const lanternLight = new THREE.PointLight(0xffc27a, 14, 10, 2);
  lanternLight.position.set(0.3, 0.95, -0.25);
  hero.add(lanternLight);
  rig.lanternLight = lanternLight;

  // Head assembly (all front layers strictly ordered in Z with gaps)
  const head = new THREE.Group();
  head.position.y = 1.78;
  upper.add(head);
  rig.head = head;

  // Skull front is at z = +0.27, top is at y = +0.27
  const skull = cMesh(new THREE.BoxGeometry(0.62, 0.5, 0.54), white);
  skull.position.y = 0.02;
  head.add(skull);

  const crown = cMesh(new THREE.BoxGeometry(0.52, 0.06, 0.44), grey);
  crown.position.y = 0.3;
  head.add(crown);

  // Dark visor bezel (z from 0.272 to 0.302)
  const visorRim = cMesh(new THREE.BoxGeometry(0.54, 0.35, 0.03), dark);
  visorRim.position.set(0, 0.02, 0.287);
  head.add(visorRim);

  // Visor screen (z from 0.304 to 0.324)
  const vis = cMesh(new THREE.BoxGeometry(0.48, 0.29, 0.02), visorMat);
  vis.position.set(0, 0.02, 0.314);
  head.add(vis);

  // Glowing cyan eyes + spark + ear pods (eyes at z = 0.335, spark at z = 0.348)
  rig.eyes = [];
  for (const s of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(s * 0.125, 0.035, 0.335);
    head.add(eyeGroup);

    const eyeMain = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.125, 0.012), cyan);
    eyeGroup.add(eyeMain);

    const eyeSpark = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.01), glowMat(0xffffff, 2.0));
    eyeSpark.position.set(s * 0.018, 0.028, 0.012);
    eyeGroup.add(eyeSpark);

    rig.eyes.push(eyeGroup);

    // Side headphone ear pods (outside skull x = +/-0.31)
    const earBase = cMesh(new THREE.CylinderGeometry(0.125, 0.125, 0.05, 10), slate);
    earBase.rotation.z = Math.PI / 2;
    earBase.position.set(s * 0.335, 0.02, 0);
    head.add(earBase);

    const earGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 10), orange);
    earGlow.rotation.z = Math.PI / 2;
    earGlow.position.set(s * 0.37, 0.02, 0);
    head.add(earGlow);
  }

  // Small cyan smile indicator inside visor (at z = 0.335)
  const smile = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.012), softCyan);
  smile.position.set(0, -0.065, 0.335);
  head.add(smile);

  // Antenna with base + glowing orange bulb
  const antBase = cMesh(new THREE.CylinderGeometry(0.055, 0.075, 0.06, 8), slate);
  antBase.position.y = 0.36;
  head.add(antBase);

  const antStem = cMesh(new THREE.CylinderGeometry(0.018, 0.024, 0.24, 8), grey);
  antStem.position.y = 0.51;
  head.add(antStem);

  rig.bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.078, 1), orange);
  rig.bulb.position.y = 0.65;
  head.add(rig.bulb);

  // Articulated arms
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.43, 1.26, 0);
    upper.add(arm);

    const upperArm = cMesh(new THREE.CylinderGeometry(0.075, 0.068, 0.23, 8), white);
    upperArm.position.y = -0.13;
    arm.add(upperArm);

    const elbow = cMesh(new THREE.SphereGeometry(0.068, 8, 8), dark);
    elbow.position.y = -0.26;
    arm.add(elbow);

    const forearm = cMesh(new THREE.CylinderGeometry(0.07, 0.08, 0.21, 8), grey);
    forearm.position.y = -0.39;
    arm.add(forearm);

    const hand = cMesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), dark);
    hand.position.y = -0.53;
    arm.add(hand);

    rig[s < 0 ? 'armL' : 'armR'] = arm;
  }

  // Articulated legs + explorer boots
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.16, 0.62, 0);
    fallbackRoot.add(leg);

    const thigh = cMesh(new THREE.CylinderGeometry(0.095, 0.085, 0.24, 8), white);
    thigh.position.y = -0.14;
    leg.add(thigh);

    const knee = cMesh(new THREE.SphereGeometry(0.078, 8, 8), dark);
    knee.position.y = -0.28;
    leg.add(knee);

    const shin = cMesh(new THREE.CylinderGeometry(0.085, 0.095, 0.21, 8), grey);
    shin.position.y = -0.41;
    leg.add(shin);

    const boot = cMesh(new THREE.BoxGeometry(0.22, 0.11, 0.34), dark);
    boot.position.set(0, -0.54, 0.05);
    leg.add(boot);

    const sole = cMesh(new THREE.BoxGeometry(0.23, 0.035, 0.35), slate);
    sole.position.set(0, -0.61, 0.05);
    leg.add(sole);

    rig[s < 0 ? 'legL' : 'legR'] = leg;
  }
})();

// Optional .glb loader with AnimationMixer (Idle, Walk, ClimbLadder, Wave, Talk)
async function tryLoadHeroGLB(glbUrl = './models/pico.glb') {
  let GLTFLoaderClass = null;
  try {
    const mod = await import('three/addons/loaders/GLTFLoader.js');
    GLTFLoaderClass = mod.GLTFLoader;
  } catch (_) {
    try {
      const mod2 = await import('../vendor/GLTFLoader.js');
      GLTFLoaderClass = mod2.GLTFLoader;
    } catch (_e) {
      return;
    }
  }
  if (!GLTFLoaderClass) return;

  const loader = new GLTFLoaderClass();
  loader.load(
    glbUrl,
    (gltf) => {
      const model = gltf.scene;
      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      if (rig.fallbackRoot) rig.fallbackRoot.visible = false;
      hero.add(model);

      if (gltf.animations && gltf.animations.length > 0) {
        gltfMixer = new THREE.AnimationMixer(model);
        const findClip = (names) => {
          for (const name of names) {
            const exact = THREE.AnimationClip.findByName(gltf.animations, name);
            if (exact) return exact;
            const ci = gltf.animations.find((c) => c.name.toLowerCase().includes(name.toLowerCase()));
            if (ci) return ci;
          }
          return null;
        };
        const map = {
          Idle: ['Idle'],
          Walk: ['Walk', 'Run'],
          ClimbLadder: ['ClimbLadder', 'Climb'],
          Wave: ['Wave'],
          Talk: ['Talk', 'Speak'],
        };
        for (const [key, candidates] of Object.entries(map)) {
          const clip = findClip(candidates);
          if (clip) gltfActions[key] = gltfMixer.clipAction(clip);
        }
        playGltfClip('Idle');
      }
    },
    undefined,
    () => {}
  );
}
window.loadPicoGLB = tryLoadHeroGLB;
if (window.USE_PICO_GLB) tryLoadHeroGLB();

function playGltfClip(name) {
  if (!gltfMixer) return;
  const next = gltfActions[name] || gltfActions.Idle;
  if (!next || next === activeGltfAction) return;
  next.reset().fadeIn(0.2).play();
  if (activeGltfAction) activeGltfAction.fadeOut(0.2);
  activeGltfAction = next;
}

/* =====================================================================
   TASK 3: SECOND CHARACTER — USER-CONTROLLED VISITOR (Traveller)
   (All meshes separated in depth so there is zero Z-fighting/flicker)
   ===================================================================== */
const visitor = new THREE.Group();
scene.add(visitor);
visitor.userData = {
  mode: 'idle',
  freq: 8.5,
  phase: 0,
  faceY: -0.35,
  wave: 0,
  floor: 'deck',     // 'ledge' | 'ladder' | 'deck'
  station: 0,
  lastClimbDir: -1,
};
const vRig = {};

(function buildVisitor() {
  const skin = mat(0xf4c49c, { flatShading: true, roughness: 0.65 });
  const hairMat = mat(0x2b1d16, { flatShading: true, roughness: 0.8 });
  const capRed = mat(0xd9483b, { flatShading: true, roughness: 0.6 });
  const capFront = mat(0xfaf4e8, { flatShading: true, roughness: 0.6 });
  const jacket = mat(0x257a8a, { flatShading: true, roughness: 0.65 });
  const shirt = mat(0xf7eed7, { flatShading: true, roughness: 0.7 });
  const pants = mat(0x374760, { flatShading: true, roughness: 0.75 });
  const boots = mat(0x5c3a24, { flatShading: true, roughness: 0.7 });
  const soleMat = mat(0x261a12, { flatShading: true, roughness: 0.85 });
  const packCanvas = mat(0xd68938, { flatShading: true, roughness: 0.7 });
  const packFlapMat = mat(0xa86420, { flatShading: true, roughness: 0.75 });
  const eyeMat = mat(0x181824, { flatShading: false, roughness: 0.2 });

  const cMesh = (geo, material) => mesh(geo, material, { cast: true, receive: false });

  const upper = new THREE.Group();
  visitor.add(upper);
  vRig.upper = upper;

  // Hips
  const hips = cMesh(new THREE.BoxGeometry(0.4, 0.16, 0.26), pants);
  hips.position.y = 0.68;
  upper.add(hips);

  // Jacket torso (front at z ~ 0.21) + inner shirt panel in front (z = 0.225)
  const torso = cMesh(new THREE.CylinderGeometry(0.26, 0.22, 0.54, 8), jacket);
  torso.position.y = 1.05;
  torso.scale.set(1.04, 1, 0.8);
  upper.add(torso);

  const shirtFront = cMesh(new THREE.BoxGeometry(0.16, 0.48, 0.025), shirt);
  shirtFront.position.set(0, 1.05, 0.222);
  upper.add(shirtFront);

  const collar = cMesh(new THREE.TorusGeometry(0.175, 0.04, 6, 10), jacket);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.34;
  upper.add(collar);

  // Traveller backpack + top flap + sleeping roll
  const pack = new THREE.Group();
  pack.position.set(0, 1.05, -0.32);
  upper.add(pack);

  const packBox = cMesh(new THREE.BoxGeometry(0.4, 0.46, 0.2), packCanvas);
  pack.add(packBox);

  const flap = cMesh(new THREE.BoxGeometry(0.42, 0.09, 0.22), packFlapMat);
  flap.position.y = 0.27;
  pack.add(flap);

  const pouch = cMesh(new THREE.BoxGeometry(0.26, 0.2, 0.06), packFlapMat);
  pouch.position.set(0, -0.06, -0.13);
  pack.add(pouch);

  const roll = cMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.44, 8), mat(0x528c5c));
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, 0.39, 0);
  pack.add(roll);

  // Head + hair + explorer cap (non-overlapping radii & positions)
  const head = new THREE.Group();
  head.position.y = 1.66;
  upper.add(head);
  vRig.head = head;

  const neck = cMesh(new THREE.CylinderGeometry(0.085, 0.095, 0.14, 8), skin);
  neck.position.y = -0.24;
  head.add(neck);

  const skull = cMesh(new THREE.SphereGeometry(0.25, 16, 12), skin);
  head.add(skull);

  // Hair on back of head only
  const hairBack = cMesh(new THREE.BoxGeometry(0.44, 0.22, 0.22), hairMat);
  hairBack.position.set(0, -0.02, -0.12);
  head.add(hairBack);

  // Eyes (at z = 0.255, outside skull radius 0.25)
  vRig.eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    eye.scale.set(1, 1.35, 0.5);
    eye.position.set(s * 0.09, 0.015, 0.248);
    head.add(eye);
    vRig.eyes.push(eye);

    const ear = cMesh(new THREE.SphereGeometry(0.045, 8, 8), skin);
    ear.position.set(s * 0.255, 0, 0);
    head.add(ear);
  }

  // Explorer cap sitting on top of head
  const capGroup = new THREE.Group();
  capGroup.position.y = 0.08;
  capGroup.rotation.x = -0.05;
  head.add(capGroup);

  const capDome = cMesh(new THREE.CylinderGeometry(0.22, 0.265, 0.18, 12), capRed);
  capDome.position.y = 0.08;
  capGroup.add(capDome);

  const capTop = cMesh(new THREE.BoxGeometry(0.38, 0.05, 0.38), capRed);
  capTop.position.y = 0.17;
  capGroup.add(capTop);

  const capPatch = cMesh(new THREE.BoxGeometry(0.16, 0.09, 0.025), capFront);
  capPatch.position.set(0, 0.09, 0.26);
  capGroup.add(capPatch);

  const capBrim = cMesh(new THREE.BoxGeometry(0.4, 0.03, 0.24), capRed);
  capBrim.position.set(0, 0.0, 0.26);
  capBrim.rotation.x = 0.08;
  capGroup.add(capBrim);

  // Arms
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.34, 1.25, 0);
    upper.add(arm);

    const sleeve = cMesh(new THREE.CapsuleGeometry(0.07, 0.25, 4, 8), jacket);
    sleeve.position.y = -0.21;
    arm.add(sleeve);

    const hand = cMesh(new THREE.SphereGeometry(0.072, 8, 8), skin);
    hand.position.y = -0.44;
    arm.add(hand);

    vRig[s < 0 ? 'armL' : 'armR'] = arm;
  }

  // Legs + hiking boots
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.14, 0.62, 0);
    visitor.add(leg);

    const trouser = cMesh(new THREE.CapsuleGeometry(0.088, 0.27, 4, 8), pants);
    trouser.position.y = -0.25;
    leg.add(trouser);

    const boot = cMesh(new THREE.BoxGeometry(0.19, 0.11, 0.3), boots);
    boot.position.set(0, -0.53, 0.05);
    leg.add(boot);

    const sole = cMesh(new THREE.BoxGeometry(0.2, 0.035, 0.31), soleMat);
    sole.position.set(0, -0.595, 0.05);
    leg.add(sole);

    vRig[s < 0 ? 'legL' : 'legR'] = leg;
  }
})();

/* =====================================================================
   TWEENS + CHARACTER ANIMATION
   ===================================================================== */
let timeScale = 1;
const tweens = [];
function tween(dur, fn) {
  return new Promise((res) => tweens.push({ t: 0, dur: Math.max(dur, 0.001), fn, res }));
}
function stepTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(tw.t / tw.dur, 1);
    tw.fn(k);
    if (k >= 1) { tweens.splice(i, 1); tw.res(); }
  }
}
const wait = (s) => tween(s, () => {});
const lerpTo = (o, key, target, k) => { o[key] += (target - o[key]) * k; };

function animateHero(dt, time) {
  const u = hero.userData;
  u.phase += dt * u.freq;
  const p = u.phase, k = 1 - Math.exp(-dt * 14);
  let lL = 0, lR = 0, aL = 0, aR = 0, bob = 0, hz = 0;

  if (u.mode === 'walk') {
    lL = Math.sin(p) * 0.75; lR = -lL; aL = -Math.sin(p) * 0.6; aR = -aL;
    bob = Math.abs(Math.sin(p)) * 0.07;
  } else if (u.mode === 'climb') {
    lL = -0.9 + Math.sin(p) * 0.5; lR = -0.9 - Math.sin(p) * 0.5;
    aL = -2.55 + Math.sin(p + Math.PI) * 0.45; aR = -2.55 + Math.sin(p) * 0.45;
  } else {
    aL = Math.sin(time * 1.6) * 0.05; aR = -aL;
    bob = Math.sin(time * 2) * 0.02;
    if (u.talking) { aR = -0.8 + Math.sin(time * 6) * 0.35; hz = Math.sin(time * 4) * 0.08; }
    if (u.wave > 0) { aR = -2.7 + Math.sin(time * 12) * 0.35; u.wave -= dt; }
  }

  if (gltfMixer) {
    if (u.mode === 'climb') playGltfClip('ClimbLadder');
    else if (u.mode === 'walk') playGltfClip('Walk');
    else if (u.wave > 0) playGltfClip('Wave');
    else if (u.talking) playGltfClip('Talk');
    else playGltfClip('Idle');
    gltfMixer.update(dt);
  }

  lerpTo(rig.legL.rotation, 'x', lL, k); lerpTo(rig.legR.rotation, 'x', lR, k);
  lerpTo(rig.armL.rotation, 'x', aL, k); lerpTo(rig.armR.rotation, 'x', aR, k);
  rig.upper.position.y += (bob - rig.upper.position.y) * k;
  lerpTo(rig.head.rotation, 'z', hz, k);
  rig.bulb.material.emissiveIntensity = 1.8 + Math.sin(time * 5) * 0.7;
  if (rig.chestScreen) {
    rig.chestScreen.material.emissiveIntensity = u.talking
      ? 2.2 + Math.sin(time * 10) * 0.6
      : 2.0 + Math.sin(time * 3) * 0.25;
  }
  if (rig.scarfTail) {
    const sway = u.mode === 'walk' ? 0.32 + Math.sin(p * 2) * 0.16 : 0.08 + Math.sin(time * 2.5) * 0.04;
    lerpTo(rig.scarfTail.rotation, 'x', sway, k);
  }
  if (rig.lantern) {
    const lSway = u.mode === 'walk' ? Math.sin(p) * 0.2 : Math.sin(time * 2.2) * 0.04;
    lerpTo(rig.lantern.rotation, 'z', lSway, k);
  }
  const blink = (time % 3.8) > 3.66 ? 0.12 : 1;
  rig.eyes.forEach((e) => (e.scale.y = blink));

  const d = u.faceY - hero.rotation.y;
  const ang = Math.atan2(Math.sin(d), Math.cos(d));
  hero.rotation.y += ang * (1 - Math.exp(-dt * 10));
}

function animateVisitor(dt, time) {
  const u = visitor.userData;
  u.phase += dt * u.freq;
  const p = u.phase, k = 1 - Math.exp(-dt * 14);
  let lL = 0, lR = 0, aL = 0, aR = 0, bob = 0;

  if (u.mode === 'walk') {
    lL = Math.sin(p) * 0.72; lR = -lL; aL = -Math.sin(p) * 0.58; aR = -aL;
    bob = Math.abs(Math.sin(p)) * 0.065;
  } else if (u.mode === 'climb') {
    lL = -0.85 + Math.sin(p) * 0.48; lR = -0.85 - Math.sin(p) * 0.48;
    aL = -2.5 + Math.sin(p + Math.PI) * 0.42; aR = -2.5 + Math.sin(p) * 0.42;
  } else {
    aL = Math.sin(time * 1.5 + 1) * 0.04; aR = -aL;
    bob = Math.sin(time * 2.1 + 0.5) * 0.018;
    if (u.wave > 0) { aR = -2.6 + Math.sin(time * 11) * 0.35; u.wave -= dt; }
  }

  lerpTo(vRig.legL.rotation, 'x', lL, k); lerpTo(vRig.legR.rotation, 'x', lR, k);
  lerpTo(vRig.armL.rotation, 'x', aL, k); lerpTo(vRig.armR.rotation, 'x', aR, k);
  vRig.upper.position.y += (bob - vRig.upper.position.y) * k;
  const blink = ((time + 1.4) % 4.1) > 3.95 ? 0.12 : 1;
  vRig.eyes.forEach((e) => (e.scale.y = 1.35 * blink));

  const d = u.faceY - visitor.rotation.y;
  const ang = Math.atan2(Math.sin(d), Math.cos(d));
  visitor.rotation.y += ang * (1 - Math.exp(-dt * 10));
}

/* =====================================================================
   SPEECH BUBBLE + PAGE PANEL + NAV
   ===================================================================== */
const bubble = $('#bubble'), bubbleText = $('#bubbleText'), panel = $('#panel');
$('#bubbleName').textContent = bot.name;
let speakTok = 0;

async function speak(text, opts = {}) {
  const tok = ++speakTok;
  bubble.classList.remove('hidden');
  bubbleText.textContent = '';
  hero.userData.talking = !opts.quiet;
  for (let i = 1; i <= text.length; i++) {
    if (tok !== speakTok) return;
    bubbleText.textContent = text.slice(0, i);
    await sleep(22 / timeScale);
  }
  if (tok === speakTok) hero.userData.talking = false;
  if (opts.autoHide) {
    await sleep(opts.autoHide);
    if (tok === speakTok) bubble.classList.add('hidden');
  }
}
function hideBubble() {
  speakTok++;
  bubble.classList.add('hidden');
  hero.userData.talking = false;
}

const nav = $('#navlinks');
pages.forEach((p, i) => {
  const b = document.createElement('button');
  b.textContent = p.label; b.dataset.i = i;
  b.addEventListener('click', () => travel(i));
  nav.appendChild(b);
});
function markNav(i) {
  [...nav.children].forEach((b, k) => b.classList.toggle('active', k === i));
  $('#progress').textContent = `Stop ${i + 1} / ${N}`;
}
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) travel(pages.findIndex((p) => p.id === go.dataset.go));
});

function showPanel(i) {
  panel.innerHTML = pages[i].html;
  panel.scrollTop = 0;
  panel.classList.remove('hidden');
}
function hidePanel() { panel.classList.add('hidden'); }

/* =====================================================================
   TASK 1 & TASK 3: TRAVEL STATE MACHINE + VISITOR & PICO COORDINATION
   ===================================================================== */
let here = 0, desired = 0, atBottom = false, busy = false;
let explainedStation = -1;

const startHash = pages.findIndex((p) => p.id === location.hash.slice(1));
if (startHash >= 0) { here = desired = startHash; }

const quips = [
  "Careful — this bridge is older than my firmware.",
  "Don't look down. I can't either. No downward camera!",
  "A few planks are missing. Just step on the ones that exist.",
  "Creaky, but it has held every visitor so far.",
  "Nice view, right? The river is very far down.",
];
let quipI = 0;
let lastBridgeQuip = -1;

function moveCharTo(char, x, y, z, speed, mode = 'walk', freq = 8) {
  const from = char.position.clone();
  const to = new THREE.Vector3(x, y, z);
  const d = from.distanceTo(to);
  if (d < 0.005) {
    char.position.copy(to);
    return Promise.resolve();
  }
  char.userData.mode = mode;
  char.userData.freq = freq;
  return tween(d / speed, (k) => char.position.lerpVectors(from, to, k));
}

function presentStation(i) {
  here = i;
  desired = i;
  atBottom = true;
  visitor.userData.station = i;
  hero.userData.station = i;
  markNav(i);
  document.body.dataset.state = 'rest';
  $('#skip').classList.add('hidden');
  history.replaceState(null, '', '#' + pages[i].id);
  showPanel(i);
  if (explainedStation !== i) {
    explainedStation = i;
    hero.userData.wave = 1.2;
    speak(pages[i].say);
  }
}

function leaveLedgeState() {
  if (!atBottom && document.body.dataset.state === 'travel') return;
  atBottom = false;
  explainedStation = -1;
  document.body.dataset.state = 'travel';
  hidePanel();
  hideBubble();
}

/* ---------- Coordinated Auto-Travel Moves (Visitor + Pico) ---------- */
async function walkDeck(i, toX, dir) {
  visitor.userData.floor = 'deck';
  hero.userData.floor = 'deck';
  const vFace = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
  visitor.userData.faceY = vFace;
  hero.userData.faceY = vFace;

  const picoTargetX = clamp(
    toX - (dir || 1) * 1.15,
    stationX(i) - DECK_HALF + 0.4,
    stationX(i) + DECK_HALF - 0.4
  );

  await Promise.all([
    moveCharTo(visitor, toX, DECK_Y, 0, 3.5, 'walk', 8.6),
    moveCharTo(hero, picoTargetX, DECK_Y, 0, 3.5, 'walk', 8.6),
  ]);
}

async function descend(i) {
  const lx = ladderX(i);

  // 1. Both approach the top of the ladder
  visitor.userData.faceY = 0;
  hero.userData.faceY = 0;
  await Promise.all([
    moveCharTo(visitor, lx, DECK_Y, 0.9, 2.5, 'walk', 7.2),
    moveCharTo(hero, lx - 1.1, DECK_Y, 0.4, 2.5, 'walk', 7.2),
  ]);

  visitor.userData.mode = 'idle';
  hero.userData.mode = 'idle';
  visitor.userData.faceY = Math.PI;
  await wait(0.25);

  // 2. Visitor climbs down first while Pico steps to ladder and follows down
  visitor.userData.floor = 'ladder';
  visitor.userData.station = i;
  hero.userData.station = i;

  const visitorClimb = (async () => {
    await moveCharTo(visitor, lx, DECK_Y - 1.0, LADDER_Z, 2.0, 'climb', 7.2);
    await moveCharTo(visitor, lx, 0, LADDER_Z, 3.0, 'climb', 7.6);
    visitor.userData.floor = 'ledge';
    const vx = visitorStandX(i);
    visitor.userData.faceY = Math.atan2(vx - lx, STAND_Z - LADDER_Z);
    await moveCharTo(visitor, vx, 0, STAND_Z, 2.6, 'walk', 8.0);
    visitor.userData.faceY = -0.35;
    visitor.userData.mode = 'idle';
  })();

  const picoClimb = (async () => {
    await wait(0.45);
    hero.userData.faceY = 0;
    await moveCharTo(hero, lx, DECK_Y, 0.9, 2.4, 'walk', 7.2);
    hero.userData.faceY = Math.PI;
    hero.userData.floor = 'ladder';
    await moveCharTo(hero, lx, DECK_Y - 1.0, LADDER_Z, 2.0, 'climb', 7.2);
    await moveCharTo(hero, lx, 0, LADDER_Z, 3.1, 'climb', 7.6);
    hero.userData.floor = 'ledge';
    const px = standX(i);
    hero.userData.faceY = Math.atan2(px - lx, STAND_Z - LADDER_Z);
    await moveCharTo(hero, px, 0, STAND_Z, 2.6, 'walk', 8.0);
    hero.userData.faceY = 0.45;
    hero.userData.mode = 'idle';
  })();

  await Promise.all([visitorClimb, picoClimb]);
  await wait(0.2);
}

async function climbUp(i) {
  const lx = ladderX(i);
  leaveLedgeState();

  const visitorUp = (async () => {
    visitor.userData.faceY = Math.atan2(lx - visitor.position.x, LADDER_Z - visitor.position.z);
    await moveCharTo(visitor, lx, 0, LADDER_Z, 2.6, 'walk', 8.0);
    visitor.userData.mode = 'idle';
    visitor.userData.faceY = Math.PI;
    await wait(0.2);
    visitor.userData.floor = 'ladder';
    await moveCharTo(visitor, lx, DECK_Y - 1.0, LADDER_Z, 3.0, 'climb', 7.6);
    await moveCharTo(visitor, lx, DECK_Y, 0.9, 2.0, 'climb', 7.2);
    visitor.userData.floor = 'deck';
    await moveCharTo(visitor, lx, DECK_Y, 0, 2.4, 'walk', 7.2);
    visitor.userData.mode = 'idle';
  })();

  const picoUp = (async () => {
    await wait(0.45);
    hero.userData.faceY = Math.atan2(lx - hero.position.x, LADDER_Z - hero.position.z);
    await moveCharTo(hero, lx, 0, LADDER_Z, 2.6, 'walk', 8.0);
    hero.userData.faceY = Math.PI;
    hero.userData.floor = 'ladder';
    await moveCharTo(hero, lx, DECK_Y - 1.0, LADDER_Z, 3.1, 'climb', 7.6);
    await moveCharTo(hero, lx, DECK_Y, 0.9, 2.0, 'climb', 7.2);
    hero.userData.floor = 'deck';
    await moveCharTo(hero, lx - 1.1, DECK_Y, 0, 2.4, 'walk', 7.2);
    hero.userData.mode = 'idle';
  })();

  await Promise.all([visitorUp, picoUp]);
}

async function crossBridge(i, dir) {
  const b = dir > 0 ? i : i - 1;
  const { xa, xb, len } = bridgeInfo(b);
  const from = dir > 0 ? xa : xb, to = dir > 0 ? xb : xa;
  const faceAng = dir > 0 ? Math.PI / 2 : -Math.PI / 2;

  visitor.userData.floor = 'deck';
  hero.userData.floor = 'deck';
  visitor.userData.faceY = faceAng;
  hero.userData.faceY = faceAng;
  visitor.userData.mode = 'walk';
  visitor.userData.freq = 9.2;
  hero.userData.mode = 'walk';
  hero.userData.freq = 9.2;

  const picoStartX = hero.position.x;
  speak(quips[quipI++ % quips.length], { autoHide: 2600, quiet: true });
  await tween(len / 3.6, (k) => {
    const vx = from + (to - from) * k;
    const vt = clamp((vx - xa) / len, 0, 1);
    visitor.position.set(vx, bridgeY(vt), 0);

    const trailTarget = vx - dir * 1.25;
    const px = THREE.MathUtils.lerp(picoStartX, trailTarget, Math.min(1, k * 3));
    const pt = clamp((px - xa) / len, 0, 1);
    hero.position.set(px, surfaceYOnUpper(px), 0);
    if (px >= xa && px <= xb) hero.position.y = bridgeY(pt);
  });
  hideBubble();
}

/* ---------- TASK 1 BUG-FIXED travel() & runTravel() ---------- */
function travel(i) {
  if (i < 0 || i >= N) return;

  // BUG FIX #1: Clicking the current page while already resting on its ledge does nothing.
  if (!busy && here === i && atBottom && visitor.userData.floor === 'ledge') {
    markNav(i);
    return;
  }

  desired = i;
  markNav(i);
  if (!busy) runTravel();
}

async function runTravel() {
  if (here === desired && atBottom && visitor.userData.floor === 'ledge') {
    presentStation(here);
    return;
  }

  busy = true;
  document.body.dataset.state = 'travel';
  $('#skip').classList.remove('hidden');
  hidePanel();
  hideBubble();

  // If the user started auto-travel while manually partway on a ladder, finish that ladder first
  if (visitor.userData.floor === 'ladder' || hero.userData.floor === 'ladder') {
    const st = visitor.userData.station;
    here = st;
    if (st === desired) {
      await descend(st);
      atBottom = true;
    } else {
      await climbUp(st);
      atBottom = false;
    }
  } else {
    atBottom = visitor.userData.floor === 'ledge';
  }

  for (;;) {
    // BUG FIX #2: Re-check at every step so if the current station was clicked mid-travel,
    // we finish the current move and descend onto `here`'s ledge without crossing a bridge.
    if (here === desired && atBottom) break;

    if (here === desired && !atBottom) {
      const dirToLadder = Math.sign(ladderX(here) - visitor.position.x) || 1;
      await walkDeck(here, ladderX(here), dirToLadder);
      if (here === desired) {
        await descend(here);
        atBottom = true;
      }
      continue;
    }

    if (atBottom) {
      await climbUp(here);
      atBottom = false;
      // Re-check immediately in case user clicked `here` while climbing up
      if (here === desired) continue;
    }

    const dir = Math.sign(desired - here);
    if (dir === 0) continue;

    await walkDeck(here, edgeX(here, dir), dir);
    // Re-check before stepping onto the bridge in case user clicked `here` during walkDeck
    if (here === desired) continue;

    await crossBridge(here, dir);
    here += dir;
    visitor.userData.station = here;
    hero.userData.station = here;

    await walkDeck(here, ladderX(here), dir);
  }

  busy = false;
  timeScale = 1;
  presentStation(here);
}

/* =====================================================================
   MANUAL GAME CONTROLS FOR VISITOR (Keyboard WASD/Arrows + Mobile Touch)
   ===================================================================== */
const keys = { left: false, right: false, up: false, down: false };

function setInputDir(dir, isDown) {
  if (dir in keys) keys[dir] = isDown;
  const btn = document.querySelector(`#touchControls [data-dir="${dir}"]`);
  if (btn) btn.classList.toggle('pressed', isDown);
}

window.addEventListener('keydown', (e) => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  if (e.code === 'Space') { timeScale = 3.5; e.preventDefault(); return; }

  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { setInputDir('left', true); e.preventDefault(); }
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { setInputDir('right', true); e.preventDefault(); }
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { setInputDir('up', true); e.preventDefault(); }
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { setInputDir('down', true); e.preventDefault(); }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') { timeScale = 1; return; }
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setInputDir('left', false);
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setInputDir('right', false);
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setInputDir('up', false);
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setInputDir('down', false);
});

window.addEventListener('blur', () => {
  setInputDir('left', false);
  setInputDir('right', false);
  setInputDir('up', false);
  setInputDir('down', false);
  timeScale = 1;
});

document.querySelectorAll('#touchControls .tbtn').forEach((btn) => {
  const dir = btn.dataset.dir;
  const start = (e) => { e.preventDefault(); setInputDir(dir, true); };
  const end = (e) => { e.preventDefault(); setInputDir(dir, false); };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
  btn.addEventListener('pointerleave', end);
});

const skipBtn = $('#skip');
skipBtn.addEventListener('pointerdown', () => (timeScale = 3.5));
skipBtn.addEventListener('pointerup', () => (timeScale = 1));
skipBtn.addEventListener('pointerleave', () => (timeScale = 1));

function updateVisitorManual(dt) {
  if (busy) return; // Driven deterministically by runTravel()

  const u = visitor.userData;
  const dxInput = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const dyInput = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
  const walkSpeed = 4.2;
  const climbSpeed = 3.4;

  if (u.floor === 'ledge') {
    const st = u.station;
    const lx = ladderX(st);

    // Climb up when pressing Up near the ladder
    if (dyInput > 0 && Math.abs(visitor.position.x - lx) < 1.35) {
      visitor.position.x += (lx - visitor.position.x) * Math.min(1, dt * 12);
      if (Math.abs(visitor.position.x - lx) < 0.25) {
        visitor.position.set(lx, 0.1, LADDER_Z);
        u.floor = 'ladder';
        u.lastClimbDir = 1;
        u.faceY = Math.PI;
        u.mode = 'climb';
        leaveLedgeState();
        return;
      }
      u.mode = 'walk';
      u.faceY = lx >= visitor.position.x ? Math.PI / 2 : -Math.PI / 2;
      return;
    }

    if (dxInput !== 0) {
      const minX = stationX(st) - LEDGE_HALF;
      const maxX = stationX(st) + LEDGE_HALF;
      visitor.position.x = clamp(visitor.position.x + dxInput * walkSpeed * dt, minX, maxX);
      visitor.position.y = 0;
      visitor.position.z = STAND_Z;
      u.faceY = dxInput > 0 ? Math.PI / 2 : -Math.PI / 2;
      u.mode = 'walk';
    } else {
      u.mode = 'idle';
      u.faceY = -0.35;
    }
  } else if (u.floor === 'ladder') {
    const st = u.station;
    const lx = ladderX(st);
    visitor.position.x = lx;
    visitor.position.z = LADDER_Z;
    u.faceY = Math.PI;

    if (dyInput !== 0) {
      u.lastClimbDir = Math.sign(dyInput);
      visitor.position.y += dyInput * climbSpeed * dt;
      u.mode = 'climb';
      if (visitor.position.y >= DECK_Y) {
        visitor.position.set(lx, DECK_Y, 0);
        u.floor = 'deck';
        u.mode = 'idle';
        u.faceY = 0;
      } else if (visitor.position.y <= 0) {
        visitor.position.set(visitorStandX(st), 0, STAND_Z);
        u.floor = 'ledge';
        u.mode = 'idle';
        u.faceY = -0.35;
        here = st;
        desired = st;
        atBottom = true;
      }
    } else {
      u.mode = 'climb';
      u.phase -= dt * u.freq;
    }
  } else if (u.floor === 'deck') {
    const nearSt = nearestStationIndex(visitor.position.x);
    const lx = ladderX(nearSt);

    // Climb down when pressing Down near a ladder
    if (dyInput < 0 && Math.abs(visitor.position.x - lx) < 1.35) {
      visitor.position.x += (lx - visitor.position.x) * Math.min(1, dt * 12);
      if (Math.abs(visitor.position.x - lx) < 0.25) {
        u.station = nearSt;
        here = nearSt;
        visitor.position.set(lx, DECK_Y - 0.1, LADDER_Z);
        u.floor = 'ladder';
        u.lastClimbDir = -1;
        u.faceY = Math.PI;
        u.mode = 'climb';
        return;
      }
      u.mode = 'walk';
      u.faceY = lx >= visitor.position.x ? Math.PI / 2 : -Math.PI / 2;
      return;
    }

    if (dxInput !== 0) {
      const minX = stationX(0) - DECK_HALF + 0.4;
      const maxX = stationX(N - 1) + DECK_HALF - 0.4;
      visitor.position.x = clamp(visitor.position.x + dxInput * walkSpeed * dt, minX, maxX);
      visitor.position.y = surfaceYOnUpper(visitor.position.x);
      visitor.position.z = 0;
      u.faceY = dxInput > 0 ? Math.PI / 2 : -Math.PI / 2;
      u.mode = 'walk';

      const curSt = nearestStationIndex(visitor.position.x);
      if (Math.abs(visitor.position.x - stationX(curSt)) < DECK_HALF) {
        here = curSt;
        desired = curSt;
        u.station = curSt;
        markNav(curSt);
      }

      for (let b = 0; b < N - 1; b++) {
        const { xa, xb } = bridgeInfo(b);
        if (visitor.position.x > xa + 1.5 && visitor.position.x < xb - 1.5 && lastBridgeQuip !== b) {
          lastBridgeQuip = b;
          speak(quips[quipI++ % quips.length], { autoHide: 2600, quiet: true });
        }
      }
    } else {
      u.mode = 'idle';
    }
  }
}

/* =====================================================================
   PICO FOLLOWER FOR MANUAL GAMEPLAY (No ladder reversal / no jitter)
   ===================================================================== */
function movePicoHoriz(goalX, ySurf, zPos, speed, dt, idleFaceY) {
  const pu = hero.userData;
  const dx = goalX - hero.position.x;
  const absDx = Math.abs(dx);

  if (!pu.moving && absDx > 0.22) pu.moving = true;
  if (pu.moving && absDx < 0.05) {
    hero.position.x = goalX;
    pu.moving = false;
  }

  if (pu.moving) {
    hero.position.x += Math.sign(dx) * Math.min(absDx, speed * dt);
    pu.faceY = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
    pu.mode = 'walk';
  } else {
    pu.mode = 'idle';
    pu.faceY = idleFaceY;
  }
  hero.position.y = typeof ySurf === 'function' ? ySurf(hero.position.x) : ySurf;
  hero.position.z = zPos;
}

function updatePicoFollower(dt) {
  if (busy) return; // Handled by coordinated tweens during runTravel()

  const pu = hero.userData;
  const vu = visitor.userData;
  const picoWalkSpeed = 4.3;
  const picoClimbSpeed = 3.4;

  const visitorHeadingToLedge =
    vu.floor === 'ledge' || (vu.floor === 'ladder' && vu.lastClimbDir < 0);
  const targetStation = vu.station;

  if (pu.floor === 'ledge') {
    const st = pu.station;
    if (!visitorHeadingToLedge || targetStation !== st) {
      // Visitor is climbing up or left this station -> Pico walks to ladder and climbs up
      const lx = ladderX(st);
      const dx = lx - hero.position.x;
      if (Math.abs(dx) > 0.12) {
        pu.moving = true;
        movePicoHoriz(lx, 0, STAND_Z, picoWalkSpeed, dt, 0);
      } else {
        hero.position.set(lx, 0.1, LADDER_Z);
        pu.floor = 'ladder';
        pu.moving = false;
        pu.faceY = Math.PI;
        pu.mode = 'climb';
      }
    } else {
      // Both on station `st`'s ledge
      let goalX = standX(st);
      if (Math.abs(visitor.position.x - goalX) < 1.15) {
        goalX = clamp(visitor.position.x - 1.35, stationX(st) - LEDGE_HALF + 0.3, stationX(st) + LEDGE_HALF - 0.3);
      }
      movePicoHoriz(goalX, 0, STAND_Z, picoWalkSpeed, dt, 0.45);
      if (!pu.moving && vu.floor === 'ledge' && explainedStation !== st) {
        presentStation(st);
      }
    }
  } else if (pu.floor === 'ladder') {
    const st = pu.station;
    const lx = ladderX(st);
    hero.position.x = lx;
    hero.position.z = LADDER_Z;
    pu.faceY = Math.PI;

    const wantDown = visitorHeadingToLedge && targetStation === st;
    if (wantDown) {
      // Climb down, but stay at least 1.2 units above Visitor if Visitor is still on the ladder
      const minAllowedY = vu.floor === 'ladder' && vu.station === st ? visitor.position.y + 1.2 : 0;
      if (hero.position.y > minAllowedY + 0.02) {
        hero.position.y = Math.max(minAllowedY, hero.position.y - picoClimbSpeed * dt);
        pu.mode = 'climb';
      } else {
        pu.mode = 'climb';
        pu.phase -= dt * pu.freq; // Hold rung while waiting for Visitor
      }
      if (hero.position.y <= 0.05 && vu.floor === 'ledge') {
        hero.position.set(lx, 0, STAND_Z);
        pu.floor = 'ledge';
        pu.station = st;
        pu.moving = true;
      }
    } else {
      // Climb up, but stay at least 1.2 units below Visitor if Visitor is still on the ladder
      const maxAllowedY = vu.floor === 'ladder' && vu.station === st ? visitor.position.y - 1.2 : DECK_Y;
      if (hero.position.y < maxAllowedY - 0.02) {
        hero.position.y = Math.min(maxAllowedY, hero.position.y + picoClimbSpeed * dt);
        pu.mode = 'climb';
      } else {
        pu.mode = 'climb';
        pu.phase -= dt * pu.freq; // Hold rung while waiting for Visitor
      }
      if (hero.position.y >= DECK_Y - 0.05 && vu.floor === 'deck') {
        hero.position.set(lx, DECK_Y, 0);
        pu.floor = 'deck';
        pu.moving = false;
      }
    }
  } else if (pu.floor === 'deck') {
    if (visitorHeadingToLedge && (vu.floor === 'ledge' || visitor.position.y < DECK_Y - 1.3)) {
      const lx = ladderX(targetStation);
      const dx = lx - hero.position.x;
      if (Math.abs(dx) > 0.12) {
        pu.moving = true;
        movePicoHoriz(lx, surfaceYOnUpper, 0, picoWalkSpeed, dt, 0);
      } else {
        pu.station = targetStation;
        hero.position.set(lx, DECK_Y - 0.1, LADDER_Z);
        pu.floor = 'ladder';
        pu.moving = false;
        pu.faceY = Math.PI;
        pu.mode = 'climb';
      }
    } else {
      const trailDir = vu.faceY >= 0 ? -1 : 1;
      const minX = stationX(0) - DECK_HALF + 0.4;
      const maxX = stationX(N - 1) + DECK_HALF - 0.4;
      const goalX = clamp(visitor.position.x + trailDir * 1.35, minX, maxX);
      const idleFace = visitor.position.x >= hero.position.x ? 0.5 : -0.5;
      movePicoHoriz(goalX, surfaceYOnUpper, 0, picoWalkSpeed, dt, idleFace);
    }
  }
}

/* =====================================================================
   CAMERA FOLLOW + LAYOUT
   ===================================================================== */
let camDist = 14, offX = 4.4, offY = 2.0, restBlend = 0;
const pointer = { x: 0, y: 0 };
window.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / innerWidth - 0.5) * 2;
  pointer.y = (e.clientY / innerHeight - 0.5) * 2;
});
function layout() {
  const a = innerWidth / innerHeight;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  if (a >= 1.1) { camDist = 14; offX = 4.4; offY = 2.0; }
  else { camDist = Math.max(14, 13 / (2 * t * a)); offX = 0; offY = -1.8; }
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  layout();
}
window.addEventListener('resize', resize);
resize();

const camPos = new THREE.Vector3();
let camInit = false;
function updateCamera(dt) {
  const rest = document.body.dataset.state === 'rest' ? 1 : 0;
  restBlend += (rest - restBlend) * (1 - Math.exp(-dt * 2.2));
  const focusX = visitor.position.x - 0.6 * restBlend;
  const focusY = visitor.position.y;
  const tx = focusX + offX * restBlend + pointer.x * 0.7;
  const ty = focusY + offY + 1.0 - pointer.y * 0.4;
  if (!camInit) { camPos.set(tx, ty, camDist); camInit = true; }
  const k = 1 - Math.exp(-dt * 3.2);
  camPos.x += (tx - camPos.x) * k;
  camPos.y += (ty - camPos.y) * k;
  camPos.z += (camDist - camPos.z) * k;
  camera.position.copy(camPos);
  camera.lookAt(camPos.x - pointer.x * 0.25, camPos.y - 1.0, 0);
  starGroup.position.x = -camPos.x * 0.02;
  starGroup.position.y = -camPos.y * 0.02;

  sun.position.set(focusX - 8, focusY + 18, 14);
  sun.target.position.set(focusX, focusY, 0);
}

const tmpV = new THREE.Vector3();
function updateBubble() {
  if (bubble.classList.contains('hidden')) return;
  tmpV.set(hero.position.x, hero.position.y + 2.55, hero.position.z).project(camera);
  const w = bubble.offsetWidth, h = bubble.offsetHeight;
  let x = (tmpV.x * 0.5 + 0.5) * innerWidth - 24;
  let y = (-tmpV.y * 0.5 + 0.5) * innerHeight - h - 6;
  x = clamp(x, 8, innerWidth - w - 8);
  y = clamp(y, 64, innerHeight - h - 8);
  bubble.style.transform = `translate(${x}px, ${y}px)`;
}

/* =====================================================================
   MAIN LOOP
   ===================================================================== */
const clock = new THREE.Clock();
let time = 0;
function frame() {
  const real = Math.min(clock.getDelta(), 0.05);
  const dt = real * timeScale;
  time += real;

  stepTweens(dt);
  updateVisitorManual(dt);
  updatePicoFollower(dt);
  animateVisitor(dt, time);
  animateHero(dt, time);

  // bridge sway
  for (const b of bridges) {
    for (const p of b.planks) {
      const u = p.userData;
      p.position.y = u.by + Math.sin(time * 1.4 + u.t * 7 + u.ph * 0.2) * 0.035;
      p.rotation.z = u.rz + Math.sin(time * 1.1 + u.ph) * 0.012;
    }
  }
  for (const s of bamboos) s.rotation.x = Math.sin(time * 0.8 + s.userData.sway) * 0.03;

  // fireflies
  const fp = flyGeo.attributes.position;
  for (let i = 0; i < FLY; i++) {
    const f = flySeed[i];
    fp.setXYZ(i, f.x + Math.sin(time * 0.4 * f.s + f.p) * 1.2, f.y + Math.sin(time * 0.6 * f.s + f.p * 2) * 0.9, f.z + Math.cos(time * 0.3 * f.s + f.p) * 0.8);
  }
  fp.needsUpdate = true;
  flies.material.opacity = 0.65 + Math.sin(time * 2) * 0.25;

  updateCamera(real);
  updateBubble();
  renderer.render(scene, camera);
}

/* =====================================================================
   BOOT
   ===================================================================== */
markNav(desired);
visitor.position.set(ladderX(here), DECK_Y, 0);
visitor.rotation.y = -0.35;
visitor.userData.station = here;
visitor.userData.floor = 'deck';

hero.position.set(ladderX(here) - 1.15, DECK_Y, 0);
hero.rotation.y = 0.4;
hero.userData.station = here;
hero.userData.floor = 'deck';

renderer.setAnimationLoop(frame);

setTimeout(() => {
  $('#loader').classList.add('done');
  setTimeout(() => $('#loader').remove(), 800);
  runTravel();               // intro: Visitor & Pico climb down the first ladder
}, 700);

/* =====================================================================
   AI CHAT (real AI via /api/chat, offline fallback in the browser)
   ===================================================================== */
const chatBox = $('#chat'), msgs = $('#msgs'), chatInput = $('#chatInput');
const chatHistory = [];
let chatBusy = false;

function addMsg(kind, text) {
  const d = document.createElement('div');
  d.className = 'msg ' + kind;
  d.textContent = text;
  msgs.appendChild(d);
  msgs.scrollTop = msgs.scrollHeight;
  return d;
}
function openChat(open) {
  chatBox.classList.toggle('hidden', !open);
  $('#chatToggle').classList.toggle('hidden', open);
  if (open) { chatInput.focus(); }
}
$('#chatToggle').addEventListener('click', () => openChat(true));
$('#chatClose').addEventListener('click', () => openChat(false));
openChat(false);
addMsg('bot', `Hi! I'm ${bot.name}, ${profile.name}'s travel partner. Ask me about his skills, projects or how to contact him — in English or Hinglish.`);

function localAnswer(q) {
  const s = q.toLowerCase();
  if (/(hi|hello|hey|namaste)\b/.test(s)) return `Namaste! Ask me about ${profile.name}'s skills, projects or contact info.`;
  if (/skill|tech|stack|language|know/.test(s)) return 'Sachin works with HTML, CSS, JavaScript, React, Node.js, Python and Git. He is currently learning Three.js and AI/LLM APIs.';
  if (/project|built|build|work|rankupix/.test(s)) return 'His main project is Rankupix — an educational platform for Bihar Board Class 10–12 students. This 3D portfolio is another one!';
  if (/contact|email|mail|reach|hire|linkedin|github/.test(s)) return `You can email him at ${profile.email}. GitHub and LinkedIn links are on the Contact page.`;
  if (/who|about|study|college|university|bihar|where/.test(s)) return 'Sachin is a first-year B.Tech CSE student at Parul University, Vadodara, originally from Bihar. He learns by building real things.';
  return "I'm in offline mode right now, so I can only answer basics: skills, projects, about, or contact. Try one of those!";
}

async function ask(q) {
  if (chatBusy || !q.trim()) return;
  chatBusy = true;
  addMsg('user', q);
  chatHistory.push({ role: 'user', content: q });
  const pending = addMsg('bot', '…');
  let reply = '', offline = false;
  try {
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: chatHistory.slice(-10) }),
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    reply = d.reply;
    if (!reply) throw new Error('empty');
  } catch (e) {
    reply = localAnswer(q);
    offline = true;
  }
  pending.textContent = reply;
  chatHistory.push({ role: 'assistant', content: reply });
  if (offline) addMsg('note', 'offline mode — add your API key on the server for real AI answers');
  hero.userData.talking = true;
  setTimeout(() => (hero.userData.talking = false), Math.min(4000, reply.length * 35));
  msgs.scrollTop = msgs.scrollHeight;
  chatBusy = false;
}
$('#chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = chatInput.value;
  chatInput.value = '';
  ask(q);
});
