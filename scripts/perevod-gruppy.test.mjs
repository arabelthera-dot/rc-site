// node --test scripts/perevod-gruppy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { razlozhit, vesa, gruppy } from './perevod-gruppy.mjs';

const K = ['en', 'fr', 'de', 'pt', 'kk', 'my', 'am', 'ro'];

test('не догон — подряд, как раньше', () => {
  assert.deepEqual(razlozhit(K, 4), [['en', 'fr', 'de', 'pt'], ['kk', 'my', 'am', 'ro']]);
  assert.deepEqual(gruppy({ kody: K, razmer: 4, svoiN: 1, dolg: false, fayly: ['x/a/01-01.yaml'] }),
    { gruppy: ['kk,my,am,ro', 'en,fr,de,pt'], svoi: ['kk,my,am,ro'] });
});

test('догон: тяжёлые языки разведены по группам (09.12: kk,my,am,ro — 4 карточки за 180 мин)', () => {
  // долг хвоста: у kk, my, am, ro нет двух карточек из двух, у прочих всё есть
  const fayly = ['src/content/dni-shablon/izobreteniya/01-22.yaml', 'src/content/dni-shablon/ne-sdayutsya/01-22.yaml'];
  const fayl = Object.fromEntries(['en', 'fr', 'de', 'pt'].map((c) => [c, { a: 'x' }]));
  const v = vesa(K, fayly, () => fayl);
  assert.equal(v.kk, 2);
  assert.ok(Math.abs(v.en - 0.2) < 1e-9);
  const g = razlozhit(K, 4, v);
  assert.equal(g.length, 2);
  for (const x of g) assert.equal(x.filter((c) => ['kk', 'my', 'am', 'ro'].includes(c)).length, 2);
  // все языки на месте, ни один не потерян и не повторён
  assert.deepEqual(g.flat().sort(), [...K].sort());
});

test('карточки нет вовсе — все языки по 1, раскладка полная', () => {
  const g = razlozhit(K.concat('ha'), 4, vesa(K.concat('ha'), ['a/b/01-01.yaml'], () => null));
  assert.equal(g.length, 3);
  assert.deepEqual(g.flat().sort(), K.concat('ha').sort());
});

test('svoi — последние группы, в gruppy первыми', () => {
  const r = gruppy({ kody: K, razmer: 2, svoiN: 1, dolg: true, fayly: ['a/b/01-01.yaml'], chitatFayl: () => null });
  assert.equal(r.gruppy.length, 4);
  assert.deepEqual(r.svoi, [r.gruppy[0]]);
});
