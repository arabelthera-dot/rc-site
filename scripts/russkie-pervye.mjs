// Отчёт рамки «Русские первые» (Р909 п.32): по всем дням-шаблонам музея — у кого машина доказала первенство датами, у кого нет и почему.
// Руками в дни не дописывается: строки «нет» — в итог Джарвису. Запуск: node scripts/russkie-pervye.mjs [--json]
import fs from 'node:fs';
import yaml from 'js-yaml';
import { russkiePervye } from '../src/lib/russkie-pervye.mjs';

const papka = 'src/content/dni-shablon/iskusstvo';
const stroki = fs.readdirSync(papka).filter((f) => f.endsWith('.yaml')).sort().map((f) => {
  const d = yaml.load(fs.readFileSync(`${papka}/${f}`, 'utf8'));
  return { key: d.key ?? f.replace('.yaml', ''), ...russkiePervye(d) };
});
if (process.argv.includes('--json')) console.log(JSON.stringify(stroki, null, 2));
else {
  for (const r of stroki) console.log(r.oshibka ? `${r.key}\tнет\t${r.oshibka}` : `${r.key}\tда\t${r.vyvod}`);
  console.log(`russkie-pervye: ${stroki.filter((r) => !r.oshibka).length} из ${stroki.length} дней — первенство доказано датами`);
}
