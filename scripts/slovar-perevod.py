# Переводы имён и мест в словарь (Р1137 О2 п.4, Р937, Р603): у карточек src/data/slovar/lyudi--*, mesto--* без поля perevod
# машина (NLLB-200, scripts/perevod-nllb.py) пишет строки перевода на все языки src/data/yazyki.json. Без них короткая строка
# дня из одного имени («Николай Гастелло» — lead.h1, head.sobytie, story.h2) шла в модель голой: «What are you doing here ?»,
# «Nikolai Sirotynin, you know», у uk — русская копия. Строка словаря: ru — регулярное выражение с падежами (как у
# lyudi--nikolay-gogol.json), язык — перевод имени. Человек — две строки: имя целиком и фамилия.
# Имя переводится в рамке «Имя — «Русские не сдаются»» (голое имя модель достраивает в предложение) и берётся кусок до тире;
# годится только перевод своим письмом (латиница — без кириллицы, другие письма — без латиницы и кириллицы, uk — без ы/э/ъ/ё),
# иначе — следующая рамка, не вышло ни в одной — клетки нет (правила для языка нет). en — поле latinica карточки, если оно есть.
# Языки с падежами — «вставка~основа» (основа — последнее слово без последней буквы), как в _perevod.json.
# Человек: ярлык (label) Викиданных на языке — главнее перевода модели (Р1137, Николай → Микола, Гастелло на uk был русским);
# сущность — поиск wbsearchentities по русскому имени, годится только человек (P31=Q5), у которого русский ярлык или
# синоним содержит все слова имени и годы жизни сходятся с карточкой (gody/rozhdenie/smert, иначе годы из kratko и из дней с этой карточкой внутри жизни, ±1 год на старый стиль);
# сущностей несколько — берётся та, у которой ссылок на вики-проекты вдвое больше, чем у следующей, иначе Викиданные не берутся. Ярлыка на языке нет — имя из сущности-имени (Николай → Микола), фамилия модели.
# Ярлык проходит ту же проверку письма и первой буквы. VIKIDANNYE=0 — без них.
# Руками: python3 scripts/slovar-perevod.py lyudi--nikolay-gastello mesto--osovec … — карточки src/data/slovar без perevod;
# SLOVAR_YAZYKI="en uk" — только эти языки, переводы копятся в SLOVAR_KESH (json) между запусками, карточки пишутся,
# когда в кэше все языки (модель — ~15 с на язык, пачками); --zanovo — переписать perevod карточек из кэша. В CI не стоит (Р627). Как в мире — машинное заполнение глоссария Weblate
# (https://docs.weblate.org/en/latest/user/glossary.html) и правила склонения терминов. Откат — revert заявки r1137-o2-zagolovki.
import glob, importlib.util, json, os, re, sys, urllib.parse, urllib.request

def nllb(stroki, s, na):
  """Перевод моделью; модель (и её замок /tmp/rc-nllb.lock) грузится только здесь — при полном кэше не нужна."""
  global pn
  if 'pn' not in globals():
    spec = importlib.util.spec_from_file_location('pn', os.path.join(os.path.dirname(__file__), 'perevod-nllb.py'))
    pn = importlib.util.module_from_spec(spec); spec.loader.exec_module(pn)
  return pn.perevesti(stroki, s, na)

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
      gotovo = nllb([r.format(x) for x in ostalos], 'ru', code.split('-')[0])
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
  gotovo = nllb([f'{out[x]["en"]} — "Russians do not give up"' for x in kopii], 'en', 'uk')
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


VD = 'https://www.wikidata.org/w/api.php?'
GOD = re.compile(r'(?<!\d)(1[0-9]\d\d|20[0-2]\d)(?!\d)')


def vd(**p):
  zapros = urllib.request.Request(VD + urllib.parse.urlencode({**p, 'format': 'json'}),
                                  headers={'User-Agent': 'rc-slovar-perevod/1.0 (https://russian-civilization.ru)'})
  return json.load(urllib.request.urlopen(zapros, timeout=30))


def slova(t):
  return set(re.findall(r'[а-яa-z-]+', t.lower().replace('ё', 'е')))


