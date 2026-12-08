(async () => {
'use strict';
const $ = s => document.querySelector(s);
let THREE, GLTFLoader, RoomEnvironment, SkeletonUtils;
try {
  THREE = await import('three');
  ({ GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'));
  ({ RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js'));
  SkeletonUtils = await import('three/addons/utils/SkeletonUtils.js');
  await Promise.race([
    Promise.all(['700 40px Fredoka', '600 40px Fredoka'].map(f => document.fonts.load(f))),
    new Promise(r => setTimeout(r, 2500)),
  ]);
} catch (e) { $('#lt').textContent = 'Gagal memuat. Cek koneksi internet lalu muat ulang.'; throw e; }

const CFG = window.HEXA, Z = CFG.zones;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const hash = n => { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); };

/* ---------- posisi zona di sepanjang sumbu X ---------- */
{ let a = -Z[0].w / 2; Z.forEach(z => { z.x0 = a; z.cx = a + z.w / 2; a += z.w; }); }
const zone = id => Z.find(z => z.id === id);
zone('street').cx -= 14;                       // titik henti di awal jalan toko
const END = zone('p2').cx;
const GO_X = zone('gameover').cx;

/* =========================================================
   RENDERER, KAMERA, CAHAYA
   ========================================================= */
const canvas = $('#world');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .55;
scene.fog = new THREE.Fog('#bfe6ff', 34, 80);

const camera = new THREE.PerspectiveCamera(32, 1, .1, 300);
let mobile = false;
function resize() {
  const w = innerWidth, h = innerHeight; mobile = w <= 760;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < .8 ? 44 : 32;
  // geser pandangan: robot di kanan panel (desktop) atau di atas panel (ponsel)
  camera.setViewOffset(w, h, mobile ? 0 : -w * .17, mobile ? h * .17 : 0, w, h);
}
addEventListener('resize', resize); resize();

const hemi = new THREE.HemisphereLight('#ffffff', '#5a5070', 1.1);
const sun = new THREE.DirectionalLight('#fff3df', 2.2);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -12, near: 1, far: 60 });
sun.shadow.camera.updateProjectionMatrix();
scene.add(hemi, sun, sun.target);

/* =========================================================
   PEMBANTU GEOMETRI
   ========================================================= */
const mats = new Map();
function M(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .05, ...o }));
  return mats.get(k);
}
const glowM = (color, i = 1.4) => M(color, { emissive: color, emissiveIntensity: i });
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? M(mat) : mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m); return m;
}
const geos = new Map();
const geo = (k, f) => geos.get(k) || (geos.set(k, f()), geos.get(k));
const box = (p, w, h, d, c, x, y, z) => mesh(geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), c, x, y, z, p);
const cyl = (p, rt, rb, h, c, x, y, z, s = 20) => mesh(geo(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)), c, x, y, z, p);
const ball = (p, r, c, x, y, z) => mesh(geo(`s${r}`, () => new THREE.SphereGeometry(r, 24, 18)), c, x, y, z, p);
const grp = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); if (p) p.add(g); return g; };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function label(p, text, x, y, z, { w = 3, h = .8, bg = '#16121f', fg = '#fff', size = 74 } = {}) {
  const tex = canvasTex(512, Math.round(512 * h / w), (c, W, H) => {
    c.fillStyle = bg; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 30); c.fill();
    c.lineWidth = 8; c.strokeStyle = '#16121f'; c.stroke();
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    let s = size; do { c.font = `700 ${s}px Fredoka, system-ui, sans-serif`; s -= 4; } while (c.measureText(text).width > W - 40 && s > 20);
    c.fillText(text, W / 2, H / 2 + 4);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  m.position.set(x, y, z); p.add(m); return m;
}

const tickers = [];                          // animasi per zona: fn(t, dt)
function tree(p, x, z, s = 1) {
  const g = grp(p, x, 0, z); g.scale.setScalar(s);
  cyl(g, .22, .3, 1.8, '#8a5a34', 0, .9, 0, 8);
  ball(g, 1.1, '#3fae52', 0, 2.6, 0); ball(g, .8, '#4cc25e', -.8, 2.2, .2); ball(g, .8, '#35984a', .8, 2.3, -.1);
}
function lamp(p, x, z) {
  cyl(p, .08, .12, 4, '#3b3b52', x, 2, z, 8);
  ball(p, .28, glowM('#ffe68a'), x, 4.1, z);
}
function building(p, x, z, w, h, d, color, lit = .5, seed = 1) {
  const g = grp(p, x, 0, z);
  box(g, w, h, d, color, 0, h / 2, 0);
  box(g, w + .2, .25, d + .2, '#2a2640', 0, h + .1, 0);
  const cols = Math.max(1, Math.floor(w / .9)), rows = Math.floor((h - 1) / 1.1);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
    box(g, .45, .6, .06, hash(seed * 31 + r * 7 + c) < lit ? glowM('#ffd86b', .9) : M('#3a4470', { roughness: .15, metalness: .5 }),
      -w / 2 + (c + .5) * (w / cols), 1.2 + r * 1.1, d / 2 + .02);
  return g;
}
function roof(p, w, h, d, color, x, y, z) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
  return mesh(g, color, x, y, z, p);
}
function flagMesh(p, w, h, x, y, z) {
  const tex = canvasTex(8, 8, c => { c.fillStyle = '#e81018'; c.fillRect(0, 0, 8, 4); c.fillStyle = '#fff'; c.fillRect(0, 4, 8, 4); });
  const g = new THREE.PlaneGeometry(w, h, 24, 8); g.translate(w / 2, 0, 0);
  const base = g.attributes.position.array.slice();
  const m = mesh(g, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: .7 }), x, y, z, p);
  tickers.push(t => {
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const px = base[i * 3]; a.setZ(i, Math.sin(px * 3 - t * 6) * .16 * (px / w)); }
    a.needsUpdate = true; g.computeVertexNormals();
  });
  return m;
}

/* ---------- logo kubus HEXA ---------- */
function hexCube(p, s, x, y, z) {
  const g = grp(p, x, y, z);
  const cube = mesh(new THREE.BoxGeometry(s, s, s), [
    '#e81018', '#a8000a', '#ff6b6f', '#7a0007', '#c9000a', '#a8000a'].map(c => M(c, { roughness: .25 })), 0, 0, 0, g);
  cube.add(new THREE.LineSegments(new THREE.EdgesGeometry(cube.geometry), new THREE.LineBasicMaterial({ color: '#16121f' })));
  return g;
}

/* =========================================================
   TANAH & JALUR
   ========================================================= */
const world = grp(scene);
const zg = {};
Z.forEach((z, i) => {
  const mid = z.x0 + z.w / 2;
  const g = zg[z.id] = grp(world, mid, 0, 0);      // semua properti diletakkan relatif ke tengah zona
  const lip = i === 0 ? 30 : 0, tail = i === Z.length - 1 ? 30 : 0;
  const w = z.w + lip + tail, off = (tail - lip) / 2;
  box(g, w, 1.2, 22, z.ground, off, -.6, -5).castShadow = false;
  box(g, w, 3, 21.6, '#2b2236', off, -2.7, -5).castShadow = false;
  box(g, w, .04, 2.6, M('#ffffff', { transparent: true, opacity: .14 }), off, .02, 0).castShadow = false;
  for (let k = -z.w / 2 + 1; k < z.w / 2; k += 2.4) box(g, .9, .05, .14, '#ffd23f', k, .05, 1.55).castShadow = false;
  if (z.tag.match(/^20/)) {                    // tiang tahun
    cyl(g, .09, .09, 2.2, '#8a5a34', 4.2, 1.1, -2.2, 8);
    label(g, z.tag, 4.2, 2.45, -2.1, { w: 2.2, h: .95, bg: '#ffd23f', fg: '#2a1a00', size: 130 });
  }
  // perbukitan / kota latar
  for (let k = 0; k < Math.ceil(z.w / 5); k++) {
    const x = -z.w / 2 + k * 5 + 2.5, s = hash(i * 17 + k);
    if (z.night > .5) building(g, x, -15, 2.6 + s * 1.4, 3 + s * 6, 2, '#232352', .35, i * 40 + k).traverse(o => o.castShadow = false);
    else { const hill = ball(g, 3.2, z.id === 'octa' ? '#4a7fc0' : '#7fa8c9', x, -.5, -16); hill.scale.y = .55 + s * .9; hill.castShadow = false; }
  }
});

