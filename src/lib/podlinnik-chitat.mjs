// п.498 (Р745): блоки страницы дня «Где увидеть подлинник» и «Что почитать дальше» из полей карточки
// gde_uvidet и chitat_dalshe (src/lib/forma-dnya.mjs). Включено (Р751, Р826: записи января и февраля готовы);
// PUBLIC_PODLINNIK_CHITAT=0 — выключить, страница как раньше. День без этих полей блоков не получает.
import { stroka, poUmolchaniyu } from './yazyki.mjs';

export const podlinnikChitatVkl = (env = process.env) => env.PUBLIC_PODLINNIK_CHITAT !== '0';
const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const a = (href, t) => `<a href="${e(href)}" rel="noopener" target="_blank">${t}</a>`;

// Р975 п.21: «Я видел вживую» и заметка под «Где увидеть подлинник» — тот же личный слой, что у искусства
// (rc-lichnyy-sled.js, localStorage 'rc-lichnyy', ключ '<музей>/<ММ-ДД>'). Только изобретения; день без gde_uvidet — без кнопки.
// PUBLIC_VIDEL_IZOBRETENIYA=0 — выключить, страница как раньше.
export const videlVkl = (d, env = process.env) => d.muzei === 'izobreteniya' && !!d.gde_uvidet?.length && env.PUBLIC_VIDEL_IZOBRETENIYA !== '0';
// Подписи — из src/data/stroki (язык страницы, переводит perevod.yml); s по умолчанию — русские строки.
const moyoHtml = (s) => `
    <div class="ls-moyo" hidden>
      <button type="button" class="btn ghost ls-videl" aria-pressed="false" data-net="${e(s('plVidelNet'))}" data-da="${e(s('plVidelDa'))}">${e(s('plVidelNet'))}</button>
      <label class="ls-zametka-l" for="ls-zametka">${e(s('plZametka'))}</label>
      <textarea id="ls-zametka" class="ls-zametka" rows="3" maxlength="1000"></textarea>
      <p class="ls-status" role="status" aria-live="polite">${e(s('lsHranyatsya'))}</p>
      <p class="ls-kollekciya">${e(s('lsKollekciyaPusta'))}</p>
    </div>`;
// Данные для rc-lichnyy-sled.js: ключ дня, подпись в «Моей коллекции» и первый музей. Картины нет — обоев и открытки нет.
export const videlDannye = (d, chto) => JSON.stringify({ klyuch: `${d.muzei}/${d.key}`, chto, muzej: d.gde_uvidet?.[0]?.muzej ?? '' }).replace(/</g, '\\u003c');

export function podlinnikChitatHtml(d, vkl = podlinnikChitatVkl(), videl = false, s = (k) => stroka(poUmolchaniyu, k)) {
  if (!vkl) return '';
  const bloki = [];
  if (d.gde_uvidet?.length) bloki.push(`<section class="block" id="gde-uvidet">
  <div class="wrap">
    <div class="kicker">${e(s('plGdeUvidet'))}</div>
    <ul class="sources">
${d.gde_uvidet.map((g) => `      <li>${e(g.chto)} — ${g.ssylka ? a(g.ssylka, e(g.muzej)) : e(g.muzej)}, ${e(g.gorod)}${g.goskatalog ? ` · ${a(g.goskatalog, e(s('lsZapisGoskatalog')))}` : ''}</li>`).join('\n')}
    </ul>${videl ? moyoHtml(s) : ''}
  </div>
</section>`);
  if (d.chitat_dalshe?.length) bloki.push(`<section class="block" id="chitat-dalshe">
  <div class="wrap">
    <div class="kicker">${e(s('plChitatDalshe'))}</div>
    <ul class="sources">
${d.chitat_dalshe.map((c) => `      <li>${a(c.ssylka, e(c.nazvanie))} — ${e(c.gde)}</li>`).join('\n')}
    </ul>
  </div>
</section>`);
  return bloki.map((b) => `\n${b}`).join('');
}
