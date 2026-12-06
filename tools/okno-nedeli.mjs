// Окно недели (Р975 п.26): одна страница-обзор превью заявки — по каждому дню диапазона блок с датой,
// обложкой, заголовком, хуком, ссылкой на превью заявки и на живую страницу, и «отличия» заявки против живого
// сайта строками «было → стало» (день, которого на живом нет, — «новый день»).
// Образец — обзор изменённых страниц в Chromatic (https://www.chromatic.com/docs/review/) и список изменённых
// страниц deploy preview Netlify (https://docs.netlify.com/site-deploys/deploy-previews/).
// Сравнивается готовая сборка заявки (dist) с живым https://russian-civilization.ru: страница дня
// (заголовок, дата, хук, обложка, «За 2 минуты», факты, прочий текст) и карточка дня в календаре музея.
// Ничего не проверяет и не держит заявку — только показывает.
// Запуск: node tools/okno-nedeli.mjs --dist dist --out vyrez/prevyu/pr-2120/okno --prefix /rc-museum-preview/prevyu/pr-2120 \
//   --adres https://arabelthera-dot.github.io --pr 2120 --okno iskusstvo:01-01..01-09 [--okno …] [--stranicy stranicy.txt]
import fs from 'node:fs';
import path from 'node:path';

const ZHIVOY = 'https://russian-civilization.ru';
// Р975 п.27: ответ Сергея по дню — в его Телеграм-чат с Джарвисом (@AI_Sergobot), вход в GitHub не нужен.
// Ссылка t.me/<бот>?text= открывает чат с готовой строкой (https://core.telegram.org/api/links#public-username-links);
// строку «окно N музей ММ-ДД: …» ловит ~/workspace/tools/okno-otvet.py и пишет комментарием в заявку N.
const BOT = 'AI_Sergobot';
const MESYAC = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

function argi(argv) {
  const o = { dist: 'dist', out: 'okno', prefix: '', adres: '', pr: '', sha: '', okno: [], stranicy: '', bot: BOT };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--okno') o.okno.push(argv[++i]);
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  o.prefix = o.prefix.replace(/\/+$/, '');
  return o;
}

// Строка ответа Сергея по дню и ссылки-кнопки (Р975 п.27). Формат держит ~/workspace/tools/okno-otvet.py.
export function strokaOtveta(pr, muzey, d) { return `окно ${pr} ${muzey} ${d}`; }
export function ssylkaBota(bot, tekst) { return `https://t.me/${bot}?text=${encodeURIComponent(tekst)}`; }
export function knopki(bot, pr, muzey, d) {
  if (!pr || !bot) return '';
  const s = strokaOtveta(pr, muzey, d);
  return `<form class="otvet" action="https://t.me/${ekr(bot)}" method="get" target="_blank" data-stroka="${ekr(s)}">
<a class="prinyat" href="${ekr(ssylkaBota(bot, `${s}: принято`))}" target="_blank" rel="noopener">Принять</a>
<input name="text" placeholder="что поправить" aria-label="Правка по дню ${ekr(d)}" value="">
<button type="submit">Правка</button></form>`;
}

// «iskusstvo:01-01..01-09» → [{muzey, dni:['01-01',…]}]; високосный год — чтобы 02-29 был в диапазоне.
export function dniOkna(s) {
  const m = /^([a-z-]+):(\d{2})-(\d{2})(?:\.\.(\d{2})-(\d{2}))?$/.exec(s.trim());
  if (!m) throw new Error(`okno-nedeli: диапазон «${s}» — нужно музей:ММ-ДД..ММ-ДД`);
  const ot = new Date(Date.UTC(2024, +m[2] - 1, +m[3]));
  const po = new Date(Date.UTC(2024, +(m[4] ?? m[2]) - 1, +(m[5] ?? m[3])));
  const dni = [];
  for (let d = ot; d <= po && dni.length < 31; d = new Date(d.getTime() + 864e5)) {
    dni.push(`${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`);
  }
  return { muzey: m[1], dni };
}

const SUSHCH = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…' };
const razv = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (v, k) =>
  k[0] === '#' ? String.fromCodePoint(k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : +k.slice(1)) : SUSHCH[k.toLowerCase()] ?? v);
