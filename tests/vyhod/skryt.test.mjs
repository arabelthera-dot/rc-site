// Пробы флага «скрыт до „да“ Сергея» (Р1032 п.7, src/lib/vyhod.mjs): скрытый день на живой сборке не выходит,
// на проверочной (RC_POKAZ_SKRYTYE=1) выходит; день без поля — как раньше. Запуск из корня: node --test tests/vyhod/skryt.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { vyshel, skryt } from '../../src/lib/vyhod.mjs';
import { polyaDnya } from '../../src/lib/forma-dnya.mjs';

const sPokazom = (zn, f) => { const b = process.env.RC_POKAZ_SKRYTYE; if (zn === undefined) delete process.env.RC_POKAZ_SKRYTYE; else process.env.RC_POKAZ_SKRYTYE = zn; try { return f(); } finally { if (b === undefined) delete process.env.RC_POKAZ_SKRYTYE; else process.env.RC_POKAZ_SKRYTYE = b; } };
const den = { museum: 'iskusstvo', key: '01-01' };

test('день без поля выходит, как раньше', () => {
  assert.equal(skryt(den), false);
  assert.equal(sPokazom(undefined, () => vyshel(den)), true);
});
test('скрытый день на живой сборке не выходит', () => {
  assert.equal(sPokazom(undefined, () => vyshel({ ...den, skryt_do_da: true })), false);
  assert.equal(sPokazom('0', () => vyshel({ ...den, skryt_do_da: true })), false);
});
test('скрытый день в проверочной сборке и предпросмотре выходит', () => {
  assert.equal(sPokazom('1', () => vyshel({ ...den, skryt_do_da: true })), true);
});
test('карточка шаблона (muzei) скрывается так же', () => {
  assert.equal(sPokazom(undefined, () => vyshel({ muzei: 'iskusstvo', key: '01-01', skryt_do_da: true })), false);
});
test('схема дня: поле только true', () => {
  const s = z.object(polyaDnya({}));
  assert.ok(s.safeParse({ skryt_do_da: true }).success);
  assert.ok(s.safeParse({}).success);
  assert.ok(!s.safeParse({ skryt_do_da: false }).success);
});
