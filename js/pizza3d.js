// Pizza 3D procedurale: impasto, pomodoro, mozzarella e ~45 ingredienti generati in codice
// (nessun file 3D da scaricare). Ogni ingrediente è un InstancedMesh che "cade" sulla pizza.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeOutBack = (t) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ------------------------------------------------------------------ textures
const texCache = new Map();
function tex(key, size, draw, { srgb = true } = {}) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size, rng(hash(key)));
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}
const blob = (g, x, y, r, R, pts = 14, jitter = 0.35) => {
  g.beginPath();
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * TAU;
    const rr = r * (1 - jitter / 2 + R() * jitter);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.closePath();
  g.fill();
};

const T = {
  // stile "illustrato" (come il riferimento): colori pieni e puliti, segni di cottura netti sul cornicione
  dough: () => tex('dough2', 1024, (g, s, R) => {
    const grd = g.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s / 2);
    grd.addColorStop(0, '#f4dcaa'); grd.addColorStop(0.78, '#efcf92'); grd.addColorStop(0.86, '#e7b066'); grd.addColorStop(0.95, '#d48f3c'); grd.addColorStop(1, '#b8732c');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 150; i++) { // trattini di bruciatura, tipo "semini" del poster
      const a = R() * TAU, rr = (s / 2) * (0.875 + R() * 0.1), len = 6 + R() * 12;
      g.save(); g.translate(s / 2 + Math.cos(a) * rr, s / 2 + Math.sin(a) * rr); g.rotate(a + Math.PI / 2 + (R() - 0.5) * 0.8);
      g.fillStyle = `rgba(${70 + R() * 30},${36 + R() * 14},14,${0.7 + R() * 0.3})`;
      g.beginPath(); g.ellipse(0, 0, len, 2.4 + R() * 2.2, 0, 0, TAU); g.fill(); g.restore();
    }
    for (let i = 0; i < 40; i++) { // poche bolle bruciate più grandi
      const a = R() * TAU, rr = (s / 2) * (0.9 + R() * 0.07);
      g.fillStyle = 'rgba(90,45,15,0.55)';
      g.beginPath(); g.arc(s / 2 + Math.cos(a) * rr, s / 2 + Math.sin(a) * rr, 3 + R() * 6, 0, TAU); g.fill();
    }
  }),
  sauce: () => tex('sauce2', 512, (g, s, R) => {
    const grd = g.createRadialGradient(s * 0.42, s * 0.4, s * 0.02, s / 2, s / 2, s / 2);
    grd.addColorStop(0, '#ea3d2a'); grd.addColorStop(0.7, '#d72d1f'); grd.addColorStop(0.97, '#c42419'); grd.addColorStop(1, '#a51b13');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const a = R() * TAU, rr = R() ** 0.6 * s * 0.42;
      g.fillStyle = R() < 0.5 ? 'rgba(150,20,12,0.16)' : 'rgba(250,110,70,0.14)';
      blob(g, s / 2 + Math.cos(a) * rr, s / 2 + Math.sin(a) * rr, 8 + R() * 26, R);
    }
  }),
  // dipinta dallo stesso campo che dà forma alla geometria: colore, bordo dorato e macchie tostate combaciano
  cheese: (dense) => tex('cheese' + dense, 512, (g, s, R) => {
    const { f, t, tau } = cheeseField(dense);
    const img = g.createImageData(s, s), d = img.data;
    for (let py = 0; py < s; py++) for (let px = 0; px < s; px++) {
      const x = -0.8 + (px / s) * 1.6, z = -0.8 + (py / s) * 1.6, v = f(x, z), i = (py * s + px) * 4;
      if (v < tau) { d[i + 3] = 0; continue; }
      const edge = 1 - smooth(tau, tau + 0.12, v), toast = t(x, z) * 0.75, n = (R() - 0.5) * 10;
      let r = 251, gg = 245, b = 226;
      r += (226 - r) * edge; gg += (186 - gg) * edge; b += (112 - b) * edge; // bordo dorato
      r += (196 - r) * toast; gg += (128 - gg) * toast; b += (54 - b) * toast; // gratinatura
      d[i] = r + n; d[i + 1] = gg + n; d[i + 2] = b + n; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }),
  wood: () => tex('wood', 512, (g, s, R) => {
    g.fillStyle = '#a8743f'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      const y = R() * s;
      g.strokeStyle = `rgba(${90 + R() * 40},${55 + R() * 20},25,${0.15 + R() * 0.3})`;
      g.lineWidth = 1 + R() * 4;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= s; x += 32) g.lineTo(x, y + Math.sin(x / 60 + i) * 4);
      g.stroke();
    }
    g.strokeStyle = 'rgba(40,20,8,0.5)'; g.lineWidth = 10; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 5, 0, TAU); g.stroke();
  }),
  disc: (key, stops, extra) => tex(key, 256, (g, s, R) => {
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    stops.forEach(([o, c]) => grd.addColorStop(o, c));
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    extra?.(g, s, R);
  }),
  stripes: (key, w, base, band, fatEdge) => tex(key, 256, (g, s, R) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    if (fatEdge) {
      const grd = g.createLinearGradient(0, 0, 0, s);
      grd.addColorStop(0, band); grd.addColorStop(0.22, band); grd.addColorStop(0.34, base); grd.addColorStop(1, base);
      g.fillStyle = grd; g.fillRect(0, 0, s, s);
    } else {
      for (let y = 0; y < s; y += w * 2) { g.fillStyle = band; g.fillRect(0, y + R() * 6, s, w * (0.6 + R() * 0.6)); }
    }
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${R() * 0.06})`; g.fillRect(R() * s, R() * s, 3, 3); }
  }),
  veins: () => tex('gorgo', 256, (g, s, R) => {
    g.fillStyle = '#efe8cc'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(70,110,100,${0.4 + R() * 0.4})`; g.lineWidth = 2 + R() * 5;
      g.beginPath(); let x = R() * s, y = R() * s; g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 70; y += (R() - 0.5) * 70; g.lineTo(x, y); }
      g.stroke();
    }
  }),
  char: (key, base) => tex(key, 256, (g, s, R) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(30,12,4,${0.2 + R() * 0.4})`; g.fillRect(R() * s, R() * s, 4 + R() * 40, 2 + R() * 6); }
  }),
};

// ------------------------------------------------------------------ geometry helpers
const geoCache = new Map();
const cached = (key, fn) => { if (!geoCache.has(key)) geoCache.set(key, fn()); return geoCache.get(key); };
const flat = (geo) => { geo.rotateX(-Math.PI / 2); return geo; };
function leafShape(len, wid, jag = false) {
  const s = new THREE.Shape();
  if (!jag) {
    s.moveTo(0, 0);
    s.bezierCurveTo(wid, len * 0.25, wid * 0.8, len * 0.75, 0, len);
    s.bezierCurveTo(-wid * 0.8, len * 0.75, -wid, len * 0.25, 0, 0);
  } else {
    const n = 9, w = (i) => Math.sin((Math.PI * i) / n) * wid * (i % 2 ? 1 : 0.5);
    s.moveTo(0, 0);
    for (let i = 1; i <= n; i++) s.lineTo(w(i), (i / n) * len);
    for (let i = n - 1; i >= 0; i--) s.lineTo(-w(i), (i / n) * len);
  }
  return s;
}
const leafGeo = (key, len, wid, jag) => cached(key, () => {
  const g = new THREE.ShapeGeometry(leafShape(len, wid, jag), 6);
  g.translate(0, -len / 2, 0);
  const p = g.attributes.position; // leggera curvatura
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.35 + (p.getY(i) / len) ** 2 * 0.04);
  g.computeVertexNormals();
  return flat(g);
});
const extrude = (key, shape, depth) => cached(key, () => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: depth * 0.4, bevelSegments: 2, curveSegments: 10 });
  g.center();
  return flat(g);
});
const ribbon = (key, w, h, amp) => cached(key, () => {
  const g = new THREE.PlaneGeometry(w, h, 18, 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, Math.sin((x / w) * Math.PI * 3) * amp + Math.sin((y / h) * 2.2) * amp * 0.4);
  }
  g.computeVertexNormals();
  return flat(g);
});
const lumpy = (key, r, detail, k, sy = 1) => cached(key, () => {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position, R = rng(hash(key)), seen = new Map();
  for (let i = 0; i < p.count; i++) { // stesso spostamento per vertici coincidenti
    const id = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    if (!seen.has(id)) seen.set(id, 1 - k / 2 + R() * k);
    const f = seen.get(id);
    p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * sy, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
});
const arc = (key, r, tube, a) => cached(key, () => flat(new THREE.TorusGeometry(r, tube, 8, 28, a)));
// disco con bordo arrotondato (fette di salame, mozzarella, zucchine…): UV planari, così la texture
// radiale copre il piano e il suo colore esterno diventa il bordo
const disc = (key, r, h, seg = 32) => cached(key, () => {
  const b = Math.min(h * 0.45, r * 0.3), n = 5, pts = [new THREE.Vector2(0, h / 2)];
  for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); pts.push(new THREE.Vector2(r - b + Math.sin(a) * b, h / 2 - b + Math.cos(a) * b)); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, -h / 2 + b - Math.sin(a) * b)); }
  pts.push(new THREE.Vector2(0, -h / 2));
  const g = new THREE.LatheGeometry(pts, seg);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * r) + 0.5, p.getZ(i) / (2 * r) + 0.5);
  g.computeVertexNormals();
  return g;
});
const squash = (key, sx, sy, sz, seg = 20) => cached(key, () => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.6)).scale(sx, sy, sz));
const wedge = (key, r, h, theta) => cached(key, () => { const g = new THREE.CylinderGeometry(r, r, h, 10, 1, false, 0, theta); g.center(); return g; });

// MeshPhysical: permette il velo lucido (clearcoat) di olio e grasso su salumi, olive, basilico, mozzarella
// "sheen" viene ignorato apposta: su alcune GPU di telefono dà pixel neri. Il clearcoat invece è affidabile.
const mat = ({ sheen, sheenColor, ...o }) => new THREE.MeshPhysicalMaterial({ roughness: 0.6, metalness: 0, ...o });
const oily = { clearcoat: 0.6, clearcoatRoughness: 0.25 };

// ------------------------------------------------------------------ mozzarella fusa (campo di "pozze")
const fieldCache = new Map();
function cheeseField(dense) {
  if (fieldCache.has(dense)) return fieldCache.get(dense);
  const R = rng(dense ? 991 : 337);
  const blobs = [], toast = [];
  const n = dense ? 46 : 24;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, r = Math.sqrt(R()) * 0.72;
    blobs.push([Math.cos(a) * r, Math.sin(a) * r, (dense ? 0.105 : 0.075) + R() * 0.055]);
  }
  for (let i = 0; i < 90; i++) { const b = blobs[Math.floor(R() * n)]; toast.push([b[0] + (R() - 0.5) * b[2] * 1.4, b[1] + (R() - 0.5) * b[2] * 1.4, 0.008 + R() * 0.02]); }
  const f = (x, z) => { let s = 0; for (const [bx, bz, br] of blobs) { const d = (x - bx) ** 2 + (z - bz) ** 2; if (d < br * br * 9) s += Math.exp(-d / (br * br)); } return s; };
  const t = (x, z) => { let s = 0; for (const [bx, bz, br] of toast) { const d = (x - bx) ** 2 + (z - bz) ** 2; if (d < br * br * 9) s += Math.exp(-d / (br * br)); } return Math.min(1, s); };
  const out = { f, t, tau: 0.62 };
  fieldCache.set(dense, out);
  return out;
}
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const matCache = new Map();
const M = (key, fn) => { if (!matCache.has(key)) matCache.set(key, fn()); return matCache.get(key); };
const capMats = (key, side, top) => M(key, () => { const m = top(); return mat({ map: m, roughness: 0.45, clearcoat: 0.45, clearcoatRoughness: 0.3 }); });

function mushroomShape(w) {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.5, 0);
  s.bezierCurveTo(-w * 0.56, w * 0.6, w * 0.56, w * 0.6, w * 0.5, 0);
  s.lineTo(w * 0.15, 0); s.lineTo(w * 0.12, -w * 0.45); s.lineTo(-w * 0.12, -w * 0.45); s.lineTo(-w * 0.15, 0);
  s.lineTo(-w * 0.5, 0);
  return s;
}

// ------------------------------------------------------------------ ingredienti 3D
// count: pezzi su una pizza "piena"; gap: distanza minima; y: altezza sopra la mozzarella;
// tilt: inclinazione casuale; fixed: posizioni fisse; scale: variazione [min, max]; colors: colori per istanza
const ING = {
  mozzarella: { count: 13, gap: 0.22, y: 0.016, scale: [0.85, 1.2], layer: 'cheese', parts: [() => [disc('mozd2', 0.11, 0.036, 40), M('moz', () => mat({ map: T.disc('mozT', [[0, '#fffdf6'], [0.75, '#fbf5e4'], [0.93, '#efe1bf'], [1, '#d9c193']]), roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new THREE.Color('#ffffff') }))]] },
  pomodoro: { count: 6, ringOnly: true, parts: [() => [squash('tom', 0.07, 0.06, 0.07), M('tomm', () => mat({ color: '#c8281d', roughness: 0.35 }))]] },
  aglio: { count: 18, gap: 0.08, y: 0.006, parts: [() => [disc('aglio2', 0.022, 0.008, 14), M('aglio', () => mat({ color: '#f3ecd3' }))]] },
  origano: { count: 160, gap: 0.02, y: 0.004, tilt: 0.5, parts: [() => [cached('ori', () => new THREE.BoxGeometry(0.016, 0.004, 0.009)), M('ori', () => mat({ color: '#5d6b2e', roughness: 0.9 }))]] },
  acciughe: { count: 6, gap: 0.22, y: 0.012, parts: [() => [cached('acc', () => new THREE.CapsuleGeometry(0.017, 0.24, 4, 8).rotateZ(Math.PI / 2).scale(1, 0.45, 1)), M('acc', () => mat({ color: '#5a4434', roughness: 0.35, metalness: 0.35 }))]] },
  capperi: { count: 26, gap: 0.07, y: 0.014, parts: [() => [squash('cap', 0.019, 0.016, 0.019, 10), M('cap', () => mat({ color: '#6b7a3a', roughness: 0.5 }))]] },
  olive: { count: 12, gap: 0.13, y: 0.02, parts: [() => [arc('oliv2', 0.038, 0.02, TAU), M('oliv', () => mat({ color: '#1c1614', roughness: 0.25, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.15 }))]] },
  crudo: { count: 6, gap: 0.3, y: 0.03, scale: [0.85, 1.15], parts: [() => [ribbon('crudo', 0.46, 0.15, 0.03), M('crudo', () => mat({ map: T.stripes('crudoT', 0, '#d46d75', '#f6e1dc', true), side: THREE.DoubleSide, roughness: 0.45, ...oily }))]] },
  cotto: { count: 9, gap: 0.24, y: 0.016, parts: [() => [ribbon('cotto', 0.27, 0.2, 0.012), M('cotto', () => mat({ color: '#f0aeab', side: THREE.DoubleSide, roughness: 0.55 }))]] },
  funghi: { count: 12, gap: 0.16, y: 0.012, parts: [() => [extrude('fung', mushroomShape(0.16), 0.012), M('fung', () => mat({ color: '#d8c3a3', roughness: 0.7 }))]] },
  porcini: { count: 9, gap: 0.2, y: 0.014, parts: [() => [extrude('porc', mushroomShape(0.22), 0.016), M('porc', () => mat({ color: '#8b5a2b', roughness: 0.55 }))]] },
  carciofi: { count: 9, gap: 0.19, y: 0.014, parts: [() => [extrude('carc', leafShape(0.18, 0.075), 0.02), M('carc', () => mat({ color: '#a0a86a', roughness: 0.6 }))]] },
  gorgonzola: { count: 14, gap: 0.13, y: 0.012, parts: [() => [lumpy('gorg', 0.045, 1, 0.5, 0.55), M('gorg', () => mat({ map: T.veins(), roughness: 0.7 }))]] },
  scamorza: { count: 9, gap: 0.17, y: 0.008, parts: [() => [squash('scam', 0.075, 0.026, 0.07), M('scam', () => mat({ color: '#e0bb78', roughness: 0.45 }))]] },
  grana: { count: 22, gap: 0.09, y: 0.02, tilt: 0.3, parts: [() => [cached('gran', () => new THREE.BoxGeometry(0.1, 0.008, 0.052)), M('gran', () => mat({ color: '#f1e2ae', roughness: 0.8 }))]] },
  cipolla: { count: 14, gap: 0.12, y: 0.012, parts: [() => [arc('cip', 0.075, 0.009, 3.6), M('cip', () => mat({ color: '#e7cfe0', roughness: 0.4 }))]] },
  salsiccia: { count: 26, gap: 0.08, y: 0.018, parts: [() => [lumpy('sals', 0.042, 1, 0.55, 0.7), M('sals', () => mat({ color: '#8a4a2a', roughness: 0.75 }))]] },
  salameDolce: { count: 9, gap: 0.27, y: 0.02, parts: [() => [disc('salD2', 0.13, 0.022, 36), capMats('salD', '#7a2228', () => T.disc('salDT', [[0, '#c03c45'], [0.9, '#b3323b'], [1, '#6e1c22']], (g, s, R) => { for (let i = 0; i < 70; i++) { g.fillStyle = '#f4d8cb'; g.beginPath(); g.arc(s / 2 + (R() - 0.5) * s * 0.8, s / 2 + (R() - 0.5) * s * 0.8, 2 + R() * 6, 0, TAU); g.fill(); } }))]] },
  salamePiccante: { count: 12, gap: 0.21, y: 0.022, tilt: 0.1, parts: [() => [disc('salP2', 0.1, 0.026, 32), capMats('salP', '#5e1612', () => T.disc('salPT', [[0, '#b2271f'], [0.85, '#a3221b'], [1, '#5e1612']], (g, s, R) => { for (let i = 0; i < 55; i++) { g.fillStyle = R() < 0.7 ? '#f1cba8' : '#3b0d08'; g.beginPath(); g.arc(s / 2 + (R() - 0.5) * s * 0.8, s / 2 + (R() - 0.5) * s * 0.8, 2 + R() * 4, 0, TAU); g.fill(); } }))]] },
  peperoni: { count: 12, gap: 0.16, y: 0.024, colors: ['#f2b51f', '#e03a22', '#f2b51f', '#3f8a2e'], parts: [() => [arc('pep2', 0.11, 0.028, 1.5), M('pep', () => mat({ color: '#ffffff', roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.2 }))]] },
  wurstel: { count: 14, gap: 0.13, y: 0.02, parts: [() => [disc('wur2', 0.058, 0.036, 24), capMats('wur', '#c8774a', () => T.disc('wurT', [[0, '#f3c7a0'], [0.8, '#eab088'], [1, '#c8774a']]))]] },
  patatine: { count: 28, gap: 0.07, y: 0.02, tilt: 0.25, parts: [() => [cached('pat', () => new THREE.BoxGeometry(0.03, 0.028, 0.2)), M('pat', () => mat({ color: '#efbd55', roughness: 0.6 }))]] },
  melanzane: { count: 8, gap: 0.24, y: 0.016, parts: [() => [disc('mel2', 0.12, 0.024, 32), capMats('mel', '#2c1026', () => T.disc('melT', [[0, '#e5d39f'], [0.78, '#c9ad72'], [0.88, '#4a1f3d'], [1, '#2c1026']]))]] },
  zucchine: { count: 12, gap: 0.15, y: 0.016, parts: [() => [disc('zuc2', 0.075, 0.024, 28), capMats('zuc', '#2e5418', () => T.disc('zucT', [[0, '#eef3c9'], [0.74, '#d3e39e'], [0.86, '#4d7a2c'], [1, '#2e5418']], (g, s, R) => { for (let i = 0; i < 16; i++) { const a = R() * TAU; g.fillStyle = '#f9fbe4'; g.beginPath(); g.arc(s / 2 + Math.cos(a) * s * 0.18, s / 2 + Math.sin(a) * s * 0.18, 3, 0, TAU); g.fill(); } }))]] },
  asparagi: { count: 7, gap: 0.2, y: 0.018, parts: [() => [cached('asp', () => new THREE.CylinderGeometry(0.016, 0.021, 0.32, 8).rotateZ(Math.PI / 2)), M('asp', () => mat({ color: '#6f9a3c', roughness: 0.45 }))]] },
  uovo: {
    fixed: [[0.05, -0.02]], y: 0.006,
    parts: [
      () => [squash('egw', 0.3, 0.03, 0.26, 32), M('egw', () => mat({ color: '#fbfaf4', roughness: 0.3 }))],
      () => [squash('egy', 0.085, 0.05, 0.085), M('egy', () => mat({ color: '#f4a40f', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 })), 0.03],
    ],
  },
  pancetta: { count: 8, gap: 0.24, y: 0.03, parts: [() => [ribbon('panc', 0.3, 0.075, 0.018), M('panc', () => mat({ map: T.stripes('pancT', 18, '#e48f8a', '#f8e6dc'), side: THREE.DoubleSide, roughness: 0.5 }))]] },
  kebab: { count: 18, gap: 0.12, y: 0.018, parts: [() => [cached('keb', () => new THREE.BoxGeometry(0.15, 0.024, 0.045)), M('keb', () => mat({ map: T.char('kebT', '#7d4524'), roughness: 0.7 }))]] },
  brie: { count: 7, gap: 0.22, y: 0.014, parts: [() => [wedge('brie', 0.14, 0.03, 0.55), M('brie', () => mat({ color: '#f4ebcf', roughness: 0.6 }))]] },
  speck: { count: 7, gap: 0.27, y: 0.034, parts: [() => [ribbon('speck', 0.36, 0.11, 0.025), M('speck', () => mat({ map: T.stripes('speckT', 0, '#943832', '#f1ddd2', true), side: THREE.DoubleSide, roughness: 0.5, ...oily }))]] },
  pomodorini: { count: 10, gap: 0.18, y: 0.02, parts: [() => [disc('pmd2', 0.06, 0.032, 28), capMats('pmd', '#c4231b', () => T.disc('pmdT', [[0, '#f07150'], [0.55, '#e44a35'], [0.82, '#d8332a'], [1, '#a81a12']], (g, s, R) => { for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; g.fillStyle = '#f7d08a'; blob(g, s / 2 + Math.cos(a) * s * 0.2, s / 2 + Math.sin(a) * s * 0.2, s * 0.09, R, 10, 0.3); } }))]] },
  basilico: { count: 6, gap: 0.25, y: 0.05, parts: [() => [leafGeo('bas', 0.2, 0.075), M('bas', () => mat({ color: '#2e7d32', roughness: 0.35, side: THREE.DoubleSide, clearcoat: 0.8, clearcoatRoughness: 0.2, sheen: 0.5, sheenColor: new THREE.Color('#9fd38a') }))]] },
  bufala: { count: 6, gap: 0.27, y: 0.03, parts: [() => [squash('buf', 0.11, 0.06, 0.105), M('buf', () => mat({ color: '#fdfbf4', roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.2, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') }))]] },
  ananas: { count: 9, gap: 0.2, y: 0.016, parts: [() => [wedge('ana', 0.12, 0.03, 0.5), M('ana', () => mat({ color: '#f3cf4e', roughness: 0.4 }))]] },
  fruttiMare: {
    count: 7, gap: 0.2, y: 0.02,
    parts: [
      () => [squash('coz', 0.12, 0.04, 0.065, 16), M('coz', () => mat({ color: '#1d2030', roughness: 0.3, metalness: 0.25 }))],
      () => [arc('gam', 0.042, 0.018, 4.4), M('gam', () => mat({ color: '#f39a7a', roughness: 0.4 }))],
      () => [arc('ane', 0.05, 0.014, TAU), M('ane', () => mat({ color: '#f3ead8', roughness: 0.4 }))],
    ],
  },
  salmone: { count: 7, gap: 0.26, y: 0.03, parts: [() => [ribbon('salm', 0.3, 0.1, 0.02), M('salm', () => mat({ map: T.stripes('salmT', 10, '#f0866a', '#f9c3ad'), side: THREE.DoubleSide, roughness: 0.35, ...oily }))]] },
  gamberetti: { count: 14, gap: 0.12, y: 0.022, parts: [() => [arc('gam', 0.042, 0.018, 4.4), M('gam', () => mat({ color: '#f39a7a', roughness: 0.4 }))]] },
  tonno: { count: 22, gap: 0.09, y: 0.014, parts: [() => [lumpy('ton', 0.042, 0, 0.5, 0.45), M('ton', () => mat({ color: '#b48f6a', roughness: 0.8 }))]] },
  calamari: { count: 10, gap: 0.16, y: 0.022, parts: [() => [arc('calf', 0.06, 0.022, TAU), M('calf', () => mat({ color: '#d9a441', roughness: 0.85 }))]] },
  rucola: { count: 26, gap: 0.1, y: 0.06, tilt: 0.4, parts: [() => [leafGeo('ruc', 0.17, 0.045, true), M('ruc', () => mat({ color: '#4c7a2a', roughness: 0.5, side: THREE.DoubleSide }))]] },
  bresaola: { count: 7, gap: 0.27, y: 0.034, parts: [() => [ribbon('bres', 0.3, 0.2, 0.02), M('bres', () => mat({ color: '#7c1e27', roughness: 0.4, side: THREE.DoubleSide, ...oily }))]] },
  pera: { count: 9, gap: 0.2, y: 0.016, parts: [() => [extrude('pera', leafShape(0.2, 0.06), 0.012), M('pera', () => mat({ color: '#ecdca2', roughness: 0.4 }))]] },
  ricotta: { count: 10, gap: 0.18, y: 0.02, parts: [() => [lumpy('ric', 0.065, 1, 0.4, 0.6), M('ric', () => mat({ color: '#fbf8ef', roughness: 0.9 }))]] },
  spinaci: { count: 18, gap: 0.12, y: 0.02, tilt: 0.3, parts: [() => [leafGeo('spi', 0.16, 0.07), M('spi', () => mat({ color: '#2d5b2b', roughness: 0.45, side: THREE.DoubleSide }))]] },
  friarielli: { count: 16, gap: 0.12, y: 0.02, tilt: 0.3, parts: [() => [leafGeo('fri', 0.2, 0.05), M('fri', () => mat({ color: '#3a5e2a', roughness: 0.5, side: THREE.DoubleSide }))]] },
};

// ingredienti messi a fine cottura / a crudo: nella vista "scomposta" stanno nello strato più alto
const FINISH = new Set(['basilico', 'rucola', 'crudo', 'speck', 'bresaola', 'bufala', 'salameDolce', 'pancetta', 'origano']);
// strati della vista "Scomponi": distanza verticale quando la pizza è esplosa del tutto
const STRATA = [
  { id: 'board', label: 'Pala in legno', off: 0 },
  { id: 'base', label: 'Impasto', off: 0.34, y: 0.08 },
  { id: 'sauce', label: 'Pomodoro', off: 0.74, y: 0.05 },
  { id: 'cheese', label: 'Mozzarella fior di latte', off: 1.12, y: 0.07 },
  { id: 'top', label: 'Farcitura', off: 1.5, y: 0.09 },
  { id: 'finish', label: 'Finitura a crudo', off: 1.88, y: 0.1 },
];
const STRATA_BY_ID = Object.fromEntries(STRATA.map((s) => [s.id, s]));

// ------------------------------------------------------------------ stage
export class PizzaStage {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.o = {
      interactive: false, board: true, spin: 0.25, dist: 5.6,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      ...opts,
    };
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping; // conserva rossi e gialli saturi (ACES li sbiadiva verso il rosa)
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    const sc = (this.scene = new THREE.Scene());
    const pm = new THREE.PMREMGenerator(r);
    sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    sc.environmentIntensity = 0.25;
    pm.dispose();

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.camera.position.set(0, 2.5, 3.2);
    this.camera.lookAt(0, 0, 0);

    sc.add(new THREE.HemisphereLight(0xfff3e0, 0x3a1a10, 0.9));
    const key = new THREE.DirectionalLight(0xffe0b0, 2.4);
    key.position.set(2.2, 4.2, 1.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 1, far: 10 });
    key.shadow.bias = -0.0008;
    key.shadow.radius = 4;
    sc.add(key);
    const rim = new THREE.DirectionalLight(0xff8a5a, 0.8);
    rim.position.set(-3, 1.5, -2.5);
    sc.add(rim);

    this.root = new THREE.Group();
    this.pizza = new THREE.Group();
    this.ring = new THREE.Group();
    this.root.add(this.pizza, this.ring);
    this.tiltGroup = new THREE.Group(); // inclina tutto (tagliere compreso) senza disturbare la rotazione
    this.tiltGroup.add(this.root);
    sc.add(this.tiltGroup);
    if (this.o.board) this.root.add(this.makeBoard());
    else { // ombra morbida a terra, così la pizza non "galleggia"
      const sh = new THREE.Mesh(flat(new THREE.PlaneGeometry(6, 6)), new THREE.ShadowMaterial({ opacity: 0.22 }));
      sh.position.y = -0.002;
      sh.receiveShadow = true;
      this.root.add(sh);
    }

    this.groups = new Map();
    this.dying = [];
    this.layers = {};
    this.emph = { key: null };
    this.explode = { v: 0, t: 0 };
    this.tilt = { x: 0, y: 0, tx: 0, ty: 0 };
    this.dummy = new THREE.Object3D();
    this.clock = new THREE.Clock();
    this.visible = true;

    if (this.o.interactive) {
      const c = (this.controls = new OrbitControls(this.camera, canvas));
      Object.assign(c, { enableDamping: true, enableZoom: false, enablePan: false, minPolarAngle: 0.25, maxPolarAngle: 1.3, autoRotate: !this.o.reduced, autoRotateSpeed: 1.1 });
      c.addEventListener('start', () => (c.autoRotate = false));
      c.addEventListener('end', () => setTimeout(() => (c.autoRotate = !this.o.reduced), 2500));
    }

    new IntersectionObserver(([e]) => (this.visible = e.isIntersecting)).observe(canvas);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement);
    this.resize();
    // un errore in un frame non deve fermare il ciclo di rendering
    r.setAnimationLoop(() => {
      try { this.tick(); } catch (e) { if (!this.err) console.error('[pizza3d]', e); this.err = e; }
    });
  }

  makeBoard() {
    const g = new THREE.Group();
    const top = mat({ map: T.wood(), roughness: 0.7 });
    const side = mat({ color: '#7a4f25', roughness: 0.8 });
    const b = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.05, 96), [side, top, side]);
    b.position.y = -0.03;
    b.receiveShadow = true;
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 1.1), side);
    h.position.set(0, -0.03, 1.7);
    h.receiveShadow = true;
    g.add(b, h);
    return g;
  }

  resize() {
    const p = this.canvas.parentElement;
    const w = p.clientWidth, h = p.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // allontana la camera su schermi stretti così la pizza (Ø 2.5 con il tagliere) resta intera
    const a = w / h, base = this.o.dist;
    this.baseLen = a < 1 ? base / a ** 0.9 : base;
    this.camera.position.setLength(this.baseLen);
    this.camera.updateProjectionMatrix();
  }

  setTilt(x, y) { this.tilt.tx = x; this.tilt.ty = y; }

  highlight(key) { this.emph.key = key; }

  // ---- base & layers
  makeBase(calzone) {
    let mesh;
    if (calzone) {
      // mezzaluna: la cupola viene "piegata" a metà (angolo θ -> θ/2) e si chiude sul bordo dritto
      const geo = cached('calzone', () => {
        const g = new THREE.SphereGeometry(1, 96, 40, 0, TAU, 0, Math.PI / 2);
        const p = g.attributes.position, uv = g.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          const r = Math.hypot(x, z), th = Math.atan2(z, x);
          const a = (th < 0 ? th + TAU : th) / 2 + (uv.getX(i) > 0.999 ? 0 : 0); // 0..π
          const nx = Math.cos(a) * r, nz = Math.sin(a) * r;
          const edge = Math.min(1, nz / 0.32) ** 0.55; // si abbassa verso il bordo chiuso
          const crimp = 1 + 0.03 * Math.sin(a * 22) * (r > 0.92 ? 1 : 0);
          p.setXYZ(i, nx * 0.98 * crimp, y * 0.42 * edge, (nz - 0.42) * crimp);
          uv.setXY(i, nx * 0.5 + 0.5, nz * 0.9 + 0.05);
        }
        g.computeVertexNormals();
        return g;
      });
      mesh = new THREE.Mesh(geo, M('calzM', () => mat({ map: T.dough(), color: '#e9b26c', roughness: 0.7 })));
    } else {
      const geo = cached('crust', () => {
        // profilo del cornicione più morbido (curva campionata) + bolle d'aria in rilievo
        // cornicione alto e tondo, "a ciambella", come nel riferimento illustrato
        const curve = new THREE.SplineCurve([[0.8, 0.04], [0.83, 0.058], [0.86, 0.105], [0.9, 0.148], [0.95, 0.16], [0.995, 0.138], [1.025, 0.09], [1.02, 0.04], [0.99, 0.01], [0.94, 0.0]].map(([x, y]) => new THREE.Vector2(x, y)));
        const prof = [new THREE.Vector2(0, 0.04), ...curve.getPoints(36), new THREE.Vector2(0.9, 0), new THREE.Vector2(0, 0)];
        const g = new THREE.LatheGeometry(prof, 220);
        const R = rng(4242), bubbles = Array.from({ length: 22 }, () => [R() * TAU, 0.05 + R() * 0.07, 0.004 + R() * 0.009]);
        const p = g.attributes.position, uv = g.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x);
          let k = 1 + 0.018 * Math.sin(a * 3 + 1.3) + 0.01 * Math.sin(a * 7 + 0.4);
          let lift = 0;
          if (r > 0.84 && y > 0.02) { // solo il bordo alto si gonfia
            const rim = smooth(0.84, 0.93, r) * smooth(0.02, 0.07, y);
            for (const [ba, bw, bh] of bubbles) {
              let da = Math.abs(a - ba); da = Math.min(da, TAU - da);
              if (da < bw) lift += bh * Math.cos((da / bw) * Math.PI * 0.5) ** 2;
            }
            lift = Math.min(lift, 0.016) * rim;
            lift += rim * 0.0015 * Math.sin(a * 23 + Math.sin(a * 9) * 3);
          }
          k += lift * 0.3;
          p.setXYZ(i, x * k, y + lift, z * k);
          uv.setXY(i, x * 0.5 + 0.5, z * 0.5 + 0.5);
        }
        g.computeVertexNormals();
        return g;
      });
      const map = T.dough();
      // niente bumpMap né sheen sull'impasto: sulle GPU dei telefoni, su superfici grandi e piatte,
      // il calcolo del rilievo va in errore (NaN) e il cornicione diventava NERO. Il rilievo lo danno già le bolle 3D.
      mesh = new THREE.Mesh(geo, M('crustM3', () => new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0 })));
    }
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.kind = calzone ? 'calzone' : 'pizza';
    return mesh;
  }

  makeLayer(kind, dense) {
    let geo, m;
    if (kind === 'sauce') {
      geo = cached('sauceDisc', () => { const g = disc('sauceD', 0.81, 0.024, 128).clone(); g.translate(0, 0.012, 0); return g; });
      const map = T.sauce();
      m = M('sauceM2', () => mat({ map, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.35 }));
    } else {
      // pozze di mozzarella in rilievo: griglia fitta sollevata dove il campo supera la soglia
      geo = cached('cheeseGeo' + dense, () => {
        const g = flat(new THREE.PlaneGeometry(1.6, 1.6, 150, 150));
        const { f, tau } = cheeseField(dense), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const v = f(p.getX(i), p.getZ(i));
          p.setY(i, v < tau ? -0.004 : 0.003 + smooth(tau, tau + 0.7, v) * 0.018);
        }
        g.computeVertexNormals();
        return g;
      });
      const map = T.cheese(dense);
      m = M('cheeseM' + dense, () => mat({ map, alphaTest: 0.5, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.25, sheenColor: new THREE.Color('#fff4dc') }));
    }
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    mesh.userData.baseY = kind === 'sauce' ? 0.03 : 0.044;
    mesh.position.y = mesh.userData.baseY;
    mesh.receiveShadow = true;
    mesh.userData.layer = kind;
    return mesh;
  }

  animIn(obj, delay, mode = 'xz') { obj.userData.anim = { state: 'in', t0: this.clock.elapsedTime, delay, mode }; obj.scale.setScalar(0.001); }
  animOut(obj) { obj.userData.anim = { state: 'out', t0: this.clock.elapsedTime, delay: 0, mode: obj.userData.anim?.mode || 'xyz' }; }

  setLayer(name, want, makeKey, make, delay) {
    const cur = this.layers[name];
    if (cur && cur.userData.key === makeKey && want) return;
    if (cur) { this.animOut(cur); this.layers[name] = null; }
    if (want) {
      const m = make();
      m.userData.key = makeKey;
      this.pizza.add(m);
      this.animIn(m, delay, 'xz');
      this.layers[name] = m;
    }
  }

  // ---- pizza
  setPizza(p, { intro = false } = {}) {
    if (this.current === p.id) return;
    this.current = p.id;
    const calzone = p.shape === 'calzone';
    const slow = this.o.reduced ? 0 : intro ? 1.7 : 1;
    const tops = p.toppings;

    const kind = calzone ? 'calzone' : 'pizza';
    if (!this.base || this.base.userData.kind !== kind) {
      if (this.base) this.animOut(this.base);
      this.base = this.makeBase(calzone);
      this.pizza.add(this.base);
      this.animIn(this.base, 0.05 * slow, 'xyz');
    }
    if (calzone) this.explode.t = 0; // il calzone è chiuso: niente strati
    const sauce = !calzone && tops.includes('pomodoro');
    // sulle rosse la mozzarella è a fette tonde (come nel poster); sulle bianche è un velo fuso + qualche fetta
    const cheese = !calzone && tops.includes('mozzarella') && !tops.includes('pomodoro');
    const dense = !tops.includes('pomodoro') ? 1 : 0;
    this.setLayer('sauce', sauce, 'sauce', () => this.makeLayer('sauce'), 0.25 * slow);
    this.setLayer('cheese', cheese, 'cheese' + dense, () => this.makeLayer('cheese', dense), 0.45 * slow);

    const keys = tops.filter((k) => ING[k] && (calzone || !ING[k].ringOnly));
    const extra = keys.filter((k) => k !== 'mozzarella').length;
    const factor = extra <= 2 ? 1 : extra === 3 ? 0.8 : extra === 4 ? 0.68 : 0.56;
    const sig = (k, i) => [k, calzone ? 'ring' : 'top', p.layout === 'quarters' ? `q${i}/${keys.length}` : '', calzone ? '' : factor, k === 'mozzarella' ? dense : ''].join('|');

    const wanted = new Map(keys.map((k, i) => [sig(k, i), { k, i }]));
    for (const [s, g] of this.groups) {
      if (!wanted.has(s)) { this.removeGroup(g); this.groups.delete(s); }
    }
    let gi = 0;
    for (const [s, { k, i }] of wanted) {
      if (this.groups.has(s)) continue;
      const g = this.buildGroup(k, {
        calzone, factor: k === 'mozzarella' ? (dense ? 0.4 : 1) * Math.max(factor, 0.75) : factor, index: i, total: keys.length, quarters: p.layout === 'quarters',
        delay: (0.65 + gi * 0.16) * slow, slow,
      });
      this.groups.set(s, g);
      gi++;
    }
  }

  buildGroup(key, o) {
    const spec = ING[key];
    const R = rng(hash(key + (o.quarters ? 'q' + o.index : '')));
    const pts = [];
    if (o.calzone) {
      const n = Math.min(spec.count || 1, 5);
      const base = (o.index / o.total) * TAU;
      for (let i = 0; i < n; i++) pts.push([Math.cos(base + (i - (n - 1) / 2) * 0.2) * 0.98, Math.sin(base + (i - (n - 1) / 2) * 0.2) * 0.98]);
    } else if (spec.fixed) {
      pts.push(...spec.fixed);
    } else {
      const n = Math.max(1, Math.round(spec.count * o.factor));
      const gap = spec.gap * (o.factor < 1 ? 0.9 : 1);
      const sectors = o.quarters ? [0, 1, 2, 3].filter((s) => s % o.total === o.index % o.total) : null;
      for (let tries = 0; pts.length < n && tries < n * 60; tries++) {
        const r = Math.sqrt(R()) * 0.72;
        let a = R() * TAU;
        if (sectors) { const s = sectors[Math.floor(R() * sectors.length)]; a = (s + 0.08 + R() * 0.84) * (TAU / 4); }
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (pts.every(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 > gap * gap)) pts.push([x, z]);
      }
    }
    const [smin, smax] = spec.scale || [0.82, 1.15];
    const items = pts.map(([x, z], i) => ({
      x, z, yaw: R() * TAU,
      tx: (R() - 0.5) * (spec.tilt || 0.08), tz: (R() - 0.5) * (spec.tilt || 0.08),
      s: smin + R() * (smax - smin),
      delay: o.delay + i * Math.min(0.035, 0.6 / pts.length) * (o.slow || 1),
      bob: R() * TAU,
    }));
    const parent = o.calzone ? this.ring : this.pizza;
    const parts = spec.parts.map((mk, pi) => {
      const [geo, m, yOff = 0] = mk();
      // frutti di mare: ogni parte prende un sottoinsieme dei punti
      const sub = spec.parts.length > 1 && !spec.fixed ? items.filter((_, i) => i % spec.parts.length === pi) : items;
      const mesh = new THREE.InstancedMesh(geo, m, Math.max(1, sub.length));
      mesh.count = sub.length;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      if (spec.colors) sub.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(spec.colors[i % spec.colors.length])));
      parent.add(mesh);
      return { mesh, items: sub, y: 0.056 + (spec.y || 0.01) + yOff };
    });
    const layer = spec.layer || (FINISH.has(key) ? 'finish' : 'top');
    const g = { key, layer, parts, state: 'in', t0: this.clock.elapsedTime, emph: 0, ring: o.calzone, settled: false };
    if (this.o.reduced) g.t0 -= 10;
    this.writeGroup(g, 0);
    return g;
  }

  // il gruppo esce dalla mappa e resta in "dying" finché non ha finito di volare via
  removeGroup(g) {
    g.state = 'out';
    g.t0 = this.clock.elapsedTime;
    g.settled = false;
    if (this.o.reduced) g.t0 -= 10;
    this.dying.push(g);
  }

  writeGroup(g, now) {
    const u = now - g.t0, d = this.dummy;
    let done = true;
    for (const part of g.parts) {
      part.items.forEach((it, i) => {
        let y = part.y, s = it.s, spin = 0, x = it.x, z = it.z;
        if (g.state === 'in') {
          const k = clamp01((u - it.delay) / 0.55);
          if (k < 1) done = false;
          const e = easeOutCubic(k);
          y += (1 - e) * 1.1;
          s *= k <= 0 ? 0.0001 : Math.min(1, k * 2.5);
          spin = (1 - e) * 2.4;
        } else {
          const k = clamp01((u - it.delay * 0.15) / 0.35);
          if (k < 1) done = false;
          y += easeOutCubic(k) * 0.7;
          s *= Math.max(0.0001, 1 - k);
        }
        y += this.layerOffset(g.layer);
        if (g.ring) { y = 0.62 + Math.sin(now * 1.6 + it.bob) * 0.04; spin += now * 0.6; done = false; }
        if (g.emph > 0.001) { y += g.emph * (0.07 + Math.sin(now * 5 + it.bob) * 0.015); s *= 1 + g.emph * 0.28; done = false; }
        d.position.set(x, y, z);
        d.rotation.set(it.tx, it.yaw + spin, it.tz);
        d.scale.setScalar(s);
        d.updateMatrix();
        part.mesh.setMatrixAt(i, d.matrix);
      });
      part.mesh.instanceMatrix.needsUpdate = true;
    }
    return done;
  }

  tickAnim(obj, now) {
    const a = obj.userData.anim;
    if (!a) return;
    const set = (v) => (a.mode === 'xz' ? obj.scale.set(v, 1, v) : obj.scale.setScalar(v));
    if (a.state === 'in') {
      const k = this.o.reduced ? 1 : clamp01((now - a.t0 - a.delay) / 0.6);
      set(Math.max(0.001, easeOutBack(k)));
      if (k >= 1) { set(1); obj.userData.anim = null; }
    } else {
      const k = this.o.reduced ? 1 : clamp01((now - a.t0) / 0.3);
      set(Math.max(0.001, 1 - easeOutCubic(k)));
      if (k >= 1) obj.removeFromParent();
    }
  }

  tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const now = this.clock.elapsedTime;
    if (!this.visible || document.hidden) return;

    if (this.controls) this.controls.update();
    else if (!this.o.reduced) this.root.rotation.y += dt * this.o.spin;
    const t = this.tilt, f = Math.min(1, dt * 4);
    t.x += (t.tx - t.x) * f; t.y += (t.ty - t.y) * f;
    this.tiltGroup.rotation.x = t.x;
    this.tiltGroup.rotation.z = t.y;
    if (!this.o.reduced) this.ring.rotation.y += dt * 0.35;

    [...this.pizza.children].forEach((o) => this.tickAnim(o, now));
    this.tickExplode(dt);

    for (const [s, g] of this.groups) {
      const target = this.emph.key === g.key || (this.emph.key === 'mozzarella' && g.key === 'mozzarella') ? 1 : 0;
      const prev = g.emph;
      g.emph += (target - g.emph) * Math.min(1, dt * 9);
      if (Math.abs(g.emph - prev) > 1e-4) g.settled = false;
      if (!g.settled) g.settled = this.writeGroup(g, now) && g.emph < 0.001;
    }
    this.cleanup(now);

    for (const name of ['sauce', 'cheese']) {
      const l = this.layers[name];
      if (!l) continue;
      const on = (name === 'sauce' && this.emph.key === 'pomodoro') || (name === 'cheese' && this.emph.key === 'mozzarella');
      l.userData.lift = (l.userData.lift || 0) + ((on ? 1 : 0) - (l.userData.lift || 0)) * Math.min(1, dt * 9);
      l.position.y = l.userData.baseY + l.userData.lift * 0.05 + this.layerOffset(name);
    }
    this.renderer.render(this.scene, this.camera);
  }

  // ---- vista scomposta in strati
  layerOffset(id) { return (STRATA_BY_ID[id]?.off || 0) * this.explode.v; }

  setExplode(on) { this.explode.t = on && this.base?.userData.kind === 'pizza' ? 1 : 0; }

  get exploded() { return this.explode.t > 0.5; }

  presentStrata() {
    const has = new Set(['base']);
    if (this.o.board) has.add('board');
    if (this.layers.sauce) has.add('sauce');
    if (this.layers.cheese) has.add('cheese');
    for (const g of this.groups.values()) has.add(g.layer);
    return STRATA.filter((s) => has.has(s.id));
  }

  tickExplode(dt) {
    const e = this.explode, prev = e.v;
    e.v += (e.t - e.v) * Math.min(1, dt * (this.o.reduced ? 60 : 4.5));
    if (Math.abs(e.v - prev) > 1e-4) for (const g of this.groups.values()) g.settled = false;
    if (this.base) this.base.position.y = this.layerOffset('base');
    if (this.controls && this.baseLen) { // la camera sale e si allontana per far stare tutti gli strati (baseLen manca finché la pagina è nascosta)
      this.controls.target.set(0, 0.85 * e.v, 0);
      const sph = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
      // mentre si scompone la camera scende verso una vista laterale, così si vedono gli spazi tra gli strati
      if (Math.abs(e.t - e.v) > 0.01) sph.phi += ((e.t ? 1.18 : 0.88) - sph.phi) * Math.min(1, dt * 4);
      sph.radius = this.baseLen * (1 + (this.canvas.clientHeight < 340 ? 0.8 : 0.42) * e.v); // su telefono più indietro
      this.camera.position.setFromSpherical(sph).add(this.controls.target);
      this.camera.lookAt(this.controls.target);
    }
    this.updateLabels();
  }

  updateLabels() {
    const box = this.o.labels;
    if (!box) return;
    const v = this.explode.v;
    box.style.opacity = v < 0.05 ? 0 : String(Math.min(1, (v - 0.05) * 2));
    if (v < 0.05) return;
    const want = this.presentStrata();
    const ids = want.map((s) => s.id).join();
    if (box.dataset.ids !== ids) {
      box.dataset.ids = ids;
      box.innerHTML = want.map((s, i) => `<span class="strato" data-id="${s.id}"><b>${String(i + 1).padStart(2, '0')}</b> ${s.label}</span>`).join('');
    }
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize();
    const p = new THREE.Vector3();
    for (const el of box.children) {
      const s = STRATA_BY_ID[el.dataset.id];
      p.copy(right).multiplyScalar(w < 520 ? 0.9 : 1.12).setY((s.y ?? -0.03) + s.off * v).project(this.camera);
      const x = Math.min(((p.x + 1) / 2) * w, w - el.offsetWidth - 8); // l'etichetta resta dentro il riquadro
      el.style.transform = `translate(${x}px, ${((1 - p.y) / 2) * h}px) translateY(-50%)`;
    }
  }

  cleanup(now) {
    this.dying = this.dying.filter((g) => {
      if (g.settled || now - g.t0 > 1.2) { g.parts.forEach((p) => { p.mesh.removeFromParent(); p.mesh.dispose(); }); return false; }
      g.settled = this.writeGroup(g, now);
      return true;
    });
  }

  dispose() { this.renderer.setAnimationLoop(null); this.ro.disconnect(); this.renderer.dispose(); }
}

export const has3D = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
};
export const INGREDIENT_KEYS_3D = Object.keys(ING);
