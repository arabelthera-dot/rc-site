// node --test scripts/perevod-potolok.test.mjs — потолок облака на весь перевод (п.89, Р1129, 08.12.2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mesta, POTOLOK, STATUSY, zanyatoUProgona } from './perevod-potolok.mjs';

test('08.12 08:45: догон 10 + слияние 5 — слиянию остаётся 2, вместе не больше потолка', () => {
  assert.equal(mesta(5, false, [{ dolg: true, oblako: 10 }]), 2);
  assert.ok(10 + mesta(5, false, [{ dolg: true, oblako: 10 }]) <= POTOLOK);
});

test('пусто — сколько просили; задания сверх max-parallel не раздувают счёт', () => {
  assert.equal(mesta(10, true, []), 10);
  assert.equal(mesta(5, false, [{ dolg: false, oblako: 11 }]), 5); // 11 групп слияния, идут 5 → занято 5, свободно 7
});

test('нижние пределы: слияние — 1, догон — 5', () => {
  const polno = [{ dolg: false, oblako: 5 }, { dolg: false, oblako: 5 }, { dolg: true, oblako: 10 }];
  assert.equal(mesta(5, false, polno), 1);
  assert.equal(mesta(10, true, polno), 5);
});

test('perevod.yml зовёт потолок в plan и даёт ему права actions: read (write — с толчком догону)', () => {
  const yml = readFileSync(new URL('../.github/workflows/perevod.yml', import.meta.url), 'utf8');
  assert.match(yml, /node scripts\/perevod-potolok\.mjs "\$OBLAKO" "\$DOLG"/);
  const plan = yml.slice(yml.indexOf('\n  plan:'), yml.indexOf('\n  perevesti:'));
  assert.match(plan, /^\s+actions: (read|write)/m);
});

test('08.12 11:10: прогон с ждущими заданиями GitHub числит queued — потолок смотрит и его', () => {
  assert.deepEqual([...STATUSY].sort(), ['in_progress', 'queued']);
  const kod = readFileSync(new URL('./perevod-potolok.mjs', import.meta.url), 'utf8');
  assert.match(kod, /STATUSY\.flatMap/);
  assert.doesNotMatch(kod, /runs\?status=in_progress/);
});

// Слиянию мест меньше 5 — plan отдаёт карточки в долг (perevod.yml, О2 п.4, 08.12.2026): max-parallel потом не растёт.
test('08.12 14:46, 48085402688: слиянию 1 место из 5 — в долг; пусто — 5, переводит само; догону не меньше 5', () => {
  const prochie = [{ dolg: true, oblako: 12 }, { dolg: true, oblako: 10 }, { dolg: false, oblako: 10 }];
  assert.ok(mesta(5, false, prochie) < 5);
  assert.equal(mesta(5, false, []), 5);
  assert.ok(mesta(10, true, prochie) >= 5);
});

test('perevod.yml: слияние с местами меньше 5 — в долг и толчок догону, plan может пустить догон', () => {
  const y = readFileSync(new URL('../.github/workflows/perevod.yml', import.meta.url), 'utf8');
  assert.match(y, /M=\$\(node scripts\/perevod-potolok\.mjs 5 false\)\n\s*if \[ "\$M" -lt 5 \]; then[\s\S]{0,300}-f dolg=true[\s\S]{0,200}gruppy=\[\]/);
  assert.match(y, /actions: write {2}# облачные задания других прогонов перевода/);
});

// Занято — то, что идёт (r1148-p4, 08.12.2026): старые прогоны с max-parallel 1 держали по машине, а в счёт шли по 5 и 9.
test('08.12 17:47: четыре прогона по 1 идущему заданию — догону 8 мест, не 5; свежий прогон без идущих — места целиком', () => {
  const polzut = [
    { dolg: false, oblako: 7, idut: 1 }, { dolg: false, oblako: 9, idut: 1 },
    { dolg: true, oblako: 9, idut: 1 }, { dolg: false, oblako: 10, idut: 1 },
  ];
  assert.equal(mesta(10, true, polzut), 8);
  assert.equal(mesta(5, false, polzut.filter((p) => !p.dolg)), 5);
  assert.equal(zanyatoUProgona({ dolg: true, oblako: 11, idut: 0 }), 10);
  assert.equal(zanyatoUProgona({ dolg: false, oblako: 11 }), 5);
  assert.equal(zanyatoUProgona({ dolg: true, oblako: 11, idut: 10 }), 10);
});

// Догон января — первым на места (r1149-p4, 08.12.2026): 19:2x догон 48122516844 — 5 облачных идут, 4 группы ждут.
test('08.12 19:2x: слиянию догон занят целиком — мест меньше 5, в долг; догону слияния — только идущие', () => {
  const sejchas = [
    { dolg: true, oblako: 9, idut: 5 },
    { dolg: false, oblako: 7, idut: 1 }, { dolg: false, oblako: 7, idut: 1 }, { dolg: false, oblako: 4, idut: 1 },
  ];
  assert.equal(zanyatoUProgona(sejchas[0], 10, false), 9);
  assert.equal(zanyatoUProgona(sejchas[0], 10, true), 5);
  assert.ok(mesta(5, false, sejchas) < 5);
  assert.equal(mesta(10, true, sejchas.slice(1)), 9);
  assert.equal(mesta(5, false, sejchas.slice(1)), 5); // догона нет — слияние переводит само, искусство не стоит
});
