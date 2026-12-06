# 301 для старых адресов (nginx, сервер msk-new)

Карта `rc-redirects.map` строится из `src/data/redirects.json`: `node scripts/nginx-redirects.mjs` (`--check` — сверка). Заглушки meta refresh в сборке остаются запасным путём.
Файл не входит в выкладку rsync (она пишет только в `/srv/rc-site/www`) — кладётся на сервер руками: `curl -so /srv/rc-site/rc-redirects.map https://raw.githubusercontent.com/arabelthera-dot/rc-site/main/deploy/nginx/rc-redirects.map`.

Подключение — две строки и `nginx -t && nginx -s reload`:
- в `http { }`: `map $uri $rc_redirect { include /srv/rc-site/rc-redirects.map; }` (если `nginx -t` попросит — там же `map_hash_bucket_size 128;`);
- в `server { }` сайта: `if ($rc_redirect) { return 301 $rc_redirect; }`.

Проверка: `curl -sI https://russian-civilization.ru/calendar.html` → `301` и `Location: https://russian-civilization.ru/muzei/izobreteniya/calendar/`.
Откат: убрать эти две строки, `nginx -t && nginx -s reload` — снова работают заглушки meta refresh.

# 404 на языке перевода (Р975 п.2)

Сборка кладёт «Такой страницы нет» на каждый язык перевода — `/<код>/404/` (список — `src/data/stranica-404/`). Без правки сервера под `/<код>/…` отдаётся русская `/404.html` и подменяется на языковую в браузере (скрипт в `src/pages/404.astro`). Чтобы сервер сразу отвечал на языке (и поисковики, и проверки без JS видели свой язык), в `server { }` сайта — одна строка, коды через `|`:
- `location ~ ^/(en|zh-Hans|es|ar|fr|de|pt|hi|he|fa|bn|ur|id|ja|ko|vi|tr|it|pl|uk|nl|th|ta|te|mr|gu|kn|pa|sw|ms|uz|az|kk|my|am|ro|ha|ps|km)/ { error_page 404 /$1/404/; try_files $uri $uri/ $uri.html =404; }`

Проверка: `curl -s https://russian-civilization.ru/en/net-takoy/ | grep -o '<html lang="[^"]*"'` → `lang="en"`, код ответа 404.
Откат: убрать строку, `nginx -t && nginx -s reload` — снова русская 404 с подменой в браузере.
