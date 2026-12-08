// «Живая картина» — повторите позу героя (перечень п.18; образец — вызов Getty Museum Challenge, 2020:
// https://www.getty.edu/news/getty-artworks-recreated-with-household-items-by-creative-geniuses-around-the-world/).
// Посетитель повторяет позу героя картины тем, что есть дома, и снимает себя: картина просвечивает поверх камеры,
// чтобы встать так же; снимок кладётся рядом с картиной и сохраняется на этот телефон. Сервера нет, снимок никуда не уходит.
// Своего поля в карточке нет: картина — oblozhka.src (нет — zum.src). Надписей на снимке нет (Р18): подписи — вёрсткой.
// Обкатывается на образцах (Р1102): только дни DNI; остальные дни — без блока, байт в байт как раньше.
// 01-01..01-09 — под эталон 01-10..12 (п.34, Р1141).
// Флаг PUBLIC_POZA=0 выключает блок на всех днях (откат без правки кода).
// Игра — public/assets/iskusstvo-poza.js, вид — public/assets/iskusstvo-poza.css.

const DNI = { iskusstvo: ['01-01', '01-02', '01-03', '01-04', '01-05', '01-06', '01-07', '01-08', '01-09', '01-10', '01-11', '01-12', '01-13', '01-14', '01-15', '01-17', '01-20', '01-21', '01-22', '01-23', '01-24', '01-25', '01-26', '01-27', '01-28', '01-29', '01-30', '01-31'] };

export const pozaOn = (env = process.env) => env.PUBLIC_POZA !== '0';

/** Картина для «Живой картины» или null: { src, w, h, imya }. */
export function pozaDnya(d, env = process.env) {
  if (!pozaOn(env) || !DNI[d.muzei]?.includes(d.key)) return null;
  const k = d.oblozhka?.src ? d.oblozhka : d.zum;
  if (!k?.src || !k.width || !k.height) return null;
  return { src: k.src, w: k.width, h: k.height, imya: `zhivaya-kartina-${d.key}.jpg` };
}
