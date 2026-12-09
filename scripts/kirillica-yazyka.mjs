// r1146 (п.35): на странице дня на другом языке подписи шаблона — не русские. Прежде «Следующий день», «Предыдущий
// месяц», «занято … из …», «Открыть →» и русские названия соседних дней шли кириллицей на de/zh-Hans/ar.
// Машина берёт каждый день с переводом (src/data/perevod/<код>/<музей>-<ММ-ДД>.json, _gotovo) и собирает то, что
// шаблон рисует из словаря: пункты «Куда дальше» и стрелки (src/lib/sosedi-dnya.mjs navDnya) и календарь месяца
// (src/lib/kalendar-mesyac.mjs). Кириллица в них — ::error и код выхода 1. Языки с кириллицей (uk, be, sr…) не проверяются.
// r1148: и сам движок public/assets/museum-calendar-month.js с языковым файлом данных (kalendarDvizhkaJs, адрес
// /<код>/muzei/<музей>/kalendar-dney.js) — прогон в node:vm, 12 листаний месяца вперёд, карточка дня с записью и без:
// прежде движок при листании рисовал «Февраль», «занято 3 дня из 28» на любой языковой странице.
// r1152-p35: и подписи оболочки — полоса разделов, стрелки, «Поделиться» (public/assets/museum-chrome.js) и блок
// «Поддержать проект» (public/assets/museum-support.js). Шаблон DenIskusstvo кладёт их словарь в страницу
// (src/lib/den-razmetka.mjs strokiObolochki/obolochkaJs, строки obol*/podd* в src/data/stroki). Машина проверяет:
// в словаре языка нет кириллицы; каждая подпись движка (RU-ключ museum-chrome.js, S.<ключ> museum-support.js) есть
// в словаре; в коде museum-chrome.js нет русских строк мимо словаря (кроме слогана SLOGAN, у него своя проверка).
// r1153-p35: так же — плеер аудиогида (public/assets/museum-audioguide.js, строки agid*) и блок «Вернись завтра»
// (public/assets/museum-return.js, строки vozv*; месяцы и даты — Intl, формы числа — dneyFormy).
// r1157-p35: и подписи игр дня искусства (public/assets/iskusstvo-mehaniki/*.js, строки meh.iskusstvo.*, на страницу —
// window.RC_MEH_STROKI, src/lib/stroki-mehanik.mjs) и лупы галереи (public/assets/rc-lupa.js, строки lupa*, на страницу —
// window.RC_LUPA_STROKI, src/lib/lupa.mjs): в коде нет русских строк мимо словаря, ключи есть, в словаре языка нет кириллицы.
// r1159-p35: и «личный след» (public/assets/rc-lichnyy-sled.js, строки lsj*, на страницу — поле s в #rc-kartina-dnya,
// src/lib/lichnyy-sled.mjs) и «звание:» счёта дня (public/assets/museum-score.js, cfg.zvanie из scoreJs) — так же.
// Запуск: node scripts/kirillica-yazyka.mjs (в npm run build).
// Как в мире: проверка «непереведённых строк» в собранном интерфейсе — i18next-parser и eslint-plugin-i18next
// (https://github.com/edvardchen/eslint-plugin-i18next), Astro — страница на язык (https://docs.astro.build/en/guides/internationalization/).
import { kartochki } from '../src/lib/dni-shablon.mjs';
import { navDnya, sosediNaYazyke } from '../src/lib/sosedi-dnya.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import { kalendarMesyac, kalendarDvizhkaJs } from '../src/lib/kalendar-mesyac.mjs';
import { PAPKA_DNYA, chitat } from '../src/lib/perevod-papki.mjs';
import { strokiObolochki } from '../src/lib/den-razmetka.mjs';
import { strokiMehanik } from '../src/lib/stroki-mehanik.mjs';
import { strokiLupy } from '../src/lib/lupa.mjs';
import { klyuchiStrok, stroka as strokaYazyka } from '../src/lib/yazyki.mjs';
import { strokiLichnyySleda } from '../src/lib/lichnyy-sled.mjs';

