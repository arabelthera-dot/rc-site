#!/usr/bin/env node
// Р975 п.15: поле strany записи дня — коды ISO 3166-1 alpha-2 стран, с которыми связано событие (где было, кто из
// иностранцев участвовал, где хранится предмет, куда шла экспедиция). Основа для блока «Россия и ваша страна» (п.16).
// Машина предлагает страну только по тексту фактов с источником (fakty и story карточки src/content/dni-shablon/<музей>/ММ-ДД.yaml:
// summary, det, otryvok, src, stranica): явные упоминания стран, жителей, городов, музеев из словаря src/data/strany.json.
// Каждую находку человек проверяет глазами; ложную — в otkazy того же файла с причиной, машина её больше не предлагает.
// RU не пишется. Нет находок — поля нет (пустое не пишется).
//
// Как это делают в мире — словарный поиск сущностей (gazetteer, dictionary-based NER) с ручной сверкой:
// GATE ANNIE Gazetteer (https://gate.ac.uk/sale/tao/splitch13.html), коды стран — ISO 3166-1 (https://www.iso.org/iso-3166-country-codes.html).
//
// Запуск: node scripts/strany.mjs <музей> [ММ-ДД …]            — показать находки с доказательством;
//         node scripts/strany.mjs <музей> [ММ-ДД …] --zapisat  — то же и записать поле strany в карточку (строкой перед head:).
import fs from 'node:fs';
import YAML from 'yaml';

const SLOVAR = JSON.parse(fs.readFileSync('src/data/strany.json', 'utf8'));
const L = '\\p{L}';
const ekr = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// «=слово» — только целое слово; иначе — начало слова.
export const SHABLONY = Object.entries(SLOVAR.slovar).map(([kod, osnovy]) => [kod, new RegExp(osnovy
  .map((o) => o.startsWith('=') ? `(?<![${L}])${ekr(o.slice(1))}(?![${L}])` : `(?<![${L}])${ekr(o)}`).join('|'), 'giu')]);

const tekst = (u) => [u.summary, ...(u.det ?? []), u.otryvok, u.src, u.stranica].filter((s) => typeof s === 'string').join(' \n ');

// Находки дня: { kod: [{ fakt, slovo, okolo, istochnik }] }; факт без источника не смотрится.
export function nahodki(d, otkazy = {}) {
  const udary = [...[d.fakty ?? []].flat().flatMap((b) => b.udary ?? []).map((u, i) => ({ u, gde: `факт ${u.id ?? i + 1}` })),
    ...(d.story?.udary ?? []).map((u, i) => ({ u, gde: `история ${i + 1}` }))].filter(({ u }) => u.src || u.href);
  const vse = {};
  for (const { u, gde } of udary) {
    const t = tekst(u);
    for (const [kod, re] of SHABLONY) {
      if (kod === 'RU' || kod in otkazy) continue;
      for (const m of t.matchAll(re)) {
        (vse[kod] ??= []).push({ fakt: gde, slovo: m[0], okolo: t.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' '),
          istochnik: u.stranica ?? u.src ?? u.href });
        break;
      }
    }
  }
  return vse;
}

// Поле strany — одной строкой перед head: (остальной файл не трогается); пусто — строки нет.
export function zapisat(fajl, kody) {
  const stroki = fs.readFileSync(fajl, 'utf8').split('\n').filter((s) => !/^strany:/.test(s));
  if (kody.length) {
    const i = stroki.findIndex((s) => /^head:/.test(s));
    stroki.splice(i < 0 ? stroki.length : i, 0, `strany: ${JSON.stringify(kody)}`);
  }
  fs.writeFileSync(fajl, stroki.join('\n'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = process.argv.slice(2), pisat = arg.includes('--zapisat');
  const [muzej, ...dni] = arg.filter((a) => !a.startsWith('--'));
  if (!muzej) { console.error('node scripts/strany.mjs <музей> [ММ-ДД …] [--zapisat]'); process.exit(2); }
  const dir = `src/content/dni-shablon/${muzej}`;
  const kluchi = dni.length ? dni : fs.readdirSync(dir).filter((f) => /^\d\d-\d\d\.yaml$/.test(f)).map((f) => f.slice(0, 5)).sort();
  for (const k of kluchi) {
    const fajl = `${dir}/${k}.yaml`;
    const n = nahodki(YAML.parse(fs.readFileSync(fajl, 'utf8')), SLOVAR.otkazy[`${muzej}/${k}`] ?? {});
    const kody = Object.keys(n).sort();
    console.log(`${muzej}/${k}: ${kody.join(', ') || '—'}`);
    for (const kod of kody) for (const h of n[kod]) console.log(`  ${kod} · ${h.fakt} · «${h.slovo}» · …${h.okolo}… · ${h.istochnik}`);
    if (pisat) zapisat(fajl, kody);
  }
}
