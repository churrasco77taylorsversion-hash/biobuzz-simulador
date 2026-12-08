/* BIOBUZZ – Simulador de match (TELEOP 2:00)
 * Coordenadas del campo en pulgadas:
 *   x: 0 (pared ROJA, izquierda) → 144 (pared AZUL)
 *   y: 0 (pared trasera)         → 144 (lado del público)
 *   z: altura sobre las TILES
 * Heading del robot: ángulo desde +x hacia +y (en la vista cenital, + = sentido horario).
 */
(() => {
'use strict';

// ============================================================ CONSTANTES
const FIELD = 144;
const IN_PER_M = 39.3701;
const G_IN = 9.81 * IN_PER_M;          // gravedad en in/s²
const RHO = 1.225;                     // densidad del aire kg/m³
const PIECES = {
  pollen: { r: 1.4, m: 25, label: 'POLLEN' },
  nectar: { r: 1.8, m: 45, label: 'NECTAR' },
};
const COLORS = { yellow: 0xf2c200, red: 0xd6002a, blue: 0x1f5fd6 };
const CSS_COL = { yellow: '#f2c200', red: '#e0103a', blue: '#2a6ae8' };
const ROBOT_HALF = 9;                  // robot de 18 x 18 in
const MAX_HELD = 4;                    // G407
const MATCH_TIME = 120;
const HIVE_TILT = 25 * Math.PI / 180;  // inclinación estable de cada HIVE
const PIVOT_Y = 72, PIVOT_Z = 43.95;
const LEG_X = [72 - 24.73, 72 + 24.73]; // patas del frame (ancho 49.46 in)
const LEG_Y0 = 72 - 19.47, LEG_Y1 = 72 + 19.47;
// Abertura de la CELL (pentágono 20 x 14 in) en coordenadas (u = ancho, v = altura desde la base)
const PENT = [[-10, 0], [10, 0], [10, 8], [0, 14], [-10, 8]];
const ZONES = {
  loadRed:  { x0: 0, x1: 11, y0: 25, y1: 48 },
  loadBlue: { x0: 133, x1: 144, y0: 96, y1: 119 },
  gardenRed:  { x0: 0, x1: 23, y0: 142, y1: 144 },
  gardenBlue: { x0: 121, x1: 144, y0: 0, y1: 2 },
};
const FLOWERS_DEF = [
  { x: 48, y: 4 }, { x: 140, y: 48 }, { x: 96, y: 140 }, { x: 4, y: 96 },
];
const FLOWER_R = 4, FLOWER_MID_Z = 12, FLOWER_TOP_Z = 21.5, FLOWER_CAP = 6;

// ============================================================ AJUSTES
const SPEC = {
  launch: [
    { k: 'launchHeight', l: 'Altura de lanzamiento (in)', min: 4, max: 20, step: 0.5, d: 12 },
    { k: 'launchAngle', l: 'Ángulo de lanzamiento (°)', min: 15, max: 80, step: 1, d: 65 },
    { k: 'aimOffset', l: 'Offset de mira (°, + = derecha)', min: -10, max: 10, step: 0.5, d: 0 },
    { k: 'flyD', l: 'Diámetro del flywheel (mm)', min: 40, max: 150, step: 1, d: 90 },
    { k: 'rpm', l: 'RPM del flywheel', min: 500, max: 8000, step: 50, d: 2350 },
    { k: 'cd', l: 'Coeficiente de arrastre (Cd)', min: 0.1, max: 1, step: 0.01, d: 0.47 },
    { k: 'velSD', l: 'SD velocidad de lanzamiento (%)', min: 0, max: 10, step: 0.5, d: 2 },
    { k: 'angSD', l: 'SD ángulo de lanzamiento (°)', min: 0, max: 5, step: 0.1, d: 1 },
    { k: 'aimSD', l: 'SD offset de mira (°)', min: 0, max: 5, step: 0.1, d: 0.5 },
  ],
  robot: [
    { k: 'maxSpeed', l: 'Velocidad máxima (in/s)', min: 10, max: 120, step: 1, d: 60 },
    { k: 'accel', l: 'Aceleración (in/s²)', min: 20, max: 400, step: 5, d: 160 },
    { k: 'turnRate', l: 'Velocidad de giro máx. (°/s)', min: 45, max: 540, step: 5, d: 220 },
    { k: 'fireDelay', l: 'Tiempo entre lanzamientos (s)', min: 0.1, max: 2, step: 0.05, d: 0.4 },
  ],
  game: [
    { k: 'tipMass', l: 'Masa en la CELL para provocar TIP (g)', min: 50, max: 400, step: 5, d: 150 },
  ],
};
const ALLSPEC = [...SPEC.launch, ...SPEC.robot, ...SPEC.game];
const STORE_KEY = 'biobuzz-sim-settings-v1';
let S = loadSettings();

function loadSettings() {
  const s = {};
  ALLSPEC.forEach(p => s[p.k] = p.d);
  s.preview = true; s.practice = false;
  try { Object.assign(s, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) {}
  return s;
}
function saveSettings() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }

// Velocidad de salida: un flywheel → la pieza sale a la mitad de la velocidad superficial
function launchSpeedIn(rpm, flyD) { return 0.5 * Math.PI * (flyD / 1000) * rpm / 60 * IN_PER_M; }
function ftps(vIn) { return vIn / 12; }

// ============================================================ UTILIDADES
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const wrapAng = a => Math.atan2(Math.sin(a), Math.cos(a));
const fmtTime = t => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
function rotX(phi, x, y, z) { const c = Math.cos(phi), s = Math.sin(phi); return [x, y * c - z * s, y * s + z * c]; }
function dragK(type) { // 1/in
  const p = PIECES[type], rM = p.r / IN_PER_M, A = Math.PI * rM * rM;
  return 0.5 * RHO * S.cd * A / (p.m / 1000) / IN_PER_M;
}
function pentSignedDist(u, v) { // >0 dentro (distancia al borde), <0 fuera
  let m = Infinity;
  for (let i = 0; i < PENT.length; i++) {
    const a = PENT[i], b = PENT[(i + 1) % PENT.length];
    const ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey);
    const d = ((u - a[0]) * (-ey) + (v - a[1]) * ex) / L;
    m = Math.min(m, d);
  }
  return m;
}
function rectOverlapCircle(z, x, y, r) { return x + r > z.x0 && x - r < z.x1 && y + r > z.y0 && y - r < z.y1; }

// ============================================================ PANTALLA DE AJUSTES
function buildForm(containerId, list) {
  const box = $(containerId); box.innerHTML = '';
  list.forEach(p => {
    const f = document.createElement('div'); f.className = 'field';
    f.innerHTML = `<label>${p.l}</label><div class="row"><input type="range" min="${p.min}" max="${p.max}" step="${p.step}"><input type="number" min="${p.min}" max="${p.max}" step="${p.step}"></div>`;
    const [rg, nb] = f.querySelectorAll('input');
    rg.value = nb.value = S[p.k];
    const set = v => { v = clamp(parseFloat(v), p.min, p.max); if (isNaN(v)) return; S[p.k] = v; rg.value = v; saveSettings(); refreshSetup(); };
    rg.addEventListener('input', () => { nb.value = rg.value; set(rg.value); });
    nb.addEventListener('change', () => set(nb.value));
    box.appendChild(f);
  });
}
function initSetup() {
  buildForm('formLaunch', SPEC.launch);
  buildForm('formRobot', SPEC.robot);
  buildForm('formGame', SPEC.game);
  $('optPreview').checked = S.preview; $('optPractice').checked = S.practice;
  $('optPreview').onchange = e => { S.preview = e.target.checked; saveSettings(); };
  $('optPractice').onchange = e => { S.practice = e.target.checked; saveSettings(); };
  $('btnDefaults').onclick = () => { localStorage.removeItem(STORE_KEY); S = loadSettings(); initSetup(); };
  $('btnStart').onclick = startGame;
  refreshSetup();
}

// Trayectoria 2D (distancia horizontal, altura) para la gráfica de ajustes
function flight2D(type) {
  const k = dragK(type), v0 = launchSpeedIn(S.rpm, S.flyD), a = S.launchAngle * Math.PI / 180;
  let x = 0, z = S.launchHeight, vx = v0 * Math.cos(a), vz = v0 * Math.sin(a);
  const pts = [[x, z]]; const dt = 1 / 600;
  for (let i = 0; i < 6000 && z > 0 && x < 260; i++) {
    const sp = Math.hypot(vx, vz);
    vx += -k * sp * vx * dt; vz += (-G_IN - k * sp * vz) * dt;
    x += vx * dt; z += vz * dt;
    if (i % 6 === 0) pts.push([x, z]);
  }
  return pts;
}
function cellCenterHeight() { return PIVOT_Z + rotX(HIVE_TILT, 0, 18, 4)[2]; }

function refreshSetup() {
  const v = launchSpeedIn(S.rpm, S.flyD);
  $('velStat').innerHTML = `Velocidad de lanzamiento: ${ftps(v).toFixed(1)} ft/s<small>${(v / IN_PER_M).toFixed(2)} m/s · v = ½·π·D·RPM/60</small>`;
  const c = $('chart'), g = c.getContext('2d'), W = c.width, H = c.height;
  const pad = { l: 46, r: 16, t: 14, b: 36 }, maxX = 180, maxZ = 110;
  const X = x => pad.l + x / maxX * (W - pad.l - pad.r), Z = z => H - pad.b - z / maxZ * (H - pad.t - pad.b);
  g.clearRect(0, 0, W, H); g.font = '12px system-ui'; g.fillStyle = '#6b7280'; g.strokeStyle = '#eceef1'; g.lineWidth = 1;
  for (let x = 0; x <= maxX; x += 24) { g.beginPath(); g.moveTo(X(x), Z(0)); g.lineTo(X(x), Z(maxZ)); g.stroke(); g.fillText(x, X(x) - 8, H - pad.b + 16); }
  for (let z = 0; z <= maxZ; z += 12) { g.beginPath(); g.moveTo(X(0), Z(z)); g.lineTo(X(maxX), Z(z)); g.stroke(); g.fillText(z, 12, Z(z) + 4); }
  g.fillText('distancia horizontal al centro de la CELL (in)', W / 2 - 120, H - 4);
  g.save(); g.translate(11, H / 2 + 30); g.rotate(-Math.PI / 2); g.fillText('altura (in)', 0, 0); g.restore();
  const hc = cellCenterHeight();
  g.strokeStyle = '#1e8a3c'; g.setLineDash([6, 5]); g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(X(0), Z(hc)); g.lineTo(X(maxX), Z(hc)); g.stroke(); g.setLineDash([]);
  const notes = [];
  [['pollen', '#e0b400'], ['nectar', '#d6002a']].forEach(([t, col]) => {
    const pts = flight2D(t);
    g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.stroke();
    let apex = 0, cross = null, crossUp = null;
    for (let i = 1; i < pts.length; i++) {
      apex = Math.max(apex, pts[i][1]);
      if (pts[i - 1][1] < hc && pts[i][1] >= hc && crossUp === null) crossUp = pts[i][0];
      if (pts[i - 1][1] >= hc && pts[i][1] < hc) cross = pts[i][0];
    }
    if (cross !== null) { g.fillStyle = col; g.beginPath(); g.arc(X(cross), Z(hc), 5, 0, 7); g.fill(); }
    const name = PIECES[t].label;
    if (apex < hc) notes.push(`<b>${name}</b>: no alcanza la altura de la CELL (máx. ${apex.toFixed(0)} in) – sube RPM o ángulo.`);
    else notes.push(`<b>${name}</b>: cruza la altura de la CELL bajando a ≈ <b>${cross ? cross.toFixed(0) : '–'} in</b> (subiendo a ≈ ${crossUp ? crossUp.toFixed(0) : '–'} in). Altura máx. ${apex.toFixed(0)} in.`);
  });
  $('chartNote').innerHTML = `Centro de la abertura de la CELL hacia arriba: ≈ ${hc.toFixed(1)} in de altura. La abertura mira hacia afuera y hacia arriba (inclinada ${Math.round(90 - HIVE_TILT * 180 / Math.PI)}° respecto al piso), por eso conviene entrar bajando.<br>` + notes.join('<br>');
}

// ============================================================ THREE.JS – ESCENA
let renderer, scene, camera, root, sunLight;
let meshes = {};
const geoCache = {};
const matCache = {};
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0.05 }, opts));
  return matCache[key];
}
function boxMesh(w, d, h, color, x, y, z, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), mat(color, opts));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}
function vCyl(r, h, color, x, y, z, seg = 20, opts) { // cilindro vertical (eje z del campo)
  const g = new THREE.CylinderGeometry(r, r, h, seg); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat(color, opts)); m.position.set(x, y, z); m.castShadow = true; return m;
}
function rod(a, b, r, color) { // cilindro entre dos puntos (coords campo)
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.CylinderGeometry(r, r, len, 10);
  const m = new THREE.Mesh(g, mat(color, { metalness: 0.6, roughness: 0.35 }));
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  m.castShadow = true; return m;
}
function sphereGeo(r) { if (!geoCache[r]) geoCache[r] = new THREE.SphereGeometry(r, 20, 14); return geoCache[r]; }
function ballMesh(ball) {
  const m = new THREE.Mesh(sphereGeo(ball.r), mat(COLORS[ball.color], { roughness: 0.45 }));
  m.castShadow = true; return m;
}
function f2t(x, y, z) { return new THREE.Vector3(x - 72, z, y - 72); }

