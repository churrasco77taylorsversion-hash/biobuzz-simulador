/* BIOBUZZ – Simulador de match (TELEOP 2:00)
 * Coordenadas del campo en pulgadas (como el manual):
 *   x: 0 (pared ROJA, izquierda) → 144 (pared AZUL)
 *   y: 0 (pared trasera)         → 144 (lado del público)
 *   z: altura sobre las TILES
 * Heading de un robot: ángulo desde +x hacia +y (en la vista cenital, + = sentido horario).
 * Las velocidades del robot se configuran en m/s y m/s² y se convierten internamente a in/s.
 */
(() => {
'use strict';
const tr = (k, v) => I18N.t(k, v);
const theme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
function hc(k) { const L = theme() === 'light'; return { good: L ? '#15803d' : '#4ade80', bad: L ? '#c8102e' : '#f87171', warn: L ? '#b45309' : '#fbbf24', alt: L ? '#b85a14' : '#ffab5c' }[k]; }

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
const ROBOT_R = 10.5;                  // radio de colisión aproximado
const MAX_HELD = 4;                    // G407
const MATCH_TIME = 120;
const HIVE_TILT = 25 * Math.PI / 180;  // inclinación estable de cada HIVE
const PIVOT_Y = 72, PIVOT_Z = 43.95;
const LEG_X = [72 - 24.73, 72 + 24.73]; // patas del frame (ancho 49.46 in)
const LEG_Y0 = 72 - 19.47, LEG_Y1 = 72 + 19.47;
const PENT = [[-10, 0], [10, 0], [10, 8], [0, 14], [-10, 8]]; // abertura de la CELL (u, v)
const ZONES = {
  loadRed:  { x0: 0, x1: 11, y0: 25, y1: 48 },
  loadBlue: { x0: 133, x1: 144, y0: 96, y1: 119 },
  gardenRed:  { x0: 0, x1: 23, y0: 142, y1: 144 },
  gardenBlue: { x0: 121, x1: 144, y0: 0, y1: 2 },
};
const LOAD = { red: ZONES.loadRed, blue: ZONES.loadBlue };
const GARDEN = { red: ZONES.gardenRed, blue: ZONES.gardenBlue };
const FLOWERS_DEF = [{ x: 48, y: 4 }, { x: 140, y: 48 }, { x: 96, y: 140 }, { x: 4, y: 96 }];
const FLOWER_R = 4, FLOWER_MID_Z = 12, FLOWER_TOP_Z = 21.5, FLOWER_CAP = 6;
const ALLIANCE_ES = { red: 'roja', blue: 'azul' };

// Bots: lanzador fijo y fiable; el nivel cambia velocidad y precisión
const BOT_LAUNCH = { launchHeight: 12, launchAngle: 65, flyD: 90, rpm: 2350, aimOffset: 0 };
const BOT_LEVELS = {
  easy:   { speed: 0.9, accel: 2.5, turn: 150, aimSD: 3.0, velSD: 4, angSD: 2.0, fire: 0.9, think: 0.9, grab: 0.4, place: 1.2, label: 'Fácil' },
  normal: { speed: 1.3, accel: 3.5, turn: 210, aimSD: 1.5, velSD: 2, angSD: 1.0, fire: 0.6, think: 0.55, grab: 0.25, place: 0.8, label: 'Normal' },
  hard:   { speed: 1.7, accel: 4.5, turn: 270, aimSD: 0.6, velSD: 1, angSD: 0.5, fire: 0.4, think: 0.35, grab: 0.15, place: 0.5, label: 'Difícil' },
};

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
    { k: 'maxSpeedMs', l: 'Velocidad máxima (m/s)', min: 0.3, max: 3.5, step: 0.05, d: 1.5 },
    { k: 'accelMs', l: 'Aceleración (m/s²)', min: 0.5, max: 12, step: 0.1, d: 4 },
    { k: 'turnRate', l: 'Velocidad de giro máx. (°/s)', min: 45, max: 540, step: 5, d: 220 },
    { k: 'fireDelay', l: 'Tiempo entre lanzamientos (s)', min: 0.1, max: 2, step: 0.05, d: 0.4 },
    { k: 'intakeTime', l: 'Tiempo para agarrar cada pelota del piso (s)', min: 0, max: 3, step: 0.05, d: 0.25 },
    { k: 'placeTime', l: 'Tiempo para colocar en la FLOWER (s)', min: 0, max: 5, step: 0.1, d: 0.8 },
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
  s.preview = true; s.practice = false; s.bots = 'none'; s.botLevel = 'normal'; s.drive = 'mecanum'; s.intakeMode = 'auto'; s.pickTypes = 'both';
  s.plAlliance = 'red'; s.plShooter = 'yes'; s.plAuto = 'shoot'; s.plFlower = 'yes'; s.plPull = 'yes'; s.plPartner = 'unknown';
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    // ajustes antiguos en in/s → m/s
    if (saved.maxSpeed != null && saved.maxSpeedMs == null) saved.maxSpeedMs = +(saved.maxSpeed / IN_PER_M).toFixed(2);
    if (saved.accel != null && saved.accelMs == null) saved.accelMs = +(saved.accel / IN_PER_M).toFixed(1);
    delete saved.maxSpeed; delete saved.accel;
    Object.assign(s, saved);
  } catch (e) {}
  ALLSPEC.forEach(p => { s[p.k] = clamp(+s[p.k], p.min, p.max); if (isNaN(s[p.k])) s[p.k] = p.d; });
  return s;
}
function saveSettings() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }

// Velocidad de salida: un flywheel → la pieza sale a la mitad de la velocidad superficial
function launchSpeedIn(rpm, flyD) { return 0.5 * Math.PI * (flyD / 1000) * rpm / 60 * IN_PER_M; }
const ms = vIn => vIn / IN_PER_M;
const ftps = vIn => vIn / 12;

// ============================================================ UTILIDADES
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const wrapAng = a => Math.atan2(Math.sin(a), Math.cos(a));
const fmtTime = t => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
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
    m = Math.min(m, ((u - a[0]) * (-ey) + (v - a[1]) * ex) / L);
  }
  return m;
}
function rectOverlapCircle(z, x, y, r) { return x + r > z.x0 && x - r < z.x1 && y + r > z.y0 && y - r < z.y1; }

// ============================================================ PANTALLA DE AJUSTES
function buildForm(containerId, list) {
  const box = $(containerId); box.innerHTML = '';
  list.forEach(p => {
    const f = document.createElement('div'); f.className = 'field';
    f.innerHTML = `<label>${tr('p_' + p.k)}</label><div class="row"><input type="range" min="${p.min}" max="${p.max}" step="${p.step}"><input type="number" min="${p.min}" max="${p.max}" step="${p.step}"></div>`;
    const [rg, nb] = f.querySelectorAll('input');
    const fill = () => rg.style.setProperty('--p', ((rg.value - p.min) / (p.max - p.min) * 100) + '%');
    rg.value = nb.value = S[p.k]; fill();
    const set = v => { v = clamp(parseFloat(v), p.min, p.max); if (isNaN(v)) return; S[p.k] = v; rg.value = v; fill(); saveSettings(); refreshSetup(); };
    rg.addEventListener('input', () => { nb.value = rg.value; set(rg.value); });
    nb.addEventListener('change', () => set(nb.value));
    box.appendChild(f);
  });
}
function initSetup() {
  applyLang();
  buildForm('formLaunch', SPEC.launch);
  buildForm('formRobot', SPEC.robot);
  buildForm('formGame', SPEC.game);
  $('optPreview').checked = S.preview; $('optPractice').checked = S.practice;
  $('optPreview').onchange = e => { S.preview = e.target.checked; saveSettings(); refreshSetup(); };
  $('optPractice').onchange = e => { S.practice = e.target.checked; saveSettings(); refreshSetup(); };
  [['drive', 'drive'], ['intakeMode', 'intakeMode'], ['pickTypes', 'pickTypes'], ['plAlliance', 'plAlliance'], ['plShooter', 'plShooter'], ['plAuto', 'plAuto'], ['plFlower', 'plFlower'], ['plPull', 'plPull'], ['plPartner', 'plPartner'], ['bots', 'bots'], ['level', 'botLevel']].forEach(([name, key]) => {
    document.querySelectorAll(`input[name=${name}]`).forEach(r => {
      r.checked = r.value === S[key];
      r.onchange = () => { if (r.checked) { S[key] = r.value; saveSettings(); refreshSetup(); } };
    });
  });
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === b.dataset.tab));
  });
  $('btnDefaults').onclick = () => { try { localStorage.removeItem(STORE_KEY); } catch (e) {} S = loadSettings(); initSetup(); };
  $('btnStart').onclick = () => { matchStart = null; demo = null; startGame(); };
  $('btnGoPlan').onclick = () => $('planner').scrollIntoView({ behavior: 'smooth' });
  $('btnGoMatch').onclick = () => $('match').scrollIntoView({ behavior: 'smooth' });
  const runDemo = mode => { if (!plan) renderPlan(); matchStart = plan.start; demo = { mode }; startGame(); if (plan.blue) toast(tr('tBlueMirror'), 'info'); };
  $('btnTryPlan').onclick = () => runDemo('robot');
  $('btnTryAlliance').onclick = () => runDemo('alliance');
  $('btnTheme').onclick = () => setTheme(theme() === 'light' ? 'dark' : 'light');
  $('btnLang').onclick = () => { I18N.lang = I18N.lang === 'en' ? 'es' : 'en'; initSetup(); };
  refreshSetup();
}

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
function applyLang() {
  document.documentElement.lang = I18N.lang;
  document.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = tr(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach(e => { e.title = tr(e.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-alt]').forEach(e => { e.alt = tr(e.dataset.i18nAlt); });
  $('langTxt').textContent = I18N.lang === 'en' ? 'Español' : 'English';
  $('btnLang').setAttribute('aria-label', tr('langSwitch'));
  updateThemeBtn();
}
function updateThemeBtn() {
  const light = theme() === 'light';
  $('themeIc').textContent = light ? '☾' : '☀';
  $('themeTxt').textContent = tr(light ? 'themeDark' : 'themeLight');
}
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('redstoners-theme', t); } catch (e) {}
  updateThemeBtn(); refreshSetup(); applySceneTheme();
}
function renderKeys() {
  const k = s => s.split(' ').map(x => `<kbd>${x}</kbd>`).join('');
  const tank = S.drive === 'tank';
  const rows = [
    tank ? [k('W S'), tr('cTankDrive')] : [k('W A S D'), tr('cMecDrive')],
    tank ? [k('A D') + ' ' + k('Q E'), tr('cTurn')] : [k('Q E') + ' ' + k('← →'), tr('cTurn')],
    [k(tr('kSpace')), tr('cShoot')],
    S.intakeMode === 'auto' ? [k('I'), tr('cIntake')] : [k('Shift') + ' ' + k('J'), tr(S.intakeMode === 'manual' ? 'cHold' : 'cHoldFlower')],
    [k('R'), tr('cPlace')],
    [k('G'), tr('cDrop')],
    [k('Tab'), tr('cCycle')],
    [k('↑ ↓'), tr('cRpm')],
    [k('1') + '–' + k('4') + ' ' + k('C'), tr('cCams')],
    [tr('kWheel') + ' · ' + k('+ −'), tr('cZoom')],
    [tr('kDrag'), tr('cOrbit', { k: k('0') })],
    [k('T') + ' ' + k('P'), tr('cMisc')],
  ];
  $('keysBox').innerHTML = rows.map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('');
  $('padNote').textContent = tr('padNote', { move: tr(tank ? 'padTank' : 'padMec'), intake: tr(S.intakeMode === 'auto' ? 'padAuto' : 'padHold') });
}
function cellCenterHeight() { return PIVOT_Z + rotX(HIVE_TILT, 0, 18, 4)[2]; }

function refreshSetup() {
  const v = launchSpeedIn(S.rpm, S.flyD);
  $('velStat').innerHTML = `<div class="big">${ms(v).toFixed(2)} m/s</div><small>${tr('velSub', { ft: ftps(v).toFixed(1) })}</small>`;
  const lvl = tr('lvl')[S.botLevel] || tr('lvl').normal;
  $('chips').innerHTML = [
    `<b>${ms(v).toFixed(2)} m/s</b> ${tr('chipShot')}`,
    `<b>${S.drive === 'tank' ? 'Tank' : 'Mecanum'}</b> · ${S.maxSpeedMs.toFixed(2)} m/s`,
    (tr('chipIntake')[S.intakeMode] || '') + (tr('chipPick')[S.pickTypes] || ''),
    `<b>${tr('chipBots')[S.bots]}</b>${S.bots === 'none' ? '' : ' · ' + lvl}`,
  ].map(x => `<span class="chip">${x}</span>`).join('');
  $('driveHint').textContent = tr(S.drive === 'tank' ? 'hintTank' : 'hintMecanum');
  $('intakeHint').textContent = tr('hintIntake')[S.intakeMode];
  $('pickHint').textContent = tr('hintPick')[S.pickTypes];
  renderKeys();
  schedulePlan();
  const cs = getComputedStyle(document.documentElement), cv = n => cs.getPropertyValue(n).trim();
  const cGrid = cv('--chart-grid') || '#26305a', cText = cv('--chart-text') || '#9aa6c8', cCell = cv('--chart-cell') || '#4ade80';
  const c = $('chart'), g = c.getContext('2d'), W = c.width, H = c.height;
  const pad = { l: 46, r: 16, t: 14, b: 36 }, maxX = 180, maxZ = 110;
  const X = x => pad.l + x / maxX * (W - pad.l - pad.r), Z = z => H - pad.b - z / maxZ * (H - pad.t - pad.b);
  g.clearRect(0, 0, W, H); g.font = '12px Inter, system-ui'; g.fillStyle = cText; g.strokeStyle = cGrid; g.lineWidth = 1;
  for (let x = 0; x <= maxX; x += 24) { g.beginPath(); g.moveTo(X(x), Z(0)); g.lineTo(X(x), Z(maxZ)); g.stroke(); g.fillText(x, X(x) - 8, H - pad.b + 16); }
  for (let z = 0; z <= maxZ; z += 12) { g.beginPath(); g.moveTo(X(0), Z(z)); g.lineTo(X(maxX), Z(z)); g.stroke(); g.fillText(z, 12, Z(z) + 4); }
  g.textAlign = 'center'; g.fillText(tr('axisX'), (pad.l + W - pad.r) / 2, H - 4);
  g.save(); g.translate(11, H / 2); g.rotate(-Math.PI / 2); g.fillText(tr('axisZ'), 0, 0); g.restore(); g.textAlign = 'left';
  const hcell = cellCenterHeight();
  g.strokeStyle = cCell; g.setLineDash([6, 5]); g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(X(0), Z(hcell)); g.lineTo(X(maxX), Z(hcell)); g.stroke(); g.setLineDash([]);
  const notes = [];
  [['pollen', '#e8b800'], ['nectar', '#ff4a4a']].forEach(([type, col]) => {
    const pts = flight2D(type);
    g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.stroke();
    let apex = 0, cross = null, crossUp = null;
    for (let i = 1; i < pts.length; i++) {
      apex = Math.max(apex, pts[i][1]);
      if (pts[i - 1][1] < hcell && pts[i][1] >= hcell && crossUp === null) crossUp = pts[i][0];
      if (pts[i - 1][1] >= hcell && pts[i][1] < hcell) cross = pts[i][0];
    }
    if (cross !== null) { g.fillStyle = col; g.fillRect(X(cross) - 5, Z(hcell) - 5, 10, 10); }
    g.fillStyle = cText;
    const name = PIECES[type].label;
    if (apex < hcell) notes.push(tr('noteLow', { n: name, m: apex.toFixed(0) }));
    else notes.push(tr('noteCross', { n: name, d: cross ? cross.toFixed(0) : '–', u: crossUp ? crossUp.toFixed(0) : '–', m: apex.toFixed(0) }));
  });
  $('chartNote').innerHTML = tr('noteHead', { h: hcell.toFixed(1), a: Math.round(90 - HIVE_TILT * 180 / Math.PI) }) + '<br>' + notes.join('<br>');
}

// ============================================================ THREE.JS – ESCENA
let renderer, scene, camera, root, sunLight;
const meshes = {};
const geoCache = {}, matCache = {};
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0.05 }, opts));
  return matCache[key];
}
function boxMesh(w, d, h, color, x, y, z, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), mat(color, opts));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}
function rod(a, b, r, color) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, va.distanceTo(vb), 10), mat(color, { metalness: 0.6, roughness: 0.35 }));
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  m.castShadow = true; return m;
}
function sphereGeo(r) { if (!geoCache[r]) geoCache[r] = new THREE.SphereGeometry(r, 20, 14); return geoCache[r]; }
function ballMesh(ball) {
  const m = new THREE.Mesh(sphereGeo(ball.r), mat(COLORS[ball.color], { roughness: 0.45 }));
  m.castShadow = true; m.userData.isBall = true; return m;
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
  scene.fog = new THREE.Fog(0x1b1e24, 600, 1400);
  camera = new THREE.PerspectiveCamera(55, 1, 1, 4000);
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
  initCameraControls();
  window.addEventListener('resize', onResize); onResize();
  applySceneTheme();
}
function applySceneTheme() {
  if (!scene) return;
  const light = theme() === 'light', bg = light ? 0xd3d9e3 : 0x1b1e24;
  scene.background.set(bg); scene.fog.color.set(bg);
  if (meshes.outer) meshes.outer.material.color.set(light ? 0xb3bac7 : 0x2b2e34);
}
function onResize() {
  if (!renderer) return;
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
}

