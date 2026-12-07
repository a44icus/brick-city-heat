// =====================================================================
//  BRICK CITY HEAT — jeu original en monde ouvert, style briques de jouet
// =====================================================================
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';

/* ----------------------------- CONFIG ----------------------------- */
// Monde : une île de ~10 km avec relief, rivière, plages ; ville déformée (rues courbes), chargée par morceaux
const N = 200, CELL = 50, HR = 7, SW = 3, CURB = 0.25, WATER_Y = -1.2;
const CITY = N * CELL;
const BOUND_LO = -300, BOUND_HI = CITY + 300;
const CS = 3, CW = CS * CELL, NCH = Math.ceil((N + 1) / CS);
const LOAD_R = 230, UNLOAD_R = 340;
const TRAFFIC_N = 22, PED_N = 55, TOTAL_GOLD = 100;
let START = { i: 100, j: 100 };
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
const hemi = new THREE.HemisphereLight('#f4f8ff', '#a8a094', 0.42); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff4e2', 3.3);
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
  renderer.setSize(innerWidth, innerHeight); if (post) post.setSize();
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
const bridgeTex = canvasTex(224, 576, (g, w, h) => {
  g.fillStyle = '#55585e'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f2f2f2'; for (let y = 20; y < h; y += 56) g.fillRect(w / 2 - 3, y, 6, 30);
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(6, 0, 3, h); g.fillRect(w - 9, 0, 3, h);
});
const interTex = canvasTex(224, 224, (g, w, h) => { g.fillStyle = '#55585e'; g.fillRect(0, 0, w, h); });
const sidewalkTex = canvasTex(576, 576, (g, w, h) => {
  g.fillStyle = '#d3d6da'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,0.05)'; g.lineWidth = 2;
  for (let p = 0; p <= w; p += 48) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  g.strokeStyle = '#eceef0'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
});

/* --------------------- TEXTURES PROCÉDURALES (shader) --------------------- */
// Détail calculé dans le shader à partir de la position (monde, ou locale pour les objets mobiles) :
// pas d'UV nécessaires, rien ne s'étire sur les blocs mis à l'échelle, aucune image à charger.
// Chaque mode donne une teinte (txC), un écart de rugosité (txR) et une hauteur de relief (txB, en unités monde).
// réglés chaque image par la météo : sol mouillé (0..1), ombres de nuages (force, défilement)
const TXU = { uWet: { value: 0 }, uCloudSh: { value: 0 }, uCloudOff: { value: new THREE.Vector2() } };
const TX_COMMON = `
uniform float uWet;
uniform float uCloudSh;
uniform vec2 uCloudOff;
varying vec3 vTxP;
varying float vTxS;
float txH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float txN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(txH(i), txH(i + vec3(1, 0, 0)), f.x), mix(txH(i + vec3(0, 1, 0)), txH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(txH(i + vec3(0, 0, 1)), txH(i + vec3(1, 0, 1)), f.x), mix(txH(i + vec3(0, 1, 1)), txH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float txF(vec3 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++) { s += a * txN(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
// joint fin autour de chaque entier de x (anticrénelé, s'efface quand il devient plus fin qu'un pixel)
float txLine(float x, float w) { float fw = fwidth(x); float d = abs(fract(x + 0.5) - 0.5); return (1.0 - smoothstep(w, w + fw, d)) * (1.0 - smoothstep(0.25, 0.6, fw)); }
vec3 txPerturb(vec3 sp, vec3 sn, vec2 dH, float fd) {
  vec3 sx = normalize(dFdx(sp)), sy = normalize(dFdy(sp));
  vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd;
  return normalize(abs(det) * sn - sign(det) * (dH.x * r1 + dH.y * r2));
}`;
const TX_MODES = {
  // immeubles et décor : briques sur les grandes façades, crépi partout, gravier sur les toits, coulures
  wall: `
    float vert = 1.0 - abs(txNw.y);
    vec2 hz = normalize(vec2(-txNw.z, txNw.x) + 1e-5);
    float u = dot(vTxP.xz, hz);
    float row = vTxP.y / 0.6, rowI = floor(row), col = u / 1.6 + 0.5 * mod(rowI, 2.0);
    float bk = smoothstep(1.5, 2.5, vTxS) * vert;
    float seam = max(txLine(row, 0.06), txLine(col, 0.03));
    float brick = txH(vec3(floor(col), rowI, floor(dot(vTxP.xz, txNw.xz) * 0.5)));
    float grain = txN(vTxP * 9.0), big = txF(vTxP * 0.12), streak = txN(vec3(u * 2.2, vTxP.y * 0.12, 0.0));
    float top = smoothstep(0.6, 0.9, abs(txNw.y)), grav = txF(vTxP * 1.6);
    txC *= mix(0.62, 1.05, big);
    txC *= 1.0 + (grain - 0.5) * 0.18 * txFd;
    // crasse urbaine : suie en traînées verticales, taches d'humidité, salissures en bas des murs
    float soot = txN(vec3(u * 0.9, vTxP.y * 0.05, 7.0)), damp = txF(vTxP * 0.35 + 3.0);
    txC *= 1.0 - 0.38 * smoothstep(0.45, 0.9, soot) * vert;
    txC *= mix(1.0, 0.7, smoothstep(0.55, 0.8, damp) * vert);
    txC *= mix(0.72, 1.0, smoothstep(0.0, 4.0, fract(vTxP.y / 300.0) * 300.0 - txF(vTxP * 0.2) * 3.0) * vert + (1.0 - vert));
    txC *= mix(1.0, mix(0.8, 1.1, brick), bk);
    txC *= 1.0 - 0.38 * seam * bk;
    txC *= 1.0 - 0.42 * smoothstep(0.45, 0.85, streak) * vert;
    txC *= mix(1.0, mix(0.72, 1.1, grav), top);
    txR = (grain - 0.5) * 0.16 + 0.12 * seam * bk;
    txB = (grain * 0.006 + grav * 0.03 * top - seam * bk * 0.03) * txFd;`,
  // voitures, personnages, objets mobiles : plastique légèrement granuleux, peau d'orange, rayures douces
  plastic: `
    float g = txN(vTxP * 28.0), s = txF(vTxP * 3.0);
    txC *= (1.0 + (g - 0.5) * 0.05) * mix(0.93, 1.03, s);
    txR = (g - 0.5) * 0.08 + (s - 0.5) * 0.1;
    txB = g * 0.0015 * txFd;`,
  // relief : herbe, terre, sable — grandes taches, touffes, brins
  ground: `
    float big = txF(vTxP * 0.05), mid = txF(vTxP * 0.35), fine = txN(vTxP * 6.0), blade = txH(floor(vTxP * 22.0));
    txC *= mix(0.74, 1.16, big) * mix(0.8, 1.12, mid);
    txC *= 1.0 + (blade - 0.5) * 0.18 * txFd + (fine - 0.5) * 0.22;
    txR = (fine - 0.5) * 0.1;
    txB = (mid * 0.06 + fine * 0.015) * txFd;`,
  // chaussée : granulats, taches d'huile, rapiéçages, fissures
  asphalt: `
    float sp = txH(floor(vTxP * 10.0)), ag = txN(vTxP * 2.5), st = txF(vTxP * 0.08), pt = txF(vTxP * 0.6);
    float cr = 1.0 - abs(2.0 * txN(vec3(vTxP.x * 0.35, 3.1, vTxP.z * 0.35)) - 1.0);
    float crack = smoothstep(0.95, 0.99, cr) * smoothstep(0.45, 0.65, txN(vTxP * 0.07)) * txFd;
    txC *= mix(0.6, 1.02, st);
    txC *= mix(1.0, 0.55, smoothstep(0.62, 0.8, txF(vTxP * 0.22 + 11.0))); // taches d'huile
    txC *= 1.0 + (sp - 0.5) * 0.24 * txFd + (ag - 0.5) * 0.16;
    txC *= 1.0 - 0.45 * crack;
    txC *= mix(1.0, 0.84, smoothstep(0.55, 0.72, pt));
    txR = (sp - 0.5) * 0.12 - 0.15 * smoothstep(0.6, 0.8, st);
    txB = (pt * 0.012 - crack * 0.02) * txFd;`,
  // trottoirs : béton granuleux et salissures
  paving: `
    float g = txN(vTxP * 7.0), st = txF(vTxP * 0.15), sp = txH(floor(vTxP * 16.0));
    txC *= mix(0.55, 1.0, st) * (1.0 + (g - 0.5) * 0.22) * (1.0 + (sp - 0.5) * 0.1 * txFd);
    txC *= mix(1.0, 0.5, smoothstep(0.66, 0.82, txF(vTxP * 0.4 + 5.0)));
    txC *= 1.0 - 0.35 * step(0.985, txH(floor(vTxP * 5.0))) * txFd; // vieux chewing-gums
    txR = (g - 0.5) * 0.1;
    txB = g * 0.008 * txFd;`,
  // troncs : fibres verticales de l'écorce
  bark: `
    float b = txN(vec3(vTxP.x * 7.0, vTxP.y * 0.9, vTxP.z * 7.0)), k = txN(vTxP * 3.0);
    txC *= mix(0.68, 1.1, b) * mix(0.9, 1.05, k);
    txR = 0.1;
    txB = b * 0.035 * txFd;`,
  // feuillage : marbrures et petites feuilles
  leaf: `
    float m = txN(vTxP * 2.5), f = txH(floor(vTxP * 12.0)), b = txN(vTxP * 5.0);
    txC *= mix(0.72, 1.18, m) * (1.0 + (f - 0.5) * 0.2 * txFd);
    txB = b * 0.03 * txFd;`,
  // vitres : reflets irréguliers et traces
  glass: `
    float s = txF(vTxP * 0.3), d = txN(vTxP * 2.0);
    txC *= mix(0.85, 1.1, s);
    txR = (d - 0.5) * 0.16;`,
};
const TX_LOCAL = { plastic: true };
function texturize(m, mode) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m), local = !!TX_LOCAL[mode];
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    Object.assign(sh.uniforms, TXU);
    sh.vertexShader = 'varying vec3 vTxP;\nvarying float vTxS;\n' + sh.vertexShader.replace('#include <project_vertex>', `{
        vec4 txWp = vec4(transformed, 1.0);
        vTxS = 1.0;
        #ifdef USE_INSTANCING
          vTxS = length(instanceMatrix[1].xyz);
          ${local ? '' : 'txWp = instanceMatrix * txWp;'}
        #endif
        vTxP = ${local ? 'txWp.xyz' : '(modelMatrix * txWp).xyz'};
      }
      #include <project_vertex>`);
    sh.fragmentShader = TX_COMMON + '\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 txC = vec3(1.0); float txR = 0.0, txB = 0.0;
        vec3 txNw = normalize(cross(dFdx(vTxP), dFdy(vTxP)));
        float txFd = 1.0 - smoothstep(60.0, 240.0, length(vViewPosition));
        { ${TX_MODES[mode]} }
        diffuseColor.rgb *= txC;
        ${local ? `float txWetM = smoothstep(0.5, 0.9, abs(txNw.y)) * 0.6;
        diffuseColor.rgb *= 1.0 - 0.1 * uWet * txWetM;` : `
        // flaques : surtout sur les faces horizontales, par plaques ; ombres de nuages qui défilent
        float txWetM = smoothstep(0.5, 0.9, abs(txNw.y)) * (0.45 + 0.55 * smoothstep(0.35, 0.6, txF(vTxP * 0.12)));
        float txCs = smoothstep(0.42, 0.72, txF(vec3(vTxP.xz * 0.009 + uCloudOff, 0.5)));
        diffuseColor.rgb *= (1.0 - 0.3 * uWet * txWetM) * (1.0 - uCloudSh * txCs);`}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + txR, 0.04, 1.0);\n roughnessFactor = mix(roughnessFactor, 0.07, uWet * txWetM * 0.85);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = txPerturb(-vViewPosition, normal, vec2(dFdx(txB), dFdy(txB)), faceDirection);');
  };
  m.customProgramCacheKey = () => prevKey() + '|tx-' + mode;
  return m;
}

