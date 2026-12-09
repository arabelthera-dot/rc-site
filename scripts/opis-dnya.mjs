#!/usr/bin/env node
// Опись страницы дня по музеям конвейера (п.99, Р1186): какие блоки стоят на живой странице дня у каждого музея
// и что из них получит новый музей по умолчанию. Перечень собирает машина с живого сайта — не руками, чтобы число
// пунктов не плавало от раза к разу. Замер, не проверка (Р627): ничего не валит, только пишет таблицу.
//   node scripts/opis-dnya.mjs                  — день 01-05, таблица в stdout
//   node scripts/opis-dnya.mjs --den 01-10 --zapis — то же в docs/standart-dnya-opis.md
import fs from 'node:fs';

const SAYT = 'https://russian-civilization.ru';
const UA = 'RussianCivilization/1.0 (+https://russian-civilization.ru)';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const den = arg('--den', '01-05');
const zapis = process.argv.includes('--zapis');

const muzei = JSON.parse(fs.readFileSync(new URL('../src/data/museums.json', import.meta.url)));
const spisok = (Array.isArray(muzei) ? muzei : muzei.museums || Object.values(muzei)).filter((m) => m.konveyer === true);
const nastroyki = JSON.parse(fs.readFileSync(new URL('../src/data/nastroyki.json', import.meta.url)));

// Отметки страницы, которые не <section>: шапка, хук, меню с «Наверх», языки, разметка для поиска и соцсетей.
const OTMETKI = [
  ['shapka-hook', 'хук первого экрана', /class="hook"/],
  ['menyu-naverh', 'меню и «↑ Наверх»', /data-rc-naverh=/],
  ['yazyki', 'переводы (hreflang)', /hreflang=/],
  ['ld-json', 'разметка для поиска (ld+json)', /application\/ld\+json/],
  ['og-image', 'картинка для соцсетей (og:image)', /property="og:image"/],
];
// Блоки, которые включает список музеев в nastroyki.json: новый музей их не получит, пока его туда не впишут.
const FLAGI = {
  podelitsya: ['podelitsyaSoc', 'skachatSnimok'], svyazi: ['svyaziKartin'], 'na-telefon': ['pwaMuzeya'], motiv: ['ohotaMotiv'],
};

const imya = Object.fromEntries(OTMETKI.map(([id, n]) => [id, n]));
async function stranica(slug) {
  const r = await fetch(`${SAYT}/muzei/${slug}/den/${den}/`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) return { status: r.status, bloki: [] };
  const t = await r.text();
  const sekcii = [...t.matchAll(/<section([^>]*)\bid="([^"]+)"([^>]*)>/g)].map((m) => {
    // Имя блока — подпись aria-label (общая для всех дней); заголовок h2 не берём — он у каждого дня свой.
    const al = (m[1] + m[3]).match(/aria-label="([^"]+)"/);
    const n = al ? al[1].trim() : '';
    if (n && !imya[m[2]]) imya[m[2]] = n;
    return m[2];
  });
  const otm = OTMETKI.filter(([, , re]) => re.test(t)).map(([id]) => id);
  return { status: r.status, bloki: [...otm, ...new Set(sekcii)] };
}

const est = {};
for (const m of spisok) est[m.slug || m.id] = await stranica(m.slug || m.id);
const kody = Object.keys(est);

// Порядок строк — как на странице: сначала отметки, потом блоки в порядке самой длинной страницы.
const poryadok = [];
for (const k of [...kody].sort((a, b) => est[b].bloki.length - est[a].bloki.length)) {
  for (const b of est[k].bloki) if (!poryadok.includes(b)) poryadok.push(b);
}
const poFlagu = (b) => (FLAGI[b] ? FLAGI[b].map((f) => `\`${f}\``).join(', ') : '');
const uVseh = poryadok.filter((b) => kody.every((k) => est[k].bloki.includes(b)));

const stroki = [
  `# Опись страницы дня по музеям (п.99, Р1186)`,
  '',
  `Собрано машиной \`node scripts/opis-dnya.mjs --den ${den} --zapis\` с живых страниц ${SAYT}/muzei/<музей>/den/${den}/,`,
  `${new Date().toISOString().slice(0, 10)}. Руками не править — перезапустить. Замер, не проверка (Р627).`,
  '',
  `Всего разных блоков: ${poryadok.length}; у всех музеев: ${uVseh.length}; ` + kody.map((k) => `${k} — ${est[k].bloki.length} (ответ ${est[k].status})`).join(', ') + '.',
  '',
  'Новый музей рисует общий шаблон `src/layouts/DenObshchiy.astro`: блок появляется, если в карточке дня есть его данные;',
  'блок из колонки «Включает список» — только когда музей вписан в этот список `src/data/nastroyki.json`.',
  '',
  `| № | Блок | ${kody.join(' | ')} | Включает список |`,
  `|---|---|${kody.map(() => '---').join('|')}|---|`,
  ...poryadok.map((b, i) => `| ${i + 1} | ${imya[b] && !OTMETKI.some(([id]) => id === b) ? `${imya[b]} (\`#${b}\`)` : imya[b] || `\`#${b}\``} | ${kody.map((k) => (est[k].bloki.includes(b) ? 'да' : '—')).join(' | ')} | ${poFlagu(b)} |`),
  '',
];
const md = stroki.join('\n');
if (zapis) fs.writeFileSync(new URL('../docs/standart-dnya-opis.md', import.meta.url), md);
process.stdout.write(md);
const nol = kody.filter((k) => est[k].bloki.length === 0);
if (nol.length) console.error(`нет страницы ${den}: ${nol.join(', ')}`);
// Флаги: на случай, если список в nastroyki.json переименуют, — сразу видно.
for (const f of Object.values(FLAGI).flat()) if (!(f in nastroyki)) console.error(`нет флага ${f} в nastroyki.json`);
