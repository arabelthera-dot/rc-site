// Р975 п.2: машинный перевод строк страницы «Такой страницы нет» (src/lib/stranica-404.mjs) — тем же NLLB-200,
// что у дней (scripts/perevod-nllb.py, Р603, Р885). Готовые строки (тот же русский исходник в файле) не трогаются,
// остальные переводятся, лишние ключи уходят. Пишет src/data/stranica-404/<код>.json.
// Запуск: node scripts/stranica-404.mjs [код,код] — без аргумента все языки сайта, кроме русского.
// Как в мире: 404 на каждый язык — Hugo (https://gohugo.io/templates/404/); машинный перевод с пометкой — Weblate
// (https://docs.weblate.org/en/latest/admin/machine.html).
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { yazyki, poUmolchaniyu } from '../src/lib/yazyki.mjs';
import { PAPKA, OBOLOCHKA, chitatFayl } from '../src/lib/stranica-404.mjs';

const kodPerevodchika = (code) => code.split('-')[0];
const tolko = process.argv[2]?.split(',');
const kody = yazyki.map((y) => y.code).filter((c) => c !== poUmolchaniyu && (!tolko || tolko.includes(c)));

const zadachi = kody.map((code) => {
  const est = chitatFayl(code);
  return { code, kluchi: Object.keys(OBOLOCHKA).filter((k) => est[k]?.[0] !== OBOLOCHKA[k]) };
});
const vPerevodchik = zadachi.filter((z) => z.kluchi.length)
  .map((z) => ({ code: kodPerevodchika(z.code), teksty: z.kluchi.map((k) => OBOLOCHKA[k]) }));
const gotovo = vPerevodchik.length
  ? JSON.parse(execFileSync('python3', ['scripts/perevod-nllb.py'], { input: JSON.stringify({ zadachi: vPerevodchik }), maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'] }).toString())
  : {};

fs.mkdirSync(PAPKA, { recursive: true });
for (const { code, kluchi } of zadachi) {
  const est = chitatFayl(code);
  const novye = gotovo[kodPerevodchika(code)] ?? [];
  const stroki = {};
  for (const k of Object.keys(OBOLOCHKA).sort()) {
    const i = kluchi.indexOf(k);
    stroki[k] = i < 0 ? est[k] : [OBOLOCHKA[k], novye[i]];
  }
  fs.writeFileSync(`${PAPKA}/${code}.json`, JSON.stringify({
    _: 'Машинный перевод NLLB-200 строк страницы 404 (scripts/stranica-404.mjs). Руками не править: пара [русский исходник, перевод]; исходник сменился — перевод перестаёт показываться.',
    stroki,
  }, null, 2) + '\n');
  console.log(code, Object.keys(stroki).length, 'строк, переведено', kluchi.length);
}
