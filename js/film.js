// Mama's Pizza – home "La Margherita passo per passo".
// Un video unico (codificato solo keyframe, -g 1) guidato dallo scroll: soste (STATIONS) e voli tra una sosta e l'altra.
// I tagli (cut) passano dietro un velo scuro: niente lampi bianchi.
// Tempi in secondi sul video. Il video è a 24 fps.
export const FILM = {
  src: 'media/margherita-720.mp4',
  fps: 24,
  // ogni sosta: t = istante del video, id = pannello di testo da mostrare
  stations: [
    { id: 'impasto', t: 0.02 },
    { id: 'steso', t: 8.0 },
    { id: 'pomodoro', t: 16.0 },
    { id: 'mozzarella', t: 24.0 },
    { id: 'pala', t: 31.96 },
    { id: 'forno', t: 32.02, cut: true },   // taglio: dalla pala al forno
    { id: 'cotta', t: 39.96, bake: true, skip: [34.55, 35.3] },  // il volo forno -> cotta è la cottura (timer); skip = tratto del video saltato dietro il velo
    { id: 'sfornata', t: 40.02, cut: true },
    { id: 'margherita', t: 47.96 },
  ],
  oven: { tempC: 430, seconds: 90 }, // DA CONFERMARE CON IL CLIENTE
};

const HOLD = 0.75, FLY = 1.5, CUT = 0.45; // lunghezze in altezze di schermo

