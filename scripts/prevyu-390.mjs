// Превью дня на телефоне 390 px до показа (Р1029, О17 плана Р1057): 04.12 Сергею ушли превью 01-17/01-18 без шапки
// и «↑ Наверх» — собраны из старого main. prevyu.yml зовёт этот скрипт на вырезе дня до выкладки; красное — превью
// не выкладывается, в заявке «не готов» без ссылок. Пункты — те же, что у живого сайта (tests/smoke/iskusstvo-390.spec.mjs):
// шапка nav.rc-sitebar с «Русская цивилизация», кнопка меню ≡ в шапке; у страниц после --naverh ещё #rc-naverh видна,
// когда страница прокручена ниже экрана (DenNaverh стоит только в DenIskusstvo.astro — дни из dni-shablon/iskusstvo).
// Образец — эмуляция телефона Playwright (https://playwright.dev/docs/emulation#viewport) и проверка видимости
// (https://playwright.dev/docs/api/class-locator#locator-is-visible).
// Запуск: node scripts/prevyu-390.mjs --adres http://127.0.0.1:8000/rc-museum-preview/prevyu/pr-2166 \
//   muzei/ne-sdayutsya/den/01-17/ --naverh muzei/iskusstvo/den/01-17/ [ещё страницы…]; --proba — каждый пункт заведомо ломается (все обязаны покраснеть).
// Выход: строка «страница · пункт: почему» на каждое красное, код 1; всё видно — код 0.
import { chromium } from 'playwright';

function argi(argv) {
  const o = { adres: '', proba: false, stranicy: [], naverh: new Set() };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--adres') o.adres = argv[++i].replace(/\/+$/, '');
    else if (argv[i] === '--proba') o.proba = true;
    else if (argv[i] === '--naverh') { const s = argv[++i].replace(/^\/+/, ''); o.naverh.add(s); o.stranicy.push(s); }
    else o.stranicy.push(argv[i].replace(/^\/+/, ''));
  }
  return o;
}

export async function proverit({ adres, stranicy, naverh = new Set(), proba = false }) {
  const brauzer = await chromium.launch();
  const krasnoe = [];
  try {
    for (const s of stranicy) {
      const page = await brauzer.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const plokho = (punkt, pochemu) => krasnoe.push(`${s} · ${punkt}: ${pochemu}`);
      try {
        const otvet = await page.goto(`${adres}/${s}`, { waitUntil: 'load', timeout: 60_000 });
        if (otvet?.status() !== 200) { plokho('страница', `код ${otvet?.status()}`); continue; }
        if (proba) {
          await page.evaluate(() => {
            document.querySelectorAll('nav.rc-sitebar').forEach((n) => n.remove());
            document.getElementById('rc-naverh')?.remove();
          });
        }
        const shapka = page.locator('nav.rc-sitebar').getByText('Русская цивилизация', { exact: true }).first();
        if (!(await shapka.isVisible())) plokho('шапка', 'в шапке не видно «Русская цивилизация»');
        const menyu = page.locator('nav.rc-sitebar summary, nav.rc-sitebar button').filter({ hasText: '≡' }).first();
        if (!(await menyu.isVisible())) plokho('меню ≡', 'в шапке не видно кнопки меню ≡');
        if (naverh.has(s) || proba) {
          const naverh = page.locator('#rc-naverh');
          if ((await naverh.count()) !== 1) plokho('↑ Наверх', 'на странице нет #rc-naverh');
          else {
            await page.evaluate(() => window.scrollTo(0, window.innerHeight * 2));
            try { await naverh.waitFor({ state: 'visible', timeout: 5_000 }); } catch { plokho('↑ Наверх', 'прокручено ниже экрана, а #rc-naverh не видна'); }
          }
        }
      } catch (e) {
        plokho('страница', String(e.message ?? e).split('\n')[0].slice(0, 200));
      } finally {
        await page.close();
      }
    }
  } finally {
    await brauzer.close();
  }
  return krasnoe;
}

if (process.argv[1]?.endsWith('prevyu-390.mjs')) {
  const o = argi(process.argv.slice(2));
  if (!o.adres || !o.stranicy.length) { console.error('prevyu-390: нужно --adres и хотя бы одна страница'); process.exit(2); }
  const krasnoe = await proverit(o);
  for (const k of krasnoe) console.log(k);
  console.log(`prevyu-390: ${o.stranicy.length} стр., красного ${krasnoe.length}`);
  process.exit(krasnoe.length ? 1 : 0);
}
