#!/usr/bin/env python3
"""Постоянный номер картины дня в календаре искусства — поле `nomer` в iskusstvo-v2.json (Р937, отклонение 1 анализа
стандартов 30.11). Номер — Госкаталог (regNumber), иначе инвентарный номер держателя с кодом музея: «ГТГ инв. 364»,
«ГРМ Ж-5084», «МК Ж-1397». По номеру check-facts-iskusstvo.mjs (вид «д») не пускает одну картину на два дня за год.

Откуда номер (по порядку, первый найденный):
  1. страница картины Третьяковки my.tretyakov.ru/app/masterpiece/N из istochnik_url / istochnik_hranitelya
     (или единственная такая ссылка в proof) — строка «Инвентарный номер - Инв.364»;
  1а. карточка Музеев Кремля collectiononline.kreml.ru/entity/OBJECT/N — учётный номер record_id → «МК Ж-1397»;
  2. адрес карточки Русского музея rusmuseumvrm.ru/…/zh_1334/ → Ж-1334 (zhb → ЖБ, drzh → ДРЖ);
  3. ровно один номер в proof рядом с держателем: «Третьяковская галерея, инв. 554», «Ж-6113, Русский музей».
День-направление — номер картины, названной в attribution, из proof (адрес источника там — другая картина).
Номер, который нашёлся только в чужом месте или в двух разных видах, не ставится — день остаётся без номера
и печатается в отчёт (заглушек нет). Уже стоящий nomer не трогается: правка руками и Госкаталог главнее.
nomer_istochnik — откуда номер взят (адрес или «proof»).
Номер взят со страницы хранителя (адрес https; приписка в скобках отбрасывается) — тот же адрес пишется в istochnik_hranitelya, если поля нет и страница
открывается (200): без него check-facts-iskusstvo.mjs (вид «б») роняет страницу дня. «proof» и неоткрывшийся адрес —
поле не ставится, день печатается в отчёт.

Как это делают в мире: у произведения один постоянный учётный номер (object number), подборки ссылаются на него —
Spectrum, «Object number» (https://collectionstrust.org.uk/spectrum/), Linked Art «Identifiers»
(https://linked.art/model/base/#identifiers), Met Collection API objectNumber (https://metmuseum.github.io/).

Запуск: python3 scripts/nomer-kartiny.py [путь к iskusstvo-v2.json] [--proverka — только отчёт, без записи]
По умолчанию — источник в AI_Projects; после записи копию в rc-site обновляет
`node scripts/check-facts-iskusstvo.mjs --kopiya`.
"""
import html
import json
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

KALENDAR = os.path.expanduser('~/projects/russian-civilization/platform/catalog/calendar/iskusstvo-v2.json')
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0'}
TG = re.compile(r'https?://my\.tretyakov\.ru/app/masterpiece/\d+')
RM = re.compile(r'https?://rusmuseumvrm\.ru/\S*?/(zh|zhb|drzh|drzhb|zhs|r)[_-](\d+)\w*/', re.I)
RM_KOD = {'zh': 'Ж', 'zhb': 'ЖБ', 'drzh': 'ДРЖ', 'drzhb': 'ДРЖБ', 'zhs': 'ЖС', 'r': 'Р'}
KR = re.compile(r'https?://collectiononline\.kreml\.ru/entity/OBJECT/\d+')
INV_KR = re.compile(r'&q;attribute&q;:&q;record_id&q;,&q;value&q;:\[&q;([^&]+)&q;')
INV_TG = re.compile(r'Инвентарный номер - </span>\s*([^<]+?)\s*</div>')


def nomer_tretyakov(url):
    """Инв. номер со страницы картины; страница ~12 МБ — читаем, пока не встретится строка номера."""
    r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90)
    buf = b''
    while True:
        c = r.read(1 << 16)
        if not c:
            return None
        buf += c
        m = INV_TG.search(buf.decode('utf8', 'ignore'))
        if m:
            n = re.sub(r'^\s*Инв\.?\s*', '', html.unescape(m.group(1))).strip()
            return f'ГТГ инв. {n}' if n else None


def nomer_kremlya(url):
    """Учётный номер (record_id) с карточки коллекции Музеев Кремля."""
    t = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read().decode('utf8', 'ignore')
    m = INV_KR.search(t)
    return f'МК {html.unescape(m.group(1)).strip()}' if m else None