function initThree() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'three';
  $('game').prepend(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1e24);
  scene.fog = new THREE.Fog(0x1b1e24, 500, 1100);
  camera = new THREE.PerspectiveCamera(55, 1, 1, 3000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404650, 0.9));
  sunLight = new THREE.DirectionalLight(0xffffff, 1.6);
  sunLight.position.set(-60, 260, 120); sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 600 });
  scene.add(sunLight);
  // Raíz con coordenadas del campo: (x,y,z) → three (x-72, z, y-72)
  root = new THREE.Group(); root.matrixAutoUpdate = false;
  root.matrix.set(1, 0, 0, -72, 0, 0, 1, 0, 0, 1, 0, -72, 0, 0, 0, 1);
  scene.add(root);
  buildField();
  window.addEventListener('resize', onResize); onResize();
}
function onResize() {
  if (!renderer) return;
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
}

function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1152; const g = c.getContext('2d');
  const s = c.width / FIELD; g.translate(0, c.height); g.scale(s, -s); // dibujar en coordenadas del campo (flipY)
  g.fillStyle = '#6d7077'; g.fillRect(0, 0, 144, 144);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? '#686b72' : '#71747b'; g.fillRect(i * 24, j * 24, 24, 24); }
  g.strokeStyle = '#55585e'; g.lineWidth = 0.25;
  for (let i = 0; i <= 6; i++) { g.beginPath(); g.moveTo(i * 24, 0); g.lineTo(i * 24, 144); g.stroke(); g.beginPath(); g.moveTo(0, i * 24); g.lineTo(144, i * 24); g.stroke(); }
  const tape = (z, col) => { g.strokeStyle = col; g.lineWidth = 1.5; g.strokeRect(z.x0 + 0.75, z.y0 + 0.75, z.x1 - z.x0 - 1.5, z.y1 - z.y0 - 1.5); g.fillStyle = col + '33'; g.fillRect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0); };
  tape(ZONES.loadRed, '#e0103a'); tape(ZONES.loadBlue, '#2a6ae8');
  g.fillStyle = '#e0103a'; g.fillRect(0, 142, 23, 2);
  g.fillStyle = '#2a6ae8'; g.fillRect(121, 0, 23, 2);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildField() {
  // Piso exterior y áreas de alianza
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mat(0x2b2e34, { roughness: 0.95 }));
  outer.position.set(72, 72, -0.2); outer.receiveShadow = true; root.add(outer);
  const ar = new THREE.Mesh(new THREE.PlaneGeometry(54, 97), mat(0xb3192f, { roughness: 0.9, transparent: true, opacity: 0.55 }));
  ar.position.set(-27, 72, -0.1); root.add(ar);
  const ab = ar.clone(); ab.material = mat(0x1f4fb3, { roughness: 0.9, transparent: true, opacity: 0.55 }); ab.position.set(171, 72, -0.1); root.add(ab);
  // TILES
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(144, 144), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.95 }));
  floor.position.set(72, 72, 0); floor.receiveShadow = true; root.add(floor);
  // Perímetro (12 in de alto, policarbonato + perfil)
  const wallMat = { transparent: true, opacity: 0.28, roughness: 0.2 };
  [[72, -0.5, 145, 1], [72, 144.5, 145, 1], [-0.5, 72, 1, 145], [144.5, 72, 1, 145]].forEach(([x, y, w, d]) => {
    root.add(boxMesh(w, d, 12, 0xb9c6d6, x, y, 6, wallMat));
    root.add(boxMesh(w + (w > 1 ? 1 : 1.2), d + (d > 1 ? 1 : 1.2), 1.2, 0x9aa1aa, x, y, 12.2, { metalness: 0.7, roughness: 0.3 }));
  });
  // Mesa del público / etiqueta
  // FLOWERS
  state.flowers.forEach(f => { f.group = buildFlower(f); root.add(f.group); });
  // Frame del HIVE
  const frameCol = 0x8d949e;
  LEG_X.forEach(x => {
    root.add(rod([x, LEG_Y0, 0], [x, PIVOT_Y, PIVOT_Z], 0.9, frameCol));
    root.add(rod([x, LEG_Y1, 0], [x, PIVOT_Y, PIVOT_Z], 0.9, frameCol));
    root.add(rod([x, LEG_Y0, 0.6], [x, LEG_Y1, 0.6], 0.8, frameCol));
    const shp = new THREE.Shape([new THREE.Vector2(LEG_Y0 + 4, 2), new THREE.Vector2(LEG_Y1 - 4, 2), new THREE.Vector2(PIVOT_Y, PIVOT_Z - 8)]);
    const pg = new THREE.ShapeGeometry(shp); // en plano (y,z): rotar
    const pm = new THREE.Mesh(pg, mat(0xf2c200, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    // el ShapeGeometry está en XY; lo reorientamos: X→y, Y→z
    pm.geometry.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, x, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
    root.add(pm);
  });
  root.add(rod([LEG_X[0] - 1, PIVOT_Y, PIVOT_Z], [LEG_X[1] + 1, PIVOT_Y, PIVOT_Z], 1.1, frameCol));
  // HIVES
  Object.values(state.hives).forEach(h => { h.group = buildHive(h); root.add(h.group); });
  // NECTAR de reserva en las áreas de alianza
  meshes.reserve = { red: [], blue: [] };
  ['red', 'blue'].forEach(col => {
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(sphereGeo(1.8), mat(COLORS[col], { roughness: 0.45 }));
      const x = col === 'red' ? -14 : 158; m.position.set(x, 64 + i * 4, 1.8); root.add(m); meshes.reserve[col].push(m);
    }
  });
  // Robot
  meshes.robot = buildRobot(); root.add(meshes.robot);
  // Trayectoria prevista
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 600), 3));
  meshes.traj = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x22dd66 }));
  meshes.traj.frustumCulled = false; root.add(meshes.traj);
  meshes.trajEnd = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0x22dd66 }));
  root.add(meshes.trajEnd);
}

