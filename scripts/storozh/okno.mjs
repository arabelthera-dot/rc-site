// Сторож окна недели (Р975 п.27): каждое «принято» из окна должно дойти до живого сайта.
// Цепочка okno-otvet.yml молча теряла ответ: 07.12 три «Принять» подряд — общий concurrency отменил прогон, 01-11 пропал,
// и узнали об этом глазами. Здесь — проверка снаружи: комментарии владельца с меткой <!-- okno-otvet:<музей>/<ММ-ДД> -->
// и «принято» за OKNO_CHASOV (48) часов сверяются с https://…/muzei/<музей>/okno-otvety.json; старше OKNO_MIN (120) мин
// и дня в файле нет — строка «не дошло». «Правка» не сверяется: её итог — наряд человеку, а не файл.
// Образец — сквозная проверка от входа до результата (Google SRE Book, «Monitoring Distributed Systems», black-box
// monitoring: https://sre.google/sre-book/monitoring-distributed-systems/).
// Запуск: GH_TOKEN=… GITHUB_REPOSITORY=владелец/репо ADRES=https://russian-civilization.ru node scripts/storozh/okno.mjs
// Выход: по строке на недошедший ответ «<музей>/<ММ-ДД> <ссылка на комментарий>»; пусто — всё дошло. Код всегда 0.
import { execFileSync } from 'node:child_process';
import { razobrat } from '../okno-otvet.mjs';

// Из комментариев — недошедшие: принятые, старше порога, дня нет в живом ответе музея.
export function nedoshlo(kommentarii, vladelec, zhivye, seychas, porogMin) {
  const itog = new Map();
  for (const k of kommentarii) {
    if (k.user?.login !== vladelec) continue;
    const o = razobrat(k.body);
    if (o.deystvie !== 'prinyato') continue;
    if (seychas - Date.parse(k.created_at) < porogMin * 60_000) continue;
    const kl = `${o.muzey}/${o.den}`;
    if (zhivye[o.muzey]?.otvety?.[o.den]) { itog.delete(kl); continue; }
    if (!itog.has(kl)) itog.set(kl, k.html_url);
  }
  return [...itog].map(([kl, url]) => `${kl} ${url}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const repo = process.env.GITHUB_REPOSITORY;
  const adres = (process.env.ADRES || 'https://russian-civilization.ru').replace(/\/$/, '');
  if (!repo) { console.error('okno: нет GITHUB_REPOSITORY — сверка пропущена'); process.exit(0); }
  const s = new Date(Date.now() - Number(process.env.OKNO_CHASOV || 48) * 3600_000).toISOString();
  let kommentarii;
  try {
    const out = execFileSync('gh', ['api', '--paginate', '--slurp', `repos/${repo}/issues/comments?since=${s}&per_page=100`], { encoding: 'utf8', maxBuffer: 64 << 20 });
    kommentarii = JSON.parse(out).flat();
  } catch (e) { console.error(`okno: комментарии не прочитаны (${e.message.split('\n')[0]}) — сверка пропущена`); process.exit(0); }
  const muzei = [...new Set(kommentarii.map((k) => razobrat(k.body)).filter((o) => o.deystvie === 'prinyato').map((o) => o.muzey))];
  const zhivye = {};
  for (const m of muzei) {
    try {
      const r = await fetch(`${adres}/muzei/${m}/okno-otvety.json`, { signal: AbortSignal.timeout(25_000) });
      zhivye[m] = r.ok ? await r.json() : {};
    } catch { zhivye[m] = {}; }
  }
  for (const s of nedoshlo(kommentarii, repo.split('/')[0], zhivye, Date.now(), Number(process.env.OKNO_MIN || 120))) console.log(s);
}
