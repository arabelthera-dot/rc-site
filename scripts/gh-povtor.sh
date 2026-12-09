#!/usr/bin/env bash
# gh с ожиданием сброса лимита API (п.89, 09.12.2026): выкладка 48152830548 упала в шаге «релиз vykladka» на
# «HTTP 403: API rate limit exceeded for installation» — у GITHUB_TOKEN один час и один счёт на все прогоны
# хранилища, и в 20:09–20:29 08.12 им же упали prevyu и rolik-na-sait. Сайт остался прежним до следующего слияния.
# Как велит GitHub («Best practices for using the REST API», раздел про ошибки лимита): не долбить, а ждать до
# x-ratelimit-reset; время сброса — из GET /rate_limit, он в счёт лимита не идёт. Прочие ошибки — сразу, с кодом gh.
# Вызов: bash scripts/gh-povtor.sh <аргументы gh>   Ждать не дольше GH_POVTOR_MAX_S (1800) секунд всего.
set -uo pipefail
max=${GH_POVTOR_MAX_S:-1800}
min=${GH_POVTOR_MIN_S:-30}
nachalo=$SECONDS
oshibka=$(mktemp)
trap 'rm -f "$oshibka"' EXIT
while :; do
  gh "$@" 2>"$oshibka"; kod=$?
  cat "$oshibka" >&2
  [ "$kod" = 0 ] && exit 0
  grep -qiE 'rate limit|HTTP 429' "$oshibka" || exit "$kod"
  sbros=$(gh api rate_limit --jq '.resources.core.reset' 2>/dev/null) || sbros=0
  [[ "$sbros" =~ ^[0-9]+$ ]] || sbros=0
  zhdat=$(( sbros - $(date +%s) + 5 ))
  # Вторичный лимит (частота, не счёт) основной сброс не двигает — тогда ждать хотя бы min секунд.
  [ "$zhdat" -ge "$min" ] || zhdat=$min
  if [ $(( SECONDS - nachalo + zhdat )) -gt "$max" ]; then
    echo "::error::gh-povtor: лимит API GitHub не сбросится за ${max} с (ждать ещё $zhdat с) — gh $1 ${2:-} не выполнен" >&2
    exit "$kod"
  fi
  echo "::warning::gh-povtor: лимит API GitHub — жду $zhdat с до сброса и повторяю gh $1 ${2:-}" >&2
  sleep "$zhdat"
done
