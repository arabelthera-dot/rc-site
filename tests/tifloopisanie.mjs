// Сторож аудиоописания (Р909 п.16): флаг равен реестру data/reestry/vyklyuchateli.json, у каждого дня с обложкой ≥3 абзацев с паспортом,
// вход озвучки совпадает с движком. Запуск: node tests/tifloopisanie.mjs
import fs from 'node:fs';
import yaml from 'js-yaml';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { tifloTekst, mesto } from '../src/lib/tifloopisanie.mjs';
import { sverkaFlaga } from '../scripts/reestr-vyklyuchateley.mjs';

sverkaFlaga('src/lib/tifloopisanie.mjs', 'VKL_TIFLO');
assert.equal(mesto(0.1, 0.9), 'Слева внизу');
assert.equal(mesto(0.5, 0.5), 'В центре');
let n = 0;
for (const muzei of ['iskusstvo']) {
  for (const f of fs.readdirSync(`src/content/dni-shablon/${muzei}`).filter((x) => x.endsWith('.yaml'))) {
    const d = yaml.load(fs.readFileSync(`src/content/dni-shablon/${muzei}/${f}`, 'utf8'));
    if (!d?.oblozhka) continue;
    const t = tifloTekst(d);
    assert.ok(t.length >= 3, `${muzei}/${f}: в описании меньше трёх абзацев`);
    assert.ok(t.every((p) => !/<|undefined|null/.test(p)), `${muzei}/${f}: в описании разметка или пустое поле`);
    n++;
  }
}
execFileSync('node', ['scripts/tifloopisanie.mjs', '--proverka'], { stdio: 'inherit' });
console.log(`tifloopisanie: ${n} дней, описание в норме`);