/* ================= INTRO ================= */
{ const g = zg.intro;
  const cubes = [[-3, 6.2, -7, 1.5], [6.5, 7, -9, 1], [9, 3.6, -6, .8]].map(([x, y, zz, s]) => hexCube(g, s, x, y, zz));
  tickers.push(t => cubes.forEach((c, i) => { c.rotation.set(t * .4 + i, t * .6 + i, 0); c.position.y = [6.2, 7, 3.6][i] + Math.sin(t * 1.4 + i * 2) * .3; }));
  [-4.5, 4.8].forEach(x => cyl(g, .28, .34, 5.4, '#e81018', x, 2.7, -4.5));
  label(g, 'HEXA INTEGRA MANDIRI', .15, 5.5, -4.4, { w: 10, h: 1.25, bg: '#ffffff', fg: '#d40c14' });
  tree(g, -9, -6, 1.2); tree(g, 9.5, -8, 1.5); tree(g, 12, -4, .9); tree(g, -12, -9, 1.4);
}

/* ================= 2018: bangunan tumbuh bata demi bata ================= */
const bricks = [];
{ const g = zg.boot, cols = 8, rows = 7;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (r < 3 && (c === 3 || c === 4)) continue;
    const m = box(g, .95, .75, 2.4, r === rows - 1 ? '#c0463a' : (r + c) % 2 ? '#e8c08e' : '#d6a873', -1 + c, .4 + r * .78, -6);
    bricks.push(m);
  }
  const rf = roof(g, 9, 2.4, 3, '#d8453a', 2.5, 5.5, -6); bricks.push(rf);
  bricks.forEach(m => m.userData.y = m.position.y);
  box(g, 1.8, 2.3, .15, '#5a3a24', 2.5, 1.15, -4.85);
  // derek
  cyl(g, .18, .18, 9, '#f5bd1f', 9, 4.5, -7, 8); box(g, 7, .3, .3, '#f5bd1f', 6.5, 9, -7);
  const hook = grp(g, 4.2, 9, -7); cyl(hook, .03, .03, 2, '#16121f', 0, -1, 0, 6); box(hook, .8, .6, .8, '#d6a873', 0, -2.3, 0);
  tickers.push(t => hook.rotation.z = Math.sin(t * 1.2) * .15);
  [[-3.4, -2.4], [6.8, -2.6], [-5, -3.6]].forEach(([x, z]) => { cyl(g, .06, .38, 1, '#ff7a2e', x, .5, z); cyl(g, .22, .27, .2, '#ffffff', x, .55, z); });
  label(g, 'SEDANG DIBANGUN', -4.6, 2, -3.2, { w: 3.4, h: .8, bg: '#ffd23f', fg: '#16121f' });
}

/* ================= 2019: gedung, bendera, bug ================= */
const bug = {};
{ const g = zg.school;
  box(g, 10, 4.4, 3, '#f0e4c8', 1.5, 2.2, -8); roof(g, 11, 2.2, 3.4, '#d8453a', 1.5, 4.4, -8);
  for (let i = 0; i < 6; i++) cyl(g, .22, .22, 3.8, '#ffffff', -2.6 + i * 1.65, 1.9, -6.2, 12);
  box(g, 1.7, 2.4, .2, '#7a4a2a', 1.5, 1.2, -6.45);
  cyl(g, .07, .07, 8, '#b8bcc8', -5.5, 4, -5, 8); flagMesh(g, 2.2, 1.45, -5.45, 7.2, -5);
  ['#46d7ff', '#ffd23f', '#ff5a5f', '#7dde7a'].forEach((c, i) => box(g, 1.6 - i * .15, .5, 1.2, c, -3.6, .25 + i * .5, -3.6));
  tree(g, 9, -5, 1.3); tree(g, -10, -7, 1.2);
  // bug "Error 404"
  const b = grp(g, 3.2, 0, .1); Object.assign(bug, { g: b, alive: true, x: zone('school').x0 + 14 + 3.2 });
  const shell = ball(b, .62, M('#6fd86c', { roughness: .25 }), 0, .66, 0); shell.scale.set(1.2, .85, 1);
  ball(b, .36, '#2a2438', -.72, .66, 0);
  [-.18, .18].forEach(z => { ball(b, .11, glowM('#ffffff', .6), -1.02, .72, z); ball(b, .05, '#16121f', -1.12, .72, z); cyl(b, .025, .025, .6, '#16121f', -.9, 1.15, z, 6).rotation.z = .5; });
  for (let i = 0; i < 3; i++) [-1, 1].forEach(s => { const l = cyl(b, .06, .06, .6, '#16121f', -.4 + i * .42, .28, .5 * s, 6); l.rotation.x = -.7 * s; });
  const tag = label(b, 'Error 404', 0, 1.9, 0, { w: 1.9, h: .55, bg: '#e81018' });
  tickers.push(t => { b.position.y = Math.abs(Math.sin(t * 6)) * .08; tag.position.y = 1.9 + Math.sin(t * 3) * .06; });
}

/* ================= 2020: badai pandemi ================= */
let storm, bolt;
{ const g = zg.gameover;
  box(g, 3, 5, 2.4, '#2a2a38', 2, 2.5, -6);
  const leds = [];
  for (let k = 0; k < 6; k++) { box(g, 2.5, .45, .1, '#3c3c4e', 2, .7 + k * .75, -4.77); leds.push(ball(g, .09, glowM(k === 2 ? '#ff3b3b' : '#2f8a4a'), 3, .7 + k * .75, -4.68)); }
  tickers.push(t => leds[2].visible = Math.sin(t * 9) > 0);
  [[-8, -9, 6], [-4.5, -10, 8], [8, -9, 7], [11.5, -10, 5]].forEach(([x, z, h], i) => building(g, x, z, 3, h, 2.4, '#33303f', .08, i + 3));
  const cm = M('#2b2636', { roughness: 1 });
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const c = grp(g, -13 + i * 3.3, 9.2 + hash(i) * 1.6, -8 - hash(i + 4) * 3);
    ball(c, 1.4, cm, 0, 0, 0); ball(c, 1, cm, 1.3, -.2, 0); ball(c, 1, cm, -1.3, -.3, 0); c.children.forEach(m => m.castShadow = false); clouds.push(c);
  }
  tickers.push(t => clouds.forEach((c, i) => c.position.x = -13 + i * 3.3 + Math.sin(t * .4 + i) * .8));
  const N = 700, pos = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) { const x = (hash(i) - .5) * 30, y = hash(i + 1) * 11, z = (hash(i + 2) - .6) * 16; pos.set([x, y, z, x + .1, y + .55, z], i * 6); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  storm = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#a9c8ff', transparent: true, opacity: .55 })); g.add(storm);
  tickers.push((t, dt) => {
    const a = rg.attributes.position.array;
    for (let i = 0; i < a.length; i += 6) { a[i + 1] -= dt * 16; a[i + 4] -= dt * 16; if (a[i + 1] < 0) { a[i + 1] += 11; a[i + 4] += 11; } }
    rg.attributes.position.needsUpdate = true;
  });
  bolt = new THREE.PointLight('#cfe0ff', 0, 40, 1); bolt.position.set(-3, 8, -3); g.add(bolt);
}

