# Условия

Условие проверяет факты и возвращает `boolean`. Оно не меняет состояние и не расходует случайность. `type` выбирает проверку.

`Conditions.isMet(state, condition, context?)` проверяет одно условие. `Conditions.areAllMet` принимает массив как логическое И. Условия читают именно переданный `state`; служебные поля описаны в [Контексте](../Context.md).

## Сочетания

| Тип | Проверка | Поля |
| --- | --- | --- |
| `cond_any` | Выполняется хотя бы одно вложенное условие; пустой список даёт `false`. | `conditions: condition[]` |
| `cond_all` | Выполняются все вложенные условия; пустой список даёт `true`. | `conditions: condition[]` |
| `cond_not` | Вложенное условие не выполняется. | `condition: condition` |

```js
[
    { type: "cond_moneyAtLeast", amount: 100 },
    { type: "cond_not", condition: { type: "cond_hasFlag", flag: "paid" } }
]
```

Оба условия должны выполняться. `cond_not` принимает ровно одно условие. При вычислении `all / any` используется короткое замыкание.

## Числа

| Тип | Проверка | Поля |
| --- | --- | --- |
| `cond_moneyAtLeast` | Деньги в центах больше либо равны `amount`. | `amount: number` |
| `cond_moneyBelow` | Деньги в центах строго меньше `amount`. | `amount: number` |
| `cond_slavesAtLeast` | Количество рабов больше либо равно `amount`. | `amount: number` |
| `cond_slavesBelow` | Количество рабов строго меньше `amount`. | `amount: number` |
| `cond_stressAtLeast` | Стресс рабов больше либо равен `amount`. | `amount: number` |
| `cond_stressBelow` | Стресс рабов строго меньше `amount`. | `amount: number` |
| `cond_graceAtLeast` | Благодать больше либо равна `amount`. | `amount: number` |
| `cond_graceBelow` | Благодать строго меньше `amount`. | `amount: number` |

`number` — конечное число, `integer` — целое.

## Календарь

| Тип | Проверка | Поля |
| --- | --- | --- |
| `cond_yearIs` | Текущий год равен `year`. | `year: integer` |
| `cond_yearAtLeast` | Текущий год больше либо равен `year`. | `year: integer` |
| `cond_yearBelow` | Текущий год строго меньше `year`. | `year: integer` |
| `cond_seasonIs` | Текущий сезон совпадает с указанным. | `season: string` (`Winter`, `Spring`, `Summer`, `Autumn`) |
| `cond_monthIs` | Текущий месяц совпадает с указанным английским названием. | `month: string` (`January`–`December`) |

`Winter` — декабрь–февраль, `Spring` — март–май, `Summer` — июнь–август, `Autumn` — сентябрь–ноябрь. Месяцы задаются английскими названиями `January`–`December`. Дата вычисляется из `turn` по [общему правилу](../GameState.md#вычисляемые-данные).

## Сущности и факты

| Тип | Проверка | Поля |
| --- | --- | --- |
| `cond_hasBuilding` | В `buildings` есть хотя бы одна построенная постройка с указанным тегом. | `tag: string` |
| `cond_hasBuildingsAtLeast` | Суммарное количество построенных зданий с указанным тегом больше либо равно `amount`; отсутствие зданий считается нулём. | `tag: string`, `amount: number` |
| `cond_hasFlag` | Указанный флаг присутствует в `GameState.flags`; отсутствующий флаг даёт `false`. | `flag: string` |
| `cond_hasStatus` | В `active_statuses` есть активный статус с указанным тегом. | `tag: string` |
| `cond_hasJob` | В `jobs` есть хотя бы одна работа с указанным тегом независимо от числа назначенных рабов. | `tag: string` |
| `cond_jobHasSlavesAtLeast` | Сумма `assigned_slaves` у работ с указанным тегом больше либо равна `amount`. | `tag: string`, `amount: number` |
| `cond_dataIs` | В `GameState.data` есть указанный ключ и его значение совпадает с `value`. | `key: string`, `value: любое JSON-значение` |
| `cond_dataAtLeast` | В `GameState.data` есть указанный ключ и его значение больше либо равно `value`; невозможность сравнения — ошибка. | `key: string`, `value: number` |
| `cond_dataBelow` | В `GameState.data` есть указанный ключ и его значение строго меньше `value`; невозможность сравнения — ошибка. | `key: string`, `value: number` |

`tag` также допускает AND-массив по [общему контракту](../Entities.md#теги). Нулевой срок статуса не удовлетворяет `cond_hasStatus`.

Отсутствие флага или ключа данных даёт `false`. `cond_dataIs` сравнивает JSON-значения; невозможность числового сравнения в `AtLeast / Below` — ошибка.

## История событий

| Тип | Проверка | Поля |
| --- | --- | --- |
| `cond_eventOptionIs` | В `event_history` есть запись события с указанным ID и выбранным `option_id`. | `definition_id: string`, `option_id: string` |
| `cond_eventOccurred` | В `event_history` есть хотя бы одно произошедшее событие с указанным ID или тегом. | `definition_id: string` либо `tag: string` |
| `cond_eventOccurredAtLeastAgo` | Самое недавнее завершённое событие с указанным ID или тегом произошло не менее `turns` ходов назад; отсутствие записей даёт `false`. | `definition_id: string` либо `tag: string`; `turns: integer` |

Для поиска события передаётся ровно одно из `definition_id` и `tag`. Используются только завершённые записи; добавление в очередь не считается произошедшим событием.

`cond_eventOccurredAtLeastAgo` берёт **самое недавнее** совпадение и сравнивает `turn − history.turn` с `turns`; отсутствие совпадений даёт `false`. Формат и теги истории — в [Событиях](Events.md#история-и-ограничения).

Неизвестный тип и неверные поля вызывают [техническую ошибку](../Errors.md).
