# Условия
Проверяют context на соответствие входным данным.

Context описывает не только глобальное состояние игры, но и объект, относительно которого сейчас выполняется расчёт.
```js
{
    game_state: GameState,
    job: %job_gamestate_id,
    status: %status_gamestate_id,
    building: %status_gamestate_id
}
```

В графе «Формат» указаны параметры условия без поля `type`, значение которого совпадает с `name`. `%condition` — вложенный объект условия с собственным `type` и параметрами; `%number` — число, `%string` — строка.

`monthIs` принимает английское название месяца с большой буквы (`January`–`December`); числовой месяц из `game_state.date.month` (1–12) при проверке нужно преобразовать в название. Сезон определяется по месяцу: `Winter` — декабрь–февраль, `Spring` — март–май, `Summer` — июнь–август, `Autumn` — сентябрь–ноябрь.

|name|Описание|Формат|
|-|-|-|
|any|Выполняется хотя бы одно из вложенных условий; пустой список даёт false|`conditions: [%condition, ...]`|
|all|Выполняются все вложенные условия; пустой список даёт true|`conditions: [%condition, ...]`|
|not|Вложенное условие не выполняется|`condition: %condition`|
|moneyAtLeast|Количество денег в центах больше либо равно указанному числу|`amount: %number`|
|moneyBelow|Количество денег в центах строго меньше указанного числа|`amount: %number`|
|slavesAtLeast|Количество рабов больше либо равно указанному числу|`amount: %number`|
|slavesBelow|Количество рабов строго меньше указанного числа|`amount: %number`|
|stressAtLeast|Стресс рабов больше либо равен указанному числу|`amount: %number`|
|stressBelow|Стресс рабов строго меньше указанного числа|`amount: %number`|
|yearIs|Текущий год равен указанному|`amount: %number`|
|yearAtLeast|Текущий год больше либо равен указанному|`amount: %number`|
|yearBelow|Текущий год строго меньше указанного|`amount: %number`|
|graceAtLeast|Благодать больше либо равна указанному числу|`amount: %number`|
|graceBelow|Благодать строго меньше указанного числа|`amount: %number`|
|seasonIs|Текущий сезон совпадает с указанным: Winter, Spring, Summer или Autumn|`season: %string`|
|monthIs|Текущий месяц совпадает с указанным английским названием|`month: %string`|
|hasBuilding|Есть хотя бы одно построенное здание указанного типа|`building: %string`|
|buildingAmountAtLeast|Количество построенных зданий указанного типа больше либо равно заданному числу; отсутствие зданий считается нулём|`building: %string, amount: %number`|
|hasFlag|Флаг с указанным идентификатором имеет значение true; отсутствующий флаг даёт false|`flag: %string`|
|hasStatus|В active_statuses есть активный статус указанного типа|`status: %string`|
|eventStageIs|Текущая стадия указанного события в event_history совпадает с заданной; отсутствие стадии даёт false|`event: %string, stage: %string`|
|jobExists|В jobs существует хотя бы один экземпляр работы указанного типа, независимо от числа назначенных рабов|`job: %string`|
|eventOccurred|Указанное событие происходило хотя бы один раз согласно event_history|`event: %string`|
|monthsSinceEventAtLeast|С последнего возникновения указанного события прошло не меньше заданного количества месяцев; если событие ещё не происходило, даёт false|`event: %string, months: %number`|