/* ---------------------------- MATERIALS --------------------------- */
const matCache = new Map();
function mat(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!matCache.has(key)) matCache.set(key, texturize(new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0, ...extra }), 'plastic'));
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
// Le décor est décrit dans le « plan » (grille régulière), puis plaqué sur le monde par une
// transformation affine locale (AFF) : rues courbes, quartiers orientés, relief.
const _dm = new THREE.Object3D(); _dm.rotation.order = 'YXZ';
const _F = new THREE.Matrix4(), _M = new THREE.Matrix4();
const _colCache = new Map();
const colOf = c => { let v = _colCache.get(c); if (!v) { v = new THREE.Color(c); _colCache.set(c, v); } return v; };
let AFF = null; // null = transformation locale à chaque objet, posé sur le relief
const affMatrix = (A, m) => m.set(A.a, 0, A.b, A.tx, 0, 1, 0, A.hy, A.c, 0, A.d, A.tz, 0, 0, 0, 1);
class Batch {
  constructor(geo, material, cast = true) { this.geo = geo; this.mat = material; this.m = []; this.c = []; this.cast = cast; }
  add(x, y, z, sx, sy, sz, color, ry = 0, rx = 0, rz = 0) {
    if (CLIP && !inClip(x, z)) return;
    _dm.position.set(x, y, z); _dm.scale.set(sx, sy, sz); _dm.rotation.set(rx, ry, rz); _dm.updateMatrix();
    _M.multiplyMatrices(affMatrix(AFF || affAt(x, z, true), _F), _dm.matrix);
    const e = _M.elements; for (let k = 0; k < 16; k++) this.m.push(e[k]);
    this.c.push(color);
  }
  build(list) {
    const n = this.c.length; if (!n) return;
    const m = new THREE.InstancedMesh(this.geo, this.mat, n);
    m.instanceMatrix.array.set(this.m);
    for (let i = 0; i < n; i++) m.setColorAt(i, colOf(this.c[i]));
    m.castShadow = this.cast; m.receiveShadow = true; m.computeBoundingSphere();
    scene.add(m); list.push(m);
  }
}
const G_BOX = new THREE.BoxGeometry(1, 1, 1), G_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
const M_SOLID = texturize(new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.78 }), 'wall');
const M_BARK = texturize(new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.85 }), 'bark');
const M_GLASSI = texturize(new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.25, metalness: 0.1 }), 'glass');
const M_LITI = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.3, emissive: '#ffe0a0', emissiveIntensity: 0.35 });
let B_BOX, B_CYL, B_CYLG, B_GLASS, B_LIT;
function newBatches() { B_BOX = new Batch(G_BOX, M_SOLID); B_CYL = new Batch(G_CYL, M_SOLID); B_CYLG = new Batch(G_CYL, M_GLASSI); B_GLASS = new Batch(G_BOX, M_GLASSI, false); B_LIT = new Batch(G_BOX, M_LITI, false); newVegBatches(); }
const box = (cx, y0, cz, w, h, d, color, ry = 0, rx = 0, rz = 0) => B_BOX.add(cx, y0 + h / 2, cz, w, h, d, color, ry, rx, rz);
const cylI = (x, y0, z, r, h, color) => B_CYL.add(x, y0 + h / 2, z, r * 2, h, r * 2, color);
const cylG = (x, y0, z, r, h, color) => B_CYLG.add(x, y0 + h / 2, z, r * 2, h, r * 2, color);
/* ------------------------- VÉGÉTATION ANIMÉE ------------------------ */
// feuillage, palmes et herbes ondulent au vent (déformation dans le shader, rien à recalculer côté CPU)
const WIND = { uTime: { value: 0 }, uWind: { value: 1 } };
const WIND_GLSL = {
  leaf: `float k = transformed.y + 0.5;
      transformed.x += (sin(uTime * 1.6 + ph) * 0.06 * k * gust + sin(uTime * 5.3 + ph * 3.0 + position.x * 4.0) * 0.015) * uWind;
      transformed.z += (cos(uTime * 1.3 + ph * 1.3) * 0.05 * k * gust + cos(uTime * 4.7 + ph * 2.0 + position.z * 4.0) * 0.012) * uWind;`,
  frond: `float k = transformed.z;
      transformed.y += sin(uTime * 2.1 + ph + position.x * 3.0) * 0.09 * k * k * gust * uWind;
      transformed.x += sin(uTime * 1.4 + ph * 1.7) * 0.07 * k * gust * uWind;`,
  tuft: `float k = transformed.y * transformed.y;
      transformed.x += sin(uTime * 2.3 + ph + position.z * 2.0) * 0.22 * k * gust * uWind;
      transformed.z += cos(uTime * 1.9 + ph + position.x * 2.0) * 0.14 * k * gust * uWind;`,
};
function windMat(params, mode) {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = WIND.uTime; sh.uniforms.uWind = WIND.uWind;
    sh.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float ph = ip.x * 0.071 + ip.z * 0.053;
      float gust = 0.55 + 0.45 * sin(uTime * 0.37 + ip.x * 0.004 + ip.z * 0.003);
      ${WIND_GLSL[mode]}`);
    if (m.userData.onCompile) m.userData.onCompile(sh);
  };
  m.customProgramCacheKey = () => 'wind-' + mode;
  return m;
}
// palme : bande effilée, pliée en V, qui retombe vers le bout (base à l'origine, longueur 1 sur +z)
const G_FROND = (() => {
  const P = [], I = [], n = 10;
  for (let k = 0; k <= n; k++) {
    const t = k / n, w = 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.02)), 0.6) + 0.012, y = -0.55 * t * t;
    P.push(-w, y - w * 0.35, t, 0, y, t, w, y - w * 0.35, t);
  }
  for (let k = 0; k < n; k++) { const a = k * 3; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
})();
// touffe d'herbe : 7 brins fins qui s'écartent (base à l'origine, hauteur ~1)
const G_TUFT = (() => {
  const P = [];
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2 + k * 0.4, lx = Math.sin(a) * 0.38, lz = Math.cos(a) * 0.38, ox = Math.cos(a) * 0.07, oz = -Math.sin(a) * 0.07, h = 0.65 + (k % 3) * 0.17;
    P.push(-ox, 0, -oz, ox, 0, oz, lx, h, lz);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
})();
const G_LEAF = new THREE.IcosahedronGeometry(0.5, 0), G_CONE = new THREE.ConeGeometry(0.5, 1, 8), G_TRUNK = new THREE.CylinderGeometry(0.32, 0.5, 1, 7);
const M_LEAF = texturize(windMat({ color: '#fff', roughness: 0.85, flatShading: true }, 'leaf'), 'leaf');
const M_FROND = texturize(windMat({ color: '#fff', roughness: 0.7, side: THREE.DoubleSide }, 'frond'), 'leaf');
const M_TUFT = texturize(windMat({ color: '#fff', roughness: 0.9, side: THREE.DoubleSide }, 'tuft'), 'leaf');
let B_LEAF, B_CONE, B_TRUNK, B_FROND, B_TUFT;
function newVegBatches() { B_LEAF = new Batch(G_LEAF, M_LEAF); B_CONE = new Batch(G_CONE, M_LEAF); B_TRUNK = new Batch(G_TRUNK, M_BARK); B_FROND = new Batch(G_FROND, M_FROND); B_TUFT = new Batch(G_TUFT, M_TUFT, false); }
const LEAF_GREENS = ['#2f7533', '#3c8636', '#4a923c', '#2a6a30', '#58993f', '#3f7d26', '#66903a'];

/* ---------------------------- OBSTACLES --------------------------- */
const OG = 25, obsGrid = new Map();
let curObs = null;
function addObstacle(x0, z0, x1, z1) {
  if (CLIP && !inClip((x0 + x1) / 2, (z0 + z1) / 2)) return;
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
/* ---------------------- RELIEF, CÔTES & DÉFORMATION ---------------------- */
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
function fbm(x, y, s, o = 4) {
  let a = 1, t = 0, n = 0;
  for (let k = 0; k < o; k++) { t += vnoise(x, y, s + k * 17) * a; n += a; x *= 2.07; y *= 2.07; a *= 0.5; }
  return t / n;
}
const smooth01 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// La grille régulière du « plan » est tordue par un champ tourbillonnaire (qui conserve
// les surfaces) : les rues deviennent courbes et chaque quartier a sa propre orientation.
const WAVES = [], WARP = false; // déformation désactivée : elle cisaillait bâtiments et routes
{
  const r = mulberry(91823); if (WARP)
  for (const [L, g] of [[3400, 0.17], [2700, 0.15], [2100, 0.12], [1000, 0.07], [760, 0.06], [560, 0.05]]) {
    const k = 2 * Math.PI / L, a = r() * Math.PI * 2;
    WAVES.push({ kx: Math.cos(a) * k, kz: Math.sin(a) * k, A: g / (k * k), ph: r() * 6.283 });
  }
}
function warpA(u, v) {
  let x = u, z = v;
  for (const w of WAVES) { const c = Math.cos(w.kx * u + w.kz * v + w.ph) * w.A; x += c * w.kz; z -= c * w.kx; }
  return [x, z];
}
function rotAt(u, v) { // rotation locale du plan vers le monde (même sens que rotation.y)
  let a = 1, b = 0, c = 0, d = 1;
  for (const w of WAVES) { const s = Math.sin(w.kx * u + w.kz * v + w.ph) * w.A; a -= s * w.kx * w.kz; b -= s * w.kz * w.kz; c += s * w.kx * w.kx; d += s * w.kx * w.kz; }
  return Math.atan2(b - c, a + d);
}
const NN = N + 1, LAT = new Float32Array(NN * NN * 2);
function buildLattice() {
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const [x, z] = warpA(i * CELL, j * CELL), k = (i * NN + j) * 2; LAT[k] = x; LAT[k + 1] = z; }
}
// plan -> monde : interpolation bilinéaire du treillis déformé (les rues restent droites entre deux carrefours)
function W2(u, v) {
  const fi = u / CELL, fj = v / CELL, i = clamp(Math.floor(fi), 0, N - 1), j = clamp(Math.floor(fj), 0, N - 1), s = fi - i, t = fj - j;
  const k = (i * NN + j) * 2, k1 = k + NN * 2, a = (1 - s) * (1 - t), b = s * (1 - t), c = (1 - s) * t, d = s * t;
  return [LAT[k] * a + LAT[k1] * b + LAT[k + 2] * c + LAT[k1 + 2] * d, LAT[k + 1] * a + LAT[k1 + 1] * b + LAT[k + 3] * c + LAT[k1 + 3] * d];
}
function jacAt(u, v) {
  const fi = u / CELL, fj = v / CELL, i = clamp(Math.floor(fi), 0, N - 1), j = clamp(Math.floor(fj), 0, N - 1), s = fi - i, t = fj - j;
  const k = (i * NN + j) * 2, k1 = k + NN * 2;
  return [((LAT[k1] - LAT[k]) * (1 - t) + (LAT[k1 + 2] - LAT[k + 2]) * t) / CELL, ((LAT[k + 2] - LAT[k]) * (1 - s) + (LAT[k1 + 2] - LAT[k1]) * s) / CELL,
    ((LAT[k1 + 1] - LAT[k + 1]) * (1 - t) + (LAT[k1 + 3] - LAT[k + 3]) * t) / CELL, ((LAT[k + 3] - LAT[k + 1]) * (1 - s) + (LAT[k1 + 3] - LAT[k1 + 1]) * s) / CELL];
}
function affAt(u, v, ground) {
  const [a, b, c, d] = jacAt(u, v), [x, z] = W2(u, v);
  return { a, b, c, d, tx: x - a * u - b * v, tz: z - c * u - d * v, hy: ground ? terrainH(u, v) : 0 };
}
function cellAff(i, j, hy = 0) { const A = affAt((i + 0.5) * CELL, (j + 0.5) * CELL, false); A.hy = hy; return A; }
function W2inv(x, z) { // monde -> plan (Newton)
  let u = x, v = z;
  for (let it = 0; it < 10; it++) {
    const [wx, wz] = W2(u, v), [a, b, c, d] = jacAt(u, v), det = a * d - b * c, ex = x - wx, ez = z - wz;
    u += (d * ex - b * ez) / det; v += (-c * ex + a * ez) / det;
    if (Math.abs(ex) + Math.abs(ez) < 0.01) break;
  }
  return [u, v];
}

// Péninsule tropicale : continent au nord, golfe à l'ouest, océan à l'est derrière une île-barrière,
// grand lac et rivière, marais au sud, chapelet d'îles (les Cayes) relié par de longs ponts.
const eastX = v => 8300 - 350 * smooth01((v - 5500) / 3000) + 300 * (fbm(3.3, v / 1100, 3, 3) - 0.5);
const westX = v => (v < 3000 ? lerp(-900, 2200, smooth01((v - 1900) / 1100)) : lerp(2200, 3900, smooth01((v - 3000) / 5600))) + 420 * (fbm(7.7, v / 900, 5, 3) - 0.5);
const tipV = u => 8750 - 0.00045 * (u - 6300) ** 2;
// découpe fine de la côte : bruit déformé (caps, criques, anses)
function coastNoise(u, v) {
  const wu = u + 380 * (vnoise(u / 900, v / 900, 81) - 0.5), wv = v + 380 * (vnoise(u / 900, v / 900, 83) - 0.5);
  return 300 * (fbm(wu / 620, wv / 620, 11, 4) - 0.5);
}
// baie intérieure de Port-Azur (ouverte sur la lagune) et ses îles artificielles
const bayF = (u, v) => 1 - Math.hypot((u - 7900) / 430, (v - 5000) / 720) + 0.1 * (vnoise(u / 160, v / 160, 29) - 0.5);
const BAY_ISL = [[7760, 4720, 85, 190], [7850, 5270, 80, 135], [8070, 4990, 60, 105]];
function bayIslF(u, v) {
  let m = -1e4;
  for (const [cx, cz, hx, hz] of BAY_ISL) { const qx = Math.abs(u - cx) - hx + 25, qz = Math.abs(v - cz) - hz + 25; m = Math.max(m, 25 - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0)); }
  return m;
}
function mainF(u, v) {
  const m = Math.min(u - westX(v), eastX(v) - u, tipV(u) - v) + coastNoise(u, v);
  if (u < 7300 || u > 8500 || v < 4100 || v > 5900) return m;
  return Math.min(m, -bayF(u, v) * 320);
}
// presqu'îles en crochet : [u, v, rayon] le long d'une ligne
const SPITS = [
  [[8200, 1700, 120], [8550, 1350, 95], [8720, 950, 75], [8650, 560, 55]],
  [[2300, 3300, 120], [1900, 3500, 90], [1600, 3850, 70], [1550, 4250, 50]],
  [[7700, 7900, 120], [8150, 7950, 90], [8450, 7750, 70], [8600, 7400, 50]],
  [[3600, 6600, 110], [3300, 7000, 85], [3100, 7500, 65], [3050, 7900, 45]],
];
function spitF(u, v) {
  let m = -1e4;
  for (const S of SPITS) for (let k = 0; k < S.length - 1; k++) {
    const [ax, az, ar] = S[k], [bx, bz, br] = S[k + 1];
    if (u < Math.min(ax, bx) - 200 || u > Math.max(ax, bx) + 200 || v < Math.min(az, bz) - 200 || v > Math.max(az, bz) + 200) continue;
    const t = clamp(((u - ax) * (bx - ax) + (v - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
    m = Math.max(m, lerp(ar, br, t) - Math.hypot(u - ax - t * (bx - ax), v - az - t * (bz - az)));
  }
  return m > -1e4 ? m + 60 * (vnoise(u / 120, v / 120, 19) - 0.5) : m;
}
// îlots et bancs de sable au large
function offshoreF(u, v, L) {
  if (L > -220 || L < -1800) return -1e4;
  const band = smooth01((-L - 220) / 260) * smooth01((1800 + L) / 500);
  return (fbm(u / 420, v / 420, 99, 3) - 0.66) * 900 * band;
}
const BAR_V0 = 2900, BAR_V1 = 6900;
const barX = v => eastX(v) + 520 + 70 * Math.sin(v / 700);
function barrierF(u, v) {
  if (v < BAR_V0 - 300 || v > BAR_V1 + 300) return -1e4;
  const w = 190 + 60 * (vnoise(v / 500, 1.5, 13) - 0.5), inlet = (v % 1400) > 690 && (v % 1400) < 760 ? -260 : 0;
  return Math.min(w - Math.abs(u - barX(v)), v - BAR_V0, BAR_V1 - v) + inlet;
}
const ISLETS = [[5950, 9280, 260], [5330, 9310, 300], [4760, 9290, 220], [4250, 9320, 360], [3640, 9290, 240], [3080, 9320, 280], [2540, 9300, 210], [1980, 9330, 300], [1420, 9300, 230]];
function keysF(u, v) {
  if (v < 8800) return -1e4;
  let m = -1e4;
  for (const [a, b, r] of ISLETS) m = Math.max(m, r * (0.88 + 0.24 * vnoise(u / 90, v / 90, 17)) - Math.hypot(u - a, (v - b) * 1.15));
  return m;
}
function landF(u, v) {
  const m = mainF(u, v), s = Math.max(m, barrierF(u, v), keysF(u, v), spitF(u, v));
  if (s > -220) return u > 7400 && u < 8300 && v > 4400 && v < 5600 ? Math.max(s, bayIslF(u, v)) : s;
  return Math.max(s, offshoreF(u, v, s));
}
const LAKES = [[5200, 3700, 850, 560], [3500, 1450, 300, 230], [7000, 2650, 260, 320], [4300, 5000, 380, 260], [6750, 6550, 220, 170]];
function lakeF(u, v) {
  let m = -9;
  for (const [a, b, rx, rz] of LAKES) { const d = Math.hypot((u - a) / rx, (v - b) / rz); if (d < 1.6) m = Math.max(m, 1 - d); }
  return m > -9 ? m + 0.12 * (vnoise(u / 160, v / 160, 23) - 0.5) : m;
}
// rivières sinueuses : u = f(v) (ax 'v') ou v = f(u) (ax 'u')
const RIVERS = [
  { name: 'Rivière Claire', ax: 'v', a0: -300, a1: 3550, f: v => 4850 + 300 * Math.sin(v / 800 + 1) + 90 * Math.sin(v / 260), w: 30 },
  { name: 'Rivière des Hérons', ax: 'v', a0: 4000, a1: 6400, f: v => 5300 + 280 * Math.sin(v / 600) + 80 * Math.sin(v / 210 + 1), w: 26 },
  { name: 'Ruisseau des Pins', ax: 'v', a0: 1500, a1: 3350, f: v => 3500 - (v - 1500) * 0.7 + 160 * Math.sin(v / 330), w: 18 },
  { name: 'Rivière du Cap', ax: 'u', a0: 7150, a1: 8600, f: u => 2650 + 220 * Math.sin(u / 380) + 70 * Math.sin(u / 150), w: 20 },
  { name: "Rivière d'Azur", ax: 'u', a0: 4500, a1: 7700, f: u => 5000 + 160 * Math.sin(u / 310) + 60 * Math.sin(u / 120 + 2), w: 22 },
];
function riverAt(u, v) { // distance à la berge la plus proche (négatif = dans l'eau) et rivière
  let m = 1e9, best = null;
  for (const R of RIVERS) {
    const a = R.ax === 'v' ? v : u, x = R.ax === 'v' ? u : v;
    if (a < R.a0 || a > R.a1) continue;
    const c = R.f(a); if (Math.abs(x - c) > 400) continue;
    const df = (R.f(a + 1) - R.f(a - 1)) / 2, e = Math.abs(x - c) / Math.sqrt(1 + df * df) - R.w;
    if (e < m) { m = e; best = R; }
  }
  return [m, best];
}
const riverEdge = (u, v) => riverAt(u, v)[0];
const riverU = v => RIVERS[0].f(v);
// canaux résidentiels de Port-Azur (à la place d'une rue sur quatre)
function canalAt(u, v) {
  if (u < 6100 || u > 7050 || v < 4050 || v > 5850) return false;
  const j = Math.round(v / CELL); return j % 4 === 2 && Math.abs(v - j * CELL) < 6.5;
}
const hillM = (u, v) => smooth01((2500 - v) / 1400) * smooth01((4300 - u) / 1800);
const CITIES = [
  { name: 'Port-Azur', u: 7350, v: 4700, rx: 1250, rz: 2100 },
  { name: 'Port-Azur', u: 8800, v: 4800, rx: 420, rz: 2050 },
  { name: 'Baie-Dorée', u: 3000, v: 3500, rx: 950, rz: 800 },
  { name: 'Pinède', u: 1500, v: 1100, rx: 650, rz: 500 },
  { name: 'Lac-Clair', u: 5300, v: 2600, rx: 700, rz: 420 },
  { name: 'Fort-Palmier', u: 7500, v: 1300, rx: 750, rz: 600 },
  { name: 'Port-Mangrove', u: 7000, v: 7500, rx: 520, rz: 450 },
  { name: 'Cayes-du-Sud', u: 4300, v: 9330, rx: 300, rz: 260 },
];
function cityMask(u, v) {
  let m = 0;
  for (const c of CITIES) { const d = Math.hypot((u - c.u) / c.rx, (v - c.v) / c.rz); if (d < 1) m = Math.max(m, 1 - d); }
  return m;
}
const nearestCity = (u, v) => CITIES.reduce((a, c) => Math.hypot(u - c.u, v - c.v) < Math.hypot(u - a.u, v - a.v) ? c : a);
const marshM = (u, v) => smooth01((v - 5900) / 600) * smooth01((u - 3500) / 400) * smooth01((7700 - u) / 400) * (1 - smooth01(cityMask(u, v) * 3));
const isFarm = (u, v) => v < 5600 && hillM(u, v) < 0.3 && fbm(u / 1100, v / 1100, 63, 2) > 0.47;
function terrainH(u, v) {
  const L = landF(u, v);
  if (L < -170) return Math.max(-40, WATER_Y - 0.35 + L * 0.035);
  let h = 1.4 + 3.6 * fbm(u / 1600, v / 1600, 31, 2);
  const hm = hillM(u, v);
  if (hm > 0) { const rg = 1 - Math.abs(2 * fbm(u / 700, v / 700, 41, 3) - 1); h += hm * hm * (10 + 55 * rg * rg) + hm * 6 * fbm(u / 160, v / 160, 47, 2); }
  if (v > 5300) {
    const m = marshM(u, v);
    if (m > 0) {
      h = lerp(h, WATER_Y + 0.6 + 0.9 * fbm(u / 260, v / 260, 53, 2), m);
      const thr = 0.64 - 0.07 * smooth01((420 - L) / 420); // plus d'eau vers la côte : delta
      const p = fbm(u / 420, v / 420, 77, 3); if (p > thr) h = lerp(h, WATER_Y - 1.2, smooth01((p - thr) / 0.04) * m);
      const ch = Math.abs(fbm(u / 650, v / 650, 88, 3) - 0.5); // chenaux sinueux
      if (ch < 0.022) h = lerp(h, WATER_Y - 1.5, smooth01((0.022 - ch) / 0.009) * m);
    }
  }
  const lk = lakeF(u, v); if (lk > -0.25) h = lerp(h, WATER_Y - 3, smooth01((lk + 0.1) / 0.16));
  if (L < 150) h = L > 0 ? lerp(WATER_Y - 0.35, h, smooth01(L / 150)) : Math.max(-40, WATER_Y - 0.35 + L * 0.035);
  const e = riverEdge(u, v); if (e < 45) h = lerp(WATER_Y - 2.8, h, smooth01((e + 8) / 53));
  if (canalAt(u, v)) h = Math.min(h, WATER_Y - 2);
  return h;
}

/* ------------------------------ MONDE ----------------------------- */
const K_WATER = 0, K_WILD = 1, K_BEACH = 2, K_URBAN = 3;
const DKINDS = {
  down: { col: '#a9b6c9' }, brick: { col: '#d08a78' }, resi: { col: '#e8d9a6' },
  indus: { col: '#9a9a9a' }, mixed: { col: '#c6b3cf' }, resort: { col: '#f4b3c8' },
};
// quartiers : [type, nom, u, v]
const DISTRICT_SEEDS = [
  ['down', "Centre d'Azur", 7650, 4500], ['down', 'Les Flèches', 7700, 5150], ['mixed', 'Les Arcades', 7200, 4000], ['brick', 'Vieille-Ville', 7000, 4800],
  ['resort', 'Plage-Lumière', 8800, 4300], ['resort', 'Promenade Néon', 8800, 5300], ['resort', 'Sable-Rose', 8750, 3450], ['resort', 'Pointe-Corail', 8780, 6300],
  ['indus', 'Les Docks', 7650, 6200], ['indus', 'Port-Marchand', 7100, 6450], ['resi', 'Les Palmiers', 6500, 4400], ['resi', 'Jardins-Tropicaux', 6600, 5450],
  ['mixed', 'Petit-Marché', 7300, 3300], ['resi', 'Bel-Horizon', 7000, 2900], ['brick', 'Baie-Dorée', 3100, 3450], ['indus', 'Quai des Pêcheurs', 2500, 3250],
  ['resi', 'Les Hauts-de-Baie', 3450, 2950], ['mixed', 'Rive-Ouest', 3250, 4000], ['resi', 'Pinède', 1500, 1100], ['mixed', 'Lac-Clair', 5250, 2600],
  ['resi', 'Rive-Nord', 5850, 2450], ['mixed', 'Fort-Palmier', 7500, 1300], ['resi', 'Les Orangers', 7000, 1050], ['resi', 'Port-Mangrove', 7000, 7500],
  ['resort', 'Cayes-du-Sud', 4300, 9330],
];
const DISTRICTS = [];
const TYPES = ['tenement', 'quad', 'shops', 'court', 'park', 'parking', 'glass', 'brickTower', 'plaza', 'houses', 'villa', 'playground', 'warehouse', 'containers', 'factory', 'beach', 'hospital', 'police', 'garage',
  'roundTower', 'terraceTower', 'hotel', 'wild', 'water', 'lm'];
const TI = Object.fromEntries(TYPES.map((t, k) => [t, k]));
const bType = new Uint8Array(N * N), bDist = new Uint8Array(N * N), bKind = new Uint8Array(N * N), bH = new Float32Array(N * N), bLM = new Uint8Array(N * N);
const SPECIALS = { hospital: [], police: [], garage: [] };
const kindAt = (i, j) => i < 0 || j < 0 || i >= N || j >= N ? K_WATER : bKind[i * N + j];
function chooseType(k, r) {
  switch (k) {
    case 'down': return r < 0.26 ? 'glass' : r < 0.42 ? 'roundTower' : r < 0.52 ? 'terraceTower' : r < 0.64 ? 'brickTower' : r < 0.76 ? 'tenement' : r < 0.85 ? 'plaza' : r < 0.93 ? 'shops' : 'parking';
    case 'brick': return r < 0.42 ? 'tenement' : r < 0.6 ? 'quad' : r < 0.71 ? 'shops' : r < 0.78 ? 'court' : r < 0.88 ? 'park' : r < 0.94 ? 'brickTower' : 'parking';
    case 'resi': return r < 0.56 ? 'houses' : r < 0.72 ? 'villa' : r < 0.84 ? 'playground' : r < 0.92 ? 'quad' : 'park';
    case 'indus': return r < 0.38 ? 'warehouse' : r < 0.65 ? 'containers' : r < 0.85 ? 'factory' : 'parking';
    case 'resort': return r < 0.4 ? 'hotel' : r < 0.55 ? 'terraceTower' : r < 0.67 ? 'shops' : r < 0.78 ? 'villa' : r < 0.88 ? 'park' : r < 0.95 ? 'plaza' : 'court';
    default: return r < 0.22 ? 'tenement' : r < 0.38 ? 'quad' : r < 0.5 ? 'shops' : r < 0.57 ? 'glass' : r < 0.63 ? 'roundTower' : r < 0.67 ? 'terraceTower' : r < 0.76 ? 'houses' : r < 0.83 ? 'court' : r < 0.91 ? 'park' : 'parking';
  }
}
const facesOcean = (u, v) => v > BAR_V0 - 300 && v < BAR_V1 + 300 && u > barX(v) - 40 || u > eastX(v) + 100 || v > 8800;
function classify() {
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x0 = i * CELL + HR, z0 = j * CELL + HR, id = i * N + j;
    let mn = 1e9, mx = -1e9, sum = 0;
    for (const [a, b] of [[0, 0], [36, 0], [0, 36], [36, 36], [18, 18]]) { const h = terrainH(x0 + a, z0 + b); mn = Math.min(mn, h); mx = Math.max(mx, h); sum += h; }
    const u = x0 + 18, v = z0 + 18, hc = terrainH(u, v), coast = landF(u, v), cm = cityMask(u, v);
    let k;
    if (hc < WATER_Y + 0.2) k = K_WATER;
    else if (mn < WATER_Y + 0.5) k = coast < 300 && (cm < 0.3 || facesOcean(u, v)) ? K_BEACH : K_WILD;
    else if (coast < 120 && (cm < 0.3 || facesOcean(u, v))) k = K_BEACH;
    else if (mx - mn > 1.3 || mx > 24) k = K_WILD;
    else if (cm > 0.1 + 0.22 * (vnoise(u / 600, v / 600, 3) - 0.5) && fbm(i / 7, j / 7, 61, 3) < 0.7) k = K_URBAN;
    else k = K_WILD;
    bKind[id] = k; bH[id] = sum / 5;
  }
}
/* ------------------------- LIEUX REMARQUABLES ------------------------ */
const LANDMARKS = [];
const LM_DEFS = [
  { kind: 'wheel', name: 'Grande Roue de la Jetée', u: 8790, v: 4750, w: 2, h: 2, col: '#e7c9a0', icon: '◎' },
  { kind: 'stadium', name: "Stade d'Azur", u: 6900, v: 5850, w: 3, h: 3, col: '#79c26a', icon: '⬭' },
  { kind: 'airport', name: 'Aéroport International', u: 6150, v: 3350, w: 8, h: 3, col: '#a9b0b8', icon: '✈' },
  { kind: 'space', name: 'Base Spatiale du Cap', u: 7950, v: 2250, w: 4, h: 4, col: '#d9dde2', icon: '▲' },
  { kind: 'marina', name: "Marina d'Azur", u: 8170, v: 5600, w: 2, h: 2, col: '#6fc6ee', icon: '⚓' },
  { kind: 'funpark', name: 'Parc des Manèges', u: 5950, v: 4550, w: 3, h: 2, col: '#f6d58c', icon: '★' },
  { kind: 'lighthouse', name: 'Phare des Cayes', u: 1450, v: 9300, w: 1, h: 1, col: '#e8e1d0', icon: '♜' },
];
function placeLandmarks() {
  LANDMARKS.length = 0; bLM.fill(0);
  for (const D of LM_DEFS) {
    const ci = Math.round(D.u / CELL - D.w / 2), cj = Math.round(D.v / CELL - D.h / 2);
    let best = null, bd = 1e9;
    for (let i = ci - 8; i <= ci + 8; i++) for (let j = cj - 8; j <= cj + 8; j++) {
      if (i < 1 || j < 1 || i + D.w >= N || j + D.h >= N) continue;
      let ok = true;
      for (let a = 0; a < D.w && ok; a++) for (let b = 0; b < D.h && ok; b++) { const id = (i + a) * N + j + b; ok = bKind[id] !== K_WATER && !bLM[id] && terrainH((i + a + 0.5) * CELL, (j + b + 0.5) * CELL) > WATER_Y + 0.6; }
      const d = (i - ci) ** 2 + (j - cj) ** 2; if (ok && d < bd) { bd = d; best = [i, j]; }
    }
    if (!best) continue;
    const L = { ...D, i0: best[0], j0: best[1], id: LANDMARKS.length };
    let s = 0; for (let a = 0; a < D.w; a++) for (let b = 0; b < D.h; b++) s += bH[(L.i0 + a) * N + L.j0 + b];
    const H = Math.max(WATER_Y + 1, s / (D.w * D.h));
    for (let a = 0; a < D.w; a++) for (let b = 0; b < D.h; b++) { const id = (L.i0 + a) * N + L.j0 + b; bKind[id] = K_URBAN; bLM[id] = L.id + 1; bH[id] = H; }
    L.x = (L.i0 + D.w / 2) * CELL; L.z = (L.j0 + D.h / 2) * CELL;
    LANDMARKS.push(L);
  }
}
function genDistricts() {
  DISTRICTS.length = 0;
  for (const [k, name, u, v] of DISTRICT_SEEDS) {
    const ci = Math.floor(u / CELL), cj = Math.floor(v / CELL);
    let best = null, bd = 1e9;
    for (let i = Math.max(0, ci - 15); i < Math.min(N, ci + 16); i++) for (let j = Math.max(0, cj - 15); j < Math.min(N, cj + 16); j++) {
      if (bKind[i * N + j] !== K_URBAN || bLM[i * N + j]) continue;
      const d = (i - ci) ** 2 + (j - cj) ** 2; if (d < bd) { bd = d; best = [i, j]; }
    }
    if (best) DISTRICTS.push({ k, name, i: best[0], j: best[1] });
  }
}
function genBlocks() {
  buildLattice(); classify(); placeLandmarks(); genDistricts();
  const D0 = DISTRICTS[0]; START = { i: D0.i, j: D0.j };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const jx = (vnoise(i / 6, j / 6, 5) - 0.5) * 10, jz = (vnoise(i / 6, j / 6, 9) - 0.5) * 10;
    let best = 0, b2 = 1e12;
    for (let k = 0; k < DISTRICTS.length; k++) { const D = DISTRICTS[k], d = (D.i - i - jx) ** 2 + (D.j - j - jz) ** 2; if (d < b2) { b2 = d; best = k; } }
    const id = i * N + j, k = bKind[id]; bDist[id] = best;
    bType[id] = bLM[id] ? TI.lm : k === K_URBAN ? TI[chooseType(DISTRICTS[best].k, rnd2(i, j, 77))] : k === K_BEACH ? TI.beach : k === K_WILD ? TI.wild : TI.water;
  }
  genRoads();
  // hôpitaux, commissariats et garages : un de chaque par carré de 15 × 15 pâtés, sur un pâté desservi
  for (let ti = 0; ti < N; ti += 15) for (let tj = 0; tj < N; tj += 15) {
    for (const [kind, a, b] of [['hospital', 7, 7], ['police', 7, 1], ['garage', 1, 7]]) {
      let best = null, b2 = 1e9;
      for (let i = ti; i < Math.min(N, ti + 15); i++) for (let j = tj; j < Math.min(N, tj + 15); j++) {
        const id = i * N + j; if (bKind[id] !== K_URBAN || bLM[id] || bType[id] >= TI.hospital && bType[id] <= TI.garage || !isSeg(i, j + 1, 0)) continue;
        const d = (i - ti - a) ** 2 + (j - tj - b) ** 2; if (d < b2) { b2 = d; best = [i, j]; }
      }
      if (!best || b2 > 40) continue;
      const [i, j] = best; bType[i * N + j] = TI[kind];
      SPECIALS[kind].push({ x: i * CELL + HR + 18, z: j * CELL + HR + SW + (kind === 'hospital' ? 20 : kind === 'police' ? 22 : 23) });
    }
  }
}
const blockAt = (i, j) => ({ type: TYPES[bType[i * N + j]], i, j, x0: i * CELL + HR, z0: j * CELL + HR, d: bDist[i * N + j] });
function nearestSpecial(kind, x, z) {
  let best = null, bd = 1e12;
  for (const p of SPECIALS[kind]) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
function zoneName(x, z) {
  if (x < 0 || z < 0 || x >= CITY || z >= CITY) return x < 4500 ? "Golfe d'Émeraude" : 'Océan';
  const id = clamp(Math.floor(x / CELL), 0, N - 1) * N + clamp(Math.floor(z / CELL), 0, N - 1), k = bKind[id];
  if (bLM[id]) return LANDMARKS[bLM[id] - 1].name;
  if (k === K_URBAN) return DISTRICTS[bDist[id]].name;
  if (k === K_BEACH) return z > 8800 ? 'Plages des Cayes' : x > eastX(z) + 150 ? 'Plage de la Lumière' : x > 5500 ? "Plage de l'Est" : 'Plage du Golfe';
  if (k === K_WATER) {
    if (lakeF(x, z) > -0.1) return Math.hypot(x - 5200, z - 3700) < 1100 ? 'Grand Lac' : 'Étang';
    { const [e, Rv] = riverAt(x, z); if (Rv && e < 120) return Rv.name; }
    if (canalAt(x, z)) return "Canaux d'Azur";
    if (bayF(x, z) > -0.1 && x > 7300 && x < 8400) return "Baie d'Azur";
    if (z > 8800) return 'Passe des Cayes';
    if (z > BAR_V0 - 200 && z < BAR_V1 + 200 && x > eastX(z) - 100 && x < barX(z)) return "Lagune d'Azur";
    if (marshM(x, z) > 0.3) return 'Marais des Hérons';
    return x < 4500 ? "Golfe d'Émeraude" : 'Océan';
  }
  if (z > 8800) return 'Les Cayes';
  if (marshM(x, z) > 0.3) return 'Marais des Hérons';
  if (hillM(x, z) > 0.3) return 'Collines des Pins';
  { const [e, Rv] = riverAt(x, z); if (Rv && e < 160) return 'Berges de la ' + Rv.name; }
  if (mainF(x, z) < -60 && barrierF(x, z) < 0 && spitF(x, z) < 0) return 'Îlots du Large';
  if (spitF(x, z) > 0 && mainF(x, z) < 0) return "Presqu'île";
  if (isFarm(x, z)) return 'Campagne de ' + nearestCity(x, z).name;
  return 'Environs de ' + nearestCity(x, z).name;
}

/* ------------------------------ ROUTES ----------------------------- */
// segX[i*NN+j] : route du carrefour (i,j) au carrefour (i+1,j) ; segZ[i*N+j] : de (i,j) à (i,j+1)
// 0 = rien, 1 = route, 2 = pont
const segX = new Uint8Array(N * NN), segZ = new Uint8Array(NN * N), BRIDGES = new Map();
const segXAt = (i, j) => i < 0 || j < 0 || i >= N || j > N ? 0 : segX[i * NN + j];
const segZAt = (i, j) => i < 0 || j < 0 || i > N || j >= N ? 0 : segZ[i * N + j];
const nodeRoad = (i, j) => segXAt(i - 1, j) || segXAt(i, j) || segZAt(i, j - 1) || segZAt(i, j);
function nodeRun(i, j) {
  if (segXAt(i - 1, j) === 2) return BRIDGES.get('x' + (i - 1) + ',' + j);
  if (segXAt(i, j) === 2) return BRIDGES.get('x' + i + ',' + j);
  if (segZAt(i, j - 1) === 2) return BRIDGES.get('z' + i + ',' + (j - 1));
  if (segZAt(i, j) === 2) return BRIDGES.get('z' + i + ',' + j);
  return null;
}
function isSeg(ix, iz, di) {
  const d = DIRS[di];
  return d[0] ? segXAt(Math.min(ix, ix + d[0]), iz) > 0 : segZAt(ix, Math.min(iz, iz + d[1])) > 0;
}
function deckY(run, a) { const t = clamp((a - run.a0) / (run.a1 - run.a0), 0, 1); return lerp(run.hA, run.hB, t) + Math.sin(Math.PI * t) * run.hump; }
const HW_X = [40, 100, 186], HW_Z = [50, 120];
function genRoads() {
  const land = new Uint8Array(NN * NN);
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) land[i * NN + j] = terrainH(i * CELL, j * CELL) > WATER_Y + 0.5 ? 1 : 0;
  const wet = [];
  const pr = mulberry(5150);
  for (let i = 0; i < N; i++) for (let j = 0; j <= N; j++) {
    const a = kindAt(i, j - 1), b = kindAt(i, j), ok = land[i * NN + j] && land[(i + 1) * NN + j] && terrainH((i + 0.5) * CELL, j * CELL) > WATER_Y + 0.5;
    let s = (a === K_URBAN || b === K_URBAN) && ok ? 1 : 0;
    // quelques rues supprimées dans les quartiers calmes : îlots plus grands, allées vertes
    if (s && a === K_URBAN && b === K_URBAN && ['resi', 'resort'].includes(DISTRICTS[bDist[i * N + j]].k) && pr() < 0.12) s = 0;
    segX[i * NN + j] = s; if (!ok) wet.push(['x', i, j]);
  }
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) {
    const a = kindAt(i - 1, j), b = kindAt(i, j), ok = land[i * NN + j] && land[i * NN + j + 1] && terrainH(i * CELL, (j + 0.5) * CELL) > WATER_Y + 0.5;
    let s = (a === K_URBAN || b === K_URBAN) && ok ? 1 : 0;
    if (s && a === K_URBAN && b === K_URBAN && ['resi', 'resort'].includes(DISTRICTS[bDist[i * N + j]].k) && pr() < 0.12) s = 0;
    segZ[i * N + j] = s;
  }
  // autoroutes : traversent la campagne, le marais et relient les îles
  for (const j of HW_X) for (let i = 0; i < N; i++) if (land[i * NN + j] && land[(i + 1) * NN + j] && terrainH((i + 0.5) * CELL, j * CELL) > WATER_Y + 0.5) segX[i * NN + j] = 1;
  for (const i of HW_Z) for (let j = 0; j < N; j++) if (land[i * NN + j] && land[i * NN + j + 1] && terrainH(i * CELL, (j + 0.5) * CELL) > WATER_Y + 0.5) segZ[i * N + j] = 1;
  // pas de rues à l'intérieur d'un lieu remarquable
  for (let i = 0; i < N; i++) for (let j = 1; j < N; j++) { const a = bLM[i * N + j - 1]; if (a && a === bLM[i * N + j]) segX[i * NN + j] = 0; }
  for (let i = 1; i < N; i++) for (let j = 0; j < N; j++) { const a = bLM[(i - 1) * N + j]; if (a && a === bLM[i * N + j]) segZ[i * N + j] = 0; }
  const isWet = (ax, i, j) => ax === 'x'
    ? !(land[i * NN + j] && land[(i + 1) * NN + j] && terrainH((i + 0.5) * CELL, j * CELL) > WATER_Y + 0.5)
    : !(land[i * NN + j] && land[i * NN + j + 1] && terrainH(i * CELL, (j + 0.5) * CELL) > WATER_Y + 0.5);
  // ponts : toutes les 4 rues, on franchit l'eau si la route reprend de l'autre côté
  const bridgeLine = (ax, line, get, set, maxRun) => {
    for (let s = 0; s < N - 1; s++) {
      if (get(s) !== 1 || get(s + 1) !== 0 || !isWet(ax, ...(ax === 'x' ? [s + 1, line] : [line, s + 1]))) continue;
      let e = s + 1;
      while (e < N && e - s <= maxRun && get(e) === 0 && isWet(ax, ...(ax === 'x' ? [e, line] : [line, e]))) e++;
      if (e >= N || e - s > maxRun || get(e) !== 1) continue;
      const a0 = (s + 1) * CELL, a1 = e * CELL, P = a => ax === 'x' ? [a, line * CELL] : [line * CELL, a];
      const run = { ax, line: line * CELL, a0, a1, hA: terrainH(...P(a0)) + 0.03, hB: terrainH(...P(a1)) + 0.03, hump: Math.min(4, (a1 - a0) * 0.03) };
      for (let k = s + 1; k < e; k++) { set(k); BRIDGES.set(ax + (ax === 'x' ? k + ',' + line : line + ',' + k), run); }
      s = e - 1;
    }
  };
  // toutes les 4 rues : petits ponts ; toutes les 12 : digues sur la lagune ; autoroutes : longs ponts
  const runMax = (hw, line) => hw ? 18 : line % 12 === 0 ? 9 : 5;
  for (let j = 0; j <= N; j++) { const hw = HW_X.includes(j); if (hw || j % 4 === 0) bridgeLine('x', j, s => segX[s * NN + j], s => { segX[s * NN + j] = 2; }, runMax(hw, j)); }
  for (let i = 0; i <= N; i++) { const hw = HW_Z.includes(i); if (hw || i % 4 === 0) bridgeLine('z', i, s => segZ[i * N + s], s => { segZ[i * N + s] = 2; }, runMax(hw, i)); }
  // on ne garde que le grand réseau connecté (pas de bouts de route isolés)
  const comp = new Int32Array(NN * NN).fill(-1), sizes = [];
  for (let n0 = 0; n0 < NN * NN; n0++) {
    if (comp[n0] >= 0 || !nodeRoad((n0 / NN) | 0, n0 % NN)) continue;
    const id = sizes.length, st = [n0]; comp[n0] = id; let sz = 0;
    while (st.length) {
      const n = st.pop(), i = (n / NN) | 0, j = n % NN; sz++;
      for (let k = 0; k < 4; k++) if (isSeg(i, j, k)) { const m = (i + DIRS[k][0]) * NN + j + DIRS[k][1]; if (comp[m] < 0) { comp[m] = id; st.push(m); } }
    }
    sizes.push(sz);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  for (let i = 0; i < N; i++) for (let j = 0; j <= N; j++) if (segX[i * NN + j] && comp[i * NN + j] !== main) segX[i * NN + j] = 0;
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) if (segZ[i * N + j] && comp[i * NN + j] !== main) segZ[i * N + j] = 0;
  // le départ doit être au bord d'une route du réseau principal
  if (!segZAt(START.i, START.j)) {
    let bd = 1e9, best = START;
    for (let i = 1; i < N; i++) for (let j = 0; j < N; j++) if (bKind[i * N + j] === K_URBAN && segZAt(i, j)) { const d = (i - START.i) ** 2 + (j - START.j) ** 2; if (d < bd) { bd = d; best = { i, j }; } }
    START = best;
  }
  void wet;
}

/* ------------------------------ SOL ------------------------------- */
let _sr = null; // pont trouvé par surfAt
// 0 = terrain naturel, 1 = route, 2 = pont, 3 = pâté (trottoir surélevé)
function surfAt(x, z) {
  const r = surfRaw(x, z); if (r) return r;
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  if (i < 0 || j < 0 || i >= N || j >= N || !bLM[i * N + j]) return 0;
  const L = LANDMARKS[bLM[i * N + j] - 1];
  return x > L.i0 * CELL + HR && x < (L.i0 + L.w) * CELL - HR && z > L.j0 * CELL + HR && z < (L.j0 + L.h) * CELL - HR ? 3 : 0;
}
function surfRaw(x, z) {
  _sr = null;
  const ix = Math.round(x / CELL), iz = Math.round(z / CELL), onV = Math.abs(x - ix * CELL) < HR, onH = Math.abs(z - iz * CELL) < HR;
  if (onV && onH) { _sr = nodeRun(ix, iz); return _sr ? 2 : nodeRoad(ix, iz) ? 1 : 0; }
  if (onH) { const i = Math.floor(x / CELL), s = segXAt(i, iz); if (s === 2) _sr = BRIDGES.get('x' + i + ',' + iz); return s; }
  if (onV) { const j = Math.floor(z / CELL), s = segZAt(ix, j); if (s === 2) _sr = BRIDGES.get('z' + ix + ',' + j); return s; }
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  return i >= 0 && j >= 0 && i < N && j < N && bKind[i * N + j] === K_URBAN ? 3 : 0;
}
function groundY(x, z) {
  const s = surfAt(x, z);
  if (s === 1) return terrainH(x, z) + 0.03;
  if (s === 2) return deckY(_sr, _sr.ax === 'x' ? x : z) + 0.03;
  if (s === 3) return bH[Math.floor(x / CELL) * N + Math.floor(z / CELL)] + CURB;
  const h = terrainH(x, z); return h < WATER_Y - 0.3 ? WATER_Y - 1.2 : h;
}
const inWater = (x, z) => groundY(x, z) < WATER_Y - 0.5;
/* -------------------------- BÂTIMENTS ----------------------------- */
const BRICK = ['#8e4436', '#7a3a2f', '#9a5e52', '#a88a80', '#6e3027', '#5e4434', '#a08e5c', '#b3ab98', '#93664c', '#87554a'];
const PASTEL = ['#8aa69c', '#8ea2b2', '#b8a684', '#b39490', '#9aa888', '#c8c6c0', '#a99aa8', '#bba976', '#93aba3'];
const TOWER_GLASS = ['#3d5a72', '#4c6c7c', '#2f4660', '#4f7270', '#5d7488', '#3f5f78'];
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
// feuillu : tronc effilé + houppier fait de plusieurs touffes facettées de verts différents
function tree(x, z, y0 = CURB, s = 1) {
  const g = pick(LEAF_GREENS, srand), th = (2.2 + srand() * 0.8) * s, lean = (srand() - 0.5) * 0.12, la = srand() * 6.28;
  B_TRUNK.add(x, y0 + th / 2, z, 0.5 * s, th, 0.5 * s, srand() < 0.5 ? '#7a5234' : '#6b4a30', la, lean, 0);
  const tx = x + Math.sin(la) * lean * th, tz = z + Math.cos(la) * lean * th, cy = y0 + th + 0.9 * s;
  const n = 4 + Math.floor(srand() * 3);
  for (let k = 0; k < n; k++) {
    const a = k / n * 6.28 + srand() * 0.8, r = (0.7 + srand() * 0.5) * s, sz = (1.6 + srand() * 0.9) * s;
    B_LEAF.add(tx + Math.sin(a) * r, cy + (srand() - 0.3) * 0.9 * s, tz + Math.cos(a) * r, sz, sz * 0.85, sz, shade(g, 0.86 + srand() * 0.24), srand() * 6.28, srand(), 0);
  }
  const top = (1.7 + srand() * 0.6) * s;
  B_LEAF.add(tx, cy + 1.1 * s, tz, top, top * 0.9, top, shade(g, 1.1), srand() * 6.28, srand(), 0);
  addObstacle(x - 0.3, z - 0.3, x + 0.3, z + 0.3); curRects.push([x - 1.4 * s, z - 1.4 * s, 2.8 * s, 2.8 * s, g]);
}
// palmier : stipe courbé en segments, couronne de palmes retombantes, noix de coco
function palm(x, z, y0 = CURB) {
  const h = 5.5 + srand() * 2.5, a = srand() * 6.28, bend = 0.8 + srand() * 1.6, dx = Math.sin(a), dz = Math.cos(a), n = 6;
  let px = x, pz = z, py = y0;
  for (let k = 0; k < n; k++) {
    const t0 = k / n, t1 = (k + 1) / n, o0 = bend * t0 * t0, o1 = bend * t1 * t1, seg = h / n;
    const tilt = Math.atan2(o1 - o0, seg), r = 0.42 - 0.12 * t0;
    B_TRUNK.add(x + dx * (o0 + o1) / 2, y0 + seg * (k + 0.5), z + dz * (o0 + o1) / 2, r, seg * 1.08, r, k % 2 ? '#a07a52' : '#8c6844', a, tilt, 0);
    px = x + dx * o1; pz = z + dz * o1; py = y0 + seg * (k + 1);
  }
  const nf = 8 + Math.floor(srand() * 3), fg = pick(['#4f9a38', '#5aa640', '#468f34'], srand);
  for (let k = 0; k < nf; k++) {
    const ry = k / nf * 6.28 + srand() * 0.35, L = 3.2 + srand() * 1.1, dry = srand() < 0.15;
    B_FROND.add(px, py + 0.1, pz, 3.4, 3 + srand(), L, dry ? '#a0a24e' : shade(fg, 0.9 + srand() * 0.25), ry, -0.45 + srand() * 0.5, 0);
  }
  for (let k = 0; k < 3; k++) B_LEAF.add(px + Math.sin(k * 2.1) * 0.3, py - 0.25, pz + Math.cos(k * 2.1) * 0.3, 0.38, 0.38, 0.38, '#6b4a26');
  addObstacle(x - 0.3, z - 0.3, x + 0.3, z + 0.3); curRects.push([px - 1.8, pz - 1.8, 3.6, 3.6, fg]);
}
// conifère : tronc + 4 cônes étagés légèrement décalés
function pine(x, z, s = 1) {
  const g = pick(['#2d6e3e', '#336f3a', '#2a6436', '#3c7a44'], srand), H = (6.5 + srand() * 2.5) * s;
  B_TRUNK.add(x, -0.3 + 1.1 * s, z, 0.45 * s, 2.2 * s, 0.45 * s, '#6a4428');
  for (let k = 0; k < 4; k++) {
    const t = k / 4, r = (2.9 - 2.1 * t) * s, hh = H * 0.36;
    B_CONE.add(x + (srand() - 0.5) * 0.2, 1.2 * s + t * H * 0.62 + hh / 2, z + (srand() - 0.5) * 0.2, r, hh, r, shade(g, 0.85 + t * 0.3), srand() * 6.28);
  }
  addObstacle(x - 0.3, z - 0.3, x + 0.3, z + 0.3); curRects.push([x - 1.4 * s, z - 1.4 * s, 2.8 * s, 2.8 * s, g]);
}
// herbes hautes / roseaux : touffes de brins qui ondulent
function tuft(x, z, y0 = -0.05, s = 1, col) { B_TUFT.add(x, y0, z, 2.2 * s, (1.2 + srand() * 0.8) * s, 2.2 * s, col || pick(['#5f9a3c', '#6fa245', '#4e8a33', '#86a94c', '#a2ad5a'], srand), srand() * 6.28); }
function reeds(x, z) {
  for (let k = 0; k < 4; k++) { const ox = x + (srand() - 0.5) * 2.6, oz = z + (srand() - 0.5) * 2.6; B_TUFT.add(ox, -0.3, oz, 1.1, 2.2 + srand() * 1.4, 1.1, pick(['#8fae4e', '#a7b85c', '#6f9440', '#b8b26a'], srand), srand() * 6.28); if (srand() < 0.4) box(ox, 1.6 + srand(), oz, 0.16, 0.5, 0.16, '#6a4a2c'); }
}
function grassPatch(b, n, cols) {
  for (let k = 0; k < n; k++) { const x = b.x0 - 5 + srand() * 46, z = b.z0 - 5 + srand() * 46; if (terrainH(x, z) > WATER_Y + 0.3 && freeSpot(x, z)) tuft(x, z, -0.08, 0.7 + srand() * 0.8, cols && pick(cols, srand)); }
}
function bench(x, z, ry = 0, y0 = CURB) { box(x, y0, z, 1.6, 0.45, 0.4, '#5d6166', ry); box(x, y0 + 0.45, z, 2.0, 0.12, 0.7, '#c08a50', ry); }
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
/* ------------------------- NOUVEAUX BÂTIMENTS ------------------------- */
// tour de verre arrondie, au profil galbé
function roundTower(cx, cz, rad, floors, col) {
  const FH = 3, y0 = CURB, top = y0 + floors * FH, ph = srand() * 6, ring = '#f4f6f8';
  cylI(cx, y0, cz, rad + 0.8, 3.4, '#55606c');
  let r = rad;
  for (let f = 1; f < floors; f++) {
    r = rad * (0.8 + 0.2 * Math.cos(f / floors * Math.PI * 1.3 + ph));
    cylG(cx, y0 + f * FH, cz, r, FH, col);
    cylI(cx, y0 + f * FH - 0.2, cz, r + 0.25, f % 3 === 0 ? 0.8 : 0.3, ring);
  }
  cylI(cx, top - 0.2, cz, r + 0.4, 0.6, ring); cylI(cx, top + 0.4, cz, r * 0.72, 2.6, '#d5dbe0'); cylI(cx, top + 3, cz, r * 0.78, 0.3, ring);
  if (srand() < 0.5) { cylI(cx, top + 3.3, cz, r * 0.6, 0.15, '#3a3f44'); box(cx, top + 3.45, cz, 0.5, 0.04, 2.6, '#ffd21f'); box(cx - 0.9, top + 3.45, cz, 0.5, 0.04, 2.6, '#ffd21f'); box(cx - 0.45, top + 3.45, cz, 0.9, 0.04, 0.5, '#ffd21f'); }
  else { box(cx, top + 3.3, cz, 0.3, 7, 0.3, '#c8c8c8'); B_LIT.add(cx, top + 10.6, cz, 0.6, 0.6, 0.6, '#ff3020'); }
  addObstacle(cx - rad, cz - rad, cx + rad, cz + rad); curRects.push([cx - rad, cz - rad, 2 * rad, 2 * rad, col]);
}
// immeuble à terrasses blanches ondulées et jardinières
function terraceTower(x0, z0, w, d, floors) {
  const FH = 3, y0 = CURB, cx = x0 + w / 2, cz = z0 + d / 2, H = floors * FH, top = y0 + H, ph = srand() * 6;
  const col = pick(['#ffffff', '#f4f1ea', '#eef6f8'], srand), acc = pick(['#3aa0d8', '#f08a2a', '#2bb3a3', '#c870a0', '#ffd24a'], srand);
  B_GLASS.add(cx, y0 + H / 2, cz, w - 4, H, d - 4, '#8fc9e8');
  box(cx, y0, cz, w - 3.6, 3, d - 3.6, acc);
  for (let f = 1; f <= floors; f++) {
    const off = Math.sin(f * 0.75 + ph) * 1.6, y = y0 + f * FH - 0.4;
    box(cx + off, y, cz, w - 0.6, 0.4, d - 0.6, col);
    box(cx + off, y + 0.4, cz - (d - 0.6) / 2 + 0.08, w - 0.6, 0.55, 0.12, acc); box(cx + off, y + 0.4, cz + (d - 0.6) / 2 - 0.08, w - 0.6, 0.55, 0.12, acc);
    if (f < floors) for (let k = 0; k < 3; k++) if (srand() < 0.6) box(cx + off - w / 2 + 2 + k * (w - 4) / 2, y + 0.4, cz + d / 2 - 1.2, 1.4, 0.5, 0.8, pick(['#5cc04f', '#46b04a', '#6acb57'], srand));
  }
  box(cx, top, cz, w - 3.2, 0.3, d - 3.2, col);
  for (let k = 0; k < 3; k++) B_GLASS.add(cx - w / 4 + k * w / 4 - w / 8, top + 0.8, cz, w / 4 - 0.6, 0.12, d - 6, '#26476b', 0, 0, 0.3);
  addObstacle(x0 + 1, z0 + 1, x0 + w - 1, z0 + d - 1); curRects.push([x0, z0, w, d, col]);
}
// hôtel de bord de mer aux couleurs pastel, bandeaux et enseigne lumineuse
function hotel(x0, z0, w, d, floors) {
  const col = pick(['#ffd84a', '#ff9ec4', '#7fd6f0', '#b6f08a', '#ffb06a', '#c9a8ff'], srand), acc = pick(['#2bb3d8', '#ff4f9a', '#3a7bd5', '#ffffff', '#f08a2a'], srand);
  building(x0, z0, w, d, floors, col, { door: 1, trim: '#ffffff', frame: acc, glass: '#6f86e8', shop: true, awn: acc, noRoof: true, roofCol: shade(col, 0.85), sp: 3.4, ww: 2.3, wh: 1.5 });
  const cx = x0 + w / 2, cz = z0 + d / 2, FH = 3;
  for (let f = 1; f < floors; f++) box(cx, CURB + f * FH - 0.2, cz, w + 0.5, 0.35, d + 0.5, f % 2 ? acc : '#ffffff');
  box(cx, CURB + 3, z0 + d + 0.4, 1.2, floors * FH - 1, 0.8, acc);
  B_LIT.add(cx, CURB + floors * FH + 1.1, cz + d / 2 - 1, Math.min(w - 2, 10), 1.6, 0.4, pick(['#ff5ab0', '#5ae0ff', '#ffe05a'], srand));
  box(cx, CURB + floors * FH + 0.1, cz + d / 2 - 1, 0.3, 0.4, 0.3, '#3a3f44');
}

/* ------------------------------ PONTS ----------------------------- */
// tablier blanc, garde-corps et grandes arches lumineuses au-dessus de la rivière
function bridgeDeco(ax, i, j) {
  const run = BRIDGES.get(ax + i + ',' + j); if (!run) return;
  const line = run.line, s0 = (ax === 'x' ? i : j) * CELL, s1 = s0 + CELL, len = run.a1 - run.a0, archH = 8 + len * 0.06, steps = 10, ds = CELL / steps;
  const P = (a, off) => ax === 'x' ? [a, line + off] : [line + off, a];
  const piece = (a, off, y0, L, h, W, col, ang, b = B_BOX) => {
    const [u, v] = P(a, off);
    if (ax === 'x') b.add(u, y0 + h / 2, v, L, h, W, col, 0, 0, ang); else b.add(u, y0 + h / 2, v, W, h, L, col, 0, -ang, 0);
  };
  const archY = a => deckY(run, a) + archH * Math.sin(Math.PI * clamp((a - run.a0) / len, 0, 1));
  for (let k = 0; k < steps; k++) {
    const a = s0 + (k + 0.5) * ds, [u, v] = P(a, 0), dy = deckY(run, a);
    AFF = affAt(u, v, false);
    const ang = Math.atan((deckY(run, a + ds / 2) - deckY(run, a - ds / 2)) / ds);
    piece(a, 0, dy - 1.0, ds + 0.15, 0.98, 2 * HR + 2.6, '#e9edf0', ang);
    for (const sd of [-1, 1]) {
      piece(a, sd * (HR + 0.65), dy - 0.05, ds + 0.1, 0.3, 1.3, '#d7dade', ang);
      piece(a, sd * (HR + 1.2), dy + 0.25, ds + 0.1, 0.9, 0.2, '#ffffff', ang);
      // arches
      const y1 = archY(a - ds / 2), y2 = archY(a + ds / 2), aa = Math.atan2(y2 - y1, ds);
      piece(a, sd * (HR + 1.6), (y1 + y2) / 2 - 0.4, Math.hypot(ds, y2 - y1) + 0.2, 0.8, 0.8, '#f4f6f8', aa);
      piece(a, sd * (HR + 1.6), (y1 + y2) / 2 + 0.4, Math.hypot(ds, y2 - y1) + 0.1, 0.12, 0.3, '#7fe6ff', aa, B_LIT);
      if (k % 2 === 0 && (y1 + y2) / 2 - dy > 1.5) piece(a, sd * (HR + 1.6), dy + 0.3, 0.12, (y1 + y2) / 2 - dy - 0.6, 0.12, '#d0d6dc', 0);
    }
    if (k === steps / 2) { const h0 = WATER_Y - 3; piece(a, 0, h0, 2.4, dy - 1 - h0, 2 * HR, '#cfd3d8', 0); }
  }
  AFF = null;
  const land0 = s0 === run.a0, land1 = s1 === run.a1, r0 = land0 ? s0 + HR : s0, r1 = land1 ? s1 - HR : s1;
  if (ax === 'x') { addObstacle(r0, line + HR + 0.6, r1, line + HR + 1.5); addObstacle(r0, line - HR - 1.5, r1, line - HR - 0.6); }
  else { addObstacle(line + HR + 0.6, r0, line + HR + 1.5, r1); addObstacle(line - HR - 1.5, r0, line - HR - 0.6, r1); }
}

/* ------------------------- NATURE, PLAGES, MER ------------------------- */

const freeSpot = (x, z) => !surfAt(x, z) && terrainH(x, z) > WATER_Y + 0.4;
/* ------------------------- LIEUX REMARQUABLES ------------------------ */
// Chaque case d'un lieu ne construit que les pièces dont le centre tombe chez elle (CLIP) :
// le lieu se charge par morceaux comme le reste de la ville.
let CLIP = null;
const inClip = (x, z) => !CLIP || x >= CLIP[0] && x < CLIP[2] && z >= CLIP[1] && z < CLIP[3];
const rectL = (x, z, w, d, c) => curRects.push([x - w / 2, z - d / 2, w, d, c]);
const rotP = (x, z, ry, dx, dz) => [x + dx * Math.cos(ry) + dz * Math.sin(ry), z - dx * Math.sin(ry) + dz * Math.cos(ry)];
function boat(x, z, ry, col, sail) {
  box(x, CURB - 0.2, z, 3.2, 1.5, 10, '#ffffff', ry); box(x, CURB + 1.3, z, 3.3, 0.3, 10.1, col, ry);
  const [a, b] = rotP(x, z, ry, 0, -1.2); box(a, CURB + 1.6, b, 2.3, 1.4, 3.6, '#eef1f4', ry); B_GLASS.add(a, CURB + 2.5, b, 2.4, 0.5, 3.7, '#5fb0d8', ry);
  if (sail) { box(x, CURB + 1.6, z, 0.22, 11, 0.22, '#dddddd'); const [c, d] = rotP(x, z, ry, 0, 1.6); box(c, CURB + 3, d, 0.1, 8, 3, '#ffffff', ry); }
  rectL(x, z, 3.2, 10, '#ffffff');
}
function plane(x, z, ry, col) {
  const y = CURB + 0.1, P = (dx, dz) => rotP(x, z, ry, dx, dz);
  box(x, y + 1.2, z, 3.4, 3.4, 30, '#f4f6f8', ry);
  { const [a, b] = P(0, 1); box(a, y + 2.2, b, 28, 0.5, 5, '#e3e7ea', ry); }
  for (const s of [-1, 1]) { const [a, b] = P(s * 7, 2.5); box(a, y + 0.7, b, 1.6, 1.5, 3.4, '#aeb4ba', ry); }
  { const [a, b] = P(0, -13.5); box(a, y + 4.4, b, 0.4, 5.5, 4, col, ry); box(a, y + 3.4, b, 10, 0.4, 2.6, '#e3e7ea', ry); }
  { const [a, b] = P(0, 0); box(a, y + 2.3, b, 3.5, 0.6, 25, col, ry); }
  { const [a, b] = P(0, 14.2); B_GLASS.add(a, y + 3.3, b, 2.4, 0.6, 1.2, '#3a5a7a', ry); }
  addObstacle(x - 6, z - 6, x + 6, z + 6); rectL(x, z, 4, 30, '#f4f6f8'); rectL(x, z, 28, 5, '#f4f6f8');
}
function lmWheel(L, X0, Z0, W, D) {
  const cx = X0 + W / 2, cz = Z0 + D / 2 + 6, R = 22, yc = CURB + R + 4.5;
  box(cx, CURB, Z0 + D / 2, W, 0.14, D, '#d9b98a'); rectL(cx, Z0 + D / 2, W, D, '#d9b98a');
  for (let k = 0; k < 12; k++) box(X0 + 2 + k * (W - 4) / 11, CURB, Z0 + D / 2, 0.15, 0.16, D, '#c2a073');
  for (const sd of [-1.4, 1.4]) for (let k = 0; k < 40; k++) { const a = k / 40 * 2 * Math.PI; B_BOX.add(cx + Math.sin(a) * R, yc + Math.cos(a) * R, cz + sd, 2 * Math.PI * R / 40 + 0.45, 0.7, 0.7, '#ffffff', 0, 0, -a); }
  const GC = ['#ff5ab0', '#5ae0ff', '#ffe05a', '#7cff7a', '#ff9a3a', '#b07aff'];
  for (let k = 0; k < 18; k++) {
    const a = k / 18 * 2 * Math.PI, gx = cx + Math.sin(a) * R, gy = yc + Math.cos(a) * R;
    B_BOX.add(cx + Math.sin(a) * R / 2, yc + Math.cos(a) * R / 2, cz, 0.35, R, 0.35, '#f0f0f0', 0, 0, -a);
    box(gx, gy - 1.6, cz, 0.2, 1.4, 0.2, '#8a9096'); box(gx, gy - 4.3, cz, 2.6, 2.6, 2.6, GC[k % GC.length]);
    B_LIT.add(gx, gy, cz + 1.9, 0.7, 0.7, 0.2, '#ffffff'); B_LIT.add(gx, gy, cz - 1.9, 0.7, 0.7, 0.2, '#ffffff');
  }
  B_BOX.add(cx, yc, cz, 2.6, 2.6, 4.6, '#d0453a');
  for (const s of [-1, 1]) for (const zz of [-2.8, 2.8]) { const dx = 13, L2 = Math.hypot(dx, yc - CURB); B_BOX.add(cx + s * dx / 2, CURB + (yc - CURB) / 2, cz + zz, 0.9, L2, 0.9, '#e8e8e8', 0, 0, s * Math.asin(dx / L2)); }
  box(cx, CURB, cz, 10, 1, 8, '#c9503f'); addObstacle(cx - 14, cz - 4, cx + 14, cz + 4); rectL(cx, cz, 46, 5, '#ffffff');
  for (let k = 0; k < 4; k++) { const x = X0 + 8 + k * (W - 16) / 3, z = Z0 + 8; box(x, CURB, z, 4, 2.6, 3, pick(['#ffd24a', '#5ae0ff', '#ff7aa0'], srand)); box(x, CURB + 2.6, z, 4.8, 0.3, 4, '#ffffff'); addObstacle(x - 2, z - 1.5, x + 2, z + 1.5); rectL(x, z, 4, 3, '#ffd24a'); }
  for (const [x, z] of [[X0 + 4, Z0 + D - 4], [X0 + W - 4, Z0 + D - 4], [X0 + 4, Z0 + 24], [X0 + W - 4, Z0 + 24]]) palm(x, z);
  for (let k = 0; k < 6; k++) bench(X0 + 10 + k * (W - 20) / 5, Z0 + D - 3, 0);
}
function lmStadium(L, X0, Z0, W, D) {
  const cx = X0 + W / 2, cz = Z0 + D / 2, rx = W / 2 - 4, rz = D / 2 - 8;
  box(cx, CURB, cz, W, 0.06, D, '#6b6f75'); rectL(cx, cz, W, D, '#6b6f75');
  box(cx, CURB, cz, 76, 0.12, 50, '#4fae4a'); rectL(cx, cz, 76, 50, '#4fae4a');
  for (let k = 0; k < 7; k += 2) box(cx - 35 + k * 10 + 5, CURB + 0.12, cz, 10, 0.02, 48, '#5cbc55');
  for (const [x, z, w, d] of [[cx, cz - 22, 70, 0.4], [cx, cz + 22, 70, 0.4], [cx - 35, cz, 0.4, 44], [cx + 35, cz, 0.4, 44], [cx, cz, 0.4, 44]]) box(x, CURB + 0.14, z, w, 0.02, d, '#ffffff');
  for (let k = 0; k < 20; k++) { const a = k / 20 * 2 * Math.PI; box(cx + Math.cos(a) * 7, CURB + 0.14, cz + Math.sin(a) * 7, 2.3, 0.02, 0.4, '#ffffff', -a + Math.PI / 2); }
  for (const s of [-1, 1]) { box(cx + s * 35.5, CURB, cz, 0.3, 2.4, 7.3, '#ffffff'); }
  const NS = 60, TC2 = ['#2f62b5', '#ffffff', '#d0453a'];
  for (let t = 0; t < 3; t++) {
    const sc = [0.74, 0.86, 0.98][t], hgt = [3, 6.5, 10][t];
    for (let k = 0; k < NS; k++) {
      const a = k / NS * 2 * Math.PI; if (Math.abs(Math.sin(a)) < 0.07) continue;
      const px = cx + rx * sc * Math.cos(a), pz = cz + rz * sc * Math.sin(a), tx = -rx * sc * Math.sin(a), tz = rz * sc * Math.cos(a);
      const len = Math.hypot(tx, tz) * 2 * Math.PI / NS + 0.7, ry = Math.atan2(-tz, tx), col = k % 6 < 3 ? TC2[t] : t === 1 ? '#f5cd2f' : TC2[t];
      box(px, CURB, pz, len, hgt, 5.4, col, ry);
      if (t === 2) { B_BOX.add(px, CURB + hgt + 4, pz, len, 0.4, 7, '#eef2f5', ry); addObstacle(px - 3, pz - 3, px + 3, pz + 3); rectL(px, pz, 5, 5, col); }
      if (t === 0) addObstacle(px - 2.5, pz - 2.5, px + 2.5, pz + 2.5);
    }
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = cx + sx * (rx - 2), z = cz + sz * (rz + 2); box(x, CURB, z, 1.2, 34, 1.2, '#8a9096'); B_LIT.add(x, CURB + 35, z, 5, 3, 0.8, '#ffffff'); addObstacle(x - 0.6, z - 0.6, x + 0.6, z + 0.6); }
}
function lmAirport(L, X0, Z0, W, D) {
  const cx = X0 + W / 2, cz = Z0 + D / 2, zr = Z0 + 36, zt = Z0 + 68;
  box(cx, CURB, cz, W, 0.08, D, '#86c46a');
  const pieces = 8, pw = (W - 16) / pieces;
  for (let k = 0; k < pieces; k++) { const x = X0 + 8 + (k + 0.5) * pw; rectL(x, cz, pw, D, '#86c46a'); box(x, CURB + 0.08, zr, pw + 0.05, 0.06, 28, '#4a4d52'); rectL(x, zr, pw, 28, '#4a4d52'); }
  for (let x = X0 + 34; x < X0 + W - 34; x += 24) box(x, CURB + 0.15, zr, 12, 0.02, 0.8, '#ffffff');
  for (const ex of [X0 + 16, X0 + W - 16]) for (let k = 0; k < 8; k++) box(ex, CURB + 0.15, zr - 11 + k * 3.1, 8, 0.02, 1.4, '#ffffff');
  for (let x = X0 + 12; x < X0 + W - 10; x += 20) for (const s of [-1, 1]) B_LIT.add(x, CURB + 0.3, zr + s * 14.5, 0.5, 0.3, 0.5, s > 0 ? '#ffffff' : '#ffe08a');
  box(cx, CURB + 0.08, zt, W - 60, 0.06, 12, '#55585e'); rectL(cx, zt, W - 60, 12, '#55585e');
  for (const x of [X0 + 40, X0 + W - 40]) { box(x, CURB + 0.08, (zr + zt) / 2, 12, 0.06, zt - zr, '#55585e'); rectL(x, (zr + zt) / 2, 12, zt - zr, '#55585e'); }
  const ax = X0 + W * 0.58, az = Z0 + D - 32;
  box(ax, CURB + 0.09, az, W * 0.62, 0.06, 40, '#6b6f75'); rectL(ax, az, W * 0.62, 40, '#6b6f75');
  glassTower(X0 + W * 0.26, Z0 + D - 22, 96, 20, 2, '#5fb0d8');
  { const x = X0 + W * 0.16, z = Z0 + D - 14; cylI(x, CURB, z, 2.2, 27, '#e9ecef'); B_GLASS.add(x, CURB + 28.7, z, 7, 3.4, 7, '#3a74a8'); box(x, CURB + 30.4, z, 8, 0.6, 8, '#e9ecef'); box(x, CURB + 31, z, 0.2, 3.5, 0.2, '#d0453a'); addObstacle(x - 2.2, z - 2.2, x + 2.2, z + 2.2); rectL(x, z, 6, 6, '#e9ecef'); }
  const PC = ['#2f62b5', '#d0453a', '#2bb3a3', '#f08a2a'];
  for (let k = 0; k < 4; k++) plane(X0 + W * 0.36 + k * 42, az + 2, Math.PI, PC[k]);
  for (let k = 0; k < 2; k++) { const x = X0 + W - 34 - k * 46, z = Z0 + D - 22; box(x, CURB, z, 40, 14, 24, '#c9ced3'); box(x, CURB, z - 12.1, 32, 11, 0.2, '#8a9096'); addObstacle(x - 20, z - 12, x + 20, z + 12); rectL(x, z, 40, 24, '#c9ced3'); }
  plane(X0 + W - 80, zr, -Math.PI / 2, '#2f62b5');
}
function lmSpace(L, X0, Z0, W, D) {
  const cx = X0 + W / 2, cz = Z0 + D / 2, px = X0 + W * 0.72, pz = Z0 + D * 0.32;
  box(cx, CURB, cz, W, 0.07, D, '#aeb3b8'); rectL(cx, cz, W, D, '#aeb3b8');
  for (let k = 1; k < 6; k++) { box(X0 + k * W / 6, CURB + 0.07, cz, 0.4, 0.02, D, '#c8ccd0'); box(cx, CURB + 0.07, Z0 + k * D / 6, W, 0.02, 0.4, '#c8ccd0'); }
  const vx = X0 + W * 0.3, vz = Z0 + D * 0.66;
  { const dx = px - vx, dz = pz - vz, len = Math.hypot(dx, dz); box((px + vx) / 2, CURB + 0.08, (pz + vz) / 2, 12, 0.06, len, '#c7b99e', Math.atan2(dx, dz)); }
  box(px, CURB, pz, 32, 1.4, 32, '#9aa0a6'); box(px, CURB + 1.4, pz + 10, 6, 0.05, 12, '#3a3f44'); addObstacle(px - 16, pz - 16, px + 16, pz + 16); rectL(px, pz, 32, 32, '#9aa0a6');
  const tx = px - 10, y0 = CURB + 1.4;
  for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) box(tx + a, y0, pz + b, 0.6, 64, 0.6, '#d0453a');
  for (let y = 4; y < 64; y += 5) { box(tx, y0 + y, pz - 2, 4.6, 0.35, 0.35, '#d0453a'); box(tx, y0 + y, pz + 2, 4.6, 0.35, 0.35, '#d0453a'); box(tx - 2, y0 + y, pz, 0.35, 0.35, 4.6, '#d0453a'); box(tx + 2, y0 + y, pz, 0.35, 0.35, 4.6, '#d0453a'); }
  for (const y of [38, 50]) box(px - 6, y0 + y, pz, 5.5, 0.8, 1.4, '#8a9096');
  cylI(px, y0, pz, 3.2, 50, '#f4f6f8'); cylI(px, y0 + 12, pz, 3.25, 1.2, '#1b1b1b'); cylI(px, y0 + 36, pz, 3.25, 0.8, '#1b1b1b');
  cylI(px, y0 + 50, pz, 2.6, 3, '#f4f6f8'); cylI(px, y0 + 53, pz, 1.7, 3, '#f4f6f8'); cylI(px, y0 + 56, pz, 0.8, 2.6, '#f4f6f8');
  for (const s of [-1, 1]) { cylI(px + s * 4.9, y0, pz, 1.6, 30, '#f4f6f8'); cylI(px + s * 4.9, y0 + 30, pz, 1, 3, '#e9ecef'); }
  box(vx, CURB, vz, 46, 46, 56, '#dde1e5'); box(vx, CURB + 46, vz, 40, 0.6, 50, '#8f969d'); box(vx + 10, CURB + 46.6, vz - 12, 8, 3, 6, '#b0b6bc'); addObstacle(vx - 23, vz - 28, vx + 23, vz + 28); rectL(vx, vz, 46, 56, '#8f969d');
  for (let k = 0; k < 7; k++) box(vx - 9, CURB + 22 + k * 2.4, vz + 28.1, 20, 1.2, 0.2, k % 2 ? '#ffffff' : '#d0453a');
  box(vx - 15.5, CURB + 30.4, vz + 28.2, 7, 8.4, 0.2, '#2f62b5'); box(vx + 12, CURB, vz + 28.1, 12, 38, 0.2, '#9aa0a6');
  for (const [x, z] of [[px + 26, pz - 6], [px + 26, pz + 10]]) { cylI(x, CURB, z, 5, 9, '#f4f6f8'); addObstacle(x - 5, z - 5, x + 5, z + 5); rectL(x, z, 10, 10, '#f4f6f8'); }
  { const x = X0 + W * 0.8, z = Z0 + D * 0.8; cylI(x, CURB, z, 0.6, 18, '#9aa0a6'); cylI(x, CURB + 18, z, 4, 4, '#f4f6f8'); addObstacle(x - 1, z - 1, x + 1, z + 1); }
  building(X0 + W * 0.55, Z0 + D * 0.72, 30, 14, 2, '#e9ecef', { door: 0, trim: '#2f62b5', frame: '#2f62b5', glass: '#5fb0d8' });
}
function lmMarina(L, X0, Z0, W, D) {
  const cx = X0 + W / 2, cz = Z0 + D / 2, bw = W - 10, bd = D - 30, bz = cz + 10;
  box(cx, CURB, cz, W, 0.1, D, '#e9e4d8'); rectL(cx, cz, W, D, '#e9e4d8');
  box(cx, CURB - 0.2, bz, bw, 0.42, bd, '#3fb0ea'); rectL(cx, bz, bw, bd, '#3fb0ea');
  addObstacle(cx - bw / 2, bz - bd / 2 + 3, cx + bw / 2, bz + bd / 2);
  box(cx, CURB + 0.2, bz - bd / 2 + 1.5, bw, 0.26, 3, '#b98b5a'); rectL(cx, bz - bd / 2 + 1.5, bw, 3, '#b98b5a');
  const BC = ['#2f62b5', '#d0453a', '#2bb3a3', '#f5cd2f', '#1b2a34', '#ff7aa0'];
  for (let x = X0 + 10, k = 0; x < X0 + W - 6; x += 13, k++) {
    box(x, CURB + 0.2, bz - bd / 2 + 14, 2, 0.26, 22, '#b98b5a'); rectL(x, bz - bd / 2 + 14, 2, 22, '#b98b5a');
    if (x + 6.5 < X0 + W - 6) boat(x + 6.5, bz - bd / 2 + 12 + (k % 2) * 3, 0, BC[k % BC.length], k % 3 === 1);
  }
  for (let k = 0; k < 3; k++) boat(X0 + 18 + k * 24, bz + bd / 2 - 9, Math.PI / 2, BC[(k + 2) % BC.length], k === 1);
  building(X0 + 2, Z0 + 1, 26, 10, 2, '#ffffff', { door: 1, trim: '#2f62b5', frame: '#2f62b5', glass: '#7cc3ec', shop: true, awn: '#2f62b5' });
  for (const x of [X0 + 36, X0 + 50, X0 + 64, X0 + W - 4]) palm(x, Z0 + 5);
}
function lmFunpark(L, X0, Z0, W, D) {
  const cx = X0 + W / 2, cz = Z0 + D / 2;
  box(cx, CURB, cz, W, 0.1, D, '#efe3c8'); rectL(cx, cz, W, D, '#efe3c8');
  for (const [x, z, w, d] of [[X0 + 12, Z0 + D - 12, 20, 20], [X0 + W - 12, Z0 + D - 12, 20, 20]]) { box(x, CURB, z, w, 0.14, d, '#6fcf5c'); rectL(x, z, w, d, '#6fcf5c'); tree(x, z, CURB, 1); }
  { const x = X0 + 26, z = Z0 + 24; cylI(x, CURB, z, 9, 0.8, '#d0453a'); cylI(x, CURB + 0.8, z, 1, 6, '#ffd24a');
    cylI(x, CURB + 6.6, z, 9.6, 0.6, '#ffffff'); cylI(x, CURB + 7.2, z, 7, 1, '#d0453a'); cylI(x, CURB + 8.2, z, 4.5, 1, '#ffffff'); cylI(x, CURB + 9.2, z, 2, 1.2, '#d0453a');
    for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * Math.PI, hx = x + Math.cos(a) * 6.5, hz = z + Math.sin(a) * 6.5; box(hx, CURB + 0.8, hz, 0.15, 5.8, 0.15, '#ffd24a'); box(hx, CURB + 2, hz, 0.7, 1.1, 1.8, pick(['#ffffff', '#f4b6b0', '#a8d0f0', '#ffe08a'], srand), -a); }
    addObstacle(x - 9, z - 9, x + 9, z + 9); rectL(x, z, 18, 18, '#d0453a'); }
  { const x = X0 + W - 16, z = Z0 + 18; box(x, CURB, z, 3, 54, 3, '#5a5e64'); for (let y = 6; y < 54; y += 6) B_LIT.add(x, CURB + y, z + 1.6, 1, 0.5, 0.2, '#ff5ab0');
    box(x, CURB + 30, z, 8, 2, 8, '#2bb3a3'); box(x, CURB + 54, z, 4.5, 2.4, 4.5, '#d0453a'); addObstacle(x - 4, z - 4, x + 4, z + 4); rectL(x, z, 8, 8, '#2bb3a3'); }
  { const n = 96, P = t => [cx + 6 + 50 * Math.cos(2 * Math.PI * t), cz + 8 + 22 * Math.sin(2 * Math.PI * t), CURB + 9 + 6 * Math.sin(4 * Math.PI * t) + 4 * Math.cos(2 * Math.PI * t)];
    for (let k = 0; k < n; k++) {
      const [x1, z1, y1] = P(k / n), [x2, z2, y2] = P((k + 1) / n), dx = x2 - x1, dz = z2 - z1, dy = y2 - y1, hz = Math.hypot(dx, dz);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, my = (y1 + y2) / 2;
      B_BOX.add(mx, my, mz, Math.hypot(hz, dy) + 0.2, 0.35, 2.2, '#d0453a', Math.atan2(-dz, dx), 0, Math.atan2(dy, hz));
      if (k % 4 === 0) { box(mx, CURB, mz, 0.45, my - CURB, 0.45, '#f4f6f8'); addObstacle(mx - 0.4, mz - 0.4, mx + 0.4, mz + 0.4); }
      if (k > 10 && k < 16) B_BOX.add(mx, my + 0.8, mz, 2.2, 1.2, 1.8, pick(['#ffd24a', '#2f62b5', '#2bb3a3'], srand), Math.atan2(-dz, dx), 0, Math.atan2(dy, hz));
      curRects.push([mx - 1, mz - 1, 2, 2, '#d0453a']);
    } }
  for (let k = 0; k < 4; k++) { const x = X0 + 50 + k * 14, z = Z0 + 6; box(x, CURB, z, 5, 2.8, 3.4, pick(['#ffd24a', '#5ae0ff', '#ff7aa0', '#7cff7a'], srand)); box(x, CURB + 2.8, z, 6, 0.3, 4.4, '#ffffff'); addObstacle(x - 2.5, z - 1.7, x + 2.5, z + 1.7); rectL(x, z, 5, 3.4, '#ffd24a'); }
  for (const s of [-1, 1]) box(cx + s * 7, CURB, Z0 + D - 1.5, 1.2, 8, 1.2, '#d0453a');
  B_LIT.add(cx, CURB + 8.6, Z0 + D - 1.5, 15.4, 1.6, 0.6, '#ffd24a');
}
function lmLighthouse(L, X0, Z0, W, D) {
  const cx = X0 + W / 2, cz = Z0 + D / 2 - 3;
  box(cx, CURB, Z0 + D / 2, W, 0.12, D, '#d8d2c0'); rectL(cx, Z0 + D / 2, W, D, '#d8d2c0');
  for (let k = 0; k < 8; k++) cylI(cx, CURB + k * 3.5, cz, 3.4 - k * 0.12, 3.5, k % 2 ? '#ffffff' : '#d0453a');
  cylI(cx, CURB + 28, cz, 3.7, 0.4, '#3a3f44'); B_LIT.add(cx, CURB + 29.8, cz, 3, 3, 3, '#fff6c0');
  cylI(cx, CURB + 31.3, cz, 2.6, 1, '#d0453a'); cylI(cx, CURB + 32.3, cz, 1.2, 1.4, '#d0453a');
  addObstacle(cx - 3.5, cz - 3.5, cx + 3.5, cz + 3.5); rectL(cx, cz, 7, 7, '#d0453a');
  building(X0 + 2, Z0 + D - 11, 12, 9, 1, '#ffffff', { door: 1, trim: '#d0453a', frame: '#d0453a' });
  for (let k = 0; k < 6; k++) { const s = 1 + srand() * 1.5; box(X0 + W - 4 - srand() * 8, CURB - 0.5, Z0 + 3 + k * 5, s * 1.3, s, s, pick(['#9c958c', '#8a857f'], srand), srand() * 3); }
}
const LM_BUILD = { wheel: lmWheel, stadium: lmStadium, airport: lmAirport, space: lmSpace, marina: lmMarina, funpark: lmFunpark, lighthouse: lmLighthouse };
function buildLmCell(i, j) {
  const L = LANDMARKS[bLM[i * N + j] - 1], X0 = L.i0 * CELL + HR, Z0 = L.j0 * CELL + HR, W = L.w * CELL - 2 * HR, D = L.h * CELL - 2 * HR;
  const x0 = Math.max(i * CELL, X0), x1 = Math.min((i + 1) * CELL, X0 + W), z0 = Math.max(j * CELL, Z0), z1 = Math.min((j + 1) * CELL, Z0 + D);
  box((x0 + x1) / 2, -2.5, (z0 + z1) / 2, x1 - x0, 2.5 + CURB, z1 - z0, '#cfd2d6'); curRects.push([x0, z0, x1 - x0, z1 - z0, '#cfd2d6']);
  const n0 = curRects.length;
  CLIP = [i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL]; srand = mulberry(9000 + L.id);
  LM_BUILD[L.kind](L, X0, Z0, W, D);
  const keep = curRects.slice(n0).filter(r => inClip(r[0] + r[2] / 2, r[1] + r[3] / 2));
  CLIP = null; curRects.length = n0; curRects.push(...keep);
}
function barn(x, z, ry) {
  box(x, -0.3, z, 10, 6, 7, '#b5402f', ry); box(x, 5.7, z, 10.6, 1.4, 7.6, '#5d4a3a', ry); box(x, 6.9, z, 10.6, 1, 4.4, '#5d4a3a', ry);
  box(x, -0.3, z, 3, 4, 7.1, '#ffffff', ry); addObstacle(x - 5.5, z - 5.5, x + 5.5, z + 5.5); curRects.push([x - 5, z - 3.5, 10, 7, '#b5402f']);
}
function buildWild(b) {
  const { i, j } = b, cx = i * CELL + 25, cz = j * CELL + 25, hc = terrainH(cx, cz);
  const forest = fbm(i / 6, j / 6, 91, 3), river = riverEdge(cx, cz) < 70;
  const marsh = cz > 5300 && marshM(cx, cz) > 0.35, farm = !marsh && hc < 14 && isFarm(cx, cz);
  const spot = () => { for (let t = 0; t < 6; t++) { const x = b.x0 - 5 + srand() * 46, z = b.z0 - 5 + srand() * 46; if (freeSpot(x, z) && terrainH(x, z) > WATER_Y + 0.3) return [x, z]; } return null; };
  if (marsh) {
    for (let k = 0; k < 6 + Math.floor(srand() * 8); k++) { const p = spot(); if (p) reeds(p[0], p[1]); }
    for (let k = 0; k < Math.round(forest * 7); k++) { const p = spot(); if (p) tree(p[0], p[1], -0.4, 0.6 + srand() * 0.5); }
    grassPatch(b, 10, ['#8fae4e', '#a7b85c', '#9aa85a']);
    if (srand() < 0.05) { const p = spot(); if (p) { for (let k = 0; k < 4; k++) box(p[0] + k * 2.2 - 3.3, -0.2, p[1], 0.3, 1.6, 0.3, '#7a5a3a'); box(p[0], 1.3, p[1], 8, 0.25, 2.4, '#a5784e'); } }
    return;
  }
  if (farm) {
    if (rnd2(i, j, 41) < 0.06) barn(b.x0 + 18, b.z0 + 18, 0);
    else if (rnd2(i, j, 43) < 0.25) for (let k = 0; k < 4; k++) { const p = spot(); if (p) cylI(p[0], -0.1, p[1], 0.9, 1.5, '#e3c45a'); }
    if (rnd2(i, j, 45) < 0.3) for (let k = 0; k < 6; k++) tree(b.x0 - 4 + k * 8, b.z0 - 6, -0.2, 0.7); // haie
    for (let k = 0; k < 8; k++) tuft(b.x0 - 4 + srand() * 44, b.z0 - 5 + srand() * 3, -0.08, 0.8, '#9bb257'); // bord de champ
    return;
  }
  const fz = fbm(cx / 500, cz / 500, 71, 2) > 0.6;
  let n = fz ? Math.round(10 + forest * 20) : Math.round(1 + forest * 7);
  if (river) n = Math.min(n, 5);
  for (let k = 0; k < n; k++) {
    const p = spot(); if (!p) continue;
    if (hc > 14 && srand() < 0.7 || fz && srand() < 0.35) pine(p[0], p[1], 0.8 + srand() * 0.6); else tree(p[0], p[1], -0.2, 0.8 + srand() * 0.7);
  }
  if (hc > 20) for (let k = 0; k < 1 + Math.floor(srand() * 2); k++) {
    const x = b.x0 + srand() * 36, z = b.z0 + srand() * 36, sz = 1.5 + srand() * 2.5;
    box(x, -sz * 0.3, z, sz * 1.3, sz, sz, pick(['#9c958c', '#8a857f', '#aaa39a'], srand), srand() * 3, (srand() - 0.5) * 0.5, (srand() - 0.5) * 0.5);
  }
  grassPatch(b, fz ? 8 : hc > 25 ? 10 : 22);
  if (river && hc < 6 && srand() < 0.5) { const x = cx + (srand() - 0.5) * 20, z = cz + (srand() - 0.5) * 20; if (freeSpot(x, z)) bench(x, z, srand() * 3, -0.1); }
}
function buildBeach(b) {
  const pick2 = () => { for (let t = 0; t < 8; t++) { const x = b.x0 - 5 + srand() * 46, z = b.z0 - 5 + srand() * 46; if (freeSpot(x, z) && terrainH(x, z) > WATER_Y + 0.7) return [x, z]; } return null; };
  for (let k = 0; k < 3 + Math.floor(srand() * 3); k++) { const p = pick2(); if (p) palm(p[0], p[1], -0.1); }
  for (let k = 0; k < 9; k++) { const p = pick2(); if (p) tuft(p[0], p[1], -0.1, 0.9, pick(['#b9b56a', '#a8ad5e', '#c6bf78'], srand)); } // oyats
  for (let k = 0; k < 3 + Math.floor(srand() * 5); k++) {
    const p = pick2(); if (!p) continue;
    const [x, z] = p, col = pick(['#d0453a', '#2f7fc1', '#f5cd2f', '#3aa060', '#ffffff', '#ff6fb0'], srand);
    cylI(x, 0, z, 0.06, 2.6, '#ffffff'); cylI(x, 2.5, z, 1.6, 0.25, col); cylI(x, 2.75, z, 0.9, 0.2, col);
    box(x + 1.4, 0.02, z, 1, 0.05, 2, pick(['#ff7a9a', '#7ac8ff', '#ffd24a', '#ffffff'], srand));
  }
  const r = hash2(b.i, b.j, 44) % 7, p = pick2();
  if (!p) return;
  const [x, z] = p;
  if (r === 0) { // paillote
    box(x, 0, z, 5, 2.6, 3.6, '#a8643a'); box(x, 2.6, z, 6, 0.4, 4.6, '#f0a64a'); box(x, 3, z, 5, 0.5, 3.8, '#f6c070');
    box(x, 1.1, z + 1.85, 4.4, 0.18, 0.5, '#2bb3a3'); B_LIT.add(x, 3.8, z, 3.2, 0.7, 0.2, '#ffe05a');
    addObstacle(x - 2.5, z - 1.8, x + 2.5, z + 1.8);
  } else if (r === 1) { // poste de secours
    for (const s of [-1, 1]) for (const t of [-1, 1]) box(x + s, 0, z + t, 0.18, 2.4, 0.18, '#ffffff');
    box(x, 2.4, z, 2.6, 1.6, 2.6, '#d0453a'); box(x, 4, z, 3, 0.2, 3, '#ffffff'); addObstacle(x - 1.2, z - 1.2, x + 1.2, z + 1.2);
  } else if (r === 2) { // filet de volley
    box(x - 3, 0, z, 0.16, 2.4, 0.16, '#ffffff'); box(x + 3, 0, z, 0.16, 2.4, 0.16, '#ffffff'); box(x, 1.7, z, 6, 0.7, 0.05, '#f4f4f4');
  } else if (r === 3) { // château de sable
    box(x, 0, z, 3, 1.2, 3, '#f0c58a'); box(x, 1.2, z, 1.6, 1.2, 1.6, '#f0c58a'); for (const [a, c] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) cylI(x + a, 0, z + c, 0.5, 1.8, '#f0c58a');
    box(x, 2.4, z, 0.06, 1.2, 0.06, '#ffffff'); box(x + 0.3, 3.2, z, 0.6, 0.4, 0.04, '#d0453a');
  }
}
function buildSea(b) {
  if (rnd2(b.i, b.j, 55) > 0.03) return;
  const cx = b.x0 + 18, cz = b.z0 + 18; if (terrainH(cx, cz) > WATER_Y - 1.2) return;
  AFF = affAt(cx, cz, false); const y = WATER_Y - 0.5, ry = srand() * 6, col = pick(['#ffffff', '#f4f1ea'], srand);
  const sail = srand() < 0.6, fx = Math.sin(ry), fz = Math.cos(ry);
  B_BOX.add(cx, y + 0.5, cz, 2.6, 1.2, 8, col, ry); B_BOX.add(cx, y + 0.6, cz, 2.7, 0.25, 8.1, pick(['#2f7fc1', '#d0453a', '#2bb3a3'], srand), ry);
  B_BOX.add(cx - fx * 1, y + 1.4, cz - fz * 1, 1.8, 0.8, 2.8, '#eef2f5', ry);
  if (sail) { B_BOX.add(cx + fx * 0.5, y + 5, cz + fz * 0.5, 0.15, 8, 0.15, '#c8c8c8', ry); B_BOX.add(cx - fx * 1.2, y + 4.5, cz - fz * 1.2, 0.06, 6, 3.2, pick(['#ffffff', '#d0453a', '#ffd24a'], srand), ry); }
  AFF = null;
}

function buildBlock(b) {
  const { x0, z0 } = b, lx = x0 + SW, lz = z0 + SW, cx = x0 + 18, cz = z0 + 18;
  box(cx, -2.5, cz, 36, 2.5 + CURB, 36, '#cfd2d6');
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
    case 'roundTower':
      if (srand() < 0.6) roundTower(cx, cz, 11 + srand() * 2, 6 + Math.floor(srand() * 4), pick(TOWER_GLASS, srand));
      else { roundTower(lx + 8, lz + 8, 7, 5 + Math.floor(srand() * 4), pick(TOWER_GLASS, srand)); roundTower(lx + 22, lz + 22, 7, 7 + Math.floor(srand() * 4), pick(TOWER_GLASS, srand)); tree(lx + 24, lz + 6, CURB, 0.8); tree(lx + 6, lz + 24, CURB, 0.8); }
      break;
    case 'terraceTower':
      terraceTower(lx + 2, lz + 2, 26, 26, 5 + Math.floor(srand() * 4));
      break;
    case 'hotel': {
      hotel(lx + 1, lz + 1, 28, 16, 3 + Math.floor(srand() * 3));
      if (srand() < 0.6) { box(cx, CURB, lz + 25, 16, 0.12, 8, '#efe9dc'); box(cx, CURB + 0.05, lz + 25, 13, 0.1, 5.5, '#4fc8f0'); curRects.push([cx - 8, lz + 21, 16, 8, '#4fc8f0']); palm(lx + 3, lz + 25); palm(lx + 27, lz + 25); }
      else for (let k = 0; k < 4; k++) palm(lx + 3 + k * 8, lz + 25);
      break;
    }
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
const swGeo = new THREE.PlaneGeometry(36, 36).rotateX(-Math.PI / 2);
const roadMat = texturize(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 }), 'asphalt');
const bridgeMat = texturize(new THREE.MeshStandardMaterial({ map: bridgeTex, roughness: 0.85 }), 'asphalt');
const intMat = texturize(new THREE.MeshStandardMaterial({ map: interTex, roughness: 0.85 }), 'asphalt');
const swMat = texturize(new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.8 }), 'paving');
const terMat = texturize(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), 'ground');
// géométrie fusionnée (routes, carrefours, terrain)
class Geo {
  constructor() { this.p = []; this.uv = []; this.c = []; this.ix = []; }
  grid(ns, nt, f) { // f(s, t) -> [x, y, z, U, V, couleur?] ; s suit u, t suit v
    const b = this.p.length / 3;
    for (let a = 0; a <= nt; a++) for (let k = 0; k <= ns; k++) {
      const r = f(k / ns, a / nt); this.p.push(r[0], r[1], r[2]); this.uv.push(r[3], r[4]);
      if (r[5]) this.c.push(r[5].r, r[5].g, r[5].b);
    }
    for (let a = 0; a < nt; a++) for (let k = 0; k < ns; k++) { const q = b + a * (ns + 1) + k; this.ix.push(q, q + ns + 1, q + 1, q + 1, q + ns + 1, q + ns + 2); }
  }
  mesh(m, out, cast) {
    if (!this.ix.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.ix); g.computeVertexNormals(); g.computeBoundingSphere();
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = !!cast; scene.add(o); out.push(o); return o;
  }
}
const roadY = (u, v, run, a) => (run ? deckY(run, a) : terrainH(u, v)) + 0.03;
function addSegX(G, i, j, s) {
  const run = s === 2 ? BRIDGES.get('x' + i + ',' + j) : null, u0 = i * CELL + HR, v0 = j * CELL - HR;
  G.grid(6, 2, (a, b) => { const u = u0 + a * 36, v = v0 + b * 14, [x, z] = W2(u, v); return [x, roadY(u, v, run, u), z, b, a]; });
}
function addSegZ(G, i, j, s) {
  const run = s === 2 ? BRIDGES.get('z' + i + ',' + j) : null, u0 = i * CELL - HR, v0 = j * CELL + HR;
  G.grid(2, 6, (a, b) => { const u = u0 + a * 14, v = v0 + b * 36, [x, z] = W2(u, v); return [x, roadY(u, v, run, v), z, a, b]; });
}
function addNode(G, i, j) {
  const run = nodeRun(i, j), u0 = i * CELL - HR, v0 = j * CELL - HR;
  G.grid(2, 2, (a, b) => { const u = u0 + a * 14, v = v0 + b * 14, [x, z] = W2(u, v); return [x, roadY(u, v, run, run && run.ax === 'x' ? u : v), z, a, b]; });
}
// couleurs du relief
const _tc = new THREE.Color();
const TC = Object.fromEntries(Object.entries({
  deep: '#1f86c9', sandW: '#f0dca8', foam: '#ffffff', sand: '#f6d39a', bank: '#e6d6a2', grass: '#86bc6c', grass2: '#72aa5f',
  forest: '#5a9e48', forest2: '#4b8c3e', marsh: '#7fa65a', marsh2: '#a2b56c', hill: '#6aa64f',
}).map(([k, v]) => [k, new THREE.Color(v)]));
const FIELDS = ['#c9d36a', '#e3cf78', '#a8c95e', '#d9b56c', '#9cc463', '#e8dc96'].map(c => new THREE.Color(c));
function terrainCol(u, v, h) {
  if (h < WATER_Y - 0.12) return _tc.copy(TC.sandW).lerp(TC.deep, clamp((WATER_Y - h) / 14, 0, 1));
  if (h < WATER_Y + 0.3) return _tc.copy(TC.foam);
  const n = vnoise(u / 70, v / 70, 7);
  if (h < 5 && landF(u, v) < 140) return _tc.copy(TC.sand);
  if (h < 2.5 && riverEdge(u, v) < 26) return _tc.copy(TC.bank);
  if (v > 5300 && marshM(u, v) > 0.35) return _tc.copy(TC.marsh).lerp(TC.marsh2, n);
  if (h > 14) return _tc.copy(TC.hill).lerp(TC.forest2, smooth01((h - 14) / 30 + n * 0.4));
  if (isFarm(u, v)) return _tc.copy(FIELDS[(rnd2(Math.floor(u / 140), Math.floor(v / 100), 9) * FIELDS.length) | 0]);
  if (fbm(u / 500, v / 500, 71, 2) > 0.6) return _tc.copy(TC.forest).lerp(TC.forest2, n);
  return _tc.copy(TC.grass).lerp(TC.grass2, n);
}
function planes(geo, matl, list, out) {
  if (!list.length) return;
  const m = new THREE.InstancedMesh(geo, matl, list.length);
  list.forEach(([A, x, y, z], k) => { _dm.position.set(x, y, z); _dm.rotation.set(0, 0, 0); _dm.scale.set(1, 1, 1); _dm.updateMatrix(); m.setMatrixAt(k, _M.multiplyMatrices(affMatrix(A, _F), _dm.matrix)); });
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
function greenStrip(ax, i, j) { // rue supprimée entre deux pâtés : allée plantée
  for (let k = 0; k < 3; k++) { const a = (ax === 'x' ? i : j) * CELL + 12 + k * 13; if (ax === 'x') tree(a, j * CELL, -0.15, 0.85); else tree(i * CELL, a, -0.15, 0.85); }
}
function buildCell(i, j, RG0, IG, sws, BG) {
  if (nodeRoad(i, j)) addNode(IG, i, j);
  if (i < N) { const s = segX[i * NN + j]; if (s) { addSegX(s === 2 || kindAt(i, j - 1) !== K_URBAN && kindAt(i, j) !== K_URBAN ? BG : RG0, i, j, s); if (s === 2) bridgeDeco('x', i, j); } else if (kindAt(i, j - 1) === K_URBAN && kindAt(i, j) === K_URBAN && !bLM[i * N + j] && !bLM[i * N + j - 1]) greenStrip('x', i, j); }
  if (j < N) { const s = segZ[i * N + j]; if (s) { addSegZ(s === 2 || kindAt(i - 1, j) !== K_URBAN && kindAt(i, j) !== K_URBAN ? BG : RG0, i, j, s); if (s === 2) bridgeDeco('z', i, j); } else if (kindAt(i - 1, j) === K_URBAN && kindAt(i, j) === K_URBAN && !bLM[i * N + j] && !bLM[(i - 1) * N + j]) greenStrip('z', i, j); }
  if (i < N && j < N) {
    srand = mulberry(hash2(i, j, 1));
    const id = i * N + j, k = bKind[id], b = blockAt(i, j);
    if (k === K_URBAN && bLM[id]) { AFF = cellAff(i, j, bH[id]); buildLmCell(i, j); AFF = null; }
    else if (k === K_URBAN) { AFF = cellAff(i, j, bH[id]); buildBlock(b); sws.push([AFF, b.x0 + 18, CURB + 0.004, b.z0 + 18]); AFF = null; }
    else if (k === K_BEACH) buildBeach(b); else if (k === K_WILD) buildWild(b); else buildSea(b);
  }
}
const MAPS = 2, SEA_MAP = '#1f63ad';
const _sc1 = new THREE.Color('#9eeee6'), _sc2 = new THREE.Color('#2bb6e0'), _sc3 = new THREE.Color('#1f63ad'), _scT = new THREE.Color();
function seaCol(h) { // hauts-fonds turquoise → eau profonde
  const d = Math.round(clamp((WATER_Y - h) / 30, 0, 1) * 12) / 12;
  _scT.copy(d < 0.35 ? _sc1 : _sc2).lerp(d < 0.35 ? _sc2 : _sc3, d < 0.35 ? d / 0.35 : (d - 0.35) / 0.65);
  return '#' + _scT.getHexString();
}
function buildTerrain(ch) {
  const G = new Geo(), n = 20, cols = ch.tcols = [];
  G.grid(n, n, (a, b) => {
    const u = ch.x0 + a * CW, v = ch.z0 + b * CW, [x, z] = W2(u, v);
    let h = terrainH(u, v); const col = terrainCol(u, v, h).clone();
    if (h > WATER_Y + 0.3) { // ombrage selon la pente (soleil à l'ouest/sud)
      const gx = (terrainH(u + 3, v) - terrainH(u - 3, v)) / 6, gz = (terrainH(u, v + 3) - terrainH(u, v - 3)) / 6;
      col.multiplyScalar(0.86 + 0.24 * vnoise(u / 16, v / 16, 11));
      col.multiplyScalar(clamp(1 - 0.55 * gx + 0.3 * gz - 0.12 * Math.min(2, Math.hypot(gx, gz)), 0.55, 1.2));
    }
    cols.push(h < WATER_Y ? seaCol(h) : '#' + col.getHexString(THREE.SRGBColorSpace));
    if (surfAt(u, v)) h -= 0.35;
    return [x, h, z, 0, 0, col];
  });
  G.mesh(terMat, ch.meshes, true);
}
function drawChunkMap(ch) {
  const c = document.createElement('canvas'); c.width = c.height = CW * MAPS;
  const g = c.getContext('2d'); g.scale(MAPS, MAPS); g.translate(-ch.x0, -ch.z0);
  const n = 20, st = CW / n;
  for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { g.fillStyle = ch.tcols[b * (n + 1) + a]; g.fillRect(ch.x0 + a * st - st / 2, ch.z0 + b * st - st / 2, st + 0.5, st + 0.5); }
  for (let i = ch.ci * CS; i < Math.min(ch.ci * CS + CS, N + 1); i++) for (let j = ch.cj * CS; j < Math.min(ch.cj * CS + CS, N + 1); j++) {
    if (i < N && j < N && bKind[i * N + j] === K_URBAN) { g.fillStyle = '#d3d6da'; g.fillRect(i * CELL + HR, j * CELL + HR, 36, 36); }
    for (const [s, x, z, w, d] of [[segXAt(i, j), i * CELL + HR - 0.5, j * CELL - HR, 37, 14], [segZAt(i, j), i * CELL - HR, j * CELL + HR - 0.5, 14, 37], [nodeRoad(i, j), i * CELL - HR, j * CELL - HR, 14, 14]]) {
      if (!s) continue; g.fillStyle = s === 2 ? '#c8ced6' : '#44474d'; g.fillRect(x, z, w, d);
    }
  }
  for (const [x, z, w, d, col] of ch.rects) { g.fillStyle = shade(col, 0.88); g.fillRect(x, z, w, d); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.5; g.strokeRect(x, z, w, d); }
  return c;
}
function buildChunk(ci, cj) {
  const ch = { ci, cj, x0: ci * CW - HR, z0: cj * CW - HR, meshes: [], obs: [], rects: [], spots: [], cars: [], phones: [], golds: [], ph: [] };
  newBatches(); curObs = ch.obs; curRects = ch.rects; curSpots = ch.spots; curPhones = ch.ph;
  const RG = new Geo(), IG = new Geo(), BG = new Geo(), sws = [];
  for (let i = ci * CS; i < Math.min(ci * CS + CS, N + 1); i++) for (let j = cj * CS; j < Math.min(cj * CS + CS, N + 1); j++) buildCell(i, j, RG, IG, sws, BG);
  B_BOX.build(ch.meshes); B_CYL.build(ch.meshes); B_CYLG.build(ch.meshes); B_GLASS.build(ch.meshes); B_LIT.build(ch.meshes); for (const B of [B_LEAF, B_CONE, B_TRUNK, B_FROND, B_TUFT]) B.build(ch.meshes);
  RG.mesh(roadMat, ch.meshes); BG.mesh(bridgeMat, ch.meshes); IG.mesh(intMat, ch.meshes); planes(swGeo, swMat, sws, ch.meshes);
  buildTerrain(ch);
  curObs = curRects = curSpots = curPhones = null; AFF = null;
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
  for (const m of ch.meshes) { scene.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }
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
    let i, j;
    do { i = Math.floor(gs() * N); j = Math.floor(gs() * N); } while (bKind[i * N + j] !== K_URBAN || bLM[i * N + j]);
    const b = blockAt(i, j), side = Math.floor(gs() * 4), t = 6 + gs() * 24;
    const x = side % 2 ? b.x0 + (side === 1 ? 34.6 : 1.4) : b.x0 + t, z = side % 2 ? b.z0 + t : b.z0 + (side === 0 ? 1.4 : 34.6);
    const gb = { x, z, y: groundY(x, z), g: null, taken: false }; goldBricks.push(gb);
    const key = ckey(Math.floor(i / CS), Math.floor(j / CS));
    if (!GOLD_BY_CHUNK.has(key)) GOLD_BY_CHUNK.set(key, []); GOLD_BY_CHUNK.get(key).push(gb);
  }
}
/* carte du monde : relief tous les 25 m, quartiers, routes — dessinée dans les coordonnées du monde */
const WB0 = -500, WBS = CITY + 1000, WMP = 0.22, MG = 2 * N + 1;
const worldImg = document.createElement('canvas');
const MAPW = new Float32Array(MG * MG * 2), MAPCOL = new Array(MG * MG);
const MAP_TYPE_COL = {
  park: '#6fcf5c', playground: '#6fcf5c', plaza: '#ece5d7', parking: '#6b6f75', containers: '#7a7e84', glass: '#7fb0e0', roundTower: '#7fb0e0',
  hospital: '#ffffff', police: '#2f62b5', garage: '#6c6e68', court: '#c8553d', hotel: '#ffc4dc', terraceTower: '#eef2f4',
};
function buildWorldMap() {
  const H = new Float32Array(MG * MG);
  for (let a = 0; a < MG; a++) for (let b = 0; b < MG; b++) {
    const k = a * MG + b, [x, z] = W2(a * 25, b * 25); H[k] = terrainH(a * 25, b * 25); MAPW[k * 2] = x; MAPW[k * 2 + 1] = z;
  }
  for (let a = 0; a < MG; a++) for (let b = 0; b < MG; b++) {
    const k = a * MG + b, h = H[k];
    if (h < WATER_Y + 0.05) { MAPCOL[k] = h < -38 ? null : seaCol(h); continue; }
    const sx = H[Math.min(MG - 1, a + 1) * MG + b] - H[Math.max(0, a - 1) * MG + b], sz = H[a * MG + Math.min(MG - 1, b + 1)] - H[a * MG + Math.max(0, b - 1)];
    const sh = Math.round(clamp(1 - (sx + sz) * 0.006, 0.7, 1.2) * 10) / 10, u = a * 25, v = b * 25;
    const c = terrainCol(u, v, h).convertLinearToSRGB(), q = x => Math.min(255, Math.round(x * 255 * sh / 6) * 6);
    MAPCOL[k] = `rgb(${q(c.r)},${q(c.g)},${q(c.b)})`;
  }
  const S = Math.round(WBS * WMP); worldImg.width = worldImg.height = S;
  const g = worldImg.getContext('2d');
  g.fillStyle = SEA_MAP; g.fillRect(0, 0, S, S);
  g.setTransform(WMP, 0, 0, WMP, -WB0 * WMP, -WB0 * WMP);
  drawTerrainQuads(g, 0, MG - 1, 0, MG - 1, (x, z) => [x, z], 1.6);
  const P = (i, j) => { const k = (i * NN + j) * 2; return [LAT[k], LAT[k + 1]]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (bKind[i * N + j] !== K_URBAN) continue;
    const t = TYPES[bType[i * N + j]];
    g.fillStyle = bLM[i * N + j] ? LANDMARKS[bLM[i * N + j] - 1].col : MAP_TYPE_COL[t] || DKINDS[DISTRICTS[bDist[i * N + j]].k].col;
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill();
  }
  drawRoadLines(g, 0, N, 0, N, (x, z) => [x, z], 11);
  g.setTransform(1, 0, 0, 1, 0, 0);
}
// relief de la carte, regroupé par couleur pour aller vite
function drawTerrainQuads(g, a0, a1, b0, b1, T, pad) {
  const paths = new Map();
  for (let a = a0; a < a1; a++) for (let b = b0; b < b1; b++) {
    const col = MAPCOL[a * MG + b]; if (!col) continue;
    let P = paths.get(col); if (!P) paths.set(col, P = new Path2D());
    const q = (aa, bb) => { const k = (aa * MG + bb) * 2; return T(MAPW[k], MAPW[k + 1]); };
    const p0 = q(a, b), p1 = q(a + 1, b), p2 = q(a + 1, b + 1), p3 = q(a, b + 1);
    P.moveTo(p0[0], p0[1]); P.lineTo(p1[0], p1[1]); P.lineTo(p2[0], p2[1]); P.lineTo(p3[0], p3[1]); P.closePath();
  }
  g.lineJoin = 'round';
  for (const [col, P] of paths) { g.fillStyle = col; g.fill(P); g.strokeStyle = col; g.lineWidth = pad; g.stroke(P); }
}
function drawRoadLines(g, i0, i1, j0, j1, T, w) {
  for (const [want, col, ww] of [[1, '#55585e', w], [2, '#eef2f4', w * 1.25]]) {
    g.strokeStyle = col; g.lineWidth = ww; g.lineCap = 'square'; g.beginPath();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = (i * NN + j) * 2, [ax, az] = T(LAT[k], LAT[k + 1]);
      if (segXAt(i, j) === want) { const [bx, bz] = T(LAT[k + NN * 2], LAT[k + NN * 2 + 1]); g.moveTo(ax, az); g.lineTo(bx, bz); }
      if (segZAt(i, j) === want) { const [bx, bz] = T(LAT[k + 2], LAT[k + 3]); g.moveTo(ax, az); g.lineTo(bx, bz); }
    }
    g.stroke();
  }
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
    this.group = m.group; this.group.rotation.order = 'YXZ'; this.pitch = 0; this.roll = 0; this.body = m.body; this.wheels = m.wheels; this.driverFig = m.driver; this.seat = m.seat;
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
    { const fx = Math.sin(this.h), fz = Math.cos(this.h), L = 1.8, Wd = 1.0;
      const pt = clamp(Math.atan2(groundY(this.x + fx * L, this.z + fz * L) - groundY(this.x - fx * L, this.z - fz * L), 2 * L), -0.35, 0.35);
      const rl = clamp(Math.atan2(groundY(this.x + fz * Wd, this.z - fx * Wd) - groundY(this.x - fz * Wd, this.z + fx * Wd), 2 * Wd), -0.3, 0.3);
      const k = Math.min(1, dt * 10 + (dt === 0 ? 1 : 0)); this.pitch = lerp(this.pitch, pt, k); this.roll = lerp(this.roll, rl, k); }
    { const [wx, wz] = W2(this.x, this.z); this.group.position.set(wx, this.y, wz); }
    this.group.rotation.set(-this.pitch, this.h + rotAt(this.x, this.z), this.roll);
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
  // après un choc : la voiture tourne sur elle-même (c.w) et glisse (adhérence réduite pendant slipT)
  c.w = (c.w || 0) * Math.exp(-(c.slipT > 0 ? 1.6 : 4.5) * dt);
  c.h = wrapA(c.h - yaw * dt + c.w * dt);
  if (c.slipT > 0) c.slipT -= dt;
  vr -= vr * Math.min(1, (inp.hb ? 1.1 : T.grip) * (c.slipT > 0 ? 0.22 : 1) * dt);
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
      const dvx = -1.2 * vn * res.nx, dvz = -1.2 * vn * res.nz;
      // frottement le long du mur + rotation due au point d'impact décentré
      const tx = -res.nz, tz = res.nx, vt = c.vx * tx + c.vz * tz;
      c.vx += dvx - tx * vt * 0.25; c.vz += dvz - tz * vt * 0.25;
      const rx = (res.x - res.nx * r) - c.x, rz = (res.z - res.nz * r) - c.z;
      c.w = (c.w || 0) + clamp((rz * dvx - rx * dvz) * 0.12, -3, 3);
      const imp = -vn;
      if (imp > 5) c.slipT = Math.max(c.slipT || 0, 0.25 + imp * 0.02);
      if (imp > 10) {
        damageCar(c, (imp - 10) * 1.3, res.x - res.nx * r, res.z - res.nz * r);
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
          // impulsion selon les masses (choc peu élastique) + frottement tangentiel + couple au point de contact
          const jimp = -(1.18) * rv / (1 / ma + 1 / mb);
          const tx = -dz, tz = dx, rt = (b.vx - a.vx) * tx + (b.vz - a.vz) * tz;
          const jt = clamp(-rt / (1 / ma + 1 / mb) * 0.35, -Math.abs(jimp) * 0.5, Math.abs(jimp) * 0.5);
          const Jx = jimp * dx + jt * tx, Jz = jimp * dz + jt * tz;
          a.vx -= Jx / ma; a.vz -= Jz / ma; b.vx += Jx / mb; b.vz += Jz / mb;
          const px = (ca[0] + cb[0]) / 2, pz = (ca[1] + cb[1]) / 2;
          const Ia = ma * (a.T.len ** 2 + a.T.wid ** 2) / 12, Ib = mb * (b.T.len ** 2 + b.T.wid ** 2) / 12;
          const rax = px - a.x, raz = pz - a.z, rbx = px - b.x, rbz = pz - b.z;
          a.w = (a.w || 0) + clamp((raz * -Jx - rax * -Jz) / Ia * 0.3, -4, 4);
          b.w = (b.w || 0) + clamp((rbz * Jx - rbx * Jz) / Ib * 0.3, -4, 4);
          const imp = -rv;
          if (imp > 4) { const sl = 0.3 + imp * 0.025; a.slipT = Math.max(a.slipT || 0, sl); b.slipT = Math.max(b.slipT || 0, sl); }
          if (imp > 9) {
            damageCar(a, (imp - 9) * 1.1, px, pz);
            damageCar(b, (imp - 9) * 1.1);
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
  const list = [], fl = root.getWorldPosition(new THREE.Vector3()).y;
  root.traverse(o => { if (o.isMesh && !o.userData.isXr) { let v = true, p = o; while (p) { if (!p.visible) { v = false; break; } p = p.parent; } if (v) list.push(o); } });
  for (const m of list) {
    const d = new THREE.Mesh(m.geometry, m.material);
    m.matrixWorld.decompose(d.position, d.quaternion, d.scale);
    d.castShadow = true; scene.add(d);
    debris.push({
      m: d, fl, vx: vx * 0.6 + (R() - 0.5) * 9 * power, vy: 3 + R() * 7 * power, vz: vz * 0.6 + (R() - 0.5) * 9 * power,
      ax: (R() - 0.5) * 14, ay: (R() - 0.5) * 14, az: (R() - 0.5) * 14, life: 4 + R() * 2, s0: d.scale.clone(),
    });
  }
  while (debris.length > 450) { const o = debris.shift(); scene.remove(o.m); }
}
const sparkGeo = rbox(0.4, 0.24, 0.4, 0.04);
function sparks(x, z, color, n) {
  for (let i = 0; i < n; i++) {
    const fl = groundY(x, z), [wx, wz] = W2(x, z), d = mesh(sparkGeo, color); d.position.set(wx, fl + 1 + R(), wz); scene.add(d);
    debris.push({ m: d, fl, vx: (R() - 0.5) * 10, vy: 3 + R() * 5, vz: (R() - 0.5) * 10, ax: R() * 10, ay: R() * 10, az: 0, life: 1.5 + R(), s0: d.scale.clone() });
  }
}
function updateDebris(dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const o = debris[i], p = o.m.position;
    o.vy -= 26 * dt; p.x += o.vx * dt; p.y += o.vy * dt; p.z += o.vz * dt;
    o.m.rotation.x += o.ax * dt; o.m.rotation.y += o.ay * dt; o.m.rotation.z += o.az * dt;
    const gy = o.fl + 0.15;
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
  const [wx, wz] = W2(x, z); m.position.set(wx + (R() - 0.5), y, wz + (R() - 0.5)); m.rotation.set(R() * 3, R() * 3, 0);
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

/* --------------------------- TRACES AU SOL --------------------------- */
// traces de pneus, sang : des quads posés au sol dans des InstancedMesh « anneau » (les plus anciennes sont recyclées)
const _km = new THREE.Matrix4(), _kq = new THREE.Quaternion(), _kp = new THREE.Vector3(), _ks = new THREE.Vector3(), _ky = new THREE.Vector3(0, 1, 0), _kc = new THREE.Color();
function decalPool(geo, n, matOpt) {
  const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, ...matOpt });
  const im = new THREE.InstancedMesh(geo, m, n); im.count = 0; im.frustumCulled = false; im.renderOrder = 1; im.receiveShadow = true;
  for (let i = 0; i < n; i++) im.setColorAt(i, _kc.set('#ffffff'));
  scene.add(im);
  return { im, n, i: 0 };
}
function addDecal(pool, x, z, ang, w, l, col, lift = 0.04) {
  const [wx, wz] = W2(x, z);
  _kp.set(wx, groundY(x, z) + lift, wz); _kq.setFromAxisAngle(_ky, ang + rotAt(x, z)); _ks.set(w, 1, l);
  pool.im.setMatrixAt(pool.i, _km.compose(_kp, _kq, _ks));
  pool.im.setColorAt(pool.i, _kc.set(col));
  pool.i = (pool.i + 1) % pool.n; pool.im.count = Math.max(pool.im.count, pool.i === 0 ? pool.n : pool.i);
  pool.im.instanceMatrix.needsUpdate = true; pool.im.instanceColor.needsUpdate = true;
}
const SKID = decalPool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 2400, { color: '#ffffff', roughness: 0.95, opacity: 0.6 });
const BLOOD = decalPool(new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2), 500, { color: '#ffffff', roughness: 0.25, metalness: 0.1, opacity: 0.92 });
const BLOOD_COLS = ['#8a0a0a', '#a31212', '#6e0707', '#b01818'];
function bloodSplat(x, z, size = 1, dirx = 0, dirz = 0) {
  addDecal(BLOOD, x, z, R() * 6, 1.6 * size, 1.3 * size, pick(BLOOD_COLS), 0.05);
  for (let k = 0; k < 6; k++) {
    const a = R() * 6.28, d = R() * 1.2 * size;
    addDecal(BLOOD, x + Math.cos(a) * d + dirx * k * 0.35, z + Math.sin(a) * d + dirz * k * 0.35, R() * 6, (0.2 + R() * 0.5) * size, (0.2 + R() * 0.5) * size, pick(BLOOD_COLS), 0.052);
  }
}
// pour chaque voiture proche : traces des roues arrière quand elle dérape / freine fort, et traces rouges après un piéton
function updateSkids(dt) {
  const p = ppos(); let screech = 0;
  for (const c of cars) {
    if (c.exploded || Math.abs(c.x - p.x) > 120 || Math.abs(c.z - p.z) > 120) { c.skid = null; continue; }
    const sp = c.speed, inp = c.inp || {};
    const slide = sp > 4 && (c.drift > 3.2 || (inp.hb && sp > 6) || (inp.t < 0 && c.vf > 9) || c.slipT > 0);
    if (c.bloodT > 0) c.bloodT -= dt;
    if (!slide && !(c.bloodT > 0 && sp > 2)) { c.skid = null; continue; }
    if (c === player.car && slide) screech = Math.min(1, Math.max(c.drift / 10, inp.hb ? 0.6 : 0.4));
    const fx = Math.sin(c.h), fz = Math.cos(c.h), back = c.T.len / 2 - 0.95, half = c.T.wid / 2 - 0.25;
    const pts = [-1, 1].map(s => [c.x - fx * back + fz * half * s, c.z - fz * back - fx * half * s]);
    if (c.skid) {
      for (let k = 0; k < 2; k++) {
        const [ax, az] = c.skid[k], [bx, bz] = pts[k], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
        if (l < 0.3) continue;
        if (l < 4) addDecal(SKID, (ax + bx) / 2, (az + bz) / 2, Math.atan2(dx, dz), 0.42, l + 0.06, c.bloodT > 0 && !slide ? '#5a0707' : '#141414', 0.035);
        c.skid[k] = pts[k];
      }
    } else c.skid = pts;
  }
  sfx.screech(screech);
}

/* -------------------------- CRASSE URBAINE -------------------------- */
// déchets au sol (papiers, flaques sales), sacs-poubelle contre les immeubles et vapeur qui sort des plaques d'égout,
// générés de façon déterministe autour du joueur, pâté de maisons par pâté de maisons
const LITTER = decalPool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 1800, { color: '#ffffff', roughness: 0.9, opacity: 0.85 });
const STAIN = decalPool(new THREE.CircleGeometry(0.5, 16).rotateX(-Math.PI / 2), 1800, { color: '#ffffff', roughness: 0.5, opacity: 0.38 });
const BAGS = (() => {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.28, metalness: 0.05 });
  const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), m, 900); im.count = 0; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true;
  for (let i = 0; i < 900; i++) im.setColorAt(i, _kc.set('#1b1b1b'));
  scene.add(im); return { im, n: 900, i: 0 };
})();
function addBag(x, z, sc, col) {
  const [wx, wz] = W2(x, z);
  _kp.set(wx, groundY(x, z) + 0.3 * sc, wz); _kq.setFromAxisAngle(_ky, R() * 6); _ks.set(sc * (0.9 + R() * 0.3), sc * 0.75, sc * (0.9 + R() * 0.3));
  BAGS.im.setMatrixAt(BAGS.i, _km.compose(_kp, _kq, _ks)); BAGS.im.setColorAt(BAGS.i, _kc.set(col));
  BAGS.i = (BAGS.i + 1) % BAGS.n; BAGS.im.count = Math.max(BAGS.im.count, BAGS.i === 0 ? BAGS.n : BAGS.i);
  BAGS.im.instanceMatrix.needsUpdate = true; BAGS.im.instanceColor.needsUpdate = true;
}
const grimeDone = new Set(), vents = [];
function grimeBlock(i, j) {
  const rr = (k) => rnd2(i, j, 900 + k);
  const b = blockAt(i, j); let k = 0;
  // papiers et détritus sur le trottoir
  for (let n = 0; n < 14; n++, k += 3) {
    const side = Math.floor(rr(k) * 4), t = 1 + rr(k + 1) * 34, o = 0.3 + rr(k + 2) * 2.4;
    const x = side === 0 ? b.x0 + t : side === 1 ? b.x0 + 36 - o : side === 2 ? b.x0 + t : b.x0 + o;
    const z = side === 0 ? b.z0 + o : side === 1 ? b.z0 + t : side === 2 ? b.z0 + 36 - o : b.z0 + t;
    const c = rr(k + 40);
    if (c < 0.55) addDecal(LITTER, x, z, rr(k + 41) * 6, 0.25 + rr(k + 42) * 0.35, 0.3 + rr(k + 43) * 0.4, pick(['#cfc8b4', '#e8e2d0', '#b5ad98', '#d8c07a', '#a83a2a']), 0.045);
    else addDecal(STAIN, x, z, rr(k + 41) * 6, 0.8 + rr(k + 42) * 1.8, 0.6 + rr(k + 43) * 1.4, pick(['#2b2822', '#3a342a', '#24221e']), 0.042);
  }
  // sacs-poubelle entassés contre les façades
  for (let n = 0; n < 3; n++, k += 3) {
    if (rr(k) < 0.35) continue;
    const side = Math.floor(rr(k + 1) * 4), t = 4 + rr(k + 2) * 28;
    const x = side === 0 ? b.x0 + t : side === 1 ? b.x0 + 33.6 : side === 2 ? b.x0 + t : b.x0 + 2.4;
    const z = side === 0 ? b.z0 + 2.4 : side === 1 ? b.z0 + t : side === 2 ? b.z0 + 33.6 : b.z0 + t;
    const cnt = 2 + Math.floor(rr(k + 50) * 4);
    for (let m = 0; m < cnt; m++) addBag(x + (rr(k + 60 + m) - 0.5) * 1.6, z + (rr(k + 70 + m) - 0.5) * 1.6, 0.8 + rr(k + 80 + m) * 0.5, pick(['#141414', '#1b1b1b', '#22262b', '#2a3326']));
  }
  // flaques et taches d'huile sur la chaussée
  for (let n = 0; n < 4; n++, k += 3) addDecal(STAIN, b.x0 - 3.5 + rr(k) * 3, b.z0 + rr(k + 1) * 36, rr(k + 2) * 6, 1.5 + rr(k + 3) * 2, 1 + rr(k + 4) * 2, '#1c1b19', 0.03);
  // une plaque d'égout qui fume sur la rue d'un pâté sur trois
  if (rr(500) < 0.35 && !vents.some(o => o.id === i * N + j)) {
    const v = { id: i * N + j, x: i * CELL + (rr(503) - 0.5) * 4, z: j * CELL + HR + 6 + rr(501) * 24, t: rr(502) * 0.5 };
    v.g = makeManhole(v.x, v.z); addDecal(STAIN, v.x, v.z, 0, 2.2, 2.2, '#1a1918', 0.03);
    vents.push(v);
  }
}
// plaque d'égout en fonte : disque, rebord et motif en relief
const manholeMat = new THREE.MeshStandardMaterial({ color: '#3b3936', metalness: 0.25, roughness: 0.75 }), manholeHiMat = new THREE.MeshStandardMaterial({ color: '#6a665e', metalness: 0.35, roughness: 0.5 });
const manholeGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.05, 28), manholeRimGeo = new THREE.TorusGeometry(0.64, 0.05, 6, 28).rotateX(Math.PI / 2);
const manholeBarGeo = new THREE.BoxGeometry(1.05, 0.03, 0.08), manholeRingGeo = new THREE.TorusGeometry(0.4, 0.035, 4, 24).rotateX(Math.PI / 2), manholeDotGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8);
function makeManhole(x, z) {
  const g = new THREE.Group();
  const d = new THREE.Mesh(manholeGeo, manholeMat); d.position.y = 0.02; d.receiveShadow = true; g.add(d);
  const rim = new THREE.Mesh(manholeRimGeo, manholeHiMat); rim.position.y = 0.03; rim.scale.y = 0.3; g.add(rim);
  const ring2 = new THREE.Mesh(manholeRingGeo, manholeHiMat); ring2.position.y = 0.05; ring2.scale.y = 0.4; g.add(ring2);
  for (let k = -2; k <= 2; k++) { const b = new THREE.Mesh(manholeBarGeo, manholeHiMat); b.position.set(0, 0.055, k * 0.2); b.scale.x = Math.sqrt(1 - (k * 0.2 / 0.58) ** 2); g.add(b); }
  for (const [a, b2] of [[0.42, 0], [-0.42, 0]]) { const o = new THREE.Mesh(manholeDotGeo, manholeHiMat); o.position.set(a, 0.05, b2); g.add(o); }
  const [wx, wz] = W2(x, z); g.position.set(wx, groundY(x, z), wz); g.rotation.y = rotAt(x, z) + R() * 3; scene.add(g);
  return g;
}
// vapeur : particules douces (points texturés en dégradé) qui montent, s'élargissent et s'effacent
const STEAM_N = 500;
const steam = (() => {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(STEAM_N * 3), size = new Float32Array(STEAM_N), alpha = new Float32Array(STEAM_N);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1)); geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uH: { value: 800 }, uCol: { value: new THREE.Color('#d8dade') } },
    vertexShader: `attribute float size; attribute float alpha; uniform float uH; varying float vA;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = size * projectionMatrix[1][1] * uH * 0.5 / max(0.1, -mv.z); vA = alpha; }`,
    fragmentShader: `uniform vec3 uCol; varying float vA;
      void main() { vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard;
        float a = (1.0 - d * d) * (1.0 - d) ; gl_FragColor = vec4(uCol, a * vA); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 3; scene.add(pts);
  return { geo, mat, pos, size, alpha, p: Array.from({ length: STEAM_N }, () => ({ life: 0 })), i: 0 };
})();
function emitSteam(x, y, z) {
  const k = steam.i; steam.i = (steam.i + 1) % STEAM_N;
  const o = steam.p[k];
  Object.assign(o, { x: x + (R() - 0.5) * 0.5, y, z: z + (R() - 0.5) * 0.5, vx: (R() - 0.5) * 0.25, vz: (R() - 0.5) * 0.25, vy: 0.9 + R() * 0.5, age: 0, life: 1.6 + R() * 1.1, s0: 0.35 + R() * 0.2 });
}
function updateSteam(dt) {
  const wind = 0.9 + ENV.rain * 0.6 + ENV.storm * 0.8;
  for (let k = 0; k < STEAM_N; k++) {
    const o = steam.p[k];
    if (o.life <= 0 || o.age >= o.life) { steam.alpha[k] = 0; steam.size[k] = 0; continue; }
    o.age += dt; const t = o.age / o.life;
    o.vy *= Math.exp(-0.6 * dt); o.x += (o.vx + wind * t) * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    steam.pos[k * 3] = o.x; steam.pos[k * 3 + 1] = o.y; steam.pos[k * 3 + 2] = o.z;
    steam.size[k] = o.s0 + t * 1.5;
    const fin = Math.min(1, Math.max(0, (t - 0.04) / 0.22));
    steam.alpha[k] = 0.42 * fin * (1 - t) * (1 - t);
  }
  steam.geo.attributes.position.needsUpdate = steam.geo.attributes.size.needsUpdate = steam.geo.attributes.alpha.needsUpdate = true;
  steam.mat.uniforms.uH.value = renderer.domElement.height;
  const l = clamp(LOOK.uLevel.value, 0.25, 1); steam.mat.uniforms.uCol.value.setRGB(0.86 * l, 0.87 * l, 0.89 * l);
}
function updateGrime(dt) {
  const p = ppos(), ci = Math.floor(p.x / CELL), cj = Math.floor(p.z / CELL);
  for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) {
    if (i < 0 || j < 0 || i >= N || j >= N) continue;
    const id = i * N + j;
    if (grimeDone.has(id) || bKind[id] !== K_URBAN || bLM[id] || !isLoadedAt(i * CELL + 25, j * CELL + 25)) continue;
    grimeDone.add(id); grimeBlock(i, j);
  }
  if (grimeDone.size > 600) { grimeDone.clear(); }
  for (let v = vents.length - 1; v >= 0; v--) {
    const o = vents[v];
    if (Math.abs(o.x - p.x) > 400 || Math.abs(o.z - p.z) > 400) { scene.remove(o.g); vents.splice(v, 1); continue; }
    o.t -= dt;
    if (o.t <= 0 && Math.abs(o.x - p.x) < 90 && Math.abs(o.z - p.z) < 90) {
      o.t = 0.07 + R() * 0.06;
      const [wx, wz] = W2(o.x, o.z); emitSteam(wx, groundY(o.x, o.z) + 0.1, wz);
    }
  }
  updateSteam(dt);
}

