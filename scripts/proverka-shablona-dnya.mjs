// Шаблон дня — одна общая версия (Р1035, мера 4 разбора заплаток 05.12). Каждый день музея искусства с карточкой
// adres: den (src/content/dni-shablon/iskusstvo/ММ-ДД.yaml) в dist нарисован общим шаблоном: <meta name="rc-shablon">
// с версией из src/lib/shablon-dnya.mjs; на русской странице подписи шаблона — строки src/data/stroki/ru.json, а не копия
// из карточки дня («Расставь»/«Расставьте» между ветками); число в заголовке фактов — сколько фактов на странице
// («Пятнадцать фактов» при десяти); «Найдите деталь · N» и «Найдите сами (N)» — одно число. Плюс заморозка шаблона
// до эталонных дней (src/data/shablon-dnya-zamorozka.json). Находка — ::error и код выхода 1.
// Запуск: node scripts/proverka-shablona-dnya.mjs --proba && node scripts/proverka-shablona-dnya.mjs --dist dist
import fs from 'node:fs';
import path from 'node:path';
import { PODPISI_SHABLONA, versiyaShablona, zamorozka } from '../src/lib/shablon-dnya.mjs';
import { vyshel } from '../src/lib/vyhod.mjs';

const MUZEI = 'iskusstvo';
const args = process.argv.slice(2);
const DIST = args.includes('--dist') ? args[args.indexOf('--dist') + 1] : 'dist';
// раздел страницы → поле карточки (подпись шаблона)
const RAZDELY = { zoom: 'zum.kicker', poryadok: 'poryadok.kicker', kompoziciya: 'kompoziciya.kicker', quiz: 'quiz.kicker', result: 'result.kicker', calendar: 'kalendar.kicker' };
const tekst = (h) => h.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
const razdel = (html, id) => {
  const i = html.search(new RegExp(`<section\\b[^>]*\\bid="${id}"`));
  return i < 0 ? null : html.slice(i, html.indexOf('</section>', i) + 1 || undefined);
};

// Находки одной страницы дня: versiya — версия шаблона сборки, stroki — строки языка (null — подписи не сверяются).
export function nahodkiDnya(html, versiya, stroki) {
  const out = [];
  const meta = /<meta\b[^>]*\bname="rc-shablon"[^>]*\bcontent="([^"]*)"/.exec(html)?.[1];
  if (meta !== `${MUZEI}@${versiya}`) out.push(`нарисован не общим шаблоном: rc-shablon=${meta ?? '(нет)'} ≠ ${MUZEI}@${versiya}`);
  if (stroki) for (const [id, put] of Object.entries(RAZDELY)) {
    const r = razdel(html, id);
    if (!r) continue;
    const k = /<div class="kicker">([\s\S]*?)<\/div>/.exec(r)?.[1];
    const nado = stroki[PODPISI_SHABLONA[MUZEI][put]];
    if (k === undefined || tekst(k) !== nado) out.push(`#${id}: подпись «${k === undefined ? '(нет)' : tekst(k)}» ≠ общей «${nado}»`);
  }
  const vsego = (html.match(/<li id="fakt-\d+"/g) ?? []).length;
  const chasti = html.split('<h2 class="fakty-zag">').slice(1);
  chasti.forEach((c, i) => {
    const zag = tekst(c.slice(0, c.indexOf('</h2>')));
    const m = /^(Ещё\s+|Еще\s+)?(\d+)/.exec(zag);
    if (!m) return;
    const blok = c.slice(0, c.search(/<h2 class="fakty-zag">|<\/section>/) + 1 || undefined);
    const nado = m[1] || i > 0 ? (blok.match(/<li id="fakt-\d+"/g) ?? []).length : vsego;
    if (Number(m[2]) !== nado) out.push(`заголовок фактов «${zag}»: число ${m[2]}, а фактов ${nado}`);
  });
  const knopka = /<button[^>]*id="gstart"[^>]*>[^<]*?·\s*(\d+)/.exec(html)?.[1];
  const celi = /<p id="gceli"[^>]*>[^<]*?\((\d+)\)\s*:/.exec(html)?.[1];
  if (knopka && celi !== undefined && knopka !== celi) out.push(`«Найдите деталь · ${knopka}», а «Найдите сами (${celi})»`);
  return out;
}

