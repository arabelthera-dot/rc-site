// Группы языков перевода (О2 п.4, 09.12.2026): языки резались подряд по src/data/yazyki.json, а долг января копился в хвосте —
// на 09.12 из 62 карточек долга у kk не было 26, у ro, my, am — по 24, у fr, de, pt, hi — по 3, у id, ja, ko, vi — по 1.
// Группа kk,my,am,ro переводила 4 карточки за срок запаса 180 мин (прогон 48175665947, задание 147865814665), группы
// с готовыми языками кончали раньше и стояли, прогон ждал хвост. Теперь у догона вес языка — сколько карточек FAYLY ему
// переводить целиком (карточки нет или языка в ней нет — 1, прочая правка — обороты, 0,1), и языки раздаются по группам
// змейкой от тяжёлых к лёгким: в каждой группе поровну долга, все кончают разом. Число групп и их размер — прежние.
// Как в мире — раздача работы узлам CI по весу, а не по счёту: CircleCI split by timings
// (https://circleci.com/docs/guides/optimize/parallelism-faster-jobs/) и Knapsack Pro (https://docs.knapsackpro.com/overview/).
// Запуск (шаг plan в perevod.yml): GRUPPA=4 SVOI_N=1 DOLG=true FAYLY="…" node scripts/perevod-gruppy.mjs
// → две строки gruppy=[…] и svoi=[…] для $GITHUB_OUTPUT; svoi — последние SVOI_N групп, в gruppy они первыми (как раньше).
// Не догон — порядок yazyki.json, как раньше. Откат — вернуть в perevod.yml прежние node -e вместо вызова.
// Сила своей группы (О2 п.4, 09.12.2026): поровну долга — поровну времени только при равных машинах. Свой сервер (8 ядер,
// пачка 1024) переводит строку за 0,57 с (ha+ps+km — 948 строк за 545 с), облако (4 ядра, пачка 256) — за 1,6–2,5 с
// (en — 220 строк за 558 с, nl — 214 за 470 с, sw — 211 за 348 с), прогон 48211877888: своя группа ha,ps,km кончила
// за 43 мин и стояла, облачные шли по 3,5 ч. Теперь у догона своей группе долга в RC_PEREVOD_SVOI_SILA раз больше
// (по умолчанию 3, замер — 3,9): языки по убыванию веса уходят туда, где (нагрузка + вес) / сила меньше — жадная раскладка
// «сначала длинные» по машинам разной скорости (Graham, https://doi.org/10.1137/0117039; так Knapsack Pro раздаёт тесты
// по замеренному времени узлов). Облачных групп столько же, языков в них меньше. SILA=1 — змейка, как было.
// Вес по строкам (О2 п.4, 09.12.2026): язык, который в карточке есть, весил 0,1 — а прогон дня переводит заново и строки
// без термина словаря (nado в scripts/perevod-dnya.mjs). Словарь пополнен 08.12 (#2459, #2464) после перевода 07.12 —
// у изобр. 01-28 en, es, fr, de… без термина 84 строки из 281, у 01-21…01-30 таких языков 28; они весили как готовые
// и копились в одной группе. Теперь вес такого языка — доля строк карточки на перевод заново (не меньше 0,1, как было).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import YAML from 'yaml';
import { ustarevshie } from '../src/lib/otpechatok.mjs';
import { PAPKA_DNYA, chitat } from '../src/lib/perevod-papki.mjs';
import { kuski } from '../src/lib/perevod-polya.mjs';
import { podskazki, slovar } from '../src/lib/perevod-pamyat.mjs';

