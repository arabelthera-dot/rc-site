#!/usr/bin/env node
// Р1035 п.23: подпись длины = сам файл. По собранной сборке, на всех языках:
//  гид — durationLabel в window.MUSEUM_AUDIOGUIDE против mp3 (zaVremya на языке <html lang>);
//  ролик — число в заголовке и в значке против horizontal.sec реестра, а sec — против mp4, если он в сборке.
// Запуск: node scripts/dlitelnost-podpis.mjs --dist dist; самопроверка: --proba.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { mp3Sek } from '../src/lib/mp3-sek.mjs';
import { mp4Sek } from './media-dnya.mjs';
import { zaVremya } from '../src/lib/den-obshchee.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const STRANICA = /(?:^|\/)muzei\/([^/]+)\/den\/([^/]+)\/index\.html$/;

// Любые цифры Юникода (৪১, ۴۱) — в число: блок цифр идёт подряд от нуля.
const nol = (cp) => { while (/\p{Nd}/u.test(String.fromCodePoint(cp - 1))) cp -= 1; return cp; };
const chisla = (t) => (String(t).match(/\p{Nd}+/gu) || []).map((x) => Number([...x].map((c) => c.codePointAt(0) - nol(c.codePointAt(0))).join('')));
const bezTegov = (t) => t.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