const tekst = (h) => razv(String(h ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const ekr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function pervyy(h, re) { const m = re.exec(h); return m ? tekst(m[1]) : ''; }

// Поля страницы дня из html (сборки заявки или живого сайта).
export function polyaStranicy(h) {
  const bez = h.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ');
  const scena = /<img\b[^>]*class="[^"]*\bscene\b[^"]*"[^>]*>/i.exec(h)?.[0] ?? '';
  const og = /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i.exec(h)?.[1] ?? '';
  const dm = /<ol class="dm-fakty">([\s\S]*?)<\/ol>/i.exec(bez)?.[1] ?? '';
  const fakty = /id="fakty"[\s\S]*?<ol\b[^>]*>([\s\S]*?)<\/ol>\s*<\/div>/i.exec(bez)?.[1] ?? '';
  // текст факта — заголовок в summary без подписи «Узнать подробнее / Свернуть»
  const zagFaktov = [...fakty.matchAll(/<summary>([\s\S]*?)<\/summary>/gi)]
    .map((m) => tekst(m[1].replace(/<span class="more-lbl">[\s\S]*?<\/span><\/span>/i, '')));
  const abzacy = [...bez.matchAll(/<(p|h[1-6]|blockquote|figcaption)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    // «Проверено: <дата>» меняется при каждой сборке — это не отличие дня
    .map((m) => tekst(m[2])).filter((t) => t.length > 2 && !/^Проверено:/.test(t));
  return {
    zagolovok: pervyy(bez, /<h1\b[^>]*>([\s\S]*?)<\/h1>/i),
    data: pervyy(bez, /<div class="date-chip">([\s\S]*?)<\/div>/i),
    huk: pervyy(bez, /<p class="hook">([\s\S]*?)<\/p>/i),
    oblozhka: /\bsrc="([^"]+)"/.exec(scena)?.[1] || og,
    oblozhkaAlt: razv(/\balt="([^"]*)"/.exec(scena)?.[1] ?? ''),
    dveMinuty: [...dm.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => tekst(m[1])),
    fakty: zagFaktov,
    abzacy,
  };
}

// Карточки дней календаря музея: объект {"ММ-ДД":{"t":…,"y":…,"d":…}} в html страницы музея.
export function kartochki(h) {
  const k = {};
  for (const m of h.matchAll(/"(\d{2}-\d{2})":\{"t":/g)) {
    let i = m.index + m[0].length - 5, gl = 0, vStr = false;
    for (let j = i; j < h.length; j++) {
      const c = h[j];
      if (vStr) { if (c === '\\') j++; else if (c === '"') vStr = false; continue; }
      if (c === '"') vStr = true;
      else if (c === '{') gl++;
      else if (c === '}' && --gl === 0) {
        try { const o = JSON.parse(h.slice(i, j + 1)); k[m[1]] ??= { t: tekst(o.t), y: String(o.y ?? ''), d: tekst(o.d) }; } catch { /* не объект */ }
        break;
      }
    }
  }
  return k;
}

const imyaFayla = (u) => decodeURIComponent(String(u).split(/[?#]/)[0].split('/').pop() || '');

// Отличия заявки против живого: строки {chto, bylo, stalo}.
export function otlichiya(zh, pr, kZh, kPr) {
  const o = [];
  // Точка или пробел в конце — не отличие дня (01-01: хук карточки с точкой и без)
  const sut = (x) => String(x ?? '').replace(/[\s.!?…]+$/u, '').replace(/\s+/g, ' ');
  const raz = (chto, a, b) => { if (sut(a) !== sut(b)) o.push({ chto, bylo: a || '—', stalo: b || '—' }); };
  raz('Заголовок', zh.zagolovok, pr.zagolovok);
  raz('Дата', zh.data, pr.data);
  raz('Хук страницы', zh.huk, pr.huk);
  if (imyaFayla(zh.oblozhka) !== imyaFayla(pr.oblozhka)) raz('Обложка', imyaFayla(zh.oblozhka), imyaFayla(pr.oblozhka));
  const spisok = (chto, a, b) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) raz(`${chto} ${i + 1}`, a[i], b[i]);
  };
  spisok('За 2 минуты,', zh.dveMinuty, pr.dveMinuty);
  spisok('Факт', zh.fakty, pr.fakty);
  if (kZh || kPr) {
    raz('Карточка в календаре: заголовок', kZh?.t, kPr?.t);
    raz('Карточка в календаре: год', kZh?.y, kPr?.y);
    raz('Карточка в календаре: хук', kZh?.d, kPr?.d);
  }
  // прочий текст страницы — абзацы, которых нет на другой стороне (без уже показанных полей)
  const uzhe = new Set([zh.zagolovok, pr.zagolovok, zh.huk, pr.huk, zh.data, pr.data, ...zh.dveMinuty, ...pr.dveMinuty, ...zh.fakty, ...pr.fakty]);
  const sZh = new Set(zh.abzacy), sPr = new Set(pr.abzacy);
  const ushli = zh.abzacy.filter((t) => !sPr.has(t) && !uzhe.has(t));
  const prishli = pr.abzacy.filter((t) => !sZh.has(t) && !uzhe.has(t));
  if (ushli.length || prishli.length) {
    const kor = (t) => (t.length > 160 ? t.slice(0, 157) + '…' : t);
    for (let i = 0; i < Math.min(3, Math.max(ushli.length, prishli.length)); i++) {
      o.push({ chto: 'Текст страницы', bylo: ushli[i] ? kor(ushli[i]) : '—', stalo: prishli[i] ? kor(prishli[i]) : '—' });
    }
    const ost = Math.max(ushli.length, prishli.length) - 3;
    if (ost > 0) o.push({ chto: 'Текст страницы', bylo: '', stalo: `и ещё ${ost} абзацев изменено`, odnoy: true });
  }
  return o;
}

async function skachat(u) {
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'rc-okno-nedeli' } });
    return { kod: r.status, html: r.ok ? await r.text() : '' };
  } catch (e) {
    return { kod: 0, html: '', oshibka: e.message };
  }
}

