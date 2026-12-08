# Машинный перевод строк дня — NLLB-200 (Р885: бесплатно, лучшего качества; Р603, Р686 п.8): модель Meta на 200 языков,
# ru→X напрямую, без промежуточного английского. Модель — OpenNMT/nllb-200-3.3B-ct2-int8 (самая крупная NLLB-200, сжата в int8
# для CTranslate2 — бегает на обычном процессоре), качается с Hugging Face сама и лежит в кэше. Другая модель — переменная NLLB_MODEL.
# Как в мире: https://github.com/facebookresearch/fairseq/tree/nllb ; запуск — https://opennmt.net/CTranslate2/guides/transformers.html#nllb
# Зовёт scripts/perevod-dnya.mjs: stdin {"zadachi": [{"code", "teksty": [...], "s"?}]} → stdout {"<code>": [...]} в том же порядке;
# "s" — язык подлинника (по умолчанию ru), code — основной подтег языка сайта (zh, не zh-Hans). scripts/perevod-obratno.py
# берёт perevesti() отсюда (import), модель грузится один раз.
import fcntl, faulthandler, json, os, re, sys, threading, time
import ctranslate2, tokenizers
from huggingface_hub import snapshot_download

# коды src/data/yazyki.json → коды FLORES-200 модели (https://github.com/facebookresearch/flores/blob/main/flores200/README.md)
KODY = {
    'ru': 'rus_Cyrl', 'en': 'eng_Latn', 'zh': 'zho_Hans', 'es': 'spa_Latn', 'ar': 'arb_Arab', 'fr': 'fra_Latn', 'de': 'deu_Latn',
    'pt': 'por_Latn', 'hi': 'hin_Deva', 'he': 'heb_Hebr', 'fa': 'pes_Arab', 'bn': 'ben_Beng', 'ur': 'urd_Arab', 'id': 'ind_Latn',
    'ja': 'jpn_Jpan', 'ko': 'kor_Hang', 'vi': 'vie_Latn', 'tr': 'tur_Latn', 'it': 'ita_Latn', 'pl': 'pol_Latn', 'uk': 'ukr_Cyrl',
    'nl': 'nld_Latn', 'th': 'tha_Thai', 'ta': 'tam_Taml', 'te': 'tel_Telu', 'mr': 'mar_Deva', 'gu': 'guj_Gujr', 'kn': 'kan_Knda',
    'pa': 'pan_Guru', 'sw': 'swh_Latn', 'ms': 'zsm_Latn', 'uz': 'uzn_Latn', 'az': 'azj_Latn', 'kk': 'kaz_Cyrl', 'my': 'mya_Mymr',
    'am': 'amh_Ethi', 'ro': 'ron_Latn', 'ha': 'hau_Latn', 'ps': 'pbt_Arab', 'km': 'khm_Khmr',
}
# модель учили на предложениях: длинный абзац режется по концам предложений и собирается обратно через пробел
KONEC = re.compile(r'(?<=[.!?…])(?<!\b[A-ZА-ЯЁ]\.)\s+(?=[«"„(\[—A-ZА-ЯЁ])')  # «В. Г. Перова» — не конец
# «ёлочек», „лапок“ и тире нет в словаре модели (<unk> — знак пропадает): в модель идут " и -, тире в переводе возвращается
KAVYCHKI = str.maketrans({'«': '"', '»': '"', '„': '"', '“': '"', '”': '"', '—': '-', '–': '-'})
KONEC_ZNAK = re.compile(r'[.!?…:;]\s*$')


def pochistit(ru, t):
    # NLLB дописывает точку там, где её не было («Читать» → «Read it .»), и ставит пробел перед знаком — убрать
    t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r'\s+([.,%)])', r'\1', t)
    t = t.replace(' - ', ' — ')
    t = re.sub(r"(\w) '(s|re|ll|ve|d|m|t)\b", r"\1'\2", t)  # «It 's» → «It's»
    if not KONEC_ZNAK.search(ru):
        t = re.sub(r'\s*[.。।۔።]$', '', t)
    return t

