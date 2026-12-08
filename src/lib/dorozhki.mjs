// Две дорожки «Ребёнку · 10 минут» / «Взрослому · весь зал» и «Игровая комната» одним блоком
// (стандарт искусства, 00-svod.md «Изменить 2» и «Изменить 3», альбом образцов п.40–41, Р1103).
// Образцы: Rijksmuseum — маршруты по залу для семьи и детей (https://www.rijksmuseum.nl/en/families-and-children/family-route),
// Louvre Kids — отдельный детский вход в те же залы (https://petitlouvre.louvre.fr/jeux-de-piste — «Petit Louvre»).
// Всё машиной из полей дня, которые уже есть (zum, stavka, pazl, poryadok, kompoziciya, sravnenie, ohota za motivom, igra, raskraska, poza, quiz, fakty);
// новых полей нет. Пока — только дни-образцы DNI; выключатель — PUBLIC_DOROZHKI=0.
// Разметка — src/layouts/DenIskusstvo.astro (#doroga под кнопками первого экрана, #igrovaya перед играми);
// вид и поведение — строками ниже, вставляются в страницу как у «Вспомни» (своих файлов в public/ нет).
import { stroka } from './yazyki.mjs';

// 01-01..01-09 — под эталон 01-10..12 (п.34, Р1141); 01-13..15 — п.57; 01-17, 01-20..25, 01-30, 01-31 — п.33; 01-26, 01-27 — п.33/п.57; 01-28, 01-29 — п.33/п.57.
export const DNI = new Set(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '17', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '31'].map((n) => `iskusstvo/01-${n}`));
export const dorozhkiOn = (d) => process.env.PUBLIC_DOROZHKI !== '0' && DNI.has(`${d.muzei}/${d.key}`);

// Игры дня по порядку страницы; «Найди деталь» живёт в зуме у картины, ставка — перед историей (ответ — в ней, Р928),
// поэтому в комнате у них плитка-ссылка, остальные игры стоят в самой комнате.
export const igryDnya = (d, { rsk, g, bez, mo, poza, code = 'ru' } = {}) => [
  d.zum?.detali?.celi?.length && { id: 'zoom', t: stroka(code, 'ikNaydiDetal'), p: stroka(code, 'ikUKartiny'), min: 3 },
  d.stavka?.vopros && { id: 'stavka', t: stroka(code, 'ikStavka'), p: stroka(code, 'ikPeredIstoriey'), min: 1 },
  d.pazl && { id: 'pazl', t: stroka(code, 'ikPazl'), min: 2 },
  d.poryadok && { id: 'poryadok', t: stroka(code, 'ikPoryadok'), min: 2 },
  d.kompoziciya && { id: 'kompoziciya', t: stroka(code, 'ikKompoziciya'), min: 2 },
  d.sravnenie && { id: 'sravnenie', t: stroka(code, 'ikSravnenie'), min: 2 },
  mo && { id: 'motiv', t: stroka(code, 'moKicker'), min: 2 },
  g && { id: 'games', t: g.h2 || stroka(code, 'ikIgra'), min: 3 },
  rsk && { id: 'raskraska', t: stroka(code, 'ikRaskraska'), min: 3 },
  poza && { id: 'poza', t: stroka(code, 'diPozaKicker'), min: 2 },
  !bez && d.quiz && { id: 'quiz', t: stroka(code, 'ikViktorina'), min: 2 },
].filter(Boolean);

// Детская дорожка — не больше 10 минут: картина целиком, потом игры руками (найди деталь, пазл, раскраска или
// композиция, викторина); чтение (история, факты, судьба, источники) на ней свёрнуто.
const DETSKIE = ['zoom', 'pazl', 'raskraska', 'kompoziciya', 'quiz'];
export const dorogaRebenka = (d, igry, code = 'ru') => {
  const est = new Map(igry.map((x) => [x.id, x]));
  const shagi = [d.oblozhka && { id: 'hero', t: stroka(code, 'dmOblozhka'), min: 1 }];
  let min = 1;
  for (const id of DETSKIE) {
    const x = est.get(id);
    if (!x || (id === 'kompoziciya' && est.has('raskraska')) || min + x.min > 10) continue;
    shagi.push(x); min += x.min;
  }
  return shagi.filter(Boolean);
};

// Взрослая дорожка — весь зал по порядку страницы: история, факты, ролик, аудиогид, игровая комната, источники.
export const dorogaVzroslogo = (d, faktyId, code = 'ru') => [
  d.story && { id: 'story', t: d.story.h2 || stroka(code, 'dmTayna') },
  faktyId && { id: faktyId, t: stroka(code, 'ikFakty') },
  d.video && { id: 'video', t: stroka(code, 'ikRolik') },
  d.audioguide && { id: 'audioguide', t: stroka(code, 'ikAudiogid') },
  { id: 'igrovaya', t: stroka(code, 'ikKicker') },
  { id: 'sources', t: stroka(code, 'ikIstochniki') },
].filter(Boolean);

// На детской дорожке свёрнуто чтение; игры, ролик, аудиогид, счёт и итог остаются.
export const dorozhkiCss = (faktyIds = []) => `
.doroga{margin-top:18px}
.doroga-k{display:flex;gap:10px;flex-wrap:wrap}
.doroga-k .btn[aria-pressed="true"]{background:var(--gold);color:#0b1626;border-color:var(--gold)}
.doroga-put{margin:12px 0 0;padding-left:1.4em;color:var(--muted);max-width:62ch}
.doroga-put li{margin:4px 0}
.doroga-put a{color:var(--gold)}
.ik-plitki{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;list-style:none;padding:0;margin:14px 0 0}
.ik-plitki a{display:block;height:100%;padding:12px 14px;border:1px solid rgba(201,168,76,.35);border-radius:14px;color:inherit;text-decoration:none}
.ik-plitki b{display:block;color:var(--gold)}
.ik-plitki span{display:block;color:var(--muted);font-size:13px;margin-top:4px}
/* зал комнаты — игры подряд за плитками, одной золотой линией слева */
:is(#pazl,#poryadok,#kompoziciya,#shtorka,#sravnenie,#games,#raskraska,#motiv,#poza,#quiz){border-left:3px solid rgba(201,168,76,.35)}
html[data-doroga="rebenok"] .ik-plitki li:has(a[href="#stavka"]),
html[data-doroga="rebenok"] :is(#dve-minuty,#stavka,#stavka-sverka,#story,#sudba,#kadry,#sources,#svyazi,#uchitelyu${faktyIds.map((id) => `,#${id}`).join('')}){display:none}
`;

export const DOROZHKI_JS = `(function(){var D=document,H=D.documentElement,K='rc-doroga',B=D.querySelectorAll('[data-doroga-k]');if(!B.length)return;
function st(v){if(v==='rebenok')H.dataset.doroga=v;else delete H.dataset.doroga;
B.forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.dorogaK===v))});
D.querySelectorAll('[data-doroga-put]').forEach(function(p){p.hidden=p.dataset.dorogaPut!==v})}
var v=new URLSearchParams(location.search).get('doroga');if(v!=='rebenok'&&v!=='vzrosly'){try{v=localStorage.getItem(K)}catch(e){v=null}}
st(v||'');
B.forEach(function(b){b.addEventListener('click',function(){var n=b.getAttribute('aria-pressed')==='true'?'':b.dataset.dorogaK;
try{n?localStorage.setItem(K,n):localStorage.removeItem(K)}catch(e){}st(n)})})})();`;
