import {
  MENU, FORMATS, KEBAB, KEBAB_NOTE, EXTRAS, ALSO, LOCATIONS, DELIVERY, INGREDIENTS, allPizzas, euro,
} from './data.js';
import { initFilm } from './film.js';
import * as sound from './sound.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PIZZAS = allPizzas();
const byId = Object.fromEntries(PIZZAS.map((p) => [p.id, p]));
const sedeById = Object.fromEntries(LOCATIONS.map((l) => [l.id, l]));
const catTitle = Object.fromEntries(MENU.map((c) => [c.id, c.title]));
const ingText = (p) => p.toppings.map((k) => INGREDIENTS[k] || k).join(', ');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage non disponibile */ } },
};

// ================================================================= LOADER + 3D
let heroStage = null, menuStage = null, film = null;
const loader = $('#loader');
const setLoad = (n, text) => {
  $('#loader-fill').style.width = n + '%';
  $('#loader-num').textContent = Math.round(n);
  if (text) $('#loader-text').textContent = text;
};

async function boot() {
  setLoad(15, 'Mama sta accendendo il forno…');
  const t0 = performance.now();
  const filmRoot = $('.film');
  film = filmRoot ? initFilm(filmRoot, { reduced, on: {
    station: (i) => { sound.step(); if (i === 5) sound.crackle(); },
    cut: () => sound.whoosh(),
    baked: () => sound.ding(),
  } }) : null;
  let stageMod = null;
  try {
    stageMod = await import('./pizza3d.js');
    setLoad(45, 'Stende l\'impasto…');
  } catch (e) {
    console.warn('3D non disponibile', e);
  }
  await document.fonts?.ready;
  setLoad(65, 'Il pomodoro, la mozzarella…');
  if (stageMod && stageMod.has3D()) {
    try {
      menuStage = new stageMod.PizzaStage($('#menu-canvas'), { interactive: true, board: true, dist: 5.2, labels: $('#strata') });
    } catch (e) { console.warn(e); menuStage = null; }
  }
  if (!menuStage) document.documentElement.classList.add('no-3d');
  if (film?.ready) await film.ready; // al massimo 2,5 s
  const wait = reduced ? 0 : Math.max(0, 900 - (performance.now() - t0));
  setTimeout(() => {
    setLoad(100, 'Pronta, si inforna!');
    const enter = $('#enter');
    enter.hidden = false; $('#enter-hint').hidden = false;
    enter.focus({ preventScroll: true });
    enter.addEventListener('click', () => {
      // tutto sincrono dentro il gesto: sblocco audio e video (iPhone)
      if (sound.isOn()) sound.unlock();
      film?.prime?.();
      loader.classList.add('is-done');
      document.documentElement.classList.add('is-entered');
      select(currentId, { intro: true });
    }, { once: true });
  }, wait);
}

