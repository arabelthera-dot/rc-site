// Подкаст-лента /podkast.xml из аудиогидов дней (п.504, Р746): RSS 2.0 + теги itunes (их читают ВК Подкасты, Звук)
// и Яндекса (yandex:*, Яндекс Музыка). Выпуск — готовый день (есть хук или текст, как в /rss.xml), у которого гид уже
// на сайте: файл гида ищет тот же proverit() замка медиа (scripts/media-dnya.mjs) в public/ — своего поиска нет.
// Заголовок — название дня, описание — хук, enclosure — mp3 гида с длиной файла, guid — адрес страницы дня,
// pubDate — дата дня в 2027 (09:00 по Москве). Обложка 3000×3000 — знак проекта public/icon-512.png, увеличенный sharp.
// Флаг podkast в src/data/nastroyki.json: false — шаг спит, ленты в dist нет (откат = false).
// Дни из карточек dni-shablon (адрес den, Р909 п.27: страницы без full-pages, напр. искусство 01-01) — при флаге
// podkast_kartochki: тот же отбор kartochki() (схема + выход дня), что у сайта; название и хук — из ядра days/*.json,
// mp3 — audioguide.audioSrc карточки, длительность — mp3Sek по самому файлу. День уже из full-pages второй раз не берётся.
// mp3 гидов в хранилище (Р998, 03.12.2026): при MEDIA_AUDIO (ставит deploy.yml, шаг «mp3 в хранилище», только при удачной
// закачке) enclosure ведёт на MEDIA_BASE — scripts/media-base.mjs убирает эти mp3 из dist. Откат — опустошить vars.MEDIA_AUDIO.
// Ленты языков (п.26–27 плана, r1109): при флаге podkast_yazyki — /<код>/podkast.xml из гидов на языке
// src/data/audiogid-yazyki/<код>/<музей>/<ММ-ДД>-<код>.yaml (scripts/audiogid-yazyki.mjs, mp3 — облако rc-rolik). Выпуск — карточка
// с таким гидом, mp3 которого уже в public/, и переводом дня (src/data/perevod: head.title, lead.hook); ссылка — переводная
// страница дня. Шапка канала — строки языка portalImya и podkastOpis (src/data/stroki). Нет выпусков у языка — ленты нет.
// Запуск после astro build: node scripts/podkast.mjs --proba && node scripts/podkast.mjs --dist dist
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { proverit } from './media-dnya.mjs';
import { failPublic } from '../src/lib/den-obshchee.mjs';
import { mp3Sek } from '../src/lib/mp3-sek.mjs';
import YAML from 'yaml';
import { PAPKA_DNYA, chitat } from '../src/lib/perevod-papki.mjs';
import { stroka } from '../src/lib/yazyki.mjs';