function buildFlower(f) {
  const g = new THREE.Group(); g.position.set(f.x, f.y, 0);
  const ringMat = mat(0xffffff, { roughness: 0.4 });
  [[0.5, 2.2], [FLOWER_MID_Z, 2.4], [FLOWER_TOP_Z, 2.4]].forEach(([z, r]) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.45, 8, 24), ringMat); t.position.z = z; t.castShadow = true; g.add(t);
  });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * 2.4, y = Math.sin(a) * 2.4;
    g.add(rod([x, y, FLOWER_MID_Z], [x, y, FLOWER_TOP_Z], 0.25, 0xdfe3e8));
  }
  // extrusión hacia la pared + respaldo
  const wx = Math.sign(f.x - 72) * (Math.abs(f.x - 72) > 60 ? 1 : 0), wy = Math.sign(f.y - 72) * (Math.abs(f.y - 72) > 60 ? 1 : 0);
  g.add(rod([wx * 3.2, wy * 3.2, 0.5], [wx * 3.2, wy * 3.2, FLOWER_TOP_Z + 1.2], 0.5, 0x9aa1aa));
  const pet = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.3, 20, 1, false, 0, Math.PI), mat(0xff8fb1, { side: THREE.DoubleSide }));
  pet.position.set(0, 0, FLOWER_TOP_Z + 0.6); pet.rotation.set(Math.PI / 2, Math.atan2(wy, wx), 0); g.add(pet);
  return g;
}

function buildHive(h) {
  const g = new THREE.Group(); g.position.set(h.x, PIVOT_Y, PIVOT_Z); g.rotation.x = h.phi;
  const col = COLORS[h.color];
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 22, 16), mat(0x777e88, { metalness: 0.6 }));
  hub.rotation.z = Math.PI / 2; g.add(hub);
  g.add(boxMesh(4, 13, 2, 0x555b63, 0, 0, 0));
  ['A', 'B'].forEach(c => {
    const s = c === 'A' ? 1 : -1;
    const toCell = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -s, 18 * s, 0, 1, 0, -3, 0, 0, 0, 1);
    const outer = PENT.map(([u, v]) => new THREE.Vector2(u * 1.12, v * 1.12 - 0.9));
    const shape = new THREE.Shape(outer);
    shape.holes.push(new THREE.Path(PENT.slice().reverse().map(([u, v]) => new THREE.Vector2(u, v))));
    const eg = new THREE.ExtrudeGeometry(shape, { depth: 12, bevelEnabled: false }); eg.applyMatrix4(toCell);
    const body = new THREE.Mesh(eg, mat(col, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.35 }));
    body.castShadow = true; g.add(body);
    const back = new THREE.ShapeGeometry(new THREE.Shape(PENT.map(([u, v]) => new THREE.Vector2(u, v))));
    back.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 6 * s, 0, 1, 0, -3, 0, 0, 0, 1));
    g.add(new THREE.Mesh(back, mat(col, { transparent: true, opacity: 0.8, side: THREE.DoubleSide })));
    const rimPts = PENT.map(([u, v]) => new THREE.Vector3(u, 18 * s, v - 3));
    const rim = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(rimPts), new THREE.LineBasicMaterial({ color: 0xffffff }));
    g.add(rim); h.cells[c].rim = rim;
  });
  return g;
}

function buildRobot() {
  const g = new THREE.Group();
  g.add(boxMesh(18, 18, 4, 0x2e3138, 0, 0, 3.5));                    // chasis
  g.add(boxMesh(18.6, 18.6, 2.6, COLORS.red, 0, 0, 2.6));            // bumpers
  [[-6, 9.3], [6, 9.3], [-6, -9.3], [6, -9.3]].forEach(([x, y]) => { // ruedas mecanum
    const w = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 1.6, 18), mat(0x111111, { roughness: 0.9 }));
    w.position.set(x, y, 2); w.castShadow = true; g.add(w);
  });
  g.add(boxMesh(15, 15, 6, 0x3a3e46, -1, 0, 8.5));                   // cuerpo
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 15, 14), mat(0x22c55e, { roughness: 0.5 }));
  roller.position.set(9.6, 0, 3); g.add(roller); g.userData.roller = roller;
  const tower = boxMesh(6, 12, 9, 0x4a4f58, -4, 0, 15); g.add(tower); // lanzador
  const fly = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 3, 20), mat(0xbfc5cc, { metalness: 0.7, roughness: 0.3 }));
  fly.position.set(-1, 0, 19.5); g.add(fly); g.userData.fly = fly;
  // flecha de frente
  const sh = new THREE.Shape([new THREE.Vector2(8, 0), new THREE.Vector2(1, 4.5), new THREE.Vector2(1, -4.5)]);
  const ar = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  ar.position.z = 11.6; g.add(ar);
  g.add(boxMesh(6, 18.2, 3, 0xffffff, 0, 0, 7.5)); // franja número de equipo
  return g;
}

// ============================================================ ESTADO DEL JUEGO
let state = freshState();
function freshState() {
  const hives = {
    red: { color: 'red', x: 60, phi: HIVE_TILT, up: 'A', tipping: null, tips: 0, cells: { A: { items: [] }, B: { items: [] } } },
    blue: { color: 'blue', x: 84, phi: -HIVE_TILT, up: 'B', tipping: null, tips: 0, cells: { A: { items: [] }, B: { items: [] } } },
  };
  return {
    phase: 'idle', t: 0, countdown: 3, settle: 0,
    balls: [], hives,
    flowers: FLOWERS_DEF.map(f => ({ x: f.x, y: f.y, lower: [], stack: [] })),
    reserve: { red: 5, blue: 5 }, pendingNectar: [],
    robot: { x: 9.6, y: 64, h: 0, vx: 0, vy: 0, w: 0, held: [], intake: true, fireCd: 0, intakeCd: 0, flowerCd: 0, disabled: false },
    fouls: { red: 0 }, foulLog: [],
    stats: { shots: 0, clear: 0, rim: 0, placed: 0 },
    unlocked: false, warned20: false, camMode: 0, preview: true, rpm: 3000,
    events: [],
  };
}

function newBall(type, color, x, y, z) {
  const p = PIECES[type];
  const b = { type, color, r: p.r, m: p.m, x, y, z, vx: 0, vy: 0, vz: 0, where: 'free', shot: null };
  b.mesh = ballMesh(b); root.add(b.mesh);
  return b;
}
function setFree(b, x, y, z, vx = 0, vy = 0, vz = 0) {
  Object.assign(b, { x, y, z, vx, vy, vz, where: 'free' }); root.add(b.mesh);
  if (!state.balls.includes(b)) state.balls.push(b);
}
function removeFree(b) { const i = state.balls.indexOf(b); if (i >= 0) state.balls.splice(i, 1); }

