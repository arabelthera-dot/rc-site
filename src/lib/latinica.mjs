// Р975 п.2, пункт 4 учёта: имя, которое переводчик (NLLB-200) оставил кириллицей, — латиницей по таблице BGN/PCGN без
// диакритики. Повтор модели даёт тот же текст, и язык дня навсегда «не готов: kirillica» из-за «Циолковского» или «Главацкий».
// Латиницей пишется только имя — слово с заглавной буквы, слово смешанного письма («Anosovъ», «Daшкевич») и строчное слово,
// которое в русской строке ru стоит с заглавной (модель написала издательство «Вече» как «вече»); прочее строчное русское
// слово остаётся как есть: это брак перевода, его ловит проверка. Дословные куски (теги, шифры, ne_perevodit —
// src/lib/perevod-polya.mjs doslovnye) не трогаются; кусок из букв — только целым словом, иначе «и» резал бы «Dashkevич».
// Как в мире: BGN/PCGN 1947 для русского (таблицы романизации правительства Великобритании).
const TABLICA = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y',
  ь: '', э: 'e', ю: 'yu', я: 'ya',
};
const KIR = /[а-яё]/i;
const ekran = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Слово кириллицей → латиница; заглавная остаётся заглавной («Щукин» → «Shchukin»). */
export function vLatinicu(slovo) {
  return [...slovo].map((b, i) => {
    const m = b.toLowerCase();
    if (!(m in TABLICA)) return b;
    const l = TABLICA[m];
    return b !== m ? l.charAt(0).toUpperCase() + (i + 1 < slovo.length && slovo[i + 1] === slovo[i + 1].toLowerCase() ? l.slice(1) : l.slice(1).toUpperCase()) : l;
  }).join('');
}

const slovom = (x) => `${/^\p{L}/u.test(x) ? '(?<!\\p{L})' : ''}${ekran(x)}${/\p{L}$/u.test(x) ? '(?!\\p{L})' : ''}`;

/** Перевод t строки ru: имена кириллицей вне дословных кусков dosl → латиница. */
export function latinizirovat(t, dosl = [], ru = '') {
  const zaglavnye = new Set((ru.match(/[А-ЯЁ][а-яё]+/gu) ?? []).map((s) => s.toLowerCase()));
  const imya = (s) => KIR.test(s) && (/^[А-ЯЁ]/u.test(s) || /[a-z]/i.test(s) || zaglavnye.has(s));
  const chasti = dosl.length ? t.split(new RegExp(`(${dosl.map(slovom).join('|')})`, 'u')) : [t];
  return chasti.map((c, i) => (i % 2 ? c : c.replace(/[\p{L}\p{M}]+/gu, (s) => (imya(s) ? vLatinicu(s) : s)))).join('');
}

// О2, пункт 4 учёта (07.12.2026): после латиницы в переводе остаётся строчное русское слово или оборот — «вестник», «слобода»,
// подпись с дореформенной орфографией «Баракъ съ чумными больными»; язык дня навсегда «не готов: kirillica», а долг такие
// языки не брал — 194 страницы января стояли с ответом 404. Теперь остаток (подряд идущие слова с русскими буквами вне
// дословных кусков) переводится сам по себе (scripts/perevod-dnya.mjs, poslovno) и встаёт на место; что переводчик снова
// вернул кириллицей — пишется латиницей (у uk — русские буквы украинскими). Как в мире — Weblate «automatic suggestions»
// по единице перевода: https://docs.weblate.org/en/latest/admin/machine.html
export const RUSSKIE = { uk: /[ыэъё]/i, kk: null }; // у украинского и казахского кириллица своя — ищутся только русские буквы
const ruBukvy = (code) => (code in RUSSKIE ? RUSSKIE[code] : KIR);
const UK = { ы: 'и', Ы: 'И', э: 'е', Э: 'Е', ё: 'ьо', Ё: 'Йо', ъ: 'ʼ', Ъ: 'ʼ' };
const DOREFORMA = { ѣ: 'е', Ѣ: 'Е', і: 'и', І: 'И', ѳ: 'ф', Ѳ: 'Ф', ѵ: 'и', Ѵ: 'И' };

/** Дореформенная орфография → современная: ѣ, і, ѳ, ѵ и ъ на конце слова («съ чумными» → «с чумными»). */
export const sovremenno = (s) => s.replace(/[ѣѢіІѳѲѵѴ]/gu, (b) => DOREFORMA[b]).replace(/[ъЪ](?![\p{L}\p{M}])/gu, '');

/** Части перевода t вне дословных кусков dosl: обороты с русскими буквами языка code → fn(оборот); прочее — как есть. */
export function ostatki(t, dosl, code, fn) {
  const re = ruBukvy(code);
  if (!re) return t;
  const chasti = dosl.length ? t.split(new RegExp(`(${dosl.map(slovom).join('|')})`, 'u')) : [t];
  // ряд слов через пробел или дефис → куски: [слово, разделитель, слово, …]; подряд идущие русские слова — один оборот
  const ryad = (r) => {
    const s = r.split(/([\s\u00a0-]+)/u);
    let out = '';
    for (let j = 0; j < s.length; j += 2) {
      if (!re.test(s[j])) { out += (s[j - 1] ?? '') + s[j]; continue; }
      let n = j;
      while (n + 2 < s.length && re.test(s[n + 2])) n += 2;
      out += (s[j - 1] ?? '') + fn(s.slice(j, n + 1).join(''));
      j = n;
    }
    return out;
  };
  return chasti.map((c, i) => (i % 2 ? c : c.replace(/[\p{L}\p{M}]+(?:[\s\u00a0-]+[\p{L}\p{M}]+)*/gu, ryad))).join('');
}

/** Оборот, который переводчик вернул с русскими буквами, — латиницей (у uk — украинскими буквами). */
export const bezRusskih = (s, code) => (code === 'uk' ? s.replace(/[ыЫэЭёЁъЪ]/gu, (b) => UK[b]) : s.replace(/[\p{L}\p{M}]+/gu, (w) => (KIR.test(w) ? vLatinicu(sovremenno(w)) : w)));
