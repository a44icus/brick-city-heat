// =====================================================================
//  BRICK CITY HEAT — jeu original en monde ouvert, style briques de jouet
// =====================================================================
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ----------------------------- CONFIG ----------------------------- */
const N = 8, CELL = 50, HR = 7, SW = 3, CURB = 0.25;
const CITY = N * CELL;
const BOUND_LO = -13, BOUND_HI = CITY + 13;
const TRAFFIC_N = 22, PED_N = 55;
const PALETTE = ['#d01712', '#0057a8', '#f5cd2f', '#ffffff', '#a0a5a9', '#237841', '#fe8a18', '#5a93db', '#e4cd9e', '#958a73', '#c870a0', '#4b9f4a', '#a83d15', '#6c6e68'];
const GLASS = ['#24476b', '#2f5f8f', '#3a74a8', '#28485f'];
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/* ----------------------------- UTILS ------------------------------ */
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const srand = mulberry(20261207);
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
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = '#9fd8ff';
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 150, 340);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(56,innerWidth / innerHeight, 0.5, 900);
scene.add(new THREE.HemisphereLight('#eaf6ff', '#6b8f5a', 0.95));
const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 280 });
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
  g.fillStyle = '#4a4d53'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 2;
  for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  g.fillStyle = '#e8e8e8'; g.fillRect(10, 0, 5, h); g.fillRect(w - 15, 0, 5, h);
  g.fillStyle = '#f5cd2f'; for (let y = 88; y < h - 88; y += 64) g.fillRect(w / 2 - 4, y, 8, 32);
  g.fillStyle = '#f2f2f2'; for (let x = 22; x < w - 22; x += 24) { g.fillRect(x, 8, 14, 40); g.fillRect(x, h - 48, 14, 40); }
});
const interTex = canvasTex(224, 224, (g, w, h) => {
  g.fillStyle = '#4a4d53'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 2;
  for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.beginPath(); g.moveTo(y, 0); g.lineTo(y, h); g.stroke(); }
});
const sidewalkTex = canvasTex(576, 576, (g, w, h) => {
  g.fillStyle = '#cfd3d7'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,0.10)'; g.lineWidth = 2;
  for (let p = 0; p <= w; p += 32) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  g.strokeStyle = '#a7acb1'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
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
class Batch {
  constructor(geo, material, cast = true) { this.geo = geo; this.mat = material; this.items = []; this.cast = cast; }
  add(x, y, z, sx, sy, sz, color, ry = 0) { this.items.push([x, y, z, sx, sy, sz, color, ry]); }
  build() {
    const m = new THREE.InstancedMesh(this.geo, this.mat, this.items.length);
    const d = new THREE.Object3D(), c = new THREE.Color();
    this.items.forEach((it, i) => {
      d.position.set(it[0], it[1], it[2]); d.scale.set(it[3], it[4], it[5]); d.rotation.set(0, it[7], 0);
      d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.set(it[6]));
    });
    m.castShadow = this.cast; m.receiveShadow = true;
    m.computeBoundingSphere();
    scene.add(m); return m;
  }
}
const B_BOX = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.38 }));
const B_STUD = new Batch(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 12), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.32 }), false);
const B_GLASS = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.06, metalness: 0.45 }), false);
const B_LIT = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.2, emissive: '#ffcf70', emissiveIntensity: 0.55 }), false);

const box = (cx, y0, cz, w, h, d, color, ry = 0) => B_BOX.add(cx, y0 + h / 2, cz, w, h, d, color, ry);
function studs(x0, z0, w, d, y, color, pitch = 2) {
  const nx = Math.max(1, Math.floor(w / pitch + 0.01)), nz = Math.max(1, Math.floor(d / pitch + 0.01));
  const ox = x0 + (w - (nx - 1) * pitch) / 2, oz = z0 + (d - (nz - 1) * pitch) / 2;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++)
    B_STUD.add(ox + i * pitch, y + 0.11 * pitch * 0.8, oz + j * pitch, pitch, pitch * 0.8, pitch, color);
}

/* ---------------------------- OBSTACLES --------------------------- */
const OG = 25, obsGrid = new Map();
function addObstacle(x0, z0, x1, z1) {
  const o = { x0, z0, x1, z1 };
  for (let i = Math.floor(x0 / OG); i <= Math.floor(x1 / OG); i++)
    for (let j = Math.floor(z0 / OG); j <= Math.floor(z1 / OG); j++) {
      const k = i + ',' + j; if (!obsGrid.has(k)) obsGrid.set(k, []); obsGrid.get(k).push(o);
    }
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
  if (x < 0 || z < 0 || x > CITY || z > CITY) return 0;
  const lx = x % CELL, lz = z % CELL;
  return (lx > HR && lx < CELL - HR && lz > HR && lz < CELL - HR) ? CURB : 0;
}

