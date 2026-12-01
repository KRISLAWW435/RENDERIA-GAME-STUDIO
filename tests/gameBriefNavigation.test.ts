import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { MISSION_01_V3 } from '../src/data/missionsV3.ts';
import {
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { buildProjectZipBlob } from '../src/storage/zipExport.ts';
import { inspectProjectZip } from '../src/storage/zipImport.ts';
import {
  validateBriefTab1,
  validateBriefTab2,
  validateBriefTab3,
  validateFullGameBrief,
  validateHeroPart1,
  validateHeroPart2,
  validateHeroPart3,
} from '../src/utils/gameBriefValidation.ts';
import { createDefaultHeroAppearance, summarizeHeroAppearance } from '../src/utils/heroPromptBuilder.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function installNodeIdbStub() {
  const prevIdb = (globalThis as Record<string, unknown>).indexedDB;
  (globalThis as Record<string, unknown>).indexedDB = {
    open() {
      const fakeReq: Record<string, unknown> = {
        result: {
          objectStoreNames: { contains: () => true },
          transaction() {
            const tx: Record<string, unknown> = {
              oncomplete: null,
              onerror: null,
              objectStore() {
                return {
                  get() {
                    const r: Record<string, unknown> = { result: undefined, onsuccess: null, onerror: null };
                    queueMicrotask(() => {
                      if (typeof r.onsuccess === 'function') (r.onsuccess as () => void)();
                      if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                    });
                    return r;
                  },
                  index() {
                    return {
                      getAll() {
                        const r: Record<string, unknown> = { result: [], onsuccess: null, onerror: null };
                        queueMicrotask(() => {
                          if (typeof r.onsuccess === 'function') (r.onsuccess as () => void)();
                          if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                        });
                        return r;
                      },
                    };
                  },
                };
              },
            };
            return tx;
          },
          close() {},
        },
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      queueMicrotask(() => {
        if (typeof fakeReq.onsuccess === 'function') (fakeReq.onsuccess as () => void)();
      });
      return fakeReq;
    },
  };
  return () => {
    (globalThis as Record<string, unknown>).indexedDB = prevIdb;
  };
}

test('Game Brief TZ 1 & 6: Single primary CTA hierarchy with no duplicate MissionRunner/GameBriefBuilder Next buttons', () => {
  const missionRunnerSrc = readSrc('src/components/mission-runner/MissionRunner.tsx');
  const briefBuilderSrc = readSrc('src/components/mission-runner/steps/GameBriefBuilder.tsx');
  const heroEditorSrc = readSrc('src/components/mission-runner/steps/HeroAppearanceEditor.tsx');

  // MissionRunner omits footer Back/Next & duplicate gating banner on brief-form step
  assert.match(missionRunnerSrc, /currentStep\.interactionType !== 'brief-form'/);
  assert.match(missionRunnerSrc, /onCompleteBrief=\{handleNext\}/);

  // GameBriefBuilder uses dynamic 3-tab CTA titles and never contains old "Следующий шаг" / "Назад к шагу"
  assert.ok(briefBuilderSrc.includes('Далее: герой и мир'));
  assert.ok(briefBuilderSrc.includes('Далее: цель и название'));
  assert.ok(briefBuilderSrc.includes('Завершить паспорт и продолжить'));
  assert.equal(briefBuilderSrc.includes('Следующий шаг'), false);
  assert.equal(briefBuilderSrc.includes('Назад к шагу'), false);

  // HeroAppearanceEditor uses exact 3-part forward CTA labels and never old "← Назад в мастере"
  assert.ok(heroEditorSrc.includes('Дальше к деталям'));
  assert.ok(heroEditorSrc.includes('Дальше к цветам и характеру'));
  assert.ok(heroEditorSrc.includes('Сохранить образ героя'));
  assert.equal(heroEditorSrc.includes('Назад в мастере'), false);
});

test('Game Brief TZ 3: Fresh profile fails all 3 tabs with explicit missing field names, never requiring genre/age/bonus', () => {
  const proj = createNewProject('Алиса', 'Новикова');
  const briefStep = MISSION_01_V3.steps.find((s) => s.id === 'm1-s5-brief')!;
  assert.ok(briefStep);

  const full = validateFullGameBrief(proj);
  assert.equal(full.isValid, false);
  assert.equal(full.tab1.isValid, false);
  assert.equal(full.tab2.isValid, false);
  assert.equal(full.tab3.isValid, false);

  // Specific labels exist (no generic "Заполните все поля")
  assert.ok(full.tab1.missingItems.some((m) => m.includes('Визуальный стиль')));
  assert.ok(full.tab1.missingItems.some((m) => m.includes('Атмосфера приключения')));
  assert.ok(full.tab2.missingItems.some((m) => m.includes('Описание главного героя')));
  assert.ok(full.tab2.missingItems.some((m) => m.includes('Тип существа')));
  assert.ok(full.tab2.missingItems.some((m) => m.includes('Игровой мир')));
  assert.ok(full.tab3.missingItems.some((m) => m.includes('Название игры')));
  assert.ok(full.tab3.missingItems.some((m) => m.includes('Собираемый предмет')));
  assert.ok(full.tab3.missingItems.some((m) => m.includes('Опасность или препятствие')));
  assert.ok(full.tab3.missingItems.some((m) => m.includes('Финал игры')));

  // Genre (2D-раннер) is never reported missing
  assert.equal(full.missingItems.some((m) => m.toLowerCase().includes('жанр')), false);

  const stepEval = evaluateStepRequirements(proj, MISSION_01_V3, briefStep);
  assert.equal(stepEval.canAdvance, false);
  assert.equal(stepEval.checklistItems.length, 3);
  assert.equal(stepEval.checklistItems.every((i) => !i.done), true);
});

test('Game Brief TZ 3.1 & 4: Tab 1 validates custom style and custom mood accurately', () => {
  const proj = createNewProject('Кирилл', 'Орлов');

  // Selecting "Свой вариант" without filling text must block
  proj.gameBrief.isCustomStyle = true;
  proj.gameBrief.visualStyle = '';
  proj.gameBrief.isCustomMood = true;
  proj.gameBrief.moodPalette = '';
  let t1 = validateBriefTab1(proj.gameBrief);
  assert.equal(t1.isValid, false);
  assert.ok(t1.missingItems.some((m) => m.includes('свой вариант')));

  // Filling custom style and custom mood passes Tab 1
  proj.gameBrief.visualStyle = 'Бумажная аппликация';
  proj.gameBrief.moodPalette = 'Уютная загадка';
  t1 = validateBriefTab1(proj.gameBrief);
  assert.equal(t1.isValid, true);
  assert.deepEqual(t1.missingItems, []);
});

test('Game Brief TZ 3.2 & 5: HeroAppearanceEditor validates parts 1-3, allows skipping optional age/gender/accessories, and blocks blank custom inputs', () => {
  const app = createDefaultHeroAppearance();

  // Part 1 fails empty, passes without optional ageFeel or genderOption
  assert.equal(validateHeroPart1(app).isValid, false);
  app.creatureType = 'Свой вариант';
  app.roleTrait = 'Свой вариант';
  assert.equal(validateHeroPart1(app).isValid, false, 'Custom creature & custom role must require text');

  app.customCreatureType = 'Светящийся дракончик';
  app.customRole = 'Хранитель облаков';
  app.ageFeel = '';
  app.genderOption = '';
  assert.equal(validateHeroPart1(app).isValid, true, 'Optional age & gender must not block Part 1');

  // Part 2 blocks empty faceFeatures / head / clothing, allows skipping accessories
  assert.equal(validateHeroPart2(app).isValid, false);
  app.faceFeatures = ['Выразительные большие глаза'];
  app.hairOrHead = 'Свой вариант';
  app.clothing = 'Удобная куртка и кеды';
  assert.equal(validateHeroPart2(app).isValid, false, 'Blank customHairOrHead must block Part 2');

  app.customHairOrHead = 'Золотой гребешок';
  app.accessories = [];
  app.customAccessories = '';
  assert.equal(validateHeroPart2(app).isValid, true, 'Optional accessories must not block Part 2');

  // Part 3 blocks empty moodExpression or blank custom standoutDetail, allows skipping customNotes
  assert.equal(validateHeroPart3(app).isValid, false);
  app.standoutDetail = 'Свой вариант';
  app.moodExpression = 'Смелый и уверенный';
  assert.equal(validateHeroPart3(app).isValid, false, 'Blank customStandoutDetail must block Part 3');

  app.customStandoutDetail = 'Искрящиеся крылья';
  app.customNotes = '';
  assert.equal(validateHeroPart3(app).isValid, true, 'Optional customNotes must not block Part 3');
});

test('Game Brief TZ 2, 3.3, 7 & persistence: Full 3-tab completion, free revision preservation, step gating, and ZIP round-trip', async () => {
  const proj = createNewProject('Даша', 'Соколова');
  const briefStep = MISSION_01_V3.steps.find((s) => s.id === 'm1-s5-brief')!;

  // Step 4 world defaults on runnerGame.levels must NOT falsely pass Tab 3 item/obstacle
  proj.runnerGame.levels[0].collectibleRefs = ['preset:col:gem-blue'];
  proj.runnerGame.levels[0].obstacleRefs = ['preset:obs:stone'];
  assert.equal(validateBriefTab3(proj).isValid, false);

  // Fill Tab 1
  proj.gameBrief.visualStyle = 'Яркая 2D-иллюстрация';
  proj.gameBrief.isCustomStyle = false;
  proj.gameBrief.moodPalette = 'Приключение';
  proj.gameBrief.isCustomMood = false;

  // Fill Tab 2
  const heroApp = {
    ...createDefaultHeroAppearance(),
    creatureType: 'Животное',
    roleTrait: 'Искатель сокровищ',
    faceFeatures: ['Дружелюбная улыбка'],
    hairOrHead: 'Пушистые ушки',
    clothing: 'Лёгкий жилет с карманами',
    moodExpression: 'Любопытный',
  };
  proj.gameBrief.heroAppearance = heroApp;
  proj.gameBrief.hero = summarizeHeroAppearance('Отважный лисёнок', heroApp);
  proj.gameBrief.world = 'Лес тайн';
  proj.gameBrief.isCustomWorld = false;

  // Fill Tab 3
  proj.gameBrief.goalTemplateId = 'collect_and_portal';
  proj.gameBrief.goal = 'Собрать 5 кристаллов и добежать до портала';
  proj.gameBrief.title = 'Тайна Лисьей Тропы';
  proj.gameBrief.item = 'Золотые монеты, Изумрудные кристаллы';
  proj.gameBrief.obstacle = 'Древние корни и шипы';
  proj.gameBrief.finale = 'Открывается светящийся портал домой';

  assert.equal(validateBriefTab1(proj.gameBrief).isValid, true);
  assert.equal(validateBriefTab2(proj).isValid, true);
  assert.equal(validateBriefTab3(proj).isValid, true);
  assert.equal(validateFullGameBrief(proj).isValid, true);
  assert.equal(evaluateStepRequirements(proj, MISSION_01_V3, briefStep).canAdvance, true);

  // Simulate returning back to Tab 1 and switching style + custom mood without losing Tab 2 or Tab 3
  proj.gameBrief.visualStyle = 'Акварельный комикс';
  proj.gameBrief.isCustomStyle = true;
  proj.gameBrief.moodPalette = 'Загадочный туман';
  proj.gameBrief.isCustomMood = true;

  assert.equal(proj.gameBrief.title, 'Тайна Лисьей Тропы');
  assert.equal(proj.gameBrief.heroAppearance?.creatureType, 'Животное');
  assert.equal(validateFullGameBrief(proj).isValid, true);

  // Clearing finale immediately blocks completion with explicit missing label
  proj.gameBrief.finale = '';
  const brokenEval = evaluateStepRequirements(proj, MISSION_01_V3, briefStep);
  assert.equal(brokenEval.canAdvance, false);
  assert.ok(brokenEval.missingItems.includes('Финал игры'));
  proj.gameBrief.finale = 'Открывается светящийся портал домой';

  // Normalize & ZIP export/import round-trip preserves all Game Brief & custom flags
  const normalized = normalizeLoadedProject(proj);
  assert.equal(normalized.gameBrief.isCustomStyle, true);
  assert.equal(normalized.gameBrief.isCustomMood, true);
  assert.equal(normalized.gameBrief.moodPalette, 'Загадочный туман');
  assert.equal(validateFullGameBrief(normalized).isValid, true);

  const restoreIdb = installNodeIdbStub();
  try {
    const { blob } = await buildProjectZipBlob(normalized);
    const parsed = await inspectProjectZip(
      new File([await blob.arrayBuffer()], 'brief-check.zip', { type: 'application/zip' }),
    );
    assert.equal(parsed.project.gameBrief.isCustomStyle, true);
    assert.equal(parsed.project.gameBrief.isCustomMood, true);
    assert.equal(parsed.project.gameBrief.visualStyle, 'Акварельный комикс');
    assert.equal(parsed.project.gameBrief.moodPalette, 'Загадочный туман');
    assert.equal(parsed.project.gameBrief.heroAppearance?.hairOrHead, 'Пушистые ушки');
    assert.equal(parsed.project.gameBrief.item, 'Золотые монеты, Изумрудные кристаллы');
    assert.equal(evaluateStepRequirements(parsed.project, MISSION_01_V3, briefStep).canAdvance, true);
  } finally {
    restoreIdb();
  }
});