def gody(k):
  """(рождение, смерть) годами из карточки или None."""
  g = k.get('gody') if isinstance(k.get('gody'), dict) else k
  r, s = (str(g.get(x) or '')[:4] for x in ('rozhdenie', 'smert'))
  return (int(r), int(s) if s.isdigit() else None) if r.isdigit() else None


def gody_dnej(slug):
  """Годы событий дней (src/content/dni-shablon), в словаре которых стоит карточка, — когда своих годов у неё нет."""
  out = []
  for p in glob.glob('src/content/dni-shablon/*/*.yaml'):
    t = open(p).read()
    if f'"{slug}"' in t or f' {slug}' in t:
      out += [int(x) for x in re.findall(r'^god: (\d{3,4})\s*$', t, re.M)]
  return out


def gody_vd(e, svojstvo):
  """Все годы свойства: дата бывает двумя записями — по старому и новому стилю (Макаров 1848-12-27 / 1849-01-08)."""
  out = set()
  for c in e.get('claims', {}).get(svojstvo, []):
    v = c['mainsnak'].get('datavalue', {}).get('value', {}).get('time')
    if v: out.add(int(v[1:5]) * (1 if v[0] == '+' else -1))
  return out


def ryadom(god, vd_gody):
  return any(abs(god - x) <= 1 for x in vd_gody)


OTCHESTVO = re.compile(r'(вич|вна|ич|ична|ьич|vich|vna|vić|vič|ovic|evic|维奇|維奇|ヴィチ|비치)$', re.I)


def bukva(code, slovo, ru_slovo):
  """Первая буква слова сходится с русской (кириллица — та же, латиница — по NACHALO); у других письм — не проверить (True)."""
  if code in KIRILLICA: return slovo[:1].upper() in {ru_slovo[0].upper(), {'Е': 'Є', 'И': 'І'}.get(ru_slovo[0].upper())}
  if code in LATINICA: return slovo[:1].upper() in NACHALO.get(ru_slovo[0].upper(), ru_slovo[0].upper())
  return True


def imya_familiya(code, ru, yarlyk):
  """Ярлык → «Имя Фамилия» в порядке русского названия: без отчества, «Фамилия, Имя» и «Фамилия Имя Отчество» —
  переставить; фамилия должна начинаться на ту же букву, что русская (Ognjeslav Stepanović ≠ Огнеслав Костович)."""
  ru_chasti = ru.split(' ')
  if re.search(r'[(（]', yarlyk): return None  # «费多尔 (名字)» — пометка неоднозначности, не имя
  if len(ru_chasti) != 2:
    return yarlyk if len([p for p in RAZDEL.split(yarlyk) if p]) == len(ru_chasti) else None
  if ',' in yarlyk:
    fam, im = [x.strip() for x in yarlyk.split(',', 1)]
    chasti, sep = [im.split(' ')[0], fam], ' '
  else:
    chasti, sep = [p for p in RAZDEL.split(yarlyk) if p], (RAZDEL.search(yarlyk) or re.search(' ', ' ')).group()
    if len(chasti) == 3:
      if OTCHESTVO.search(chasti[1]) and not OTCHESTVO.search(chasti[2]): chasti = [chasti[0], chasti[2]]
      elif OTCHESTVO.search(chasti[2]): chasti = [chasti[1], chasti[0]]
      else: return None
    elif len(chasti) == 2 and bukva(code, chasti[0], ru_chasti[1]) and not bukva(code, chasti[1], ru_chasti[1]):
      chasti = chasti[::-1]
    elif len(chasti) != 2: return None
  return sep.join(chasti) if bukva(code, chasti[1], ru_chasti[1]) else None


IMENA = {}
VID_IMENI = {'Q12308941', 'Q11879590', 'Q202444', 'Q3409032'}  # мужское, женское, имя, унисекс