// ================================================================= MENU
let currentCat = 'classiche';
let currentId = (location.hash.match(/^#pizza-(.+)$/) || [])[1] || 'margherita';
if (!byId[currentId]) currentId = 'margherita';

const TAB_LABEL = { classiche: 'Classiche', mare: 'Di mare', bianche: 'Bianche' };
currentCat = byId[currentId].category;

function renderTabs() {
  $('#tabs').innerHTML = MENU.map((c) => `
    <button role="tab" type="button" data-cat="${c.id}" aria-selected="${c.id === currentCat}">${esc(TAB_LABEL[c.id] || c.title)}<small>${c.items.length}</small></button>`).join('');
}

function itemHTML(p) {
  const icons = [p.hot && '🌶️', p.veg && '🌿', p.star && '★'].filter(Boolean).join(' ');
  return `<li class="mi">
    <button class="mi-btn" type="button" data-pizza="${p.id}" aria-pressed="${p.id === currentId}">
      <span class="mi-line"><span class="mi-name">${esc(p.name)}${icons ? `<span class="mi-icons" aria-hidden="true">${icons}</span>` : ''}</span><span class="mi-dots"></span><span class="mi-price">${euro(p.price)}</span></span>
      <span class="mi-ing">${esc(ingText(p))}${p.shape === 'calzone' ? ' · chiusa a calzone' : ''}</span>
    </button>
    <button class="mi-add" type="button" data-add="${p.id}" aria-label="Aggiungi ${esc(p.name)} al conto">+</button>
  </li>`;
}

function renderItems() {
  const q = $('#search').value.trim().toLowerCase();
  const box = $('#menu-items');
  if (q) {
    const hits = PIZZAS.filter((p) => (p.name + ' ' + ingText(p)).toLowerCase().includes(q));
    box.innerHTML = hits.length
      ? MENU.map((c) => {
          const h = hits.filter((p) => p.category === c.id);
          return h.length ? `<h3 class="menu-cat">${esc(c.title)}</h3><ul>${h.map(itemHTML).join('')}</ul>` : '';
        }).join('')
      : `<p class="empty">Nessuna pizza con "${esc(q)}". Chiamaci: Mama te la prepara lo stesso!</p>`;
  } else {
    const c = MENU.find((m) => m.id === currentCat);
    box.innerHTML = `<h3 class="menu-cat">${esc(c.title)}</h3><ul>${c.items.map((p) => itemHTML({ ...p, category: c.id })).join('')}</ul>`;
  }
}

function select(id, { intro = false, scroll = false } = {}) {
  const p = byId[id];
  if (!p) return;
  currentId = id;
  $$('.mi-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pizza === id)));
  $('#pc-cat').textContent = catTitle[p.category] + (p.shape === 'calzone' ? ' · calzone' : '');
  $('#pc-name').textContent = p.name;
  $('#pc-price').textContent = euro(p.price);
  $('#pc-tags').innerHTML = [
    p.star && '<span class="tag tag--star">Consigliata</span>',
    p.hot && '<span class="tag tag--hot">Piccante</span>',
    p.veg && '<span class="tag tag--veg">Vegetariana</span>',
    !p.toppings.includes('pomodoro') && '<span class="tag">Bianca</span>',
  ].filter(Boolean).join('');
  $('#pc-chips').innerHTML = p.toppings.map((k) => `<li><button type="button" data-ing="${k}">${esc(INGREDIENTS[k] || k)}</button></li>`).join('');
  $('#pc-added').textContent = '';
  menuStage?.setPizza(p, { intro });
  const xb = $('#explode-btn'), closed = p.shape === 'calzone';
  xb.disabled = closed;
  xb.title = closed ? 'Il calzone è chiuso: niente strati da scomporre' : '';
  if (closed) { xb.setAttribute('aria-pressed', 'false'); $('span', xb).textContent = 'Scomponi in strati'; }
  else menuStage?.setExplode(xb.getAttribute('aria-pressed') === 'true');
  if (!intro) history.replaceState(null, '', '#pizza-' + id);
  if (scroll && matchMedia('(max-width: 900px)').matches) $('#menu-stage').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
}

function bindMenu() {
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    currentCat = b.dataset.cat;
    $('#search').value = '';
    $$('#tabs button').forEach((t) => t.setAttribute('aria-selected', String(t === b)));
    renderItems();
    select(MENU.find((m) => m.id === currentCat).items[0].id);
  });
  $('#search').addEventListener('input', renderItems);
  $('#menu-items').addEventListener('click', (e) => {
    const sel = e.target.closest('[data-pizza]');
    if (sel) select(sel.dataset.pizza, { scroll: true });
    const add = e.target.closest('[data-add]');
    if (add) addToConto({ id: add.dataset.add, name: byId[add.dataset.add].name, price: byId[add.dataset.add].price }, add);
  });
  const chips = $('#pc-chips');
  const hl = (e) => menuStage?.highlight(e.target.closest('[data-ing]')?.dataset.ing || null);
  chips.addEventListener('pointerover', hl);
  chips.addEventListener('focusin', hl);
  chips.addEventListener('pointerleave', () => menuStage?.highlight(null));
  chips.addEventListener('focusout', () => menuStage?.highlight(null));
  chips.addEventListener('click', (e) => { // su touch: tocca per accendere/spegnere
    const b = e.target.closest('[data-ing]');
    if (!b) return;
    const on = b.classList.toggle('is-on');
    $$('#pc-chips .is-on').forEach((x) => x !== b && x.classList.remove('is-on'));
    menuStage?.highlight(on ? b.dataset.ing : null);
  });
  $('#pc-add').addEventListener('click', (e) => {
    const p = byId[currentId];
    addToConto({ id: p.id, name: p.name, price: p.price }, e.currentTarget);
    $('#pc-added').textContent = `${p.name} aggiunta ✓`;
  });
  $('#menu-canvas').addEventListener('pointerdown', () => ($('#stage-hint').style.opacity = 0), { once: true });
  $('#explode-btn').addEventListener('click', (e) => {
    const b = e.currentTarget, on = b.getAttribute('aria-pressed') !== 'true';
    menuStage?.setExplode(on);
    b.setAttribute('aria-pressed', String(on));
    $('span', b).textContent = on ? 'Ricomponi la pizza' : 'Scomponi in strati';
  });
}

// ================================================================= FORMATI / KEBAB
function renderStatic() {
  $('#formati-grid').innerHTML = FORMATS.map((f) => `
    <article class="fmt reveal">
      <div class="fmt-art fmt-art--${f.id}" aria-hidden="true"><i></i></div>
      <h3>${esc(f.name)}</h3>
      <p class="fmt-price"><small>da</small> ${euro(f.from)} <small>a</small> ${euro(f.to)}</p>
      <p>${esc(f.note)}</p>
      <p class="fmt-meta">Prezzo secondo i gusti · massimo ${f.maxTastes} gusti</p>
      <button class="btn btn--red" type="button" data-fmt="${f.id}">+ Aggiungi (stima da ${euro(f.from)})</button>
    </article>`).join('');
  $('#formati-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fmt]');
    if (!b) return;
    const f = FORMATS.find((x) => x.id === b.dataset.fmt);
    addToConto({ id: 'fmt-' + f.id, name: f.name, price: f.from, note: `da ${euro(f.from)} a ${euro(f.to)} secondo i gusti`, from: true }, b);
  });

  const li = (x) => `<li><span class="pl-name">${esc(x.name)}</span><span class="pl-dots"></span><span class="pl-price">${euro(x.price)}${x.priceTo ? ' / ' + euro(x.priceTo) : ''}</span>
    <button class="mi-add" type="button" data-extra="${x.id}" aria-label="Aggiungi ${esc(x.name)} al conto">+</button></li>`;
  $('#kebab-note').textContent = KEBAB_NOTE.toLowerCase();
  $('#kebab-list').innerHTML = KEBAB.map(li).join('');
  $('#extras-list').innerHTML = EXTRAS.map(li).join('');
  $('#also-list').innerHTML = ALSO.map((a) => `<li>${esc(a)}</li>`).join('');
  $('.kebab').addEventListener('click', (e) => {
    const b = e.target.closest('[data-extra]');
    if (!b) return;
    const x = [...KEBAB, ...EXTRAS].find((k) => k.id === b.dataset.extra);
    addToConto({ id: x.id, name: x.name, price: x.price, note: x.priceTo ? `da ${euro(x.price)} a ${euro(x.priceTo)}` : '', from: !!x.priceTo }, b);
  });
}