function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1152; const g = c.getContext('2d');
  const s = c.width / FIELD; g.translate(0, c.height); g.scale(s, -s);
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
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), mat(0x2b2e34, { roughness: 0.95 }));
  outer.position.set(72, 72, -0.2); outer.receiveShadow = true; root.add(outer); meshes.outer = outer;
  const ar = new THREE.Mesh(new THREE.PlaneGeometry(54, 97), mat(0xb3192f, { roughness: 0.9, transparent: true, opacity: 0.55 }));
  ar.position.set(-27, 72, -0.1); root.add(ar);
  const ab = new THREE.Mesh(new THREE.PlaneGeometry(54, 97), mat(0x1f4fb3, { roughness: 0.9, transparent: true, opacity: 0.55 }));
  ab.position.set(171, 72, -0.1); root.add(ab);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(144, 144), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.95 }));
  floor.position.set(72, 72, 0); floor.receiveShadow = true; root.add(floor);
  const wallMat = { transparent: true, opacity: 0.28, roughness: 0.2 };
  [[72, -0.5, 145, 1], [72, 144.5, 145, 1], [-0.5, 72, 1, 145], [144.5, 72, 1, 145]].forEach(([x, y, w, d]) => {
    root.add(boxMesh(w, d, 12, 0xb9c6d6, x, y, 6, wallMat));
    root.add(boxMesh(w + 1, d + 1, 1.2, 0x9aa1aa, x, y, 12.2, { metalness: 0.7, roughness: 0.3 }));
  });
  const frameCol = 0x8d949e;
  LEG_X.forEach(x => {
    root.add(rod([x, LEG_Y0, 0], [x, PIVOT_Y, PIVOT_Z], 0.9, frameCol));
    root.add(rod([x, LEG_Y1, 0], [x, PIVOT_Y, PIVOT_Z], 0.9, frameCol));
    root.add(rod([x, LEG_Y0, 0.6], [x, LEG_Y1, 0.6], 0.8, frameCol));
    const shp = new THREE.Shape([new THREE.Vector2(LEG_Y0 + 4, 2), new THREE.Vector2(LEG_Y1 - 4, 2), new THREE.Vector2(PIVOT_Y, PIVOT_Z - 8)]);
    const pg = new THREE.ShapeGeometry(shp);
    pg.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, x, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)); // X→y, Y→z
    root.add(new THREE.Mesh(pg, mat(0xf2c200, { transparent: true, opacity: 0.35, side: THREE.DoubleSide })));
  });
  root.add(rod([LEG_X[0] - 1, PIVOT_Y, PIVOT_Z], [LEG_X[1] + 1, PIVOT_Y, PIVOT_Z], 1.1, frameCol));
  meshes.reserve = { red: [], blue: [] };
  ['red', 'blue'].forEach(col => {
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(sphereGeo(1.8), mat(COLORS[col], { roughness: 0.45 }));
      m.position.set(col === 'red' ? -14 : 158, 64 + i * 4, 1.8); root.add(m); meshes.reserve[col].push(m);
    }
  });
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
  const [wx, wy] = flowerWallDir(f);
  g.add(rod([wx * 3.2, wy * 3.2, 0.5], [wx * 3.2, wy * 3.2, FLOWER_TOP_Z + 1.2], 0.5, 0x9aa1aa));
  const pet = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.3, 20, 1, false, 0, Math.PI), mat(0xff8fb1, { side: THREE.DoubleSide }));
  pet.position.set(0, 0, FLOWER_TOP_Z + 0.6); pet.rotation.set(Math.PI / 2, Math.atan2(wy, wx), 0); g.add(pet);
  return g;
}
function flowerWallDir(f) { // dirección desde la FLOWER hacia su pared
  if (f.y < 10) return [0, -1]; if (f.y > 134) return [0, 1]; if (f.x < 10) return [-1, 0]; return [1, 0];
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
    const shape = new THREE.Shape(PENT.map(([u, v]) => new THREE.Vector2(u * 1.12, v * 1.12 - 0.9)));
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

function buildRobot(R) {
  const g = new THREE.Group();
  g.add(boxMesh(18, 18, 4, 0x2e3138, 0, 0, 3.5));
  g.add(boxMesh(18.6, 18.6, 2.6, COLORS[R.color], 0, 0, 2.6));
  if (R.drive === 'tank') { // orugas
    [9.4, -9.4].forEach(y => {
      g.add(boxMesh(18, 2, 3.4, 0x151515, 0, y, 1.9, { roughness: 0.95 }));
      for (let x = -7.5; x <= 7.5; x += 2.5) g.add(boxMesh(0.7, 2.2, 3.6, 0x2b2b2b, x, y, 1.9));
    });
  } else {
    [[-6, 9.3], [6, 9.3], [-6, -9.3], [6, -9.3]].forEach(([x, y]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 1.6, 18), mat(0x111111, { roughness: 0.9 }));
      w.position.set(x, y, 2); w.castShadow = true; g.add(w);
    });
  }
  g.add(boxMesh(15, 15, 6, R.isPlayer ? 0x3a3e46 : 0x4b4f57, -1, 0, 8.5));
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 15, 14), mat(0x22c55e, { roughness: 0.5 }));
  roller.position.set(9.6, 0, 3); g.add(roller); g.userData.roller = roller;
  g.add(boxMesh(6, 12, 9, 0x4a4f58, -4, 0, 15));
  const fly = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 3, 20), mat(0xbfc5cc, { metalness: 0.7, roughness: 0.3 }));
  fly.position.set(-1, 0, 19.5); g.add(fly); g.userData.fly = fly;
  const sh = new THREE.Shape([new THREE.Vector2(8, 0), new THREE.Vector2(1, 4.5), new THREE.Vector2(1, -4.5)]);
  const ar = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: R.isPlayer ? 0xffffff : 0x9aa1aa }));
  ar.position.z = 11.6; g.add(ar);
  g.add(boxMesh(6, 18.2, 3, R.isPlayer ? 0xffffff : COLORS[R.color], 0, 0, 7.5));
  if (R.isPlayer) { // marcador sobre tu robot
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4, 16), new THREE.MeshBasicMaterial({ color: 0xffe14d }));
    cone.rotation.x = -Math.PI / 2; cone.position.z = 30; g.add(cone); g.userData.marker = cone;
  }
  return g;
}

// ============================================================ ESTADO DEL JUEGO
let state = null;
function makeRobot(color, x, y, h, opts) {
  const R = { color, x, y, h, vx: 0, vy: 0, w: 0, held: [], grab: null, place: null, intake: true, fireCd: 0, intakeCd: 0, flowerCd: 0, disabled: false,
    isPlayer: !!opts.player, isBot: !opts.player, name: opts.name, x0: x, y0: y };
  if (R.isPlayer) {
    R.maxSpeed = S.maxSpeedMs * IN_PER_M; R.accel = S.accelMs * IN_PER_M; R.turnRate = S.turnRate; R.fireDelay = S.fireDelay; R.intakeTime = S.intakeTime; R.placeTime = S.placeTime; R.pickTypes = S.pickTypes;
    R.drive = S.drive; R.intakeMode = S.intakeMode; R.intake = S.intakeMode === 'auto';
  } else {
    R.drive = 'mecanum'; R.intakeMode = 'auto'; R.pickTypes = 'both';
    const L = BOT_LEVELS[S.botLevel] || BOT_LEVELS.normal; R.level = L;
    R.maxSpeed = L.speed * IN_PER_M; R.accel = L.accel * IN_PER_M; R.turnRate = L.turn; R.fireDelay = L.fire; R.intakeTime = L.grab; R.placeTime = L.place;
    R.ai = { mode: 'idle', think: rand(0.1, 0.4), goal: null, stuckT: 0, escape: null };
  }
  return R;
}
function freshState() {
  const ms0 = matchStart || { x: 9.6, y: 64, h: 0 };
  const robots = [makeRobot('red', ms0.x, ms0.y, ms0.h, { player: true, name: tr('you') })];
  if (demo) {
    const me = robots[0];
    me.cap = { shooter: plan.shooter && !!plan.red.s1, flower: S.plFlower === 'yes', pull: S.plPull === 'yes', floor: S.intakeMode !== 'none',
      spots: plan.red.s1 ? { A: plan.red.s1, B: plan.red.s2 } : null, useS2: plan.useS2, auto: plan.auto, L: plLaunch() };
    me.level = { think: 0.2 }; me.intake = true;
    me.ai = { mode: 'idle', think: 0, goal: null, stuckT: 0, escape: null };
    if (demo.mode === 'alliance') {
      const ps = plan.red.pStart || { x: 9.6, y: 112, h: 0 };
      const mate = makeRobot('red', ps.x, ps.y, ps.h, { name: tr('partner') });
      const sh = S.plPartner !== 'none';
      mate.cap = { shooter: sh, flower: true, pull: true, floor: true, spots: null, auto: sh ? 'shoot' : 'park' };
      robots.push(mate);
    }
  } else {
  if (S.bots === 'partner' || S.bots === 'full') robots.push(makeRobot('red', 9.6, 112, 0, { name: tr('partner') }));
  if (S.bots === 'rivals' || S.bots === 'full') {
    robots.push(makeRobot('blue', 134.4, 80, Math.PI, { name: tr('rival', { n: 1 }) }));
    robots.push(makeRobot('blue', 134.4, 34, Math.PI, { name: tr('rival', { n: 2 }) }));
  }
  }
  return {
    phase: 'idle', t: 0, countdown: 3, settle: 0,
    balls: [], robots, player: robots[0],
    hives: {
      red: { color: 'red', x: 60, phi: HIVE_TILT, up: 'A', tipping: null, tips: 0, cells: { A: { items: [] }, B: { items: [] } } },
      blue: { color: 'blue', x: 84, phi: -HIVE_TILT, up: 'B', tipping: null, tips: 0, cells: { A: { items: [] }, B: { items: [] } } },
    },
    flowers: FLOWERS_DEF.map(f => ({ x: f.x, y: f.y, lower: [], stack: [] })),
    reserve: { red: 5, blue: 5 }, pendingNectar: [],
    fouls: { red: 0, blue: 0 }, foulLog: { red: [], blue: [] },
    stats: { shots: 0, clear: 0, rim: 0, placed: 0 },
    track: { pts: [], shots: [], picks: [], places: [], dist: 0, idle: 0, own: 0, play: 0, sample: 0, last: null },
    unlocked: false, preview: true, rpm: 3000, autoT: 0, transT: 0, autoScore: null,
  };
}

function newBall(type, color) {
  const p = PIECES[type];
  const b = { type, color, r: p.r, m: p.m, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, where: 'new', shot: null, owner: null };
  b.mesh = ballMesh(b); root.add(b.mesh);
  return b;
}
function setFree(b, x, y, z, vx = 0, vy = 0, vz = 0) {
  Object.assign(b, { x, y, z, vx, vy, vz, where: 'free' }); root.add(b.mesh);
  if (!state.balls.includes(b)) state.balls.push(b);
}
function removeFree(b) { const i = state.balls.indexOf(b); if (i >= 0) state.balls.splice(i, 1); }

function setupMatch() {
  if (state) {
    const old = [];
    root.traverse(o => { if (o.userData && o.userData.isBall) old.push(o); });
    old.forEach(o => o.parent.remove(o));
    Object.values(state.hives).forEach(h => root.remove(h.group));
    state.flowers.forEach(f => root.remove(f.group));
    state.robots.forEach(R => root.remove(R.mesh));
  }
  state = freshState();
  state.preview = S.preview; state.rpm = S.rpm;
  state.flowers.forEach(f => { f.group = buildFlower(f); root.add(f.group); });
  Object.values(state.hives).forEach(h => { h.group = buildHive(h); root.add(h.group); });
  state.robots.forEach(R => { R.mesh = buildRobot(R); root.add(R.mesh); });
  const P = () => newBall('pollen', 'yellow');
  state.flowers.forEach(f => { for (let i = 0; i < 4; i++) f.lower.push(P()); });
  for (let i = 0; i < 4; i++) {
    setFree(P(), 1.5 + i * 2.85, 142.6, 1.4);
    setFree(P(), 142.5 - i * 2.85, 1.4, 1.4);
  }
  for (let i = 0; i < 3; i++) {
    state.hives.red.cells.A.items.push(newBall('nectar', 'red'));
    state.hives.blue.cells.B.items.push(newBall('nectar', 'blue'));
  }
  // Pre-carga: cada robot presente lleva 4 POLLEN; cada robot ausente deja 4 POLLEN en su LOADING ZONE
  state.robots.forEach(R => { if (R.pickTypes !== 'nectar') for (let i = 0; i < 4; i++) R.held.push(P()); });
  ['red', 'blue'].forEach(col => {
    const absent = 2 - state.robots.filter(R => R.color === col && R.pickTypes !== 'nectar').length;
    for (let a = 0; a < absent; a++) for (let i = 0; i < 4; i++) {
      const x = col === 'red' ? 1.5 + a * 2.9 : 142.5 - a * 2.9, y = col === 'red' ? 32.3 + i * 2.9 : 103.3 + i * 2.9;
      setFree(P(), x, y, 1.4);
    }
  });
  meshes.reserve.red.forEach(m => m.visible = true); meshes.reserve.blue.forEach(m => m.visible = true);
  layoutContainers();
  if (state.robots.some(R => R.isBot)) ['red', 'blue'].forEach(c => ['A', 'B'].forEach(u => getSpots(c, u)));
  state.robots.forEach(R => { if (R.cap && R.ai) { R.ai.steps = buildAutoSteps(R); R.ai.si = 0; } });
  if (meshes.planLines) { scene.remove(meshes.planLines.group); meshes.planLines = null; }
  if (demo && plan) meshes.planLines = buildPlanLines();
}
function buildAutoSteps(R) {
  const c = R.cap, st = [];
  if (c.auto === 'none') return st;
  if (c.auto === 'shoot' && c.shooter) {
    if (c.spots) {
      st.push({ kind: 'shoot', pt: c.spots.A, up: 'A', single: true });
      if (c.useS2 && c.spots.B) st.push({ kind: 'shoot', pt: c.spots.B, up: 'B' });
    } else {
      const taken = state.robots.filter(o => o !== R && o.cap && o.cap.spots && o.cap.auto === 'shoot').map(o => o.cap.spots.A);
      const list = getSpots(R.color, 'A').filter(sp => sp.x <= 63 && taken.every(o => dist(o, sp) >= 24));
      const best = list.reduce((b, sp) => (!b || dist(R, sp) < dist(R, b) ? sp : b), null);
      if (best) st.push({ kind: 'shoot', pt: best, up: 'A', single: true });
    }
  }
  st.push({ kind: 'park' });
  return st;
}
function buildPlanLines() {
  const g = new THREE.Group(), P = plan.red;
  const line = (pts, col) => {
    if (!pts || pts.length < 2) return;
    const geo = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p.x - 72, 0.35, p.y - 72)));
    g.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.9 })));
  };
  line(P.end, 0x22c55e); line(P.loop, 0xf97316); line(P.auto, 0xa855f7);
  [P.s1, P.s2].forEach(sp => {
    if (!sp) return;
    const m = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.4, 28), new THREE.MeshBasicMaterial({ color: 0xf28a2e, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(sp.x - 72, 0.3, sp.y - 72); g.add(m);
  });
  scene.add(g);
  return { isPlan: true, group: g };
}

function layoutContainers() {
  Object.values(state.hives).forEach(h => ['A', 'B'].forEach(c => {
    const s = c === 'A' ? 1 : -1;
    h.cells[c].items.forEach((b, i) => {
      b.where = 'cell'; h.group.add(b.mesh);
      const col = i % 3, row = Math.floor(i / 3) % 2, lay = Math.floor(i / 6);
      b.mesh.position.set(-5.5 + col * 5.5, s * (8.5 + row * 4.5), -3 + b.r + lay * 3.4);
      b.mesh.visible = lay < 3;
    });
  }));
  state.flowers.forEach(f => {
    let z = 0.6;
    f.lower.forEach(b => { b.where = 'flower'; f.group.add(b.mesh); b.mesh.position.set(0, 0, z + b.r); z += b.r * 2; });
    z = FLOWER_MID_Z - 0.5;
    f.stack.forEach(b => { b.where = 'flower'; f.group.add(b.mesh); b.mesh.position.set(0, 0, z + b.r); z += b.r * 2; });
  });
  state.robots.forEach(R => R.held.forEach((b, i) => {
    b.where = 'held'; R.mesh.add(b.mesh);
    b.mesh.position.set(4.5 - i * 4.1, 0, 11.6 + b.r);
  }));
}

// ============================================================ HIVE – abertura y TIP
const cellSign = c => (c === 'A' ? 1 : -1);
function hiveToWorld(h, lx, ly, lz) { const p = rotX(h.phi, lx, ly, lz); return [h.x + p[0], PIVOT_Y + p[1], PIVOT_Z + p[2]]; }
function worldToHive(h, x, y, z) { return rotX(-h.phi, x - h.x, y - PIVOT_Y, z - PIVOT_Z); }
function openingCenter(h) { return hiveToWorld(h, 0, 18 * cellSign(h.up), 4); }
function cellMass(cell) { return cell.items.reduce((a, b) => a + b.m, 0); }

