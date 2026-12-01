// Блок «Учителю» (Р909, перечень п.18): 3 вопроса классу, возраст и план урока на 45 минут по этапам — собирает машина при сборке
// из уже утверждённых полей дня (quiz, stavka, sudba, fakty, lead.hook); своего поля в карточке нет, руками не пишется.
// Образец: Лаврус Третьяковки — вход «Педагогам», детский аудиогид Пушкинского для 3–6 классов.
// Правила детерминированы: один и тот же день — один и тот же урок. Чего в дне нет — тот шаг выпадает, минуты уходят фактам.
// Выключатель — PUBLIC_UCHITELYU=1 (по умолчанию выключено, Р921: включает Джарвис после проверки 01-01/01-02).
export const uchitelyuOn = () => process.env.PUBLIC_UCHITELYU !== '0';

const bezTegov = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const voprosov = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'вопрос' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'вопроса' : 'вопросов'}`;
const sVoprosom = (s) => (/[?？]$/.test(s) ? s : `${s.replace(/[.!…]+$/, '')}?`);
// Тяжёлая тема: в карточке tyazhelaya_tema (≠ net) или в истории, с которой учитель ведёт урок (ставка, судьба), — смерть.
const NA_KARTINE = /на (?:картин|полотн|холст|«)|изображ|видн/i;
const TYAZH = /умер|умерл|погиб|смерт|казн|убит|расстрел/i;

export function vozrastUroka(d) {
  const tekst = [d.stavka?.vopros, d.stavka?.razbor, ...(d.sudba?.geroi ?? []).flatMap((h) => h.kartochki.map((k) => k.t))].map(bezTegov).join(' ');
  const tyazh = (d.tyazhelaya_tema && d.tyazhelaya_tema !== 'net') || TYAZH.test(tekst);
  return tyazh
    ? { klassy: '7–9 классы', let: '13–15 лет', zametka: 'В истории дня есть смерть. Начните с сочувствия к герою и закончите тем, что его помнят.' }
    : { klassy: '5–7 классы', let: '11–13 лет', zametka: '' };
}

export function uchitelyuDnya(d) {
  const voprosy = [];
  // 1. На глаз — вопрос викторины с вопросительным знаком (утверждения «верю/не верю» не берём): сначала тот, что про видимое
  // на картине («на картине», «на полотне», «на «Тройке»»), иначе первый. Ответ — объяснение викторины (оно начинается с ответа).
  const sVopr = (d.quiz?.voprosy ?? []).filter((v) => /\?$/.test(bezTegov(v.q)));
  const q = sVopr.find((v) => NA_KARTINE.test(bezTegov(v.q))) || sVopr[0];
  if (q) voprosy.push({ vid: 'Рассмотрите', q: bezTegov(q.q), otvet: bezTegov(q.e), naGlaz: NA_KARTINE.test(bezTegov(q.q)) });
  // 2. Догадка — ставка до рассказа: класс голосует, ответ открывается после фактов.
  if (d.stavka) voprosy.push({ vid: 'Угадайте', q: bezTegov(d.stavka.vopros), otvet: bezTegov(d.stavka.razbor), varianty: d.stavka.varianty.map(bezTegov) });
  // 3. Чувство — судьба героя: чем кончилась история (последняя карточка последнего героя, кроме «Сегодня» — где картина, это не судьба).
  const geroi = d.sudba?.geroi ?? [];
  const posl = geroi.length ? geroi[geroi.length - 1].kartochki.filter((k) => !/^сегодня/i.test(bezTegov(k.kogda))).at(-1) : null;
  if (posl) voprosy.push({ vid: 'Подумайте', q: sVoprosom(bezTegov(d.sudba.h2)), otvet: bezTegov(posl.t) });
  // Недостающие — из фактов по порядку: «Верите ли вы, что…», ответ — первая строка подробности.
  const udary = [d.fakty ?? []].flat().flatMap((b) => b.udary ?? []);
  for (const u of udary) {
    if (voprosy.length >= 3) break;
    voprosy.push({ vid: 'Верите ли вы', q: `Верите ли вы: ${bezTegov(u.summary).replace(/[.!]+$/, '')}?`, otvet: `Правда. ${bezTegov(u.det?.[0])}` });
  }
  // Три факта для чтения вслух — первые три удара первого блока фактов.
  const tri = udary.slice(0, 3).map((u) => bezTegov(u.summary));
  const hook = bezTegov(d.lead?.hook);
  const v1 = voprosy[0], v2 = d.stavka && voprosy.find((v) => v.vid === 'Угадайте'), v3 = voprosy.find((v) => v.vid === 'Подумайте') || voprosy[2];
  // Р928 п.8: полный урок — 45 минут, этапы по ФГОС (организационный момент → мотивация → изучение нового → закрепление →
  // рефлексия → домашнее задание). Минуты: 2 · 5 · 8 · 10 · 7 · 7 · 4 · 2 = 45; минуты выпавших шагов уходят «Узнать».
  const shagi = [
    { min: 2, etap: 'Организационный момент', t: 'Показать', chto: 'Откройте картину на весь экран и прочитайте вслух первую фразу дня.', citata: hook },
    v2 && { min: 5, etap: 'Мотивация', t: 'Угадать', chto: 'Вопрос 2. Класс голосует поднятой рукой за вариант, ответ — после фактов. Запишите на доске, сколько рук за каждый вариант.', citata: v2.q },
    v1 && { min: 8, etap: 'Изучение нового', t: 'Рассмотреть', chto: v1.naGlaz ? 'Вопрос 1. Ученики ищут ответ на самой картине, учитель приближает её в блоке «Рассмотрите». Каждая группа называет по одной детали.' : 'Вопрос 1. Ученики отвечают в парах, две-три пары вслух, потом откройте ответ.', citata: v1.q },
    tri.length && { min: 10, etap: 'Изучение нового', t: 'Узнать', chto: `Прочитайте ${tri.length === 3 ? 'три факта' : 'факты'} дня, после каждого — один вопрос классу «почему так».${v2 ? ' Откройте ответ на вопрос 2 и сверьте с голосованием на доске.' : ''}`, spisok: tri },
    v3 && { min: 7, etap: 'Изучение нового', t: 'Почувствовать', chto: `Вопрос 3. Выслушайте двух-трёх учеников${d.sudba ? ', потом откройте «Судьбу героя» по карточкам' : ''}.`, citata: v3.q },
    { min: 7, etap: 'Закрепление', t: 'Проверить', chto: d.quiz?.voprosy?.length ? `Викторина всем классом: ${voprosov(d.quiz.voprosy.length)} зала, отвечают хором или по рядам.` : 'Каждый называет одну деталь картины, которую запомнил.' },
    { min: 4, etap: 'Рефлексия', t: 'Подвести итог', chto: 'Каждый заканчивает фразу: «Сегодня на картине мне запомнилось…» — по кругу, по одному предложению.' },
    { min: 2, etap: 'Домашнее задание', t: 'Задать', chto: 'Найти дома или в книге ещё одну картину этого художника и рассказать на следующем уроке одну деталь, которой нет на этой.' },
  ].filter(Boolean);
  const lishnie = 45 - shagi.reduce((s, x) => s + x.min, 0);
  const uznat = shagi.find((x) => x.t === 'Узнать') || shagi[0];
  uznat.min += lishnie;
  let t = 0;
  const plan = shagi.map((x) => ({ ...x, s: t, po: (t += x.min) }));
  return { vozrast: vozrastUroka(d), voprosy: voprosy.slice(0, 3), plan };
}

// Р975 п.20: «Учителю» на днях музея изобретений — та же сборка из готовых полей дня (quiz, stavka, sudba, fakty, lead.hook),
// без картины: урок-вставка на 15 минут. Своего поля в карточке нет. Вопросов нет — блока нет (null).
export function uchitelyuIzobreteniya(d) {
  const voprosy = [];
  const sVopr = (d.quiz?.voprosy ?? []).filter((v) => /\?$/.test(bezTegov(v.q)));
  if (sVopr[0]) voprosy.push({ vid: 'Ответьте', q: bezTegov(sVopr[0].q), otvet: bezTegov(sVopr[0].e) });
  if (d.stavka) voprosy.push({ vid: 'Угадайте', q: bezTegov(d.stavka.vopros), otvet: bezTegov(d.stavka.razbor), varianty: d.stavka.varianty.map(bezTegov) });
  const geroi = d.sudba?.geroi ?? [];
  const posl = geroi.length ? geroi[geroi.length - 1].kartochki.filter((k) => !/^сегодня/i.test(bezTegov(k.kogda))).at(-1) : null;
  if (posl) voprosy.push({ vid: 'Подумайте', q: sVoprosom(bezTegov(d.sudba.h2)), otvet: bezTegov(posl.t) });
  // Недостающие — «Верите ли вы» из фактов, сначала с четвёртого: первые три учитель читает вслух на шаге «Узнать».
  const udary = [d.fakty ?? []].flat().flatMap((b) => b.udary ?? []);
  for (const u of [...udary.slice(3), ...udary.slice(0, 3)]) {
    if (voprosy.length >= 3) break;
    if (!bezTegov(u.summary) || !bezTegov(u.det?.[0])) continue;
    voprosy.push({ vid: 'Верите ли вы', q: `Верите ли вы: ${bezTegov(u.summary).replace(/[.!]+$/, '')}?`, otvet: `Правда. ${bezTegov(u.det[0])}` });
  }
  if (!voprosy.length) return null;
  const tri = udary.slice(0, 3).map((u) => bezTegov(u.summary)).filter(Boolean);
  const hook = bezTegov(d.lead?.hook);
  const v1 = voprosy[0], v2 = voprosy.find((v) => v.vid === 'Угадайте'), v3 = voprosy.find((v) => v !== v1 && v !== v2);
  // Минуты: 1 · 2 · 3 · 4 · 2 · 2 · 1 = 15; минуты выпавших шагов уходят «Узнать».
  const shagi = [
    { min: 1, etap: 'Начало', t: 'Показать', chto: 'Откройте обложку дня на весь экран и прочитайте вслух первую фразу дня.', citata: hook },
    v2 && { min: 2, etap: 'Мотивация', t: 'Угадать', chto: `Вопрос ${voprosy.indexOf(v2) + 1}. Класс голосует поднятой рукой за вариант, ответ — после фактов.`, citata: v2.q },
    { min: 3, etap: 'Изучение нового', t: 'Ответить', chto: 'Вопрос 1. Ученики отвечают в парах, две-три пары вслух, потом откройте ответ.', citata: v1.q },
    tri.length && { min: 4, etap: 'Изучение нового', t: 'Узнать', chto: `Прочитайте ${tri.length === 3 ? 'три факта' : 'факты'} дня, после каждого — один вопрос классу «почему так».${v2 ? ` Откройте ответ на вопрос ${voprosy.indexOf(v2) + 1}.` : ''}`, spisok: tri },
    v3 && { min: 2, etap: 'Изучение нового', t: 'Подумать', chto: `Вопрос ${voprosy.indexOf(v3) + 1}. Выслушайте двух-трёх учеников, потом откройте ответ.`, citata: v3.q },
    { min: 2, etap: 'Закрепление', t: 'Проверить', chto: d.quiz?.voprosy?.length ? `Викторина всем классом: ${voprosov(d.quiz.voprosy.length)}, отвечают хором или по рядам.` : 'Каждый называет одну вещь из истории дня, которую запомнил.' },
    { min: 1, etap: 'Рефлексия', t: 'Подвести итог', chto: 'Каждый заканчивает фразу: «Сегодня я узнал, что…» — по одному предложению.' },
  ].filter(Boolean);
  const uznat = shagi.find((x) => x.t === 'Узнать') || shagi.find((x) => x.t === 'Ответить');
  uznat.min += 15 - shagi.reduce((s, x) => s + x.min, 0);
  let t = 0;
  const plan = shagi.map((x) => ({ ...x, s: t, po: (t += x.min) }));
  return { vozrast: vozrastUroka(d), voprosy: voprosy.slice(0, 3), plan };
}
