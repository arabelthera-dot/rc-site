#!/usr/bin/env bash
# Дослияние зелёных заявок, у которых автослияние GitHub не сработало (О2, 07.12.2026).
# Корень: автослияние GitHub пробует слить заявку один раз — на событии последней проверки. Если в ту же минуту
# сливается соседняя заявка и main сдвигается, попытка теряется и повтора нет: заявка висит CLEAN с включённым
# автослиянием. 07.12 #2349 (перевод izobreteniya/01-18 на 39 языков) так висела 2 часа: последняя проверка 09:24:15,
# соседние #2342–#2348 сливались 09:24:56–09:27:10. Догон перевода (perevod.yml) дни из открытых заявок не берёт —
# день оставался без языков, пока его не сольют руками.
# Что делает: открытые заявки с включённым автослиянием, состояние CLEAN, без стоп-знака, последняя проверка
# закончилась больше ZHDAT_MIN минут назад — сливает тем же способом, что выбран в автослиянии, и только ту голову,
# что проверена (--match-head-commit). Правила main (обязательные проверки) GitHub сверяет сам — красную не сольёт.
# Запуск: SUHO=1 bash scripts/dosliyanie.sh — только список, без слияния. Выключатель — AVTOSLIYANIE ≠ '1' (как у автослияния).
set -euo pipefail
ZHDAT_MIN=${ZHDAT_MIN:-10}
porog=$(date -u -d "-${ZHDAT_MIN} min" +%Y-%m-%dT%H:%M:%SZ)
gh pr list --state open --limit 200 \
  --json number,title,isDraft,mergeStateStatus,autoMergeRequest,headRefOid,labels,statusCheckRollup \
  | jq -r --arg porog "$porog" '.[]
    | select(.autoMergeRequest != null and .mergeStateStatus == "CLEAN" and (.isDraft | not))
    | select((.title | test("НЕ СЛИВАТЬ"; "i")) | not)
    | select(([.labels[].name] | index("ne-slivat")) == null)
    | select(.autoMergeRequest.enabledAt < $porog)
    | select(([.statusCheckRollup[] | (.completedAt // .startedAt // "")] | max // "") < $porog)
    | [.number, (.autoMergeRequest.mergeMethod | ascii_downcase), .headRefOid] | @tsv' |
while IFS=$'\t' read -r nomer sposob golova; do
  if [ "${SUHO:-0}" = 1 ]; then echo "#$nomer: зелёная, автослияние не сработало — слил бы ($sposob)"; continue; fi
  if gh pr merge "$nomer" "--$sposob" --match-head-commit "$golova"; then
    echo "#$nomer: дослита ($sposob, $golova)"
  else
    echo "::warning::#$nomer: дослить не вышло — разбор в журнале прогона"
  fi
done