// ================================================================= CONSEGNA
const townOptions = () => LOCATIONS.map((l) => `<optgroup label="Consegna da Mama's ${esc(l.name)}">${
  DELIVERY.towns.filter((t) => t[1] === l.id).map(([name]) => `<option value="${esc(name)}">${esc(name)}</option>`).join('')
}</optgroup>`).join('');
const townInfo = (name) => {
  const t = DELIVERY.towns.find((x) => x[0] === name);
  return t ? { town: t[0], sede: sedeById[t[1]], zone: t[2], ...DELIVERY.zones[t[2]] } : null;
};
const callButtons = (sede, label = 'Chiama') => sede.phones.map((ph) => `<a class="btn ${ph.label === 'Fisso' ? 'btn--red' : 'btn--ghost'}" href="tel:${ph.tel}">${label} ${esc(ph.display)}</a>`).join('');

function renderDelivery() {
  $('#town-select').insertAdjacentHTML('beforeend', townOptions());
  $('#conto-town').insertAdjacentHTML('beforeend', townOptions());
  $('#zone-table tbody').innerHTML = Object.entries(DELIVERY.zones).map(([z, info]) => `
    <tr data-zone="${z}"><th scope="row">${esc(info.label)}<span class="zt-towns">${esc(DELIVERY.towns.filter((t) => String(t[2]) === z).map((t) => t[0]).join(', '))}</span></th>
    <td><b>${euro(info.fee)}</b></td><td>${euro(info.min)}</td><td>${esc(info.eta)}</td></tr>`).join('');
  $('#delivery-note').textContent = DELIVERY.confirmed
    ? 'Tempi indicativi: nelle sere di festa possono allungarsi.'
    : 'Tariffe e zone indicative: conferma sempre costo e orario al telefono quando ordini.';

  const show = (name) => {
    const i = townInfo(name);
    $$('#zone-table tr').forEach((tr) => tr.classList.toggle('is-active', !!i && tr.dataset.zone === String(i.zone)));
    $('#zone-result').innerHTML = i ? `
      <div class="zr-head"><b>${esc(i.town)}</b><span class="zr-zone">${esc(i.label)}</span></div>
      <p style="margin:6px 0 0">Ti porta la pizza <strong>Mama's ${esc(i.sede.name)}</strong>.</p>
      <dl class="zr-stats">
        <div><dt>Consegna</dt><dd>${euro(i.fee)}</dd></div>
        <div><dt>Minimo</dt><dd>${euro(i.min)}</dd></div>
        <div><dt>Tempi</dt><dd style="font-size:18px">${esc(i.eta)}</dd></div>
      </dl>
      <div class="zr-actions">${callButtons(i.sede, 'Ordina:')}</div>
      <p style="margin:12px 0 0"><button class="link-btn" type="button" data-open-conto data-town="${esc(i.town)}">Calcola il conto con la consegna →</button></p>`
      : '<p class="zr-empty">Scegli il paese: ti diciamo quale pizzeria ti porta la pizza, quanto costa la consegna e l\'ordine minimo.</p>';
  };
  $('#town-select').addEventListener('change', (e) => { show(e.target.value); conto.town = e.target.value; saveConto(); });
  if (store.get('mp-town', '')) { $('#town-select').value = store.get('mp-town', ''); show($('#town-select').value); }
}

