import fs from 'node:fs';
// Единая верхняя полоса навигации (Сергей 17.10): «Русская цивилизация» › полное название музея › где ты.
// Одна разметка на всех внутренних страницах: шаблоны (src/components/SiteBar.astro) и полные страницы дней
// (src/integrations/full-pages.mjs вставляет её при сборке). Вид — public/assets/rc-sitebar.css,
// прячется/появляется — public/assets/rc-sitebar.js. Проверку в сборке делает full-pages.mjs (polosaVezde).
import { stroka, poUmolchaniyu } from './yazyki.mjs';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Дата «17 октября» по языку: месяцы в родительном падеже — из словаря (Г20, src/data/stroki/<код>.json).
export const whenOfKey = (key, code = poUmolchaniyu) => `${parseInt(key.slice(3), 10)} ${stroka(code, 'mesyacyR')[parseInt(key.slice(0, 2), 10) - 1]}`;

// Ссылка «Поиск» — только при RC_POISK=1 (выключатель поиска, src/integrations/poisk.mjs); иначе пусто.
const poiskLink = (base, code) => (globalThis.process?.env?.RC_POISK === '1'
  ? `<li class="rc-sb-poisk"><a class="rc-sb-link" href="${base}poisk/">${esc(stroka(code, 'poisk'))}</a></li>` : '');

// Меню ≡ (Р1024, 04.12.2026): Главная, Календарь музея (на страницах портала — «Сегодня»), Все музеи, Поиск —
// раскрытие по образцу WAI-ARIA disclosure (<details>/<summary>, работает без скрипта; закрытие по Esc и клику
// мимо — rc-sitebar.js). Р1070 (О7, 06.12.2026): на всех страницах — с меню «Русская цивилизация» видна
// и на телефоне (rc-sitebar.css), там же rc-sitebar.js ставит «↑ Наверх» (подпись — data-rc-naverh).
const menyuHtml = (base, slug, s) => {
  const p = (href, k) => `<li><a class="rc-sb-link" href="${href}">${s(k)}</a></li>`;
  return `<li class="rc-sb-menyu"><details><summary class="rc-sb-link" aria-label="${s('menyu')}">`
    + `<span aria-hidden="true">≡</span></summary><ul class="rc-sb-spisok">`
    + p(base, 'glavnaya') + (slug ? p(`${base}muzei/${slug}/calendar/`, 'kalendarMuzeyaMenyu') : p(`${base}segodnya/`, 'segodnya'))
    + p(`${base}muzei/`, 'vseMuzei')
    + (globalThis.process?.env?.RC_POISK === '1' ? p(`${base}poisk/`, 'poisk') : '') + '</ul></details></li>';
};

// here — «где ты» (дата, «Календарь»); нет here — страница музея: второй уровень без ссылки.
// Нет slug — страница портала (Base.astro без музея): вместо музея — крошки kroshki [{ href?, label }].
// vozrast — готовый знак 436-ФЗ (src/lib/vozrast.mjs znakHtml), последним пунктом справа.
// code — язык страницы: подписи полосы из словаря (Г20, src/data/stroki/<код>.json); по умолчанию русский.
export function sitebarHtml({ base, slug, title, here, kroshki = [], vozrast = '', code = poUmolchaniyu }) {
  const s = (k) => esc(stroka(code, k));
  let seredina;
  if (slug) {
    const t = esc(title);
    const museum = here
      ? `<a class="rc-sb-link rc-sb-museum" href="${base}muzei/${slug}/" title="${t}">${t}</a>`
      : `<span class="rc-sb-link rc-sb-museum" aria-current="page" title="${t}">${t}</span>`;
    seredina = `<li class="rc-sb-m">${museum}</li>`
      + (here ? `<li class="rc-sb-here" aria-current="page"><span class="rc-sb-link">${esc(here)}</span></li>` : '');
  } else {
    // последняя крошка — «где ты» (на телефоне видна, как имя музея); прочие — как «где ты» музея, прячутся на телефоне
    seredina = kroshki.map((k, i) => {
      const last = i === kroshki.length - 1, l = esc(k.label);
      const v = k.href && !last ? `<a class="rc-sb-link rc-sb-museum" href="${k.href}" title="${l}">${l}</a>`
        : `<span class="rc-sb-link rc-sb-museum"${last ? ' aria-current="page"' : ''} title="${l}">${l}</span>`;
      return `<li class="${last ? 'rc-sb-m' : 'rc-sb-here'}">${v}</li>`;
    }).join('');
  }
  // Подписи кнопок, которые ставят скрипты полных страниц дня (r1143-p4): «Подписаться в Telegram» (rc-sitebar.js) и
  // «Поделиться страницей» (museum-chrome.js) — на языке страницы, а не русские из скрипта.
  return `<nav class="rc-sitebar" data-rc-menyu data-rc-naverh="${s('denNaverh')}" data-rc-podpiska="${s('podpisatsya')}"`
    + ` data-rc-podelitsya="${s('podelitsyaStranicey')}" aria-label="${s('gdeVy')}"><ol>`
    + `<li><a class="rc-sb-link rc-sb-home" href="${base}">${s('portalImya')}</a></li>`
    + seredina
    + `${poiskLink(base, code)}${vozrast ? `<li class="rc-sb-vozrast">${vozrast}</li>` : ''}`
    + `${menyuHtml(base, slug, s)}</ol></nav>`;
}

