// Ответы из окна недели по дням музея (Р975 п.27): ключ дня → дата «принято» и заявка. Пишет
// scripts/okno-otvet.mjs из комментария окна (workflow okno-otvet.yml); адрес — проверка, что ответ дошёл до сайта.
import type { APIRoute } from 'astro';

const FAYLY = import.meta.glob<{ default: Record<string, unknown> }>('../../../data/okno-otvety/*.json', { eager: true });

export function getStaticPaths() {
  return Object.entries(FAYLY).map(([put, m]) => ({
    params: { slug: put.split('/').pop()!.replace(/\.json$/, '') }, props: { otvety: m.default } }));
}

export const GET: APIRoute = ({ params, props }) =>
  new Response(JSON.stringify({ muzey: params.slug, otvety: props.otvety }, null, 2) + '\n',
    { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
