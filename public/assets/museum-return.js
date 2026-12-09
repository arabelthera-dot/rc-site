/* Причина вернуться завтра — общий движок возврата всех музеев.
   museum-core §1-sexies п.4; механика возврата утверждена Сергеем 09.08.2026
   (docs/interactive/REGISTRY.md, раздел «Механика возврата», M-99). Наряд mehanika-vozvrata-2809.

   Три части, каждая показывается только когда ей есть что сказать:
     1. «Открытые дни» — отметка в коллекции этого музея. Хранится в localStorage
        посетителя, без сервера и без очков (счёт страницы из 100 не трогается).
     2. Намёк на завтрашний экспонат — следующий день из утверждённого календаря музея
        (window.MUSEUM_CALENDAR). Нет завтрашнего дня в календаре — намёка нет:
        «скоро появится» и выдуманный анонс — брак (правило 06.09).
     3. Загадка с ответом завтра — ответ открывается на следующий календарный день
        после первого показа загадки этому посетителю.

   Подключение — одна строка ПОСЛЕ файла календаря музея:
     <script src="../../assets/museum-return.js" data-museum="literatura" data-day="01-01"></script>
   data-museum — ключ коллекции (по умолчанию <html data-museum>), data-day — «ММ-ДД» этой
   страницы (по умолчанию window.MUSEUM_CALENDAR_INITIAL). Загадка — по желанию, до строки:
     window.MUSEUM_RETURN = {riddle: {q: 'Вопрос', a: 'Ответ', src: 'Источник'}};
   Блок встаёт в <div id="return"> если он есть, иначе перед секцией календаря #calendar
   (порядок слотов §6: … → календарь → «Куда дальше»).

   Недатированный музей (window.MUSEUM_CALENDAR.dated === false, «Русские не сдаются»):
   ключ «ММ-ДД» там — месяц и номер единицы, а не дата. Подпись — «День 12 · Январь», как
   в витрине календаря (museum-calendar-page.js); намёк «Завтра — день 13 · Январь» берёт
   следующую единицу состава по порядку ключей. Писать «12 января» там, где даты нет, —
   брак (строка museum-return-dated-false-0810). */
