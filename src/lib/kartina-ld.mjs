// Картина дня в schema.org VisualArtwork (p3-schema-org, Р968 п.3; https://schema.org/VisualArtwork) — данные, которых
// нет в подписи: автор с годами жизни и картина дня-черновика из календаря v2. Отдельно от razmetka.mjs: тот читает и
// проверка сборки (src/integrations/razmetka.mjs), а здесь словарь и календарь.
import slovar from './slovar-dannye.mjs';
import { zapisV2, kalendarV2, norm } from './kalendar-v2.mjs';
import { kartinaLd } from './razmetka.mjs';

const GOD = /^\d{4}(-\d{2}-\d{2})?$/;
const lyudi = Object.entries(slovar).filter(([k]) => k.startsWith('lyudi:')).map(([, v]) => v);
// Основа слова для поиска в родительном падеже: «Владимир Стожаров» → «Влад», «Стож» («день рождения Владимира Стожарова»).
const osnova = (slovo) => slovo.slice(0, Math.max(3, Math.min(4, slovo.length - 1))).toLowerCase();

// Год рождения из повода календаря «день рождения Василия Перова, 21 декабря 1833 (2 января 1834)» — последний год
// (новый стиль); повод о другом человеке не подходит — все слова имени должны найтись в поводе.
function rozhdenieIzPovoda(museum, imya) {
  const slova = imya.split(/[\s-]+/).filter(Boolean);
  const d = (kalendarV2(museum)?.days ?? []).find((z) => /^день рождения/i.test(z.povod ?? '')
    && slova.every((s) => z.povod.toLowerCase().includes(osnova(s))));
  return d ? [...d.povod.matchAll(/\d{4}/g)].at(-1)?.[0] : undefined;
}

/** Person: имя, годы жизни (словарь lyudi, иначе повод календаря и год смерти из паспорта картины), sameAs — нормативная запись. */
export function avtorLd(imya, { museum = 'iskusstvo', smert } = {}) {
  const z = lyudi.find((l) => l.nazvanie === imya);
  const rozhdenie = String(z?.gody?.rozhdenie ?? rozhdenieIzPovoda(museum, imya) ?? '');
  const umer = String(z?.gody?.smert ?? smert ?? '');
  const ssylka = z?.normativ?.ssylka;
  return { '@type': 'Person', name: imya, ...(GOD.test(rozhdenie) ? { birthDate: rozhdenie } : {}), ...(GOD.test(umer) ? { deathDate: umer } : {}),
    ...(ssylka ? { sameAs: ssylka } : {}) };
}

/** Картины галереи (figures с vid kartina или без vid) и западная пара сравнения — VisualArtwork #proizvedenie-N.
 *  Автор подписей без автора — художник обложки: prava.avtor, иначе имя из её подписи «Автор, «Название», …». */
export function galereyaLd({ figures = [], sravnenie, oblozhka, url, absolyut, inLanguage }) {
  const avtorDnya = oblozhka?.prava?.avtor ?? /^([^«,]+),\s*«/.exec(String(oblozhka?.podpis ?? ''))?.[1]?.trim();
  // Западная пара — другой художник: автора обложки ей не подставлять.
  const kartiny = [...figures.filter((f) => !f.vid || f.vid === 'kartina').map((o) => [o, avtorDnya]), ...(sravnenie?.zapad ? [[sravnenie.zapad]] : [])];
  return kartiny.map(([o, a], n) => kartinaLd({ oblozhka: o, url, absolyut, id: `proizvedenie-${n + 1}`, avtor: avtorLd, avtorDnya: a, inLanguage }))
    .filter(Boolean);
}

/** Картина дня-черновика (Р937) по календарю v2: «Автор[, Автор…][, «Название»], дата, Музей[, уточнение]». Картинки на
 *  странице нет — и image нет; dateCreated — только один год (промежуток «1966–1967» и век словами schema.org как дата не примет).
 *  День направления («Импрессионизм»: три автора или два у «…изм» без названия картины) — не одна картина, узла нет.
 *  Страница не о картине календаря (в заголовке её названия нет, как в godNameka) — узла нет. */
export function kartinaKalendarLd({ museum, key, title, url, inLanguage }) {
  const z = zapisV2(museum, key);
  if (!z?.title || !norm(title).includes(norm(z.title))) return undefined;
  const chasti = String(z.attribution ?? '').replace(/\s*\([^)]*\)/g, '').split(/,\s*/).map((c) => c.trim()).filter(Boolean);
  const n = chasti.findIndex((c) => /\d{4}|век/i.test(c));
  const nazvanie = chasti.slice(0, Math.max(n, 0)).find((c) => /^«.*»$/.test(c))?.slice(1, -1);
  const avtory = (n < 0 ? [] : chasti.slice(0, n)).filter((c) => !/«|^неизвестн/i.test(c)).map((c) => avtorLd(c, { museum }));
  if (!nazvanie && (avtory.length >= 3 || (avtory.length === 2 && /изм$/i.test(z.title.trim())))) return undefined;
  const god = n < 0 ? '' : chasti[n];
  const hranitel = n < 0 ? '' : chasti.slice(n + 1).find((c) => /музе|галере|собор|объединени|лавр/i.test(c)) ?? '';
  return { '@context': 'https://schema.org', '@type': ['VisualArtwork', 'ArchiveComponent'], '@id': `${url}#kartina`, name: nazvanie ?? z.title,
    ...(avtory.length ? { creator: avtory.length === 1 ? avtory[0] : avtory } : {}), ...(/^\d{4}$/.test(god) ? { dateCreated: god } : {}), artform: 'живопись',
    ...(hranitel ? { holdingArchive: { '@type': ['Museum', 'ArchiveOrganization'], name: hranitel } } : {}),
    ...(z.istochnik_url ? { sameAs: z.istochnik_url } : {}), url, ...(inLanguage ? { inLanguage } : {}), mainEntityOfPage: url };
}
