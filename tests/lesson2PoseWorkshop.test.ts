import assert from 'node:assert/strict';
import test from 'node:test';
import { NEUTRAL_HERO_PRESETS } from '../src/assets/starterLibrary';
import { MISSION_02_V3 } from '../src/data/missionsV3';
import { STAGE_REWARDS } from '../src/data/rewardsConfig';
import {
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';
import { buildProjectZipBlob } from '../src/storage/zipExport';
import { inspectProjectZip } from '../src/storage/zipImport';
import type { PoseKey, PoseSlotMeta } from '../src/types/project';
import {
  POSE_GUIDE_ORDER,
  buildSinglePoseRussianPrompt,
  computeHeroPromptSignature,
  createDefaultHeroAppearance,
} from '../src/utils/heroPromptBuilder';
import { analyzeCharacterRasterPixels } from '../src/utils/imageTechnicalCheck';
import { buildLevel1AssetPlan } from '../src/utils/levelAssetPlan';
import {
  evaluateCharacterPosesReadiness,
  evaluateStepRequirements,
} from '../src/utils/stepGating';

function makeCanvasPixels(
  sw: number,
  sh: number,
  fillRect?: { x0: number; y0: number; x1: number; y1: number; alpha: number },
  bgAlpha = 0,
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(sw * sh * 4);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = bgAlpha;
      if (
        fillRect &&
        x >= fillRect.x0 &&
        x < fillRect.x1 &&
        y >= fillRect.y0 &&
        y < fillRect.y1
      ) {
        data[idx] = 32;
        data[idx + 1] = 181;
        data[idx + 2] = 167;
        data[idx + 3] = fillRect.alpha;
      }
    }
  }
  return data;
}

function makeVerifiedMeta(
  pose: PoseKey,
  source: PoseSlotMeta['source'] = 'upload',
): PoseSlotMeta {
  return {
    status: 'verified',
    source,
    identityConfirmed: true,
    updatedAt: new Date().toISOString(),
    technicalCheck: {
      passed: true,
      fileName: `${pose}.png`,
      mimeType: 'image/png',
      width: 512,
      height: 680,
      hasAlpha: true,
      alphaRatio: 0.65,
      aspectOk: true,
      isClipped: false,
      nonEmptyPixels: 4200,
      bounds: {
        minX: 0.2,
        maxX: 0.8,
        minY: 0.1,
        maxY: 0.9,
        widthRatio: 0.6,
        heightRatio: 0.8,
      },
      warnings: [],
      checkedAt: new Date().toISOString(),
    },
  };
}

