// Заготовка дня (Р783, 15.11.2026): node scripts/zagotovka-dnya.mjs <музей> <ММ-ДД>
// Форма — с двух последних готовых дней того же музея: что у них совпадает (подписи, заголовки разделов, служебные
// поля) — остаётся, что различается (текст, факты, кадры, источники, даты) — пусто. Число фактов и кадров — как у
// последнего дня. Пишет src/content/dni-shablon/<музей>/<ММ-ДД>.yaml и src/data/utverzhdeno/<музей>/<ММ-ДД>.json,
// существующие не трогает; в конце — scripts/zapolnit-dnya.mjs (размеры картинок, старый стиль, Р784). Новых проверок нет: пустое ловит обычная сборка и tools/proverka-dnya.mjs.
// Факты (Р906, форма Р635): есть утверждённая карточка ~/workspace/knowledge/utverzhdeno/<музей>/ММ-ДД.md — блоки
// fakty (первые 10 по «Порядку на странице») и fakty-dnya (остальные) собираются из неё: n, summary, det, src и поля
// факта id, istochnik, dlya_voprosa: false (otvet — только у факта для вопроса), sravnenie: net; istochniki — по
// строкам «Источник:» (справочник баз src/data/spravochniki/bazy.json, иначе хост ссылки; книга без базы — пусто).
// Копия утверждённого — тем же разбором, что scripts/utverzhdeno-kopiya.mjs. nomer_dnya заготовка не ставит:
// он включает сверку с утверждённым и ставится последним, когда все поля и копия уже на месте (#1925).
// --kuda <папка> — проба: yaml и json пишутся в папку, форма берётся и с самого дня, src/ не трогается.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { istochnikiMuzeya, zapisDnya } from './utverzhdeno-kopiya.mjs';

const arg = process.argv.slice(2);
const ik = arg.indexOf('--kuda');
const KUDA = ik >= 0 ? arg.splice(ik, 2)[1] : null;
// --obrazec <музей> — у нового музея (Р1179) своих двух готовых дней нет: форма берётся с двух последних дней другого
// музея той же схемы (новый музей рисует общий шаблон, схема — как у iskusstvo), пишется — в свой музей.
const io = arg.indexOf('--obrazec');
const OBRAZEC = io >= 0 ? arg.splice(io, 2)[1] : null;
const [muzei, den] = arg;
if (!muzei || !/^\d\d-\d\d$/.test(den || '')) {
  console.error('node scripts/zagotovka-dnya.mjs <музей> <ММ-ДД> [--kuda <папка>]');
  process.exit(2);
}
const SH = `src/content/dni-shablon/${muzei}`;
const UT = `src/data/utverzhdeno/${muzei}`;
const SHO = `src/content/dni-shablon/${OBRAZEC ?? muzei}`, UTO = `src/data/utverzhdeno/${OBRAZEC ?? muzei}`;
const gotovye = (fs.existsSync(SHO) ? fs.readdirSync(SHO) : [])
  .filter((f) => /^\d\d-\d\d\.yaml$/.test(f) && fs.existsSync(`${UTO}/${f.replace('.yaml', '.json')}`))
  .map((f) => f.slice(0, 5)).filter((k) => KUDA || k !== den).sort();
if (gotovye.length < 2) {
  console.error(`${OBRAZEC ?? muzei}: нужно два готовых дня (yaml + утверждённое), есть ${gotovye.length}` + (OBRAZEC ? '' : ' — у нового музея: --obrazec <музей>'));
  process.exit(1);
}
const [a, b] = gotovye.slice(-2); // b — последний, a — предпоследний
const pustyh = [];
// Ключ дня в строке (02-28, 0228) → метка, чтобы «/den/02-28/» и «/den/02-26/» считались одним и тем же.
const metka = (s, k) => s.replaceAll(k, '\u0000').replaceAll(k.replace('-', ''), '\u0001');
const vernut = (s) => s.replaceAll('\u0000', den).replaceAll('\u0001', den.replace('-', ''));