export const TG_CHANNEL = 'https://t.me/russian_civilization_ru';

// Подписка на канал — одна разметка: подвал всех шаблонных страниц (Base.astro) и полные страницы дней (rc-sitebar.js).
// label — подпись кнопки на языке страницы (Base.astro, src/data/stroki/<код>.json); по умолчанию русская.
export const podpiskaHtml = (label = 'Подписаться в Telegram') =>
  `<div class="rc-sub"><a href="${TG_CHANNEL}" target="_blank" rel="noopener"><span aria-hidden="true">✈</span>${esc(label)}</a>${pochtaHtml()}</div>`;

// Почта «Сегодня в Русской цивилизации» (Р32, 20.10.2026; сервис — Unisender, М48) — форма рядом с Telegram.
// ВЫКЛЮЧЕНА: видна только при PUBLIC_POCHTA=1 и заданном PUBLIC_POCHTA_FORMA — адресе формы подписки сервиса
// (кабинет Unisender → Формы подписки → код формы, атрибут action) и PUBLIC_POCHTA_SPISOK (id списка).
// Ключ API в браузер не уходит: форма шлёт адрес прямо в сервис, а он присылает письмо-подтверждение
// (двойная подписка — стандарт сервиса). Согласие на обработку ПД — обязательная галочка со ссылкой на политику.
export function pochtaHtml() {
  const env = globalThis.process?.env ?? {};
  if (env.PUBLIC_POCHTA !== '1') return '';
  if (!env.PUBLIC_POCHTA_FORMA) {
    if (!pochtaHtml.skazal) console.warn('[pochta] PUBLIC_POCHTA=1, но нет PUBLIC_POCHTA_FORMA — форма почты не ставится (М48).');
    pochtaHtml.skazal = true;
    return '';
  }
  return `<form class="rc-pochta" method="post" action="${esc(env.PUBLIC_POCHTA_FORMA)}" accept-charset="UTF-8">`
    + '<input type="hidden" name="charset" value="UTF-8"><input type="hidden" name="overwrite" value="2">'
    + '<input type="hidden" name="is_v5" value="1">'
    + (env.PUBLIC_POCHTA_SPISOK ? `<input type="hidden" name="default_list_id" value="${esc(env.PUBLIC_POCHTA_SPISOK)}">` : '')
    + '<label class="rc-pochta-adres"><span>Письмо «Сегодня в Русской цивилизации» каждое утро</span>'
    + '<input type="email" name="email" required autocomplete="email" placeholder="почта@пример.рф"></label>'
    + '<label class="rc-pochta-pd"><input type="checkbox" name="soglasie" required> Согласен на обработку персональных данных '
    + 'по <a href="/politika-konfidencialnosti/">политике конфиденциальности</a></label>'
    + '<button type="submit">Подписаться на почту</button></form>';
}

// Полоса и подписка — первый экран, 5 + 2 КБ: внутрь <head>, а не блокирующими запросами (Б10, скорость, 20.10).
// В файлах нет url(…) — переписывать адреса не нужно; файлы остаются в public/assets/ для старых ссылок.
const SITEBAR_CSS = ['rc-sitebar.css', 'rc-podpiska.css'].map((f) => fs.readFileSync(`public/assets/${f}`, 'utf8')).join('\n');
export const sitebarAssets = (base) =>
  `<style data-rc-sitebar>${SITEBAR_CSS}</style>\n<script defer src="${base}assets/rc-sitebar.js"></script>`;
