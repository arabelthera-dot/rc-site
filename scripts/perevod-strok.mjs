// Р1042: строки заголовка дня по языку — машиной, руками не править (Р603). Без них title дня на языке собирается
// из английских строк («12 January in Russian history: Die …»), Р1032 мера 6 (src/lib/yazyk-perevoda.mjs) бракует язык,
// и флаг не появляется в переключателе (так 35 языков из 37 у iskusstvo 01-12, #2192).
// denVIstorii — переводом NLLB-200, как у дней (scripts/nllb.mjs → scripts/perevod-nllb.py, Р885); заготовка {d} должна
// уцелеть; потерялась (es, fr, fa) — вторая попытка: переводится фраза с настоящей датой («12 января в истории России»),
// дата в переводе находится по CLDR («12 de enero») и заменяется на {d}; не нашлась — строка не пишется.
// mesyacyR — месяцы при числе («12 января») из CLDR через Intl (в Node полный ICU; календарь григорианский и цифры
// латинские — у fa и ps по умолчанию свой календарь); где месяц при числе — цифра (ja, zh, ko), — название месяца («1月»).
// portalImya и muzeyImya-<музей> (хвост title дня с условной датой, «1918: Новый год — <музей> — <портал>», titleVkladki)
// — тоже NLLB, из ru.portalImya и title_ru музея (src/data/museums.json); без них хвост английский (О18, 01-01 на 36 языках).
// Остальные строки интерфейса (Р1071 О1, 06.12.2026): у 36 языков из 39 в src/data/stroki было 5 строк из 363 — подписи дня
// (тифлокомментарий, календарь, кнопки, меню) шли запасными английскими. Теперь машина переводит каждую строку ru.json, которой
// у языка нет: строка — NLLB, заготовки {n}, {d}… должны уцелеть все (не уцелели — строка не пишется, остаётся английская);
// список и словарь — по значению; числовые формы (…Formy) — по категориям CLDR языка (Intl.PluralRules): для категории берётся
// число, переводится «<число> <русская форма>», число отрезается. mesyacy — CLDR, как mesyacyR. Строки без русских букв
// («{n} {zapisey}») переносятся как есть. Язык пишется сразу после перевода — прерванный прогон продолжается с того же места.
// Готовые строки языка не трогаются. Пишет src/data/stroki/<код>.json (файл, где уже лежит ключ языка, — его же).
// Запуск: node scripts/perevod-strok.mjs [код,код] — без аргумента все языки сайта, кроме русского.
// Как в мире: названия месяцев — CLDR (https://cldr.unicode.org/translation/date-time/date-time-names),
// машинный перевод строк интерфейса — Weblate (https://docs.weblate.org/en/latest/admin/machine.html).
import fs from 'node:fs';
import { nllb } from './nllb.mjs';
import { yazyki, poUmolchaniyu, MUZEI_S_PEREVODOM } from '../src/lib/yazyki.mjs';

const PAPKA = 'src/data/stroki';
const ZAGOTOVKA = '{d}';
const kodPerevodchika = (code) => code.split('-')[0];
const tolko = process.argv[2]?.split(',');
const kody = yazyki.map((y) => y.code).filter((c) => c !== poUmolchaniyu && (!tolko || tolko.includes(c)));

const fayly = Object.fromEntries(fs.readdirSync(PAPKA).filter((f) => f.endsWith('.json'))
  .flatMap((f) => Object.keys(JSON.parse(fs.readFileSync(`${PAPKA}/${f}`, 'utf8'))).filter((k) => k !== '_').map((k) => [k, f])));
const chitat = (code) => (fayly[code] ? JSON.parse(fs.readFileSync(`${PAPKA}/${fayly[code]}`, 'utf8')) : null);
const ru = chitat(poUmolchaniyu)[poUmolchaniyu];

const KALENDAR = { timeZone: 'UTC', calendar: 'gregory', numberingSystem: 'latn' };
const PRIMER = Date.UTC(2026, 0, 12);
const RU_PRIMER = ru.denVIstorii.replace(ZAGOTOVKA, `12 ${ru.mesyacyR[0]}`);
const dataCldr = (code) => new Intl.DateTimeFormat(code, { day: 'numeric', month: 'long', ...KALENDAR }).format(PRIMER);