function zagotovka(x, y, kA, kB, put) {
  if (Array.isArray(x)) return x.map((el, i) => zagotovka(el, Array.isArray(y) ? y[i] : undefined, kA, kB, `${put}[${i}]`));
  if (x && typeof x === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(x)) out[k] = zagotovka(v, y && typeof y === 'object' ? y[k] : undefined, kA, kB, put ? `${put}.${k}` : k);
    return out;
  }
  if (typeof x === 'string' && typeof y === 'string' && metka(x, kB) === metka(y, kA)) return vernut(metka(x, kB));
  if (x === y && typeof x !== 'string') return x;
  pustyh.push(put);
  return typeof x === 'string' ? '' : typeof x === 'number' ? null : x;
}

const osobye = (o) => {
  o.muzei = muzei;
  o.key = den;
  if ('pokazan_sergeyu' in o) o.pokazan_sergeyu = { data: '' }; // показ Сергею ставится только после показа
  return o;
};
const zapisat = (f, tekst) => {
  if (fs.existsSync(f)) return console.log(`есть, не трогаю: ${f}`);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, tekst);
  console.log(`заготовка: ${f}`);
};

// Утверждённая карточка дня → копия и факты (Р906).
const ist = istochnikiMuzeya(muzei);
const prezhnij = fs.existsSync(`${UT}/${den}.json`) ? JSON.parse(fs.readFileSync(`${UT}/${den}.json`, 'utf8')) : {};
const utv = ist?.kartochka(den) ? zapisDnya(ist, den, prezhnij) : null;
if (utv?.oshibka) { console.error(`${muzei} ${den}: ${utv.oshibka}`); process.exit(1); }

