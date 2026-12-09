// Отметки времени стадий дня (Р1175, п.96; разбор Р1162, раздел 3 п.2 «ВНЕДРИТЬ», 09.12.2026).
// Это замер, не проверка (Р627): ничего не стопорит, сбой записи не валит шаг — код выхода всегда 0.
// Одна строка — одно событие: «время UTC, музей, день, стадия, событие, прогон» (TSV), журнал — ветка zhurnal-etapov,
// файл etapy/ГГГГ-ММ.tsv (месяц — по времени события). Пишут только существующие шаги: сборщик .github/workflows/etapy.yml
// (проверка заявки, перевод, выкладка, утверждение) и местные шаги (day.sh, page_gate) — этим же скриптом, не копиями.
// Как в мире: журнал событий процесса «случай — действие — начало/конец — время» (IEEE 1849 XES, https://xes-standard.org/),
// данные замеров — файлом в отдельной ветке репозитория (github-action-benchmark, https://github.com/benchmark-action/github-action-benchmark).
// Запись — Contents API (https://docs.github.com/en/rest/repos/contents): sha файла защищает от гонки, при 409 — перечитать и повторить.
//   node scripts/etap.mjs --etap proverka --dni "iskusstvo/01-05 …" --sobytie nachal[=ISO] [--sobytie zakonchil=ISO] [--progon ID]
//   node scripts/etap.mjs --etap proverka --fayly "src/content/days/iskusstvo/01-05.json …" --sobytie zakonchil
// Ключ — gh (GH_TOKEN в облаке, вход gh на сервере). Репозиторий — GITHUB_REPOSITORY или arabelthera-dot/rc-site.
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { pathToFileURL } from 'node:url';

export const ETAPY = ['fakty', 'tekst', 'kartinka', 'rolik', 'perevod', 'proverka', 'utverzhdenie', 'vykladka'];
export const SOBYTIYA = ['v_ocheredi', 'nachal', 'zakonchil'];
export const VETKA = 'zhurnal-etapov';
const DEN = /^[a-z][a-z0-9-]*\/\d\d-\d\d$/;

// Пути файлов заявки или коммита → дни «музей/ММ-ДД». Технические файлы дня не дают.
const PUTI = [
  /^src\/content\/(?:days|dni-shablon)\/([a-z][a-z0-9-]*)\/(\d\d-\d\d)\./,
  /^src\/data\/utverzhdeno\/([a-z][a-z0-9-]*)\/(\d\d-\d\d)\./,
  /^src\/data\/perevod\/[a-zA-Z-]+\/([a-z][a-z0-9-]*?)-(\d\d-\d\d)\.json$/,
  /^public\/muzei\/([a-z][a-z0-9-]*)\/.*?(?:^|[^\d])(\d\d-\d\d)(?:[^\d]|$)/,
];
export function dniIzFaylov(fayly) {
  const dni = new Set();
  for (const f of fayly) for (const r of PUTI) {
    const m = r.exec(f);
    if (m) { dni.add(`${m[1]}/${m[2]}`); break; }
  }
  return [...dni].sort();
}

// Строки журнала; плохое (не тот день, стадия, событие, время) — отбрасывается с причиной.
export function stroki({ etap, dni, sobytiya, progon }) {
  const plohie = [], gotovye = [];
  if (!ETAPY.includes(etap)) return { gotovye, plohie: [`стадия «${etap}» не из ${ETAPY.join(', ')}`] };
  for (const { sobytie, vremya } of sobytiya) {
    const t = new Date(vremya);
    if (!SOBYTIYA.includes(sobytie)) { plohie.push(`событие «${sobytie}»`); continue; }
    if (Number.isNaN(t.getTime())) { plohie.push(`время «${vremya}»`); continue; }
    for (const d of dni) {
      if (!DEN.test(d)) { plohie.push(`день «${d}»`); continue; }
      const [muzey, den] = d.split('/');
      gotovye.push([t.toISOString().replace(/\.\d{3}Z$/, 'Z'), muzey, den, etap, sobytie, String(progon).replace(/\s/g, '_')].join('\t'));
    }
  }
  return { gotovye, plohie };
}

export const ZAGOLOVOK = 'vremya_utc\tmuzey\tden\tetap\tsobytie\tprogon\n';

