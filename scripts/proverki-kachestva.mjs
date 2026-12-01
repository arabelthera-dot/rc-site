#!/usr/bin/env node
// Три проверки качества дня (Р909, п.29–31) — отчёт по дням музея. Всегда выход 0: это предупреждения.
//   node scripts/proverki-kachestva.mjs <музей> [ММ-ДД…] [--vse] [--seti] [--zapis]
//   --vse   — проверить и дни, где флаг proverkiKachestva (src/data/nastroyki.json) выключен (пробный прогон);
//   --seti  — открыть каждый адрес источника (HEAD, при отказе GET, 15 с), не открылся — в список мёртвых;
//   --zapis — с --seti: записать мёртвые в src/data/proverki-kachestva/mertvye-ssylki.json, по нему сборка
//             и tools/proverka-dnya.mjs ставят ссылку музея-хозяина вместо мёртвой.
import fs from 'node:fs';
import path from 'node:path';
import { SKHEMY } from '../src/lib/dni-shablon.mjs';
import { proveritKartochku } from '../src/lib/den-obshchee.mjs';
import { vklyucheno, ssylkiDnya, mertvyeSsylki, preduprezhdeniyaKachestva } from '../src/lib/proverki-kachestva.mjs';

const args = process.argv.slice(2), flagi = new Set(args.filter((a) => a.startsWith('--')));
const [muzei, ...dni] = args.filter((a) => !a.startsWith('--'));
if (!muzei || !SKHEMY[muzei]) { console.error('нужен музей со схемой карточки: node scripts/proverki-kachestva.mjs <музей> [ММ-ДД…]'); process.exit(0); }
const DIR = `src/content/dni-shablon/${muzei}`;
const kluchi = (dni.length ? dni : fs.readdirSync(DIR).filter((f) => f.endsWith('.yaml')).map((f) => path.basename(f, '.yaml')).sort())
  .filter((k) => flagi.has('--vse') || vklyucheno(muzei, k));
if (!kluchi.length) { console.log(`[proverki-kachestva] ${muzei}: флаг proverkiKachestva выключен для всех дней — нечего проверять (--vse — пробно)`); process.exit(0); }

const karty = [];
for (const k of kluchi) {
  const r = proveritKartochku(`${DIR}/${k}.yaml`, muzei, SKHEMY[muzei]);
  if (!r.data) { console.log(`${muzei}/${k}: карточка не собралась — ${r.oshibki[0]?.split('\n')[0]}`); continue; }
  karty.push(r.data);
}

const UA = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) rc-site proverki-kachestva', accept: 'text/html,*/*' };
async function otkryt(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const r = await fetch(url, { method, redirect: 'follow', headers: UA, signal: AbortSignal.timeout(15000) });
      if (r.ok) return null;
      if (method === 'GET' || ![403, 405, 501].includes(r.status)) return String(r.status);
    } catch (e) { if (method === 'GET') return e.cause?.code ?? e.name; }
  }
  return 'нет ответа';
}

let mertvye = mertvyeSsylki();
if (flagi.has('--seti')) {
  const adresa = [...new Set(karty.flatMap((d) => ssylkiDnya(d).map((x) => x.url)))];
  const novye = {}, sevodnya = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < adresa.length; i += 6) await Promise.all(adresa.slice(i, i + 6).map(async (u) => { const kod = await otkryt(u); if (kod) novye[u] = { kod, proveren: sevodnya }; }));
  console.log(`[proverki-kachestva] адресов открыто ${adresa.length - Object.keys(novye).length} из ${adresa.length}`);
  // Проверенные сейчас адреса — по свежему результату, остальные из старого списка остаются как были.
  mertvye = { ...Object.fromEntries(Object.entries(mertvye).filter(([u]) => !adresa.includes(u))), ...novye };
  if (flagi.has('--zapis')) {
    fs.mkdirSync(path.dirname('src/data/proverki-kachestva/mertvye-ssylki.json'), { recursive: true });
    fs.writeFileSync('src/data/proverki-kachestva/mertvye-ssylki.json', JSON.stringify({ _opisanie: 'Адреса источников, которые не открылись при scripts/proverki-kachestva.mjs --seti --zapis (Р909 п.30). Пишет машина, руками не править.', mertvye: Object.fromEntries(Object.entries(mertvye).sort()) }, null, 2) + '\n');
  }
}

let vsego = 0;
for (const d of karty) {
  const p = preduprezhdeniyaKachestva(d, mertvye);
  vsego += p.length;
  console.log(`\n${d.muzei}/${d.key}: предупреждений ${p.length}`);
  for (const s of p) console.log(`  ${s}`);
}
console.log(`\n[proverki-kachestva] дней ${karty.length}, предупреждений ${vsego}`);
