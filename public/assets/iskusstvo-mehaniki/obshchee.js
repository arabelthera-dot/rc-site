/* Общее для механик дня искусства (Р889) — DenIskusstvo; грузится раньше файлов механик (<поле>.js).
 * Данные из карточки дня — window.RC_MEH, строки интерфейса — window.RC_MEH_STROKI (словарь src/data/stroki-mehanik/<язык>.json, Р902).
 * s('detali.vremya', { n: 2, m: 5 }) — строка словаря, {n}/{m} заменяются значениями.
 * Баллы — общий award() (museum-score.js), реестр ключей — ballyDnya (src/lib/den-razmetka.mjs): dt0…, pazl, stavka, sudba, poryadok, kompoziciya, sravnenie. */
(function () {
  var S = window.RC_MEH_STROKI || {};
  window.RC_MEHI = {
    M: window.RC_MEH || {},
    $: function (id) { return document.getElementById(id); },
    dat: function (k) { if (typeof window.award === 'function') window.award(k[0], k[1]); },
    s: function (k, v) {
      var t = S[k];
      if (t == null) return k;
      return v ? t.replace(/\{(\w+)\}/g, function (m, x) { return x in v ? v[x] : m; }) : t;
    }
  };
})();
