// node --test scripts/perevod-gruppy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { razlozhit, vesa, gruppy } from './perevod-gruppy.mjs';
import { otpechatok } from '../src/lib/otpechatok.mjs';

const K = ['en', 'fr', 'de', 'pt', 'kk', 'my', 'am', 'ro'];

test('не догон — подряд, как раньше', () => {
  assert.deepEqual(razlozhit(K, 4), [['en', 'fr', 'de', 'pt'], ['kk', 'my', 'am', 'ro']]);
  assert.deepEqual(gruppy({ kody: K, razmer: 4, svoiN: 1, dolg: false, fayly: ['x/a/01-01.yaml'] }),
    { gruppy: ['kk,my,am,ro', 'en,fr,de,pt'], svoi: ['kk,my,am,ro'] });
});

test('догон: тяжёлые языки разведены по группам (09.12: kk,my,am,ro — 4 карточки за 180 мин)', () => {
  // долг хвоста: у kk, my, am, ro нет двух карточек из двух, у прочих всё есть
  const fayly = ['src/content/dni-shablon/izobreteniya/01-22.yaml', 'src/content/dni-shablon/ne-sdayutsya/01-22.yaml'];
  const fayl = Object.fromEntries(['en', 'fr', 'de', 'pt'].map((c) => [c, { a: 'x' }]));
  const v = vesa(K, fayly, () => fayl);
  assert.equal(v.kk, 2);
  assert.ok(Math.abs(v.en - 0.2) < 1e-9);
  const g = razlozhit(K, 4, v);
  assert.equal(g.length, 2);
  for (const x of g) assert.equal(x.filter((c) => ['kk', 'my', 'am', 'ro'].includes(c)).length, 2);
  // все языки на месте, ни один не потерян и не повторён
  assert.deepEqual(g.flat().sort(), [...K].sort());
});

test('карточки нет вовсе — все языки по 1, раскладка полная', () => {
  const g = razlozhit(K.concat('ha'), 4, vesa(K.concat('ha'), ['a/b/01-01.yaml'], () => null));
  assert.equal(g.length, 3);
  assert.deepEqual(g.flat().sort(), K.concat('ha').sort());
});

test('svoi — последние группы, в gruppy первыми', () => {
  const r = gruppy({ kody: K, razmer: 2, svoiN: 1, dolg: true, fayly: ['a/b/01-01.yaml'], chitatFayl: () => null });
  assert.equal(r.gruppy.length, 4);
  assert.deepEqual(r.svoi, [r.gruppy[0]]);
});

test('сила своей группы: свой сервер берёт долга в SILA раз больше, облако — меньше (48211877888: ha,ps,km 43 мин из 3,5 ч)', () => {
  const k = Array.from({ length: 39 }, (_, i) => `l${i}`);
  const r = gruppy({ kody: k, razmer: 4, svoiN: 1, dolg: true, fayly: ['a/b/01-01.yaml'], chitatFayl: () => null, svoiSila: 3 });
  const dl = r.gruppy.map((x) => x.split(',').length);
  assert.equal(r.svoi[0], r.gruppy[0]);
  assert.ok(dl[0] >= 9 && dl[0] <= 11, String(dl)); // 39 языков по 1: сила 9 облачных + 3 своей = 12, своей 39·3/12 ≈ 10
  for (const d of dl.slice(1)) assert.ok(d === 3 || d === 4);
  assert.deepEqual(r.gruppy.join(',').split(',').sort(), [...k].sort());
  // сила 1 — прежняя змейка
  const p = gruppy({ kody: k, razmer: 4, svoiN: 1, dolg: true, fayly: ['a/b/01-01.yaml'], chitatFayl: () => null });
  assert.deepEqual(p, gruppy({ kody: k, razmer: 4, svoiN: 1, dolg: true, fayly: ['a/b/01-01.yaml'], chitatFayl: () => null, svoiSila: 1 }));
  assert.equal(p.gruppy[0].split(',').length, 4);
});

test('вес по строкам: язык без терминов словаря весит долю строк на перевод заново (изобр. 01-28 en — 84 из 281)', () => {
  const fayl = { ru: { a: 'Хавкин', b: 'чума', c: 'вакцина', d: 'Бомбей' },
    en: { a: 'Havkin', b: 'plague', c: 'vaccine', d: 'Bombay' }, fr: { a: 'Haffkine', b: 'peste', c: 'vaccin', d: 'Bombay' } };
  const ot = Object.fromEntries(Object.entries(fayl.ru).map(([k, t]) => [k, otpechatok(t)]));
  fayl._otpechatki = { en: ot, fr: ot };
  const v = vesa(['en', 'fr', 'kk'], ['a/b/01-28.yaml'], () => fayl); // словарь — src/data/slovar/ (lyudi--vladimir-havkin)
  assert.equal(v.kk, 1);
  assert.equal(v.fr, 0.1);
  assert.ok(Math.abs(v.en - 0.25) < 1e-9, String(v.en));
});
