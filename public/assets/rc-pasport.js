/* «Паспорт» на календаре музея (Р975 п.18, 01.12.2026; образец — штампы «Passport To Your National Parks»
 * с 1986 года и Achievements у Google Arts & Culture). Без имён, без сервера, без cookie.
 *
 * Данные — те же «Открытые дни», что ведёт museum-return.js на странице дня:
 *   localStorage['rc-return:<музей>'] = {days: {'ММ-ДД': 'ГГГГ-ММ-ДД' — дата первого открытия}}.
 * Открытый день получает в клетке календаря штамп (класс rc-shtamp, вид — rc-pasport.css, вёрсткой, не картинкой — Р18),
 * под строкой «Заполнено дней» встаёт «Открыто N из 365». Открытых дней нет или localStorage закрыт — скрипт
 * ничего не трогает: календарь как без него, байт в байт.
 *
 * Подключение — calendar.astro, после движка календаря (museum-calendar-page.js):
 *   <script defer src="…/assets/rc-pasport.js" data-museum="iskusstvo"></script>
 * Движок строит сетку по DOMContentLoaded; штампы ставим после него — на готовую сетку. */
(function (d) {
  'use strict';
  var me = d.currentScript, museum = me && me.getAttribute('data-museum');
  if (!museum) return;

  function otkrytye() {
    var st;
    try { st = JSON.parse(localStorage.getItem('rc-return:' + museum)) || {}; } catch (e) { return {}; }
    var dni = st.days && typeof st.days === 'object' ? st.days : {}, vse = {};
    Object.keys(dni).forEach(function (k) { if (/^\d\d-\d\d$/.test(k)) vse[k] = String(dni[k] || ''); });
    return vse;
  }
  // ГГГГ-ММ-ДД → ДД.ММ.ГГГГ, как дата на штампе парка
  function data(s) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; }

  function start() {
    var host = d.getElementById('calyear');
    if (!host) return;
    var dni = otkrytye(), n = Object.keys(dni).length;
    if (!n) return;
    host.querySelectorAll('.cday[data-k]').forEach(function (b) {
      var k = b.getAttribute('data-k');
      if (!(k in dni)) return;
      b.classList.add('rc-shtamp');
      var dt = data(dni[k]);
      if (b.title) b.title += ' · открыт' + (dt ? ' ' + dt : '');
    });
    var stroka = d.createElement('div');
    stroka.className = 'rc-pasport';
    stroka.innerHTML = '<span class="rc-pasport-znak" aria-hidden="true"></span><span class="rc-pasport-t">Открыто <b>'
      + Math.min(n, 365) + '</b> из 365</span>';
    var stat = host.querySelector('.calstat');
    if (stat) stat.insertAdjacentElement('afterend', stroka); else host.insertBefore(stroka, host.firstChild);
  }

  // defer-скрипт исполняется при readyState «interactive», но ДО DOMContentLoaded — раньше движка, который потом
  // перестроит сетку и сотрёт штампы. Поэтому ждём DOMContentLoaded (слушатель движка зарегистрирован раньше и
  // сработает первым); вставили скрипт позже — дожидаемся load. Один раз.
  var bylo = false;
  function odinRaz() { if (!bylo) { bylo = true; start(); } }
  if (d.readyState === 'complete') odinRaz();
  else { d.addEventListener('DOMContentLoaded', odinRaz); window.addEventListener('load', odinRaz); }
})(document);
