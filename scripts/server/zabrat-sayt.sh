#!/usr/bin/env bash
# Забор сайта сервером (Р815, 18.11.2026): msk-new сам забирает готовую сборку из релиза vykladka (задача paket в
# .github/workflows/deploy.yml) — входящие соединения из-за границы не нужны. Запуск — systemd-таймер раз в 15 с
# (zabrat-sayt.timer, Р1150; прежде cron раз в минуту, docs/zabor-na-servere.md). Хэш sayt.sha256 прежний — выход.
# Новый — архив, сверка хэша, распаковка во временную папку, rsync в папку сайта. Роликов в сборке нет (Р825): они в хранилище /srv/rc-media, туда их кладёт rolik-na-sait.yml.
# Любая ошибка — сайт остаётся прежним, запись в журнал, следующая попытка через 15 с
# (Р1129, 07.12: раньше раз в 5 минут — до 5 минут лишнего ожидания на каждой выкладке).
# Все пути и адрес — переменными окружения, по умолчанию боевые.
set -euo pipefail

ADRES=${ZABOR_ADRES:-https://github.com/arabelthera-dot/rc-site/releases/download/vykladka}
SAYT=${ZABOR_SAYT:-/srv/rc-site/www}
SOSTOYANIE=${ZABOR_SOSTOYANIE:-/var/lib/zabrat-sayt}
VREMENNAYA=${ZABOR_VREMENNAYA:-/var/tmp/zabrat-sayt}
ZHURNAL=${ZABOR_ZHURNAL:-/var/log/zabrat-sayt.log}
ZAMOK=${ZABOR_ZAMOK:-/run/lock/zabrat-sayt.lock}
# Владелец файлов (только при запуске от root): тот же, что писал прежде по ssh.
VLADELEC_SAYT=${ZABOR_VLADELEC_SAYT:-rcdeploy:rcdeploy}

exec >>"$ZHURNAL" 2>&1
exec 9>"$ZAMOK"
flock -n 9 || exit 0  # прошлый запуск ещё идёт

zapis() { echo "$(date '+%F %T') $*"; }
trap 'zapis "сбой в строке $LINENO"' ERR
trap 'kod=$?; [ "$kod" = 0 ] || zapis "ОШИБКА (код $kod) — сайт прежний"; rm -rf "$VREMENNAYA"' EXIT

mkdir -p "$SOSTOYANIE"
rm -rf "$VREMENNAYA"; mkdir -p "$VREMENNAYA"
T=$VREMENNAYA

skachat() { curl -fsSL --retry 3 --retry-delay 5 --connect-timeout 20 --max-time "${2:-60}" -o "$T/$1" "$ADRES/$1"; }
vladelec() { if [ "$(id -u)" = 0 ] && [ -n "$1" ]; then echo "-og --chown=$1"; fi; }

# Разница к прошлому выпуску. sayt-raznica.txt: «osnova <хэш прошлого архива> dlya <хэш нового> raznica <хэш разницы>».
# Берётся, только если основа — то, что лежит на сервере, а «dlya» — только что скачанный sayt.sha256 (не устаревшая
# разница). После раскладки весь сайт сверяется со списком sayt-spisok.txt; лишние файлы стираются, как --delete-after
# полного пути. Сверка не сошлась — return 1, и полный архив перепишет всё.
raznica() {
  [ -s "$SOSTOYANIE/sayt.sha256" ] || return 1
  skachat sayt-raznica.txt 2>/dev/null || { zapis "сайт: разницы нет — полный архив"; return 1; }
  local osnova dlya hesh
  read -r _ osnova _ dlya _ hesh < "$T/sayt-raznica.txt" || true
  if [ "$osnova" != "$(cut -d' ' -f1 "$SOSTOYANIE/sayt.sha256")" ] || [ "$dlya" != "$(cut -d' ' -f1 "$T/sayt.sha256")" ]; then
    zapis "сайт: разница не к этой паре выпусков — полный архив"; return 1
  fi
  skachat sayt-raznica.tar.gz 600 && skachat sayt-spisok.txt 120 || return 1
  echo "$hesh  sayt-raznica.tar.gz" > "$T/raznica.sha256"
  (cd "$T" && sha256sum -c --quiet raznica.sha256) || { zapis "сайт: хэш разницы не сошёлся"; return 1; }
  # Внутри «if raznica» set -e не действует — каждый шаг с явным return 1.
  mkdir -p "$T/r" && tar -xzf "$T/sayt-raznica.tar.gz" -C "$T/r" --no-same-owner --no-same-permissions || return 1
  rm -f "$T/sayt-raznica.tar.gz"
  (cd "$T/r" && find . -type f) > "$T/raznica-fajly.txt" || return 1
  # --ignore-times: в разнице только изменённые файлы, а быстрая сверка rsync (размер+время) пропустила бы правку
  # того же размера в ту же секунду — сверка со списком ниже тогда не сходится (проверка bez-sborki, 08.12).
  # shellcheck disable=SC2046
  rsync -rlt --ignore-times --delay-updates --chmod=D755,F644 $(vladelec "$VLADELEC_SAYT") "$T/r/" "$SAYT/" || return 1
  cut -c67- "$T/sayt-spisok.txt" | sort > "$T/nuzhnye.txt" || return 1
  (cd "$SAYT" && find . -type f | sort) | comm -23 - "$T/nuzhnye.txt" > "$T/lishnie.txt" || return 1
  (cd "$SAYT" && tr '\n' '\0' < "$T/lishnie.txt" | xargs -0 -r rm -f && find . -mindepth 1 -type d -empty -delete) || return 1
  (cd "$SAYT" && sha256sum -c --quiet "$T/sayt-spisok.txt" > "$T/sverka.txt" 2>&1) || {
    zapis "сайт: после разницы сайт не сошёлся со списком ($(grep -c FAILED "$T/sverka.txt" || true) файлов) — полный архив"
    return 1
  }
}

# Сайт.
skachat sayt.sha256
if cmp -s "$T/sayt.sha256" "$SOSTOYANIE/sayt.sha256"; then exit 0; fi
zapis "сайт: новая сборка $(cut -c1-12 "$T/sayt.sha256") — забираю"
# Разница (Р1129, п.89): у сервера ровно прошлый выпуск — качаем только изменённые файлы (scripts/server/raznica-sayta.sh),
# а не весь архив (705 МБ на 08.12). Любое несовпадение — полный архив ниже, как раньше.
if raznica; then
  cp "$T/sayt.sha256" "$SOSTOYANIE/sayt.sha256"
  zapis "сайт: выложено разницей — $(wc -l < "$T/raznica-fajly.txt") файлов, лишних стёрто $(wc -l < "$T/lishnie.txt")"
  exit 0
fi
skachat sayt.tar.gz 1800
(cd "$T" && sha256sum -c --quiet sayt.sha256)
mkdir -p "$T/s"
tar -xzf "$T/sayt.tar.gz" -C "$T/s" --no-same-owner --no-same-permissions
rm -f "$T/sayt.tar.gz"
for f in index.html 404.html robots.txt; do
  test -f "$T/s/$f" || { zapis "сайт: в сборке нет $f"; exit 1; }
done
# --checksum — у сборки всегда новое время файлов, без сверки содержимого rsync переписывал бы все ~18 тыс. файлов
# (как в msk, r790). Прежние mp4 в папке сайта --delete-after стирает: страницы берут ролики из хранилища (Р825).
# shellcheck disable=SC2046
rsync -rlt --checksum --delete-after --delay-updates --chmod=D755,F644 $(vladelec "$VLADELEC_SAYT") \
  --stats "$T/s/" "$SAYT/" > "$T/rsync.txt"
grep -E 'Number of (regular files transferred|deleted files)' "$T/rsync.txt" || true
cp "$T/sayt.sha256" "$SOSTOYANIE/sayt.sha256"
zapis "сайт: выложено $(find "$T/s" -type f | wc -l) файлов"
