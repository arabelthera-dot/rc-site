#!/usr/bin/env python3
"""Лента картин дня искусства (figures → блок #kadry) — из музейных карточек картин (Р879, шаг 3 стандарта дня, Р906).

Художник — tema.geroi утверждённого дня (src/data/utverzhdeno/iskusstvo/ММ-ДД.json). Карточки — Третьяковская галерея
(API my.tretyakov.ru, адаптер scripts/fondy/tretyakov.py): название, дата, материал и техника, размер, инвентарный номер,
годы жизни автора. В ленту идёт только работа одного этого автора, в общественном достоянии (умер больше 70 лет назад,
ГК РФ ст. 1281), с картинкой музея; сначала живопись, эскизы и наброски — добором. Повтор кадра дня (pHash, Хэмминг ≤ 8,
как kadry-dnya.py) и повтор названия не берутся. Лента идёт слева направо по году; уже стоящие кадры остаются.
Подпись, источник и права — дословно из карточки музея; Википедия и Викисклад не запрашиваются (Р90).

  python3 scripts/lenta-iskusstvo.py ММ-ДД [--skolko 15] [--kartochka Ф.yaml] [--vyvod Ф.yaml] [--img ПАПКА]
    без --vyvod — сухой прогон: что добрал бы; с --vyvod — качает кадры (не шире 1600) в --img и пишет карточку
    с лентой в --vyvod (может совпадать с --kartochka). Замок «лента не пуста» — src/lib/dni-iskusstvo.mjs.
Откат — удалить файл; замок без сборщика остаётся (пустая лента — красная сборка).
"""
import argparse
import datetime
import io
import json
import re
import sys
from pathlib import Path

import imagehash
import yaml
from PIL import Image

KOREN = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KOREN / 'scripts' / 'fondy'))
import tretyakov  # noqa: E402

ZHIVOPIS = re.compile(r'масло|темпера', re.I)
NABROSOK = re.compile(r'эскиз|набросок|наброск|этюд|вариант|повторение|рисунок', re.I)
SHIRINA = 1600
NET = 'net'  # «значения нет» — как src/lib/forma-dnya.mjs
SVYATOE = re.compile(r'\b(икона|образ|крест|складень|антиминс|плащаница|потир|мощ)', re.I)  # как kadry-dnya.py, п. 29
HRANITEL = 'Государственная Третьяковская галерея'


def kartochki_avtora(geroi):
    """Все карточки поиска по фамилии, где автор один и это geroi («Борис Кустодиев»)."""
    familiya = geroi.split()[-1]
    vse, stranica = [], 1
    while True:
        r = tretyakov._set.get(tretyakov._s, f'{tretyakov.BAZA}/api/v1/gallery/get/',
                               params={'search[q]': familiya, 'pageNum': stranica, 'pageSize': 100, 'lang': 'ru'}).json()['data']
        vse += r.get('items') or []
        if stranica >= int(r.get('pageCount') or 1):
            break
        stranica += 1
    return [i for i in vse if len(i.get('author') or []) == 1 and i['author'][0].get('nameRaw') == geroi and i.get('pictureBig')]


def god(s):
    m = re.search(r'(1[0-9]\d\d)', str(s or ''))
    return int(m.group(1)) if m else 9999


def nazvanie(s):
    return re.sub(r'[^а-яё0-9]', '', str(s).lower().replace('ё', 'е'))


def fajl_public(src):
    return KOREN / 'public' / src.lstrip('/')


def kadry_dnya(d):
    """Все src картинок карточки (обложка, зум, кадры фактов, лента) и все тексты с названиями работ."""
    src, teksty = set(), []

    def obhod(x):
        if isinstance(x, dict):
            if isinstance(x.get('src'), str) and re.search(r'\.(jpe?g|png|webp)$', x['src'], re.I):
                src.add(x['src'])
            for v in x.values():
                obhod(v)
        elif isinstance(x, list):
            for v in x:
                obhod(v)
        elif isinstance(x, str):
            teksty.append(x)
    obhod(d)
    return src, ' '.join(teksty)


def hash_fajla(p):
    try:
        return imagehash.phash(Image.open(p).convert('RGB'))
    except (OSError, ValueError):
        return None


