/* Mama's Pizza – "3D a strati" con foto vere (generate con Google Flow).
   Script indipendente: non tocca js/sito.js. Legge la pizza scelta dal DOM
   (#pc-chips, #pc-name, #pc-cat) e il bottone #explode-btn, e mostra gli strati
   fotografici (media/strati/*.webp) impilati in 3D con CSS.  */
(function () {
  'use strict';
  var DIR = 'media/strati/';
  var src = function (k) { return DIR + k + '.webp'; };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CHEESE = { mozzarella: 1, bufala: 1 };
  var FINISH = { crudo: 1, salameDolce: 1, pancetta: 1, speck: 1, bresaola: 1, bufala: 1, basilico: 1, rucola: 1, origano: 1 };
  var NAMES = { tavola: 'Pala in legno', base: 'Impasto', pomodoro: 'Pomodoro' };
  // la pala ha il manico a destra: sposto la foto perche il disco resti al centro
  var BOARD = { key: 'tavola', label: 'Pala in legno', scale: 1.22, rot: 0, dx: 10.6, thick: 16 };

  function hash(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 3600; return h / 10; }

  // ------------------------------------------------------------ stack generico
  function Stack(host, opts) {
    this.o = Object.assign({ tilt: 64, gap: 38, labels: true }, opts || {});
    this.host = host;
    host.classList.add('sf');
    host.innerHTML = '<div class="sf-scene"><div class="sf-stack"></div></div><div class="sf-labels" aria-hidden="true"></div>';
    this.stack = $('.sf-stack', host);
    this.labels = $('.sf-labels', host);
    this.tilt = this.o.tilt; this.rot = -18; this.vel = reduced ? 0 : 0.06; this.exploded = false; this.layers = [];
    this.drag(); this.loop();
  }
  Stack.prototype.set = function (layers) {
    // layers: [{key, label, scale, rot, clip}]
    var self = this;
    this.stack.innerHTML = '';
    this.labels.innerHTML = '';
    this.layers = layers.map(function (l, i) {
      var el = document.createElement('div');
      el.className = 'sf-layer';
      el.dataset.key = l.key;
      // spessore: copie della foto impilate sotto, sempre piu scure, cosi di lato si vede il bordo
      var th = l.thick == null ? 7 : l.thick, step = 1.6, nSl = Math.max(1, Math.round(th / step) + 1), img = null;
      for (var j = nSl - 1; j >= 0; j--) {
        var im = new Image();
        im.alt = ''; im.decoding = 'async'; im.src = src(l.img || l.key);
        var shrink = l.round ? 1 - l.round * Math.pow(j / nSl, 1.6) : 1;
        im.style.width = im.style.height = (l.scale * 100) + '%';
        im.style.transform = 'translate(calc(-50% + ' + (l.dx || 0) + '%),-50%) translateZ(' + (-j * step).toFixed(1) + 'px) rotate(' + (l.rot || 0) + 'deg) scale(' + shrink.toFixed(3) + ')';
        if (l.clip) im.style.clipPath = l.clip;
        if (j > 0) { im.className = 'sf-side'; im.style.filter = 'brightness(' + (0.82 - 0.25 * j / nSl).toFixed(2) + ')'; }
        el.appendChild(im);
        img = im;
      }
      el.style.setProperty('--i', i);
      self.stack.appendChild(el);
      var lab = null;
      if (self.o.labels && l.label) {
        lab = document.createElement('span');
        lab.className = 'strato sf-label';
        lab.innerHTML = '<b>' + (i + 1) + '</b> ' + l.label;
        self.labels.appendChild(lab);
      }
      return { el: el, img: img, lab: lab, key: l.key };
    });
    this.host.style.setProperty('--n', layers.length);
    this.intro();
    this.place();
  };
  Stack.prototype.intro = function () {
    if (reduced) return;
    this.layers.forEach(function (L, i) {
      L.el.classList.remove('is-in');
      void L.el.offsetWidth;
      L.el.style.animationDelay = (i * 70) + 'ms';
      L.el.classList.add('is-in');
    });
  };
  Stack.prototype.explode = function (on) {
    this.exploded = !!on;
    this.host.classList.toggle('is-exploded', this.exploded);
    this.place();
  };
  Stack.prototype.highlight = function (key) {
    this.host.classList.toggle('has-hl', !!key);
    this.layers.forEach(function (L) { L.el.classList.toggle('is-hl', L.key === key); });
    this.place();
  };
  Stack.prototype.place = function () {
    var n = this.layers.length, gap = this.exploded ? this.o.gap * Math.min(1, 6 / Math.max(n - 1, 1)) : 0;
    var self = this;
    this.layers.forEach(function (L, i) {
      var z = i * (self.exploded ? gap : 4) + (L.el.classList.contains('is-hl') ? 26 : 0);
      L.z = z;
      L.el.style.transform = 'translateZ(' + z + 'px)';
    });
    // tutto lo stack scende un po' quando si apre, cosi resta centrato
    this.stack.style.setProperty('--lift', (this.exploded ? (n - 1) * gap * 0.22 : 0) + 'px');
  };
  Stack.prototype.drag = function () {
    var self = this, x0 = null, y0 = 0, r0 = 0, k0 = 0, t0 = 0;
    this.host.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      x0 = e.clientX; y0 = e.clientY; r0 = self.rot; k0 = self.tilt; t0 = performance.now(); self.vel = 0;
      self.host.setPointerCapture(e.pointerId);
    });
    this.host.addEventListener('pointermove', function (e) {
      if (x0 === null) return;
      self.rot = r0 + (e.clientX - x0) * 0.45;
      self.tilt = Math.max(5, Math.min(80, k0 - (e.clientY - y0) * 0.35));
    });
    var up = function (e) {
      if (x0 === null) return;
      var dt = Math.max(16, performance.now() - t0);
      self.vel = reduced ? 0 : Math.max(-0.6, Math.min(0.6, (e.clientX - x0) * 0.45 / dt * 4));
      if (Math.abs(self.vel) < 0.04) self.vel = 0.06;
      x0 = null;
    };
    this.host.addEventListener('pointerup', up);
    this.host.addEventListener('pointercancel', up);
  };
  Stack.prototype.loop = function () {
    var self = this;
    var tick = function () {
      if (self.host.offsetParent !== null && !document.hidden) {
        self.rot += self.vel;
        if (Math.abs(self.vel) > 0.06) self.vel *= 0.97;
        self.stack.style.transform = 'translateY(var(--lift,0px)) rotateX(' + self.tilt.toFixed(2) + 'deg) rotateZ(' + self.rot + 'deg)';
        self.labelsPos();
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  Stack.prototype.labelsPos = function () {
    if (!this.exploded || !this.o.labels) return;
    var hb = this.host.getBoundingClientRect();
    var w = hb.width, prev = Infinity;
    // dal basso verso l'alto: ogni etichetta almeno un'altezza sopra la precedente
    for (var i = 0; i < this.layers.length; i++) {
      var L = this.layers[i];
      if (!L.lab) continue;
      var r = L.img.getBoundingClientRect(), h = L.lab.offsetHeight || 22;
      var y = Math.min(r.top + r.height / 2 - hb.top - h / 2, prev - h - 3);
      prev = y;
      var x = Math.min(r.right - hb.left + 8, w - L.lab.offsetWidth - 10);
      L.lab.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    }
  };

  // ------------------------------------------------------------ pizza del menu
  function pizzaLayers(toppings, name, isCalzone) {
    if (isCalzone) return [
      BOARD,
      { key: 'calzone', label: 'Calzone chiuso', scale: 0.8, rot: -8, thick: 46, round: 0.1 },
    ];
    var L = [BOARD, { key: 'base', label: NAMES.base, scale: 0.88, rot: 0, thick: 44, round: 0.08 }];
    var label = function (k) { return (window.__sfLabels && window.__sfLabels[k]) || k; };
    if (toppings.indexOf('pomodoro') >= 0) L.push({ key: 'pomodoro', label: label('pomodoro'), scale: 0.72, rot: 0, thick: 2 });
    var quarters = /quattro stagioni/i.test(name);
    var top = toppings.filter(function (k) { return k !== 'pomodoro'; });
    var cheese = top.filter(function (k) { return CHEESE[k] && !(k === 'bufala' && FINISH[k] && top.indexOf('mozzarella') >= 0); });
    var rest = top.filter(function (k) { return cheese.indexOf(k) < 0 && !FINISH[k]; });
    var fin = top.filter(function (k) { return cheese.indexOf(k) < 0 && FINISH[k]; });
    cheese.forEach(function (k) { L.push({ key: k, label: label(k), scale: 0.68, rot: hash(k) }); });
    rest.forEach(function (k, i) {
      var l = { key: k, label: label(k), scale: 0.65, rot: hash(k + name) };
      if (quarters) {
        var a0 = i * 120, a1 = a0 + 120;
        l.rot = 0;
        l.clip = wedge(a0, a1);
      }
      L.push(l);
    });
    fin.forEach(function (k) { L.push({ key: k, label: label(k), scale: 0.66, rot: hash(k + name) }); });
    return L;
  }
  function wedge(a0, a1) {
    var pts = ['50% 50%'];
    for (var a = a0; a <= a1; a += 15) {
      var r = a * Math.PI / 180;
      pts.push((50 + 75 * Math.cos(r)).toFixed(1) + '% ' + (50 + 75 * Math.sin(r)).toFixed(1) + '%');
    }
    return 'polygon(' + pts.join(',') + ')';
  }

  function initMenu() {
    var stage = $('#menu-stage'), chips = $('#pc-chips'), btn = $('#explode-btn');
    if (!stage || !chips) return;
    var host = document.createElement('div');
    host.className = 'strati-foto';
    host.setAttribute('aria-hidden', 'true');
    stage.insertBefore(host, $('#menu-photo', stage));
    stage.classList.add('has-strati-foto');
    var S = new Stack(host);
    var last = '';
    var sync = function () {
      var keys = Array.prototype.map.call(chips.querySelectorAll('[data-ing]'), function (b) { return b.dataset.ing; });
      window.__sfLabels = window.__sfLabels || {};
      chips.querySelectorAll('[data-ing]').forEach(function (b) { window.__sfLabels[b.dataset.ing] = b.textContent.trim(); });
      var name = ($('#pc-name') || {}).textContent || '';
      var calz = /calzone/i.test(($('#pc-cat') || {}).textContent || '');
      var sig = name + '|' + keys.join(',');
      if (sig === last || !keys.length) return;
      last = sig;
      S.set(pizzaLayers(keys, name, calz));
      S.explode(btn && btn.getAttribute('aria-pressed') === 'true' && !calz);
    };
    new MutationObserver(sync).observe(chips, { childList: true });
    if (btn) new MutationObserver(function () { S.explode(btn.getAttribute('aria-pressed') === 'true' && !btn.disabled); })
      .observe(btn, { attributes: true, attributeFilter: ['aria-pressed', 'disabled'] });
    var hl = function (e) { var b = e.target.closest && e.target.closest('[data-ing]'); S.highlight(b ? b.dataset.ing : null); };
    chips.addEventListener('mouseover', hl); chips.addEventListener('focusin', hl);
    chips.addEventListener('mouseleave', function () { S.highlight(null); });
    chips.addEventListener('focusout', function () { S.highlight(null); });
    sync();
  }

  // ------------------------------------------------------------ kebab
  var KB_FILL = ['kb-insalata', 'kb-pomodori', 'kb-cipolle', 'kebab'];
  var KB_LABEL = {
    'kb-pane-sotto': 'Pane', 'kb-pane-sopra': 'Pane', 'kb-tortilla': 'Tortilla', 'kb-piatto': 'Piatto',
    'kb-panozzo-sotto': 'Panozzo', 'kb-panozzo-sopra': 'Panozzo', 'kb-insalata': 'Insalata', 'kb-pomodori': 'Pomodori',
    'kb-cipolle': 'Cipolle', kebab: 'Carne kebab', 'kb-salse': 'Salsa piccante e yogurt', patatine: 'Patatine*',
  };
  function kebabLayers(id) {
    var fries = /-p$/.test(id), base = id.replace(/-p$/, '');
    var sotto, sopra = null, sc = 0.62, bs = 0.74;
    if (base === 'kebab-panino') { sotto = 'kb-pane-sotto'; sopra = 'kb-pane-sopra'; }
    else if (base === 'panozzo') { sotto = 'kb-panozzo-sotto'; sopra = 'kb-panozzo-sopra'; bs = 0.86; sc = 0.68; }
    else if (base === 'kebab-tortillas') { sotto = 'kb-tortilla'; bs = 0.92; sc = 0.6; }
    else { sotto = 'kb-piatto'; bs = 0.98; sc = 0.56; }
    var keys = [sotto].concat(KB_FILL);
    if (fries) keys.push('patatine');
    keys.push('kb-salse');
    if (sopra) keys.push(sopra);
    return keys.map(function (k) {
      var bread = k === sotto || k === sopra;
      var th = k === sopra ? 48 : k === sotto ? (sotto === 'kb-piatto' ? 8 : sotto === 'kb-tortilla' ? 4 : 26) : k === 'kebab' ? 12 : 7;
      return { key: k, label: KB_LABEL[k], scale: bread ? bs : sc, rot: bread ? 0 : hash(k + id), thick: th, round: k === sopra ? 0.25 : bread ? 0.06 : 0 };
    });
  }
  function initKebab() {
    var list = $('#kebab-list'), side = $('.kebab-side');
    if (!list || !side) return;
    var box = document.createElement('div');
    box.className = 'kb-stage';
    box.innerHTML = '<div class="kb-view"></div>' +
      '<p class="kb-title" aria-live="polite"></p>' +
      '<button class="btn btn--ghost explode-btn kb-explode" type="button" aria-pressed="false">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M6 12h12M8 17h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>' +
      '<span>Scomponi in strati</span></button>' +
      '<p class="stage-hint">Tocca un kebab nella lista · trascina per girarlo</p>';
    side.insertBefore(box, side.firstChild);
    var S = new Stack($('.kb-view', box), { tilt: 62, gap: 30 });
    var btn = $('.kb-explode', box), title = $('.kb-title', box);
    var cur = '';
    var show = function (li) {
      var b = li && li.querySelector('[data-extra]');
      if (!b || !/kebab|panozzo/.test(b.dataset.extra)) return;
      var id = b.dataset.extra;
      if (id === cur) return;
      cur = id;
      list.querySelectorAll('li').forEach(function (x) { x.classList.toggle('is-sel', x === li); });
      title.textContent = (li.querySelector('.pl-name') || {}).textContent || '';
      S.set(kebabLayers(id));
      S.explode(btn.getAttribute('aria-pressed') === 'true');
    };
    btn.addEventListener('click', function () {
      var on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(on));
      $('span', btn).textContent = on ? 'Ricomponi' : 'Scomponi in strati';
      S.explode(on);
    });
    list.addEventListener('click', function (e) { if (!e.target.closest('[data-extra]')) show(e.target.closest('li')); });
    list.addEventListener('mouseover', function (e) { var li = e.target.closest('li'); if (li && matchMedia('(hover: hover)').matches) show(li); });
    var first = function () { var li = list.querySelector('li'); if (li) { show(li); return true; } return false; };
    if (!first()) new MutationObserver(function (m, o) { if (first()) o.disconnect(); }).observe(list, { childList: true });
  }

  var start = function () { initMenu(); initKebab(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 0); });
  else setTimeout(start, 0);
})();