/* ------------------------------ CITY ------------------------------ */
const mapRects = []; // pour la minimap
const blocks = [];
const SPECIAL = { '1,1': 'police', '6,2': 'hospital', '2,6': 'garage' };
const parkSpots = [];
let HOSP_PT, POLICE_PT, GARAGE_PT;

function building(x0, z0, w, d, floors, color, o = {}) {
  const FH = 3, y0 = CURB, H = floors * FH, cx = x0 + w / 2, cz = z0 + d / 2;
  const trim = o.trim || shade(color, color === '#ffffff' ? 0.8 : 0.78);
  box(cx, y0, cz, w, H, d, color);
  for (let f = 1; f < floors; f++) box(cx, y0 + f * FH - 0.15, cz, w + 0.3, 0.3, d + 0.3, trim);
  box(cx, y0 + H, cz, w + 0.5, 0.45, d + 0.5, trim);
  studs(x0 - 0.25, z0 - 0.25, w + 0.5, d + 0.5, y0 + H + 0.45, trim, 2);
  const door = o.door ?? 1;
  const faces = [{ nx: 0, nz: -1, len: w }, { nx: 0, nz: 1, len: w }, { nx: -1, nz: 0, len: d }, { nx: 1, nz: 0, len: d }];
  const frame = o.frame || (color === '#ffffff' ? '#a0a5a9' : '#ffffff');
  faces.forEach((F, fi) => {
    const n = Math.floor((F.len - 1.5) / 3); if (n < 1) return;
    const start = -(n - 1) * 1.5;
    for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) {
      const t = start + k * 3;
      if (f === 0 && fi === door && Math.abs(t) < 2.6) continue;
      const ry = F.nx === 0 ? 0 : Math.PI / 2;
      const wy = y0 + f * FH + 1.45, ww = f === 0 ? 2.1 : 1.6, wh = f === 0 ? 2.0 : 1.7;
      const fx = F.nx === 0 ? cx + t : cx + F.nx * (w / 2 + 0.06), fz = F.nx === 0 ? cz + F.nz * (d / 2 + 0.06) : cz + t;
      B_BOX.add(fx, wy, fz, ww + 0.36, wh + 0.36, 0.16, frame, ry);
      const gx = F.nx === 0 ? cx + t : cx + F.nx * (w / 2 + 0.03), gz = F.nx === 0 ? cz + F.nz * (d / 2 + 0.03) : cz + t;
      const lit = srand() < 0.2;
      (lit ? B_LIT : B_GLASS).add(gx, wy, gz, ww, wh, 0.14, lit ? '#ffe9a8' : pick(GLASS, srand), ry);
    }
  });
  const D = faces[door], ry = D.nx === 0 ? 0 : Math.PI / 2;
  const px = D.nx === 0 ? cx : cx + D.nx * (w / 2 + 0.1), pz = D.nx === 0 ? cz + D.nz * (d / 2 + 0.1) : cz;
  box(px, y0, pz, 2.2, 2.6, 0.25, '#5a3a1a', ry);
  box(px + D.nx * 0.6, y0 + 2.9, pz + D.nz * 0.6, 3.6, 0.3, 1.2, o.awn || pick(PALETTE, srand), ry);
  if (w > 8 && d > 8 && srand() < 0.75 && !o.noRoof) {
    const ax = x0 + 2 + srand() * (w - 6), az = z0 + 2 + srand() * (d - 6);
    box(ax + 1, y0 + H + 0.45, az + 1, 2, 1.2, 2, '#a0a5a9');
    studs(ax, az, 2, 2, y0 + H + 1.65, '#a0a5a9', 1);
  }
  addObstacle(x0, z0, x0 + w, z0 + d);
  mapRects.push([x0, z0, w, d, color]);
}

function tree(x, z, y0 = CURB, s = 1) {
  box(x, y0, z, 0.7 * s, 2.2 * s, 0.7 * s, '#6b4423');
  const g = pick(['#237841', '#4b9f4a', '#2f8f3a', '#5fae3e'], srand);
  box(x, y0 + 2 * s, z, 3.6 * s, 1.2 * s, 3.6 * s, g);
  box(x, y0 + 3.2 * s, z, 2.6 * s, 1.2 * s, 2.6 * s, g);
  box(x, y0 + 4.4 * s, z, 1.6 * s, 1.1 * s, 1.6 * s, g);
  studs(x - 0.8 * s, z - 0.8 * s, 1.6 * s, 1.6 * s, y0 + 5.5 * s, g, 0.8 * s);
  addObstacle(x - 0.45, z - 0.45, x + 0.45, z + 0.45);
  mapRects.push([x - 1.8, z - 1.8, 3.6, 3.6, g]);
}

