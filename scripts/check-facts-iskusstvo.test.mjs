// Тест check-facts-iskusstvo.mjs на находках f1b (Р928): каждый вид ошибки ловится, верное — проходит.
// Запуск: node scripts/check-facts-iskusstvo.test.mjs
import assert from 'node:assert/strict';
import { povtoryNomerov, bezNomera, klyuchNomera, godyUNazvaniya, godSobytiyaVSkobkah, drugieImena, pervenstvo, proveritDen, proveritShablon } from './check-facts-iskusstvo.mjs';
import { godNameka, kalendarV2 } from '../src/lib/kalendar-v2.mjs';
import { standartDnya } from '../src/lib/standart-dnya.mjs';

// а. Год у названия.
assert.equal(godyUNazvaniya('Завтра: «Тройка» (1834)', ['Тройка'], [1866]).length, 1);
assert.equal(godyUNazvaniya('«Тройка» (1866) Перова', ['Тройка'], [1866]).length, 0);
assert.equal(godyUNazvaniya('«Тройка», 1866', ['Тройка'], [1866]).length, 0);
assert.equal(godSobytiyaVSkobkah('Morgen: "Troika" (1834)', 1834, [1866]).length, 1);
assert.equal(godSobytiyaVSkobkah('«Тройка» (1866)', 1834, [1866]).length, 0);
assert.equal(godNameka('iskusstvo', '01-02', 1834, '«Тройка» — Василий Перов'), '1866');
assert.equal(godNameka('iskusstvo', '01-02', 1834, 'Другая картина'), undefined);
assert.deepEqual(proveritShablon(), []);

// б. Другое название картины.
assert.equal(drugieImena('Кустодиев, «Ёлочный базар»', ['Ёлочный базар']).length, 1);
assert.equal(drugieImena('Кустодиев, «Елочный торг»', ['Ёлочный базар']).length, 0);
assert.equal(drugieImena('писал: «ёлочный базар — это праздник»', ['Ёлочный базар']).length, 0); // слово в цитате, не название

// в. Первенство без года и сравнения.
assert.equal(pervenstvo('Перов первым сказал правду.').length, 1);
assert.equal(pervenstvo('Он впервые показал детей в упряжке.').length, 1);
assert.equal(pervenstvo('Курбе в 1849 году, раньше Перова, первым написал рабочих.').length, 0);
assert.equal(pervenstvo('С первого взгляда видно мороз.').length, 0);
assert.equal(pervenstvo('Грабарь писал: «Выглянуло солнце, и я впервые познал красоту переливов на снегу».').length, 0);
assert.equal(pervenstvo('«…знаменитая «Сорока» (1869), где впервые художник открыл тени.»').length, 0);
assert.equal(pervenstvo('Он сказал «здравствуйте» и первым вошёл.').length, 1);
assert.equal(pervenstvo('Тени первым нашёл Моне в тысяча восемьсот шестьдесят девятом году, за тридцать четыре года до Грабаря.').length, 0);
assert.equal(pervenstvo('Тени первым нашёл Моне, за тридцать четыре года до Грабаря.').length, 1);

// д. Постоянный номер картины не повторяется за год (подсаженный повтор ловится, разное написание — тоже).
assert.equal(klyuchNomera('ГТГ инв. 364'), klyuchNomera('ГТГ Инв.364'));
assert.equal(povtoryNomerov([{ date: '03-07', title: 'Богоматерь Владимирская', nomer: 'ГТГ инв. 14243' }, { date: '06-14', title: 'Владимирская', nomer: 'ГТГ Инв.14243' }, { date: '06-15', title: 'Тройка', nomer: 'ГТГ инв. 364' }]).length, 1);
assert.equal(povtoryNomerov([{ date: '01-02', nomer: 'ГТГ инв. 364' }, { date: '01-06', nomer: 'ГРМ Ж-364' }, { date: '01-07' }, { date: '01-08' }]).length, 0);
assert.deepEqual(bezNomera([{ date: '01-02', nomer: 'ГТГ инв. 364' }, { date: '01-07' }]), ['01-07']);
assert.deepEqual(povtoryNomerov(kalendarV2('iskusstvo').days), []);

// День целиком: запись старого календаря вне долга — красная, в долге — предупреждение.
const den = { days: { title: 'Старая картина — Кто-то', year: 1834, hook: 'Он первым сделал это.' }, perevod: {} };
assert.ok(proveritDen('01-02', den).osh.some((x) => x.vid === 'б'));
assert.equal(proveritDen('01-02', den, new Set(['01-02'])).osh.length, 0);
assert.ok(proveritDen('01-02', den, new Set(['01-02'])).pred.some((x) => x.vid === 'в'));

// г. Повтор между фактом и судьбой героя.
const tekst = 'Мать продала всё имущество, купила иконы и принесла их Павлу Третьякову вместе с сыном на холсте';
const shablon = { fakty: [{ udary: [{ summary: 'Факт', det: [tekst] }] }], sudba: { geroi: [{ imya: 'Мать', kartochki: [{ kogda: 'Потом', t: tekst }] }] } };
assert.ok(proveritDen('01-02', { shablon, perevod: {} }).osh.some((x) => x.vid === 'г'));

// Перевод: строка, чей русский текст разошёлся с карточкой, — предупреждение (её пересоберёт perevod.yml), свежая — проверяется.
const per = { ru: { ru: { 'story.abzacy.0': 'Перов первым сказал правду.' } } };
assert.ok(proveritDen('01-02', { shablon: { story: { abzacy: ['Перов сказал правду.'] } }, perevod: per }).pred.some((x) => x.vid === 'перевод'));
assert.ok(proveritDen('01-02', { shablon: { story: { abzacy: ['Перов первым сказал правду.'] } }, perevod: per }).osh.some((x) => x.vid === 'в'));

// Р937: п.5 стандарта дня — у условной даты (известен только год, «Ёлочный торг» 01-01) старого стиля нет.
const p5 = (d) => standartDnya(d).filter((x) => x.includes('нет пункта 5 '));
const ny = { muzei: 'iskusstvo', key: '01-01', nomer_dnya: 1, data_sobytiya: '1918-01-01', god: 1918 };
assert.equal(p5(ny).length, 1);
assert.equal(p5({ ...ny, data_staryj_stil: '1917-12-19' }).length, 0);
assert.equal(p5({ ...ny, data_uslovnaya: 'известен только год' }).length, 0);
assert.equal(p5({ ...ny, data_uslovnaya: 'известен только год', data_staryj_stil: '1917-12-19' }).length, 1);

console.log('✓ check-facts-iskusstvo.test: все случаи f1b ловятся');
