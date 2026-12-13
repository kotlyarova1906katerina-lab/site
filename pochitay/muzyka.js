/* Музыка для «Плейлиста для чтения».
   Звучат записи настоящих инструментов (рояль Salamander Grand Piano; контрабас, электропианино,
   виолончель, скрипка и струнные из набора MusyngKite), а сами пьесы сочиняются прямо в браузере:
   у каждой своя тональность, гармония, мелодия, темп и название. Ничего не повторяется.
   Подключается к zvuki.js: тот при запуске звука вызывает функции из window.ZVUKI_MUS. */
(function () {
"use strict";
const BASE = document.currentScript ? new URL("zvuk/", document.currentScript.src).href : "zvuk/";

(window.ZVUKI_MUS = window.ZVUKI_MUS || []).push(function (Z) {
const { ctx, L, amp, filt } = Z;
const SR = ctx.sampleRate;
const R = Math.random, RI = n => R() * n | 0, pick = a => a[RI(a.length)], chance = p => R() < p;
const rnd = (a, b) => a + R() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mod = (a, n = 12) => ((a % n) + n) % n;
function wpick(list) { let s = 0; for (const x of list) s += x[1]; let r = R() * s; for (const x of list) if ((r -= x[1]) < 0) return x[0]; return list[0][0]; }
const LOG = window.__MUSLOG;           // для проверки на тестовой странице: сюда пишутся все ноты
const MUTE = (LOG && window.__MUSMUTE) || {};

/* ── инструменты: ноты записаны через малую терцию, промежуточные получаем лёгким сдвигом высоты ── */
const rng = (a, b) => { const r = []; for (let m = a; m <= b; m += 3) r.push(m); return r; };
const SET = { piano: rng(24, 99), bass: rng(28, 58), rhodes: rng(45, 90), cello: rng(36, 72), violin: rng(55, 91), strings: rng(45, 84) };
const GAIN = { piano: .62, bass: .8, rhodes: .8, cello: .8, violin: .62, strings: .5 };
const BUF = {}, LOAD = {};
const decode = ab => new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
function need(list) {                  // true — всё загружено; иначе запускает загрузку
  let ok = true;
  for (const n of list) {
    if (BUF[n]) continue; ok = false;
    if (!LOAD[n]) LOAD[n] = Promise.all(SET[n].map(m => fetch(BASE + n + "/" + m + ".mp3?v=1")
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(decode).then(b => [m, b])))
      .then(a => { const o = {}; a.forEach(([m, b]) => o[m] = b); BUF[n] = o; })
      .catch(() => setTimeout(() => { LOAD[n] = null; }, 5000));
  }
  return ok;
}

/* одна нота: ближайшая запись, сдвиг высоты, громкость и окраска по силе удара, мягкое снятие */
function play(inst, dst, t, m, vel, dur, o = {}) {
  const set = BUF[inst]; if (!set || !(dur > 0)) return;
  m = Math.round(m);
  let s = SET[inst][0]; for (const x of SET[inst]) if (Math.abs(x - m) < Math.abs(s - m)) s = x;
  const buf = set[s], rate = Math.pow(2, (m - s) / 12), len = buf.duration / rate;
  const t1 = Math.max(t, ctx.currentTime);
  if (LOG) LOG.push([inst, +t1.toFixed(3), m, +vel.toFixed(2), +dur.toFixed(2), o.r || ""]);
  const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
  if (o.det && src.detune) src.detune.value = o.det;
  const g = ctx.createGain(), peak = Math.pow(clamp(vel, 0, 1), 1.4) * GAIN[inst] * (o.g || 1) * (MUTE[inst] ?? 1);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = .4;
  lp.frequency.value = o.lp || (inst === "piano" ? 2200 + 10000 * vel * vel : 2600 + 7000 * vel);
  src.connect(lp); lp.connect(g);
  const att = o.att || 0, rel = o.rel || .15;
  if (att) { g.gain.setValueAtTime(0, t1); g.gain.linearRampToValueAtTime(peak, t1 + att); } else g.gain.setValueAtTime(peak, t1);
  const off = Math.max(t1 + att + .02, Math.min(t1 + dur, t1 + len - rel * 4));
  g.gain.setTargetAtTime(0, off, rel);
  const pn = o.pan !== undefined ? o.pan : inst === "piano" ? clamp((m - 62) / 70, -.35, .35) : 0;
  if (pn) { const p = ctx.createStereoPanner(); p.pan.value = pn; g.connect(p); p.connect(dst); } else g.connect(dst);
  src.start(t1); src.stop(Math.min(t1 + len, off + rel * 7));
}
/* длинная нота струнных: записи короткие, поэтому склеиваем перекрывающимися кусками */
function pad(inst, dst, t, m, vel, dur, att, rel, o = {}) {
  const seg = 3.5;
  if (dur <= seg + 1.4) return play(inst, dst, t, m, vel, dur, Object.assign({}, o, { att, rel }));
  for (let s = 0, k = 0; s < dur; s += seg, k++) {
    const left = dur - s, fin = left <= seg + 1.4;
    play(inst, dst, t + s, m, vel, fin ? left : seg + 1.2, Object.assign({}, o, { att: k ? 1.2 : att, rel: fin ? rel : .7 }));
    if (fin) break;
  }
}

/* ── ударные и шорохи синтезируются один раз в буферы ── */
let DR = null;
function mk(sec, fn) { const n = SR * sec | 0, b = ctx.createBuffer(1, n, SR); fn(b.getChannelData(0), n); return b; }
function drums() {
  if (DR) return DR; DR = {};
  DR.kick = mk(.45, (d, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (47 + 90 * Math.exp(-t * 26)) / SR; d[i] = Math.sin(ph) * Math.exp(-t * 7.5) * Math.min(1, t / .002) + (R() * 2 - 1) * Math.exp(-t * 260) * .12; } });
  DR.snare = mk(.35, (d, n) => { let ph = 0, lp = 0, pv = 0; for (let i = 0; i < n; i++) { const t = i / SR, w = R() * 2 - 1; ph += 2 * Math.PI * (190 - 50 * t) / SR; lp += (w - lp) * .4; const hp = lp - pv; pv = lp; d[i] = Math.sin(ph) * Math.exp(-t * 28) * .45 + hp * 1.3 * Math.exp(-t * 15) + lp * .25 * Math.exp(-t * 24); } });
  const hat = dec => (d, n) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / SR, w = R() * 2 - 1, h = w - a; a = w; const h2 = h - b; b = h; d[i] = h2 * .3 * Math.exp(-t * dec); } };
  DR.hat = mk(.1, hat(60)); DR.ohat = mk(.5, hat(9));
  DR.ride = mk(1.6, (d, n) => { const fs = [205.3, 304.4, 369.6, 522.7, 540, 800].map(f => f * 2.3); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; let s = 0; for (const f of fs) s += Math.sin(2 * Math.PI * f * t) > 0 ? 1 : -1; const h = s / 6 + (R() * 2 - 1) * .4, hp = h - p; p = h; d[i] = hp * .22 * (Math.exp(-t * 2.4) * .7 + Math.exp(-t * 35) * .6); } });
  DR.brush = mk(.55, (d, n) => { let lp = 0, p = 0; for (let i = 0; i < n; i++) { const t = i / SR; lp += (R() * 2 - 1 - lp) * .45; const h = lp - p; p = lp; d[i] = h * .7 * Math.min(1, t / .1) * Math.exp(-t * 5); } });
  DR.slap = mk(.25, (d, n) => { let lp = 0, p = 0; for (let i = 0; i < n; i++) { const t = i / SR; lp += (R() * 2 - 1 - lp) * .5; const h = lp - p; p = lp; d[i] = h * Math.exp(-t * 20) * Math.min(1, t / .003); } });
  DR.crack = mk(.012, (d, n) => { for (let i = 0; i < n; i++) d[i] = (R() * 2 - 1) * Math.exp(-i / SR * 500); });
  DR.drop = mk(.05, (d, n) => { for (let i = 0; i < n; i++) d[i] = (R() * 2 - 1) * Math.exp(-i / SR * 90); });
  return DR;
}
function hit(name, dst, t, g, o = {}) {
  const s = ctx.createBufferSource(); s.buffer = drums()[name]; if (o.rate) s.playbackRate.value = o.rate;
  let n = s;
  if (o.f) { const f = ctx.createBiquadFilter(); f.type = o.ft || "lowpass"; f.frequency.value = o.f; if (o.q) f.Q.value = o.q; n.connect(f); n = f; }
  const a = amp(g * (MUTE[name] ?? MUTE.drums ?? 1)); n.connect(a); n = a;
  if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; n.connect(p); n = p; }
  n.connect(dst); s.start(Math.max(t, ctx.currentTime));
  if (LOG) LOG.push(["drum:" + name, +t.toFixed(3)]);
}
/* тёплый синтезаторный «фон» для эмбиента */
function warm(dst, t, m, vel, dur, att, rel) {
  const f = 440 * Math.pow(2, (m - 69) / 12), g = ctx.createGain(), lp = filt("lowpass", 800 + RI(500)), e = t + Math.max(att, dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + att); g.gain.setValueAtTime(vel, e); g.gain.setTargetAtTime(0, e, rel);
  for (const c of [-5, 5]) { const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = f; o.detune.value = c + rnd(-2, 2); o.connect(lp); o.start(t); o.stop(e + rel * 6); }
  lp.connect(g); g.connect(dst);
}

