/* Mama's Pizza – "3D a strati" con modelli veri.
   I modelli (media/strati3d/*.glb) sono costruiti in Blender (blender/modella.py):
   impasto e piatto al tornio, ingredienti in rilievo con spessore reale.
   Sopra ogni modello va la sua foto (media/strati/*.webp) generata con Google Flow.
   Non tocca js/sito.js: legge la pizza scelta dal DOM (#pc-chips, #pc-name,
   #pc-cat) e il bottone #explode-btn.  */
(function () {
'use strict';
const THREE = window.THREE;
if (!THREE) return;

const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------ cache di forme e foto
// Ogni strato e' in media/strati-js/<chiave>.js (forma da Blender + foto): script normali,
// cosi funziona anche aprendo index.html con doppio clic.
const texLoader = new THREE.TextureLoader();
const dataCache = new Map(), geoCache = new Map(), texCache = new Map();
const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
function data(key) {
  if (!dataCache.has(key)) {
    dataCache.set(key, new Promise((ok, ko) => {
      if (window.__S3 && window.__S3[key]) return ok(window.__S3[key]);
      const sc = document.createElement('script');
      sc.src = `media/strati-js/${key}.js`; sc.async = true;
      sc.onload = () => (window.__S3 && window.__S3[key] ? ok(window.__S3[key]) : ko(new Error(key)));
      sc.onerror = () => ko(new Error(key));
      document.head.appendChild(sc);
    }));
  }
  return dataCache.get(key);
}
// vaschetta di alluminio: rettangolo smussato con fondo, pareti inclinate e bordo arrotolato
function tray() {
  const N = 112, W = 1, D = 0.85, n = 7;
  const prof = [[0, 0], [0.4, 0], [0.68, 0], [0.72, 0.016], [0.8, 0.12], [0.88, 0.23], [0.95, 0.33], [0.985, 0.37], [1.005, 0.365], [1.02, 0.335]];
  const pos = [], uv = [], idx = [];
  const ring = [];
  for (let a = 0; a < N; a++) {
    const t = (a / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    ring.push([W * Math.sign(c) * Math.abs(c) ** (2 / n), D * Math.sign(s) * Math.abs(s) ** (2 / n)]);
  }
  prof.forEach(([k, y]) => ring.forEach(([x, z]) => {
    const ku = Math.min(k, 1);
    pos.push(x * k, y, z * k);
    uv.push((x * ku / W + 1) / 2, (z * ku / D + 1) / 2);
  }));
  for (let r = 0; r < prof.length - 1; r++) for (let a = 0; a < N; a++) {
    const i0 = r * N + a, i1 = r * N + ((a + 1) % N), j0 = i0 + N, j1 = i1 + N;
    idx.push(i0, j0, i1, i1, j0, j1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingBox();
  return g;
}
// piadina accartocciata: il disco si arrotola attorno all'asse X e lascia aperto sopra
function fold(src) {
  const g = src.clone(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = 0.4 * (1 + 0.12 * x);                      // un capo un po' piu aperto, come un cartoccio
    const th = THREE.MathUtils.clamp(z / r, -2.9, 2.9);
    const w = 0.012 * Math.sin(x * 11 + z * 7) + 0.008 * Math.sin(x * 23 - z * 17); // pieghe
    const rr = r - y - w;
    p.setXYZ(i, x * (1 - 0.06 * Math.abs(th)), r - rr * Math.cos(th), rr * Math.sin(th));
  }
  p.needsUpdate = true;
  g.computeVertexNormals(); g.computeBoundingBox();
  return g;
}
// sugo: non e' un foglio unico. Disco fitto diviso in chiazze (celle di Voronoi):
// ogni triangolo va alla chiazza piu' vicina e porta con se' il centro della chiazza
// (aCell), cosi lo shader puo' muovere ogni chiazza di liquido per conto suo.
const SAUCE_SITES = (() => {
  const out = [[0.05, -0.04]];
  let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  [[5, 0.42], [9, 0.8]].forEach(([n, r], k) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 0.4 + (rnd() - 0.5) * 0.5, rr = r + (rnd() - 0.5) * 0.14;
      out.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
  });
  return out;
})();
function sauceDisc(R = 84, S = 210) {
  const P = [[0, 0.012, 0]];
  for (let r = 1; r <= R; r++) {
    const k = r / R, y = 0.012 * (1 - k * k * 0.6);
    for (let a = 0; a < S; a++) { const t = (a / S) * Math.PI * 2; P.push([Math.cos(t) * k, y, Math.sin(t) * k]); }
  }
  const tris = [];
  for (let a = 0; a < S; a++) tris.push([0, 1 + ((a + 1) % S), 1 + a]);
  for (let r = 1; r < R; r++) for (let a = 0; a < S; a++) {
    const i0 = 1 + (r - 1) * S + a, i1 = 1 + (r - 1) * S + ((a + 1) % S), j0 = i0 + S, j1 = i1 + S;
    tris.push([i0, i1, j0], [i1, j1, j0]);
  }
  const pos = [], uv = [], cell = [];
  tris.forEach((t) => {
    const cx = (P[t[0]][0] + P[t[1]][0] + P[t[2]][0]) / 3, cz = (P[t[0]][2] + P[t[1]][2] + P[t[2]][2]) / 3;
    let best = 0, bd = 9;
    SAUCE_SITES.forEach(([x, z], i) => { const d = (x - cx) ** 2 + (z - cz) ** 2; if (d < bd) { bd = d; best = i; } });
    const [sx, sz] = SAUCE_SITES[best];
    t.forEach((v) => { const [x, y, z] = P[v]; pos.push(x, y, z); uv.push((x + 1) / 2, (z + 1) / 2); cell.push(sx, sz, (best * 0.618034) % 1); });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 3));
  g.computeVertexNormals(); g.computeBoundingBox();
  return g;
}
// sugo a spirale: rete di filamenti e gocce costruita in Blender (tools/sugo-spirale-blender.py).
// p = posizioni, c = centro della goccia (x, z) + 1 se il vertice e' di una goccia; int16 / q
function spiralGeometry(key) {
  return data(key).then((d) => {
    const deq = (s) => { const q = new Int16Array(b64(s)), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = q[i] / d.q; return f; };
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(deq(d.p), 3));
    geo.setAttribute('aDrop', new THREE.BufferAttribute(deq(d.c), 3));
    geo.setIndex(new THREE.BufferAttribute(d.it === 32 ? new Uint32Array(b64(d.i)) : new Uint16Array(b64(d.i)), 1));
    geo.computeVertexNormals(); geo.computeBoundingBox();
    geo.userData.spiral = true;
    geo.userData.mask = spiralMask(geo);
    return geo;
  });
}
// La spirale vista dall'alto, disegnata una volta: R = dove c'e' un filamento,
// G = la stessa sfumata (vicino a un filamento). Il disco di sugo la usa per
// ritirarsi prima nei buchi e per ultimo sui filamenti, che intanto escono dal liquido.
function spiralMask(geo) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  const P = geo.attributes.position.array, D = geo.attributes.aDrop.array, I = geo.index.array;
  const px = (i) => ((P[i * 3] + 1) / 2) * N, pz = (i) => ((P[i * 3 + 2] + 1) / 2) * N;
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.fillStyle = '#fff'; g.beginPath();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], d = I[t + 2];
    if (D[a * 3 + 2] > 0.5) continue;               // le gocce no
    g.moveTo(px(a), pz(a)); g.lineTo(px(b), pz(b)); g.lineTo(px(d), pz(d)); g.closePath();
  }
  g.fill();
  const out = document.createElement('canvas'); out.width = out.height = N;
  const o = out.getContext('2d');
  o.filter = 'blur(14px)'; o.drawImage(c, 0, 0); o.filter = 'none';
  const blur = o.getImageData(0, 0, N, N), sharp = g.getImageData(0, 0, N, N);
  for (let i = 0; i < blur.data.length; i += 4) {
    blur.data[i + 1] = Math.min(255, blur.data[i] * 2.2);  // G: vicino a un filamento
    blur.data[i] = sharp.data[i];                         // R: sul filamento
    blur.data[i + 2] = 0; blur.data[i + 3] = 255;
  }
  o.putImageData(blur, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return t;
}
const NO_MASK = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1);
NO_MASK.needsUpdate = true;
function geometry(key) {
  if (key.startsWith('spirale:')) { if (!geoCache.has(key)) geoCache.set(key, spiralGeometry(key.slice(8)).catch(() => sauceDisc())); return geoCache.get(key); }
  if (key === 'proc:sugo') { if (!geoCache.has(key)) geoCache.set(key, Promise.resolve(sauceDisc())); return geoCache.get(key); }
  if (key === 'proc:vaschetta') { if (!geoCache.has(key)) geoCache.set(key, Promise.resolve(tray())); return geoCache.get(key); }
  if (key.startsWith('fold:')) { if (!geoCache.has(key)) geoCache.set(key, geometry(key.slice(5)).then(fold)); return geoCache.get(key); }
  if (!geoCache.has(key)) {
    geoCache.set(key, data(key).then((d) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b64(d.p)), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b64(d.u)), 2));
      geo.setIndex(new THREE.BufferAttribute(d.it === 32 ? new Uint32Array(b64(d.i)) : new Uint16Array(b64(d.i)), 1));
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      return geo;
    }));
  }
  return geoCache.get(key);
}
// la foto del sugo e' spalmata su un impasto che si intravede tra le spirali:
// quelle parti chiare/arancioni diventano trasparenti, resta solo il pomodoro
function noDough(im) {
  const w = im.naturalWidth, h = im.naturalHeight;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const src = g.getImageData(0, 0, w, h), px = src.data;
  const m = document.createElement('canvas'); m.width = w; m.height = h;
  const mg = m.getContext('2d', { willReadFrequently: true });
  const md = mg.createImageData(w, h);
  for (let i = 0; i < px.length; i += 4) {
    const d = Math.min(255, Math.max(0, ((px[i + 1] / (px[i] + 1) - 0.25) / 0.35) * 255));
    md.data[i] = md.data[i + 1] = md.data[i + 2] = d; md.data[i + 3] = 255;
  }
  mg.putImageData(md, 0, 0);
  const b = document.createElement('canvas'); b.width = w; b.height = h;
  const bg = b.getContext('2d', { willReadFrequently: true });
  bg.filter = `blur(${Math.round(w / 130)}px)`; bg.drawImage(m, 0, 0);
  const bd = bg.getImageData(0, 0, w, h).data;
  for (let i = 0; i < px.length; i += 4) {
    const v = (bd[i] / 255) * 0.35 + 0.25;                 // quanto "sa di impasto"
    const keep = Math.min(1, Math.max(0, (0.395 - v) / 0.03 + 0.5));
    px[i + 3] = px[i + 3] * keep;
  }
  g.putImageData(src, 0, 0);
  return c;
}
function texture(key, maxAniso, clean) {
  const ck = clean ? key + '|solo-sugo' : key;
  if (!texCache.has(ck)) {
    const t = new THREE.Texture();
    t.flipY = false; // UV dei glTF
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    data(key).then((d) => {
      const im = new Image();
      im.onload = () => { let out = im; if (clean) try { out = noDough(im); } catch (e) { /* resta la foto */ } t.image = out; t.needsUpdate = true; };
      im.src = d.img;
    });
    texCache.set(ck, t);
  }
  return texCache.get(ck);
}

