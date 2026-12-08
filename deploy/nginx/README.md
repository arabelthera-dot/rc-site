# 301 для старых адресов (nginx, сервер 45.8.146.150 — FirstVDS с 28.11.2026; прежний msk-new 185.149.145.227 снят)

Карта `rc-redirects.map` строится из `src/data/redirects.json`: `node scripts/nginx-redirects.mjs` (`--check` — сверка). Заглушки meta refresh в сборке остаются запасным путём.
Файл не входит в выкладку rsync (она пишет только в `/srv/rc-site/www`) — кладётся на сервер руками: `curl -so /srv/rc-site/rc-redirects.map https://raw.githubusercontent.com/arabelthera-dot/rc-site/main/deploy/nginx/rc-redirects.map`.

Подключение — две строки и `nginx -t && nginx -s reload`:
- в `http { }`: `map $uri $rc_redirect { include /srv/rc-site/rc-redirects.map; }` (если `nginx -t` попросит — там же `map_hash_bucket_size 128;`);
- в `server { }` сайта: `if ($rc_redirect) { return 301 $rc_redirect; }`.

Проверка: `curl -sI https://russian-civilization.ru/calendar.html` → `301` и `Location: https://russian-civilization.ru/muzei/izobreteniya/calendar/`.
Откат: убрать эти две строки, `nginx -t && nginx -s reload` — снова работают заглушки meta refresh.

# 404 на языке перевода (Р975 п.2)

Сборка кладёт «Такой страницы нет» на каждый язык перевода — `/<код>/404/` (список — `src/data/stranica-404/`). Без правки сервера под `/<код>/…` отдаётся русская `/404.html` и подменяется на языковую в браузере (скрипт в `src/pages/404.astro`). Чтобы сервер сразу отвечал на языке (и поисковики, и проверки без JS видели свой язык), — две вставки и `nginx -t && nginx -s reload`:
Правило лежит файлами (r-avto-o1, 07.12.2026), на сервер — так же, как `rc-redirects.map`: `curl -so /srv/rc-site/rc-404-yazyk-http.conf https://raw.githubusercontent.com/arabelthera-dot/rc-site/main/deploy/nginx/rc-404-yazyk-http.conf` и то же для `rc-404-yazyk-server.conf`; затем:
- в `http { }`: `include /srv/rc-site/rc-404-yazyk-http.conf;` (это `map $uri $rc_yazyk …`);
- в `server { }` сайта вместо `error_page 404 /404.html;`: `include /srv/rc-site/rc-404-yazyk-server.conf;` (это `error_page 404 @rc404;` и `location @rc404 { try_files … }`).

Проба до сервера: `scripts/nginx-404-proba.sh [путь к nginx]` — настоящий nginx без root во временной папке на порту 18404, тот же `try_files $uri $uri/ $uri.html`, что на сервере; 8 адресов (`/de/…`, `/zh-Hans/…` → своя 404; `/net/`, `/og/…`, `/te/…` без файла → русская; код 404 сохраняется). 07.12.2026 прошла на nginx 1.22.1 (пакет Debian, `dpkg -x` без установки); со старой строкой `error_page 404 /404.html;` — 3 сбоя и код 1.

Списка языков в правиле нет (r1133, 07.12.2026): прежняя строка перечисляла 39 кодов руками, и язык, добавленный после, молча оставался бы с русской 404. Теперь сервер берёт первый сегмент адреса и отдаёт `/<сегмент>/404/index.html`, если сборка её положила, иначе — русскую `/404.html` (так и для русских разделов вроде `/og/…`). Код ответа остаётся 404: `error_page` без `=` его не меняет, `try_files` в именованном location отдаёт файл, а не переадресует. Как в мире — nginx.org: [error_page](https://nginx.org/en/docs/http/ngx_http_core_module.html#error_page) с именованным location, [try_files](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files), [map](https://nginx.org/en/docs/http/ngx_http_map_module.html) с выделением из регулярного выражения.

Проверка: `curl -s -o /dev/null -w '%{http_code}' https://russian-civilization.ru/de/net-takoy-stranicy-xyz/` → `404`, `curl -s https://russian-civilization.ru/de/net-takoy-stranicy-xyz/ | grep -o '<html lang="[^"]*"'` → `lang="de"`; `/net-takoy/` и `/og/net-takoy/` → `lang="ru"`.
Откат: вернуть `error_page 404 /404.html;`, убрать `map` и `location @rc404`, `nginx -t && nginx -s reload` — снова русская 404 с подменой в браузере.
