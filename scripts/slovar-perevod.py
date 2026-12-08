# Переводы имён и мест в словарь (Р1137 О2 п.4, Р937, Р603): у карточек src/data/slovar/lyudi--*, mesto--* без поля perevod
# машина (NLLB-200, scripts/perevod-nllb.py) пишет строки перевода на все языки src/data/yazyki.json. Без них короткая строка
# дня из одного имени («Николай Гастелло» — lead.h1, head.sobytie, story.h2) шла в модель голой: «What are you doing here ?»,
# «Nikolai Sirotynin, you know», у uk — русская копия. Строка словаря: ru — регулярное выражение с падежами (как у
# lyudi--nikolay-gogol.json), язык — перевод имени. Человек — две строки: имя целиком и фамилия.
# Имя переводится в рамке «Имя — «Русские не сдаются»» (голое имя модель достраивает в предложение) и берётся кусок до тире;
# годится только перевод своим письмом (латиница — без кириллицы, другие письма — без латиницы и кириллицы, uk — без ы/э/ъ/ё),
# иначе — следующая рамка, не вышло ни в одной — клетки нет (правила для языка нет). en — поле latinica карточки, если оно есть.
# Языки с падежами — «вставка~основа» (основа — последнее слово без последней буквы), как в _perevod.json.
# Руками: python3 scripts/slovar-perevod.py lyudi--nikolay-gastello mesto--osovec … — карточки src/data/slovar без perevod;
# SLOVAR_YAZYKI="en uk" — только эти языки, переводы копятся в SLOVAR_KESH (json) между запусками, карточки пишутся,
# когда в кэше все языки (модель — ~15 с на язык, пачками); --zanovo — переписать perevod карточек из кэша. В CI не стоит (Р627). Как в мире — машинное заполнение глоссария Weblate
# (https://docs.weblate.org/en/latest/user/glossary.html) и правила склонения терминов. Откат — revert заявки r1137-o2-zagolovki.
import importlib.util, json, os, re, sys

spec = importlib.util.spec_from_file_location('pn', os.path.join(os.path.dirname(__file__), 'perevod-nllb.py'))
pn = importlib.util.module_from_spec(spec); spec.loader.exec_module(pn)

PAPKA = 'src/data/slovar'
KODY = [y['code'] for y in json.load(open('src/data/yazyki.json'))['yazyki'] if y['code'] != 'ru']
LATINICA = {'en', 'es', 'fr', 'de', 'pt', 'id', 'vi', 'tr', 'it', 'pl', 'nl', 'sw', 'ms', 'uz', 'az', 'ro', 'ha'}
KIRILLICA = {'uk', 'kk'}
OSNOVA = {'tr', 'pl', 'uk', 'uz', 'az', 'ro', 'kk'}  # языки с «вставка~основа» в _perevod.json
RAMKI = ['{} — «Русские не сдаются»', '{} — «Русская цивилизация»', '{} — история России']
TIRE = re.compile(r'\s+[—–-]\s+|\s*:\s+')
RAZDEL = re.compile(r'[\s・·‧]+')
# Первая буква имени латиницей (транслитерации разных языков): модель иногда переводит имя как слово — Кричев → «Screams»
NACHALO = dict(zip('АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЭЮЯ', ['AÁ', 'B', 'VWB', 'GHJ', 'D', 'EYJIÉ', 'YJE', 'ZJGŽ', 'ZS', 'IYÍ', 'YJI', 'KCQ',
  'L', 'M', 'N', 'OÓ', 'P', 'R', 'SC', 'T', 'UOÚ', 'FP', 'KHJ', 'TCZ', 'CTKŞÇ', 'SŞŠ', 'SŞŠ', 'E', 'YJI', 'YJI']))


def okonchaniya(w):
  """Слово в именительном → регулярное выражение с падежами."""
  e = lambda s: s.replace('ё', '[её]').replace('Ё', '[ЕЁ]')
  pravila = [
    (r'(ск|цк)ий$', 2, 'ий|ого|ому|им|ом'), (r'(ск|цк)ая$', 2, 'ая|ой|ую|ою'), (r'[жш]ний$', 2, 'ий|его|ему|им|ем'),
    (r'ики$', 1, 'и|ов|ам|ами|ах'), (r'ий$', 2, 'ий|ия|ию|ием|ии'), (r'[аеоу]й$', 1, 'й|я|ю|ем|е'),
    (r'ец$', 2, 'ец|ца|цу|цом|це'), (r'ел$', 2, 'ел|ла|лу|лом|ле'), (r'сть$', 1, 'ь|и|ью'), (r'ь$', 1, 'ь|я|ю|ем|е'),
    (r'а$', 1, 'а|ы|и|у|ой|ою|е'), (r'я$', 1, 'я|и|ю|ей|ею|е'), (r'[еи]во$|ово$|ино$', 1, 'о|а|у|ом|е'),
    (r'[оу]$', 0, ''), (r'(ов|ев|ёв|ин|ын)$', 0, '|а|у|ым|ом|е|ых'), (r'[бвгджзклмнпрстфхцчшщ]$', 0, '|а|у|ом|ем|е'),
  ]
  for p, n, k in pravila:
    if re.search(p, w):
      osn = w[:len(w) - n]
      return e(osn) + (f'(?:{k})' if k else '')
  return e(w)