// granito come il bancone del reel, disegnato al volo
function granite(size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#6f6a66'; g.fillRect(0, 0, size, size);
  const cols = ['#2b2826', '#3d3936', '#8c8782', '#a9a49e', '#c9c4bd', '#57514d', '#1c1a19', '#7a5a4a'];
  for (let i = 0; i < size * size / 9; i++) {
    g.fillStyle = cols[(Math.random() * cols.length) | 0];
    g.globalAlpha = 0.35 + Math.random() * 0.65;
    const r = Math.random() < 0.94 ? 0.5 + Math.random() * 1.1 : 1.5 + Math.random() * 2.2;
    g.beginPath(); g.arc(Math.random() * size, Math.random() * size, r, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4);
  return t;
}
function fade(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size / 2);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#ddd'); gr.addColorStop(0.85, '#444'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function hash(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 3600; return h / 10; }

// ------------------------------------------------------------ strati liquidi (il sugo)
// Il sugo e' liquido nello shader: tante chiazze separate (niente impasto sotto),
// che ondeggiano, galleggiano ognuna per conto suo quando la pizza e' scomposta e
// schizzano via dal punto toccato, poi tornano. Tutto in WebGL, niente video:
// gira insieme alla pizza, reagisce al clic e funziona con doppio clic.
const RIPPLES = 6;
const LIQUID_GLSL = `
uniform float uTime, uCalm, uPin, uSplit;
uniform vec4 uRip[${RIPPLES}];
float liqH(vec2 p) {
  float t = uTime;
  float h = 0.015 * sin(p.x * 4.3 + t * 1.25) * cos(p.y * 3.7 - t * 0.9)
          + 0.008 * sin((p.x + p.y) * 8.1 + t * 1.9)
          + 0.004 * sin(length(p - vec2(0.3, -0.2)) * 15.0 - t * 2.6);
  h *= uCalm;
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec4 r = uRip[i];
    float age = t - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > 4.0) continue;
    float d = length(p - r.xy), front = age * 0.75;
    float env = exp(-pow((d - front) / 0.22, 2.0)) * exp(-age * 1.1);
    h += r.w * 0.06 * sin((d - front) * 26.0) * env;            // anello che si allarga
    h -= r.w * 0.06 * exp(-d * d * 60.0) * exp(-age * 5.0);       // il dito che affonda
  }
  return h * mix(1.0, smoothstep(1.02, 0.7, length(p)), uPin);    // sulla base il bordo resta attaccato
}
// spostamento di una chiazza: si allontana dalle altre, galleggia, e scappa dal dito
vec3 blobOff(vec2 site, float s) {
  float t = uTime;
  vec2 dir = length(site) > 0.05 ? normalize(site) : vec2(0.0);
  vec3 o = vec3(0.0);
  o.xz = site * (0.1 + 0.06 * s) * uSplit + vec2(sin(t * 0.6 + s * 17.0), cos(t * 0.5 + s * 11.0)) * 0.025 * uSplit;
  o.y = uSplit * (0.09 + 0.04 * sin(t * 1.2 + s * 23.0) + s * 0.12);   // sempre sopra l'impasto
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec4 r = uRip[i];
    float age = t - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > 4.0) continue;
    vec2 v = site - r.xy; float dd = length(v);
    float k = r.w * exp(-age * 2.0) * sin(min(age * 4.0, 3.1416)) * exp(-dd * 1.8);
    o.xz += (dd > 0.001 ? v / dd : dir) * k * 0.2;
    o.y += k * 0.09;
  }
  return o;
}`;
function makeLiquid(mat, reduce) {
  const U = {
    uTime: { value: 0 }, uCalm: { value: 1 }, uPin: { value: 1 }, uSplit: { value: 0 },
    uRip: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) },
    uSites: { value: SAUCE_SITES.map(([x, z]) => new THREE.Vector2(x, z)) },
    uMorph: { value: 0 }, uMask: { value: NO_MASK },
  };
  const NS = SAUCE_SITES.length;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aCell;\nvarying vec2 vRest;\n' + LIQUID_GLSL)
      .replace('#include <beginnormal_vertex>', `
        vec2 lp = position.xz; float e = 0.01;
        float h0 = liqH(lp), hx = liqH(lp + vec2(e, 0.0)), hz = liqH(lp + vec2(0.0, e));
        vec3 objectNormal = normalize(vec3(-(hx - h0) / e, 1.0, -(hz - h0) / e));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`)
      .replace('#include <begin_vertex>', `
        vRest = lp;
        vec2 site = aCell.xy; float sd = aCell.z;
        vec2 loc = lp - site;
        // ogni chiazza tremola e gira piano come una goccia
        float an = 0.18 * sin(uTime * 0.8 + sd * 5.0) * uSplit;
        loc = mat2(cos(an), -sin(an), sin(an), cos(an)) * loc * (1.0 + 0.07 * sin(uTime * 2.1 + sd * 13.0) * uSplit);
        vec3 bo = blobOff(site, sd);
        vec3 transformed = vec3(site.x + loc.x + bo.x, position.y + h0 + bo.y, site.y + loc.y + bo.z);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uCalm, uSplit, uMorph;
        uniform sampler2D uMask;
        uniform vec2 uSites[${NS}];
        varying vec2 vRest;`)
      .replace('#include <map_fragment>', `
        vec2 fUv = vMapUv + uCalm * vec2(sin(vMapUv.y * 18.0 + uTime * 1.3), cos(vMapUv.x * 15.0 - uTime * 1.1)) * 0.0035;
        vec4 sampledDiffuseColor = texture2D(map, fUv);
        diffuseColor *= sampledDiffuseColor;
        // tra una chiazza e l'altra il sugo si stacca, con un bordo irregolare
        if (uSplit > 0.01) {
          float d1 = 9.0, d2 = 9.0;
          for (int i = 0; i < ${NS}; i++) { float d = distance(vRest, uSites[i]); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          float n = 0.5 + 0.25 * sin(vRest.x * 31.0 + vRest.y * 17.0) + 0.25 * sin(vRest.y * 43.0 - vRest.x * 23.0);
          float gap = uSplit * (0.012 + 0.03 * n);
          diffuseColor.a *= smoothstep(gap, gap + 0.012, (d2 - d1) * 0.5);
        }
        // verso la spirale: il sugo si ritira con un bordo che trema, prima lontano dai
        // filamenti, poi vicino, per ultimo sopra (dove la spirale sta gia' uscendo)
        if (uMorph > 0.001) {
          vec2 mk = texture2D(uMask, vRest * 0.5 + 0.5).rg;
          float near = mk.g * 0.7 + mk.r * 0.3;
          float wob = 0.05 * sin(vRest.x * 23.0 + uTime * 2.1) * sin(vRest.y * 19.0 - uTime * 1.7)
                    + 0.03 * sin(length(vRest) * 31.0 - uTime * 3.0);
          float front = uMorph * 1.15 - 0.06;
          diffuseColor.a *= smoothstep(front - 0.02, front + 0.06, near + wob);
          // sul bordo che si ritira il sugo si gonfia e luccica un attimo
          diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(0.12, 0.0, abs(near + wob - front)) * step(0.02, uMorph);
        }`);
  };
  mat.customProgramCacheKey = () => 'liquid-chiazze-morph';
  return {
    U, n: 0, off: new THREE.Vector3(), vel: new THREE.Vector3(),
    tilt: new THREE.Vector2(), tiltV: new THREE.Vector2(),
    tick(t, dt) {
      U.uTime.value = reduce ? 0 : t;
      // tutto lo strato e' "attaccato" a una molla: dopo la spinta torna al suo posto, ondeggiando
      const k = 38, c = 3.2;
      this.vel.addScaledVector(this.off, -k * dt).multiplyScalar(Math.exp(-c * dt)); this.off.addScaledVector(this.vel, dt);
      this.tiltV.addScaledVector(this.tilt, -k * 0.7 * dt).multiplyScalar(Math.exp(-c * dt)); this.tilt.addScaledVector(this.tiltV, dt);
    },
    poke(x, z, t, power = 1) {
      U.uRip.value[this.n++ % RIPPLES].set(x, z, t, power);
      if (reduce) return;
      this.vel.y -= 0.35 * power;
      this.tiltV.x += z * 1.6 * power; this.tiltV.y -= x * 1.6 * power;
    },
  };
}

