#!/usr/bin/env bash
# Разница сборки для забора сервером (Р1129, п.89, 08.12.2026). Сервер на каждую выкладку тянул из релиза vykladka
# весь sayt.tar.gz — 705 МБ (прогон 48012769452: пакет в релизе 07:47:59, сайт живой 07:52:12, четыре минуты из
# одиннадцати — скачивание и раскладка). Меняется за выпуск малая часть файлов, поэтому рядом с полным архивом
# кладём разницу к прошлому выпуску — как дельта-обновления (zsync, A/B OTA incremental): сервер, у которого лежит
# ровно прошлый выпуск, качает только её, остальные — полный архив, как раньше.
#
# Вызов: raznica-sayta.sh <dist> <папка пакета> <прошлый sayt-spisok.txt или пусто> <прошлый sayt.sha256 или пусто>
# Пишет в папку пакета:
#   sayt-spisok.txt     — sha256 каждого файла сборки (пути от корня сайта, «./…»); по нему сервер сверяет итог
#   sayt-raznica.tar.gz — только новые и изменённые файлы (нет прошлого списка — не пишется)
# Строку sayt-raznica.txt (основа и хэш разницы) пишет deploy.yml после sayt.sha256 — ей нужен хэш нового архива.
set -euo pipefail
dist=$1; paket=$2; bylo_spisok=${3:-}; bylo_sha=${4:-}
mkdir -p "$paket"
( cd "$dist" && find . -type f -print0 | sort -z | xargs -0 -r -n 500 -P "$(nproc)" sha256sum ) \
  | sort -k2 > "$paket/sayt-spisok.txt"
echo "raznica: в сборке $(wc -l < "$paket/sayt-spisok.txt") файлов"
rm -f "$paket/sayt-raznica.tar.gz"
if [ -z "$bylo_spisok" ] || [ ! -s "$bylo_spisok" ] || [ -z "$bylo_sha" ] || [ ! -s "$bylo_sha" ]; then
  echo "raznica: прошлого списка нет — только полный архив"; exit 0
fi
# Строки «хэш  путь», которых не было в прошлом списке, — новые и изменённые файлы.
sort "$bylo_spisok" > "$paket/.bylo"
sort "$paket/sayt-spisok.txt" | comm -13 "$paket/.bylo" - | cut -c67- > "$paket/.novye"
rm -f "$paket/.bylo"
if command -v pigz >/dev/null; then szhat=(-I pigz); else szhat=(-z); fi
# Разница — ускорение, не условие выкладки: не собралась (странное имя файла и т.п.) — только полный архив.
if ! tar "${szhat[@]}" -cf "$paket/sayt-raznica.tar.gz" -C "$dist" --verbatim-files-from -T "$paket/.novye"; then
  echo "::warning::raznica: архив разницы не собран — только полный архив"; rm -f "$paket/sayt-raznica.tar.gz" "$paket/.novye"; exit 0
fi
echo "raznica: изменено $(wc -l < "$paket/.novye") файлов, $(du -m "$paket/sayt-raznica.tar.gz" | cut -f1) МБ"
rm -f "$paket/.novye"
