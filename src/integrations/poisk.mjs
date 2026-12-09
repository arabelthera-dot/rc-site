// Поиск по сайту (pagefind, 19.10). ВЫКЛЮЧЕН по умолчанию: включает RC_POISK=1 (индекс dist/pagefind/,
// страница /poisk/ с полем и ссылка «Поиск» в верхней полосе — src/lib/sitebar.mjs, src/pages/poisk.astro).
// Индексируются только страницы музеев (muzei/<музей>/) и дней (muzei/<музей>/den/<ключ>/), кроме заглушек
// «День готовится» (своя noindex). Разметка в dist не меняется: метка data-pagefind-body ставится на <main>
// (нет <main> — на <body>) в копии HTML в памяти, файлы на диске те же. Идёт ПОСЛЕДНЕЙ, после minify.
// Адрес в индексе — без base (/rc-site/): pagefind сам добавляет путь, где лежит его бандл (иначе /rc-site/rc-site/).
// Ошибка pagefind — предупреждение, сборка не падает (поиск просто не появится).
// Языки (п. 161): у каждой страницы в копии в памяти lang — язык её адреса (/zh-Hans/… → zh-Hans, без приставки — ru),
// pagefind строит по индексу на язык и делит слова правилом языка: китайский и японский — сегментатором словаря
// (сборка pagefind_extended), хинди и прочие — по пробелам и знакам. Поле поиска на странице берёт индекс её lang.
// Пока готов один русский — индекс один и тот же, что был с forceLanguage 'ru'. Проба на 3 фразах — docs/perevod-standart.md, п. 161.
// п.89 (09.12): индекс — только языкам, у которых в сборке есть своя страница поиска (<код>/poisk/index.html, русский — poisk/index.html).
// Поле поиска грузит индекс языка своей страницы, а страница поиска пока одна, русская: индексы 39 языков переводов (2503 стр.)
// не открывал никто, а выкладке стоили ~50 с из 66,6 (прогон 48231663808). Появится /<код>/poisk/ — язык войдёт в индекс сам.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { razobratPut, yazyki } from '../lib/yazyki.mjs';
import { vremyaOn, filtryDnya, metkiFiltrov } from '../lib/vremya.mjs';

export const poiskOn = () => process.env.RC_POISK === '1';

const WANT = /^muzei\/[^/]+\/(?:den\/\d\d-\d\d\/)?index\.html$/;

/** Метка языка страницы для pagefind: lang на <html> — язык адреса (rel — путь в dist без base). */
export function langStranicy(html, rel) {
  const code = razobratPut('/' + rel).code;
  const bez = html.replace(/(<html\b[^>]*?)\s+lang=(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '$1');
  return bez.replace(/<html\b/i, `<html lang="${code}"`);
}

/** Коды языков, у которых в dist есть страница поиска — только их страницы идут в индекс. */
export function yazykiSPoiskom(root) {
  return yazyki.map((y) => y.code).filter((code) => fs.existsSync(path.join(root, ...(code === 'ru' ? [] : [code]), 'poisk', 'index.html')));
}

export default function poisk() {
  return {
    name: 'rc-poisk',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        if (!poiskOn()) { logger.info('выключено (включить: RC_POISK=1)'); return; }
        const root = fileURLToPath(dir);
        const t0 = Date.now();
        try {
          const pagefind = await import('pagefind');
          const { index, errors } = await pagefind.createIndex();
          if (!index) throw new Error(errors.join('; '));
          const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
            e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
          const ownNoindex = process.env.PUBLIC_NOINDEX !== '1';
          let n = 0, skip = 0;
          const vPuti = new Set();
          let sboy = null;
          const sPoiskom = yazykiSPoiskom(root);
          const papki = sPoiskom.map((code) => path.join(root, ...(code === 'ru' ? [] : [code]), 'muzei')).filter((d) => fs.existsSync(d));
          for (const fp of papki.flatMap(walk)) {
            const rel = path.relative(root, fp).split(path.sep).join('/');
            if (!WANT.test(razobratPut('/' + rel).rest)) continue;
            let html = fs.readFileSync(fp, 'utf8');
            // Заглушка дня — noindex; в превью-сборке (PUBLIC_NOINDEX=1) noindex у всех, там отличаем по тексту.
            if ((ownNoindex && /<meta name="robots" content="noindex"/.test(html)) || /День готовится/.test(html)) { skip++; continue; }
            // Р1129: <style> и <script> pagefind не индексирует, а это ⅗ байт страницы — в копию не идут (индекс побайтно тот же, 19,7 → 15,5 с).
            html = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
            html = /<main\b/.test(html) ? html.replace(/<main\b/, '<main data-pagefind-body') : html.replace(/<body\b/, '<body data-pagefind-body');
            // п.497 (Р745): фильтры дня — век, музей, что в дне, место (src/lib/vremya.mjs); выключено без PUBLIC_VREMYA=1.
            const den = /^muzei\/([^/]+)\/den\/(\d\d-\d\d)\//.exec(razobratPut('/' + rel).rest);
            if (den && vremyaOn()) html = html.replace(/<(main|body) data-pagefind-body[^>]*>/, (m) => m + metkiFiltrov(filtryDnya(den[1], den[2])));
            // Б9 (Р84): заголовок дня (имя героя, событие) весит больше слов текста — «Гагарин», «Попов» первыми.
            html = html.replace(/<h1\b(?![^>]*data-pagefind-weight)/, '<h1 data-pagefind-weight="10"');
            html = langStranicy(html, rel);
            // Р1129: страницы уходят в pagefind, не дожидаясь ответа на предыдущую (до 64 в пути) — он разбирает их на всех ядрах.
            const zhdet = index.addHTMLFile({ url: '/' + rel.replace(/index\.html$/, ''), content: html })
              .then((r) => { if (r.errors?.length) logger.warn(`${rel}: ${r.errors.join('; ')}`); else n++; }, (e) => { sboy ??= e; })
              .finally(() => vPuti.delete(zhdet));
            vPuti.add(zhdet);
            if (vPuti.size >= 64) await Promise.race(vPuti);
          }
          await Promise.all(vPuti);
          if (sboy) throw sboy;
          const w = await index.writeFiles({ outputPath: path.join(root, 'pagefind') });
          if (w.errors?.length) throw new Error(w.errors.join('; '));
          await pagefind.close();
          logger.info(`индекс: ${n} страниц (пропущено заглушек ${skip}), языки ${sPoiskom.join(', ')}, ${((Date.now() - t0) / 1000).toFixed(1)} с`);
        } catch (e) { logger.warn(`pagefind не отработал (${e.message}) — поиска в сборке нет`); }
      },
    },
  };
}
