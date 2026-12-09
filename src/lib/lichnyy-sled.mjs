// Личный след посетителя на странице дня искусства (Р909, перечень п.22–25; аналоги — DailyArt, «Моя Третьяковка»).
// Всё выводится машиной из уже имеющихся полей карточки дня — для всех 365 дней, без ручных вставок:
//  п.24 «Где увидеть вживую» — gde_uvidet (п.498, Р751), а у дня без него — хранитель из обложки
//       (oblozhka.hranitel → podlinnik.gde → podpis_gde → последняя часть podpis); ссылки музея — из istochniki и sources
//       (заголовок источника начинается с названия музея); адрес и дорога — поиск музея на Яндекс Картах. Зала в карточке нет.
//  п.23 «Я видел подлинник» и личная заметка — в localStorage этого браузера (личный слой, без имён и сервера).
//  п.22 «Обои дня» — public/assets/rc-lichnyy-sled.js кадрирует холст зума (или обложку) под экран телефона;
//       кадры «главное» и детали — по золотым точкам zum.sparks. Надписей на картинке нет (Р18): подписи — кнопками вёрстки.
//  п.25 «Моя картина дня» — после игры (событие rc-igra из iskusstvo-mehaniki.js) карточка: кадр картины без надписей
//       и подпись вёрсткой; «Отправить другу» — Web Share с файлом кадра, где нельзя — текст и ссылка (как rc-privychka.js).
// Включено 30.11 заявкой №2011 (до того было под выключенным флагом, Р28.09), состояние — data/vyklyuchateli.json;
// откат — VKLYUCHENO = false и та же строка в реестре.
// Выключено — страница дня как раньше, байт в байт: блоков, скрипта, вида и событий игр нет.
const VKLYUCHENO = true;
export const lichnyySledOn = (env = process.env) => VKLYUCHENO || env.PUBLIC_LICHNYY_SLED === '1';

import { stroka, klyuchiStrok, poUmolchaniyu } from './yazyki.mjs';

const MES = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const a = (href, t) => `<a href="${e(href)}" rel="noopener" target="_blank">${t}</a>`;

// Подпись обложки «Автор, «Название», год. Холст, масло. 98 × 98 см. Музей.» — что изображено и где хранится.
const chastiPodpisi = (p = '') => String(p).replace(/\.\s*$/, '').split(/\.\s+(?=[А-ЯЁA-Z«])/).map((s) => s.trim()).filter(Boolean);
const chtoKartina = (o = {}) => o.podpis_chto || chastiPodpisi(o.podpis)[0] || o.alt || '';
const hranitel = (o = {}) => {
  const ch = chastiPodpisi(o.podpis).filter((c) => !/^Права:/.test(c)); // хвост «Права: …» — не музей (п.34)
  const last = ch.length > 1 ? ch[ch.length - 1] : '';
  return o.hranitel || o.podlinnik?.gde || o.podpis_gde || (/музей|галере|собрани|эрмитаж|кремл|лавр|заповедник/i.test(last) ? last : '');
};

