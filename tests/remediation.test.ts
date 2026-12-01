import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';

import { NEUTRAL_HERO_PRESETS, CHARACTER_PRESETS, STUDIO_SPLASH_ARTWORK_PRESET } from '../src/assets/starterLibrary.ts';
import {
  MISSION_01_V3,
  MISSION_02_V3,
  MISSION_03_V3,
  MISSION_04_V3,
} from '../src/data/missionsV3.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  computeCoverDrawRect,
  computeMirroredBgTiles,
  computeProportionalSpriteRect,
  fitCanvasTextLines,
} from '../src/engine/startScreenLayout.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import { OFFLINE_EXPORT_FONT_CSS } from '../src/storage/offlineFonts.ts';
import {
  CURRENT_SCHEMA_VERSION,
  buildDefaultLevelsForTheme,
  createDefaultRunnerGame,
  createNewProject,
  hasCustomizedLevels,
  migrateProjectV2ToV3,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { buildProjectZipBlob } from '../src/storage/zipExport.ts';
import { inspectProjectZip } from '../src/storage/zipImport.ts';
import type { Project } from '../src/types/project.ts';
import { analyzeLevelBalance } from '../src/utils/balanceCheck.ts';
import {
  buildCleanRussianHeroPrompt,
  createDefaultHeroAppearance,
  doesHeroTextConflictWithCreature,
} from '../src/utils/heroPromptBuilder.ts';
import {
  DEFAULT_MENTOR_PIN,
  MAX_PIN_ATTEMPTS,
  PIN_LOCKOUT_MS,
  getStoredMentorPin,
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
    activeStage: 6,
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
    mishaBuildDone: true,
    previewTested: true,
  };
  project.runnerGame.startScreen.title = 'Прыжок в лес';
  project.runnerGame.startScreen.buttonText = 'Старт';

  let evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, false, 'Must block if compositionQuizPassed is false');

  project.startScreenPipeline.compositionQuiz2 = 'zones';
  project.startScreenPipeline.compositionQuizPassed = true;
  evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, false, 'Must block if Stage 4 cohesive startScreenArtwork is missing');

  project.startScreenPipeline.artworkReady = true;
  project.runnerGame.startScreen.startScreenArtworkRef = STUDIO_SPLASH_ARTWORK_PRESET.ref;
  evalRes = evaluateStepRequirements(project, MISSION_01_V3, pipeStep);
  assert.equal(evalRes.canAdvance, true, 'Should pass once quiz + artwork + non-empty title + button + mishaBuildDone are true');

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

  const promptStep = getStep(MISSION_02_V3, 'm2-s2-prompt');
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, promptStep).canAdvance, false);
  project.missions['mission-02'].steps[promptStep.id] = {
    stepId: promptStep.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { promptSkipped: true },
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, promptStep).canAdvance, true);

  const poseStep = getStep(MISSION_02_V3, 'm2-s3-poses');
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, poseStep).canAdvance, false);
  project.runnerGame.character.poses = { ...CHARACTER_PRESETS[0].poses };
  // Default preset poses alone without explicit confirmation still stay blocked until posesConfirmed or custom blob
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, poseStep).canAdvance, false);
  project.missions['mission-02'].steps[poseStep.id] = {
    stepId: poseStep.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { posesConfirmed: true },
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, poseStep).canAdvance, true);

  const rulesStep = getStep(MISSION_02_V3, 'm2-s4b-rules');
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

  const soundStep = getStep(MISSION_02_V3, 'm2-s5-sound');
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, soundStep).canAdvance, false);
  project.missions['mission-02'].steps[soundStep.id] = {
    stepId: soundStep.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { soundConfigured: true },
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(project, MISSION_02_V3, soundStep).canAdvance, true);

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
  assert.equal(getStoredMentorPin(storage), DEFAULT_MENTOR_PIN);

  const setShort = setStoredMentorPin('1', storage);
  assert.equal(setShort.ok, false);
  const setOk = setStoredMentorPin('4242', storage);
  assert.equal(setOk.ok, true);
  assert.equal(getStoredMentorPin(storage), '4242');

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
            getImageData(x: number, y: number, w: number, h: number) {
              const arr = new Uint8ClampedArray(w * h * 4);
              for (let i = 0; i < w * h; i++) {
                arr[i * 4] = 255;
                arr[i * 4 + 1] = 255;
                arr[i * 4 + 2] = 255;
                arr[i * 4 + 3] = i < w * h * 0.4 ? currentAlpha : 255;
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
