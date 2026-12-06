// Сверка карточек картин (Р968 п.2): где ещё записаны автор, название, годы, музей и номер картины и где они
// расходятся с карточкой src/data/kartiny/<музей>/<id>.json. Ручной скрипт, в CI не входит (Р627): только читает и печатает.
// Источники: календарь src/data/kalendar/<музей>-v2.json (title, attribution, nomer, proof), день src/content/days/<музей>/ММ-ДД.json
// (title, year, source), таблица data/tablicy/<музей>/calendar-january.md и подпись обложки src/content/dni-shablon/<музей>/ММ-ДД.yaml.
// Повтор — поле записано в источнике; расхождение — записано иначе, чем в карточке (сравнение без регистра, ё/е, «им.»/«имени»,
// пробелов и тире). Расхождения не правятся: решает хозяин данных.
//   node scripts/kartiny-sverka.mjs [--muzei iskusstvo] [--json]
import fs from 'node:fs';
import yaml from 'js-yaml';
import { kartinyMuzeya } from '../src/lib/kartiny.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const muzei = arg('--muzei', 'iskusstvo');
const chitat = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const norm = (s) => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/имени/g, 'им.').replace(/[–—-]/g, '-')
  .replace(/[«»"'.,]/g, '').replace(/\s+/g, ' ').trim();

const kal = JSON.parse(chitat(`src/data/kalendar/${muzei}-v2.json`) ?? '{"days":[]}').days;
const tablica = chitat(`data/tablicy/${muzei}/calendar-january.md`) ?? '';
const MES = { янв: '01' };
const stroki = new Map();
for (const s of tablica.split('\n')) {
  const m = /^\|\s*(\d+)\s+(янв)\s*\|\s*\*\*«(.+?)»\*\*\s*—\s*([^,|]+),\s*([^;|]+)/.exec(s);
  // «… школа, годы» — школа отдельно от годов; метка анкера **[У]** — не часть годов.
  const [, shkola, gody] = /^(?:([^,]*школа),\s*)?(.*)$/.exec(m?.[5].replace(/\*\*\[.\]\*\*/g, '').trim() ?? '');
  if (m) stroki.set(`${MES[m[2]]}-${m[1].padStart(2, '0')}`, { nazvanie: m[3], avtor: shkola ? `${m[4].trim()}, ${shkola}` : m[4].trim(), gody });
}

const otchet = [];
let povtorov = 0;
for (const k of kartinyMuzeya(muzei).values()) for (const key of k.dni) {
  const v = kal.find((x) => x.date === key) ?? {};
  const den = JSON.parse(chitat(`src/content/days/${muzei}/${key}.json`) ?? '{}');
  const sh = yaml.load(chitat(`src/content/dni-shablon/${muzei}/${key}.yaml`) ?? 'null');
  const podpis = /^(.+?),\s*«(.+?)»,\s*([^.]+)\./.exec(String(sh?.oblozhka?.podpis ?? ''));
  const dt = /^«(.+?)»\s*—\s*(.+)$/.exec(String(den.title ?? ''));
  const t = stroki.get(key);
  const mesta = [
    ['nazvanie', 'календарь v2 · title', v.title], ['nazvanie', 'days · title', dt?.[1]], ['nazvanie', 'calendar-january.md', t?.nazvanie],
    ['nazvanie', 'dni-shablon · podpis', podpis?.[2]],
    ['avtor', 'days · title', dt?.[2]], ['avtor', 'calendar-january.md', t?.avtor], ['avtor', 'dni-shablon · podpis', podpis?.[1]],
    ['gody', 'days · year', den.year], ['gody', 'calendar-january.md', t?.gody], ['gody', 'dni-shablon · podpis', podpis?.[3]],
    ['nomer', 'календарь v2 · nomer', v.nomer],
    // attribution календаря: «Автор, годы, Музей[, часть]».
    ['hranitel', 'календарь v2 · attribution', v.attribution && String(v.attribution).split(', ').slice(2).filter((x) => x !== k.chast).join(', ')],
  ];
  // Музей: в подписи — последняя фраза, в days.source — после номера картины.
  if (sh?.oblozhka?.podpis) mesta.push(['hranitel', 'dni-shablon · podpis', String(sh.oblozhka.podpis).replace(/\.\s*$/, '').split('. ').at(-1)]);
  if (sh?.oblozhka?.hranitel) mesta.push(['hranitel', 'dni-shablon · hranitel', sh.oblozhka.hranitel]);
  const srcMuzej = /картина[^;]*/.exec(String(den.source ?? ''))?.[0].split(/,\s*/).find((x) => /музей|галере|собрани/i.test(x) && !/ в /.test(x)); // «картина в … галерее» — падеж, не название
  if (srcMuzej) mesta.push(['hranitel', 'days · source', srcMuzej.trim()]);
  for (const [pole, gde, znach] of mesta) {
    if (znach == null || znach === '') continue;
    povtorov++;
    if (norm(znach) !== norm(k[pole])) otchet.push({ key, id: k.id, pole, karta: k[pole] ?? '(нет)', gde, znach: String(znach) });
  }
  // Номер, упомянутый в тексте (proof, source), — не тот, что в карточке, или в карточке его нет.
  for (const [gde, tekst] of [['календарь v2 · proof', v.proof], ['days · source', den.source]]) {
    const n = /(?<![А-Яа-я])([ЖСКО][А-Я]?-\d+)(?!\d)/.exec(String(tekst ?? ''))?.[1];
    if (!n) continue;
    povtorov++;
    if (!String(k.nomer ?? '').includes(n)) otchet.push({ key, id: k.id, pole: 'nomer', karta: k.nomer ?? '(нет)', gde, znach: n });
  }
}

if (process.argv.includes('--json')) console.log(JSON.stringify({ muzei, kartochek: kartinyMuzeya(muzei).size, povtorov, rashozhdeniya: otchet }, null, 1));
else {
  for (const o of otchet) console.log(`${o.key} ${o.pole}: карточка «${o.karta}» — ${o.gde}: «${o.znach}»`);
  console.log(`kartiny-sverka ${muzei}: карточек ${kartinyMuzeya(muzei).size}, повторов полей вне карточки ${povtorov}, расхождений ${otchet.length}`);
}
