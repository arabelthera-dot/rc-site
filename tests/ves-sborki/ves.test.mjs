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
  assert.match(fs.readFileSync(out, 'utf8'), /^trevoga=сборка выросла на 100\.0 %.*b\/ \+2\.0 МБ/);
  assert.equal(JSON.parse(fs.readFileSync(vyh, 'utf8')).papki['b/'], 2 * MB);
});