/* ================= 2021: OCTA VMS ================= */
{ const g = zg.octa;
  const sg = new THREE.PlaneGeometry(30, 11, 60, 24); sg.rotateX(-PI / 2);
  mesh(sg, M('#1f86d0', { roughness: .12, metalness: .35 }), 0, .35, -9.5, g).castShadow = false;
  box(g, 30, .5, .4, '#e8c98a', 0, .25, -3.9);
  tickers.push(t => { const a = sg.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, Math.sin(a.getX(i) * .9 + t * 2) * .12 + Math.sin(a.getZ(i) * 1.3 + t * 1.4) * .1); a.needsUpdate = true; sg.computeVertexNormals(); });
  const ship = grp(g, -1, .5, -9);
  const hull = new THREE.Shape(); hull.moveTo(-3.6, 1.2); hull.lineTo(4, 1.2); hull.lineTo(2.8, -.2); hull.lineTo(-3, -.2); hull.closePath();
  mesh(new THREE.ExtrudeGeometry(hull, { depth: 2.2, bevelEnabled: true, bevelSize: .1, bevelThickness: .1 }), '#e81018', 0, 0, -1.1, ship);
  box(ship, 3.4, 1.4, 1.8, '#f4f0e8', -1, 2, 0);
  for (let i = 0; i < 4; i++) box(ship, .45, .45, .05, glowM('#7fd0ff', .5), -2.2 + i * .8, 2.15, .93);
  cyl(ship, .3, .3, 1.4, '#3a3a52', 0, 3.3, 0);
  tickers.push(t => { ship.position.y = .5 + Math.sin(t * 1.8) * .18; ship.rotation.z = Math.sin(t * 1.3) * .035; ship.position.x = -1 + Math.sin(t * .35) * 3; });
  // radar
  cyl(g, .12, .18, 4.4, '#6c7894', -6, 2.2, -3);
  const dish = grp(g, -6, 4.6, -3);
  const d = mesh(new THREE.SphereGeometry(1, 24, 12, 0, PI * 2, 0, PI * .38), M('#dfe5ea', { side: THREE.DoubleSide, metalness: .5, roughness: .3 }), 0, 0, -.8, dish); d.rotation.x = PI / 2;
  tickers.push(t => dish.rotation.y = t * 1.6);
  // layar monitor
  const scr = document.createElement('canvas'); scr.width = 384; scr.height = 256;
  const sc = scr.getContext('2d'), stex = new THREE.CanvasTexture(scr); stex.colorSpace = THREE.SRGBColorSpace;
  box(g, 3.6, 2.5, .3, '#2a2f4a', -3, 2.35, -3.4); cyl(g, .2, .3, 1.2, '#4a5068', -3, .6, -3.4);
  mesh(new THREE.PlaneGeometry(3.3, 2.2), new THREE.MeshBasicMaterial({ map: stex, toneMapped: false }), -3, 2.35, -3.23, g);
  tickers.push(t => {
    sc.fillStyle = '#062a1e'; sc.fillRect(0, 0, 384, 256);
    sc.strokeStyle = 'rgba(125,255,138,.4)'; sc.lineWidth = 2; for (let k = 1; k < 4; k++) { sc.beginPath(); sc.arc(192, 138, k * 36, 0, PI * 2); sc.stroke(); }
    sc.fillStyle = 'rgba(125,255,138,.3)'; sc.beginPath(); sc.moveTo(192, 138); sc.arc(192, 138, 108, t * 1.8 - .7, t * 1.8); sc.fill();
    [[150, 160, '#ff5a5f'], [250, 100, '#7dff8a'], [220, 180, '#ffd23f']].forEach(([x, y, c], i) => { sc.fillStyle = c; sc.beginPath(); sc.arc(x + Math.sin(t * .6 + i) * 10, y, 7, 0, PI * 2); sc.fill(); });
    sc.fillStyle = '#bfffd0'; sc.font = '700 26px Fredoka, sans-serif'; sc.fillText('OCTA VMS', 14, 32);
    stex.needsUpdate = true;
  });
  label(g, 'OCTA VMS', -1, 6.4, -8, { w: 4.4, h: 1, bg: '#46d7ff', fg: '#06263a', size: 100 });
}

/* ================= 2022: bosCOD & tugu Surabaya ================= */
{ const g = zg.boscod, gold = M('#f6c33c', { metalness: .85, roughness: .25 });
  const tg = grp(g, 1.5, 0, -10); tg.scale.setScalar(.72);
  cyl(tg, 3, 3.4, .5, '#d9d2c4', 0, .25, 0, 8); cyl(tg, 2.2, 2.4, 1.1, '#efe8da', 0, 1.05, 0, 8);
  cyl(tg, .9, 1.15, 5, '#f6f1e6', 0, 4.1, 0, 12);
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; box(tg, .18, 4.6, .18, '#8a3d32', Math.cos(a) * 1.02, 4, Math.sin(a) * 1.02); }
  ball(tg, 1.15, '#f6f1e6', 0, 6.9, 0);
  const sb = grp(tg, 0, 7.9, 0);            // patung Suro dan Boyo (disederhanakan)
  const curve = new THREE.CatmullRomCurve3([[-.5, 0, 0], [.55, .6, .3], [-.35, 1.2, .1], [.2, 1.9, -.2], [0, 2.5, 0]].map(p => new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(curve, 48, .3, 12), gold, 0, 0, 0, sb);
  const c2 = new THREE.CatmullRomCurve3([[.6, 0, 0], [-.55, .8, -.3], [.45, 1.5, .1], [-.2, 2.2, .2]].map(p => new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(c2, 40, .22, 10), gold, 0, 0, 0, sb);
  ball(sb, .42, gold, .1, 2.6, 0); const fin = mesh(new THREE.ConeGeometry(.35, .9, 4), gold, -.15, 3.1, 0, sb); fin.rotation.z = .4;
  label(g, 'SURABAYA', 1.5, .95, -6.5, { w: 2.8, h: .6, bg: '#8a3d32' });
  tree(g, -2.5, -9, 1.3); tree(g, 9.5, -9, 1.4); building(g, -8, -11, 3, 6, 2, '#c9a184', .2, 8); building(g, 12, -11, 3, 8, 2, '#a98ab0', .2, 9);
  // kurir motor
  const riders = [0, 1, 2].map(i => {
    const m = grp(g, 0, 0, i === 1 ? -4.6 : -3);
    const wheels = [-.8, .8].map(x => { const w = grp(m, x, .42, 0); mesh(new THREE.TorusGeometry(.32, .13, 10, 24), '#222228', 0, 0, 0, w); box(w, .5, .08, .08, '#9a9aa8', 0, 0, 0); return w; });
    box(m, 1.6, .45, .5, '#ff7a2e', 0, .75, 0); box(m, .22, .9, .4, '#ff7a2e', .72, 1.15, 0);
    box(m, .8, .75, .8, '#ff9a4a', -.75, 1.42, 0); label(m, 'bosCOD', -.75, 1.42, .41, { w: .76, h: .34, bg: '#ffffff', fg: '#e8601c', size: 120 });
    box(m, .42, .8, .45, '#e8601c', .05, 1.45, 0); ball(m, .34, '#ff7a2e', .1, 2.1, 0); box(m, .2, .18, .4, '#1e2a40', .38, 2.12, 0);
    return { m, wheels };
  });
  tickers.push(t => riders.forEach(({ m, wheels }, i) => {
    const dir = i === 1 ? -1 : 1, p = ((t * (4 + i) + i * 11) % 30) - 15;
    m.position.x = p * dir; m.rotation.y = dir > 0 ? 0 : PI; wheels.forEach(w => w.rotation.z = -t * 14);
  }));
  [[7.5, 0], [8.5, 0], [8, .9]].forEach(([x, y]) => { box(g, .9, .8, .8, '#d9a066', x, .4 + y, -2.2); box(g, .2, .82, .82, '#b5804a', x, .4 + y, -2.2); });
}

/* ================= 2023: kubus inovasi ================= */
const studio = {};
{ const g = zg.studio;
  building(g, 6.5, -9, 5, 11, 3, '#3a2d6e', .65, 5); building(g, -7, -10, 4, 7, 3, '#2d2a60', .5, 6);
  studio.cube = hexCube(g, 3, .5, 5, -7);
  studio.parts = Array.from({ length: 14 }, (_, i) => box(g, .35, .35, .35, glowM(['#ff5a5f', '#46d7ff', '#ffd23f'][i % 3], .8), 0, 0, 0));
  tickers.push(t => {
    studio.cube.rotation.set(.55, t * .7, .0); studio.cube.position.y = 5 + Math.sin(t * 1.6) * .25;
    studio.parts.forEach((p, i) => { const a = t * .8 + i / 14 * PI * 2; p.position.set(.5 + Math.cos(a) * 3.8, 5 + Math.sin(a * 2 + i) * 1.1, -7 + Math.sin(a) * 2.2); p.rotation.set(a, a * 2, 0); });
  });
  lamp(g, -4, -3); lamp(g, 9, -3);
}

/* ================= 2024: toko servis AC + monster ================= */
const ac = { fixed: false };
{ const g = zg.grind;
  box(g, 8, 4.2, 2.6, '#efdcb2', -1, 2.1, -7.5);
  for (let i = 0; i < 8; i++) box(g, 1.05, .35, 1.4, i % 2 ? '#e81018' : '#ffffff', -4.68 + i * 1.05, 3.5, -5.8).rotation.x = .35;
  box(g, 2, 2.4, .1, '#3a3a52', -3, 1.2, -6.17); box(g, 2.6, 1.6, .1, M('#bfe6ff', { roughness: .1, metalness: .4 }), .8, 1.9, -6.17);
  label(g, 'HEXA SERVICE', -1, 4.75, -6.1, { w: 4.4, h: .75, bg: '#16121f' });
  const u = grp(g, -3.8, 1.5, -3); ac.unit = u;
  box(u, 2.4, 1.7, 1, '#dfe5ea', 0, 0, 0);
  for (let k = 0; k < 5; k++) box(u, 1.1, .08, .05, '#8a9298', -.5, .45 - k * .22, .52);
  const fan = grp(u, .65, 0, .55); cyl(fan, .48, .48, .05, '#5a6268', 0, 0, 0).rotation.x = PI / 2;
  for (let k = 0; k < 3; k++) { const a = grp(fan, 0, 0, .06); a.rotation.z = k / 3 * PI * 2; box(a, .16, .42, .04, '#c9d0d6', 0, .21, 0); }
  box(g, .2, .8, .2, '#6c7894', -3.8, .35, -3);
  ac.sparks = [0, 1, 2, 3, 4].map(() => ball(u, .08, glowM('#ffd23f', 2), 0, 0, .7));
  ac.breeze = Array.from({ length: 16 }, () => ball(u, .09, glowM('#bff2ff', 1), 0, 0, .6));
  tickers.push(t => {
    fan.rotation.z = ac.fixed ? t * 12 : Math.sin(t * 3) * .1;
    ac.sparks.forEach((s, i) => { s.visible = !ac.fixed && Math.sin(t * 11 + i * 2.4) > .5; s.position.set(Math.sin(t * 23 + i) * 1.4, .6 + Math.cos(t * 17 + i * 3) * .5, .7); });
    ac.breeze.forEach((s, i) => { s.visible = ac.fixed; const p = (t * .7 + i / 16) % 1; s.position.set(-1.1 - p * 3, Math.sin(p * 9 + i) * .4, .6); s.scale.setScalar(1 - p); });
  });
  // monster bermata satu
  const k = grp(g, 3.5, .6, -11), pur = M('#8a62e8', { roughness: .5 });
  const body = ball(k, 2.4, pur, 0, 4, 0); body.scale.set(1, 1.2, .85);
  ball(k, 1.5, '#d7c4ff', 0, 3.4, 1.15).scale.set(1, 1.15, .7);
  ball(k, .85, '#ffffff', 0, 5.4, 1.75); const pupil = ball(k, .4, '#16121f', 0, 5.4, 2.5);
  [-1, 1].forEach(s => { const h = mesh(new THREE.ConeGeometry(.45, 1.7, 12), '#ffe08a', s * 1.2, 7, 0, k); h.rotation.z = -s * .4;
    cyl(k, .6, .75, 2.2, pur, s * 1.1, 1.1, 0); const arm = cyl(k, .4, .5, 2.6, pur, s * 2.7, 3.9, 0); arm.rotation.z = s * .8; });
  tickers.push(t => { k.position.y = .6 + Math.abs(Math.sin(t * 2.2)) * .4; k.rotation.z = Math.sin(t * 2.2) * .05; pupil.position.x = Math.sin(t * .8) * .3; });
  building(g, 13.5, -11, 3, 8, 2.4, '#5a6aa8', .5, 11); building(g, -9, -11, 3.4, 6, 2.4, '#4a5a98', .5, 12);
}

/* ================= 2025: tiga kios produk ================= */
const booths = [];
{ const g = zg.products;
  [['KelolaAC', '#46d7ff', -6.5], ['RT Monitor', '#7dde7a', -2], ['Jam Kerja', '#ffd23f', 2.5]].forEach(([name, col, x], i) => {
    const b = grp(g, x, 0, -6);
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0, roughness: .4 });
    box(b, 3.8, 3.2, 2, '#3a2d6e', 0, 1.6, 0);
    for (let k = 0; k < 5; k++) box(b, .84, .3, 1, k % 2 ? mat : M('#f4f0e8'), -1.68 + k * .84, 3.2, 1.2).rotation.x = .35;
    box(b, 2.6, 1.7, .1, '#10142e', 0, 1.7, 1.02);
    const icon = grp(b, 0, 1.7, 1.2);
    if (i === 0) { box(icon, 1.7, .7, .25, '#dfe5ea', 0, .1, 0); for (let k = 0; k < 3; k++) box(icon, 1.1, .06, .05, '#8a9298', 0, .22 - k * .18, .15); }
    if (i === 1) { box(icon, .8, .6, .25, '#f4f0e8', -.4, -.2, 0); roof(icon, 1.1, .55, .3, '#ff5a5f', -.4, .1, 0); [.3, .6, .9].forEach((h, k) => box(icon, .2, h, .2, mat, .35 + k * .3, -.5 + h / 2, 0)); }
    let hand;
    if (i === 2) { cyl(icon, .65, .65, .15, '#f4f0e8', 0, 0, 0).rotation.x = PI / 2; hand = grp(icon, 0, 0, .12); box(hand, .08, .5, .05, '#e81018', 0, .22, 0); }
    label(b, name + ' v0.1', 0, 4.25, .4, { w: 3.4, h: .75, bg: col, fg: '#16121f' });
    if (hand) tickers.push(t => hand.rotation.z = -t * 2);
    booths.push({ mat, x: zone('products').x0 + zone('products').w / 2 + x, icon });
  });
  lamp(g, -10, -4); lamp(g, 10, -4);
  tickers.push(t => booths.forEach((b, i) => b.icon.position.y = 1.7 + Math.sin(t * 2 + i) * .08));
}