function checkOpenings(px, py, pz, x, y, z, r, hives) {
  for (const h of hives || Object.values(state.hives)) {
    if (h.tipping) continue;
    const s = cellSign(h.up);
    const a = worldToHive(h, px, py, pz), b = worldToHive(h, x, y, z);
    const da = s * a[1] - 18, db = s * b[1] - 18;
    if (da > 0 && db <= 0) {
      const f = da / (da - db);
      const u = a[0] + (b[0] - a[0]) * f, v = a[2] + (b[2] - a[2]) * f + 3;
      const sd = pentSignedDist(u, v);
      if (sd >= r) return { hive: h, res: 'clear' };
      if (sd > -r) return { hive: h, res: 'rim' };
      if (Math.abs(u) < 12.5 && v > -2.5 && v < 16.5) return { hive: h, res: 'body' };
    }
  }
  return null;
}

function enterCell(b, h) {
  removeFree(b);
  h.cells[h.up].items.push(b);
  layoutContainers();
  if (cellMass(h.cells[h.up]) >= S.tipMass) startTip(h);
}
function startTip(h) { h.tipping = { t: 0, from: h.phi, to: -h.phi, dumped: false, oldUp: h.up }; sfx('tip'); }
function updateHive(h, dt) {
  if (!h.tipping) return;
  const T = h.tipping; T.t += dt;
  const k = Math.min(1, T.t / 0.8), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  h.phi = T.from + (T.to - T.from) * e;
  if (!T.dumped && k > 0.45) {
    T.dumped = true;
    const s = cellSign(T.oldUp), items = h.cells[T.oldUp].items.splice(0);
    items.forEach(b => {
      const p = b.mesh.position, w = hiveToWorld(h, p.x, p.y, p.z);
      b.mesh.visible = true;
      setFree(b, w[0], w[1], w[2], rand(-25, 25), s * rand(25, 70), rand(-10, 25));
    });
  }
  if (k >= 1) {
    h.phi = T.to; h.up = T.oldUp === 'A' ? 'B' : 'A'; h.tipping = null; h.tips++;
    const mine = h.color === state.player.color;
    toast(mine ? tr('tTipMine') : tr('tTipOther', { a: tr('alliance')[h.color] }), mine ? 'gold' : 'info');
    if (state.reserve[h.color] > 0 && !state.unlocked) {
      state.reserve[h.color]--; queueNectar(h.color, 1.2);
      if (mine) toast(tr('tHuman'), 'info');
    }
    if (cellMass(h.cells[h.up]) >= S.tipMass) startTip(h);
  }
}
function queueNectar(color, delay) { state.pendingNectar.push({ color, t: delay }); }
function spawnNectar(color) {
  const z = LOAD[color];
  const b = newBall('nectar', color);
  setFree(b, rand(z.x0 + 2.5, z.x1 - 2.5), rand(z.y0 + 3, z.y1 - 3), 14, rand(-10, 10), rand(-10, 10), 0);
  const res = meshes.reserve[color].find(m => m.visible); if (res) res.visible = false;
}

// ============================================================ LANZADOR
const loadCount = R => R.held.length + (R.grab ? 1 : 0);
function startGrab(R, b) { // la pieza tarda R.intakeTime en entrar al robot
  if (R.isPlayer) trackPick(R, b);
  b.shot = null; b.owner = null;
  if (R.intakeTime <= 0) { R.held.push(b); layoutContainers(); if (R.isPlayer) sfx('pick'); return; }
  R.grab = { b, t: R.intakeTime, total: R.intakeTime };
  b.where = 'grab'; R.mesh.add(b.mesh); placeGrabMesh(R);
}
function placeGrabMesh(R) {
  const g = R.grab; if (!g) return;
  const k = 1 - g.t / g.total;
  g.b.mesh.position.set(10.8 - k * 6, 0, g.b.r + 1 + k * 9);
}
function robotForward(R) { return [Math.cos(R.h), Math.sin(R.h)]; }
function launchParams(R) {
  if (R.isPlayer) return { launchHeight: S.launchHeight, launchAngle: S.launchAngle, flyD: S.flyD, rpm: state.rpm, aimOffset: S.aimOffset, velSD: S.velSD, angSD: S.angSD, aimSD: S.aimSD };
  return Object.assign({}, BOT_LAUNCH, { velSD: R.level.velSD, angSD: R.level.angSD, aimSD: R.level.aimSD });
}
function launchOrigin(R) { const [fx, fy] = robotForward(R); return [R.x - fx, R.y - fy, launchParams(R).launchHeight]; }
function launchVel(R, noisy) {
  const P = launchParams(R);
  let v = launchSpeedIn(P.rpm, P.flyD), ang = P.launchAngle, aim = P.aimOffset;
  if (noisy) { v *= 1 + gauss() * P.velSD / 100; ang += gauss() * P.angSD; aim += gauss() * P.aimSD; }
  const yaw = R.h + aim * Math.PI / 180, pit = ang * Math.PI / 180;
  return [v * Math.cos(pit) * Math.cos(yaw) + R.vx, v * Math.cos(pit) * Math.sin(yaw) + R.vy, v * Math.sin(pit)];
}
function launch(R) {
  if (R.disabled || R.place || R.fireCd > 0 || !R.held.length) return false;
  const b = R.held.shift();
  const o = launchOrigin(R), v = launchVel(R, true);
  setFree(b, o[0], o[1], o[2], v[0], v[1], v[2]);
  b.shot = 'pending'; b.owner = R; b.rec = null;
  if (R.isPlayer) trackShot(R, b);
  if (R.isPlayer) state.stats.shots++;
  R.fireCd = R.fireDelay; layoutContainers();
  if (R.isPlayer) sfx('shoot');
  return true;
}
function nearFlower(R) {
  const [fx, fy] = robotForward(R);
  let best = null, bd = 1e9;
  state.flowers.forEach(f => {
    const dx = f.x - R.x, dy = f.y - R.y, d = Math.hypot(dx, dy);
    const facing = (dx * fx + dy * fy) / (d || 1);
    if (d < ROBOT_HALF + FLOWER_R + 7 && facing > Math.cos(40 * Math.PI / 180) && d < bd) { best = f; bd = d; }
  });
  return best;
}
function placeInFlower(R) {
  if (R.disabled || !R.held.length) return false;
  const f = nearFlower(R);
  if (!f) { if (R.isPlayer) toast(tr('tFaceFlower'), ''); return false; }
  if (f.stack.length >= FLOWER_CAP) { if (R.isPlayer) toast(tr('tFlowerFull'), 'bad'); return false; }
  if (R.place) return false;
  if (R.placeTime > 0) { R.place = { f, t: R.placeTime, total: R.placeTime }; return true; }
  finishPlace(R, f);
  return true;
}
function finishPlace(R, f) {
  if (f.stack.length >= FLOWER_CAP || !R.held.length) return;
  const b = R.held.shift(); f.stack.push(b);
  if (R.isPlayer) trackPlace(R, b);
  R.flowerCd = 1.5; // no volver a sacarla enseguida con el intake
  if (R.isPlayer) state.stats.placed++;
  if (b.type === 'nectar' && !S.practice && state.t > 60) {
    state.fouls[R.color] += 20; state.foulLog[R.color].push(tr('foulG410'));
    toast(tr('tFoul', { a: tr('alliance')[R.color] }), 'bad'); sfx('foul');
  } else if (R.isPlayer) toast(tr('tPlaced', { n: PIECES[b.type].label }), 'good');
  layoutContainers();
  return true;
}
function dropItem(R) {
  if (R.disabled || R.place || !R.held.length) return;
  const b = R.held.shift(), [fx, fy] = robotForward(R);
  setFree(b, R.x + fx * (ROBOT_HALF + b.r + 0.6), R.y + fy * (ROBOT_HALF + b.r + 0.6), 6, R.vx + fx * 15, R.vy + fy * 15, 0);
  layoutContainers();
}
function cycleHeld(R) { if (!R.place && R.held.length > 1) { R.held.push(R.held.shift()); layoutContainers(); } }
const canControl = (R, b) => b.type === 'pollen' || b.color === R.color; // G408
const canPick = (R, b) => R.pickTypes === 'both' || !R.pickTypes || R.pickTypes === b.type; // mecanismo del equipo

// ============================================================ MOVIMIENTO DE ROBOTS
// cmd: { vx, vy } dirección deseada en el campo (magnitud ≤ 1) y turn (−1..1)
function updateRobot(R, dt, cmd) {
  R.fireCd = Math.max(0, R.fireCd - dt); R.intakeCd = Math.max(0, R.intakeCd - dt); R.flowerCd = Math.max(0, R.flowerCd - dt);
  if (R.grab) {
    R.grab.t -= dt; placeGrabMesh(R);
    if (R.grab.t <= 0) { R.held.push(R.grab.b); R.grab = null; layoutContainers(); if (R.isPlayer) sfx('pick'); }
  }
  if (R.place) {
    if (R.disabled || !R.held.length || nearFlower(R) !== R.place.f) {
      if (R.isPlayer && !R.disabled) toast(tr('tPlaceCancel'), 'bad');
      R.place = null;
    } else {
      R.place.t -= dt;
      if (R.place.t <= 0) { const f = R.place.f; R.place = null; finishPlace(R, f); }
    }
  }
  let tx = 0, ty = 0, tw = 0;
  if (!R.disabled) {
    let mx = cmd.vx, my = cmd.vy; const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    tx = mx * R.maxSpeed; ty = my * R.maxSpeed;
    tw = clamp(cmd.turn, -1, 1) * R.turnRate * Math.PI / 180;
  }
  const dvx = tx - R.vx, dvy = ty - R.vy, dv = Math.hypot(dvx, dvy), maxDv = R.accel * dt * (R.disabled ? 3 : 1);
  if (dv > maxDv) { R.vx += dvx / dv * maxDv; R.vy += dvy / dv * maxDv; } else { R.vx = tx; R.vy = ty; }
  if (R.drive === 'tank') { // las orugas no se deslizan de lado
    const fx = Math.cos(R.h), fy = Math.sin(R.h), along = R.vx * fx + R.vy * fy, k = Math.min(1, 22 * dt);
    R.vx -= (R.vx - along * fx) * k; R.vy -= (R.vy - along * fy) * k;
  }
  const maxDw = 17 * dt * Math.max(1, R.turnRate / 180);
  R.w += clamp(tw - R.w, -maxDw, maxDw);
  R.x += R.vx * dt; R.y += R.vy * dt; R.h = wrapAng(R.h + R.w * dt);
  LEG_X.forEach(lx => {
    const cx = clamp(R.x, lx - 1.2, lx + 1.2), cy = clamp(R.y, LEG_Y0, LEG_Y1);
    const dx = R.x - cx, dy = R.y - cy, d = Math.hypot(dx, dy);
    if (d < ROBOT_R) { const nx = d ? dx / d : Math.sign(R.x - lx) || 1, ny = d ? dy / d : 0; R.x = cx + nx * ROBOT_R; R.y = cy + ny * ROBOT_R; const vn = R.vx * nx + R.vy * ny; if (vn < 0) { R.vx -= vn * nx; R.vy -= vn * ny; } }
  });
  state.flowers.forEach(f => {
    const dx = R.x - f.x, dy = R.y - f.y, d = Math.hypot(dx, dy), m = ROBOT_R + FLOWER_R - 2;
    if (d < m) { const nx = dx / d, ny = dy / d; R.x = f.x + nx * m; R.y = f.y + ny * m; const vn = R.vx * nx + R.vy * ny; if (vn < 0) { R.vx -= vn * nx; R.vy -= vn * ny; } }
  });
  clampToWalls(R);
  // recoger POLLEN desde la base de una FLOWER
  if (!R.disabled && R.intake && R.pickTypes !== 'nectar' && !(R.cap && !R.cap.pull) && !R.grab && loadCount(R) < MAX_HELD && R.flowerCd <= 0) {
    const f = nearFlower(R);
    if (f) {
      let b = null;
      if (f.lower.length) b = f.lower.shift();
      else if (f.stack.length && f.stack[0].type === 'pollen') b = f.stack.shift();
      if (b) { R.flowerCd = 0.15; layoutContainers(); startGrab(R, b); }
    }
  }
}
function clampToWalls(R) {
  const e = ROBOT_HALF * (Math.abs(Math.cos(R.h)) + Math.abs(Math.sin(R.h)));
  if (R.x < e) { R.x = e; R.vx = Math.max(0, R.vx); } if (R.x > FIELD - e) { R.x = FIELD - e; R.vx = Math.min(0, R.vx); }
  if (R.y < e) { R.y = e; R.vy = Math.max(0, R.vy); } if (R.y > FIELD - e) { R.y = FIELD - e; R.vy = Math.min(0, R.vy); }
}
function robotCollisions() {
  const rs = state.robots;
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], b = rs[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = ROBOT_R * 2 - 1.5;
    if (d < m && d > 0.01) {
      const nx = dx / d, ny = dy / d, o = (m - d) / 2;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) { a.vx += rv * nx * 0.5; a.vy += rv * ny * 0.5; b.vx -= rv * nx * 0.5; b.vy -= rv * ny * 0.5; }
      clampToWalls(a); clampToWalls(b);
    }
  }
}

// ============================================================ ELEMENTOS LIBRES
function updateBalls(dt) {
  const player = state.player;
  outer:
  for (let i = state.balls.length - 1; i >= 0; i--) {
    const b = state.balls[i];
    const onFloor = b.z <= b.r + 0.05 && Math.abs(b.vz) < 1;
    if (!onFloor) {
      const k = dragK(b.type), sp = Math.hypot(b.vx, b.vy, b.vz);
      const px = b.x, py = b.y, pz = b.z;
      b.vx += -k * sp * b.vx * dt; b.vy += -k * sp * b.vy * dt; b.vz += (-G_IN - k * sp * b.vz) * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.z > 20) {
        const hit = checkOpenings(px, py, pz, b.x, b.y, b.z, b.r);
        if (hit) {
          const byPlayer = b.owner === player;
          if (b.rec && b.rec.res === 'pending') b.rec.res = hit.res === 'clear' ? (hit.hive.color === b.owner.color ? 'clean' : 'rival') : hit.res;
          if (hit.res === 'clear') {
            if (b.shot === 'pending' && byPlayer) { state.stats.clear++; toast(tr(hit.hive.color === player.color ? 'tClean' : 'tRivalCell'), hit.hive.color === player.color ? 'good' : 'bad'); }
            b.shot = 'done'; enterCell(b, hit.hive); if (byPlayer) sfx('score'); continue;
          }
          const s = cellSign(hit.hive.up), n = rotX(hit.hive.phi, 0, s, 0);
          const vn = b.vx * n[0] + b.vy * n[1] + b.vz * n[2];
          b.vx = (b.vx - 2 * vn * n[0]) * 0.4; b.vy = (b.vy - 2 * vn * n[1]) * 0.4; b.vz = (b.vz - 2 * vn * n[2]) * 0.4;
          b.x = px; b.y = py; b.z = pz;
          if (b.shot === 'pending' && byPlayer) { state.stats.rim++; toast(tr(hit.res === 'rim' ? 'tRim' : 'tBody'), 'bad'); sfx('rim'); }
          b.shot = 'done';
        }
      }
      if (b.z < b.r) {
        b.z = b.r; b.shot = b.shot === 'pending' ? 'done' : b.shot;
        if (b.rec && b.rec.res === 'pending') b.rec.res = 'miss';
        b.vz = Math.abs(b.vz) > 25 ? -b.vz * 0.35 : 0;
        b.vx *= 0.7; b.vy *= 0.7;
      }
    } else {
      b.z = b.r; b.vz = 0;
      const damp = Math.exp(-2.2 * dt); b.vx *= damp; b.vy *= damp;
      if (Math.hypot(b.vx, b.vy) < 0.8) { b.vx = 0; b.vy = 0; }
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.45; } if (b.x > FIELD - b.r) { b.x = FIELD - b.r; b.vx = -Math.abs(b.vx) * 0.45; }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * 0.45; } if (b.y > FIELD - b.r) { b.y = FIELD - b.r; b.vy = -Math.abs(b.vy) * 0.45; }
    if (b.z < 14) {
      LEG_X.forEach(lx => { if (b.y > LEG_Y0 && b.y < LEG_Y1 && Math.abs(b.x - lx) < 1.2 + b.r) { const s = Math.sign(b.x - lx) || 1; b.x = lx + s * (1.2 + b.r); b.vx = s * Math.abs(b.vx) * 0.4; } });
      state.flowers.forEach(f => { const dx = b.x - f.x, dy = b.y - f.y, d = Math.hypot(dx, dy), m = FLOWER_R + b.r - 1; if (d < m && d > 0) { b.x = f.x + dx / d * m; b.y = f.y + dy / d * m; } });
    }
    if (b.shot === 'pending' || b.z >= 8) continue;
    // robots: recoger con el intake o empujar
    for (const R of state.robots) {
      const cs = Math.cos(R.h), sn = Math.sin(R.h);
      const dx = b.x - R.x, dy = b.y - R.y, lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs, ext = ROBOT_HALF + b.r;
      if (Math.abs(lx) >= ext + 1.6 || Math.abs(ly) >= ext) continue;
      const ok = canControl(R, b);
      if (R.intake && R.intakeMode !== 'none' && !R.disabled && lx > 0 && Math.abs(ly) < 7.5 && !R.grab && loadCount(R) < MAX_HELD && R.intakeCd <= 0 && ok && canPick(R, b) && b.z < 6) {
        removeFree(b); R.intakeCd = 0.05; startGrab(R, b);
        continue outer;
      }
      if (!ok && R.isPlayer && R.intakeMode !== 'none' && lx > 0 && Math.abs(ly) < 7.5 && R.intake && !b.warned) { b.warned = true; toast(tr('tG408'), 'bad'); }
      if (Math.abs(lx) < ext) {
        const pxx = ext - Math.abs(lx), pyy = ext - Math.abs(ly);
        let nlx = lx, nly = ly;
        if (pxx < pyy) nlx = Math.sign(lx) * ext; else nly = Math.sign(ly) * ext;
        b.x = R.x + nlx * cs - nly * sn; b.y = R.y + nlx * sn + nly * cs;
        b.vx = R.vx * 1.05; b.vy = R.vy * 1.05;
      }
    }
  }
  const fl = state.balls.filter(b => b.z < 8);
  for (let i = 0; i < fl.length; i++) for (let j = i + 1; j < fl.length; j++) {
    const a = fl[i], c = fl[j], dx = c.x - a.x, dy = c.y - a.y, m = a.r + c.r, d2 = dx * dx + dy * dy;
    if (d2 < m * m && d2 > 1e-6) {
      const d = Math.sqrt(d2), o = (m - d) / 2, nx = dx / d, ny = dy / d;
      a.x -= nx * o; a.y -= ny * o; c.x += nx * o; c.y += ny * o;
    }
  }
}

