#!/usr/bin/env node
// Проверка сертификатов источников (Р323, 28.10): посетителя не отправляем на страницу с предупреждением браузера.
// Собирает адреса source_url (блок «Документ»), source (строка «Источник») и ссылок href из src/content и src/data/full-pages,
// проверяет сертификат каждого сайта обычной проверкой node tls (как Chrome/Safari без российского корня).
// Не прошёл — сайт попадает в src/data/tls-nedoverie.json, а из него в список RU_CA движка dist/assets/museum-proof.js
// (src/integrations/tls-ru-ca.mjs):
// блок показывает реквизиты документа текстом, ссылку подписывает «сайт архива — откроется в Яндекс Браузере».
// Выключить: PROVERKA_TLS=0. Нет сети / сайт не ответил — прежняя запись сайта сохраняется, сборка не падает.
// Р531 (п. 15 аудита r530): файл — выход сборки, в git его нет (.gitignore), public/ скрипт не трогает —
// сборка не оставляет грязную копию. Как в мире: generated files are build outputs, not sources.
// Р1129 (07.12.2026): память между сборками — node_modules/.cache/rc-tls/pamyat.json (actions/cache в deploy.yml и
// proverka.yml, как кэш og и картинок). Сайт, проверенный за последние 7 дней, заново не опрашивается; не ответивший —
// 1 день. Прежде каждая сборка опрашивала все 615 сайтов — 21 с (47837573430). Заново все: PROVERKA_TLS_ZANOVO=1.
import fs from 'node:fs';
import path from 'node:path';
import tls from 'node:tls';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'src/data/tls-nedoverie.json');
const PUSTO = { _: 'Сайты источников, чей сертификат не проходит обычную проверку TLS; пишет scripts/proverka-tls.mjs', hosts: {} };
if (process.env.PROVERKA_TLS === '0') {
  // файл нужен импорту src/lib/kalendar.ts — без проверки пишем пустой, прежний не трогаем
  if (!fs.existsSync(OUT)) fs.writeFileSync(OUT, JSON.stringify(PUSTO, null, 1) + '\n');
  console.log('proverka-tls: выключена (PROVERKA_TLS=0)'); process.exit(0);
}

const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(json|ya?ml|html)$/.test(e.name)) files.push(p); } };
walk(path.join(ROOT, 'src/content')); walk(path.join(ROOT, 'src/data/full-pages'));
const RE = /(?:\\?"?(?:source(?:_url)?|href)\\?"?\s*:\s*\\?"?[^\n"]*?|href=\\?["'])(https?:\/\/[^/\s"'\\:]+)/g;
const hosts = new Set();
for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(RE)) hosts.add(new URL(m[1]).hostname.replace(/^www\./, ''));

const CERT = /CERT|SELF_SIGNED|UNABLE_TO|VERIFY|ERR_TLS|HOSTNAME/i;
const check = (host) => new Promise((res) => {
  const s = tls.connect({ host, port: 443, servername: host, timeout: 8000 }, () => { s.destroy(); res({ host, ok: true }); });
  s.on('timeout', () => { s.destroy(); res({ host, ok: null, error: 'timeout' }); });
  s.on('error', (e) => res({ host, ok: CERT.test(e.code || '') ? false : null, error: e.code || e.message }));
});
// Кто выдал сертификат: российский госцентр (НУЦ Минцифры) — Яндекс Браузер его знает, остальные браузеры нет.
const issuer = (host) => new Promise((res) => {
  const s = tls.connect({ host, port: 443, servername: host, timeout: 8000, rejectUnauthorized: false }, () => {
    const c = s.getPeerCertificate(); s.destroy(); res((c && c.issuer && (c.issuer.CN || c.issuer.O)) || ''); });
  s.on('timeout', () => { s.destroy(); res(''); }); s.on('error', () => res(''));
});

const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { hosts: {} };
const out = { ...PUSTO, hosts: {} };
const today = new Date().toISOString().slice(0, 10);
const PAMYAT = process.env.PROVERKA_TLS_PAMYAT || path.join(ROOT, 'node_modules/.cache/rc-tls/pamyat.json');
const SROK = { true: 7, false: 7, null: 1 }; // дней: прошёл, не прошёл, не ответил
let pamyat = {};
try { if (process.env.PROVERKA_TLS_ZANOVO !== '1') pamyat = JSON.parse(fs.readFileSync(PAMYAT, 'utf8')); } catch { pamyat = {}; }
const dney = (d) => (Date.parse(today) - Date.parse(d)) / 864e5;
const svezhee = (h) => pamyat[h] && dney(pamyat[h].checked) < SROK[pamyat[h].ok];
const izPamyati = [...hosts].filter(svezhee);
const zanovo = [...hosts].filter((h) => !svezhee(h));
for (const h of izPamyati) if (pamyat[h].zapis) out.hosts[h] = pamyat[h].zapis;
for (const r of await Promise.all(zanovo.sort().map(check))) {
  const bylo = pamyat[r.host]?.zapis || prev.hosts[r.host];
  if (r.ok === null) pamyat[r.host] = { ok: null, checked: today, ...(bylo ? { zapis: bylo } : {}) };
  if (r.ok === true) pamyat[r.host] = { ok: true, checked: today };
  if (r.ok === false) {
    const iss = await issuer(r.host);
    // издатель не узнан (сайт оборвал второе соединение) — вид записи прежний, иначе сайт выпадет из RU_CA
    const kind = iss ? (/Russian Trusted/i.test(iss) ? 'ru-ca' : 'other') : (bylo?.kind || 'other');
    out.hosts[r.host] = { kind, error: r.error, issuer: iss || bylo?.issuer || '', checked: today };
    pamyat[r.host] = { ok: false, checked: today, zapis: out.hosts[r.host] };
  }
  else if (r.ok === null && bylo) out.hosts[r.host] = bylo;
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
fs.mkdirSync(path.dirname(PAMYAT), { recursive: true });
fs.writeFileSync(PAMYAT, JSON.stringify(pamyat) + '\n');
console.log(`proverka-tls: из памяти ${izPamyati.length}, опрошено ${zanovo.length}`);
const list = Object.keys(out.hosts).filter((h) => out.hosts[h].kind === 'ru-ca').sort();
const other = Object.keys(out.hosts).filter((h) => out.hosts[h].kind !== 'ru-ca');
console.log(`proverka-tls: сайтов ${hosts.size}; сертификат НУЦ Минцифры — ${list.length}${list.length ? ': ' + list.join(', ') : ''}`);
if (other.length) console.log(`proverka-tls: ВНИМАНИЕ, сертификат не проходит по другой причине: ${other.map((h) => `${h} (${out.hosts[h].error})`).join(', ')}`);
// Итог записан. Незавершённые поиски имён (dns.lookup в пуле потоков) таймаут сокета не отменяет — в CI процесс
// висел после итога 2–3 минуты (прогон 44323712445); выходим явно, как велит документация Node для CLI.
process.exit(0);
