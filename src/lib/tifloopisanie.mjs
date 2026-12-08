// Аудиоописание картины для незрячих (тифлокомментарий; Р909, перечень искусства п.16). Образцы: National Gallery —
// «Audio description» у картины, звук с расшифровкой; «Пушкинский для всех» — тифлокомментарии; порядок — как в
// ГОСТ Р 57891-2017 «Тифлокомментирование и тифлокомментарий»: сначала паспорт и общий вид, потом от целого к частям.
// Текст — только машиной из полей дня, своего поля нет: oblozhka.podpis (паспорт), oblozhka.opisanie_dlinnoe или alt
// (общий вид), kompoziciya.sloi (части по местам на холсте), zum.sparks и zum.detali.celi (детали). Место на холсте —
// по координатам 0…1 точек: «слева вверху», «в центре» и т. п. Точка ближе 0,05 к уже названной — повтор, не читается.
// Звук — тот же облачный конвейер, что аудиогид (rc-rolik audiogid.yml, edge-tts): scripts/tifloopisanie.mjs пишет
// src/data/tifloopisanie/<музей>/tiflo-ММ-ДД.yaml (transcript = эти абзацы), выпуск кладёт tiflo-ММ-ДД.mp3 в
// public/muzei/<музей>/. Имя «tiflo-…», а не «ММ-ДД»: rolik-na-sait.mjs пересчитывает остановки гида только у дня ММ-ДД.
// Блок на странице — при флаге VKL_TIFLO или PUBLIC_TIFLO=1; включён 30.11 заявкой №2011, состояние — data/vyklyuchateli.json;
// откат — VKL_TIFLO = false и та же строка в реестре.
import fs from 'node:fs';
import path from 'node:path';
import { stroka } from './yazyki.mjs';

const VKL_TIFLO = true;
export const tifloOn = () => VKL_TIFLO || process.env.PUBLIC_TIFLO === '1';

export const tifloFajl = (key) => `tiflo-${key}.mp3`;
export const tifloAdres = (muzei, key) => `/muzei/${muzei}/${tifloFajl(key)}`;

const RYADOM = 0.05;
const chist = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const tochka = (s) => (s && !/[.!?…»]$/.test(s) ? `${s}.` : s);
const zaglavnaya = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Место на холсте по трём полосам: по ширине — слева/в центре/справа, по высоте — вверху/посередине/внизу.
// Не русская страница — место целиком из словаря: tfMesto-<слева|центр|справа>-<вверху|середина|внизу>.
export function mesto(x, y, code = 'ru') {
  if (code !== 'ru') return stroka(code, `tfMesto-${x < 0.34 ? 'l' : x > 0.66 ? 'r' : 'c'}-${y < 0.34 ? 't' : y > 0.66 ? 'b' : 'c'}`);
  const g = x < 0.34 ? 'слева' : x > 0.66 ? 'справа' : '';
  const v = y < 0.34 ? 'вверху' : y > 0.66 ? 'внизу' : '';
  if (!g && !v) return 'В центре';
  if (!g) return zaglavnaya(`${v} по центру`);
  return zaglavnaya(v ? `${g} ${v}` : g);
}
// Текст сам называет место («Внизу слева — подпись…») — своё место перед ним не ставится.
const SVOE_MESTO = /^(?:\S+\s+){0,2}?(?:слева|справа|вверху|внизу|в центре|посередине)\b/i;
// Повтор по смыслу: больше половины основ слов (первые 5 букв) уже прозвучало раньше — фраза не читается.
const osnovy = (s) => new Set((s.toLowerCase().match(/[а-яё]{4,}/g) ?? []).map((w) => w.slice(0, 5)));
const povtor = (t, bylo) => { const o = [...osnovy(t)]; return o.length > 0 && o.filter((w) => bylo.has(w)).length / o.length > 0.5; };
// Подряд в одном месте — место называется один раз.
function poMestam(spisok) {
  let pred = '';
  return spisok.map(([m, t]) => { const s = m === pred || SVOE_MESTO.test(t) ? t : `${m}. ${t}`; pred = m; return s; }).join(' ');
}
const centr = (t) => [t.reduce((s, p) => s + p[0], 0) / t.length, t.reduce((s, p) => s + p[1], 0) / t.length];

// Размеры для голоса: «124 × 168,5 см» → «124 на 168,5 сантиметра»
const sm = (n) => (/,/.test(n) ? 'сантиметра' : /1$/.test(n) && !/11$/.test(n) ? 'сантиметр'
  : /[234]$/.test(n) && !/1[234]$/.test(n) ? 'сантиметра' : 'сантиметров');