function setupMatch() {
  // limpiar mallas de la partida anterior
  const old = [];
  root.traverse(o => { if (o.userData && o.userData.isBall) old.push(o); });
  old.forEach(o => o.parent.remove(o));
  Object.values(state.hives).forEach(h => root.remove(h.group));
  state.flowers.forEach(f => root.remove(f.group));
  const camMode = state.camMode;
  state = freshState(); state.camMode = camMode;
  state.preview = S.preview; state.rpm = S.rpm;
  state.flowers.forEach(f => { f.group = buildFlower(f); root.add(f.group); });
  Object.values(state.hives).forEach(h => { h.group = buildHive(h); root.add(h.group); });
  const mk = (t, c, x, y, z) => { const b = newBall(t, c, x, y, z); b.mesh.userData.isBall = true; return b; };
  // 4 POLLEN en cada FLOWER (parte baja)
  state.flowers.forEach(f => { for (let i = 0; i < 4; i++) f.lower.push(mk('pollen', 'yellow', 0, 0, 0)); });
  // GARDENS: 4 POLLEN en línea desde la esquina más cercana a su área de alianza
  for (let i = 0; i < 4; i++) {
    setFree(mk('pollen', 'yellow', 0, 0, 0), 1.5 + i * 2.85, 142.6, 1.4);
    setFree(mk('pollen', 'yellow', 0, 0, 0), 142.5 - i * 2.85, 1.4, 1.4);
  }
  // 3 NECTAR en cada CELL hacia arriba
  for (let i = 0; i < 3; i++) {
    state.hives.red.cells.A.items.push(mk('nectar', 'red', 0, 0, 0));
    state.hives.blue.cells.B.items.push(mk('nectar', 'blue', 0, 0, 0));
  }
  // Pre-carga del robot (4 POLLEN). Robots ausentes: sus 4 POLLEN van al centro de su LOADING ZONE contra la pared
  for (let i = 0; i < 4; i++) state.robot.held.push(mk('pollen', 'yellow', 0, 0, 0));
  // (1 compañero rojo ausente → 4 POLLEN; 2 robots azules ausentes → 8 POLLEN)
  for (let i = 0; i < 4; i++) {
    setFree(mk('pollen', 'yellow', 0, 0, 0), 1.5, 32.3 + i * 2.9, 1.4);
    setFree(mk('pollen', 'yellow', 0, 0, 0), 142.5, 103.3 + i * 2.9, 1.4);
    setFree(mk('pollen', 'yellow', 0, 0, 0), 139.6, 103.3 + i * 2.9, 1.4);
  }
  meshes.reserve.red.forEach(m => m.visible = true); meshes.reserve.blue.forEach(m => m.visible = true);
  layoutContainers();
}

// Coloca mallas de elementos que están dentro de la CELL, FLOWER o robot
function layoutContainers() {
  Object.values(state.hives).forEach(h => ['A', 'B'].forEach(c => {
    const s = c === 'A' ? 1 : -1;
    h.cells[c].items.forEach((b, i) => {
      h.group.add(b.mesh);
      const col = i % 3, row = Math.floor(i / 3) % 2, lay = Math.floor(i / 6);
      b.mesh.position.set(-5.5 + col * 5.5, s * (8.5 + row * 4.5), -3 + b.r + lay * 3.4);
      b.mesh.visible = lay < 3;
    });
  }));
  state.flowers.forEach(f => {
    let z = 0.6;
    f.lower.forEach(b => { f.group.add(b.mesh); b.mesh.position.set(0, 0, z + b.r); z += b.r * 2; });
    z = FLOWER_MID_Z - 0.5;
    f.stack.forEach(b => { f.group.add(b.mesh); b.mesh.position.set(0, 0, z + b.r); z += b.r * 2; });
  });
  state.robot.held.forEach((b, i) => {
    meshes.robot.add(b.mesh);
    b.mesh.position.set(4.5 - i * 4.1, 0, 11.6 + b.r);
  });
}

// ============================================================ HIVE – abertura y TIP
const cellSign = c => (c === 'A' ? 1 : -1);
function hiveToWorld(h, lx, ly, lz) { const p = rotX(h.phi, lx, ly, lz); return [h.x + p[0], PIVOT_Y + p[1], PIVOT_Z + p[2]]; }
function worldToHive(h, x, y, z) { return rotX(-h.phi, x - h.x, y - PIVOT_Y, z - PIVOT_Z); }
function openingCenter(h) { return hiveToWorld(h, 0, 18 * cellSign(h.up), 4); }
function cellMass(cell) { return cell.items.reduce((a, b) => a + b.m, 0); }

// Revisa si un segmento de vuelo cruza la abertura de alguna CELL hacia arriba
function checkOpenings(px, py, pz, x, y, z, r) {
  for (const h of Object.values(state.hives)) {
    if (h.tipping) continue;
    const s = cellSign(h.up);
    const a = worldToHive(h, px, py, pz), b = worldToHive(h, x, y, z);
    const da = s * a[1] - 18, db = s * b[1] - 18;
    if (da > 0 && db <= 0) {
      const f = da / (da - db);
      const u = a[0] + (b[0] - a[0]) * f, v = a[2] + (b[2] - a[2]) * f + 3;
      const sd = pentSignedDist(u, v);
      if (sd >= r) return { hive: h, res: 'clear', u, v };
      if (sd > -r) return { hive: h, res: 'rim', u, v };
      if (Math.abs(u) < 12.5 && v > -2.5 && v < 16.5) return { hive: h, res: 'body', u, v };
    }
  }
  return null;
}

function enterCell(b, h) {
  removeFree(b); b.where = 'cell';
  h.cells[h.up].items.push(b);
  layoutContainers();
  if (cellMass(h.cells[h.up]) >= S.tipMass) startTip(h);
}
function startTip(h) {
  h.tipping = { t: 0, from: h.phi, to: -h.phi, dumped: false, oldUp: h.up };
  sfx('tip');
}
function updateHive(h, dt) {
  if (!h.tipping) return;
  const T = h.tipping; T.t += dt;
  const k = Math.min(1, T.t / 0.8), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  h.phi = T.from + (T.to - T.from) * e;
  if (!T.dumped && k > 0.45) { // la CELL que baja vacía su contenido
    T.dumped = true;
    const s = cellSign(T.oldUp), items = h.cells[T.oldUp].items.splice(0);
    items.forEach(b => {
      const p = b.mesh.position, w = hiveToWorld(h, p.x, p.y, p.z);
      setFree(b, w[0], w[1], w[2], rand(-25, 25), s * rand(25, 70), rand(-10, 25));
    });
  }
  if (k >= 1) {
    h.phi = T.to; h.up = T.oldUp === 'A' ? 'B' : 'A'; h.tipping = null; h.tips++;
    if (h.color === 'red') {
      toast('¡HIVE TIP! +20', 'gold');
      if (state.reserve.red > 0 && !state.unlocked) { state.reserve.red--; queueNectar('red', 1.2); toast('El HUMAN PLAYER ingresa 1 NECTAR en tu LOADING ZONE', 'info'); }
    } else toast('El HIVE azul hizo TIP (punto para el rival)', 'bad');
    // si la nueva CELL ya tiene masa suficiente, vuelve a voltear
    if (cellMass(h.cells[h.up]) >= S.tipMass) startTip(h);
  }
}
function queueNectar(color, delay) { state.pendingNectar.push({ color, t: delay }); }
function spawnNectar(color) {
  const z = color === 'red' ? ZONES.loadRed : ZONES.loadBlue;
  const b = newBall('nectar', color, 0, 0, 0); b.mesh.userData.isBall = true;
  setFree(b, rand(z.x0 + 2.5, z.x1 - 2.5), rand(z.y0 + 3, z.y1 - 3), 14, rand(-10, 10), rand(-10, 10), 0);
  const res = meshes.reserve[color].find(m => m.visible); if (res) res.visible = false;
}

