// Внешние часы для расписаний rc-site (п.89, Р1127/Р1129, 08.12.2026).
// Почему: cron GitHub в этом репозитории срабатывает 2–3 раза в сутки вместо заявленного — 05–08.12 storozh
// ('7,27,47 * * * *') шёл в 12:40, 20:57, 02:17, 10:42, 18:55, 01:09, 10:17, 23:57; vetki-svezhie и smoke — теми же пачками.
// Сторож живого сайта, освежение заявок и дослияние фактически спали по 8–14 ч. GitHub прямо пишет, что schedule
// под нагрузкой задерживается и теряется (https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#schedule),
// и даёт ручной пуск через API как замену (https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event).
// Как: хостовый крон (~/tools/gh-runner/ensure.sh, раз в минуту) раз в 5 мин зовёт этот файл из origin/main; по каждому
// заданию таблицы берётся последний прогон на main (любой: расписание, ручной, часы); старше периода + запаса — ручной пуск.
// В таблице только задания, у которых ручной пуск делает то же, что расписание; выключатель задания (переменная репозитория)
// соблюдается здесь, потому что ручной пуск в самих заданиях выключатель обходит. Тест сверяет таблицу с cron в .yml.
// Выключатель часов — переменная CHASY_VKL (≠ '1' — спят). Сухой прогон — SUKHO=1 (только печать). Откат — CHASY_VKL ≠ '1'
// или удалить строку в ensure.sh. Файл самодостаточный (без import из репозитория): его запускают копией из origin/main.
import { execFileSync } from 'node:child_process';

export const ZADANIYA = [
  { fayl: 'storozh.yml', min: 20, vkl: (v) => v.STOROZH_VKL === '1' },
  { fayl: 'dosliyanie.yml', min: 30, vkl: (v) => v.AVTOSLIYANIE === '1' },
  { fayl: 'vetki-svezhie.yml', min: 60, vkl: (v) => v.VETKI_SVEZHIE === '1' },
  { fayl: 'media-dostup.yml', min: 60, vkl: (v) => (v.MEDIA_DOSTUP || '1') !== '0' },
  { fayl: 'smoke.yml', min: 180, vkl: (v) => v.SMOKE_TEST === '1' },
  { fayl: 'globalping.yml', min: 1440, vkl: (v) => (v.GLOBALPING || '1') !== '0' },
  { fayl: 'zerkalo.yml', min: 1440, vkl: () => true },
];

// Запас сверх периода: половина периода, не меньше 10 и не больше 120 мин.
export const zapas = (min) => Math.min(120, Math.max(10, min / 2));

// Какие задания пускать: включено, прошлого прогона нет или он старше периода + запаса.
export function prosrocheny(zadaniya, posledniy, vars, seychas) {
  return zadaniya.filter((z) => {
    if (!z.vkl(vars)) return false;
    const t = posledniy[z.fayl];
    if (t === undefined) return false; // прогоны не прочитаны — не пускать вслепую
    return t === null || seychas - Date.parse(t) > (z.min + zapas(z.min)) * 60_000;
  });
}

const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', timeout: 30_000 });

if (import.meta.url === `file://${process.argv[1]}`) {
  const repo = process.env.GITHUB_REPOSITORY || 'arabelthera-dot/rc-site';
  let vars;
  try {
    vars = Object.fromEntries(JSON.parse(gh(['variable', 'list', '-R', repo, '--json', 'name,value'])).map((x) => [x.name, x.value]));
  } catch (e) { console.log(`chasy: переменные не прочитаны (${e.message.split('\n')[0]}) — пропуск`); process.exit(0); }
  if (vars.CHASY_VKL !== '1' && process.env.SUKHO !== '1') { console.log('chasy: спят (CHASY_VKL ≠ 1)'); process.exit(0); }
  const posledniy = {};
  for (const z of ZADANIYA) {
    try {
      const t = gh(['api', `repos/${repo}/actions/workflows/${z.fayl}/runs?branch=main&per_page=1`, '-q', '.workflow_runs[0].created_at // ""']).trim();
      posledniy[z.fayl] = t || null;
    } catch (e) { console.log(`chasy: ${z.fayl} — прогоны не прочитаны (${e.message.split('\n')[0]})`); }
  }
  const seychas = Date.now();
  for (const z of prosrocheny(ZADANIYA, posledniy, vars, seychas)) {
    const bylo = posledniy[z.fayl] ? `${Math.round((seychas - Date.parse(posledniy[z.fayl])) / 60_000)} мин назад` : 'не было';
    if (process.env.SUKHO === '1') { console.log(`chasy: пустил бы ${z.fayl} (прошлый ${bylo}, период ${z.min})`); continue; }
    try {
      gh(['workflow', 'run', z.fayl, '--ref', 'main', '-R', repo]);
      console.log(`${new Date(seychas).toISOString()} chasy: пущен ${z.fayl} (прошлый ${bylo}, период ${z.min})`);
    } catch (e) { console.log(`chasy: ${z.fayl} не пущен (${e.message.split('\n')[0]})`); }
  }
}
