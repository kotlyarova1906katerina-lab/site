/* Пепел над названием: хлопья разлетаются от заголовка, часть летит прямо в зрителя,
   «прилипает» к экрану и медленно растворяется. Рисуется на холсте поверх .hero.
   Хлопья заранее рисуются в маленькие картинки (спрайты), в кадре они только двигаются — так быстро и на телефоне. */
(function () {
  const box = document.querySelector('.title-ash');
  if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const hero = box.closest('.hero') || box.parentElement;
  const cv = document.createElement('canvas');
  cv.className = 'ash-fx'; cv.setAttribute('aria-hidden', 'true');
  hero.appendChild(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, CX = 0, CY = 0, TW = 200, TH = 60;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const small = () => W < 700;

  function measure() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const hb = hero.getBoundingClientRect();
    W = hb.width; H = hb.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rg = document.createRange(); rg.selectNodeContents(box.querySelector('h1'));
    const rs = [...rg.getClientRects()];
    if (rs.length) {
      const L = Math.min(...rs.map(r => r.left)), R = Math.max(...rs.map(r => r.right));
      const T = Math.min(...rs.map(r => r.top)), B = Math.max(...rs.map(r => r.bottom));
      CX = (L + R) / 2 - hb.left; CY = (T + B) / 2 - hb.top; TW = R - L; TH = B - T;
    }
  }

  /* ---------- спрайты ---------- */
  function shape() {   // рваный обгоревший лепесток: много точек, глубокие зазубрины, вытянутый
    const n = 11 + (Math.random() * 8 | 0), pts = [], stretch = rnd(.45, .85), skew = rnd(-.35, .35);
    let r = rnd(.7, 1);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + rnd(-.18, .18);
      r = Math.min(1, Math.max(.5, r + rnd(-.22, .22)));
      const rr = Math.random() < .16 ? r * rnd(.35, .6) : r;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr * stretch;
      pts.push([x + y * skew, y]);
    }
    return pts;
  }
  // спрайт: фигура радиусом 1 занимает px/2.4, по краям запас под мягкость
  function makeSprite(px, L, soft) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d'), u = px / 2.4, pts = shape();
    g.translate(px / 2, px / 2);
    if (soft && 'filter' in g) g.filter = `blur(${(px / 120).toFixed(2)}px)`;
    const path = () => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x * u, y * u) : g.moveTo(x * u, y * u)); g.closePath(); };
    const gr = g.createRadialGradient(u * .1, 0, u * .05, 0, 0, u);
    gr.addColorStop(0, `hsl(24,6%,${L * .32}%)`);              // обугленная середина
    gr.addColorStop(.45, `hsl(28,5%,${L * .62}%)`);
    gr.addColorStop(.85, `hsl(32,7%,${L}%)`);
    gr.addColorStop(1, `hsla(36,12%,${Math.min(94, L + 14)}%,.55)`); // тонкий светлый край
    g.fillStyle = gr; path(); g.fill();
    if (px >= 48) {   // прожилки, как на сгоревшей бумаге
      g.globalAlpha = .35; g.strokeStyle = `hsl(25,5%,${L * .25}%)`; g.lineWidth = Math.max(.6, u * .03);
      g.beginPath();
      for (let k = 0; k < 3; k++) { const p = pts[(k * 4) % pts.length]; g.moveTo(0, 0); g.quadraticCurveTo(p[0] * u * .3, p[1] * u * .6, p[0] * u * .8, p[1] * u * .8); }
      g.stroke();
    }
    return c;
  }
  const driftPool = Array.from({ length: 18 }, () => makeSprite(28, rnd(48, 82), false));
  const glow = (() => {   // тёплое свечение тлеющей искры
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,190,110,.95)'); gr.addColorStop(.35, 'rgba(255,120,40,.55)'); gr.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return c;
  })();

  // языки пламени над кнопкой «Смотреть сериал»: мягкие пятна, остывают от белого к тёмно-красному
  const fireBtn = hero.querySelector('.btn-fire');
  const flameSpr = [[255, 226, 140], [255, 168, 62], [242, 94, 26], [165, 38, 12]].map(([r, g, b]) => {
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const x = c.getContext('2d'), gr = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, `rgba(${r},${g},${b},.9)`); gr.addColorStop(.45, `rgba(${r},${g},${b},.35)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 48, 48); return c;
  });
  const flames = []; let flameAcc = 0, nextBtnSpark = .4;

  /* ---------- частицы ---------- */
  const flakes = [], dust = [];
  function spawn(toScreen, burst, at) {
    const x = at ? at[0] : CX + rnd(-.5, .5) * TW * .9, y = at ? at[1] : CY + rnd(-.5, .5) * TH * .8;
    const a = rnd(0, Math.PI * 2), sp = burst ? rnd(60, 260) : rnd(15, 70);
    const f = {
      x, y, ox: x - CX, oy: y - CY,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .7 - (burst ? 40 : 20),
      s: rnd(2.2, small() ? 5 : 6.5), spr: driftPool[Math.random() * driftPool.length | 0], L: 60,
      rot: rnd(0, 6.28), vr: rnd(-2.2, 2.2), ph: rnd(0, 6.28), vph: rnd(2, 5),
      heat: Math.random() < .35 ? rnd(.5, 1) : 0, t: 0, life: rnd(3.5, 7.5), wob: rnd(0, 100),
      scr: toScreen, z: 1, vz: rnd(.45, .75), st: 'fly', stuck: 0, hold: rnd(.8, 1.8), melt: rnd(3.5, 6)
    };
    if (toScreen) {   // летит в зрителя
      const tx = rnd(.06, .94) * W, ty = rnd(.14, .9) * H;   // куда «прилипнет» — в любом месте первого экрана
      f.dx = tx - x; f.dy = ty - y;
      f.s = rnd(2.6, 4.2); f.L = rnd(62, 84); f.heat = 0; f.spr = makeSprite(Math.round(96 * dpr), f.L, true);
    }
    flakes.push(f);
  }

  // искры и пепел с тлеющей кромки фотографии (assets/burn.js)
  function edgePoint() {
    const E = window.BURN_EDGE, q = E && E.pick(); if (!q) return null;
    const er = E.el.getBoundingClientRect(), hr = hero.getBoundingClientRect();
    return [q[0] + er.left - hr.left, q[1] + er.top - hr.top, er, q[2]];
  }
  function spawnEdge() {
    const p = edgePoint(); if (!p) return;
    const [x, y, er] = p, cx = er.left + er.width / 2 - hero.getBoundingClientRect().left;
    const out = Math.sign(x - cx) || 1, ember = Math.random() < .35 + .5 * (p[3] || 0);
    flakes.push({
      x, y, vx: out * rnd(5, 35), vy: -rnd(25, 75), s: ember ? rnd(1, 1.8) : rnd(1.8, 3.6), ember,
      spr: driftPool[Math.random() * driftPool.length | 0], L: 60, rot: rnd(0, 6.28), vr: rnd(-2.5, 2.5), ph: rnd(0, 6.28), vph: rnd(2, 5),
      heat: ember ? 1 : (Math.random() < .3 ? rnd(.4, .8) : 0), t: 0, life: ember ? rnd(1.8, 3.4) : rnd(3, 5.5), wob: rnd(0, 100),
      scr: false, rise: rnd(18, 34)
    });
  }

  function draw(f, x, y, size, alpha, squash, onGlass) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(f.rot); ctx.scale(1, squash);
    const d = size * 2.4;
    if (onGlass) {   // лёгкая тень — будто хлопья лежат на стекле
      ctx.globalAlpha = alpha * .3;
      ctx.drawImage(f.spr, -d / 2 + size * .05, -d / 2 + size * .14, d * 1.05, d * 1.05);
    }
    ctx.globalAlpha = alpha;
    ctx.drawImage(f.spr, -d / 2, -d / 2, d, d);
    if (f.heat > .02) {
      ctx.globalCompositeOperation = 'lighter';
      if (f.ember) {   // искра с кромки фото: яркая точка с ореолом, мерцает и остывает
        const fl = .75 + .25 * Math.sin(f.t * 23 + f.wob), h = f.heat * fl;
        ctx.globalAlpha = h * .7; let gd = 14 + size * 6; ctx.drawImage(glow, -gd / 2, -gd / 2, gd, gd);
        ctx.globalAlpha = h; gd = 5 + size * 2; ctx.drawImage(glow, -gd / 2, -gd / 2, gd, gd);
        ctx.fillStyle = `rgba(255,${200 + 55 * h | 0},${120 + 100 * h | 0},${h.toFixed(2)})`; ctx.fillRect(-size * .45, -size * .45, size * .9, size * .9);
      } else {
        ctx.globalAlpha = f.heat * .9;
        const gd = size * 3.2; ctx.drawImage(glow, -gd / 2, -gd / 2, gd, gd);
      }
    }
    ctx.restore();
  }

  let last = 0, nextDrift = 0, nextScreen = 1.6, nextEdge = .5, nextEdgeScreen = 3.5, clock = 0, running = false, raf = 0;
  function step(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(.05, (now - (last || now)) / 1000); last = now; clock += dt;
    ctx.clearRect(0, 0, W, H);

    nextDrift -= dt; nextScreen -= dt; nextEdge -= dt; nextEdgeScreen -= dt;
    if (window.BURN_EDGE && nextEdge <= 0) { spawnEdge(); nextEdge = rnd(.06, .13) * (small() ? 1.6 : 1); }
    if (window.BURN_EDGE && nextEdgeScreen <= 0) {
      const p = edgePoint(), onScreen = flakes.filter(f => f.scr).length;
      if (p && onScreen < (small() ? 3 : 5)) spawn(true, false, [p[0], p[1]]);
      nextEdgeScreen = rnd(5, 9);
    }
    if (nextDrift <= 0) { spawn(false, false); nextDrift = rnd(.22, .45) * (small() ? 1.5 : 1); }
    if (nextScreen <= 0) {
      const onScreen = flakes.filter(f => f.scr).length;
      if (onScreen < (small() ? 3 : 5)) spawn(true, false);
      nextScreen = rnd(2.2, 4.2);
    }

    if (fireBtn) fire(dt);

    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i]; f.t += dt; f.ph += f.vph * dt; f.rot += f.vr * dt;
      f.heat = Math.max(0, f.heat - dt * (f.ember ? .24 : .45));
      const squash = .3 + .7 * Math.abs(Math.cos(f.ph));   // кувыркается в воздухе
      if (!f.scr) {
        const turb = Math.sin(clock * 1.3 + f.wob) * 18;
        f.vx += (turb - f.vx * .9) * dt; f.vy += ((f.rise ? -f.rise * Math.max(0, 1 - f.t / 1.6) + 10 : 14) - f.vy * .8) * dt;   // сопротивление воздуха; с фото сначала поднимается тёплым воздухом
        f.x += f.vx * dt; f.y += f.vy * dt;
        const k = f.t / f.life, a = k < .1 ? k / .1 : k > .6 ? Math.max(0, (1 - k) / .4) : 1;
        draw(f, f.x, f.y, f.s, a * .9, squash, false);
        if (k >= 1) flakes.splice(i, 1);
        continue;
      }
      if (f.st === 'fly') {      // приближается к экрану, ускоряясь
        f.vz += dt * .9; f.z = Math.max(0, f.z - f.vz * dt);
        const p = 1 - f.z, k = 1 + p * p * (small() ? 6 : 8);
        f.sx = CX + f.ox + f.dx * p * p + Math.sin(clock * 2 + f.wob) * 10 * p;
        f.sy = CY + f.oy + f.dy * p * p;
        draw(f, f.sx, f.sy, f.s * k, Math.min(1, f.t / .25) * .9, squash, false);
        if (f.z <= 0) {
          f.st = 'stuck'; f.size = f.s * k; f.sq = Math.max(.6, squash);
          for (let j = 0; j < 5; j++) dust.push({ x: f.sx, y: f.sy, vx: rnd(-40, 40), vy: rnd(-30, 25), r: rnd(.6, 1.6), t: 0, life: rnd(.6, 1.2), L: f.L });
        }
        continue;
      }
      // на стекле: держится, потом растворяется — рассыпается в пыль и медленно сползает
      f.stuck += dt;
      const melt = Math.max(0, (f.stuck - f.hold) / f.melt);
      if (melt > 0 && Math.random() < dt * 14 * (1 - melt * .6)) {
        const ang = rnd(0, 6.28), rr = f.size * rnd(.3, .9);
        dust.push({ x: f.sx + Math.cos(ang) * rr, y: f.sy + Math.sin(ang) * rr * f.sq, vx: rnd(-6, 6), vy: rnd(4, 16), r: rnd(.5, 1.4), t: 0, life: rnd(1.2, 2.6), L: f.L + 8 });
      }
      f.sy += dt * (2 + melt * 6);
      const alpha = .72 * (1 - melt) * (1 - melt);
      if (alpha <= .01) { flakes.splice(i, 1); continue; }
      draw(f, f.sx, f.sy, f.size * (1 - melt * .35), alpha, f.sq, true);
    }

    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]; d.t += dt; d.vx *= .97; d.vy += 6 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      const a = Math.max(0, 1 - d.t / d.life) * .7;
      if (a <= 0) { dust.splice(i, 1); continue; }
      ctx.fillStyle = `hsla(30,6%,${d.L}%,${a})`;
      ctx.fillRect(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
    }
    raf = requestAnimationFrame(step);
  }

  function fire(dt) {
    const br = fireBtn.getBoundingClientRect(), hb = hero.getBoundingClientRect();
    if (!br.width) return;
    const L = br.left - hb.left, T = br.top - hb.top, BW = br.width, rad = 12;
    const hot = fireBtn.matches(':hover') ? 1.6 : 1;
    // новые языки по верхней кромке (у скруглённых углов — чуть ниже)
    flameAcc += dt * BW / 200 * 120 * hot;
    while (flameAcc >= 1) {
      flameAcc--;
      const u = Math.random(), x = L + 5 + u * (BW - 10), e = Math.min(x - L, L + BW - x);
      const y = T + rnd(3, 7) + (e < rad ? (rad - e) * .6 : 0);
      // языки повыше в середине кнопки, пониже к краям
      const mid = 1 - Math.pow(Math.abs(u - .5) * 2, 2) * .5;
      flames.push({ x, y, vx: rnd(-6, 6), vy: -rnd(30, 60) * mid * (hot > 1 ? 1.25 : 1), s: rnd(7, 13) * (e < rad ? .7 : 1), t: 0, life: rnd(.4, .8) * mid, wob: rnd(0, 100) });
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = flames.length - 1; i >= 0; i--) {
      const f = flames[i]; f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { flames.splice(i, 1); continue; }
      f.vx += Math.sin(clock * 9 + f.wob) * 70 * dt * k; f.vy -= 45 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      // язык: к верху вытягивается и сужается, остывает от жёлтого к тёмно-красному
      const w = f.s * (1.1 - k * .75), h = f.s * (1.7 + k * 2.4), spr = flameSpr[Math.min(3, k * 4 | 0)];
      ctx.globalAlpha = (k < .12 ? k / .12 : 1) * (1 - k) * .75;
      ctx.drawImage(spr, f.x - w / 2, f.y - h * .72, w, h);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // искры с кнопки
    nextBtnSpark -= dt;
    if (nextBtnSpark <= 0) {
      nextBtnSpark = rnd(.18, .45) / hot;
      flakes.push({
        x: L + rnd(.08, .92) * BW, y: T + 2, vx: rnd(-20, 20), vy: -rnd(40, 85), s: rnd(1, 1.7), ember: true,
        spr: driftPool[Math.random() * driftPool.length | 0], L: 60, rot: 0, vr: 0, ph: 0, vph: 0,
        heat: 1, t: 0, life: rnd(1.3, 2.6), wob: rnd(0, 100), scr: false, rise: rnd(25, 45)
      });
    }
  }

  function start() { if (running) return; running = true; last = 0; if (!raf) raf = requestAnimationFrame(step); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  measure();
  // вход: облако пепла разлетается от названия, несколько хлопьев сразу летят в зрителя
  const n = small() ? 36 : 64;
  for (let i = 0; i < n; i++) setTimeout(() => spawn(false, true), i * 18);
  [250, 650, 1100, 1500, 2100].slice(0, small() ? 3 : 5).forEach(ms => setTimeout(() => spawn(true, false), ms));

  let vis = true;
  new IntersectionObserver(es => { vis = es[0].isIntersecting; vis && !document.hidden ? start() : stop(); }).observe(hero);
  document.addEventListener('visibilitychange', () => { vis && !document.hidden ? start() : stop(); });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(measure, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  start();
})();