function installNodeDomStubs() {
  const g = globalThis as unknown as {
    document?: unknown;
    indexedDB?: unknown;
  };
  const prevDoc = g.document;
  const prevIdb = g.indexedDB;
  g.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => null,
      toDataURL: () => '',
    }),
  };
  g.indexedDB = {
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
                    const r: Record<string, unknown> = {
                      result: undefined,
                      onsuccess: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      if (typeof r.onsuccess === 'function') (r.onsuccess as () => void)();
                      if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                    });
                    return r;
                  },
                  index() {
                    return {
                      getAll() {
                        const r: Record<string, unknown> = {
                          result: [],
                          onsuccess: null,
                          onerror: null,
                        };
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
    g.document = prevDoc;
    g.indexedDB = prevIdb;
  };
}

test('Lesson 2 Prompt Builder generates clean single-pose Russian prompts for Human, Animal, Robot & Fairy without cross-leakage', () => {
  const cases = [
    {
      creatureType: 'Человек',
      hero: 'Кай',
      hairOrHead: 'Короткие взъерошенные волосы',
      clothing: 'Удобная куртка и кеды',
      expectedRegex: /человек/i,
      forbiddenRegex: /робот|лисёнок|чешуя/i,
    },
    {
      creatureType: 'Животное',
      hero: 'Рыжий лисёнок',
      hairOrHead: 'Пушистые ушки',
      clothing: 'Лёгкий жилет с карманами',
      expectedRegex: /животное|лис/i,
      forbiddenRegex: /робот|антенна|человек/i,
    },
    {
      creatureType: 'Робот',
      hero: 'Робот-разведчик Бип',
      hairOrHead: 'Антенна со светящимся шариком',
      clothing: 'Шерстяная шёрстка / корпус без одежды',
      expectedRegex: /робот/i,
      forbiddenRegex: /мальчик \/ юноша|девочка \/ девушка/i,
    },
    {
      creatureType: 'Сказочное существо',
      hero: 'Хранительница звёзд',
      hairOrHead: 'Длинные волосы / коса',
      clothing: 'Плащ путешественника',
      expectedRegex: /сказоч/i,
      forbiddenRegex: /робот/i,
    },
  ];

  for (const c of cases) {
    const project = createNewProject('Алиса', 'Смирнова');
    project.gameBrief.hero = c.hero;
    project.gameBrief.visualStyle = 'Яркий мультфильм 2D';
    project.gameBrief.moodPalette = 'Радостное и лёгкое приключение';
    project.gameBrief.world = 'Волшебный лес';
    project.gameBrief.heroAppearance = {
      ...createDefaultHeroAppearance(),
      creatureType: c.creatureType,
      roleTrait: 'Смелый исследователь',
      hairOrHead: c.hairOrHead,
      clothing: c.clothing,
      standoutDetail: 'Светящийся рюкзак-ранец',
      moodExpression: 'Смелый и уверенный',
    };

    const runAPrompt = buildSinglePoseRussianPrompt(
      project.gameBrief,
      project.gameBrief.heroAppearance,
      'runA',
      false,
    );
    const runBPrompt = buildSinglePoseRussianPrompt(
      project.gameBrief,
      project.gameBrief.heroAppearance,
      'runB',
      false,
    );

    assert.notEqual(
      runAPrompt,
      runBPrompt,
      'Run A and Run B prompts must instruct distinct step phases',
    );
    assert.match(runAPrompt, /одна поза|одно изображение/i);
    assert.match(runAPrompt, /сетку 2×2|коллаж/i);
    assert.match(runAPrompt, /однотонный светлый фон/i);

    for (const pose of POSE_GUIDE_ORDER) {
      const prompt = buildSinglePoseRussianPrompt(
        project.gameBrief,
        project.gameBrief.heroAppearance,
        pose,
        pose !== 'idle',
      );
      assert.equal(
        /\[[^\]]*\]/.test(prompt),
        false,
        `No empty/raw brackets allowed in ${pose} prompt`,
      );
      assert.equal(
        /undefined|null/i.test(prompt),
        false,
        `No undefined/null in ${pose} prompt`,
      );
      assert.match(prompt, c.expectedRegex);
      assert.equal(
        c.forbiddenRegex.test(prompt),
        false,
        `Unexpected leaked trait in ${c.creatureType} ${pose} prompt`,
      );
    }
  }
});

test('Hero prompt signature detects Game Brief edits without deleting verified poses', () => {
  const project = createNewProject('Тимур', 'Орлов');
  project.gameBrief.hero = 'Кот-путешественник';
  const sigBefore = computeHeroPromptSignature(
    project.gameBrief,
    project.gameBrief.heroAppearance,
  );

  project.runnerGame.character.poses = {
    idle: 'blob:idle-1',
    runA: 'blob:runA-1',
    runB: 'blob:runB-1',
    jump: 'blob:jump-1',
    fall: '',
  };
  project.runnerGame.character.poseWorkflow = {
    idle: makeVerifiedMeta('idle'),
    runA: makeVerifiedMeta('runA'),
    runB: makeVerifiedMeta('runB'),
    jump: makeVerifiedMeta('jump'),
    fall: { status: 'todo' },
  };
  project.runnerGame.character.lastPromptSignature = sigBefore;

  // Edit Brief appearance -> signature changes, verified poses stay untouched
  project.gameBrief.heroAppearance = {
    ...createDefaultHeroAppearance(),
    creatureType: 'Животное',
    clothing: 'Новый синий плащ',
  };
  const sigAfter = computeHeroPromptSignature(
    project.gameBrief,
    project.gameBrief.heroAppearance,
  );
  assert.notEqual(sigAfter, sigBefore);
  assert.equal(project.runnerGame.character.poseWorkflow?.idle?.status, 'verified');
  assert.equal(project.runnerGame.character.poses.idle, 'blob:idle-1');
});

