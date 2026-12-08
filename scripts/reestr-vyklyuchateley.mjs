// Сверка реестра выключателей data/vyklyuchateli.json с кодом и настройками (Р1035, пп.10–11 разбора заплаток).
// Красная: выключатель в коде (const VKL_* / *_VKL / VKLYUCHENO = true|false в src/) не в реестре или с другим значением;
// строка реестра без выключателя в коде; комментарий в файле выключателя спорит со значением («выключено:» при true,
// «ИМЯ = false» не после «откат»); vars.X из .github/workflows не в реестре; строка peremennye с zhivaya: true без vars.X
// в процессах; условие «vars.X != '0'» без запасного значения — у незаданной переменной null != '0' ложно, и задание
// не идёт никогда (как было в perevod.yml до 29.11). Сводка (не красная): значение переменной в настройках ≠ реестру —
// значения берутся из VARS_JSON (toJSON(vars) в proverka.yml) или gh variable list; просроченный srok; мёртвые переменные.
// Запуск: node scripts/reestr-vyklyuchateley.mjs. Откат — удалить шаг reestr-vyklyuchateley в proverka.yml.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REESTR = 'data/vyklyuchateli.json';
const FLAG = /^\s*(?:export\s+)?const\s+([A-Z0-9_]*VKL[A-Z0-9_]*|VKLYUCHENO)\s*=\s*(true|false)\b/;
const VARS = /\bvars\.([A-Za-z_][A-Za-z0-9_]*)/g;

const chitat = (f) => fs.readFileSync(path.join(KOREN, f), 'utf8');
export const reestr = () => JSON.parse(chitat(REESTR));

const fajly = (dir, ok) => {
  const out = [];
  const obhod = (d) => {
    for (const e of fs.readdirSync(path.join(KOREN, d), { withFileTypes: true })) {
      const p = path.posix.join(d, e.name);
      if (e.isDirectory()) obhod(p);
      else if (ok(e.name)) out.push(p);
    }
  };
  if (fs.existsSync(path.join(KOREN, dir))) obhod(dir);
  return out.sort();
};

// Выключатели в коде: [{ imya, fajl, znachenie, stroka }].
export const flagiVKode = () => {
  const out = [];
  for (const f of fajly('src', (n) => /\.(mjs|js|ts|astro)$/.test(n))) {
    chitat(f).split('\n').forEach((s, i) => {
      const m = s.match(FLAG);
      if (m) out.push({ imya: m[1], fajl: f, znachenie: m[2] === 'true', stroka: i + 1 });
    });
  }
  return out;
};

