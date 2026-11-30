#!/usr/bin/env python3
# Раскраска картины дня (Р909, перечень п.19): контуры и 8 главных цветов машина берёт из самого скана картины.
# Вход — уже имеющееся поле дня: zum.src (большой скан), нет зума — oblozhka.src. Своего поля в карточке нет, руками не правится.
# Выход — public/muzei/<музей>/raskraska/ММ-ДД.png (карта областей: номер области = R + 256·G) и ММ-ДД.json
# (палитра из 8 цветов картины, цвет каждой области, точка для номера, sha256 скана). Игра в браузере — src/lib/raskraska.mjs.
# Образец: Google Arts & Culture «Art Coloring Book» (https://artsandculture.google.com/experiment/art-coloring-book/1QGsh6vSfAQBgQ),
# приём «paint by number» — k-средние в Lab + слияние мелких областей (OpenCV: https://docs.opencv.org/4.x/d1/d5c/tutorial_py_kmeans_opencv.html).
#
#   python3 scripts/raskraska.py                 # собрать все дни музея (по умолчанию iskusstvo), где скан новее выхода
#   python3 scripts/raskraska.py --den 01-02     # один день
#   python3 scripts/raskraska.py --proverka      # сторож: у каждого дня с картиной выход есть и собран из нынешнего скана (без OpenCV)
import argparse, hashlib, json, os, re, sys

VERSIYA = 1          # меняется алгоритм — растёт номер, сторож требует пересборки
SHIRINA = 640        # ширина раскраски, px
CVETOV = 8           # главных цветов картины
MIN_DOLYA = 1 / 1400 # область меньше этой доли холста сливается с соседкой: детский палец, телефон
MAX_OBLASTEY = 320
CHROMA = 3.5        # во сколько раз цветность (a, b) важнее светлоты при выборе 8 цветов


def kartina(den):
    """Скан картины дня из полей карточки: zum.src, иначе oblozhka.src."""
    for pole in ('zum', 'oblozhka'):
        s = (den.get(pole) or {}).get('src')
        if s:
            return s
    return None


def karta_dnya(put):
    import yaml
    with open(put, encoding='utf-8') as f:
        return yaml.safe_load(f)


def sha(put):
    h = hashlib.sha256()
    with open(put, 'rb') as f:
        for kus in iter(lambda: f.read(1 << 20), b''):
            h.update(kus)
    return h.hexdigest()


