// =====================================================================
//  BRICK CITY HEAT — jeu original en monde ouvert, style briques de jouet
// =====================================================================
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ----------------------------- CONFIG ----------------------------- */
// Monde : 200 × 200 pâtés de 50 m = 10 km × 10 km, chargé par morceaux autour du joueur
const N = 200, CELL = 50, HR = 7, SW = 3, CURB = 0.25, WATER_Y = -1.2;
const CITY = N * CELL;
const BOUND_LO = -HR, BOUND_HI = CITY + HR;
const CS = 3, CW = CS * CELL, NCH = Math.ceil((N + 1) / CS);
const LOAD_R = 230, UNLOAD_R = 340;
const TRAFFIC_N = 22, PED_N = 55, TOTAL_GOLD = 100;
const isCanalX = ix => ix > 0 && ix < N && ix % 13 === 6;
const isCanalZ = iz => iz > 0 && iz < N && iz % 17 === 9;
const START = { i: 100, j: 99 };
const PALETTE = ['#d01712', '#0057a8', '#f5cd2f', '#ffffff', '#a0a5a9', '#237841', '#fe8a18', '#5a93db', '#e4cd9e', '#958a73', '#c870a0', '#4b9f4a', '#a83d15', '#6c6e68'];
const GLASS = ['#24476b', '#2f5f8f', '#3a74a8', '#28485f'];
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/* ----------------------------- UTILS ------------------------------ */
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let srand = mulberry(20261207);
const R = Math.random;
const pick = (a, r = R) => a[Math.floor(r() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

/* ---------------------------- RENDERER ---------------------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = '#bfe6f7';
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 280, 560);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.5, 1200);
scene.add(new THREE.HemisphereLight('#f4f8ff', '#a8a094', 0.95));
const sun = new THREE.DirectionalLight('#fff4e2', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 1, far: 400 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const boomLight = new THREE.PointLight('#ff9a3a', 0, 40, 1.5);
scene.add(boomLight);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ---------------------------- TEXTURES ---------------------------- */
const maxAniso = renderer.capabilities.getMaxAnisotropy();
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
function drawStud(g, cx, cy, r) {
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(cx + r * 0.18, cy + r * 0.24, r, 0, 7); g.fill();
  const gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#c2c2c2');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  g.fillStyle = '#e4e4e4'; g.beginPath(); g.arc(cx, cy, r * 0.72, 0, 7); g.fill();
}
const studTex = rep => canvasTex(64, 64, (g, w) => {
  g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, w, w);
  g.strokeStyle = 'rgba(0,0,0,0.05)'; g.strokeRect(0.5, 0.5, w - 1, w - 1);
  drawStud(g, 32, 32, 18);
}, rep);
const roadTex = canvasTex(224, 576, (g, w, h) => {
  g.fillStyle = '#55585e'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f2f2f2'; for (let y = 76; y < h - 76; y += 56) g.fillRect(w / 2 - 3, y, 6, 30);
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(6, 64, 3, h - 128); g.fillRect(w - 9, 64, 3, h - 128);
  g.fillStyle = '#f4f4f4'; for (let x = 20; x < w - 20; x += 22) { g.fillRect(x, 8, 12, 44); g.fillRect(x, h - 52, 12, 44); }
});
const interTex = canvasTex(224, 224, (g, w, h) => { g.fillStyle = '#55585e'; g.fillRect(0, 0, w, h); });
const sidewalkTex = canvasTex(576, 576, (g, w, h) => {
  g.fillStyle = '#d3d6da'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,0.05)'; g.lineWidth = 2;
  for (let p = 0; p <= w; p += 48) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  g.strokeStyle = '#eceef0'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
});

