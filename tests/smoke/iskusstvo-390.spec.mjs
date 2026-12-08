import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { brakYazyka } from '../../src/lib/yazyk-perevoda.mjs';
import { skryt } from '../../src/lib/vyhod.mjs';

// День Музея русского искусства на телефоне 390 px (Р1027): машина открывает живую страницу дня в браузере шириной
// 390×844 (образец — https://playwright.dev/docs/emulation#viewport) и по каждому дню проверяет шесть пунктов:
// шапка — видно «Русская цивилизация»; #rc-naverh — кнопка «наверх»; меню ≡ — открывается и ведёт на главную,
// в календарь музея, к музеям и в поиск; флаги — ровно языки с _gotovo в src/data/perevod/*/iskusstvo-ММ-ДД.json
// (и русский), каждая ссылка 200 и с оформлением (все <link rel=stylesheet> 200, text/css); галерея — #galereya
// идёт лентой (прокрутка вбок) и в ней не меньше 8 картин (тот же порог — замок сборки в src/lib/dni-iskusstvo.mjs);
// полосы — на снимке всей страницы нет светлых полос (строки, где ≥ 90% точек rgb > 220, подряд не выше 40 px).
// Окружение: SMOKE_DNI — «iskusstvo/ММ-ДД,…» вместо всех карточек с «adres: den»; SMOKE_KRASNOE — папка, куда
// пишется красное «день · пункт» строкой на файл (для тревоги в Телеграм, deploy.yml задача zhivoy);
// SMOKE_SLOMAT=1 — каждый пункт заведомо ломается (проба: все пункты обязаны покраснеть).
const KOREN = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const MUZEI = 'iskusstvo';
const GALEREYA_MIN = 8;
const SLOMAT = process.env.SMOKE_SLOMAT === '1';
const KRASNOE = process.env.SMOKE_KRASNOE ? path.resolve(process.env.SMOKE_KRASNOE) : null;

const stranica = (d) => `/muzei/${MUZEI}/den/${d.split('/')[1]}/`;
// Скрытый до «да» Сергея день (skryt_do_da, src/lib/vyhod.mjs) живая сборка не выпускает — на его адресе «День готовится»;
// проверка его пропускает тем же skryt(), что и сборка (r1136: 01-27 краснел «нет #galereya»).
const vyshelZhivoy = (d) => !skryt({ muzei: MUZEI, key: d.split('/')[1] }, KOREN);
function dniDlyaProverki() {
  if (process.env.SMOKE_DNI) return process.env.SMOKE_DNI.split(',').map((s) => s.trim()).filter((d) => d.startsWith(`${MUZEI}/`)).filter(vyshelZhivoy);
  const sh = path.join(KOREN, 'src/content/dni-shablon', MUZEI);
  return fs.readdirSync(sh).filter((f) => /^\d\d-\d\d\.ya?ml$/.test(f) && /^adres: den$/m.test(fs.readFileSync(path.join(sh, f), 'utf8')))
    .map((f) => `${MUZEI}/${f.slice(0, 5)}`).filter(vyshelZhivoy).sort();
}
// Языки дня — как src/lib/gotovnost-perevoda.mjs (там import.meta.glob, вне Vite не грузится): ключи _gotovo из всех
// src/data/perevod/<код>/iskusstvo-ММ-ДД.json, кроме языков с title, h1 или description не на своём языке (Р1032 мера 6);
// русский — всегда; кроме русского нет ни одного — флагов нет вовсе.
function yazykiDnya(d) {
  const p = path.join(KOREN, 'src/data/perevod'), imya = `${MUZEI}-${d.split('/')[1]}.json`, est = new Set();
  for (const y of fs.readdirSync(p)) {
    const f = path.join(p, y, imya);
    if (fs.existsSync(f)) for (const k of Object.keys(JSON.parse(fs.readFileSync(f, 'utf8'))._gotovo ?? {})) {
      if (!brakYazyka(MUZEI, d.split('/')[1], k, KOREN).length) est.add(k);
    }
  }
  return est.size ? [...est, 'ru'].sort() : [];
}
const MENYU = (base) => [`${base}`, `${base}muzei/${MUZEI}/calendar/`, `${base}muzei/`, `${base}poisk/`];
const putIz = (href, sayt) => new URL(href, sayt).pathname;

