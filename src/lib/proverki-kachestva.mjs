// Три машинные проверки качества дня (Р909, перечень искусства п.29–31). Только предупреждения, не ошибки:
// старые дни не ломаются. Работают на уже готовой карточке дня (после proveritKartochku — факты и рассказ
// уже из утверждённого), полей не добавляют, руками ничего не правят.
//   п.29 povtory(d)        — один факт дважды между fakty, story и sudba → место обоих повторов;
//   п.30 zamenaSsylok(d, mertvye) — источник не открывается (список scripts/proverki-kachestva.mjs --seti)
//                            → ссылка самого музея-хозяина картины, если она есть в данных дня;
//   п.31 licenzii(d)       — у каждого снимка лицензия; снимок из Русского музея — отдельная пометка
//                            (музей заявляет исключительные права на изображения, rusmuseum.ru).
// Включение п.29–30 — флаг proverkiKachestva в src/data/nastroyki.json: список «музей/ММ-ДД» или «музей» (все дни музея).
// п.31 лицензии флагом не выключается: preduprezhdeniyaLicenziy зовётся для каждой карточки каждого музея (Р1035 п.13).
import fs from 'node:fs';

const NASTROYKI = JSON.parse(fs.readFileSync('src/data/nastroyki.json', 'utf8'));
export const vklyucheno = (muzei, key, flag = NASTROYKI.proverkiKachestva ?? []) =>
  flag.includes(muzei) || flag.includes(`${muzei}/${key}`);

const MERTVYE_FAIL = 'src/data/proverki-kachestva/mertvye-ssylki.json';
// Мёртвая — только устойчивый отказ: страницы нет (404/410), домена нет, соединение отвергнуто. Таймаут, 403, 5xx —
// «сомнительно»: часто это защита от машин или сбой сети, такая ссылка показывается, но не заменяется.
export const MERTVYY_KOD = /^(?:404|410|ENOTFOUND|ECONNREFUSED|ERR_TLS_CERT_ALTNAME_INVALID|CERT_HAS_EXPIRED)$/;
export const mertvyeSsylki = () => (fs.existsSync(MERTVYE_FAIL) ? JSON.parse(fs.readFileSync(MERTVYE_FAIL, 'utf8')).mertvye ?? {} : {});

// ── п.29 Повторы ─────────────────────────────────────────────────────────────────────────────────────────────────
// Текст режется на предложения; предложение — набор основ (первые 6 букв слов от 4 букв, без служебных).
// Повтор — два предложения из РАЗНЫХ блоков, у которых общих основ не меньше POVTOR_DOLYA от меньшего набора
// и не меньше POVTOR_MIN штук. Внутри одного блока не сравнивается: summary и det одного факта — одно и то же нарочно.
export const POVTOR_DOLYA = 0.6, POVTOR_MIN = 5;
const SLUZHEBNYE = new Set(['котор', 'этого', 'этому', 'потом', 'тогда', 'когда', 'чтобы', 'только', 'также', 'более',
  'очень', 'свой', 'своей', 'своих', 'свою', 'своим', 'всего', 'всех', 'были', 'было', 'была', 'будет', 'может', 'между',
  'после', 'перед', 'через', 'здесь', 'теперь', 'уже', 'ещё', 'еще', 'даже', 'него', 'неё', 'нее', 'них', 'того', 'тот',
  'этот', 'эта', 'эти', 'это', 'там', 'где', 'как', 'так', 'для', 'или', 'она', 'они', 'оно']);
