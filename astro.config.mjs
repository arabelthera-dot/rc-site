import { defineConfig } from 'astro/config';

import legacyRedirects from './src/integrations/legacy-redirects.mjs';
import fullPages from './src/integrations/full-pages.mjs';
import kartinki from './src/integrations/kartinki.mjs';
import ogDen from './src/integrations/og-den.mjs';
import minify from './src/integrations/minify.mjs';
import tlsRuCa from './src/integrations/tls-ru-ca.mjs';
import shriftyFajlom from './src/integrations/shrifty-fajlom.mjs';
import metrikaFajlom from './src/integrations/metrika-fajlom.mjs';
import poisk from './src/integrations/poisk.mjs';
import podderzhka from './src/integrations/podderzhka.mjs';
import zakon from './src/integrations/zakon.mjs';
import kartaVolnami from './src/integrations/karta-volnami.mjs';
import razmetka from './src/integrations/razmetka.mjs';
import lupa from './src/integrations/lupa.mjs';
import robotsPreview from './src/integrations/robots-preview.mjs';

// Свой домен https://russian-civilization.ru/ — Pages этого репо (19.10.2026, перенос с rc-museum-preview).
// Старые github.io/rc-site/* GitHub переадресует на домен сам. Смена адреса — правится только site/base.
export default defineConfig({
  site: 'https://russian-civilization.ru',
  base: '/',
  trailingSlash: 'always',
  // Свои стили страниц (бандлы _astro/*.css) — внутрь <head>, а не отдельным блокирующим запросом
  // (render-blocking на главной ~750 мс, Lighthouse 18.10). museum.css подключён ссылкой (?url) и не затронут.
  // Страниц в работе одновременно (п.89, Р1129, 09.12.2026): по умолчанию Astro строит по одной — генерация 7396 страниц
  // заняла 3:38 из 9:20 от слияния до пакета (прогон 48227953527). Число — из RC_ASTRO_POTOKI, без неё 1, как было.
  // Как в мире — docs.astro.build, build.concurrency. Откат — убрать переменную RC_ASTRO_POTOKI.
  build: { inlineStylesheets: 'always', concurrency: Math.max(1, Number(process.env.RC_ASTRO_POTOKI) || 1) },
  // legacyRedirects — старые адреса rc-museum-preview → новые (scripts/redirects.mjs, план шаг 4).
  // fullPages — у дня с готовой страницей старого сайта адрес дня отдаёт её целиком (scripts/full-pages.mjs).
  // ogDen — своя карточка пересылки 1200×630 у готового дня без своей картинки (src/integrations/og-den.mjs).
  // kartinki — WebP-копии 480/960/1600 и srcset/lazy у картинок готовых страниц (после fullPages).
  // shriftyFajlom — <style data-rc-fonts> (@font-face дня) → <link> на общий файл набора (вес сборки, 20.10).
  // metrikaFajlom — код Метрики файлом assets/rc-metrika-<md5>.js вместо инлайна (вес, 20.10; откат RC_METRIKA_INLAYN=1).
  // poisk — после minify: индекс pagefind (dist/pagefind/) по страницам музеев и дней; ВЫКЛЮЧЕН, включает RC_POISK=1.
  // podderzhka — «Поддержать проект» выключен до приёма денег (Р31): вырезает блоки из полных страниц; PUBLIC_PODDERZHKA=1 — не трогает.
  // zakon — до сборки: сверка текстов с реестрами Минюста (красная) и основания кадров XX века (Е1/Е2, src/lib/zakon.mjs).
  // kartaVolnami — после всех правок HTML: карта сайта волнами sitemap-index.xml (+ /sitemap.xml), открытые волны —
  //   src/data/karta-sayta.json; noindex и служебные (/doska/, /karta/, /poisk/, /proverka/) — вне карт (Е6, Р47).
  // lupa — после kartinki: лупа на кадр (Р178, PhotoSwipe из npm), кадры с исходником от 1200 px; выключатель — src/lib/lupa.mjs.
  // robotsPreview — после minify: max-image-preview:large на каждой открытой странице (п.500, Google Discover; src/integrations/robots-preview.mjs).
  // minify — после kartinki: public/assets/*.js|css и встроенный <style> (Lighthouse 19.10, LCP; выкл. RC_NO_MINIFY=1).
  integrations: [zakon(), legacyRedirects(), fullPages(), ogDen(), kartinki(), lupa(), shriftyFajlom(), metrikaFajlom(), podderzhka(), tlsRuCa(), minify(), robotsPreview(), kartaVolnami(), razmetka(), poisk()],
});