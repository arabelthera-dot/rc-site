#!/usr/bin/env bash
# + сигнал «сертификат https не выдан больше суток» (идея разбора А1, 20.10; порог — SERT_SUTKI).
# Сторож доступности (Д3). Три точки: главная, музей, день. Провал → повтор через минуту → всё ещё провал
# → «сбой» в Telegram (один раз, пока не поднимется). Поднялся → «снова работает». Работа всегда зелёная:
# итог — в сводке запуска и в Telegram, а не красным крестом каждые 20 минут.
set -u
ADRES="${ADRES:-http://russian-civilization.ru}"
ADRES="${ADRES%/}"
PAUZA="${PAUZA:-60}"
TOCHKI=(/ /muzei/arhitektura/ /muzei/arhitektura/den/01-01/)
ZAPUSK="${GITHUB_SERVER_URL:-}/${GITHUB_REPOSITORY:-}/actions/runs/${GITHUB_RUN_ID:-}"
SVODKA="${GITHUB_STEP_SUMMARY:-/dev/null}"
mkdir -p .storozh

shli() {  # отправка в Telegram; нет секрета — спит
  if [ -z "${TG_BOT_TOKEN:-}" ] || [ -z "${TG_STOROZH_CHAT:-}" ]; then
    echo "спит: нет секрета (TG_BOT_TOKEN / TG_STOROZH_CHAT) — не отправлено: $1"
    return 0
  fi
  local kod
  kod=$(curl -sS -m 20 -o /dev/null -w '%{http_code}' \
      "https://api.telegram.org/bot${TG_BOT_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${TG_STOROZH_CHAT}" \
      --data-urlencode "text=$1" --data-urlencode "disable_web_page_preview=true" || true)
  if [ "$kod" = "200" ]; then echo "отправлено: $1"; else echo "::warning::Telegram не принял сообщение (код $kod)"; fi
}

proverka() {  # печатает упавшие точки; пусто — всё в порядке
  local t kod
  for t in "${TOCHKI[@]}"; do
    kod=$(curl -s -o /dev/null -L -m 25 -w '%{http_code}' "$ADRES$t" || true)
    [ "$kod" = "200" ] || echo "$t → ${kod:-000}"
  done
}

if [ "${PROBA:-false}" = "true" ]; then
  shli "🔴 ПРОБА сторожа: сайт $ADRES не отвечает (пробное сообщение, сайт не трогали). Запуск: $ZAPUSK"
  exit 0
fi

upali=$(proverka)
if [ -n "$upali" ]; then
  echo "первый провал:"; echo "$upali"; echo "повтор через $PAUZA с"
  sleep "$PAUZA"
  upali=$(proverka)
fi

if [ -n "$upali" ]; then
  echo "::warning::сайт не отвечает: $(echo "$upali" | tr '\n' ';')"
  { echo "### 🔴 Сайт не отвечает ($ADRES)"; echo "$upali"; } >> "$SVODKA"
  if [ ! -f .storozh/lezhit ]; then
    shli "🔴 Сбой: $ADRES не отвечает два раза подряд (с перерывом в минуту).
$upali
Запуск: $ZAPUSK"
    date -u +%FT%TZ > .storozh/lezhit
  else
    echo "о сбое уже сообщали ($(cat .storozh/lezhit)) — молчу до восстановления"
  fi
else
  echo "всё в порядке: ${TOCHKI[*]} → 200"
  echo "### 🟢 Сайт отвечает ($ADRES)" >> "$SVODKA"
  if [ -f .storozh/lezhit ]; then
    shli "🟢 Снова работает: $ADRES (лежал с $(cat .storozh/lezhit) UTC)."
    rm -f .storozh/lezhit
  fi
fi
# Сертификат (А1 плана сайта): https с проверкой подлинности. Не открывается дольше суток — одно сообщение
# «сертификат не выдан», открылся — «сертификат в порядке». Отметка первого провала — .storozh/sert-s.
DOMEN="${ADRES#*://}"; DOMEN="${DOMEN%%/*}"
SUTKI="${SERT_SUTKI:-86400}"
sert_kod=$(curl -sS -o /dev/null -m 25 -w '%{http_code}' "https://$DOMEN/" 2>/dev/null || true)
if [ "$sert_kod" = "200" ]; then
  echo "сертификат: https://$DOMEN/ → 200"
  if [ -f .storozh/sert-skazal ]; then
    shli "🟢 Сертификат в порядке: https://$DOMEN/ открывается без предупреждения."
  fi
  rm -f .storozh/sert-s .storozh/sert-skazal
