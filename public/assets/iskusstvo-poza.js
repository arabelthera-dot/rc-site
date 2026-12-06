/* «Живая картина» — повторите позу героя (перечень п.18) — DenIskusstvo, блок #poza. Данные — window.RC_POZA
   (src/lib/poza.mjs): картина дня и строки. Образец — Getty Museum Challenge: картина просвечивает поверх камеры,
   посетитель встаёт как герой, снимок кладётся рядом с картиной и сохраняется на это устройство. Сервера нет. */
(function () {
  var P = window.RC_POZA, blok = document.getElementById('poza');
  if (!P || !blok) return;
  var $ = function (id) { return document.getElementById(id); };
  var video = $('pz-kamera'), prizrak = $('pz-prizrak'), scena = $('pz-scena'), holst = $('pz-ryadom'), status = $('pz-status');
  var fail = $('pz-fail'), polzunok = $('pz-prozrachnost'), otrazit = $('pz-otrazit'), schet = $('pz-schet');
  var potok = null, zerkalo = true, kartina = new Image(), snimok = null, taymer = null;
  kartina.src = P.src;
  var skazat = function (t) { status.textContent = t; };
  var pokazat = function (id, da) { $(id).hidden = !da; };

  function stop() {
    if (potok) potok.getTracks().forEach(function (t) { t.stop(); });
    potok = null; video.srcObject = null;
  }

  function sostoyanie(s) { // 'start' | 'kamera' | 'gotovo'
    blok.setAttribute('data-sost', s);
    pokazat('pz-scena', s === 'kamera'); pokazat('pz-ryadom', s === 'gotovo');
    pokazat('pz-vkl', s !== 'kamera'); pokazat('pz-snyat', s === 'kamera'); pokazat('pz-upr', s === 'kamera');
    pokazat('pz-sohranit', s === 'gotovo'); pokazat('pz-eshche', s === 'gotovo');
  }

  // кадр камеры или фото — по центру под пропорцию картины (как object-fit: cover), с отражением, если оно включено
  function vrezat(ist, iw, ih, ctx, x, y, w, h, otr) {
    var k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
    ctx.save();
    if (otr) { ctx.translate(x + w, y); ctx.scale(-1, 1); x = 0; y = 0; }
    ctx.drawImage(ist, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
    ctx.restore();
  }

  // картина и снимок рядом: книжная картина — слева и справа, альбомная — сверху и снизу; надписей нет (Р18)
  function ryadom(ist, iw, ih, otr) {
    var vbok = P.w <= P.h, w = vbok ? 720 : 1080, h = Math.round(w * P.h / P.w), z = 16;
    holst.width = vbok ? 2 * w + 3 * z : w + 2 * z;
    holst.height = vbok ? h + 2 * z : 2 * h + 3 * z;
    var ctx = holst.getContext('2d');
    ctx.fillStyle = '#faf8f3'; ctx.fillRect(0, 0, holst.width, holst.height);
    ctx.drawImage(kartina, z, z, w, h);
    vrezat(ist, iw, ih, ctx, vbok ? w + 2 * z : z, vbok ? z : h + 2 * z, w, h, otr);
    snimok = true;
    sostoyanie('gotovo'); skazat(P.s.gotovo);
  }

  $('pz-vkl').addEventListener('click', function () {
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { skazat(P.s.netKamery); fail.click(); return; }
    md.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } }, audio: false }).then(function (s) {
      potok = s; video.srcObject = s; video.play();
      sostoyanie('kamera'); skazat(P.s.kadr);
    }).catch(function () { skazat(P.s.netKamery); });
  });

  $('pz-snyat').addEventListener('click', function () {
    if (taymer || !potok) return;
    var n = 3; schet.textContent = n; schet.hidden = false;
    taymer = setInterval(function () {
      n--;
      if (n > 0) { schet.textContent = n; return; }
      clearInterval(taymer); taymer = null; schet.hidden = true;
      ryadom(video, video.videoWidth, video.videoHeight, zerkalo);
      stop();
    }, 1000);
  });

  fail.addEventListener('change', function () {
    var f = fail.files && fail.files[0];
    if (!f) return;
    var im = new Image(), url = URL.createObjectURL(f);
    im.onload = function () { stop(); ryadom(im, im.naturalWidth, im.naturalHeight, false); URL.revokeObjectURL(url); fail.value = ''; };
    im.src = url;
  });

  polzunok.addEventListener('input', function () { prizrak.style.opacity = polzunok.value / 100; });
  otrazit.addEventListener('click', function () {
    zerkalo = !zerkalo; otrazit.setAttribute('aria-pressed', zerkalo ? 'true' : 'false');
    video.classList.toggle('zerkalo', zerkalo);
  });

  $('pz-sohranit').addEventListener('click', function () {
    if (!snimok) return;
    holst.toBlob(function (blob) {
      var file = window.File && new File([blob], P.imya, { type: 'image/jpeg' });
      // на телефоне — «Поделиться» с файлом (сохранить в галерею или отправить), где нельзя — скачать
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(function () {});
        return;
      }
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = P.imya;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }, 'image/jpeg', 0.9);
  });

  $('pz-eshche').addEventListener('click', function () { snimok = null; sostoyanie('start'); skazat(''); $('pz-vkl').click(); });

  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', function () { if (document.hidden && potok && !taymer) { stop(); sostoyanie('start'); skazat(''); } });
  video.classList.add('zerkalo');
  prizrak.style.opacity = polzunok.value / 100;
  sostoyanie('start');
})();
