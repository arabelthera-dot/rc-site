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

// prochie: [{ dolg, oblako, idut }] — другие идущие прогоны перевода: догон ли, сколько у них незаконченных облачных заданий
// и сколько из них уже на машине. Задания сверх max-parallel в API тоже «queued», поэтому у прогона берётся не больше его мест
// (догон — mestaDolg, иначе 5).
// Занято — то, что идёт (r1148-p4, 08.12.2026): прогоны до #2515 шли с max-parallel 1 (48068859737 … 48085402688) — по одной
// машине, а в счёт шли по 5 и 9 мест; 17:47 «занято» 24 из 12 — догон 48122516844 получил 5 мест вместо 8, слияния — по 1.
// Если у прогона хоть одно задание на машине — занято столько, сколько идёт (max-parallel больше не пустит); ни одного —
// прогон только что встал в очередь, и ему оставлены его места целиком. Откат — убрать idut (снова по max-parallel).
export const STATUSY = ['in_progress', 'queued'];

// Догон января — первым на места (r1149-p4, 08.12.2026): догон 48122516844 (17:47) взял 5 облачных мест, 4 его группы ждут,
// а прогон по слиянию видел у него занятыми только 5 идущих и брал свои места поверх — ждущие группы догона уступали
// искусству. Теперь прогону по слиянию догон занят целиком (его места до mestaDolg), и слиянию при занятом догоне мест меньше
// 5 — карточки уходят в долг, где январь первым (scripts/perevod-dolg.mjs). Догон считает чужое по-прежнему — что идёт.
// Как в мире — классы приоритета: https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/
// Откат — убрать условие !dlyaDolga && p.dolg.
export const zanyatoUProgona = (p, mestaDolg = 10, dlyaDolga = true) => {
  const mesto = Math.min(p.oblako, p.dolg ? mestaDolg : 5);
  if (!dlyaDolga && p.dolg) return mesto;
  return p.idut > 0 ? Math.min(p.idut, mesto) : mesto;
};

export const mesta = (hochet, dolg, prochie, mestaDolg = 10) => {
  const zanyato = prochie.reduce((s, p) => s + zanyatoUProgona(p, mestaDolg, dolg), 0);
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
    const ob = z.filter((j) => j.status !== 'completed' && j.labels.includes('ubuntu-latest') && j.name.startsWith('perevesti'));
    const idut = ob.filter((j) => j.status === 'in_progress').length;
    if (ob.length) out.push({ id: r.id, dolg: r.event !== 'push', oblako: ob.length, idut });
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
