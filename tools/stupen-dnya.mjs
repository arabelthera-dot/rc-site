#!/usr/bin/env node
// Ступень готовности дня (Р975 п.28, мера 2.1): node tools/stupen-dnya.mjs <музей> <ММ-ДД> [--podrobno].
// Три ступени вместо «да/нет»: «можно показывать», «надо доделать — вот список», «нельзя».
// НОВЫХ проверок нет: сводит то, что уже собирают tools/sverka-etalona.mjs (7 частей эталона, сверка с утверждённым,
// закон кадров XX века) и tools/proverka-dnya.mjs (схемы days и utverzhdeno, отказы Сергея, размеры картинок,
// проверки качества). Шаг 4 tools/otpravka-dnya.mjs (сценарий ролика в rc-rolik) — про отправку, не про день: не берём.
// Ступень НЕ заменяет слово Сергея: даже «можно показывать» — день всё равно идёт к Сергею, сама ничего не
// выкладывает и не утверждает. Сборку не останавливает (Р627): только команда, выход всегда 0.
// Откат: удалить этот файл и tests/stupen-dnya.mjs.
import fs from 'node:fs';
import path from 'node:path';

// ── Пороги: какая причина какого уровня. Одно место — правка уровня только здесь. ──────────────────────────────
// otkaz — день нельзя показывать: ломает сборку, нарушает закон или расходится с утверждённым текстом (Р627 п.1).
// meloch — показывать можно после доделки: сборка проходит, проверка сама пишет только предупреждение.
export const PRAVILA = {
  net_dnya: { uroven: 'otkaz', slovami: 'дня нет: ни карточки, ни записи дня' },
  // Ошибка схемы карточки или записи — сборка сайта упадёт (тот же safeParse, что у сборки).
  shema: { uroven: 'otkaz', slovami: 'карточка дня не сходится с образцом — сайт не соберётся (не хватает поля или файла)' },
  // Стандарт дня (standartDnya) — у сборки это ошибка, не предупреждение.
  sostav: { uroven: 'otkaz', slovami: 'не хватает обязательной части дня по стандарту' },
  // Р878 ч.2 «три строки до сборки» — у музеев нового эталона замок сборки.
  tema: { uroven: 'otkaz', slovami: 'нет темы дня: кто герой и о каком предмете день' },
  glavnyy_kadr: { uroven: 'otkaz', slovami: 'нет главного кадра: что на нём и из какой базы' },
  // Р627 п.1: страница дня — только из утверждённого текста.
  fakty: { uroven: 'otkaz', slovami: 'факты на странице расходятся с утверждённой карточкой (состав или порядок)' },
  // Закон показа кадров XX века (src/lib/zakon.mjs) — хук сборки.
  kadr_xx: { uroven: 'otkaz', slovami: 'кадр XX века без основания показа' },
  // Отказы Сергея (src/data/otkazy-pravila.json) — то, что Сергей уже запретил.
  otkaz_sergeya: { uroven: 'otkaz', slovami: 'в тексте то, от чего Сергей уже отказался' },
  // Привязка кадра к факту (scripts/sverka-utverzhdeno.mjs) — проверка не блокирует сборку (Р627 п.2).
  k_faktu: { uroven: 'meloch', slovami: 'у кадра нет «к факту» или он стоит у чужого факта — перевесить' },
  povtor_kadra: { uroven: 'meloch', slovami: 'один и тот же кадр показан дважды — заменить второй' },
  // Размер картинки: размеры в карточке не совпали с файлом (src/lib/kartinki-fajly.mjs) — сборка берёт из файла.
  razmer: { uroven: 'meloch', slovami: 'размер картинки в карточке не совпал с файлом — поправить цифры' },
  // Проверки качества (src/lib/proverki-kachestva.mjs, Р909) — только предупреждения.
  povtor_teksta: { uroven: 'meloch', slovami: 'одна и та же фраза повторяется в разных блоках — переписать одну' },
  ssylka: { uroven: 'meloch', slovami: 'ссылка на источник не открывается или сомнительна — найти рабочую' },
  licenziya: { uroven: 'meloch', slovami: 'у снимка не указана лицензия или он из Русского музея — уточнить права' },
};

export const STUPENI = { mozhno: 'можно показывать', dodelat: 'надо доделать', nelzya: 'нельзя' };

// Правило отнесения: хоть один отказ → «нельзя»; только мелочи → «надо доделать»; ничего → «можно показывать».
export function stupen(prichiny) {
  const ur = (p) => PRAVILA[p.vid]?.uroven ?? 'otkaz'; // неизвестная причина — строже, не мягче
  const otkazy = prichiny.filter((p) => ur(p) === 'otkaz');
  const melochi = prichiny.filter((p) => ur(p) === 'meloch');
  const st = otkazy.length ? 'nelzya' : melochi.length ? 'dodelat' : 'mozhno';
  // Список простыми словами: одна строка на вид причины, сколько мест; отказы — первыми.
  const spisok = [];
  for (const gruppa of [otkazy, melochi]) {
    const po = new Map();
    for (const p of gruppa) po.set(p.vid, [...(po.get(p.vid) ?? []), p.tekst]);
    for (const [vid, teksty] of po) spisok.push({ vid, uroven: ur({ vid }), slovami: PRAVILA[vid]?.slovami ?? vid, mest: teksty.length, teksty });
  }
  return { stupen: st, imya: STUPENI[st], spisok };
}