// ================================================================= SEDI / CHIAMATE
function renderSedi() {
  $('#sedi-grid').innerHTML = LOCATIONS.map((l) => `
    <article class="sede reveal">
      <h3>${esc(l.name)}</h3>
      ${l.address
        ? `<address>${esc(l.address)}<br /><a class="map-link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Mama's Pizza " + l.address)}" target="_blank" rel="noopener">Apri in Google Maps</a></address>`
        : `<p class="todo">Indirizzo: chiamaci e ti spieghiamo come arrivare.</p>`}
      <div class="sede-phones">${l.phones.map((ph) => `<a class="btn ${ph.label === 'Fisso' ? 'btn--red' : 'btn--ghost'}" href="tel:${ph.tel}"><span>${esc(ph.display)}</span><small>${esc(ph.label)}</small></a>`).join('')}</div>
      ${l.hours
        ? `<dl class="hours">${l.hours.map(([d, h]) => `<div><dt>${esc(d)}</dt><dd>${esc(h)}</dd></div>`).join('')}</dl>`
        : `<p class="todo">Orari: chiama per conferma.</p>`}
    </article>`).join('');
  $('#call-list').innerHTML = LOCATIONS.map((l) => `<div class="call-sede"><b>${esc(l.name)}</b><div class="btns">${callButtons(l)}</div></div>`).join('');
  $('#conto-sede').innerHTML = LOCATIONS.map((l) => `<option value="${l.id}">Mama's ${esc(l.name)}</option>`).join('');
}

// ================================================================= CONTO (stima)
const conto = store.get('mp-conto', { items: [], mode: 'asporto', town: '', sede: 'iseo' });
const saveConto = () => { store.set('mp-conto', conto); store.set('mp-town', conto.town); };

function addToConto(item, from) {
  const ex = conto.items.find((i) => i.id === item.id);
  ex ? ex.qty++ : conto.items.push({ ...item, qty: 1 });
  saveConto();
  renderConto();
  const fab = $('#conto-open');
  fab.classList.remove('bump'); void fab.offsetWidth; fab.classList.add('bump');
  if (from && from.classList.contains('mi-add')) { from.textContent = '✓'; setTimeout(() => (from.textContent = '+'), 900); }
}

