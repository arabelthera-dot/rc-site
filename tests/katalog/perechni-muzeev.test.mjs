// Р1179 (п.97): новый музей — строкой в src/data/museums.json (поля konveyer, perevod_pervym, pasport …), не правкой кода.
// Сторож: строка кода, где названы два и больше музея (перечень вида ['izobreteniya', 'iskusstvo']), — перечень.
// Старые перечни (особая логика старых музеев, Р1042) записаны в базу perechni-muzeev.json по файлам; новый — падение,
// убранный — тоже падение, пока база не уменьшена (храповик, как betterer: https://phenomnomnominal.github.io/betterer/).
// Пересчитать базу: BAZA_ZAPISAT=1 node --test tests/katalog/perechni-muzeev.test.mjs (только когда перечней стало меньше).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const BAZA = 'tests/katalog/perechni-muzeev.json';
const SLUGI = JSON.parse(fs.readFileSync('src/data/museums.json', 'utf8')).museums.map((m) => m.slug);
const esc = (s) => s.replace(/[-]/g, '\\-');
const SLUG = new RegExp(`(?:['"\`](${SLUGI.map(esc).join('|')})['"\`]|[{,]\\s*(${SLUGI.filter((s) => /^\w+$/.test(s)).join('|')})\\s*:)`, 'g');
const PUTI = ['src', 'scripts', '.github/workflows'];
const VID = /\.(mjs|js|ts|astro|py|yml|sh)$/;
const MIMO = /^src\/(content|data)\//;

export function perechni() {
  const faily = execFileSync('git', ['ls-files', ...PUTI], { encoding: 'utf8' }).split('\n')
    .filter((f) => VID.test(f) && !MIMO.test(f) && fs.existsSync(f));
  const schet = {};
  for (const f of faily) {
    const n = fs.readFileSync(f, 'utf8').split('\n')
      .filter((s) => new Set([...s.matchAll(SLUG)].map((m) => m[1] ?? m[2])).size >= 2).length;
    if (n) schet[f] = n;
  }
  return schet;
}

test('новых перечней музеев в коде нет (Р1179)', () => {
  const seychas = perechni();
  if (process.env.BAZA_ZAPISAT === '1') fs.writeFileSync(BAZA, `${JSON.stringify(seychas, null, 2)}\n`);
  const baza = JSON.parse(fs.readFileSync(BAZA, 'utf8'));
  const bolshe = Object.entries(seychas).filter(([f, n]) => n > (baza[f] ?? 0)).map(([f, n]) => `${f}: ${baza[f] ?? 0} → ${n}`);
  assert.deepEqual(bolshe, [], `новый перечень музеев в коде — заведите поле в src/data/museums.json и читайте его (как MUZEI_PASPORT в src/lib/yazyki.mjs):\n${bolshe.join('\n')}`);
  const menshe = Object.entries(baza).filter(([f, n]) => (seychas[f] ?? 0) < n).map(([f, n]) => `${f}: ${n} → ${seychas[f] ?? 0}`);
  assert.deepEqual(menshe, [], `перечней стало меньше — уменьшите базу (${path.basename(BAZA)}): BAZA_ZAPISAT=1 node --test tests/katalog/perechni-muzeev.test.mjs\n${menshe.join('\n')}`);
});
