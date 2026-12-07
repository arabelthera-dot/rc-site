# Второй круг: как музеи мира производят цифровой контент (r1036-muzei, 05.12.2026)

0 из 0 на живом сайте — задание исследовательское, страниц не делал.

**Как проверял.** Каждую ссылку ниже открыл сам (python urllib, код 200) и нашёл на странице приведённую цитату или цифру. Проверено 64 ссылки, отпала одна (smithsonianmag.com — 403, не поставлена). Сайты Met и dpo.si.edu режут роботов — для них взят снимок web.archive.org (снимок самой организации, не пересказ). Википедии и Викисклада нет. Доказательства «как у нас» — из rc-site, origin/main 3b15ba8ea (05.12). Каждый приём сверен grep-ом с `context/resheniya-sergeya.md` и `PREFERENCES.md` (фильтр Р394).

---

## Часть 1. Как это делают они

### 1. The Metropolitan Museum of Art (Нью-Йорк)

1. **Процесс.** Данные о предметах ведутся во внутренней базе, открытая выдача собирается из неё машиной: «generated from our internal database, we do not accept pull requests» — https://github.com/metmuseum/openaccess
2. **Роли.** В открытом доступе работают кураторы, реставраторы, фотографы, каталогизаторы и технологи; за год сделали 21 000 новых снимков — https://mw17.mwconf.org/glami/met-open-access/index.html
3. **Шаблон.** У каждого предмета одинаковый набор обязательных полей («tombstone»): автор, дата, материал, размер, номер. Там же. В API у записи есть машинный флаг прав `isPublicDomain` и дата изменения `metadataDate` («Returns any objects with updated data after this date») — https://metmuseum.github.io/
4. **Проверка качества.** Ошибки от людей принимаются письмом и передаются «to the appropriate department for review» — https://github.com/metmuseum/openaccess
5. **Права.** Изображения общественного достояния — под CC0, правила использования вынесены на отдельную страницу — https://web.archive.org/web/2024/https://www.metmuseum.org/policies/image-resources ; 492 000 изображений в открытом доступе — https://web.archive.org/web/2025/https://www.metmuseum.org/hubs/open-access
6. **Расписание.** Наборы данных обновляются «on a regular basis» — https://raw.githubusercontent.com/metmuseum/openaccess/master/README.md ; по журналу коммитов это каждый понедельник — https://api.github.com/repos/metmuseum/openaccess/commits?per_page=12 (вывод из дат, не цитата). Выгрузку подхватывают внешние площадки — https://web.archive.org/web/2024/https://www.metmuseum.org/perspectives/six-months-of-open-access-plus-google-bigquery
7. **Переводы.** В открытых материалах Met о переводах ничего не нашёл.

### 2. Rijksmuseum (Амстердам)

1. **Процесс.** Своя инфраструктура связывает системы данных музея в одну выдачу — https://www.rijksmuseum.nl/en/press/press-releases/rijksmuseum-launches-collection-online ; данными занимается отдел Research Services, сами они пишут, что это «work in progress» — https://data.rijksmuseum.nl/
2. **Шаблоны данных.** Открытые стандарты, не свои: EDM и Linked Art — https://data.rijksmuseum.nl/ ; поиск по Linked Art — https://data.rijksmuseum.nl/docs/search ; полные выгрузки в CIDOC-CRM, Schema.org, n-triples — https://data.rijksmuseum.nl/docs/data-dumps ; лицензия CC0 — https://data.rijksmuseum.nl/policy/
3. **Роли и ритм.** Rijksstudio делали спринтами по 1–4 недели по правилу «publish, then assess» — https://mw2013.museumsandtheweb.com/paper/rijksstudio-make-your-own-masterpiece/
4. **Проверка качества.** Снимки выдаются от 2500×2500 точек (там же). Права у каждого предмета — отдельная вкладка; открыто 150 000 снимков — https://pro.europeana.eu/files/Europeana_Professional/Publications/Democratising%20the%20Rijksmuseum.pdf . В съёмке «Ночного дозора» (8439 кадров) цвет и резкость каждого кадра проверяла нейросеть — https://www.rijksmuseum.nl/en/press/press-releases/rijksmuseum-publishes-717-gigapixel-photograph-of-the-night-watch
5. **Переводы.** Сайт только на нидерландском и английском — https://www.rijksmuseum.nl/en/rijksstudio

