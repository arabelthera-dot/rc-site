// Календарь музея для движка museum-calendar-month.js на языковой странице дня (r1148, п.35): записи на языке,
// адрес дня — тот же язык, если день переведён (как naYazyke в DenIskusstvo), подписи — window.MUSEUM_CALENDAR_STROKI.
// Прежде языковая страница брала русский kalendar-dney.<хеш>.js, и при листании месяцев сетка рисовалась по-русски.
// Один файл на музей и язык — браузер берёт его из кэша, как русский src/pages/muzei/[slug]/kalendar-dney.js.ts.
import type { APIRoute } from 'astro';
import { kartochki } from '../../../../lib/dni-shablon.mjs';
import { MUZEI_S_PEREVODOM, putNaYazyke, razobratPut } from '../../../../lib/yazyki.mjs';
import { PAPKA_DNYA, chitat } from '../../../../lib/perevod-papki.mjs';
import { estPerevod } from '../../../../lib/gotovnost-perevoda.mjs';
import { kalendarDvizhkaJs } from '../../../../lib/kalendar-mesyac.mjs';

// Те же пары «музей × язык», что у страниц дня src/pages/[yazyk]/muzei/[slug]/den/[key].astro
export function getStaticPaths() {
  const pary = new Set();
  for (const k of kartochki().filter((k) => k.adres === 'den' && MUZEI_S_PEREVODOM.includes(k.muzei))) {
    const fayl = chitat(PAPKA_DNYA, `${k.muzei}-${k.key}`) ?? {};
    for (const code of Object.keys(fayl._gotovo ?? {})) if (code !== 'ru' && fayl[code]) pary.add(`${code} ${k.muzei}`);
  }
  return [...pary].map((p) => { const [yazyk, slug] = p.split(' '); return { params: { yazyk, slug } }; });
}

export const GET: APIRoute = ({ params }) => {
  const base = import.meta.env.BASE_URL, { yazyk, slug } = params as { yazyk: string; slug: string };
  const put = (k: string, href: string) => !estPerevod(slug, k, yazyk) ? href
    : putNaYazyke(razobratPut(href, base).rest, yazyk, base);
  return new Response(kalendarDvizhkaJs(slug, yazyk, base, put), { headers: { 'Content-Type': 'text/javascript' } });
};
