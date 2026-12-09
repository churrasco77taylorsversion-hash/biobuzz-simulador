/* Redstoners · Herramienta de reunión de alianza (BIOBUZZ)
 * Perfiles de equipo, plan de match para 2 robots, comparador de estrategias,
 * calibración del lanzador con tiros reales y cronómetro de ciclos.
 * Coordenadas en pulgadas, marco de la alianza ROJA (x < 72); la azul se dibuja rotada 180°.
 */
(() => {
'use strict';
const tr = (k, v) => I18N.t(k, v);
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const theme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
const fmt = (v, d = 0) => (isFinite(v) ? (+v).toFixed(d) : '–');

// ============================================================ DATOS
const STORE = 'redstoners-alliance-v1';
const DEF_TEAM = { num: '', name: '', shooter: true, auto: 'park', autoRel: 80, floor: true, pull: true, flower: true, pick: 'both',
  cycle: 15, acc: 55, speed: 1.5, rmin: 30, rmax: 80, notes: '', src: { cycle: 'est', acc: 'est' } };
const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function freshData() {
  return {
    teams: {
      us: Object.assign({}, DEF_TEAM, { num: '', name: 'Redstoners', auto: 'shoot', src: { cycle: 'est', acc: 'est' } }),
      p1: Object.assign({}, DEF_TEAM, { num: '', name: 'Partner', shooter: false, auto: 'park', cycle: 16, acc: 0, src: { cycle: 'est', acc: 'est' } }),
    },
    us: 'us',
    match: { label: 'Q1', alliance: 'red', partner: 'p1', notes: '', override: null },
    cal: { flyD: 90, h: 12, angle: 60, shots: [] },
    sessions: [],
  };
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (d && d.teams && d.us && d.match) {
      Object.values(d.teams).forEach(t => { Object.keys(DEF_TEAM).forEach(k => { if (t[k] === undefined) t[k] = JSON.parse(JSON.stringify(DEF_TEAM[k])); }); });
      d.cal = Object.assign({ flyD: 90, h: 12, angle: 60, shots: [] }, d.cal || {});
      d.sessions = d.sessions || [];
      return d;
    }
  } catch (e) {}
  return freshData();
}
let D = load();
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(D)); } catch (e) {} };
const team = id => D.teams[id];
const label = t => (t ? (t.num ? `#${t.num} ` : '') + (t.name || tr('unnamed')) : '–');

// ============================================================ GEOMETRÍA DEL CAMPO (marco rojo, pulgadas)
// x: 0 = pared de la alianza roja → 144; y: 0 = pared trasera → 144 = público.
const ROBOT_HALF = 9, ROBOT_R = 10.5, FLOWER_R = 4;
const FLOWERS = [{ x: 48, y: 4 }, { x: 140, y: 48 }, { x: 96, y: 140 }, { x: 4, y: 96 }];
const LEG_X = [72 - 24.73, 72 + 24.73], LEG_Y0 = 72 - 19.47, LEG_Y1 = 72 + 19.47;
const ZONES = { loadRed: { x0: 0, x1: 11, y0: 25, y1: 48 }, loadBlue: { x0: 133, x1: 144, y0: 96, y1: 119 } };
const CELL_H = 55.2; // altura del centro de la CELL abierta
// Puntos de tiro limpios para la HIVE roja (x, y, rumbo, distancia al centro), calculados con la física del lanzador.
// A = CELL abierta al inicio (lado del público); B = después de un TIP (lado trasero).
const SPOT_RAW = {
  A: [[12,112,-0.486,54],[12,116,-0.549,56],[12,120,-0.608,58],[16,112,-0.523,51],[16,116,-0.589,53],[16,120,-0.649,55],[16,124,-0.704,58],[20,120,-0.695,52],[20,124,-0.752,55],[20,128,-0.802,58],[24,124,-0.804,52],[24,128,-0.855,55],[28,128,-0.913,52],[28,132,-0.957,56],[32,128,-0.976,50],[32,132,-1.018,53],[36,104,-0.627,30],[36,108,-0.728,32],[36,132,-1.084,51],[40,108,-0.819,29],[40,112,-0.903,32],[40,132,-1.156,50],[44,112,-1.008,30],[44,116,-1.072,33],[48,112,-1.129,28],[48,116,-1.183,32],[52,116,-1.305,30],[52,120,-1.336,34],[56,116,-1.435,30],[56,120,-1.452,34],[60,116,-1.571,29],[60,120,-1.571,33]],
  B: [[12,24,0.608,58],[12,28,0.549,56],[12,32,0.486,54],[12,36,0.419,53],[12,40,0.347,51],[16,20,0.704,58],[16,24,0.649,55],[16,28,0.589,53],[16,32,0.523,51],[20,16,0.802,58],[20,20,0.752,55],[20,24,0.695,52],[24,16,0.855,55],[24,20,0.804,52],[28,12,0.957,56],[28,16,0.913,52],[32,12,1.018,53],[32,16,0.976,50],[36,36,0.728,32],[36,40,0.627,30],[40,32,0.903,32],[40,36,0.819,29],[44,28,1.072,33],[44,32,1.008,30],[48,28,1.183,32],[48,32,1.129,28],[52,24,1.336,34],[52,28,1.305,30],[56,24,1.452,34],[56,28,1.435,30],[60,24,1.571,33],[60,28,1.571,29]],
};
const getSpots = up => SPOT_RAW[up].map(([x, y, h, d]) => ({ x, y, h, d }));
function staticClear(x, y) {
  const leg = Math.min(...LEG_X.map(lx => Math.hypot(x - lx, Math.max(LEG_Y0 - y, 0, y - LEG_Y1))));
  const fl = Math.min(...FLOWERS.map(f => Math.hypot(x - f.x, y - f.y)));
  return Math.min(leg - (ROBOT_R + 2), fl - (ROBOT_R + FLOWER_R + 0.5), x - ROBOT_HALF, 144 - ROBOT_HALF - x, y - ROBOT_HALF, 144 - ROBOT_HALF - y);
}
// ---- puntos del plan
const PARK = [{ x: 13, y: 27 }, { x: 13, y: 51 }];
const FL = { rear: 0, aud: 3 };                                   // FLOWERS del lado rojo por zona
const FL_SPOT = { 0: { x: 48, y: 20.5, h: -Math.PI / 2 }, 3: { x: 20.5, y: 96, h: Math.PI } };
const ANCHOR = { rear: { x: 36, y: 30 }, aud: { x: 36, y: 114 } };
const FLOOR = { rear: { x: 42, y: 44 }, aud: { x: 42, y: 100 } };
const GARDEN_PT = { x: 12, y: 129 };
const LZ = { x0: 0, x1: 11, y0: 25, y1: 48 };
function startCandidates() {
  const c = [];
  for (let y = 9.5; y <= 134.5; y += 2) c.push({ x: 9.5, y, h: 0, wall: 'wallAlliance' });
  for (let x = 11.5; x <= 62.5; x += 2) { c.push({ x, y: 9.5, h: Math.PI / 2, wall: 'wallRear' }); c.push({ x, y: 134.5, h: -Math.PI / 2, wall: 'wallAudience' }); }
  return c.filter(p => !(p.x - 9 < 11 && p.y + 9 > 25 && p.y - 9 < 48) && FLOWERS.every(f => Math.hypot(f.x - p.x, f.y - p.y) > 15));
}
function chooseSpots(p, zone, avoid) {
  const anchor = ANCHOR[zone];
  let A = getSpots('A').filter(s => s.x <= 63), B = getSpots('B').filter(s => s.x <= 63);
  const inR = s => s.d >= p.rmin && s.d <= p.rmax;
  let inRange = true;
  const fa = A.filter(inR), fb = B.filter(inR);
  if (fa.length && fb.length) { A = fa; B = fb; } else inRange = false;
  const ok = s => avoid.every(o => dist(o, s) >= 26);
  if (A.filter(ok).length) A = A.filter(ok);
  if (B.filter(ok).length) B = B.filter(ok);
  let best = null;
  A.forEach(a => B.forEach(b => {
    const c = dist(a, anchor) + dist(b, anchor) + 0.5 * dist(a, b);
    if (!best || c < best.c) best = { c, a, b };
  }));
  if (!best) return { A: null, B: null, inRange: false };
  // respaldo: el punto más cercano a la HIVE del mismo lado que el 1, lejos del principal (si fallas o te bloquean)
  const backup = A.filter(s => dist(s, best.a) >= 14).sort((x, y) => x.d - y.d || dist(x, best.a) - dist(y, best.a))[0] || null;
  return { A: best.a, B: best.b, backup, inRange };
}

