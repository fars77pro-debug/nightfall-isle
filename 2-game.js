import * as THREE from 'three';

/* ============================================================
   Nightfall Isle — a small first-person survival game
   ============================================================ */

const DAY_LEN = 100;      // seconds of daylight
const NIGHT_LEN = 55;     // seconds of night
const WORLD = 56;         // half extent of the island
const GRAV = 24, JUMP = 8.0, MOVE = 5.8, RUN = 8.6;
const REACH = 3.4;        // gathering reach
const SWING_CD = 0.36;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

function terrainH(x, z) {
  const n = Math.sin(x * 0.13) * Math.cos(z * 0.11) * 0.9
          + Math.sin((x + z) * 0.06) * 1.15
          + Math.cos(z * 0.23) * 0.35;
  const d = Math.max(Math.abs(x), Math.abs(z)) / WORLD;
  const edge = clamp(1 - Math.pow(d, 3.4), 0, 1);
  return 1.7 + n * edge - 2.7 * (1 - edge);
}

/* ---------------- icons (inline svg: no emoji font needed) ---------------- */
const ICONS = {
  wood: '<rect x="7.5" y="2.5" width="9" height="19" rx="3.5" fill="#a9743f"/><ellipse cx="12" cy="6" rx="4" ry="2.6" fill="#d9a86c"/><ellipse cx="12" cy="6" rx="1.7" ry="1.1" fill="#a9743f"/>',
  stone: '<path d="M4 15.5l3.2-7.5 6-3 6.8 5-1.8 8.2-9.2 1.8z" fill="#adb6bf"/><path d="M7.2 8l6-3 2.2 6.2-5.2 3z" fill="#cdd5dc"/>',
  iron: '<path d="M4 14l3-5.5h10L20 14z" fill="#cfd8e3"/><rect x="4" y="14" width="16" height="3.4" rx="1" fill="#98a5b4"/>',
  berry: '<circle cx="12" cy="14.5" r="6" fill="#ff4d5e"/><circle cx="10" cy="12.5" r="1.6" fill="#ff8b96" opacity=".7"/><path d="M12 8.6c.8-3 2.8-4.2 5.2-4.2-.9 2.2-2.2 3.4-4.4 3.9" fill="#4f9b46"/>',
  axe: '<rect x="11.2" y="3.5" width="2.6" height="17" rx="1.2" fill="#a9743f" transform="rotate(16 12.5 12)"/><path d="M13 3.6c4 .8 6.4 3.2 6.4 6.6l-6-1.4z" fill="#d7dfe7"/>',
  pickaxe: '<rect x="11.1" y="5.5" width="2.6" height="15.5" rx="1.2" fill="#a9743f"/><path d="M3.2 9.4c5-5.4 12.6-5.4 17.6 0-4.4-2.2-13.2-2.2-17.6 0z" fill="#d7dfe7"/>',
  sword: '<path d="M12 2.2l2.6 2.6v9.2l-2.6 2.6-2.6-2.6V4.8z" fill="#e6edf5"/><rect x="8.4" y="16.4" width="7.2" height="1.8" rx=".9" fill="#a9743f"/><rect x="11.1" y="18.2" width="1.8" height="3.6" rx=".9" fill="#8a5a33"/>',
  ironSword: '<path d="M12 2.2l2.6 2.6v9.2l-2.6 2.6-2.6-2.6V4.8z" fill="#c9d8ff"/><rect x="8.4" y="16.4" width="7.2" height="1.8" rx=".9" fill="#d4a63a"/><rect x="11.1" y="18.2" width="1.8" height="3.6" rx=".9" fill="#8a5a33"/>',
  fist: '<rect x="6.4" y="8.6" width="11.2" height="10.4" rx="4" fill="#e8b48a"/><rect x="6.6" y="5.6" width="3" height="5" rx="1.5" fill="#e8b48a"/><rect x="10.4" y="4.6" width="3" height="6" rx="1.5" fill="#f0c39c"/><rect x="14.2" y="5.6" width="3" height="5" rx="1.5" fill="#e8b48a"/>',
  jump: '<path d="M12 4l6.5 7.5h-4.2V20h-4.6v-8.5H5.5z" fill="#ffffff"/>',
  craft: '<rect x="3.5" y="13.5" width="17" height="3.6" rx="1.6" fill="#cfd8e3"/><rect x="10.6" y="4.5" width="2.8" height="9" fill="#a9743f"/>',
  fire: '<path d="M12 2.2c3.2 4.2 6.4 6.4 6.4 10.6A6.4 6.4 0 015.6 12.8c0-2 .8-3.2 2-4.4.2 2 1 3 2 3.2-1-3.2 0-6.6 2.4-9.4z" fill="#ffb03a"/>',
};
const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = icon(el.dataset.ic); });

/* ---------------- renderer / scene ---------------- */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const SKY_DAY = new THREE.Color(0x9ed8ff), SKY_NIGHT = new THREE.Color(0x0a1030);
scene.background = SKY_DAY.clone();
scene.fog = new THREE.Fog(SKY_DAY.clone(), 46, 120);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 400);
scene.add(camera);

/* gradient sky dome */
const skyMat = new THREE.ShaderMaterial({
  uniforms: {
    top: { value: new THREE.Color(0x2b7fd4) },
    bottom: { value: new THREE.Color(0xcfeaff) },
  },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP;\n' +
    'void main(){ float h = clamp(normalize(vP).y * 1.5 + 0.12, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.85)), 1.0); }',
  side: THREE.BackSide, depthWrite: false, fog: false,
});
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(280, 24, 16), skyMat);
scene.add(skyDome);

const hemi = new THREE.HemisphereLight(0xbfe6ff, 0x3f6b3a, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d0, 2.1);
sun.position.set(30, 50, 20);
scene.add(sun);
const moon = new THREE.DirectionalLight(0x9fc0ff, 0.0);
moon.position.set(-25, 40, -20);
scene.add(moon);

/* ---------------- stars ---------------- */
const starGeo = new THREE.BufferGeometry();
{
  const p = [];
  for (let i = 0; i < 420; i++) {
    const a = rnd(0, Math.PI * 2), e = rnd(0.08, 1.0), r = 220;
    p.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: true, transparent: true, opacity: 0, fog: false }));