// ============================================================ TRAYECTORIAS
function simShot(type, x, y, z, vx, vy, vz, hives, dt, collect) {
  const k = dragK(type), r = PIECES[type].r, pts = collect ? [[x, y, z]] : null;
  for (let i = 0; i < 4 / dt; i++) {
    const sp = Math.hypot(vx, vy, vz), px = x, py = y, pz = z;
    vx += -k * sp * vx * dt; vy += -k * sp * vy * dt; vz += (-G_IN - k * sp * vz) * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    if (collect && i % 2 === 0) pts.push([x, y, z]);
    if (z > 20) { const hit = checkOpenings(px, py, pz, x, y, z, r, hives); if (hit) { if (collect) pts.push([x, y, z]); return { pts, res: hit.res, hiveColor: hit.hive.color }; } }
    if (z < r || x < 0 || x > FIELD || y < 0 || y > FIELD) break;
  }
  return { pts, res: 'miss', hiveColor: null };
}
function predictShot(R) {
  if (!R.held.length) return null;
  const [x, y, z] = launchOrigin(R), [vx, vy, vz] = launchVel(R, false);
  return simShot(R.held[0].type, x, y, z, vx, vy, vz, null, 1 / 240, true);
}

// Puntos de tiro para los bots: posiciones desde donde el tiro entra limpio, incluso con pequeños errores
const spotCache = {};
function getSpots(color, up, L = BOT_LAUNCH) {
  const key = color + up + S.cd + '|' + [L.launchHeight, L.launchAngle, L.flyD, L.rpm].join(',');
  if (spotCache[key]) return spotCache[key];
  const fake = { color, x: color === 'red' ? 60 : 84, phi: up === 'A' ? HIVE_TILT : -HIVE_TILT, up, tipping: null };
  const oc = openingCenter(fake), spots = [];
  const v0 = launchSpeedIn(L.rpm, L.flyD), pit = L.launchAngle * Math.PI / 180;
  const tests = [[0, 0], [1.4, 0], [-1.4, 0], [0, 0.025], [0, -0.025]];
  for (let x = 12; x <= 132; x += 4) for (let y = 12; y <= 132; y += 4) {
    if (LEG_X.some(lx => Math.abs(x - lx) < 13 && y > LEG_Y0 - 12 && y < LEG_Y1 + 12)) continue;
    if (FLOWERS_DEF.some(f => Math.hypot(f.x - x, f.y - y) < 17)) continue;
    const d = Math.hypot(oc[0] - x, oc[1] - y); if (d < 15 || d > 110) continue;
    const h = Math.atan2(oc[1] - y, oc[0] - x), ox = x - Math.cos(h), oy = y - Math.sin(h);
    let ok = true;
    for (const [da, dv] of tests) {
      const yaw = h + da * Math.PI / 180, v = v0 * (1 + dv);
      const r = simShot('pollen', ox, oy, L.launchHeight, v * Math.cos(pit) * Math.cos(yaw), v * Math.cos(pit) * Math.sin(yaw), v * Math.sin(pit), [fake], 1 / 150, false);
      if (r.res !== 'clear') { ok = false; break; }
    }
    if (ok) spots.push({ x, y, h, d });
  }
  spotCache[key] = spots;
  return spots;
}

// ============================================================ IA DE LOS BOTS
function aiThink(R) {
  const A = R.ai, t = state.t, timed = !S.practice;
  const hive = state.hives[R.color];
  const saveNectar = timed && t <= 75;
  A.target = null; A.flower = null;
  if (timed && t <= 13) { A.mode = 'park'; A.goal = parkSpot(R); return; }
  if (timed && t <= 60 && R.held.some(b => b.type === 'nectar') && !(R.cap && !R.cap.flower)) {
    const f = pickFlower(R);
    if (f) { A.mode = 'place'; A.flower = f; A.goal = flowerSpot(f); return; }
  }
  if (R.cap && !R.cap.shooter) { // sin shooter: recoger y llevar al GARDEN
    const keepNec = R.cap.flower;
    const target = loadCount(R) < MAX_HELD ? pickCollect(R, timed && t <= 75 && keepNec) : null;
    const droppable = R.held.filter(b => !(keepNec && b.type === 'nectar')).length;
    if (droppable && (A.mode === 'garden' || loadCount(R) >= MAX_HELD || !target || (timed && t <= 22))) { A.mode = 'garden'; A.goal = gardenSpot(R); return; }
    if (target) { A.mode = 'collect'; A.target = target; A.goal = target.flower ? flowerSpot(target.flower) : { x: target.pos.x, y: target.pos.y, h: null }; return; }
    A.mode = 'idle'; A.goal = { x: R.color === 'red' ? 30 : 114, y: R.color === 'red' ? 60 : 84, h: null }; return;
  }
  const shootable = R.held.filter(b => !(saveNectar && b.type === 'nectar')).length;
  const target = loadCount(R) < MAX_HELD ? pickCollect(R, saveNectar) : null;
  const tDist = target ? dist(R, target.pos) : 1e9;
  if (shootable && (R.held.length >= MAX_HELD || !target || (shootable >= 2 && tDist > 45))) {
    const up = hive.tipping ? (hive.tipping.oldUp === 'A' ? 'B' : 'A') : hive.up;
    const spot = pickSpot(R, up);
    if (spot) { A.mode = 'shoot'; A.goal = { x: spot.x, y: spot.y, h: spot.h }; A.spotUp = up; return; }
  }
  if (target) { A.mode = 'collect'; A.target = target; A.goal = target.flower ? flowerSpot(target.flower) : { x: target.pos.x, y: target.pos.y, h: null }; return; }
  A.mode = 'idle'; A.goal = { x: R.color === 'red' ? 36 : 108, y: R.color === 'red' ? 110 : 34, h: null };
}
function pickCollect(R, saveNectar) {
  let best = null, bs = 1e9;
  const claimed = state.robots.filter(o => o !== R && o.ai && o.ai.target).map(o => o.ai.target.ball || o.ai.target.flower);
  state.balls.forEach(b => {
    if (b.z > 4 || Math.hypot(b.vx, b.vy) > 30 || !canControl(R, b) || claimed.includes(b)) return;
    if (rectOverlapCircle(GARDEN[R.color], b.x, b.y, b.r + (R.cap ? 14 : 2))) return; // no sacar (ni empujar) puntos de su propio GARDEN
    if (!canPick(R, b) || (R.cap && !R.cap.floor)) return;
    if (legDist(b.x, b.y) < 7) return; // pegada a una pata del frame
    if (flowerDist(b.x, b.y) < FLOWER_R + 6) return; // pegada a una FLOWER: inalcanzable sin chocarla
    let s = dist(R, b);
    if (b.type === 'nectar') s -= saveNectar ? 60 : 15;
    if (state.robots.some(o => o !== R && dist(o, b) < 14)) s += 40;
    if (s < bs) { bs = s; best = { ball: b, pos: b }; }
  });
  state.flowers.forEach(f => {
    if (claimed.includes(f) || R.pickTypes === 'nectar' || (R.cap && !R.cap.pull)) return;
    if (!f.lower.length && !(f.stack.length && f.stack[0].type === 'pollen')) return;
    const p = flowerSpot(f), s = dist(R, p) + 12;
    if (s < bs) { bs = s; best = { flower: f, pos: p }; }
  });
  return best;
}
function spotGoal(R, sp) { return { x: sp.x, y: sp.y, h: sp.h - (R.isPlayer ? S.aimOffset * Math.PI / 180 : 0) }; }
function gardenSpot(R) { return R.color === 'red' ? { x: 12, y: 144 - ROBOT_HALF - 6, h: Math.PI / 2 } : { x: 132, y: ROBOT_HALF + 6, h: -Math.PI / 2 }; }
function autoThink(R) {
  const A = R.ai, st = A.steps || [];
  while (A.si < st.length) {
    const s = st[A.si];
    if (s.kind === 'shoot') {
      const hive = state.hives[R.color];
      const pending = state.balls.some(b => b.owner === R && b.shot === 'pending');
      const need = dist(s.pt, parkSpot(R)) / (R.maxSpeed * 0.6) + 1.5;
      if ((!R.held.length && !pending) || (!hive.tipping && hive.up !== s.up) || state.autoT < need) { A.si++; continue; }
      A.mode = 'shoot'; A.goal = spotGoal(R, s.pt); A.spotUp = s.up; A.single = !!s.single; return;
    }
    A.mode = 'park'; A.goal = parkSpot(R); return;
  }
  A.mode = 'idle'; A.goal = { x: R.x0, y: R.y0, h: null };
}
function pickSpot(R, up) {
  if (R.cap && R.cap.spots && R.cap.spots[up]) return spotGoal(R, R.cap.spots[up]);
  const spots = getSpots(R.color, up); if (!spots.length) return null;
  const A = R.ai;
  if (A.mode === 'shoot' && A.goal && A.spotUp === up && !state.robots.some(o => o !== R && dist(o, A.goal) < 13 && Math.hypot(o.vx, o.vy) < 10)) return { x: A.goal.x, y: A.goal.y, h: A.goal.h };
  let best = null, bs = 1e9;
  spots.forEach(s => {
    let c = dist(R, s) + Math.abs(s.d - 40) * 0.3;
    state.robots.forEach(o => { if (o !== R) { const d = dist(o, s); if (d < 22) c += 80 - d; if (o.ai && o.ai.goal && dist(o.ai.goal, s) < 22) c += 60; } });
    if (c < bs) { bs = c; best = s; }
  });
  return best;
}
function flowerSpot(f) {
  const [wx, wy] = flowerWallDir(f), off = ROBOT_HALF + FLOWER_R + 3.5;
  return { x: f.x - wx * off, y: f.y - wy * off, h: Math.atan2(wy, wx) };
}
function pickFlower(R) {
  let best = null, bs = 1e9;
  state.flowers.forEach(f => {
    if (f.stack.length >= FLOWER_CAP) return;
    const nec = f.stack.filter(b => b.type === 'nectar');
    const top = nec.length ? nec[nec.length - 1].color : null;
    let s = dist(R, f);
    if (top === R.color) s += 120;            // ya es suya
    else if (top) s -= 20 + f.stack.length * 6; // robar una FLOWER rival vale más
    if (state.robots.some(o => o !== R && o.ai && o.ai.flower === f)) s += 80;
    if (s < bs) { bs = s; best = f; }
  });
  return best;
}
function parkSpot(R) {
  const mates = state.robots.filter(o => o.color === R.color);
  const k = mates.indexOf(R);
  return R.color === 'red' ? { x: 13, y: k ? 55 : 27, h: null } : { x: 131, y: k ? 89 : 117, h: null };
}
// ---------- planificador de rutas: A* en una grilla de 2 in con holgura alrededor de obstáculos
const NAV_G = 2, NAV_N = FIELD / NAV_G + 1, NAV_HARD = 400;
let navStatic = null;
function legDist(x, y) { return Math.min(...LEG_X.map(lx => Math.hypot(x - clamp(x, lx - 1.2, lx + 1.2), y - clamp(y, LEG_Y0, LEG_Y1)))); }
function flowerDist(x, y) { return Math.min(...FLOWERS_DEF.map(f => Math.hypot(x - f.x, y - f.y))); }
function staticClear(x, y) { // >0: margen libre en pulgadas para el centro del robot
  return Math.min(legDist(x, y) - (ROBOT_R + 2), flowerDist(x, y) - (ROBOT_R + FLOWER_R - 2 + 1.5), x - ROBOT_HALF - 0.5, FIELD - ROBOT_HALF - 0.5 - x, y - ROBOT_HALF - 0.5, FIELD - ROBOT_HALF - 0.5 - y);
}
function buildNavStatic() {
  navStatic = new Float32Array(NAV_N * NAV_N);
  for (let j = 0; j < NAV_N; j++) for (let i = 0; i < NAV_N; i++) {
    const x = i * NAV_G, y = j * NAV_G;
    const ob = Math.min(legDist(x, y) - (ROBOT_R + 2), flowerDist(x, y) - (ROBOT_R + FLOWER_R - 2 + 1.5));
    const wall = Math.min(x, FIELD - x, y, FIELD - y) - ROBOT_HALF - 0.5;
    let c = 0;
    if (ob < 0 || wall < 0) c = NAV_HARD;
    else if (ob < 8) c = (8 - ob) * 0.9;           // mantenerse lejos de patas y FLOWERS
    navStatic[j * NAV_N + i] = c;
  }
}
function robotBlockers(R) { return state.robots.filter(o => o !== R); }
function navCost(i, j, others) {
  let c = navStatic[j * NAV_N + i];
  const x = i * NAV_G, y = j * NAV_G;
  for (const o of others) {
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < ROBOT_R * 2 + 1) c += NAV_HARD * 0.6; else if (d < 34) c += (34 - d) * 0.5;
  }
  return c;
}
function astar(R, gx, gy) {
  if (!navStatic) buildNavStatic();
  const others = robotBlockers(R), N = NAV_N;
  const ci = v => clamp(Math.round(v / NAV_G), 0, N - 1);
  const si = ci(R.x), sj = ci(R.y), ti = ci(gx), tj = ci(gy);
  const start = sj * N + si, goal = tj * N + ti;
  const g = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), closed = new Uint8Array(N * N);
  const heap = [];
  const push = (k, f) => { heap.push([f, k]); let n = heap.length - 1; while (n > 0) { const p = (n - 1) >> 1; if (heap[p][0] <= heap[n][0]) break; [heap[p], heap[n]] = [heap[n], heap[p]]; n = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let n = 0; for (;;) { const l = 2 * n + 1, r = l + 1; let m = n; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === n) break; [heap[m], heap[n]] = [heap[n], heap[m]]; n = m; } } return top; };
  const hFn = k => { const dx = Math.abs(k % N - ti), dy = Math.abs(((k / N) | 0) - tj); return (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * NAV_G; };
  g[start] = 0; push(start, hFn(start));
  let n = 0;
  while (heap.length && n++ < 9000) {
    const [, k] = pop(); if (closed[k]) continue; closed[k] = 1;
    if (k === goal) break;
    const i = k % N, j = (k / N) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue;
      const nk = b * N + a; if (closed[nk]) continue;
      const step = (di && dj ? 1.414 : 1) * NAV_G;
      const ng = g[k] + step * (1 + navCost(a, b, others) / 10);
      if (ng < g[nk]) { g[nk] = ng; from[nk] = k; push(nk, ng + hFn(nk)); }
    }
  }
  if (from[goal] < 0 && goal !== start) return null;
  const path = [];
  for (let k = goal; k >= 0 && k !== start; k = from[k]) path.push({ x: (k % N) * NAV_G, y: ((k / N) | 0) * NAV_G });
  path.reverse(); path.push({ x: gx, y: gy });
  return path;
}
function segmentClear(R, a, b) { // segmento libre de obstáculos y robots para el centro del robot
  const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(L / 2));
  const others = robotBlockers(R);
  const startBad = staticClear(a.x, a.y) < 2.5;
  for (let k = 1; k <= n; k++) {
    const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
    const sc = staticClear(x, y);
    if (sc < 2.5 && !(startBad && Math.hypot(x - a.x, y - a.y) < 6) && Math.hypot(x - b.x, y - b.y) > 3) return false;
    if (others.some(o => Math.hypot(o.x - x, o.y - y) < ROBOT_R * 2 + 0.5) && Math.hypot(x - b.x, y - b.y) > 4) return false;
  }
  return true;
}
function navWaypoint(R, gx, gy) {
  const N = R.nav || (R.nav = { path: null, gx: 0, gy: 0, t: 0, wp: null, wt: 0, wgx: 0, wgy: 0 });
  N.wt -= 1 / 240; N.t -= 1 / 240;
  if (N.wp && N.wt > 0 && Math.hypot(N.wgx - gx, N.wgy - gy) < 1.5) return N.wp;
  N.wt = 1 / 30; N.wgx = gx; N.wgy = gy;
  N.wp = navWaypoint2(R, gx, gy, N);
  return N.wp;
}
function navWaypoint2(R, gx, gy, N) {
  const goal = { x: gx, y: gy };
  if (segmentClear(R, R, goal)) { N.path = null; return { x: gx, y: gy }; }
  if (!N.path || N.t <= 0 || Math.hypot(N.gx - gx, N.gy - gy) > 4) {
    N.path = astar(R, gx, gy); N.gx = gx; N.gy = gy; N.t = 0.35;
  }
  const P = N.path; if (!P || !P.length) return { x: gx, y: gy };
  // tirar puntos ya alcanzados y elegir el más lejano visible (suaviza la ruta)
  while (P.length > 1 && Math.hypot(P[0].x - R.x, P[0].y - R.y) < 5) P.shift();
  let pick = P[0];
  for (let k = Math.min(P.length - 1, 30); k >= 0; k--) if (segmentClear(R, R, P[k])) { pick = P[k]; break; }
  return pick === P[P.length - 1] ? { x: pick.x, y: pick.y } : { x: pick.x, y: pick.y, via: true };
}
function aiControl(R, dt) {
  const A = R.ai, idle = { vx: 0, vy: 0, turn: 0 };
  if (R.disabled || R.place) return idle;
  A.think -= dt;
  if (A.mode === 'collect' && A.target && A.target.ball && A.target.ball.where !== 'free') A.think = 0;
  if (A.mode === 'collect' && A.target && A.target.flower) { const f = A.target.flower; if (!f.lower.length && !(f.stack.length && f.stack[0].type === 'pollen')) A.think = 0; }
  if (loadCount(R) >= MAX_HELD && A.mode === 'collect') A.think = 0;
  if (state.phase === 'auto') autoThink(R);
  else if (A.think <= 0 || !A.goal) { aiThink(R); A.think = R.level.think * rand(0.8, 1.3); }
  if (R.cap) R.intake = A.mode !== 'garden' && !rectOverlapCircle(GARDEN[R.color], R.x, R.y, ROBOT_HALF + 9);
  if (A.escape) {
    A.escape.t -= dt; if (A.escape.t <= 0) A.escape = null;
    else return { vx: A.escape.vx, vy: A.escape.vy, turn: 0 };
  }
  let gx = A.goal.x, gy = A.goal.y;
  const gh = A.goal.h;
  const chasing = A.mode === 'collect' && A.target && A.target.ball;
  if (chasing) { gx = A.target.ball.x; gy = A.target.ball.y; }
  const wp = navWaypoint(R, gx, gy);
  const dx = wp.x - R.x, dy = wp.y - R.y, d = Math.hypot(dx, dy), dGoal = Math.hypot(gx - R.x, gy - R.y);
  const travelH = Math.atan2(dy, dx);
  let wantH = (gh != null && dGoal < 26) ? gh : (d > 1 ? travelH : R.h);
  if (chasing) wantH = travelH;
  const herr = wrapAng(wantH - R.h);
  let speed = wp.via ? clamp(d / 10, 0.45, 1) : clamp(d / 18, 0, 1);
  // frenar si hay que girar mucho para seguir la ruta o si hay un robot delante
  for (const o of state.robots) {
    if (o === R) continue;
    const ox = o.x - R.x, oy = o.y - R.y, od = Math.hypot(ox, oy);
    if (od < 34 && d > 0.01 && (ox * dx + oy * dy) / (od * d) > 0.5) speed = Math.min(speed, clamp((od - ROBOT_R * 2) / 14, 0.15, 1));
  }
  if (chasing) speed = Math.max(0.35, speed) * (Math.abs(herr) > 0.6 ? 0.35 : 1);
  if (d < 1.2 && !wp.via) speed = 0;
  let cmd = { vx: d > 0.01 ? dx / d * speed : 0, vy: d > 0.01 ? dy / d * speed : 0, turn: clamp(herr * 2.6, -1, 1) };
  // separarse suavemente de robots muy cercanos
  for (const o of state.robots) {
    if (o === R) continue;
    const ox = R.x - o.x, oy = R.y - o.y, od = Math.hypot(ox, oy);
    if (od < ROBOT_R * 2 + 5 && od > 0.01 && dGoal > 4) { const k = (ROBOT_R * 2 + 5 - od) / 10; cmd.vx += ox / od * k; cmd.vy += oy / od * k; }
  }
  if (R.drive === 'tank' && d > 1.2) { // tank: solo avanza hacia donde mira; girar primero
    const tErr = wrapAng(travelH - R.h), back = Math.abs(tErr) > Math.PI / 2 && dGoal < 20;
    const e = back ? wrapAng(tErr - Math.PI) : tErr, sp = speed * Math.max(0, Math.cos(e)) ** 3 * (back ? -1 : 1);
    const [fx, fy] = robotForward(R);
    cmd = { vx: fx * sp, vy: fy * sp, turn: dGoal < 8 && gh != null ? clamp(herr * 2.6, -1, 1) : clamp(e * 2.6, -1, 1) };
  }
  const v = Math.hypot(R.vx, R.vy);
  if (speed > 0.4 && v < 4) { A.stuckT += dt; if (A.stuckT > 1.1) { const a = rand(0, Math.PI * 2); A.escape = { t: 0.6, vx: Math.cos(a), vy: Math.sin(a) }; A.stuckT = 0; A.think = 0; } }
  else A.stuckT = Math.max(0, A.stuckT - dt);
  const arrived = dGoal < 3 && Math.abs(herr) < (A.mode === 'shoot' ? 0.03 : 0.2) && v < 8;
  if (A.mode === 'shoot' && arrived) {
    const hive = state.hives[R.color];
    const saveNectar = !S.practice && state.t <= 75;
    if (!hive.tipping && hive.up === A.spotUp) {
      if (saveNectar && R.held[0] && R.held[0].type === 'nectar') cycleHeld(R);
      const waitShot = state.phase === 'auto' && A.single && state.balls.some(b => b.owner === R && b.shot === 'pending');
      if (waitShot) { /* en el AUTO: un POLLEN a la vez hasta lograr el TIP */ }
      else if (R.held[0] && !(saveNectar && R.held[0].type === 'nectar')) launch(R);
      else A.think = 0;
    } else if (hive.up !== A.spotUp && !hive.tipping) A.think = 0;
    if (!R.held.length) A.think = 0;
  }
  if (A.mode === 'place' && arrived && R.flowerCd <= 0 && !R.place) {
    const i = R.held.findIndex(b => b.type === 'nectar');
    if (i > 0) { const [b] = R.held.splice(i, 1); R.held.unshift(b); }
    if (i >= 0) placeInFlower(R);
    R.flowerCd = 0.6; A.think = 0;
  }
  if (A.mode === 'garden' && arrived && R.fireCd <= 0) {
    const i = R.held.findIndex(b => !(R.cap.flower && b.type === 'nectar'));
    if (i > 0) { const [b] = R.held.splice(i, 1); R.held.unshift(b); }
    if (i >= 0) { dropItem(R); R.fireCd = 0.35; } else A.think = 0;
    if (!R.held.length) A.think = 0;
  }
  if ((A.mode === 'park' || (A.mode === 'idle' && state.phase === 'auto')) && dGoal < 2) return idle;
  return cmd;
}