/* ================= jalan layanan ================= */
const shops = [];
{ const g = zg.street, COL = ['#ff4fd8', '#46d7ff', '#ffd23f', '#7dff8a', '#ff7a45', '#b07cff'];
  CFG.services.forEach((name, i) => {
    const x = -24 + i * 4.35, h = 3 + (i % 3) * .8, col = COL[i % 6];
    const s = grp(g, x, 0, -5.5 - (i % 2) * 1.2);
    const win = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0, roughness: .3 });
    box(s, 3.7, h, 2.4, ['#5b3f8f', '#3b5f9a', '#9a5b3b'][i % 3], 0, h / 2, 0);
    box(s, 1, 1.8, .1, '#2a1c14', -.9, .9, 1.22); box(s, 1.6, 1.2, .1, win, .7, 1.4, 1.22);
    box(s, 3.9, .3, 2.6, win, 0, h + .12, 0);
    const sign = label(s, name, 0, h + .85 + (i % 2) * .15, 1.2, { w: 3.9, h: .8, bg: col, fg: '#16121f' });
    sign.material.color.set('#444455');
    shops.push({ win, sign, x: zone('street').x0 + zone('street').w / 2 + x, lit: false });
  });
  for (let i = 0; i < 6; i++) lamp(g, -22 + i * 9, -2.4);
}

/* ================= arsenal: rak teknologi ================= */
{ const g = zg.arsenal;
  const tech = ['React', 'Next.js', 'Vue', 'Tailwind', 'TypeScript', 'Node', 'Laravel', 'Python', 'Go', 'Postgres', 'Redis', 'AWS', 'Docker', 'OpenAI', 'n8n'];
  const COL = ['#46d7ff', '#7dde7a', '#ffd23f', '#ff5a5f', '#b07cff'];
  const tiles = tech.map((n, i) => {
    const t = grp(g, -6.4 + (i % 5) * 2.6, 1.6 + Math.floor(i / 5) * 2, -7);
    box(t, 2.1, 1.4, .6, M(COL[i % 5], { emissive: COL[i % 5], emissiveIntensity: .25, roughness: .25 }), 0, 0, 0);
    label(t, n, 0, 0, .32, { w: 2, h: .7, bg: '#10142e' });
    return t;
  });
  [-8, 5.6].forEach(x => box(g, .3, 7.4, .8, '#4a5878', x, 3.7, -7));
  [.7, 2.6, 4.6, 6.6].forEach(y => box(g, 13.8, .16, 1, '#5a6a8e', -1.2, y, -7));
  tickers.push(t => tiles.forEach((m, i) => { m.position.z = -7 + Math.max(0, Math.sin(t * 2 - i * .45)) * .55; }));
}

/* ================= kontak: stasiun, kereta, workshop ================= */
const train = {};
{ const g = zg.map;
  // rel
  for (let x = -16; x < 16; x += .9) box(g, .3, .1, 2.2, '#6e4a2a', x, .06, -5);
  [-5.6, -4.4].forEach(z => box(g, 32, .14, .14, '#8a8f9a', 0, .17, z));
  box(g, 32, .06, .35, '#ffd23f', 0, .04, -2.9);
  const tr = grp(g, 0, .25, -5); train.g = tr;
  const wheels = [];
  [0, 1, 2].forEach(i => {
    const car = grp(tr, -i * 5.5, 0, 0);
    box(car, 5.1, 2.2, 2, M('#5fae6a', { roughness: .35 }), 0, 1.65, 0);
    box(car, 5, .3, 1.8, '#c9ccd3', 0, 2.9, 0); box(car, 5.12, .18, 2.02, '#ffffff', 0, 1.25, 0);
    box(car, 4.6, .4, 1.7, '#2a2a33', 0, .55, 0);
    for (let k = 0; k < 4; k++) box(car, .75, .8, 2.04, M('#bfe6ff', { roughness: .08, metalness: .5 }), -1.7 + k * 1.1, 2.05, 0);
    [-1.7, -.9, .9, 1.7].forEach(x => { const w = grp(car, x, .3, 1); cyl(w, .3, .3, .2, '#33333c', 0, 0, 0).rotation.x = PI / 2; box(w, .4, .07, .06, '#aaa', 0, 0, .11); wheels.push(w); });
  });
  box(tr, .3, 1.7, 1.9, M('#5fae6a'), 2.68, 1.5, 0); box(tr, .1, .75, 1.5, M('#bfe6ff', { roughness: .08, metalness: .5 }), 2.86, 1.95, 0);
  box(tr, .5, .45, 2.1, '#e81018', 2.75, .55, 0);
  train.wheels = wheels;
  // workshop
  const w = grp(g, .5, 0, -10.5);
  box(w, 7, 4.5, 3, '#f4f0e8', 0, 2.25, 0); roof(w, 8, 2, 3.4, '#d40c14', 0, 4.5, 0);
  [-2.2, 2.2].forEach(x => box(w, 1.7, 1.4, .1, M('#bfe6ff', { roughness: .1, metalness: .4 }), x, 2.4, 1.52));
  box(w, 1.5, 2.4, .1, '#5a3a24', 0, 1.2, 1.52);
  label(w, 'HEXA IT WORKSHOP', 0, 4, 1.6, { w: 5.4, h: .8, bg: '#ffffff', fg: '#d40c14' });
  const pin = grp(g, .5, 8, -10.5);
  ball(pin, .8, M('#e81018', { roughness: .2 }), 0, 0, 0); mesh(new THREE.ConeGeometry(.62, 1.3, 24), '#e81018', 0, -1, 0, pin).rotation.x = PI; ball(pin, .3, '#ffffff', 0, 0, .65);
  tickers.push(t => pin.position.y = 8 + Math.abs(Math.sin(t * 2.6)) * .6);
  // bangku peron
  box(g, 2.2, .18, .7, '#b5804a', -6, .8, -2.2); box(g, 2.2, .8, .14, '#b5804a', -6, 1.35, -2.55); [-6.9, -5.1].forEach(x => box(g, .14, .8, .6, '#55555f', x, .4, -2.2));
  tree(g, -9, -10, 1.4); tree(g, 12, -9, 1.2); lamp(g, 10, -2.5);
}