const args = process.argv.slice(2);
const DIST = args.includes('--dist') ? args[args.indexOf('--dist') + 1] : 'dist';
const SITE = 'https://russian-civilization.ru';
const OBLOZHKA = 'podkast-oblozhka.jpg';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cdata = (s) => `<![CDATA[${String(s).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
// Модуль можно подключить (vypuski, lenta, xmlOk) без запуска главной части.
const MAIN = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
const LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const vypusk = (muzey, key, d, sek, rel, root) => {
  const m = +key.slice(0, 2) - 1;
  const den = Math.min(+key.slice(3), LEN[m]);
  return {
    muzey, key, title: d.title, hook: d.hook || d.gist, sek,
    url: `/${rel}`, dlina: fs.statSync(path.join(root, rel)).size,
    link: `${SITE}/muzei/${muzey}/den/${key}/`,
    date: new Date(Date.UTC(2027, m, den, 6, 0, 0)),
  };
};
const yadro = (days, muzey, key) => {
  const dj = path.join(days, muzey, `${key}.json`);
  if (!fs.existsSync(dj)) return null;
  const d = JSON.parse(fs.readFileSync(dj, 'utf8'));
  return (d.hook || d.gist) && d.title ? d : null;
};

// Выпуски: full — src/data/full-pages, days — src/content/days, root — public/ (там mp3 гидов),
// kartochki — карточки dni-shablon (kartochki() из src/lib/dni-shablon.mjs) или [] при выключенном podkast_kartochki.
export function vypuski({ full, days, root, kartochki = [] }) {
  const out = [];
  for (const muzey of fs.readdirSync(full).sort()) {
    for (const f of fs.readdirSync(path.join(full, muzey)).filter((x) => /^\d\d-\d\d\.html$/.test(x)).sort()) {
      const key = f.slice(0, 5);
      const d = yadro(days, muzey, key);
      if (!d) continue;
      const html = fs.readFileSync(path.join(full, muzey, f), 'utf8');
      const r = proverit(html, muzey, root);
      if (r.ag.length || !r.agFayl) continue;
      out.push(vypusk(muzey, key, d, r.agSek, r.agFayl, root));
    }
  }
  const est = new Set(out.map((v) => `${v.muzey}/${v.key}`));
  for (const k of kartochki.filter((k) => k.adres === 'den' && k.audioguide?.audioSrc && !est.has(`${k.muzei}/${k.key}`))) {
    const d = yadro(days, k.muzei, k.key);
    if (!d) continue;
    const rel = path.posix.relative('public', failPublic(k.muzei, k.audioguide.audioSrc));
    const f = path.join(root, rel);
    if (!fs.existsSync(f)) { console.log(`::warning::podkast ${k.muzei}/${k.key}: нет файла гида ${rel} — выпуска нет`); continue; }
    const sek = mp3Sek(fs.readFileSync(f));
    if (!sek) { console.log(`::warning::podkast ${k.muzei}/${k.key}: ${rel} не mp3 — выпуска нет`); continue; }
    out.push(vypusk(k.muzei, k.key, d, sek, rel, root));
  }
  return out.sort((a, b) => b.date - a.date || a.link.localeCompare(b.link));
}

// Выпуски языка code: gidy — src/data/audiogid-yazyki, perevod — src/data/perevod, root — public/.
export function vypuskiYazyka({ kartochki, root, code, gidy = 'src/data/audiogid-yazyki', perevod = PAPKA_DNYA }) {
  const out = [];
  for (const k of kartochki.filter((k) => k.adres === 'den')) {
    const y = path.join(gidy, code, k.muzei, `${k.key}-${code}.yaml`);
    if (!fs.existsSync(y)) continue;
    const src = YAML.parse(fs.readFileSync(y, 'utf8'))?.audioguide?.audioSrc;
    const p = chitat(perevod, `${k.muzei}-${k.key}`)?.[code] ?? {};
    if (!src || !p['head.title'] || !p['lead.hook']) continue;
    const rel = path.posix.relative('public', failPublic(k.muzei, src));
    const f = path.join(root, rel);
    if (!fs.existsSync(f)) continue;
    const sek = mp3Sek(fs.readFileSync(f));
    if (!sek) { console.log(`::warning::podkast ${code} ${k.muzei}/${k.key}: ${rel} не mp3 — выпуска нет`); continue; }
    out.push({ ...vypusk(k.muzei, k.key, { title: p['head.title'], hook: p['lead.hook'] }, sek, rel, root),
      link: `${SITE}/${code}/muzei/${k.muzei}/den/${k.key}/` });
  }
  return out.sort((a, b) => b.date - a.date || a.link.localeCompare(b.link));
}

const hms = (s) => { s = Math.round(s || 0); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map((x) => String(x).padStart(2, '0')).join(':'); };

export function lenta(items, audioBase = SITE, code = 'ru') {
  const ru = code === 'ru';
  const opis = ru ? 'Аудиогиды дней города-музея «Русская цивилизация»: каждый день — победа, открытие или первенство русских, рассказ на несколько минут.' : stroka(code, 'podkastOpis');
  const imya = ru ? 'Русская цивилизация' : stroka(code, 'portalImya');
  const doma = ru ? `${SITE}/` : `${SITE}/${code}/`;
  const obl = `${SITE}/${OBLOZHKA}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:yandex="http://news.yandex.ru" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${esc(imya)}</title>
