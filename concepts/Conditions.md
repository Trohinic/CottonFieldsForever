# Условия

Читают `GameState` и текущий `context`, возвращают логический результат и ничего не изменяют. Поле `type` определяет условие; остальные поля перечислены в таблице. Массив условий верхнего уровня трактуется как `cond_all`.

`state` передаётся отдельным аргументом. Необязательный `context` содержит `source`, текущие `job`, `status`, `building`, `event`, `option` и `turn_scope` месячного расчёта. Дата вычисляется из `GameState.turn`; один ход соответствует одному месяцу. По OneTurn.md во время содержания, месячных эффектов, производства и истечения статусов сохраняется старая дата; turn увеличивается после них. Условия случайного события и рендера проверяются уже на новой дате. На ходу игрока проверки используют актуальное состояние.

`tag` отбирает сущности по одному тегу; `all` соответствует любой сущности. Для `defined` экземпляров теги берутся из определения, для `dynamic` — из самого объекта. Флаги проверяются по наличию строки в массиве `GameState.flags`.

Типы полей: `number` — число, `integer` — целое, `string` — строка, `condition` — вложенное условие с собственным `type`, `condition[]` — массив условий. Контракты согласованы с GameConcept.md; неизвестные type и некорректные поля вызывают ошибку.

| type | Что проверяет | Поля |
| --- | --- | --- |
| `cond_any` | Выполняется хотя бы одно вложенное условие; пустой список даёт `false`. | `conditions: condition[]` |
| `cond_all` | Выполняются все вложенные условия; пустой список даёт `true`. | `conditions: condition[]` |
| `cond_not` | Вложенное условие не выполняется. | `condition: condition` |
| `cond_moneyAtLeast` | Деньги в центах больше либо равны `amount`. | `amount: number` |
| `cond_moneyBelow` | Деньги в центах строго меньше `amount`. | `amount: number` |
| `cond_slavesAtLeast` | Количество рабов больше либо равно `amount`. | `amount: number` |
| `cond_slavesBelow` | Количество рабов строго меньше `amount`. | `amount: number` |
| `cond_stressAtLeast` | Стресс рабов больше либо равен `amount`. | `amount: number` |
| `cond_stressBelow` | Стресс рабов строго меньше `amount`. | `amount: number` |
| `cond_graceAtLeast` | Благодать больше либо равна `amount`. | `amount: number` |
| `cond_graceBelow` | Благодать строго меньше `amount`. | `amount: number` |
| `cond_yearIs` | Текущий год равен `year`. | `year: integer` |
| `cond_yearAtLeast` | Текущий год больше либо равен `year`. | `year: integer` |
| `cond_yearBelow` | Текущий год строго меньше `year`. | `year: integer` |
| `cond_seasonIs` | Текущий сезон совпадает с указанным. | `season: string` (`Winter`, `Spring`, `Summer`, `Autumn`) |
| `cond_monthIs` | Текущий месяц совпадает с указанным английским названием. | `month: string` (`January`–`December`) |
| `cond_hasBuilding` | В `buildings` есть хотя бы одна построенная постройка с указанным тегом. | `tag: string` |
| `cond_hasBuildingsAtLeast` | Суммарное количество построенных зданий с указанным тегом больше либо равно `amount`; отсутствие зданий считается нулём. | `tag: string`, `amount: number` |
| `cond_hasFlag` | Указанный флаг присутствует в `GameState.flags`; отсутствующий флаг даёт `false`. | `flag: string` |
| `cond_hasStatus` | В `active_statuses` есть активный статус с указанным тегом. | `tag: string` |
| `cond_hasJob` | В `jobs` есть хотя бы одна работа с указанным тегом независимо от числа назначенных рабов. | `tag: string` |
| `cond_jobHasSlavesAtLeast` | Сумма `assigned_slaves` у работ с указанным тегом больше либо равна `amount`. | `tag: string`, `amount: number` |
| `cond_dataIs` | В `GameState.data` есть указанный ключ и его значение совпадает с `value`. | `key: string`, `value: любое JSON-значение` |
| `cond_dataAtLeast` | В `GameState.data` есть указанный ключ и его значение больше либо равно `value`; невозможность сравнения — ошибка. | `key: string`, `value: number` |
| `cond_dataBelow` | В `GameState.data` есть указанный ключ и его значение строго меньше `value`; невозможность сравнения — ошибка. | `key: string`, `value: number` |
| `cond_eventOptionIs` | В `event_history` есть запись события с указанным ID и выбранным `option_id`. | `event_id: string`, `option_id: string` |
| `cond_eventOccurred` | В `event_history` есть хотя бы одно произошедшее событие с указанным ID или тегом. | `event_id: string` либо `tag: string` |
| `cond_eventOccurredAtLeastAgo` | Самое недавнее завершённое событие с указанным ID или тегом произошло не менее `turns` ходов назад; отсутствие записей даёт `false`. | `event_id: string` либо `tag: string`; `turns: integer` |

Для выбора события передаётся ровно один из `event_id` и `tag`. В истории ID берётся из `event_id` записи или из `event.id` динамического события; теги — из определения события или из сохранённого объекта `event`.

Сезоны: `Winter` — декабрь–февраль, `Spring` — март–май, `Summer` — июнь–август, `Autumn` — сентябрь–ноябрь.
