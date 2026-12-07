// Вес сборки (r1135, прогон 47794240852): пакет сайта без mp3 1051 МБ при бюджете 1000 (paket в deploy.yml). Шаг после
// сборки ужимает dist, не трогая ни одной страницы (html, css, js, json — байт в байт те же, хэши утверждённых страниц целы):
// 1) картинки-сироты: jpg/png/webp/gif/avif, на которые нет ни одной ссылки в текстовых файлах dist (путь разбирается
//    от папки файла, как у браузера), а имя без расширения не встречается ни в одном тексте (скрипты собирают адрес из
//    частей: заставки, текстуры). Игры, vendor и assets не трогаются. Это снимки скрытых и будущих дней и старые медиа —
//    в public/ они остаются, день откроется — картинка снова попадёт в сборку по ссылке. ~37 МБ.
// 2) JPEG больше 300 КБ вне музея искусства (Р1118) — mozjpeg q85 тем же размером в пикселях, если выходит на 10% меньше.
// 3) все JPEG — jpegtran без потерь (-optimize -progressive, ICC сохраняется; пиксели те же), если выходит меньше.
//    Нет jpegtran в PATH (локальная сборка) — предупреждение, шаг пропущен; в CI его ставит apt.
// Откат — убрать два вызова скрипта из "build" в package.json.
// Запуск: node scripts/szhat-dist.mjs --proba && node scripts/szhat-dist.mjs --dist dist
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const KARTINKA = /\.(?:jpe?g|png|webp|gif|avif)$/i;
const TEKST = /\.(?:html|css|js|mjs|json|xml|webmanifest|txt|vtt|svg)$/i;
const SSYLKA = /[^\s"'()<>,`\\]+?\.(?:jpe?g|png|webp|gif|avif)(?=[?#"'\s)<>,`\\]|$)/gi;
const NASHI = new Set(['russian-civilization.ru', 'www.russian-civilization.ru', 'arabelthera-dot.github.io']);
const NE_TROGAT = /(?:^|\/)(?:igry|vendor|assets)\//;

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : []);
const zamenit = (f, buf) => { fs.writeFileSync(f + '.szh', buf); fs.renameSync(f + '.szh', f); };

export async function szhat(dist, { lossy = true } = {}) {
  const vse = walk(dist).map((f) => path.relative(dist, f).split(path.sep).join('/'));
  const teksty = vse.filter((p) => TEKST.test(p)).map((p) => [p, fs.readFileSync(path.join(dist, p), 'utf8')]);
  const est = new Set();
  for (const [p, t] of teksty) {
    const papka = path.posix.dirname(p);
    for (let u of t.match(SSYLKA) || []) {
      try { u = decodeURIComponent(u.replace(/&amp;/g, '&')); } catch { /* как есть */ }
      if (u.includes('://')) { let a; try { a = new URL(u); } catch { continue; } if (!NASHI.has(a.hostname)) continue; u = a.pathname; }
      if (u.startsWith('//')) continue;
      const q = u.startsWith('/') ? path.posix.normalize(u.replace(/^\/+/, '')) : path.posix.normalize(path.posix.join(papka, u));
      est.add(q); if (q.startsWith('rc-site/')) est.add(q.slice(8));
    }
  }
  let sirot = vse.filter((p) => KARTINKA.test(p) && !est.has(p) && !NE_TROGAT.test(p));
  const imena = new Set(sirot.map((p) => path.posix.basename(p).replace(/\.[^.]+$/, '')));
  for (const [, t] of teksty) for (const i of imena) if (t.includes(i)) imena.delete(i);
  sirot = sirot.filter((p) => imena.has(path.posix.basename(p).replace(/\.[^.]+$/, '')));
  let mb = 0;
  for (const p of sirot) { mb += fs.statSync(path.join(dist, p)).size; fs.unlinkSync(path.join(dist, p)); }
  console.log(`szhat-dist: сирот убрано ${sirot.length}, ${(mb / 1048576).toFixed(1)} МБ`);

  const jpeg = vse.filter((p) => /\.jpe?g$/i.test(p) && !sirot.includes(p));
  let n = 0; mb = 0;
  if (lossy) for (const p of jpeg) {
    if (p.startsWith('muzei/iskusstvo/')) continue;
    const f = path.join(dist, p), s = fs.statSync(f).size;
    if (s < 300 * 1024) continue;
    const b = await sharp(f).keepIccProfile().jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    if (b.length < s * 0.9) { zamenit(f, b); n++; mb += s - b.length; }
  }
  console.log(`szhat-dist: крупных JPEG пережато ${n}, −${(mb / 1048576).toFixed(1)} МБ`);

  if (spawnSync('jpegtran', ['-version']).error) {
    console.warn('::warning::szhat-dist: нет jpegtran (libjpeg-turbo-progs) — JPEG без потерь не ужаты');
    return;
  }
  n = 0; mb = 0; let oshibok = 0;
  for (const p of jpeg) {
    const f = path.join(dist, p), s = fs.statSync(f).size;
    const r = spawnSync('jpegtran', ['-copy', 'icc', '-optimize', '-progressive', f], { maxBuffer: 1 << 30 });
    if (r.status !== 0 || r.error) { oshibok++; if (oshibok === 1) console.warn(`::warning::szhat-dist: jpegtran ${p}: ${r.error || r.stderr}`); continue; }
    if (r.stdout.length > 0 && r.stdout.length < s) { zamenit(f, r.stdout); n++; mb += s - r.stdout.length; }
  }
  if (oshibok) console.warn(`::warning::szhat-dist: jpegtran не справился с ${oshibok} файлами — оставлены как есть`);
  console.log(`szhat-dist: JPEG без потерь ${n}, −${(mb / 1048576).toFixed(1)} МБ`);
}

async function proba() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'szhat-'));
  const k = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#888' } }).jpeg().toBuffer();
  const fajly = {
    'muzei/a/den/01-01/index.html': '<img src="../../img/est.jpg"><img srcset="/muzei/a/img/abs.jpg 2x">',
    'muzei/a/img/est.jpg': k, 'muzei/a/img/abs.jpg': k, 'muzei/a/img/sirota.jpg': k,
    'muzei/a/img/zastavka.webp': k, 'muzei/a/page.js': 'f="img/zastavka";p.src=f+".webp"',
    'muzei/a/igry/tex/trava_1k.jpg': k,
  };
  for (const [p, v] of Object.entries(fajly)) { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), v); }
  const html = fs.readFileSync(path.join(d, 'muzei/a/den/01-01/index.html'));
  await szhat(d);
  const est = (p) => fs.existsSync(path.join(d, p));
  const oshibki = [];
  for (const p of ['muzei/a/img/est.jpg', 'muzei/a/img/abs.jpg', 'muzei/a/img/zastavka.webp', 'muzei/a/igry/tex/trava_1k.jpg']) if (!est(p)) oshibki.push(`убран нужный ${p}`);
  if (est('muzei/a/img/sirota.jpg')) oshibki.push('сирота осталась');
  if (!html.equals(fs.readFileSync(path.join(d, 'muzei/a/den/01-01/index.html')))) oshibki.push('страница изменилась');
  fs.rmSync(d, { recursive: true, force: true });
  if (oshibki.length) { console.error('szhat-dist --proba:', oshibki.join('; ')); process.exit(1); }
  console.log('szhat-dist --proba: ok');
}

const args = process.argv.slice(2);
if (args.includes('--proba')) await proba();
else if (args.includes('--dist')) await szhat(args[args.indexOf('--dist') + 1]);
