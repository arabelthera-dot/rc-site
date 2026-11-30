// Субтитры ролика на языках перевода (Р909 п.28): русские субтитры ролика (day-<imya>.vtt, их кладёт rolik-na-sait.mjs)
// машина переводит тем же NLLB-200, что и день (scripts/perevod-nllb.py, b8), и кладёт рядом day-<imya>.<код>.vtt —
// дорожка <track> на каждый язык. Строки русских субтитров рвут предложение посередине («…ярмарку русской» / «живописи…»),
// поэтому в переводчик идут целые предложения: время предложения — от знака, на котором оно начинается, до знака, на котором
// кончается (внутри строки — пропорционально знакам). Перевод снова режется на строки не длиннее 42 знаков (16 — у письма
// без пробелов), время предложения делится между ними по длине. В файле — отпечаток русского подлинника (NOTE): сменился
// ролик — перевод устарел и делается заново, свежий не трогается.
// Как в мире: WebVTT — https://www.w3.org/TR/webvtt1/ ; дорожка на язык — https://developer.mozilla.org/en-US/docs/Web/HTML/Element/track ;
// 42 знака в строке — https://partnerhelp.netflixstudios.com/hc/en-us/articles/217350977-English-USA-Timed-Text-Style-Guide ;
// перевод предложениями с раскладкой по времени — https://github.com/SubtitleEdit/subtitleedit (автоперевод: строки сливаются в предложения и снова делятся).
// Выключено (Р909: новое — под выключенным флагом): VKL_SUBTITRY_YAZYKI = false — файлы переводов делаются, на странице
// остаётся одна русская дорожка. Включает Джарвис после проверки 01-01 и 01-02. Откат — удалить этот файл и вызов в rolik-ryadom.mjs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const VKL_SUBTITRY_YAZYKI = false;
export const MUZEI_SUBTITROV = ['iskusstvo'];
const DLINA = 42;
const DLINA_BEZ_PROBELOV = 16;
const BEZ_PROBELOV = /^(zh|ja|th|my|km)/;
export const ruVtt = (imya) => /^day-[^.]+\.vtt$/.test(path.basename(imya));
export const imyaPerevoda = (ruPut, code) => ruPut.replace(/\.vtt$/, `.${code}.vtt`);
export const otpechatok = (tekst) => crypto.createHash('sha256').update(tekst).digest('hex').slice(0, 16);

