// Слой «за 2 минуты» и короткий путь «5 минут» (Р909, перечень искусства п.15) — для всех дней Музея искусств машиной,
// только из полей, которые у дня уже есть: lead, fakty, stavka, zum, story, result. Новых полей нет, руками не заполняется.
// Образцы: DailyArt («one piece of fine art… you just need two minutes»), маршруты Лувра по времени, «5 главных фактов».
// Выключатель — PUBLIC_DVE_MINUTY=0 (сборка без слоя); по умолчанию включён.
import { stroka, sChislom } from './yazyki.mjs';
export const dveMinutyOn = () => process.env.PUBLIC_DVE_MINUTY !== '0';

// Основы слов (первые 5 букв слов от 5 букв) — для сверки факта с ответом ставки.
const osnovy = (t) => new Set((String(t ?? '').replace(/<[^>]+>/g, ' ').toLowerCase().replace(/ё/g, 'е').match(/[а-я]{5,}/g) ?? []).map((w) => w.slice(0, 5)));
// Общие слова, которые ответа не выдают.
const OBSCHIE = new Set(['чтобы', 'котор', 'потом', 'после', 'когда', 'тольк', 'всего']);
// Текст называет верный вариант ставки: в нём половина основ варианта без слов вопроса (Р928 п.8: ответ не раньше ставки).
// Так прячутся пункты «Порядка» и факты до ответа — src/layouts/DenObshchiy.astro, класс posle-stavki.
export const nazyvaetOtvet = (t, st) => {
  const v = osnovy(st?.vopros), f = osnovy(t);
  const variant = [...osnovy(st?.varianty?.[st?.verno])].filter((o) => !v.has(o) && !OBSCHIE.has(o));
  return variant.length > 0 && variant.filter((o) => f.has(o)).length >= Math.ceil(variant.length / 2);
};
// Факт выдаёт ответ ставки, если в нём ≥2 основы из разбора, которых нет в самом вопросе, или он называет верный вариант.
export const vydayotStavku = (u, st) => {
  if (!st?.razbor) return nazyvaetOtvet(u.summary, st);
  const v = osnovy(st.vopros), otvet = [...osnovy(st.razbor)].filter((o) => !v.has(o));
  const f = osnovy(u.summary);
  return otvet.filter((o) => f.has(o)).length >= 2 || nazyvaetOtvet(u.summary, st);
};

// Три главных факта: из первого блока фактов (без posle — он и есть «Десять фактов»), по порядку автора;
// сначала факты с документом, «мнение» — только если документальных меньше трёх; факт, выдающий ответ ставки, — не берётся.
export const triFakta = (d) => {
  const bloki = [d.fakty ?? []].flat();
  const b = bloki.find((x) => !x.posle) ?? bloki[0];
  const udary = (b?.udary ?? []).filter((u) => u.summary && !vydayotStavku(u, d.stavka));
  const dok = udary.filter((u) => u.pometka !== 'мнение');
  const vse = dok.length >= 3 ? dok : udary;
  const id = new Set(vse.slice(0, 3).map((u) => u.id ?? u.summary));
  return { blok: b?.id, fakty: udary.filter((u) => id.has(u.id ?? u.summary)).slice(0, 3) };
};

const tochek = (n, code = 'ru') => code !== 'ru' ? sChislom(code, 'dmTochek', n, 'dmTochekFormy') : `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'золотая точка' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'золотые точки' : 'золотых точек'}`;

// Путь «5 минут»: обложка → зум → главная тайна (история дня) → итог; шага нет на странице — он пропускается.
// Название шага — заголовок блока, куда ведёт ссылка (h2 зума, истории, итога), число — то, что блок пишет сам (Р1010):
// у зума с игрой «Найди деталь» (zum.detali) — строка её кнопки, иначе — число золотых точек на картине.
const zumP = (z, code) => z.detali?.celi?.length
  ? stroka(code, 'iskNaydiDetal').replace('{n}', z.detali.celi.length).replace('{s}', z.detali.sekund)
  : z.sparks?.length ? `${tochek(z.sparks.length, code)}${stroka(code, 'dmDetaliVblizi')}` : stroka(code, 'dmKartinaVblizi');
export const put5 = (d, { bez, code = 'ru' } = {}) => [
  d.oblozhka && { href: '#hero', t: stroka(code, 'dmOblozhka'), p: stroka(code, 'dmOblozhkaP') },
  d.zum && { href: '#zoom', t: d.zum.h2 || stroka(code, 'dmZum'), p: zumP(d.zum, code) },
  d.story && { href: '#story', t: d.story.h2 || stroka(code, 'dmTayna'), p: d.story.kicker ?? '' },
  !bez && d.result && { href: '#result', t: d.result.h2 || stroka(code, 'dmItog'), p: stroka(code, 'dmBally') },
].filter(Boolean);

// Данные слоя; null — слою не из чего собраться (меньше трёх фактов), блока нет.
export const dveMinuty = (d, opts = {}) => {
  if (!dveMinutyOn()) return null;
  const { blok, fakty: tri } = triFakta(d);
  // Р1191 п.19: строки dve_minuty карточки — вместо трёх фактов машины
  const fakty = d.dve_minuty?.length ? d.dve_minuty.map((summary) => ({ summary })) : tri;
  if (fakty.length < 3 && !d.dve_minuty?.length) return null;
  return { fakty, blok, stavka: d.stavka?.vopros ? d.stavka : null, put: put5(d, opts) };
};
