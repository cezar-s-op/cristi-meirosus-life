// Speech without any API: sentences are glued from pre-spoken fragments (web/audio), so subtitles,
// sound and lip movement always match. Meows and purring are synthesised live.
import { PHRASES } from './phrases.js';
const GAP = .09, FPS = 25;
const ORDER = ['iesire', 'mers', 'vede', 'bariera', 'scoate', 'pune', 'mananca', 'poarta', 'aprinde', 'fumeaza', 'stinge', 'inapoi', 'intrare', 'birou', 'asaza'];   // the order he needs them in
const nap = ms => new Promise(r => setTimeout(r, ms));
// Approximate articulation from spelling. Spend more of the recorded envelope on
// vowels, and skip silent stretches so a pause doesn't advance through a word.
function mouthTrack(text, env) {
  const letters = text.toLowerCase().replace(/[^a-zăâîșț]/gu, '');
  const spans = [];
  let duration = 0;
  for (const letter of letters) {
    const open = /[aăâî]/.test(letter), round = /[ou]/.test(letter), spread = /[ei]/.test(letter);
    duration += open || round || spread ? 1.65 : .93;
    spans.push({ end: duration, open, round, spread, close: /[mbp]/.test(letter) });
  }
  const weights = Array.from(env, a => Math.min(1, +a * .42));
  const scale = duration / (weights.reduce((sum, n) => sum + n, 0) || 1);
  let u = 0, index = 0;
  return weights.map(w => {
    u += w * scale;
    while (index < spans.length - 1 && spans[index].end < u) index++;
    return w ? spans[index] : null;
  });
}
export class Voice {
  constructor() { this.data = null; this.buf = new Map(); this.raw = new Map(); this.bag = {}; this.cur = null; this.on = true; this.clock = 0; this.recent = []; }
  async load() { this.data = await (await fetch('audio/voice.json', { cache: 'no-cache' })).json(); }
  start() { if (this.ctx) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}   // iPhone: play even when the ring switch is on silent
    this.ctx = new C(); this.ctx.resume?.(); this.out = this.ctx.createGain(); this.out.gain.value = this.on ? 1 : 0;
    const k = this.ctx.createDynamicsCompressor(); this.out.connect(k).connect(this.ctx.destination); this.ambient(); for (const a of ORDER.slice(0, 3)) this.buffer(a); this.preload(); }
  mute(m) { this.on = !m; if (this.out) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, .05); }
  pause(p) { if (this.ctx) p ? this.ctx.suspend() : this.ctx.resume(); }
  wake() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }   // after a phone call or a locked screen; needs a touch
  // the mp3 as downloaded. no-cache: ask the server whether it changed, so old sound never meets a new voice.json
  bytes(a) { if (!this.raw.has(a)) this.raw.set(a, (async () => { for (let i = 0; ; i++) try { const r = await fetch(`audio/${a}.mp3`, { cache: 'no-cache' }); if (!r.ok) throw r.status; return await r.arrayBuffer(); } catch (e) { if (i === 3) { this.raw.delete(a); throw e; } await nap(400 * 2 ** i); } })());
    return this.raw.get(a); }
  // everything he may say, one file at a time, waiting while he needs one right now. Starts on the start screen
  preload() { return this.pre ||= (async () => { for (const a of new Set([...ORDER, ...Object.keys(this.data)])) { while (this.cur?.wait > 0) await nap(100); await this.bytes(a).catch(() => {}); } })(); }
  buffer(a) { if (!this.ctx) return Promise.resolve(null);
    const b = this.buf.get(a) || this.bytes(a).then(x => this.ctx.decodeAudioData(x.slice(0))).catch(() => { this.buf.delete(a); return null; });   // a failure is not remembered
    this.buf.delete(a); this.buf.set(a, b); if (this.buf.size > 6) this.buf.delete(this.buf.keys().next().value); return b; }
  draw(act, slot) { const k = act + slot, n = PHRASES[act][slot].length; let b = this.bag[k];
    if (!b?.length) { b = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [b[i], b[j]] = [b[j], b[i]]; }
      if (n > 1 && b[n - 1] === this['last' + k]) b.unshift(b.pop()); this.bag[k] = b; }
    return this['last' + k] = b.pop(); }
  say(act) { this.stop(); this.wake(); const parts = ['a', 'b', 'c'].map(s => { const i = this.draw(act, s), [t, d, env] = this.data[act][s][i]; return { text: PHRASES[act][s][i], t, d, env }; });
    let at = .12; for (const p of parts) { p.track = mouthTrack(p.text, p.env); p.at = at; at += p.d + GAP; }
    const cur = this.cur = { act, parts, len: at, t: 0, text: parts.map(p => p.text).join(' '), src: [], wait: this.ctx ? 0 : null };
    if (this.ctx) this.buffer(act).then(b => { cur.got = true; cur.buf = b; });
    return cur; }
  // he starts talking only when the sound is there; without any connection the subtitles go on alone after 10 s
  begin(c) { c.wait = null; if (!c.buf) return; const now = this.ctx.currentTime; c.t0 = now; for (const p of c.parts) { const s = this.ctx.createBufferSource(); s.buffer = c.buf; s.connect(this.out); s.start(now + p.at, p.t, p.d + .02); c.src.push(s); } }
  stop() { if (this.cur) for (const s of this.cur.src) try { s.stop(); } catch {} this.cur = null; }
  get busy() { return !!this.cur; }
  update(dt) { this.sound = null; const c = this.cur; if (!c) return 0;
    if (c.wait !== null) { c.wait += dt; if (c.got ? !c.buf || this.ctx.state === 'running' || c.wait > 2 : c.wait > 10) this.begin(c); return 0; }
    c.t = c.t0 !== undefined && this.ctx.state === 'running' ? this.ctx.currentTime - c.t0 : c.t + dt;
    if (c.t > c.len + .15) { this.stop(); return 0; }
    for (const p of c.parts) { const u = (c.t - p.at) * FPS; if (u >= 0 && u < p.env.length - 1) { const i = u | 0, f = u - i; this.sound = p.track[i + 1]; return (+p.env[i] * (1 - f) + +p.env[i + 1] * f) / 9; } } return 0; }
  // words revealed so far
  words() { const c = this.cur; if (!c || c.wait !== null) return null; let done = 0; for (const p of c.parts) done += p.text.length * Math.min(1, Math.max(0, (c.t - p.at) / p.d)); return { text: c.text, n: Math.round(done) }; }
  meow(pitch = 1, vol = .3, kind = 0) { const x = this.ctx; if (!x || x.state !== 'running' || this.far) return; const t = x.currentTime, d = kind ? .28 : .5 + Math.random() * .35, o = x.createOscillator(), g = x.createGain(), v = x.createOscillator(), vg = x.createGain();
    const f = (560 + Math.random() * 90) * pitch; o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .8, t); o.frequency.linearRampToValueAtTime(f * 1.22, t + d * .32); o.frequency.exponentialRampToValueAtTime(f * .72, t + d);
    v.frequency.value = 26; vg.gain.value = f * .012; v.connect(vg).connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .06); g.gain.setValueAtTime(vol * .85, t + d * .55); g.gain.exponentialRampToValueAtTime(.001, t + d);
    for (const [a, b, q, w] of [[900, 1500, 5, 1], [2300, 2700, 7, .5], [500, 700, 3, .5]]) { const b2 = x.createBiquadFilter(), w2 = x.createGain(); b2.type = 'bandpass'; b2.Q.value = q; b2.frequency.setValueAtTime(a * pitch, t); b2.frequency.linearRampToValueAtTime(b * pitch, t + d * .35); b2.frequency.linearRampToValueAtTime(a * .8 * pitch, t + d); w2.gain.value = w; o.connect(b2).connect(w2).connect(g); }
    g.connect(this.out); o.start(t); v.start(t); o.stop(t + d + .05); v.stop(t + d + .05); }
  noise() { if (this.nb) return this.nb; const n = this.ctx.sampleRate * 3, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = l * .97 + (Math.random() * 2 - 1) * .03; d[i] = l * 6; } return this.nb = b; }
  ambient() { const x = this.ctx, s = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.noise(); s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .05; s.connect(f).connect(g).connect(this.out); s.start(); this.amb = g;
    const p = x.createBufferSource(), pf = x.createBiquadFilter(), pg = x.createGain(), lfo = x.createOscillator(), lg = x.createGain(); this.purr = x.createGain(); p.buffer = this.noise(); p.loop = true; pf.type = 'lowpass'; pf.frequency.value = 240; pg.gain.value = .5; lfo.frequency.value = 24; lg.gain.value = .5; lfo.connect(lg).connect(pg.gain); this.purr.gain.value = 0; p.connect(pf).connect(pg).connect(this.purr).connect(this.out); p.start(); lfo.start(); }
  indoor(v) { this.amb?.gain.setTargetAtTime(v ? .016 : .05, this.ctx.currentTime, .3); }
  setPurr(v) { this.purr?.gain.setTargetAtTime(v, this.ctx.currentTime, .4); }
  click(f = 1800, d = .03, vol = .2) { const x = this.ctx; if (!x) return; const s = x.createBufferSource(), b = x.createBiquadFilter(), g = x.createGain(), t = x.currentTime; s.buffer = this.noise(); b.type = 'highpass'; b.frequency.value = f; g.gain.setValueAtTime(vol * 8, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + d + .02); }
  chirp() { const x = this.ctx; if (!x || x.state !== 'running') return; const n = 2 + Math.random() * 4 | 0, f = 3200 + Math.random() * 1500; for (let i = 0; i < n; i++) { const t = x.currentTime + i * .13, o = x.createOscillator(), g = x.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.35, t + .05); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.018, t + .015); g.gain.exponentialRampToValueAtTime(.0005, t + .09); o.connect(g).connect(this.out); o.start(t); o.stop(t + .1); } }
}
