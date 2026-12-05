#!/usr/bin/env bash
# Одобрить ждущие проверки заявок бота — одна общая часть вместо пяти копий (Р1035, пп.7+15 описи 05.12.2026).
# Было: adres-dnya, perevod, rolik-na-sait, subtitry-perevod, vetki-svezhie — у каждого свой цикл «одобрить, 10 с, опрос».
# Зачем: пуш ветки ключом конвейера (github.token) даёт прогоны заявки в «ждёт одобрения» (action_required).
# Корень — ключ: пуш и заявка ключом приложения (vars.RC_APP_CLIENT_ID) ждущих не дают, тогда здесь три тихих опроса и выход.
# Запуск: bash scripts/odobrit-proverki.sh <заявка>[@<sha>] …   (sha нет — берётся головной коммит заявки)
# Нужно: GH_TOKEN с правом actions:write; репо — GH_REPO или GITHUB_REPOSITORY. Всегда выход 0, беда — ::warning::.
# Новая копия «actions/runs/…/approve» в .github/workflows/ — красный pre-commit (хук odno-odobrenie).
set -u
REPO=${GH_REPO:-$GITHUB_REPOSITORY}
[ $# -gt 0 ] || exit 0

# Р1032 п.4: одобрять в сбой GitHub бесполезно (02.12 — major outage Actions больше 2 часов). githubstatus
# major/critical — ждать до 10 минут; не прошёл — не одобрять, сказать один раз.
sboj=; for t in $(seq 20); do sboj=$(curl -fsS -m 10 https://www.githubstatus.com/api/v2/status.json | jq -r .status.indicator | grep -xE 'major|critical' || true); [ -z "$sboj" ] && break; sleep 30; done
if [ -n "$sboj" ]; then echo "::warning::GitHub в сбое ($sboj, githubstatus.com) — проверки заявок $* не одобрены, одобрить после сбоя"; exit 0; fi

declare -A sha tiho
for a in "$@"; do
  n=${a%%@*}; s=${a#*@}; [ "$s" = "$a" ] && s=$(gh pr view "$n" -R "$REPO" --json headRefOid -q .headRefOid)
  sha[$n]=$s; tiho[$n]=0
done

# Р975 п.4б: проверки встают в «ждут одобрения» не разом (#2103, 02.12: первая одобрена, три остались, заявка BLOCKED) —
# заявка готова только после трёх опросов подряд без ждущих; каждый опрос одобряет всё, что ждёт.
for i in $(seq 1 18); do
  ostalos=
  for n in "${!sha[@]}"; do
    [ "${tiho[$n]}" -ge 3 ] && continue
    zapros="repos/$REPO/actions/runs?head_sha=${sha[$n]}&event=pull_request"
    vsego=$(gh api "$zapros" -q '.total_count' || echo 0)
    zhdut=$(gh api "$zapros" -q '.workflow_runs[] | select(.conclusion=="action_required") | .id' || true)
    for id in $zhdut; do gh api -X POST "repos/$REPO/actions/runs/$id/approve" >/dev/null || true; done
    if [ "${vsego:-0}" -gt 0 ] && [ -z "$zhdut" ]; then tiho[$n]=$((tiho[$n] + 1)); else tiho[$n]=0; fi
    [ "${tiho[$n]}" -ge 3 ] && echo "Проверка заявки #$n идёт." || ostalos=1
  done
  [ -z "$ostalos" ] && exit 0
  sleep 10
done
for n in "${!sha[@]}"; do
  [ "${tiho[$n]}" -ge 3 ] || echo "::warning::проверка заявки #$n не запустилась за 3 мин"
done
exit 0
