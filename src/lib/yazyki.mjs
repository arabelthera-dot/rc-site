// Языки сайта — каркас (план сайта, Г18–Г21, «да» Сергея 19.10.2026). Данные — src/data/yazyki.json.
// Русский — без приставки адреса, прочие — /<code>/… . Язык с ready:false нигде не виден: ни пометок hreflang,
// ни флага в переключателе — чтобы не было ссылок на несуществующие страницы.
import fs from 'node:fs';
import { PAPKA_DNYA, chitat } from './perevod-papki.mjs';
import data from '../data/yazyki.json' with { type: 'json' };
import katalog from '../data/museums.json' with { type: 'json' };

export const yazyki = data.yazyki;
export const poUmolchaniyu = data.poUmolchaniyu;
export const gotovye = yazyki.filter((y) => y.ready);
const kody = new Set(yazyki.filter((y) => y.code !== poUmolchaniyu).map((y) => y.code));

const sBase = (base) => (base.endsWith('/') ? base : base + '/');

/** Язык и «русский» путь страницы: /en/muzei/x/ → { code: 'en', rest: 'muzei/x/' } (пути без base). */
export function razobratPut(pathname, base = '/') {
  const b = sBase(base);
  const rest = pathname.startsWith(b) ? pathname.slice(b.length) : pathname.replace(/^\//, '');
  const first = rest.split('/')[0];
  if (kody.has(first)) return { code: first, rest: rest.slice(first.length).replace(/^\//, '') };
  return { code: poUmolchaniyu, rest };
}

/** Адрес той же страницы на языке code (русский — без приставки). */
export function putNaYazyke(rest, code, base = '/') {
  const b = sBase(base);
  return code === poUmolchaniyu ? b + rest : `${b}${code}/${rest}`;
}

export function yazyk(code) {
  return yazyki.find((y) => y.code === code) ?? yazyki.find((y) => y.code === poUmolchaniyu);
}

// Перевод дня (пп. 149, 150 очереди 2): у страницы дня язык есть, когда он готов (ready:true) и в файле строк дня
// src/data/perevod/<код>/<музей>-<ММ-ДД>.json (scripts/perevod-dnya.mjs, папка на язык — perevod-papki.mjs) есть его раздел; прочие страницы — по ready:true.
// Пока ни один язык, кроме русского, не готов — пусто: пометок и связей перевода нет, русский вывод прежний.
const DEN_RE = /^muzei\/([^/]+)\/den\/(\d\d-\d\d)\/$/;
// В кэше — только _gotovo и коды языков со строками, не сами строки (Р1127): иначе к концу сборки в памяти лежали бы
// все файлы переводов и память росла бы с каждой переводной страницей.
const perevody = new Map();
function perevodDnya(museum, key) {
  const id = `${museum}-${key}`;
  if (!perevody.has(id)) {
    const fayl = chitat(PAPKA_DNYA, id) ?? {};
    const est = Object.keys(fayl).filter((k) => !k.startsWith('_') && Object.keys(fayl[k] ?? {}).length);
    perevody.set(id, { _gotovo: fayl._gotovo, est: new Set(est) });
  }
  return perevody.get(id);
}

// Р928: музеи, у которых переведённый день строится своей страницей /<код>/muzei/<музей>/den/ММ-ДД/
// (src/pages/[yazyk]/muzei/[slug]/den/[key].astro) — язык дня там есть, когда он прошёл машинную проверку (_gotovo),
// независимо от ready:true всего сайта.
// Р1179: список — из каталога src/data/museums.json (поле konveyer); новый музей включается строкой там, не здесь.
const muzeiS = (pole) => katalog.museums.filter((m) => m[pole]).map((m) => m.slug).sort();
export const MUZEI_S_PEREVODOM = muzeiS('konveyer');
// О2, пункт 4 учёта (07.12.2026): музеи, чьи дни переводятся ночным долгом (scripts/perevod-dolg.mjs). «Не сдаются» —
// половина пункта 4 (1209 страниц из 2418); с многоязычным шаблоном DenNeSdayutsya музей встал в MUZEI_S_PEREVODOM,
// и список долга с ним совпал. Отдельным списком оставлен, чтобы переводы следующего музея копились до его шаблона.
export const MUZEI_PEREVODA = [...MUZEI_S_PEREVODOM];
// О2, пункт 4 учёта (08.12.2026): «январь на 40 языках» — изобретения и «не сдаются» (2418 страниц), без искусства (Р1077).
// Долг перевода (scripts/perevod-dolg.mjs) берёт их дни раньше дней прочих музеев того же месяца.
// Р1179: поле perevod_pervym в src/data/museums.json.
export const MUZEI_PUNKTA4 = muzeiS('perevod_pervym');
// Р975 п.18–19 (Р783): «паспорт» календаря и итог дня до полуночи — поле pasport в src/data/museums.json (Р1179).
export const MUZEI_PASPORT = muzeiS('pasport');

/** Языки перевода страницы (кроме русского) по её «русскому» пути rest (muzei/x/den/01-02/). */
export function yazykiStranicy(rest) {
  const den = DEN_RE.exec(rest);
  if (den && MUZEI_S_PEREVODOM.includes(den[1])) {
    const gotovo = perevodDnya(den[1], den[2])._gotovo ?? {};
    return yazyki.filter((y) => y.code !== poUmolchaniyu && y.code in gotovo);
  }
  const drugie = gotovye.filter((y) => y.code !== poUmolchaniyu);
  if (!drugie.length) return [];
  if (!den) return drugie;
  const { est } = perevodDnya(den[1], den[2]);
  return drugie.filter((y) => est.has(y.code));
}

/** Пометки hreflang: русский, языки перевода страницы и x-default (русский). Код языка — BCP 47 (yazyki.json). */
export function hreflangi(pathname, base, site, est = () => true) {
  const { rest } = razobratPut(pathname, base);
  const ru = yazyk(poUmolchaniyu);
  const links = [ru, ...yazykiStranicy(rest).filter((y) => est(putNaYazyke(rest, y.code, base)))]
    .map((y) => ({ hreflang: y.code, href: new URL(putNaYazyke(rest, y.code, base), site).href }));
  links.push({ hreflang: 'x-default', href: new URL(putNaYazyke(rest, poUmolchaniyu, base), site).href });
  return links;
}

/** Связь перевода с оригиналом для JSON-LD (schema.org translationOfWork / workTranslation): у перевода — ссылка
 *  на русскую страницу, у русской — на её переводы. Перевода нет — пустой объект, разметка прежняя. */
export function svyazPerevoda(pathname, base, site, type) {
  const { code, rest } = razobratPut(pathname, base);
  const langs = yazykiStranicy(rest);
  if (!langs.length) return {};
  const work = (c) => ({ '@type': type, url: new URL(putNaYazyke(rest, c, base), site).href, inLanguage: c });
  return code === poUmolchaniyu ? { workTranslation: langs.map((y) => work(y.code)) } : { translationOfWork: work(poUmolchaniyu) };
}

/** og:locale языка: поле locale из yazyki.json, иначе code_COUNTRY (ru → ru_RU). */
export const ogLocale = (y) => y.locale ?? `${y.code}_${y.country}`;

/** Метки страны Open Graph (Р975 п.14): og:locale — язык страницы, og:locale:alternate — прочие языки, на которых
 *  страница есть (те же, что в пометках hreflang — вывод hreflangi(); x-default не в счёт). */
export function ogLocali(code, ssylki) {
  const drugie = ssylki.map((l) => l.hreflang).filter((c) => c !== 'x-default' && c !== code);
  return { locale: ogLocale(yazyk(code)), alternate: drugie.map((c) => ogLocale(yazyk(c))) };
}

// Строки общего шаблона по языку — файл на язык src/data/stroki/<код>.json (папка на язык, Р649). Нет строки у языка —
// английская (запасной язык переводных страниц: оболочка не на русском, Р975 п.3), нет и её — русская (язык по умолчанию).
// Русская страница берёт только русские строки — её вывод не меняется. Файл языка: { "_", "<код>": { ключ: текст } }.
const PAPKA_STROK = 'src/data/stroki';
const stroki = Object.assign({}, ...fs.readdirSync(PAPKA_STROK).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(`${PAPKA_STROK}/${f}`, 'utf8'))));
delete stroki._;
const ZAPASNOY = 'en';
/** Ключи русского словаря с приставкой (obol…, podd… — подписи оболочки дня, r1152-p35). */
export const klyuchiStrok = (pristavka) => Object.keys(stroki[poUmolchaniyu]).filter((k) => k.startsWith(pristavka));

export function stroka(code, key) {
  return stroki[code]?.[key] ?? (code === poUmolchaniyu ? undefined : stroki[ZAPASNOY]?.[key]) ?? stroki[poUmolchaniyu][key];
}

/** Стрелка «вперёд» по ходу строки: в письме справа налево смотрит влево. */
export const strelkaVpered = (dir) => (dir === 'rtl' ? '←' : '→');

/** Стрелка «назад» по ходу строки: в письме справа налево смотрит вправо. */
export const strelkaNazad = (dir) => (dir === 'rtl' ? '→' : '←');

/** Форма слова при числе n по правилам языка (Intl.PluralRules): формы — объект категорий
 *  { one, few, many, other, … } строки key словаря; нет категории — other. «21 день», «3 дня», «5 дней». */
export function chislo(code, n, key) {
  const formy = stroka(code, key);
  const kat = new Intl.PluralRules(code).select(n);
  return formy[kat] ?? formy.other;
}

/** CSS-строки кавычек всех языков (п.163): :lang(fr){quotes:"« " " »" "“" "”"} … — одно правило из поля kavychki. */
export const kavychkiCss = () =>
  yazyki.filter((y) => y.kavychki).map((y) => `:lang(${y.code}){quotes:${y.kavychki.map((k) => JSON.stringify(k)).join(' ')}}`).join('');

/** Добавка в <head> страницы не на русском (п.148, п.163): свой шрифт письма (поле shrift) и кавычки по языку.
 *  Русской странице — пусто: её вид и разметка не меняются. */
export function golovaYazyka(y, base = '/') {
  if (y.code === poUmolchaniyu) return '';
  const shrift = y.shrift ? `<link rel="stylesheet" href="${sBase(base)}assets/fonts/noto/${y.shrift}.css" data-rc-shrift>` : '';
  return `${shrift}<style data-rc-kavychki>${kavychkiCss()}</style>`;
}

/** Число записью языка (Intl.NumberFormat, без разбивки на разряды): у русского — как String(n),
 *  у арабского — свои цифры, если их даёт правило языка. */
export const chisloZapisyu = (code, n) => new Intl.NumberFormat(code, { useGrouping: false }).format(n);

/** Строка key словаря с числом n (п. 143): {n} — число записью языка, второе место в скобках ({dney}, {zapisey}…) —
 *  форма слова formyKey при n (chislo). Порядок слов задаёт строка языка, а не склейка «n + ' ' + слово» в шаблоне.
 *  formyKey не дан — только число («День {n}»). */
export function sChislom(code, key, n, formyKey) {
  const s = stroka(code, key).replace('{n}', chisloZapisyu(code, n));
  return formyKey ? s.replace(/\{[a-z]+\}/i, chislo(code, n, formyKey)) : s;
}
