// Ошибка шага-подсказки (continue-on-error) не прячется (Р1035, п.9 разбора заплаток 05.12.2026).
// Шаг с continue-on-error падает — прогон зелёный, и никто не узнаёт (обратный перевод perevod.yml, IndexNow deploy.yml).
// Скрипт зовёт шаг-метка `if: steps.<id>.outcome == 'failure'`: аннотация ::error в сводку прогона, счёт падений подряд
// по прошлым прогонам того же файла (шаг-метка выполнен = тот прогон упал, пропущен = прошёл), три подряд — тревога
// в чат сторожа (TG_BOT_TOKEN / TG_STOROZH_CHAT, как trevoga в deploy.yml). Сам скрипт никогда не роняет задачу.
//   node scripts/oshibka-shaga.mjs "<имя шага-метки>" "<что упало>"
// env: GH_TOKEN (actions: read), IMYA_ZADACHI — имя задачи как в прогоне (у матрицы — с параметром).
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const POROG = 3;

// состояния прошлых прогонов от свежего к старому: 'upal' | 'ok' | null (задачи не было — не рвёт цепочку)
export function podryad(sostoyaniya) {
  let n = 1; // текущий прогон уже упал
  for (const s of sostoyaniya) {
    if (s === 'ok') break;
    if (s === 'upal') n++;
  }
  return n;
}

// тревога на третьем падении подряд и потом на каждом десятом — не на каждом прогоне
export const trevozhit = (n) => n === POROG || (n > POROG && n % 10 === 0);

export function sostoyanie(jobs, imya, metka) {
  const z = jobs.find((j) => j.name === imya);
  if (!z || z.conclusion === 'skipped' || z.conclusion === 'cancelled') return null;
  const shag = (z.steps || []).find((s) => s.name === metka);
  if (shag && shag.conclusion === 'success') return 'upal';
  return 'ok';
}

async function api(put) {
  const r = await fetch(`${process.env.GITHUB_API_URL || 'https://api.github.com'}/repos/${process.env.GITHUB_REPOSITORY}/${put}`, {
    headers: { authorization: `Bearer ${process.env.GH_TOKEN}`, accept: 'application/vnd.github+json' },
  });
  if (!r.ok) throw new Error(`${put}: HTTP ${r.status}`);
  return r.json();
}

async function proshlye(imya, metka) {
  const { workflow_id: wf } = await api(`actions/runs/${process.env.GITHUB_RUN_ID}`);
  const { workflow_runs: progony } = await api(`actions/workflows/${wf}/runs?branch=main&status=completed&per_page=30`);
  const out = [];
  for (const p of progony) {
    if (String(p.id) === process.env.GITHUB_RUN_ID) continue;
    const { jobs } = await api(`actions/runs/${p.id}/jobs?per_page=100`);
    const s = sostoyanie(jobs, imya, metka);
    out.push(s);
    if (s === 'ok') break;
  }
  return out;
}

async function main() {
  const [metka, chto] = process.argv.slice(2);
  const imya = process.env.IMYA_ZADACHI || process.env.GITHUB_JOB;
  const prog = `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  const svodka = (s) => process.env.GITHUB_STEP_SUMMARY && appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n');
  console.log(`::error title=${metka}::${chto} — прогон зелёный, ошибка учтена: ${prog}`);
  let n;
  try {
    n = podryad(await proshlye(imya, metka));
  } catch (e) {
    console.log(`::warning::счёт падений недоступен: ${e.message}`);
    svodka(`### ❌ ${chto} (${imya}) — счёт подряд недоступен`);
    return;
  }
  svodka(`### ❌ ${chto} (${imya}) — падение ${n} подряд, тревога с ${POROG}-го`);
  if (!trevozhit(n)) return;
  const tekst = `${chto} (${imya}): ${n} падения подряд, прогоны зелёные: ${prog}`;
  const { TG_BOT_TOKEN: bot, TG_STOROZH_CHAT: chat } = process.env;
  if (!bot || !chat) return console.log(`::notice::спит: нет секрета (TG_BOT_TOKEN / TG_STOROZH_CHAT) — не отправлено: ${tekst}`);
  try {
    const r = await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
      method: 'POST',
      body: new URLSearchParams({ chat_id: chat, text: tekst }),
      signal: AbortSignal.timeout(20000),
    });
    console.log(`Telegram: код ${r.status}`);
    if (r.status !== 200) console.log(`::warning::Telegram ответил ${r.status} — тревога не доставлена: ${tekst}`);
  } catch (e) {
    console.log(`::warning::Telegram недоступен (${e.message}) — тревога не доставлена: ${tekst}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
