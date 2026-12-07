// node --test scripts/okno-otvet.test.mjs — разбор комментария окна недели (Р975 п.27).
import test from 'node:test';
import assert from 'node:assert/strict';
import { razobrat } from './okno-otvet.mjs';

// Тело комментария — как его пишет ~/workspace/tools/okno-otvet.py (kommentariy).
const telo = (otmetka, proba = false) => `<!-- okno-otvet:iskusstvo/01-05 -->\n**${otmetka}** (iskusstvo)\n\n`
  + `Ответ из окна недели, Телеграм 07.12.2026 14:50 МСК, дословно:\n\n> окно 2326 iskusstvo ${otmetka}\n\n`
  + (proba ? '_Проба машины (Р975 п.27), не ответ Сергея._\n\n' : '') + '— внёс `tools/okno-otvet.py`';

test('принято', () => {
  assert.deepEqual(razobrat(telo('01-05: принято Сергеем')), { deystvie: 'prinyato', muzey: 'iskusstvo', den: '01-05', proba: false });
});

test('правка целиком, «**» внутри не обрывает', () => {
  const o = razobrat(telo('01-05: правка: заменить **жирное** в подписи'));
  assert.equal(o.deystvie, 'pravka');
  assert.equal(o.tekst, 'заменить **жирное** в подписи');
});

test('проба помечена', () => {
  assert.equal(razobrat(telo('01-05: правка: проба', true)).proba, true);
  assert.equal(razobrat(telo('01-05: правка: проба')).proba, false);
});

test('чужой день и без метки — не ответ', () => {
  assert.equal(razobrat(telo('01-06: принято Сергеем')).deystvie, 'net');
  assert.equal(razobrat('**01-05: принято Сергеем**').deystvie, 'net');
});