/* ---------------------------- MATERIALS --------------------------- */
const matCache = new Map();
function mat(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0, ...extra }));
  return matCache.get(key);
}
const glassMat = new THREE.MeshStandardMaterial({ color: '#8fc6ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.45 });
const headMat = mat('#fffbe0', { emissive: '#fff3b0', emissiveIntensity: 0.6 });
const tailMat = mat('#e0221a', { emissive: '#ff2010', emissiveIntensity: 0.4 });
const sirenRed = mat('#ff2a1f', { emissive: '#ff1a10', emissiveIntensity: 0 });
const sirenBlue = mat('#2a6bff', { emissive: '#1a50ff', emissiveIntensity: 0 });

const geoCache = new Map();
function rbox(w, h, d, r = 0.07) {
  const k = `b${w},${h},${d},${r}`;
  if (!geoCache.has(k)) geoCache.set(k, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.98));
  return geoCache.get(k);
}
function cyl(rt, rb, h, s = 16) {
  const k = `c${rt},${rb},${h},${s}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(rt, rb, h, s));
  return geoCache.get(k);
}
function mesh(geo, m) {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  o.castShadow = true; o.receiveShadow = true; return o;
}

/* --------------------------- STATIC BATCHES ----------------------- */
const _dm = new THREE.Object3D(); _dm.rotation.order = 'YXZ';
const _colCache = new Map();
const colOf = c => { let v = _colCache.get(c); if (!v) { v = new THREE.Color(c); _colCache.set(c, v); } return v; };
class Batch {
  constructor(geo, material, cast = true) { this.geo = geo; this.mat = material; this.items = []; this.cast = cast; }
  add(x, y, z, sx, sy, sz, color, ry = 0, rx = 0, rz = 0) { this.items.push([x, y, z, sx, sy, sz, color, ry, rx, rz]); }
  build(list) {
    const n = this.items.length; if (!n) return;
    const m = new THREE.InstancedMesh(this.geo, this.mat, n);
    for (let i = 0; i < n; i++) {
      const it = this.items[i];
      _dm.position.set(it[0], it[1], it[2]); _dm.scale.set(it[3], it[4], it[5]); _dm.rotation.set(it[8], it[7], it[9]);
      _dm.updateMatrix(); m.setMatrixAt(i, _dm.matrix); m.setColorAt(i, colOf(it[6]));
    }
    m.castShadow = this.cast; m.receiveShadow = true; m.computeBoundingSphere();
    scene.add(m); list.push(m);
  }
}
const G_BOX = new THREE.BoxGeometry(1, 1, 1), G_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const M_SOLID = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.78 });
const M_GLASSI = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.25, metalness: 0.1 });
const M_LITI = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.3, emissive: '#ffe0a0', emissiveIntensity: 0.35 });
let B_BOX, B_CYL, B_GLASS, B_LIT;
function newBatches() { B_BOX = new Batch(G_BOX, M_SOLID); B_CYL = new Batch(G_CYL, M_SOLID); B_GLASS = new Batch(G_BOX, M_GLASSI, false); B_LIT = new Batch(G_BOX, M_LITI, false); }
const box = (cx, y0, cz, w, h, d, color, ry = 0, rx = 0, rz = 0) => B_BOX.add(cx, y0 + h / 2, cz, w, h, d, color, ry, rx, rz);
const cylI = (x, y0, z, r, h, color) => B_CYL.add(x, y0 + h / 2, z, r * 2, h, r * 2, color);

/* ---------------------------- OBSTACLES --------------------------- */
const OG = 25, obsGrid = new Map();
let curObs = null;
function addObstacle(x0, z0, x1, z1) {
  const o = { x0, z0, x1, z1, keys: [] };
  for (let i = Math.floor(x0 / OG); i <= Math.floor(x1 / OG); i++)
    for (let j = Math.floor(z0 / OG); j <= Math.floor(z1 / OG); j++) {
      const k = i + ',' + j; if (!obsGrid.has(k)) obsGrid.set(k, []); obsGrid.get(k).push(o); o.keys.push(k);
    }
  if (curObs) curObs.push(o);
}
function removeObstacle(o) {
  for (const k of o.keys) { const l = obsGrid.get(k); if (!l) continue; const i = l.indexOf(o); if (i >= 0) l.splice(i, 1); if (!l.length) obsGrid.delete(k); }
}
const _q = [];
function queryObs(x, z) {
  _q.length = 0;
  const i = Math.floor(x / OG), j = Math.floor(z / OG);
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
    const l = obsGrid.get(a + ',' + b); if (l) for (const o of l) if (!_q.includes(o)) _q.push(o);
  }
  return _q;
}
function resolveCircle(x, z, r) {
  let hit = false, nx = 0, nz = 0;
  for (const o of queryObs(x, z)) {
    const cx = clamp(x, o.x0, o.x1), cz = clamp(z, o.z0, o.z1);
    let dx = x - cx, dz = z - cz; const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 < 1e-8) {
      const l = x - o.x0, rr = o.x1 - x, t = z - o.z0, b = o.z1 - z, m = Math.min(l, rr, t, b);
      if (m === l) { x = o.x0 - r; nx -= 1; } else if (m === rr) { x = o.x1 + r; nx += 1; }
      else if (m === t) { z = o.z0 - r; nz -= 1; } else { z = o.z1 + r; nz += 1; }
      continue;
    }
    const d = Math.sqrt(d2); dx /= d; dz /= d;
    x += dx * (r - d); z += dz * (r - d); nx += dx; nz += dz;
  }
  if (x < BOUND_LO + r) { x = BOUND_LO + r; nx += 1; hit = true; }
  if (x > BOUND_HI - r) { x = BOUND_HI - r; nx -= 1; hit = true; }
  if (z < BOUND_LO + r) { z = BOUND_LO + r; nz += 1; hit = true; }
  if (z > BOUND_HI - r) { z = BOUND_HI - r; nz -= 1; hit = true; }
  const nl = Math.hypot(nx, nz) || 1;
  return { x, z, hit, nx: nx / nl, nz: nz / nl };
}
function groundY(x, z) {
  if (x < -HR || z < -HR || x > CITY + HR || z > CITY + HR) return WATER_Y;
  const ix = Math.round(x / CELL), iz = Math.round(z / CELL);
  const onV = Math.abs(x - ix * CELL) < HR, onH = Math.abs(z - iz * CELL) < HR;
  if (onV && onH) return 0;
  if (onV) return isCanalX(ix) ? WATER_Y : 0;
  if (onH) return isCanalZ(iz) ? WATER_Y : 0;
  return CURB;
}

/* ------------------------------ WORLD ----------------------------- */
function hash2(i, j, s = 0) {
  let h = (i * 374761393 + j * 668265263 + s * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return h >>> 0;
}
const rnd2 = (i, j, s) => hash2(i, j, s) / 4294967296;
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(rnd2(xi, yi, s), rnd2(xi + 1, yi, s), u), lerp(rnd2(xi, yi + 1, s), rnd2(xi + 1, yi + 1, s), u), v);
}
const DKINDS = {
  down: { col: '#a9b6c9', names: ['Centre-Ville', 'Haute-Tour', 'Quartier des Affaires', 'Les Gratte-Ciel'] },
  brick: { col: '#d08a78', names: ['Briqueville', 'Rougemont', 'Les Cheminées', 'Vieux-Canal', 'Saint-Tenon', 'La Fonderie', 'Petit-Mortier', 'Les Arches', 'Brique-sur-Mer', 'Les Escaliers'] },
  resi: { col: '#e8d9a6', names: ['Les Jardins', 'Belle-Rive', 'Clairbois', 'Pré-Vert', 'Les Tilleuls', 'Mont-Joli', 'Val-Fleuri', 'Les Terrasses', 'Bel-Air', 'Les Lilas'] },
  indus: { col: '#9a9a9a', names: ['Les Docks', 'Ferraille', 'Port-Lumière', 'Zone Grise', 'Les Grues'] },
  mixed: { col: '#c6b3cf', names: ['Carrefour-Neuf', 'Les Halles', 'Quatre-Vents', 'Marché-Bleu', 'Les Arcades', 'Pont-Neuf', 'La Gare'] },
};
const DISTRICTS = [];
{
  const dr = mulberry(424242);
  const plan = ['down', 'down', 'down', 'down', 'brick', 'brick', 'brick', 'brick', 'brick', 'brick', 'brick', 'brick', 'brick', 'brick',
    'resi', 'resi', 'resi', 'resi', 'resi', 'resi', 'resi', 'resi', 'resi', 'resi', 'indus', 'indus', 'indus', 'indus', 'indus',
    'mixed', 'mixed', 'mixed', 'mixed', 'mixed', 'mixed', 'mixed'];
  const used = {};
  plan.forEach((k, n) => {
    let i, j;
    if (n === 0) { i = N / 2; j = N / 2; }
    else if (k === 'down') { i = N / 2 + (dr() - 0.5) * N * 0.45; j = N / 2 + (dr() - 0.5) * N * 0.45; }
    else if (k === 'indus') { i = N * 0.82 + dr() * N * 0.17; j = dr() * N; }
    else { i = dr() * N; j = dr() * N; }
    used[k] = (used[k] || 0) + 1;
    DISTRICTS.push({ k, i, j, name: DKINDS[k].names[(used[k] - 1) % DKINDS[k].names.length] });
  });
}
const TYPES = ['tenement', 'quad', 'shops', 'court', 'park', 'parking', 'glass', 'brickTower', 'plaza', 'houses', 'villa', 'playground', 'warehouse', 'containers', 'factory', 'beach', 'hospital', 'police', 'garage'];
const TI = Object.fromEntries(TYPES.map((t, k) => [t, k]));
const bType = new Uint8Array(N * N), bDist = new Uint8Array(N * N);
const SPECIALS = { hospital: [], police: [], garage: [] };
function specialAt(i, j) {
  if (j >= N - 1) return null;
  const a = i % 15, b = j % 15;
  return a === 7 && b === 7 ? 'hospital' : a === 7 && b === 1 ? 'police' : a === 1 && b === 7 ? 'garage' : null;
}
function chooseType(k, r, i, j) {
  if (j === N - 1) return 'beach';
  switch (k) {
    case 'down': return r < 0.4 ? 'glass' : r < 0.66 ? 'brickTower' : r < 0.8 ? 'tenement' : r < 0.88 ? 'plaza' : r < 0.95 ? 'shops' : 'parking';
    case 'brick': return r < 0.42 ? 'tenement' : r < 0.6 ? 'quad' : r < 0.71 ? 'shops' : r < 0.78 ? 'court' : r < 0.88 ? 'park' : r < 0.94 ? 'brickTower' : 'parking';
    case 'resi': return r < 0.58 ? 'houses' : r < 0.73 ? 'villa' : r < 0.85 ? 'playground' : r < 0.93 ? 'quad' : 'park';
    case 'indus': return r < 0.38 ? 'warehouse' : r < 0.65 ? 'containers' : r < 0.85 ? 'factory' : 'parking';
    default: return r < 0.24 ? 'tenement' : r < 0.42 ? 'quad' : r < 0.56 ? 'shops' : r < 0.64 ? 'glass' : r < 0.76 ? 'houses' : r < 0.84 ? 'court' : r < 0.92 ? 'park' : 'parking';
  }
}
function genBlocks() {
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const jx = (vnoise(i / 6, j / 6, 5) - 0.5) * 14, jz = (vnoise(i / 6, j / 6, 9) - 0.5) * 14;
    let best = 0, bd = 1e12;
    for (let k = 0; k < DISTRICTS.length; k++) { const D = DISTRICTS[k], d = (D.i - i - jx) ** 2 + (D.j - j - jz) ** 2; if (d < bd) { bd = d; best = k; } }
    const id = i * N + j; bDist[id] = best;
    const sp = specialAt(i, j);
    bType[id] = TI[sp || chooseType(DISTRICTS[best].k, rnd2(i, j, 77), i, j)];
    if (sp) { const x0 = i * CELL + HR, z0 = j * CELL + HR; SPECIALS[sp].push({ x: x0 + 18, z: z0 + SW + (sp === 'hospital' ? 20 : sp === 'police' ? 22 : 23) }); }
  }
}
const blockAt = (i, j) => ({ type: TYPES[bType[i * N + j]], i, j, x0: i * CELL + HR, z0: j * CELL + HR, d: bDist[i * N + j] });
function nearestSpecial(kind, x, z) {
  let best = null, bd = 1e12;
  for (const p of SPECIALS[kind]) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
function zoneName(x, z) {
  const i = clamp(Math.floor(x / CELL), 0, N - 1), j = clamp(Math.floor(z / CELL), 0, N - 1);
  if (bType[i * N + j] === TI.beach) return 'Plage des Tenons';
  return DISTRICTS[bDist[i * N + j]].name;
}
function isSeg(ix, iz, di) {
  const d = DIRS[di], nx = ix + d[0], nz = iz + d[1];
  if (nx < 0 || nz < 0 || nx > N || nz > N) return false;
  return d[0] !== 0 ? !isCanalZ(iz) : !isCanalX(ix);
}

/* -------------------------- BÂTIMENTS ----------------------------- */
const BRICK = ['#c9503f', '#b8473a', '#d9776b', '#e9a79c', '#a83c30', '#8a5a3a', '#e3c46a', '#efe6d2', '#d98b5f', '#c96a55'];
const PASTEL = ['#9fd8c8', '#a8d0f0', '#f3d9a4', '#f4b6b0', '#c9e4a7', '#ffffff', '#ead0ef', '#ffe08a', '#bfe3d8'];
const TOWER_GLASS = ['#4a86c8', '#5fb0d8', '#3a6aa8', '#6cc6c6', '#8ab8e0', '#5a9bd0'];
const INDUS = ['#9aa1a8', '#b0624c', '#7c8790', '#cbb994', '#6f8f7f'];
const AWN = ['#2bb3a3', '#6a3fa0', '#d0453a', '#2f62b5', '#f08a2a', '#3aa060'];
const FACES = (w, d) => [{ nx: 0, nz: -1, len: w }, { nx: 0, nz: 1, len: w }, { nx: -1, nz: 0, len: d }, { nx: 1, nz: 0, len: d }];
const facePos = (F, cx, cz, w, d, t, out) => F.nx === 0 ? [cx + t, cz + F.nz * (d / 2 + out)] : [cx + F.nx * (w / 2 + out), cz + t];
let curRects = null, curSpots = null, curPhones = null;

function windows(x0, z0, w, d, y0, floors, FH, o) {
  const cx = x0 + w / 2, cz = z0 + d / 2, sp = o.sp || 3, ww = o.ww || 1.4, wh = o.wh || 1.6;
  const frame = o.frame || '#f4f4f4', glass = o.glass || '#7cc3ec';
  FACES(w, d).forEach((F, fi) => {
    const n = Math.floor((F.len - 0.8) / sp); if (n < 1) return;
    const st = -(n - 1) * sp / 2, ry = F.nx === 0 ? 0 : Math.PI / 2;
    for (let f = o.f0 || 0; f < floors; f++) for (let k = 0; k < n; k++) {
      const t = st + k * sp;
      if (f === 0 && fi === o.door && Math.abs(t) < 1.8) continue;
      const wy = y0 + f * FH + FH * 0.52;
      const [fx, fz] = facePos(F, cx, cz, w, d, t, 0.04);
      B_BOX.add(fx, wy, fz, ww + 0.28, wh + 0.28, 0.12, frame, ry);
      const [gx, gz] = facePos(F, cx, cz, w, d, t, 0.09);
      const lit = srand() < 0.06;
      (lit ? B_LIT : B_GLASS).add(gx, wy, gz, ww, wh, 0.06, lit ? '#ffe9a8' : glass, ry);
      if (o.sill) { const [sx, sz] = facePos(F, cx, cz, w, d, t, 0.16); B_BOX.add(sx, wy - wh / 2 - 0.2, sz, ww + 0.5, 0.14, 0.3, o.sill, ry); }
    }
  });
}
function roofKit(x0, z0, w, d, top, trim) {
  const cx = x0 + w / 2, cz = z0 + d / 2;
  box(cx, top - 0.6, cz, w + 0.36, 0.4, d + 0.36, trim);
  box(cx, top, z0 + 0.17, w, 0.45, 0.34, trim); box(cx, top, z0 + d - 0.17, w, 0.45, 0.34, trim);
  box(x0 + 0.17, top, cz, 0.34, 0.45, d - 0.68, trim); box(x0 + w - 0.17, top, cz, 0.34, 0.45, d - 0.68, trim);
  box(cx, top, cz, w - 0.6, 0.05, d - 0.6, '#6e7279');
  const n = w * d > 120 ? 1 + Math.floor(srand() * 3) : (srand() < 0.6 ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const ax = x0 + 1.4 + srand() * Math.max(0.1, w - 4.4), az = z0 + 1.4 + srand() * Math.max(0.1, d - 3.8);
    box(ax + 0.9, top + 0.05, az + 0.6, 1.8, 0.9, 1.2, '#dfe2e5'); box(ax + 0.9, top + 0.95, az + 0.6, 1.2, 0.08, 0.8, '#b9bec4');
  }
  if (w > 9 && d > 9 && srand() < 0.3) { const tx = x0 + w - 2.5, tz = z0 + 2.5; box(tx, top + 0.05, tz, 1.5, 1.0, 1.5, '#4a4f55'); cylI(tx, top + 1.05, tz, 1.0, 1.7, '#a8774a'); cylI(tx, top + 2.75, tz, 1.05, 0.3, '#6e4a2e'); }
  if (w > 7 && d > 7 && srand() < 0.4) { box(x0 + 2.2, top + 0.05, z0 + d - 2.2, 2.6, 2.2, 2.6, '#d5d8dc'); box(x0 + 2.2, top + 2.25, z0 + d - 2.2, 2.9, 0.2, 2.9, trim); }
}
function doorOn(F, cx, cz, w, d, y0, color) {
  const ry = F.nx === 0 ? 0 : Math.PI / 2, [px, pz] = facePos(F, cx, cz, w, d, 0, 0.06);
  B_BOX.add(px, y0 + 1.25, pz, 1.9, 2.5, 0.12, '#f4f4f4', ry);
  B_BOX.add(px + F.nx * 0.03, y0 + 1.15, pz + F.nz * 0.03, 1.4, 2.25, 0.12, color, ry);
}
function fireEscape(F, cx, cz, w, d, floors, y0, t0) {
  const FH = 3, col = '#41464c', alongX = F.nx === 0;
  const [px, pz] = facePos(F, cx, cz, w, d, t0, 0.75);
  const ang = Math.atan2(FH, 3.4), sl = Math.hypot(FH, 3.4);
  for (let f = 1; f < floors; f++) {
    const y = y0 + f * FH;
    if (alongX) { box(px, y - 0.12, pz, 4.4, 0.12, 1.4, col); box(px, y + 0.9, pz + F.nz * 0.66, 4.4, 0.08, 0.08, col); box(px, y + 0.45, pz + F.nz * 0.66, 4.4, 0.06, 0.06, col); }
    else { box(px, y - 0.12, pz, 1.4, 0.12, 4.4, col); box(px + F.nx * 0.66, y + 0.9, pz, 0.08, 0.08, 4.4, col); box(px + F.nx * 0.66, y + 0.45, pz, 0.06, 0.06, 4.4, col); }
    if (f < floors - 1) {
      const s = f % 2 ? 1 : -1;
      if (alongX) B_BOX.add(px, y + FH / 2, pz, sl, 0.14, 0.9, col, 0, 0, s * ang);
      else B_BOX.add(px, y + FH / 2, pz, 0.9, 0.14, sl, col, 0, s * ang, 0);
    }
  }
}
function building(x0, z0, w, d, floors, color, o = {}) {
  const FH = 3, y0 = CURB, H = floors * FH, cx = x0 + w / 2, cz = z0 + d / 2, top = y0 + H;
  const trim = o.trim || shade(color, color === '#ffffff' || color === '#efe6d2' ? 0.86 : 0.8);
  box(cx, y0, cz, w, H, d, color);
  if (o.base) box(cx, y0, cz, w + 0.1, FH - 0.2, d + 0.1, o.base);
  if (floors > 2) box(cx, y0 + FH - 0.25, cz, w + 0.22, 0.3, d + 0.22, trim);
  if (!o.noRoof) roofKit(x0, z0, w, d, top, trim);
  else { box(cx, top - 0.6, cz, w + 0.36, 0.4, d + 0.36, trim); box(cx, top, cz, w + 0.1, 0.12, d + 0.1, o.roofCol || '#8d9198'); }
  const door = o.door ?? 1, faces = FACES(w, d), D = faces[door];
  windows(x0, z0, w, d, y0, floors, FH, { f0: o.shop ? 1 : 0, door, frame: o.frame, glass: o.glass, sill: o.sill, sp: o.sp, ww: o.ww, wh: o.wh });
  if (o.shop) {
    const ry = D.nx === 0 ? 0 : Math.PI / 2, L = D.len - 1.4;
    const [gx, gz] = facePos(D, cx, cz, w, d, 0, 0.06); B_GLASS.add(gx, y0 + 1.25, gz, L, 2.1, 0.1, '#a6dcf2', ry);
    const [bx, bz] = facePos(D, cx, cz, w, d, 0, 0.55);
    const ac = o.awn || pick(AWN, srand);
    B_BOX.add(bx, y0 + 2.6, bz, L, 0.18, 1.1, ac, ry, D.nx === 0 ? -D.nz * 0.35 : 0, D.nx !== 0 ? D.nx * 0.35 : 0);
    const [sx, sz] = facePos(D, cx, cz, w, d, 0, 0.08); B_BOX.add(sx, y0 + 3.2, sz, L * 0.7, 0.55, 0.12, shade(ac, 0.6), ry);
  } else doorOn(D, cx, cz, w, d, y0, o.doorCol || '#5a3a24');
  if (o.fire && floors >= 3 && D.len >= 9) fireEscape(D, cx, cz, w, d, floors, y0, (srand() < 0.5 ? -1 : 1) * D.len * 0.27);
  addObstacle(x0, z0, x0 + w, z0 + d);
  curRects.push([x0, z0, w, d, color]);
}
function glassTower(x0, z0, w, d, floors, color) {
  const FH = 3, y0 = CURB, H = floors * FH, cx = x0 + w / 2, cz = z0 + d / 2, top = y0 + H, fr = '#eef2f5';
  box(cx, y0, cz, w, H, d, color);
  box(cx, y0, cz, w + 0.25, 3.4, d + 0.25, '#55606c');
  const stripe = srand() < 0.4;
  for (let f = 2; f <= floors; f++) box(cx, y0 + f * FH - 0.3, cz, w + 0.16, stripe && f % 2 ? 1.3 : 0.32, d + 0.16, stripe ? '#f4f6f8' : fr);
  const mul = (len, fn) => { const n = Math.max(2, Math.round(len / 2.6)); for (let k = 1; k < n; k++) fn(-len / 2 + k * len / n); };
  mul(w, t => { box(cx + t, y0 + 3.4, z0 - 0.06, 0.22, H - 3.4, 0.2, fr); box(cx + t, y0 + 3.4, z0 + d + 0.06, 0.22, H - 3.4, 0.2, fr); });
  mul(d, t => { box(x0 - 0.06, y0 + 3.4, cz + t, 0.2, H - 3.4, 0.22, fr); box(x0 + w + 0.06, y0 + 3.4, cz + t, 0.2, H - 3.4, 0.22, fr); });
  box(cx, top, cz, w + 0.5, 0.6, d + 0.5, fr);
  box(cx, top + 0.6, cz, w * 0.62, 2.4, d * 0.62, '#d5dbe0'); box(cx, top + 3.0, cz, w * 0.62 + 0.3, 0.25, d * 0.62 + 0.3, fr);
  box(cx + w * 0.12, top + 3.25, cz - d * 0.1, 2.4, 1, 2.4, '#b9c0c6');
  box(cx, top + 3.25, cz, 0.3, 6, 0.3, '#c8c8c8'); B_LIT.add(cx, top + 9.4, cz, 0.6, 0.6, 0.6, '#ff3020');
  B_GLASS.add(cx, y0 + 1.5, z0 + d + 0.15, 5, 2.8, 0.1, '#a6dcf2'); box(cx, y0 + 3.0, z0 + d + 0.9, 7, 0.25, 1.8, fr);
  addObstacle(x0, z0, x0 + w, z0 + d); curRects.push([x0, z0, w, d, color]);
}
function pitchedRoof(cx, y, cz, w, d, col) {
  const th = 0.5, half = d / 2 + 0.5, L = half / Math.cos(th), rise = half * Math.tan(th);
  B_BOX.add(cx, y + rise / 2, cz - half / 2, w + 0.8, 0.3, L, col, 0, -th, 0);
  B_BOX.add(cx, y + rise / 2, cz + half / 2, w + 0.8, 0.3, L, col, 0, th, 0);
  box(cx, y, cz, w - 0.1, rise * 0.62, d * 0.6, shade(col, 0.75));
}
function modernHouse(x0, z0, w, d, door) {
  const col = pick(PASTEL, srand), trim = pick(['#d4a94a', '#ffffff', '#5aa0d8', '#3fa58a', '#e07a5a'], srand);
  const FH = 3, floors = srand() < 0.8 ? 2 : 1, y0 = CURB + 0.12, H = floors * FH, cx = x0 + w / 2, cz = z0 + d / 2, top = y0 + H;
  box(cx, y0, cz, w, H, d, col);
  if (floors === 2) box(cx, y0 + FH - 0.15, cz, w + 0.5, 0.3, d + 0.5, trim);
  box(cx, top, cz, w + 0.6, 0.3, d + 0.6, trim);
  windows(x0, z0, w, d, y0, floors, FH, { frame: trim, glass: '#8fd3f2', sp: 3.2, ww: 2.0, wh: 1.7, door });
  const g = '#c4ecff', ry = top + 0.3;
  B_GLASS.add(cx, ry + 0.45, z0 - 0.2, w + 0.5, 0.9, 0.06, g); B_GLASS.add(cx, ry + 0.45, z0 + d + 0.2, w + 0.5, 0.9, 0.06, g);
  B_GLASS.add(x0 - 0.2, ry + 0.45, cz, 0.06, 0.9, d + 0.5, g); B_GLASS.add(x0 + w + 0.2, ry + 0.45, cz, 0.06, 0.9, d + 0.5, g);
  box(cx, ry, cz, w + 0.5, 0.05, d + 0.5, '#e9e4d8');
  B_GLASS.add(cx - w * 0.15, ry + 0.1, cz, w * 0.5, 0.12, d * 0.55, '#9ad6f5');
  if (srand() < 0.7) for (let k = 0; k < 2; k++) box(x0 + w - 1.2 - k * 1.1, ry + 0.05, z0 + 1.4, 0.7, 0.35, 1.5, '#ffffff', 0, 0.2, 0);
  doorOn(FACES(w, d)[door], cx, cz, w, d, y0, trim);
  addObstacle(x0, z0, x0 + w, z0 + d); curRects.push([x0, z0, w, d, col]);
}
function fenceX(x0, x1, z, y0, col = '#ffffff') {
  const L = x1 - x0, m = (x0 + x1) / 2;
  box(m, y0 + 0.45, z, L, 0.1, 0.08, col); box(m, y0 + 0.85, z, L, 0.1, 0.08, col);
  for (let x = x0; x <= x1 + 0.01; x += 1.25) box(x, y0, z, 0.12, 1.05, 0.12, col);
}
function tree(x, z, y0 = CURB, s = 1) {
  box(x, y0, z, 0.45 * s, 1.5 * s, 0.45 * s, '#8a5a34');
  const g = pick(['#46b04a', '#57bf4f', '#3fa243', '#6acb57'], srand);
  if (srand() < 0.5) { box(x, y0 + 1.3 * s, z, 2.2 * s, 2.8 * s, 2.2 * s, g); box(x, y0 + 4.1 * s, z, 1.4 * s, 0.9 * s, 1.4 * s, g); }
  else cylI(x, y0 + 1.3 * s, z, 1.2 * s, 3.4 * s, g);
  addObstacle(x - 0.3, z - 0.3, x + 0.3, z + 0.3); curRects.push([x - 1.1 * s, z - 1.1 * s, 2.2 * s, 2.2 * s, g]);
}
function palm(x, z) {
  const h = 5 + srand() * 2;
  for (let s = 0; s < 4; s++) box(x + s * 0.12, CURB + s * h / 4, z, 0.45, h / 4 + 0.05, 0.45, s % 2 ? '#9b6a3c' : '#86592f');
  for (let k = 0; k < 6; k++) { const a = k * 1.047 + srand() * 0.3; B_BOX.add(x + 0.4 + Math.sin(a) * 1.4, CURB + h + 0.1, z + Math.cos(a) * 1.4, 0.9, 0.12, 3, '#46b04a', a, 0.35, 0); }
  addObstacle(x - 0.3, z - 0.3, x + 0.3, z + 0.3); curRects.push([x - 1.5, z - 1.5, 3, 3, '#46b04a']);
}
function bench(x, z, ry = 0) { box(x, CURB, z, 1.6, 0.45, 0.4, '#5d6166', ry); box(x, CURB + 0.45, z, 2.0, 0.12, 0.7, '#c08a50', ry); }
function lamp(x, z, ax) {
  box(x, CURB, z, 0.26, 5.6, 0.26, '#4a5056');
  box(x + ax * 0.7, CURB + 5.4, z, 1.6, 0.18, 0.26, '#4a5056');
  B_LIT.add(x + ax * 1.35, CURB + 5.25, z, 0.6, 0.18, 0.4, '#ffffff');
  addObstacle(x - 0.2, z - 0.2, x + 0.2, z + 0.2);
}
function tlight(x, z) {
  box(x, CURB, z, 0.24, 3.6, 0.24, '#3a3f44');
  box(x, CURB + 3.1, z, 0.5, 1.3, 0.45, '#22262a');
  B_LIT.add(x, CURB + 4.05, z, 0.32, 0.25, 0.5, '#ff3a2a'); B_LIT.add(x, CURB + 3.75, z, 0.32, 0.25, 0.5, '#ffb020'); B_LIT.add(x, CURB + 3.45, z, 0.32, 0.25, 0.5, '#3dff6e');
  addObstacle(x - 0.2, z - 0.2, x + 0.2, z + 0.2);
}
function lots(L, n, r) {
  const w = []; let rest = L;
  for (let k = 0; k < n - 1; k++) { const avg = rest / (n - k); const v = clamp(avg * (0.75 + r() * 0.5), 7, rest - 7 * (n - k - 1)); w.push(v); rest -= v; }
  w.push(rest); return w;
}
function fastFood(x0, z0, w, d, door) {
  building(x0, z0, w, d, 1, pick(['#f3d9a4', '#ffffff', '#f4b6b0', '#e8e2d6'], srand), { door, shop: true, trim: '#d0453a', noRoof: true, awn: srand() < 0.5 ? '#d0453a' : '#2bb3a3' });
  const cx = x0 + w / 2, cz = z0 + d / 2, top = CURB + 3.1, k = Math.floor(srand() * 3);
  if (k === 0) {
    cylI(cx, top, cz, 2.5, 0.9, '#d9a24a'); cylI(cx, top + 0.9, cz, 2.8, 0.3, '#6bbf3a'); cylI(cx, top + 1.2, cz, 2.75, 0.22, '#f5cd2f');
    cylI(cx, top + 1.42, cz, 2.6, 0.7, '#7a4422'); cylI(cx, top + 2.12, cz, 2.5, 0.9, '#d9a24a'); cylI(cx, top + 3.0, cz, 1.9, 0.6, '#d9a24a');
  } else if (k === 1) {
    box(cx, top, cz, 3.2, 2.6, 2.2, '#d0453a'); box(cx, top + 1.3, cz, 3.3, 0.5, 2.3, '#ffffff');
    for (let f = 0; f < 9; f++) B_BOX.add(cx - 1.1 + (f % 3) * 1.1 + srand() * 0.3, top + 3.2 + srand() * 0.6, cz - 0.6 + Math.floor(f / 3) * 0.6, 0.35, 2.2, 0.35, '#f5cd2f', 0, (srand() - 0.5) * 0.4, (srand() - 0.5) * 0.4);
  } else {
    cylI(cx, top, cz, 1.4, 3.4, '#d0453a'); cylI(cx, top + 1.2, cz, 1.45, 0.6, '#ffffff'); cylI(cx, top + 3.4, cz, 1.5, 0.3, '#ffffff');
    B_BOX.add(cx + 0.4, top + 4.6, cz, 0.25, 2.4, 0.25, '#ffffff', 0, 0, 0.25);
  }
}
function truss(ax, a0, a1, c) {
  const col = '#a3abb3', H = 3.4, L = a1 - a0, n = 3, sg = L / n, ang = Math.atan2(H, sg), dl = Math.hypot(H, sg), y0 = 0.05;
  const P = (along, y, la, h, cr, rot) => ax === 'x' ? B_BOX.add(along, y, c, la, h, cr, col, 0, 0, rot) : B_BOX.add(c, y, along, cr, h, la, col, 0, rot, 0);
  P((a0 + a1) / 2, y0 + H, L, 0.3, 0.3, 0); P((a0 + a1) / 2, y0 + 0.5, L, 0.25, 0.3, 0);
  for (let k = 0; k <= n; k++) P(a0 + k * sg, y0 + H / 2, 0.28, H, 0.28, 0);
  for (let k = 0; k < n; k++) P(a0 + (k + 0.5) * sg, y0 + H / 2, dl, 0.2, 0.2, (k % 2 ? 1 : -1) * ang);
}
function canalSeg(cx, cz, ax) {
  const L = CELL - 2 * HR;
  if (ax === 'z') {
    addObstacle(cx - HR, cz - L / 2, cx + HR, cz + L / 2);
    for (const s of [-1, 1]) { box(cx + s * (HR + 0.25), CURB, cz, 0.3, 0.55, L, '#d7dade'); box(cx + s * (HR + 0.25), CURB + 0.55, cz, 0.12, 0.5, L, '#9aa1a8'); }
    truss('x', cx - HR, cx + HR, cz - L / 2 - 0.2); truss('x', cx - HR, cx + HR, cz + L / 2 + 0.2);
  } else {
    addObstacle(cx - L / 2, cz - HR, cx + L / 2, cz + HR);
    for (const s of [-1, 1]) { box(cx, CURB, cz + s * (HR + 0.25), L, 0.55, 0.3, '#d7dade'); box(cx, CURB + 0.55, cz + s * (HR + 0.25), L, 0.5, 0.12, '#9aa1a8'); }
    truss('z', cz - HR, cz + HR, cx - L / 2 - 0.2); truss('z', cz - HR, cz + HR, cx + L / 2 + 0.2);
  }
}

function buildBlock(b) {
  const { x0, z0 } = b, lx = x0 + SW, lz = z0 + SW, cx = x0 + 18, cz = z0 + 18;
  box(cx, 0, cz, 36, CURB, 36, '#cfd2d6');
  lamp(x0 + 0.7, z0 + 0.7, -1); tlight(x0 + 35.3, z0 + 0.7); lamp(x0 + 35.3, z0 + 35.3, 1); tlight(x0 + 0.7, z0 + 35.3);
  const asphalt = (x, z, w, d, c = '#5a5e64') => { box(x, CURB, z, w, 0.06, d, c); curRects.push([x - w / 2, z - d / 2, w, d, c]); };
  const grass = (x, z, w, d) => { box(x, CURB, z, w, 0.12, d, '#5cc04f'); curRects.push([x - w / 2, z - d / 2, w, d, '#5cc04f']); };
  const row = (z, dd, door, opts = {}) => {
    let x = lx;
    for (const w of lots(30, 2 + Math.floor(srand() * 2), srand)) {
      building(x + 0.2, z, w - 0.4, dd, (opts.f0 || 3) + Math.floor(srand() * (opts.fr || 4)), pick(BRICK, srand),
        { door, fire: srand() < 0.5, shop: srand() < 0.45, sill: '#efe9dc', base: srand() < 0.35 ? '#e3ddd0' : null });
      x += w;
    }
  };
  switch (b.type) {
    case 'tenement': row(lz + 0.2, 13, 0); row(lz + 16.8, 13, 1); break;
    case 'quad':
      for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++)
        building(lx + a * 16.5 + 0.25, lz + c * 16.5 + 0.25, 13, 13, 2 + Math.floor(srand() * 5), pick(srand() < 0.6 ? BRICK : PASTEL, srand),
          { door: c ? 1 : 0, shop: srand() < 0.3, fire: srand() < 0.3, sill: '#efe9dc' });
      tree(cx, cz, CURB, 0.8);
      break;
    case 'shops': {
      let x = lx;
      lots(30, 3, srand).forEach((w, k) => {
        if (k === 1 || srand() < 0.25) fastFood(x + 0.5, lz + 0.5, w - 1, 10, 0);
        else building(x + 0.3, lz + 0.3, w - 0.6, 11, 1 + Math.floor(srand() * 2), pick(PASTEL, srand), { door: 0, shop: true });
        x += w;
      });
      row(lz + 16.8, 13, 1);
      break;
    }
    case 'court': {
      const z = lz + 9.5;
      box(cx, CURB, z, 28, 0.08, 18, '#c8553d'); curRects.push([lx + 1, z - 9, 28, 18, '#c8553d']);
      const L = (x, zz, w, d) => box(x, CURB + 0.08, zz, w, 0.02, d, '#ffffff');
      L(cx, z - 8, 26, 0.2); L(cx, z + 8, 26, 0.2); L(cx - 13, z, 0.2, 16); L(cx + 13, z, 0.2, 16); L(cx, z, 0.2, 16);
      cylI(cx, CURB + 0.08, z, 2.2, 0.02, '#ffffff'); cylI(cx, CURB + 0.085, z, 1.95, 0.02, '#c8553d');
      box(cx - 13, CURB + 0.08, z, 5, 0.02, 5, '#3a6fb0'); box(cx + 13, CURB + 0.08, z, 5, 0.02, 5, '#3a6fb0');
      for (const s of [-1, 1]) { box(cx + s * 13.8, CURB, z, 0.22, 3.6, 0.22, '#e8e8e8'); box(cx + s * 13.3, CURB + 3.0, z, 0.12, 1.1, 1.8, '#ffffff'); box(cx + s * 12.8, CURB + 3.0, z, 0.55, 0.06, 0.55, '#ff7a1a'); }
      for (const s of [-1, 1]) { B_GLASS.add(cx, CURB + 1.2, z + s * 9.2, 28.5, 2.4, 0.05, '#c9d0d6'); box(cx, CURB + 2.4, z + s * 9.2, 28.5, 0.1, 0.1, '#9aa1a8'); }
      for (const s of [-1, 1]) { B_GLASS.add(cx + s * 14.25, CURB + 1.2, z, 0.05, 2.4, 18.4, '#c9d0d6'); box(cx + s * 14.25, CURB + 2.4, z, 0.1, 0.1, 18.4, '#9aa1a8'); }
      let x = lx;
      for (const w of lots(30, 2, srand)) { building(x + 0.3, lz + 19.6, w - 0.6, 10.2, 2 + Math.floor(srand() * 3), pick(BRICK, srand), { door: 1, shop: srand() < 0.5, sill: '#efe9dc' }); x += w; }
      break;
    }
    case 'park': {
      grass(cx, cz, 30, 30);
      box(cx, CURB + 0.12, cz, 30, 0.03, 2.2, '#e9dfc2'); box(cx, CURB + 0.12, cz, 2.2, 0.03, 30, '#e9dfc2');
      const qx = srand() < 0.5 ? -1 : 1, qz = srand() < 0.5 ? -1 : 1, px = cx + qx * 7.6, pz = cz + qz * 7.6;
      box(px, CURB, pz, 10, 0.32, 9, '#dadde0'); box(px, CURB + 0.05, pz, 9, 0.3, 8, '#7ccbef'); curRects.push([px - 5, pz - 4.5, 10, 9, '#7ccbef']);
      box(px, CURB + 0.35, pz, 1.6, 0.25, 9.6, '#c08a50');
      const placed = [];
      for (let t = 0; t < 70 && placed.length < 12; t++) {
        const x = lx + 1.8 + srand() * 26.4, z = lz + 1.8 + srand() * 26.4;
        if (Math.abs(x - cx) < 2.8 || Math.abs(z - cz) < 2.8 || (Math.abs(x - px) < 6.5 && Math.abs(z - pz) < 6)) continue;
        if (placed.some(p => Math.hypot(p[0] - x, p[1] - z) < 3.6)) continue;
        placed.push([x, z]); tree(x, z, CURB + 0.12, 0.85 + srand() * 0.4);
      }
      bench(cx + 4, cz - 1.8); bench(cx - 4, cz + 1.8); bench(cx - 1.8, cz - 5, Math.PI / 2);
      break;
    }
    case 'playground': {
      grass(cx, cz, 30, 30);
      box(cx - 6, CURB + 0.12, cz - 6, 9, 0.2, 9, '#f1dfa0'); curRects.push([cx - 10.5, cz - 10.5, 9, 9, '#f1dfa0']);
      box(cx - 7, CURB + 0.12, cz - 7, 2, 2.8, 2, '#f08a2a'); box(cx - 7, CURB + 2.9, cz - 7, 2.4, 0.2, 2.4, '#3a7bd5');
      B_BOX.add(cx - 4.3, CURB + 1.6, cz - 7, 4.2, 0.18, 1.1, '#e8e8e8', 0, 0, -0.6);
      box(cx + 6, CURB + 0.12, cz - 8, 0.2, 3, 0.2, '#e0e0e0'); box(cx + 6, CURB + 0.12, cz - 3, 0.2, 3, 0.2, '#e0e0e0');
      box(cx + 6, CURB + 3.1, cz - 5.5, 0.2, 0.2, 5.2, '#e0e0e0');
      for (const s of [-1, 1]) { box(cx + 6, CURB + 1.1, cz - 5.5 + s * 1.2, 0.8, 0.12, 0.5, '#d0453a'); box(cx + 6, CURB + 1.2, cz - 5.5 + s * 1.2, 0.05, 1.9, 0.05, '#555'); }
      cylI(cx + 6, CURB + 0.12, cz + 6, 1.1, 4, '#4f74d0'); box(cx + 6, CURB + 4.1, cz + 6, 1.2, 0.7, 1.2, '#ffffff');
      B_BOX.add(cx + 6, CURB + 5.0, cz + 6, 0.8, 1.2, 0.8, '#d0453a', 0.78, 0, 0);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; box(cx + 6 + Math.sin(a) * 1.1, CURB + 0.12, cz + 6 + Math.cos(a) * 1.1, 0.2, 1.4, 0.9, '#d0453a', a); }
      addObstacle(cx + 4.9, cz + 4.9, cx + 7.1, cz + 7.1);
      box(cx - 6, CURB + 0.12, cz + 6, 3.4, 2.6, 3.4, '#9fd8f0'); B_BOX.add(cx - 6, CURB + 3.2, cz + 6, 3.2, 1.2, 3.2, '#6fb8e0', Math.PI / 4);
      addObstacle(cx - 7.7, cz + 4.3, cx - 4.3, cz + 7.7);
      for (const [x, z] of [[lx + 2, lz + 2], [lx + 28, lz + 2], [lx + 2, lz + 28], [lx + 28, lz + 28], [cx, lz + 2]]) tree(x, z, CURB + 0.12, 0.9);
      bench(cx, cz + 2); bench(cx + 1, cz - 1.5);
      break;
    }
    case 'plaza': {
      box(cx, CURB, cz, 30, 0.1, 30, '#ebe4d6'); curRects.push([lx, lz, 30, 30, '#ebe4d6']);
      cylI(cx, CURB + 0.1, cz, 4, 0.7, '#d5d8dc'); cylI(cx, CURB + 0.2, cz, 3.5, 0.65, '#7ccbef');
      cylI(cx, CURB, cz, 0.6, 2.6, '#ffffff'); cylI(cx, CURB + 2.6, cz, 1.5, 0.3, '#ffffff'); cylI(cx, CURB + 2.9, cz, 0.3, 0.9, '#ffffff');
      addObstacle(cx - 4, cz - 4, cx + 4, cz + 4); curRects.push([cx - 4, cz - 4, 8, 8, '#7ccbef']);
      for (const [x, z] of [[lx + 5, lz + 5], [lx + 25, lz + 5], [lx + 5, lz + 25], [lx + 25, lz + 25]]) { box(x, CURB + 0.1, z, 3, 0.7, 3, '#c9c3b6'); box(x, CURB + 0.8, z, 2.6, 0.05, 2.6, '#7a5a3a'); tree(x, z, CURB + 0.8, 0.8); }
      for (let k = 0; k < 6; k++) { const x = lx + 9 + (k % 3) * 6, z = k < 3 ? lz + 3 : lz + 27; tree(x, z, CURB + 0.1, 0.55); }
      bench(cx - 7, cz); bench(cx + 7, cz); bench(cx, cz - 7, Math.PI / 2); bench(cx, cz + 7, Math.PI / 2);
      break;
    }
    case 'glass':
      if (srand() < 0.5) glassTower(lx + 2, lz + 2, 26, 26, 6 + Math.floor(srand() * 4), pick(TOWER_GLASS, srand));
      else { glassTower(lx + 1, lz + 1, 13, 28, 6 + Math.floor(srand() * 4), pick(TOWER_GLASS, srand)); glassTower(lx + 16, lz + 1, 13, 28, 5 + Math.floor(srand() * 4), pick(TOWER_GLASS, srand)); }
      break;
    case 'brickTower':
      building(lx + 2, lz + 2, 26, 26, 6 + Math.floor(srand() * 3), pick(BRICK, srand),
        { door: Math.floor(srand() * 4), sp: 2.6, ww: 1.3, wh: 1.9, sill: '#efe9dc', base: '#e3ddd0', fire: srand() < 0.4 });
      break;
    case 'houses':
      for (let c = 0; c < 2; c++) for (let a = 0; a < 3; a++) {
        const ox = lx + a * 10, oz = lz + c * 15;
        grass(ox + 5, oz + 7.5, 9.6, 14.6);
        const hw = 6.6 + srand() * 1.6, hd = 6.6 + srand() * 2;
        const hz = c ? oz + 15 - 3 - hd : oz + 3;
        modernHouse(ox + (10 - hw) / 2, hz, hw, hd, c ? 1 : 0);
        fenceX(ox + 0.5, ox + 9.5, c ? oz + 14.6 : oz + 0.4, CURB + 0.12);
        if (srand() < 0.6) tree(ox + 2 + srand() * 6, c ? oz + 2 : oz + 13, CURB + 0.12, 0.7);
      }
      break;
    case 'villa': {
      grass(cx, cz, 30, 30);
      const col = pick(['#f4e3c1', '#ffffff', '#f6cfc2', '#e8efd2'], srand);
      building(lx + 5, lz + 4, 18, 11, 2, col, { door: 0, noRoof: true, frame: '#ffffff', glass: '#8fd3f2', sill: '#ffffff', doorCol: '#8a5a3a', roofCol: col });
      pitchedRoof(lx + 14, CURB + 6.1, lz + 9.5, 18, 11, pick(['#d8473a', '#c9573f', '#8d5a3c', '#9aa0a8', '#e07a5a'], srand));
      building(lx + 23, lz + 7, 6, 8, 1, col, { door: 0, noRoof: true, roofCol: '#8d9198' });
      box(cx + 4, CURB + 0.12, lz + 22, 11, 0.25, 6, '#e2e5e8'); box(cx + 4, CURB + 0.14, lz + 22, 9.6, 0.25, 4.6, '#62c6ee'); curRects.push([cx - 1.5, lz + 19, 11, 6, '#62c6ee']);
      for (let k = 0; k < 3; k++) box(cx - 4.5 + k * 1.2, CURB + 0.12, lz + 21, 0.7, 0.35, 1.6, '#ffffff', 0, 0.25, 0);
      for (const [x, z] of [[lx + 2, lz + 2], [lx + 2, lz + 27], [lx + 27, lz + 27], [lx + 7, lz + 26]]) tree(x, z, CURB + 0.12, 1);
      box(cx, CURB + 0.12, lz + 0.5, 30, 0.9, 0.9, '#3f9a45');
      break;
    }
    case 'warehouse': {
      const col = pick(INDUS, srand), H = 7 + Math.floor(srand() * 3), d = 18, top = CURB + H;
      box(cx, CURB, lz + 1 + d / 2, 28, H, d, col); box(cx, top - 0.3, lz + 1 + d / 2, 28.3, 0.3, d + 0.3, shade(col, 0.8));
      for (let k = 0; k < 4; k++) {
        const tx = lx + 1 + 3.5 + k * 7;
        B_BOX.add(tx, top + 1, lz + 1 + d / 2, 7.3, 0.3, d, '#7d838a', 0, 0, 0.27);
        B_GLASS.add(tx + 3.45, top + 1, lz + 1 + d / 2, 0.12, 1.9, d - 0.4, '#a8d8f0');
      }
      for (let k = 0; k < 3; k++) { box(lx + 6 + k * 9, CURB, lz + 1 + d + 0.08, 5, 4.6, 0.16, '#d5d8dc'); for (let s = 0; s < 4; s++) box(lx + 6 + k * 9, CURB + 0.6 + s * 1.1, lz + 1 + d + 0.18, 5, 0.12, 0.05, '#9aa1a8'); box(lx + 6 + k * 9, CURB + 4.7, lz + 1 + d + 0.3, 5.6, 0.25, 0.7, '#f0b030'); }
      addObstacle(lx + 1, lz + 1, lx + 29, lz + 1 + d); curRects.push([lx + 1, lz + 1, 28, d, col]);
      asphalt(cx, lz + 25, 30, 10, '#6a6e73');
      curSpots.push([lx + 6, lz + 25.5, Math.PI], [lx + 24, lz + 25.5, Math.PI]);
      for (let k = 0; k < 3; k++) box(lx + 13 + k * 1.4, CURB, lz + 27, 1.2, 0.9 + (k % 2) * 0.9, 1.2, '#b98a52');
      break;
    }
    case 'containers': {
      asphalt(cx, cz, 30, 30, '#6a6e73');
      const CC = ['#d0453a', '#2f7fc1', '#e0a33a', '#3f9e5a', '#8a5a9e', '#e8e8e8', '#e07a3a'];
      for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) {
        if (srand() < 0.15) continue;
        const x = lx + 2 + k * 15, z = lz + 2 + r * 7, h = 1 + Math.floor(srand() * 3);
        let col;
        for (let s = 0; s < h; s++) { col = pick(CC, srand); box(x + 6.5, CURB + s * 2.6, z + 1.25, 12, 2.55, 2.45, col); box(x + 6.5, CURB + s * 2.6 + 2.45, z + 1.25, 12.06, 0.1, 2.5, shade(col, 0.8)); }
        addObstacle(x + 0.5, z, x + 12.5, z + 2.5); curRects.push([x + 0.5, z, 12, 2.5, col]);
      }
      for (const [x, z] of [[lx + 0.5, lz + 12.8], [lx + 0.5, lz + 18], [lx + 29.5, lz + 12.8], [lx + 29.5, lz + 18]]) { box(x, CURB, z, 0.8, 14, 0.8, '#f0b030'); addObstacle(x - 0.4, z - 0.4, x + 0.4, z + 0.4); }
      box(cx, CURB + 14, lz + 12.8, 30, 0.9, 0.9, '#f0b030'); box(cx, CURB + 14, lz + 18, 30, 0.9, 0.9, '#f0b030');
      box(cx - 4, CURB + 13.2, lz + 15.4, 3, 1.8, 6.2, '#d5d8dc');
      break;
    }
    case 'factory': {
      building(lx + 1, lz + 1, 18, 16, 3, pick(INDUS, srand), { door: 1, frame: '#d5d8dc', sp: 3.4 });
      for (let k = 0; k < 2; k++) {
        const x = lx + 23.5 + k * 4.5, z = lz + 5, h = 16 + k * 3;
        cylI(x, CURB, z, 1.2, h, '#d5d5d5'); cylI(x, CURB + h - 4, z, 1.25, 1.2, '#d0453a'); cylI(x, CURB + h - 1.2, z, 1.25, 1.2, '#d0453a');
        addObstacle(x - 1.2, z - 1.2, x + 1.2, z + 1.2); curRects.push([x - 1.2, z - 1.2, 2.4, 2.4, '#d5d5d5']);
      }
      asphalt(cx, lz + 24.5, 30, 11, '#6a6e73');
      for (let k = 0; k < 3; k++) { const x = lx + 6 + k * 9, z = lz + 24.5; cylI(x, CURB, z, 3, 5, '#eceff1'); cylI(x, CURB + 5, z, 2.6, 0.6, '#cfd3d7'); addObstacle(x - 3, z - 3, x + 3, z + 3); curRects.push([x - 3, z - 3, 6, 6, '#eceff1']); }
      box(lx + 15, CURB + 4.2, lz + 20.5, 20, 0.5, 0.5, '#8a9096'); box(lx + 21, CURB + 4.2, lz + 12, 0.5, 0.5, 9, '#8a9096');
      break;
    }
    case 'beach': {
      box(cx, CURB, cz, 36, 0.15, 36, '#f2e0a6'); curRects.push([x0, z0, 36, 36, '#f2e0a6']);
      for (let k = 0; k < 5; k++) palm(lx + 3 + srand() * 24, lz + 3 + srand() * 10);
      for (let k = 0; k < 7; k++) {
        const x = lx + 2 + srand() * 26, z = lz + 15 + srand() * 13, col = pick(['#d0453a', '#2f7fc1', '#f5cd2f', '#3aa060', '#ffffff'], srand);
        cylI(x, CURB + 0.15, z, 0.06, 2.6, '#ffffff'); cylI(x, CURB + 2.6, z, 1.6, 0.25, col); cylI(x, CURB + 2.85, z, 0.9, 0.2, col);
        box(x + 1.4, CURB + 0.15, z, 1, 0.04, 2, pick(['#ff7a9a', '#7ac8ff', '#ffd24a'], srand));
      }
      box(cx, CURB + 0.15, lz + 8, 0.16, 2.4, 0.16, '#ffffff'); box(cx + 5, CURB + 0.15, lz + 8, 0.16, 2.4, 0.16, '#ffffff');
      box(cx + 2.5, CURB + 1.8, lz + 8, 5, 0.7, 0.05, '#f4f4f4');
      for (const [x, z] of [[lx + 26, lz + 6]]) { for (const s of [-1, 1]) for (const t of [-1, 1]) box(x + s, CURB + 0.15, z + t, 0.18, 2.4, 0.18, '#ffffff'); box(x, CURB + 2.5, z, 2.6, 1.6, 2.6, '#d0453a'); box(x, CURB + 4.1, z, 3, 0.2, 3, '#ffffff'); addObstacle(x - 1.2, z - 1.2, x + 1.2, z + 1.2); }
      break;
    }
    case 'parking': {
      asphalt(cx, cz, 30, 30);
      for (let k = 0; k <= 4; k++) { box(lx + 1.25 + k * 5.5, CURB + 0.06, lz + 5.5, 0.2, 0.02, 6, '#ffffff'); box(lx + 1.25 + k * 5.5, CURB + 0.06, lz + 24.5, 0.2, 0.02, 6, '#ffffff'); }
      for (let k = 0; k < 4; k++) { curSpots.push([lx + 4 + k * 5.5, lz + 5.5, 0]); curSpots.push([lx + 4 + k * 5.5, lz + 24.5, Math.PI]); }
      building(lx + 24, lz + 11, 6, 8, 1, '#f5cd2f', { door: 2, noRoof: true });
      break;
    }
    case 'police': {
      building(lx + 2, lz + 1, 26, 15, 3, '#2f62b5', { trim: '#ffffff', door: 1, frame: '#ffffff', glass: '#a6dcf2' });
      const top = CURB + 9;
      B_LIT.add(lx + 13, top + 1, lz + 8.5, 2, 0.8, 1, '#ff2a1f'); B_LIT.add(lx + 17, top + 1, lz + 8.5, 2, 0.8, 1, '#2a6bff');
      asphalt(cx, lz + 23.5, 30, 13);
      curSpots.push([lx + 5, lz + 24, Math.PI, 'police'], [lx + 25, lz + 24, Math.PI, 'police']);
      break;
    }
    case 'hospital': {
      building(lx + 2, lz + 1, 26, 16, 5, '#ffffff', { trim: '#d0453a', door: 1, frame: '#d0453a', awn: '#d0453a', noRoof: true });
      const top = CURB + 15.1;
      box(lx + 15, top, lz + 9, 9, 0.3, 2.6, '#d0453a'); box(lx + 15, top, lz + 9, 2.6, 0.3, 9, '#d0453a');
      asphalt(cx, lz + 24, 30, 12);
      box(cx, CURB + 0.06, lz + 24, 6, 0.03, 6, '#ffffff'); box(cx, CURB + 0.09, lz + 24, 4, 0.03, 1, '#d0453a'); box(cx, CURB + 0.09, lz + 24, 1, 0.03, 4, '#d0453a');
      break;
    }
    case 'garage': {
      building(lx + 2, lz + 1, 26, 14, 2, '#6c6e68', { trim: '#f5cd2f', door: 0, noRoof: true });
      box(cx, CURB, lz + 15.15, 11, 4.6, 0.3, '#1b2a34');
      for (let k = 0; k < 6; k++) box(cx - 5 + k * 2, CURB + 4.6, lz + 15.3, 1, 0.5, 0.4, k % 2 ? '#1b1b1b' : '#f5cd2f');
      asphalt(cx, lz + 23, 30, 14);
      for (let k = 0; k < 7; k++) box(cx - 6 + k * 2, CURB + 0.07, lz + 23, 1, 0.03, 9, k % 2 ? '#1b1b1b' : '#f5cd2f');
      break;
    }
  }
  if (hash2(b.i, b.j, 31) % 17 === 0 && !['beach', 'containers', 'hospital', 'police', 'garage'].includes(b.type))
    curPhones.push({ id: b.i * N + b.j, x: x0 + 18, z: z0 + 35 });
}

/* ------------------------------ CHUNKS ---------------------------- */
const segGeo = new THREE.PlaneGeometry(14, 36).rotateX(-Math.PI / 2);
const intGeo = new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2);
const swGeo = new THREE.PlaneGeometry(36, 36).rotateX(-Math.PI / 2);
const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 });
const intMat = new THREE.MeshStandardMaterial({ map: interTex, roughness: 0.85 });
const swMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.8 });
function planes(geo, matl, list, out, y) {
  if (!list.length) return;
  const m = new THREE.InstancedMesh(geo, matl, list.length);
  list.forEach((s, k) => { _dm.position.set(s[0], y, s[1]); _dm.rotation.set(0, s[2] || 0, 0); _dm.scale.set(1, 1, 1); _dm.updateMatrix(); m.setMatrixAt(k, _dm.matrix); });
  m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); out.push(m);
}
const chunks = new Map();
const ckey = (ci, cj) => ci * 4096 + cj;
const phoneStore = new Map();
const phones = [], goldBricks = [], GOLD_BY_CHUNK = new Map();
function chunkRectDist(ci, cj, x, z) {
  const x0 = ci * CW - HR, z0 = cj * CW - HR;
  return Math.hypot(Math.max(x0 - x, 0, x - (x0 + CW)), Math.max(z0 - z, 0, z - (z0 + CW)));
}
const isLoadedAt = (x, z) => chunks.has(ckey(Math.floor((x + HR) / CW), Math.floor((z + HR) / CW)));
function buildCell(i, j, segs, ints, sws) {
  const X = i * CELL, Z = j * CELL, GC = '#b9bdc2';
  const gbox = (cx, cz, w, d) => box(cx, -3, cz, w, 3, d, GC);
  gbox(X, Z, 2 * HR, 2 * HR); ints.push([X, Z]);
  if (j < N) { if (isCanalX(i)) canalSeg(X, Z + CELL / 2, 'z'); else { gbox(X, Z + CELL / 2, 2 * HR, CELL - 2 * HR); segs.push([X, Z + CELL / 2, 0]); } }
  if (i < N) { if (isCanalZ(j)) canalSeg(X + CELL / 2, Z, 'x'); else { gbox(X + CELL / 2, Z, CELL - 2 * HR, 2 * HR); segs.push([X + CELL / 2, Z, Math.PI / 2]); } }
  if (i < N && j < N) {
    gbox(X + CELL / 2, Z + CELL / 2, CELL - 2 * HR, CELL - 2 * HR);
    srand = mulberry(hash2(i, j, 1));
    const b = blockAt(i, j); buildBlock(b); sws.push([b.x0 + 18, b.z0 + 18]);
  }
  const WC = '#dfe2e5', zl = j < N ? CELL : 2 * HR, xl = i < N ? CELL : 2 * HR;
  if (i === 0) box(-HR - 0.4, 0, Z - HR + zl / 2, 0.8, 1.0, zl, WC);
  if (i === N) box(CITY + HR + 0.4, 0, Z - HR + zl / 2, 0.8, 1.0, zl, WC);
  if (j === 0) box(X - HR + xl / 2, 0, -HR - 0.4, xl, 1.0, 0.8, WC);
  if (j === N) box(X - HR + xl / 2, 0, CITY + HR + 0.4, xl, 1.0, 0.8, WC);
}
const MAPS = 2, SEA_MAP = '#7ccbef';
function drawChunkMap(ch) {
  const c = document.createElement('canvas'); c.width = c.height = CW * MAPS;
  const g = c.getContext('2d'); g.scale(MAPS, MAPS); g.translate(-ch.x0, -ch.z0);
  g.fillStyle = SEA_MAP; g.fillRect(ch.x0, ch.z0, CW, CW);
  const ax = Math.max(ch.x0, -HR), az = Math.max(ch.z0, -HR), bx = Math.min(ch.x0 + CW, CITY + HR), bz = Math.min(ch.z0 + CW, CITY + HR);
  if (bx > ax && bz > az) { g.fillStyle = '#44474d'; g.fillRect(ax, az, bx - ax, bz - az); }
  for (let i = ch.ci * CS; i < Math.min(ch.ci * CS + CS, N + 1); i++) for (let j = ch.cj * CS; j < Math.min(ch.cj * CS + CS, N + 1); j++) {
    g.fillStyle = SEA_MAP;
    if (j < N && isCanalX(i)) g.fillRect(i * CELL - HR, j * CELL + HR, 2 * HR, CELL - 2 * HR);
    if (i < N && isCanalZ(j)) g.fillRect(i * CELL + HR, j * CELL - HR, CELL - 2 * HR, 2 * HR);
    if (i < N && j < N) { g.fillStyle = '#d3d6da'; g.fillRect(i * CELL + HR, j * CELL + HR, 36, 36); }
  }
  for (const [x, z, w, d, col] of ch.rects) { g.fillStyle = shade(col, 0.88); g.fillRect(x, z, w, d); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.5; g.strokeRect(x, z, w, d); }
  return c;
}
function buildChunk(ci, cj) {
  const ch = { ci, cj, x0: ci * CW - HR, z0: cj * CW - HR, meshes: [], obs: [], rects: [], spots: [], cars: [], phones: [], golds: [], ph: [] };
  newBatches(); curObs = ch.obs; curRects = ch.rects; curSpots = ch.spots; curPhones = ch.ph;
  const segs = [], ints = [], sws = [];
  for (let i = ci * CS; i < Math.min(ci * CS + CS, N + 1); i++) for (let j = cj * CS; j < Math.min(cj * CS + CS, N + 1); j++) buildCell(i, j, segs, ints, sws);
  B_BOX.build(ch.meshes); B_CYL.build(ch.meshes); B_GLASS.build(ch.meshes); B_LIT.build(ch.meshes);
  planes(segGeo, roadMat, segs, ch.meshes, 0.01); planes(intGeo, intMat, ints, ch.meshes, 0.012); planes(swGeo, swMat, sws, ch.meshes, CURB + 0.004);
  curObs = curRects = curSpots = curPhones = null;
  ch.canvas = drawChunkMap(ch);
  for (const s of ch.spots) if (s[3] === 'police' || R() < 0.55) ch.cars.push(new Car(s[3] || pick(['compact', 'compact', 'van', 'sports', 'taxi']), s[0], s[1], s[2]));
  for (const p of ch.ph) {
    let ph = phoneStore.get(p.id); if (!ph) { ph = { x: p.x, z: p.z, cool: 0 }; phoneStore.set(p.id, ph); }
    makePhoneMesh(ph); phones.push(ph); ch.phones.push(ph);
  }
  for (const gb of GOLD_BY_CHUNK.get(ckey(ci, cj)) || []) if (!gb.taken) { makeGoldMesh(gb); ch.golds.push(gb); }
  chunks.set(ckey(ci, cj), ch);
}
function unloadChunk(ch) {
  for (const m of ch.meshes) { scene.remove(m); m.dispose(); }
  for (const o of ch.obs) removeObstacle(o);
  const p = ppos();
  for (const c of ch.cars) if (cars.includes(c) && c !== player.car && !(mission && mission.car === c) && !c.ai && !c.burning && Math.hypot(c.x - p.x, c.z - p.z) > 200) removeCar(c);
  for (const ph of ch.phones) { if (ph.g) scene.remove(ph.g); ph.g = null; const k = phones.indexOf(ph); if (k >= 0) phones.splice(k, 1); }
  for (const gb of ch.golds) if (gb.g) { scene.remove(gb.g); gb.g = null; }
  chunks.delete(ckey(ch.ci, ch.cj));
}
function updateChunks(x, z, sync) {
  const lo = v => Math.max(0, Math.floor((v + HR - LOAD_R) / CW)), hi = v => Math.min(NCH - 1, Math.floor((v + HR + LOAD_R) / CW));
  let todo = [];
  for (let ci = lo(x); ci <= hi(x); ci++) for (let cj = lo(z); cj <= hi(z); cj++) {
    if (chunks.has(ckey(ci, cj))) continue;
    const d = chunkRectDist(ci, cj, x, z); if (d < LOAD_R) todo.push([d, ci, cj]);
  }
  todo.sort((a, b) => a[0] - b[0]);
  if (!sync) todo = todo.slice(0, 1);
  for (const [, ci, cj] of todo) buildChunk(ci, cj);
  for (const ch of [...chunks.values()]) if (chunkRectDist(ch.ci, ch.cj, x, z) > UNLOAD_R) unloadChunk(ch);
}
function genGold() {
  const gs = mulberry(7);
  for (let k = 0; k < TOTAL_GOLD; k++) {
    const i = Math.floor(gs() * N), j = Math.floor(gs() * N), b = blockAt(i, j);
    let x, z, y = CURB;
    const side = Math.floor(gs() * 4), t = 6 + gs() * 24;
    x = side % 2 ? b.x0 + (side === 1 ? 34.6 : 1.4) : b.x0 + t; z = side % 2 ? b.z0 + t : b.z0 + (side === 0 ? 1.4 : 34.6);
    const gb = { x, z, y, g: null, taken: false }; goldBricks.push(gb);
    const key = ckey(Math.floor(i / CS), Math.floor(j / CS));
    if (!GOLD_BY_CHUNK.has(key)) GOLD_BY_CHUNK.set(key, []); GOLD_BY_CHUNK.get(key).push(gb);
  }
}
/* carte du monde (1 bloc = 4 px) */
const WMS = 4, worldImg = document.createElement('canvas');
function buildWorldMap() {
  worldImg.width = worldImg.height = N * WMS + 1;
  const g = worldImg.getContext('2d');
  g.fillStyle = '#44474d'; g.fillRect(0, 0, N * WMS + 1, N * WMS + 1);
  const tcol = { park: '#5cc04f', playground: '#5cc04f', plaza: '#e8e1d3', beach: '#f2e0a6', hospital: '#ff6b6b', police: '#3a7bff', garage: '#ffd21f', containers: '#c08060', glass: '#7fb0e0' };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const t = TYPES[bType[i * N + j]];
    g.fillStyle = tcol[t] || DKINDS[DISTRICTS[bDist[i * N + j]].k].col;
    g.fillRect(i * WMS + 1, j * WMS + 1, WMS - 1, WMS - 1);
  }
  g.fillStyle = SEA_MAP;
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) if (isCanalX(i)) g.fillRect(i * WMS, j * WMS + 1, 1, WMS - 1);
  for (let j = 0; j <= N; j++) for (let i = 0; i < N; i++) if (isCanalZ(j)) g.fillRect(i * WMS + 1, j * WMS, WMS - 1, 1);
}

/* ----------------------------- FIGURES ---------------------------- */
const SKINS = ['#f6d7b3', '#e0ac69', '#c68642', '#8d5524', '#ffcd94', '#f2c94c'];
const PANTS = ['#1b2a34', '#0057a8', '#6c6e68', '#958a73', '#237841', '#a83d15', '#ffffff', '#d01712'];
const HAIRS = ['#2b1b0e', '#5a3a1a', '#e4cd9e', '#1b1b1b', '#a83d15', '#d0d0d0'];
let torsoGeo;
function getTorsoGeo() {
  if (!torsoGeo) {
    let g = new THREE.CylinderGeometry(0.38 * Math.SQRT2, 0.5 * Math.SQRT2, 1.0, 4, 1);
    g.rotateY(Math.PI / 4); g.scale(1, 1, 0.55); g = g.toNonIndexed(); g.computeVertexNormals(); torsoGeo = g;
  }
  return torsoGeo;
}
function makeFigure(opt = {}) {
  const c = {
    skin: opt.skin || pick(SKINS), shirt: opt.shirt || pick(PALETTE), pants: opt.pants || pick(PANTS),
    hair: opt.hair || pick(HAIRS), hat: opt.hat ?? (R() < 0.35 ? pick(PALETTE) : null),
  };
  const g = new THREE.Group();
  const mkLeg = x => {
    const p = new THREE.Group(); p.position.set(x, 0.98, 0);
    const l = mesh(rbox(0.46, 0.92, 0.52), c.pants); l.position.y = -0.47; p.add(l); g.add(p); return p;
  };
  const legL = mkLeg(-0.24), legR = mkLeg(0.24);
  const hips = mesh(rbox(0.98, 0.2, 0.54), c.pants); hips.position.y = 1.06; g.add(hips);
  const torso = mesh(getTorsoGeo(), c.shirt); torso.position.y = 1.66; g.add(torso);
  const mkArm = s => {
    const p = new THREE.Group(); p.position.set(s * 0.5, 2.05, 0);
    const a = mesh(rbox(0.26, 0.78, 0.3), c.shirt); a.position.set(s * 0.1, -0.34, 0); a.rotation.z = s * 0.18; p.add(a);
    const h = mesh(cyl(0.13, 0.13, 0.2, 10), c.skin); h.position.set(s * 0.18, -0.8, 0.02); p.add(h);
    g.add(p); return p;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  const neck = mesh(cyl(0.15, 0.15, 0.12, 10), c.skin); neck.position.y = 2.2; g.add(neck);
  const head = mesh(cyl(0.34, 0.34, 0.56, 18), c.skin); head.position.y = 2.53; g.add(head);
  for (const s of [-1, 1]) { const e = mesh(rbox(0.07, 0.11, 0.04, 0.02), '#1b1b1b'); e.position.set(s * 0.12, 2.6, 0.33); g.add(e); }
  const mouth = mesh(rbox(0.2, 0.04, 0.04, 0.015), '#1b1b1b'); mouth.position.set(0, 2.43, 0.33); g.add(mouth);
  if (c.hat) {
    const cap = mesh(cyl(0.37, 0.37, 0.2, 18), c.hat); cap.position.y = 2.9; g.add(cap);
    const brim = mesh(rbox(0.6, 0.06, 0.36, 0.03), c.hat); brim.position.set(0, 2.83, 0.38); g.add(brim);
  } else {
    const hair = mesh(cyl(0.37, 0.36, 0.3, 18), c.hair); hair.position.set(0, 2.86, -0.02); g.add(hair);
    const back = mesh(rbox(0.72, 0.42, 0.24, 0.05), c.hair); back.position.set(0, 2.62, -0.24); g.add(back);
  }
  return { group: g, legL, legR, armL, armR, colors: c, phase: 0 };
}
function animFigure(f, speed, dt) {
  f.phase += dt * speed * 2.4;
  const a = Math.min(1, speed / 2) * 0.8, s = Math.sin(f.phase) * a;
  f.legL.rotation.x = s; f.legR.rotation.x = -s; f.armL.rotation.x = -s * 0.8; f.armR.rotation.x = s * 0.8;
}
function poseSit(f) { f.legL.rotation.x = f.legR.rotation.x = -1.45; f.armL.rotation.x = f.armR.rotation.x = -1.15; }
function poseStand(f) { f.legL.rotation.x = f.legR.rotation.x = 0; f.armL.rotation.x = f.armR.rotation.x = 0; }

/* ------------------------------ CARS ------------------------------ */
const CAR_TYPES = {
  compact: { len: 4.2, wid: 2.2, max: 27, acc: 17, grip: 7, hp: 100, mass: 1, colors: ['#d01712', '#0057a8', '#237841', '#fe8a18', '#5a93db', '#ffffff', '#a0a5a9', '#c870a0', '#4b9f4a'] },
  sports: { len: 4.6, wid: 2.3, max: 40, acc: 27, grip: 8.5, hp: 90, mass: 0.9, colors: ['#d01712', '#f5cd2f', '#fe8a18', '#1b2a34'] },
  van: { len: 5.2, wid: 2.4, max: 22, acc: 11, grip: 5.5, hp: 170, mass: 1.6, colors: ['#ffffff', '#a0a5a9', '#958a73', '#0057a8'] },
  taxi: { len: 4.4, wid: 2.2, max: 29, acc: 18, grip: 7, hp: 110, mass: 1, colors: ['#f5cd2f'] },
  police: { len: 4.6, wid: 2.3, max: 35, acc: 23, grip: 8, hp: 160, mass: 1.25, colors: ['#ffffff'] },
};
const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.42, 18).rotateZ(Math.PI / 2);
const hubGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.46, 12).rotateZ(Math.PI / 2);
const studGeoSmall = cyl(0.27, 0.27, 0.2, 12);

function makeCarMesh(type, color) {
  const T = CAR_TYPES[type], L = T.len, W = T.wid;
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const add = (m, x, y, z) => { m.position.set(x, y, z); body.add(m); return m; };
  add(mesh(rbox(W - 0.1, 0.35, L), '#2e3236'), 0, 0.62, 0);
  const bodyH = type === 'sports' ? 0.48 : 0.6, top = 0.8 + bodyH;
  add(mesh(rbox(W, bodyH, L - 0.15), color), 0, 0.8 + bodyH / 2, 0);
  for (const s of [-1, 1]) {
    add(new THREE.Mesh(rbox(0.46, 0.22, 0.1, 0.03), headMat), s * (W / 2 - 0.42), top - 0.2, L / 2 - 0.06);
    add(new THREE.Mesh(rbox(0.4, 0.2, 0.1, 0.03), tailMat), s * (W / 2 - 0.4), top - 0.2, -L / 2 + 0.06);
  }
  add(mesh(rbox(W - 1.2, 0.22, 0.1, 0.03), '#1b1b1b'), 0, top - 0.25, L / 2 - 0.04);
  let driver = null, seatZ = -L * 0.12;
  if (type === 'van') {
    add(mesh(rbox(W, 1.6, L * 0.64), color), 0, top + 0.8, -L * 0.17);
    add(new THREE.Mesh(rbox(W - 0.4, 0.8, 0.1, 0.03), glassMat), 0, top + 1.05, L * 0.15 + 0.02);
    for (const s of [-1, 1]) add(new THREE.Mesh(rbox(0.08, 0.6, 1.0, 0.02), glassMat), s * (W / 2 + 0.01), top + 1.05, L * 0.05);
    add(mesh(rbox(W - 0.1, 0.12, 0.4), '#f5cd2f'), 0, top + 0.6, L * 0.16);
  } else {
    const ws = add(new THREE.Mesh(rbox(W - 0.3, 0.75, 0.1, 0.03), glassMat), 0, top + 0.35, L * 0.08);
    ws.rotation.x = -0.35;
    add(mesh(rbox(1.7, 0.75, 0.4), '#1b1b1b'), 0, top + 0.37, seatZ - 0.55);
    add(mesh(rbox(W, 0.28, L * 0.26), color), 0, top + 0.14, -L / 2 + L * 0.13 + 0.07);
    const sw = add(mesh(cyl(0.24, 0.24, 0.06, 14), '#1b1b1b'), 0.42, top + 0.55, seatZ + 0.75); sw.rotation.x = 1.0;
    if (type === 'sports') {
      for (const s of [-0.7, 0.7]) add(mesh(rbox(0.12, 0.5, 0.12), '#1b1b1b'), s, top + 0.5, -L / 2 + 0.35);
      add(mesh(rbox(W, 0.1, 0.55), color), 0, top + 0.78, -L / 2 + 0.35);
      add(mesh(rbox(0.3, 0.02, L - 0.3), '#ffffff'), -0.35, 0.8 + bodyH + 0.005, 0);
      add(mesh(rbox(0.3, 0.02, L - 0.3), '#ffffff'), 0.35, 0.8 + bodyH + 0.005, 0);
    }
    if (type === 'police' || type === 'taxi') {
      const bz = -L * 0.33;
      for (const s of [-1, 1]) add(mesh(rbox(0.14, 1.0, 0.14), '#2e3236'), s * (W / 2 - 0.2), top + 0.5, bz);
      add(mesh(rbox(W - 0.2, 0.14, 0.22), '#2e3236'), 0, top + 1.02, bz);
      if (type === 'police') {
        add(new THREE.Mesh(rbox(0.7, 0.3, 0.35, 0.05), sirenRed), -0.45, top + 1.25, bz);
        add(new THREE.Mesh(rbox(0.7, 0.3, 0.35, 0.05), sirenBlue), 0.45, top + 1.25, bz);
        add(mesh(rbox(W + 0.02, 0.22, L * 0.55), '#1b2a34'), 0, 0.8 + bodyH * 0.45, 0);
      } else {
        add(mesh(rbox(1.0, 0.4, 0.26), '#1b1b1b'), 0, top + 1.3, bz);
        add(mesh(rbox(0.9, 0.3, 0.28), '#f5cd2f'), 0, top + 1.3, bz);
        add(mesh(rbox(W + 0.02, 0.16, L * 0.6), '#1b1b1b'), 0, 0.8 + bodyH * 0.5, 0);
      }
    }
    driver = makeFigure(); driver.group.scale.setScalar(0.85);
    driver.group.position.set(0, top - 0.75, seatZ); poseSit(driver); body.add(driver.group);
  }
  const wheels = [];
  for (const sx of [-1, 1]) for (const sz of [1, -1]) {
    const piv = new THREE.Group(); piv.position.set(sx * (W / 2 - 0.05), 0.55, sz * (L / 2 - 0.95));
    const spin = new THREE.Group(); spin.add(mesh(wheelGeo, '#1b1b1b'));
    const hub = mesh(hubGeo, '#c8c8c8'); spin.add(hub);
    const bolt = mesh(rbox(0.1, 0.12, 0.12, 0.02), '#7a7a7a'); bolt.position.set(sx * 0.24, 0.18, 0); spin.add(bolt);
    piv.add(spin); body.add(piv); wheels.push({ piv, spin, front: sz > 0 });
  }
  return { group: g, body, wheels, driver, seat: { y: top - 0.75, z: seatZ } };
}

const cars = [];
class Car {
  constructor(type, x, z, h, color) {
    this.type = type; this.T = CAR_TYPES[type];
    this.color = color || pick(this.T.colors);
    const m = makeCarMesh(type, this.color);
    this.group = m.group; this.body = m.body; this.wheels = m.wheels; this.driverFig = m.driver; this.seat = m.seat;
    this.x = x; this.z = z; this.h = h; this.vx = 0; this.vz = 0; this.vf = 0; this.y = groundY(x, z);
    this.steer = 0; this.hp = this.T.hp; this.ai = null; this.inp = { t: 0, s: 0, hb: true };
    this.isPolice = type === 'police'; this.burning = false; this.exploded = false; this.fxT = 0; this.tilt = 0;
    this.setDriver(false);
    scene.add(this.group); cars.push(this); this.sync(0);
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  setDriver(v) { if (this.driverFig) this.driverFig.group.visible = v; }
  sync(dt) {
    this.y = lerp(this.y, groundY(this.x, this.z), Math.min(1, dt * 12 + (dt === 0 ? 1 : 0)));
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.h;
    this.tilt = lerp(this.tilt, clamp(-this.steer * this.vf * 0.004, -0.08, 0.08), Math.min(1, dt * 6));
    this.body.rotation.z = this.tilt;
    for (const w of this.wheels) {
      w.spin.rotation.x += this.vf * dt / 0.55;
      if (w.front) w.piv.rotation.y = -this.steer * 0.45;
    }
  }
}
function removeCar(c) {
  scene.remove(c.group);
  const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1);
}

function carPhysics(c, dt) {
  const T = c.T, inp = c.burning ? { t: 0, s: 0, hb: true } : c.inp;
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  let vf = c.vx * fx + c.vz * fz, vr = c.vx * -fz + c.vz * fx;
  const thr = inp.t;
  if (thr > 0) { if (vf < T.max) vf += T.acc * thr * dt * (vf < 0 ? 2.2 : 1); }
  else if (thr < 0) { if (vf > 0.5) vf -= 34 * dt * -thr; else if (vf > -T.max * 0.4) vf -= T.acc * 0.6 * -thr * dt; }
  else vf -= Math.sign(vf) * Math.min(Math.abs(vf), 4 * dt);
  vf -= vf * 0.22 * dt;
  if (inp.hb) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 8 * dt);
  c.steer = lerp(c.steer, inp.s, 1 - Math.exp(-10 * dt));
  const sf = clamp(vf / 5, -1, 1);
  const yaw = c.steer * sf * (inp.hb ? 3.2 : 2.4) * (1 - Math.min(Math.abs(vf) / T.max, 1) * 0.4);
  c.h = wrapA(c.h - yaw * dt);
  vr -= vr * Math.min(1, (inp.hb ? 1.1 : T.grip) * dt);
  const nx = Math.sin(c.h), nz = Math.cos(c.h);
  c.vx = nx * vf - nz * vr; c.vz = nz * vf + nx * vr;
  c.x += c.vx * dt; c.z += c.vz * dt;
  c.vf = vf; c.drift = Math.abs(vr);
}

function carCircles(c) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h), off = c.T.len / 2 - c.T.wid / 2;
  return [[c.x + fx * off, c.z + fz * off], [c.x - fx * off, c.z - fz * off]];
}
function carVsWorld(c) {
  const r = c.T.wid / 2;
  for (const [px, pz] of carCircles(c)) {
    const res = resolveCircle(px, pz, r);
    if (!res.hit) continue;
    c.x += res.x - px; c.z += res.z - pz;
    const vn = c.vx * res.nx + c.vz * res.nz;
    if (vn < 0) {
      c.vx -= 1.3 * vn * res.nx; c.vz -= 1.3 * vn * res.nz;
      const imp = -vn;
      if (imp > 7) {
        damageCar(c, (imp - 7) * 3, res.x - res.nx * r, res.z - res.nz * r);
        if (c === player.car) { sfx.crash(Math.min(1, imp / 25)); shake = Math.min(1.2, imp / 20); }
      }
    }
  }
}
function carVsCar() {
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6) continue;
      const ra = a.T.wid / 2, rb = b.T.wid / 2;
      for (const ca of carCircles(a)) for (const cb of carCircles(b)) {
        let dx = cb[0] - ca[0], dz = cb[1] - ca[1]; const d = Math.hypot(dx, dz);
        if (d >= ra + rb || d < 1e-4) continue;
        dx /= d; dz /= d;
        const ov = ra + rb - d, ma = a.T.mass, mb = b.T.mass, tot = ma + mb;
        a.x -= dx * ov * mb / tot; a.z -= dz * ov * mb / tot; b.x += dx * ov * ma / tot; b.z += dz * ov * ma / tot;
        const rv = (b.vx - a.vx) * dx + (b.vz - a.vz) * dz;
        if (rv < 0) {
          const jimp = -(1.3) * rv / (1 / ma + 1 / mb);
          a.vx -= jimp / ma * dx; a.vz -= jimp / ma * dz; b.vx += jimp / mb * dx; b.vz += jimp / mb * dz;
          const imp = -rv;
          if (imp > 6) {
            damageCar(a, (imp - 6) * 2.4, (ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2);
            damageCar(b, (imp - 6) * 2.4);
            const pc = a === player.car ? b : b === player.car ? a : null;
            if (pc) {
              sfx.crash(Math.min(1, imp / 22)); shake = Math.min(1.2, imp / 18);
              if (pc.isPolice) addHeat(0.5);
              else if (pc.ai && imp > 10 && policeNear(40)) addHeat(0.3);
            }
          }
        }
      }
    }
  }
}

/* --------------------------- PARTICLES ---------------------------- */
const debris = [], puffs = [];
function shatter(root, vx, vz, power = 1) {
  root.updateMatrixWorld(true);
  const list = [];
  root.traverse(o => { if (o.isMesh) { let v = true, p = o; while (p) { if (!p.visible) { v = false; break; } p = p.parent; } if (v) list.push(o); } });
  for (const m of list) {
    const d = new THREE.Mesh(m.geometry, m.material);
    m.matrixWorld.decompose(d.position, d.quaternion, d.scale);
    d.castShadow = true; scene.add(d);
    debris.push({
      m: d, vx: vx * 0.6 + (R() - 0.5) * 9 * power, vy: 3 + R() * 7 * power, vz: vz * 0.6 + (R() - 0.5) * 9 * power,
      ax: (R() - 0.5) * 14, ay: (R() - 0.5) * 14, az: (R() - 0.5) * 14, life: 4 + R() * 2, s0: d.scale.clone(),
    });
  }
  while (debris.length > 450) { const o = debris.shift(); scene.remove(o.m); }
}
const sparkGeo = rbox(0.4, 0.24, 0.4, 0.04);
function sparks(x, z, color, n) {
  for (let i = 0; i < n; i++) {
    const d = mesh(sparkGeo, color); d.position.set(x, 1 + R(), z); scene.add(d);
    debris.push({ m: d, vx: (R() - 0.5) * 10, vy: 3 + R() * 5, vz: (R() - 0.5) * 10, ax: R() * 10, ay: R() * 10, az: 0, life: 1.5 + R(), s0: d.scale.clone() });
  }
}
function updateDebris(dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const o = debris[i], p = o.m.position;
    o.vy -= 26 * dt; p.x += o.vx * dt; p.y += o.vy * dt; p.z += o.vz * dt;
    o.m.rotation.x += o.ax * dt; o.m.rotation.y += o.ay * dt; o.m.rotation.z += o.az * dt;
    const gy = groundY(p.x, p.z) + 0.15;
    if (p.y < gy) { p.y = gy; o.vy *= -0.35; o.vx *= 0.6; o.vz *= 0.6; o.ax *= 0.5; o.ay *= 0.5; o.az *= 0.5; }
    o.life -= dt;
    if (o.life < 0.6) o.m.scale.copy(o.s0).multiplyScalar(Math.max(0.01, o.life / 0.6));
    if (o.life <= 0) { scene.remove(o.m); debris.splice(i, 1); }
  }
}
const puffGeo = rbox(0.7, 0.7, 0.7, 0.1);
const smokeMat = new THREE.MeshStandardMaterial({ color: '#555', roughness: 1, transparent: true, opacity: 0.7 });
const fireMats = ['#ff4a10', '#ff9a1a', '#ffd21f'].map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2 }));
function puff(x, y, z, fire, big = 1) {
  if (puffs.length > 220) return;
  const m = new THREE.Mesh(puffGeo, fire ? pick(fireMats) : smokeMat);
  m.position.set(x + (R() - 0.5), y, z + (R() - 0.5)); m.rotation.set(R() * 3, R() * 3, 0);
  const s = (0.5 + R() * 0.6) * big; m.scale.setScalar(s); scene.add(m);
  puffs.push({ m, vy: fire ? 3 + R() * 2 : 2 + R(), vx: (R() - 0.5) * 1.5, vz: (R() - 0.5) * 1.5, life: fire ? 0.6 + R() * 0.4 : 1.4 + R(), max: 0, s, grow: fire ? -0.6 : 0.8 });
}
function updatePuffs(dt) {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    p.s = Math.max(0.01, p.s + p.grow * dt); p.m.scale.setScalar(p.s); p.m.rotation.y += dt;
    p.life -= dt; if (p.life <= 0) { scene.remove(p.m); puffs.splice(i, 1); }
  }
}

/* ------------------------------ PEDS ------------------------------ */
const peds = [];
function cornerOf(bi, bj, k) {
  const x0 = bi * CELL + HR + 1.6, x1 = bi * CELL + CELL - HR - 1.6, z0 = bj * CELL + HR + 1.6, z1 = bj * CELL + CELL - HR - 1.6;
  return k === 0 ? [x0, z0] : k === 1 ? [x1, z0] : k === 2 ? [x1, z1] : [x0, z1];
}
class Ped {
  constructor(bi, bj, colors, at) {
    this.fig = makeFigure(colors || {}); scene.add(this.fig.group);
    this.bi = bi; this.bj = bj; this.dir = R() < 0.5 ? 1 : -1; this.idx = Math.floor(R() * 4);
    this.speed = 1.7 + R() * 0.9; this.wait = 0; this.cross = null; this.run = 0; this.h = 0;
    if (at) {
      this.x = at.x; this.z = at.z;
      let best = 0, bd = 1e9;
      for (let k = 0; k < 4; k++) { const c = cornerOf(bi, bj, k), d = Math.hypot(c[0] - at.x, c[1] - at.z); if (d < bd) { bd = d; best = k; } }
      this.idx = best; this.run = 4;
    } else {
      const a = cornerOf(bi, bj, (this.idx - this.dir + 4) % 4), b = cornerOf(bi, bj, this.idx), t = R();
      this.x = lerp(a[0], b[0], t); this.z = lerp(a[1], b[1], t);
    }
    peds.push(this);
  }
  update(dt) {
    const f = this.fig;
    if (this.wait > 0) { this.wait -= dt; animFigure(f, 0, dt); f.legL.rotation.x *= 0.8; f.legR.rotation.x *= 0.8; this.place(); return; }
    const pc = player.car;
    if (pc && pc.speed > 10) { const d = Math.hypot(pc.x - this.x, pc.z - this.z); if (d < 10) this.run = 1.5; }
    const tgt = this.cross ? this.cross.t : cornerOf(this.bi, this.bj, this.idx);
    const dx = tgt[0] - this.x, dz = tgt[1] - this.z, d = Math.hypot(dx, dz);
    const sp = this.speed * (this.run > 0 ? 2.8 : 1);
    if (this.run > 0) this.run -= dt;
    if (d < 0.3) {
      if (this.cross) { this.bi = this.cross.bi; this.bj = this.cross.bj; this.idx = this.cross.k; this.cross = null; this.idx = (this.idx + this.dir + 4) % 4; }
      else if (R() < 0.3) {
        const k = this.idx, opts = [];
        const xn = (k === 0 || k === 3) ? -1 : 1, zn = (k === 0 || k === 1) ? -1 : 1;
        if (this.bi + xn >= 0 && this.bi + xn < N && !isCanalX(this.bi + (xn > 0 ? 1 : 0))) opts.push({ bi: this.bi + xn, bj: this.bj, k: [1, 0, 3, 2][k] });
        if (this.bj + zn >= 0 && this.bj + zn < N && !isCanalZ(this.bj + (zn > 0 ? 1 : 0))) opts.push({ bi: this.bi, bj: this.bj + zn, k: [3, 2, 1, 0][k] });
        if (opts.length) { const o = pick(opts); o.t = cornerOf(o.bi, o.bj, o.k); this.cross = o; }
        else this.idx = (this.idx + this.dir + 4) % 4;
      } else {
        if (R() < 0.1) this.dir = -this.dir;
        this.idx = (this.idx + this.dir + 4) % 4;
        if (R() < 0.15) this.wait = 1 + R() * 2;
      }
    } else {
      const st = Math.min(d, sp * dt);
      this.x += dx / d * st; this.z += dz / d * st;
      const th = Math.atan2(dx, dz); this.h += wrapA(th - this.h) * Math.min(1, dt * 10);
    }
    animFigure(f, sp, dt);
    this.place();
  }
  place() { this.fig.group.position.set(this.x, groundY(this.x, this.z), this.z); this.fig.group.rotation.y = this.h; }
}
function killPed(p, vx, vz) {
  shatter(p.fig.group, vx, vz, 1.1);
  scene.remove(p.fig.group);
  const i = peds.indexOf(p); if (i >= 0) peds.splice(i, 1);
  sfx.bricks(8);
}
function spawnPed(minD, maxD) {
  const p = ppos(), ri = Math.ceil(maxD / CELL) + 1;
  for (let t = 0; t < 30; t++) {
    const bi = Math.floor(p.x / CELL) + Math.floor(R() * (2 * ri + 1)) - ri, bj = Math.floor(p.z / CELL) + Math.floor(R() * (2 * ri + 1)) - ri;
    if (bi < 0 || bj < 0 || bi >= N || bj >= N || !isLoadedAt(bi * CELL + 25, bj * CELL + 25)) continue;
    const d = Math.hypot(bi * CELL + 25 - p.x, bj * CELL + 25 - p.z);
    if (d < minD || d > maxD) continue;
    return new Ped(bi, bj);
  }
}
function ejectDriver(c) {
  if (!c.driverFig || !c.driverFig.group.visible) return;
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  const x = c.x + fz * 2.2, z = c.z - fx * 2.2;
  const bi = clamp(Math.floor(x / CELL), 0, N - 1), bj = clamp(Math.floor(z / CELL), 0, N - 1);
  const p = new Ped(bi, bj, c.driverFig.colors, { x, z });
  p.h = c.h; c.setDriver(false);
}

/* ------------------------------ AUDIO ----------------------------- */
class Sfx {
  init() {
    if (this.ctx) return;
    const C = new (window.AudioContext || window.webkitAudioContext)(); this.ctx = C;
    this.master = C.createGain(); this.master.gain.value = 0.55; this.master.connect(C.destination);
    this.eng = C.createOscillator(); this.eng.type = 'sawtooth';
    this.engF = C.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 500;
    this.engG = C.createGain(); this.engG.gain.value = 0;
    this.eng.connect(this.engF).connect(this.engG).connect(this.master); this.eng.start();
    this.sir = C.createOscillator(); this.sir.type = 'triangle'; this.sirG = C.createGain(); this.sirG.gain.value = 0;
    this.sir.connect(this.sirG).connect(this.master); this.sir.start();
    const len = C.sampleRate; const b = C.createBuffer(1, len, C.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = b;
  }
  noiseHit(dur, freq, type, vol, delay = 0) {
    const C = this.ctx; if (!C) return;
    const s = C.createBufferSource(); s.buffer = this.noise;
    const f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = C.createGain(); const t = C.currentTime + delay;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  tone(freq, dur, type = 'sine', vol = 0.15, delay = 0) {
    const C = this.ctx; if (!C) return;
    const o = C.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = C.createGain(); const t = C.currentTime + delay;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  crash(v) { this.noiseHit(0.35, 700, 'bandpass', 0.3 + v * 0.6); this.bricks(3); }
  bricks(n = 6) { for (let i = 0; i < n; i++) this.noiseHit(0.05 + Math.random() * 0.05, 2500 + Math.random() * 3500, 'bandpass', 0.35, Math.random() * 0.3); }
  explosion() { this.noiseHit(1.5, 260, 'lowpass', 1.2); this.noiseHit(0.6, 1200, 'bandpass', 0.5); this.bricks(14); }
  coin() { this.tone(988, 0.1, 'square', 0.1); this.tone(1319, 0.3, 'square', 0.1, 0.09); }
  horn() { this.tone(370, 0.4, 'square', 0.1); this.tone(466, 0.4, 'square', 0.08); }
  door() { this.noiseHit(0.08, 900, 'lowpass', 0.4); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'square', 0.1, i * 0.12)); }
  fail() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.3, 'sawtooth', 0.08, i * 0.2)); }
  update(inCar, speed, siren, t) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.eng.frequency.setTargetAtTime(36 + speed * 3.4 + (inCar && keyDown('up') ? 10 : 0), now, 0.06);
    this.engG.gain.setTargetAtTime(inCar ? 0.07 : 0, now, 0.1);
    this.sir.frequency.setTargetAtTime(Math.floor(t * 2.4) % 2 ? 960 : 720, now, 0.02);
    this.sirG.gain.setTargetAtTime(siren * 0.045, now, 0.15);
  }
  setMute(m) { if (this.master) this.master.gain.value = m ? 0 : 0.55; }
}
const sfx = new Sfx();

/* ------------------------------ INPUT ----------------------------- */
const keys = {};
const BIND = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  hb: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'],
};
const keyDown = a => BIND[a].some(c => keys[c]);
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'Tab'].includes(e.code)) e.preventDefault();
  if (!keys[e.code]) onPress(e);
  keys[e.code] = true;
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* ------------------------------ GAME ------------------------------ */
const player = { x: 0, z: 0, h: Math.PI, vx: 0, vz: 0, kx: 0, kz: 0, hp: 100, car: null, money: 0, fig: null, alive: true };
let heat = 0, wanted = 0, lostT = 0, bustT = 0, gameTime = 0, state = 'menu', camMode = 0, deadT = 0, deadReason = '';
let muted = false, shake = 0, displayMoney = 0, policeSpawnT = 0, pedRespawnT = 0, heatHitT = 0;
const stats = { wrecked: 0, bricks: 0 };

function addHeat(v) { heat = Math.min(5.99, heat + v); }
function policeNear(r) { const px = player.car ? player.car.x : player.x, pz = player.car ? player.car.z : player.z; return cars.some(c => c.isPolice && !c.burning && Math.hypot(c.x - px, c.z - pz) < r); }
function ppos() { return player.car ? { x: player.car.x, z: player.car.z, vx: player.car.vx, vz: player.car.vz } : { x: player.x, z: player.z, vx: player.vx, vz: player.vz }; }

function damageCar(c, amt, x, z) {
  if (c.exploded) return;
  c.hp -= amt;
  if (amt > 4) sparks(x ?? c.x, z ?? c.z, c.color, Math.min(5, Math.ceil(amt / 6)));
  if (c.hp <= 0 && !c.burning) {
    c.burning = true; c.burnT = 4;
    if (c.ai) { ejectDriver(c); c.ai = null; }
    if (c === player.car) showMsg('Ça va exploser ! Sors vite (E) !', 2.5);
  }
}
function explode(c) {
  c.exploded = true;
  const inside = player.car === c;
  shatter(c.group, c.vx, c.vz, 2.2);
  for (let i = 0; i < 24; i++) puff(c.x, 1 + R() * 2, c.z, true, 1.6);
  for (let i = 0; i < 10; i++) puff(c.x, 1.5 + R() * 2, c.z, false, 1.8);
  boomLight.position.set(c.x, 4, c.z); boomLight.intensity = 400;
  sfx.explosion(); stats.wrecked++;
  const p = ppos(); const dp = Math.hypot(c.x - p.x, c.z - p.z);
  if (dp < 60) shake = Math.max(shake, 1.5 * (1 - dp / 60));
  for (const q of [...peds]) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < 7) killPed(q, (q.x - c.x) * 2, (q.z - c.z) * 2); }
  for (const o of cars) {
    if (o === c || o.exploded) continue;
    const d = Math.hypot(o.x - c.x, o.z - c.z);
    if (d < 9) { damageCar(o, (9 - d) * 14); o.vx += (o.x - c.x) / d * (9 - d) * 2; o.vz += (o.z - c.z) / d * (9 - d) * 2; }
  }
  if (inside) { player.car = null; killPlayer('wasted'); }
  else if (!player.car && player.alive && dp < 7) hurt((7 - dp) * 14, (p.x - c.x) / dp * 10, (p.z - c.z) / dp * 10);
  if (c.isPolice && player.alive && dp < 30) addHeat(1);
  removeCar(c);
}
function hurt(v, kx = 0, kz = 0) {
  if (!player.alive) return;
  player.hp -= v; player.kx += kx; player.kz += kz;
  if (player.hp <= 0) { player.hp = 0; killPlayer('wasted'); }
}
function killPlayer(reason) {
  if (!player.alive) return;
  player.alive = false; deadT = 3.5; deadReason = reason;
  if (reason === 'wasted') {
    if (player.fig.group.parent === scene && player.fig.group.visible) shatter(player.fig.group, player.kx, player.kz, 1.2);
    player.fig.group.visible = false;
    bigText('K.O. !', 'Retour à l\'hôpital', 3.2, '#ff4a3a');
  } else {
    bigText('ARRÊTÉ !', 'La police t\'a coincé', 3.2, '#5aa0ff');
  }
  if (mission) failMission(true);
  sfx.fail();
}
function respawn() {
  if (player.car) leaveCar(true);
  const pt = nearestSpecial(deadReason === 'busted' ? 'police' : 'hospital', player.x, player.z);
  updateChunks(pt.x, pt.z, true);
  player.x = pt.x; player.z = pt.z; camT.set(pt.x, 0, pt.z); player.vx = player.vz = player.kx = player.kz = 0; player.h = 0;
  player.hp = 100; heat = 0; wanted = 0; lostT = 0; bustT = 0;
  const fee = deadReason === 'busted' ? Math.min(player.money, Math.max(100, Math.floor(player.money * 0.1))) : Math.min(player.money, 200);
  player.money -= fee;
  scene.add(player.fig.group); player.fig.group.visible = true; player.fig.group.scale.setScalar(1);
  player.fig.group.position.set(player.x, CURB, player.z); player.fig.group.rotation.set(0, 0, 0); poseStand(player.fig);
  player.alive = true;
  if (fee) showMsg(`-$${fee} ${deadReason === 'busted' ? '(amende)' : '(frais d\'hôpital)'}`, 3);
}

function enterCar(c) {
  if (c.ai) { ejectDriver(c); if (c.isPolice) addHeat(2); else if (policeNear(40)) addHeat(1); c.ai = null; }
  else c.setDriver(false);
  player.car = c;
  const f = player.fig;
  c.body.add(f.group); f.group.position.set(0, c.seat.y, c.seat.z); f.group.rotation.set(0, 0, 0); f.group.scale.setScalar(0.85);
  poseSit(f); f.group.visible = c.type !== 'van';
  sfx.door();
  if (mission && mission.type === 'steal' && mission.car === c && mission.phase === 0) { mission.phase = 1; showMsg('Parfait ! Amène-la au garage.', 3); }
}
function leaveCar(force) {
  const c = player.car; if (!c) return;
  if (!force && c.speed > 9) { showMsg('Ralentis pour sortir !', 1.2); return; }
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  let spot = null;
  for (const s of [1, -1]) {
    const x = c.x + fz * 2.2 * s, z = c.z - fx * 2.2 * s;
    const r = resolveCircle(x, z, 0.6);
    if (!r.hit) { spot = { x, z }; break; }
  }
  if (!spot) spot = resolveCircle(c.x + fz * 2.2, c.z - fx * 2.2, 0.6);
  player.car = null; c.ai = null; c.inp = { t: 0, s: 0, hb: true };
  const f = player.fig; scene.add(f.group); f.group.visible = true; f.group.scale.setScalar(1); poseStand(f);
  player.x = spot.x; player.z = spot.z; player.vx = c.vx * 0.3; player.vz = c.vz * 0.3; player.h = c.h;
  sfx.door();
}

function onPress(e) {
  const k = e.key.toLowerCase();
  if (state === 'menu') { if (e.code === 'Enter') startGame(); return; }
  if (worldMapOpen) {
    if (e.code === 'Tab' || e.code === 'Escape' || e.code === 'KeyN') openMap(false);
    else if (e.code === 'Backspace' || e.code === 'Delete') clearWaypoint();
    else if (e.code === 'Space') { const p = ppos(); mapCx = p.x; mapCz = p.z; mapDirty = true; }
    return;
  }
  if (e.code === 'Tab' || e.code === 'KeyN') { if (state === 'play') openMap(true); return; }
  if (k === 'p' || e.code === 'Escape') { state = state === 'paused' ? 'play' : state === 'play' ? 'paused' : state; bigText(state === 'paused' ? 'PAUSE' : '', '', state === 'paused' ? 1e9 : 0); return; }
  if (e.code === 'F1') { document.getElementById('help').classList.toggle('hidden'); return; }
  if (k === 'm') { muted = !muted; sfx.setMute(muted); return; }
  if (k === 'c') { camMode = 1 - camMode; return; }
  if (state !== 'play' || !player.alive) return;
  if (k === 'h' && player.car) sfx.horn();
  if (k === 'e' || k === 'f') {
    if (player.car) leaveCar(false);
    else {
      let best = null, bd = 3.6;
      for (const c of cars) {
        if (c.exploded) continue;
        const fx = Math.sin(c.h), fz = Math.cos(c.h), dx = player.x - c.x, dz = player.z - c.z;
        const al = clamp(dx * fx + dz * fz, -c.T.len / 2, c.T.len / 2);
        const d = Math.hypot(dx - fx * al, dz - fz * al);
        if (d < bd) { bd = d; best = c; }
      }
      if (best) enterCar(best);
    }
  }
}

/* --------------------------- TRAFFIC AI --------------------------- */
function setEntry(a) { const d = DIRS[a.di]; a.tx = a.ix * CELL - d[0] * 8 - d[1] * 3.5; a.tz = a.iz * CELL - d[1] * 8 + d[0] * 3.5; }
function setExit(a) { const d = DIRS[a.di]; a.tx = a.ix * CELL + d[0] * 8 - d[1] * 3.5; a.tz = a.iz * CELL + d[1] * 8 + d[0] * 3.5; }
function setTraffic(c, di, ix, iz) {
  c.ai = { mode: 'traffic', di, ix, iz, phase: 'entry', wait: 0, stuck: 0, rev: 0, spd: 0.85 + R() * 0.3 };
  setEntry(c.ai);
}
function chooseDir(a) {
  const opts = [a.di, (a.di + 1) % 4, (a.di + 3) % 4].filter(k => isSeg(a.ix, a.iz, k));
  if (!opts.length) return (a.di + 2) % 4;
  if (opts.includes(a.di) && R() < 0.5) return a.di;
  return pick(opts);
}
function initTrafficFromPose(c) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  let best = 0, bd = -2;
  DIRS.forEach((d, k) => { const v = d[0] * fx + d[1] * fz; if (v > bd) { bd = v; best = k; } });
  const calc = di => {
    const d = DIRS[di]; let ix, iz;
    if (d[0] !== 0) { iz = Math.round(c.z / CELL); ix = d[0] > 0 ? Math.floor((c.x + 9) / CELL) + 1 : Math.ceil((c.x - 9) / CELL) - 1; }
    else { ix = Math.round(c.x / CELL); iz = d[1] > 0 ? Math.floor((c.z + 9) / CELL) + 1 : Math.ceil((c.z - 9) / CELL) - 1; }
    return [ix, iz];
  };
  let [ix, iz] = calc(best);
  if (ix < 0 || iz < 0 || ix > N || iz > N) { best = (best + 2) % 4;[ix, iz] = calc(best); }
  setTraffic(c, best, clamp(ix, 0, N), clamp(iz, 0, N));
}
function aiSteer(c, tx, tz, desired) {
  const dx = tx - c.x, dz = tz - c.z;
  const diff = wrapA(Math.atan2(dx, dz) - c.h);
  const s = clamp(-diff * 2.4, -1, 1);
  let t = c.vf < desired ? 1 : (c.vf > desired + 3 ? -0.6 : 0);
  if (Math.abs(diff) > 0.9 && c.vf > 10) t = -0.5;
  return { t, s, hb: false };
}
function blockedAhead(c, range) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  const chk = (x, z, lat, rng) => { const dx = x - c.x, dz = z - c.z; const f = dx * fx + dz * fz; if (f <= 1 || f > rng) return false; return Math.abs(dx * -fz + dz * fx) < lat; };
  for (const o of cars) if (o !== c && !o.exploded && chk(o.x, o.z, 2.2, range)) return true;
  for (const p of peds) if (chk(p.x, p.z, 1.6, range * 0.75)) return true;
  if (!player.car && player.alive && chk(player.x, player.z, 1.6, range * 0.75)) return true;
  return false;
}
function unstuck(c, inp, dt) {
  const a = c.ai;
  if (a.rev > 0) { a.rev -= dt; inp.t = -1; inp.s = -inp.s; return; }
  if (inp.t > 0 && Math.abs(c.vf) < 1.2) { a.stuck += dt; if (a.stuck > 1.3) { a.rev = 1.0; a.stuck = 0; } }
  else a.stuck = Math.max(0, a.stuck - dt * 0.5);
}
function trafficAI(c, dt) {
  const a = c.ai;
  const dx = a.tx - c.x, dz = a.tz - c.z, d2 = dx * dx + dz * dz;
  if (d2 < 20) {
    if (a.phase === 'entry') { a.di = chooseDir(a); a.phase = 'exit'; setExit(a); }
    else { a.ix += DIRS[a.di][0]; a.iz += DIRS[a.di][1]; a.phase = 'entry'; setEntry(a); }
  }
  const dist = Math.sqrt(d2);
  const desired = (a.phase === 'exit' ? 7.5 : (dist < 14 ? 9 : 14)) * a.spd;
  const inp = aiSteer(c, a.tx, a.tz, desired);
  if (blockedAhead(c, 9)) {
    a.wait += dt;
    if (a.wait < 2.5) inp.t = c.vf > 0.5 ? -1 : 0;
    else if (a.wait > 4.5) a.wait = 0;
  } else a.wait = Math.max(0, a.wait - dt);
  unstuck(c, inp, dt);
  c.inp = inp;
}
function policeAI(c, dt) {
  const a = c.ai, p = ppos();
  const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
  let tx, tz, desired = c.T.max * 0.9;
  if (d < 34) {
    a.nx = undefined;
    tx = p.x + p.vx * 0.35; tz = p.z + p.vz * 0.35;
    if (!player.car && d < 12) desired = Math.max(0, (d - 4) * 1.6);
  } else {
    if (a.nx === undefined) { a.nx = clamp(Math.round(c.x / CELL), 0, N); a.nz = clamp(Math.round(c.z / CELL), 0, N); }
    else if (Math.hypot(a.nx * CELL - c.x, a.nz * CELL - c.z) < 8) {
      let best = null, bd = 1e9;
      for (let k = 0; k < 4; k++) {
        if (!isSeg(a.nx, a.nz, k)) continue;
        const nx = a.nx + DIRS[k][0], nz = a.nz + DIRS[k][1];
        const v = Math.hypot(nx * CELL - p.x, nz * CELL - p.z); if (v < bd) { bd = v; best = [nx, nz]; }
      }
      if (best) { a.nx = best[0]; a.nz = best[1]; }
    }
    tx = a.nx * CELL; tz = a.nz * CELL; desired = Math.min(desired, 26);
  }
  const inp = aiSteer(c, tx, tz, desired);
  if (!player.car && d < 6) inp.t = c.vf > 0.5 ? -1 : 0;
  unstuck(c, inp, dt);
  c.inp = inp;
}

function randomRoadSpawn(minD, maxD) {
  const p = ppos(), ri = Math.ceil(maxD / CELL) + 1;
  for (let t = 0; t < 60; t++) {
    const ix = Math.round(p.x / CELL) + Math.floor(R() * (2 * ri + 1)) - ri, iz = Math.round(p.z / CELL) + Math.floor(R() * (2 * ri + 1)) - ri;
    const di = Math.floor(R() * 4), d = DIRS[di];
    if (ix < 0 || iz < 0 || ix > N || iz > N || !isSeg(ix, iz, di)) continue;
    const nx = ix + d[0], nz = iz + d[1];
    const tt = 0.3 + R() * 0.4;
    const x = (ix + d[0] * tt) * CELL - d[1] * 3.5, z = (iz + d[1] * tt) * CELL + d[0] * 3.5;
    const dd = Math.hypot(x - p.x, z - p.z);
    if (dd < minD || dd > maxD) continue;
    if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 9)) continue;
    return { x, z, h: Math.atan2(d[0], d[1]), di, ix: nx, iz: nz };
  }
  return null;
}
function spawnTraffic(minD, maxD, type) {
  const sp = randomRoadSpawn(minD, maxD); if (!sp) return null;
  type = type || (R() < 0.12 ? 'taxi' : R() < 0.18 ? 'van' : R() < 0.12 ? 'sports' : 'compact');
  const c = new Car(type, sp.x, sp.z, sp.h);
  c.setDriver(true); setTraffic(c, sp.di, sp.ix, sp.iz);
  c.vx = Math.sin(sp.h) * 8; c.vz = Math.cos(sp.h) * 8;
  return c;
}

function managePopulation(dt) {
  const p = ppos();
  for (const c of [...cars]) {
    if (c === player.car || (mission && mission.car === c)) continue;
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    if (c.ai && c.ai.mode === 'chase' && wanted === 0 && d > 90) removeCar(c);
    else if (c.ai && c.ai.mode === 'traffic' && d > 160) removeCar(c);
    else if (!c.ai && !c.burning && d > 400) removeCar(c);
  }
  const traffic = cars.filter(c => c.ai && c.ai.mode === 'traffic');
  if (traffic.filter(c => !c.isPolice).length < TRAFFIC_N) spawnTraffic(60, 150);
  if (traffic.filter(c => c.isPolice).length < 2) spawnTraffic(80, 150, 'police');
  for (const q of [...peds]) if (Math.hypot(q.x - p.x, q.z - p.z) > 140) { scene.remove(q.fig.group); peds.splice(peds.indexOf(q), 1); }
  pedRespawnT -= dt;
  if (peds.length < PED_N && pedRespawnT <= 0) { spawnPed(45, 130); pedRespawnT = 0.25; }
}

function manageWanted(dt) {
  wanted = Math.min(5, Math.floor(heat + 1e-6));
  const p = ppos();
  const chasers = cars.filter(c => c.isPolice && c.ai && c.ai.mode === 'chase');
  const want = [0, 1, 3, 4, 6, 8][wanted];
  if (wanted > 0) {
    for (const c of cars) {
      if (chasers.length >= want) break;
      if (c.isPolice && c.ai && c.ai.mode === 'traffic' && Math.hypot(c.x - p.x, c.z - p.z) < 130) { c.ai = { mode: 'chase', stuck: 0, rev: 0 }; chasers.push(c); }
    }
    policeSpawnT -= dt;
    if (chasers.length < want && policeSpawnT <= 0) {
      const sp = randomRoadSpawn(70, 115);
      if (sp) { const c = new Car('police', sp.x, sp.z, sp.h); c.setDriver(true); c.ai = { mode: 'chase', stuck: 0, rev: 0 }; }
      policeSpawnT = 1.6;
    }
    const seen = chasers.some(c => Math.hypot(c.x - p.x, c.z - p.z) < 50);
    if (seen) lostT = 0; else { lostT += dt; if (lostT > 8) { heat = Math.max(0, wanted - 1); lostT = 0; showMsg(heat < 1 ? 'Tu as semé la police !' : 'La police perd ta trace…', 2); } }
    // arrestation
    let near = false;
    for (const c of chasers) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < 5.5 && c.speed < 4 && (!player.car || player.car.speed < 2)) near = true;
    }
    bustT = near ? bustT + dt : Math.max(0, bustT - dt * 2);
    if (bustT > (player.car ? 2.2 : 1.0)) killPlayer('busted');
  } else {
    for (const c of chasers) initTrafficFromPose(c);
    lostT = 0; bustT = 0;
  }
}

/* ---------------------------- MISSIONS ---------------------------- */
let mission = null;
const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 60, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd21f', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
beam.visible = false; scene.add(beam);
const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.25, 8, 32), new THREE.MeshBasicMaterial({ color: '#ffd21f' }));
ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
const arrow = new THREE.Group();
{
  const am = new THREE.MeshStandardMaterial({ color: '#ffd21f', emissive: '#b88a00', emissiveIntensity: 0.6 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.6, 4).rotateX(Math.PI / 2), am); cone.position.z = 1.4;
  const shaft = new THREE.Mesh(rbox(0.6, 0.3, 1.6), am);
  arrow.add(cone, shaft); arrow.visible = false; scene.add(arrow);
}
function randomSidewalkPoint(minD, maxD) {
  const p = ppos(), ri = Math.ceil(maxD / CELL);
  for (let t = 0; t < 80; t++) {
    const bi = Math.floor(p.x / CELL) + Math.floor(R() * (2 * ri + 1)) - ri, bj = Math.floor(p.z / CELL) + Math.floor(R() * (2 * ri + 1)) - ri;
    if (bi < 0 || bj < 0 || bi >= N || bj >= N) continue;
    const b = blockAt(bi, bj);
    const side = Math.floor(R() * 4), tt = 4 + R() * 28;
    const x = side === 0 ? b.x0 + tt : side === 1 ? b.x0 + 34.5 : side === 2 ? b.x0 + tt : b.x0 + 1.5;
    const z = side === 0 ? b.z0 + 1.5 : side === 1 ? b.z0 + tt : side === 2 ? b.z0 + 34.5 : b.z0 + tt;
    const d = Math.hypot(x - p.x, z - p.z);
    if (d >= minD && d <= maxD) return { x, z };
  }
  const h = nearestSpecial('hospital', p.x, p.z); return { x: h.x, z: h.z };
}
const phoneRingGeo = new THREE.TorusGeometry(2.2, 0.2, 8, 32), phoneRingMat = new THREE.MeshBasicMaterial({ color: '#3dff6e' });
const phoneBeamGeo = new THREE.CylinderGeometry(1.2, 1.2, 40, 20, 1, true), phoneBeamMat = new THREE.MeshBasicMaterial({ color: '#3dff6e', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
function makePhoneMesh(ph) {
  const { x, z } = ph;
  const g = new THREE.Group();
  const base = mesh(rbox(1.6, 0.3, 1.6), '#237841'); base.position.y = 0.15; g.add(base);
  for (const [sx, sz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) { const p = mesh(rbox(0.2, 2.8, 0.2), '#237841'); p.position.set(sx, 1.6, sz); g.add(p); }
  const roof = mesh(rbox(1.8, 0.35, 1.8), '#237841'); roof.position.y = 3.1; g.add(roof);
  const hand = mesh(rbox(0.5, 0.8, 0.25), '#1b1b1b'); hand.position.set(0, 1.7, -0.55); g.add(hand);
  const gl = new THREE.Mesh(rbox(1.4, 2.4, 0.06), glassMat); gl.position.set(0, 1.6, 0.72); g.add(gl);
  const mk = new THREE.Mesh(phoneRingGeo, phoneRingMat);
  mk.rotation.x = -Math.PI / 2; mk.position.y = 0.3; g.add(mk);
  const bm = new THREE.Mesh(phoneBeamGeo, phoneBeamMat);
  bm.position.y = 20; g.add(bm);
  g.position.set(x, CURB, z); scene.add(g);
  Object.assign(ph, { g, mk, bm });
}
const goldMat = new THREE.MeshStandardMaterial({ color: '#ffcf40', metalness: 0.85, roughness: 0.22, emissive: '#5a3c00', emissiveIntensity: 0.5 });
function makeGoldMesh(gb) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(rbox(2, 1.2, 1, 0.08), goldMat));
  for (const s of [-0.5, 0.5]) { const st = new THREE.Mesh(cyl(0.3, 0.3, 0.25, 14), goldMat); st.position.set(s, 0.72, 0); g.add(st); }
  g.position.set(gb.x, gb.y + 1.4, gb.z); scene.add(g);
  gb.g = g;
}

const MISSION_TYPES = ['courier', 'steal', 'wreck', 'heat'];
function startMission(ph) {
  let type = pick(MISSION_TYPES);
  const p = ppos();
  const steal = type === 'steal' ? randomRoadSpawn(90, 200) : null;
  if (type === 'steal' && !steal) type = 'courier';
  if (type === 'courier') {
    const t = randomSidewalkPoint(140, 300); const d = Math.hypot(t.x - p.x, t.z - p.z);
    mission = { type, tx: t.x, tz: t.z, time: Math.round(d / 9 + 20), reward: Math.round((400 + d * 5) / 50) * 50, title: 'LIVRAISON EXPRESS', text: 'Apporte le colis au point jaune !' };
  } else if (type === 'steal') {
    const c = new Car('sports', steal.x, steal.z, steal.h, '#f5cd2f');
    mission = { type, car: c, phase: 0, time: 210, reward: 2500, title: 'BOLIDE JAUNE', text: 'Vole le bolide jaune et livre-le au garage !', garage: nearestSpecial('garage', c.x, c.z) };
  } else if (type === 'wreck') {
    mission = { type, base: stats.wrecked, need: 3, time: 100, reward: 1800, title: 'CASSE-BRIQUES', text: 'Fais exploser 3 voitures !' };
  } else {
    heat = Math.max(heat, 3.01);
    mission = { type, time: 150, reward: 2200, t0: 0, title: 'CHAUD DEVANT', text: 'Toute la police te cherche : sème-la !' };
  }
  mission.phone = ph; ph.cool = 1e9;
  sfx.tone(660, 0.12, 'square', 0.1); sfx.tone(880, 0.12, 'square', 0.1, 0.15);
  showMsg(mission.text, 4);
}
function passMission() {
  player.money += mission.reward;
  bigText('MISSION RÉUSSIE !', `+$${mission.reward}`, 3, '#ffd21f');
  sfx.fanfare(); endMission();
}
function failMission(silent) {
  if (!silent) { bigText('MISSION ÉCHOUÉE', '', 2.5, '#ff4a3a'); sfx.fail(); }
  endMission();
}
function endMission() {
  if (mission.phone) mission.phone.cool = 12;
  mission = null; beam.visible = ring.visible = arrow.visible = false;
}
function updateMissions(dt) {
  const p = ppos();
  for (const ph of phones) {
    ph.cool -= dt; const on = ph.cool <= 0 && !mission;
    ph.mk.visible = ph.bm.visible = on; ph.mk.rotation.z += dt;
    if (on && player.alive && Math.hypot(p.x - ph.x, p.z - ph.z) < 3) startMission(ph);
  }
  for (const b of goldBricks) {
    if (b.taken || !b.g) continue;
    b.g.rotation.y += dt * 2; b.g.position.y = b.y + 1.4 + Math.sin(gameTime * 3 + b.x) * 0.3;
    if (player.alive && Math.hypot(p.x - b.x, p.z - b.z) < 2.6) {
      b.taken = true; scene.remove(b.g); b.g = null; stats.bricks++; player.money += 250; sfx.coin();
      showMsg(`Brique d'or ! ${stats.bricks}/${TOTAL_GOLD}  +$250`, 2.5);
      if (stats.bricks === TOTAL_GOLD) { player.money += 10000; bigText('TOUTES LES BRIQUES !', '+$10000', 4, '#ffd21f'); }
    }
  }
  let tgt = null;
  if (mission) {
    mission.time -= dt;
    const m = mission;
    if (m.type === 'courier') { tgt = { x: m.tx, z: m.tz }; if (Math.hypot(p.x - m.tx, p.z - m.tz) < 4) return passMission(); }
    else if (m.type === 'steal') {
      if (m.car.exploded || m.car.burning) { failMission(); return; }
      if (m.phase === 0 || player.car !== m.car) { tgt = { x: m.car.x, z: m.car.z }; if (player.car !== m.car && m.phase === 1) m.phase = 0; }
      else { tgt = m.garage; if (Math.hypot(m.car.x - m.garage.x, m.car.z - m.garage.z) < 6) { leaveCar(true); const c = m.car; m.car = null; setTimeout(() => removeCar(c), 1500); return passMission(); } }
    } else if (m.type === 'wreck') { if (stats.wrecked - m.base >= m.need) return passMission(); }
    else if (m.type === 'heat') { m.t0 += dt; if (m.t0 > 2 && wanted === 0) return passMission(); }
    if (mission.time <= 0) { failMission(); return; }
  }
  if (!tgt && waypoint) tgt = waypoint;
  beam.visible = ring.visible = arrow.visible = !!tgt && player.alive;
  if (tgt) {
    const ty = groundY(tgt.x, tgt.z);
    beam.position.set(tgt.x, ty + 30, tgt.z); ring.position.set(tgt.x, ty + 0.3, tgt.z); ring.rotation.z += dt * 2;
    const ay = player.car ? player.car.y + 4.2 : groundY(p.x, p.z) + 4.2;
    arrow.position.set(p.x, ay + Math.sin(gameTime * 4) * 0.2, p.z);
    arrow.rotation.y = Math.atan2(tgt.x - p.x, tgt.z - p.z);
    arrow.visible = Math.hypot(tgt.x - p.x, tgt.z - p.z) > 6;
  }
  mission && (mission._tgt = tgt);
}

