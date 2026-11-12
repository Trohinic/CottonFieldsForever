# Эффекты
Действуют мгновенно.


|id|действие|формат|
|-|-|-|
|efct_addMoney|Меняет количество денег на число|```amount: %number```|
|efct_addStress|Меняет количество стресса на число|```amount: %number```|
|efct_addGrace|Меняет количество благодати на число|`amount: %number`|
|efct_addBuilding|Добавляет указанное количество построек заданного типа|`building_id: %string, amount: %number`|
|efct_removeBuilding|Удаляет указанное количество построек заданного типа|`building_id: %string, amount: %number`|
|efct_addSlaves|Увеличивает количество рабов на число|`amount: %number`|
|efct_removeSlaves|Уменьшает количество рабов на число|`amount: %number`|
|efct_addJobProgress|Меняет прогресс указанной работы на число|`job_id: %string, amount: %number`|
|efct_addJob|Создаёт работу заданного типа с указанными параметрами|`job_id: %string, params: %object`|
|efct_addEventToQueue|Добавляет событие в очередь  хода|`event_id: %string, delayMonths: %number`|
|efct_unlockDecision|Открывает доступ к указанному решению|`decision_id: %string`|
|efct_lockDecision|Закрывает доступ к указанному решению|`decision_id: %string`|
|efct_setDecisionCooldown|Устанавливает срок до повторной доступности решения в месяцах; 0 снимает задержку|`decision_id: %string, months: %number`|
|efct_addStatus|Добавляет статус на указанное количество месяцев; -1 означает бессрочно|`status_id: %string, duration_months: %number`|
|efct_removeStatus|Снимает указанный статус|`status_id: %string`|
|efct_setFlag|Устанавливает значение флага; false сбрасывает флаг|`flag_id: %string, value: %boolean`|
|efct_setEventStage|Устанавливает текущую стадию указанного события|`event_id: %string, stage: %string`|
|efct_randomChance|С указанной вероятностью от 0 до 1 применяет список эффектов; иначе применяет список elseEffects|`chance: %number, success: {%effect}, failure: {%effect}`|
|efct_randomList|Выбирает один вариант пропорционально его положительному весу и применяет его эффекты|`options: [{weight: %number, effects: [%effect, ...]}, ...]`|



