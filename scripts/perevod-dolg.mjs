// Долг перевода (Р1027, 05.12.2026): карточки дней музеев с переводом, у которых перевода нет вовсе, нет какого-то языка
// из src/data/yazyki.json или русский текст карточки изменился после перевода. Прогон perevod.yml по слиянию бывает
// отменён или падает (03.12: пять отменённых и один упавший за сутки) — и день остаётся без языков, никто не узнаёт.
// Ночной прогон perevod.yml берёт этот список и переводит его тем же scripts/perevod-dnya.mjs. Языки, переведённые,
// но не прошедшие машинную проверку (нет в _gotovo), долгом не считались: повтор того же NLLB даёт тот же перевод (кроме кириллицы — ниже).
// Печатает пути карточек через пробел; --podrobno — по строке на карточку с причиной. Музеи — аргументами
// (node scripts/perevod-dolg.mjs iskusstvo), без них — все MUZEI_PEREVODA.
// О2 (Р1003, 06.12.2026): ночь брала только искусство — изобретения 01-01, 01-04…01-31 не переведены ни на один язык
// (23 страницы из 1209). Теперь ночь берёт все музеи с переводом; список — сначала дни без страницы на языке, внутри — по дате
// (январь раньше февраля, музеи вперемешку),
// --do=N — только первые N тяжёлых карточек и до 20 лёгких (прогон перевода укладывается в срок задания), --krome="izobreteniya-01-05 …" — дни,
// чей перевод уже ждёт в открытой заявке avto/perevod-…, не берутся второй раз.
// О2 (Р1115, 07.12.2026): язык без _gotovo из-за имён кириллицей, переведённый до латиницы (src/lib/latinica.mjs, #2261),
// — долг «имена кириллицей»: прогон perevod-dnya.mjs сам пишет их латиницей; иск. 01-07 и изобр. 01-01 стояли на 19 и 17 языках из 39.
// Как в мире — сверка желаемого и сделанного по расписанию (reconciliation loop: https://kubernetes.io/docs/concepts/architecture/controller/).
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { ustarevshie } from '../src/lib/otpechatok.mjs';
import { PAPKA_DNYA, chitat } from '../src/lib/perevod-papki.mjs';
import { latinizirovat, ostatki, RUSSKIE } from '../src/lib/latinica.mjs';
import { doslovnye, kuski, perevodimyeStroki, skhemaMuzeya } from '../src/lib/perevod-polya.mjs';
import { podskazki, slovar } from '../src/lib/perevod-pamyat.mjs';
import { MUZEI_PEREVODA, MUZEI_PUNKTA4, MUZEI_S_PEREVODOM } from '../src/lib/yazyki.mjs';

const DIR = 'src/content/dni-shablon';
const KODY = JSON.parse(fs.readFileSync('src/data/yazyki.json', 'utf8')).yazyki.map((y) => y.code).filter((c) => c !== 'ru');
const KIR = /[а-яё]/i;

// языки, не готовые только из-за имени кириллицей, которое латиница исправит (без устаревших строк — их берёт «перевод устарел»)
const kirillicaImen = (fayl, ne) => KODY.filter((c) => !(c in RUSSKIE) && !fayl._gotovo?.[c]
  && Object.entries(fayl[c] ?? {}).some(([k, t]) => k in fayl.ru && latinizirovat(t, doslovnye(fayl.ru[k], k, ne), fayl.ru[k]) !== t));

// О2, пункт 4 учёта (07.12.2026): язык без _gotovo, в переводе которого вне дословных кусков осталась русская речь,
// — долг «кириллица в переводе»: прогон perevod-dnya.mjs переводит остаток оборотом (src/lib/latinica.mjs ostatki).
// Раньше такие языки долгом не считались — 194 страницы января с файлом перевода отвечали 404.
const kirillicaOstalas = (fayl, ne) => KODY.filter((c) => !fayl._gotovo?.[c]
  && Object.entries(fayl[c] ?? {}).some(([k, t]) => k in fayl.ru && ostatki(t, doslovnye(fayl.ru[k], k, ne), c, () => '') !== t));

// О2, пункт 4 учёта (09.12.2026): язык без _gotovo, у которого не на месте термин словаря (src/data/slovar/), — долг
// «термины словаря»: perevod-dnya.mjs снимает готовность за пустые строки, кириллицу и термины (pomehi), а долг знал только
// первые две — у дня со всеми языками такой язык не брался больше никогда (в main 28 языков дней Изобретений 01-21…01-30
// без страницы; прогон дня строку без термина переводит заново). Ничего не перевёл — цепочка стоит до расписания (perevod.yml).
const SLOVA = slovar();
const perevodimoe = (t, ne) => kuski(t, ne).filter((c) => c.p).map((c) => c.t).join('\n');
const terminyNeNaMeste = (fayl, ne) => KODY.filter((c) => !fayl._gotovo?.[c] && Object.keys(fayl[c] ?? {}).length
  && Object.entries(fayl[c]).some(([k, t]) => k in fayl.ru && podskazki(SLOVA, perevodimoe(fayl.ru[k], ne), t, c).length));

