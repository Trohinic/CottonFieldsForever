# Решения

## Назначение

Решение — действие игрока с условиями, эффектами и ограничениями использования. Видимость и доступность проверяются отдельно.

## Структура данных

Общие поля определения — в [Entities.md](Entities.md).

| Поле определения | Тип | Значение |
| --- | --- | --- |
| `is_visible_conditions` | condition[] | Условия отображения |
| `take_conditions` | condition[] | Условия применения |
| `base_cooldown` | integer ≥ 0 | Кулдаун после применения |
| `max_uses` | integer ≥ 0 или `-1` | Максимум использований; `-1` — без ограничения |
| `take_effects` | effect[] | Последовательный список эффектов |

| Runtime-поле | Тип | Начальное значение |
| --- | --- | --- |
| `used_this_turn` | boolean | `false` |
| `cooldown` | integer ≥ 0 | `0` |
| `uses` | integer ≥ 0 | `0` |

Defined-запись содержит уникальный `id`, исходный `definition_id` и runtime-поля. Dynamic-запись дополнительно содержит всё определение.

## Примеры

```js
const DecisionDefinitionExample = {
    id: "dcsn_inspect_fields",
    icon: [],
    name: "Осмотреть поля",
    description: "Осмотреть поля плантации.",
    tags: [
        "field",
        "inspection"
    ],
    is_visible_conditions: [],
    take_conditions: [],
    base_cooldown: 12,
    max_uses: -1,
    take_effects: [
        {
            type: "effct_setFlag",
            flag: "fields_inspected",
            value: true
        }
    ]
}

const DecisionInstanceExample = {
    id: "dcsn_inspect_fields_1800_01_42",
    definition_id: "dcsn_inspect_fields",
    used_this_turn: false,
    cooldown: 0,
    uses: 0
}

const DynamicDecisionInstanceExample = {
    id: "dcsn_inspect_after_storm_1800_01_43",
    definition_id: "dcsn_inspect_after_storm",
    icon: [],
    name: "Осмотреть поля после бури",
    description: "Осмотреть поля плантации.",
    tags: [
        "field",
        "inspection"
    ],
    is_visible_conditions: [],
    take_conditions: [],
    base_cooldown: 12,
    max_uses: -1,
    take_effects: [
        {
            type: "effct_setFlag",
            flag: "fields_inspected",
            value: true
        }
    ],
    used_this_turn: false,
    cooldown: 0,
    uses: 0
}
```

## Инициализация и добавление

Для каждого defined-решения runtime-запись создаётся при инициализации каталога. Это не задаёт стартовые здания или работы. `effct_addDecision` принимает defined-ссылку через `definition_id` либо полное dynamic-определение через `decision`. При реализации добавление будет выдавать уникальный runtime ID из общего `id_counter`.

Повторное добавление ID, уже существующего в `decisions`, является ошибкой. Удаление по тегу выполняет `effct_removeDecision`.

## Видимость и доступность

Решение видно, если выполнены `is_visible_conditions` и не исчерпан `max_uses`. При исчерпанном максимуме оно скрывается.

Для применения дополнительно нужны выполненные `take_conditions`, `cooldown = 0`, `used_this_turn = false` и разрешённая фаза команды по [Architecture.md](Architecture.md).

Кулдаун, использование в этом ходу или невыполненные `take_conditions` не скрывают видимое решение. Модель UI содержит `is_available`, `is_dimmed`, `reasons`: недоступное решение затемнено, причина доступна игроку, нажатие запрещено.

## Применение и таймеры

Применение выполняет `take_effects`, увеличивает `uses`, устанавливает `cooldown = base_cooldown` и `used_this_turn = true`. При технической ошибке успешное завершение не предполагается: действует [общая остановка](Architecture.md#ошибки-выполнения), без отката уже выполненного.

Если эффекты добавили событие, очередь открывается после завершения действия на том же ходу по [Events.md](Events.md).

Сразу после обработки сроков статусов уменьшаются положительные кулдауны решений из `frame` и сбрасывается их `used_this_turn` в `GameState`. Новые решения не обрабатываются; кулдауны, установленные последующими эффектами, сохраняются целиком. Полный порядок — в [OneTurn.md](../OneTurn.md#таймеры).

## Ошибки

Некорректная схема или неизвестная defined-ссылка вызывают ошибку. Несоблюдение условий применения не должно обходиться прямым вызовом публичной команды.

`effct_changeDecisionCooldown` принимает ровно одно из `id`, `definition_id` и `tag` (строка или AND-массив), `mode: "add" / "multiply"` и `amount`. Меняет текущий `cooldown` с округлением вниз и ограничением снизу нулём, сохраняя `used_this_turn` и `uses`. Реализован только этот эффект; остальные операции системы остаются заготовками.

Обновлён контракт данных: все экземпляры получают уникальный `id` и исходный `definition_id`; селекторы эффектов — `id`, `definition_id` или `tag`, `id: "self"` использует текущий контекст решения. Полное добавление и исполнение решений остаются заготовками; реализованное изменение кулдауна уже поддерживает новые селекторы.
