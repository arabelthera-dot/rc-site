// Где стоит очередь: отчёт по журналу стадий дня (Р1175, п.96; разбор Р1162, раздел 3 п.2). Журнал пишет scripts/etap.mjs.
// По каждой стадии за N дней: сколько раз, медиана и сумма работы (начал → закончил), медиана и сумма ожидания.
// Ожидание = очередь прогона (v_ocheredi → nachal) + простой дня перед стадией: от конца последней стадии этого же дня
// до начала этой, когда в дне ничего не шло. Стадии — по сумме ожидания, сверху — где день ждёт дольше всего.
// Как в мире: время потока и ожидания по журналу событий (process mining, IEEE 1849 XES, https://xes-standard.org/;
// поиск узкого места — https://www.learnleansigma.com/lean-manufacturing/littles-law-explained-formula/).
//   node scripts/etapy-otchet.mjs [--dney 14] [журнал.tsv …]   — без файлов берёт etapy/<месяцы>.tsv из ветки zhurnal-etapov.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ETAPY, VETKA } from './etap.mjs';

export function razobrat(tekst) {
  const sobytiya = [];
  for (const s of tekst.split('\n')) {
    const [vremya, muzey, den, etap, sobytie, progon] = s.split('\t');
    const t = Date.parse(vremya);
    if (!progon || Number.isNaN(t)) continue;  // заголовок, пустые и битые строки
    sobytiya.push({ t, muzey, den, etap, sobytie, progon });
  }
  return sobytiya;
}

const mediana = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Прогоны стадии дня: { muzey, den, etap, nachal, zakonchil, ochered } в мс; без начала — точка в момент конца.
function intervaly(sobytiya) {
  const po = new Map();
  for (const e of sobytiya) {
    const k = [e.muzey, e.den, e.etap, e.progon].join('\t');
    const x = po.get(k) || { muzey: e.muzey, den: e.den, etap: e.etap };
    // повтор события в прогоне — раннее начало и очередь, позднее окончание
    if (e.sobytie === 'zakonchil') x.zakonchil = Math.max(x.zakonchil ?? -Infinity, e.t);
    else x[e.sobytie] = Math.min(x[e.sobytie] ?? Infinity, e.t);
    po.set(k, x);
  }
  const vse = [];
  for (const x of po.values()) {
    const nachal = x.nachal ?? x.v_ocheredi ?? x.zakonchil;
    const zakonchil = x.zakonchil ?? nachal;
    vse.push({ muzey: x.muzey, den: x.den, etap: x.etap, nachal, zakonchil: Math.max(zakonchil, nachal),
      ochered: x.v_ocheredi != null && x.nachal != null ? Math.max(0, x.nachal - x.v_ocheredi) : 0,
      start: x.v_ocheredi ?? nachal });
  }
  return vse;
}

export function otchet(sobytiya, { dney = 14, seychas = Date.now() } = {}) {
  const s = seychas - dney * 86400000;
  const vse = intervaly(sobytiya.filter((e) => e.t >= s && e.t <= seychas));
  const dni = new Map();
  for (const x of vse) {
    const k = `${x.muzey}/${x.den}`;
    dni.set(k, [...(dni.get(k) || []), x]);
  }
  const po = new Map();
  for (const spisok of dni.values()) {
    spisok.sort((a, b) => a.start - b.start || a.zakonchil - b.zakonchil);
    let konec = null;  // самый поздний конец всего, что в дне уже было
    for (const x of spisok) {
      const prostoy = konec == null ? 0 : Math.max(0, x.start - konec);
      const r = po.get(x.etap) || { raz: 0, rabota: [], ozhidanie: [] };
      r.raz++; r.rabota.push(x.zakonchil - x.nachal); r.ozhidanie.push(x.ochered + prostoy);
      po.set(x.etap, r);
      konec = Math.max(konec ?? -Infinity, x.zakonchil);
    }
  }
  return [...po.entries()].map(([etap, r]) => ({
    etap, raz: r.raz,
    rabotaMediana: mediana(r.rabota), rabotaSumma: r.rabota.reduce((a, b) => a + b, 0),
    ozhidanieMediana: mediana(r.ozhidanie), ozhidanieSumma: r.ozhidanie.reduce((a, b) => a + b, 0),
  })).sort((a, b) => b.ozhidanieSumma - a.ozhidanieSumma || ETAPY.indexOf(a.etap) - ETAPY.indexOf(b.etap));
}

const chasy = (ms) => {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч ${String(m % 60).padStart(2, '0')} мин`;
};

export function tablica(stroki, dney) {
  if (!stroki.length) return `За ${dney} дн. отметок нет.`;
  return [`Стадии дня за ${dney} дн. — сверху, где день ждёт дольше всего`, '',
    '| стадия | раз | работа: медиана | работа: сумма | ожидание: медиана | ожидание: сумма |', '|---|---:|---:|---:|---:|---:|',
    ...stroki.map((r) => `| ${r.etap} | ${r.raz} | ${chasy(r.rabotaMediana)} | ${chasy(r.rabotaSumma)} | ${chasy(r.ozhidanieMediana)} | ${chasy(r.ozhidanieSumma)} |`),
  ].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--dney');
  const dney = i >= 0 ? Number(args.splice(i, 2)[1]) : 14;
  let tekst = '';
  if (args.length) tekst = args.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  else {
    const repo = process.env.GITHUB_REPOSITORY || 'arabelthera-dot/rc-site';
    const mesyacy = new Set();
    for (let d = Date.now() - dney * 86400000; d <= Date.now() + 86400000; d += 86400000) mesyacy.add(new Date(d).toISOString().slice(0, 7));
    for (const m of mesyacy) {
      try {
        tekst += '\n' + execFileSync('gh', ['api', '-H', 'Accept: application/vnd.github.raw', `repos/${repo}/contents/etapy/${m}.tsv?ref=${VETKA}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 });
      } catch { /* месяца в журнале нет */ }
    }
  }
  console.log(tablica(otchet(razobrat(tekst), { dney }), dney));
}
