#!/usr/bin/env bash
# Проба правила «404 на языке перевода» (deploy/nginx/rc-404-yazyk-*.conf) настоящим nginx до установки на сервер.
# Запуск: scripts/nginx-404-proba.sh [путь к nginx]  — без root: временная папка, порт 18404, свой pid; код 1 при сбое.
# Сайт-образец повторяет сервер: try_files $uri $uri/ $uri.html =404 (deploy.yml), русская /404.html и /de/404/index.html.
set -euo pipefail
NGX=${1:-nginx}; KOREN=$(cd "$(dirname "$0")/.." && pwd); T=$(mktemp -d); PORT=18404
trap '[ -f "$T/pid" ] && kill "$(cat "$T/pid")" 2>/dev/null; rm -rf "$T"' EXIT
mkdir -p "$T/www/de/404" "$T/www/zh-Hans/404" "$T/www/og" "$T/logs"
echo '<html lang="ru">' > "$T/www/404.html"
echo '<html lang="de">' > "$T/www/de/404/index.html"
echo '<html lang="zh-Hans">' > "$T/www/zh-Hans/404/index.html"
echo '<html lang="de">est</html>' > "$T/www/de/est.html"
cat > "$T/nginx.conf" <<K
pid $T/pid; error_log $T/logs/error.log; daemon on;
events {}
http {
  access_log off; client_body_temp_path $T; proxy_temp_path $T; fastcgi_temp_path $T; uwsgi_temp_path $T; scgi_temp_path $T;
  include $KOREN/deploy/nginx/rc-404-yazyk-http.conf;
  server {
    listen 127.0.0.1:$PORT; root $T/www;
    location / { try_files \$uri \$uri/ \$uri.html =404; }
    include $KOREN/deploy/nginx/rc-404-yazyk-server.conf;
  }
}
K
"$NGX" -t -q -p "$T" -c "$T/nginx.conf"
"$NGX" -p "$T" -c "$T/nginx.conf"
sleep 0.5
python3 - "$PORT" <<'P'
import sys, urllib.request, urllib.error, re
port = sys.argv[1]
zhdu = [('/de/net-takoy/', 404, 'de'), ('/de/a/b/net/', 404, 'de'), ('/zh-Hans/net/', 404, 'zh-Hans'),
        ('/net-takoy/', 404, 'ru'), ('/og/net/', 404, 'ru'), ('/te/net/', 404, 'ru'), ('/de/404/', 200, 'de'), ('/de/est', 200, 'de')]
plokho = 0
for put, kod, yaz in zhdu:
    try:
        r = urllib.request.urlopen(f'http://127.0.0.1:{port}{put}'); k, b = r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        k, b = e.code, e.read().decode()
    l = (re.findall(r'lang="([^"]*)"', b) or ['—'])[0]
    ok = (k, l) == (kod, yaz); plokho += not ok
    print(('ok  ' if ok else 'СБОЙ'), put, k, l, '' if ok else f'(ждали {kod} {yaz})')
sys.exit(1 if plokho else 0)
P
