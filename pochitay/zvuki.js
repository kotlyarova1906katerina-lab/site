/* Звуки для страницы «Плейлист для чтения». Ничего не скачивается: дождь, город,
   ветер и камин синтезируются прямо в браузере (Web Audio) из шума.
   ZVUKI.toggle(имя) — включить/выключить слой, ZVUKI.volume(0..1). */
(function () {
  let ctx, master, unlocked = false, vol = .8;
  const L = {}; // слой: {gain, on}

  /* iOS глушит Web Audio беззвучным режимом; тихий <audio> переводит звук в режим «медиа» */
  function iosUnmute() {
    const n = 4410, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    s(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 44100, true); v.setUint32(28, 88200, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 2, true);
    const a = new Audio(URL.createObjectURL(new Blob([b], { type: "audio/wav" })));
    a.loop = true; a.setAttribute("playsinline", ""); a.play().catch(() => {});
  }

  function noise(kind, sec = 6) {
    const len = ctx.sampleRate * sec, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === "white") d[i] = w;
        else if (kind === "pink") {
          b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852;
          b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926;
        } else { last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }
      }
      // мягкая склейка конца с началом, чтобы петля не щёлкала
      const f = 2000;
      for (let i = 0; i < f; i++) { const k = i / f; d[len - f + i] = d[len - f + i] * (1 - k) + d[i] * k; }
    }
    return buf;
  }
  const loop = (buf, rate = 1, at) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(at ?? ctx.currentTime + Math.random(), Math.random() * 4); return s; };
  const filt = (type, f, q = .7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const amp = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };

  /* короткий щелчок/капля: шумовой всплеск через полосовой фильтр */
  function blip(layer, t, { f, q, peak, dur, pan = 0, type = "bandpass" }) {
    const s = ctx.createBufferSource(); s.buffer = W.short;
    const bp = filt(type, f, q), g = ctx.createGain(), p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    chain(s, bp, g, p, layer.gain); s.start(t, Math.random() * .5, dur + .02);
  }

  /* голосовой звук: осциллятор с кривой частоты и огибающей громкости
     f и env — массивы [время от начала, значение]; к первой точке прыжок, дальше плавно */
  function tone(dest, t, { type = "sine", f, env, filter }) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    f.forEach(([dt, v], i) => i ? o.frequency.exponentialRampToValueAtTime(v, t + dt) : o.frequency.setValueAtTime(v, t + dt));
    g.gain.setValueAtTime(0, t);
    env.forEach(([dt, v]) => g.gain.linearRampToValueAtTime(v, t + dt));
    const end = Math.max(f[f.length - 1][0], env[env.length - 1][0]);
    filter ? chain(o, ...filter, g, dest) : chain(o, g, dest);
    o.start(t); o.stop(t + end + .05);
  }
  /* событие раз в min..max секунд */
  function every(l, key, t0, dt, min, max, fn) {
    l.next = l.next || {};
    if (!l.next[key] || l.next[key] < t0 - 1) l.next[key] = t0 + Math.random() * min;   // после паузы не догоняем пропущенное
    while (l.next[key] < t0 + dt) { fn(l.next[key]); l.next[key] += min + Math.random() * (max - min); }
  }
  const pan = (dest, v) => { const p = ctx.createStereoPanner(); p.pan.value = v; p.connect(dest); return p; };

  /* птичьи голоса: у каждой «птицы» свой вид, высота и место в кроне */
  const R = Math.random;
  function birdPhrase(dest, t, b) {
    const k = b.pitch, out = pan(dest, b.pan), v = b.vol;
    if (b.kind === "tweet") {            // воробьиное чирик-чирик
      const n = 2 + (R() * 4 | 0);
      for (let i = 0; i < n; i++) { const s = t + i * (.13 + R() * .05), f0 = (3200 + R() * 900) * k;
        tone(out, s, { f: [[0, f0], [.03, f0 * 1.35], [.07, f0 * .8]], env: [[.008, v], [.05, v * .6], [.075, 0]] }); }
    } else if (b.kind === "tit") {       // синица: «ци-фи, ци-фи»
      const n = 2 + (R() * 3 | 0);
      for (let i = 0; i < n; i++) { const s = t + i * .42;
        tone(out, s, { f: [[0, 5200 * k], [.12, 5000 * k]], env: [[.02, v], [.1, v], [.13, 0]] });
        tone(out, s + .2, { f: [[0, 3900 * k], [.15, 3750 * k]], env: [[.02, v * .9], [.12, v * .9], [.16, 0]] }); }
    } else if (b.kind === "trill") {     // трель зяблика с росчерком в конце
      const n = 8 + (R() * 10 | 0), step = .055 + R() * .02;
      for (let i = 0; i < n; i++) { const s = t + i * step, f0 = (4200 - i * 90) * k;
        tone(out, s, { f: [[0, f0], [step * .7, f0 * .75]], env: [[.005, v], [step * .6, 0]] }); }
      const e = t + n * step + .04;
      tone(out, e, { f: [[0, 2600 * k], [.08, 4800 * k], [.2, 2200 * k]], env: [[.02, v], [.16, v * .7], [.22, 0]] });
    } else {                             // плавный свист, как у иволги/дрозда
      const f0 = (1800 + R() * 900) * k, n = 2 + (R() * 3 | 0);
      let s = t;
      for (let i = 0; i < n; i++) { const d = .14 + R() * .2, f1 = f0 * (0.8 + R() * .7);
        tone(out, s, { f: [[0, f0 * (0.9 + R() * .3)], [d * .5, f1 * 1.15], [d, f1]], env: [[.03, v], [d - .04, v * .8], [d, 0]] });
        s += d + .05 + R() * .08; }
    }
  }
  const flock = n => Array.from({ length: n }, (_, i) => ({ kind: ["tweet", "tit", "trill", "whistle"][i % 4], pitch: .85 + R() * .3, pan: R() * 1.6 - .8, vol: .06 + R() * .06 }));

  const W = {};
  function build() {
    W.white = noise("white"); W.pink = noise("pink"); W.brown = noise("brown"); W.short = noise("white", 1);

    /* Дождь: ровный шелест + капли по стеклу и подоконнику */
    const rain = L.rain = { gain: amp(0) };
    chain(loop(W.white), filt("highpass", 500), filt("lowpass", 5200), amp(.11), rain.gain);
    chain(loop(W.pink, .9), filt("lowpass", 1400), amp(.42), rain.gain);
    rain.tick = (t0, dt) => {
      for (let t = t0; t < t0 + dt; t += -Math.log(Math.random()) / 22)
        blip(rain, t, { f: 2200 + Math.random() * 4500, q: 4 + Math.random() * 6, peak: .03 + Math.random() * .1, dur: .02 + Math.random() * .05, pan: Math.random() * 1.6 - .8 });
      for (let t = t0; t < t0 + dt; t += -Math.log(Math.random()) / 1.6)
        blip(rain, t, { f: 700 + Math.random() * 700, q: 6, peak: .12 + Math.random() * .12, dur: .08 + Math.random() * .08, pan: Math.random() - .5 });
    };

    /* Город: низкий гул, редкие проезжающие машины слева направо */
    const city = L.city = { gain: amp(0), next: 0 };
    chain(loop(W.brown), filt("lowpass", 260), amp(.5), city.gain);
    chain(loop(W.pink, .7), filt("bandpass", 520, .4), amp(.05), city.gain);
    city.tick = (t0, dt) => {
      if (!city.next) city.next = t0 + 2;
      while (city.next < t0 + dt) {
        const t = city.next, d = 4 + Math.random() * 4, dir = Math.random() < .5 ? 1 : -1;
        const s = loop(W.white, 1, t), bp = filt("bandpass", 300, .9), g = ctx.createGain(), p = ctx.createStereoPanner();
        bp.frequency.setValueAtTime(260, t); bp.frequency.linearRampToValueAtTime(900, t + d / 2); bp.frequency.linearRampToValueAtTime(280, t + d);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16 + Math.random() * .1, t + d / 2); g.gain.linearRampToValueAtTime(0, t + d);
        p.pan.setValueAtTime(-.8 * dir, t); p.pan.linearRampToValueAtTime(.8 * dir, t + d);
        chain(s, bp, g, p, city.gain); s.stop(t + d + .1);
        city.next = t + 3 + Math.random() * 9;
      }
    };

    /* Осенний ветер: шум с медленно «дышащим» фильтром и громкостью */
    const wind = L.wind = { gain: amp(0) };
    const wf = filt("bandpass", 480, 1.3), wg = amp(.9);
    chain(loop(W.pink), wf, wg, wind.gain);
    const lfo = (hz, depth, target) => { const o = ctx.createOscillator(); o.frequency.value = hz; const d = amp(depth); o.connect(d).connect(target); o.start(); };
    lfo(.06, 260, wf.frequency); lfo(.11, .5, wg.gain); lfo(.023, 120, wf.frequency);
    const lf = amp(.04); chain(loop(W.white, 1.1), filt("highpass", 3000), lf, wind.gain); lfo(.09, .035, lf.gain); // шорох листьев

    /* Камин: тёплый гул пламени и потрескивание поленьев */
    const fire = L.fire = { gain: amp(0) };
    chain(loop(W.brown, .8), filt("lowpass", 180), amp(.55), fire.gain);
    fire.tick = (t0, dt) => {
      for (let t = t0; t < t0 + dt; t += -Math.log(Math.random()) / 7) {
        const n = Math.random() < .25 ? 2 + (Math.random() * 4 | 0) : 1, pan = Math.random() - .5;
        for (let k = 0; k < n; k++)
          blip(fire, t + k * (.01 + Math.random() * .03), { type: "highpass", f: 1200 + Math.random() * 2500, q: .7, peak: .1 + Math.random() * .25, dur: .004 + Math.random() * .012, pan });
      }
    };

    /* Волны: накат с нарастающим шумом, гребень и пена при откате */
    const sea = L.sea = { gain: amp(0), next: 0 };
    chain(loop(W.brown, .6), filt("lowpass", 220), amp(.28), sea.gain);
    sea.tick = (t0, dt) => {
      if (!sea.next) sea.next = t0 + .5;
      while (sea.next < t0 + dt) {
        const t = sea.next, up = 2 + Math.random() * 1.5, down = 3.5 + Math.random() * 2.5, big = .7 + Math.random() * .5;
        const p = ctx.createStereoPanner(); p.pan.value = Math.random() * .8 - .4; p.connect(sea.gain);
        const s = loop(W.pink, 1, t), lp = filt("lowpass", 300), g = ctx.createGain();
        lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(2600, t + up); lp.frequency.exponentialRampToValueAtTime(350, t + up + down);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.45 * big, t + up); g.gain.exponentialRampToValueAtTime(.001, t + up + down);
        chain(s, lp, g, p); s.stop(t + up + down + .1);
        const f = loop(W.white, 1, t), hp = filt("highpass", 2500), fg = ctx.createGain(); // пена
        fg.gain.setValueAtTime(0, t); fg.gain.setValueAtTime(0, t + up * .8); fg.gain.linearRampToValueAtTime(.05 * big, t + up + .3); fg.gain.exponentialRampToValueAtTime(.001, t + up + down * .9);
        chain(f, hp, fg, p); f.stop(t + up + down + .1);
        sea.next = t + up + down * (.55 + Math.random() * .3);
      }
    };

    /* Осенняя листва: сухие листья шуршат порывами, то тише, то громче */
    const leaves = L.leaves = { gain: amp(0), g: 0, aim: .3, swap: 0 };
    const lbed = amp(.02); chain(loop(W.white, .9), filt("bandpass", 4200, .6), lbed, leaves.gain);
    leaves.tick = (t0, dt) => {
      if (t0 > leaves.swap) { leaves.aim = Math.random() ** 1.5; leaves.swap = t0 + 1.5 + Math.random() * 3; }
      leaves.g += (leaves.aim - leaves.g) * Math.min(1, dt * 1.2);
      lbed.gain.setTargetAtTime(.04 + leaves.g * .22, t0, .4);
      const rate = 6 + leaves.g * 110;
      for (let t = t0; t < t0 + dt; t += -Math.log(Math.random()) / rate)
        blip(leaves, t, { f: 2500 + Math.random() * 6000, q: 1.5 + Math.random() * 3, peak: .06 + Math.random() * (.12 + leaves.g * .3), dur: .008 + Math.random() * .03, pan: Math.random() * 1.8 - .9 });
    };

    /* Птицы в листве: несколько птиц перекликаются в кроне, листья тихо шелестят */
    const birds = L.birds = { gain: amp(0), flock: flock(5) };
    const bl = amp(.05); chain(loop(W.pink, 1.2), filt("bandpass", 3500, .5), bl, birds.gain);
    { const o = ctx.createOscillator(); o.frequency.value = .08; const d = amp(.035); o.connect(d).connect(bl.gain); o.start(); }
    birds.tick = (t0, dt) => birds.flock.forEach((b, i) => every(birds, "b" + i, t0, dt, 2.5, 9, t => birdPhrase(birds.gain, t, b)));

    /* Деревня у бабушки: ветерок, птицы, куры, кукушка, петух, корова, собака вдалеке */
    const village = L.village = { gain: amp(0), flock: flock(3).map(b => ({ ...b, vol: b.vol * .7 })) };
    chain(loop(W.pink, .8), filt("lowpass", 900), amp(.11), village.gain);
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.2, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    const far = amp(1.3); chain(far, filt("lowpass", 2600), verb, amp(.6), village.gain); far.connect(village.gain);
    village.tick = (t0, dt) => {
      village.flock.forEach((b, i) => every(village, "b" + i, t0, dt, 4, 14, t => birdPhrase(village.gain, t, b)));
      every(village, "hens", t0, dt, 4, 11, t => {          // куры: ко-ко-ко
        const out = pan(far, R() - .5), n = 2 + (R() * 5 | 0), base = 330 + R() * 120;
        for (let i = 0; i < n; i++) { const s = t + i * (.16 + R() * .12), f0 = base * (i === n - 1 && R() < .5 ? 1.5 : 1);
          tone(out, s, { type: "sawtooth", f: [[0, f0 * 1.2], [.07, f0 * .85]], env: [[.01, .07], [.06, .03], [.09, 0]], filter: [filt("bandpass", 900, 1.5)] }); }
      });
      every(village, "cuckoo", t0, dt, 18, 40, t => {       // кукушка: ку-ку
        const out = pan(far, R() * 1.2 - .6), n = 3 + (R() * 5 | 0);
        for (let i = 0; i < n; i++) { const s = t + i * .85;
          tone(out, s, { f: [[0, 700], [.18, 680]], env: [[.04, .09], [.15, .08], [.2, 0]] });
          tone(out, s + .3, { f: [[0, 570], [.3, 550]], env: [[.04, .09], [.24, .07], [.32, 0]] }); }
      });
      every(village, "rooster", t0, dt, 30, 65, t => {      // петух: ку-ка-ре-ку-у
        const out = pan(far, R() * 1.4 - .7), v = .1;
        const syl = [[0, .13, 430, 460], [.18, .13, 500, 520], [.36, .2, 560, 600], [.62, 1.1, 640, 470]];
        syl.forEach(([o, d, a, b]) => tone(out, t + o, { type: "sawtooth", f: [[0, a], [d * .3, b * 1.05], [d, b]], env: [[.03, v], [d * .8, v * .8], [d, 0]], filter: [filt("bandpass", 1100, 2), filt("lowpass", 2800)] }));
      });
      every(village, "cow", t0, dt, 35, 80, t => {          // корова: му-у
        const out = pan(far, R() - .5), lp = filt("lowpass", 300, 2);
        lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(900, t + .7); lp.frequency.linearRampToValueAtTime(380, t + 2);
        tone(out, t, { type: "sawtooth", f: [[0, 105], [.5, 140], [1.4, 125], [2, 92]], env: [[.25, .16], [1.6, .14], [2, 0]], filter: [lp] });
      });
      every(village, "dog", t0, dt, 40, 90, t => {          // собака лает вдалеке
        const out = pan(far, R() * 1.6 - .8), n = 2 + (R() * 3 | 0);
        for (let i = 0; i < n; i++) tone(out, t + i * (.35 + R() * .2), { type: "sawtooth", f: [[0, 520], [.05, 600], [.14, 360]], env: [[.01, .05], [.1, .03], [.15, 0]], filter: [filt("bandpass", 1000, 1.2), filt("lowpass", 1800)] });
      });
    };

    /* ── Новые звуки: гроза, ручей, Бася, снег, чайник, страницы, трамвай, мягкий шум ── */
    const SRT = ctx.sampleRate, rr = (a, b) => a + R() * (b - a), any = a => a[R() * a.length | 0];
    const flash = (t, near) => setTimeout(() => { try { dispatchEvent(new CustomEvent("zvuki-flash", { detail: { near } })); } catch (e) {} }, Math.max(0, (t - ctx.currentTime) * 1000));
    /* у звуков с долгими сценами (чайник, трамвай) каждый круг идёт через свой регулятор:
       если звук выключили и включили снова, старый круг тихо уходит, начинается новый */
    function scene(l, t0) {
      if (l.cur && t0 - (l.last || 0) > 1.2) { l.cur.gain.setTargetAtTime(0, t0, .3); l.cur = null; l.end = 0; }
      l.last = t0;
    }

    /* Гроза: ливень, далёкие и близкие раскаты, вспышка молнии раньше грома */
    const storm = L.storm = { gain: amp(0) };
    chain(loop(W.pink, .85), filt("lowpass", 2400), amp(.5), storm.gain);
    chain(loop(W.white, 1.05), filt("highpass", 900), filt("lowpass", 6500), amp(.12), storm.gain);
    chain(loop(W.brown, .7), filt("lowpass", 160), amp(.25), storm.gain);
    function thunder(t, near) {
      const d = (near ? 5 : 7) + R() * 5, p = pan(storm.gain, rr(-.7, .7));
      const s = loop(W.brown, 1, t), lp = filt("lowpass", near ? 1000 : 420, .5), g = ctx.createGain();
      lp.frequency.setValueAtTime(near ? 1000 : 420, t); lp.frequency.exponentialRampToValueAtTime(near ? 150 : 110, t + d);
      g.gain.setValueAtTime(0, t);
      let x = t + (near ? .02 : rr(.4, 1.2)), lev = near ? 1.6 : .9;
      g.gain.linearRampToValueAtTime(lev, x);
      while (x < t + d) { x += rr(.15, .6); lev *= rr(.8, 1.02); g.gain.linearRampToValueAtTime(lev * rr(.4, 1.1), x); }   // раскат перекатывается
      g.gain.linearRampToValueAtTime(0, t + d + .6);
      chain(s, lp, g, p); s.stop(t + d + .7);
      if (near) {                                    // треск близкого разряда
        const c = loop(W.white, 1, t), bp = filt("bandpass", 1600, .6), cg = ctx.createGain();
        cg.gain.setValueAtTime(0, t); cg.gain.linearRampToValueAtTime(.3, t + .008); cg.gain.exponentialRampToValueAtTime(.001, t + .8);
        chain(c, bp, cg, p); c.stop(t + .9);
      }
    }
    storm.tick = (t0, dt) => {
      every(storm, "far", t0, dt, 14, 32, t => { flash(t, false); thunder(t + rr(1.5, 4), false); });
      every(storm, "near", t0, dt, 40, 90, t => { flash(t, true); thunder(t + .12, true); });
      for (let t = t0; t < t0 + dt; t += -Math.log(R()) / 30)
        blip(storm, t, { f: 1500 + R() * 4500, q: 3 + R() * 5, peak: .04 + R() * .1, dur: .02 + R() * .04, pan: R() * 1.6 - .8 });
    };

    /* Ручей: журчание из множества пузырьков (тон, скользящий вверх) и шелест воды */
    const brook = L.brook = { gain: amp(0) };
    const bb = amp(.26); chain(loop(W.pink, 1.1), filt("bandpass", 1100, .5), bb, brook.gain);
    chain(loop(W.white, .9), filt("highpass", 2500), filt("lowpass", 7000), amp(.05), brook.gain);
    { const o = ctx.createOscillator(); o.frequency.value = .13; const d = amp(.1); o.connect(d).connect(bb.gain); o.start(); }
    function bubble(dest, t, f0, a, p) {
      const d = .025 + R() * .05;
      tone(pan(dest, p), t, { f: [[0, f0], [d, f0 * rr(1.4, 2)]], env: [[.002, a], [d * .4, a * .5], [d, 0]] });
    }
    brook.tick = (t0, dt) => {
      for (let t = t0; t < t0 + dt; t += -Math.log(R()) / 34) bubble(brook.gain, t, 350 * Math.pow(4.5, R()), .035 + R() * .1, rr(-.7, .7));
    };

    /* Бася мурчит: толчки ~25 раз в секунду, вдох тише и чуть выше, выдох громче */
    const purr = L.purr = { gain: amp(0) };
    {
      const cyc = []; let s = .15;
      while (s < 14) { const a = rr(1, 1.5), b = rr(1.3, 1.9), g = rr(.08, .2); cyc.push([s, s + a, .55, rr(26, 29)], [s + a + g, s + a + g + b, 1, rr(23, 26)]); s += a + b + g * 2; }
      const n = Math.round(s * SRT), buf = ctx.createBuffer(1, n, SRT), d = buf.getChannelData(0);
      let ph = 0, l1 = 0, l2 = 0, k = 0, pk = 0;
      for (let i = 0; i < n; i++) {
        const t = i / SRT; while (k < cyc.length - 1 && t > cyc[k][1]) k++;
        const [a, b, lev, f] = cyc[k], env = t >= a && t <= b ? lev * Math.pow(Math.sin(Math.PI * (t - a) / (b - a)), .35) : 0;
        ph += 2 * Math.PI * f / SRT;
        const w = R() * 2 - 1; l1 += (w - l1) * .09; l2 += (l1 - l2) * .09;
        d[i] = (l2 * 9 * Math.pow(Math.max(0, Math.sin(ph)), 5) + Math.sin(ph * 4) * .04 * Math.max(0, Math.sin(ph))) * env;
        pk = Math.max(pk, Math.abs(d[i]));
      }
      for (let i = 0; i < n; i++) d[i] *= .8 / pk;
      chain(loop(buf), filt("lowpass", 1100), filt("highpass", 55), amp(.75), purr.gain);
    }

    /* Шаги по снегу: хруст из сотен крошечных щелчков, шагаем и останавливаемся */
    const snow = L.snow = { gain: amp(0), next: 0, walkEnd: 0, foot: 1 };
    chain(loop(W.pink, .6), filt("bandpass", 450, .7), amp(.05), snow.gain);   // тихий зимний воздух
    const CR = [0, 1, 2, 3, 4, 5].map(() => {
      const n = SRT * .4 | 0, b = ctx.createBuffer(1, n, SRT), d = b.getChannelData(0);
      for (let k = 0; k < 240; k++) {
        const pos = Math.pow(R(), .8) * .3, i0 = pos * SRT | 0, len = (.0015 + R() * .006) * SRT | 0, a = (.2 + R() * .8) * Math.sin(Math.PI * Math.min(1, pos / .3) * .95 + .05);
        let lp = 0; for (let j = 0; j < len && i0 + j < n; j++) { lp += (R() * 2 - 1 - lp) * .6; d[i0 + j] += lp * a * Math.exp(-j / (len * .35)); }
      }
      let lp = 0, pk = 0;
      for (let i = 0; i < n; i++) { const t = i / SRT; lp += (R() * 2 - 1 - lp) * .05; d[i] += lp * 2.5 * (t < .3 ? Math.sin(Math.PI * t / .3) : 0); pk = Math.max(pk, Math.abs(d[i])); }
      for (let i = 0; i < n; i++) d[i] *= .9 / pk;
      return b;
    });
    snow.tick = (t0, dt) => {
      if (!snow.next || snow.next < t0 - 1) { snow.next = t0 + .4; snow.walkEnd = t0 + rr(10, 22); }
      while (snow.next < t0 + dt) {
        const t = snow.next;
        if (t > snow.walkEnd) { snow.next = t + rr(3, 9); snow.walkEnd = snow.next + rr(8, 22); continue; }
        snow.foot = -snow.foot;
        const s = ctx.createBufferSource(); s.buffer = any(CR); s.playbackRate.value = rr(.85, 1.15);
        chain(s, filt("lowpass", rr(3500, 6000)), amp(rr(.55, .85)), pan(snow.gain, snow.foot * .18)); s.start(t);
        snow.next = t + rr(.52, .64);
      }
    };

    /* Чайник: щелчок, шипение нагрева, пузырьки, кипение, щелчок, чай в чашку и ложечка */
    const kettle = L.kettle = { gain: amp(0) };
    function kettleCycle(t) {
      const cg = amp(1); cg.connect(kettle.gain); kettle.cur = cg;
      const H = rr(40, 50), B = H + rr(18, 24), off = B, pour = off + rr(9, 13), end = pour + rr(18, 30);
      blip({ gain: cg }, t, { type: "highpass", f: 1500, q: .7, peak: .35, dur: .015 });                 // щелчок кнопки
      const hs = loop(W.white, 1, t), hb = filt("bandpass", 600, 1.2), hg = ctx.createGain();          // шипение нагрева
      hb.frequency.setValueAtTime(500, t); hb.frequency.exponentialRampToValueAtTime(2600, t + H);
      hg.gain.setValueAtTime(0, t); hg.gain.linearRampToValueAtTime(.1, t + H); hg.gain.setValueAtTime(.1, t + B); hg.gain.linearRampToValueAtTime(0, t + off + 4);
      chain(hs, hb, hg, cg); hs.stop(t + off + 5);
      const rs = loop(W.brown, 1, t), rl = filt("lowpass", 420), rg = ctx.createGain();                 // гул кипения
      rg.gain.setValueAtTime(0, t); rg.gain.linearRampToValueAtTime(0, t + H * .7); rg.gain.linearRampToValueAtTime(.35, t + H + 4); rg.gain.setValueAtTime(.35, t + off); rg.gain.linearRampToValueAtTime(0, t + off + 6);
      chain(rs, rl, rg, cg); rs.stop(t + off + 7);
      blip({ gain: cg }, t + off, { type: "highpass", f: 1500, q: .7, peak: .35, dur: .015 });           // выключился
      const ps = loop(W.pink, 1, t + pour), pb = filt("bandpass", 380, 2.5), pg = ctx.createGain();      // наливаем: тон поднимается, чашка наполняется
      pb.frequency.setValueAtTime(380, t + pour); pb.frequency.exponentialRampToValueAtTime(1300, t + pour + 3.6);
      pg.gain.setValueAtTime(0, t + pour); pg.gain.linearRampToValueAtTime(.4, t + pour + .3); pg.gain.setValueAtTime(.4, t + pour + 3.3); pg.gain.linearRampToValueAtTime(0, t + pour + 3.8);
      chain(ps, pb, pg, cg); ps.stop(t + pour + 4);
      for (let k = 0; k < 3 + (R() * 3 | 0); k++) {                                                    // ложечка о чашку
        const s = t + pour + 5 + k * rr(.28, .42), f = rr(2900, 3500);
        tone(cg, s, { f: [[0, f], [.5, f]], env: [[.002, .05], [.5, 0]] }); tone(cg, s, { f: [[0, f * 1.47], [.3, f * 1.47]], env: [[.002, .025], [.3, 0]] });
      }
      kettle.ph = { t, H, B, off, pour }; kettle.end = t + end;
    }
    kettle.tick = (t0, dt) => {
      scene(kettle, t0);
      if (!kettle.end || kettle.end < t0) kettleCycle(Math.max(t0 + .3, kettle.end || 0));
      const p = kettle.ph, rate = x => x < p.H * .6 ? 0 : x < p.H ? 18 * (x - p.H * .6) / (p.H * .4) : x < p.off ? 55 : x < p.off + 6 ? 55 * (1 - (x - p.off) / 6) : 0;
      for (let t = t0; t < t0 + dt; t += .01) if (R() < rate(t - p.t) * .01) bubble(kettle.cur || kettle.gain, t, 180 * Math.pow(4, R()), .015 + R() * .04, rr(-.3, .3));
    };

    /* Страницы и перо: перелистывание с шорохом, письмо пером словами и паузами */
    const pages = L.pages = { gain: amp(0), w: 0, sesEnd: 0 };
    chain(loop(W.brown, .6), filt("lowpass", 220), amp(.1), pages.gain);                              // тихая комната
    function pageTurn(t) {
      const d = rr(.55, .9), p = pan(pages.gain, rr(-.4, .4)), s = loop(W.pink, 1, t), bp = filt("bandpass", 1500, .9), g = ctx.createGain();
      bp.frequency.setValueAtTime(1200, t); bp.frequency.linearRampToValueAtTime(rr(4000, 5600), t + d * .45); bp.frequency.linearRampToValueAtTime(1600, t + d);
      g.gain.setValueAtTime(0, t);
      const n = 3 + (R() * 3 | 0);
      for (let k = 0; k < n; k++) { const a = t + d * k / n; g.gain.linearRampToValueAtTime(rr(1.5, 2.6) * Math.sin(Math.PI * (k + .5) / n), a + d / n * .5); g.gain.linearRampToValueAtTime(.35, a + d / n); }
      g.gain.linearRampToValueAtTime(0, t + d + .05);
      chain(s, bp, g, p); s.stop(t + d + .1);
      blip(pages, t + d, { type: "lowpass", f: 450, q: .7, peak: .7, dur: .07 });                         // страница легла
    }
    function stroke(t, d) {
      const f = rr(3000, 5500), s = loop(W.white, 1, t), bp = filt("bandpass", f, rr(2, 5)), g = ctx.createGain();
      bp.frequency.setValueAtTime(f, t); bp.frequency.linearRampToValueAtTime(f * rr(.8, 1.2), t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(rr(.4, .6), t + .012);
      for (let x = t + .04; x < t + d - .02; x += rr(.03, .07)) g.gain.linearRampToValueAtTime(rr(.15, .55), x);   // нажим пера то сильнее, то слабее
      g.gain.linearRampToValueAtTime(0, t + d);
      chain(s, bp, g, pan(pages.gain, .15)); s.stop(t + d + .05);
    }
    pages.tick = (t0, dt) => {
      every(pages, "turn", t0, dt, 14, 35, pageTurn);
      if (!pages.w || pages.w < t0 - 1) { pages.w = t0 + rr(1, 3); pages.sesEnd = pages.w + rr(4, 9); }
      while (pages.w < t0 + dt) {
        let t = pages.w;
        if (t > pages.sesEnd) { pages.w = t + rr(5, 14); pages.sesEnd = pages.w + rr(4, 9); continue; }
        for (let k = 0, n = 3 + (R() * 6 | 0); k < n; k++) { const d = rr(.08, .35); stroke(t, d); t += d + rr(.04, .14); }   // одно «слово»
        pages.w = t + rr(.2, .6);
      }
    };

    /* Осенний трамвай: остановка, двери, звонок, разгон, стук колёс на стыках, торможение */
    const tram = L.tram = { gain: amp(0) };
    function tramCycle(t) {
      const cg = amp(1); cg.connect(tram.gain); tram.cur = cg;
      const dep = t + rr(8, 11), acc = dep + rr(9, 12), brk = acc + rr(22, 45), end = brk + rr(8, 10);
      const v = x => x < dep ? 0 : x < acc ? .5 - .5 * Math.cos(Math.PI * (x - dep) / (acc - dep)) : x < brk ? 1 : x < end ? .5 + .5 * Math.cos(Math.PI * (x - brk) / (end - brk)) : 0;
      const dv = x => Math.abs(v(x + .2) - v(x - .2)) / .4;
      const ms = ctx.createOscillator(), m2 = ctx.createOscillator(), mb = filt("bandpass", 500, 1.2), mg = ctx.createGain();   // тяговый мотор
      ms.type = "sawtooth"; m2.type = "triangle";
      const rs = loop(W.brown, 1, t), rl = filt("lowpass", 120), rg = ctx.createGain();                 // гул вагона
      const ws = loop(W.pink, 1, t), wb = filt("bandpass", 2400, .8), wg = ctx.createGain();            // шорох колёс
      for (let x = t; x <= end + .5; x += .25) {
        const s = v(x), a = dv(x);
        ms.frequency.linearRampToValueAtTime(70 + 280 * s, x); m2.frequency.linearRampToValueAtTime(140 + 560 * s, x);
        mg.gain.linearRampToValueAtTime(.006 + .05 * Math.min(1, a * 6) * (.3 + s) + .006 * s, x);
        rl.frequency.linearRampToValueAtTime(110 + 260 * s, x); rg.gain.linearRampToValueAtTime(.22 + .45 * s, x);
        wg.gain.linearRampToValueAtTime(.05 * s, x);
      }
      chain(ms, mb, mg, cg); m2.connect(mb); ms.start(t); m2.start(t); ms.stop(end + 1); m2.stop(end + 1);
      chain(rs, rl, rg, cg); rs.stop(end + 1); chain(ws, wb, wg, cg); ws.stop(end + 1);
      const door = x => {                                                                               // двери: шипение и стук
        const s = loop(W.white, 1, x), bp = filt("bandpass", 2600, .9), g = ctx.createGain();
        g.gain.setValueAtTime(0, x); g.gain.linearRampToValueAtTime(.16, x + .05); g.gain.exponentialRampToValueAtTime(.001, x + 1);
        chain(s, bp, g, cg); s.stop(x + 1.1); blip({ gain: cg }, x + .9, { type: "lowpass", f: 300, q: 1, peak: .5, dur: .12 });
      };
      door(t + .6); door(dep - 2.6);
      [0, .38].forEach(o => [[1850, .07], [2790, .035], [4100, .015]].forEach(([f, a]) => tone(cg, dep - 1.1 + o, { f: [[0, f], [1.3, f]], env: [[.003, a], [1.3, 0]] })));   // звонок «дзинь-дзинь»
      if (R() < .6) { const s = acc + rr(3, 12), f = rr(2600, 3200);                                   // колёса поют на повороте
        tone(pan(cg, .3), s, { f: [[0, f], [.6, f * 1.03], [1.2, f * .98], [1.9, f * 1.02], [2.6, f]], env: [[.5, .012], [2, .012], [2.6, 0]] }); }
      tram.v = v; tram.end = end; tram.joint = dep + 2;
    }
    tram.tick = (t0, dt) => {
      scene(tram, t0);
      if (!tram.end || tram.end < t0) { tramCycle(Math.max(t0 + .3, tram.end || 0)); }
      while (tram.joint < t0 + dt) {                                                                    // стыки рельсов: «ту-дух»
        const t = tram.joint, s = tram.v(t);
        if (s > .15) {
          const gap = clampN(.11 / s, .09, .5);
          [0, gap].forEach((o, k) => { blip({ gain: tram.cur || tram.gain }, t + o, { type: "lowpass", f: 520, q: 1.2, peak: .35 * s + .1, dur: .09 }); blip({ gain: tram.cur || tram.gain }, t + o, { type: "highpass", f: 2500, q: .7, peak: .05 * s, dur: .02, pan: k ? .2 : -.2 }); });
        }
        tram.joint = t + (s > .15 ? clampN(1.5 / s, 1.4, 4) : .5);
      }
    };
    const clampN = (x, a, b) => Math.max(a, Math.min(b, x));

    /* Мягкий шум: ровный тёмный (коричневый) шум, помогает сосредоточиться и уснуть */
    const brown = L.brown = { gain: amp(0) };
    chain(loop(W.brown, 1), filt("lowpass", 650), filt("highpass", 30), amp(.42), brown.gain);
    chain(loop(W.pink, .6), filt("lowpass", 380), amp(.25), brown.gain);

    /* ── Музыка: сочиняется на ходу, каждый раз немного по-новому ── */
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const hallIR = ctx.createBuffer(2, ctx.sampleRate * 3.2, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = hallIR.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / d.length, 2.5); }
    const hall = ctx.createConvolver(); hall.buffer = hallIR;

    /* мягкое электропианино: основной тон, лёгкий второй обертон, быстро тающий «удар» */
    function keyNote(dest, t, m, vel, dur) {
      const f = hz(m), g = ctx.createGain(), lp = filt("lowpass", 1800 + vel * 1500);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * .16, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
      [[1, 1, "sine"], [1.0035, .35, "sine"], [2, .12, "sine"], [3, .04, "triangle"]].forEach(([k, a, type]) => {
        const o = ctx.createOscillator(), og = amp(a); o.type = type; o.frequency.value = f * k;
        if (k >= 2) { og.gain.setValueAtTime(a, t); og.gain.exponentialRampToValueAtTime(.0005, t + dur * .35); }
        chain(o, og, g); o.start(t); o.stop(t + dur + .05);
      });
      chain(g, lp, dest);
    }

    /* Музыка для учёбы: спокойные джазовые аккорды, ~66 ударов в минуту */
    const study = L.study = { gain: amp(0), bar: 0, at: 0 };
    const sOut = amp(1.3); sOut.connect(study.gain); const sSend = amp(.35); sOut.connect(sSend); chain(sSend, hall, study.gain);
    const PROG = [ // [бас, аккорд] — Fmaj7, Em7, Dm9, Cmaj7 / Am9, Dm7, G7sus, Cmaj9
      [41, [57, 60, 64, 69]], [40, [55, 59, 62, 67]], [38, [57, 60, 64, 65]], [36, [55, 59, 64, 67]],
      [45, [55, 59, 60, 64]], [38, [57, 60, 65, 69]], [43, [57, 60, 65, 67]], [36, [55, 59, 62, 64]]];
    const PENTA = [72, 74, 76, 79, 81, 84];
    study.tick = (t0, dt) => {
      const beat = 60 / 66;
      if (!study.at) study.at = t0 + .2;
      while (study.at < t0 + dt) {
        const t = study.at, [bass, ch] = PROG[study.bar % PROG.length], hum = () => (R() - .5) * .03;
        keyNote(sOut, t, bass, .55, beat * 4.2);
        ch.forEach((m, i) => keyNote(sOut, t + i * .045 + hum(), m, .38 + R() * .1, beat * 3.6));   // мягко «перебрать» аккорд
        for (let e = 2; e < 8; e++) if (R() < .32) keyNote(sOut, t + e * beat / 2 + hum(), ch[R() * ch.length | 0] + 12, .25 + R() * .15, beat * 2);
        if (R() < .6) { let s = t + beat * (1 + (R() * 2 | 0)), m = PENTA[R() * PENTA.length | 0];          // короткая мелодия сверху
          for (let k = 0; k < 1 + (R() * 3 | 0); k++) { keyNote(sOut, s + hum(), m, .3 + R() * .15, beat * 2.5); s += beat * (R() < .5 ? 1 : .5); m = PENTA[Math.max(0, Math.min(PENTA.length - 1, PENTA.indexOf(m) + (R() < .5 ? -1 : 1)))]; } }
        study.bar++; study.at += beat * 4;
      }
    };

    /* Медитация: тихий гул ре + квинта, поющие чаши и редкие колокольчики */
    const calm = L.calm = { gain: amp(0) };
    const cOut = amp(1); cOut.connect(calm.gain); const cSend = amp(.5); cOut.connect(cSend); chain(cSend, hall, calm.gain);
    const pad = amp(.0); chain(pad, filt("lowpass", 700), calm.gain);
    [[38, .16], [45, .1], [50, .07], [57, .03]].forEach(([m, a], i) => [0, 1.6].forEach(det => {   // пары чуть расстроенных тонов «дышат»
      const o = ctx.createOscillator(), g = amp(a); o.frequency.value = hz(m) + det * (i + 1) * .25; chain(o, g, pad); o.start(); }));
    { const o = ctx.createOscillator(), d = amp(.15); o.frequency.value = .045; o.connect(d).connect(pad.gain); o.start(); pad.gain.value = .25; }
    const D_PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81];
    function bowl(t, m, v) {
      const f = hz(m);
      [[1, 1, 9], [1.004, .6, 9], [2.71, .35, 5], [5.15, .12, 3]].forEach(([k, a, d]) => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * k;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .015); g.gain.exponentialRampToValueAtTime(.0003, t + d);
        chain(o, g, pan(cOut, R() * .8 - .4)); o.start(t); o.stop(t + d + .1);
      });
    }
    calm.tick = (t0, dt) => {
      every(calm, "bowl", t0, dt, 7, 14, t => bowl(t, D_PENTA[R() * 4 | 0] - 12, .12));
      every(calm, "chime", t0, dt, 3, 9, t => { const n = 1 + (R() * 3 | 0); for (let i = 0; i < n; i++) keyNote(cOut, t + i * (.6 + R() * .5), D_PENTA[3 + (R() * 6 | 0)], .18 + R() * .1, 4); });
    };

    /* музыка на живых инструментах (muzyka.js) добавляет свои слои */
    (window.ZVUKI_MUS || []).forEach(f => { try { f({ ctx, L, amp, filt, chain, pan, loop, W, R, hz, hall }); } catch (e) { console.error(e); } });

    master = amp(vol);
    const comp = ctx.createDynamicsCompressor();
    Object.values(L).forEach(l => l.gain.connect(master));
    master.connect(comp).connect(ctx.destination);

    // планировщик событий (капли, машины, треск) с запасом 0.3 с
    let ahead = ctx.currentTime;
    setInterval(() => {
      const now = ctx.currentTime;
      if (ahead < now) ahead = now;
      const dt = now + .3 - ahead; if (dt <= 0) return;
      Object.values(L).forEach(l => l.on && l.tick && l.tick(ahead, dt));
      ahead += dt;
    }, 100);
  }

  function unlock() {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); build(); }
    if (!unlocked) { iosUnmute(); unlocked = true; }
    if (ctx.state === "suspended") ctx.resume();
  }

  window.ZVUKI = {
    toggle(name, on) {
      unlock();
      const l = L[name]; l.on = on === undefined ? !l.on : on;
      l.gain.gain.setTargetAtTime(l.on ? 1 : 0, ctx.currentTime, l.on ? .6 : .35);
      return l.on;
    },
    volume(v) { vol = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, .1); },
    isOn: name => !!(L[name] && L[name].on),
    _L: L
  };
})();
