// node --test scripts/izmenennye-dni.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { vybrat } from './lib/izmenennye-dni.mjs';

const MUZEI = ['iskusstvo', 'kalendar-pobed', 'ne-sdayutsya', 'literatura'];

test('заявка дня — только её дни, данные музея — его страницы', () => {
  // состав заявки #2452 (r1116 o5 iskusstvo 01-31)
  const r = vybrat(['data/razreshennye-domeny/iskusstvo--01-31.txt', 'data/reestry/osnovaniya/iskusstvo--01-31.json',
    'src/content/days/iskusstvo/01-31.json', 'src/content/dni-shablon/iskusstvo/01-31.yaml', 'src/data/kalendar/iskusstvo-v2.json',
    'src/data/kartiny/iskusstvo/plastov-fashist-proletel.json', 'src/data/utverzhdeno/iskusstvo/01-31.json',
    'public/muzei/iskusstvo/img/01-31-senokos.jpg', 'docs/razbor/x.md', 'README.md'], MUZEI);
  assert.equal(r.vse, false);
  assert.deepEqual([...r.dni], ['iskusstvo/01-31']);
  assert.deepEqual([...r.muzei], ['iskusstvo']);
});

test('перевод дня и ярлык музея с дефисом', () => {
  const r = vybrat(['src/data/perevod-pamyat/am/iskusstvo-01-20.json', 'src/data/igry/stroki/am/kalendar-pobed-01-23.json',
    'src/data/full-pages/ne-sdayutsya/01-05.html', 'src/data/tifloopisanie/literatura/tiflo-01-28.yaml'], MUZEI);
  assert.deepEqual([...r.dni].sort(), ['iskusstvo/01-20', 'kalendar-pobed/01-23', 'literatura/01-28', 'ne-sdayutsya/01-05']);
  assert.equal(r.muzei.size, 0);
});

test('общая деталь — обход всех страниц', () => {
  for (const f of ['src/lib/dorozhki.mjs', 'src/layouts/Day.astro', 'src/components/Hero.astro', 'src/styles/day.css',
    'astro.config.mjs', 'package.json', 'scripts/zagotovka-dnya.mjs', 'public/assets/rc-lupa.js', 'src/content.config.ts',
    'src/data/stroki/am.json', 'src/data/museums.json', 'data/vyklyuchateli.json', 'scripts/iskusstvo-01-28.mjs']) {
    const r = vybrat(['src/content/days/iskusstvo/01-28.json', f], MUZEI);
    assert.equal(r.vse, true, f);
    assert.equal(r.prichina, f);
  }
});

test('только документы и процессы — проверять нечего', () => {
  const r = vybrat(['docs/razbor/analiz-1162.md', '.github/workflows/deploy.yml', 'tools/x.py'], MUZEI);
  assert.equal(r.vse, false);
  assert.equal(r.dni.size + r.muzei.size, 0);
});
