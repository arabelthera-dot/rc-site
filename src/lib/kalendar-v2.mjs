// Календарь музея v2 — копия platform/catalog/calendar/<музей>-v2.json из AI_Projects (репозиторий закрыт, CI rc-site
// его не видит; копию обновляет `node scripts/check-facts-iskusstvo.mjs --kopiya`). Отсюда год и название картины
// дня — для намёка «Вернись завтра» (DenZavtra.astro, kalendar-dney.js.ts) и машинной проверки фактов (f1b, Р928).
// Год события дня (d.year — у искусства это часто день рождения художника) годом картины не печатается:
// на 01-01 намёк печатал у «Тройки» год рождения Перова под видом года картины 1866.
import iskusstvo from '../data/kalendar/iskusstvo-v2.json' with { type: 'json' };

const KALENDARI = { iskusstvo };

export const kalendarV2 = (museum) => KALENDARI[museum];
export const zapisV2 = (museum, key) => KALENDARI[museum]?.days.find((d) => d.date === key);
// Дата картины — та часть подписи, где есть четыре цифры: «Василий Перов, 1866, Государственная Третьяковская
// галерея» → «1866», «…, 1884–1887, …» → «1884–1887», «…, около 1916, …» → «около 1916»; без года — undefined.
export const godKartiny = (zapis) => String(zapis?.attribution ?? '').split(',').map((s) => s.trim()).find((s) => /\d{4}/.test(s));
// Годы, которыми картину можно подписать: «1884–1887» → [1884, 1885, 1886, 1887], «1840-е» → 1840…1849.
export function godyKartiny(zapis) {
  const g = godKartiny(zapis); if (!g) return [];
  const chisla = [...g.matchAll(/\d{4}/g)].map((m) => +m[0]);
  const ot = chisla[0]; const doo = /-е/.test(g) && chisla.length === 1 ? ot + 9 : chisla.at(-1);
  return Array.from({ length: doo - ot + 1 }, (_, i) => ot + i);
}
// Сравнение названий: без регистра, ё = е, без кавычек, мягких переносов и лишних пробелов (как normalize в check-facts.mjs).
export const norm = (t) => String(t ?? '').replace(/\u00ad/g, '').replace(/ё/g, 'е').replace(/Ё/g, 'Е')
  .replace(/[«»„“”"]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
// Год в скобках у названия в намёке на завтра: у музея с календарём v2 — год картины, и только если в названии дня
// стоит название картины из v2 (заготовки старого календаря ждут перехода — им года нет); иначе — год события дня.
export function godNameka(museum, key, year, title) {
  if (!KALENDARI[museum]) return year;
  const z = zapisV2(museum, key);
  return z && norm(title).includes(norm(z.title)) ? godKartiny(z) : undefined;
}