function lamp(x, z, ax) {
  box(x, CURB, z, 0.35, 5.6, 0.35, '#2e3236');
  box(x + ax * 0.7, CURB + 5.4, z, 1.6, 0.25, 0.3, '#2e3236');
  B_LIT.add(x + ax * 1.3, CURB + 5.2, z, 0.7, 0.3, 0.6, '#ffffff');
  addObstacle(x - 0.25, z - 0.25, x + 0.25, z + 0.25);
}

const sidewalkPos = [];
function buildBlock(b) {
  const { x0, z0 } = b, lx = x0 + SW, lz = z0 + SW, cx = x0 + 18, cz = z0 + 18;
  box(cx, 0, cz, 36, CURB, 36, '#9ea3a8');
  sidewalkPos.push([cx, cz]);
  lamp(x0 + 0.7, z0 + 0.7, -1); lamp(x0 + 35.3, z0 + 0.7, 1); lamp(x0 + 0.7, z0 + 35.3, -1); lamp(x0 + 35.3, z0 + 35.3, 1);
  const asphalt = (x, z, w, d) => { box(x, CURB, z, w, 0.06, d, '#55595e'); mapRects.push([x - w / 2, z - d / 2, w, d, '#55595e']); };
  switch (b.type) {
    case 'tower': {
      const col = pick(PALETTE, srand), fl = 6 + Math.floor(srand() * 4), top = CURB + fl * 3 + 0.45;
      building(lx + 2, lz + 2, 26, 26, fl, col, { door: Math.floor(srand() * 4), noRoof: true });
      const c2 = shade(col, 0.7);
      box(lx + 15, top, lz + 15, 8, 3, 8, c2); studs(lx + 11, lz + 11, 8, 8, top + 3, c2, 2);
      box(lx + 15, top + 3, lz + 15, 0.35, 7, 0.35, '#c8c8c8');
      B_LIT.add(lx + 15, top + 10.2, lz + 15, 0.6, 0.6, 0.6, '#ff3020');
      break;
    }
    case 'quad':
      for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++)
        building(lx + a * 16.5 + 0.25, lz + c * 16.5 + 0.25, 13, 13, 2 + Math.floor(srand() * 5), pick(PALETTE, srand), { door: c === 0 ? 0 : 1 });
      tree(cx, cz, CURB, 0.8);
      break;
    case 'row':
      for (let c = 0; c < 2; c++) for (let a = 0; a < 2; a++)
        building(lx + 0.5 + a * 14.75, lz + 0.5 + c * 17, 14.25, 12.5, 3 + Math.floor(srand() * 5), pick(PALETTE, srand), { door: c === 0 ? 0 : 1 });
      break;
    case 'park': {
      box(cx, CURB, cz, 30, 0.15, 30, '#58b44a');
      studs(lx, lz, 30, 30, CURB + 0.15, '#58b44a', 2);
      mapRects.push([lx, lz, 30, 30, '#58b44a']);
      box(cx, CURB + 0.15, cz, 8, 0.8, 8, '#a0a5a9'); box(cx, CURB + 0.15, cz, 6.8, 0.65, 6.8, '#3f8fe0');
      box(cx, CURB + 0.15, cz, 1.2, 2.4, 1.2, '#ffffff'); box(cx, CURB + 2.5, cz, 2.6, 0.4, 2.6, '#ffffff');
      studs(cx - 1.2, cz - 1.2, 2.4, 2.4, CURB + 2.9, '#ffffff', 1.2);
      addObstacle(cx - 4, cz - 4, cx + 4, cz + 4);
      mapRects.push([cx - 4, cz - 4, 8, 8, '#3f8fe0']);
      const placed = [];
      for (let t = 0; t < 40 && placed.length < 9; t++) {
        const x = lx + 2.5 + srand() * 25, z = lz + 2.5 + srand() * 25;
        if (Math.hypot(x - cx, z - cz) < 7.5 || placed.some(p => Math.hypot(p[0] - x, p[1] - z) < 5)) continue;
        placed.push([x, z]); tree(x, z, CURB + 0.15, 0.8 + srand() * 0.4);
      }
      for (let k = 0; k < 16; k++) {
        const x = lx + 1 + srand() * 28, z = lz + 1 + srand() * 28;
        if (Math.hypot(x - cx, z - cz) < 5) continue;
        B_STUD.add(x, CURB + 0.15 + 0.1, z, 1, 1, 1, pick(['#d01712', '#f5cd2f', '#ffffff', '#c870a0'], srand));
      }
      box(lx + 4, CURB + 0.15, cz, 1, 0.8, 3, '#6b4423'); box(lx + 26, CURB + 0.15, cz, 1, 0.8, 3, '#6b4423');
      break;
    }
    case 'parking': {
      asphalt(cx, cz, 30, 30);
      for (let k = 0; k <= 4; k++) { box(lx + 1.25 + k * 5.5, CURB + 0.06, lz + 5.5, 0.2, 0.02, 6, '#ffffff'); box(lx + 1.25 + k * 5.5, CURB + 0.06, lz + 24.5, 0.2, 0.02, 6, '#ffffff'); }
      for (let k = 0; k < 4; k++) { parkSpots.push([lx + 4 + k * 5.5, lz + 5.5, 0]); parkSpots.push([lx + 4 + k * 5.5, lz + 24.5, Math.PI]); }
      building(lx + 24, lz + 11, 6, 8, 1, '#f5cd2f', { door: 2, noRoof: true });
      break;
    }
    case 'police': {
      building(lx + 2, lz + 1, 26, 15, 3, '#0057a8', { trim: '#ffffff', door: 1, frame: '#ffffff', awn: '#ffffff' });
      const top = CURB + 9 + 0.45;
      B_BOX.add(lx + 13, top + 0.4, lz + 8.5, 2, 0.8, 1, '#ff2a1f'); B_BOX.add(lx + 17, top + 0.4, lz + 8.5, 2, 0.8, 1, '#2a6bff');
      asphalt(cx, lz + 23.5, 30, 13);
      POLICE_PT = { x: cx, z: lz + 22 };
      parkSpots.push([lx + 5, lz + 24, Math.PI, 'police'], [lx + 25, lz + 24, Math.PI, 'police']);
      break;
    }
    case 'hospital': {
      building(lx + 2, lz + 1, 26, 16, 5, '#ffffff', { trim: '#d01712', door: 1, frame: '#d01712', awn: '#d01712', noRoof: true });
      const top = CURB + 15 + 0.45;
      box(lx + 15, top, lz + 9, 9, 0.5, 2.6, '#d01712'); box(lx + 15, top, lz + 9, 2.6, 0.5, 9, '#d01712');
      asphalt(cx, lz + 24, 30, 12);
      box(cx, CURB + 0.06, lz + 24, 6, 0.03, 6, '#ffffff'); box(cx, CURB + 0.09, lz + 24, 4, 0.03, 1, '#d01712'); box(cx, CURB + 0.09, lz + 24, 1, 0.03, 4, '#d01712');
      HOSP_PT = { x: cx, z: lz + 20 };
      break;
    }
    case 'garage': {
      building(lx + 2, lz + 1, 26, 14, 2, '#6c6e68', { trim: '#f5cd2f', door: 0, noRoof: true });
      box(cx, CURB, lz + 15.15, 11, 4.6, 0.3, '#1b2a34');
      for (let k = 0; k < 6; k++) box(cx - 5 + k * 2, CURB + 4.6, lz + 15.3, 1, 0.5, 0.4, k % 2 ? '#1b1b1b' : '#f5cd2f');
      asphalt(cx, lz + 23, 30, 14);
      for (let k = 0; k < 7; k++) box(cx - 6 + k * 2, CURB + 0.07, lz + 23, 1, 0.03, 9, k % 2 ? '#1b1b1b' : '#f5cd2f');
      GARAGE_PT = { x: cx, z: lz + 23 };
      break;
    }
  }
}