const DNI = dniDlyaProverki();
const NAZVANIE = {}; // день → заголовок живой страницы, для строки тревоги
test('есть дни искусства для проверки 390', () => { expect(DNI.length, `ни одного дня ${MUZEI} на адресе den`).toBeGreaterThan(0); });

// Красное — в папку SMOKE_KRASNOE: упал — файл «день «заголовок» · пункт», прошёл (в том числе на повторе) — файла нет.
test.afterEach(async ({}, info) => {
  if (!KRASNOE || !info.title.includes(' · ')) return;
  const f = path.join(KRASNOE, info.title.replace(/[^0-9a-zа-я-]+/gi, '_') + '.txt');
  if (info.status !== info.expectedStatus) {
    fs.mkdirSync(KRASNOE, { recursive: true });
    const [d, punkt] = info.title.split(' · ');
    fs.writeFileSync(f, `${d}${NAZVANIE[d] ? ` «${NAZVANIE[d]}»` : ''} · ${punkt}: ${(info.error?.message ?? '').replace(/\u001b\[[0-9;]*m/g, '').split('\n')[0].slice(0, 200)}\n`);
  } else fs.rmSync(f, { force: true });
});

for (const d of DNI) {
  test.describe(`${d} на 390 px`, () => {
    let page;
    test.beforeAll(async ({ browser, baseURL }) => {
      page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const otvet = await page.goto(stranica(d), { waitUntil: 'load', timeout: 60_000 });
      NAZVANIE[d] = (await page.title()).split(/\s+[—|–]\s+/)[0];
      expect(otvet?.status(), `код ответа ${stranica(d)}`).toBe(200);
      if (SLOMAT) {
        // Проба: ломается то, что проверяет каждый пункт, — шапка, кнопка «наверх», меню, галерея, белая полоса 20 px.
        await page.evaluate(() => {
          document.querySelectorAll('nav.rc-sitebar').forEach((n) => n.remove());
          document.getElementById('rc-naverh')?.remove();
          document.querySelectorAll('#galereya img').forEach((i, k) => { if (k) i.remove(); });
          const p = document.createElement('div');
          p.style.cssText = 'width:100%;height:20px;background:#fff;margin:0;padding:0';
          document.body.prepend(p);
        });
      }
    });
    test.afterAll(async () => { await page?.close(); });

    test(`${d} · шапка «Русская цивилизация»`, async () => {
      const ssylka = page.locator('nav.rc-sitebar').getByText('Русская цивилизация', { exact: true });
      await expect(ssylka.first(), 'в шапке на 390 px не видно «Русская цивилизация»').toBeVisible({ timeout: 5_000 });
    });

    test(`${d} · кнопка #rc-naverh`, async () => {
      await expect(page.locator('#rc-naverh'), 'на странице нет #rc-naverh').toHaveCount(1);
    });

    test(`${d} · флаги языков`, async ({ request, baseURL }) => {
      test.setTimeout(180_000);
      const nado = SLOMAT ? [...yazykiDnya(d), 'xx'].sort() : yazykiDnya(d);
      const flagi = await page.locator('nav.rc-yazyki a[hreflang]').evaluateAll((a) => a.map((x) => ({ yaz: x.hreflang, href: x.getAttribute('href') })));
      expect.soft(flagi.map((f) => f.yaz).sort(), `флаги ≠ языкам с _gotovo в src/data/perevod/*/${MUZEI}-${d.split('/')[1]}.json`).toEqual(nado);
      const css = new Map(), bez = [];
      for (const f of flagi) {
        const otvet = await request.get(f.href, { timeout: 40_000 });
        if (otvet.status() !== 200) { bez.push(`${f.yaz} ${f.href}: ${otvet.status()}`); continue; }
        const html = await otvet.text();
        const stili = [...html.matchAll(/<link\b[^>]*rel=["']?stylesheet[^>]*>/gi)].map((m) => m[0].match(/href=["']?([^"'\s>]+)/)?.[1]).filter(Boolean);
        if (SLOMAT) stili.push('/assets/slomano-proba.css');
        for (const s of stili) {
          const u = new URL(s, new URL(f.href, baseURL)).href;
          if (!css.has(u)) { const h = await request.get(u, { timeout: 40_000 }); css.set(u, h.status() === 200 && (h.headers()['content-type'] ?? '').includes('text/css') ? 'ok' : `${h.status()} ${h.headers()['content-type'] ?? ''}`); }
          if (css.get(u) !== 'ok') bez.push(`${f.yaz} ${f.href}: стиль ${u} — ${css.get(u)}`);
        }
      }
      expect(bez, 'ссылки-флаги без 200 или без оформления').toEqual([]);
    });

    test(`${d} · галерея художника лентой, не меньше ${GALEREYA_MIN}`, async () => {
      const g = page.locator('#galereya');
      await expect(g, `#galereya на странице не ровно одна: ${await g.count()} (0 — нет галереи, 2+ — блок выведен дважды)`).toHaveCount(1);
      const lenta = await g.locator('.gal-row').first().evaluate((el) => {
        const s = getComputedStyle(el);
        return { flex: s.display.includes('flex') || s.display.includes('grid'), vbok: /auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth };
      }).catch(() => null);
      expect(lenta, '#galereya без ленты .gal-row').toBeTruthy();
      expect(lenta.flex && lenta.vbok, '#galereya не лента: картины не прокручиваются вбок').toBe(true);
      expect(await g.locator('img').count(), `в галерее художника меньше ${GALEREYA_MIN} картин`).toBeGreaterThanOrEqual(GALEREYA_MIN);
    });

    test(`${d} · нет светлых полос`, async ({ browser }) => {
      test.setTimeout(120_000);
      const snimok = await page.screenshot({ fullPage: true, animations: 'disabled', timeout: 60_000 });
      // Разбор снимка — в браузере (canvas), без сторонних пакетов: доля светлых точек (r, g, b > 220) по строкам.
      const holst = await browser.newPage();
      const doli = await holst.evaluate(async (b64) => {
        const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
        const out = [];
        for (let y0 = 0; y0 < c.height; y0 += 2000) {
          const h = Math.min(2000, c.height - y0), px = x.getImageData(0, y0, c.width, h).data;
          for (let y = 0; y < h; y++) {
            let n = 0;
            for (let i = y * c.width * 4, k = i + c.width * 4; i < k; i += 4) if (px[i] > 220 && px[i + 1] > 220 && px[i + 2] > 220) n++;
            out.push(n / c.width);
          }
        }
        return out;
      }, snimok.toString('base64'));
      await holst.close();
      const polosy = [];
      for (let y = 0; y < doli.length; y++) {
        if (doli[y] < 0.9) continue;
        let k = y; while (k + 1 < doli.length && doli[k + 1] >= 0.9) k++;
        if (k - y + 1 <= 40) polosy.push(`y=${y}…${k} (${k - y + 1} px)`);
        y = k;
      }
      expect(polosy, 'светлые полосы во всю ширину (rgb > 220, высота ≤ 40 px)').toEqual([]);
    });

    test(`${d} · меню ≡`, async ({ request, baseURL }) => {
      const knopka = page.locator('nav.rc-sitebar summary, nav.rc-sitebar button').filter({ hasText: '≡' }).first();
      await expect(knopka, 'в шапке нет кнопки меню ≡').toBeVisible({ timeout: 5_000 });
      await knopka.click();
      const ssylki = page.locator('nav.rc-sitebar .rc-sb-spisok a, nav.rc-sitebar [role="menu"] a');
      await expect(ssylki.first(), 'меню ≡ не открылось').toBeVisible({ timeout: 5_000 });
      const est = (await ssylki.evaluateAll((a) => a.filter((x) => x.offsetParent).map((x) => x.getAttribute('href')))).map((h) => putIz(h, baseURL));
      for (const p of MENYU('/')) {
        expect(est, `в меню ≡ нет ссылки ${p}`).toContain(p);
        expect((await request.get(p, { timeout: 40_000 })).status(), `${p} из меню — код`).toBe(200);
      }
    });
  });
}

