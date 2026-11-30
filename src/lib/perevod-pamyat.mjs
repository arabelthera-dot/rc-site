// Память переводов и словарь терминов (п.141 очереди 2, Р603). Память — уже переведённые строки всех дней
// (src/data/perevod/<код>/*.json, папка на язык — perevod-papki.mjs): одна и та же русская строка второй раз в переводчик не идёт, берётся готовый перевод,
// если его отпечаток совпадает с русским текстом (п.44). Словарь — src/data/perevod-slovar.tsv: имя в русской строке
// есть, а в переводе его нет — подсказка в журнал, перевод не останавливается (Р627).
// Как в мире: translation memory и glossary — https://docs.weblate.org/en/latest/user/translating.html#translation-memory
// и https://docs.weblate.org/en/latest/user/glossary.html .
import fs from 'node:fs';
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

/** Строки словаря: [{ ru: RegExp, code: перевод, proverka: { code: основа } }]. Ячейка «вставка~основа» (Р928): до ~ — написание,
 *  которое подставляется в исходник, после ~ — основа, которую ищет проверка (язык с падежами меняет окончание). */
export function slovar(fayl = 'src/data/perevod-slovar.tsv') {
  if (!fs.existsSync(fayl)) return [];
  const stroki = fs.readFileSync(fayl, 'utf8').split('\n').filter((s) => s && !s.startsWith('#'));
  const kody = stroki.shift().split('\t');
  return stroki.map((s) => {
    const kl = s.split('\t');
    const proverka = {};
    const out = Object.fromEntries(kody.map((c, i) => {
      if (c === 'ru') return [c, new RegExp(kl[i], 'u')];
      const [vstavka, osnova] = (kl[i] ?? '').split('~');
      if (vstavka) proverka[c] = osnova || vstavka;
      return [c, vstavka ?? ''];
    }));
    return { ...out, proverka };
  });
}

/** Словарь музея (Р928): src/data/perevod-slovar-<музей>.tsv — обязательный: термин не там — строка переводится заново, язык не готов. */
export const slovarMuzeya = (muzei) => slovar(`src/data/perevod-slovar-${muzei}.tsv`);

/** Подсказки: имя из словаря есть в русской строке, а его перевода (основы, без учёта регистра) нет в переводе. */
export function podskazki(slova, ru, perevod, code) {
  const nizh = perevod.toLowerCase();
  return slova.filter((s) => s[code] && s.ru.test(ru) && !nizh.includes((s.proverka?.[code] ?? s[code]).toLowerCase())).map((s) => s[code]);
}

/** Подстановка терминов словаря в русский кусок до переводчика (Р928): «Тройка» → «Troika», модель имя переносит как есть. */
export function vstavit(slova, tekst, code) {
  return slova.reduce((t, s) => (s[code] ? t.replace(new RegExp(s.ru.source, 'gu'), s[code]) : t), tekst);
}
