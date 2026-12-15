// Zombi Yugur! (3D) — the same game logic as game.js, drawn with three.js by render3d.js.
// World units: x across the path, y up, z ahead of the runner (the runner stays at z = 0).

import { communityScores, saveOnlineScore } from './leaderboard.js?v=ranked-6';
import { worlds, legacyWorldIds } from './worlds.js';
import { connectTelegram } from './telegram.js';
import { createRenderer } from './render3d.js?v=ranked-5';

const cv = document.getElementById('game');
const $ = (id) => document.getElementById(id);
const DEBUG = new URLSearchParams(location.search).has('debug');

const LANE = 3;            // distance between lane centres
const CAM_D = 9;           // camera distance behind the runner
const FAR = 230;           // where things appear
const NEAR = -CAM_D + 1.3; // where things leave the picture
const GRAV = 70, JUMP_V = 22, SLIDE_T = 0.62;
const KEY = DEBUG ? 'zombiyugur.debug' : 'zombiyugur.v1';

const NAMES = {
  nut: 'Giant Potato', smallPotato: 'Rolling Potato', squash: 'Jumping Squash',
  pea: 'Pea Plant', snow: 'Ice Pea', chomper: 'Chomper', cherry: 'Cherry Bomb',
  thorn: 'Spikes', arch: 'Vines', cactus: 'Cactus', pumpkin: 'Pumpkin',
  anor: 'Pomegranate', tarvuz: 'Watermelon'
};
const CAUSE = {
  smallPotato: 'A potato rolled into you',
  squash: 'The squash landed on you',
  nut: 'You hit a giant potato',
  pea: 'The pea plant got you',
  snow: 'You ran into an ice pea plant',
  chomper: 'The chomper swallowed you',
  cherry: 'A cherry exploded',
  thorn: 'You stepped on spikes',
  arch: 'You got tangled in the vines',
  cactus: 'You ran into a cactus',
  pumpkin: 'A pumpkin rolled over you',
  anor: 'The pomegranate got you',
  tarvuz: 'A watermelon crossed your path'
};
const TIPS = {
  smallPotato: 'Jump (↑) as the rolling potato approaches.',
  squash: 'When the green squash jumps, slide under it (↓).',
  nut: 'The giant potato is too tall to jump over. Switch lanes (← →).',
  pea: 'Jump over the peas, then switch lanes to avoid the plant.',
  snow: 'Ice peas slow you down. Switch lanes before you reach the plant.',
  chomper: 'Switch lanes (← →) when the chomper opens its mouth.',
  cherry: 'When the cherries flash, switch lanes or jump over the blast.',
  thorn: 'Jump (↑) just before you reach the spikes.',
  arch: 'Slide (↓) under the hanging vines.',
  cactus: 'Switch lanes early (← →). You can’t jump over a cactus or slide under it.',
  pumpkin: 'Jump over the rolling pumpkin or switch lanes.',
  anor: 'Leave the pomegranate’s lane early or jump over its seeds (↑).',
  tarvuz: 'Watch which way the watermelon rolls, or jump over it (↑).'
};
const HINTS = {
  smallPotato: '↑  Jump!', squash: '↓  Slide!', nut: '← →  Switch lanes!',
  chomper: '→  Move right!', cherry: '→  Move right!', thorn: '↑  Jump!',
  arch: '↓  Slide!', cactus: '← →  Switch lanes!'
};
const READY = {
  smallPotato: 'Rolling potato ahead!', squash: 'Get ready to slide!',
  nut: 'Giant potato ahead!', thorn: 'Spikes ahead!', arch: 'Vines ahead!'
};

const CHARS = [
  { id: 'bek', name: 'Grin', about: 'a classic zombie' },
  { id: 'athlete', name: 'Athlete', about: 'a zombie sprinter' },
  { id: 'football', name: 'Football', about: 'a football player in full gear' },
];
const CH = () => CHARS.find(c => c.id === store.char) || CHARS[0];
// Brains collected over all runs unlock new shirts.
const SKINS = [
  { name: 'Red', need: 0, a: '#e2573f', b: '#b53f2f' },
  { name: 'Blue', need: 150, a: '#3d8bd9', b: '#2c68a8' },
  { name: 'Purple', need: 400, a: '#9b5de5', b: '#7440b8' },
  { name: 'Gold', need: 900, a: '#f2b632', b: '#c48a17' },
];

