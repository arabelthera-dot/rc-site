// Вход облачной озвучки аудиоописания (Р909, перечень искусства п.16): из каждой карточки дня с обложкой —
// src/data/tifloopisanie/<музей>/tiflo-ММ-ДД.yaml (muzei, key, audioguide.audioSrc, transcript) для rc-rolik audiogid.yml.
// Текст — src/lib/tifloopisanie.mjs, руками файлы не правятся. Запуск: node scripts/tifloopisanie.mjs [музей/ММ-ДД …];
// --proverka — ничего не пишет, падает, если файл расходится с движком или отсутствует.
import fs from 'node:fs';
import yaml from 'js-yaml';
import { tifloTekst, tifloVhod } from '../src/lib/tifloopisanie.mjs';

// Только музей искусства (перечень искусства, Р553): другие музеи — своим нарядом.
export const MUZEI = ['iskusstvo'];
const KORNI = 'src/content/dni-shablon', VYHOD = 'src/data/tifloopisanie';
const args = process.argv.slice(2), proverka = args.includes('--proverka'), vybor = args.filter((a) => !a.startsWith('--'));
const dni = [];
for (const muzei of MUZEI) for (const f of fs.readdirSync(`${KORNI}/${muzei}`).filter((x) => /^\d\d-\d\d\.yaml$/.test(x))) {
  if (vybor.length && !vybor.includes(`${muzei}/${f.slice(0, 5)}`)) continue;
  const d = yaml.load(fs.readFileSync(`${KORNI}/${muzei}/${f}`, 'utf8'));
  if (d?.muzei && d?.key && tifloTekst(d).length >= 3) dni.push(d);
}
let plokho = 0;
for (const d of dni) {
  const put = `${VYHOD}/${d.muzei}/tiflo-${d.key}.yaml`;
  const tekst = `# Машина: node scripts/tifloopisanie.mjs — руками не править\n${yaml.dump(tifloVhod(d), { lineWidth: -1 })}`;
  if (proverka) { if (!fs.existsSync(put) || fs.readFileSync(put, 'utf8') !== tekst) { console.error(`расходится с движком: ${put}`); plokho++; } continue; }
  fs.mkdirSync(`${VYHOD}/${d.muzei}`, { recursive: true });
  fs.writeFileSync(put, tekst);
}
console.log(`tifloopisanie: ${dni.length} дней${proverka ? `, расхождений ${plokho}` : ' записано'}`);
if (plokho) process.exit(1);