// ------------------------------------------------------------ sugo a spirale
// Composta: la rete di sugo e' stesa sull'impasto, le gocce non si vedono.
// Scomposta: la spirale si stacca, gira su se stessa e si allarga, i giri ondeggiano
// e le gocce escono attorno come nel liquido lanciato. Al tocco si increspa.
const SPIRAL_GLSL = `
attribute vec3 aDrop;
varying vec2 vRestS;
uniform float uTime, uCalm, uSplit, uSpin;
uniform vec4 uRip[${RIPPLES}];
vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float ripH(vec2 p) {
  float h = 0.0;
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec4 r = uRip[i]; float age = uTime - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > 4.0) continue;
    float d = length(p - r.xy), front = age * 0.75;
    h += r.w * 0.05 * sin((d - front) * 26.0) * exp(-pow((d - front) / 0.22, 2.0)) * exp(-age * 1.1);
    h -= r.w * 0.05 * exp(-d * d * 60.0) * exp(-age * 5.0);
  }
  return h;
}`;
function makeSpiral(mat, reduce) {
  const U = {
    uTime: { value: 0 }, uCalm: { value: 1 }, uPin: { value: 1 }, uSplit: { value: 0 }, uSpin: { value: 0 }, uPhoto: { value: NO_MASK },
    uRip: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + SPIRAL_GLSL)
      .replace('#include <beginnormal_vertex>', `
        float isDrop = aDrop.z;
        vec2 q = mix(position.xz, aDrop.xy, step(0.5, isDrop));
        float r = length(q);
        vRestS = position.xz;
        // prima esce dal sugo (rise), poi si muove (mv): niente scatti a meta'
        float rise = smoothstep(0.04, 0.55, uSplit);
        float mv = smoothstep(0.3, 1.0, uSplit);
        // tutta la spirale gira; i giri interni ondeggiano un po' piu' degli esterni
        float ang = uSpin + mv * 0.28 * sin(uTime * 0.45 + r * 2.0) * (1.0 - 0.7 * r);
        float grow = 1.0 + mv * (0.1 + 0.035 * sin(uTime * 0.8 + r * 5.0));
        float lift = mv * (0.045 * sin(r * 7.0 - uTime * 1.3) + 0.03 * sin(atan(q.y, q.x) * 3.0 + uTime * 0.9));
        vec3 objectNormal = vec3(normal);
        objectNormal.xz = rot2(objectNormal.xz, ang);
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`)
      .replace('#include <begin_vertex>', `
        vec3 transformed;
        if (isDrop > 0.5) {
          // le gocce nascono dalla rete e volano fuori, ognuna col suo ritmo
          float sd = fract(sin(dot(aDrop.xy, vec2(12.9898, 78.233))) * 43758.5453);
          vec2 cd = rot2(aDrop.xy, ang) * (grow + mv * (0.12 + 0.14 * sd) * smoothstep(0.35, 1.2, r));
          vec3 loc = position - vec3(aDrop.x, 0.0, aDrop.y);
          loc.xz = rot2(loc.xz, ang);
          float k = smoothstep(0.4 + 0.2 * sd, 0.85 + 0.1 * sd, uSplit) * (1.0 + 0.08 * sin(uTime * 2.3 + sd * 30.0));
          transformed = vec3(cd.x, lift + mv * (0.04 + 0.09 * sd + 0.025 * sin(uTime * 1.4 + sd * 20.0)), cd.y) + loc * k;
        } else {
          vec2 q2 = rot2(q, ang) * grow;
          // schiacciata sotto la superficie del sugo, poi si gonfia fuori
          float y = mix(0.0, position.y, rise) + 0.012 * rise * (1.0 - mv);
          transformed = vec3(q2.x, y + lift + ripH(q) * rise, q2.y);
        }`);
  };
  mat.onBeforeCompile = ((vert) => (sh) => {
    vert(sh);
    sh.uniforms.uPhoto = U.uPhoto;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSplit;\nuniform sampler2D uPhoto;\nvarying vec2 vRestS;')
      .replace('#include <map_fragment>', `
        // appena uscita ha i colori della foto del sugo, poi diventa liquido lucido
        vec4 ph = texture2D(uPhoto, vRestS * 0.5 + 0.5);
        float dough = smoothstep(0.42, 0.66, ph.g / (ph.r + 0.001));
        ph.rgb = mix(ph.rgb, vec3(0.3, 0.012, 0.006), dough * 0.9);
        diffuseColor.rgb = mix(ph.rgb, diffuseColor.rgb, smoothstep(0.35, 0.9, uSplit));`);
  })(mat.onBeforeCompile);
  mat.customProgramCacheKey = () => 'sugo-spirale-morph';
  return {
    U, n: 0, off: new THREE.Vector3(), vel: new THREE.Vector3(), tilt: new THREE.Vector2(), tiltV: new THREE.Vector2(),
    tick(t, dt) {
      U.uTime.value = reduce ? 0 : t;
      if (!reduce) U.uSpin.value += dt * 0.32 * THREE.MathUtils.smoothstep(U.uSplit.value, 0.3, 1);   // gira solo quando vola
      const k = 38, c = 3.2;
      this.vel.addScaledVector(this.off, -k * dt).multiplyScalar(Math.exp(-c * dt)); this.off.addScaledVector(this.vel, dt);
      this.tiltV.addScaledVector(this.tilt, -k * 0.7 * dt).multiplyScalar(Math.exp(-c * dt)); this.tilt.addScaledVector(this.tiltV, dt);
    },
    poke(x, z, t, power = 1) {
      // il punto toccato riportato nella spirale ferma (che nel frattempo ha girato)
      const a = -U.uSpin.value, c = Math.cos(a), s = Math.sin(a);
      U.uRip.value[this.n++ % RIPPLES].set(c * x - s * z, s * x + c * z, reduce ? 0 : t, power);
      if (reduce) return;
      this.vel.y -= 0.35 * power;
      this.tiltV.x += z * 1.6 * power; this.tiltV.y -= x * 1.6 * power;
    },
  };
}

