#!/usr/bin/env node
// Замок состава дня (Р1015, 03.12.2026): картину дня меняет только Сергей. Ветка 01-13 тихо заменила «Портрет
// Майкова» на «Гитариста» — заметили лишь на приёмке. Теперь заявка, которая меняет title или attribution дня
// в src/data/kalendar/*-v2.json против main, красная, пока в её описании нет строки «состав: ММ-ДД Р<номер>»
// на каждый такой день (номер — решение Сергея в реестре). Как в мире — CODEOWNERS/обязательное подтверждение
// на чувствительные файлы (GitHub Docs «About code owners»). Запуск: BAZA=origin/main PR_BODY="…" node scripts/sostav-dnya.mjs
// Откат — удалить шаг sostav-dnya в proverka.yml.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const BAZA = process.env.BAZA || 'origin/main';
const telo = `${process.env.PR_TITLE || ''}\n${process.env.PR_BODY || ''}`;
const DIR = 'src/data/kalendar';
const poDatam = (t) => new Map((JSON.parse(t).days || []).map((d) => [d.date, `${d.title} | ${d.attribution}`]));
const osh = [];
for (const f of fs.readdirSync(DIR).filter((x) => /-v2\.json$/.test(x))) {
  let staryj;
  try { staryj = execFileSync('git', ['show', `${BAZA}:${DIR}/${f}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { continue; }
  const a = poDatam(staryj); const b = poDatam(fs.readFileSync(`${DIR}/${f}`, 'utf8'));
  for (const [data, bylo] of a) {
    const stalo = b.get(data);
    if (stalo === bylo) continue;
    if (new RegExp(`состав:\\s*${data}\\s+Р\\d+`).test(telo)) continue;
    osh.push(`${f} ${data}: «${bylo}» → «${stalo ?? 'день удалён'}» — нет строки «состав: ${data} Р<номер решения Сергея>»`);
  }
}
for (const s of osh) console.log(`✗ ${s}`);
console.log(`sostav-dnya: сменённых дней без решения — ${osh.length}`);
process.exit(osh.length ? 1 : 0);