def zapis_lenty(put, figures):
    """Меняет в карточке только список figures — остальной текст файла байт в байт."""
    tekst = put.read_text(encoding='utf-8')
    blok = yaml.safe_dump({'figures': figures}, allow_unicode=True, sort_keys=False, width=10000)
    novyy, n = re.subn(r'^figures:.*?(?=^[a-z_]+:)', lambda _: blok, tekst, count=1, flags=re.M | re.S)
    if not n:
        novyy = tekst.rstrip('\n') + '\n' + blok
    return novyy


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('den')
    ap.add_argument('--skolko', type=int, default=15, help='длина ленты вместе с уже стоящими кадрами')
    ap.add_argument('--kartochka')
    ap.add_argument('--vyvod')
    ap.add_argument('--img', default=str(KOREN / 'public/muzei/iskusstvo/img'))
    a = ap.parse_args()
    kartochka = Path(a.kartochka or KOREN / f'src/content/dni-shablon/iskusstvo/{a.den}.yaml')
    d = yaml.safe_load(kartochka.read_text(encoding='utf-8'))
    geroi = json.loads((KOREN / f'src/data/utverzhdeno/iskusstvo/{a.den}.json').read_text(encoding='utf-8'))['tema']['geroi']
    lenta = list(d.get('figures') or [])
    src_dnya, tekst_dnya = kadry_dnya(d)
    nazv_dnya = nazvanie(tekst_dnya)
    hashi = [h for h in (hash_fajla(fajl_public(s)) for s in src_dnya) if h is not None]
    istochniki = {f.get('data_source') for f in lenta}
    rubezh = datetime.date.today().year - 71

    kandidaty = []
    for i in kartochki_avtora(geroi):
        url = f'{tretyakov.BAZA}/app/masterpiece/{i["id"]}'
        if url in istochniki or len(nazvanie(i['name'])) > 3 and nazvanie(i['name']) in nazv_dnya:
            continue
        k = tretyakov.kartochka(i['id'])
        gody = re.findall(r'\d{4}', (k.get('author') or [{}])[0].get('years') or '')
        if len(gody) < 2 or int(gody[1]) > rubezh:
            continue
        tehnika = ', '.join(x['name'] for x in (k.get('material') or []) + (k.get('technique') or []))
        kandidaty.append({'id': i['id'], 'url': url, 'k': k, 'smert': int(gody[1]), 'tehnika': tehnika,
                          'zhivopis': bool(ZHIVOPIS.search(tehnika)) and not NABROSOK.search(i['name'])})
    # Живопись вперёд, внутри — по году; одно название — один кадр.
    kandidaty.sort(key=lambda c: (not c['zhivopis'], god(c['k'].get('creat'))))
    vidano, nado = set(), max(a.skolko - len(lenta), 0)
    vybor = []
    for c in kandidaty:
        if nazvanie(c['k']['name']) not in vidano:
            vidano.add(nazvanie(c['k']['name']))
            vybor.append(c)
    print(f'{a.den}: {geroi} — карточек музея {len(kandidaty)}, в ленте {len(lenta)}, добрать {nado}', file=sys.stderr)

    novye = []
    for c in vybor:
        if len(novye) >= nado:
            break
        k, imya = c['k'], c['k']['name'].strip()
        datirovka = str(k.get('creat') or '').strip()
        razmer = k.get('size') or {}
        razmer = f'{razmer["height"]} × {razmer["width"]} см' if razmer.get('height') and razmer.get('width') else ''
        prava = f'общественное достояние (автор умер в {c["smert"]} году)'
        src = f'/muzei/iskusstvo/img/{a.den}-lenta-{c["id"]}.jpg'
        kadr = {'src': src, 'alt': f'«{imya}» — {geroi}, {datirovka}'.rstrip(', '),
                'data_source': c['url'], 'license': prava,
                'podpis': '. '.join(x for x in [f'{geroi}, «{imya}», {datirovka}'.rstrip(', '), c['tehnika'].capitalize(), razmer,
                                                f'{HRANITEL}, {k.get("invnum", "").replace("Инв.", "инв. ")}'.rstrip(', ')] if x) + '.',
                'credit': f'{geroi}. «{imya}», {datirovka}. Хранится: {HRANITEL}. Права: {prava}.'}
        # Паспорт кадра (пп. 20, 21, 23, 28, 29 src/lib/standart-dnya.mjs) — как у стоящих кадров 01-01.
        nomer = re.sub(r'^Инв\.\s*', '', str(k.get('invnum') or '')).strip() or NET
        kadr.update(vid='kartina',
                    prava={'avtor': geroi, 'god_sozdaniya': datirovka or NET, 'god_smerti_avtora': c['smert'], 'god_reabilitacii': NET,
                           'anonim': False, 'sdelano_mashinoj': False, 'otkuda': f'Третьяковская галерея · «{imya}» ({nomer})',
                           'baza': 'tretyakov', 'ssylka': c['url']},
                    nomer_predmeta=nomer, nomer_snimka=NET, hranitel=HRANITEL,
                    podpis_chto=f'«{imya}»', podpis_gde=HRANITEL, podpis_kogda=datirovka or NET,
                    podlinnik={'gde': HRANITEL, 'otkuda': c['url']}, svyashchennoe=bool(SVYATOE.search(imya)), glavnoe_na_kartinke=NET)
        if not a.vyvod:
            print(f'  добрал бы: {kadr["podpis"]}  {c["url"]}')
            novye.append(kadr)
            continue
        r = tretyakov._set.get(tretyakov._s, k['pictureBig'][0] if k.get('pictureBig') else None)
        img = Image.open(io.BytesIO(r.content)).convert('RGB')
        h = imagehash.phash(img)
        if any(h - x <= 8 for x in hashi):
            print(f'  повтор кадра дня по pHash — пропуск: {imya}', file=sys.stderr)
            continue
        if img.width > SHIRINA:
            img = img.resize((SHIRINA, round(img.height * SHIRINA / img.width)), Image.LANCZOS)
        Path(a.img).mkdir(parents=True, exist_ok=True)
        img.save(Path(a.img) / Path(src).name, 'JPEG', quality=85, optimize=True)
        hashi.append(h)
        kadr.update(width=img.width, height=img.height)
        novye.append(kadr)
        print(f'  + {kadr["podpis"]}', file=sys.stderr)

    lenta = sorted(lenta + novye, key=lambda f: god(f.get('podpis')))
    net = [f['src'] for f in lenta if not (f.get('license') and f.get('data_source'))]
    if net:
        sys.exit(f'✗ кадры без лицензии или источника: {net}')
    if not lenta:
        sys.exit(f'✗ {a.den}: лента пуста — у музея нет карточек {geroi} в общественном достоянии')
    print(f'{a.den}: лента {len(lenta)} кадров (новых {len(novye)})', file=sys.stderr)
    if a.vyvod:
        Path(a.vyvod).write_text(zapis_lenty(kartochka, lenta), encoding='utf-8')


if __name__ == '__main__':
    main()
