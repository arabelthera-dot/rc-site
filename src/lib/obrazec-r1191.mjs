// Образец одной страницы (Р1190, Р1191): «Музей военных побед России», 1 января. Включается флагом obrazecR1191
// (src/data/nastroyki.json, «музей/ММ-ДД» или «музей») только у карточки dni-shablon и только на русской странице;
// у остальных дней src/layouts/DenObshchiy.astro рисует всё как прежде. Подписи разделов — только русские (п.3 задания).
// Пустое поле карточки — нет блока: svyaz_segodnya (п.21), dokument_epohi (п.22), metki_uroka (п.26).
// Время чтения (п.24) — по словам текста, 180 слов в минуту (образец — Medium,
// справка Medium «Read time»). «Сохранить себе» (п.23) — альбом в localStorage
// браузера, без входа; «Поделиться альбомом» — ссылка с ключами дней в адресе (#albom=…), на сервер ничего не уходит.
import fs from 'node:fs';
import nastroyki from '../data/nastroyki.json' with { type: 'json' };
import { vyshel } from './vyhod.mjs';

export const obrazecOn = (d, ru) => {
  const spisok = nastroyki.obrazecR1191;
  return Boolean(ru && Array.isArray(spisok) && (spisok.includes(d.muzei) || spisok.includes(`${d.muzei}/${d.key}`)));
};

const bezTegov = (x) => String(x ?? '').replace(/<[^>]+>/g, ' ');
const slova = (x) => bezTegov(x).split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;
export const minut = (n) => Math.max(1, Math.ceil(n / 180));

// п.24: минуты рассказа и каждого блока фактов; null — текста нет.
export const vremyaChteniya = (d) => {
  const st = d.story ? [d.story.intro, ...(d.story.udary ?? []).flatMap((u) => [u.summary, u.t, u.text, u.html, u.details]), ...(d.story.abzacy ?? [])] : [];
  const story = slova(st.join(' '));
  const fakty = [d.fakty ?? []].flat().map((b) => ({ id: b.id, n: slova((b.udary ?? []).flatMap((u) => [u.summary, u.t, u.text, u.html, u.details]).join(' ')) }));
  return { story: story ? minut(story) : null, fakty: Object.fromEntries(fakty.filter((b) => b.id && b.n).map((b) => [b.id, minut(b.n)])) };
};

// Дни музея из src/content/days/<музей>: заголовок и крючок; скрытые до «да» и не вышедшие — не берутся.
const dniMuzeya = (muzei) => {
  const dir = `src/content/days/${muzei}`;
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /^\d\d-\d\d\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')))
    .filter((x) => x.key && vyshel(x)).map((x) => ({ key: x.key, title: bezTegov(x.title).trim(), hook: bezTegov(x.hook).trim() }));
};
// Основа слова — первые 6 букв слов от 5 букв: «Кавказ», «Кавказа», «Кавказе» — одна основа.
const osnovy = (x) => new Set((bezTegov(x).toLowerCase().match(/[\p{L}]{5,}/gu) ?? []).map((w) => w.slice(0, 6)));
const SHUM = new Set(['января', 'февра', 'марта', 'апреля', 'июля', 'августа', 'сентяб', 'октябр', 'ноября', 'декабр', 'началс', 'начало', 'которы', 'тогда', 'снова', 'через', 'после', 'войска']);

// п.18 «Похожие дни»: общие основы слов заголовка и крючка с другими днями музея, до четырёх.
export const pohozhieDni = (d, skolko = 4) => {
  const svoi = [...osnovy(`${d.lead.h1} ${d.lead.hook} ${d.head.sobytie ?? ''}`)].filter((w) => !SHUM.has(w));
  return dniMuzeya(d.muzei).filter((x) => x.key !== d.key)
    .map((x) => { const u = osnovy(`${x.title} ${x.hook}`); return { ...x, ball: svoi.filter((w) => u.has(w)).length }; })
    .filter((x) => x.ball > 0).sort((a, b) => b.ball - a.ball || a.key.localeCompare(b.key)).slice(0, skolko);
};

