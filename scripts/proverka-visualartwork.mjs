// p3-schema-org (Р968 п.3): ручная проверка разметки картины дня музея искусства — в CI не подключена (Р627).
// Запуск: node scripts/proverka-visualartwork.mjs [ИСТОЧНИК] [ММ-ДД ...]
//   ИСТОЧНИК — папка сборки (по умолчанию dist) или адрес сайта (https://…); дни — по умолчанию 01-01 01-02 01-03.
// Из HTML страницы muzei/iskusstvo/den/ММ-ДД/ берёт все блоки JSON-LD и проверяет узлы VisualArtwork:
//   картина дня (#kartina) — name, creator (Person с name), artform, url, inLanguage; у дня-шаблона (страница без noindex,
//   картина на странице есть) ещё image; картины галереи (#proizvedenie-N) — name, creator, image.
// Остальные поля (годы автора, dateCreated, artMedium, размеры, holdingArchive) — печатаются, их отсутствие не ошибка:
// в подписи их может не быть. Код выхода 1 — есть ошибка.
import fs from 'node:fs';
import path from 'node:path';

const LD = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
const args = process.argv.slice(2);
const istochnik = args[0] && !/^\d{2}-\d{2}$/.test(args[0]) ? args.shift() : 'dist';
const dni = args.length ? args : ['01-01', '01-02', '01-03'];

async function html(key) {
  const put = `muzei/iskusstvo/den/${key}/`;
  if (/^https?:\/\//.test(istochnik)) {
    const r = await fetch(new URL(put, istochnik.replace(/\/?$/, '/')));
    return r.ok ? r.text() : undefined;
  }
  const f = path.join(istochnik, put, 'index.html');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : undefined;
}

const tipy = (u) => [u?.['@type']].flat();
const est = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
const imena = (c) => [c].flat().filter(Boolean).map((p) => p?.name);

let oshibok = 0;
for (const key of dni) {
  const h = await html(key);
  if (!h) { console.log(`${key}: страницы нет`); oshibok++; continue; }
  const uzly = [];
  for (const [, t] of h.matchAll(LD)) {
    try { uzly.push(...[JSON.parse(t)].flat()); } catch (e) { console.log(`${key}: синтаксис JSON-LD: ${e.message}`); oshibok++; }
  }
  const shablon = !/<meta[^>]*name=["']?robots["']?[^>]*noindex/i.test(h);
  const kartiny = uzly.filter((u) => tipy(u).includes('VisualArtwork'));
  const glavnaya = kartiny.find((u) => /#kartina$/.test(u['@id'] ?? ''));
  const galereya = kartiny.filter((u) => /#proizvedenie-\d+$/.test(u['@id'] ?? ''));
  const bedy = [];
  if (!glavnaya) bedy.push('нет картины дня #kartina');
  const nado = (u, polya, kto) => {
    for (const k of polya) if (!est(u[k])) bedy.push(`${kto}: нет ${k}`);
    if (u['@context'] && u['@context'] !== 'https://schema.org') bedy.push(`${kto}: @context не https://schema.org`);
    if (est(u.creator) && imena(u.creator).some((n) => !n)) bedy.push(`${kto}: creator без name`);
  };
  if (glavnaya) nado(glavnaya, ['name', 'creator', 'artform', 'url', 'inLanguage', ...(shablon ? ['image'] : [])], 'картина дня');
  galereya.forEach((u, n) => nado(u, ['name', 'creator', 'image'], `галерея ${n + 1}`));
  oshibok += bedy.length;
  console.log(`${key} (${shablon ? 'шаблон' : 'черновик, noindex'}): VisualArtwork ${kartiny.length}, из них галерея ${galereya.length}${bedy.length ? ' — ОШИБКИ' : ' — в порядке'}`);
  for (const b of bedy) console.log(`  ✗ ${b}`);
  if (glavnaya) {
    const c = [glavnaya.creator].flat()[0];
    console.log(`  «${glavnaya.name}» | ${imena(glavnaya.creator).join(', ')}${c?.birthDate ? ` ${c.birthDate}–${c.deathDate ?? ''}` : ''}`
      + ` | ${glavnaya.dateCreated ?? 'год —'} | ${glavnaya.artMedium ?? 'техника —'}`
      + ` | ${glavnaya.height ? `${glavnaya.height.value}×${glavnaya.width.value} см` : 'размер —'} | ${glavnaya.holdingArchive?.name ?? 'музей —'}`);
  }
}
console.log(oshibok ? `Ошибок: ${oshibok}` : 'Ошибок нет');
process.exit(oshibok ? 1 : 0);
