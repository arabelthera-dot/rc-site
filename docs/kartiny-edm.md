# Карточка картины (Р968 п.2)

Одна запись на произведение: `src/data/kartiny/<музей>/<id>.json`. Схема и загрузчик — `src/lib/kartiny.mjs`.
Поля выровнены с Europeana EDM: https://pro.europeana.eu/page/edm-documentation

## Было

Данные одной картины Музея русского искусства (январь) записаны в нескольких местах сразу:

- календарь `src/data/kalendar/iskusstvo-v2.json` — title, attribution («автор, годы, музей»), nomer, proof, istochnik_url;
- день `src/content/days/iskusstvo/ММ-ДД.json` — title «Название — Автор», year, source;
- таблица `data/tablicy/iskusstvo/calendar-january.md` — название, автор, годы;
- карточка дня `src/content/dni-shablon/iskusstvo/ММ-ДД.yaml` — подпись обложки, хранитель, номер, права;
- разбор подписи заново в JSON-LD (`kartinaLd`) и в подписи скачивания (`skachat`).

Ручная сверка (`node scripts/kartiny-sverka.mjs`) на 01.12.2026: 31 карточка, 305 повторов тех же полей вне карточки,
14 расхождений.

## Стало

| Поле карточки | EDM | Что это |
|---|---|---|
| avtor | dc:creator | автор |
| nazvanie | dc:title | название |
| polnoe_nazvanie, drugie_nazvaniya | dcterms:alternative | полное и другие названия |
| gody | dcterms:created | годы |
| tehnika | dcterms:medium | техника |
| razmer | dcterms:extent | размер |
| hranitel | edm:dataProvider | музей, где подлинник |
| chast | dcterms:isPartOf | ансамбль внутри собрания |
| nomer | dc:identifier | инвентарный номер |
| istochnik | edm:isShownAt (ore:Aggregation) | страница у хранителя или в базе |
| prava.edm_rights | edm:rights | только адреса из списка Europeana |
| snimki.oblozhka / snimki.zum | edm:hasView / edm:isShownBy (edm:WebResource) | снимки |
| otkuda | — | откуда взято каждое поле: файл и поле |

Запись EDM целиком даёт `kakEdm(карточка)`. Чего нет в источнике, того нет и в карточке: технику, размер и номер
никто не досочиняет (техника и размер есть у 3 из 31, номер — у 28 из 31).

## Как день берёт карточку

- Карточка дня (yaml) пишет `kartina: <id>` у обложки или кадра. Загрузчик (`zapolnitIzKartochek`, вызов — `proveritKartochku`
  в `den-obshchee.mjs`) дописывает **только недостающие** поля: снимок, права, номер, подпись, хранителя, ссылку на подлинник.
- Своё поле карточки дня главнее карточки картины. Если у дня своя `podpis`, хранитель, место и годы подписи не дописываются:
  страница остаётся утверждённой (так у 01-02 — «Третьяковская галерея»).
- День в формате `days/*.json` (01-03) получает атрибут `data-kartina` у статьи — связь без смены текста.
- JSON-LD страницы и подпись скачивания берут автора, название, годы, технику, музей и номер из карточки, а не из разбора подписи.
- Нет карточки с таким id — ошибка, сборка красная. Карточка не прошла схему — тоже.

## Сверка

`node scripts/kartiny-sverka.mjs [--muzei iskusstvo] [--json]` — ручной скрипт, в CI не входит (Р627). Только читает и печатает
повторы и расхождения. Расхождения не правятся молча: решает хозяин данных.
