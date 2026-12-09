// Порядок витрины музеев = утверждённый порядок src/data/museums.json (Р1182, 09.12.2026): видимые музеи
// (без merged_into) по номеру 1..N. Прежде витрина поднимала музеи с календарём выше — «Космос» (№5) стоял 13-м.
// Проверка готовых страниц: главная и /muzei/ — номера карточек «№ N» должны идти ровно 1..N.
// Запуск: node scripts/poryadok-vitriny.mjs --dist dist   |   --proba — самопроба на строках.
import fs from 'node:fs';
import path from 'node:path';

const nomera = (html) => [...html.matchAll(/class="p-no"[^>]*>№(?:&nbsp;|\s| )*(\d+)</g)].map((m) => Number(m[1]));
const ozhidaem = (vse) => vse.filter((m) => !m.merged_into).map((m) => m.number);
const sverit = (html, nado) => { const est = nomera(html); return est.join() === nado.join() ? null : `есть ${est.join(',')}, надо ${nado.join(',')}`; };

const arg = process.argv.slice(2);
if (arg[0] === '--proba') {
  const k = (n) => `<span class="p-no">№&nbsp;${n}</span>`;
  const nado = ozhidaem([{ number: 1 }, { number: 2 }, { number: 2, merged_into: 'x' }, { number: 3 }]);
  const ok = sverit(k(1) + k(2) + k(3), nado) === null && sverit(k(1) + k(3) + k(2), nado) !== null && sverit(k(1) + k(2), nado) !== null;
  console.log(ok ? 'poryadok-vitriny --proba: ок' : 'poryadok-vitriny --proba: самопроба не прошла');
  process.exit(ok ? 0 : 1);
}
if (arg[0] !== '--dist' || !arg[1]) { console.error('запуск: --dist <папка> | --proba'); process.exit(2); }
const nado = ozhidaem(JSON.parse(fs.readFileSync('src/data/museums.json', 'utf8')).museums);
let plokho = 0;
for (const f of ['index.html', 'muzei/index.html']) {
  const p = path.join(arg[1], f);
  if (!fs.existsSync(p)) { console.error(`poryadok-vitriny: нет ${p}`); plokho++; continue; }
  const o = sverit(fs.readFileSync(p, 'utf8'), nado);
  if (o) { console.error(`poryadok-vitriny: ${f} — порядок витрины не по museums.json: ${o}`); plokho++; }
}
if (plokho) process.exit(1);
console.log(`poryadok-vitriny: главная и /muzei/ — ${nado.length} музеев по порядку museums.json`);
