// Машинный перевод дня на языки сайта (Р603, Р686 п.8, Р688): новая карточка дня сама уходит в перевод.
// Карточка src/content/dni-shablon/<музей>/ММ-ДД.yaml → файлы строк src/data/perevod/<код>/<музей>-<ММ-ДД>.json (папка на язык,
// src/lib/perevod-papki.mjs) в формате
// docs/perevod-standart.md: { "_", "ru": { путь поля: текст }, "<код>": { путь: перевод }, "_otpechatki" } — перевод
// пишет zapisatPerevod(), что делать заново — ustarevshie() (src/lib/otpechatok.mjs). Какие поля переводятся — по схеме дня музея
// (src/lib/perevod-polya.mjs, Р902): ссылки, пути, id, даты, шифры и ne_perevodit остаются дословно; у музея без своей схемы
// src/lib/dni-<музей>.mjs — по-старому, каждая строка с кириллицей. Языки — src/data/yazyki.json (кроме ru): язык добавляется
// строкой там; PEREVOD_YAZYKI=en,de — только эти (проба). Переводчик — NLLB-200, бесплатно и офлайн (scripts/perevod-nllb.py, Р885).
// Только данные: страницы на других языках
// этим не строятся, вид сайта не меняется. Зовёт .github/workflows/perevod.yml; руками: node scripts/perevod-dnya.mjs <карточка.yaml>…
// Файл строк игры дня src/data/igry/stroki/<музей>-<ММ-ДД>.json (игры-данными и ручные январские, п. 164), если есть,
// переводится тем же проходом: его ru пишут stroki-igr / stroki-ruchnyh-igr, здесь — только языки, в src/data/igry/stroki/<код>/. Узкие места (хук, подписи,
// кнопки), где перевод длиннее потолка (src/lib/potolok-dliny.mjs, п. 162), печатаются строкой «длинно: …» — не ошибка.
// Словарь имён и реалий — единый src/data/slovar/ (поле perevod записей и _perevod.json, Р928, Р937) обязателен: термины подставляются в исходник до переводчика, перевод
// без термина делается заново, а язык дня готов (_gotovo) только после машинной проверки — нет пустых строк, нет русских букв
// вне дословных кусков (у uk — только ы/э/ъ/ё, kk пишется кириллицей), все термины словаря на месте; иначе строка «не готов: …».
// Память предложений (Р968 п.5, src/lib/pamyat-segmentov.mjs): предложение, уже переведённое и принятое в другом дне, берётся
// из src/data/perevod-pamyat/<код>.json и <код>/*.json, в модель не идёт; принятые переводы прогона — в файл своего дня <код>/<музей>-<ММ-ДД>.json.
// Как в мире: машинный перевод после слияния исходника — Crowdin/Weblate «pre-translate»
// (https://docs.weblate.org/en/latest/admin/machine.html), открытый переводчик — https://github.com/facebookresearch/fairseq/tree/nllb .
import fs from 'node:fs';
import path from 'node:path';
import { nllb } from './nllb.mjs';
import YAML from 'yaml';
import { zapisatPerevod, ustarevshie, gotovnost } from '../src/lib/otpechatok.mjs';
import { dlinnye } from '../src/lib/potolok-dliny.mjs';
import { pamyat, slovar, podskazki, vstavit } from '../src/lib/perevod-pamyat.mjs';
import { PAPKA_DNYA, PAPKA_IGR, chitat, zapisat } from '../src/lib/perevod-papki.mjs';
import { perevodimyeStroki, skhemaMuzeya, kuski, doslovnye } from '../src/lib/perevod-polya.mjs';
import { chitatPamyat, zapisatPamyat, dobavit, izPamyati } from '../src/lib/pamyat-segmentov.mjs';
import { latinizirovat, ostatki, sovremenno, bezRusskih, RUSSKIE } from '../src/lib/latinica.mjs';