const razmery = (s) => s.replace(/(\d+(?:,\d+)?)\s*[×x]\s*(\d+(?:,\d+)?)\s*см\.?/g, (_, a, b) => `${a} на ${b} ${sm(b)}.`);

// Паспорт вслух — без «Права: …» до конца подписи: это для страницы, незрячему слушателю — шум (Р1103, свод 4 Добавить 5).
const bezPrav = (s) => s.replace(/\s*Права:.*$/, '').trim();

// Общий вид: длинное описание; нет — alt без ««Название» Автора:» в начале (это уже сказано в паспорте).
function obshchiyVid(o) {
  if (o.opisanie_dlinnoe) return chist(o.opisanie_dlinnoe);
  const a = chist(o.alt), i = a.indexOf(': ');
  return a ? tochka(zaglavnaya(i > 0 && i < 80 ? a.slice(i + 2) : a)) : '';
}

// Абзацы описания (простой текст, без разметки). Нет обложки — описания нет.
export function tifloTekst(d, code = 'ru') {
  const S = (k) => stroka(code, k);
  const o = d.oblozhka;
  if (!o) return [];
  const sh = d.zum?.width || o.width, vy = d.zum?.height || o.height;
  const forma = sh && vy ? S(Math.abs(sh / vy - 1) < 0.08 ? 'tfKvadrat' : sh > vy ? 'tfShirina' : 'tfVysota') : '';
  const abz = [];
  abz.push([S('tfVvod'), tochka(code === 'ru' ? razmery(bezPrav(chist(o.podpis))) : chist(o.podpis)),
    forma && S('tfHolst').replace('{forma}', forma)].filter(Boolean).join(' '));
  const vid = obshchiyVid(o);
  if (vid) abz.push(`${S('tfChtoIzobr')} ${vid}`);
  const bylo = [];
  const novoe = (x, y) => {
    if (bylo.some(([a, b]) => Math.hypot(a - x, b - y) < RYADOM)) return false;
    bylo.push([x, y]);
    return true;
  };
  const slova = new Set();
  const zapomnit = (t) => { osnovy(t).forEach((w) => slova.add(w)); return t; };
  zapomnit(vid);
  const chasti = (d.kompoziciya?.sloi ?? []).filter((s) => s.t && s.tochki?.length && s.vid !== 'rama').map((s) => {
    const [x, y] = centr(s.tochki);
    s.tochki.forEach(([a, b]) => s.vid === 'tochki' && novoe(a, b));
    if (s.vid !== 'tochki') novoe(x, y);
    return [mesto(x, y, code), zapomnit(tochka(chist(s.t)))];
  });
  if (chasti.length) abz.push(`${S('tfKakUstroena')} ${poMestam(chasti)}`);
  // детали — сверху вниз, в полосе — слева направо, как глаз читает холст
  const det = [...(d.zum?.sparks ?? []).map((s) => ({ x: s.x, y: s.y, t: `${tochka(chist(s.t))} ${tochka(chist(s.d))}` })),
    ...(d.zum?.detali?.celi ?? []).map((c) => ({ x: c.x, y: c.y, t: tochka(chist(c.d)) }))]
    .filter((s) => s.t && Number.isFinite(s.x) && Number.isFinite(s.y))
    .sort((a, b) => Math.floor(a.y * 3) - Math.floor(b.y * 3) || a.x - b.x)
    .filter((s) => !povtor(s.t, slova) && novoe(s.x, s.y))
    .map((s) => [mesto(s.x, s.y, code), zapomnit(s.t.trim())]);
  if (det.length) abz.push(`${S('tfDetali')} ${poMestam(det)}`);
  abz.push(S(d.audioguide ? 'tfKonecAudiogid' : 'tfKonec'));
  return abz;
}

// Данные блока на странице: текст и звук, если выпуск уже принёс mp3 (нет файла — только расшифровка).
export function tifloDnya(d, code = 'ru') {
  if (!tifloOn()) return null;
  const tekst = tifloTekst(d, code);
  if (tekst.length < 3) return null;
  const mp3 = fs.existsSync(path.join(process.cwd(), 'public', tifloAdres(d.muzei, d.key))) ? tifloAdres(d.muzei, d.key) : null;
  return { tekst, mp3 };
}

// Вход облачной озвучки (rc-rolik audiogid.yml): абзацы — <p>…</p>, куда класть — muzei и audioguide.audioSrc.
export const tifloVhod = (d) => ({
  muzei: d.muzei,
  key: d.key,
  audioguide: { audioSrc: tifloFajl(d.key) },
  transcript: tifloTekst(d).map((p) => `<p>${p}</p>`),
});