### 3. Smithsonian Institution (Вашингтон)

1. **Процесс.** Записи всех подразделений сходятся в общее хранилище EDAN. Принимается только запись, прошедшая проверку по схеме: «successfully validated content is allowed into the repository» — https://edan.si.edu/openaccess/docs/ . Главная часть записи («meat of the record») отделена от служебной, у файла есть SHA1-хеш — https://edan.si.edu/openaccess/docs/more.html . Доступ к API — по ключу api.data.gov — https://edan.si.edu/openaccess/apidocs/api_data.js
2. **Роли.** Оцифровкой занимается отдельная служба DPO: роботы и конвейер — https://web.archive.org/web/2024/https://dpo.si.edu/blog/dpo-what-we-do . Конвейер массовой съёмки состоит из четырёх шагов — https://web.archive.org/web/2024/https://dpo.si.edu/blog/mass-digitization-smithsonian-workflow-part-1
3. **Проверка качества.** «Quality control analysis is automatically run against Golden Thread» — машина проверяет каждый кадр по эталонной мишени; на каждый день производства заводится своя папка — https://web.archive.org/web/2024/https://dpo.si.edu/blog/mass-digitization-smithsonian-workflow-part-2
4. **Расписание.** Выгрузка «pushed weekly»; 25.02.2020 открыли 2,8 млн записей CC0 — https://registry.opendata.aws/smithsonian-open-access/ . Набор разложен по каталогам подразделения-владельца, файлы — по хешу. С GitHub ушли, репозиторий в архиве с мая 2026 — https://github.com/Smithsonian/OpenAccess
5. **Как к этому шли.** План открытых коллекций 2016 года — https://siarchives.si.edu/sites/default/files/pdfs/2016_03_10_OpenCollections_Public.pdf
6. **Переводы.** В открытых материалах ничего не нашёл.

### 4. Google Arts & Culture

1. **Процесс.** Партнёры попадают на платформу только по приглашению, за права отвечает партнёр — https://support.google.com/culturalinstitute/partners/answer/6002688?hl=en . Загружают кураторы партнёра, Google может снять материал — https://support.google.com/culturalinstitute/partners/answer/6190689?hl=en
2. **По умолчанию закрыто.** «By default uploaded items are not publicly visible» — https://support.google.com/culturalinstitute/partners/answer/6143953?hl=en ; порядок загрузки — https://support.google.com/culturalinstitute/partners/answer/6078230?hl=en . Даже опубликованный предмет «does not guarantee … eligible for display» — https://support.google.com/culturalinstitute/partners/answer/7672630?hl=en
3. **Шаблоны.** В редакторе сюжетов готовые шаблоны и не больше 280 знаков на слайд — https://support.google.com/culturalinstitute/partners/answer/10460872?hl=en
4. **ИИ.** Черновик текста пишет Gemini («Help me Write») — https://support.google.com/culturalinstitute/partners/answer/15204643?hl=en ; ИИ-метаданные показываются сразу, партнёр может их откатить — https://support.google.com/culturalinstitute/partners/topic/16731780?hl=en
5. **Переводы.** Перевод уходит в публикацию только с галочкой «Translation approved (ready to publish)» — https://support.google.com/culturalinstitute/partners/answer/6098099?hl=en . Если перевода нет, показывается основной язык — https://support.google.com/culturalinstitute/partners/answer/6098109?hl=en . При массовой загрузке у каждого поля указан язык (колонки поле/lang) — https://support.google.com/culturalinstitute/partners/answer/6144103?hl=en
6. **Съёмка и расписание.** Гигапиксельные снимки делает роботизированная Art Camera — https://blog.google/topics/arts-culture/art-camera-cultural-institute/ ; расширение для браузера меняет картину каждый день («artwork is refreshed every day») — https://chromewebstore.google.com/detail/google-arts-culture/akimgimeeoiognljlfchpbkpfbmeapkh?hl=en

