# Второй круг (Р1036): внешние первоисточники к первому кругу

Это помощник r1036-istochniki. Я проверяю по внешним первоисточникам файл `02-mirovaya-praktika.md`: 8 разделов и топ-10 мер.

0 из 0 на живом сайте: задание исследовательское, страниц нет.

Как проверял. 05.12.2026 каждую ссылку открыл сам: python urllib, а страницы на JS — через WebFetch. Цитату искал в тексте страницы. Википедии нет. Ссылки, которые не открылись или ничего не подтверждают, в файл не попали; их список — в конце.

Пометки:
- **совпадает** — наша мера та же, что в практике;
- **расходится** — у нас иначе, рядом сказано чем.

---

## Часть 1. Восемь разделов первого круга

### Раздел 1. Учёт задач и «готово»

1. **Практика.** Определение готовности (Definition of Done). Если работа не отвечает определению, её нельзя выпускать.
2. **Кто так делает:**
   - Scrum Guide, https://scrumguides.org/scrum-guide.html: «If a Product Backlog item does not meet the Definition of Done, it cannot be released».
   - Atlassian, https://www.atlassian.com/agile/project-management/definition-of-done.
   - Anthropic, https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents: список функций с полем `"passes": false`. Агент отмечает функцию готовой только после сквозной проверки.
3. **Как у нас.** Первый круг, раздел 1: «сдано» ставится по заявке, а не по проверке на живом сайте. Счёт страниц ведётся руками.
4. **Сверка.** Расходится. В практике готовность проверяет машина по записанному определению, у нас её объявляет человек или агент.
5. **Что взять.** Мера 3 (schet.py) — это и есть машинное «готово»: страница засчитывается, только если она жива на сайте. Объём не меняется.
6. **Чем грозит.** Без этого счёт «316 из 2418» остаётся мнением, и к 1 апреля нельзя доказать, сколько дней на самом деле готово.

### Раздел 2. Поток дня: ветки, слияние, WIP

1. **Практика.** Ветки живут недолго и сливаются в main не реже раза в день. Незаконченное прячется за выключенным флагом. Число работ в процессе ограничено (WIP-лимит).
2. **Кто так делает:**
   - DORA, https://dora.dev/capabilities/trunk-based-development/: «three or fewer active branches… Merge branches to trunk at least once a day».
   - https://trunkbaseddevelopment.com/short-lived-feature-branches/: ветка живёт пару дней.
   - Kanban Guide 2025, https://kanbanguides.org/english/: WIP и пропускная способность (Throughput).
