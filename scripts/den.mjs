#!/usr/bin/env node
// Конвейер дня (Р972, шаг 5 Р878): node scripts/den.mjs <музей> <ММ-ДД> [--da] [--pusk] | --vse <музей>
// Состояние дня ведёт машина: смотрит карточку src/content/dni-shablon/<музей>/ММ-ДД.yaml и делает следующие шаги сам,
// пока не упрётся в ожидание или ошибку. Своего поля нет — состояние читается из полей схемы:
//   net       нет карточки                          → scripts/zagotovka-dnya.mjs (только из утверждённой карточки, Р627 п.1),
//                                                      затем status: zagotovka, без adres, pokazan_sergeyu, video, audioguide
//   zagotovka status: zagotovka                     → scripts/zapolnit-dnya.mjs, status: gotov, tools/sverka-etalona.mjs;
//                                                      не готов — status обратно zagotovka, стоп с перечнем
//   zhdet-da  status: gotov, нет adres и «да»       → сверка; готов — печать, что показать Сергею (ход 1);
//                                                      --da пишет pokazan_sergeyu: {"data":"<сегодня>"} — так «да» фиксирует схема (п.174)
//   media     есть pokazan_sergeyu.data, нет adres  → ход 2: нет video/audioguide — «ждёт медиа» (--pusk — tools/otpravka-dnya.mjs:
//                                                      ролик render.yml и аудиогид audiogid.yml, push и заявка); блоки есть — adres: den
//   den       adres: den                            → сверка; готов — день на месте, не готов — стоп с перечнем
// Любой шаг, после которого сверка красная, откатывается: состояние не двигается.
// --vse <музей> — таблица «день — состояние — сверка — следующий шаг» по всем дням музея, ничего не меняет.
// Новых проверок нет (Р627): сверка — tools/sverka-etalona.mjs, остальное — существующие скрипты в нужном порядке.
// Откат: удалить файл; шаги снова зовутся по одному.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import YAML from 'yaml';

process.chdir(new URL('..', import.meta.url).pathname);
const SITE = 'arabelthera-dot/rc-site';
const argi = process.argv.slice(2);
const flag = (f) => argi.includes(f);
const [muzei, key] = argi.filter((a) => !a.startsWith('--'));
if (!muzei || (!flag('--vse') && !/^\d\d-\d\d$/.test(key ?? ''))) {
  console.error('запуск: node scripts/den.mjs <музей> <ММ-ДД> [--da] [--pusk] | node scripts/den.mjs --vse <музей>');
  process.exit(2);
}

const { istochnikiMuzeya } = await import('./utverzhdeno-kopiya.mjs');
const SH = `src/content/dni-shablon/${muzei}`;
const fail = (k) => `${SH}/${k}.yaml`;
const prochest = (k) => (fs.existsSync(fail(k)) ? YAML.parse(fs.readFileSync(fail(k), 'utf8')) : null);
const sostoyanie = (y) => (!y ? 'net' : y.status === 'zagotovka' ? 'zagotovka' : y.adres === 'den' ? 'den'
  : y.pokazan_sergeyu?.data ? 'media' : 'zhdet-da');
const IMYA = { net: 'нет дня', zagotovka: 'заготовка', 'zhdet-da': 'ждёт «да»', media: 'ход 2: медиа', den: 'на адресе den' };

// Верхнее поле карточки — строками на месте, как zapolnit-dnya: остальное в файле не переписывается.
// znachenie === null — убрать поле вместе с вложенными строками; поля нет — встаёт после key.
function pole(k, imya, znachenie) {
  const stroki = fs.readFileSync(fail(k), 'utf8').split('\n');
  const i = stroki.findIndex((s) => s.startsWith(`${imya}:`));
  let n = 0;
  if (i >= 0) do n++; while (i + n < stroki.length && /^(\s|-|$)/.test(stroki[i + n]) && stroki[i + n] !== '');
  const nov = znachenie === null ? [] : [`${imya}: ${typeof znachenie === 'string' ? znachenie : JSON.stringify(znachenie)}`];
  if (i >= 0) stroki.splice(i, n, ...nov);
  else if (nov.length) stroki.splice(stroki.findIndex((s) => s.startsWith('key:')) + 1, 0, ...nov);
  fs.writeFileSync(fail(k), stroki.join('\n'));
}

