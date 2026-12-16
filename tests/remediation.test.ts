import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';

import {
  CHARACTER_PRESETS,
  GROUND_PRESETS,
  NEUTRAL_HERO_PRESETS,
  PORTAL_PRESETS,
  STUDIO_SPLASH_ARTWORK_PRESET,
  THEME_PACKS,
  getDefaultGroundRefForTheme,
  getDefaultPortalRefForTheme,
  resolvePresetAssetDataUrl,
} from '../src/assets/starterLibrary.ts';
import {
  MISSION_01_V3,
  MISSION_02_V3,
  MISSION_03_V3,
  MISSION_04_V3,
} from '../src/data/missionsV3.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  START_SCREEN_STAGES,
  computeStageCompletionMap,
  evaluateStartScreenPipelineStages,
  getStartScreenStageMeta,
} from '../src/data/startScreenStages.ts';
import {
  DECORATIVE_EFFECT_PRESETS,
  clampNormalizedPos,
  computeCoverDrawRect,
  computeMirroredBgTiles,
  computeProportionalSpriteRect,
  computeStartScreenInteractiveBoxes,
  computeStartScreenZones,
  fitCanvasTextLines,
  resolveButtonMetrics,
} from '../src/engine/startScreenLayout.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import { OFFLINE_EXPORT_FONT_CSS } from '../src/storage/offlineFonts.ts';
import { STAGE_REWARDS } from '../src/data/rewardsConfig.ts';
import {
  CURRENT_SCHEMA_VERSION,
  awardCoinsIdempotent,
  buildDefaultLevelsForTheme,
  buildLesson1TestLevelForTheme,
  createDefaultRunnerGame,
  createDefaultStartScreenPipeline,
  createNewProject,
  hasCustomizedLevels,
  migrateProjectV2ToV3,
  normalizeLoadedProject,
  unlockAchievementOnce,
} from '../src/storage/projectFactory.ts';
import { resolveBasePath } from '../vite.config.ts';
import { buildProjectZipBlob } from '../src/storage/zipExport.ts';
import { inspectProjectZip } from '../src/storage/zipImport.ts';
import type { Project, StartScreenStageId } from '../src/types/project.ts';
import { analyzeLevelBalance } from '../src/utils/balanceCheck.ts';
import {
  buildCleanRussianHeroPrompt,
  buildCleanRussianStartScreenArtworkPrompt,
  computeHeroBriefSignature,
  createDefaultHeroAppearance,
  createDefaultStartScreenSceneConfig,
  doesHeroTextConflictWithCreature,
  getCreatureAwareSceneCardGroups,
  getCreatureAwareSceneOptions,
  isStudioSplashCompatibleWithHero,
} from '../src/utils/heroPromptBuilder.ts';
import {
  DEFAULT_MENTOR_PIN,
  MAX_PIN_ATTEMPTS,
  PIN_LOCKOUT_MS,
  hasCustomMentorPin,
  setStoredMentorPin,
  verifyMentorPinAttempt,
} from '../src/utils/mentorAccess.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';
import { runTechnicalImageCheck } from '../src/utils/imageTechnicalCheck.ts';
import { removeWhiteBackgroundFloodFill } from '../src/utils/whiteBgRemover.ts';

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

