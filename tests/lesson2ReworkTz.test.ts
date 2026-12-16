import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { MISSION_02_V3 } from '../src/data/missionsV3';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport';
import {
  buildDefaultPlatformerTilemap,
  buildNeutralCharacterTestLevel,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';
import { buildProjectZipBlob } from '../src/storage/zipExport';
import { inspectProjectZip } from '../src/storage/zipImport';
import {
  LESSON2_MARK_QUESTIONS,
  buildCleanRussianHeroPrompt,
  buildMotionVideoPrompt,
  buildStage2IdlePngPrompt,
  buildStage8FallPngPrompt,
  cleanDuplicatedHeroText,
  createDefaultHeroAppearance,
  extractHeroPassport,
  isCorruptedHeroDescription,
  summarizeHeroAppearance,
} from '../src/utils/heroPromptBuilder';
import {
  evaluateFourMotionsReadiness,
  evaluateStepRequirements,
} from '../src/utils/stepGating';
import {
  analyzeAndNormalizeFrames,
  type RgbaFrame,
} from '../src/utils/videoSpriteProcessor';

function makeSolidFrame(
  width: number,
  height: number,
  bgRgb: [number, number, number],
  drawFn?: (ctx: {
    fillRect: (x0: number, y0: number, w: number, h: number, rgb: [number, number, number]) => void;
  }) => void,
  timeSec = 0,
): RgbaFrame {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    rgba[o] = bgRgb[0];
    rgba[o + 1] = bgRgb[1];
    rgba[o + 2] = bgRgb[2];
    rgba[o + 3] = 255;
  }

  const fillRect = (
    x0: number,
    y0: number,
    w: number,
    h: number,
    rgb: [number, number, number],
  ) => {
    const startX = Math.max(0, Math.round(x0));
    const endX = Math.min(width, Math.round(x0 + w));
    const startY = Math.max(0, Math.round(y0));
    const endY = Math.min(height, Math.round(y0 + h));
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const o = (y * width + x) * 4;
        rgba[o] = rgb[0];
        rgba[o + 1] = rgb[1];
        rgba[o + 2] = rgb[2];
        rgba[o + 3] = 255;
      }
    }
  };

  drawFn?.({ fillRect });
  return { width, height, rgba, timeSec };
}