// ============================================================ MODELO DE PUNTAJE
const TIP_N = 6;            // POLLEN de 25 g para llegar a 150 g en una CELL vacía
const POOL_CAP = 56;        // piezas que una alianza puede llegar a lanzar (supuesto)
const SCEN = { lo: { acc: 0.8, cyc: 1.2, rel: 0.8, ok: 0.75 }, typ: { acc: 1, cyc: 1, rel: 1, ok: 0.88 }, hi: { acc: 1.12, cyc: 0.88, rel: 1, ok: 0.97 } };
const canShoot = p => p.shooter;
const canCollect = p => (p.floor || p.pull) && p.pick !== 'nectar';
const isPlacer = p => p.flower && p.pick !== 'pollen';
function roleOptions(p) {
  const o = [];
  if (canShoot(p)) o.push('shoot');
  if (canCollect(p)) o.push('feed', 'garden');
  o.push('support');
  return o;
}
function evalCombo(us, pa, roles, sk) {
  const f = SCEN[sk];
  const R = [us, pa].map((p, i) => ({ p, role: roles[i], acc: clamp(p.acc / 100 * f.acc, 0, 0.98), cyc: Math.max(4, p.cycle * f.cyc), rel: clamp(p.autoRel / 100 * f.rel, 0, 1), placer: isPlacer(p) }));
  let autoBase = 0, pNoTip = 1, autoPieces = 0;
  R.forEach(r => {
    const p = r.p; if (p.auto === 'none') return;
    autoBase += r.rel * 8;
    if (p.auto === 'shoot' && canShoot(p) && p.pick !== 'nectar') { const pt = r.rel * (1 - Math.pow(1 - r.acc, 4)); pNoTip *= 1 - pt; autoPieces += r.rel * 4 * r.acc; }
  });
  const pTip = 1 - pNoTip;
  const fed = R.some(r => r.role === 'feed');
  let pool = Math.max(0, autoPieces - pTip), garden = 0;
  R.forEach(r => {
    const T = 120 - (r.placer ? 24 : 7) - 4;
    r.T = T;
    if (r.role === 'shoot') { const c = r.cyc * (fed ? 0.72 : 1); r.cycles = T / c; r.pieces = r.cycles * 4 * r.acc; if (r.p.pick === 'nectar') r.pieces = Math.min(r.pieces, 6); pool += r.pieces; }
    else if (r.role === 'garden') { r.cycles = T / (r.cyc * 0.85); r.pieces = Math.min(r.cycles * 4, 24); garden += r.pieces; }
    else if (r.role === 'feed') { r.cycles = T / (r.cyc * 0.85); r.pieces = 0; }
    else { r.cycles = 0; r.pieces = 0; }
  });
  pool = Math.min(pool, POOL_CAP);
  let tipsT = 0, rest = pool;
  if (pTip < 0.5 && rest >= 1) { tipsT = 1; rest -= 1; }
  tipsT += Math.floor(rest / TIP_N); rest -= Math.floor(rest / TIP_N) * TIP_N;
  let flowerPts = 0;
  R.filter(r => r.placer).slice(0, 2).forEach(r => { r.flowerPts = f.ok * (5 + 2 * (r.p.pick === 'both' ? 4 : 2)); flowerPts += r.flowerPts; });
  const park = R.length * 5 * f.ok;
  const autoPts = autoBase + 20 * pTip;
  const telePts = tipsT * 20 + Math.floor(rest) * 2 + garden;
  const tips = (pTip >= 0.5 ? 1 : 0) + tipsT;
  const swarm = R.reduce((a, r) => a + (r.p.auto !== 'none' ? 8 : 0) + 5, 0);
  return { roles, autoPts, telePts, flowerPts, park, total: autoPts + telePts + flowerPts + park, tips, pTip, pool, garden, R, swarm };
}
function combos(us, pa) {
  const out = [];
  roleOptions(us).forEach(a => roleOptions(pa).forEach(b => {
    if (a === 'feed' && b !== 'shoot') return;
    if (b === 'feed' && a !== 'shoot') return;
    const key = a + '|' + b;
    const ev = { key, roles: [a, b], lo: evalCombo(us, pa, [a, b], 'lo'), typ: evalCombo(us, pa, [a, b], 'typ'), hi: evalCombo(us, pa, [a, b], 'hi') };
    out.push(ev);
  }));
  out.sort((x, y) => y.typ.total - x.typ.total || y.typ.tips - x.typ.tips);
  return out;
}

// ============================================================ PLAN DE ALIANZA
function buildPlan() {
  const us = team(D.us), pa = team(D.match.partner);
  if (!us || !pa) return null;
  const list = combos(us, pa);
  let pick = list.find(c => c.key === D.match.override) || list[0];
  const best = list[0];
  const [ru, rp] = pick.roles;
  const R = [{ p: us, role: ru, us: true }, { p: pa, role: rp, us: false }];
  // zonas: el shooter (o el más fuerte) trabaja la mitad trasera; el otro la del público (GARDEN y FLOWER lateral)
  const power = r => (r.role === 'shoot' ? 10 + (r.p.acc / 100) * 4 / Math.max(4, r.p.cycle) * 60 : 0) + (r.role === 'feed' ? 1 : 0);
  const rearIdx = power(R[0]) >= power(R[1]) ? 0 : 1;
  R[rearIdx].zone = 'rear'; R[1 - rearIdx].zone = 'aud';
  R.forEach(r => { r.slot = r.zone === 'rear' ? 0 : 1; r.placer = isPlacer(r.p); r.flower = FL[r.zone]; });
  // un solo robot coloca: que use la FLOWER de su zona
  // puntos de tiro (también para el AUTO de quien tenga shooter)
  const taken = [];
  R.forEach(r => {
    if (canShoot(r.p) && (r.role === 'shoot' || r.p.auto === 'shoot')) { r.spots = chooseSpots(r.p, r.zone, taken); r.backup = r.spots.backup; if (r.spots.A) taken.push(r.spots.A, r.spots.B); }
  });
  // respaldo de cada shooter: lejos de los puntos (y del respaldo) del otro robot
  const used = R.filter(r => r.spots && r.spots.A).flatMap(r => [r.spots.A, r.spots.B]);
  R.forEach(r => {
    if (!(r.spots && r.spots.A)) return;
    const mine = [r.spots.A, r.spots.B], others = used.filter(s => !mine.includes(s));
    const pool = getSpots('A').filter(s => dist(s, r.spots.A) >= 14 && others.every(o => dist(o, s) >= 26) && s.d >= r.p.rmin - 6 && s.d <= r.p.rmax + 6);
    r.backup = pool.sort((x, y) => x.d - y.d || dist(x, r.spots.A) - dist(y, r.spots.A))[0] || null;
    if (r.backup) used.push(r.backup);
  });
  // punto de entrega para el alimentador
  const shooterR = R.find(r => r.role === 'shoot');
  R.forEach(r => {
    if (r.role === 'feed' && shooterR && shooterR.spots && shooterR.spots.A) {
      const a = shooterR.spots.A, b = shooterR.spots.B, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      let fp = null;
      for (const off of [16, 22, 12, 28]) for (const dx of [0, -8, 8, -14]) {
        const c = { x: clamp(m.x + dx, 12, 60), y: clamp(m.y + (r.zone === 'aud' ? off : -off), 12, 132) };
        if (staticClear(c.x, c.y) > 3 && dist(c, a) > 20 && dist(c, b) > 20) { fp = c; break; }
        if (fp) break;
      }
      fp = fp || { x: m.x, y: m.y + (r.zone === 'aud' ? 16 : -16) };
      fp.h = Math.atan2(m.y - fp.y, m.x - fp.x);
      r.feedPt = fp;
    }
  });
  // posiciones iniciales
  const cands = startCandidates();
  const order = R.slice().sort((a, b) => (a.zone === 'rear' ? -1 : 1));
  order.forEach(r => {
    const focus = r.p.auto === 'shoot' && r.spots && r.spots.A ? r.spots.A : r.p.auto !== 'none' ? PARK[r.slot] : ANCHOR[r.zone];
    const other = R.find(o => o !== r && o.start);
    const pool = cands.filter(c => (r.zone === 'rear' ? c.y <= 80 : c.y >= 64) && (!other || dist(c, other.start) >= 26));
    r.start = (pool.length ? pool : cands).reduce((b, c) => (!b || dist(c, focus) < dist(b, focus) ? c : b), null);
  });
  // rutas para el mapa
  R.forEach(r => {
    const P = PARK[r.slot];
    r.autoPath = r.p.auto === 'none' ? [] : (r.p.auto === 'shoot' && r.spots && r.spots.A ? [r.start, r.spots.A, r.spots.B, P] : [r.start, P]);
    const pick = r.p.pull ? FL_SPOT[r.flower] : FLOOR[r.zone];
    if (r.role === 'shoot' && r.spots && r.spots.A) r.loop = [r.spots.A, pick, r.spots.B];
    else if (r.role === 'garden') r.loop = [pick, GARDEN_PT];
    else if (r.role === 'feed' && r.feedPt) r.loop = [pick, r.feedPt];
    else r.loop = [];
    const work = r.loop[0] || ANCHOR[r.zone];
    r.endPath = r.placer ? [work, { x: 16, y: 38 }, FL_SPOT[r.flower], P] : [work, P];
  });
  const ev = { lo: pick.lo, typ: pick.typ, hi: pick.hi };
  R.forEach((r, i) => { r.ev = ev.typ.R[i]; });
  return { us, pa, R, ev, pick, best, list, blue: D.match.alliance === 'blue' };
}

