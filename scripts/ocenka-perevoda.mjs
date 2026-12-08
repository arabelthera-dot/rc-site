// Оценка качества машинного перевода (п. 165, Р603, Р627): только подсказка — сообщает подозрительные строки
// файлов src/data/perevod/<код>/<музей>-<ММ-ДД>.json (папка на язык; русский берётся из perevod/ru/) и ничего не останавливает (код выхода всегда 0).
// Признаки взяты из пробы п.142 (docs/research/perevod-proba-01-01/): обратный перевод Argos сам искажает имена,
// поэтому сходство с русским не считаем, а проверяем то, что проверяется без переводчика:
//   kirillica — русские буквы в переводе; pusto — пустой перевод; musor — &quot; &amp; <unk>;
//   chisla — число из русской строки потерялось; dlina — длина вне разумных пределов; povtor — слово 4 раза подряд;
//   punkt — латинские «,.» в китайском; imya — имя или реалия из единого словаря src/data/slovar/ не передана (Р937).
// Замечания — подсказка (код выхода 0), но без словаря оценка не идёт: словаря нет или он пуст — код выхода 1, заявка перевода красная.
// Как в мире: QE-проверки Weblate (https://docs.weblate.org/en/latest/user/checks.html) и Okapi CheckMate.
// Запуск: node scripts/ocenka-perevoda.mjs [--slovar папка] src/data/perevod/ar/izobreteniya-01-01.json …
import fs from 'node:fs';
import { chitat, razobrat } from '../src/lib/perevod-papki.mjs';
import { slovar as chitatSlovar, podskazki } from '../src/lib/perevod-pamyat.mjs';

const args = process.argv.slice(2);
const i = args.indexOf('--slovar');
const slovarPut = i >= 0 ? args.splice(i, 2)[1] : undefined;
const fayly = args.filter((f) => f.endsWith('.json') && fs.existsSync(f));

const KIR = /[а-яё]/i;
const CJK = /^(zh|ja|ko)/;
const chisla = (s) => s.match(/\d+/g) ?? [];

/** Замечания к одной строке перевода: [{ priznak, poyasnenie }]. */
export function zamechaniya(ru, tr, code, slovar = []) {
  const out = [];
  const dobav = (priznak, poyasnenie) => out.push({ priznak, poyasnenie });
  if (!tr?.trim()) return [{ priznak: 'pusto', poyasnenie: 'перевода нет' }];
  if (KIR.test(tr)) dobav('kirillica', tr.match(/[а-яё]+/i)[0]);
  const m = tr.match(/&(quot|amp|lt|gt|#\d+);|<unk>/);
  if (m) dobav('musor', m[0]);
  const est = new Set(chisla(tr));
  const poteryany = chisla(ru).filter((c) => !est.has(c));
  if (poteryany.length) dobav('chisla', poteryany.join(' '));
  const d = tr.length / Math.max(ru.length, 1);
  const [ot, do_] = CJK.test(code) ? [0.12, 1.2] : [0.45, 2.2];
  if (ru.length >= 20 && (d < ot || d > do_)) dobav('dlina', `${d.toFixed(2)} от русского`);
  const p = tr.match(/(\S{2,})(?:\s+\1){3,}/);
  if (p) dobav('povtor', p[1]);
  if (CJK.test(code) && /[一-鿿][,.](?!\d)/.test(tr)) dobav('punkt', 'латинская запятая или точка после иероглифа');
  for (const z of podskazki(slovar, ru, tr, code)) dobav('imya', z);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let slovar;
  try {
    slovar = chitatSlovar(slovarPut);
  } catch (e) {
    console.error(`оценка качества: ${e.message} — без словаря имён и реалий перевод не сдаётся`);
    process.exit(1);
  }
  let vsego = 0;
  for (const f of fayly) {
    const { papka, id } = razobrat(f);
    const fayl = JSON.parse(fs.readFileSync(f, 'utf8'));
    fayl.ru ??= chitat(papka, id)?.ru ?? {};
    for (const [code, stroki] of Object.entries(fayl)) {
      if (code === 'ru' || code.startsWith('_')) continue;
      const svod = [];
      for (const [k, tr] of Object.entries(stroki)) {
        if (!(k in fayl.ru)) continue;
        for (const z of zamechaniya(fayl.ru[k], tr, code, slovar)) svod.push(`  ${k}: ${z.priznak} — ${z.poyasnenie}`);
      }
      vsego += svod.length;
      console.log(`${f} ${code}: ${Object.keys(stroki).length} строк, замечаний ${svod.length}`);
      for (const s of svod.slice(0, 15)) console.log(s);
      if (svod.length > 15) console.log(`  … ещё ${svod.length - 15}`);
    }
  }
  console.log(`оценка качества: замечаний ${vsego} (словарь: ${slovar.length} строк); это подсказка, ничего не остановлено`);
}