const KARTOCHKI = 'src/content/dni-shablon/' + MUZEI;
const dniShablona = () => fs.readdirSync(KARTOCHKI).filter((f) => /^\d\d-\d\d\.yaml$/.test(f) && /^adres:\s*den\s*$/m.test(fs.readFileSync(path.join(KARTOCHKI, f), 'utf8'))).map((f) => f.slice(0, 5))
  // День, который сборка не выпускает (skryt_do_da до «да» Сергея, будущая дата при RC_PO_DATE), рисуется «День готовится» —
  // судим только выпущенные, по той же vyshel(), что и сайт (src/lib/vyhod.mjs).
  .filter((key) => vyshel({ muzei: MUZEI, key }));

if (args.includes('--proba')) {
  const v = 'abc123', st = { iskPoryadokKicker: 'Расставьте по порядку', iskQuizKicker: 'Проверьте себя' };
  const str = (o = {}) => `<meta name="rc-shablon" content="${o.meta ?? 'iskusstvo@' + v}">`
    + `<section class="block" id="poryadok"><div class="wrap"><div class="kicker">${o.por ?? 'Расставьте по порядку'}</div></div></section>`
    + `<section id="f"><h2 class="fakty-zag">${o.zag ?? '3 фактов'}</h2><ol class="udary"><li id="fakt-1"></li><li id="fakt-2"></li></ol></section>`
    + `<section id="f2"><h2 class="fakty-zag">Ещё ${o.esh ?? 1} фактов</h2><ol class="udary"><li id="fakt-3"></li></ol></section>`
    + `<p><button class="btn gold" id="gstart" type="button">Найдите деталь · ${o.n ?? 4} за 60 секунд</button></p><p id="gceli">Золотые точки — подсказки (3). Найдите сами (4): а, б</p>`;
  const horoshie = [str(), str({ zag: 'Картина и художник' })];
  const plohie = [str({ meta: 'iskusstvo@old' }), str({ por: 'Расставь по порядку' }), str({ zag: '15 фактов' }), str({ esh: 2 }), str({ n: 3 }), str().replace(/<meta[^>]*>/, '')];
  const ne = [...horoshie.filter((h) => nahodkiDnya(h, v, st).length), ...plohie.filter((h) => !nahodkiDnya(h, v, st).length)];
  const z = { versiya: v, etalony_nuzhno: 3, etalony: [] };
  const et = (k, w = { 390: 'a.png', 1280: 'b.png' }) => ({ key: k, versiya: v, ...w });
  if (zamorozka(MUZEI, z, v) || !zamorozka(MUZEI, z, 'novaya') || zamorozka(MUZEI, { ...z, etalony: [et('01-01'), et('01-02'), et('01-03')] }, 'novaya')
    || !zamorozka(MUZEI, { ...z, etalony: [et('01-01'), et('01-02'), et('01-03', { 390: 'a.png' })] }, 'novaya')) ne.push('заморозка');
  if (ne.length) { console.error('proverka-shablona-dnya --proba: проверка ошиблась на', ne); process.exit(1); }
  console.log(`proverka-shablona-dnya --proba: ${plohie.length + 2} заведомо плохих пойманы, ${horoshie.length + 2} хороших пропущены`);
  process.exit(0);
}

const versiya = versiyaShablona(MUZEI);
const nahodki = [];
const zam = zamorozka(MUZEI, JSON.parse(fs.readFileSync('src/data/shablon-dnya-zamorozka.json', 'utf8'))[MUZEI], versiya);
if (zam) nahodki.push(zam);
const stroki = JSON.parse(fs.readFileSync('src/data/stroki/ru.json', 'utf8'));
const ruStroki = stroki.ru ?? stroki;
// русская страница — dist/muzei/…, переводные — dist/<язык>/muzei/…; подписи сверяются только у русской
const korni = ['', ...fs.readdirSync(DIST, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(DIST, e.name, 'muzei', MUZEI, 'den'))).map((e) => e.name)];
let stranic = 0;
for (const key of dniShablona()) for (const k of korni) {
  const f = path.join(DIST, k, 'muzei', MUZEI, 'den', key, 'index.html');
  if (!fs.existsSync(f)) { if (!k) nahodki.push(`${MUZEI}/${key}: нет страницы ${f}`); continue; }
  stranic++;
  for (const n of nahodkiDnya(fs.readFileSync(f, 'utf8'), versiya, k ? null : ruStroki)) nahodki.push(`${path.relative(DIST, f)}: ${n}`);
}
for (const n of nahodki) console.log(`::error::${n}`);
console.log(`proverka-shablona-dnya: ${stranic} страниц дней ${MUZEI}, версия шаблона ${versiya}, находок ${nahodki.length}`);
if (nahodki.length) process.exit(1);
