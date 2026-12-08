// Готовность перевода дня (п. 147): машина перевода (scripts/perevod-dnya.mjs) пишет в файл дня
// src/data/perevod/<код>/<музей>-<ММ-ДД>.json (папка на язык, perevod-papki.mjs) раздел _gotovo: { "<код>": "ГГГГ-ММ-ДД" } — языки, на которые день
// переведён целиком и без устаревших строк, и дата перевода (docs/perevod-standart.md, п. 147).
// Страница дня без перевода на другом языке не показывается: ни пометки hreflang, ни адреса в getStaticPaths
// будущих языковых страниц дня — их отбирать через estPerevod(). Русский — всегда (язык оригинала).
// Файл дня читается по требованию, в памяти остаётся только _gotovo (Р1127, 07.12.2026): прежний import.meta.glob
// с eager встраивал в сборку все файлы переводов разом — память росла с каждой переводной страницей, выкладка 07.12
// упала «heap out of memory». Как в мире — ссылки в заявке, раздел «Как это делают в мире».
import { poUmolchaniyu } from './yazyki.mjs';
import { brakYazyka } from './yazyk-perevoda.mjs';
import { PAPKA_DNYA, chitat } from './perevod-papki.mjs';

const gotovo = new Map();

/** Языки дня с датой перевода: { en: '2026-11-10', … }; русского в списке нет — он оригинал. */
export function yazykiDnya(muzei, key) {
  const id = `${muzei}-${key}`;
  if (!gotovo.has(id)) gotovo.set(id, chitat(PAPKA_DNYA, id)?._gotovo ?? {});
  return gotovo.get(id);
}

/** Есть ли день на языке code: русский — всегда, прочие — только с готовым переводом, у которого title, h1 и description
 *  на этом языке (Р1032 мера 6, src/lib/yazyk-perevoda.mjs): не тот язык — ни флага, ни пометки hreflang. */
export const estPerevod = (muzei, key, code) => code === poUmolchaniyu || code === 'x-default'
  || (code in yazykiDnya(muzei, key) && !brakYazyka(muzei, key, code).length);
