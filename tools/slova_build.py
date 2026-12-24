"""Словарь для игры «Слова из слова» (slova/words.js).

Длинные слова для уровней берутся из «Осколков первой любви» (тексты игры igra/story*.js),
засчитываются существительные из книг автора на сайте (knigi/*/chapters.js) и «Осколков»
и просто употребительные существительные русского языка (частоты wordfreq), чтобы не злить игрока отказом на «кино».
Нужны pymorphy3 и wordfreq:  pip install pymorphy3 pymorphy3-dicts-ru wordfreq
Ещё засчитываются слова из общего словаря существительных tools/slova_nouns.txt (Russian-Nouns, MIT),
если они хоть сколько-то употребительны или встречаются в книгах.
Запуск:  python3 tools/slova_build.py [текст_книги.txt ...]          — пересобрать словарь, уровни оставить как есть
         python3 tools/slova_build.py --new-levels [текст_книги.txt ...] — заново выбрать уровни (сбросит порядок уровней у игроков!)
Полный текст книги в репозиторий не кладём: его передают путём к .txt или .docx.
Без него берутся тексты игры (igra/story*.js).
"""
import base64, collections, glob, html, json, os, re, sys, zipfile
import pymorphy3
from wordfreq import top_n_list, zipf_frequency

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
morph = pymorphy3.MorphAnalyzer()

def fnv(s):
    h = 0x811c9dc5
    for b in s.encode():
        h ^= b; h = (h * 16777619) & 0xffffffff
    return h or 0x9E3779B9

def unlock(b64, seed):
    data = base64.b64decode(b64); x = fnv(seed); out = bytearray(len(data))
    for i, c in enumerate(data):
        x ^= (x << 13) & 0xffffffff; x ^= x >> 17; x ^= (x << 5) & 0xffffffff
        out[i] = c ^ (x & 255)
    return out.decode()

def book_text(path):
    s = open(path, encoding="utf-8").read()
    m = re.search(r"window\.BOOK_ENC\s*=\s*(\{.*\})\s*;?\s*$", s, re.S)
    if m:
        e = json.loads(m.group(1))
        return "\n".join(" ".join(json.loads(unlock(c, f"{e['k']}:{i}"))) if True else "" for i, c in enumerate(e["c"]))
    return s

WORD = re.compile(r"[А-Яа-яЁё]+(?:-[А-Яа-яЁё]+)?")
SKIP = {"Name", "Surn", "Patr", "Geox", "Orgn", "Abbr", "Trad", "Erro", "Dist", "Init", "Infr", "Slng", "Arch"}

# грубые, обидные и странные для игры слова
BAN = set("""сука сучка блядь хер жопа дерьмо говно срач член зад задница пизда мудак урод дебил идиот тупица дура дурак
шлюха стерва телка соска тварь гад гадина сволочь скотина козел черт ад бес труп смерть убийца гроб могила наркотик пиво водка
лох жид негр псих бомж секс урод хрен срать рвота сопля понос глист вошь клоп кокаин сосок
ублюдок девственница возбуждение уродство дурочка дурь фифа ана
карел лорак телок астон камаз нолан никсон лиама старое костра марши ном зам дим
отсос оргия соитие онанист лобок попа пук сосание плева уретра уретрит девство гетера притон сортир глиста опий кокс кока
алкаш клитор кретин оргазм пенис порно сперма травка уродина уродка казнь
трупик морг рожа трепло дурка фига фиг сук мент отлуп нацист нацистка расист арап иприт стояк порка лоно сосун запор вонища пивко урина""".split())

