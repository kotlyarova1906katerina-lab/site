"""Словарь для игры «Слово дня» (slovo/words.js).
Загадки — существительные из пяти букв из «Осколков первой любви» (часть 1, главы 1–17) с цитатой из книги.
Проверочный словарь — существительные из пяти букв (tools/slova_nouns.txt + употребительные из wordfreq).
Запуск: python3 tools/slovo_build.py путь/к/slovo_answers.json
(список загадок с цитатами лежит вне репозитория, чтобы ответы нельзя было подсмотреть на GitHub)
Нужны pymorphy3, pymorphy3-dicts-ru, wordfreq."""
import base64, json, os, random, re, sys
import pymorphy3
from wordfreq import top_n_list
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
morph = pymorphy3.MorphAnalyzer()
BAD_TAGS = ('Name', 'Surn', 'Patr', 'Geox', 'Orgn', 'Abbr')
nouns = {w.strip() for w in open(os.path.join(ROOT, 'tools/slova_nouns.txt'), encoding='utf-8') if w.strip() and not w.startswith('#')}
DICT = {w for w in nouns if len(w) == 5 and re.fullmatch('[а-я]+', w)}
# добавляем употребительные слова, которых нет в списке (зверь, щенок, шляпа…): только из словаря pymorphy, без имён и грубых слов
BAD = re.compile(r'ху[йяеё]|пизд|[её]б[аеоу]|бля|муд[ао]|пид[оа]р|сук|сучк|шлюх|мраз|говн|сра[тл]|жоп|нахер|херн|залуп|др[оа]ч|пенис|минет|секс|порн|г[ао]ндон|дерьм|ссат|сиськ|трах|задниц|тварь|урод|дебил|идиот|дурак|придур|кретин|педик|негр|чурк|хохол|жид|морда|бабло|девка|девк|самец|пытк|резня|бойня|стрип|психо|понос|фигня|позор|курв|гнид|хмыр|бухл|хрен|пьян|нарик|яичк|течк|трусы|шахид|талиб|общак|пахан|жиган|запой|опиум')
known_tags = ('Name', 'Surn', 'Patr', 'Geox', 'Orgn', 'Abbr', 'Infr', 'Slng', 'Erro', 'Dist', 'Init', 'Trad')
for t in top_n_list('ru', 200000):
    t = t.replace('ё', 'е')
    if len(t) != 5 or not re.fullmatch('[а-я]+', t) or t in DICT or BAD.search(t) or not morph.word_is_known(t): continue
    ok = [p for p in morph.parse(t) if p.is_known and 'NOUN' in p.tag and 'nomn' in p.tag and ('sing' in p.tag or 'Pltm' in p.tag)
          and p.normal_form.replace('ё', 'е') == t and not any(g in p.tag for g in known_tags)]
    top = morph.parse(t)[0]
    if ok and 'ADJF' not in top.tag and not any(g in top.tag for g in ('Name', 'Surn', 'Geox')): DICT.add(t)
# загадки: слово и цитата (выбраны вручную из кандидатов, без спойлеров тайны и без взрослых/жёстких сцен)
ANS = json.load(open(sys.argv[1], encoding='utf-8'))
for a in ANS: DICT.add(a['w'])
first = [a for a in ANS if a['w'] == 'пепел']; rest = [a for a in ANS if a['w'] != 'пепел']
random.Random(20261225).shuffle(rest)
order = first + rest
KEY = 'oskolki-slovo-2026'
def enc(s):
    b = s.encode(); k = KEY.encode()
    return base64.b64encode(bytes(c ^ k[i % len(k)] for i, c in enumerate(b))).decode()
def form(a):   # как слово стоит в цитате (чтобы подсветить его на странице)
    for tok in re.findall(r'[А-Яа-яЁё]+', a['q']):
        if morph.parse(tok.lower().replace('ё', 'е'))[0].normal_form.replace('ё', 'е') == a['w']: return tok
    for tok in re.findall(r'[А-Яа-яЁё]+', a['q']):
        if tok.lower().replace('ё', 'е').startswith(a['w'][:4]): return tok
    return ''
payload = enc(json.dumps([[a['w'], a['q'], form(a)] for a in order], ensure_ascii=False))
miss = [a['w'] for a in order if not form(a)]
if miss: print('нет формы в цитате:', miss)
out = ('/* Сгенерировано tools/slovo_build.py — руками не править.\n'
       '   DICT — допустимые слова из пяти букв (ё = е), DAY — загадки по дням: [слово, цитата из книги, как слово стоит в цитате] (зашифрованы, чтобы не подсматривать). */\n'
       'window.SLOVO = {start: "2026-12-25", dict: ' + json.dumps(sorted(DICT), ensure_ascii=False, separators=(',', ':')) +
       ', day: "' + payload + '"};\n')
open(os.path.join(ROOT, 'slovo/words.js'), 'w', encoding='utf-8').write(out)
print('dict', len(DICT), 'answers', len(order), 'first', order[0]['w'])
