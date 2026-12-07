// Выход дня по дате (Р686 п.7, Р688): день, готовый заранее, появляется на сайте в свой день сам. Как в мире —
// «scheduled publishing» статического сайта: запись с будущей датой не попадает в сборку, ночная пересборка по
// расписанию (deploy.yml, schedule) выпускает её в свой день (Hugo — buildFuture и publishDate,
// Jekyll — future: false).
// Свой день — god_pokaza-ММ-ДД, 00:00 по Москве. Год — из самой записи, нет в ней — из карточки дня того же музея и ключа
// (src/content/dni-shablon/<музей>/ММ-ДД.yaml): страница строится из записи days, а год показа часто стоит только в карточке.
// Нет god_pokaza нигде — день вне расписания, выходит сразу, как раньше.
// Выключатель — переменная RC_PO_DATE: пусто — выключено, всё как раньше; '1' — по времени сборки;
// дата ISO ('2027-02-01T00:10+03:00') — «как будто сборка в этот момент», для пробы. Откат — убрать переменную.
//
// Скрыт до «да» Сергея (Р1032 п.7, Р921): готовый день сливается в main выключенным — поле skryt_do_da: true в записи
// days или в карточке dni-shablon (хватит одного из двух). Живая сборка (deploy.yml) его не показывает: адрес — «День
// готовится», в календарь, ленты, карту сайта и «этот день» он не идёт. Проверочная сборка заявки (proverka.yml) и её
// предпросмотр (prevyu.yml) идут с RC_POKAZ_SKRYTYE=1 — день виден целиком, собран из свежего main. «Да» Сергея —
// заявка, убирающая поле. Как в мире — trunk-based development: незаконченное сливается в main под выключенным флагом
// (Feature Toggles, Hugo draft: true — ссылки в описании заявки #2190).
// Флаг читается независимо от RC_PO_DATE. Откат — убрать поле у дня.
import fs from 'node:fs';
import YAML from 'yaml';
import { mskIso } from './msk.mjs';

const vkl = () => process.env.RC_PO_DATE || '';
const moment = () => (vkl() === '1' ? new Date() : new Date(vkl()));

// Файл дня разбирается один раз на сборку (Р1129): vyshel зовут на каждый вызов kartochki(), а их на русской странице
// дня несколько — разбор всех YAML заново стоил ~1,5 с за вызов (~3 с с RC_PO_DATE). В astro dev — без кэша.
const FAYLY = new Map();
const chitat = (f) => {
  const razobrat = () => {
    if (!fs.existsSync(f)) return null;
    const t = fs.readFileSync(f, 'utf8');
    return f.endsWith('.json') ? JSON.parse(t) : YAML.parse(t);
  };
  if (import.meta.env?.DEV) return razobrat();
  if (!FAYLY.has(f)) FAYLY.set(f, razobrat());
  return FAYLY.get(f);
};

const godKartochki = (muzei, key) => chitat(`src/content/dni-shablon/${muzei}/${key}.yaml`)?.god_pokaza;

const skrytVFaile = (f) => chitat(f)?.skryt_do_da === true;
/** Скрыт ли день до «да» Сергея: поле в самой записи, в записи days или в карточке dni-shablon того же дня.
 *  koren — корень репозитория для вызова не из него (живая проверка 390 идёт из tests/smoke); по умолчанию — текущая папка. */
export function skryt(d, koren = '') {
  if (d?.skryt_do_da === true) return true;
  const muzei = d?.museum ?? d?.muzei;
  if (!muzei || !/^\d\d-\d\d$/.test(d?.key ?? '')) return false;
  const p = (f) => (koren ? `${koren}/${f}` : f);
  return skrytVFaile(p(`src/content/days/${muzei}/${d.key}.json`)) || skrytVFaile(p(`src/content/dni-shablon/${muzei}/${d.key}.yaml`));
}

/** Вышел ли день к моменту сборки: d — запись days ({ museum, key }) или карточка dni-shablon ({ muzei, key }). */
export function vyshel(d) {
  if (process.env.RC_POKAZ_SKRYTYE !== '1' && skryt(d)) return false;
  if (!vkl()) return true;
  const god = d?.god_pokaza ?? godKartochki(d?.museum ?? d?.muzei, d?.key);
  if (!Number.isInteger(god)) return true;
  const m = moment();
  if (Number.isNaN(+m)) throw new Error(`RC_PO_DATE: «${vkl()}» — не '1' и не дата ISO`);
  return `${god}-${d.key}` <= mskIso(m);
}
