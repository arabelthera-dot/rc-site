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
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PAPKA_DNYA, chitat } from '../src/lib/perevod-papki.mjs';

// ves: { код: вес } — языки по убыванию веса (при равном — порядок kody) змейкой в ceil(n/razmer) групп
export function razlozhit(kody, razmer, ves = null) {
  const n = Math.ceil(kody.length / razmer);
  if (!ves) return Array.from({ length: n }, (_, i) => kody.slice(i * razmer, (i + 1) * razmer));
  const po = kody.map((c, i) => [c, i]).sort((a, b) => (ves[b[0]] ?? 0) - (ves[a[0]] ?? 0) || a[1] - b[1]).map(([c]) => c);
  const g = Array.from({ length: n }, () => []);
  po.forEach((c, i) => { const krug = Math.floor(i / n), j = i % n; g[krug % 2 ? n - 1 - j : j].push(c); });
  return g.filter((x) => x.length);
}

// вес языка по карточкам FAYLY (src/content/dni-shablon/<музей>/ММ-ДД.yaml)
export function vesa(kody, fayly, chitatFayl = (id) => chitat(PAPKA_DNYA, id)) {
  const ves = Object.fromEntries(kody.map((c) => [c, 0]));
  for (const kart of fayly) {
    const fayl = chitatFayl(`${kart.split('/').at(-2)}-${path.basename(kart, '.yaml')}`);
    for (const c of kody) ves[c] += !fayl || !Object.keys(fayl[c] ?? {}).length ? 1 : 0.1;
  }
  return ves;
}

export function gruppy({ kody, razmer, svoiN, dolg, fayly, chitatFayl }) {
  const g = razlozhit(kody, razmer, dolg && fayly.length ? vesa(kody, fayly, chitatFayl) : null).map((x) => x.join(','));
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
  });
  console.log(`gruppy=${JSON.stringify(r.gruppy)}`);
  console.log(`svoi=${JSON.stringify(r.svoi)}`);
}
