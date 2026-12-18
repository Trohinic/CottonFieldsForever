# Порядок чтения документации

Документация описывает поведение игры. В `concepts/content` находятся отдельные системы; уровнем выше — общие правила и их взаимодействия.

Файлы перечислены в рекомендуемом порядке. После первого знакомства можно открывать нужный документ напрямую.

[ContentPackages.md](concepts/ContentPackages.md) — JSON-пакеты, manifest, порядок модов, конфликты ID, сохранения и CottonCreator.

1. [GameConcept.md](concepts/GameConcept.md) — идея игры, действия игрока и основные элементы.
2. [GameState.md](concepts/GameState.md) — сохраняемые факты, стартовые значения и инварианты.
3. [Entities.md](concepts/Entities.md) — общие поля, defined/dynamic, ID, селекторы, теги и иконки.
4. [Conditions.md](concepts/content/Conditions.md) — проверки фактов и полный список условий.
5. [Effects.md](concepts/content/Effects.md) — изменение состояния, порядок эффектов, ветви и масштабирование.
6. [Modifiers.md](concepts/content/Modifiers.md) — формула бонусов, их типы, базы и отбор целей.
7. [Jobs.md](concepts/content/Jobs.md) — назначения, производственные цели, завершение и отмена работ.
8. [Buildings.md](concepts/content/Buildings.md) — данные готовых зданий и их собственные списки действий.
9. [Statuses.md](concepts/content/Statuses.md) — независимые статусы, сроки, видимость и истечение.
10. [Decisions.md](concepts/content/Decisions.md) — действия игрока, видимость, доступность и ограничения использования.
11. [Events.md](concepts/content/Events.md) — обязательные ответы, случайный отбор, очередь и история.
12. [ModifierSources.md](concepts/ModifierSources.md) — как здания, статусы и работы поставляют бонусы общей системе.
13. [Economy.md](concepts/Economy.md) — деньги, жильё, стресс, эффективность работ и общие формулы.
14. [Construction.md](concepts/Construction.md) — связь зданий с работами, стройки, лимиты, снос и каталог зданий.
15. [OneTurn.md](concepts/OneTurn.md) — фазы, точный порядок месяца, снимок, таймеры и конец игры.
16. [Context.md](concepts/Context.md) — источник вызова, текущие сущности и состояние для чтения формул.
17. [Architecture.md](concepts/Architecture.md) — границы модулей, зависимости и публичные команды.
18. [Interface.md](concepts/Interface.md) — панели, прогнозы, подтверждения, блокировки и отображение.
19. [Saves.md](concepts/Saves.md) — ручные сохранения, годовое автосохранение, загрузка и генератор случайности.
20. [Errors.md](concepts/Errors.md) — проверка данных, остановка действия и восстановление после сбоя.
21. [Карта кода](refactoring/Architecture.md), [стиль](refactoring/CodeStyle.md) и [результаты проверок](refactoring/RefactoringReport.md).
22. [PublicAPI.md](concepts/PublicAPI.md) — реализованный контракт `game.js`, модель UI, прогнозы, сохранения и режим отладки.

Этот файл — оглавление. Техническая справка не заменяет полные контракты документов выше.
