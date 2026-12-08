// node --test scripts/chasy/chasy.test.mjs — внешние часы расписаний (п.89, 08.12.2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ZADANIYA, prosrocheny } from './chasy.mjs';

// Срабатываний в сутки по полям «минуты часы» простого cron ('*', '*/n', списки).
const chislo = (pole, vsego) => (pole === '*' ? vsego : pole.startsWith('*/') ? vsego / Number(pole.slice(2)) : pole.split(',').length);

test('таблица сходится с .yml: период = cron, есть ручной пуск, выключатель задания тот же', () => {
  for (const z of ZADANIYA) {
    const yml = readFileSync(new URL(`../../.github/workflows/${z.fayl}`, import.meta.url), 'utf8');
    const crony = [...yml.matchAll(/^\s*- cron: '([^']+)'/gm)].map((m) => m[1].split(' '));
    assert.equal(crony.length, 1, `${z.fayl}: одна строка cron`);
    const [m, h, dom, mon, dow] = crony[0];
    assert.ok(dom === '*' && mon === '*' && dow === '*', `${z.fayl}: только ежесуточные cron`);
    assert.equal(1440 / (chislo(m, 60) * chislo(h, 24)), z.min, `${z.fayl}: период`);
    assert.match(yml, /^\s*workflow_dispatch:/m, `${z.fayl}: ручной пуск`);
    for (const imya of z.vkl.toString().match(/v\.([A-Z_]+)/g) || []) assert.ok(yml.includes(`vars.${imya.slice(2)}`), `${z.fayl}: ${imya}`);
  }
});

const seychas = Date.parse('2026-12-08T07:00:00Z');
const nazad = (min) => new Date(seychas - min * 60_000).toISOString();
const vars = { STOROZH_VKL: '1', AVTOSLIYANIE: '1', VETKI_SVEZHIE: '1', SMOKE_TEST: '1' };

test('просрочено — пускать; свежее, выключенное, непрочитанное — нет', () => {
  const posledniy = Object.fromEntries(ZADANIYA.map((z) => [z.fayl, nazad(5)]));
  posledniy['storozh.yml'] = nazad(31);        // 20 + 10 запаса
  posledniy['smoke.yml'] = nazad(600);         // выключен ниже
  posledniy['globalping.yml'] = null;          // прогонов не было
  delete posledniy['zerkalo.yml'];             // не прочитано
  const p = prosrocheny(ZADANIYA, posledniy, { ...vars, SMOKE_TEST: '0' }, seychas).map((z) => z.fayl);
  assert.deepEqual(p, ['storozh.yml', 'globalping.yml']);
});

test('граница запаса: 29 мин для 20-минутного — рано, сутки + 2 ч для суточного — пора', () => {
  const p = prosrocheny(ZADANIYA, { 'storozh.yml': nazad(29), 'zerkalo.yml': nazad(1440 + 121) }, vars, seychas).map((z) => z.fayl);
  assert.deepEqual(p, ['zerkalo.yml']);
});

test('выключатель «по умолчанию вкл.»: пустая переменная — вкл., 0 — выкл.', () => {
  const z = ZADANIYA.find((x) => x.fayl === 'media-dostup.yml');
  assert.equal(z.vkl({}), true);
  assert.equal(z.vkl({ MEDIA_DOSTUP: '' }), true);
  assert.equal(z.vkl({ MEDIA_DOSTUP: '0' }), false);
});
