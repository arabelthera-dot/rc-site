// Ответ из окна недели — сам на сайт (Р975 п.27). Звено между комментарием и выкладкой:
// кнопка окна (tools/okno-nedeli.mjs) → Телеграм → ~/workspace/tools/okno-otvet.py пишет комментарий в заявку
// с меткой <!-- okno-otvet:<музей>/<ММ-ДД> --> → .github/workflows/okno-otvet.yml зовёт этот скрипт → заявка
// с автослиянием → deploy.yml. «Принято» ложится в src/data/okno-otvety/<музей>/<ММ-ДД>.json (адрес
// /muzei/<музей>/okno-otvety.json собирает их вместе) и, если у дня ещё нет pokazan_sergeyu, — в карточку дня (п.174).
// Файл на день, не общий на музей: три «Принять» подряд — три заявки, и каждая трогает только свои файлы,
// иначе вторая заявка упиралась в конфликт по соседней строке общего журнала (07.12, #2401/#2402).
// Текст страниц скрипт не трогает; «правка» — слово человеку, скрипт только сообщает её workflow.
// Образец — ChatOps: команда в комментарии заявки запускает workflow, он сам вносит изменение
// (https://github.com/peter-evans/slash-command-dispatch, GitHub Docs «Events that trigger workflows: issue_comment»).
// Запуск: OKNO_TELO="<текст комментария>" node scripts/okno-otvet.mjs --pr 2299 [--data 2026-12-07] [--koren .]
// Выход: stdout — строки «ключ=значение» для $GITHUB_OUTPUT (deystvie=prinyato|pravka|net, muzey, den, stroka, proba=1 у пробы машины).
import fs from 'node:fs';
import path from 'node:path';

const METKA = /<!--\s*okno-otvet:([a-z][a-z0-9-]*)\/(\d\d-\d\d)\s*-->/;
const PRINYATO = /\*\*(\d\d-\d\d): принято Сергеем\*\*/;
// Правка — вся строка до « (музей)»: «**» внутри слов Сергея не обрывает текст.
const PRAVKA = /^\*\*(\d\d-\d\d): правка: (.*)\*\* \([a-z][a-z0-9-]*\)$/m;
const PROBA = /_Проба машины \(Р975 п\.27\)/;

export function razobrat(telo) {
  const m = METKA.exec(telo || '');
  if (!m) return { deystvie: 'net' };
  const [, muzey, den] = m;
  const proba = PROBA.test(telo);
  const p = PRINYATO.exec(telo);
  if (p && p[1] === den) return { deystvie: 'prinyato', muzey, den, proba };
  const r = PRAVKA.exec(telo);
  if (r && r[1] === den) return { deystvie: 'pravka', muzey, den, proba, tekst: r[2].trim() };
  return { deystvie: 'net', muzey, den };
}

const segodnya = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(new Date());

// «Принято»: запись дня в журнал музея; pokazan_sergeyu — только если его у дня ещё нет (первое «да» не переписывается).
export function prinyat(koren, { muzey, den, proba }, pr, data) {
  const zhurnal = path.join(koren, 'src/data/okno-otvety', muzey, `${den}.json`);
  fs.mkdirSync(path.dirname(zhurnal), { recursive: true });
  fs.writeFileSync(zhurnal, JSON.stringify({ prinyato: data, pr: Number(pr), ...(proba ? { proba: true } : {}) }, null, 2) + '\n');
  const karta = path.join(koren, 'src/content/dni-shablon', muzey, `${den}.yaml`);
  if (proba || !fs.existsSync(karta)) return 'журнал';
  const y = fs.readFileSync(karta, 'utf8');
  if (/^pokazan_sergeyu:/m.test(y)) return 'журнал (pokazan_sergeyu уже есть)';
  // Нет строки key — вставить некуда: сказать об этом в заявке, а не отчитаться «вписано» впустую.
  if (!/^key: .*\n/m.test(y)) return 'журнал (у карточки нет key — pokazan_sergeyu не вписан)';
  fs.writeFileSync(karta, y.replace(/^(key: .*\n)/m, `$1pokazan_sergeyu: {"data":"${data}"}\n`));
  return 'журнал + pokazan_sergeyu';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = Object.fromEntries(process.argv.slice(2).join(' ').split(/\s*--/).filter(Boolean).map((s) => s.split(/\s+/)));
  const koren = a.koren || '.';
  const o = razobrat(process.env.OKNO_TELO);
  const muzei = JSON.parse(fs.readFileSync(path.join(koren, 'src/data/museums.json'), 'utf8'));
  const est = (Array.isArray(muzei) ? muzei : muzei.museums || Object.values(muzei)).some((m) => (m.slug || m.id) === o.muzey);
  if (o.deystvie !== 'net' && !est) { console.error(`okno-otvet: музея «${o.muzey}» нет в museums.json`); process.exit(1); }
  const vyhod = { deystvie: o.deystvie, muzey: o.muzey || '', den: o.den || '', proba: o.proba ? '1' : '' };
  if (o.deystvie === 'prinyato') vyhod.stroka = prinyat(koren, o, a.pr || 0, a.data || segodnya());
  if (o.deystvie === 'pravka') vyhod.stroka = o.tekst.replace(/\s+/g, ' ').slice(0, 300);
  for (const [k, v] of Object.entries(vyhod)) console.log(`${k}=${v}`);
}
