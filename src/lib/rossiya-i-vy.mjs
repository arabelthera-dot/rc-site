// Р975 п.16: подборка «Россия и ваша страна» — /<код>/rossiya-i-vy/, январь. Собирается машиной из готовых дней:
// день попадает на страницу языка, если в его поле strany (п.15, коды ISO 3166-1) есть страна, где этот язык основной
// (src/data/yazyk-strany.json). Карточка — дата, музей, заголовок и хук дня, строка «почему ваша страна» — первое предложение
// факта дня (summary, потом det), где словарь scripts/strany.mjs находит эту страну, ссылка на день.
// Новых фактов нет: всё — дословно из записи дня. Русской страницы нет.
// Перевод — тем же NLLB-200, что у дней (scripts/rossiya-i-vy.mjs → scripts/perevod-nllb.py), файл на язык
// src/data/podborki/rossiya-i-vy/<код>.json: { "_", "stroki": { ключ: [русский исходник, перевод] } }. Перевод годен,
// только пока русский исходник тот же; нет перевода — английский (stroka: язык → en), нет и его — карточки нет:
// русского текста на чужой странице не бывает. Язык без единой карточки — страницы нет.
// Как в мире: Culture.pl «Traces of Polish Culture in Brazil» — подборка связей своей культуры со страной читателя.
import fs from 'node:fs';
import YAML from 'yaml';
import { SHABLONY } from '../../scripts/strany.mjs';
import { vyshel } from './vyhod.mjs';
import { MUSEUMS } from './imya-muzeya.mjs';
import { MUZEI_S_PEREVODOM, poUmolchaniyu } from './yazyki.mjs';
import { PAPKA_DNYA, chitatYazyk } from './perevod-papki.mjs';

export const MESYAC = '01';
export const ZAPASNOY = 'en';
const DIR = 'src/content/dni-shablon';
export const PAPKA = 'src/data/podborki/rossiya-i-vy';
const STRANY = JSON.parse(fs.readFileSync('src/data/strany.json', 'utf8'));
export const YAZYK_STRANY = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync('src/data/yazyk-strany.json', 'utf8')))
  .filter(([k]) => k !== '_'));

const bezTegov = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// Строки оболочки страницы — по-русски, переводит машина.
export const OBOLOCHKA = {
  'str.title': 'Россия и ваша страна',
  'str.lead': 'Январь в музеях «Русской цивилизации»: дни, которые связаны с вашей страной.',
  'str.pochemu': 'Ваша страна в этом дне',
  'str.chitat': 'Читать день',
};

