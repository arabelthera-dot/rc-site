// Добавки страницы дня музея искусства (Р928, находка 10, сравнение с Google Arts & Culture, Rijksmuseum, Met, DailyArt):
// «Поделиться» ВКонтакте, Одноклассники, Telegram; скачать снимок картины в общественном достоянии с подписью
// «название — автор — музей — лицензия»; связи по данным календаря «этот художник ещё» и «та же тема в другие дни»;
// архив с поиском (страница /muzei/<музей>/arhiv/); установка на телефон и напоминание «картина дня» (PWA).
// Каждая добавка — свой флаг-список музеев в src/data/nastroyki.json, пустой — выключено.
import nastroyki from '../data/nastroyki.json' with { type: 'json' };
import temy from '../data/temy.json' with { type: 'json' };
import iskusstvo from '../data/kalendar/iskusstvo-v2.json' with { type: 'json' };

const KALENDARI = { iskusstvo };

export function vklyucheno(flag, museum) {
  const spisok = nastroyki[flag];
  return Array.isArray(spisok) && spisok.includes(museum);
}

export const SAYT = 'https://russian-civilization.ru';

// Простые ссылки соцсетей, без чужих скриптов на странице.
export function podelitsya({ url, title, image }) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const i = image ? encodeURIComponent(image) : '';
  return [
    { id: 'vk', label: 'ВКонтакте', href: `https://vk.com/share.php?url=${u}&title=${t}${i ? `&image=${i}` : ''}` },
    { id: 'ok', label: 'Одноклассники', href: `https://connect.ok.ru/offer?url=${u}&title=${t}${i ? `&imageUrl=${i}` : ''}` },
    { id: 'tg', label: 'Telegram', href: `https://t.me/share/url?url=${u}&text=${t}` },
  ];
}

// Картина дня — только из своей карточки дня (Р1016): карточка картины kk, поля обложки, затем подпись обложки
// «Автор, «Название», год. … Музей, инв. …», затем h1. Календарь музея — расписание, а не запись дня: день переделали
// (01-14: «Святая Русь» Нестерова → «Снегурочка» Васнецова), календарь отстал — его название и художник чужие.
const MUZEY = /(музе|галере|эрмитаж|кремл|собрани)/i;
export function kartinaDnya(d, kk) {
  const o = d?.oblozhka ?? {};
  const podpis = String(o.podpis ?? '');
  const i = podpis.indexOf('«');
  const izPodpisi = i >= 0 ? /«([^»]+)»/.exec(podpis.slice(i))?.[1] : undefined;
  const izH1 = /^«([^»]+)»$/.exec(String(d?.lead?.h1 ?? '').trim())?.[1];
  const avtorPodpisi = i > 0 ? podpis.slice(0, i).replace(/[\s,.]+$/, '') : '';
  const muzeyPodpisi = podpis.split(/\.\s+/).find((x) => MUZEY.test(x))?.replace(/,\s*(инв|[А-ЯЁ]{1,3}-\d).*$/, '');
  const str = (x) => String(x ?? '').trim() || null;
  return {
    nazvanie: str(kk?.nazvanie ?? izPodpisi ?? izH1),
    avtor: str(o.prava?.avtor ?? kk?.avtor ?? avtorPodpisi),
    hranitel: str(o.hranitel ?? kk?.hranitel ?? muzeyPodpisi),
  };
}

// Скачать снимок — только у произведения в общественном достоянии: лицензия карточки начинается
// с «общественное достояние», автор умер не позже чем 71 год назад (ГК РФ ст. 1281: 70 лет после года смерти),
// есть снимок большого размера (zum). Права на сам снимок проверены при сборке карточки (стандарт museum-art).
// Название, автор и музей-хранитель — только своего дня (kartinaDnya), календарь не берётся.
export function skachat(d, god = new Date().getFullYear(), kk) {
  const o = d?.oblozhka;
  const src = d?.zum?.src;
  const lic = String(o?.license ?? '').trim();
  const smert = Number(o?.prava?.god_smerti_avtora ?? /умер в (\d{4})/.exec(lic)?.[1]);
  if (!src || !/^общественное достояние/i.test(lic) || !smert || smert > god - 71) return null;
  const { nazvanie, avtor, hranitel } = kartinaDnya(d, kk);
  const podpis = [nazvanie ? `«${nazvanie}»` : '', avtor, hranitel, lic].filter(Boolean).join(' — ');
  const imya = src.split('/').pop();
  return { href: src, podpis, imya, width: d.zum?.width, height: d.zum?.height };
}

