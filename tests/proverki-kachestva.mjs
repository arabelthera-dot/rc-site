#!/usr/bin/env node
// Проверки качества дня (Р909, src/lib/proverki-kachestva.mjs) на подставном дне: повтор находится только между
// разными блоками, снимок без лицензии и снимок Русского музея помечаются, мёртвая ссылка (404) меняется на
// музейную ссылку того же снимка, «сомнительная» (таймаут) не меняется. Данные изобретений (Р1035 п.13): совпадение
// одних дат — не повтор, подписи кнопок «Узнать подробнее/Свернуть» не склеиваются с текстом; zum берёт лицензию
// обложки; лицензии проверяются у всех музеев, флагом не выключаются. Запуск: node tests/proverki-kachestva.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { povtory, licenzii, neotkryvayutsya, zamenaSsylok, preduprezhdeniyaKachestva, preduprezhdeniyaLicenziy, vklyucheno } from '../src/lib/proverki-kachestva.mjs';

const fraza = 'В 1866 году Перов написал тройку детей, которые тащат обледеневшую бочку с водой в гору.';
const d = {
  muzei: 'iskusstvo', key: '99-99',
  fakty: [{ id: 'fakty', udary: [{ summary: fraza, det: ['Мальчик в центре — Вася, сын тётушки Марьи.'] }] }],
  story: { abzacy: ['Зимой у Тверской заставы художник встретил крестьянку.', 'Тройка детей, которые тащат обледеневшую бочку с водой в гору, — так в 1866 году написал Перов.'] },
  sudba: { geroi: [{ imya: 'Вася', kartochki: [{ kogda: '1866', t: 'Мальчик в центре — Вася, сын тётушки Марьи.' }] }] },
  oblozhka: { src: '/muzei/iskusstvo/media/a.jpg', license: 'общественное достояние', data_source: 'https://mertvyy.example/a', hranitel: 'Третьяковская галерея',
    prava: { baza: 'tretyakov', ssylka: 'https://my.tretyakov.ru/app/masterpiece/8400' } },
  zum: { src: '/muzei/iskusstvo/media/b.jpg' },
  figures: [{ src: '/muzei/iskusstvo/img/c.jpg', license: 'общественное достояние', hranitel: 'Государственный Русский музей', data_source: 'https://medlenno.example/c' },
    { src: '/muzei/iskusstvo/img/e.jpg' }],
};

const p = povtory(d);
assert.equal(p.length, 2, 'повторы: fakty↔story и fakty↔sudba');
assert.ok(p.some((x) => x.gde1 === 'fakty №1' && x.gde2 === 'story абзац 2'));
assert.ok(p.some((x) => x.gde2.startsWith('sudba «Вася»')));

const l = licenzii(d);
assert.deepEqual(l.bez.map((x) => x.put), ['figures.1'], 'zum — та же картина, что обложка: лицензия обложки');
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

// Изобретения: одна дата в разных блоках — не повтор; кнопки раскрытия не склеиваются со следующей фразой.
const izo = {
  muzei: 'izobreteniya', key: '99-99',
  fakty: [{ id: 'fakty', udary: [{ summary: '2 января 1959 года, 19:41 по московскому времени.' }, { summary: 'Луна-1 прошла в шести тысячах километров от поверхности Луны и ушла к Солнцу.' }] }],
  story: { abzacy: [{ html: '<p>Ракета стартовала 2 января 1959 года, в 19:41 по московскому времени.</p>', t: '' },
    { html: '<details><summary>Узнать подробнее</summary><p>Луна-1 прошла в шести тысячах километров от поверхности Луны и ушла к Солнцу.</p><button>Свернуть</button></details><p>Станцию назвали «Мечтой».</p>' }] },
};
const pi = povtory(izo);
assert.equal(pi.length, 1, 'изобретения: один настоящий повтор, дата — не повтор');
assert.equal(pi[0].fraza2, 'Луна-1 прошла в шести тысячах километров от поверхности Луны и ушла к Солнцу.');

// Лицензии — у всех музеев, без флага: день не под флагом всё равно получает п.31.
assert.equal(vklyucheno('kakoy-to-muzei', '01-01'), false);
const chuzhoy = { muzei: 'kakoy-to-muzei', key: '01-01', oblozhka: { src: '/a.jpg' } };
assert.deepEqual(preduprezhdeniyaLicenziy(chuzhoy), ['kakoy-to-muzei/01-01 [п.31 нет лицензии] oblozhka: /a.jpg']);
const den = fs.readFileSync('src/lib/den-obshchee.mjs', 'utf8');
assert.match(den, /if \(!kachestvoVkl\(muzei, key\)\) return \{[^}]*kachestvo: preduprezhdeniyaLicenziy\(r\.data\)/, 'сборка: день без флага — лицензии всё равно');
console.log('✓ proverki-kachestva: повторы, лицензии, мёртвые ссылки, данные изобретений, лицензии у всех музеев');
