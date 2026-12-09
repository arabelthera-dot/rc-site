#!/usr/bin/env node
// Проверка одного дня до push (Р776): node tools/proverka-dnya.mjs <музей> <ММ-ДД>.
// Те же функции, что у сборки, — на одном дне, без полной сборки и без public/ целиком:
//   карточка src/content/dni-shablon/<музей>/ММ-ДД.yaml — proveritKartochku (схема музея, стандарт дня, медиа — Р776);
//   запись src/content/days/<музей>/ММ-ДД.json — схема days из src/content.config.ts (shemaDnya);
//   копия src/data/utverzhdeno/<музей>/ММ-ДД.json — kartochkaUtv;
//   кадры XX века — kadryXX с фильтром по дню (закон показа, src/lib/zakon.mjs);
//   отказы Сергея — правила строками в src/data/otkazy-pravila.json (src/lib/otkazy-pravila.mjs, Р975 п.24);
//   кадры ГРМ — подпись называет музей и ведёт на карточку картины (Р1028), функции подписи из src/lib/den-razmetka.mjs.
// Ошибки — теми же строками, что в сборке; есть ошибка — выход 1. Нет файла медиа — предупреждение, не ошибка.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [muzei, key] = process.argv.slice(2);
if (!muzei || !/^\d\d-\d\d$/.test(key ?? '')) {
  console.error('запуск: node tools/proverka-dnya.mjs <музей> <ММ-ДД>');
  process.exit(1);
}
const oshibki = [];
const ok = (s) => console.log(`✓ ${s}`);
// Р878 ч.2 («три строки до сборки»): тема и главный кадр обязательны только у музеев нового эталона — поле
// novyy_etalon в src/data/museums.json (Р1179 — новый музей включается строкой каталога, не правкой кода). Старые
// принятые страницы (изобретения, «Не сдаются») не меняются — полей у них нет, замок их не трогает.
const MUZEI_NOVOGO_ETALONA = new Set(JSON.parse(fs.readFileSync('src/data/museums.json', 'utf8')).museums
  .filter((m) => m.novyy_etalon).map((m) => m.slug));

// Карточка шаблона дня — есть не у каждого дня.
const kartochka = path.join('src/content/dni-shablon', muzei, `${key}.yaml`);
if (fs.existsSync(kartochka)) {
  const { skhemaDnya } = await import('../src/lib/dni-shablon.mjs');
  const { proveritKartochku } = await import('../src/lib/den-obshchee.mjs');
  {
    const k = proveritKartochku(kartochka, muzei, skhemaDnya(muzei));
    for (const s of k.preduprezhdeniya) console.warn(`[kartinki-fajly] ${s}`);
    for (const s of k.kachestvo ?? []) console.warn(`[proverki-kachestva] ${s}`);
    if (k.oshibki.length) oshibki.push(...k.oshibki); else ok(`${kartochka}: схема и стандарт дня`);
  }
}

