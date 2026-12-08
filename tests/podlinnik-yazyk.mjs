// Подписи блоков «Где увидеть подлинник» и «Что почитать дальше» — на языке страницы (r1144-p35):
// все служебные слова берутся из src/data/stroki через s, в шаблоне кириллицы нет. Запуск: node tests/podlinnik-yazyk.mjs
import assert from 'node:assert/strict';
import { podlinnikChitatHtml } from '../src/lib/podlinnik-chitat.mjs';
import { stroka } from '../src/lib/yazyki.mjs';

const d = {
  muzei: 'izobreteniya', key: '01-18',
  gde_uvidet: [{ chto: 'Radio', muzej: 'Museum', gorod: 'City', ssylka: 'https://example.org', goskatalog: 'https://goskatalog.ru/x' }],
  chitat_dalshe: [{ avtor: 'Author', nazvanie: 'Book', god: 2000, ssylka: 'https://example.org/b' }],
};
const kirillica = /[Ѐ-ӿ]/;
const html = podlinnikChitatHtml(d, true, true, (k) => `[${k}]`);
assert.ok(!kirillica.test(html), `кириллица в подписях: ${html.match(/[^<>]*[Ѐ-ӿ][^<>]*/)?.[0]}`);
for (const k of ['plGdeUvidet', 'plChitatDalshe', 'plVidelNet', 'plVidelDa', 'plZametka', 'lsZapisGoskatalog', 'lsHranyatsya', 'lsKollekciyaPusta'])
  assert.ok(html.includes(`[${k}]`), `нет подписи ${k}`);
// русская страница — как раньше
assert.match(podlinnikChitatHtml(d, true, true), /Где увидеть подлинник[\s\S]*Я видел вживую[\s\S]*Что почитать дальше/);
assert.equal(stroka('ru', 'plVidelDa'), '✓ Видел вживую');
console.log('podlinnik-yazyk: OK');
