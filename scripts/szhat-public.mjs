// Вес сборки (Р1127, Р1129, п.89): картинки ужимаются один раз в исходниках public/, а не в каждой сборке — сборка их
// не пережимает и не теряет на этом минут (заявка #2361 пережимала dist: +3–4 мин к выкладке). Как в мире: разовый
// проход оптимизатором по репозиторию (squoosh/imagemin), дальше — по новым файлам перед коммитом.
// 1) --siroty: картинки public/, имени которых (и имени без расширения — скрипты собирают адрес из частей) нет ни в
//    одном тексте src/, public/, scripts/, data/ и корня — удаляются. Только при полной public/ (CI): в лёгкой копии
//    без public/ ссылки не видны. Не трогаются og/, igry/, vendor/, assets/ и всё под muzei/iskusstvo/ (скрытые дни, Р1118).
// 2) JPEG больше 300 КБ вне muzei/iskusstvo/ — mozjpeg q85 тем же размером в пикселях, если выходит на 10% меньше.
//    Кадр с поворотом EXIF и не-sRGB — не пережимается (sharp потерял бы поворот / цвет).
// 3) все JPEG — jpegtran без потерь (-optimize -progressive; пиксели те же), если выходит меньше. С поворотом EXIF —
//    -copy all (поворот остаётся), иначе -copy icc. Нет jpegtran в PATH — шаг пропущен с предупреждением.
// Повторный проход почти ничего не меняет: пережатое уже не даёт 10%, jpegtran — ни байта.
// Без --zapisat — только счёт, файлы не меняются. Запуск:
//   node scripts/szhat-public.mjs [--zapisat] [--siroty] [--spisok otchet.txt] [папка…]   (папка по умолчанию — public)
//   node scripts/szhat-public.mjs --proba
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);
const KARTINKA = /\.(?:jpe?g|png|webp|gif|avif)$/i;
const TEKST = /\.(?:html?|css|js|mjs|cjs|ts|tsx|jsx|astro|mdx?|json|ya?ml|xml|webmanifest|txt|vtt|svg|tsv|csv|njk)$/i;
const IMYA = /[^\s"'()<>,`\\/=:;|]+?\.(?:jpe?g|png|webp|gif|avif)(?=[^a-z0-9]|$)/gi;
// og/ — карточки пересылки: адрес собирается шаблоном og/${museum}_index.jpg (Base.astro, og-den.mjs), имени в текстах нет.
const NE_TROGAT = /(?:^|\/)(?:igry|vendor|assets)\/|^og\//;
const ISKUSSTVO = /^muzei\/iskusstvo\//;
const MB = 1048576;

const walk = (d) => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.name === 'node_modules' || e.name === '.git' ? [] :
  e.isDirectory() ? walk(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : []);
const zamenit = (f, buf) => { fs.writeFileSync(f + '.szh', buf); fs.renameSync(f + '.szh', f); };
const potok = async (spisok, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < spisok.length) await fn(spisok[i++]); })); };

// Сироты: koren — корень репозитория, pub — public/ в нём. Пути — относительно pub.
export function najtiSirot(koren, pub) {
  const teksty = ['src', 'scripts', 'data', 'public', 'tools'].flatMap((d) => walk(path.join(koren, d)))
    .concat(fs.readdirSync(koren).map((f) => path.join(koren, f)).filter((f) => fs.statSync(f).isFile()))
    .filter((f) => TEKST.test(f)).map((f) => fs.readFileSync(f, 'utf8').toLowerCase());
  const imena = new Set();
  for (const t of teksty) for (let m of t.match(IMYA) || []) {
    imena.add(m); try { imena.add(decodeURIComponent(m)); } catch { /* как есть */ }
  }
  let sirot = walk(pub).map((f) => path.relative(pub, f).split(path.sep).join('/'))
    .filter((p) => KARTINKA.test(p) && !NE_TROGAT.test(p) && !ISKUSSTVO.test(p) && !imena.has(path.posix.basename(p).toLowerCase()));
  const osnova = (p) => path.posix.basename(p).replace(/\.[^.]+$/, '').toLowerCase();
  const ostalis = new Set(sirot.map(osnova));
  for (const t of teksty) for (const i of ostalis) if (t.includes(i)) ostalis.delete(i);
  return sirot.filter((p) => ostalis.has(osnova(p)));
}