// Запись дня — коллекция days, как у Astro (InvalidContentEntryDataError).
const zapis = path.join('src/content/days', muzei, `${key}.json`);
if (fs.existsSync(zapis)) {
  const { shemaDnya } = await import('../src/lib/proverka-posta.mjs');
  const r = (await shemaDnya()).safeParse(JSON.parse(fs.readFileSync(zapis, 'utf8')));
  if (!r.success) oshibki.push(`InvalidContentEntryDataError: days → ${muzei}/${key} data does not match collection schema.\n`
    + r.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'));
  else ok(`${zapis}: схема days`);
} else if (!fs.existsSync(kartochka)) oshibki.push(`нет дня ${muzei}/${key}: ни ${zapis}, ни ${kartochka}`);

// Копия утверждённой карточки — коллекция utverzhdeno.
const utv = path.join('src/data/utverzhdeno', muzei, `${key}.json`);
if (fs.existsSync(utv)) {
  const { kartochkaUtv } = await import('../src/lib/skhema-utverzhdeno.mjs');
  const r = kartochkaUtv.safeParse(JSON.parse(fs.readFileSync(utv, 'utf8')));
  if (!r.success) oshibki.push(`InvalidContentEntryDataError: utverzhdeno → ${muzei}/${key} data does not match collection schema.\n`
    + r.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'));
  else {
    ok(`${utv}: схема utverzhdeno`);
    if (MUZEI_NOVOGO_ETALONA.has(muzei)) {
      const t = r.data.tema, g = r.data.glavnyyKadr, net = [];
      if (!t?.geroi || !t?.predmet) net.push('тема (герой и предмет дня)');
      if (!g?.chto || !g?.baza) net.push('главный кадр (что на нём и база)');
      if (net.length) oshibki.push(`нет ${net.join('; ')} (Р878 ч.2 — «три строки до сборки»)`);
    }
  }
}

// Закон показа картинок — та же функция, что в хуке сборки src/integrations/zakon.mjs.
const { kadryXX, bezOsnovaniya } = await import('../src/lib/zakon.mjs');
const xx = kadryXX('.', { museum: muzei, key });
if (xx.bez.length) oshibki.push(...xx.bez.map(bezOsnovaniya));
else ok(`кадры XX века: ${xx.vsego}, без основания 0`);

// Отказы Сергея — вечная проверка (Р975 п.24): новый отказ — строка в src/data/otkazy-pravila.json, код не правится.
const { proveritOtkazy } = await import('../src/lib/otkazy-pravila.mjs');
const otk = proveritOtkazy(muzei, key);
if (otk.length) oshibki.push(...otk.map((h) => `[отказ ${h.id}] ${h.gde}: ${h.prichina} (${h.ssylka}) — «${h.kusok}»`));
else ok('отказы Сергея: 0 совпадений');

// Кадры ГРМ (Р1028): у каждого кадра с адресом rusmuseum/rusmuseumvrm адрес — карточка картины
// (/data/collections/… или страница картины виртуального филиала), а подпись после podpisHtml (кадр с data_source)
// содержит «Государственный Русский музей» ссылкой на этот адрес. Обходятся все поля карточки: кадры с data_source
// и готовый HTML с <figure> — в нём ссылка записана в самой карточке (макет дня заморожен, Р1035).
if (fs.existsSync(kartochka)) {
  const YAML = (await import('yaml')).default;
  const { reGrm, grmChuzhoy, podpisHtml } = await import('../src/lib/den-razmetka.mjs');
  const karta = (u) => /\/data\/collections\//.test(u) || /^https?:\/\/virtual\.rusmuseumvrm\.ru\/[^?#]*\/collection\//.test(u);
  const ssylka = (html, u) => html.includes(`href="${u}"`)
    && (grmChuzhoy(u) || /Государственный Русский музей<\/a>/.test(html));
  const grm = [];
  let vsego = 0;
  const obhod = (v, gde) => {
    if (typeof v === 'string') {
      if (!v.includes('<figure')) return;
      for (const fig of v.match(/<figure\b[^>]*>[^]*?<\/figure>/g) ?? []) {
        const u = fig.match(/data-source="([^"]+)"/)?.[1];
        if (!u || !reGrm.test(u)) continue;
        vsego++;
        if (!karta(u)) grm.push(`${gde}: кадр ГРМ ведёт не на карточку картины — ${u}`);
        else if (!ssylka(fig, u)) grm.push(`${gde}: в подписи кадра нет ссылки «Государственный Русский музей» на ${u}`);
      }
    } else if (Array.isArray(v)) v.forEach((x, i) => obhod(x, `${gde}[${i}]`));
    else if (v && typeof v === 'object') {
      if (typeof v.data_source === 'string' && reGrm.test(v.data_source)) {
        vsego++;
        const u = v.data_source;
        if (!karta(u)) grm.push(`${gde}: кадр ГРМ ведёт не на карточку картины — ${u}`);
        else if (!ssylka(podpisHtml(v), u)) grm.push(`${gde}: в подписи кадра нет ссылки «Государственный Русский музей» на ${u}`);
      }
      for (const [k, x] of Object.entries(v)) obhod(x, gde ? `${gde}.${k}` : k);
    }
  };
  obhod(YAML.parse(fs.readFileSync(kartochka, 'utf8')), '');
  if (grm.length) oshibki.push(...grm.map((s) => `[кадры ГРМ, Р1028] ${kartochka} ${s}`));
  else ok(`кадры ГРМ: ${vsego}, без карточки и подписи 0`);
}

if (oshibki.length) {
  console.error(`\n✗ ${muzei}/${key} — ошибок ${oshibki.length}:\n${oshibki.join('\n')}`);
  // Лёгкая копия: файл есть в main, но не выписан sparse-checkout — подсказка, как его добавить; ошибка остаётся.
  const nuzhny = [...new Set(oshibki.join('\n').match(/public\/[^\s,)]+/g) ?? [])].filter((f) => !fs.existsSync(f));
  const vGit = nuzhny.length ? spawnSync('git', ['ls-files', '--', ...nuzhny], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean) : [];
  if (vGit.length) console.error(`\nв копии не выписаны файлы из main — добавить и проверить снова:\n  git sparse-checkout add ${vGit.map((f) => `/${f}`).join(' ')}`);
  process.exit(1);
}
console.log(`\n✓ ${muzei}/${key} — чисто`);