### 5. Государственный Русский музей

1. **Процесс и роли.** Портал «Виртуальный Русский музей»: страницы своих центров заполняют сами участники проекта — https://rusmuseumvrm.ru/about_project/index.php . Открыто 257 филиалов, работают 165, у каждого центра есть стандартное оснащение — https://rusmuseumvrm.ru/virtual_offices/index.php . Сеть центров — https://rusmuseum.ru/pages/cultural-exhibition-centres/
2. **Выпуск.** Медиатека пополняется каждый год — https://rusmuseumvrm.ru/virtual_offices/media/index.php ; в коллекции на портале 18 000+ произведений — https://rusmuseumvrm.ru/collections/index.php ; виртуальные туры делает Центр искусств и технологий («Контент — Центр искусств и технологий») — https://rusmuseumvrm.ru/online_resources/virtual_tours/index.php . Площадка для профессионалов — https://rusmuseumpro.ru/
3. **Судьба старого.** Прежний портал не чинили, а закрыли: «закрыт для публикаций с 01.04.2016» — http://virtualrm.spb.ru/
4. **Переводы, проверка качества.** В открытых материалах описания нет.

### 6. Государственный Эрмитаж

1. **Процесс и проверка.** Публикацию в Госкаталоге предваряет «кропотливая проверка данных», а в Госкаталог предмет без изображения не принимают — https://www.hermitagemuseum.org/news/news_34_24?lng=ru
2. **Надёжность.** Цифровая коллекция служит виртуальной «резервной копией» музея — https://www.hermitagemuseum.org/news/news_339_24?lng=ru
3. **Шаблоны и регулярные рубрики.** Рубрика «Эрмитаж под увеличительным стеклом» — https://www.hermitagemuseum.org/explore/infocus ; в разделе «Живопись» 8381 произведение — https://www.hermitagemuseum.org/explore/artworks ; панорамы — https://www.hermitagemuseum.org/panorama?lng=ru
4. **Объём работ за год.** 3D-съёмка и виртуальные коллекции описаны в отчёте — https://www.hermitagemuseum.org/uploads/files/otchet2022.pdf
5. **Переводы.** Язык выбирается параметром `lng` в адресе (видно в ссылках выше). Как устроен перевод, они не описывают.

### 7. Белорусские музеи

1. **Национальный художественный музей Республики Беларусь.** Коллекция онлайн — https://artmuseum.by/ru/collection . Виртуальный тур и научные отделы — https://artmuseum.by/ru/about . Виртуальные выставки на нескольких языках — https://artmuseum.by/ru/exhibitions
2. **Национальный исторический музей Республики Беларусь.** Около 500 тыс. предметов — https://histmuseum.by/muzejnoe-sobranie/ . Регулярная рубрика «Музейные сокровища» — https://histmuseum.by/category/museum/collections/treasures/ . Виртуальные туры — https://histmuseum.by/virtualnye-tury/ . Сайт на русском, белорусском и китайском — https://histmuseum.by/
3. **Общий портал museum.by.** Право редактировать страницы передано самим музеям; на портале 252 музея, свои сайты есть у 129 — https://museum.by/node/2 . Районные музеи ведут регулярную рубрику «экспонат месяца» — https://museum.by/search/node?keys=%D1%8D%D0%BA%D1%81%D0%BF%D0%BE%D0%BD%D0%B0%D1%82%20%D0%BC%D0%B5%D1%81%D1%8F%D1%86%D0%B0 ; раздел для школьников — https://museum.by/muzeyschiku