// Шапка на всех страницах (О7, Р1070; все музеи — Р1078): тот же браузер 390×844 проходит по образцу каждого вида страниц
// из живой карты сайта (sitemap-volna-*.xml): главная, «Музеи», страница каждого музея, его календарь, таблица, словарь
// по разделам, темы, «Сегодня», служебные — и по DNEY_NA_MUZEY дня каждого музея с днями (первый, средний, последний
// из январских в карте — январь в работе, Р553; январских меньше — из всех). На каждой три пункта: видно «Русская цивилизация»; меню разделов (у главной — nav.p-menu, у прочих — ≡
// в nav.rc-sitebar, ведёт на главную и к музеям); «↑ Наверх» (#rc-naverh) есть и видна после прокрутки вниз длинной
// страницы (выше двух экранов). Музей — отдельный тест: красное в тревоге видно по музею, тайм-аут на музей свой.
// SMOKE_STRANICY — «/путь/,…» вместо выборки по карте (одним тестом).
// Музеи POLNO (п.35, Р1024, Р1136; искусство — Р1137) — не 3 дня, а все январские дни из карты, и у каждого дня ещё одна языковая версия
// из его <link hreflang> (язык по кругу со сдвигом на день года — за неделю обходятся все языки); у перевода имя проекта
// на языке страницы — проверяется видимость .rc-sb-home с текстом. SMOKE_POLNO — «музей,…» вместо списка.
const KARTA = ['sitemap-volna-1.xml', 'sitemap-volna-2.xml'];
const DNEY_NA_MUZEY = 3;
const POLNO = (process.env.SMOKE_POLNO ?? 'izobreteniya,iskusstvo').split(',').map((s) => s.trim()).filter(Boolean);
const PEREVOD = /^\/[a-z]{2,3}(?:-[A-Za-z]+)?\/muzei\//;
const MUZEEV_S_DNYAMI_MIN = 12;
const DEN = /^\/muzei\/([^/]+)\/den\/[^/]+\/$/;
function vid(p) {
  const s = p.split('/').filter(Boolean);
  if (s[0] === 'muzei' && s.length >= 3) return s.slice(0, 3).join('/');
  if (s[0] === 'muzei' && s.length === 2) return p;
  return s.length >= 2 ? s.slice(0, -1).join('/') : s.join('/');
}
// Выборка из карты: { prochie: [образец каждого вида, кроме дней], dni: { музей: [дни] } }.
async function vyborka(sayt) {
  if (process.env.SMOKE_STRANICY) return { prochie: process.env.SMOKE_STRANICY.split(',').map((s) => s.trim()).filter(Boolean), dni: {} };
  const vse = [];
  for (const f of KARTA) {
    const otvet = await fetch(new URL(f, sayt));
    if (otvet.ok) vse.push(...((await otvet.text()).match(/<loc>[^<]*/g) ?? []).map((s) => new URL(s.slice(5)).pathname));
  }
  const po = new Map(), dni = {};
  for (const p of vse) {
    const m = p.match(DEN);
    if (m) (dni[m[1]] ??= []).push(p);
    else if (!po.has(vid(p))) po.set(vid(p), p);
  }
  for (const [muzei, spisok] of Object.entries(dni)) {
    const vse = [...new Set(spisok)].sort(), yanvar = vse.filter((p) => p.includes('/den/01-'));
    const s = yanvar.length >= DNEY_NA_MUZEY ? yanvar : vse;
    dni[muzei] = POLNO.includes(muzei) ? s : [...new Set([s[0], s[Math.floor(s.length / 2)], s[s.length - 1]])].slice(0, DNEY_NA_MUZEY);
  }
  return { prochie: [...po.values()], dni };
}
async function shapka(page, p, baseURL) {
  const otvet = await page.goto(p, { waitUntil: 'load', timeout: 60_000 });
  expect.soft(otvet?.status(), `${p} · код ответа`).toBe(200);
  if (SLOMAT) await page.evaluate(() => {
    document.querySelectorAll('nav.rc-sitebar, nav.p-menu, #rc-naverh, [data-rc-naverh]').forEach((n) => n.remove());
  });
  const glavnaya = p === '/';
  const imya = PEREVOD.test(p) ? page.locator('nav.rc-sitebar .rc-sb-home').filter({ hasText: /\S/ }).first()
    : (glavnaya ? page.locator('body') : page.locator('nav.rc-sitebar')).getByText('Русская цивилизация', { exact: true }).first();
  await expect.soft(imya, `${p} · не видно «Русская цивилизация»`).toBeVisible({ timeout: 5_000 });
  let ssylki;
  if (glavnaya) {
    ssylki = page.locator('nav.p-menu a');
    await expect.soft(ssylki.first(), `${p} · нет меню разделов nav.p-menu`).toBeVisible({ timeout: 5_000 });
  } else {
    const knopka = page.locator('nav.rc-sitebar summary, nav.rc-sitebar button').filter({ hasText: '≡' }).first();
    await expect.soft(knopka, `${p} · в шапке нет меню ≡`).toBeVisible({ timeout: 5_000 });
    if (await knopka.isVisible()) await knopka.click();
    ssylki = page.locator('nav.rc-sitebar .rc-sb-spisok a');
    await expect.soft(ssylki.first(), `${p} · меню ≡ не открылось`).toBeVisible({ timeout: 5_000 });
  }
  const est = (await ssylki.evaluateAll((a) => a.filter((x) => x.offsetParent).map((x) => x.getAttribute('href')))).map((h) => putIz(h, baseURL));
  for (const nado of glavnaya ? ['/muzei/'] : ['/', '/muzei/']) expect.soft(est, `${p} · в меню нет ссылки ${nado}`).toContain(nado);
  // шире экрана — телефон сжимает страницу, «Наверх» и меню уезжают за край (Р1024, 06.12: календарь искусства 486 px)
  const shirina = await page.evaluate(() => document.documentElement.scrollWidth);
  expect.soft(shirina, `${p} · страница шире экрана 390 px`).toBeLessThanOrEqual(391);
  await expect.soft(page.locator('#rc-naverh'), `${p} · нет кнопки «Наверх» #rc-naverh`).toHaveCount(1);
  const dlinnaya = await page.evaluate(() => document.documentElement.scrollHeight > 2 * innerHeight);
  if (dlinnaya && await page.locator('#rc-naverh').count()) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.soft(page.locator('#rc-naverh'), `${p} · «Наверх» не видна после прокрутки вниз`).toBeVisible({ timeout: 5_000 });
  }
}
const telefon = (browser, baseURL) => browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });

// Список музеев с днями нужен до объявления тестов: карта читается один раз при загрузке файла (верхний await в ESM).
const SAYT = process.env.SMOKE_URL || 'https://russian-civilization.ru';
const VYBORKA = await vyborka(SAYT).catch((e) => ({ prochie: [], dni: {}, oshibka: String(e) }));

test.describe('шапка на всех видах страниц, 390 px', () => {
  test('все виды страниц · имя, меню и «Наверх»', async ({ browser, baseURL }) => {
    test.setTimeout(600_000);
    expect(VYBORKA.oshibka, `карта сайта не прочиталась`).toBeUndefined();
    if (!process.env.SMOKE_STRANICY) {
      expect(VYBORKA.prochie.length, `в ${KARTA.join(', ')} нет адресов`).toBeGreaterThan(10);
      expect(Object.keys(VYBORKA.dni).length, `музеев с днями в карте меньше ${MUZEEV_S_DNYAMI_MIN}`).toBeGreaterThanOrEqual(MUZEEV_S_DNYAMI_MIN);
    }
    const page = await telefon(browser, baseURL);
    for (const p of VYBORKA.prochie) await shapka(page, p, baseURL);
    await page.close();
  });
  for (const [muzei, dni] of Object.entries(VYBORKA.dni)) {
    test(`${muzei} · имя, меню и «Наверх» в днях ${POLNO.includes(muzei) ? `января (${dni.length}) и их переводах` : dni.map((p) => p.split('/')[4]).join(', ')}`, async ({ browser, baseURL }) => {
      const polno = POLNO.includes(muzei);
      test.setTimeout(polno ? 60_000 + dni.length * 25_000 : 240_000);
      const page = await telefon(browser, baseURL), sdvig = Math.floor(Date.now() / 864e5);
      for (const [i, p] of dni.entries()) {
        await shapka(page, p, baseURL);
        if (!polno) continue;
        const yazyki = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((l) => l
          .filter((x) => !['ru', 'x-default'].includes(x.hreflang)).map((x) => new URL(x.href).pathname));
        if (yazyki.length) await shapka(page, yazyki[(i + sdvig) % yazyki.length], baseURL);
      }
      await page.close();
    });
  }
});