# не существительные в начальной форме, имена и названия, сокращения и совсем непонятные слова из общего словаря
NOT_WORD = set("""она нет под тут тот эта сам наш той мое ваш сто сей ура бей два лет один весь одно свое наше ваше твое иная мала перед никто
вчера стать знать парня ничто полон пусто тигра авось трасс сирен балок низок низка носка инока гнома орала прости обмена твердо живете
постой колоть частное нелепое кратное жареное новое сорок второе завтра супер косая сотая отпал против
диана литва мирон селин девон ливан кабул мекка тулуз осман пилат бостон отелло плутон усолье миша дина вика люба тоня сима дора лада
рига игил марс русь иуда мура влас торн тори росс лета деда стен мирза манси левит сидор винтер кертис кирстен моторс литвин
дер пал кан сот кур мар бек тук бон гуд кап бел маз сие сир вак дек бут арк лан тау лей кат бур чур нок тек гук тэк хон орт уда иже фок
пси лаг ант тол фот пек сия див сиг эре изм кош агу тун тат тис кут шен кус сап аир тал ков зет чес пим фру гак гик рез бус тул сак лал
вех кил сип лиф лар рол пря орс лье тес лек гит саз ера мга фал фат кси цеп эрг виг иод фоб азу луб фук чал жом жор жад уза йот аил мыт
лаж одр ерь кеб лжа оаз уем баз
веди фила кули гарт керн ребе скип тата герр лажа бона сема како таль русс тута капо силь одер дуче блюм кади войт атас дежа миса сван
ферт риал джок нома прус фогт паря ушка учан мант сонь ильм бикс тавр кила гоми водь нуда шала ерик линт тепа чаус коча руга трог мраз
сард утоп даур шуст пуло умет ласа саиб сопа экер скоп фита раус тиун муст клот хорт путо улит кикс глот гаер фука верк угль руте пеон
жупа улар тирс упек очин дрот зоил леза фуле ушан трок дрек унта копт рева торк арат трот азан кныш брег рапа
ланка главк ковач кресс триер колон невер малка патер мазка аскер валер верки сиена граве кипер навис тодес лерка покус копач коник
копер перло елина верес карда илька серко таска улита лиска трапп клико колок намин втора лобан овчар скора ракша темка мурин разик
амбре лафит сивер относ причт комми близь корча манко старь дерма левак начет леток роток сивко потир помин мотка розан талес ленто
ильма повал антре мелос супин пикер замор жарок силка сорит скудо раина дорка грена журка порто кольт круть""".split())

def nouns(text):
    cnt, seen = collections.Counter(), set()
    for w in WORD.findall(text):
        lw = w.lower().replace("ё", "е")
        seen.add(lw)
        p = morph.parse(w.lower())[0]
        if p.tag.POS != "NOUN" or SKIP & set(str(p.tag).replace(" ", ",").split(",")): continue
        if p.score < 0.4: continue
        lemma = p.normal_form.replace("ё", "е")
        if "-" in lemma or not 3 <= len(lemma) <= 14: continue
        cnt[lemma] += 1
    # только те, что хоть раз стоят в тексте в начальной форме: так отсеиваются ошибки разбора вроде «тена»
    return collections.Counter({w: n for w, n in cnt.items() if w in seen and w not in BAN})

def is_lemma_noun(w):
    """Слово само по себе — существительное в начальной форме из словаря pymorphy, без частых разборов другой частью речи и без имён."""
    ps = morph.parse(w)
    if type(ps[0].methods_stack[0][0]).__name__ != "DictionaryAnalyzer" or ps[0].tag.POS != "NOUN": return False
    tg = lambda q: set(str(q.tag).replace(" ", ",").split(","))
    if SKIP & tg(ps[0]) or any(q.score >= 0.25 and q.tag.POS != "NOUN" for q in ps): return False
    return any(q.normal_form.replace("ё", "е") == w and "nomn" in tg(q) and ("sing" in tg(q) or "Pltm" in tg(q)) and not SKIP & tg(q) for q in ps)

def read_text(f):
    if f.endswith(".docx"):
        x = zipfile.ZipFile(f).read("word/document.xml").decode("utf-8")
        return "\n".join(html.unescape("".join(re.findall(r"<w:t[^>]*>(.*?)</w:t>", p, re.S))) for p in re.findall(r"<w:p[ >].*?</w:p>", x, re.S))
    return open(f, encoding="utf-8").read()