scene.add(stars);

/* ---------------- terrain ---------------- */
const groundGeo = new THREE.PlaneGeometry(150, 150, 60, 60).rotateX(-Math.PI / 2).toNonIndexed();
{
  const pos = groundGeo.attributes.position;
  const col = [];
  const cLow = new THREE.Color(0xe8d9a0), cGrass = new THREE.Color(0x74c25a), cHigh = new THREE.Color(0x4f9b46);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = terrainH(x, z);
    pos.setY(i, y);
    const t = clamp((y + 1.6) / 4.2, 0, 1);
    tmp.copy(cLow).lerp(cGrass, clamp(t * 1.6, 0, 1)).lerp(cHigh, clamp((t - 0.55) * 1.6, 0, 1));
    col.push(tmp.r, tmp.g, tmp.b);
  }
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  groundGeo.computeVertexNormals();
}
const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
scene.add(ground);

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(600, 600),
  new THREE.MeshLambertMaterial({ color: 0x3fb3e6, transparent: true, opacity: 0.82 })
);
water.rotation.x = -Math.PI / 2;
water.position.y = -1.25;
scene.add(water);

/* ---------------- shared assets ---------------- */
const MAT = {
  trunk:  new THREE.MeshLambertMaterial({ color: 0x8a5a33, flatShading: true }),
  leafA:  new THREE.MeshLambertMaterial({ color: 0x5ec96f, flatShading: true }),
  leafB:  new THREE.MeshLambertMaterial({ color: 0x45ab5c, flatShading: true }),
  leafC:  new THREE.MeshLambertMaterial({ color: 0x83e08a, flatShading: true }),
  rock:   new THREE.MeshLambertMaterial({ color: 0xadb6bf, flatShading: true }),
  rockD:  new THREE.MeshLambertMaterial({ color: 0x8d97a1, flatShading: true }),
  iron:   new THREE.MeshLambertMaterial({ color: 0x6d7783, flatShading: true }),
  ironVein: new THREE.MeshLambertMaterial({ color: 0xffa347, emissive: 0xdd6a10, emissiveIntensity: 0.8, flatShading: true }),
  bush:   new THREE.MeshLambertMaterial({ color: 0x3f9a4d, flatShading: true }),
  berry:  new THREE.MeshLambertMaterial({ color: 0xff4d5e, emissive: 0x661018 }),
  skin:   new THREE.MeshLambertMaterial({ color: 0x8e6bd8, flatShading: true }),
  skinD:  new THREE.MeshLambertMaterial({ color: 0x6a4bb0, flatShading: true }),
  eye:    new THREE.MeshBasicMaterial({ color: 0xfff27a }),
  wood:   new THREE.MeshLambertMaterial({ color: 0xa9743f, flatShading: true }),
  stone:  new THREE.MeshLambertMaterial({ color: 0xb9c0c7, flatShading: true }),
  ironBar: new THREE.MeshLambertMaterial({ color: 0xdfe6ee, emissive: 0x223344, flatShading: true }),
  flame:  new THREE.MeshBasicMaterial({ color: 0xffb03a }),
  hand:   new THREE.MeshLambertMaterial({ color: 0xe8b48a, flatShading: true }),
};

const GEO = {
  trunk: new THREE.CylinderGeometry(0.17, 0.26, 1, 6),
  cone: new THREE.ConeGeometry(1, 1, 7),
  rock: new THREE.DodecahedronGeometry(1, 0),
  berry: new THREE.SphereGeometry(0.075, 6, 5),
  bush: new THREE.IcosahedronGeometry(0.62, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
};

/* ---- merge simple parts into one draw call (keeps phones fast) ---- */
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _sv = new THREE.Vector3();
function part(geo, hex, pos, rot, scale) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  _q.setFromEuler(new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0));
  _m4.compose(_v.set(pos[0], pos[1], pos[2]), _q, _sv.set(scale[0], scale[1], scale[2]));
  g.applyMatrix4(_m4);
  const n = g.attributes.position.count;
  const c = new THREE.Color(hex), arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
function mergeParts(list) {
  let total = 0;
  list.forEach(g => total += g.attributes.position.count);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
const MAT_V = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

/* ---------------- world nodes ---------------- */
const nodes = [];
let worldGroup = new THREE.Group();
scene.add(worldGroup);

function addTree(x, z, sc) {
  const th = rnd(1.5, 2.3) * sc;
  const parts = [
    part(GEO.trunk, 0x8a5a33, [0, th / 2, 0], [0, 0, 0], [sc, th, sc]),
  ];
  const leafCols = [0x45ab5c, 0x5ec96f, 0x83e08a];
  for (let i = 0; i < 3; i++) {
    const w = (1.35 - i * 0.3) * sc;
    parts.push(part(GEO.cone, leafCols[i], [0, th * 0.72 + i * 0.62 * sc, 0], [0, rnd(0, 6.28), 0], [w, 1.25 * sc, w]));
  }
  const mesh = new THREE.Mesh(mergeParts(parts), MAT_V);
  mesh.position.set(x, terrainH(x, z), z);
  mesh.rotation.y = rnd(0, 6.28);
  worldGroup.add(mesh);
  nodes.push({ type: 'tree', group: mesh, hp: 4, maxHp: 4, x, z, r: 1.0, punch: 0, alive: true });
}

function addRock(x, z, iron) {
  const s = iron ? rnd(0.85, 1.15) : rnd(0.65, 1.05);
  const parts = [part(GEO.rock, iron ? 0x6d7783 : (Math.random() < 0.5 ? 0xadb6bf : 0x8d97a1),
    [0, s * 0.55, 0], [rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28)], [s, s * rnd(0.7, 0.95), s * rnd(0.85, 1.1)])];
  if (iron) {
    for (let i = 0; i < 4; i++) {
      parts.push(part(GEO.berry, 0xffa347, [rnd(-0.5, 0.5) * s, rnd(0.3, 0.95) * s, rnd(-0.5, 0.5) * s],
        [0, 0, 0], [0.16, 0.16, 0.16]));
    }
  }
  const mesh = new THREE.Mesh(mergeParts(parts), MAT_V);
  mesh.position.set(x, terrainH(x, z) - 0.1, z);
  worldGroup.add(mesh);
  nodes.push({ type: iron ? 'iron' : 'rock', group: mesh, hp: iron ? 6 : 5, maxHp: iron ? 6 : 5, x, z, r: 1.05, punch: 0, alive: true });
}