// ------------------------------------------------------------ scena generica
class Stage3D {
  constructor(host, o = {}) {
    this.o = { gap: 0.3, phi: 52, dist: 6.2, fov: 30, target: 0.15, labels: true, ...o };
    this.host = host;
    host.classList.add('s3');
    host.innerHTML = '<canvas class="s3-canvas"></canvas><div class="s3-labels" aria-hidden="true"></div>';
    this.canvas = $('canvas', host);
    this.labelsBox = $('.s3-labels', host);
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.localClippingEnabled = true;
    this.aniso = r.capabilities.getMaxAnisotropy();

    const s = (this.scene = new THREE.Scene());
    this.cam = new THREE.PerspectiveCamera(this.o.fov, 1, 0.1, 60);
    s.add(new THREE.HemisphereLight(0xfff1dc, 0x3a2a22, 1.15));
    const key = new THREE.DirectionalLight(0xffe2bc, 2.6);
    key.position.set(-3.2, 6, 2.6); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 1, far: 16 });
    s.add(key);
    const rim = new THREE.DirectionalLight(0xff9a5a, 1.1); rim.position.set(3.5, 2.2, -3.5); s.add(rim); // la luce del forno
    // bancone in granito che sfuma nel buio
    const ground = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64),
      new THREE.MeshStandardMaterial({ map: granite(), roughness: 0.42, metalness: 0.05, alphaMap: fade(), transparent: true }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.001; ground.receiveShadow = true;
    s.add(ground);

    this.group = new THREE.Group(); s.add(this.group);
    this.layers = []; this.exploded = false; this.ex = 0; this.hl = null;
    this.theta = -0.5; this.phi = THREE.MathUtils.degToRad(this.o.phi); this.vel = reduced ? 0 : 0.0016;
    this.token = 0;
    this.drag();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.loop();
  }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.fit = Math.max(1, 1.15 / this.cam.aspect); // sui telefoni stretti allontano la camera
  }
  async set(defs) {
    const tk = ++this.token;
    const geos = await Promise.all(defs.map((d) => geometry(d.geo || d.key).catch(() => null)));
    const spirals = await Promise.all(defs.map((d) => (d.spiral ? geometry(d.spiral).catch(() => null) : null)));
    if (tk !== this.token) return;
    this.layers.forEach((L) => { this.group.remove(L.mesh); L.mesh.material.dispose(); L.sp?.mesh.material.dispose(); });
    this.labelsBox.innerHTML = '';
    let y = 0;
    this.layers = defs.map((d, i) => {
      const geo = geos[i];
      const opt = {
        map: texture(d.key, this.aniso, d.liquid), roughness: d.rough ?? 0.62, metalness: d.metal || 0,
        alphaTest: d.opaque ? 0 : 0.3, side: THREE.DoubleSide, transparent: false,
        clippingPlanes: d.clip || null,
      };
      const mat = d.liquid
        ? new THREE.MeshPhysicalMaterial({ ...opt, clearcoat: 1, clearcoatRoughness: 0.06, specularIntensity: 0.9 })
        : new THREE.MeshStandardMaterial(opt);
      const liquid = d.liquid ? makeLiquid(mat, reduced) : null;
      const mesh = new THREE.Mesh(geo || new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), mat);
      // il sugo scomposto: la spirale fatta in Blender sta dentro il disco e ne esce
      let sp = null;
      const sg = spirals[i];
      if (liquid && sg?.userData.spiral) {
        const smat = new THREE.MeshPhysicalMaterial({ color: 0xb3141a, emissive: 0x3a0303, roughness: d.rough ?? 0.28,
          clearcoat: 1, clearcoatRoughness: 0.06, specularIntensity: 0.9, side: THREE.DoubleSide });
        const S = makeSpiral(smat, reduced);
        S.U.uPhoto.value = texture(d.key, this.aniso, false);
        const smesh = new THREE.Mesh(sg, smat);
        smesh.frustumCulled = false; // in volo esce dal suo riquadro
        mesh.add(smesh);
        liquid.U.uMask.value = sg.userData.mask;
        sp = { ...S, mesh: smesh, m: 0 };
      }
      mesh.castShadow = !d.liquid; mesh.receiveShadow = true; // l'ombra non seguirebbe le onde
      mesh.scale.set(d.scale, d.scale * (d.sy || 1), d.scale * (d.sz || 1));
      mesh.rotation.y = THREE.MathUtils.degToRad(d.rot || 0);
      if (d.dx) mesh.position.x = d.dx;
      const top = geo ? geo.boundingBox.max.y * d.scale * (d.sy || 1) : 0.01;
      const L = { key: d.key, mesh, liquid, sp, rot0: mesh.rotation.y, dx0: mesh.position.x, base: y + (d.sink || 0), top, cur: 3 + i * 0.4, lab: null };
      y = L.base + Math.max(top * (d.stackK ?? 0.35), 0.004);
      if (d.after) y = L.base + d.after;
      if (this.o.labels && d.label) {
        L.lab = document.createElement('span');
        L.lab.className = 'strato s3-label';
        L.lab.innerHTML = `<b>${i + 1}</b> ${d.label}`;
        this.labelsBox.appendChild(L.lab);
      }
      if (reduced) L.cur = L.base;
      this.group.add(mesh);
      return L;
    });
    this.t0 = performance.now();
  }
  explode(on) { this.exploded = !!on; this.host.classList.toggle('is-exploded', this.exploded); }
  highlight(key) {
    this.hl = key;
    this.layers.forEach((L) => {
      const dim = key && L.key !== key;
      L.mesh.material.transparent = !!dim;
      L.mesh.material.opacity = dim ? 0.35 : 1;
      L.mesh.material.depthWrite = !dim;
      L.mesh.material.needsUpdate = true;
      if (L.sp) Object.assign(L.sp.mesh.material, { transparent: !!dim, opacity: dim ? 0.35 : 1, depthWrite: !dim, needsUpdate: true });
    });
  }
  // un tocco sulla pizza (anche sopra la mozzarella) increspa il sugo in quel punto
  poke(e) {
    const liq = this.layers.filter((L) => L.liquid && L.mesh.visible);
    if (!liq.length) return false;
    const r = this.canvas.getBoundingClientRect();
    const ray = (this.ray = this.ray || new THREE.Raycaster());
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.cam);
    const hits = ray.intersectObjects(this.layers.map((L) => L.mesh), false);
    if (!hits.length) return false;
    const t = performance.now() / 1000;
    liq.forEach((L) => {
      // il punto toccato portato nel piano del sugo
      const h = hits.find((x) => x.object === L.mesh) || hits[0];
      const p = L.mesh.worldToLocal(h.point.clone());
      if (Math.hypot(p.x, p.z) > 1.05) return;
      L.liquid.poke(p.x, p.z, t, h.object === L.mesh ? 1 : 0.7);
      L.sp?.poke(p.x, p.z, t, 0.8);
    });
    return true;
  }
  drag() {
    let x0 = null, y0 = 0, th0 = 0, ph0 = 0, lastX = 0, lastT = 0, moved = 0;
    const el = this.host;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      moved = 0; this.vel0 = this.vel;
      x0 = e.clientX; y0 = e.clientY; th0 = this.theta; ph0 = this.phi; this.vel = 0; lastX = e.clientX; lastT = performance.now();
      el.setPointerCapture(e.pointerId); el.classList.add('is-drag');
    });
    el.addEventListener('pointermove', (e) => {
      if (x0 === null) return;
      moved = Math.max(moved, Math.hypot(e.clientX - x0, e.clientY - y0));
      this.theta = th0 - (e.clientX - x0) * 0.008;
      this.phi = THREE.MathUtils.clamp(ph0 - (e.clientY - y0) * 0.006, 0.12, 1.42);
      const now = performance.now();
      if (now - lastT > 16) { this.vel = -(e.clientX - lastX) * 0.008 / ((now - lastT) / 16.7); lastX = e.clientX; lastT = now; }
    });
    const up = (e) => {
      if (x0 === null) return;
      x0 = null; el.classList.remove('is-drag');
      if (moved < 6 && e.type === 'pointerup' && this.poke(e)) { this.vel = this.vel0 || 0.0016; return; }
      if (reduced) this.vel = 0;
      else if (Math.abs(this.vel) < 0.002) this.vel = 0.0016;
      this.vel = THREE.MathUtils.clamp(this.vel, -0.08, 0.08);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  loop() {
    const v = new THREE.Vector3();
    const tick = () => {
      requestAnimationFrame(tick);
      if (this.host.offsetParent === null || document.hidden || !this.host.closest('.is-live, .kb-stage')) return;
      this.theta += this.vel;
      if (Math.abs(this.vel) > 0.0016) this.vel *= 0.965;
      this.ex += ((this.exploded ? 1 : 0) - this.ex) * (reduced ? 1 : 0.09);
      const n = this.layers.length, gap = this.o.gap * Math.min(1, 7 / Math.max(n - 1, 1));
      const now = performance.now() / 1000, step = Math.min(now - (this.tPrev || now), 0.05); this.tPrev = now;
      const dt = now - (this.t0 || 0) / 1000;
      this.layers.forEach((L, i) => {
        const goal = L.base + i * gap * this.ex + (this.hl === L.key ? 0.16 : 0);
        const ready = dt > i * 0.07;
        if (ready) L.cur += (goal - L.cur) * (reduced ? 1 : 0.14);
        L.mesh.position.y = L.cur;
        L.mesh.visible = ready || reduced;
        const Q = L.liquid;
        if (Q) {
          Q.tick(now, step);
          // scomposta: il sugo galleggia nell'aria e ondeggia; composta resta sulla base
          const f = reduced ? 0 : this.ex;
          if (L.sp) {
            // il cambio di forma va piu' piano dello stacco degli strati, cosi si vede tutto
            const sp = L.sp, goal = this.exploded ? 1 : 0;
            sp.m = reduced ? goal : sp.m + (goal - sp.m) * (1 - Math.exp(-step * 1.5));
            Q.U.uCalm.value = 0.6 + 0.9 * f * (1 - sp.m); Q.U.uPin.value = 1; Q.U.uSplit.value = 0; Q.U.uMorph.value = sp.m;
            sp.tick(now, step); sp.U.uSplit.value = sp.m;
            L.mesh.material.visible = sp.m < 0.995;     // il disco e' sparito del tutto
            sp.mesh.visible = sp.m > 0.002;
          } else { Q.U.uCalm.value = 0.6 + 0.9 * f; Q.U.uPin.value = 1 - f; Q.U.uSplit.value = f; }
          L.mesh.position.x = L.dx0 + Q.off.x * f;
          L.mesh.position.z = Q.off.z * f;
          L.mesh.position.y += (0.06 + Math.sin(now * 1.3) * 0.03 + Q.off.y * 0.6) * f + Math.min(Q.off.y, 0) * 0.05 * (1 - f);
          L.mesh.rotation.x = (Math.sin(now * 0.9) * 0.035 + Q.tilt.x * 0.25) * f;
          L.mesh.rotation.z = (Math.cos(now * 1.1) * 0.03 + Q.tilt.y * 0.25) * f;
        }
      });
      const lift = (n - 1) * gap * this.ex;
      const tgt = this.o.target + lift * 0.45;
      const d = this.o.dist * this.fit + lift * 0.9;
      this.cam.position.set(Math.sin(this.theta) * Math.sin(this.phi) * d, tgt + Math.cos(this.phi) * d, Math.cos(this.theta) * Math.sin(this.phi) * d);
      this.cam.lookAt(0, tgt, 0);
      this.renderer.render(this.scene, this.cam);
      if (this.ex > 0.05 && this.o.labels) this.placeLabels(v);
    };
    requestAnimationFrame(tick);
  }
  placeLabels(v) {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const right = new THREE.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 0);
    let prev = Infinity;
    this.layers.forEach((L) => {
      if (!L.lab) return;
      const r = L.mesh.scale.x * 0.92;
      v.set(right.x * r, L.mesh.position.y + L.top * 0.5, right.z * r).project(this.cam);
      const lh = L.lab.offsetHeight || 22;
      let x = (v.x * 0.5 + 0.5) * w + 10, y = (-v.y * 0.5 + 0.5) * h - lh / 2;
      y = Math.min(y, prev - lh - 3); prev = y;
      x = Math.min(x, w - L.lab.offsetWidth - 10);
      L.lab.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    });
  }
}