// Комментарий спорит со значением: при true — «выключено:», «ВЫКЛЮЧЕНО (», «ИМЯ = false» не после «откат»;
// при false — то же наоборот («включение — ИМЯ = true» — способ, не состояние).
export const spory = (tekst, imya, znachenie) => {
  const out = [];
  const protiv = !znachenie;
  const slovo = protiv ? /(ВКЛЮЧ[ЕЁ]Н|включ[её]н[оаы]?\s*[:(,])/ : /(ВЫКЛЮЧЕН|выключен[оаы]?\s*[:(,])/;
  const sposob = protiv ? /включ|откат/i : /откат|выключени|выключает/i;
  const prisv = new RegExp(`\\b${imya}\\s*=\\s*${protiv}\\b`);
  tekst.split('\n').forEach((s, i) => {
    const k = s.match(/^\s*(?:\/\/|\*|\/\*)(.*)$/)?.[1];
    if (k == null) return;
    if (slovo.test(k)) out.push(i + 1);
    else {
      const m = k.match(prisv);
      if (m && !sposob.test(k.slice(0, m.index))) out.push(i + 1);
    }
  });
  return out;
};

// vars.X в процессах — без строк-комментариев YAML: { X: ['deploy.yml:121', …] }.
export const varsVProcessah = () => {
  const out = {};
  const plohie = [];
  for (const f of fajly('.github', (n) => /\.ya?ml$/.test(n))) {
    chitat(f).split('\n').forEach((s, i) => {
      const kod = s.replace(/(^|\s)#.*$/, '');
      for (const m of kod.matchAll(VARS)) (out[m[1]] ??= []).push(`${path.basename(f)}:${i + 1}`);
      for (const m of kod.matchAll(/(\(?\s*)vars\.([A-Za-z0-9_]+)\s*\)?\s*!=\s*'0'/g)) {
        if (!/\|\|/.test(m[0])) plohie.push(`${path.basename(f)}:${i + 1} vars.${m[2]} != '0'`);
      }
    });
  }
  return { vars: out, plohie };
};

// Значения переменных в настройках репозитория: VARS_JSON (toJSON(vars) в процессе) или gh; нет — null.
const znacheniya = () => {
  if (process.env.VARS_JSON) return JSON.parse(process.env.VARS_JSON);
  try {
    const sp = JSON.parse(execFileSync('gh', ['variable', 'list', '--json', 'name,value'], { cwd: KOREN, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    return Object.fromEntries(sp.map((v) => [v.name, v.value]));
  } catch { return null; }
};

// Для тестов модулей: значение выключателя в коде = реестр.
// Настройки репозитория общие, а реестр — в ветке: переменную заводят до слияния её заявки (#2460, 08.12.2026 —
// 10:11 переменная, 11:17 слияние), и всё это время краснели чужие заявки (автоперевод #2463, О2 п.4). Расхождение
// «настройки ↔ реестр» красное только вне заявки и в заявке, что сама меняет реестр или процессы; прочим — предупреждение.
// В заявке HEAD — слияние с main (actions/checkout, fetch-depth 0), HEAD^1 — main, разница — файлы заявки.
// О2 п.4, 08.12.2026: «меняет процессы» — мало: RC_RUNNER_SBORKA заведена в 12:42 до слияния #2486, и красными стали все
// заявки, что трогают любой процесс (перевод #2475, #2477, освежение #2488, #2499). С именем переменной красное только у заявки,
// в чьих строках реестра или процессов это имя есть; без имени — как раньше, по файлам.
export const zayavkaProVyklyuchateli = (imya) => {
  if (process.env.GITHUB_EVENT_NAME !== 'pull_request') return true;
  try {
    const f = execFileSync('git', ['diff', '--name-only', 'HEAD^1', 'HEAD'], { cwd: KOREN, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const svoi = f.split('\n').filter((x) => x === REESTR || x.startsWith('.github/workflows/'));
    if (!imya || !svoi.length) return svoi.length > 0;
    const d = execFileSync('git', ['diff', '-U0', 'HEAD^1', 'HEAD', '--', ...svoi], { cwd: KOREN, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return d.split('\n').some((s) => /^[+-](?![+-])/.test(s) && new RegExp(`\\b${imya}\\b`).test(s));
  } catch { return true; }
};

export const sverkaFlaga = (fajl, imya) => {
  const v = flagiVKode().find((f) => f.fajl === fajl && f.imya === imya);
  const r = reestr().vyklyuchateli.find((f) => f.fajl === fajl && f.imya === imya);
  if (!v || !r || v.znachenie !== r.znachenie) throw new Error(`${fajl} ${imya}: в коде ${v?.znachenie}, в ${REESTR} ${r?.znachenie}`);
  return v.znachenie;
};

export const sverka = (segodnya = new Date().toISOString().slice(0, 10)) => {
  const R = reestr();
  const krasnye = [];
  const svodka = [];
  const kl = (x) => `${x.fajl} ${x.imya}`;
  const vKode = flagiVKode();
  const vReestre = new Map(R.vyklyuchateli.map((x) => [kl(x), x]));
  for (const f of vKode) {
    const r = vReestre.get(kl(f));
    if (!r) krasnye.push(`${f.fajl}:${f.stroka} ${f.imya} = ${f.znachenie} — нет в ${REESTR}`);
    else if (r.znachenie !== f.znachenie) krasnye.push(`${f.fajl}:${f.stroka} ${f.imya} = ${f.znachenie}, в реестре ${r.znachenie}`);
    for (const n of spory(chitat(f.fajl), f.imya, f.znachenie)) {
      krasnye.push(`${f.fajl}:${n} комментарий спорит со значением ${f.imya} = ${f.znachenie}`);
    }
  }
  const kodKl = new Set(vKode.map(kl));
  for (const r of R.vyklyuchateli) if (!kodKl.has(kl(r))) krasnye.push(`${REESTR}: ${kl(r)} — в коде такого выключателя нет`);

  const { vars, plohie } = varsVProcessah();
  for (const p of plohie) krasnye.push(`${p} — у незаданной переменной ложно всегда; нужно (vars.X || '1') != '0'`);
  const pm = new Map(R.peremennye.map((x) => [x.imya, x]));
  for (const [v, gde] of Object.entries(vars)) if (!pm.has(v)) krasnye.push(`vars.${v} (${gde.join(', ')}) — нет в ${REESTR}`);
  for (const p of R.peremennye) {
    if (p.zhivaya && !vars[p.imya]) krasnye.push(`${REESTR}: ${p.imya} zhivaya: true, а в процессах vars.${p.imya} нет`);
    if (!p.zhivaya && vars[p.imya]) krasnye.push(`${REESTR}: ${p.imya} zhivaya: false, а читается в ${vars[p.imya].join(', ')}`);
    if (!p.zhivaya) svodka.push(`мёртвая переменная ${p.imya} = ${JSON.stringify(p.znachenie)} — в процессах не читается, срок решения ${p.srok}`);
  }
  const z = znacheniya();
  if (z) {
    for (const [v, val] of Object.entries(z)) {
      const p = pm.get(v);
      if (!p && zayavkaProVyklyuchateli(v)) krasnye.push(`переменная ${v} задана в настройках репозитория, а в ${REESTR} её нет`);
      else if (!p) svodka.push(`переменная ${v} задана в настройках репозитория, а в ${REESTR} её нет — дело заявки, что её вводит; эту не держит`);
      else if (p.znachenie !== val) svodka.push(`${v}: в настройках ${JSON.stringify(val)}, в реестре ${JSON.stringify(p.znachenie)} — поправить реестр`);
    }
    for (const p of R.peremennye) if (p.znachenie != null && !(p.imya in z)) svodka.push(`${p.imya}: в реестре ${JSON.stringify(p.znachenie)}, в настройках не задана — поправить реестр`);
  } else svodka.push('значения переменных не сверены: нет VARS_JSON и gh variable list');

  for (const x of [...R.vyklyuchateli, ...R.peremennye]) {
    if (!/^\d{4}-\d\d-\d\d$/.test(x.srok ?? '') || !x.vladelec) krasnye.push(`${REESTR}: ${x.imya} — нужны vladelec и srok ГГГГ-ММ-ДД`);
    else if (x.srok < segodnya) svodka.push(`просрочено ${x.srok}: ${x.fajl ? `${x.fajl} ` : 'vars.'}${x.imya} (${x.vladelec}) — решить: убрать, оставить или продлить`);
  }
  return { krasnye, svodka, flagov: vKode.length, peremennyh: Object.keys(vars).length };
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { krasnye, svodka, flagov, peremennyh } = sverka();
  const tekst = [
    `### Реестр выключателей: ${flagov} в коде, ${peremennyh} vars.X в процессах, расхождений ${krasnye.length}`,
    ...krasnye.map((s) => `- ❌ ${s}`),
    ...svodka.map((s) => `- ${s}`),
  ].join('\n');
  console.log(tekst);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${tekst}\n`);
  for (const s of svodka) if (/^просрочено|настройках/.test(s)) console.log(`::warning::${s}`);
  if (krasnye.length) process.exit(1);
}