/* ================= player 2: arcade, roket, bendera ================= */
const rocket = grp(scene);
const smoke = [];
{ const g = zg.p2;
  const a = grp(g, 9, 0, -5);
  box(a, 2.8, 5.4, 2, '#2a2a7a', 0, 2.7, 0); box(a, 3.1, .8, 2.2, '#e81018', 0, 5.6, 0);
  const scr = new THREE.MeshBasicMaterial({ color: '#ff6b6f', toneMapped: false });
  mesh(new THREE.PlaneGeometry(2.2, 1.7), scr, 0, 3.7, 1.02, a);
  label(a, 'PRESS START', 0, 3.7, 1.05, { w: 2, h: .5, bg: '#0a0a1a' });
  box(a, 2.6, .3, .8, '#3a3a9a', 0, 2.3, 1.2); ['#ffd23f', '#e81018', '#46d7ff'].forEach((c, i) => ball(a, .17, c, -.6 + i * .6, 2.55, 1.3));
  tickers.push(t => scr.color.set(Math.floor(t * 1.7) % 2 ? '#ff6b6f' : '#7fe6ff'));
  const COL = ['#ffd23f', '#ff5a5f', '#46d7ff'];
  COL.forEach((c, f) => {
    const parts = Array.from({ length: 26 }, () => ball(g, .13, glowM(c, 2), 0, 0, 0));
    tickers.push(t => { const ph = (t * .6 + f / 3) % 1, e = 1 - (1 - ph) ** 3;
      parts.forEach((p, i) => { const an = i / 26 * PI * 2; p.position.set(-7 + f * 7 + Math.cos(an) * e * 3, 8 + f % 2 * 1.5 + Math.sin(an) * e * 3 - ph * ph, -11); p.scale.setScalar(Math.max(.01, 1 - ph)); }); });
  });
  // roket (menghadap +X)
  const profile = [[0, -2.3], [.8, -2.25], [1.15, -1.6], [1.38, -.5], [1.3, .6], [1.02, 1.45]].map(p => new THREE.Vector2(...p));
  const goldM = M('#e0a23a', { metalness: .75, roughness: .28 }), redM = M('#e01018', { roughness: .2, metalness: .15 });
  const hull = grp(rocket); hull.rotation.z = -PI / 2;
  mesh(new THREE.LatheGeometry(profile, 40), goldM, 0, 0, 0, hull);
  mesh(new THREE.LatheGeometry([[1.02, 1.45], [.62, 2.2], [.22, 2.65], [0, 2.75]].map(p => new THREE.Vector2(...p)), 40), redM, 0, 0, 0, hull);
  mesh(new THREE.TorusGeometry(1.04, .12, 12, 40), '#26262e', 0, 1.45, 0, hull).rotation.x = PI / 2;
  cyl(hull, .5, .65, .45, '#26262e', 0, -2.45, 0);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.quadraticCurveTo(1.5, -.2, 1.5, -2); fs.quadraticCurveTo(.8, -1.1, 0, -1.3); fs.closePath();
  const fg = new THREE.ExtrudeGeometry(fs, { depth: .18, bevelEnabled: true, bevelSize: .08, bevelThickness: .08 }); fg.translate(0, 0, -.09);
  [0, PI / 2, PI, PI * 1.5].forEach(r => { const f = grp(hull); f.rotation.y = r; mesh(fg, redM, 1.05, -.8, 0, f); });
  for (let i = 0; i < 22; i++) smoke.push(ball(rocket, .45, M('#e8e8ee', { roughness: 1 }), 0, 0, 0));
  // tiang & bendera Merah Putih
  const pole = grp(rocket, 1, 1, .75); pole.rotation.z = .28;
  cyl(pole, .05, .05, 5.2, M('#b8bcc8', { metalness: .8, roughness: .3 }), 0, 2.4, 0, 8);
  const flag = flagMesh(pole, 2.5, 1.65, 0, 4.1, 0); flag.rotation.y = PI;
}

/* =========================================================
   ROBOT
   ========================================================= */
const BOT_S = .62, SOLE = .1;
const CHARS = [
  { id: 'chibi', name: 'HEXA Mini', desc: 'Chibi, ramah, kepala besar', data: 'HEXA_CHIBI', eyeDX: .56, seatUp: .12, armDown: .68 },
  { id: 'classic', name: 'HEXA Robo', desc: 'Robot mekanik mengkilap', data: 'HEXA_GLB', eyeDX: .3, seatUp: 0 },
];
const loader = new GLTFLoader();
for (const c of CHARS) {
  try {
    const bytes = Uint8Array.from(atob(window[c.data]), x => x.charCodeAt(0));
    c.gltf = await loader.parseAsync(bytes.buffer, '');
  } catch (e) { $('#lt').textContent = `Model ${c.name} gagal dimuat.`; throw e; }
}

/* tekstur chibi: ganti merah menjadi biru untuk Player 2 */
function blueSkin(map) {
  const img = map.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2];
    if (r > 60 && r > g * 1.5 && r > b * 1.5) { p[i] = g * .6; p[i + 1] = Math.min(255, r * .45 + g * .5); p[i + 2] = r; }
  }
  x.putImageData(d, 0, 0);
  const t = map.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; return t;
}

function makeBot(char, parent, paint) {
  const root = grp(parent), flip = grp(root), inner = grp(flip);
  const model = SkeletonUtils.clone(char.gltf.scene);
  inner.add(model);
  model.scale.setScalar(BOT_S); model.position.y = SOLE * BOT_S;
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    if (!paint) return;
    if (o.material.name === 'HexaRed') { o.material = o.material.clone(); o.material.color.set(paint); }
    if (o.material.name === 'ChibiSkin') { o.material = o.material.clone(); o.material.map = blueSkin(o.material.map); }
  });
  const j = {};
  ['hips', 'torso', 'head', 'eyes', 'armL', 'armR', 'forearmL', 'forearmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR']
    .forEach(n => j[n] = model.getObjectByName(n));
  const hipY = j.hips.position.y;
  return { char, root, flip, inner, j, hipY, pose: {} };
}
const squads = {};
CHARS.forEach(c => {
  const p1 = makeBot(c, scene), p2 = makeBot(c, scene, '#1463ff');
  p1.root.visible = p2.root.visible = false;
  squads[c.id] = [p1, p2];
});
const params = new URLSearchParams(location.search);
let saved = null; try { saved = localStorage.getItem('hexaChar'); } catch (e) {}
let charId = squads[params.get('char')] ? params.get('char') : squads[saved] ? saved : CHARS[0].id;
let [bot, bot2] = squads[charId];
bot.root.visible = true;
function useChar(id) {
  const old = squads[charId], next = squads[id];
  old.forEach(b => b.root.visible = false);
  next[0].root.position.copy(old[0].root.position);
  charId = id; [bot, bot2] = next; bot.root.visible = true;
  try { localStorage.setItem('hexaChar', id); } catch (e) {}
}