const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const bazy = JSON.parse(fs.readFileSync('src/data/spravochniki/bazy.json', 'utf8')).razresheny;
const malye = (t) => t.toLowerCase().replace(/ё/g, 'е');
// Источник факта — первая часть строки «Источник:» (до «·» или «;»): название из справочника баз, иначе хост ссылки.
function istochnikiFaktov(fakty) {
  const spisok = [];
  const ids = fakty.map((f) => {
    const chast = (f.istochnik || '').split(/\s*[·;]\s*/)[0];
    // Ссылка в карточке стоит в скобках «Название (https://…)» — закрывающая скобка не часть адреса, если в нём нет открывающей.
    const ssylka = chast.match(/(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/i)?.[0]?.replace(/^([^(]*)\)+$/, '$1');
    const url = ssylka ? (/^https?:/.test(ssylka) ? ssylka : `https://${ssylka}`) : undefined;
    const imya = chast.split(/\s*[,(]/)[0].trim().replace(ssylka ?? '\u0000', '').trim();
    const b = bazy.find((x) => imya && (malye(x.name) === malye(imya) || malye(x.name).startsWith(`${malye(imya)} `)))
      || (url && bazy.find((x) => host(x.url || '') && (host(url) === host(x.url) || host(url).endsWith(`.${host(x.url)}`))));
    const id = b ? b.id.replace(/_/g, '-') : url ? host(url).replace(/\.(ru|su|com|org|net|media|рф)$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '';
    if (!id) { pustyh.unshift(`istochnik факта ${f.n} («${chast}»)`); return ''; }
    const est = spisok.find((x) => x.id === id);
    if (!est) spisok.push({ id, baza: b?.id ?? 'sajt-organizacii', nazvanie: b && !url ? b.name : imya || host(url), ...(url ? { ssylka: url } : {}) });
    else if (!est.ssylka && url) est.ssylka = url;
    return id;
  });
  return { ids, spisok };
}

function faktyIzKartochki(y, z) {
  const bloki = Array.isArray(y.fakty) ? y.fakty : [];
  const forma = (id) => bloki.find((b) => b.id === id);
  if (!forma('fakty')) return console.log('факты: в форме нет блока fakty — не заполняю');
  const istochniki = Object.fromEntries(z.tekst.split('\n').reduce((acc, s) => {
    const m = s.match(/^(\d{1,2})\.\s/); if (m) acc.n = +m[1];
    if (acc.n && s.startsWith('Источник:')) acc.out.push([acc.n, s.slice(9).trim()]);
    return acc;
  }, { n: 0, out: [] }).out);
  const poN = new Map(z.zapis.fakty.map((f) => [f.n, { ...f, istochnik: istochniki[f.n] || '' }]));
  const vse = z.zapis.poryadok.map((n) => poN.get(n));
  const { ids, spisok } = istochnikiFaktov(vse);
  const udary = vse.map((f, i) => ({ n: f.n, summary: f.zagolovok, det: [f.podrobnee], src: f.istochnik,
    id: `f${String(f.n).padStart(2, '0')}`, istochnik: ids[i], dlya_voprosa: false, sravnenie: 'net' }));
  const blok = z.tekst.match(/^БЛОК:\s*(.+)$/m)?.[1].trim();
  const fakty = { ...forma('fakty'), ...(blok ? { kicker: blok[0] + blok.slice(1).toLowerCase() } : {}), udary: udary.slice(0, 10) };
  const ostatok = udary.slice(10);
  const dnya = ostatok.length ? { id: 'fakty-dnya', kicker: '', h2: '', ...forma('fakty-dnya'), udary: ostatok } : null;
  y.fakty = [fakty, ...(dnya ? [dnya] : []), ...bloki.filter((b) => !['fakty', 'fakty-dnya'].includes(b.id))];
  if (spisok.length) y.istochniki = spisok;
  for (const p of [...pustyh]) if (/^fakty\[\d+\]\.udary/.test(p) || (blok && p === 'fakty[0].kicker')) pustyh.splice(pustyh.indexOf(p), 1);
  console.log(`факты из ${z.zapis.iz.kartochka}: в fakty ${fakty.udary.length}, в fakty-dnya ${ostatok.length}, источников ${spisok.length}`);
}

const yA = YAML.parse(fs.readFileSync(`${SHO}/${a}.yaml`, 'utf8'));
const yB = YAML.parse(fs.readFileSync(`${SHO}/${b}.yaml`, 'utf8'));
const y = osobye(zagotovka(yB, yA, a, b, ''));
delete y.nomer_dnya; // последним, см. шапку
if (utv) faktyIzKartochki(y, utv);
const nYaml = pustyh.length;
const fYaml = KUDA ? path.join(KUDA, `${den}.yaml`) : `${SH}/${den}.yaml`;
zapisat(fYaml, `# Заготовка дня ${den} (Р783): форма с ${OBRAZEC ? OBRAZEC + ' ' : ''}${b} и ${a}; пустое — заполнить; nomer_dnya — последним.\n\n` + YAML.stringify(y, { lineWidth: 0 }));

const uA = JSON.parse(fs.readFileSync(`${UTO}/${a}.json`, 'utf8'));
const uB = JSON.parse(fs.readFileSync(`${UTO}/${b}.json`, 'utf8'));
const u = utv ? utv.zapis : zagotovka(uB, uA, a, b, 'utverzhdeno');
u.key = den;
zapisat(KUDA ? path.join(KUDA, `${den}.json`) : `${UT}/${den}.json`, utv ? `${JSON.stringify(u, null, 1)}\n` : JSON.stringify(u, null, 2) + '\n');

console.log(`образец: ${b} (сверено с ${a}); пустых полей: yaml ${nYaml}, утверждённое ${pustyh.length - nYaml}`);
for (const p of pustyh.slice(0, 30)) console.log(`  пусто: ${p}`);
if (pustyh.length > 30) console.log(`  … и ещё ${pustyh.length - 30}`);

// Р784: то, что машина знает сама, — сразу (размеры картинок из файлов, старый стиль). Повторный запуск по готовому
// дню ничего не перезаписывает, кроме этого.
const { zapolnitDen } = await import('./zapolnit-dnya.mjs');
await zapolnitDen(muzei, den, fYaml);
