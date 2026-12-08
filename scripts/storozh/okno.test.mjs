// node --test scripts/storozh/okno.test.mjs — сторож окна: «принято» без дня на живом сайте (Р975 п.27).
import test from 'node:test';
import assert from 'node:assert/strict';
import { nedoshlo } from './okno.mjs';

const seychas = Date.parse('2026-12-07T20:00:00Z');
const k = (den, chasov, login = 'arabelthera-dot', otmetka = 'принято Сергеем') => ({
  user: { login }, created_at: new Date(seychas - chasov * 3600_000).toISOString(), html_url: `https://x/${den}`,
  body: `<!-- okno-otvet:iskusstvo/${den} -->\n**${den}: ${otmetka}** (iskusstvo)\n`,
});
const zhivye = { iskusstvo: { muzey: 'iskusstvo', otvety: { '01-10': { prinyato: '2026-12-07' } } } };

test('дошедшее молчит, недошедшее старше порога — строка', () => {
  assert.deepEqual(nedoshlo([k('01-10', 3), k('01-11', 3)], 'arabelthera-dot', zhivye, seychas, 120), ['iskusstvo/01-11 https://x/01-11']);
});

test('моложе порога, чужой, правка — мимо', () => {
  const kk = [k('01-11', 1), k('01-12', 3, 'github-actions[bot]'), k('01-13', 3, 'arabelthera-dot', 'правка: убрать подпись')];
  assert.deepEqual(nedoshlo(kk, 'arabelthera-dot', zhivye, seychas, 120), []);
});

test('музея нет в живых (файл не открылся) — недошло', () => {
  assert.deepEqual(nedoshlo([k('01-10', 3)], 'arabelthera-dot', {}, seychas, 120), ['iskusstvo/01-10 https://x/01-10']);
});