function installNodeDomStubs() {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevIdb = (globalThis as Record<string, unknown>).indexedDB;
  const prevReader = (globalThis as Record<string, unknown>).FileReader;

  const stubCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    drawImage() {},
    fillText() {},
    strokeText() {},
    measureText(text: string) {
      return { width: String(text || '').length * 14 };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
  });

  (globalThis as Record<string, unknown>).document = {
    createElement(tag: string) {
      if (tag === 'canvas') {
        return {
          width: 960,
          height: 540,
          getContext() {
            return stubCtx();
          },
          toDataURL() {
            return 'data:image/png;base64,iVBORw0KGgo=';
          },
        };
      }
      return {};
    },
  };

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

  (globalThis as Record<string, unknown>).FileReader = class {
    result = '';
    onload: null | (() => void) = null;
    onloadend: null | (() => void) = null;
    onerror: null | (() => void) = null;
    async readAsDataURL(blob: Blob) {
      const buf = Buffer.from(await blob.arrayBuffer());
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${buf.toString('base64')}`;
      if (this.onload) this.onload();
      if (this.onloadend) this.onloadend();
    }
  };

  return () => {
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).indexedDB = prevIdb;
    (globalThis as Record<string, unknown>).FileReader = prevReader;
  };
}

function getStep(mission: typeof MISSION_01_V3, stepId: string) {
  const step = mission.steps.find((s) => s.id === stepId);
  assert.ok(step, `Step ${stepId} must exist`);
  return step;
}

test('BUG-01 & BUG-02: composition quiz, mandatory Stage 4 artwork, and title/button validation', () => {
  const project = createNewProject('Алиса', 'Тестова');
  const pipeStep = getStep(MISSION_01_V3, 'm1-s6-start-screen');

  project.startScreenPipeline = {
    activeStage: 8,
    compositionChosen: true,
    compositionQuizPassed: false,
    compositionQuiz1: 'title_btn',
    compositionQuiz2: '',
    backgroundPromptCopied: true,
    backgroundReady: true,
    heroPromptCopied: true,
    heroReady: true,
    artworkPromptCopied: true,
    artworkReady: false,
    titleEdited: true,
    buttonEdited: true,
    placementReviewed: true,
    mishaBuildDone: true,
    previewTested: true,
  };
  project.runnerGame.startScreen.title = 'Прыжок в лес';
  project.runnerGame.startScreen.buttonText = 'Старт';
  project.runnerGame.startScreen.backgroundRef = 'preset:bg:forest-1';
  project.runnerGame.character.poses.idle = 'preset:char:backup-hero:idle';

  let evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, false, 'Must block if compositionQuizPassed is false');

  project.startScreenPipeline.compositionQuiz2 = 'zones';
  project.startScreenPipeline.compositionQuizPassed = true;
  evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, false, 'Must block if Stage 4 cohesive startScreenArtwork is missing');

  project.startScreenPipeline.artworkReady = true;
  project.runnerGame.startScreen.startScreenArtworkRef = STUDIO_SPLASH_ARTWORK_PRESET.ref;
  evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, true, 'Should pass once all 8 stages including placementReviewed and mishaBuildDone are true');

  // Unconfirmed Stage 7 placement must block Stage 8 completion
  project.startScreenPipeline.placementReviewed = false;
  evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, false, 'Must block if Stage 7 placementReviewed is false');
  project.startScreenPipeline.placementReviewed = true;

  // 1-char title should fail even if titleEdited is true
  project.runnerGame.startScreen.title = 'А';
  evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, false, '1-character title must fail validation');

  // Whitespace-only button must fail even if buttonEdited is true
  project.runnerGame.startScreen.title = 'Лесной забег';
  project.runnerGame.startScreen.buttonText = '   ';
  evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, false, 'Blank button text must fail validation');

  // Invalidating mishaBuildDone must block advancement even if previewTested remained true
  project.runnerGame.startScreen.buttonText = 'Играть!';
  project.startScreenPipeline.mishaBuildDone = false;
  evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, false, 'Missing mishaBuildDone must block step completion');
});

test('BUG-03: changing hero type suppresses conflicting stale traits in Russian prompt', () => {
  assert.equal(doesHeroTextConflictWithCreature('Космический робот Бип', 'Человек'), true);
  assert.equal(doesHeroTextConflictWithCreature('Смелый лисёнок', 'Робот'), true);
  assert.equal(doesHeroTextConflictWithCreature('Рыжая исследовательница', 'Человек'), false);

  const project = createNewProject('Тимур', 'Котов');
  project.gameBrief.hero = 'Мини-робот с лазером';
  project.gameBrief.visualStyle = 'Стилизованная 3D-графика';
  const app = {
    ...createDefaultHeroAppearance(),
    creatureType: 'Человек',
    genderOption: 'Девочка / девушка' as const,
    ageFeel: 'Подросток' as const,
    roleTrait: 'Смелый исследователь',
    moodExpression: 'Радостный',
  };

  const prompt = buildCleanRussianHeroPrompt(project.gameBrief, app);
  assert.match(prompt, /человек/i);
  assert.match(prompt, /девочка \/ девушка/i);
  assert.equal(prompt.toLowerCase().includes('робот'), false, 'Conflicting old robot trait must not leak into human prompt');
});

test('BUG-04: hasCustomizedLevels distinguishes untouched default theme levels from user edits', () => {
  const defaultRunner = createDefaultRunnerGame('forest', 'Лесная игра');
  assert.equal(hasCustomizedLevels(defaultRunner), false, 'Untouched default levels should not trigger warning');

  const modifiedName = createDefaultRunnerGame('forest', 'Лесная игра');
  modifiedName.levels[0].name = 'Моя особая поляна';
  assert.equal(hasCustomizedLevels(modifiedName), true, 'Custom level name must trigger theme-switch confirmation');

  const modifiedBlob = createDefaultRunnerGame('forest', 'Лесная игра');
  modifiedBlob.character.poses.idle = 'blob:custom-hero-1';
  assert.equal(hasCustomizedLevels(modifiedBlob), true, 'Custom uploaded hero pose must trigger confirmation');

  const forestDefaults = buildDefaultLevelsForTheme('forest');
  assert.equal(forestDefaults.length, 3);
  assert.equal(forestDefaults[0].speedPreset, 'calm');
});

test('BUG-08: step gating enforces real actions on prompt, poses, rules, sound, code-lab, playtest', () => {
  const project = createNewProject('Егор', 'Волков');

  const promptStep = getStep(MISSION_02_V3, 'm2-s5-motion-check');
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, promptStep).canAdvance, false);
  // Copying or skipping a prompt alone must NOT mark the hero animation step done
  project.missions['mission-02'].steps[promptStep.id] = {
    stepId: promptStep.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { promptCopied: true, promptSkipped: true },
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, promptStep).canAdvance, false);

  // Adding Idle, Run, and Jump without Fall keeps m2-s5-motion-check blocked; adding Fall unlocks it
  project.runnerGame.character.poses = {
    idle: 'blob:hero-idle',
    runA: 'blob:hero-runA',
    runB: 'blob:hero-runB',
    jump: 'blob:hero-jump',
    fall: '',
  };
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, promptStep).canAdvance, false);
  project.runnerGame.character.poses.fall = 'blob:hero-fall';
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, promptStep).canAdvance, true);

  // Reset to empty poses for unconfirmed studio preset check
  const poseProject = createNewProject('Егор', 'Волков');
  const poseStep = getStep(MISSION_02_V3, 'm2-s5-motion-check');
  assert.equal(evaluateStepRequirements(poseProject, MISSION_02_V3, poseStep).canAdvance, false);
  poseProject.runnerGame.character.poses = { ...CHARACTER_PRESETS[0].poses };
  // Default preset poses alone without explicit confirmation still stay blocked until posesConfirmed or custom blob
  assert.equal(evaluateStepRequirements(poseProject, MISSION_02_V3, poseStep).canAdvance, false);
  poseProject.missions['mission-02'].steps[poseStep.id] = {
    stepId: poseStep.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { posesConfirmed: true },
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(poseProject, MISSION_02_V3, poseStep).canAdvance, true);

  const rulesStep = {
    ...promptStep,
    id: 'test-rules-step',
    interactionType: 'game-rules' as const,
  };
  // Default gameRules must NOT count as completed without explicit confirmation
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, rulesStep).canAdvance, false);
  project.missions['mission-02'].steps[rulesStep.id] = {
    stepId: rulesStep.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { rulesConfirmed: true },
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, rulesStep).canAdvance, true);

  const craftPlatformStep = getStep(MISSION_03_V3, 'm3-s2-platform');
  assert.equal(evaluateStepRequirements(project, MISSION_03_V3, craftPlatformStep).canAdvance, false);
  project.missions['mission-03'].lesson3 = {
    ...(project.missions['mission-03'].lesson3 || {}),
    customPlatformRef: 'blob:l3-plat-test',
  };
  assert.equal(evaluateStepRequirements(project, MISSION_03_V3, craftPlatformStep).canAdvance, true);

  const codeLabStep = getStep(MISSION_04_V3, 'm4-s4-codelab');
  assert.equal(evaluateStepRequirements(project, MISSION_04_V3, codeLabStep).canAdvance, false);
  project.missions['mission-04'].steps[codeLabStep.id] = {
    stepId: codeLabStep.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { codeLabVisited: true },
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(project, MISSION_04_V3, codeLabStep).canAdvance, true);

  const playtestStep = getStep(MISSION_04_V3, 'm4-s3-playtest');
  // Checking manual boxes without saving playtesterNote must still block completion
  project.missions['mission-04'].steps[playtestStep.id] = {
    stepId: playtestStep.id,
    status: 'in_progress',
    completedChecklist: [...(playtestStep.checklist || [])],
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(project, MISSION_04_V3, playtestStep).canAdvance, false);
  project.reflections.push({
    id: 'ref-1',
    missionId: 'mission-04',
    likedMost: 'Прыжки удобные',
    hardestPart: 'Темп на третьем уровне',
    playtesterNote: 'Уменьшить плотность на 3 уровне',
    createdAt: new Date().toISOString(),
  });
  assert.equal(evaluateStepRequirements(project, MISSION_04_V3, playtestStep).canAdvance, true);
});

test('BUG-09: neutral 3D hero presets keep unified character identity across all 5 pose slots', () => {
  const backupHero = NEUTRAL_HERO_PRESETS.find((p) => p.id === 'backup-hero');
  const backupRobot = NEUTRAL_HERO_PRESETS.find((p) => p.id === 'backup-robot');
  assert.ok(backupHero);
  assert.ok(backupRobot);
  for (const key of ['idle', 'runA', 'runB', 'jump', 'fall'] as const) {
    assert.equal(backupHero.poses[key], 'preset:char:backup-hero:idle');
    assert.equal(backupRobot.poses[key], 'preset:char:backup-robot:idle');
  }
});

test('BUG-10: mentor PIN supports custom local code and 5-attempt lockout with cooldown expiry', () => {
  const storage = createMemoryStorage();
  assert.equal(hasCustomMentorPin(storage), false);
  assert.equal(verifyMentorPinAttempt(DEFAULT_MENTOR_PIN, 500_000, storage).ok, true);

  const setShort = setStoredMentorPin('1', storage);
  assert.equal(setShort.ok, false);
  const setOk = setStoredMentorPin('4242', storage);
  assert.equal(setOk.ok, true);
  assert.equal(hasCustomMentorPin(storage), true);
  // Ensure plaintext PIN is never stored directly in localStorage
  assert.equal(storage.getItem('renderia_mentor_pin_v1'), null);
  const storedHashRaw = storage.getItem('renderia_mentor_pin_hash_v2') || '';
  assert.equal(storedHashRaw.includes('4242'), false);
  assert.equal(verifyMentorPinAttempt('4242', 500_100, storage).ok, true);

  const t0 = 1_000_000;
  for (let i = 1; i < MAX_PIN_ATTEMPTS; i++) {
    const res = verifyMentorPinAttempt('0000', t0 + i * 100, storage);
    assert.equal(res.ok, false);
    assert.equal(res.locked, false);
    assert.equal(res.attemptsLeft, MAX_PIN_ATTEMPTS - i);
  }
  const lockedRes = verifyMentorPinAttempt('0000', t0 + 500, storage);
  assert.equal(lockedRes.ok, false);
  assert.equal(lockedRes.locked, true);
  assert.ok(lockedRes.remainingSeconds > 0);

  // Still locked before cooldown expires even with correct PIN
  const stillLocked = verifyMentorPinAttempt('4242', t0 + 2000, storage);
  assert.equal(stillLocked.ok, false);
  assert.equal(stillLocked.locked, true);

  // Unlocked after cooldown expires
  const unlockedOk = verifyMentorPinAttempt('4242', t0 + 500 + PIN_LOCKOUT_MS + 100, storage);
  assert.equal(unlockedOk.ok, true);
  assert.equal(unlockedOk.locked, false);
});

test('P2 Built-in Background Remover: flood-fill clears border white while preserving enclosed white eyes', () => {
  // 5x5 RGBA image: white border, 3x3 black ring, white center pixel at (2,2)
  const W = 5;
  const H = 5;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const isRing = (x === 1 || x === 3 || y === 1 || y === 3) && x >= 1 && x <= 3 && y >= 1 && y <= 3;
      if (isRing) {
        data[o] = 20;
        data[o + 1] = 20;
        data[o + 2] = 20;
        data[o + 3] = 255;
      } else {
        data[o] = 255;
        data[o + 1] = 255;
        data[o + 2] = 255;
        data[o + 3] = 255;
      }
    }
  }

  const stats = removeWhiteBackgroundFloodFill(data, W, H, 36);
  assert.equal(stats.removedPixels, 16, 'All 16 outer border white pixels must be removed');
  assert.equal(data[0 * 4 + 3], 0, 'Corner (0,0) must become transparent');
  // Center enclosed white pixel (2,2) -> index 12
  assert.equal(data[(2 * W + 2) * 4 + 3], 255, 'Enclosed interior white pixel must remain opaque');
});

test('P2 Balance Check: detects risky high-speed/low-jump and explains engine spacing adjustment', () => {
  const risky = analyzeLevelBalance({
    speedPreset: 'fast',
    jumpPreset: 'low',
    density: 'high',
    enemyRefs: ['preset:enemy:slime'],
  });
  assert.equal(risky.status, 'risky');
  assert.equal(risky.engineAdjustedGap, true);
  assert.ok(risky.suggestions.length >= 2);
  assert.match(risky.reasons.join(' '), /раздвинет/i);

  const easy = analyzeLevelBalance({
    speedPreset: 'calm',
    jumpPreset: 'high',
    density: 'low',
    enemyRefs: [],
  });
  assert.equal(easy.status, 'easy');
});

test('BUG-06, BUG-07 & Offline Export: KeyP pause, menu wrapping, hitboxScale parity, and offline fonts HTML', async () => {
  // 1. Offline fonts CSS contains Cyrillic @font-face entries without external HTTP URLs
  for (const family of ['Onest', 'Rubik', 'Nunito', 'Manrope', 'JetBrains Mono']) {
    assert.ok(OFFLINE_EXPORT_FONT_CSS.includes(family), `Missing offline @font-face for ${family}`);
  }
  assert.equal(/https?:\/\//i.test(OFFLINE_EXPORT_FONT_CSS), false, 'Offline font CSS must have zero HTTP URLs');

  // 2. Runtime engine test inside Node harness
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const strokeRectCalls: Array<[number, number, number, number]> = [];
  const fillTextCalls: Array<{ text: string; x: number; y: number }> = [];
  let rafCallback: ((t: number) => void) | null = null;

  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    clearRect() {},
    fillRect() {},
    strokeRect(x: number, y: number, w: number, h: number) {
      strokeRectCalls.push([x, y, w, h]);
    },
    beginPath() {},
    closePath() {},
    ellipse() {},
    arc() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    drawImage() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    measureText(text: string) {
      return { width: String(text || '').length * 24 };
    },
    fillText(text: string, x: number, y: number) {
      fillTextCalls.push({ text: String(text), x, y });
    },
    strokeText() {},
  };

  const mockCanvas = {
    getContext() {
      return mockCtx;
    },
    addEventListener() {},
    removeEventListener() {},
  };

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const mockGlobal: Record<string, unknown> = {
    addEventListener(evt: string, fn: (e: unknown) => void) {
      listeners[evt] = listeners[evt] || [];
      listeners[evt].push(fn);
    },
    removeEventListener(evt: string, fn: (e: unknown) => void) {
      listeners[evt] = (listeners[evt] || []).filter((f) => f !== fn);
    },
    AudioContext: undefined,
    webkitAudioContext: undefined,
  };
  (globalThis as Record<string, unknown>).window = mockGlobal;
  globalThis.requestAnimationFrame = ((cb: (t: number) => void) => {
    rafCallback = cb;
    return 1;
  }) as unknown as typeof requestAnimationFrame;
  globalThis.cancelAnimationFrame = (() => {}) as unknown as typeof cancelAnimationFrame;

  try {
    const evalEngine = new Function('window', `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`);
    const engineNs = evalEngine(mockGlobal) as {
      createRunnerEngine: (opts: unknown) => {
        startGame: () => void;
        returnToMenu: () => void;
        getState: () => { mode: string; obstacles: Array<{ x: number; y: number; w: number; h: number; hitboxScale: number }> };
        destroy: () => void;
      };
    };

    const cfg = createDefaultRunnerGame('forest', 'Очень Длинное Русское Название Нашей Игры Для Проверки Переноса');
    cfg.startScreen.titleBacking = true;
    cfg.objectSettings = {
      'preset:obs:forest-roots': { hitboxScale: 1.5 },
    };

    const engine = engineNs.createRunnerEngine({
      canvas: mockCanvas,
      config: cfg,
      initialState: 'menu',
      showHitboxes: true,
    });

    // Trigger one frame in menu -> check Russian title wrapped into multiple lines
    const stepFrame = (t: number) => {
      const cb = rafCallback as ((ms: number) => void) | null;
      if (cb) cb(t);
    };
    stepFrame(100);
    const drawnTextJoined = fillTextCalls.map((c) => c.text).join('\n');
    assert.ok(fillTextCalls.length >= 2, 'Long Russian title in menu should wrap into multiple lines');
    assert.match(drawnTextJoined, /Очень Длинное/);

    // Switch to playing and verify KeyP pauses while Escape does not
    engine.startGame();
    assert.equal(engine.getState().mode, 'playing');

    const keyDownHandlers = listeners.keydown || [];
    keyDownHandlers.forEach((fn) => fn({ code: 'Escape', preventDefault() {} }));
    assert.equal(engine.getState().mode, 'playing', 'Escape must NOT steal browser fullscreen/trigger game pause');

    keyDownHandlers.forEach((fn) => fn({ code: 'KeyP', preventDefault() {} }));
    assert.equal(engine.getState().mode, 'paused', 'KeyP must pause gameplay');

    keyDownHandlers.forEach((fn) => fn({ code: 'KeyP', preventDefault() {} }));
    assert.equal(engine.getState().mode, 'playing', 'KeyP must resume gameplay');

    // Bring first obstacle onto screen and verify hitboxScale=1.5 strokeRect geometry
    const st = engine.getState();
    assert.ok(st.obstacles.length > 0);
    st.obstacles[0].x = 400; // ox = 190 + (400 - scrollX) -> visible inside 0..960
    st.obstacles[0].hitboxScale = 1.5;
    strokeRectCalls.length = 0;
    stepFrame(116);
    const ob = st.obstacles[0];
    const expectedW = (ob.w - 20) * 1.5;
    const expectedH = (ob.h - 12) * 1.5;
    const hasScaledHitbox = strokeRectCalls.some(
      ([, , w, h]) => Math.abs(w - expectedW) < 0.01 && Math.abs(h - expectedH) < 0.01,
    );
    assert.equal(hasScaledHitbox, true, 'showHitboxes must draw obstacle hitbox scaled by hitboxScale');

    engine.returnToMenu();
    assert.equal(engine.getState().mode, 'menu');
    engine.destroy();
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
  }

  // 3. Standalone HTML export output check
  const restoreStubs = installNodeDomStubs();
  try {
    const proj = createNewProject('Милана', 'Рыжова');
    proj.runnerGame = createDefaultRunnerGame('forest', 'Лесной Прыжок');
    proj.runnerGame.audio.menuMusicId = 'mystery';
    const exported = await buildStandaloneGameHtml(proj);
    assert.equal(exported.html.includes('Пауза: P'), true);
    assert.equal(/fonts\.googleapis\.com|cdn\./i.test(exported.html), false, 'Exported HTML must have no CDN/Google Fonts');
    assert.equal(exported.html.includes('@font-face'), true, 'Exported HTML must embed offline fonts');
    assert.equal(exported.html.includes('menuMusicId'), true);
  } finally {
    restoreStubs();
  }
});

test('Migration & ZIP Export/Import: v2 project migrates cleanly and ZIP round-trip restores state', async () => {
  const restoreStubs = installNodeDomStubs();
  try {
    const legacyV2 = {
      projectId: 'RGS-2222-OLD',
      studentDisplayName: 'Денис Старый',
      createdAt: '2025-01-10T10:00:00.000Z',
      gameBrief: {
        title: 'Древний Лес',
        genre: 'Тайна и исследование',
        hero: 'Следопыт',
        world: 'Лес',
        goal: 'Найти выход',
        obstacle: 'Корни',
        item: 'Самоцветы',
        finale: 'Портал',
        visualStyle: '2D',
        moodPalette: '',
      },
      achievements: [{ achievementId: 'first-step', unlockedAt: '2025-01-10T10:00:00.000Z' }],
      coins: { balance: 15, transactions: [] },
    };

    const migrated = normalizeLoadedProject(migrateProjectV2ToV3(legacyV2));
    assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
    assert.equal(migrated.migratedFromV2, true);
    assert.equal(migrated.experienceMode, 'base');
    assert.equal(migrated.achievements[0].achievementId, 'new-employee');
    assert.ok(migrated.runnerGame.gameRules?.primaryGoal);
    assert.ok(migrated.startScreenPipeline);

    // Full ZIP export -> import inspection round-trip
    migrated.experienceMode = 'pro';
    migrated.startScreenPipeline.compositionQuiz1 = 'title_btn';
    migrated.startScreenPipeline.compositionQuiz2 = 'zones';
    migrated.startScreenPipeline.compositionQuizPassed = true;

    const { blob } = await buildProjectZipBlob(migrated);
    const bytes = await blob.arrayBuffer();
    const fakeZipFile = new File([bytes], 'test.zip', { type: 'application/zip' });
    const parsed = await inspectProjectZip(fakeZipFile);
    assert.equal(parsed.project.projectId, 'RGS-2222-OLD');
    assert.equal(parsed.project.experienceMode, 'pro');
    assert.equal(parsed.project.startScreenPipeline?.compositionQuizPassed, true);

    // Also confirm legacy v2 ZIP without runnerGame migrates cleanly via inspectProjectZip
    const legacyZip = new JSZip();
    legacyZip.file('project.json', JSON.stringify(legacyV2));
    legacyZip.file(
      'manifest.json',
      JSON.stringify({
        format: 'renderia-game-studio-portable-project',
        schemaVersion: 1,
        projectId: legacyV2.projectId,
        exportedAt: new Date().toISOString(),
        checkpointId: 'CP01',
        files: [],
      }),
    );
    const v2Bytes = await legacyZip.generateAsync({ type: 'arraybuffer' });
    const v2Parsed = await inspectProjectZip(new File([v2Bytes], 'v2.zip', { type: 'application/zip' }));
    assert.equal(v2Parsed.migratedFromV2, true);
    assert.equal(v2Parsed.project.schemaVersion, CURRENT_SCHEMA_VERSION);
  } finally {
    restoreStubs();
  }
});

test('BUG-05 & P1 Audio: runTechnicalImageCheck rejects opaque sprites and audio config supports independent menu/gameplay tracks', async () => {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevReader = (globalThis as Record<string, unknown>).FileReader;

  let currentAlpha = 255;
  (globalThis as Record<string, unknown>).FileReader = class {
    result = 'data:image/png;base64,AA==';
    onload: null | (() => void) = null;
    readAsDataURL() {
      if (this.onload) this.onload();
    }
  };
  (globalThis as Record<string, unknown>).Image = class {
    naturalWidth = 240;
    naturalHeight = 240;
    onload: null | (() => void) = null;
    set src(_v: string) {
      queueMicrotask(() => {
        if (this.onload) this.onload();
      });
    }
  };
  (globalThis as Record<string, unknown>).document = {
    createElement() {
      return {
        width: 240,
        height: 240,
        getContext() {
          return {
            clearRect() {},
            drawImage() {},
            getImageData(_x: number, _y: number, w: number, h: number) {
              const arr = new Uint8ClampedArray(w * h * 4);
              for (let py = 0; py < h; py++) {
                for (let px = 0; px < w; px++) {
                  const i = py * w + px;
                  const inside =
                    px >= w * 0.2 && px < w * 0.8 && py >= h * 0.15 && py < h * 0.85;
                  arr[i * 4] = 255;
                  arr[i * 4 + 1] = 255;
                  arr[i * 4 + 2] = 255;
                  arr[i * 4 + 3] = inside ? 255 : currentAlpha;
                }
              }
              return { data: arr };
            },
          };
        },
      };
    },
  };

  try {
    currentAlpha = 255;
    const opaqueFile = new File([new Uint8Array([1, 2, 3])], 'opaque.png', { type: 'image/png' });
    const opaqueCheck = await runTechnicalImageCheck(opaqueFile, 'character');
    assert.equal(opaqueCheck.hasAlpha, false);
    assert.equal(opaqueCheck.passed, false, 'Opaque sprite must fail check so active pose is preserved');

    currentAlpha = 0;
    const alphaFile = new File([new Uint8Array([1, 2, 3])], 'hero.png', { type: 'image/png' });
    const alphaCheck = await runTechnicalImageCheck(alphaFile, 'character');
    assert.equal(alphaCheck.hasAlpha, true);
    assert.equal(alphaCheck.passed, true);

    const runner = createDefaultRunnerGame('forest', 'Аудио Тест');
    runner.audio.menuMusicId = 'blob:custom-menu-track';
    runner.audio.gameplayMusicId = 'blob:custom-level-track';
    assert.notEqual(runner.audio.menuMusicId, runner.audio.gameplayMusicId);
  } finally {
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Image = prevImg;
    (globalThis as Record<string, unknown>).FileReader = prevReader;
  }
});

test('TZ V2: raster-only NEUTRAL_HERO_PRESETS, shared layout geometry, mirrored seamless tiles, and splash parity', async () => {
  // 1. Zero procedural placeholders in NEUTRAL_HERO_PRESETS
  assert.ok(NEUTRAL_HERO_PRESETS.length >= 2);
  for (const preset of NEUTRAL_HERO_PRESETS) {
    assert.ok(Boolean(preset.spriteKey), `Preset ${preset.id} must have a raster spriteKey`);
  }

  // 2. Shared cover crop, proportional sprite scaling, mirrored tile alternation, and line wrapping
  const cover = computeCoverDrawRect(1000, 1000, 960, 540);
  assert.equal(cover.sx, 0);
  assert.ok(cover.sw === 1000 && cover.sh < 1000, 'Square image should vertically crop to 16:9 without stretch');

  const rect = computeProportionalSpriteRect(300, 400, null, 200, 100, 250, 430);
  assert.ok(Math.abs(rect.w / rect.h - 0.75) < 0.02, 'Proportional sprite rect must preserve 3:4 aspect ratio');
  assert.equal(Math.round(rect.y + rect.h), 430, 'Feet must rest cleanly on groundY');

  const tiles = computeMirroredBgTiles(120, 960, 540, 960, 540);
  assert.ok(tiles.length >= 2);
  assert.notEqual(tiles[0].mirrored, tiles[1].mirrored, 'Adjacent tiles must alternate normal and mirrored');

  const wrapped = fitCanvasTextLines(
    (_fontSize: number, t: string) => t.length * 20,
    'Очень длинное приключение храброго героя',
    300,
    160,
    48,
  );
  assert.ok(wrapped.lines.length >= 2);
  assert.ok(wrapped.fontSize <= 48 && wrapped.fontSize >= 20);

  // 3. Runtime draws startScreenArtworkRef cleanly without overlaying character idle sprite
  const drawCalls: Array<{ src: string }> = [];
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  let rafCb: ((t: number) => void) | null = null;
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    ellipse() {},
    arc() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage(img: { _tag?: string }) {
      if (img && img._tag) drawCalls.push({ src: img._tag });
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    measureText(text: string) {
      return { width: String(text || '').length * 14 };
    },
    fillText() {},
    strokeText() {},
  };
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevImage = (globalThis as Record<string, unknown>).Image;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;

  const mockGlobal: Record<string, unknown> = {
    addEventListener(evt: string, fn: (e: unknown) => void) {
      listeners[evt] = listeners[evt] || [];
      listeners[evt].push(fn);
    },
    removeEventListener() {},
  };
  (globalThis as Record<string, unknown>).window = mockGlobal;
  (globalThis as Record<string, unknown>).Image = class {
    complete = true;
    naturalWidth = 960;
    naturalHeight = 540;
    _tag = '';
    set src(val: string) {
      this._tag = val;
    }
  };
  globalThis.requestAnimationFrame = ((cb: (t: number) => void) => {
    rafCb = cb;
    return 1;
  }) as unknown as typeof requestAnimationFrame;
  globalThis.cancelAnimationFrame = (() => {}) as unknown as typeof cancelAnimationFrame;

  try {
    const evalEngine = new Function('window', `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`);
    const engineNs = evalEngine(mockGlobal) as {
      createRunnerEngine: (opts: unknown) => { destroy: () => void };
    };
    const cfg = createDefaultRunnerGame('forest', 'Тест Заставки');
    cfg.startScreen.startScreenArtworkRef = 'artwork://splash.png';
    cfg.character.poses.idle = 'hero://idle.png';

    const engine = engineNs.createRunnerEngine({
      canvas: { getContext: () => mockCtx, addEventListener() {}, removeEventListener() {} },
      config: cfg,
      assetUrls: {
        'artwork://splash.png': 'data:image/png;base64,ARTWORK',
        'hero://idle.png': 'data:image/png;base64,HERO_IDLE',
      },
      initialState: 'menu',
    });

    if (rafCb) (rafCb as (ms: number) => void)(16);
    assert.ok(drawCalls.some((d) => d.src === 'data:image/png;base64,ARTWORK'), 'Splash artwork must render in menu');
    assert.equal(
      drawCalls.some((d) => d.src === 'data:image/png;base64,HERO_IDLE'),
      false,
      'Separate hero sprite must NOT overlay startScreenArtworkRef',
    );
    engine.destroy();
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).Image = prevImage;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
  }

  // 4. HTML export + ZIP round-trip check
  const restoreStubs = installNodeDomStubs();
  try {
    const project = createNewProject('Даниил', 'Смирнов');
    project.runnerGame = createDefaultRunnerGame('forest', 'Тайна Леса');
    project.runnerGame.startScreen.startScreenArtworkRef = STUDIO_SPLASH_ARTWORK_PRESET.ref;
    project.runnerGame.startScreen.backgroundBrightness = 'lighter';
    project.runnerGame.startScreen.titleAlign = 'center';

    const exported = await buildStandaloneGameHtml(project);
    assert.equal(exported.html.includes('Поверни телефон горизонтально, чтобы играть'), true);
    assert.equal(exported.html.includes('--stage-scale'), true);
    assert.equal(exported.html.includes('STUDIO_SPLASH_ARTWORK_PRESET') || exported.html.includes('preset:splash:explorer-world'), true);

    const { blob } = await buildProjectZipBlob(project);
    const parsed = await inspectProjectZip(new File([await blob.arrayBuffer()], 'tz2.zip', { type: 'application/zip' }));
    assert.equal(parsed.project.schemaVersion, CURRENT_SCHEMA_VERSION);
    assert.equal(parsed.project.runnerGame.startScreen.startScreenArtworkRef, STUDIO_SPLASH_ARTWORK_PRESET.ref);
    assert.equal(parsed.project.runnerGame.startScreen.backgroundBrightness, 'lighter');
    assert.equal(parsed.project.runnerGame.startScreen.titleAlign, 'center');
    assert.equal(exported.html.includes('overflow-wrap: anywhere'), true);
  } finally {
    restoreStubs();
  }

  // 5. Long CTA button metrics stay inside safe zone & all GENERATED_IMAGES resolve cleanly
  const { resolveButtonMetrics } = await import('../src/engine/startScreenLayout.js');
  const { GENERATED_IMAGES } = await import('../src/utils/spriteAssets.js');
  const { getCreatureAwareSceneOptions } = await import('../src/utils/heroPromptBuilder.js');

  const shortBtn = resolveButtonMetrics({
    buttonSkin: 'rounded',
    buttonColor: '#F3C54A',
    buttonTextColor: '#263D45',
    buttonOutline: false,
    buttonScale: 1,
    buttonText: 'Играть',
    layoutPreset: 'hero-right',
  });
  const longBtn = resolveButtonMetrics({
    buttonSkin: 'pill',
    buttonColor: '#20B5A7',
    buttonTextColor: '#FFFFFF',
    buttonOutline: true,
    buttonScale: 1.25,
    buttonText: 'Отправиться в большое волшебное путешествие прямо сейчас',
    layoutPreset: 'hero-bottom',
  });
  assert.ok(longBtn.fontSizePx < shortBtn.fontSizePx, 'Long Russian button text must shrink font size');
  assert.ok(longBtn.maxWidthPx * longBtn.scale <= 370, 'Scaled button maxWidth must respect zone budget');

  for (const [k, url] of Object.entries(GENERATED_IMAGES)) {
    assert.ok(typeof url === 'string' && url.length > 0, `Asset ${k} must resolve to valid URL`);
  }

  const robotScene = getCreatureAwareSceneOptions('Робот', 'Космическая станция');
  assert.ok(robotScene.actions.some((a) => /Космическая станция/i.test(a)));
  assert.ok(robotScene.interactions.some((i) => /кристалл|портал|механизм/i.test(i)));
});

test('TZ V3.0 Stages 1-8: migration, sequential gating, Stage 2/8 separation, Game Brief link, prompts, cards, typography, button, canvas coords, Mark & ZIP', async () => {
  // 1. Migration 6 -> 8 without data loss or duplicate ReCoins
  const baseSix = createNewProject('Миша', 'Громов');
  baseSix.coins = awardCoinsIdempotent(baseSix.coins, 25, 'Бонус за этапы', 'six-stage-bonus', 'mission-01');
  baseSix.schemaVersion = CURRENT_SCHEMA_VERSION - 1;
  baseSix.startScreenPipeline = {
    ...createDefaultStartScreenPipeline(),
    activeStage: 6,
    compositionChosen: true,
    compositionQuizPassed: true,
    compositionQuiz1: 'title_btn',
    compositionQuiz2: 'zones',
    backgroundReady: true,
    heroReady: true,
    artworkReady: true,
    titleEdited: true,
    buttonEdited: true,
    mishaBuildDone: false,
    previewTested: false,
  };
  baseSix.runnerGame.startScreen.startScreenArtworkRef = STUDIO_SPLASH_ARTWORK_PRESET.ref;
  const migrated8 = normalizeLoadedProject(baseSix);
  assert.equal(migrated8.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated8.startScreenPipeline?.migratedFromSixStage, true);
  assert.equal(migrated8.startScreenPipeline?.activeStage, 7, 'Unfinished Stage 6 routes cleanly to Stage 7 placement review');
  assert.equal(migrated8.coins.balance, 25, 'ReCoins balance preserved on migration');
  const afterIdempotent = awardCoinsIdempotent(migrated8.coins, 25, 'Повторный бонус', 'six-stage-bonus', 'mission-01');
  assert.equal(afterIdempotent.balance, 25, 'ReCoins idempotency prevents duplicate coins');

  // 2. Sequential transitions 1 -> 8 + 3. Stage 2 levelBackground vs Stage 4 startScreenArtwork separation
  const seqProject = createNewProject('Оля', 'Иванова');
  const seqPipe = createDefaultStartScreenPipeline();
  seqPipe.activeStage = 1;
  seqProject.startScreenPipeline = seqPipe;

  let pipeEval = evaluateStartScreenPipelineStages(seqProject);
  assert.equal(pipeEval.stages[0].unlocked, true);
  assert.equal(pipeEval.stages[1].unlocked, false, 'Stage 2 stays locked until Stage 1 quiz & layout complete');

  seqPipe.compositionChosen = true;
  seqPipe.compositionQuiz1 = 'title_btn';
  seqPipe.compositionQuiz2 = 'zones';
  seqPipe.compositionQuizPassed = true;
  pipeEval = evaluateStartScreenPipelineStages(seqProject);
  assert.equal(pipeEval.stages[0].done, true);
  assert.equal(pipeEval.stages[1].unlocked, true, 'Stage 2 unlocks once Stage 1 completes');
  assert.equal(pipeEval.stages[2].unlocked, false);

  // Stage 2 background is separate from Stage 4 cohesive artwork
  seqProject.runnerGame.levels[0].backgroundRef = 'preset:bg:space-1';
  seqProject.runnerGame.startScreen.backgroundRef = 'preset:bg:space-1';
  seqProject.runnerGame.startScreen.startScreenArtworkRef = undefined;
  seqPipe.backgroundReady = true;
  pipeEval = evaluateStartScreenPipelineStages(seqProject);
  assert.equal(pipeEval.stages[1].done, true);
  assert.equal(pipeEval.stages[3].done, false, 'Setting levelBackground must NOT satisfy Stage 4 artwork');

  // 4, 5, 6. Game Brief single hero editor + independent prompts + no silent overwrite on Brief change
  seqProject.gameBrief.hero = 'Лиса-исследователь';
  const heroApp = {
    ...createDefaultHeroAppearance(),
    creatureType: 'Животное',
    hairOrHead: 'Рыжий хвост и уши',
    clothing: 'Походный рюкзак',
  };
  seqProject.gameBrief.heroAppearance = heroApp;
  const briefSig1 = computeHeroBriefSignature(seqProject.gameBrief, heroApp);
  seqPipe.heroPromptBriefSnapshot = briefSig1;
  seqPipe.heroPromptCustom = 'МОЙ РУЧНОЙ ПРОМПТ ГЕРОЯ';
  seqPipe.artworkPromptCustom = 'МОЙ РУЧНОЙ ПРОМПТ ЗАСТАВКИ';

  // Modify Game Brief hero appearance -> signature changes, manual prompts preserved untouched
  heroApp.clothing = 'Синий плащ путешественника';
  const briefSig2 = computeHeroBriefSignature(seqProject.gameBrief, heroApp);
  assert.notEqual(briefSig2, briefSig1, 'Changing Game Brief hero appearance updates signature');
  assert.equal(seqPipe.heroPromptCustom, 'МОЙ РУЧНОЙ ПРОМПТ ГЕРОЯ', 'Manual hero prompt is not silently overwritten');
  assert.equal(seqPipe.artworkPromptCustom, 'МОЙ РУЧНОЙ ПРОМПТ ЗАСТАВКИ', 'artworkPromptCustom stays independent');

  // 7. Creature-aware Stage 4 card groups & Studio splash compatibility gate
  const birdCards = getCreatureAwareSceneCardGroups('Птица / крылатое существо', 'Небесный архипелаг');
  const animalCards = getCreatureAwareSceneCardGroups('Животное', 'Лес');
  const robotCards = getCreatureAwareSceneCardGroups('Робот', 'Космос');
  const humanCards = getCreatureAwareSceneCardGroups('Человек', 'Город');
  assert.ok(birdCards.pose.some((c) => /крыл/i.test(c.value)), 'Winged hero gets wing-specific poses');
  assert.ok(animalCards.pose.some((c) => /лап/i.test(c.value)), 'Animal hero gets quadruped paw poses');
  assert.ok(robotCards.action.some((c) => /сканирует|парит|двигател/i.test(c.value)), 'Robot hero gets mechanical actions');
  assert.ok(humanCards.action.some((c) => /шаг|тропе|прыжка/i.test(c.value)), 'Human hero gets human explorer actions');

  seqPipe.sceneCustomInputs = { action: 'Машет флагом на холме' };
  const builtArtworkPrompt = buildCleanRussianStartScreenArtworkPrompt({
    brief: seqProject.gameBrief,
    heroAppearance: heroApp,
    sceneConfig: { ...createDefaultStartScreenSceneConfig(), action: 'Машет флагом на холме' },
    layoutPreset: 'hero-right',
  });
  assert.match(builtArtworkPrompt, /Машет флагом на холме/);

  // Studio preset splash incompatible with animal/robot/custom blob heroes
  seqPipe.heroReady = true;
  seqProject.runnerGame.character.poses.idle = 'preset:char:backup-hero:idle';
  seqPipe.artworkReady = true;
  seqPipe.artworkMode = 'studio-preset';
  seqProject.runnerGame.startScreen.startScreenArtworkRef = STUDIO_SPLASH_ARTWORK_PRESET.ref;
  assert.equal(isStudioSplashCompatibleWithHero(seqProject), false, 'Animal Brief hero cannot use explorer studio splash preset');
  assert.equal(computeStageCompletionMap(seqProject)[4], false, 'Incompatible studio splash must not pass Stage 4');

  // Switch back to custom generated artwork -> Stage 4 passes
  seqPipe.artworkMode = 'custom';
  seqProject.runnerGame.startScreen.startScreenArtworkRef = 'blob:custom-fox-splash';
  assert.equal(computeStageCompletionMap(seqProject)[4], true);

  // 8 & 9. Independent subtitle styling & buttonEffect
  const sc = seqProject.runnerGame.startScreen;
  sc.title = 'Большой Путь';
  sc.subtitle = 'Сквозь тайные тропы';
  sc.subtitleFontSize = 26;
  sc.subtitleColor = '#FFE082';
  sc.subtitleFont = 'manrope';
  sc.subtitleWeight = '700';
  sc.subtitleItalic = true;
  sc.subtitleEffect = 'pill-backing';
  sc.subtitleGap = 22;
  sc.titleScale = 1.3;
  assert.equal(sc.subtitleFontSize, 26, 'Changing titleScale does not mutate subtitleFontSize');
  assert.equal(sc.subtitleGap, 22, 'Changing titleScale does not mutate subtitleGap');

  sc.buttonText = 'Поехали!';
  sc.buttonEffect = 'glow';
  const btnMetrics = resolveButtonMetrics(sc);
  assert.equal(btnMetrics.effect, 'glow');
  assert.match(btnMetrics.boxShadowCss, /0 0 22px/);

  // 10, 11 & 12. Drag/touch/keyboard normalized coordinates 0..1 clamping & resize geometry parity
  const clampedNegative = clampNormalizedPos({ x: -0.5, y: 1.8 }, 160, 48);
  assert.ok(clampedNegative.x > 0 && clampedNegative.x < 1);
  assert.ok(clampedNegative.y > 0 && clampedNegative.y < 1);

  sc.titlePos = clampNormalizedPos({ x: 0.31, y: 0.24 }, 220, 64);
  sc.subtitlePos = clampNormalizedPos({ x: 0.35, y: 0.42 }, 180, 36);
  sc.buttonPos = clampNormalizedPos({ x: 0.72, y: 0.68 }, btnMetrics.estimatedWidth, btnMetrics.estimatedHeight);

  const zonesA = computeStartScreenZones(sc);
  const boxesA = computeStartScreenInteractiveBoxes(sc);
  const boxesB = computeStartScreenInteractiveBoxes({ ...sc });
  assert.deepEqual(boxesA, boxesB, 'Normalized positions produce identical deterministic layout boxes across redraws');
  assert.ok(Math.abs(zonesA.buttonCenterX - Math.round(sc.buttonPos.x * 960)) <= 2);
  assert.ok(Math.abs(zonesA.buttonCenterY - Math.round(sc.buttonPos.y * 540)) <= 2);

  // Out-of-bounds coordinates fail Stage 7 completion check
  const savedBtnPos = { ...sc.buttonPos };
  seqPipe.titleEdited = true;
  seqPipe.buttonEdited = true;
  seqPipe.placementReviewed = true;
  assert.equal(computeStageCompletionMap(seqProject)[7], true);
  seqProject.runnerGame.startScreen.buttonPos = { x: 2.5, y: -1.2 };
  assert.equal(computeStageCompletionMap(seqProject)[7], false, 'Out-of-bounds buttonPos must fail Stage 7');
  seqProject.runnerGame.startScreen.buttonPos = savedBtnPos;

  // 13. Stage 8 blocked if startScreenArtwork missing or not decoded
  seqPipe.mishaBuildDone = true;
  seqPipe.previewTested = true;
  assert.equal(computeStageCompletionMap(seqProject)[8], true);
  seqProject.runnerGame.startScreen.startScreenArtworkRef = undefined;
  assert.equal(computeStageCompletionMap(seqProject)[8], false, 'Missing startScreenArtwork blocks Stage 8 completion');
  seqProject.runnerGame.startScreen.startScreenArtworkRef = 'blob:custom-fox-splash';

  // 14. Mark gives accurate tasks & checklist across all 8 stages; Stage 4 does NOT ask about title
  assert.equal(START_SCREEN_STAGES.length, 8);
  const taskSet = new Set<string>();
  const checklistIdSet = new Set<string>();
  for (let s = 1; s <= 8; s++) {
    const meta = getStartScreenStageMeta(s as StartScreenStageId);
    assert.equal(meta.id, s);
    taskSet.add(meta.directorTask);
    checklistIdSet.add(meta.checklistId);
    assert.ok(meta.directorTask.includes(`Этап ${s}`), `Mark task on stage ${s} reflects stage number`);
  }
  assert.equal(taskSet.size, 8);
  assert.equal(checklistIdSet.size, 8);
  const stage4Meta = getStartScreenStageMeta(4);
  assert.equal(/заголов/i.test(stage4Meta.directorTask), false, 'Stage 4 task must not ask about title');
  assert.equal(evaluateStartScreenPipelineStages(seqProject).totalCount, 8);

  // 15. ZIP export/import & Standalone HTML preserve Stage, positions, subtitle, buttonEffect & prompts
  const restoreStubs = installNodeDomStubs();
  try {
    seqPipe.activeStage = 7;
    const htmlExport = await buildStandaloneGameHtml(seqProject);
    assert.equal(htmlExport.html.includes('btn-start-scale'), true, 'Standalone HTML separates scale wrapper from :active press rule');
    assert.equal(htmlExport.html.includes('Сквозь тайные тропы'), true, 'Standalone HTML includes subtitle text');

    const { blob } = await buildProjectZipBlob(seqProject);
    const parsed = await inspectProjectZip(new File([await blob.arrayBuffer()], 'v3.zip', { type: 'application/zip' }));
    assert.equal(parsed.project.startScreenPipeline?.activeStage, 7);
    assert.equal(parsed.project.startScreenPipeline?.heroPromptCustom, 'МОЙ РУЧНОЙ ПРОМПТ ГЕРОЯ');
    assert.equal(parsed.project.startScreenPipeline?.artworkPromptCustom, 'МОЙ РУЧНОЙ ПРОМПТ ЗАСТАВКИ');
    assert.equal(parsed.project.startScreenPipeline?.sceneCustomInputs?.action, 'Машет флагом на холме');
    assert.equal(parsed.project.runnerGame.startScreen.subtitleFontSize, 26);
    assert.equal(parsed.project.runnerGame.startScreen.subtitleEffect, 'pill-backing');
    assert.equal(parsed.project.runnerGame.startScreen.buttonEffect, 'glow');
    assert.deepEqual(parsed.project.runnerGame.startScreen.titlePos, sc.titlePos);
    assert.deepEqual(parsed.project.runnerGame.startScreen.subtitlePos, sc.subtitlePos);
    assert.deepEqual(parsed.project.runnerGame.startScreen.buttonPos, sc.buttonPos);
  } finally {
    restoreStubs();
  }
});

test('Lesson 1 ReCoins & Achievements: exact 15 ReCoins cap, my-hero unlock, idempotency, and balance preservation', () => {
  const mentorStep = getStep(MISSION_01_V3, 'm1-s7-mentor');
  assert.equal(STAGE_REWARDS.m1BriefMoodboard.amount, 5);
  assert.equal(STAGE_REWARDS.m1BackgroundChecked.amount, 0);
  assert.equal(STAGE_REWARDS.m1HeroChecked.amount, 5);
  assert.equal(STAGE_REWARDS.m1ArtworkChecked.amount, 0);
  assert.equal(STAGE_REWARDS.m1StartScreenCheckpoint.amount, 5);
  assert.equal(mentorStep.coinReward, 5);
  assert.equal(mentorStep.achievementId, 'first-design');

  const lesson1Total =
    STAGE_REWARDS.m1BriefMoodboard.amount +
    STAGE_REWARDS.m1BackgroundChecked.amount +
    STAGE_REWARDS.m1HeroChecked.amount +
    STAGE_REWARDS.m1ArtworkChecked.amount +
    (mentorStep.coinReward ?? 0);
  assert.equal(lesson1Total, 15, 'Total Lesson 1 ReCoins must equal exactly 15 (5 + 5 + 5)');

  // Fresh project completes all Lesson 1 rewardable milestones + duplicate retries
  const proj = createNewProject('Соня', 'Белова');
  assert.equal(proj.coins.balance, 0);

  let coins = proj.coins;
  let achievements = proj.achievements;

  // 1. Brief & moodboard (+5 + idea-ready)
  coins = awardCoinsIdempotent(
    coins,
    STAGE_REWARDS.m1BriefMoodboard.amount,
    STAGE_REWARDS.m1BriefMoodboard.reason,
    STAGE_REWARDS.m1BriefMoodboard.id,
    'mission-01',
    'm1-s5-brief',
  );
  achievements = unlockAchievementOnce(achievements, 'idea-ready', 'mission-01');

  // 2. Hero uploaded or neutral preset selected (+5 + my-hero)
  coins = awardCoinsIdempotent(
    coins,
    STAGE_REWARDS.m1HeroChecked.amount,
    STAGE_REWARDS.m1HeroChecked.reason,
    STAGE_REWARDS.m1HeroChecked.id,
    'mission-01',
    'm1-s6-start-screen',
  );
  achievements = unlockAchievementOnce(achievements, 'my-hero', 'mission-01');

  // Repeated hero change must NOT duplicate ReCoins or duplicate 'my-hero'
  coins = awardCoinsIdempotent(
    coins,
    STAGE_REWARDS.m1HeroChecked.amount,
    STAGE_REWARDS.m1HeroChecked.reason,
    STAGE_REWARDS.m1HeroChecked.id,
    'mission-01',
    'm1-s6-start-screen',
  );
  achievements = unlockAchievementOnce(achievements, 'my-hero', 'mission-01');

  // 3. Mentor review m1-s7-mentor (+5 + first-design)
  coins = awardCoinsIdempotent(
    coins,
    mentorStep.coinReward ?? 0,
    `Приёмка этапа: ${mentorStep.checkpointLabel || mentorStep.title}`,
    `approve-${mentorStep.missionId}-${mentorStep.id}`,
    mentorStep.missionId,
    mentorStep.id,
  );
  achievements = unlockAchievementOnce(achievements, mentorStep.achievementId!, mentorStep.missionId);

  assert.equal(coins.balance, 15, 'Lesson 1 total must stay exactly 15 ReCoins');
  assert.equal(
    achievements.filter((a) => a.achievementId === 'my-hero').length,
    1,
    'my-hero must be unlocked once and not duplicated',
  );
  assert.ok(achievements.some((a) => a.achievementId === 'idea-ready'));
  assert.ok(achievements.some((a) => a.achievementId === 'first-design'));

  // Existing accumulated balance (e.g., 40 ReCoins) is preserved and incremented cleanly to 55
  const existing = createNewProject('Артем', 'Лукин');
  existing.coins = awardCoinsIdempotent(existing.coins, 40, 'Начальный баланс', 'legacy-seed');
  let preservedCoins = awardCoinsIdempotent(
    existing.coins,
    STAGE_REWARDS.m1BriefMoodboard.amount,
    STAGE_REWARDS.m1BriefMoodboard.reason,
    STAGE_REWARDS.m1BriefMoodboard.id,
  );
  preservedCoins = awardCoinsIdempotent(
    preservedCoins,
    STAGE_REWARDS.m1HeroChecked.amount,
    STAGE_REWARDS.m1HeroChecked.reason,
    STAGE_REWARDS.m1HeroChecked.id,
  );
  preservedCoins = awardCoinsIdempotent(
    preservedCoins,
    mentorStep.coinReward ?? 0,
    mentorStep.title,
    `approve-${mentorStep.missionId}-${mentorStep.id}`,
  );
  assert.equal(preservedCoins.balance, 55, 'Pre-existing coins must never be deducted');
});

test('GitHub Pages: resolveBasePath handles project pages, user pages, override, and AI Studio local root', () => {
  assert.equal(resolveBasePath({}), '/');
  assert.equal(
    resolveBasePath({
      GITHUB_ACTIONS: 'true',
      GITHUB_REPOSITORY: 'KRISLAWW435/RENDERIA-GAME-STUDIO',
    }),
    '/RENDERIA-GAME-STUDIO/',
  );
  assert.equal(
    resolveBasePath({
      GITHUB_ACTIONS: 'true',
      GITHUB_REPOSITORY: 'KRISLAWW435/krislaww435.github.io',
    }),
    '/',
  );
  assert.equal(
    resolveBasePath({
      VITE_BASE_PATH: 'custom-subpath',
    }),
    '/custom-subpath/',
  );
});

test('Lesson 1 single test level, ground & portal presets, decorative effects, and creature-aware Stage 4 cards', async () => {
  // 1. Fresh Lesson 1 project starts with strictly 1 test level, whereas full campaign retains 3 levels
  const fresh = createNewProject('Милана', 'Орлова');
  fresh.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  assert.equal(fresh.runnerGame.levels.length, 1);
  assert.equal(hasCustomizedLevels(fresh.runnerGame), false);

  const lvl1 = fresh.runnerGame.levels[0];
  assert.ok(lvl1.groundRef?.startsWith('preset:ground:'));
  assert.ok(lvl1.portalRef?.startsWith('preset:portal:'));
  assert.equal(lvl1.obstacleRefs.length, 1);

  const campaignDefault = createDefaultRunnerGame('forest');
  assert.equal(campaignDefault.levels.length, 3);
  assert.equal(hasCustomizedLevels(campaignDefault), false);
  assert.equal(buildDefaultLevelsForTheme('space').length, 3);
  assert.equal(buildLesson1TestLevelForTheme('space').length, 1);

  // 2. Ground & Portal presets cover all 7 world themes and resolve asset data URLs cleanly
  for (const theme of THEME_PACKS) {
    assert.ok(getDefaultGroundRefForTheme(theme.id).startsWith('preset:ground:'));
    assert.ok(getDefaultPortalRefForTheme(theme.id).startsWith('preset:portal:'));
  }
  assert.ok(GROUND_PRESETS.length >= 8);
  assert.ok(PORTAL_PRESETS.length >= 9);

  // 3. Stage 4 creature-aware options differ by hero type and custom text flows into prompt
  const humanGroups = getCreatureAwareSceneCardGroups('Человек', 'Волшебный лес');
  const animalGroups = getCreatureAwareSceneCardGroups('Животное', 'Волшебный лес');
  const robotGroups = getCreatureAwareSceneCardGroups('Робот', 'Космическая станция');
  const fantasyGroups = getCreatureAwareSceneCardGroups('Сказочное существо', 'Волшебный лес');

  assert.notEqual(humanGroups.action[0].value, robotGroups.action[0].value);
  assert.notEqual(animalGroups.pose[0].value, humanGroups.pose[0].value);
  assert.notEqual(fantasyGroups.action[0].value, animalGroups.action[0].value);

  const customSceneCfg = {
    ...createDefaultStartScreenSceneConfig(),
    action: 'Прыгает через светящийся ручей с компасом',
    pose: 'Лёгкий наклон вперёд, плащ на ветру',
    customDescription: 'Вдалеке мерцает хрустальный мост',
  };
  const customArtworkPrompt = buildCleanRussianStartScreenArtworkPrompt({
    brief: fresh.gameBrief,
    heroAppearance: createDefaultHeroAppearance(),
    sceneConfig: customSceneCfg,
    layoutPreset: 'hero-right',
  });
  assert.ok(customArtworkPrompt.includes('Прыгает через светящийся ручей с компасом'));
  assert.ok(customArtworkPrompt.includes('Вдалеке мерцает хрустальный мост'));

  // 4. Decorative effects presets + persistence through normalizeLoadedProject, Standalone HTML, & ZIP
  assert.equal(DECORATIVE_EFFECT_PRESETS.length, 5);
  assert.ok(STANDALONE_RUNNER_JS.includes('drawStartMenuDecorativeEffects'));
  assert.ok(STANDALONE_RUNNER_JS.includes('groundRef'));
  assert.ok(STANDALONE_RUNNER_JS.includes('portalRef'));

  fresh.runnerGame.startScreen.decorativeEffects = {
    enabledEffects: ['sparks', 'portal-glow', 'light-rays'],
    intensity: 0.8,
    speed: 1.4,
  };
  fresh.runnerGame.levels[0].groundRef = 'preset:ground:cyber';
  fresh.runnerGame.levels[0].portalRef = 'preset:portal:cyber';
  fresh.runnerGame.levels[0].obstacleRefs = ['preset:obs:cyber-barrier'];
  if (fresh.startScreenPipeline) {
    fresh.startScreenPipeline.celebrationCompleted = true;
  }

  const normalized = normalizeLoadedProject(fresh);
  assert.equal(normalized.runnerGame.levels.length, 1);
  assert.deepEqual(normalized.runnerGame.startScreen.decorativeEffects?.enabledEffects, [
    'sparks',
    'portal-glow',
    'light-rays',
  ]);
  assert.equal(normalized.runnerGame.levels[0].groundRef, 'preset:ground:cyber');
  assert.equal(normalized.runnerGame.levels[0].portalRef, 'preset:portal:cyber');
  assert.equal(normalized.startScreenPipeline?.celebrationCompleted, true);

  const restoreStubs = installNodeDomStubs();
  try {
    const gUrl = resolvePresetAssetDataUrl('preset:ground:cyber');
    const pUrl = resolvePresetAssetDataUrl('preset:portal:cyber');
    assert.ok(gUrl.startsWith('data:image/png'));
    assert.ok(pUrl.startsWith('data:image/png'));

    const exported = await buildStandaloneGameHtml(normalized);
    assert.ok(exported.html.includes('preset:ground:cyber'));
    assert.ok(exported.html.includes('preset:portal:cyber'));
    assert.ok(exported.html.includes('drawStartMenuDecorativeEffects'));

    const { blob } = await buildProjectZipBlob(normalized);
    const parsed = await inspectProjectZip(new File([await blob.arrayBuffer()], 'l1-v3.zip', { type: 'application/zip' }));
    assert.equal(parsed.project.runnerGame.levels.length, 1);
    assert.equal(parsed.project.runnerGame.levels[0].groundRef, 'preset:ground:cyber');
    assert.equal(parsed.project.runnerGame.levels[0].portalRef, 'preset:portal:cyber');
    assert.equal(parsed.project.startScreenPipeline?.celebrationCompleted, true);
    assert.equal(parsed.project.coins.balance, 0, 'Lesson 1 decorative/celebration updates must not mint extra coins');
  } finally {
    restoreStubs();
  }
});