/* ------------------------------ PEDS ------------------------------ */
// états : walk (trottoir), chat (discute en groupe), flee (fuit une menace), fall (renversé / éjecté), dead (cadavre)
const peds = [], corpses = [];
let pedVoiceT = 0;
function cornerOf(bi, bj, k) {
  const x0 = bi * CELL + HR + 1.6, x1 = bi * CELL + CELL - HR - 1.6, z0 = bj * CELL + HR + 1.6, z1 = bj * CELL + CELL - HR - 1.6;
  return k === 0 ? [x0, z0] : k === 1 ? [x1, z0] : k === 2 ? [x1, z1] : [x0, z1];
}
// une réplique de piéton, volume selon la distance au joueur
function pedSay(q, kind, force) {
  if (!VOICE_DATA || (!force && pedVoiceT > 0)) return;
  const pp = ppos(), d = Math.hypot(q.x - pp.x, q.z - pp.z);
  if (d > 45) return;
  const sp = VOICE_DATA.peds.find(s => s.id === q.voice); if (!sp) return;
  const i = Math.floor(R() * sp.lines[kind].length), buf = sfx.voiceBuf(voiceUrl(sp.id, kind, i));
  if (!buf) return;
  sfx.playVoice(buf, { vol: clamp(1.4 - d / 35, 0.15, 1) * (kind === 'chat' ? 0.7 : 1.1), rate: voiceRate(sp) * (0.95 + R() * 0.1) });
  pedVoiceT = kind === 'chat' ? 6 : 1.6;
}
class Ped {
  constructor(bi, bj, colors, at) {
    this.fig = makeFigure(colors || {}); this.fig.group.rotation.order = 'YXZ'; scene.add(this.fig.group);
    this.bi = bi; this.bj = bj; this.dir = R() < 0.5 ? 1 : -1; this.idx = Math.floor(R() * 4);
    this.speed = 1.7 + R() * 0.9; this.wait = 0; this.cross = null; this.run = 0; this.h = 0;
    this.st = 'walk'; this.t = 0; this.social = 5 + R() * 10; this.voice = R() < 0.5 ? 'pm' : 'pf'; this.seed = R() * 10; this.fa = (R() - 0.5) * 1.2;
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
  // fuir une menace (coups de feu, explosion, conduite folle…)
  scare(x, z, t = 6, kind = 'panic') {
    if (this.st === 'fall' || this.st === 'dead') return;
    const was = this.st === 'flee';
    if (this.st === 'chat') this.endChat();
    this.st = 'flee'; this.tx = x; this.tz = z; this.t = Math.max(was ? this.t : 0, t);
    if (!was && R() < 0.5) pedSay(this, kind);
  }
  endChat() { if (this.group) { for (const o of this.group) if (o !== this && o.st === 'chat') { o.group = null; o.st = 'walk'; } } this.group = null; this.st = 'walk'; }
  // retourne sur le trottoir du pâté de maisons où il se trouve
  rejoin() {
    this.st = 'walk'; this.wait = 0;
    const bi = clamp(Math.floor(this.x / CELL), 0, N - 1), bj = clamp(Math.floor(this.z / CELL), 0, N - 1);
    if (bKind[bi * N + bj] !== K_URBAN) { this.gone = true; return; }
    this.bi = bi; this.bj = bj;
    const [x0, z0] = cornerOf(bi, bj, 0), [x1, z1] = cornerOf(bi, bj, 2);
    let px = clamp(this.x, x0, x1), pz = clamp(this.z, z0, z1);
    if (px > x0 && px < x1 && pz > z0 && pz < z1) { const m = Math.min(px - x0, x1 - px, pz - z0, z1 - pz); if (m === px - x0) px = x0; else if (m === x1 - px) px = x1; else if (m === pz - z0) pz = z0; else pz = z1; }
    let best = 0, bd = 1e9;
    for (let k = 0; k < 4; k++) { const c = cornerOf(bi, bj, k), d = Math.hypot(c[0] - px, c[1] - pz); if (d < bd) { bd = d; best = k; } }
    this.cross = { bi, bj, k: best, t: [px, pz] };
  }
  move(tx, tz, sp, dt) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 1e-3) return d;
    const st = Math.min(d, sp * dt);
    this.x += dx / d * st; this.z += dz / d * st;
    this.h += wrapA(Math.atan2(dx, dz) - this.h) * Math.min(1, dt * 10);
    return d;
  }
  update(dt) {
    const f = this.fig;
    if (this.st === 'dead') return;
    if (this.st === 'fall') return this.updFall(dt);
    // conduite dangereuse à proximité → s'écarte, râle, ou panique
    const pc = player.car;
    if (pc && pc.speed > 10 && this.st !== 'flee') {
      const d = Math.hypot(pc.x - this.x, pc.z - this.z);
      if (d < 10) { if (pc.speed > 22 || d < 4) this.scare(pc.x, pc.z, 3, d < 4 ? 'angry' : 'panic'); else this.run = 1.5; }
    }
    if (this.st === 'flee') {
      this.t -= dt;
      const ax = this.x - this.tx, az = this.z - this.tz, l = Math.hypot(ax, az) || 1;
      const a = Math.atan2(ax / l, az / l) + this.fa;
      const nx = this.x + Math.sin(a) * 5, nz = this.z + Math.cos(a) * 5;
      this.move(nx, nz, this.speed * 3.1, dt);
      const r = resolveCircle(this.x, this.z, 0.5); if (r.hit) { this.x = r.x; this.z = r.z; this.fa += dt * 2.5 * (this.seed > 5 ? 1 : -1); }
      // bras levés en courant
      animFigure(f, this.speed * 3.1, dt); f.armL.rotation.x = f.armR.rotation.x = -2.6 + Math.sin(gameTime * 14 + this.seed) * 0.3;
      if (this.t <= 0) this.rejoin();
      return this.place();
    }
    if (this.st === 'chat') {
      this.t -= dt;
      if (this.gc) this.h += wrapA(Math.atan2(this.gc[0] - this.x, this.gc[1] - this.z) - this.h) * Math.min(1, dt * 6);
      animFigure(f, 0, dt); f.legL.rotation.x *= 0.8; f.legR.rotation.x *= 0.8;
      // celui qui parle fait des gestes
      const talking = Math.floor((gameTime + this.seed) / 2.2) % (this.group ? this.group.length : 2) === (this.group ? this.group.indexOf(this) : 0);
      f.armR.rotation.x = talking ? -0.7 + Math.sin(gameTime * 6 + this.seed) * 0.45 : lerp(f.armR.rotation.x, 0, dt * 5);
      f.armL.rotation.x = talking ? -0.3 + Math.sin(gameTime * 5 + this.seed * 2) * 0.3 : lerp(f.armL.rotation.x, 0, dt * 5);
      if (talking && R() < dt * 0.15) pedSay(this, 'chat');
      if (this.t <= 0) { this.endChat(); this.social = 20 + R() * 25; }
      return this.place();
    }
    // --- marche normale ---
    if (this.wait > 0) { this.wait -= dt; animFigure(f, 0, dt); f.legL.rotation.x *= 0.8; f.legR.rotation.x *= 0.8; this.place(); return; }
    this.social -= dt;
    const tgt = this.cross ? this.cross.t : cornerOf(this.bi, this.bj, this.idx);
    // avant de traverser : attend qu'aucune voiture n'arrive
    if (this.cross && this.cross.road && !this.cross.go) {
      const busy = cars.some(c => !c.exploded && c.speed > 3 && Math.hypot(c.x - this.x, c.z - this.z) < 16);
      this.cross.wt = (this.cross.wt || 0) + dt;
      if (busy && this.cross.wt < 6) { animFigure(f, 0, dt); f.legL.rotation.x *= 0.8; f.legR.rotation.x *= 0.8; this.h += wrapA(Math.atan2(tgt[0] - this.x, tgt[1] - this.z) - this.h) * Math.min(1, dt * 4); return this.place(); }
      this.cross.go = true;
    }
    const sp = this.speed * (this.run > 0 ? 2.8 : 1);
    if (this.run > 0) this.run -= dt;
    const d = Math.hypot(tgt[0] - this.x, tgt[1] - this.z);
    if (d < 0.3) {
      if (this.cross) { this.bi = this.cross.bi; this.bj = this.cross.bj; this.idx = this.cross.k; this.cross = null; this.idx = (this.idx + this.dir + 4) % 4; }
      else if (R() < 0.3) {
        const k = this.idx, opts = [];
        const xn = (k === 0 || k === 3) ? -1 : 1, zn = (k === 0 || k === 1) ? -1 : 1;
        if (this.bi + xn >= 0 && this.bi + xn < N && bKind[(this.bi + xn) * N + this.bj] === K_URBAN) opts.push({ bi: this.bi + xn, bj: this.bj, k: [1, 0, 3, 2][k] });
        if (this.bj + zn >= 0 && this.bj + zn < N && bKind[this.bi * N + this.bj + zn] === K_URBAN) opts.push({ bi: this.bi, bj: this.bj + zn, k: [3, 2, 1, 0][k] });
        if (opts.length) { const o = pick(opts); o.t = cornerOf(o.bi, o.bj, o.k); o.road = true; this.cross = o; }
        else this.idx = (this.idx + this.dir + 4) % 4;
      } else {
        if (R() < 0.1) this.dir = -this.dir;
        this.idx = (this.idx + this.dir + 4) % 4;
        if (R() < 0.15) this.wait = 1 + R() * 2;
      }
    } else this.move(tgt[0], tgt[1], sp, dt);
    // rencontre un autre passant → s'arrêtent pour discuter
    if (this.social <= 0 && !this.cross) {
      for (const o of peds) {
        if (o === this || o.st !== 'walk' || o.cross || o.social > 0) continue;
        if (Math.abs(o.x - this.x) < 1.8 && Math.abs(o.z - this.z) < 1.8) { startChat([this, o], 5 + R() * 8); break; }
      }
      if (this.st === 'walk') this.social = 2 + R() * 4;
    }
    animFigure(f, sp, dt);
    this.place();
  }
  updFall(dt) {
    const f = this.fig; this.t += dt;
    if (this.t < 0.45) {
      this.x += this.vx * dt; this.z += this.vz * dt; this.vx *= Math.exp(-3 * dt); this.vz *= Math.exp(-3 * dt);
      const r = resolveCircle(this.x, this.z, 0.5); this.x = r.x; this.z = r.z;
      f.group.rotation.x = -Math.PI / 2 * Math.min(1, this.t / 0.4);
      f.armL.rotation.x = f.armR.rotation.x = -2.2; f.legL.rotation.x = 0.4; f.legR.rotation.x = -0.3;
    } else if (this.t < 1.6) { f.group.rotation.x = -Math.PI / 2; f.armL.rotation.x = lerp(f.armL.rotation.x, -0.4, dt * 4); f.armR.rotation.x = lerp(f.armR.rotation.x, -0.4, dt * 4); }
    else if (this.t < 2.1) { f.group.rotation.x = -Math.PI / 2 * (1 - (this.t - 1.6) / 0.5); poseStand(f); }
    else { f.group.rotation.x = 0; this.scare(player.x, player.z, 7, 'angry'); return this.place(); }
    this.place(f.group.rotation.x < -0.2 ? 0.25 * Math.sin(-f.group.rotation.x) : 0);
  }
  place(lift = 0) { const [wx, wz] = W2(this.x, this.z); this.fig.group.position.set(wx, groundY(this.x, this.z) + lift, wz); this.fig.group.rotation.y = this.h + rotAt(this.x, this.z); }
}
function startChat(list, t) {
  const cx = list.reduce((s, q) => s + q.x, 0) / list.length, cz = list.reduce((s, q) => s + q.z, 0) / list.length;
  for (const q of list) { q.st = 'chat'; q.t = t; q.group = list; q.gc = [cx, cz]; q.social = 1e9; }
}
// panique générale autour d'un point (tirs, explosion, meurtre…)
function alarm(x, z, r, t = 7) {
  for (const q of peds) { const d = Math.hypot(q.x - x, q.z - z); if (d < r) q.scare(x, z, t * (1 - d / r * 0.4)); }
}
function removePed(p) { const i = peds.indexOf(p); if (i >= 0) peds.splice(i, 1); }
// cadavre : allongé sur le dos ; écrasé par une voiture il est aplati. Mare de sang dessous.
function corpse(p, vx, vz, squash) {
  removePed(p);
  const f = p.fig, g = f.group; p.st = 'dead';
  poseStand(f);
  f.armL.rotation.z = -1.1 + R() * 0.4; f.armR.rotation.z = 1.1 - R() * 0.4; f.legL.rotation.z = -0.25; f.legR.rotation.z = 0.3;
  const sl = Math.hypot(vx, vz);
  if (sl > 0.5) p.h = Math.atan2(vx, vz) + Math.PI;
  if (squash) { p.x += vx * 0.08; p.z += vz * 0.08; }
  g.rotation.order = 'YXZ'; g.rotation.x = -Math.PI / 2;
  if (squash) g.scale.set(1.3, 1.12, 0.16);
  p.place(squash ? 0.06 : 0.27);
  bloodSplat(p.x, p.z, squash ? 1.5 : 1.1, sl > 0.5 ? vx / sl : 0, sl > 0.5 ? vz / sl : 0);
  corpses.push({ p, t: 90 });
  while (corpses.length > 30) scene.remove(corpses.shift().p.fig.group);
  alarm(p.x, p.z, 26);
}
function updateCorpses(dt) {
  const pp = ppos();
  for (let i = corpses.length - 1; i >= 0; i--) {
    const c = corpses[i]; c.t -= dt;
    if (c.t <= 0 || Math.hypot(c.p.x - pp.x, c.p.z - pp.z) > 220) { scene.remove(c.p.fig.group); corpses.splice(i, 1); }
  }
}
function killPed(p, vx, vz, how = 'blast') {
  if (how === 'blast') {
    shatter(p.fig.group, vx, vz, 1.1); scene.remove(p.fig.group); removePed(p);
    bloodSplat(p.x, p.z, 1.2); alarm(p.x, p.z, 30);
  } else corpse(p, vx, vz, how === 'car');
  sfx.splat(how === 'car');
}
function spawnPed(minD, maxD) {
  const p = ppos(), ri = Math.ceil(maxD / CELL) + 1;
  for (let t = 0; t < 30; t++) {
    const bi = Math.floor(p.x / CELL) + Math.floor(R() * (2 * ri + 1)) - ri, bj = Math.floor(p.z / CELL) + Math.floor(R() * (2 * ri + 1)) - ri;
    if (bi < 0 || bj < 0 || bi >= N || bj >= N || bKind[bi * N + bj] !== K_URBAN || bLM[bi * N + bj] || !isLoadedAt(bi * CELL + 25, bj * CELL + 25)) continue;
    const d = Math.hypot(bi * CELL + 25 - p.x, bj * CELL + 25 - p.z);
    if (d < minD || d > maxD) continue;
    const q = new Ped(bi, bj);
    // quelques passants apparaissent en petit groupe qui discute
    if (R() < 0.12) {
      const n = R() < 0.6 ? 1 : 2, list = [q];
      for (let k = 0; k < n; k++) {
        const o = new Ped(bi, bj); const a = (k + 1) * 2.1 + R();
        o.x = q.x + Math.sin(a) * 1.3; o.z = q.z + Math.cos(a) * 1.3; o.idx = q.idx; o.dir = q.dir; list.push(o);
      }
      startChat(list, 15 + R() * 25);
    }
    return q;
  }
}
function ejectDriver(c) {
  if (!c.driverFig || !c.driverFig.group.visible) return;
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  const x = c.x + fz * 2.2, z = c.z - fx * 2.2;
  const bi = clamp(Math.floor(x / CELL), 0, N - 1), bj = clamp(Math.floor(z / CELL), 0, N - 1);
  const p = new Ped(bi, bj, c.driverFig.colors, { x, z });
  p.h = c.h; c.setDriver(false);
  p.scare(c.x, c.z, 6);
  return p;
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
  // pluie : bruit continu filtré ; tonnerre : grondement grave qui arrive après l'éclair
  setRain(v) {
    const C = this.ctx; if (!C) return;
    if (!this.rainG) {
      const s = C.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.5;
      this.rainG = C.createGain(); this.rainG.gain.value = 0;
      s.connect(f).connect(this.rainG).connect(this.master); s.start();
    }
    this.rainG.gain.setTargetAtTime(v * 0.09, C.currentTime, 0.5);
  }
  thunder(delay, vol) { this.noiseHit(3.2, 110, 'lowpass', vol, delay); this.noiseHit(1.4, 320, 'lowpass', vol * 0.5, delay); }

  /* ---- TÉLÉPHONE PORTABLE ---- */
  // sonnerie monophonique façon vieux portable (bip carré) + vibreur grave
  ring(delay = 0) {
    const C = this.ctx; if (!C) return;
    const mel = [[1319, 0.11], [1175, 0.11], [1568, 0.22], [0, 0.08], [1319, 0.11], [1175, 0.11], [1047, 0.22], [0, 0.08], [1175, 0.11], [1319, 0.11], [1568, 0.11], [2093, 0.3]];
    let t = delay;
    for (const [f, d] of mel) { if (f) this.tone(f, d * 0.95, 'square', 0.06, t); t += d; }
    for (let k = 0; k < 3; k++) this.tone(150, 0.32, 'square', 0.025, delay + k * 0.5);
    return t;
  }
  // ligne téléphonique : passe-bande 350–3000 Hz, saturation "bit-crush" et souffle/craquements
  phoneLine(on) {
    const C = this.ctx; if (!C) return;
    if (!this.lineIn) {
      const hp = C.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380; hp.Q.value = 0.9;
      const hp2 = C.createBiquadFilter(); hp2.type = 'highpass'; hp2.frequency.value = 380;
      const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2900; lp.Q.value = 1.4;
      const lp2 = C.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 3100;
      const mid = C.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1700; mid.Q.value = 1.1; mid.gain.value = 7;
      const ws = C.createWaveShaper(); const n = 1024, cv = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cv[i] = Math.round(Math.tanh(x * 1.8) * 28) / 28; }
      ws.curve = cv; ws.oversample = 'none';
      this.lineIn = C.createGain(); this.lineIn.gain.value = 1;
      this.lineOut = C.createGain(); this.lineOut.gain.value = 0;
      this.lineIn.connect(hp).connect(hp2).connect(mid).connect(ws).connect(lp).connect(lp2).connect(this.lineOut).connect(this.master);
      // souffle de ligne
      const s = C.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const bf = C.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 1800; bf.Q.value = 0.4;
      this.hissG = C.createGain(); this.hissG.gain.value = 0;
      s.connect(bf).connect(this.hissG).connect(this.master); s.start();
    }
    const now = C.currentTime;
    this.lineOut.gain.setTargetAtTime(on ? 0.9 : 0, now, 0.03);
    this.hissG.gain.setTargetAtTime(on ? 0.022 : 0, now, 0.05);
    this.lineOnT = on ? now : -1;
  }
  crackle() { if (this.lineOnT >= 0) this.noiseHit(0.02 + Math.random() * 0.04, 2500 + Math.random() * 2500, 'bandpass', 0.12 + Math.random() * 0.2); }
  click() { this.noiseHit(0.04, 1800, 'bandpass', 0.5); this.tone(90, 0.06, 'square', 0.08); }
  busy() { for (let k = 0; k < 3; k++) this.tone(425, 0.25, 'sine', 0.06, 0.15 + k * 0.5); }
  // vraies voix (fichiers WAV) : au téléphone elles passent par la ligne filtrée, dans la rue par un gain selon la distance
  loadVoice(url) {
    this.vc ??= new Map();
    if (!this.vc.has(url)) {
      const e = { buf: null };
      this.vc.set(url, e);
      if (this.ctx) fetch(url).then(r => r.arrayBuffer()).then(a => this.ctx.decodeAudioData(a)).then(b => { e.buf = b; }).catch(() => {});
    }
    return this.vc.get(url);
  }
  voiceBuf(url) { return this.loadVoice(url).buf; }
  playVoice(buf, { phone = false, vol = 1, rate = 1 } = {}) {
    const C = this.ctx; if (!C || !buf) return 0;
    const s = C.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = C.createGain(); g.gain.value = vol;
    if (phone) { this.phoneLine(true); s.connect(g).connect(this.lineIn); this.stopVoice(); this.curVoice = s; }
    else s.connect(g).connect(this.master);
    s.start();
    return buf.duration / rate;
  }
  // crissement de pneus (continu, volume = intensité du dérapage)
  screech(v) {
    const C = this.ctx; if (!C) return;
    if (!this.scrG) {
      const s = C.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 9;
      const f2 = C.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 3100; f2.Q.value = 12;
      this.scrG = C.createGain(); this.scrG.gain.value = 0;
      s.connect(f).connect(this.scrG); s.connect(f2).connect(this.scrG); this.scrG.connect(this.master); s.start();
      this.scrF = f;
    }
    this.scrG.gain.setTargetAtTime(v * 0.35, C.currentTime, 0.06);
    this.scrF.frequency.setTargetAtTime(1700 + v * 500 + Math.random() * 200, C.currentTime, 0.05);
  }
  gun(k, vol = 1) {
    this.noiseHit(0.05 + 0.1 * k, 2600, 'bandpass', 0.8 * vol * Math.min(1.3, k));
    this.noiseHit(0.18 + 0.25 * k, 420, 'lowpass', 1.1 * vol * k);
    this.tone(95 + Math.random() * 20, 0.08 + 0.05 * k, 'square', 0.12 * vol);
  }
  splat(car) { this.noiseHit(0.18, 260, 'lowpass', 0.9); this.noiseHit(0.12, 900, 'bandpass', 0.4, 0.03); if (car) this.tone(70, 0.15, 'sine', 0.3); }
  stopVoice() { if (this.curVoice) { try { this.curVoice.stop(); } catch (e) {} this.curVoice = null; } }
}
const sfx = new Sfx();

