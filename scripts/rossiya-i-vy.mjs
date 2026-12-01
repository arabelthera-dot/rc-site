// Р975 п.16: машинный перевод строк подборки «Россия и ваша страна» (src/lib/rossiya-i-vy.mjs) — тем же NLLB-200,
// что у дней (scripts/perevod-nllb.py, Р603, Р885). Для каждого языка с днями — русские строки страницы; готовые
// (тот же русский исходник в файле) не трогаются, остальные переводятся, лишние ключи уходят.
// Пишет src/data/podborki/rossiya-i-vy/<код>.json: { "_", "stroki": { ключ: [русский исходник, перевод] } }.
// Запуск: node scripts/rossiya-i-vy.mjs [код,код] — без аргумента все языки; английский — всегда (запасной язык страницы).
// Как в мире: подборка своей культуры для страны читателя — Culture.pl «Traces of Polish Culture in Brazil»
// (https://culture.pl/en/article/traces-of-polish-culture-in-brazil); машинный перевод с пометкой — как у Weblate
// (https://docs.weblate.org/en/latest/admin/machine.html).
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { yazyki, poUmolchaniyu } from '../src/lib/yazyki.mjs';
import { PAPKA, ZAPASNOY, dni, russkieStroki, chitatFayl } from '../src/lib/rossiya-i-vy.mjs';

const kodPerevodchika = (code) => code.split('-')[0];
const vse = dni();
const tolko = process.argv[2]?.split(',');
const kody = yazyki.map((y) => y.code).filter((c) => c !== poUmolchaniyu && (!tolko || tolko.includes(c)));
const nuzhno = Object.fromEntries(kody.map((c) => [c, russkieStroki(c, vse)]).filter(([, s]) => Object.keys(s).length));
// Английский нужен каждой странице как запасной: все её строки.
if (kody.includes(ZAPASNOY)) nuzhno[ZAPASNOY] = Object.assign({}, ...Object.keys(nuzhno).map((c) => russkieStroki(c, vse)));

const zadachi = Object.entries(nuzhno).map(([code, s]) => {
  const est = chitatFayl(code);
  return { code, kluchi: Object.keys(s).filter((k) => est[k]?.[0] !== s[k]) };
});
const vPerevodchik = zadachi.filter((z) => z.kluchi.length)
  .map((z) => ({ code: kodPerevodchika(z.code), teksty: z.kluchi.map((k) => nuzhno[z.code][k]) }));
const gotovo = vPerevodchik.length
  ? JSON.parse(execFileSync('python3', ['scripts/perevod-nllb.py'], { input: JSON.stringify({ zadachi: vPerevodchik }), maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'] }).toString())
  : {};

fs.mkdirSync(PAPKA, { recursive: true });
for (const { code, kluchi } of zadachi) {
  const est = chitatFayl(code);
  const novye = gotovo[kodPerevodchika(code)] ?? [];
  const stroki = {};
  for (const k of Object.keys(nuzhno[code]).sort()) {
    const i = kluchi.indexOf(k);
    stroki[k] = i < 0 ? est[k] : [nuzhno[code][k], novye[i]];
  }
  fs.writeFileSync(`${PAPKA}/${code}.json`, JSON.stringify({
    _: 'Машинный перевод NLLB-200 строк подборки «Россия и ваша страна» (scripts/rossiya-i-vy.mjs). Руками не править: пара [русский исходник, перевод]; исходник сменился — перевод перестаёт показываться.',
    stroki,
  }, null, 2) + '\n');
  console.log(code, Object.keys(stroki).length, 'строк, переведено', kluchi.length);
}