const KIRILLICA = /[Ѐ-ӿ]/;
const SVOI = new Set(['ru', 'uk', 'kk']); // языки сайта, пишущие кириллицей
let dney = 0, oshibok = 0;
const plohoe = (txt) => (String(txt).replace(/<[^>]+>/g, ' ').match(/[^\s<>"]*[Ѐ-ӿ][^<>"]*/) ?? [''])[0].trim();
for (const k of kartochki().filter((c) => c.adres === 'den')) {
  const f = chitat(PAPKA_DNYA, `${k.muzei}-${k.key}`);
  for (const code of Object.keys(f?._gotovo ?? {}).filter((c) => f[c] && !SVOI.has(c))) {
    dney++;
    const { prev, next } = sosediNaYazyke(k.muzei, k.key, code);
    const d = navDnya(structuredClone(k), prev, next, '/', code);
    const sosed = new RegExp(`/${code}/muzei/${k.muzei}/den/\\d\\d-\\d\\d/$`);
    const chasti = [...(d.kuda ?? []).filter((e) => sosed.test(e.href ?? '')).map((e) => `${e.lbl} ${e.title}`),
      d.chrome?.prev?.title, d.chrome?.next?.title];
    if (k.muzei === 'iskusstvo') chasti.push(kalendarMesyac(k.muzei, k.key, '/', (x, h) => h, code));
    for (const t of chasti.filter(Boolean)) {
      const s = plohoe(t);
      if (s) { oshibok++; console.log(`::error::${code}/muzei/${k.muzei}/den/${k.key}: кириллица в подписи шаблона — «${s.slice(0, 60)}»`); }
    }
  }
}

// Движок календаря: заглушка DOM — только #calbox и кнопка «›» (calnav data-step=1), её обработчик листает месяц.
const DVIZHOK = fs.readFileSync(new URL('../public/assets/museum-calendar-month.js', import.meta.url), 'utf8');
function prognatDvizhok(dannye, initial) {
  const kadry = [];
  let vpered;
  const box = {
    set innerHTML(h) { kadry.push(h); }, get innerHTML() { return kadry.at(-1); },
    querySelector: () => null,
    querySelectorAll: (sel) => sel === '.calnav'
      ? [{ dataset: { step: '1' }, addEventListener: (_, f) => { vpered = f; } }] : [],
  };
  const window = { MUSEUM_CALENDAR_INITIAL: initial, Intl };
  const document = { readyState: 'complete', getElementById: () => box, head: { appendChild() {} },
    createElement: () => ({}), addEventListener() {} };
  vm.runInNewContext(dannye + DVIZHOK, Object.assign(window, { window, document, Intl, Date }));
  for (let i = 0; i < 12; i++) vpered();
  return kadry;
}
let pary = 0;
const parySpisok = new Set();
for (const k of kartochki().filter((c) => c.adres === 'den')) {
  const f = chitat(PAPKA_DNYA, `${k.muzei}-${k.key}`);
  for (const code of Object.keys(f?._gotovo ?? {}).filter((c) => f[c] && !SVOI.has(c))) parySpisok.add(`${code} ${k.muzei}`);
}
for (const p of parySpisok) {
  const [code, muzei] = p.split(' ');
  pary++;
  const dannye = kalendarDvizhkaJs(muzei, code, '/');
  const cal = vm.runInNewContext(`var window={};${dannye};window.MUSEUM_CALENDAR`);
  const s = Object.keys(cal).find((x) => /^\d\d-\d\d$/.test(x));
  const pustoy = ['02-29', '12-31', '06-15', '01-02'].find((x) => !cal[x]);
  for (const initial of [s, pustoy].filter(Boolean))
    for (const kadr of prognatDvizhok(dannye, initial)) {
      const t = plohoe(kadr);
      if (t) { oshibok++; console.log(`::error::${code}/muzei/${muzei}/kalendar-dney.js: кириллица в движке календаря — «${t.slice(0, 60)}»`); break; }
    }
}

