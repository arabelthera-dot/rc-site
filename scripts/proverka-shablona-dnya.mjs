// Общий шаблон дня — одна версия (Р1035, Р1179). Для каждого музея без layout_dnya в каталоге проверяются все выпущенные
// карточки adres: den: <meta name="rc-shablon"> содержит <музей>@<версия>, русские подписи совпадают с карточкой или общими
// строками, числа в заголовках фактов и в игре «Найдите деталь» верны. Собственные layout не проверяются этим сценарием.
// Общие файлы шаблона по-прежнему защищены записью заморозки iskusstvo; новому музею своя запись не нужна.
// Запуск: node scripts/proverka-shablona-dnya.mjs --proba && node scripts/proverka-shablona-dnya.mjs --dist dist
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import yaml from 'js-yaml';
import { PODPISI_OBSHCHIE, PODPISI_SHABLONA, versiyaShablona, zamorozka } from '../src/lib/shablon-dnya.mjs';
import { vyshel } from '../src/lib/vyhod.mjs';
import { obrazecOn } from '../src/lib/obrazec-r1191.mjs';

const args = process.argv.slice(2);
const DIST = args.includes('--dist') ? args[args.indexOf('--dist') + 1] : 'dist';
const KARTOCHKI = 'src/content/dni-shablon';
// раздел страницы → поле карточки (подпись шаблона)
const RAZDELY = { zoom: 'zum.kicker', poryadok: 'poryadok.kicker', kompoziciya: 'kompoziciya.kicker', quiz: 'quiz.kicker', result: 'result.kicker', calendar: 'kalendar.kicker' };
const tekst = (h) => h.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
const pole = (d, put) => put.split('.').reduce((o, k) => o?.[k], d);
const razdel = (html, id) => {
  const i = html.search(new RegExp(`<section\\b[^>]*\\bid="${id}"`));
  return i < 0 ? null : html.slice(i, html.indexOf('</section>', i) + 1 || undefined);
};

// Единственный перечень особых layout — компоненты страниц; их музей задаёт каталог, а не этот сценарий.
export function muzeiObshchegoShablona(katalog, koren = process.cwd()) {
  return katalog.filter((m) => !m.layout_dnya && fs.existsSync(path.join(koren, KARTOCHKI, m.slug))).map((m) => m.slug);
}