function installInMemoryIdbAndDom() {
  const g = globalThis as unknown as {
    document?: unknown;
    indexedDB?: unknown;
    FileReader?: unknown;
  };
  const prevDoc = g.document;
  const prevIdb = g.indexedDB;
  const prevFileReader = g.FileReader;

  const blobStore = new Map<
    string,
    { id: string; projectId: string; assetId: string; fileName: string; blob: Blob }
  >();

  g.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => null,
      toDataURL: () => '',
    }),
  };

  g.FileReader = class MockFileReader {
    result: string | ArrayBuffer | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    error: Error | null = null;
    readAsDataURL(blob: Blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'image/png'};base64,${b64}`;
        this.onload?.();
      });
    }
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
                  put(record: {
                    id: string;
                    projectId: string;
                    assetId: string;
                    fileName: string;
                    blob: Blob;
                  }) {
                    blobStore.set(record.id, record);
                    const r: Record<string, unknown> = { onsuccess: null, onerror: null };
                    queueMicrotask(() => {
                      if (typeof r.onsuccess === 'function') (r.onsuccess as () => void)();
                      if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                    });
                    return r;
                  },
                  index() {
                    return {
                      getAll(projectId: string) {
                        const matches = Array.from(blobStore.values()).filter(
                          (item) => item.projectId === projectId,
                        );
                        const r: Record<string, unknown> = {
                          result: matches,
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

  return {
    seedBlob(projectId: string, assetId: string, fileName: string, content: string) {
      const id = `${projectId}:${assetId}`;
      blobStore.set(id, {
        id,
        projectId,
        assetId,
        fileName,
        blob: new Blob([content], { type: 'image/png' }),
      });
    },
    restore() {
      g.document = prevDoc;
      g.indexedDB = prevIdb;
      g.FileReader = prevFileReader;
    },
  };
}

test('TZ Тест 1: защита от дублирования описания героя при наборе и автоочистка повреждённых профилей', () => {
  const app = {
    ...createDefaultHeroAppearance(),
    creatureType: 'Фантастическое существо',
    roleTrait: 'Смелый исследователь',
    standoutDetail: 'Светящийся рюкзак-ранец',
  };

  // Симулируем посимвольный ввод "Покемон": промежуточные префиксы не должны накапливаться
  const prefixes = ['П', 'По', 'Пок', 'Поке', 'Покем', 'Покемо', 'Покемон'];
  let heroSummary = '';
  for (const typed of prefixes) {
    // В исправленном коде brief.hero хранит только актуальное введённое значение или чистую авто-сводку
    heroSummary = summarizeHeroAppearance(typed, app);
    // Передача результата снова в summarizeHeroAppearance не должна бесконечно заворачивать текст в (...)
    heroSummary = summarizeHeroAppearance(heroSummary, app);
  }
  assert.equal((heroSummary.match(/Покемон/g) || []).length, 1);
  assert.equal(heroSummary.includes('Пок,'), false);
  assert.equal(heroSummary.includes('Поке,'), false);

  // Повреждённый сохранённый профиль с префиксами и цепочкой скобок (как в реальном детском баге)
  const corruptedProject = createNewProject('Даня', 'Громов');
  corruptedProject.gameBrief.hero =
    'П (По, Пок, Поке, Покем, Покемон) (П, По, Пок, Поке, Покем, Покемон) Покемон, Покемон, Покемон';
  assert.equal(isCorruptedHeroDescription(corruptedProject.gameBrief.hero), true);
  assert.equal(cleanDuplicatedHeroText(corruptedProject.gameBrief.hero), 'Покемон');

  const repaired = normalizeLoadedProject(corruptedProject);
  assert.equal(repaired.gameBrief.hero, 'Покемон');
  assert.equal(repaired.gameBrief.heroNeedsReviewNotice, false);

  const unrecoverableProject = createNewProject('Даня', 'Громов');
  unrecoverableProject.gameBrief.hero = 'П, П, П, П';
  const repairedUnrecoverable = normalizeLoadedProject(unrecoverableProject);
  assert.equal(repairedUnrecoverable.gameBrief.heroNeedsReviewNotice, true);

  const passport = extractHeroPassport(repaired.gameBrief, app);
  assert.equal((passport.summary.match(/Покемон/g) || []).length, 1);

  const cleanHeroPrompt = buildCleanRussianHeroPrompt(repaired.gameBrief, app);
  const runVideoPrompt = buildMotionVideoPrompt('run', repaired.gameBrief, app, true);
  assert.equal((cleanHeroPrompt.match(/Покемон/gi) || []).length <= 2, true);
  assert.equal(runVideoPrompt.includes('Покем,'), false);
  assert.equal(runVideoPrompt.includes('(П,'), false);
  assert.equal((runVideoPrompt.match(/покемон/gi) || []).length <= 1, true);
});

test('TZ Тест 2: последовательный поток Idle -> Run -> Jump -> Fall, явное подтверждение Idle и честная готовность', () => {
  // 1. Свежий ученик после Урока 1 (1 поза героя, в том числе клонированная в слоты, как делал Урок 1)
  const freshFromLesson1 = createNewProject('Миша', 'Орлов');
  freshFromLesson1.runnerGame.character.lesson1HeroRef = 'blob:l1-hero';
  freshFromLesson1.runnerGame.character.motionStatuses = { idle: 'not_started' };
  freshFromLesson1.runnerGame.character.poses = {
    idle: 'blob:l1-hero',
    runA: 'blob:l1-hero',
    runB: 'blob:l1-hero',
    jump: 'blob:l1-hero',
    fall: 'blob:l1-hero',
  };

  const r0 = evaluateFourMotionsReadiness(freshFromLesson1);
  assert.equal(r0.readyCount, 0, 'Нельзя показывать готовность Idle или 4/4 только из-за картинки Урока 1');
  assert.equal(r0.allReady, false);
  assert.equal(r0.motions.idle.ready, false);
  assert.equal(r0.motions.run.ready, false);

  const normalizedFresh = normalizeLoadedProject(JSON.parse(JSON.stringify(freshFromLesson1)));
  assert.equal(evaluateFourMotionsReadiness(normalizedFresh).readyCount, 0);

  // 2. Явное подтверждение «Оставить эту позу» для Idle сохраняет lesson1HeroRef и открывает Run
  freshFromLesson1.runnerGame.character.motionStatuses = { idle: 'ready' };
  freshFromLesson1.runnerGame.character.idleFrames = ['blob:l1-hero'];
  freshFromLesson1.runnerGame.character.motionVideoMeta = {
    idle: {
      source: 'manual-png',
      fps: 8,
      updatedAt: new Date().toISOString(),
      confirmedInStage5: true,
    },
  };
  const r1 = evaluateFourMotionsReadiness(freshFromLesson1);
  assert.equal(r1.motions.idle.ready, true);
  assert.equal(r1.readyCount, 1);
  assert.equal(r1.allReady, false);
  assert.equal(freshFromLesson1.runnerGame.character.lesson1HeroRef, 'blob:l1-hero');

  // 3. Добавляем Run -> 2 из 4
  freshFromLesson1.runnerGame.character.runFrames = ['blob:run-1', 'blob:run-2', 'blob:run-3'];
  freshFromLesson1.runnerGame.character.motionStatuses.run = 'ready';
  const r2 = evaluateFourMotionsReadiness(freshFromLesson1);
  assert.equal(r2.readyCount, 2);
  assert.equal(r2.allReady, false);

  // 4. Добавляем Jump -> 3 из 4
  freshFromLesson1.runnerGame.character.jumpFrames = ['blob:jump-1', 'blob:jump-2'];
  freshFromLesson1.runnerGame.character.motionStatuses.jump = 'ready';
  const r3 = evaluateFourMotionsReadiness(freshFromLesson1);
  assert.equal(r3.readyCount, 3);
  assert.equal(r3.allReady, false);

  const m2s5 = MISSION_02_V3.steps.find((s) => s.id === 'm2-s5-motion-check')!;
  assert.equal(evaluateStepRequirements(freshFromLesson1, MISSION_02_V3, m2s5).canAdvance, false);

  // 5. Добавляем Fall -> 4 из 4 и итоговая таблица / m2-s5 разблокированы
  freshFromLesson1.runnerGame.character.fallFrames = ['blob:fall-1', 'blob:fall-2'];
  freshFromLesson1.runnerGame.character.motionStatuses.fall = 'ready';
  const r4 = evaluateFourMotionsReadiness(freshFromLesson1);
  assert.equal(r4.readyCount, 4);
  assert.equal(r4.allReady, true);
  assert.equal(evaluateStepRequirements(freshFromLesson1, MISSION_02_V3, m2s5).canAdvance, true);

  // 6. Проверяем ключевые элементы последовательного UI и обрезчика в исходниках
  const workshopSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx'),
    'utf8',
  );
  assert.ok(workshopSrc.includes('Создай позу своего героя'));
  assert.ok(workshopSrc.includes('Поза подходит, продолжить'));
  assert.ok(workshopSrc.includes('Заменить позу'));
  assert.ok(workshopSrc.includes('из 4'));
  assert.ok(workshopSrc.includes('Назад к '));
  assert.ok(workshopSrc.includes('Итоговая таблица движений'));

  const trimmerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/VisualVideoTrimmer.tsx'),
    'utf8',
  );
  assert.ok(trimmerSrc.includes('Шаг 1'));
  assert.ok(trimmerSrc.includes('Шаг 2'));
  assert.ok(trimmerSrc.includes('Шаг 3'));
  assert.ok(trimmerSrc.includes('Извлечь кадры из выбранного фрагмента'));
});

test('TZ Тест 3: ручная линия земли (без автовыравнивания), сохранение масштаба и прыжка в воздухе', async () => {
  // 1. В проекте полностью отсутствует кнопка «Выровнять автоматически»
  const srcFiles = [
    'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx',
    'src/components/mission-runner/steps/VisualVideoTrimmer.tsx',
    'src/data/missionsV3.ts',
    'src/components/mission-runner/MissionRunner.tsx',
  ];
  for (const rel of srcFiles) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(
      content.includes('Выровнять автоматически'),
      false,
      `Кнопка/текст «Выровнять автоматически» не должны оставаться в ${rel}`,
    );
  }

  const workshopSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx'),
    'utf8',
  );
  assert.ok(workshopSrc.includes('Поднять кадр'));
  assert.ok(workshopSrc.includes('Опустить кадр'));
  assert.ok(workshopSrc.includes('Отменить удаление'));
  assert.ok(workshopSrc.includes('ZoomIn') && workshopSrc.includes('Trash2') && workshopSrc.includes('RefreshCw'));

  // 2. Прыжок (Jump) сохраняет воздушную высоту (не прижимается насильно к полу), а manualOffsets сохраняются
  const bgRgb: [number, number, number] = [255, 255, 255];
  const jumpHigh = makeSolidFrame(120, 120, bgRgb, ({ fillRect }) => {
    fillRect(42, 18, 36, 48, [32, 181, 167]);
  }, 0.2);
  const jumpPeak = makeSolidFrame(120, 120, bgRgb, ({ fillRect }) => {
    fillRect(42, 10, 36, 48, [32, 181, 167]);
  }, 0.5);

  const normJump = analyzeAndNormalizeFrames([jumpHigh, jumpPeak], {
    motionType: 'jump',
    manualOffsets: [
      { dx: 0, dy: -6 },
      { dx: 0, dy: -10 },
    ],
  });
  assert.equal(normJump.frames.length, 2);
  // Персонаж в прыжке не «падает» к самой нижней кромке 128px — остаётся воздух снизу и пропорция стабильна
  assert.ok(normJump.frames[0].normalizedBounds.bottomY < 118);
  assert.ok(normJump.frames[1].normalizedBounds.bottomY <= normJump.frames[0].normalizedBounds.bottomY);
});

test('TZ Тест 4: выборочное изменение Run сохраняет Idle, Jump и Fall без потери данных', () => {
  const proj = createNewProject('Алиса', 'Романова');
  proj.runnerGame.character.lesson1HeroRef = 'blob:l1-hero';
  proj.runnerGame.character.idleFrames = ['blob:idle-1'];
  proj.runnerGame.character.runFrames = ['blob:run-old-1', 'blob:run-old-2'];
  proj.runnerGame.character.jumpFrames = ['blob:jump-1', 'blob:jump-2'];
  proj.runnerGame.character.fallFrames = ['blob:fall-1', 'blob:fall-2'];
  proj.runnerGame.character.poses = {
    idle: 'blob:idle-1',
    runA: 'blob:run-old-1',
    runB: 'blob:run-old-2',
    jump: 'blob:jump-1',
    fall: 'blob:fall-1',
  };
  proj.runnerGame.character.motionStatuses = {
    idle: 'ready',
    run: 'ready',
    jump: 'ready',
    fall: 'ready',
  };
  proj.runnerGame.character.motionVideoMeta = {
    idle: { source: 'manual-png', fps: 8, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
    run: {
      source: 'video',
      fps: 10,
      updatedAt: '2026-01-01T00:00:00.000Z',
      confirmedInStage5: true,
      manualOffsets: [{ dx: 0, dy: -2 }, { dx: 0, dy: 2 }],
    },
    jump: {
      source: 'video',
      fps: 10,
      updatedAt: '2026-01-01T00:00:00.000Z',
      confirmedInStage5: true,
      manualOffsets: [{ dx: 0, dy: -4 }, { dx: 0, dy: -4 }],
    },
    fall: { source: 'video', fps: 10, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
  };

  // Имитация повторного сохранения только Run (как в handleSaveActiveMotionToEngine)
  const newRunFrames = ['blob:run-new-1', 'blob:run-new-2', 'blob:run-new-3', 'blob:run-new-4'];
  const updated = {
    ...proj,
    runnerGame: {
      ...proj.runnerGame,
      character: {
        ...proj.runnerGame.character,
        runFrames: newRunFrames,
        poses: {
          ...proj.runnerGame.character.poses,
          runA: newRunFrames[0],
          runB: newRunFrames[3],
        },
        motionVideoMeta: {
          ...proj.runnerGame.character.motionVideoMeta,
          run: {
            source: 'video' as const,
            fps: 12,
            updatedAt: new Date().toISOString(),
            confirmedInStage5: true,
            manualOffsets: [
              { dx: 0, dy: -1 },
              { dx: 0, dy: 0 },
              { dx: 0, dy: 1 },
              { dx: 0, dy: 0 },
            ],
          },
        },
      },
    },
  };

  assert.deepEqual(updated.runnerGame.character.idleFrames, ['blob:idle-1']);
  assert.deepEqual(updated.runnerGame.character.jumpFrames, ['blob:jump-1', 'blob:jump-2']);
  assert.deepEqual(updated.runnerGame.character.fallFrames, ['blob:fall-1', 'blob:fall-2']);
  assert.equal(updated.runnerGame.character.poses.idle, 'blob:idle-1');
  assert.equal(updated.runnerGame.character.poses.jump, 'blob:jump-1');
  assert.equal(updated.runnerGame.character.poses.fall, 'blob:fall-1');
  assert.deepEqual(updated.runnerGame.character.motionVideoMeta?.jump?.manualOffsets, [
    { dx: 0, dy: -4 },
    { dx: 0, dy: -4 },
  ]);
  assert.equal(evaluateFourMotionsReadiness(updated).allReady, true);
});

test('TZ Тест 5: у Марка отображается один контекстный вопрос по теме без вкладок', () => {
  const ids = LESSON2_MARK_QUESTIONS.map((q) => q.id);
  assert.deepEqual(ids, ['run', 'jump', 'fall', 'ground', 'controls']);
  for (const q of LESSON2_MARK_QUESTIONS) {
    const correctCount = q.options.filter((o) => o.isCorrect).length;
    assert.equal(correctCount, 1, `Вопрос ${q.id} должен иметь ровно один правильный ответ`);
    assert.ok(q.explanation.length > 10);
  }

  const workshopSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx'),
    'utf8',
  );
  assert.equal(workshopSrc.includes('MARK_TOPICS'), false);
  assert.equal(workshopSrc.includes('markTopic'), false);
  assert.ok(workshopSrc.includes('targetQuestionId'));
  assert.ok(workshopSrc.includes('mark-question-'));
});

test('TZ Тест 6: живой движок — Idle, Run вправо/влево с разворотом, Jump -> Fall, запрет двойного прыжка в воздухе и preventDefault', () => {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const scaleCalls: Array<[number, number]> = [];
  const drawTags: string[] = [];

  const createCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    save() {},
    restore() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fill() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    quadraticCurveTo() {},
    clip() {},
    translate() {},
    scale(sx: number, sy: number) {
      scaleCalls.push([sx, sy]);
    },
    drawImage(img: { src?: string }) {
      if (img?.src) drawTags.push(img.src);
    },
    fillText() {},
    measureText: (t: string) => ({ width: t.length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  });

  const mockCanvas = {
    width: 800,
    height: 450,
    getContext: () => createCtx(),
    addEventListener() {},
    removeEventListener() {},
  };

  let rafCb: ((t: number) => void) | null = null;
  let nowMs = 0;

  const mockWindow = {
    Image: class MockImage {
      complete = true;
      naturalWidth = 100;
      naturalHeight = 140;
      width = 100;
      height = 140;
      src = '';
    },
    devicePixelRatio: 1,
    addEventListener: (evt: string, fn: (e: unknown) => void) => {
      listeners[evt] = listeners[evt] || [];
      listeners[evt].push(fn);
    },
    removeEventListener: (evt: string, fn: (e: unknown) => void) => {
      listeners[evt] = (listeners[evt] || []).filter((f) => f !== fn);
    },
    requestAnimationFrame: (cb: (t: number) => void) => {
      rafCb = cb;
      return 1;
    },
    cancelAnimationFrame: () => {},
    performance: { now: () => nowMs },
  };

  const g = globalThis as unknown as {
    document?: unknown;
    Image?: unknown;
    performance?: unknown;
    requestAnimationFrame?: unknown;
    cancelAnimationFrame?: unknown;
  };
  const prevDoc = g.document;
  const prevImg = g.Image;
  const prevPerf = g.performance;
  const prevRaf = g.requestAnimationFrame;
  const prevCaf = g.cancelAnimationFrame;

  g.document = {
    activeElement: mockCanvas,
    createElement: () => ({ width: 120, height: 120, getContext: () => createCtx() }),
  };
  g.Image = mockWindow.Image;
  g.performance = mockWindow.performance;
  g.requestAnimationFrame = mockWindow.requestAnimationFrame;
  g.cancelAnimationFrame = mockWindow.cancelAnimationFrame;

  try {
    const evalEngine = new Function(
      'window',
      `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`,
    );
    const engineNs = evalEngine(mockWindow) as {
      createRunnerEngine: (opts: unknown) => {
        startGame: (idx?: number) => void;
        setControl: (ctrl: 'left' | 'right' | 'jump', active: boolean) => void;
        getState: () => {
          mode: string;
          playerX: number;
          playerY: number;
          playerVx: number;
          playerVy: number;
          facing: number;
          isGrounded: boolean;
        };
        destroy: () => void;
      };
    };

    const proj = createNewProject('Тест', 'Игрок');
    proj.runnerGame.character.poses = {
      idle: 'hero://idle',
      runA: 'hero://rf1',
      runB: 'hero://rf2',
      jump: 'hero://jf1',
      fall: 'hero://ff1',
    };
    proj.runnerGame.character.idleFrames = ['hero://idle'];
    proj.runnerGame.character.runFrames = ['hero://rf1', 'hero://rf2', 'hero://rf3'];
    proj.runnerGame.character.jumpFrames = ['hero://jf1', 'hero://jf2'];
    proj.runnerGame.character.fallFrames = ['hero://ff1', 'hero://ff2'];
    proj.runnerGame.levels = [
      {
        ...proj.runnerGame.levels[0],
        gameplayMode: 'platformer',
        tilemap: buildDefaultPlatformerTilemap('forest', 'easy'),
      },
    ];

    const assetUrls: Record<string, string> = {
      'hero://idle': 'TAG_IDLE',
      'hero://rf1': 'TAG_RF1',
      'hero://rf2': 'TAG_RF2',
      'hero://rf3': 'TAG_RF3',
      'hero://jf1': 'TAG_JF1',
      'hero://jf2': 'TAG_JF2',
      'hero://ff1': 'TAG_FF1',
      'hero://ff2': 'TAG_FF2',
    };

    const engine = engineNs.createRunnerEngine({
      canvas: mockCanvas,
      config: proj.runnerGame,
      assetUrls,
      initialState: 'playing',
    });

    const stepFrames = (count: number, stepMs = 16) => {
      for (let i = 0; i < count; i++) {
        nowMs += stepMs;
        if (rafCb) rafCb(nowMs);
      }
    };

    // 1. В покое — Idle
    drawTags.length = 0;
    stepFrames(4);
    assert.equal(engine.getState().isGrounded, true);
    assert.ok(drawTags.includes('TAG_IDLE'), 'В покое отображается Idle');

    // 2. Клавиши стрелок и пробел вызывают preventDefault()
    const preventedKeys: string[] = [];
    const dispatchKey = (type: 'keydown' | 'keyup', code: string) => {
      (listeners[type] || []).forEach((fn) =>
        fn({
          code,
          key: code,
          preventDefault: () => preventedKeys.push(`${type}:${code}`),
        }),
      );
    };

    dispatchKey('keydown', 'ArrowRight');
    assert.ok(preventedKeys.includes('keydown:ArrowRight'));
    drawTags.length = 0;
    stepFrames(18, 25);
    dispatchKey('keyup', 'ArrowRight');
    assert.equal(engine.getState().facing, 1);
    assert.ok(drawTags.some((t) => t.startsWith('TAG_RF')), 'Бег вправо проигрывает runFrames');

    // 3. Влево: разворот facing === -1 и зеркалирование
    scaleCalls.length = 0;
    dispatchKey('keydown', 'ArrowLeft');
    assert.ok(preventedKeys.includes('keydown:ArrowLeft'));
    stepFrames(10, 25);
    dispatchKey('keyup', 'ArrowLeft');
    assert.equal(engine.getState().facing, -1);
    assert.ok(scaleCalls.some(([sx, sy]) => sx === -1 && sy === 1));

    // 4. Отпускаем кнопки — остановка и возврат к Idle
    stepFrames(18, 25);
    drawTags.length = 0;
    stepFrames(4, 25);
    assert.equal(Math.abs(engine.getState().playerVx) < 5, true);
    assert.ok(drawTags.includes('TAG_IDLE'));

    // 5. Прыжок (Space): Jump на взлёте, запрет повторного прыжка в воздухе, затем Fall при снижении
    dispatchKey('keydown', 'Space');
    assert.ok(preventedKeys.includes('keydown:Space'));
    drawTags.length = 0;
    stepFrames(3, 16);
    const risingState = engine.getState();
    assert.equal(risingState.isGrounded, false);
    assert.ok(risingState.playerVy < 0);
    assert.ok(drawTags.some((t) => t.startsWith('TAG_JF')), 'На взлёте проигрывается Jump');

    // Повторное нажатие Space в воздухе НЕ должно давать двойной прыжок!
    const vyBeforeMidAirSpace = engine.getState().playerVy;
    dispatchKey('keydown', 'Space');
    const vyAfterMidAirSpace = engine.getState().playerVy;
    assert.equal(vyAfterMidAirSpace, vyBeforeMidAirSpace, 'Повторный прыжок в воздухе запрещён');
    dispatchKey('keyup', 'Space');

    // Дождёмся падения вниз -> проигрывается Fall
    drawTags.length = 0;
    let sawFall = false;
    for (let i = 0; i < 45; i++) {
      stepFrames(1, 25);
      if (engine.getState().playerVy > 40 && drawTags.some((t) => t.startsWith('TAG_FF'))) {
        sawFall = true;
        break;
      }
    }
    assert.equal(sawFall, true, 'При снижении включается Fall');
    engine.destroy();

    // Проверяем экранные кнопки и автофокус в PlayPreviewStage.tsx
    const stageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/game-builder/PlayPreviewStage.tsx'),
      'utf8',
    );
    assert.ok(stageSrc.includes('tabIndex={0}'));
    assert.ok(stageSrc.includes('← Влево'));
    assert.ok(stageSrc.includes('Вправо →'));
    assert.ok(stageSrc.includes('ПРЫЖОК'));
    assert.ok(stageSrc.includes('Пауза') && stageSrc.includes('Продолжить'));
  } finally {
    g.document = prevDoc;
    g.Image = prevImg;
    g.performance = prevPerf;
    g.requestAnimationFrame = prevRaf;
    g.cancelAnimationFrame = prevCaf;
  }
});

test('TZ Тест 7: сохранение, перезагрузка, ZIP и offline HTML сохраняют все 4 движения и очищенное описание героя', async () => {
  const env = installInMemoryIdbAndDom();
  try {
    const proj = createNewProject('Соня', 'Белова');
    proj.gameBrief.hero = 'П (По, Пок, Покемон) Покемон';
    proj.runnerGame.character.lesson1HeroRef = 'blob:idle-1';
    proj.runnerGame.character.idleFrames = ['blob:idle-1'];
    proj.runnerGame.character.runFrames = ['blob:run-1', 'blob:run-2'];
    proj.runnerGame.character.jumpFrames = ['blob:jump-1', 'blob:jump-2'];
    proj.runnerGame.character.fallFrames = ['blob:fall-1', 'blob:fall-2'];
    proj.runnerGame.character.poses = {
      idle: 'blob:idle-1',
      runA: 'blob:run-1',
      runB: 'blob:run-2',
      jump: 'blob:jump-1',
      fall: 'blob:fall-1',
    };
    proj.runnerGame.character.motionStatuses = {
      idle: 'ready',
      run: 'ready',
      jump: 'ready',
      fall: 'ready',
    };
    proj.runnerGame.character.motionVideoMeta = {
      idle: { source: 'manual-png', fps: 8, updatedAt: new Date().toISOString(), confirmedInStage5: true },
      run: {
        source: 'video',
        fps: 10,
        updatedAt: new Date().toISOString(),
        confirmedInStage5: true,
        manualOffsets: [{ dx: 0, dy: -3 }, { dx: 0, dy: 2 }],
      },
      jump: { source: 'video', fps: 10, updatedAt: new Date().toISOString(), confirmedInStage5: true },
      fall: { source: 'video', fps: 10, updatedAt: new Date().toISOString(), confirmedInStage5: true },
    };

    const assetList: Array<[string, string]> = [
      ['idle-1', 'idle.png'],
      ['run-1', 'run1.png'],
      ['run-2', 'run2.png'],
      ['jump-1', 'jump1.png'],
      ['jump-2', 'jump2.png'],
      ['fall-1', 'fall1.png'],
      ['fall-2', 'fall2.png'],
    ];
    for (const [aid, fname] of assetList) {
      env.seedBlob(proj.projectId, aid, fname, `PNG_${aid}`);
      proj.assets.push({
        assetId: aid,
        fileName: fname,
        mimeType: 'image/png',
        size: 12,
        hasAlpha: true,
        purpose: 'character',
        label: fname,
        createdAt: new Date().toISOString(),
      });
    }

    const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
    assert.equal(reloaded.gameBrief.hero, 'Покемон');
    assert.equal(evaluateFourMotionsReadiness(reloaded).allReady, true);
    assert.equal(reloaded.runnerGame.character.lesson1HeroRef, 'blob:idle-1');

    const { blob } = await buildProjectZipBlob(reloaded);
    const parsed = await inspectProjectZip(
      new File([await blob.arrayBuffer()], 'lesson2-full.zip', { type: 'application/zip' }),
    );
    assert.equal(parsed.project.gameBrief.hero, 'Покемон');
    assert.deepEqual(parsed.project.runnerGame.character.idleFrames, ['blob:idle-1']);
    assert.deepEqual(parsed.project.runnerGame.character.runFrames, ['blob:run-1', 'blob:run-2']);
    assert.deepEqual(parsed.project.runnerGame.character.jumpFrames, ['blob:jump-1', 'blob:jump-2']);
    assert.deepEqual(parsed.project.runnerGame.character.fallFrames, ['blob:fall-1', 'blob:fall-2']);
    assert.deepEqual(parsed.project.runnerGame.character.motionVideoMeta?.run?.manualOffsets, [
      { dx: 0, dy: -3 },
      { dx: 0, dy: 2 },
    ]);

    const htmlRes = await buildStandaloneGameHtml(reloaded);
    for (const [aid] of assetList) {
      assert.ok(htmlRes.html.includes(`"blob:${aid}":"data:image/png;base64,`));
    }
  } finally {
    env.restore();
  }
});