/* ── пространство: импульс зала, затухающий шум, который с каждым мигом темнеет ── */
function ir(sec, pre, damp) {
  const n = SR * sec | 0, b = ctx.createBuffer(2, n, SR), p0 = pre * SR | 0;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let y = 0;
    for (let i = p0; i < n; i++) { const x = (i - p0) / (n - p0), a = Math.min(.95, .08 + damp * x); y = y * a + (R() * 2 - 1) * (1 - a); d[i] = y * Math.pow(1 - x, 2) * Math.sqrt((1 + a) / (1 - a)) * .4; }
  }
  return b;
}
function bus(l, sec, pre, damp, wet, lvl) {
  const ins = amp(lvl), conv = ctx.createConvolver(), w = amp(wet);
  conv.buffer = ir(sec, pre, damp);
  ins.connect(l.gain); ins.connect(w); w.connect(conv); conv.connect(l.gain);
  return ins;
}

/* ── теория: аккорды, лады, голосоведение ── */
const QUAL = { maj: [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], "7": [0, 4, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9],
  "7sus": [0, 5, 7, 10], "6": [0, 4, 7, 9], m6: [0, 3, 7, 9], mmaj7: [0, 3, 7, 11], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], "9": [0, 4, 7, 10, 14],
  m11: [0, 3, 7, 10, 14, 17], "13": [0, 4, 7, 10, 14, 21], "7b9": [0, 4, 7, 10, 13], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], sus2: [0, 2, 7] };
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
const scaleOf = (key, minor) => (minor ? MIN : MAJ).map(i => mod(key + i));
function mkChord(root, q, bass) { return { root: mod(root), q, ivs: QUAL[q], pcs: QUAL[q].map(i => mod(root + i)), bass: mod(bass === undefined ? root : bass) }; }
function setQ(c, q) { c.q = q; c.ivs = QUAL[q]; c.pcs = QUAL[q].map(i => mod(c.root + i)); }
function parseTok(key, tok) { const [a, b] = tok.split("@"), [d, q] = a.split(":"); return mkChord(key + +d, q, b === undefined ? undefined : key + +b); }
function barChords(key, s, beats) { const t = s.trim().split(/\s+/); return t.map((x, i) => Object.assign(parseTok(key, x), { at: i * beats / t.length, beats: beats / t.length })); }
const chordAt = (chs, p) => { let c = chs[0]; for (const x of chs) if (p >= x.at - 1e-6) c = x; return c; };
const chAtFn = prog => (bar, p) => chordAt(prog[mod(bar, prog.length)], p);
/* лад под аккорд: звуки тональности, где звуки аккорда вытесняют соседей на полтона */
function cscale(keyS, c) {
  let s = keyS.slice();
  for (const p of c.pcs) if (!s.includes(p)) { s = s.filter(x => mod(x - p) !== 1 && mod(p - x) !== 1); s.push(p); }
  return s;
}
const TENS = new Set(["maj7", "maj9", "6", "m7", "m9", "m6", "m11", "7", "9", "13", "add9", "madd9", "mmaj7"]);
function tones(c, jazz) {   // опорные звуки для сильных долей (в джазе — с ноной и терцдецимой)
  const s = c.pcs.slice();
  if (jazz && TENS.has(c.q) && !s.includes(mod(c.root + 2))) s.push(mod(c.root + 2));
  if (jazz && (c.q === "7" || c.q === "9" || c.q === "13") && !s.includes(mod(c.root + 9))) s.push(mod(c.root + 9));
  return s;
}
const isIn = (m, set) => set.indexOf(mod(m)) >= 0;
const clean = (set, c) => { const r = set.filter(x => !(c.pcs.includes(mod(x - 1)) && mod(x - 1) !== c.root)); return r.length ? r : set; };
function snap(m, set, dir) {
  for (let k = 0; k < 12; k++) {
    const a = dir < 0 ? m - k : m + k, b = dir < 0 ? m + k : m - k;
    if (isIn(a, set)) return a; if (isIn(b, set)) return b;
  }
  return m;
}
function step(m, n, set) { let x = m; const d = Math.sign(n); for (let i = 0; i < Math.abs(n); i++) { let k = 0; do { x += d; k++; } while (!isIn(x, set) && k < 12); } return x; }
const near = (pc, ref) => ref + mod(pc - ref + 6) - 6;
/* контур мелодии: в основном шаги, после скачка — шаг назад, не больше 4 шагов в одну сторону */
function contour(n, bias) {
  const c = []; let run = 0, d = bias ? Math.sign(bias) : chance(.5) ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const pv = c[i - 1] || 0; let x;
    if (Math.abs(pv) >= 2) x = -Math.sign(pv);
    else { if (chance(.28) || run > 3) { d = -d; run = 0; } x = d * wpick([[1, 6], [2, 2], [3, .7], [0, .8]]); if (bias && chance(.2)) x = Math.sign(bias) * (Math.abs(x) || 1); }
    run++; c.push(x);
  }
  return c;
}
/* расположение аккорда из набора форм (интервалы от основного тона), ближе к предыдущему */
function voice(c, shapes, lo, hi, prev) {
  let best = null, bc = 1e9;
  for (const sh of shapes) for (let b = c.root; b < 110; b += 12) {
    const v = sh.map(i => b + i);
    if (v[0] < lo || v[v.length - 1] > hi) continue;
    let cost = 0;
    if (prev) for (let i = 0; i < v.length; i++) cost += Math.abs(v[i] - prev[Math.min(i, prev.length - 1)]);
    else cost = Math.abs((v[0] + v[v.length - 1]) / 2 - (lo + hi) / 2);
    cost += R() * 1.5;
    if (cost < bc) { bc = cost; best = v; }
  }
  return best || shapes[0].map(i => c.root + 48 + i);
}
function invs(ivs, n) {    // обращения в тесном расположении (не больше n звуков)
  let base = ivs.filter(i => i < 12);
  if (n && base.length > n) base = base.filter(i => i !== 7).slice(0, n);
  const out = [];
  for (let k = 0; k < base.length; k++) out.push(base.slice(k).concat(base.slice(0, k).map(i => i + 12)));
  return out;
}
/* широкое арпеджио левой руки: бас и звуки аккорда вверх примерно на две октавы */
function spreadV(c, lo) {
  let b = near(c.bass, lo + 6); while (b < lo) b += 12; while (b > lo + 11) b -= 12;
  const v = [b]; let x = b;
  for (const w of [7, 5, 4, 5]) { let y = snap(x + w, c.pcs, 1); if (y <= x) y = snap(x + 1, c.pcs, 1); v.push(y); x = y; }
  return v;
}
const ROOTLESS = {
  maj7: [[4, 7, 11, 14], [11, 14, 16, 19]], maj9: [[4, 7, 11, 14], [11, 14, 16, 19]], "6": [[4, 7, 9, 14], [9, 14, 16, 19]],
  m7: [[3, 7, 10, 14], [10, 14, 15, 19]], m9: [[3, 7, 10, 14], [10, 14, 15, 19]], m6: [[3, 7, 9, 14], [9, 14, 15, 19]], m11: [[3, 5, 10, 14], [10, 14, 15, 17]],
  "7": [[4, 9, 10, 14], [10, 14, 16, 21]], "9": [[4, 9, 10, 14], [10, 14, 16, 21]], "13": [[4, 9, 10, 14], [10, 14, 16, 21]], "7b9": [[4, 8, 10, 13], [10, 13, 16, 20]],
  "7sus": [[5, 7, 10, 14], [10, 14, 17, 19]], m7b5: [[3, 6, 10, 12], [10, 12, 15, 18]], dim7: [[3, 6, 9, 12], [6, 9, 12, 15]],
  mmaj7: [[3, 7, 11, 14], [11, 14, 15, 19]], add9: [[4, 7, 14], [7, 14, 16]], madd9: [[3, 7, 14], [7, 14, 15]], maj: [[4, 7, 12], [7, 12, 16]], m: [[3, 7, 12], [7, 12, 15]], sus2: [[2, 7, 12], [7, 12, 14]]
};
const swing = (p, s) => { const w = Math.floor(p), f = p - w; return w + (f <= .5 ? f / .5 * s : s + (f - .5) / .5 * (1 - s)); };
const hum = s => (R() - .5) * s;

