// Zombi Yugur! — a three-lane endless runner drawn on one canvas with a simple perspective camera.
// World units: x across the path, y up, z ahead of the runner (the runner stays at z = 0).

const cv = document.getElementById('game');
const g = cv.getContext('2d');
const $ = (id) => document.getElementById(id);
const DEBUG = new URLSearchParams(location.search).has('debug');

const LANE = 3;            // distance between lane centres
const CAM_D = 9;           // camera distance behind the runner
const FAR = 230;           // where things appear
const NEAR = -CAM_D + 1.3; // where things leave the picture
const GRAV = 70, JUMP_V = 22, SLIDE_T = 0.62;
const KEY = DEBUG ? 'zombiyugur.debug' : 'zombiyugur.v1';

const NAMES = { thorn: 'Tikanbuta', arch: 'Chirmovuq', cactus: 'Kaktus', pumpkin: 'Qovoq', anor: 'Anor', tarvuz: 'Tarvuz' };
const CAUSE = {
  thorn: 'Tikanbuta ilib oldi',
  arch: 'Chirmovuqqa o‘ralib qolding',
  cactus: 'Kaktusga urilding',
  pumpkin: 'Qovoq bosib ketdi',
  anor: 'Anor seni nishonga oldi',
  tarvuz: 'Tarvuz yo‘lingni kesib o‘tdi',
};
const TIPS = {
  thorn: 'Tikanbuta pastda turadi — unga yetmasdan sakra (↑).',
  arch: 'Chirmovuq tepadan osilib turadi — tagidan sirpanib o‘t (↓).',
  cactus: 'Kaktusdan sakrab ham, sirpanib ham o‘tib bo‘lmaydi — yo‘lakni ertaroq almashtir (← →).',
  pumpkin: 'Qovoq senga qarab dumalaydi — ustidan sakra yoki yo‘lakni almashtir.',
  anor: 'Anor o‘z yo‘lagiga dona otadi — u yo‘lakdan ertaroq chiq yoki donalar ustidan sakra (↑).',
  tarvuz: 'Tarvuz yo‘lakdan yo‘lakka dumalaydi — qayoqqa ketayotganini kuzat yoki ustidan sakra (↑).',
};
const HINTS = { thorn: '↑  Sakra!', arch: '↓  Sirpan!', cactus: '← →  Yo‘lak almashtir!' };
const READY = { thorn: 'Tikanbuta oldinda…', arch: 'Chirmovuq oldinda…' };
// Zombies to choose from; each opens at a distance record.
const CHARS = [
  { id: 'bek', name: 'Bek', need: 0, about: 'oddiy zombi' },
  { id: 'bobo', name: 'Bobo', need: 300, about: 'har yugurishni qalqon bilan boshlaydi' },
  { id: 'lola', name: 'Lola', need: 700, about: 'havoda yana bir marta sakray oladi' },
];
const charsOpen = () => CHARS.filter((c) => store.best >= c.need).length;
const CH = () => CHARS[Math.min(store.char || 0, charsOpen() - 1)];
// Brains collected over all runs unlock new shirts.
const SKINS = [
  { name: 'Qizil', need: 0, a: '#e2573f', b: '#b53f2f' },
  { name: 'Moviy', need: 150, a: '#3d8bd9', b: '#2c68a8' },
  { name: 'Binafsha', need: 400, a: '#9b5de5', b: '#7440b8' },
  { name: 'Oltin', need: 900, a: '#f2b632', b: '#c48a17' },
];

// ---------- saved progress and the "coach" (adapts the game to the player) ----------
const store = Object.assign({ best: 0, brains: 0, runs: [], deaths: {}, sound: true, skin: 0, char: 0 }, readStore());
function readStore() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function writeStore() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* storage may be unavailable */ } }

// Pace follows the average of the last runs: slower for a beginner, faster for a strong player.
function paceFor() {
  const r = store.runs.slice(-5);
  if (r.length < 2) return 0.92;
  const avg = r.reduce((a, b) => a + b, 0) / r.length;
  return avg < 120 ? 0.86 : avg < 350 ? 1 : avg < 700 ? 1.08 : 1.15;
}
// The plant that catches the player most often shows up a little more, so there is practice with it.
function weakKind() {
  let best = null, n = 1;
  for (const k of Object.keys(NAMES)) if ((store.deaths[k] || 0) > n) { best = k; n = store.deaths[k]; }
  return best;
}

// ---------- state ----------
const S = { mode: 'menu', t: 0, x: 0, lane: 0, y: 0, vy: 0, slide: 0, run: 0, dist: 0, speed: 16, shake: 0 };
let objs = [];
let parts = [];
const shots = [];
const OBST = new Set(['thorn', 'arch', 'cactus', 'pumpkin', 'anor', 'tarvuz']);

function reset() {
  Object.assign(S, {
    t: S.t, x: 0, lane: 0, y: 0, vy: 0, slide: 0, fast: false, wantSlide: false, jumpBuf: 0, dbl: false, run: 0, final: 0,
    dist: 0, speed: 24, brains: 0, shield: CH().id === 'bobo', magnet: 0, inv: 0, shake: 0, deadT: 0, cause: null,
    rows: 0, rowZ: 75, lastPumpkin: true, decoZ: NEAR, decoN: 0, combo: 0, comboT: 0,
    pace: paceFor(), weak: weakKind(), tutorial: store.runs.length < 2, nextPower: 160 + Math.random() * 120,
  });
  objs = []; parts = [];
  while (S.decoZ < FAR) spawnDeco();
}

// ---------- view ----------
let W = 0, H = 0, F = 0, camH = 5.5, horizon = 0, camX = 0, dpr = 1, fade = 1;
const stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 1.6, tw: 0.6 + Math.random() * 2, ph: Math.random() * 6 }));

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = cv.clientWidth; H = cv.clientHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  F = Math.min(0.74 * H, 0.98 * W);
  camH = Math.max(5, Math.min(9, 0.42 * H * CAM_D / F));
  horizon = 0.8 * H - camH * F / CAM_D;
}

const sc = (z) => F / (z + CAM_D);
const px = (x, z) => W / 2 + (x - camX) * sc(z);
const py = (y, z) => horizon + (camH - y) * sc(z);

