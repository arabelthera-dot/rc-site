// Язык переведённой страницы дня (Р1032 мера 6, 05.12.2026): title, h1 и description страницы /<код>/muzei/<музей>/den/ММ-ДД/
// должны быть на языке адреса. Брак — пример de/01-05: h1 немецкий, а title «5 January in Russian history: …» — у языка нет
// своей строки denVIstorii в src/data/stroki/<код>.json, и stroka() (src/lib/yazyki.mjs) берёт запасную английскую.
// Не тот язык → у дня нет флага и пометки hreflang этого языка (estPerevod, src/lib/gotovnost-perevoda.mjs — механизм Р1020)
// и строка в отчёте (scripts/yazyk-perevoda.mjs, идёт в сборке). Распознавание — как первая ступень детекторов языка
// (Google CLD3, fastText lid.176): письменность по свойству Unicode Script, затем частые слова чужого языка.
// Ограничение: русский в украинском и казахском (та же кириллица) не различается.
// koren — корень репозитория: сборка идёт из него, проверка живого сайта (tests/smoke) — из своей папки.
import fs from 'node:fs';
import path from 'node:path';

// Письменность языка (Unicode Script); нет в списке — латиница.
const PISMO = {
  'zh-Hans': /\p{Script=Han}/u, ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u, ko: /\p{Script=Hangul}/u,
  ar: /\p{Script=Arabic}/u, fa: /\p{Script=Arabic}/u, ur: /\p{Script=Arabic}/u, ps: /\p{Script=Arabic}/u,
  hi: /\p{Script=Devanagari}/u, mr: /\p{Script=Devanagari}/u, he: /\p{Script=Hebrew}/u, bn: /\p{Script=Bengali}/u,
  th: /\p{Script=Thai}/u, ta: /\p{Script=Tamil}/u, te: /\p{Script=Telugu}/u, gu: /\p{Script=Gujarati}/u,
  kn: /\p{Script=Kannada}/u, pa: /\p{Script=Gurmukhi}/u, my: /\p{Script=Myanmar}/u, am: /\p{Script=Ethiopic}/u,
  km: /\p{Script=Khmer}/u, uk: /\p{Script=Cyrillic}/u, kk: /\p{Script=Cyrillic}/u, ru: /\p{Script=Cyrillic}/u,
};
const LATINICA = /\p{Script=Latin}/u;
// Слова, которых нет в прочих латинских языках сайта (нет «in», «was», «to», «April», «September», «quiz» — они есть в de, nl, pl).
const ANGL = new Set(['the', 'and', 'with', 'which', 'what', 'from', 'this', 'that', 'were', 'history', 'russian',
  'january', 'february', 'march', 'june', 'july', 'october', 'december', 'day', 'game']);

/** Почему текст не на языке code: строка-причина или null. */
export function chuzhoyYazyk(code, tekst) {
  const t = String(tekst ?? '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  const bukvy = [...t].filter((c) => /[\p{L}\p{M}]/u.test(c)); // огласовки (\p{M}) — часть слова в кхмерском, бирманском, хинди
  if (!bukvy.length) return 'пусто';
  const svoe = PISMO[code] ?? LATINICA;
  if (bukvy.filter((c) => svoe.test(c)).length / bukvy.length < 0.5) {
    if (bukvy.filter((c) => /\p{Script=Cyrillic}/u.test(c)).length / bukvy.length >= 0.5) return 'русский';
    return bukvy.filter((c) => LATINICA.test(c)).length / bukvy.length >= 0.5 ? 'латиница' : 'не та письменность';
  }
  if (code !== 'en') {
    const slova = t.toLowerCase().match(/\p{L}+/gu) ?? [];
    if (new Set(slova.filter((s) => ANGL.has(s))).size >= 2) return 'английский';
  }
  return null;
}

const keshStrok = new Map();
function stroki(koren) {
  if (!keshStrok.has(koren)) {
    const p = path.join(koren, 'src/data/stroki');
    keshStrok.set(koren, Object.assign({}, ...fs.readdirSync(p).filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(fs.readFileSync(path.join(p, f), 'utf8')))));
  }
  return keshStrok.get(koren);
}
// Как stroka() в src/lib/yazyki.mjs: нет строки у языка — английская, затем русская.
const stroka = (koren, code, k) => { const s = stroki(koren); return s[code]?.[k] ?? s.en?.[k] ?? s.ru?.[k]; };

// Строки, из которых шаблон дня собирает title: «<дата> в истории России: <хук>» или, у дня с условной датой,
// «1918: <событие> — <музей> — <портал>» (titleVkladki). Нет своей строки у языка — stroka() подставит английскую,
// и хвост «— Museum of Russian Art — Russian Civilization» уйдёт на hi, uk, de… (О18: 01-01 на 36 языках, 06.12).
// Ветку условной даты tekstyDnya не повторяет — поэтому проверяется само наличие строк.
const STROKI_TITLE = (muzei) => ['denVIstorii', 'mesyacyR', 'portalImya', `muzeyImya-${muzei}`];
/** Строки title, которых у языка code нет в src/data/stroki (на странице встали бы английские). */
export function netStrokTitle(code, muzei, koren = '.') {
  return STROKI_TITLE(muzei).filter((k) => stroki(koren)[code]?.[k] == null);
}

/** Тексты страницы дня на языке code: { title, h1, description }; поля нет в переводе — null. */
export function tekstyDnya(code, key, perevod, koren = '.') {
  const p = perevod ?? {};
  const mes = stroka(koren, code, 'mesyacyR')?.[parseInt(key.slice(0, 2)) - 1] ?? '';
  const shablon = stroka(koren, code, 'denVIstorii') ?? '{d}';
  // title — как в src/layouts/DenIskusstvo.astro и DenIzobreteniya.astro: «<дата> в истории России: <хук>» (Р975 п.12)
  const title = p['lead.hook'] ? `${shablon.replace('{d}', `${parseInt(key.slice(3))} ${mes}`)}: ${p['lead.hook']}` : p['head.title'] ?? null;
  return { title, h1: p['lead.h1'] ?? null, description: p['head.description'] ?? null };
}

const keshBraka = new Map();
/** Брак языка дня: [{ pole, prichina, tekst }] — пусто, если title, h1 и description на языке code. */
export function brakYazyka(muzei, key, code, koren = '.') {
  const id = `${koren}|${muzei}-${key}|${code}`;
  if (!keshBraka.has(id)) {
    const f = path.join(koren, 'src/data/perevod', code, `${muzei}-${key}.json`);
    const perevod = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8'))[code] : null;
    keshBraka.set(id, [...Object.entries(tekstyDnya(code, key, perevod, koren)).flatMap(([pole, tekst]) => {
      const prichina = tekst == null ? 'нет перевода' : chuzhoyYazyk(code, tekst);
      return prichina ? [{ pole, prichina, tekst }] : [];
    }), ...netStrokTitle(code, muzei, koren).map((k) => ({ pole: 'title', prichina: `нет строки ${k} в src/data/stroki`, tekst: null }))]);
  }
  return keshBraka.get(id);
}
