// п.89 (09.12): в индекс поиска идут только языки со своей страницей поиска в сборке (src/integrations/poisk.mjs, yazykiSPoiskom).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { yazykiSPoiskom } from '../src/integrations/poisk.mjs';

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'poisk-yazyki-'));
const stranica = (...p) => { fs.mkdirSync(path.join(dist, ...p), { recursive: true }); fs.writeFileSync(path.join(dist, ...p, 'index.html'), '<html></html>'); };
stranica('poisk');
stranica('muzei', 'izobreteniya');
stranica('en', 'muzei', 'izobreteniya');
assert.deepEqual(yazykiSPoiskom(dist), ['ru'], 'переводы без своей страницы поиска попали в индекс');
stranica('en', 'poisk');
assert.deepEqual(yazykiSPoiskom(dist), ['ru', 'en'], 'язык со своей страницей поиска не вошёл в индекс');
fs.rmSync(dist, { recursive: true });
console.log('poisk-yazyki: ок');
