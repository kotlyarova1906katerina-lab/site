/* Тлеющая фотография на главной. Края картинки выгорели неровно: жёлтая подпалина → коричневый
   ожог → чёрный уголь, а по самой кромке ползёт жар — то тут, то там вспыхивают угольки.
   Кромку отдаёт в window.BURN_EDGE — оттуда ash.js пускает искры и пепел. */
(function () {
  const wrap = document.querySelector('.burn-photo');
  if (!wrap) return;
  const img = wrap.querySelector('img');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PAD = 22;                       // запас вокруг фото под свечение
  const TAU = Math.PI * 2;
  const cv = document.createElement('canvas');
  cv.className = 'burn-cv'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none';
  wrap.appendChild(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, base = null, glowSpr = null, P = [], N = 0, SEG = 6;
  let n1 = null, n2 = null, spots = [], running = false, raf = 0, vis = true, t0 = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // гладкий периодический шум по периметру (0..1), таблица на 1024 точки
  function noiseTable(kMax, pow) {
    const w = Array.from({ length: kMax }, (_, i) => ({ k: i + 1, a: Math.pow(i + 1, -pow) * rnd(.5, 1.3), p: rnd(0, TAU) }));
    const T = new Float32Array(1024); let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 1024; i++) { let v = 0; w.forEach(q => v += q.a * Math.sin(TAU * q.k * i / 1024 + q.p)); T[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < 1024; i++) T[i] = (T[i] - lo) / (hi - lo);
    return T;
  }
  const at = (T, s) => { s = ((s % 1) + 1) % 1 * 1024; const i = s | 0, f = s - i; return T[i] * (1 - f) + T[(i + 1) & 1023] * f; };

  // точки скруглённого прямоугольника по часовой стрелке, с нормалью внутрь
  function rrect(R, n) {
    const L1 = W - 2 * R, L2 = H - 2 * R, A = Math.PI * R / 2, per = 2 * (L1 + L2) + 4 * A;
    const parts = [
      [L1, u => [R + u * L1, 0, 0, 1]],
      [A, u => { const a = -Math.PI / 2 + u * Math.PI / 2; return [W - R + R * Math.cos(a), R + R * Math.sin(a), -Math.cos(a), -Math.sin(a)]; }],
      [L2, u => [W, R + u * L2, -1, 0]],
      [A, u => { const a = u * Math.PI / 2; return [W - R + R * Math.cos(a), H - R + R * Math.sin(a), -Math.cos(a), -Math.sin(a)]; }],
      [L1, u => [W - R - u * L1, H, 0, -1]],
      [A, u => { const a = Math.PI / 2 + u * Math.PI / 2; return [R + R * Math.cos(a), H - R + R * Math.sin(a), -Math.cos(a), -Math.sin(a)]; }],
      [L2, u => [0, H - R - u * L2, 1, 0]],
      [A, u => { const a = Math.PI + u * Math.PI / 2; return [R + R * Math.cos(a), R + R * Math.sin(a), -Math.cos(a), -Math.sin(a)]; }]
    ];
    const out = [];
    for (let i = 0; i < n; i++) {
      let d = i / n * per, k = 0;
      while (k < 7 && d > parts[k][0]) { d -= parts[k][0]; k++; }
      out.push(parts[k][1](Math.min(1, d / parts[k][0])));
    }
    return out;
  }

  function build() {
    if (!img.naturalWidth) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = wrap.getBoundingClientRect(); W = r.width; H = r.height;
    if (!W || !H) return;
    const CW = W + PAD * 2, CH = H + PAD * 2;
    cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr);
    cv.style.cssText = `position:absolute;left:${-PAD}px;top:${-PAD}px;width:${CW}px;height:${CH}px;pointer-events:none`;

    const m = Math.min(W, H) * .045, R = m * 2.4;
    N = Math.round((2 * (W + H)) / 1.6 / SEG) * SEG;          // точка примерно на каждые 1,6 px
    const rr = rrect(R, N);
    const big = noiseTable(18, .8), mid = noiseTable(40, .6);
    const bites = Array.from({ length: 5 + (Math.random() * 3 | 0) }, () => ({ s: Math.random(), w: rnd(.008, .025), a: rnd(.5, 1.1) }));
    // мелкая «рваность» кромки: сглаженный случайный шум
    let jit = Array.from({ length: N }, () => rnd(-1, 1));
    for (let pass = 0; pass < 2; pass++) jit = jit.map((_, i) => (jit[(i - 1 + N) % N] + jit[i] * 2 + jit[(i + 1) % N]) / 4);
    P = rr.map(([x, y, nx, ny], i) => {
      const s = i / N;
      let v = at(big, s) * .75 + at(mid, s * 3) * .25;
      bites.forEach(b => { let d = Math.abs(s - b.s); d = Math.min(d, 1 - d); v += b.a * Math.exp(-(d * d) / (2 * b.w * b.w)); });
      const depth = Math.min(R * .92, m * (.15 + .8 * v) + jit[i] * m * .28);
      const c = m * (.22 + .45 * at(mid, s + .37));          // ширина угля
      const sv = at(big, s + .61) * .55 + at(mid, s * 2 + .2) * .45;
      const sc = c + m * (.35 + 2.4 * sv * sv);                 // ширина подпалины: где-то узкая, где-то пятном
      return { x: x + nx * depth + PAD, y: y + ny * depth + PAD, nx, ny, c, sc };
    });

    const mk = () => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const g = c.getContext('2d'); g.scale(dpr, dpr); return [c, g]; };
    const trace = (g, off, rev) => {
      const pts = off ? P.map(p => [p.x + p.nx * off(p), p.y + p.ny * off(p)]) : P.map(p => [p.x, p.y]);
      if (rev) pts.reverse();
      pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
    };
    const soft = (g, px) => { if ('filter' in g) g.filter = px ? `blur(${px}px)` : 'none'; };

    const [bc, b] = mk();
    b.save(); b.beginPath(); trace(b); b.clip();
    const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
    b.drawImage(img, PAD + (W - iw) / 2, PAD + (H - ih) * .45, iw, ih);
    // подпалина: фото желтеет и темнеет к краю
    b.globalCompositeOperation = 'multiply';
    soft(b, 9); b.fillStyle = 'rgba(215,160,95,.75)'; b.beginPath(); trace(b); trace(b, p => p.sc * 1.35, true); b.fill();
    soft(b, 5); b.fillStyle = 'rgba(140,80,35,.8)'; b.beginPath(); trace(b); trace(b, p => p.c + (p.sc - p.c) * .45, true); b.fill();
    b.globalCompositeOperation = 'source-over';
    // уголь по самому краю
    soft(b, 1.4); b.fillStyle = 'rgba(14,8,5,.97)'; b.beginPath(); trace(b); trace(b, p => p.c, true); b.fill();
    soft(b, 0);
    // крупинки серого пепла на угле
    for (let i = 0; i < N; i += 2) {
      if (Math.random() > .35) continue;
      const p = P[i], d = rnd(.15, .9) * p.c;
      b.fillStyle = `rgba(${150 + Math.random() * 60 | 0},${145 + Math.random() * 50 | 0},${140 + Math.random() * 40 | 0},${rnd(.15, .45)})`;
      b.fillRect(p.x + p.nx * d - .6, p.y + p.ny * d - .6, rnd(.8, 1.8), rnd(.8, 1.8));
    }
    b.restore();
    base = bc;

    // спрайт уголька
    glowSpr = document.createElement('canvas'); glowSpr.width = glowSpr.height = 64;
    const gg = glowSpr.getContext('2d'), gr = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,190,1)'); gr.addColorStop(.12, 'rgba(255,190,90,.9)'); gr.addColorStop(.35, 'rgba(255,110,30,.4)'); gr.addColorStop(1, 'rgba(200,40,0,0)');
    gg.fillStyle = gr; gg.fillRect(0, 0, 64, 64);

    n1 = noiseTable(26, .55); n2 = noiseTable(34, .5);
    spots = Array.from({ length: Math.max(5, Math.round((W + H) / 140)) }, () => ({ s: Math.random(), v: rnd(.0012, .004) * (Math.random() < .5 ? -1 : 1), f: rnd(2, 5), p: rnd(0, TAU), a: rnd(.6, 1) }));

    img.style.opacity = '0';
    window.BURN_EDGE = { el: wrap, pick };
    t0 = performance.now();
    draw(t0);
  }

  let lastT = 0;
  function heatAt(s, t) {
    let h = at(n1, s + t * .006) * .75 + at(n2, s - t * .0045) * .75 - .62;
    spots.forEach(q => { const ps = ((q.s + q.v * t) % 1 + 1) % 1; let d = Math.abs(s - ps); d = Math.min(d, 1 - d); h += q.a * .9 * Math.exp(-(d * d) / (2 * .009 * .009)); });
    return Math.max(0, Math.min(1, h));
  }
  // точка кромки для искр (в координатах .burn-photo): чаще из горячих мест
  function pick() {
    if (!P.length) return null;
    const t = lastT;
    for (let k = 0; k < 6; k++) {
      const i = Math.random() * N | 0, h = heatAt(i / N, t);
      if (h > .35 || k === 5) return [P[i].x - PAD, P[i].y - PAD, h];
    }
  }

  function draw(now) {
    if (!base) return;
    const t = (now - t0) / 1000; lastT = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    const flick = .88 + .12 * Math.sin(t * 13) * Math.sin(t * 7.3);
    for (let i = 0; i < N; i += SEG) {
      const h = heatAt((i + SEG / 2) / N, t) * flick;
      ctx.beginPath();
      for (let j = 0; j <= SEG; j++) { const p = P[(i + j) % N]; j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
      if (h > .04) {
        ctx.strokeStyle = `rgba(255,80,15,${(.16 * h).toFixed(3)})`; ctx.lineWidth = 9; ctx.stroke();
        ctx.strokeStyle = `rgba(255,130,40,${(.42 * h).toFixed(3)})`; ctx.lineWidth = 3.6; ctx.stroke();
      }
      const r = 110 + 145 * Math.min(1, h * 1.3) | 0, g = 25 + 205 * h * h | 0, bl = 8 + 150 * h * h * h | 0;
      ctx.strokeStyle = `rgba(${r},${g},${bl},${(.28 + .72 * h).toFixed(3)})`; ctx.lineWidth = .9 + 1.1 * h; ctx.stroke();
    }
    spots.forEach(q => {
      const ps = ((q.s + q.v * t) % 1 + 1) % 1, p = P[Math.round(ps * N) % N];
      const a = q.a * (.55 + .45 * Math.sin(t * q.f + q.p)) * flick, sz = 16 + 14 * a;
      ctx.globalAlpha = Math.max(0, a); ctx.drawImage(glowSpr, p.x - sz / 2, p.y - sz / 2, sz, sz);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  function loop(now) { raf = 0; if (!running) return; draw(now); raf = requestAnimationFrame(loop); }
  function start() { if (still || running || !base) return; running = true; raf = requestAnimationFrame(loop); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  const go = () => { build(); vis && !document.hidden ? start() : stop(); };
  img.complete && img.naturalWidth ? go() : img.addEventListener('load', go, { once: true });
  new IntersectionObserver(es => { vis = es[0].isIntersecting; vis && !document.hidden ? start() : stop(); }).observe(wrap);
  document.addEventListener('visibilitychange', () => { vis && !document.hidden ? start() : stop(); });
  let rt, lw = innerWidth; addEventListener('resize', () => { if (innerWidth === lw) return; lw = innerWidth; clearTimeout(rt); rt = setTimeout(() => { stop(); go(); }, 200); });
})();