// ves: { код: вес } — языки по убыванию веса (при равном — порядок kody) змейкой в ceil(n/razmer) групп
// sila: [сила группы] длиной ceil(n/razmer) — не все 1 → жадная раскладка по силе (см. выше), иначе змейка
export function razlozhit(kody, razmer, ves = null, sila = null) {
  const n = Math.ceil(kody.length / razmer);
  if (!ves) return Array.from({ length: n }, (_, i) => kody.slice(i * razmer, (i + 1) * razmer));
  const po = kody.map((c, i) => [c, i]).sort((a, b) => (ves[b[0]] ?? 0) - (ves[a[0]] ?? 0) || a[1] - b[1]).map(([c]) => c);
  const g = Array.from({ length: n }, () => []);
  if (sila && sila.some((s) => s !== 1)) {
    const nagr = new Array(n).fill(0);
    for (const c of po) {
      const w = ves[c] ?? 0;
      let j = 0;
      for (let i = 1; i < n; i++) if ((nagr[i] + w) / sila[i] < (nagr[j] + w) / sila[j] - 1e-9) j = i;
      g[j].push(c); nagr[j] += w;
    }
    return g.filter((x) => x.length);
  }
  po.forEach((c, i) => { const krug = Math.floor(i / n), j = i % n; g[krug % 2 ? n - 1 - j : j].push(c); });
  return g.filter((x) => x.length);
}

// строки карточки, которые прогон дня переведёт заново (как nado в scripts/perevod-dnya.mjs, без кириллицы — её чинят обороты)
const perevodimoe = (t, ne) => kuski(t, ne).filter((c) => c.p).map((c) => c.t).join('\n');
export function zanovo(fayl, c, slova, ne = []) {
  const staroe = new Set(ustarevshie(fayl).map((u) => `${u.code} ${u.kluch}`));
  return Object.keys(fayl.ru ?? {}).filter((k) => !(k in (fayl[c] ?? {})) || staroe.has(`${c} ${k}`)
    || (slova.length > 0 && podskazki(slova, perevodimoe(fayl.ru[k], ne), fayl[c][k], c).length > 0)).length;
}

// вес языка по карточкам FAYLY (src/content/dni-shablon/<музей>/ММ-ДД.yaml)
export function vesa(kody, fayly, chitatFayl = (id) => chitat(PAPKA_DNYA, id), slova = null) {
  const ves = Object.fromEntries(kody.map((c) => [c, 0]));
  for (const kart of fayly) {
    const fayl = chitatFayl(`${kart.split('/').at(-2)}-${path.basename(kart, '.yaml')}`);
    const ne = fs.existsSync(kart) ? [].concat(YAML.parse(fs.readFileSync(kart, 'utf8'))?.ne_perevodit ?? []) : [];
    const vsego = Object.keys(fayl?.ru ?? {}).length;
    for (const c of kody) {
      if (!fayl || !Object.keys(fayl[c] ?? {}).length) { ves[c] += 1; continue; }
      const n = vsego ? zanovo(fayl, c, slova ??= slovar(), ne) : 0;
      ves[c] += Math.max(0.1, vsego ? n / vsego : 0);
    }
  }
  return ves;
}

export function gruppy({ kody, razmer, svoiN, dolg, fayly, chitatFayl, svoiSila = 1 }) {
  const vsego = Math.ceil(kody.length / razmer), k = Math.min(vsego, Math.max(0, svoiN));
  const sila = Array.from({ length: vsego }, (_, i) => (i >= vsego - k ? Math.max(1, svoiSila) : 1));
  const g = razlozhit(kody, razmer, dolg && fayly.length ? vesa(kody, fayly, chitatFayl) : null, sila).map((x) => x.join(','));
  const n = Math.min(g.length, Math.max(0, svoiN));
  return { gruppy: n ? g.slice(-n).concat(g.slice(0, -n)) : g, svoi: n ? g.slice(-n) : [] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const kody = JSON.parse(fs.readFileSync('src/data/yazyki.json', 'utf8')).yazyki.map((y) => y.code).filter((c) => c !== 'ru');
  const r = gruppy({
    kody,
    razmer: Math.max(1, parseInt(process.env.GRUPPA, 10) || 4),
    svoiN: parseInt(process.env.SVOI_N, 10) || 0,
    dolg: process.env.DOLG === 'true',
    fayly: (process.env.FAYLY ?? '').split(/\s+/).filter(Boolean),
    svoiSila: parseFloat(process.env.SVOI_SILA) || 1,
  });
  console.log(`gruppy=${JSON.stringify(r.gruppy)}`);
  console.log(`svoi=${JSON.stringify(r.svoi)}`);
}
