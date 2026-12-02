// Отказы Сергея — вечная проверка следующих дней (Р975 п.24, мера 4.1 разбора Р972/Р973).
// Правила — данные: src/data/otkazy-pravila.json, строка на отказ { id, prichina, ssylka, muzei, vid, shablon?, polya?, krome?, edinicy?, oslableno? };
// krome — поля, которые правило не смотрит; oslableno — чем и почему ослаблено после прогона по утверждённым дням.
// Новый отказ — новая строка в json, код не правится. Виды проверки (vid):
//   slovo           — shablon (регулярное выражение, без учёта регистра) нашёлся в тексте дня; polya — только эти поля;
//   nuzhno          — поле из polya есть, а shablon в нём не нашёлся;
//   ravno           — два поля из polya есть и не равны;
//   povtor-kadra    — один файл кадра в двух местах из polya (или дважды в одном списке);
//   ogovorka-chisla — в утверждённом тексте (src/data/utverzhdeno) число стоит только с оговоркой из shablon
//                     («до 30 тысяч»), а на странице — без неё; edinicy — только числа перед этими словами.
// Текст дня — все строки карточки src/content/dni-shablon/<музей>/ММ-ДД.yaml и записи src/content/days/<музей>/ММ-ДД.json;
// путь поля — ключи через точку без номеров элементов (figures.src, head.title). Ссылки и адреса файлов в slovo не идут.
// Зовёт tools/proverka-dnya.mjs (шаг 2 отправки дня — отправка с отказом не уходит, мера 2.2).
// Свод по всем дням: node src/lib/otkazy-pravila.mjs <музей>… — сколько дней ловит каждое правило, утверждённые отдельно.
// Откат: убрать вызов из tools/proverka-dnya.mjs; ложное правило — удалить его строку из json.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

const NE_TEKST = new Set(['src', 'href', 'url', 'canonical', 'data_source', 'image', 'ssylka', 'poster', 'mp3', 'mp4']);

const chitat = (f) => (!fs.existsSync(f) ? null : f.endsWith('.json') ? JSON.parse(fs.readFileSync(f, 'utf8')) : YAML.parse(fs.readFileSync(f, 'utf8')));

// [{ put: 'figures.src', znachenie, fail }]
function stroki(obj, fail, put = '', out = []) {
  if (obj == null) return out;
  if (Array.isArray(obj)) { for (const x of obj) stroki(x, fail, put, out); return out; }
  if (typeof obj === 'object') { for (const [k, v] of Object.entries(obj)) stroki(v, fail, put ? `${put}.${k}` : k, out); return out; }
  if (typeof obj === 'string' || typeof obj === 'number') out.push({ put, znachenie: String(obj), fail });
  return out;
}

export function pravila(koren = '.') {
  return JSON.parse(fs.readFileSync(path.join(koren, 'src/data/otkazy-pravila.json'), 'utf8'));
}

const vPolyah = (put, polya) => !polya || polya.some((p) => put === p || put.startsWith(`${p}.`));
const chislo = (s) => s.replace(/[\s  ]/g, '');
const CHISLO = /(?<![\d.,])\d{1,3}(?:[   ]\d{3})+(?![\d])|(?<![\d.,])\d+(?![\d.,]\d)/g;

function ogovorki(tekst, re, ed) {
  // число → { s: сколько раз с оговоркой, bez: сколько раз без }
  const m = new Map();
  for (const x of tekst.matchAll(CHISLO)) {
    const n = chislo(x[0]);
    const posle = tekst.slice(x.index + x[0].length, x.index + x[0].length + 16);
    if (/^\s*(г\.|год|гг|век|-)/.test(posle) || (ed && !ed.test(posle))) continue;
    const pered = tekst.slice(Math.max(0, x.index - 14), x.index).toLowerCase();
    const e = m.get(n) ?? { s: 0, bez: 0 };
    if (re.test(pered)) e.s++; else e.bez++;
    m.set(n, e);
  }
  return m;
}

