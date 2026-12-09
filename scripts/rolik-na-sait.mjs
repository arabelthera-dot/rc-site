// Ролик и аудиогид из облака — на сайт заявкой (r538, Р524/Р525/Р529; корень «забыл ролик»).
// Пять вопросов до изменения (Сергей, 28.09.2026):
// Что задевает — public/muzei/<музей>/video/ (обложки, субтитры .vtt и текст .txt, если есть в выпуске), public/muzei/<музей>/<audioSrc>.mp3 (гид) и файл
//   выпуска public/video/registry/<реестр>/<imya>.json; в дне — только остановки гида (audioguide.stops[].t, mark; r833), ключ video уже указывает на выпуск.
//   mp4 (Р825) — не в public/, а в папку $MEDIA_VYHOD (путь от корня сайта) и строкой в src/data/hranilishche-rolikov/<ролик>.sha256 (Р997);
//   rolik-na-sait.yml докладывает папку в хранилище media.russian-civilization.ru до push заявки.
// Что нужно — выпуски rc-rolik: render.yml публикует vypusk-<день>-<прогон> (по полю sajt в days/<день>.json),
//   audiogid.yml — vypusk-ag-<музей>-<день>-<прогон> (по muzei и audioguide.audioSrc дня); в каждом vypusk.json.
// Что будет без нужного — ролик лежит в артефакте облака 14 дней и на сайт не приходит, пока его не перенесут руками.
// Проверка до слияния — заявка бота проходит сборку (DenMedia требует ролик в public/ или в манифесте) и все проверки сайта.
// Откат — revert заявки выпуска; выключить машину — удалить .github/workflows/rolik-na-sait.yml.
// Запуск: node scripts/rolik-na-sait.mjs spisok — новые выпуски (по одному последнему на место), тег в строке;
//   node scripts/rolik-na-sait.mjs primenit <тег> — разложить выпуск в public/ и записать реестр; путь — в выводе.
// Записи реестра — как у ns-konveyer (rolikVReestr): тот же note «прогон N)» — по нему видно, что выпуск уже на сайте.
// Ролик и гид одного дня — одна заявка (Р790 п.6): строка spisok — «<ветка> <тег> [<тег>…]» по дню (музей + ММ-ДД);
//   есть открытая заявка этого дня — ветка её, выпуск дописывается в неё, иначе ветка avto/rolik-<первый тег>.
// Остановки гида (r833): новый mp3 — новые начала абзацев (abzacy в vypusk.json от audiogid.yml); primenit ставит их
//   в audioguide.stops[].t и mark дня src/content/dni-shablon/<музей>/<ММ-ДД>.yaml, остановка i — абзац i. Остановок не столько,
//   сколько абзацев, или старый выпуск без abzacy — остановки как были, предупреждение в выводе. Заголовки остановок не трогает.
//   Гид на языке перевода — день «ММ-ДД-<код>» (r1109): остановки в src/data/audiogid-yazyki/<код>/<музей>/<день>.yaml.
//   Разово по готовым начала: node scripts/rolik-na-sait.mjs ostanovki <музей> <ММ-ДД> <начало,начало,…>
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chitat, zapisatVypusk } from './reestr-rolikov.mjs';
import { dopisat, MANIFEST, PAPKA } from './hranilishche-rolikov.mjs';

