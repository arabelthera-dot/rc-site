#!/usr/bin/env node
// Правда фактов дня музея искусства против календаря v2 (f1b, Р928, Р929, находки 1–4). Брат
// platform/scripts/check-facts.mjs из AI_Projects (выдержки и копии источников) — того же устройства: чистые функции,
// рубильник, строки ✓/⚠/✗, код выхода 1 при ошибке. Источник истины — календарь v2 (src/lib/kalendar-v2.mjs, копия
// platform/catalog/calendar/iskusstvo-v2.json). Смотрит всё, что есть у дня в rc-site: полную страницу
// src/content/dni-shablon/iskusstvo/*.yaml (с аудиогидом, роликом, переводимыми полями), запись
// src/content/days/iskusstvo/*.json, карточку src/data/utverzhdeno/iskusstvo/*.json, переводы
// src/data/perevod/*/iskusstvo-*.json — и шаблон намёка «Вернись завтра».
//
// Как это делают в мире — сверка с авторитетной записью (authority control) и правила стиля как код:
// Vale (https://vale.sh/docs/) держит правила текста в репозитории и роняет сборку; Wikidata-подобные «ограничения»
// заменены у нас своим календарём, а приём «храповика» долга — как baseline у ESLint/Betterer
// (https://phenomnomnominal.github.io/betterer/): старое записано, новое расхождение — красное.
//
// Виды ошибок:
//   а  год у названия картины ≠ году картины в v2 («Тройка» (1834) — год рождения Перова вместо 1866);
//   б  название не из v2: в главных полях нет названия v2, в тексте есть «другое» название из drugie_nazvaniya,
//      у дня со страницей нет istochnik_hranitelya в v2 или ссылки на него в источниках страницы;
//   в  «первым / впервые / раньше всех / первый в России» без года и сравнения в той же фразе («Перов первым…»);
//      слова в «…» — цитата источника, не проверяются; год можно словами («тысяча девятьсот третьем году»);
//   г  повтор между разделами страницы: факт ↔ история ↔ судьба героя (поиск повторов — scripts/sverka-utverzhdeno.mjs);
//   д  постоянный номер картины (поле nomer в v2: Госкаталог, иначе инвентарный номер держателя) повторяется за год —
//      одна картина на двух днях (Р937, отклонение 1 анализа стандартов 30.11); дни без номера — предупреждение.
//
// Запуск: node scripts/check-facts-iskusstvo.mjs [ММ-ДД …] ; --kopiya — обновить копию v2 из AI_Projects.
// Записи days/ старого календаря, ждущие перехода на v2 (f4b), — в src/data/kalendar/iskusstvo-v2-dolg.json:
// по ним только предупреждение, новое расхождение — красное, исправленное — снять из долга.
// Рубильник: RC_PRAVDA_ISK=0 — проверка молчит (откат без правки кода). Тест: node scripts/check-facts-iskusstvo.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import YAML from 'yaml';
import { kalendarV2, zapisV2, godKartiny, godyKartiny, godNameka, norm } from '../src/lib/kalendar-v2.mjs';
import { povtory, geroiDnya, POROG } from './sverka-utverzhdeno.mjs';

const KOREN = new URL('..', import.meta.url).pathname;
const MUZEJ = 'iskusstvo';
const DOLG_PUT = path.join(KOREN, 'src/data/kalendar/iskusstvo-v2-dolg.json');
const KOPIYA_PUT = path.join(KOREN, 'src/data/kalendar/iskusstvo-v2.json');
const ISTOCHNIK_V2 = path.join(os.homedir(), 'projects/russian-civilization/platform/catalog/calendar/iskusstvo-v2.json');

// Все строки объекта с путём: «fakty.0.udary.9.summary» → текст.
export function* stroki(o, put = '') {
  if (typeof o === 'string') yield [put, o];
  else if (Array.isArray(o)) for (let i = 0; i < o.length; i++) yield* stroki(o[i], put ? `${put}.${i}` : String(i));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) yield* stroki(v, put ? `${put}.${k}` : k);
}
const bezHtml = (t) => String(t ?? '').replace(/<[^>]+>/g, ' ');
const frazy = (t) => bezHtml(t).split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const ekr = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const vzyat = (o, put) => put.split('.').reduce((x, k) => (x == null ? x : x[k]), o);

