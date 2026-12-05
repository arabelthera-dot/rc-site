import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { brakYazyka } from '../../src/lib/yazyk-perevoda.mjs';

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
function dniDlyaProverki() {
  if (process.env.SMOKE_DNI) return process.env.SMOKE_DNI.split(',').map((s) => s.trim()).filter((d) => d.startsWith(`${MUZEI}/`));
  const sh = path.join(KOREN, 'src/content/dni-shablon', MUZEI);
  return fs.readdirSync(sh).filter((f) => /^\d\d-\d\d\.ya?ml$/.test(f) && /^adres: den$/m.test(fs.readFileSync(path.join(sh, f), 'utf8')))
    .map((f) => `${MUZEI}/${f.slice(0, 5)}`).sort();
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
      await expect(g, 'нет галереи художника #galereya').toHaveCount(1);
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
