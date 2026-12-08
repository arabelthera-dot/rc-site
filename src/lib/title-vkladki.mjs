// Заголовок вкладки ≤60 знаков (Р560, 05.11): Google показывает в выдаче около 60 знаков, остальное режет многоточием
// (developers.google.com/search/docs/appearance/title-link). Укорачивается только служебный хвост
// « — <полное имя музея> — Русская цивилизация»: сначала уходит имя музея, потом имя сайта. Название дня не трогается —
// если оно само длиннее 60, заголовок остаётся голым названием дня. og:title не меняется.
const SAYT = 'Русская цивилизация';
export const TITLE_MAX = 60;

export function titleVkladki(den, muzey, sayt = SAYT) {
  const varianty = [muzey && `${den} — ${muzey} — ${sayt}`, `${den} — ${sayt}`, den].filter(Boolean);
  return varianty.find((t) => t.length <= TITLE_MAX) ?? den;
}

// Заголовок вкладки дня под частый запрос (Р975 п.12): «1 января в истории России: <хук>» — как History.com
// «What Happened on December 1» и calend.ru. fraza — «<дата> в истории России» из строк языка (denVIstorii).
// Не влезает в TITLE_MAX — хук режется по слову с «…»; дата и фраза не режутся.
export function titleIstorii(fraza, hook) {
  const nachalo = `${fraza}: `;
  if (nachalo.length + hook.length <= TITLE_MAX) return nachalo + hook;
  const mesto = TITLE_MAX - nachalo.length - 1;
  const kusok = hook.slice(0, mesto + 1);
  const probel = kusok.lastIndexOf(' ');
  const h = (probel > 0 ? kusok.slice(0, probel) : hook.slice(0, mesto)).replace(/[\s,;:.!?—–-]+$/u, '');
  return `${nachalo}${h}…`;
}

// Переписать <title> готовой страницы: «день — музей — Русская цивилизация» → короче, если не влезает в 60.
export function ukorotitTitle(html, muzey) {
  return html.replace(/<title>([^<]*)<\/title>/i, (vse, t) => {
    if (t.length <= TITLE_MAX) return vse;
    let den = t;
    const hvost = ` — ${SAYT}`;
    if (den.endsWith(hvost)) den = den.slice(0, -hvost.length);
    if (muzey && den.endsWith(` — ${muzey}`)) den = den.slice(0, -(muzey.length + 3));
    if (den === t) return vse; // чужой формат — не трогаем
    return `<title>${titleVkladki(den, muzey)}</title>`;
  });
}
