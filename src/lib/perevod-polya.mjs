// Какие поля карточки дня переводит машина (Р902, задание b8): список берётся из схемы дня музея (src/lib/dni-<музей>.mjs,
// для искусства — skhemaIskusstvo), а не «каждая строка с кириллицей». Обход идёт по схеме zod рядом с карточкой:
// переводится лист-строка схемы (z.string) с русским текстом. Не переводятся (ne_perevodit): ссылки и строки с проверкой
// формата (z.string().url(), .regex() — адреса, ключи, годы ММ-ДД), перечни (z.enum, z.literal), то, чего в схеме нет
// (z.record/z.unknown — head.ld), служебные ключи NE_PEREVODIT_KLYUCHI (пути к файлам, id блоков, ссылки на факт), строки
// без букв (даты и числа), цитата не на русском (yazyk, п.43). Внутри строки шифры (инв., ф., оп., д., л., №, КП, инвентарные Ж-463, ЖС-27)
// и слова поля карточки ne_perevodit (п.41) остаются дословно — переводятся куски между ними; у html — только текст между
// тегами и в переводимых атрибутах (alt, title, placeholder, aria-label, data-license — подпись прав кадра), <style> и <script> не трогаются. Как в мире: «translatable fields» из схемы содержимого —
// https://docs.weblate.org/en/latest/formats/json.html , https://developer.mozilla.org/docs/Web/HTML/Global_attributes/translate ,
// переводимые атрибуты — https://html.spec.whatwg.org/multipage/dom.html#translatable-attributes
import fs from 'node:fs';

const KIR = /[а-яё]/i;
const BUKVA = /\p{L}/u;
// str-поля схемы, которые не текст для читателя: пути к файлам и ссылки без проверки url, id блоков, ключи ролика,
// istochnik слоя композиции (id факта или поле карточки)
export const NE_PEREVODIT_KLYUCHI = new Set(['src', 'href', 'canonical', 'url', 'image', 'type', 'id', 'klyuch', 'format', 'pole',
  'poster', 'mp4', 'audioSrc', 'js', 'istochnik', 'data_source', 'imya_fayla']);
const SHIFR = '(?<![\\p{L}])(?:(?:инв|ф|оп|д|лл?|ед\\.\\s?хр|кп|гик|№)\\.?\\s?|жс?-)\\d[\\d/–-]*[а-яё]?(?![\\p{L}\\d])';
const SHIFRY = new RegExp(`${SHIFR}(?:,\\s?${SHIFR})*`, 'giu');

const def = (s) => s?._zod?.def;
/** Снять обёртки optional/default/nullable/pipe(transform) до сути схемы. */
function sut(s) {
  for (let d = def(s); d; d = def(s)) {
    if (['optional', 'nullable', 'default', 'prefault', 'readonly', 'catch', 'nonoptional'].includes(d.type)) s = d.innerType;
    else if (d.type === 'pipe') s = def(d.in).type === 'transform' ? d.out : d.in;
    else if (d.type === 'lazy') s = d.getter();
    else return s;
  }
  return s;
}
const formatStroki = (s) => (def(s).checks ?? []).some((c) => def(c)?.check === 'string_format');

/** Русские строки карточки по схеме: { 'bloki.0.tekst': '…' }. */
export function perevodimyeStroki(d, skhema) {
  const out = {};
  const obhod = (v, s, p, kluch) => {
    s = sut(s);
    const t = def(s)?.type;
    if (!t || t === 'record' || t === 'unknown' || t === 'any' || v == null) return;
    if (t === 'union') {
      // Сырая карточка не всегда проходит схему целиком: src факта и кадра ставит загрузчик позже (poIstochniku, карточки
      // картин). Тогда вариант — по виду значения (массив ↔ array), а не первый: fakty: [блок] шли по схеме одного блока,
      // и все факты 10 январских дней искусства выпадали из перевода (О2 п.4, r1141-p4, 08.12.2026).
      const opc = def(s).options;
      const vid = (o) => (def(sut(o))?.type === 'array') === Array.isArray(v);
      const var_ = opc.find((o) => o.safeParse(v).success) ?? opc.find(vid) ?? opc[0];
      return obhod(v, var_, p, kluch);
    }
    if (t === 'string') {
      if (typeof v === 'string' && KIR.test(v) && !formatStroki(s) && !NE_PEREVODIT_KLYUCHI.has(kluch)) out[p] = v;
      return;
    }
    if (t === 'array' && Array.isArray(v)) return v.forEach((x, i) => obhod(x, def(s).element, `${p}.${i}`, kluch));
    if (t === 'tuple' && Array.isArray(v)) return v.forEach((x, i) => obhod(x, def(s).items[i] ?? def(s).rest, `${p}.${i}`, kluch));
    if (t === 'object' && typeof v === 'object' && !Array.isArray(v)) {
      if (v.yazyk && v.yazyk !== 'ru') return;
      for (const [k, x] of Object.entries(v)) if (def(s).shape[k]) obhod(x, def(s).shape[k], p ? `${p}.${k}` : k, k);
    }
  };
  obhod(d, skhema, '', '');
  return out;
}