export function proveritOtkazy(muzei, key, { koren = '.', spisok = pravila(koren) } = {}) {
  const fKart = path.join('src/content/dni-shablon', muzei, `${key}.yaml`);
  const fZap = path.join('src/content/days', muzei, `${key}.json`);
  const dannye = [[fKart, chitat(path.join(koren, fKart))], [fZap, chitat(path.join(koren, fZap))]].filter(([, d]) => d);
  const vse = dannye.flatMap(([f, d]) => stroki(d, f));
  const vseTekst = vse.filter((s) => !NE_TEKST.has(s.put.split('.').at(-1)));
  const pole = (d, p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), d);
  const lovit = [];
  const hit = (p, gde, kusok) => lovit.push({ id: p.id, prichina: p.prichina, ssylka: p.ssylka, gde, kusok: String(kusok).slice(0, 140) });

  for (const p of spisok) {
    if (p.muzei && !p.muzei.includes(muzei)) continue;
    const tekst = vseTekst.filter((s) => !p.krome?.some((k) => s.put.split('.').includes(k)));
    if (p.vid === 'slovo') {
      const re = new RegExp(p.shablon, 'iu');
      for (const s of tekst) if (vPolyah(s.put, p.polya) && re.test(s.znachenie)) hit(p, `${s.fail} ${s.put}`, s.znachenie);
    } else if (p.vid === 'nuzhno') {
      const re = new RegExp(p.shablon, 'iu');
      for (const [f, d] of dannye) for (const pp of p.polya) {
        const v = pole(d, pp);
        if (typeof v === 'string' && !re.test(v)) hit(p, `${f} ${pp}`, v);
      }
    } else if (p.vid === 'ravno') {
      const [a, b] = p.polya;
      for (const [f, d] of dannye) {
        const va = pole(d, a), vb = pole(d, b);
        if (va != null && vb != null && String(va) !== String(vb)) hit(p, `${f} ${a}≠${b}`, `${va} ≠ ${vb}`);
      }
    } else if (p.vid === 'povtor-kadra') {
      for (const [f] of dannye) {
        const gde = new Map();
        for (const s of vse) if (s.fail === f && p.polya.includes(s.put)) {
          const imya = path.basename(s.znachenie.split('?')[0]);
          gde.set(imya, [...(gde.get(imya) ?? []), s.put]);
        }
        for (const [imya, puti] of gde) if (puti.length > 1) hit(p, `${f} ${puti.join(' + ')}`, imya);
      }
    } else if (p.vid === 'ogovorka-chisla') {
      const utv = chitat(path.join(koren, 'src/data/utverzhdeno', muzei, `${key}.json`));
      if (!utv) continue;
      const re = new RegExp(`(^|[^а-яё])(${p.shablon})\\s*$`, 'iu');
      const ed = p.edinicy ? new RegExp(`^\\s*(${p.edinicy})`, 'iu') : null;
      const vUtv = ogovorki(stroki(utv, '').filter((s) => !p.krome?.some((k) => s.put.split('.').includes(k))).map((s) => s.znachenie).join('\n'), re, ed);
      for (const s of tekst) for (const [n, e] of ogovorki(s.znachenie, re, ed)) {
        const u = vUtv.get(n);
        if (u && u.s && !u.bez && e.bez) hit(p, `${s.fail} ${s.put}`, `«${n}» без оговорки: ${s.znachenie}`);
      }
    } else throw new Error(`src/data/otkazy-pravila.json: правило ${p.id} — неизвестный vid «${p.vid}»`);
  }
  return lovit;
}

// Свод: node src/lib/otkazy-pravila.mjs iskusstvo izobreteniya [--mesyac 01] [--podrobno]
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const argi = process.argv.slice(2);
  const mes = argi.includes('--mesyac') ? argi[argi.indexOf('--mesyac') + 1] : '01';
  const podrobno = argi.includes('--podrobno');
  const muzei = argi.filter((a, i) => !a.startsWith('--') && argi[i - 1] !== '--mesyac');
  const spisok = pravila();
  const schet = new Map(spisok.map((p) => [p.id, { dni: new Set(), utv: new Set() }]));
  let dnej = 0;
  for (const m of muzei) {
    const kl = new Set(['src/content/days', 'src/content/dni-shablon'].flatMap((d) => (fs.existsSync(path.join(d, m)) ? fs.readdirSync(path.join(d, m)) : []))
      .map((f) => f.replace(/\.(json|yaml)$/, '')).filter((k) => k.startsWith(`${mes}-`)));
    for (const k of [...kl].sort()) {
      dnej++;
      const utv = fs.existsSync(path.join('src/data/utverzhdeno', m, `${k}.json`));
      for (const h of proveritOtkazy(m, k, { spisok })) {
        schet.get(h.id)[utv ? 'utv' : 'dni'].add(`${m}/${k}`);
        if (podrobno) console.log(`${utv ? 'УТВ ' : ''}${m}/${k} [${h.id}] ${h.gde}: ${h.kusok}`);
      }
    }
  }
  console.log(`\nдней ${dnej}; правило → дней ловит (из них утверждённых — ложных)`);
  for (const [id, s] of schet) console.log(`${id}\t${s.dni.size + s.utv.size}\t${s.utv.size}${s.dni.size ? `\t${[...s.dni].join(' ')}` : ''}`);
}