const VSE = JSON.parse(fs.readFileSync('src/data/yazyki.json', 'utf8')).yazyki.map((y) => y.code).filter((c) => c !== 'ru');
const TOLKO = process.env.PEREVOD_YAZYKI?.split(',').map((c) => c.trim()).filter(Boolean);
const KODY = TOLKO ? VSE.filter((c) => TOLKO.includes(c)) : VSE;
const KIR = /[а-яё]/i;
// Код языка сайта — BCP 47 с письмом (zh-Hans, п. 145); переводчик знает только основной подтег (zh). Файл строк — под кодом сайта.
const kodPerevodchika = (code) => code.split('-')[0];
// Р1021: --proverka — только машинная проверка и пересчёт _gotovo по уже лежащим переводам: ни переводчика, ни памяти
// переводов, ни памяти предложений; даты готовности прежних языков не меняются. Руками: node scripts/perevod-dnya.mjs --proverka <карточка.yaml>…
// --doperevod — то же, но русские куски, оставшиеся в готовом переводе дословно (кусок стал переводимым: подпись прав кадра
// data-license, Р1021), переводятся по одному и встают на место — строка целиком в модель не идёт, остальной перевод не меняется.
const DOPEREVOD = process.argv.includes('--doperevod');
// --latinica — то же, что --proverka, но имена, оставшиеся в переводе кириллицей, пишутся латиницей (src/lib/latinica.mjs);
// обычный прогон делает это сам после переводчика. Руками: node scripts/perevod-dnya.mjs --latinica <карточка.yaml>…
const LATINICA = process.argv.includes('--latinica');
const PROVERKA = DOPEREVOD || LATINICA || process.argv.includes('--proverka');
// кириллица в переводе t строки k вне дословных кусков (src/lib/perevod-polya.mjs doslovnye: теги, шифры, библиография)
const kirillica = (code, ru, k, t, ne) => !!(code in RUSSKIE ? RUSSKIE[code] : KIR)?.test(doslovnye(ru, k, ne).reduce((s, x) => s.replaceAll(x, ' '), t));

/** Русские строки карточки без своей схемы: { 'bloki.0.tekst': '…' } — каждая строка с кириллицей, кроме цитат не на русском. */
function russkieStroki(d) {
  const out = {};
  const obhod = (v, p) => {
    if (typeof v === 'string') { if (KIR.test(v)) out[p] = v; return; }
    if (!v || typeof v !== 'object' || (v.yazyk && v.yazyk !== 'ru')) return;
    for (const [k, x] of Object.entries(v)) obhod(x, p ? `${p}.${k}` : k);
  };
  obhod(d, '');
  return out;
}

