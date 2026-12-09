// Р1179: музей без своего кода собирается общим шаблоном дня src/layouts/DenObshchiy.astro.
// Фиктивный музей probnyy из одного дня: карточка — день «Искусства» 01-10 без музейных полей,
// схема — общая (skhemaDnya), страница — Astro Container API (docs.astro.build/en/reference/container-reference/).
// Проверка: шапка «Русская цивилизация», меню, «↑ Наверх» (полоса сборки), версия шаблона probnyy@.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import yaml from 'js-yaml';
import { getViteConfig } from 'astro/config';
import { createServer } from 'vite';

const MUZEJNOE = ['adres', 'oblozhka', 'zum', 'pazl', 'stavka', 'poryadok', 'kompoziciya', 'sravnenie', 'video', 'audioguide', 'fakty'];

test('фиктивный музей из одного дня собирается общим шаблоном', { timeout: 240_000 }, async () => {
  const cfg = await getViteConfig({ server: { middlewareMode: true }, logLevel: 'error' }, { integrations: [] })({ command: 'serve', mode: 'test' });
  const vite = await createServer({ ...cfg, configFile: false });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'probnyy-'));
  try {
    const { proveritKartochku } = await vite.ssrLoadModule('/src/lib/den-obshchee.mjs');
    const { skhemaDnya, SKHEMY } = await vite.ssrLoadModule('/src/lib/dni-shablon.mjs');
    assert.equal(SKHEMY.probnyy, undefined, 'у фиктивного музея не должно быть своей схемы');
    const k = { ...yaml.load(fs.readFileSync('src/content/dni-shablon/iskusstvo/01-10.yaml', 'utf8')), muzei: 'probnyy', status: 'zagotovka' };
    for (const p of MUZEJNOE) delete k[p];
    const f = path.join(dir, '01-10.yaml');
    fs.writeFileSync(f, yaml.dump(k));
    const r = proveritKartochku(f, 'probnyy', skhemaDnya('probnyy'));
    assert.deepEqual(r.oshibki, [], 'карточка фиктивного дня не прошла общую схему');

    const { experimental_AstroContainer } = await vite.ssrLoadModule('astro/container');
    const { default: DenObshchiy } = await vite.ssrLoadModule('/src/layouts/DenObshchiy.astro');
    const c = await experimental_AstroContainer.create({ astroConfig: { site: 'https://russian-civilization.ru' } });
    const html = await c.renderToString(DenObshchiy, {
      props: { d: r.data, museum: { slug: 'probnyy', title_ru: 'Пробный музей', slogan_ru: 'девиз' } },
      request: new Request('https://russian-civilization.ru/muzei/probnyy/den/01-10/'),
    });
    assert.match(html, /<header class="top"[\s\S]*?Русская цивилизация[\s\S]*?<\/header>/, 'нет шапки «Русская цивилизация»');
    assert.match(html, /museum-chrome\.js/, 'нет меню разделов музея (museum-chrome.js)');
    assert.match(html, /content="probnyy@[0-9a-f]+"/, 'версия шаблона не по музею карточки');
    // Полосу сайта — «Русская цивилизация», меню ≡ и «↑ Наверх» (rc-sitebar.js, Р1070) — ставит сборка
    // (src/integrations/full-pages.mjs, polosaVezde); тем же проходом, что в сборке, и с её проверкой.
    const { polosaVezde } = await vite.ssrLoadModule('/src/integrations/full-pages.mjs');
    const stranica = path.join(dir, 'dist', 'muzei', 'probnyy', 'den', '01-10', 'index.html');
    fs.mkdirSync(path.dirname(stranica), { recursive: true });
    fs.writeFileSync(stranica, html);
    polosaVezde(path.join(dir, 'dist'), '/');
    const gotovo = fs.readFileSync(stranica, 'utf8');
    const polosa = /<nav class="rc-sitebar"[^>]*>[\s\S]*?<\/nav>/.exec(gotovo)?.[0] ?? '';
    assert.match(polosa, /class="rc-sb-link rc-sb-home"[^>]*>Русская цивилизация</, 'в полосе нет «Русская цивилизация»');
    assert.match(polosa, /class="rc-sb-menyu"/, 'в полосе нет меню ≡');
    assert.match(polosa, /data-rc-naverh="↑ Наверх"/, 'в полосе нет «↑ Наверх»');
    assert.match(gotovo, /\/assets\/rc-sitebar\.js/, 'нет rc-sitebar.js — «↑ Наверх» не появится');
  } finally {
    await vite.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
