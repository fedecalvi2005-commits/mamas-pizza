// Mama's Pizza – suoni brevi solo sulle azioni vere (niente musica di sottofondo).
// Tutto sintetizzato con Web Audio: nessun file da scaricare.
// Si accende con il clic d'ingresso (sblocco iPhone sincrono dentro il gesto) e ha un interruttore visibile.
let ctx = null, master = null;
let on = (() => { try { return localStorage.getItem('mp-sound') !== 'off'; } catch { return true; } })();

export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    }
    // iPhone: resume + un buffer muto suonato DENTRO il gesto, in modo sincrono
    ctx.resume?.();
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch { ctx = null; }
}
export const isOn = () => on;
export function setOn(v) {
  on = !!v;
  try { localStorage.setItem('mp-sound', on ? 'on' : 'off'); } catch { /* niente storage */ }
  if (on) unlock();
}

const ready = () => on && ctx && ctx.state !== 'closed';
let noiseBuf = null;
const noise = () => {
  if (noiseBuf) return noiseBuf;
  const len = ctx.sampleRate * 1.6; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
};
const env = (g, t, a, peak, r) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + r); };

// tocco su bottoni e pallini
export function tap() {
  if (!ready()) return; const t = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.07);
  env(g, t, 0.004, 0.18, 0.08); o.connect(g).connect(master); o.start(t); o.stop(t + 0.12);
}
// arrivo su una sosta: un colpo di farina sul marmo, morbido
export function step() {
  if (!ready()) return; const t = ctx.currentTime;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise(); f.type = 'lowpass'; f.frequency.value = 700; env(g, t, 0.01, 0.12, 0.22);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + 0.3);
}
// taglio sul forno: soffio d'aria calda
export function whoosh() {
  if (!ready()) return; const t = ctx.currentTime;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise(); f.type = 'bandpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1800, t + 0.28); f.frequency.exponentialRampToValueAtTime(400, t + 0.6);
  env(g, t, 0.12, 0.32, 0.5); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.7);
}
// legna che scoppietta, una volta, entrando nel forno
export function crackle() {
  if (!ready()) return; const t0 = ctx.currentTime;
  for (let i = 0; i < 9; i++) {
    const t = t0 + 0.05 + Math.random() * 1.1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(); f.type = 'highpass'; f.frequency.value = 1400 + Math.random() * 2000;
    env(g, t, 0.002, 0.08 + Math.random() * 0.12, 0.03 + Math.random() * 0.05);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + 0.1);
  }
}
// fine cottura: campanella del timer
export function ding() {
  if (!ready()) return; const t = ctx.currentTime;
  [1318.5, 2637].forEach((fr, k) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = fr; env(g, t, 0.005, k ? 0.05 : 0.2, 1.1);
    o.connect(g).connect(master); o.start(t); o.stop(t + 1.3);
  });
}