// ============================================================ REGISTRO DEL RECORRIDO (para la estrategia)
const elapsed = () => (S.practice ? state.t : MATCH_TIME - state.t);
function trackStep(dt) {
  const T = state.track, P = state.player;
  if (T.last) T.dist += Math.hypot(P.x - T.last.x, P.y - T.last.y);
  T.last = { x: P.x, y: P.y };
  T.play += dt;
  if (Math.hypot(P.vx, P.vy) < 4 && !P.grab && !P.place) T.idle += dt;
  if (P.color === 'red' ? P.x < 72 : P.x > 72) T.own += dt;
  T.sample -= dt;
  if (T.sample <= 0) { T.sample = 0.2; T.pts.push([P.x, P.y, elapsed()]); }
}
function trackPick(R, b) { const T = state.track; T.picks.push({ x: b.x, y: b.y, t: elapsed(), type: b.type }); }
function trackShot(R, b) {
  const T = state.track, oc = openingCenter(state.hives[R.color]);
  b.rec = { x: R.x, y: R.y, t: elapsed(), d: Math.hypot(oc[0] - R.x, oc[1] - R.y), res: 'pending' };
  T.shots.push(b.rec);
}
function trackPlace(R, b) { state.track.places.push({ x: R.x, y: R.y, t: elapsed(), type: b.type }); }

// ============================================================ PUNTAJE
function computeScore() {
  const out = {};
  ['red', 'blue'].forEach(col => {
    const h = state.hives[col], upCell = h.tipping ? h.tipping.oldUp : h.up;
    out[col] = { tips: h.tips, cell: h.cells[upCell].items.length, bottom: 0, owned: 0, ownedN: 0, garden: 0, park: 0, parkN: 0, foulsFor: 0 };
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
  state.robots.forEach(R => { if (robotInZone(R, LOAD[R.color])) { out[R.color].park += 5; out[R.color].parkN++; } });
  out.red.foulsFor = state.fouls.blue; out.blue.foulsFor = state.fouls.red;
  ['red', 'blue'].forEach(col => {
    const o = out[col];
    const a = state.autoScore && state.autoScore[col];
    o.leave = a ? a.leave : 0; o.leaveN = a ? a.leaveN : 0; o.autoPark = a ? a.park : 0; o.autoParkN = a ? a.parkN : 0;
    o.total = o.tips * 20 + o.cell * 2 + o.bottom + o.owned + o.garden + o.park + o.foulsFor + o.leave + o.autoPark;
  });
  return out;
}
function robotInZone(R, z) { // SAT entre el cuadrado rotado del robot y el rectángulo
  const c = Math.cos(R.h), s = Math.sin(R.h);
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [R.x + (a * c - b * s) * ROBOT_HALF, R.y + (a * s + b * c) * ROBOT_HALF]);
  const zc = [[z.x0, z.y0], [z.x1, z.y0], [z.x1, z.y1], [z.x0, z.y1]];
  return [[1, 0], [0, 1], [c, s], [-s, c]].every(([ax, ay]) => {
    const p1 = corners.map(p => p[0] * ax + p[1] * ay), p2 = zc.map(p => p[0] * ax + p[1] * ay);
    return Math.max(...p1) >= Math.min(...p2) && Math.max(...p2) >= Math.min(...p1);
  });
}

// ============================================================ PLANIFICADOR DE ESTRATEGIA
// Todo se calcula en el marco de la alianza ROJA y se rota 180° para la azul (el campo es simétrico).
const PL_LZ = { x: 14, y: 36.5 };                 // punto de PARK dentro de la LOADING ZONE roja
const PL_GARDEN = { x: 12, y: 133 };              // donde soltar en el GARDEN rojo
const PL_FLOWERS = [                              // FLOWERS del lado rojo y su punto de trabajo
  { key: 'flRear', x: 48, y: 4, spot: { x: 48, y: 20.5 } },
  { key: 'flSide', x: 4, y: 96, spot: { x: 20.5, y: 96 } },
];
const PL_FLOOR = [{ x: 42, y: 102 }, { x: 42, y: 42 }]; // piezas sueltas tras cada TIP y tiros fallados
const SWAP_BLUE = { wallRear: 'wallAudience', wallAudience: 'wallRear', flRear: 'flAud', flSide: 'flSideB', sideAud: 'sideRear', sideRear: 'sideAud' };
const rot180 = p => ({ x: 144 - p.x, y: 144 - p.y });
const plDist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function plLaunch() { return { launchHeight: S.launchHeight, launchAngle: S.launchAngle, flyD: S.flyD, rpm: S.rpm, aimOffset: 0 }; }
function startCandidates() {
  const c = [];
  for (let y = 9.5; y <= 134.5; y += 2) c.push({ x: 9.5, y, h: 0, wall: 'wallAlliance' });
  for (let x = 11.5; x <= 62.5; x += 2) {
    c.push({ x, y: 9.5, h: Math.PI / 2, wall: 'wallRear' });
    c.push({ x, y: 134.5, h: -Math.PI / 2, wall: 'wallAudience' });
  }
  // G304: fuera de la LOADING ZONE y sin tocar una FLOWER
  return c.filter(p => !(p.x - 9 < 11 && p.y + 9 > 25 && p.y - 9 < 48) && FLOWERS_DEF.every(f => Math.hypot(f.x - p.x, f.y - p.y) > 15));
}
function spotAccuracy(spot, up, L, n) {
  const fake = { color: 'red', x: 60, phi: up === 'A' ? HIVE_TILT : -HIVE_TILT, up, tipping: null };
  const v0 = launchSpeedIn(L.rpm, L.flyD);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const v = v0 * (1 + gauss() * S.velSD / 100), pit = (L.launchAngle + gauss() * S.angSD) * Math.PI / 180;
    const yaw = spot.h + gauss() * S.aimSD * Math.PI / 180;
    const ox = spot.x - Math.cos(spot.h), oy = spot.y - Math.sin(spot.h);
    const r = simShot('pollen', ox, oy, L.launchHeight, v * Math.cos(pit) * Math.cos(yaw), v * Math.cos(pit) * Math.sin(yaw), v * Math.sin(pit), [fake], 1 / 150, false);
    if (r.res === 'clear') k++;
  }
  return k / n;
}