function addBush(x, z) {
  const parts = [part(GEO.bush, 0x3f9a4d, [0, 0.4, 0], [0, rnd(0, 6.28), 0], [1, 0.85, 1])];
  for (let i = 0; i < 5; i++) {
    parts.push(part(GEO.berry, 0xff4d5e, [rnd(-0.45, 0.45), rnd(0.25, 0.75), rnd(-0.45, 0.45)], [0, 0, 0], [1, 1, 1]));
  }
  const mesh = new THREE.Mesh(mergeParts(parts), MAT_V);
  mesh.position.set(x, terrainH(x, z), z);
  worldGroup.add(mesh);
  nodes.push({ type: 'bush', group: mesh, hp: 2, maxHp: 2, x, z, r: 0.9, punch: 0, alive: true });
}

function farFromSpawn(x, z, d) { return Math.hypot(x, z) > d; }

function buildWorld() {
  scene.remove(worldGroup);
  worldGroup = new THREE.Group();
  scene.add(worldGroup);
  nodes.length = 0;

  const place = (fn, count, minR) => {
    let made = 0, guard = 0;
    while (made < count && guard++ < count * 60) {
      const a = rnd(0, Math.PI * 2), r = rnd(minR, WORLD - 7);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!farFromSpawn(x, z, 4)) continue;
      if (nodes.some(n => dist2(n.x, n.z, x, z) < 2.6)) continue;
      fn(x, z);
      made++;
    }
  };
  place((x, z) => addTree(x, z, rnd(0.85, 1.35)), 46, 6);
  place((x, z) => addRock(x, z, false), 26, 6);
  place((x, z) => addRock(x, z, true), 12, 10);
  place((x, z) => addBush(x, z), 16, 6);
}

/* ---------------- player ---------------- */
const player = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0, onGround: true, hurt: 0 };
const S = {
  hp: 100, hunger: 100, wood: 0, stone: 0, iron: 0, berries: 0,
  tools: { axe: false, pickaxe: false, sword: false, ironSword: false },
  campfires: 0, selected: 0, day: 1, phase: 'day', phaseT: 0,
  alive: true, started: false, over: false,
};

const TOOLS = [
  { id: 'fist', icon: 'fist', name: 'Fist', dmg: 8, gather: 1 },
  { id: 'axe', icon: 'axe', name: 'Wood Axe', dmg: 13, gather: 2, need: 'axe' },
  { id: 'pickaxe', icon: 'pickaxe', name: 'Stone Pickaxe', dmg: 11, gather: 2, need: 'pickaxe' },
  { id: 'sword', icon: 'sword', name: 'Stone Sword', dmg: 24, need: 'sword' },
  { id: 'ironSword', icon: 'ironSword', name: 'Iron Sword', dmg: 40, need: 'ironSword' },
];
const RECIPES = [
  { id: 'axe', icon: 'axe', name: 'Wood Axe', cost: { wood: 3 }, desc: 'Chop trees twice as fast' },
  { id: 'pickaxe', icon: 'pickaxe', name: 'Stone Pickaxe', cost: { wood: 3, stone: 3 }, desc: 'Mine stone fast, mine iron' },
  { id: 'sword', icon: 'sword', name: 'Stone Sword', cost: { wood: 2, stone: 3 }, desc: '24 damage per swing' },
  { id: 'ironSword', icon: 'ironSword', name: 'Iron Sword', cost: { wood: 2, iron: 5 }, desc: '40 damage per swing' },
  { id: 'campfire', icon: 'fire', name: 'Campfire', cost: { wood: 5 }, desc: 'Place with F: light + heals' },
];

/* first person hand item */
const hand = new THREE.Group();
camera.add(hand);
hand.position.set(0.34, -0.34, -0.58);
hand.rotation.y = -0.22;
hand.scale.setScalar(0.62);
function buildHandModels() {
  const mk = (geo, mat, pos, rot, scale) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos); m.rotation.set(...rot); if (scale) m.scale.set(...scale);
    return m;
  };
  const fist = new THREE.Group();
  fist.add(mk(GEO.box, MAT.hand, [0, 0, 0], [0, 0, 0], [0.13, 0.12, 0.17]));
  for (let i = 0; i < 3; i++) {
    fist.add(mk(GEO.box, MAT.hand, [-0.04 + i * 0.04, 0.045, -0.11], [0.15, 0, 0], [0.035, 0.06, 0.09]));
  }
  fist.add(mk(GEO.box, MAT.hand, [0.07, -0.01, -0.05], [0, 0.4, 0.3], [0.04, 0.05, 0.08]));
  const axe = new THREE.Group();
  axe.add(mk(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 5), MAT.wood, [0, 0, 0], [Math.PI / 2.6, 0, 0.25]));
  axe.add(mk(GEO.box, MAT.stone, [0, 0.2, -0.2], [0.25, 0.3, 0.15], [0.1, 0.24, 0.05]));
  const pick = new THREE.Group();
  pick.add(mk(new THREE.CylinderGeometry(0.028, 0.028, 0.66, 5), MAT.wood, [0, 0, 0], [Math.PI / 2.4, 0, 0.2]));
  pick.add(mk(GEO.box, MAT.stone, [0, 0.24, -0.18], [0.2, 0, 0.1], [0.42, 0.07, 0.07]));
  const sword = new THREE.Group();
  sword.add(mk(new THREE.CylinderGeometry(0.024, 0.024, 0.2, 5), MAT.wood, [0, 0, 0.1], [Math.PI / 2.2, 0, 0]));
  sword.add(mk(GEO.box, MAT.stone, [0, 0.06, -0.2], [Math.PI / 2.2, 0, 0], [0.07, 0.5, 0.03]));
  const ironSword = new THREE.Group();
  ironSword.add(mk(new THREE.CylinderGeometry(0.024, 0.024, 0.2, 5), MAT.wood, [0, 0, 0.1], [Math.PI / 2.2, 0, 0]));
  ironSword.add(mk(GEO.box, MAT.ironBar, [0, 0.06, -0.22], [Math.PI / 2.2, 0, 0], [0.08, 0.56, 0.035]));
  const models = { fist, axe, pickaxe: pick, sword, ironSword };
  Object.entries(models).forEach(([k, m]) => { m.visible = k === 'fist'; hand.add(m); });
  return models;
}
const handModels = buildHandModels();
let swingT = 0;

