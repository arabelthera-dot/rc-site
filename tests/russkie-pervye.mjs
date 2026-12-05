// Сторож рамки «Русские первые» (Р909 п.32): флаг равен реестру data/reestry/vyklyuchateli.json, годы и разница — из подписей, склонение «год/года/лет».
// Запуск: node tests/russkie-pervye.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { russkiePervye, let_ } from '../src/lib/russkie-pervye.mjs';
import { sverkaFlaga } from '../scripts/reestr-vyklyuchateley.mjs';

sverkaFlaga('src/lib/russkie-pervye.mjs', 'VKL_RUSSKIE_PERVYE');
assert.deepEqual([1, 2, 5, 11, 18, 21, 22, 112].map(let_), ['1 год', '2 года', '5 лет', '11 лет', '18 лет', '21 год', '22 года', '112 лет']);
const den = (ru, zp) => ({ oblozhka: { podpis: ru, data_source: 'https://a.ru/' }, sravnenie: { zapad: { podpis: zp, muzei: 'М', data_source: 'https://b.org/' } } });
const r = russkiePervye(den('Василий Перов, «Тройка», 1866. Холст, масло. Третьяковская галерея.', 'Жюль Бретон, «Песня жаворонка», 1884. Холст, масло.'));
assert.equal(r.raznica, 18);
assert.equal(r.ru.muzei, 'Третьяковская галерея');
assert.equal(r.vyvod, 'Василий Перов, «Тройка» — 1866. Жюль Бретон, «Песня жаворонка» — 1884. Русская картина — на 18 лет раньше.');
assert.ok(russkiePervye(den('А, «Б», 1918. Х.', 'В, «Г», 1914. Х.')).oshibka, 'русская позже — рамки нет');
assert.ok(russkiePervye(den('А, «Б». Х.', 'В, «Г», 1914. Х.')).oshibka, 'нет года — рамки нет');
execFileSync('node', ['scripts/russkie-pervye.mjs'], { stdio: 'inherit' });
console.log('russkie-pervye: сторож в норме');
