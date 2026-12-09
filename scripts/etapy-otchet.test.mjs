// node --test scripts/etapy-otchet.test.mjs — отметки стадий дня и отчёт «где стоит очередь» (Р1175, п.96).
import test from 'node:test';
import assert from 'node:assert/strict';
import { razobrat, otchet, tablica } from './etapy-otchet.mjs';
import { dniIzFaylov, stroki, razobratArgs, ZAGOLOVOK } from './etap.mjs';

// Примерный журнал: день iskusstvo/01-05 прошёл текст → проверку → перевод → выкладку; 01-06 — только проверку.
const zhurnal = ZAGOLOVOK + [
  '2026-12-08T09:00:00Z\tiskusstvo\t01-05\ttekst\tnachal\tmestno-1',
  '2026-12-08T10:00:00Z\tiskusstvo\t01-05\ttekst\tzakonchil\tmestno-1',
  '2026-12-08T10:30:00Z\tiskusstvo\t01-05\tproverka\tv_ocheredi\t11-1',
  '2026-12-08T10:40:00Z\tiskusstvo\t01-05\tproverka\tnachal\t11-1',
  '2026-12-08T10:55:00Z\tiskusstvo\t01-05\tproverka\tzakonchil\t11-1',
  '2026-12-08T13:55:00Z\tiskusstvo\t01-05\tperevod\tv_ocheredi\t12-1',
  '2026-12-08T14:00:00Z\tiskusstvo\t01-05\tperevod\tnachal\t12-1',
  '2026-12-08T15:00:00Z\tiskusstvo\t01-05\tperevod\tzakonchil\t12-1',
  '2026-12-08T15:10:00Z\tiskusstvo\t01-05\tvykladka\tnachal\t13-1',
  '2026-12-08T15:20:00Z\tiskusstvo\t01-05\tvykladka\tzakonchil\t13-1',
  '2026-12-08T11:00:00Z\tiskusstvo\t01-06\tproverka\tv_ocheredi\t14-1',
  '2026-12-08T11:20:00Z\tiskusstvo\t01-06\tproverka\tnachal\t14-1',
  '2026-12-08T11:30:00Z\tiskusstvo\t01-06\tproverka\tzakonchil\t14-1',
  'битая строка',
  '2026-10-01T00:00:00Z\tiskusstvo\t01-01\tperevod\tnachal\tstaroe-1',
].join('\n');
const seychas = Date.parse('2026-12-09T00:00:00Z');
const MIN = 60000;

test('отчёт: работа и ожидание по стадиям, сверху — где очередь', () => {
  const r = otchet(razobrat(zhurnal), { dney: 14, seychas });
  assert.deepEqual(r.map((x) => x.etap), ['perevod', 'proverka', 'vykladka', 'tekst']);
  const po = Object.fromEntries(r.map((x) => [x.etap, x]));
  // перевод: простой дня 10:55 → 13:55 (3 ч) + очередь 5 мин
  assert.equal(po.perevod.ozhidanieSumma, 185 * MIN);
  assert.equal(po.perevod.rabotaMediana, 60 * MIN);
  // проверка: 01-05 — простой 30 мин + очередь 10; 01-06 — первая стадия дня, только очередь 20
  assert.equal(po.proverka.raz, 2);
  assert.equal(po.proverka.ozhidanieSumma, 60 * MIN);
  assert.equal(po.proverka.ozhidanieMediana, 30 * MIN);
  assert.equal(po.proverka.rabotaSumma, 25 * MIN);
  assert.equal(po.vykladka.ozhidanieSumma, 10 * MIN);
  assert.equal(po.tekst.ozhidanieSumma, 0);
});

test('отчёт: старше N дней не берётся, пустой журнал — строка без таблицы', () => {
  assert.ok(!otchet(razobrat(zhurnal), { dney: 14, seychas }).some((x) => x.raz > 2));
  assert.equal(tablica(otchet(razobrat(ZAGOLOVOK), { dney: 7, seychas }), 7), 'За 7 дн. отметок нет.');
  assert.match(tablica(otchet(razobrat(zhurnal), { dney: 14, seychas }), 14), /\| perevod \| 1 \| 1 ч 00 мин \| 1 ч 00 мин \| 3 ч 05 мин \| 3 ч 05 мин \|/);
});

test('отчёт: стадия только с концом (утверждение) — точка, без работы', () => {
  const t = ZAGOLOVOK + '2026-12-08T12:00:00Z\tiskusstvo\t01-05\tutverzhdenie\tzakonchil\t15-1\n';
  const [u] = otchet(razobrat(t), { dney: 14, seychas });
  assert.deepEqual([u.etap, u.raz, u.rabotaSumma, u.ozhidanieSumma], ['utverzhdenie', 1, 0, 0]);
});

test('дни из путей заявки: данные дня — да, технические файлы — нет', () => {
  assert.deepEqual(dniIzFaylov([
    'src/content/days/iskusstvo/01-05.json', 'src/content/dni-shablon/ne-sdayutsya/01-14.yaml',
    'src/data/utverzhdeno/iskusstvo/01-06.json', 'src/data/perevod/en/kalendar-pobed-02-01.json',
    'public/muzei/izobreteniya/video/day-02-03.vtt', 'scripts/etap.mjs', '.github/workflows/deploy.yml',
  ]), ['iskusstvo/01-05', 'iskusstvo/01-06', 'izobreteniya/02-03', 'kalendar-pobed/02-01', 'ne-sdayutsya/01-14']);
});

test('строки отметок: формат TSV, плохое отбрасывается', () => {
  const { gotovye, plohie } = stroki({ etap: 'proverka', dni: ['iskusstvo/01-05', 'bez-dnya'],
    sobytiya: [{ sobytie: 'nachal', vremya: '2026-12-09T10:00:00.123Z' }, { sobytie: 'pauza', vremya: '2026-12-09T10:00:00Z' }], progon: '99-1' });
  assert.deepEqual(gotovye, ['2026-12-09T10:00:00Z\tiskusstvo\t01-05\tproverka\tnachal\t99-1']);
  assert.deepEqual(plohie, ['день «bez-dnya»', 'событие «pauza»']);
  assert.match(stroki({ etap: 'chto-to', dni: [], sobytiya: [], progon: 1 }).plohie[0], /стадия/);
});

test('ключи: --sobytie с временем и без, дни списком', () => {
  const o = razobratArgs(['--etap', 'rolik', '--dni', 'iskusstvo/01-05 iskusstvo/01-06', '--sobytie', 'nachal=2026-12-09T10:00:00Z', '--sobytie', 'zakonchil']);
  assert.equal(o.etap, 'rolik');
  assert.deepEqual(o.dni, ['iskusstvo/01-05', 'iskusstvo/01-06']);
  assert.equal(o.sobytiya[0].vremya, '2026-12-09T10:00:00Z');
  assert.equal(o.sobytiya[1].sobytie, 'zakonchil');
});