function flat(x0, x1, y, z0, z1, fill) {
  g.fillStyle = fill; g.beginPath();
  g.moveTo(px(x0, z0), py(y, z0)); g.lineTo(px(x1, z0), py(y, z0));
  g.lineTo(px(x1, z1), py(y, z1)); g.lineTo(px(x0, z1), py(y, z1)); g.fill();
}
function wall(x, y0, y1, z0, z1, fill) {
  g.fillStyle = fill; g.beginPath();
  g.moveTo(px(x, z0), py(y0, z0)); g.lineTo(px(x, z0), py(y1, z0));
  g.lineTo(px(x, z1), py(y1, z1)); g.lineTo(px(x, z1), py(y0, z1)); g.fill();
}
// Draw something at a world position; inside fn one unit is one world unit and up is negative y.
function sprite(x, y, z, fn) {
  if (z < NEAR) return;
  const s = sc(z);
  fade = Math.max(0, Math.min(1, (FAR + 10 - z) / 50));
  g.save(); g.translate(px(x, z), py(y, z)); g.scale(s, s); g.globalAlpha = fade;
  fn(); g.restore(); fade = 1;
}
const alpha = (a) => { g.globalAlpha = fade * a; };
function circ(x, y, r, f) { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function ell(x, y, rx, ry, f) { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); }
function rr(x, y, w, h, r, f) { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
function poly(pts, f) { g.fillStyle = f; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }
function line(pts, color, w) {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
}
function eyes(y, gap, r, col = '#ffe75e') {
  for (const d of [-1, 1]) {
    ell(d * gap, y, r, r * 0.82, col);
    circ(d * gap * 0.88, y + r * 0.12, r * 0.42, '#1a1230');
    line([[d * (gap + r * 1.1), y - r * 1.3], [d * (gap - r * 0.9), y - r * 0.55]], '#1a1230', r * 0.42);
  }
}

// ---------- optional painted plants ----------
const ART = {};
for (const k of ['anor', 'tarvuz']) {
  const im = new Image();
  im.onload = () => { ART[k] = im; };
  im.src = `assets/${k}.png`;
}
// draws an image standing on the ground, h world units tall
function img(im, h, puff) {
  const w = h * im.width / im.height, k = 1 + (puff > 0 ? puff * 0.5 : 0);
  g.drawImage(im, -w * k / 2, -h * (2 - k), w * k, h * (2 - k));
}

// ---------- the runner ----------
const SKIN = '#a4d86c', SKIN_D = '#7fb44d', PANTS = '#3f4d7d', HAIR = '#2a2140';
let SHIRT = '#e2573f', SHIRT_D = '#b53f2f';
const unlocked = () => SKINS.filter((k) => store.brains >= k.need).length;
function applySkin() {
  store.skin = Math.min(store.skin || 0, unlocked() - 1);
  SHIRT = SKINS[store.skin].a; SHIRT_D = SKINS[store.skin].b;
}

function leg(x, lift, shoe) {
  rr(x - 0.25, -1.3, 0.5, 1.2 - lift, 0.18, PANTS);
  ell(x, -lift - 0.13, 0.33, 0.17, shoe ? '#241b3a' : SKIN_D);
}
function hairTufts(y) {
  ell(0, y, 0.48, 0.24, HAIR);
  poly([[-0.45, y - 0.05], [-0.32, y - 0.5], [-0.1, y - 0.15]], HAIR);
  poly([[-0.12, y - 0.18], [0.06, y - 0.62], [0.24, y - 0.16]], HAIR);
  poly([[0.2, y - 0.12], [0.44, y - 0.44], [0.5, y - 0.02]], HAIR);
}
function headTop(y) {
  const id = CH().id;
  if (id === 'bobo') {
    // white beard and a black-and-white doppi cap
    poly([[-0.48, y + 0.62], [0.48, y + 0.62], [0.3, y + 1.0], [0, y + 1.16], [-0.3, y + 1.0]], '#eceaf5');
    line([[-0.3, y + 0.5], [-0.05, y + 0.56]], '#eceaf5', 0.12); line([[0.3, y + 0.5], [0.05, y + 0.56]], '#eceaf5', 0.12);
    poly([[-0.56, y + 0.12], [-0.46, y - 0.3], [0.46, y - 0.3], [0.56, y + 0.12]], '#1d1a2e');
    g.fillStyle = '#f4f0ff';
    for (const x of [-0.3, 0, 0.3]) { g.save(); g.translate(x, y - 0.08); g.rotate(0.6); g.beginPath(); g.ellipse(0, 0, 0.1, 0.05, 0, 0, 7); g.fill(); g.restore(); }
  } else if (id === 'lola') {
    const sw = Math.sin(S.run) * 0.1;
    for (const d of [-1, 1]) ell(d * 0.72, y + 0.38 + d * sw, 0.2, 0.44, '#8a2f4a');
    ell(0, y, 0.54, 0.28, '#8a2f4a');
    poly([[-0.5, y + 0.02], [-0.2, y + 0.3], [0.1, y + 0.06], [0.4, y + 0.28], [0.52, y]], '#8a2f4a');
    circ(0.3, y - 0.22, 0.15, '#ff6fb1'); circ(0.54, y - 0.1, 0.12, '#ff6fb1'); circ(0.42, y - 0.16, 0.07, '#ffe75e');
  } else hairTufts(y);
}
function zombie() {
  const dying = S.mode === 'dying';
  const sliding = S.slide > 0 && !dying;
  const air = S.y > 0.05;
  const p = S.run;
  if (S.inv > 0 && Math.floor(S.t * 18) % 2) alpha(0.45);
  g.rotate((S.lane * LANE - S.x) * 0.05 + (dying ? Math.min(1.45, S.deadT * 6) : 0));

  if (sliding) {
    // lying back, feet first
    for (const d of [-1, 1]) { line([[d * 0.7, -0.6], [d * 1.3, -0.22]], SHIRT, 0.34); circ(d * 1.36, -0.2, 0.19, SKIN); }
    ell(-0.4, -0.12, 0.3, 0.16, '#241b3a'); ell(0.4, -0.12, 0.3, 0.16, SKIN_D);
    rr(-0.8, -0.98, 1.6, 0.86, 0.38, SHIRT);
    rr(-0.74, -0.7, 1.48, 0.17, 0, SHIRT_D);
    circ(0, -1.0, 0.52, SKIN); headTop(-1.3);
    alpha(0.5);
    for (let i = 0; i < 4; i++) circ((i % 2 ? 1 : -1) * (1.2 + ((S.t * 7 + i) % 1) * 0.9), -0.15 - ((S.t * 5 + i * 0.3) % 1) * 0.5, 0.16, '#cfc4f0');
  } else {
    g.translate(0, air ? 0 : -Math.abs(Math.sin(p)) * 0.1);
    leg(-0.36, air ? 0.55 : Math.max(0, Math.sin(p)) * 0.6, true);
    leg(0.36, air ? 0.2 : Math.max(0, -Math.sin(p)) * 0.6, false);
    rr(-0.74, -2.32, 1.48, 1.0, 0.36, SHIRT);
    poly([[-0.74, -1.6], [-0.74, -1.3], [-0.5, -1.02], [-0.28, -1.22], [-0.05, -1.0], [0.2, -1.2], [0.45, -1.02], [0.74, -1.28], [0.74, -1.6]], SHIRT);
    rr(-0.74, -1.98, 1.48, 0.2, 0, SHIRT_D);
    rr(0.12, -1.74, 0.36, 0.34, 0.05, '#f2c14e');
    line([[0.12, -1.57], [0.48, -1.57]], '#b8862a', 0.04);
    const sw = Math.sin(p) * 0.16;
    for (const d of [-1, 1]) {
      line([[d * 0.72, -2.12], [d * 1.02, -2.5 - d * sw]], SHIRT, 0.36);
      line([[d * 1.03, -2.56 - d * sw], [d * 1.12, -2.92 - d * sw]], SKIN, 0.28);
      circ(d * 1.13, -3.0 - d * sw, 0.2, SKIN);
    }
    rr(-0.2, -2.5, 0.4, 0.3, 0.1, SKIN_D);
    ell(-0.6, -2.9, 0.15, 0.2, SKIN_D); ell(0.6, -2.9, 0.15, 0.2, SKIN_D);
    circ(0, -2.92, 0.6, SKIN);
    line([[-0.3, -2.74], [0.26, -2.62]], '#5c8a3a', 0.06);
    for (let i = 0; i < 4; i++) line([[-0.24 + i * 0.16, -2.82 + i * 0.035], [-0.2 + i * 0.16, -2.6 + i * 0.035]], '#5c8a3a', 0.05);
    headTop(-3.26);
  }
  if (S.shield) {
    alpha(0.2); circ(0, -1.6, 2.2, '#7fe9ff');
    alpha(0.85); g.strokeStyle = '#b9f5ff'; g.lineWidth = 0.1; g.beginPath(); g.arc(0, -1.6, 2.2, 0, 7); g.stroke();
  }
}
function drawPlayer() {
  sprite(S.x, 0, 0, () => { alpha(0.35); ell(0, 0, 0.95 - Math.min(0.5, S.y * 0.1), 0.26, '#000'); });
  sprite(S.x, S.y, 0, zombie);
}

// ---------- plants, pickups, scenery ----------
function shadow(rx) { alpha(0.3); ell(0, 0.04, rx, rx * 0.22, '#000'); alpha(1); }

function dThorn(o) {
  shadow(1.5);
  const wob = Math.sin(S.t * 5 + o.v * 6) * 0.04;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI, cx = Math.cos(a) * 1.15, cy = -0.6 + Math.sin(a) * 0.72;
    poly([[cx - Math.sin(a) * 0.14, cy + Math.cos(a) * 0.14], [cx + Math.sin(a) * 0.14, cy - Math.cos(a) * 0.14], [cx + Math.cos(a) * 0.5, cy + Math.sin(a) * 0.5]], '#ff4fa3');
  }
  circ(-0.72, -0.52, 0.62, '#1c6a45'); circ(0.72, -0.52, 0.62, '#1c6a45');
  circ(0, -0.74 + wob, 0.82, '#2b8f5c'); circ(-0.4, -0.42, 0.5, '#2b8f5c'); circ(0.42, -0.42, 0.5, '#2b8f5c');
  alpha(0.5); circ(-0.28, -1.12 + wob, 0.2, '#7fe0a6'); alpha(1);
  eyes(-0.82 + wob, 0.3, 0.17);
  line([[-0.3, -0.36], [-0.15, -0.46], [0, -0.36], [0.15, -0.46], [0.3, -0.36]], '#10281b', 0.08);
}