function buildCity() {
  for (let i = 0; i < N; i++) {
    blocks[i] = [];
    for (let j = 0; j < N; j++) {
      let type = SPECIAL[i + ',' + j];
      if (!type) {
        const r = srand(), central = Math.hypot(i - 3.5, j - 3.5) < 2.3;
        type = central ? (r < 0.5 ? 'tower' : r < 0.78 ? 'quad' : r < 0.9 ? 'row' : 'park')
          : (r < 0.17 ? 'park' : r < 0.28 ? 'parking' : r < 0.62 ? 'quad' : r < 0.86 ? 'row' : 'tower');
      }
      blocks[i][j] = { type, i, j, x0: i * CELL + HR, z0: j * CELL + HR };
      buildBlock(blocks[i][j]);
    }
  }
  // sol (île)
  const gSize = BOUND_HI - BOUND_LO + 4;
  const grassTop = new THREE.MeshStandardMaterial({ color: '#5cb84a', map: studTex([gSize / 2, gSize / 2]), roughness: 0.5 });
  const side = new THREE.MeshStandardMaterial({ color: '#958a73', roughness: 0.6 });
  const ground = new THREE.Mesh(new THREE.BoxGeometry(gSize, 3, gSize), [side, side, grassTop, side, side, side]);
  ground.position.set(CITY / 2, -1.5, CITY / 2); ground.receiveShadow = true; scene.add(ground);
  // muret de bord
  const wl = BOUND_HI - BOUND_LO;
  for (const [x, z, w, d] of [[CITY / 2, BOUND_LO - 0.5, wl + 2, 1], [CITY / 2, BOUND_HI + 0.5, wl + 2, 1], [BOUND_LO - 0.5, CITY / 2, 1, wl], [BOUND_HI + 0.5, CITY / 2, 1, wl]]) {
    box(x, 0, z, w, 1.2, d, '#a0a5a9');
  }
  // eau
  const waterTex = studTex([1500, 1500]);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: '#2f86e0', map: waterTex, roughness: 0.15, metalness: 0.1 }));
  water.rotation.x = -Math.PI / 2; water.position.set(CITY / 2, -0.7, CITY / 2); water.receiveShadow = true; scene.add(water);
  scene.userData.waterTex = waterTex;
  // routes (instanciées)
  const segGeo = new THREE.PlaneGeometry(14, 36); segGeo.rotateX(-Math.PI / 2);
  const segs = [];
  for (let r = 0; r <= N; r++) for (let k = 0; k < N; k++) {
    segs.push([r * CELL, k * CELL + 25, 0]); segs.push([k * CELL + 25, r * CELL, Math.PI / 2]);
  }
  const roadMesh = new THREE.InstancedMesh(segGeo, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.75 }), segs.length);
  const d = new THREE.Object3D();
  segs.forEach((s, i) => { d.position.set(s[0], 0.01, s[1]); d.rotation.set(0, s[2], 0); d.updateMatrix(); roadMesh.setMatrixAt(i, d.matrix); });
  roadMesh.receiveShadow = true; roadMesh.computeBoundingSphere(); scene.add(roadMesh);
  const intGeo = new THREE.PlaneGeometry(14, 14); intGeo.rotateX(-Math.PI / 2);
  const intMesh = new THREE.InstancedMesh(intGeo, new THREE.MeshStandardMaterial({ map: interTex, roughness: 0.75 }), (N + 1) * (N + 1));
  let n = 0;
  for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) { d.position.set(a * CELL, 0.012, b * CELL); d.rotation.set(0, 0, 0); d.updateMatrix(); intMesh.setMatrixAt(n++, d.matrix); }
  intMesh.receiveShadow = true; intMesh.computeBoundingSphere(); scene.add(intMesh);
  const swGeo = new THREE.PlaneGeometry(36, 36); swGeo.rotateX(-Math.PI / 2);
  const swMesh = new THREE.InstancedMesh(swGeo, new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.7 }), sidewalkPos.length);
  sidewalkPos.forEach((p, i) => { d.position.set(p[0], CURB + 0.004, p[1]); d.rotation.set(0, 0, 0); d.updateMatrix(); swMesh.setMatrixAt(i, d.matrix); });
  swMesh.receiveShadow = true; swMesh.computeBoundingSphere(); scene.add(swMesh);

  B_BOX.build(); B_STUD.build(); B_GLASS.build(); B_LIT.build();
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
    for (const sx of [-0.6, 0.6]) for (let k = 0; k < 4; k++) add(mesh(studGeoSmall, color), sx, top + 1.7, -L * 0.45 + k * 0.75);
    add(mesh(rbox(W - 0.1, 0.12, 0.4), '#f5cd2f'), 0, top + 0.6, L * 0.16);
  } else {
    for (const sx of [-0.45, 0.45]) for (const sz of [0, 0.7]) add(mesh(studGeoSmall, color), sx, top + 0.1, L / 2 - 0.55 - sz);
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
        if (this.bi + xn >= 0 && this.bi + xn < N) opts.push({ bi: this.bi + xn, bj: this.bj, k: [1, 0, 3, 2][k] });
        if (this.bj + zn >= 0 && this.bj + zn < N) opts.push({ bi: this.bi, bj: this.bj + zn, k: [3, 2, 1, 0][k] });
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
  for (let t = 0; t < 30; t++) {
    const bi = Math.floor(R() * N), bj = Math.floor(R() * N);
    const d = Math.hypot(bi * CELL + 25 - player.x, bj * CELL + 25 - player.z);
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
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1'].includes(e.code)) e.preventDefault();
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
  const pt = deadReason === 'busted' ? POLICE_PT : HOSP_PT;
  player.x = pt.x; player.z = pt.z; player.vx = player.vz = player.kx = player.kz = 0; player.h = 0;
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
  const opts = [a.di, (a.di + 1) % 4, (a.di + 3) % 4].filter(k => {
    const nx = a.ix + DIRS[k][0], nz = a.iz + DIRS[k][1]; return nx >= 0 && nz >= 0 && nx <= N && nz <= N;
  });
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
      for (const dd of DIRS) {
        const nx = a.nx + dd[0], nz = a.nz + dd[1]; if (nx < 0 || nz < 0 || nx > N || nz > N) continue;
        const v = Math.hypot(nx * CELL - p.x, nz * CELL - p.z); if (v < bd) { bd = v; best = [nx, nz]; }
      }
      a.nx = best[0]; a.nz = best[1];
    }
    tx = a.nx * CELL; tz = a.nz * CELL; desired = Math.min(desired, 26);
  }
  const inp = aiSteer(c, tx, tz, desired);
  if (!player.car && d < 6) inp.t = c.vf > 0.5 ? -1 : 0;
  unstuck(c, inp, dt);
  c.inp = inp;
}