// а. Год у названия: «Название» (1834), «Название», 1834, «Название» 1834 года. Год вне годов картины — ошибка.
export function godyUNazvaniya(tekst, imena, godyOk) {
  const out = []; const t = norm(bezHtml(tekst));
  if (!godyOk.length) return out;
  for (const imya of imena.filter(Boolean)) {
    const re = new RegExp(`"${ekr(norm(imya))}"\\s*(?:\\(\\s*|,\\s*)(?:около\\s+)?(\\d{4})`, 'g');
    for (const m of t.matchAll(re)) if (!godyOk.includes(+m[1])) out.push(`«${imya}» (${m[1]}) — по v2 ${godyOk[0]}${godyOk.length > 1 ? `–${godyOk.at(-1)}` : ''}`);
  }
  return out;
}
// а (любой язык). Год события дня в скобках сразу за названием в кавычках, если это не год картины:
// «Тройка» (1834), "Troika" (1834) — год рождения под видом года картины.
export function godSobytiyaVSkobkah(tekst, godSobytiya, godyOk) {
  godSobytiya = String(godSobytiya ?? '').match(/\d{4}/)?.[0]; // «1831 (?)» в v2 — год с пометкой
  if (!godSobytiya || godyOk.includes(+godSobytiya)) return [];
  const re = new RegExp(`"[^"]{2,80}"\\s*\\(\\s*${godSobytiya}\\s*\\)`, 'g');
  return [...norm(bezHtml(tekst)).matchAll(re)].map((m) => `${m[0]} — год события дня под видом года картины`);
}
// б. Другое название картины в кавычках.
export function drugieImena(tekst, drugie) {
  const t = norm(bezHtml(tekst));
  return (drugie || []).filter((d) => t.includes(`"${norm(d)}"`)).map((d) => `«${d}» — в v2 картина называется иначе`);
}
// в. Первенство без года и сравнения в той же фразе.
const PERVENSTVO = /(?<![а-яё])(первым|впервые|раньше всех|перв(?:ый|ая|ое) (?:в мире|в россии|русск\S*|картин\S* о))(?![а-яё])/i;
const SRAVNENIE = /(?<![а-яё])(раньше|позже|прежде|до|за \d+ (?:год|лет)|чем|опередил\S*)(?![а-яё])/i;
// Год словами — так пишет текст аудиогида: «тысяча восемьсот шестьдесят девятого года».
const GOD = /\d{4}|(?<![а-яё])тысяч[аи] (?:шестьсот|семьсот|восемьсот|девятьсот)(?![а-яё])/i;
// Слова в «…» — дословная цитата источника (отрывок, «я впервые познал» Грабаря), не своё первенство: вырезаются.
const bezCitat = (f) => { let s = f; for (let d = ''; d !== s;) { d = s; s = s.replace(/«[^«»]*»/g, ''); } return s; };
export function pervenstvo(tekst) {
  return frazy(tekst).filter((f) => { const s = bezCitat(f); return PERVENSTVO.test(s) && !(GOD.test(s) && SRAVNENIE.test(s)); }).map((f) => f.slice(0, 140));
}
// г. Разделы страницы для поиска повторов: факты, история, судьба героя.
export function razdelyStranicy(d) {
  const out = [];
  const fakty = (Array.isArray(d.fakty) ? d.fakty : [d.fakty]).flatMap((b) => b?.udary || []);
  fakty.forEach((u, i) => out.push({ razdel: `факт ${i + 1}`, zagolovok: u.summary || '', podrobnee: (u.det || []).join(' ') }));
  (d.story?.abzacy || []).forEach((a, i) => out.push({ razdel: `история, абзац ${i + 1}`, zagolovok: '', podrobnee: a }));
  for (const g of d.sudba?.geroi || []) (g.kartochki || []).forEach((k, i) => out.push({ razdel: `судьба «${g.imya}», ${k.kogda || i + 1}`, zagolovok: '', podrobnee: k.t }));
  return out.map((x, i) => ({ ...x, n: i + 1 }));
}
export function povtoryRazdelov(d, zagolovok) {
  const r = razdelyStranicy(d);
  const vid = (x) => x.razdel.split(/[ ,]/)[0];
  return povtory(MUZEJ, r, POROG, new Set(), geroiDnya(zagolovok, r))
    .filter((p) => vid(r[p.a - 1]) !== vid(r[p.b - 1]))
    .map((p) => `${r[p.a - 1].razdel} ↔ ${r[p.b - 1].razdel}: ${p.slova.slice(0, 5).join(', ')}`);
}