function mesyacyR(code) {
  const pri = new Intl.DateTimeFormat(code, { day: 'numeric', month: 'long', ...KALENDAR });
  const otdelno = new Intl.DateTimeFormat(code, { month: 'long', ...KALENDAR });
  return Array.from({ length: 12 }, (_, m) => {
    const d = Date.UTC(2026, m, 12);
    const mes = pri.formatToParts(d).find((p) => p.type === 'month')?.value;
    return mes && !/^\p{Nd}+$/u.test(mes) ? mes : otdelno.format(d);
  });
}

const muzei = JSON.parse(fs.readFileSync('src/data/museums.json', 'utf8')).museums;
// Имена: ключ строки → русский текст (название музея в ru.json не лежит — оно в title_ru).
const IMENA = { portalImya: ru.portalImya,
  ...Object.fromEntries(MUZEI_S_PEREVODOM.map((m) => [`muzeyImya-${m}`, muzei.find((x) => x.museum_id === `rc:museum:${m}`).title_ru])) };
const netImen = (code) => Object.keys(IMENA).filter((k) => !chitat(code)?.[code]?.[k]);

const vPerevodchik = kody.filter((c) => !chitat(c)?.[c]?.denVIstorii || netImen(c).length);
const gotovo = vPerevodchik.length
  ? nllb(vPerevodchik.map((c) => ({ code: kodPerevodchika(c), teksty: [ru.denVIstorii, RU_PRIMER, ...Object.values(IMENA)] })))
  : {};

function denVIstorii(code) {
  const [sZagotovkoy, sDatoy] = gotovo[kodPerevodchika(code)] ?? [];
  if (sZagotovkoy?.includes(ZAGOTOVKA)) return sZagotovkoy;
  const data = dataCldr(code);
  if (sDatoy?.includes(data)) return sDatoy.replace(data, ZAGOTOVKA);
  if (sZagotovkoy) console.log(code, 'denVIstorii: перевод без {d} и без даты', data, '— не записан:', sZagotovkoy, '|', sDatoy);
}

for (const code of kody) {
  const fayl = chitat(code) ?? { _: `Строки общего шаблона, язык ${code}: машинный перевод (scripts/perevod-strok.mjs, Р603), руками не править.`, [code]: {} };
  const s = fayl[code];
  const novoe = [];
  if (!s.mesyacyR) { s.mesyacyR = mesyacyR(code); novoe.push('mesyacyR'); }
  const perevod = !s.denVIstorii && denVIstorii(code);
  if (perevod) { s.denVIstorii = perevod; novoe.push('denVIstorii'); }
  Object.keys(IMENA).forEach((k, i) => {
    const imya = gotovo[kodPerevodchika(code)]?.[2 + i];
    if (!s[k] && imya) { s[k] = imya; novoe.push(k); }
  });
  if (!novoe.length) continue;
  fs.writeFileSync(`${PAPKA}/${fayly[code] ?? `${code}.json`}`, JSON.stringify(fayl, null, 2) + '\n');
  console.log(code, novoe.join(', '), s.denVIstorii ?? '');
}