// п.26 «Для урока»: по каждой метке — дни музея, где основа метки есть в заголовке или крючке; метка без дней — не выводится.
export const dlyaUroka = (d) => (d.metki_uroka ?? []).map((m) => {
  const os = [...osnovy(m)];
  const dni = os.length ? dniMuzeya(d.muzei).filter((x) => { const u = osnovy(`${x.title} ${x.hook}`); return os.every((w) => u.has(w)); }) : [];
  return { metka: m, dni: dni.slice(0, 12) };
}).filter((x) => x.dni.length > 1);

const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MES = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const kogda = (k) => `${parseInt(k.slice(3))} ${MES[parseInt(k.slice(0, 2)) - 1]}`;
const adresDnya = (muzei, k) => `/muzei/${muzei}/den/${k}/`;
const spisokDney = (muzei, dni) => `<ul class="obr-chipy">${dni.map((x) => `<li><a class="chip" href="${adresDnya(muzei, x.key)}">${kogda(x.key)} · ${esc(x.title)}</a></li>`).join('')}</ul>`;

// п.2–3 задания: загадка на завтра сразу за роликом и гидом; ответ и поле догадки — в блоке #return у календаря.
export const zagadkaHtml = (d) => d.return?.q ? `<section class="block" id="obr-zagadka"><div class="wrap"><div class="kicker">Загадка на завтра</div>`
  + `<p class="obr-zagadka-q">${d.return.q}</p><p><a href="#calendar">Ответить — у календаря</a> · ответ откроется завтра</p></div></section>` : '';

export const svyazHtml = (d) => d.svyaz_segodnya ? `<section class="block" id="svyaz-segodnya"><div class="wrap"><div class="kicker">Связь с сегодняшним днём</div>`
  + `<p class="obr-svyaz">${d.svyaz_segodnya}</p></div></section>` : '';

export const dokumentHtml = (d) => {
  const x = d.dokument_epohi;
  if (!x) return '';
  return `<section class="block" id="dokument-epohi"><div class="wrap"><div class="kicker">Голос эпохи</div>`
    + `<blockquote class="obr-dok"><p>${x.tekst}</p><footer>${x.kto}, ${x.kogda} · <a href="${esc(x.istochnik_url)}" target="_blank" rel="noopener">источник</a></footer></blockquote></div></section>`;
};

export const pohozhieHtml = (d, dni) => dni.length ? `<section class="block" id="pohozhie-dni"><div class="wrap"><div class="kicker">Похожие дни</div>`
  + `<h2>Ещё об этом в музее</h2>${spisokDney(d.muzei, dni)}</div></section>` : '';

export const urokHtml = (d, podborki) => podborki.length ? `<section class="block" id="dlya-uroka"><div class="wrap"><div class="kicker">Для урока</div>`
  + `<h2>Подборки по темам дня</h2>${podborki.map((p) => `<h3>${esc(p.metka)}</h3>${spisokDney(d.muzei, p.dni)}`).join('')}</div></section>` : '';

export const sohranitHtml = (d) => `<section class="block" id="sohranit" data-den="${d.muzei}/${d.key}" data-imya="${esc(bezTegov(d.lead.h1).trim())}"><div class="wrap">`
  + `<div class="kicker">Сохранить себе</div><h2>Мой альбом</h2><p class="obr-tiho">Без входа и регистрации: альбом живёт в этом браузере.</p>`
  + `<p class="obr-knopki"><button type="button" class="btn gold" id="albom-dobavit">Сохранить день в альбом</button> <button type="button" class="btn ghost" id="albom-podelitsya" hidden>Поделиться альбомом</button></p>`
  + `<p id="albom-soobshchenie" role="status" aria-live="polite" class="obr-tiho"></p><ul class="obr-chipy" id="albom-spisok"></ul></div></section>`;

// «Ещё в этом зале»: оглавление разделов за путём; разделы сверх десяти открытых — свёрнуты, раскрываются по ссылке.
export const zalHtml = () => `<nav class="block" id="eshche-v-zale" aria-label="Ещё в этом зале"><div class="wrap"><div class="kicker">Ещё в этом зале</div><ol id="zal-spisok"></ol></div></nav>`;

