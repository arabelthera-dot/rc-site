/* «Русская цивилизация» — ежедневная привычка возвращаться (Р289 п.1). Без имён, без сервера, без cookie.
 *
 * Подключает сборка только при включённом флаге (src/lib/privychka.mjs): страницы дней и узел /segodnya/<ММ-ДД>/.
 * 1. «Поделиться итогом» — игры шлют событие страницы rc-igra (как для счёта игр, rc-igra-schet.js):
 *      document.dispatchEvent(new CustomEvent('rc-igra', {detail: {e: 'vyigral' | 'proigral', igra: '…', el?: узел игры}}))
 *    После исхода под игрой встаёт одна кнопка: текст-итог без ответа игры + ссылка на этот день.
 *    Web Share (телефон), где его нет — копирование в буфер.
 * 2. «Ты с нами N дней подряд» — даты заходов (только даты, до 400) в localStorage этого браузера.
 *    Серия мягкая: один пропущенный день её не обрывает (пропуск не засчитывается, но и не обнуляет).
 *    Показывается с двух дней, в строке .rc-pv-seriya блока «Завтра в музеях».
 *    Вехи 7/30/100/365 (Р975 п.17, как празднование вех у Duolingo): в этот день вместо строки — отметка вёрсткой
 *    (Р18) и кнопка «Поделиться». Тексты только русские: на странице не lang="ru" — обычная строка серии.
 * localStorage закрыт (приватное окно) — серии нет, страница не ломается.
 */