// Находки одной страницы дня. У музея без своих подписей русская подпись сначала берётся из карточки, как в podpisShablona().
export function nahodkiDnya(html, versiya, stroki, muzei, kartochka = {}) {
  const out = [];
  const meta = /<meta\b[^>]*\bname="rc-shablon"[^>]*\bcontent="([^"]*)"/.exec(html)?.[1];
  if (meta !== `${muzei}@${versiya}`) out.push(`нарисован не общим шаблоном: rc-shablon=${meta ?? '(нет)'} ≠ ${muzei}@${versiya}`);
  if (stroki) for (const [id, put] of Object.entries(RAZDELY)) {
    const r = razdel(html, id);
    if (!r) continue;
    const k = /<div class="kicker">([\s\S]*?)<\/div>/.exec(r)?.[1];
    const svoi = PODPISI_SHABLONA[muzei];
    const klyuch = (svoi ?? PODPISI_OBSHCHIE)[put];
    const nado = svoi ? stroki[klyuch] : pole(kartochka, put) ?? stroki[klyuch];
    if (nado !== undefined && (k === undefined || tekst(k) !== nado)) out.push(`#${id}: подпись «${k === undefined ? '(нет)' : tekst(k)}» ≠ общей «${nado}»`);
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

// Включённый образец Р1191 не должен молча заменяться обычной или старой страницей. Пустые необязательные поля не требуем.
export function nahodkiObrazca(html, d) {
  const out = [];
  if (!/<html\b[^>]*\bdata-obrazec="r1191"/.test(html)) out.push('нет data-obrazec="r1191"');
  const bloki = [['sohranit', true], ['svyaz-segodnya', d.svyaz_segodnya], ['dokument-epohi', d.dokument_epohi]];
  for (const [id, nuzhen] of bloki) if (nuzhen && !new RegExp(`<section\\b[^>]*\\bid="${id}"`).test(html)) out.push(`нет блока #${id}`);
  return out;
}

const dniShablona = (muzei) => fs.readdirSync(path.join(KARTOCHKI, muzei))
  .filter((f) => /^\d\d-\d\d\.yaml$/.test(f))
  .map((f) => ({ key: f.slice(0, 5), kartochka: yaml.load(fs.readFileSync(path.join(KARTOCHKI, muzei, f), 'utf8')) }))
  .filter((d) => d.kartochka.adres === 'den')
  // День, который сборка не выпускает (skryt_do_da до «да» Сергея, будущая дата при RC_PO_DATE), рисуется «День готовится».
  .filter((d) => vyshel({ muzei, key: d.key }));

if (args.includes('--proba')) {
  const v = 'abc123', st = { iskPoryadokKicker: 'Расставьте по порядку', iskQuizKicker: 'Проверьте себя' };
  const str = (o = {}) => `<meta name="rc-shablon" content="${o.meta ?? (o.muzei ?? 'iskusstvo') + '@' + v}">`
    + `<section class="block" id="poryadok"><div class="wrap"><div class="kicker">${o.por ?? 'Расставьте по порядку'}</div></div></section>`
    + `<section id="f"><h2 class="fakty-zag">${o.zag ?? '3 фактов'}</h2><ol class="udary"><li id="fakt-1"></li><li id="fakt-2"></li></ol></section>`
    + `<section id="f2"><h2 class="fakty-zag">Ещё ${o.esh ?? 1} фактов</h2><ol class="udary"><li id="fakt-3"></li></ol></section>`
    + `<p><button class="btn gold" id="gstart" type="button">Найдите деталь · ${o.n ?? 4} за 60 секунд</button></p><p id="gceli">Золотые точки — подсказки (3). Найдите сами (4): а, б</p>`;
  const horoshie = [
    { html: str(), muzei: 'iskusstvo' }, { html: str({ zag: 'Картина и художник' }), muzei: 'iskusstvo' },
    { html: str({ muzei: 'probnyy' }), muzei: 'probnyy' },
    { html: str({ muzei: 'probnyy', por: 'Порядок событий' }), muzei: 'probnyy', kartochka: { poryadok: { kicker: 'Порядок событий' } } },
  ];
  const plohie = [
    { html: str({ meta: 'iskusstvo@old' }), muzei: 'iskusstvo' }, { html: str({ por: 'Расставь по порядку' }), muzei: 'iskusstvo' },
    { html: str({ zag: '15 фактов' }), muzei: 'iskusstvo' }, { html: str({ esh: 2 }), muzei: 'iskusstvo' },
    { html: str({ n: 3 }), muzei: 'iskusstvo' }, { html: str().replace(/<meta[^>]*>/, ''), muzei: 'iskusstvo' },
    { html: str({ muzei: 'probnyy', meta: 'iskusstvo@' + v }), muzei: 'probnyy' },
    { html: str({ muzei: 'probnyy', por: 'Чужая подпись' }), muzei: 'probnyy' },
  ];
  const n = (d) => nahodkiDnya(d.html, v, st, d.muzei, d.kartochka);
  const ne = [...horoshie.filter((d) => n(d).length), ...plohie.filter((d) => !n(d).length)];
  const z = { versiya: v, etalony_nuzhno: 3, etalony: [] };
  const et = (k, w = { 390: 'a.png', 1280: 'b.png' }) => ({ key: k, versiya: v, ...w });
  if (zamorozka('iskusstvo', z, v) || !zamorozka('iskusstvo', z, 'novaya') || zamorozka('iskusstvo', { ...z, etalony: [et('01-01'), et('01-02'), et('01-03')] }, 'novaya')
    || !zamorozka('iskusstvo', { ...z, etalony: [et('01-01'), et('01-02'), et('01-03', { 390: 'a.png' })] }, 'novaya')) ne.push('заморозка');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-shablon-proba-'));
  try {
    for (const m of ['probnyy', 'osobennyy']) fs.mkdirSync(path.join(dir, KARTOCHKI, m), { recursive: true });
    const spisok = muzeiObshchegoShablona([{ slug: 'probnyy' }, { slug: 'osobennyy', layout_dnya: 'DenOsobennyy' }, { slug: 'net-kartochek' }], dir);
    if (spisok.join(',') !== 'probnyy') ne.push(`обход каталога: ${spisok.join(',')}`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const obr = '<html data-obrazec="r1191"><section id="sohranit"></section><section id="svyaz-segodnya"></section><section id="dokument-epohi"></section></html>';
  const denObrazca = { svyaz_segodnya: 'связь', dokument_epohi: 'документ' };
  if (nahodkiObrazca(obr, denObrazca).length || nahodkiObrazca(obr, {}).length) ne.push('исправный образец не пропущен');
  for (const [chto, html] of [['признак', '<html><section id="sohranit"></section><section id="svyaz-segodnya"></section><section id="dokument-epohi"></section></html>'],
    ['альбом', '<html data-obrazec="r1191"><section id="svyaz-segodnya"></section><section id="dokument-epohi"></section></html>'],
    ['связь', '<html data-obrazec="r1191"><section id="sohranit"></section><section id="dokument-epohi"></section></html>'],
    ['документ', '<html data-obrazec="r1191"><section id="sohranit"></section><section id="svyaz-segodnya"></section></html>']]) {
    if (!nahodkiObrazca(html, denObrazca).length) ne.push(`образец без ${chto} пропущен`);
  }
  if (ne.length) { console.error('proverka-shablona-dnya --proba: проверка ошиблась на', ne); process.exit(1); }
  console.log(`proverka-shablona-dnya --proba: ${plohie.length + 6} заведомо плохих пойманы, ${horoshie.length + 3} хороших пропущены; обход каталога и образец проверены`);
  process.exit(0);
}

const katalog = JSON.parse(fs.readFileSync('src/data/museums.json', 'utf8')).museums;
const zamorozki = JSON.parse(fs.readFileSync('src/data/shablon-dnya-zamorozka.json', 'utf8'));
const stroki = JSON.parse(fs.readFileSync('src/data/stroki/ru.json', 'utf8'));
const ruStroki = stroki.ru ?? stroki;
const nahodki = [];
let stranic = 0;
const poMuzeyam = [];
for (const muzei of muzeiObshchegoShablona(katalog)) {
  const versiya = versiyaShablona(muzei);
  // Общий layout имеет один отпечаток и одну исходную запись заморозки; отдельная запись новому slug не нужна.
  const zam = zamorozka(muzei, zamorozki[muzei] ?? zamorozki.iskusstvo, versiya);
  if (zam) nahodki.push(zam);
  // русская страница — dist/muzei/…, переводные — dist/<язык>/muzei/…; подписи сверяются только у русской
  const korni = ['', ...fs.readdirSync(DIST, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(DIST, e.name, 'muzei', muzei, 'den'))).map((e) => e.name)];
  let uMuzeya = 0;
  for (const { key, kartochka } of dniShablona(muzei)) for (const k of korni) {
    const f = path.join(DIST, k, 'muzei', muzei, 'den', key, 'index.html');
    if (!fs.existsSync(f)) { if (!k) nahodki.push(`${muzei}/${key}: нет страницы ${f}`); continue; }
    stranic++; uMuzeya++;
    const html = fs.readFileSync(f, 'utf8');
    for (const n of nahodkiDnya(html, versiya, k ? null : ruStroki, muzei, kartochka)) nahodki.push(`${path.relative(DIST, f)}: ${n}`);
    if (!k && obrazecOn({ ...kartochka, muzei, key }, true)) {
      for (const n of nahodkiObrazca(html, kartochka)) nahodki.push(`${path.relative(DIST, f)}: образец Р1191: ${n}`);
    }
  }
  poMuzeyam.push(`${muzei}: ${uMuzeya}`);
}
for (const n of nahodki) console.log(`::error::${n}`);
console.log(`proverka-shablona-dnya: ${stranic} страниц дней (${poMuzeyam.join(', ')}), находок ${nahodki.length}`);
if (nahodki.length) process.exit(1);