/* ── названия ── */
const KMAJ = ["до", "ре-бемоль", "ре", "ми-бемоль", "ми", "фа", "фа-диез", "соль", "ля-бемоль", "ля", "си-бемоль", "си"];
const KMIN = ["до", "до-диез", "ре", "ми-бемоль", "ми", "фа", "фа-диез", "соль", "соль-диез", "ля", "си-бемоль", "си"];
const keyName = (k, minor) => (minor ? KMIN : KMAJ)[mod(k)] + (minor ? " минор" : " мажор");
const used = {};
function name(group, list) { const u = used[group] = used[group] || []; let pool = list.filter(x => !u.includes(x)); if (!pool.length) { u.length = 0; pool = list; } const x = pick(pool); u.push(x); return x; }
const T_JAZZ = ["Кофейня на углу", "Дождь по витрине", "Столик у окна", "Корица и капучино", "Мокрые зонты", "Тёплый свет лампы", "Ночной бариста", "Пятничный дождь", "Двойной эспрессо", "Последний трамвай", "Джаз для двоих", "Закладка в книге", "Глинтвейн и ноябрь", "Сахар на блюдце"];
const T_LOFI = ["снег за окном", "конспект в два ночи", "какао и закладка", "общага, третий этаж", "последняя глава", "тихий читальный зал", "ночной автобус", "пледик", "бася спит на конспектах", "чай остыл", "наушники и дождь", "до экзамена три дня", "окно в декабрь", "глава ещё одна"];
const T_DARK = ["Свечи в библиотеке", "Латынь при луне", "Старый кампус", "Письмо без подписи", "Осколки витража", "Пепел на страницах", "Шёпот архива", "Ночь перед экзаменом", "Северное крыло", "Пыль на корешках", "Перо и чернила", "Часы на башне"];
const T_AMB = ["Тихий час", "Туман над рекой", "Медленный снег", "Свет из окна", "Глубокое чтение", "Пустой зал", "Утро без будильника", "Дыхание страниц", "Тёплый плед", "Облака над городом", "Звёзды над крышей", "Тишина между строк"];

/* ── «движок» настроения: по тактам расписывает пьесы, потом паузу, потом новую пьесу ── */
const MUS = [];
const NOW = { name: "", title: "", state: "" };
function say(nm, title, state) {
  Object.assign(NOW, { name: nm, title, state });
  try { window.dispatchEvent(new CustomEvent("zvuki-now", { detail: Object.assign({}, NOW) })); } catch (e) {}
}
function drop(p, t) { p.out.gain.setTargetAtTime(0, t, .3); setTimeout(() => { try { p.out.disconnect(); } catch (e) {} }, 4000); }
function mood(nm, cfg) {
  const l = L[nm] = { gain: amp(0) }; MUS.push(nm);
  let built = false, piece = null, at = 0, lastT = -9, skip = false;
  l.skip = () => { skip = true; };
  l.tick = (t0, dt) => {
    if (!built) { cfg.build(l); built = true; }
    if (t0 - lastT > 1.5 && piece) { drop(piece, t0); piece = null; at = 0; }  // музыку снова включили — начинаем новую пьесу
    lastT = t0;
    if (cfg.bg) cfg.bg(t0, dt);
    if (!need(cfg.insts)) { if (NOW.name !== nm || NOW.state !== "load") say(nm, "", "load"); return; }
    if (skip) { skip = false; if (piece) { drop(piece, t0); piece = null; at = t0 + .8; } }
    const hor = t0 + dt + 1.4;
    for (let guard = 0; guard < 64; guard++) {
      if (!piece) {
        if (at < t0) at = t0 + .2;
        piece = cfg.piece(); piece.i = 0; piece.out = amp(1); piece.out.connect(cfg.out);
        if (piece.init) piece.init(piece.out);
        const p = piece;
        setTimeout(() => { if (l.on && piece === p) say(nm, p.title, "play"); }, Math.max(0, at - ctx.currentTime) * 1000);
      }
      if (at >= hor) break;
      if (piece.i >= piece.n) {
        const old = piece; setTimeout(() => { try { old.out.disconnect(); } catch (e) {} }, (at - ctx.currentTime + 20) * 1000);
        at += piece.gap || 2.5; piece = null; continue;
      }
      at += piece.bar(piece.i++, at);
    }
  };
}

/* ══════════ Джаз в кофейне под дождь: рояль, контрабас, щётки ══════════ */
const JAZZ = [
  { bars: ["0:maj7", "9:m7", "2:m7", "7:7", "4:m7", "9:7", "2:m7", "7:7", "0:maj7", "0:7", "5:maj7", "5:m7 10:7", "4:m7 9:7", "2:m7 7:7", "0:maj7 9:m7", "2:m7 7:7"] },
  { bars: ["0:maj7", "7:m7 0:7", "5:maj7", "5:m7 10:7", "0:maj7 9:m7", "2:m7 7:7", "4:m7 9:7", "2:m7 7:7", "0:maj7", "7:m7 0:7", "5:maj7", "5:m7 10:7", "4:m7 9:7", "2:m7 7:7", "0:6", "2:m7 7:7"], slow: true },
  { bars: ["2:m7", "7:7", "0:maj7", "5:maj7", "11:m7b5", "4:7", "9:m7", "9:m7", "2:m7", "7:7", "0:maj7", "5:maj7", "11:m7b5", "4:7", "9:m7", "11:m7b5 4:7"], end: "9:m9", rel: true },
  { bars: ["0:m7", "0:m7", "5:m7", "5:m7", "2:m7b5", "7:7", "0:m7", "0:m7", "5:m7", "10:7", "3:maj7", "8:maj7", "2:m7b5", "7:7", "0:m7", "2:m7b5 7:7"], minor: true },
  { bars: ["0:7", "5:7", "0:7", "7:m7 0:7", "5:7", "6:dim7", "0:7", "9:7", "2:m7", "7:7", "0:7 9:7", "2:m7 7:7"], end: "0:6" },
  { bars: ["5:maj7", "4:m7", "2:m7", "0:maj7", "11:m7b5", "4:7", "9:m7", "7:m7 0:7", "5:maj7", "4:m7 9:7", "2:m7 7:7", "4:m7 9:7", "2:m7", "7:7", "0:maj7", "2:m7 7:7"], slow: true }
];
const JR = [[[0, 1.5], [1.5, .5], [2, 1], [3, 1], [4, 3]], [[.5, .5], [1, .5], [1.5, 1], [2.5, 1.5], [4.5, .5], [5, 2.5]], [[0, 1], [1, 1], [2, .5], [2.5, 1.5], [5, .5], [5.5, .5], [6, 1.5]],
  [[1, .5], [1.5, .5], [2, .5], [2.5, .5], [3, 2], [6, .5], [6.5, 1.5]], [[0, 3], [3, .5], [3.5, .5], [4, 1], [5, 2.5]], [[0, .5], [.5, .5], [1, .5], [1.5, 2.5], [4.5, .5], [5, .5], [5.5, .5], [6, 1.5]]];
const JX = [[[0, 2], [2, .5], [2.5, .5], [3, 3]], [[.5, .5], [1, 1], [2, 4]], [[0, 1], [1, 1], [2, 4.5]], [[1.5, .5], [2, .5], [2.5, .5], [3, 1], [4, 3]], [[0, 4], [4.5, .5], [5, 2]]];
const JE = [[[0, .5], [.5, .5], [1, 3]], [[0, 1], [1, 1], [2, 2.5]], [[0, 3.5]], [[.5, .5], [1, .5], [1.5, 2.5]]];
const C1 = { slow: [[[0, 3.6]], [[0, 1.6], [2, 1.8]], [[0, 2.8], [3.5, .5, "n"]]],
  mid: [[[0, 1.3], [1.5, 2.2]], [[1, .7], [2.5, 1.3]], [[0, .8], [2, .8], [3.5, .5, "n"]], [[.5, 1.4], [2.5, 1.3]], [[0, 2], [2.5, 1.2]], [[1.5, 2.3]], [[0, .7], [1.5, .7], [3, .9]]] };
const C2 = [[[0, 1.7, 0], [2, 1.8, 1]], [[0, 1.3, 0], [1.5, 2.3, 1]], [[.5, 1.3, 0], [2, 1.6, 1]], [[0, 1.6, 0], [2.5, 1.3, 1]]];