function randomRoadSpawn(minD, maxD) {
  const p = ppos();
  for (let t = 0; t < 50; t++) {
    const ix = Math.floor(R() * (N + 1)), iz = Math.floor(R() * (N + 1)), di = Math.floor(R() * 4), d = DIRS[di];
    const nx = ix + d[0], nz = iz + d[1];
    if (nx < 0 || nz < 0 || nx > N || nz > N) continue;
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
    else if (!c.ai && !c.burning && d > 230) removeCar(c);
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
const phones = [], goldBricks = [];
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
  const p = ppos();
  for (let t = 0; t < 80; t++) {
    const bi = Math.floor(R() * N), bj = Math.floor(R() * N), b = blocks[bi][bj];
    const side = Math.floor(R() * 4), tt = 4 + R() * 28;
    const x = side === 0 ? b.x0 + tt : side === 1 ? b.x0 + 34.5 : side === 2 ? b.x0 + tt : b.x0 + 1.5;
    const z = side === 0 ? b.z0 + 1.5 : side === 1 ? b.z0 + tt : side === 2 ? b.z0 + 34.5 : b.z0 + tt;
    const d = Math.hypot(x - p.x, z - p.z);
    if (d >= minD && d <= maxD) return { x, z };
  }
  return { x: HOSP_PT.x, z: HOSP_PT.z };
}
function makePhone(x, z) {
  const g = new THREE.Group();
  const base = mesh(rbox(1.6, 0.3, 1.6), '#237841'); base.position.y = 0.15; g.add(base);
  for (const [sx, sz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) { const p = mesh(rbox(0.2, 2.8, 0.2), '#237841'); p.position.set(sx, 1.6, sz); g.add(p); }
  const roof = mesh(rbox(1.8, 0.35, 1.8), '#237841'); roof.position.y = 3.1; g.add(roof);
  const ph = mesh(rbox(0.5, 0.8, 0.25), '#1b1b1b'); ph.position.set(0, 1.7, -0.55); g.add(ph);
  const gl = new THREE.Mesh(rbox(1.4, 2.4, 0.06), glassMat); gl.position.set(0, 1.6, 0.72); g.add(gl);
  const mk = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.2, 8, 32), new THREE.MeshBasicMaterial({ color: '#3dff6e' }));
  mk.rotation.x = -Math.PI / 2; mk.position.y = 0.3; g.add(mk);
  const bm = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 40, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#3dff6e', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
  bm.position.y = 20; g.add(bm);
  g.position.set(x, CURB, z); scene.add(g);
  phones.push({ x, z, g, mk, bm, cool: 0 });
}
function makeGoldBrick(x, z, y = CURB) {
  const gm = new THREE.MeshStandardMaterial({ color: '#ffcf40', metalness: 0.85, roughness: 0.22, emissive: '#5a3c00', emissiveIntensity: 0.5 });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(rbox(2, 1.2, 1, 0.08), gm));
  for (const s of [-0.5, 0.5]) { const st = new THREE.Mesh(cyl(0.3, 0.3, 0.25, 14), gm); st.position.set(s, 0.72, 0); g.add(st); }
  g.position.set(x, y + 1.4, z); scene.add(g);
  goldBricks.push({ x, z, y, g, taken: false });
}

