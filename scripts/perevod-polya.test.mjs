// node --test scripts/perevod-polya.test.mjs — какие строки карточки идут в перевод (src/lib/perevod-polya.mjs).
// О2 п.4 (r1141-p4, 08.12.2026): у 10 январских дней искусства fakty: [блок] без src (его ставит загрузчик) не проходил
// схему, обход брал вариант «один блок» и молча терял все факты — на /de/, /ar/ … «15 фактов» стояли по-русски.
import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'astro/zod';
import { perevodimyeStroki } from '../src/lib/perevod-polya.mjs';

const udar = z.object({ summary: z.string(), src: z.string() });
const blok = z.object({ h2: z.string(), udary: z.array(udar) });
const skhema = z.object({ fakty: z.union([blok, z.array(blok)]).optional() });

test('массив блоков без src — факты в переводе', () => {
  const d = { fakty: [{ h2: 'Картина и художник', udary: [{ summary: 'Академия голосовала' }] }] };
  assert.deepEqual(perevodimyeStroki(d, skhema), { 'fakty.0.h2': 'Картина и художник', 'fakty.0.udary.0.summary': 'Академия голосовала' });
});

test('один блок без src — как прежде, по схеме блока', () => {
  const d = { fakty: { h2: 'Картина', udary: [{ summary: 'Факт' }] } };
  assert.deepEqual(perevodimyeStroki(d, skhema), { 'fakty.h2': 'Картина', 'fakty.udary.0.summary': 'Факт' });
});

test('карточка проходит схему — выбор варианта не меняется', () => {
  const d = { fakty: [{ h2: 'Картина', udary: [{ summary: 'Факт', src: '/a.jpg' }] }] };
  assert.deepEqual(perevodimyeStroki(d, skhema), { 'fakty.0.h2': 'Картина', 'fakty.0.udary.0.summary': 'Факт' });
});
