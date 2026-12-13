/* Карточки для «Найди пару». src — картинка (квадратная или 3:4, лицом по центру), title — подпись, когда пара найдена.
   Карточки лежат в pary/img/ и sliyanie/img/zima/ (600×800). Новую карточку можно добавить в конец списка.
   «Мишку из тира» заменил снежный барс: по книге Артур выиграл в тире барса. */
window.PAIR_CARDS = [
  { id: "anya",   title: "Аня у колеса обозрения", src: "img/anya.webp" },
  { id: "artur",  title: "Артур в подъезде",    src: "img/artur.webp" },
  { id: "anton",  title: "Антон у библиотеки",  src: "img/anton.webp" },
  { id: "lika",   title: "Лика в кафе",         src: "img/lika.webp" },
  { id: "basya",  title: "Бася в листьях",      src: "img/basya.webp" },
  { id: "wheel",  title: "На колесе обозрения", src: "img/wheel.webp" },
  { id: "tea",    title: "Чай с мёдом, лимоном и имбирём", src: "img/tea.webp" },
  { id: "rescue", title: "Артур спас Басю",     src: "img/artur-basya.webp" },
  { id: "cake",   title: "Торт для Артура",     src: "img/cake.webp" },
  { id: "hat",    title: "Аня в шапке Артура",  src: "img/hat.webp" },
  { id: "bars",   title: "Снежный барс из тира", src: "../sliyanie/img/zima/bars.webp" },
  { id: "sveta",  title: "Света",               src: "img/sveta.webp" },
  /* декабрь 2026: зимние сцены из «Уютной зимы» (только те, что не похожи на осенние) и новые сцены */
  { id: "sveta-anya", title: "Прогулка Светы и Ани", src: "../sliyanie/img/zima/sveta-anya.webp" },
  { id: "ruki",   title: "Рука в руке",         src: "../sliyanie/img/zima/ruki.webp" },
  { id: "lika2",  title: "Лика на коньках",     src: "../sliyanie/img/zima/lika.webp" },
  { id: "anton2", title: "Антон и снеговик",    src: "../sliyanie/img/zima/anton.webp" },
  { id: "basya2", title: "Бася в снегу",        src: "../sliyanie/img/zima/basya.webp" },
  { id: "reach",  title: "Тянутся друг к другу", src: "img/reach.webp" },
  { id: "icecream", title: "Мороженое в парке аттракционов", src: "img/icecream.webp" },
  { id: "bath",   title: "Артур купает Басю",   src: "img/bath.webp" }
];

/* уровни: сколько пар, сколько колонок и за сколько секунд нужно успеть на три звезды */
window.PAIR_LEVELS = [
  { pairs: 6,  cols: 3, par: 30 },
  { pairs: 6,  cols: 3, par: 22 },
  { pairs: 8,  cols: 4, par: 45 },
  { pairs: 8,  cols: 4, par: 35 },
  { pairs: 10, cols: 4, par: 60 },
  { pairs: 10, cols: 4, par: 48 },
  { pairs: 12, cols: 4, par: 80 },
  { pairs: 12, cols: 4, par: 64 },
  { pairs: 12, cols: 4, par: 52 },
  { pairs: 14, cols: 4, par: 85 },
  { pairs: 15, cols: 5, par: 95 },
  { pairs: 16, cols: 4, par: 105 },
  { pairs: 18, cols: 6, par: 125 },
  { pairs: 18, cols: 6, par: 105 },
  { pairs: 20, cols: 5, par: 140 }
];