/* ------------------------------ INPUT ----------------------------- */
const keys = {};
const BIND = {
  up: ['KeyW', 'ArrowUp', 'GP_U'], down: ['KeyS', 'ArrowDown', 'GP_D'], left: ['KeyA', 'ArrowLeft', 'GP_L'], right: ['KeyD', 'ArrowRight', 'GP_R'],
  hb: ['Space', 'GP_B'], sprint: ['ShiftLeft', 'ShiftRight', 'GP_B'],
};
const keyDown = a => BIND[a].some(c => keys[c]);
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'Tab'].includes(e.code)) e.preventDefault();
  if (!keys[e.code]) onPress(e);
  keys[e.code] = true;
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* ----------------------------- MANETTE ---------------------------- */
// Xbox / PlayStation (disposition standard) : stick gauche = diriger / marcher, RT/R2 = accélérer, LT/L2 = freiner,
// A/✕ = monter-descendre, B/◯ = frein à main (à pied : courir), X/▢ = klaxon, Y/△ = caméra,
// LB/RB = zoom, View/Share = carte, Menu/Options = pause, croix = comme les flèches.
const PAD = { on: false, lx: 0, ly: 0, rt: 0, lt: 0, prev: [] };
const dz = (v, d = 0.18) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
const padPress = code => onPress({ code, key: code.startsWith('Key') ? code.slice(3) : code });
addEventListener('gamepadconnected', e => { showMsg('Manette connectée : ' + e.gamepad.id.replace(/\(.*\)/, '').trim().slice(0, 40), 3); });
addEventListener('gamepaddisconnected', () => { showMsg('Manette déconnectée', 2.5); PAD.on = false; });
function pollPad(dt) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(g => g && g.connected);
  if (!gp) { if (PAD.on) { PAD.on = false; for (const k in keys) if (k.startsWith('GP_')) keys[k] = false; } return; }
  PAD.on = true;
  const b = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5)), bv = i => gp.buttons[i] ? gp.buttons[i].value : 0;
  PAD.lx = dz(gp.axes[0] || 0); PAD.ly = dz(gp.axes[1] || 0); PAD.rx = dz(gp.axes[2] || 0); PAD.ry = dz(gp.axes[3] || 0); PAD.rt = bv(7); PAD.lt = bv(6);
  // boutons tenus → touches virtuelles (réutilisent toute la logique clavier)
  keys.GP_L = b(14) || PAD.lx < -0.5; keys.GP_R = b(15) || PAD.lx > 0.5; keys.GP_U = b(12) || PAD.ly < -0.5; keys.GP_D = b(13) || PAD.ly > 0.5;
  keys.GP_B = b(1); keys.GP_ZIN = b(5) || PAD.rt > 0.5; keys.GP_ZOUT = b(4) || PAD.lt > 0.5;
  // boutons appuyés → actions
  const edge = i => b(i) && !PAD.prev[i];
  if (state === 'menu') { if (edge(0) || edge(9)) startGame(); }
  else if (worldMapOpen) {
    if (edge(8) || edge(1) || edge(9)) padPress('Escape');
    if (edge(3)) padPress('Space');
    if (edge(2)) padPress('Backspace');
    if (edge(0)) placeWaypointCenter();
  } else {
    if (edge(0)) padPress('KeyE');
    if (edge(2)) padPress('KeyH');
    if (edge(3)) padPress('KeyC');
    if (edge(8)) padPress('Tab');
    if (edge(9)) padPress('Escape');
    if (edge(10)) padPress('KeyR');
    if (edge(11)) padPress('KeyX');
    if (state === 'play') { if (b(4)) camZoom = clamp(camZoom * Math.exp(-1.6 * dt), 0.6, 4); if (b(5)) camZoom = clamp(camZoom * Math.exp(1.6 * dt), 0.6, 4); }
  }
  PAD.prev = gp.buttons.map((_, i) => b(i));
  // vibration qui s'estompe
  if (rumbleT > 0) { rumbleT -= dt; }
}
let rumbleT = 0;
function rumble(strong, weak = strong, ms = 250) {
  if (!PAD.on || rumbleT > 0) return;
  const gp = [...navigator.getGamepads()].find(g => g && g.connected), va = gp && gp.vibrationActuator;
  if (va && va.playEffect) { va.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch(() => {}); rumbleT = ms / 1000 * 0.6; }
}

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
  if (c === player.car) amt *= 0.6; // la voiture du joueur encaisse mieux
  c.hp -= amt;
  if (amt > 4) sparks(x ?? c.x, z ?? c.z, c.color, Math.min(5, Math.ceil(amt / 6)));
  if (c === player.car && amt > 3) rumble(Math.min(1, amt / 30), Math.min(1, amt / 20), 180);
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
  for (let i = 0; i < 24; i++) puff(c.x, c.y + 1 + R() * 2, c.z, true, 1.6);
  for (let i = 0; i < 10; i++) puff(c.x, c.y + 1.5 + R() * 2, c.z, false, 1.8);
  boomLight.position.set(...(([a, b]) => [a, c.y + 4, b])(W2(c.x, c.z))); boomLight.intensity = 400;
  sfx.explosion(); stats.wrecked++; alarm(c.x, c.z, 60, 9);
  const p = ppos(); const dp = Math.hypot(c.x - p.x, c.z - p.z);
  if (dp < 60) { shake = Math.max(shake, 1.5 * (1 - dp / 60)); rumble(1 - dp / 60, 1 - dp / 60, 450); }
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
  player.x = pt.x; player.z = pt.z; { const [a, b] = W2(pt.x, pt.z); camT.set(a, groundY(pt.x, pt.z), b); } player.vx = player.vz = player.kx = player.kz = 0; player.h = 0;
  player.hp = 100; heat = 0; wanted = 0; lostT = 0; bustT = 0;
  const fee = deadReason === 'busted' ? Math.min(player.money, Math.max(100, Math.floor(player.money * 0.1))) : Math.min(player.money, 200);
  player.money -= fee;
  scene.add(player.fig.group); player.fig.group.visible = true; player.fig.group.scale.setScalar(1);
  { const [a, b] = W2(player.x, player.z); player.fig.group.position.set(a, groundY(player.x, player.z), b); } player.fig.group.rotation.set(0, rotAt(player.x, player.z), 0); poseStand(player.fig);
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
// vol de voiture : le joueur court à la portière, attrape le conducteur et le jette sur le trottoir
let jack = null;
function startCarjack(c) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  const s = Math.sign((player.x - c.x) * fz - (player.z - c.z) * fx) || 1;
  c.ai = null; c.inp = { t: 0, s: 0, hb: true };
  if (c.isPolice) addHeat(2); else if (policeNear(40)) addHeat(1);
  jack = { c, t: 0, s, out: false };
}
function updateCarjack(dt) {
  const j = jack, c = j.c, f = player.fig;
  if (c.exploded || c.burning || !player.alive) { jack = null; return; }
  j.t += dt;
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  const dx = c.x + fz * 1.75 * j.s + fx * 0.2, dz = c.z - fx * 1.75 * j.s + fz * 0.2; // portière conducteur
  const k = 1 - Math.exp(-14 * dt);
  player.x = lerp(player.x, dx, k); player.z = lerp(player.z, dz, k); player.vx = player.vz = 0;
  player.h += wrapA(Math.atan2(c.x - player.x, c.z - player.z) - player.h) * Math.min(1, dt * 14);
  const [a, b] = W2(player.x, player.z); f.group.position.set(a, groundY(player.x, player.z), b); f.group.rotation.y = player.h + rotAt(player.x, player.z);
  animFigure(f, j.t < 0.25 ? 6 : 0, dt);
  // bras tendus qui agrippent puis tirent
  const pull = j.t < 0.3 ? -1.6 : -1.6 + Math.min(1, (j.t - 0.3) / 0.3) * 1.2;
  f.armL.rotation.x = f.armR.rotation.x = pull;
  if (!j.out && j.t > 0.3) {
    j.out = true; sfx.door();
    const x = c.x + fz * 1.0 * j.s, z = c.z - fx * 1.0 * j.s;
    const bi = clamp(Math.floor(x / CELL), 0, N - 1), bj = clamp(Math.floor(z / CELL), 0, N - 1);
    const q = new Ped(bi, bj, c.driverFig.colors, { x, z });
    c.setDriver(false);
    q.st = 'fall'; q.t = 0; q.h = Math.atan2(-fz * j.s, fx * j.s); // regarde la voiture, tombe en arrière
    q.vx = fz * j.s * 7 + (R() - 0.5) * 2; q.vz = -fx * j.s * 7 + (R() - 0.5) * 2; q.run = 0;
    q.fig.group.position.y += 1;
    setTimeout(() => pedSay(q, R() < 0.6 ? 'angry' : 'panic', true), 350);
    alarm(c.x, c.z, 14, 4);
  }
  if (j.t > 0.62) { jack = null; enterCar(c); }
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
    else if (e.code === 'Space') { const p = ppos(); [mapCx, mapCz] = W2(p.x, p.z); mapDirty = true; }
    return;
  }
  if (e.code === 'Tab' || e.code === 'KeyN') { if (state === 'play') openMap(true); return; }
  if (k === 'p' || e.code === 'Escape') { state = state === 'paused' ? 'play' : state === 'play' ? 'paused' : state; bigText(state === 'paused' ? 'PAUSE' : '', '', state === 'paused' ? 1e9 : 0); return; }
  if (e.code === 'F1') { document.getElementById('help').classList.toggle('hidden'); return; }
  if (k === 'm') { muted = !muted; sfx.setMute(muted); return; }
  if (k === 'c') { camMode = 1 - camMode; return; }
  if (k === 't') { ENV.hour = (Math.floor(ENV.hour) + 1) % 24; return; }
  if (k === 'y') { const ks = Object.keys(WEATHERS); setWeather(ks[(ks.indexOf(ENV.w) + 1) % ks.length], true); return; }
  if (state !== 'play' || !player.alive) return;
  if (k === 'r' && CALL.st === 'ring') { answerCall(); return; }
  if (k === 'x' && CALL.st !== 'idle') { hangUp(false); return; }
  if (k === 'h' && player.car) sfx.horn();
  if ((k === 'q' || k === 'h') && !player.car) { nextWeapon(); return; }
  if ((k === 'e' || k === 'f') && !jack) {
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
      if (best) { if (best.ai && best.driverFig && best.driverFig.group.visible && best.speed < 7) startCarjack(best); else enterCar(best); }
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
  for (const q of [...peds]) if (q.gone || Math.hypot(q.x - p.x, q.z - p.z) > 140) { scene.remove(q.fig.group); peds.splice(peds.indexOf(q), 1); }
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

/* ------------------------------ ARMES ----------------------------- */
// à pied : clic gauche (maintenu pour l'Uzi) vise la souris ; Ctrl tire droit devant avec visée auto ; Q change d'arme.
// manette : gâchette droite = tirer (stick droit pour viser, sinon visée auto), X = changer d'arme.
const WEAPONS = {
  pistol: { name: 'PISTOLET', rate: 0.3, pellets: 1, spread: 0.025, range: 48, carDmg: 10, auto: false, ammo: 36, snd: 1, col: '#2e3236' },
  uzi: { name: 'UZI', rate: 0.075, pellets: 1, spread: 0.1, range: 38, carDmg: 5, auto: true, ammo: 120, snd: 0.6, col: '#1b1b1b' },
  shotgun: { name: 'FUSIL À POMPE', rate: 0.9, pellets: 8, spread: 0.2, range: 22, carDmg: 6, auto: false, ammo: 16, snd: 1.6, col: '#6b4a2b' },
};
const WEAPON_ORDER = ['none', 'pistol', 'uzi', 'shotgun'];
const arsenal = { cur: 'pistol', ammo: { pistol: 48, uzi: 0, shotgun: 0 }, cool: 0, aimT: 0, aimH: 0, firing: false };
const mouse = { x: 0, y: 0, on: false };
addEventListener('mousemove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = -(e.clientY / innerHeight) * 2 + 1; mouse.on = true; });
addEventListener('mousedown', e => { if (e.button === 0 && state === 'play' && !worldMapOpen) { arsenal.firing = true; arsenal.mouseAim = true; } });
addEventListener('mouseup', e => { if (e.button === 0) arsenal.firing = false; });
function nextWeapon() {
  let i = WEAPON_ORDER.indexOf(arsenal.cur);
  for (let k = 0; k < WEAPON_ORDER.length; k++) {
    i = (i + 1) % WEAPON_ORDER.length; const w = WEAPON_ORDER[i];
    if (w === 'none' || arsenal.ammo[w] > 0) { arsenal.cur = w; break; }
  }
  sfx.tone(520, 0.05, 'square', 0.06); updateGunMesh();
}
// petite arme dans la main droite du joueur
const gunMeshes = {};
function makeGun(id) {
  const w = WEAPONS[id], g = new THREE.Group();
  const L = id === 'shotgun' ? 1.2 : id === 'uzi' ? 0.6 : 0.45;
  const body = mesh(rbox(0.14, 0.2, L, 0.03), w.col); body.position.z = L / 2 - 0.1; g.add(body);
  const grip = mesh(rbox(0.12, 0.3, 0.14, 0.03), '#1b1b1b'); grip.position.set(0, -0.2, 0); g.add(grip);
  if (id === 'uzi') { const mag = mesh(rbox(0.1, 0.36, 0.1, 0.02), '#1b1b1b'); mag.position.set(0, -0.28, 0.2); g.add(mag); }
  g.visible = false; return g;
}
function updateGunMesh() {
  const arm = player.fig && player.fig.armR; if (!arm) return;
  for (const id in WEAPONS) {
    if (!gunMeshes[id]) { gunMeshes[id] = makeGun(id); gunMeshes[id].position.set(0.18, -0.85, 0.05); gunMeshes[id].rotation.x = Math.PI / 2; arm.add(gunMeshes[id]); }
    gunMeshes[id].visible = arsenal.cur === id && !player.car;
  }
}
// traceurs + flash
const tracerMat = new THREE.LineBasicMaterial({ color: '#ffe48a', transparent: true, opacity: 0.9 });
const tracers = [];
function tracer(x0, z0, x1, z1, y) {
  const [a, b] = W2(x0, z0), [c, d] = W2(x1, z1);
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a, y, b), new THREE.Vector3(c, y, d)]);
  const l = new THREE.Line(geo, tracerMat.clone()); scene.add(l); tracers.push({ l, t: 0.07 });
}
const muzzleLight = new THREE.PointLight('#ffc860', 0, 14, 1.6); scene.add(muzzleLight);
function updateTracers(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    const o = tracers[i]; o.t -= dt; o.l.material.opacity = Math.max(0, o.t / 0.07);
    if (o.t <= 0) { scene.remove(o.l); o.l.geometry.dispose(); o.l.material.dispose(); tracers.splice(i, 1); }
  }
  muzzleLight.intensity *= Math.exp(-30 * dt);
}
// rayon : premier obstacle touché (mur, piéton, voiture, joueur)
function castShot(x, z, ang, range, from) {
  const dx = Math.sin(ang), dz = Math.cos(ang);
  for (let d = 0.8; d < range; d += 0.45) {
    const px = x + dx * d, pz = z + dz * d;
    if (resolveCircle(px, pz, 0.05).hit) return { kind: 'wall', x: px, z: pz };
    for (const q of peds) if (q.st !== 'dead' && Math.abs(q.x - px) < 0.6 && Math.abs(q.z - pz) < 0.6) return { kind: 'ped', q, x: px, z: pz };
    for (const c of cars) {
      if (c.exploded || c === from || c === player.car && from === 'player') continue;
      if (Math.abs(c.x - px) > 4 || Math.abs(c.z - pz) > 4) continue;
      for (const [cx, cz] of carCircles(c)) if (Math.hypot(cx - px, cz - pz) < c.T.wid / 2) return { kind: 'car', c, x: px, z: pz };
    }
    if (from !== 'player') {
      const pp = ppos();
      if (player.car ? (player.car !== from && carCircles(player.car).some(([cx, cz]) => Math.hypot(cx - px, cz - pz) < player.car.T.wid / 2)) : Math.hypot(pp.x - px, pp.z - pz) < 0.6)
        return { kind: 'player', x: px, z: pz };
    }
  }
  return { kind: 'none', x: x + dx * range, z: z + dz * range };
}
function shotHit(h, ang, w, by) {
  const kx = Math.sin(ang) * 7, kz = Math.cos(ang) * 7;
  if (h.kind === 'ped') {
    killPed(h.q, kx, kz, 'shot');
    if (by === 'player') addHeat(policeNear(50) ? 1 : 0.5);
  } else if (h.kind === 'car') {
    damageCar(h.c, w.carDmg, h.x, h.z);
    if (h.c.ai && h.c.driverFig && h.c.driverFig.group.visible && h.c.ai.mode === 'traffic') { h.c.ai.panic = 4; }
    if (by === 'player' && h.c.isPolice) addHeat(0.35);
  } else if (h.kind === 'wall') sparks(h.x, h.z, '#ffd27a', 1);
  else if (h.kind === 'player') {
    if (player.car) damageCar(player.car, w.carDmg, h.x, h.z); else { hurt(w.dmg || 9, kx * 0.4, kz * 0.4); bloodSplat(player.x, player.z, 0.4); }
  }
}
function fire(x, z, ang, w, by, y) {
  for (let k = 0; k < w.pellets; k++) {
    const a = ang + (R() - 0.5) * 2 * w.spread;
    const h = castShot(x, z, a, w.range, by);
    tracer(x + Math.sin(a) * 0.9, z + Math.cos(a) * 0.9, h.x, h.z, y);
    shotHit(h, a, w, by);
  }
  const [mx, mz] = W2(x + Math.sin(ang) * 1.1, z + Math.cos(ang) * 1.1);
  muzzleLight.position.set(mx, y, mz); muzzleLight.intensity = 60 * w.snd;
  const pp = ppos(), d = Math.hypot(x - pp.x, z - pp.z);
  sfx.gun(w.snd, clamp(1 - d / 120, 0.1, 1));
  alarm(x, z, 45, 8);
  if (by === 'player' && policeNear(60)) addHeat(0.08);
}
// cible pour la visée automatique (piétons, flics, voitures) dans un cône devant
function autoAim(x, z, h, range) {
  let best = null, bs = 0.55;
  const tryT = (tx, tz, bonus) => {
    const d = Math.hypot(tx - x, tz - z); if (d > range || d < 1) return;
    const a = Math.abs(wrapA(Math.atan2(tx - x, tz - z) - h)), s = a + d / range * 0.25 - bonus;
    if (s < bs) { bs = s; best = Math.atan2(tx - x, tz - z); }
  };
  for (const q of peds) if (q.st !== 'dead') tryT(q.x, q.z, 0);
  for (const c of cars) if (!c.exploded && c !== player.car) tryT(c.x, c.z, c.isPolice && wanted > 0 ? 0.2 : -0.1);
  return best ?? h;
}
const _ray = new THREE.Raycaster(), _pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _hit = new THREE.Vector3(), _mv = new THREE.Vector2();
function mouseAimAngle() {
  _pl.constant = -(groundY(player.x, player.z) + 1.5);
  _ray.setFromCamera(_mv.set(mouse.x, mouse.y), camera);
  if (!_ray.ray.intersectPlane(_pl, _hit)) return null;
  const [u, v] = W2inv(_hit.x, _hit.z);
  return Math.atan2(u - player.x, v - player.z);
}
function updateWeapons(dt) {
  arsenal.cool -= dt; arsenal.aimT -= dt;
  updateTracers(dt);
  const id = arsenal.cur, w = WEAPONS[id];
  if (!gunMeshes.pistol && player.fig) updateGunMesh();
  if (gunMeshes.pistol) for (const k in gunMeshes) gunMeshes[k].visible = id === k && !player.car && player.alive;
  if (!w || player.car || !player.alive || jack || state !== 'play') return;
  const padFire = PAD.on && PAD.rt > 0.5, keyFire = keys.ControlLeft || keys.ControlRight;
  const want = arsenal.firing || padFire || keyFire;
  if (!want) { arsenal.semiReady = true; return; }
  if (arsenal.cool > 0 || (!w.auto && !arsenal.semiReady)) return;
  if (arsenal.ammo[id] <= 0) { sfx.tone(180, 0.05, 'square', 0.05); arsenal.cool = 0.3; return; }
  let ang;
  if (arsenal.firing && arsenal.mouseAim && mouse.on) ang = mouseAimAngle();
  else if (PAD.on && Math.hypot(PAD.rx, PAD.ry) > 0.4) { // stick droit : direction écran → plan
    const th = rotAt(player.x, player.z), c = Math.cos(th), s = Math.sin(th);
    ang = Math.atan2(c * PAD.rx - s * PAD.ry, s * PAD.rx + c * PAD.ry);
  }
  if (ang == null) ang = autoAim(player.x, player.z, player.h, w.range);
  arsenal.ammo[id]--; arsenal.cool = w.rate; arsenal.aimT = 0.5; arsenal.aimH = ang; player.h = ang;
  arsenal.semiReady = false;
  fire(player.x, player.z, ang, w, 'player', groundY(player.x, player.z) + 1.9);
  shake = Math.max(shake, 0.12 * w.snd);
  if (arsenal.ammo[id] <= 0) { showMsg(`Plus de munitions : ${w.name}`, 1.5); nextWeapon(); }
}
// pose de tir : bras tendu vers la cible
function poseAim() {
  if (arsenal.aimT > 0 && arsenal.cur !== 'none' && !player.car) {
    const f = player.fig; f.armR.rotation.x = -1.5; if (arsenal.cur === 'shotgun' || arsenal.cur === 'uzi') f.armL.rotation.x = -1.3;
    player.h += wrapA(arsenal.aimH - player.h) * 0.5;
  }
}
// armes à ramasser sur les trottoirs
const pickups = [];
const pickRingMat = new THREE.MeshBasicMaterial({ color: '#ff5a3a' });
function spawnPickup() {
  const t = randomSidewalkPoint(40, 220); if (!t) return;
  const id = pick(['pistol', 'uzi', 'uzi', 'shotgun']);
  const g = makeGun(id); g.visible = true; g.scale.setScalar(2.2);
  const holder = new THREE.Group(); holder.add(g);
  const ringM = new THREE.Mesh(phoneRingGeo, pickRingMat); ringM.rotation.x = -Math.PI / 2; ringM.scale.setScalar(0.5); ringM.position.y = -1.1; holder.add(ringM);
  const [a, b] = W2(t.x, t.z); holder.position.set(a, groundY(t.x, t.z) + 1.4, b); scene.add(holder);
  pickups.push({ id, x: t.x, z: t.z, g: holder });
}
function updatePickups(dt) {
  const p = ppos();
  for (let i = pickups.length - 1; i >= 0; i--) {
    const k = pickups[i]; k.g.rotation.y += dt * 2;
    const d = Math.hypot(k.x - p.x, k.z - p.z);
    if (d > 300) { scene.remove(k.g); pickups.splice(i, 1); continue; }
    if (!player.car && player.alive && d < 2.2) {
      const w = WEAPONS[k.id]; arsenal.ammo[k.id] += w.ammo;
      if (arsenal.cur === 'none' || arsenal.cur === 'pistol' && k.id !== 'pistol') arsenal.cur = k.id;
      updateGunMesh(); sfx.coin(); showMsg(`${w.name} +${w.ammo}`, 2);
      scene.remove(k.g); pickups.splice(i, 1);
    }
  }
  if (pickups.length < 5 && R() < dt) spawnPickup();
}
// à 3 étoiles et plus, les flics proches tirent sur le joueur
const COP_GUN = { name: 'COP', rate: 1.1, pellets: 1, spread: 0.12, range: 34, carDmg: 5, dmg: 7, snd: 1 };
function policeFire(dt) {
  if (wanted < 3 || !player.alive) return;
  const p = ppos();
  for (const c of cars) {
    if (!c.isPolice || !c.ai || c.ai.mode !== 'chase' || c.burning) continue;
    c.gunT = (c.gunT ?? 1 + R()) - dt;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (c.gunT > 0 || d > 30 || d < 3) continue;
    c.gunT = COP_GUN.rate * (0.8 + R() * 0.8) / (wanted >= 5 ? 1.6 : 1);
    const ang = Math.atan2(p.x - c.x, p.z - c.z);
    fire(c.x, c.z, ang, COP_GUN, c, c.y + 1.8);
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
    if (bi < 0 || bj < 0 || bi >= N || bj >= N || bKind[bi * N + bj] !== K_URBAN || bLM[bi * N + bj]) continue;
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
  { const [a, b] = W2(x, z); g.position.set(a, groundY(x, z), b); g.rotation.y = rotAt(x, z); } scene.add(g);
  Object.assign(ph, { g, mk, bm });
}
const goldMat = new THREE.MeshStandardMaterial({ color: '#ffcf40', metalness: 0.85, roughness: 0.22, emissive: '#5a3c00', emissiveIntensity: 0.5 });
function makeGoldMesh(gb) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(rbox(2, 1.2, 1, 0.08), goldMat));
  for (const s of [-0.5, 0.5]) { const st = new THREE.Mesh(cyl(0.3, 0.3, 0.25, 14), goldMat); st.position.set(s, 0.72, 0); g.add(st); }
  { const [a, b] = W2(gb.x, gb.z); g.position.set(a, gb.y + 1.4, b); } scene.add(g);
  gb.g = g;
}

