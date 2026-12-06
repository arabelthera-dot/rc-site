// П.2 описи разбора заплаток (Р1035, 05.12.2026): открываются ли ролик и mp3 одного дня на медиа-адресе (MEDIA_BASE)
// у зрителей из разных сетей. Раз в час (.github/workflows/media-dostup.yml): ролик и mp3 берутся с живой страницы дня
// (не вписаны в код — сменится файл, проверка пойдёт за страницей), запрос к ним напрямую с машины GitHub и через
// Globalping из России (домашние сети и дата-центры), Германии, США, Турции. Ответ не 200/206 или сертификат не принят —
// провал точки. Провал — повтор через PAUZA секунд; всё ещё провал — одно сообщение «сбой» в чат сторожа
// (тот же бот и чат, что storozh.yml), до восстановления молчит; поднялось — «снова открывается».
// Globalping не ответил сам (лимит, сбой API) — это не провал медиа: строка-предупреждение, решает прямая точка.
// Запуск: node scripts/storozh/media-tochki.mjs   (PROBA=true — только пробное сообщение)
import fs from 'node:fs';

const STRANICA = process.env.STRANICA || 'https://russian-civilization.ru/muzei/izobreteniya/den/01-01/';
const MEDIA = (process.env.MEDIA_BASE || 'https://media.russian-civilization.ru').replace(/\/+$/, '');
const PAUZA = Number(process.env.PAUZA ?? 60);
const API = 'https://api.globalping.io/v1/measurements';
const TOCHKI = [
  { magic: 'RU+eyeball-network', limit: 2 }, { country: 'RU', limit: 1 },
  { country: 'DE', limit: 1 }, { country: 'US', limit: 1 }, { country: 'TR', limit: 1 },
];
const ZAPUSK = `${process.env.GITHUB_SERVER_URL ?? ''}/${process.env.GITHUB_REPOSITORY ?? ''}/actions/runs/${process.env.GITHUB_RUN_ID ?? ''}`;
const SVODKA = process.env.GITHUB_STEP_SUMMARY;
const METKA = '.storozh-media/lezhit';
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));
const svodka = (s) => { console.log(s); if (SVODKA) fs.appendFileSync(SVODKA, s + '\n'); };

