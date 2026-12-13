/* Предметы для игры «Уютная зима» (слияние). Две одинаковые вещи одного уровня сливаются в вещь следующего уровня.
   Картинки нарисованы прямо здесь, в SVG (viewBox 0 0 100 100), поэтому ничего не нужно грузить.
   CHAINS[id].items[i] — уровень i + 1: { name, svg }. Генераторы выдают вещи первого уровня.
   Цепочки до зимы назывались иначе (tea, dog, bow, jacket): старые сохранения переводит sliyanie/index.html. */
(function () {
  const S = "stroke-linecap=\"round\" stroke-linejoin=\"round\"";
  const steam = (x, y) => `<g fill="none" stroke="#f4efe6" stroke-width="3.2" ${S} opacity=".75"><path d="M${x} ${y}c-5-6 5-9 0-16"/><path d="M${x + 11} ${y + 2}c-5-6 5-9 0-16"/></g>`;
  const shine = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="3" ${S} opacity=".45"/>`;
  const heart = (x, y, s, c = "#e0896a") => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 6C-6-1-14 3-10 10L0 19 10 10C14 3 6-1 0 6Z" fill="${c}"/>`;
  const spark = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-7 1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8Z" fill="#f3d791"/>`;

  /* чашка чая на блюдце: x — сдвиг, k — масштаб */
  const teaCup = (fill = "#c8792c") => `
    <ellipse cx="50" cy="80" rx="34" ry="8" fill="#d9e2ea"/><ellipse cx="50" cy="78" rx="22" ry="4.5" fill="#b9c6d2"/>
    <path d="M76 52c10 0 12 14 0 16" fill="none" stroke="#f4efe6" stroke-width="6" ${S}/>
    <path d="M22 46h56c0 18-10 32-28 32S22 64 22 46Z" fill="#f4efe6"/>
    <ellipse cx="50" cy="46" rx="28" ry="6.5" fill="${fill}"/><ellipse cx="44" cy="45" rx="10" ry="2" fill="#fff" opacity=".25"/>
    <path d="M30 60c3 8 8 12 14 13" fill="none" stroke="#e9dcc8" stroke-width="3" ${S}/>`;
  const mug = (top) => `
    <path d="M70 44c14 0 14 22 0 22" fill="none" stroke="#c9644a" stroke-width="7" ${S}/>
    <path d="M26 38h46v34c0 8-6 12-14 12H40c-8 0-14-4-14-12Z" fill="#e0896a"/>
    <path d="M32 46v24" stroke="#fff" stroke-width="3" opacity=".35" ${S}/>
    ${heart(49, 58, .7, "#f4efe6")}
    <ellipse cx="49" cy="38" rx="23" ry="6" fill="#6b3f2a"/>${top || ""}`;
  const bow = (x, y, k, c = "#fbf3ee", line = "#e7a9b6") => `<g transform="translate(${x} ${y}) scale(${k})">
    <path d="M-3 4-14 26l8-2 4 7 6-24" fill="${c}" stroke="${line}" stroke-width="2.4" ${S}/>
    <path d="M3 4 14 26l-8-2-4 7-6-24" fill="${c}" stroke="${line}" stroke-width="2.4" ${S}/>
    <path d="M0 0C-10-14-28-12-26 0s18 10 26 0Z" fill="${c}" stroke="${line}" stroke-width="2.4" ${S}/>
    <path d="M0 0C10-14 28-12 26 0S8 10 0 0Z" fill="${c}" stroke="${line}" stroke-width="2.4" ${S}/>
    <path d="M-17-3c4-3 8-2 11 1M17-3c-4-3-8-2-11 1" fill="none" stroke="${line}" stroke-width="2" ${S} opacity=".8"/>
    <rect x="-6" y="-6" width="12" height="12" rx="4" fill="${c}" stroke="${line}" stroke-width="2.4"/></g>`;
  const beanie = (c = "#c0392b", cuff = "#a93226", y = 0) => `<g transform="translate(0 ${y})">
    <path d="M18 66C18 34 32 22 50 22s32 12 32 44Z" fill="${c}"/>
    <path d="M36 30c-6 8-9 20-9 34M50 24v40M64 30c6 8 9 20 9 34" fill="none" stroke="#000" stroke-width="2.4" opacity=".14" ${S}/>
    <path d="M30 34c4-5 9-8 15-9" fill="none" stroke="#fff" stroke-width="3" opacity=".3" ${S}/>
    <rect x="14" y="60" width="72" height="18" rx="7" fill="${cuff}"/>
    <path d="M24 63v12M32 63v12M40 63v12M48 63v12M56 63v12M64 63v12M72 63v12" stroke="#000" stroke-width="2.4" opacity=".16" ${S}/></g>`;
  const jacket = (body, dark, zip = "#c9ced6") => `
    <path d="M36 16 18 26 10 74l14 4 4-30v40h44V48l4 30 14-4-8-48-18-10Z" fill="${body}"/>
    <path d="M36 16l14 18 14-18-6-2-8 9-8-9Z" fill="${dark}"/>
    <path d="M36 16l-6 22 12 4-4 8 12 16 12-16-4-8 12-4-6-22-14 18Z" fill="${dark}" opacity=".85"/>
    <path d="M50 34v54" stroke="${zip}" stroke-width="3" ${S}/>
    <path d="M28 48v40M72 48v40" stroke="#000" stroke-width="2" opacity=".2"/>
    <path d="M20 32l-6 38" stroke="#fff" stroke-width="3" opacity=".2" ${S}/>`;


  /* зимние помощники */
  const arms6 = (arm) => [0, 60, 120, 180, 240, 300].map(a => `<g transform="rotate(${a} 50 50)">${arm}</g>`).join("");
  const flake = (c = "#9cc3e6", w = 4.4, big = false) => `<g fill="none" stroke="${c}" stroke-width="${w}" ${S}>${arms6(big
      ? `<path d="M50 50V12M50 24l-9-8M50 24l9-8M50 34l-7-6M50 34l7-6"/><path d="M50 42l-4 2M50 42l4 2"/>`
      : `<path d="M50 50V18M50 28l-8-7M50 28l8-7"/>`)}</g><circle cx="50" cy="50" r="${big ? 6 : 4.5}" fill="#fff"/>`;
  const snowman = (scarf) => `
    <ellipse cx="50" cy="90" rx="30" ry="5" fill="#cfe0ef"/>
    <circle cx="50" cy="68" r="22" fill="#f4f8fc"/><path d="M34 80c8 8 26 8 34-2" fill="none" stroke="#cfe0ef" stroke-width="4" ${S}/>
    <circle cx="50" cy="36" r="15" fill="#f4f8fc"/><path d="M40 44c6 4 14 4 20-1" fill="none" stroke="#cfe0ef" stroke-width="3" ${S}/>
    <path d="M30 60 14 48M17 50l-5 1M70 60l16-12M83 50l5 1" stroke="#7a4a2a" stroke-width="3.2" fill="none" ${S}/>
    <circle cx="45" cy="33" r="2.4" fill="#2b2f36"/><circle cx="55" cy="33" r="2.4" fill="#2b2f36"/>
    <path d="M50 37l13 3-13 3Z" fill="#e8873a"/>
    <path d="M45 42c3 2 7 2 10 0" fill="none" stroke="#2b2f36" stroke-width="1.8" stroke-dasharray="1 3" ${S}/>
    <circle cx="50" cy="62" r="2.4" fill="#2b2f36"/><circle cx="50" cy="71" r="2.4" fill="#2b2f36"/>${scarf || ""}`;
  /* имбирный человечек: c — цвет теста, extra — украшения */
  const ginger = (c = "#b8733a", extra = "") => `
    <g fill="${c}"><circle cx="50" cy="25" r="13"/><rect x="36" y="34" width="28" height="32" rx="10"/><rect x="16" y="38" width="68" height="14" rx="7"/>
    <rect x="35" y="58" width="13" height="32" rx="6.5" transform="rotate(14 41 60)"/><rect x="52" y="58" width="13" height="32" rx="6.5" transform="rotate(-14 59 60)"/></g>
    <g fill="none" stroke="#fff" stroke-width="2.4" ${S}><path d="M21 41l2.5 4 2.5-4 2.5 4 2.5-4M69 41l2.5 4 2.5-4 2.5 4 2.5-4"/><path d="M32 84l3 3 3-3 3 3M59 87l3-3 3 3 3-3"/><path d="M44 29c3 4 9 4 12 0"/></g>
    <circle cx="45" cy="22" r="2.4" fill="#fff"/><circle cx="55" cy="22" r="2.4" fill="#fff"/>${extra}`;
  const ball = (c, dark, extra = "") => `
    <path d="M50 30v-9" stroke="#c9a94d" stroke-width="2.4" ${S}/><circle cx="50" cy="18" r="4.5" fill="none" stroke="#c9a94d" stroke-width="2.4"/>
    <circle cx="50" cy="60" r="28" fill="${c}"/><path d="M50 88a28 28 0 0 0 26-18c-12 10-36 12-52 0a28 28 0 0 0 26 18Z" fill="${dark}" opacity=".5"/>
    <rect x="42" y="27" width="16" height="8" rx="2" fill="#e9c27a"/><path d="M45 27v8M50 27v8M55 27v8" stroke="#c9a94d" stroke-width="1.4"/>
    ${extra}<path d="M33 52c2-8 8-14 15-16" fill="none" stroke="#fff" stroke-width="4" opacity=".55" ${S}/>`;
  const star = (x, y, r, c = "#f3c95a", line = "#d9a63a") => {
    const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; p.push((x + rr * Math.cos(a)).toFixed(1) + " " + (y + rr * Math.sin(a)).toFixed(1)); }
    return `<path d="M${p.join("L")}Z" fill="${c}" stroke="${line}" stroke-width="2.4" ${S}/>`;
  };
  /* еловая лапка: из точки (x, y) под углом a длиной len */
  const sprig = (x, y, a, len, w = 1) => {
    let s = `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0H${len}" stroke="#7a4a2a" stroke-width="${2.6 * w}" ${S}/><g stroke="#3f7a4e" stroke-width="${2.8 * w}" ${S}>`;
    for (let t = 4; t < len - 2; t += 4.2) s += `<path d="M${t} 0l${5 * w} -${8 * w}M${t} 0l${5 * w} ${8 * w}"/>`;
    return s + `</g><g stroke="#5d9a5f" stroke-width="${1.6 * w}" ${S}>` + Array.from({ length: Math.floor((len - 6) / 8.4) }, (_, i) => `<path d="M${6 + i * 8.4} 0l${4 * w} -${6 * w}"/>`).join("") + `</g></g>`;
  };
  const snowCap = (d) => `<path d="${d}" fill="#f4f8fc"/>`;
  const fir = (lights) => `
    <rect x="45" y="76" width="10" height="12" rx="2" fill="#7a4a2a"/>
    <path d="M50 12 26 44h10L20 64h12L14 82h72L68 64h12L64 44h10Z" fill="#3f7a4e"/>
    <path d="M50 12 38 28h24Z" fill="#4f8f5c"/>
    ${snowCap("M38 28c6 3 18 3 24 0l-12-16Z")}${snowCap("M26 44c8 4 14 1 18 3 6-3 14 1 30-3l-4-2c-10 4-30 4-40 0Z")}
    ${snowCap("M20 64c10 3 18 1 24 3 8-3 18 1 36-3l-4-2c-14 4-38 4-52 0Z")}${snowCap("M14 82c14 3 26 0 36 2 12-2 24 1 36-2l-3-3c-16 3-50 3-66 0Z")}${lights || ""}`;

  const CHAINS = {
    snow: { title: "Снег", gen: "window", items: [
      { name: "Снежинка", svg: flake() },
      { name: "Узорная снежинка", svg: `${flake("#7fb0e0", 4, true)}${spark(84, 16, .8)}${spark(16, 84, .6)}` },
      { name: "Снежок", svg: `<ellipse cx="50" cy="86" rx="28" ry="5" fill="#cfe0ef"/><circle cx="50" cy="54" r="30" fill="#f4f8fc"/><path d="M50 84a30 30 0 0 0 30-30c-8 16-30 24-50 16a30 30 0 0 0 20 14Z" fill="#cfe0ef"/><g fill="#dce8f3"><circle cx="40" cy="44" r="3"/><circle cx="60" cy="40" r="2.4"/><circle cx="62" cy="62" r="3"/><circle cx="44" cy="64" r="2.2"/></g>${shine("M30 46c2-8 8-14 16-16")}` },
      { name: "Снеговик", svg: snowman() },
      { name: "Снеговик Антона", svg: snowman(`<path d="M34 49c10 5 22 5 32 0v7c-10 5-22 5-32 0Z" fill="#b84a4a"/><path d="M40 51v7M50 53v7M60 51v7" stroke="#2f4a73" stroke-width="3.4"/><path d="M58 54l6 20 7-3-4-18Z" fill="#b84a4a"/><path d="M60 60l6-2M62 66l6-2" stroke="#e9d2a8" stroke-width="2.6"/>`) + spark(16, 18, .8) + spark(84, 24, .6) },
    ] },
    cocoa: { title: "Горячий шоколад", gen: "kitchen", items: [
      { name: "Какао-боб", svg: `<ellipse cx="50" cy="52" rx="24" ry="32" transform="rotate(-18 50 52)" fill="#8a5a3b"/><path d="M44 24c-8 18-6 40 12 58" fill="none" stroke="#5e3a24" stroke-width="3.2" ${S}/>${shine("M36 34c-4 8-4 18 0 26")}` },
      { name: "Шоколадка", svg: `<g transform="rotate(-12 50 50)"><rect x="24" y="14" width="52" height="72" rx="5" fill="#6b3f2a"/><path d="M41 14v38M59 14v38M24 27h52M24 40h52" stroke="#4e2c1c" stroke-width="2.4"/><path d="M24 52h52v34H24Z" fill="#d1495b"/><path d="M24 52l8-5 8 5 8-5 8 5 8-5 8 5 4-3v6H24Z" fill="#b83b4c"/><rect x="34" y="62" width="32" height="12" rx="3" fill="#f3d791"/></g>` },
      { name: "Горячий шоколад", svg: `${mug()}${steam(42, 26)}` },
      { name: "Горячий шоколад с зефирками", svg: mug(`<rect x="28" y="30" width="11" height="10" rx="3" fill="#f7c6d0" transform="rotate(18 33 35)"/><rect x="34" y="28" width="12" height="11" rx="3" fill="#fbf3ee" transform="rotate(-14 40 33)"/><rect x="48" y="30" width="12" height="11" rx="3" fill="#f7c6d0" transform="rotate(10 54 35)"/><rect x="56" y="26" width="11" height="10" rx="3" fill="#fbf3ee" transform="rotate(24 61 31)"/><rect x="40" y="21" width="11" height="10" rx="3" fill="#f7c6d0" transform="rotate(-4 45 26)"/>`) + steam(30, 18) },
      { name: "Шоколад на двоих", svg: `<g transform="rotate(-8 30 56)"><path d="M14 36h32l-5 48H19Z" fill="#f4efe6"/><rect x="11" y="28" width="38" height="9" rx="3" fill="#6b3f2a"/><path d="M16 52h29l-1.5 14H17.5Z" fill="#e0896a"/></g><g transform="rotate(8 70 56)"><path d="M54 36h32l-5 48H59Z" fill="#f4efe6"/><rect x="51" y="28" width="38" height="9" rx="3" fill="#6b3f2a"/><path d="M56 52h29l-1.5 14H57.5Z" fill="#8fb8de"/></g>${heart(50, 10, .9, "#e0896a")}${spark(18, 14, .8)}` }
    ] },
    ginger: { title: "Имбирное печенье", gen: "kitchen", items: [
      { name: "Корень имбиря", svg: `<g fill="#d9b27c" stroke="#b48a55" stroke-width="2.4"><ellipse cx="46" cy="60" rx="24" ry="14" transform="rotate(-14 46 60)"/><ellipse cx="68" cy="42" rx="13" ry="9" transform="rotate(-42 68 42)"/><ellipse cx="28" cy="44" rx="11" ry="8" transform="rotate(32 28 44)"/><ellipse cx="74" cy="66" rx="10" ry="7" transform="rotate(20 74 66)"/></g><path d="M38 54c2 4 2 8 0 12M54 50c2 4 2 8 0 12" stroke="#b48a55" stroke-width="2" fill="none" ${S}/>` },
      { name: "Имбирное тесто", svg: `<ellipse cx="50" cy="76" rx="38" ry="12" fill="#c98e5a"/><ellipse cx="50" cy="73" rx="34" ry="9" fill="#dcaa72"/><path d="M28 70c0-16 10-26 22-26s22 8 22 24c-6 6-38 8-44 2Z" fill="#c07a3e"/>${shine("M36 56c3-5 8-8 13-8")}<g transform="rotate(-20 50 30)"><rect x="18" y="24" width="64" height="11" rx="5.5" fill="#e9c99a"/><rect x="8" y="26.5" width="12" height="6" rx="3" fill="#a8743f"/><rect x="80" y="26.5" width="12" height="6" rx="3" fill="#a8743f"/></g>` },
      { name: "Имбирный человечек", svg: ginger() },
      { name: "Нарядный имбирный человечек", svg: ginger("#b8733a", `<circle cx="50" cy="45" r="3.4" fill="#d1495b"/><circle cx="50" cy="55" r="3.4" fill="#3f7a4e"/><path d="M42 36l8 3-8 3ZM58 36l-8 3 8 3Z" fill="#d1495b"/><circle cx="50" cy="39" r="2.2" fill="#b83b4c"/><path d="M38 18c6-8 18-8 24 0" fill="none" stroke="#fff" stroke-width="2.4" stroke-dasharray="2 4" ${S}/>${spark(84, 14, .8)}`) },
      { name: "Имбирный домик", svg: `<rect x="24" y="48" width="52" height="40" rx="3" fill="#b8733a"/><path d="M14 52 50 18l36 34Z" fill="#8a5226"/><path d="M14 52 50 18l36 34" fill="none" stroke="#fff" stroke-width="4" ${S}/><path d="M20 50l4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4" fill="none" stroke="#fff" stroke-width="2.4" ${S}/><rect x="43" y="64" width="14" height="24" rx="7" fill="#6e3d1b"/><rect x="29" y="58" width="11" height="11" rx="2" fill="#f3d36b" stroke="#fff" stroke-width="2.4"/><rect x="61" y="58" width="11" height="11" rx="2" fill="#f3d36b" stroke="#fff" stroke-width="2.4"/><circle cx="50" cy="36" r="5" fill="#d1495b" stroke="#fff" stroke-width="2"/><circle cx="36" cy="46" r="3" fill="#3f7a4e"/><circle cx="64" cy="46" r="3" fill="#e9c27a"/><path d="M66 24v-8h8v15" fill="#8a5226"/>${snowCap("M64 16h12v4H64Z")}${spark(16, 18, .8)}` }
    ] },
    hat: { title: "Шапка", gen: "wardrobe", items: [
      { name: "Клубок шерсти", svg: `<path d="M74 66c10 4 14 12 10 18" fill="none" stroke="#c0392b" stroke-width="4" ${S}/><circle cx="48" cy="52" r="30" fill="#c0392b"/><path d="M24 40c16 6 32 20 38 38M30 30c18 4 34 18 42 36M40 24c14 4 26 14 32 26M22 56c12 2 22 10 28 22" fill="none" stroke="#e05a4b" stroke-width="3" ${S}/><path d="M26 64c10-14 24-26 44-30" fill="none" stroke="#962d22" stroke-width="3" ${S}/>` },
      { name: "Вязание на спицах", svg: `<path d="M14 26 86 34M16 20 84 42" stroke="#c98e5a" stroke-width="4" ${S}/><circle cx="14" cy="26" r="4" fill="#e9c27a"/><circle cx="16" cy="20" r="4" fill="#e9c27a"/><path d="M26 32h50l-4 46H30Z" fill="#c0392b"/><g fill="none" stroke="#962d22" stroke-width="2.4" ${S}><path d="M32 42l4 5 4-5 4 5 4-5 4 5 4-5 4 5 4-5 4 5 4-5"/><path d="M32 54l4 5 4-5 4 5 4-5 4 5 4-5 4 5 4-5 4 5 4-5"/><path d="M33 66l4 5 4-5 4 5 4-5 4 5 4-5 4 5 4-5 4 5"/></g>` },
      { name: "Шапка", svg: beanie() },
      { name: "Шапка с помпоном", svg: `${beanie("#c0392b", "#a93226", 6)}<circle cx="50" cy="22" r="13" fill="#fbf3ee"/><path d="M42 18l4 3M50 14v4M57 18l-3 3M44 28l3-2M56 28l-3-2" stroke="#d9cdb8" stroke-width="2" ${S}/>` },
      { name: "Шапка и шарф", svg: `<g transform="translate(14 -6) scale(.72)">${beanie()}<circle cx="50" cy="22" r="13" fill="#fbf3ee"/></g><path d="M12 66c20 8 56 8 76 0v12c-20 8-56 8-76 0Z" fill="#8fb8de"/><path d="M24 74l-6 22 12 0 4-20Z" fill="#7aa6cf"/><path d="M18 96v4M22 96v4M26 96v4M30 96v4" stroke="#7aa6cf" stroke-width="2.4"/><path d="M30 70v10M42 72v10M54 72v10M66 71v10M78 68v10" stroke="#fff" stroke-width="2.4" opacity=".35"/>${spark(82, 18)}` }
    ] },
    toy: { title: "Ёлочные игрушки", gen: "wardrobe", items: [
      { name: "Бусинка", svg: `<path d="M14 30c20 10 52 10 72 0" fill="none" stroke="#c9a94d" stroke-width="2" ${S}/><circle cx="50" cy="56" r="20" fill="#e9b949"/><circle cx="50" cy="56" r="20" fill="none" stroke="#c9952f" stroke-width="3"/><path d="M50 38v-3" stroke="#c9a94d" stroke-width="2"/>${shine("M38 50c2-6 6-9 11-10")}<circle cx="24" cy="34" r="5" fill="#d1495b"/><circle cx="76" cy="34" r="5" fill="#8fb8de"/>` },
      { name: "Ёлочный шарик", svg: ball("#d1495b", "#8e2a37") },
      { name: "Расписной шар", svg: ball("#4f7fbf", "#2f4a73", `<g transform="translate(26 36) scale(.48)">${flake("#fff", 4.6)}</g><path d="M23 64c16 6 38 6 54 0" fill="none" stroke="#e9c27a" stroke-width="3" ${S}/><circle cx="34" cy="74" r="2" fill="#fff"/><circle cx="66" cy="74" r="2" fill="#fff"/><circle cx="70" cy="52" r="2" fill="#fff"/>`) },
      { name: "Шар с бантом", svg: ball("#e7a9b6", "#c97f8f", `<path d="M24 58c16 8 36 8 52 0M26 70c14 7 34 7 48 0" fill="none" stroke="#e9c27a" stroke-width="3" ${S}/><circle cx="50" cy="64" r="3" fill="#fff"/>`) + bow(50, 30, .55, "#fbf3ee", "#d98597") },
      { name: "Звезда на ёлку", svg: `${star(50, 52, 34)}${star(50, 52, 16, "#f7e2a0", "#e9c27a")}${spark(14, 16)}${spark(86, 20, .8)}${spark(84, 86, .7)}${spark(16, 84, .6)}` }
    ] },
    fir: { title: "Ёлка", gen: "window", items: [
      { name: "Шишка", svg: `<path d="M50 88 34 70c-6-16-4-36 16-56 20 20 22 40 16 56Z" fill="#8a5a33"/><g fill="#a8743f" stroke="#6b4426" stroke-width="1.6"><path d="M38 60c4 6 8 6 12 0-4-5-8-5-12 0ZM50 60c4 6 8 6 12 0-4-5-8-5-12 0ZM44 72c4 6 8 6 12 0-4-5-8-5-12 0ZM44 48c4 6 8 6 12 0-4-5-8-5-12 0ZM38 36c4 6 8 6 12 0-4-5-8-5-12 0ZM50 36c4 6 8 6 12 0-4-5-8-5-12 0ZM44 24c3 5 9 5 12 0-4-4-8-4-12 0Z"/></g>${sprig(54, 16, -30, 26, .7)}` },
      { name: "Еловая веточка", svg: sprig(16, 78, -45, 76) },
      { name: "Еловая ветка со снегом", svg: `${sprig(10, 78, -28, 86, 1.6)}${sprig(38, 65, -78, 30, 1.1)}${sprig(58, 55, 10, 30, 1.1)}<g fill="#f4f8fc" transform="rotate(-28 50 58)"><ellipse cx="22" cy="58" rx="11" ry="6"/><ellipse cx="42" cy="55" rx="14" ry="7"/><ellipse cx="62" cy="55" rx="13" ry="6.5"/><ellipse cx="80" cy="56" rx="9" ry="5"/></g><ellipse cx="35" cy="44" rx="7" ry="4" fill="#f4f8fc" transform="rotate(-78 35 44)"/><ellipse cx="74" cy="54" rx="7" ry="3.6" fill="#f4f8fc" transform="rotate(10 74 54)"/><g fill="#fff"><circle cx="22" cy="26" r="2.4"/><circle cx="82" cy="70" r="2"/><circle cx="56" cy="84" r="2.4"/><circle cx="70" cy="22" r="1.8"/></g>` },
      { name: "Ёлочка", svg: fir() },
      { name: "Ёлка в огнях", svg: fir(`<path d="M36 40c8 6 20 6 30 2M30 58c12 8 30 8 42 2M24 76c16 8 38 8 54 2" fill="none" stroke="#e9c27a" stroke-width="1.8" ${S}/><g><circle cx="38" cy="41" r="3" fill="#f3d36b"/><circle cx="52" cy="44" r="3" fill="#d1495b"/><circle cx="64" cy="42" r="3" fill="#8fb8de"/><circle cx="32" cy="60" r="3" fill="#d1495b"/><circle cx="46" cy="64" r="3" fill="#f3d36b"/><circle cx="60" cy="63" r="3" fill="#e7a9b6"/><circle cx="72" cy="59" r="3" fill="#f3d36b"/><circle cx="28" cy="78" r="3" fill="#8fb8de"/><circle cx="44" cy="82" r="3" fill="#d1495b"/><circle cx="60" cy="82" r="3" fill="#f3d36b"/><circle cx="76" cy="78" r="3" fill="#e7a9b6"/></g>${star(50, 12, 10)}`) }
    ] }
  };

  /* генераторы: стоят на поле, по нажатию за ⚡ выдают вещь первого уровня одной из своих цепочек */
  const GENS = {
    kitchen: { name: "Буфет", svg: `<rect x="14" y="40" width="72" height="50" rx="6" fill="#a8743f"/><rect x="20" y="46" width="28" height="38" rx="3" fill="#c98e5a"/><rect x="52" y="46" width="28" height="38" rx="3" fill="#c98e5a"/><circle cx="44" cy="66" r="2.6" fill="#e9c27a"/><circle cx="56" cy="66" r="2.6" fill="#e9c27a"/><rect x="10" y="34" width="80" height="8" rx="3" fill="#8a5a33"/><g transform="translate(20 6) scale(.32)">${ginger()}</g><g transform="translate(54 14) scale(.3)"><path d="M26 38h46v34c0 8-6 12-14 12H40c-8 0-14-4-14-12Z" fill="#e0896a"/></g>` },
    wardrobe: { name: "Шкаф", svg: `<rect x="18" y="10" width="64" height="82" rx="6" fill="#8a5a33"/><rect x="23" y="16" width="26" height="70" rx="3" fill="#a8743f"/><rect x="51" y="16" width="26" height="70" rx="3" fill="#a8743f"/><circle cx="45" cy="52" r="2.6" fill="#e9c27a"/><circle cx="55" cy="52" r="2.6" fill="#e9c27a"/><rect x="22" y="92" width="8" height="4" fill="#6b4426"/><rect x="70" y="92" width="8" height="4" fill="#6b4426"/><g transform="translate(52 12) scale(.3)">${ball("#d1495b", "#8e2a37")}</g><path d="M30 30h12M30 36h12" stroke="#c98e5a" stroke-width="2"/>` },
    window: { name: "Окно", svg: `<rect x="12" y="10" width="76" height="72" rx="5" fill="#a8743f"/><rect x="18" y="16" width="30" height="28" rx="2" fill="#5d7fa8"/><rect x="52" y="16" width="30" height="28" rx="2" fill="#5d7fa8"/><rect x="18" y="48" width="30" height="28" rx="2" fill="#5d7fa8"/><rect x="52" y="48" width="30" height="28" rx="2" fill="#5d7fa8"/><path d="M18 76c6-6 14-6 30-2v2H18ZM52 76c8-6 18-6 30-4v4H52Z" fill="#f4f8fc"/><g fill="none" stroke="#e8f1fa" stroke-width="2" opacity=".8" ${S}><path d="M18 16l8 6M18 22l5 2M82 16l-8 6M82 22l-5 2M18 76l7-6M82 76l-7-6"/></g><g fill="#fff"><circle cx="30" cy="26" r="2"/><circle cx="66" cy="30" r="2.4"/><circle cx="38" cy="58" r="1.8"/><circle cx="72" cy="56" r="2"/><circle cx="60" cy="22" r="1.6"/></g><g transform="translate(57 50) scale(.16)">${sprig(10, 70, -18, 84, 1.4)}</g><rect x="8" y="80" width="84" height="8" rx="3" fill="#8a5a33"/><path d="M10 80c10-4 20-4 30-1 12-3 28-3 50 1Z" fill="#f4f8fc"/>` }
  };

  window.MERGE = { CHAINS, GENS, MAX: 5 };
})();
