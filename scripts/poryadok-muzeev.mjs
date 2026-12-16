#!/usr/bin/env node
// Пункт 98 (Р1180–Р1182): на живой главной и /muzei/ — ровно видимые музеи из museums.json,
// в утверждённом порядке и с полными названиями. Запускается в zhivoy.yml после забора сборки сервером.
// Повторить вручную: node scripts/poryadok-muzeev.mjs; самопроверка разбора: node scripts/poryadok-muzeev.mjs --proba
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SAYT = (process.env.RC_SAYT || 'https://russian-civilization.ru').replace(/\/$/, '');
const UA = 'RussianCivilization/1.0 (+https://russian-civilization.ru)';
const args = process.argv.slice(2);

export function vidimyeMuzei(katalog) {
  const spisok = (Array.isArray(katalog) ? katalog : katalog.museums)
    .filter((m) => !m.merged_into)
    .sort((a, b) => a.number - b.number);
  assert.deepEqual(spisok.map((m) => m.number), spisok.map((_, i) => i + 1), 'номера видимых музеев не идут подряд с 1');
  // Слова Сергея: 1–3 закреплены (Р1180), победы — 4-е (Р1181), объединённый юмор — 9-е (Р1182).
  for (const [n, slug] of [[1, 'izobreteniya'], [2, 'ne-sdayutsya'], [3, 'iskusstvo'], [4, 'kalendar-pobed'], [9, 'yumor']])
    assert.equal(spisok[n - 1]?.slug, slug, `место ${n}: нужен ${slug}`);
  return spisok.map((m) => ({ number: m.number, title: m.title_ru }));
}

function tekst(s) {
  return s.replace(/<[^>]*>/g, '').replace(/&(#x[\da-f]+|#\d+|nbsp|amp|quot|apos|lt|gt|laquo|raquo|ndash|mdash|hellip);/gi,
    (_, e) => {
      const n = e.toLowerCase();
      if (n.startsWith('#x')) return String.fromCodePoint(parseInt(n.slice(2), 16));
      if (n.startsWith('#')) return String.fromCodePoint(parseInt(n.slice(1), 10));
      return { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…' }[n];
    }).replace(/\s+/g, ' ').trim();
}

export function razobratVitrину(html) {
  const sekciya = /<section\b(?=[^>]*\bclass=["'][^"']*\bp-vitrina\b[^"']*["'])[^>]*>([\s\S]*?)<\/section>/i.exec(html);
  if (!sekciya) throw new Error('не найдена section.p-vitrina');
  const kartochki = [...sekciya[1].matchAll(/<li\b(?=[^>]*\bclass=["'][^"']*\bp-card\b[^"']*["'])[^>]*>([\s\S]*?)<\/li>/gi)];
  if (!kartochki.length) throw new Error('section.p-vitrina: нет li.p-card');
  return kartochki.map((m, i) => {
    const kartochka = m[1];
    const nomer = /<span\b(?=[^>]*\bclass=["'][^"']*\bp-no\b[^"']*["'])[^>]*>([\s\S]*?)<\/span>/i.exec(kartochka);
    const zagolovok = /<h3\b[^>]*>([\s\S]*?)<\/h3>/i.exec(kartochka);
    if (!nomer || !zagolovok) throw new Error(`карточка ${i + 1}: нет span.p-no или h3`);
    const number = Number(tekst(nomer[1]).replace(/^№\s*/, ''));
    if (!Number.isInteger(number)) throw new Error(`карточка ${i + 1}: нечисловой номер`);
    return { number, title: tekst(zagolovok[1]) };
  });
}

export function rashozhdeniya(fakt, nado) {
  const out = [];
  if (fakt.length !== nado.length) out.push(`карточек ${fakt.length}, нужно ${nado.length}`);
  for (let i = 0; i < Math.max(fakt.length, nado.length); i++) {
    const f = fakt[i], n = nado[i];
    if (!f || !n) continue;
    if (f.number !== n.number) out.push(`позиция ${i + 1}: номер ${f.number}, нужен ${n.number}`);
    if (f.title !== n.title) out.push(`№${n.number}: «${f.title}», нужно «${n.title}»`);
  }
  return out;
}

const katalog = JSON.parse(fs.readFileSync(new URL('../src/data/museums.json', import.meta.url), 'utf8'));
const nado = vidimyeMuzei(katalog);

if (args.includes('--proba')) {
  const html = `<section class="p-vitrina"><ul>${nado.map((m) =>
    `<li class="p-card is-type"><span class="p-no">№&nbsp;${m.number}</span><h3>${m.title.replaceAll('&', '&amp;')}</h3></li>`).join('')}</ul></section>`;
  assert.deepEqual(razobratVitrину(html), nado);
  assert.equal(rashozhdeniya(razobratVitrину(html), nado).length, 0);
  const obratno = razobratVitrину(html).reverse();
  assert.ok(rashozhdeniya(obratno, nado).length > 0, 'обратный порядок не пойман');
  assert.ok(rashozhdeniya(razobratVitrину(html).slice(1), nado).length > 0, 'пропуск карточки не пойман');
  assert.throws(() => razobratVitrину('<section class="p-vitrina"></section>'), /span\.p-no|section\.p-vitrina/);
  console.log(`poryadok-muzeev --proba: ${nado.length} карточек разобраны; обратный порядок, пропуск и битая витрина пойманы`);
  process.exit(0);
}

let oshibok = 0;
await Promise.all(['/', '/muzei/'].map(async (put) => {
  const adres = SAYT + put;
  try {
    const r = await fetch(adres, { headers: { 'user-agent': UA, 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const fakt = razobratVitrину(await r.text());
    const ne = rashozhdeniya(fakt, nado);
    if (ne.length) {
      oshibok += ne.length;
      console.error(`::error title=Порядок музеев на ${put}::${ne.join('; ')}`);
      return;
    }
    console.log(`${adres} — HTTP ${r.status}, ${fakt.length}/${nado.length} карточек: номера, порядок и полные названия совпали`);
  } catch (e) {
    oshibok++;
    console.error(`::error title=Проверка порядка музеев на ${put}::${e.message}`);
  }
}));
if (oshibok) process.exitCode = 1;