const MISSION_TYPES = ['courier', 'steal', 'wreck', 'heat'];
function startMission(ph, forced) {
  let type = forced || pick(MISSION_TYPES);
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
  mission.phone = ph; if (ph) ph.cool = 1e9;
  if (CALL.st !== 'idle') hangUp(true);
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
    const [tx, tz] = W2(tgt.x, tgt.z), [px, pz] = W2(p.x, p.z);
    beam.position.set(tx, ty + 30, tz); ring.position.set(tx, ty + 0.3, tz); ring.rotation.z += dt * 2;
    const ay = player.car ? player.car.y + 4.2 : groundY(p.x, p.z) + 4.2;
    arrow.position.set(px, ay + Math.sin(gameTime * 4) * 0.2, pz);
    arrow.rotation.y = Math.atan2(tx - px, tz - pz);
    arrow.visible = Math.hypot(tgt.x - p.x, tgt.z - p.z) > 6;
  }
  mission && (mission._tgt = tgt);
}

/* ------------------------ APPELS SUR LE PORTABLE ------------------------ */
// De temps en temps le portable sonne : un contact propose une mission. R = décrocher, X = refuser / raccrocher.
// Répliques et voix anglaises (WAV générés par voices/gen-voices.ps1 avec les voix de Windows)
let VOICE_DATA = null, VOICE_USED = {};
fetch('voices/lines.json').then(r => r.json()).then(d => { VOICE_DATA = d; }).catch(() => {});
fetch('voices/used.json').then(r => r.json()).then(d => { VOICE_USED = d; }).catch(() => {});
// sans voix anglaise masculine installée, tout est généré avec Zira : on la ralentit (plus grave) pour les hommes
let pedVoicesLoaded = false;
function preloadPedVoices() {
  if (pedVoicesLoaded || !VOICE_DATA || !sfx.ctx) return;
  pedVoicesLoaded = true;
  for (const sp of VOICE_DATA.peds) for (const k in sp.lines) sp.lines[k].forEach((_, i) => sfx.loadVoice(voiceUrl(sp.id, k, i)));
}
const voiceRate = sp => /zira/i.test(VOICE_USED[sp.id] || '') ? (sp.play || 1) : 1;
const voiceUrl = (id, key, i) => `voices/${id}_${key}_${i}.wav`;
const CALL = { st: 'idle', t: 35, caller: null, type: null, lines: null, li: 0, lt: 0, ringT: 0, crT: 0 };
const $phone = document.getElementById('phone');
function phoneHTML(head, body, keysTxt) {
  $phone.innerHTML = `<div class="scr"><div class="hd">${head}</div><div class="bd">${body}</div></div><div class="ky">${keysTxt}</div>`;
}
function incomingCall() {
  const types = MISSION_TYPES.filter(t => t !== 'steal' || randomRoadSpawn(90, 200));
  if (!VOICE_DATA) return;
  CALL.type = pick(types);
  CALL.caller = pick(VOICE_DATA.callers);
  CALL.lines = CALL.caller.lines[CALL.type];
  CALL.lines.forEach((_, i) => sfx.loadVoice(voiceUrl(CALL.caller.id, CALL.type, i)));
  CALL.st = 'ring'; CALL.t = 16; CALL.ringT = 0;
  $phone.classList.remove('hidden'); $phone.classList.add('ringing');
  phoneHTML(`📶 APPEL ENTRANT`, `<b>${CALL.caller.name}</b><br>☎ ☎ ☎`, '<b>R</b> décrocher · <b>X</b> refuser');
  rumble(0.3, 0.5, 400);
}
function answerCall() {
  CALL.st = 'talk'; CALL.li = -1; CALL.lt = 0.5; CALL.crT = 0;
  $phone.classList.remove('ringing');
  sfx.click(); sfx.phoneLine(true);
}
function hangUp(silent) {
  if (CALL.st === 'idle') return;
  sfx.stopVoice();
  if (!silent) { sfx.click(); sfx.busy(); }
  sfx.phoneLine(false);
  CALL.st = 'idle'; CALL.t = 60 + Math.random() * 60;
  $phone.classList.add('hidden'); $phone.classList.remove('ringing');
}
function updateCalls(dt) {
  if (state !== 'play') return;
  if (CALL.st === 'idle') {
    if (mission || !player.alive) return;
    CALL.t -= dt;
    if (CALL.t <= 0) incomingCall();
  } else if (CALL.st === 'ring') {
    if (!player.alive || mission) { hangUp(true); return; }
    CALL.ringT -= dt;
    if (CALL.ringT <= 0) { CALL.ringT = sfx.ring() + 0.9 || 2.6; rumble(0.2, 0.6, 300); }
    CALL.t -= dt;
    if (CALL.t <= 0) { hangUp(true); showMsg(`Appel manqué : ${CALL.caller.name}`, 3); }
  } else if (CALL.st === 'talk') {
    if (!player.alive) { hangUp(false); return; }
    CALL.crT -= dt;
    if (CALL.crT <= 0) { CALL.crT = 0.3 + Math.random() * 1.4; sfx.crackle(); }
    CALL.lt -= dt;
    if (CALL.lt <= 0) {
      CALL.li++;
      if (CALL.li >= CALL.lines.length) {
        const type = CALL.type, who = CALL.caller.name;
        hangUp(false);
        if (!mission) { startMission(null, type); mission.title += ` · ${who}`; }
        return;
      }
      const line = CALL.lines[CALL.li];
      const buf = sfx.voiceBuf(voiceUrl(CALL.caller.id, CALL.type, CALL.li));
      CALL.lt = (buf ? sfx.playVoice(buf, { phone: true, rate: voiceRate(CALL.caller) }) : line.length * 0.07) + 0.45;
      phoneHTML(`📞 ${CALL.caller.name}`, `« ${line} »`, '<b>X</b> raccrocher');
    }
  }
}