function dArch(o) {
  for (const d of [-1, 1]) {
    alpha(0.3); ell(d * 1.38, 0.04, 0.4, 0.1, '#000'); alpha(1);
    g.strokeStyle = '#2f6b3c'; g.lineWidth = 0.36; g.lineCap = 'round'; g.beginPath();
    g.moveTo(d * 1.4, 0); g.bezierCurveTo(d * 1.7, -1.2, d * 1.05, -2.3, d * 1.32, -3.5); g.stroke();
    g.strokeStyle = '#58b56a'; g.lineWidth = 0.09; g.beginPath();
    g.moveTo(d * 1.46, -0.1); g.bezierCurveTo(d * 1.76, -1.2, d * 1.1, -2.3, d * 1.38, -3.4); g.stroke();
  }
  rr(-1.8, -3.98, 3.6, 0.78, 0.39, '#2a8a4a');
  for (let i = 0; i < 6; i++) circ(-1.5 + i * 0.6, -3.95, 0.32, i % 2 ? '#37a35a' : '#2a8a4a');
  for (let i = 0; i < 9; i++) {
    const x = -1.2 + i * 0.3, len = 1.2 + ((i * 37 + Math.floor(o.v * 9)) % 5) * 0.11;
    const sway = Math.sin(S.t * 2.4 + i * 0.9 + o.v * 5) * 0.1;
    g.strokeStyle = i % 2 ? '#49b36b' : '#3a9a5a'; g.lineWidth = 0.13; g.lineCap = 'round'; g.beginPath();
    g.moveTo(x, -3.3); g.quadraticCurveTo(x - sway, -3.3 + len * 0.5, x + sway, -3.3 + len); g.stroke();
    circ(x + sway, -3.3 + len, 0.13, '#ffb238');
  }
  for (const [fx, fy] of [[-1.25, -3.62], [0.2, -3.72], [1.3, -3.56]]) { circ(fx, fy, 0.16, '#c77dff'); circ(fx, fy, 0.07, '#ffe75e'); }
  eyes(-3.58, 0.42, 0.15);
}

function dCactus(o) {
  shadow(1.5);
  const C = '#2aa58a', D = '#1c7f6c';
  rr(-1.3, -2.25, 0.56, 1.15, 0.28, C); rr(-1.3, -1.5, 0.95, 0.5, 0.25, C);
  rr(0.76, -2.75, 0.56, 1.35, 0.28, C); rr(0.4, -1.85, 0.92, 0.5, 0.25, C);
  rr(-0.62, -3.6, 1.24, 3.62, 0.62, C);
  rr(0.2, -3.5, 0.42, 3.5, 0.3, D);
  alpha(0.5); line([[-0.28, -3.3], [-0.28, -0.2]], '#7fe6cc', 0.07); alpha(1);
  for (let i = 0; i < 6; i++) {
    const y = -0.5 - i * 0.52;
    line([[-0.62, y], [-0.8, y - 0.08]], '#f4f0ff', 0.05); line([[0.62, y - 0.2], [0.8, y - 0.28]], '#f4f0ff', 0.05);
  }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + Math.sin(S.t * 2 + o.v * 6) * 0.2; circ(Math.cos(a) * 0.2, -3.68 + Math.sin(a) * 0.2, 0.17, '#ff6fb1'); }
  circ(0, -3.68, 0.13, '#ffe75e');
  eyes(-2.5, 0.27, 0.16, '#fffbe6');
  poly([[-0.3, -1.95], [-0.15, -1.8], [0, -1.95], [0.15, -1.8], [0.3, -1.95], [0.2, -1.62], [-0.2, -1.62]], '#12382f');
}

