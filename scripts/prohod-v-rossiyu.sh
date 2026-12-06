#!/usr/bin/env bash
# Прямой путь до сервера 45.8.146.150:22 (FirstVDS, pereezd-sayta-2811) из облака GitHub.
# Проходы Cloudflare (RU_MOST) и bore.pub (RU_MOST2) — заплатка Р813 на время, когда msk-new был закрыт из-за
# границы — убраны вместе с переездом: новый сервер доступен напрямую, переменные очищены.
# Печатает пусто (без ProxyCommand) и код 0, если порт 22 ответил баннером SSH; иначе код 1. Сервер сверяется
# по known_hosts вызывающего: подмена по пути невозможна.
# Запуск: SSH_MOST=$(scripts/prohod-v-rossiyu.sh)
# С командой — прямой путь, команда видит $SSH_MOST пустым: scripts/prohod-v-rossiyu.sh -- команда …
set -euo pipefail
# Р1027 (04.12.2026): баннер — до 4 попыток с паузой 15, 30, 45 с (повтор с нарастающей паузой). Одна неудача
# (прогон 47376996569) оставила mp3 в сборке, пакет вышел за бюджет 1000 МБ, и выкладка не дошла до сервера.
banner() { timeout 25 bash -c "exec 3<>/dev/tcp/$1/$2 && head -c 7 <&3" 2>/dev/null | grep -q '^SSH-2.0'; }
otvet() {
  local i
  for i in 1 2 3 4; do
    banner "$1" "$2" && return 0
    [ "$i" = 4 ] || { echo "::warning::сервер $1:$2 не ответил баннером SSH (попытка $i) — повтор через $((i * 15)) с" >&2; sleep $((i * 15)); }
  done
  return 1
}

# PROHOD_HOST — другой адрес для учебного прогона с недоступным хостом (Р1027); по умолчанию сервер 45.8.146.150.
H="${PROHOD_HOST:-45.8.146.150}"
if [ "${1:-}" = "--" ]; then
  shift
  if otvet "$H" 22; then SSH_MOST="" "$@"; else echo "::error::сервер $H:22 не ответил баннером SSH" >&2; exit 1; fi
else
  if otvet "$H" 22; then exit 0; else echo "::error::сервер $H:22 не ответил баннером SSH" >&2; exit 1; fi
fi