**Что общего у всех семи.**
1. Данные хранятся в одной базе, сайт и выгрузки собираются из неё машиной. У нас то же самое: ядро данных, Р «ЯДРО ДАННЫХ — ОДНА ЗАПИСЬ».
2. Большие (Met, Rijks, Smithsonian) регулярно, раз в неделю, отдают данные наружу под свободной лицензией.
3. Качество снимков проверяет машина (Smithsonian, Rijks).
4. Перевод не публикуется, пока не подтверждён (GA&C).

---

## Часть 2. Что нам взять (5 приёмов после фильтра)

### 1. Открытая еженедельная выгрузка данных дней

1. **Практика.** Раз в неделю машина выкладывает всю коллекцию одним файлом под свободной лицензией. Ссылки на правку не принимают — ошибки идут через свою базу.
2. **Кто так делает.**
   - Met, каждый понедельник на GitHub: https://github.com/metmuseum/openaccess ; https://api.github.com/repos/metmuseum/openaccess/commits?per_page=12
   - Smithsonian, «pushed weekly»: https://registry.opendata.aws/smithsonian-open-access/
   - Rijksmuseum, полные выгрузки: https://data.rijksmuseum.nl/docs/data-dumps
3. **Как у нас.**
   - Дни лежат в `src/content/days/<музей>/ММ-ДД.json` (у iskusstvo 365 файлов), схема — `src/content.config.ts`.
   - Наружу ничего не отдаётся: в `public/` из открытых таблиц есть только `karta-muzeev/museum-map.csv`.
   - Тексты по Р35 уже под CC BY 4.0, то есть юридически отдавать можно.
   - **Сверка:** расходится.
4. **Что взять.**
   - Шаг в `deploy.yml`, раз в неделю: собрать `public/data/<музей>.json` и `.csv` из коллекции `days` — дата, заголовок, текст, источники, права.
   - Лицензия CC BY 4.0 — по Р35, не CC0.
   - Отдельный файл `dannye-izmeneny.json`, по образцу `metadataDate` у Met.
   - Объём: один скрипт ~80 строк и шаг в существующем прогоне. Новых сервисов не нужно.
5. **Чем грозит до 1 апреля.** Школы, учителя и внешние площадки (по образцу BigQuery у Met) не смогут взять наши дни машиной. Цитировать будут через копирование страниц, без ссылки на источник и права.

### 2. Перевод выходит только с отметкой «годно», иначе показывается русский

1. **Практика.** У каждого перевода есть флаг «утверждён». Без флага страница на этом языке показывает основной язык, а не сырой текст.
2. **Кто так делает.**
   - Google Arts & Culture, галочка «Translation approved (ready to publish)»: https://support.google.com/culturalinstitute/partners/answer/6098099?hl=en
   - Показ основного языка, когда перевода нет: https://support.google.com/culturalinstitute/partners/answer/6098109?hl=en
3. **Как у нас.**
   - `.github/workflows/perevod.yml`, шаг `obratno`, `continue-on-error: true`: «Только подсказка: ошибка шага не красит прогон и не мешает заявке перевода». Подозрительные строки уходят только в сводку прогона, заявка `avto/perevod` сливается сама.
   - Р1020 — флаги только там, где перевод есть. Но «есть» пока значит «файл лежит», а не «прошёл обратный перевод».
   - **Сверка:** расходится.
4. **Что взять.**
   - Утверждает машина, не человек, — Р603 соблюдён.
   - `scripts/perevod-obratno.py` и `scripts/ocenka-qe.py` (COMET-QE) пишут в `src/data/perevod/<код>/<музей>-<ММ-ДД>.json` поле `godno: true/false` для каждой строки.
   - Сборка берёт строку с `godno: false` по-русски. Флаг языка (Р1020) показывается, только когда годен весь день.
   - Объём: ~40 строк в двух скриптах и одно условие в шаблоне страницы.
   - По Р627 это новая проверка — нужно «да» Сергея.
5. **Чем грозит до 1 апреля.** На 40 языках будет выкладываться всё подряд. Ошибку NLLB в имени или дате на арабском или китайском никто не прочитает, и она провисит до следующего прогона. Подозрительные строки сейчас уже находятся, но всё равно публикуются.