(function () {
  var me = document.currentScript;
  /* подписи блока: на языковой странице — window.MUSEUM_RETURN_STROKI (src/lib/den-razmetka.mjs, obolochkaJs;
     r1153-p35, как оболочка в #2545), без него — русские RU. Даты и месяцы языка — Intl по S.yazyk, формы числа —
     Intl.PluralRules по S.dney (dneyFormy словаря). */
  var RU = {
    zagolovok:'Вернись завтра', otkrytye:'Твои открытые дни',
    otkrytoIz:'Открыто {n} {dney} из {total} в календаре музея. Отметка хранится только в этом браузере.',
    otkryto:'Открыто {n} {dney}. Отметка хранится только в этом браузере.',
    denMesyac:'День {n} · {m}', zavtraData:'Завтра, {d}', zavtraDen:'Завтра — день {n} · {m}',
    zagadka:'Загадка с ответом завтра', tvoyVariant:'Твой вариант:', otvet:'Ответ.', istochnik:'Источник:',
    variantAria:'Твой вариант ответа', variantPole:'Твой вариант', zapomnit:'Запомнить',
    otkroetsya:'Ответ откроется здесь завтра — вернись на эту страницу.', sohranyon:'Твой вариант сохранён.',
    sohranyonOtkroetsya:'Твой вариант сохранён. Ответ откроется здесь завтра.',
    neSohranit:'Браузер не даёт сохранить вариант (приватный режим?). Ответ всё равно откроется завтра.',
    dney:{one:'день', few:'дня', many:'дней'},
    monr:['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'],
    mon:['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']
  };
  var S = window.MUSEUM_RETURN_STROKI || {};
  function t(k){ return S[k] || RU[k]; }
  var LANG = S.yazyk;
  function intl(m, d, opts) {
    try { return new Intl.DateTimeFormat(LANG, opts).format(new Date(Date.UTC(2024, m - 1, d || 1))); } catch (e) { return null; }
  }
  var DIM  = [31,29,31,30,31,30,31,31,30,31,30,31];

  var CSS = '' +
    '#return{margin:28px auto;max-width:760px;padding:0 16px}' +
    '#return .rt-box{background:rgba(233,227,211,.05);border:1px solid rgba(212,175,55,.3);' +
      'border-radius:14px;padding:16px 18px}' +
    '#return h2{font-family:Georgia,serif;font-weight:400;font-size:20px;margin:0 0 12px;color:var(--gold)}' +
    '#return .rt-part{padding:12px 0;border-top:1px solid rgba(233,227,211,.12)}' +
    '#return .rt-part:first-of-type{border-top:0;padding-top:0}' +
    '#return .rt-lbl{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--gold);' +
      'opacity:.85;margin-bottom:6px}' +
    '#return p{font-size:15px;line-height:1.55;margin:0}' +
    '#return .rt-days{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;padding:0;list-style:none}' +
    '#return .rt-days a,#return .rt-days span{display:inline-block;min-height:32px;line-height:32px;' +
      'padding:0 10px;border-radius:16px;font-size:13px;border:1px solid rgba(212,175,55,.45);' +
      'background:rgba(212,175,55,.12);color:var(--gold);text-decoration:none}' +
    '#return .rt-days .rt-now{background:var(--gold);color:#151310}' +
    '#return .rt-q{font-family:Georgia,serif;font-size:16px}' +
    '#return .rt-form{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}' +
    '#return .rt-form input{flex:1 1 180px;min-height:44px;padding:0 12px;border-radius:10px;' +
      'border:1px solid rgba(233,227,211,.3);background:rgba(0,0,0,.2);color:var(--txt);font:inherit;font-size:15px}' +
    '#return .rt-form button{min-height:44px;padding:0 16px;border-radius:10px;cursor:pointer;' +
      'border:1px solid var(--gold);background:rgba(212,175,55,.15);color:var(--gold);font:inherit;font-size:15px}' +
    '#return .rt-note{font-size:13px;opacity:.7;margin-top:8px}' +
    '#return .rt-ans{margin-top:10px;padding:10px 12px;border-left:3px solid var(--gold);' +
      'background:rgba(212,175,55,.08)}' +
    '#return .rt-src{font-size:12px;opacity:.6;margin-top:6px}';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function plural(n, one, few, many) {
    if (LANG && S.dney) {
      var kat = window.Intl && Intl.PluralRules ? new Intl.PluralRules(LANG).select(n) : 'other';
      return S.dney[kat] || S.dney.other;
    }
    var a = n % 10, b = n % 100;
    if (a === 1 && b !== 11) return one;
    if (a >= 2 && a <= 4 && (b < 10 || b >= 20)) return few;
    return many;
  }
  /* местная дата посетителя, а не UTC: «завтра» наступает у него в полночь */
  function localDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function human(key) {
    var p = key.split('-');
    return (LANG && intl(+p[0], +p[1], {day: 'numeric', month: 'long', timeZone: 'UTC'})) || (+p[1]) + ' ' + RU.monr[+p[0] - 1];
  }
  function month(m) { return (LANG && intl(m, 1, {month: 'long', timeZone: 'UTC'})) || RU.mon[m - 1]; }
  function sub(s, o) { return s.replace(/\{(\w+)\}/g, function (x, k) { return k in o ? o[k] : x; }); }
  function nextKey(key) {
    var m = +key.slice(0, 2), d = +key.slice(3, 5) + 1;
    if (d > DIM[m - 1]) { d = 1; m = m === 12 ? 1 : m + 1; }
    return pad(m) + '-' + pad(d);
  }

  /* localStorage бывает закрыт (Safari в приватном окне, запрет cookie) — тогда движок
     показывает то же самое, только не помнит визит: страница не должна падать */
  function load(k) {
    try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; }
  }
  function save(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  }

  function start() {
    var cal = window.MUSEUM_CALENDAR || {};
    var dated = cal.dated !== false;
    /* подпись дня: дата у датированного музея, номер единицы — у недатированного */
    var label = function (key) {
      var p = key.split('-');
      return dated ? human(key) : sub(t('denMesyac'), {n: +p[1], m: month(+p[0])});
    };
    /* следующий день: календарный +1 или следующая единица состава (без круга года:
       после последней единицы намёка нет — выдумывать «завтра» нельзя) */
    var after = function (key) {
      /* 29 февраля без карточки — завтра после 28-го 1 марта (невисокосный год, ревизия Р119) */
      if (dated) { var nk2 = nextKey(key); return nk2 === '02-29' && !(cal[nk2] && cal[nk2].t) ? '03-01' : nk2; }
      var ks = Object.keys(cal).filter(function (k) { return /^\d\d-\d\d$/.test(k); }).sort();
      for (var i = 0; i < ks.length; i++) if (ks[i] > key) return ks[i];
      return null;
    };
    var cfg = window.MUSEUM_RETURN || {};
    var attr = function (n) { return me && me.getAttribute('data-' + n); };
    var museum = attr('museum') || cfg.museum || document.documentElement.getAttribute('data-museum');
    var day = attr('day') || cfg.day || window.MUSEUM_CALENDAR_INITIAL;
    if (!museum || !/^\d\d-\d\d$/.test(day || '')) return;   // без ключа коллекции и дня — молчим

    var KEY = 'rc-return:' + museum;
    var st = load(KEY);
    st.days = st.days || {};
    st.riddles = st.riddles || {};
    var today = localDate(new Date());
    if (!st.days[day]) st.days[day] = today;

    var parts = [];

    /* 1. Коллекция открытых дней. Знаменатель — дни календаря со страницей: пустые слоты
       года не превращают коллекцию в «1 из 365». */
    var total = 0, hrefs = {};
    for (var k in cal) if (cal[k] && cal[k].href) { total++; hrefs[k] = cal[k].href; }
    var opened = Object.keys(st.days).sort();
    var n = opened.length;
    var chips = opened.map(function (k) {
      var t = cal[k] && cal[k].t ? cal[k].t : label(k);
      var chip = esc(label(k)) + ' · ' + esc(t);
      if (k === day) return '<li><span class="rt-now" aria-current="page">' + chip + '</span></li>';
      return hrefs[k] ? '<li><a href="' + esc(hrefs[k]) + '">' + chip + '</a></li>' : '<li><span>' + chip + '</span></li>';
    }).join('');
    parts.push('<div class="rt-part"><div class="rt-lbl">' + t('otkrytye') + '</div>' +
      '<p>' + esc(sub(t(total ? 'otkrytoIz' : 'otkryto'), {n: n, dney: plural(n, RU.dney.one, RU.dney.few, RU.dney.many), total: total})) + '</p>' +
      '<ul class="rt-days">' + chips + '</ul></div>');

    /* 2. Намёк на завтра — только из календаря. Поле tease (если задано) — короткий намёк
       без раскрытия; иначе заголовок дня ссылкой и его хук d (Сергей 17.10). */
    var nk = after(day), nx = nk && cal[nk];
    if (nx && nx.t) {
      /* Сергей 17.10: в намёке — название ссылкой на завтрашний день и его хук (если есть в календаре) */
      /* f1b: название с кавычками внутри («Тройка» — Василий Перов) вторых кавычек не получает */
      var name = /«/.test(nx.t) ? esc(nx.t) : '«' + esc(nx.t) + '»';
      var tease = nx.tease ? esc(nx.tease) : (nx.href ? '<a href="' + esc(nx.href) + '">' + name + '</a>' : name) +
        (nx.y ? ' <span>(' + esc(nx.y) + ')</span>' : '') + (nx.d ? '</p><p class="rt-hook">' + esc(nx.d) : '');
      parts.push('<div class="rt-part"><div class="rt-lbl">' +
        esc(dated ? sub(t('zavtraData'), {d: human(nk)}) : sub(t('zavtraDen'), {n: +nk.slice(3), m: month(+nk.slice(0, 2))})) + '</div>' +
        '<p>' + tease + '</p></div>');
    }

    /* 3. Загадка: день первого показа запоминается; ответ — с любого следующего дня */
    var r = cfg.riddle;
    if (r && r.q && r.a) {
      var rs = st.riddles[day] || (st.riddles[day] = {seen: today});
      var open = rs.seen < today;
      var html = '<div class="rt-part"><div class="rt-lbl">' + t('zagadka') + '</div>' +
        '<p class="rt-q">' + esc(r.q) + '</p>';
      if (open) {
        html += (rs.guess ? '<p class="rt-note">' + t('tvoyVariant') + ' ' + esc(rs.guess) + '</p>' : '') +
          '<div class="rt-ans"><p><b>' + t('otvet') + '</b> ' + esc(r.a) + '</p>' +
          (r.src ? '<p class="rt-src">' + t('istochnik') + ' ' + esc(r.src) + '</p>' : '') + '</div>';
      } else {
        html += '<form class="rt-form" action="#"><input id="rt-guess" name="guess" autocomplete="off" aria-label="' + esc(t('variantAria')) + '" placeholder="' + esc(t('variantPole')) + '" value="' + esc(rs.guess || '') + '">' +
          '<button type="submit">' + t('zapomnit') + '</button></form>' +
          '<p class="rt-note" id="rt-when">' + t('otkroetsya') +
          (rs.guess ? ' ' + t('sohranyon') : '') + '</p>';
      }
      parts.push(html + '</div>');
    }

    save(KEY, st);

    var box = document.getElementById('return');
    if (!box) {
      box = document.createElement('section');
      box.id = 'return';
      var calSec = document.getElementById('calendar');
      var anchor = calSec || document.getElementById('kuda-dalshe');
      if (anchor) anchor.parentNode.insertBefore(box, anchor);
      else (document.querySelector('main') || document.body).appendChild(box);
    }
    box.setAttribute('aria-labelledby', 'rt-title');

    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    box.innerHTML = '<div class="rt-box"><h2 id="rt-title">' + t('zagolovok') + '</h2>' + parts.join('') + '</div>';

    var form = box.querySelector('.rt-form');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = form.querySelector('input').value.trim().slice(0, 200);
      st.riddles[day].guess = v;
      var ok = save(KEY, st);
      box.querySelector('#rt-when').textContent = ok
        ? (v ? t('sohranyonOtkroetsya') : t('otkroetsya'))
        : t('neSohranit');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
