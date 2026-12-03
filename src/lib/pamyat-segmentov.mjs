// Память переводов по предложениям (Р968 п.5): принятый перевод предложения второй раз в переводчик не идёт.
// Целые поля помнит pamyat() из perevod-pamyat.mjs (п.141); здесь — предложения внутри полей, и память лежит файлами
// src/data/perevod-pamyat/<код>/<музей>-<ММ-ДД>.json: { "_", "segmenty": { "<русское предложение, нормализованное>": { "t": перевод, "iz": "<музей>-<ММ-ДД>" } } }.
// Р975 п.4б: файл на день, не на язык — заявки перевода разных дней не правят один файл и не конфликтуют между собой
// (общий <код>.json менялся в каждой заявке, и после первого слияния остальные вставали CONFLICTING). Прежний <код>.json
// остаётся и только читается; новое пишется в файлы дней. Как в мире — фрагменты вместо общего файла
// (https://towncrier.readthedocs.io/en/stable/tutorial.html , https://github.com/changesets/changesets#readme).
// Ключ — предложение + язык (файл языка), нормализация: NFC, кавычки и тире к одному виду, ё → е, пробелы схлопнуты.
// Пишется только из принятых переводов: язык дня в _gotovo, отпечаток свежий, термины словаря на месте.
// Выгрузка в TMX 1.4b — scripts/pamyat-perevodov.mjs --tmx <код>.
// Как в мире: translation memory — https://docs.weblate.org/en/latest/user/translating.html#translation-memory ,
// формат обмена TMX 1.4b (стандарт GALA, ссылка — в docs/perevod-standart.md).
import fs from 'node:fs';
import path from 'node:path';
import { otpechatok } from './otpechatok.mjs';
import { kuski } from './perevod-polya.mjs';
import { podskazki, sovpadeniya } from './perevod-pamyat.mjs';

export const PAPKA_PAMYATI = 'src/data/perevod-pamyat';
const SHAPKA = 'Память переводов по предложениям (Р968 п.5, src/lib/pamyat-segmentov.mjs). Пишет машина из принятых переводов; руками не правится.';

/** Ключ памяти: одинаковое по смыслу предложение — один ключ. */
export const norm = (t) => t.normalize('NFC').replace(/[«»„“”]/g, '"').replace(/[—–]/g, '-').replace(/ё/g, 'е').replace(/Ё/g, 'Е')
  .replace(/\s+/g, ' ').trim();

// русский: конец предложения — . ! ? … перед пробелом и заглавной (кавычкой, скобкой, тире); инициал «И. Е.» — не конец
// (то же правило, что KONEC в scripts/perevod-nllb.py)
const KONEC_RU = /(?<=[.!?…])(?<!(?:^|[^\p{L}\p{N}_])[A-ZА-ЯЁ]\.)(\s+)(?=[«"„(\[—A-ZА-ЯЁ])/u;
// перевод: те же знаки и знаки других письменностей (китайский, японский, хинди, арабский, урду)
const KONEC_PEREVOD = /(?<=[.!?…])(?<!(?:^|[^\p{L}\p{N}_])\p{Lu}\.)(\s+)(?=[«"„“(\[—\p{Lu}\p{Lo}])|(?<=[。！？।۔؟])(\s*)(?=\S)/u;

/** Кусок русского текста → [предложение, разделитель, предложение, …] (нечётные — пробелы между предложениями). */
export const predlozheniyaRu = (t) => t.split(KONEC_RU);
/** Перевод → только предложения (разделители выброшены). */
export const predlozheniyaPerevoda = (t) => t.split(KONEC_PEREVOD).filter((x, i) => i % 3 === 0);

const ekran = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BUKVA = /\p{L}/u;

const chitatFayl = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).segmenty : {});
const poAlfavitu = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);

/** Память языков: { код: Map(ключ → { t, iz }) } — прежний <код>.json, поверх него файлы дней <код>/*.json. */
export function chitatPamyat(kody, papka = PAPKA_PAMYATI) {
  return Object.fromEntries(kody.map((c) => {
    const m = new Map(Object.entries(chitatFayl(path.join(papka, `${c}.json`))));
    const d = path.join(papka, c);
    const dni = fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort() : [];
    for (const f of dni) for (const [k, z] of Object.entries(chitatFayl(path.join(d, f)))) m.set(k, z);
    return [c, m];
  }));
}

/** Запись памяти: в файл своего дня <код>/<iz>.json, ключи по алфавиту; записи прежнего <код>.json не переписываются,
 *  из файла дня ничего не выпадает — правка дня меняет только свой файл. */
export function zapisatPamyat(mapy, papka = PAPKA_PAMYATI) {
  for (const [c, m] of Object.entries(mapy)) {
    if (!m.size) continue;
    const prezhnee = chitatFayl(path.join(papka, `${c}.json`));
    const poDnyam = new Map();
    for (const [k, z] of m) {
      if (prezhnee[k]?.t === z.t && prezhnee[k]?.iz === z.iz) continue;
      const den = z.iz || 'bez-dnya';
      if (!poDnyam.has(den)) poDnyam.set(den, {});
      poDnyam.get(den)[k] = z;
    }
    for (const [den, novoe] of poDnyam) {
      const f = path.join(papka, c, `${den}.json`);
      const segmenty = Object.fromEntries(Object.entries({ ...chitatFayl(f), ...novoe }).sort(poAlfavitu));
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, `${JSON.stringify({ _: SHAPKA, segmenty }, null, 1)}\n`);
    }
  }
}