test('Pixel verification detects empty images, opaque backgrounds, clipped sprites, tiny resolutions, and size drift', () => {
  // 1. Empty transparent image -> fail
  const emptyData = makeCanvasPixels(100, 100, undefined, 0);
  const emptyRes = analyzeCharacterRasterPixels(emptyData, 100, 100, 512, 512, {
    fileName: 'empty.png',
    mimeType: 'image/png',
  });
  assert.equal(emptyRes.passed, false);
  assert.match(emptyRes.warnings.join(' '), /пустое/i);

  // 2. Opaque white background -> fail (!hasAlpha)
  const opaqueData = makeCanvasPixels(100, 100, { x0: 25, y0: 15, x1: 75, y1: 85, alpha: 255 }, 255);
  const opaqueRes = analyzeCharacterRasterPixels(opaqueData, 100, 100, 512, 512, {
    fileName: 'white-bg.jpg',
    mimeType: 'image/jpeg',
  });
  assert.equal(opaqueRes.passed, false);
  assert.equal(opaqueRes.hasAlpha, false);
  assert.match(opaqueRes.warnings.join(' '), /не прозрачный/i);

  // 3. Clipped character touching edges -> fail (isClipped)
  const clippedData = makeCanvasPixels(100, 100, { x0: 0, y0: 0, x1: 100, y1: 100, alpha: 255 }, 0);
  // Carve transparent window so hasAlpha >= 0.05 while borders stay opaque
  for (let y = 10; y < 30; y++) {
    for (let x = 10; x < 45; x++) {
      clippedData[(y * 100 + x) * 4 + 3] = 0;
    }
  }
  const clippedRes = analyzeCharacterRasterPixels(clippedData, 100, 100, 512, 512, {
    fileName: 'clipped.png',
    mimeType: 'image/png',
  });
  assert.equal(clippedRes.passed, false);
  assert.equal(clippedRes.isClipped, true);
  assert.match(clippedRes.warnings.join(' '), /обрезан/i);

  // 4. Tiny dimensions -> fail
  const cleanPixels = makeCanvasPixels(100, 100, { x0: 25, y0: 12, x1: 75, y1: 88, alpha: 255 }, 0);
  const tinyRes = analyzeCharacterRasterPixels(cleanPixels, 100, 100, 64, 64, {
    fileName: 'tiny.png',
    mimeType: 'image/png',
  });
  assert.equal(tinyRes.passed, false);
  assert.match(tinyRes.warnings.join(' '), /маленький/i);

  // 5. Clean centered transparent PNG -> pass with tight bounds
  const goodRes = analyzeCharacterRasterPixels(cleanPixels, 100, 100, 512, 680, {
    fileName: 'hero-idle.png',
    mimeType: 'image/png',
  });
  assert.equal(goodRes.passed, true);
  assert.equal(goodRes.hasAlpha, true);
  assert.equal(goodRes.isClipped, false);
  assert.ok(goodRes.bounds && goodRes.bounds.heightRatio > 0.7);
  assert.equal(goodRes.scaleWarning, undefined);

  // 6. Scale mismatch warning against sibling pose
  const smallHeroPixels = makeCanvasPixels(100, 100, { x0: 40, y0: 40, x1: 60, y1: 60, alpha: 255 }, 0);
  const smallVsLarge = analyzeCharacterRasterPixels(smallHeroPixels, 100, 100, 512, 680, {
    fileName: 'hero-runB.png',
    mimeType: 'image/png',
    referenceBoundsList: [{ widthRatio: 0.5, heightRatio: 0.76 }],
  });
  assert.equal(smallVsLarge.passed, true);
  assert.ok(
    smallVsLarge.scaleWarning,
    'Noticeable scale difference across poses should emit scaleWarning',
  );
});

