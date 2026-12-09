// Красной заявку делает только её собственный день (Р1175, п.96, разбор Р1162 раздел 1 п.1). Прежде брак карточки
// дня, который заявка не меняла и который уже лежит в main, останавливал заявку чужого дня (15 из 79 красных: #1112,
// #1139, #2529). Теперь на заявке такой брак — «чужой день: …» в итоге прогона и предупреждение, а сборка идёт дальше.
// Свои дни — по списку файлов заявки (scripts/lib/izmenennye-dni.mjs): день заявки и музей целиком — свои; общая деталь
// (шаблон, стили, src/lib, scripts и всё неопознанное) — все дни свои, любой брак красный, как прежде.
// Без RC_SVOI_BAZA и RC_SVOI_FAJLY (выкладка main, ночная пересборка, локальная сборка) — все дни свои: main собирается
// строго, и брак, проскочивший в main, роняет выкладку; zhivoy.yml (задача kartochki-main) выносит его в отчёт.
//   RC_SVOI_BAZA=origin/main — свои дни из git diff базы...HEAD (proverka.yml, задача sborka);
//   RC_SVOI_FAJLY='путь путь …' — тот же отбор по готовому списку файлов (прогон на прошлых заявках).
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { vybrat } from './izmenennye-dni.mjs';

const PAPKI_MUZEEV = ['src/content/days', 'src/content/dni-shablon', 'src/data/full-pages'];
let kesh;

// null — все дни свои; иначе { dni: Set('музей/ММ-ДД'), muzei: Set('музей') }.
export function svoi() {
  if (kesh !== undefined) return kesh;
  const baza = process.env.RC_SVOI_BAZA, spisok = process.env.RC_SVOI_FAJLY;
  if (!baza && !spisok) return (kesh = null);
  // --no-renames: переименованный файл дня даёт оба пути — старый день тоже свой, иначе его брак сошёл бы за чужой.
  let fajly;
  try {
    fajly = (spisok ?? execFileSync('git', ['diff', '--name-only', '--no-renames', `${baza}...HEAD`], { encoding: 'utf8' })).split(/\s+/).filter(Boolean);
  } catch {
    console.log(`::warning::svoy-den: нет базы ${baza} — свои дни не определить, любой брак дня красный`);
    return (kesh = null);
  }
  const muzei = new Set(PAPKI_MUZEEV.filter((p) => fs.existsSync(p)).flatMap((p) => fs.readdirSync(p)));
  const v = vybrat(fajly, muzei);
  console.log(v.vse ? `svoy-den: общая деталь ${v.prichina} — все дни свои`
    : `svoy-den: свои дни ${[...v.dni].join(' ') || '—'}; музеи целиком ${[...v.muzei].join(' ') || '—'}`);
  return (kesh = v.vse ? null : v);
}

export function chuzhoj(muzei, den) {
  const v = svoi();
  return !!v && !v.dni.has(`${muzei}/${den}`) && !v.muzei.has(muzei);
}

// Находка сборной проверки (номера дней, долг сверки фактов) — чужая, если все названные в ней дни чужие:
// «муз/ММ-ДД: …» или «ММ-ДД муз: … уже у ММ-ДД муз». Без дня в строке — своя (красная).
export function chuzhayaNahodka(stroka) {
  const dni = [...stroka.matchAll(/(?:^|\s)([a-z][a-z-]*)\/(\d\d-\d\d)\b/g)].map((m) => [m[1], m[2]])
    .concat([...stroka.matchAll(/(?:^|\s)(\d\d-\d\d) ([a-z][a-z-]*)\b/g)].map((m) => [m[2], m[1]]));
  return dni.length > 0 && dni.every(([m, d]) => chuzhoj(m, d));
}

// Находки чужих дней — предупреждением в журнал и строкой «чужой день: …» в итог прогона (GITHUB_STEP_SUMMARY).
const zapisano = new Set();
export function zapisatChuzhie(nahodki) {
  const novye = nahodki.filter((n) => !zapisano.has(n));
  if (!novye.length) return;
  novye.forEach((n) => zapisano.add(n));
  for (const n of novye) console.log(`::warning::чужой день: ${n.split('\n')[0]}`);
  const tekst = novye.map((n) => `- чужой день: ${n.replace(/\n\s*/g, ' · ')}`).join('\n');
  console.log(`svoy-den: находок в чужих днях ${novye.length} — заявку не останавливают:\n${tekst}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Чужие дни — брак уже в main, заявку не останавливает (Р1175)\n${tekst}\n`);
  }
}