// Опорные основы слов названия музея: «Третьяковская галерея» → третья, галере. Служебные слова не считаются.
const LISHNIE = /^(государственн|имени|им|музей-заповедник|федеральн|бюджетн|учреждени|культуры)/;
const osnovy = (s) => String(s).toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я-]+/).filter((w) => w.length >= 4 && !LISHNIE.test(w)).map((w) => w.slice(0, 6));
// Источник дня относится к музею, если голова его заголовка (до «·») содержит основы названия музея (не меньше 60%).
const proMuzej = (muzej, zag) => {
  const m = [...new Set(osnovy(muzej))];
  if (!m.length) return false;
  const g = osnovy(String(zag).split('·')[0]).join(' ');
  return m.filter((x) => g.includes(x)).length >= Math.ceil(m.length * 0.6);
};
export function ssylkiMuzeya(d, muzej) {
  const vse = [...(d.istochniki ?? []).map((s) => ({ t: s.nazvanie, href: s.ssylka })), ...(d.sources ?? []).map((s) => ({ t: s.title, href: s.href }))]
    .filter((s) => s.t && /^https?:\/\//.test(s.href ?? ''));
  const svoi = vse.filter((s) => proMuzej(muzej, s.t));
  const glavnaya = svoi.find((s) => { try { return new URL(s.href).pathname.replace(/\/$/, '') === ''; } catch { return false; } });
  const kartina = svoi.find((s) => s.href === d.oblozhka?.data_source) || svoi.find((s) => s !== glavnaya && s.t.includes('·'));
  return { sajt: glavnaya?.href, kartina: kartina?.href };
}

// Места, где висит подлинник: поле gde_uvidet (п.498) — как есть; иначе один хранитель из обложки.
export function mestaPodlinnika(d) {
  if (d.gde_uvidet?.length) return d.gde_uvidet.map((g) => ({ chto: g.chto, muzej: g.muzej, gorod: g.gorod, sajt: g.ssylka, goskatalog: g.goskatalog, zal: g.zal,
    kartina: ssylkiMuzeya(d, g.muzej).kartina }));
  const muzej = hranitel(d.oblozhka);
  if (!muzej) return [];
  return [{ chto: chtoKartina(d.oblozhka), muzej, ...ssylkiMuzeya(d, muzej) }];
}
const karta = (m) => `https://yandex.ru/maps/?text=${encodeURIComponent([m.muzej, m.gorod].filter(Boolean).join(', '))}`;

// п.24 + п.23: блок «Где увидеть вживую». Без хранителя — блока нет (выдуманный адрес — брак). Личная часть видна только со скриптом.
export function vzhivuyuHtml(d, code = 'ru') {
  const S = (k) => e(stroka(code, k));
  const mesta = mestaPodlinnika(d);
  if (!mesta.length) return '';
  const li = mesta.map((m) => {
    const ss = [m.kartina && a(m.kartina, S('lsKartinaNaSajte')), m.sajt && a(m.sajt, S('lsSajtMuzeya')), m.goskatalog && a(m.goskatalog, S('lsZapisGoskatalog')),
      a(karta(m), S('lsAdresKarta'))].filter(Boolean);
    return `      <li class="ls-mesto"><b>${e(m.muzej)}</b>${m.gorod ? `, ${e(m.gorod)}` : ''}${m.zal ? ` · ${e(m.zal)}` : ''}`
      + `<span class="ls-chto">${e(m.chto)}</span><span class="ls-ssylki">${ss.join(' · ')}</span></li>`;
  }).join('\n');
  return `
<section class="block" id="vzhivuyu">
  <div class="wrap">
    <div class="kicker">${S('lsVzhivuyuKicker')}</div>
    <h2>${S('lsVzhivuyuH2')}</h2>
    <ul class="ls-mesta">
${li}
    </ul>
    <div class="ls-moyo" hidden>
      <button type="button" class="btn ghost ls-videl" aria-pressed="false">${S('lsVidel')}</button>
      <label class="ls-zametka-l" for="ls-zametka">${S('lsZametka')}</label>
      <textarea id="ls-zametka" class="ls-zametka" rows="3" maxlength="1000"></textarea>
      <p class="ls-status" role="status" aria-live="polite">${S('lsHranyatsya')}</p>
      <p class="ls-kollekciya">${S('lsKollekciyaPusta')}</p>
    </div>
  </div>
</section>`;
}

// п.22: блок «Обои дня». Кадры: вся картина, главное (середина золотых точек) и до четырёх деталей по точкам зума.
export function oboiHtml(d, code = 'ru') {
  const S = (k) => e(stroka(code, k));
  const kadry = [{ t: stroka(code, 'lsVsyaKartina'), v: 'vsya' }, { t: stroka(code, 'lsGlavnoe'), v: 'glavnoe' },
    ...(d.zum?.sparks ?? []).slice(0, 4).map((s, i) => ({ t: s.t, v: `t${i}` }))];
  return `
<section class="block" id="oboi" hidden>
  <div class="wrap">
    <div class="kicker">${S('lsOboiKicker')}</div>
    <h2>${S('lsOboiH2')}</h2>
    <p class="ls-lead">${S('lsOboiLead')}</p>
    <div class="ls-kadry" role="group" aria-label="${S('lsChtoNaEkran')}">${kadry.map((k, i) => `<button type="button" class="btn ghost" data-kadr="${k.v}" aria-pressed="${i ? 'false' : 'true'}">${e(k.t)}</button>`).join('')}</div>
    <canvas class="ls-oboi" width="390" height="844" role="img" aria-label="${e(`${stroka(code, 'lsOboiAria')}${chtoKartina(d.oblozhka)}`)}"></canvas>
    <div class="ls-knopki"><a class="btn gold ls-sohranit" download="oboi-${d.muzei}-${d.key}.jpg" href="#">${S('lsSohranit')}</a><button type="button" class="btn ghost ls-podelitsya" hidden>${S('lsNaTelefon')}</button></div>
  </div>
</section>`;
}

// Подписи скрипта public/assets/rc-lichnyy-sled.js (r1159-p35): строки lsj* словаря, ключ без приставки — lsjVidelNet → videlNet.
export const strokiLichnyySleda = (code) => Object.fromEntries(klyuchiStrok('lsj').map((k) => [k[3].toLowerCase() + k.slice(4), stroka(code, k)]));

// Данные для скрипта: холст (зум, иначе обложка), что за картина, где висит, точки для кадров, дата словами.
// Страница не на русском получает подписи на своём языке (s) и код для форм числа (yazyk); русская — как прежде, без них.
export function kartinaDannye(d, code = 'ru') {
  const h = d.zum ?? d.oblozhka;
  const t = (d.zum?.sparks ?? []).map((s) => [s.x, s.y]);
  return JSON.stringify({ klyuch: `${d.muzei}/${d.key}`, den: code === 'ru' ? `${parseInt(d.key.slice(3))} ${MES[parseInt(d.key.slice(0, 2)) - 1]}`
      : new Intl.DateTimeFormat(code, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.UTC(2001, parseInt(d.key.slice(0, 2)) - 1, parseInt(d.key.slice(3)))),
    src: h.src, w: h.width, h: h.height, chto: chtoKartina(d.oblozhka), muzej: mestaPodlinnika(d)[0]?.muzej ?? '', tochki: t, ...(code === poUmolchaniyu ? {} : { yazyk: code, s: strokiLichnyySleda(code) }) }).replace(/</g, '\\u003c');
}
