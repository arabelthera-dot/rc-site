// Тесты служебных машин — только при правке своих файлов (разбор заплаток 09.12.2026, Часть B пп.9, 11–21, 26, 28, 54;
// Р1160). Прежде 13 юнит-тестов шли в каждой заявке, а самопробы --proba и тесты языков — в каждой сборке, в том числе
// на выкладке; правили же их машины раз в неделю. Теперь тест идёт, если заявка тронула его самого, файл, который он
// подключает (./ и ../ до неподвижной точки), или путь из «svoi». Ручной запуск, правка этого файла или proverka.yml — все.
// Как в мире — запуск только задетых тестов: https://nx.dev/ci/features/affected, https://github.com/dorny/paths-filter.
// Запуск: BAZA=origin/main node scripts/testy-po-putyam.mjs (без BAZA — все). Откат — вернуть шаги в proverka.yml.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// [команда, файл теста, свои пути сверх импортов]
const TESTY = [
  ['node --test', 'tests/sverka/porog-povtorov.test.mjs', ['tests/sverka/']],
  ['node', 'tests/proverki-kachestva.mjs', ['src/content/', 'src/data/spravochniki/']],
  ['node --test', 'tests/vyhod/skryt.test.mjs', []],
  ['node --test', 'tests/tablicy/propuski.test.mjs', ['data/tablicy/', 'src/data/museums.json']],
  ['node --test', 'tests/katalog/perechni-muzeev.test.mjs', ['src/', 'scripts/', '.github/workflows/', 'tests/katalog/']],
  ['node --test', 'scripts/okno-otvet.test.mjs', ['.github/workflows/okno-otvet.yml']],
  ['node --test', 'scripts/storozh/okno.test.mjs', []],
  ['node --test', 'tests/shablon/fiktivnyy-muzey.test.mjs', ['src/layouts/DenObshchiy.astro', 'src/components/den/', 'src/lib/shablon-dnya.mjs', 'src/lib/dni-shablon.mjs', 'src/lib/dni-iskusstvo.mjs', 'src/lib/den-obshchee.mjs', 'src/integrations/full-pages.mjs', 'src/lib/sitebar.mjs', 'src/pages/muzei/[slug]/den/']],
  ['node --test', 'tests/zabor/zabor.test.mjs', ['scripts/server/']],
  ['node --test', 'tests/gh-povtor/gh-povtor.test.mjs', ['scripts/gh-povtor.sh']],
  ['node --test', 'scripts/chasy/chasy.test.mjs', ['.github/workflows/']],
  ['node --test', 'scripts/perevod-potolok.test.mjs', ['.github/workflows/perevod.yml']],
  ['node --test', 'scripts/perevod-gruppy.test.mjs', ['src/content/dni-shablon/izobreteniya/01-22.yaml', 'src/content/dni-shablon/ne-sdayutsya/01-22.yaml']],
  ['node --test', 'scripts/perevod-polya.test.mjs', []],
  ['node --test', 'scripts/svoy-den.test.mjs', []],
  ['node --test', 'scripts/vykladka-starye.test.mjs', []],
  // Прежде в npm run build (п.26): языки страниц и переводов.
  ['node', 'tests/podlinnik-yazyk.mjs', ['src/data/stroki/']],
  ['node', 'tests/poisk-yazyki.mjs', ['src/integrations/']],
  ['node', 'scripts/yazyk-perevoda.mjs', ['src/data/perevod/']],
  ['node', 'scripts/kirillica-yazyka.mjs', ['src/data/perevod/', 'src/data/stroki/']],
  // Прежде в npm run build (п.28): самопробы проверок сборки; сами проверки --dist остаются в сборке.
  ['node', 'scripts/reestr-rolikov.mjs --proba', []],
  ['node', 'scripts/canonical-domen.mjs --proba', []],
  ['node', 'scripts/media-base.mjs --proba', []],
  ['node', 'scripts/podkast.mjs --proba', []],
  // Прежде не звал никто (п.54): живые и зелёные на 09.12.2026.
  ['node --test', 'scripts/domeny-otpechatki.test.mjs', []],
  ['node --test', 'scripts/latinica.test.mjs', []],
  ['node --test', 'scripts/lupa.test.mjs', []],
  ['node --test', 'scripts/oshibka-shaga.test.mjs', []],
  ['node --test', 'scripts/podderzhka.test.mjs', []],
  ['node --test', 'scripts/sosedi-polnye.test.mjs', []],
  ['node --test', 'scripts/zakon.test.mjs', []],
  ['node', 'tests/istoriya.mjs', []],
  ['node', 'tests/russkie-pervye.mjs', []],
  ['node', 'tests/stupen-dnya.mjs', []],
  ['node', 'tests/yazyk-perevoda.mjs', []],
  ['node', 'tests/zapas-kartochek.mjs', []],
  ['node --test', 'tests/kursy/kursy.test.mjs', []],
  ['node --test', 'tests/skhema/utverzhdeno.test.mjs', []],
  ['python3', 'scripts/kanaly/post.test.py', ['scripts/kanaly/']],
];
const VSE = ['.github/workflows/proverka.yml', 'scripts/testy-po-putyam.mjs'];

function zavisimosti(fayl) {
  const est = new Set([fayl]);
  const ochered = [fayl];
  while (ochered.length) {
    const f = ochered.pop();
    if (!/\.(mjs|cjs|js)$/.test(f) || !fs.existsSync(f)) continue;
    const tekst = fs.readFileSync(f, 'utf8');
    const re = /(?:from\s*|import\s*\(?\s*|new URL\(\s*)['"](\.\.?\/[^'"]+)['"]/g;
    for (const m of tekst.matchAll(re)) {
      const p = path.relative('.', path.resolve(path.dirname(f), m[1]));
      if (!est.has(p)) { est.add(p); ochered.push(p); }
    }
  }
  return est;
}

let izmeneny = null;
if (process.env.BAZA) {
  izmeneny = execFileSync('git', ['diff', '--name-only', `${process.env.BAZA}...HEAD`], { encoding: 'utf8' })
    .split('\n').filter(Boolean);
  if (izmeneny.some((f) => VSE.includes(f))) izmeneny = null;
}

let krasnyh = 0;
let zapushcheno = 0;
for (const [komanda, fayl, svoi] of TESTY) {
  const [put, ...dop] = fayl.split(' ');
  if (!fs.existsSync(put)) continue;
  if (izmeneny) {
    const dep = zavisimosti(put);
    const zadet = izmeneny.some((f) => dep.has(f) || svoi.some((s) => f === s || (s.endsWith('/') && f.startsWith(s))));
    if (!zadet) continue;
  }
  const [bin, ...args] = komanda.split(' ');
  zapushcheno++;
  console.log(`::group::${komanda} ${fayl}`);
  try {
    execFileSync(bin, [...args, put, ...dop], { stdio: 'inherit' });
  } catch {
    krasnyh++;
    console.log(`::error title=testy-po-putyam::${fayl} — красный`);
  }
  console.log('::endgroup::');
}
console.log(`Тестов по путям: запущено ${zapushcheno} из ${TESTY.length}, красных ${krasnyh}${izmeneny ? '' : ' (все — ручной запуск или правка списка)'}`);
process.exit(krasnyh ? 1 : 0);
