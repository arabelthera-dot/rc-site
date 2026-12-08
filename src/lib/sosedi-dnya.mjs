// Р798 п.4: ссылки на соседние дни у шаблонного дня — машиной из карточек соседей (руками в карточке устаревали:
// «запись готовится», старый хук соседа). Название — из крошки соседа, хук — из его подводки, адрес — свой.
// r1146 (п.35): то же для дня на другом языке — подпись «Следующий/Предыдущий день» и дата из словаря языка
// (src/data/stroki/<код>.json), сосед — ближайший день музея с переводом на этот язык, его название и хук — из перевода.
// Прежде у языковой страницы соседей не было: пункт «Следующий день» выводился русским и с href="undefined".
import fs from 'node:fs';
import path from 'node:path';
import { kartochki } from './dni-shablon.mjs';
import { poUmolchaniyu, putNaYazyke, stroka } from './yazyki.mjs';
import { whenOfKey } from './sitebar.mjs';
import { PAPKA_DNYA, chitat } from './perevod-papki.mjs';

const kartochka = (muzei, key) => kartochki().find((c) => c.muzei === muzei && c.key === key && c.adres === 'den');

/** Строки перевода дня на язык code (по путям «lead.h1» …) или null, если страницы на этом языке нет. */
// Читается один файл языка (src/data/perevod/<код>/<музей>-<ММ-ДД>.json), не склейка всех языков: календарь спрашивает
// 31 день на каждой странице каждого языка.
export const perevodDnya = (muzei, key, code) => {
  const fayl = path.join(PAPKA_DNYA, code, `${muzei}-${key}.json`);
  const f = fs.existsSync(fayl) ? JSON.parse(fs.readFileSync(fayl, 'utf8')) : null;
  return f && f._gotovo && code in f._gotovo && f[code] ? f[code] : null;
};

// Языки, на которых у дня есть страница, — один раз на день за сборку; в памяти только коды, не строки (Р1127).
const yazykiDnya = new Map();
const estNaYazyke = (muzei, key, code) => {
  const id = `${muzei}-${key}`;
  if (!yazykiDnya.has(id)) { const f = chitat(PAPKA_DNYA, id) ?? {};
    yazykiDnya.set(id, new Set(Object.keys(f._gotovo ?? {}).filter((c) => f[c]))); }
  return yazykiDnya.get(id).has(code);
};

/** Соседи дня на другом языке: ближайшие назад и вперёд дни музея, у которых есть страница на этом языке. */
export const sosediNaYazyke = (muzei, key, code) => {
  const est = kartochki().filter((c) => c.muzei === muzei && c.adres === 'den' && estNaYazyke(muzei, c.key, code))
    .map((c) => ({ key: c.key })).sort((a, b) => a.key.localeCompare(b.key));
  return { prev: est.filter((x) => x.key < key).at(-1), next: est.find((x) => x.key > key) };
};

const sZaglavnoy = (t) => t.charAt(0).toLocaleUpperCase() + t.slice(1);

/** Карточка шаблона sh с пунктами «Куда дальше» и стрелками chrome на соседей prev/next (записи дней { key, title, hook }).
 *  code — язык страницы; русский вывод — как прежде. */
export function navDnya(sh, prev, next, base, code = poUmolchaniyu) {
  if (!sh) return sh;
  const ru = code === poUmolchaniyu;
  const sosed = (x) => { if (!x) return undefined;
    const k = kartochka(sh.muzei, x.key), p = ru ? {} : perevodDnya(sh.muzei, x.key, code) ?? {};
    const imya = ((p.kroshka ?? k?.kroshka ?? '').split(' · ').slice(1).join(' · ')) || p['lead.h1'] || k?.lead?.h1 || x.title;
    return { key: x.key, imya, hook: p['lead.hook'] ?? k?.lead?.hook ?? x.hook ?? '' }; };
  const nazad = sosed(prev), vpered = sosed(next), u = (k) => putNaYazyke(`muzei/${sh.muzei}/den/${k}/`, code, base);
  const kuda = (sh.kuda ?? []).flatMap((e) => { const sled = /^Следующ/.test(e.lbl), s = sled ? vpered : /^Предыдущ/.test(e.lbl) ? nazad : null;
    if (s === null) return [e]; if (!s) return [];
    const lbl = ru ? e.lbl : sZaglavnoy(stroka(code, sled ? 'sledDen' : 'predDen'));
    return [{ ...e, lbl, href: u(s.key), title: `${whenOfKey(s.key, code)} — ${s.imya}`, hook: s.hook }]; });
  const ch = sh.chrome ? { ...sh.chrome,
    prev: nazad ? { href: u(nazad.key), title: `${whenOfKey(nazad.key, code)} · ${nazad.imya}` } : undefined,
    next: vpered ? { href: u(vpered.key), title: `${whenOfKey(vpered.key, code)} · ${vpered.imya}` } : undefined } : sh.chrome;
  return { ...sh, kuda, chrome: ch };
}
