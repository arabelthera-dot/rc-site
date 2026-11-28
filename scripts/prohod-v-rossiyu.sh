#!/usr/bin/env bash
# Прямой путь до сервера 45.8.146.150:22 (FirstVDS, pereezd-sayta-2811) из облака GitHub.
# Проходы Cloudflare (RU_MOST) и bore.pub (RU_MOST2) — заплатка Р813 на время, когда msk-new был закрыт из-за
# границы — убраны вместе с переездом: новый сервер доступен напрямую, переменные очищены.
# Печатает пусто (без ProxyCommand) и код 0, если порт 22 ответил баннером SSH; иначе код 1. Сервер сверяется
# по known_hosts вызывающего: подмена по пути невозможна.
# Запуск: SSH_MOST=$(scripts/prohod-v-rossiyu.sh)
# С командой — прямой путь, команда видит $SSH_MOST пустым: scripts/prohod-v-rossiyu.sh -- команда …
set -euo pipefail
otvet() { timeout 25 bash -c "exec 3<>/dev/tcp/$1/$2 && head -c 7 <&3" 2>/dev/null | grep -q '^SSH-2.0'; }

if [ "${1:-}" = "--" ]; then
  shift
  if otvet 45.8.146.150 22; then SSH_MOST="" "$@"; else echo "::error::сервер 45.8.146.150:22 не ответил баннером SSH" >&2; exit 1; fi
else
  if otvet 45.8.146.150 22; then exit 0; else echo "::error::сервер 45.8.146.150:22 не ответил баннером SSH" >&2; exit 1; fi
fi
