# Условия

## Назначение и структура

Условия читают состояние и необязательный контекст, возвращают boolean, ничего не изменяют и не используют случайность. Поле `type` определяет проверку. Массив условий означает неявный `cond_all`.

`state` передаётся отдельным аргументом. Общие правила сущностей и тегов — в [Entities.md](Entities.md).

## Контекст

| Поле `context` | Назначение |
| --- | --- |
| `source` | Источник текущей операции |
| `job` / `building` / `status` | Текущая сущность соответствующего вида, если применимо |
| `event` / `option` | Текущее событие и вариант ответа, если применимо |
| `turn_scope` | Временный снимок месяца по [OneTurn.md](OneTurn.md#снимок-месяца) |

Поля необязательны и передаются по смыслу вызова. Контекст не является частью сохраняемого состояния. До смены даты проверки используют текущий рассчитываемый месяц; случайный отбор после смены даты использует новую дату. На ходу игрока проверяется актуальное состояние.

## Типы

`number` — число, `integer` — целое, `string` — строка, `condition` — вложенное условие, `condition[]` — массив условий.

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

## История и календарь

В проверках события по ID либо тегу передаётся ровно одно из `event_id` и `tag`. Форматы истории, получение ID и тегов описаны в [Events.md](Events.md#история-и-ограничения).

`cond_eventOccurredAtLeastAgo` выбирает самое недавнее завершённое совпадение, а не любое достаточно старое. При отсутствии совпадений возвращается `false`; в остальных случаях сравнивается `turn − history.turn` с `turns`.

`cond_eventOptionIs` ищет завершённую запись с обоими указанными ID. Добавленное, но ещё не завершённое событие условия истории не удовлетворяет.

Сезоны: `Winter` — декабрь–февраль, `Spring` — март–май, `Summer` — июнь–август, `Autumn` — сентябрь–ноябрь. Названия месяцев — английские, от `January` до `December`. Дата вычисляется по [GameState.md](GameState.md).

## Пример

```js
const ConditionsExample = [
    { type: "cond_moneyAtLeast", amount: 100 },
    {
        type: "cond_not",
        condition: { type: "cond_hasFlag", flag: "inspection_forbidden" }
    }
]
```

Оба условия должны выполняться. Пустой список `all` истинен, пустой `any` ложен. `cond_not` принимает ровно одно вложенное условие.

## Ошибки

Неизвестный `type`, неверные поля или невозможность числового сравнения вызывают ошибку по [Architecture.md](Architecture.md#ошибки-выполнения). Отсутствие флага или отсутствующий ключ данных не являются ошибкой: соответствующая проверка даёт `false`, если контракт типа не требует иного.
