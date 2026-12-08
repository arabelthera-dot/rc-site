// node --test scripts/vykladka-starye.test.mjs — старые выкладки не держат машины (п.89, Р1129, 08.12.2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { kogoSnyat } from './vykladka-starye.mjs';

test('08.12 12:12: прошлый прогон ждёт машины для zerkalo/msk/ves — снимается', () => {
  assert.deepEqual(kogoSnyat(900, [{ id: 48042071957, run_number: 898, head_branch: 'main', zadachi: ['queued', 'queued', 'queued', 'pending'] }]), [48042071957]);
});

test('идущую выкладку не рвём: есть задача in_progress — прогон остаётся', () => {
  assert.deepEqual(kogoSnyat(900, [{ id: 1, run_number: 899, head_branch: 'main', zadachi: ['in_progress', 'queued'] }]), []);
});

test('более новые прогоны и не main не трогаем', () => {
  assert.deepEqual(kogoSnyat(900, [
    { id: 2, run_number: 901, head_branch: 'main', zadachi: ['queued'] },
    { id: 3, run_number: 899, head_branch: 'vetka', zadachi: ['queued'] },
  ]), []);
});
