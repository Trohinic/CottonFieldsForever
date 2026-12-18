# Архитектура

Игра работает в браузере на HTML, CSS и JavaScript с ES-модулями. Используются объекты и функции, без классов.

Состояние, расчёты и интерфейс разделены: UI передаёт команды и отображает готовую модель, системы явно получают состояние и выполняют операции над ним.

## Границы модулей

| Слой | Ответственность |
| --- | --- |
| `main` | Запуск и связывание приложения |
| `core/game` | Публичные команды, инициализация, `getGameView`, сохранения |
| `core/session/game_session` | Закрытое техническое состояние сеанса, проверки доступа, обработка ошибок и автосохранение |
| `core/view/game_view`, `core/view/entity_details`, `core/session/new_game` | Независимая модель UI, определения тултипов и применение стартового набора |
| `core/session/game_state` | Единственный объект прохождения |
| `core/turn_manager` | Фазы, снимок и порядок шагов хода |
| `core/entities/registry`, `core/entities/entity_ids` | Каталоги, разрешение ссылок и runtime ID |
| `core/constants` | Правила игры и отдельно авторский `Balance` |
| `content` | Определения контента, типов бонусов, иконок и игровых понятий |
| `systems` | Проверки, вычисления и игровые операции |
| `validation` | Проверка схем и входных данных |
| `ui` | DOM-события, панели, окна, иконки и подсказки |
| `core/content` | Загрузка, объединение и активация пакетов JSON |
| `core/saves` | Сериализация, восстановление и слоты localStorage |
| `utils` | JSON, календарь, случайность и форматирование |

[Карта модулей](../refactoring/Architecture.md) показывает расположение файлов. [Отчёт о рефакторинге](../refactoring/RefactoringReport.md) содержит команды проверок и их результаты.

## Вызовы и зависимости

```text
main → ui/actions → core/game → turn_manager / systems / core/saves
                            ↘ core/session/game_session → turn_manager / core/view/game_view / validation / core/saves
                 ↘ ui/render ← getGameView()
core/entities/registry → core/content/catalogs
systems → registry / constants / validation / чистые утилиты
jobs / buildings / statuses / decisions / events ↔ effects
modifiers → content/modifiers / validation/modifiers / modifiers/sources
modifiers/sources → registry / validation/modifiers
```

Системы не зависят от DOM. Чистые расчёты не меняют состояние, определения или генератор. `resolveEntity` также не меняет определения.

Buildings и Conditions обращаются друг к другу при проверке доступности строительства и подсчёте зданий по тегу. Вызовы выполняются внутри функций.

Взаимные импорты эффектов и систем допустимы: системы вызывают побочные списки через `validateAndApplyEffects`, обработчики эффектов вызывают операции систем. Игровые вызовы и чтение импортированных значений выполняются внутри функций после загрузки модулей.

## Публичные команды

Команда сначала проверяет фазу и доступность, затем вызывает систему. UI передаёт ссылку на функцию через `handleGameAction`; строкового диспетчера нет.

| Команда | Аргументы | Фаза |
| --- | --- | --- |
| `nextTurn` | — | `player` |
| `assignSlaves` | `instance_id, amount` | `player` |
| `startConstruction` | ID определения здания | `player` |
| `cancelTemporaryJob` | Runtime ID работы | `player` |
| `cancelConstruction` | Runtime ID стройки; обёртка отмены временной работы | `player` |
| `demolishBuilding` | Runtime ID здания; снос одного экземпляра | `player` |
| `takeDecision` | `definition_id` | `player` |
| `chooseEventOption` | Runtime ID первого события, `option_id` | `events` |
| `saveGame / loadGame` | Слот сохранения | `player`, обычное меню |
| `importSave / exportSave` | JSON-строка / получение данных файла | `player`, либо восстановление для импорта |
| `executeDebugEffects` | Эффект, массив или JSON-текст | `player / events`, включённый debug |
| `changeDebugStress` | Целая прибавка без модификаторов | `player / events`, включённый debug |

Фазами управляет API игры, а не UI. Переходы после действий, очередь и запрет игровых команд в конце прохождения определены в [Одном ходе](OneTurn.md). Ошибки останавливают действие по [общему правилу](Errors.md).

Неутверждённые формулы помечены `[ВСТАВИТЬ ФОРМУЛУ]`; реализация не подменяет их предположениями.

Сигнатуры, модель данных, обработка ошибок и примеры вызовов описаны в [Публичном API](PublicAPI.md). UI запрашивает модель после успешной команды; подписок и автоматического рендера в API нет.