// ------------------------------------------------------------ pizza del menu
const CHEESE = new Set(['mozzarella', 'bufala']);
const FINISH = new Set(['crudo', 'salameDolce', 'pancetta', 'speck', 'bresaola', 'bufala', 'basilico', 'rucola', 'origano']);
const BOARD = { key: 'tavola', label: 'Pala in legno', scale: 1.5, dx: 0.32, rough: 0.75, stackK: 1, after: 0.09 };

function wedge(a0, a1) {
  // due piani verticali: resta solo lo spicchio tra a0 e a1 (gradi)
  const n = (a) => new THREE.Vector3(Math.cos(THREE.MathUtils.degToRad(a)), 0, -Math.sin(THREE.MathUtils.degToRad(a)));
  const p1 = new THREE.Plane(n(a0 + 90), 0), p2 = new THREE.Plane(n(a1 - 90), 0);
  return [p1, p2];
}

// Ingredienti singoli (un uovo al centro): piccoli, non coprono la pizza.
const SMALL = { uovo: 0.34 };
function pizzaLayers(toppings, name, isCalzone, labels) {
  const lab = (k) => labels[k] || k;
  if (isCalzone) return [BOARD, { key: 'calzone', label: 'Calzone chiuso', scale: 1.0, rot: -12, rough: 0.7 }];
  const L = [BOARD, { key: 'base', label: 'Impasto', scale: 1.08, rough: 0.78, stackK: 0.3, opaque: true }];
  if (toppings.includes('pomodoro')) L.push({ key: 'pomodoro', geo: 'proc:sugo', spiral: 'spirale:pomodoro-spirale', liquid: true, label: lab('pomodoro'), scale: 0.86, rough: 0.28, stackK: 0.6 });
  const top = toppings.filter((k) => k !== 'pomodoro');
  const cheese = top.filter((k) => CHEESE.has(k) && !(k === 'bufala' && top.includes('mozzarella')));
  const rest = top.filter((k) => !cheese.includes(k) && !FINISH.has(k));
  const fin = top.filter((k) => !cheese.includes(k) && FINISH.has(k));
  const quarters = /quattro stagioni/i.test(name);
  cheese.forEach((k) => L.push({ key: k, label: lab(k), scale: 0.82, rot: hash(k), rough: 0.45, stackK: 0.25 }));
  rest.forEach((k, i) => {
    const d = { key: k, label: lab(k), scale: SMALL[k] || 0.8, rot: hash(k + name), rough: 0.55, stackK: SMALL[k] ? 0.12 : 0.2 };
    if (quarters) { d.rot = 0; d.clip = wedge(i * 120, i * 120 + 120); }
    L.push(d);
  });
  fin.forEach((k) => L.push({ key: k, label: lab(k), scale: 0.8, rot: hash(k + name), rough: 0.55, stackK: 0.2 }));
  return L;
}