export function initFilm(root, { reduced = false, on = {} } = {}) {
  const video = root.querySelector('video');
  const veil = root.querySelector('.film-veil');
  const panels = [...root.querySelectorAll('[data-station]')];
  const dots = [...root.querySelectorAll('[data-goto]')];
  const hud = root.querySelector('.oven-hud');
  const timer = root.querySelector('[data-timer]');
  const bar = root.querySelector('.oh-bar i');
  const S = FILM.stations;
  const fd = 1 / FILM.fps;
  const SKIPS = S.filter((x) => x.skip).map((x) => x.skip);

  const tempEl = root.querySelector('[data-temp]');
  if (tempEl) tempEl.textContent = FILM.oven.tempC;
  if (reduced) {
    root.classList.add('is-static');
    const s = FILM.oven.seconds; timer.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    return { ready: Promise.resolve(), prime() {}, goto() {} };
  }

  // ---- mappa scroll: [hold s0][fly/cut][hold s1]...
  const segs = []; let acc = 0;
  S.forEach((s, i) => {
    segs.push({ type: 'hold', i, a: acc, b: acc + HOLD }); acc += HOLD;
    const n = S[i + 1];
    if (n) {
      const len = n.cut ? CUT : FLY;
      segs.push({ type: n.cut ? 'cut' : 'fly', i, a: acc, b: acc + len }); acc += len;
    }
  });
  const total = acc;
  root.style.setProperty('--film-len', String(total));
  root.style.height = `calc(${total} * 100svh + 100svh)`;

  const stationScroll = (i) => {
    const seg = segs.find((g) => g.type === 'hold' && g.i === i);
    return root.offsetTop + seg.a * innerHeight + 2;
  };

  // ---- seek affidabile: centro del fotogramma, un seek alla volta, con tempo massimo
  let want = S[0].t, shown = -1, seeking = false, seekT0 = 0, missed = 0;
  const frameCenter = (t) => (Math.floor(t * FILM.fps) + 0.5) / FILM.fps;
  const doSeek = (t) => {
    seeking = true; seekT0 = performance.now();
    try { video.currentTime = t; } catch { seeking = false; }
    shown = t;
  };
  video.addEventListener('seeked', () => { seeking = false; missed = 0; });
  const wake = () => { const p = video.play(); p?.then(() => video.pause()).catch(() => {}); };

  // ---- stato visivo
  let smooth = 0, last = -1, raf = 0, active = -1, wasVeiled = false, baked = false;
  function state(pos) {
    const seg = segs.find((g) => pos >= g.a && pos < g.b) || segs[segs.length - 1];
    const p = Math.min(1, Math.max(0, (pos - seg.a) / (seg.b - seg.a)));
    let t, veilO = 0, station = -1, panelO = 0, bake = null;
    if (seg.type === 'hold') {
      t = S[seg.i].t; station = seg.i;
      panelO = Math.min(1, seg.i === 0 ? 1 : p / 0.18, (1 - p) / 0.18 + (seg.i === S.length - 1 ? 1 : 0));
      if (S[seg.i].bake) bake = 1;
      if (S[seg.i + 1]?.bake) bake = 0;
    } else if (seg.type === 'fly') {
      const a = S[seg.i].t, b = S[seg.i + 1].t;
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // ease in-out
      const sk = S[seg.i + 1].skip;
      if (sk) { // salta il tratto [sk0, sk1] coprendolo con il velo
        const D = (b - a) - (sk[1] - sk[0]);
        t = a + D * e; if (t > sk[0]) t += sk[1] - sk[0];
        const ej = (sk[0] - a) / D;
        veilO = Math.max(0, 1 - Math.abs(e - ej) / 0.07);
        veilO = veilO * veilO * (3 - 2 * veilO);
      } else t = a + (b - a) * e;
      if (S[seg.i + 1].bake) bake = e;
    } else { // cut
      t = p < 0.5 ? S[seg.i].t : S[seg.i + 1].t;
      veilO = Math.sin(Math.PI * p);
    }
    return { t, veilO, station, panelO, bake };
  }

  function frame() {
    raf = 0;
    if (root.hidden || !root.offsetParent) return;
    const pos = (scrollY - root.offsetTop) / innerHeight;
    const st = state(Math.max(0, pos));
    // inerzia leggera sui voli, nessuna sui tagli
    const jump = SKIPS.some(([x, y]) => (smooth <= x && st.t >= y) || (smooth >= y && st.t <= x));
    smooth = jump || Math.abs(st.t - smooth) > 2 ? st.t : smooth + (st.t - smooth) * 0.22;
    want = frameCenter(smooth);
    if (seeking && performance.now() - seekT0 > 350) { seeking = false; if (++missed >= 2) { wake(); missed = 0; } }
    if (!seeking && Math.abs(want - shown) >= fd * 0.5) doSeek(want);
    veil.style.opacity = st.veilO.toFixed(3);
    const veiled = st.veilO > 0.6;
    if (veiled && !wasVeiled) on.cut?.();
    wasVeiled = veiled;
    panels.forEach((el, i) => {
      const o = i === st.station ? st.panelO : 0;
      el.style.opacity = o.toFixed(3);
      el.style.transform = `translate3d(0, ${((1 - o) * 24).toFixed(1)}px, 0)`;
      el.classList.toggle('is-on', o > 0.5);
      el.inert = o < 0.5;
    });
    if (st.station !== -1 && st.station !== active) {
      const prev = active;
      active = st.station;
      if (prev !== -1) on.station?.(active, prev);
      dots.forEach((d, i) => d.setAttribute('aria-current', String(i === active)));
    }
    const inOven = st.bake !== null;
    hud.classList.toggle('is-on', inOven);
    if (inOven) {
      const s = Math.round(st.bake * FILM.oven.seconds);
      timer.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      bar.style.transform = `scaleX(${st.bake.toFixed(3)})`;
      if (st.bake >= 1 && !baked) { baked = true; on.baked?.(); }
      if (st.bake < 0.9) baked = false;
    }
    root.classList.toggle('is-past', pos > total);
    if (Math.abs(st.t - smooth) > fd * 0.25 || seeking) tick();
    last = pos;
  }
  const tick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener('scroll', tick, { passive: true });
  addEventListener('resize', tick);
  dots.forEach((d) => d.addEventListener('click', () => scrollTo({ top: stationScroll(+d.dataset.goto), behavior: 'smooth' })));
  root.querySelector('[data-film-next]')?.addEventListener('click', () => scrollTo({ top: stationScroll(Math.min(S.length - 1, Math.max(0, active) + 1)), behavior: 'smooth' }));
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select, dialog')) return;
    const r = root.getBoundingClientRect();
    if (r.top > 0 || r.bottom < innerHeight) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); scrollTo({ top: stationScroll(Math.min(S.length - 1, active + 1)), behavior: 'smooth' }); }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); scrollTo({ top: stationScroll(Math.max(0, active - 1)), behavior: 'smooth' }); }
  });
  const fresh = () => { seeking = false; shown = -1; tick(); };
  addEventListener('pageshow', fresh);
  document.addEventListener('mp:page', () => requestAnimationFrame(fresh));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && fresh());

  // ---- preparazione del video (iPhone: loadeddata arriva solo dopo un play)
  video.muted = true; video.playsInline = true;
  const ready = new Promise((res) => {
    let done = false; const ok = () => { if (!done) { done = true; res(); } };
    video.addEventListener('loadeddata', ok, { once: true });
    setTimeout(ok, 2500); // il loader non aspetta mai più di 2,5 s
  });
  video.load(); wake();
  ready.then(() => { root.classList.add('is-ready'); fresh(); });
  return { ready, prime: wake, goto: (i) => scrollTo({ top: stationScroll(i) }) };
}
