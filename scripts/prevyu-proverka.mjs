// Ручная проверка адреса превью (Р968 п.1; в CI не ставится — Р627): страница открывается, картинки не битые,
// нет ответов ≥400 и запросов мимо своего хоста. Экран телефона 390×844, прокрутка до конца (ленивые картинки).
// Запуск: node scripts/prevyu-proverka.mjs <адрес> [снимок.png]; код выхода 1 — есть битое.
import { chromium } from 'playwright';

const url = process.argv[2];
if (!url) { console.error('нужно: node scripts/prevyu-proverka.mjs <адрес> [снимок.png]'); process.exit(2); }
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const plohie = []; const hosty = new Set();
p.on('response', (r) => { if (r.status() >= 400) plohie.push(r.status() + ' ' + r.url()); });
p.on('requestfailed', (r) => plohie.push('FAIL ' + r.url()));
p.on('request', (r) => hosty.add(new URL(r.url()).host));
const otvet = await p.goto(url, { waitUntil: 'networkidle', timeout: 90000 });
for (let y = 0; y < 60; y++) { await p.mouse.wheel(0, 1500); await p.waitForTimeout(150); }
await p.waitForLoadState('networkidle');
const img = await p.$$eval('img', (a) => ({
  vsego: a.length,
  bity: a.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src),
}));
const svoy = new URL(url).host;
const chuzhie = [...hosty].filter((h) => h !== svoy);
console.log(JSON.stringify({ kod: otvet?.status(), title: await p.title(), img, plohie: plohie.slice(0, 20), chuzhie }, null, 1));
if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
await b.close();
process.exit(otvet?.status() === 200 && !img.bity.length && !plohie.length ? 0 : 1);