/* ------------------------------ HUD ------------------------------- */
const $ = id => document.getElementById(id);
const $weapon = $('weapon'), $money = $('money'), $stars = $('stars'), $hp = $('hp'), $bricks = $('bricks'), $mission = $('mission'), $msg = $('msg'), $big = $('big'), $speed = $('speed');
let msgT = 0, bigT = 0;
function showMsg(t, d = 2.5) { $msg.textContent = t; $msg.style.opacity = 1; msgT = d; }
function bigText(t, sub, d, color = '#fff') { $big.innerHTML = t ? `<span style="color:${color}">${t}</span>${sub ? `<small>${sub}</small>` : ''}` : ''; bigT = d; }
const starEls = [...$stars.children];
let lastHud = '';
function updateHUD(dt) {
  displayMoney = lerp(displayMoney, player.money, Math.min(1, dt * 6));
  if (Math.abs(displayMoney - player.money) < 1) displayMoney = player.money;
  const s = [Math.round(displayMoney), wanted, Math.round(player.hp), stats.bricks, mission ? Math.ceil(mission.time) : -1, player.car ? Math.round(player.car.speed * 3.6) : -1, mission?.type === 'wreck' ? stats.wrecked : 0, arsenal.cur, arsenal.ammo[arsenal.cur]].join('|');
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
    $weapon.textContent = arsenal.cur === 'none' ? '✊ POINGS' : `🔫 ${WEAPONS[arsenal.cur].name}  ${arsenal.ammo[arsenal.cur]}`;
    $speed.textContent = player.car ? `${Math.round(player.car.speed * 3.6)} km/h` : '';
  }
  $stars.classList.toggle('flash', wanted > 0 && lostT < 1);
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $msg.style.opacity = 0; }
  if (bigT > 0) { bigT -= dt; if (bigT <= 0) $big.innerHTML = ''; }
}