function renderConto() {
  const sub = conto.items.reduce((s, i) => s + i.price * i.qty, 0);
  const n = conto.items.reduce((s, i) => s + i.qty, 0);
  const anyFrom = conto.items.some((i) => i.from);
  $('#cf-total').textContent = euro(sub);
  $('#cf-count').textContent = n;
  $('#mb-count').textContent = n;
  $('#conto-items').innerHTML = conto.items.length
    ? conto.items.map((i) => `<li><span class="ci-name">${esc(i.name)}${i.note ? `<small>${esc(i.note)}</small>` : ''}</span>
        <span class="qty"><button type="button" data-q="-1" data-id="${i.id}" aria-label="Togli uno">−</button><b>${i.qty}</b><button type="button" data-q="1" data-id="${i.id}" aria-label="Aggiungi uno">+</button></span>
        <span class="ci-price">${euro(i.price * i.qty)}</span></li>`).join('')
    : '<li class="conto-empty" style="display:block;border:0;background:none">Ancora vuoto: aggiungi una pizza dal menù con il tasto +.</li>';

  $$('input[name="mode"]').forEach((r) => (r.checked = r.value === conto.mode));
  $('#conto-town').value = conto.town || '';
  $('#conto-sede').value = conto.sede;
  const delivery = conto.mode === 'consegna';
  $('#conto-town-field').hidden = !delivery;
  $('#conto-sede-field').hidden = delivery;

  const info = delivery ? townInfo(conto.town) : null;
  const fee = info ? info.fee : 0;
  $('#t-sub').textContent = (anyFrom ? 'da ' : '') + euro(sub);
  $('#t-fee').textContent = delivery ? (info ? euro(fee) + ` (${info.label})` : 'scegli il paese') : 'gratis (asporto)';
  $('#t-total').textContent = (anyFrom ? 'da ' : '') + euro(sub + fee);
  $('#t-warn').textContent = info && sub < info.min && sub > 0 ? `Ordine minimo per ${info.town}: ${euro(info.min)}. Mancano ${euro(info.min - sub)}.` : '';
  const sede = info ? info.sede : delivery ? null : sedeById[conto.sede];
  $('#conto-call').innerHTML = sede
    ? `<div class="call-sede"><b>Ordina da Mama's ${esc(sede.name)}</b><div class="btns">${callButtons(sede)}</div></div>`
    : '';
}

function bindConto() {
  const dlg = $('#conto');
  const open = (town) => {
    if (town) { conto.mode = 'consegna'; conto.town = town; saveConto(); }
    renderConto();
    dlg.showModal();
  };
  $('#conto-open').addEventListener('click', () => open());
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open-conto]');
    if (o) open(o.dataset.town);
    const c = e.target.closest('[data-call]');
    if (c) $('#callsheet').showModal();
    const x = e.target.closest('[data-close]');
    if (x) x.closest('dialog').close();
  });
  $$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  $('#conto-items').addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const it = conto.items.find((i) => i.id === b.dataset.id);
    it.qty += +b.dataset.q;
    if (it.qty <= 0) conto.items = conto.items.filter((i) => i !== it);
    saveConto(); renderConto();
  });
  $$('input[name="mode"]').forEach((r) => r.addEventListener('change', () => { conto.mode = r.value; saveConto(); renderConto(); }));
  $('#conto-town').addEventListener('change', (e) => { conto.town = e.target.value; $('#town-select').value = conto.town; $('#town-select').dispatchEvent(new Event('change')); saveConto(); renderConto(); });
  $('#conto-sede').addEventListener('change', (e) => { conto.sede = e.target.value; saveConto(); renderConto(); });
  $('#conto-clear').addEventListener('click', () => { conto.items = []; saveConto(); renderConto(); });
}

// ================================================================= SCROLL FX
function bindScroll() {
  const nav = $('#nav');
  const filmEl = $('.film');
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    nav.classList.toggle('is-scrolled', scrollY > 20);
    // sopra il film la barra resta scura e trasparente
    const onFilm = !!filmEl && !filmEl.hidden && filmEl.getBoundingClientRect().bottom > nav.offsetHeight;
    nav.classList.toggle('on-film', onFilm);
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);
  document.addEventListener('mp:page', onScroll);
  onScroll();
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('is-in'), io.unobserve(e.target))), { threshold: 0.15 });
  $$('.reveal, .section-head').forEach((el) => { el.classList.add('reveal'); io.observe(el); });

  // Margherita dal film al conto
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add-pizza]');
    if (b) {
      const p = byId[b.dataset.addPizza];
      addToConto({ id: p.id, name: p.name, price: p.price }, b);
      const msg = b.closest('.fp')?.querySelector('.fp-added');
      if (msg) msg.textContent = `${p.name} nel conto ✓ (${euro(p.price)})`;
    }
    if (e.target.closest('button, a[href]')) sound.tap();
  });

  // interruttore suoni
  const st = $('#sound-toggle');
  const paint = () => {
    st.setAttribute('aria-pressed', String(sound.isOn()));
    $('.st-label', st).textContent = sound.isOn() ? 'Suoni sì' : 'Suoni no';
  };
  st.addEventListener('click', () => { sound.setOn(!sound.isOn()); paint(); });
  paint();
}