export async function szhat(koren, papki, { zapisat = false, siroty = false } = {}) {
  const pub = path.join(koren, 'public');
  const otchet = [];
  let udaleno = [];
  if (siroty) {
    udaleno = najtiSirot(koren, pub);
    let b = 0;
    for (const p of udaleno) { b += fs.statSync(path.join(pub, p)).size; if (zapisat) fs.unlinkSync(path.join(pub, p)); otchet.push(`sirota ${p}`); }
    console.log(`szhat-public: сирот ${udaleno.length}, ${(b / MB).toFixed(1)} МБ`);
  }
  const ubrany = new Set(udaleno);
  const jpeg = papki.flatMap((d) => walk(d)).map((f) => path.relative(pub, f).split(path.sep).join('/'))
    .filter((p) => /\.jpe?g$/i.test(p) && !ubrany.has(p));
  const meta = new Map();
  let n = 0, b = 0;
  await potok(jpeg, os.availableParallelism(), async (p) => {
    const f = path.join(pub, p);
    let m; try { m = await sharp(f).metadata(); } catch { return; }
    meta.set(p, m);
    if (ISKUSSTVO.test(p)) return;
    const s = fs.statSync(f).size;
    if (s < 300 * 1024 || (m.orientation ?? 1) > 1 || !['srgb', 'b-w'].includes(m.space)) return;
    const buf = await sharp(f).keepIccProfile().jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    if (buf.length < s * 0.9) { if (zapisat) zamenit(f, buf); n++; b += s - buf.length; otchet.push(`q85 ${p} ${s} → ${buf.length}`); }
  });
  console.log(`szhat-public: крупных JPEG пережато ${n}, −${(b / MB).toFixed(1)} МБ`);
  try { await run('jpegtran', ['-version']); } catch {
    console.warn('::warning::szhat-public: нет jpegtran (libjpeg-turbo-progs) — JPEG без потерь не ужаты');
    return otchet;
  }
  n = 0; b = 0; let oshibok = 0;
  await potok(jpeg, os.availableParallelism(), async (p) => {
    const f = path.join(pub, p), s = fs.statSync(f).size;
    const copy = (meta.get(p)?.orientation ?? 1) > 1 ? 'all' : 'icc';
    let out; try { out = (await run('jpegtran', ['-copy', copy, '-optimize', '-progressive', f], { encoding: 'buffer', maxBuffer: 1 << 30 })).stdout; }
    catch (e) { if (++oshibok === 1) console.warn(`::warning::szhat-public: jpegtran ${p}: ${e.message}`); return; }
    if (out.length > 0 && out.length < s) { if (zapisat) zamenit(f, out); n++; b += s - out.length; otchet.push(`jpegtran ${p} ${s} → ${out.length}`); }
  });
  if (oshibok) console.warn(`::warning::szhat-public: jpegtran не справился с ${oshibok} файлами — оставлены как есть`);
  console.log(`szhat-public: JPEG без потерь ${n}, −${(b / MB).toFixed(1)} МБ`);
  return otchet;
}

async function proba() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'szhat-public-'));
  const k = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#888' } }).jpeg().toBuffer();
  const shum = Buffer.alloc(900 * 700 * 3); for (let i = 0; i < shum.length; i++) shum[i] = (i * 2654435761) >>> 24;
  const krupnyj = await sharp(shum, { raw: { width: 900, height: 700, channels: 3 } }).jpeg({ quality: 100 }).toBuffer();
  const fajly = {
    'src/content/dni/a.yaml': 'kadr: /muzei/a/img/est.jpg\nkadr2: muzei/a/img/Abs%20x.jpg\nk3: krupnyj.jpg',
    'public/muzei/a/den.html': '<img src="../img/rel.jpg">',
    'public/muzei/a/page.js': 'f="img/zastavka";p.src=f+".webp"',
    'public/muzei/a/img/est.jpg': k, 'public/muzei/a/img/abs x.jpg': k, 'public/muzei/a/img/rel.jpg': k,
    'public/muzei/a/img/sirota.jpg': k, 'public/muzei/a/img/zastavka.webp': k,
    'public/muzei/a/igry/tex/trava_1k.jpg': k, 'public/og/a_index.jpg': k, 'public/muzei/iskusstvo/den/01-27/skryt.jpg': k,
    'public/muzei/a/img/krupnyj.jpg': krupnyj, 'public/muzei/iskusstvo/img/krupnyj.jpg': krupnyj,
  };
  for (const [p, v] of Object.entries(fajly)) { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), v); }
  const pikseli = async (p) => (await sharp(path.join(d, p)).raw().toBuffer()).toString('base64');
  const iskDo = await pikseli('public/muzei/iskusstvo/img/krupnyj.jpg');
  await szhat(d, [path.join(d, 'public')], { siroty: true });
  const est = (p) => fs.existsSync(path.join(d, p));
  const oshibki = [];
  if (!est('public/muzei/a/img/sirota.jpg')) oshibki.push('без --zapisat файл удалён');
  await szhat(d, [path.join(d, 'public')], { siroty: true, zapisat: true });
  for (const p of ['est.jpg', 'abs x.jpg', 'rel.jpg', 'zastavka.webp']) if (!est(`public/muzei/a/img/${p}`)) oshibki.push(`убран нужный ${p}`);
  for (const p of ['public/muzei/a/igry/tex/trava_1k.jpg', 'public/og/a_index.jpg', 'public/muzei/iskusstvo/den/01-27/skryt.jpg']) if (!est(p)) oshibki.push(`убран неприкасаемый ${p}`);
  if (est('public/muzei/a/img/sirota.jpg')) oshibki.push('сирота осталась');
  if (fs.statSync(path.join(d, 'public/muzei/a/img/krupnyj.jpg')).size >= krupnyj.length * 0.9) oshibki.push('крупный JPEG не пережат');
  if (await pikseli('public/muzei/iskusstvo/img/krupnyj.jpg') !== iskDo) oshibki.push('пиксели искусства изменились');
  fs.rmSync(d, { recursive: true, force: true });
  if (oshibki.length) { console.error('szhat-public --proba:', oshibki.join('; ')); process.exit(1); }
  console.log('szhat-public --proba: ok');
}

const args = process.argv.slice(2);
if (args.includes('--proba')) await proba();
else {
  const flag = new Set(['--zapisat', '--siroty']);
  const i = args.indexOf('--spisok');
  const papki = args.filter((a, j) => !flag.has(a) && j !== i && j !== i + 1);
  const otchet = await szhat(process.cwd(), papki.length ? papki.map((p) => path.resolve(p)) : [path.resolve('public')],
    { zapisat: args.includes('--zapisat'), siroty: args.includes('--siroty') });
  if (i >= 0) fs.writeFileSync(args[i + 1], otchet.join('\n') + '\n');
}