test('Lesson 2 step gating blocks copy-only, errors, and unverified presets; allows 4 verified base poses, verified studio preset, or explicit 1-pose mode', () => {
  const step = MISSION_02_V3.steps.find((s) => s.id === 'm2-s5-motion-check')!;
  const project = createNewProject('Милана', 'Котова');

  // Empty -> false
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, step).canAdvance, false);

  // Copying/saving prompt alone -> STILL false
  project.missions['mission-02'].steps[step.id] = {
    stepId: step.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { promptCopied: true },
    updatedAt: new Date().toISOString(),
  };
  project.prompts.push({
    id: 'p-1',
    missionId: 'mission-02',
    targetType: 'character',
    title: 'Поза героя',
    fields: {},
    finalText: 'test prompt',
    generatorService: 'flow',
    note: '',
    createdAt: new Date().toISOString(),
  });
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, step).canAdvance, false);

  // Partial poses (3 of 4) -> false
  project.runnerGame.character.poses = {
    idle: 'blob:idle',
    runA: 'blob:runA',
    runB: 'blob:runB',
    jump: '',
    fall: '',
  };
  const workflow: Partial<Record<PoseKey, PoseSlotMeta>> = {
    idle: makeVerifiedMeta('idle'),
    runA: makeVerifiedMeta('runA'),
    runB: makeVerifiedMeta('runB'),
    jump: { status: 'todo' },
    fall: { status: 'todo' },
  };
  project.runnerGame.character.poseWorkflow = workflow;
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, step).canAdvance, false);

  // 4 poses without Fall satisfy Base evaluateCharacterPosesReadiness, yet m2-s5-motion-check blocks until Fall is also ready
  project.runnerGame.character.poses.jump = 'blob:jump';
  workflow.jump = makeVerifiedMeta('jump');
  assert.equal(evaluateCharacterPosesReadiness(project, project.missions['mission-02'].steps[step.id]).canAdvance, true);
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, step).canAdvance, false);

  // Adding verified Fall unlocks m2-s5-motion-check
  project.runnerGame.character.poses.fall = 'blob:fall';
  workflow.fall = makeVerifiedMeta('fall');
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, step).canAdvance, true);

  // Failing re-upload (needs_bg_removal on Jump) keeps readiness blocked until fixed
  workflow.jump = {
    status: 'needs_bg_removal',
    errorMessage: 'Фон не прозрачный',
  };
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, step).canAdvance, false);

  // Restore Jump verified -> PRO mode also passes with Fall verified
  workflow.jump = makeVerifiedMeta('jump');
  project.experienceMode = 'pro';
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, step).canAdvance, true);
  workflow.fall = { status: 'todo' };
  project.runnerGame.character.poses.fall = '';
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, step).canAdvance, false);

  // Studio preset verified flow
  const studioProject = createNewProject('Лев', 'Самойлов');
  const preset = NEUTRAL_HERO_PRESETS[0];
  studioProject.runnerGame.character.presetId = preset.id;
  studioProject.runnerGame.character.poses = { ...preset.poses };
  studioProject.runnerGame.character.poseWorkflow = {
    idle: makeVerifiedMeta('idle', 'studio-preset'),
    runA: makeVerifiedMeta('runA', 'studio-preset'),
    runB: makeVerifiedMeta('runB', 'studio-preset'),
    jump: makeVerifiedMeta('jump', 'studio-preset'),
    fall: makeVerifiedMeta('fall', 'studio-preset'),
  };
  assert.equal(evaluateCharacterPosesReadiness(studioProject).canAdvance, true);

  // Explicit single-pose fallback mode -> unlocks Base pose checklist using Idle
  const fallbackProject = createNewProject('Вера', 'Ильина');
  fallbackProject.runnerGame.character.singlePoseMode = true;
  fallbackProject.runnerGame.character.poses = {
    idle: 'blob:idle-only',
    runA: 'blob:idle-only',
    runB: 'blob:idle-only',
    jump: 'blob:idle-only',
    fall: '',
  };
  fallbackProject.runnerGame.character.poseWorkflow = {
    idle: makeVerifiedMeta('idle', 'single-pose'),
    runA: makeVerifiedMeta('runA', 'single-pose'),
    runB: makeVerifiedMeta('runB', 'single-pose'),
    jump: makeVerifiedMeta('jump', 'single-pose'),
    fall: { status: 'todo' },
  };
  assert.equal(evaluateCharacterPosesReadiness(fallbackProject).canAdvance, true);
});

test('ZIP export/import and reload normalization preserve all 5 poses, poseWorkflow metadata, and singlePoseMode', async () => {
  const restoreStubs = installNodeDomStubs();
  try {
    const proj = createNewProject('Кирилл', 'Павлов');
    proj.runnerGame.character.singlePoseMode = false;
    proj.runnerGame.character.lastPromptSignature = 'sig-hero-v1';
    proj.runnerGame.character.poses = {
      idle: 'blob:asset-idle',
      runA: 'blob:asset-runa',
      runB: 'blob:asset-runb',
      jump: 'blob:asset-jump',
      fall: '',
    };
    proj.runnerGame.character.poseWorkflow = {
      idle: { ...makeVerifiedMeta('idle'), promptSignature: 'sig-hero-v1' },
      runA: { ...makeVerifiedMeta('runA'), promptSignature: 'sig-hero-v1' },
      runB: { ...makeVerifiedMeta('runB'), promptSignature: 'sig-hero-v1' },
      jump: { ...makeVerifiedMeta('jump'), promptSignature: 'sig-hero-v1' },
      fall: { status: 'prompt_ready', promptSignature: 'sig-hero-v1' },
    };

    const normalized = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
    assert.equal(normalized.runnerGame.character.lastPromptSignature, 'sig-hero-v1');
    assert.equal(normalized.runnerGame.character.poseWorkflow?.runA?.status, 'verified');
    assert.equal(normalized.runnerGame.character.poseWorkflow?.fall?.status, 'prompt_ready');

    const { blob } = await buildProjectZipBlob(proj);
    const parsed = await inspectProjectZip(
      new File([await blob.arrayBuffer()], 'lesson2-poses.zip', { type: 'application/zip' }),
    );
    assert.equal(parsed.project.runnerGame.character.poses.idle, 'blob:asset-idle');
    assert.equal(parsed.project.runnerGame.character.poses.runB, 'blob:asset-runb');
    assert.equal(parsed.project.runnerGame.character.poseWorkflow?.jump?.status, 'verified');
    assert.equal(
      parsed.project.runnerGame.character.poseWorkflow?.fall?.promptSignature,
      'sig-hero-v1',
    );
    assert.equal(parsed.project.runnerGame.character.lastPromptSignature, 'sig-hero-v1');
  } finally {
    restoreStubs();
  }
});