// ============================================================ ROBOT
function robotForward() { return [Math.cos(state.robot.h), Math.sin(state.robot.h)]; }
function launchOrigin() {
  const R = state.robot, [fx, fy] = robotForward();
  return [R.x - fx * 1, R.y - fy * 1, S.launchHeight];
}
function launchVel(type, noisy) {
  const R = state.robot;
  let v = launchSpeedIn(state.rpm, S.flyD), ang = S.launchAngle, aim = S.aimOffset;
  if (noisy) { v *= 1 + gauss() * S.velSD / 100; ang += gauss() * S.angSD; aim += gauss() * S.aimSD; }
  const yaw = R.h + aim * Math.PI / 180, pit = ang * Math.PI / 180;
  return [v * Math.cos(pit) * Math.cos(yaw) + R.vx, v * Math.cos(pit) * Math.sin(yaw) + R.vy, v * Math.sin(pit)];
}
function launch() {
  const R = state.robot;
  if (R.disabled || R.fireCd > 0 || !R.held.length) return;
  const b = R.held.shift();
  const o = launchOrigin(), v = launchVel(b.type, true);
  setFree(b, o[0], o[1], o[2], v[0], v[1], v[2]);
  b.shot = 'pending'; state.stats.shots++;
  R.fireCd = S.fireDelay; layoutContainers(); sfx('shoot');
}
function nearFlower() {
  const R = state.robot, [fx, fy] = robotForward();
  let best = null, bd = 1e9;
  state.flowers.forEach(f => {
    const dx = f.x - R.x, dy = f.y - R.y, d = Math.hypot(dx, dy);
    const facing = (dx * fx + dy * fy) / (d || 1);
    if (d < ROBOT_HALF + FLOWER_R + 7 && facing > Math.cos(40 * Math.PI / 180) && d < bd) { best = f; bd = d; }
  });
  return best;
}
function placeInFlower() {
  const R = state.robot; if (R.disabled || !R.held.length) return;
  const f = nearFlower();
  if (!f) { toast('Acércate de frente a una FLOWER para colocar', ''); return; }
  if (f.stack.length >= FLOWER_CAP) { toast('Esa FLOWER está llena', 'bad'); return; }
  const b = R.held.shift(); b.where = 'flower'; f.stack.push(b); state.stats.placed++;
  if (b.type === 'nectar' && !S.practice && state.t > 60) {
    state.fouls.red += 20; state.foulLog.push('G410: NECTAR en FLOWER antes de 1:00');
    toast('MAJOR FOUL (G410): NECTAR antes de 1:00 → +20 al rival', 'bad'); sfx('foul');
  } else toast(`${PIECES[b.type].label} colocado en la FLOWER`, 'good');
  layoutContainers();
}
function dropItem() {
  const R = state.robot; if (R.disabled || !R.held.length) return;
  const b = R.held.shift(), [fx, fy] = robotForward();
  setFree(b, R.x + fx * (ROBOT_HALF + b.r + 0.6), R.y + fy * (ROBOT_HALF + b.r + 0.6), 6, R.vx + fx * 15, R.vy + fy * 15, 0);
  layoutContainers();
}
function cycleHeld() { const R = state.robot; if (R.held.length > 1) { R.held.push(R.held.shift()); layoutContainers(); } }

function updateRobot(dt, inp) {
  const R = state.robot;
  R.fireCd = Math.max(0, R.fireCd - dt); R.intakeCd = Math.max(0, R.intakeCd - dt); R.flowerCd = Math.max(0, R.flowerCd - dt);
  let tx = 0, ty = 0, tw = 0;
  if (!R.disabled) {
    const [cfx, cfy] = camForward();
    const rx = -cfy, ry = cfx; // derecha = adelante rotado +90°
    let mx = inp.strafe, my = inp.fwd; const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    tx = (cfx * my + rx * mx) * S.maxSpeed; ty = (cfy * my + ry * mx) * S.maxSpeed;
    tw = inp.turn * S.turnRate * Math.PI / 180;
  }
  const dvx = tx - R.vx, dvy = ty - R.vy, dv = Math.hypot(dvx, dvy), maxDv = S.accel * dt * (R.disabled ? 3 : 1);
  if (dv > maxDv) { R.vx += dvx / dv * maxDv; R.vy += dvy / dv * maxDv; } else { R.vx = tx; R.vy = ty; }
  const dw = tw - R.w, maxDw = 14 * dt * 1.2 * Math.max(1, S.turnRate / 180);
  R.w += clamp(dw, -maxDw, maxDw);
  R.x += R.vx * dt; R.y += R.vy * dt; R.h = wrapAng(R.h + R.w * dt);
  // colisiones: patas del frame y FLOWERS (robot ≈ círculo de 10.5 in)
  const rr = 10.5;
  LEG_X.forEach(lx => {
    const cx = clamp(R.x, lx - 1.2, lx + 1.2), cy = clamp(R.y, LEG_Y0, LEG_Y1);
    const dx = R.x - cx, dy = R.y - cy, d = Math.hypot(dx, dy);
    if (d < rr) { const nx = d ? dx / d : Math.sign(R.x - lx) || 1, ny = d ? dy / d : 0; R.x = cx + nx * rr; R.y = cy + ny * rr; const vn = R.vx * nx + R.vy * ny; if (vn < 0) { R.vx -= vn * nx; R.vy -= vn * ny; } }
  });
  state.flowers.forEach(f => {
    const dx = R.x - f.x, dy = R.y - f.y, d = Math.hypot(dx, dy), m = rr + FLOWER_R - 2;
    if (d < m) { const nx = dx / d, ny = dy / d; R.x = f.x + nx * m; R.y = f.y + ny * m; const vn = R.vx * nx + R.vy * ny; if (vn < 0) { R.vx -= vn * nx; R.vy -= vn * ny; } }
  });
  // paredes (extensión del cuadrado rotado)
  const e = ROBOT_HALF * (Math.abs(Math.cos(R.h)) + Math.abs(Math.sin(R.h)));
  if (R.x < e) { R.x = e; R.vx = Math.max(0, R.vx); } if (R.x > FIELD - e) { R.x = FIELD - e; R.vx = Math.min(0, R.vx); }
  if (R.y < e) { R.y = e; R.vy = Math.max(0, R.vy); } if (R.y > FIELD - e) { R.y = FIELD - e; R.vy = Math.min(0, R.vy); }
  // recoger POLLEN desde la base de una FLOWER
  if (!R.disabled && R.intake && R.held.length < MAX_HELD && R.flowerCd <= 0) {
    const f = nearFlower();
    if (f) {
      let b = null;
      if (f.lower.length) b = f.lower.shift();
      else if (f.stack.length && f.stack[0].type === 'pollen') b = f.stack.shift();
      if (b) { b.where = 'held'; R.held.push(b); R.flowerCd = 0.55; layoutContainers(); sfx('pick'); }
    }
  }
}

// ============================================================ ELEMENTOS LIBRES
function updateBalls(dt) {
  const R = state.robot, [fx, fy] = robotForward();
  const cs = Math.cos(R.h), sn = Math.sin(R.h);
  for (let i = state.balls.length - 1; i >= 0; i--) {
    const b = state.balls[i];
    const onFloor = b.z <= b.r + 0.05 && Math.abs(b.vz) < 1;
    if (!onFloor) { // vuelo con arrastre
      const k = dragK(b.type), sp = Math.hypot(b.vx, b.vy, b.vz);
      const px = b.x, py = b.y, pz = b.z;
      b.vx += -k * sp * b.vx * dt; b.vy += -k * sp * b.vy * dt; b.vz += (-G_IN - k * sp * b.vz) * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.z > 20) {
        const hit = checkOpenings(px, py, pz, b.x, b.y, b.z, b.r);
        if (hit) {
          if (hit.res === 'clear') {
            if (b.shot === 'pending') { state.stats.clear++; if (hit.hive.color === 'red') toast('¡Entrada limpia!', 'good'); }
            b.shot = 'done'; enterCell(b, hit.hive); sfx('score'); continue;
          } else {
            const s = cellSign(hit.hive.up), n = rotX(hit.hive.phi, 0, s, 0);
            const vn = b.vx * n[0] + b.vy * n[1] + b.vz * n[2];
            b.vx = (b.vx - 2 * vn * n[0]) * 0.4; b.vy = (b.vy - 2 * vn * n[1]) * 0.4; b.vz = (b.vz - 2 * vn * n[2]) * 0.4;
            b.x = px; b.y = py; b.z = pz;
            if (b.shot === 'pending') { b.shot = 'done'; state.stats.rim++; if (hit.hive.color === 'red') toast(hit.res === 'rim' ? 'Rebotó en el borde' : 'Golpeó la CELL por fuera', 'bad'); }
            sfx('rim');
          }
        }
      }
      if (b.z < b.r) {
        b.z = b.r;
        if (b.shot === 'pending') b.shot = 'done';
        b.vz = Math.abs(b.vz) > 25 ? -b.vz * 0.35 : 0;
        b.vx *= 0.7; b.vy *= 0.7;
      }
    } else { // rodando
      b.z = b.r; b.vz = 0;
      const damp = Math.exp(-2.2 * dt); b.vx *= damp; b.vy *= damp;
      if (Math.hypot(b.vx, b.vy) < 0.8) { b.vx = 0; b.vy = 0; }
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    // paredes
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.45; } if (b.x > FIELD - b.r) { b.x = FIELD - b.r; b.vx = -Math.abs(b.vx) * 0.45; }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * 0.45; } if (b.y > FIELD - b.r) { b.y = FIELD - b.r; b.vy = -Math.abs(b.vy) * 0.45; }
    if (b.z < 14) {
      // patas del frame y FLOWERS
      LEG_X.forEach(lx => { if (b.y > LEG_Y0 && b.y < LEG_Y1 && Math.abs(b.x - lx) < 1.2 + b.r) { const s = Math.sign(b.x - lx) || 1; b.x = lx + s * (1.2 + b.r); b.vx = s * Math.abs(b.vx) * 0.4; } });
      state.flowers.forEach(f => { const dx = b.x - f.x, dy = b.y - f.y, d = Math.hypot(dx, dy), m = FLOWER_R + b.r - 1; if (d < m && d > 0) { b.x = f.x + dx / d * m; b.y = f.y + dy / d * m; } });
      // robot: recoger con el intake o empujar
      const dx = b.x - R.x, dy = b.y - R.y, lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs, ext = ROBOT_HALF + b.r;
      if (b.shot !== 'pending' && b.z < 8 && Math.abs(lx) < ext + 1.6 && Math.abs(ly) < ext) {
        const canTake = b.type === 'pollen' || b.color === 'red';
        if (R.intake && !R.disabled && lx > 0 && Math.abs(ly) < 7.5 && R.held.length < MAX_HELD && R.intakeCd <= 0 && canTake && b.z < 6) {
          removeFree(b); b.where = 'held'; b.shot = null; R.held.push(b); R.intakeCd = 0.14; layoutContainers(); sfx('pick'); continue;
        }
        if (!canTake && lx > 0 && Math.abs(ly) < 7.5 && R.intake && !b.warned) { b.warned = true; toast('G408: no puedes controlar NECTAR rival', 'bad'); }
        if (Math.abs(lx) < ext && Math.abs(ly) < ext) {
          const pxx = ext - Math.abs(lx), pyy = ext - Math.abs(ly);
          let nlx = lx, nly = ly;
          if (pxx < pyy) nlx = Math.sign(lx) * ext; else nly = Math.sign(ly) * ext;
          b.x = R.x + nlx * cs - nly * sn; b.y = R.y + nlx * sn + nly * cs;
          b.vx = R.vx * 1.05; b.vy = R.vy * 1.05;
        }
      }
    }
  }
  // separación entre elementos en el piso
  const fl = state.balls.filter(b => b.z < 8);
  for (let i = 0; i < fl.length; i++) for (let j = i + 1; j < fl.length; j++) {
    const a = fl[i], c = fl[j], dx = c.x - a.x, dy = c.y - a.y, m = a.r + c.r, d2 = dx * dx + dy * dy;
    if (d2 < m * m && d2 > 1e-6) {
      const d = Math.sqrt(d2), o = (m - d) / 2, nx = dx / d, ny = dy / d;
      a.x -= nx * o; a.y -= ny * o; c.x += nx * o; c.y += ny * o;
    }
  }
}

