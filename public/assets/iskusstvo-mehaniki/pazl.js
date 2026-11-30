/* @mehanika pole=pazl nazvanie=Собери пазл картины
 * «Собери пазл» — плитки холста меняются местами: тап/Enter по двум плиткам или перетаскивание.
 * Общее (RC_MEH, $, award, строки) — obshchee.js; номер механики — src/data/mehaniki-iskusstvo.json (scripts/gen-registry-mehaniki.mjs). */
(function () {
  var H = window.RC_MEHI, M = H.M, $ = H.$, dat = H.dat, s = H.s;

  /* ─ Пазл ─ */
  var P = M.pazl, doska = $('pazl-doska');
  if (P && doska) {
    var n = P.setka, kl = [], poryadok = [], vybr = null, sobran = false;
    for (var i = 0; i < n * n; i++) poryadok.push(i);
    // перемешивание Фишера–Йетса; собранный с первого раза расклад перемешивается заново
    do { for (var j = poryadok.length - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)), t = poryadok[j]; poryadok[j] = poryadok[r]; poryadok[r] = t; } }
    while (poryadok.every(function (v, k) { return v === k; }));
    var risovat = function () {
      kl.forEach(function (b, mesto) {
        var kus = poryadok[mesto];
        b.style.backgroundPosition = (kus % n) * 100 / (n - 1) + '% ' + Math.floor(kus / n) * 100 / (n - 1) + '%';
        b.classList.toggle('na-meste', kus === mesto);
        b.classList.toggle('vybran', vybr === mesto);
        b.setAttribute('aria-label', s('pazl.plitka', { n: mesto + 1 }) + (kus === mesto ? s('pazl.na-meste') : ''));
      });
      $('pazl-schet').textContent = s('pazl.schet', { n: poryadok.filter(function (v, k) { return v === k; }).length, m: n * n });
    };
    var obmen = function (a, b) {
      var t = poryadok[a]; poryadok[a] = poryadok[b]; poryadok[b] = t; vybr = null; risovat();
      if (!sobran && poryadok.every(function (v, k) { return v === k; })) {
        sobran = true; dat(['pazl', 15]);
        doska.classList.add('sobran');
        $('pazl-itog').hidden = false;
      }
    };
    poryadok.forEach(function (x, mesto) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pz'; b.draggable = true;
      b.style.backgroundImage = 'url(' + P.src + ')'; b.style.backgroundSize = n * 100 + '% ' + n * 100 + '%';
      b.addEventListener('click', function () {
        if (sobran) return;
        if (vybr === null) { vybr = mesto; risovat(); } else if (vybr === mesto) { vybr = null; risovat(); } else obmen(vybr, mesto);
      });
      b.addEventListener('dragstart', function (e) { vybr = mesto; e.dataTransfer.setData('text/plain', String(mesto)); });
      b.addEventListener('dragover', function (e) { e.preventDefault(); });
      b.addEventListener('drop', function (e) { e.preventDefault(); var ot = Number(e.dataTransfer.getData('text/plain')); if (!sobran && ot !== mesto) obmen(ot, mesto); });
      doska.appendChild(b); kl.push(b);
    });
    risovat();
  }

})();
