// Память переводов и словарь терминов (п.141 очереди 2, Р603). Память — уже переведённые строки всех дней
// (src/data/perevod/<код>/*.json, папка на язык — perevod-papki.mjs): одна и та же русская строка второй раз в переводчик не идёт, берётся готовый перевод,
// если его отпечаток совпадает с русским текстом (п.44). Словарь имён и реалий — один, src/data/slovar/ (Р937):
// поле perevod карточки (люди, места — с номером LoC) и служебный _perevod.json (названия картин, реалии без карточки).
// Имя в русской строке есть, а в переводе его нет — строка переводится заново, язык не готов (Р928).
// Как в мире: translation memory и glossary — https://docs.weblate.org/en/latest/user/translating.html#translation-memory
// и https://docs.weblate.org/en/latest/user/glossary.html .
import fs from 'node:fs';
import path from 'node:path';
import { otpechatok } from './otpechatok.mjs';
import { chitat, vseId } from './perevod-papki.mjs';

/** { code: Map(русский текст → перевод) } из свежих переводов (отпечаток совпадает). */
export function pamyat(papka = 'src/data/perevod') {
  const out = {};
  for (const id of vseId(papka)) {
    const fayl = chitat(papka, id);
    for (const [code, stroki] of Object.entries(fayl)) {
      if (code.startsWith('_') || code === 'ru' || !stroki || typeof stroki !== 'object') continue;
      for (const [k, perevod] of Object.entries(stroki)) {
        const ru = fayl.ru?.[k];
        if (ru && fayl._otpechatki?.[code]?.[k] === otpechatok(ru)) (out[code] ??= new Map()).set(ru, perevod);
      }
    }
  }
  return out;
}

const PAPKA_SLOVARYA = 'src/data/slovar';

/** Строки словаря как записаны (Р937): [{ ru: 'регулярное выражение', <код>: 'написание' | 'вставка~основа', zapis?: 'tip:slug' }].
 *  Нет _perevod.json или строк — ошибка: без словаря перевод не идёт (заявка перевода красная). */
export function strokiSlovarya(papka = PAPKA_SLOVARYA) {
  const sluzhebnyy = path.join(papka, '_perevod.json');
  if (!fs.existsSync(sluzhebnyy)) throw new Error(`словаря перевода нет: ${sluzhebnyy} (Р937)`);
  const out = [];
  for (const f of fs.readdirSync(papka).filter((f) => f.endsWith('.json')).sort()) {
    const z = JSON.parse(fs.readFileSync(path.join(papka, f), 'utf8'));
    const zapis = f.startsWith('_') ? undefined : f.slice(0, -5).replace('--', ':');
    for (const s of (f === '_perevod.json' ? z.stroki : z.perevod) ?? []) out.push(zapis ? { ...s, zapis } : s);
  }
  if (!out.length) throw new Error(`словарь перевода пуст: ${papka} (Р937)`);
  return out;
}

/** Строки словаря: [{ ru: RegExp, code: перевод, proverka: { code: основа } }], длинные выражения (имя+фамилия) выше коротких.
 *  Ячейка «вставка~основа» (Р928): до ~ — написание, которое подставляется в исходник, после ~ — основа, которую ищет проверка
 *  (язык с падежами меняет окончание). Неизвестный код языка или повтор выражения — ошибка. */
export function slovar(papka = PAPKA_SLOVARYA) {
  const kody = new Set(JSON.parse(fs.readFileSync('src/data/yazyki.json', 'utf8')).yazyki.map((y) => y.code));
  const vidano = new Set();
  return strokiSlovarya(papka).map((s) => {
    if (vidano.has(s.ru)) throw new Error(`словарь перевода: «${s.ru}» дважды`);
    vidano.add(s.ru);
    const proverka = {};
    const out = { ru: new RegExp(s.ru, 'u') };
    for (const [c, v] of Object.entries(s)) {
      if (c === 'ru' || c === 'zapis') continue;
      if (!kody.has(c)) throw new Error(`словарь перевода: «${s.ru}» — нет языка ${c} в src/data/yazyki.json`);
      const [vstavka, osnova] = v.split('~');
      if (vstavka) { out[c] = vstavka; proverka[c] = osnova || vstavka; }
    }
    return { ...out, proverka };
  }).sort((a, b) => b.ru.source.length - a.ru.source.length);
}

/** Словарь музея (Р928) — теперь общий для всех музеев (Р937): один словарь имён и реалий. */
export const slovarMuzeya = () => slovar();

/** Совпадения словаря в русском тексте для языка code (Р975 п.2): самое длинное совпадение побеждает, перекрытые —
 *  отбрасываются (leftmost-longest, как глоссарий Weblate/Okapi). Иначе короткое «крестный ход» внутри названия картины
 *  «Сельский крестный ход на Пасхе» вставлялось поверх названия и требовалось в переводе отдельно.
 *  [{ s: строка словаря, i: начало, k: конец }] по возрастанию начала. */
export function sovpadeniya(slova, tekst, code) {
  const vse = [];
  slova.forEach((s, n) => {
    if (!s[code]) return;
    for (const m of tekst.matchAll(new RegExp(s.ru.source, 'gu'))) if (m[0]) vse.push({ s, n, i: m.index, k: m.index + m[0].length });
  });
  vse.sort((a, b) => (b.k - b.i) - (a.k - a.i) || a.i - b.i || a.n - b.n);
  const vzyato = [];
  for (const x of vse) if (!vzyato.some((y) => x.i < y.k && y.i < x.k)) vzyato.push(x);
  return vzyato.sort((a, b) => a.i - b.i);
}

/** Подсказки: имя из словаря есть в русской строке, а его перевода (основы, без учёта регистра) нет в переводе.
 *  Термин, целиком лежащий внутри более длинного термина, отдельно не требуется (sovpadeniya). */
export function podskazki(slova, ru, perevod, code) {
  const nizh = perevod.toLowerCase();
  return [...new Set(sovpadeniya(slova, ru, code).map((x) => x.s))]
    .filter((s) => !nizh.includes((s.proverka?.[code] ?? s[code]).toLowerCase())).map((s) => s[code]);
}

/** Подстановка терминов словаря в русский кусок до переводчика (Р928): «Тройка» → «Troika», модель имя переносит как есть. */
export function vstavit(slova, tekst, code) {
  let out = '', i = 0;
  for (const x of sovpadeniya(slova, tekst, code)) { out += tekst.slice(i, x.i) + x.s[code]; i = x.k; }
  return out + tekst.slice(i);
}