const zapusk = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', stdio: 'inherit' }).status === 0;
// Сверка — отдельным процессом: карточку только что поменяли, модули сборки читают её заново.
function sverka(k) {
  const r = spawnSync('node', ['tools/sverka-etalona.mjs', muzei, k], { encoding: 'utf8' });
  return { gotov: r.status === 0, vyvod: (r.stdout + r.stderr).trim() };
}
const stop = (tekst, vyvod) => { if (vyvod) console.log(vyvod.replace(/^(?=.)/gm, '  ')); console.log(`\n✗ СТОП: ${tekst}`); process.exit(1); };
const hod = (tekst) => console.log(`\n— ${tekst}`);

// Предпросмотр: превью открытой заявки ветки (комментарий prevyu.yml) и адрес страницы на сайте.
function predprosmotr(k, y) {
  const put = `/muzei/${muzei}/${y.adres === 'den' ? 'den' : 'den-shablon'}/${k}/`;
  const vetka = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  const pr = spawnSync('gh', ['pr', 'list', '-R', SITE, '--head', vetka, '--json', 'number', '--jq', '.[0].number'], { encoding: 'utf8' });
  const n = pr.status === 0 ? pr.stdout.trim() : '';
  const kom = n ? spawnSync('gh', ['pr', 'view', n, '-R', SITE, '--json', 'comments', '--jq', '.comments[].body'], { encoding: 'utf8' }).stdout : '';
  const prevyu = kom?.match(/https:\/\/pr-\d+--[a-z0-9-]+\.netlify\.app/)?.[0];
  return [prevyu ? `превью заявки №${n}: ${prevyu}${put}` : `превью: ${n ? `у заявки №${n} ещё нет` : 'заявки по ветке нет'}`,
    `на сайте после слияния: https://russian-civilization.ru${put}`];
}

if (flag('--vse')) {
  const { sverkaEtalona } = await import('../tools/sverka-etalona.mjs');
  const kartochki = istochnikiMuzeya(muzei)?.dni ?? [];
  const dni = [...new Set([...kartochki, ...(fs.existsSync(SH) ? fs.readdirSync(SH) : [])
    .map((f) => f.match(/^(\d\d-\d\d)\.yaml$/)?.[1]).filter(Boolean)])].sort();
  const itog = {};
  console.log('день  | состояние     | сверка        | следующий шаг');
  for (const k of dni) {
    const y = prochest(k);
    const s = sostoyanie(y);
    const oshibok = y ? (await sverkaEtalona(muzei, k)).reduce((a, c) => a + c.oshibki.length, 0) : null;
    const sled = s === 'net' ? (kartochki.includes(k) ? 'заготовка из утверждённой карточки' : 'нет утверждённой карточки — ждать')
      : s === 'zagotovka' ? 'заполнение и сверка'
        : oshibok ? `чинить ${oshibok} ош. сверки (tools/sverka-etalona.mjs)`
          : s === 'zhdet-da' ? 'показать Сергею, «да» — --da'
            : s === 'media' ? (y.video && y.audioguide ? 'adres: den' : 'медиа: --pusk (ролик и аудиогид)') : '— на месте';
    const sv = oshibok === null ? '—' : oshibok ? `не готов (${oshibok})` : 'готов';
    const klyuch = `${IMYA[s]}${s === 'den' || s === 'zhdet-da' ? (oshibok ? ', не готов' : ', готов') : ''}`;
    itog[klyuch] = (itog[klyuch] ?? 0) + 1;
    console.log(`${k} | ${IMYA[s].padEnd(13)} | ${sv.padEnd(13)} | ${sled}`);
  }
  console.log(`\nвсего дней ${dni.length}: ${Object.entries(itog).map(([a, b]) => `${a} — ${b}`).join('; ')}`);
  process.exit(0);
}