// Сбор причин дня из существующих проверок. Каждая строка — {vid, tekst}; tekst — исходная строка проверки.
export async function prichinyDnya(muzei, key) {
  const pr = [];
  const dobav = (vid, teksty) => { for (const t of teksty) pr.push({ vid, tekst: String(t) }); };
  const kartochka = path.join('src/content/dni-shablon', muzei, `${key}.yaml`);
  const zapis = path.join('src/content/days', muzei, `${key}.json`);
  if (!fs.existsSync(kartochka) && !fs.existsSync(zapis)) { dobav('net_dnya', [`${muzei}/${key}`]); return pr; }

  // 1. Эталон: 7 частей (tools/sverka-etalona.mjs). Части — по порядку CHASTI там же.
  if (fs.existsSync(kartochka)) {
    const { sverkaEtalona } = await import('./sverka-etalona.mjs');
    const chasti = await sverkaEtalona(muzei, key);
    chasti.forEach((c, i) => {
      for (const t of c.oshibki) {
        if (i === 1 && /tema|нет темы/.test(t)) dobav('tema', [t]);
        else if (i === 1 && /glavnyyKadr|главного кадра/.test(t)) dobav('glavnyy_kadr', [t]);
        else if (i === 2) dobav(/^fakty|^нет карточки|не на образце/.test(t) ? 'shema' : 'fakty', [t]);
        else if (i === 3 && /нет основания показа/.test(t)) dobav('kadr_xx', [t]);
        else if (i === 3 && /привязки к факту|чужой кадр|а он к /.test(t)) dobav('k_faktu', [t]);
        else if (i === 3 && /кадр повторяется/.test(t)) dobav('povtor_kadra', [t]);
        else if (i === 6 && !/^[\w.]+: /.test(t)) dobav('sostav', [t]);
        else dobav('shema', [t]);
      }
    });
    // 2. Предупреждения карточки (как в tools/proverka-dnya.mjs): размеры картинок и проверки качества.
    const { SKHEMY } = await import('../src/lib/dni-shablon.mjs');
    if (SKHEMY[muzei]) {
      const { proveritKartochku } = await import('../src/lib/den-obshchee.mjs');
      const k = proveritKartochku(kartochka, muzei, SKHEMY[muzei]);
      dobav('razmer', k.preduprezhdeniya);
      for (const t of k.kachestvo ?? []) {
        dobav(/\[п\.29/.test(t) ? 'povtor_teksta' : /\[п\.30/.test(t) ? 'ssylka' : 'licenziya', [t]);
      }
    }
  } else {
    // Дня-карточки нет — закон кадров XX века всё равно по записи (та же функция, что в sverka-etalona).
    const { kadryXX, bezOsnovaniya } = await import('../src/lib/zakon.mjs');
    dobav('kadr_xx', kadryXX('.', { museum: muzei, key }).bez.map(bezOsnovaniya));
  }

  // 3. Запись дня — схема days (tools/proverka-dnya.mjs).
  if (fs.existsSync(zapis)) {
    const { shemaDnya } = await import('../src/lib/proverka-posta.mjs');
    const r = (await shemaDnya()).safeParse(JSON.parse(fs.readFileSync(zapis, 'utf8')));
    if (!r.success) dobav('shema', r.error.issues.map((i) => `${zapis} ${i.path.join('.')}: ${i.message}`));
  }
  // 4. Копия утверждённого — схема utverzhdeno (tools/proverka-dnya.mjs); тема/главный кадр уже в части 2 эталона.
  const utv = path.join('src/data/utverzhdeno', muzei, `${key}.json`);
  if (fs.existsSync(utv)) {
    const { kartochkaUtv } = await import('../src/lib/skhema-utverzhdeno.mjs');
    const r = kartochkaUtv.safeParse(JSON.parse(fs.readFileSync(utv, 'utf8')));
    if (!r.success) {
      const ne = r.error.issues.filter((i) => !['tema', 'glavnyyKadr'].includes(String(i.path[0])));
      dobav('shema', ne.map((i) => `${utv} ${i.path.join('.')}: ${i.message}`));
    }
  }
  // 5. Отказы Сергея (tools/proverka-dnya.mjs, Р975 п.24).
  const { proveritOtkazy } = await import('../src/lib/otkazy-pravila.mjs');
  dobav('otkaz_sergeya', proveritOtkazy(muzei, key).map((h) => `[отказ ${h.id}] ${h.prichina} — «${h.kusok}»`));
  return pr;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argi = process.argv.slice(2);
  const [muzei, key] = argi.filter((a) => !a.startsWith('--'));
  if (!muzei || !/^\d\d-\d\d$/.test(key ?? '')) {
    console.error('запуск: node tools/stupen-dnya.mjs <музей> <ММ-ДД> [--podrobno]');
    process.exit(1);
  }
  // Проверки по ходу пишут свои предупреждения в консоль — здесь они уже в списке, печать не дублируем.
  const warn = console.warn; console.warn = () => {};
  const itog = stupen(await prichinyDnya(muzei, key));
  console.warn = warn;
  console.log(`${muzei}/${key}: ${itog.imya.toUpperCase()}`);
  if (itog.spisok.length) console.log(itog.stupen === 'nelzya' ? 'Почему нельзя и что доделать:' : 'Что доделать:');
  for (const s of itog.spisok) {
    console.log(`  ${s.uroven === 'otkaz' ? '✗' : '·'} ${s.slovami}${s.mest > 1 ? ` (мест: ${s.mest})` : ''}`);
    if (argi.includes('--podrobno')) for (const t of s.teksty) console.log(`      ${t.split('\n').join('\n      ')}`);
  }
  console.log('Ступень — подсказка, не решение: день всё равно идёт к Сергею, сам не выкладывается и не утверждается.');
}
