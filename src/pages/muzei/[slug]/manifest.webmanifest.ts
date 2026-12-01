// Манифест музея для установки на телефон (Р928 п.10.5): своя область /muzei/<музей>/, имя — полное title_ru.
// Только у музеев из флага pwaMuzeya (src/data/nastroyki.json); иконки и цвета — общие с /manifest.webmanifest.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { vklyucheno } from '../../../lib/iskusstvo-dobavki.mjs';

export async function getStaticPaths() {
  return (await getCollection('museums'))
    .filter((m) => vklyucheno('pwaMuzeya', m.data.slug))
    .map((m) => ({ params: { slug: m.data.slug }, props: { m: m.data } }));
}

export const GET: APIRoute = ({ props }) => {
  const base = import.meta.env.BASE_URL;
  const m = props.m as { slug: string; title_ru: string; promise_ru?: string };
  const oblast = `${base}muzei/${m.slug}/`;
  const manifest = {
    name: m.title_ru,
    short_name: m.title_ru,
    description: m.promise_ru ?? m.title_ru,
    lang: 'ru',
    dir: 'ltr',
    id: oblast,
    start_url: `${oblast}?utm_source=pwa`,
    scope: oblast,
    display: 'standalone',
    background_color: '#060d18',
    theme_color: '#060d18',
    categories: ['education', 'books'],
    icons: [
      { src: `${base}icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${base}icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `${base}icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  return new Response(JSON.stringify(manifest, null, 2), { headers: { 'Content-Type': 'application/manifest+json' } });
};
