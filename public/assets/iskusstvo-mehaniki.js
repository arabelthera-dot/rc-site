/* Механики дня искусства (Р889, ярус 1) — DenIskusstvo; данные из карточки дня в window.RC_MEH.
 * M-16 «Найди деталь» — поиск на холсте зума (window.RC_ZV — вьюер OpenSeadragon) с таймером; без мыши — сетка 3×3 зон.
 * M-130 «Собери пазл» — плитки холста меняются местами: тап/Enter по двум плиткам или перетаскивание; уровни 3×3/4×4/6×6 — кнопками;
 *   «Собрать вместе» — расклад передаётся другу ссылкой (#pazl=…), без сервера.
 * M-30 «Ставка до ответа» — выбор до рассказа, сверка после него.
 * Ярус 2: «Судьба героя» — кто изображён и что с ним было потом; карточки открываются по одной, точка героя — на холсте зума.
 *   (Шторка эскиз→полотно M-47 — общий движок museum-firstlook.js, не здесь.)
 * M-134 «Расставь по порядку» — события в верную хронологию: тап по двум (палец, мышь), перетаскивание, Alt+стрелки; «Проверить».
 * M-29 «Композиция» — схема поверх полотна: слои (линии, центр, рама) включаются кнопкой, тапом по схеме, стрелками ←/→.
 * «Сравнение с мировой живописью» — русская картина рядом с западной: сначала ответ «чем иначе», потом разбор (+5 за верный).
 * Баллы — общий award() (museum-score.js), реестр ключей — ballyDnya (src/lib/den-razmetka.mjs): dt0…, pazl, stavka, sudba, poryadok, kompoziciya, sravnenie. */