function jazzHead(prog, keyS) {
  const N = prog.length, chAt = chAtFn(prog), out = prog.map(() => []);
  const seq = N >= 16 ? ["A", "x", "A", "x", "B", "x", "A", "E"] : ["A", "x", "A", "x", "B", "E"];
  const rA = pick(JR), rB = pick(JR.filter(r => r !== rA));
  const mot = { A: [rA, contour(rA.length)], B: [rB, contour(rB.length)] }, role = { A: 1 + RI(3), B: 1 + RI(3) };
  let m = 74;
  seq.forEach((s, ci) => {
    const k = ci * 2, motif = s === "A" || s === "B";
    const rh = motif ? mot[s][0] : pick(s === "E" ? JE : JX), cn = motif ? mot[s][1] : contour(rh.length, -1);
    rh.forEach(([p, d], j) => {
      const bar = k + Math.floor(p / 4); if (bar >= N) return;
      const c = chAt(bar, p % 4), S = cscale(keyS, c), Tn = clean(tones(c, 1), c);
      if (j === 0 && motif) m = near(mod(c.root + c.ivs[Math.min(role[s], c.ivs.length - 1)]), 74);
      else { let st = cn[j]; if (m > 84 && st > 0) st = -st; if (m < 65 && st < 0) st = -st; m = step(m, st, S); }
      if ((p % 1 === 0 && d >= 1) || d >= 1.5) m = snap(m, Tn, cn[j] || 1);
      if (s === "E" && j === rh.length - 1) { const h = chAt(k, 0); m = snap(m, [h.root, h.pcs[1], h.pcs[2]], -1); }
      m = clamp(m, 62, 87); if (!isIn(m, S)) m = snap(m, S, 0);
      out[bar].push({ p: p % 4, d: d * .96, m, v: rnd(.5, .58) + (d >= 1 ? .04 : 0) });
    });
  });
  return out;
}
function jazzSolo(prog, keyS, dens) {
  const N = prog.length, chAt = chAtFn(prog), out = prog.map(() => []);
  let m = 72;
  for (let k = 0; k < N; k += 2) {
    const kind = wpick([["lick", .6 * dens], ["rest", .3], ["long", .25 * dens]]);
    if (kind === "rest") continue;
    const push = (p, d, x, v) => { const b = k + Math.floor(p / 4); if (b < N) out[b].push({ p: p % 4, d, m: x, v }); };
    if (kind === "long") {
      let p = pick([0, .5, 1]);
      for (let j = 0, n = 2 + RI(2); j < n && p < 7; j++) {
        const c = chAt(k + Math.floor(p / 4), p % 4); m = clamp(snap(step(m, pick([-2, -1, 1, 2]), cscale(keyS, c)), clean(tones(c, 1), c), 0), 64, 85);
        const d = pick([1, 1.5, 2]); push(p, d * .95, m, rnd(.5, .58)); p += d + pick([0, .5]);
      }
      continue;
    }
    let p = pick([0, .5, 1, 1.5]), d = chance(.5) ? 1 : -1;
    const n = 5 + RI(8);
    for (let j = 0; j < n && p < 7.5; j++, p += .5) {
      const c = chAt(k + Math.floor(p / 4), p % 4), S = cscale(keyS, c), Tn = clean(tones(c, 1), c);
      if (chance(.2)) d = -d; if (m > 84) d = -1; if (m < 64) d = 1;
      m = step(m, d * (chance(.15) ? 2 : 1), S);
      const last = j === n - 1 || p >= 7;
      if (p % 1 === 0 || last) m = snap(m, Tn, d);
      else if (chance(.22)) { const q = p + .5, c2 = chAt(k + Math.floor(q / 4), q % 4); m = snap(m + d, tones(c2, 1), d) - d; }  // хроматический подход к следующей доле
      push(p, last ? pick([1, 1.5]) : .45, m, (p % 1 ? .56 : .5) + rnd(0, .07));
      if (last) break;
    }
  }
  return out;
}
function walk(b, nextC, keyS, feel, last) {
  const ev = [];
  b.ch.forEach((c, ci) => {
    const nc = b.ch[ci + 1] || nextC, S = cscale(keyS, c), n = Math.round(c.beats);
    let r = near(c.bass, last); while (r > 48) r -= 12; while (r < 28) r += 12;
    if (feel === 2) {
      ev.push({ p: c.at, m: r, d: Math.min(2, c.beats) - .1, v: .78 }); last = r;
      if (n >= 4) { const f = r + 7 > 50 ? r - 5 : r + 7; ev.push({ p: c.at + 2, m: f, d: 1.9, v: .66 }); last = f; }
      return;
    }
    let tg = near(nc.bass, r); while (tg > 50) tg -= 12; while (tg < 28) tg += 12;
    let app = pick([tg - 1, tg + 1, tg + 1, tg + (tg + 7 > 50 ? -5 : 7)]);
    const notes = [r];
    if (n >= 3) {
      const dir = Math.sign(app - r) || (chance(.5) ? 1 : -1); let x = r;
      for (let k = 1; k < n - 1; k++) {
        let y = chance(.55) ? snap(x + dir * 3, c.pcs, dir) : step(x, dir, S);
        if (y === x) y = step(x, dir, S);
        if (y === app) y = step(y, -dir, S);
        y = clamp(y, 28, 52); notes.push(y); x = y;
      }
      if (app === x) app = x + (x < tg ? 2 : -2);
    }
    if (n >= 2) notes.push(clamp(app, 28, 55));
    notes.forEach((m, k) => ev.push({ p: c.at + k, m, d: .9, v: k === 0 ? .8 : rnd(.64, .72) }));
    last = notes[notes.length - 1];
  });
  return { ev, last };
}
function jazzPiece() {
  const P = pick(JAZZ), minor = !!P.minor;
  const key = minor ? pick([2, 7, 0, 5, 9]) : pick([5, 10, 3, 8, 0, 7, 2]);
  const spb = 60 / (P.slow ? rnd(64, 74) : rnd(80, 96)), sw = rnd(.6, .65), keyS = scaleOf(key, minor);
  const prog = P.bars.map(s => barChords(key, s, 4)), N = prog.length;
  const flat = []; prog.forEach(b => b.forEach(c => flat.push(c)));
  flat.forEach((c, i) => { const nx = flat[(i + 1) % flat.length]; if (c.q === "7" && /^m(?!aj)/.test(nx.q)) setQ(c, "7b9"); });  // доминанта в минор — с малой ноной
  const endC = barChords(key, P.end || (minor ? "0:m9" : "0:maj9"), 6);
  const plan = [], add = (sec, k) => plan.push({ sec, k, ch: sec === "end" ? endC : prog[k] });
  for (let k = N - 4; k < N; k++) add("intro", k);
  ["head", "solo", "out"].forEach(s => { for (let k = 0; k < N; k++) add(s, k); });
  add("end", 0);
  let pv = null; plan.forEach(b => b.vo = b.ch.map(c => (pv = voice(c, ROOTLESS[c.q] || ROOTLESS.maj7, 50, 77, pv))));
  const head = jazzHead(prog, keyS), solo = jazzSolo(prog, keyS, 1), fills = jazzSolo(prog, keyS, .4);
  let bl = 40;
  plan.forEach((b, i) => {
    const nb = plan[i + 1];
    if (b.sec === "end") {
      const c = b.ch[0], top = [];
      for (let x = 72; x < 92 && top.length < 4; x++) if (isIn(x, tones(c, 1)) && x > b.vo[0][b.vo[0].length - 1] + 2) top.push(x);
      b.comp = [{ p: 0, d: 6, notes: b.vo[0], v: .4, st: .06 }];
      b.mel = top.map((m, j) => ({ p: .5 + j * .33, d: 5.5 - j * .33, m, v: .46 - j * .03 }));
      b.bass = [{ p: 0, m: near(c.root, 36), d: 6, v: .75 }];
      return;
    }
    const pat = b.ch.length > 1 ? pick(C2) : pick(P.slow || b.sec === "intro" ? C1.slow : C1.mid);
    b.comp = [];
    pat.forEach(([p, d, w]) => {
      if (p === 0 && b.skip0) return;
      let notes = b.vo[w || 0];
      if (w === "n") { if (!nb || nb.sec === "end") return; notes = nb.vo[0]; nb.skip0 = true; }
      if (notes) b.comp.push({ p, d, notes, v: rnd(.34, .42), st: chance(.3) ? .012 : .004 });
    });
    b.mel = b.sec === "solo" ? solo[b.k] : b.sec === "intro" ? fills[b.k] : head[b.k];
    if (b.sec === "intro") { b.bass = []; return; }
    const w = walk(b, (nb && nb.sec !== "end" ? nb.ch : endC)[0], keyS, b.sec === "head" && b.k < N / 2 ? 2 : 4, bl);
    b.bass = w.ev; bl = w.last;
  });
  return {
    title: name("jazz", T_JAZZ) + " · " + (P.rel ? keyName(key + 9, true) : keyName(key, minor)), n: plan.length, gap: 3.5,
    bar(i, t) {
      const b = plan[i], end = b.sec === "end", out = this.out;
      const sp = spb * (end ? 1.35 : i === plan.length - 2 ? 1.07 : 1), T = p => t + swing(p, sw) * sp;
      b.comp.forEach(e => e.notes.forEach((m, j) => play("piano", out, T(e.p) + j * e.st + hum(.01), m, e.v * rnd(.92, 1.06), e.d * sp, { rel: end ? 1.4 : .1 })));
      b.bass.forEach(e => play("bass", out, T(e.p) + hum(.008), e.m, e.v, e.d * sp, { rel: end ? 1 : .07, lp: 1500 }));
      b.mel.forEach(e => play("piano", out, T(e.p) + hum(.012), e.m, e.v, e.d * sp, { rel: end ? 1.4 : .14, r: "mel" }));
      if (b.sec === "head" || b.sec === "solo" || b.sec === "out") {
        for (let q = 0; q < 4; q++) {
          hit("brush", out, T(q) - .03, .7 + (q % 2) * .14, { f: 6500, pan: -.15 });
          if (q % 2) { hit("slap", out, T(q), .6, { f: 5200, pan: .1 }); hit("hat", out, T(q) + .004, .35, { pan: .3 }); }
        }
        if (b.sec !== "head") [[0, .28], [1, .33], [1.5, .18], [2, .28], [3, .33], [3.5, .18]].forEach(([p, v]) => hit("ride", out, T(p), v * rnd(.85, 1.1), { pan: .35 }));
      }
      if (end) { hit("ride", out, t, .28, { pan: .35 }); hit("brush", out, t, .5, { f: 6000 }); }
      return (end ? 6 : 4) * sp;
    }
  };
}
mood("jazz", {
  insts: ["piano", "bass"],
  build(l) {
    this.out = bus(l, 2.2, .012, .6, .2, .85);
    // тихий дождь по стеклу кофейни
    const rain = amp(MUTE.rain ?? 1); rain.connect(l.gain); this.rain = rain;
    Z.chain(Z.loop(Z.W.pink, .9), filt("lowpass", 1100), amp(.12), rain);
    Z.chain(Z.loop(Z.W.white), filt("highpass", 700), filt("lowpass", 4800), amp(.025), rain);
  },
  bg(t0, dt) {
    for (let t = t0 - Math.log(R()) / 5; t < t0 + dt; t -= Math.log(R()) / 5)
      hit("drop", this.rain, t, rnd(.02, .06), { f: rnd(1500, 5000), ft: "bandpass", q: 4, pan: rnd(-.7, .7) });
  },
  piece: jazzPiece
});