### 3. Машинная проверка снимка: размер, резкость, цвет

1. **Практика.** Каждый кадр перед выпуском проверяет машина: не меньше заданного размера, резкий, цвет совпадает с эталоном. Плохой кадр не проходит.
2. **Кто так делает.**
   - Smithsonian DPO, «Quality control analysis is automatically run against Golden Thread»: https://web.archive.org/web/2024/https://dpo.si.edu/blog/mass-digitization-smithsonian-workflow-part-2
   - Rijksmuseum, снимки от 2500×2500: https://mw2013.museumsandtheweb.com/paper/rijksstudio-make-your-own-masterpiece/
   - Rijksmuseum, нейросеть проверяла цвет и резкость 8439 кадров: https://www.rijksmuseum.nl/en/press/press-releases/rijksmuseum-publishes-717-gigapixel-photograph-of-the-night-watch
3. **Как у нас.**
   - Кадры берёт `scripts/kadr.py` из фондов: shm_catalog, goskatalog, rusmuseum, tretyakov, ar_culture, pastvu.
   - Есть поиск одинаковых картинок `scripts/odinakovye-kartinki.py` и сверка `scripts/kartiny-sverka.mjs`.
   - Порога размера или резкости нет ни в одном из них (grep по width/px/разрешен — пусто).
   - В `rights.json` лупы есть поле `size`, но его никто не проверяет.
   - **Сверка:** расходится.
4. **Что взять.**
   - В `kadr.py`: не брать кадр меньше 1200 px по длинной стороне. Для лупы (Р178, Р450) порог 2500 px — по Rijks.
   - Резкость считать дисперсией лапласиана (Pillow/OpenCV, 10 строк). Кадр ниже порога помечать «искать другой фонд».
   - Объём: ~50 строк. Работает при подборе кадра, сторожем не является.
   - По Р627 нужно «да».
5. **Чем грозит до 1 апреля.** Лупа решена для всех страниц (Р178), но на мелком или мыльном кадре увеличивать нечего. Брак увидит зритель, а машина его не заметила.

### 4. Машиночитаемый флаг прав у каждого кадра

1. **Практика.** У предмета не текст про права, а поле «общественное достояние: да/нет». Сайт, выгрузка и внешние площадки решают по нему машиной.
2. **Кто так делает.**
   - Met, поле `isPublicDomain` в API: https://metmuseum.github.io/
   - Rijksmuseum, права — отдельная вкладка у каждого предмета: https://pro.europeana.eu/files/Europeana_Professional/Publications/Democratising%20the%20Rijksmuseum.pdf ; https://data.rijksmuseum.nl/policy/
3. **Как у нас.**
   - В карточке (`src/content/dni-shablon/izobreteniya/01-01.yaml`) `license` — свободный текст «ст. 1274 ГК РФ».
   - Рядом `prava {god_smerti_avtora, sdelano_mashinoj, otkuda, baza, avtor, god_sozdaniya, anonim}` — исходные данные есть, итога нет.
   - В `rights.json` лупы — тоже текстовое поле `license`.
   - `scripts/kartina-dnya.py` уже считает права по году смерти автора, но результат никуда не пишет.
   - **Сверка:** частично совпадает.
4. **Что взять.**
   - Одно вычисляемое поле `obshchestvennoe_dostoyanie: true/false/neizvestno` в схеме `days` (`src/content.config.ts`). Считает его машина из `prava` (год смерти + 70 лет, ГК РФ ст. 1281).
   - Сборка без `true` или без основания в `license` кадр не выпускает. Выгрузка из приёма 1 отдаёт флаг наружу.
   - Объём: поле в схеме и ~30 строк функции. Данные уже есть.
5. **Чем грозит до 1 апреля.** Права проверяет человек, читая текст. На 365 днях × 3+ музеях это ручная заплатка, а спорный кадр уйдёт на живой сайт и на 40 языков сразу.

