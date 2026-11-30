// Черновики дня (Р937, 30.11.2026): в музее из строки tolko_bolshie (src/data/karta-sayta.json) день готов,
// только когда у него есть большая страница — карточка шаблона (adres: den), анкета body, legacy_page или старый
// HTML src/data/full-pages/<музей>/<ключ>.html. Остальные дни такого музея — черновики: noindex, вне карты сайта,
// «Источник» — только ссылками, без рабочих заметок. Так делают в мире: черновик без флага «готово» поисковику не
// отдают (https://developers.google.com/search/docs/crawling-indexing/block-indexing).
import fs from 'node:fs';
import YAML from 'yaml';
import { vyshel } from './vyhod.mjs';

const karta = JSON.parse(fs.readFileSync('src/data/karta-sayta.json', 'utf8'));
const TOLKO_BOLSHIE = new Set(karta.tolko_bolshie ?? []);
let shablon;

export const tolkoBolshie = (muzei) => TOLKO_BOLSHIE.has(muzei);

/** Карточка шаблона дня с собственным адресом /den/<ключ>/ или undefined. Файл читается сам, без проверки схемы:
 *  проверку делает сборка (src/lib/dni-shablon.mjs), а здесь нужен только адрес, хук и обложка. */
export function shablonDnya(muzei, key, root = '.') {
  shablon ??= new Map();
  const id = `${muzei}/${key}`;
  if (!shablon.has(id)) {
    const f = `${root}/src/content/dni-shablon/${id}.yaml`;
    const k = fs.existsSync(f) ? YAML.parse(fs.readFileSync(f, 'utf8')) : undefined;
    shablon.set(id, k?.adres === 'den' && vyshel(k) ? k : undefined);
  }
  return shablon.get(id);
}

export const bolshayaStranica = (muzei, d, root = '.') => Boolean(d.legacy_page || d.body?.length || shablonDnya(muzei, d.key, root)
  || fs.existsSync(`${root}/src/data/full-pages/${muzei}/${d.key}.html`));

export const chernovikDnya = (muzei, d, root = '.') => tolkoBolshie(muzei) && !bolshayaStranica(muzei, d, root);

/** Источник черновика — только адреса ссылок из строки source, без заметок редакции. */
export const tolkoSsylki = (source = '') => [...new Set(String(source).match(/https?:\/\/[^\s<>"«»;,]+[^\s<>"«»;,.)]/g) ?? [])];