else
  [ -f .storozh/sert-s ] || date -u +%s > .storozh/sert-s
  proshlo=$(( $(date -u +%s) - $(cat .storozh/sert-s) ))
  echo "::warning::сертификат: https://$DOMEN/ не открывается (код ${sert_kod:-000}), уже $((proshlo/3600)) ч"
  echo "### 🟡 https://$DOMEN/ не открывается уже $((proshlo/3600)) ч" >> "$SVODKA"
  if [ "$proshlo" -ge "$SUTKI" ] && [ ! -f .storozh/sert-skazal ]; then
    shli "🟡 Сертификат: https://$DOMEN/ не открывается больше суток ($((proshlo/3600)) ч). Сайт по http работает; нужен выпуск сертификата в настройках Pages. Запуск: $ZAPUSK"
    date -u +%FT%TZ > .storozh/sert-skazal
  fi
fi
# Срок сертификата (Б21, опись Р84, 21.10.2026): до истечения меньше SROK_DNEY (14) дней — одно сообщение тем же путём
# (shli), пока срок не продлят; продлили — «сертификат продлён». Отметка — .storozh/srok-skazal.
SROK_DNEY="${SROK_DNEY:-14}"
konec=$(echo | timeout 20 openssl s_client -servername "$DOMEN" -connect "$DOMEN:443" 2>/dev/null \
  | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
if [ -n "$konec" ]; then
  ostalos=$(( ( $(date -u -d "$konec" +%s) - $(date -u +%s) ) / 86400 ))
  echo "сертификат $DOMEN: действует до $konec, осталось $ostalos дн."
  if [ "$ostalos" -lt "$SROK_DNEY" ]; then
    echo "::warning::сертификат $DOMEN истекает через $ostalos дн. ($konec)"
    echo "### 🟡 Сертификат $DOMEN истекает через $ostalos дн. ($konec)" >> "$SVODKA"
    if [ ! -f .storozh/srok-skazal ]; then
      shli "🟡 Сертификат https://$DOMEN/ истекает через $ostalos дн. ($konec). Автопродление Let's Encrypt не сработало — проверить certbot на сервере. Запуск: $ZAPUSK"
      date -u +%FT%TZ > .storozh/srok-skazal
    fi
  elif [ -f .storozh/srok-skazal ]; then
    shli "🟢 Сертификат https://$DOMEN/ продлён: действует до $konec."
    rm -f .storozh/srok-skazal
  fi
else
  echo "срок сертификата $DOMEN не прочитан (https не отвечает — см. проверку выше)"
fi
# Свежесть сборки (Р1032, мера 1 разбора 05.12.2026): SLO «правка из main на живом сайте не позже SVEZHEST_MIN (30) мин».
# Маркер /sborka.txt («sha прогон», пишет build в deploy.yml) сверяется с main. Отстаёт — возраст считается от самой ранней
# правки main, которой нет на сайте (compare живой...main, дата коммита); старше порога — одно сообщение, догнал — «догнал».
# Маркер не прочитан или его коммита нет в main — возраст от первого такого запуска сторожа (.storozh/staraya-s).
POROG=$(( ${SVEZHEST_MIN:-30} * 60 ))
zhivoy=$(curl -fsS -m 20 -H 'Cache-Control: no-cache' "$ADRES/sborka.txt?t=$(date +%s)" 2>/dev/null | tr -d '\r' | head -n1 | cut -d' ' -f1 || true)
if [ -z "${MAIN_SHA:-}" ]; then
  echo "свежесть сборки: нет MAIN_SHA — не сверяю"
elif [ "$zhivoy" = "$MAIN_SHA" ]; then
  echo "свежесть сборки: на сайте main ${MAIN_SHA:0:8}"
  if [ -f .storozh/staraya-skazal ]; then
    shli "🟢 Сайт догнал main: $ADRES/sborka.txt = ${MAIN_SHA:0:8} (отставал с $(cat .storozh/staraya-skazal) UTC)."
  fi
  rm -f .storozh/staraya-s .storozh/staraya-skazal
else
  s=
  if [ -n "$zhivoy" ] && [ -n "${GITHUB_REPOSITORY:-}" ]; then
    s=$(gh api "repos/$GITHUB_REPOSITORY/compare/$zhivoy...$MAIN_SHA" \
      --jq 'if .status == "ahead" then ([.commits[].commit.committer.date] | min) else empty end' 2>/dev/null || true)
  fi
  if [ -n "$s" ]; then
    s=$(date -u -d "$s" +%s)
  else
    [ -f .storozh/staraya-s ] || date -u +%s > .storozh/staraya-s
    s=$(cat .storozh/staraya-s)
  fi
  proshlo=$(( $(date -u +%s) - s ))
  echo "свежесть сборки: на сайте «${zhivoy:-нет маркера}», main ${MAIN_SHA:0:8}, отстаёт $((proshlo/60)) мин (порог $((POROG/60)))"
  if [ "$proshlo" -ge "$POROG" ]; then
    echo "::warning::сайт на старой сборке $((proshlo/60)) мин: «${zhivoy:-нет маркера}», main ${MAIN_SHA:0:8}"
    echo "### 🔴 Сайт на старой сборке $((proshlo/60)) мин (на сайте «${zhivoy:-нет маркера}», main ${MAIN_SHA:0:8})" >> "$SVODKA"
    if [ ! -f .storozh/staraya-skazal ]; then
      shli "🔴 Сайт не обновился: правка main ждёт выкладки $((proshlo/60)) мин (порог $((POROG/60))). На $ADRES/sborka.txt «${zhivoy:-нет маркера}», main ${MAIN_SHA:0:8}. Выкладки: ${GITHUB_SERVER_URL:-}/${GITHUB_REPOSITORY:-}/actions/workflows/deploy.yml Запуск: $ZAPUSK"
      date -u +%FT%TZ > .storozh/staraya-skazal
    else
      echo "об отставании уже сообщали ($(cat .storozh/staraya-skazal)) — молчу, пока не догонит"
    fi
  fi
fi
# Отказы выкладки Pages (Р1035 п.6, 05.12.2026): повтора выкладки нет, каждый отказ задачи deploy в deploy.yml
# за московские сутки считается; счёт — в сводке запуска, больше VYKLADKA_POROG (1) — одно сообщение в сутки.
# Попытка прогона смотрится один раз (.storozh/vykladka-ДАТА — «прогон:попытка итог»), запрос задач — только по новым.
VPOROG="${VYKLADKA_POROG:-1}"
den=$(TZ=Europe/Moscow date +%F)
s0=$(date -u -d "$(TZ=Europe/Moscow date +%F) 00:00 +0300" +%FT%TZ)
vf=".storozh/vykladka-$den"
touch "$vf"
find .storozh -name 'vykladka-*' ! -name "vykladka-$den*" -delete
if [ -n "${GITHUB_REPOSITORY:-}" ]; then
  gh api "repos/$GITHUB_REPOSITORY/actions/workflows/deploy.yml/runs?created=>=$s0&status=completed&per_page=100" \
    --jq '.workflow_runs[] | "\(.id) \(.run_attempt)"' 2>/dev/null | while read -r id pop; do
    for n in $(seq 1 "$pop"); do
      grep -q "^$id:$n " "$vf" && continue
      itog=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$id/attempts/$n/jobs" \
        --jq '[.jobs[] | select(.name == "deploy") | .conclusion][0] // "net"' 2>/dev/null) || continue
      echo "$id:$n $itog" >> "$vf"
    done
  done
fi
otkazy=$(grep -c ' failure$' "$vf" || true)
echo "отказы выкладки Pages за $den (МСК): $otkazy (порог $VPOROG)"
echo "Отказы выкладки Pages за $den (МСК): $otkazy" >> "$SVODKA"
if [ "$otkazy" -gt "$VPOROG" ]; then
  echo "::warning::выкладка Pages отказала $otkazy раз за $den (МСК)"
  if [ ! -f ".storozh/vykladka-$den-skazal" ]; then
    shli "🔴 Выкладка Pages отказала $otkazy раз за $den (МСК), порог $VPOROG. Прогоны: $(grep ' failure$' "$vf" | cut -d: -f1 | sort -u | sed "s|^|${GITHUB_SERVER_URL:-}/${GITHUB_REPOSITORY:-}/actions/runs/|" | tr '\n' ' ')Запуск: $ZAPUSK"
    date -u +%FT%TZ > ".storozh/vykladka-$den-skazal"
  fi
fi
# Окно недели (Р975 п.27, 07.12.2026): «принято» из окна не на живом сайте дольше OKNO_MIN (120) мин — одно сообщение
# на день музея (.storozh/okno-<музей>-<ММ-ДД>), дошло — отметка снимается. Сверка — scripts/storozh/okno.mjs.
okno=$(node scripts/storozh/okno.mjs 2>&1 | grep -v '^okno:' || true)
echo "окно недели: не дошло $(printf '%s' "$okno" | grep -c . || true)"
[ -z "$okno" ] || { echo "### 🔴 Окно недели: «принято» не на сайте"; echo "$okno"; } >> "$SVODKA"
for f in .storozh/okno-*; do
  [ -e "$f" ] || continue
  kl=$(basename "$f" | sed 's/^okno-//; s/-\([0-9][0-9]-[0-9][0-9]\)$/\/\1/')
  printf '%s\n' "$okno" | grep -q "^$kl " || rm -f "$f"
done
printf '%s\n' "$okno" | while read -r kl url; do
  [ -n "$kl" ] || continue
  f=".storozh/okno-${kl/\//-}"
  [ -f "$f" ] && continue
  echo "::warning::окно: $kl «принято», но не на сайте"
  shli "🔴 Окно недели: $kl «принято» больше ${OKNO_MIN:-120} мин назад, а на $ADRES/muzei/${kl%%/*}/okno-otvety.json его нет. Ответ: $url Запуск: $ZAPUSK"
  date -u +%FT%TZ > "$f"
done
date -u +%FT%TZ > .storozh/posledniy   # каталог не пустой — кэш сохранится
exit 0
