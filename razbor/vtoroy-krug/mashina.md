0 из 0 на живом сайте

# Второй круг (Р1036): машинные проверки и память переводов — мировая практика против нашей

Помощник r1036-mashina (arabelthera-dot), 05.12.2026. Работа исследовательская: страниц не делал, в репозиториях ничего не менял.
Код смотрел по текущему `origin/main` rc-site (258500cd, 04.12) через `git show`, а не по устаревшей локальной копии. Ссылки ниже открывал сам 05.12 через python urllib. Открылась 41, а в дело пошли 39: две я выбросил (см. конец файла).

---

## Часть 1. Внешний вид проверяет машина, а не 390 ручных снимков

### 1.1. Снимок-эталон страницы и сравнение по пикселям (визуальная регрессия)

- **Практика.** Сначала один раз снимают эталонный снимок страницы. Потом при каждой заявке снимают её заново и сравнивают с эталоном по пикселям. Если разница больше порога, проверка падает, и в отчёте видны три картинки: было, стало и разница. Эталон обновляют одной командой, и это обновление проходит обычную заявку.
- **Кто так делает.**
  - **Playwright `toHaveScreenshot`.** Сравнивает снимки через pixelmatch ([test-snapshots](https://playwright.dev/docs/test-snapshots), [pixelmatch](https://github.com/mapbox/pixelmatch)). У него есть настройки `threshold`, `maxDiffPixels`, `maxDiffPixelRatio`, `mask` (закрыть изменчивые куски), `animations: "disabled"` и `stylePath` ([class-pageassertions](https://playwright.dev/docs/api/class-pageassertions)). Эталон обновляется флагом `--update-snapshots`. Документация прямо предупреждает: «Browser rendering can vary based on the host OS… run tests in the same environment where the baseline screenshots were generated». Поэтому эталон снимают в закреплённом образе Docker ([docker](https://playwright.dev/docs/docker), [ci](https://playwright.dev/docs/ci)).
  - **BackstopJS.** Открытый, работает на Playwright или Puppeteer. Ширины задаются списком `viewports`, порог — `misMatchThreshold`, изменчивые места убираются через `hideSelectors` и `removeSelectors`. Эталон принимается командой `backstop approve` ([BackstopJS](https://github.com/garris/BackstopJS)).
  - **Chromatic.** Порог по умолчанию `.063`, он нужен как раз против «false positives… from artifacts like anti-aliasing» ([threshold](https://www.chromatic.com/docs/threshold/)). Человек принимает или отклоняет разницу на странице проверки ([review](https://www.chromatic.com/docs/review/)).
  - **Percy (BrowserStack).** Тоже эталон плюс одобрение изменений человеком ([visual-testing-basics](https://www.browserstack.com/docs/percy/overview/visual-testing-basics)). Chromatic и Percy платные облака, поэтому они здесь только как образец порядка работы.
  - **Lost Pixel.** Открытый, запускается как GitHub Action. Умеет пороги, маски и повтор шатких снимков. Удобный экран одобрения есть только в платной Platform ([docs](https://docs.lost-pixel.com/user-docs), [repo](https://github.com/lost-pixel/lost-pixel)).
- **Как у нас.**
  - Настоящего сравнения с эталоном нет нигде. `toHaveScreenshot`, backstop, percy и lost-pixel только упоминаются в комментариях `tools/okno-nedeli.mjs` и `tools/rc3d-proverka/proverka.py`.
  - Есть `tools/snimki-sverka.mjs` (pixelmatch, компьютер и телефон, сравнивает «до» и «после»). Но это подсказка: она всегда завершается с кодом 0, в CI её нет, запускают её руками через `shot`.
  - Сдача по Р1026 — это «MERGED + снимок 390», и снимок смотрит человек.
- **Что взять конкретно.**
  - Один новый файл `tests/vid/etalon.spec.mjs` на `toHaveScreenshot`.
  - Запуск в `proverka.yml` по dist заявки, в образце `mcr.microsoft.com/playwright:<та же версия>`.
  - Эталоны хранятся в репозитории, обновляются через `--update-snapshots` отдельной заявкой.
  - Настройки: `animations:"disabled"`, `maxDiffPixelRatio: 0.01`, `mask` на видео, аудиоплеер, головоломку и случайные блоки.
  - Объём: около 1 дня работы и примерно 2–3 МБ эталонов. Состав страниц описан в схеме 1.5.
- **Чем грозит до 1 апреля.**
  - Без этого каждый ремонт общего шаблона (шапка, меню, галерея) может молча испортить сотни дней. Такой брак ловит только глаз человека на снимке 390.
  - Если поставить эталон без Docker, будут ложные тревоги из-за разницы шрифтов. Поэтому образ закрепляется сразу.

### 1.2. Снимок дерева доступности вместо пикселей (проверка устройства страницы)

- **Практика.** Сравнивают не картинку, а «скелет» страницы: какие есть шапка, меню, кнопки и заголовки. Этот скелет записан в YAML. Он не зависит от шрифтов и сглаживания, поэтому почти не шумит.
- **Кто так делает.**
  - Playwright `toMatchAriaSnapshot`: в YAML записаны `banner`, `navigation`, `heading` и ссылки ([aria-snapshots](https://playwright.dev/docs/aria-snapshots)).
  - Проверка доступности через axe ([accessibility-testing](https://playwright.dev/docs/accessibility-testing)).
- **Как у нас.**
  - `tests/smoke/iskusstvo-390.spec.mjs` (#2172, Р1027) проверяет на 390×844 по живому сайту:
    - в шапке есть «Русская цивилизация»;
    - есть `#rc-naverh`;
    - меню ≡ открывается;
    - флаги совпадают с языками `_gotovo`, и все ссылки отвечают 200;
    - в ленте `#galereya` не меньше 8 картинок;
    - нет светлых полос.
  - Но это только один музей, и шаг идёт с `continue-on-error: true`, то есть только тревогой в Telegram.
  - `scripts/glazami.mjs` (21 пункт «глазами посетителя» на 390, эталон `--porog`), `scripts/oshibki-js.mjs` и `scripts/kartinki-dnya.mjs` работают в `proverka.yml` по dist заявки. Эта основа хорошая.
- **Что взять конкретно.**
  - Перевести проверки iskusstvo-390 на `toMatchAriaSnapshot`. Один YAML на тип страницы (день, календарь, главная) вместо ручных `expect`.
  - Обойти все музеи из `museums.json`, у которых есть дни. Проверять языки: ru и все языки с `_gotovo` этого дня.
  - Когда #2168 и `#rc-naverh` появятся на живом сайте, снять `continue-on-error`, как написано в самом комментарии шага.
  - Объём: около полудня. Это расширение уже одобренного в Р1027.
- **Чем грозит до 1 апреля.** Остальные музеи пойдут в работу без замка на шапку и меню. Тогда брак как в #2161 («↑ Наверх» и «Календарь» в меню) повторится на каждом музее.

### 1.3. Проверка на нескольких ширинах

- **Практика.** Одну и ту же страницу снимают на телефоне и компьютере. Ширины задаются в настройках, а не руками.
- **Кто так делает.**
  - Playwright: `viewport` и `isMobile` в `projects` ([emulation](https://playwright.dev/docs/emulation)).
  - BackstopJS: список `viewports` ([BackstopJS](https://github.com/garris/BackstopJS)).
- **Как у нас.**
  - Все машинные проверки сделаны только на 390×844.
  - Ширина 1280 проверяется только ручным `snimki-sverka`.
  - `tests/smoke/playwright.config.mjs` запускает один chromium без `projects` по ширинам.
- **Что взять конкретно.** Два `projects` в конфиге: `telefon` 390×844 `isMobile` и `stol` 1280×800. Объём: 15 минут.
- **Чем грозит до 1 апреля.** Поломки на компьютере (например, растянутая галерея) не увидит ни одна машина.

### 1.4. Шум и скорость: маски, отключение анимаций, деление на части

- **Практика.**
  - Изменчивое закрывают маской.
  - Анимации останавливают.
  - Шаткий снимок повторяют один раз.
  - Большой набор делят на параллельные части.
- **Кто так делает.**
  - Playwright `mask`, `animations` и `stylePath` ([class-pageassertions](https://playwright.dev/docs/api/class-pageassertions)), деление `--shard` ([test-sharding](https://playwright.dev/docs/test-sharding)).
  - Chromatic `diffThreshold` ([threshold](https://www.chromatic.com/docs/threshold/)).
  - Повтор шатких снимков в Lost Pixel ([docs](https://docs.lost-pixel.com/user-docs)).
- **Как у нас.** `retries: 1` и `screenshot: only-on-failure` уже стоят в `tests/smoke/playwright.config.mjs`. Масок и отключения анимаций нет, потому что сравнения с эталоном нет.
- **Что взять конкретно.**
  - Общий `stylePath` `tests/vid/tishina.css`, который глушит анимации, мигающий курсор и видео.
  - `--shard=1/2` и `2/2`, если набор станет больше 5 минут.
- **Чем грозит до 1 апреля.** Без масок будет ложная тревога на каждой заявке. Её быстро начнут игнорировать, и проверку снимут.

### 1.5. Схема для нас (что именно и сколько)

1. **Страницы.**
   - Главная, карта, список музеев.
   - Для каждого музея с днями: календарь и 3 опорных дня. Берём те же, что `glazami.mjs` уже выбирает в своей выборке, чтобы не плодить второй список.
   - Сейчас это около 10 музеев, то есть примерно 40 страниц.
2. **Ширины.** 390×844 телефон и 1280×800 стол.
3. **Языки.** ru для всех страниц, плюс для каждого опорного дня 2 языка из `_gotovo`: один латиницей (de) и один с письмом справа налево или иероглифами (ar/zh). Эти два языка ловят перенос строк и зеркальную вёрстку.
4. **Проверки в одном прогоне.**
   - `toHaveScreenshot` — внешний вид.
   - `toMatchAriaSnapshot` — шапка, меню, «Наверх», флаги и лента.
   - Нет текста на чужом языке в кнопках (см. 2.2).
   - `oshibki-js` уже есть.
5. **Объём.** Около 40 × 2 × до 3 языков ≈ 200 снимков. В образе Docker с `--shard=2` это 4–6 минут.
6. **Где и когда.**
   - `proverka.yml` по dist заявки, блокирующей проверкой.
   - На живом сайте (`deploy.yml`, задача `zhivoy`) остаётся только aria-проверка, без пикселей: живой сайт меняется каждый день.
7. **Обновление эталона.** Заявка с меткой → `--update-snapshots` в том же образе → снимки в той же заявке → человек смотрит разницу в отчёте Playwright. Это порядок Chromatic/BackstopJS, только бесплатный.
8. **Работа.** Около 1,5 дня вместе с 1.2–1.4. Ручной снимок 390 по Р1026 остаётся, но уже выборочно, а не на каждую страницу.

---

## Часть 2. Память переводов, словарь терминов и запасной язык

Состояние переводов на 05.12 (`origin/main`):

- в `src/data/perevod` 39 языков и 429 файлов, кроме русского;
- готовых (`_gotovo`) пар «день × язык» 316, и это всего 11 разных дней; в первом круге было «316 из 2418»;
- больше всего у uz/my/kk (по 11 дней), меньше всего у ja/ko (4) и uk (3);
- переводит NLLB-200 3.3B (CTranslate2 int8, CPU, `scripts/perevod-nllb.py`), без платных сервисов.

### 2.1. Память переводов (TM) и выгрузка в TMX

- **Практика.** Каждое переведённое предложение сохраняют парой «исходник → перевод». Повтор берут из памяти, а не переводят заново. Память выгружают в стандартный TMX, чтобы её прочёл любой инструмент.
- **Кто так делает.**
  - Weblate ([memory](https://docs.weblate.org/en/latest/admin/memory.html)).
  - Crowdin ([translation-memory](https://support.crowdin.com/translation-memory/)).
  - Формат TMX ([translate-toolkit TMX](https://docs.translatehouse.org/projects/translate-toolkit/en/latest/formats/tmx.html)).
- **Как у нас.** Это уже сделано (Р968, Р1005).
  - Память лежит в `src/data/perevod-pamyat/<код>/<музей>-<ММ-ДД>.json`, это 213 файлов.
  - Есть ключи `--zapolnit`, `--tmx` (TMX 1.4b) и `--proverit`.
  - Всё описано в `docs/perevod-standart.md`, с теми же ссылками на Weblate.
- **Что взять конкретно.** Ничего нового, пункт снят фильтром (см. конец).
- **Чем грозит до 1 апреля.** Ничем.

### 2.2. Строки оформления (кнопки, подписи) на всех языках и проверка полноты ключей — ГЛАВНАЯ ДЫРА

- **Практика.**
  - Строки интерфейса переводят так же, как текст.
  - Машина сравнивает набор ключей каждого языка с исходным и показывает недостающие («Finds missing strings»).
  - Запасной язык подставляется по цепочке, которую задают явно, а не молча всегда английский.
- **Кто так делает.**
  - mozilla compare-locales: «Finds missing strings… pads localizations with missing English strings» ([compare-locales](https://github.com/mozilla/compare-locales)), порядок проверки в Firefox ([review](https://firefox-source-docs.mozilla.org/l10n/fluent/review.html), [Fluent](https://projectfluent.org/fluent/guide/)).
  - i18next `fallbackLng` с цепочкой по языку ([fallback](https://www.i18next.com/principles/fallback)).
  - Astro `i18n.fallback: { fr: "es" }` и `fallbackType` ([internationalization](https://docs.astro.build/en/guides/internationalization/)).
  - Наследование локалей в CLDR (parent locales) ([TR35](https://unicode-org.github.io/cldr/ldml/tr35.html)).
  - Пустой перевод ловят проверки Crowdin «Empty translation» ([qa-checks](https://support.crowdin.com/project-settings/qa-checks/)) и Weblate ([checks](https://docs.weblate.org/en/latest/user/checks.html)).
- **Как у нас.**
  - В `src/data/stroki/` есть только ru (360 ключей), en (357), ar (268) и zh (155).
  - У остальных ~36 языков с готовыми днями 0 строк, и `stroka()` в `src/lib/yazyki.mjs` подставляет `ZAPASNOY = 'en'`.
  - Живая проверка 05.12, страницы `/de/…/iskusstvo/den/01-02/` и `/fr/…/01-02/` (ответ 200):
    - кнопки по-английски: «Read the story ↓», «🎧 Listen to the audio guide», «Full screen», «Find the detail · 4 in 60 seconds»;
    - подписи для читалок экрана по-английски: «Breadcrumbs», «Sections of the day»;
    - заголовок окна начинается с «2 January in Russian history: Es sind keine Pferde…»;
    - кнопка `#rc-naverh` по-русски: «↑ Наверх».
  - Значит, у немецкого посетителя на одной странице три языка сразу.
- **Что взять конкретно.**
  1. Перевести `ru.json` на все языки с `_gotovo` той же машиной NLLB (`perevod-nllb.py`). Термины подставляются из `_perevod.json`, как и для текста. Короткие строки идут пачкой, это примерно 360 × 36 ≈ 13 тыс. строк, на CPU около 1–2 часов. Делается одним запуском в `perevod.yml`.
  2. Проверка полноты по образцу compare-locales: скрипт сверяет ключи каждого `stroki/<код>.json` с `ru.json`. Если у языка с `_gotovo` не хватает ключа, проверка падает в `proverka.yml`. Объём: около 50 строк кода.
  3. Найти строки, прошитые в шаблоне мимо `stroka()`. Простой поиск кириллицы в `.astro`/`.mjs` вне `ru.json` сразу найдёт «↑ Наверх». Это тоже проверка в `proverka.yml`.
  4. Запасной язык: оставить `en` только как последнюю ступень. Для языков, у которых есть близкий сосед, можно задать цепочку по образцу CLDR и i18next, но это вкусовой вопрос, и решать его Джарвису.
  - Всего около 1 дня.
- **Чем грозит до 1 апреля.** Каждый новый переведённый день на 36 языках выходит со смесью английского и русского в кнопках. Флаг обещает язык (Р1020), а страница его не держит. Это самый заметный посетителю брак во всей переводной части.

### 2.3. Словарь терминов (termbase/glossary): запрещённые и непереводимые слова

- **Практика.**
  - У словаря есть два особых вида записей. «Forbidden translations» — вариант, которого быть не должно. «Untranslatable terms» — слово, которое не переводят.
  - QA проверяет, что термин в переводе соблюдён («consistent terminology»).
- **Кто так делает.**
  - Weblate ([glossary](https://docs.weblate.org/en/latest/user/glossary.html), [translating](https://docs.weblate.org/en/latest/user/translating.html)).
  - Crowdin ([glossary](https://support.crowdin.com/glossary/), [qa-checks](https://support.crowdin.com/project-settings/qa-checks/)).
  - Словари DeepL ([create-a-glossary](https://developers.deepl.com/api-reference/glossaries/create-a-glossary)). DeepL платный и отклонён (Р885/Р956), здесь он только образец формата.
  - NLLB словарей не умеет, поэтому термин подставляют в исходник, а язык задают через `target_prefix` ([CTranslate2 Translator](https://opennmt.net/CTranslate2/python/ctranslate2.Translator.html), [transformers guide](https://opennmt.net/CTranslate2/guides/transformers.html), [NLLB](https://github.com/facebookresearch/fairseq/tree/nllb)).
- **Как у нас.** Это уже сделано (Р968).
  - `src/data/slovar/_perevod.json` содержит 69 терминов, плюс 197 карточек людей.
  - Термины подставляются в исходник до NLLB.
  - `scripts/ocenka-perevoda.mjs` ловит пропавшее имя из словаря.
- **Что взять конкретно (расширение).**
  - Добавить в `_perevod.json` поле `zapret` (запрещённые варианты, например калька, которую NLLB выдаёт для названия музея).
  - Добавить в `ocenka-perevoda.mjs` проверку «в переводе есть запрещённый вариант».
  - Объём: 1–2 часа.
- **Чем грозит до 1 апреля.** Мелко. Повторяющаяся калька в названиях будет расходиться по всем языкам.

### 2.4. Проверки качества перевода: пустое, непереведённое, не тот язык

- **Практика.**
  - Машина сама ловит такие случаи:
    - перевод пустой;
    - перевод совпадает с исходником;
    - остались числа или разметка исходника;
    - текст на другом языке.
  - Язык определяет обученная модель, а не правила по буквам.
  - Отдельно ставят оценку качества без эталона (QE).
- **Кто так делает.**
  - Weblate checks, «Unchanged translation» ([checks](https://docs.weblate.org/en/latest/user/checks.html)).
  - Okapi CheckMate ([CheckMate](https://okapiframework.org/wiki/index.php/CheckMate)).
  - COMET/CometKiwi ([COMET](https://github.com/Unbabel/COMET)).
  - Определение языка:
    - fastText lid.176 (176 языков, файл 917 КБ) ([fastText](https://fasttext.cc/docs/en/language-identification.html));
    - GlotLID (больше 2000 меток; беру его: fastText частично обучен на данных Википедии) ([GlotLID](https://github.com/cisnlp/GlotLID));
    - Google CLD3 ([cld3](https://github.com/google/cld3)).
  - Объявление языка страницы в `lang` ([W3C](https://www.w3.org/International/questions/qa-html-language-declarations)).
- **Как у нас.**
  - `scripts/ocenka-perevoda.mjs` проверяет кириллицу, пустое, мусор, числа, длину, повторы, пунктуацию и имена. Падает он только при отсутствии словаря, в остальных случаях это подсказка.
  - `scripts/ocenka-qe.py` (COMET-QE) и `perevod-obratno.py` уже есть.
  - `src/lib/yazyk-perevoda.mjs` (Р1032, мера 6) смотрит только title, h1 и description. Он определяет язык по письму и частым английским словам, поэтому не отличит русский от украинского или казахского, а немецкий от французского.
- **Что взять конкретно (расширение решённого в Р1032).**
  1. Проверять язык всего текста дня (абзацы, подписи), а не только заголовков. Для этого GlotLID — открытая модель fastText-формата, работает на CPU за миллисекунды. Шаг добавляется в `perevod.yml` после перевода: если язык абзаца не совпадает с кодом, день не получает `_gotovo`.
  2. Сделать проверку «строка совпадает с исходником» блокирующей для строк оформления (2.2) — это и есть «непереведённое».
  - Объём: около полудня.
- **Чем грозит до 1 апреля.** NLLB иногда «залипает» на язык-сосед или отвечает английским. Сейчас такой абзац внутри дня проходит, если заголовок верный.

### 2.5. Внешний вид переводных страниц проверяет та же машина, что и русских

- **Практика.** Языки с другим письмом (арабский справа налево, китайский, бирманский) ломают вёрстку иначе, поэтому их снимают отдельными эталонами.
- **Кто так делает.** Те же `projects`/`toHaveScreenshot` Playwright ([emulation](https://playwright.dev/docs/emulation), [test-snapshots](https://playwright.dev/docs/test-snapshots)).
- **Как у нас.** iskusstvo-390 проверяет только, что флаги совпадают с `_gotovo` и ссылки отвечают 200. Вид переводной страницы не проверяет никто.
- **Что взять конкретно.** Это уже входит в схему 1.5 (по 2 языка на опорный день). Отдельной работы нет.
- **Чем грозит до 1 апреля.** Сломанная вёрстка на ar/my незаметна, пока её не откроет носитель.

---

## Порядок, если брать (по пользе)

1. 2.2: строки оформления на всех языках, проверка полноты и поиск прошитых русских строк. Около 1 дня, виден каждому посетителю.
2. 1.2: aria-проверка шапки и меню на все музеи, снять `continue-on-error`. Около полудня, это расширение Р1027.
3. 1.1 + 1.3 + 1.4: эталоны `toHaveScreenshot` в Docker по схеме 1.5. Около 1,5 дня.
4. 2.4: язык всего текста через GlotLID. Около полудня.
5. 2.3: запрещённые варианты в словаре. 1–2 часа.

---

## Проверенные ссылки (открыты 05.12.2026, 39 в деле)

1. https://playwright.dev/docs/test-snapshots
2. https://playwright.dev/docs/api/class-pageassertions
3. https://playwright.dev/docs/aria-snapshots
4. https://playwright.dev/docs/emulation
5. https://playwright.dev/docs/accessibility-testing
6. https://playwright.dev/docs/ci
7. https://playwright.dev/docs/docker
8. https://playwright.dev/docs/test-sharding
9. https://github.com/garris/BackstopJS
10. https://www.chromatic.com/docs/threshold/
11. https://www.chromatic.com/docs/review/
12. https://docs.lost-pixel.com/user-docs
13. https://github.com/lost-pixel/lost-pixel
14. https://www.browserstack.com/docs/percy/overview/visual-testing-basics
15. https://github.com/mapbox/pixelmatch
16. https://docs.weblate.org/en/latest/user/checks.html
17. https://docs.weblate.org/en/latest/user/glossary.html
18. https://docs.weblate.org/en/latest/user/translating.html
19. https://docs.weblate.org/en/latest/admin/memory.html
20. https://support.crowdin.com/glossary/
21. https://support.crowdin.com/translation-memory/
22. https://support.crowdin.com/project-settings/qa-checks/
23. https://developers.deepl.com/api-reference/glossaries/create-a-glossary
24. https://docs.translatehouse.org/projects/translate-toolkit/en/latest/formats/tmx.html
25. https://fasttext.cc/docs/en/language-identification.html
26. https://github.com/cisnlp/GlotLID
27. https://github.com/google/cld3
28. https://www.i18next.com/principles/fallback
29. https://docs.astro.build/en/guides/internationalization/
30. https://projectfluent.org/fluent/guide/
31. https://firefox-source-docs.mozilla.org/l10n/fluent/review.html
32. https://github.com/mozilla/compare-locales
33. https://opennmt.net/CTranslate2/guides/transformers.html
34. https://opennmt.net/CTranslate2/python/ctranslate2.Translator.html
35. https://github.com/facebookresearch/fairseq/tree/nllb
36. https://github.com/Unbabel/COMET
37. https://okapiframework.org/wiki/index.php/CheckMate
38. https://www.w3.org/International/questions/qa-html-language-declarations
39. https://unicode-org.github.io/cldr/ldml/tr35.html

Не открылись или не годятся, поэтому в текст не пошли:

- Lokalise glossary (404);
- gala-global TMX 1.4b (404);
- lingohub (404);
- Lokalise qa-checks (перенаправляет на страницу не по теме).

---

## ВЫБРОШЕНО ФИЛЬТРОМ (Р394)

- Память переводов, словарь терминов, выгрузка TMX и COMET-QE как новое → Р968, Р1005 (уже сделаны; оставлены только расширения 2.3 и 2.4).
- Проверка языка заголовка, title и description → Р1032 (мера 6, сделана; новое только «весь текст» и «строки оформления»).
- Платные DeepL, Crowdin, Lokalise, Percy и Chromatic как инструмент → Р885, Р956 (взят только порядок работы).
- «Готово» по снимку 390 → Р1026 (не трогаю, машина только сужает ручной снимок).
- Проверки 390 после выкладки на iskusstvo → Р1027 (решено; предлагаю только расширить на все музеи).
- Флаги только у переведённых языков → Р1020, Р10 (решено).