/* ----------------------------- MINIMAP ---------------------------- */
const CAM_YAW = 0; // vue de dessus : le haut de l'écran = -z
const MM = $('minimap'), mctx = MM.getContext('2d');
const MMS = 1.0; // px / mètre
const _caff = new Map();
function cellAffC(i, j) {
  i = clamp(i, 0, N - 1); j = clamp(j, 0, N - 1);
  const k = i * N + j; let a = _caff.get(k);
  if (!a) { if (_caff.size > 20000) _caff.clear(); a = cellAff(i, j, 0); _caff.set(k, a); }
  return a;
}
function drawMinimap() {
  const p = ppos(), W = 200, g = mctx, [px, pz] = W2(p.x, p.z), hv = (player.car ? player.car.h : player.h) + rotAt(p.x, p.z);
  const rot = camMode === 1 && player.car ? hv + Math.PI : 0, cr = Math.cos(rot), sr = Math.sin(rot);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = SEA_MAP; g.fillRect(0, 0, W, W);
  const toS = (x, z) => { const dx = x - px, dz = z - pz; return [MMS * (cr * dx - sr * dz) + W / 2, MMS * (sr * dx + cr * dz) + W / 2]; };
  const setA = A => { const m = MMS, ex = A.tx - px, fz = A.tz - pz; g.setTransform(m * (cr * A.a - sr * A.c), m * (sr * A.a + cr * A.c), m * (cr * A.b - sr * A.d), m * (sr * A.b + cr * A.d), m * (cr * ex - sr * fz) + W / 2, m * (sr * ex + cr * fz) + W / 2); };
  const span = 170;
  for (const ch of chunks.values()) {
    if (ch.x0 > p.x + span || ch.x0 + CW < p.x - span || ch.z0 > p.z + span || ch.z0 + CW < p.z - span) continue;
    for (let a = 0; a < CS; a++) for (let b = 0; b < CS; b++) {
      const u0 = ch.x0 + a * CELL, v0 = ch.z0 + b * CELL;
      if (u0 > p.x + span || u0 + CELL < p.x - span || v0 > p.z + span || v0 + CELL < p.z - span) continue;
      setA(cellAffC(ch.ci * CS + a, ch.cj * CS + b));
      g.drawImage(ch.canvas, a * CELL * MAPS, b * CELL * MAPS, CELL * MAPS, CELL * MAPS, u0 - 0.4, v0 - 0.4, CELL + 0.8, CELL + 0.8);
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const R0 = W / 2 - 10;
  const dot = (x, z, r, c, edge) => {
    let [u, v] = toS(...W2(x, z)); u -= W / 2; v -= W / 2;
    if (edge) { const d = Math.hypot(u, v); if (d > R0) { u = u / d * R0; v = v / d * R0; } }
    else if (Math.abs(u) > W || Math.abs(v) > W) return;
    g.fillStyle = c; g.beginPath(); g.arc(u + W / 2, v + W / 2, r, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke();
  };
  if (route) {
    g.lineJoin = g.lineCap = 'round';
    for (const [w, c] of [[7, '#3a1060'], [4, '#c45cff']]) {
      g.strokeStyle = c; g.lineWidth = w; g.beginPath();
      route.forEach(([x, z], k) => { const [u, v] = toS(...W2(x, z)); k ? g.lineTo(u, v) : g.moveTo(u, v); }); g.stroke();
    }
  }
  if (waypoint) dot(waypoint.x, waypoint.z, 6, '#c45cff', true);
  for (const b of goldBricks) if (!b.taken && Math.abs(b.x - p.x) < 200 && Math.abs(b.z - p.z) < 200) dot(b.x, b.z, 3, '#ffcf40');
  if (!mission) for (const ph of phones) if (ph.cool <= 0) dot(ph.x, ph.z, 5, '#3dff6e', true);
  for (const k of ['hospital', 'police']) { const s = nearestSpecial(k, p.x, p.z); if (s) dot(s.x, s.z, 5, k === 'hospital' ? '#ff5a5a' : '#3a7bff', true); }
  for (const c of cars) if (c.isPolice && c.ai && c.ai.mode === 'chase') dot(c.x, c.z, 4, Math.floor(gameTime * 6) % 2 ? '#ff2a1f' : '#2a6bff');
  if (mission && mission._tgt) dot(mission._tgt.x, mission._tgt.z, 6, '#ffd21f', true);
  g.translate(W / 2, W / 2); g.rotate(rot + Math.PI - hv);
  g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke();
  g.setTransform(1, 0, 0, 1, 0, 0);
}
/* ===================== GRANDE CARTE (Tab) ======================== */
// coordonnées de la carte = coordonnées du monde (déformé) ; les objets du jeu sont dans le plan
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
  const p = ppos();[mapCx, mapCz] = W2(p.x, p.z);
  if (!mapZ) mapZ = 0.7 * MAP_DPR();
  mapZ = clamp(mapZ, minZoom(), MAX_ZOOM());
  drawWorldMap();
}
function clampMapCenter() { mapCx = clamp(mapCx, -400, CITY + 400); mapCz = clamp(mapCz, -400, CITY + 400); }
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
    if (waypoint) { const [qx, qz] = W2(waypoint.x, waypoint.z); if (Math.hypot(wx - qx, wz - qz) * mapZ < 14 * d) { clearWaypoint(); return; } }
    const [u, v] = W2inv(wx, wz);
    if (u < 0 || v < 0 || u > CITY || v > CITY) return;
    setWaypoint(u, v);
  });
  WM.addEventListener('contextmenu', e => e.preventDefault());
}
function setWaypoint(x, z) { waypoint = { x, z }; routeT = 0; updateRoute(0); mapDirty = true; sfx.tone(990, 0.08, 'square', 0.08); }
function placeWaypointCenter() {
  const [u, v] = W2inv(mapCx, mapCz);
  if (u >= 0 && v >= 0 && u <= CITY && v <= CITY) setWaypoint(u, v);
}
function clearWaypoint() { waypoint = null; route = null; mapDirty = true; }