// ================================================================= PAGINE + SIPARIO (stile I Bracieri)
// Il sito è diviso in 4 pagine (sezioni con data-page). Cambiando pagina un sipario rosso scende,
// la pagina viene sostituita sotto, il sipario esce verso il basso e i contenuti entrano a cascata.
const PAGES = {
  home: { title: "Mama's Pizza · Pizzeria a Iseo, Provaglio d'Iseo e Cazzago San Martino", label: 'Benvenuti da Mama' },
  menu: { title: "Il menù · Mama's Pizza", label: 'Il menù' },
  consegna: { title: "Consegna a domicilio · Mama's Pizza", label: 'A casa tua' },
  sedi: { title: "Prenota un tavolo · Mama's Pizza", label: 'Prenota un tavolo' },
};
let currentPage = null, switching = false;
const pageOf = (hash) => {
  if (!hash || hash === '#' || hash === '#top') return 'home';
  if (/^#pizza-/.test(hash)) return 'menu';
  return document.getElementById(hash.slice(1))?.closest('[data-page]')?.dataset.page || 'home';
};
const instantScroll = (fn) => { const h = document.documentElement; h.style.scrollBehavior = 'auto'; fn(); h.style.scrollBehavior = ''; };

function showPage(page, hash, animate) {
  currentPage = page;
  $$('[data-page]').forEach((el) => (el.hidden = el.dataset.page !== page));
  $$('[data-nav]').forEach((a) => (a.dataset.nav === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = PAGES[page].title;
  $('#page-announce').textContent = PAGES[page].label;
  const target = hash && hash.length > 1 && !/^#pizza-/.test(hash) ? document.getElementById(hash.slice(1)) : null;
  const first = $(`[data-page="${page}"]`);
  instantScroll(() => (target && target !== first ? target.scrollIntoView({ block: 'start' }) : scrollTo(0, 0)));
  if (animate) $$(`[data-page="${page}"]`).forEach((s) => { s.classList.remove('page-in'); void s.offsetWidth; s.classList.add('page-in'); });
  const h = first.querySelector('h1, h2');
  if (h && animate) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  if (/^#pizza-/.test(hash)) select(hash.slice(7));
  document.dispatchEvent(new Event('mp:page'));
}

function go(hash, push = true) {
  const page = pageOf(hash);
  if (page === currentPage) { // stessa pagina: semplice scorrimento
    if (push) history.pushState(null, '', hash);
    const el = hash.length > 1 && !/^#pizza-/.test(hash) ? document.getElementById(hash.slice(1)) : null;
    if (/^#pizza-/.test(hash)) select(hash.slice(7));
    el && el !== $(`[data-page="${page}"]`) ? el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }) : scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    return;
  }
  if (switching) return;
  switching = true;
  const c = $('#curtain');
  $('#curtain-page').textContent = PAGES[page].label;
  c.className = 'curtain is-cover';
  setTimeout(() => {
    if (push) history.pushState(null, '', hash);
    showPage(page, hash, true);
    c.className = 'curtain is-hold';
    setTimeout(() => {
      c.className = 'curtain is-exit';
      setTimeout(() => { c.className = 'curtain'; switching = false; }, reduced ? 20 : 740);
    }, reduced ? 0 : 280);
  }, reduced ? 20 : 740);
}

function bindPages() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const hash = a.getAttribute('href');
    if (hash === '#') return;
    e.preventDefault();
    a.closest('dialog')?.close();
    go(hash);
  });
  addEventListener('popstate', () => go(location.hash || '#top', false));
  showPage(pageOf(location.hash), location.hash, false);
}
// per il debug da console: __mp.menu, __mp.hero
window.__mp = { get hero() { return heroStage; }, get menu() { return menuStage; } };

// ================================================================= INIT
renderTabs();
renderItems();
renderStatic();
renderDelivery();
renderSedi();
bindMenu();
bindConto();
renderConto();
bindScroll();
bindPages();
select(currentId, { intro: true });
boot();