// Предложения фактов дня с путями полей: «fakty.<i>.udary.<j>.summary», «….det.<k>», у предложения — «~<номер>».
// Только факты с источником (как у scripts/strany.mjs). Порядок: summary, затем det — первым берётся самое короткое объяснение.
const PREDL = /(?<=[.!?…])\s+(?=[«"„(—A-ZА-ЯЁ])/;
function predlozheniya(d) {
  const udary = [];
  [d.fakty ?? []].flat().forEach((b, i) => (b.udary ?? []).forEach((u, j) => udary.push({ u, put: `fakty.${i}.udary.${j}` })));
  (d.story?.udary ?? []).forEach((u, j) => udary.push({ u, put: `story.udary.${j}` }));
  return udary.filter(({ u }) => u.src || u.href).flatMap(({ u, put }) =>
    [[`${put}.summary`, u.summary], ...(u.det ?? []).map((t, k) => [`${put}.det.${k}`, t])]
      .filter(([, t]) => typeof t === 'string')
      .flatMap(([p, t]) => bezTegov(t).split(PREDL).map((ru, n) => ({ put: `${p}~${n}`, ru }))));
}

/** Январские дни с полем strany: [{ muzei, key, god, h1, hook, strany, pochemu: { код: { put, ru } } }]. */
export function dni() {
  if (!fs.existsSync(DIR)) return [];
  const out = [];
  for (const muzei of fs.readdirSync(DIR).sort()) {
    const papka = `${DIR}/${muzei}`;
    if (!fs.statSync(papka).isDirectory()) continue;
    for (const f of fs.readdirSync(papka).filter((x) => new RegExp(`^${MESYAC}-\\d\\d\\.yaml$`).test(x)).sort()) {
      const d = YAML.parse(fs.readFileSync(`${papka}/${f}`, 'utf8'));
      if (!d?.strany?.length || !d.lead?.hook || !vyshel(d)) continue;
      const otkazy = STRANY.otkazy?.[`${muzei}/${d.key}`] ?? {};
      const pochemu = {};
      const vse = predlozheniya(d);
      for (const [kod, re] of SHABLONY) {
        if (!d.strany.includes(kod) || kod in otkazy) continue;
        const p = vse.find(({ ru }) => { re.lastIndex = 0; return re.test(ru); });
        if (p) pochemu[kod] = p;
      }
      out.push({ muzei, key: d.key, god: d.god, h1: bezTegov(d.lead.h1), hook: bezTegov(d.lead.hook), strany: d.strany, pochemu });
    }
  }
  return out;
}

/** Дни языка code: у кого есть страна языка и строка «почему» к ней. Страна — первая из таблицы языка. */
export function dniYazyka(code, vse = dni()) {
  const svoi = YAZYK_STRANY[code] ?? [];
  return vse.flatMap((d) => {
    const kod = svoi.find((k) => d.strany.includes(k) && d.pochemu[k]);
    return kod ? [{ ...d, strana: kod, prichina: d.pochemu[kod] }] : [];
  });
}

/** Русские строки, которые нужны странице языка code: { ключ: текст }. Ключ дня — «<музей>/ММ-ДД/<путь поля>». */
export function russkieStroki(code, vse = dni()) {
  const svoi = dniYazyka(code, vse);
  if (!svoi.length) return {};
  const out = { ...OBOLOCHKA };
  for (const d of svoi) {
    out[`muzei/${d.muzei}`] = MUSEUMS[d.muzei];
    out[`${d.muzei}/${d.key}/lead.h1`] = d.h1;
    out[`${d.muzei}/${d.key}/lead.hook`] = d.hook;
    out[`${d.muzei}/${d.key}/${d.prichina.put}`] = d.prichina.ru;
  }
  return out;
}

const fayly = new Map();
export function chitatFayl(code) {
  if (!fayly.has(code)) {
    const f = `${PAPKA}/${code}.json`;
    fayly.set(code, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).stroki ?? {} : {});
  }
  return fayly.get(code);
}

// Готовый машинный перевод дня (scripts/perevod-dnya.mjs, _gotovo) — берётся раньше своего.
// Ключи одной карточки идут подряд — помнится только последний прочитанный файл языка, не все (память, Р1127).
let posledniy = { put: '', f: null };
function yazykDnya(id, code) {
  const put = `${code}/${id}`;
  if (posledniy.put !== put) posledniy = { put, f: chitatYazyk(PAPKA_DNYA, id, code) };
  return posledniy.f;
}

function izDnya(code, kluch) {
  const m = /^([^/]+)\/(\d\d-\d\d)\/(.+)$/.exec(kluch);
  if (!m) return undefined;
  const f = yazykDnya(`${m[1]}-${m[2]}`, code);
  return f?._gotovo?.[code] ? f[code]?.[m[3]] : undefined;
}

/** Строка ключа на языке code: перевод дня → свой перевод при том же исходнике → английский; иначе undefined. */
export function perevod(code, kluch, ru) {
  for (const c of [code, ZAPASNOY]) {
    const t = izDnya(c, kluch) ?? (chitatFayl(c)[kluch]?.[0] === ru ? chitatFayl(c)[kluch][1] : undefined);
    if (t) return { t, yazyk: c };
  }
  return undefined;
}

const KIR = /[а-яё]/i;
const godno = (code, s) => s && (code === 'uk' || code === 'kk' || !KIR.test(s.t));

/** Страница языка code: { stroki, kartochki } или null, если нет ни одной карточки целиком не на русском. */
export function stranica(code, vse = dni()) {
  if (code === poUmolchaniyu) return null;
  const s = (k, ru) => { const p = perevod(code, k, ru); return godno(code, p) ? p : undefined; };
  const stroki = {};
  for (const [k, ru] of Object.entries(OBOLOCHKA)) { const p = s(k, ru); if (!p) return null; stroki[k] = p; }
  const data = new Intl.DateTimeFormat(code, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const kartochki = dniYazyka(code, vse).flatMap((d) => {
    const muzej = s(`muzei/${d.muzei}`, MUSEUMS[d.muzei]);
    const h1 = s(`${d.muzei}/${d.key}/lead.h1`, d.h1);
    const hook = s(`${d.muzei}/${d.key}/lead.hook`, d.hook);
    const pochemu = s(`${d.muzei}/${d.key}/${d.prichina.put}`, d.prichina.ru);
    if (!muzej || !h1 || !hook || !pochemu) return [];
    const perevedenDen = MUZEI_S_PEREVODOM.includes(d.muzei) && yazykDnya(`${d.muzei}-${d.key}`, code)?._gotovo?.[code];
    return [{ ...d, muzej, h1z: h1, hookz: hook, pochemuz: pochemu, yazykDnya: perevedenDen ? code : poUmolchaniyu,
      data: data.format(new Date(`2001-${d.key}T00:00:00Z`)) + (Number.isInteger(d.god) ? ` · ${d.god}` : '') }];
  });
  return kartochki.length ? { stroki, kartochki } : null;
}