/* ---------------- audio (tiny synth, fails silently) ---------------- */
let actx = null;
function sfx(kind) {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    const o = actx.createOscillator(), g = actx.createGain();
    o.connect(g); g.connect(actx.destination);
    const P = {
      chop: [180, 90, 0.12, 'square', 0.10],
      mine: [320, 140, 0.10, 'square', 0.09],
      hit:  [140, 70, 0.14, 'sawtooth', 0.12],
      craft: [520, 780, 0.16, 'triangle', 0.10],
      hurt: [200, 60, 0.22, 'sawtooth', 0.16],
      eat:  [420, 620, 0.10, 'sine', 0.08],
      night: [110, 70, 0.7, 'sine', 0.16],
      dawn: [330, 520, 0.5, 'sine', 0.10],
      die:  [160, 40, 0.9, 'sawtooth', 0.2],
    }[kind];
    if (!P) return;
    o.type = P[3];
    o.frequency.setValueAtTime(P[0], t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, P[1]), t + P[2]);
    g.gain.setValueAtTime(P[4], t);
    g.gain.exponentialRampToValueAtTime(0.001, t + P[2] + 0.02);
    o.start(t); o.stop(t + P[2] + 0.04);
  } catch (e) { /* audio not available */ }
}

/* ---------------- HUD ---------------- */
const $ = id => document.getElementById(id);
const hpFill = $('hpFill'), hFull = $('hFull'), hpTxt = $('hpTxt'), hTxt = $('hTxt');
const rWood = $('rWood'), rStone = $('rStone'), rIron = $('rIron'), rBerry = $('rBerry');
const dayTag = $('dayTag'), hotbarEl = $('hotbar'), toastsEl = $('toasts');
const bannerEl = $('banner'), craftEl = $('craft'), recipesEl = $('recipes');

let hudCache = '';
function updateHUD(force) {
  const key = [Math.ceil(S.hp), Math.ceil(S.hunger), S.wood, S.stone, S.iron, S.berries, S.day, S.selected,
    S.tools.axe, S.tools.pickaxe, S.tools.sword, S.tools.ironSword, S.phase].join('|');
  if (!force && key === hudCache) return;
  hudCache = key;
  hpFill.style.width = clamp(S.hp, 0, 100) + '%';
  hFull.style.width = clamp(S.hunger, 0, 100) + '%';
  hpTxt.textContent = Math.ceil(S.hp) + ' HP';
  hTxt.textContent = Math.ceil(S.hunger) + ' FOOD';
  rWood.textContent = S.wood; rStone.textContent = S.stone;
  rIron.textContent = S.iron; rBerry.textContent = S.berries;
  dayTag.textContent = (S.phase === 'night' ? 'Night ' + S.day : 'Day ' + S.day)
    + (S.campfires > 0 ? '  ·  fire ' + S.campfires : '');
  renderHotbar();
}

function renderHotbar() {
  if (hotbarEl.children.length !== TOOLS.length) {
    hotbarEl.innerHTML = '';
    TOOLS.forEach((t, i) => {
      const d = document.createElement('div');
      d.className = 'slot';
      d.dataset.i = i;
      d.innerHTML = `<em>${i + 1}</em>${icon(t.icon)}<b></b>`;
      d.addEventListener('pointerdown', e => { e.preventDefault(); selectTool(i); });
      hotbarEl.appendChild(d);
    });
  }
  [...hotbarEl.children].forEach((el, i) => {
    const t = TOOLS[i];
    const owned = !t.need || S.tools[t.need];
    el.classList.toggle('on', S.selected === i);
    el.classList.toggle('locked', !owned);
  });
}

function renderRecipes() {
  recipesEl.innerHTML = '';
  RECIPES.forEach(r => {
    const owned = r.id !== 'campfire' && S.tools[r.id];
    const afford = Object.entries(r.cost).every(([k, v]) => S[k] >= v);
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    const row = document.createElement('div');
    row.className = 'recipe' + (owned ? ' done' : afford ? '' : ' no');
    row.innerHTML = `<div class="ic">${icon(r.icon)}</div>
      <div class="tx"><b>${r.name}${owned ? ' ✓' : ''}</b><small>${r.desc}</small></div>
      <div class="cost">${owned && r.id !== 'campfire' ? 'owned' : cost}</div>`;
    row.addEventListener('pointerdown', e => { e.preventDefault(); craft(r.id); });
    recipesEl.appendChild(row);
  });
}

let toastTimer = [];
function toast(msg) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = msg;
  toastsEl.appendChild(d);
  setTimeout(() => d.remove(), 1300);
  while (toastsEl.children.length > 4) toastsEl.firstChild.remove();
}
let bannerTimer = 0;
function banner(text, ms = 2200) {
  bannerEl.textContent = text;
  bannerEl.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => bannerEl.classList.remove('show'), ms);
}

/* ---------------- crafting / items ---------------- */
function craft(id) {
  const r = RECIPES.find(x => x.id === id);
  if (!r) return;
  if (id !== 'campfire' && S.tools[id]) { toast('Already crafted'); return; }
  if (!Object.entries(r.cost).every(([k, v]) => S[k] >= v)) { toast('Not enough materials'); return; }
  Object.entries(r.cost).forEach(([k, v]) => { S[k] -= v; });
  if (id === 'campfire') { S.campfires++; toast('Campfire ready — press F to place'); }
  else {
    S.tools[id] = true;
    const idx = TOOLS.findIndex(t => t.id === id);
    if (idx > 0) S.selected = idx;
    toast(r.name + ' crafted!');
  }
  sfx('craft');
  renderRecipes();
  updateHUD(true);
}

function selectTool(i) {
  const t = TOOLS[i];
  if (!t) return;
  if (t.need && !S.tools[t.need]) { toast('Craft the ' + t.name + ' first'); return; }
  S.selected = i;
  updateHUD(true);
}