function gh(args, vvod) {
  return execFileSync('gh', args, { encoding: 'utf8', input: vvod, stdio: ['pipe', 'pipe', 'pipe'], timeout: 30000 });
}

// Дописать строки в etapy/ГГГГ-ММ.tsv ветки журнала; повтор при гонке. Возвращает true/false, не бросает.
export function zapisat(gotovye, { repo, popytok = 6 } = {}) {
  const poMesyacam = new Map();
  for (const s of gotovye) {
    const put = `etapy/${s.slice(0, 7)}.tsv`;
    poMesyacam.set(put, [...(poMesyacam.get(put) || []), s]);
  }
  let vse = true;
  for (const [put, novye] of poMesyacam) {
    let ok = false, oshibka = '';
    for (let i = 0; i < popytok && !ok; i++) {
      try {
        let sha = '', tekst = ZAGOLOVOK;
        try {
          const f = JSON.parse(gh(['api', `repos/${repo}/contents/${put}?ref=${VETKA}`]));
          // Больше 1 МБ API отдаёт без содержимого — не затирать журнал пустым.
          if (f.encoding !== 'base64' || (f.size > 0 && !f.content)) { oshibka = `${put} больше 1 МБ`; break; }
          sha = f.sha; tekst = Buffer.from(f.content, 'base64').toString('utf8');
        } catch (e) {
          if (!/404|Not Found/.test(String(e.stderr || e.message))) throw e;
        }
        if (!tekst.endsWith('\n')) tekst += '\n';
        const telo = { message: `etapy: ${novye.length} отметок [skip ci]`, branch: VETKA,
          content: Buffer.from(tekst + novye.join('\n') + '\n').toString('base64'), ...(sha && { sha }) };
        gh(['api', '-X', 'PUT', `repos/${repo}/contents/${put}`, '--input', '-'], JSON.stringify(telo));
        ok = true;
      } catch (e) {
        oshibka = String(e.stderr || e.message).trim().split('\n').pop();
        // Гонка (409/422 — sha устарел) и сбой сети — ждать и перечитать.
        execFileSync('sleep', [String(1 + Math.floor(Math.random() * 3 * (i + 1)))]);
      }
    }
    if (!ok) { vse = false; console.log(`::warning::отметки стадий не записаны в ${VETKA}:${put} — ${oshibka} (замер, шаг не валим)`); }
  }
  return vse;
}

// Ключи — через пробел: --etap X --dni "…" --fayly "…" --sobytie nachal[=ISO] (повторять) --progon ID.
export function razobratArgs(argv) {
  const o = { sobytiya: [], dni: [], fayly: [] };
  for (let i = 0; i < argv.length; i += 2) {
    const [k, v = ''] = [argv[i], argv[i + 1]];
    if (k === '--etap') o.etap = v;
    else if (k === '--progon') o.progon = v;
    else if (k === '--dni') o.dni.push(...v.split(/\s+/).filter(Boolean));
    else if (k === '--fayly') o.fayly.push(...v.split(/\s+/).filter(Boolean));
    else if (k === '--sobytie') {
      const [sobytie, vremya] = v.split(/=(.*)/s);
      o.sobytiya.push({ sobytie, vremya: vremya || new Date().toISOString() });
    }
  }
  return o;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const o = razobratArgs(process.argv.slice(2));
    const dni = [...new Set([...o.dni, ...dniIzFaylov(o.fayly)])];
    const progon = o.progon || (process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT || 1}` : `mestno-${os.hostname()}-${process.pid}`);
    const { gotovye, plohie } = stroki({ etap: o.etap, dni, sobytiya: o.sobytiya, progon });
    for (const p of plohie) console.log(`::warning::отметка стадии пропущена: ${p}`);
    if (!gotovye.length) console.log('отметок нет (нет дней или событий)');
    else if (zapisat(gotovye, { repo: process.env.GITHUB_REPOSITORY || 'arabelthera-dot/rc-site' })) console.log(`записано отметок: ${gotovye.length}\n${gotovye.join('\n')}`);
  } catch (e) {
    console.log(`::warning::отметка стадии не записана: ${e.message} (замер, шаг не валим)`);
  }
  process.exit(0);
}
