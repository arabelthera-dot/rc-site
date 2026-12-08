// astro build с пределом памяти от машины и прогнозом роста (п.89, Р1127, 08.12.2026). Был неподвижный
// --max-old-space-size=4096 (#2321, до того 1400 — проверочная сборка упала «heap out of memory» от +43 языков): сайт
// растёт страницами и переводами, а предел — нет, и следующий рост снова роняет сборку. Теперь предел — 75% памяти
// машины (совет документации Node к --max-old-space-size), с учётом предела cgroup, не ниже прежних 4096 МБ; машина
// GitHub для открытого репозитория — 16 ГБ, предел ~12 ГБ. Прогноз до запуска: пик кучи сборки на число страниц;
// если страниц станет вдвое больше и пик вырастет пропорционально, влезет ли он в предел — строка в лог, иначе
// ::warning:: (выкладку не валит).
// Запуск: node scripts/sborka-astro.mjs [аргументы astro build]   (так зовёт npm run build)
// Откат — в package.json вернуть node --max-old-space-size=4096 ./node_modules/astro/bin/astro.mjs build.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isMainThread } from 'node:worker_threads';

const MB = 1048576;
const SEBYA = fileURLToPath(import.meta.url);

// Внутри процесса сборки (--import этого файла): пик кучи раз в полсекунды, итог — в файл при выходе.
// Потоки и дочерние процессы сборки замер не пишут: переменная снимается сразу.
if (process.env.RC_PAMYAT_FAYL) {
  const fayl = process.env.RC_PAMYAT_FAYL;
  delete process.env.RC_PAMYAT_FAYL;
  let pik = 0;
  const zamer = () => { pik = Math.max(pik, v8.getHeapStatistics().used_heap_size); };
  if (isMainThread) setInterval(zamer, 500).unref();
  if (isMainThread) process.on('exit', () => {
    zamer();
    fs.writeFileSync(fayl, JSON.stringify({ pik, predel: v8.getHeapStatistics().heap_size_limit }));
  });
} else if (process.argv[1] === SEBYA) {
  const cgroup = (() => { try { return Number(fs.readFileSync('/sys/fs/cgroup/memory.max', 'utf8')) || Infinity; } catch { return Infinity; } })();
  const mashina = Math.min(os.totalmem(), cgroup) / MB;
  const predelMb = Math.max(4096, Math.floor(mashina * 0.75));
  const fayl = path.join(os.tmpdir(), `rc-pamyat-${process.pid}.json`);
  const r = spawnSync(process.execPath, [`--max-old-space-size=${predelMb}`, '--import', SEBYA, './node_modules/astro/bin/astro.mjs', 'build', ...process.argv.slice(2)],
    { stdio: 'inherit', env: { ...process.env, RC_PAMYAT_FAYL: fayl } });
  const kod = r.status ?? 1;
  if (kod !== 0) {
    if (kod === 134 || r.signal === 'SIGABRT') console.log(`::error::сборка упала по памяти: предел кучи ${predelMb} МБ из ${Math.round(mashina)} МБ машины (scripts/sborka-astro.mjs) — искать, что держит в памяти все страницы разом`);
    // SIGKILL — OOM-киллер контейнера, не куча (48088441004: код 1 без слова, 08.12.2026); счётчик — memory.events.
    if (r.signal === 'SIGKILL') {
      const oom = (() => { try { return fs.readFileSync('/sys/fs/cgroup/memory.events', 'utf8').match(/oom_kill (\d+)/)?.[1]; } catch { return null; } })();
      console.log(`::error::сборку убил SIGKILL — машине не хватило памяти (предел ${Math.round(mashina)} МБ, oom_kill ${oom ?? '?'}): на своём сервере память делят перевод и помощники — шаг «pamyat» в nado deploy.yml`);
    }
    process.exit(kod);
  }
  let zam = null;
  try { zam = JSON.parse(fs.readFileSync(fayl, 'utf8')); fs.rmSync(fayl); } catch { /* сборка вышла без замера */ }
  let stranic = 0;
  const obhod = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) obhod(path.join(d, e.name)); else if (e.name.endsWith('.html')) stranic++; } };
  if (fs.existsSync('dist')) obhod('dist');
  if (zam && stranic) {
    const pik = Math.round(zam.pik / MB), predel = Math.round(zam.predel / MB);
    const vlezet = Math.floor(stranic * predel / pik);
    const stroka = `память сборки: пик кучи ${pik} МБ из ${predel} МБ предела (машина ${Math.round(mashina)} МБ), страниц ${stranic}; вдвое больше страниц — ~${2 * pik} МБ, предел вмещает ~${vlezet} страниц`;
    console.log(2 * pik <= predel ? stroka : `::warning::${stroka} — рост вдвое не влезет, искать, что держит в памяти все страницы разом`);
  }
}
