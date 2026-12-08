// Пробы отчёта «что весит в сборке» (Р1035 п.12): вес папок, рост больше порога — тревога с перечнем папок.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { vzvesit, sravnit } from '../../scripts/ves-sborki.mjs';

const MB = 1024 * 1024;
const sborka = (fayly) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ves-'));
  for (const [p, b] of Object.entries(fayly)) { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), Buffer.alloc(b)); }
  return d;
};

test('папки первого и второго уровня и типы', () => {
  const v = vzvesit(sborka({ 'index.html': 100, 'muzei/a/x.jpg': 2 * MB, 'muzei/b/y.jpg': 10, '_astro/z.js': 50 }));
  assert.equal(v.itogo, 100 + 2 * MB + 10 + 50);
  assert.equal(v.faylov, 4);
  assert.equal(v.papki['(корень)'], 100);
  assert.equal(v.papki['muzei/'], 2 * MB + 10);
  assert.equal(v.papki['muzei/a/'], 2 * MB);
  assert.equal(v.papki['muzei/b/'], undefined); // меньше 1 МБ — только в первом уровне
  assert.equal(v.tipy['.jpg'], 2 * MB + 10);
});

test('рост больше порога — тревога, выросшие папки по убыванию', () => {
  const bylo = vzvesit(sborka({ 'muzei/a/x.jpg': 10 * MB }));
  const stalo = vzvesit(sborka({ 'muzei/a/x.jpg': 10 * MB, 'muzei/b/y.mp4': 3 * MB, 'og/k.jpg': 1 * MB }));
  const s = sravnit(stalo, bylo, 10);
  assert.ok(s.trevoga);
  assert.equal(s.vyrosli[0].papka, 'muzei/');
  assert.ok(s.vyrosli.some((r) => r.papka === 'muzei/b/'));
  assert.ok(s.vyrosli.some((r) => r.papka === 'og/'));
});

test('рост в пределах порога и первый выпуск — без тревоги', () => {
  const bylo = vzvesit(sborka({ 'a/x': 10 * MB }));
  assert.equal(sravnit(vzvesit(sborka({ 'a/x': 10.5 * MB })), bylo, 10).trevoga, false);
  assert.equal(sravnit(bylo, null, 10).trevoga, false);
});

test('запуск: выход 2 и строка тревоги в GITHUB_OUTPUT, отчёт в файле', () => {
  const skript = new URL('../../scripts/ves-sborki.mjs', import.meta.url).pathname;
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'ves-z-'));
  const prosh = path.join(t, 'p.json'), vyh = path.join(t, 'v.json'), out = path.join(t, 'out');
  execFileSync('node', [skript, sborka({ 'a/x': 2 * MB }), '--vyhod', prosh]);
  const r = spawnSync('node', [skript, sborka({ 'a/x': 2 * MB, 'b/y': 2 * MB }), '--proshlyy', prosh, '--vyhod', vyh],
    { env: { ...process.env, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: '' } });
  assert.equal(r.status, 2);
  assert.match(fs.readFileSync(out, 'utf8'), /^trevoga=сборка без mp3 выросла на 100\.0 %.*b\/ \+2\.0 МБ/);
  assert.equal(JSON.parse(fs.readFileSync(vyh, 'utf8')).papki['b/'], 2 * MB);
});

test('mp3 запасным путём (прогон 47991889063) — без тревоги; рост сайта рядом с mp3 — тревога', () => {
  const bylo = vzvesit(sborka({ 'muzei/a/x.jpg': 10 * MB, 'muzei/a/igry/zvuk.mp3': 10 }));
  const sMp3 = vzvesit(sborka({ 'muzei/a/x.jpg': 10 * MB, 'muzei/a/igry/zvuk.mp3': 10, 'muzei/a/gid/1.mp3': 5 * MB }));
  const s = sravnit(sMp3, bylo, 10);
  assert.equal(s.trevoga, false);
  assert.equal(s.vyrosli.length, 0);
  assert.equal(sMp3.tipy['.mp3'], 5 * MB + 10); // вес mp3 в отчёте остаётся
  const rost = vzvesit(sborka({ 'muzei/a/x.jpg': 10 * MB, 'muzei/b/y.jpg': 2 * MB, 'muzei/a/gid/1.mp3': 5 * MB }));
  const r = sravnit(rost, bylo, 10);
  assert.ok(r.trevoga);
  assert.ok(r.vyrosli.some((x) => x.papka === 'muzei/b/' && x.stalo === 2 * MB));
});

test('старый отчёт без mp3Papki с mp3 внутри (выпуск 1195.9 МБ) — mp3 вычитаются из таблицы типов', () => {
  const stary = { itogo: 15 * MB, papki: { 'muzei/': 15 * MB }, tipy: { '.jpg': 10 * MB, '.mp3': 5 * MB } };
  const s = sravnit(vzvesit(sborka({ 'muzei/a/x.jpg': 10 * MB })), stary, 10);
  assert.equal(s.rost, 0);
  assert.equal(s.trevoga, false);
});