export function proverit(html, muzei, root, schet = {}) {
  const brak = [];
  const lang = html.match(/<html[^>]*\blang=["']([^"']+)/i)?.[1] || 'ru';
  const gid = html.match(/MUSEUM_AUDIOGUIDE\s*=\s*\{[\s\S]*?<\/script>/)?.[0];
  if (gid) {
    const src = gid.match(/audioSrc["']?\s*:\s*(['"])([^'"]+)\1/)?.[2];
    const podpis = gid.match(/durationLabel["']?\s*:\s*(['"])((?:\\.|(?!\1).)*)\1/)?.[2];
    const u = src?.split(/[?#]/)[0];
    const f = u && path.join(root, u.startsWith('/') ? path.posix.normalize(u) : path.posix.join('muzei', muzei, u));
    if (podpis != null && f && fs.existsSync(f)) {
      schet.gid = (schet.gid || 0) + 1;
      const nado = zaVremya(mp3Sek(fs.readFileSync(f)), lang);
      if (podpis !== nado) brak.push(`гид: «${podpis}», а файл ${u} — «${nado}»`);
    }
  }
  const sekciya = html.match(/<section\b[^>]*\bid=["']video["'][\s\S]*?<\/section>/i)?.[0];
  const klyuch = sekciya?.match(/data-rc-video=["']([^"']+)/)?.[1];
  const reestr = klyuch && path.join(root, 'video/registry', `${klyuch}.json`);
  if (reestr && fs.existsSync(reestr)) {
    const h = JSON.parse(fs.readFileSync(reestr, 'utf8')).horizontal || {};
    const n = Number.isFinite(h.sec) ? Math.round(h.sec) : null;
    if (n) {
      schet.rolik = (schet.rolik || 0) + 1;
      const h2 = bezTegov(sekciya.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || '');
      const v2 = chisla(h2);
      // По-русски длина в заголовке — только «История в/за N …» (у «28 панфиловцев» число не про длину).
      if (v2.length === 1 && v2[0] !== n && (lang !== 'ru' || /^История (в|за) /.test(h2))) brak.push(`ролик ${klyuch}: заголовок «${h2}», а в реестре ${n} с`);
      const znachok = bezTegov(sekciya.match(/<span\b[^>]*data-rc-video-field[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
      const vz = chisla(znachok);
      if (vz.length && vz[0] !== n) brak.push(`ролик ${klyuch}: значок «${znachok}», а в реестре ${n} с`);
      const mp4 = h.local && path.join(root, h.local.replace(/^\/+/, ''));
      if (mp4 && fs.existsSync(mp4)) {
        const s = mp4Sek(fs.readFileSync(mp4));
        if (s && Math.abs(s - h.sec) > 1) brak.push(`ролик ${klyuch}: в реестре ${h.sec} с, а файл ${h.local} — ${s.toFixed(1)} с`);
      }
    }
  }
  return brak;
}

function obhod(root) {
  const brak = [];
  let stranic = 0;
  const schet = {};
  const idti = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { idti(p); continue; }
      const m = path.relative(root, p).split(path.sep).join('/').match(STRANICA);
      if (!m) continue;
      stranic++;
      for (const b of proverit(fs.readFileSync(p, 'utf8'), m[1], root, schet)) brak.push(`${path.relative(root, p)}: ${b}`);
    }
  };
  idti(root);
  return { brak, stranic, schet };
}

function proba() {
  const t = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'dlitelnost-'));
  // mp3 из 300 кадров — длину считает mp3Sek, подпись берём у того же zaVremya: совпала — тихо, ручная — брак.
  const kadr = Buffer.alloc(417); kadr.set([0xff, 0xfb, 0x90, 0x64]);
  fs.mkdirSync(path.join(t, 'muzei/m'), { recursive: true });
  fs.writeFileSync(path.join(t, 'muzei/m/g.mp3'), Buffer.concat(Array(300).fill(kadr)));
  const sek = mp3Sek(fs.readFileSync(path.join(t, 'muzei/m/g.mp3')));
  fs.mkdirSync(path.join(t, 'video/registry/m'), { recursive: true });
  fs.writeFileSync(path.join(t, 'video/registry/m/r.json'), JSON.stringify({ horizontal: { sec: 46.6, local: 'video/m/r.mp4' } }));
  const str = (lang, podpis, h2, znachok) => `<html lang="${lang}"><script>window.MUSEUM_AUDIOGUIDE={audioSrc:"g.mp3",durationLabel:"${podpis}"};</script>`
    + `<section class="block" id="video"><h2 style="margin:0">${h2}</h2><span data-rc-video-field="x">${znachok}</span><video data-rc-video="m/r"></video></section>`;
  const sluchai = [
    ['ru верно', str('ru', zaVremya(sek), 'История в 47 секунд', '47 секунд'), 0],
    ['bn верно', str('bn', zaVremya(sek, 'bn'), 'গল্প ৪৭ সেকেন্ডে', '47 s'), 0],
    ['ручная подпись гида', str('ru', 'около двух минут', 'История в 47 секунд', '47 секунд'), 1],
    ['русская подпись на английской', str('en', zaVremya(sek), 'The story in 47 seconds', '47 s'), 1],
    ['заголовок ролика руками', str('en', zaVremya(sek, 'en'), 'The story in 41 seconds', '47 s'), 1],
    ['значок руками', str('ru', zaVremya(sek), 'Ролик', '40 секунд'), 1],
    ['число в заголовке не про длину', str('ru', zaVremya(sek), '28 панфиловцев: Дубосеково', '47 сек'), 0],
    ['русский заголовок руками', str('ru', zaVremya(sek), 'История в 41 секунду', '47 сек'), 1],
  ];
  let ok = true;
  for (const [imya, html, zhdu] of sluchai) {
    const b = proverit(html, 'm', t);
    if (b.length !== zhdu) { ok = false; console.error(`проба «${imya}»: ждали ${zhdu}, вышло ${b.length} ${b.join('; ')}`); }
  }
  fs.rmSync(t, { recursive: true, force: true });
  if (!ok) process.exit(1);
  console.log(`проба: ${sluchai.length} случаев сошлись`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv.includes('--proba')) proba();
  else {
    const root = arg('--dist', 'dist');
    if (!fs.existsSync(root)) { console.error(`нет папки ${root}`); process.exit(2); }
    const { brak, stranic, schet } = obhod(root);
    // Ни одной сверенной подписи — значит, mp3 или реестр не доехали в сборку: тихий зелёный хуже красного.
    if (!schet.gid || !schet.rolik) brak.push(`сверять не с чем: гидов ${schet.gid || 0}, роликов ${schet.rolik || 0} — нет mp3 или video/registry в сборке`);
    for (const b of brak) console.log(`::error::длительность: ${b}`);
    if (brak.length) { console.error(`подпись длины не совпала с файлом: ${brak.length} (страниц дней ${stranic})`); process.exit(1); }
    console.log(`подпись длины = файл: страниц дней ${stranic}, расхождений нет (гидов ${schet.gid}, роликов ${schet.rolik})`);
  }
}
