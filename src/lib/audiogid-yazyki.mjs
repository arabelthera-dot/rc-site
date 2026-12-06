// Аудиогид на языке переводной страницы (п.26 плана, r1109). Гид языка — src/data/audiogid-yazyki/<код>/<музей>/<ММ-ДД>-<код>.yaml
// (scripts/audiogid-yazyki.mjs); его mp3 озвучивает облако rc-rolik (audiogid.yml) и приносит rolik-na-sait с остановками
// по абзацам этого mp3. Пока mp3 языка нет в public/ — гид русский, как был; заголовки остановок — из перевода дня.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { failPublic } from './den-obshchee.mjs';

export function gidYazyka(d, code) {
  const f = path.posix.join('src/data/audiogid-yazyki', code, d.muzei, `${d.key}-${code}.yaml`);
  if (!d.audioguide || !fs.existsSync(f)) return d;
  const g = YAML.parse(fs.readFileSync(f, 'utf8'))?.audioguide;
  if (!g?.audioSrc || !fs.existsSync(failPublic(d.muzei, g.audioSrc))) return d;
  const stops = (d.audioguide.stops ?? []).map((s, i) => ({ ...s, ...(g.stops?.[i] && { t: g.stops[i].t, mark: g.stops[i].mark }) }));
  return { ...d, audioguide: { ...d.audioguide, audioSrc: g.audioSrc, stops } };
}
