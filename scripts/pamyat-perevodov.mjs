// Память переводов и словарь терминов — ручной инструмент (Р968 п.5). В CI не стоит (Р627), выход всегда 0.
//   node scripts/pamyat-perevodov.mjs --zapolnit          — собрать память предложений заново из всех принятых переводов
//                                                          (src/data/perevod/<код>/*.json, язык в _gotovo, отпечаток свежий)
//   node scripts/pamyat-perevodov.mjs --tmx de [файл.tmx]  — выгрузить память языка в TMX 1.4b (для любого переводческого инструмента)
//   node scripts/pamyat-perevodov.mjs --proverit <файл перевода>… — сколько терминов словаря на месте, сколько предложений уже в памяти
// Память — src/lib/pamyat-segmentov.mjs, словарь — src/data/slovar/ (src/lib/perevod-pamyat.mjs).
// Как в мире: https://docs.weblate.org/en/latest/user/translating.html#translation-memory ; формат TMX 1.4b (GALA) — ссылка в docs/perevod-standart.md.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { slovar, podskazki } from '../src/lib/perevod-pamyat.mjs';
import { PAPKA_DNYA, chitat, vseId } from '../src/lib/perevod-papki.mjs';
import { kuski } from '../src/lib/perevod-polya.mjs';
import { PAPKA_PAMYATI, chitatPamyat, zapisatPamyat, dobavit, norm, predlozheniyaRu } from '../src/lib/pamyat-segmentov.mjs';

const KODY = JSON.parse(fs.readFileSync('src/data/yazyki.json', 'utf8')).yazyki.map((y) => y.code).filter((c) => c !== 'ru');
const [rezhim, ...arg] = process.argv.slice(2);
// ne_perevodit дня — из карточки src/content/dni-shablon/<музей>/ММ-ДД.yaml (id файла перевода — <музей>-ММ-ДД)
const neDnya = (id) => {
  const m = id.match(/^(.+)-(\d\d-\d\d)$/);
  const f = m && `src/content/dni-shablon/${m[1]}/${m[2]}.yaml`;
  return f && fs.existsSync(f) ? [].concat(YAML.parse(fs.readFileSync(f, 'utf8')).ne_perevodit ?? []) : [];
};
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

if (rezhim === '--zapolnit') {
  const slova = slovar();
  const mapy = Object.fromEntries(KODY.map((c) => [c, new Map()]));
  for (const id of vseId(PAPKA_DNYA)) {
    const n = dobavit(mapy, chitat(PAPKA_DNYA, id), KODY, { ne: neDnya(id), slova, iz: id });
    console.log(`${id}: предложений ${n}`);
  }
  fs.rmSync(PAPKA_PAMYATI, { recursive: true, force: true });
  zapisatPamyat(mapy);
  const est = Object.entries(mapy).filter(([, m]) => m.size);
  console.log(`память: языков ${est.length}, предложений всего ${est.reduce((n, [, m]) => n + m.size, 0)}`);
  for (const [c, m] of est) console.log(`  ${c}: ${m.size}`);
} else if (rezhim === '--tmx') {
  const [code, kuda] = arg;
  const m = chitatPamyat([code])[code];
  const tu = [...m.entries()].map(([ru, z]) => `  <tu tuid="${xml(z.iz)}"><tuv xml:lang="ru"><seg>${xml(ru)}</seg></tuv><tuv xml:lang="${code}"><seg>${xml(z.t)}</seg></tuv></tu>`);
  const tmx = `<?xml version="1.0" encoding="UTF-8"?>\n<tmx version="1.4">\n <header creationtool="rc-site pamyat-perevodov" creationtoolversion="1" segtype="sentence" o-tmf="json" adminlang="ru" srclang="ru" datatype="plaintext"/>\n <body>\n${tu.join('\n')}\n </body>\n</tmx>\n`;
  if (kuda) { fs.writeFileSync(kuda, tmx); console.log(`${kuda}: единиц ${tu.length}`); } else process.stdout.write(tmx);
} else if (rezhim === '--proverit') {
  const slova = slovar();
  for (const f of arg) {
    const z = JSON.parse(fs.readFileSync(f, 'utf8'));
    const id = path.basename(f, '.json');
    const ru = z.ru ?? chitat(PAPKA_DNYA, id)?.ru ?? {};
    const ne = neDnya(id);
    for (const c of Object.keys(z).filter((c) => KODY.includes(c))) {
      const m = chitatPamyat([c])[c];
      let terminov = 0, net = 0, vsego = 0, vPamyati = 0;
      for (const [k, r] of Object.entries(ru)) {
        const tekst = kuski(r, ne).filter((x) => x.p).map((x) => x.t);
        for (const x of tekst) for (const p of predlozheniyaRu(x).filter((y, i) => i % 2 === 0)) { vsego++; if (m.has(norm(p))) vPamyati++; }
        const vse = slova.filter((s) => s[c] && tekst.some((x) => s.ru.test(x))).length;
        const propali = podskazki(slova, tekst.join('\n'), z[c][k] ?? '', c);
        terminov += vse; net += propali.length;
        if (propali.length) console.log(`  нет термина: ${c} ${k} — «${propali.join('», «')}»`);
      }
      console.log(`${f} ${c}: терминов словаря ${terminov}, на месте ${terminov - net}; предложений ${vsego}, уже в памяти ${vPamyati}`);
    }
  }
} else {
  console.log('node scripts/pamyat-perevodov.mjs --zapolnit | --tmx <код> [файл] | --proverit <файл перевода>…');
}