const EXTRAS = [
  {id:'mint',name:'Mint',a:'#32ffd2',b:'#067761',price:25},
  {id:'pink',name:'Bubblegum',a:'#ff60bc',b:'#ac227b',price:50},
  {id:'ice',name:'Ice',a:'#c7f5ff',b:'#538ac9',price:75}
];

// ---------- saved progress and the "coach" (adapts the game to the player) ----------
const store = Object.assign({ world:worlds[0].id, coins:0, owned:[], best: 0, brains: 0, runs: [], deaths: {}, sound: true, skin: 0, char: 'bek' }, readStore());
function readStore() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function writeStore() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* storage may be unavailable */ } }

// Only coin purchases were recorded in owned. Removing each ID makes the refund one-time.
const retiredRunnerPrices = new Map([['bobo', 120], ['lola', 250]]);
const retiredPurchases = [...retiredRunnerPrices].filter(([id]) => store.owned.includes(id));
const currentRunner = CH().id;
const savedWorldId = Number.isInteger(store.world) ? legacyWorldIds[store.world] : store.world;
const currentWorldId = worlds.find(world => world.id === savedWorldId)?.id ?? worlds[0].id;
if (retiredPurchases.length || store.char !== currentRunner || store.world !== currentWorldId) {
  for (const [, price] of retiredPurchases) store.coins += price;
  store.owned = store.owned.filter(id => !retiredRunnerPrices.has(id));
  store.char = currentRunner;
  store.world = currentWorldId;
  writeStore();
}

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
const S = { slideDuration: SLIDE_T, mode: 'menu', t: 0, x: 0, lane: 0, y: 0, vy: 0, slide: 0, run: 0, dist: 0, speed: 16, shake: 0 };
let objs = [];
let parts = [];
const shots = [];
const OBST = new Set(Object.keys(NAMES));
const shooters = new Set(['anor', 'pea', 'snow']);
const projectiles = { anor: 'seed', pea: 'peaShot', snow: 'iceShot' };
const isShot = k => k === 'seed' || k === 'peaShot' || k === 'iceShot';

function reset() {
  Object.assign(S, {
    t: S.t, x: 0, lane: 0, y: 0, vy: 0, slide: 0, land: 0, fast: false, wantSlide: false, jumpBuf: 0, run: 0, final: 0,
    world:worlds.find(world => world.id === store.world) || worlds[0], coins:0, freeze: 0, dist: 0, speed: 24, brains: 0, shield: false, magnet: 0, inv: 0, shake: 0, deadT: 0, cause: null,
    rows: 0, rowZ: 75, lastPumpkin: true, decoZ: NEAR, decoN: 0, combo: 0, comboT: 0,
    pace: paceFor(), weak: weakKind(), tutorial: store.runs.length < 2, nextPower: 160 + Math.random() * 120,
  });
  objs = []; parts = [];
  while (S.decoZ < FAR) spawnDeco();
  for (let z=18; z<=34; z+=4) objs.push({kind:'coin',x:0,y:1,z,pz:z});
}

// ---------- drawing: three.js (render3d.js) ----------
let SHIRT = '#e2573f', SHIRT_D = '#b53f2f';
const unlocked = () => SKINS.filter((k) => store.brains >= k.need).length;
function applySkin() {
  const extra = EXTRAS.find(k => k.id === store.skin && store.owned.includes(k.id));
  if (extra) { SHIRT = extra.a; SHIRT_D = extra.b; return; }
  store.skin = Math.min(store.skin || 0, unlocked() - 1);
  SHIRT = SKINS[store.skin].a; SHIRT_D = SKINS[store.skin].b;
}

let view = null;
let telegram = null;
let renderFailure = null;
function resize() { view?.resize(); }
function draw() { view.draw(); }

// ---------- spawning ----------
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const laneX = (l) => (l - 1) * LANE;

function pickKind(tier) {
  const w = { thorn: .8, arch: .55, squash: .65, cactus: .45 + .35 * tier, chomper: .65, nut: .8, cherry: .55 };
  if (S.weak && w[S.weak]) w[S.weak] *= 1.4;
  let r = Math.random() * Object.values(w).reduce((a,b) => a+b);
  for (const k of Object.keys(w)) { r -= w[k]; if (r <= 0) return k; }
  return 'thorn';
}