/** Перевод поля → переводы его кусков p (по дословным кускам как вехам); не сходится — null. */
export function razlozhit(ks, perevod) {
  const re = new RegExp(`^${ks.map((c) => (c.p ? '([\\s\\S]+?)' : ekran(c.t))).join('')}$`, 'u');
  const m = perevod.match(re);
  if (!m) return null;
  const tp = ks.filter((c) => c.p);
  return tp.map((c, i) => ({ ru: c.t, t: c.a ? m[i + 1].replaceAll('&quot;', '"') : m[i + 1] }));
}

/** Пары «русское → перевод» из куска: предложения 1:1, если их число совпало; иначе кусок целиком. */
export function pary(ru, t) {
  const r = predlozheniyaRu(ru).filter((x, i) => i % 2 === 0);
  const p = predlozheniyaPerevoda(t);
  const out = [[ru, t]];
  if (r.length > 1 && r.length === p.length) r.forEach((x, i) => out.push([x, p[i]]));
  return out.filter(([a, b]) => BUKVA.test(a) && b.trim());
}

/** Добавить в память принятые переводы файла дня. Возвращает число новых предложений.
 *  kody — какие языки брать; ne — ne_perevodit карточки; slova — словарь (slovar()): перевод без термина в память не идёт. */
export function dobavit(mapy, fayl, kody, { ne = [], slova = [], iz = '', zamenit = false } = {}) {
  let novyh = 0;
  for (const c of kody) {
    if (!fayl._gotovo?.[c] || !fayl[c]) continue;
    const m = (mapy[c] ??= new Map());
    for (const [k, ru] of Object.entries(fayl.ru ?? {})) {
      const t = fayl[c][k];
      if (!t || fayl._otpechatki?.[c]?.[k] !== otpechatok(ru)) continue;
      const chasti = razlozhit(kuski(ru, ne), t);
      if (!chasti) continue;
      for (const ch of chasti) for (const [a, b] of pary(ch.ru, ch.t)) {
        if (podskazki(slova, a, b, c).length) continue;
        const kl = norm(a);
        if (m.has(kl) && !zamenit) continue;
        if (!m.has(kl)) novyh++;
        m.set(kl, { t: b.trim(), iz });
      }
    }
  }
  return novyh;
}

/** Р975 п.2: конец предложения внутри термина словаря («Тройка. Ученики-мастеровые везут воду») — не конец:
 *  части [предложение, разделитель, …] склеиваются обратно, иначе термин рвётся и не подставляется. */
function sklejit(chasti, terminy) {
  if (!terminy.length) return chasti;
  const out = [chasti[0]];
  let poz = chasti[0].length;
  for (let i = 1; i < chasti.length; i += 2) {
    if (terminy.some((x) => x.i < poz && poz < x.k)) out[out.length - 1] += chasti[i] + chasti[i + 1];
    else out.push(chasti[i], chasti[i + 1]);
    poz += chasti[i].length + chasti[i + 1].length;
  }
  return out;
}

/** Кусок p → куски с памятью: целиком или по предложениям; найденное — { t: перевод, p: false, m: true }.
 *  Перевод из памяти берётся, только если термины словаря в нём на месте. Ничего не нашлось — кусок как был. */
export function izPamyati(c, m, slova, code) {
  if (!m?.size) return [c];
  const vzyat = (ru) => {
    const z = m.get(norm(ru));
    if (!z || podskazki(slova, ru, z.t, code).length) return null;
    return { t: c.a ? z.t.replaceAll('"', '&quot;') : z.t, p: false, m: true };
  };
  const celikom = vzyat(c.t);
  if (celikom) return [celikom];
  const chasti = sklejit(predlozheniyaRu(c.t), sovpadeniya(slova, c.t, code));
  if (chasti.length < 3) return [c];
  const out = chasti.map((x, i) => (i % 2 ? { t: x, p: false } : vzyat(x) ?? { ...c, t: x }));
  return out.some((x) => x.m) ? out : [c];
}
