#!/usr/bin/env node
// Сверка дня по эталону (Р878 шаг 3): единый счёт по 7 частям бланка страницы дня.
// node tools/sverka-etalona.mjs <музей> <ММ-ДД>
// НОВЫХ проверок нет (покрыто Р878/Р881): переиспользует те же функции, что сборка и tools/proverka-dnya.mjs.
//   7 строк = 7 частей эталона (knowledge/etalon-stranicy.md); вердикт — «готов» / «не готов».
//   Классификация ошибок схемы — по path zod (lead/igra/fakty/figures/razdely/video/audioguide/status), не по тексту.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

const { skhemaDnya } = await import('../src/lib/dni-shablon.mjs');
const { kartochkaUtv } = await import('../src/lib/skhema-utverzhdeno.mjs');
const { faktyIzUtverzhdeno, dolgPropuskov, propuskVneDolga } = await import('../src/lib/fakty-iz-utverzhdeno.mjs');
const { rasskazIzUtverzhdeno } = await import('../src/lib/rasskaz-iz-utverzhdeno.mjs');
const { standartDnya } = await import('../src/lib/standart-dnya.mjs');
const { kadryXX, bezOsnovaniya } = await import('../src/lib/zakon.mjs');
const { zapolnitIzKartochek } = await import('../src/lib/kartiny.mjs');

// Музеи, у которых «три строки до сборки» (тема/главный кадр) уже полями и под замком (Р878 шаг 2) — поле
// novyy_etalon в src/data/museums.json (Р1179 — новый музей включается строкой каталога, не правкой кода).
const MUZEI_NOVOGO_ETALONA = new Set(JSON.parse(fs.readFileSync('src/data/museums.json', 'utf8')).museums
  .filter((m) => m.novyy_etalon).map((m) => m.slug));