// Художник дня из attribution календаря: первая часть до запятой или точки с запятой.
// «Рублев Андрей» и «Андрей Рублёв» — один человек: ё→е, слова по алфавиту.
const NE_LICO = /^(икон|новгород|москва|русская икона|неизвестн)/i;
export function hudozhnik(attribution) {
  const imya = String(attribution ?? '').split(/[,;]/)[0].trim();
  if (!imya || NE_LICO.test(imya)) return null;
  return imya;
}
export function klyuchHudozhnika(imya) {
  return imya.toLowerCase().replace(/ё/g, 'е').split(/\s+/).filter(Boolean).sort().join(' ');
}

// Жанровые темы картин — дополнение к общим темам temy.json, только для связей внутри музея искусства.
const ZHANRY = [
  { id: 'more', nazvanie: 'Море', slova: ['мор[еяюь]', 'морск', 'волн', 'прибо'] },
  { id: 'portret', nazvanie: 'Портрет', slova: ['портрет'] },
  { id: 'detstvo', nazvanie: 'Детство', slova: ['детств', 'ребён', 'ребен', 'девочк', 'мальчик', 'дет(и|ей|ям)'] },
  { id: 'vesna', nazvanie: 'Весна', slova: ['весн', 'грач', 'половод'] },
  { id: 'leto', nazvanie: 'Лето', slova: ['летн', 'лет[оау]\\b', 'сенокос', 'жатв'] },
  { id: 'osen', nazvanie: 'Осень', slova: ['осен'] },
  { id: 'prazdnik', nazvanie: 'Праздник и ярмарка', slova: ['праздн', 'ярмар', 'маслениц', 'рождеств', 'ёлк', 'ёлоч', 'гуляни'] },
  { id: 'avangard', nazvanie: 'Авангард', slova: ['авангард', 'кубизм', 'кубофутур', 'футуризм', 'супремат'] },
];
const TEMY = [...temy.temy, ...ZHANRY].map((t) => ({
  id: t.id, nazvanie: t.nazvanie, re: t.slova.map((s) => new RegExp(s, 'iu')),
}));

export function temyDnya(den) {
  const tekst = [den.title, den.hook, den.povod].filter(Boolean).join(' ');
  return TEMY.filter((t) => t.re.some((r) => r.test(tekst)));
}

// Дни календаря, ближайшие к дню key по кругу года (без него самого), не больше n.
function blizhayshie(dni, key, n) {
  const nomer = (k) => dni.findIndex((x) => x.date === k);
  const i = nomer(key);
  const vsego = dni.length;
  return dni
    .map((x, j) => ({ x, r: Math.min(Math.abs(j - i), vsego - Math.abs(j - i)) }))
    .filter((v) => v.r > 0)
    .sort((a, b) => a.r - b.r)
    .slice(0, n)
    .map((v) => v.x)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Дни музея для связей: календарь, но у дня со своей карточкой (src/content/dni-shablon) название, художник и хук —
// из карточки (Р1016); повод календаря остаётся, только если календарь о той же картине.
export function dniMuzeya(museum, kartochkiDnya = []) {
  const svoi = new Map(kartochkiDnya.filter((c) => c.muzei === museum).map((c) => [c.key, c]));
  return (KALENDARI[museum]?.days ?? []).map((x) => {
    const c = svoi.get(x.date);
    if (!c) return x;
    const k = kartinaDnya(c);
    const ta = k.nazvanie && k.nazvanie === x.title;
    return { date: x.date, title: k.nazvanie ?? x.title, attribution: k.avtor ?? '', hook: c.lead?.hook ?? '', ...(ta ? { povod: x.povod } : {}) };
  });
}

export function svyazi(museum, key, n = 6, kartochkiDnya = []) {
  const dni = dniMuzeya(museum, kartochkiDnya);
  const den = dni.find((x) => x.date === key);
  if (!den) return { hudozhnik: null, temy: [] };
  const imya = hudozhnik(den.attribution);
  let poHudozhniku = null;
  if (imya) {
    const k = klyuchHudozhnika(imya);
    const te = dni.filter((x) => { const h = hudozhnik(x.attribution); return h && klyuchHudozhnika(h) === k; });
    const dni2 = blizhayshie(te, key, n);
    if (dni2.length) poHudozhniku = { imya, dni: dni2 };
  }
  const poTemam = temyDnya(den)
    .map((t) => ({ nazvanie: t.nazvanie, id: t.id, dni: blizhayshie(dni.filter((x) => x.date === key || temyDnya(x).some((u) => u.id === t.id)), key, n) }))
    .filter((t) => t.dni.length)
    .slice(0, 2);
  return { hudozhnik: poHudozhniku, temy: poTemam };
}

// Весь год музея для архива: дата, название, художник, ключ художника для выбора.
export function arhiv(museum) {
  return (KALENDARI[museum]?.days ?? []).map((x) => {
    const h = hudozhnik(x.attribution);
    return { date: x.date, title: x.title, attribution: x.attribution, hudozhnik: h, klyuch: h ? klyuchHudozhnika(h) : '' };
  });
}

export function estKalendar(museum) {
  return Boolean(KALENDARI[museum]);
}