def regulyarka(nazvanie):
  slova = nazvanie.split(' ')
  if len(slova) > 1 and slova[0].endswith('и'):  # «Защитники крепости Осовец» — склоняется только первое слово
    chasti = [okonchaniya(slova[0])] + [re.escape(s) for s in slova[1:]]
  else:
    chasti = ['-'.join(okonchaniya(x) for x in s.split('-')) for s in slova]
  pervaya = chasti[0]
  if not nazvanie[0].isupper() or slova[0].endswith('и'):
    pervaya = f'[{pervaya[0].upper()}{pervaya[0].lower()}]' + pervaya[1:]
  return '(?<![А-Яа-яЁё])' + ' '.join([pervaya] + chasti[1:]) + '(?![а-яё])'


def godno(code, ru, t):
  if not t or t.strip('"«» ') == '' or len(t.split()) > 2 * len(ru.split()) + 2: return False
  if code == 'uk': return not re.search(r'[ыэъёЫЭЪЁ]', t)
  if code in KIRILLICA: return True
  if re.search(r'[А-Яа-яЁё]', t): return False
  if code in LATINICA:  # имя из одних слов с большой буквы — начало латиницей сходится с русским
    return not all(w[0].isupper() for w in ru.split()) or t.lstrip('"«» ')[:1].upper() in NACHALO.get(ru[0], ru[0])
  return not re.search(r'[A-Za-z]', t)


def imya(t):
  """Перевод рамки → кусок до тире (или None)."""
  m = TIRE.search(t)
  return t[:m.start()].strip(' "«»') if m and m.start() > 0 else None


def perevesti(imena, kesh):
  """{имя: {код: перевод}} — рамки по очереди, следующая — только для непереведённых; готовые языки — из кэша."""
  out = json.load(open(kesh)) if kesh and os.path.exists(kesh) else {'_yazyki': []}
  for x in imena: out.setdefault(x, {})
  nuzhno = os.environ.get('SLOVAR_YAZYKI', '').split() or KODY
  for code in [c for c in KODY if c in nuzhno and c not in out['_yazyki']]:
    ostalos = list(imena)
    for r in RAMKI:
      if not ostalos: break
      gotovo = pn.perevesti([r.format(x) for x in ostalos], 'ru', code.split('-')[0])
      for x, t in zip(list(ostalos), gotovo):
        v = imya(t)
        if v and godno(code, x, v): out[x][code] = v; ostalos.remove(x)
    print(f'{code}: без перевода {len(ostalos)} — {", ".join(ostalos)}', file=sys.stderr, flush=True)
    if code == 'uk': cherez_en(out)
    out['_yazyki'].append(code)
    if kesh: json.dump(out, open(kesh, 'w'), ensure_ascii=False, indent=1)
  return out


def cherez_en(out):
  """uk: прямой перевод, дословно совпавший с русским («Николай Гастелло»), — копия; вместо него перевод с английского,
  если он годен и отличается от русского (Николай → Ніколай). Только имена из нескольких слов: место через английский
  портится (Осовец → «Осовіти»), а Баку, Тарту, Севастополь по-украински и пишутся как по-русски. en — в кэше раньше uk."""
  kopii = [x for x in out if x != '_yazyki' and ' ' in x and out[x].get('uk') in (None, x) and out[x].get('en')]
  if not kopii: return
  gotovo = pn.perevesti([f'{out[x]["en"]} — "Russians do not give up"' for x in kopii], 'en', 'uk')
  for x, t in zip(kopii, gotovo):
    v = imya(t)
    if v and v != x and godno('uk', x, v): out[x]['uk'] = v
    print(f'uk через en: {x} → {out[x].get("uk")}', file=sys.stderr, flush=True)


def kletka(code, v):
  if code not in OSNOVA: return v
  posl = RAZDEL.split(v)[-1]
  return f'{v}~{posl[:-1]}' if len(posl) >= 5 else v


def familiya(code, polnoe, ru):
  """Фамилия из перевода полного имени: частей столько же, сколько в русском, — последняя."""
  chasti = [c for c in RAZDEL.split(polnoe) if c]
  return chasti[-1] if len(chasti) == len(ru.split(' ')) and len(chasti) > 1 else None


ZANOVO = '--zanovo' in sys.argv  # перезаписать perevod карточек, заполненных этим скриптом раньше (из кэша)


def main():
  kartochki = {}
  for i in [a for a in sys.argv[1:] if a != '--zanovo']:
    p = os.path.join(PAPKA, i.replace(':', '--').removesuffix('.json') + '.json')
    k = json.load(open(p))
    if k.get('tip') in ('lyudi', 'mesto') and ('perevod' not in k or ZANOVO): kartochki[p] = k
  gotovo = perevesti([k['nazvanie'] for k in kartochki.values()], os.environ.get('SLOVAR_KESH'))
  if set(KODY) - set(gotovo['_yazyki']): return print(f'в кэше {len(gotovo["_yazyki"])} языков из {len(KODY)}, карточки не пишутся')
  for p, k in kartochki.items():
    ru = k['nazvanie']
    t = dict(gotovo[ru])
    if k.get('latinica'): t['en'] = k['latinica']
    stroki = [{'ru': regulyarka(ru), **{c: kletka(c, t[c]) for c in KODY if c in t}}]
    fam = ru.split(' ')[-1]
    if k['tip'] == 'lyudi' and ' ' in ru and not ru.split(' ')[0].endswith('и'):
      f = {c: familiya(c, t[c], ru) for c in KODY if c in t}
      stroki.append({'ru': regulyarka(fam), **{c: kletka(c, v) for c, v in f.items() if v}})
    k['perevod'] = stroki
    with open(p, 'w') as fh:
      json.dump(k, fh, ensure_ascii=False, indent=2); fh.write('\n')
    print(f'{p}: {len(stroki)} строк, языков {len(t)}')


if __name__ == '__main__':
  main()