function buildPlan() {
  const blue = S.plAlliance === 'blue';
  const shooter = S.plShooter === 'yes';
  const auto = shooter ? S.plAuto : (S.plAuto === 'shoot' ? 'park' : S.plAuto);
  const flower = S.plFlower === 'yes', pull = S.plPull === 'yes';
  const floorIntake = S.intakeMode !== 'none', pick = S.pickTypes;
  const canPollen = pick !== 'nectar', canNectar = pick !== 'pollen';
  const v = S.maxSpeedMs * IN_PER_M, a = S.accelMs * IN_PER_M;
  const travel = d => d / (v * 0.8) + v / a;           // ida con aceleración y giros
  const g = S.intakeTime, f = S.fireDelay, pT = S.placeTime;
  const P = { blue, shooter, auto, warn: [], sections: {}, map: {} };
  const N = (k, vars) => tr(blue && SWAP_BLUE[k] ? SWAP_BLUE[k] : k, vars);

  // ---------- fuentes de piezas disponibles para este robot
  const sources = [];
  if (pull && canPollen) PL_FLOWERS.forEach(fl => sources.push({ kind: 'flower', key: fl.key, near: fl.spot, n: 4 }));
  if (floorIntake) PL_FLOOR.forEach(q => sources.push({ kind: 'floor', near: q, n: Infinity }));
  const nearestSrc = p => sources.reduce((b, s) => (!b || plDist(p, s.near) < plDist(p, b.near) ? s : b), null);

  // ---------- puntos de tiro ① (CELL inicial hacia arriba) y ② (tras el TIP)
  let s1 = null, s2 = null, acc1 = 0, acc2 = 0, ownSide = true;
  if (shooter) {
    const L = plLaunch();
    let A = getSpots('red', 'A', L), B = getSpots('red', 'B', L);
    const own = list => list.filter(p => p.x <= 63);
    if (own(A).length && own(B).length) { A = own(A); B = own(B); } else ownSide = false;
    let best = null;
    A.forEach(p => B.forEach(q => {
      const sp = nearestSrc({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
      const c = plDist(p, q) + (sp ? 0.4 * (plDist(p, sp.near) + plDist(q, sp.near)) : 0) + 0.25 * (Math.abs(p.d - 45) + Math.abs(q.d - 45));
      if (!best || c < best.c) best = { c, p, q };
    }));
    if (best) { s1 = best.p; s2 = best.q; acc1 = spotAccuracy(s1, 'A', L, 120); acc2 = spotAccuracy(s2, 'B', L, 120); }
  }
  const acc = s1 ? (acc1 + acc2) / 2 : 0;
  P.map.s1 = s1; P.map.s2 = s2;

  // ---------- posición inicial
  const cands = startCandidates();
  const focus = shooter && s1 && auto === 'shoot' ? s1 : auto !== 'none' ? PL_LZ : (s1 || (sources[0] && sources[0].near) || PL_GARDEN);
  const start = cands.reduce((b, c) => (!b || plDist(c, focus) < plDist(b, focus) ? c : b), null);
  const partnerFocus = S.plPartner === 'shooter' && s1 ? { x: s1.x, y: 144 - s1.y } : (auto !== 'none' ? PL_LZ : PL_GARDEN);
  const pStart = cands.filter(c => plDist(c, start) >= 30).reduce((b, c) => (!b || plDist(c, partnerFocus) < plDist(b, partnerFocus) ? c : b), null);
  P.map.start = start; P.map.pStart = pStart; P.start = start;

  // ---------- AUTO
  let autoPts = 0, autoTipP = 0, autoExtra = 0, autoT = 0, autoParks = false, useS2 = false;
  const secA = [];
  if (auto === 'none') secA.push(tr('aNone'));
  else if (auto === 'park' || !s1) {
    autoT = travel(plDist(start, PL_LZ)) + 0.5;
    autoParks = autoT <= 30; autoPts = 3 + (autoParks ? 5 : 0);
    if (S.plAuto === 'shoot' && !shooter) secA.push(tr('aNoShooter'));
    secA.push(tr('aPark1', { s: autoT.toFixed(0) }));
    P.map.auto = [start, PL_LZ];
  } else {
    const shotsTip = Math.min(4, Math.max(1, Math.ceil(1 / Math.max(acc1, 0.05))));
    const tA = travel(plDist(start, s1)) + 1 + shotsTip * f + 0.8;
    const withS2 = tA + travel(plDist(s1, s2)) + 1 + (4 - shotsTip) * f + travel(plDist(s2, PL_LZ));
    const noS2 = tA + travel(plDist(s1, PL_LZ));
    useS2 = shotsTip < 4 && withS2 <= 28;
    autoT = useS2 ? withS2 : noS2;
    autoTipP = 1 - Math.pow(1 - acc1, shotsTip === 4 ? 4 : shotsTip + 1);
    autoExtra = useS2 ? (4 - shotsTip) * acc2 : 0;
    autoParks = autoT <= 30;
    autoPts = 3 + (autoParks ? 5 : 0) + 20 * autoTipP;
    secA.push(tr('aShoot1', { d: s1.d.toFixed(0) }));
    secA.push(tr('aChance', { p: Math.round(acc1 * 100), q: Math.round(autoTipP * 100) }));
    if (useS2) secA.push(tr('aShoot2'));
    secA.push(autoParks ? tr('aShoot3', { s: autoT.toFixed(0) }) : tr('aTooLong', { s: autoT.toFixed(0) }));
    P.map.auto = useS2 ? [start, s1, s2, PL_LZ] : [start, s1, PL_LZ];
  }
  if (auto !== 'none') secA.push(tr('aSide'));
  P.sections.auto = secA;

  // ---------- final (último minuto): FLOWER + PARK
  const target = PL_FLOWERS.reduce((b, fl) => (!b || plDist(fl.spot, PL_LZ) < plDist(b.spot, PL_LZ) ? fl : b), null);
  const workPt = s1 || (sources[0] && sources[0].near) || PL_GARDEN;
  let flowerPts = 0, E = travel(plDist(workPt, PL_LZ)) + 1, elems = 0;
  const secE = [];
  if (flower && canNectar) {
    const nN = pick === 'nectar' ? 2 : 1; elems = pick === 'both' ? 4 : 2;
    flowerPts = 5 + 2 * elems;
    E = travel(plDist(workPt, PL_LZ)) + nN * g + 2 + travel(plDist(PL_LZ, target.spot)) + elems * pT + travel(plDist(target.spot, PL_LZ)) + 1;
    secE.push(tr('eFlower', { k: tr(nN === 1 ? 'eOneNectar' : 'eTwoNectar'), flower: N(target.key) }));
    secE.push(tr(pick === 'both' ? 'eFlowerScoreBoth' : 'eFlowerScore', { p: flowerPts }));
    secE.push(tr('eSteal'));
    P.map.end = [workPt, PL_LZ, target.spot, PL_LZ];
  } else if (flower && !canNectar) {
    secE.push(tr('eNoNectar'));
    P.map.end = [workPt, PL_LZ];
  } else {
    secE.push(tr('eNoFlower'));
    P.map.end = [workPt, PL_LZ];
  }
  secE.push(tr('ePark', { s: travel(plDist(workPt, PL_LZ)).toFixed(0) }));
  secE.push(tr('eNoG410'));
  P.sections.end = secE;
  P.map.flower = flower && canNectar ? target : null;

  // ---------- TELEOP
  const secT = [];
  let telePts = 0, tips = 0, ballsIn = 0, mass = autoTipP > 0.5 ? autoExtra * 25 : 135, gardenPts = 0, cycles = 0, cyc = 0;
  let budget = 120 - E - 4;
  const left = sources.map(s => ({ ...s }));
  const nextSrc = from => left.filter(s => s.n > 0).reduce((b, s) => (!b || plDist(from, s.near) < plDist(from, b.near) ? s : b), null);
  if (shooter && s1) {
    const mid = { x: (s1.x + s2.x) / 2, y: (s1.y + s2.y) / 2 };
    const addShots = (n, p) => { for (let i = 0; i < n; i++) { ballsIn += p; mass += 25 * p; if (mass >= S.tipMass) { tips++; mass = 0; } } };
    if (auto !== 'shoot' && canPollen) { const t0 = travel(plDist(start, s1)) + 4 * f + 1; budget -= t0; addShots(4, acc1); cycles++; }
    const times = [];
    if (canPollen) {
      for (let guard = 0; guard < 40; guard++) {
        const src = nextSrc(mid); if (!src) break;
        const spacing = src.kind === 'floor' ? 14 / (v * 0.8) : 0.15;
        const t = 2 * travel(plDist(mid, src.near)) + 4 * (g + spacing) + 4 * f + 2;
        if (t > budget) break;
        budget -= t; src.n -= 4; times.push(t); addShots(4, acc); cycles++;
      }
    } else if (floorIntake) { // solo NECTAR: llega 1 por cada TIP de la alianza por la LOADING ZONE
      const t = 2 * travel(plDist(mid, PL_LZ)) + 2 * g + 2 * f + 2; const n = Math.min(3, Math.floor(budget / t));
      for (let i = 0; i < n; i++) { addShots(2, acc); times.push(t); cycles++; }
    }
    cyc = times.length ? times.reduce((x, y) => x + y, 0) / times.length : 0;
    const leftover = Math.round(mass / 25);
    telePts = tips * 20 + leftover * 2;
    const first = left.find(s => s.kind === 'flower');
    secT.push(tr('tLoop', { src: first ? N(first.key) : tr('srcFloor') }));
    if (times.length) secT.push(tr('tCycle', { s: cyc.toFixed(0), c: cycles, tips, n: ballsIn.toFixed(0) }));
    secT.push(tr('tTipMath', { n: Math.ceil(S.tipMass / 25) }));
    if (!ownSide) secT.push(tr('tNoSpotsOwn'));
    if (sources.some(s => s.kind === 'flower')) secT.push(tr('tSourceFlower'));
    if (floorIntake) secT.push(tr('tSourceFloor')); else secT.push(tr('tNoIntake', { n: 4 + (pull ? 8 : 0) }));
    if (!canPollen) secT.push(tr('tNoPick'));
    if (floorIntake && canPollen) secT.push(tr('tGardenCost'));
    P.map.loop = first ? [s1, first.near, s2] : [s1, PL_FLOOR[0], s2];
  } else if (shooter) {
    secT.push(tr('tNoSpots'));
  } else {
    if (!sources.length) secT.push(tr('nNoIntake'));
    else {
      const times = [];
      let carried = 0;
      for (let guard = 0; guard < 30; guard++) {
        const src = nextSrc(PL_GARDEN); if (!src || carried >= 20) break;
        const spacing = src.kind === 'floor' ? 14 / (v * 0.8) : 0.15;
        const t = 2 * travel(plDist(PL_GARDEN, src.near)) + 4 * (g + spacing) + 4 * 0.3 + 2;
        if (t > budget) break;
        budget -= t; src.n -= 4; carried += 4; times.push(t);
      }
      gardenPts = carried; telePts = gardenPts; cycles = times.length;
      cyc = times.length ? times.reduce((x, y) => x + y, 0) / times.length : 0;
      secT.push(tr('nGarden'));
      if (times.length) secT.push(tr('nCycle', { s: cyc.toFixed(0), pts: gardenPts }));
      if (S.plPartner !== 'none') secT.push(tr('nFeed'));
      secT.push(tr('nDefense'));
      const src0 = sources[0];
      P.map.loop = [PL_GARDEN, (src0 && src0.near) || PL_FLOOR[0], PL_GARDEN];
    }
  }
  P.sections.teleop = secT;
  telePts += 5 + flowerPts; // PARK + FLOWER

  // ---------- posición inicial (texto)
  P.sections.start = [
    tr('stStart', { wall: N(start.wall) }),
    tr('stWhy_' + (shooter && s1 && auto === 'shoot' ? 'shoot' : auto !== 'none' ? 'park' : 'none')),
    tr('stReq'),
  ];
  if (pStart) P.sections.start.push(tr('stPartner'));

  // ---------- alianza
  const secAl = [];
  const myTips = tips + (autoTipP > 0.5 ? 1 : 0);
  let allyTips = myTips;
  if (S.plPartner === 'shooter') allyTips += shooter ? Math.max(1, Math.round(myTips * 0.8)) : 3 + 1;
  if (shooter && S.plPartner === 'shooter') {
    const mineFl = (sources.find(x => x.kind === 'flower') || { key: PL_FLOWERS[0].key }).key;
    const theirsFl = PL_FLOWERS.find(x => x.key !== mineFl).key;
    secAl.push(tr('alSS', { mine: N(mineFl), theirs: N(theirsFl) }));
  }
  else if (shooter && S.plPartner === 'none') secAl.push(tr('alSN'));
  else if (!shooter && S.plPartner === 'shooter') secAl.push(tr('alNS'));
  else if (!shooter && S.plPartner === 'none') secAl.push(tr('alNN'));
  else secAl.push(tr('alU'));
  secAl.push(tr('alSwarm'));
  if (S.plPartner !== 'unknown' || shooter) secAl.push(tr('alPoll', { t: allyTips, rp: tr(allyTips >= 7 ? 'rpBoth' : allyTips >= 4 ? 'rpOne' : 'rpNone') }));
  P.sections.alliance = secAl;
  P.sections.rules = [tr('rG417'), tr('rG418'), tr('rG408')];

  // ---------- rol y puntaje
  P.role = shooter ? (S.plPartner === 'shooter' ? 'co' : 'scorer') : (S.plPartner === 'shooter' ? 'feeder' : flower ? 'flower' : 'support');
  P.autoPts = Math.round(autoPts); P.telePts = Math.round(telePts); P.total = P.autoPts + P.telePts;
  P.allyTips = allyTips; P.swarmMine = (auto !== 'none' ? 3 + (autoParks ? 5 : 0) : 0) + 5;
  P.acc = acc; P.useS2 = useS2;
  P.red = { s1, s2, start, pStart, auto: P.map.auto, loop: P.map.loop, end: P.map.end };
  // rotar para la alianza azul
  if (blue) {
    const R = p => (p ? { ...p, ...rot180(p) } : p);
    ['s1', 's2', 'start', 'pStart'].forEach(k => { P.map[k] = R(P.map[k]); });
    ['auto', 'loop', 'end'].forEach(k => { if (P.map[k]) P.map[k] = P.map[k].map(R); });
    if (P.map.flower) P.map.flower = { ...P.map.flower, ...rot180(P.map.flower) };
  }
  return P;
}

let plan = null, planTimer = 0;
function schedulePlan() { clearTimeout(planTimer); planTimer = setTimeout(renderPlan, 120); }
function renderPlan() {
  if (!$('plSections')) return;
  plan = buildPlan();
  $('plRole').textContent = tr('role_' + plan.role);
  $('plRoleSub').textContent = tr('role_' + plan.role + '_sub');
  $('plScore').innerHTML = `<div class="pts">≈ ${plan.total}</div><div class="ptsl">${tr('estSub', { a: plan.autoPts, t: plan.telePts })}</div>`;
  const rp = [
    [tr('rpSwarmShort'), plan.swarmMine >= 8],
    ['POLLINATOR 1', plan.allyTips >= 4], ['POLLINATOR 2', plan.allyTips >= 7],
  ];
  $('plRp').innerHTML = rp.map(([l, on]) => `<span class="${on ? 'on' : ''}">${on ? '✔ ' : ''}${l}</span>`).join('');
  const order = [['start', 'secStart', '★'], ['auto', 'secAuto', 'A'], ['teleop', 'secTeleop', 'T'], ['end', 'secEnd', 'E'], ['alliance', 'secAlliance', '⚑'], ['rules', 'secRules', '!']];
  $('plSections').innerHTML = order.map(([k, t, b]) => `<div class="psec"><h3><span class="badge">${b}</span>${tr(t)}</h3><ul>${plan.sections[k].map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('');
  $('plSum').textContent = tr('plRobotSum', { drive: S.drive === 'tank' ? 'Tank' : 'Mecanum', speed: S.maxSpeedMs.toFixed(2), intake: tr('chipIntake')[S.intakeMode], pick: tr('pick_' + S.pickTypes) });
  $('plShooterHint').textContent = tr('plShooterHint')[S.plShooter];
  $('planLegend').innerHTML = [['lgStart', '#ffe14d', 'sq'], ['lgSpot', '#f28a2e', ''], ['lgAuto', '#a855f7', 'ln'], ['lgTele', '#f97316', 'ln'], ['lgEnd', '#22c55e', 'ln'], ['lgSrc', '#eab308', 'dm']]
    .map(([k, c, t]) => `<span><i class="dot ${t}" style="background:${c}"></i>${tr(k)}</span>`).join('');
  drawPlanMap();
}
function drawPlanMap() {
  const c = $('planMap'); if (!c || !plan) return;
  const g = c.getContext('2d'), M = plan.map, s = c.width / 152, o = 4 * s;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  g.setTransform(s, 0, 0, s, o, o);
  g.fillStyle = '#5f636b'; g.fillRect(0, 0, 144, 144);
  g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 0.4;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 24, 0); g.lineTo(i * 24, 144); g.moveTo(0, i * 24); g.lineTo(144, i * 24); g.stroke(); }
  // mitad propia
  g.fillStyle = plan.blue ? 'rgba(42,106,232,.10)' : 'rgba(224,16,58,.10)'; g.fillRect(plan.blue ? 72 : 0, 0, 72, 144);
  const zr = (z, col) => { g.fillStyle = col; g.fillRect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0); };
  zr(ZONES.loadRed, 'rgba(224,16,58,.5)'); zr(ZONES.loadBlue, 'rgba(42,106,232,.5)');
  zr({ x0: 0, x1: 23, y0: 141, y1: 144 }, '#e0103a'); zr({ x0: 121, x1: 144, y0: 0, y1: 3 }, '#2a6ae8');
  g.fillStyle = '#a3aab4'; LEG_X.forEach(x => g.fillRect(x - 1, LEG_Y0, 2, LEG_Y1 - LEG_Y0));
  g.fillStyle = 'rgba(224,16,58,.6)'; g.fillRect(50, 60, 20, 24); g.fillStyle = 'rgba(42,106,232,.6)'; g.fillRect(74, 60, 20, 24);
  FLOWERS_DEF.forEach(f => { g.fillStyle = '#ff8fb1'; g.beginPath(); g.arc(f.x, f.y, 4, 0, 7); g.fill(); });
  if (M.flower) { g.strokeStyle = '#22c55e'; g.lineWidth = 1.2; g.beginPath(); g.arc(M.flower.x, M.flower.y, 6.5, 0, 7); g.stroke(); }
  const path = (pts, col, dash, w) => {
    if (!pts || pts.length < 2) return;
    g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.setLineDash([]);
    for (let i = 1; i < pts.length; i++) { // flechas
      const p0 = pts[i - 1], p1 = pts[i], ang = Math.atan2(p1.y - p0.y, p1.x - p0.x), L = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      if (L < 6) continue;
      const mx = p0.x + (p1.x - p0.x) * 0.55, my = p0.y + (p1.y - p0.y) * 0.55;
      g.fillStyle = col; g.beginPath(); g.moveTo(mx + Math.cos(ang) * 3, my + Math.sin(ang) * 3);
      g.lineTo(mx + Math.cos(ang + 2.5) * 2.6, my + Math.sin(ang + 2.5) * 2.6); g.lineTo(mx + Math.cos(ang - 2.5) * 2.6, my + Math.sin(ang - 2.5) * 2.6); g.fill();
    }
  };
  path(M.end, '#22c55e', [1.6, 1.8], 1.3);
  path(M.loop, '#f97316', [], 1.6);
  path(M.auto, '#a855f7', [3, 2], 1.6);
  const srcPts = (M.loop || []).slice(1, -1);
  srcPts.forEach(p => { g.fillStyle = '#eab308'; g.save(); g.translate(p.x, p.y); g.rotate(Math.PI / 4); g.fillRect(-2.6, -2.6, 5.2, 5.2); g.restore(); });
  const spot = (p, label) => {
    if (!p) return;
    g.fillStyle = '#f28a2e'; g.strokeStyle = '#2a1300'; g.lineWidth = 0.6; g.beginPath(); g.arc(p.x, p.y, 4.4, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#2a1300'; g.font = 'bold 5.5px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, p.x, p.y + 0.3);
  };
  spot(M.s1, '1'); spot(M.s2, '2');
  const robot = (p, mine) => {
    if (!p) return;
    g.save(); g.translate(p.x, p.y); g.rotate(p.h + (plan.blue ? Math.PI : 0));
    g.fillStyle = mine ? (plan.blue ? '#1f5fd6' : '#d6002a') : 'rgba(255,255,255,.12)';
    g.strokeStyle = mine ? '#ffe14d' : '#fff'; g.lineWidth = mine ? 1.4 : 0.9; g.setLineDash(mine ? [] : [2, 1.4]);
    g.fillRect(-9, -9, 18, 18); g.strokeRect(-9, -9, 18, 18); g.setLineDash([]);
    g.fillStyle = mine ? '#fff' : 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(8, 0); g.lineTo(1, 4.5); g.lineTo(1, -4.5); g.fill();
    g.restore();
    g.fillStyle = mine ? '#ffe14d' : '#fff'; g.font = 'bold 6px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(mine ? '★' : '②', p.x, p.y - 12.5);
  };
  robot(M.pStart, false); robot(M.start, true);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,255,255,.8)'; g.font = `${4.5 * s}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText(tr('audience'), c.width / 2, c.height - 0.8 * s); g.textAlign = 'left';
}
let matchStart = null; // posición inicial del plan para la partida de prueba (marco rojo)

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
  if (code === 'KeyC') { setCam((cam.mode + 1) % CAMS.length); return; }
  const dn = /^(Digit|Numpad)([1-4])$/.exec(code); if (dn) { setCam(+dn[2] - 1); return; }
  if (code === 'Digit0' || code === 'Numpad0') { resetView(); return; }
  if (code === 'Equal' || code === 'NumpadAdd') { zoomBy(1 / 1.15); return; }
  if (code === 'Minus' || code === 'NumpadSubtract') { zoomBy(1.15); return; }
  if (code === 'KeyT') { state.preview = !state.preview; return; }
  if (state.phase !== 'play' || demo) return;
  const P = state.player;
  if (code === 'Space') launch(P);
  if (code === 'KeyI') {
    if (P.intakeMode === 'auto') P.intake = !P.intake;
    else toast(tr(P.intakeMode === 'manual' ? 'tManual' : 'tNoFloor'), 'info');
  }
  if (code === 'KeyR' || code === 'KeyF') placeInFlower(P);
  if (code === 'KeyG') dropItem(P);
  if (code === 'Tab') cycleHeld(P);
  if (code === 'ArrowUp') changeRpm(100);
  if (code === 'ArrowDown') changeRpm(-100);
}
function changeRpm(d) { state.rpm = clamp(state.rpm + d, 500, 8000); }
function readInput() {
  let fwd = 0, strafe = 0, turn = 0, padHold = false;
  const P0 = state.player, tank = P0.drive === 'tank';
  if (keys.KeyW) fwd += 1; if (keys.KeyS) fwd -= 1;
  if (tank) { if (keys.KeyD) turn += 1; if (keys.KeyA) turn -= 1; }
  else { if (keys.KeyD) strafe += 1; if (keys.KeyA) strafe -= 1; }
  if (keys.KeyE || keys.ArrowRight) turn += 1; if (keys.KeyQ || keys.ArrowLeft) turn -= 1;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = pads && [...pads].find(p => p);
  if (gp) {
    const dz = v => Math.abs(v) < 0.12 ? 0 : v;
    if (tank) turn += dz(gp.axes[0] || 0); else strafe += dz(gp.axes[0] || 0);
    fwd -= dz(gp.axes[1] || 0); turn += dz(gp.axes[2] || 0);
    const pressed = gp.buttons.map(b => b.pressed || b.value > 0.5);
    const edge = i => pressed[i] && !padPrev[i];
    if (edge(9)) togglePause();
    if (edge(8)) setCam((cam.mode + 1) % CAMS.length);
    if (state.phase === 'play') {
      const P = state.player;
      if (edge(0) || edge(7)) launch(P);
      if (edge(2)) placeInFlower(P);
      if (edge(1)) dropItem(P);
      if (edge(3)) cycleHeld(P);
      if (edge(4) && P.intakeMode === 'auto') P.intake = !P.intake;
      if (P.intakeMode !== 'auto') padHold = !!(pressed[4] || pressed[5]);
      if (edge(12)) changeRpm(100);
      if (edge(13)) changeRpm(-100);
      if (edge(14)) zoomBy(1.15);
      if (edge(15)) zoomBy(1 / 1.15);
    }
    padPrev = pressed;
  }
  fwd = clamp(fwd, -1, 1); strafe = clamp(strafe, -1, 1);
  if (P0.intakeMode !== 'auto') P0.intake = !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyJ || padHold);
  if (tank) { const [hx, hy] = robotForward(P0); return { vx: hx * fwd, vy: hy * fwd, turn: clamp(turn, -1, 1) }; }
  const [cfx, cfy] = camForward(), rx = -cfy, ry = cfx;
  return { vx: cfx * fwd + rx * strafe, vy: cfy * fwd + ry * strafe, turn: clamp(turn, -1, 1) };
}

// ============================================================ CÁMARA
// Cada cámara: punto mirado (look) y desplazamiento (off) en coords del campo.
// El usuario puede girar (yaw), inclinar (pitch) y hacer zoom sobre cada una.
const CAMS = [
  { name: 'Piloto (área roja)', look: () => [76, 72, 16], off: [-116, 0, 64] },
  { name: 'Seguimiento', look: R => { const [fx, fy] = robotForward(R); return [R.x + fx * 30, R.y + fy * 30, 10]; },
    off: R => { const [fx, fy] = robotForward(R); return [-fx * 76, -fy * 76, 32]; } },
  { name: 'Cenital', look: () => [72, 72, 0], off: [0, 1.5, 235] },
  { name: 'Público', look: () => [72, 76, 10], off: [0, 150, 95] },
];
const cam = { mode: 0, zoom: [1, 1, 1, 1], yaw: [0, 0, 0, 0], pitch: [0, 0, 0, 0], az: 0, init: false };
let camPos, camLook, camUp;
function setCam(m) { cam.mode = m; toast(tr('camToast', { n: tr('camNames')[m] }), 'info'); updateCamBar(); }
function zoomBy(f) { cam.zoom[cam.mode] = clamp(cam.zoom[cam.mode] * f, 0.3, 2.6); updateCamBar(); }
function resetView() { cam.zoom[cam.mode] = 1; cam.yaw[cam.mode] = 0; cam.pitch[cam.mode] = 0; updateCamBar(); }
function updateCamBar() {
  document.querySelectorAll('#camModes button').forEach(b => b.classList.toggle('on', +b.dataset.cam === cam.mode));
  $('zoomLab').textContent = Math.round(100 / cam.zoom[cam.mode]) + '%';
}
function camForward() {
  if (cam.mode === 1 && Math.abs(cam.yaw[1]) < 0.35) return robotForward(state.player); // seguimiento: relativo al robot
  return [-Math.cos(cam.az), -Math.sin(cam.az)];
}
function initCameraControls() {
  camPos = new THREE.Vector3(); camLook = new THREE.Vector3(); camUp = new THREE.Vector3(0, 1, 0);
  const el = renderer.domElement;
  let drag = null;
  el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
    cam.yaw[cam.mode] -= dx * 0.006; cam.pitch[cam.mode] = clamp(cam.pitch[cam.mode] + dy * 0.004, -1.4, 1.4);
  });
  const end = () => { drag = null; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', resetView);
  el.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  document.querySelectorAll('#camModes button').forEach(b => b.addEventListener('click', () => { setCam(+b.dataset.cam); b.blur(); }));
  $('zoomIn').onclick = e => { zoomBy(1 / 1.2); e.currentTarget.blur(); };
  $('zoomOut').onclick = e => { zoomBy(1.2); e.currentTarget.blur(); };
  $('camReset').onclick = e => { resetView(); e.currentTarget.blur(); };
  document.querySelectorAll('#camBar button').forEach(b => b.addEventListener('mousedown', e => e.preventDefault()));
  updateCamBar();
}
function updateCamera(dt) {
  const R = state.player, C = CAMS[cam.mode], m = cam.mode;
  const look = C.look(R), off = typeof C.off === 'function' ? C.off(R) : C.off;
  let r = Math.hypot(...off), az = Math.atan2(off[1], off[0]), el = Math.asin(off[2] / r);
  az += cam.yaw[m]; el = clamp(el - cam.pitch[m], 0.06, 1.5675); r *= cam.zoom[m];
  cam.az = az;
  const ox = r * Math.cos(el) * Math.cos(az), oy = r * Math.cos(el) * Math.sin(az), oz = r * Math.sin(el);
  const pos = f2t(look[0] + ox, look[1] + oy, look[2] + oz), lk = f2t(...look);
  const up = el > 1.25 ? new THREE.Vector3(-Math.cos(az), 0, -Math.sin(az)) : new THREE.Vector3(0, 1, 0);
  const k = cam.init ? 1 - Math.exp(-dt * (m === 1 ? 6 : 12)) : 1; cam.init = true;
  camPos.lerp(pos, k); camLook.lerp(lk, k); camUp.lerp(up, k).normalize();
  camera.position.copy(camPos); camera.up.copy(camUp); camera.lookAt(camLook);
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
  const R = state.player, sc = computeScore();
  const tm = $('timer');
  const inAuto = state.phase === 'auto' || (demo && state.phase === 'countdown');
  tm.textContent = inAuto ? fmtTime(state.autoT) : fmtTime(state.t);
  tm.className = S.practice || inAuto || state.phase === 'trans' ? '' : state.t <= 20 ? 'crit' : state.t <= 60 ? 'warn' : '';
  if (demo) {
    const A = R.ai || {}, sp = R.cap && R.cap.spots;
    let act = R.place ? tr('dm_placing') : R.grab ? tr('dm_grab') : tr('dm_' + (A.mode || 'idle'));
    if (A.mode === 'shoot' && A.goal && sp) act += sp.A && dist(A.goal, sp.A) < 1 ? ' ①' : sp.B && dist(A.goal, sp.B) < 1 ? ' ②' : '';
    if (state.phase === 'trans') act = tr('phTrans');
    $('hudBottom').textContent = tr(demo.mode === 'alliance' ? 'demoHudA' : 'demoHud', { act });
  }
  $('phaseLab').textContent = inAuto ? 'AUTO' : state.phase === 'trans' ? tr('phTrans') : state.phase === 'countdown' ? tr('phReady') : state.phase === 'settle' || state.phase === 'done' ? tr('phEnd') : S.practice ? tr('phPractice') : state.t <= 60 ? tr('phUnlocked') : 'TELEOP';
  $('scoreRed').textContent = sc.red.total; $('tipLab').textContent = `TIPS ${sc.red.tips}`;
  $('scoreBlue').textContent = sc.blue.total; $('tipLabB').textContent = `TIPS ${sc.blue.tips}`;
  const hb = $('heldBox'); hb.innerHTML = '';
  for (let i = 0; i < MAX_HELD; i++) {
    const b = R.held[i], d = document.createElement('div');
    d.className = 'ball' + (b ? (b.type === 'pollen' ? ' small' : '') : ' empty');
    if (b) d.style.background = CSS_COL[b.color];
    if (i === 0 && b) { d.style.outline = '2px solid #fff'; d.style.outlineOffset = '2px'; }
    hb.appendChild(d);
  }
  const il = $('intakeLab');
  if (R.intakeMode === 'auto') { il.textContent = tr(R.intake ? 'inAutoOn' : 'inAutoOff'); il.style.color = hc(R.intake ? 'good' : 'bad'); }
  else { il.textContent = tr(R.intakeMode === 'manual' ? 'inManual' : 'inFlower') + (R.intake ? tr('inPicking') : 'Shift/J'); il.style.color = hc(R.intake ? 'good' : 'alt'); }
  $('driveLab').textContent = R.drive === 'tank' ? 'Tank' : 'Mecanum';
  $('spdLab').textContent = ms(Math.hypot(R.vx, R.vy)).toFixed(2) + ' m/s';
  const al = $('actLab');
  if (R.place) { al.textContent = tr('actPlace', { s: Math.max(0, R.place.t).toFixed(1) }); al.style.color = hc('alt'); }
  else if (R.grab) { al.textContent = tr('actGrab', { s: Math.max(0, R.grab.t).toFixed(1) }); al.style.color = hc('good'); }
  else { al.textContent = '–'; al.style.color = ''; }
  const v = launchSpeedIn(state.rpm, S.flyD);
  $('rpmLab').textContent = state.rpm; $('velLab').textContent = ms(v).toFixed(2) + ' m/s';
  const oc = openingCenter(state.hives[R.color]);
  $('distLab').textContent = Math.hypot(oc[0] - R.x, oc[1] - R.y).toFixed(0) + ' in';
  const pl = $('predLab');
  if (!lastPred) { pl.textContent = R.held.length ? '–' : tr('prNone'); pl.style.color = ''; }
  else if (lastPred.res === 'clear' && lastPred.hiveColor === R.color) { pl.textContent = tr('prClean'); pl.style.color = hc('good'); }
  else if (lastPred.res === 'clear') { pl.textContent = tr('prRival'); pl.style.color = hc('bad'); }
  else if (lastPred.res === 'rim') { pl.textContent = tr('prRim'); pl.style.color = hc('warn'); }
  else { pl.textContent = tr('prMiss'); pl.style.color = hc('bad'); }
  $('shotLab').textContent = `${state.stats.shots} / ${state.stats.clear}`;
  $('resLab').textContent = state.reserve[R.color];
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
  state.flowers.forEach(f => {
    const nec = f.stack.filter(b => b.type === 'nectar'), top = nec.length ? nec[nec.length - 1].color : null;
    g.fillStyle = top ? CSS_COL[top] : '#ff8fb1'; g.beginPath(); g.arc(f.x, f.y, 4, 0, 7); g.fill();
    g.fillStyle = top ? '#fff' : '#222'; g.font = '5px sans-serif'; g.fillText(f.stack.length, f.x - 1.5, f.y + 1.8);
  });
  state.balls.forEach(b => { g.fillStyle = CSS_COL[b.color]; g.globalAlpha = b.z > 6 ? 0.6 : 1; g.beginPath(); g.arc(b.x, b.y, b.r * 1.15, 0, 7); g.fill(); });
  g.globalAlpha = 1;
  if (state.preview && lastPred) { g.strokeStyle = lastPred.res === 'clear' && lastPred.hiveColor === state.player.color ? '#22dd66' : '#ff5a6e'; g.lineWidth = 0.8; g.beginPath(); lastPred.pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }
  state.robots.forEach(R => {
    g.save(); g.translate(R.x, R.y); g.rotate(R.h);
    g.fillStyle = R.color === 'red' ? '#d6002a' : '#1f5fd6'; g.fillRect(-9, -9, 18, 18);
    if (R.isPlayer) { g.strokeStyle = '#ffe14d'; g.lineWidth = 1.6; g.strokeRect(-9, -9, 18, 18); }
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(9, 0); g.lineTo(1, 5); g.lineTo(1, -5); g.fill(); g.restore();
  });
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `${5 * s}px sans-serif`; g.textAlign = 'center'; g.fillText(tr('audience'), c.width / 2, c.height - 1.5 * s); g.textAlign = 'left';
}

