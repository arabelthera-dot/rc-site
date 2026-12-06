#!/usr/bin/env node
// Запас утверждённых карточек (Р975 п.25, tools/zapas-kartochek.mjs): счёт на подставных днях и на данных репозитория.
// Запуск: node tests/zapas-kartochek.mjs
import assert from 'node:assert/strict';
import { zapas, sleduyushiy, schet, ZAPAS_MIN } from '../tools/zapas-kartochek.mjs';

assert.equal(sleduyushiy('01-31'), '02-01');
assert.equal(sleduyushiy('02-28'), '02-29');
assert.equal(sleduyushiy('12-31'), null);

// Запас — только подряд после фронта: дыра 01-05 обрывает счёт, карточки до фронта не считаются.
const a = zapas(['01-01', '01-02'], ['01-01', '01-02', '01-03', '01-04', '01-06']);
assert.equal(a.front, '01-02');
assert.deepEqual(a.dni, ['01-03', '01-04']);
assert.equal(a.ocenka, 'malo');
assert.equal(a.nuzhno_do_min, ZAPAS_MIN - 2);

// Собранный день без карточки — в отдельный список, запас не портит.
const b = zapas(['01-01', '01-05'], ['01-01']);
assert.deepEqual(b.bez_kartochki, ['01-05']);
assert.equal(b.zapas, 0);

// Ничего не собрано — счёт с 01-01; три недели и больше — «mnogo».
const vse = Array.from({ length: 25 }, (_, i) => `01-${String(i + 1).padStart(2, '0')}`);
assert.equal(zapas([], vse).zapas, 25);
assert.equal(zapas([], vse).ocenka, 'mnogo');
assert.equal(zapas([], vse.slice(0, 14)).ocenka, 'norma');

// На данных репозитория: есть хотя бы один музей с утверждёнными карточками, у каждого — числа без NaN.
const itog = schet();
assert.ok(itog.length > 0, 'нет src/data/utverzhdeno/<музей>/');
for (const r of itog) assert.ok(Number.isInteger(r.zapas) && r.zapas >= 0, r.muzei);
console.log('✓ tests/zapas-kartochek.mjs');