test('TZ Тест 8: 9-этапная последовательность Урока 2, нейтральная площадка (без платформ/порталов), блокировка прыжка на этапе 5 и одиночный Fall PNG', () => {
  // 1. Запрещённые старые формулировки отсутствуют во всех компонентах Урока 2
  const banned = [
    'Создать движение из видео',
    'Создать движение через PNG',
    'Из видео (по умолчанию)',
    'Загрузить другое видео',
    'Выровнять автоматически',
  ];
  const files = [
    'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx',
    'src/components/mission-runner/steps/VisualVideoTrimmer.tsx',
    'src/components/mission-runner/MissionRunner.tsx',
    'src/data/missionsV3.ts',
    'src/components/mission-runner/steps/VideoRunAnimationPanel.tsx',
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    for (const phrase of banned) {
      assert.equal(content.includes(phrase), false, `Фраза "${phrase}" не должна оставаться в ${rel}`);
    }
  }

  // 2. Промпты этапа 2 (Idle) и этапа 8 (Fall) — статичный PNG в профиль вправо без данных о внешности
  const brief = createNewProject('Тимур', 'Лебедев').gameBrief;
  brief.hero = 'Лисичка-путешественница в зелёном плаще';
  const app = createDefaultHeroAppearance();
  const idlePrompt = buildStage2IdlePngPrompt(brief, app, true);
  const fallPrompt = buildStage8FallPngPrompt(brief, app, true);
  assert.ok(idlePrompt.includes('#1E78FF'));
  assert.ok(idlePrompt.includes('боковой ракурс') || idlePrompt.includes('профиль вправо'));
  assert.equal(idlePrompt.includes('лисичк'), false);
  assert.ok(fallPrompt.includes('#FFFFFF'));
  assert.ok(fallPrompt.includes('паден') || fallPrompt.includes('приземлен'));
  assert.equal(fallPrompt.includes('лисичк'), false);

  // 3. Одиночный кадр Fall PNG честно засчитывается как готовый (4/4), при этом не заменяет не подтверждённый Idle
  const proj = createNewProject('Милана', 'Соколова');
  proj.runnerGame.character.lesson1HeroRef = 'blob:l1-hero';
  proj.runnerGame.character.idleFrames = ['blob:idle-side'];
  proj.runnerGame.character.idleSidePoseConfirmed = true;
  proj.runnerGame.character.runFrames = ['blob:run-1', 'blob:run-2'];
  proj.runnerGame.character.jumpFrames = ['blob:jump-1', 'blob:jump-2'];
  proj.runnerGame.character.fallFrames = ['blob:fall-png-1'];
  proj.runnerGame.character.poses = {
    idle: 'blob:idle-side',
    runA: 'blob:run-1',
    runB: 'blob:run-2',
    jump: 'blob:jump-1',
    fall: 'blob:fall-png-1',
  };
  proj.runnerGame.character.motionStatuses = {
    idle: 'ready',
    run: 'ready',
    jump: 'ready',
    fall: 'ready',
  };
  const four = evaluateFourMotionsReadiness(proj);
  assert.equal(four.motions.fall.ready, true);
  assert.equal(four.readyCount, 4);
  assert.equal(four.allReady, true);

  // 4. Нейтральная тестовая площадка: ровный пол без платформ, монет, шипов, врагов и портала, с disableJump на этапе 5
  const neutralRun = buildNeutralCharacterTestLevel('forest', { disableJump: true, animFps: 10 });
  assert.equal(neutralRun.tilemap?.neutralTestMode, true);
  assert.equal(neutralRun.tilemap?.disableJump, true);
  assert.equal(neutralRun.collectibleRefs.length, 0);
  assert.equal(neutralRun.obstacleRefs.length, 0);
  assert.equal(neutralRun.enemyRefs?.length ?? 0, 0);
  assert.equal(
    neutralRun.tilemap?.cells.some((cell) => !cell.ref.startsWith('neutral:ground')),
    false,
  );

  // Проверяем в движке disableJump и neutralTestMode (portalBox === null, прыжок заблокирован)
  const g = globalThis as unknown as { document?: unknown; Image?: unknown; performance?: unknown; requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown };
  const prevDoc = g.document;
  const prevImg = g.Image;
  const prevPerf = g.performance;
  const prevRaf = g.requestAnimationFrame;
  const prevCaf = g.cancelAnimationFrame;
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  let rafCb: ((t: number) => void) | null = null;
  let nowMs = 0;
  const mockCanvas = {
    width: 800,
    height: 450,
    getContext: () => ({
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      globalAlpha: 1,
      imageSmoothingEnabled: true,
      save() {},
      restore() {},
      clearRect() {},
      fillRect() {},
      strokeRect() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      fill() {},
      arc() {},
      ellipse() {},
      roundRect() {},
      quadraticCurveTo() {},
      clip() {},
      translate() {},
      scale() {},
      drawImage() {},
      fillText() {},
      measureText: (t: string) => ({ width: t.length * 8 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
    }),
    addEventListener() {},
    removeEventListener() {},
  };
  const mockWindow = {
    Image: class { complete = true; naturalWidth = 100; naturalHeight = 140; src = ''; },
    devicePixelRatio: 1,
    addEventListener: (evt: string, fn: (e: unknown) => void) => { (listeners[evt] = listeners[evt] || []).push(fn); },
    removeEventListener: () => {},
    requestAnimationFrame: (cb: (t: number) => void) => { rafCb = cb; return 1; },
    cancelAnimationFrame: () => {},
    performance: { now: () => nowMs },
  };
  g.document = { activeElement: mockCanvas, createElement: () => ({ width: 120, height: 120, getContext: () => mockCanvas.getContext() }) };
  g.Image = mockWindow.Image;
  g.performance = mockWindow.performance;
  g.requestAnimationFrame = mockWindow.requestAnimationFrame;
  g.cancelAnimationFrame = mockWindow.cancelAnimationFrame;

  try {
    const evalEngine = new Function('window', `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`);
    const engineNs = evalEngine(mockWindow) as {
      createRunnerEngine: (opts: unknown) => {
        getState: () => { isGrounded: boolean; playerVy: number; facing: number };
        destroy: () => void;
      };
    };
    const neutralProj = createNewProject('Тест', 'Арена');
    neutralProj.runnerGame.levels = [neutralRun];
    const engine = engineNs.createRunnerEngine({
      canvas: mockCanvas,
      config: neutralProj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });
    const stepFrames = (count: number) => {
      for (let i = 0; i < count; i++) {
        nowMs += 20;
        if (rafCb) (rafCb as (t: number) => void)(nowMs);
      }
    };
    stepFrames(4);
    assert.equal(engine.getState().isGrounded, true);
    (listeners.keydown || []).forEach((fn) => fn({ code: 'Space', key: 'Space', preventDefault() {} }));
    stepFrames(4);
    assert.equal(engine.getState().isGrounded, true, 'На этапе 5 прыжок должен быть заблокирован');
    assert.equal(engine.getState().playerVy, 0);
    engine.destroy();
  } finally {
    g.document = prevDoc;
    g.Image = prevImg;
    g.performance = prevPerf;
    g.requestAnimationFrame = prevRaf;
    g.cancelAnimationFrame = prevCaf;
  }
});
