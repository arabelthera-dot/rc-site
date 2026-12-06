#!/usr/bin/env python3
"""Календарь Музея русского искусства на сайте — машиной из iskusstvo-v2.json (Р928).

Один источник — russian-civilization/platform/catalog/calendar/iskusstvo-v2.json (AI_Projects). Из него:
  1) записи дней src/content/days/iskusstvo/ММ-ДД.json — title «Картина» — Художник, year, hook, mechanic,
     source (доказательство + ссылка), slovar (только id, которые есть в src/data/slovar/);
  2) таблицы месяцев data/tablicy/iskusstvo/calendar-<месяц>.md — их сверяет scripts/tablicy/razbor.mjs --sverka.
01-01 и 01-02 не трогаются: готовые страницы (хук, ролик, озвучка). Та же картина у даты — картинки, legacy_page
и прочие поля записи остаются; другая картина — запись пишется заново, чужие картинки не переезжают.
Хук записи — одно предложение (схема days): берётся первое предложение хука календаря.
Руками записи и таблицы искусства не правят: правка — в iskusstvo-v2.json и перезапуск.

Как в мире — генерация контента из одного источника данных при сборке, как коллекции из файлов данных в
Astro (https://docs.astro.build/en/guides/content-collections/) и data-файлы Eleventy (https://www.11ty.dev/docs/data-global/).

Запуск: python3 scripts/kalendar-iskusstvo-v2.py [путь к iskusstvo-v2.json] [--proverka — только отчёт, без записи]
  [--strogo — вместе с --proverka: записи дней разошлись с календарём (машину не перезапустили) — выход 1; шаг CI, Р1013]
"""
import glob, json, os, re, sys

KORNI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KARTOCHKI = os.path.join(KORNI, 'src/content/days/iskusstvo')
TABLICY = os.path.join(KORNI, 'data/tablicy/iskusstvo')
SLOVAR = os.path.join(KORNI, 'src/data/slovar')
KALENDAR = os.path.expanduser('~/projects/russian-civilization/platform/catalog/calendar/iskusstvo-v2.json')
NE_TROGAT = {'01-01', '01-02'}
MESYACY = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
MES_RU = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
MES_KR = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
# Привязка календаря → привязка таблицы (Р/И/К/У, как читает scripts/kartina-dnya.py): день памяти — событие.
PRIVYAZKA = {'Р': 'Р', 'С': 'И', 'К': 'К', 'У': 'У'}
GOD = re.compile(r'\d|[IVXL]+ век')


def norm(s):
    return re.sub(r'[\W_]+', ' ', str(s).lower().replace('ё', 'е')).strip()


def pervoe(h):
    """Первое предложение хука; точки внутри «…» и после инициалов («А. К.») — не конец."""
    q = re.sub(r'«[^«»]*»', lambda m: 'x' * len(m[0]), h)
    for m in re.finditer(r'[.!?…]\s+[А-ЯЁA-Z]', q):
        i = m.start()
        if q[i - 1].isupper() and (i < 2 or not q[i - 2].isalpha()):
            continue
        return h[:i + 1].strip().rstrip('.')
    return h.strip()


def atribuciya(a, lyud=None):
    """«Художник, Художник; 1910, Музей» → ([художники], год). «Рублев Андрей» → имя из словаря («Андрей Рублёв»)."""
    chasti = [c.strip() for c in re.split(r'[,;]', a) if c.strip()]
    i = next((i for i, c in enumerate(chasti) if GOD.search(c)), len(chasti))
    hud = chasti[:i] or chasti[:1]
    if lyud:
        imena = {tuple(sorted(k.split())): v for k, v in lyud.items()}
        hud = [lyud.get(norm(h), (None, None))[1] or imena.get(tuple(sorted(norm(h).split())), (None, h))[1] for h in hud]
    if i in (0, len(chasti)):  # «неизвестные мастера конца XVII века» — художник и время в одной части
        return hud, None
    g = chasti[i]
    return hud, int(g) if g.isdigit() else g


def slovar_ids():
    return {'%s:%s' % tuple(os.path.basename(f)[:-5].split('--', 1)) for f in glob.glob(os.path.join(SLOVAR, '*--*.json'))}


def lyudi():
    out = {}
    for f in glob.glob(os.path.join(SLOVAR, 'lyudi--*.json')):
        imya = json.load(open(f, encoding='utf-8')).get('nazvanie', '')
        out[norm(imya)] = ('lyudi:' + os.path.basename(f)[7:-5], imya)
    return out


def zagolovok(d, hud):
    # школа — отдельное поле календаря (CCO: creator и culture порознь), в заголовке — после автора
    hud = hud + [d['shkola']] if d.get('shkola') else hud
    if d['mechanic'] == 'День-направление':
        return f"{d['title']} — {', '.join(hud)}"
    return f"«{d['title'].replace('«', '„').replace('»', '“')}» — {', '.join(hud)}"