// 7 частей эталона → по каким path[0] ошибок схемы они собираются. Порядок — как в бланке.
const CHASTI = [
  { imya: 'заголовок и хук', puti: ['lead', 'head'] },
  { imya: 'три строки (тема/главный кадр/игра)', puti: ['igra'] },
  { imya: 'факты (10 + «Ещё 5»)', puti: ['fakty'] },
  { imya: 'кадры (≥6, привязка)', puti: ['figures', 'oblozhka'] },
  { imya: 'структура (порядок блоков)', puti: ['razdely', 'story'] },
  { imya: 'медиа (ролик, аудиогид)', puti: ['video', 'audioguide'] },
  { imya: 'статус производства', puti: ['status'] },
];
// Прочие поля схемы (quiz/sources/result/…) — «полный состав», он же часть 7 (стандарт дня, standartDnya).
const osn = (i) => String(i.path[0] ?? '');
const kChasti = (p) => Math.max(0, CHASTI.findIndex((c) => c.puti.includes(p))); // -1 → «статус производства» ниже
// Функция для конвейера дня scripts/den.mjs (Р972): те же проверки, итог — по частям, без печати и выхода.
export async function sverkaEtalona(muzei, key) {
  const oshibki = CHASTI.map(() => []);

  // Карточка шаблона дня — есть не у каждого дня.
  const kartochka = path.join('src/content/dni-shablon', muzei, `${key}.yaml`);
  if (fs.existsSync(kartochka)) {
    {
      const syro = YAML.parse(fs.readFileSync(kartochka, 'utf8'));
      // Часть 3: факты из утверждённой карточки (faktyIzUtverzhdeno) — ошибка, если день не на образце без копии.
      const izUtv = faktyIzUtverzhdeno(syro, muzei, key);
      if (izUtv.oshibki.length) oshibki[2].push(...izUtv.oshibki);
      // День не на образце сверщик фактов пропускает — ошибка, если его нет в долге (п.20 разбора 05.12, Р1035).
      else if (izUtv.propusk && !dolgPropuskov().includes(izUtv.propusk)) oshibki[2].push(propuskVneDolga(izUtv.propusk));
      else {
        const dano = rasskazIzUtverzhdeno(izUtv.syroe, muzei, key).syroe;
        // Поля картины по `kartina: <id>` (src, размеры, права, подпись) — из её карточки, как в загрузчике
        // (proveritKartochku, Р968 п.2); без этого день со ссылкой на картину ложно красный по zum/oblozhka.
        const izKartin = zapolnitIzKartochek(dano, muzei);
        oshibki[3].push(...izKartin.oshibki);
        const r = skhemaDnya(muzei).safeParse(dano);
        if (!r.success) {
          for (const i of r.error.issues) {
            const p = osn(i);
            const ch = kChasti(p);
            // Не подошло ни одной части — «полный состав» (статус производства, часть 7).
            oshibki[ch < 0 ? 6 : ch].push(`${i.path.join('.')}: ${i.message}`);
          }
        } else {
          // Часть 7: стандарт дня (полный состав) — по данным и сырой карточке, как в загрузчике.
          oshibki[6].push(...standartDnya(r.data, dano));
        }
      }
    }
  } else oshibki[0].push(`нет карточки ${kartochka}`);

  // Часть 2: «три строки» — тема и главный кадр в копии утверждённой карточки (замок шага 2, только новые музеи).
  const utv = path.join('src/data/utverzhdeno', muzei, `${key}.json`);
  if (MUZEI_NOVOGO_ETALONA.has(muzei)) {
    if (fs.existsSync(utv)) {
      const u = JSON.parse(fs.readFileSync(utv, 'utf8'));
      const r = kartochkaUtv.safeParse(u);
      if (!r.success) {
        for (const i of r.error.issues) if (['tema', 'glavnyyKadr'].includes(osn(i))) oshibki[1].push(`${i.path.join('.')}: ${i.message}`);
      } else {
        if (!r.data.tema?.geroi || !r.data.tema?.predmet) oshibki[1].push('нет темы (tema.geroi и tema.predmet) — Р878 ч.2');
        if (!r.data.glavnyyKadr?.chto || !r.data.glavnyyKadr?.baza) oshibki[1].push('нет главного кадра (glavnyyKadr.chto и glavnyyKadr.baza) — Р878 ч.2');
      }
    } else oshibki[1].push(`нет копии утверждённой карточки ${utv} — тема/главный кадр негде взять`);
  }

  // Часть 4: закон показа кадров XX века (та же функция, что в хуке сборки).
  const xx = kadryXX('.', { museum: muzei, key });
  oshibki[3].push(...xx.bez.map(bezOsnovaniya));

  // Части 3/4: сверка страницы с утверждённым (факты match, привязка кадров, повторы) — scripts/sverka-utverzhdeno.mjs.
  try {
    const { proveritMuzey } = await import('../scripts/sverka-utverzhdeno.mjs');
    const s = proveritMuzey(muzei, [key]).itog?.[0];
    if (s?.o) {
      for (const x of s.o) {
        if (/факт|порядок|странице/.test(x)) oshibki[2].push(x);
        else oshibki[3].push(x); // привязка кадров, повтор кадра
      }
    }
  } catch { /* сверки нет — не её день, часть 3/4 схема и замки уже покрыли */ }

  return CHASTI.map((c, k) => ({ imya: c.imya, oshibki: oshibki[k] }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [muzei, key] = process.argv.slice(2);
  if (!muzei || !/^\d\d-\d\d$/.test(key ?? '')) {
    console.error('запуск: node tools/sverka-etalona.mjs <музей> <ММ-ДД>');
    process.exit(1);
  }
  const oshibki = (await sverkaEtalona(muzei, key)).map((c) => c.oshibki);
  // Печать: 7 строк + вердикт.
  let vsego = 0;
  for (let i = 0; i < CHASTI.length; i++) {
    const o = oshibki[i];
    vsego += o.length;
    if (o.length) {
      console.log(`✗ ${i + 1}. ${CHASTI[i].imya} — ${o.length}`);
      for (const x of o) console.log(`   ${x}`);
    } else console.log(`✓ ${i + 1}. ${CHASTI[i].imya}`);
  }
  console.log(vsego ? `\nВЕРДИКТ: не готов (ошибок ${vsego})` : `\nВЕРДИКТ: готов по эталону`);
  process.exit(vsego ? 1 : 0);
}
