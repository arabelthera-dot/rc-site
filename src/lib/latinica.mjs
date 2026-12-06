// Р975 п.2, пункт 4 учёта: имя, которое переводчик (NLLB-200) оставил кириллицей, — латиницей по таблице BGN/PCGN без
// диакритики. Повтор модели даёт тот же текст, и язык дня навсегда «не готов: kirillica» из-за «Циолковского» или «Главацкий».
// Латиницей пишется только имя — слово с заглавной буквы, слово смешанного письма («Anosovъ», «Daшкевич») и строчное слово,
// которое в русской строке ru стоит с заглавной (модель написала издательство «Вече» как «вече»); прочее строчное русское
// слово остаётся как есть: это брак перевода, его ловит проверка. Дословные куски (теги, шифры, ne_perevodit —
// src/lib/perevod-polya.mjs doslovnye) не трогаются; кусок из букв — только целым словом, иначе «и» резал бы «Dashkevич».
// Как в мире: BGN/PCGN 1947 для русского — https://www.gov.uk/government/publications/romanization-systems .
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
