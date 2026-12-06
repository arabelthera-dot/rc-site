// node --test scripts/oshibka-shaga.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { podryad, trevozhit, sostoyanie } from './oshibka-shaga.mjs';

const M = 'obratno: ошибка';
const z = (name, metka, conclusion = 'success') => ({ name, conclusion, steps: [{ name: 'obratno', conclusion: 'success' }, { name: M, conclusion: metka }] });

test('состояние прошлого прогона', () => {
  assert.equal(sostoyanie([z('perevesti (en,de)', 'success')], 'perevesti (en,de)', M), 'upal');
  assert.equal(sostoyanie([z('perevesti (en,de)', 'skipped')], 'perevesti (en,de)', M), 'ok');
  assert.equal(sostoyanie([z('perevesti (fr)', 'success')], 'perevesti (en,de)', M), null);
  assert.equal(sostoyanie([z('perevesti (en,de)', 'success', 'cancelled')], 'perevesti (en,de)', M), null);
  // прогон до этой заявки: шага-метки нет — считался прошедшим
  assert.equal(sostoyanie([{ name: 'indexnow', conclusion: 'success', steps: [] }], 'indexnow', M), 'ok');
});

test('счёт подряд', () => {
  assert.equal(podryad([]), 1);
  assert.equal(podryad(['ok', 'upal', 'upal']), 1);
  assert.equal(podryad(['upal', null, 'upal', 'ok', 'upal']), 3);
});

test('тревога с третьего, потом каждое десятое', () => {
  assert.deepEqual([1, 2, 3, 4, 9, 10, 11, 20].map(trevozhit), [false, false, true, false, false, true, false, true]);
});