const MISSION_TYPES = ['courier', 'steal', 'wreck', 'heat'];
function startMission(ph) {
  const type = pick(MISSION_TYPES);
  const p = ppos();
  if (type === 'courier') {
    const t = randomSidewalkPoint(140, 300); const d = Math.hypot(t.x - p.x, t.z - p.z);
    mission = { type, tx: t.x, tz: t.z, time: Math.round(d / 9 + 20), reward: Math.round((400 + d * 5) / 50) * 50, title: 'LIVRAISON EXPRESS', text: 'Apporte le colis au point jaune !' };
  } else if (type === 'steal') {
    const sp = randomRoadSpawn(90, 200);
    const c = new Car('sports', sp.x, sp.z, sp.h, '#f5cd2f');
    mission = { type, car: c, phase: 0, time: 210, reward: 2500, title: 'BOLIDE JAUNE', text: 'Vole le bolide jaune et livre-le au garage !' };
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
    if (b.taken) continue;
    b.g.rotation.y += dt * 2; b.g.position.y = b.y + 1.4 + Math.sin(gameTime * 3 + b.x) * 0.3;
    if (player.alive && Math.hypot(p.x - b.x, p.z - b.z) < 2.6) {
      b.taken = true; scene.remove(b.g); stats.bricks++; player.money += 250; sfx.coin();
      showMsg(`Brique d'or ! ${stats.bricks}/${goldBricks.length}  +$250`, 2.5);
      if (stats.bricks === goldBricks.length) { player.money += 10000; bigText('TOUTES LES BRIQUES !', '+$10000', 4, '#ffd21f'); }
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
      else { tgt = GARAGE_PT; if (Math.hypot(m.car.x - GARAGE_PT.x, m.car.z - GARAGE_PT.z) < 6) { leaveCar(true); const c = m.car; m.car = null; setTimeout(() => removeCar(c), 1500); return passMission(); } }
    } else if (m.type === 'wreck') { if (stats.wrecked - m.base >= m.need) return passMission(); }
    else if (m.type === 'heat') { m.t0 += dt; if (m.t0 > 2 && wanted === 0) return passMission(); }
    if (mission.time <= 0) { failMission(); return; }
  }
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
    $bricks.textContent = `Briques d'or ${stats.bricks}/${goldBricks.length}`;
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
const MAPS = 2, MOFF = 20;
const mapImg = document.createElement('canvas');
function buildMinimap() {
  mapImg.width = mapImg.height = (CITY + MOFF * 2) * MAPS;
  const g = mapImg.getContext('2d'); g.scale(MAPS, MAPS); g.translate(MOFF, MOFF);
  g.fillStyle = '#2f86e0'; g.fillRect(-MOFF, -MOFF, CITY + MOFF * 2, CITY + MOFF * 2);
  g.fillStyle = '#5cb84a'; g.fillRect(BOUND_LO, BOUND_LO, BOUND_HI - BOUND_LO, BOUND_HI - BOUND_LO);
  g.fillStyle = '#3a3d42'; g.fillRect(-HR, -HR, CITY + HR * 2, CITY + HR * 2);
  for (const col of blocks) for (const b of col) { g.fillStyle = '#c9cdd2'; g.fillRect(b.x0, b.z0, 36, 36); }
  for (const [x, z, w, d, c] of mapRects) { g.fillStyle = shade(c, 0.85); g.fillRect(x, z, w, d); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.5; g.strokeRect(x, z, w, d); }
  g.font = 'bold 10px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [pt, t, c] of [[HOSP_PT, 'H', '#d01712'], [POLICE_PT, 'P', '#0057a8'], [GARAGE_PT, 'G', '#f5cd2f']]) {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(pt.x, pt.z - 10, 6, 0, 7); g.fill(); g.fillStyle = c; g.fillText(t, pt.x, pt.z - 10);
  }
}
const MMS = 1.15; // px / unité
function drawMinimap() {
  const p = ppos(), W = 200;
  mctx.save();
  mctx.fillStyle = '#2f86e0'; mctx.fillRect(0, 0, W, W);
  const span = W / MMS;
  mctx.drawImage(mapImg, (p.x - span / 2 + MOFF) * MAPS, (p.z - span / 2 + MOFF) * MAPS, span * MAPS, span * MAPS, 0, 0, W, W);
  const to = (x, z) => [(x - p.x) * MMS + W / 2, (z - p.z) * MMS + W / 2];
  const dot = (x, z, r, c, edge) => {
    let [u, v] = to(x, z);
    if (edge) { const dx = u - W / 2, dz = v - W / 2, d = Math.hypot(dx, dz); if (d > W / 2 - 10) { u = W / 2 + dx / d * (W / 2 - 10); v = W / 2 + dz / d * (W / 2 - 10); } }
    mctx.fillStyle = c; mctx.beginPath(); mctx.arc(u, v, r, 0, 7); mctx.fill(); mctx.strokeStyle = '#000'; mctx.lineWidth = 1.5; mctx.stroke();
  };
  for (const b of goldBricks) if (!b.taken) dot(b.x, b.z, 3, '#ffcf40');
  if (!mission) for (const ph of phones) if (ph.cool <= 0) dot(ph.x, ph.z, 5, '#3dff6e', true);
  for (const c of cars) if (c.isPolice && c.ai && c.ai.mode === 'chase') dot(c.x, c.z, 4, Math.floor(gameTime * 6) % 2 ? '#ff2a1f' : '#2a6bff');
  if (mission && mission._tgt) dot(mission._tgt.x, mission._tgt.z, 6, '#ffd21f', true);
  const h = player.car ? player.car.h : player.h;
  mctx.translate(W / 2, W / 2); mctx.rotate(-h + Math.PI);
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000'; mctx.lineWidth = 2;
  mctx.beginPath(); mctx.moveTo(0, -8); mctx.lineTo(6, 6); mctx.lineTo(0, 3); mctx.lineTo(-6, 6); mctx.closePath(); mctx.fill(); mctx.stroke();
  mctx.restore();
}

