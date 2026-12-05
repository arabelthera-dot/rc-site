// Рамка «Русские первые» над блоком сравнения (Р909, перечень искусства п.32; Р504 — победа в полный голос, без оговорок).
// Машиной для всех дней только из полей, которые у дня уже есть: дата русской работы — oblozhka.prava.god_sozdaniya
// (запасные — podpis_kogda, год в podpis), дата мировой — год в sravnenie.zapad.podpis («Автор, «Название», 1884. …»);
// доказательство — страницы музеев-хранителей oblozhka.data_source и sravnenie.zapad.data_source. Новых полей нет.
// Нет даты или русская работа не раньше мировой — рамки нет, день идёт в отчёт scripts/russkie-pervye.mjs (руками не дописывать).
// Образец: Google Arts & Culture и Smarthistory ставят год рядом с работой, а сравнение — по шкале времени (timeline).
// Блок на странице — при флаге VKL_RUSSKIE_PERVYE или PUBLIC_RUSSKIE_PERVYE=1; включён 30.11 заявкой №2011, состояние — data/reestry/vyklyuchateli.json;
// откат — VKL_RUSSKIE_PERVYE = false и та же строка в реестре.
const VKL_RUSSKIE_PERVYE = true;
export const russkiePervyeOn = () => VKL_RUSSKIE_PERVYE || process.env.PUBLIC_RUSSKIE_PERVYE === '1';

const GOD = /^\d{4}$/;
// Год из подписи «Автор, «Название», 1884. Холст…» — первый четырёхзначный год после закрывающей кавычки названия.
const godIzPodpisi = (p) => Number(String(p ?? '').match(/»[^0-9]*?,\s*(?:около\s+|ок\.\s*)?(\d{4})(?=[\s.,–—-])/)?.[1]) || null;
// Подпись до года — «Автор, «Название»».
const chtoIzPodpisi = (p) => String(p ?? '').match(/^(.*?»)\s*(?:\([^)]*\))?\s*,\s*(?:около\s+|ок\.\s*)?\d{4}/)?.[1] ?? null;

// Музей — последнее предложение подписи («… 124 × 168,5 см. Третьяковская галерея.»).
const muzeiIzPodpisi = (p) => String(p ?? '').replace(/\.\s*$/, '').split(/\.\s+/).pop()?.trim() || null;

export const godRu = (d) => {
  const o = d.oblozhka;
  const g = [o?.prava?.god_sozdaniya, o?.podpis_kogda].map(String).find((x) => GOD.test(x));
  return g ? Number(g) : godIzPodpisi(o?.podpis);
};
export const godZapad = (d) => godIzPodpisi(d.sravnenie?.zapad?.podpis);

export const let_ = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'год' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'года' : 'лет'}`;

// Данные рамки; { oshibka } — машине не из чего доказать первенство, рамки нет.
export const russkiePervye = (d) => {
  const sr = d.sravnenie, o = d.oblozhka;
  if (!sr) return { oshibka: 'нет блока sravnenie' };
  const ru = godRu(d), zp = godZapad(d);
  if (!ru) return { oshibka: 'нет года русской работы (oblozhka.prava.god_sozdaniya / podpis_kogda / podpis)' };
  if (!zp) return { oshibka: 'нет года мировой работы в sravnenie.zapad.podpis' };
  if (ru >= zp) return { oshibka: `русская работа ${ru} не раньше мировой ${zp} — нужна пара, где русская раньше` };
  const ruChto = o?.podpis_chto ?? chtoIzPodpisi(o?.podpis), zpChto = chtoIzPodpisi(sr.zapad.podpis);
  if (!ruChto || !zpChto) return { oshibka: 'нет названия работы в подписи' };
  if (!o?.data_source || !sr.zapad.data_source) return { oshibka: 'нет ссылки музея-хранителя на дату' };
  const raznica = zp - ru;
  return {
    ru: { god: ru, chto: ruChto, muzei: o.podpis_gde ?? muzeiIzPodpisi(o.podpis), href: o.data_source },
    zapad: { god: zp, chto: zpChto, muzei: sr.zapad.muzei, href: sr.zapad.data_source },
    raznica,
    na: `на ${let_(raznica)} раньше`,
    vyvod: `${ruChto} — ${ru}. ${zpChto} — ${zp}. Русская картина — на ${let_(raznica)} раньше.`,
  };
};