// ============================================================ TRAYECTORIA PREVISTA
function predictShot() {
  const R = state.robot; if (!R.held.length) return null;
  const type = R.held[0].type, k = dragK(type), r = PIECES[type].r;
  let [x, y, z] = launchOrigin(), [vx, vy, vz] = launchVel(type, false);
  const pts = [[x, y, z]], dt = 1 / 240; let res = 'miss', hiveColor = null;
  for (let i = 0; i < 900; i++) {
    const sp = Math.hypot(vx, vy, vz), px = x, py = y, pz = z;
    vx += -k * sp * vx * dt; vy += -k * sp * vy * dt; vz += (-G_IN - k * sp * vz) * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    if (i % 2 === 0) pts.push([x, y, z]);
    if (z > 20) { const hit = checkOpenings(px, py, pz, x, y, z, r); if (hit) { res = hit.res; hiveColor = hit.hive.color; pts.push([x, y, z]); break; } }
    if (z < r || x < 0 || x > FIELD || y < 0 || y > FIELD) break;
  }
  return { pts, res, hiveColor };
}

// ============================================================ PUNTAJE
function computeScore() {
  const out = {};
  ['red', 'blue'].forEach(col => {
    const h = state.hives[col], upCell = h.tipping ? h.tipping.oldUp : h.up;
    out[col] = { tips: h.tips, cell: h.cells[upCell].items.length, bottom: 0, owned: 0, ownedN: 0, garden: 0, park: 0, foulsFor: 0 };
  });
  state.flowers.forEach(f => {
    const nec = f.stack.filter(b => b.type === 'nectar');
    if (!nec.length) return;
    out[nec[0].color].bottom += 5;
    const owner = nec[nec.length - 1].color;
    out[owner].owned += 2 * f.stack.length; out[owner].ownedN += f.stack.length;
  });
  state.balls.forEach(b => {
    if (b.z > 6) return;
    if (rectOverlapCircle(ZONES.gardenRed, b.x, b.y, b.r)) out.red.garden++;
    if (rectOverlapCircle(ZONES.gardenBlue, b.x, b.y, b.r)) out.blue.garden++;
  });
  if (robotInZone(ZONES.loadRed)) out.red.park = 5;
  out.blue.foulsFor = state.fouls.red;
  ['red', 'blue'].forEach(col => {
    const o = out[col];
    o.total = o.tips * 20 + o.cell * 2 + o.bottom + o.owned + o.garden + o.park + o.foulsFor;
  });
  return out;
}
function robotInZone(z) { // SAT entre el cuadrado rotado del robot y el rectángulo de la zona
  const R = state.robot, c = Math.cos(R.h), s = Math.sin(R.h);
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [R.x + (a * c - b * s) * ROBOT_HALF, R.y + (a * s + b * c) * ROBOT_HALF]);
  const zc = [[z.x0, z.y0], [z.x1, z.y0], [z.x1, z.y1], [z.x0, z.y1]];
  const axes = [[1, 0], [0, 1], [c, s], [-s, c]];
  return axes.every(([ax, ay]) => {
    const p1 = corners.map(p => p[0] * ax + p[1] * ay), p2 = zc.map(p => p[0] * ax + p[1] * ay);
    return Math.max(...p1) >= Math.min(...p2) && Math.max(...p2) >= Math.min(...p1);
  });
}

// ============================================================ ENTRADA
const keys = {};
let padPrev = [];
window.addEventListener('keydown', e => {
  if ($('game').classList.contains('hidden')) return;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (keys[e.code]) return; keys[e.code] = true;
  onAction(e.code);
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function onAction(code) {
  if (code === 'KeyP' || code === 'Escape') { togglePause(); return; }
  if (code === 'KeyC') { state.camMode = (state.camMode + 1) % 3; toast(['Cámara: piloto (área de alianza)', 'Cámara: seguimiento', 'Cámara: cenital'][state.camMode], 'info'); return; }
  if (code === 'KeyT') { state.preview = !state.preview; return; }
  if (state.phase !== 'play') return;
  if (code === 'Space') launch();
  if (code === 'KeyI') { state.robot.intake = !state.robot.intake; }
  if (code === 'KeyR' || code === 'KeyF') placeInFlower();
  if (code === 'KeyG') dropItem();
  if (code === 'Tab') cycleHeld();
  if (code === 'ArrowUp') changeRpm(100);
  if (code === 'ArrowDown') changeRpm(-100);
}
function changeRpm(d) { state.rpm = clamp(state.rpm + d, 500, 8000); }
function readInput() {
  const inp = { fwd: 0, strafe: 0, turn: 0 };
  if (keys.KeyW) inp.fwd += 1; if (keys.KeyS) inp.fwd -= 1;
  if (keys.KeyD) inp.strafe += 1; if (keys.KeyA) inp.strafe -= 1;
  if (keys.KeyE || keys.ArrowRight) inp.turn += 1; if (keys.KeyQ || keys.ArrowLeft) inp.turn -= 1;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = pads && [...pads].find(p => p);
  if (gp) {
    const dz = v => Math.abs(v) < 0.12 ? 0 : v;
    inp.strafe += dz(gp.axes[0] || 0); inp.fwd -= dz(gp.axes[1] || 0); inp.turn += dz(gp.axes[2] || 0);
    const pressed = gp.buttons.map(b => b.pressed || b.value > 0.5);
    const edge = i => pressed[i] && !padPrev[i];
    if (edge(9)) togglePause();
    if (state.phase === 'play') {
      if (edge(0) || edge(7)) launch();
      if (edge(2)) placeInFlower();
      if (edge(1)) dropItem();
      if (edge(3)) cycleHeld();
      if (edge(4)) state.robot.intake = !state.robot.intake;
      if (edge(12)) changeRpm(100);
      if (edge(13)) changeRpm(-100);
    }
    padPrev = pressed;
  }
  inp.fwd = clamp(inp.fwd, -1, 1); inp.strafe = clamp(inp.strafe, -1, 1); inp.turn = clamp(inp.turn, -1, 1);
  return inp;
}

// ============================================================ CÁMARA
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camInit = false;
function camForward() {
  if (state.camMode === 2) return [0, -1];          // cenital: arriba de la pantalla = pared trasera
  if (state.camMode === 1) return robotForward();    // seguimiento: controles relativos al robot
  const d = new THREE.Vector3(); camera.getWorldDirection(d);
  const fx = d.x, fy = d.z, L = Math.hypot(fx, fy) || 1;
  return [fx / L, fy / L];
}
function updateCamera(dt) {
  const R = state.robot; let pos, look;
  if (state.camMode === 0) { pos = f2t(-40, 72, 80); look = f2t(80, 72, 16); camera.up.set(0, 1, 0); }
  else if (state.camMode === 1) {
    const [fx, fy] = robotForward();
    pos = f2t(R.x - fx * 46, R.y - fy * 46, 42); look = f2t(R.x + fx * 30, R.y + fy * 30, 10); camera.up.set(0, 1, 0);
  } else { pos = f2t(72, 74, 235); look = f2t(72, 72, 0); camera.up.set(0, 0, -1); }
  const k = camInit ? 1 - Math.exp(-dt * (state.camMode === 1 ? 6 : 10)) : 1; camInit = true;
  camPos.lerp(pos, k); camLook.lerp(look, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
}

// ============================================================ AUDIO
let actx = null;
function sfx(kind) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const tone = (f, d, type = 'sine', vol = 0.08, when = 0) => {
      const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, actx.currentTime + when); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + when + d);
      o.connect(g).connect(actx.destination); o.start(actx.currentTime + when); o.stop(actx.currentTime + when + d + 0.02);
    };
    if (kind === 'shoot') tone(220, 0.08, 'square', 0.03);
    else if (kind === 'pick') tone(660, 0.05, 'sine', 0.04);
    else if (kind === 'score') { tone(880, 0.1); tone(1320, 0.12, 'sine', 0.07, 0.08); }
    else if (kind === 'rim') tone(160, 0.12, 'triangle', 0.06);
    else if (kind === 'tip') { tone(523, 0.15, 'triangle', 0.1); tone(659, 0.15, 'triangle', 0.1, 0.12); tone(784, 0.25, 'triangle', 0.1, 0.24); }
    else if (kind === 'foul') tone(110, 0.4, 'sawtooth', 0.06);
    else if (kind === 'bell') { tone(988, 0.5, 'sine', 0.09); tone(988, 0.5, 'sine', 0.09, 0.35); tone(988, 0.5, 'sine', 0.09, 0.7); }
    else if (kind === 'chime') { tone(784, 0.4); tone(1047, 0.6, 'sine', 0.08, 0.2); }
    else if (kind === 'whistle') tone(1500, 0.6, 'sine', 0.07);
    else if (kind === 'buzzer') tone(140, 1.2, 'sawtooth', 0.08);
    else if (kind === 'beep') tone(600, 0.15, 'sine', 0.08);
  } catch (e) {}
}