def zapis(d, staraya, ids, lyud):
    hud, god = atribuciya(d['attribution'], lyud)
    title = zagolovok(d, hud)
    ta_zhe = staraya and norm(staraya['title'].split(' — ')[0]) == norm(title.split(' — ')[0])
    r = dict(staraya) if ta_zhe else {'museum': 'iskusstvo', 'key': d['date']}
    r['title'] = title
    if god is not None:
        r['year'] = god
    else:
        r.pop('year', None)
    r['hook'] = pervoe(d['hook'])
    r['mechanic'] = d['mechanic']
    r['source'] = d['proof'] + (f"; источник: {d['istochnik_url']}" if d.get('istochnik_url') and d['istochnik_url'] not in d['proof'] else '')
    svyazi = [lyud[norm(h)][0] for h in hud if norm(h) in lyud] + (staraya.get('slovar', []) if ta_zhe else [])
    svyazi = [s for i, s in enumerate(svyazi) if s in ids and s not in svyazi[:i]]
    r.pop('slovar', None)
    if svyazi:
        r['slovar'] = svyazi
    return r


def yacheyka(s):
    return str(s).replace('|', '/').replace('\n', ' ').strip()


def tablica(n, dni, zapisi):
    s = [f'# Календарь — {MES_RU[n - 1]}', '## Музей русского искусства', '',
         '**Статус:** собрано машиной `scripts/kalendar-iskusstvo-v2.py` из '
         '`russian-civilization/platform/catalog/calendar/iskusstvo-v2.json` (Р928) — единственный календарь музея. '
         'Руками не править: правка — в iskusstvo-v2.json и перезапуск. Привязка: **[Р]** рождение · **[И]** событие, '
         'день памяти · **[К]** календарный повод · **[У]** без привязки к дате.', '',
         f'## Таблица на {len(dni)} дней', '',
         '| Дата | Экспонат | Хук | Механика | Доказательство / статус |', '|---|---|---|---|---|']
    for d in dni:
        r = zapisi[d['date']]
        kart, _, hud = r['title'].partition(' — ')
        god = f", {r['year']}" if r.get('year') else ''
        povod = f"; повод: {d['povod']}" if d.get('povod') else ''
        priv = PRIVYAZKA.get(d.get('anchor'), 'У') if d['date'] not in NE_TROGAT else ('К' if d.get('povod') else 'У')
        dok = d['proof'] + (f" — {d['istochnik_url']}" if d.get('istochnik_url') else '')
        s.append(f"| {int(d['date'][3:])} {MES_KR[n - 1]} | **{yacheyka(kart)}** — {yacheyka(hud)}{god}{yacheyka(povod)} **[{priv}]** "
                 f"| {yacheyka(r['hook'])} | {yacheyka(r.get('mechanic', ''))} | {yacheyka(dok)} ✅ |")
    return '\n'.join(s) + '\n'


def main():
    argi = [a for a in sys.argv[1:] if not a.startswith('--')]
    dni = sorted(json.load(open(argi[0] if argi else KALENDAR, encoding='utf-8'))['days'], key=lambda d: d['date'])
    assert len({d['date'] for d in dni}) == 365 == len(dni), 'в календаре не 365 дней'
    ids, lyud = slovar_ids(), lyudi()
    zapisi, novye, te_zhe = {}, 0, 0
    for d in dni:
        put = os.path.join(KARTOCHKI, d['date'] + '.json')
        staraya = json.load(open(put, encoding='utf-8')) if os.path.exists(put) else None
        if d['date'] in NE_TROGAT:
            zapisi[d['date']] = staraya
            continue
        r = zapis(d, staraya, ids, lyud)
        te_zhe += staraya is not None and r.get('images') == staraya.get('images') and 'images' in r
        novye += r != staraya
        zapisi[d['date']] = r
    povtory = {}
    for k, r in zapisi.items():
        if r.get('mechanic') != 'День-направление':
            povtory.setdefault(norm(r['title']), []).append(k)
    povtory = {t: v for t, v in povtory.items() if len(v) > 1}
    print(f'дней {len(zapisi)}/365, повторов {len(povtory)}, записей меняется {novye}, картинки остались у {te_zhe}')
    for t, v in povtory.items():
        print('  повтор:', t, v)
    if povtory:
        sys.exit(1)
    if '--proverka' in sys.argv:
        if '--strogo' in sys.argv and novye:
            sys.exit('календарь v2 изменён, записи дней — нет: запустить python3 scripts/kalendar-iskusstvo-v2.py src/data/kalendar/iskusstvo-v2.json')
        return
    for k, r in zapisi.items():
        if k not in NE_TROGAT:
            with open(os.path.join(KARTOCHKI, k + '.json'), 'w', encoding='utf-8') as f:
                f.write(json.dumps(r, ensure_ascii=False, indent=2) + '\n')
    for n, mes in enumerate(MESYACY, 1):
        with open(os.path.join(TABLICY, f'calendar-{mes}.md'), 'w', encoding='utf-8') as f:
            f.write(tablica(n, [d for d in dni if d['date'].startswith(f'{n:02d}-')], zapisi))


if __name__ == '__main__':
    main()