const PAMYAT = pamyat(); // п.141: готовый перевод той же строки из других дней
const SLOVA = slovar(); // Р937: единый словарь имён и реалий src/data/slovar/, без него перевод не идёт
const SEGMENTY = chitatPamyat(KODY); // Р968 п.5: память предложений
const fayly = process.argv.slice(2).filter((f) => /dni-shablon\/[^/]+\/\d\d-\d\d\.yaml$/.test(f) && fs.existsSync(f));
// русский текст строки без дословных кусков (теги, шифры, ne_perevodit) — по нему проверяются термины словаря
const perevodimoe = (t, ne) => kuski(t, ne).filter((c) => c.p).map((c) => c.t).join('\n');
const sobrat = (kuda, fayl, id, otstup, papka, slova, ne) => {
  for (const { code, kluch, prichina } of ustarevshie(fayl)) if (prichina === 'net-ru') delete fayl[code][kluch];
  const staroe = new Set(ustarevshie(fayl).map((u) => `${u.code} ${u.kluch}`));
  // Р975 п.2: перевод с оставшейся кириллицей (вне дословных кусков) не годится — ни готовый в файле, ни из памяти
  const sKirillicey = (c, k, t) => slova.length > 0 && kirillica(c, fayl.ru[k], k, t, ne);
  const bezTermina = (c, k, t) => slova.length > 0 && (podskazki(slova, perevodimoe(fayl.ru[k], ne), t, c).length > 0 || sKirillicey(c, k, t));
  const nado = Object.fromEntries(KODY.map((c) => [c, Object.keys(fayl.ru).filter((k) => !(k in (fayl[c] ?? {})) || staroe.has(`${c} ${k}`) || bezTermina(c, k, fayl[c][k]))]));
  let izPamyati = 0;
  const pisalis = new Set();
  if (PROVERKA) for (const c of KODY) nado[c] = [];
  for (const c of KODY) nado[c] = nado[c].filter((k) => {
    const gotov = PAMYAT[c]?.get(fayl.ru[k]);
    if (gotov === undefined || bezTermina(c, k, gotov)) return true;
    zapisatPerevod(fayl, c, k, gotov); izPamyati++; pisalis.add(c); return false;
  });
  return { kuda, papka, fayl, nado, izPamyati, sdelano: new Set(KODY.filter((c) => nado[c].length || pisalis.has(c))), id, otstup, slova };
};
// Р1021: русский переводимый кусок, стоящий в переводе дословно, — переводится сам по себе и подставляется на место
// (Weblate «automatic suggestions» по единице перевода: https://docs.weblate.org/en/latest/admin/machine.html); устаревшие строки — нет,
// их переводит обычный проход целиком.
function doperevesti(kuda, fayl, ne) {
  const staroe = new Set(ustarevshie(fayl).map((u) => `${u.code} ${u.kluch}`));
  const zadachi = KODY.map((code) => {
    const mesta = Object.keys(fayl[code] ?? {}).filter((k) => k in fayl.ru && !staroe.has(`${code} ${k}`))
      .flatMap((k) => kuski(fayl.ru[k], ne).filter((c) => c.p && KIR.test(c.t) && fayl[code][k].includes(c.t)).map((c) => ({ k, c })));
    return { code, mesta, teksty: [...new Set(mesta.map((m) => vstavit(SLOVA, m.c.t, code)))] };
  }).filter((z) => z.teksty.length);
  if (!zadachi.length) return;
  const gotovo = nllb(zadachi.map((z) => ({ code: kodPerevodchika(z.code), teksty: z.teksty })));
  for (const z of zadachi) for (const { k, c } of z.mesta) {
    const t = gotovo[kodPerevodchika(z.code)][z.teksty.indexOf(vstavit(SLOVA, c.t, z.code))];
    zapisatPerevod(fayl, z.code, k, fayl[z.code][k].replaceAll(c.t, c.a ? t.replaceAll('"', '&quot;') : t));
  }
  console.log(`доперевод кусков: ${kuda} — мест ${zadachi.reduce((n, z) => n + z.mesta.length, 0)}, языков ${zadachi.length}`);
}
const dni = (await Promise.all(fayly.map(async (f) => {
  const d = YAML.parse(fs.readFileSync(f, 'utf8'));
  const skhema = await skhemaMuzeya(d.muzei);
  const kuda = `${d.muzei}-${d.key}`;
  const fayl = chitat(PAPKA_DNYA, kuda)
    ?? { _: `Машинный перевод дня ${d.muzei} ${d.key} (scripts/perevod-dnya.mjs, NLLB-200). Руками не правится.` };
  fayl.ru = skhema ? perevodimyeStroki(d, skhema) : russkieStroki(d);
  // файл строк игры: русский — в корне src/data/igry/stroki/ (пишут stroki-igr), языки — по папкам (Р649 п.263)
  const igra = fs.existsSync(path.join(PAPKA_IGR, `${kuda}.json`)) ? chitat(PAPKA_IGR, kuda) : null;
  const ne = [].concat(d.ne_perevodit ?? []);
  const slova = SLOVA;
  if (!PROVERKA || DOPEREVOD) doperevesti(kuda, fayl, ne);
  return [{ ...sobrat(kuda, fayl, `${d.muzei}/${d.key}`, 1, PAPKA_DNYA, slova, ne), ne },
    ...(igra ? [{ ...sobrat(kuda, igra, `${d.muzei}/${d.key} игра`, 2, PAPKA_IGR, slova, ne), ne }] : [])];
}))).flat();
// строка → куски (src/lib/perevod-polya.mjs): в модель уходят только куски текста, шифры, ne_perevodit и теги html — дословно
const razbor = new Map();
const kuskiStroki = (x, k) => { const t = x.fayl.ru[k]; if (!razbor.has(t)) razbor.set(t, kuski(t, x.ne)); return razbor.get(t); };
const ekran = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Р928: куски с терминами словаря. Мягко — термин подставлен в текст куска, модель видит предложение целиком;
// жёстко (второй проход, если модель термин всё же исказила) — термин отдельным дословным куском.
// Кусок, где кроме терминов нет слов (заголовок «Николай Гастелло», Р1137), — дословно и в первом проходе: голое имя модель
// достраивает в предложение («What are you doing here ?») или копирует русским. В ячейке «вставка~основа» термин — вставка.
// Р968 п.5: сначала память предложений — найденное предложение идёт в перевод дословным куском (m: true), в модель — остальное.
const kuskiTerminov = (x, k, code, zhestko) => kuskiStroki(x, k).flatMap((c) => (c.p ? izPamyati(c, SEGMENTY[code], x.slova, code) : [c])).flatMap((c) => {
  if (!c.p) return [c];
  const t = vstavit(x.slova, c.t, code);
  const vse = [...new Set(x.slova.map((s) => s[code]?.split('~')[0]))].filter((v) => v && t.includes(v)).sort((a, b) => b.length - a.length);
  const tolkoTerminy = vse.length > 0 && !/\p{L}/u.test(vse.reduce((s, v) => s.replaceAll(v, ' '), t));
  const slova = zhestko || tolkoTerminy ? vse : [];
  if (!slova.length) return [{ ...c, t }];
  return t.split(new RegExp(`(${slova.map(ekran).join('|')})`, 'u')).filter(Boolean)
    .map((y) => (slova.includes(y) || !/\p{L}/u.test(y) ? { t: y, p: false } : { t: y, p: true, a: c.a }));
});
// одна задача на язык для всех дней — модель грузится один раз
function perevesti(spisok, zhestko) {
  // язык со строками, но без кусков для модели (строка целиком из терминов) тоже записывается — иначе жёсткий проход его теряет
  const zadachi = KODY.map((code) => ({ code, teksty: dni.flatMap((x) => spisok(x, code).flatMap((k) => kuskiTerminov(x, k, code, zhestko).filter((c) => c.p).map((c) => c.t))) })).filter((z) => dni.some((x) => spisok(x, z.code).length));
  if (!zadachi.length) return;
  const vPerevodchik = zadachi.filter((z) => z.teksty.length).map((z) => ({ ...z, code: kodPerevodchika(z.code) }));
  const gotovo = vPerevodchik.length ? nllb(vPerevodchik) : {};
  for (const { code } of zadachi) {
    let i = 0;
    for (const x of dni) for (const k of spisok(x, code)) {
      const ks = kuskiTerminov(x, k, code, zhestko);
      if (!zhestko) {
        x.predlozheniy = (x.predlozheniy ?? 0) + ks.filter((c) => c.m).length;
        x.terminov = (x.terminov ?? 0) + ks.filter((c) => c.p).reduce((n, c) => n + x.slova.filter((s) => s[code] && c.t.includes(s[code])).length, 0);
      }
      zapisatPerevod(x.fayl, code, k, ks.map((c) => (!c.p ? c.t : c.a ? gotovo[kodPerevodchika(code)][i++].replaceAll('"', '&quot;') : gotovo[kodPerevodchika(code)][i++])).join(''));
    }
  }
}
// Р928: машинная проверка языка дня у музея со словарём — что мешает языку считаться готовым
// кириллица в переводе вне дословных кусков (теги, шифры); дословные вычёркиваются длинные первыми: кусок «"» иначе ломает тег
const kirillicaVPerevode = (x, k, code) => kirillica(code, x.fayl.ru[k], k, x.fayl[code]?.[k] ?? '', x.ne);
perevesti((x, code) => x.nado[code], false);
// Р975 п.2: второй, жёсткий проход берёт и строки с оставшейся кириллицей — модель оставила русское слово, а термины словаря
// в нём (название журнала, музея) жёстким куском выходят дословно; раньше такие строки уходили «не готов» без второй попытки
const bezTerminov = new Map(dni.map((x) => [x, Object.fromEntries(KODY.map((code) => [code, x.slova.length
  ? x.nado[code].filter((k) => podskazki(x.slova, perevodimoe(x.fayl.ru[k], x.ne), x.fayl[code]?.[k] ?? '', code).length || kirillicaVPerevode(x, k, code)) : []]))]));