const ms = (t) => { const [h, m, s] = t.split(':'); return Math.round((Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000); };
const vremya = (x) => {
  const z = (n, k = 2) => String(n).padStart(k, '0');
  return `${z(Math.floor(x / 3600000))}:${z(Math.floor(x / 60000) % 60)}:${z(Math.floor(x / 1000) % 60)}.${z(x % 1000, 3)}`;
};

export function razobratVtt(tekst) {
  const repliki = [];
  for (const blok of tekst.replace(/\r/g, '').split(/\n{2,}/)) {
    const stroki = blok.split('\n');
    const i = stroki.findIndex((s) => s.includes('-->'));
    if (i < 0) continue;
    const [a, b] = stroki[i].split('-->').map((s) => s.trim().split(/\s+/)[0]);
    const t = stroki.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (t) repliki.push({ start: ms(a), end: ms(b), t });
  }
  return repliki;
}

// конец предложения внутри куска без пауз — . ! ? … перед пробелом и заглавной/кавычкой/тире; «В. Г. Перов» — не конец (как KONEC в perevod-nllb.py)
const KONEC = /(?<=[.!?…])(?<!(?:^|\s)[A-ZА-ЯЁ]\.)\s+(?=[«"„(\[—A-ZА-ЯЁ0-9])/g;

// пауза голоса не короче PAUZA мс — тоже граница: в сценарии у заголовка сцены точки нет («…трое детей» / «Трое детей…»)
const PAUZA = 400;

export function predlozheniya(repliki) {
  const kuski = [[]];
  repliki.forEach((r, n) => { if (n && r.start - repliki[n - 1].end >= PAUZA) kuski.push([]); kuski.at(-1).push(r); });
  return kuski.flatMap(predlozheniyaKuska);
}

function predlozheniyaKuska(repliki) {
  let vse = '';
  const tochki = []; // на каждый знак общей строки — его время
  repliki.forEach((r, n) => {
    if (n) { vse += ' '; tochki.push(r.start); }
    for (let k = 0; k < r.t.length; k++) tochki.push(r.start + Math.round(((r.end - r.start) * k) / r.t.length));
    vse += r.t;
  });
  // предложение кончается на последнем знаке строки — до конца строки; посреди строки — там, где начинается следующее
  const konecRepliki = [];
  repliki.forEach((r) => { for (let k = 0; k <= r.t.length; k++) konecRepliki.push(k >= r.t.length - 1 ? r.end : null); });
  const out = [];
  let ot = 0;
  for (const m of [...vse.matchAll(KONEC), { index: vse.length, 0: '' }]) {
    const t = vse.slice(ot, m.index).trim();
    if (t) {
      const posl = ot + vse.slice(ot, m.index).trimEnd().length - 1;
      out.push({ t, start: tochki[ot], end: konecRepliki[posl] ?? tochki[m.index + m[0].length] });
    }
    ot = m.index + m[0].length;
  }
  return out;
}

// перевод одного предложения → строки субтитров: по словам до DLINA знаков (без пробелов — по знакам), время — по длине
export function razlozhit(t, start, end, code) {
  const bez = BEZ_PROBELOV.test(code);
  const predel = bez ? DLINA_BEZ_PROBELOV : DLINA;
  const kuski = [];
  if (bez) {
    const znaki = [...t];
    const n = Math.ceil(znaki.length / predel);
    const shag = Math.ceil(znaki.length / n);
    for (let i = 0; i < znaki.length; i += shag) kuski.push(znaki.slice(i, i + shag).join(''));
  } else {
    const slova = t.split(/\s+/).filter(Boolean);
    const n = Math.max(1, Math.ceil(t.length / predel));
    const cel = t.length / n; // ровные строки, а не «полная + огрызок»
    let s = '';
    for (const w of slova) {
      if (s && (s.length + 1 + w.length > predel || (s.length >= cel && kuski.length < n - 1))) { kuski.push(s); s = w; } else s = s ? `${s} ${w}` : w;
    }
    if (s) kuski.push(s);
  }
  const vsego = kuski.reduce((a, k) => a + [...k].length, 0) || 1;
  let ot = start, nakopleno = 0;
  return kuski.map((k, i) => {
    nakopleno += [...k].length;
    const do_ = i === kuski.length - 1 ? end : start + Math.round(((end - start) * nakopleno) / vsego);
    const r = { start: ot, end: do_, t: k };
    ot = do_;
    return r;
  });
}

export function sobratVtt(repliki, code, istochnik) {
  return `WEBVTT\nKind: subtitles\nLanguage: ${code}\n\nNOTE istochnik ${istochnik} — машинный перевод NLLB-200 (scripts/subtitry-perevod.mjs), руками не правится\n\n`
    + repliki.map((r) => `${vremya(r.start)} --> ${vremya(r.end)}\n${r.t}`).join('\n\n') + '\n';
}

export const otpechatokFaila = (put) => (fs.existsSync(put) ? fs.readFileSync(put, 'utf8').match(/^NOTE istochnik (\w+)/m)?.[1] : null);

// дорожки переводов для страницы: только свежие (отпечаток совпадает с русским подлинником) и только при включённом флаге
export function dorozhkiPerevoda(ruFail, ruAdres, yazyki, muzei, vkl = VKL_SUBTITRY_YAZYKI) {
  if (!vkl || !MUZEI_SUBTITROV.includes(muzei) || !fs.existsSync(ruFail)) return [];
  const svezh = otpechatok(fs.readFileSync(ruFail, 'utf8'));
  return yazyki.filter((y) => y.code !== 'ru' && otpechatokFaila(imyaPerevoda(ruFail, y.code)) === svezh)
    .map((y) => ({ code: y.code, name: y.name, src: ruAdres.replace(/\.vtt(\?|$)/, `.${y.code}.vtt$1`) }));
}
