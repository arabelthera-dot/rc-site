/* Личный след на странице дня искусства (Р909, п.22–25) — блоки из src/lib/lichnyy-sled.mjs, данные дня в #rc-kartina-dnya.
 * п.23 «Я видел подлинник» и заметка — localStorage 'rc-lichnyy' {k: {'<музей>/<ММ-ДД>': {videl: 'ГГГГ-ММ-ДД', z: заметка, t, m, u}}};
 *      ниже — «Моя коллекция»: подлинники, которые посетитель отметил на других днях.
 * п.22 «Обои дня» — холст картины кадрируется под экран телефона: «Вся картина» — целиком на размытом поле из неё же,
 *      «Главное» — середина золотых точек зума, детали — вокруг точки. На изображении только живопись, без букв (Р18).
 * п.25 «Моя картина дня» — на событие rc-igra (iskusstvo-mehaniki.js) под игрой карточка: картина и подпись вёрсткой,
 *      «Отправить другу» — Web Share с кадром картины (без надписей), где нельзя — текст и ссылка в буфер. */
(function (w, d) {
  var dn = d.getElementById('rc-kartina-dnya');
  if (!dn) return;
  var K;
  try { K = JSON.parse(dn.textContent); } catch (e) { return; }
  var KEY = 'rc-lichnyy';

  function chitat() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); return s && typeof s.k === 'object' && s.k ? s : { k: {} }; } catch (e) { return { k: {} }; }
  }
  function pisat(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } }
  function moya() { return chitat().k[K.klyuch] || {}; }
  function izmenit(f) {
    var s = chitat(), z = s.k[K.klyuch] || {};
    f(z);
    z.t = K.chto; z.m = K.muzej; z.u = location.pathname;
    if (!z.videl && !z.z) delete s.k[K.klyuch]; else s.k[K.klyuch] = z;
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    return pisat(s);
  }
  function segodnya() { var x = new Date(); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function plural(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; }
  // Подписи (r1159-p35): русские — здесь, страница на другом языке кладёт свои в K.s (строки lsj* src/data/stroki,
  // src/lib/lichnyy-sled.mjs kartinaDannye), формы числа — Intl.PluralRules по K.yazyk.
  var RU = { videlNet: 'Я видел подлинник', videlDa: '✓ Видел подлинник', kollekciya: 'Моя коллекция: {n} {podlinnikov} видел вживую',
    podlinnik: { one: 'подлинник', few: 'подлинника', many: 'подлинников' },
    otmecheno: 'Отмечено: подлинник в моей коллекции.', otmetkaSnyata: 'Отметка снята.', neOtmetka: 'Браузер не даёт сохранить отметку.',
    zametkaOk: 'Заметка сохранена в этом браузере.', neZametka: 'Браузер не даёт сохранить заметку.',
    detaliDa: 'Все детали найдены', detaliNet: 'Детали в этот раз не нашлись', pazlDa: 'Пазл собран', stavkaDa: 'Ставка сыграла',
    stavkaNet: 'Ставка не сыграла', poryadokDa: 'Всё по порядку', sravnenieDa: 'Сравнение угадано', sravnenieNet: 'Сравнение не угадано',
    kompoziciyaDa: 'Композиция разобрана', sudbaDa: 'Судьба героя прочитана', igraDa: 'Игра дня пройдена', igraNet: 'Игра дня не далась',
    kartaTekst: 'Моя картина дня, {den}: {chto}{gde}. {fraza} — а ты сможешь?', kartaK: 'Моя картина дня · ', otpravit: 'Отправить другу',
    skopirovano: 'Скопировано — вставь в сообщение.', videlVzhivuyu: ' · подлинник видел вживую' };
  var S = K.s || RU;
  function t(k) { return S[k] || RU[k] || ''; }
  function sub(s, o) { return s.replace(/\{(\w+)\}/g, function (m, k) { return o[k] == null ? m : o[k]; }); }
  function podlinnikov(n) {
    if (K.s && S.podlinnik) { var kat = w.Intl && Intl.PluralRules ? new Intl.PluralRules(K.yazyk).select(n) : 'other'; return S.podlinnik[kat] || S.podlinnik.other; }
    return plural(n, RU.podlinnik.one, RU.podlinnik.few, RU.podlinnik.many);
  }

  /* ─ п.23 видел подлинник, заметка, моя коллекция ─ */
  // У изобретений (Р975 п.21) отметка стоит в «Где увидеть подлинник» (#gde-uvidet), подписи кнопки — из data-net/data-da.
  var vz = d.getElementById('vzhivuyu') || d.getElementById('gde-uvidet'), moyo = vz && vz.querySelector('.ls-moyo');
  if (moyo) {
    var kn = moyo.querySelector('.ls-videl'), ta = moyo.querySelector('.ls-zametka'), st = moyo.querySelector('.ls-status'), kol = moyo.querySelector('.ls-kollekciya');
    var NET = kn.getAttribute('data-net') || t('videlNet'), DA = kn.getAttribute('data-da') || t('videlDa');
    var pusto = kol.textContent; // «пока пуста» — из разметки, видна до первой отметки (Р928 п.8)
    var pokazat = function () {
      var z = moya();
      kn.setAttribute('aria-pressed', z.videl ? 'true' : 'false');
      kn.textContent = z.videl ? DA : NET;
      var vse = chitat().k, est = Object.keys(vse).filter(function (k) { return vse[k].videl; });
      kol.textContent = est.length ? '' : pusto;
      if (!est.length) return;
      kol.appendChild(d.createTextNode(sub(t('kollekciya'), { n: est.length, podlinnikov: podlinnikov(est.length) })));
      est.slice(-12).forEach(function (k, i) {
        var x = vse[k];
        kol.appendChild(d.createTextNode(i ? ', ' : ' — '));
        if (k === K.klyuch || !/^\/[\w\/-]+\/?$/.test(x.u || '')) { kol.appendChild(d.createTextNode(x.t || k)); return; }
        var a = d.createElement('a'); a.href = x.u; a.textContent = x.t || k; kol.appendChild(a);
      });
      kol.appendChild(d.createTextNode('.'));
    };
    ta.value = moya().z || '';
    kn.addEventListener('click', function () {
      var ok = izmenit(function (z) { if (z.videl) delete z.videl; else z.videl = segodnya(); });
      st.textContent = ok ? t(moya().videl ? 'otmecheno' : 'otmetkaSnyata') : t('neOtmetka');
      pokazat();
    });
    var tm;
    ta.addEventListener('input', function () {
      clearTimeout(tm);
      tm = setTimeout(function () {
        var t = ta.value.trim();
        var ok = izmenit(function (z) { if (t) z.z = t; else delete z.z; });
        st.textContent = t(ok ? 'zametkaOk' : 'neZametka');
      }, 500);
    });
    moyo.hidden = false;
    pokazat();
  }

  if (!K.src) return; // день без картины (изобретения) — только отметка и заметка, без обоев и «Моей картины дня»

  /* ─ п.22 обои дня ─ */
  var img = new Image(), gotova = false, zhdut = [];
  img.decoding = 'async';
  img.onload = function () { gotova = true; zhdut.forEach(function (f) { f(); }); zhdut = []; };
  // Подлинник грузится при первой нужде, не при открытии страницы (web.dev/articles/lazy-loading-images).
  function sImg(f) { if (gotova) f(); else { zhdut.push(f); if (!img.src) img.src = K.src; } }

  // Размер экрана телефона в пикселях; на компьютере — портрет 1179×2556 (обычный телефон).
  function razmer() {
    var sw = screen.width, sh = screen.height, dpr = w.devicePixelRatio || 1;
    if (!(sw > 0 && sh > sw && sw <= 600)) return [1179, 2556];
    var tw = Math.min(1290, Math.round(sw * dpr));
    return [tw, Math.round(tw * sh / sw)];
  }
  // Кадр: vsya — картина целиком на размытом поле из неё же; glavnoe/tN — обрезка «по экрану» вокруг точки.
  function kadr(cv, vid, tw, th) {
    cv.width = tw; cv.height = th;
    var c = cv.getContext('2d'), W = img.naturalWidth, H = img.naturalHeight, T = K.tochki || [];
    c.imageSmoothingQuality = 'high';
    if (vid === 'vsya') {
      var m = d.createElement('canvas'); m.width = 24; m.height = Math.max(1, Math.round(24 * th / tw));
      var mc = m.getContext('2d'), s0 = Math.max(m.width / W, m.height / H);
      mc.drawImage(img, (m.width - W * s0) / 2, (m.height - H * s0) / 2, W * s0, H * s0);
      c.drawImage(m, 0, 0, tw, th);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, tw, th);
      var s = Math.min(tw / W, th / H) * 0.94;
      c.drawImage(img, (tw - W * s) / 2, (th - H * s) / 2, W * s, H * s);
      return;
    }
    var cx = 0.5, cy = 0.5, dolya = 1;
    if (vid === 'glavnoe' && T.length) {
      cx = T.reduce(function (a, t) { return a + t[0]; }, 0) / T.length;
      cy = T.reduce(function (a, t) { return a + t[1]; }, 0) / T.length;
    } else if (/^t\d+$/.test(vid) && T[+vid.slice(1)]) { cx = T[+vid.slice(1)][0]; cy = T[+vid.slice(1)][1]; dolya = 0.7; }
    var ch = H * dolya, cw = ch * tw / th;
    if (cw > W) { cw = W; ch = cw * th / tw; }
    var x = Math.min(Math.max(cx * W - cw / 2, 0), W - cw), y = Math.min(Math.max(cy * H - ch / 2, 0), H - ch);
    c.drawImage(img, x, y, cw, ch, 0, 0, tw, th);
  }
  var oboi = d.getElementById('oboi');
  if (oboi && w.HTMLCanvasElement && HTMLCanvasElement.prototype.toBlob) {
    var cv = oboi.querySelector('.ls-oboi'), sohr = oboi.querySelector('.ls-sohranit'), pod = oboi.querySelector('.ls-podelitsya'), url0, fajl;
    var imya = sohr.getAttribute('download');
    var risovat = function (vid) {
      var r = razmer();
      kadr(cv, vid, r[0], r[1]);
      cv.style.aspectRatio = r[0] + ' / ' + r[1];
      cv.toBlob(function (b) {
        if (!b) return;
        if (url0) URL.revokeObjectURL(url0);
        url0 = URL.createObjectURL(b); sohr.href = url0;
        fajl = w.File ? new File([b], imya, { type: 'image/jpeg' }) : null;
        pod.hidden = !(fajl && navigator.canShare && navigator.canShare({ files: [fajl] }));
      }, 'image/jpeg', 0.9);
    };
    oboi.querySelectorAll('[data-kadr]').forEach(function (b) {
      b.addEventListener('click', function () {
        oboi.querySelectorAll('[data-kadr]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        sImg(function () { risovat(b.getAttribute('data-kadr')); });
      });
    });
    pod.addEventListener('click', function () { if (fajl) navigator.share({ files: [fajl], title: K.chto }).catch(function () {}); });
    sohr.addEventListener('click', function (ev) { if (!url0) ev.preventDefault(); });
    var pokazOboi = function () { sImg(function () { oboi.hidden = false; risovat('vsya'); }); };
    // Обои ниже первого экрана — подлинник тянем, когда до блока 600px. Сами обои скрыты (нет размера),
    // а родитель — весь <main>, он «рядом» всегда; поэтому смотрим на соседний блок перед обоями.
    var ryadom = oboi.previousElementSibling || oboi.parentNode;
    if (w.IntersectionObserver && ryadom) {
      var io = new IntersectionObserver(function (z) { if (z.some(function (x) { return x.isIntersecting; })) { io.disconnect(); pokazOboi(); } }, { rootMargin: '600px 0px' });
      io.observe(ryadom);
    } else pokazOboi();
  }

  /* ─ п.25 «Моя картина дня» после игры ─ */
  var IGRY = { detali: ['detaliDa', 'detaliNet'], pazl: ['pazlDa', ''], stavka: ['stavkaDa', 'stavkaNet'],
    poryadok: ['poryadokDa', ''], sravnenie: ['sravnenieDa', 'sravnenieNet'],
    kompoziciya: ['kompoziciyaDa', ''], sudba: ['sudbaDa', ''] };
  function kopirovat(s) {
    if (navigator.clipboard && w.isSecureContext) return navigator.clipboard.writeText(s);
    return Promise.reject();
  }
  var karty = {}, otkrytka;
  // Кадр для открытки — 1080×1350 (портрет ленты), картина целиком, без надписей.
  function sdelatOtkrytku(f) {
    if (otkrytka !== undefined) return f(otkrytka);
    sImg(function () {
      var c = d.createElement('canvas');
      try { kadr(c, 'vsya', 1080, 1350); } catch (e) { otkrytka = null; return f(null); }
      c.toBlob(function (b) { otkrytka = b && w.File ? new File([b], 'kartina-dnya-' + K.klyuch.replace('/', '-') + '.jpg', { type: 'image/jpeg' }) : null; f(otkrytka); }, 'image/jpeg', 0.9);
    });
  }
  d.addEventListener('rc-igra', function (ev) {
    var x = ev.detail || {};
    if (x.e !== 'vyigral' && x.e !== 'proigral') return;
    var igra = String(x.igra || 'igra'), uzel = x.el && x.el.nodeType === 1 ? x.el : null;
    if (!uzel) return;
    var fraza = t((IGRY[igra] || [])[x.e === 'vyigral' ? 0 : 1] || (x.e === 'vyigral' ? 'igraDa' : 'igraNet'));
    var txt = sub(t('kartaTekst'), { den: K.den, chto: K.chto, gde: K.muzej ? ' (' + K.muzej + ')' : '', fraza: fraza });
    var box = karty[igra];
    if (!box) {
      box = d.createElement('div'); box.className = 'ls-karta';
      box.innerHTML = '<img class="ls-karta-img" alt="" decoding="async"><div class="ls-karta-t"><span class="ls-karta-k"></span>'
        + '<b class="ls-karta-chto"></b><span class="ls-karta-gde"></span><span class="ls-karta-itog"></span>'
        + '<span class="ls-karta-knopki"><button type="button" class="btn gold ls-karta-otpr"></button><span class="ls-karta-st" role="status" aria-live="polite"></span></span></div>';
      box.querySelector('img').src = K.src;
      box.querySelector('.ls-karta-k').textContent = t('kartaK') + K.den;
      box.querySelector('.ls-karta-otpr').textContent = t('otpravit');
      box.querySelector('.ls-karta-chto').textContent = K.chto;
      box.querySelector('.ls-karta-gde').textContent = K.muzej;
      var wr = uzel.querySelector('.wrap') || uzel;
      wr.appendChild(box);
      karty[igra] = box;
      sdelatOtkrytku(function () {});  // кадр готов до нажатия: Web Share с файлом требует жеста пользователя
      box.querySelector('.ls-karta-otpr').addEventListener('click', function () {
        var st = box.querySelector('.ls-karta-st'), t = box.getAttribute('data-txt'), url = location.origin + location.pathname;
        st.textContent = '';
        var kop = function () {
          kopirovat(t + ' ' + url).then(function () { st.textContent = t('skopirovano'); }, function () { st.textContent = t + ' ' + url; });
        };
        if (!navigator.share) return kop();
        sdelatOtkrytku(function (f) {
          var dan = { title: d.title, text: t, url: url };
          if (f && navigator.canShare && navigator.canShare({ files: [f] })) dan.files = [f];
          navigator.share(dan).catch(function (e) { if (e && e.name !== 'AbortError') kop(); });
        });
      });
    }
    box.querySelector('.ls-karta-itog').textContent = fraza + (moya().videl ? t('videlVzhivuyu') : '');
    box.setAttribute('data-txt', txt);
  });
})(window, document);
