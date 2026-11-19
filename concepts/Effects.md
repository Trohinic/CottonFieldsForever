# Эффекты

Действуют мгновенно и изменяют `GameState`. Поле `type` определяет эффект; остальные поля перечислены в таблице.

`mode`: `add` — прибавить `amount`, `multiply` — умножить на `amount`. Отрицательный `amount` при `add` уменьшает показатель. `tag` — тег для отбора сущностей.

Для `defined` сущности передаётся `id` определения, для `dynamic` — полное определение в поле `job`, `status`, `decision` или `event`. Где поддерживаются оба варианта, используется ровно один из них.

Типы полей: `number` — число, `integer` — целое, `string` — строка, `boolean` — логическое значение, `object` — объект, `effect[]` — массив эффектов. Поля, не заданные явно в примерах GameConcept, предложены ниже по аналогии с ними.

| type                        | Что делает                                                                                                         | Поля                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `effct_changeMoney`         | Меняет деньги в центах; значение может быть отрицательным.                                                         | `mode: "add" / "multiply"`, `amount: number`                       |
| `effct_changeStress`        | Меняет стресс рабов в пределах 0..100.                                                                             | `mode: "add" / "multiply"`, `amount: number`                       |
| `effct_changeGrace`         | Меняет благодать в пределах −100..100.                                                                             | `mode: "add" / "multiply"`, `amount: number`                       |
| `effct_changeSlaves`        | Меняет количество рабов; итоговое значение не меньше нуля.                                                         | `mode: "add" / "multiply"`, `amount: number`                       |
| `effct_changeJobProgress`   | Меняет накопленное производство `production_gained` у временных работ с указанным тегом.                           | `tag: string`, `mode: "add" / "multiply"`, `amount: number`        |
| `effct_addBuilding`         | Добавляет указанное количество экземпляров заранее определённой постройки в `buildings`.                           | `id: string`, `amount: integer`                                    |
| `effct_addJob`              | Добавляет в `jobs` экземпляр заранее определённой работы или динамическую работу.                                  | `id: string` либо `job: object`                                    |
| `effct_addStatus`           | Добавляет в `active_statuses` экземпляр заранее определённого статуса или динамический статус.                     | `id: string` либо `status: object`                                 |
| `effct_addDecision`         | Добавляет динамическое решение в `decisions`.                                                                      | `decision: object`                                                 |
| `effct_addEventToQueue`     | Добавляет в `event_queue` событие текущего хода: экземпляр заранее определённого события или динамическое событие. | `id: string` либо `event: object`                                  |
| `effct_setStatusDuration`   | Устанавливает `duration_turns` у статусов с указанным тегом; −1 означает бессрочный статус.                        | `tag: string`, `duration_turns: integer`                           |
| `effct_setDecisionCooldown` | Устанавливает `cooldown` в ходах у решений с указанным тегом в `GameState.decisions`.                              | `tag: string`, `cooldown: integer`                                 |
| `effct_removeBuilding`      | Удаляет постройки с указанным тегом из `buildings`.                                                                | `tag: string`                                                      |
| `effct_removeJob`           | Удаляет работы с указанным тегом из `jobs`.                                                                        | `tag: string`                                                      |
| `effct_removeStatus`        | Удаляет статусы с указанным тегом из `active_statuses`.                                                            | `tag: string`                                                      |
| `effct_removeDecision`      | Удаляет решения с указанным тегом из `decisions`.                                                                  | `tag: string`                                                      |
| `effct_setFlag`             | При `true` добавляет уникальный флаг в массив `flags`, при `false` удаляет его.                                    | `flag: string`, `value: boolean`                                   |
| `effct_setData`             | Записывает значение по ключу в `GameState.data`.                                                                   | `key: string`, `value: любое JSON-значение`                        |
| `effct_randomChance`        | С вероятностью `chance` процентов выполняет эффекты `success`, иначе — `failure`.                                  | `chance: number` (0–100), `success: effect[]`, `failure: effect[]` |
| `effct_randomList`          | Выбирает ровно один результат пропорционально его весу и выполняет его эффекты.                                    | `options: { weight: number, effects: effect[] }[]`                 |