/* ---------- pose: setiap sendi [rx, ry, rz]; dicampur halus antar pose ---------- */
const JOINTS = ['hips', 'torso', 'head', 'armL', 'armR', 'forearmL', 'forearmR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'handL', 'handR'];
function rest(t) {
  const b = Math.sin(t * 2.2) * .025;
  return {
    hips: [0, 0, 0], torso: [b * .6, 0, 0], head: [-b, Math.sin(t * .7) * .12, 0],
    armL: [0, 0, -1.18 + b], armR: [0, 0, 1.18 - b], forearmL: [0, -.28, 0], forearmR: [0, .28, 0],
    thighL: [0, 0, .03], thighR: [0, 0, -.03], shinL: [0, 0, 0], shinR: [0, 0, 0], footL: [0, 0, 0], footR: [0, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0], lift: 0,
  };
}
const GESTURE = {
  wave: (p, t) => { p.armR = [0, 0, -.5]; p.forearmR = [0, .2, -.9 + Math.sin(t * 9) * .45]; p.head = [0, .1, .1]; },
  point: p => { p.armL = [0, -.5, .35]; p.forearmL = [0, -.15, .1]; p.head = [-.2, .35, 0]; },
  think: (p, t) => { p.armR = [-.7, 0, 1.0]; p.forearmR = [0, 2.0, -.4]; p.head = [.12, -.2, -.12 + Math.sin(t) * .04]; },
  sad: p => { p.head = [.5, 0, 0]; p.torso = [.18, 0, 0]; p.armL = [.15, 0, -1.4]; p.armR = [.15, 0, 1.4]; p.forearmL = [0, 0, 0]; p.forearmR = [0, 0, 0]; },
  cheer: (p, t) => { const j = Math.abs(Math.sin(t * 4.4)); p.armL = [0, 0, .85]; p.armR = [0, 0, -.85]; p.forearmL = [0, 0, .5]; p.forearmR = [0, 0, -.5];
    p.lift = j * .55; p.thighL = [-j * .5, 0, .08]; p.thighR = [-j * .2, 0, -.08]; p.shinL = [j * 1.1, 0, 0]; p.shinR = [j * .5, 0, 0]; },
  present: (p, t) => { p.armL = [0, -.6, -.35]; p.forearmL = [0, -.7, .3]; p.armR = [0, .6, .35]; p.forearmR = [0, .7, -.3]; p.head = [0, Math.sin(t) * .3, 0]; },
};
/* lengan chibi pendek: diayun agak ke depan agar tidak tertutup kepala */
const CHAR_GESTURE = {
  chibi: {
    wave: (p, t) => { p.armR = [0, .65, -.3]; p.forearmR = [0, .2, -.9 + Math.sin(t * 9) * .45]; p.head = [0, .1, .1]; },
    cheer: (p, t) => { GESTURE.cheer(p, t); p.armL = [0, -.75, .55]; p.armR = [0, .75, -.55]; p.forearmL = [0, -.2, .5]; p.forearmR = [0, .2, -.5]; },
    think: (p, t) => { p.armR = [0, 1.15, .1]; p.forearmR = [0, .5, -.8]; p.head = [.05, -.2, -.12 + Math.sin(t) * .04]; },
  },
};
const gesture = (b, name, p, t) => ((CHAR_GESTURE[b.char.id] || {})[name] || GESTURE[name])(p, t);
const ZONE_GESTURE = { intro: 'wave', boot: 'think', school: 'cheer', gameover: 'sad', octa: 'point', boscod: 'wave', studio: 'present', grind: 'think', products: 'cheer', street: 'present', arsenal: 'point', map: 'wave', p2: 'cheer' };

function walkPose(p, ph, run) {
  const s = Math.sin(ph), c = Math.cos(ph), A = .6 + run * .3;
  p.thighL = [-s * A, 0, .03]; p.thighR = [s * A, 0, -.03];
  p.shinL = [Math.max(0, c) * (1 + run * .6) + .08, 0, 0]; p.shinR = [Math.max(0, -c) * (1 + run * .6) + .08, 0, 0];
  p.footL = [-Math.max(0, c) * .3, 0, 0]; p.footR = [-Math.max(0, -c) * .3, 0, 0];
  p.armL = [s * (.55 + run * .35), 0, -1.22]; p.armR = [-s * (.55 + run * .35), 0, 1.22];
  p.forearmL = [0, -.5 - run * .8 + s * .2, 0]; p.forearmR = [0, .5 + run * .8 + s * .2, 0];
  p.torso = [.06 + run * .22, s * .1, 0]; p.hips = [0, -s * .07, 0]; p.head = [-run * .15, 0, c * .03];
  p.lift = Math.abs(c) * (.09 + run * .16);
}
function applyPose(b, target, k) {
  for (const n of JOINTS) {
    const cur = b.pose[n] || (b.pose[n] = [...target[n]]);
    for (let i = 0; i < 3; i++) cur[i] += (target[n][i] - cur[i]) * k;
    let z = cur[2];               // armDown: batas turun lengan agar tidak menempel ke badan
    const down = b.char.armDown;
    if (down && n === 'armL') z = Math.max(z, -down); else if (down && n === 'armR') z = Math.min(z, down);
    b.j[n].rotation.set(cur[0], cur[1], z);
  }
  b.pose.lift = lerp(b.pose.lift || 0, target.lift, k);
  b.inner.position.y = b.pose.lift;
}

/* =========================================================
   UI: panel, garis waktu, HUD
   ========================================================= */
const panels = Z.map(z => {
  const s = document.createElement('section'); s.className = 'panel';
  s.innerHTML = `<div class="tab"><i></i><i></i><i></i><span>${z.file}</span></div><span class="lv">${z.lv}</span><h2>${z.title}</h2>${z.body}`;
  $('#panels').appendChild(s); return s;
});
const q = subj => `mailto:${CFG.email}?subject=${encodeURIComponent('Quest: ' + subj)}`;
document.querySelectorAll('[data-q]').forEach(a => a.href = q(a.dataset.q));
$('#book').href = CFG.bookUrl; $('#mail').href = 'mailto:' + CFG.email; $('#li').href = CFG.linkedin; $('#mailtxt').textContent = CFG.email;

const dots = Z.map((z, i) => {
  const b = document.createElement('button'); b.textContent = z.tag;
  b.onclick = () => { stopAuto(); if (z.cx > GO_X) continued = true; hideGameOver(); target = z.cx; if (Math.abs(target - cur) > 70) { cur = target - Math.sign(target - cur) * 40; } startInput(); };
  $('#timeline').appendChild(b); return b;
});

let toastTimer;
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 1700); }

/* =========================================================
   PILIH KARAKTER
   ========================================================= */
let selecting = false, pick = charId;
const PW = 340, PH = 420;
const pr = new THREE.WebGLRenderer({ antialias: true, alpha: true });
pr.setSize(PW, PH, false); pr.toneMapping = THREE.NeutralToneMapping;
const previews = CHARS.map(c => {
  const sc = new THREE.Scene();
  sc.environment = new THREE.PMREMGenerator(pr).fromScene(new RoomEnvironment(), .04).texture; sc.environmentIntensity = .6;
  const key = new THREE.DirectionalLight('#fff3df', 2); key.position.set(3, 6, 6);
  sc.add(new THREE.HemisphereLight('#ffffff', '#5a5070', 1.1), key);
  const cam = new THREE.PerspectiveCamera(30, PW / PH, .1, 50); cam.position.set(0, 2.1, 8.6); cam.lookAt(0, 1.85, 0);
  const b = makeBot(c, sc);
  const el = document.createElement('button'); el.type = 'button'; el.className = 'card';
  el.innerHTML = `<canvas width="${PW}" height="${PH}"></canvas><b>${c.name}</b><span>${c.desc}</span>`;
  el.onclick = () => { setPick(c.id); sfx('coin'); };
  el.ondblclick = () => closeSelect();
  $('#cards').appendChild(el);
  return { c, sc, cam, b, el, ctx: el.querySelector('canvas').getContext('2d') };
});
function setPick(id) { pick = id; previews.forEach(p => p.el.setAttribute('aria-pressed', p.c.id === id)); }
function openSelect() {
  stopAuto(); drag = null; vel = 0; selecting = true; setPick(charId); $('#select').classList.add('on');
  setTimeout(() => previews.find(p => p.c.id === pick).el.focus(), 60);
}
function closeSelect() {
  if (!selecting) return;
  selecting = false; useChar(pick); $('#select').classList.remove('on'); document.activeElement.blur(); sfx('start');
}
$('#play').onclick = closeSelect;
$('#char').onclick = openSelect;
function drawPreviews(t, dt) {
  for (const p of previews) {
    const on = p.c.id === pick, pose = rest(t);
    gesture(p.b, on ? 'wave' : 'present', pose, t);
    applyPose(p.b, pose, damp(10, dt));
    p.b.flip.rotation.y = on ? Math.sin(t * .8) * .45 : .25;
    p.b.j.eyes.scale.y = (t % 3.7) < .14 ? .12 : 1;
    pr.render(p.sc, p.cam);
    p.ctx.clearRect(0, 0, PW, PH); p.ctx.drawImage(pr.domElement, 0, 0, PW, PH);
  }
}

