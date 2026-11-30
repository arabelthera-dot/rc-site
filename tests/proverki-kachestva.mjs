#!/usr/bin/env node
// Проверки качества дня (Р909, src/lib/proverki-kachestva.mjs) на подставном дне: повтор находится только между
// разными блоками, снимок без лицензии и снимок Русского музея помечаются, мёртвая ссылка (404) меняется на
// музейную ссылку того же снимка, «сомнительная» (таймаут) не меняется. Запуск: node tests/proverki-kachestva.mjs
import assert from 'node:assert/strict';
import { povtory, licenzii, neotkryvayutsya, zamenaSsylok, preduprezhdeniyaKachestva } from '../src/lib/proverki-kachestva.mjs';

const fraza = 'В 1866 году Перов написал тройку детей, которые тащат обледеневшую бочку с водой в гору.';
const d = {
  muzei: 'iskusstvo', key: '99-99',
  fakty: [{ id: 'fakty', udary: [{ summary: fraza, det: ['Мальчик в центре — Вася, сын тётушки Марьи.'] }] }],
  story: { abzacy: ['Зимой у Тверской заставы художник встретил крестьянку.', 'Тройка детей, которые тащат обледеневшую бочку с водой в гору, — так в 1866 году написал Перов.'] },
  sudba: { geroi: [{ imya: 'Вася', kartochki: [{ kogda: '1866', t: 'Мальчик в центре — Вася, сын тётушки Марьи.' }] }] },
  oblozhka: { src: '/muzei/iskusstvo/media/a.jpg', license: 'общественное достояние', data_source: 'https://mertvyy.example/a', hranitel: 'Третьяковская галерея',
    prava: { baza: 'tretyakov', ssylka: 'https://my.tretyakov.ru/app/masterpiece/8400' } },
  zum: { src: '/muzei/iskusstvo/media/b.jpg' },
  figures: [{ src: '/muzei/iskusstvo/img/c.jpg', license: 'общественное достояние', hranitel: 'Государственный Русский музей', data_source: 'https://medlenno.example/c' }],
};

const p = povtory(d);
assert.equal(p.length, 2, 'повторы: fakty↔story и fakty↔sudba');
assert.ok(p.some((x) => x.gde1 === 'fakty №1' && x.gde2 === 'story абзац 2'));
assert.ok(p.some((x) => x.gde2.startsWith('sudba «Вася»')));

const l = licenzii(d);
assert.deepEqual(l.bez.map((x) => x.put), ['zum']);
assert.deepEqual(l.rm.map((x) => x.put), ['figures.0']);

const mertvye = { 'https://mertvyy.example/a': { kod: '404' }, 'https://medlenno.example/c': { kod: 'TimeoutError' } };
const n = neotkryvayutsya(d, mertvye);
assert.equal(n.find((x) => x.url.includes('mertvyy')).zamena.url, 'https://my.tretyakov.ru/app/masterpiece/8400');
assert.equal(n.find((x) => x.url.includes('medlenno')).zamena, null);
const z = zamenaSsylok(d, mertvye);
assert.equal(z.oblozhka.data_source, 'https://my.tretyakov.ru/app/masterpiece/8400');
assert.equal(z.figures[0].data_source, 'https://medlenno.example/c');
assert.equal(d.oblozhka.data_source, 'https://mertvyy.example/a', 'исходный день не меняется');
assert.equal(preduprezhdeniyaKachestva(d, mertvye).length, 6);
console.log('✓ proverki-kachestva: повторы, лицензии, мёртвые ссылки');