// ============================================================ HUD
function toast(msg, cls) {
  const d = document.createElement('div'); d.className = 'toast ' + (cls || ''); d.textContent = msg;
  const box = $('toasts'); box.appendChild(d);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  setTimeout(() => { d.style.opacity = 0; d.style.transform = 'translateY(-8px)'; }, 2200);
  setTimeout(() => d.remove(), 2800);
}
let lastPred = null, hudTimer = 0;
function updateHud() {
  const R = state.robot, sc = computeScore();
  const tm = $('timer');
  if (S.practice) { tm.textContent = fmtTime(state.t); tm.className = ''; }
  else { tm.textContent = fmtTime(state.t); tm.className = state.t <= 20 ? 'crit' : state.t <= 60 ? 'warn' : ''; }
  $('phaseLab').textContent = state.phase === 'countdown' ? 'PREPARADOS' : state.phase === 'settle' || state.phase === 'done' ? 'FIN' : S.practice ? 'PRÁCTICA' : state.t <= 60 ? 'FLOWERS desbloqueadas' : 'TELEOP';
  $('scoreRed').textContent = sc.red.total;
  $('tipLab').textContent = `TIPS ${sc.red.tips}`;
  const hb = $('heldBox'); hb.innerHTML = '';
  for (let i = 0; i < MAX_HELD; i++) {
    const b = R.held[i], d = document.createElement('div');
    d.className = 'ball' + (b ? (b.type === 'pollen' ? ' small' : '') : ' empty');
    if (b) d.style.background = CSS_COL[b.color];
    if (i === 0 && b) d.style.outline = '2px solid #fff', d.style.outlineOffset = '2px';
    hb.appendChild(d);
  }
  $('intakeLab').textContent = R.intake ? 'ON' : 'OFF'; $('intakeLab').style.color = R.intake ? '#4ade80' : '#f87171';
  const v = launchSpeedIn(state.rpm, S.flyD);
  $('rpmLab').textContent = state.rpm; $('velLab').textContent = ftps(v).toFixed(1) + ' ft/s';
  const oc = openingCenter(state.hives.red);
  $('distLab').textContent = Math.hypot(oc[0] - R.x, oc[1] - R.y).toFixed(0) + ' in';
  const pl = $('predLab');
  if (!lastPred) { pl.textContent = R.held.length ? '–' : 'sin carga'; pl.style.color = '#fff'; }
  else if (lastPred.res === 'clear' && lastPred.hiveColor === 'red') { pl.textContent = 'Entrada limpia'; pl.style.color = '#4ade80'; }
  else if (lastPred.res === 'clear') { pl.textContent = 'CELL rival'; pl.style.color = '#f87171'; }
  else if (lastPred.res === 'rim') { pl.textContent = 'Borde'; pl.style.color = '#fbbf24'; }
  else { pl.textContent = 'Fallo'; pl.style.color = '#f87171'; }
  $('shotLab').textContent = `${state.stats.shots} / ${state.stats.clear}`;
  $('resLab').textContent = state.reserve.red;
}
function drawMinimap() {
  const c = $('minimap'), g = c.getContext('2d'), s = c.width / 160, o = 8 * s;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  g.setTransform(s, 0, 0, s, o, o);
  g.fillStyle = '#5f636a'; g.fillRect(0, 0, 144, 144);
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 0.4;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 24, 0); g.lineTo(i * 24, 144); g.moveTo(0, i * 24); g.lineTo(144, i * 24); g.stroke(); }
  const zr = (z, col) => { g.fillStyle = col; g.fillRect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0); };
  zr(ZONES.loadRed, 'rgba(224,16,58,.45)'); zr(ZONES.loadBlue, 'rgba(42,106,232,.45)');
  zr({ x0: 0, x1: 23, y0: 141, y1: 144 }, '#e0103a'); zr({ x0: 121, x1: 144, y0: 0, y1: 3 }, '#2a6ae8');
  g.fillStyle = '#9aa1aa'; LEG_X.forEach(x => g.fillRect(x - 1, LEG_Y0, 2, LEG_Y1 - LEG_Y0));
  Object.values(state.hives).forEach(h => ['A', 'B'].forEach(cn => {
    const s2 = cellSign(cn), up = !h.tipping && h.up === cn;
    g.fillStyle = h.color === 'red' ? (up ? '#ff4d6a' : 'rgba(224,16,58,.35)') : (up ? '#4d8bff' : 'rgba(42,106,232,.35)');
    g.fillRect(h.x - 10, PIVOT_Y + (s2 > 0 ? 6 : -18), 20, 12);
    if (up) { g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(h.x - 10, PIVOT_Y + s2 * 18); g.lineTo(h.x + 10, PIVOT_Y + s2 * 18); g.stroke(); }
  }));
  state.flowers.forEach(f => { g.fillStyle = '#ff8fb1'; g.beginPath(); g.arc(f.x, f.y, 4, 0, 7); g.fill(); g.fillStyle = '#222'; g.font = '5px sans-serif'; g.fillText(f.stack.length, f.x - 1.5, f.y + 1.8); });
  state.balls.forEach(b => { g.fillStyle = CSS_COL[b.color]; g.globalAlpha = b.z > 6 ? 0.6 : 1; g.beginPath(); g.arc(b.x, b.y, b.r * 1.15, 0, 7); g.fill(); });
  g.globalAlpha = 1;
  if (state.preview && lastPred) { g.strokeStyle = lastPred.res === 'clear' && lastPred.hiveColor === 'red' ? '#22dd66' : '#ff5a6e'; g.lineWidth = 0.8; g.beginPath(); lastPred.pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }
  const R = state.robot; g.save(); g.translate(R.x, R.y); g.rotate(R.h);
  g.fillStyle = '#d6002a'; g.fillRect(-9, -9, 18, 18); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(9, 0); g.lineTo(1, 5); g.lineTo(1, -5); g.fill(); g.restore();
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `${5 * s}px sans-serif`; g.fillText('PÚBLICO', c.width / 2 - 14 * s, c.height - 1.5 * s);
}

