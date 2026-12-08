# Забор сайта сервером msk-new (Р815, 18.11.2026)

Как теперь: сборка на GitHub кладёт готовый сайт в релиз `vykladka` (задача `paket` в `.github/workflows/deploy.yml`).
Сервер msk-new (185.149.145.227) раз в минуту сам проверяет релиз и, если там новая сборка, скачивает её, сверяет
хэш и раскладывает в `/srv/rc-site/www`. Роликов в сборке нет (Р825): они в хранилище `/srv/rc-media`, туда их кладёт
`rolik-na-sait.yml`. Входящие соединения из-за границы серверу больше не нужны, туннели RU_MOST/RU_MOST2 для выкладки не нужны.

Если что-то сломалось (обрыв, битый архив, нет места), сайт остаётся прежним, в журнале появляется запись «ОШИБКА», а
через минуту будет новая попытка.

## Михаилу — три команды (под root на msk-new)

1. Положить скрипт:

```
curl -fsSLo /usr/local/bin/zabrat-sayt.sh https://raw.githubusercontent.com/arabelthera-dot/rc-site/main/scripts/server/zabrat-sayt.sh && chmod 755 /usr/local/bin/zabrat-sayt.sh
```

2. Включить запуск раз в минуту:

```
echo '* * * * * root /usr/local/bin/zabrat-sayt.sh' > /etc/cron.d/zabrat-sayt
```

3. Проверить (скачивается сайт без роликов, около 1 ГБ):

```
/usr/local/bin/zabrat-sayt.sh; tail -20 /var/log/zabrat-sayt.log
```

В журнале должно быть «сайт: выложено N файлов», а слова «ОШИБКА» быть не должно.

Что нужно на сервере: `curl`, `tar`, `sha256sum`, `rsync`, `flock` (есть в Debian/Ubuntu); около 2 ГБ свободного
места в `/var/tmp` (архив и распакованный сайт). Доступ наружу — к github.com и
*.githubusercontent.com (туда GitHub переадресует скачивание) по 443.

## Раз в минуту, а не раз в 5 минут (Р1129, 07.12.2026)

Замер 07.12 (прогоны 47805244810, 47810346793): сборка готова в релизе, а на живом сайте появляется через 6–7 минут,
из них до 5 минут — ожидание следующего запуска cron. Вся выкладка от коммита до живого сайта шла 14–15 минут при цели
10. Запуск раз в минуту убирает это ожидание, а лишней нагрузки почти нет: если хэш прежний, скрипт скачивает один
файл `sayt.sha256` (78 байт, полсекунды — прогон 07.12) и выходит. Пока прошлый запуск качает архив, новый сразу выходит (`flock -n`), так что
два забора одновременно не идут.

Если забор уже включён раз в 5 минут, Михаилу хватит одной команды под root:

```
echo '* * * * * root /usr/local/bin/zabrat-sayt.sh' > /etc/cron.d/zabrat-sayt
```

Откат — та же команда с `*/5` вместо первой `*`.

## Как выключить и откатить

- Выключить забор: `rm /etc/cron.d/zabrat-sayt`. Сайт остаётся как есть, задача `msk` в deploy.yml продолжает
  выкладывать по-старому (её не трогали).
- Заставить забрать заново: `rm /var/lib/zabrat-sayt/sayt.sha256`, потом команда 3.
- Убрать со стороны GitHub: удалить задачу `paket` из deploy.yml. Релиз `vykladka` можно оставить — без забора его
  никто не читает.

## Пока работают оба пути

Пока Михаил не включил забор, выкладывает только `msk`. После включения в `/srv/rc-site/www` пишут оба: `msk` по ssh
и забор. Пишут они одну и ту же сборку, но в разное время. Когда журнал забора несколько дней чистый, задачу `msk` надо
выключить отдельной заявкой.

## Настройки

Все пути — переменные окружения, по умолчанию стоят боевые значения: `ZABOR_ADRES`, `ZABOR_SAYT`,
`ZABOR_SOSTOYANIE`, `ZABOR_VREMENNAYA`, `ZABOR_ZHURNAL`, `ZABOR_ZAMOK`, `ZABOR_VLADELEC_SAYT`. Список с пояснениями — в начале
`scripts/server/zabrat-sayt.sh`.