(function (w, d) {
  'use strict';
  var KEY = 'rc-privychka', MES = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа',
    'сентября', 'октября', 'ноября', 'декабря'];
  var den = /\/den(?:-shablon)?\/(\d\d)-(\d\d)\/?$/.exec(location.pathname);

  // ── серия ──
  function ymd(t) { var x = new Date(t); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function dniMezhdu(a, b) { return Math.round((new Date(a + 'T12:00') - new Date(b + 'T12:00')) / 864e5); }
  function plural(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; }
  function seriya() {
    var s, today = ymd(Date.now());
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return 0; }
    var dni = (Array.isArray(s.dni) ? s.dni : []).filter(function (x) { return /^\d{4}-\d\d-\d\d$/.test(x) && x <= today; });
    if (dni.indexOf(today) < 0) dni.push(today);
    dni.sort(); dni = dni.slice(-400);  // 400 — чтобы серия могла дойти до вехи 365
    try { localStorage.setItem(KEY, JSON.stringify({ dni: dni })); } catch (e) { return 0; }
    prosimNeStirat();
    var n = 1;
    for (var i = dni.length - 1; i > 0; i--) { if (dniMezhdu(dni[i], dni[i - 1]) <= 2) n++; else break; }
    return n;
  }
  // Перенос прогресса (п.496, src/lib/perenos.mjs): блок с data-rc-persist — один раз просим браузер
  // не стирать данные сайта (Safari чистит localStorage через 7 дней без захода). Флага нет — не зовём.
  function prosimNeStirat() {
    if (!d.querySelector('[data-rc-persist]') || !navigator.storage || !navigator.storage.persist) return;
    try { if (localStorage.getItem('rc-persist')) return; localStorage.setItem('rc-persist', '1'); } catch (e) { return; }
    navigator.storage.persist().catch(function () {});
  }
  var VEHI = { 7: 'Неделя с музеями', 30: 'Месяц с музеями', 100: 'Сто дней с музеями', 365: 'Год с музеями' };
  function pokazatSeriyu() {
    var n = seriya(), p = d.querySelector('.rc-pv-seriya');
    if (!p || n < 2) return;
    if (VEHI[n] && /^ru\b/i.test(d.documentElement.lang || 'ru')) pokazatVehu(p, VEHI[n]);
    else p.textContent = 'Ты с нами ' + n + ' ' + plural(n, 'день', 'дня', 'дней') + ' подряд. Один пропущенный день серию не обрывает.';
    p.hidden = false;
    var s = p.closest('.rc-privychka'); if (s) s.hidden = false;
  }

  function pokazatVehu(p, veha) {
    p.className += ' rc-pv-veha';
    p.innerHTML = '<span class="rc-pv-veha-tekst"></span><button type="button" class="rc-pv-knopka">Поделиться</button>'
      + '<span class="rc-pv-status" role="status" aria-live="polite"></span>';
    p.firstChild.textContent = veha;
    var t = veha + ' — каждый день новое в «Русской цивилизации».', url = location.origin + location.pathname;
    p.children[1].addEventListener('click', function () { podelitsya(t, url, p.lastChild); });
  }

  // ── поделиться итогом игры ──
  var lastClick;
  d.addEventListener('click', function (ev) { lastClick = ev.target; }, true);
  var sdelano = {};
  function uzelIgry(x) {
    var el = x.el && x.el.nodeType === 1 ? x.el : lastClick && lastClick.closest && lastClick.closest('section, #game, #games, #quiz');
    return el || d.querySelector('#game, #games, #quiz, section.block[class*="igra"]');
  }
  function tekst(pobeda) {
    var h1 = d.querySelector('h1'), zag = h1 ? h1.textContent.replace(/\s+/g, ' ').trim() : '';
    var kogda = den ? +den[2] + ' ' + MES[+den[1] - 1] : '';
    return (kogda ? kogda + ' в «Русской цивилизации»' : '«Русская цивилизация»') + (zag ? ': ' + zag : '') + '. '
      + (pobeda ? 'Игра дня пройдена — а ты сможешь?' : 'Игра дня в этот раз не далась — попробуй ты.');
  }
  function kopirovat(s) {
    if (navigator.clipboard && w.isSecureContext) return navigator.clipboard.writeText(s);
    return new Promise(function (ok, no) {
      var t = d.createElement('textarea'); t.value = s; t.setAttribute('readonly', ''); t.className = 'rc-pv-skryto';
      d.body.appendChild(t); t.select();
      try { d.execCommand('copy') ? ok() : no(); } catch (e) { no(e); } finally { t.remove(); }
    });
  }
  // Web Share (телефон), где его нет — копирование в буфер; не скопировалось — текст со ссылкой в строке статуса.
  function podelitsya(t, url, st) {
    st.textContent = '';
    if (navigator.share) {
      navigator.share({ title: d.title, text: t, url: url }).catch(function (e) { if (e && e.name !== 'AbortError') kop(); });
    } else kop();
    function kop() {
      kopirovat(t + ' ' + url).then(function () { st.textContent = 'Скопировано — вставь в сообщение.'; },
        function () { st.textContent = t + ' ' + url; });
    }
  }
  d.addEventListener('rc-igra', function (ev) {
    var x = ev.detail || {};
    if (x.e !== 'vyigral' && x.e !== 'proigral') return;
    if (d.getElementById('rc-kartina-dnya')) return;  // день с личным следом: итог — карточкой «Моя картина дня» (rc-lichnyy-sled.js)
    var igra = String(x.igra || 'igra'), uzel = uzelIgry(x);
    if (!uzel || !uzel.parentNode) return;
    var url = location.origin + location.pathname, txt = tekst(x.e === 'vyigral');
    var box = sdelano[igra];
    if (!box) {
      box = d.createElement('div'); box.className = 'rc-pv-itog';
      box.innerHTML = '<button type="button" class="rc-pv-knopka">Поделиться итогом</button><span class="rc-pv-status" role="status" aria-live="polite"></span>';
      uzel.parentNode.insertBefore(box, uzel.nextSibling);
      sdelano[igra] = box;
      box.firstChild.addEventListener('click', function () { podelitsya(box.getAttribute('data-txt'), url, box.lastChild); });
    }
    box.setAttribute('data-txt', txt);  // повторная партия — итог последней
  });

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', pokazatSeriyu); else pokazatSeriyu();
})(window, document);