function dPumpkin(o) {
  shadow(1.0);
  g.translate(0, -0.95); g.rotate(o.roll || 0);
  ell(0, 0, 0.98, 0.9, '#f08a24');
  ell(-0.5, 0, 0.45, 0.86, '#e0741a'); ell(0.5, 0, 0.45, 0.86, '#e0741a');
  ell(0, 0, 0.36, 0.9, '#f79a3a');
  rr(-0.12, -1.12, 0.24, 0.32, 0.08, '#3a8a4a');
  const glow = '#ffe75e';
  poly([[-0.5, -0.3], [-0.18, -0.18], [-0.46, -0.02]], glow); poly([[0.5, -0.3], [0.18, -0.18], [0.46, -0.02]], glow);
  poly([[-0.52, 0.22], [-0.3, 0.34], [-0.14, 0.22], [0, 0.36], [0.14, 0.22], [0.3, 0.34], [0.52, 0.22], [0.3, 0.56], [-0.3, 0.56]], glow);
}

function dAnor(o) {
  shadow(1.25);
  if (ART.anor) { img(ART.anor, 3.0, o.puff); return; }
  const pf = 1 + (o.puff > 0 ? o.puff * 0.6 : 0);
  for (const d of [-1, 0, 1]) poly([[d * 0.5, -0.05], [d * 0.5 + 0.45 * (d || 1), -0.5], [d * 0.5 + 0.1, -0.12]], '#3a9a5a');
  g.save(); g.translate(0, -1.2); g.scale(pf, 2 - pf);
  circ(0, 0, 1.1, '#c4243f'); circ(0.3, 0.12, 0.85, '#a81c35');
  alpha(0.45); circ(-0.42, -0.42, 0.28, '#ff8fa3'); alpha(1);
  poly([[-0.32, -1.0], [-0.42, -1.42], [-0.14, -1.16], [0, -1.5], [0.14, -1.16], [0.42, -1.42], [0.32, -1.0]], '#d8a44a');
  eyes(-0.18, 0.36, 0.2);
  ell(0, 0.42, 0.2 + (o.puff > 0 ? 0.08 : 0), 0.14 + (o.puff > 0 ? 0.12 : 0), '#4a0d1c');
  g.restore();
}
function dSeed(o) {
  g.rotate(S.t * 9 + o.v * 6);
  alpha(0.3); circ(0, 0, 0.42, '#ff6f8e'); alpha(1);
  ell(0, 0, 0.3, 0.22, '#e0294d'); ell(-0.06, -0.05, 0.18, 0.12, '#ff5a7a');
  circ(-0.1, -0.08, 0.06, '#fff');
}
function dTarvuz(o) {
  shadow(1.3);
  if (ART.tarvuz) { g.translate(0, -1.15); g.rotate(o.roll || 0); g.translate(0, 1.15); img(ART.tarvuz, 2.3, 0); return; }
  g.translate(0, -1.15); g.rotate(o.roll || 0);
  circ(0, 0, 1.15, '#3f9a45');
  g.strokeStyle = '#1f5e2a'; g.lineWidth = 0.2; g.lineCap = 'round';
  for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(0, 0, Math.abs(i) * 0.32 + 0.06, 1.12, 0, 0, 7); g.stroke(); }
  alpha(0.35); circ(-0.45, -0.5, 0.3, '#b9f08a'); alpha(1);
  rr(-0.1, -1.32, 0.2, 0.28, 0.06, '#5a3a1a');
}
function dBrain(o) {
  g.translate(0, Math.sin(S.t * 5 + o.z * 0.3) * 0.12);
  alpha(0.22); circ(0, 0, 0.62, '#ff8fc7'); alpha(1);
  ell(-0.17, 0, 0.28, 0.31, '#ff9fd0'); ell(0.17, 0, 0.28, 0.31, '#ff86c2');
  line([[0, -0.28], [0, 0.28]], '#d0509a', 0.05);
  line([[-0.33, -0.05], [-0.2, 0.05], [-0.08, -0.06]], '#d0509a', 0.05); line([[0.33, -0.05], [0.2, 0.05], [0.08, -0.06]], '#d0509a', 0.05);
  alpha(0.8); circ(-0.22, -0.14, 0.07, '#fff'); alpha(1);
}

function dPower(o) {
  g.translate(0, Math.sin(S.t * 4) * 0.15);
  const col = o.kind === 'magnet' ? '#ff6b6b' : '#7fe9ff';
  alpha(0.25); circ(0, 0, 0.95, col); alpha(0.9);
  g.strokeStyle = '#fff'; g.lineWidth = 0.08; g.beginPath(); g.arc(0, 0, 0.95, 0, 7); g.stroke(); alpha(1);
  if (o.kind === 'magnet') {
    g.strokeStyle = '#ff5252'; g.lineWidth = 0.3; g.lineCap = 'butt'; g.beginPath(); g.arc(0, -0.05, 0.4, Math.PI, 0); g.stroke();
    rr(-0.55, -0.05, 0.3, 0.42, 0, '#ff5252'); rr(0.25, -0.05, 0.3, 0.42, 0, '#ff5252');
    rr(-0.55, 0.25, 0.3, 0.18, 0, '#f4f0ff'); rr(0.25, 0.25, 0.3, 0.18, 0, '#f4f0ff');
  } else {
    poly([[0, -0.6], [0.5, -0.4], [0.45, 0.15], [0, 0.6], [-0.45, 0.15], [-0.5, -0.4]], '#2bb3d6');
    poly([[0, -0.6], [0.5, -0.4], [0.45, 0.15], [0, 0.6]], '#5fd4f0');
  }
}

function dLamp() {
  rr(-0.09, -4.1, 0.18, 4.1, 0.05, '#221b45');
  rr(-0.3, -4.2, 0.6, 0.12, 0.05, '#221b45');
  alpha(0.12); circ(0, -4.5, 2.4, '#ffd866'); alpha(0.2); circ(0, -4.5, 1.2, '#ffd866'); alpha(1);
  rr(-0.24, -4.86, 0.48, 0.66, 0.14, '#ffe58a'); rr(-0.3, -4.98, 0.6, 0.14, 0.05, '#221b45');
  alpha(0.1); ell(0, 0, 2.6, 0.55, '#ffd866'); alpha(1);
}
function dTree(o) {
  const h = 2.6 + o.v * 2;
  rr(-0.3, -h, 0.6, h, 0.1, '#241a44');
  circ(-1.1, -h - 0.5, 1.5, '#143a33'); circ(1.1, -h - 0.7, 1.6, '#143a33'); circ(0, -h - 1.7, 1.9, '#1a4a3d');
  alpha(0.35); circ(-0.5, -h - 2.4, 0.8, '#2f7a5e'); alpha(1);
}
function dShroom(o) {
  const c = o.v > 0.5 ? '#7fe9ff' : '#c77dff';
  alpha(0.18); circ(0, -0.6, 1.3, c); alpha(1);
  rr(-0.16, -0.7, 0.32, 0.7, 0.1, '#e9e5ff');
  g.fillStyle = c; g.beginPath(); g.arc(0, -0.65, 0.62, Math.PI, 0); g.fill();
  circ(-0.25, -0.9, 0.09, '#fff'); circ(0.2, -1.0, 0.11, '#fff');
}
const DRAW = { thorn: dThorn, arch: dArch, cactus: dCactus, pumpkin: dPumpkin, anor: dAnor, seed: dSeed, tarvuz: dTarvuz, brain: dBrain, magnet: dPower, shield: dPower, lamp: dLamp, tree: dTree, shroom: dShroom };