// Оболочка: словари языков, где есть языковые дни искусства, и сами движки.
const oshibka = (t) => { oshibok++; console.log(`::error::${t}`); };
const bezKommentariev = (js) => js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}])\/\/.*$/gm, '$1');
// Движок со словарём var RU = {…}: ключи верхнего уровня (вложенные {…} и […] — запасной русский, не подписи словаря);
// русская строка в коде мимо RU — ошибка.
function dvizhokRU(put, krome = () => false) {
  const js = fs.readFileSync(put, 'utf8');
  const ruBlok = js.match(/var RU = \{[\s\S]*?\};/)?.[0] ?? '';
  const verh = ruBlok.slice(ruBlok.indexOf('{') + 1).replace(/\{[^{}]*\}/g, '').replace(/\[[^\]]*\]/g, '');
  const klyuchi = [...verh.matchAll(/(\w+)\s*:\s*'/g)].map((m) => m[1]);
  if (!klyuchi.length) oshibka(`${put}: не найден словарь var RU = {…}`);
  for (const stroka of bezKommentariev(js).replace(ruBlok, '').split('\n').filter((x) => !krome(x))) {
    const s = plohoe(stroka);
    if (s) oshibka(`${put}: русская подпись мимо словаря RU — «${s.slice(0, 60)}»`);
  }
  return klyuchi;
}
const SUPPORT = 'public/assets/museum-support.js';
const supportJs = fs.readFileSync(SUPPORT, 'utf8');
const klyuchiChrome = dvizhokRU('public/assets/museum-chrome.js', (x) => /var SLOGAN = /.test(x));
const klyuchiSupport = [...new Set([...supportJs.matchAll(/\bS\.(\w+)/g)].map((m) => m[1]))].filter((x) => x !== 'test' && x !== 'md');
const klyuchiAudiogid = dvizhokRU('public/assets/museum-audioguide.js');
const klyuchiVozvrat = dvizhokRU('public/assets/museum-return.js');
let yazykovObolochki = 0;
for (const code of [...new Set([...parySpisok].filter((p) => p.endsWith(' iskusstvo')).map((p) => p.split(' ')[0]))]) {
  yazykovObolochki++;
  const { chrome, support, audiogid, vozvrat } = strokiObolochki(code);
  for (const [chto, slovar, klyuchi, pristavka] of [['museum-chrome', chrome, klyuchiChrome, 'obol'],
    ['museum-support', support, klyuchiSupport, 'podd'], ['museum-audioguide', audiogid, klyuchiAudiogid, 'agid'],
    ['museum-return', vozvrat, klyuchiVozvrat, 'vozv']]) {
    for (const k of klyuchi) if (!slovar[k]) oshibka(`${code}: подписи «${k}» (${chto}.js) нет в словаре оболочки — добавить ${pristavka}* в src/data/stroki/ru.json`);
    for (const [k, v] of Object.entries(slovar)) {
      const s = plohoe(typeof v === 'string' ? v : JSON.stringify(v));
      if (s) oshibka(`${code}: кириллица в подписи оболочки ${chto}.${k} — «${s.slice(0, 60)}» (перевод: node scripts/perevod-strok.mjs ${code})`);
    }
  }
}
// Игры дня искусства и лупа галереи (r1157-p35): движки — без русских строк мимо словаря, словари языков — без кириллицы.
const MEH = 'public/assets/iskusstvo-mehaniki', LUPA = 'public/assets/rc-lupa.js';
const bezKomm = (js) => js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}])\/\/.*$/gm, '$1');
const klyuchiMeh = new Set(klyuchiStrok('meh.iskusstvo.').map((k) => k.slice('meh.iskusstvo.'.length)));
for (const f of fs.readdirSync(MEH).filter((x) => x.endsWith('.js'))) {
  const js = bezKomm(fs.readFileSync(`${MEH}/${f}`, 'utf8'));
  for (const stroka of js.split('\n')) { const s = plohoe(stroka); if (s) { oshibok++; console.log(`::error::${MEH}/${f}: русская подпись мимо словаря meh.* — «${s.slice(0, 60)}»`); } }
  for (const [, k] of js.matchAll(/\bs\('([\w.-]+)'/g)) if (!klyuchiMeh.has(k)) { oshibok++; console.log(`::error::${MEH}/${f}: подписи «${k}» нет в словаре — добавить meh.iskusstvo.${k} в src/data/stroki/ru.json`); }
}
const lupaJs = fs.readFileSync(LUPA, 'utf8'), lupaRu = lupaJs.match(/var RU = \{[\s\S]*?\};/)?.[0] ?? '';
const klyuchiLupy = new Set(klyuchiStrok('lupa'));
if (!lupaRu) { oshibok++; console.log(`::error::${LUPA}: не найден словарь var RU = {…}`); }
for (const stroka of bezKomm(lupaJs.replace(lupaRu, '')).split('\n')) { const s = plohoe(stroka); if (s) { oshibok++; console.log(`::error::${LUPA}: русская подпись мимо словаря RU/RC_LUPA_STROKI — «${s.slice(0, 60)}»`); } }
for (const [, k] of [...lupaRu.matchAll(/(\w+)\s*:\s*'/g), ...lupaJs.matchAll(/\bt\('(\w+)'\)/g)]) if (!klyuchiLupy.has(k)) { oshibok++; console.log(`::error::${LUPA}: подписи «${k}» нет в словаре — добавить в src/data/stroki/ru.json`); }
let yazykovIgr = 0;
for (const code of [...new Set([...parySpisok].filter((p) => p.endsWith(' iskusstvo')).map((p) => p.split(' ')[0]))]) {
  yazykovIgr++;
  for (const [chto, slovar] of [['игры дня', strokiMehanik('iskusstvo', [...new Set([...klyuchiMeh].map((k) => k.split('.')[0]))], code)], ['лупа', strokiLupy(code)]]) {
    for (const [k, v] of Object.entries(slovar)) { const s = plohoe(v); if (s) { oshibok++; console.log(`::error::${code}: кириллица в подписи (${chto}) ${k} — «${s.slice(0, 60)}» (перевод: node scripts/perevod-strok.mjs ${code})`); } }
  }
}
console.log(`kirillica-yazyka: игры дня и лупа — языков ${yazykovIgr}`);
// «Личный след» и «звание:» счёта (r1159-p35): движок — русское только в var RU, ключи есть в словаре lsj*.
const SLED = 'public/assets/rc-lichnyy-sled.js', SCHET = 'public/assets/museum-score.js';
const sledJs = fs.readFileSync(SLED, 'utf8'), sledRu = sledJs.match(/var RU = \{[\s\S]*?\};/)?.[0] ?? '';
const klyuchiSleda = new Set(klyuchiStrok('lsj').map((k) => k[3].toLowerCase() + k.slice(4)));
if (!sledRu) { oshibok++; console.log(`::error::${SLED}: не найден словарь var RU = {…}`); }
for (const stroka of bezKomm(sledJs.replace(sledRu, '')).split('\n')) { const s = plohoe(stroka); if (s) { oshibok++; console.log(`::error::${SLED}: русская подпись мимо словаря RU/K.s — «${s.slice(0, 60)}»`); } }
for (const [, k] of [...sledRu.replace(/\{\s*one:[^}]*\}/g, "''").matchAll(/(\w+)\s*:\s*'/g), ...sledJs.matchAll(/\bt\('(\w+)'\)/g)]) if (!klyuchiSleda.has(k)) { oshibok++; console.log(`::error::${SLED}: подписи «${k}» нет в словаре — добавить lsj${k[0].toUpperCase() + k.slice(1)} в src/data/stroki/ru.json`); }
const schetJs = bezKomm(fs.readFileSync(SCHET, 'utf8')).replace(/cfg\.zvanie \|\| '[^']*'/, '');
if (!/cfg\.zvanie/.test(fs.readFileSync(SCHET, 'utf8'))) { oshibok++; console.log(`::error::${SCHET}: «звание:» не берётся из cfg.zvanie`); }
for (const stroka of schetJs.split('\n')) { const s = plohoe(stroka); if (s && /звание/.test(s)) { oshibok++; console.log(`::error::${SCHET}: подпись «звание» мимо cfg.zvanie — «${s.slice(0, 60)}»`); } }
for (const code of [...new Set([...parySpisok].filter((p) => p.endsWith(' iskusstvo')).map((p) => p.split(' ')[0]))]) {
  for (const [k, v] of [...Object.entries(strokiLichnyySleda(code)), ['zvanie', strokaYazyka(code, 'zvanie')]]) { const s = plohoe(typeof v === 'string' ? v : JSON.stringify(v)); if (s) { oshibok++; console.log(`::error::${code}: кириллица в подписи (личный след) ${k} — «${s.slice(0, 60)}» (перевод: node scripts/perevod-strok.mjs ${code})`); } }
}
console.log(`kirillica-yazyka: языковых дней ${dney}, пар «язык × музей» для движка календаря ${pary}, языков оболочки ${yazykovObolochki}, находок ${oshibok}`);
if (oshibok) process.exit(1);
