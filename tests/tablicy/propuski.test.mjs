// Храповик пропусков разборщика таблиц (Р1035 п.22, разбор заплаток 05.12.2026).
// Корень: адаптер 'todo', музей без таблиц на диске или без адаптера разборщик scripts/tablicy/razbor.mjs пропускал
// молча — сверка «таблица = запись» по такому музею не шла, и этого никто не видел. Теперь счёт пропущенных — итоговой
// строкой разбора и в сводке прогона; здесь — счёт не растёт выше планки. Стало меньше — опустить планку здесь же.
// Запуск: node --test tests/tablicy/propuski.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { propuski, svodkaPropuskov } from '../../scripts/tablicy/razbor.mjs';

// Замер 05.12.2026: 12 музеев, все с адаптером и таблицами в data/tablicy/ — пропущено 0.
const PLANKA = 0;

test(`пропущенных музеев не больше планки ${PLANKA}`, () => {
  const p = propuski();
  svodkaPropuskov(p);
  assert.ok(p.chislo <= PLANKA, `пропущено ${p.chislo} > планки ${PLANKA}: todo [${p.todo}], таблиц нет [${p.netTablic}], `
    + `без адаптера [${p.bezAdaptera}] — описать адаптер в scripts/tablicy/adaptery.json и положить таблицы, а не поднимать планку`);
});

test('проба: todo, отсутствие таблиц и музей без адаптера считаются', () => {
  const days = fs.mkdtempSync(path.join(os.tmpdir(), 'propuski-'));
  for (const m of ['a', 'b', 'c', 'd']) fs.mkdirSync(path.join(days, m));
  const p = propuski({ _kak: 'x', a: 'todo', b: { papka: 'net' }, c: { papka: 'est' } }, days, (s) => s === 'c');
  assert.deepEqual([p.todo, p.netTablic, p.bezAdaptera, p.chislo, p.vsego], [['a'], ['b'], ['d'], 3, 4]);
  fs.rmSync(days, { recursive: true });
});