/* ══════════ Классика для чтения: рояль соло ══════════ */
const RM = { I: "0:maj", ii: "2:m", iii: "4:m", IV: "5:maj", V: "7:maj", vi: "9:m", vii: "11:dim", V7: "7:7", ii7: "2:m7", iii7: "4:m7", vi7: "9:m7", Imaj7: "0:maj7", IVmaj7: "5:maj7",
  "V/V": "2:7", "V/vi": "4:7", "V/ii": "9:7", "V/IV": "0:7", iv: "5:m", "vii7/V": "6:dim7", IVp: "5:maj@0", V7p: "7:7@0" };
const RN = { i: "0:m", "iiø": "2:m7b5", iio: "2:dim", III: "3:maj", iv: "5:m", v: "7:m", V: "7:maj", V7: "7:7", VI: "8:maj", VII: "10:maj", "viio7": "11:dim7", iv7: "5:m7", "V/III": "10:7", ivp: "5:m@0", V7p: "7:7@0" };
const PH = {
  maj: {
    O: [["I", "IV", "I", "V"], ["I", "vi", "ii", "V"], ["I", "V/vi vi", "IV", "V"], ["I", "iii", "IV", "V"], ["I", "IV", "ii V/V", "V"], ["I", "ii", "V/V", "V"], ["vi", "IV", "I", "V"]],
    C: [["I", "IV", "V7", "I"], ["vi", "ii", "V7", "I"], ["IV", "I", "ii V7", "I"], ["I", "vi", "ii V7", "I"], ["iii", "vi", "ii V7", "I"], ["IV", "V/vi vi", "ii V7", "I"]],
    M: [["vi", "iii", "IV", "I"], ["vi", "ii", "V", "I"], ["IV", "iii", "ii", "V"], ["V/vi", "vi", "V/V", "V"], ["ii", "V", "iii", "vi"], ["IV", "iv", "I", "V"]],
    K: [["IV", "iv", "I", "I"], ["ii", "V7", "I", "I"], ["IVp", "V7p", "I", "I"]]
  },
  min: {
    O: [["i", "iv", "i", "V"], ["i", "VI", "iv", "V"], ["i", "VII", "VI", "V"], ["i", "iiø", "V", "V"], ["i", "III", "iv", "V"]],
    C: [["i", "iv", "V7", "i"], ["VI", "iv", "V7", "i"], ["VI", "iiø", "V7", "i"], ["iv", "i", "V7", "i"], ["III", "VI", "iiø V7", "i"]],
    M: [["III", "VII", "i", "V"], ["III", "VI", "VII", "III"], ["iv", "VII", "III", "VI"], ["VI", "VII", "i", "V"]],
    K: [["iv", "V7", "i", "i"], ["ivp", "V7p", "i", "i"]]
  },
  waltz: { A: ["IVmaj7", "Imaj7", "IVmaj7", "Imaj7"], B: [["ii7", "iii7", "IVmaj7", "Imaj7"], ["vi7", "iii7", "IVmaj7", "V"], ["ii7", "V", "Imaj7", "vi7"], ["IVmaj7", "iii7", "ii7", "Imaj7"], ["vi7", "ii7", "IVmaj7", "IVmaj7"]] }
};
const FORMS = [["O", "C", "O", "C", "M", "C"], ["O", "C", "M", "C", "O", "C"], ["O", "C", "M", "O", "C"]];
const CELLS = {
  noct: [[[0, 3], [3, 3]], [[0, 2], [2, 1], [3, 3]], [[0, 1], [1, 1], [2, 1], [3, 3]], [[0, 4], [4, 1], [5, 1]], [[0, 1.5], [1.5, .5], [2, 1], [3, 2], [5, 1]], [[0, 3], [3, 1], [4, 1], [5, 1]]],
  noctC: [[[0, 6]], [[0, 3], [3, 3]], [[0, 2], [2, 1], [3, 3]]],
  waltz: [[[0, 3]], [[1, 2]], [[0, 2], [2, 1]], [[1, 1], [2, 1]], [[0, 1], [1, 2]]],
  waltzC: [[[0, 3]], [[0, 2], [2, 1]]],
  alberti: [[[0, 1], [1, 1], [2, 1.5], [3.5, .5]], [[0, 2], [2, 1], [3, 1]], [[0, .5], [.5, .5], [1, 1], [2, 2]], [[0, 1.5], [1.5, .5], [2, .5], [2.5, .5], [3, 1]], [[0, 1], [1, .5], [1.5, .5], [2, 1], [3, 1]], [[0, 3], [3, 1]]],
  albertiC: [[[0, 2], [2, 2]], [[0, 4]], [[0, 1], [1, 1], [2, 2]]],
  dark4: [[[0, 2], [2, 2]], [[0, 3], [3, 1]], [[0, 1], [1, 1], [2, 2]], [[0, 4]], [[0, 1.5], [1.5, .5], [2, 2]]],
  dark4C: [[[0, 4]], [[0, 2], [2, 2]]],
  dark3: [[[0, 2], [2, 1]], [[0, 3]], [[0, 1], [1, 2]], [[0, 1.5], [1.5, .5], [2, 1]]],
  dark3C: [[[0, 3]]]
};
/* мелодия по фразам: опорные звуки на сильных долях, арка регистра, каденции, задержания;
   повторная фраза (та же гармония) повторяет и мелодию — так рождается тема */