function eatBerry() {
  if (S.berries <= 0) { toast('No berries'); return; }
  S.berries--;
  S.hunger = clamp(S.hunger + 18, 0, 100);
  S.hp = clamp(S.hp + 4, 0, 100);
  sfx('eat');
  toast('+18 food');
  updateHUD(true);
}

const campfires = [];
function placeCampfire() {
  if (S.campfires <= 0) { toast('Craft a campfire first (5 wood)'); return; }
  if (campfires.length >= 5) { toast('Too many campfires'); return; }
  S.campfires--;
  const g = new THREE.Group();
  const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 5), MAT.wood);
  logs.rotation.z = Math.PI / 2;
  g.add(logs);
  const logs2 = logs.clone(); logs2.rotation.set(Math.PI / 2, 0.8, 0); g.add(logs2);
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.62, 6), MAT.flame);
  fl.position.y = 0.42;
  g.add(fl);
  const light = new THREE.PointLight(0xffa33a, 3.2, 13, 1.6);
  light.position.y = 0.7;
  g.add(light);
  const fx = player.x + Math.sin(player.yaw) * -1.6, fz = player.z + Math.cos(player.yaw) * -1.6;
  g.position.set(fx, terrainH(fx, fz) + 0.18, fz);
  scene.add(g);
  campfires.push({ group: g, flame: fl, light, x: fx, z: fz, t: rnd(0, 6) });
  toast('Campfire placed');
  updateHUD(true);
}

/* ---------------- gathering & combat ---------------- */
const toolOf = () => TOOLS[S.selected];
const toolUsable = () => { const t = toolOf(); return !t.need || S.tools[t.need]; };

function forward() {
  return new THREE.Vector3(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch));
}

function swing() {
  if (swingT > 0 || !S.alive) return;
  swingT = SWING_CD;
  const t = toolUsable() ? toolOf() : TOOLS[0];
  const fwd = forward();
  const flat = new THREE.Vector2(fwd.x, fwd.z).normalize();

  // enemies first
  let best = null, bestD = 99;
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = dist2(player.x, player.z, e.x, e.z);
    if (d > 2.9) continue;
    const dx = e.x - player.x, dz = e.z - player.z, len = Math.hypot(dx, dz) || 1;
    const dot = (dx / len) * flat.x + (dz / len) * flat.y;
    if (dot < 0.45) continue;
    if (d < bestD) { bestD = d; best = e; }
  }
  if (best) {
    hurtEnemy(best, t.dmg);
    sfx('hit');
    return;
  }
  // then resource nodes
  best = null; bestD = 99;
  for (const n of nodes) {
    if (!n.alive) continue;
    const d = dist2(player.x, player.z, n.x, n.z);
    if (d > REACH + n.r) continue;
    const dx = n.x - player.x, dz = n.z - player.z, len = Math.hypot(dx, dz) || 1;
    const dot = (dx / len) * flat.x + (dz / len) * flat.y;
    if (dot < 0.35) continue;
    if (d < bestD) { bestD = d; best = n; }
  }
  if (best) gather(best, t);
}

function gather(n, t) {
  const isPick = t.id === 'pickaxe';
  if (n.type === 'tree') {
    const yield_ = t.id === 'axe' ? 2 : 1;
    const dmg = t.id === 'axe' ? 2 : 1;
    n.hp -= dmg;
    S.wood += yield_;
    toast('+' + yield_ + ' wood');
    sfx('chop');
  } else if (n.type === 'rock') {
    if (isPick) { n.hp -= 2; S.stone += 2; toast('+2 stone'); }
    else { n.hp -= 1; S.stone += 1; toast('+1 stone'); }
    sfx('mine');
  } else if (n.type === 'iron') {
    if (!S.tools.pickaxe) { toast('Need a Stone Pickaxe for iron'); return; }
    n.hp -= 2; S.iron += 2; toast('+2 iron'); sfx('mine');
  } else if (n.type === 'bush') {
    n.hp -= 1;
    const got = rndi(1, 2);
    S.berries += got;
    toast('+' + got + ' berries');
    sfx('chop');
  }
  n.punch = 0.18;
  if (n.hp <= 0) {
    n.alive = false;
    n.group.visible = false;
    n.respawn = 55 + rnd(0, 25);
    if (n.type === 'tree') { S.wood += 1; }
  }
  updateHUD(true);
}

/* ---------------- enemies ---------------- */
const enemies = [];
function makeEnemy(x, z, hp, dmg, speed) {
  const g = new THREE.Group();
  const bodyParts = [
    part(GEO.box, 0x8e6bd8, [0, 0.62, 0], [0, 0, 0], [0.72, 0.92, 0.5]),
    part(GEO.box, 0x6a4bb0, [0, 1.28, 0], [0, 0, 0], [0.46, 0.42, 0.44]),
    part(GEO.box, 0xfff27a, [-0.13, 1.32, -0.24], [0, 0, 0], [0.1, 0.08, 0.06]),
    part(GEO.box, 0xfff27a, [0.13, 1.32, -0.24], [0, 0, 0], [0.1, 0.08, 0.06]),
    part(GEO.box, 0x6a4bb0, [-0.46, 0.66, 0], [0, 0, 0], [0.18, 0.62, 0.18]),
    part(GEO.box, 0x6a4bb0, [0.46, 0.66, 0], [0, 0, 0], [0.18, 0.62, 0.18]),
  ];
  g.add(new THREE.Mesh(mergeParts(bodyParts), MAT_V));
  const legs = [];
  [-0.2, 0.2].forEach(dx => {
    const l = new THREE.Mesh(mergeParts([part(GEO.box, 0x5b3f9c, [0, 0, 0], [0, 0, 0], [0.22, 0.5, 0.22])]), MAT_V);
    l.position.set(dx, 0.24, 0);
    g.add(l); legs.push(l);
  });
  g.position.set(x, terrainH(x, z), z);
  scene.add(g);
  const e = { group: g, legs, x, z, hp, maxHp: hp, dmg, speed, cd: rnd(0.3, 1.2), alive: true, flash: 0, t: rnd(0, 6) };
  enemies.push(e);
  return e;
}

