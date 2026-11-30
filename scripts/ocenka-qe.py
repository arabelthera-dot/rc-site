# Оценка качества машинного перевода без эталона (отклонение 5 аудита стандартов 30.11, Р937): модель читает русскую строку
# и перевод и ставит балл — чем ниже, тем хуже перевод. Обратный перевод (perevod-obratno.py) делает тот же NLLB и своих ошибок
# не видит; здесь судит другая модель. Только подсказка: худшие строки — в вывод, код выхода 0 (Р627).
# Модель по умолчанию — Unbabel/wmt20-comet-qe-da (COMET-QE, Apache-2.0, без ключа). CometKiwi (Unbabel/wmt22-cometkiwi-da)
# лучше, но закрыт на Hugging Face (gated, CC BY-NC-SA): есть ключ HF_TOKEN с допуском — --model Unbabel/wmt22-cometkiwi-da.
# Балл wmt20-comet-qe-da не ограничен 0..1 (около 0 — сомнительно, ниже 0 — плохо); у CometKiwi — 0..1.
# Как в мире: COMET — https://unbabel.github.io/COMET/html/index.html , CometKiwi — https://huggingface.co/Unbabel/wmt22-cometkiwi-da ,
# QE в WMT — https://www2.statmt.org/wmt23/quality-estimation-task.html .
# Нужно: pip install unbabel-comet (torch на процессоре). Запуск:
#   python3 scripts/ocenka-qe.py src/data/perevod/de/iskusstvo-01-02.json [--hudshih 15] [--model …] [--json vyvod.json]
import argparse
import json
import os
import re
import sys

p = argparse.ArgumentParser()
p.add_argument('fayly', nargs='+')
p.add_argument('--model', default='Unbabel/wmt20-comet-qe-da')
p.add_argument('--hudshih', type=int, default=15)
p.add_argument('--json')
a = p.parse_args()

# строки без слов (номера, адреса, ключи) модель оценивает бессмысленно — не берём
SLOVO = re.compile(r'[A-Za-zА-Яа-яЁё؀-ۿऀ-෿฀-๿က-႟ሀ-፿ក-៿぀-ヿ一-鿿가-힯]{3}')


def stroki(put):
    papka, imya = os.path.split(put)
    kod = os.path.basename(papka)
    ru = json.load(open(os.path.join(os.path.dirname(papka), 'ru', imya)))['ru']
    tr = json.load(open(put))[kod]
    return kod, [(k, ru[k], t) for k, t in tr.items() if k in ru and t and SLOVO.search(ru[k]) and ru[k] != t]


from comet import download_model, load_from_checkpoint  # noqa: E402

model = load_from_checkpoint(download_model(a.model))
itog = {}
for f in a.fayly:
    kod, ss = stroki(f)
    out = model.predict([{'src': s, 'mt': t} for _, s, t in ss], batch_size=16, gpus=0, progress_bar=False)
    bally = sorted(zip(out.scores, ss))
    sred = sum(out.scores) / max(len(out.scores), 1)
    print(f'{f} {kod}: строк {len(ss)}, средний балл {sred:.3f} ({a.model})')
    for b, (k, s, t) in bally[:a.hudshih]:
        print(f'  {b:.3f} {k}\n    ru: {s[:160]}\n    {kod}: {t[:160]}')
    itog[f] = {'model': a.model, 'sredniy': sred, 'hudshie': [{'ball': b, 'klyuch': k, 'ru': s, kod: t} for b, (k, s, t) in bally[:a.hudshih]]}
if a.json:
    json.dump(itog, open(a.json, 'w'), ensure_ascii=False, indent=1)
sys.exit(0)