// д. Номер картины за год: ключ без регистра, пробелов, точек и «№» — «ГТГ инв. 364» = «ГТГ Инв.364».
export const klyuchNomera = (n) => String(n ?? '').toUpperCase().replace(/Ё/g, 'Е').replace(/[\s.№]+/g, '');
export function povtoryNomerov(days) {
  const po = new Map();
  for (const d of days) if (d.nomer) { const k = klyuchNomera(d.nomer); po.set(k, [...(po.get(k) || []), d]); }
  return [...po.values()].filter((g) => g.length > 1)
    .map((g) => ({ vid: 'д', gde: `v2 ${g.map((d) => d.date).join(', ')}`, m: `номер «${g[0].nomer}» повторяется за год: ${g.map((d) => `${d.date} «${d.title}»`).join(' / ')}` }));
}
export const bezNomera = (days) => days.filter((d) => !d.nomer).map((d) => d.date);

const GLAVNYE = ['head.title', 'head.og.title', 'head.ld.headline', 'lead.h1', 'kroshka'];

// Проверка одного дня. fajly — { shablon, days, utv, perevod: { ru, de } } (то, что есть), dolg — Set ключей.
export function proveritDen(key, fajly, dolg = new Set()) {
  const z = zapisV2(MUZEJ, key); const osh = []; const pred = [];
  const plyus = (spisok, vid, gde, msgs) => msgs.forEach((m) => spisok.push({ vid, gde, m }));
  if (!z) return { osh: [{ vid: 'б', gde: 'v2', m: `дня ${key} нет в календаре v2` }], pred };
  const godyOk = godyKartiny(z);
  const imena = [z.title, z.polnoe_nazvanie, ...(z.drugie_nazvaniya || [])];
  const godSob = fajly.days?.year;
  const vStarom = dolg.has(key);
  const tekstyFajla = (o) => [...stroki(o)];
  const obshchee = (gde, o, s = osh) => {
    for (const [p, t] of tekstyFajla(o)) {
      plyus(s, 'а', `${gde}:${p}`, godyUNazvaniya(t, imena, godyOk));
      plyus(s, 'а', `${gde}:${p}`, godSobytiyaVSkobkah(t, godSob, godyOk));
      plyus(s, 'б', `${gde}:${p}`, drugieImena(t, z.drugie_nazvaniya));
    }
  };
  const pervoe = (gde, o, s = osh) => { for (const [p, t] of tekstyFajla(o)) if (!/\.(js|css|src|href|url)$/.test(p)) plyus(s, 'в', `${gde}:${p}`, pervenstvo(t)); };

  if (fajly.days) {
    const s = vStarom ? pred : osh;
    if (!norm(fajly.days.title).includes(norm(z.title))) {
      if (!vStarom) osh.push({ vid: 'б', gde: `days/${key}.json:title`, m: `«${fajly.days.title}» — в v2 «${z.title}»` });
    } else if (vStarom) pred.push({ vid: 'долг', gde: `days/${key}.json`, m: 'название совпало с v2 — снять день из iskusstvo-v2-dolg.json' });
    obshchee(`days/${key}.json`, fajly.days, s); pervoe(`days/${key}.json`, { hook: fajly.days.hook, title: fajly.days.title }, s);
    // Намёк «Вернись завтра» печатает год, который даёт godNameka: только год картины v2 или ничего.
    const g = godNameka(MUZEJ, key, fajly.days.year, fajly.days.title);
    if (g != null && String(g) !== String(godKartiny(z))) osh.push({ vid: 'а', gde: `намёк на ${key}`, m: `«${fajly.days.title}» (${g}) — по v2 ${godKartiny(z)}` });
  }
  if (fajly.shablon) {
    const d = fajly.shablon; const gde = `dni-shablon/${key}.yaml`;
    obshchee(gde, d); pervoe(gde, d);
    for (const p of GLAVNYE) { const t = vzyat(d, p); if (t != null && !norm(t).includes(norm(z.title))) osh.push({ vid: 'б', gde: `${gde}:${p}`, m: `«${String(t).slice(0, 80)}» — нет названия v2 «${z.title}»` }); }
    if (!z.istochnik_hranitelya) osh.push({ vid: 'б', gde: 'v2', m: `у ${key} нет istochnik_hranitelya — название не сверено с музеем-хранителем (из nomer_istochnik его ставит python3 scripts/nomer-kartiny.py)` });
    else if (!JSON.stringify(d).includes(z.istochnik_hranitelya)) osh.push({ vid: 'б', gde, m: `нет ссылки на страницу хранителя ${z.istochnik_hranitelya}` });
    plyus(osh, 'г', gde, povtoryRazdelov(d, `${key} · «${z.title}»`));
  }
  if (fajly.utv) {
    const gde = `utverzhdeno/${key}.json`;
    obshchee(gde, fajly.utv); pervoe(gde, fajly.utv);
    if (!norm(fajly.utv.zagolovok).includes(norm(z.title))) osh.push({ vid: 'б', gde: `${gde}:zagolovok`, m: `«${fajly.utv.zagolovok}» — нет названия v2 «${z.title}»` });
  }
  // Перевод — машинная копия карточки (perevod-dnya.mjs, «руками не правится»): строку, чей русский текст уже не совпадает
  // с карточкой, пересоберёт perevod.yml после слияния — она в предупреждениях, проверяется сама карточка.
  const ruPer = fajly.perevod?.ru?.ru ?? {};
  const svezhaya = (p) => !fajly.shablon || ruPer[p] == null || String(vzyat(fajly.shablon, p) ?? '') === String(ruPer[p]);
  for (const [yaz, o] of Object.entries(fajly.perevod || {})) {
    const gde = `perevod/${yaz}/iskusstvo-${key}.json`; const telo = o[yaz] ?? o;
    const st = Object.keys(telo).filter((p) => !svezhaya(p));
    if (st.length) pred.push({ vid: 'перевод', gde, m: `строк устарело ${st.length} — ждут пересборки perevod.yml` });
    const svezhee = Object.fromEntries(Object.entries(telo).filter(([p]) => svezhaya(p)));
    if (yaz === 'ru') { obshchee(gde, svezhee); pervoe(gde, svezhee); } else for (const [p, t] of tekstyFajla(svezhee)) plyus(osh, 'а', `${gde}:${p}`, godSobytiyaVSkobkah(t, godSob, godyOk));
  }
  return { osh, pred };
}

