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
// Как в мире: машинный перевод после слияния исходника — Crowdin/Weblate «pre-translate»
// (https://docs.weblate.org/en/latest/admin/machine.html), открытый переводчик — https://github.com/facebookresearch/fairseq/tree/nllb .
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import YAML from 'yaml';
import { zapisatPerevod, ustarevshie, gotovnost } from '../src/lib/otpechatok.mjs';
import { dlinnye } from '../src/lib/potolok-dliny.mjs';
import { pamyat, slovar, podskazki } from '../src/lib/perevod-pamyat.mjs';
import { PAPKA_DNYA, PAPKA_IGR, chitat, zapisat } from '../src/lib/perevod-papki.mjs';
import { perevodimyeStroki, skhemaMuzeya, kuski } from '../src/lib/perevod-polya.mjs';

const VSE = JSON.parse(fs.readFileSync('src/data/yazyki.json', 'utf8')).yazyki.map((y) => y.code).filter((c) => c !== 'ru');
const TOLKO = process.env.PEREVOD_YAZYKI?.split(',').map((c) => c.trim()).filter(Boolean);
const KODY = TOLKO ? VSE.filter((c) => TOLKO.includes(c)) : VSE;
const KIR = /[а-яё]/i;
// Код языка сайта — BCP 47 с письмом (zh-Hans, п. 145); переводчик знает только основной подтег (zh). Файл строк — под кодом сайта.
const kodPerevodchika = (code) => code.split('-')[0];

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
const fayly = process.argv.slice(2).filter((f) => /dni-shablon\/[^/]+\/\d\d-\d\d\.yaml$/.test(f) && fs.existsSync(f));
const sobrat = (kuda, fayl, id, otstup, papka) => {
  for (const { code, kluch, prichina } of ustarevshie(fayl)) if (prichina === 'net-ru') delete fayl[code][kluch];
  const staroe = new Set(ustarevshie(fayl).map((u) => `${u.code} ${u.kluch}`));
  const nado = Object.fromEntries(KODY.map((c) => [c, Object.keys(fayl.ru).filter((k) => !(k in (fayl[c] ?? {})) || staroe.has(`${c} ${k}`))]));
  let izPamyati = 0;
  const pisalis = new Set();
  for (const c of KODY) nado[c] = nado[c].filter((k) => {
    const gotov = PAMYAT[c]?.get(fayl.ru[k]);
    if (gotov === undefined) return true;
    zapisatPerevod(fayl, c, k, gotov); izPamyati++; pisalis.add(c); return false;
  });
  return { kuda, papka, fayl, nado, izPamyati, sdelano: new Set(KODY.filter((c) => nado[c].length || pisalis.has(c))), id, otstup };
};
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
  return [{ ...sobrat(kuda, fayl, `${d.muzei}/${d.key}`, 1, PAPKA_DNYA), ne },
    ...(igra ? [{ ...sobrat(kuda, igra, `${d.muzei}/${d.key} игра`, 2, PAPKA_IGR), ne }] : [])];
}))).flat();
// строка → куски (src/lib/perevod-polya.mjs): в модель уходят только куски текста, шифры, ne_perevodit и теги html — дословно
const razbor = new Map();
const kuskiStroki = (x, k) => { const t = x.fayl.ru[k]; if (!razbor.has(t)) razbor.set(t, kuski(t, x.ne)); return razbor.get(t); };
// одна задача на язык для всех дней — модель грузится один раз
const zadachi = KODY.map((code) => ({ code, teksty: dni.flatMap((x) => x.nado[code].flatMap((k) => kuskiStroki(x, k).filter((c) => c.p).map((c) => c.t))) })).filter((z) => z.teksty.length);
const vPerevodchik = zadachi.map((z) => ({ ...z, code: kodPerevodchika(z.code) }));
const gotovo = zadachi.length
  ? JSON.parse(execFileSync('python3', ['scripts/perevod-nllb.py'], { input: JSON.stringify({ zadachi: vPerevodchik }), maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'] }).toString())
  : {};
for (const { code } of zadachi) {
  let i = 0;
  for (const x of dni) for (const k of x.nado[code]) {
    zapisatPerevod(x.fayl, code, k, kuskiStroki(x, k).map((c) => (!c.p ? c.t : c.a ? gotovo[kodPerevodchika(code)][i++].replaceAll('"', '&quot;') : gotovo[kodPerevodchika(code)][i++])).join(''));
  }
}
for (const x of dni) {
  // готовность языков (п. 147) — только у файла дня; файл строк игры её не несёт
  // проба на части языков (PEREVOD_YAZYKI) готовность прочих не стирает
  if (x.papka === PAPKA_DNYA) x.fayl._gotovo = { ...(TOLKO ? x.fayl._gotovo : {}), ...gotovnost(x.fayl, KODY, new Date().toISOString().slice(0, 10), x.sdelano) };
  zapisat(x.papka, x.kuda, x.fayl, x.otstup, { ruVKorne: x.papka === PAPKA_IGR });
  const n = Object.keys(x.fayl.ru).length;
  console.log(`${x.id}: строк ${n}, переведено ${KODY.filter((c) => Object.keys(x.fayl[c] ?? {}).length === n).length} из ${KODY.length} языков (${KODY.join(', ')}), из памяти переводов ${x.izPamyati}`);
  for (const u of dlinnye(x.fayl)) console.log(`длинно: ${u.code} ${u.kluch} ${u.dlina} > ${u.potolok}`);
}
// п.141, Р627: словарь терминов — только подсказка в журнал, ничего не останавливает
const SLOVA = slovar();
for (const x of dni) for (const c of KODY) for (const [k, ru] of Object.entries(x.fayl.ru)) {
  const net = podskazki(SLOVA, ru, x.fayl[c]?.[k] ?? '', c);
  if (net.length) console.log(`подсказка словаря: ${x.id} ${c} ${k} — нет «${net.join('», «')}»`);
}