def otkryvaetsya(url):
    """Страница хранителя отвечает 200 — только тогда адрес становится istochnik_hranitelya."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
            return r.status == 200
    except Exception as e:  # noqa: BLE001 — сеть: поле не ставится, отчёт покажет
        print(f'  {url} — {type(e).__name__} {e}', file=sys.stderr)
        return False


def iz_proof(day):
    """Ровно один номер в proof, держатель назван рядом. Иначе None."""
    t = day.get('proof', '')
    inv = set(re.findall(r'инв\.\s*(?:№\s*)?(\d[\d\-/]*\w*)', t))
    rm = set(re.findall(r'(?<![А-ЯЁ])((?:ДРЖ|ЖБ|ЖС|Ж|Р)-\d+\w*)', t))
    if len(inv) + len(rm) != 1:
        return None
    if inv and re.search(r'Третьяков', t):
        return f'ГТГ инв. {inv.pop()}'
    if rm and re.search(r'Русск\w* музе', t):
        return f'ГРМ {rm.pop()}'
    return None


def nomer_napravleniya(day):
    """День-направление: istochnik_url ведёт на ключевую картину направления, а картина дня — названная в
    attribution «…». Номер — из proof у этого названия («Призраки», 1903, Третьяковская галерея, инв. 3720).
    Нет одной названной картины (несколько художников) — номера нет."""
    m = re.search(r'«([^»]+)»', day.get('attribution', ''))
    t = day.get('proof', '')
    i = t.find(f'«{m.group(1)}»') if m else -1
    if i < 0:
        return None
    seg = t[i:].split(';')[0]
    chasti = [c.strip() for c in seg.split(',')]
    if len(chasti) < 2:
        return None
    n = re.sub(r'^(?:[Ии]нв\.\s*(?:№\s*)?)', '', chasti[-1]).strip()
    if not re.fullmatch(r'(?:[А-ЯЁ]{1,4}[\s-]?)*\d[\d\-/]*\w*', n):
        return None
    if re.search(r'Третьяков', seg):
        return f'ГТГ инв. {n}'
    if re.search(r'Русск\w* музе', seg):
        return f'ГРМ {n}'
    return None


def nomer_dnya(day):
    if day.get('mechanic') == 'День-направление':
        n = nomer_napravleniya(day)
        return (n, 'proof') if n else (None, None)
    urls = [day.get('istochnik_url', ''), day.get('istochnik_hranitelya', '')]
    v_proof = set(TG.findall(day.get('proof', '')))
    if len(v_proof) == 1:  # одна ссылка на картину Третьяковки в proof — это картина дня
        urls.append(v_proof.pop())
    for u in urls:
        if TG.match(u or ''):
            try:
                n = nomer_tretyakov(u)
            except Exception as e:  # noqa: BLE001 — сеть: день остаётся без номера, отчёт покажет
                print(f'  {day["date"]}: {u} — {type(e).__name__} {e}', file=sys.stderr)
                n = None
            if n:
                return n, u
        if KR.match(u or ''):
            try:
                n = nomer_kremlya(u)
            except Exception as e:  # noqa: BLE001
                print(f'  {day["date"]}: {u} — {type(e).__name__} {e}', file=sys.stderr)
                n = None
            if n:
                return n, u
    for u in urls:
        m = RM.match(u or '')
        if m:
            return f'ГРМ {RM_KOD[m.group(1).lower()]}-{m.group(2)}', u
    n = iz_proof(day)
    return (n, 'proof') if n else (None, None)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    put = args[0] if args else KALENDAR
    kal = json.load(open(put, encoding='utf8'))
    nado = [d for d in kal['days'] if not d.get('nomer')]
    with ThreadPoolExecutor(6) as ex:
        for d, (n, ist) in zip(nado, ex.map(nomer_dnya, nado)):
            if n:
                d['nomer'], d['nomer_istochnik'] = n, ist
    bez = [d['date'] for d in kal['days'] if not d.get('nomer')]
    print(f'nomer-kartiny: с номером {len(kal["days"]) - len(bez)} из {len(kal["days"])}; без номера {len(bez)}: {", ".join(bez)}')
    adres = {d['date']: m.group(0) for d in kal['days'] if (m := re.match(r'https://\S+', d.get('nomer_istochnik') or ''))}
    nado = [d for d in kal['days'] if not d.get('istochnik_hranitelya') and d['date'] in adres]
    with ThreadPoolExecutor(6) as ex:
        for d, ok in zip(nado, ex.map(lambda d: otkryvaetsya(adres[d['date']]), nado)):
            if ok:
                d['istochnik_hranitelya'] = adres[d['date']]
    bez = [d['date'] for d in kal['days'] if not d.get('istochnik_hranitelya')]
    print(f'nomer-kartiny: istochnik_hranitelya дописан {sum(1 for d in nado if d.get("istochnik_hranitelya"))} из {len(nado)}; '
          f'без поля {len(bez)}: {", ".join(bez)}')
    if '--proverka' not in sys.argv:
        with open(put, 'w', encoding='utf8') as f:
            json.dump(kal, f, ensure_ascii=False, indent=2)
            f.write('\n')


if __name__ == '__main__':
    main()