function initMenu() {
  const stage = $('#menu-stage'), chips = $('#pc-chips'), btn = $('#explode-btn');
  if (!stage || !chips) return;
  const host = document.createElement('div');
  host.className = 'strati-3d';
  host.setAttribute('aria-hidden', 'true');
  stage.insertBefore(host, $('#menu-photo', stage));
  stage.classList.add('has-strati-3d');
  let S = null, last = '';
  const live = () => stage.classList.toggle('is-live', !stage.classList.contains('is-photo'));
  new MutationObserver(live).observe(stage, { attributes: true, attributeFilter: ['class'] });
  live();
  const labels = {};
  const sync = () => {
    const btns = chips.querySelectorAll('[data-ing]');
    const keys = [...btns].map((b) => b.dataset.ing);
    btns.forEach((b) => { labels[b.dataset.ing] = b.textContent.trim(); });
    const name = $('#pc-name')?.textContent || '';
    const calz = /calzone/i.test($('#pc-cat')?.textContent || '');
    const sig = name + '|' + keys.join(',');
    if (sig === last || !keys.length) return;
    last = sig;
    S = S || new Stage3D(host);
    S.set(pizzaLayers(keys, name, calz, labels));
    S.explode(btn?.getAttribute('aria-pressed') === 'true' && !calz);
  };
  new MutationObserver(sync).observe(chips, { childList: true });
  if (btn) new MutationObserver(() => S?.explode(btn.getAttribute('aria-pressed') === 'true' && !btn.disabled))
    .observe(btn, { attributes: true, attributeFilter: ['aria-pressed', 'disabled'] });
  const hl = (e) => { const b = e.target.closest?.('[data-ing]'); S?.highlight(b ? b.dataset.ing : null); };
  chips.addEventListener('mouseover', hl); chips.addEventListener('focusin', hl);
  chips.addEventListener('mouseleave', () => S?.highlight(null));
  chips.addEventListener('focusout', () => S?.highlight(null));
  sync();
}

