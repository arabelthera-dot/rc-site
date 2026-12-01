#!/usr/bin/env python3
"""Картина дня «Музея русского искусства» (стандарт, шаг 1 «Картина»; Р901, Р906): одна картина-кандидат с обоснованием.

Правила отбора — канон museum-art, раздел «Отбор картины дня» (rc-museum-production/standards/museum-art.md):
  1) дата дня — картина из карточки дня src/content/days/iskusstvo/ММ-ДД.json, привязка [Р]/[И]/[К]/[У]
     из утверждённой таблицы data/tablicy/iskusstvo/calendar-<месяц>.md;
  2) без повтора в году — одна картина (название + художник) у одной даты; повтор остаётся за сильнейшей
     привязкой Р > И > К > У (равные — за ранней датой), остальным датам — замена из календаря
     russian-civilization/platform/catalog/calendar/iskusstvo-v2.json (замены повторов, Р876; единственный календарь — Р928);
  3) музей-хранитель — из подписи обложки готовой страницы, из подтверждённой (✅) сверки таблицы
     или из атрибуции календаря; «сверить по …» хранителем не считается;
  4) права — общественное достояние по году смерти художника из словаря людей src/data/slovar/lyudi--*.json
     (нормативная запись LoC): ст. 1281 ГК РФ — 70 лет с 1 января года, следующего за годом смерти;
     умершим за 4 года до границы — пометка «проверить участие в войне» (+4 года, ст. 1281 п. 3). CC0 — только из
     лицензии готовой страницы.
Выбор остаётся за Сергеем: скрипт только показывает кандидата. Ничего не пишет и ничего не останавливает (код 0).

Как в мире — правила отбора открытых изображений Метрополитен-музея (Open Access, CC0 только у работ в
общественном достоянии, https://www.metmuseum.org/about-the-met/policies-and-documents/open-access) и Rijksmuseum (Rijksstudio,
https://data.rijksmuseum.nl/policy): права определяются по году смерти автора
и карточке хранителя, а не по картинке из сети.

Запуск: python3 scripts/kartina-dnya.py 01-02 [--json] [--bez-stranicy] [--kalendar путь]
        python3 scripts/kartina-dnya.py --vse — сколько дат года уступают повтор и есть ли им замена.
"""
import argparse, datetime, glob, json, os, re, sys

KORNI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KARTOCHKI = os.path.join(KORNI, 'src/content/days/iskusstvo')
STRANICY = os.path.join(KORNI, 'src/content/dni-shablon/iskusstvo')
TABLICY = os.path.join(KORNI, 'data/tablicy/iskusstvo')
SLOVAR = os.path.join(KORNI, 'src/data/slovar')
KALENDAR = os.path.expanduser('~/projects/russian-civilization/platform/catalog/calendar/iskusstvo-v2.json')
MESYACY = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
MES_RU = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
SILA = {'Р': 4, 'И': 3, 'К': 2, 'У': 1}
SLOVO = {'Р': 'рождение художника', 'И': 'событие', 'К': 'календарный повод', 'У': 'условная, без «в этот день»'}
HRANITEL = re.compile(
    r'(Третьяковск\w* галере\w*|ГТГ|Государственн\w+ Русск\w+ музе\w*|Русск\w+ музе\w*|ГРМ|Эрмитаж\w*|ГМИИ|Пушкинск\w+ музе\w*'
    r'|(?:[А-ЯЁ][\w\-]+ )+(?:(?:краев|областн|государственн|республиканск)\w+ )*художественн\w+ музе\w*(?: им(?:\.|ени) [^,;.)]+(?:\.[^,;.)]+)*)?)')
SVODKA = {'ГТГ': 'Третьяковская галерея', 'ГРМ': 'Русский музей', 'ГМИИ': 'ГМИИ им. А. С. Пушкина'}


def norm(s):
    return re.sub(r'[\W_]+', ' ', s.lower().replace('ё', 'е')).strip()


def kartochki():
    return {os.path.basename(f)[:5]: json.load(open(f, encoding='utf-8'))
            for f in sorted(glob.glob(os.path.join(KARTOCHKI, '[0-1][0-9]-[0-3][0-9].json')))}


def tablica():
    """Строки утверждённых таблиц месяцев: ММ-ДД → {stroka, privyazka, god, sverka}."""
    out = {}
    for i, mes in enumerate(MESYACY):
        put = os.path.join(TABLICY, f'calendar-{mes}.md')
        if not os.path.exists(put):
            continue
        for line in open(put, encoding='utf-8'):
            m = re.match(r'\|\s*(\d{1,2})\s+(\w+)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|', line)
            if not m or not m[2].startswith(MES_RU[i][:3]):
                continue
            key = f'{i + 1:02d}-{int(m[1]):02d}'
            p = re.search(r'\[([РИКУ])\]', m[3])
            g = re.search(r'\b(1[0-9]{3})\b', m[3].split(';')[0])
            out[key] = {'stroka': m[3].strip(), 'privyazka': p[1] if p else 'У', 'god': g[1] if g else '', 'sverka': m[6].strip()}
    return out