# Сторож (Р1032 п.7): NLLB, бывает, виснет после загрузки модели — прогон 47043043298 сняли только по таймауту задания через
# 150 мин. Каждый готовый кусок перевода — пульс; нет пульса NLLB_STOROZH секунд (5 мин) — стек всех потоков в stderr и
# выход с кодом 75 (EX_TEMPFAIL), вызывающий (scripts/nllb.mjs) пускает перевод заново один раз. Сторож — отдельный поток:
# CTranslate2 на время перевода отпускает GIL, и сторож просыпается и при зависшем переводе. Как в мире — пульс и сторож systemd
# (WatchdogSec, https://www.freedesktop.org/software/systemd/man/latest/sd_notify.html#WATCHDOG=1).
STOROZH = int(os.environ.get('NLLB_STOROZH', '300'))
PACHKA = int(os.environ.get('NLLB_PACHKA', '1024'))  # токенов в пачке translate_iterable, см. ниже
SBOY = 75
pulsy = {'t': None, 'kuskov': 0, 'skazano': 0.0}


def puls():
    pulsy['t'] = time.monotonic()
    pulsy['kuskov'] += 1
    if pulsy['t'] - pulsy['skazano'] >= 60:  # раз в минуту — строка в журнал, видно, что перевод идёт
        pulsy['skazano'] = pulsy['t']
        print(f"perevod: готово кусков {pulsy['kuskov']}", file=sys.stderr, flush=True)


def storozh():
    while True:
        time.sleep(5)
        if pulsy['t'] is not None and time.monotonic() - pulsy['t'] > STOROZH:
            print(f"perevod: сторож — нет вывода {STOROZH} с (готово кусков {pulsy['kuskov']}), перевод снят, стек:", file=sys.stderr, flush=True)
            faulthandler.dump_traceback(file=sys.stderr, all_threads=True)
            os._exit(SBOY)


# Замок на машину (Р1027): две модели 3.3B разом не влезают в память — 05.12 два помощника пустили perevod-dnya (01-10 и
# 01-11), первого снял SIGKILL. Перед загрузкой модели — flock на /tmp/rc-nllb.lock (NLLB_ZAMOK): второй ждёт, пока первый
# выйдет; замок держится до конца процесса и снимается ядром сам, даже при падении. Сторож заведён после замка — ожидание
# не считается зависанием. Как в мире — flock(1)/flock(2): https://man7.org/linux/man-pages/man1/flock.1.html
zamok = open(os.environ.get('NLLB_ZAMOK', '/tmp/rc-nllb.lock'), 'a')
try:
    fcntl.flock(zamok, fcntl.LOCK_EX | fcntl.LOCK_NB)
except BlockingIOError:
    print(f'perevod: жду замок NLLB ({zamok.name}) — модель занята другим переводом', file=sys.stderr, flush=True)
    nachalo = time.monotonic()
    fcntl.flock(zamok, fcntl.LOCK_EX)
    print(f'perevod: замок NLLB взят, ждал {time.monotonic() - nachalo:.0f} с', file=sys.stderr, flush=True)

papka = snapshot_download(os.environ.get('NLLB_MODEL', 'OpenNMT/nllb-200-3.3B-ct2-int8'))
tok = tokenizers.Tokenizer.from_file(os.path.join(papka, 'tokenizer.json'))
if __name__ == '__main__':  # сторож — только у запуска из Node; perevod-obratno.py импортирует без него
    pulsy['t'] = time.monotonic()
    threading.Thread(target=storozh, daemon=True).start()
