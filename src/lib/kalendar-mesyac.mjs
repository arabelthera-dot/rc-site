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

const DVIZHOK = 'public/assets/museum-calendar-month.js';
const MON = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONR = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const pad = (n) => (n < 10 ? '0' : '') + n;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 10 || b >= 20)) return few;
  return many;
};
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// Вид сетки — строка CSS самого движка (var CSS = …;), чтобы не держать вторую копию стилей.
let css;
export function kalendarCss() {
  if (css !== undefined) return css;
  const m = /var CSS = ([\s\S]*?);\n\s*\n\s*function pad/.exec(fs.readFileSync(DVIZHOK, 'utf8'));
  if (!m) throw new Error(`${DVIZHOK}: не нашёл строку var CSS — сетка календаря страницы дня осталась бы без вида`);
  return (css = vm.runInNewContext(m[1]));
}

// key — день страницы (ММ-ДД): открыт его месяц, выбран он сам — как MUSEUM_CALENDAR_INITIAL у движка.
// put(k, href) — адрес дня k (Р1021: на переводной странице — тот же язык, если день на него переведён).
export function kalendarMesyac(slug, key, base, put = (k, href) => href) {
  const { cal } = kalendarMuzeya(slug, zapisiMuzeya(slug), base);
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
      (tag === 'a' ? ` href="${esc(put(k, it.href))}"` : '') + ` data-k="${k}" title="${it ? esc(it.t) : 'запись готовится'}">${d}</${tag}>`;
  }
  const it = cal[key];
  const card = it ? `<div class="calcard"><div class="cdate">${+key.slice(3)} ${MONR[view]}${key === tk ? ' · сегодня' : ''}</div>` +
    `<h3>${esc(it.t)}${it.y ? ` <span>${it.y}</span>` : ''}</h3><p>${esc(it.d)}</p>` +
    (it.href ? `<a href="${esc(put(key, it.href))}">${esc(it.link || 'Открыть →')}</a>` : '') + '</div>' : '';
  return '<div class="calhead"><button class="calnav" data-step="-1" aria-label="Предыдущий месяц">‹</button>' +
    `<div class="calmname">${MON[view]}<i>${cnt ? `занято ${cnt} ${plural(cnt, 'день', 'дня', 'дней')} из ${dim}` : 'дней пока нет'}</i></div>` +
    '<button class="calnav" data-step="1" aria-label="Следующий месяц">›</button></div>' +
    `<div class="calgrid">${cells}</div>${card}`;
}