/* --------- GPS : A* sur le réseau des carrefours (ponts compris) --------- */
const nodeHasRoad = (i, j) => [0, 1, 2, 3].some(k => isSeg(i, j, k));
function nearestNode(x, z) {
  const i0 = clamp(Math.round(x / CELL), 0, N), j0 = clamp(Math.round(z / CELL), 0, N);
  let best = null, bd = 1e12;
  for (let r = 1; r <= 6 && !best; r++) for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) {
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
  while (heap.length && it++ < 80000) {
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
function drawMiniBlock(g, b, sx, sy, s) {
  const r = mulberry(hash2(b.i, b.j, 5)), t = b.type;
  const R2 = (x, z, w, d, c, stroke) => { g.fillStyle = c; g.fillRect(sx + x * s, sy + z * s, w * s, d * s); if (stroke) { g.strokeStyle = stroke; g.lineWidth = Math.max(0.5, s * 0.5); g.strokeRect(sx + x * s, sy + z * s, w * s, d * s); } };
  const circ = (x, z, rr, c) => { g.fillStyle = c; g.beginPath(); g.arc(sx + x * s, sy + z * s, rr * s, 0, 7); g.fill(); };
  R2(0, 0, 36, 36, '#d3d6da');
  const roof = (x, z, w, d, rim) => R2(x, z, w, d, '#7b7f86', rim);
  switch (t) {
    case 'park': R2(3, 3, 30, 30, '#6fcf5c'); R2(3, 16.9, 30, 2.2, '#e9dfc2'); R2(16.9, 3, 2.2, 30, '#e9dfc2'); R2(r() < 0.5 ? 6 : 21, r() < 0.5 ? 6 : 21, 9, 8, '#7ccbef'); break;
    case 'playground': R2(3, 3, 30, 30, '#6fcf5c'); R2(7.5, 7.5, 9, 9, '#f2e0a6'); break;
    case 'plaza': R2(3, 3, 30, 30, '#ece5d7'); circ(18, 18, 3.6, '#7ccbef'); break;
    case 'parking': R2(3, 3, 30, 30, '#6b6f75'); roof(27, 14, 6, 8, '#f5cd2f'); break;
    case 'containers': { R2(3, 3, 30, 30, '#7a7e84'); const CC = ['#d0453a', '#2f7fc1', '#e0a33a', '#3f9e5a', '#e8e8e8']; for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 2; k++) R2(5.5 + k * 15, 5 + rr * 7, 12, 2.5, pick(CC, r)); break; }
    case 'warehouse': R2(3, 3, 30, 30, '#6b6f75'); roof(4, 4, 28, 18, pick(INDUS, r)); break;
    case 'factory': R2(3, 3, 30, 30, '#6b6f75'); roof(4, 4, 18, 16, pick(INDUS, r)); for (let k = 0; k < 3; k++) circ(9 + k * 9, 27.5, 3, '#eceff1'); break;
    case 'houses': R2(3, 3, 30, 30, '#6fcf5c'); for (let c = 0; c < 2; c++) for (let a = 0; a < 3; a++) roof(3 + a * 10 + 1.5, 3 + c * 15 + (c ? 5 : 3), 7, 7, pick(PASTEL, r)); break;
    case 'villa': R2(3, 3, 30, 30, '#6fcf5c'); R2(8, 7, 18, 11, pick(['#d8473a', '#c9573f', '#8d5a3c', '#9aa0a8'], r)); R2(16.5, 22, 11, 6, '#62c6ee'); break;
    case 'court': R2(4, 3.5, 28, 18, '#c8553d'); roof(3.3, 22.6, 29.4, 10.2, pick(BRICK, r)); break;
    case 'glass': roof(5, 5, 26, 26, pick(TOWER_GLASS, r)); R2(10, 10, 16, 16, '#d5dbe0'); break;
    case 'roundTower': circ(18, 18, 12, pick(TOWER_GLASS, r)); circ(18, 18, 8, '#d5dbe0'); break;
    case 'terraceTower': roof(5, 5, 26, 26, '#ffffff'); R2(9, 9, 18, 18, '#8fc9e8'); break;
    case 'hotel': roof(4, 6, 28, 22, pick(['#ffd84a', '#ff9ec4', '#7fd6f0', '#b6f08a', '#ffb06a'], r)); break;
    case 'brickTower': roof(5, 5, 26, 26, pick(BRICK, r)); break;
    case 'lm': R2(-7, -7, 50, 50, LANDMARKS[bLM[b.i * N + b.j] - 1].col); break;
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
  g.setTransform(1, 0, 0, 1, 0, 0);
  const S = (x, y) => [(x - mapCx) * z + W / 2, (y - mapCz) * z + H / 2];
  const SP = (u, v) => { const [x, y] = W2(u, v); return S(x, y); };
  g.fillStyle = SEA_MAP; g.fillRect(0, 0, W, H);
  const blockPx = CELL * z;
  // zone visible, ramenée dans le plan
  const cs = [[0, 0], [W, 0], [0, H], [W, H]].map(([a, b]) => W2inv(mapCx + (a - W / 2) / z, mapCz + (b - H / 2) / z));
  const pu0 = Math.min(...cs.map(c => c[0])), pu1 = Math.max(...cs.map(c => c[0])), pv0 = Math.min(...cs.map(c => c[1])), pv1 = Math.max(...cs.map(c => c[1]));
  if (blockPx < 26) {
    const [sx, sy] = S(WB0, WB0); g.imageSmoothingEnabled = true;
    g.drawImage(worldImg, sx, sy, WBS * z, WBS * z);
  } else {
    const i0 = clamp(Math.floor(pu0 / CELL) - 2, 0, N), i1 = clamp(Math.ceil(pu1 / CELL) + 2, 0, N), j0 = clamp(Math.floor(pv0 / CELL) - 2, 0, N), j1 = clamp(Math.ceil(pv1 / CELL) + 2, 0, N);
    drawTerrainQuads(g, 2 * i0, Math.min(MG - 1, 2 * i1), 2 * j0, Math.min(MG - 1, 2 * j1), S, 1.2);
    drawRoadLines(g, i0, i1, j0, j1, S, 14 * z);
    for (let i = i0; i < Math.min(N, i1); i++) for (let j = j0; j < Math.min(N, j1); j++) {
      if (bKind[i * N + j] !== K_URBAN) continue;
      const A = cellAffC(i, j), b = blockAt(i, j);
      g.setTransform(z * A.a, z * A.c, z * A.b, z * A.d, z * (A.tx - mapCx) + W / 2, z * (A.tz - mapCz) + H / 2);
      const ch = blockPx > 70 && chunks.get(ckey(Math.floor(i / CS), Math.floor(j / CS)));
      if (ch) g.drawImage(ch.canvas, (b.x0 - ch.x0) * MAPS, (b.z0 - ch.z0) * MAPS, 36 * MAPS, 36 * MAPS, b.x0, b.z0, 36, 36);
      else drawMiniBlock(g, b, b.x0, b.z0, 1);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (blockPx > 60) { // pointillés des routes
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = Math.max(1, z * 0.3); g.setLineDash([3 * z, 3 * z]); g.lineCap = 'butt'; g.beginPath();
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        if (segXAt(i, j)) { const [a, b] = SP(i * CELL + HR, j * CELL), [c, e] = SP((i + 1) * CELL - HR, j * CELL); g.moveTo(a, b); g.lineTo(c, e); }
        if (segZAt(i, j)) { const [a, b] = SP(i * CELL, j * CELL + HR), [c, e] = SP(i * CELL, (j + 1) * CELL - HR); g.moveTo(a, b); g.lineTo(c, e); }
      }
      g.stroke(); g.setLineDash([]);
    }
  }
  // itinéraire GPS
  if (route) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (const [w, c] of [[Math.max(6 * d, 7 * z), '#3a1060'], [Math.max(3.5 * d, 4.5 * z), '#c45cff']]) {
      g.strokeStyle = c; g.lineWidth = w; g.beginPath();
      route.forEach(([x, y], k) => { const [a, b] = SP(x, y); k ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke();
    }
  }
  // noms de quartiers
  const fs = clamp(blockPx * 0.9, 11 * d, 30 * d);
  g.font = `bold ${Math.round(fs)}px 'Lilita One', Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const label = (txt, u, v, col = '#fff') => { g.lineWidth = fs * 0.22; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(txt, u, v); g.fillStyle = col; g.fillText(txt, u, v); };
  if (blockPx >= 9) for (const D of DISTRICTS) { const [u, v] = SP(D.i * CELL, D.j * CELL); if (u > -200 && v > -50 && u < W + 200 && v < H + 50) label(D.name.toUpperCase(), u, v); }
  if (blockPx < 40) for (const [txt, u, v] of [["GOLFE D'ÉMERAUDE", 1300, 6000], ['OCÉAN', 9600, 7600], ['GRAND LAC', 5200, 3700], ['MARAIS DES HÉRONS', 5300, 7300], ['LES CAYES', 3300, 9700],
    ["LAGUNE D'AZUR", eastX(3800) + 260, 3800], ['COLLINES DES PINS', 2400, 1700], ['RIVIÈRE CLAIRE', riverU(1800) + 220, 1800], ["BAIE D'AZUR", 7900, 5050], ["RIVIÈRE D'AZUR", 6000, RIVERS[4].f(6000) - 90]]) { const [a, b] = SP(u, v); label(txt, a, b, '#dff6ff'); }
  if (blockPx < 9) for (const C of CITIES) { if (C.u > 8500) continue; const [a, b] = SP(C.u, C.v); g.save(); g.font = `bold ${Math.round(fs * 1.5)}px 'Lilita One', Arial`; label(C.name.toUpperCase(), a, b - fs * 1.6, '#ffe27a'); g.restore(); }
  for (const Lm of LANDMARKS) { const [a, b] = SP(Lm.x, Lm.z); if (a < -50 || b < -50 || a > W + 50 || b > H + 50) continue; mapIcon(g, a, b, clamp(blockPx * 0.3, 9 * d, 16 * d), '#7a3fd0', Lm.icon); if (blockPx > 6) { g.save(); g.font = `bold ${Math.round(fs * 0.75)}px 'Lilita One', Arial`; label(Lm.name, a, b + clamp(blockPx * 0.3, 9 * d, 16 * d) + fs * 0.7, '#f3e6ff'); g.restore(); } }
  // icônes
  const ir = clamp(blockPx * 0.22, 6 * d, 13 * d);
  const vis = (u, v) => u > pu0 - 60 && u < pu1 + 60 && v > pv0 - 60 && v < pv1 + 60;
  if (blockPx > 9) {
    for (const [kind, c, l] of [['hospital', '#e0362c', 'H'], ['police', '#2a5fd0', 'P'], ['garage', '#e0a020', 'G']])
      for (const s of SPECIALS[kind]) if (vis(s.x, s.z)) { const [u, v] = SP(s.x, s.z); mapIcon(g, u, v, ir, c, l); }
  }
  if (blockPx > 34) {
    const i0 = Math.max(0, Math.floor(pu0 / CELL)), i1 = Math.min(N - 1, Math.ceil(pu1 / CELL)), j0 = Math.max(0, Math.floor(pv0 / CELL)), j1 = Math.min(N - 1, Math.ceil(pv1 / CELL));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const t = TYPES[bType[i * N + j]];
      if (bKind[i * N + j] !== K_URBAN || hash2(i, j, 31) % 17 !== 0 || ['containers', 'hospital', 'police', 'garage'].includes(t)) continue;
      const ph = phoneStore.get(i * N + j); if (ph && ph.cool > 0) continue;
      const [u, v] = SP(i * CELL + HR + 18, j * CELL + HR + 35); mapIcon(g, u, v, ir * 0.85, '#2fb84f', '☎');
    }
  }
  if (mission && mission._tgt) { const [u, v] = SP(mission._tgt.x, mission._tgt.z); mapIcon(g, u, v, ir * 1.1, '#f0b800', '!'); }
  for (const c of cars) if (c.isPolice && c.ai && c.ai.mode === 'chase') { const [u, v] = SP(c.x, c.z); g.fillStyle = Math.floor(performance.now() / 160) % 2 ? '#ff2a1f' : '#2a6bff'; g.beginPath(); g.arc(u, v, 5 * d, 0, 7); g.fill(); }
  if (waypoint) {
    const [u, v] = SP(waypoint.x, waypoint.z), r = 11 * d;
    g.fillStyle = '#c45cff'; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * d;
    g.beginPath(); g.moveTo(u, v); g.lineTo(u - r * 0.7, v - r * 1.3); g.arc(u, v - r * 1.6, r * 0.8, Math.PI * 0.8, Math.PI * 0.2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(u, v - r * 1.6, r * 0.3, 0, 7); g.fill();
  }
  // joueur
  { const [u, v] = SP(p.x, p.z), r = 12 * d, hv = (player.car ? player.car.h : player.h) + rotAt(p.x, p.z);
    g.save(); g.translate(u, v); g.rotate(Math.PI - hv);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2.5 * d; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.75, r * 0.75); g.lineTo(0, r * 0.35); g.lineTo(-r * 0.75, r * 0.75); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  // échelle
  { const want = 140 * d / z, steps = [10, 25, 50, 100, 250, 500, 1000, 2000, 5000]; const m = steps.find(s => s >= want) || 5000, px = m * z;
    const x = 30 * d, y = H - 34 * d; g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x - 8 * d, y - 22 * d, px + 16 * d, 34 * d);
    g.fillStyle = '#fff'; g.fillRect(x, y, px, 4 * d); g.fillRect(x, y - 6 * d, 2 * d, 10 * d); g.fillRect(x + px - 2 * d, y - 6 * d, 2 * d, 10 * d);
    g.font = `bold ${13 * d}px Arial`; g.textAlign = 'center'; g.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, x + px / 2, y - 10 * d); }
  // réticule central (manette : A place le point de passage ici)
  if (PAD.on) { g.strokeStyle = '#ffd21f'; g.lineWidth = 2.5 * d; const cx = W / 2, cy = H / 2, r = 12 * d; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.moveTo(cx - r * 1.8, cy); g.lineTo(cx - r * 0.5, cy); g.moveTo(cx + r * 0.5, cy); g.lineTo(cx + r * 1.8, cy); g.moveTo(cx, cy - r * 1.8); g.lineTo(cx, cy - r * 0.5); g.moveTo(cx, cy + r * 0.5); g.lineTo(cx, cy + r * 1.8); g.stroke(); }
  // infos de destination
  const info = $('wminfo');
  const zn = zoneName(...W2inv(mapCx, mapCz));
  info.innerHTML = `<b>${zn}</b>` + (waypoint ? `<br>Destination : ${zoneName(waypoint.x, waypoint.z)}${route ? ` · ${(routeLength() / 1000).toFixed(1)} km` : ''}` : PAD.on ? "<br>Ⓐ placer un point de passage · Ⓧ l'enlever · Ⓨ recentrer · Ⓑ fermer" : '<br>Clique pour placer un point de passage');
  mapDirty = false;
}
function mapKeys(dt) {
  const d = MAP_DPR(), sp = 700 * d / mapZ * dt;
  let moved = false;
  if (keyDown('left')) { mapCx -= sp; moved = true; } if (keyDown('right')) { mapCx += sp; moved = true; }
  if (keyDown('up')) { mapCz -= sp; moved = true; } if (keyDown('down')) { mapCz += sp; moved = true; }
  if (keys.Equal || keys.NumpadAdd || keys.KeyE || keys.GP_ZIN) { zoomMapAt(WM.width / 2, WM.height / 2, Math.exp(2 * dt)); }
  if (keys.Minus || keys.NumpadSubtract || keys.KeyQ || keys.GP_ZOUT) { zoomMapAt(WM.width / 2, WM.height / 2, Math.exp(-2 * dt)); }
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
  let sx = (keyDown('right') ? 1 : 0) - (keyDown('left') ? 1 : 0);
  let sz = (keyDown('down') ? 1 : 0) - (keyDown('up') ? 1 : 0);
  if (PAD.on && Math.hypot(PAD.lx, PAD.ly) > 0.05) { sx = PAD.lx; sz = PAD.ly; }
  const amp = Math.min(1, Math.hypot(sx, sz));
  // déplacement relatif à l'écran (vue isométrique tournée de 45°)
  const cy = Math.cos(CAM_YAW), sy = Math.sin(CAM_YAW);
  const wx = cy * sx + sy * sz, wz = -sy * sx + cy * sz;
  const th = rotAt(player.x, player.z), c = Math.cos(th), s = Math.sin(th);
  const ix = c * wx - s * wz, iz = s * wx + c * wz; // écran (monde) → plan
  const swim = inWater(player.x, player.z);
  const l = Math.hypot(ix, iz), spd = (keyDown('sprint') ? 11 : 6.5) * (swim ? 0.45 : 1);
  const tvx = l ? ix / l * spd * amp : 0, tvz = l ? iz / l * spd * amp : 0;
  const k = 1 - Math.exp(-12 * dt);
  player.vx = lerp(player.vx, tvx, k); player.vz = lerp(player.vz, tvz, k);
  player.kx *= Math.exp(-4 * dt); player.kz *= Math.exp(-4 * dt);
  player.x += (player.vx + player.kx) * dt; player.z += (player.vz + player.kz) * dt;
  const r = resolveCircle(player.x, player.z, 0.6); player.x = r.x; player.z = r.z;
  const sp = Math.hypot(player.vx, player.vz);
  if (sp > 0.5 && arsenal.aimT <= 0) player.h += wrapA(Math.atan2(player.vx, player.vz) - player.h) * Math.min(1, dt * 14);
  const f = player.fig;
  animFigure(f, sp, dt); poseAim();
  { const [a, b] = W2(player.x, player.z); f.group.position.set(a, Math.max(groundY(player.x, player.z), swim ? WATER_Y - 1.6 : -99), b); } f.group.rotation.y = player.h + th;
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
        killPed(q, c.vx, c.vz, 'car'); c.bloodT = 2.5;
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
      c.inp = PAD.on && (PAD.rt > 0.05 || PAD.lt > 0.05 || Math.abs(PAD.lx) > 0.05)
        ? { t: clamp(PAD.rt - PAD.lt + (keys.GP_U && !(Math.abs(PAD.ly) > 0.5) ? 1 : 0), -1, 1), s: Math.sign(PAD.lx) * Math.pow(Math.abs(PAD.lx), 1.4), hb: keyDown('hb') }
        : { t: (keyDown('up') ? 1 : 0) - (keyDown('down') ? 1 : 0), s: (keyDown('right') ? 1 : 0) - (keyDown('left') ? 1 : 0), hb: keyDown('hb') };
      player.x = c.x; player.z = c.z;
    } else if (jack) updateCarjack(dt); else updatePlayerOnFoot(dt);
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
    if (!c.exploded && inWater(c.x, c.z)) {
      const k = Math.exp(-2.5 * dt); c.vx *= k; c.vz *= k; c.vf *= k; c.hp -= 22 * dt;
      if (c === player.car && (c.msgT = (c.msgT || 0) - dt) <= 0) { showMsg('La voiture coule ! Sors vite (E) !', 1.5); c.msgT = 2; }
      if (c.hp <= 0 && !c.burning) { c.burning = true; c.burnT = 0.5; }
    }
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
  updateDebris(dt); updatePuffs(dt); updateSkids(dt); updateCorpses(dt); updateGrime(dt);
  pedVoiceT -= dt; preloadPedVoices();
  boomLight.intensity *= Math.exp(-6 * dt);
  managePopulation(dt);
  if (player.alive) manageWanted(dt);
  updateMissions(dt); updateCalls(dt);
  updateWeapons(dt); updatePickups(dt); policeFire(dt);
  if (scene.userData.waterTex) scene.userData.waterTex.offset.x += dt * 0.02;
  let siren = 0;
  for (const c of cars) if (c.isPolice && c.ai && c.ai.mode === 'chase') siren = Math.max(siren, 1 - Math.hypot(c.x - p.x, c.z - p.z) / 90);
  sfx.update(!!player.car, player.car ? Math.abs(player.car.vf) : 0, Math.max(0, siren), gameTime);
}

/* ------------------------------ CAMERA ---------------------------- */
const camT = new THREE.Vector3(), camP = new THREE.Vector3(), _cv = new THREE.Vector3();
let camD = 120, camZoom = 1;
addEventListener('wheel', e => { if (!worldMapOpen && state === 'play') camZoom = clamp(camZoom * Math.exp(e.deltaY * 0.0012), 0.6, 4); }, { passive: true });
const water = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), new THREE.MeshStandardMaterial({ color: '#2fb2f0', roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.72, depthWrite: false }));
water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.receiveShadow = true; water.renderOrder = 2; scene.add(water);
const SEABED_MAT = new THREE.MeshBasicMaterial({ color: '#1b74bd', fog: true });
const seabed = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), SEABED_MAT);
seabed.rotation.x = -Math.PI / 2; seabed.position.y = -45; scene.add(seabed);
function updateCamera(dt) {
  const p = ppos(), sp = Math.hypot(p.vx, p.vz), [wx, wz] = W2(p.x, p.z), th = rotAt(p.x, p.z), c = Math.cos(th), s = Math.sin(th);
  const wvx = c * p.vx + s * p.vz, wvz = -s * p.vx + c * p.vz;
  camD = lerp(camD, (44 + Math.min(sp, 40) * 0.75) * camZoom, 1 - Math.exp(-1.5 * dt));
  camT.x = lerp(camT.x, wx + wvx * 0.55, 1 - Math.exp(-4 * dt));
  camT.z = lerp(camT.z, wz + wvz * 0.55, 1 - Math.exp(-4 * dt));
  camT.y = lerp(camT.y, Math.max(WATER_Y, player.car ? player.car.y : groundY(p.x, p.z)), 1 - Math.exp(-3 * dt));
  const sx = (R() - 0.5) * shake, sz = (R() - 0.5) * shake; shake *= Math.exp(-5 * dt);
  if (camMode === 0 || !player.car) {
    // vue de dessus d'origine, légèrement inclinée
    camera.position.set(camT.x + sx, camT.y + camD, camT.z + camD * 0.12 + sz);
    camera.lookAt(camT.x + sx, camT.y, camT.z + sz);
  } else {
    const car = player.car, hv = car.h + th, fx = Math.sin(hv), fz = Math.cos(hv), gp = car.group.position;
    camP.lerp(_cv.set(gp.x - fx * 11, gp.y + 6.5, gp.z - fz * 11), 1 - Math.exp(-6 * dt));
    camera.position.set(camP.x + sx, camP.y, camP.z + sz);
    camera.lookAt(gp.x + fx * 6, gp.y + 1.5, gp.z + fz * 6);
  }
  water.position.x = seabed.position.x = camT.x; water.position.z = seabed.position.z = camT.z;
}
/* silhouette du joueur quand un immeuble le cache */
const xray = new THREE.Scene();
xray.overrideMaterial = new THREE.MeshBasicMaterial({ color: '#ffd21f', transparent: true, opacity: 0.55, depthWrite: false, depthFunc: THREE.GreaterDepth });
/* ------------------------- LOOK & POST-TRAITEMENT --------------------- */
// même rendu « illustration » que Planète : ombres violettes (jamais noires), lumière chaude,
// halo sur les lumières vives, flou de maquette en haut et en bas de l'image, étalonnage.
const LOOK = { uShadowTint: { value: new THREE.Vector3(0.58, 0.3, 0.82) }, uLitTint: { value: new THREE.Vector3(1.12, 0.98, 0.82) }, uStylize: { value: 1 }, uLevel: { value: 1 } };
const RAMP = `
  {
    float al = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.025);
    float lit = dot(outgoingLight - totalEmissiveRadiance, vec3(0.299, 0.587, 0.114)) / al;
    float t = smoothstep(0.16, 1.0, lit);
    vec3 shade = diffuseColor.rgb * mix(uShadowTint, uLitTint, t) * mix(0.5, 1.14, t) * uLevel;
    outgoingLight = mix(outgoingLight, shade + totalEmissiveRadiance, uStylize);
  }
  #include <opaque_fragment>`;
function stylize(m) {
  if (!m || !m.isMeshStandardMaterial || m.userData.styled || m.transparent) return;
  m.userData.styled = true;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, LOOK);
    sh.fragmentShader = 'uniform vec3 uShadowTint;\nuniform vec3 uLitTint;\nuniform float uStylize;\nuniform float uLevel;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', RAMP);
  };
  m.customProgramCacheKey = () => prevKey() + '|look';
  m.needsUpdate = true;
}
function stylizeScene() { scene.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(stylize); }); }
const TiltShift = {
  uniforms: { tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() }, uAmount: { value: 1 }, uFocus: { value: 0.5 }, uBand: { value: 0.2 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uStep; uniform float uAmount; uniform float uFocus; uniform float uBand; varying vec2 vUv;
    void main() {
      float k = uAmount * smoothstep(uBand, uBand + 0.32, abs(vUv.y - uFocus));
      vec4 c = texture2D(tDiffuse, vUv) * 0.2270270270;
      vec2 o1 = uStep * 1.3846153846 * k, o2 = uStep * 3.2307692308 * k;
      c += (texture2D(tDiffuse, vUv + o1) + texture2D(tDiffuse, vUv - o1)) * 0.3162162162;
      c += (texture2D(tDiffuse, vUv + o2) + texture2D(tDiffuse, vUv - o2)) * 0.0702702703;
      gl_FragColor = c;
    }`,
};
const Grade = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 0.8 }, uLift: { value: 1 }, uGrit: { value: 1 } },
  vertexShader: TiltShift.vertexShader,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uSat; uniform float uLift; uniform float uGrit; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      float sh = 1.0 - smoothstep(0.0, 0.35, l), hi = smoothstep(0.35, 1.2, l);
      c.rgb += (vec3(0.035, -0.01, 0.05) * sh + vec3(0.04, 0.012, -0.03) * hi) * uLift;
      // ambiance « Gotham » : ombres vert-de-gris, hautes lumières ambrées (sodium), contraste, vignettage
      c.rgb += (vec3(-0.02, 0.012, 0.018) * sh + vec3(0.035, 0.012, -0.04) * hi) * uGrit;
      c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), 0.35 * uGrit);
      vec2 vq = vUv - 0.5; c.rgb *= 1.0 - dot(vq, vq) * 1.1 * uGrit;
      gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
    }`,
};
// silhouette du joueur quand il passe sous un toit : copies des pièces avec un test de profondeur inversé,
// dessinées dans le même rendu que la scène (avec l'anticrénelage, la profondeur ne survit pas d'un rendu à l'autre)
// ordre de rendu : décor, puis silhouette (999, ne voit que la profondeur du décor), puis le véhicule lui-même (1000)
const XRAY_MAT = new THREE.MeshBasicMaterial({ color: '#ffd21f', opacity: 0.55, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false,
  blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
XRAY_MAT.userData.styled = true;
const xrayed = new Set();
function xrayFor(group) {
  if (!group.userData.xr) {
    const list = []; group.traverse(o => { if (o.isMesh && !o.userData.isXr) list.push(o); });
    group.userData.xr = list.map(o => { const m = new THREE.Mesh(o.geometry, XRAY_MAT); m.userData.isXr = true; m.renderOrder = 999; o.renderOrder = 1000; m.castShadow = m.receiveShadow = false; o.add(m); return m; });
    xrayed.add(group);
  }
  return group.userData.xr;
}
function updateXray() {
  const show = state !== 'menu' && player.alive && !(camMode === 1 && player.car);
  const cur = player.car ? player.car.group : player.fig && player.fig.group;
  for (const g of xrayed) if (g !== cur) for (const m of g.userData.xr) m.visible = false;
  if (cur) for (const m of xrayFor(cur)) m.visible = show && m.parent.visible;
}
let post = null;
function makePost() {
  const ext = renderer.extensions, flt = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: flt ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.45, 1.05);
  bloom.separableBlurMaterials.forEach(m => {
    const r = m.defines.KERNEL_RADIUS, s = Math.max(1, r / 2);
    m.uniforms.gaussianCoefficients.value = Array.from({ length: r }, (_, i) => 0.39894 * Math.exp(-0.5 * i * i / (s * s)) / s);
  });
  composer.addPass(bloom);
  const tilts = [0, 1, 2, 3].map(() => new ShaderPass(TiltShift));
  tilts.forEach(p => composer.addPass(p));
  const grade = new ShaderPass(Grade); composer.addPass(grade);
  composer.addPass(new OutputPass());
  const P = {
    composer, bloom, grade, tilts,
    setSize() {
      const w = innerWidth, h = innerHeight, pr = renderer.getPixelRatio();
      composer.setPixelRatio(pr); composer.setSize(w, h);
      const W = w * pr, H = h * pr;
      bloom.resolution.set(W * 0.5, H * 0.5); bloom.setSize(W * 0.5, H * 0.5);
      tilts[0].uniforms.uStep.value.set(1 / W, 0); tilts[1].uniforms.uStep.value.set(0, 1 / H);
      tilts[2].uniforms.uStep.value.set(2.2 / W, 0); tilts[3].uniforms.uStep.value.set(0, 2.2 / H);
    },
    setTilt(k) { tilts.forEach(p => { p.uniforms.uAmount.value = k; p.enabled = k > 0.02; }); },
  };
  P.setSize(); return P;
}
let _styleT = 0;
function renderFrame() {
  WIND.uTime.value = performance.now() / 1000;
  if ((_styleT = (_styleT + 1) % 30) === 1) stylizeScene();
  if (!post) { try { post = makePost(); } catch (e) { console.warn('post-traitement indisponible', e); post = false; } }
  updateXray();
  if (post) {
    // flou de maquette plus fort en vue de dessus ; presque rien en vue poursuite
    post.setTilt(camMode === 1 && player.car ? 0.25 : 0.85 / Math.sqrt(camZoom));
    post.composer.render();
    return;
  }
  renderer.render(scene, camera);
}

/* ------------------------- JOUR / NUIT & MÉTÉO ------------------------ */
const DAY_LEN = 720; // secondes réelles pour 24 h de jeu
const WEATHERS = {
  clear: { name: 'Ensoleillé', icon: '☀️', cloud: 0, rain: 0, fog: 0, storm: 0, p: 24 },
  cloudy: { name: 'Nuageux', icon: '⛅', cloud: 0.65, rain: 0, fog: 0, storm: 0, p: 25 },
  rain: { name: 'Pluie', icon: '🌧️', cloud: 0.9, rain: 1, fog: 0.15, storm: 0, p: 22 },
  storm: { name: 'Orage', icon: '⛈️', cloud: 1, rain: 1, fog: 0.25, storm: 1, p: 8 },
  fog: { name: 'Brouillard', icon: '🌫️', cloud: 0.45, rain: 0, fog: 1, storm: 0, p: 18 },
};
const ENV = { hour: 9.5, w: 'clear', wT: 150, cloud: 0, rain: 0, fog: 0, storm: 0, wet: 0, flash: 0, night: 0 };
// clés horaires : ciel, couleur/intensité de l'astre, hémisphère (ciel, sol, intensité), environnement, teintes ombre / lumière
const NIGHT_K = ['#0b1430', '#8fa8ff', 0.5, '#33447a', '#141826', 0.32, 0.1, [0.22, 0.22, 0.5], [0.62, 0.74, 1.1]];
const DAY_K = ['#a6b4bd', '#fbeccd', 2.7, '#d6dde3', '#77705f', 0.36, 0.3, [0.44, 0.4, 0.58], [1.08, 0.98, 0.84]];
const SKYK = [
  [0, ...NIGHT_K], [4.8, ...NIGHT_K],
  [5.6, '#3a3560', '#ff9a6a', 0.12, '#6a5a8a', '#2a2430', 0.3, 0.15, [0.4, 0.26, 0.6], [0.95, 0.75, 0.8]],
  [6.6, '#f4a77c', '#ffb070', 1.7, '#ffd9b8', '#8a7a86', 0.38, 0.25, [0.55, 0.3, 0.72], [1.2, 0.92, 0.72]],
  [8.5, ...DAY_K], [16.5, ...DAY_K],
  [18.8, '#f59a68', '#ff9450', 1.6, '#ffc8a0', '#8a6e7a', 0.38, 0.25, [0.56, 0.28, 0.7], [1.25, 0.9, 0.66]],
  [20, '#5a3f78', '#ff7a6a', 0.12, '#6a5a9a', '#262236', 0.3, 0.15, [0.38, 0.24, 0.6], [0.9, 0.72, 0.85]],
  [21.2, ...NIGHT_K], [24, ...NIGHT_K],
].map(k => k.map(v => typeof v === 'string' ? new THREE.Color(v) : v));
const SUNRISE = 5.6, SUNSET = 20;
const _k = { sky: new THREE.Color(), sun: new THREE.Color(), hs: new THREE.Color(), hg: new THREE.Color() }, _gry = new THREE.Color(), _sd = new THREE.Vector3();
const SEABED = new THREE.Color('#1b74bd'), FOG_GRAY = new THREE.Color('#c4c9d0');
// étoiles (visibles en vue poursuite, la nuit, par ciel dégagé)
const stars = (() => {
  const n = 1400, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, y = 0.08 + Math.random() * 0.92, r = Math.sqrt(1 - y * y);
    p.set([Math.cos(a) * r * 900, y * 900, Math.sin(a) * r * 900], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const o = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  o.frustumCulled = false; o.renderOrder = -1; o.userData.styled = true; scene.add(o); return o;
})();
// pluie : traits calculés sur la carte graphique, fixes dans le monde (repliés dans une boîte qui suit la caméra)
const rain = (() => {
  const n = 9000, p = new Float32Array(n * 6), e = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = Math.random() * 160, y = Math.random() * 100, z = Math.random() * 160;
    p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOrigin: { value: new THREE.Vector3() }, uOpacity: { value: 0 }, uWind: { value: new THREE.Vector2(4, 2) }, uColor: { value: new THREE.Color('#c8d6ea') } },
    vertexShader: `
      uniform float uTime; uniform vec3 uOrigin; uniform vec2 uWind; attribute float aEnd; varying float vEnd;
      void main() {
        vec3 p = position; vEnd = aEnd;
        float y = mod(p.y - uTime * 42.0, 100.0);
        vec2 xz = mod(p.xz - uOrigin.xz + uWind * (100.0 - y) * 0.03, 160.0) - 80.0;
        vec3 w = vec3(uOrigin.x + xz.x, uOrigin.y - 12.0 + y, uOrigin.z + xz.y);
        w += aEnd * vec3(-uWind.x * 0.08, 2.6, -uWind.y * 0.08);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying float vEnd; void main() { gl_FragColor = vec4(uColor, uOpacity * (1.0 - vEnd * 0.8)); }`,
    transparent: true, depthWrite: false,
  });
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 3; o.visible = false; o.userData.styled = true; scene.add(o); return o;
})();
// phares de la voiture du joueur : un vrai faisceau la nuit et par mauvais temps
const headLight = new THREE.SpotLight('#fff1c8', 0, 70, 0.6, 0.55, 1.1);
scene.add(headLight, headLight.target);
function setWeather(k, msg) {
  ENV.w = k; ENV.wT = 100 + Math.random() * 140;
  if (msg) showMsg(WEATHERS[k].icon + ' ' + WEATHERS[k].name, 2.5);
}
function nextWeather() {
  const keys = Object.keys(WEATHERS).filter(k => k !== ENV.w), tot = keys.reduce((s, k) => s + WEATHERS[k].p, 0);
  let r = Math.random() * tot; for (const k of keys) if ((r -= WEATHERS[k].p) < 0) return k;
  return 'clear';
}
let _clockTxt = '';
function updateEnv(dt, running) {
  if (running) {
    ENV.hour = (ENV.hour + dt * 24 / DAY_LEN) % 24;
    if ((ENV.wT -= dt) < 0) setWeather(nextWeather(), true);
  }
  // la météo glisse vers sa cible (~20 s) ; le sol sèche lentement
  const W = WEATHERS[ENV.w], kk = 1 - Math.exp(-dt * 0.12);
  for (const f of ['cloud', 'rain', 'fog', 'storm']) ENV[f] += (W[f] - ENV[f]) * kk;
  ENV.wet += ((ENV.rain > 0.3 ? 1 : 0) - ENV.wet) * (1 - Math.exp(-dt * (ENV.rain > 0.3 ? 0.15 : 0.012)));
  // heure -> clés
  const h = ENV.hour; let i = 0; while (SKYK[i + 1][0] <= h) i++;
  const A = SKYK[i], B = SKYK[i + 1], t = (h - A[0]) / (B[0] - A[0]);
  _k.sky.lerpColors(A[1], B[1], t); _k.sun.lerpColors(A[2], B[2], t);
  _k.hs.lerpColors(A[4], B[4], t); _k.hg.lerpColors(A[5], B[5], t);
  let sunI = lerp(A[3], B[3], t), hemiI = lerp(A[6], B[6], t), envI = lerp(A[7], B[7], t);
  const sT = [0, 1, 2].map(j => lerp(A[8][j], B[8][j], t)), lT = [0, 1, 2].map(j => lerp(A[9][j], B[9][j], t));
  ENV.night = 1 - smooth01((sunI - 0.4) / 1.4);
  const day = 1 - ENV.night, c = ENV.cloud, r = ENV.rain, fg = ENV.fog;
  // nuages : moins de soleil, plus de lumière diffuse, ciel gris
  sunI *= 1 - 0.78 * c; hemiI *= 1 + 0.6 * c * day; envI *= 1 + 0.3 * c;
  _gry.setScalar(_k.sky.r * 0.3 + _k.sky.g * 0.59 + _k.sky.b * 0.11);
  _k.sky.lerp(_gry, 0.75 * c).multiplyScalar(1 - 0.28 * c - 0.15 * r);
  for (let j = 0; j < 3; j++) { sT[j] = lerp(sT[j], [0.62, 0.56, 0.78][j] * (0.4 + 0.6 * day), 0.5 * c); lT[j] = lerp(lT[j], 1, 0.4 * c); }
  // éclairs
  if (ENV.storm > 0.5 && running && Math.random() < dt * 0.12) {
    ENV.flash = 1; sfx.thunder(0.4 + Math.random() * 1.8, 0.7 + Math.random() * 0.5);
  }
  ENV.flash *= Math.exp(-dt * 7);
  const fl = ENV.flash * (0.6 + 0.4 * Math.sin(performance.now() * 0.06));
  // application
  const fogCol = _gry.copy(_k.sky).lerp(FOG_GRAY.clone().multiplyScalar(0.25 + 0.75 * day), fg * 0.7);
  scene.background.copy(_k.sky).lerp(fogCol, fg * 0.8).lerp(FOG_GRAY, fl * 0.6);
  scene.fog.color.copy(scene.background);
  scene.fog.near = lerp(280, 8, fg); scene.fog.far = lerp(560, 105, fg);
  sun.color.copy(_k.sun); sun.intensity = sunI;
  hemi.color.copy(_k.hs); hemi.groundColor.copy(_k.hg); hemi.intensity = hemiI + fl * 3.5;
  scene.environmentIntensity = envI + fl * 0.6;
  LOOK.uShadowTint.value.set(...sT); LOOK.uLitTint.value.set(...lT);
  LOOK.uLevel.value = lerp(1, 0.3, ENV.night) * (1 - 0.3 * c * day) * (1 - 0.12 * r) * (1 - 0.1 * fg * day) + fl * 0.9;
  // course de l'astre : le soleil de l'aube au crépuscule, la lune la nuit (changement quand l'intensité est au plus bas)
  const up = h >= SUNRISE && h < SUNSET, at = up ? (h - SUNRISE) / (SUNSET - SUNRISE) : ((h - SUNSET + 24) % 24) / (24 - SUNSET + SUNRISE);
  _sd.set(Math.cos(Math.PI * at) * 0.9, 0.22 + 0.78 * Math.sin(Math.PI * at), 0.35).normalize();
  sun.position.copy(camT).addScaledVector(_sd, 220); sun.target.position.copy(camT);
  // lumières de la ville, phares
  const lights = Math.max(ENV.night, 0.55 * Math.max(r, fg, c * 0.6));
  M_LITI.emissiveIntensity = 0.35 + 1.1 * ENV.night + 0.3 * c;
  headMat.emissiveIntensity = 0.6 + 2.6 * lights; tailMat.emissiveIntensity = 0.4 + 1.5 * lights;
  if (post) { post.bloom.strength = 0.4 + 0.2 * ENV.night; post.grade.uniforms.uLift.value = 1 - 0.9 * ENV.night; post.grade.uniforms.uSat.value = 0.8 - 0.3 * c - 0.12 * fg; }
  SEABED_MAT.color.copy(SEABED).multiplyScalar(0.18 + 0.82 * day * (1 - 0.4 * c));
  stars.position.copy(camera.position); stars.material.opacity = ENV.night * (1 - c) * (1 - fg);
  const car = player.car;
  if (car && lights > 0.05) {
    const hv = car.h + rotAt(car.x, car.z), fx = Math.sin(hv), fz = Math.cos(hv), gp = car.group.position;
    headLight.position.set(gp.x + fx * 2.2, gp.y + 1.2, gp.z + fz * 2.2);
    headLight.target.position.set(gp.x + fx * 22, gp.y - 1, gp.z + fz * 22);
    headLight.intensity = 260 * lights;
  } else headLight.intensity = 0;
  // pluie, flaques, ombres de nuages
  rain.visible = r > 0.02; rain.material.uniforms.uOpacity.value = 0.6 * r * (0.45 + 0.55 * day) + 0.12 * r;
  rain.material.uniforms.uWind.value.set(4 + 10 * ENV.storm, 2 + 5 * ENV.storm);
  rain.material.uniforms.uTime.value = performance.now() / 1000; rain.material.uniforms.uOrigin.value.copy(camT);
  TXU.uWet.value = ENV.wet;
  TXU.uCloudSh.value = 0.32 * Math.min(1, c * 2.2) * (1 - Math.min(1, Math.max(0, c - 0.6) * 2.5)) * day;
  TXU.uCloudOff.value.x += dt * 0.025; TXU.uCloudOff.value.y += dt * 0.012;
  WIND.uWind.value = 1 + 1.6 * ENV.storm + 0.5 * r;
  sfx.setRain(r);
  // horloge du HUD
  const icon = ENV.night > 0.5 && ENV.w === 'clear' ? '🌙' : WEATHERS[ENV.w].icon, wname = ENV.night > 0.5 && ENV.w === 'clear' ? 'Dégagé' : WEATHERS[ENV.w].name;
  const txt = `${icon} ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 4) * 15).padStart(2, '0')} · ${wname}`;
  if (txt !== _clockTxt) { _clockTxt = txt; $('clock').textContent = txt; }
}

/* ------------------------------ START ----------------------------- */
let ready = false;
function setupWorld() {
  genBlocks(); genGold(); buildWorldMap();
  player.fig = makeFigure({ skin: '#ffcd94', shirt: '#d01712', pants: '#1b2a34', hair: '#2b1b0e', hat: null });
  scene.add(player.fig.group);
  player.x = START.i * CELL + HR + 1.6; player.z = START.j * CELL + 21; player.h = -Math.PI / 2;
  { const [a, b] = W2(player.x, player.z); camT.set(a, groundY(player.x, player.z), b); }
  updateChunks(player.x, player.z, true);
  new Car('sports', START.i * CELL + 5.4, START.j * CELL + 20, 0, '#d01712');
  for (let k = 0; k < PED_N; k++) spawnPed(0, 140);
  for (let k = 0; k < TRAFFIC_N; k++) spawnTraffic(15, 150);
  spawnTraffic(40, 150, 'police'); spawnTraffic(40, 150, 'police');
  ready = true;
}

function startGame() {
  if (state !== 'menu' || !ready) return;
  sfx.init();
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  state = 'play'; { const [a, b] = W2(player.x, player.z); camT.set(a, groundY(player.x, player.z), b); } camD = 44;
  showMsg('Vole une voiture avec E, puis trouve un téléphone vert ! (Tab = carte)', 5);
}
$('play').addEventListener('click', startGame);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  pollPad(dt);
  if (state === 'play' && worldMapOpen) { mapKeys(dt); if (mapDirty || cars.some(c => c.isPolice && c.ai && c.ai.mode === 'chase')) drawWorldMap(); return; }
  if (state === 'play') { update(dt); updateHUD(dt); updateZone(dt); drawMinimap(); }
  updateCamera(state === 'paused' ? 0 : dt);
  updateEnv(state === 'paused' ? 0 : dt, state === 'play');
  if (state === 'menu') {
    gameTime += dt;
    const [qx, qz] = W2(player.x, player.z), gy = groundY(player.x, player.z), a = gameTime * 0.06, cx = qx + Math.sin(a) * 40, cz = qz + Math.cos(a) * 40;
    camera.position.set(cx, gy + 70, cz + 60); camera.lookAt(cx, gy, cz);
  }
  renderFrame();
}

setTimeout(() => { setupWorld(); $('loading').textContent = 'Appuie sur Entrée ou clique sur JOUER'; }, 30);
window.__game = {
  player, cars, peds, phones, chunks, get mission() { return mission; }, get state() { return state; }, get wanted() { return wanted; },
  addHeat, keys, corpses, vents, steam, arsenal, pickups, fire, WEAPONS, startCarjack, get jack() { return jack; }, killPed, alarm, press: (code, key) => onPress({ code, key }), updateChunks, zoneName, nearestSpecial, W2, W2inv, terrainH, groundY, bKind, surfAt, LANDMARKS, setZoom: z => { camZoom = z; }, get START() { return START; },
  scene, sun, hemi, get post() { return post; }, LOOK, ENV, setWeather, CALL, incomingCall,
  step(n = 60) { for (let i = 0; i < n; i++) { pollPad(1 / 60); update(1 / 60); updateHUD(1 / 60); updateZone(1 / 60); updateCamera(1 / 60); } drawMinimap(); renderFrame(); },
};
requestAnimationFrame(frame);
