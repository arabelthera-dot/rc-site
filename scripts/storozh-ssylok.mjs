// Сторож ссылок и опасного JS (разбор безопасности 20.10.2026, b-cepochka-postavok.md п. 1, 2).
// 1) Домены: каждый внешний адрес http(s):// в исходниках страниц — дни (src/content/days, русский текст дней
//    src/content/dni-shablon — Р1017, 04.12.2026), полные страницы
//    (src/data/full-pages), шаблоны (src/components, src/layouts, src/pages, src/lib, src/data), движки
//    (public/assets) — сверяется с data/razreshennye-domeny.txt и доменами баз src/data/spravochniki/bazy.json. Ловит и <a href>, которых не видит
//    vneshnie-hosty.mjs. Запись списка разрешает хост и его поддомены. Новый домен — код 1.
// 2) Опасный JS в public/assets/**/*.js и <script> полных страниц: eval(, new Function, atob(, document.write,
//    присвоение location внешнего адреса, склейка 'ht'+'tps'. На main 20.10.2026 — 0 нарушений, поэтому строгий.
// Запуск: node scripts/storozh-ssylok.mjs            проверка (код 0 — чисто, 1 — нарушения)
//         node scripts/storozh-ssylok.mjs --sobrat   пересобрать список доменов из текущего дерева (только вручную)
import fs from 'node:fs';
import path from 'node:path';

const SPISOK = 'data/razreshennye-domeny.txt';
// Р676: домены баз-источников — из src/data/spravochniki/bazy.json (один список), в SPISOK их не дублировать.
const BAZY = 'src/data/spravochniki/bazy.json';
const KORNI = ['src/content/days', 'src/content/dni-shablon', 'src/data', 'src/components', 'src/layouts', 'src/pages', 'src/lib', 'public/assets'];
const RASSH = /\.(?:md|mdx|json|ya?ml|html|astro|js|mjs|ts|css|svg)$/i;
const URL_RE = /https?:\/\/([A-Za-z0-9.-]+)/g;

function* faily(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* faily(p);
    else if (RASSH.test(e.name)) yield p;
  }
}
const host = (h) => h.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');

const vstrechi = new Map(); // хост → первый файл
for (const k of KORNI) for (const f of faily(k)) {
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(URL_RE)) {
    const h = host(m[1]);
    if (!h.includes('.') || /^[\d.]+$/.test(h) && h.startsWith('127.')) continue;
    if (!vstrechi.has(h)) vstrechi.set(h, f);
  }
}

const domenyBaz = JSON.parse(fs.readFileSync(BAZY, 'utf8')).razresheny.filter((b) => b.url).map((b) => host(new URL(b.url).hostname));
const vBazah = (h) => domenyBaz.some((r) => h === r || h.endsWith('.' + r));

if (process.argv.includes('--sobrat')) {
  const shapka = '# Разрешённые внешние домены rc-site (storozh-ssylok.mjs). Запись разрешает домен и его поддомены.\n'
    + '# Собрано с main 20.10.2026. Новый домен добавляй, только если он законен (источник, музей, архив).\n';
  fs.writeFileSync(SPISOK, shapka + [...vstrechi.keys()].filter((h) => !vBazah(h)).sort().join('\n') + '\n');
  console.log(`список доменов: ${vstrechi.size} → ${SPISOK}`);
  process.exit(0);
}

// Р783 (15.11): кроме общего списка — файл на день data/razreshennye-domeny/<музей>--<ММ-ДД>.txt, по домену в строке.
const DNI = 'data/razreshennye-domeny';
const razr = [SPISOK, ...(fs.existsSync(DNI) ? fs.readdirSync(DNI).filter((f) => f.endsWith('.txt')).map((f) => `${DNI}/${f}`) : [])].map((f) => fs.readFileSync(f, 'utf8')).join('\n').split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#')).map(host)
  .concat(domenyBaz);
const razresheno = (h) => razr.some((r) => h === r || h.endsWith('.' + r));
const narusheniya = [];
for (const [h, f] of vstrechi) if (!razresheno(h)) narusheniya.push(`новый внешний домен ${h} в ${f} — добавь в ${DNI}/<музей>--<ММ-ДД>.txt своего дня, если законен`);

// Опасный JS
const OPASNO = [
  [/\beval\s*\(/, 'eval('],
  [/\bnew\s+Function\b/, 'new Function'],
  [/\batob\s*\(/, 'atob('],
  [/\bdocument\.write(?:ln)?\s*\(/, 'document.write'],
  [/\blocation(?:\.href)?\s*=\s*[`'"](?:https?:)?\/\//, 'присвоение location внешнего адреса'],
  [/\blocation\.(?:assign|replace)\s*\(\s*[`'"](?:https?:)?\/\//, 'location.assign/replace на внешний адрес'],
  [/[`'"](?:h|ht|htt|http|https|https:|https:\/)[`'"]\s*\+\s*[`'"]/, "склейка адреса 'ht'+'tps'"],
];
function proverkaJs(kod, f) {
  for (const [re, imya] of OPASNO) {
    const m = re.exec(kod);
    if (m) narusheniya.push(`опасный JS: ${imya} в ${f} — «${m[0]}»`);
  }
}
let jsFailov = 0;
for (const f of faily('public/assets')) if (/\.m?js$/.test(f)) { jsFailov++; proverkaJs(fs.readFileSync(f, 'utf8'), f); }
for (const f of faily('src/data/full-pages')) if (f.endsWith('.html')) {
  jsFailov++;
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) proverkaJs(m[1], f);
}

for (const s of narusheniya) console.log(`::error::${s}`);
console.log(`storozh-ssylok: доменов встречено ${vstrechi.size}, в списке ${razr.length}; файлов со скриптами ${jsFailov}; нарушений ${narusheniya.length}`);
process.exit(narusheniya.length ? 1 : 0);
