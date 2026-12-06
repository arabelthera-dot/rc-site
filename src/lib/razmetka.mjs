// Проверка разметки schema.org (Д5 плана сайта, 20.10.2026): офлайн, по спецификации, без кабинетов Google и Яндекса.
// Синтаксис JSON-LD + обязательные и рекомендуемые поля по типам: schema.org (типы и их свойства) и правила
// расширенных результатов Google (Article: headline, image, author.name, datePublished/dateModified в ISO 8601;
// Organization: name, url, logo). Длину headline не проверяем: прежнего предела 110 знаков у Google больше нет —
// «Consider using a concise title, as long titles may be truncated» (https://developers.google.com/search/docs/appearance/structured-data/article,
// сверено 20.10.2026, ред. 08.09.2026); Яндекс тип Article для сниппетов не поддерживает и длину не задаёт
// (https://yandex.ru/support/webmaster/ru/schema-org/what-is-schema-org). Адрес url разметки страницы должен совпадать с canonical — иначе поисковик
// приписывает разметку чужой странице. Сборка только предупреждает (src/integrations/zakon.mjs).
import { kadrLd } from './prava-ld.mjs';

const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const ABS = /^https?:\/\/[^\s]+$/;
const LD = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;

// Обязательное по типу: [свойство, проверка, что сказать]
const est = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
const imya = (v) => typeof v === 'string' ? v.trim() !== '' : est(v?.name);
const PRAVILA = {
  WebSite: [['name', est], ['url', est]],
  Organization: [['name', est], ['url', est]],
  Museum: [['name', est], ['url', est]],
  WebPage: [['url', est]],
  CollectionPage: [['name', est], ['url', est]],
  Event: [['name', est], ['startDate', est]],
  // schema.org обязательных полей не задаёт, расширенного результата Google для VisualArtwork нет (p3-schema-org):
  // без image — только картина дня #kartina: у черновика картинки на странице нет (у шаблона kartinaLd без кадра узла не строит).
  VisualArtwork: [['name', est], ['image', (v, u) => est(v) || /#kartina$/.test(u['@id'] ?? ''), 'нет image']],
  Article: [['headline', est], ['image', est], ['author', imya, 'author без name'], ['publisher', imya, 'publisher без name'],
    ['datePublished', est], ['dateModified', est]],
};

/** Проблемы разметки одной страницы: массив строк (пусто — всё в порядке). canonical — адрес страницы. */
export function proverkaRazmetki(html, canonical) {
  const bedy = [];
  const bloki = [...html.matchAll(LD)];
  if (!bloki.length) return ['нет JSON-LD'];
  for (const [, tekst] of bloki) {
    let data;
    try { data = JSON.parse(tekst); } catch (e) { bedy.push(`синтаксис JSON-LD: ${e.message}`); continue; }
    for (const u of [data].flat()) {
      const tip = [u?.['@type']].flat()[0];
      if (!tip) { bedy.push('узел без @type'); continue; }
      if (!/^https?:\/\/schema\.org\/?$/.test(u['@context'] ?? '')) bedy.push(`${tip}: @context не https://schema.org`);
      for (const [svoystvo, ok, chto] of PRAVILA[tip] ?? []) if (!ok(u[svoystvo], u)) bedy.push(`${tip}: ${chto ?? `нет ${svoystvo}`}`);
      for (const k of ['datePublished', 'dateModified', 'startDate', 'endDate']) if (est(u[k]) && !(ISO.test(u[k]) || /^\d{4}(-\d{2})?$/.test(u[k]))) bedy.push(`${tip}: ${k} не ISO 8601 («${u[k]}»)`);
      for (const k of ['url', 'image', 'logo', 'license']) for (const v of [u[k]].flat()) {
        const s = typeof v === 'object' && v ? v.url ?? v.contentUrl : v;
        if (est(s) && !ABS.test(s)) bedy.push(`${tip}: ${k} не абсолютный адрес («${s}»)`);
      }
      // Разметка этой страницы (не вложенный музей/сайт) — о её адресе
      if (canonical && u.url && ['WebPage', 'CollectionPage', 'Article'].includes(tip) && u.url !== canonical) bedy.push(`${tip}: url ${u.url} ≠ canonical ${canonical}`);
    }
  }
  return bedy;
}

export const canonicalIz = (html) => /<link[^>]*rel=["']?canonical["']?[^>]*href=["']([^"']+)["']/i.exec(html)?.[1];

// Событие и произведения дня (Д5, пакет 3 описи 22.10.2026) — один построитель на оба шаблона дня (Base.astro и
// full-pages.mjs). Event — само событие дня: startDate из ключа ММ-ДД и года карточки; год-промежуток («1943–1944») —
// годы начала и конца без дня; года нет или он словами («XII век») — узла нет. VisualArtwork — настоящие кадры дня
// у музеев, где кадр сам произведение (живопись, карикатура); сгенерированное и реконструкции — не произведения.
const VID_PROIZVEDENIYA = { iskusstvo: 'живопись', karikatura: 'карикатура' };
const god = (y) => String(y).padStart(4, '0');

// День — само произведение (Р937, 30.11.2026): дата дня у искусства — повод (день рождения художника, праздник), а не дата
// картины; Event «1918-01-01» был бы неправдой — разметка такого дня только VisualArtwork (kartinaLd, proizvedeniyaLd).
const BEZ_SOBYTIYA = new Set(['iskusstvo']);

export function sobytieLd({ museum, title, year, key, url, image }) {
  if (BEZ_SOBYTIYA.has(museum) || !title || year == null || year === '') return undefined;
  const odin = /^\d{1,4}$/.exec(String(year).trim()), dva = /^(\d{3,4})\s*[–—-]\s*(\d{3,4})$/.exec(String(year).trim());
  if (!odin && !dva) return undefined;
  const dates = odin ? { startDate: `${god(odin[0])}-${key}` } : { startDate: god(dva[1]), endDate: god(dva[2]) };
  return { '@context': 'https://schema.org', '@type': 'Event', '@id': `${url}#sobytie`, name: title, ...dates, url,
    // Р396 п.2: картинка события — ImageObject с паспортом (карточка пересылки og/ — наша, CC BY), не голая строка.
    ...(image ? { image: typeof image === 'string' ? kadrLd({ src: image, license: /\/og\//.test(image) ? 'Русская цивилизация, CC BY 4.0' : '' }) : image } : {}) };
}

export function proizvedeniyaLd({ museum, images = [], url, absolyut }) {
  const artform = VID_PROIZVEDENIYA[museum];
  if (!artform) return [];
  return images.filter((i) => !i.generated && i.src && !/\.svg$/i.test(i.src)).map((i, n) => ({
    '@context': 'https://schema.org', '@type': 'VisualArtwork', '@id': `${url}#proizvedenie-${n + 1}`,
    name: i.caption, image: kadrLd({ src: absolyut(i.src), license: i.license ?? '', text: `${i.caption ?? ''}. ${i.credit ?? ''}` }), artform, creditText: i.credit, url }));
}

// Картина дня (Р937, 30.11.2026; https://schema.org/VisualArtwork, https://schema.org/Painting) — по обложке карточки
// шаблона: автор, год, техника, размер и музей из prava/hranitel, чего нет — из подписи формата museum-core
// «Автор, «Название», год. Техника. Размер. Музей.». Музей-хранитель — holdingArchive (свойство ArchiveComponent,
// schema.org для «где хранится предмет»). Права — одной строкой copyrightNotice, та же строка, что data-license обложки.
// Есть карточка картины (oblozhka.kartina, Р968 п.2) — автор, название, годы, техника, размер и номер из неё,
// подпись не разбирается; музей — свой hranitel обложки, если он есть (загрузчик иначе берёт его из карточки).
const sm = (v) => ({ '@type': 'QuantitativeValue', value: Number(v.replace(',', '.')), unitCode: 'CMT' });
const sBolshoy = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Картины галереи и сравнения (p3-schema-org, Р968 п.3) — та же подпись; у шаблона, где автор один на весь день,
// подпись без автора: ««Название», год. Музей.» — автора даёт avtor по умолчанию (художник обложки).
const GRAFIKA = /карандаш|офорт|литограф|гравюр|тушь|уголь|сангин|акварел|гуаш|пастел/i;
const PODPIS = /^([^«]+?),\s*«(.+?)»,\s*([^.]+)\.\s*(.*)$/;
// Хвост подписи без техники и размера — музей, только если похож на музей (не «Фрагмент», не «Эскиз»).
const MUZEY = /музе|галере|собрани|коллекци|лавр|собор/i;
const PODPIS_BEZ_AVTORA = /^«(.+?)»,\s*([^.]+)\.\s*(.*)$/;

/** creator — Person: avtor(imya) даёт узел с датами (src/lib/kartina-ld.mjs), без него — только имя.
 *  kartochka (Р968 п.2, src/data/kartiny) — поля картины из карточки вместо разбора подписи; узел тот же (#kartina). */
export function kartinaLd({ oblozhka: o, url, absolyut, id = 'kartina', avtor, avtorDnya, inLanguage, kartochka: k }) {
  const podpis = String(o?.podpis ?? '').trim();
  // Подпись с «…» в начале — без автора, даже если в названии запятая («Чаепитие в Мытищах, близ Москвы»).
  const b = !k && podpis.startsWith('«') && avtorDnya ? PODPIS_BEZ_AVTORA.exec(podpis) : null;
  const p = k ? [, k.avtor, k.nazvanie, k.gody, [k.tehnika, k.razmer].filter(Boolean).join('. ')]
    : b ? [b[0], avtorDnya, b[1], b[2], b[3]] : PODPIS.exec(podpis);
  if (!o?.src || !p) return undefined;
  const [, imya, name, god, rest] = p;
  const razmer = /(\d+(?:,\d+)?)\s*[×x]\s*(\d+(?:,\d+)?)\s*см\.?/.exec(rest);
  const tehnika = k ? k.tehnika ?? '' : rest.split(/\.\s+/)[0];
  const sTehnikoy = k ? Boolean(tehnika) && !/\d/.test(tehnika)
    : tehnika && !/\d/.test(tehnika) && (razmer || GRAFIKA.test(tehnika) || /холст|дерев|картон|масло|темпер/i.test(tehnika));
  const muzey = o.hranitel ?? k?.hranitel ?? o.muzei ?? (razmer ? rest.slice(razmer.index + razmer[0].length) : sTehnikoy ? rest.slice(tehnika.length) : MUZEY.test(rest) ? rest : '').replace(/^[\s.]+|\.\s*$/g, '');
  const goda = String(k ? god : o.prava?.god_sozdaniya ?? god).trim();
  const prava = o.license ? sBolshoy(o.license.trim()) : '';
  const grafika = sTehnikoy && GRAFIKA.test(tehnika);
  const kto = k ? imya : o.prava?.avtor ?? imya;
  const creator = /^неизвестн/i.test(kto) ? undefined : avtor ? avtor(kto, { smert: o.prava?.god_smerti_avtora }) : { '@type': 'Person', name: kto };
  return { '@context': 'https://schema.org', '@type': ['VisualArtwork', ...(grafika ? [] : ['Painting']), 'ArchiveComponent'], '@id': `${url}#${id}`, name,
    ...(k?.nomer ? { identifier: k.nomer } : {}), ...(creator ? { creator } : {}), ...(/^\d{4}$/.test(goda) ? { dateCreated: goda } : {}), artform: grafika ? 'графика' : 'живопись',
    ...(sTehnikoy ? { artMedium: tehnika } : {}), ...(razmer ? { height: sm(razmer[1]), width: sm(razmer[2]) } : {}),
    ...(muzey ? { holdingArchive: { '@type': ['Museum', 'ArchiveOrganization'], name: muzey } } : {}),
    image: { ...kadrLd({ src: absolyut(o.src), license: o.license ?? '', text: o.podpis }), ...(prava ? { copyrightNotice: prava } : {}) },
    ...(prava ? { copyrightNotice: prava } : {}), ...(o.data_source ? { sameAs: o.data_source } : {}),
    url, ...(inLanguage ? { inLanguage } : {}), mainEntityOfPage: url };
}
