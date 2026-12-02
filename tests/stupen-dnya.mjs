#!/usr/bin/env node
// Ступень готовности дня (Р975 п.28, tools/stupen-dnya.mjs): правило отнесения на подставных причинах.
// Хоть один отказ → «нельзя»; только мелочи → «надо доделать»; ничего → «можно показывать». Запуск: node tests/stupen-dnya.mjs
import assert from 'node:assert/strict';
import { PRAVILA, stupen, prichinyDnya } from '../tools/stupen-dnya.mjs';

// Порог у каждой причины — один из двух уровней, и у каждой есть объяснение простыми словами.
for (const [vid, p] of Object.entries(PRAVILA)) {
  assert.ok(['otkaz', 'meloch'].includes(p.uroven), `${vid}: уровень ${p.uroven}`);
  assert.ok(p.slovami && !/[a-z_]{4,}/.test(p.slovami), `${vid}: объяснение без кода`);
}

assert.equal(stupen([]).imya, 'можно показывать');
const m = stupen([{ vid: 'razmer', tekst: 'a' }, { vid: 'razmer', tekst: 'b' }, { vid: 'k_faktu', tekst: 'c' }]);
assert.equal(m.imya, 'надо доделать');
assert.deepEqual(m.spisok.map((s) => [s.vid, s.mest]), [['razmer', 2], ['k_faktu', 1]]);
const n = stupen([{ vid: 'povtor_teksta', tekst: 'a' }, { vid: 'kadr_xx', tekst: 'b' }]);
assert.equal(n.imya, 'нельзя');
assert.equal(n.spisok[0].vid, 'kadr_xx', 'отказы в списке первыми');
// Неизвестная причина — строже, не мягче.
assert.equal(stupen([{ vid: 'novaya', tekst: 'x' }]).stupen, 'nelzya');

// Дня нет — «нельзя».
assert.equal(stupen(await prichinyDnya('iskusstvo', '99-99')).stupen, 'nelzya');
console.log('✓ tests/stupen-dnya.mjs');
