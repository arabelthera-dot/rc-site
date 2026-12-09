/* museum-chrome.js — единая обвязка страницы экспоната для всех музеев.
   Эталон разметки и CSS — pervoprohodcy/exp-dezhnev-1648.html (аудит 30.07).

   Даёт пять элементов стандарта + анти-тупик:
     1. .backbtn «← [Музей]» в шапке
     2. .sharerow с #sharebtn «⤴ Поделиться страницей» (+ дубль #sharefinal, если есть в HTML)
     3. #secnav — липкие чипсы разделов с полосой прочитанного
     4. прилипшие стрелки «← пред · след →»
     5. строка «🎲 Случайное · Все экспонаты · В город-музей» в блоке «Куда дальше»

   Ничего не дублирует: если элемент уже есть в HTML — движок его не трогает,
   только доводит поведение (share, подсветка чипсов).

   Подключение перед </body>:
     <script>window.MUSEUM_CHROME={
       museum:{title:'Музей «Что изобрели русские первыми в мире»',href:'index.html'},
       share:{title:'…',text:'…'},
       prev:{href:'day-04jan-pilchikov.html',title:'4 января · Пильчиков'},
       next:{href:'day-06jan-bering.html',title:'6 января · Беринг'},
       all:{href:'index.html',label:'Все изобретения'},
       city:'../../index.html',
       random:['day-01jan-cabletv.html','…']
     };</script>
     <script src="../../assets/museum-chrome.js"></script>
*/
(function(){
  var C = window.MUSEUM_CHROME || {};
  var M = C.museum || {};
  var T = C.t || {};                       /* подписи: RU по умолчанию, EN-версия шлёт свои */
  /* «Поделиться страницей» на языке страницы — с полосы сайта (data-rc-podelitsya, src/lib/sitebar.mjs; r1143-p4) */
  var polosa = document.querySelector('nav.rc-sitebar[data-rc-podelitsya]');
  if(!T.share && polosa) T.share = polosa.getAttribute('data-rc-podelitsya').replace(/[&<>"]/g, function(c){return '&#'+c.charCodeAt(0)+';';});
  var doc = document, body = doc.body;
  if(!body) return;

  /* ── подписи оболочки: на языковой странице — window.MUSEUM_CHROME_STROKI (src/lib/den-razmetka.mjs,
     obolochkaJs; r1152-p35, как календарь в #2532), без него — русские RU ── */
  var RU = {
    rolik:'Ролик', audiogid:'Аудиогид', zum:'Зум', kartina:'Картина', istoriya:'История', marshrut:'Маршрут',
    atlas:'Атлас', fakty:'Факты', eshche:'Ещё', tema:'Тема', detali:'Детали', mir:'Мир', scena:'Сцена',
    razbor:'Разбор', intervyu:'Интервью', igra:'Игра', igry:'Игры', sborka:'Сборка', viktorina:'Викторина',
    sharada:'Шарада', mify:'Мифы', razvilka:'Развилка', ekskursiya:'Экскурсия', itog:'Итог', kalendar:'Календарь',
    muzey:'Музей', razdely:'Разделы страницы', vse:'Все', svernut:'Свернуть', vseRazdely:'Все разделы страницы',
    pred:'Предыдущий экспонат', sled:'Следующий экспонат', vseEksponaty:'Все экспонаты', sluchaynoe:'Случайное',
    gorod:'В город-музей', chitat:'Читать историю', skopirovana:'Ссылка скопирована', share:'Поделиться страницей',
    slushat:'Слушать аудиогид'
  };
  var S = window.MUSEUM_CHROME_STROKI || {};
  function t(k){ return S[k] || RU[k]; }

  /* ── подписи чипсов по id секции: единые для трёх музеев (ключ RU) ── */
  var LABEL = {
    'video':'rolik','rolik':'rolik','rolik-kartiny':'rolik','film':'rolik',
    'audioguide':'audiogid','audiogid':'audiogid',
    'glubokiy-zum':'zum','zum-po-polotnu':'zum','zoomwrap':'zum',
    'kartina-i-hudozhnik':'kartina','story':'istoriya','istoriya':'istoriya',
    'put':'marshrut','routewrap':'marshrut','atlas':'atlas',
    'trudno-poverit':'fakty','more':'eshche','theme-inventions':'tema',
    /* 03.08: секции, которые выпадали из панели на всех трёх флагманах */
    'chto-zametit':'detali','mirovoy-kontekst':'mir','scene-baku':'scena',
    'kontekst':'mir','razbor':'razbor',
    'chat':'intervyu','chat-sec':'intervyu',
    'game':'igra','games':'igry','pohod':'igra','geom-sec':'igra',
    'game-trajectory':'igra','game-landing':'igra','assemble':'sborka',
    'quiz':'viktorina','quiz-sec':'viktorina','sharada':'sharada','myth-sec':'mify',
    'fork':'razvilka','excursion':'ekskursiya','result':'itog','calendar':'kalendar'
  };
  var SKIP = {'catalog':1,'kuda-dalshe':1,'final':1};

  /* ── CSS: цвета берём у страницы, фолбэк — палитра «Русской цивилизации» ── */
  var css = ''
  /* Страница не ездит вбок. Найдено 08.09.2026 браузерной проверкой: на 320px все страницы
     дней, кроме эталона Шухова, вылезали на 62–72px — в эталоне строка стояла руками.
     Именно clip, а не hidden: hidden делает html скролл-контейнером и ломает position:sticky
     у #secnav и у аудиогида. */
  + 'html,body{overflow-x:clip}'
  + '.backbtn{position:static;margin:12px 0 0 12px;display:inline-flex;align-items:center;gap:7px;'
  + 'background:var(--cvet-0b0d11-a86);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);'
  + 'border:1px solid var(--gold,#c8a24a);color:var(--gold,#c8a24a);border-radius:var(--skruglenie-22px);padding:9px 15px;'
  + 'font-family:var(--shrift-georgia-serif);font-size:var(--razmer-13-5px);text-decoration:none;box-shadow:0 4px 16px var(--cvet-000000-a50);transition:background .2s}'
  + '.backbtn:hover{background:var(--cvet-c8a24a-a18)}'
  + '.backbtn .ar{font-size:var(--razmer-16px);line-height:1}'
  + '@media (max-width:520px){.backbtn{font-size:var(--razmer-12-5px);padding:8px 13px}}'
  + '.sharerow{text-align:center;padding:10px 16px 0}'
  + '.sharebtn{background:var(--cvet-12151c-a90);border:1px solid var(--line,rgba(255,255,255,.14));'
  + 'color:var(--gold,#c8a24a);border-radius:var(--skruglenie-22px);padding:8px 18px;font-family:inherit;font-size:var(--razmer-13-5px);cursor:pointer}'
  + '.sharebtn span{margin-right:7px}'
  + '.sharehint{font-size:var(--razmer-12-5px);opacity:.85;margin-left:10px;display:none}'
  + '#secnav{position:sticky;top:0;z-index:55;background:var(--cvet-0b0d11-a94);'
  + '-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);border-bottom:1px solid var(--line,rgba(255,255,255,.14))}'
  + '#secnav .row{display:flex;gap:6px;overflow-x:auto;padding:9px 12px;scrollbar-width:none;-ms-overflow-style:none}'
  + '#secnav .row::-webkit-scrollbar{display:none}'
  + '#secnav a{flex:none;font-size:var(--razmer-12-5px);padding:6px 12px;border:1px solid var(--line,rgba(255,255,255,.14));border-radius:var(--skruglenie-16px);'
  + 'color:var(--txt,#e8e6e1);opacity:.7;text-decoration:none;white-space:nowrap;transition:opacity .2s,border-color .2s,background .2s}'
  + '#secnav a:hover{opacity:1;border-color:var(--gold,#c8a24a)}'
  + '#secnav a.on{opacity:1;color:var(--gold,#c8a24a);border-color:var(--gold,#c8a24a);background:var(--cvet-c8a24a-a13)}'
  + '#secnav a.home{color:var(--gold,#c8a24a);opacity:.85;border-color:var(--cvet-c8a24a-a45)}'
  + '#secnav .prog{height:2px;width:0;background:var(--gold,#c8a24a);box-shadow:0 0 8px var(--cvet-c8a24a-a60)}'
  + 'section[id]{scroll-margin-top:56px}'
  + '@media (max-width:520px){#secnav a{font-size:var(--razmer-12px);padding:5px 10px}#secnav .row{padding:8px 10px}}'
  + '#secnav.sv .row{box-sizing:border-box;flex-wrap:wrap;overflow:hidden;max-height:var(--sv-h,44px);padding-right:84px}#secnav.sv:not(.open) .row{row-gap:24px}#secnav.sv.open .row{max-height:none}'
  + '#secnav .vse{position:absolute;top:0;right:0;height:var(--sv-h,44px);padding:0 12px 0 14px;border:0;border-left:1px solid var(--line,rgba(255,255,255,.14));background:var(--cvet-0b0d11-a98);color:var(--gold,#c8a24a);font:600 var(--razmer-12-5px)/1 var(--shrift-inter-system-ui-sans-serif);cursor:pointer}'
  /* стрелки «пред/след» */
  + '.mcnav{position:fixed;top:50%;transform:translateY(-50%);z-index:54;display:flex;align-items:center;gap:8px;'
  + 'max-width:min(38vw,300px);background:var(--cvet-0b0d11-a90);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);'
  + 'border:1px solid var(--line,rgba(255,255,255,.14));color:var(--txt,#e8e6e1);text-decoration:none;'
  + 'font-family:inherit;font-size:var(--razmer-12-5px);line-height:1.3;padding:10px 13px;opacity:0;pointer-events:none;transition:opacity .3s,border-color .2s}'
  + '.mcnav.show{opacity:.92;pointer-events:auto}'
  + '.mcnav:hover{opacity:1;border-color:var(--gold,#c8a24a)}'
  + '.mcnav .ar{color:var(--gold,#c8a24a);font-size:var(--razmer-19px);line-height:1;flex:none}'
  /* Название соседней страницы раскрывается ТОЛЬКО когда поля шире самой подписи:
     контент музеев ≤ 840 px, подпись ≤ 300 px → 840 + 2×320 ≈ 1480 px.
     Уже — компактная стрелка 44 px, иначе она садится на заголовки секций (аудит 05.08). */
  + '.mcnav .tx{display:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
  + '@media (min-width:1480px){.mcnav .tx{display:block}}'
  + '.mcnav{min-width:44px;min-height:44px;justify-content:center;padding:12px 11px}'
  + '.mcnav.prev{left:0;border-left:none;border-radius:var(--skruglenie-0-22px-22px-0)}'
  + '.mcnav.next{right:0;border-right:none;border-radius:var(--skruglenie-22px-0-0-22px);text-align:right}'
  /* До 1024 px свободных полей нет вовсе — стрелки уходят в нижние углы.
     Правая поднята над сердечком поддержки (#heart: bottom 82 px, высота 46 px). */
  + '@media (max-width:1023px){.mcnav{padding:12px 10px}'
  + '.mcnav.prev{bottom:74px;top:auto;transform:none}.mcnav.next{bottom:136px;top:auto;transform:none}}'
  /* строка «Случайное · Все · В город-музей» */
  + '.wayrow{display:flex;flex-wrap:wrap;justify-content:center;gap:9px;margin:18px auto 4px;padding:0 14px}'
  + '.wayrow a{font-size:var(--razmer-13px);padding:9px 16px;border:1px solid var(--line,rgba(255,255,255,.14));border-radius:var(--skruglenie-20px);'
  + 'color:var(--txt,#e8e6e1);opacity:.82;text-decoration:none;transition:opacity .2s,border-color .2s,background .2s}'
  + '.wayrow a:hover{opacity:1;border-color:var(--gold,#c8a24a);background:var(--cvet-c8a24a-a10)}'
  + '.wayrow a.dice{color:var(--gold,#c8a24a);border-color:var(--cvet-c8a24a-a45);opacity:1}'
  + '@media (prefers-reduced-motion:reduce){.mcnav,#secnav a,.wayrow a{transition:none}}'
  /* ── обложка обязана уместиться в первый экран ВМЕСТЕ с заголовком (04.08, разбор Шухова) ──
     Было: шапка 200/265 px + сцена 48vh → h1 начинался на 880 px, на мобиле первый экран =
     одна служебная навигация. --hero-fit считает JS от реального верха визуала. */
  /* .mc-cover — вторая раскладка обложки: сам блок .hero является визуалом (внутри canvas),
     а заголовок лежит СНАРУЖИ, в .hero-text. Такую обложку расчёт не видел вообще, и Луна-1
     (912), Луна-9 (933), Лобачевский (847) держали заголовок за сгибом. Класс ставит JS —
     только там, где внутри .hero нет ни своего заголовка, ни .hero-lead (замер 08.09.2026). */
  + '.hero-scene,.hero-visual,.hero .bg,.hero.mc-cover{max-height:var(--hero-fit,none)!important}'
  /* Исключение — картинные музеи: полотно показывается целиком (.fit-full), обрезать его
     ради первого экрана нельзя. Высоту там держит сама картинка (max-height:62vh). */
  /* Потолок --hero-fit (нижний предел 200 px) экспонат не режет: на 1280 «Оригинал-Однер» (18 января) сжимался
     до 300×200 посреди пустой полосы (Р165, 23.10). Кадр стоит целиком в свою высоту, полоса — по кадру. */
  + '.hero-scene.fit-full{max-height:none!important;height:auto!important;min-height:0!important;display:flex;justify-content:center}'
  + '.hero-scene.fit-full img{width:auto!important;height:auto!important;max-width:100%;max-height:min(62vh,560px);object-fit:contain}'
  /* ── строка слогана портала под названием музея (museum-core, раздел 6-бис) ──
     Слоган стоял руками только у эталона Шухова, у остальных 15 страниц января его не было
     (аудит 08.09.2026). Повторяющийся блок отдан движку, а не размножен копией по файлам
     (договор о приёмке, п. 10). Кегль и прозрачность — как в эталоне. */
  + 'header.top .b2,header.site .b2{display:block;text-align:center;font-size:var(--razmer-11px);opacity:.62;'
  + 'line-height:1.45;max-width:760px;margin-left:auto;margin-right:auto;padding:2px 16px 7px;'
  + 'overflow:hidden;max-height:64px;transition:max-height .25s,opacity .2s,padding .25s}'
  /* липкая шапка со слоганом занимала на мобиле 122 px вместо 64 и висела над всей страницей:
     в исходном положении слоган виден, при прокрутке строка убирается (только там, где шапка
     действительно sticky — у эталона Шухова шапка обычная и уезжает сама) */
  + 'header.mc-shrink .b2{max-height:0;opacity:0;padding-top:0;padding-bottom:0}'
  + '@media (prefers-reduced-motion:reduce){header.top .b2,header.site .b2{transition:none}}'
  /* на мобиле до заголовка стояли: подзаголовок музея (2 строки), этикетка сцены крупным
     кеглем и щедрый отступ обложки — вместе больше половины экрана */
  + '@media (max-width:600px){header.top .b2,header.site .b2{display:block!important;font-size:var(--razmer-11-5px);line-height:1.4;max-width:94%}'
  + '.scene-caption{padding:10px 0 12px!important}'
  + '.scene-caption .scene-cap{font-size:var(--razmer-12-5px);line-height:1.45}'
  /* подсказка про интерактив стояла последней и уезжала под этикетку на 780 px —
     ставим её первой строкой сразу под сценой (разбор Шухова, 04.08) */
  + '.scene-caption .scene-hint{order:-1;width:100%;margin-bottom:6px;padding:5px 10px!important}'
  + '.hero-lead{padding-top:12px!important}'
  /* ── уплотнение первого экрана 08.09.2026 (замер fold-parts.mjs на 390×844) ──
     Сцена уже стояла на нижнем пределе 200 px, а низ кнопок у эталона Шухова был на 919 px
     при экране 844. Значит резать надо не обложку, а то, что стоит до неё и после неё:
     каждая строка ниже — измеренный кусок высоты, а не косметика.
     шапка со слоганом 118 · крошки 28 · строка «поделиться» 42 · этикетка 140 ·
     подводка до h1 99 · h1 55 · хук 119 · кнопки 104 */
  + 'header.top{padding-top:30px!important}'
  + 'header.top .b2,header.site .b2{font-size:var(--razmer-11px);line-height:1.35;padding-bottom:5px}'
  + '.crumbs{font-size:var(--razmer-11px)!important;line-height:1.3;padding:2px 10px 4px!important}'
  /* крошки «Русская цивилизация › Что изобрели русские первыми в мире › 1 января» вставали
     в ТРИ строки и съедали 82 px первого экрана (замер cabletv 08.09.2026). Одна строка
     с горизонтальной прокруткой — тот же приём, что у .daynav; навигация не теряется. */
  + '.crumbs,.crumbs .wrap{white-space:nowrap;overflow-x:auto;scrollbar-width:none}'
  + '.crumbs::-webkit-scrollbar,.crumbs .wrap::-webkit-scrollbar{display:none}'
  /* nowrap по тексту не спасал там, где крошки лежат во флекс-контейнере .crumbs .wrap:
     переносился не текст, а сами ссылки — 3 строки, 82 px (замер top-tax.mjs 09.09.2026,
     13 страниц против эталона Шухова с 20 px). Перенос запрещаем самому флексу, вертикальные
     отступы контейнера равняем на эталон. */
  + '.crumbs .wrap{flex-wrap:nowrap!important;padding-top:2px!important;padding-bottom:2px!important}'
  /* шапка с логотипом держалась на жёстких 64 px (логотип 43 + поля), у эталона Шухова
     тот же блок — две текстовые строки на 20+52. Разница 24 px первого экрана берётся
     не текстом, а размером логотипа: на телефоне он уменьшается, высота становится
     содержимым, тач-цель 44 px сохраняется. */
  + 'header.top .wrap,header.site .wrap{height:auto!important;min-height:44px}'
  + 'header.top .logo svg,header.site .logo svg{width:26px!important;height:26px!important}'
  + 'header.top .logo .lt,header.site .logo .lt{font-size:var(--razmer-12-5px);line-height:1.25}'
  /* строка .museum в подводке — третий повтор названия музея (оно уже в шапке и в крошках)
     и её нет среди пяти элементов подводки (museum-core, 6-бис п.5). На телефоне убираем. */
  + '.hero-lead .museum,.hero-text .museum{display:none!important}'
  + '.hero-lead .date-chip,.hero-text .date-chip{margin-bottom:8px!important}'
  /* строка «поделиться» стояла между крошками и обложкой и съедала 42 px первого экрана */
  + '.sharerow{padding:2px 0!important}'
  + '.sharerow .sharebtn{padding:5px 11px!important;font-size:var(--razmer-11-5px)!important}'
  + '.scene-caption{padding:4px 0 6px!important}'
  + '.scene-caption .scene-cap{font-size:var(--razmer-12px);line-height:1.4}'
  /* добор последних 14 px у cabletv (замер 08.09.2026): подсказка, отступ подводки и низ
     заголовка. Высота кнопок не трогается — 44 px это тач-цель, а не украшение. */
  + '.scene-caption .scene-hint{margin-bottom:2px!important}'
  + '.hero-lead,.hero-text{padding-top:8px!important}'
  /* min-height страницы побеждает max-height движка: у cabletv сцена держалась на 230 px
     вопреки расчёту --hero-fit. Нижний предел обложки задаёт сам расчёт (200 px), не CSS. */
  + '.hero-scene,.hero-visual,.hero .bg,.hero.mc-cover{min-height:0!important}'
  /* заголовок обложки: на cabletv кегль оставался 34 px и h1 занимал 106 px в две строки.
     Обложечные заголовки других раскладок (.bp-over, .bp-title) не трогаются. */
  + '.hero-lead h1,header.hero-lead h1{font-size:var(--razmer-25px)!important;line-height:1.1;margin-bottom:6px!important}'
  + '.hero-lead .hook{font-size:var(--razmer-14-5px);line-height:1.45;margin:8px 0 12px!important}'
  /* кнопки: две по 46 px в столбик + зазор 12 = 104 px; при трёх кнопках было 169 */
  + '.hero-btns{gap:8px!important}'
  + '.hero-btns>a,.hero-btns>button{padding:11px 15px!important;font-size:var(--razmer-13-5px)!important}}'
  /* запасная форма для блока, который движок строит сам (раздел 0-тер): у страницы свои .btn
     почти всегда есть, но голая кнопка без формы — тоже брак. :where даёт нулевую
     специфичность, поэтому любое правило страницы перебивает эти значения молча. */
  + ':where(.hero-btns){display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}'
  + ':where(.hero-btns .btn){cursor:pointer;font:inherit;font-size:var(--razmer-15px);border-radius:var(--skruglenie-12px);'
  + 'padding:13px 24px;border:1px solid currentColor;background:transparent;color:inherit}';

  var st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st);

  function el(tag, cls, html){var e=doc.createElement(tag); if(cls)e.className=cls; if(html!=null)e.innerHTML=html; return e;}

  /* ── 0-бис. строка слогана портала в шапке ──
     Слоган портала один на все музеи и меняться не может (museum-core, раздел 6-бис),
     поэтому текст живёт здесь, а не в конфиге страницы. Переопределение — только для
     иноязычной версии через C.t.slogan. Если строка уже стоит в HTML (эталон Шухова) —
     движок её не трогает, как и любой другой готовый элемент. */
  /* Одной строкой, без склейки: аудитор ищет слоган в тексте этого файла (slogan_ok
     в tools/audit-pages.py), разорванная конкатенацией строка ему не видна. */
  var SLOGAN = 'Первый цифровой музей достижений России · Цивилизация первенств — что Россия дала миру раньше всех';
  (function(){
    var head = doc.querySelector('header.top') || doc.querySelector('header.site');
    if(!head) return;
    if(!head.querySelector('.b2')) head.appendChild(el('div','b2', T.slogan || SLOGAN));
    /* сжатие только у липкой шапки: обычная уезжает при прокрутке сама */
    if((doc.defaultView.getComputedStyle(head).position || '') !== 'sticky') return;
    var shrunk = false;
    doc.defaultView.addEventListener('scroll', function(){
      var need = (doc.defaultView.pageYOffset || 0) > 90;
      if(need === shrunk) return;
      shrunk = need;
      head.classList[need ? 'add' : 'remove']('mc-shrink');
    }, {passive:true});
  })();

  /* ── 0-тер. две кнопки первого экрана ── маркер для аудитора: MC_BUILDS_HERO_BTNS
     Блок одинаков на всех страницах дня (эталон — day-05jan-shukhov.html), поэтому его
     строит движок, а не копия разметки в каждом файле (договор о приёмке, п. 10).
     Условия жёсткие: есть куда вставить (.hero-lead), нечего дублировать (нет .hero-btns)
     и есть КУДА вести — обе цели, #story и #audioguide, существуют на странице. Цели нет —
     не строим ничего: кнопка в никуда хуже отсутствующей кнопки (запрет заглушек, 06.09.2026).
     Стоит ДО fitHero: расчёт первого экрана меряет сгиб по низу .hero-btns. */
  (function(){
    var lead = doc.querySelector('.hero-lead') || doc.querySelector('.hero-text');
    if(!lead) return;
    /* усыновление чужой разметки (замер gap-parts.mjs 09.09.2026): на 7 страницах кнопки
       первого экрана лежали в безымянном <div style="display:flex"> — движок их не видел,
       строил ВТОРУЮ пару тех же кнопок, и расчёт сгиба мерил по ней: низ уезжал на 1003 px
       при экране 844. Блок с двумя и более .btn внутри подводки — это и есть кнопки
       первого экрана: помечаем его классом, дубль не строится, сгиб меряется по правде. */
    if(!doc.querySelector('.hero-btns')){
      var cand = lead.querySelectorAll('div, p');
      for(var i=0;i<cand.length;i++){
        if(cand[i].querySelectorAll(':scope > .btn, :scope > button, :scope > a.btn').length >= 2){
          cand[i].className = (cand[i].className ? cand[i].className + ' ' : '') + 'hero-btns';
          break;
        }
      }
    }
    if(doc.querySelector('.hero-btns')) return;
    if(!doc.getElementById('story') || !doc.getElementById('audioguide')) return;
    var box = el('div', 'hero-btns',
      '<button class="btn gold" type="button" data-mc-to="story">'
      + (T.readStory || t('chitat') + ' ↓') + '</button>'
      + '<button class="btn ghost" type="button" data-mc-to="audioguide">'
      + (T.listenGuide || '<svg aria-hidden="true" focusable="false" width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-.18em"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg> ' + t('slushat')) + '</button>');
    box.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-mc-to]') : null;
      if(!b) return;
      var t = doc.getElementById(b.getAttribute('data-mc-to'));
      if(t) t.scrollIntoView({behavior:'smooth'});
    });
    lead.appendChild(box);
  })();

  /* ── 0. высота обложки: сцена + этикетка + заголовок + кнопки влезают в первый экран ──
     Считаем от реального верха визуала, поэтому работает при любой шапке и на любом экране.
     Резерв под этикетку сцены и первую строку h1 — 26% высоты окна, но не меньше 150 и не больше 210. */
  function fitHero(){
    var v = doc.querySelector('.hero-scene, .hero-visual, .hero .bg');
    /* вторая раскладка обложки (Луна-1, Луна-9, Лобачевский): визуал — сам блок .hero,
       заголовок лежит снаружи, в .hero-text. Ограничивать высоту можно ТОЛЬКО когда внутри
       .hero нет текста: иначе max-height обрежет заголовок вместо того, чтобы поднять его. */
    if(!v){
      var hero = doc.querySelector('.hero');
      if(hero && !hero.querySelector('h1, .hero-lead, .hero-text, .hook')){
        hero.className += ' mc-cover'; v = hero;
      }
    }
    if(!v) return;
    var vh = window.innerHeight || 700, y = window.pageYOffset || 0;
    var vr = v.getBoundingClientRect(), top = vr.top + y;
    /* Нижняя граница первого экрана — не заголовок, а ДВЕ КНОПКИ под ним (museum-core, 6-бис
       п.5: «кнопки, уехавшие за сгиб, считаются отсутствующими»). Замер 08.09.2026 на 390×844:
       у эталона Шухова низ .hero-btns был на 938 px при экране 844 — резерв считался по h1
       и про кнопки не знал. Нет кнопок в разметке — планка прежняя, по заголовку. */
    var h1 = doc.querySelector('h1'), last = doc.querySelector('.hero-btns') || h1, reserve = 0;
    if(h1 && last){
      var hr = h1.getBoundingClientRect(), lr = last.getBoundingClientRect();
      var gap = (hr.top + y) - (vr.bottom + y);   /* этикетка сцены, дата, имя — всё между */
      /* в первый экран должен попасть ВЕСЬ заголовок и начало хука, а не верхние 40 px строки:
         замер 04.08 — при резерве в одну строку у Шухова на 390 px было видно 41 px из h1 */
      var need = ((lr.bottom + y) - (hr.top + y)) + 28;
      /* gap < 0 — старый формат, где заголовок лежит внутри обложки: там резерв не нужен */
      /* потолок резерва 0.70 vh (было 0.58): при 0.58 кнопкам Шухова не хватало 94 px и они
         оставались за сгибом даже после учёта их высоты. Нижний предел сцены (200 px) держит
         обложку от вырождения в полоску, поэтому потолок можно поднимать безопасно. */
      if(gap > 0) reserve = Math.min(Math.round(vh * 0.70), gap + need);
    }
    if(!reserve) reserve = Math.max(150, Math.min(210, Math.round(vh * 0.26)));
    var h = Math.max(200, Math.round(vh - top - reserve));
    doc.documentElement.style.setProperty('--hero-fit', h + 'px');
  }
  fitHero();
  window.addEventListener('load', function(){ fitHero(); window.dispatchEvent(new Event('resize')); });
  var fitT; window.addEventListener('resize', function(){
    clearTimeout(fitT); fitT = setTimeout(fitHero, 160);
  });

  /* ── 1. кнопка возврата в музей ──
     Крошки ведут в тот же музей тем же текстом, поэтому кнопка при них — третий повтор
     названия в шапке и лишние 55 px до заголовка (разбор Шухова, 04.08). */
  /* единая верхняя полоса сайта (rc-sitebar, 17.10) уже ведёт в музей полным названием — кнопка не нужна */
  var crumbHome = doc.querySelector('nav.rc-sitebar a.rc-sb-museum') || doc.querySelector('nav.crumbs a[href="' + (M.href || '') + '"]');
  var oldBack = doc.querySelector('.backbtn');
  if(oldBack && crumbHome && oldBack.getAttribute('href') === M.href && oldBack.parentNode){
    oldBack.parentNode.removeChild(oldBack);   /* кнопка, вшитая в HTML до появления крошек */
    oldBack = null;
  }
  if(!oldBack && M.href && !crumbHome){
    var back = el('a','backbtn','<span class="ar">←</span>'+(M.title||t('muzey')));
    back.href = M.href;
    body.insertBefore(back, body.firstChild);
  }

  /* ── 2. строка «Поделиться» — сразу под обложкой ── */
  var anchor = doc.querySelector('.hero') || doc.querySelector('nav.crumbs') || doc.querySelector('header');
  /* строку ставит сборка (full-pages.mjs, data-chrome-share) — без сдвига обложки; обработчик всё равно наш */
  var madeShare = !!doc.querySelector('.sharerow[data-chrome-share]');
  /* C.shareRow === false — строку не ставим: на странице уже есть свой блок «Поделиться» (сборка, full-pages.mjs)
     или его даёт блок поддержки (страница дня Astro). Одна строка «Поделиться» на страницу — замер glazami п.16. */
  if(C.shareRow !== false && !doc.querySelector('.sharerow') && anchor && anchor.parentNode){
    madeShare = true;
    var srow = el('div','sharerow',
      '<button class="sharebtn" type="button" id="sharebtn"><span>⤴</span>'+(T.share||t('share'))+'</button>'
      + '<span class="sharehint" id="sharehint"></span>');
    anchor.parentNode.insertBefore(srow, anchor.nextSibling);
  }
  /* обработчик вешаем только на свою кнопку: где .sharerow был в HTML, там уже есть свой скрипт */
  if(madeShare) (function(){
    var h = doc.getElementById('sharehint');
    /* отклик «скопировано» — 2 с, с aria-live (19.10); в режиме слабовидящих (html.rc-slabovid) — 6 с (20.10) */
    if(h){h.setAttribute('role','status'); h.setAttribute('aria-live','polite');}
    var hintT = 0;
    function hint(t){if(!h)return; h.textContent=t; h.style.display='inline';
      clearTimeout(hintT); hintT = setTimeout(function(){h.style.display='none';},
        doc.documentElement.classList.contains('rc-slabovid') ? 6000 : 2000);}
    function share(){
      var url = location.href.split('#')[0];
      var s = C.share || {};
      var payload = {title: s.title || doc.title, text: s.text || '', url: url};
      if(navigator.share){navigator.share(payload).catch(function(){}); return;}
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(url).then(function(){hint(t('skopirovana'));}, function(){hint(url);});
        return;
      }
      hint(url);
    }
    ['sharebtn','sharefinal'].forEach(function(id){
      var b = doc.getElementById(id); if(b) b.addEventListener('click', share);
    });
  })();

  /* ── 3. липкие чипсы разделов ── */
  var nav = doc.getElementById('secnav'), madeNav = false;
  if(!nav){
    var secs = [].slice.call(doc.querySelectorAll('section[id],div[id="routewrap"],div[id="zoomwrap"]'));
    var chips = [];
    secs.forEach(function(s){
      var id = s.id;
      if(!id || SKIP[id]) return;
      if(Array.isArray(C.navIds) && C.navIds.indexOf(id) === -1) return;
      var lab = s.getAttribute('data-nav') || (C.labels && C.labels[id]) || (LABEL[id] && t(LABEL[id]));
      if(!lab) return;
      if(chips.some(function(c){return c.lab === lab;})) return;   /* «Игра 1/2» — один чип */
      chips.push({id:id, lab:lab});
    });
    if(chips.length > 2){
      madeNav = true; nav = el('nav'); nav.id = 'secnav'; nav.setAttribute('aria-label',t('razdely'));
      var row = el('div','row');
      if(M.href && C.showMuseumHome !== false){var hm = el('a','home', M.homeLabel || '← ' + t('muzey')); hm.href = M.href; row.appendChild(hm);}
      chips.forEach(function(c){var a = el('a', null, c.lab); a.href = location.href.split('#')[0] + '#' + c.id; row.appendChild(a);});
      nav.appendChild(row);
      var prog = el('div','prog'); prog.id = 'secprog'; nav.appendChild(prog);
      /* страницы дней носят урезанную .daynav (6 ссылок, без «← Музей», подсветки и прогресса) —
         занимаем её место, чтобы не было двух липких панелей друг на друге */
      var old = doc.querySelector('.daynav');
      if(old && old.parentNode){
        old.parentNode.insertBefore(nav, old);
        old.parentNode.removeChild(old);
      } else {
        var host = doc.querySelector('.sharerow') || anchor;
        if(host && host.parentNode) host.parentNode.insertBefore(nav, host.nextSibling);
        else body.insertBefore(nav, body.firstChild);
      }
    }
  }
  /* #secnav из сборки (full-pages.mjs, data-chrome-nav) — разметка готова, не создаём заново, только поведение */
  if(nav && (madeNav || nav.hasAttribute('data-chrome-nav'))){
    /* если шапка сама липкая — встаём под неё, а не поверх */
    var top = 0;
    [].slice.call(doc.querySelectorAll('header')).forEach(function(hd){
      var cs = getComputedStyle(hd);
      if(cs.position === 'sticky' && parseInt(cs.top || '0', 10) === 0) top = Math.max(top, hd.offsetHeight);
    });
    if(top){
      nav.style.top = top + 'px';
      nav.style.zIndex = '25';
      var sm = doc.createElement('style');
      sm.textContent = 'section[id]{scroll-margin-top:' + (top + 52) + 'px}';
      doc.head.appendChild(sm);
    }
  }
  if(nav){
    var nrow = nav.querySelector('.row'), nprog = doc.getElementById('secprog');
    /* Р383: на узком экране чипы, которые не влезают, не режутся краем («Ещ…»): строка переносится, видна первая,
       остальные — под кнопкой «Все ▾». Вид — rc-secnav.css (.sv, .vse). */
    if(nrow && !nav.querySelector('.vse')){
      var vse = el('button','vse',t('vse') + ' ▾'); vse.type = 'button'; vse.setAttribute('aria-expanded','false');
      vse.setAttribute('aria-label',t('vseRazdely'));
      var svSet = function(open){
        nav.classList.toggle('open', open); vse.setAttribute('aria-expanded', open ? 'true' : 'false');
        vse.textContent = open ? t('svernut') + ' ▴' : t('vse') + ' ▾';
      };
      vse.addEventListener('click', function(){ svSet(!nav.classList.contains('open')); });
      nrow.addEventListener('click', function(e){ if(e.target.closest('a')) svSet(false); });
      var svFit = function(){
        nav.classList.remove('sv'); svSet(false);
        if(nrow.scrollWidth <= nrow.clientWidth + 1){ if(vse.parentNode) nav.removeChild(vse); return; }
        var cs = getComputedStyle(nrow), first = nrow.querySelector('a');
        nav.style.setProperty('--sv-h', (first.offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)) + 'px');
        nav.classList.add('sv'); if(!vse.parentNode) nav.insertBefore(vse, nrow.nextSibling);
      };
      svFit(); addEventListener('resize', svFit, {passive:true});
    }
    /* якорь бывает и «адрес-страницы#id» (сборка ставит адрес: при <base> голый # уводит в папку музея) */
    var links = [].slice.call(nav.querySelectorAll('a[href*="#"]:not(.home)'));
    var targets = links.map(function(a){return doc.getElementById(a.getAttribute('href').split('#')[1]);});
    var navH = nav.offsetHeight, tick = 0;
    var upd = function(){
      var y = window.scrollY || doc.documentElement.scrollTop;
      var h = doc.documentElement.scrollHeight - window.innerHeight;
      var pct = h > 0 ? Math.min(100, y / h * 100) : 0;
      if(nprog) nprog.style.width = pct.toFixed(1) + '%';
      var cur = -1;
      for(var i=0;i<targets.length;i++){
        if(targets[i] && targets[i].getBoundingClientRect().top <= navH + 50) cur = i;
      }
      for(var j=0;j<links.length;j++) links[j].classList.toggle('on', j === cur);
      if(cur > -1 && nrow && !C.stableNav){
        var a = links[cur], l = a.offsetLeft, r = l + a.offsetWidth;
        if(l < nrow.scrollLeft + 10) nrow.scrollLeft = Math.max(0, l - 14);
        else if(r > nrow.scrollLeft + nrow.clientWidth - 10) nrow.scrollLeft = r - nrow.clientWidth + 14;
      }
      /* стрелки показываем, когда читатель уже втянулся: страницы дней длинные,
         поэтому порог в абсолютной прокрутке, а не в процентах */
      if(arrows.length){
        var on = y > window.innerHeight * 0.8;
        arrows.forEach(function(x){x.classList.toggle('show', on);});
      }
    };
    var arrows = [];

    /* ── 4. прилипшие стрелки «пред / след» ── */
    [['prev','←',C.prev],['next','→',C.next]].forEach(function(cfg){
      var d = cfg[2]; if(!d || !d.href) return;
      if(doc.querySelector('.mcnav.'+cfg[0])) return;
      var a = el('a','mcnav '+cfg[0]);
      a.href = d.href;
      a.setAttribute('aria-label', t(cfg[0]==='prev'?'pred':'sled') + ': '+(d.title||''));
      var ar = el('span','ar', cfg[1]), tx = el('span','tx', d.title || '');
      if(cfg[0]==='prev'){a.appendChild(ar); a.appendChild(tx);} else {a.appendChild(tx); a.appendChild(ar);}
      body.appendChild(a); arrows.push(a);
    });

    addEventListener('scroll', function(){
      if(tick) return;
      tick = requestAnimationFrame(function(){tick = 0; upd();});
    }, {passive:true});
    addEventListener('resize', function(){navH = nav.offsetHeight; upd();});
    upd();
  }

  /* ── 5. строка «Случайное · Все экспонаты · В город-музей» ── */
  (function(){
    if(doc.querySelector('.wayrow')) return;
    var all = C.all || (M.href ? {href:M.href, label:t('vseEksponaty')} : null);
    var pool = (C.random || []).filter(function(u){
      return u.split('/').pop() !== location.pathname.split('/').pop();
    });
    var row = el('div','wayrow');
    /* r833: в «Куда дальше» с карточками «Весь музей» и «Город-музей» те же ссылки второй раз не ставим — только кубик */
    var inside = doc.getElementById('kuda-dalshe');
    var kartochki = !!(inside && inside.querySelector('.kd-grid'));
    if(pool.length){
      var d = el('a','dice', T.dice || '🎲 ' + t('sluchaynoe'));
      d.href = '#';
      d.addEventListener('click', function(e){
        e.preventDefault();
        location.href = pool[Math.floor(Math.random() * pool.length)];
      });
      row.appendChild(d);
    }
    if(!kartochki && all && all.href){var a2 = el('a', null, all.label || T.all || t('vseEksponaty')); a2.href = all.href; row.appendChild(a2);}
    var city = C.city || '../../index.html';
    if(!kartochki){var a3 = el('a', null, T.city || t('gorod')); a3.href = city; row.appendChild(a3);}
    if(row.children.length < (kartochki ? 1 : 2)) return;

    /* по стандарту строка живёт в блоке «Куда дальше»; где его нет —
       ставим её после последнего смыслового блока, а не внутрь чужой секции */
    var after = doc.getElementById('catalog') || doc.getElementById('calendar');
    if(inside) inside.appendChild(row);
    else if(after && after.parentNode) after.parentNode.insertBefore(row, after.nextSibling);
    else body.appendChild(row);
  })();
})();