export async function dolg(muzei_ = MUZEI_PEREVODA) {
  const out = [];
  for (const muzei of muzei_.filter((m) => fs.existsSync(path.join(DIR, m)))) {
    const skhema = await skhemaMuzeya(muzei);
    for (const f of fs.readdirSync(path.join(DIR, muzei)).filter((x) => /^\d\d-\d\d\.yaml$/.test(x)).sort()) {
      const kart = path.join(DIR, muzei, f);
      const d = YAML.parse(fs.readFileSync(kart, 'utf8'));
      if (d.adres !== 'den') continue; // переводная страница строится только у дня на основном адресе
      const fayl = chitat(PAPKA_DNYA, `${muzei}-${f.slice(0, 5)}`);
      let prichina = null;
      if (!fayl) prichina = 'перевода нет';
      else {
        const ru = skhema ? perevodimyeStroki(d, skhema) : null;
        const net = KODY.filter((c) => !Object.keys(fayl[c] ?? {}).length);
        if (net.length) prichina = `нет языков: ${net.join(', ')}`;
        else if (ru && Object.entries(ru).some(([k, t]) => KIR.test(t) && fayl.ru?.[k] !== t)) prichina = 'текст карточки изменился';
        else if (ustarevshie(fayl).some((u) => u.prichina !== 'net-ru')) prichina = 'перевод устарел';
        else if (kirillicaImen(fayl, [].concat(d.ne_perevodit ?? [])).length) prichina = `имена кириллицей: ${kirillicaImen(fayl, [].concat(d.ne_perevodit ?? [])).join(', ')}`;
        else if (kirillicaOstalas(fayl, [].concat(d.ne_perevodit ?? [])).length) prichina = `кириллица в переводе: ${kirillicaOstalas(fayl, [].concat(d.ne_perevodit ?? [])).join(', ')}`;
        else if (terminyNeNaMeste(fayl, [].concat(d.ne_perevodit ?? [])).length) prichina = `термины словаря: ${terminyNeNaMeste(fayl, [].concat(d.ne_perevodit ?? [])).join(', ')}`;
      }
      if (prichina) out.push({ kart, prichina });
    }
  }
  // сначала дни без страницы на языке (перевода нет, нет языков, имена или прочая кириллица в переводе, термины словаря), потом дни музеев,
  // чьи страницы на языках ещё не строятся (MUZEI_PEREVODA без MUZEI_S_PEREVODOM — перевод впрок), потом устаревшие — устаревший перевод страницу не прячет
  const rang = (x) => (!MUZEI_S_PEREVODOM.includes(x.kart.split('/').at(-2)) ? 1
    : x.prichina === 'перевода нет' || /^(нет языков|имена кириллицей|кириллица в переводе|термины словаря)/.test(x.prichina) ? 0 : 2);
  // месяц — раньше ранга: работа идёт по январю (пункт 4 учёта — январь на 40 языках), февраль не обгоняет январский долг
  const mesyac = (x) => path.basename(x.kart).slice(0, 2);
  // музеи пункта 4 — раньше прочих (08.12.2026): цепочка берёт 2 тяжёлые карточки за прогон ~80 мин, а 10 из 52 январских дней
  // без страницы на языке были искусства — его дни переделываются по образцу (Р1077), перевод устаревал, счёт пункта 4 ждал ~7 ч.
  // Как в мире — очередь с приоритетом по классу задания: https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/
  const ochered = (x) => (MUZEI_PUNKTA4.includes(x.kart.split('/').at(-2)) ? 0 : 1);
  return out.sort((a, b) => mesyac(a).localeCompare(mesyac(b)) || rang(a) - rang(b) || ochered(a) - ochered(b)
    || path.basename(a.kart).localeCompare(path.basename(b.kart)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const muzei = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const opc = (imya) => process.argv.find((a) => a.startsWith(`--${imya}=`))?.slice(imya.length + 3);
  const krome = new Set((opc('krome') ?? '').split(/\s+/).filter(Boolean));
  const vse = (await dolg(muzei.length ? muzei : undefined))
    .filter((x) => !krome.has(`${x.kart.split('/').at(-2)}-${path.basename(x.kart, '.yaml')}`));
  // --do=N — N тяжёлых карточек (перевода нет, нет языков, текст изменился, устарел); лёгкие — имена и прочая кириллица в
  // переводе, в NLLB идут только обороты, группа языков тратит на них минуты — едут в том же прогоне, но не больше LEGKIH.
  // Раньше лёгкие шли в счёт N: 13 таких карточек января стояли в начале очереди и брали 7 прогонов цепочки по ~20 мин,
  // дни без перевода ждали (07.12, пункт 4 учёта). Как в мире — упаковка по весу, а не по штукам: Kubernetes scheduler
  // оценивает узел по запрошенным ресурсам пода, а не по числу подов (https://kubernetes.io/docs/concepts/scheduling-eviction/resource-bin-packing/).
  const LEGKIH = 20;
  const legkaya = (x) => /^(имена кириллицей|кириллица в переводе)/.test(x.prichina);
  const spisok = !opc('do') ? vse : (() => {
    let tyazh = 0, legk = 0;
    return vse.filter((x) => (legkaya(x) ? legk++ < LEGKIH : tyazh++ < Number(opc('do'))));
  })();
  if (process.argv.includes('--podrobno')) for (const x of spisok) console.log(`${x.kart} — ${x.prichina}`);
  else console.log(spisok.map((x) => x.kart).join(' '));
}