game = sorted(glob.glob(os.path.join(ROOT, "igra/story*.js")))
args = [a for a in sys.argv[1:] if not a.startswith("--")]
new_levels = "--new-levels" in sys.argv
oskolki = "\n".join(read_text(f) for f in game + args)
books = "\n".join(book_text(f) for f in sorted(glob.glob(os.path.join(ROOT, "knigi/*/chapters.js"))))
osk, allc = nouns(oskolki), nouns(books)
allc.update(osk)
freq = lambda w: zipf_frequency(w, "ru")
common = {w.replace("ё", "е") for w in top_n_list("ru", 60000) if re.fullmatch(r"[а-яё]{3,12}", w)}
# короткие слова — только из книг (в частотных списках среди них много имён, марок и английского), длинные — ещё и просто частые
common = {w for w in common if len(w) >= 5 and w not in BAN and freq(w) >= 3.0 and is_lemma_noun(w)}
base = common | {w for w in allc if w not in BAN and is_lemma_noun(w)}
# общий словарь существительных: слово хоть сколько-то употребительно или есть в книгах
nouns_file = [l.strip() for l in open(os.path.join(ROOT, "tools/slova_nouns.txt"), encoding="utf-8") if l.strip() and not l.startswith("#")]
extra = {w for w in nouns_file if freq(w) >= 1.5 or w in allc}
dic = (base | extra) - BAN - NOT_WORD

def fits(small, big):
    """каждую букву длинного слова можно брать сколько угодно раз (с 25.12.2026, по просьбе автора: так слов больше)"""
    return set(small) <= set(big)

def score(w):
    """чем выше, тем раньше слово откроет подсказка: известные и книжные — первыми, редкие и спорные — в конце"""
    s = freq(w) + (0.5 if w in allc else 0)
    if w not in base:
        s -= 1  # из общего словаря: частота у коротких слов завышена сокращениями и иностранными словами
        if len(w) <= 4 and w not in allc: s -= 1
        if not is_lemma_noun(w): s -= 2
    return s

keep = {}
# эти годятся как найденные слова, но не как слово уровня
NOT_LEVEL = set("постель беременность анестезия реанимация сотрясение ругательство".split())

out_path = os.path.join(ROOT, "slova/words.js")
old = []
if os.path.exists(out_path) and not new_levels:
    m = re.search(r"window\.SLOVA = (\[.*\]);", open(out_path, encoding="utf-8").read(), re.S)
    old = json.loads(m.group(1)) if m else []
if old:
    # уровни и их порядок не трогаем: прогресс игроков хранится по номеру уровня; k оставляем, чтобы не менялась цель уровня
    levels = [(L["w"], L["k"]) for L in old]
    keep = {L["w"]: set(L["s"]) for L in old}   # слова, которые уже засчитывались, остаются, чтобы найденное у игроков не пропало
else:
    levels = []
    for w in osk:
        if w in NOT_LEVEL: continue
        if not 7 <= len(w) <= 12 or freq(w) < 2.5 or not is_lemma_noun(w): continue
        known = [s for s in base if s != w and fits(s, w) and freq(s) >= 3.0]
        if len(known) < 8: continue
        levels.append((w, len(known)))
    # уровни: от коротких слов с большим выбором к длинным и трудным
    levels.sort(key=lambda x: (len(x[0]) + (2 if x[1] < 15 else 0), -x[1]))
out = []
for w, k in levels:
    subs = sorted({s for s in dic if s != w and fits(s, w)} | (keep.get(w, set()) if old else set()), key=lambda s: (-score(s), s))
    out.append({"w": w, "s": subs, "k": k})
with open(out_path, "w", encoding="utf-8") as f:
    f.write("/* Сгенерировано tools/slova_build.py — руками не править.\n   w — слово уровня из «Осколков», s — слова, которые из него собираются (самые известные первыми), k — сколько из них известных (от него зависит цель уровня). */\n")
    f.write("window.SLOVA = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(f"Слов в словаре: {len(dic)}, уровней: {len(out)}, слов во всех уровнях: {sum(len(L['s']) for L in out)}")