// ---------- world ----------
function drawSky() {
  const gr = g.createLinearGradient(0, 0, 0, horizon);
  gr.addColorStop(0, '#0e0b2b'); gr.addColorStop(0.6, '#2a1f63'); gr.addColorStop(1, '#5a4196');
  g.fillStyle = gr; g.fillRect(-30, -30, W + 60, horizon + 32);
  g.fillStyle = '#fff';
  for (const s of stars) { g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(S.t * s.tw + s.ph)); g.fillRect(s.x * W, s.y * horizon * 0.85, s.r, s.r); }
  g.globalAlpha = 1;
  const mx = W * 0.73 - camX * 3, my = horizon * 0.36, mr = Math.min(W, H) * 0.07;
  const halo = g.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.4);
  halo.addColorStop(0, 'rgba(255,241,201,0.35)'); halo.addColorStop(1, 'rgba(255,241,201,0)');
  g.fillStyle = halo; g.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
  circ(mx, my, mr, '#fff1c9');
  g.globalAlpha = 0.18; circ(mx - mr * 0.3, my - mr * 0.2, mr * 0.22, '#b59a6a'); circ(mx + mr * 0.35, my + mr * 0.3, mr * 0.15, '#b59a6a'); g.globalAlpha = 1;
  // far hills and a greenhouse dome
  const u = H / 700, sh = camX * 4;
  g.fillStyle = '#1b1547'; g.beginPath(); g.moveTo(-30, horizon + 2);
  for (let x = -30; x <= W + 30; x += 24) g.lineTo(x, horizon - (16 + 13 * Math.sin((x + sh) * 0.008 + 1) + 7 * Math.sin((x + sh) * 0.023)) * u);
  g.lineTo(W + 30, horizon + 2); g.fill();
  const bx = W * 0.22 - sh, bw = 62 * u;
  g.fillStyle = '#2a2168'; g.beginPath(); g.arc(bx, horizon - 6 * u, bw, Math.PI, 0); g.fill();
  g.fillRect(bx - bw, horizon - 7 * u, bw * 2, 9 * u);
  g.strokeStyle = '#4a3d94'; g.lineWidth = 1.5;
  for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(bx + i * bw * 0.36, horizon); g.quadraticCurveTo(bx + i * bw * 0.3, horizon - bw * 0.8, bx, horizon - 6 * u - bw); g.stroke(); }
  g.fillStyle = 'rgba(255,216,102,0.6)'; g.fillRect(bx - bw * 0.14, horizon - 20 * u, bw * 0.1, 9 * u); g.fillRect(bx + bw * 0.3, horizon - 17 * u, bw * 0.09, 7 * u);
}

function drawGround() {
  const gg = g.createLinearGradient(0, horizon, 0, H);
  gg.addColorStop(0, '#1c3a4a'); gg.addColorStop(0.3, '#18493a'); gg.addColorStop(1, '#103428');
  g.fillStyle = gg; g.fillRect(-30, horizon, W + 60, H - horizon + 30);
  flat(-5, 5, 0, NEAR, 600, '#3d3368');
  flat(-4.7, 4.7, 0, NEAR, 600, '#7466a0');
  const offB = S.dist % 20;
  for (let z = 220 - offB; z > NEAR - 10; z -= 20) {
    const z0 = Math.max(NEAR, z), z1 = z + 10;
    if (z1 <= NEAR) continue;
    g.fillStyle = 'rgba(255,255,255,0.035)'; g.fillRect(-30, py(0, z1), W + 60, py(0, z0) - py(0, z1));
    flat(-4.7, 4.7, 0, z0, z1, 'rgba(26,14,66,0.16)');
  }
  const offD = S.dist % 6;
  for (let z = 228 - offD; z > NEAR - 3; z -= 6) {
    const z0 = Math.max(NEAR, z), z1 = z + 2.4;
    if (z1 <= NEAR) continue;
    for (const x of [-1.5, 1.5]) flat(x - 0.08, x + 0.08, 0, z0, z1, 'rgba(255,255,255,0.26)');
  }
}

function drawHedges() {
  for (const d of [-1, 1]) {
    wall(d * 5, 0, 2.2, NEAR, 600, '#0f4a36');
    flat(d * 5, d * 7.6, 2.2, NEAR, 600, '#1a6447');
  }
  const off = S.dist % 4;
  for (let z = 200 - off; z > NEAR; z -= 4) {
    const k = Math.round((S.dist + z) / 4), s = sc(z), r = (0.75 + ((k * 7919) % 5) * 0.07) * s;
    g.fillStyle = k % 2 ? '#22795a' : '#1a6447';
    for (const d of [-1, 1]) { g.beginPath(); g.arc(px(d * 5.55, z), py(2.25, z), r, 0, 7); g.fill(); }
  }
  // haze near the horizon
  const hz = g.createLinearGradient(0, horizon - 4, 0, horizon + (H - horizon) * 0.3);
  hz.addColorStop(0, 'rgba(90,65,150,0.95)'); hz.addColorStop(1, 'rgba(90,65,150,0)');
  g.fillStyle = hz; g.fillRect(-30, horizon - 4, W + 60, (H - horizon) * 0.3 + 4);
}

function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (S.shake > 0) g.translate((Math.random() - 0.5) * S.shake * 22, (Math.random() - 0.5) * S.shake * 16);
  camX = S.x * 0.5;
  drawSky(); drawGround(); drawHedges();
  objs.sort((a, b) => b.z - a.z);
  let done = false;
  for (const o of objs) {
    if (!done && o.z < 0) { drawPlayer(); done = true; }
    sprite(o.x, o.y || 0, o.z, () => DRAW[o.kind](o));
  }
  if (!done) drawPlayer();
  for (const p of parts) sprite(p.x, p.y, p.z, () => { alpha(Math.min(1, p.life * 2.5)); circ(0, 0, p.r, p.col); });
}

// ---------- spawning ----------
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const laneX = (l) => (l - 1) * LANE;

function pickKind(tier) {
  const w = { thorn: 1, arch: 1, cactus: 0.9 + 0.5 * tier };
  if (S.weak && w[S.weak]) w[S.weak] *= 1.4;
  let r = Math.random() * (w.thorn + w.arch + w.cactus);
  for (const k of ['thorn', 'arch', 'cactus']) { r -= w[k]; if (r <= 0) return k; }
  return 'thorn';
}