function hurtEnemy(e, dmg) {
  e.hp -= dmg;
  e.flash = 0.16;
  if (e.hp <= 0) {
    e.alive = false;
    scene.remove(e.group);
    if (Math.random() < 0.55) { S.iron += 1; toast('+1 iron'); }
    updateHUD(true);
  }
}

function hurtPlayer(n) {
  if (!S.alive) return;
  S.hp -= n;
  player.hurt = 0.25;
  sfx('hurt');
  if (S.hp <= 0) die();
  updateHUD(true);
}

function spawnWave(night) {
  const count = Math.min(3 + night * 2, 16);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rnd(-0.3, 0.3);
    const r = rnd(17, 27);
    const x = clamp(player.x + Math.cos(a) * r, -WORLD + 4, WORLD - 4);
    const z = clamp(player.z + Math.sin(a) * r, -WORLD + 4, WORLD - 4);
    makeEnemy(x, z, 24 + night * 15, 6 + night * 2.2, 1.5 + night * 0.1);
  }
  banner('NIGHT ' + night + ' — ' + count + ' coming', 2600);
  sfx('night');
}

function updateEnemies(dt) {
  for (const e of enemies) {
    if (!e.alive) continue;
    e.t += dt;
    const dx = player.x - e.x, dz = player.z - e.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d > 1.5) {
      e.x += (dx / d) * e.speed * dt;
      e.z += (dz / d) * e.speed * dt;
    }
    e.group.position.set(e.x, terrainH(e.x, e.z), e.z);
    e.group.rotation.y = Math.atan2(dx, dz);
    const walk = Math.sin(e.t * 9) * 0.35;
    e.legs[0].rotation.x = walk; e.legs[1].rotation.x = -walk;
    e.group.position.y += Math.abs(Math.sin(e.t * 9)) * 0.06;
    e.cd -= dt;
    if (d <= 1.7 && e.cd <= 0) { e.cd = 1.25; hurtPlayer(e.dmg); }
    if (e.flash > 0) {
      e.flash -= dt;
      const s = 1 + Math.max(0, e.flash) * 1.4;
      e.group.scale.setScalar(s);
    } else e.group.scale.setScalar(1);
  }
}

function clearEnemies() {
  for (const e of enemies) scene.remove(e.group);
  enemies.length = 0;
}

/* ---------------- day / night ---------------- */
let lightLevel = 1;
function startNight() {
  S.phase = 'night'; S.phaseT = 0;
  spawnWave(S.day);
  updateHUD(true);
}
function startDay() {
  S.phase = 'day'; S.phaseT = 0;
  clearEnemies();
  S.day++;
  S.hp = clamp(S.hp + 25, 0, 100);
  banner('DAY ' + S.day + ' — you survived', 2400);
  sfx('dawn');
  updateHUD(true);
}
const _sky = new THREE.Color();
const C_TOP_D = new THREE.Color(0x2f86dd), C_BOT_D = new THREE.Color(0xa9d9f2);
const C_TOP_N = new THREE.Color(0x03060f), C_BOT_N = new THREE.Color(0x1a2444);
function updateSky(dt) {
  let target;
  if (S.phase === 'day') {
    target = Math.min(1, S.phaseT / 5) * Math.min(1, (DAY_LEN - S.phaseT) / 10);
  } else {
    target = Math.max(0, 1 - S.phaseT / 6) * 0.15;
  }
  lightLevel = lerp(lightLevel, clamp(target, 0, 1), Math.min(1, dt * 4));
  const L = lightLevel;
  const dayT = S.phase === 'day' ? S.phaseT / DAY_LEN : 1;
  const ang = Math.PI * (0.16 + 0.68 * dayT);
  sun.position.set(Math.cos(ang) * 60, Math.sin(ang) * 70, 25);
  sun.intensity = 2.2 * L;
  moon.intensity = 0.58 * (1 - L);
  hemi.intensity = 0.38 + 0.56 * L;
  _sky.copy(SKY_NIGHT).lerp(SKY_DAY, L);
  scene.background.copy(_sky);
  skyMat.uniforms.top.value.copy(C_TOP_N).lerp(C_TOP_D, L);
  skyMat.uniforms.bottom.value.copy(C_BOT_N).lerp(C_BOT_D, L);
  scene.fog.color.copy(skyMat.uniforms.bottom.value);
  scene.fog.near = lerp(18, 48, L);
  scene.fog.far = lerp(70, 130, L);
  stars.material.opacity = (1 - L) * 0.95;
  stars.rotation.y += dt * 0.004;
}

/* ---------------- input ---------------- */
const keys = { w: 0, a: 0, s: 0, d: 0, shift: 0 };
const joy = { x: 0, y: 0, active: false };
let attackHeld = false;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

function toggleCraft(force) {
  const open = force !== undefined ? force : !craftEl.classList.contains('open');
  craftEl.classList.toggle('open', open);
  if (open) renderRecipes();
}

function jump() {
  if (!S.alive || !S.started) return;
  if (player.onGround) { player.vy = JUMP; player.onGround = false; }
}

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd'].includes(k)) keys[k] = 1;
  if (k === 'shift') keys.shift = 1;
  if (k === ' ') { jump(); e.preventDefault(); }
  if (k >= '1' && k <= '5') selectTool(+k - 1);
  if (k === 'c') toggleCraft();
  if (k === 'e') eatBerry();
  if (k === 'f') placeCampfire();
  if (k === 'escape') toggleCraft(false);
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd'].includes(k)) keys[k] = 0;
  if (k === 'shift') keys.shift = 0;
});

canvas.addEventListener('mousedown', e => {
  if (!S.started || !S.alive) return;
  if (document.pointerLockElement !== canvas) {
    if (!isTouch) canvas.requestPointerLock?.();
    return;
  }
  if (e.button === 0) { attackHeld = true; swing(); }
});
window.addEventListener('mouseup', () => { attackHeld = false; });
window.addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas) return;
  player.yaw -= e.movementX * 0.0023;
  player.pitch = clamp(player.pitch - e.movementY * 0.0023, -1.45, 1.45);
});
document.addEventListener('pointerlockchange', () => {
  $('hint').classList.toggle('on', S.started && S.alive && !isTouch && document.pointerLockElement !== canvas);
});

