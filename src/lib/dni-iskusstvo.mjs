// Схема карточки дня Музея искусств (Р863): src/content/dni-shablon/iskusstvo/ММ-ДД.yaml →
// src/layouts/DenObshchiy.astro. Общие поля и замки — src/lib/den-obshchee.mjs. Игра — «найди деталь» (2D, по имени):
// разметка src/data/igry/iskusstvo/<imya>.html (самодостаточный <section id="games">), скрипт public/muzei/iskusstvo/igry/<imya>.js;
// нет файла — сборка красная; нет igra/imya — нет блока (игры «найди деталь» ещё нет, imya необязателен). 3D и «первенства» нет
// (это галерея, не музей первенства): поля model3d/rc3d/pervenstvo в карточку не пишутся (strict). Разбор/сравнение/чат — razdely.
import { stroka } from './yazyki.mjs';
import fs from 'node:fs';
import { z } from 'astro/zod';
import { str, obshchiePolya, zamokObshchiy } from './den-obshchee.mjs';

export const BLOKI_ISKUSSTVO = ['daynav', 'video', 'audioguide', 'story', 'fakty', 'igra', 'kadry', 'quiz', 'result', 'sources', 'calendar', 'kuda-dalshe'];

// Три уровня пазла (Р909 п.20, образец — Google Arts & Culture Puzzle Party: три уровня, «so everyone in the family can pitch in»):
// 3×3 / 4×4 / 6×6 на каждый день без правки карточки; setka карточки — уровень по умолчанию. Заголовок «из девяти частей»
// пересчитывается машиной под уровень; нет такого оборота — заголовок не трогается.
const CHAST = { 3: 'девяти', 4: 'шестнадцати', 5: 'двадцати пяти', 6: 'тридцати шести' };
const IMYA = { 3: 'pzLegko', 4: 'pzSredne', 5: 'pzTrudno', 6: 'pzMaster' };
export function urovniPazla(pz, code = 'ru') {
  const setki = [...new Set([3, 4, 6, pz.setka])].sort((a, b) => a - b);
  const re = new RegExp('из (' + Object.values(CHAST).join('|') + ') (частей|плиток|кусочков)');
  // число частей в h2 — из уровня (Р1016): нет в h2 русского «из девяти частей» (перевод, другая фраза) — h2 по строке iskPazlZag, иначе «nine-part» висит при 6×6
  const h2 = re.test(pz.h2) ? (n) => pz.h2.replace(re, (m, c, sl) => 'из ' + CHAST[n] + ' ' + sl) : (n) => stroka(code, 'iskPazlZag').replace('{n}', n * n);
  return setki.map((n) => ({ n, imya: stroka(code, IMYA[n]) + ' · ' + n + '×' + n, h2: h2(n), vybran: n === pz.setka }));
}

