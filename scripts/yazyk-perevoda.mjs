// Отчёт о языке переведённых дней (Р1032 мера 6): у каждого готового перевода (_gotovo в src/data/perevod/<код>/<музей>-ММ-ДД.json)
// title, h1 и description должны быть на языке адреса. Не тот язык — флаг этого языка у дня не показывается
// (estPerevod, src/lib/gotovnost-perevoda.mjs), а здесь — строка отчёта. Сборку не валит: выход всегда 0.
// Запуск: node scripts/yazyk-perevoda.mjs (идёт первым шагом npm run build); в GitHub Actions — ещё и в сводку шага.
import fs from 'node:fs';
import path from 'node:path';
import { brakYazyka } from '../src/lib/yazyk-perevoda.mjs';

const P = 'src/data/perevod';
const stroki = [];
let vsego = 0;
for (const code of fs.readdirSync(P).sort()) {
  if (!fs.statSync(path.join(P, code)).isDirectory()) continue;
  for (const f of fs.readdirSync(path.join(P, code)).filter((x) => x.endsWith('.json')).sort()) {
    const m = f.match(/^(.+)-(\d\d-\d\d)\.json$/);
    if (!m || !(code in (JSON.parse(fs.readFileSync(path.join(P, code, f), 'utf8'))._gotovo ?? {}))) continue;
    vsego++;
    const brak = brakYazyka(m[1], m[2], code);
    if (brak.length) stroki.push(`не тот язык: ${code} ${m[1]}-${m[2]} — ` + brak.map((b) => `${b.pole}: ${b.prichina}`
      + (b.tekst ? ` («${b.tekst.slice(0, 60)}»)` : '')).join('; '));
  }
}
const itog = `язык перевода: флаг скрыт у ${stroki.length} из ${vsego} готовых переводов`;
console.log([...stroki, itog].join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Язык перевода (Р1032 мера 6)\n\n${itog}\n\n`
    + (stroki.length ? '```\n' + stroki.join('\n') + '\n```\n' : ''));
}
