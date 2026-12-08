// Шапка музея на старых страницах дней (src/data/full-pages, Р1078, r1146-p35): под полосой — название музея ровно
// title_ru и под ним слоган (slogan_ru, нет — promise_ru), как в шапке шаблона дня (DenIzobreteniya.astro: b3/b4).
// Старые шапки не видны на телефоне: header.top прячет правило полосы (rc-sitebar.css), .museum-head — museum-den.css
// (max-width:700px), у архитектуры, побед и литературы блока музея нет вовсе. Своя видимая шапка уже есть
// (museum-label = title_ru, карикатура) — страница не меняется.
import fs from 'node:fs';
import { MUSEUMS } from './imya-muzeya.mjs';

const DEVIZY = Object.fromEntries(JSON.parse(fs.readFileSync('src/data/museums.json', 'utf8')).museums
  .map((m) => [m.slug, m.slogan_ru || m.promise_ru || '']));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const SHAPKA_CSS = '.rc-muzej-shapka{max-width:1100px;margin:0 auto;padding:12px 16px 6px}'
  + '.rc-muzej-imya{font:700 var(--razmer-clamp-20px-2-6vw-28px,1.25rem)/1.2 var(--serif,Georgia,serif)}'
  + '.rc-muzej-slogan{font:italic 500 1rem/1.4 var(--serif,Georgia,serif);opacity:.85;margin-top:4px}'
  + 'body:has(>.rc-muzej-shapka) .museum-head{display:none!important}';

export function estShapka(html, slug) {
  const t = esc(MUSEUMS[slug] ?? '');
  return /class="rc-muzej-shapka"/.test(html) || (!!t && html.includes(`class="museum-label">${t}<`));
}

export function shapkaMuzeyaHtml(slug) {
  const t = MUSEUMS[slug], d = DEVIZY[slug];
  if (!t || !d) return '';
  return `<div class="rc-muzej-shapka"><div class="rc-muzej-imya">${esc(t)}</div><div class="rc-muzej-slogan">${esc(d)}</div></div>`;
}
