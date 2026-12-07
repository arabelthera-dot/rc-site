/* Карточка-итог дня (свод анализа искусства 29.11, 3.2 и «Добавить» 2–3; как итог-квадратики Wordle) — шаблон DenIskusstvo.
 * Данные — window.RC_ITOG_DNYA {igry: [{k, n, t}], s: {строки}}: игры дня из реестра баллов ballyDnya (src/lib/den-razmetka.mjs),
 * k — ключ award() (n > 1 — ключи k0…k{n-1}: детали dt0…, вопросы викторины q0…), t — название игры из словаря строк.
 * Что набрано — museumScore.est() (museum-score.js): счёт помнится до полуночи (pomnit), поэтому карточка та же после перезагрузки.
 * Карточка — в блоке «Итог дня» (#result): по строке на игру, квадрат на попытку — набрано или нет; ответов в ней нет.
 * «Поделиться итогом дня» — Web Share (телефон), где его нет — копирование в буфер; не скопировалось — текст в строке статуса. */
(function (w, d) {
  var C = w.RC_ITOG_DNYA, res = d.getElementById('result');
  if (!C || !res || !w.museumScore || !w.museumScore.est) return;
  var S = C.s || {}, wrap = res.querySelector('.wrap') || res, box = null;

  function kluchi(g) { if (g.n <= 1) return [g.k]; var a = []; for (var i = 0; i < g.n; i++) a.push(g.k + i); return a; }
  function stroki() {
    return C.igry.map(function (g) { return { t: g.t, kv: kluchi(g).map(function (k) { return w.museumScore.est(k); }) }; });
  }
  function zagolovok() {
    var k = d.getElementById('rc-kartina-dnya'), j = null;
    try { j = k && JSON.parse(k.textContent); } catch (e) {}
    var h1 = d.querySelector('h1'), zag = j && j.chto || (h1 ? h1.textContent.replace(/\s+/g, ' ').trim() : '');
    return (j && j.den ? (S.vrc || '{d}').replace('{d}', j.den) : S.rc || '') + (zag ? ': ' + zag : '');
  }
  function tekst(r) {
    return [zagolovok()].concat(r.map(function (x) {
      return x.t + ' ' + x.kv.map(function (v) { return v ? '🟩' : '⬜'; }).join('');
    }), ['⭐ ' + w.museumScore.value() + ' / 100']).join('\n');
  }
  function kopirovat(s) {
    if (navigator.clipboard && w.isSecureContext) return navigator.clipboard.writeText(s);
    return Promise.reject();
  }
  function podelitsya() {
    var st = box.querySelector('.itd-st'), url = location.origin + location.pathname, t = tekst(stroki());
    st.textContent = '';
    var kop = function () {
      kopirovat(t + '\n' + url).then(function () { st.textContent = S.skop || ''; }, function () { st.textContent = t + ' ' + url; });
    };
    if (!navigator.share) return kop();
    navigator.share({ title: d.title, text: t, url: url }).catch(function (e) { if (e && e.name !== 'AbortError') kop(); });
  }
  function risovat() {
    if (w.museumScore.raw() <= 0) return;  // ни одной награды — карточки нет
    if (!box) {
      box = d.createElement('div'); box.className = 'itd'; box.id = 'itog-dnya';
      box.innerHTML = '<div class="itd-zag"></div><ul class="itd-igry"></ul><div class="itd-ball"></div>'
        + '<div class="itd-knopki"><button type="button" class="btn gold itd-otpr"></button><span class="itd-st" role="status" aria-live="polite"></span></div>'
        + '<p class="itd-pomnit"></p>';
      box.querySelector('.itd-zag').textContent = S.zag || '';
      box.querySelector('.itd-otpr').textContent = S.knopka || '';
      box.querySelector('.itd-pomnit').textContent = S.pomnit || '';
      box.querySelector('.itd-otpr').addEventListener('click', podelitsya);
      var dr = wrap.querySelector('.day-result');
      wrap.insertBefore(box, dr ? dr.nextSibling : null);
    }
    var ul = box.querySelector('.itd-igry'); ul.textContent = '';
    stroki().forEach(function (x) {
      var li = d.createElement('li'), nm = d.createElement('span'), kv = d.createElement('span');
      nm.className = 'itd-t'; nm.textContent = x.t; kv.className = 'itd-kv';
      var est = 0;
      x.kv.forEach(function (v) { var i = d.createElement('i'); if (v) { i.className = 'on'; est++; } kv.appendChild(i); });
      kv.setAttribute('aria-label', est + ' / ' + x.kv.length);
      li.appendChild(nm); li.appendChild(kv); ul.appendChild(li);
    });
    box.querySelector('.itd-ball').textContent = '⭐ ' + w.museumScore.value() + ' / 100';
  }
  d.addEventListener('rc-schet', risovat);
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', risovat); else risovat();
})(window, document);