// ------------------------------------------------------------ kebab
// pareti interne della vaschetta (scala 1.2): il ripieno prende la sua forma rettangolare
const BOX_CLIP = [[-1, 0, 0, 1.0], [1, 0, 0, 1.0], [0, 0, -1, 0.84], [0, 0, 1, 0.84]].map(([x, y, z, c]) => new THREE.Plane(new THREE.Vector3(x, y, z), c));
const KB_LABEL = {
  'kb-pane-sotto': 'Pane', 'kb-pane-sopra': 'Pane', 'kb-tortilla': 'Piadina', 'pp-sotto': 'PanPizza, sotto', 'pp-sopra': 'PanPizza, sopra', mozzarella: 'Mozzarella', cotto: 'Prosciutto cotto', 'kb-vaschetta': 'Vaschetta di alluminio',
  'kb-panozzo-sotto': 'Panozzo', 'kb-panozzo-sopra': 'Panozzo', 'kb-insalata': 'Insalata', 'kb-pomodori': 'Pomodori',
  'kb-cipolle': 'Cipolle', kebab: 'Carne kebab', 'kb-salse': 'Salsa piccante e yogurt', patatine: 'Patatine*',
};
// PanPizza farcito: pane di pizza (lo stesso impasto del panozzo) aperto, con cotto e mozzarella
function panpizzaLayers() {
  return [
    { key: 'kb-panozzo-sotto', label: KB_LABEL['pp-sotto'], scale: 1.0, rough: 0.7, stackK: 0.85 },
    { key: 'mozzarella', label: KB_LABEL.mozzarella, scale: 0.78, rot: 40, rough: 0.45, stackK: 0.45 },
    { key: 'cotto', label: KB_LABEL.cotto, scale: 0.76, rot: 120, rough: 0.55, stackK: 0.45 },
    { key: 'kb-panozzo-sopra', label: KB_LABEL['pp-sopra'], scale: 1.0, rough: 0.7, stackK: 0.85 },
  ];
}
function kebabLayers(id) {
  if (id === 'panpizza') return panpizzaLayers();
  const fries = /-p$/.test(id), base = id.replace(/-p$/, '');
  let sotto, sopra = null, bs = 0.9, sc = 0.72, wrap = false, box = false;
  if (base === 'kebab-panino') { sotto = 'kb-pane-sotto'; sopra = 'kb-pane-sopra'; }
  else if (base === 'panozzo') { sotto = 'kb-panozzo-sotto'; sopra = 'kb-panozzo-sopra'; bs = 1.0; sc = 0.78; }
  else if (base === 'kebab-tortillas') { sotto = 'kb-tortilla'; bs = 1.15; sc = 0.66; wrap = true; }
  else { sotto = 'kb-vaschetta'; bs = 1.2; sc = 0.64; box = true; }
  const keys = [sotto, 'kb-insalata', 'kb-pomodori', 'kb-cipolle', 'kebab'];
  if (fries) keys.push('patatine');
  keys.push('kb-salse');
  if (sopra) keys.push(sopra);
  return keys.map((k) => {
    const bread = k === sotto || k === sopra;
    const d = { key: k, label: KB_LABEL[k], scale: bread ? bs : sc, rot: bread ? 0 : hash(k + id), rough: 0.6, stackK: bread ? 0.85 : 0.45 };
    if (k === sotto && box) Object.assign(d, { geo: 'proc:vaschetta', rough: 0.38, metal: 0, opaque: true, after: 0.22 });
    if (k === sotto && wrap) Object.assign(d, { geo: 'fold:kb-tortilla', opaque: true, after: 0.05 });
    if (!bread && wrap) Object.assign(d, { rot: (hash(k) % 12) - 6, sz: 0.36, stackK: 0.4 }); // ripieno dentro il cartoccio
    if (!bread && box) Object.assign(d, { rot: 0, scale: 1.42, sz: 0.86, sy: 0.45, clip: BOX_CLIP, stackK: 0.35 }); // riempie la vaschetta
    if (box && k === 'kb-salse') Object.assign(d, { scale: 1.05, sz: 0.9 }); // le salse a filo sopra, la carne si vede
    return d;
  });
}
function initKebab() {
  const list = $('#kebab-list'), side = $('.kebab-side');
  if (!list || !side) return;
  const box = document.createElement('div');
  box.className = 'kb-stage';
  box.innerHTML = '<div class="kb-view"></div>' +
    '<p class="kb-title" aria-live="polite"></p>' +
    '<button class="btn btn--ghost explode-btn kb-explode" type="button" aria-pressed="false">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M6 12h12M8 17h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>' +
    '<span>Scomponi in strati</span></button>' +
    '<p class="stage-hint">Tocca un kebab · trascina per girarlo</p>';
  side.insertBefore(box, side.firstChild);
  let S = null;
  const btn = $('.kb-explode', box), title = $('.kb-title', box);
  let cur = '';
  const show = (li) => {
    const b = li?.querySelector('[data-extra]');
    if (!b || !/kebab|panozzo|panpizza/.test(b.dataset.extra) || b.dataset.extra === cur) return;
    cur = b.dataset.extra;
    side.parentNode.querySelectorAll('#kebab-list li, #extras-list li').forEach((x) => x.classList.toggle('is-sel', x === li));
    title.textContent = li.querySelector('.pl-name')?.textContent || '';
    S = S || new Stage3D($('.kb-view', box), { gap: 0.34, phi: 58, dist: 6.4, target: 0.3 });
    S.set(kebabLayers(cur));
    S.explode(btn.getAttribute('aria-pressed') === 'true');
  };
  btn.addEventListener('click', () => {
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    $('span', btn).textContent = on ? 'Ricomponi' : 'Scomponi in strati';
    S?.explode(on);
  });
  [list, $('#extras-list')].forEach((ul) => {
    if (!ul) return;
    ul.addEventListener('click', (e) => { if (!e.target.closest('[data-extra]')) show(e.target.closest('li')); });
    ul.addEventListener('mouseover', (e) => { const li = e.target.closest('li'); if (li && matchMedia('(hover: hover)').matches) show(li); });
  });
  // il riquadro parte solo quando arriva sullo schermo
  const first = () => { const li = list.querySelector('li'); if (li) { show(li); return true; } return false; };
  new IntersectionObserver((en, o) => {
    if (!en[0].isIntersecting) return;
    o.disconnect();
    if (!first()) new MutationObserver((m, mo) => { if (first()) mo.disconnect(); }).observe(list, { childList: true });
  }, { rootMargin: '200px' }).observe(box);
}

const start = () => { initMenu(); initKebab(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0));
else setTimeout(start, 0);
})();