// Остальные строки интерфейса (Р1071 О1) — см. шапку.
const SVOI = new Set(['mesyacy', 'mesyacyR', 'denVIstorii', ...Object.keys(IMENA)]);
const KATEGORII = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
const RUS = /[а-яё]/i;
const zagotovki = (t) => (t.match(/\{[^{}]+\}/g) ?? []).sort().join();
const formy = (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every((k) => KATEGORII.has(k));
const ruPR = new Intl.PluralRules(poUmolchaniyu);
// Четвёртая попытка (О1, 07.12.2026): после трёх оставалось 17 строк на 10 языках (ps 5, ha 3, he 2…: формы, {t} {n} {spisok},
// «·»). Строка переводится с английской строки сайта (она тоже машинная и уже собрана), а не с русской: у английского
// подлинника NLLB держит числа и метки лучше. Только для недоставшихся строк; первые три попытки — по-прежнему с русского.
// Как в мире — перевод через язык-посредник (pivot), «No Language Left Behind», раздел 8.6
// (https://arxiv.org/abs/2207.04672), и запасной язык перевода в Weblate (https://docs.weblate.org/en/latest/admin/machine.html).
const EN = 'en';
const en = chitat(EN)?.[EN] ?? {};
const enPR = new Intl.PluralRules(EN);
// Вторая попытка (О1, 07.12.2026): NLLB теряет заготовки {q}, {t}, {n} {dney} — у каждого языка оставалось 14–21 строка
// из 431 английскими. Заготовки заменяются числами-метками 701, 702… (число переводчик переносит), после перевода метки
// возвращаются: цифры письменности языка (৭০১, ۷۰۱) читаются как латинские, запятая или слитность между соседними
// заготовками («701,702») — как в русской строке. Метка потерялась или повторилась — строка не пишется.
const METKA = 701;
// Третья попытка (О1, 07.12.2026): осталось 32 строки на 21 языке — рамка «Всего:» у he, ha, ps, fr, ur отдавала число
// словом («יום אחד», «deux»), а «·» между частями строки сбивал перевод (ps, fa, tr теряли метку). В рамке «Число:» цифра
// уцелела у he, fa, ur, fr, ps (проба 07.12.2026), «·» во второй раз заменяется двоеточием.
const RAMKI = ['Всего: ', 'Число: '];
const ZAG = /\{[^{}]+\}/g;
const CIFRY = new Map(Intl.supportedValuesOf('numberingSystem').flatMap((ns) => {
  try { const f = new Intl.NumberFormat(`en-u-nu-${ns}`, { useGrouping: false }); return [...'0123456789'].map((d) => [f.format(Number(d)), d]).filter(([c]) => [...c].length === 1); } catch { return []; }
}));
const zamaskirovat = (t) => { let i = 0; return t.replace(ZAG, () => String(METKA + i++)); };
function razmaskirovat(t, ru) {
  const z = ru.match(ZAG) ?? [];
  // слитые метки («701702», fa и my) — порознь, промежуток возвращается ниже по русской строке
  let x = [...t].map((c) => CIFRY.get(c) ?? c).join('').replace(new RegExp(`(${METKA}|${METKA + 1}|${METKA + 2})(?=${METKA + 1}|${METKA + 2}|${METKA + 3})`, 'g'), '$1 ');
  const najdeno = x.match(/\d+/g) ?? [];
  if (z.some((_, i) => najdeno.filter((n) => n === String(METKA + i)).length !== 1)) return '';
  z.forEach((_, i) => { x = x.replace(String(METKA + i), `\u0000${i}\u0000`); });
  // соседние заготовки русской строки («{n} {dney}») — тем же промежутком
  for (let i = 0; i + 1 < z.length; i++) {
    const m = ru.match(new RegExp(`${z[i].replace(/[{}]/g, '\\$&')}(\\s*)${z[i + 1].replace(/[{}]/g, '\\$&')}`));
    if (m) x = x.replace(new RegExp(`\u0000${i}\u0000[\\s,،、]*\u0000${i + 1}\u0000`), `\u0000${i}\u0000${m[1]}\u0000${i + 1}\u0000`);
  }
  return x.replace(/\u0000(\d+)\u0000/g, (_, i) => z[i]);
}
// Число категории — с 1, ноль последним (О1, 07.12.2026): «0 дней» NLLB пишет словом («ningún día», «brak dni») — число
// терялось, и формы не собирались у 15 языков (es, fr, pt, pl, uk, fa…: one, many или other выпадали на 0).
function chisloKategorii(code, kat, ot = 1) {
  const pr = new Intl.PluralRules(code);
  for (let n = ot; n <= 1000; n++) if (pr.select(n) === kat) return n;
  if (pr.select(0) === kat) return 0;
}

for (const code of kody) {
  const fayl = chitat(code) ?? { _: `Строки общего шаблона, язык ${code}: машинный перевод (scripts/perevod-strok.mjs, Р603), руками не править.`, [code]: {} };
  const s = fayl[code];
  const novoe = [];
  if (!s.mesyacy) { s.mesyacy = Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(code, { month: 'long', ...KALENDAR }).format(Date.UTC(2026, m, 12))); novoe.push('mesyacy'); }
  // ключ → [русские тексты] и сборка значения из перевода
  const zadachi = [];
  for (const [k, v] of Object.entries(ru)) {
    if (SVOI.has(k) || s[k] != null) continue;
    if (typeof v === 'string') {
      if (!RUS.test(v)) { s[k] = v; novoe.push(k); continue; }
      zadachi.push({ k, teksty: [v], izEn: typeof en[k] === 'string' ? [en[k]] : undefined, sobrat: ([t]) => (zagotovki(t) === zagotovki(v) ? t : undefined) });
    } else if (Array.isArray(v)) {
      zadachi.push({ k, teksty: v, izEn: Array.isArray(en[k]) && en[k].length === v.length ? en[k] : undefined, sobrat: (t) => (t.every((x, i) => zagotovki(x) === zagotovki(v[i])) ? t : undefined) });
    } else if (formy(v)) {
      // категория без числа до 1000 (many у es, fr, it, pt — миллионы) берёт форму other; цифры письменности (۵, ৫) — латинские
      const vse = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
      const kat = vse.filter((c) => chisloKategorii(code, c) !== undefined);
      const chisla = kat.map((c) => chisloKategorii(code, c));
      // с английского — двузначное число категории, кроме one: «2 days» NLLB пишет словом и с английского (ha «kwana biyu»)
      const chislaEn = kat.map((c, i) => (c === 'one' ? chisla[i] : chisloKategorii(code, c, 10) ?? chisla[i]));
      // вторая попытка — в рамке «Всего: <число> <форма>»: без рамки «1 день» NLLB пишет словом («Un día», «Dois dias»),
      // в рамке цифра остаётся (es, pt, nl, fa — все формы, проверено 07.12.2026); форма — текст после числа
      zadachi.push({ k, ramka: true, teksty: chisla.map((n) => `${n} ${v[ruPR.select(n)] ?? v.other}`),
        chislaEn, izEn: formy(en[k]) ? chislaEn.map((n) => `${n} ${en[k][enPR.select(n)] ?? en[k].other}`) : undefined, sobrat: (t, vRamke, ch = chisla) => {
        const lat = t.map((x) => [...x].map((c) => CIFRY.get(c) ?? c).join(''));
        // в рамке форма — после числа, а где число за словом (ha «Jimlar: Tambayoyi 25») — между двоеточием рамки и числом
        const forma = (x, n) => {
          if (!x.includes(n)) return '';
          if (!vRamke) return x.replace(n, '').trim();
          const posle = x.slice(x.indexOf(n) + n.length).trim();
          if (posle) return posle;
          const pered = x.slice(0, x.indexOf(n));
          const dvoetochie = Math.max(pered.lastIndexOf(':'), pered.lastIndexOf('：'));
          return dvoetochie < 0 ? '' : pered.slice(dvoetochie + 1).trim();
        };
        const f = Object.fromEntries(kat.map((c, i) => [c, forma(lat[i], String(ch[i]))]));
        // other без целого числа (pl, uk — только дроби) берёт many, как русская запасная форма
        vse.forEach((c) => { f[c] ??= f.other ?? f.many ?? f.few; });
        return Object.values(f).every(Boolean) ? f : undefined;
      } });
    } else {
      const kl = Object.keys(v);
      zadachi.push({ k, teksty: Object.values(v), izEn: en[k] && kl.every((x) => typeof en[k][x] === 'string') ? kl.map((x) => en[k][x]) : undefined, sobrat: (t) => (t.every((x, i) => zagotovki(x) === zagotovki(v[kl[i]])) ? Object.fromEntries(kl.map((x, i) => [x, t[i]])) : undefined) });
    }
  }
  let ostalos = zadachi;
  for (const popytka of [0, 1, 2, 3]) {
    const izEn = popytka === 3;
    if (izEn && code === EN) break;
    const vRabote = izEn ? ostalos.filter((z) => z.izEn) : ostalos;
    if (!vRabote.length) break;
    const maska = popytka > 0;
    const tekst = (z, t) => (!maska ? t : izEn ? (z.ramka ? `Total: ${t}` : zamaskirovat(t)) : z.ramka ? `${RAMKI[popytka - 1]}${t}` : zamaskirovat(popytka === 2 ? t.replace(/\s*·\s*/g, ': ') : t));
    const podlinnik = (z) => (izEn ? z.izEn : z.teksty);
    const vyhod = nllb([{ code: kodPerevodchika(code), ...(izEn && { s: EN }), teksty: vRabote.flatMap((z) => podlinnik(z).map((t) => tekst(z, t))) }])[kodPerevodchika(code)];
    let i = 0;
    const brak = izEn ? ostalos.filter((z) => !z.izEn) : [];
    for (const z of vRabote) {
      const t = vyhod.slice(i, i += z.teksty.length).map((x, j) => (maska ? razmaskirovat(x ?? '', podlinnik(z)[j]) : x));
      const znachenie = t.every((x) => x?.trim()) ? z.sobrat(t.map((x) => x.trim()), maska, izEn ? z.chislaEn : undefined) : undefined;
      if (znachenie === undefined) { if (izEn) z.vyhodEn = t; brak.push(z); continue; }
      s[z.k] = znachenie;
      novoe.push(z.k);
    }
    if (brak.length) console.log(code, ['заготовки или число не уцелели — вторая попытка с метками (формы — в рамке):', 'третья попытка (рамка «Число:», «·» → «:»):', 'четвёртая попытка — с английской строки сайта:', 'не записаны и в четвёртый раз'][popytka], brak.map((z) => z.k).join(', '));
    ostalos = brak;
  }
  // Пятая попытка (О1, 07.12.2026): осталось 6 форм у ar, fr, he, ha, ps — «1» NLLB пишет словом и с английского, при любой
  // рамке («סך הכל: שאלה אחת», «إجمالي: سؤال واحد», «Jimlar: Tambaya ɗaya», «ټولټال: یوه پوښتنه»; проба 07.12.2026).
  // Форма one — перевод «Total: 1 <слово>» без слова «один»: «один» — слово, общее у переводов двух существительных,
  // чьи английские слова не пересекаются («один день» и «одна точка», не «day» и «open day»); остаток — форма.
  const bezOne = ostalos.filter((z) => z.ramka && z.vyhodEn);
  if (bezOne.length) {
    const vseFormy = Object.keys(ru).filter((k) => formy(ru[k]) && formy(en[k]) && en[k].one);
    const odin = nllb([{ code: kodPerevodchika(code), s: EN, teksty: vseFormy.map((k) => `Total: 1 ${en[k].one}`) }])[kodPerevodchika(code)];
    const slova = (x) => (x ?? '').replace(/^[^:：]*[:：]/, '').replace(/[.。]$/, '').trim().split(/\s+/).filter(Boolean);
    const enSlova = vseFormy.map((k) => new Set(en[k].one.toLowerCase().split(/\s+/)));
    const chislo = new Set();
    vseFormy.forEach((_, a) => vseFormy.forEach((_, b) => {
      if (b <= a || [...enSlova[a]].some((w) => enSlova[b].has(w))) return;
      const sb = new Set(slova(odin[b]));
      slova(odin[a]).forEach((w) => sb.has(w) && chislo.add(w));
    }));
    for (const z of bezOne) {
      const i = vseFormy.indexOf(z.k);
      const j = z.chislaEn.indexOf(1);
      const vse = slova(odin[i]);
      const ostatok = vse.filter((w) => !chislo.has(w) && !/\d/.test([...w].map((c) => CIFRY.get(c) ?? c).join('')));
      // ничего не снято — «один» не опознан (ha «Tambaya ɗaya»: «ɗaya» у одного слова), форма не пишется
      const forma = ostatok.length < vse.length ? ostatok.join(' ') : '';
      if (i < 0 || j < 0 || !forma) continue;
      const znachenie = z.sobrat(z.vyhodEn.map((x, n) => (n === j ? `Total: 1 ${forma}` : x)), true, z.chislaEn);
      if (znachenie === undefined) continue;
      s[z.k] = znachenie;
      novoe.push(z.k);
      ostalos = ostalos.filter((x) => x !== z);
    }
    if (ostalos.length) console.log(code, 'не записаны и в пятый раз (one без слова «один»):', ostalos.map((z) => z.k).join(', '));
  }
  if (!novoe.length) continue;
  fs.writeFileSync(`${PAPKA}/${fayly[code] ?? `${code}.json`}`, JSON.stringify(fayl, null, 2) + '\n');
  console.log(code, 'строк интерфейса:', novoe.length);
}