def sobrat(skan, vyhod_png):
    import cv2
    import numpy as np
    img = cv2.imread(skan, cv2.IMREAD_COLOR)
    if img is None:
        raise SystemExit(f'не читается скан: {skan}')
    h0, w0 = img.shape[:2]
    w, h = SHIRINA, max(1, round(SHIRINA * h0 / w0))
    img = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)
    # 1. сгладить мазки и фактуру холста, сохранив границы предметов
    gl = cv2.pyrMeanShiftFiltering(img, 8, 20)
    gl = cv2.bilateralFilter(gl, 9, 40, 9)
    # 2. 8 главных цветов — k-средние в Lab (ближе к глазу, чем RGB); зерно фиксировано — один скан, одна раскраска
    lab = cv2.cvtColor(gl, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    ves = np.array([1, CHROMA, CHROMA], np.float32)  # цвет (a, b) весит больше светлоты
    # сначала 16 оттенков, из них 8 — самые непохожие друг на друга с поправкой на площадь: так в палитру
    # попадают и фон, и маленькие яркие пятна (красный платок, золотой купол), а не 8 оттенков серого неба
    cv2.setRNGSeed(19)
    _, m16, c16 = cv2.kmeans(lab * ves, 16, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.5), 4, cv2.KMEANS_PP_CENTERS)
    c16 = c16 / ves
    dolya = np.bincount(m16.ravel(), minlength=16) / len(lab)
    vzyato = [int(np.argmax(dolya))]
    while len(vzyato) < CVETOV:
        d = np.min(np.linalg.norm((c16[:, None, :] - c16[None, vzyato, :]) * ves, axis=2), axis=1)
        vzyato.append(int(np.argmax(d * dolya ** 0.25)))
    centry = c16[vzyato]
    metki = np.argmin(np.linalg.norm((lab[:, None, :] - centry[None]) * ves, axis=2), axis=1).reshape(h, w).astype(np.uint8)
    # палитра по убыванию площади: цвет №1 — самый большой на картине
    poryadok = np.argsort(-np.bincount(metki.ravel(), minlength=CVETOV))
    pere = np.zeros(CVETOV, np.uint8); pere[poryadok] = np.arange(CVETOV)
    metki = pere[metki]
    # цвет в палитре — медиана настоящих (не сглаженных) пикселей картины этого цвета
    sv = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).reshape(-1, 3)
    centry = np.array([np.median(sv[metki.ravel() == c], axis=0) for c in range(CVETOV)], np.float32)
    # 3. убрать «соль»: медиана по меткам
    metki = cv2.medianBlur(metki, 5)
    # 4. мелкие области — в ближайшую крупную (несколько проходов, пока не останутся только крупные)
    min_pl = max(30, int(w * h * MIN_DOLYA))
    for _ in range(8):
        oblasti, mel = razmetit(metki, np, cv2)
        pl = np.bincount(oblasti.ravel())
        malye = pl < min_pl
        if len(pl) - 1 - malye[1:].sum() > MAX_OBLASTEY:
            min_pl = int(min_pl * 1.4)
        if not malye[1:].any():
            break
        dyra = malye[oblasti]
        if dyra.all():
            break
        # ближайший пиксель крупной области — по расстоянию (distanceTransform с метками)
        znak = np.where(dyra, 255, 0).astype(np.uint8)
        _, idx = cv2.distanceTransformWithLabels(znak, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        tochki = np.argwhere(~dyra)
        tsvet_po_idx = np.zeros(len(tochki) + 1, np.uint8)
        tsvet_po_idx[1:] = metki[tochki[:, 0], tochki[:, 1]]
        metki = np.where(dyra, tsvet_po_idx[idx], metki).astype(np.uint8)
    oblasti, _ = razmetit(metki, np, cv2)
    n = int(oblasti.max())
    cvet_oblasti = np.zeros(n + 1, np.int32)
    cvet_oblasti[oblasti.ravel()] = metki.ravel()
    # 5. точка для номера — самое «глубокое» место области (дальше всех от её границы), и запас места вокруг
    metka = [None] * (n + 1)
    vnutri = np.zeros((h, w), np.uint8)  # пиксель внутри области: все 4 соседа той же области, край холста — граница
    o = oblasti
    vnutri[1:-1, 1:-1] = (o[1:-1, 1:-1] == o[:-2, 1:-1]) & (o[1:-1, 1:-1] == o[2:, 1:-1]) & (o[1:-1, 1:-1] == o[1:-1, :-2]) & (o[1:-1, 1:-1] == o[1:-1, 2:])
    rast = cv2.distanceTransform(vnutri, cv2.DIST_L2, 5)
    plosk = oblasti.ravel(); rplosk = rast.ravel()
    luch = np.full(n + 1, -1.0); gde = np.zeros(n + 1, np.int64)
    por = np.lexsort((rplosk, plosk))  # внутри каждой области — по возрастанию расстояния; последний — максимум
    konec = np.r_[np.nonzero(np.diff(plosk[por]))[0], len(por) - 1]
    for k in konec:
        i = por[k]; luch[plosk[i]] = rplosk[i]; gde[plosk[i]] = i
    for k in range(1, n + 1):
        if luch[k] >= 7:
            y, x = divmod(int(gde[k]), w)
            metka[k] = [x, y]
    # карта областей: R = номер & 255, G = номер >> 8 (номер 0 не бывает)
    karta = np.zeros((h, w, 3), np.uint8)
    karta[..., 2] = (oblasti & 255).astype(np.uint8)
    karta[..., 1] = (oblasti >> 8).astype(np.uint8)
    os.makedirs(os.path.dirname(vyhod_png), exist_ok=True)
    cv2.imwrite(vyhod_png, karta, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    rgb = cv2.cvtColor(np.clip(centry, 0, 255).astype(np.uint8).reshape(1, -1, 3), cv2.COLOR_LAB2RGB).reshape(-1, 3)
    palitra = ['#%02x%02x%02x' % tuple(int(c) for c in t) for t in rgb]
    return {'w': w, 'h': h, 'palitra': palitra, 'cveta': [int(c) for c in cvet_oblasti[1:]], 'metki': metka[1:]}


def razmetit(metki, np, cv2):
    """Связные области одного цвета → один массив номеров 1..N."""
    oblasti = np.zeros(metki.shape, np.int32); n = 0
    for c in range(CVETOV):
        k, lab = cv2.connectedComponents((metki == c).astype(np.uint8), connectivity=4)
        if k > 1:
            m = lab > 0
            oblasti[m] = lab[m] + n
            n += k - 1
    return oblasti, n


def dni(muzei, den=None):
    papka = f'src/content/dni-shablon/{muzei}'
    for f in sorted(os.listdir(papka)):
        if re.fullmatch(r'\d\d-\d\d\.yaml', f) and (den is None or f == f'{den}.yaml'):
            yield f[:5], karta_dnya(f'{papka}/{f}')


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--muzei', default='iskusstvo')
    a.add_argument('--den')
    a.add_argument('--proverka', action='store_true')
    a.add_argument('--zanovo', action='store_true', help='пересобрать, даже если скан не менялся')
    o = a.parse_args()
    vyhod = f'public/muzei/{o.muzei}/raskraska'
    brak, gotovo, vsego = [], 0, 0
    for klyuch, den in dni(o.muzei, o.den):
        src = kartina(den)
        if not src:
            continue
        vsego += 1
        skan = 'public' + src
        pj, pp = f'{vyhod}/{klyuch}.json', f'{vyhod}/{klyuch}.png'
        if not os.path.exists(skan):
            brak.append(f'{klyuch}: нет скана {skan}'); continue
        s = sha(skan)
        bylo = json.load(open(pj, encoding='utf-8')) if os.path.exists(pj) else {}
        svezhiy = bylo.get('sha') == s and bylo.get('versiya') == VERSIYA and bylo.get('skan') == src and os.path.exists(pp)
        if o.proverka:
            if svezhiy: gotovo += 1
            else: brak.append(f'{klyuch}: раскраска не собрана из нынешнего скана {src} — python3 scripts/raskraska.py --den {klyuch}')
            continue
        if svezhiy and not o.zanovo:
            gotovo += 1; print(f'{klyuch}: свежая, пропуск'); continue
        r = sobrat(skan, pp)
        r = {'versiya': VERSIYA, 'skan': src, 'sha': s, **r}
        with open(pj, 'w', encoding='utf-8') as f:
            json.dump(r, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
        gotovo += 1
        print(f"{klyuch}: {len(r['cveta'])} областей, номеров {sum(1 for m in r['metki'] if m)}, палитра {' '.join(r['palitra'])}, png {os.path.getsize(pp) // 1024} КБ")
    print(f'раскраска {o.muzei}: {gotovo} из {vsego} дней с картиной')
    for b in brak:
        print('  ✗', b)
    sys.exit(1 if brak else 0)


if __name__ == '__main__':
    main()
