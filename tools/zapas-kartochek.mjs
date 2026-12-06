#!/usr/bin/env node
// Запас утверждённых карточек (Р975 п.25, мера 3.1 разбора logs/analiz-avtomat-0112): сколько дней вперёд
// помощник может собирать страницы, не дожидаясь «да» Сергея. Цель — 2–3 недели (ZAPAS_MIN…ZAPAS_MAX дней).
// Образец — редактор Wordle держит слова на 6 недель вперёд, Connections готовы за 3 недели
// (https://www.deseret.com/entertainment/2022/12/2/23488936/wordle-game-editor-changes/).
// Счёт по данным репозитория, без сети:
//   собранный день — шаблон страницы src/content/dni-shablon/<музей>/ММ-ДД.yaml;
//   утверждённая карточка — src/data/utverzhdeno/<музей>/ММ-ДД.json;
//   фронт — последний собранный день; запас — утверждённые карточки ПОДРЯД после фронта.
// Ничего не утверждает, не выбирает дни (состав дней назначает Сергей, Р870) и не держит заявку: только отчёт,
// выход всегда 0. Запуск: node tools/zapas-kartochek.mjs [--json]. Откат — удалить этот файл и tests/zapas-kartochek.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOREN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ZAPAS_MIN = 14;
export const ZAPAS_MAX = 21;

const DEN = /^(\d\d-\d\d)\.(json|ya?ml)$/;

function dniPapki(papka) {
  if (!fs.existsSync(papka)) return [];
  return fs.readdirSync(papka).map((f) => f.match(DEN)?.[1]).filter(Boolean).sort();
}

// Следующая дата календаря музея: 2028 — високосный, 02-29 входит; после 12-31 — конец.
export function sleduyushiy(mmdd) {
  const d = new Date(Date.UTC(2028, Number(mmdd.slice(0, 2)) - 1, Number(mmdd.slice(3)) + 1));
  if (d.getUTCFullYear() !== 2028) return null;
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

// sobrany, utverzhdeno — списки ММ-ДД. Без собранных дней фронт — «до 01-01», запас считается с 01-01.
export function zapas(sobrany, utverzhdeno) {
  const utv = new Set(utverzhdeno);
  const front = [...sobrany].sort().at(-1) || null;
  const dni = [];
  for (let d = front ? sleduyushiy(front) : '01-01'; d && utv.has(d); d = sleduyushiy(d)) dni.push(d);
  const bezKartochki = [...sobrany].filter((d) => !utv.has(d)).sort();
  const ocenka = dni.length < ZAPAS_MIN ? 'malo' : dni.length > ZAPAS_MAX ? 'mnogo' : 'norma';
  return { front, zapas: dni.length, dni, ocenka, nuzhno_do_min: Math.max(0, ZAPAS_MIN - dni.length), bez_kartochki: bezKartochki };
}

export function schet(koren = KOREN) {
  const utvKoren = path.join(koren, 'src/data/utverzhdeno');
  const muzei = fs.existsSync(utvKoren)
    ? fs.readdirSync(utvKoren, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()
    : [];
  return muzei.map((m) => ({
    muzei: m,
    ...zapas(dniPapki(path.join(koren, 'src/content/dni-shablon', m)), dniPapki(path.join(utvKoren, m))),
  }));
}

const SLOVAMI = { malo: 'мало', norma: 'в норме', mnogo: 'больше 3 недель' };

export function tekst(itog) {
  const stroki = [`Запас утверждённых карточек (цель ${ZAPAS_MIN}–${ZAPAS_MAX} дней вперёд):`];
  for (const r of itog) {
    const posle = r.front ? `после ${r.front}` : 'с 01-01';
    const dni = r.zapas ? ` (${r.dni[0]}…${r.dni.at(-1)})` : '';
    const nado = r.nuzhno_do_min ? `, до нормы не хватает ${r.nuzhno_do_min}` : '';
    stroki.push(`- ${r.muzei}: ${posle} — ${r.zapas} дн.${dni}, ${SLOVAMI[r.ocenka]}${nado}`);
    if (r.bez_kartochki.length) stroki.push(`  собраны без утверждённой карточки: ${r.bez_kartochki.join(', ')}`);
  }
  return stroki.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const itog = schet();
  const vyvod = process.argv.includes('--json') ? JSON.stringify(itog, null, 1) : tekst(itog);
  console.log(vyvod);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${tekst(itog)}\n`);
}