3. **Как у нас.** 12 веток «НЕ СЛИВАТЬ» (#2130–2134, #2139, #2140, #2165, #2166, #2171, #2175, #2176). Шаблон менялся 7 раз.
4. **Сверка.** Расходится: веток в 4 раза больше нормы DORA, и они живут неделями.
5. **Что взять.** Меры 2 и 4 (подробно — в части 2).
6. **Чем грозит.** Каждая смена шаблона умножает конфликты на 12 веток. К январю слияние станет отдельной работой.

### Раздел 3. Надёжность и мониторинг

1. **Практика.** Тревога срабатывает по симптому, который видит пользователь, а не по внутренней причине. На каждую тревогу человек должен что-то сделать. Отказ надо заметить раньше пользователя.
2. **Кто так делает:**
   - Google SRE, https://sre.google/sre-book/monitoring-distributed-systems/: «Symptoms Versus Causes»; «Black-box monitoring: Testing externally visible behavior as a user would see it»; «Every page should be actionable».
   - DORA, https://dora.dev/capabilities/proactive-failure-notification/.
   - DORA, https://dora.dev/capabilities/monitoring-and-observability/: «In a blackbox (or synthetic) monitoring system, input is sent to the system… in the same way a customer might».
3. **Как у нас.**
   - Тревога Telegram стоит в msk, а msk — тонкий шлюз `echo est=true`. Тревога не срабатывает никогда.
   - zhivoy шлёт только gh issue.
   - Гонка 01.12: проверка в 16:26:50, релиз в 16:27:35.
   - Deploy 04.12: 13 failure, 4 success, 7 cancelled.
4. **Сверка.** Наполовину совпадает. Сторож zhivoy смотрит живой сайт как зритель — это black-box. Но тревога никого не будит.
5. **Что взять.** Меры 1 и 5. Новая мера 4 (что делать по тревоге) — в части 3.
6. **Чем грозит.** Сайт лежит, а узнаёт об этом Сергей сам. На 01.01 это недопустимо.

### Раздел 4. Переводы

1. **Практика.** Перевод проверяет машина: пустой перевод, лишний язык, разметка. На странице один язык и в тексте, и в навигации.
2. **Кто так делает:**
   - Crowdin QA checks, https://support.crowdin.com/qa-checks/.
   - Google Search Central, https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites: «Google uses the visible content of your page to determine its language… use a single language for content and navigation… avoiding side-by-side translations».
   - Google, https://developers.google.com/search/docs/specialty/international/localized-versions: hreflang.
3. **Как у нас.**
   - NLLB завис на 150 минут (прогон 47043043298).
   - На de/…/01-05 title английский.
4. **Сверка.** Расходится. Язык title, h1 и описания машина не проверяет, и Google увидит смешанную страницу.
5. **Что взять.** Меры 6 и 7.
6. **Чем грозит.** Поисковик не поймёт язык страницы, и переводы не дадут зрителей. А английский текст на странице — прямое нарушение правила «английского нет».

### Раздел 5. Внешние сервисы

1. **Практика.**
   - У каждого внешнего вызова есть предел времени.
   - Повторы идут с паузой, а не подряд.
   - Есть запасной путь, он проще основного и проверяется.
   - Перед повтором надо проверить, жив ли сам поставщик.
2. **Кто так делает:**
   - AWS Builders' Library, https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/: «Retries are "selfish"».
   - AWS Well-Architected REL05-BP01, https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html: плавное снижение возможностей.
   - Google SRE, https://sre.google/sre-book/addressing-cascading-failures/: повторы и сроки (deadlines).
3. **Как у нас.**
   - edge-tts отказывал 01, 02 и 04.12.
   - Сбой GitHub 02.12 с 17:42 UTC — перезапуски шли вслепую.
4. **Сверка.** Расходится: запасного голоса нет, и состояние GitHub перед перезапуском никто не смотрит.
5. **Что взять.** Меры 8 и 10.
6. **Чем грозит.** Каждый сбой поставщика останавливает весь поток дня.

### Раздел 6. ИИ-помощники

1. **Практика.** Долгий агент:
   - ведёт файл прогресса и коммитит в git;
   - проверяет функцию целиком, через браузер;
   - не объявляет готовым то, что не прошло проверку.
2. **Кто так делает:**
   - Anthropic, https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents: агент склонен «fail to recognize that the feature didn't work end-to-end», а браузерная проверка это лечит.
   - Anthropic, https://www.anthropic.com/engineering/building-effective-agents.
3. **Как у нас.** Файл прогресса и порядок старта уже записаны (Р449). Сквозной проверки «день жив на сайте» у агента перед сдачей нет.
4. **Сверка.** Наполовину совпадает: прогресс ведётся, сквозной проверки нет.
5. **Что взять.** Мера 3 — та же сквозная проверка, только машиной. Новых правил не нужно.
6. **Чем грозит.** Агенты сдают «готово», а страница не открывается. Это та же беда, что в разделе 1.

### Раздел 7. Правила против автоматики

1. **Практика.**
   - Ошибку исключает устройство, а не памятка: poka-yoke, jidoka — машина останавливает линию сама.
   - После сбоя пишется разбор с конкретными действиями (action items).
   - Ручную повторяющуюся работу (toil) держат ниже 50%.
2. **Кто так делает:**
   - Lean Enterprise Institute, https://www.lean.org/lexicon-terms/poka-yoke/: «error-proofing».
   - Toyota, https://global.toyota/en/company/vision-and-philosophy/production-system/: «stopping immediately when abnormalities are detected».
   - Google SRE, https://sre.google/sre-book/postmortem-culture/ и https://sre.google/sre-book/eliminating-toil/: «keeping operational work (i.e., toil) below 50%».
3. **Как у нас.** В реестре больше 1000 решений Р. Многие из них — правило для человека там, где нужна проверка в машине.
4. **Сверка.** Расходится: у нас правило там, где в практике стоит устройство.
5. **Что взять.** Новых правил не писать (Р783). Каждую меру из топ-10 делать машиной — так они и задуманы.
6. **Чем грозит.** Правила растут, а ошибки повторяются: «ad infinitum», как пишет SRE о сбоях без разбора.

### Раздел 8. Сроки

1. **Практика.** Прогноз строится по фактической пропускной способности: сколько штук сделано за неделю. График burn-up показывает сделанное и весь объём на одной картинке.
2. **Кто так делает:**
   - Kanban Guide 2025, https://kanbanguides.org/english/: Throughput — «number of work items finished per unit of time».
   - Daniel Vacanti, «Actionable Agile Metrics for Predictability», https://actionableagile.com/books/aamfp/.
   - Atlassian, https://www.atlassian.com/agile/project-management/burn-up-chart: страница практики, цитаты нет.
3. **Как у нас.** Темп 4–5 страниц в неделю. Нужно ~6 к 01.01 и ~8,5 к 01.04.
4. **Сверка.** Совпадает по сути: прогноз уже считается по темпу. Расходится в одном: машина его не показывает.
5. **Что взять.** Мера 9.
6. **Чем грозит.** Отставание видно только при ручном подсчёте. Узнаем поздно.

---

## Часть 2. Топ-10 мер: источник и сверка

Все 10 мер утверждены (Р1032). Ниже только опора на практику и отличия.

1. **Мера 1. Тревога Telegram в zhivoy и сторож «sborka.txt ≠ main дольше 30 мин».**
   - Источники:
     - https://sre.google/sre-book/monitoring-distributed-systems/: тревога по симптому, black-box, «Every page should be actionable».
     - https://dora.dev/capabilities/proactive-failure-notification/.
   - Сверка: совпадает. Сайт отстал от main — это симптом, который видит зритель.
   - Взять: тревога должна приходить человеку, а не в issue.
   - Если не взять: сбой молчит часами.
2. **Мера 2. Дни в main под выключенным флагом (Р921).**
   - Источники:
     - https://trunkbaseddevelopment.com/feature-flags/: код лежит в производстве выключенным, флаг убирают через месяц после выпуска.
     - https://martinfowler.com/articles/feature-toggles.html: «Release Toggles are transitionary… not stick around much longer than a week or two»; флаги — это запас, их надо считать.
     - https://dora.dev/capabilities/trunk-based-development/.
   - Сверка: совпадает. Расходится только в одном: у Фаулера у флага есть срок жизни.
   - Взять: машина считает флаги старше 2 недель. Это одна строка в schet.py.
   - Если не взять: выключенные дни копятся, и к апрелю никто не знает, что включено.
3. **Мера 3. schet.py.**
   - Источники:
     - https://scrumguides.org/scrum-guide.html (Definition of Done);
     - https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents (`"passes"`, сквозная проверка);
     - https://kanbanguides.org/english/ (Throughput).
   - Сверка: совпадает.
   - Взять: считать «готово» только по живой странице.
   - Если не взять: счёт останется ручным (раздел 1).
4. **Мера 4. Общий шаблон и заморозка до 3 эталонных дней.**
   - Источники:
     - https://martinfowler.com/articles/branching-patterns.html: чем реже слияние, тем больнее интеграция;
     - https://dora.dev/capabilities/trunk-based-development/.
   - Сверка: совпадает. Заморозка шаблона снимает главный источник конфликтов на 12 ветках.
   - Если не взять: 8-я смена шаблона опять ломает все ветки.
5. **Мера 5. zhivoy ждёт свою сборку.**
   - Источники:
     - https://docs.github.com/en/actions/writing-workflows/choosing-what-your-workflow-does/control-the-concurrency-of-workflows-and-jobs: в одной группе concurrency ожидающий запуск отменяется («existing pending job… will be canceled»);
     - https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue: «ensuring the branch is never broken».
   - Сверка: совпадает. Отсюда же объяснение 7 cancelled за 04.12: это штатная отмена в группе concurrency (deploy.yml, строка 33), а не сбой.
   - Взять: zhivoy сверяет sha своей сборки, а не время.
   - Если не взять: гонка 16:26:50 / 16:27:35 повторится.
6. **Мера 6. Проверка языка title, h1 и описания.**
   - Источники:
     - https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites;
     - https://support.crowdin.com/qa-checks/;
     - https://fasttext.cc/docs/en/language-identification.html: готовый определитель языка на 176 языков (lid.176), его можно взять как инструмент.
   - Сверка: совпадает.
   - Взять: проверять язык машиной на сборке.
   - Если не взять: английский title на de/… дойдёт до поисковика.
7. **Мера 7. Сторож NLLB, 5 минут.**
   - Источники:
     - https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions: timeout-minutes, «Default: 360»;
     - https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/.
   - Сверка: совпадает. Зависание на 150 минут — прямое следствие предела по умолчанию в 360 минут.
   - Взять: timeout-minutes на шаг перевода, а не только на задачу.
   - Если не взять: один зависший прогон съедает полдня очереди.
8. **Мера 8. Piper после 2 отказов edge-tts.**
   - Источники:
     - https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html;
     - https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/.
   - Сверка: совпадает. Отличие одно: AWS требует проверять запасной путь регулярно, а не только в день сбоя.
   - Взять: раз в неделю машина делает пробный голос Piper.
   - Если не взять: запасной путь сломается тихо и откажет в день сбоя.
9. **Мера 9. Burn-up.**
   - Источники:
     - https://actionableagile.com/books/aamfp/;
     - https://kanbanguides.org/english/;
     - https://www.atlassian.com/agile/project-management/burn-up-chart.
   - Сверка: совпадает.
   - Если не взять: отставание видно поздно (раздел 8).
10. **Мера 10. githubstatus перед перезапуском.**
    - Источники:
      - https://www.githubstatus.com/api: индикатор «one of none, minor, major, or critical»;
      - https://www.githubstatus.com/api/v2/status.json — открыт 05.12, indicator: none;
      - https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/: повтор во время сбоя поставщика только добавляет нагрузку.
    - Сверка: совпадает.
    - Взять: при indicator ≠ none перезапуск откладывать.
    - Если не взять: повторится 02.12 — перезапуски вслепую.

---

## Часть 3. Новые меры, которых нет в топ-10

1. **Отработанный откат выкладки одной командой.**
   1. **Практика.** На сервере лежат несколько прошлых релизов. Откат — это переключение на предыдущий, и его заранее пробуют. Время восстановления — одна из четырёх ключевых метрик.
   2. **Кто так делает:**
      - Capistrano, https://capistranorb.com/documentation/getting-started/rollbacks/: откат переключает на предпоследний релиз; «test your rollback procedure before trying it for the first time in a time of crisis».
      - AWS, https://aws.amazon.com/builders-library/automating-safe-hands-off-deployments/: «automatically roll back… to… previously deployed».
      - AWS, https://aws.amazon.com/builders-library/ensuring-rollback-safety-during-deployments/.
      - DORA, https://dora.dev/guides/dora-metrics-four-keys/: failed deployment recovery time.
   3. **Как у нас.**
      - `scripts/server/zabrat-sayt.sh`: `rsync -rlt --checksum --delete-after --delay-updates` пишет прямо в папку сайта. Прошлой версии на сервере нет.
      - `deploy.yml`, строки 310 и 338–350: релиз с постоянным тегом `vykladka`, `gh release upload --clobber`. Прошлая сборка перезаписывается.
      - Значит, плохую выкладку можно исправить только новой сборкой. Это 15–40 минут, и то если сборка проходит.
   4. **Что взять.**
      - Сервер раскладывает сборку в `releases/<sha>/`, держит 3 последние, а `current` — ссылка на текущую.
      - Откат одной командой: переставить ссылку на предыдущую.
      - Раз в месяц машина делает пробный откат.
      - Объём: около 30 строк в zabrat-sayt.sh и одна задача workflow_dispatch. Это сервер — согласовать с Михаилом через Джарвиса.
      - Это не бэкап по Р290: речь о выкладке, а не о хранении.
   5. **Чем грозит до 1 апреля.** При сбое deploy вроде 04.12 (13 failure) битая страница висит, пока чинится сборка. В день запуска 01.01 это часы простоя.

2. **Автопроверка доступности axe в smoke.**
   1. **Практика.** Каждая сборка проверяется на нарушения WCAG автоматически, через axe в Playwright.
   2. **Кто так делает:**
      - Playwright, https://playwright.dev/docs/accessibility-testing: `AxeBuilder(...).analyze()`.
      - Deque, https://github.com/dequelabs/axe-core: «find on average 57% of WCAG issues automatically».
      - W3C, https://www.w3.org/TR/WCAG22/ и https://www.w3.org/WAI/test-evaluate/tools/.
   3. **Как у нас.** `package.json`, строка 23: `"@axe-core/playwright": "4.10.1"` — пакет стоит. Ни в одном тесте из `tests/` (smoke, igry, kursy, csp-strogiy.mjs, istoriya.mjs, vid-dnya.mjs) он не вызывается.
   4. **Что взять.**
      - Один тест примерно на 20 строк в tests/smoke.
      - Он проверяет главную и 3 эталонных дня, нарушения serious/critical роняют проверку.
      - Новое включать сначала выключенным: только отчёт, без падения (правило «пять вопросов»).
   5. **Чем грозит до 1 апреля.** Музей для детей и школ без проверки контраста, подписей и клавиатуры. Брак размножается шаблоном на все 365 дней.

3. **Нагрузочная проба перед запуском 01.01.**
   1. **Практика.** До запуска проводят дымовую пробу (smoke), обычную нагрузку и всплеск (spike) по главным страницам.
   2. **Кто так делает:**
      - Grafana k6, https://grafana.com/docs/k6/latest/testing-guides/test-types/ и https://grafana.com/docs/k6/latest/testing-guides/test-types/spike-testing/: всплеск — «sudden and massive traffic», в примерах — «product launches».
      - Google SRE, https://sre.google/sre-book/reliable-product-launches/ и https://sre.google/sre-book/launch-checklist/: план запуска и выкатки.
   3. **Как у нас.** Нагрузочных проверок нет. В репозитории нет ни k6, ни аналогов, среди 21 workflow такого нет.
   4. **Что взять.**
      - Один скрипт k6 на главную и страницу дня, запуск вручную: smoke 1 минута и spike до 10 минут.
      - Объём: около 1 дня. Запускать по узлу .ru и по зеркалу, а не по чужим сайтам.
      - CDN не предлагается (Р815). Проба лишь покажет, нужен ли он раньше.
   5. **Чем грозит до 1 апреля.** Первый всплеск зрителей после объявления 01.01 станет первой нагрузкой, которую сайт увидит.

4. **В каждой тревоге — ссылка «что делать».**
   1. **Практика.** К тревоге приложена короткая инструкция (playbook): насколько это серьёзно и что сделать первым. Это примерно втрое ускоряет восстановление.
   2. **Кто так делает:**
      - Google SRE, https://sre.google/sre-book/introduction/: «roughly a 3x improvement in MTTR».
      - Google SRE Workbook, https://sre.google/workbook/on-call/: «Playbooks contain high-level instructions on how to respond to automated alerts… severity and impact… possible actions».
      - https://sre.google/sre-book/being-on-call/.
   3. **Как у нас.** Тревога мер 1 и 5 только проектируется. Текста «что делать» к ней нет. Issue от zhivoy называет поломку, но не говорит, что делать.
   4. **Что взять.**
      - В текст тревоги Telegram машина вставляет 2–3 строки: что сломалось, команда проверки, команда отката (связка с новой мерой 1).
      - Это часть сообщения тревоги, а не новое правило (Р783).
      - Объём: несколько строк в той же задаче, что и мера 1.
   5. **Чем грозит до 1 апреля.** Тревога пришла, а человек не знает, что делать. Время уходит на поиск.

5. **Чек-лист запуска 01.01 по образцу Google.**
   1. **Практика.** Перед запуском команда проходит записанный список: план выкатки, проверка, откат, нагрузка, тревоги.
   2. **Кто так делает:** Google SRE, https://sre.google/sre-book/launch-checklist/ (Launch Coordination Checklist; раздел «Schedule and rollout planning») и https://sre.google/sre-book/reliable-product-launches/.
   3. **Как у нас.** Отдельного списка готовности к 01.01 нет. Меры топ-10 и новые меры 1–4 нигде не сведены в одну проверку «можно запускать».
   4. **Что взять.**
      - Не документ для человека, а машинный отчёт: одна задача workflow_dispatch проходит по пунктам (тревога сработала на пробе, откат опробован, axe чистый, нагрузка выдержана, счёт готовых дней) и выдаёт зелёное или красное.
      - Объём: полдня после новых мер 1–4.
   5. **Чем грозит до 1 апреля.** Запуск пройдёт «на глаз», а слабое место найдут зрители.

---

## Ссылки, которые открыл, но в файл не поставил

- https://www.atlassian.com/incident-management/on-call/runbooks — 404.
- https://www.nngroup.com/articles/progress-indicators/ — не о том.
- https://mozilla-l10n.github.io/localizer-documentation/tools/pontoon/ и https://firefox-source-docs.mozilla.org/l10n/index.html — нужной цитаты нет.
- https://sre.google/sre-book/release-engineering/ — слова «rollback» на странице нет. Из неё подтверждается только воспроизводимость сборок, в мерах она не понадобилась.
- https://playwright.dev/docs/test-snapshots, https://docs.github.com/…/managing-environments-for-deployment, https://aws.amazon.com/…/rel_fault_isolation_use_bulkhead.html, https://sre.google/sre-book/service-level-objectives/, https://sre.google/workbook/alerting-on-slos/, https://dora.dev/capabilities/wip-limits/, https://www.atlassian.com/agile/kanban/wip-limits, https://dora.dev/capabilities/continuous-delivery/, https://www.atlassian.com/incident-management/postmortem/blameless, https://arxiv.org/abs/2207.04672, https://trunkbaseddevelopment.com/ — открылись, но относятся к темам, отсеянным фильтром (ниже), или повторяют поставленные.

---

ВЫБРОШЕНО ФИЛЬТРОМ:
- Третья копия данных и проба восстановления из бэкапа → Р290 (поручено Михаилу).
- CDN перед запуском → Р815 (позже).
- Сделать проверки обязательными (замки на ветку, environments с утверждением) → Р52, Р66.
- dependabot и новые правила-памятки → Р783 (заморозка).
- SLO, бюджет ошибок, тревога по скорости расхода, DORA-метрики как отдельная мера, метрики зрителей → Р1036 (зона помощника «SLO + метрики»).
- Снимки страниц машиной (toHaveScreenshot), память переводов и глоссарий → Р1036 (зона помощника «снимки + переводы»).
- Сверка с практикой других музеев → Р1036 (зона помощника «музеи»).
- WIP-лимит на ветки как новая мера → Р1032 (покрыт утверждёнными мерами 2 и 4).
- Пересмотр любой из 10 мер → Р1032 (утверждены все, принесены только источники).

РЕЦЕПТ:
- museum-source-access | проверка ссылок пачкой: python urllib с UA Chrome сохраняет текст страницы в файл <md5>.txt и ищет ключевые слова; цитату потом берёт grep по сохранённому файлу, без повторного открытия
- museum-source-access | страницы на JS (githubstatus api, k6, capistrano, crowdin) urllib отдаёт пустыми — их открывать через WebFetch