// Один день: шаги подряд, пока не ожидание или ошибка.
for (let shagov = 0; shagov < 6; shagov++) {
  const y = prochest(key);
  const s = sostoyanie(y);
  console.log(`${muzei} ${key}: состояние ${s} (${IMYA[s]})`);

  if (s === 'net') {
    if (!istochnikiMuzeya(muzei)?.kartochka(key)) stop(`нет утверждённой карточки ${muzei}/${key} — страница дня только из утверждённого (Р627 п.1)`);
    hod('заготовка: node scripts/zagotovka-dnya.mjs');
    if (!zapusk('node', ['scripts/zagotovka-dnya.mjs', muzei, key]) || !fs.existsSync(fail(key))) stop('заготовка не прошла');
    // Форма снята с готовых дней: адрес, показ и медиа у новой заготовки — свои, их ставят следующие ходы.
    pole(key, 'status', 'zagotovka');
    for (const p of ['adres', 'pokazan_sergeyu', 'video', 'audioguide']) pole(key, p, null);
    continue;
  }

  if (s === 'zagotovka') {
    hod('заполнение: node scripts/zapolnit-dnya.mjs');
    if (!zapusk('node', ['scripts/zapolnit-dnya.mjs', muzei, key])) stop('заполнение не прошло');
    hod('сверка по эталону с status: gotov');
    pole(key, 'status', 'gotov');
    const sv = sverka(key);
    if (!sv.gotov) { pole(key, 'status', 'zagotovka'); stop('не готов по эталону — состояние zagotovka, чинить перечень', sv.vyvod); }
    continue;
  }

  if (s === 'zhdet-da' || s === 'den') {
    hod('сверка по эталону');
    const sv = sverka(key);
    if (!sv.gotov) stop(`не готов по эталону — состояние ${s} не двигаю, чинить перечень`, sv.vyvod);
    console.log('  готов по эталону');
    if (s === 'den') { console.log(`\n✓ день на месте: https://russian-civilization.ru/muzei/${muzei}/den/${key}/`); process.exit(0); }
    if (!flag('--da')) {
      console.log(`\nЖДЁТ «ДА» (ход 1 готов). Показать Сергею:\n  ${predprosmotr(key, y).join('\n  ')}`);
      console.log(`  утверждённая карточка: knowledge/${istochnikiMuzeya(muzei)?.kartochka(key) ?? '—'}`);
      console.log(`  «да» → node scripts/den.mjs ${muzei} ${key} --da`);
      process.exit(0);
    }
    const data = new Date().toISOString().slice(0, 10);
    hod(`«да»: pokazan_sergeyu: {"data":"${data}"}`);
    pole(key, 'pokazan_sergeyu', { data });
    continue;
  }

  if (s === 'media') {
    if (!y.video || !y.audioguide) {
      const komanda = `node tools/otpravka-dnya.mjs ${muzei} ${key}`;
      if (!flag('--pusk')) {
        console.log(`\nЖДЁТ МЕДИА (ход 2): нет ${[!y.video && 'video', !y.audioguide && 'audioguide'].filter(Boolean).join(' и ')}.`);
        console.log(`  запуск ролика и аудиогида (push ветки и заявка): node scripts/den.mjs ${muzei} ${key} --pusk → ${komanda}`);
        console.log('  блоки video и audioguide приносит rolik-na-sait.yml; после них — снова node scripts/den.mjs → adres: den');
        process.exit(0);
      }
      hod(`медиа: ${komanda}`);
      if (!zapusk('node', ['tools/otpravka-dnya.mjs', muzei, key])) stop('отправка дня не прошла');
      console.log('\nЖДЁТ МЕДИА: ролик и аудиогид в облаке, на сайт их приносит rolik-na-sait.yml');
      process.exit(0);
    }
    hod('медиа на месте → adres: den, сверка');
    pole(key, 'adres', 'den');
    const sv = sverka(key);
    if (!sv.gotov) { pole(key, 'adres', null); stop('с adres: den не готов по эталону — состояние media, чинить перечень', sv.vyvod); }
    continue;
  }
}
stop('шагов больше шести — состояние не сходится, смотреть карточку');
