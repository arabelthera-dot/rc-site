// Ответы из окна недели по дням музея (Р975 п.27): ключ дня → дата «принято» и заявка. Пишет
// scripts/okno-otvet.mjs из комментария окна (workflow okno-otvet.yml) — файл на день, data/okno-otvety/<музей>/<ММ-ДД>.json;
// адрес собирает их по музею — проверка, что ответ дошёл до сайта.
import type { APIRoute } from 'astro';

const FAYLY = import.meta.glob<{ default: Record<string, unknown> }>('../../../data/okno-otvety/*/*.json', { eager: true });

export function getStaticPaths() {
  const muzei: Record<string, Record<string, unknown>> = {};
  for (const put of Object.keys(FAYLY).sort()) {
    const [muzey, fayl] = put.split('/').slice(-2);
    (muzei[muzey] ??= {})[fayl.replace(/\.json$/, '')] = FAYLY[put].default;
  }
  return Object.entries(muzei).map(([slug, otvety]) => ({ params: { slug }, props: { otvety } }));
}

export const GET: APIRoute = ({ params, props }) =>
  new Response(JSON.stringify({ muzey: params.slug, otvety: props.otvety }, null, 2) + '\n',
    { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