### 5. Канал «нашли ошибку» с разводкой по хозяину

1. **Практика.** Читатель сообщает об ошибке в предмете, сообщение автоматически уходит в отдел, который ведёт этот предмет. Правки напрямую не принимаются.
2. **Кто так делает.**
   - Met: «we do not accept pull requests» и «forward to the appropriate department for review» — https://github.com/metmuseum/openaccess
3. **Как у нас.**
   - Проверка людьми закрытая: `src/components/Proverka.astro`.
   - Публичного входа для читателя нет.
   - Решений Сергея по «нашли ошибку» grep не нашёл.
   - **Сверка:** расходится.
4. **Что взять.**
   - Ссылка «Нашли ошибку?» внизу страницы дня. Она открывает готовую карточку GitHub (issue form, `.github/ISSUE_TEMPLATE/oshibka.yml`) с подставленными музеем, датой и адресом.
   - Метку `muzei:<музей>` ставит шаблон. Хозяина зоны находит обычный порядок карточек.
   - Объём: один yaml-шаблон и одна строка в макете. Без своего сервера: «один канал — карточки GitHub».
5. **Чем грозит до 1 апреля.** Ошибку в дате или имени заметит учитель или родитель, но сообщить не сможет. Она останется на всех языках, до которых дошёл перевод.

---

## ВЫБРОШЕНО ФИЛЬТРОМ

- Лупа и IIIF-увеличение (Rijks, GA&C Art Camera) → Р178, Р450 — решено и сделано.
- Цифровая «резервная копия» (Эрмитаж) → Р6 (зеркало), Р75 (узел в России) — сделано.
- Выход по расписанию, «не публично по умолчанию», «картина каждый день» (GA&C) → Р686 п.7 — `RC_PO_DATE`, `src/lib/vyhod.mjs`, сделано.
- Лимит 280 знаков на слайд (GA&C) → Р101 («короткий факт, а дальше подробнее»), Р437, Р452 — решено.
- Запись принимается только после проверки по схеме (Smithsonian EDAN) → «ЯДРО ДАННЫХ — ОДНА ЗАПИСЬ» — уже есть, `src/content.config.ts`.
- Переводить только изменённое (Met `metadataDate`) → отпечатки в `perevod.yml` — сделано.
- Память переводов и глоссарий → Р1001–Р1021 (память перевода по дню #2124) — в работе у соседнего помощника r1036.
- ИИ-тексты с ручным откатом (GA&C Gemini) → Р603 — перевод только машиной; ручной откат — заплатка.
- Публиковать, потом оценивать (Rijksstudio) → «Главное правило согласования» — уже так.
- Разметка schema.org (Rijks) → `scripts/proverka-visualartwork.mjs` — сделано.
- Заполнение страниц самими участниками (Русский музей, museum.by) → «Разделение зон между агентами» — к нам не подходит.
- Закрыть старый портал, а не чинить (Русский музей) → «СТАРЫЕ САМОДЕЛКИ НЕ ЧИНЯТСЯ» — уже правило.
- Сверка с Госкаталогом (Эрмитаж) → Р92 (снято словом Сергея, Р827) и `goskatalog` в `scripts/kadr.py`.
- Отдельная вкладка «смягчённого» происхождения или «по версии» → Р621 — не приносить.
- Лицензия CC0 на наши тексты (Met, Rijks, Smithsonian) → Р35 — у нас CC BY 4.0, в приёме 1 так и оставлено.

## РЕЦЕПТ

- museum-source-access | metmuseum.org и dpo.si.edu отдают 403/429 на urllib — брать снимок `https://web.archive.org/web/2024/<адрес>`, цитата находится; smithsonianmag.com — 403 и через снимок не пробовал, не ставить
- museum-source-access | rf-proxy не резолвится; rusmuseumvrm.ru, hermitagemuseum.org, artmuseum.by, histmuseum.by, museum.by открываются напрямую; кириллицу в адресе — через `urllib.parse.quote`