function classMel(bars, o) {
  const key = o.keyS[0], center = (o.lo + o.hi) / 2, memo = {};
  let m = near(mod(key + (o.minor ? 3 : 4)), center | 0);
  bars.forEach((b, i) => {
    b.mel = [];
    if (i < (o.intro || 0) || b.tail) return;
    const mk = b.L + ":" + b.j + ":" + b.tok;
    if (memo[mk] && !b.end && chance(.85)) { b.mel = memo[mk].map(e => Object.assign({}, e)); if (b.mel.length) m = b.mel[b.mel.length - 1].m; return; }
    if (o.rest && !b.end && chance(o.rest)) { memo[mk] = []; return; }
    const cell = b.end ? pick(o.cads) : pick(o.cells);
    const arch = center + 4 * Math.sin(Math.PI * (b.j + .5) / 4) - 2;
    const cn = contour(cell.length, m > arch + 3 ? -1 : m < arch - 3 ? 1 : 0);
    cell.forEach(([p, d], j) => {
      const c = chordAt(b.ch, p), S = cscale(o.keyS, c), Tn = clean(c.pcs, c);
      if (i > (o.intro || 0) || j > 0) m = step(m, cn[j], S);
      const strong = o.strong.includes(p) || d >= o.long;
      if (strong) m = snap(m, Tn, cn[j] || 1);
      if (b.end && j === cell.length - 1) {
        const tg = b.cad === "fin" ? [key] : b.cad === "half" ? [mod(key + 7), mod(key + 2), mod(key + 11)] : [key, mod(key + (o.minor ? 3 : 4)), mod(key + 7)];
        const ok = tg.filter(x => Tn.includes(x)); m = snap(m, ok.length ? ok : Tn, -1);
      }
      if (m > o.hi) m = snap(m - 12 < o.lo ? o.hi : m - 5, strong ? Tn : S, -1);
      if (m < o.lo) m = snap(m + 5, strong ? Tn : S, 1);
      const v = .47 + .1 * Math.sin(Math.PI * (b.j + p / (o.meter || 4)) / 4) + rnd(-.02, .03);
      if (strong && d >= o.long && !b.end && o.appog && chance(o.appog)) {       // задержание: звук выше, потом разрешение вниз
        const up = step(m, 1, S); b.mel.push({ p, d: d / 2, m: up, v: v + .04 }, { p: p + d / 2, d: d / 2, m, v: v - .05 });
      } else {
        if (o.grace && d >= o.long && p > 0 && chance(o.grace)) b.mel.push({ p: p - .18, d: .2, m: step(m, 1, S), v: v - .1 });
        b.mel.push({ p, d, m, v });
      }
    });
    memo[mk] = b.mel.map(e => Object.assign({}, e));
  });
}
function classicForm(minor, prelude) {
  const B = PH[minor ? "min" : "maj"], F = pick(FORMS), memo = {}, bars = [];
  F.forEach((Lt, pi) => {
    const seq = memo[Lt] && (Lt === "O" || chance(.6)) ? memo[Lt] : pick(B[Lt]); memo[Lt] = memo[Lt] || seq;
    seq.forEach((tok, j) => {
      const lastTok = seq[3].split(" ").pop();
      bars.push({ tok, L: Lt, j, end: j === 3, cad: j === 3 ? (/^(I|i)$/.test(lastTok) ? "auth" : "half") : "" });
    });
  });
  const K = pick(B.K); K.forEach((tok, j) => bars.push({ tok, L: "K", j, end: j === K.length - 2, cad: j === K.length - 2 ? "fin" : "", tail: j === K.length - 1 }));
  if (prelude) bars.forEach(b => { b.tok = b.tok.split(" ").map(x => x === "V" && chance(.6) ? "V7" : x === "ii" && chance(.5) ? "ii7" : x).join(" "); });
  return bars;
}
function classicPiece() {
  const style = window.__MUSSTYLE || pick(["noct", "waltz", "alberti", "prelude"]);
  const minor = style !== "waltz" && chance(.28);
  const key = pick({ noct: minor ? [1, 10, 4] : [3, 1, 8, 11, 6], waltz: [2, 7, 0, 5], alberti: minor ? [9, 2, 7] : [0, 5, 7, 10, 2], prelude: minor ? [0, 9, 4, 2] : [0, 2, 7, 5, 4] }[style]);
  const meter = style === "noct" ? 6 : style === "waltz" ? 3 : 4;
  const spb = 60 / (style === "noct" ? rnd(100, 116) : style === "waltz" ? rnd(62, 72) : style === "alberti" ? rnd(66, 76) : rnd(58, 66));
  const keyS = scaleOf(key, minor), RX = minor ? RN : RM;
  let bars;
  if (style === "waltz") {
    bars = []; const B1 = pick(PH.waltz.B), B2 = pick(PH.waltz.B);
    [["A", PH.waltz.A], ["A", PH.waltz.A], ["B", B1], ["A", PH.waltz.A], ["C", B2], ["A", PH.waltz.A]].forEach(([Lt, seq], pi) =>
      seq.forEach((tok, j) => bars.push({ tok, L: Lt, j, end: j === 3, cad: j === 3 ? (pi === 5 ? "fin" : "auth") : "" })));
    bars.push({ tok: "IVmaj7", L: "K", j: 0, end: false, cad: "" }, { tok: "Imaj7", L: "K", j: 1, end: false, cad: "", tail: true });
  } else bars = classicForm(minor, style === "prelude");
  bars.forEach(b => { b.ch = barChords(key, b.tok.split(" ").map(x => RX[x]).join(" "), meter); });
  const NB = bars.length;
  if (style === "noct") classMel(bars, { keyS, minor, lo: 67, hi: 88, cells: CELLS.noct, cads: CELLS.noctC, strong: [0, 3], long: 3, appog: .2, grace: .15, meter: 6 });
  if (style === "waltz") classMel(bars, { keyS, minor, lo: 71, hi: 88, cells: CELLS.waltz, cads: CELLS.waltzC, strong: [0, 1], long: 2, rest: .15, intro: 2, meter: 3 });
  if (style === "alberti") classMel(bars, { keyS, minor, lo: 67, hi: 84, cells: CELLS.alberti, cads: CELLS.albertiC, strong: [0, 2], long: 2, appog: .25, meter: 4 });
  bars.forEach(b => { b.mel = b.mel || []; });
  // левая рука
  let pv = null, pb = near(key, 43);
  bars.forEach((b, i) => b.ch.forEach(c => {
    if (style === "noct") c.v = spreadV(c, 36);
    if (style === "waltz") { c.b = spreadV(c, 38)[0]; c.v = pv = voice(c, invs(c.ivs, 4), 54, 70, pv); }
    if (style === "alberti") { const sh = invs(c.ivs, 3).filter(s => mod(c.root + s[0]) === c.bass); c.v = pv = voice(c, sh.length ? sh : invs(c.ivs, 3), 48, 67, pv); }
    if (style === "prelude") {
      const cands = c.bass !== c.root ? [c.bass] : (b.end || b.j === 0 || b.tail) ? [c.root] : [c.root, c.pcs[1]];
      let best = null;
      for (const pc of cands) { let x = near(pc, pb); while (x < 36) x += 12; while (x > 50) x -= 12; const cost = Math.abs(x - pb) + (pc === c.root ? 0 : 1.5) + R(); if (!best || cost < best[1]) best = [x, cost]; }
      const b0 = pb = best[0], up = pv = voice(c, invs(c.ivs, 3), Math.max(60, b0 + 12), 80, pv);
      let t1 = snap(b0 + 7, c.pcs, 1); if (t1 >= up[0] - 1) t1 = snap(b0 + 3, c.pcs, 1);
      c.v = [b0, t1].concat(up);
    }
  }));
  const title = { noct: "Ноктюрн", waltz: pick(["Медленный вальс", "Вальс у окна"]), alberti: "Анданте", prelude: "Прелюдия" }[style] + " · " + keyName(key, minor);
  return {
    title, n: NB, gap: 4,
    bar(i, t) {
      const b = bars[i], out = this.out, fin = b.tail || i === NB - 1;
      const rb = style === "noct" ? .05 : .025;
      const sp = spb * (1 + rnd(-rb, rb) + (b.end ? rb * 2.4 : 0) + (i >= NB - 2 ? .12 * (i - NB + 3) : 0));
      const T = p => t + p * sp;
      const mlen = (fin ? meter * 1.6 : meter);
      if (fin) {    // последний аккорд: широкое арпеджио снизу вверх и долгий звук
        const c = b.ch[0], v = spreadV(c, 36);
        v.concat(style === "waltz" ? [] : [snap(v[4] + 3, c.pcs, 1)]).forEach((m, j) => play("piano", out, T(j * .22), m, .38 - j * .02, mlen * sp + 1.5, { rel: 1.6 }));
        b.mel.forEach(e => play("piano", out, T(e.p), e.m, e.v, mlen * sp, { rel: 1.6 }));
        return mlen * sp;
      }
      b.ch.forEach(c => {
        const end = c.at + c.beats, v = c.v;
        if (style === "noct") { const pat = [0, 1, 2, 3, 2, 1]; for (let q = 0; q < c.beats; q++) { const p = c.at + q; play("piano", out, T(p) + hum(.01), v[pat[q]], q ? .3 : .4, (end - p) * sp + .04, { rel: .22 }); } }
        if (style === "waltz") { play("piano", out, T(c.at), c.b, .4, c.beats * sp + .2, { rel: .4 }); if (c.beats >= 2) c.v.forEach((m, j) => play("piano", out, T(c.at + 1) + j * .01, m, .27, (c.beats - 1) * sp + .1, { rel: .35 })); }
        if (style === "alberti") {
          play("piano", out, T(c.at), v[0] - 12, .3, c.beats * sp, { rel: .3 });
          const pat = [0, 2, 1, 2]; for (let q = 0; q < c.beats * 2; q++) play("piano", out, T(c.at + q / 2) + hum(.008), v[pat[q % 4]], q % 4 ? .26 : .31, .6 * sp, { rel: .12 });
        }
        if (style === "prelude") {
          const pat = [0, 1, 2, 3, 4, 2, 3, 4];
          for (let h = 0; h < c.beats / 2; h++) pat.forEach((k, q) => {
            const p = c.at + h * 2 + q / 4, d = k === 0 ? 2 : k === 1 ? 1.75 : .55;
            play("piano", out, T(p) + hum(.006), v[k], (k === 0 ? .4 : k === 1 ? .34 : .29 + q * .006) * (1 + .12 * Math.sin(Math.PI * (b.j + .5) / 4)), d * sp, { rel: .18 });
          });
        }
      });
      b.mel.forEach(e => play("piano", out, T(e.p) + hum(.01), e.m, e.v, e.d * sp + .05, { rel: .25, r: "mel" }));
      return meter * sp;
    }
  };
}
mood("classic", { insts: ["piano"], build(l) { this.out = bus(l, 3.2, .02, .5, .3, 4); }, piece: classicPiece });