// ============================================================ BUCLE PRINCIPAL
let autopilot = false; // solo para pruebas (__sim.autopilot)
let lastT = 0, acc = 0, running = false, paused = false, lastBeep = 4;
let demo = null, demoSpeed = 1; // demo autónoma del plan: { mode: 'robot' | 'alliance' }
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
  $('toasts').innerHTML = ''; cam.init = false; lastBeep = 4;
  const P = state.player;
  $('hudBottom').textContent = tr('hudHelp', { move: tr(P.drive === 'tank' ? 'helpTank' : 'helpMec'), intake: tr(P.intakeMode === 'auto' ? 'helpAuto' : 'helpHold') });
  $('spdGrp').classList.toggle('hidden', !demo);
  if (demo) { state.autoT = 30; cam.mode = 2; setSpeed(demoSpeed); updateCamBar(); }
}
function setSpeed(v) { demoSpeed = v; document.querySelectorAll('#spdGrp button').forEach(b => b.classList.toggle('on', +b.dataset.spd === v)); }
function endAuto() {
  const sc = { red: { leave: 0, leaveN: 0, park: 0, parkN: 0 }, blue: { leave: 0, leaveN: 0, park: 0, parkN: 0 } };
  state.robots.forEach(R => {
    const touching = R.x - ROBOT_HALF < 1.2 || R.x + ROBOT_HALF > 142.8 || R.y - ROBOT_HALF < 1.2 || R.y + ROBOT_HALF > 142.8;
    if (!touching && Math.hypot(R.x - R.x0, R.y - R.y0) > 3) { sc[R.color].leave += 3; sc[R.color].leaveN++; }
    if (robotInZone(R, LOAD[R.color])) { sc[R.color].park += 5; sc[R.color].parkN++; }
  });
  state.autoScore = sc;
  const pts = sc.red.leave + sc.red.park + state.hives.red.tips * 20;
  state.phase = 'trans'; state.transT = 3; state.autoTips = state.hives.red.tips;
  sfx('buzzer'); $('bigmsg').textContent = tr('autoDone');
  toast(tr('tAutoEnd', { p: pts }), 'gold');
}
function togglePause() {
  if (!state || state.phase === 'done' || $('game').classList.contains('hidden')) return;
  paused = !paused; $('pauseOv').classList.toggle('hidden', !paused);
}
function step(dt) {
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== lastBeep && n > 0) { lastBeep = n; sfx('beep'); }
    $('bigmsg').textContent = n > 0 ? n : tr('go');
    if (state.countdown <= 0) { state.phase = demo ? 'auto' : 'play'; sfx('bell'); setTimeout(() => { if (state.phase === 'play') $('bigmsg').textContent = ''; }, 700); }
  } else if (state.phase === 'play') {
    if (S.practice) state.t += dt;
    else {
      const before = state.t; state.t -= dt;
      if (before > 60 && state.t <= 60) unlockEndgame();
      if (before > 20 && state.t <= 20) { sfx('whistle'); toast(tr('t20'), 'gold'); }
      if (state.t <= 0) { state.t = 0; endMatch(); }
    }
  } else if (state.phase === 'auto') {
    state.autoT -= dt; if (state.autoT <= 0) { state.autoT = 0; endAuto(); }
  } else if (state.phase === 'trans') {
    state.transT -= dt;
    if (state.transT <= 0) {
      state.phase = 'play'; state.t = MATCH_TIME; sfx('bell'); $('bigmsg').textContent = tr('go');
      setTimeout(() => { if (state.phase === 'play') $('bigmsg').textContent = ''; }, 700);
      state.robots.forEach(R => { if (R.ai) { R.ai.think = 0; R.ai.goal = null; } });
    }
  } else if (state.phase === 'settle') {
    state.settle -= dt;
    if (state.settle <= 0 && !Object.values(state.hives).some(h => h.tipping)) showResults();
  }
  if (['play', 'settle', 'auto', 'trans'].includes(state.phase)) {
    const playing = state.phase === 'play' || state.phase === 'auto';
    state.robots.forEach(R => {
      const cmd = !playing ? { vx: 0, vy: 0, turn: 0 } : R.isPlayer && !autopilot && !demo ? readInput() : aiControl(R, dt);
      updateRobot(R, dt, cmd);
    });
    robotCollisions();
    if (state.phase === 'play') trackStep(dt);
    updateBalls(dt);
    Object.values(state.hives).forEach(h => updateHive(h, dt));
    state.pendingNectar.forEach(p => p.t -= dt);
    state.pendingNectar.filter(p => p.t <= 0).forEach(p => spawnNectar(p.color));
    state.pendingNectar = state.pendingNectar.filter(p => p.t > 0);
  } else if (state.phase === 'countdown' && !demo) readInput();
}
function unlockEndgame() {
  state.unlocked = true; sfx('chime');
  toast(tr('tUnlock'), 'gold');
  ['red', 'blue'].forEach(col => { for (let i = 0; i < state.reserve[col]; i++) queueNectar(col, 0.8 + i * 0.6); state.reserve[col] = 0; });
}
function endMatch() {
  state.phase = 'settle'; state.settle = 2.5; state.robots.forEach(R => R.disabled = true);
  sfx('buzzer'); $('bigmsg').textContent = tr('end');
}
function finishEarly() { paused = false; $('pauseOv').classList.add('hidden'); state.robots.forEach(R => R.disabled = true); state.phase = 'settle'; state.settle = 1.5; $('bigmsg').textContent = tr('end'); }
function showResults() {
  state.phase = 'done'; $('bigmsg').textContent = '';
  const sc = computeScore(), r = sc.red, b = sc.blue;
  const hasBlueBots = state.robots.some(R => R.color === 'blue');
  const rows = [
    ...(state.autoScore ? [[tr('rLeave'), `${r.leaveN} → ${r.leave}`, `${b.leaveN} → ${b.leave}`], [tr('rAutoPark'), `${r.autoParkN} → ${r.autoPark}`, `${b.autoParkN} → ${b.autoPark}`]] : []),
    [tr('rTips'), `${r.tips} → ${r.tips * 20}`, `${b.tips} → ${b.tips * 20}`],
    [tr('rCell'), `${r.cell} → ${r.cell * 2}`, `${b.cell} → ${b.cell * 2}`],
    [tr('rBottom'), r.bottom, b.bottom],
    [tr('rOwned'), `${r.ownedN} → ${r.owned}`, `${b.ownedN} → ${b.owned}`],
    [tr('rGarden'), r.garden, b.garden],
    [tr('rPark'), `${r.parkN} → ${r.park}`, `${b.parkN} → ${b.park}`],
    [tr('rFouls'), r.foulsFor, b.foulsFor],
  ];
  const hd = tr('rHead');
  $('resTable').innerHTML = `<tr><th>${hd[0]}</th><th>${hd[1]}</th><th>${hd[2]}</th></tr>` +
    rows.map(([a, x, y]) => `<tr><td>${a}</td><td class="p">${x}</td><td class="b">${y}</td></tr>`).join('') +
    `<tr class="total"><td><b>${tr('total')}</b></td><td class="p">${r.total}</td><td class="b">${b.total}</td></tr>`;
  const win = $('resWin');
  if (r.total > b.total) { win.textContent = tr('winRed', { a: r.total, b: b.total }); win.style.color = 'var(--score-red)'; }
  else if (r.total < b.total) { win.textContent = tr('winBlue', { a: b.total, b: r.total }); win.style.color = 'var(--score-blue)'; }
  else { win.textContent = tr('tie', { a: r.total, b: b.total }); win.style.color = 'var(--ink)'; }
  const acc = state.stats.shots ? Math.round(100 * state.stats.clear / state.stats.shots) : 0;
  const botTxt = state.robots.length > 1 ? ` · Bots: ${state.robots.filter(R => R.isBot).map(R => R.name).join(', ')} (${tr('lvl')[S.botLevel] || tr('lvl').normal})` : '';
  $('resSub').textContent = tr('subStats', { mode: demo ? tr('subDemo', { t: state.autoTips || 0 }) : S.practice ? tr('subPractice', { t: fmtTime(state.t) }) : 'TELEOP 2:00', s: state.stats.shots, c: state.stats.clear, p: acc, bots: botTxt });
  const rp = [
    ['WIN 3 RP', r.total > b.total], ['TIE 1 RP', r.total === b.total],
    ['POLLINATOR 1 RP (≥4 TIPS)', r.tips >= 4], ['POLLINATOR 2 RP (≥7 TIPS)', r.tips >= 7],
    [tr('rpSwarm'), r.park + r.leave + r.autoPark >= 16],
  ];
  $('rpBox').innerHTML = rp.map(([label, on]) => `<span class="${on ? 'on' : ''}">${on ? '✔ ' : ''}${label}</span>`).join('');
  const fl = state.foulLog.red.length ? `<b style="color:var(--score-red)">${tr('redFouls', { f: state.foulLog.red.join(', ') })}</b><br>` : '';
  $('resNote').innerHTML = fl + (hasBlueBots ? '' : tr('noRivals')) + tr('resNote');
  renderStrategy();
  showResTab('resScore');
  $('resultOv').classList.remove('hidden'); sfx('chime');
}
function showResTab(id) {
  document.querySelectorAll('.rtabs button').forEach(b => b.classList.toggle('on', b.dataset.rtab === id));
  document.querySelectorAll('.rtab').forEach(d => d.classList.toggle('on', d.id === id));
  if (id === 'resStrat') drawStrategyMap();
}