function spawnRow() {
  let z = S.rowZ;
  const m = (S.dist + z) / 3;
  const tier = Math.min(1, m / 900);
  let gap = (S.speed * (0.98 - 0.36 * tier) + 5) * (0.9 + Math.random() * 0.3);
  const cells = [null, null, null];
  S.rows++;

  if (S.tutorial && S.rows <= 3) {
    // first runs: one kind at a time, with a hint on screen
    const k = ['thorn', 'arch', 'cactus'][S.rows - 1];
    if (k === 'cactus') { cells[1] = k; cells[Math.random() < 0.5 ? 0 : 2] = k; } else cells.fill(k);
    gap = S.speed * 1.5;
  } else if (m > 220 && !S.lastPumpkin && Math.random() < (0.07 + 0.04 * tier) * (S.weak === 'anor' ? 1.6 : 1)) {
    // a pomegranate blocks one lane and shoots seeds down it once the lane in front is clear
    S.lastPumpkin = true;
    z += 10;
    const l = Math.floor(Math.random() * 3);
    objs.push({ kind: 'anor', x: laneX(l), z, pz: z, v: Math.random(), shots: 0, nextShot: 0, puff: 0 });
    const other = pick([0, 1, 2].filter((k) => k !== l));
    for (let i = -2; i <= 2; i++) objs.push({ kind: 'brain', x: laneX(other), z: z + i * 2.6, pz: z + i * 2.6, y: 1.0 });
    S.rowZ = z + gap + 6;
    return;
  } else if (m > 380 && !S.lastPumpkin && Math.random() < (0.06 + 0.05 * tier) * (S.weak === 'tarvuz' ? 1.6 : 1)) {
    // a watermelon rolls from one side of the path to the other; it can always be jumped
    S.lastPumpkin = true;
    z += 16;
    const from = Math.random() < 0.5 ? -1 : 1;
    objs.push({ kind: 'tarvuz', x: from * LANE, z, pz: z, dir: -from, roll: 0, v: Math.random() });
    S.rowZ = z + gap + 6;
    return;
  } else if (m > 150 && !S.lastPumpkin && Math.random() < 0.1 + 0.06 * tier) {
    // rolling pumpkins come faster than the path, so they get extra room in front
    S.lastPumpkin = true;
    z += 24;
    const lanes = [0, 1, 2].sort(() => Math.random() - 0.5).slice(0, Math.random() < 0.35 + 0.3 * tier ? 2 : 1);
    lanes.forEach((l, i) => objs.push({ kind: 'pumpkin', x: laneX(l), z: z + i * 6, pz: z + i * 6, roll: 0, v: Math.random() }));
    S.rowZ = z + gap + 6;
    return;
  } else {
    S.lastPumpkin = false;
    const r = Math.random();
    const n = r < 0.55 - 0.35 * tier ? 1 : r < 0.93 - 0.2 * tier ? 2 : 3;
    for (const l of [0, 1, 2].sort(() => Math.random() - 0.5).slice(0, n)) cells[l] = pickKind(tier);
    if (cells.every((c) => c === 'cactus')) cells[Math.floor(Math.random() * 3)] = Math.random() < 0.5 ? 'thorn' : 'arch';
  }

  cells.forEach((k, l) => { if (k) objs.push({ kind: k, x: laneX(l), z, pz: z, v: Math.random(), hint: S.tutorial && S.rows <= 3 }); });

  // brains lead through a free lane, or in an arc over a thorn bush
  if (Math.random() < 0.78) {
    const open = [0, 1, 2].filter((l) => !cells[l]);
    const thorns = [0, 1, 2].filter((l) => cells[l] === 'thorn');
    let lane = null, arc = false;
    if (thorns.length && (!open.length || Math.random() < 0.3)) { lane = pick(thorns); arc = true; } else if (open.length) lane = pick(open);
    if (lane !== null) {
      const step = arc ? S.speed * 0.085 : 2.6;
      for (let i = -3; i <= 3; i++) objs.push({ kind: 'brain', x: laneX(lane), z: z + i * step, pz: z + i * step, y: arc ? 1.0 + 2.2 * (1 - (i / 3) ** 2) : 1.0 });
    }
  }
  if (m > S.nextPower) {
    S.nextPower = m + 220 + Math.random() * 160;
    const kind = S.shield || Math.random() < 0.5 ? 'magnet' : 'shield';
    objs.push({ kind, x: laneX(Math.floor(Math.random() * 3)), z: z + gap / 2, pz: z + gap / 2, y: 1.3 });
  }
  S.rowZ = z + gap;
}

function spawnDeco() {
  const z = S.decoZ;
  S.decoN++;
  if (S.decoN % 2 === 0) objs.push({ kind: 'lamp', x: (S.decoN % 4 === 0 ? -1 : 1) * 5.3, z, deco: true });
  const n = Math.random() < 0.5 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    objs.push({ kind: Math.random() < 0.72 ? 'tree' : 'shroom', x: (Math.random() < 0.5 ? -1 : 1) * (9.5 + Math.random() * 9), z: z + Math.random() * 10, v: Math.random(), deco: true });
  }
  S.decoZ += 14;
}

// ---------- sound ----------
let ac = null;
function beep(f0, f1, d, type = 'square', vol = 0.05) {
  if (!store.sound) return;
  try {
    ac ||= new AudioContext();
    const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(v).connect(ac.destination); o.start(t); o.stop(t + d);
  } catch { /* audio is optional */ }
}

// ---------- game flow ----------
function burst(x, y, z, cols, n) {
  for (let i = 0; i < n; i++) parts.push({ x, y, z, vx: (Math.random() - 0.5) * 9, vy: 3 + Math.random() * 9, vz: Math.random() * 6, life: 0.5 + Math.random() * 0.4, r: 0.1 + Math.random() * 0.14, col: pick(cols) });
}

function jump(v = JUMP_V) { S.vy = v; S.fast = false; S.y = Math.max(S.y, 0.01); S.slide = 0; S.wantSlide = false; S.jumpBuf = 0; beep(300, 720, 0.16); }
function dust(x, z, n) {
  for (let i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 1.4, y: 0.15, z, vx: (Math.random() - 0.5) * 4, vy: 1.5 + Math.random() * 2.5, vz: 3, life: 0.3 + Math.random() * 0.2, r: 0.13, col: '#cfc4f0' });
}

function act(a) {
  if (S.mode !== 'play') return;
  if (a === 'left' && S.lane > -1) { S.lane--; beep(420, 520, 0.06, 'triangle', 0.03); }
  if (a === 'right' && S.lane < 1) { S.lane++; beep(420, 520, 0.06, 'triangle', 0.03); }
  if (a === 'jump') {
    if (S.y <= 0.01) jump();
    else if (CH().id === 'lola' && !S.dbl) { S.dbl = true; jump(JUMP_V * 0.72); burst(S.x, S.y, 0, ['#ff6fb1', '#fff'], 8); }
    else S.jumpBuf = 0.14;
  }
  if (a === 'slide') {
    if (S.y > 0.01) { S.fast = true; S.wantSlide = true; } else { S.slide = SLIDE_T; beep(240, 110, 0.18, 'sawtooth', 0.035); }
  }
}

