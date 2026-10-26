# Эффекты
Действуют мгновенно.


|id|действие|формат|
|-|-|-|
|addMoney|Меняет количество денег на число|```amount: %number```|
|addStress|Меняет количество стресса на число|```amount: %number```|
|addGrace|Меняет количество благодати на число|`amount: %number`|
|addBuilding|Добавляет указанное количество построек заданного типа|`building_id: %string, amount: %number`|
|removeBuilding|Удаляет указанное количество построек заданного типа|`building_id: %string, amount: %number`|
|addSlaves|Увеличивает количество рабов на число|`amount: %number`|
|removeSlaves|Уменьшает количество рабов на число|`amount: %number`|
|addJobProgress|Меняет прогресс указанной работы на число|`job_id: %string, amount: %number`|
|addJob|Создаёт работу заданного типа с указанными параметрами|`job_id: %string, params: %object`|
|addEventToQueue|Добавляет событие в очередь  хода|`event_id: %string, delayMonths: %number`|
|unlockDecision|Открывает доступ к указанному решению|`decision_id: %string`|
|lockDecision|Закрывает доступ к указанному решению|`decision_id: %string`|
|setDecisionCooldown|Устанавливает срок до повторной доступности решения в месяцах; 0 снимает задержку|`decision_id: %string, months: %number`|
|addStatus|Добавляет статус на указанное количество месяцев; -1 означает бессрочно|`status_id: %string, duration_months: %number`|
|removeStatus|Снимает указанный статус|`status_id: %string`|
|setFlag|Устанавливает значение флага; false сбрасывает флаг|`flag_id: %string, value: %boolean`|
|setEventStage|Устанавливает текущую стадию указанного события|`event_id: %string, stage: %string`|
|randomChance|С указанной вероятностью от 0 до 1 применяет список эффектов; иначе применяет список elseEffects|`chance: %number, success: {%effect}, failure: {%effect}`|
|randomList|Выбирает один вариант пропорционально его положительному весу и применяет его эффекты|`options: [{weight: %number, effects: [%effect, ...]}, ...]`|