## Разница вместо всего архива (Р1129, п.89, 08.12.2026)

Замер 08.12 (прогон 48012769452): пакет в релизе 07:47:59, на живом сайте 07:52:12 — четыре минуты из одиннадцати сервер
качает и раскладывает весь `sayt.tar.gz` (705 МБ), хотя за выпуск меняется малая доля файлов. Теперь задача `paket`
кладёт в релиз ещё `sayt-spisok.txt` (sha256 каждого файла), `sayt-raznica.tar.gz` (только новые и изменённые файлы к
прошлому выпуску) и `sayt-raznica.txt` (к какой паре выпусков эта разница). Сервер, у которого лежит ровно прошлый
выпуск, качает только разницу, стирает файлы, которых нет в списке, и сверяет весь сайт со списком. Пропустил выпуск,
разница чужая или сверка не сошлась — полный архив, как раньше. Как в мире — дельта-обновления:
[zsync](http://zsync.moria.org.uk/), [Android A/B incremental OTA](https://source.android.com/docs/core/ota/tools).

Михаилу — одна команда под root (обновить скрипт, cron прежний):

```
curl -fsSLo /usr/local/bin/zabrat-sayt.sh https://raw.githubusercontent.com/arabelthera-dot/rc-site/main/scripts/server/zabrat-sayt.sh && chmod 755 /usr/local/bin/zabrat-sayt.sh
```

После следующей выкладки в `/var/log/zabrat-sayt.log` — «сайт: выложено разницей — N файлов». Откат — прежняя версия
скрипта из истории git той же командой; старый скрипт файлы разницы не замечает.

## Раз в 15 секунд и разница первой (Р1150, п.89, 08.12.2026)

Замер 08.12 (прогон 48140659062): слияние → живой сайт 13 мин 11 с при цели 10; из них пакет в релизе → живой сайт
почти 3 минуты. Два изменения:

- В релиз первыми идут `sayt-raznica.tar.gz`, `sayt-spisok.txt`, `sayt-raznica.txt` и `sayt.sha256` (секунды: разница —
  около 1 МБ), полный `sayt.tar.gz` (828 МБ, ~35 с заливки) — после них. Сервер выкладывает разницей, не дожидаясь
  архива. Если разница не подошла, а архив ещё прежний, хэш не сходится: «ОШИБКА — сайт прежний», и следующий забор
  через 15 с берёт уже новый архив (проба — `tests/zabor/zabor.test.mjs`).
- Запуск не cron раз в минуту (в среднем 30 с ожидания), а systemd-таймер через 15 с после конца прошлого запуска
  (`scripts/server/zabrat-sayt.timer` + `zabrat-sayt.service`). Пустой запуск — один файл `sayt.sha256` в 78 байт.

Михаилу — под root на msk-new (обновить скрипт, поставить таймер, снять cron):

```
B=https://raw.githubusercontent.com/arabelthera-dot/rc-site/main/scripts/server
curl -fsSLo /usr/local/bin/zabrat-sayt.sh $B/zabrat-sayt.sh && chmod 755 /usr/local/bin/zabrat-sayt.sh
curl -fsSLo /etc/systemd/system/zabrat-sayt.service $B/zabrat-sayt.service
curl -fsSLo /etc/systemd/system/zabrat-sayt.timer $B/zabrat-sayt.timer
rm -f /etc/cron.d/zabrat-sayt && systemctl daemon-reload && systemctl enable --now zabrat-sayt.timer
systemctl list-timers zabrat-sayt.timer; tail -5 /var/log/zabrat-sayt.log
```

Откат — `systemctl disable --now zabrat-sayt.timer` и прежняя строка cron
`echo '* * * * * root /usr/local/bin/zabrat-sayt.sh' > /etc/cron.d/zabrat-sayt`.

Как в мире: периодический забор таймером systemd вместо cron —
[systemd.timer (freedesktop.org)](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html),
`OnUnitInactiveSec` не даёт запускам налезать друг на друга; дельта раньше полного образа —
[Android A/B incremental OTA](https://source.android.com/docs/core/ota/tools).
