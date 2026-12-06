// Долг перевода (Р1027, 05.12.2026): карточки дней музеев с переводом, у которых перевода нет вовсе, нет какого-то языка
// из src/data/yazyki.json или русский текст карточки изменился после перевода. Прогон perevod.yml по слиянию бывает
// отменён или падает (03.12: пять отменённых и один упавший за сутки) — и день остаётся без языков, никто не узнаёт.
// Ночной прогон perevod.yml берёт этот список и переводит его тем же scripts/perevod-dnya.mjs. Языки, переведённые,
// но не прошедшие машинную проверку (нет в _gotovo), долгом не считаются: повтор того же NLLB даёт тот же перевод.
// Печатает пути карточек через пробел; --podrobno — по строке на карточку с причиной. Музеи — аргументами
// (node scripts/perevod-dolg.mjs iskusstvo), без них — все MUZEI_S_PEREVODOM.
// Как в мире — сверка желаемого и сделанного по расписанию (reconciliation loop: https://kubernetes.io/docs/concepts/architecture/controller/).
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { ustarevshie } from '../src/lib/otpechatok.mjs';
import { PAPKA_DNYA, chitat } from '../src/lib/perevod-papki.mjs';
import { perevodimyeStroki, skhemaMuzeya } from '../src/lib/perevod-polya.mjs';
import { MUZEI_S_PEREVODOM } from '../src/lib/yazyki.mjs';

const DIR = 'src/content/dni-shablon';
const KODY = JSON.parse(fs.readFileSync('src/data/yazyki.json', 'utf8')).yazyki.map((y) => y.code).filter((c) => c !== 'ru');
const KIR = /[а-яё]/i;

export async function dolg(muzei_ = MUZEI_S_PEREVODOM) {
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
      }
      if (prichina) out.push({ kart, prichina });
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const muzei = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const spisok = await dolg(muzei.length ? muzei : undefined);
  if (process.argv.includes('--podrobno')) for (const x of spisok) console.log(`${x.kart} — ${x.prichina}`);
  else console.log(spisok.map((x) => x.kart).join(' '));
}
