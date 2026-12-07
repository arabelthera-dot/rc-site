// «Охота за мотивом» (перечень образцов п.29, Р1098 — образцы 01-10..12 искусства; аналог — Rijksmuseum, детали картин
// в Rijksstudio и «Details» https://www.rijksmuseum.nl/en/rijksstudio/details). Посетителю показывают кусок холста
// крупно — без названия, — и он находит это место на всей картине: нажимает пальцем или выбирает часть холста кнопкой.
// Куски — точки зума дня: zum.sparks (золотые точки) и zum.detali.celi («Найди деталь»), кадр вырезается из файла зума
// фоном CSS — новых картинок нет, надписей на картинке нет (Р18): название и пояснение — вёрсткой после находки.
// Сквозная часть: у точки поле tema («лицо», «музыка», «надпись»); одинаковая тема у точек других дней музея даёт
// ссылки «тот же мотив — в другие дни» на их охоту (#motiv). Блок есть только у дня, где хоть одна точка с tema,
// — остальные дни байт в байт как были. Откат — убрать «iskusstvo» из ohotaMotiv в src/data/nastroyki.json.

const PROCENT_KADRA = 0.2; // ширина куска — доля ширины холста
const DO_KUSKOV = 6;

// Все точки дня с координатами: сначала золотые точки, затем цели «Найди деталь»; совпавшие места (ближе 0.04) — один раз.
export function kuskiDnya(d) {
  const z = d?.zum;
  if (!z) return [];
  const vse = [...(z.sparks ?? []).map((p) => ({ x: p.x, y: p.y, n: p.t, d: p.d, tema: p.tema })),
    ...(z.detali?.celi ?? []).map((p) => ({ x: p.x, y: p.y, n: p.n, d: p.d ?? '', tema: p.tema }))];
  const out = [];
  for (const p of vse) if (!out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.04)) out.push(p);
  return out.slice(0, DO_KUSKOV);
}

export const estOhota = (d) => kuskiDnya(d).some((p) => p.tema);

// Кадр куска фоном CSS: квадрат PROCENT_KADRA ширины холста вокруг точки, у края холста прижат внутрь.
export function kadrStil(z, p) {
  const fw = PROCENT_KADRA, fh = Math.min(0.95, fw * z.width / z.height);
  const pos = (c, f) => Math.round(Math.min(1, Math.max(0, (c - f / 2) / (1 - f))) * 1000) / 10;
  return `background-image:url('${z.src}');background-size:${Math.round(100 / fw)}% ${Math.round(1000 / fh) / 10}%;background-position:${pos(p.x, fw)}% ${pos(p.y, fh)}%`;
}

// Часть холста 3×3 (по строкам iskZony: вверху слева … внизу справа) — для кнопок без мыши.
export const zonaTochki = (p) => Math.min(2, Math.floor(p.y * 3)) * 3 + Math.min(2, Math.floor(p.x * 3));

// Тот же мотив в других днях музея: по каждой теме дня — дни с точкой той же темы (без этого дня), до n на тему.
export function motivyVDrugihDnyah(d, kartochki, n = 6) {
  const temy = [...new Set(kuskiDnya(d).map((p) => p.tema).filter(Boolean))];
  return temy.map((tema) => ({
    tema,
    dni: kartochki
      .filter((k) => k.muzei === d.muzei && k.key !== d.key)
      .map((k) => { const ku = kuskiDnya(k), nomer = ku.findIndex((p) => p.tema === tema); return { key: k.key, h1: k.lead?.h1 ?? '', kusok: ku[nomer], nomer }; })
      .filter((k) => k.kusok)
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(0, n),
  })).filter((t) => t.dni.length);
}

// Скрипт охоты: кусок за куском; попал (ближе 0.12 по холсту или та часть холста) — название, пояснение, следующий.
export const ohotaJs = `(function(){var B=document.getElementById('motiv');if(!B)return;var K=[].slice.call(B.querySelectorAll('.mo-kusok')),H=B.querySelector('.mo-holst'),O=B.querySelector('.mo-otvet'),N=B.querySelector('.mo-dalshe'),i=0,M=JSON.parse(B.getAttribute('data-m'));
function pokaz(){K.forEach(function(k,j){k.hidden=j!==i});O.textContent='';N.hidden=true;B.querySelector('.mo-schet').textContent=(i+1)+' / '+K.length}
function nashel(){var k=K[i];O.textContent=M.da+' '+k.getAttribute('data-n')+'. '+k.getAttribute('data-d');var t=B.querySelector('.mo-tochka');t.style.left=(k.getAttribute('data-x')*100)+'%';t.style.top=(k.getAttribute('data-y')*100)+'%';t.hidden=false;N.hidden=false;N.textContent=i<K.length-1?M.dalshe:M.snova}
function proverka(x,y,z){var k=K[i];if(N.hidden===false)return;var ok=z!=null?String(z)===k.getAttribute('data-z'):Math.hypot(x-k.getAttribute('data-x'),y-k.getAttribute('data-y'))<0.12;if(ok)nashel();else O.textContent=M.net}
H.addEventListener('click',function(e){var r=H.getBoundingClientRect();proverka((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)});
[].forEach.call(B.querySelectorAll('[data-mz]'),function(b){b.addEventListener('click',function(){proverka(0,0,b.getAttribute('data-mz'))})});
N.addEventListener('click',function(){B.querySelector('.mo-tochka').hidden=true;i=(i+1)%K.length;pokaz()});
var h=new URLSearchParams(location.search).get('motiv');if(h&&K[h])i=+h;pokaz()})();`;