// Подпись оставляет родные «ещё/свернуть»: font-size:0 + псевдоэлемент ⓘ ронял WebKit при раскладке сцены.
export const OBRAZEC_CSS = `html[data-obrazec="r1191"] .crumbs{display:none}
@media (min-width:700px){html[data-obrazec="r1191"] .crumbs{display:block}}
html[data-obrazec="r1191"] .hero-fig .scene-cap-t{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html[data-obrazec="r1191"] .hero-fig .scene-cap summary{display:flex;gap:8px;align-items:center;min-width:0}
html[data-obrazec="r1191"] .hero-fig .scene-hint{display:none}
@media (max-width:520px){html[data-obrazec="r1191"] .hero-fig .hero-scene{max-height:32vh}html[data-obrazec="r1191"] .hero-lead h1{margin-top:0}
html[data-obrazec="r1191"] .hero-lead .hook{margin-top:2px}
html[data-obrazec="r1191"] .hero-lead .date-origin,html[data-obrazec="r1191"] .hero-lead .who,html[data-obrazec="r1191"] .hero-lead .museum,html[data-obrazec="r1191"] .hero-lead .date-chip{display:none}}
@media (max-width:520px) and (max-height:700px){html[data-obrazec="r1191"] .hero-fig .hero-scene{max-height:130px!important}}
html[data-obrazec="r1191"] body{padding-bottom:calc(96px + env(safe-area-inset-bottom))}
html[data-obrazec="r1191"] #quiz,html[data-obrazec="r1191"] .wrap{scroll-margin-bottom:96px}
html[data-obrazec="r1191"] #quiz .wrap,html[data-obrazec="r1191"] #stavka .wrap{padding-right:max(16px,64px)}
@media (min-width:700px){html[data-obrazec="r1191"] #quiz .wrap,html[data-obrazec="r1191"] #stavka .wrap{padding-right:16px}}
html[data-obrazec="r1191"] .obr-chipy{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px}
html[data-obrazec="r1191"] .obr-tiho{color:var(--muted);max-width:62ch}
html[data-obrazec="r1191"] .obr-dok{margin:0;padding:12px 18px;border-left:3px solid var(--gold);max-width:62ch}
html[data-obrazec="r1191"] .obr-dok footer{color:var(--muted);font-size:14px;margin-top:8px}
html[data-obrazec="r1191"] .obr-zagadka-q{font-size:19px;max-width:62ch}
html[data-obrazec="r1191"] .obr-min{color:var(--muted);font-size:13px;font-weight:400;margin-left:8px;white-space:nowrap}
html[data-obrazec="r1191"] #zal-spisok{columns:2 160px;padding-left:1.2em}html[data-obrazec="r1191"] #zal-spisok li{margin:.3em 0;break-inside:avoid}
html[data-obrazec="r1191"] section.block[data-svernut]>.wrap>:not(.kicker):not(h2):not(.obr-razvernut){display:none}
html[data-obrazec="r1191"] section.block[data-svernut]{padding-top:18px;padding-bottom:18px}`;

// Путь: картинка → заголовок → 3 факта → ролик и гид → загадка на завтра. Ролик и гид переносятся к началу при разборе
// страницы (скрипт стоит сразу за #audioguide, до первой отрисовки этих мест); без скриптов — прежний порядок.
export const PERENOS_JS = `(function(){var m=document.getElementById('obr-put');if(!m)return;['video','audioguide'].forEach(function(id){var e=document.getElementById(id);if(e)m.parentNode.insertBefore(e,m)});})();`;