function hit(o) {
  if (S.inv > 0) return;
  if (S.shield) {
    S.shield = false; S.inv = 1; S.shake = 0.35; o.gone = true;
    burst(o.x, 1.4, 0.5, ['#7fe9ff', '#fff', '#2b8f5c'], 22); beep(500, 160, 0.25, 'triangle', 0.07);
    return;
  }
  S.mode = 'dying'; S.deadT = 0; S.cause = o.kind === 'seed' ? 'anor' : o.kind; S.shake = 0.6; S.slide = 0; S.final = Math.floor(S.dist / 3);
  burst(S.x, 1.6, 0.4, ['#2b8f5c', '#58c483', '#ff4fa3', '#f08a24'], 28);
  beep(220, 50, 0.5, 'sawtooth', 0.09);
}

function collect(o) {
  o.gone = true;
  if (o.kind === 'brain') {
    S.brains++;
    S.combo = S.comboT > 0 ? Math.min(12, S.combo + 1) : 0; S.comboT = 0.45;
    beep(700 + S.combo * 55, 1050 + S.combo * 55, 0.07, 'square', 0.035);
    burst(o.x, o.y, o.z, ['#ff9fd0', '#fff'], 3);
  } else {
    if (o.kind === 'magnet') S.magnet = 8; else S.shield = true;
    beep(440, 1320, 0.3, 'triangle', 0.07);
    burst(o.x, o.y, o.z, ['#ffd866', '#fff'], 14);
  }
}

function update(dt) {
  S.t += dt;
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 1.4);
  let move = 0;

  if (S.mode === 'menu') {
    move = 16 * dt; S.run += dt * 9;
  } else if (S.mode === 'play') {
    const m = S.dist / 3;
    S.speed = (24 + Math.min(30, m * 0.035)) * S.pace;
    move = S.speed * dt;
    S.run += dt * (8 + S.speed * 0.2);
    S.x += (S.lane * LANE - S.x) * Math.min(1, dt * 16);
    if (S.y > 0) {
      S.vy -= GRAV * dt * (S.fast ? 2.6 : 1); S.y += S.vy * dt;
      if (S.y <= 0) {
        S.y = 0; S.vy = 0; S.fast = false; S.dbl = false; dust(S.x, 0.3, 5);
        if (S.jumpBuf > 0) jump(); else if (S.wantSlide) { S.wantSlide = false; S.slide = SLIDE_T; }
      }
    }
    if (S.jumpBuf > 0) S.jumpBuf -= dt;
    if (S.slide > 0) S.slide -= dt;
    if (S.magnet > 0) S.magnet -= dt;
    if (S.inv > 0) S.inv -= dt;
    if (S.comboT > 0) S.comboT -= dt;
  } else if (S.mode === 'dying') {
    S.deadT += dt;
    move = S.speed * dt * Math.max(0, 1 - S.deadT * 2.2);
    if (S.y > 0) { S.vy -= GRAV * dt; S.y = Math.max(0, S.y + S.vy * dt); }
    if (S.deadT > 1.05) gameOver();
  } else return;

  S.dist += move; S.rowZ -= move; S.decoZ -= move;
  for (const o of objs) {
    o.pz = o.z; o.z -= move;
    if (o.kind === 'pumpkin' && o.z < 70 && S.mode !== 'dying') {
      if (!o.woke) { o.woke = true; beep(95, 55, 0.55, 'sawtooth', 0.06); }
      o.z -= 14 * dt; o.roll -= dt * 9;
      if (Math.random() < dt * 22) dust(o.x, o.z + 0.6, 1);
    }
    if (o.kind === 'seed') o.z -= 16 * dt;
    if (o.puff > 0) o.puff -= dt;
    if (o.kind === 'anor' && S.mode === 'play' && o.z < 60 && o.z > 10 && o.shots < 2 && S.t >= o.nextShot) {
      const lane = Math.round(o.x / LANE);
      const blocked = objs.some((q) => OBST.has(q.kind) && q !== o && Math.round(q.x / LANE) === lane && q.z > -1 && q.z < o.z);
      if (!blocked) {
        o.shots++; o.nextShot = S.t + 0.7; o.puff = 0.25;
        shots.push({ kind: 'seed', x: o.x, y: 0.75, z: o.z - 1, pz: o.z - 1, v: Math.random() });
        beep(640, 260, 0.12, 'square', 0.035);
      }
    }
    if (o.kind === 'tarvuz' && o.z < 58 && S.mode !== 'dying') {
      if (!o.woke) { o.woke = true; beep(140, 80, 0.4, 'triangle', 0.06); }
      o.x += o.dir * 5.2 * dt; o.roll += o.dir * dt * 4.5;
      if (Math.abs(o.x) > LANE) { o.x = Math.sign(o.x) * LANE; o.dir = -o.dir; }
    }
    if (S.mode !== 'play' || o.deco || o.gone) continue;
    const dx = Math.abs(o.x - S.x);
    if (o.kind === 'brain' || o.kind === 'magnet' || o.kind === 'shield') {
      if (o.kind === 'brain' && S.magnet > 0 && o.z < 24 && o.z > -1) {
        const k = Math.min(1, dt * 10); o.x += (S.x - o.x) * k; o.y += (S.y + 1.3 - o.y) * k;
      }
      if (o.z < 1.3 && o.pz > -1.3 && dx < 1.4 && Math.abs(o.y - (S.y + 1.3)) < 1.9) collect(o);
    } else if (o.z < 0.9 && o.pz > -0.9 && dx < (o.kind === 'seed' ? 0.95 : o.kind === 'tarvuz' ? 1.4 : 1.25)) {
      const sliding = S.slide > 0;
      const k = o.kind;
      if (k === 'thorn' ? S.y < 1.15 : k === 'pumpkin' ? S.y < 1.5 : k === 'tarvuz' ? S.y < 1.45 : k === 'seed' ? S.y < 1.1
        : k === 'arch' ? !sliding || S.y > 0.3 : true) hit(o);
    }
  }
  if (shots.length) { objs.push(...shots); shots.length = 0; }
  objs = objs.filter((o) => o.z > NEAR - 1 && !o.gone);
  while (S.decoZ < FAR) spawnDeco();
  if (S.mode === 'play') while (S.rowZ < FAR) spawnRow();

  for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y = Math.max(0, p.y + p.vy * dt); p.vy -= 26 * dt; p.z += p.vz * dt - move; }
  parts = parts.filter((p) => p.life > 0 && p.z > NEAR);
  if (S.mode === 'play' || S.mode === 'dying') hud();
}

// ---------- screens ----------
let hudCache = '';
function hud() {
  const m = S.mode === 'dying' ? S.final : Math.floor(S.dist / 3);
  const power = [S.magnet > 0 ? `Magnit ${Math.ceil(S.magnet)}` : '', S.shield ? 'Qalqon' : ''].filter(Boolean).join(' · ');
  // tutorial prompt: first "it is coming", then the action exactly when pressing the key works
  let hint = '', now = false, nearest = null;
  if (S.tutorial && S.mode === 'play') for (const o of objs) if (o.hint && o.z > S.speed * 0.06 && o.z < S.speed * 1.9 && (!nearest || o.z < nearest.z)) nearest = o;
  if (nearest) { now = nearest.kind === 'cactus' || nearest.z < S.speed * 0.5; hint = now ? HINTS[nearest.kind] : READY[nearest.kind]; }
  const key = `${m}|${S.brains}|${power}|${hint}`;
  if (key === hudCache) return;
  hudCache = key;
  $('hudDist').textContent = `${m} m`;
  $('hudBrains').textContent = S.brains;
  $('hudPower').textContent = power; $('hudPower').classList.toggle('hidden', !power);
  $('hint').textContent = hint; $('hint').classList.toggle('hidden', !hint); $('hint').classList.toggle('now', now);
}

