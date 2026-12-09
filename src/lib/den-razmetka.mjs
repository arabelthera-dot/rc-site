// Общие куски разметки страницы дня (r602): вынесены из src/layouts/DenIzobreteniya.astro без изменения вывода
// (собранный HTML 31 дня изобретений — байт-в-байт как до выноса), их же берёт src/layouts/DenNeSdayutsya.astro.
// JS-строка в одинарных кавычках — как в старых страницах: конвейер (src/lib/sosedi-polnye.mjs) ищет
// prev/next в window.MUSEUM_CHROME именно в таком виде и переписывает на ближайшие полные страницы.
import { POMETKI } from './den-obshchee.mjs';
import { stroka, klyuchiStrok, poUmolchaniyu } from './yazyki.mjs';
import { vydayotStavku } from './dve-minuty.mjs';

export const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/</g, '\\u003c')}'`;
export const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
export const chromeJs = (d, muzeyName) => { const c = d.chrome; return c && `window.MUSEUM_CHROME={
  museum:{title:${q(muzeyName)},href:'index.html'},
  share:{title:${q(c.share.title)},
         text:${q(c.share.text)}},${c.prev ? `
  prev:{href:${q(c.prev.href)},title:${q(c.prev.title)}},` : ''}${c.next ? `
  next:{href:${q(c.next.href)},title:${q(c.next.title)}},` : ''}
  all:{href:${q(c.all.href)},label:${q(c.all.label)}},
  city:'../../index.html',
  random:[${c.random.map(q).join(',')}]
};` };
// Подписи общей оболочки на языке страницы (r1152-p35, приём календаря #2532): museum-chrome.js берёт их из
// window.MUSEUM_CHROME_STROKI, museum-support.js — из window.MUSEUM_SUPPORT_STROKI; без них — свои русские.
// Ключ движка — ключ словаря без приставки (obolZum → zum); переводит строки perevod-strok.mjs (Р603).
const poPristavke = (code, p) => Object.fromEntries(klyuchiStrok(p).map((k) => [k[p.length].toLowerCase() + k.slice(p.length + 1), stroka(code, k)]));
// r1153-p35: так же плеер аудиогида (museum-audioguide.js, window.MUSEUM_AUDIOGUIDE_STROKI, строки agid*) и «Вернись завтра»
// (museum-return.js, window.MUSEUM_RETURN_STROKI, строки vozv*; даты — Intl по yazyk, формы числа — dneyFormy).
export const strokiObolochki = (code) => ({ chrome: { ...poPristavke(code, 'obol'), share: stroka(code, 'podelitsyaStranicey') }, support: { ...poPristavke(code, 'podd'), share: stroka(code, 'podelitsyaStranicey'), skopirovana: stroka(code, 'obolSkopirovana') },
  audiogid: poPristavke(code, 'agid'), vozvrat: { ...poPristavke(code, 'vozv'), yazyk: code, dney: stroka(code, 'dneyFormy') } });
export const obolochkaJs = (code) => { const o = strokiObolochki(code);
  return `window.MUSEUM_CHROME_STROKI=${json(o.chrome)};window.MUSEUM_SUPPORT_STROKI=${json(o.support)};window.MUSEUM_AUDIOGUIDE_STROKI=${json(o.audiogid)};window.MUSEUM_RETURN_STROKI=${json(o.vozvrat)};` };
// «Итог дня» (Р831): intro и note — из того, что есть на странице. Есть игра — как в карточке; нет игры — текст
// утверждённого февраля без игры (src/data/stroki/ru.json), карточка, обещающая игру или опыт, на вывод не влияет.
// pomnit (Р975 п.19) — счёт хранится до полуночи (museum-score.js): строка об этом; без хранения — прежняя. code — язык страницы (Р975 п.3).
export const itogDnya = (result, estIgra, pomnit = false, code = 'ru') => (estIgra ? result
  : { ...result, intro: stroka(code, pomnit ? 'denResultIntroBezIgry' : 'denResultIntroBezIgryBezPamyati'), note: stroka(code, 'denResultNoteBezIgry') });