# Видеокарта — если есть (Р1125 п.3, 08.12.2026): свой сервер — 8 общих ядер, соседние задачи держат нагрузку 5–6;
# замер 96 кусков ru→fr — 229 с при inter_threads=1/intra_threads=8, при 2/4 — дольше 350 с, то есть настройкой потоков
# сервер не ускорить, весь перевод на нём — ~5 ч на 2 карточки против ~80 мин в облаке. Перенос перевода целиком к себе —
# исполнитель perevod с видеокартой: тогда модель идёт на CUDA сама, без правки perevod.yml. NLLB_DEVICE=cpu|cuda —
# принудительно. Как в мире — https://opennmt.net/CTranslate2/quantization.html (int8_float16 на GPU) и
# get_cuda_device_count (https://opennmt.net/CTranslate2/python/ctranslate2.get_cuda_device_count.html).
# Без видеокарты — всё как было. Откат — device='cpu', compute_type='int8'.
DEVICE = os.environ.get('NLLB_DEVICE') or ('cuda' if ctranslate2.get_cuda_device_count() > 0 else 'cpu')
print(f'perevod: NLLB на {DEVICE}', file=sys.stderr, flush=True)
model = ctranslate2.Translator(papka, device=DEVICE, compute_type='int8_float16' if DEVICE == 'cuda' else 'int8',
                               inter_threads=1, intra_threads=os.cpu_count() or 4)


def perevesti(teksty, s, t):
    kuski, gde = [], []
    for i, tekst in enumerate(teksty):
        for k in KONEC.split(tekst.strip().translate(KAVYCHKI)):
            gde.append(i); kuski.append(k)
    # Одинаковый кусок — в модель один раз (О2, 07.12.2026): подписи «Госкаталог…», лицензии, названия источников
    # повторяются в карточке и между карточками прогона — 17–19% кусков (izobreteniya 01-01+01-02: 935 → 759,
    # 01-03+01-04: 943 → 780), а переводились каждый заново. Как в мире — повтор сегмента переводится один раз
    # (https://docs.weblate.org/en/latest/admin/memory.html). Откат — edinye = kuski.
    edinye = list(dict.fromkeys(kuski))
    src = [[KODY[s]] + tok.encode(k, add_special_tokens=False).tokens + ['</s>'] for k in edinye]
    # translate_iterable — пачками по ~1024 токена, а не весь день разом: одним translate_batch на 400 кусков 3.3B съедает
    # больше 9 ГБ и падает по памяти (OOM на пробе 01-02, 29.11.2026); у раннера GitHub памяти 7–16 ГБ.
    # 1024 вместо 256 (Р1125 п.4, 07.12.2026): замер на своём сервере, 64 куска ru→en — 113 с против 205–215 с, 62 из 64
    # дословно те же, пик памяти 5,3 ГБ. Как в мире — https://opennmt.net/CTranslate2/performance.html (пачка больше —
    # быстрее на CPU). Откат — вернуть 256.
    # На облачном раннере GitHub (4 ядра) пачка 1024 идёт 4–5 мин, а пульс — раз в пачку: сторож (300 с) снимал живой
    # перевод (08.12, прогон 47973414272: ru→mr и ru→fr «готово кусков 0» дважды, ru→pl после 470 кусков — карточки
    # вечно в долге, 10–36 мин впустую). Поэтому размер пачки — NLLB_PACHKA, облачным группам perevod.yml ставит 256.
    out = model.translate_iterable(src, target_prefix=[[KODY[t]]] * len(src), max_batch_size=PACHKA, batch_type='tokens',
                                   beam_size=4, max_decoding_length=256, repetition_penalty=1.1)
    perevody = {}
    for k, r in zip(edinye, out):
        ids = [tok.token_to_id(x) for x in r.hypotheses[0][1:]]
        perevody[k] = tok.decode(ids, skip_special_tokens=True)
        puls()
    gotovo = [[] for _ in teksty]
    for i, k in zip(gde, kuski):
        gotovo[i].append(perevody[k])
    return [pochistit(ru, ' '.join(g)) for ru, g in zip(teksty, gotovo)]


if __name__ == '__main__':
    zadachi = json.load(sys.stdin)['zadachi']
    out = {}
    for z in zadachi:
        s = z.get('s', 'ru')
        print(f"perevod: {s}→{z['code']}, строк {len(z['teksty'])}", file=sys.stderr)
        out[z['code']] = perevesti(z['teksty'], s, z['code']) if z['teksty'] else []
        puls()
    json.dump(out, sys.stdout, ensure_ascii=False)
