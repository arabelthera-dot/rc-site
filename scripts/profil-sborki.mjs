// Сводка профиля процессора сборки (п.89, Р1129, 09.12.2026): где сборка тратит время. Первые страницы ждут общую
// синхронную работу 1–2 мин (прогон 48258021595: /404, /avtory-izobrazheniy, /detyam, /doska начаты в 08:12:54 и все
// кончились через +2m 4s, до них ещё 2:15 тишины), а из журнала Astro не видно, чья она. Профиль пишет сам Node
// (NODE_OPTIONS=--cpu-prof, .github/workflows/profil-sborki.yml), здесь — самый большой файл папки (процесс astro build).
// Как в мире — https://nodejs.org/en/learn/getting-started/profiling и формат профиля Chrome DevTools
// (https://chromedevtools.github.io/devtools-protocol/tot/Profiler/#type-Profile): узлы, отсчёты, промежутки в мкс.
// Запуск: node scripts/profil-sborki.mjs <папка профилей> [сколько строк, 40]
import fs from 'node:fs';
import path from 'node:path';

const papka = process.argv[2];
const N = Number(process.argv[3]) || 40;
const fayly = fs.readdirSync(papka).filter((f) => f.endsWith('.cpuprofile')).map((f) => path.join(papka, f));
if (!fayly.length) { console.log(`::error::в ${papka} нет .cpuprofile`); process.exit(1); }
const fayl = fayly.sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0];
const p = JSON.parse(fs.readFileSync(fayl, 'utf8'));

const uzly = new Map(p.nodes.map((n) => [n.id, n]));
const roditel = new Map();
for (const n of p.nodes) for (const c of n.children ?? []) roditel.set(c, n.id);
const korotko = (u) => (u || '(встроенное)').replace(/^file:\/\//, '').replace(/^.*?\/(node_modules|src|dist|scripts)\//, '$1/');
const imya = (n) => `${n.callFrame.functionName || '(безымянная)'} ${korotko(n.callFrame.url)}:${n.callFrame.lineNumber + 1}`;

// Собственное время узла — сумма промежутков его отсчётов; полное — своё плюс всех потомков (функция в стеке —
// считается один раз, рекурсия не удваивает).
const svoe = new Map();
const polnoe = new Map();
const poFaylu = new Map();
const poMinutam = new Map();
let t = 0;
for (let i = 0; i < p.samples.length; i++) {
  const dt = p.timeDeltas[i] ?? 0;
  t += dt;
  const id = p.samples[i];
  const n = uzly.get(id);
  svoe.set(imya(n), (svoe.get(imya(n)) ?? 0) + dt);
  const f = korotko(n.callFrame.url);
  poFaylu.set(f, (poFaylu.get(f) ?? 0) + dt);
  const min = Math.floor(t / 60e6);
  const m = poMinutam.get(min) ?? new Map();
  const seen = new Set();
  for (let u = id; u !== undefined; u = roditel.get(u)) {
    const k = imya(uzly.get(u));
    if (seen.has(k)) continue;
    seen.add(k);
    polnoe.set(k, (polnoe.get(k) ?? 0) + dt);
    if (/(^|\/)(src|dist)\//.test(korotko(uzly.get(u).callFrame.url))) m.set(k, (m.get(k) ?? 0) + dt);
  }
  poMinutam.set(min, m);
}
const sek = (us) => (us / 1e6).toFixed(1).padStart(7);
const verh = (map, n, filtr = () => true) => [...map].filter(([k]) => filtr(k)).sort((a, b) => b[1] - a[1]).slice(0, n);

console.log(`профиль ${path.basename(fayl)}: ${(fs.statSync(fayl).size / 1e6).toFixed(0)} МБ, ${sek(t).trim()} с, отсчётов ${p.samples.length}`);
console.log('\n== своё время, с ==');
for (const [k, v] of verh(svoe, N)) console.log(sek(v), k);
console.log('\n== по файлам, с ==');
for (const [k, v] of verh(poFaylu, N)) console.log(sek(v), k);
console.log('\n== полное время функций сайта (src/, dist/), с ==');
for (const [k, v] of verh(polnoe, N, (k) => /\s(src|dist)\//.test(k))) console.log(sek(v), k);
console.log('\n== по минутам: что сайта занимало минуту (полное время, топ-5) ==');
for (const [min, m] of [...poMinutam].sort((a, b) => a[0] - b[0])) {
  console.log(`-- минута ${min}`);
  for (const [k, v] of verh(m, 5)) console.log(sek(v), k);
}
