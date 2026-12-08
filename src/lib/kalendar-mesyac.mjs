// Месяц календаря на странице дня — уже в вёрстке, той же разметкой, что строит движок
// public/assets/museum-calendar-month.js (render и cardHtml). Движок грузится лениво (Р928 п.7, data-pozzhe) и
// до прокрутки к блоку #calbox был пуст: заголовок «Выберите любой день» над пустым местом (Р1016). Теперь числа
// видны сразу и без скриптов; движок, подгрузившись, заменяет сетку такой же — блок не прыгает.
// Образец — сетка года в src/pages/muzei/[slug]/calendar.astro (разметка заранее, движок заменяет).
// Отличие только в «сегодня»: движок считает по дате посетителя, здесь — дата сборки по Москве.
import fs from 'node:fs';
import vm from 'node:vm';
import { kalendarMuzeya, zapisiMuzeya } from './kalendar-dannye.mjs';
import { mskIso } from './msk.mjs';
import { poUmolchaniyu, stroka, sChislom } from './yazyki.mjs';
import { whenOfKey } from './sitebar.mjs';
import { perevodDnya } from './sosedi-dnya.mjs';

const DVIZHOK = 'public/assets/museum-calendar-month.js';
const pad = (n) => (n < 10 ? '0' : '') + n;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// Вид сетки — строка CSS самого движка (var CSS = …;), чтобы не держать вторую копию стилей.
let css;
export function kalendarCss() {
  if (css !== undefined) return css;
  const m = /var CSS = ([\s\S]*?);\n\s*\n\s*function pad/.exec(fs.readFileSync(DVIZHOK, 'utf8'));
  if (!m) throw new Error(`${DVIZHOK}: не нашёл строку var CSS — сетка календаря страницы дня осталась бы без вида`);
  return (css = vm.runInNewContext(m[1]));
}

// Записи календаря музея на языке code (r1146): у дня с переводом — его название и хук, без перевода — дата на языке.
export function kalendarYazyka(slug, code, base) {
  const s = (k) => stroka(code, k);
  const { cal: calRu } = kalendarMuzeya(slug, zapisiMuzeya(slug), base);
  const cal = code === poUmolchaniyu ? calRu : Object.fromEntries(Object.entries(calRu).map(([k, it]) => {
    if (!/^\d\d-\d\d$/.test(k)) return [k, it];
    const p = perevodDnya(slug, k, code);
    // год словами («1770-е», «начало XV века») — русский, на другом языке не выводится; цифрами остаётся
    const y = /[а-яё]/i.test(String(it.y ?? '')) ? undefined : it.y;
    return [k, { ...it, t: p?.['lead.h1'] ?? whenOfKey(k, code), y, d: p?.['lead.hook'] ?? '', link: s('kalOtkrytStranicu') }]; }));
  return { cal };
}

// Подписи движка public/assets/museum-calendar-month.js на языке code (r1148, п.35): window.MUSEUM_CALENDAR_STROKI.
// Без них движок при листании месяцев рисовал по-русски («Февраль», «занято 3 дня из 28») на любой языковой странице.
const zaglavnaya = (m) => m.charAt(0).toLocaleUpperCase() + m.slice(1);
export function strokiKalendarya(code) {
  const s = (k) => stroka(code, k);
  return { lang: code, mon: s('mesyacy').map(zaglavnaya), monR: s('mesyacyR'), segodnya: s('segodnyaMal'),
    gotovitsya: s('zapisGotovitsya'), otkryt: `${s('otkryt')} →`, zanyato: s('kalZanyato'), dneyNet: s('kalDneyNet'),
    dney: s('dneyFormy'), pred: s('kalPredMesyac'), sled: s('kalSledMesyac'), net: s('kalZapisiNet'),
    pusto: s('kalNapolnyaetsya'), blizh: `${s('blizhayshayaZapis')} →` };
}

// Файл данных движку для языковой страницы дня: записи на языке, адрес дня — put(k, href) (тот же язык, если день
// переведён), подписи — strokiKalendarya. Русской странице — прежний kalendar-dney.<хеш>.js (failKalendarya).
export function kalendarDvizhkaJs(slug, code, base, put = (k, href) => href) {
  const { cal } = kalendarYazyka(slug, code, base);
  const dlyaDvizhka = Object.fromEntries(Object.entries(cal).map(([k, it]) =>
    [k, /^\d\d-\d\d$/.test(k) && it.href ? { ...it, href: put(k, it.href) } : it]));
  return `window.MUSEUM_CALENDAR=${JSON.stringify(dlyaDvizhka)};\n` +
    `window.MUSEUM_CALENDAR_EMPTY=${JSON.stringify(stroka(code, 'kalNapolnyaetsya'))};\n` +
    `window.MUSEUM_CALENDAR_STROKI=${JSON.stringify(strokiKalendarya(code))};\n`;
}

// key — день страницы (ММ-ДД): открыт его месяц, выбран он сам — как MUSEUM_CALENDAR_INITIAL у движка.
// put(k, href) — адрес дня k (Р1021: на переводной странице — тот же язык, если день на него переведён).
// code — язык страницы (r1146, п.35): подписи — из словаря языка (src/data/stroki/<код>.json), название и хук дня —
// из его перевода; дня без перевода — только дата на языке страницы. Русский вывод — как прежде.
export function kalendarMesyac(slug, key, base, put = (k, href) => href, code = poUmolchaniyu) {
  const s = (k) => stroka(code, k);
  const { cal } = kalendarYazyka(slug, code, base);
  const mon = s('mesyacy').map(zaglavnaya);
  const [ty, tm, td] = mskIso().split('-').map(Number);
  const tk = pad(tm) + '-' + pad(td);
  const view = +key.slice(0, 2) - 1;
  const febYear = ty + (tm > 2 ? 1 : 0);
  const dim = [31, leap(febYear) || cal['02-29'] ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][view];
  let cnt = 0, cells = '';
  for (let d = 1; d <= dim; d++) {
    const k = pad(view + 1) + '-' + pad(d), it = cal[k];
    if (it) cnt++;
    const tag = it && it.href ? 'a' : 'button';
    cells += `<${tag} class="cday${it ? ' full' : ''}${k === tk ? ' today' : ''}${k === key ? ' on' : ''}"` +
      (tag === 'a' ? ` href="${esc(put(k, it.href))}"` : '') + ` data-k="${k}" title="${it ? esc(it.t) : s('zapisGotovitsya')}">${d}</${tag}>`;
  }
  const it = cal[key];
  const card = it ? `<div class="calcard"><div class="cdate">${+key.slice(3)} ${s('mesyacyR')[view]}${key === tk ? ` · ${s('segodnyaMal')}` : ''}</div>` +
    `<h3>${esc(it.t)}${it.y ? ` <span>${it.y}</span>` : ''}</h3><p>${esc(it.d)}</p>` +
    (it.href ? `<a href="${esc(put(key, it.href))}">${esc(it.link || `${s('otkryt')} →`)}</a>` : '') + '</div>' : '';
  return `<div class="calhead"><button class="calnav" data-step="-1" aria-label="${s('kalPredMesyac')}">‹</button>` +
    `<div class="calmname">${mon[view]}<i>${cnt ? sChislom(code, 'kalZanyato', cnt, 'dneyFormy').replace('{m}', dim) : s('kalDneyNet')}</i></div>` +
    `<button class="calnav" data-step="1" aria-label="${s('kalSledMesyac')}">›</button></div>` +
    `<div class="calgrid">${cells}</div>${card}`;
}
