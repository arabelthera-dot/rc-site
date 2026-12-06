// Что весит в сборке (Р1035 п.12, 05.12.2026): сборка выросла до 1647 МБ, и порог выкладки подняли до 3000 вместо
// поиска причины (корень — ролики mp4 в dist, их с Р825 нет). Отчёт на каждый выпуск: вес папок первого и второго уровня
// и типов файлов, сравнение с прошлым выпуском. Сборка выросла больше чем на --porog % (10) — выход 2 и перечень папок,
// которые выросли; задача ves в deploy.yml по нему шлёт тревогу. Порог в процентах, не в мегабайтах: бюджет размера
// остаётся у paket (RU_SAYT_MAX_MB).
// Запуск: node scripts/ves-sborki.mjs dist [--proshlyy ves-proshlyy.json] [--vyhod ves-sborki.json] [--porog 10]
import fs from 'node:fs';
import path from 'node:path';

const MB = 1024 * 1024;
const MIN_PAPKA = MB; // папки второго уровня меньше 1 МБ в отчёт не пишем — их рост виден в папке первого уровня

export function vzvesit(koren) {
  const papki = {}, tipy = {};
  let itogo = 0, faylov = 0;
  const obhod = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { obhod(p); continue; }
      if (!e.isFile()) continue;
      const b = fs.statSync(p).size;
      const chasti = path.relative(koren, p).split(path.sep);
      const kluchi = chasti.length === 1 ? ['(корень)'] : [chasti[0] + '/'];
      if (chasti.length > 2) kluchi.push(chasti[0] + '/' + chasti[1] + '/');
      for (const k of kluchi) papki[k] = (papki[k] || 0) + b;
      const t = path.extname(e.name).toLowerCase() || '(без)';
      tipy[t] = (tipy[t] || 0) + b;
      itogo += b; faylov++;
    }
  };
  obhod(koren);
  for (const k of Object.keys(papki)) if (k.split('/').length > 2 && papki[k] < MIN_PAPKA) delete papki[k];
  return { itogo, faylov, papki, tipy };
}

export function sravnit(seychas, proshlyy, porog) {
  if (!proshlyy?.itogo) return { rost: null, trevoga: false, vyrosli: [] };
  const rost = (seychas.itogo - proshlyy.itogo) / proshlyy.itogo * 100;
  const vyrosli = Object.entries(seychas.papki)
    .map(([k, b]) => ({ papka: k, bylo: proshlyy.papki?.[k] || 0, stalo: b }))
    .filter((r) => r.stalo - r.bylo >= MIN_PAPKA)
    .sort((a, b) => (b.stalo - b.bylo) - (a.stalo - a.bylo));
  return { rost, trevoga: rost > porog, vyrosli };
}

const mb = (b) => (b / MB).toFixed(1);

function otchet(v, s, porog) {
  const str = [`### ⚖️ Что весит в сборке: ${mb(v.itogo)} МБ, ${v.faylov} файлов`];
  if (s.rost === null) str.push('Прошлого отчёта нет — сравнение со следующего выпуска.');
  else str.push(`К прошлому выпуску: ${s.rost >= 0 ? '+' : ''}${s.rost.toFixed(1)} % (тревога — больше ${porog} %).`);
  if (s.vyrosli.length) {
    str.push('', 'Выросли (от 1 МБ):', '', '| папка | было, МБ | стало, МБ | прирост, МБ |', '|---|---:|---:|---:|');
    for (const r of s.vyrosli.slice(0, 20)) str.push(`| ${r.papka} | ${mb(r.bylo)} | ${mb(r.stalo)} | +${mb(r.stalo - r.bylo)} |`);
  }
  str.push('', 'Самые тяжёлые папки:', '', '| папка | МБ |', '|---|---:|');
  for (const [k, b] of Object.entries(v.papki).sort((a, b) => b[1] - a[1]).slice(0, 25)) str.push(`| ${k} | ${mb(b)} |`);
  str.push('', 'По типам файлов:', '', '| тип | МБ |', '|---|---:|');
  for (const [k, b] of Object.entries(v.tipy).sort((a, b) => b[1] - a[1]).slice(0, 12)) str.push(`| ${k} | ${mb(b)} |`);
  return str.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = process.argv.slice(2);
  const opc = (n, d) => { const i = arg.indexOf(n); return i >= 0 ? arg[i + 1] : d; };
  const koren = arg[0] && !arg[0].startsWith('--') ? arg[0] : 'dist';
  const porog = Number(opc('--porog', '10'));
  const fProshlyy = opc('--proshlyy');
  const fVyhod = opc('--vyhod', 'ves-sborki.json');
  if (!fs.existsSync(koren)) { console.error(`ves-sborki: нет папки ${koren}`); process.exit(1); }
  const v = vzvesit(koren);
  let proshlyy = null;
  if (fProshlyy && fs.existsSync(fProshlyy)) {
    try { proshlyy = JSON.parse(fs.readFileSync(fProshlyy, 'utf8')); } catch { console.log(`ves-sborki: ${fProshlyy} не читается — сравнения нет`); }
  }
  const s = sravnit(v, proshlyy, porog);
  fs.writeFileSync(fVyhod, JSON.stringify({ ...v, kommit: process.env.GITHUB_SHA || '', data: new Date().toISOString() }, null, 1));
  const tekst = otchet(v, s, porog);
  console.log(tekst);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, tekst + '\n');
  if (s.trevoga) {
    const perechen = s.vyrosli.slice(0, 10).map((r) => `${r.papka} +${mb(r.stalo - r.bylo)} МБ`).join(', ') || 'рост мелкими папками';
    const stroka = `сборка выросла на ${s.rost.toFixed(1)} % за выпуск (${mb(proshlyy.itogo)} → ${mb(v.itogo)} МБ): ${perechen}`;
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `trevoga=${stroka}\n`);
    console.log(`::error::ves-sborki: ${stroka}`);
    process.exit(2);
  }
}
