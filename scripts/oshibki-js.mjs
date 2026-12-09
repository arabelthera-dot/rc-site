// Замок «ошибок JS на странице дня нет» (задание Джарвиса r253, 24.10.2026). Корень: сборка переписывает
// href="#…" и внутри строк инлайн-скриптов ('<a href="#'+id+'">' → '/muzei/…/den/ММ-ДД/#id'), а syncProgress
// карикатуры 01-03 делал querySelector(a.getAttribute('href')) — на каждой прокрутке SyntaxError, 260 ошибок
// в консоли, а проверки заявки молчали: glazami мягкая и страницу не листает.
// Проверка: каждая полная страница дня (src/data/full-pages/<музей>/<ММ-ДД>.html) из сборки — телефон 390×844,
// загрузка и прокрутка до низа; любая неперехваченная ошибка JS (pageerror) или console.error не про загрузку
// файла — брак, код 1. --proba: подложенная страница с той же ошибкой обязана дать брак.
// На заявке (Р1175, п.96) — только страницы изменённых дней и музеев (scripts/lib/izmenennye-dni.mjs, git diff с базой,
// как у kartinki-dnya); общая деталь в заявке — все страницы. Без базы (ручной запуск) и с --vse — все страницы;
// полный обход после каждой выкладки — задача oshibki-js в zhivoy.yml.
// Запуск: node scripts/oshibki-js.mjs [--dist dist] [--baza origin/main] [--vse] [--proba]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { serveDist } from './lib/dist.mjs';
import { vybrat } from './lib/izmenennye-dni.mjs';
const pw = await import(process.env.PW || 'playwright'); const chromium = pw.chromium || pw.default.chromium;

const argv = process.argv.slice(2), i = argv.indexOf('--dist'), PROBA = argv.includes('--proba'), b = argv.indexOf('--baza');
const BAZA = b >= 0 ? argv[b + 1] : process.env.GITHUB_BASE_REF ? `origin/${process.env.GITHUB_BASE_REF}` : null;
const ROOT = path.resolve(i >= 0 ? argv[i + 1] : 'dist'), POTOKOV = 4;
const PROBA_HTML = `<!doctype html><meta charset="utf-8"><div id="acts"><a href="/muzei/x/den/01-01/#hero">1</a></div>
<div style="height:3000px" id="hero"></div><script>addEventListener('scroll',()=>document.querySelector(
document.querySelector('#acts a').getAttribute('href')))</script>`;
const server = await serveDist(ROOT, { svoi: { '/__proba/': PROBA_HTML } });
const SITE = server.url.slice(0, -1);
const nachalo = Date.now();
let rezhim = 'все страницы';

let adresa;
if (PROBA) adresa = ['/__proba/'];
else {
  const FP = 'src/data/full-pages';
  adresa = fs.readdirSync(FP).flatMap(m => fs.readdirSync(path.join(FP, m)).filter(f => /^\d\d-\d\d\.html$/.test(f))
    .map(f => `/muzei/${m}/den/${f.slice(0, 5)}/`)).sort();
  if (BAZA && !argv.includes('--vse')) {
    let fajly = null;
    try { fajly = execFileSync('git', ['diff', '--name-only', `${BAZA}...HEAD`], { encoding: 'utf8' }).split('\n').filter(Boolean); }
    catch { console.log(`::warning::oshibki-js: нет базы ${BAZA} — изменённые дни не определить, проверяю все страницы`); }
    const v = fajly && vybrat(fajly, new Set([...fs.readdirSync(FP), ...fs.readdirSync('src/content/days')]));
    if (v && v.vse) rezhim = `все страницы: общая деталь ${v.prichina}`;
    else if (v) {
      adresa = adresa.filter(a => { const [, , m, , d] = a.split('/'); return v.dni.has(`${m}/${d}`) || v.muzei.has(m); });
      rezhim = `изменённые: дни ${[...v.dni].join(' ') || '—'}; музеи целиком ${[...v.muzei].join(' ') || '—'}`;
    }
  }
  console.log(`oshibki-js: ${rezhim} — страниц ${adresa.length}`);
  const net = adresa.filter(a => !fs.existsSync(path.join(ROOT, a, 'index.html')));
  if (net.length) { console.log(`БРАК: полной страницы нет в сборке (${net.length}): ${net.join(' ')}`); process.exitCode = 1; }
  adresa = adresa.filter(a => !net.includes(a));
}

const browser = await chromium.launch();
const brak = [];
async function proverit(a) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(), osh = [];
  p.on('pageerror', e => osh.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_/.test(m.text())) osh.push(m.text()); });
  // Наружу из проверки не ходим: внешние запросы (счётчик, карты) обрываются, их отказ — не ошибка страницы.
  await p.route(u => !u.href.startsWith(SITE), rt => rt.abort());
  try { await p.goto(SITE + a, { waitUntil: 'load', timeout: 30000 }); } catch (e) { osh.push('не открылась: ' + e.message); }
  await p.waitForTimeout(500);
  for (let n = 0; n < 80; n++) {
    const konec = await p.evaluate(() => { scrollBy(0, innerHeight * 0.8); return innerHeight + scrollY >= document.documentElement.scrollHeight - 2; }).catch(() => true);
    await p.waitForTimeout(60);
    if (konec) break;
  }
  await p.waitForTimeout(300);
  await ctx.close();
  if (osh.length) brak.push(a);
  console.log(`${a} — ${osh.length ? `БРАК: ошибок JS ${osh.length}: ${[...new Set(osh)].slice(0, 2).join(' | ')}` : 'ок'}`);
}
const ochered = [...adresa];
await Promise.all(Array.from({ length: POTOKOV }, async () => { while (ochered.length) await proverit(ochered.shift()); }));
await browser.close(); server.close();

if (PROBA) {
  if (brak.length) console.log('Проба: подложенная ошибка syncProgress поймана — замок работает.');
  else { console.log('Проба ПРОВАЛЕНА: подложенная ошибка JS не поймана.'); process.exitCode = 1; }
} else {
  const itog = `oshibki-js: ${rezhim}. Страниц ${adresa.length}, с ошибками JS ${brak.length}, ${((Date.now() - nachalo) / 1000).toFixed(0)} с.`;
  console.log('\n' + itog);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, itog + '\n');
  if (brak.length) process.exitCode = 1;
}
