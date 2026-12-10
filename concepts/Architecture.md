# Архитектура Cotton Fields Forever

## Назначение и границы

Модель описывает браузерную игру на HTML, CSS и JavaScript с ES-модулями и без классов. Это контракт будущей реализации, а не отчёт о проверенном состоянии кода. Исходный материал этой версии — только документы `concepts` и согласованные уточнения автора.

Часть систем остаётся на этапе каркаса: пустые тела новых функций, раздельные примеры и каталоги, последующее подключение запуска, DOM и обработчиков. Условия и модификаторы реализованы и имеют исполняемые тесты. Баланс и формулы, оставленные автору, отмечены в соответствующих документах.

## Карта файлов реализации

| Файл | Ответственность |
| --- | --- |
| `src/main.js` | Подготовка приложения и связывание UI; `startApplication` — точка подключения запуска |
| `src/core/game.js` | Публичные команды, инициализация единственного прохождения, `getGameView`, сохранения, связывание обработчиков эффектов |
| `src/core/game_state.js` | Единственный объект фактов прохождения по [GameState.md](GameState.md) |
| `src/core/constants.js` | Подтверждённые правила и отдельно авторский `Balance` |
| `src/core/registry.js` | Каталоги и разрешение сущностей по [Entities.md](Entities.md) |
| `src/core/turn_manager.js` | `advanceTurn`, порядок фаз и `enterPlayerPhase` по [OneTurn.md](OneTurn.md) |
| `src/systems/conditions.js` | Чистые проверки по [Conditions.md](Conditions.md), включая чтение истории |
| `src/systems/effects.js` | Последовательное выполнение по [Effects.md](Effects.md), подключаемая таблица обработчиков |
| `src/systems/modifiers.js` | Чистый сбор и расчёт по [Modifiers.md](Modifiers.md) |
| `src/content/modifiers.js` | Все типы бонусов, их default_base и правила отбора |
| `src/validation/modifiers.js` | Проверка модификаторов, баз и масштаба |
| `src/systems/modifier_sources/*.js` | Отдельные правила масштаба зданий, статусов и работ |
| `src/systems/jobs.js` | Назначения, эффективность, производство, немедленное завершение, отмена по [Jobs.md](Jobs.md) |
| `src/systems/buildings.js` | Строительство, слоты, лимиты, снос, содержание и общие работы по [Buildings.md](Buildings.md) |
| `src/systems/statuses.js` | Добавление, замена, месячное действие и истечение по [Statuses.md](Statuses.md) |
| `src/systems/decisions.js` | Видимость, доступность, применение и таймеры по [Decisions.md](Decisions.md) |
| `src/systems/events.js` | Случайная выборка, очередь, ответы и производные ограничения по [Events.md](Events.md) |
| `src/content/buildings.js` | Каталог `Buildings` и отдельный пример |
| `src/content/jobs.js` | Каталог `Jobs`, отдельные примеры постоянной работы и dynamic-стройки |
| `src/content/statuses.js` | Каталог `Statuses` и отдельный пример |
| `src/content/decisions.js` | Каталог `Decisions` и отдельный пример |
| `src/content/events.js` | Каталог `Events` и отдельный пример события с безусловным ответом |
| `src/ui/actions.js` | DOM-события, передача ссылок на команды через `handleGameAction`, меню |
| `src/ui/render.js` | Отображение готовой модели, модальные события и ошибки по [Interface.md](Interface.md) |
| `src/utils/random.js` | Единый игровой генератор по [Saves.md](Saves.md#случайность) |
| `src/utils/formatting.js` | Форматирование чисел, денег, дат и процентов |
| `src/utils/other.js` | Прочие утилиты, перевод `turn` в календарь |
| `src/utils/save_load.js` | JSON, версия, `localStorage`, восстановление и автосохранение по [Saves.md](Saves.md) |
| `src/utils/validation.js` | Минимальная проверка определений, примитивов и сохранений |
| `tests/conditions.test.js` | Предусмотренные проверки условий |
| `tests/modifiers.test.js` | Проверки расчёта бонусов, источников, тегов и валидации |
| `tests/effects.test.js` | Предусмотренные проверки эффектов и `validateAllContent` |

Пути фиксируют предусмотренные границы модулей. Наличие или работоспособность файлов этой таблицей не подтверждается.

## Зависимости и вызовы

```text
main → ui/actions → core/game → turn_manager / systems / save_load
                 ↘ ui/render ← getGameView()
registry → content/*
systems → registry / constants / чистые утилиты
jobs / buildings / statuses / decisions / events → effects
modifiers → content/modifiers / validation/modifiers / modifier_sources / registry
modifier_sources → registry / validation/modifiers
validation/modifiers → content/modifiers
conditions → registry / история
```

`effects` не импортирует системы сущностей обратно. `initializeGame` передаёт `configureEffectHandlers` таблицу обработчиков ресурсов, случайности и операций систем. Это предотвращает циклические зависимости `effects ↔ jobs/statuses/events`.

`resolveEntity` не мутирует определения. Чистые вычисления получают состояние явно и не зависят от DOM. UI получает модель через `getGameView`, передаёт команды и не меняет состояние самостоятельно.

## Публичные команды

Каждая функция `game.js` проверяет фазу и доступность, затем вызывает систему. UI передаёт ссылку на функцию через `handleGameAction`; строковый диспетчер команд не используется.

| Функция | Аргументы | Разрешённая фаза |
| --- | --- | --- |
| `nextMonth` | Нет | `player` |
| `assignSlaves` | `job_id`, `amount` | `player` |
| `startConstruction` | `building_id` | `player` |
| `cancelTemporaryJob` | `job_id` | `player` |
| `cancelConstruction` | `job_id`; обёртка отмены temporary для стройки | `player` |
| `demolishBuilding` | `building_id`; один готовый экземпляр | `player` |
| `takeDecision` | `decision_id` | `player` |
| `chooseEventOption` | `option_id`; ответ первой записи очереди | `events` |
| `saveGame` / `loadGame` | Данные соответствующего слота по [Saves.md](Saves.md) | Обычное меню в `player` / `finished` |

После действия с новой очередью API переводит игру в `events`. После последнего ответа вызывается `enterPlayerPhase`, учитывающий завершение игры. Фазы не определяются интерфейсом самостоятельно.

## Точки вычислений

| Контракты функций | Где определены формулы и ограничения |
| --- | --- |
| `calculateJobCapacity`, `calculateStressEfficiency`, `calculateJobEfficiency`, `calculateJobProduction`, `scaleJobEffect` | [Jobs.md](Jobs.md) и общий контракт [Effects.md](Effects.md) |
| `calculateModifiedValue` | [Modifiers.md](Modifiers.md) |
| `getBuildingUpkeepEffects`, `calculateBuildingUpkeep`, `calculateConstructionSlots` | [Buildings.md](Buildings.md) |
| `calculateSlaveUpkeep` | [Economy.md](Economy.md) |
| `calculateEventWeight`, `calculateDifficulty`, `getEventUsage` | [Events.md](Events.md) |

Незаполненные авторские формулы не заменяются предположениями реализации. Места для них содержат `[ВСТАВИТЬ ФОРМУЛУ]`.

## Ошибки выполнения

Ошибка в эффекте или другой операции прерывает действие в месте сбоя. Ранее сделанные изменения денег, сущностей, очереди, истории или генератора не откатываются. Последующие эффекты и фазы автоматически не выполняются.

Игра показывает ошибку и блокирует дальнейшие игровые действия. Желательно указывать источник, тип эффекта и причину, чтобы автор мог исправить контент. Состояние после сбоя не считается завершённым результатом действия и не должно автоматически сохраняться.

Окно ошибки предоставляет загрузку последнего ручного сохранения либо автосохранения, если слот существует. Этот путь восстановления доступен и при ошибке в `resolving` или `events`, несмотря на обычные блокировки меню. Успешная загрузка восстанавливает проверенное состояние и снимает блокировку ошибки.

Ошибка и её UI-блокировка относятся к управлению выполнением, а не к новой сохраняемой игровой фазе: в `GameState` не добавляется `phase = "error"`. Попытка загрузить повреждённое сохранение оставляет окно восстановления доступным.

## Предусмотренные проверки реализации

`validateAllContent` должен обходить каталоги через `validateDefinition` / `validatePrimitives`. Проверяются известные типы, ссылки, поля, обязательный безусловный ответ события и игровые инварианты.

Будущие тесты должны проверять порядок последовательных эффектов и вложенных ветвей, немедленное завершение работ, таймеры текущих объектов, очередь и историю, лимиты строительства и восстановление сохранений. Это требования к дальнейшей реализации. Модификаторы проверяются исполняемыми тестами `tests/modifiers.test.js`.

Существующие утилиты `formatting.js`, `other.js`, старый `Random` и `lerp` упомянуты исходной моделью как требующие последующей проверки. Контракт не опирается на непроверенные особенности этих функций. Сохранение существующего генератора не означает выбора нового алгоритма.
