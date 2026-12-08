// Забор сайта сервером разницей (Р1129, п.89): paket пишет разницу scripts/server/raznica-sayta.sh, сервер
// scripts/server/zabrat-sayt.sh берёт её, только если у него ровно прошлый выпуск, и сверяет итог со списком.
// Релиз — папка, адрес — file:// (в CI настоящие curl и rsync; нет их на машине — простые заменители ниже).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, execSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, chmodSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const KOREN = resolve(import.meta.dirname, '../..');
const RAZNICA = join(KOREN, 'scripts/server/raznica-sayta.sh');
const ZABOR = join(KOREN, 'scripts/server/zabrat-sayt.sh');

const est = (k) => { try { execSync(`command -v ${k}`, { stdio: 'ignore' }); return true; } catch { return false; } };

function zameniteli(bin) {
  mkdirSync(bin, { recursive: true });
  if (!est('curl')) {
    writeFileSync(join(bin, 'curl'), `#!/usr/bin/env bash
out=; url=; while [ $# -gt 0 ]; do case $1 in -o) out=$2; shift 2;; --max-time|--retry|--retry-delay|--connect-timeout) shift 2;; -*) shift;; *) url=$1; shift;; esac; done
f=\${url#file://}; [ -f "$f" ] || exit 22; cp "$f" "$out"
`);
    chmodSync(join(bin, 'curl'), 0o755);
  }
  if (!est('rsync')) {
    writeFileSync(join(bin, 'rsync'), `#!/usr/bin/env python3
import sys, os, shutil
a = [x for x in sys.argv[1:] if not x.startswith('-')]
src, dst = a[-2].rstrip('/'), a[-1].rstrip('/')
for d, _, fs in os.walk(src):
    t = os.path.join(dst, os.path.relpath(d, src)); os.makedirs(t, exist_ok=True)
    for f in fs: shutil.copy2(os.path.join(d, f), os.path.join(t, f))
if '--delete-after' in sys.argv:
    for d, _, fs in os.walk(dst, topdown=False):
        for f in fs:
            p = os.path.join(d, f)
            if not os.path.exists(os.path.join(src, os.path.relpath(p, dst))): os.remove(p)
`);
    chmodSync(join(bin, 'rsync'), 0o755);
  }
}

function stend() {
  const d = mkdtempSync(join(tmpdir(), 'zabor-'));
  const bin = join(d, 'bin'); zameniteli(bin);
  const env = {
    ...process.env, PATH: `${bin}:${process.env.PATH}`,
    ZABOR_ADRES: `file://${join(d, 'reliz')}`, ZABOR_SAYT: join(d, 'www'), ZABOR_SOSTOYANIE: join(d, 'sost'),
    ZABOR_VREMENNAYA: join(d, 'tmp'), ZABOR_ZHURNAL: join(d, 'zhurnal.log'), ZABOR_ZAMOK: join(d, 'zamok'),
  };
  mkdirSync(join(d, 'reliz')); mkdirSync(join(d, 'www'));
  return { d, env };
}

function sborka(dir, fajly) {
  rmSync(dir, { recursive: true, force: true });
  for (const [p, t] of Object.entries(fajly)) { mkdirSync(join(dir, p, '..'), { recursive: true }); writeFileSync(join(dir, p), t); }
}

// Как задача paket в deploy.yml: разница к прошлому выпуску, полный архив, строка разницы, хэш — последним.
// bezArhiva — полный архив ещё заливается (Р1150: разница и хэш идут в релиз первыми), в релизе прежний sayt.tar.gz.
function vypusk({ d, env }, fajly, { raznicaTxt = true, bezArhiva = false } = {}) {
  const dist = join(d, 'dist'), paket = join(d, 'paket'), reliz = join(d, 'reliz');
  sborka(dist, fajly);
  rmSync(paket, { recursive: true, force: true });
  const bs = join(reliz, 'sayt-spisok.txt'), bh = join(reliz, 'sayt.sha256');
  execFileSync('bash', [RAZNICA, dist, paket, existsSync(bs) ? bs : '', existsSync(bh) ? bh : ''], { env });
  execSync(`tar -czf sayt.tar.gz -C "${dist}" . && sha256sum sayt.tar.gz > sayt.sha256`, { cwd: paket });
  const novyj = readFileSync(join(paket, 'sayt.sha256'), 'utf8').split(' ')[0];
  if (existsSync(join(paket, 'sayt-raznica.tar.gz')) && raznicaTxt) {
    const osnova = readFileSync(bh, 'utf8').split(' ')[0];
    const h = execSync('sha256sum sayt-raznica.tar.gz', { cwd: paket, encoding: 'utf8' }).split(' ')[0];
    writeFileSync(join(paket, 'sayt-raznica.txt'), `osnova ${osnova} dlya ${novyj} raznica ${h}\n`);
  }
  for (const f of readdirSync(paket)) if (f !== 'sayt.sha256' && !(bezArhiva && f === 'sayt.tar.gz')) execSync(`cp "${join(paket, f)}" "${reliz}/"`);
  execSync(`cp "${join(paket, 'sayt.sha256')}" "${reliz}/"`);
}