// ============================================================ TEXTOS DE LA HOJA
// En la alianza azul el plan es el mismo rotado 180°: lo "trasero" del marco rojo es el lado del público.
function N(key, blue) {
  const sw = { wallRear: 'wallAudience', wallAudience: 'wallRear', zone_rear: 'zone_aud', zone_aud: 'zone_rear', fl_0: 'fl_2', w_rear: 'w_aud', w_aud: 'w_rear', side_aud: 'side_rear' };
  return tr(blue && sw[key] ? sw[key] : key);
}
const inch = v => Math.max(0, Math.round(v));
const tiles = v => (Math.round(v / 12) / 2).toString().replace('.', I18N.lang === 'es' ? ',' : '.');
function where(p, blue) { // posición medible con cinta: desde la pared de alianza y desde la pared trasera/público más cercana
  const fromRear = p.y <= 72, dy = fromRear ? p.y : 144 - p.y;
  return tr('where', { a: inch(p.x), b: inch(dy), w: N(fromRear ? 'w_rear' : 'w_aud', blue) });
}
function startText(r, blue) {
  const s = r.start;
  if (s.wall === 'wallAlliance') {
    const fromRear = s.y <= 72, e = (fromRear ? s.y : 144 - s.y) - ROBOT_HALF;
    return tr('startAlliance', { e: inch(e), t: tiles(e), w: N(fromRear ? 'w_rear' : 'w_aud', blue) });
  }
  const e = s.x - ROBOT_HALF;
  return tr('startSide', { wall: N(s.wall === 'wallRear' ? 'w_rear' : 'w_aud', blue), e: inch(e), t: tiles(e) });
}
const nm = r => (r.us ? '★ ' : '② ') + label(r.p);
function blocks(P) {
  const b = P.blue, t = P.ev.typ;
  const out = { pre: [], auto: [], early: [], mid: [], late: [], pre_all: [] };
  P.R.forEach(r => {
    const e = r.ev, other = P.R.find(o => o !== r), oname = label(other.p);
    const fl = N('fl_' + r.flower, b), zone = N('zone_' + r.zone, b), src = r.p.pull ? fl : tr('srcFloor');
    // ---- antes del match
    const pre = [];
    pre.push(tr('preAuto', { a: tr('autoName_' + (r.p.auto === 'shoot' && !(r.spots && r.spots.A) ? 'park' : r.p.auto), { k: r.slot + 1 }) }));
    if (r.p.auto === 'shoot' && r.spots && r.spots.A) pre.push(tr('prePreload'));
    pre.push(startText(r, b));
    pre.push(tr('preFacing'));
    pre.push(tr('preCheck'));
    out.pre.push(pre);
    // ---- AUTO
    const au = [];
    if (r.p.auto === 'none') au.push(tr('aNone'));
    else if (r.p.auto === 'shoot' && r.spots && r.spots.A) {
      const pTip = r.p.autoRel / 100 * (1 - Math.pow(1 - r.p.acc / 100, 4));
      if (P.R.filter(o => o.p.auto === 'shoot' && o.spots && o.spots.A).length === 2 && r.zone === 'aud') au.push(tr('aWait'));
      au.push(tr('aDrive', { w: where(r.spots.A, b), d: inch(r.spots.A.d) }));
      au.push(tr('aShoot4', { p: Math.round(pTip * 100) }));
      au.push(tr('aPark', { k: r.slot + 1, w: where(PARK[r.slot], b) }));
    } else { au.push(tr('aLeave')); au.push(tr('aPark', { k: r.slot + 1, w: where(PARK[r.slot], b) })); }
    if (r.p.auto !== 'none' && r.p.autoRel < 70) au.push(tr('aRel', { p: r.p.autoRel }));
    out.auto.push(au);
    // ---- TELEOP 2:00–1:00
    const ea = [];
    if (r.role === 'shoot') {
      ea.push(tr('tShootLoop', { src, zone }));
      ea.push(tr('tSpots', { w1: where(r.spots.A, b), d1: inch(r.spots.A.d), w2: where(r.spots.B, b), d2: inch(r.spots.B.d), side: N('side_aud', b) }));
      ea.push(tr('tShootGoal', { n: Math.round(e.pieces * 60 / e.T), c: fmt(r.p.cycle, 0) }));
      if (!r.spots.inRange) ea.push(tr('tOutRange', { a: r.p.rmin, b: r.p.rmax }));
    } else if (r.role === 'feed') {
      ea.push(tr('tFeed', { zone, src, o: oname }));
      if (r.feedPt) ea.push(tr('tFeedPt', { w: where(r.feedPt, b) }));
      ea.push(tr('tFeedRule'));
    } else if (r.role === 'garden') {
      ea.push(tr('tGarden', { zone, src }));
      ea.push(tr('tGardenGoal', { n: Math.round(e.pieces * 60 / e.T) }));
    } else ea.push(tr('tSupport', { o: oname, zone }));
    ea.push(tr(r.role === 'shoot' ? 'tStayZoneS' : 'tStayZone', { zone }));
    out.early.push(ea);
    // ---- 1:00–0:20
    const mi = [];
    if (r.placer) {
      mi.push(tr('mFlower', { fl, w: where(FL_SPOT[r.flower], b) }));
      mi.push(tr('mFlowerHow', { p: fmt(e.flowerPts || 0, 0) }));
      if (r.role === 'shoot') mi.push(tr('mThenShoot'));
      else if (r.role !== 'support') mi.push(tr('mThenTask'));
    } else if (r.role === 'shoot') mi.push(tr('mKeepShoot'));
    else if (r.role === 'feed' || r.role === 'garden') mi.push(tr('mKeep'));
    else mi.push(tr('mSupport'));
    out.mid.push(mi);
    // ---- 0:20–0:00
    const la = [tr('lPark', { k: r.slot + 1, w: where(PARK[r.slot], b) })];
    if (r.role === 'shoot') la.unshift(tr('lLastShot'));
    out.late.push(la);
  });
  return out;
}
function allianceChecks(P) {
  const b = P.blue, t = P.ev.typ, L = [];
  const rear = P.R.find(r => r.zone === 'rear'), aud = P.R.find(r => r.zone === 'aud');
  L.push(tr('cRoles', { a: nm(rear), za: N('zone_rear', b), b: nm(aud), zb: N('zone_aud', b) }));
  const placers = P.R.filter(r => r.placer);
  if (placers.length) L.push(tr('cFlowers', { list: placers.map(r => `${nm(r)} → ${N('fl_' + r.flower, b)}`).join('; ') }));
  L.push(tr('cHuman'));
  L.push(tr('cCalls'));
  return L;
}
function goals(P) {
  const t = P.ev.typ, lo = P.ev.lo, G = [];
  const shooters = P.R.filter(r => r.role === 'shoot');
  G.push([tr('gAuto'), P.R.some(r => r.p.auto === 'shoot' && r.spots && r.spots.A) ? tr('gAutoTip', { p: Math.round(t.pTip * 100) }) : tr('gAutoPark')]);
  if (shooters.length) {
    const early = shooters.reduce((a, r) => a + r.ev.pieces * 60 / r.ev.T, 0);
    const autoTip = t.pTip >= 0.5 ? 1 : 0;
    const tipsAt60 = autoTip + (autoTip ? Math.floor(early / 6) : (early >= 1 ? 1 + Math.floor((early - 1) / 6) : 0));
    G.push(['1:00', tr('gAt60', { n: Math.min(tipsAt60, t.tips), p: Math.round(early) })]);
    G.push([tr('gEnd'), tr('gTips', { n: t.tips, lo: lo.tips })]);
  } else G.push([tr('gEnd'), tr('gNoShoot', { g: Math.round(t.garden) })]);
  G.push([tr('gPark'), tr('gParkAll')]);
  G.push([tr('gScore'), tr('gScoreTxt', { typ: fmt(t.total), lo: fmt(lo.total), hi: fmt(P.ev.hi.total) })]);
  return G;
}
function contingencies(P) {
  const b = P.blue, L = [];
  P.R.forEach(r => {
    const other = P.R.find(o => o !== r);
    if (r.role === 'shoot' && r.backup) L.push(tr('kMiss', { r: nm(r), w: where(r.backup, b), d: inch(r.backup.d) }));
    if (r.role === 'shoot') L.push(tr('kBlocked', { r: nm(r) }));
    if (r.p.auto === 'shoot' && r.spots && r.spots.A && r.p.autoRel < 85) L.push(tr('kAutoFail', { r: nm(r), k: r.slot + 1 }));
    L.push(tr('kDead', { r: nm(other), o: nm(r), z: N('zone_' + other.zone, b) }));
  });
  const feeder = P.R.find(r => r.role === 'garden' && canCollect(r.p)), shooter = P.R.find(r => r.role === 'shoot');
  if (feeder && shooter) L.push(tr('kBehind', { r: nm(feeder), s: nm(shooter) }));
  if (P.R.some(r => r.placer)) L.push(tr('kFlowerFull'));
  L.push(tr('kEmpty'));
  return [...new Set(L)];
}

