// Строки интерфейса механик (Р902, п.35): общий словарь src/data/stroki/<язык>.json, ключ meh.<музей>.<поле>.<строка>.
// Переводит их та же машина, что и остальные строки шаблона (scripts/perevod-strok.mjs, Р603).
// На страницу (window.RC_MEH_STROKI) уходят только строки механик, что есть у дня; нет строки у языка — запасной, затем русская (stroka()).
import { stroka, klyuchiStrok } from './yazyki.mjs';

/** Строки механик музея muzej для полей polya на языке code: { '<поле>.<строка>': текст }. */
export function strokiMehanik(muzej, polya, code = 'ru') {
  const out = {};
  for (const k of klyuchiStrok(`meh.${muzej}.`)) {
    const [, , pole, ...ost] = k.split('.');
    if (polya.includes(pole)) out[`${pole}.${ost.join('.')}`] = stroka(code, k);
  }
  return out;
}