// Дата и время — не факт: «2 января 1959 года, 19:41 по московскому времени» совпадает с любой фразой о том же дне.
const DATA_SLOVO = /^(?:январ|феврал|март|апрел|ма[йяе]|июн|июл|август|сентябр|октябр|ноябр|декабр|год|московск|времен|время|утр|вечер|ночь|ночи)/;
// Подписи кнопок раскрытия («Узнать подробнее», «Свернуть») — не текст; блочный тег — граница предложения.
const bezHtml = (s) => String(s).replace(/<(summary|button)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<\/?(?:p|div|li|ul|ol|details|h\d|br|blockquote|figure|figcaption)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
const osnovy = (s) => new Set(bezHtml(s).toLowerCase().replace(/ё/g, 'е').match(/[a-zа-я0-9]+/g)?.filter((w) =>
  (w.length >= 4 || /^\d{4}$/.test(w)) && !SLUZHEBNYE.has(w) && !SLUZHEBNYE.has(w.slice(0, 5)) && !DATA_SLOVO.test(w)).map((w) => w.slice(0, 6)) ?? []);
const predlozheniya = (s) => bezHtml(s).split(/\n+/).flatMap((b) => b.split(/(?<=[.!?…»])(?<!(?:^|[\s(«])[А-ЯЁA-Z]\.)\s+(?=[А-ЯЁA-Z«"0-9])/)).map((x) => x.trim()).filter(Boolean);

// Куски текста дня: [{ blok: 'fakty'|'story'|'sudba', mesto, tekst }]
export function kuskiTeksta(d) {
  const k = [];
  for (const b of [].concat(d.fakty ?? [])) for (const [i, u] of (b.udary ?? []).entries()) {
    const mesto = `${b.id ?? 'fakty'} №${u.n ?? i + 1}`;
    k.push({ blok: 'fakty', mesto, tekst: u.summary });
    for (const t of [].concat(u.det ?? [])) k.push({ blok: 'fakty', mesto, tekst: t });
  }
  for (const [i, a] of (d.story?.abzacy ?? []).entries()) k.push({ blok: 'story', mesto: `story абзац ${i + 1}`, tekst: typeof a === 'string' ? a : a?.t ?? a?.html ?? '' });
  for (const g of d.sudba?.geroi ?? []) for (const [i, c] of (g.kartochki ?? []).entries())
    k.push({ blok: 'sudba', mesto: `sudba «${g.imya}» карточка ${i + 1}${c.kogda ? ` (${c.kogda})` : ''}`, tekst: c.t });
  return k.filter((x) => x.tekst);
}

export function povtory(d) {
  const p = kuskiTeksta(d).flatMap((x) => predlozheniya(x.tekst).map((s) => ({ ...x, s, o: osnovy(s) }))).filter((x) => x.o.size >= POVTOR_MIN);
  const naideno = new Map();
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
    const a = p[i], b = p[j];
    if (a.blok === b.blok) continue;
    let obshchih = 0; for (const w of a.o) if (b.o.has(w)) obshchih++;
    const dolya = obshchih / Math.min(a.o.size, b.o.size);
    if (obshchih < POVTOR_MIN || dolya < POVTOR_DOLYA) continue;
    const kl = `${a.mesto}|${b.mesto}`; // одна пара мест — одна строка, самая похожая пара предложений
    if (!naideno.has(kl) || naideno.get(kl).dolya < dolya) naideno.set(kl, { gde1: a.mesto, gde2: b.mesto, dolya, fraza1: a.s, fraza2: b.s });
  }
  return [...naideno.values()];
}

// ── п.31 Лицензии ───────────────────────────────────────────────────────────────────────────────────────────────
const KARTINKA = /\.(?:jpe?g|png|webp|avif|gif)(?:[?#].*)?$/i;
// Снимок — любой объект дня с src на файл картинки; путь — где он в карточке (oblozhka, figures.3, sudba…).
export function snimki(d) {
  const vse = [];
  const obhod = (o, put) => {
    if (Array.isArray(o)) o.forEach((x, i) => obhod(x, `${put}.${i}`));
    else if (o && typeof o === 'object') {
      if (typeof o.src === 'string' && KARTINKA.test(o.src)) vse.push({ put: put.replace(/^\./, ''), o });
      for (const [k, v] of Object.entries(o)) if (k !== 'prava' && k !== 'podlinnik') obhod(v, `${put}.${k}`);
    }
  };
  obhod(d, '');
  return vse;
}
const RUSMUSEUM = /rusmuseum(?:vrm)?\.ru/i, RM_IMYA = /Русск(?:ий|ого|ом) музе/i;
export const izRusskogoMuzeya = (o) => o.prava?.baza === 'rusmuseum'
  || [o.data_source, o.prava?.ssylka, o.podlinnik?.otkuda].some((u) => RUSMUSEUM.test(u ?? ''))
  || [o.hranitel, o.podpis_gde, o.podlinnik?.gde, o.muzei, o.podpis].some((t) => RM_IMYA.test(t ?? ''));

// { bez: [{ put, src }], rm: [{ put, src, license }] }. Тот же файл с лицензией в другом месте дня — лицензия есть;
// zum — увеличенный фрагмент той же картины, что обложка: без своей лицензии берёт лицензию обложки.
export function licenzii(d) {
  const s = snimki(d), poFailu = new Map();
  for (const { o } of s) if (o.license?.trim()) poFailu.set(o.src, o.license);
  const oblozhka = d.oblozhka?.license?.trim();
  const bez = [], rm = [];
  for (const { put, o } of s) {
    const license = o.license?.trim() || poFailu.get(o.src) || (put === 'zum' ? oblozhka : undefined);
    if (!license) bez.push({ put, src: o.src });
    if (izRusskogoMuzeya(o)) rm.push({ put, src: o.src, license: license ?? 'нет' });
  }
  return { bez, rm };
}

// ── п.30 Неоткрывающиеся источники ──────────────────────────────────────────────────────────────────────────────
// Базы-музеи — из справочника баз (src/data/spravochniki/bazy.json): по имени «музей/галерея/Эрмитаж» и muzej-rf/-by.
const BAZY = JSON.parse(fs.readFileSync('src/data/spravochniki/bazy.json', 'utf8')).razresheny;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const BAZY_MUZEI = new Set(BAZY.filter((b) => /муз|галере|Эрмитаж/i.test(b.name) && b.id !== 'goskatalog' && b.id !== 'museum_ru').map((b) => b.id));
const HOSTY_MUZEI = new Set(BAZY.filter((b) => BAZY_MUZEI.has(b.id) && b.url).map((b) => hostOf(b.url)));
HOSTY_MUZEI.add('rusmuseumvrm.ru');
const muzeinaya = (u) => { const h = hostOf(u); return [...HOSTY_MUZEI].some((m) => h === m || h.endsWith(`.${m}`)); };

// Все адреса источников дня с местом: [{ url, put, nositel }] — nositel — объект, где адрес стоит (снимок, факт, источник).
export function ssylkiDnya(d) {
  const vse = [];
  const obhod = (o, put, nositel) => {
    if (Array.isArray(o)) o.forEach((x, i) => obhod(x, `${put}.${i}`, nositel));
    else if (o && typeof o === 'object') {
      const n = (typeof o.src === 'string' && KARTINKA.test(o.src)) || o.summary || o.nazvanie || o.title ? o : nositel;
      for (const [k, v] of Object.entries(o)) obhod(v, `${put}.${k}`, n);
    } else if (typeof o === 'string') for (const m of o.matchAll(/https?:\/\/[^\s"'<>»)]+/g)) vse.push({ url: m[0].replace(/[.,;]+$/, ''), put: put.replace(/^\./, ''), nositel });
  };
  obhod(d, '', null);
  return vse;
}

// Кто хранит картину по тексту носителя: hranitel, podlinnik.gde, podpis_gde, muzei, src/stranica у факта, nazvanie у источника.
// Подпись и название не берутся: в них имя художника, а не хранителя (Перов есть и у Третьяковки, и у чужого источника).
const hranitelTekst = (o) => [o?.hranitel, o?.podlinnik?.gde, o?.podpis_gde, o?.muzei].filter(Boolean).join(' ');
const OBSHCHIE = /^(музей|музея|музее|госуда|художе|краево|област|имени|галере|национ|россий|коллек|собран|карточ|картин|artefa|культу)/;
const metki = (t) => new Set((t.toLowerCase().replace(/ё/g, 'е').match(/[а-яa-z]{5,}/g) ?? []).map((w) => w.slice(0, 6)).filter((w) => !OBSHCHIE.test(w)));

// Музейные ссылки дня с подписью: источники с базой-музеем, права снимков с базой-музеем, адреса на хостах музеев.
function muzeinyeSsylki(d, mertvye) {
  const sp = [];
  for (const s of d.istochniki ?? []) if (s.ssylka && (BAZY_MUZEI.has(s.baza) || muzeinaya(s.ssylka))) sp.push({ url: s.ssylka, imya: `${BAZY.find((b) => b.id === s.baza)?.name ?? ''} ${s.nazvanie ?? ''}` });
  for (const { o } of snimki(d)) for (const u of [o.prava?.ssylka, o.data_source, o.podlinnik?.otkuda])
    if (u && (muzeinaya(u) || (u === o.prava?.ssylka && BAZY_MUZEI.has(o.prava?.baza)))) sp.push({ url: u, imya: hranitelTekst(o) });
  return sp.filter((x) => !mertvye[x.url]);
}

// Замена для одного мёртвого адреса: сначала музейная ссылка того же носителя, потом музейная ссылка дня,
// у которой подпись делит с хранителем носителя отличительное слово (Коваленко, Третьяков, Русский…). Нет — null.
export function ssylkaHozyaina(d, url, mertvye = {}) {
  const vse = ssylkiDnya(d).filter((x) => x.url === url);
  const muz = muzeinyeSsylki(d, { ...mertvye, [url]: true });
  for (const { nositel } of vse) {
    const svoi = [nositel?.prava?.ssylka, nositel?.podlinnik?.otkuda, nositel?.data_source, nositel?.href].find((u) => u && u !== url && !mertvye[u] && muzeinaya(u));
    if (svoi) return { url: svoi, pochemu: 'музейная ссылка того же снимка/факта' };
    const m = metki(hranitelTekst(nositel));
    const est = muz.find((x) => [...metki(x.imya)].some((w) => m.has(w)) || m.has(hostOf(x.url).split('.')[0].slice(0, 6)));
    if (est) return { url: est.url, pochemu: `хранитель «${est.imya.slice(0, 80)}»` };
  }
  return null;
}

// Отчёт по мёртвым ссылкам дня: [{ url, mesta: [put], zamena: {url, pochemu} | null }]
export function neotkryvayutsya(d, mertvye = mertvyeSsylki()) {
  const poUrl = new Map();
  for (const x of ssylkiDnya(d)) if (mertvye[x.url]) poUrl.set(x.url, [...(poUrl.get(x.url) ?? []), x.put]);
  const tochno = Object.fromEntries(Object.entries(mertvye).filter(([, v]) => MERTVYY_KOD.test(v.kod)));
  return [...poUrl].map(([url, mesta]) => ({ url, kod: mertvye[url].kod, mesta, mertvaya: Boolean(tochno[url]), zamena: tochno[url] ? ssylkaHozyaina(d, url, tochno) : null }));
}

// Замена на странице: мёртвый адрес, у которого нашлась ссылка хозяина, меняется во всех строках дня. Копия, не правка.
export function zamenaSsylok(d, mertvye = mertvyeSsylki()) {
  const zameny = new Map(neotkryvayutsya(d, mertvye).filter((x) => x.zamena).map((x) => [x.url, x.zamena.url]));
  if (!zameny.size) return d;
  const zam = (o) => Array.isArray(o) ? o.map(zam)
    : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, zam(v)]))
      : typeof o === 'string' ? o.replace(/https?:\/\/[^\s"'<>»)]+/g, (u) => { const c = u.replace(/[.,;]+$/, ''); return zameny.has(c) ? zameny.get(c) + u.slice(c.length) : u; }) : o;
  return zam(d);
}

// Все три — строками предупреждений для журнала сборки и tools/proverka-dnya.mjs.
export function preduprezhdeniyaKachestva(d, mertvye = mertvyeSsylki()) {
  const pref = `${d.muzei}/${d.key}`, out = [];
  for (const p of povtory(d)) out.push(`${pref} [п.29 повтор] ${p.gde1} ↔ ${p.gde2} (${Math.round(p.dolya * 100)}%): «${p.fraza1.slice(0, 90)}» ↔ «${p.fraza2.slice(0, 90)}»`);
  for (const n of neotkryvayutsya(d, mertvye)) out.push(`${pref} [п.30 ${n.mertvaya ? 'не открывается' : 'сомнительно'} ${n.kod}] ${n.url} (${n.mesta.slice(0, 3).join(', ')}${n.mesta.length > 3 ? '…' : ''}) → ${!n.mertvaya ? 'не заменяется, проверить ещё раз' : n.zamena ? `замена ${n.zamena.url} — ${n.zamena.pochemu}` : 'ссылки музея-хозяина в данных нет'}`);
  return [...out, ...preduprezhdeniyaLicenziy(d)];
}

// п.31 отдельно: для всех музеев всегда, без флага.
export function preduprezhdeniyaLicenziy(d) {
  const pref = `${d.muzei}/${d.key}`, l = licenzii(d), out = [];
  for (const b of l.bez) out.push(`${pref} [п.31 нет лицензии] ${b.put}: ${b.src}`);
  for (const r of l.rm) out.push(`${pref} [п.31 Русский музей] ${r.put}: ${r.src} — лицензия «${r.license}»; музей заявляет исключительные права на изображения, нужен снимок с основанием`);
  return out;
}
