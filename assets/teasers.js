/* Анонс 2 сезона: два тизера с обложками. Один и тот же блок на главной и на странице сериала.
   Список тизеров — window.TEASERS в data/episodes.js; пустой список убирает блок с обеих страниц.
   renderTeasers(секция <section id="anons" hidden>, путь до корня сайта). */
(function () {
  const css = `#anons{scroll-margin-top:80px;background:radial-gradient(90% 70% at 70% 100%,rgba(255,110,30,.13),transparent 70%)}
#anons .wrap{display:grid;grid-template-columns:1fr minmax(0,620px);gap:36px;align-items:center}
#anons .sec-head{margin:0;gap:12px}
#anons .eyebrow{color:var(--ember)}
#anons p{margin:0}
.tz-row{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start}
.tz{margin:0;display:flex;flex-direction:column;gap:10px;min-width:0}
.tz-box{width:100%;aspect-ratio:9/16;border-radius:16px;overflow:hidden;background:var(--ink);border:1px solid rgba(255,140,60,.35)}
.tz-box iframe{display:block;width:100%;height:100%;border:0}
.tz-box .poster-play{left:16%;top:61%;width:56px;height:56px}
.tz-box .poster-play svg{width:24px;height:24px}
.tz figcaption{font:400 18px/1.35 var(--display);text-wrap:balance}
@media (max-width:860px){#anons .wrap{grid-template-columns:1fr;gap:22px}.tz-row{gap:12px}.tz figcaption{font-size:16px}
  .tz-box .poster-play{width:44px;height:44px;left:18%}.tz-box .poster-play svg{width:19px;height:19px}
  .tz.on{grid-column:1/-1;width:100%;max-width:380px;margin-inline:auto}}`;
  window.renderTeasers = (sec, base = "") => {
    const T = window.TEASERS || [];
    if (!sec || !T.length) return;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    sec.innerHTML = `<div class="wrap">
  <div class="sec-head"><div class="eyebrow">Анонс</div><h2>2 сезон уже скоро</h2>
    <p class="muted">Год назад Артур разбил Ане сердце и исчез. Теперь она выходит замуж за его брата. Но Артур вернулся, и отдавать её он не собирается.</p></div>
  <div class="tz-row" id="tzRow"></div>
</div>`;
    const row = sec.querySelector(".tz-row");
    row.innerHTML = T.map(t => `<figure class="tz"><div class="tz-box"><button class="poster" aria-label="Смотреть тизер: ${t.title}"><img src="${base}${t.cover}" alt="${t.alt}" width="720" height="1280" loading="lazy"><span class="poster-play"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg></span></button></div><figcaption>${t.title}</figcaption></figure>`).join("");
    /* по нажатию — плеер ВК; на телефоне включённый тизер раскрывается на всю ширину */
    row.querySelectorAll(".poster").forEach((b, i) => b.onclick = () => { const t = T[i], f = b.closest(".tz"); f.classList.add("on");
      window.track && track("serial", "play", "Анонс 2 сезона: " + t.title);
      f.querySelector(".tz-box").innerHTML = `<iframe src="${vkEmbed(t.clip)}&autoplay=1" title="${t.title}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock" allowfullscreen></iframe>`; });
    sec.hidden = false;
    if (location.hash === "#anons") sec.scrollIntoView();
  };
})();
