// node --test scripts/okno-otvet.test.mjs — разбор комментария окна недели (Р975 п.27).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { razobrat, prinyat } from './okno-otvet.mjs';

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

// Боевое «принято» (не проба) — журнал музея и pokazan_sergeyu в карточке дня; на временной папке, музеи не трогаем.
function koren(karta) {
  const k = fs.mkdtempSync(path.join(os.tmpdir(), 'okno-'));
  fs.mkdirSync(path.join(k, 'src/content/dni-shablon/muzey'), { recursive: true });
  if (karta) fs.writeFileSync(path.join(k, 'src/content/dni-shablon/muzey/01-05.yaml'), karta);
  return k;
}
const chitat = (k, f) => fs.readFileSync(path.join(k, f), 'utf8');

test('принято: журнал и pokazan_sergeyu сразу после key', () => {
  const k = koren('muzei: muzey\nkey: 01-05\nadres: den\n');
  assert.equal(prinyat(k, { muzey: 'muzey', den: '01-05', proba: false }, 2400, '2026-12-07'), 'журнал + pokazan_sergeyu');
  assert.deepEqual(JSON.parse(chitat(k, 'src/data/okno-otvety/muzey/01-05.json')), { prinyato: '2026-12-07', pr: 2400 });
  assert.equal(chitat(k, 'src/content/dni-shablon/muzey/01-05.yaml'),
    'muzei: muzey\nkey: 01-05\npokazan_sergeyu: {"data":"2026-12-07"}\nadres: den\n');
});

test('принято: первое «да» не переписывается', () => {
  const y = 'key: 01-05\npokazan_sergeyu: {"data":"2026-12-01"}\n';
  const k = koren(y);
  assert.equal(prinyat(k, { muzey: 'muzey', den: '01-05' }, 2400, '2026-12-07'), 'журнал (pokazan_sergeyu уже есть)');
  assert.equal(chitat(k, 'src/content/dni-shablon/muzey/01-05.yaml'), y);
});

test('принято: проба и день без карточки — только журнал', () => {
  const y = 'key: 01-05\n';
  const k = koren(y);
  assert.equal(prinyat(k, { muzey: 'muzey', den: '01-05', proba: true }, 2326, '2026-12-07'), 'журнал');
  assert.equal(chitat(k, 'src/content/dni-shablon/muzey/01-05.yaml'), y);
  assert.equal(JSON.parse(chitat(k, 'src/data/okno-otvety/muzey/01-05.json')).proba, true);
  assert.equal(prinyat(koren(), { muzey: 'muzey', den: '01-06' }, 2400, '2026-12-07'), 'журнал');
});

test('принято: карточка без key — не врёт «вписано»', () => {
  const y = 'muzei: muzey\n';
  const k = koren(y);
  assert.match(prinyat(k, { muzey: 'muzey', den: '01-05' }, 2400, '2026-12-07'), /не вписан/);
  assert.equal(chitat(k, 'src/content/dni-shablon/muzey/01-05.yaml'), y);
});

test('workflow отвечает и в наряд, и в заявку — без gh pr comment', () => {
  const wf = fs.readFileSync(new URL('../.github/workflows/okno-otvet.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(wf.replace(/^\s*#.*$/gm, ''), /gh pr comment/);
  assert.match(wf, /gh issue comment "\$OKNO_PR"/);
});

test('два дня подряд — разные файлы, общий журнал не трогается', () => {
  const k = koren();
  prinyat(k, { muzey: 'muzey', den: '01-10' }, 2401, '2026-12-07');
  prinyat(k, { muzey: 'muzey', den: '01-11' }, 2402, '2026-12-07');
  assert.deepEqual(fs.readdirSync(path.join(k, 'src/data/okno-otvety/muzey')).sort(), ['01-10.json', '01-11.json']);
  assert.equal(fs.existsSync(path.join(k, 'src/data/okno-otvety/muzey.json')), false);
});

test('workflow: своя группа на комментарий — ответ в очереди не выбивается следующим', () => {
  const wf = fs.readFileSync(new URL('../.github/workflows/okno-otvet.yml', import.meta.url), 'utf8');
  assert.match(wf, /group: okno-otvet-\$\{\{ github\.event\.comment\.id \}\}/);
});
