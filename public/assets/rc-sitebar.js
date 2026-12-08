/* Единая верхняя полоса (Сергей 17.10): прокрутка вниз — прячется, вверх — появляется.
   Липкие элементы страницы с верхом у края (шапка, #secnav museum-chrome.js, .daynav, прогресс расследования)
   сдвигаются на высоту видимой полосы через --rc-bar-vis, чтобы полоса их не перекрывала. Без зависимостей. */
(function(){
  /* «↑ Наверх» (Р1020 п.4, Р1070 — на всех страницах): справа внизу над сердцем «Поддержать», видна ниже одного экрана,
     гаснет выше половины (запас — не мигает у порога, Р1021). Подпись на языке страницы — data-rc-naverh у полосы
     (src/lib/sitebar.mjs) или у этого скрипта (главная, Base.astro). Своя кнопка у страницы (#rc-naverh) — не дублируем. */
  var nv = document.getElementById('rc-naverh'), nvPodpis = document.querySelector('[data-rc-naverh]');
  if(!nv && nvPodpis){
    nv = document.createElement('button'); nv.type = 'button'; nv.id = 'rc-naverh';
    nv.textContent = nvPodpis.getAttribute('data-rc-naverh');
    nv.setAttribute('aria-label', nv.textContent.replace(/^[↑\s]+/, ''));
    document.body.appendChild(nv);
    var tiho = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)'), zhdu = 0, vidna = false;
    var obnovit = function(){ zhdu = 0; var y = window.pageYOffset || 0, h = window.innerHeight || 700;
      if(!vidna && y > h) vidna = true; else if(vidna && y < h * 0.5) vidna = false;
      nv.classList.toggle('on', vidna); };
    var chut = function(){ if(!zhdu) zhdu = requestAnimationFrame(obnovit); };
    window.addEventListener('scroll', chut, { passive: true }); window.addEventListener('resize', chut); obnovit();
    nv.addEventListener('click', function(){
      window.scrollTo({ top: 0, behavior: tiho && tiho.matches ? 'auto' : 'smooth' });
      var h1 = document.querySelector('h1');
      if(h1){ if(!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    });
  }
  var bar = document.querySelector('nav.rc-sitebar');
  if(!bar) return;
  var root = document.documentElement, H = bar.offsetHeight || 52, last = window.pageYOffset || 0, hidden = false;
  function set(h){
    if(h === hidden) return;
    hidden = h;
    bar.classList[h ? 'add' : 'remove']('rc-sb-hidden');
    if(h) zakryt();
    root.style.setProperty('--rc-bar-vis', h ? '0px' : H + 'px');
  }
  root.style.setProperty('--rc-bar-vis', H + 'px');
  /* Меню ≡ (Р1024, WAI-ARIA disclosure): закрыть по Esc, по клику мимо и когда полоса прячется */
  var menyu = bar.querySelector('.rc-sb-menyu details');
  function zakryt(){ if(menyu && menyu.open) menyu.open = false; }
  if(menyu){
    document.addEventListener('click', function(e){ if(!menyu.contains(e.target)) zakryt(); });
    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape' && menyu.open){ zakryt(); menyu.querySelector('summary').focus(); }
    });
  }
  window.addEventListener('scroll', function(){
    var y = window.pageYOffset || 0;
    if(y <= H) set(false);
    else if(y > last + 4) set(true);
    else if(y < last - 4) set(false);
    last = y;
  }, { passive: true });
  /* после load: museum-chrome.js уже расставил свои липкие панели и их top */
  function shift(){
    var all = document.body.querySelectorAll('*');
    for(var i = 0; i < all.length; i++){
      var e = all[i];
      if(e === bar || bar.contains(e)) continue;
      var cs = getComputedStyle(e);
      if(cs.position !== 'sticky' && cs.position !== 'fixed') continue;
      if(cs.top === 'auto') continue;
      var t = parseFloat(cs.top);
      if(isNaN(t)) continue;
      if(cs.position === 'fixed' && (t >= H) || cs.position === 'fixed' && (cs.bottom !== 'auto' && parseFloat(cs.bottom) < H || e.offsetHeight > 200)) continue;
      /* Р560: в атрибуте style — только число, само правило — классом (glazami «без своих стилей») */
      e.style.setProperty('--rc-t', t + 'px'); e.classList.add('rc-sdvig');
    }
  }
  if(!document.getElementById('rc-sdvig-css')){
    var sd = document.createElement('style'); sd.id = 'rc-sdvig-css';
    sd.textContent = '.rc-sdvig{top:calc(var(--rc-t, 0px) + var(--rc-bar-vis, 0px))!important}';
    document.head.appendChild(sd);
  }
  if(document.readyState === 'complete') shift(); else window.addEventListener('load', shift);

  /* п.4 — «Поделиться» один раз (замер 17.10): первый блок остаётся, повторы прячутся */
  function oneShare(){
    var seen = null, list = document.querySelectorAll('.sharerow, .wrap.share, div.share, #sharefinal');
    for(var i = 0; i < list.length; i++){
      var e = list[i];
      if(bar.contains(e) || e.offsetParent === null) continue;
      if(seen && !seen.contains(e) && !e.contains(seen)) e.style.setProperty('display', 'none', 'important');
      else if(!seen) seen = e;
    }
    return seen;
  }
  /* п.6 — подписка в Telegram на полной странице дня, под строкой «Поделиться» (или в конце статьи).
     Шаблонные страницы получают её из Base.astro — тогда .rc-sub уже есть и здесь ничего не делается.
     Разметка должна совпадать с src/lib/sitebar.mjs podpiskaHtml. */
  function subscribe(after){
    if(!bar.querySelector('.rc-sb-here') || document.querySelector('.rc-sub')) return;
    var box = document.createElement('div');
    box.className = 'rc-sub';
    box.innerHTML = '<a href="https://t.me/russian_civilization_ru" target="_blank" rel="noopener">'
      + '<span aria-hidden="true">✈</span></a>';
    /* подпись — на языке страницы (data-rc-podpiska полосы, src/lib/sitebar.mjs); textContent — без разметки из строки */
    box.firstChild.appendChild(document.createTextNode(bar.getAttribute('data-rc-podpiska') || 'Подписаться в Telegram'));
    var foot = document.querySelector('footer');
    if(after && after.parentNode) after.parentNode.insertBefore(box, after.nextSibling);
    else if(foot && foot.parentNode) foot.parentNode.insertBefore(box, foot);
    else document.body.appendChild(box);
  }
  function tidy(){ subscribe(oneShare()); }
  if(document.readyState === 'complete') tidy(); else window.addEventListener('load', tidy);
})();