// ============================================================ RENDER: HOJA
let PLAN = null;
function renderPlan() {
  PLAN = buildPlan();
  const P = PLAN; if (!P) return;
  const m = D.match, B = blocks(P);
  const rn = c => c.roles.map(x => tr('role_' + x)).join(' + ');
  $('mRoles').innerHTML = P.list.map((c, i) => `<option value="${i ? c.key : ''}"${c.key === P.pick.key ? ' selected' : ''}>${i ? '' : '★ '}${rn(c)} · ${fmt(c.typ.total)} ${tr('pts')}</option>`).join('');
  $('pTitle').textContent = tr('planTitle', { m: m.label || '–', a: tr('ally_' + m.alliance) });
  $('pTeams').innerHTML = P.R.map(r => `<span class="tm ${r.us ? 'us' : 'pa'}">${esc(nm(r))} · ${tr('role_' + r.role)}</span>`).join('');
  $('pScore').innerHTML = `<div class="pts">${fmt(P.ev.typ.total)}</div><div class="ptsl">${tr('range', { lo: fmt(P.ev.lo.total), hi: fmt(P.ev.hi.total) })}</div>`;
  const rp = [[tr('rpSwarmS'), P.ev.typ.swarm >= 16], ['POLLINATOR 1', P.ev.typ.tips >= 4], ['POLLINATOR 2', P.ev.typ.tips >= 7]];
  $('pRp').innerHTML = rp.map(([l, on]) => `<span class="${on ? 'on' : ''}">${on ? '✔ ' : '✕ '}${l}</span>`).join('');
  const head = `<tr><th></th>${P.R.map(r => `<th class="${r.us ? 'us' : 'pa'}">${esc(nm(r))}<small>${tr('role_' + r.role)}</small></th>`).join('')}</tr>`;
  const row = (lab, sub, arr) => `<tr><th scope="row">${lab}${sub ? `<small>${sub}</small>` : ''}</th>${arr.map(items => `<td><ul class="ck">${items.map(x => `<li>${x}</li>`).join('')}</ul></td>`).join('')}</tr>`;
  $('pTable').innerHTML = head +
    row(tr('s_pre'), tr('s_preSub'), B.pre) +
    row('AUTO', '0:00 – 0:30', B.auto) +
    row('TELEOP', '2:00 – 1:00', B.early) +
    row(tr('s_mid'), '1:00 – 0:20', B.mid) +
    row(tr('s_late'), '0:20 – 0:00', B.late);
  $('pAlliance').innerHTML = allianceChecks(P).map(x => `<li>${x}</li>`).join('');
  $('pGoals').innerHTML = goals(P).map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('');
  $('pIfs').innerHTML = contingencies(P).map(x => `<li>${x}</li>`).join('');
  $('pRules').innerHTML = ['rG304', 'rG407', 'rG408', 'rG410', 'rG417'].map(k => `<li>${tr(k)}</li>`).join('');
  $('pNotes').textContent = m.notes || '';
  $('pNotesWrap').classList.toggle('hidden', !m.notes);
  $('pWarn').innerHTML = P.R.filter(r => r.p.src.cycle === 'est' || (r.p.shooter && r.p.src.acc === 'est')).map(r => tr('warnEst', { r: esc(nm(r)) })).join('<br>');
  $('pLegend').innerHTML = [['★', 'var(--us)', tr('lgUs')], ['②', 'var(--pa)', tr('lgPa')], ['- -', 'var(--ink)', tr('lgAuto')], ['—', 'var(--ink)', tr('lgTele')], ['1 2', 'var(--ink)', tr('lgSpots')], ['P', 'var(--ink)', tr('lgPark')]]
    .map(([s, c, t]) => `<span><b style="color:${c}">${s}</b> ${t}</span>`).join('');
  drawPlanMap($('planMap'), P);
}
function drawPlanMap(c, P) {
  const g = c.getContext('2d'), s = c.width / 152, o = 4 * s, blue = P.blue;
  const T = p => (blue ? { x: 144 - p.x, y: 144 - p.y } : p);
  const css = getComputedStyle(document.documentElement);
  const cUs = css.getPropertyValue('--us').trim() || '#f28a2e', cPa = css.getPropertyValue('--pa').trim() || '#22b8cf';
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  g.setTransform(s, 0, 0, s, o, o);
  g.fillStyle = '#5f636b'; g.fillRect(0, 0, 144, 144);
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 0.4;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 24, 0); g.lineTo(i * 24, 144); g.moveTo(0, i * 24); g.lineTo(144, i * 24); g.stroke(); }
  // zonas de trabajo
  P.R.forEach(r => {
    const col = r.us ? cUs : cPa, y0 = r.zone === 'rear' ? 0 : 72, a = T({ x: 0, y: y0 }), b = T({ x: 72, y: y0 + 72 });
    g.fillStyle = col; g.globalAlpha = 0.13; g.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), 72, 72); g.globalAlpha = 1;
  });
  const Z = ZONES, zr = (z, col) => { const a = T({ x: z.x0, y: z.y0 }), b = T({ x: z.x1, y: z.y1 }); g.fillStyle = col; g.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)); };
  zr(Z.loadRed, 'rgba(224,16,58,.55)'); zr(Z.loadBlue, 'rgba(42,106,232,.55)');
  zr({ x0: 0, x1: 23, y0: 141, y1: 144 }, '#e0103a'); zr({ x0: 121, x1: 144, y0: 0, y1: 3 }, '#2a6ae8');
  g.fillStyle = '#a3aab4'; LEG_X.forEach(x => g.fillRect(x - 1, LEG_Y0, 2, LEG_Y1 - LEG_Y0));
  g.fillStyle = 'rgba(224,16,58,.6)'; g.fillRect(blue ? 74 : 50, 60, 20, 24); g.fillStyle = 'rgba(42,106,232,.6)'; g.fillRect(blue ? 50 : 74, 60, 20, 24);
  FLOWERS.forEach(f => { g.fillStyle = '#ff8fb1'; g.beginPath(); g.arc(f.x, f.y, 4, 0, 7); g.fill(); });
  const path = (pts, col, dash, w) => {
    pts = pts.filter(Boolean).map(T); if (pts.length < 2) return;
    g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.lineJoin = g.lineCap = 'round';
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.setLineDash([]);
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i], L = dist(p0, p1); if (L < 8) continue;
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x), mx = p0.x + (p1.x - p0.x) * 0.55, my = p0.y + (p1.y - p0.y) * 0.55;
      g.fillStyle = col; g.beginPath(); g.moveTo(mx + Math.cos(ang) * 3, my + Math.sin(ang) * 3);
      g.lineTo(mx + Math.cos(ang + 2.5) * 2.6, my + Math.sin(ang + 2.5) * 2.6); g.lineTo(mx + Math.cos(ang - 2.5) * 2.6, my + Math.sin(ang - 2.5) * 2.6); g.fill();
    }
  };
  P.R.forEach(r => {
    const col = r.us ? cUs : cPa;
    path(r.loop, col, [], 1.8);
    path(r.autoPath, col, [3, 2], 1.4);
    if (r.placer) { const f = T(FLOWERS[r.flower]); g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath(); g.arc(f.x, f.y, 6.5, 0, 7); g.stroke(); }
    if (r.feedPt) { const p = T(r.feedPt); g.strokeStyle = col; g.lineWidth = 1; g.strokeRect(p.x - 3, p.y - 3, 6, 6); }
  });
  const disc = (p, col, txt, rad = 4.4) => {
    p = T(p); g.fillStyle = col; g.strokeStyle = '#111'; g.lineWidth = 0.6; g.beginPath(); g.arc(p.x, p.y, rad, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#111'; g.font = 'bold 5.4px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, p.x, p.y + 0.3);
  };
  P.R.forEach(r => {
    const col = r.us ? cUs : cPa;
    if (r.spots && r.spots.A && (r.role === 'shoot' || r.p.auto === 'shoot')) { disc(r.spots.A, col, '1'); disc(r.spots.B, col, '2'); }
    const pk = T(PARK[r.slot]); g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([1.5, 1]); g.strokeRect(pk.x - 9, pk.y - 9, 18, 18); g.setLineDash([]);
    g.fillStyle = col; g.font = 'bold 6px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P' + (r.slot + 1), pk.x, pk.y);
  });
  P.R.forEach(r => {
    const col = r.us ? cUs : cPa, p = T(r.start);
    g.save(); g.translate(p.x, p.y); g.rotate(r.start.h + (blue ? Math.PI : 0));
    g.fillStyle = col; g.strokeStyle = '#111'; g.lineWidth = 0.8; g.fillRect(-9, -9, 18, 18); g.strokeRect(-9, -9, 18, 18);
    g.fillStyle = '#111'; g.beginPath(); g.moveTo(8, 0); g.lineTo(1, 4.5); g.lineTo(1, -4.5); g.fill(); g.restore();
    g.fillStyle = '#fff'; g.font = 'bold 7px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r.us ? '★' : '②', p.x, p.y);
  });
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = theme() === 'light' ? '#333' : 'rgba(255,255,255,.8)'; g.font = `${4.2 * s}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText(tr('audience'), c.width / 2, c.height - 0.6 * s);
}

// ============================================================ RENDER: FORMULARIO DEL MATCH
function teamOptions(sel, exclude) {
  return Object.entries(D.teams).filter(([id]) => id !== exclude).map(([id, t]) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(label(t))}${id === D.us ? ' ★' : ''}</option>`).join('');
}
function capChips(p) {
  const c = [];
  c.push(p.shooter ? tr('chShooter') : tr('chNoShooter'));
  c.push(tr('chAuto_' + p.auto));
  if (p.flower) c.push(tr('chFlower'));
  c.push(p.floor ? tr('chFloor') : tr('chNoFloor'));
  c.push(tr('chPick_' + p.pick));
  return c.map(x => `<span class="chip">${x}</span>`).join('');
}
function renderMatchForm() {
  const m = D.match;
  $('mLabel').value = m.label || '';
  document.querySelectorAll('input[name=mAlliance]').forEach(r => { r.checked = r.value === m.alliance; });
  $('mUs').innerHTML = teamOptions(D.us);
  $('mPartner').innerHTML = teamOptions(m.partner, D.us);
  if (!team(m.partner) || m.partner === D.us) { m.partner = Object.keys(D.teams).find(id => id !== D.us) || null; $('mPartner').innerHTML = teamOptions(m.partner, D.us); }
  $('mNotes').value = m.notes || '';
  $('usChips').innerHTML = team(D.us) ? capChips(team(D.us)) : '';
  $('paChips').innerHTML = team(m.partner) ? capChips(team(m.partner)) : '';
}
function renderAll() {
  applyLang();
  renderMatchForm();
  renderPlan();
  renderTeams();
  renderCal();
  renderTimer();
}