// Реестр баллов (Р831, сверка r832): из того, что на странице правда вызывает award(), а не из рукописного
// score.awards карточки — там q писали списком по вопросам и держали баллы игр, которых на странице нет.
// Викторина — пара [вопросов, балл] (quizJs); игра на данных — ключ рамки «<mehanika>:pobeda» (assets/igry/ramka.js),
// столько, сколько даст её движок; сцена rc3d — игровые ключи карточки (igry/rc3d-den.js даёт lab и причины);
// свои скрипты и разделы дня — их award('ключ', N). 2D-запас 3D-дня и модель .glb баллов не дают — не в счёт.
export const ballyDnya = (d) => {
  const a = {};
  if (d.igra?.rc3d) for (const [k, v] of Object.entries(d.score.awards)) if (k !== 'q' && typeof v === 'number') a[k] = v;
  const pobeda = d.igra?.mehanika && d.igra.dannye?.pobeda;
  if (pobeda) a[`${d.igra.mehanika}:pobeda`] = Number(pobeda.ochki) || 0;
  const kod = [...(d.skripty ?? []).map((s) => s.js ?? ''), ...(d.razdely ?? []).map((r) => r.html)].join('\n');
  for (const [, k, n] of kod.matchAll(/award\(\s*['"](\w+)['"]\s*,\s*(\d+)\s*\)/g)) a[k] = Number(n);
  // механики искусства (public/assets/iskusstvo-mehaniki/<поле>.js): ключи award dt0…, pazl, stavka, shtorka, sudba, sravnenie
  if (d.zum?.detali) a.dt = [d.zum.detali.celi.length, 5];
  if (d.pazl) a.pazl = 15;
  if (d.stavka) a.stavka = 5;
  // ярус 2: шторка эскиз→полотно (museum-firstlook.js, оба края увидены), судьба героя — все карточки открыты
  if (d.shtorka?.eskiz) a.shtorka = 5;
  if (d.sudba) a.sudba = 5;
  // M-134 «Расставь по порядку» — весь порядок верен
  if (d.poryadok) a.poryadok = 10;
  // M-135 композиция баллов не даёт: открыть слои — не ответ (баллы только за верный ответ, Р1110 п.32)
  // «Сравнение с мировой живописью» — верный ответ до разбора (как ставка M-30)
  if (d.sravnenie) a.sravnenie = 5;
  a.q = [d.quiz.voprosy.length, d.quiz.ball];
  return a;
};
// Есть ли на странице баллы, кроме викторины, — от этого текст «Итога дня» (itogDnya).
export const ballyZaIgru = (d) => Object.keys(ballyDnya(d)).some((k) => k !== 'q');
// Звания — в шкале 0–100, которую видит посетитель (museum-score.js). Верхний порог карточки ниже 100 — лестницу
// писали под недостижимый максимум (0 / 50): растягивается до 100. Одно звание [0, …] не меняется до 100 —
// сверху лестница самого движка (museum-score.js, ranks по умолчанию), снизу звание карточки.
export const zvaniyaDnya = (ranks, code = 'ru') => {
  const verh = Math.max(...ranks.map((r) => r[0]));
  if (verh <= 0) return [[70, stroka(code, 'zvanieZnatok')], [40, stroka(code, 'zvanieEkskursant')], ...ranks];
  return verh < 100 ? ranks.map(([t, z]) => [Math.round(t * 100 / verh), z]) : ranks;
};
// Строка счёта до первого ответа — та же, что пишет museum-score.js render(), а не result.zvanie карточки («0 / 50»).
export const schetNol = (d, code = 'ru') => { const r = zvaniyaDnya(d.score.ranks, code); return `0 / 100 · ${stroka(code, 'zvanie')} ${(r.find((x) => 0 >= x[0]) ?? r[r.length - 1])[1]}`; };
// Ключи без кавычек — как в старых страницах: проверка счёта (scripts/staroe-pravilo.py) ищет реестр «awards:{…}».
export const scoreJs = (d, code = 'ru') => `window.MUSEUM_SCORE = ${json({ ...d.score, awards: ballyDnya(d), ranks: zvaniyaDnya(d.score.ranks, code), ...(code === poUmolchaniyu ? {} : { zvanie: stroka(code, 'zvanie') }) }).replace(/"(\w+)":/g, '$1:')};`;
// Викторина дня: вопросы — из карточки, вёрстка ответов — общая (была в одном inline-скрипте с игрой).
// Событие rc-igra (Р286 п.3, Р289 п.1): первый ответ — «nachal», последний — исход (верно не меньше половины —
// «vyigral»). Его ловят rc-privychka.js (кнопка «Поделиться итогом» под викториной) и выключенный счёт rc-igra-schet.js.
// Варианты ответа перемешиваются при сборке (r833): порядок — от текста вопроса, одинаковый при каждой сборке,
// верный ответ не стоит всегда на одном месте; a переводится на новое место верного.
const zerno = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };
const peremeshat = (v) => {
  let h = zerno(v.q); const idx = v.o.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) { h = Math.imul(h, 1103515245) + 12345 >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return { ...v, o: idx.map((i) => v.o[i]), a: idx.indexOf(v.a) };
};
export const quizJs = (d, code = 'ru') => `(function(){
  var $ = function(id){return document.getElementById(id);};
  var Q = ${json(d.quiz.voprosy.map(peremeshat))};
  var box = $('quizBox');
  var otv = 0, ver = 0;
  var igra = function(e){ document.dispatchEvent(new CustomEvent('rc-igra', {detail: {e: e, igra: 'viktorina', el: $('quiz') || box}})); };
  Q.forEach(function(it, qi){
    var wrap = document.createElement('div');
    var h = document.createElement('p'); h.className='quiz-q'; h.textContent=(qi+1)+'. '+it.q; wrap.appendChild(h);
    var exp = document.createElement('div'); exp.className='exp'; exp.setAttribute('aria-live','polite');
    var btns = it.o.map(function(txt, oi){
      var b=document.createElement('button'); b.type='button'; b.className='opt'; b.textContent=txt;
      b.onclick=function(){
        if (wrap.dataset.done) return; wrap.dataset.done='1';
        btns.forEach(function(x,xi){ x.disabled=true; if (xi===it.a) x.classList.add('correct'); });
        if (oi===it.a){ award('q'+qi,${d.quiz.ball}); exp.textContent=${q(stroka(code, 'quizVerno') + ' ')}+it.e; }
        else { b.classList.add('wrong'); exp.textContent=${q(stroka(code, 'quizNeSovsem') + ' ')}+it.e; }
        exp.classList.add('show');
        if (!otv++) igra('nachal');
        if (oi===it.a) ver++;
        if (otv===Q.length) igra(ver*2>=Q.length ? 'vyigral' : 'proigral');
      };
      wrap.appendChild(b); return b;
    });
    wrap.appendChild(exp); box.appendChild(wrap);
  });
})();`;
export const knopkiJs = `(function(){
  var $ = function(id){return document.getElementById(id);};
  $('readBtn').onclick = function(){ $('story').scrollIntoView({behavior:'smooth'}); };
  if ($('listenBtn')) $('listenBtn').onclick = function(){ $('audioguide').scrollIntoView({behavior:'smooth'}); };
})();`;
// Кадр у своего факта (Р17): виден всегда, под строкой факта; паспорт — в подписи и data-атрибутах, как в #kadry.
// Длинное описание схемы, карты, чертежа (п. 26, WAI complex images): раскрывающийся блок под картинкой,
// картинка ссылается на него aria-describedby. Поля нет — ни атрибута, ни блока: разметка как раньше.
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const opisanieId = (src) => `opisanie-${String(src).replace(/^.*\//, '').replace(/\.[a-z0-9]+$/i, '').replace(/[^a-zA-Z0-9-]+/g, '-')}`;
export const opisanieHtml = (im, code = 'ru') => (im.opisanie_dlinnoe
  ? `<details class="opisanie-dlinnoe"><summary>${stroka(code, 'opisanieDlinnoe')}</summary><p id="${opisanieId(im.src)}">${escHtml(im.opisanie_dlinnoe)}</p></details>`
  : '');
const opisanieAttr = (im) => (im.opisanie_dlinnoe ? ` aria-describedby="${opisanieId(im.src)}"` : '');
// Подпись кадра с выходными данными (Р830, брак «Хранит X. Хранится: X.»): если держатель уже назван в credit
// («Хранится: …»), хвостовая фраза «Хранит …» из подписи не повторяется.
const reHranit = /(^|(?<=[.!?»)]\s+))Хранит\s[^]*$/;
// Склейка без типографского брака (Р833, строки 28, 41, 56 журнала Р832): «П. Н.. Хранит», «Эльцуфен М..» — одна точка,
// без пробела перед точкой и запятой и без двойных пробелов; credit после законченной фразы — с заглавной буквы.
const chisto = (s) => s.replace(/(?<!\.)\.\.(?=\s|<|$)/g, '.').replace(/[ \u00a0]+(?=[.,])/g, '').replace(/ {2,}/g, ' ');
// Адрес «goskatalog.ru» латиницей в credit (строка 66): каталог уже назван «Госкаталог № …» — хвост «Источник: goskatalog.ru»
// не нужен; где номера нет — каталог называется по-русски.
const reGkAdres = /[.;,]?\s*«?Источник: goskatalog\.ru»?\.?$/;
const bezAdresa = (c) => c.replace(/,\s*goskatalog\.ru(?![/#\w])/g, '')
  .replace(reGkAdres, /Госкаталог №/.test(c) ? '' : '. Источник: Госкаталог Музейного фонда РФ');
// Повтор подписи и credit (Р1010, 01-14 «Снегурочка»: «Виктор Васнецов, «…», 1895. … Русский музей, Р-13345 В. М. Васнецов.
// «…», 1895. Хранится: Государственный Русский музей. Права: …»): credit несёт те же автора, «название», год и держателя.
// Из credit уходит только то, что подпись уже называет; права и всё новое остаются. Нет автора в подписи — он ставится впереди.
const prosto = (s) => s.replace(/[«»"„“]/g, '').replace(/ё/g, 'е').replace(/[\s\u00a0]+/g, ' ').trim().toLowerCase();
const nazvanieKonec = (s, i) => {
  for (let d = 0; i < s.length; i += 1) {
    if (s[i] === '«') d += 1;
    else if (s[i] === '»' && --d === 0) return i + 1;
  }
  return -1;
};
const reGod = /^,\s*(\d{4}(?:[–-]\d{2,4})?(?:-е)?)\.\s*/;
const golovaCredit = (c) => {
  const i = c.indexOf('«');
  const avtor = c.slice(0, Math.max(i, 0)).trim().replace(/[.,]$/, '');
  if (i < 0 || /[.!?:]/.test(avtor.replace(/(^|\s)\p{Lu}\./gu, ''))) return null;
  const k = nazvanieKonec(c, i);
  const g = k < 0 ? null : reGod.exec(c.slice(k));
  return g && { avtor, nazvanie: c.slice(i, k), god: g[1], dlina: k + g[0].length };
};
const bezPovtora = (podpis, credit) => {
  const p = prosto(podpis);
  const h = golovaCredit(credit);
  if (h && p.includes(prosto(h.nazvanie)) && podpis.includes(h.god)) {
    credit = credit.slice(h.dlina);
    const familiya = h.avtor.split(/\s+/).pop();
    // автор считается названным, только если стоит впереди: «Перов написал рассказ» в пояснении — не подпись автора
    const vperedi = prosto(podpis.slice(0, Math.max(podpis.indexOf('«'), 0)));
    if (familiya && !vperedi.includes(prosto(familiya))) podpis = `${h.avtor}, ${podpis.trim()}`;
  }
  credit = credit.replace(/(^|\s)Хранится:\s*([^]*?)\.(?=\s+\p{Lu}[^\s.]*:|\s*$)\s*/u, (cel, pered, gde) => {
    const g = prosto(gde);
    if (p.includes(g)) return pered;
    // в подписи «Третьяковская галерея», в credit полное «Государственная …» — полное встаёт в подпись, не теряется
    const kratko = gde.replace(/^Государственн\S*\s+/u, '');
    if (kratko === gde || !podpis.includes(kratko)) return cel;
    const i = podpis.lastIndexOf(kratko);
    podpis = podpis.slice(0, i) + gde + podpis.slice(i + kratko.length);
    return pered;
  });
  if (/Права:/.test(podpis)) credit = credit.replace(/(^|\s)Права:[^]*$/, '');
  return [podpis, credit.trim()];
};
// Снимок с сайта Русского музея (Р1028, О13): в подписи — «Государственный Русский музей» ссылкой на карточку картины
// (адрес — data_source кадра). Название уже в подписи — оно и становится ссылкой; короткое «Русский музей» — полным;
// нет — дописывается. Картина другого музея с портала rusmuseumvrm.ru (…/collections/museums/<музей>/…) — хранитель
// назван в подписи, ссылка на карточку — доменом, как в строке источника (Р833).
export const reGrm = /^https?:\/\/(?:[\w-]+\.)*rusmuseum(?:vrm)?\.ru\//i;
export const grmChuzhoy = (src) => /\/collections\/museums\//.test(src);
const GRM = 'Государственный Русский музей';
export const kartochkaGrm = (html, src) => {
  if (!src || !reGrm.test(src) || html.includes(`href="${src}"`)) return html;
  const a = (t) => `<a class="kartochka" href="${src}" rel="noopener" target="_blank">${t}</a>`;
  if (grmChuzhoy(src)) return `${html} ${a(src.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/[/?#].*$/, ''))}`;
  // замена — только в тексте, не внутри тегов и не внутри чужой ссылки
  let gotovo = false;
  let vSsylke = false;
  const chasti = html.split(/(<[^>]+>)/).map((c) => {
    if (c.startsWith('<')) { if (/^<a[\s>]/i.test(c)) vSsylke = true; else if (/^<\/a>/i.test(c)) vSsylke = false; return c; }
    if (gotovo || vSsylke) return c;
    const r = c.replace(/(?:Государственный |(?<![\p{L}] ?))Русский музей(?!\p{L})/u, (m) => { gotovo = true; return a(GRM); });
    return r;
  });
  return gotovo ? chasti.join('') : `${html}${html.trim() ? ' ' : ''}${a(GRM)}`;
};
const podpisBezKartochki = (f) => {
  if (!f.credit) return chisto(f.podpis);
  f = { ...f, credit: bezAdresa(f.credit) };
  const [p, c] = bezPovtora(/Хранится:/.test(f.credit) ? f.podpis.replace(reHranit, '').trim() : f.podpis, f.credit);
  if (!c) return chisto(p);
  // повтор убран, а подпись без точки в конце («…, Р-13345 Права: …») — точка, иначе сведения слипаются
  const podpis = chisto(c !== f.credit.trim() && !/[.!?»]$/.test(p) ? `${p}.` : p);
  const credit = chisto(/[.!?»]$/.test(podpis) ? c.replace(/^\p{Ll}/u, (b) => b.toUpperCase()) : c);
  return `${podpis} <span class="credit">${credit}</span>`;
};
export const podpisHtml = (f) => kartochkaGrm(podpisBezKartochki(f), f.data_source);
export const kadrHtml = (f, code = 'ru') => `<figure class="${f.klass ? `fig ${f.klass}` : 'fig'}"><img src="${f.src}"${f.width ? ` width="${f.width}" height="${f.height}"` : ''} loading="lazy" decoding="async" alt="${f.alt.replace(/"/g, '&quot;')}" data-source="${f.data_source}" data-license="${f.license.replace(/"/g, '&quot;')}"${opisanieAttr(f)}><figcaption>${podpisHtml(f)}</figcaption>${opisanieHtml(f, code)}</figure>`;
// «Источник: Название — https://…» (Р833): адрес в строке источника — живой ссылкой с коротким текстом-доменом, как в
// утверждённом (<a href>…>ngregion.ru</a>). Адрес без https, но с путём («sm2.bmstu.ru/o-kafedre/…») — тоже ссылка; строка
// с готовой разметкой <a> не трогается.
const reAdres = /(^|[\s(])((?:https?:\/\/)[^\s<>"«»]+|(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/[^\s<>"«»]+)/gi;
// Два адреса и больше — «Источники:» (строка 104 журнала Р832).
const skobki = (t, z) => t.split(z).length - 1;
export const istochnikHtml = (src) => {
  if (/<a\s/i.test(src)) return src;
  let n = 0;
  const html = String(src).replace(reAdres, (_, pered, syroj) => {
    let adres = syroj.replace(/[.,;:]+$/, '');
    while (adres.endsWith(')') && skobki(adres, ')') > skobki(adres, '(')) adres = adres.slice(0, -1).replace(/[.,;:]+$/, '');
    const href = /^https?:\/\//i.test(adres) ? adres : `https://${adres}`;
    const tekst = href.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/[/?#].*$/, '');
    n += 1;
    return `${pered}<a href="${href.replace(/"/g, '&quot;')}" rel="noopener" target="_blank">${tekst}</a>${syroj.slice(adres.length)}`;
  });
  return n > 1 ? html.replace(/^Источник:/, 'Источники:') : html;
};
// Р1010: плашка поверх размытого ответа ставки — что это и кнопка-якорь к ставке; после «Проверить» прячется стилем (html.stavka-sdelana).
export const stavkaPlashka = (code = 'ru', kratko = false) => `<div class="stavka-plashka${kratko ? ' kratko' : ''}"><span>${stroka(code, kratko ? 'iskStavkaPlashkaKratko' : 'iskStavkaPlashka')}</span> <a class="btn gold" href="#stavka">${stroka(code, 'iskDm2StavkaSsylka')}</a></div>`;
// Р1018: то же для игры «Расставь по порядку» — плашка над размытыми шагами «Хронологии»; после прохождения игры прячется стилем (html.poryadok-proyden).
export const poryadokPlashka = (code = 'ru') => `<div class="poryadok-plashka kratko"><span>${stroka(code, 'iskPoryadokPlashka')}</span> <a class="btn gold" href="#poryadok">${stroka(code, 'iskPoryadokSsylka')}</a></div>`;
// Р1018: «Хронология» разбора (список, где каждый пункт <li><b>когда · что</b> — текст</li>) выдавала ответы «Порядка» и ставки.
// Шаг с годом из poryadok.punkty[].kogda размыт до прохождения игры (класс skryt-poryadok), шаг с верным вариантом ставки — до ставки
// (skryt-stavka); над списком — плашки с якорем к игре. Классы снимает POSLE_PORYADKA_JS / POSLE_STAVKI_JS в DenIskusstvo.astro.
const GOD = /\d{4}/g;
export const skrytHronologiyu = (html, { poryadok, stavka } = {}, code = 'ru') => {
  const gody = new Set((poryadok?.punkty ?? []).flatMap((p) => String(p.kogda ?? '').match(GOD) ?? []));
  if (!gody.size && !stavka) return html;
  return html.replace(/<ul>([\s\S]*?)<\/ul>/g, (vse, vnutri) => {
    const punkty = vnutri.match(/<li>[\s\S]*?<\/li>/g);
    if (!punkty || !punkty.every((li) => /^<li><b>/.test(li))) return vse;
    let por = false, st = false;
    const novoe = vnutri.replace(/<li>([\s\S]*?)<\/li>/g, (li, t) => {
      const p = (t.match(/<b>([\s\S]*?)<\/b>/)[1].match(GOD) ?? []).some((g) => gody.has(g));
      const o = !!stavka && vydayotStavku({ summary: t.replace(/<[^>]+>/g, '') }, stavka);
      if (!p && !o) return li;
      por ||= p; st ||= o;
      return `<li class="${[p && 'skryt-poryadok', o && 'skryt-stavka'].filter(Boolean).join(' ')}"><span>${t}</span></li>`;
    });
    return `${por ? poryadokPlashka(code) : ''}${st ? stavkaPlashka(code, true) : ''}<ul>${novoe}</ul>`;
  });
};
export const udarHtml = (u, code = 'ru') => `<li${u.find || u.posleStavki ? ` class="${[u.find && 'find', u.posleStavki && 'posle-stavki'].filter(Boolean).join(' ')}"` : ''}>${u.posleStavki ? stavkaPlashka(code) : ''}<details><summary><span>${u.summary}<span class="more-lbl"><span class="o">${u.podrobnee ?? stroka(code, 'uznatPodrobnee')}</span><span class="c">${stroka(code, 'svernut')}</span></span></span></summary>
        <div class="det">
${u.det.map((p, i) => `          <p>${i === 0 && u.tag ? `<span class="tag">${u.tag}</span>` : ''}${p}</p>`).join('\n')}
          <p class="src-note">${istochnikHtml(u.src)}</p>${u.otryvok ? `
          <blockquote class="fakt-otryvok">${u.otryvok}</blockquote>` : ''}
        </div></details>${u.pometka ? `<p class="fakt-ist">${POMETKI.includes(u.pometka) ? `<span class="fakt-pometka">${u.pometka}</span> ` : ''}<a href="${u.href}" rel="noopener" target="_blank">${u.stranica}</a></p>` : ''}${u.kadr ? kadrHtml(u.kadr, code) : ''}</li>`;
// Сквозной счёт фактов страницы (Р1010): s — сколько фактов стоит выше (второй блок — 11–15), у каждого факта якорь
// #fakt-N для ссылок «→ факт N» слоя «За 2 минуты»; без s — как раньше, счёт блока с единицы.
export const udaryHtml = (list, code = 'ru', s) => `<ol class="udary"${s ? ` start="${s + 1}" style="counter-reset:u ${s}"` : ''}>\n${list.map((u, i) => `      ${s === undefined ? udarHtml(u, code) : udarHtml(u, code).replace(/^<li/, `<li id="fakt-${s + i + 1}"`)}`).join('\n')}\n    </ol>`;
// Заголовок блока фактов (Р383, недостаток 18-го): крупно — «10 фактов о …» (слово-число кикера заменяется цифрой, счёт —
// по списку ударов), красивое название h2 — строкой под ним. Кикер без слова-числа («Факты дня») — как раньше.
const CHISLA = ['один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать',
  'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать', 'двадцать'];
const reChislo = new RegExp(`^((?:Ещё|Еще)\\s+)?(${CHISLA.join('|')})(?=\\s+факт)`, 'i');
// vsego — фактов на странице всего (сквозной счёт, Р1016): первый блок называет их все, «Ещё N» — свои
export const faktyZag = (b, vsego) => {
  const m = reChislo.exec(b.kicker ?? '');
  if (!m) return `<div class="kicker">${b.kicker}</div>\n    <h2>${b.h2}</h2>`;
  const zag = `<h2 class="fakty-zag">${b.kicker.replace(reChislo, (_, esh) => `${esh ?? ''}${!esh && vsego ? vsego : b.udary.length}`)}</h2>`;
  // h2 «Факты дня» — не название, а повтор заголовка: подзаголовком не ставим
  return /^факты дня$/i.test(b.h2.trim()) ? zag : `${zag}\n    <p class="fakty-pod">${b.h2}</p>`;
};
export const faktyHtml = (b, code = 'ru', s, vsego) => `<section class="block" id="${b.id}"${b.nav ? ` data-nav="${b.nav}"` : ''}>
  <div class="wrap">
    ${faktyZag(b, vsego)}
    ${udaryHtml(b.udary, code, s)}${b.dop ? `\n${b.dop}` : ''}
  </div>
</section>`;
// «Куда дальше»: карточки дня + «Весь музей» (podpisMuzeya — строка под ссылкой) + «Город-музей».
// adres — разворот относительных ссылок (переводная страница дня идёт мимо full-pages.mjs, Р1021); у русской — как есть.
export const kudaHtml = (kuda, muzeyName, podpisMuzeya, code = 'ru', adres = (u) => u) => `<div class="kd-grid">\n${kuda.map((k) => `      <div class="kd-card${k.main ? ' main' : ''}"><span class="kd-lbl">${k.lbl}</span><a href="${adres(k.href)}">${k.title} <span class="kd-arr">→</span></a>\n        <p>${k.hook}</p></div>`).join('\n')}
      <div class="kd-card"><span class="kd-lbl">${stroka(code, 'kudaVesMuzey')}</span><a href="${adres('index.html')}">${muzeyName} <span class="kd-arr">→</span></a>
        <p>${podpisMuzeya}</p></div>
      <div class="kd-card main"><span class="kd-lbl">${stroka(code, 'kudaGorodMuzey')}</span><a href="${adres('../../index.html')}">${stroka(code, 'portalImya')} <span class="kd-arr">→</span></a>
        <p>${stroka(code, 'kudaVseMuzei')}</p></div>
    </div>`;