function spawnRow() {
  let z = S.rowZ;
  const m = (S.dist + z) / 3;
  const tier = Math.min(1, m / 900);
  let gap = (S.speed * (0.98 - 0.36 * tier) + 5) * (0.9 + Math.random() * 0.3);
  const cells = [null, null, null];
  S.rows++;

  if (S.rows <= 3) {
    if (S.rows === 1) cells[1] = 'smallPotato';
    if (S.rows === 2) cells.fill('squash');
    if (S.rows === 3) cells[1] = 'nut';
    gap = S.speed * 1.5;
  } else if (S.rows <= 5 || (!S.lastPumpkin && Math.random() < (shooters.has(S.weak) ? .24 : .16))) {
    S.lastPumpkin = true;
    z += 10;
    const l = Math.floor(Math.random() * 3);
    const kind = S.rows === 4 ? 'pea' : S.rows === 5 ? 'snow' : pick(['pea','snow','anor']);
    objs.push({ kind, x: laneX(l), z, pz: z, v: Math.random(), shots: 0, nextShot: 0, puff: 0 });
    const other = pick([0, 1, 2].filter((k) => k !== l));
    for (let i = -2; i <= 2; i++) objs.push({ kind: i===0 ? 'coin' : 'brain', x: laneX(other), z: z + i * 2.6, pz: z + i * 2.6, y: 1.0 });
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
    lanes.forEach((l, i) => objs.push({ kind: pick(['pumpkin', 'smallPotato']), x: laneX(l), z: z + i * 6, pz: z + i * 6, roll: 0, v: Math.random() }));
    S.rowZ = z + gap + 6;
    return;
  } else {
    S.lastPumpkin = false;
    const r = Math.random();
    const n = r < 0.55 - 0.35 * tier ? 1 : r < 0.93 - 0.2 * tier ? 2 : 3;
    for (const l of [0, 1, 2].sort(() => Math.random() - 0.5).slice(0, n)) cells[l] = pickKind(tier);
    if (cells.every((c) => ['cactus','chomper','nut'].includes(c))) cells[Math.floor(Math.random() * 3)] = Math.random() < 0.5 ? 'thorn' : 'arch';
  }

  cells.forEach((k, l) => { if (k) objs.push({ kind: k, x: laneX(l), z, pz: z, v: Math.random(), hint: S.tutorial && S.rows <= 3 }); });

  // brains lead through a free lane, or in an arc over a thorn bush
  if (S.rows !== 1 && Math.random() < 0.78) {
    const open = [0, 1, 2].filter((l) => !cells[l]);
    const thorns = [0, 1, 2].filter((l) => ['thorn','cherry'].includes(cells[l]));
    let lane = null, arc = false;
    if (thorns.length && (!open.length || Math.random() < 0.3)) { lane = pick(thorns); arc = true; } else if (open.length) lane = pick(open);
    if (lane !== null) {
      const step = arc ? S.speed * 0.085 : 2.6;
      for (let i = -3; i <= 3; i++) objs.push({ kind: i===0 ? 'coin' : 'brain', x: laneX(lane), z: z + i * step, pz: z + i * step, y: arc ? 1.0 + 2.2 * (1 - (i / 3) ** 2) : 1.0 });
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
  if (S.decoN % 2 === 0) {
    const kind = S.world.garden === 'day' ? 'dayPlanter' : S.world.garden ? 'gardenLamp' : 'lamp';
    const side = S.decoN % 4 === 0 ? -1 : 1;
    objs.push({kind,x:side*5.3,z,v:(S.decoN%13)/13,deco:true});
  }
  const n = Math.random() < 0.5 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const roll = Math.random();
    const kind = S.world.props ? S.world.props[Math.floor(roll*S.world.props.length)]
      : S.world.garden === 'day' ? (roll < .53 ? 'dayTree' : 'dayBed')
      : roll < .51 ? 'tree' : roll < .76 ? 'gardenBed' : 'shroom';
    const x = kind.endsWith('Bed') ? 8.5 + Math.random()*4 : 9.5 + Math.random()*9;
    objs.push({kind,x:(Math.random() < .5 ? -1 : 1)*x,z:z + Math.random()*10,v:Math.random(),deco:true});
  }
  S.decoZ += 14;
}

// ---------- sound ----------
const music = $('runMusic');
music.volume = 0.55;

function syncMusic() {
  if (!store.sound || S.mode !== 'play' || document.hidden) {
    music.pause();
  } else if (music.paused) {
    music.play().catch(() => { /* Resume on the next player action if playback is blocked. */ });
  }
}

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

function jump() { S.vy = JUMP_V; S.fast = false; S.y = Math.max(S.y, 0.01); S.slide = 0; S.wantSlide = false; S.jumpBuf = 0; beep(300, 720, 0.16); }
function dust(x, z, n) {
  for (let i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 1.4, y: 0.15, z, vx: (Math.random() - 0.5) * 4, vy: 1.5 + Math.random() * 2.5, vz: 3, life: 0.3 + Math.random() * 0.2, r: 0.13, col: '#cfc4f0' });
}

