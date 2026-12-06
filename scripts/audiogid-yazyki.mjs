// Аудиогид дня на языке перевода (п.26 плана, Р603: на все языки, английский в их числе, только машиной; r1109).
// Пять вопросов до изменения (Сергей, 28.09.2026):
// Что задевает — пишет src/data/audiogid-yazyki/<код>/<музей>/<ММ-ДД>-<код>.yaml (вход облака rc-rolik audiogid.yml)
//   и с «zapusk» запускает audiogid.yml; карточки дня (src/content/dni-shablon) и перевод дня не трогает.
// Что нужно — перевод дня с языком в _gotovo (scripts/perevod-dnya.mjs: audioguide.transcript.N и stops.N.title).
// Что будет без нужного — день на этом языке не пишется, на переводной странице остаётся русский гид, как было.
// Проверка до слияния — сборка: переводная страница берёт mp3 языка, только если он уже в public/ (src/lib/audiogid-yazyki.mjs).
// Откат — удалить src/data/audiogid-yazyki/<код>/… и mp3 языка в public/muzei/<музей>/; страница вернётся к русскому гиду.
// День выпуска — «ММ-ДД-<код>», не «ММ-ДД»: rolik-na-sait ставит начала абзацев mp3 в остановки этого yaml,
//   а не в русскую карточку дня. mp3 — имя русского с -<код> вместо -ru (audio-guide-udaltsova-en.mp3).
// Голос — edge-tts по языку (GOLOSA); запасной Piper в облаке только русский — для других языков выключен.
// Запуск: node scripts/audiogid-yazyki.mjs <музей> <ММ-ДД,…> <код,…> [zapusk <ветка сайта>]
// Как в мире: озвучка переводов синтезом речи по языку — голоса Azure/edge-tts
//   (https://learn.microsoft.com/azure/ai-services/speech-service/language-support?tabs=tts).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import YAML from 'yaml';
import { PAPKA_DNYA, chitat } from '../src/lib/perevod-papki.mjs';

export const PAPKA_GIDOV = 'src/data/audiogid-yazyki';
const GOLOSA = {
  en: 'en-US-GuyNeural', de: 'de-DE-ConradNeural', fr: 'fr-FR-HenriNeural', es: 'es-ES-AlvaroNeural', it: 'it-IT-DiegoNeural',
  pt: 'pt-BR-AntonioNeural', 'zh-Hans': 'zh-CN-YunxiNeural', ja: 'ja-JP-KeitaNeural', ko: 'ko-KR-InJoonNeural',
  ar: 'ar-SA-HamedNeural', hi: 'hi-IN-MadhurNeural', tr: 'tr-TR-AhmetNeural', pl: 'pl-PL-MarekNeural', uk: 'uk-UA-OstapNeural',
  nl: 'nl-NL-MaartenNeural', he: 'he-IL-AvriNeural', fa: 'fa-IR-FaridNeural', id: 'id-ID-ArdiNeural', vi: 'vi-VN-NamMinhNeural',
};
const mp3Yazyka = (src, code) => path.posix.basename(src).replace(/(-ru)?\.mp3$/, `-${code.toLowerCase()}.mp3`);

export function gidNaYazyke(k, code) {
  const fayl = chitat(PAPKA_DNYA, `${k.muzei}-${k.key}`) ?? {}, p = fayl[code];
  if (!k.audioguide?.audioSrc || !fayl._gotovo?.[code] || !p) return null;
  const transcript = (k.audioguide.transcript ?? []).map((_, i) => p[`audioguide.transcript.${i}`]);
  if (!transcript.length || transcript.some((x) => !x)) return null;
  return {
    muzei: k.muzei, key: k.key, yazyk: code,
    audioguide: {
      audioSrc: mp3Yazyka(k.audioguide.audioSrc, code),
      stops: (k.audioguide.stops ?? []).map((s, i) => ({ t: s.t, mark: s.mark, title: p[`audioguide.stops.${i}.title`] || s.title })),
      transcript,
    },
  };
}

export const failGida = (muzei, key, code) => path.posix.join(PAPKA_GIDOV, code, muzei, `${key}-${code}.yaml`);

if (import.meta.url === `file://${process.argv[1]}`) {
  const [muzei, dni, kody, cmd, vetka] = process.argv.slice(2);
  if (!kody) { console.error('node scripts/audiogid-yazyki.mjs <музей> <ММ-ДД,…> <код,…> [zapusk <ветка сайта>]'); process.exit(1); }
  for (const key of dni.split(',')) for (const code of kody.split(',')) {
    const karta = path.posix.join('src/content/dni-shablon', muzei, `${key}.yaml`);
    const k = fs.existsSync(karta) && { muzei, key, ...YAML.parse(fs.readFileSync(karta, 'utf8')) }, g = k && gidNaYazyke(k, code);
    if (!g) { console.log(`::warning::${muzei}/${key}/${code}: нет карточки, гида или готового перевода — пропущен`); continue; }
    const f = failGida(muzei, key, code);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, YAML.stringify(g, { defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN', lineWidth: 0 }));
    console.log(f);
    if (cmd !== 'zapusk') continue;
    if (!GOLOSA[code]) { console.log(`::warning::${code}: голоса нет в GOLOSA — не запущен`); continue; }
    execFileSync('gh', ['workflow', 'run', 'audiogid.yml', '-R', 'arabelthera-dot/rc-rolik', '-f', `vetka_sajta=${vetka}`,
      '-f', `put=${f}`, '-f', `golos=${GOLOSA[code]}`, '-f', 'zapasnoj_golos=false'], { stdio: 'inherit' });
  }
}