// Шаблон намёка: год в скобках — только через godNameka (иначе вернётся «Тройка» (1834)).
export function proveritShablon(koren = KOREN) {
  const osh = [];
  for (const f of ['src/components/den/DenZavtra.astro', 'src/pages/muzei/[slug]/kalendar-dney.js.ts']) {
    const t = fs.readFileSync(path.join(koren, f), 'utf8');
    if (!t.includes('godNameka(')) osh.push({ vid: 'а', gde: f, m: 'год в намёке «Вернись завтра» не через godNameka — год события дня встанет годом картины' });
  }
  return osh;
}

export function sobratDni(koren = KOREN) {
  const dni = new Map(); const dobav = (key, k, v) => { if (!dni.has(key)) dni.set(key, { perevod: {} }); if (k.startsWith('perevod/')) dni.get(key).perevod[k.slice(8)] = v; else dni.get(key)[k] = v; };
  const chitat = (dir, re, k, razbor) => { const d = path.join(koren, dir); if (!fs.existsSync(d)) return;
    for (const f of fs.readdirSync(d).sort()) { const m = f.match(re); if (m) dobav(m[1], k, razbor(fs.readFileSync(path.join(d, f), 'utf8'))); } };
  chitat('src/content/dni-shablon/iskusstvo', /^(\d\d-\d\d)\.yaml$/, 'shablon', (t) => YAML.parse(t));
  chitat('src/content/days/iskusstvo', /^(\d\d-\d\d)\.json$/, 'days', JSON.parse);
  chitat('src/data/utverzhdeno/iskusstvo', /^(\d\d-\d\d)\.json$/, 'utv', JSON.parse);
  const pd = path.join(koren, 'src/data/perevod');
  if (fs.existsSync(pd)) for (const yaz of fs.readdirSync(pd)) chitat(`src/data/perevod/${yaz}`, /^iskusstvo-(\d\d-\d\d)\.json$/, `perevod/${yaz}`, JSON.parse);
  return dni;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if ((process.env.RC_PRAVDA_ISK ?? '1') === '0') { console.log('check-facts-iskusstvo: выключена (RC_PRAVDA_ISK=0)'); process.exit(0); }
  const args = process.argv.slice(2);
  if (args.includes('--kopiya')) { fs.copyFileSync(ISTOCHNIK_V2, KOPIYA_PUT); console.log(`✓ копия v2 обновлена из ${ISTOCHNIK_V2}`); }
  else if (fs.existsSync(ISTOCHNIK_V2) && fs.readFileSync(ISTOCHNIK_V2, 'utf8') !== fs.readFileSync(KOPIYA_PUT, 'utf8')) {
    console.log(`⚠ копия v2 отстала от ${ISTOCHNIK_V2} — обновить: node scripts/check-facts-iskusstvo.mjs --kopiya`);
  }
  const dolg = new Set(JSON.parse(fs.readFileSync(DOLG_PUT, 'utf8')).dni);
  const vybor = args.filter((a) => /^\d\d-\d\d$/.test(a));
  const vse = sobratDni();
  const keys = (vybor.length ? vybor : [...vse.keys()]).sort();
  const osh = [...proveritShablon(), ...povtoryNomerov(kalendarV2(MUZEJ).days)]; const pred = [];
  for (const key of keys) { const r = proveritDen(key, vse.get(key) || { perevod: {} }, dolg); osh.push(...r.osh.map((x) => ({ ...x, key }))); pred.push(...r.pred.map((x) => ({ ...x, key }))); }
  for (const x of osh) console.log(`✗ ${x.vid} ${x.gde} — ${x.m}`);
  for (const x of pred.filter((p) => p.vid === 'долг')) console.log(`⚠ ${x.gde} — ${x.m}`);
  const schet = (s) => Object.entries(s.reduce((a, x) => ({ ...a, [x.vid]: (a[x.vid] || 0) + 1 }), {})).map(([v, n]) => `${v} ${n}`).join(', ') || '0';
  const vDolgu = keys.filter((k) => dolg.has(k)).length;
  console.log(`check-facts-iskusstvo: дней ${keys.length} (v2: ${kalendarV2(MUZEJ).days.length}), ошибок ${osh.length} (${schet(osh)}); `
    + `в долге старого календаря ${vDolgu} дн., там находок ${pred.filter((p) => p.vid !== 'долг').length} (${schet(pred.filter((p) => p.vid !== 'долг'))})`);
  const bez = bezNomera(kalendarV2(MUZEJ).days);
  if (bez.length) console.log(`⚠ д v2 — без постоянного номера ${bez.length} дн.: ${bez.join(', ')}`);
  process.exit(osh.length ? 1 : 0);
}
