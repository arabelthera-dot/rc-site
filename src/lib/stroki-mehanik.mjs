// Строки интерфейса механик (Р902, подготовка перевода): src/data/stroki-mehanik/<язык>.json, ключ <музей>.<поле>.<строка>.
// Свой загрузчик, не stroka() из yazyki.mjs: там все файлы сливаются в один словарь, здесь у каждого языка свой файл.
// На страницу (window.RC_MEH_STROKI) уходят только строки механик, что есть у дня; нет строки у языка — русская.
import fs from 'node:fs';

const PAPKA = 'src/data/stroki-mehanik';
const slovari = new Map();
function slovar(code) {
  if (!slovari.has(code)) {
    const f = `${PAPKA}/${code}.json`;
    slovari.set(code, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8'))[code] ?? {} : {});
  }
  return slovari.get(code);
}

/** Строки механик музея muzej для полей polya на языке code: { '<поле>.<строка>': текст }. */
export function strokiMehanik(muzej, polya, code = 'ru') {
  const ru = slovar('ru'), svoi = slovar(code), out = {};
  for (const k of Object.keys(ru)) {
    const [m, pole, ...ost] = k.split('.');
    if (m === muzej && polya.includes(pole)) out[`${pole}.${ost.join('.')}`] = svoi[k] ?? ru[k];
  }
  return out;
}