const datSlovami = (d) => `${+d.slice(3)} ${MESYAC[+d.slice(0, 2) - 1]}`;

export async function okno({ dist, out, prefix, adres, pr, sha, okno: diapazony, stranicy, bot = BOT }) {
  const vVyreze = new Set(stranicy && fs.existsSync(stranicy)
    ? fs.readFileSync(stranicy, 'utf8').split('\n').map((s) => s.trim().replace(/^\/+|\/+$/g, '')).filter(Boolean) : []);
  const chitat = (p) => { try { return fs.readFileSync(path.join(dist, p), 'utf8'); } catch { return null; } };
  const bloki = [];
  let vsego = 0, sOtl = 0, novyh = 0;
  for (const s of diapazony) {
    const { muzey, dni } = dniOkna(s);
    const muzPr = chitat(`muzei/${muzey}/index.html`);
    const muzZh = await skachat(`${ZHIVOY}/muzei/${muzey}/`);
    const kPr = muzPr ? kartochki(muzPr) : {}, kZh = kartochki(muzZh.html);
    const nazvanie = tekst(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(muzPr ?? muzZh.html)?.[1]) || muzey;
    bloki.push(`<h2 class="muz">${ekr(nazvanie)}: ${ekr(datSlovami(dni[0]))} — ${ekr(datSlovami(dni.at(-1)))}</h2>`);
    for (const d of dni) {
      vsego++;
      const put = [`muzei/${muzey}/den/${d}`, `muzei/${muzey}/den-shablon/${d}`].find((p) => chitat(`${p}/index.html`) !== null);
      const htmlPr = put ? chitat(`${put}/index.html`) : null;
      const zhivAdres = `${ZHIVOY}/muzei/${muzey}/den/${d}/`;
      const zh = await skachat(zhivAdres);
      const pPr = htmlPr ? polyaStranicy(htmlPr) : null;
      const pZh = zh.html ? polyaStranicy(zh.html) : null;
      const p = pPr ?? pZh;
      let otl;
      if (!pPr && !pZh) otl = [{ chto: '', stalo: 'дня нет ни в заявке, ни на живом сайте', odnoy: true }];
      else if (!pPr) otl = [{ chto: '', stalo: 'в сборке заявки страницы дня нет — на живом есть', odnoy: true }];
      else if (zh.kod === 404) { otl = [{ chto: '', stalo: 'новый день — на живом сайте его ещё нет', odnoy: true }]; novyh++; }
      else if (!pZh) otl = [{ chto: '', stalo: `живая страница не открылась (${zh.kod || zh.oshibka}) — сравнить не с чем`, odnoy: true }];
      else otl = otlichiya(pZh, pPr, kZh[d], kPr[d]);
      if (otl.length) sOtl++;
      const svoy = put && vVyreze.has(put);
      const ssylPr = svoy ? `${adres}${prefix}/${put}/` : '';
      let obl = p?.oblozhka ?? '';
      if (obl.startsWith('/')) obl = (svoy ? prefix : ZHIVOY) + obl;
      const stroki = otl.length
        ? otl.map((x) => x.odnoy
          ? `<li>${x.chto ? `<b>${ekr(x.chto)}:</b> ` : ''}${ekr(x.stalo)}</li>`
          : `<li><b>${ekr(x.chto)}:</b> <span class="bylo">${ekr(x.bylo)}</span> → <span class="stalo">${ekr(x.stalo)}</span></li>`).join('')
        : '<li class="ravno">без отличий — как на живом сайте</li>';
      bloki.push(`<article class="den${otl.length ? ' est' : ''}" id="d-${muzey}-${d}">
<div class="obl">${obl ? `<img src="${ekr(obl)}" alt="${ekr(p?.oblozhkaAlt || p?.zagolovok || '')}" loading="lazy">` : ''}</div>
<div class="tekst"><div class="data">${ekr(p?.data || datSlovami(d))}</div>
<h3>${ekr(p?.zagolovok || '—')}</h3>
<p class="huk">${ekr(p?.huk || '')}</p>
<p class="ssylki">${ssylPr ? `<a href="${ekr(ssylPr)}">Превью заявки</a>` : '<span class="net">превью нет — в заявке день не менялся</span>'} · ${zh.kod === 404 ? '<span class="net">на живом ещё нет</span>' : `<a href="${zhivAdres}">Живая страница</a>`}</p>
<div class="otl-z">Отличия заявки от живого сайта</div><ul class="otl">${stroki}</ul>
${knopki(bot, pr, muzey, d)}</div></article>`);
    }
  }
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Окно недели — заявка №${ekr(pr)}</title>
<style>body{font:16px/1.45 system-ui,sans-serif;margin:0 auto;max-width:1100px;padding:16px;color:#1d1d1f;background:#faf8f3}
h1{font-size:24px;margin:0 0 4px}.pod{color:#666;margin:0 0 16px}h2.muz{font-size:20px;margin:24px 0 8px}
.den{display:grid;grid-template-columns:220px 1fr;gap:16px;background:#fff;border:1px solid #e3ded2;border-left:4px solid #cfc8b8;border-radius:6px;padding:12px;margin:0 0 12px}
.den.est{border-left-color:#b8860b}.obl img{width:100%;height:auto;border-radius:4px}.data{color:#8a6d1d;font-weight:600}
h3{margin:2px 0 6px;font-size:19px}.huk{margin:0 0 8px}.ssylki a{color:#0b57a4}.net{color:#888}
.otvet{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0 0}.otvet .prinyat,.otvet button{font:inherit;padding:8px 16px;border-radius:6px;border:0;cursor:pointer;text-decoration:none}
.otvet .prinyat{background:#16702e;color:#fff}.otvet button{background:#b8860b;color:#fff}.otvet input{font:inherit;flex:1 1 220px;padding:7px 10px;border:1px solid #cfc8b8;border-radius:6px}
.otl-z{font-weight:600;margin:8px 0 2px}.otl{margin:0;padding-left:20px}.bylo{color:#a33;text-decoration:line-through}.stalo{color:#16702e}.ravno{color:#666}
@media(max-width:640px){.den{grid-template-columns:1fr}}</style></head><body>
<h1>Окно недели — заявка №${ekr(pr)}</h1>
<p class="pod">Дней в окне: ${vsego}, с отличиями от живого сайта: ${sOtl}${novyh ? `, новых: ${novyh}` : ''}.${sha ? ` Сборка заявки ${ekr(sha.slice(0, 7))}.` : ''} Сравнение — с https://russian-civilization.ru на момент сборки окна.</p>
${bloki.join('\n')}
${pr && bot ? `<p class="pod">«Принять» и «Правка» открывают чат с Джарвисом в Телеграме с готовой строкой — остаётся нажать «Отправить»; ответ ляжет в заявку №${ekr(pr)} комментарием.</p>
<script>document.querySelectorAll('form.otvet').forEach(function(f){f.addEventListener('submit',function(){var i=f.elements.text;var t=i.value.trim();i.value=f.dataset.stroka+': правка: '+t;setTimeout(function(){i.value=t},0)})})</script>` : ''}
</body></html>\n`;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), html);
  return { vsego, sOtl, novyh };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = argi(process.argv.slice(2));
  if (!a.okno.length) { console.error('okno-nedeli: нет --okno музей:ММ-ДД..ММ-ДД'); process.exit(2); }
  const r = await okno(a);
  console.log(`окно недели: дней ${r.vsego}, с отличиями ${r.sOtl}, новых ${r.novyh} → ${a.out}/index.html`);
}