async function shli(text) {  // Telegram; нет секрета — спит
  const { TG_BOT_TOKEN: tok, TG_STOROZH_CHAT: chat } = process.env;
  if (!tok || !chat) return console.log(`спит: нет секрета (TG_BOT_TOKEN / TG_STOROZH_CHAT) — не отправлено: ${text}`);
  const r = await fetch(`https://api.telegram.org/bot${tok}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
  }).catch((e) => ({ ok: false, status: e.message }));
  console.log(r.ok ? `отправлено: ${text}` : `::warning::Telegram не принял сообщение (${r.status})`);
}

async function adresa() {  // первый ролик и первый mp3 медиа-адреса на странице дня
  const html = await (await fetch(STRANICA, { signal: AbortSignal.timeout(30000) })).text();
  const esc = MEDIA.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const naiti = (ext) => html.match(new RegExp(`${esc}/[^"'\\s)?#<>]+\\.${ext}`))?.[0];
  return { rolik: naiti('mp4'), mp3: naiti('mp3') };
}

async function pryamo(url) {  // с машины GitHub; fetch проверяет сертификат сам
  try {
    const r = await fetch(url, { headers: { range: 'bytes=0-1023' }, signal: AbortSignal.timeout(25000) });
    await r.body?.cancel();
    return r.status === 200 || r.status === 206 ? null : `${r.status}`;
  } catch (e) { return e.cause?.code || e.message; }
}

async function globalping(url) {  // [{kto, oshibka}] или null, если замер не состоялся
  const u = new URL(url);
  try {
    const r = await fetch(API, {
      method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'rc-site-media-dostup' },
      body: JSON.stringify({
        type: 'http', target: u.hostname, inProgressUpdates: false, locations: TOCHKI,
        measurementOptions: { protocol: 'HTTPS', request: { method: 'HEAD', path: u.pathname } },
      }),
    });
    if (!r.ok) { console.log(`::warning::Globalping ${r.status}: ${(await r.text()).slice(0, 200)}`); return null; }
    const { id } = await r.json();
    for (let i = 0; i < 30; i++) {
      await pauza(2000);
      const m = await (await fetch(`${API}/${id}`)).json();
      if (m.status === 'in-progress') continue;
      return (m.results ?? []).map(({ probe: p = {}, result: x = {} }) => {
        const ok = x.status === 'finished' && x.statusCode >= 200 && x.statusCode < 400 && x.tls?.authorized !== false;
        return { kto: `${p.country} ${p.city ?? ''} (${p.network ?? ''})`,
          oshibka: ok ? null : x.statusCode ? `${x.statusCode}${x.tls?.authorized === false ? ', сертификат' : ''}` : (x.rawOutput || x.status || '').slice(0, 80) };
      });
    }
    console.log(`::warning::Globalping ${id}: замер не закончился за минуту`);
  } catch (e) { console.log(`::warning::Globalping недоступен: ${e.message}`); }
  return null;
}

async function zamer(a) {  // строки провалов; пусто — всё открывается
  const upali = [];
  for (const [chto, url] of [['ролик', a.rolik], ['mp3', a.mp3]]) {
    const p = await pryamo(url);
    svodka(`- ${chto} напрямую (GitHub, США): ${p ? `❌ ${p}` : '✅'}`);
    if (p) upali.push(`${chto} напрямую → ${p}`);
    const g = await globalping(url);
    if (!g) { svodka(`- ${chto} через Globalping: замер не состоялся (не провал медиа)`); continue; }
    for (const t of g) {
      svodka(`- ${chto} ${t.kto}: ${t.oshibka ? `❌ ${t.oshibka}` : '✅'}`);
      if (t.oshibka) upali.push(`${chto} ${t.kto} → ${t.oshibka}`);
    }
  }
  return upali;
}

if (process.env.PROBA === 'true') {
  await shli(`🔴 ПРОБА: ролик и mp3 на ${MEDIA} не открываются (пробное сообщение, ничего не трогали). Запуск: ${ZAPUSK}`);
  process.exit(0);
}

fs.mkdirSync('.storozh-media', { recursive: true });
svodka(`### Медиа-адрес ${MEDIA} — ролик и mp3 дня ${STRANICA}`);
let a, upali;
try {
  a = await adresa();
  if (!a.rolik || !a.mp3) upali = [`на странице дня нет ${!a.rolik ? 'ролика' : ''}${!a.rolik && !a.mp3 ? ' и ' : ''}${!a.mp3 ? 'mp3' : ''} с ${MEDIA}`];
} catch (e) { svodka(`::warning::страница дня не открылась (${e.message}) — это забота storozh.yml, медиа не меряю`); process.exit(0); }
if (!upali) {
  svodka(`ролик: ${a.rolik}\nmp3: ${a.mp3}\n`);
  upali = await zamer(a);
  if (upali.length) {
    svodka(`\nпервый провал (${upali.length}) — повтор через ${PAUZA} с`);
    await pauza(PAUZA * 1000);
    upali = await zamer(a);
  }
}

if (upali.length) {
  svodka(`\n### 🔴 Медиа не открывается\n${upali.join('\n')}`);
  if (!fs.existsSync(METKA)) {
    await shli(`🔴 Сбой медиа: ${a?.rolik && a?.mp3 ? `ролик или mp3 дня не открывается два раза подряд (с перерывом в ${PAUZA} с)` : 'ссылок на медиа нет на странице дня'}.\n${upali.join('\n')}\nСтраница: ${STRANICA}\nЗапуск: ${ZAPUSK}`);
    fs.writeFileSync(METKA, new Date().toISOString());
  } else console.log(`о сбое уже сообщали (${fs.readFileSync(METKA, 'utf8')}) — молчу до восстановления`);
} else {
  svodka('\n### 🟢 Ролик и mp3 открываются из всех точек');
  if (fs.existsSync(METKA)) {
    await shli(`🟢 Медиа снова открывается: ${MEDIA} (не открывался с ${fs.readFileSync(METKA, 'utf8')} UTC).`);
    fs.rmSync(METKA);
  }
}
