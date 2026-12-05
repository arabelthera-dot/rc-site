// Порог повторов фактов на неизменном наборе (Р1035 п.14, разбор заплаток 05.12.2026).
// Корень: порог POROG в scripts/sverka-utverzhdeno.mjs подобран глазами, а веса редкости слов считаются по живым
// карточкам музея — от новой карточки или правки модели сравнения (слова, стоп-слова, веса) результат «плывёт», и
// этого никто не видит. Здесь тексты карточек и разметка пар заморожены (tests/sverka/povtory-nabor.json), веса
// считаются из них же, поэтому меняет итог только правка модели или порога.
// Проверяется: известные повторы ловятся не реже, известные разные факты ловятся не чаще записанной планки.
// Стало лучше — поднять планку здесь же; хуже — правка модели или порога не годится.
// Запуск: node --test tests/sverka/porog-povtorov.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { povtory, geroiDnya, korpusIz, POROG } from '../../scripts/sverka-utverzhdeno.mjs';

const PUT = new URL('./povtory-nabor.json', import.meta.url);
const SHA = '3b2b6a69bc84c7e81f8ca49996e01ab0211b2577599f419f5612e137f3c37717';
// Замер 05.12.2026 при POROG 29, только твёрдые метки (tverdo): повторов поймано 23 из 58, разных поймано 17 из 133.
const PLANKA = { porog: 29, povtorov: 58, pojmano: 23, raznyh: 133, lozhno: 17 };

const syroj = fs.readFileSync(PUT);
const nabor = JSON.parse(syroj);

function zamer(porog) {
  const vesa = new Map();
  for (const [muzey, karty] of Object.entries(nabor.muzei)) {
    const K = korpusIz(karty);
    for (const d of karty) {
      for (const p of povtory(muzey, d.fakty, -Infinity, new Set(), geroiDnya(d.zagolovok, d.fakty), K)) vesa.set(`${muzey} ${d.den} ${p.a}-${p.b}`, p.ves);
    }
  }
  const tverdye = nabor.pary.filter((p) => p.tverdo).map((p) => ({ ...p, ves: vesa.get(`${p.muzey} ${p.den} ${p.para}`) ?? 0 }));
  const povt = tverdye.filter((p) => p.povtor); const razn = tverdye.filter((p) => !p.povtor);
  return {
    povtorov: povt.length, raznyh: razn.length,
    propushcheny: povt.filter((p) => p.ves < porog), lozhnye: razn.filter((p) => p.ves >= porog),
  };
}
const stroka = (p) => `${p.muzey} ${p.den} ${p.para} (вес ${p.ves})`;

test('набор примеров неизменен', () => {
  assert.equal(crypto.createHash('sha256').update(syroj).digest('hex'), SHA,
    'tests/sverka/povtory-nabor.json изменён: набор не правится, новая разметка — новым файлом рядом');
  assert.equal(nabor.pary.filter((p) => p.tverdo && p.povtor).length, PLANKA.povtorov);
  assert.equal(nabor.pary.filter((p) => p.tverdo && !p.povtor).length, PLANKA.raznyh);
});

test(`порог ${POROG}: известные повторы ловятся, известные разные — нет (не хуже планки)`, () => {
  const z = zamer(POROG);
  const pojmano = z.povtorov - z.propushcheny.length;
  console.log(`порог ${POROG}: повторов поймано ${pojmano} из ${z.povtorov} (планка ${PLANKA.pojmano}), `
    + `разных поймано ${z.lozhnye.length} из ${z.raznyh} (планка ${PLANKA.lozhno})`);
  assert.ok(pojmano >= PLANKA.pojmano,
    `известных повторов поймано ${pojmano} — меньше планки ${PLANKA.pojmano}; пропущены: ${z.propushcheny.map(stroka).join(', ')}`);
  assert.ok(z.lozhnye.length <= PLANKA.lozhno,
    `известных разных фактов поймано ${z.lozhnye.length} — больше планки ${PLANKA.lozhno}: ${z.lozhnye.map(stroka).join(', ')}`);
  if (POROG === PLANKA.porog && (pojmano > PLANKA.pojmano || z.lozhnye.length < PLANKA.lozhno)) {
    console.log('стало лучше планки — поднять PLANKA в tests/sverka/porog-povtorov.test.mjs');
  }
});

// Тест чувствителен: сдвиг порога в любую сторону на 5 ломает одну из планок.
test('сдвиг порога на 5 тест видит', () => {
  const vyshe = zamer(PLANKA.porog + 5); const nizhe = zamer(PLANKA.porog - 5);
  assert.ok(vyshe.povtorov - vyshe.propushcheny.length < PLANKA.pojmano);
  assert.ok(nizhe.lozhnye.length > PLANKA.lozhno);
});