/* ---- touch ---- */
if (isTouch) {
  document.getElementById('touch').classList.add('on');
  document.getElementById('startKeys').style.display = 'none';
  document.getElementById('touchHelp').style.display = 'block';
  const joyZone = $('joy'), joyBase = $('joyBase'), joyKnob = $('joyKnob');
  let joyId = null, cx = 0, cy = 0;
  const R = 46;
  joyZone.addEventListener('pointerdown', e => {
    if (joyId !== null) return;
    joyId = e.pointerId; cx = e.clientX; cy = e.clientY;
    joyBase.style.display = 'block'; joyKnob.style.display = 'block';
    joyBase.style.left = cx + 'px'; joyBase.style.top = cy + 'px';
    joyKnob.style.left = cx + 'px'; joyKnob.style.top = cy + 'px';
    joyZone.setPointerCapture(e.pointerId);
  });
  joyZone.addEventListener('pointermove', e => {
    if (e.pointerId !== joyId) return;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    joyKnob.style.left = (cx + dx) + 'px'; joyKnob.style.top = (cy + dy) + 'px';
    joy.x = dx / R; joy.y = -dy / R;
    joy.active = true;
  });
  const endJoy = e => {
    if (e.pointerId !== joyId) return;
    joyId = null; joy.x = 0; joy.y = 0; joy.active = false;
    joyBase.style.display = 'none'; joyKnob.style.display = 'none';
  };
  joyZone.addEventListener('pointerup', endJoy);
  joyZone.addEventListener('pointercancel', endJoy);

  const lookZone = $('look');
  let lookId = null, lx = 0, ly = 0;
  lookZone.addEventListener('pointerdown', e => {
    lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
    lookZone.setPointerCapture(e.pointerId);
  });
  lookZone.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId) return;
    player.yaw -= (e.clientX - lx) * 0.0055;
    player.pitch = clamp(player.pitch - (e.clientY - ly) * 0.0055, -1.45, 1.45);
    lx = e.clientX; ly = e.clientY;
  });
  const endLook = e => { if (e.pointerId === lookId) lookId = null; };
  lookZone.addEventListener('pointerup', endLook);
  lookZone.addEventListener('pointercancel', endLook);

  const hold = (el, on) => {
    el.addEventListener('pointerdown', e => { e.preventDefault(); on(true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => on(false)));
  };
  hold($('tAtk'), v => { attackHeld = v; if (v) swing(); });
  $('tJump').addEventListener('pointerdown', e => { e.preventDefault(); jump(); });
  $('tEat').addEventListener('pointerdown', e => { e.preventDefault(); eatBerry(); });
  $('tFire').addEventListener('pointerdown', e => { e.preventDefault(); placeCampfire(); });
  $('tCraft').addEventListener('pointerdown', e => { e.preventDefault(); toggleCraft(); });
}
$('craftClose').addEventListener('pointerdown', e => { e.preventDefault(); toggleCraft(false); });

/* ---------------- player update ---------------- */
function updatePlayer(dt) {
  let fx = 0, fz = 0;
  if (keys.w) fz += 1; if (keys.s) fz -= 1;
  if (keys.a) fx -= 1; if (keys.d) fx += 1;
  fx += joy.x; fz += joy.y;
  const mag = Math.hypot(fx, fz);
  if (mag > 1) { fx /= mag; fz /= mag; }
  const speed = (keys.shift ? RUN : MOVE);
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  const fwdX = -sy, fwdZ = -cy, rightX = cy, rightZ = -sy;
  player.x += (fwdX * fz + rightX * fx) * speed * dt;
  player.z += (fwdZ * fz + rightZ * fx) * speed * dt;

  const lim = WORLD - 6;
  const rr = Math.hypot(player.x, player.z);
  if (rr > lim) { player.x = player.x / rr * lim; player.z = player.z / rr * lim; }

  const gy = terrainH(player.x, player.z);
  if (!player.onGround) {
    player.vy -= GRAV * dt;
    player.y += player.vy * dt;
  }
  if (player.y <= gy) { player.y = gy; player.vy = 0; player.onGround = true; }
  else if (player.onGround && player.y > gy + 0.02) { player.onGround = false; }

  camera.position.set(player.x, player.y + 1.7, player.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(player.pitch, player.yaw, 0);

  // hunger + regen
  S.hunger = clamp(S.hunger - 0.52 * dt, 0, 100);
  if (S.hunger <= 0) S.hp -= 2.4 * dt;
  else if (S.hunger > 55 && S.hp < 100) S.hp = clamp(S.hp + 0.9 * dt, 0, 100);
  for (const f of campfires) {
    if (dist2(player.x, player.z, f.x, f.z) < 6) S.hp = clamp(S.hp + 2.2 * dt, 0, 100);
  }
  if (S.hp <= 0) die();

  // swing animation
  if (swingT > 0) {
    swingT = Math.max(0, swingT - dt);
    const p = 1 - swingT / SWING_CD;
    hand.rotation.x = -Math.sin(p * Math.PI) * 1.25;
    hand.rotation.z = Math.sin(p * Math.PI) * 0.35;
  } else {
    hand.rotation.x = lerp(hand.rotation.x, 0, Math.min(1, dt * 12));
    hand.rotation.z = lerp(hand.rotation.z, 0, Math.min(1, dt * 12));
  }
  // bob
  hand.position.y = -0.34 + Math.sin(performance.now() * 0.008) * (mag > 0.05 ? 0.022 : 0.006);

  const t = toolUsable() ? toolOf() : TOOLS[0];
  Object.entries(handModels).forEach(([k, m]) => { m.visible = k === t.id; });

  if (player.hurt > 0) {
    player.hurt -= dt;
    canvas.style.filter = `brightness(${1 + player.hurt * 0.55}) saturate(1.4)`;
  } else if (canvas.style.filter) canvas.style.filter = '';
}

function updateNodes(dt) {
  for (const n of nodes) {
    if (n.punch > 0) {
      n.punch -= dt;
      const s = 1 + Math.max(0, n.punch) * 0.8;
      n.group.scale.setScalar(s);
    } else if (n.group.scale.x !== 1) n.group.scale.setScalar(1);
    if (!n.alive) {
      n.respawn -= dt;
      if (n.respawn <= 0) {
        n.alive = true; n.hp = n.maxHp; n.group.visible = true;
        n.group.scale.setScalar(1);
      }
    }
  }
  for (const f of campfires) {
    f.t += dt;
    f.flame.scale.set(1 + Math.sin(f.t * 11) * 0.12, 1 + Math.sin(f.t * 8.5) * 0.2, 1 + Math.cos(f.t * 9.3) * 0.12);
    f.light.intensity = 3.0 + Math.sin(f.t * 7) * 0.7;
  }
}

/* ---------------- death / restart ---------------- */
function die() {
  if (!S.alive) return;
  S.alive = false; S.over = true;
  attackHeld = false;
  sfx('die');
  const nights = S.day - 1;
  $('deathTxt').textContent = nights > 0
    ? `You survived ${nights} night${nights === 1 ? '' : 's'} on the island.`
    : 'The island wins this time.';
  $('death').classList.remove('hide');
  if (document.pointerLockElement) document.exitPointerLock();
}

function restart() {
  clearEnemies();
  campfires.forEach(f => scene.remove(f.group));
  campfires.length = 0;
  buildWorld();
  Object.assign(S, {
    hp: 100, hunger: 100, wood: 0, stone: 0, iron: 0, berries: 0,
    tools: { axe: false, pickaxe: false, sword: false, ironSword: false },
    campfires: 0, selected: 0, day: 1, phase: 'day', phaseT: 0, alive: true, over: false,
  });
  player.x = 0; player.z = 0; player.y = terrainH(0, 0); player.vy = 0; player.yaw = 0; player.pitch = 0;
  player.onGround = true;
  $('death').classList.add('hide');
  updateHUD(true); renderRecipes();
  lightLevel = 1; S.phaseT = 4;
}

/* ---------------- loop ---------------- */
function update(dt) {
  S.phaseT += dt;
  if (S.phase === 'day' && S.phaseT >= DAY_LEN) startNight();
  else if (S.phase === 'night' && S.phaseT >= NIGHT_LEN) startDay();
  updatePlayer(dt);
  updateNodes(dt);
  if (S.phase === 'night') updateEnemies(dt);
  if (attackHeld) swing();
  updateHUD();
}

let last = performance.now(), fpsAcc = 0, fpsN = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (S.started && S.alive) update(dt);
  updateSky(dt);
  renderer.render(scene, camera);
  if (S.started) {
    fpsAcc += dt; fpsN++;
    if (fpsN >= 90) {
      const fps = fpsN / fpsAcc;
      if (fps < 42 && dpr > 1) { dpr = 1; renderer.setPixelRatio(1); renderer.setSize(window.innerWidth, window.innerHeight); }
      fpsAcc = 0; fpsN = 0;
    }
  }
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
});