/* =========================================================
   SUARA (chiptune sintetis, tanpa file)
   ========================================================= */
let AC = null, soundOn = false, musicTimer = null, step = 0, nextT = 0, zi = 0;
const N = n => 440 * Math.pow(2, (n - 69) / 12);
function tone(f, t, d, type = 'square', v = .05) {
  const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .02); return o;
}
const LEAD = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 76, 74];
const BASS = [48, 48, 55, 55, 50, 50, 57, 57, 48, 48, 55, 55, 43, 43, 50, 50];
function sched() {
  while (nextT < AC.currentTime + .2) {
    const s = step % 16, dark = Z[zi].id === 'gameover';
    if (s % 2 === 0 || !dark) tone(N(LEAD[s] - (dark ? 5 : 0)), nextT, .11, 'square', .025);
    tone(N(BASS[s] - (dark ? 1 : 0)), nextT, .18, 'triangle', .06);
    nextT += .15; step++;
  }
}
function toggleSound() {
  AC = AC || new (window.AudioContext || window.webkitAudioContext)();
  soundOn = !soundOn; $('#snd').textContent = soundOn ? '♪ ON' : '♪ OFF';
  clearInterval(musicTimer);
  if (soundOn) { AC.resume(); nextT = AC.currentTime + .05; musicTimer = setInterval(sched, 60); }
}
function sfx(kind) {
  if (!soundOn) return; const t = AC.currentTime;
  const notes = { level: [72, 76, 79, 84], start: [60, 64, 67, 72, 76, 79], coin: [83, 88], over: [67, 63, 60, 55] }[kind];
  if (notes) notes.forEach((n, i) => tone(N(n), t + i * (kind === 'over' ? .18 : .06), kind === 'over' ? .25 : .12, 'square', .04));
  if (kind === 'zap') tone(1400, t, .25, 'sawtooth', .03).frequency.exponentialRampToValueAtTime(300, t + .25);
}
$('#snd').onclick = toggleSound;

/* =========================================================
   INPUT
   ========================================================= */
let target = 0, cur = 0, camX = 0, started = false, continued = false, goOn = false, goT = 0, autoOn = false, autoWait = 0;
function startInput() { if (!started) { started = true; $('#hint').style.opacity = 0; } }
function push(d) { if (goOn || selecting) return; target = clamp(target + d, 0, END); startInput(); }
function setAuto(on) {
  autoOn = on; const b = $('#auto'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.textContent = on ? '❚❚ AUTO' : '▶ AUTO';
  if (on) { if (target >= END - 1) { target = cur = 0; } Z.forEach(z => z.seen = target > z.cx + .5); autoWait = 0; startInput(); }
}
function stopAuto() { if (autoOn) setAuto(false); }
$('#auto').onclick = () => setAuto(!autoOn);

addEventListener('wheel', e => {
  if (e.ctrlKey || selecting) return;
  const p = e.target.closest?.('.panel');            // panel yang panjang tetap bisa digulir
  if (p && p.scrollHeight > p.clientHeight + 2) return;
  e.preventDefault(); stopAuto();
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  push(clamp(e.deltaMode ? d * 30 : d, -240, 240) * .025);
}, { passive: false });

let drag = null, vel = 0;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }; vel = 0; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, d = -(Math.abs(dx) > Math.abs(dy) ? dx : dy) * .045;
  const now = performance.now(); vel = d / Math.max(16, now - drag.t) * 16;
  drag.x = e.clientX; drag.y = e.clientY; drag.t = now; drag.moved += Math.abs(d); stopAuto(); push(d);
});
canvas.addEventListener('pointerup', e => { if (drag && drag.moved < .3) clickWorld(e); drag = null; });
canvas.addEventListener('pointercancel', () => drag = null);

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
function clickWorld(e) {
  ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ptr, camera);
  if (ray.intersectObject(ac.unit, true).length) fixAC();
  else if (ray.intersectObject(bot.root, true).length) { cheerUntil = clock + 1.6; sfx('coin'); }
}
function fixAC() {
  if (ac.fixed) return; ac.fixed = true; const b = $('#acfix'); b.textContent = 'DINGIN ✓'; b.disabled = true;
  bonus += 500; toast('AC DINGIN LAGI! +500'); sfx('coin');
}
$('#acfix').onclick = fixAC;

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (k === 'm' || k === 'M') return toggleSound();
  if (selecting) {
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault();
      const n = (CHARS.findIndex(c => c.id === pick) + (k === 'ArrowRight' ? 1 : CHARS.length - 1)) % CHARS.length;
      setPick(CHARS[n].id); previews[n].el.focus();
    }
    return;                                   // Enter/Spasi ditangani tombol yang sedang fokus
  }
  if (k === 'a' || k === 'A') return setAuto(!autoOn);
  if (goOn && k === 'Enter') return doContinue();
  if (e.target.closest?.('a,button') && (k === ' ' || k === 'Enter')) return;
  const d = { ArrowRight: 3, ArrowDown: 3, ArrowLeft: -3, ArrowUp: -3, PageDown: 14, ' ': 14, PageUp: -14 }[k];
  if (d) { e.preventDefault(); stopAuto(); push(d); }
  if (k === 'Home') { stopAuto(); push(-1e4); }
  if (k === 'End') { stopAuto(); continued = true; push(1e4); }
});

/* ---------- game over 2020 ---------- */
function gameOver() { goOn = true; goT = performance.now(); $('#go').classList.add('on'); sfx('over'); }
function hideGameOver() { goOn = false; $('#go').classList.remove('on'); }
function doContinue() { if (!goOn) return; continued = true; hideGameOver(); target = GO_X + 5; toast('CONTINUE! HEXA terus berkarya'); sfx('start'); }
$('#cont').onclick = doContinue;

/* ---------- laser mata ke bug ---------- */
let bonus = 0, zapUntil = 0, cheerUntil = 0;
const lasers = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1, 8), new THREE.MeshBasicMaterial({ color: '#ff2a4a', toneMapped: false })); m.visible = false; scene.add(m); return m; });
const Y = new THREE.Vector3(0, 1, 0), va = new THREE.Vector3(), vb = new THREE.Vector3(), vd = new THREE.Vector3();
function updateBug(t) {
  const d = bug.x - cur;
  if (bug.alive && !zapUntil && d < 6 && d > -3 && started) { zapUntil = t + .9; sfx('zap'); }
  const firing = bug.alive && zapUntil > t;
  lasers.forEach((l, i) => {
    l.visible = firing; if (!firing) return;
    bot.j.eyes.localToWorld(va.set(bot.char.eyeDX * (i ? 1 : -1), 0, .05));
    bug.g.getWorldPosition(vb); vb.y += .7; vb.x -= .6;
    vd.subVectors(vb, va); const len = vd.length();
    l.position.copy(va).addScaledVector(vd, .5); l.quaternion.setFromUnitVectors(Y, vd.normalize()); l.scale.set(1 + Math.random(), len, 1 + Math.random());
  });
  if (bug.alive && zapUntil && t >= zapUntil) { bug.alive = false; bug.g.visible = false; bonus += 500; toast('BUG FIXED! +500'); sfx('coin'); }
}

/* =========================================================
   LANGIT, CUACA, BINTANG
   ========================================================= */
const skyTop = new THREE.Color(), skyBot = new THREE.Color(), tmpC = new THREE.Color();
const skyTex = document.createElement('canvas'); skyTex.width = 2; skyTex.height = 256;
const skyCtx = skyTex.getContext('2d'), sky = new THREE.CanvasTexture(skyTex);
sky.colorSpace = THREE.SRGBColorSpace; scene.background = sky;
const starGeo = new THREE.BufferGeometry();
{ const p = []; for (let i = 0; i < 400; i++) p.push((hash(i) - .5) * 150, 4 + hash(i + 7) * 40, -45 - hash(i + 13) * 10); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: .22, transparent: true, fog: false }));
scene.add(stars);
let skyKey = '';
function updateSky() {
  let i = 0; while (i < Z.length - 1 && cur >= Z[i + 1].x0) i++;
  const a = Z[i], edge = a.x0 + a.w, b = Z[Math.min(i + 1, Z.length - 1)], prev = Z[Math.max(i - 1, 0)];
  // campur di sekitar batas zona (±5 unit)
  let from = a, to = a, k = 0;
  if (cur > edge - 5) { to = b; k = smooth((cur - (edge - 5)) / 10); }
  else if (cur < a.x0 + 5) { from = prev; k = smooth((cur - (a.x0 - 5)) / 10); }
  skyTop.set(from.sky[0]).lerp(tmpC.set(to.sky[0]), k); skyBot.set(from.sky[1]).lerp(tmpC.set(to.sky[1]), k);
  const night = lerp(from.night, to.night, k);
  const key = skyTop.getHexString() + skyBot.getHexString();
  if (key !== skyKey) {
    skyKey = key;
    const g = skyCtx.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#' + skyTop.getHexString()); g.addColorStop(.75, '#' + skyBot.getHexString());
    skyCtx.fillStyle = g; skyCtx.fillRect(0, 0, 2, 256); sky.needsUpdate = true;
  }
  scene.fog.color.copy(skyBot);
  hemi.intensity = lerp(1.15, .7, night); sun.intensity = lerp(2.3, 1.2, night);
  stars.material.opacity = night; stars.position.x = camX * .96;
}