// Галерея художника (Р1027): блок razdely с <section id="galereya">; картины — <img> до конца секции; лента — .gal-row.
export const GALEREYA_MIN = 8;
export function galereyaHudozhnika(d) {
  const html = (d.razdely ?? []).map((r) => r.html).find((h) => /<section\b[^>]*\bid=["']galereya["']/.test(h));
  if (!html) return null;
  const sekciya = html.split(/<section\b[^>]*\bid=["']galereya["'][^>]*>/)[1].split(/<\/section>/)[0];
  return /class=["'][^"']*\bgal-row\b/.test(sekciya) ? { kartin: (sekciya.match(/<img\b/gi) ?? []).length } : null;
}

const polyaDnya = z.object({
  ...obshchiePolya(BLOKI_ISKUSSTVO),
  igra: z.object({ imya: z.string().regex(/^[a-z0-9-]+$/).optional(), kicker: str.optional(), h2: str.optional(), lead: str.optional() }).optional(),
  zum: z.object({ src: z.string(), width: z.number(), height: z.number(), kicker: str.optional(), h2: str.optional(), intro: str.optional(), sparks: z.array(z.object({ x: z.number(), y: z.number(), t: z.string(), d: z.string(), tema: str.optional() })).optional(),
    // tema — мотив точки для сквозной «Охоты за мотивом» (п.29, src/lib/ohota-motiv.mjs): одинаковая тема связывает дни
    // M-16 «Найди деталь» (Р889 ярус 1): цели на холсте зума, x/y — доли ширины/высоты; d — пояснение после находки
    detali: z.object({ sekund: z.number().int().min(20).max(180).default(60), celi: z.array(z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), n: z.string(), d: str.optional(), tema: str.optional() })).min(2).max(6) }).optional() }).optional(),
  // M-130 «Собери пазл картины»: холст зума режется на setka×setka; собрал — открывается деталь (t/d)
  pazl: z.object({ setka: z.number().int().min(3).max(5).default(3), kicker: str.optional(), h2: str, lead: str.optional(), t: str, d: str }).optional(),
  // M-30 «Ставка до ответа»: вопрос — до рассказа, сверка — после него
  // Р1191 п.19: вторая запись — otvet (номер или текст верного варианта), razbor необязателен; к странице — тот же verno
  stavka: z.union([z.object({ vopros: str, varianty: z.array(str).min(2).max(4), verno: z.number().int().min(0), razbor: str }),
    z.object({ vopros: str, varianty: z.array(str).min(2).max(4), otvet: z.union([z.number().int().min(0), str]), razbor: str.default('') }).strict()
      .transform(({ otvet, ...st }) => ({ ...st, verno: typeof otvet === 'number' ? otvet : st.varianty.indexOf(otvet) }))]).optional(),
  // Р1191 (образец kalendar-pobed 01-01, src/lib/obrazec-r1191.mjs): пустое поле — нет блока
  svyaz_segodnya: str.optional(), // п.21 связь с сегодняшним днём, 1–2 строки
  dokument: z.object({ tekst: str, kto: str, kogda: str, istochnik_url: z.string().url() }).optional(), // п.22 голос или документ эпохи
  dve_minuty: z.array(str).min(1).max(5).optional(), // п.19 «Две минуты» своими строками; нет — собирает машина
  metki_uroka: z.array(str).min(1).optional(), // п.26 метки подборки «Для урока»
  // M-134 «Расставь по порядку» (Р889 ярус 2): события жизни художника/картины в верном порядке (порядок в yaml — верный),
  // на странице перемешаны; kogda открывается после сборки. Факты — только из утверждённых текстов дня.
  poryadok: z.object({ kicker: str.optional(), h2: str, lead: str.optional(), punkty: z.array(z.object({ kogda: str, t: str })).min(3).max(8), itog: str.optional() }).optional(),
  // M-47 «Шторка эскиз → полотно» (Р889 ярус 2): движок public/assets/museum-firstlook.js (mode shutter), полотно — oblozhka.
  // eskiz пуст (нет поля или null) — механика выключена; картинка эскиза — только музейная, источник в data_source.
  shtorka: z.object({ kicker: str.optional(), h2: str, lead: str.optional(),
    eskiz: z.object({ src: z.string(), width: z.number(), height: z.number(), alt: str, podpis: str, data_source: z.string().url(), license: str }).nullable().optional() }).optional(),
  // «Судьба героя» (Р889 ярус 2): кто изображён и что с ним было потом — карточки открываются по одной.
  // x/y — точка героя на холсте зума (необязательно: героя может не быть на полотне). Факты — только из утверждённых текстов дня.
  sudba: z.object({ kicker: str.optional(), h2: str, lead: str.optional(),
    geroi: z.array(z.object({ imya: str, kto: str, x: z.number().min(0).max(1).optional(), y: z.number().min(0).max(1).optional(),
      kartochki: z.array(z.object({ kogda: str, t: str })).min(2).max(8) })).min(1).max(4) }).optional(),
  // M-135 «Композиция» (схема поверх полотна): слои — линия, область, точки или рама; x/y — доли ширины/высоты холста зума.
  // Слой — только то, что видно на картине и подтверждено фактом карточки (istochnik — id факта или поле карточки).
  kompoziciya: z.object({ kicker: str.optional(), h2: str, lead: str.optional(),
    sloi: z.array(z.object({ n: str, t: str, vid: z.enum(['liniya', 'oblast', 'tochki', 'rama']), istochnik: z.string(),
      tochki: z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).default([]) })).min(2).max(6) }).optional(),
  // «Сравнение с мировой живописью»: одна западная работа близкого сюжета и времени рядом с русской (полотно — zum или oblozhka).
  // Сначала вопрос «чем русская иначе» (verno — индекс), потом разбор 2–3 предложения; каждое утверждение — из istochniki
  // (музей, Культура.РФ, искусствоведческое издание). Картинка — только с сайта музея-хранителя, PD/CC0.
  sravnenie: z.object({ kicker: str.optional(), h2: str, lead: str.optional(),
    zapad: z.object({ src: z.string(), width: z.number(), height: z.number(), alt: str, podpis: str, muzei: str, data_source: z.string().url(), license: str }),
    vopros: str, varianty: z.array(str).min(2).max(4), verno: z.number().int().min(0), razbor: z.array(str).min(2).max(3),
    istochniki: z.array(z.object({ t: str, href: z.string().url() })).min(1) }).optional(),
}).strict();

// Замки музея картин (Р879, Р1027) — только у «Искусства»; новый музей без своей схемы их не наследует (Р1179).
const zamokKartin = (d, ctx) => {
  // Р879: лента картин художника (блок #kadry) не пуста на любом адресе; собирает scripts/lenta-iskusstvo.py из карточек музея-хранителя.
  if (!d.figures.length) ctx.addIssue({ code: 'custom', path: ['figures'], message: `лента картин пуста (Р879) — собрать: python3 scripts/lenta-iskusstvo.py ${d.key}` });
  // ЗАМОК галереи художника (Р1027): на адресе den в razdely есть <section id="galereya"> с лентой .gal-row и в ней
  // не меньше GALEREYA_MIN картин; тот же порог — на живом сайте, tests/smoke/iskusstvo-390.spec.mjs.
  if (d.adres === 'den') {
    const gal = galereyaHudozhnika(d);
    if (!gal) ctx.addIssue({ code: 'custom', path: ['razdely'], message: 'ЗАМОК галереи (Р1027): нет галереи художника — <section id="galereya"> с лентой .gal-row в razdely' });
    else if (gal.kartin < GALEREYA_MIN) ctx.addIssue({ code: 'custom', path: ['razdely'], message: `ЗАМОК галереи (Р1027): в галерее художника ${gal.kartin} картин, нужно не меньше ${GALEREYA_MIN}` });
  }
};

const zamokDnya = (d, ctx) => {
  zamokObshchiy(d, ctx, {});
  if (d.stavka && (d.stavka.verno < 0 || d.stavka.verno >= d.stavka.varianty.length)) ctx.addIssue({ code: 'custom', path: ['stavka', 'verno'], message: 'номер верного варианта вне списка' });
  if (d.sravnenie && d.sravnenie.verno >= d.sravnenie.varianty.length) ctx.addIssue({ code: 'custom', path: ['sravnenie', 'verno'], message: 'номер верного варианта вне списка' });
  if (d.sravnenie && !fs.existsSync(`public${d.sravnenie.zapad.src}`)) ctx.addIssue({ code: 'custom', path: ['sravnenie', 'zapad', 'src'], message: `нет файла public${d.sravnenie.zapad.src}` });
  if (d.sravnenie && !d.zum && !d.oblozhka) ctx.addIssue({ code: 'custom', path: ['sravnenie'], message: 'нет русского полотна — нужен zum или oblozhka' });
  if (d.shtorka?.eskiz && !fs.existsSync(`public${d.shtorka.eskiz.src}`)) ctx.addIssue({ code: 'custom', path: ['shtorka', 'eskiz', 'src'], message: `нет файла эскиза public${d.shtorka.eskiz.src}` });
  d.sudba?.geroi.forEach((h, i) => { if ((h.x == null) !== (h.y == null) || (h.x != null && !d.zum)) ctx.addIssue({ code: 'custom', path: ['sudba', 'geroi', i], message: 'точка героя — x и y вместе и только при zum' }); });
  if (d.kompoziciya && !d.zum) ctx.addIssue({ code: 'custom', path: ['kompoziciya'], message: 'схема ложится на холст зума — нет zum' });
  d.kompoziciya?.sloi.forEach((s, i) => { const nado = { liniya: 2, oblast: 3, tochki: 1, rama: 0 }[s.vid]; if (s.tochki.length < nado) ctx.addIssue({ code: 'custom', path: ['kompoziciya', 'sloi', i, 'tochki'], message: `слою «${s.vid}» нужно точек не меньше ${nado}` }); });
  if (d.pazl && !d.zum) ctx.addIssue({ code: 'custom', path: ['pazl'], message: 'пазл режет холст зума — нет zum' });
  if (d.igra?.imya) {
    const html = `src/data/igry/${d.muzei}/${d.igra.imya}.html`, js = `public/muzei/${d.muzei}/igry/${d.igra.imya}.js`;
    for (const f of [html, js]) if (!fs.existsSync(f)) ctx.addIssue({ code: 'custom', path: ['igra', 'imya'], message: `игры ${d.muzei}/${d.igra.imya} нет: ${f}` });
  }
};

export const skhemaIskusstvo = polyaDnya.superRefine((d, ctx) => { zamokDnya(d, ctx); zamokKartin(d, ctx); });
// Общая схема шаблона дня (Р1179): поля те же, музейное необязательно, без замков картин.
export const skhemaObshchaya = polyaDnya.superRefine(zamokDnya);
