// Потолок облака на весь перевод (п.89, Р1129, 08.12.2026): машин GitHub у открытого репо 20 на все процессы
// (https://docs.github.com/en/actions/reference/limits#job-concurrency-limits-for-github-hosted-runners), а max-parallel
// матрицы считает только свой прогон. Догон брал 10 мест, каждый прогон по слиянию ещё 5 — 08.12 08:45–09:00 перевод
// держал 15 из 20, проверки заявок остальные, и сборка выкладки 48020888966 ждала машину 15 мин (группа sborka свободна).
// План перевода считает облачные задания других идущих прогонов перевода и берёт места только до POTOLOK — остальные
// 8 машин остаются выкладке и проверкам. Догон не опускается ниже 5 мест (он идёт часами), прогон по слиянию — ниже 1.
// Запуск (шаг plan в perevod.yml): node scripts/perevod-potolok.mjs <хочет> <догон true|false> → число облачных мест.
// Откат — убрать вызов в perevod.yml (места снова без потолка).
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const POTOLOK = 12;
export const MIN_DOLG = 5;

// prochie: [{ dolg, oblako }] — другие идущие прогоны перевода: догон ли и сколько у них незаконченных облачных заданий.
// Задания сверх max-parallel в API тоже «queued», поэтому у прогона берётся не больше его мест (догон — mestaDolg, иначе 5).
export const STATUSY = ['in_progress', 'queued'];

export const mesta = (hochet, dolg, prochie, mestaDolg = 10) => {
  const zanyato = prochie.reduce((s, p) => s + Math.min(p.oblako, p.dolg ? mestaDolg : 5), 0);
  return Math.min(hochet, Math.max(dolg ? MIN_DOLG : 1, POTOLOK - zanyato));
};

// Другие идущие прогоны perevod.yml и их незаконченные задания на ubuntu-latest (gh api, GH_TOKEN, права actions: read).
const prochieIzGitHub = () => {
  const repo = process.env.GITHUB_REPOSITORY;
  const svoy = String(process.env.GITHUB_RUN_ID || '');
  const gh = (put) => JSON.parse(execFileSync('gh', ['api', put], { encoding: 'utf8' }));
  // Прогон, у которого хоть одно задание ждёт машину, GitHub числит «queued», даже если 10 других уже идут: 08.12 11:10
  // догон 48034154276 держал 10 машин в статусе queued, потолок его не видел, и выкладка 48036463763 ждала deploy 36 мин.
  // Поэтому берутся оба статуса (https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-workflow).
  const out = [];
  const runs = STATUSY.flatMap((st) =>
    gh(`repos/${repo}/actions/workflows/perevod.yml/runs?status=${st}&per_page=50`).workflow_runs);
  for (const r of runs) {
    if (String(r.id) === svoy) continue;
    const z = gh(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`).jobs;
    const oblako = z.filter((j) => j.status !== 'completed' && j.labels.includes('ubuntu-latest') && j.name.startsWith('perevesti')).length;
    if (oblako) out.push({ id: r.id, dolg: r.event !== 'push', oblako });
  }
  return out;
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const hochet = parseInt(process.argv[2], 10) || 5;
  const dolg = process.argv[3] === 'true';
  const mestaDolg = Math.min(15, Math.max(5, parseInt(process.env.OBLAKO_DOLG, 10) || 5));
  let prochie = [];
  try { prochie = prochieIzGitHub(); } catch (e) { console.error(`потолок не сверен (${e.message.split('\n')[0]}) — места как просили`); }
  const n = mesta(hochet, dolg, prochie, mestaDolg);
  console.error(`облачных мест: хотел ${hochet}, у других прогонов перевода ${JSON.stringify(prochie)}, потолок ${POTOLOK} → ${n}`);
  console.log(n);
}