test('Level 1 Asset Plan builds mandatory & bonus checklists from Brief without inflating ReCoins economy', () => {
  const proj = createNewProject('Даша', 'Фролова');
  proj.gameBrief.item = 'Волшебные звёздочки';
  proj.gameBrief.obstacle = 'Острые камни';
  proj.runnerGame.themeId = 'space';
  // Clear level 1 items/obstacles to verify incomplete transitions
  proj.runnerGame.levels[0].collectibleRefs = [];
  proj.runnerGame.levels[0].obstacleRefs = [];

  let plan = buildLevel1AssetPlan(proj);
  assert.equal(plan.mandatoryTasks.length, 5);
  assert.equal(plan.bonusTasks.length, 4);
  assert.equal(plan.allMandatoryReady, false);
  assert.match(plan.nextContextualHint, /4 базовые позы/i);

  // Fill hero poses -> hint moves to collectible from Brief
  proj.runnerGame.character.poses = {
    idle: 'blob:i',
    runA: 'blob:ra',
    runB: 'blob:rb',
    jump: 'blob:j',
    fall: '',
  };
  plan = buildLevel1AssetPlan(proj);
  assert.match(plan.nextContextualHint, /Волшебные звёздочки/i);

  // Fill collectible -> hint moves to obstacle
  proj.runnerGame.levels[0].collectibleRefs = [plan.recommendedCollectibles[0].ref];
  plan = buildLevel1AssetPlan(proj);
  assert.match(plan.nextContextualHint, /Острые камни/i);

  // Fill obstacle -> hint moves to ground -> portal -> allMandatoryReady!
  proj.runnerGame.levels[0].obstacleRefs = [plan.recommendedObstacles[0].ref];
  plan = buildLevel1AssetPlan(proj);
  assert.match(plan.nextContextualHint, /поверхность/i);

  proj.runnerGame.levels[0].groundRef = plan.recommendedGrounds[0].ref;
  plan = buildLevel1AssetPlan(proj);
  assert.match(plan.nextContextualHint, /портал/i);

  proj.runnerGame.levels[0].portalRef = plan.recommendedPortals[0].ref;
  plan = buildLevel1AssetPlan(proj);
  assert.equal(plan.allMandatoryReady, true);
  assert.match(plan.nextContextualHint, /Бонус для быстрых/i);

  // Adding bonus items / enemy / fall pose completes bonus tasks without changing ReCoins
  const coinsBefore = proj.coins.balance;
  proj.runnerGame.levels[0].collectibleRefs.push(plan.recommendedCollectibles[1].ref);
  proj.runnerGame.levels[0].obstacleRefs.push(plan.recommendedObstacles[1].ref);
  proj.runnerGame.levels[0].enemyRefs = [plan.recommendedEnemies[0].ref];
  proj.runnerGame.character.poses.fall = 'blob:fall';
  plan = buildLevel1AssetPlan(proj);
  assert.ok(plan.bonusTasks.every((b) => b.done), 'All 4 bonus tasks mark done when selected');
  assert.match(plan.nextContextualHint, /Play Preview/i);
  assert.equal(proj.coins.balance, coinsBefore, 'Bonus Level 1 items must never award extra ReCoins');
  assert.equal(
    STAGE_REWARDS.m1BriefMoodboard.amount +
      STAGE_REWARDS.m1HeroChecked.amount +
      STAGE_REWARDS.m1StartScreenCheckpoint.amount,
    15,
  );
});
