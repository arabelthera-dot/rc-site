# Обратный перевод на русский для проверки (п.168): строки перевода дня X→ru тем же NLLB-200 (scripts/perevod-nllb.py, напрямую,
# без промежуточного английского) сверяются с русским подлинником. Только подсказка: пишет таблицу подозрительных строк (потеряно число, мало общих
# слов) в stdout — perevod.yml кладёт её в сводку прогона; ничего не останавливает и ничего не меняет в файлах.
# Как в мире: обратный перевод (back-translation) — обычная сверка машинного перевода; переводчик — https://github.com/facebookresearch/fairseq/tree/nllb ,
# похожая сверка с подлинником — BLEU/chrF в https://github.com/mjpost/sacrebleu .
# Руками: python3 scripts/perevod-obratno.py src/data/perevod/<код>/<музей>-<ММ-ДД>.json …  (папка на язык; русский — из perevod/ru/)   OBRATNO_N=40 — строк на язык (0 — все).
import json, os, re, sys
from difflib import SequenceMatcher
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib
nllb = importlib.import_module('perevod-nllb')  # имя с дефисом — через importlib; модель грузится здесь один раз

N = int(os.environ.get('OBRATNO_N', '40'))
CHISLO = re.compile(r'\d+')
SLOVO = re.compile(r'[а-яёa-z]{4,}')


def shozhest(a, b):
    """Доля общих основ слов (первые 5 букв) — грубо, но одинаково для всех языков."""
    osn = lambda s: [w[:5] for w in SLOVO.findall(s.lower())]
    return SequenceMatcher(None, osn(a), osn(b)).ratio()


fayly = [f for f in sys.argv[1:] if f.endswith('.json') and os.path.exists(f)]
if not fayly:
    print('Обратный перевод: файлов перевода нет.')
    sys.exit(0)
dannye = {f: json.load(open(f, encoding='utf-8')) for f in fayly}
for f, d in dannye.items():
    if 'ru' not in d:  # файл языка: русский подлинник — в соседней папке ru/ (src/lib/perevod-papki.mjs)
        ru = os.path.join(os.path.dirname(os.path.dirname(f)), 'ru', os.path.basename(f))
        d['ru'] = json.load(open(ru, encoding='utf-8')).get('ru', {}) if os.path.exists(ru) else {}
kody = sorted({k for d in dannye.values() for k in d if not k.startswith('_') and k != 'ru'})
print('### Обратный перевод на русский (подсказка, ничего не останавливает)\n')
for f, d in dannye.items():
    for kod in kody:
        stroki = [(k, t) for k, t in (d.get(kod) or {}).items() if k in d['ru']]
        stroki = stroki[:N] if N else stroki
        hudshie = []
        nazad_vse = nllb.perevesti([t for _, t in stroki], kod.split('-')[0], 'ru') if stroki else []
        for (k, t), nazad in zip(stroki, nazad_vse):
            ru = d['ru'][k]
            poteryano = set(CHISLO.findall(ru)) - set(CHISLO.findall(t))
            s = shozhest(ru, nazad)
            if poteryano or s < 0.35:
                hudshie.append((s, k, ru, nazad, poteryano))
        print(f'- {os.path.basename(f)} {kod}: проверено {len(stroki)}, подозрительных {len(hudshie)}')
        for s, k, ru, nazad, poteryano in sorted(hudshie)[:10]:
            chisla = f" потеряны числа {', '.join(sorted(poteryano))};" if poteryano else ''
            print(f'  - `{k}` сходство {s:.2f};{chisla} было: «{ru[:120]}» → назад: «{nazad[:120]}»')
