// Карточка картины (Р968 п.2): одна запись на произведение — src/data/kartiny/<музей>/<id>.json. Автор, название, годы,
// техника, размер, музей-хранитель, инвентарный номер, права, ссылка на источник и снимки живут только здесь;
// карточка дня (src/content/dni-shablon/<музей>/ММ-ДД.yaml) ссылается полем `kartina: <id>`, загрузчик дописывает
// недостающие поля из карточки (zapolnitIzKartochek). Своё поле в карточке дня главнее карточки картины: так
// остаётся утверждённая подпись страницы, где она расходится с карточкой (список — scripts/kartiny-sverka.mjs).
// Поля выровнены с Europeana EDM (https://pro.europeana.eu/page/edm-documentation): произведение — edm:ProvidedCHO,
// снимок — edm:WebResource, ссылки и права — ore:Aggregation и edm:rights; соответствие — kakEdm и docs/kartiny-edm.md.
// Чего нет в источнике — поля нет: карточка не досочиняет технику, размер или номер.
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'astro/zod';
import { prava as formaPrav } from './forma-dnya.mjs';

export const PAPKA = 'src/data/kartiny';
const str = z.string().min(1);
const url = z.string().url();
// edm:rights — только адрес из списка Europeana (https://pro.europeana.eu/page/available-rights-statements).
export const EDM_PRAVA = {
  pd: 'http://creativecommons.org/publicdomain/mark/1.0/',
  cc0: 'http://creativecommons.org/publicdomain/zero/1.0/',
};
const snimok = z.object({ src: str.regex(/^\//), width: z.number().int().positive(), height: z.number().int().positive(), data_source: url.optional() }).strict();

export const skhemaKartiny = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  muzei: str,
  dni: z.array(z.string().regex(/^\d\d-\d\d$/)).min(1),
  // edm:ProvidedCHO
  avtor: str, // dc:creator
  nazvanie: str, // dc:title
  polnoe_nazvanie: str.optional(), // dcterms:alternative
  drugie_nazvaniya: z.array(str).optional(), // dcterms:alternative
  gody: str, // dcterms:created
  tehnika: str.optional(), // dcterms:medium
  razmer: str.optional(), // dcterms:extent
  hranitel: str, // edm:dataProvider (музей, который держит подлинник)
  chast: str.optional(), // dcterms:isPartOf — ансамбль внутри собрания («праздничный чин …»)
  nomer: str.optional(), // dc:identifier — инвентарный номер
  nomer_istochnik: str.optional(), // откуда номер: адрес или «proof» календаря
  // ore:Aggregation
  istochnik: url, // edm:isShownAt — страница произведения у хранителя или в базе
  prava: z.object({ license: str, edm_rights: z.enum(Object.values(EDM_PRAVA)), forma: formaPrav.optional() }).strict().optional(), // edm:rights; forma — паспорт прав Р635
  // edm:WebResource: oblozhka — edm:hasView, zum (большой) — edm:isShownBy
  snimki: z.object({ oblozhka: snimok.optional(), zum: snimok.optional() }).strict().optional(),
  // Откуда взято каждое поле: путь файла и поле в нём.
  otkuda: z.record(z.string(), str),
}).strict();

// Все карточки музея: Map id → карточка. Читается один раз на процесс (в astro dev — каждый раз, правка видна сразу);
// ошибка схемы — исключение (сборка красная).
const KESH = new Map();
export function kartinyMuzeya(muzei) {
  if (KESH.has(muzei) && !import.meta.env?.DEV) return KESH.get(muzei);
  const dir = path.join(PAPKA, muzei), vse = new Map();
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const r = skhemaKartiny.safeParse(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    if (!r.success) throw new Error(`${dir}/${f}: карточка картины не прошла схему:\n${r.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')}`);
    if (`${r.data.id}.json` !== f || r.data.muzei !== muzei) throw new Error(`${dir}/${f}: id/muzei карточки не совпадают с путём`);
    vse.set(r.data.id, r.data);
  }
  KESH.set(muzei, vse);
  return vse;
}
export const kartina = (muzei, id) => kartinyMuzeya(muzei).get(id);
// Картина дня: карточка, в dni которой есть этот день.
export const kartinaDnya = (muzei, key) => [...kartinyMuzeya(muzei).values()].find((k) => k.dni.includes(key));

// Подпись формата museum-core: «Автор, «Название», год. Техника. Размер. Музей.»
export const podpisKartiny = (k) => [`${k.avtor}, «${k.nazvanie}», ${k.gody}.`, k.tehnika && `${k.tehnika}.`, k.razmer && `${k.razmer}.`, `${k.hranitel}.`].filter(Boolean).join(' ');

// Поля картинки карточки дня, которые даёт карточка картины. zum — только снимок; остальное — обложка или кадр.
// Своя подпись в карточке дня — хранитель, место и годы подписи не дописываются: их берут из неё, как раньше.
function polyaIzKartochki(k, rol, svoyaPodpis) {
  if (rol === 'zum') return k.snimki?.zum ? { src: k.snimki.zum.src, width: k.snimki.zum.width, height: k.snimki.zum.height } : {};
  const s = k.snimki?.oblozhka;
  return {
    ...(s ? { src: s.src, width: s.width, height: s.height, ...(s.data_source ? { data_source: s.data_source } : {}) } : {}),
    ...(k.prava ? { license: k.prava.license, ...(k.prava.forma ? { prava: k.prava.forma } : {}) } : {}),
    ...(k.nomer ? { nomer_predmeta: k.nomer } : {}),
    ...(svoyaPodpis ? {} : { podpis: podpisKartiny(k), hranitel: k.hranitel, podpis_gde: k.hranitel, podpis_kogda: k.gody,
      podlinnik: { gde: k.hranitel, otkuda: k.istochnik } }),
  };
}

// Обход сырой карточки дня до схемы: у объекта с `kartina: <id>` недостающие поля — из карточки картины.
// Своё поле объекта не трогается. Нет такой карточки — ошибка в списке (сборка красная).
export function zapolnitIzKartochek(syroe, muzei) {
  const oshibki = [];
  const obhod = (v, rol) => {
    if (Array.isArray(v)) return v.forEach((x) => obhod(x, rol));
    if (!v || typeof v !== 'object') return;
    if (typeof v.kartina === 'string') {
      const k = kartina(muzei, v.kartina);
      if (!k) oshibki.push(`kartina: ${v.kartina} — нет карточки ${PAPKA}/${muzei}/${v.kartina}.json`);
      else for (const [pole, znach] of Object.entries(polyaIzKartochki(k, rol, v.podpis !== undefined))) if (v[pole] === undefined) v[pole] = znach;
    }
    for (const [kl, x] of Object.entries(v)) if (x && typeof x === 'object') obhod(x, kl);
  };
  obhod(syroe, '');
  return { syroe, oshibki };
}

// Запись EDM (JSON-LD) одной картины — для выгрузки и сверки, на страницу не идёт.
export function kakEdm(k, sajt = 'https://russian-civilization.ru') {
  const cho = `${sajt}/kartiny/${k.muzei}/${k.id}#cho`;
  const snimok = (s) => s && { '@id': new URL(s.src, sajt).href, '@type': 'edm:WebResource', 'ebucore:width': s.width, 'ebucore:height': s.height, ...(k.prava ? { 'edm:rights': k.prava.edm_rights } : {}) };
  return {
    '@context': { edm: 'http://www.europeana.eu/schemas/edm/', dc: 'http://purl.org/dc/elements/1.1/', dcterms: 'http://purl.org/dc/terms/', ore: 'http://www.openarchives.org/ore/terms/', ebucore: 'http://www.ebu.ch/metadata/ontologies/ebucore/ebucore#' },
    '@graph': [
      { '@id': cho, '@type': 'edm:ProvidedCHO', 'dc:creator': k.avtor, 'dc:title': k.nazvanie,
        ...(k.polnoe_nazvanie || k.drugie_nazvaniya ? { 'dcterms:alternative': [k.polnoe_nazvanie, ...(k.drugie_nazvaniya ?? [])].filter(Boolean) } : {}),
        'dcterms:created': k.gody, ...(k.tehnika ? { 'dcterms:medium': k.tehnika } : {}), ...(k.razmer ? { 'dcterms:extent': k.razmer } : {}),
        ...(k.nomer ? { 'dc:identifier': k.nomer } : {}), ...(k.chast ? { 'dcterms:isPartOf': k.chast } : {}), 'edm:type': 'IMAGE' },
      { '@id': `${cho}-agg`, '@type': 'ore:Aggregation', 'edm:aggregatedCHO': { '@id': cho }, 'edm:dataProvider': k.hranitel, 'edm:isShownAt': { '@id': k.istochnik },
        ...(k.snimki?.zum || k.snimki?.oblozhka ? { 'edm:isShownBy': { '@id': new URL((k.snimki.zum ?? k.snimki.oblozhka).src, sajt).href } } : {}),
        ...(k.snimki?.zum && k.snimki?.oblozhka ? { 'edm:hasView': { '@id': new URL(k.snimki.oblozhka.src, sajt).href } } : {}),
        // Права снимка не проверены — edm:rights нет: Europeana такую запись не примет, это видно сразу.
        ...(k.prava ? { 'edm:rights': { '@id': k.prava.edm_rights } } : {}) },
      ...[k.snimki?.zum, k.snimki?.oblozhka].filter(Boolean).map(snimok),
    ],
  };
}