/* ══════════ Лоу-фай: электропианино, бас, «пыльные» барабаны, треск пластинки ══════════ */
const LOFI = [
  { b: ["5:maj7", "4:m7", "2:m7", "0:maj7"] }, { b: ["2:m9", "7:13", "0:maj9", "9:m9"] }, { b: ["0:maj9", "9:m9", "2:m9", "7:13"] },
  { b: ["5:maj9", "5:m9", "4:m7", "9:m9"] }, { b: ["9:m9", "2:m9", "7:7sus", "0:maj9"] }, { b: ["5:maj7", "4:7b9", "9:m9", "7:m7 0:9"] },
  { b: ["0:m9", "5:m9", "10:7sus", "3:maj9"], minor: true }, { b: ["0:m9", "8:maj9", "3:maj7", "10:13"], minor: true }
];
const LC1 = [[[0, 3.8]], [[0, 2.3], [2.5, 1.4]], [[0, 1.6], [1.75, 2.1]], [[0, .9], [1.5, .4], [2.5, 1.4]], [[0, 3.2], [3.5, .45]]];
const LC2 = [[0, 1.9, 0], [2, 1.9, 1]];
const LB = [[[0, 1.4, "r"], [1.5, .4, "r"], [2.5, 1.3, "5"]], [[0, 2.8, "r"], [3, .45, "8"], [3.5, .45, "a"]], [[0, .9, "r"], [1.75, .5, "r"], [2.5, 1.4, "5"]], [[0, 3.4, "r"], [3.5, .45, "a"]]];
const LK = [[0, 2.5], [0, 1.75, 2.5], [0, 2.25, 2.75], [0, .75, 2.5]];
const LR = [[[.5, .5], [1, .75], [1.75, 1.25], [4.5, .5], [5, .5], [5.5, 2]], [[0, .75], [.75, .75], [1.5, 2], [4, .5], [4.5, .5], [5, .75], [5.75, 1.75]],
  [[1, .5], [1.5, .5], [2, 1.5], [4.75, .25], [5, .5], [5.5, .5], [6, 1.5]], [[0, 1.5], [1.5, .5], [2, 2], [5, .5], [5.5, .5], [6, 1.75]], [[.75, .25], [1, .5], [1.5, .5], [2, 1], [3, 1], [6, 2]]];
function lofiMel(prog, key, minor) {
  const NL = prog.length, chAt = chAtFn(prog), out = prog.map(() => []);
  const P = (minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map(i => mod(key + i));
  let m = near(P[2], 74);
  for (let k = 0; k < NL; k += 2) {
    const rh = pick(LR), cn = contour(rh.length, k ? -1 : 0);
    rh.forEach(([p, d], j) => {
      const bar = k + Math.floor(p / 4); if (bar >= NL) return;
      const c = chAt(bar, p % 4), Tn = clean(tones(c, 1), c).filter(x => P.includes(x));
      if (j || k) m = step(m, cn[j], P);
      if (((p % 1 === 0 && d >= 1) || d >= 1.5) && Tn.length) m = snap(m, Tn, cn[j] || 1);
      m = clamp(m, 64, 84); if (!isIn(m, P)) m = snap(m, P, 0);
      if (d >= .7 && isIn(m - 1, c.pcs) && mod(m - 1) !== c.root) { const u = step(m, 1, P), w = step(m, -1, P); m = !(isIn(u - 1, c.pcs) && mod(u - 1) !== c.root) && u <= 84 ? u : w; }
      out[bar].push({ p: p % 4, d: d * .95, m, v: rnd(.42, .5) });
    });
  }
  const vary = out.map(bar => bar.filter(() => chance(.85)).map(e => Object.assign({}, e, { m: chance(.25) ? step(e.m, pick([-1, 1]), P) : e.m })));
  return [out, vary];
}
function lofiPiece() {
  const P = pick(LOFI), minor = !!P.minor, key = pick([0, 2, 3, 5, 7, 8, 9, 10]);
  const spb = 60 / rnd(70, 84), lag = rnd(.03, .055);
  const prog = P.b.map(s => barChords(key, s, 4)), NL = prog.length;
  let pv = null; const VO = [];
  for (let r = 0; r < 2; r++) prog.forEach((b, k) => { VO[k] = b.map(c => (pv = voice(c, ROOTLESS[c.q] || ROOTLESS.maj7, 48, 74, pv))); });
  const plan = [];
  [["intro", 4], ["A", 8], ["B", 8], ["A2", 8], ["brk", 4], ["B2", 8], ["out", 4]].forEach(([s, n]) => { for (let j = 0; j < n; j++) plan.push({ s, j, k: j % NL }); });
  const cp = pick(LC1), bp = pick(LB), kp = pick(LK), [mel, mel2] = lofiMel(prog, key, minor), mi = pick(["piano", "piano", "rhodes"]);
  const lowB = pc => near(pc, 40);
  let lp;
  return {
    title: name("lofi", T_LOFI) + " · " + keyName(key, minor), n: plan.length, gap: 2,
    init(out) { lp = filt("lowpass", 700, .8); lp.connect(out); },
    bar(i, t) {
      const b = plan[i], ch = prog[b.k], vo = VO[b.k], last = i === plan.length - 1, sp = spb * (last ? 1.2 : 1);
      const T = p => t + (p + ((p * 4) % 2 === 1 ? lag : (p * 2) % 2 === 1 ? lag * .4 : 0)) * sp;
      const wob = x => 9 * Math.sin(x * 2.4) + 3 * Math.sin(x * 9.7);              // «плавание» плёнки
      const f = b.s === "intro" ? 700 + 3300 * (b.j + 1) / 4 : b.s === "brk" ? 1500 : b.s === "out" ? 3600 - 2800 * (b.j + 1) / 4 : 4000;
      lp.frequency.setTargetAtTime(f, t, sp * 1.2);
      const pats = ch.length > 1 ? LC2 : (b.s === "intro" || b.s === "out") ? [[0, last ? 6 : 3.9]] : (b.j % 4 === 3 && chance(.4) ? pick(LC1) : cp);
      pats.forEach(([p, d, w]) => (vo[w || 0] || vo[0]).forEach((m, j) => play("rhodes", lp, T(p) + j * .008, m, rnd(.36, .44), d * sp, { rel: last ? 1.2 : .25, det: wob(T(p)) })));
      if (b.s !== "intro" && !(b.s === "out" && b.j >= 2)) {
        const nx = prog[(b.k + 1) % NL][0];
        if (ch.length > 1) ch.forEach(c => play("bass", lp, T(c.at), lowB(c.bass), .74, c.beats * sp - .1, { rel: .08, lp: 900 }));
        else bp.forEach(([p, d, w]) => {
          const r = lowB(ch[0].bass), m = w === "r" ? r : w === "5" ? (r + 7 > 47 ? r - 5 : r + 7) : w === "8" ? r + 12 : near(nx.bass, r) + pick([-1, 2]);
          play("bass", lp, T(p), m, w === "r" && p === 0 ? .8 : .64, d * sp, { rel: .08, lp: 900 });
        });
      }
      const dr = b.s === "A" || b.s === "B" || b.s === "A2" || b.s === "B2" || (b.s === "out" && b.j < 2);
      if (dr) {
        const fill = b.j % 4 === 3;
        kp.forEach(p => hit("kick", lp, T(p), .5, { f: 2200 }));
        if (fill && chance(.5)) hit("kick", lp, T(3.25), .4, { f: 2200 });
        [1, 3].forEach(p => hit("snare", lp, T(p) + .012, .36 * rnd(.9, 1.05), { f: 5000, rate: rnd(.97, 1.03) }));
        if (fill || chance(.25)) hit("snare", lp, T(3.75), .1, { f: 4000 });
        for (let p = 0; p < 4; p += .5) {
          if (fill && p === 3.5) { hit("ohat", lp, T(p), .07, { pan: .25 }); continue; }
          hit("hat", lp, T(p), (p % 1 ? .08 : .12) * rnd(.75, 1.1), { pan: .25 });
        }
        if (chance(.3)) hit("hat", lp, T(pick([1.75, 2.75, 3.25])), .05, { pan: .25 });
      } else if (b.s === "brk") for (let p = .5; p < 4; p += 1) hit("hat", lp, T(p), .05, { pan: .25 });
      const ev = b.s === "B" ? mel[b.k] : b.s === "A2" ? (b.j >= 4 ? mel2[b.k] : []) : b.s === "brk" ? mel[b.k] : b.s === "B2" ? (b.j < 4 ? mel2[b.k] : mel[b.k]) : [];
      ev.forEach(e => play(mi, lp, T(e.p), e.m + (mi === "rhodes" ? 12 : 0), e.v, e.d * sp, { rel: .2, det: wob(T(e.p)), lp: mi === "piano" ? 2600 : 0, r: "mel" }));
      return 4 * sp;
    }
  };
}
mood("lofi", {
  insts: ["piano", "rhodes", "bass"],
  build(l) {
    const sat = ctx.createWaveShaper(), curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); }
    sat.curve = curve;
    const ins = amp(.42), hp = filt("highpass", 45), post = amp(.8);
    ins.connect(sat); sat.connect(post); post.connect(hp);
    const conv = ctx.createConvolver(), w = amp(.16); conv.buffer = ir(1.4, .01, .7);
    hp.connect(l.gain); hp.connect(w); w.connect(conv); conv.connect(l.gain);
    this.out = ins;
    // пластинка: тихое шипение и потрескивание
    this.vin = amp(1); this.vin.connect(l.gain);
    Z.chain(Z.loop(Z.W.white), filt("highpass", 2500), filt("lowpass", 8000), amp(.012), this.vin);
  },
  bg(t0, dt) {
    for (let t = t0 - Math.log(R()) / 4; t < t0 + dt; t -= Math.log(R()) / 4)
      hit("crack", this.vin, t, chance(.08) ? rnd(.1, .16) : rnd(.02, .06), { f: 1800, ft: "highpass", pan: rnd(-.5, .5) });
  },
  piece: lofiPiece
});