// Оглавление «Ещё в этом зале», не больше 10 открытых разделов, альбом.
export const OBRAZEC_JS = `(function(){var z=document.getElementById('sohranit')||document.getElementById('story');if(!z)return;['na-telefon','podelitsya'].forEach(function(id){var e=document.getElementById(id);if(e)z.parentNode.insertBefore(e,z.nextSibling);});})();
(function(){
var zal=document.getElementById('eshche-v-zale'),ol=document.getElementById('zal-spisok');
if(zal&&ol){var put={hero:1,'dve-minuty':1,'dve-minuty-dalshe':1,stavka:1,video:1,audioguide:1,'obr-zagadka':1},otkryto=0,vse=[].slice.call(document.querySelectorAll('section.block[id]'));
vse.forEach(function(s){if(s.hidden||s.closest('[hidden]'))return;var h=s.querySelector('h2'),k=s.querySelector('.kicker,.kd-kicker');var t=((k&&k.textContent)||(h&&h.textContent)||'').trim();
if(put[s.id]){otkryto++;return}if(!t)return;var a=document.createElement('a');a.href='#'+s.id;a.textContent=t;var li=document.createElement('li');li.appendChild(a);ol.appendChild(li);
if(s.compareDocumentPosition(zal)&Node.DOCUMENT_POSITION_PRECEDING){otkryto++;if(otkryto>10&&h){s.setAttribute('data-svernut','');var b=document.createElement('button');b.type='button';b.className='btn ghost obr-razvernut';b.textContent='Развернуть';b.onclick=function(){s.removeAttribute('data-svernut');b.remove()};h.insertAdjacentElement('afterend',b)}}});
var otkr=function(){var id=location.hash.slice(1),s=id&&document.getElementById(id);if(s&&s.hasAttribute('data-svernut')){s.removeAttribute('data-svernut');var b=s.querySelector('.obr-razvernut');if(b)b.remove()}};addEventListener('hashchange',otkr);otkr();if(!ol.children.length)zal.hidden=true}
var box=document.getElementById('sohranit');if(!box)return;var K='rc-albom',spisok=document.getElementById('albom-spisok'),msg=document.getElementById('albom-soobshchenie'),dob=document.getElementById('albom-dobavit'),pod=document.getElementById('albom-podelitsya');
var chit=function(){try{return JSON.parse(localStorage.getItem(K)||'[]')}catch(e){return[]}},pis=function(a){try{localStorage.setItem(K,JSON.stringify(a))}catch(e){msg.textContent='Браузер не даёт сохранить: закрыт доступ к памяти сайта.'}};
var den=box.dataset.den,imya=box.dataset.imya;
var iz=(location.hash.match(/^#albom=([\\w\\/,-]+)/)||[])[1];if(iz){var a0=chit(),nov=0;iz.split(',').forEach(function(k){if(/^[a-z-]+\\/\\d\\d-\\d\\d$/.test(k)&&!a0.some(function(x){return x.k===k})){a0.push({k:k,t:k});nov++}});pis(a0);msg.textContent=nov?'Добавлено из присланного альбома: '+nov+'.':'Эти дни уже в альбоме.'}
var ris=function(){var a=chit();spisok.textContent='';a.forEach(function(x){var p=x.k.split('/'),li=document.createElement('li'),l=document.createElement('a');l.className='chip';l.href=x.h||'/muzei/'+p[0]+'/den/'+p[1]+'/';l.textContent=x.t;li.appendChild(l);spisok.appendChild(li)});
var est=a.some(function(x){return x.k===den});dob.textContent=est?'Убрать из альбома':'Сохранить день в альбом';pod.hidden=!a.length};
dob.onclick=function(){var a=chit(),i=a.findIndex(function(x){return x.k===den});if(i<0){a.push({k:den,t:imya,h:location.pathname});msg.textContent='День сохранён в альбом.'}else{a.splice(i,1);msg.textContent='День убран из альбома.'}pis(a);ris()};
pod.onclick=function(){var u=location.origin+location.pathname+'#albom='+chit().map(function(x){return x.k}).join(',');if(navigator.share)navigator.share({title:'Мой альбом',url:u}).catch(function(){});else if(navigator.clipboard)navigator.clipboard.writeText(u).then(function(){msg.textContent='Ссылка на альбом скопирована.'},function(){msg.textContent=u});else msg.textContent=u};
ris()})();`;
