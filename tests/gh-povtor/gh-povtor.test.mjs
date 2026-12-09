// gh с ожиданием сброса лимита API (п.89, 09.12.2026): scripts/gh-povtor.sh на «rate limit» ждёт до сброса из
// GET /rate_limit и повторяет, прочие ошибки отдаёт сразу с кодом gh, дольше GH_POVTOR_MAX_S не ждёт.
// gh — заменитель в PATH (BASH_ENV пуст: он может вписать свой PATH впереди): первые N вызовов отвечают ошибкой лимита, rate_limit — сброс «сейчас».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const POVTOR = resolve(import.meta.dirname, '../../scripts/gh-povtor.sh');

function zapusk({ otkazov = 0, oshibka = 'HTTP 403: API rate limit exceeded for installation.', env = {} } = {}) {
  const papka = mkdtempSync(join(tmpdir(), 'gh-povtor-'));
  const schet = join(papka, 'schet');
  writeFileSync(join(papka, 'gh'), `#!/usr/bin/env bash
if [ "$1" = api ] && [ "$2" = rate_limit ]; then date +%s; exit 0; fi
n=$(cat "${schet}" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "${schet}"
if [ "$n" -le ${otkazov} ]; then echo "${oshibka}" >&2; exit 1; fi
echo "vyvod $*"
`);
  chmodSync(join(papka, 'gh'), 0o755);
  const r = spawnSync('bash', [POVTOR, 'release', 'view', 'vykladka'], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${papka}:${process.env.PATH}`, BASH_ENV: '', GH_POVTOR_MIN_S: '0', ...env },
  });
  return { ...r, vyzovov: existsSync(schet) ? Number(readFileSync(schet, 'utf8')) : 0 };
}

test('без ошибки — один вызов, вывод gh не тронут', () => {
  const r = zapusk();
  assert.equal(r.status, 0);
  assert.equal(r.stdout, 'vyvod release view vykladka\n');
  assert.equal(r.vyzovov, 1);
});

test('лимит API — ждёт сброса и повторяет до успеха', () => {
  const r = zapusk({ otkazov: 2 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.vyzovov, 3);
  assert.match(r.stderr, /gh-povtor: лимит API GitHub — жду/);
  assert.equal(r.stdout, 'vyvod release view vykladka\n');
});

test('вторичный лимит 429 — тоже повтор', () => {
  const r = zapusk({ otkazov: 1, oshibka: 'HTTP 429: too many requests' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.vyzovov, 2);
});

test('другая ошибка (релиза нет) — сразу, с кодом gh, без повтора', () => {
  const r = zapusk({ otkazov: 5, oshibka: 'release not found' });
  assert.equal(r.status, 1);
  assert.equal(r.vyzovov, 1);
  assert.doesNotMatch(r.stderr, /gh-povtor/);
});

test('лимит не сбрасывается за GH_POVTOR_MAX_S — отказ с ::error::', () => {
  const r = zapusk({ otkazov: 99, env: { GH_POVTOR_MIN_S: '5', GH_POVTOR_MAX_S: '3' } });
  assert.equal(r.status, 1);
  assert.equal(r.vyzovov, 1);
  assert.match(r.stderr, /::error::gh-povtor: лимит API GitHub не сбросится за 3 с/);
});
