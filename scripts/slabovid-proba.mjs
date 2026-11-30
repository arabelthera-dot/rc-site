#!/usr/bin/env node
// Проба версии для слабовидящих (Д7, Б11, п.17 перечня искусства 29.11) на любых страницах дня — машиной, без рук.
// Для каждого адреса: ширина ПК 1280 и телефон 390 × цвета w/b/g × интервал 1/3 — включает режим (?slabovid=1 и
// localStorage), меряет axe-core «color-contrast», вылезание за край по ширине, наличие кнопки и панели (размер,
// цвет, интервал). --svoi подменяет public/assets/rc-slabovid*.css и src/lib/slabovid.mjs (через страницу) файлами
// этой копии — так правку видно на живом дне до слияния. --snimki <папка> — снимки ПК и телефона.
// Образец: WCAG 2.1 SC 1.4.12 Text Spacing (https://www.w3.org/WAI/WCAG21/Understanding/text-spacing.html),
// axe-core (https://github.com/dequelabs/axe-core), Playwright page.route (https://playwright.dev/docs/network).
// Запуск: node scripts/slabovid-proba.mjs [--svoi] [--snimki dir] <адрес или iskusstvo/01-01> …
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const SAYT = 'https://russian-civilization.ru';
const args = process.argv.slice(2);
const svoi = args.includes('--svoi');
const si = args.indexOf('--snimki');
const snimki = si >= 0 ? args[si + 1] : null;
const adresa = args.filter((a, i) => !a.startsWith('--') && (si < 0 || i !== si + 1))
  .map((a) => (/^https?:/.test(a) ? a : `${SAYT}/muzei/${a.replace(/\/(\d\d-\d\d)$/, '/den/$1')}/`));
if (!adresa.length) { console.error('нет адресов: node scripts/slabovid-proba.mjs iskusstvo/01-01'); process.exit(2); }

const axeSrc = fs.readFileSync(path.resolve('node_modules/axe-core/axe.min.js'), 'utf8');
const CSS = ['rc-slabovid.css', 'rc-slabovid-knopka.css'];
const { slabovidHeadJs, slabovidButtonHtml, slabovidPanelHtml } = svoi ? await import(path.resolve('src/lib/slabovid.mjs')) : {};

const browser = await chromium.launch();
let plohih = 0;
for (const url of adresa) {
  for (const [shirina, vysota, imya] of [[1280, 900, 'pk'], [390, 844, 'telefon']]) {
    for (const [cvet, interval] of (process.env.SV_CVETA ?? 'w1,w3,b1,g1').split(',').map((x) => [x[0], x[1]])) {
      const ctx = await browser.newContext({ viewport: { width: shirina, height: vysota }, deviceScaleFactor: 1 });
      await ctx.addInitScript(([c, i]) => { try { localStorage.setItem('rc-sv-color', c); localStorage.setItem('rc-sv-space', i); } catch (e) {} }, [cvet, interval]);
      const page = await ctx.newPage();
      if (svoi) {
        for (const f of CSS) await page.route(`**/assets/${f}*`, (r) => r.fulfill({ contentType: 'text/css', body: fs.readFileSync(`public/assets/${f}`, 'utf8') }));
        // разметку кнопки, панели и скрипт <head> берём из этой копии: старые на живой странице заменяются целиком
        await page.route(url.replace(/\/?$/, '/') + '*', async (r) => {
          const res = await r.fetch();
          let html = await res.text();
          html = html.replace(/<script>try\{var h=document\.documentElement,q=\/\[\?&\]slabovid[\s\S]*?catch\(e\)\{\}<\/script>/, `<script>${slabovidHeadJs('/')}</script>`)
            .replace(/<button type="button" id="rc-slabovid-btn"[\s\S]*?<div id="rc-sv-panel"[\s\S]*?<\/div><script>[\s\S]*?<\/script>/, slabovidButtonHtml());
          await r.fulfill({ response: res, body: html, headers: { ...res.headers(), 'content-type': 'text/html; charset=utf-8' } });
        });
      }
      await page.goto(url + (url.includes('?') ? '&' : '?') + 'slabovid=1', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(500);
      const sost = await page.evaluate(() => {
        const h = document.documentElement;
        const p = document.getElementById('rc-sv-panel');
        return {
          rezhim: h.classList.contains('rc-slabovid'),
          knopka: !!document.getElementById('rc-slabovid-btn'),
          panel: p ? [...new Set([...p.querySelectorAll('button')].map((b) => b.dataset.a))].join(',') : '',
          interval: h.getAttribute('data-rc-sv-space') || '',
          vylez: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
          lsp: getComputedStyle(document.querySelector('main p, p') || document.body).letterSpacing,
        };
      });
      await page.addScriptTag({ content: axeSrc });
      const axe = await page.evaluate(async () => {
        const r = await window.axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } });
        return r.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(' ')} ${n.any[0]?.data?.fgColor ?? ''}/${n.any[0]?.data?.bgColor ?? ''}`)).slice(0, 8);
      });
      const brak = [];
      if (!sost.rezhim) brak.push('режим не включился');
      if (!sost.knopka) brak.push('нет кнопки');
      if (svoi && !/data-rc-sv-space/.test(sost.panel)) brak.push('в панели нет интервала');
      if (sost.vylez > 4) brak.push(`вылезает за край на ${sost.vylez}px`);
      if (axe.length) brak.push(`контраст: ${axe.length} (${axe.slice(0, process.env.SV_VSE ? 8 : 3).join(' | ')})`);
      plohih += brak.length ? 1 : 0;
      console.log(`${brak.length ? 'брак' : 'ок  '} ${url} ${imya} цвет=${cvet} интервал=${interval} [${sost.panel}] буквы=${sost.lsp}${brak.length ? ' — ' + brak.join('; ') : ''}`);
      if (snimki && interval === '1' && cvet === 'w') {
        fs.mkdirSync(snimki, { recursive: true });
        const k = url.match(/(\d\d-\d\d)/)?.[1] ?? 'stranica';
        await page.screenshot({ path: `${snimki}/${k}-${imya}${svoi ? '-novoe' : ''}.png`, fullPage: false });
      }
      if (snimki && interval === '3' && cvet === 'w' && svoi) {
        const k = url.match(/(\d\d-\d\d)/)?.[1] ?? 'stranica';
        await page.screenshot({ path: `${snimki}/${k}-${imya}-interval3.png`, fullPage: false });
      }
      await ctx.close();
    }
  }
}
await browser.close();
console.log(plohih ? `slabovid-proba: брак в ${plohih} прогонах` : 'slabovid-proba: всё зелёное');
process.exit(plohih ? 1 : 0);
