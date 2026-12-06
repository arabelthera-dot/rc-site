// Вырез превью заявки (Р968 п.1): из готовой сборки dist берутся только страницы дня и всё, на что они ссылаются
// (стили, скрипты, картинки, шрифты — обходом по ссылкам), и кладутся в папку под адресом-приставкой
// (например /rc-museum-preview/prevyu/pr-2042). Ссылки на свои файлы получают приставку, ссылки на прочие
// страницы сайта ведут на живой https://russian-civilization.ru. Ролики (*.mp4) не берутся — как на Pages (Р263).
// Каждая страница закрыта от поисковиков: <meta name="robots" content="noindex, nofollow">.
// Запуск: node scripts/prevyu-vyrez.mjs --dist dist --out vyrez --prefix /rc-museum-preview/prevyu/pr-2042 \
//   muzei/iskusstvo/den-shablon/01-03/ [ещё страницы…]
import fs from 'node:fs';
import path from 'node:path';

const ZHIVOY = 'https://russian-civilization.ru';

function argi(argv) {
  const o = { dist: 'dist', out: 'vyrez', prefix: '', stranicy: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dist') o.dist = argv[++i];
    else if (a === '--out') o.out = argv[++i];
    else if (a === '--prefix') o.prefix = argv[++i].replace(/\/+$/, '');
    else o.stranicy.push(a.replace(/^\/+/, ''));
  }
  return o;
}

// Абсолютный путь сайта внутри html/css/js: после кавычки (и обратной), скобки, пробела или запятой (srcset).
const PUT = /(?<=["'`(\s,=])\/(?![/\s>])[A-Za-z0-9_\-.~%/@]*/g;
const TEKST = /\.(html|css|js|mjs|json|webmanifest|svg|xml|txt)$/;

export function vyrez({ dist, out, prefix, stranicy }) {
  const koren = path.resolve(dist);
  const v = (p) => path.join(koren, p);
  const fayl = (p) => { try { return fs.statSync(v(p)).isFile(); } catch { return false; } };
  const papka = (p) => { try { return fs.statSync(v(p)).isDirectory(); } catch { return false; } };
  const nachalo = new Set(stranicy.map((s) => (s.endsWith('.html') ? s : path.posix.join(s, 'index.html'))));
  for (const s of nachalo) if (!fayl(s)) throw new Error(`prevyu-vyrez: нет страницы ${s} в ${dist}`);

  // Куда ведёт путь: файл сборки (относительно корня) или null.
  function kuda(put) {
    let p = decodeURIComponent(put.split(/[?#]/)[0]).replace(/^\/+/, '');
    if (p === '' || p.endsWith('/')) return fayl(p + 'index.html') ? p + 'index.html' : (papka(p) && p ? p : null);
    if (fayl(p)) return p;
    if (fayl(p + '/index.html')) return p + '/index.html';
    if (fayl(p + '.html')) return p + '.html';
    return null;
  }

  // mp3 гида искусства — относительной строкой в JSON гида ("audioSrc": "audio-guide-….mp3"), а PUT берёт только пути
  // от корня: гид в превью был 404 (Р1042, 01-11). Путь — от <base href> страницы (так его поймёт плеер), без неё —
  // от папки страницы, как zamenitAudio в scripts/media-base.mjs.
  function mp3Stranicy(t, p) {
    const baza = t.match(/<base\s[^>]*href=["'](?:https:\/\/russian-civilization\.ru)?(\/[^"']*)["']/i)?.[1];
    const ot = baza ? baza.replace(/^\/+/, '').replace(/[^/]*$/, '') : `${path.posix.dirname(p)}/`;
    const r = [];
    for (const m of t.matchAll(/["']([^"'\s<>:/][^"'\s<>:]*?\.mp3)(?:[?#][^"'\s<>]*)?["']/gi)) {
      const c = kuda(path.posix.join(ot, m[1]));
      if (c) r.push(c);
    }
    return r;
  }

  const vzyat = new Set(nachalo);
  const ochered = [...nachalo];
  const dobavit = (p) => { if (!vzyat.has(p)) { vzyat.add(p); ochered.push(p); } };
  while (ochered.length) {
    const p = ochered.shift();
    if (!TEKST.test(p)) continue;
    const t = fs.readFileSync(v(p), 'utf8');
    for (const m of t.matchAll(PUT)) {
      const c = kuda(m[0]);
      if (!c || c.endsWith('.html') || c.endsWith('.mp4')) continue;
      if (papka(c)) { // папка без index.html — берётся целиком (например картинки кнопок OpenSeadragon)
        for (const f of fs.readdirSync(v(c), { recursive: true })) {
          const r = path.posix.join(c, String(f));
          if (fayl(r) && !r.endsWith('.mp4')) dobavit(r);
        }
      } else dobavit(c);
    }
    if (p.endsWith('.html')) for (const c of mp3Stranicy(t, p)) dobavit(c);
  }

  // Свои файлы — с приставкой. Прочие страницы и ролики — на живой сайт, но только в href/src/poster/content
  // html-атрибутах: в коде скриптов строка вроде "/" может быть не адресом.
  function perepisat(t, html) {
    return t.replace(PUT, (put, i) => {
      const c = kuda(put);
      if (!c) return put;
      if (vzyat.has(c) || (papka(c) && !c.endsWith('.html'))) return prefix + put;
      if (html && /(href|src|poster|content)=["']$/.test(t.slice(Math.max(0, i - 9), i))) return ZHIVOY + put;
      return put;
    });
  }

  fs.rmSync(out, { recursive: true, force: true });
  let bayt = 0;
  for (const p of vzyat) {
    const kuda2 = path.join(out, p);
    fs.mkdirSync(path.dirname(kuda2), { recursive: true });
    if (TEKST.test(p)) {
      let t = perepisat(fs.readFileSync(v(p), 'utf8'), p.endsWith('.html'));
      // <base href="https://russian-civilization.ru/…"> увёл бы корневые пути на живой сайт — база тоже под приставку
      if (p.endsWith('.html')) t = t.replace(/(<base\s+href=")https:\/\/russian-civilization\.ru\//, `$1${prefix}/`);
      if (p.endsWith('.html') && !/name="robots"/.test(t)) {
        t = t.replace(/<head>/, '<head><meta name="robots" content="noindex, nofollow">');
      }
      fs.writeFileSync(kuda2, t);
    } else fs.copyFileSync(v(p), kuda2);
    bayt += fs.statSync(kuda2).size;
  }
  return { faylov: vzyat.size, bayt };
}

if (process.argv[1]?.endsWith('prevyu-vyrez.mjs')) {
  const o = argi(process.argv.slice(2));
  if (!o.stranicy.length || !o.prefix) {
    console.error('нужно: --prefix /путь и хотя бы одна страница (muzei/<музей>/den-shablon/ММ-ДД/)');
    process.exit(2);
  }
  const r = vyrez(o);
  console.log(`prevyu-vyrez: ${r.faylov} файлов, ${(r.bayt / 1048576).toFixed(1)} МБ → ${o.out}`);
}