/* ------------------------------ HUD ------------------------------- */
const $ = id => document.getElementById(id);
const $money = $('money'), $stars = $('stars'), $hp = $('hp'), $bricks = $('bricks'), $mission = $('mission'), $msg = $('msg'), $big = $('big'), $speed = $('speed');
let msgT = 0, bigT = 0;
function showMsg(t, d = 2.5) { $msg.textContent = t; $msg.style.opacity = 1; msgT = d; }
function bigText(t, sub, d, color = '#fff') { $big.innerHTML = t ? `<span style="color:${color}">${t}</span>${sub ? `<small>${sub}</small>` : ''}` : ''; bigT = d; }
const starEls = [...$stars.children];
let lastHud = '';
function updateHUD(dt) {
  displayMoney = lerp(displayMoney, player.money, Math.min(1, dt * 6));
  if (Math.abs(displayMoney - player.money) < 1) displayMoney = player.money;
  const s = [Math.round(displayMoney), wanted, Math.round(player.hp), stats.bricks, mission ? Math.ceil(mission.time) : -1, player.car ? Math.round(player.car.speed * 3.6) : -1, mission?.type === 'wreck' ? stats.wrecked : 0].join('|');
  if (s !== lastHud) {
    lastHud = s;
    $money.textContent = '$' + String(Math.round(displayMoney)).padStart(8, '0');
    starEls.forEach((e, i) => e.classList.toggle('on', i < wanted));
    $hp.style.width = player.hp + '%';
    $bricks.textContent = `Briques d'or ${stats.bricks}/${TOTAL_GOLD}`;
    if (mission) {
      const t = Math.max(0, Math.ceil(mission.time));
      let extra = mission.type === 'wreck' ? ` (${stats.wrecked - mission.base}/${mission.need})` : '';
      $mission.innerHTML = `<div class="t">${mission.title}</div>${mission.text}${extra}<br>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    } else $mission.innerHTML = '';
    $speed.textContent = player.car ? `${Math.round(player.car.speed * 3.6)} km/h` : '';
  }
  $stars.classList.toggle('flash', wanted > 0 && lostT < 1);
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $msg.style.opacity = 0; }
  if (bigT > 0) { bigT -= dt; if (bigT <= 0) $big.innerHTML = ''; }
}

/* ----------------------------- MINIMAP ---------------------------- */
const MM = $('minimap'), mctx = MM.getContext('2d');
const CAM_YAW = 0; // vue de dessus : le haut de l'écran = -z
const MMS = 1.0; // px / mètre
function drawMinimap() {
  const p = ppos(), W = 200;
  mctx.save();
  mctx.fillStyle = SEA_MAP; mctx.fillRect(0, 0, W, W);
  mctx.translate(W / 2, W / 2); mctx.rotate(camMode === 1 && player.car ? -player.car.h + Math.PI : CAM_YAW);
  const span = W / MMS * 0.75;
  for (const ch of chunks.values()) {
    if (ch.x0 > p.x + span || ch.x0 + CW < p.x - span || ch.z0 > p.z + span || ch.z0 + CW < p.z - span) continue;
    mctx.drawImage(ch.canvas, Math.floor((ch.x0 - p.x) * MMS), Math.floor((ch.z0 - p.z) * MMS), Math.ceil(CW * MMS) + 1, Math.ceil(CW * MMS) + 1);
  }
  const R0 = W / 2 - 10;
  const dot = (x, z, r, c, edge) => {
    let u = (x - p.x) * MMS, v = (z - p.z) * MMS;
    if (edge) { const d = Math.hypot(u, v); if (d > R0) { u = u / d * R0; v = v / d * R0; } }
    else if (Math.abs(u) > W || Math.abs(v) > W) return;
    mctx.fillStyle = c; mctx.beginPath(); mctx.arc(u, v, r, 0, 7); mctx.fill(); mctx.strokeStyle = '#000'; mctx.lineWidth = 1.5; mctx.stroke();
  };
  if (route) {
    mctx.lineJoin = mctx.lineCap = 'round';
    for (const [w, c] of [[7, '#3a1060'], [4, '#c45cff']]) {
      mctx.strokeStyle = c; mctx.lineWidth = w; mctx.beginPath();
      route.forEach(([x, z], k) => { const u = (x - p.x) * MMS, v = (z - p.z) * MMS; k ? mctx.lineTo(u, v) : mctx.moveTo(u, v); }); mctx.stroke();
    }
  }
  if (waypoint) dot(waypoint.x, waypoint.z, 6, '#c45cff', true);
  for (const b of goldBricks) if (!b.taken) dot(b.x, b.z, 3, '#ffcf40');
  if (!mission) for (const ph of phones) if (ph.cool <= 0) dot(ph.x, ph.z, 5, '#3dff6e', true);
  for (const k of ['hospital', 'police']) { const s = nearestSpecial(k, p.x, p.z); dot(s.x, s.z, 5, k === 'hospital' ? '#ff5a5a' : '#3a7bff', true); }
  for (const c of cars) if (c.isPolice && c.ai && c.ai.mode === 'chase') dot(c.x, c.z, 4, Math.floor(gameTime * 6) % 2 ? '#ff2a1f' : '#2a6bff');
  if (mission && mission._tgt) dot(mission._tgt.x, mission._tgt.z, 6, '#ffd21f', true);
  const h = player.car ? player.car.h : player.h;
  mctx.rotate(-h + Math.PI);
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000'; mctx.lineWidth = 2;
  mctx.beginPath(); mctx.moveTo(0, -8); mctx.lineTo(6, 6); mctx.lineTo(0, 3); mctx.lineTo(-6, 6); mctx.closePath(); mctx.fill(); mctx.stroke();
  mctx.restore();
}
/* ===================== GRANDE CARTE (Tab) ======================== */
const WM = $('wm'), wctx = WM.getContext('2d');
let worldMapOpen = false, mapZ = 0, mapCx = 0, mapCz = 0, mapDirty = true;
let waypoint = null, route = null, routeT = 0;
const MAP_DPR = () => Math.min(devicePixelRatio || 1, 2);
const minZoom = () => Math.min(WM.width, WM.height) / (CITY + 600);
const MAX_ZOOM = () => 4 * MAP_DPR();
function resizeMap() { const d = MAP_DPR(); WM.width = Math.round(innerWidth * d); WM.height = Math.round(innerHeight * d); mapDirty = true; }
addEventListener('resize', () => { if (worldMapOpen) resizeMap(); });
function openMap(v) {
  worldMapOpen = v; $('worldmap').classList.toggle('hidden', !v);
  if (!v) return;
  resizeMap();
  const p = ppos(); mapCx = p.x; mapCz = p.z;
  if (!mapZ) mapZ = 0.7 * MAP_DPR();
  mapZ = clamp(mapZ, minZoom(), MAX_ZOOM());
  drawWorldMap();
}
function clampMapCenter() { mapCx = clamp(mapCx, -200, CITY + 200); mapCz = clamp(mapCz, -200, CITY + 200); }
function zoomMapAt(sx, sy, k) {
  const W = WM.width, H = WM.height;
  const wx = mapCx + (sx - W / 2) / mapZ, wz = mapCz + (sy - H / 2) / mapZ;
  mapZ = clamp(mapZ * k, minZoom(), MAX_ZOOM());
  mapCx = wx - (sx - W / 2) / mapZ; mapCz = wz - (sy - H / 2) / mapZ;
  clampMapCenter(); mapDirty = true;
}
/* souris : molette = zoom, glisser = déplacer, clic = point de passage, clic droit = l'enlever */
{
  let drag = null;
  WM.addEventListener('wheel', e => { e.preventDefault(); const d = MAP_DPR(); zoomMapAt(e.offsetX * d, e.offsetY * d, Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
  WM.addEventListener('mousedown', e => { drag = { x: e.clientX, y: e.clientY, cx: mapCx, cz: mapCz, moved: 0, btn: e.button }; });
  addEventListener('mousemove', e => {
    if (!drag || !worldMapOpen) return;
    const d = MAP_DPR(), dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    mapCx = drag.cx - dx * d / mapZ; mapCz = drag.cz - dy * d / mapZ; clampMapCenter(); mapDirty = true;
    WM.style.cursor = 'grabbing';
  });
  addEventListener('mouseup', e => {
    if (!drag) return;
    const dd = drag; drag = null; WM.style.cursor = 'crosshair';
    if (!worldMapOpen || dd.moved > 5) return;
    if (dd.btn === 2) { clearWaypoint(); return; }
    const d = MAP_DPR();
    const wx = mapCx + (e.offsetX * d - WM.width / 2) / mapZ, wz = mapCz + (e.offsetY * d - WM.height / 2) / mapZ;
    if (waypoint && Math.hypot(wx - waypoint.x, wz - waypoint.z) * mapZ < 14 * d) { clearWaypoint(); return; }
    if (wx < -HR || wz < -HR || wx > CITY + HR || wz > CITY + HR) return;
    setWaypoint(wx, wz);
  });
  WM.addEventListener('contextmenu', e => e.preventDefault());
}
function setWaypoint(x, z) { waypoint = { x, z }; routeT = 0; updateRoute(0); mapDirty = true; sfx.tone(990, 0.08, 'square', 0.08); }
function clearWaypoint() { waypoint = null; route = null; mapDirty = true; }

/* --------- GPS : A* sur la grille des carrefours (évite les canaux) --------- */
const NN = N + 1;
const nodeHasRoad = (i, j) => [0, 1, 2, 3].some(k => isSeg(i, j, k));
function nearestNode(x, z) {
  const i0 = clamp(Math.round(x / CELL), 0, N), j0 = clamp(Math.round(z / CELL), 0, N);
  let best = null, bd = 1e12;
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
    if (i < 0 || j < 0 || i > N || j > N || !nodeHasRoad(i, j)) continue;
    const d = (i * CELL - x) ** 2 + (j * CELL - z) ** 2; if (d < bd) { bd = d; best = [i, j]; }
  }
  return best;
}
const _g = new Float32Array(NN * NN), _from = new Int32Array(NN * NN), _seen = new Uint32Array(NN * NN);
let _stamp = 0;
function findRoute(ax, az, bx, bz) {
  const A = nearestNode(ax, az), B = nearestNode(bx, bz);
  if (!A || !B) return null;
  _stamp++;
  const start = A[0] * NN + A[1], goal = B[0] * NN + B[1];
  const heap = [], push = (f, n) => { heap.push([f, n]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const h = n => (Math.abs(((n / NN) | 0) - B[0]) + Math.abs(n % NN - B[1]));
  _seen[start] = _stamp; _g[start] = 0; _from[start] = -1; push(h(start), start);
  let it = 0;
  while (heap.length && it++ < 60000) {
    const [f, n] = pop(), i = (n / NN) | 0, j = n % NN;
    if (n === goal) break;
    if (f - h(n) > _g[n] + 1e-6) continue;
    for (let k = 0; k < 4; k++) {
      if (!isSeg(i, j, k)) continue;
      const m = (i + DIRS[k][0]) * NN + (j + DIRS[k][1]), ng = _g[n] + 1;
      if (_seen[m] === _stamp && _g[m] <= ng) continue;
      _seen[m] = _stamp; _g[m] = ng; _from[m] = n; push(ng + h(m), m);
    }
  }
  if (_seen[goal] !== _stamp) return null;
  const pts = [[bx, bz]];
  for (let n = goal; n !== -1; n = _from[n]) pts.push([((n / NN) | 0) * CELL, (n % NN) * CELL]);
  pts.push([ax, az]);
  return pts.reverse();
}
function updateRoute(dt) {
  if (!waypoint) return;
  const p = ppos();
  if (Math.hypot(p.x - waypoint.x, p.z - waypoint.z) < 18) { clearWaypoint(); showMsg('Tu es arrivé à destination !', 2.5); sfx.coin(); return; }
  routeT -= dt;
  if (routeT <= 0) { route = findRoute(p.x, p.z, waypoint.x, waypoint.z); routeT = 0.8; }
  else if (route) route[0] = [p.x, p.z];
}
function routeLength() { if (!route) return 0; let L = 0; for (let k = 1; k < route.length; k++) L += Math.hypot(route[k][0] - route[k - 1][0], route[k][1] - route[k - 1][1]); return L; }

/* ------------------------- dessin de la carte ------------------------- */
const MAP_TYPE_COL = {
  park: '#6fcf5c', playground: '#6fcf5c', plaza: '#ece5d7', beach: '#f2e0a6', parking: '#6b6f75', containers: '#7a7e84',
  hospital: '#ffffff', police: '#2f62b5', garage: '#6c6e68', court: '#c8553d',
};
function drawMiniBlock(g, b, sx, sy, s) {
  const r = mulberry(hash2(b.i, b.j, 5)), t = b.type;
  const R2 = (x, z, w, d, c, stroke) => { g.fillStyle = c; g.fillRect(sx + x * s, sy + z * s, w * s, d * s); if (stroke) { g.strokeStyle = stroke; g.lineWidth = Math.max(1, s * 0.5); g.strokeRect(sx + x * s, sy + z * s, w * s, d * s); } };
  R2(0, 0, 36, 36, '#d3d6da');
  const roof = (x, z, w, d, rim) => R2(x, z, w, d, '#7b7f86', rim);
  switch (t) {
    case 'park': R2(3, 3, 30, 30, '#6fcf5c'); R2(3, 16.9, 30, 2.2, '#e9dfc2'); R2(16.9, 3, 2.2, 30, '#e9dfc2'); R2(r() < 0.5 ? 6 : 21, r() < 0.5 ? 6 : 21, 9, 8, '#7ccbef'); break;
    case 'playground': R2(3, 3, 30, 30, '#6fcf5c'); R2(7.5, 7.5, 9, 9, '#f2e0a6'); break;
    case 'plaza': R2(3, 3, 30, 30, '#ece5d7'); g.fillStyle = '#7ccbef'; g.beginPath(); g.arc(sx + 18 * s, sy + 18 * s, 3.6 * s, 0, 7); g.fill(); break;
    case 'beach': R2(0, 0, 36, 36, '#f2e0a6'); break;
    case 'parking': R2(3, 3, 30, 30, '#6b6f75'); roof(27, 14, 6, 8, '#f5cd2f'); break;
    case 'containers': { R2(3, 3, 30, 30, '#7a7e84'); const CC = ['#d0453a', '#2f7fc1', '#e0a33a', '#3f9e5a', '#e8e8e8']; for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 2; k++) R2(5.5 + k * 15, 5 + rr * 7, 12, 2.5, pick(CC, r)); break; }
    case 'warehouse': R2(3, 3, 30, 30, '#6b6f75'); roof(4, 4, 28, 18, pick(INDUS, r)); break;
    case 'factory': R2(3, 3, 30, 30, '#6b6f75'); roof(4, 4, 18, 16, pick(INDUS, r)); for (let k = 0; k < 3; k++) { g.fillStyle = '#eceff1'; g.beginPath(); g.arc(sx + (9 + k * 9) * s, sy + 27.5 * s, 3 * s, 0, 7); g.fill(); } break;
    case 'houses': R2(3, 3, 30, 30, '#6fcf5c'); for (let c = 0; c < 2; c++) for (let a = 0; a < 3; a++) roof(3 + a * 10 + 1.5, 3 + c * 15 + (c ? 5 : 3), 7, 7, pick(PASTEL, r)); break;
    case 'villa': R2(3, 3, 30, 30, '#6fcf5c'); R2(8, 7, 18, 11, pick(['#d8473a', '#c9573f', '#8d5a3c', '#9aa0a8'], r)); R2(16.5, 22, 11, 6, '#62c6ee'); break;
    case 'court': R2(4, 3.5, 28, 18, '#c8553d'); roof(3.3, 22.6, 29.4, 10.2, pick(BRICK, r)); break;
    case 'glass': roof(5, 5, 26, 26, pick(TOWER_GLASS, r)); R2(10, 10, 16, 16, '#d5dbe0'); break;
    case 'brickTower': roof(5, 5, 26, 26, pick(BRICK, r)); break;
    case 'hospital': roof(5, 4, 26, 16, '#d0453a'); R2(14, 8.5, 2.6, 9, '#d0453a'); R2(10.5, 11.7, 9, 2.6, '#d0453a'); R2(3, 18, 30, 12, '#6b6f75'); break;
    case 'police': roof(5, 4, 26, 15, '#2f62b5'); R2(3, 17, 30, 13, '#6b6f75'); break;
    case 'garage': roof(5, 4, 26, 14, '#f5cd2f'); R2(3, 16, 30, 14, '#6b6f75'); break;
    case 'quad': for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) roof(3.25 + a * 16.5, 3.25 + c * 16.5, 13, 13, pick(r() < 0.6 ? BRICK : PASTEL, r)); break;
    default: { // tenement, shops
      for (let c = 0; c < 2; c++) { let x = 3; for (const w of lots(30, 2 + Math.floor(r() * 2), r)) { roof(x + 0.2, c ? 19.8 : 3.2, w - 0.4, 13, pick(BRICK, r)); x += w; } }
    }
  }
}
function mapIcon(g, x, y, r, bg, letter) {
  g.fillStyle = bg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.lineWidth = Math.max(1.5, r * 0.18); g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.font = `bold ${Math.round(r * 1.15)}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, x, y + r * 0.05);
}
function drawWorldMap() {
  const g = wctx, W = WM.width, H = WM.height, z = mapZ, d = MAP_DPR(), p = ppos();
  const S = (x, y) => [(x - mapCx) * z + W / 2, (y - mapCz) * z + H / 2];
  const vx0 = mapCx - W / 2 / z, vx1 = mapCx + W / 2 / z, vz0 = mapCz - H / 2 / z, vz1 = mapCz + H / 2 / z;
  g.fillStyle = '#6fb7dd'; g.fillRect(0, 0, W, H);
  // vagues légères
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
  const blockPx = CELL * z;
  if (blockPx < 26) {
    const [sx, sy] = S(0, 0); g.imageSmoothingEnabled = blockPx < 6;
    const k = CELL / WMS * z;
    g.drawImage(worldImg, sx - k * 0, sy, worldImg.width * k, worldImg.height * k);
    g.imageSmoothingEnabled = true;
  } else {
    const [lx, ly] = S(-HR, -HR); g.fillStyle = '#4a4d53'; g.fillRect(lx, ly, (CITY + 2 * HR) * z, (CITY + 2 * HR) * z);
    const i0 = Math.max(0, Math.floor(vx0 / CELL) - 1), i1 = Math.min(N, Math.ceil(vx1 / CELL) + 1);
    const j0 = Math.max(0, Math.floor(vz0 / CELL) - 1), j1 = Math.min(N, Math.ceil(vz1 / CELL) + 1);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      g.fillStyle = '#6fb7dd';
      if (j < N && isCanalX(i)) { const [a, b] = S(i * CELL - HR, j * CELL + HR); g.fillRect(a, b, 2 * HR * z, (CELL - 2 * HR) * z); }
      if (i < N && isCanalZ(j)) { const [a, b] = S(i * CELL + HR, j * CELL - HR); g.fillRect(a, b, (CELL - 2 * HR) * z, 2 * HR * z); }
      if (i < N && j < N) {
        const b = blockAt(i, j), [a, c] = S(b.x0, b.z0);
        const ch = blockPx > 70 && chunks.get(ckey(Math.floor(i / CS), Math.floor(j / CS)));
        if (ch) { const [u, v] = S(ch.x0, ch.z0); g.save(); g.beginPath(); g.rect(a, c, 36 * z, 36 * z); g.clip(); g.drawImage(ch.canvas, u, v, CW * z, CW * z); g.restore(); }
        else drawMiniBlock(g, b, a, c, z);
      }
    }
    if (blockPx > 60) { // pointillés des routes
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = Math.max(1, z * 0.3); g.setLineDash([3 * z, 3 * z]); g.beginPath();
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        if (j < N && !isCanalX(i)) { const [a, b] = S(i * CELL, j * CELL + HR); g.moveTo(a, b); g.lineTo(a, b + (CELL - 2 * HR) * z); }
        if (i < N && !isCanalZ(j)) { const [a, b] = S(i * CELL + HR, j * CELL); g.moveTo(a, b); g.lineTo(a + (CELL - 2 * HR) * z, b); }
      }
      g.stroke(); g.setLineDash([]);
    }
  }
  // itinéraire GPS
  if (route) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (const [w, c] of [[Math.max(6 * d, 7 * z), '#3a1060'], [Math.max(3.5 * d, 4.5 * z), '#c45cff']]) {
      g.strokeStyle = c; g.lineWidth = w; g.beginPath();
      route.forEach(([x, y], k) => { const [a, b] = S(x, y); k ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke();
    }
  }
  // noms de quartiers
  const fs = clamp(blockPx * 0.9, 11 * d, 30 * d);
  g.font = `bold ${Math.round(fs)}px 'Lilita One', Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const D of DISTRICTS) {
    const [u, v] = S(D.i * CELL, D.j * CELL); if (u < -200 || v < -50 || u > W + 200 || v > H + 50) continue;
    g.lineWidth = fs * 0.22; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(D.name.toUpperCase(), u, v); g.fillStyle = '#fff'; g.fillText(D.name.toUpperCase(), u, v);
  }
  // icônes
  const ir = clamp(blockPx * 0.22, 6 * d, 13 * d);
  const vis = (x, y) => x > vx0 - 60 && x < vx1 + 60 && y > vz0 - 60 && y < vz1 + 60;
  if (blockPx > 9) {
    for (const [kind, c, l] of [['hospital', '#e0362c', 'H'], ['police', '#2a5fd0', 'P'], ['garage', '#e0a020', 'G']])
      for (const s of SPECIALS[kind]) if (vis(s.x, s.z)) { const [u, v] = S(s.x, s.z); mapIcon(g, u, v, ir, c, l); }
  }
  if (blockPx > 34) {
    const i0 = Math.max(0, Math.floor(vx0 / CELL)), i1 = Math.min(N - 1, Math.ceil(vx1 / CELL)), j0 = Math.max(0, Math.floor(vz0 / CELL)), j1 = Math.min(N - 1, Math.ceil(vz1 / CELL));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const t = TYPES[bType[i * N + j]];
      if (hash2(i, j, 31) % 17 !== 0 || ['beach', 'containers', 'hospital', 'police', 'garage'].includes(t)) continue;
      const ph = phoneStore.get(i * N + j); if (ph && ph.cool > 0) continue;
      const [u, v] = S(i * CELL + HR + 18, j * CELL + HR + 35); mapIcon(g, u, v, ir * 0.85, '#2fb84f', '☎');
    }
  }
  if (mission && mission._tgt) { const [u, v] = S(mission._tgt.x, mission._tgt.z); mapIcon(g, u, v, ir * 1.1, '#f0b800', '!'); }
  for (const c of cars) if (c.isPolice && c.ai && c.ai.mode === 'chase') { const [u, v] = S(c.x, c.z); g.fillStyle = Math.floor(performance.now() / 160) % 2 ? '#ff2a1f' : '#2a6bff'; g.beginPath(); g.arc(u, v, 5 * d, 0, 7); g.fill(); }
  if (waypoint) {
    const [u, v] = S(waypoint.x, waypoint.z), r = 11 * d;
    g.fillStyle = '#c45cff'; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * d;
    g.beginPath(); g.moveTo(u, v); g.lineTo(u - r * 0.7, v - r * 1.3); g.arc(u, v - r * 1.6, r * 0.8, Math.PI * 0.8, Math.PI * 0.2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(u, v - r * 1.6, r * 0.3, 0, 7); g.fill();
  }
  // joueur
  { const [u, v] = S(p.x, p.z), r = 12 * d; g.save(); g.translate(u, v); g.rotate(-(player.car ? player.car.h : player.h) + Math.PI);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2.5 * d; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.75, r * 0.75); g.lineTo(0, r * 0.35); g.lineTo(-r * 0.75, r * 0.75); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  // échelle
  { const want = 140 * d / z, steps = [10, 25, 50, 100, 250, 500, 1000, 2000, 5000]; const m = steps.find(s => s >= want) || 5000, px = m * z;
    const x = 30 * d, y = H - 34 * d; g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x - 8 * d, y - 22 * d, px + 16 * d, 34 * d);
    g.fillStyle = '#fff'; g.fillRect(x, y, px, 4 * d); g.fillRect(x, y - 6 * d, 2 * d, 10 * d); g.fillRect(x + px - 2 * d, y - 6 * d, 2 * d, 10 * d);
    g.font = `bold ${13 * d}px Arial`; g.textAlign = 'center'; g.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, x + px / 2, y - 10 * d); }
  // infos de destination
  const info = $('wminfo');
  const zn = zoneName(mapCx, mapCz);
  info.innerHTML = `<b>${zn}</b>` + (waypoint ? `<br>Destination : ${zoneName(waypoint.x, waypoint.z)}${route ? ` · ${(routeLength() / 1000).toFixed(1)} km` : ''}` : '<br>Clique pour placer un point de passage');
  mapDirty = false;
}
function mapKeys(dt) {
  const d = MAP_DPR(), sp = 700 * d / mapZ * dt;
  let moved = false;
  if (keyDown('left')) { mapCx -= sp; moved = true; } if (keyDown('right')) { mapCx += sp; moved = true; }
  if (keyDown('up')) { mapCz -= sp; moved = true; } if (keyDown('down')) { mapCz += sp; moved = true; }
  if (keys.Equal || keys.NumpadAdd || keys.KeyE) { zoomMapAt(WM.width / 2, WM.height / 2, Math.exp(2 * dt)); }
  if (keys.Minus || keys.NumpadSubtract || keys.KeyQ) { zoomMapAt(WM.width / 2, WM.height / 2, Math.exp(-2 * dt)); }
  if (moved) { clampMapCenter(); mapDirty = true; }
}
let zoneCur = '', zoneT = 0;
function updateZone(dt) {
  const p = ppos(), z = zoneName(p.x, p.z);
  if (z !== zoneCur) { zoneCur = z; zoneT = 3.5; $('zone').textContent = z; $('zone').style.opacity = 1; }
  if (zoneT > 0) { zoneT -= dt; if (zoneT <= 0) $('zone').style.opacity = 0; }
}

/* ------------------------------ UPDATE ---------------------------- */
function updatePlayerOnFoot(dt) {
  const sx = (keyDown('right') ? 1 : 0) - (keyDown('left') ? 1 : 0);
  const sz = (keyDown('down') ? 1 : 0) - (keyDown('up') ? 1 : 0);
  // déplacement relatif à l'écran (vue isométrique tournée de 45°)
  const cy = Math.cos(CAM_YAW), sy = Math.sin(CAM_YAW);
  const ix = cy * sx + sy * sz, iz = -sy * sx + cy * sz;
  const l = Math.hypot(ix, iz), spd = keyDown('sprint') ? 11 : 6.5;
  const tvx = l ? ix / l * spd : 0, tvz = l ? iz / l * spd : 0;
  const k = 1 - Math.exp(-12 * dt);
  player.vx = lerp(player.vx, tvx, k); player.vz = lerp(player.vz, tvz, k);
  player.kx *= Math.exp(-4 * dt); player.kz *= Math.exp(-4 * dt);
  player.x += (player.vx + player.kx) * dt; player.z += (player.vz + player.kz) * dt;
  const r = resolveCircle(player.x, player.z, 0.6); player.x = r.x; player.z = r.z;
  const sp = Math.hypot(player.vx, player.vz);
  if (sp > 0.5) player.h += wrapA(Math.atan2(player.vx, player.vz) - player.h) * Math.min(1, dt * 14);
  const f = player.fig;
  f.group.position.set(player.x, groundY(player.x, player.z), player.z); f.group.rotation.y = player.h;
  animFigure(f, sp, dt);
}
function carHits(dt) {
  for (const c of cars) {
    if (c.exploded) continue;
    const sp = c.speed, fx = Math.sin(c.h), fz = Math.cos(c.h), off = c.T.len / 2 - c.T.wid / 2, r = c.T.wid / 2 + 0.5;
    const test = (x, z) => {
      const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > 20) return null;
      const al = clamp(dx * fx + dz * fz, -off, off), qx = c.x + fx * al, qz = c.z + fz * al;
      const ex = x - qx, ez = z - qz, d = Math.hypot(ex, ez);
      return d < r ? { ex: ex / (d || 1), ez: ez / (d || 1), pen: r - d } : null;
    };
    for (let i = peds.length - 1; i >= 0; i--) {
      const q = peds[i], h = test(q.x, q.z); if (!h) continue;
      if (sp > 5) {
        killPed(q, c.vx, c.vz);
        if (c === player.car) { addHeat(policeNear(45) ? 0.9 : 0.45); shake = Math.max(shake, 0.4); }
      } else { q.x += h.ex * h.pen; q.z += h.ez * h.pen; }
    }
    if (!player.car && player.alive) {
      const h = test(player.x, player.z);
      if (h) {
        const rel = Math.abs(c.vx * h.ex + c.vz * h.ez) + sp * 0.3;
        if (sp > 7 && heatHitT <= 0) { hurt(sp * 2.2, c.vx * 0.6 + h.ex * 6, c.vz * 0.6 + h.ez * 6); heatHitT = 0.6; sfx.crash(0.4); }
        player.x += h.ex * h.pen; player.z += h.ez * h.pen;
        void rel;
      }
    }
  }
}
function update(dt) {
  gameTime += dt; heatHitT -= dt;
  if (!player.alive) { deadT -= dt; if (deadT <= 0) respawn(); }
  { const q = ppos(); updateChunks(q.x, q.z, false); }
  updateRoute(dt);
  // joueur
  if (player.alive) {
    if (player.car) {
      const c = player.car;
      c.inp = { t: (keyDown('up') ? 1 : 0) - (keyDown('down') ? 1 : 0), s: (keyDown('right') ? 1 : 0) - (keyDown('left') ? 1 : 0), hb: keyDown('hb') };
      player.x = c.x; player.z = c.z;
    } else updatePlayerOnFoot(dt);
  }
  // IA
  for (const c of cars) {
    if (c === player.car || c.burning) continue;
    if (c.ai) { if (c.ai.mode === 'traffic') trafficAI(c, dt); else policeAI(c, dt); }
    else c.inp = { t: 0, s: 0, hb: true };
  }
  // physique (sous-pas)
  const steps = 2, h = dt / steps;
  for (let s = 0; s < steps; s++) {
    for (const c of cars) carPhysics(c, h);
    for (const c of cars) carVsWorld(c);
    carVsCar();
  }
  carHits(dt);
  for (const c of [...cars]) {
    c.sync(dt);
    if (c.hp < c.T.hp * 0.35 || c.burning) {
      c.fxT -= dt;
      if (c.fxT <= 0) { const fx = Math.sin(c.h), fz = Math.cos(c.h); puff(c.x + fx * 1.6, c.y + 1.6, c.z + fz * 1.6, c.burning && R() < 0.7); c.fxT = c.burning ? 0.04 : 0.15; }
    }
    if (c.burning) { c.burnT -= dt; if (c.burnT <= 0) explode(c); }
  }
  // sirènes
  const flash = Math.floor(gameTime * 6) % 2;
  sirenRed.emissiveIntensity = wanted > 0 ? (flash ? 3 : 0) : 0;
  sirenBlue.emissiveIntensity = wanted > 0 ? (flash ? 0 : 3) : 0;
  // piétons
  const p = ppos();
  for (const q of peds) { if (Math.abs(q.x - p.x) < 110 && Math.abs(q.z - p.z) < 110) q.update(dt); }
  updateDebris(dt); updatePuffs(dt);
  boomLight.intensity *= Math.exp(-6 * dt);
  managePopulation(dt);
  if (player.alive) manageWanted(dt);
  updateMissions(dt);
  if (scene.userData.waterTex) scene.userData.waterTex.offset.x += dt * 0.02;
  let siren = 0;
  for (const c of cars) if (c.isPolice && c.ai && c.ai.mode === 'chase') siren = Math.max(siren, 1 - Math.hypot(c.x - p.x, c.z - p.z) / 90);
  sfx.update(!!player.car, player.car ? Math.abs(player.car.vf) : 0, Math.max(0, siren), gameTime);
}

/* ------------------------------ CAMERA ---------------------------- */
const camT = new THREE.Vector3(), camP = new THREE.Vector3();
let camD = 120;
const water = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), new THREE.MeshStandardMaterial({ color: '#8fd3f2', roughness: 0.3, metalness: 0.05 }));
water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.receiveShadow = true; scene.add(water);
function updateCamera(dt) {
  const p = ppos(), sp = Math.hypot(p.vx, p.vz);
  camD = lerp(camD, 44 + Math.min(sp, 40) * 0.75, 1 - Math.exp(-1.5 * dt));
  camT.x = lerp(camT.x, p.x + p.vx * 0.55, 1 - Math.exp(-4 * dt));
  camT.z = lerp(camT.z, p.z + p.vz * 0.55, 1 - Math.exp(-4 * dt));
  const sx = (R() - 0.5) * shake, sz = (R() - 0.5) * shake; shake *= Math.exp(-5 * dt);
  if (camMode === 0 || !player.car) {
    // vue de dessus d'origine, légèrement inclinée
    camera.position.set(camT.x + sx, camD, camT.z + camD * 0.12 + sz);
    camera.lookAt(camT.x + sx, 0, camT.z + sz);
  } else {
    const c = player.car, fx = Math.sin(c.h), fz = Math.cos(c.h);
    camP.lerp(new THREE.Vector3(c.x - fx * 11, 6.5, c.z - fz * 11), 1 - Math.exp(-6 * dt));
    camera.position.set(camP.x + sx, camP.y, camP.z + sz);
    camera.lookAt(c.x + fx * 6, 1.5, c.z + fz * 6);
  }
  sun.position.set(camT.x - 70, 140, camT.z + 35); sun.target.position.set(camT.x, 0, camT.z);
  water.position.x = camT.x; water.position.z = camT.z;
}
/* silhouette du joueur quand un immeuble le cache */
const xray = new THREE.Scene();
xray.overrideMaterial = new THREE.MeshBasicMaterial({ color: '#ffd21f', transparent: true, opacity: 0.55, depthWrite: false, depthFunc: THREE.GreaterDepth });
function renderFrame() {
  renderer.render(scene, camera);
  if (state === 'menu' || !player.alive || camMode === 1 && player.car) return;
  const obj = player.car ? player.car.group : player.fig.group, parent = obj.parent;
  if (!parent) return;
  xray.add(obj); renderer.autoClear = false; renderer.render(xray, camera); renderer.autoClear = true; parent.add(obj);
}

/* ------------------------------ START ----------------------------- */
let ready = false;
function setupWorld() {
  genBlocks(); genGold(); buildWorldMap();
  player.fig = makeFigure({ skin: '#ffcd94', shirt: '#d01712', pants: '#1b2a34', hair: '#2b1b0e', hat: null });
  scene.add(player.fig.group);
  player.x = START.i * CELL - 8.5; player.z = START.j * CELL + 25; player.h = -Math.PI / 2;
  camT.set(player.x, 0, player.z);
  updateChunks(player.x, player.z, true);
  new Car('sports', START.i * CELL - 4, START.j * CELL + 20, 0, '#d01712');
  for (let k = 0; k < PED_N; k++) spawnPed(0, 140);
  for (let k = 0; k < TRAFFIC_N; k++) spawnTraffic(15, 150);
  spawnTraffic(40, 150, 'police'); spawnTraffic(40, 150, 'police');
  ready = true;
}

function startGame() {
  if (state !== 'menu' || !ready) return;
  sfx.init();
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  state = 'play'; camT.set(player.x, 0, player.z); camD = 44;
  showMsg('Vole une voiture avec E, puis trouve un téléphone vert ! (Tab = carte)', 5);
}
$('play').addEventListener('click', startGame);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'play' && worldMapOpen) { mapKeys(dt); if (mapDirty || cars.some(c => c.isPolice && c.ai && c.ai.mode === 'chase')) drawWorldMap(); return; }
  if (state === 'play') { update(dt); updateHUD(dt); updateZone(dt); drawMinimap(); }
  updateCamera(state === 'paused' ? 0 : dt);
  if (state === 'menu') {
    gameTime += dt;
    const a = gameTime * 0.06, cx = player.x + Math.sin(a) * 40, cz = player.z + Math.cos(a) * 40;
    camera.position.set(cx, 70, cz + 60); camera.lookAt(cx, 0, cz);
  }
  renderFrame();
}

setTimeout(() => { setupWorld(); $('loading').textContent = 'Appuie sur Entrée ou clique sur JOUER'; }, 30);
window.__game = {
  player, cars, peds, phones, chunks, get mission() { return mission; }, get state() { return state; }, get wanted() { return wanted; },
  addHeat, keys, press: (code, key) => onPress({ code, key }), updateChunks, zoneName, nearestSpecial,
  step(n = 60) { for (let i = 0; i < n; i++) { update(1 / 60); updateHUD(1 / 60); updateZone(1 / 60); updateCamera(1 / 60); } drawMinimap(); renderFrame(); },
};
requestAnimationFrame(frame);