const KOREN = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PUB = path.join(KOREN, 'public');
const ROLIK = 'arabelthera-dot/rc-rolik';
const SAIT = process.env.GITHUB_REPOSITORY || 'arabelthera-dot/rc-site';
const IMYA = /^[a-z0-9-]+$/;
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
const sekund = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'секунду' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'секунды' : 'секунд'}`;
const muzeiSajta = () => new Set(JSON.parse(fs.readFileSync(path.join(KOREN, 'src/data/museums.json'), 'utf8')).museums.map((m) => m.slug));
const vetka = (teg) => `avto/rolik-${teg}`;

// vypusk.json выпуска не меняется после публикации — читанный лежит в ROLIK_KESH (кэш прогонов rolik-na-sait.yml),
// запрос к API — только за новыми выпусками (п.93 z3a, строка 43: каждый пуск качал все выпуски и съедал лимит API).
function vypuskJson(teg) {
  const kesh = process.env.ROLIK_KESH && path.join(process.env.ROLIK_KESH, `${teg}.json`);
  if (kesh && fs.existsSync(kesh)) return fs.readFileSync(kesh, 'utf8');
  const t = gh('release', 'download', teg, '-R', ROLIK, '-p', 'vypusk.json', '-O', '-');
  if (kesh) { fs.mkdirSync(path.dirname(kesh), { recursive: true }); fs.writeFileSync(kesh, t); }
  return t;
}

function manifest(teg) {
  const m = JSON.parse(vypuskJson(teg));
  const muzei = muzeiSajta();
  if (!muzei.has(m.muzei)) throw new Error(`${teg}: музея «${m.muzei}» нет в src/data/museums.json`);
  if (m.vid === 'rolik') {
    if (![m.reestr, m.imya].every((x) => IMYA.test(x ?? ''))) throw new Error(`${teg}: reestr/imya не латиницей`);
    return { ...m, mesto: `${m.reestr}/${m.imya}` };
  }
  if (m.vid === 'audiogid') {
    if (!/^[a-z0-9-]+\.mp3$/.test(m.fajl ?? '')) throw new Error(`${teg}: fajl гида не вида <имя>.mp3`);
    return { ...m, mesto: `${m.muzei}/${m.fajl}` };
  }
  throw new Error(`${teg}: неизвестный vid «${m.vid}»`);
}

// Гид уже на сайте — тот же mp3 лежит в main (сравнение по git-хэшу, без выгрузки public/).
function gidNaSaite(m, teg) {
  const put = `public/muzei/${m.muzei}/${m.fajl}`;
  let blob;
  try { blob = execFileSync('git', ['-C', KOREN, 'rev-parse', `origin/main:${put}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return false; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rolik-na-sait-'));
  try {
    gh('release', 'download', teg, '-R', ROLIK, '-p', m.fajl, '-D', tmp);
    const b = fs.readFileSync(path.join(tmp, m.fajl));
    return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex') === blob;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// день выпуска: «музей/ММ-ДД» (ролик — den 25feb или ns25feb, гид — den 02-25)
const MES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function denVypuska(m) {
  const x = m.vid === 'rolik' && /^(?:ns)?(\d\d)([a-z]{3})$/.exec(m.den ?? '');
  return `${m.muzei}/${x ? `${String(MES.indexOf(x[2]) + 1).padStart(2, '0')}-${x[1]}` : m.den}`;
}

const metka = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
// Остановки гида дня — по началам абзацев в mp3, с; строки yaml правятся на месте (кавычки и вид записи — как были).
function ostanovki(muzei, den, nachala) {
  // гид на языке перевода (r1109, scripts/audiogid-yazyki.mjs) — день «ММ-ДД-<код>», остановки в его yaml, не в русской карточке
  const yaz = /^\d\d-\d\d-([a-z]{2,3}(?:-[A-Za-z]+)?)$/.exec(den);
  const otn = yaz ? `src/data/audiogid-yazyki/${yaz[1]}/${muzei}/${den}.yaml` : `src/content/dni-shablon/${muzei}/${den}.yaml`;
  const f = path.join(KOREN, otn);
  if (!IMYA.test(muzei) || !(yaz || /^\d\d-\d\d$/.test(den)) || !fs.existsSync(f)) return `::warning::${muzei}/${den}: нет ${otn} — остановки гида не пересчитаны`;
  const stroki = fs.readFileSync(f, 'utf8').split('\n'), otstup = (x) => x.length - x.trimStart().length;
  const ag = stroki.findIndex((x) => /^audioguide:\s*$/.test(x));
  const st = stroki.findIndex((x, i) => i > ag && ag >= 0 && /^\s+stops:\s*$/.test(x));
  if (st < 0) return `::warning::${muzei}/${den}: в дне нет audioguide.stops — остановки гида не пересчитаны`;
  const o = otstup(stroki[st]), PUNKT = /^(\s*-\s+(?:\{\s*)?t:\s*)[\d.]+/, METKA = /(mark:\s*)(['"]?)\d+:\d\d\2/;
  let kon = st + 1;
  while (kon < stroki.length && (!stroki[kon].trim() || otstup(stroki[kon]) > o || (otstup(stroki[kon]) === o && stroki[kon].trimStart().startsWith('- ')))) kon++;
  const punkty = stroki.slice(st + 1, kon).filter((x) => PUNKT.test(x)).length;
  if (punkty !== nachala.length) return `::warning::${muzei}/${den}: остановок ${punkty}, абзацев в mp3 ${nachala.length} — остановки гида не пересчитаны`;
  const t = nachala.map((x, i) => (i ? Math.floor(x) : 0));
  let k = -1;
  for (let i = st + 1; i < kon; i++) {
    if (PUNKT.test(stroki[i])) stroki[i] = stroki[i].replace(PUNKT, `$1${t[++k]}`);
    if (k >= 0) stroki[i] = stroki[i].replace(METKA, (_, a, q) => `${a}${q}${metka(t[k])}${q}`);
  }
  fs.writeFileSync(f, stroki.join('\n'));
  return `остановки гида ${muzei}/${den}: ${t.map(metka).join(', ')}`;
}

function spisok() {
  // новые сначала: «дата тег» по строке
  const stroki = gh('api', '--paginate', `repos/${ROLIK}/releases?per_page=100`, '-q', '.[] | select((.tag_name | startswith("vypusk-")) and (.prerelease | not)) | "\\(.created_at) \\(.tag_name)"')
    .split('\n').filter(Boolean).sort().reverse().map((s) => s.split(' '));
  const tegi = stroki.map((s) => s[1]), sozdan = new Map(stroki.map(([d, t]) => [t, Date.parse(d)]));
  // все заявки выпусков одним запросом: тег взят, если он в имени ветки или в ссылке тела заявки
  const zayavki = JSON.parse(gh('pr', 'list', '-R', SAIT, '--state', 'all', '-L', '2000', '--search', 'head:avto/rolik-', '--json', 'headRefName,state,body,isCrossRepository'))
    .filter((z) => z.headRefName.startsWith('avto/rolik-') && !z.isCrossRepository)
    .map((z) => ({ ...z, tegi: new Set([...z.headRefName.slice('avto/rolik-'.length).split('--'),
      ...[...(z.body ?? '').matchAll(/releases\/tag\/(vypusk-[a-z0-9-]+)/g)].map((x) => x[1])]) }));
  const otkrytaya = new Map(); // день → ветка открытой заявки
  for (const z of zayavki.filter((z) => z.state === 'OPEN')) for (const t of z.tegi) {
    try { otkrytaya.set(denVypuska(manifest(t)), z.headRefName); } catch { /* брак старого выпуска — не мешает */ }
  }
  const reestr = chitat(PUB).releases ?? {}, vzyato = new Set(), dni = new Map();
  for (const teg of tegi) {
    let m;
    try { m = manifest(teg); } catch (e) { console.error(`::error::${e.message}`); process.exitCode = 1; continue; }
    if (vzyato.has(m.mesto)) continue; // на это место есть выпуск новее
    vzyato.add(m.mesto);
    if (m.vid === 'rolik' && reestr[m.mesto]?.note?.includes(`прогон ${m.run})`)) continue;
    if (zayavki.some((z) => z.tegi.has(teg))) continue;
    if (m.vid === 'audiogid' && gidNaSaite(m, teg)) continue;
    const den = denVypuska(m);
    if (!dni.has(den)) dni.set(den, { vetka: otkrytaya.get(den) ?? vetka(teg), tegi: [] });
    dni.get(den).tegi.push(teg);
  }
  for (const { vetka: v, tegi: t } of dni.values()) console.log(`${v} ${t.join(' ')}`);
  // Р1035 п.15: выпуск без заявки дольше часа — машина его уже пропускала (расписание раз в час) — в сводку прогона
  const zastryal = [...dni.values()].flatMap((d) => d.tegi).filter((t) => Date.now() - sozdan.get(t) > 3600e3);
  for (const t of zastryal) console.error(`::warning::выпуск ${t} без заявки ${Math.floor((Date.now() - sozdan.get(t)) / 3600e3)} ч`);
  if (zastryal.length && process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `### Выпуски без заявки дольше часа: ${zastryal.length}\n${zastryal.map((t) => `- https://github.com/${ROLIK}/releases/tag/${t}`).join('\n')}\n`);
}

function primenit(teg) {
  const m = manifest(teg);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rolik-na-sait-'));
  const fajly = [];
  try {
    gh('release', 'download', teg, '-R', ROLIK, '-D', tmp);
    const vzyat = (imya, kuda) => {
      const ot = path.join(tmp, imya);
      if (!fs.existsSync(ot)) throw new Error(`${teg}: в выпуске нет ${imya}`);
      fs.mkdirSync(path.dirname(path.join(PUB, kuda)), { recursive: true });
      fs.copyFileSync(ot, path.join(PUB, kuda));
      fajly.push(`public/${kuda}`);
    };
    // ролик — в папку для хранилища и в манифест (Р825): в public/ и git mp4 больше нет
    const vHranilishche = (imya, kuda) => {
      if (!process.env.MEDIA_VYHOD) throw new Error(`${teg}: нет MEDIA_VYHOD — куда класть ролик для хранилища`);
      const ot = path.join(tmp, imya), v = path.join(process.env.MEDIA_VYHOD, kuda);
      fs.mkdirSync(path.dirname(v), { recursive: true });
      fs.copyFileSync(ot, v);
      dopisat(kuda, ot, path.join(KOREN, MANIFEST));
      fajly.push(`хранилище ${kuda}`);
    };
    if (m.vid === 'rolik') for (const f of ['16x9', '9x16']) {
      const x = m.fajly?.[f], mp4 = path.join(tmp, `day-${m.imya}${f === '9x16' ? '-9x16' : ''}.mp4`);
      if (!(x?.sec > 0 && x?.mb > 0)) throw new Error(`${teg}: в vypusk.json нет длительности или размера ${f}`);
      if (!fs.existsSync(mp4)) throw new Error(`${teg}: в выпуске нет ${path.basename(mp4)}`);
      const b = Buffer.alloc(8), fd = fs.openSync(mp4, 'r');
      fs.readSync(fd, b, 0, 8, 0); fs.closeSync(fd);
      if (b.toString('latin1', 4, 8) !== 'ftyp') throw new Error(`${teg}: ${path.basename(mp4)} — не mp4 (нет ftyp)`);
    }
    if (m.vid === 'audiogid') {
      vzyat(m.fajl, `muzei/${m.muzei}/${m.fajl}`);
      console.log(`гид ${m.muzei} ${m.den} → public/muzei/${m.muzei}/${m.fajl}, ${m.sec} с, прогон ${m.run}`);
      console.log(Array.isArray(m.abzacy) ? ostanovki(m.muzei, m.den, m.abzacy) : `::warning::${teg}: в выпуске нет начал абзацев (abzacy) — остановки гида не пересчитаны`);
    } else {
      const VIDEO = `muzei/${m.muzei}/video`, { imya, mesto: vypusk } = m;
      const est = chitat(PUB).releases?.[vypusk];
      const v = est ? (est.horizontal?.v ?? 1) + 1 : 1; // новая версия — сбросить кэш у зрителя
      // Замена ролика — mp4 под новым именем -v<N> (r833): хранилище заливается до слияния, и прежнее имя переписывало
      // живой файл раньше заявки, а старая заливка — новый. Первый выпуск — без -v1, как путь mp4 в карточке дня.
      const mp4 = (suf) => `${VIDEO}/day-${imya}${suf}${v > 1 ? `-v${v}` : ''}.mp4`;
      for (const suf of ['', '-9x16']) {
        vHranilishche(`day-${imya}${suf}.mp4`, mp4(suf));
        vzyat(`day-${imya}${suf}-poster.jpg`, `${VIDEO}/day-${imya}${suf}-poster.jpg`);
      }
      // Субтитры WebVTT и текст ролика (r725 п.131, п.138) — необязательны: старые выпуски их не несут, страница без них как раньше.
      for (const x of ['.vtt', '.txt']) {
        const ot = path.join(tmp, `day-${imya}${x}`);
        if (!fs.existsSync(ot)) continue;
        if (x === '.vtt' && !fs.readFileSync(ot, 'utf8').startsWith('WEBVTT')) throw new Error(`${teg}: day-${imya}.vtt — не WebVTT`);
        vzyat(`day-${imya}${x}`, `${VIDEO}/day-${imya}${x}`);
      }
      const fail = (suf, w, h, x) => ({ file: `${vypusk}/day-${imya}${suf}.mp4`, local: mp4(suf), v, w, h, sec: x.sec, mb: x.mb });
      fajly.push(`${PAPKA}/`, path.relative(KOREN, zapisatVypusk(PUB, vypusk, {
        title: `История в ${sekund(Math.round(m.fajly['16x9'].sec))}`,
        note: 'Закадровый текст озвучен синтезом речи.',
        horizontal: fail('', 1920, 1080, m.fajly['16x9']),
        vertical: fail('-9x16', 1080, 1920, m.fajly['9x16']),
        poster: { file: `${vypusk}/day-${imya}-poster.jpg`, local: `${VIDEO}/day-${imya}-poster.jpg`, v },
        poster_vertical: { file: `${vypusk}/day-${imya}-9x16-poster.jpg`, local: `${VIDEO}/day-${imya}-9x16-poster.jpg`, v },
      })));
      console.log(`ролик ${vypusk} из прогона ${m.run}, ${m.fajly['16x9'].sec} с${est ? `, замена (v${v})` : ''}`);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  for (const f of fajly) console.log(`  ${f}`);
}

const [cmd, teg] = process.argv.slice(2);
if (cmd === 'spisok') spisok();
else if (cmd === 'primenit' && /^vypusk-[a-z0-9-]+$/.test(teg ?? '')) primenit(teg);
else if (cmd === 'ostanovki' && process.argv[5]) console.log(ostanovki(teg, process.argv[4], process.argv[5].split(',').map(Number)));
else { console.error('запуск: node scripts/rolik-na-sait.mjs spisok | primenit <тег vypusk-…>'); process.exit(2); }
