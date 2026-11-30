// Субтитры ролика на языках перевода (Р909 п.28): русские day-<imya>.vtt → day-<imya>.<код>.vtt на языки src/data/yazyki.json,
// переводчик — тот же NLLB-200, что у дня (scripts/perevod-nllb.py). Разбор, предложения и раскладка по времени —
// src/lib/subtitry-yazyki.mjs. Свежий перевод (отпечаток русского файла в NOTE совпадает) не переделывается.
// Запуск: node scripts/subtitry-perevod.mjs [ru.vtt …] — без файлов берёт все русские субтитры роликов музеев MUZEI_SUBTITROV;
// PEREVOD_YAZYKI=en,de — только эти языки. --proverka — без перевода: каждый готовый файл перевода — WebVTT с отпечатком
// своего подлинника, время по порядку и внутри ролика, строка не длиннее предела. Зовёт .github/workflows/subtitry-perevod.yml.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  MUZEI_SUBTITROV, ruVtt, imyaPerevoda, otpechatok, otpechatokFaila, razobratVtt, predlozheniya, razlozhit, sobratVtt,
} from '../src/lib/subtitry-yazyki.mjs';

const args = process.argv.slice(2);
const proverka = args.includes('--proverka');
const yazykiVse = JSON.parse(fs.readFileSync('src/data/yazyki.json', 'utf8')).yazyki.map((y) => y.code).filter((c) => c !== 'ru');
const nuzhno = process.env.PEREVOD_YAZYKI ? process.env.PEREVOD_YAZYKI.split(',').map((s) => s.trim()).filter(Boolean) : yazykiVse;
const chuzhie = nuzhno.filter((c) => !yazykiVse.includes(c));
if (chuzhie.length) throw new Error(`языков ${chuzhie.join(', ')} нет в src/data/yazyki.json`);

const vseRu = () => MUZEI_SUBTITROV.flatMap((m) => {
  const p = `public/muzei/${m}/video`;
  return fs.existsSync(p) ? fs.readdirSync(p).filter(ruVtt).sort().map((f) => path.join(p, f)) : [];
});
const fayly = args.filter((a) => !a.startsWith('--'));
const ru = (fayly.length ? fayly : vseRu()).filter((f) => ruVtt(f) && fs.existsSync(f));

if (proverka) {
  let n = 0;
  const oshibki = [];
  for (const f of ru) {
    const svezh = otpechatok(fs.readFileSync(f, 'utf8'));
    const konec = Math.max(...razobratVtt(fs.readFileSync(f, 'utf8')).map((r) => r.end));
    for (const code of yazykiVse) {
      const p = imyaPerevoda(f, code);
      if (!fs.existsSync(p)) continue;
      const t = fs.readFileSync(p, 'utf8');
      const r = razobratVtt(t);
      const predel = /^(zh|ja|th|my|km)/.test(code) ? 16 : 42;
      if (!t.startsWith('WEBVTT')) oshibki.push(`${p}: не WebVTT`);
      if (otpechatokFaila(p) !== svezh) oshibki.push(`${p}: устарел — подлинник сменился, переведёт машина`);
      if (!r.length) oshibki.push(`${p}: пусто`);
      r.forEach((x, i) => {
        if (x.end <= x.start || (i && x.start < r[i - 1].end) || x.end > konec) oshibki.push(`${p}: строка ${i + 1} — время не по порядку`);
        if ([...x.t].length > predel && x.t.includes(' ')) oshibki.push(`${p}: строка ${i + 1} длиннее ${predel} знаков`);
        if (/[А-Яа-яЁё]/.test(x.t) && !['uk', 'kk'].includes(code)) oshibki.push(`${p}: строка ${i + 1} — кириллица в переводе`);
      });
      n++;
    }
  }
  console.log(`subtitry-perevod --proverka: русских ${ru.length}, переводов ${n}, ошибок ${oshibki.length}`);
  oshibki.forEach((o) => console.log(`  ${o}`));
  process.exit(oshibki.length ? 1 : 0);
}

// что переводить: язык × ролик, у которого перевода нет или он устарел
const raboty = [];
for (const f of ru) {
  const tekst = fs.readFileSync(f, 'utf8');
  const svezh = otpechatok(tekst);
  const pr = predlozheniya(razobratVtt(tekst));
  const kody = nuzhno.filter((c) => otpechatokFaila(imyaPerevoda(f, c)) !== svezh);
  if (pr.length && kody.length) raboty.push({ f, svezh, pr, kody });
}
if (!raboty.length) { console.log(`Субтитры: переводы свежие (роликов ${ru.length}, языков ${nuzhno.length}).`); process.exit(0); }

// одна задача на язык: предложения всех роликов подряд — модель грузится один раз
const kodPerevodchika = (code) => code.split('-')[0];
const zadachi = nuzhno.map((code) => ({ code, teksty: raboty.filter((r) => r.kody.includes(code)).flatMap((r) => r.pr.map((p) => p.t)) }))
  .filter((z) => z.teksty.length);
const otvet = JSON.parse(execFileSync('python3', ['scripts/perevod-nllb.py'], {
  input: JSON.stringify({ zadachi: zadachi.map((z) => ({ code: kodPerevodchika(z.code), teksty: z.teksty })) }),
  maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'],
}).toString());

for (const { code } of zadachi) {
  const perevod = [...otvet[kodPerevodchika(code)]];
  for (const r of raboty.filter((x) => x.kody.includes(code))) {
    const repliki = [];
    r.pr.forEach((p, i) => {
      const t = perevod.shift() || '';
      const start = Math.max(p.start, repliki.at(-1)?.end ?? 0); // русские строки бывают внахлёст на 1 мс
      if (t.trim() && p.end > start) repliki.push(...razlozhit(t.trim(), start, p.end, code));
      else if (!t.trim()) console.log(`  ${r.f} ${code}: предложение ${i + 1} без перевода — пропущено`);
    });
    const kuda = imyaPerevoda(r.f, code);
    fs.writeFileSync(kuda, sobratVtt(repliki, code, r.svezh));
    console.log(`${kuda}: предложений ${r.pr.length}, строк ${repliki.length}`);
  }
}