/** Схема дня музея, если она описана своим файлом src/lib/dni-<музей>.mjs (export skhema…); нет своего файла — схема
 *  из общего списка SKHEMY (src/lib/dni-shablon.mjs: у изобретений схема там, Р1003); нет и там — общая схема шаблона дня (Р1179). */
export async function skhemaMuzeya(muzei) {
  const f = new URL(`./dni-${muzei}.mjs`, import.meta.url);
  if (!fs.existsSync(f)) return (await import('./dni-shablon.mjs')).skhemaDnya(muzei);
  const m = await import(f.href);
  return Object.entries(m).find(([k]) => k.startsWith('skhema'))?.[1] ?? null;
}

const ekran = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Строка → куски [{ t, p }]: p — переводить ли кусок. Шифры и слова spisok (ne_perevodit) — p:false,
 *  у html теги, <style>/<script> — p:false, текст атрибута — a:true (перевод — без прямых кавычек). Куски без букв — p:false. Склеить обратно — kuski.map(t).join(''). */
export function kuski(tekst, spisok = []) {
  const slova = [...new Set(spisok.filter((s) => typeof s === 'string' && s.trim()))].sort((a, b) => b.length - a.length);
  const ne = new RegExp([...(slova.length ? [`(?:${slova.map(ekran).join('|')})`] : []), SHIFRY.source].join('|'), 'giu');
  const out = [];
  const tekstovyy = (t, a = false) => {
    let i = 0;
    for (const m of t.matchAll(ne)) { out.push({ t: t.slice(i, m.index), p: true, a }, { t: m[0], p: false }); i = m.index + m[0].length; }
    out.push({ t: t.slice(i), p: true, a });
  };
  const html = /<[a-z][^>]*>/i.test(tekst);
  if (!html) tekstovyy(tekst);
  else for (const k of tekst.split(/(<style\b[\s\S]*?<\/style>|<script\b[\s\S]*?<\/script>|<[^>]*>)/i)) {
    if (!k.startsWith('<')) tekstovyy(k);
    else if (/^<(style|script)\b/i.test(k)) out.push({ t: k, p: false });
    // в теге текст для читателя — только переводимые атрибуты (alt, title, placeholder, aria-label, label, data-license — права кадра
    // в ленте, Р1021): остальное дословно
    else k.split(/(\b(?:alt|title|placeholder|aria-label|label|data-license)=")([^"]*)(")/i).forEach((x, i) => (i % 4 === 2 ? tekstovyy(x, true) : out.push({ t: x, p: false })));
  }
  // края куска (пробелы, знаки) — не в модель: обрывок «галерея,» модель додумывает, «галерея» — нет
  return out.flatMap((k) => {
    if (!k.p || !BUKVA.test(k.t)) return [{ t: k.t, p: false }];
    const m = k.t.match(/^([\s,;:·—–-]*)([\s\S]*?)([\s,;:·—–(-]*)$/u);
    return [{ t: m[1], p: false }, { t: m[2], p: true, a: k.a }, { t: m[3], p: false }].filter((x) => x.t);
  });
}

// Р1021: библиография — на языке оригинала (мировая норма: Chicago Manual of Style, 17 изд., §14.92 ,
// ГОСТ Р 7.0.100 — описание на языке документа): в названии источника и ссылке удара (sources.N.title, fakty.N.udary.N.stranica)
// русское слово, оставшееся в переводе как в подлиннике (автор «О. С. Щенникова», название статьи), — не брак.
const BIBLIOGRAFIYA = /(?:^|\.)(?:sources\.\d+\.title|udary\.\d+\.stranica)$/;
/** Дословные куски строки k для проверки перевода на кириллицу: шифры, ne_perevodit, теги — и в библиографии слова подлинника.
 *  Длинные первыми: кусок «"» иначе ломает тег. */
export function doslovnye(ru, k, spisok = []) {
  const out = kuski(ru, spisok).filter((c) => !c.p && c.t).map((c) => c.t);
  if (BIBLIOGRAFIYA.test(k)) out.push(...(ru.match(/[а-яё][а-яё-]*/giu) ?? []));
  return [...new Set(out)].sort((a, b) => b.length - a.length);
}