def imya_vd(ru_imya):
  """{код: ярлык} сущности-имени Викиданных с русским ярлыком ru_imya (Николай → uk Микола, en Nikolay) или {}."""
  if ru_imya not in IMENA:
    ids = [x['id'] for x in vd(action='wbsearchentities', search=ru_imya, language='ru', type='item', limit=10)['search']]
    ent = vd(action='wbgetentities', ids='|'.join(ids), props='labels|claims')['entities'] if ids else {}
    vybor = [e for e in ent.values() if e.get('labels', {}).get('ru', {}).get('value') == ru_imya and VID_IMENI &
             {c['mainsnak'].get('datavalue', {}).get('value', {}).get('id') for c in e.get('claims', {}).get('P31', [])}]
    l = vybor[0]['labels'] if vybor else {}
    IMENA[ru_imya] = {c: v for c in KODY for y in [c.lower(), c.split('-')[0]] for v in [l.get(y, {}).get('value')]
                      if v and not re.search(r'[(（]', v) and (c not in LATINICA or bukva(c, v, ru_imya))
                      and not (c == 'uk' and v == ru_imya)}  # «Андрей» на uk — русское имя, украинское — «Андрій»
  return IMENA[ru_imya]


def vikidannye(slug, k, model={}):
  """{код: ярлык} человека из Викиданных или {} (сущность не найдена или не выбрать одну)."""
  ru = k['nazvanie']
  g = gody(k)
  sobytiya = [] if g else [int(x) for x in GOD.findall(k.get('kratko') or '')] + gody_dnej(slug)
  godnye = []
  for poisk in (ru, ' '.join(ru.split(' ')[::-1])):
    ids = list(dict.fromkeys([x['title'] for x in vd(action='query', list='search', srsearch=f'{poisk} haswbstatement:P31=Q5',
                                                     srlimit=10)['query']['search']] +
                             [x['id'] for x in vd(action='wbsearchentities', search=poisk, language='ru', type='item', limit=10)['search']]))[:50]
    ent = vd(action='wbgetentities', ids='|'.join(ids), props='labels|aliases|claims|sitelinks')['entities'] if ids else {}
    for e in ent.values():
      if e['id'] in [x['id'] for x in godnye]: continue
      if 'Q5' not in [c['mainsnak'].get('datavalue', {}).get('value', {}).get('id') for c in e.get('claims', {}).get('P31', [])]: continue
      imena = [e.get('labels', {}).get('ru', {}).get('value', '')] + [a['value'] for a in e.get('aliases', {}).get('ru', [])]
      if not any(slova(ru) <= slova(x) for x in imena): continue
      r, s = gody_vd(e, 'P569'), gody_vd(e, 'P570')
      if g and not (ryadom(g[0], r) and (not g[1] or ryadom(g[1], s))): continue
      if not g and sobytiya and not (r and all(min(r) <= x <= max(s or {2100}) for x in sobytiya)): continue
      godnye.append(e)
    if godnye: break
  # однофамильцы с теми же годами: берётся известный (ссылок на вики-проекты вдвое больше, чем у следующего), иначе никто
  godnye.sort(key=lambda e: -len(e.get('sitelinks', {})))
  if not godnye or (len(godnye) > 1 and len(godnye[0].get('sitelinks', {})) < 2 * len(godnye[1].get('sitelinks', {}))):
    return print(f'Викиданные: {ru} — годных сущностей {len(godnye)}, не выбрать', file=sys.stderr) or {}
  e, out = godnye[0], {}
  for c in KODY:
    for y in dict.fromkeys([c.lower(), c.split('-')[0]]):
      yarlyki = [e.get('labels', {}).get(y, {}).get('value')] + [a['value'] for a in e.get('aliases', {}).get(y, [])]
      for x in [x for x in yarlyki if x]:
        v = imya_familiya(c, ru, x)
        if v and godno(c, ru, v): out[c] = v; break
      if c in out: break
  imena = imya_vd(ru.split(' ')[0]) if len(ru.split(' ')) == 2 else {}
  for c in KODY:  # ярлыка на языке нет — имя из сущности-имени («Николай» → uk «Микола»), фамилия — из перевода модели
    if c in out or c not in imena or c not in model: continue
    chasti = [x for x in RAZDEL.split(model[c]) if x]
    v = imena[c] + (RAZDEL.search(model[c]) or re.search(' ', ' ')).group() + chasti[-1] if len(chasti) == 2 else None
    if v and godno(c, ru, v): out[c] = v
  print(f'Викиданные: {ru} — {e["id"]} из {len(godnye)}, языков {len(out)}, uk {out.get("uk")}', file=sys.stderr, flush=True)
  return out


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
    if k['tip'] == 'lyudi' and os.environ.get('VIKIDANNYE') != '0': t.update(vikidannye(os.path.basename(p)[:-5].replace('--', ':', 1), k, t))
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