/* ══════════ Тёмная академия: рояль, виолончель, скрипка, струнные, минор ══════════ */
const DARK = [["0:m", "8:maj", "3:maj", "10:maj"], ["0:m", "5:m", "10:maj", "3:maj", "8:maj", "2:m7b5", "7:7", "0:m"], ["0:m", "8:maj", "5:m", "7:7"],
  ["0:m", "10:maj", "8:maj", "7:7"], ["0:m", "7:m@10", "5:m@8", "7:7"], ["0:m", "3:maj", "8:maj", "5:m 7:7"]];
function darkPiece() {
  const src = pick(DARK), key = pick([2, 9, 4, 0, 7, 6, 11]), meter = chance(.45) ? 3 : 4;
  const spb = 60 / rnd(54, 64), keyS = scaleOf(key, true);
  const prog = src.map(s => barChords(key, s, meter)), NP = prog.length;
  const coda = ["5:m", "7:7", "0:m", "0:m"].map(s => barChords(key, s, meter));
  const plan = [];
  [["intro", 4], ["A", 8], ["B", 8], ["A2", 8], ["coda", 4]].forEach(([s, n]) => { for (let j = 0; j < n; j++) plan.push({ s, L: s, j: j % 4, k: j % NP, tok: String(j % NP), ch: s === "coda" ? coda[j] : prog[j % NP], end: j % 4 === 3, cad: "" }); });
  const cells = CELLS["dark" + meter], cads = CELLS["dark" + meter + "C"], strong = meter === 4 ? [0, 2] : [0];
  const sec = s => plan.filter(b => b.s === s);
  classMel(sec("A"), { keyS, minor: true, lo: 50, hi: 69, cells, cads, strong, long: 2, appog: .15, meter });
  classMel(sec("B"), { keyS, minor: true, lo: 67, hi: 86, cells, cads, strong, long: 2, appog: .2, meter });
  classMel(sec("A2"), { keyS, minor: true, lo: 67, hi: 84, cells, cads, strong, long: 2, appog: .15, meter });
  sec("intro").forEach(b => b.mel = []); sec("coda").forEach(b => b.mel = []);
  let pv = null; plan.forEach(b => b.sv = b.ch.map(c => (pv = voice(c, invs(c.ivs, 3), 52, 72, pv))));
  const dyn = { intro: .95, A: 1, B: 1.1, A2: 1.15, coda: .95 };
  return {
    title: name("dark", T_DARK) + " · " + keyName(key, true), n: plan.length, gap: 4,
    bar(i, t) {
      const b = plan[i], out = this.out, last = i === plan.length - 1, dk = dyn[b.s];
      const sp = spb * (b.s === "coda" ? 1 + .1 * b.j : 1) * (b.end ? 1.04 : 1), T = p => t + p * sp;
      const blen = (last ? meter * 2 : meter) * sp;
      b.ch.forEach((c, ci) => {
        const v = spreadV(c, 36), pat = meter === 4 ? [0, 1, 2, 3, 4, 3, 2, 1] : [0, 1, 2, 3, 2, 1], n = Math.round(c.beats * 2), end = c.at + c.beats;
        if (last) v.forEach((m, j) => play("piano", out, T(j * .3), m, .32 - j * .02, blen + 2, { rel: 2 }));
        else for (let q = 0; q < n; q++) { const p = c.at + q / 2; play("piano", out, T(p) + hum(.01), v[pat[q % pat.length]], (q ? .28 : .36) * dk, (end - p) * sp + .04, { rel: .25 }); }
        if (b.s !== "intro") b.sv[ci].forEach(m => pad("strings", out, T(c.at), m, (b.s === "B" ? .42 : .34) * dk, (last ? blen + 1 : c.beats * sp + .5), 1.1, last ? 2.5 : 1.4));
        if (b.s === "B" || b.s === "A2" || b.s === "coda") { let x = near(c.bass, 42); if (x < 36) x += 12; pad("cello", out, T(c.at), x, .45 * dk, (last ? blen + 1 : c.beats * sp + .2), .35, last ? 2.5 : .6); }
      });
      const inst = b.s === "A" ? "cello" : b.s === "B" ? "violin" : "piano";
      b.mel.forEach(e => inst === "piano"
        ? play("piano", out, T(e.p) + hum(.01), e.m, e.v * 1.1, e.d * sp + .1, { rel: .3, r: "mel" })
        : pad(inst, out, T(e.p), e.m, (e.v + .12) * dk, e.d * sp + .15, .12, .4, { r: "mel" }));
      return blen;
    }
  };
}
mood("dark", { insts: ["piano", "cello", "violin", "strings"], build(l) { this.out = bus(l, 3.6, .025, .45, .34, 1.15); }, piece: darkPiece });

/* ══════════ Эмбиент: медленные пласты струнных, тёплый фон, редкие ноты рояля в эхе ══════════ */
const AMB = [
  { b: ["0:add9", "5:maj7", "9:m9", "5:maj7"] }, { b: ["0:maj7", "2:add9@0", "0:maj7", "7:add9@0"] }, { b: ["0:madd9", "8:maj7", "3:add9", "10:add9"], minor: true },
  { b: ["0:sus2", "9:m7", "5:maj7", "7:sus2"] }, { b: ["0:add9", "4:m7", "5:maj7", "2:m9"] }, { b: ["0:madd9", "5:m9", "8:maj7", "7:sus2"], minor: true }
];
const AMBV = { maj7: [[0, 7, 11, 16], [4, 11, 14, 19]], add9: [[0, 7, 14, 16], [4, 7, 14, 19]], m9: [[0, 7, 10, 15], [3, 10, 14, 19]], madd9: [[0, 7, 14, 15], [3, 7, 14, 19]],
  sus2: [[0, 7, 14, 19], [2, 7, 12, 19]], m7: [[0, 7, 10, 15], [3, 10, 15, 19]], maj: [[0, 7, 12, 16]], m: [[0, 7, 12, 15]] };
function ambPiece() {
  const P = pick(AMB), minor = !!P.minor, key = pick([2, 4, 5, 7, 9, 10, 0]);
  const prog = P.b.map(s => barChords(key, s, 1)), NP = prog.length, NB = 16;
  const pent = (minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map(i => mod(key + i));
  let pv = null, mel = near(pent[2], 79);
  const vo = []; for (let r = 0; r < 2; r++) prog.forEach((b, k) => { vo[k] = pv = voice(b[0], AMBV[b[0].q] || AMBV.maj7, 48, 77, pv); });
  let pianoBus;
  return {
    title: name("amb", T_AMB) + " · " + keyName(key, minor), n: NB, gap: 5,
    init(out) {
      pianoBus = amp(1); pianoBus.connect(out);
      // эхо «туда-обратно»: левое и правое повторение с затуханием
      const dl = ctx.createDelay(2), dr = ctx.createDelay(2), fb = amp(.36), lpf = filt("lowpass", 2600), pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner(), send = amp(.45);
      const d = rnd(.42, .6); dl.delayTime.value = d; dr.delayTime.value = d; pl.pan.value = -.7; pr.pan.value = .7;
      pianoBus.connect(send); send.connect(dl); dl.connect(pl); pl.connect(out); dl.connect(dr); dr.connect(pr); pr.connect(out); dr.connect(lpf); lpf.connect(fb); fb.connect(dl);
    },
    bar(i, t) {
      const k = i % NP, c = prog[k][0], v = vo[k], out = this.out, last = i === NB - 1;
      const D = last ? 14 : rnd(8, 10.5), dyn = .8 + .2 * Math.sin(Math.PI * i / NB);
      v.forEach((m, j) => { pad("strings", out, t, m, (.3 - j * .02) * dyn, D + 1.6, 2.6, last ? 4 : 2.4, { pan: (j - 1.5) * .3, lp: 2400 }); warm(out, t, m, .016 * dyn, D, 3, last ? 4 : 2.5); });
      let sub = near(c.bass, 40); if (sub > 45) sub -= 12;
      warm(out, t, sub, .05 * dyn, D, 3, 3);
      const S = cscale(scaleOf(key, minor), c).filter(x => pent.includes(x) || c.pcs.includes(x));
      for (let n = last ? 2 : 2 + RI(3), j = 0, s = rnd(.6, 2.5); j < n && s < D - 1.5; j++, s += rnd(1.2, 3.2)) {
        mel = step(mel, pick([-2, -1, 1, 2, 3]), S); if (mel > 91) mel = step(mel, -4, S); if (mel < 67) mel = step(mel, 3, S);
        play("piano", pianoBus, t + s, mel, rnd(.2, .34) * dyn, 4, { rel: 1.2 });
        if (chance(.25)) play("piano", pianoBus, t + s + rnd(.35, .6), step(mel, pick([1, 2]), S), rnd(.16, .26), 3, { rel: 1.2 });
      }
      return D;
    }
  };
}
mood("ambient", { insts: ["piano", "strings"], build(l) { this.out = bus(l, 7, .04, .35, .55, 2); }, piece: ambPiece });

/* пульт для страницы: «следующая пьеса» и что сейчас звучит */
const API = window.ZVUKI;
if (API) {
  API.next = () => { MUS.forEach(n => { if (L[n].on) L[n].skip(); }); };
  API.now = () => Object.assign({}, NOW);
}
if (LOG) window.__MUSAPI = { need, BUF, LOAD, L, NOW };
});
})();