// ============================================================ BUCLE PRINCIPAL
let lastT = 0, acc = 0, running = false, paused = false;
function startGame() {
  $('setup').classList.add('hidden'); $('game').classList.remove('hidden');
  if (!renderer) initThree(); else onResize();
  newMatch();
  if (!running) { running = true; lastT = performance.now(); requestAnimationFrame(loop); }
}
function newMatch() {
  setupMatch();
  state.phase = 'countdown'; state.countdown = 3; state.t = S.practice ? 0 : MATCH_TIME;
  paused = false; $('pauseOv').classList.add('hidden'); $('resultOv').classList.add('hidden');
  $('toasts').innerHTML = ''; camInit = false; lastBeep = 4;
}
function togglePause() {
  if (state.phase === 'done' || $('game').classList.contains('hidden')) return;
  paused = !paused; $('pauseOv').classList.toggle('hidden', !paused);
}
let lastBeep = 4;
function step(dt) {
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== lastBeep && n > 0) { lastBeep = n; sfx('beep'); }
    $('bigmsg').textContent = n > 0 ? n : '¡YA!';
    if (state.countdown <= 0) { state.phase = 'play'; sfx('bell'); setTimeout(() => { if (state.phase === 'play') $('bigmsg').textContent = ''; }, 700); }
  } else if (state.phase === 'play') {
    if (S.practice) state.t += dt;
    else {
      const before = state.t; state.t -= dt;
      if (before > 60 && state.t <= 60) unlockEndgame();
      if (before > 20 && state.t <= 20) { sfx('whistle'); toast('¡Últimos 20 segundos! Vuelve a tu LOADING ZONE para PARK', 'gold'); }
      if (state.t <= 0) { state.t = 0; endMatch(); }
    }
  } else if (state.phase === 'settle') {
    state.settle -= dt;
    if (state.settle <= 0 && !Object.values(state.hives).some(h => h.tipping)) showResults();
  }
  if (state.phase === 'play' || state.phase === 'settle') {
    const inp = state.phase === 'play' ? readInput() : { fwd: 0, strafe: 0, turn: 0 };
    updateRobot(dt, inp);
    updateBalls(dt);
    Object.values(state.hives).forEach(h => updateHive(h, dt));
    state.pendingNectar.forEach(p => p.t -= dt);
    state.pendingNectar.filter(p => p.t <= 0).forEach(p => spawnNectar(p.color));
    state.pendingNectar = state.pendingNectar.filter(p => p.t > 0);
  } else if (state.phase === 'countdown') readInput();
}
function unlockEndgame() {
  state.unlocked = true; sfx('chime');
  toast('1:00 – FLOWERS desbloqueadas. Entra todo el NECTAR restante', 'gold');
  for (let i = 0; i < state.reserve.red; i++) queueNectar('red', 0.8 + i * 0.6);
  state.reserve.red = 0;
}
function endMatch() {
  state.phase = 'settle'; state.settle = 2.5; state.robot.disabled = true;
  sfx('buzzer'); $('bigmsg').textContent = 'FIN';
}
function finishEarly() { paused = false; $('pauseOv').classList.add('hidden'); state.robot.disabled = true; state.phase = 'settle'; state.settle = 1.5; $('bigmsg').textContent = 'FIN'; }
function showResults() {
  state.phase = 'done'; $('bigmsg').textContent = '';
  const sc = computeScore(), r = sc.red;
  const rows = [
    ['HIVE TIPS', r.tips, r.tips * 20],
    ['Elementos en tu CELL hacia arriba', r.cell, r.cell * 2],
    ['Bonus NECTAR inferior (FLOWER)', r.bottom / 5, r.bottom],
    ['Elementos en FLOWERS propias', r.ownedN, r.owned],
    ['Elementos en tu GARDEN', r.garden, r.garden],
    ['PARK en LOADING ZONE', r.park ? 'Sí' : 'No', r.park],
  ];
  $('resTable').innerHTML = '<tr><td><b>Logro</b></td><td class="n"><b>Cant.</b></td><td class="p">Puntos</td></tr>' +
    rows.map(([a, n, p]) => `<tr><td>${a}</td><td class="n">${n}</td><td class="p">${p}</td></tr>`).join('') +
    `<tr class="total"><td><b>Total alianza roja</b></td><td></td><td class="p">${r.total}</td></tr>`;
  const acc = state.stats.shots ? Math.round(100 * state.stats.clear / state.stats.shots) : 0;
  $('resSub').textContent = `${S.practice ? 'Modo práctica · ' + fmtTime(state.t) + ' jugados' : 'TELEOP 2:00'} · ${state.stats.shots} lanzamientos, ${state.stats.clear} entradas limpias (${acc}%)`;
  const rp = [
    ['POLLINATOR 1 RP (≥4 TIPS)', r.tips >= 4],
    ['POLLINATOR 2 RP (≥7 TIPS)', r.tips >= 7],
    ['SWARM RP (LEAVE+PARK ≥16, requiere AUTO y alianza)', r.park >= 16],
  ];
  $('rpBox').innerHTML = rp.map(([t, on]) => `<span class="${on ? 'on' : ''}">${on ? '✔ ' : ''}${t}</span>`).join('');
  $('resNote').innerHTML = (state.fouls.red ? `<b style="color:#d6002a">Faltas: ${state.foulLog.join(', ')} → +${state.fouls.red} puntos al rival.</b><br>` : '') +
    `Puntos del lado azul (sin robots): ${sc.blue.total} (GARDEN azul, NECTAR en su CELL y faltas). Solo se simula el TELEOP con tu robot; los puntos de AUTO (LEAVE, PARK, TIPS) no están incluidos.`;
  $('resultOv').classList.remove('hidden'); sfx('chime');
}

function render() {
  const R = state.robot, rb = meshes.robot;
  rb.position.set(R.x, R.y, 0); rb.rotation.z = R.h;
  rb.userData.roller.rotation.y += R.intake && !R.disabled ? 0.4 : 0;
  rb.userData.fly.rotation.y += state.rpm / 3000 * 0.6;
  state.balls.forEach(b => b.mesh.position.set(b.x, b.y, b.z));
  Object.values(state.hives).forEach(h => {
    h.group.rotation.x = h.phi;
    ['A', 'B'].forEach(c => { h.cells[c].rim.material.color.set(!h.tipping && h.up === c ? 0xffffff : 0x666666); });
  });
  // trayectoria
  const tr = meshes.traj, te = meshes.trajEnd;
  lastPred = (state.phase === 'play' || state.phase === 'countdown') ? predictShot() : null;
  if (state.preview && lastPred) {
    const arr = tr.geometry.attributes.position.array, n = Math.min(lastPred.pts.length, 600);
    for (let i = 0; i < n; i++) { arr[i * 3] = lastPred.pts[i][0]; arr[i * 3 + 1] = lastPred.pts[i][1]; arr[i * 3 + 2] = lastPred.pts[i][2]; }
    tr.geometry.setDrawRange(0, n); tr.geometry.attributes.position.needsUpdate = true;
    const good = lastPred.res === 'clear' && lastPred.hiveColor === 'red';
    const col = good ? 0x22dd66 : lastPred.res === 'rim' ? 0xffbb22 : 0xff4466;
    tr.material.color.set(col); te.material.color.set(col);
    const e = lastPred.pts[n - 1]; te.position.set(e[0], e[1], e[2]);
    tr.visible = te.visible = true;
  } else tr.visible = te.visible = false;
  renderer.render(scene, camera);
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (!$('game').classList.contains('hidden')) {
    if (!paused && state.phase !== 'done') {
      acc += dt; const h = 1 / 240; let n = 0;
      while (acc >= h && n < 20) { step(h); acc -= h; n++; }
      if (n === 20) acc = 0;
    }
    updateCamera(dt);
    render();
    hudTimer -= dt; if (hudTimer <= 0) { updateHud(); hudTimer = 0.06; }
    drawMinimap();
  }
  requestAnimationFrame(loop);
}

// ============================================================ BOTONES
$('btnResume').onclick = togglePause;
$('btnRestart').onclick = () => newMatch();
$('btnFinish').onclick = finishEarly;
$('btnSettings').onclick = backToSetup;
$('btnAgain').onclick = () => newMatch();
$('btnBack').onclick = backToSetup;
function backToSetup() {
  paused = false; $('pauseOv').classList.add('hidden'); $('resultOv').classList.add('hidden');
  state.phase = 'idle'; $('game').classList.add('hidden'); $('setup').classList.remove('hidden'); $('bigmsg').textContent = '';
  initSetup();
}

// Gancho de depuración/pruebas (no afecta el juego)
window.__sim = {
  get state() { return state; }, S: () => S, keys,
  advance(sec) { const h = 1 / 240; for (let i = 0; i < sec / h; i++) step(h); render(); updateHud(); drawMinimap(); },
  renderMs() { const t = performance.now(); render(); return performance.now() - t; },
};
initSetup();
})();
