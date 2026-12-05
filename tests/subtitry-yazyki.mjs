// Сторож субтитров на языках перевода (Р909 п.28): флаг равен реестру data/reestry/vyklyuchateli.json, предложения собираются из строк и делятся по паузе,
// перевод раскладывается по строкам не длиннее предела во времени предложения. Запуск: node tests/subtitry-yazyki.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {
  ruVtt, imyaPerevoda, razobratVtt, predlozheniya, razlozhit, sobratVtt, otpechatok, dorozhkiPerevoda,
} from '../src/lib/subtitry-yazyki.mjs';
import { sverkaFlaga } from '../scripts/reestr-vyklyuchateley.mjs';

sverkaFlaga('src/lib/subtitry-yazyki.mjs', 'VKL_SUBTITRY_YAZYKI');
assert.ok(ruVtt('public/muzei/iskusstvo/video/day-02jan-troyka.vtt'));
assert.ok(!ruVtt('day-02jan-troyka.en.vtt'));
assert.equal(imyaPerevoda('a/day-x.vtt', 'zh-Hans'), 'a/day-x.zh-Hans.vtt');

const ru = `WEBVTT

00:00:00.250 --> 00:00:03.873
«Тройка» Василия Перова, трое детей

00:00:05.088 --> 00:00:07.000
Трое детей тащат бочку. Художник В. Г. Перов

00:00:07.000 --> 00:00:09.262
писал их с натуры.
`;
const r = razobratVtt(ru);
assert.equal(r.length, 3);
const p = predlozheniya(r);
assert.deepEqual(p.map((x) => x.t), ['«Тройка» Василия Перова, трое детей', 'Трое детей тащат бочку.', 'Художник В. Г. Перов писал их с натуры.']);
assert.equal(p[0].start, 250); assert.equal(p[0].end, 3873); // пауза 1,2 с — граница без точки
assert.equal(p[2].end, 9262); // конец предложения — конец его строки
assert.ok(p[1].end <= p[2].start);

const stroki = razlozhit('Three children are dragging a heavy barrel of water through the snowy street of Moscow.', 1000, 5000, 'en');
assert.ok(stroki.length >= 2 && stroki.every((s) => s.t.length <= 42));
assert.equal(stroki[0].start, 1000); assert.equal(stroki.at(-1).end, 5000);
stroki.forEach((s, i) => i && assert.equal(s.start, stroki[i - 1].end));
assert.ok(razlozhit('三个孩子拖着一个沉重的水桶穿过莫斯科下雪的街道走向远方', 0, 3000, 'zh-Hans').every((s) => [...s.t].length <= 16));

// файл перевода с отпечатком подлинника — дорожка есть только при включённом флаге и только пока подлинник тот же
const dir = fs.mkdtempSync('/tmp/subtitry-');
fs.writeFileSync(`${dir}/day-t.vtt`, ru);
fs.writeFileSync(`${dir}/day-t.en.vtt`, sobratVtt(stroki, 'en', otpechatok(ru)));
const yazyki = [{ code: 'ru', name: 'Русский' }, { code: 'en', name: 'English' }, { code: 'de', name: 'Deutsch' }];
assert.deepEqual(dorozhkiPerevoda(`${dir}/day-t.vtt`, '/v/day-t.vtt?v=2', yazyki, 'iskusstvo', false), []);
assert.deepEqual(dorozhkiPerevoda(`${dir}/day-t.vtt`, '/v/day-t.vtt?v=2', yazyki, 'iskusstvo', true), [{ code: 'en', name: 'English', src: '/v/day-t.en.vtt?v=2' }]);
assert.deepEqual(dorozhkiPerevoda(`${dir}/day-t.vtt`, '/v/day-t.vtt?v=2', yazyki, 'drugoy', true), []);
fs.writeFileSync(`${dir}/day-t.vtt`, ru.replace('бочку', 'сани'));
assert.deepEqual(dorozhkiPerevoda(`${dir}/day-t.vtt`, '/v/day-t.vtt?v=2', yazyki, 'iskusstvo', true), [], 'устаревший перевод не показывается');
fs.rmSync(dir, { recursive: true });
console.log('subtitry-yazyki: флаг по реестру, предложения и раскладка в порядке');