def razbor(title):
    """«Тройка» — Василий Перов → (Тройка, Василий Перов)."""
    kart, _, hud = title.partition(' — ')
    return kart.strip(' «»'), hud.strip()


def lyudi():
    out = {}
    for f in glob.glob(os.path.join(SLOVAR, 'lyudi--*.json')):
        z = json.load(open(f, encoding='utf-8'))
        out[norm(z.get('nazvanie', ''))] = dict(z, klyuch='lyudi:' + os.path.basename(f)[7:-5])
    return out


def hranitel_iz(text):
    text = re.sub(r'сверить[^;|]*', '', text or '', flags=re.I)
    m = HRANITEL.search(text)
    if not m:
        return ''
    h = re.sub(r'\s*«.*$', '', m[1]).strip()
    if h.startswith('Третьяковск'):
        return 'Третьяковская галерея'
    if re.match(r'(Государственн\w+ )?Русск', h):
        return 'Русский музей'
    if h.startswith('Эрмитаж'):
        return 'Эрмитаж'
    return SVODKA.get(h, h)


def kalendar(put):
    if not os.path.exists(put):
        return {}
    return {d['date']: d for d in json.load(open(put, encoding='utf-8')).get('days', [])}


def stranica(key):
    put = os.path.join(STRANICY, f'{key}.yaml')
    if not os.path.exists(put):
        return None
    import yaml
    return (yaml.safe_load(open(put, encoding='utf-8')) or {}).get('oblozhka') or {}


def prava(hud, slovar, god_seychas):
    z = slovar.get(norm(hud))
    if not z:
        fam = norm(hud).split()[-1:] or ['']
        z = next((v for k, v in slovar.items() if k.split()[-1:] == fam), None)
    smert = (z or {}).get('gody', {}).get('smert', '')
    granica = god_seychas - 71
    if not smert or not smert[:4].isdigit():
        return None, z, f'❓ годы жизни не в словаре людей — добавить src/data/slovar/lyudi--<имя>.json с нормативной записью LoC'
    s = int(smert[:4])
    if s <= granica - 4:
        return True, z, f'✅ общественное достояние: художник умер в {s} году (ст. 1281 ГК РФ, срок истёк в {s + 70})'
    if s <= granica:
        return True, z, f'❓ умер в {s} году — общественное достояние, если не участник войны (+4 года, ст. 1281 п. 3); проверить'
    return False, z, f'⛔ не общественное достояние: умер в {s} году, права до {s + 70} включительно — нужна лицензия хранителя'


def povtory(kart, tabl):
    """Картина (название + художник) → дата-хозяин; остальные даты уступают."""
    gruppy = {}
    for key, d in kart.items():
        k, h = razbor(d.get('title', ''))
        gruppy.setdefault((norm(k), norm(h)), []).append(key)
    hozyain, ustupaet = {}, {}
    for para, dni in gruppy.items():
        dni.sort(key=lambda x: (-SILA[tabl.get(x, {}).get('privyazka', 'У')], x))
        for x in dni:
            hozyain[x] = dni[0]
        for x in dni[1:]:
            ustupaet[x] = dni[0]
    return hozyain, ustupaet, gruppy


def zamena(key, kal, gruppy):
    d = kal.get(key)
    if not d:
        return None
    hud = d.get('attribution', '').split(',')[0].strip()
    zanyato = (norm(d.get('title', '')), norm(hud)) in {p for p, dni in gruppy.items() if any(x != key for x in dni)}
    return None if zanyato else {'kartina': d.get('title', '').strip(' «»'), 'hudozhnik': hud, 'atribuciya': d.get('attribution', '')}


