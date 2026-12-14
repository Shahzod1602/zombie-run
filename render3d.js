import { landmarks } from './worlds.js';
import { gardenRoad, makeGardenBackdrop } from './garden.js';
import { loadRunner, loadAthlete } from './runner.js';
import { plantModels } from './plants.js';
// Three.js drawing for Zombi Yugur. The game logic lives in game3d.js and is shared with the 2D version;
// this file only turns its state into a 3D scene.
// Game world: +x is right, +y is up, +z is ahead of the runner. Three.js looks down -z, so a world
// point (x, y, z) is placed at (x, y, -z) and the camera sits behind the runner at +z.
import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

export function createRenderer(canvas, game) {
  const { S, LANE, NEAR } = game;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

  const runners = new Map();
  const runnerStates = new Map();
  function prepareRunner(id) {
    if (runnerStates.has(id)) return;
    runnerStates.set(id,'loading');
    const timeout = setTimeout(() => {
      runnerStates.set(id,'fallback');
      game.onRunnerChange?.();
    },7000);
    const load = id === 'athlete' ? loadAthlete() : loadRunner(id);
    load.then(model => {
      runners.set(id,model);
      P.root.add(model.root);
      runnerStates.set(id,'ready');
      game.onRunnerChange?.();
    }).catch(error => {
      runnerStates.set(id,'fallback');
      console.warn('Using fallback runner',error);
      game.onRunnerChange?.();
    }).finally(() => clearTimeout(timeout));
  }
  // Start on the selected character before requesting the plant textures.
  prepareRunner(game.charId());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.3, 900);
  scene.fog = new THREE.Fog('#4a3a8a', 70, 235);
  scene.background = skyTexture(S.world.sky);

  const hemisphere = new THREE.HemisphereLight('#9d8ce0', '#1d3b2c', 1.7);
  scene.add(hemisphere);
  const moonLight = new THREE.DirectionalLight('#d8deff', 1.5);
  moonLight.position.set(6, 14, 10);
  scene.add(moonLight);
  scene.add(new THREE.AmbientLight('#4a3d8a', 0.6));
  const gardenRim = new THREE.DirectionalLight('#8bddeb', .58);
  gardenRim.position.set(-8, 7, -12);
  scene.add(gardenRim);

  // ---------- shared geometry and materials ----------
  const grad = new THREE.DataTexture(new Uint8Array([90, 175, 255]), 3, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  const mats = new Map();
  const toon = (color, extra = {}) => cached(mats, 't' + color + JSON.stringify(extra), () => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra }));
  const flat = (color, extra = {}) => cached(mats, 'b' + color + JSON.stringify(extra), () => new THREE.MeshBasicMaterial({ color, ...extra }));
  const geos = new Map();
  const G = (key, make) => cached(geos, key, make);
  const SPH = G('sph', () => new THREE.SphereGeometry(1, 22, 16));
  const SPH_LO = G('sphlo', () => new THREE.SphereGeometry(1, 10, 8));
  const CYL = G('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 16));
  const CONE = G('cone', () => new THREE.ConeGeometry(1, 1, 12));
  const BOX = G('box', () => new THREE.BoxGeometry(1, 1, 1));
  const capsule = (r, len) => G(`cap${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14));

  function mesh(geo, mat, pos = [0, 0, 0], scl = [1, 1, 1], rot = null) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(...(typeof scl === 'number' ? [scl, scl, scl] : scl));
    if (rot) m.rotation.set(...rot);
    return m;
  }
  const group = (...kids) => { const g = new THREE.Group(); kids.forEach((k) => g.add(k)); return g; };

  // soft round textures for glows and shadows
  const glowTex = radialTexture([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
  const shadowTex = radialTexture([[0, 'rgba(0,0,0,0.75)'], [0.6, 'rgba(0,0,0,0.35)'], [1, 'rgba(0,0,0,0)']]);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 });
  const maxDecoShadows = 96;
  const decoShadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2),shadowMat,maxDecoShadows);
  decoShadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  decoShadows.count = 0;
  decoShadows.frustumCulled = false;
  decoShadows.renderOrder = -1;
  const shadowTransform = new THREE.Object3D();
  shadowTransform.rotation.x = -Math.PI/2;
  scene.add(decoShadows);
  const glowMats = new Map();
  const glowMat = (color, opacity) => cached(glowMats, color + opacity, () => new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  function shadow(r) {
    const m = mesh(G('circle', () => new THREE.CircleGeometry(1, 24)), shadowMat, [0, 0.03, 0], [r, r * 0.7, 1], [-Math.PI / 2, 0, 0]);
    m.renderOrder = -1;
    return m;
  }
  function glow(color, size, opacity, pos) {
    const s = new THREE.Sprite(glowMat(color, opacity));
    s.scale.set(size, size, 1);
    s.position.set(...pos);
    return s;
  }
  // angry plant eyes looking at the camera (+z)
  function eyes(parent, y, z, gap, r, col = '#ffe75e') {
    for (const d of [-1, 1]) {
      parent.add(mesh(SPH, flat(col), [d * gap, y, z], [r, r * 0.86, r * 0.55]));
      parent.add(mesh(SPH_LO, flat('#1a1230'), [d * gap * 0.88, y - r * 0.12, z + r * 0.42], [r * 0.42, r * 0.42, r * 0.25]));
      parent.add(mesh(BOX, flat('#1a1230'), [d * gap, y + r * 1.02, z + r * 0.3], [r * 2.3, r * 0.42, r * 0.35], [0, 0, d * 0.45]));
    }
  }
  // a cone pointing from the centre outwards along dir
  const UP = new THREE.Vector3(0, 1, 0);
  function spike(mat, center, dir, dist, r, len) {
    const m = mesh(CONE, mat, [0, 0, 0], [r, len, r]);
    m.quaternion.setFromUnitVectors(UP, dir);
    m.position.copy(center).addScaledVector(dir, dist + len * 0.4);
    return m;
  }

  // ---------- builders: each returns a Group standing on the ground, front towards +z ----------
  const BUILD = {
    ...plantModels(shadow, glow),
    arch() {
      const g = group();
      const post = toon('#2f6b3c'), bar = toon('#2a8a4a'), bar2 = toon('#37a35a');
      for (const d of [-1, 1]) {
        g.add(shadow(0.5).translateX(d * 1.38));
        const curve = new THREE.CatmullRomCurve3([[d * 1.4, 0, 0], [d * 1.7, 1.2, 0], [d * 1.08, 2.3, 0], [d * 1.32, 3.5, 0]].map((p) => new THREE.Vector3(...p)));
        g.add(new THREE.Mesh(G('vinepost' + d, () => new THREE.TubeGeometry(curve, 20, 0.19, 8)), post));
      }
      g.add(mesh(capsule(0.4, 3.0), bar, [0, 3.62, 0], 1, [0, 0, Math.PI / 2]));
      for (let i = 0; i < 6; i++) g.add(mesh(SPH_LO, i % 2 ? bar2 : bar, [-1.5 + i * 0.6, 3.68, 0.05], 0.34));
      const vines = [];
      for (let i = 0; i < 9; i++) {
        const len = 1.2 + ((i * 37) % 5) * 0.11;
        const pivot = group(
          mesh(CYL, toon(i % 2 ? '#49b36b' : '#3a9a5a'), [0, -len / 2, 0], [0.07, len, 0.07]),
          mesh(SPH_LO, toon('#ffb238'), [0, -len, 0], 0.14),
        );
        pivot.position.set(-1.2 + i * 0.3, 3.3, 0.15 + (i % 3) * 0.1);
        g.add(pivot); vines.push(pivot);
      }
      for (const [fx, fy] of [[-1.25, 3.98], [0.2, 4.04], [1.3, 3.95]]) {
        g.add(mesh(SPH_LO, toon('#c77dff'), [fx, fy, 0.3], 0.17), mesh(SPH_LO, flat('#ffe75e'), [fx, fy, 0.44], 0.07));
      }
      eyes(g, 3.62, 0.36, 0.42, 0.15);
      g.userData.vines = vines;
      return g;
    },

    cactus() {
      const g = group(shadow(1.5));
      const c = toon('#2aa58a');
      g.add(mesh(capsule(0.62, 2.4), c, [0, 1.84, 0]));
      g.add(mesh(capsule(0.27, 0.5), c, [-0.82, 1.32, 0], 1, [0, 0, Math.PI / 2]), mesh(capsule(0.27, 0.75), c, [-1.05, 1.85, 0]));
      g.add(mesh(capsule(0.27, 0.45), c, [0.8, 1.75, 0], 1, [0, 0, Math.PI / 2]), mesh(capsule(0.27, 0.95), c, [1.03, 2.38, 0]));
      const spine = flat('#f4f0ff');
      for (let i = 0; i < 7; i++) for (const d of [-1, 1]) g.add(mesh(BOX, spine, [d * 0.6, 0.55 + i * 0.45, 0.25], [0.2, 0.04, 0.04], [0, 0, d * 0.3]));
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.add(mesh(SPH_LO, toon('#ff6fb1'), [Math.cos(a) * 0.2, 3.72, Math.sin(a) * 0.2], 0.17)); }
      g.add(mesh(SPH_LO, flat('#ffe75e'), [0, 3.78, 0], 0.12));
      eyes(g, 2.55, 0.56, 0.27, 0.16, '#fffbe6');
      g.add(mesh(SPH_LO, flat('#12382f'), [0, 1.85, 0.6], [0.28, 0.14, 0.05]));
      return g;
    },

    pumpkin() {
      const g = group(shadow(1.05));
      const inner = new THREE.Group();
      inner.position.y = 0.95;
      inner.add(mesh(SPH, toon('#f08a24'), [0, 0, 0], [0.98, 0.9, 0.98]));
      for (const d of [-1, 1]) inner.add(mesh(SPH, toon('#e0741a'), [d * 0.5, 0, 0], [0.5, 0.86, 0.84]));
      inner.add(mesh(SPH, toon('#f79a3a'), [0, 0, 0.12], [0.4, 0.9, 0.9]));
      inner.add(mesh(CYL, toon('#3a8a4a'), [0, 0.95, 0], [0.12, 0.32, 0.12]));
      const face = flat('#ffe75e');
      for (const d of [-1, 1]) inner.add(mesh(G('tri', () => triangle()), face, [d * 0.36, 0.2, 0.93], [0.3, 0.26, 1], [0, 0, d * 0.3]));
      inner.add(mesh(G('grin', () => grin()), face, [0, -0.32, 0.92], [0.6, 0.36, 1]));
      g.add(inner);
      g.userData.inner = inner;
      return g;
    },

    anor() {
      const g = group(shadow(1.3));
      const body = new THREE.Group();
      body.position.y = 1.2;
      body.add(mesh(SPH, toon('#c4243f'), [0, 0, 0], [1.1, 1.04, 1.1]));
      body.add(mesh(SPH_LO, flat('#ff9aac', { transparent: true, opacity: 0.55 }), [-0.42, 0.45, 0.82], [0.26, 0.18, 0.1]));
      body.add(mesh(CYL, toon('#a81c35'), [0, 1.02, 0], [0.32, 0.22, 0.32]));
      const gold = toon('#e0aa4a');
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU, dir = new THREE.Vector3(Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45).normalize();
        body.add(spike(gold, new THREE.Vector3(0, 1.08, 0), dir, 0.18, 0.13, 0.46));
      }
      eyes(body, 0.08, 1.0, 0.38, 0.21);
      body.add(mesh(SPH_LO, flat('#4a0d1c'), [0, -0.42, 1.02], [0.2, 0.13, 0.08]));
      g.add(body);
      for (let i = 0; i < 4; i++) {
        const a = -0.9 + i * 0.6;
        g.add(mesh(SPH, toon('#3a9a5a'), [Math.sin(a) * 1.0, 0.12, Math.cos(a) * 0.95], [0.5, 0.12, 0.28], [0, a, 0]));
      }
      g.userData.body = body;
      return g;
    },

    seed() {
      const g = new THREE.Group();
      const inner = group(mesh(SPH, toon('#e0294d'), [0, 0, 0], [0.32, 0.24, 0.24]), mesh(SPH_LO, flat('#ffffff'), [-0.1, 0.08, 0.18], 0.06));
      g.add(inner, glow('#ff6f8e', 1.3, 0.55, [0, 0, 0]));
      g.userData.inner = inner;
      return g;
    },

    tarvuz() {
      const g = group(shadow(1.35));
      const inner = new THREE.Group();
      inner.position.y = 1.15;
      inner.add(new THREE.Mesh(SPH, new THREE.MeshToonMaterial({ map: G('stripes', stripeTexture), gradientMap: grad })).translateY(0));
      inner.children[0].scale.setScalar(1.15);
      inner.add(mesh(CYL, toon('#6a4220'), [0, 1.22, 0], [0.09, 0.3, 0.09], [0, 0, 0.3]));
      eyes(inner, 0.22, 1.02, 0.4, 0.2);
      inner.add(mesh(G('grin', () => grin()), flat('#f4ead0'), [0, -0.3, 1.1], [0.7, 0.4, 1]));
      g.add(inner);
      g.userData.inner = inner;
      return g;
    },

    coin() {
      const inner = group(
        mesh(CYL, flat('#ffa51d'), [0,0,0], [.44,.13,.44], [Math.PI/2,0,0]),
        mesh(CYL, flat('#ffe35a'), [0,0,0], [.36,.15,.36], [Math.PI/2,0,0]),
        mesh(BOX, flat('#ed8c0c'), [0,0,0], [.18,.32,.17], [0,0,.38])
      );
      const root = group(inner,glow('#ffdc40',1.7,.45,[0,0,0]));
      root.userData.inner=inner;
      return root;
    },
    brain() {
      const g = new THREE.Group();
      const inner = group(
        mesh(SPH, new THREE.MeshToonMaterial({ map: G('brainTex', brainTexture), gradientMap: grad }), [0, 0, 0], [0.46, 0.4, 0.42]),
      );
      g.add(inner, glow('#ff8fc7', 1.6, 0.35, [0, 0, 0]));
      g.userData.inner = inner;
      return g;
    },

    magnet() {
      const inner = group(
        mesh(G('halfTorus', () => new THREE.TorusGeometry(0.36, 0.13, 10, 20, Math.PI)), toon('#ff5252'), [0, 0, 0]),
        mesh(CYL, toon('#ff5252'), [-0.36, -0.2, 0], [0.13, 0.4, 0.13]), mesh(CYL, toon('#ff5252'), [0.36, -0.2, 0], [0.13, 0.4, 0.13]),
        mesh(CYL, toon('#f4f0ff'), [-0.36, -0.47, 0], [0.135, 0.16, 0.135]), mesh(CYL, toon('#f4f0ff'), [0.36, -0.47, 0], [0.135, 0.16, 0.135]),
      );
      return powerShell(inner, '#ff6b6b');
    },

    shield() {
      const inner = group(mesh(G('octa', () => new THREE.OctahedronGeometry(0.5)), toon('#2bb3d6'), [0, 0, 0], [1, 1.2, 0.6]));
      return powerShell(inner, '#7fe9ff');
    },

    lamp() {
      const g = group(
        mesh(CYL, toon('#221b45'), [0, 2.05, 0], [0.09, 4.1, 0.09]),
        mesh(BOX, toon('#221b45'), [0, 4.15, 0], [0.6, 0.12, 0.6]),
        mesh(BOX, flat('#ffe58a'), [0, 4.55, 0], [0.48, 0.62, 0.48]),
        mesh(BOX, toon('#221b45'), [0, 4.92, 0], [0.62, 0.12, 0.62]),
        glow('#ffd866', 5.5, 0.32, [0, 4.55, 0]),
      );
      const pool = mesh(G('circle', () => new THREE.CircleGeometry(1, 24)), new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffd866', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }), [0, 0.04, 0], [2.8, 2.8, 1], [-Math.PI / 2, 0, 0]);
      g.add(pool);
      return g;
    },

    gardenLamp() {
      const metal = toon('#152c39');
      const warm = flat('#fff0ad');
      const hood = G('gardenLampRoof', () => new THREE.ConeGeometry(0.53, 0.42, 4));
      const halo = glow('#ffce6d',3.5,.54,[0,3.24,0]);
      const poolMaterial = flat('#ffc376', {
        transparent:true, opacity:.27, depthWrite:false, blending:THREE.AdditiveBlending,
      });
      poolMaterial.map = glowTex;
      const pool = mesh(G('circle', () => new THREE.CircleGeometry(1,24)),poolMaterial,[0,.07,0],[4.8,7,1],[-Math.PI/2,0,0]);
      const lamp = group(
        mesh(CYL,metal,[0,1.46,0],[.085,2.85,.085]),
        mesh(CYL,metal,[0,.19,0],[.23,.38,.23]),
        mesh(BOX,metal,[0,2.87,0],[.58,.12,.58]),
        mesh(BOX,warm,[0,3.22,0],[.42,.62,.42]),
        mesh(hood,metal,[0,3.71,0],1,[0,Math.PI/4,0]),
        halo,pool,
      );
      for (const x of [-.22,.22]) for (const z of [-.22,.22]) {
        lamp.add(mesh(BOX,metal,[x,3.23,z],[.052,.74,.052]));
      }
      lamp.userData.halo = halo;
      lamp.userData.pool = pool;
      return lamp;
    },

    dayPlanter() {
      const clay = toon('#b57951');
      const foliage = toon('#477f47');
      const pot = group(mesh(CYL,clay,[0,.42,0],[.54,.84,.54]),mesh(CYL,clay,[0,.81,0],[.65,.15,.65]));
      for (const [x,z,y] of [[.31,.16,1.16],[-.31,.18,1.24],[-.15,-.28,1.48],[.21,-.22,1.33],[0,.05,1.65]]) {
        pot.add(mesh(SPH_LO,foliage,[x,.81,z],[.31,.31,.29]));
        pot.add(mesh(CYL,foliage,[x,(.82+y)/2,z],[.025,y-.82,.025]));
        pot.add(mesh(SPH_LO,flat('#ffd578'),[x,y,z],[.135,.09,.12]));
      }
      return pot;
    },

    gardenBed: () => gardenBed(false),
    dayBed: () => gardenBed(true),
    dayTree: () => gardenTree(true),
    tree: () => gardenTree(false),
    ...landmarks({mesh,group,flat,toon,BOX,CYL,CONE,SPH}),
    shroomA: () => shroom('#7fe9ff'),
    shroomB: () => shroom('#c77dff'),
  };

  function gardenBed(daylight) {
      const bed = group();
      const leaves = daylight ? [toon('#629447'),toon('#86aa4c')] : [toon('#336456'),toon('#497c58')];
      const blossom = flat(daylight ? '#f4b3aa' : '#b59cc9');
      for (let i = 0; i < 9; i++) {
        const a = i*TAU/9;
        bed.add(mesh(SPH_LO,leaves[i%2],[1.04*Math.cos(a),.30,1.35*Math.sin(a)],[.68,.38,.94],[0,a,0]));
      }
      for (const [x,y,z] of [[-.9,.84,.4],[.4,.98,.6],[1.12,.73,-.6],[-.11,1.16,-.5]]) {
        bed.add(mesh(CYL,leaves[0],[x,y/2,z],[.035,y,.035]));
        bed.add(mesh(SPH_LO,blossom,[x,y,z],[.14,.3,.14]));
      }
      return bed;
  }

  function gardenTree(daylight) {
    const leaves = toon(daylight ? '#549457' : '#143a33');
    return group(
      mesh(CYL, toon(daylight ? '#805d42' : '#302745'), [0, 1.6, 0], [0.3, 3.2, 0.3]),
      mesh(SPH, leaves, [-1.1, 3.7, 0], 1.5), mesh(SPH, leaves, [1.1, 3.9, -0.3], 1.6),
      mesh(SPH, toon(daylight ? '#73ac59' : '#1a4a3d'), [0, 4.9, 0], 1.9),
    );
  }

  function shroom(color) {
    const cap = G('cap', () => new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2));
    return group(
      mesh(CYL, toon('#e9e5ff'), [0, 0.35, 0], [0.16, 0.7, 0.16]),
      mesh(cap, flat(color), [0, 0.62, 0], [0.62, 0.5, 0.62]),
      mesh(SPH_LO, flat('#ffffff'), [-0.22, 0.95, 0.35], 0.08), mesh(SPH_LO, flat('#ffffff'), [0.2, 1.0, 0.3], 0.1),
      glow(color, 3, 0.35, [0, 0.7, 0]),
    );
  }
  function powerShell(inner, color) {
    const g = new THREE.Group();
    g.add(inner);
    g.add(mesh(SPH, flat(color, { transparent: true, opacity: 0.2, depthWrite: false }), [0, 0, 0], 0.95));
    g.add(mesh(G('ring', () => new THREE.TorusGeometry(0.95, 0.04, 6, 32)), flat('#ffffff', { transparent: true, opacity: 0.8 })));
    g.add(glow(color, 3, 0.4, [0, 0, 0]));
    g.userData.inner = inner;
    return g;
  }

  // ---------- the runner ----------
  const P = buildPlayer();
  scene.add(P.root);

  function buildPlayer() {
    const skin = toon('#a4d86c'), skinD = toon('#7fb44d'), pants = toon('#3f4d7d'), dark = toon('#241b3a');
    const shirt = new THREE.MeshToonMaterial({ color: '#e2573f', gradientMap: grad });
    const shirtD = new THREE.MeshToonMaterial({ color: '#b53f2f', gradientMap: grad });
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(shadow(0.95), body);
    const hips = [];
    for (const d of [-1, 1]) {
      const hip = group(mesh(capsule(0.25, 0.7), pants, [0, -0.55, 0]), mesh(SPH, d < 0 ? dark : skinD, [0, -1.18, -0.12], [0.3, 0.17, 0.4]));
      hip.position.set(d * 0.36, 1.32, 0);
      body.add(hip); hips.push(hip);
    }
    body.add(mesh(G('torso', () => new THREE.CylinderGeometry(0.7, 0.8, 1.15, 18)), shirt, [0, 1.85, 0]));
    body.add(mesh(G('hem', () => new THREE.CylinderGeometry(0.81, 0.81, 0.16, 18)), shirtD, [0, 1.42, 0]));
    body.add(mesh(BOX, toon('#f2c14e'), [0.3, 1.8, 0.74], [0.34, 0.32, 0.06]));
    const arms = [];
    for (const d of [-1, 1]) {
      const sh = group(
        mesh(SPH, shirt, [0, 0, 0], 0.27),
        mesh(capsule(0.17, 0.65), skin, [0, 0.55, 0]),
        mesh(SPH, skin, [0, 1.0, 0], 0.21),
      );
      sh.position.set(d * 0.8, 2.25, 0);
      body.add(sh); arms.push(sh);
    }
    body.add(mesh(CYL, skinD, [0, 2.5, 0], [0.2, 0.3, 0.2]));
    const head = new THREE.Group();
    head.position.y = 2.95;
    head.add(mesh(SPH, skin, [0, 0, 0], 0.6));
    for (const d of [-1, 1]) head.add(mesh(SPH_LO, skinD, [d * 0.6, 0, 0], [0.14, 0.2, 0.12]));
    // face looks ahead (-z); it shows in the menu and when the camera swings round
    for (const d of [-1, 1]) {
      head.add(mesh(SPH_LO, flat('#fffbe6'), [d * 0.22, 0.08, -0.52], [0.13, 0.13, 0.08]));
      head.add(mesh(SPH_LO, flat('#1a1230'), [d * 0.22, 0.06, -0.58], [0.06, 0.06, 0.04]));
    }
    head.add(mesh(BOX, toon('#5c8a3a'), [0, -0.24, -0.56], [0.5, 0.05, 0.05], [0, 0, 0.1]));
    for (let i = 0; i < 4; i++) head.add(mesh(BOX, toon('#5c8a3a'), [-0.18 + i * 0.12, -0.24, -0.57], [0.035, 0.2, 0.035]));
    body.add(head);

    const hairCol = toon('#2a2140');
    const bek = group(mesh(SPH, hairCol, [0, 0.28, 0.06], [0.62, 0.38, 0.62]));
    for (const [x, z, h, rx, rz] of [[-0.3, 0.1, 0.55, 0.3, 0.5], [0, 0.05, 0.7, 0.2, 0], [0.3, 0.1, 0.5, 0.3, -0.5], [-0.15, 0.35, 0.5, 0.8, 0.2], [0.18, 0.35, 0.5, 0.8, -0.2]]) {
      bek.add(mesh(CONE, hairCol, [x, 0.6, z], [0.17, h, 0.17], [rx, 0, rz]));
    }
    head.add(bek);

    const bubble = group(
      mesh(SPH, flat('#7fe9ff', { transparent: true, opacity: 0.16, depthWrite: false }), [0, 0, 0], 2.2),
      mesh(G('ringBig', () => new THREE.TorusGeometry(2.2, 0.05, 6, 48)), flat('#b9f5ff', { transparent: true, opacity: 0.8 })),
    );
    bubble.position.y = 1.7;
    root.add(bubble);
    return { root, body, hips, arms, bubble, shirt, shirtD, shadow: root.children[0] };
  }

  function drawPlayer() {
    const dying = S.mode === 'dying', sliding = S.slide > 0 && !dying, air = S.y > 0.05, p = S.run;
    const preview = S.mode === 'menu';
    P.root.position.set(S.x, S.y, 0);
    P.root.rotation.y = preview ? Math.PI - .24 + .1*Math.sin(S.t*1.4) : 0;
    P.root.rotation.x = air ? .085 * Math.tanh(S.vy/10) : 0;
    const compression = !air && !sliding ? .07*Math.sin(Math.PI*S.land/.16) : 0;
    P.root.scale.set(1+compression*.45,1-compression,1);
    P.root.visible = !(S.inv > 0 && Math.floor(S.t * 18) % 2);
    P.root.rotation.z = (S.x - S.lane * LANE) * .055;
    const [a, b] = game.shirt();
    P.shirt.color.set(a); P.shirtD.color.set(b);
    const id = game.charId();
    prepareRunner(id);
    P.body.visible = runnerStates.get(id) === 'fallback';
    for (const [key, runner] of runners) {
      runner.root.visible = key === id;
      if (runner.root.visible) runner.pose(S, a);
    }

    P.body.rotation.x = sliding ? 1.25 : dying ? -Math.min(1.45, S.deadT * 6) : 0;
    P.body.position.y = sliding ? 0.3 : air || dying ? 0 : Math.abs(Math.sin(p)) * 0.12;
    P.hips.forEach((h, i) => {
      const d = i ? -1 : 1;
      h.rotation.x = sliding ? -0.25 : air ? (i ? 0.35 : -0.9) : Math.sin(p) * 0.8 * d;
    });
    P.arms.forEach((s, i) => {
      const d = i ? -1 : 1;
      s.rotation.x = sliding ? -2.6 : -1.45 + Math.sin(p) * 0.18 * d;
      s.rotation.z = d * 0.08;
    });
    P.bubble.visible = !!S.shield;
    P.bubble.scale.setScalar(1 + Math.sin(S.t * 6) * 0.03);
  }

  // ---------- the path and the garden ----------
  const ROAD_LEN = 700, PATTERN = 60;
  let roadTex = roadTexture(S.world);
  roadTex.repeat.set(1, ROAD_LEN / PATTERN);
  roadTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const road = mesh(new THREE.PlaneGeometry(9.4, ROAD_LEN), new THREE.MeshBasicMaterial({ map: roadTex, color: '#e8ffe0' }), [0, 0.02, -(ROAD_LEN / 2 - 30)], 1, [-Math.PI / 2, 0, 0]);
  scene.add(road);
  const edge=flat(S.world.edge,{name:'edge'}), ground=flat(S.world.ground,{name:'ground'}), wall=flat(S.world.wall,{name:'wall'});
  for (const d of [-1, 1]) scene.add(mesh(BOX, edge, [d * 4.85, 0.06, -(ROAD_LEN / 2 - 30)], [0.3, 0.08, ROAD_LEN]));
  scene.add(mesh(new THREE.PlaneGeometry(400, ROAD_LEN), ground, [0, 0, -(ROAD_LEN / 2 - 30)], 1, [-Math.PI / 2, 0, 0]));
  for (const d of [-1, 1]) scene.add(mesh(BOX, wall, [d * 6.3, 1.1, -(ROAD_LEN / 2 - 30)], [2.6, 2.2, ROAD_LEN]));

  // round bushes on top of the hedges, moved every frame so they scroll with the path
  const BUSHES = 56;
  const bushes = new THREE.InstancedMesh(SPH_LO, toon('#ffffff'), BUSHES * 2);
  scene.add(bushes);
  const tmp = new THREE.Object3D(), cA = new THREE.Color('#22795a'), cB = new THREE.Color('#1a6447');

  const defaultBackdrop = backdrop();
  const garden = makeGardenBackdrop(canvasTex);
  scene.add(garden.root);
  let currentWorld;
  function showWorld(world) {
    if (currentWorld) {
      scene.background.dispose();
      roadTex.dispose();
      scene.background = skyTexture(world.sky);
      roadTex = roadTexture(world);
      roadTex.repeat.set(1,ROAD_LEN/PATTERN);
      roadTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      road.material.map = roadTex;
    }
    currentWorld = world;
    const isGarden = !!world.garden;
    const daylight = world.garden === 'day';
    garden.root.visible = gardenRim.visible = isGarden;
    if (isGarden) garden.setDaylight(daylight);
    defaultBackdrop.setWorld(world);
    hemisphere.color.set(daylight ? '#d1e9ff' : isGarden ? '#a8d8e8' : '#9d8ce0');
    hemisphere.groundColor.set(daylight ? '#869458' : isGarden ? '#254738' : '#1d3b2c');
    hemisphere.intensity = daylight ? 1.98 : 1.7;
    moonLight.color.set(daylight ? '#fff0c5' : '#d8deff');
    gardenRim.color.set(daylight ? '#fff6d6' : '#8bddeb');
    scene.fog.near = world.garden === 'night' ? 49 : 70;
    scene.fog.far = isGarden ? 200 : 235;
    scene.fog.color.set(world.sky[3]);
    road.material.color.set(isGarden ? '#f0ffe7' : '#e8ffe0');
    ground.color.set(world.ground);
    wall.color.set(world.wall);
    edge.color.set(world.edge);
    cA.set(world.verge);
    cB.copy(cA).multiplyScalar(.76);
  }

  // ---------- objects: one mesh per object, recycled by kind ----------
  const pools = {}, live = new Set();
  // sizes that match the collision rules in game3d.js: a jump that clears thorn (1.15), pumpkin (1.5)
  // or tarvuz (1.45) must not pass through the model, and anor (always a hit) must look too tall to jump
  const SIZE = { pumpkin: 0.8, tarvuz: 0.68, anor: 1.22 };
  // merge the still meshes of a model that share a material, so a model costs a few draw calls
  function bake(g) {
    if (g.userData.animate) return g;
    const byMat = new Map();
    for (const c of g.children) if (c.isMesh && !c.isInstancedMesh) (byMat.get(c.material) || byMat.set(c.material, []).get(c.material)).push(c);
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map((c) => { c.updateMatrix(); return c.geometry.clone().applyMatrix4(c.matrix); });
      const merged = mergeGeometries(geos);
      geos.forEach((x) => x.dispose());
      if (!merged) continue;
      list.forEach((c) => g.remove(c));
      const one = new THREE.Mesh(merged, mat);
      one.renderOrder = list[0].renderOrder;
      g.add(one);
    }
    return g;
  }
  let frame = 0;
  const keyOf = (o) => (o.kind === 'shroom' ? (o.v > 0.5 ? 'shroomA' : 'shroomB') : o.kind);
  function meshFor(o) {
    if (o.__m) return o.__m;
    const key = keyOf(o);
    const m = (pools[key] ||= []).pop() || bake(BUILD[key](o));
    m.userData.key = key;
    m.scale.setScalar(SIZE[key] || 1);
    if (o.deco && !key.endsWith('Lamp') && key !== 'lamp' && !m.userData.footprint) {
      m.position.set(0,0,0);
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      m.userData.footprint = [size.x*.51+.42,size.z*.52+.42];
    }
    if (o.kind === 'tree' || o.kind === 'dayTree' || S.world.props?.includes(o.kind)) m.scale.set(1, 0.85 + o.v * 0.55, 1);
    scene.add(m); live.add(m);
    o.__m = m; m.userData.obj = o;
    return m;
  }

  const partMeshes = [];
  function drawParts() {
    const parts = game.parts();
    while (partMeshes.length < parts.length) {
      const m = new THREE.Mesh(SPH_LO, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      scene.add(m); partMeshes.push(m);
    }
    partMeshes.forEach((m, i) => {
      const p = parts[i];
      m.visible = !!p;
      if (!p) return;
      m.position.set(p.x, p.y, -p.z);
      m.scale.setScalar(p.r);
      m.material.color.set(p.col);
      m.material.opacity = Math.min(1, p.life * 2.5);
    });
  }

  // ---------- camera ----------
  let W = 1, H = 1, camD = 9.5, camH = 5.9;
  function resize() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    // keep all three lanes on screen, also on a narrow phone
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camD = Math.max(9.5, 5.6 / (tanHalf * camera.aspect));
    camH = camD * 0.62;
    camera.updateProjectionMatrix();
  }

  function draw() {
    frame++;
    if (S.world !== currentWorld) showWorld(S.world);
    const camX = S.x * 0.5;
    const sx = S.shake > 0 ? (Math.random() - 0.5) * S.shake * 1.2 : 0, sy = S.shake > 0 ? (Math.random() - 0.5) * S.shake : 0;
    camera.position.set(camX + sx, camH + sy, camD);
    const preview = S.mode === 'menu';
    if (S.world.garden) garden.update(S.t, S.dist, preview && W > H);
    if (preview) {
      const portrait = W <= H;
      camera.position.set(0, 2.65, portrait ? 11.2 : 6.5);
      camera.lookAt(0, 1.95, 0);
      camera.setViewOffset(W,H,portrait ? 0 : -W*.21, H*(portrait ? .14 : .045), W,H);
    } else {
      if (camera.view?.enabled) camera.clearViewOffset();
      camera.lookAt(camX * 0.9, 0.9, -26);
    }

    roadTex.offset.y = (S.dist / PATTERN) % 1;
    const off = S.dist % 4;
    for (let i = 0; i < BUSHES; i++) {
      const zw = 200 - off - i * 4, k = Math.round((S.dist + zw) / 4), r = 0.78 + ((k * 7919) % 5) * 0.08;
      for (const d of [0, 1]) {
        tmp.position.set(d ? 5.55 : -5.55, 2.25, -zw);
        tmp.scale.setScalar(r);
        tmp.updateMatrix();
        bushes.setMatrixAt(i * 2 + d, tmp.matrix);
        bushes.setColorAt(i * 2 + d, k % 2 ? cA : cB);
      }
    }
    bushes.instanceMatrix.needsUpdate = true;
    bushes.instanceColor.needsUpdate = true;

    let shadowCount = 0;
    for (const o of game.objs()) {
      if (preview && (!o.deco || o.z < 9)) continue;
      const m = meshFor(o);
      m.userData.f = frame;
      m.visible = o.z > NEAR - 1;
      m.position.set(o.x, o.y || 0, -o.z);
      const u = m.userData;
      if (u.footprint && m.visible && o.z < 130 && shadowCount < maxDecoShadows) {
        const [width,depth] = u.footprint;
        shadowTransform.position.set(o.x+.44,.038,-o.z-.55);
        shadowTransform.scale.set(width,depth,1);
        shadowTransform.updateMatrix();
        decoShadows.setMatrixAt(shadowCount++,shadowTransform.matrix);
      }
      u.animate?.(o, S.t + o.v * 6);
      switch (o.kind) {
        case 'gardenLamp': {
          const shine = 3.45 + .18*Math.sin(S.t*2.3 + o.v*7);
          u.halo.scale.set(shine,shine,1);
          u.pool.position.x = -Math.sign(o.x)*3.05;
          break;
        }
        case 'arch': u.vines.forEach((v, i) => { v.rotation.z = Math.sin(S.t * 2.4 + i * 0.9 + o.v * 5) * 0.12; v.rotation.x = Math.sin(S.t * 1.7 + i) * 0.08; }); break;
        case 'pumpkin': u.inner.rotation.x = -(o.roll || 0); break;
        case 'tarvuz': u.inner.rotation.z = -(o.roll || 0); break;
        case 'anor': { const k = o.puff > 0 ? o.puff * 0.7 : 0; u.body.scale.set(1 + k, 1 - k * 0.6, 1 + k); break; }
        case 'seed': u.inner.rotation.set(S.t * 9, S.t * 7, 0); break;
        case 'coin':
        case 'brain': m.position.y += Math.sin(S.t * 5 + o.z * 0.3) * 0.12; u.inner.rotation.y = S.t * 2 + o.z * 0.1; break;
        case 'magnet': case 'shield': m.position.y += Math.sin(S.t * 4) * 0.15; u.inner.rotation.y = S.t * 2.5; break;
        default: break;
      }
    }
    decoShadows.count = shadowCount;
    decoShadows.instanceMatrix.needsUpdate = true;
    for (const m of live) {
      if (m.userData.f === frame) continue;
      scene.remove(m); live.delete(m);
      m.userData.obj.__m = null; m.userData.obj = null;
      m.scale.set(1, 1, 1);
      pools[m.userData.key].push(m);
    }
    drawPlayer();
    drawParts();
    renderer.render(scene, camera);
  }

  function backdrop() {
    const ridges = [0,1].map(layer => {
      const hills = new THREE.Shape();
      hills.moveTo(-850,-24);
      for (let x=-850; x<=850; x+=14) {
        const elevation = 25 + layer*10 + 19*Math.cos(x*.0076+layer*1.57) + 6*Math.cos(x*.027-layer);
        hills.lineTo(x,elevation);
      }
      hills.lineTo(850,-24);
      const material = new THREE.MeshBasicMaterial({fog:false});
      return mesh(new THREE.ShapeGeometry(hills),material,[0,0,-430-layer*128]);
    });
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false }));
    moon.scale.set(150, 150, 1);
    moon.position.set(99, 106, -560);
    scene.add(...ridges,moon);
    const pts = [];
    for (let i = 0; i < 260; i++) pts.push((Math.random() - 0.5) * 1800, 40 + Math.random() * 620, -600 - Math.random() * 100);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: .72 }));
    scene.add(stars);
    return {
      setWorld(world) {
        ridges.forEach((ridge,i) => {
          ridge.visible = !!world.horizon;
          if (world.horizon) ridge.material.color.set(world.horizon[i]);
          ridge.scale.y = world.id === 'snow-city' ? 2.25 : world.id === 'lava-ridge' ? 1.55 : 1;
        });
        moon.visible = world.id === 'ghost-yard';
        stars.visible = world.garden === 'night' || world.id === 'ghost-yard' || world.id === 'lava-ridge';
      },
    };
  }

  resize();
  return {
    resize, draw,
    prepareRunner,
    runnerState: () => runnerStates.get(game.charId()) || 'loading',
    stats: () => ({ children: scene.children.length, live: live.size, calls: renderer.info.render.calls, pooled: Object.values(pools).reduce((a, p) => a + p.length, 0) }),
  };
}

// ---------- helpers ----------
function cached(map, key, make) {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
}
function canvasTex(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function radialTexture(stops) {
  return canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}
function skyTexture(colors) {
  return canvasTex(16, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    [0,.45,.75,1].forEach((stop,i)=>gr.addColorStop(stop,colors[i]));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
function moonTexture() {
  return canvasTex(256, 256, (g) => {
    const halo = g.createRadialGradient(128, 128, 30, 128, 128, 128);
    halo.addColorStop(0, 'rgba(255,241,201,0.5)'); halo.addColorStop(1, 'rgba(255,241,201,0)');
    g.fillStyle = halo; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#fff1c9'; g.beginPath(); g.arc(128, 128, 38, 0, 7); g.fill();
    g.fillStyle = 'rgba(181,154,106,0.25)';
    g.beginPath(); g.arc(116, 120, 8, 0, 7); g.fill();
    g.beginPath(); g.arc(141, 140, 6, 0, 7); g.fill();
  });
}
function roadTexture(world) {
  const t = canvasTex(512, 2048, (g, w, h) => {
    if (world.garden) {
      gardenRoad(g,w,h,world.garden === 'day');
      return;
    }
    const lane = w / 3, row = h / 20;
    for (let r = 0; r < 20; r++) {
      for (let c = 0; c < 3; c++) {
        g.fillStyle = world.road[(r+c)%2];
        g.fillRect(c*lane,r*row,lane+1,row+1);
      }
    }
    g.fillStyle = 'rgba(255,255,255,.34)';
    for (let c = 1; c < 3; c++) {
      for (let y = 0; y < h; y += 64) g.fillRect(c*lane-2,y,4,30);
    }
    for (let i = 0; i < 2500; i++) g.fillRect(rnd()*w,rnd()*h,2+rnd()*4,2);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Seeded texture noise for the course surfaces.
let seed = 7;
function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
function stripeTexture() {
  const t = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#4fae3e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f6a2a';
    for (let i = 0; i < 10; i++) {
      const x0 = (i / 10) * w;
      g.beginPath(); g.moveTo(x0, 0);
      for (let y = 0; y <= h; y += 8) g.lineTo(x0 + Math.sin(y * 0.09 + i) * 7, y);
      for (let y = h; y >= 0; y -= 8) g.lineTo(x0 + 18 + Math.sin(y * 0.09 + i + 1) * 7, y);
      g.fill();
    }
  });
  return t;
}
function brainTexture() {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#ff9fd0'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d0509a'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      const y = 14 + i * 13;
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) g.quadraticCurveTo(x + 8, y + (i % 2 ? 9 : -9), x + 16, y);
      g.stroke();
    }
    g.fillStyle = '#c94a90'; g.fillRect(w / 4 - 3, 0, 6, h); g.fillRect((3 * w) / 4 - 3, 0, 6, h);
  });
}
function triangle() {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0.35); s.lineTo(0.5, 0.35); s.lineTo(0, -0.45); s.closePath();
  return new THREE.ShapeGeometry(s);
}
function grin() {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0.2);
  for (let i = 1; i <= 8; i++) s.lineTo(-0.5 + i * 0.125, i % 2 ? 0.05 : 0.2);
  s.quadraticCurveTo(0.3, -0.5, 0, -0.5);
  s.quadraticCurveTo(-0.3, -0.5, -0.5, 0.2);
  return new THREE.ShapeGeometry(s);
}