// ============================================================ EQUIPOS
const TF = [
  ['num', 'text'], ['name', 'text'],
  ['shooter', 'bool'], ['auto', 'seg', ['none', 'park', 'shoot']], ['autoRel', 'num', 0, 100, 5],
  ['floor', 'bool'], ['pull', 'bool'], ['flower', 'bool'], ['pick', 'seg', ['both', 'pollen', 'nectar']],
  ['cycle', 'num', 4, 60, 0.5], ['acc', 'num', 0, 100, 5], ['speed', 'num', 0.3, 3.5, 0.05], ['rmin', 'num', 12, 140, 1], ['rmax', 'num', 12, 140, 1],
  ['notes', 'area'],
];
let editId = null;
function openEditor(id) {
  editId = id;
  const t = id ? team(id) : Object.assign({}, DEF_TEAM, { src: { cycle: 'est', acc: 'est' } });
  $('dlgTitle').textContent = id ? tr('editTeam') : tr('newTeam');
  $('dlgDelete').classList.toggle('hidden', !id || id === D.us);
  $('dlgForm').innerHTML = TF.map(([k, type, a, b, st]) => {
    const lab = `<label for="f_${k}">${tr('f_' + k)}</label>`, hint = tr('h_' + k) !== 'h_' + k ? `<small>${tr('h_' + k)}</small>` : '';
    if (type === 'text') return `<div class="fld">${lab}<input id="f_${k}" type="text" value="${esc(t[k])}" ${k === 'num' ? 'inputmode="numeric"' : ''}>${hint}</div>`;
    if (type === 'area') return `<div class="fld wide">${lab}<textarea id="f_${k}" rows="2">${esc(t[k])}</textarea></div>`;
    if (type === 'num') return `<div class="fld">${lab}<input id="f_${k}" type="number" min="${a}" max="${b}" step="${st}" value="${t[k]}">${hint}</div>`;
    const opts = type === 'bool' ? ['yes', 'no'] : a;
    const val = type === 'bool' ? (t[k] ? 'yes' : 'no') : t[k];
    return `<div class="fld"><span class="lbl">${tr('f_' + k)}</span><div class="seg">${opts.map(o => `<label><input type="radio" name="f_${k}" value="${o}"${o === val ? ' checked' : ''}><span>${tr('o_' + o)}</span></label>`).join('')}</div>${hint}</div>`;
  }).join('');
  $('teamDlg').showModal();
}
function saveEditor() {
  const t = editId ? team(editId) : Object.assign({}, DEF_TEAM, { src: { cycle: 'est', acc: 'est' } });
  const old = { cycle: t.cycle, acc: t.acc };
  TF.forEach(([k, type, a, b]) => {
    if (type === 'text' || type === 'area') t[k] = $('f_' + k).value.trim();
    else if (type === 'num') { const v = parseFloat($('f_' + k).value); if (!isNaN(v)) t[k] = clamp(v, a, b); }
    else { const r = document.querySelector(`input[name=f_${k}]:checked`); if (r) t[k] = type === 'bool' ? r.value === 'yes' : r.value; }
  });
  if (t.rmin > t.rmax) [t.rmin, t.rmax] = [t.rmax, t.rmin];
  t.src = t.src || {};
  if (t.cycle !== old.cycle) t.src.cycle = 'manual';
  if (t.acc !== old.acc) t.src.acc = 'manual';
  if (!t.shooter && t.auto === 'shoot') t.auto = 'park';
  const id = editId || uid();
  D.teams[id] = t;
  if (!editId && pendingRole === 'partner') { D.match.partner = id; D.match.override = null; }
  pendingRole = null;
  save(); $('teamDlg').close(); renderAll();
}
let pendingRole = null;
function renderTeams() {
  $('teamList').innerHTML = Object.entries(D.teams).map(([id, t]) => `<article class="tcard${id === D.us ? ' us' : ''}">
    <header><div><div class="rname">${esc(label(t))}${id === D.us ? ` <span class="badge ok">${tr('ourTeam')}</span>` : ''}</div><div class="chips">${capChips(t)}</div></div>
    <button class="btn sm" data-edit="${id}">${tr('edit')}</button></header>
    <div class="rmeta">${tr('metaCycle', { c: fmt(t.cycle, 1) })} · ${tr('metaAcc', { a: fmt(t.acc) })} · ${fmt(t.speed, 2)} m/s · ${t.rmin}–${t.rmax} in</div>
    ${t.notes ? `<p class="note">${esc(t.notes)}</p>` : ''}
    <div class="row">${id !== D.us ? `<button class="btn sm" data-partner="${id}">${tr('setPartner')}</button>` : ''}</div>
  </article>`).join('');
  $('teamList').querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openEditor(b.dataset.edit));
  $('teamList').querySelectorAll('[data-partner]').forEach(b => b.onclick = () => { D.match.partner = b.dataset.partner; D.match.override = null; save(); renderAll(); showView('plan'); });
}
function exportTeams() {
  const blob = new Blob([JSON.stringify({ app: 'redstoners-alliance', v: 1, teams: D.teams, us: D.us }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'redstoners-teams.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importTeams(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result); if (!d.teams) throw 0;
      let n = 0;
      Object.values(d.teams).forEach(t => { mergeTeam(t, d.us && d.teams[d.us] === t); n++; });
      save(); renderAll(); flash(tr('imported', { n }));
    } catch (e) { flash(tr('importBad')); }
  };
  rd.readAsText(file);
}
function mergeTeam(t) { // mismo número de equipo → se actualiza; si no, se agrega
  const clean = Object.assign({}, DEF_TEAM, t, { src: Object.assign({ cycle: 'est', acc: 'est' }, t.src || {}) });
  const found = t.num && Object.entries(D.teams).find(([, x]) => x.num && x.num === t.num);
  const id = found ? found[0] : uid();
  if (found && id === D.us) return id; // nunca pisar nuestro propio perfil con datos ajenos
  D.teams[id] = clean; return id;
}

// ============================================================ COMPARTIR / IMPRIMIR
const b64e = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
function shareLink() {
  const pack = { v: 1, m: { label: D.match.label, alliance: D.match.alliance, notes: D.match.notes, override: D.match.override }, us: team(D.us), pa: team(D.match.partner) };
  return location.href.split('#')[0] + '#plan=' + b64e(JSON.stringify(pack));
}
function readShared() {
  const m = /#plan=([\w-]+)/.exec(location.hash); if (!m) return;
  try {
    const pk = JSON.parse(b64d(m[1]));
    const ourNum = team(D.us) && team(D.us).num;
    let usT = pk.us, paT = pk.pa, override = pk.m.override;
    if (ourNum && pk.pa && pk.pa.num === ourNum) { usT = pk.pa; paT = pk.us; override = override ? override.split('|').reverse().join('|') : null; } // lo abre el compañero
    const paId = mergeTeam(paT);
    if (!ourNum || (usT && usT.num !== ourNum)) { const id = mergeTeam(usT); if (!ourNum) D.us = id; }
    D.match = { label: pk.m.label, alliance: pk.m.alliance, notes: pk.m.notes || '', partner: paId, override };
    save(); flash(tr('sharedLoaded'));
  } catch (e) { flash(tr('sharedBad')); }
  history.replaceState(null, '', location.href.split('#')[0]);
}
async function doShare() {
  const url = shareLink();
  $('shareUrl').value = url; $('shareBox').classList.remove('hidden');
  try { await navigator.clipboard.writeText(url); flash(tr('copied')); } catch (e) { $('shareUrl').select(); flash(tr('copyManual')); }
}
let flashT = 0;
function flash(msg) { const el = $('flash'); el.textContent = msg; el.classList.add('on'); clearTimeout(flashT); flashT = setTimeout(() => el.classList.remove('on'), 2600); }

// ============================================================ CALIBRACIÓN DEL LANZADOR
const POLLEN = { r: 1.4, m: 25 };
function dragK() { const rM = POLLEN.r / 39.3701, A = Math.PI * rM * rM; return 0.5 * 1.225 * 0.47 * A / (POLLEN.m / 1000) / 39.3701; }
function xCross(v, ang, h0, H) { // distancia horizontal donde la pieza baja a la altura H
  const k = dragK(), a = ang * Math.PI / 180, G = 9.81 * 39.3701, dt = 1 / 500;
  let x = 0, z = h0, vx = v * Math.cos(a), vz = v * Math.sin(a), up = true, apex = z;
  for (let i = 0; i < 20000; i++) {
    const sp = Math.hypot(vx, vz), px = x, pz = z;
    vx += -k * sp * vx * dt; vz += (-G - k * sp * vz) * dt; x += vx * dt; z += vz * dt;
    apex = Math.max(apex, z);
    if (vz < 0) up = false;
    if (!up && pz >= H && z < H) return px + (x - px) * (pz - H) / (pz - z);
    if (x > 400) return Infinity;
    if (z < 0) break;
  }
  return null;
}
function vNeeded(d, ang, h0, H) {
  let lo = 20, hi = 600;
  const xh = xCross(hi, ang, h0, H); if (xh === null || xh < d) return null;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2, x = xCross(mid, ang, h0, H);
    if (x === null || x < d) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
const surf = (rpm, flyD) => Math.PI * (flyD / 25.4) * rpm / 60; // velocidad superficial en in/s
function calibrate() {
  const C = D.cal, H = CELL_H;
  const rows = C.shots.filter(s => s.d > 0 && s.rpm > 0 && s.att > 0);
  const pts = [];
  const tight = v => xCross(v * 0.985, C.angle, C.h, H) === null; // la pieza apenas llega a la altura: el ángulo no sirve a esa distancia
  rows.forEach(s => { const v = vNeeded(s.d, C.angle, C.h, H); if (v) pts.push({ s, k: v / surf(s.rpm, C.flyD), w: s.made, close: tight(v) }); });
  if (pts.some(p => !p.close && p.w)) pts.splice(0, pts.length, ...pts.filter(p => !p.close));
  const W = pts.reduce((a, p) => a + p.w, 0);
  if (!W) return { rows, pts, k: null };
  const k = pts.reduce((a, p) => a + p.k * p.w, 0) / W;
  const sd = Math.sqrt(pts.reduce((a, p) => a + p.w * (p.k - k) ** 2, 0) / W);
  const made = rows.reduce((a, s) => a + s.made, 0), att = rows.reduce((a, s) => a + s.att, 0);
  const good = rows.filter(s => s.made / s.att >= 0.5).map(s => s.d);
  const dMin = Math.min(...rows.map(s => s.d)), dMax = Math.max(...rows.map(s => s.d));
  const table = [];
  for (let d = 18; d <= 132; d += 6) {
    const v = vNeeded(d, C.angle, C.h, H); if (!v) continue;
    const close = tight(v);
    table.push({ d, rpm: Math.round(v / (k * Math.PI * (C.flyD / 25.4) / 60) / 10) * 10, close, extra: close || d < dMin - 6 || d > dMax + 6 });
  }
  return { rows, pts, k, sd, acc: att ? made / att : 0, made, att, range: good.length ? [Math.min(...good), Math.max(...good)] : null, table, dMin, dMax };
}
function renderCal() {
  const C = D.cal;
  ['flyD', 'h', 'angle'].forEach(k => { const el = $('cal_' + k); if (document.activeElement !== el) el.value = C[k]; });
  $('calRows').innerHTML = C.shots.map((s, i) => `<tr>
    <td><input type="number" min="6" max="160" step="1" value="${s.d}" data-i="${i}" data-k="d"></td>
    <td><input type="number" min="100" max="9000" step="10" value="${s.rpm}" data-i="${i}" data-k="rpm"></td>
    <td><input type="number" min="0" max="999" step="1" value="${s.made}" data-i="${i}" data-k="made"></td>
    <td><input type="number" min="1" max="999" step="1" value="${s.att}" data-i="${i}" data-k="att"></td>
    <td>${s.att ? Math.round(100 * s.made / s.att) + '%' : '–'}</td>
    <td><button class="btn sm ghost" data-del="${i}" aria-label="${tr('del')}">✕</button></td></tr>`).join('') ||
    `<tr><td colspan="6" class="note">${tr('calEmpty')}</td></tr>`;
  $('calRows').querySelectorAll('input').forEach(el => el.onchange = () => {
    const s = C.shots[+el.dataset.i], v = parseFloat(el.value); if (isNaN(v)) return;
    s[el.dataset.k] = Math.max(0, v); if (s.made > s.att) s.made = s.att; save(); renderCal();
  });
  $('calRows').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { C.shots.splice(+b.dataset.del, 1); save(); renderCal(); });
  const R = calibrate();
  if (!R.k) {
    $('calResult').innerHTML = `<p class="note">${tr('calNeed')}</p>`; $('calCode').textContent = ''; $('calApply').disabled = true;
  } else {
    $('calApply').disabled = false;
    $('calResult').innerHTML = `<div class="kpis">
      <div><b>${fmt(R.k * 100)}%</b><span>${tr('calK')}</span></div>
      <div><b>±${fmt(R.sd / R.k * 100)}%</b><span>${tr('calSpread')}</span></div>
      <div><b>${fmt(R.acc * 100)}%</b><span>${tr('calAcc', { m: R.made, a: R.att })}</span></div>
      <div><b>${R.range ? R.range[0] + '–' + R.range[1] + ' in' : '–'}</b><span>${tr('calRange')}</span></div></div>
      <p class="note">${tr('calExplain', { k: fmt(R.k * 100), s: fmt(R.sd / R.k * 100) })}</p>${R.table.some(t => t.close) ? `<p class="note"><b>${tr('calClose', { d: Math.max(...R.table.filter(t => t.close).map(t => t.d)), a: C.angle })}</b></p>` : ''}`;
    const name = team(D.us) ? label(team(D.us)) : 'Redstoners';
    $('calCode').textContent = `// ${name} · BIOBUZZ shot table — hood ${C.angle}°, flywheel ${C.flyD} mm, exit ${C.h} in, efficiency ${fmt(R.k * 100)}%\n` +
      `// distance to CELL center (in) -> flywheel RPM. Interpolate linearly between rows.\n` +
      `// Rows marked "extrapolated" are outside the measured range (${R.dMin}-${R.dMax} in): verify before using.\n` +
      `public static final double[][] SHOT_TABLE = {\n` + R.table.map(t => `    {${t.d}, ${t.rpm}},${t.close ? ' // too close for this hood angle: raise the hood' : t.extra ? ' // extrapolated' : ''}`).join('\n') + `\n};`;
  }
  drawCalChart(R);
}
function drawCalChart(R) {
  const c = $('calChart'), g = c.getContext('2d'), W = c.width, Hh = c.height;
  const cs = getComputedStyle(document.documentElement), cv = n => cs.getPropertyValue(n).trim();
  const cGrid = cv('--chart-grid') || '#333', cText = cv('--chart-text') || '#999', cLine = cv('--us') || '#f28a2e';
  g.clearRect(0, 0, W, Hh);
  const pad = { l: 56, r: 14, t: 14, b: 36 };
  const rpms = R.rows.map(s => s.rpm).concat((R.table || []).filter(t => !t.extra).map(t => t.rpm));
  const yMax = Math.max(1000, ...rpms) * 1.15, yMin = 0, xMax = 140;
  const X = x => pad.l + x / xMax * (W - pad.l - pad.r), Y = y => Hh - pad.b - (y - yMin) / (yMax - yMin) * (Hh - pad.t - pad.b);
  g.font = '12px Inter, system-ui'; g.fillStyle = cText; g.strokeStyle = cGrid; g.lineWidth = 1;
  for (let x = 0; x <= xMax; x += 20) { g.beginPath(); g.moveTo(X(x), Y(yMin)); g.lineTo(X(x), Y(yMax)); g.stroke(); g.fillText(x, X(x) - 8, Hh - pad.b + 16); }
  const step = yMax > 6000 ? 2000 : 1000;
  for (let y = 0; y <= yMax; y += step) { g.beginPath(); g.moveTo(X(0), Y(y)); g.lineTo(X(xMax), Y(y)); g.stroke(); g.fillText(y, 6, Y(y) + 4); }
  g.textAlign = 'center'; g.fillText(tr('calAxisX'), (pad.l + W - pad.r) / 2, Hh - 4); g.textAlign = 'left';
  if (R.table && R.table.length) {
    g.strokeStyle = cLine; g.lineWidth = 2.5;
    [false, true].forEach(ex => {
      g.setLineDash(ex ? [5, 5] : []); g.beginPath(); let started = false;
      R.table.forEach((t, i) => { const nxt = R.table[i + 1]; const seg = ex ? true : !t.extra; if (!seg) { started = false; return; } if (!started) { g.moveTo(X(t.d), Y(t.rpm)); started = true; } else g.lineTo(X(t.d), Y(t.rpm)); });
      g.stroke();
    });
    g.setLineDash([]);
  }
  R.rows.forEach(s => {
    const a = s.made / s.att; g.fillStyle = a >= 0.5 ? '#22c55e' : a > 0 ? '#eab308' : '#ef4444';
    g.beginPath(); g.arc(X(s.d), Y(s.rpm), 4 + 6 * a, 0, 7); g.fill();
  });
}
function applyCal() {
  const R = calibrate(), t = team(D.us); if (!R.k || !t) return;
  t.acc = Math.round(R.acc * 100); t.src.acc = 'cal';
  if (R.range) { t.rmin = Math.max(12, R.range[0] - 3); t.rmax = R.range[1] + 3; }
  save(); renderAll(); flash(tr('calApplied', { a: t.acc }));
}

// ============================================================ CRONÓMETRO DE CICLOS
let live = null, liveTimer = 0;
function curSession() { return live; }
function tStats(s) {
  const cs = s.cycles.filter(c => c.te);
  const T = cs.map(c => (c.te - c.t0) / 1000);
  const n = T.length, avg = n ? T.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n > 1 ? Math.sqrt(T.reduce((a, b) => a + (b - avg) ** 2, 0) / (n - 1)) : 0;
  const coll = cs.filter(c => c.tl).map(c => (c.tl - c.t0) / 1000), score = cs.filter(c => c.tl).map(c => (c.te - c.tl) / 1000);
  const made = cs.reduce((a, c) => a + c.made, 0), miss = cs.reduce((a, c) => a + c.miss, 0);
  const pcs = n ? (made + miss) / n : 0;
  return { n, avg, sd, best: n ? Math.min(...T) : 0, coll: coll.length ? coll.reduce((a, b) => a + b, 0) / coll.length : null, score: score.length ? score.reduce((a, b) => a + b, 0) / score.length : null,
    made, miss, acc: made + miss ? made / (made + miss) : null, pcs, norm: pcs > 0 ? avg * 4 / pcs : avg };
}
function tAct(kind) {
  const now = Date.now();
  if (!live) { if (kind !== 'new') return; live = { id: uid(), team: $('tTeam').value, date: new Date().toISOString(), cycles: [] }; }
  const cur = live.cycles[live.cycles.length - 1];
  const open = cur && !cur.te;
  if (kind === 'new') { if (open) cur.te = now; live.cycles.push({ t0: now, tl: null, te: null, made: 0, miss: 0 }); }
  else if (!open) return;
  else if (kind === 'loaded') { if (!cur.tl) cur.tl = now; }
  else if (kind === 'in') cur.made++;
  else if (kind === 'miss') cur.miss++;
  else if (kind === 'undo') { if (cur.miss + cur.made) { if (cur.lastK === 'miss' && cur.miss) cur.miss--; else if (cur.made) cur.made--; else cur.miss--; } else if (cur.tl) cur.tl = null; else live.cycles.pop(); }
  if (kind === 'in' || kind === 'miss') cur.lastK = kind;
  if (navigator.vibrate) navigator.vibrate(15);
  renderTimer();
}
function tEnd() {
  if (!live) return;
  const cur = live.cycles[live.cycles.length - 1];
  if (cur && !cur.te) { if (cur.made + cur.miss) cur.te = Date.now(); else live.cycles.pop(); }
  if (live.cycles.length) D.sessions.unshift(live);
  live = null; save(); renderTimer();
}
function renderTimer() {
  $('tTeam').innerHTML = teamOptions($('tTeam').value || D.us);
  const s = live, cur = s && s.cycles[s.cycles.length - 1];
  const open = cur && !cur.te;
  $('tCur').textContent = open ? ((Date.now() - cur.t0) / 1000).toFixed(1) + ' s' : '0.0 s';
  $('tCurInfo').textContent = open ? tr('tCurInfo', { m: cur.made, x: cur.miss, l: cur.tl ? ((cur.tl - cur.t0) / 1000).toFixed(1) + ' s' : '–' }) : (s ? tr('tTapNew') : tr('tStartHint'));
  ['tLoaded', 'tIn', 'tMiss', 'tUndo'].forEach(id => { $(id).disabled = !open; });
  $('tEnd').disabled = !s;
  $('tNew').textContent = s ? tr('tNewCycle') : tr('tStart');
  const st = s ? tStats(s) : null;
  $('tLive').innerHTML = st && st.n ? statsHtml(st) : '';
  clearInterval(liveTimer); if (open) liveTimer = setInterval(() => { if (!$('vMeasure').classList.contains('hidden')) $('tCur').textContent = ((Date.now() - cur.t0) / 1000).toFixed(1) + ' s'; }, 100);
  $('tHist').innerHTML = D.sessions.map((x, i) => {
    const t = tStats(x), tm = team(x.team);
    return `<article class="hist"><header><b>${esc(label(tm))}</b><span class="note">${new Date(x.date).toLocaleString(I18N.lang)}</span></header>${statsHtml(t)}
      <div class="row"><button class="btn sm" data-apply="${i}">${tr('tApply')}</button><button class="btn sm ghost" data-csv="${i}">CSV</button><button class="btn sm ghost" data-delS="${i}">${tr('del')}</button></div></article>`;
  }).join('') || `<p class="note">${tr('tNoHist')}</p>`;
  $('tHist').querySelectorAll('[data-apply]').forEach(b => b.onclick = () => {
    const x = D.sessions[+b.dataset.apply], t = tStats(x), tm = team(x.team); if (!tm || !t.n) return;
    tm.cycle = clamp(+t.norm.toFixed(1), 4, 60); tm.src.cycle = 'timer';
    if (t.acc != null) { tm.acc = Math.round(t.acc * 100); tm.src.acc = 'timer'; }
    save(); renderAll(); flash(tr('tApplied', { t: label(tm), c: tm.cycle }));
  });
  $('tHist').querySelectorAll('[data-csv]').forEach(b => b.onclick = () => {
    const x = D.sessions[+b.dataset.csv];
    const rows = [['cycle', 'total_s', 'collect_s', 'score_s', 'made', 'missed']].concat(x.cycles.filter(c => c.te).map((c, i) => [i + 1, ((c.te - c.t0) / 1000).toFixed(2), c.tl ? ((c.tl - c.t0) / 1000).toFixed(2) : '', c.tl ? ((c.te - c.tl) / 1000).toFixed(2) : '', c.made, c.miss]));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `cycles-${(team(x.team) || {}).num || 'team'}-${x.date.slice(0, 10)}.csv`; a.click();
  });
  $('tHist').querySelectorAll('[data-delS]').forEach(b => b.onclick = () => { if (confirm(tr('tDelConfirm'))) { D.sessions.splice(+b.dataset.dels, 1); save(); renderTimer(); } });
}
function statsHtml(t) {
  return `<div class="kpis sm">
    <div><b>${t.n}</b><span>${tr('tsCycles')}</span></div>
    <div><b>${fmt(t.avg, 1)} s</b><span>${tr('tsAvg', { sd: fmt(t.sd, 1) })}</span></div>
    <div><b>${fmt(t.best, 1)} s</b><span>${tr('tsBest')}</span></div>
    <div><b>${t.coll != null ? fmt(t.coll, 1) + ' / ' + fmt(t.score, 1) + ' s' : '–'}</b><span>${tr('tsSplit')}</span></div>
    <div><b>${t.acc != null ? fmt(t.acc * 100) + '%' : '–'}</b><span>${tr('tsAcc', { m: t.made, a: t.made + t.miss })}</span></div>
    <div><b>${fmt(t.norm, 1)} s</b><span>${tr('tsNorm', { p: fmt(t.pcs, 1) })}</span></div></div>`;
}

// ============================================================ NAVEGACIÓN, IDIOMA Y TEMA
function showView(v) {
  document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  document.querySelectorAll('.view').forEach(el => el.classList.toggle('hidden', el.id !== 'v' + v[0].toUpperCase() + v.slice(1)));
  try { localStorage.setItem('redstoners-view', v); } catch (e) {}
  if (v === 'measure') renderCal();
  if (v === 'plan' && PLAN) drawPlanMap($('planMap'), PLAN);
}
function applyLang() {
  document.documentElement.lang = I18N.lang;
  document.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = tr(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach(e => { e.placeholder = tr(e.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-alt]').forEach(e => { e.alt = tr(e.dataset.i18nAlt); });
  $('langTxt').textContent = I18N.lang === 'en' ? 'Español' : 'English';
  $('btnLang').setAttribute('aria-label', tr('langSwitch'));
  const light = theme() === 'light';
  $('themeIc').textContent = light ? '☾' : '☀'; $('themeTxt').textContent = tr(light ? 'themeDark' : 'themeLight');
}
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('redstoners-theme', t); } catch (e) {}
  applyLang(); if (PLAN) drawPlanMap($('planMap'), PLAN); renderCal();
}

// ============================================================ EVENTOS
function wire() {
  document.querySelectorAll('.nav button').forEach(b => b.onclick = () => showView(b.dataset.view));
  $('btnTheme').onclick = () => setTheme(theme() === 'light' ? 'dark' : 'light');
  $('btnLang').onclick = () => { I18N.lang = I18N.lang === 'en' ? 'es' : 'en'; renderAll(); };
  $('mLabel').oninput = e => { D.match.label = e.target.value; save(); renderPlan(); };
  $('mNotes').oninput = e => { D.match.notes = e.target.value; save(); renderPlan(); };
  document.querySelectorAll('input[name=mAlliance]').forEach(r => r.onchange = () => { D.match.alliance = r.value; save(); renderPlan(); });
  $('mUs').onchange = e => { D.us = e.target.value; if (D.match.partner === D.us) D.match.partner = null; D.match.override = null; save(); renderAll(); };
  $('mPartner').onchange = e => { D.match.partner = e.target.value; D.match.override = null; save(); renderAll(); };
  $('btnEditUs').onclick = () => openEditor(D.us);
  $('btnEditPa').onclick = () => { if (team(D.match.partner)) openEditor(D.match.partner); };
  $('btnNewPa').onclick = () => { pendingRole = 'partner'; openEditor(null); };
  $('btnNewTeam').onclick = () => { pendingRole = null; openEditor(null); };
  $('dlgSave').onclick = e => { e.preventDefault(); saveEditor(); };
  $('dlgCancel').onclick = e => { e.preventDefault(); pendingRole = null; $('teamDlg').close(); };
  $('dlgDelete').onclick = e => {
    e.preventDefault(); if (!editId || editId === D.us || !confirm(tr('delConfirm'))) return;
    delete D.teams[editId]; if (D.match.partner === editId) D.match.partner = null; save(); $('teamDlg').close(); renderAll();
  };
  $('btnExport').onclick = exportTeams;
  $('fileImport').onchange = e => { if (e.target.files[0]) importTeams(e.target.files[0]); e.target.value = ''; };
  $('btnShare').onclick = doShare;
  $('btnPrint').onclick = () => { showView('plan'); setTimeout(() => window.print(), 50); };
  $('mRoles').onchange = e => { D.match.override = e.target.value || null; save(); renderPlan(); };
  ['flyD', 'h', 'angle'].forEach(k => { $('cal_' + k).onchange = e => { const v = parseFloat(e.target.value); if (!isNaN(v)) { D.cal[k] = v; save(); renderCal(); } }; });
  $('calAdd').onclick = () => { const last = D.cal.shots[D.cal.shots.length - 1]; D.cal.shots.push(last ? { d: last.d + 12, rpm: last.rpm + 200, made: 0, att: 10 } : { d: 48, rpm: 3000, made: 0, att: 10 }); save(); renderCal(); };
  $('calExample').onclick = () => { D.cal.angle = 60; D.cal.shots = [{ d: 60, rpm: 3450, made: 8, att: 10 }, { d: 72, rpm: 3620, made: 7, att: 10 }, { d: 84, rpm: 3760, made: 6, att: 10 }, { d: 96, rpm: 3980, made: 4, att: 10 }]; save(); renderCal(); flash(tr('calExampleNote')); };
  $('calClear').onclick = () => { if (confirm(tr('calClearConfirm'))) { D.cal.shots = []; save(); renderCal(); } };
  $('calCopy').onclick = async () => { try { await navigator.clipboard.writeText($('calCode').textContent); flash(tr('copied')); } catch (e) { flash(tr('copyManual')); } };
  $('calApply').onclick = applyCal;
  $('tNew').onclick = () => tAct('new');
  $('tLoaded').onclick = () => tAct('loaded');
  $('tIn').onclick = () => tAct('in');
  $('tMiss').onclick = () => tAct('miss');
  $('tUndo').onclick = () => tAct('undo');
  $('tEnd').onclick = tEnd;
  $('btnReset').onclick = () => { if (confirm(tr('resetConfirm'))) { D = freshData(); save(); renderAll(); } };
}

// ============================================================ INICIO
readShared();
wire();
renderAll();
let v0 = 'plan'; try { v0 = localStorage.getItem('redstoners-view') || 'plan'; } catch (e) {}
showView(['plan', 'teams', 'measure'].includes(v0) ? v0 : 'plan');
window.APP = { get data() { return D; }, buildPlan, combos, calibrate, renderAll };
})();
