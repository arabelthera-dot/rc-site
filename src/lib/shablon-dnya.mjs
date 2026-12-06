// Шаблон дня — одна общая версия на все дни музея (Р1035). Подписи шаблона (кикеры механик, календарь, итог) берутся
// из строк src/data/stroki, а не из карточки дня: карточка их не задаёт, поэтому «Расставь»/«Расставьте» и прочие
// расхождения между ветками дней на странице не появляются. Версия шаблона — отпечаток файлов SHABLON_FAYLY; страница
// дня несёт его в <meta name="rc-shablon">, scripts/proverka-shablona-dnya.mjs после сборки сверяет все страницы
// с одной версией. Заморозка — src/data/shablon-dnya-zamorozka.json: пока не записаны эталонные дни со снимками
// 390 и 1280, отпечаток должен совпадать с записанным, иначе сборка красная.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Подписи шаблона: поле карточки → ключ строки. На русской странице — только строка; на переводной — перевод
// карточки, нет его — строка языка.
export const PODPISI_SHABLONA = {
  iskusstvo: {
    'zum.kicker': 'iskZumKicker',
    'poryadok.kicker': 'iskPoryadokKicker',
    'kompoziciya.kicker': 'iskKompoziciya',
    'quiz.kicker': 'iskQuizKicker',
    'result.kicker': 'iskResultKicker',
    'result.note': 'iskResultNote',
    'kalendar.kicker': 'iskKalH2',
    'kalendar.h2': 'iskKalVybor',
    'kalendar.intro': 'iskKalIntro',
  },
};

const pole = (d, put) => put.split('.').reduce((o, k) => o?.[k], d);
export const podpisShablona = (muzei, d, put, s, ru) => {
  const klyuch = PODPISI_SHABLONA[muzei][put];
  return ru ? s(klyuch) : pole(d, put) ?? s(klyuch);
};

// Файлы, из которых рисуется день музея; их отпечаток — версия шаблона. src/lib/den-razmetka.mjs общий с другими
// музеями — в отпечаток не входит (заморозка не держит чужие дни); заголовки фактов из него сверяет проверка dist.
export const SHABLON_FAYLY = {
  iskusstvo: ['src/layouts/DenIskusstvo.astro', 'src/lib/dni-iskusstvo.mjs', 'src/lib/shablon-dnya.mjs'],
};

export const versiyaShablona = (muzei, koren = process.cwd()) => {
  const h = crypto.createHash('sha256');
  for (const f of SHABLON_FAYLY[muzei]) h.update(f + '\0' + fs.readFileSync(path.join(koren, f), 'utf8').replace(/\r\n/g, '\n') + '\0');
  return h.digest('hex').slice(0, 12);
};

// Заморозка (Р1035): пока в src/data/shablon-dnya-zamorozka.json меньше etalony_nuzhno эталонных дней со снимками
// обеих ширин, версия шаблона должна совпадать с записанной. Возвращает текст ошибки или null.
export const SHIRINY = ['390', '1280'];
export const zamorozka = (muzei, zapis, versiya) => {
  if (!zapis) return `нет записи заморозки шаблона для ${muzei}`;
  const proshli = (zapis.etalony ?? []).filter((e) => e.versiya === zapis.versiya && SHIRINY.every((w) => typeof e[w] === 'string' && e[w].trim()));
  if (proshli.length >= zapis.etalony_nuzhno) return null;
  return versiya === zapis.versiya ? null
    : `шаблон дня ${muzei} заморожен (Р1035): эталонных дней со снимками ${SHIRINY.join('/')} — ${proshli.length} из ${zapis.etalony_nuzhno}, `
      + `а версия шаблона ${versiya} ≠ замороженной ${zapis.versiya}. Правку шаблона вернуть или сначала пройти эталонные дни`;
};