function act(a) {
  if (S.mode !== 'play') return;
  if (a === 'left' && S.lane > -1) { S.lane--; beep(420, 520, 0.06, 'triangle', 0.03); }
  if (a === 'right' && S.lane < 1) { S.lane++; beep(420, 520, 0.06, 'triangle', 0.03); }
  if (a === 'jump') {
    if (S.y <= 0.01) jump();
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
  S.mode = 'dying'; S.deadT = 0; S.cause = o.source || o.kind; S.shake = 0.6; S.slide = 0; S.final = Math.floor(S.dist / 3);
  syncMusic();
  burst(S.x, 1.6, 0.4, ['#2b8f5c', '#58c483', '#ff4fa3', '#f08a24'], 28);
  beep(220, 50, 0.5, 'sawtooth', 0.09);
}

function collect(o) {
  o.gone = true;
  if (o.kind === 'coin') {
    S.coins++;
    beep(920,1460,.105,'sine',.05);
    burst(o.x,o.y,o.z,['#ffd054','#fff7b0'],6);
  } else if (o.kind === 'brain') {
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
    S.run += dt * 3;
  } else if (S.mode === 'play') {
    const m = S.dist / 3;
    S.freeze = Math.max(0, S.freeze - dt);
    S.speed = (24 + Math.min(30, m * 0.035)) * S.pace * (S.freeze ? .65 : 1);
    move = S.speed * dt;
    S.run += dt * (8 + S.speed * 0.2);
    S.x += (S.lane * LANE - S.x) * Math.min(1, dt * 16);
    S.land = Math.max(0,S.land-dt);
    if (S.y > 0) {
      S.vy -= GRAV * dt * (S.fast ? 2.6 : 1); S.y += S.vy * dt;
      if (S.y <= 0) {
        S.land = .16; S.y = 0; S.vy = 0; S.fast = false; dust(S.x, 0.3, 5);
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
    if (o.kind === 'smallPotato' && o.z < 55 && S.mode === 'play') {
      const travel = 10 * dt;
      o.z -= travel;
      o.roll = (o.roll || 0) + travel / .71;
      if (Math.random() < dt * 12) dust(o.x, o.z + .5, 1);
    }
    if (o.kind === 'squash') {
      // Keep the jump centred on the crossing even if the runner slows down.
      const eta = o.z / S.speed;
      o.lift = 2.5 * Math.max(0, 1 - (eta / .48) ** 2);
      o.crouch = Math.max(0, 1 - Math.abs(eta - .53) / .13);
      if (eta <= -.48 && !o.landed) { o.landed = true; dust(o.x, o.z, 6); }
    }
    if (o.kind === 'pumpkin' && o.z < 70 && S.mode !== 'dying') {
      if (!o.woke) { o.woke = true; beep(95, 55, 0.55, 'sawtooth', 0.06); }
      o.z -= 14 * dt; o.roll -= dt * 9;
      if (Math.random() < dt * 22) dust(o.x, o.z + 0.6, 1);
    }
    if (isShot(o.kind)) {
      o.z -= 16 * dt;
      o.y = .75 + Math.max(0, o.y - .75 - dt * 6.5);
    }
    if (o.puff > 0) o.puff -= dt;
    if (shooters.has(o.kind) && S.mode === 'play' && o.z < 60 && o.z > 10 && o.shots < 2 && S.t >= o.nextShot) {
      const lane = Math.round(o.x / LANE);
      const blocked = objs.some((q) => OBST.has(q.kind) && q !== o && Math.round(q.x / LANE) === lane && q.z > -1 && q.z < o.z);
      if (!blocked) {
        o.shots++; o.nextShot = S.t + 0.7; o.puff = 0.25;
        const y = o.kind === 'anor' ? .75 : o.kind === 'snow' ? 2.28 : 2.34;
        const z = o.z - (o.kind === 'anor' ? 1 : 1.2);
        shots.push({ kind: projectiles[o.kind], source: o.kind, x: o.x, y, z, pz: z, v: Math.random() });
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
    if (o.kind === 'cherry' && o.z < .9) {
      o.gone = true;
      burst(o.x, .65, o.z, ['#ff2945','#ffba28','#fff89b'], 36);
      beep(180, 38, .25, 'sawtooth');
      if (dx < 1.45 && S.y < 1.45) hit(o);
      continue;
    }
    if (o.kind === 'coin' || o.kind === 'brain' || o.kind === 'magnet' || o.kind === 'shield') {
      if ((o.kind === 'coin' || o.kind === 'brain') && S.magnet > 0 && o.z < 24 && o.z > -1) {
        const k = Math.min(1, dt * 10); o.x += (S.x - o.x) * k; o.y += (S.y + 1.3 - o.y) * k;
      }
      if (o.z < 1.3 && o.pz > -1.3 && dx < 1.4 && Math.abs(o.y - (S.y + 1.3)) < 1.9) collect(o);
    } else if (o.z < 0.9 && o.pz > -0.9 && dx < (isShot(o.kind) ? 0.95 : o.kind === 'tarvuz' ? 1.4 : 1.25)) {
      const sliding = S.slide > 0;
      const k = o.kind;
      if (k === 'iceShot' && S.y < 1.1 && !S.shield && S.inv <= 0) {
        o.gone = true; S.freeze = 2;
        burst(S.x, 1, 0, ['#75edff','#ffffff'], 18);
        continue;
      }
      if (k === 'smallPotato' ? S.y < 1.55 : k === 'thorn' ? S.y < 1.15 : k === 'pumpkin' ? S.y < 1.5 : k === 'tarvuz' ? S.y < 1.45 : isShot(k) ? S.y < 1.1
        : (k === 'arch' || k === 'squash') ? !sliding || S.y > 0.3 : true) hit(o);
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
  const power = [S.freeze ? `Ice ❄ ${Math.ceil(S.freeze)}` : '', S.magnet > 0 ? `Magnet ${Math.ceil(S.magnet)}` : '', S.shield ? 'Shield' : ''].filter(Boolean).join(' · ');
  // tutorial prompt: first "it is coming", then the action exactly when pressing the key works
  let hint = '', now = false, nearest = null;
  if (S.tutorial && S.mode === 'play') for (const o of objs) if (o.hint && o.z > S.speed * 0.06 && o.z < S.speed * 1.9 && (!nearest || o.z < nearest.z)) nearest = o;
  if (nearest) { now = nearest.kind === 'nut' || nearest.z < (S.speed + (nearest.kind === 'smallPotato' ? 10 : 0)) * .44; hint = now ? HINTS[nearest.kind] : READY[nearest.kind]; }
  const key = `${m}|${S.brains}|${S.coins}|${power}|${hint}`;
  if (key === hudCache) return;
  hudCache = key;
  $('hudDist').textContent = `${m} m`;
  $('hudCoins').textContent = '◉ '+S.coins;
  $('hudBrains').textContent = S.brains;
  $('hudPower').textContent = power; $('hudPower').classList.toggle('hidden', !power);
  $('hint').textContent = hint; $('hint').classList.toggle('hidden', !hint); $('hint').classList.toggle('now', now);
}

function start() {
  if (!DEBUG && S.mode === 'menu' && $('btnStart').disabled) return;
  document.activeElement?.blur();
  reset();
  S.mode = 'play';
  music.currentTime = 0;
  syncMusic();
  for (const id of ['menu', 'over', 'pause']) $(id).classList.add('hidden');
  $('hud').classList.remove('hidden');
  hudCache = ''; hud();
  beep(330, 660, 0.2, 'triangle', 0.06);
}

function gameOver() {
  S.mode = 'over';
  $('hud').classList.add('hidden');
  syncMusic();
  const m = S.final;
  const record = m > store.best;
  const paceBefore = S.pace;
  if (record) {
    store.best = m;
    store.bestCourse = S.world.id;
  }
  const had = unlocked();
  store.brains += S.brains;
  store.coins += S.coins;
  const got = unlocked();
  if (got > had) store.skin = got - 1;
  applySkin();
  store.runs = [...store.runs, m].slice(-8);
  if (S.cause) store.deaths[S.cause] = (store.deaths[S.cause] || 0) + 1;
  writeStore();

  if (record) publishBest().catch(() => {});

  $('hint').classList.add('hidden');
  $('overCause').textContent = CAUSE[S.cause] || 'Run ended';
  $('overTitle').textContent = record ? 'New Record!' : 'Game Over';
  $('overDist').textContent = `${m} m`;
  $('overCoins').textContent = '+'+S.coins;
  $('overBrains').textContent = S.brains;
  $('overBest').textContent = `${store.best} m`;
  $('overBest').classList.toggle('record', record);
  const weak = weakKind();
  let tip = TIPS[S.cause] || 'Follow trails of brains to unlock new shirts.';
  if (weak && weak !== S.cause) tip += ` Watch out for ${NAMES[weak]} too. It ended ${store.deaths[weak]} of your runs.`;
  else if (weak) tip += ` This obstacle has ended ${store.deaths[weak]} of your runs. You’ll see it more often for practice.`;
  $('overTip').textContent = tip;
  const paceNext = paceFor();
  $('overPace').textContent = paceNext > paceBefore ? 'Great run! Your next run will be faster.'
    : paceNext < paceBefore ? 'Your next run will start a little slower.' : '';
  const next = SKINS[got];
  $('overUnlock').textContent = got > had ? `You unlocked the ${SKINS[got - 1].name.toLowerCase()} shirt!`
    : next ? `${store.brains} total brains · ${next.need - store.brains} more for the ${next.name.toLowerCase()} shirt.` : `${store.brains} total brains · All shirts unlocked!`;
  $('overUnlock').classList.toggle('gold', got > had);
  syncMenu();
  $('over').classList.remove('hidden');
  S.overAt = performance.now();
}

function setPause(on) {
  if (on && S.mode === 'play') { S.mode = 'pause'; $('pause').classList.remove('hidden'); } else if (!on && S.mode === 'pause') { S.mode = 'play'; $('pause').classList.add('hidden'); last = performance.now(); }
  if (S.mode === 'pause' || S.mode === 'play') $('hud').classList.toggle('hidden',S.mode === 'pause');
  syncMusic();
}

function syncSound() {
  const button = $('btnSound');
  button.classList.toggle('off', !store.sound);
  button.setAttribute('aria-pressed', String(store.sound));
  syncMusic();
}
const panel = $('panel'), content = $('content');
function openPanel(title) {
  delete panel.dataset.kind;
  $('panelTitle').textContent = title;
  content.replaceChildren();
  if (!panel.open) panel.showModal();
}
function line(text, tag='p') {
  const el = document.createElement(tag);
  el.textContent = text;
  content.append(el);
  return el;
}
function option(text, click, selected=false) {
  const button = line(text,'button');
  button.onclick = click;
  if (selected) button.setAttribute('aria-pressed','true');
  return button;
}
$('close').onclick = () => panel.close();
$('settings').onclick = () => {
  openPanel('Controls');
  line('Switch lanes with ← → or A / D. Jump with ↑ or Space. Slide with ↓ or S. Press P to pause.');
  line('On a touch screen, swipe in the direction you want to move.');
  option(store.sound ? 'Sound on' : 'Sound off', () => {
    $('btnSound').click();
    $('settings').click();
  });
};
function syncMenu() {
  const c = CH();
  $('btnChar').textContent = c.name;
  syncRunnerPreview();
  $('menuBest').textContent = 'Best  ·  '+store.best+' m';
  $('balance').textContent = '◉ '+store.coins+' coins';
  $('map').textContent = 'Map  ·  '+S.world.name;
}
function syncRunnerPreview() {
  if (renderFailure) {
    $('charInfo').textContent = 'Graphics paused · ' + renderFailure;
    $('btnStart').disabled = true;
    return;
  }
  const status = view ? view.runnerState?.() || 'ready' : 'loading';
  const loading = status === 'loading';
  const label = loading ? 'Preparing 3D runner…' : status === 'fallback' ? 'Basic model · 3D file unavailable' : CH().about;
  if ($('charInfo').textContent !== label) $('charInfo').textContent = label;
  if ($('btnStart').disabled !== loading) $('btnStart').disabled = loading;
}
function cycleMap(delta) {
  store.world = worlds[(worlds.indexOf(S.world) + delta + worlds.length) % worlds.length].id;
  writeStore();
  reset();
  syncMenu();
}
$('prevMap').onclick = () => cycleMap(-1);
$('nextMap').onclick = $('map').onclick = () => cycleMap(1);
function shop() {
  openPanel('Shop');
  line('◉ '+store.coins+' coins   ·   '+store.brains+' brains');
  function item(entry, key) {
    const free = store.brains >= entry.need;
    const owned = free || store.owned.includes(entry.id);
    const active = store.skin === key;
    const price = entry.price ? '◉ '+entry.price : entry.need+' brains';
    const label = active ? 'Equipped' : owned ? 'Equip' : price;
    const button = option(entry.name+'   ·   '+label, () => {
      if (!owned) {
        if (store.coins < entry.price || !entry.price) return;
        store.coins -= entry.price;
        store.owned.push(entry.id);
      }
      store.skin = key;
      applySkin();
      writeStore(); syncMenu(); shop();
    }, active);
    button.disabled = !owned && (!entry.price || store.coins < entry.price);
    if (entry.a) button.style.borderLeft = '10px solid '+entry.a;
  }
  line('Runners','h3');
  for (const c of CHARS) {
    const active = CH() === c;
    option(c.name+'   ·   '+(active ? 'Equipped' : 'Equip'), () => {
      selectRunner(c);
      shop();
    }, active);
  }
  line('Shirts','h3');
  SKINS.forEach((skin,i) => item(skin,i));
  EXTRAS.forEach(skin => item(skin,skin.id));
}
$('shop').onclick = shop;
async function publishBest(name) {
  const data = globalThis.Telegram?.WebApp?.initData;
  if (DEBUG || !data || store.best < 1) return null;
  return saveOnlineScore({data, meters:store.best, course:store.bestCourse || 'legacy', name});
}

$('ranks').onclick = async () => {
  openPanel('Leaderboard');
  panel.dataset.kind = 'leaderboard';
  const count = line('');
  count.className = 'player-count';
  count.hidden = true;
  const status = line('Loading player scores…');
  status.setAttribute('role','status');
  if (store.best) line('Your best on this device · '+store.best+' m');
  if (globalThis.Telegram?.WebApp?.initData) line('Your Telegram first name appears on the public leaderboard. You can choose a nickname.');
  else {
    const link = line('Play in Telegram to join the rankings ↗','a');
    link.href = 'https://t.me/ZombieRunArcadeBot?startapp';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  let player;
  let leaderboard;
  try {
    player = await publishBest().catch(error => {
      status.textContent = error.message;
      return null;
    });
    leaderboard = await communityScores();
  } catch {
    status.textContent = 'Player scores are unavailable. Please try again.';
    return;
  }
  if (!status.isConnected) return;
  const {scores,playerCount} = leaderboard;
  if (Number.isSafeInteger(playerCount) && playerCount >= 0) {
    count.textContent = playerCount.toLocaleString('en-US') + (playerCount === 1 ? ' ranked player' : ' ranked players');
    count.hidden = false;
  }
  if (!scores.length) {
    status.textContent = 'No ranked runs yet. Finish a run in Telegram to join.';
    return;
  }
  if (status.textContent === 'Loading player scores…') status.remove();
  if (player) {
    const standing = line('#'+player.rank+' · ');
    standing.className = 'my-rank';
    const playerName = document.createElement('bdi');
    playerName.textContent = player.name;
    standing.append(playerName,' · '+player.meters+' m');
    const details = line('','details');
    const label = document.createElement('summary');
    label.textContent = 'Change public nickname';
    const form = document.createElement('form');
    const input = document.createElement('input');
    if (/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,19}$/u.test(player.name)) input.value = player.name;
    else input.placeholder = 'Enter a nickname';
    input.maxLength = 20;
    input.required = true;
    input.setAttribute('aria-label','Public nickname');
    const button = document.createElement('button');
    button.textContent = 'Save';
    const message = document.createElement('p');
    message.setAttribute('role','status');
    form.append(input,button,message);
    details.append(label,form);
    form.onsubmit = async event => {
      event.preventDefault();
      button.disabled = true;
      try {
        await publishBest(input.value.trim());
        if (details.isConnected && panel.open) $('ranks').click();
      } catch (error) {
        message.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
  }
  const list = line('','ol');
  list.className = 'score-list';
  for (const entry of scores) {
    const row = document.createElement('li');
    const rank = document.createElement('span');
    const runner = document.createElement('span');
    const runnerName = document.createElement('bdi');
    const course = document.createElement('small');
    const distance = document.createElement('strong');
    rank.textContent = entry.rank;
    runnerName.textContent = entry.name;
    course.textContent = entry.course;
    distance.textContent = entry.meters+' m';
    runner.append(runnerName,course);
    row.append(rank,runner,distance);
    if (entry.id === player?.id) row.classList.add('my-score');
    list.append(row);
  }
};
function selectRunner(runner) {
  store.char = runner.id;
  view?.prepareRunner?.(runner.id);
  writeStore();
  syncMenu();
}
function cycleRunner(delta) {
  selectRunner(CHARS[(CHARS.indexOf(CH()) + delta + CHARS.length) % CHARS.length]);
}
$('prev').onclick = () => cycleRunner(-1);
$('next').onclick = $('btnChar').onclick = () => cycleRunner(1);
$('quit').onclick = () => {
  S.final = Math.floor(S.dist/3);
  $('pause').classList.add('hidden');
  gameOver();
};

// ---------- input ----------
const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'jump', w: 'jump', ' ': 'jump', ArrowDown: 'slide', s: 'slide' };
addEventListener('keydown', (e) => {
  if (panel.open) return;
  if (S.mode === 'menu' && ['ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    const delta = e.key === 'ArrowLeft' ? -1 : 1;
    if ($('mapPicker').contains(document.activeElement)) cycleMap(delta);
    else cycleRunner(delta);
    return;
  }
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (KEYS[k]) e.preventDefault();
  if (e.repeat) return;
  if ((k === 'Enter' || k === ' ') && document.activeElement?.tagName === 'BUTTON') return;
  if (k === 'Escape' || k === 'p') { setPause(S.mode === 'play'); return; }
  if ((k === 'Enter' || k === ' ') && (S.mode === 'menu' || (S.mode === 'over' && performance.now() - S.overAt > 450))) { start(); return; }
  if (KEYS[k]) act(KEYS[k]);
});

let swipe = null;
cv.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || S.mode !== 'play') return;
  cv.setPointerCapture(e.pointerId);
  swipe = { id:e.pointerId, x:e.clientX, y:e.clientY, used:false };
});
cv.addEventListener('pointermove', (e) => {
  if (!swipe || swipe.id !== e.pointerId || swipe.used) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
  swipe.used = true;
  act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'slide' : 'jump');
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) {
  cv.addEventListener(type, e => { if (swipe?.id === e.pointerId) swipe = null; });
}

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
// if the graphics card drops the 3D view, stop the run instead of playing blind
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setPause(true); });
cv.addEventListener('webglcontextrestored', () => location.reload());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !DEBUG) setPause(true);
  else syncMusic();
});
addEventListener('resize', resize);

// ---------- loop ----------
const STEP = 1 / 120;
let last = performance.now(), acc = 0;
function paintFrame(now) {
  try {
    acc += Math.min(0.05, (now - last) / 1000); last = now;
    while (acc >= STEP) { acc -= STEP; update(STEP); }
    draw();
    renderFailure = null;
  } catch (error) {
    if (!renderFailure) console.error('Game rendering paused',error);
    renderFailure = (error.message || error.name || 'Render error').slice(0,105);
  }
  if (S.mode === 'menu') syncRunnerPreview();
  try {
    telegram?.setState(S.mode, panel.open);
  } catch (error) {
    console.warn('Telegram host buttons unavailable',error);
    telegram = null;
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  paintFrame(now);
}

applySkin(); reset(); syncSound(); syncMenu();
try {
  view = createRenderer(cv, { S, LANE, NEAR, objs: () => objs, parts: () => parts, charId: () => CH().id, shirt: () => [SHIRT, SHIRT_D], onRunnerChange: syncRunnerPreview });
} catch (err) {
  // no WebGL here: use the flat version of the game
  console.warn('3D is not available, opening the 2D version', err);
  globalThis.Telegram?.WebApp?.ready();
  location.replace('2d.html' + location.search);
}
if (view) {
  resize();
  paintFrame(performance.now());
  requestAnimationFrame(frame);
  try {
    telegram = connectTelegram({
      resize,
      pause: () => setPause(true),
      back() {
        if (panel.open) panel.close();
        else if (S.mode === 'play') setPause(true);
        else if (S.mode === 'pause') setPause(false);
        else if (S.mode === 'over') $('btnMenu').click();
      },
    });
  } catch (error) {
    console.warn('Telegram host controls unavailable', error);
    globalThis.Telegram?.WebApp?.ready?.();
  }
  publishBest().catch(() => {});
}

if (DEBUG) {
  window.__dbg = { S, store, act, start, tick: update, get view() { return view; }, get objs() { return objs; }, step(sec) { for (let i = 0; i < sec * 120; i++) update(STEP); draw(); } };
}
