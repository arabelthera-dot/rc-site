/* Раскраска картины дня (Р909 п.19) — DenIskusstvo, блок #raskraska. Данные — window.RC_RASKRASKA
   (src/lib/raskraska.mjs): карта областей PNG (номер = R + 256·G), 8 красок картины, цвет и точка номера каждой области.
   Образец — Google Arts & Culture «Art Coloring Book». Нажал краску, нажал область — область залита. */
(function () {
  var R = window.RC_RASKRASKA, cv = document.getElementById('rsk-holst');
  if (!R || !cv || !cv.getContext) return;
  var ctx = cv.getContext('2d'), W = R.w, H = R.h, N = R.cveta.length, S = W * H;
  var pal = R.palitra.map(function (h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; });
  var ids, gran, buf, pl = new Float64Array(N + 1), zal = new Int8Array(N + 1), vybor = 0, nomera = true, podskazka = false;
  var schet = document.getElementById('rsk-schet'), blok = document.getElementById('raskraska');
  zal.fill(-1);
  var img = new Image();
  img.onload = function () {
    var t = document.createElement('canvas'); t.width = W; t.height = H;
    var c = t.getContext('2d'); c.drawImage(img, 0, 0);
    var p = c.getImageData(0, 0, W, H).data, i, x, y, k;
    ids = new Uint16Array(S); gran = new Uint8Array(S);
    for (i = 0; i < S; i++) { ids[i] = p[i * 4] + 256 * p[i * 4 + 1]; pl[ids[i]]++; }
    // контур в 2 пикселя: метятся обе стороны границы
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      k = y * W + x;
      if (x + 1 < W && ids[k + 1] !== ids[k]) { gran[k] = 1; gran[k + 1] = 1; }
      if (y + 1 < H && ids[k + W] !== ids[k]) { gran[k] = 1; gran[k + W] = 1; }
    }
    buf = ctx.createImageData(W, H);
    blok.classList.add('gotovo');
    risovat(nomera); itog();
  };
  img.src = R.png;

  function risovat(sNomerami) {
    var d = buf.data, i, j, c;
    for (i = 0; i < S; i++) {
      j = i * 4;
      if (gran[i]) { d[j] = 74; d[j + 1] = 66; d[j + 2] = 60; }
      else if ((c = zal[ids[i]]) >= 0) { d[j] = pal[c][0]; d[j + 1] = pal[c][1]; d[j + 2] = pal[c][2]; }
      else { d[j] = 250; d[j + 1] = 248; d[j + 2] = 243; }
      d[j + 3] = 255;
    }
    ctx.putImageData(buf, 0, 0);
    if (!sNomerami) return;
    // номер краски — в незалитых областях; на телефоне холст меньше — шрифт крупнее в точках холста
    var fs = Math.round(Math.max(12, Math.min(22, 12 * W / (cv.clientWidth || W))));
    ctx.font = '600 ' + fs + 'px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#6f655c';
    for (var n = 1; n <= N; n++) {
      var m = R.metki[n - 1];
      if (m && zal[n] < 0) ctx.fillText(String(R.cveta[n - 1] + 1), m[0], m[1]);
    }
  }

  function oblastey(n) { return n % 10 === 1 && n % 100 !== 11 ? 'области' : 'областей'; }
  function itog() {
    var zality = 0, verno = 0;
    for (var n = 1; n <= N; n++) {
      if (zal[n] >= 0) zality++;
      if (zal[n] === R.cveta[n - 1]) verno += pl[n];
    }
    var pr = Math.round(100 * verno / S);
    var t = 'Раскрашено ' + zality + ' из ' + N + ' ' + oblastey(N) + '. В цветах художника — ' + pr + '% картины.';
    if (pr >= 90 && !podskazka) { t = 'Почти как у художника: ' + pr + '% картины в его цветах. Сохрани свою картину.'; }
    schet.textContent = t;
  }

  cv.addEventListener('click', function (e) {
    if (!ids) return;
    var r = cv.getBoundingClientRect();
    var x = Math.min(W - 1, Math.max(0, Math.floor((e.clientX - r.left) * W / r.width)));
    var y = Math.min(H - 1, Math.max(0, Math.floor((e.clientY - r.top) * H / r.height)));
    var id = ids[y * W + x];
    if (!id) return;
    zal[id] = zal[id] === vybor ? -1 : vybor;
    risovat(nomera); itog();
  });

  var kraski = blok.querySelectorAll('.rsk-kraska');
  Array.prototype.forEach.call(kraski, function (b) {
    b.addEventListener('click', function () {
      vybor = +b.getAttribute('data-i');
      Array.prototype.forEach.call(kraski, function (o) { o.setAttribute('aria-checked', o === b ? 'true' : 'false'); });
    });
  });

  function knopka(id, f) { var b = document.getElementById(id); if (b) b.addEventListener('click', function () { f(b); }); }
  function nazhata(b, v) { b.setAttribute('aria-pressed', v ? 'true' : 'false'); }
  // Р928 п.8: на телефоне области мелкие — холст крупнее и листается пальцем; кнопка «Крупнее» включает и выключает
  var ramka = cv.closest('.rsk-ramka'), kr = document.getElementById('rsk-krupno');
  function krupno(v) { if (ramka) ramka.classList.toggle('krupno', v); if (kr) nazhata(kr, v); }
  if (window.matchMedia && matchMedia('(max-width: 600px)').matches) krupno(true);
  knopka('rsk-krupno', function () { krupno(!ramka.classList.contains('krupno')); });
  knopka('rsk-nomera', function (b) { nomera = !nomera; nazhata(b, nomera); risovat(nomera); });
  knopka('rsk-podsmotret', function (b) {
    var p = document.getElementById('rsk-podlinnik'), v = p.hidden;
    if (v && !p.getAttribute('src')) p.setAttribute('src', p.getAttribute('data-src'));
    p.hidden = !v; nazhata(b, v);
  });
  knopka('rsk-hudozhnik', function () {
    for (var n = 1; n <= N; n++) zal[n] = R.cveta[n - 1];
    podskazka = true; risovat(nomera); itog();
  });
  knopka('rsk-snachala', function () { zal.fill(-1); podskazka = false; risovat(nomera); itog(); });
  knopka('rsk-sohranit', function () {
    if (!ids) return;
    risovat(false);
    cv.toBlob(function (blob) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = R.imya;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      risovat(nomera);
    });
  });
  window.addEventListener('resize', function () { if (ids) risovat(nomera); });
})();