const zabrat = ({ env }) => execFileSync('bash', [ZABOR], { env });
const zhurnal = ({ d }) => readFileSync(join(d, 'zhurnal.log'), 'utf8');
const sajt = ({ d }) => execSync('find . -type f | sort | xargs -r sha256sum', { cwd: join(d, 'www'), encoding: 'utf8' });
const ozhid = (s, fajly) => { const t = join(s.d, 'ozhid'); sborka(t, fajly); return execSync('find . -type f | sort | xargs -r sha256sum', { cwd: t, encoding: 'utf8' }); };

const V1 = { 'index.html': 'один', '404.html': 'нет', 'robots.txt': 'r', 'a/b.html': 'b1', 'staroe.html': 'уйдёт', 'kart/1.jpg': 'x'.repeat(5000) };
const V2 = { ...V1, 'a/b.html': 'b2', 'novoe/c.html': 'c' }; delete V2['staroe.html'];

test('первый выпуск — полный архив; второй — разница: только изменённые, лишние стёрты, сайт как сборка', () => {
  const s = stend();
  vypusk(s, V1); zabrat(s);
  assert.equal(sajt(s), ozhid(s, V1));
  assert.doesNotMatch(zhurnal(s), /разниц/); // состояния ещё нет — сразу полный архив
  vypusk(s, V2);
  assert.ok(existsSync(join(s.d, 'reliz/sayt-raznica.tar.gz')));
  const spisok = execSync('tar -tzf sayt-raznica.tar.gz', { cwd: join(s.d, 'reliz'), encoding: 'utf8' });
  assert.match(spisok, /a\/b\.html/); assert.match(spisok, /novoe\/c\.html/); assert.doesNotMatch(spisok, /kart\/1\.jpg/);
  zabrat(s);
  assert.equal(sajt(s), ozhid(s, V2));
  assert.match(zhurnal(s), /выложено разницей — 2 файлов, лишних стёрто 1/);
  zabrat(s); // хэш прежний — ничего не делает
  assert.equal(zhurnal(s).match(/выложено/g).length, 2);
});

test('устаревшая разница (не к этой паре выпусков) — полный архив', () => {
  const s = stend();
  vypusk(s, V1); zabrat(s);
  vypusk(s, V2);
  const V3 = { ...V2, 'index.html': 'три' };
  vypusk(s, V3, { raznicaTxt: false }); // строка разницы осталась от V1→V2
  zabrat(s);
  assert.match(zhurnal(s), /разница не к этой паре выпусков — полный архив/);
  assert.equal(sajt(s), ozhid(s, V3));
});

test('сайт на сервере испорчен — сверка со списком не сходится, полный архив чинит', () => {
  const s = stend();
  vypusk(s, V1); zabrat(s);
  writeFileSync(join(s.d, 'www/kart/1.jpg'), 'испорчен');
  vypusk(s, V2); zabrat(s);
  assert.match(zhurnal(s), /не сошёлся со списком \(1 файлов\) — полный архив/);
  assert.equal(sajt(s), ozhid(s, V2));
  assert.doesNotMatch(zhurnal(s), /ОШИБКА/);
});

test('разница и хэш в релизе раньше архива — сервер выкладывает разницей, не дожидаясь архива', () => {
  const s = stend();
  vypusk(s, V1); zabrat(s);
  vypusk(s, V2, { bezArhiva: true });
  zabrat(s);
  assert.equal(sajt(s), ozhid(s, V2));
  assert.match(zhurnal(s), /выложено разницей/);
});

test('архив ещё старый, а разница не подошла — сайт прежний, следующий забор после архива выкладывает', () => {
  const s = stend();
  vypusk(s, V1); zabrat(s);
  vypusk(s, V2, { bezArhiva: true, raznicaTxt: false }); // нет строки разницы, архив от V1
  assert.throws(() => zabrat(s));
  assert.match(zhurnal(s), /ОШИБКА .* сайт прежний/);
  assert.equal(sajt(s), ozhid(s, V1));
  execSync(`cp "${join(s.d, 'paket/sayt.tar.gz')}" "${join(s.d, 'reliz')}/"`); // архив долился
  zabrat(s);
  assert.equal(sajt(s), ozhid(s, V2));
});
