// Старые выкладки не держат машины (п.89, Р1129, 08.12.2026): сборка следующего слияния уже готова, а у прошлых
// прогонов deploy.yml задачи zerkalo, msk, ves, paket ещё стоят в очереди облака — их сборка устарела, новый прогон
// выложит main целиком. 08.12: у 48042071957 четыре такие задачи ждали машину GitHub 36+ мин, пока сборка
// 48048259108 (слияние #2460) ждала свою 55 мин. Задача starye в deploy.yml (после успешной build, на своём
// исполнителе vykladka) снимает прошлые прогоны deploy.yml, у которых нет ни одной идущей задачи — идущую выкладку
// (Pages, пакет в Россию) не рвём. Как в мире — styfle/cancel-workflow-action (https://github.com/styfle/cancel-workflow-action)
// и docs.github.com «Canceling a workflow run».
// Запуск: node scripts/vykladka-starye.mjs  (GH_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID; права actions: write)
// Откат — убрать задачу starye из deploy.yml.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// prochie: [{ id, run_number, head_branch, zadachi: [статусы незаконченных задач] }] — прогоны deploy.yml в очереди или в работе.
// Снимаем прошлые (номер меньше своего) прогоны main, где ни одна задача не идёт: только ждут машину или очередь группы.
export const kogoSnyat = (svoyNomer, prochie) => prochie
  .filter((r) => r.head_branch === 'main' && r.run_number < svoyNomer)
  .filter((r) => !r.zadachi.includes('in_progress'))
  .map((r) => r.id);

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repo = process.env.GITHUB_REPOSITORY;
  const svoy = String(process.env.GITHUB_RUN_ID);
  const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' });
  const api = (put) => JSON.parse(gh('api', put));
  const nomer = api(`repos/${repo}/actions/runs/${svoy}`).run_number;
  const prochie = [];
  for (const status of ['queued', 'in_progress', 'pending', 'waiting']) {
    for (const r of api(`repos/${repo}/actions/workflows/deploy.yml/runs?status=${status}&per_page=50`).workflow_runs) {
      if (String(r.id) === svoy || prochie.some((p) => p.id === r.id)) continue;
      const zadachi = api(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`).jobs.filter((j) => j.status !== 'completed').map((j) => j.status);
      prochie.push({ id: r.id, run_number: r.run_number, head_branch: r.head_branch, zadachi });
    }
  }
  const snyat = kogoSnyat(nomer, prochie);
  console.log(`прогон ${nomer}: прошлых в очереди ${JSON.stringify(prochie)} → снимаю ${snyat.join(' ') || 'никого'}`);
  for (const id of snyat) {
    try { gh('run', 'cancel', String(id), '-R', repo); } catch (e) { console.log(`::warning::${id} не снят: ${e.message.split('\n')[0]}`); }
  }
}