<link>${doma}</link>
<atom:link href="${doma}podkast.xml" rel="self" type="application/rss+xml"/>
<description>${esc(opis)}</description>
<language>${code}</language>
<copyright>© ${esc(imya)}</copyright>
<itunes:author>${esc(imya)}</itunes:author>
<itunes:summary>${esc(opis)}</itunes:summary>
<itunes:explicit>false</itunes:explicit>
<itunes:type>episodic</itunes:type>
<itunes:image href="${obl}"/>
<itunes:category text="History"/>
<itunes:owner><itunes:name>${esc(imya)}</itunes:name><itunes:email>info@russian-civilization.ru</itunes:email></itunes:owner>
<image><url>${obl}</url><title>${esc(imya)}</title><link>${doma}</link></image>
<yandex:language>${code}</yandex:language>
${ru ? '<yandex:category>История</yandex:category>\n' : ''}${items.map((v) => `<item>
<title>${esc(v.title)}</title>
<description>${cdata(v.hook)}</description>
<itunes:summary>${esc(v.hook)}</itunes:summary>
<link>${v.link}</link>
<guid isPermaLink="true">${v.link}</guid>
<pubDate>${v.date.toUTCString().replace('GMT', '+0000')}</pubDate>
<enclosure url="${esc(audioBase + encodeURI(v.url))}" length="${v.dlina}" type="audio/mpeg"/>
<itunes:duration>${hms(v.sek)}</itunes:duration>
<itunes:explicit>false</itunes:explicit>
<itunes:episodeType>full</itunes:episodeType>
</item>`).join('\n')}
</channel>
</rss>
`;
}

// Проверка XML без зависимостей: каждый открытый тег закрыт в своём порядке, сущности только известные.
export function xmlOk(xml) {
  const body = xml.replace(/^<\?xml[^>]*\?>/, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(body)) return 'голый &';
  const stek = [];
  for (const m of body.matchAll(/<(\/?)([\w:.-]+)[^>]*?(\/?)>/g)) {
    if (m[3]) continue;
    if (!m[1]) { stek.push(m[2]); continue; }
    if (stek.pop() !== m[2]) return `тег ${m[2]} закрыт не по порядку`;
  }
  return stek.length ? `не закрыт ${stek.join(',')}` : '';
}

async function oblozhka(dist) {
  const sharp = (await import('sharp')).default;
  await sharp('public/icon-512.png').resize(3000, 3000, { kernel: 'lanczos3' }).flatten({ background: '#1a1512' })
    .jpeg({ quality: 90 }).toFile(path.join(dist, OBLOZHKA));
}

if (MAIN && args.includes('--proba')) {
  // Заведомые дни: гид есть → выпуск; нет файла, не готов, гид в игре → не выпуск. Лента — валидный XML, выпусков столько, сколько гидов.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'podkast-proba-'));
  const full = path.join(tmp, 'full/proba'), days = path.join(tmp, 'days/proba'), pub = path.join(tmp, 'public/muzei/proba');
  for (const p of [full, days, pub]) fs.mkdirSync(p, { recursive: true });
  const kadr = Buffer.from([0xff, 0xfb, 0x90, 0x64, ...Array(413).fill(0)]);
  fs.writeFileSync(path.join(pub, 'audio-guide-a-ru.mp3'), Buffer.concat(Array(Math.ceil(60 * 44100 / 1152)).fill(kadr)));
  const ag = (src) => `<section id="audioguide"><audio controls data-guide-audio data-src="${src}"></audio></section>`;
  const den = (key, html, d) => { fs.writeFileSync(path.join(full, `${key}.html`), html); fs.writeFileSync(path.join(days, `${key}.json`), JSON.stringify(d)); };
  den('01-05', ag('audio-guide-a-ru.mp3'), { title: 'Первые в мире & «кавычки» <тег>', hook: 'Хук ]]> с концом CDATA' });
  den('02-29', ag('/muzei/proba/audio-guide-a-ru.mp3'), { title: 'Високосный', hook: 'Хук' });
  den('01-06', ag('net.mp3'), { title: 'Нет файла', hook: 'Хук' });
  den('01-07', ag('audio-guide-a-ru.mp3'), { title: 'Не готов' });
  den('01-08', '<section id="games"><audio data-guide-audio data-src="audio-guide-a-ru.mp3"></audio></section>', { title: 'Гид в игре', hook: 'Хук' });
  // Карточки dni-shablon: гид есть → выпуск; день уже из full-pages → не второй раз; нет файла, не адрес den → не выпуск.
  for (const key of ['01-09', '01-10', '01-11']) fs.writeFileSync(path.join(days, `${key}.json`), JSON.stringify({ title: `Карточка ${key}`, hook: 'Хук' }));
  const kart = [{ muzei: 'proba', key: '01-09', adres: 'den', audioguide: { audioSrc: 'audio-guide-a-ru.mp3' } },
    { muzei: 'proba', key: '01-05', adres: 'den', audioguide: { audioSrc: 'audio-guide-a-ru.mp3' } },
    { muzei: 'proba', key: '01-10', adres: 'den', audioguide: { audioSrc: 'net.mp3' } },
    { muzei: 'proba', key: '01-11', adres: 'den-shablon', audioguide: { audioSrc: 'audio-guide-a-ru.mp3' } }];
  const v = vypuski({ full: path.join(tmp, 'full'), days: path.join(tmp, 'days'), root: path.join(tmp, 'public') });
  const vk = vypuski({ full: path.join(tmp, 'full'), days: path.join(tmp, 'days'), root: path.join(tmp, 'public'), kartochki: kart });
  const xml = lenta(v);
  const bez = xmlOk(lenta([]));
  const oshibki = [];
  if (v.length !== 2) oshibki.push(`выпусков ${v.length}, ждали 2`);
  if (vk.length !== 3 || !vk.some((x) => x.key === '01-09' && x.sek > 59 && x.url === '/muzei/proba/audio-guide-a-ru.mp3')) oshibki.push(`с карточками выпусков ${vk.length}, ждали 3 (+01-09)`);
  if (xmlOk(lenta(vk))) oshibki.push(`XML с карточками: ${xmlOk(lenta(vk))}`);
  if ((xml.match(/<item>/g) || []).length !== v.length) oshibki.push('item не равно выпускам');
  if (xmlOk(xml)) oshibki.push(`XML: ${xmlOk(xml)}`);
  if (bez) oshibki.push(`XML пустой ленты: ${bez}`);
  if (!xml.includes('length="' + v[0]?.dlina + '"') || !xml.includes('type="audio/mpeg"')) oshibki.push('нет enclosure с длиной');
  if (!lenta(v, 'https://media.russian-civilization.ru').includes('url="https://media.russian-civilization.ru/muzei/proba/audio-guide-a-ru.mp3"')) oshibki.push('enclosure не на хранилище при MEDIA_AUDIO');
  if (!xml.includes('Mon, 01 Mar 2027') && !xml.includes('Sun, 28 Feb 2027')) oshibki.push('29.02 не зажато в 2027');
  if (xmlOk('<a><b></a></b>') === '' || xmlOk('<a>&</a>') === '') oshibki.push('проверка XML не ловит брак');
  // Гид на языке: yaml + mp3 + перевод → выпуск со ссылкой на переводную страницу; без перевода или без mp3 — нет.
  const gidy = path.join(tmp, 'gidy'), perevod = path.join(tmp, 'perevod');
  fs.mkdirSync(path.join(gidy, 'en/proba'), { recursive: true }); fs.mkdirSync(perevod, { recursive: true });
  fs.copyFileSync(path.join(pub, 'audio-guide-a-ru.mp3'), path.join(pub, 'audio-guide-a-en.mp3'));
  for (const key of ['01-09', '01-10', '01-11']) fs.writeFileSync(path.join(gidy, 'en/proba', `${key}-en.yaml`), `audioguide:\n  audioSrc: ${key === '01-10' ? 'net-en.mp3' : 'audio-guide-a-en.mp3'}\n`);
  fs.writeFileSync(path.join(perevod, 'proba-01-09.json'), JSON.stringify({ en: { 'head.title': 'Card & <one>', 'lead.hook': 'Hook' } }));
  fs.writeFileSync(path.join(perevod, 'proba-01-10.json'), JSON.stringify({ en: { 'head.title': 'No mp3', 'lead.hook': 'Hook' } }));
  const kartY = [...kart, { muzei: 'proba', key: '01-11', adres: 'den', audioguide: { audioSrc: 'audio-guide-a-ru.mp3' } }];
  const ve = vypuskiYazyka({ kartochki: kartY, root: path.join(tmp, 'public'), code: 'en', gidy, perevod });
  const xe = lenta(ve, SITE, 'en');
  if (ve.length !== 1 || ve[0].link !== `${SITE}/en/muzei/proba/den/01-09/` || ve[0].url !== '/muzei/proba/audio-guide-a-en.mp3') oshibki.push(`выпусков языка ${ve.length}, ждали 1 (01-09 на /en/)`);
  if (xmlOk(xe)) oshibki.push(`XML ленты языка: ${xmlOk(xe)}`);
  if (!xe.includes('<language>en</language>') || !xe.includes(`${SITE}/en/podkast.xml`) || xe.includes('yandex:category')) oshibki.push('шапка ленты языка не английская');
  if (lenta(v) !== lenta(v, SITE, 'ru')) oshibki.push('русская лента изменилась');
  fs.rmSync(tmp, { recursive: true, force: true });
  if (oshibki.length) { console.log(`::error::podkast: проба — ${oshibki.join('; ')}`); process.exit(1); }
  console.log(`podkast: проба зелёная (выпусков ${v.length} из 2, с карточками ${vk.length} из 3, языка ${ve.length} из 1, XML цел)`);
  process.exit(0);
}

if (MAIN) {
  const nastroyki = JSON.parse(fs.readFileSync('src/data/nastroyki.json', 'utf8'));
  if (nastroyki.podkast !== true) { console.log('podkast: флаг podkast выключен (src/data/nastroyki.json) — ленты нет'); process.exit(0); }
  const vseKartochki = nastroyki.podkast_kartochki === true || nastroyki.podkast_yazyki === true ? (await import('../src/lib/dni-shablon.mjs')).kartochki() : [];
  const kartochki = nastroyki.podkast_kartochki === true ? vseKartochki : [];
  const items = vypuski({ full: 'src/data/full-pages', days: 'src/content/days', root: 'public', kartochki });
  const audioBase = process.env.MEDIA_AUDIO ? (process.env.MEDIA_BASE || 'https://media.russian-civilization.ru').replace(/\/+$/, '') : SITE;
  const xml = lenta(items, audioBase);
  const bad = xmlOk(xml);
  if (bad) { console.log(`::error::podkast: лента не XML — ${bad}`); process.exit(1); }
  fs.writeFileSync(path.join(DIST, 'podkast.xml'), xml);
  await oblozhka(DIST);
  console.log(`podkast: ${DIST}/podkast.xml — выпусков ${items.length} (столько дней с гидом на сайте)`);
  const papkaGidov = 'src/data/audiogid-yazyki';
  if (nastroyki.podkast_yazyki === true && fs.existsSync(papkaGidov)) {
    for (const code of fs.readdirSync(papkaGidov).sort()) {
      const iy = vypuskiYazyka({ kartochki: vseKartochki, root: 'public', code });
      if (!iy.length) { console.log(`podkast: ${code} — гидов на языке на сайте нет, ленты нет`); continue; }
      const xy = lenta(iy, audioBase, code);
      if (xmlOk(xy)) { console.log(`::error::podkast: лента ${code} не XML — ${xmlOk(xy)}`); process.exit(1); }
      fs.mkdirSync(path.join(DIST, code), { recursive: true });
      fs.writeFileSync(path.join(DIST, code, 'podkast.xml'), xy);
      console.log(`podkast: ${DIST}/${code}/podkast.xml — выпусков ${iy.length}`);
    }
  }
}
