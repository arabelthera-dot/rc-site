// Р975 п.2: страница «Такой страницы нет» на языках перевода — /<код>/404/. Сервер на любой несуществующий адрес отдаёт
// /404.html (nginx error_page 404 /404.html, GitHub Pages — так же), и под /<код>/… посетитель видел русскую страницу.
// Здесь — её строки по-русски (OBOLOCHKA) и сборка страницы языка: заголовок, пояснение, переведённые дни музеев
// с переводом (MUZEI_S_PEREVODOM, только _gotovo), ссылка на главную. Перевод — тем же NLLB-200, что у дней
// (scripts/stranica-404.mjs → scripts/perevod-nllb.py), файл на язык src/data/stranica-404/<код>.json:
// { "_", "stroki": { ключ: [русский исходник, перевод] } }. Перевод годен, пока русский исходник тот же, и без кириллицы
// (кроме украинского и казахского); нет годной строки — у языка страницы нет, русского текста на чужой странице не бывает.
// Как в мире: Hugo собирает 404 на каждый язык, сервер отдаёт её по префиксу языка.
import fs from 'node:fs';
import { MUSEUMS } from './imya-muzeya.mjs';
import { yazyki, poUmolchaniyu, MUZEI_S_PEREVODOM } from './yazyki.mjs';
import { PAPKA_DNYA, chitatYazyk } from './perevod-papki.mjs';

export const PAPKA = 'src/data/stranica-404';

export const OBOLOCHKA = {
  'str.title': 'Страница не найдена',
  'str.h1': 'Такой страницы нет',
  'str.tekst': 'Возможно, адрес устарел или набран с ошибкой.',
  'str.dni': 'Дни музея на вашем языке',
  'str.glavnaya': 'Главная страница «Русской цивилизации» на русском языке',
  ...Object.fromEntries(MUZEI_S_PEREVODOM.map((m) => [`muzei/${m}`, MUSEUMS[m]])),
};

export function chitatFayl(code) {
  const f = `${PAPKA}/${code}.json`;
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).stroki ?? {} : {};
}

const KIR = /[а-яё]/i;
const godno = (code, t) => typeof t === 'string' && t.trim() !== '' && (code === 'uk' || code === 'kk' || !KIR.test(t));

/** Переведённые дни языка: [{ muzei, key, h1 }] — файлы src/data/perevod/<код>/<музей>-ММ-ДД.json, прошедшие машинную
 *  проверку (_gotovo), как у страниц дней (src/pages/[yazyk]/muzei/[slug]/den/[key].astro). */
function dniYazyka(code) {
  const papka = `${PAPKA_DNYA}/${code}`;
  if (!fs.existsSync(papka)) return [];
  return fs.readdirSync(papka).sort().flatMap((f) => {
    const m = /^([a-z-]+)-(\d\d-\d\d)\.json$/.exec(f);
    if (!m || !MUZEI_S_PEREVODOM.includes(m[1])) return [];
    const d = chitatYazyk(PAPKA_DNYA, `${m[1]}-${m[2]}`, code);
    const h1 = d?._gotovo?.[code] ? d[code]?.['lead.h1'] : undefined;
    return godno(code, h1) ? [{ muzei: m[1], key: m[2], h1 }] : [];
  });
}

/** Страница языка code: { stroki, muzei: [{ slug, imya, dni }] } или null — нет перевода строк или ни одного дня.
 *  Название музея нужно, только когда у языка есть его дни (Р1003): музей без годного названия на странице не показывается,
 *  а не гасит всю страницу языка — новый музей в MUZEI_S_PEREVODOM не снимает 404 до прогона scripts/stranica-404.mjs. */
export function stranica(code) {
  const est = chitatFayl(code);
  const godnaya = (k) => { const p = est[k]; return p && p[0] === OBOLOCHKA[k] && godno(code, p[1]) ? p[1] : undefined; };
  const stroki = {};
  for (const k of Object.keys(OBOLOCHKA)) {
    const t = godnaya(k);
    if (t === undefined && !k.startsWith('muzei/')) return null;
    if (t !== undefined) stroki[k] = t;
  }
  const dni = dniYazyka(code);
  const muzei = MUZEI_S_PEREVODOM.map((slug) => ({ slug, imya: stroki[`muzei/${slug}`], dni: dni.filter((d) => d.muzei === slug) }))
    .filter((m) => m.dni.length && m.imya);
  return muzei.length ? { stroki, muzei } : null;
}

/** Коды языков, у которых есть своя 404 (для корневой 404 и для getStaticPaths). */
export const yazyki404 = () => yazyki.map((y) => y.code).filter((c) => c !== poUmolchaniyu && stranica(c));