function start() {
  reset();
  S.mode = 'play';
  for (const id of ['menu', 'over', 'pause']) $(id).classList.add('hidden');
  $('hud').classList.remove('hidden');
  hudCache = ''; hud();
  beep(330, 660, 0.2, 'triangle', 0.06);
}

function gameOver() {
  S.mode = 'over';
  const m = S.final;
  const record = m > store.best;
  const paceBefore = S.pace;
  const charsHad = charsOpen();
  store.best = Math.max(store.best, m);
  const had = unlocked();
  store.brains += S.brains;
  const got = unlocked();
  if (got > had) store.skin = got - 1;
  applySkin();
  store.runs = [...store.runs, m].slice(-8);
  store.deaths[S.cause] = (store.deaths[S.cause] || 0) + 1;
  writeStore();

  $('hint').classList.add('hidden');
  $('overCause').textContent = CAUSE[S.cause] || '';
  $('overTitle').textContent = record ? 'Yangi rekord!' : 'Tutilding!';
  $('overDist').textContent = `${m} m`;
  $('overBrains').textContent = S.brains;
  $('overBest').textContent = `${store.best} m`;
  $('overBest').classList.toggle('record', record);
  const weak = weakKind();
  let tip = TIPS[S.cause] || '';
  if (weak && weak !== S.cause) tip += ` Seni eng ko‘p ${NAMES[weak]} tutyapti (${store.deaths[weak]} marta) — unga ham e’tibor ber.`;
  else if (weak) tip += ` Bu o‘simlik seni ${store.deaths[weak]} marta tutdi — keyingi yugurishda u ko‘proq uchraydi, mashq qilasan.`;
  $('overTip').textContent = tip;
  const paceNext = paceFor();
  $('overPace').textContent = paceNext > paceBefore ? 'Yaxshi yuguryapsan — keyingi safar o‘yin tezroq bo‘ladi.'
    : paceNext < paceBefore ? 'Keyingi safar o‘yin biroz sekinroq boshlanadi.' : '';
  const next = SKINS[got];
  const charsNow = charsOpen();
  if (charsNow > charsHad) store.char = charsNow - 1;
  writeStore();
  $('overUnlock').textContent = charsNow > charsHad ? `Yangi zombi ochildi: ${CHARS[charsNow - 1].name} — ${CHARS[charsNow - 1].about}!`
    : got > had ? `Yangi ko‘ylak ochildi: ${SKINS[got - 1].name}!`
    : next ? `Jami miyalar: ${store.brains}. «${next.name}» ko‘ylakkacha ${next.need - store.brains} ta qoldi.` : `Jami miyalar: ${store.brains}. Hamma ko‘ylaklar ochilgan.`;
  $('overUnlock').classList.toggle('gold', got > had || charsNow > charsHad);
  syncMenu();
  $('over').classList.remove('hidden');
  S.overAt = performance.now();
}

function setPause(on) {
  if (on && S.mode === 'play') { S.mode = 'pause'; $('pause').classList.remove('hidden'); } else if (!on && S.mode === 'pause') { S.mode = 'play'; $('pause').classList.add('hidden'); last = performance.now(); }
}

function syncSound() { $('btnSound').classList.toggle('off', !store.sound); }
function syncMenu() {
  const c = CH(), nc = CHARS[charsOpen()];
  $('btnChar').textContent = `Zombi: ${c.name}${charsOpen() > 1 ? '  ▸' : ''}`;
  $('charInfo').textContent = `${c.name} — ${c.about}.` + (nc ? ` ${nc.name} ${nc.need} m rekordda ochiladi.` : '');
  const n = unlocked(), next = SKINS[n];
  $('btnSkin').textContent = `Ko‘ylak: ${SKINS[store.skin].name}${n > 1 ? '  ▸' : ''}`;
  $('menuBest').textContent = [store.best ? `Rekord: ${store.best} m` : '', `Miyalar: ${store.brains}`, next ? `keyingi ko‘ylak ${next.need} tada` : ''].filter(Boolean).join(' · ');
}

// ---------- input ----------
const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'jump', w: 'jump', ' ': 'jump', ArrowDown: 'slide', s: 'slide' };
addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (KEYS[k]) e.preventDefault();
  if (e.repeat) return;
  if ((k === 'Enter' || k === ' ') && document.activeElement?.tagName === 'BUTTON') return;
  if (k === 'Escape' || k === 'p') { setPause(S.mode === 'play'); return; }
  if ((k === 'Enter' || k === ' ') && (S.mode === 'menu' || (S.mode === 'over' && performance.now() - S.overAt > 450))) { start(); return; }
  if (KEYS[k]) act(KEYS[k]);
});

let swipe = null;
cv.addEventListener('pointerdown', (e) => { swipe = { x: e.clientX, y: e.clientY, used: false }; });
cv.addEventListener('pointermove', (e) => {
  if (!swipe || swipe.used) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
  swipe.used = true;
  act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'slide' : 'jump');
});
addEventListener('pointerup', () => { swipe = null; });

$('btnStart').onclick = start;
$('btnAgain').onclick = start;
$('btnMenu').onclick = () => {
  reset(); S.mode = 'menu';
  for (const id of ['over', 'pause', 'hud', 'hint']) $(id).classList.add('hidden');
  syncMenu(); $('menu').classList.remove('hidden');
};
$('btnResume').onclick = () => setPause(false);
$('btnPause').onclick = () => setPause(S.mode === 'play');
$('btnSound').onclick = () => { store.sound = !store.sound; writeStore(); syncSound(); };
$('btnChar').onclick = () => { store.char = (CHARS.indexOf(CH()) + 1) % charsOpen(); writeStore(); syncMenu(); };
$('btnSkin').onclick = () => { store.skin = (store.skin + 1) % unlocked(); applySkin(); writeStore(); syncMenu(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && !DEBUG) setPause(true); });
addEventListener('resize', resize);

// ---------- loop ----------
const STEP = 1 / 120;
let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(0.05, (now - last) / 1000); last = now;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  draw();
  requestAnimationFrame(frame);
}

applySkin(); resize(); reset(); syncSound(); syncMenu();
requestAnimationFrame(frame);

if (DEBUG) {
  window.__dbg = { S, store, act, start, tick: update, get objs() { return objs; }, step(sec) { for (let i = 0; i < sec * 120; i++) update(STEP); draw(); } };
}
