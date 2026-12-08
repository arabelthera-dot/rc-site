// Ролик дня в schema.org VideoObject (Р975 п.9; https://schema.org/VideoObject, правила Google:
// https://developers.google.com/search/docs/appearance/structured-data/video). Данные — только то, что уже есть у дня:
// запись выпуска public/video/registry/<музей>/<id>.json (mp4 16:9, обложка, horizontal.sec), заголовок и описание дня.
// Нет поля — нет ключа: duration без horizontal.sec, uploadDate без истории git (мелкий клон) не выдумываются.
// Подключение: Base.astro (дни с DenMedia, пропс den.video) и три шаблона дней (DenIskusstvo, DenIzobreteniya, DenNeSdayutsya).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { adres } from '../../scripts/reestr-rolikov.mjs';

const PUB = path.join(process.cwd(), 'public');
const PAPKA = 'public/video/registry';
// mp4 лежат в хранилище, не на сайте (Р825): contentUrl — от MEDIA_BASE, как у карты видео (src/integrations/karta-volnami.mjs).
const MEDIA_BASE = (process.env.MEDIA_BASE || 'https://media.russian-civilization.ru').replace(/\/+$/, '');

// Дата выхода ролика на сайт — первый коммит файла выпуска (один git log на сборку). Мелкий клон или нет git — пусто.
let daty;
function datyVypuskov() {
  if (daty) return daty;
  daty = new Map();
  try {
    if (execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim() === 'true') return daty;
    const out = execFileSync('git', ['log', '--format=%x1e%cI', '--name-only', '--diff-filter=AMR', '--', PAPKA],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    // git log — новые сверху: последняя встреча файла — его первый коммит.
    for (const rec of out.split('\x1e').slice(1)) {
      const [date, ...files] = rec.split('\n');
      for (const f of files) if (f.endsWith('.json')) daty.set(f.slice(PAPKA.length + 1, -5), date.trim());
    }
  } catch { /* нет git — нет uploadDate */ }
  return daty;
}

/** ISO 8601 длительность из секунд: 51.2 → PT51S, 95 → PT1M35S. */
export const dlitelnost = (sec) => {
  if (!Number.isFinite(sec) || sec <= 0) return undefined;
  const n = Math.round(sec), m = Math.floor(n / 60), s = n % 60;
  return `PT${m ? `${m}M` : ''}${s || !m ? `${s}S` : ''}`;
};

/** VideoObject ролика дня или undefined. klyuch — «<музей>/<id>» выпуска; sayt — абсолютный корень сайта (с base);
 *  oblozhka — абсолютный адрес обложки дня: thumbnailUrl, если у выпуска нет своей обложки (poster). */
export function rolikLd({ klyuch, name, description, sayt, oblozhka, stranica, inLanguage = 'ru' }) {
  if (!klyuch || !name) return undefined;
  const f = path.join(PUB, 'video/registry', `${klyuch}.json`);
  if (!fs.existsSync(f)) return undefined;
  const { horizontal: h, poster } = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (!h?.local) return undefined;
  const abs = (e) => new URL(adres(e, ''), sayt).href;
  const thumbnailUrl = poster?.local ? abs(poster) : oblozhka;
  if (!thumbnailUrl) return undefined; // thumbnailUrl обязателен у Google
  const uploadDate = datyVypuskov().get(klyuch);
  const duration = dlitelnost(h.sec);
  return { '@context': 'https://schema.org', '@type': 'VideoObject', ...(stranica ? { '@id': `${stranica}#rolik` } : {}), name,
    ...(description ? { description } : {}), thumbnailUrl, ...(uploadDate ? { uploadDate } : {}), contentUrl: `${MEDIA_BASE}/${adres(h, '')}`,
    ...(duration ? { duration } : {}), ...(h.w && h.h ? { width: h.w, height: h.h } : {}), encodingFormat: 'video/mp4', inLanguage };
}

/** Шаблоны дней (DenIskusstvo, DenIzobreteniya, DenNeSdayutsya): d.video.klyuch, заголовок og и «История в N секунд»
 *  ролика, описание, обложка og и canonical — из карточки дня; ролика у дня нет — undefined. */
export function rolikShablonaLd({ d, ogTitle, h2, site, base = '/' }) {
  if (!d?.video?.klyuch) return undefined;
  const sayt = new URL(base, site).href;
  const og = d.head?.og?.image;
  return rolikLd({ klyuch: d.video.klyuch, name: [ogTitle, h2].filter(Boolean).join('. '), description: d.head?.description,
    sayt, oblozhka: og ? new URL(og, sayt).href : undefined, stranica: d.head?.canonical });
}