/* =========================================================
   LOOP
   ========================================================= */
let clock = 0, last = performance.now(), dir = 1, phase = 0, yaw = 0, lastZi = -1, gait = 0, speed = 0, ride = 0, finOn = false;
const mouse = { x: 0, y: 0 };
addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });
const damp = (r, dt) => 1 - Math.exp(-r * dt);
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function frame(now) {
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now; clock += dt; const t = clock;

  if (!drag && Math.abs(vel) > .02) { push(vel); vel *= Math.pow(.92, dt * 60); }
  if (autoOn) {
    if (goOn) { if (now - goT > 1800) doContinue(); }
    else if (now >= autoWait) {
      const z = Z.find(z => !z.seen);
      if (!z) setAuto(false);
      else { target = Math.min(z.cx, target + dt * 8); if (target >= z.cx - .01 && Math.abs(cur - z.cx) < .6) { z.seen = true; autoWait = now + 2600; } }
    }
  }
  if (!continued) { target = Math.min(target, GO_X); if (cur > GO_X - .6 && !goOn) gameOver(); }
  if (goOn) $('#gocnt').textContent = 9 - Math.floor((now - goT) / 1000) % 10;

  const prev = cur;
  cur += (target - cur) * damp(RM ? 12 : 3.2, dt);
  const moved = cur - prev; speed = lerp(speed, dt ? Math.abs(moved) / dt : 0, damp(10, dt));
  if (Math.abs(target - cur) > .25) dir = Math.sign(target - cur);
  const moving = speed > .5;

  // zona aktif = titik henti terdekat (jalan layanan aktif sepanjang jalannya)
  let best = 0, bd = 1e9;
  Z.forEach((z, i) => { const d = z.id === 'street' ? (cur >= z.x0 + 3 && cur <= z.x0 + z.w - 3 ? 0 : Math.abs(cur - z.cx)) : Math.abs(cur - z.cx); if (d < bd) { bd = d; best = i; } });
  zi = best;
  if (zi !== lastZi) {
    if (lastZi >= 0) sfx('level');
    lastZi = zi; $('#lvname').textContent = Z[zi].name;
    panels.forEach((p, i) => p.classList.toggle('act', i === zi));
    dots.forEach((d, i) => d.classList.toggle('act', i === zi));
    dots[zi].parentNode.scrollTo({ left: dots[zi].offsetLeft - dots[zi].parentNode.clientWidth / 2, behavior: 'smooth' });
  }

  /* robot */
  gait = lerp(gait, moving ? 1 : 0, damp(9, dt));
  const run = smooth((speed - 7) / 8);
  phase += Math.min(Math.abs(moved), dt * 16) * (2.2 - run * .7);
  ride = lerp(ride, cur > END - 4 ? 1 : 0, damp(2.6, dt));
  const pose = rest(t);
  if (moving) walkPose(pose, phase, run);
  else {
    const g = t < cheerUntil ? 'cheer' : ZONE_GESTURE[Z[zi].id];
    gesture(bot, g, pose, t);
  }
  if (ride > .35) {                 // duduk di roket sambil memegang tiang bendera
    Object.assign(pose, { thighL: [-1.45, 0, .5], thighR: [-1.45, 0, -.5], shinL: [1.3, 0, 0], shinR: [1.3, 0, 0], footL: [.1, 0, 0], footR: [.1, 0, 0],
      armR: [0, 1.25, .25], forearmR: [0, .35, 0], armL: [0, 0, .5], forearmL: [0, -.4, .6 + Math.sin(t * 7) * .35], torso: [.08, 0, 0], hips: [0, 0, 0], head: [0, -.5, 0], lift: 0 });
  }
  applyPose(bot, pose, damp(14, dt));
  yaw = turn(yaw, ride > .35 ? PI / 2 - .35 : moving ? dir * 1.2 : (Z[zi].id === 'octa' ? .35 : .12), damp(9, dt));
  bot.flip.rotation.y = yaw;
  const blink = (t % 3.7) < .14 ? .12 : 1;
  bot.j.eyes.scale.y = bot2.j.eyes.scale.y = blink;

  /* roket */
  const near = smooth((cur - (END - 22)) / 14);
  rocket.visible = near > 0;
  const rx = lerp(END + 22, END, near), ry = lerp(1.9, 3, ride) + Math.sin(t * 2) * .14;
  rocket.position.set(lerp(rx, cur, ride), ry, lerp(-3, 0, ride));
  rocket.rotation.z = lerp(0, .12, ride);
  smoke.forEach((s, i) => { const p = (t * 1.1 + i / smoke.length) % 1; s.position.set(-2.8 - p * 3.6, Math.sin(i * 7.3) * p * .9 - p * .7 * ride, Math.cos(i * 4.1) * p * .8); s.scale.setScalar((.35 + p) * (1 - p * p) * (.4 + ride)); });
  const seat = BOT_S * (bot.hipY) - .35;
  bot.root.position.set(cur, lerp(0, ry + 1.15 + bot.char.seatUp - seat, ride), 0);

  /* player 2 */
  bot2.root.visible = near > .05;
  bot2.root.position.set(END + 5 + (1 - near) * 8, 0, -1.2);
  const p2 = rest(t + 1.3); if (near < .98) walkPose(p2, near * 40, 0); else gesture(bot2, 'wave', p2, t + .6);
  applyPose(bot2, p2, damp(12, dt)); bot2.flip.rotation.y = near < .98 ? -1.2 : -.35;

  /* interaksi dunia */
  const k18 = clamp((cur - (zone('boot').cx - 17)) / 14) * bricks.length;
  bricks.forEach((m, i) => { const f = clamp(k18 - i); m.visible = f > 0; m.position.y = m.userData.y + (1 - smooth(f)) * 3; });
  shops.forEach(s => { const lit = cur > s.x - 6; if (lit !== s.lit) { s.lit = lit; s.win.emissiveIntensity = lit ? 1 : 0; s.sign.material.color.set(lit ? '#ffffff' : '#444455'); if (lit && moving) sfx('coin'); } });
  booths.forEach(b => b.mat.emissiveIntensity = lerp(b.mat.emissiveIntensity, cur > b.x - 8 ? .85 : 0, damp(5, dt)));
  const mz = zone('map'), arrive = smooth((cur - (mz.cx - 24)) / 24);
  const tx = lerp(-30, 1.5, arrive), dx = tx - train.g.position.x; train.g.position.x = tx; train.wheels.forEach(w => w.rotation.z -= dx / .3);

  for (const z of Z) zg[z.id].visible = Math.abs(z.x0 + z.w / 2 - cur) < z.w / 2 + 48;
  for (const f of tickers) f(t, dt);
  updateBug(t);
  const strike = Math.abs(cur - GO_X) < 20 && !RM && (t % 3.4 < .08 || (t % 3.4 > .16 && t % 3.4 < .22));
  bolt.intensity = strike ? 120 : 0;

  /* kamera */
  camX = lerp(camX, cur, damp(6, dt));
  const mx = RM ? 0 : mouse.x, my = RM ? 0 : mouse.y;
  const dist = mobile ? 19 : 15.5;
  camera.position.set(camX + mx * 2.4 + (mobile ? 0 : 1.2), 5 - my * 1.4 + ride * 1.4, dist + ride * 2.5);
  camera.lookAt(camX + (mobile ? 0 : .2), 2.4 + ride * 1.8, -1.2);
  sun.position.set(camX + 6, 16, 11); sun.target.position.set(camX, 0, -3);
  updateSky();

  /* HUD */
  document.querySelector('#bar i').style.transform = `scaleX(${(cur / END).toFixed(4)})`;
  $('#score').textContent = 'SKOR ' + String(Math.round(Math.max(0, cur) * 40 + bonus)).padStart(6, '0');
  const fin = cur > END - 1.5; if (fin !== finOn) { finOn = fin; $('#fin').classList.toggle('on', fin); if (fin) sfx('start'); }

  renderer.render(scene, camera);
  if (selecting) drawPreviews(t, dt);
}
renderer.setAnimationLoop(frame);
$('#loader').classList.add('done');

// untuk pengujian: ?at=<idZona> langsung lompat ke zona itu
const at = zone(params.get('at'));
if (at) { continued = true; started = true; $('#hint').style.opacity = 0; target = cur = camX = at.cx; if (at.id === 'p2') ride = 1; }
else openSelect();
})();