/* ------------------------------ UPDATE ---------------------------- */
function updatePlayerOnFoot(dt) {
  const ix = (keyDown('right') ? 1 : 0) - (keyDown('left') ? 1 : 0);
  const iz = (keyDown('down') ? 1 : 0) - (keyDown('up') ? 1 : 0);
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
let camH = 26;
function updateCamera(dt) {
  const p = ppos(), sp = Math.hypot(p.vx, p.vz);
  camH = lerp(camH, 44 + Math.min(sp, 40) * 0.75, 1 - Math.exp(-1.5 * dt));
  camT.x = lerp(camT.x, p.x + p.vx * 0.55, 1 - Math.exp(-4 * dt));
  camT.z = lerp(camT.z, p.z + p.vz * 0.55, 1 - Math.exp(-4 * dt));
  const sx = (R() - 0.5) * shake, sz = (R() - 0.5) * shake; shake *= Math.exp(-5 * dt);
  if (camMode === 0 || !player.car) {
    camP.set(camT.x, camH, camT.z + camH * 0.12);
    camera.position.set(camP.x + sx, camP.y, camP.z + sz);
    camera.lookAt(camT.x + sx, 0, camT.z + sz);
  } else {
    const c = player.car, fx = Math.sin(c.h), fz = Math.cos(c.h);
    camP.lerp(new THREE.Vector3(c.x - fx * 11, 6.5, c.z - fz * 11), 1 - Math.exp(-6 * dt));
    camera.position.set(camP.x + sx, camP.y, camP.z + sz);
    camera.lookAt(c.x + fx * 6, 1.5, c.z + fz * 6);
  }
  sun.position.set(camT.x + 45, 95, camT.z + 28); sun.target.position.set(camT.x, 0, camT.z);
}

/* ------------------------------ START ----------------------------- */
function setupWorld() {
  buildCity();
  buildMinimap();
  // joueur
  player.fig = makeFigure({ skin: '#ffcd94', shirt: '#d01712', pants: '#1b2a34', hair: '#2b1b0e', hat: null });
  scene.add(player.fig.group);
  player.x = 4 * CELL - 8.5; player.z = 3 * CELL + 25; player.h = -Math.PI / 2;
  camT.set(player.x, 0, player.z);
  const starter = new Car('sports', 4 * CELL - 4, 3 * CELL + 20, 0, '#d01712'); void starter;
  // voitures garées
  for (const s of parkSpots) if (s[3] === 'police' || R() < 0.55) new Car(s[3] || pick(['compact', 'compact', 'van', 'sports', 'taxi']), s[0], s[1], s[2]);
  // téléphones
  const phoneSrand = mulberry(42);
  const cand = [];
  for (const col of blocks) for (const b of col) if (['quad', 'row', 'tower'].includes(b.type)) cand.push(b);
  for (let k = 0; k < 5 && cand.length; k++) {
    const b = cand.splice(Math.floor(phoneSrand() * cand.length), 1)[0];
    makePhone(b.x0 + 18, b.z0 + 35);
  }
  // briques d'or
  const gs = mulberry(7);
  for (let k = 0; k < 15; k++) {
    const b = blocks[Math.floor(gs() * N)][Math.floor(gs() * N)];
    if (b.type === 'park') makeGoldBrick(b.x0 + 8 + gs() * 4, b.z0 + 8 + gs() * 4, CURB + 0.15);
    else { const side = Math.floor(gs() * 4), t = 6 + gs() * 24; makeGoldBrick(side % 2 ? b.x0 + (side === 1 ? 34.6 : 1.4) : b.x0 + t, side % 2 ? b.z0 + t : b.z0 + (side === 0 ? 1.4 : 34.6)); }
  }
  // population initiale
  for (let k = 0; k < PED_N; k++) spawnPed(0, 140);
  for (let k = 0; k < TRAFFIC_N; k++) spawnTraffic(15, 150);
  spawnTraffic(40, 150, 'police'); spawnTraffic(40, 150, 'police');
}

function startGame() {
  if (state !== 'menu') return;
  sfx.init();
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  state = 'play'; camT.set(player.x, 0, player.z); camH = 44;
  showMsg('Vole une voiture avec E, puis trouve un téléphone vert !', 5);
}
$('play').addEventListener('click', startGame);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'play') { update(dt); updateHUD(dt); drawMinimap(); }
  else if (state === 'menu') { gameTime += dt; camT.x = CITY / 2 + Math.sin(gameTime * 0.05) * 120; camT.z = CITY / 2 + Math.cos(gameTime * 0.05) * 120; }
  updateCamera(state === 'paused' ? 0 : dt);
  if (state === 'menu') { camera.position.set(camT.x, 70, camT.z + 60); camera.lookAt(camT.x, 0, camT.z); }
  renderer.render(scene, camera);
}

setupWorld();
$('loading').textContent = 'Appuie sur Entrée ou clique sur JOUER';
window.__game = {
  player, cars, peds, phones, get mission() { return mission; }, get state() { return state; }, get wanted() { return wanted; },
  addHeat, keys, press: (code, key) => onPress({ code, key }),
  step(n = 60) { for (let i = 0; i < n; i++) { update(1 / 60); updateHUD(1 / 60); updateCamera(1 / 60); } drawMinimap(); renderer.render(scene, camera); },
};
requestAnimationFrame(frame);
