# 12. START PROMPT FOR AI DEVELOPER — RENDERIA GAME STUDIO v3.0

Ты работаешь над существующим проектом RENDERIA GAME STUDIO. Не начинай с полного переписывания. Сначала изучи текущую структуру, запущенную версию и все документы этого пакета.

## Главная задача

Переработать текущую образовательную оболочку в no-code визуальный конструктор 2D auto-runner platformer. Ребёнок создаёт собственную игру без написания кода, запускает её внутри сайта, смотрит read-only Code Lab, скачивает отдельный HTML и переносимый ZIP проекта.

## Обязательно прочитать

- `00_MASTER_TZ_DEVELOPER.md`
- `01_PRODUCT_ARCHITECTURE.md`
- `02_RUNNER_ENGINE_SPEC.md`
- `03_GAME_BUILDER_UX.md`
- `04_ASSET_LIBRARY_AND_PROMPTS.md`
- `05_PHOTOROOM_AND_SPRITE_WORKFLOW.md`
- `06_FOUR_LESSON_PLAN.md`
- `07_MARK_MENTOR_REWARDS.md`
- `08_SAVE_TRANSFER_AND_EXPORT.md`
- `09_VISUAL_DESIGN_BRIEF.md`
- `10_CLASSROOM_OFFLINE_PLAN.md`
- `11_QA_ACCEPTANCE_TESTS.md`
- `asset-manifest.json`
- `project-schema.example.json`

## Сначала представить план, не писать код сразу

1. Текущая структура проекта и что можно сохранить.
2. Новая структура компонентов/папок.
3. Модель данных GameProject/Level/Asset.
4. Как устроен Canvas runtime.
5. Как редактор меняет конфиг и как preview его читает.
6. Как один и тот же runtime попадает в single-file HTML.
7. Как ZIP переносит все ассеты и состояние.
8. Как мигрировать существующие данные v2.1.
9. Как и где будут созданы/положены готовые starter assets.
10. Этапы реализации и тесты.

Не заменять текущую логику молча. Объяснять, какие файлы будут изменены и зачем.

## Порядок реализации

### Step 1 — Vertical Slice

Сделать маленькую работающую демонстрацию:
- один фон;
- один preset character с idle/runA/runB/jump/fall;
- Canvas 2D runner;
- jump controls keyboard/touch;
- один collectible;
- одно obstacle;
- Play Preview;
- изменение размера/визуала героя в редакторе;
- self-contained HTML export.

Показать, что HTML запускается без исходного приложения и без сети.

### Step 2 — Visual Builder

Добавить asset library, upload, PhotoRoom guide, sprite sheet cutter, панели свойств, preset layouts, level cards, guided choices.

### Step 3 — Lessons & Studio

Сохранить светлую студию, исправить регистрацию на имя+фамилия, анимацию бейджа, сделать Марка директором студии в едином 3D стиле, добавить 4 миссии, ReCoins, achievements и mentor approval.

### Step 4 — Save/Transfer/Release

Проверить IndexedDB, ZIP export/import, poster PNG, Code Lab, offline cache, 3-level gameplay и mobile controls.

## Не делать

- Не возвращаться к обязательной сборке в Figma.
- Не делать визуальную новеллу вместо runner.
- Не создавать универсальный редактор любых жанров.
- Не делать свободное перемещение персонажа влево/вправо.
- Не заставлять детей писать код.
- Не генерировать код индивидуально для каждого ребёнка через LLM.
- Не подключать API Google Flow/Qwen/Dola/PhotoRoom.
- Не заменять стартовую библиотеку случайными emoji или стоковыми заглушками.
- Не показывать фиктивный «живой кодинг разработчиков» как реальное событие.
- Не делать весь интерфейс длинной страницей со всеми шагами одновременно.

## Существующие инструменты генерации

Ссылки, которые сайт должен показывать:
- Google Flow: https://labs.google/fx/tools/flow
- Qwen Create: https://create.qwen.com/
- Qwen: https://qwen.ai/
- Dola: https://www.dola.com/chat/
- PhotoRoom: https://www.photoroom.com/tools/background-remover

Сайт сохраняет промпт и принимает результат вручную. Flow используется взрослым наставником под собственным аккаунтом; пароли детям не передаются. Qwen/Dola/PhotoRoom используются в соответствии с актуальными условиями и правилами школы.

## Критический критерий

Сначала докажи, что один ребёнок может создать раннер из своего визуала и скачать самостоятельный HTML. Если это не работает, не переходи к украшению кабинета, ачивкам и расширенным миссиям.

После каждого этапа предоставляй список изменённых файлов, что работает, какие тесты пройдены, что не сделано и известные ограничения.