// ============================================================ ESTRATEGIA
function analyseMatch() {
  const T = state.track, P = state.player, practice = S.practice;
  const shots = T.shots.filter(x => x.res !== 'pending'), clean = shots.filter(x => x.res === 'clean');
  const acc = shots.length ? Math.round(100 * clean.length / shots.length) : 0;
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const play = Math.max(1, T.play);
  // mejor zona de tiro: celdas de 24 in
  const cells = {};
  clean.forEach(c => { const k = Math.floor(c.x / 24) + ',' + Math.floor(c.y / 24); (cells[k] = cells[k] || []).push(c); });
  let best = null;
  Object.values(cells).forEach(list => { if (!best || list.length > best.length) best = list; });
  const bestSpot = best && best.length >= 2 ? { x: avg(best.map(c => c.x)), y: avg(best.map(c => c.y)), d: avg(best.map(c => c.d)), n: best.length } : null;
  const misses = shots.filter(x => x.res === 'miss' || x.res === 'rim' || x.res === 'body');
  const zoneOf = q => {
    const mine = P.color === 'red' ? q.x < 48 : q.x > 96, theirs = P.color === 'red' ? q.x > 96 : q.x < 48;
    return mine ? 'zMine' : theirs ? 'zTheirs' : q.y > 96 ? 'zAud' : q.y < 48 ? 'zRear' : 'zCenter';
  };
  const zc = {}; T.picks.forEach(q => { const z = zoneOf(q); zc[z] = (zc[z] || 0) + 1; });
  const topZone = Object.keys(zc).sort((a, b) => zc[b] - zc[a])[0];
  const parked = robotInZone(P, LOAD[P.color]);
  const nectarPlaced = T.places.filter(x => x.type === 'nectar').length;
  const rival = shots.filter(x => x.res === 'rival').length;
  const fouls = state.foulLog[P.color].length;
  // ciclos = rondas de anotación (tiros/colocaciones separados por más de 4 s)
  const evs = T.shots.map(x => x.t).concat(T.places.map(x => x.t)).sort((a, b) => a - b);
  const bursts = []; evs.forEach(t => { if (!bursts.length || t - bursts[bursts.length - 1].end > 4) bursts.push({ start: t, end: t }); else bursts[bursts.length - 1].end = t; });
  const gaps = bursts.map((b, i) => b.start - (i ? bursts[i - 1].start : 0)).slice(1);
  const nCyc = bursts.length, cyc = gaps.length ? avg(gaps) : (nCyc ? bursts[0].start : 0);
  const stats = [
    [tr('sShots'), `${shots.length} (${clean.length})`],
    [tr('sAcc'), shots.length ? acc + '%' : '–'],
    [tr('sCycles'), gaps.length ? `${nCyc} · ${cyc.toFixed(1)} s` : String(nCyc)],
    [tr('sDist'), (T.dist / IN_PER_M).toFixed(1) + ' m'],
    [tr('sIdle'), `${T.idle.toFixed(0)} s (${Math.round(100 * T.idle / play)}%)`],
    [tr('sOwn'), Math.round(100 * T.own / play) + '%'],
    [tr('sPicks'), `${T.picks.length} · ${T.places.length}`],
  ];
  const tips = [];
  const add = (k, v) => tips.push(tr(k, v));
  if (fouls) add('r_foul', { n: fouls });
  if (!shots.length) add('r_noShots');
  else if (shots.length >= 4 && acc < 50) add('r_lowAcc', { acc });
  else if (acc >= 75) add('r_goodAcc', { acc });
  if (bestSpot) add('r_bestSpot', { x: bestSpot.x.toFixed(0), y: bestSpot.y.toFixed(0), d: bestSpot.d.toFixed(0), n: bestSpot.n });
  if (misses.length >= 2 && clean.length >= 2) {
    const dm = avg(misses.map(x => x.d)), dcl = avg(clean.map(x => x.d));
    if (dm > dcl + 10) add('r_far', { dm: dm.toFixed(0), dc: dcl.toFixed(0), lim: Math.round(dcl + 6) });
  }
  if (rival) add('r_rival', { n: rival });
  if (nCyc >= 2 && cyc > 20) add('r_slowCycles', { s: cyc.toFixed(0), zone: tr(topZone || 'zCenter') });
  else if (nCyc >= 3 && cyc <= 14) add('r_fastCycles', { s: cyc.toFixed(0) });
  if (!practice && T.play > 100 && !parked) add('r_park');
  if (!practice && T.play > 70 && !nectarPlaced && P.pickTypes !== 'pollen') add('r_nectar');
  if (T.play > 60 && T.picks.length < 4 && P.intakeMode !== 'none') add('r_noPick', { n: T.picks.length });
  if (T.idle / play > 0.25) add('r_idle', { s: T.idle.toFixed(0), p: Math.round(100 * T.idle / play) });
  const bestOnTheirSide = bestSpot && (P.color === 'red' ? bestSpot.x > 72 : bestSpot.x < 72);
  if (T.own / play < 0.7 && T.play > 20 && !bestOnTheirSide) add('r_oppHalf', { p: Math.round(100 - 100 * T.own / play) });
  if (!tips.length) add('r_allGood');
  return { stats, tips: tips.slice(0, 6), bestSpot };
}
let lastAnalysis = null;
function renderStrategy() {
  const A = lastAnalysis = analyseMatch();
  $('stratStats').innerHTML = A.stats.map(([k, v]) => `<div class="kv2"><span>${k}</span><b>${v}</b></div>`).join('');
  $('stratTips').innerHTML = A.tips.map(t => `<li>${t}</li>`).join('');
  $('stratLegend').innerHTML = [['#3b82f6', tr('legPath')], ['#16a34a', tr('legClean')], ['#dc2626', tr('legMiss')], ['#f59e0b', tr('legRim')], ['#a855f7', tr('legRival')], ['#eab308', tr('legPick')]]
    .map(([c, l]) => `<span><i class="dot" style="background:${c}"></i>${l}</span>`).join('') + (A.bestSpot ? `<span><i class="dot ring"></i>${tr('legBest')}</span>` : '');
}
function drawStrategyMap() {
  const c = $('stratMap'), g = c.getContext('2d'), T = state.track, P = state.player;
  const s = c.width / 152, o = 4 * s;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  g.setTransform(s, 0, 0, s, o, o);
  g.fillStyle = '#62666e'; g.fillRect(0, 0, 144, 144);
  g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 0.4;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 24, 0); g.lineTo(i * 24, 144); g.moveTo(0, i * 24); g.lineTo(144, i * 24); g.stroke(); }
  const zr = (z, col) => { g.fillStyle = col; g.fillRect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0); };
  zr(ZONES.loadRed, 'rgba(224,16,58,.45)'); zr(ZONES.loadBlue, 'rgba(42,106,232,.45)');
  zr({ x0: 0, x1: 23, y0: 141, y1: 144 }, '#e0103a'); zr({ x0: 121, x1: 144, y0: 0, y1: 3 }, '#2a6ae8');
  g.fillStyle = '#9aa1aa'; LEG_X.forEach(x => g.fillRect(x - 1, LEG_Y0, 2, LEG_Y1 - LEG_Y0));
  g.fillStyle = 'rgba(224,16,58,.55)'; g.fillRect(50, 60, 20, 24); g.fillStyle = 'rgba(42,106,232,.55)'; g.fillRect(74, 60, 20, 24);
  state.flowers.forEach(f => { g.fillStyle = '#ff8fb1'; g.beginPath(); g.arc(f.x, f.y, 4, 0, 7); g.fill(); });
  // recorrido: azul (inicio) → naranja (final)
  const pts = T.pts, n = pts.length;
  g.lineWidth = 1.3; g.lineCap = 'round';
  for (let i = 1; i < n; i++) {
    const k = i / n, r = Math.round(59 + k * (249 - 59)), gg = Math.round(130 + k * (115 - 130)), b = Math.round(246 + k * (22 - 246));
    g.strokeStyle = `rgba(${r},${gg},${b},.9)`; g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); g.stroke();
  }
  if (n) { g.fillStyle = '#3b82f6'; g.beginPath(); g.arc(pts[0][0], pts[0][1], 2.4, 0, 7); g.fill(); }
  T.picks.forEach(q => { g.fillStyle = '#eab308'; g.save(); g.translate(q.x, q.y); g.rotate(Math.PI / 4); g.fillRect(-1.3, -1.3, 2.6, 2.6); g.restore(); });
  const SC = { clean: '#16a34a', miss: '#dc2626', rim: '#f59e0b', body: '#f59e0b', rival: '#a855f7', pending: '#9ca3af' };
  T.shots.forEach(q => { g.fillStyle = SC[q.res] || '#9ca3af'; g.strokeStyle = '#fff'; g.lineWidth = 0.5; g.beginPath(); g.arc(q.x, q.y, 2.2, 0, 7); g.fill(); g.stroke(); });
  if (lastAnalysis && lastAnalysis.bestSpot) { const b = lastAnalysis.bestSpot; g.strokeStyle = '#fde047'; g.lineWidth = 1.4; g.setLineDash([2, 1.5]); g.beginPath(); g.arc(b.x, b.y, 9, 0, 7); g.stroke(); g.setLineDash([]); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `${4.5 * s}px sans-serif`; g.textAlign = 'center';
  g.fillText(tr('audience'), c.width / 2, c.height - 0.8 * s); g.textAlign = 'left';
}

function render() {
  state.robots.forEach(R => {
    const rb = R.mesh;
    rb.position.set(R.x, R.y, 0); rb.rotation.z = R.h;
    rb.userData.roller.rotation.y += R.intake && !R.disabled ? 0.4 : 0;
    rb.userData.fly.rotation.y += 0.45;
    if (rb.userData.marker) rb.userData.marker.visible = cam.mode !== 1 || cam.zoom[1] > 1.4;
  });
  state.balls.forEach(b => b.mesh.position.set(b.x, b.y, b.z));
  Object.values(state.hives).forEach(h => {
    h.group.rotation.x = h.phi;
    ['A', 'B'].forEach(c => { h.cells[c].rim.material.color.set(!h.tipping && h.up === c ? 0xffffff : 0x666666); });
  });
  const tr = meshes.traj, te = meshes.trajEnd;
  lastPred = (state.phase === 'play' || state.phase === 'countdown') ? predictShot(state.player) : null;
  if (state.preview && lastPred) {
    const arr = tr.geometry.attributes.position.array, n = Math.min(lastPred.pts.length, 600);
    for (let i = 0; i < n; i++) { arr[i * 3] = lastPred.pts[i][0]; arr[i * 3 + 1] = lastPred.pts[i][1]; arr[i * 3 + 2] = lastPred.pts[i][2]; }
    tr.geometry.setDrawRange(0, n); tr.geometry.attributes.position.needsUpdate = true;
    const good = lastPred.res === 'clear' && lastPred.hiveColor === state.player.color;
    const col = good ? 0x22dd66 : lastPred.res === 'rim' ? 0xffbb22 : 0xff4466;
    tr.material.color.set(col); te.material.color.set(col);
    const e = lastPred.pts[n - 1]; te.position.set(e[0], e[1], e[2]);
    tr.visible = te.visible = true;
  } else tr.visible = te.visible = false;
  renderer.render(scene, camera);
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (!$('game').classList.contains('hidden') && state) {
    if (!paused && state.phase !== 'done') {
      acc += dt * (demo ? demoSpeed : 1); const h = 1 / 240, cap = demo ? 20 * demoSpeed : 20; let n = 0;
      while (acc >= h && n < cap) { step(h); acc -= h; n++; }
      if (n === cap) acc = 0;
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
document.querySelectorAll('#spdGrp button').forEach(b => { b.onclick = () => setSpeed(+b.dataset.spd); });
$('btnRestart').onclick = () => newMatch();
$('btnFinish').onclick = finishEarly;
$('btnSettings').onclick = backToSetup;
$('btnAgain').onclick = () => newMatch();
$('btnBack').onclick = backToSetup;
document.querySelectorAll('.rtabs button').forEach(b => { b.onclick = () => showResTab(b.dataset.rtab); });
function backToSetup() {
  paused = false; $('pauseOv').classList.add('hidden'); $('resultOv').classList.add('hidden');
  if (state) state.phase = 'idle';
  $('game').classList.add('hidden'); $('setup').classList.remove('hidden'); $('bigmsg').textContent = '';
  initSetup();
}

// Gancho de depuración/pruebas (no afecta el juego)
window.__sim = {
  get state() { return state; }, S: () => S, keys, cam,
  advance(sec) { const h = 1 / 240; for (let i = 0; i < sec / h; i++) step(h); updateCamera(1); render(); updateHud(); drawMinimap(); },
  autopilot(on) { autopilot = !!on; const P = state.player; P.level = P.level || BOT_LEVELS.normal; P.ai = P.ai || { mode: 'idle', think: 0, goal: null, stuckT: 0, escape: null }; },
  renderMs() { const t = performance.now(); render(); return performance.now() - t; },
};
initSetup();
})();