/* ---------------- start ---------------- */
player.x = 0; player.z = 0; player.y = terrainH(0, 0);
camera.position.set(0, player.y + 1.7, 0);
buildWorld();
renderHotbar(); renderRecipes(); updateHUD(true);
requestAnimationFrame(frame);

$('startBtn').addEventListener('click', () => {
  S.started = true; S.alive = true; S.phaseT = Math.max(S.phaseT, 4);
  $('start').classList.add('hide');
  if (!isTouch) canvas.requestPointerLock?.();
  try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) {}
  banner('DAY 1 — gather before dark', 3000);
  updateHUD(true);
});
$('restartBtn').addEventListener('click', () => { restart(); if (!isTouch) canvas.requestPointerLock?.(); });

window.__state = () => ({
  hp: +S.hp.toFixed(1), hunger: +S.hunger.toFixed(1), wood: S.wood, stone: S.stone, iron: S.iron, berries: S.berries,
  day: S.day, phase: S.phase, phaseT: +S.phaseT.toFixed(1), enemies: enemies.filter(e => e.alive).length,
  alive: S.alive, started: S.started, selected: S.selected, tools: { ...S.tools }, campfires: campfires.length,
  pos: [+player.x.toFixed(2), +player.y.toFixed(2), +player.z.toFixed(2)],
  yaw: +player.yaw.toFixed(2), pitch: +player.pitch.toFixed(2), lightLevel: +lightLevel.toFixed(2),
  aliveNodes: nodes.filter(n => n.alive).length, swingT: +swingT.toFixed(2),
  draws: renderer.info.render.calls, tris: renderer.info.render.triangles,
});
window.__ready = true;

/* small hooks used by the automated play-test */
window.__t = {
  nearest(type) {
    let best = null, bd = 1e9;
    for (const n of nodes) {
      if (!n.alive || (type && n.type !== type)) continue;
      const d = dist2(player.x, player.z, n.x, n.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best ? { type: best.type, x: best.x, z: best.z, hp: best.hp, d: +bd.toFixed(2) } : null;
  },
  faceTo(x, z, pitch) {
    player.yaw = Math.atan2(-(x - player.x), -(z - player.z));
    player.pitch = pitch === undefined ? -0.28 : pitch;
  },
  teleport(x, z) { player.x = x; player.z = z; player.y = terrainH(x, z); player.vy = 0; player.onGround = true; },
  goNear(type, d) {
    const n = this.nearest(type);
    if (!n) return null;
    const ang = Math.atan2(n.z, n.x);
    this.teleport(n.x - Math.cos(ang) * (d || 2), n.z - Math.sin(ang) * (d || 2));
    this.faceTo(n.x, n.z);
    return n;
  },
  dusk() { if (S.phase === 'day') S.phaseT = DAY_LEN - 0.2; },
  dawn() { if (S.phase === 'night') S.phaseT = NIGHT_LEN - 0.2; },
  hurt(n) { S.hp -= n; updateHUD(true); },
  give(o) { Object.entries(o).forEach(([k, v]) => { if (k === 'tools') Object.assign(S.tools, v); else S[k] += v; }); updateHUD(true); },
  enemyNear() {
    let best = null, bd = 1e9;
    for (const e of enemies) { if (!e.alive) continue; const d = dist2(player.x, player.z, e.x, e.z); if (d < bd) { bd = d; best = e; } }
    return best ? { x: +best.x.toFixed(2), z: +best.z.toFixed(2), d: +bd.toFixed(2), hp: best.hp } : null;
  },
};