def kandidat(key, a):
    kart, tabl, slovar, kal = kartochki(), tablica(), lyudi(), kalendar(a.kalendar)
    if key not in kart:
        sys.exit(f'Нет карточки дня {key} в {KARTOCHKI}')
    hozyain, ustupaet, gruppy = povtory(kart, tabl)
    k, hud = razbor(kart[key].get('title', ''))
    t = tabl.get(key, {})
    p = t.get('privyazka', 'У')
    r = {'den': key, 'kartina': k, 'hudozhnik': hud, 'god': t.get('god', ''), 'privyazka': p, 'obosnovanie': [], 'vybor': 'показ Сергею'}
    ob = r['obosnovanie']
    ob.append(f'✅ дата дня: карточка {key}, привязка [{p}] — {SLOVO[p]}' + ('' if t else ' (строки в таблице месяца нет — [У])'))
    dni = sorted(d for d in gruppy[(norm(k), norm(hud))] if d != key)
    if key in ustupaet:
        z = zamena(key, kal, gruppy)
        ob.append(f'⛔ повтор в году: «{k}» остаётся за {ustupaet[key]} (привязка сильнее или дата раньше)')
        if z:
            r.update(kartina=z['kartina'], hudozhnik=z['hudozhnik'], god=(re.search(r'\b1[0-9]{3}\b', z['atribuciya']) or [''])[0], zamena_iz='iskusstvo-v2.json (Р876)')
            ob.append(f'→ кандидат — замена из календаря (Р876): «{z["kartina"]}», {z["atribuciya"]}')
        else:
            ob.append('❓ замены в календаре нет — подобрать другую картину того же художника (Р876)')
    else:
        ob.append('✅ без повтора в году' + (f': та же картина ещё на {", ".join(dni)} — они уступают этой дате' if dni else ''))
    obl = None if a.bez_stranicy else stranica(key)
    kal_d = kal.get(key, {})
    kal_hud = kal_d.get('attribution', '').split(',')[0].strip()
    istochniki = [('подпись обложки готовой страницы', (obl or {}).get('podpis', '')),
                  ('сверка утверждённой таблицы', t.get('sverka', '') if '✅' in t.get('sverka', '') else ''),
                  ('атрибуция календаря iskusstvo-v2.json', kal_d.get('attribution', '') if norm(kal_hud) == norm(r['hudozhnik']) else '')]
    h = next(((otkuda, hranitel_iz(txt)) for otkuda, txt in istochniki if hranitel_iz(txt)), None)
    r['hranitel'] = h[1] if h else ''
    ob.append(f'✅ музей-хранитель: {h[1]} — {h[0]}' if h else '❓ музей-хранитель не найден — точная карточка у хранителя по museum-source-access')
    _, z, slovo = prava(r['hudozhnik'], slovar, a.god)
    lic = (obl or {}).get('license', '')
    if 'CC0' in lic.upper():
        slovo = f'✅ CC0 по лицензии страницы: {lic}'
    ob.append(slovo)
    if z:
        r['slovar'] = z['klyuch']
        if z.get('latinica'):
            r['perevod'] = z['latinica']
            ob.append(f'✅ перевод (Р902): имя в словаре людей — {z["latinica"]} ({z.get("latinica_iz", "")})')
    if obl:
        r['na_stranice'] = obl.get('podpis', '')
        shoditsya = norm(k)[:12] in norm(obl.get('podpis', '') + obl.get('alt', ''))
        ob.append(('✅ совпадает с обложкой готовой страницы' if shoditsya else '⛔ на готовой странице другая картина') + f': {obl.get("podpis", "")}')
    r['gotov'] = all(not s.startswith(('⛔', '❓')) for s in ob)
    return r


def main():
    p = argparse.ArgumentParser(description='Картина дня музея искусства: один кандидат с обоснованием.')
    p.add_argument('den', nargs='?', help='ММ-ДД')
    p.add_argument('--json', action='store_true')
    p.add_argument('--bez-stranicy', action='store_true', help='не смотреть готовую страницу (проба: что выберет машина сама)')
    p.add_argument('--kalendar', default=KALENDAR, help='календарь с заменами повторов (Р876)')
    p.add_argument('--god', type=int, default=datetime.date.today().year, help='год показа — для срока прав')
    p.add_argument('--vse', action='store_true', help='сводка повторов по году')
    a = p.parse_args()
    if a.vse:
        kart, tabl, kal = kartochki(), tablica(), kalendar(a.kalendar)
        _, ustupaet, gruppy = povtory(kart, tabl)
        bez = [x for x in sorted(ustupaet) if not zamena(x, kal, gruppy)]
        print(f'Дат {len(kart)}, уступают повтор {len(ustupaet)}, из них без замены в календаре {len(bez)}' + (f': {", ".join(bez)}' if bez else ''))
        return 0
    if not a.den or not re.fullmatch(r'\d{2}-\d{2}', a.den):
        p.error('нужен день ММ-ДД или --vse')
    r = kandidat(a.den, a)
    if a.json:
        print(json.dumps(r, ensure_ascii=False, indent=2))
        return 0
    print(f'{r["den"]}: «{r["kartina"]}» — {r["hudozhnik"]}' + (f', {r["god"]}' if r['god'] else '') + (f' · {r["hranitel"]}' if r['hranitel'] else ''))
    print('\n'.join('  ' + s for s in r['obosnovanie']))
    print(('Кандидат готов к показу Сергею' if r['gotov'] else 'Кандидат с вопросами — закрыть ❓/⛔ до показа') + '; выбор — за Сергеем.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
