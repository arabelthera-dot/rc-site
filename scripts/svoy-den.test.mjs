// node --test scripts/svoy-den.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// Заявка дня izobreteniya/02-14 (состав как у #1139): чужие — прочие дни и музеи.
process.env.RC_SVOI_FAJLY = 'src/content/dni-shablon/izobreteniya/02-14.yaml src/data/utverzhdeno/izobreteniya/02-14.json docs/x.md';
delete process.env.RC_SVOI_BAZA;
delete process.env.GITHUB_STEP_SUMMARY;
const { svoi, chuzhoj, chuzhayaNahodka } = await import('./lib/svoy-den.mjs');

test('свой день и чужие дни по списку файлов заявки', () => {
  assert.deepEqual([...svoi().dni], ['izobreteniya/02-14']);
  assert.equal(chuzhoj('izobreteniya', '02-14'), false);
  assert.equal(chuzhoj('izobreteniya', '02-09'), true);
  assert.equal(chuzhoj('ne-sdayutsya', '02-14'), true);
});

test('сборные находки: чужая — только если все её дни чужие', () => {
  assert.equal(chuzhayaNahodka('iskusstvo/01-01: день с фактами не на образце — …'), true);
  assert.equal(chuzhayaNahodka('02-09 ne-sdayutsya: нет пункта 1 — nomer_dnya «40» уже у 02-08 ne-sdayutsya'), true);
  assert.equal(chuzhayaNahodka('02-09 ne-sdayutsya: нет пункта 1 — nomer_dnya «40» уже у 02-14 izobreteniya'), false);
  assert.equal(chuzhayaNahodka('izobreteniya/02-14: день уже на образце'), false);
  assert.equal(chuzhayaNahodka('карточки без дня в строке'), false);
});
