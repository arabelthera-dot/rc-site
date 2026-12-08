// r1146 (п.35): на странице дня на другом языке подписи шаблона — не русские. Прежде «Следующий день», «Предыдущий
// месяц», «занято … из …», «Открыть →» и русские названия соседних дней шли кириллицей на de/zh-Hans/ar.
// Машина берёт каждый день с переводом (src/data/perevod/<код>/<музей>-<ММ-ДД>.json, _gotovo) и собирает то, что
// шаблон рисует из словаря: пункты «Куда дальше» и стрелки (src/lib/sosedi-dnya.mjs navDnya) и календарь месяца
// (src/lib/kalendar-mesyac.mjs). Кириллица в них — ::error и код выхода 1. Языки с кириллицей (uk, be, sr…) не проверяются.
// Запуск: node scripts/kirillica-yazyka.mjs (в npm run build).
// Как в мире: проверка «непереведённых строк» в собранном интерфейсе — i18next-parser и eslint-plugin-i18next
// (https://github.com/edvardchen/eslint-plugin-i18next), Astro — страница на язык (https://docs.astro.build/en/guides/internationalization/).
import { kartochki } from '../src/lib/dni-shablon.mjs';
import { navDnya, sosediNaYazyke } from '../src/lib/sosedi-dnya.mjs';
import { kalendarMesyac } from '../src/lib/kalendar-mesyac.mjs';
import { PAPKA_DNYA, chitat } from '../src/lib/perevod-papki.mjs';

const KIRILLICA = /[Ѐ-ӿ]/;
const SVOI = new Set(['ru', 'uk', 'kk']); // языки сайта, пишущие кириллицей
let dney = 0, oshibok = 0;
const plohoe = (txt) => (String(txt).replace(/<[^>]+>/g, ' ').match(/[^\s<>"]*[Ѐ-ӿ][^<>"]*/) ?? [''])[0].trim();
for (const k of kartochki().filter((c) => c.adres === 'den')) {
  const f = chitat(PAPKA_DNYA, `${k.muzei}-${k.key}`);
  for (const code of Object.keys(f?._gotovo ?? {}).filter((c) => f[c] && !SVOI.has(c))) {
    dney++;
    const { prev, next } = sosediNaYazyke(k.muzei, k.key, code);
    const d = navDnya(structuredClone(k), prev, next, '/', code);
    const sosed = new RegExp(`/${code}/muzei/${k.muzei}/den/\\d\\d-\\d\\d/$`);
    const chasti = [...(d.kuda ?? []).filter((e) => sosed.test(e.href ?? '')).map((e) => `${e.lbl} ${e.title}`),
      d.chrome?.prev?.title, d.chrome?.next?.title];
    if (k.muzei === 'iskusstvo') chasti.push(kalendarMesyac(k.muzei, k.key, '/', (x, h) => h, code));
    for (const t of chasti.filter(Boolean)) {
      const s = plohoe(t);
      if (s) { oshibok++; console.log(`::error::${code}/muzei/${k.muzei}/den/${k.key}: кириллица в подписи шаблона — «${s.slice(0, 60)}»`); }
    }
  }
}
console.log(`kirillica-yazyka: языковых дней ${dney}, находок ${oshibok}`);
if (oshibok) process.exit(1);