(function () {
  var M = window.RC_MEH || {};
  var $ = function (id) { return document.getElementById(id); };
  var dat = function (k) { if (typeof window.award === 'function') window.award(k[0], k[1]); };

  /* ─ M-16 Найди деталь ─ */
  var D = M.detali;
  if (D && $('gstart')) {
    var g = { on: false, found: [], t: 0, timer: null, kbd: 0 };
    var celi = D.celi, AR = M.ar;
    var bar = $('gamebar'), task = $('gtask'), tm = $('gtime'), res = $('gres'), kb = $('gkbd');
    var ostalos = function () { return celi.filter(function (c, i) { return g.found.indexOf(i) < 0; }); };
    var sparks = function (vid) { document.querySelectorAll('#viewer .spark').forEach(function (e) { e.style.display = vid ? '' : 'none'; }); };
    var pokaz = function () {
      task.textContent = 'Найдите: ' + ostalos().map(function (c) { return c.n; }).join(', ');
      if (!kb) return;
      var sel = $('gkbd-cel');
      sel.innerHTML = '';
      celi.forEach(function (c, i) { if (g.found.indexOf(i) < 0) { var o = document.createElement('option'); o.value = i; o.textContent = c.n; sel.appendChild(o); } });
    };
    var nashel = function (i) {
      var c = celi[i], v = window.RC_ZV;
      g.found.push(i);
      dat(['dt' + i, 5]);
      if (v) {
        var r = document.createElement('div'); r.className = 'ring';
        v.addOverlay({ element: r, location: new OpenSeadragon.Point(c.x, c.y * AR) });
      }
      if (c.d) { $('zct').textContent = '✦ ' + c.n; $('zcx').textContent = c.d; $('zcard').style.display = 'block'; }
      pokaz();
      if (g.found.length === celi.length) konec(true);
    };
    var konec = function (pobeda) {
      g.on = false; clearInterval(g.timer); bar.style.display = 'none'; sparks(true);
      if (kb) kb.hidden = true;
      res.hidden = false;
      res.innerHTML = pobeda
        ? '<b style="color:var(--gold)">Все детали найдены — +' + celi.length * 5 + ' баллов.</b> Теперь вы видите картину так, как её задумал автор.'
        : 'Время вышло. Найдено: ' + g.found.length + ' из ' + celi.length + '. Золотые точки подскажут остальное — можно сыграть снова.';
      $('gstart').textContent = 'Сыграть ещё раз';
    };
    $('gstart').addEventListener('click', function () {
      var v = window.RC_ZV;
      g.on = true; g.t = D.sekund; res.hidden = true; sparks(false);
      document.querySelectorAll('#viewer .ring').forEach(function (e) { if (v) v.removeOverlay(e); });
      g.found = [];
      bar.style.display = 'flex'; tm.textContent = g.t; pokaz();
      if (kb) kb.hidden = false;
      $('zoomwrap').scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (v) v.viewport.goHome();
      clearInterval(g.timer);
      g.timer = setInterval(function () { g.t--; tm.textContent = g.t; if (g.t <= 0) konec(false); }, 1000);
    });
    var ozhidat = setInterval(function () {
      var v = window.RC_ZV; if (!v) return; clearInterval(ozhidat);
      v.addHandler('canvas-click', function (ev) {
        if (!g.on || !ev.quick) return;
        var p = v.viewport.pointFromPixel(ev.position), fx = p.x, fy = p.y / AR;
        // допуск — 6% стороны холста, но не меньше 22 px экрана (палец на телефоне)
        var dop = Math.max(0.06, 22 / v.viewport.getContainerSize().x / v.viewport.getZoom(true));
        celi.forEach(function (c, i) { if (g.found.indexOf(i) < 0 && Math.abs(fx - c.x) < dop && Math.abs(fy - c.y) < dop) nashel(i); });
      });
    }, 200);
    // без мыши: деталь из списка + одна из 9 зон (верх/середина/низ × лево/центр/право)
    if (kb) {
      kb.querySelectorAll('[data-zona]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!g.on) return;
          var i = Number($('gkbd-cel').value), c = celi[i], z = Number(b.dataset.zona);
          var zx = Math.min(2, Math.floor(c.x * 3)), zy = Math.min(2, Math.floor(c.y * 3));
          if (zy * 3 + zx === z) { $('gkbd-otvet').textContent = 'Верно: ' + c.n + '.'; nashel(i); }
          else $('gkbd-otvet').textContent = 'Не здесь — посмотрите на холст ещё раз.';
        });
      });
    }
  }

  /* ─ M-130 Пазл ─ три уровня 3×3 / 4×4 / 6×6 (Р909 п.20): кнопки #pazl-urovni пересобирают доску; баллы — один раз за день */
  var P = M.pazl, doska = $('pazl-doska');
  if (P && doska) {
    var n, kl, poryadok, vybr, sobran, zachteno = false, hody = 0, peredach = 0;
    var urovni = P.urovni || [{ n: P.setka, h2: P.h2 }];
    var risovat = function () {
      kl.forEach(function (b, mesto) {
        var kus = poryadok[mesto];
        b.style.backgroundPosition = (kus % n) * 100 / (n - 1) + '% ' + Math.floor(kus / n) * 100 / (n - 1) + '%';
        b.classList.toggle('na-meste', kus === mesto);
        b.classList.toggle('vybran', vybr === mesto);
        b.setAttribute('aria-label', 'Плитка ' + (mesto + 1) + (kus === mesto ? ', на месте' : ''));
      });
      $('pazl-schet').textContent = 'На месте: ' + poryadok.filter(function (v, k) { return v === k; }).length + ' из ' + n * n;
    };
    var obmen = function (a, b) {
      var t = poryadok[a]; poryadok[a] = poryadok[b]; poryadok[b] = t; vybr = null; hody++; risovat();
      if (!sobran && poryadok.every(function (v, k) { return v === k; })) {
        sobran = true;
        if (!zachteno) { zachteno = true; dat(['pazl', 15]); }
        doska.classList.add('sobran');
        $('pazl-itog').hidden = false;
        if (peredach && $('pazl-vmeste-msg')) { $('pazl-vmeste-msg').textContent = 'Собрали вместе: ' + hody + ' ходов, передач ' + peredach + '.'; $('pazl-vmeste-msg').hidden = false; }
      }
    };
    var sobrat = function (u, rasklad) {
      n = u.n; kl = []; poryadok = []; vybr = null; sobran = false;
      if (!rasklad) { hody = 0; peredach = 0; if ($('pazl-vmeste-msg')) $('pazl-vmeste-msg').hidden = true; }
      doska.innerHTML = ''; doska.classList.remove('sobran'); doska.classList.toggle('melko', n >= 6);
      doska.style.setProperty('--n', n);
      if ($('pazl-h2') && u.h2) $('pazl-h2').textContent = u.h2;
      $('pazl-itog').hidden = true;
      for (var i = 0; i < n * n; i++) poryadok.push(i);
      // перемешивание Фишера–Йетса; собранный с первого раза расклад перемешивается заново
      if (rasklad) poryadok = rasklad.slice();
      else do { for (var j = poryadok.length - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)), t = poryadok[j]; poryadok[j] = poryadok[r]; poryadok[r] = t; } }
      while (poryadok.every(function (v, k) { return v === k; }));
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
    };
    var knopki = $('pazl-urovni') ? $('pazl-urovni').querySelectorAll('button') : [];
    Array.prototype.forEach.call(knopki, function (k, i) {
      k.addEventListener('click', function () {
        Array.prototype.forEach.call(knopki, function (x) { x.setAttribute('aria-pressed', x === k ? 'true' : 'false'); });
        sobrat(urovni[i]);
      });
    });
    /* «Собрать вместе» (Р909 п.21, образец — Google Arts & Culture Puzzle Party): без своего сервера — ход передаётся ссылкой.
     * Расклад зашит в адрес после #: #pazl=<n>.<плитки base36>.<ходы>.<передачи>; друг открывает ссылку на своём телефоне и
     * продолжает с того же места. Адрес после # браузер на сервер не шлёт — сайт остаётся статическим. */
    var urovenN = function (k) { return urovni.filter(function (u) { return u.n === k; })[0]; };
    var kod = function () { return n + '.' + poryadok.map(function (v) { return v.toString(36); }).join('') + '.' + hody + '.' + (peredach + 1); };
    var izKoda = function (h) {
      var m = /^#pazl=(\d)\.([0-9a-z]+)\.(\d{1,5})\.(\d{1,4})$/.exec(h || ''), u = m && urovenN(Number(m[1]));
      if (!u || m[2].length !== u.n * u.n) return null;
      var r = m[2].split('').map(function (c) { return parseInt(c, 36); });
      if (r.slice().sort(function (a, b) { return a - b; }).some(function (v, k) { return v !== k; })) return null; // не перестановка — ссылка битая
      return { u: u, r: r, hody: Number(m[3]), peredach: Number(m[4]) };
    };
    var vybratKnopku = function (k) { Array.prototype.forEach.call(knopki, function (x) { x.setAttribute('aria-pressed', Number(x.dataset.n) === k ? 'true' : 'false'); }); };
    var vm = $('pazl-vmeste'), vmMsg = $('pazl-vmeste-msg');
    var soobshchit = function (t) { if (vmMsg) { vmMsg.textContent = t; vmMsg.hidden = false; } };
    if (vm) {
      vm.hidden = false;
      vm.addEventListener('click', function () {
        var url = location.origin + location.pathname + '#pazl=' + kod();
        var naMeste = poryadok.filter(function (v, k) { return v === k; }).length;
        var tekst = 'Собираем пазл вместе: на месте ' + naMeste + ' из ' + n * n + '. Твой ход.';
        if (navigator.share) { navigator.share({ title: document.title, text: tekst, url: url }).catch(function () {}); return; }
        var pole = $('pazl-vmeste-url');
        if (pole) { pole.value = url; pole.hidden = false; pole.select(); }
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { soobshchit('Ссылка скопирована — отправьте её другу: он продолжит с этого места.'); }, function () {});
        else soobshchit('Скопируйте ссылку и отправьте другу: он продолжит с этого места.');
      });
    }
    var prinyat = function () {
      var z = izKoda(location.hash);
      if (!z) return false;
      vybratKnopku(z.u.n); sobrat(z.u, z.r); hody = z.hody; peredach = z.peredach;
      soobshchit('Вам передали пазл: ходов сделано ' + hody + ', передач ' + peredach + '. Ваш ход.');
      if (poryadok.every(function (v, k) { return v === k; })) { sobran = true; doska.classList.add('sobran'); $('pazl-itog').hidden = false; }
      $('pazl').scrollIntoView();
      return true;
    };
    window.addEventListener('hashchange', prinyat);
    if (!prinyat()) sobrat(urovni.filter(function (u) { return u.vybran; })[0] || urovni[0]);
  }

  /* ─ M-30 Ставка до ответа ─ */
  var S = M.stavka, sv = $('stavka-varianty');
  if (S && sv) {
    var moya = null;
    sv.querySelectorAll('button').forEach(function (b, i) {
      b.addEventListener('click', function () {
        if (moya !== null) return;
        moya = i; b.classList.add('vybran');
        sv.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
        $('stavka-prinyata').hidden = false;
        $('stavka-sverka').hidden = false;
        $('stavka-moya').textContent = S.varianty[i];
      });
    });
    $('stavka-proverit').addEventListener('click', function () {
      var ok = moya === S.verno;
      if (ok) dat(['stavka', 5]);
      $('stavka-otvet').hidden = false;
      $('stavka-otvet').querySelector('b').textContent = ok ? 'Ставка сыграла — +5 баллов. ' : 'Ставка не сыграла. Верно: ' + S.varianty[S.verno] + '. ';
      this.hidden = true;
    });
  }
  /* ─ Судьба героя ─ без скрипта видны все карточки; со скриптом — первая, остальные по кнопке «Что было потом» */
  var SB = M.sudba, sbBox = $('sudba');
  if (SB && sbBox) {
    var paneli = sbBox.querySelectorAll('.sudba-geroy'), taby = sbBox.querySelectorAll('[role="tab"]');
    var vseOtkryty = function () {
      var ok = true;
      paneli.forEach(function (p) { if (p.querySelector('.sudba-k[hidden]')) ok = false; });
      if (ok) dat(['sudba', 5]);
    };
    paneli.forEach(function (p) {
      var kk = p.querySelectorAll('.sudba-k'), btn = p.querySelector('.sudba-dalshe'), n = 1;
      kk.forEach(function (k, i) { if (i > 0) k.hidden = true; });
      if (kk.length > 1) btn.hidden = false;
      btn.addEventListener('click', function () {
        var k = kk[n++]; k.hidden = false; k.classList.add('nov');
        if (n >= kk.length) { btn.hidden = true; vseOtkryty(); }
        else btn.focus();
      });
    });
    var vybrat = function (i) {
      taby.forEach(function (t, k) { t.setAttribute('aria-selected', k === i ? 'true' : 'false'); t.tabIndex = k === i ? 0 : -1; });
      paneli.forEach(function (p, k) { p.hidden = k !== i; });
    };
    taby.forEach(function (t, i) {
      t.addEventListener('click', function () { vybrat(i); });
      t.addEventListener('keydown', function (e) {
        var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1;
        if (j < 0 || j >= taby.length) return;
        e.preventDefault(); taby[j].focus(); vybrat(j);
      });
    });
    if (taby.length) vybrat(0);
    // «Показать на холсте»: к зуму, приблизить героя, обвести кольцом
    sbBox.querySelectorAll('.sudba-holst').forEach(function (b) {
      b.addEventListener('click', function () {
        var h = SB.geroi[Number(b.dataset.i)], v = window.RC_ZV, AR = M.ar;
        if (!v || h.x == null) return;
        $('zoomwrap').scrollIntoView({ behavior: 'smooth', block: 'center' });
        var pt = new OpenSeadragon.Point(h.x, h.y * AR);
        document.querySelectorAll('#viewer .ring.geroy').forEach(function (e) { v.removeOverlay(e); });
        var r = document.createElement('div'); r.className = 'ring geroy';
        v.addOverlay({ element: r, location: pt });
        v.viewport.panTo(pt, false); v.viewport.zoomTo(2.4);
      });
    });
  }

  /* ─ M-29 Композиция ─ без скрипта видны все слои и все пояснения; со скриптом — по одному слою */
  var KM = M.kompoziciya, km = $('kompoziciya');
  if (KM && km) {
    km.classList.add('km-js');
    var kb2 = km.querySelectorAll('.km-sloi button'), kg = km.querySelectorAll('.km-g'), kt = km.querySelectorAll('.km-t'), videl = {}, dano = false;
    var pokazSloy = function (i, vkl) {
      kb2[i].setAttribute('aria-pressed', vkl ? 'true' : 'false');
      kg[i].classList.toggle('on', vkl); kt[i].classList.toggle('on', vkl);
      if (vkl) videl[i] = 1;
      if (!dano && Object.keys(videl).length === KM.n) { dano = true; dat(['kompoziciya', 5]); $('km-itog').hidden = false; }
    };
    kb2.forEach(function (b, i) {
      b.addEventListener('click', function () { pokazSloy(i, b.getAttribute('aria-pressed') !== 'true'); });
      b.addEventListener('keydown', function (e) {
        var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1;
        if (j < 0 || j >= kb2.length) return;
        e.preventDefault(); kb2[j].focus();
      });
    });
    // тап или клик по линии/области на холсте — выделить её пояснение
    kg.forEach(function (g, i) {
      g.addEventListener('click', function () {
        kt.forEach(function (t, k) { t.classList.toggle('akcent', k === i); });
        kg.forEach(function (x, k) { x.classList.toggle('akcent', k === i); });
      });
    });
  }

  /* ─ M-134 Расставь по порядку ─ без скрипта список стоит в верном порядке; со скриптом — перемешан */
  var PR = M.poryadok, spisok = $('por-spisok');
  if (PR && spisok) {
    var li = Array.prototype.slice.call(spisok.children), pv = null, gotovo = false;
    do { for (var a = li.length - 1; a > 0; a--) { var b2 = Math.floor(Math.random() * (a + 1)), t2 = li[a]; li[a] = li[b2]; li[b2] = t2; } }
    while (li.every(function (e, k) { return Number(e.dataset.i) === k; }));
    var postroit = function (fokus) {
      li.forEach(function (e, k) {
        spisok.appendChild(e);
        e.classList.toggle('vybran', pv === k);
        e.querySelector('.por-b').setAttribute('aria-label', 'Место ' + (k + 1) + ': ' + e.querySelector('.por-t').textContent + (pv === k ? ', выбрано' : ''));
      });
      if (fokus != null) li[fokus].querySelector('.por-b').focus();
    };
    var pomenyat = function (x, y) {
      if (gotovo || x === y || y < 0 || y >= li.length) return;
      var t = li[x]; li[x] = li[y]; li[y] = t; pv = null;
      li.forEach(function (e) { e.classList.remove('verno', 'neverno'); });
      postroit(y);
    };
    li.forEach(function (e) {
      var btn = e.querySelector('.por-b');
      e.draggable = true;
      btn.addEventListener('click', function () {
        if (gotovo) return;
        var k = li.indexOf(e);
        if (pv === null) { pv = k; postroit(); } else if (pv === k) { pv = null; postroit(); } else pomenyat(pv, k);
      });
      btn.addEventListener('keydown', function (ev) {
        if (!ev.altKey || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return;
        ev.preventDefault(); var k = li.indexOf(e); pomenyat(k, ev.key === 'ArrowUp' ? k - 1 : k + 1);
      });
      e.addEventListener('dragstart', function (ev) { ev.dataTransfer.setData('text/plain', String(li.indexOf(e))); });
      e.addEventListener('dragover', function (ev) { ev.preventDefault(); });
      e.addEventListener('drop', function (ev) { ev.preventDefault(); pomenyat(Number(ev.dataTransfer.getData('text/plain')), li.indexOf(e)); });
    });
    postroit();
    $('por-proverit').addEventListener('click', function () {
      if (gotovo) return;
      var verno = 0;
      li.forEach(function (e, k) { var ok = Number(e.dataset.i) === k; if (ok) verno++; e.classList.toggle('verno', ok); e.classList.toggle('neverno', !ok); });
      if (verno === li.length) {
        gotovo = true; dat(['poryadok', 10]); spisok.classList.add('gotov');
        spisok.querySelectorAll('.por-kogda').forEach(function (k) { k.hidden = false; });
        $('por-schet').textContent = 'Всё по порядку — +10 баллов.';
        if ($('por-itog')) $('por-itog').hidden = false;
        this.hidden = true;
      } else $('por-schet').textContent = 'На своём месте: ' + verno + ' из ' + li.length + '. Поменяйте остальные и проверьте снова.';
    });
  }

  /* ─ Сравнение с мировой живописью ─ без скрипта разбор виден сразу; со скриптом — после ответа */
  var SR = M.sravnenie, srBox = $('sravnenie');
  if (SR && srBox) {
    srBox.classList.add('sr-js');
    var srV = $('sr-varianty'), srOtv = null;
    srV.querySelectorAll('button').forEach(function (b, i) {
      b.addEventListener('click', function () {
        if (srOtv !== null) return;
        srOtv = i;
        var ok = i === SR.verno;
        srV.querySelectorAll('button').forEach(function (x, k) {
          x.disabled = true;
          if (k === SR.verno) x.classList.add('verno');
          else if (k === i) x.classList.add('neverno');
        });
        if (ok) dat(['sravnenie', 5]);
        $('sr-itog').textContent = ok ? 'Верно — +5 баллов.' : 'Не совсем. Верно: ' + SR.varianty[SR.verno] + '.';
        $('sr-razbor').classList.add('on');
      });
    });
  }
})();