perevesti((x, code) => bezTerminov.get(x)[code], true);
// Р975 п.2: имя, которое модель оставила кириллицей и повтором не исправить, — латиницей (src/lib/latinica.mjs); у uk и kk кириллица своя
const staroeX = new Map(dni.map((x) => [x, new Set(ustarevshie(x.fayl).map((u) => `${u.code} ${u.kluch}`))]));
if (!PROVERKA || LATINICA) for (const x of dni) for (const code of KODY.filter((c) => !(c in RUSSKIE))) {
  for (const [k, t] of Object.entries(x.fayl[code] ?? {})) {
    if (!(k in x.fayl.ru) || staroeX.get(x).has(`${code} ${k}`)) continue;
    const l = latinizirovat(t, doslovnye(x.fayl.ru[k], k, x.ne), x.fayl.ru[k]);
    if (l !== t) { zapisatPerevod(x.fayl, code, k, l); x.sdelano.add(code); x.latinicey = (x.latinicey ?? 0) + 1; }
  }
}
// О2, пункт 4 учёта (07.12.2026): что осталось кириллицей и после латиницы (строчное слово, дореформенная подпись), — оборотом
// в переводчик и на место; повтор кириллицей — латиницей (src/lib/latinica.mjs ostatki, bezRusskih). Иначе язык дня «не готов» навсегда.
// переводчик пишет отдельное слово с заглавной: «открытка» → «Поштовка» посреди фразы
const strochnaya = (o, t) => (/^\p{Ll}/u.test(o) ? t.charAt(0).toLocaleLowerCase() + t.slice(1) : t);
if (!PROVERKA) {
  const mesta = KODY.map((code) => ({ code, mesta: dni.flatMap((x) => Object.keys(x.fayl[code] ?? {})
    .filter((k) => k in x.fayl.ru && !staroeX.get(x).has(`${code} ${k}`) && kirillicaVPerevode(x, k, code)).map((k) => ({ x, k }))) }))
    .filter((z) => z.mesta.length);
  const oboroty = (z) => [...new Set(z.mesta.flatMap(({ x, k }) => {
    const out = [];
    ostatki(x.fayl[z.code][k], doslovnye(x.fayl.ru[k], k, x.ne), z.code, (o) => { out.push(sovremenno(o)); return o; });
    return out;
  }))];
  const zadachi = mesta.map((z) => ({ ...z, teksty: oboroty(z) })).filter((z) => z.teksty.length);
  const gotovo = zadachi.length ? nllb(zadachi.map((z) => ({ code: kodPerevodchika(z.code), teksty: z.teksty }))) : {};
  for (const z of zadachi) for (const { x, k } of z.mesta) {
    const t = ostatki(x.fayl[z.code][k], doslovnye(x.fayl.ru[k], k, x.ne), z.code,
      (o) => strochnaya(o, bezRusskih(gotovo[kodPerevodchika(z.code)][z.teksty.indexOf(sovremenno(o))] ?? o, z.code).replaceAll('"', ''))); // кавычка ломала бы alt
    if (t !== x.fayl[z.code][k]) { zapisatPerevod(x.fayl, z.code, k, t); x.sdelano.add(z.code); x.poslovno = (x.poslovno ?? 0) + 1; }
  }
}
function pomehi(x, code) {
  const out = { pustye: [], kirillica: [], terminy: [] };
  for (const [k, ru] of Object.entries(x.fayl.ru)) {
    const t = x.fayl[code]?.[k] ?? '';
    if (ru.trim() && !t.trim()) { out.pustye.push(k); continue; }
    if (kirillicaVPerevode(x, k, code)) out.kirillica.push(k);
    if (podskazki(x.slova, perevodimoe(ru, x.ne), t, code).length) out.terminy.push(k);
  }
  return out;
}
for (const x of dni) {
  // готовность языков (п. 147) — только у файла дня; файл строк игры её не несёт
  // проба на части языков (PEREVOD_YAZYKI) готовность прочих не стирает, а готовность пробных языков считается заново
  if (x.papka === PAPKA_DNYA) {
    const gotovy = gotovnost(x.fayl, KODY, new Date().toISOString().slice(0, 10), x.sdelano);
    if (x.slova.length) for (const code of Object.keys(gotovy)) {
      const p = pomehi(x, code);
      const prichiny = Object.entries(p).filter(([, v]) => v.length).map(([n, v]) => `${n} ${v.length} (${v.slice(0, 3).join(', ')})`);
      if (prichiny.length) { delete gotovy[code]; console.log(`не готов: ${x.id} ${code} — ${prichiny.join('; ')}`); }
    }
    const prochie = Object.fromEntries(Object.entries(TOLKO ? x.fayl._gotovo ?? {} : {}).filter(([c]) => !KODY.includes(c)));
    x.fayl._gotovo = { ...prochie, ...gotovy };
  }
  // Р1125 п.4: группа матрицы perevod.yml (PEREVOD_YAZYKI) пишет только ru и свои языки. Раньше chitat() поднимал все 39 языков
  // и zapisat() переписывал их файлы в каждой группе: шаг obratno (git status) сверял обратным переводом все 39 языков
  // в каждой из 10 групп — 35–92 мин на задачу из 1–2,5 ч (прогон 47700031735), а артефакт группы вёз чужие старые файлы,
  // которые sdat кладёт поверх свежих. Как в мире — каждый шард матрицы отдаёт только свою часть
  // (https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations).
  const svoi = TOLKO ? Object.fromEntries(Object.entries(x.fayl).filter(([k]) => k.startsWith('_') || k === 'ru' || KODY.includes(k))) : x.fayl;
  zapisat(x.papka, x.kuda, svoi, x.otstup, { ruVKorne: x.papka === PAPKA_IGR });
  const n = Object.keys(x.fayl.ru).length;
  console.log(`${x.id}: строк ${n}, переведено ${KODY.filter((c) => Object.keys(x.fayl[c] ?? {}).length === n).length} из ${KODY.length} языков (${KODY.join(', ')}), из памяти переводов ${x.izPamyati}, предложений из памяти ${x.predlozheniy ?? 0}, терминов словаря подставлено ${x.terminov ?? 0}, имён латиницей ${x.latinicey ?? 0}, остатков кириллицы переведено ${x.poslovno ?? 0}`);
  for (const u of dlinnye(x.fayl)) console.log(`длинно: ${u.code} ${u.kluch} ${u.dlina} > ${u.potolok}`);
}
// Р968 п.5: принятые переводы дня — в память предложений (src/data/perevod-pamyat/)
let vPamyat = 0;
if (!PROVERKA) for (const x of dni) if (x.papka === PAPKA_DNYA) vPamyat += dobavit(SEGMENTY, x.fayl, KODY, { ne: x.ne, slova: x.slova, iz: x.kuda });
if (vPamyat) zapisatPamyat(SEGMENTY);
console.log(`память предложений: новых ${vPamyat}`);
// п.141, Р627: подсказка в журнал по тем же терминам, что подставлялись
for (const x of dni) for (const c of KODY) for (const [k, ru] of Object.entries(x.fayl.ru)) {
  const net = podskazki(x.slova, ru, x.fayl[c]?.[k] ?? '', c);
  if (net.length) console.log(`подсказка словаря: ${x.id} ${c} ${k} — нет «${net.join('», «')}»`);
}
