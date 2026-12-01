// Работник музея (Р928 п.10.5): только напоминание «картина дня», без перехвата запросов и без кэша страниц.
// Напоминание — Periodic Background Sync (тег kartina-dnya): браузер сам будит работника, тот по московской дате
// берёт день из вшитого календаря и показывает уведомление; один раз в день (отметка в Cache API).
// Сервер ничего не получает: подписок push нет, адресов и идентификаторов нет. Только музеи из флага pwaMuzeya.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { vklyucheno, arhiv } from '../../../lib/iskusstvo-dobavki.mjs';

export async function getStaticPaths() {
  const days = await getCollection('days');
  return (await getCollection('museums'))
    .filter((m) => vklyucheno('pwaMuzeya', m.data.slug))
    .map((m) => ({ params: { slug: m.data.slug }, props: { m: m.data,
      est: days.filter((d) => d.data.museum === m.data.slug).map((d) => d.data.key) } }));
}

export const GET: APIRoute = ({ props }) => {
  const base = import.meta.env.BASE_URL;
  const m = props.m as { slug: string; title_ru: string };
  const est = new Set(props.est as string[]);
  const dni: Record<string, [string, string]> = {};
  for (const x of arhiv(m.slug)) if (est.has(x.date)) dni[x.date] = [x.title, x.hudozhnik ?? ''];
  const oblast = `${base}muzei/${m.slug}/`;
  const js = `'use strict';
var MUZEY=${JSON.stringify(m.title_ru)},OBLAST=${JSON.stringify(oblast)},DNI=${JSON.stringify(dni)};
function segodnya(){var p=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),o={};p.forEach(function(x){o[x.type]=x.value;});return o.month+'-'+o.day;}
self.addEventListener('install',function(){self.skipWaiting();});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim());});
function napomnit(){var k=segodnya(),d=DNI[k];if(!d)return Promise.resolve();
  return caches.open('rc-napominanie').then(function(c){return c.match('poslednee').then(function(r){return r?r.text():'';}).then(function(b){if(b===k)return;
    return self.registration.showNotification('Картина дня · '+MUZEY,{body:'«'+d[0]+'»'+(d[1]?' — '+d[1]:''),icon:'${base}icon-192.png',tag:'kartina-dnya',data:{url:OBLAST+'den/'+k+'/'}}).then(function(){return c.put('poslednee',new Response(k));});});});}
self.addEventListener('periodicsync',function(e){if(e.tag==='kartina-dnya')e.waitUntil(napomnit());});
self.addEventListener('notificationclick',function(e){e.notification.close();var u=(e.notification.data&&e.notification.data.url)||OBLAST;e.waitUntil(self.clients.openWindow(u));});
`;
  return new Response(js, { headers: { 'Content-Type': 'text/javascript' } });
};
