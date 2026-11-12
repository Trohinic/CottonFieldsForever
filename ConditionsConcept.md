# Условия
Проверяют context и GameData на соответствие входным данным.

Context описывает не только глобальное состояние игры, но и объект, относительно которого сейчас выполняется расчёт.
```js
{
    state: GameState,
    job: %job_from_gamestate_id,
    status: %status_from_gamestate_id,
    building: %status_from_gamestate_id
}
```

В графе «Формат» указаны параметры условия без поля `type`, значение которого совпадает с `name`. `%condition` — вложенный объект условия с собственным `type` и параметрами; `%number` — число, `%string` — строка.

`monthIs` принимает английское название месяца с большой буквы (`January`–`December`); числовой месяц из `game_state.date.month` (1–12) при проверке нужно преобразовать в название. Сезон определяется по месяцу: `Winter` — декабрь–февраль, `Spring` — март–май, `Summer` — июнь–август, `Autumn` — сентябрь–ноябрь.

|name|Описание|Формат|
|-|-|-|
|cond_any|Выполняется хотя бы одно из вложенных условий; пустой список даёт false|`conditions: [%condition, ...]`|
|cond_all|Выполняются все вложенные условия; пустой список даёт true|`conditions: [%condition, ...]`|
|cond_not|Вложенное условие не выполняется|`condition: %condition`|
|cond_moneyAtLeast|Количество денег в центах больше либо равно указанному числу|`amount: %number`|
|cond_moneyBelow|Количество денег в центах строго меньше указанного числа|`amount: %number`|
|cond_slavesAtLeast|Количество рабов больше либо равно указанному числу|`amount: %number`|
|cond_slavesBelow|Количество рабов строго меньше указанного числа|`amount: %number`|
|cond_stressAtLeast|Стресс рабов больше либо равен указанному числу|`amount: %number`|
|cond_stressBelow|Стресс рабов строго меньше указанного числа|`amount: %number`|
|cond_yearIs|Текущий год равен указанному|`amount: %number`|
|cond_yearAtLeast|Текущий год больше либо равен указанному|`amount: %number`|
|cond_yearBelow|Текущий год строго меньше указанного|`amount: %number`|
|cond_graceAtLeast|Благодать больше либо равна указанному числу|`amount: %number`|
|cond_graceBelow|Благодать строго меньше указанного числа|`amount: %number`|
|cond_seasonIs|Текущий сезон совпадает с указанным: Winter, Spring, Summer или Autumn|`season: %string`|
|cond_monthIs|Текущий месяц совпадает с указанным английским названием|`month: %string`|
|cond_hasBuilding|Есть хотя бы одно построенное здание указанного типа|`building: %string`|
|cond_hasBuildingAtLeast|Количество построенных зданий указанного типа больше либо равно заданному числу; отсутствие зданий считается нулём|`building: %string, amount: %number`|
|cond_hasFlag|Флаг с указанным идентификатором имеет значение true; отсутствующий флаг даёт false|`flag: %string`|
|cond_hasStatus|В active_statuses есть активный статус указанного типа|`status: %string`|
|cond_jobExists|В jobs существует хотя бы один экземпляр работы указанного типа, независимо от числа назначенных рабов|`job: %string`|
|cond_eventStageIs|Текущая стадия указанного события в event_history совпадает с заданной; отсутствие стадии даёт false|`event: %string, stage: %string`|
|cond_eventOccurred|Указанное событие происходило хотя бы один раз согласно event_history|`event: %string`|
