// Сторож блока «Учителю» (Р909 п.18): у каждой карточки дня Музея искусств машина собирает 3 вопроса с ответом,
// возраст и план ровно на 45 минут без разрывов. Запуск: node tests/uchitelyu.mjs
import fs from 'node:fs';
import yaml from 'js-yaml';
import assert from 'node:assert/strict';
import { uchitelyuDnya, uchitelyuIzobreteniya } from '../src/lib/uchitelyu.mjs';

const papka = 'src/content/dni-shablon/iskusstvo';
let n = 0;
for (const f of fs.readdirSync(papka).filter((x) => x.endsWith('.yaml'))) {
  const d = yaml.load(fs.readFileSync(`${papka}/${f}`, 'utf8'));
  const u = uchitelyuDnya(d);
  assert.equal(u.voprosy.length, 3, `${f}: вопросов классу не 3`);
  for (const v of u.voprosy) assert.ok(v.q.endsWith('?') && v.otvet.length > 20, `${f}: вопрос без «?» или без ответа — ${v.q}`);
  assert.equal(new Set(u.voprosy.map((v) => v.q)).size, 3, `${f}: вопросы повторяются`);
  assert.match(u.vozrast.klassy, /^\d–\d классы$/, `${f}: нет возраста`);
  assert.equal(u.plan[0].s, 0, `${f}: план не с нуля`);
  u.plan.forEach((x, i) => i && assert.equal(x.s, u.plan[i - 1].po, `${f}: разрыв в плане`));
  assert.equal(u.plan.at(-1).po, 45, `${f}: план не на 45 минут`);
  u.plan.forEach((x) => assert.ok(x.etap && x.min > 0, `${f}: шаг без этапа или минут — ${x.t}`));
  assert.deepEqual(uchitelyuDnya(d), u, `${f}: генератор не детерминирован`);
  n++;
}
// пустой день: без ставки и судьбы вопросы добираются из фактов, минуты — фактам
const u = uchitelyuDnya({ lead: { hook: 'Х' }, quiz: { voprosy: [] }, fakty: [{ udary: [1, 2, 3].map((i) => ({ summary: `Факт ${i}`, det: [`Подробность ${i} длиннее двадцати знаков`] })) }] });
assert.equal(u.voprosy.length, 3);
assert.equal(u.plan.at(-1).po, 45);
// Р975 п.20: дни изобретений — урок на 15 минут; день без вопросов — блока нет (null), не ошибка.
let ni = 0, bez = 0;
for (const f of fs.readdirSync('src/content/dni-shablon/izobreteniya').filter((x) => x.endsWith('.yaml'))) {
  const d = yaml.load(fs.readFileSync(`src/content/dni-shablon/izobreteniya/${f}`, 'utf8'));
  const u = uchitelyuIzobreteniya(d);
  if (!u) { bez++; continue; }
  for (const v of u.voprosy) assert.ok(v.q.endsWith('?') && v.otvet.length > 20, `изобретения ${f}: вопрос без «?» или без ответа — ${v.q}`);
  assert.equal(new Set(u.voprosy.map((v) => v.q)).size, u.voprosy.length, `изобретения ${f}: вопросы повторяются`);
  assert.equal(u.plan[0].s, 0, `изобретения ${f}: план не с нуля`);
  u.plan.forEach((x, i) => i && assert.equal(x.s, u.plan[i - 1].po, `изобретения ${f}: разрыв в плане`));
  assert.equal(u.plan.at(-1).po, 15, `изобретения ${f}: план не на 15 минут`);
  assert.deepEqual(uchitelyuIzobreteniya(d), u, `изобретения ${f}: генератор не детерминирован`);
  ni++;
}
assert.equal(uchitelyuIzobreteniya({ lead: { hook: 'Х' }, quiz: { voprosy: [] }, fakty: [] }), null);
console.log(`uchitelyu: дней — ${n}, у каждого 3 вопроса, возраст и план на 45 минут; изобретения — с блоком ${ni}, без вопросов ${bez}, план на 15 минут`);
