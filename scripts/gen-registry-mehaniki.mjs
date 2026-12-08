// Реестр механик дня искусства (Р906, шаг 5 стандарта дня): одна механика — свой public/assets/iskusstvo-mehaniki/<поле>.js и .css,
// в шапке .js — «@mehanika pole=<поле карточки> nazvanie=<название из REGISTRY.md>». Номер (M-NN) берётся из таблиц
// docs/interactive/REGISTRY.md russian-civilization по названию механики — свой номер в коде не пишется.
// Выход — src/data/mehaniki-iskusstvo.json [{ pole, nomer, nazvanie, js, css }] по возрастанию номера; из него DenIskusstvo.astro
// подключает файлы механик, что есть у дня. Ошибка (выход 1): у механики нет номера в реестре, у названия два номера,
// два файла с одним номером или полем, нет .css рядом с .js.
// Запуск: node scripts/gen-registry-mehaniki.mjs        (реестр — $RC_REGISTRY или ~/projects/russian-civilization/docs/interactive/REGISTRY.md)
// Нет REGISTRY.md (сборка на GitHub) — номера берутся из прежнего src/data/mehaniki-iskusstvo.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PAPKA = 'public/assets/iskusstvo-mehaniki';
const VYHOD = 'src/data/mehaniki-iskusstvo.json';
const REGISTRY = process.env.RC_REGISTRY || path.join(os.homedir(), 'projects/russian-civilization/docs/interactive/REGISTRY.md');
const SHAPKA = /@mehanika\s+pole=([a-z]+)\s+nazvanie=(.+)/;

const oshibki = [];
const nomeraPoImeni = new Map();
if (fs.existsSync(REGISTRY)) {
  // строка таблицы: | M-16 | **Найди деталь** | …
  for (const [, nomer, imya] of fs.readFileSync(REGISTRY, 'utf8').matchAll(/^\|\s*(M-\d+)\s*\|\s*\*\*(.+?)\*\*\s*\|/gm)) {
    if (!nomeraPoImeni.has(imya)) nomeraPoImeni.set(imya, new Set());
    nomeraPoImeni.get(imya).add(nomer);
  }
} else {
  const prezhnie = fs.existsSync(VYHOD) ? JSON.parse(fs.readFileSync(VYHOD, 'utf8')) : [];
  for (const m of prezhnie) nomeraPoImeni.set(m.nazvanie, new Set([m.nomer]));
  console.log(`gen-registry-mehaniki: нет ${REGISTRY} — номера из прежнего ${VYHOD}`);
}

const mehaniki = [];
for (const f of fs.readdirSync(PAPKA).filter((f) => f.endsWith('.js') && f !== 'obshchee.js').sort()) {
  const shapka = SHAPKA.exec(fs.readFileSync(path.join(PAPKA, f), 'utf8').split('\n')[0]);
  if (!shapka) { oshibki.push(`${f}: первая строка без «@mehanika pole=… nazvanie=…»`); continue; }
  const [, pole, nazvanie] = [shapka[0], shapka[1], shapka[2].trim()];
  const css = f.replace(/\.js$/, '.css');
  if (!fs.existsSync(path.join(PAPKA, css))) oshibki.push(`${f}: нет ${css}`);
  const nomera = [...(nomeraPoImeni.get(nazvanie) ?? [])];
  if (!nomera.length) { oshibki.push(`${f}: «${nazvanie}» нет в ${REGISTRY} — внести механику в реестр`); continue; }
  if (nomera.length > 1) { oshibki.push(`${f}: у «${nazvanie}» в реестре номера ${nomera.join(', ')}`); continue; }
  mehaniki.push({ pole, nomer: nomera[0], nazvanie, js: `iskusstvo-mehaniki/${f}`, css: `iskusstvo-mehaniki/${css}` });
}
for (const k of ['nomer', 'pole']) {
  const vse = mehaniki.map((m) => m[k]);
  for (const v of new Set(vse.filter((v, i) => vse.indexOf(v) !== i))) oshibki.push(`${k} ${v} — у двух механик: ${mehaniki.filter((m) => m[k] === v).map((m) => m.js).join(', ')}`);
}
if (oshibki.length) { console.error('gen-registry-mehaniki:\n  ' + oshibki.join('\n  ')); process.exit(1); }
mehaniki.sort((a, b) => Number(a.nomer.slice(2)) - Number(b.nomer.slice(2)));
fs.writeFileSync(VYHOD, JSON.stringify(mehaniki, null, 2) + '\n');
console.log(`gen-registry-mehaniki: механик ${mehaniki.length} — ${mehaniki.map((m) => `${m.nomer} ${m.pole}`).join(', ')}`);
