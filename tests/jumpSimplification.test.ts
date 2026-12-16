import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { MISSION_02_V3 } from '../src/data/missionsV3';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';
import { buildProjectZipBlob } from '../src/storage/zipExport';
import { inspectProjectZip } from '../src/storage/zipImport';
import {
  VIDEO_BG_COLOR_OPTIONS,
  buildHeroJumpVideoPrompt,
  buildMotionPosePngPrompt,
  buildStageJumpPosePngPrompt,
  createDefaultHeroAppearance,
} from '../src/utils/heroPromptBuilder';
import {
  JPG_REJECT_ERROR,
  JUMP_VIDEO_REJECT_ERROR,
  inspectJumpPosePngBuffer,
  inspectSingleJumpPosePng,
} from '../src/utils/photoroomFramePipeline';
import { evaluateFourMotionsReadiness, evaluateStepRequirements } from '../src/utils/stepGating';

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
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  };

  const makeReq = <T>(resolver: () => T) => {
    const req: {
      result?: T;
      error?: unknown;
      onsuccess?: ((e: unknown) => void) | null;
      onerror?: ((e: unknown) => void) | null;
    } = {};
    queueMicrotask(() => {
      try {
        req.result = resolver();
        req.onsuccess?.({ target: req });
      } catch (err) {
        req.error = err;
        req.onerror?.({ target: req });
      }
    });
    return req;
  };

  const fakeDb = {
    objectStoreNames: { contains: () => true },
    transaction: () => {
      const tx: {
        error?: unknown;
        oncomplete?: (() => void) | null;
        onerror?: (() => void) | null;
        objectStore: () => unknown;
      } = {
        oncomplete: null,
        onerror: null,
        objectStore: () => ({
          put: (item: {
            id: string;
            projectId: string;
            assetId: string;
            fileName: string;
            blob: Blob;
          }) => {
            blobStore.set(item.id, item);
            queueMicrotask(() => tx.oncomplete?.());
            return makeReq(() => item.id);
          },
          get: (id: string) => makeReq(() => blobStore.get(id)),
          delete: (id: string) => {
            blobStore.delete(id);
            queueMicrotask(() => tx.oncomplete?.());
            return makeReq(() => undefined);
          },
          index: () => ({
            getAll: (projectId: string) =>
              makeReq(() =>
                Array.from(blobStore.values()).filter((v) => v.projectId === projectId),
              ),
          }),
        }),
      };
      return tx;
    },
  };

  g.indexedDB = {
    open: () => {
      const req: {
        result?: unknown;
        onupgradeneeded?: ((e: unknown) => void) | null;
        onsuccess?: ((e: unknown) => void) | null;
        onerror?: ((e: unknown) => void) | null;
      } = {};
      queueMicrotask(() => {
        req.result = fakeDb;
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };

  g.FileReader = class MockFileReader {
    result: string | ArrayBuffer | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(blob: Blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          this.onload?.();
        })
        .catch(() => this.onerror?.());
    }
  };

  return {
    seedBlob(projectId: string, assetId: string, fileName: string, content: string) {
      blobStore.set(`${projectId}:${assetId}`, {
        id: `${projectId}:${assetId}`,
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

function makeTestRgba(
  w: number,
  h: number,
  painter: (x: number, y: number) => [number, number, number, number],
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = painter(x, y);
      const idx = (y * w + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = a;
    }
  }
  return rgba;
}

function setupMockEngine() {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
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
    scale() {},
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

  const evalEngine = new Function(
    'window',
    `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`,
  );
  const engineNs = evalEngine(mockWindow) as {
    createRunnerEngine: (opts: unknown) => {
      getState: () => {
        mode: string;
        animState: string;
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

  return {
    engineNs,
    mockCanvas,
    drawTags,
    dispatchKey(type: 'keydown' | 'keyup', code: string) {
      (listeners[type] || []).forEach((fn) =>
        fn({ code, key: code, preventDefault() {} }),
      );
    },
    stepFrames(count: number, stepMs = 16) {
      for (let i = 0; i < count; i++) {
        nowMs += stepMs;
        if (rafCb) rafCb(nowMs);
      }
    },
    restore() {
      g.document = prevDoc;
      g.Image = prevImg;
      g.performance = prevPerf;
      g.requestAnimationFrame = prevRaf;
      g.cancelAnimationFrame = prevCaf;
    },
  };
}

test('Jump Simplification 1: Prompt builder describes a single static PNG jump pose with zero video/frame wording and preserves legacy buildHeroJumpVideoPrompt', () => {
  const proj = createNewProject('Тимур', 'Лебедев');
  proj.gameBrief.hero = 'Рыжий кот-акробат в синем жилете и жёлтом шарфе';
  const app = createDefaultHeroAppearance();
  app.clothing = 'Свой вариант';
  app.customClothing = 'синий жилет';
  app.palette = 'синий и жёлтый';

  const whitePrompt = buildStageJumpPosePngPrompt(proj.gameBrief, app, true);
  assert.ok(whitePrompt.includes('Используй загруженного персонажа'));
  assert.equal(whitePrompt.includes('синий жилет'), false);
  assert.equal(whitePrompt.includes('Рыжий кот'), false);
  assert.ok(whitePrompt.includes('боковой вид, профиль вправо'));
  assert.ok(whitePrompt.includes('в воздухе в верхней точке прыжка'));
  assert.ok(whitePrompt.includes('Обе ноги согнуты в коленях и немного подняты'));
  assert.ok(whitePrompt.includes('без последовательности действий, без нескольких поз, без серии картинок'));
  assert.ok(whitePrompt.includes('свободное пространство вокруг силуэта'));
  assert.ok(whitePrompt.includes('без теней, узоров, градиентов, земли, пола и декораций'));
  assert.ok(whitePrompt.includes('#FFFFFF'));

  const lowerWhite = whitePrompt.toLowerCase();
  for (const forbidden of [
    'создай видео',
    'короткий ролик',
    'начинает движение',
    'поднимается вверх',
    'длительность',
    'кадры',
    'кадров',
    'сетки кадров',
    'сетка кадров',
  ]) {
    assert.equal(lowerWhite.includes(forbidden), false, `Jump prompt must NOT contain "${forbidden}"`);
  }

  const contrastOpt = VIDEO_BG_COLOR_OPTIONS.find((o) => o.id === 'bright-blue')!;
  const bluePrompt = buildStageJumpPosePngPrompt(proj.gameBrief, app, true, contrastOpt);
  assert.ok(bluePrompt.includes(contrastOpt.hex));

  // buildMotionPosePngPrompt('jump') routes to the new static prompt
  assert.equal(
    buildMotionPosePngPrompt('jump', proj.gameBrief, app, true),
    whitePrompt,
  );

  // Legacy buildHeroJumpVideoPrompt still exists intact
  const legacyPrompt = buildHeroJumpVideoPrompt(proj.gameBrief, app, true);
  assert.ok(legacyPrompt.includes('Действие (Jump)'));
});

test('Jump Simplification 2: Single-frame PNG inspection validates PNG, transparency, emptiness, clipping, holes/halo, and rejects JPG & video formats', async () => {
  // 1. Valid transparent PNG with margin
  const cleanRgba = makeTestRgba(128, 128, (x, y) =>
    x >= 34 && x <= 94 && y >= 20 && y <= 104 ? [32, 181, 167, 255] : [0, 0, 0, 0],
  );
  const cleanRes = inspectJumpPosePngBuffer(cleanRgba, 128, 128, 'hero_jump.png', 'image/png');
  assert.equal(cleanRes.valid, true);
  assert.equal(cleanRes.hasTransparency, true);
  assert.equal(cleanRes.isEmpty, false);
  assert.equal(cleanRes.isClipped, false);
  assert.equal(cleanRes.borderClean, true);
  assert.equal(cleanRes.hasInteriorHoles, false);
  assert.equal(cleanRes.hasContourHalo, false);

  // 2. Opaque PNG rejected with specific PhotoRoom instruction
  const opaqueRgba = makeTestRgba(100, 100, () => [255, 255, 255, 255]);
  const opaqueRes = inspectJumpPosePngBuffer(opaqueRgba, 100, 100, 'jump.png', 'image/png');
  assert.equal(opaqueRes.valid, false);
  assert.equal(opaqueRes.hasTransparency, false);
  assert.ok(opaqueRes.errorMessage?.includes('PhotoRoom'));
  assert.ok(opaqueRes.recommendation?.includes('PNG'));
  assert.equal(opaqueRes.errorMessage?.includes('Файл некорректен'), false);

  // 3. Empty PNG rejected
  const emptyRgba = makeTestRgba(100, 100, () => [0, 0, 0, 0]);
  const emptyRes = inspectJumpPosePngBuffer(emptyRgba, 100, 100, 'empty.png', 'image/png');
  assert.equal(emptyRes.valid, false);
  assert.equal(emptyRes.isEmpty, true);
  assert.ok(emptyRes.errorMessage && emptyRes.recommendation);

  // 4. Heavily clipped / unclean border fails with actionable clipping/border guidance
  const clippedRgba = makeTestRgba(100, 100, (x, y) =>
    x === 0 || x === 99 || y === 0 || y === 99 || (x > 25 && x < 75 && y > 20 && y < 80)
      ? [32, 181, 167, 255]
      : [0, 0, 0, 0],
  );
  const clippedRes = inspectJumpPosePngBuffer(clippedRgba, 100, 100, 'clipped.png', 'image/png');
  assert.equal(clippedRes.valid, false);
  assert.equal(clippedRes.isClipped, true);
  assert.ok(clippedRes.errorMessage?.includes('обрезан') || clippedRes.errorMessage?.includes('фон'));
  assert.ok(clippedRes.recommendation?.includes('PhotoRoom'));

  // 5. Interior holes & white contour halo detected as quality checks
  const haloAndHoleRgba = makeTestRgba(100, 100, (x, y) => {
    const inBody = x >= 24 && x <= 76 && y >= 20 && y <= 82;
    const inHole = x >= 44 && x <= 56 && y >= 42 && y <= 56;
    if (inHole) return [0, 0, 0, 0];
    if (!inBody) return [0, 0, 0, 0];
    const onContour = x === 24 || x === 76 || y === 20 || y === 82 || x === 25 || x === 75;
    return onContour ? [248, 248, 248, 120] : [40, 110, 120, 255];
  });
  const haloRes = inspectJumpPosePngBuffer(haloAndHoleRgba, 100, 100, 'halo.png', 'image/png');
  assert.equal(haloRes.valid, true);
  assert.equal(haloRes.hasInteriorHoles, true);
  assert.equal(haloRes.hasContourHalo, true);
  assert.ok(haloRes.warningMessage);

  // 6. JPG extension / MIME rejected
  const jpgFile = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'jump.jpg', {
    type: 'image/jpeg',
  });
  const jpgRes = await inspectSingleJumpPosePng(jpgFile);
  assert.equal(jpgRes.inspection.valid, false);
  assert.equal(jpgRes.inspection.errorMessage, JPG_REJECT_ERROR);
  assert.ok(jpgRes.inspection.recommendation?.includes('PNG'));

  // 7. Fake .png with JPEG magic bytes rejected
  const fakePng = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])], 'disguised.png', {
    type: 'image/png',
  });
  const fakeRes = await inspectSingleJumpPosePng(fakePng);
  assert.equal(fakeRes.inspection.valid, false);
  assert.equal(fakeRes.inspection.errorMessage, JPG_REJECT_ERROR);

  // 8. MP4/MOV/WebM rejected clearly (by name/MIME and magic bytes)
  const mp4Bytes = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
  const mp4File = new File([mp4Bytes], 'jump_video.mp4', { type: 'video/mp4' });
  const mp4Res = await inspectSingleJumpPosePng(mp4File);
  assert.equal(mp4Res.inspection.valid, false);
  assert.equal(mp4Res.inspection.errorMessage, JUMP_VIDEO_REJECT_ERROR);

  const disguisedMp4 = new File([mp4Bytes], 'renamed_video.png', { type: 'image/png' });
  const disguisedMp4Res = await inspectSingleJumpPosePng(disguisedMp4);
  assert.equal(disguisedMp4Res.inspection.valid, false);
  assert.equal(disguisedMp4Res.inspection.errorMessage, JUMP_VIDEO_REJECT_ERROR);
});

test('Jump Simplification 3: 1 transparent PNG completes Jump (no 2nd frame or video required) & UI files stay clean', () => {
  const proj = createNewProject('Алиса', 'Романова');
  proj.runnerGame.character.lesson1HeroRef = 'blob:l1-hero';
  proj.runnerGame.character.idleFrames = ['blob:idle-1'];
  proj.runnerGame.character.idleSidePoseConfirmed = true;
  proj.runnerGame.character.runFrames = ['blob:run-1', 'blob:run-2'];
  proj.runnerGame.character.runCheckConfirmed = true;
  proj.runnerGame.character.jumpFrames = ['blob:jump-1'];
  proj.runnerGame.character.fallFrames = ['blob:fall-1'];
  proj.runnerGame.character.poses = {
    idle: 'blob:idle-1',
    runA: 'blob:run-1',
    runB: 'blob:run-2',
    jump: 'blob:jump-1',
    fall: 'blob:fall-1',
  };
  proj.runnerGame.character.motionMethods = {
    idle: 'manual-png',
    run: 'video',
    jump: 'manual-png',
    fall: 'manual-png',
  };
  proj.runnerGame.character.motionStatuses = {
    idle: 'ready',
    run: 'ready',
    jump: 'ready',
    fall: 'ready',
  };
  proj.runnerGame.character.motionVideoMeta = {
    idle: { source: 'manual-png', fps: 6, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
    run: { source: 'video', fps: 10, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
    jump: { source: 'manual-png', fps: 6, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
    fall: { source: 'manual-png', fps: 8, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
  };

  const four = evaluateFourMotionsReadiness(proj);
  assert.equal(four.motions.jump.ready, true);
  assert.equal(four.motions.jump.frameCount, 1);
  assert.equal(four.motions.jump.method, 'manual-png');
  assert.equal(four.readyCount, 4);
  assert.equal(four.allReady, true);

  const m2s5 = MISSION_02_V3.steps.find((s) => s.id === 'm2-s5-motion-check')!;
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, m2s5).canAdvance, true);

  const jumpStageSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/JumpPoseStage.tsx'),
    'utf8',
  );
  for (const required of [
    'Создадим позу прыжка!',
    'Согни колени, подними ступни',
    'Мне не нужно делать целое видео',
    'Скачать позу героя',
    'Скопировать промпт',
    'Загрузи позу прыжка',
    'Нужно убрать фон?',
    'Открыть PhotoRoom',
    'Добавить второй кадр (необязательно)',
    'Шахматный',
    'Светлый',
    'Тёмный',
    'Нет прозрачных отверстий внутри героя',
    'Контур без светлого ореола',
  ]) {
    assert.ok(jumpStageSrc.includes(required), `JumpPoseStage.tsx must include "${required}"`);
  }
  for (const forbidden of [
    'Студия Яндекса',
    'Qwen Chat',
    'Vidu',
    'Tempamail',
    'Загрузить видео прыжка',
    'video/*',
  ]) {
    assert.equal(jumpStageSrc.includes(forbidden), false, `JumpPoseStage.tsx must NOT include "${forbidden}"`);
  }

  const workshopSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx'),
    'utf8',
  );
  assert.ok(workshopSrc.includes("'jump-pose'"));
  assert.ok(workshopSrc.includes('<JumpPoseStage'));
  assert.equal(workshopSrc.includes("renderVideoPromptStage('jump')"), false);
  assert.equal(workshopSrc.includes("renderTrimAndFramesStage('jump')"), false);
  assert.equal(workshopSrc.includes("renderPhotoRoomStage('jump')"), false);
});

test('Jump Simplification 4: Engine plays 1-frame Jump statically, 2-frame Jump cyclically, handles Space/ArrowUp & mid-air Left/Right', () => {
  const sim = setupMockEngine();
  try {
    // Part A: 1-frame Jump
    const proj1 = createNewProject('Саша', 'Тест1');
    proj1.runnerGame.character.poses = {
      idle: 'hero://idle',
      runA: 'hero://rf1',
      runB: 'hero://rf2',
      jump: 'hero://jf1',
      fall: 'hero://ff1',
    };
    proj1.runnerGame.character.idleFrames = ['hero://idle'];
    proj1.runnerGame.character.runFrames = ['hero://rf1', 'hero://rf2'];
    proj1.runnerGame.character.jumpFrames = ['hero://jf1'];
    proj1.runnerGame.character.fallFrames = ['hero://ff1'];
    proj1.runnerGame.levels = [
      {
        ...proj1.runnerGame.levels[0],
        gameplayMode: 'platformer',
        tilemap: buildDefaultPlatformerTilemap('forest', 'easy'),
      },
    ];

    const assetUrls: Record<string, string> = {
      'hero://idle': 'TAG_IDLE',
      'hero://rf1': 'TAG_RF1',
      'hero://rf2': 'TAG_RF2',
      'hero://jf1': 'TAG_JF1',
      'hero://jf2': 'TAG_JF2',
      'hero://ff1': 'TAG_FF1',
    };

    const eng1 = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj1.runnerGame,
      assetUrls,
      initialState: 'playing',
    });

    sim.stepFrames(3);
    assert.equal(eng1.getState().animState, 'idle');

    // Space jump + mid-air ArrowLeft movement
    sim.drawTags.length = 0;
    sim.dispatchKey('keydown', 'Space');
    sim.dispatchKey('keydown', 'ArrowLeft');
    sim.stepFrames(8, 25);
    assert.equal(eng1.getState().isGrounded, false);
    assert.ok(eng1.getState().playerVy < 0);
    assert.equal(eng1.getState().animState, 'jump');
    assert.equal(eng1.getState().facing, -1);
    assert.ok(eng1.getState().playerVx < 0);
    assert.ok(sim.drawTags.includes('TAG_JF1'), '1-frame Jump draws TAG_JF1 during upward climb');
    assert.equal(sim.drawTags.includes('TAG_FF1'), false, 'Fall frame must not show before downward velocity');

    // Continue until downward fall + landing
    sim.drawTags.length = 0;
    sim.dispatchKey('keyup', 'Space');
    sim.dispatchKey('keyup', 'ArrowLeft');
    let sawFall = false;
    for (let i = 0; i < 60; i++) {
      sim.stepFrames(1, 20);
      if (eng1.getState().animState === 'fall') sawFall = true;
      if (eng1.getState().isGrounded && i > 10) break;
    }
    assert.equal(sawFall, true, 'Must switch to fall when playerVy >= 0');
    assert.ok(sim.drawTags.includes('TAG_FF1'), 'Fall draws TAG_FF1 on descent');
    sim.stepFrames(25, 20);
    assert.equal(eng1.getState().isGrounded, true);
    assert.equal(eng1.getState().animState, 'idle', 'Must not get stuck in jump after landing');
    eng1.destroy();

    // Part B: 2-frame Jump cycles both frames via ArrowUp + ArrowRight
    const proj2 = createNewProject('Даша', 'Тест2');
    proj2.runnerGame.character = {
      ...proj1.runnerGame.character,
      jumpFrames: ['hero://jf1', 'hero://jf2'],
      motionVideoMeta: {
        jump: { source: 'manual-png', fps: 8, updatedAt: '2026-01-01T00:00:00.000Z' },
      },
    };
    proj2.runnerGame.levels = proj1.runnerGame.levels;

    const eng2 = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj2.runnerGame,
      assetUrls,
      initialState: 'playing',
    });

    sim.stepFrames(3);
    sim.drawTags.length = 0;
    sim.dispatchKey('keydown', 'ArrowUp');
    sim.dispatchKey('keydown', 'ArrowRight');
    sim.stepFrames(6, 25); // 150ms mid-air right movement
    assert.equal(eng2.getState().isGrounded, false);
    assert.equal(eng2.getState().facing, 1);
    assert.ok(eng2.getState().playerVx > 0);
    sim.stepFrames(12, 25); // total 450ms -> multiple cycles at 8 fps
    assert.ok(sim.drawTags.includes('TAG_JF1'), '2-frame Jump draws frame 1');
    assert.ok(sim.drawTags.includes('TAG_JF2'), '2-frame Jump cycles to frame 2');
    sim.dispatchKey('keyup', 'ArrowUp');
    sim.dispatchKey('keyup', 'ArrowRight');
    eng2.destroy();
  } finally {
    sim.restore();
  }
});

test('Jump Simplification 5: Persistence, ZIP roundtrip, HTML export, and legacy jump compatibility', async () => {
  const env = installInMemoryIdbAndDom();
  try {
    // Case 1: 1-PNG Jump project
    const p1 = createNewProject('Миша', 'Прыгун');
    p1.runnerGame.character.lesson1HeroRef = 'blob:idle-1';
    p1.runnerGame.character.idleFrames = ['blob:idle-1'];
    p1.runnerGame.character.idleSidePoseConfirmed = true;
    p1.runnerGame.character.runFrames = ['blob:run-1', 'blob:run-2'];
    p1.runnerGame.character.runCheckConfirmed = true;
    p1.runnerGame.character.jumpFrames = ['blob:jump-1'];
    p1.runnerGame.character.fallFrames = ['blob:fall-1'];
    p1.runnerGame.character.lesson2Stage = 'final-check';
    p1.runnerGame.character.poses = {
      idle: 'blob:idle-1',
      runA: 'blob:run-1',
      runB: 'blob:run-2',
      jump: 'blob:jump-1',
      fall: 'blob:fall-1',
    };
    p1.runnerGame.character.motionMethods = {
      idle: 'manual-png',
      run: 'video',
      jump: 'manual-png',
      fall: 'manual-png',
    };
    p1.runnerGame.character.motionStatuses = {
      idle: 'ready',
      run: 'ready',
      jump: 'ready',
      fall: 'ready',
    };
    p1.runnerGame.character.motionVideoMeta = {
      idle: { source: 'manual-png', fps: 6, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
      run: { source: 'video', fps: 10, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
      jump: { source: 'manual-png', animationMethod: 'manual-png', fps: 6, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
      fall: { source: 'manual-png', fps: 8, updatedAt: '2026-01-01T00:00:00.000Z', confirmedInStage5: true },
    };

    const seedAssets = [
      ['idle-1', 'idle.png'],
      ['run-1', 'run1.png'],
      ['run-2', 'run2.png'],
      ['jump-1', 'jump1.png'],
      ['jump-2', 'jump2.png'],
      ['fall-1', 'fall1.png'],
    ];
    for (const [aid, fname] of seedAssets) {
      env.seedBlob(p1.projectId, aid, fname, `PNG_${aid}`);
      p1.assets.push({
        assetId: aid,
        fileName: fname,
        mimeType: 'image/png',
        size: 10,
        hasAlpha: true,
        purpose: 'character',
        label: fname,
        createdAt: '2026-01-01T00:00:00.000Z',
      });
    }

    const reloaded1 = normalizeLoadedProject(JSON.parse(JSON.stringify(p1)));
    assert.deepEqual(reloaded1.runnerGame.character.jumpFrames, ['blob:jump-1']);
    assert.equal(evaluateFourMotionsReadiness(reloaded1).allReady, true);

    const zip1 = await buildProjectZipBlob(reloaded1);
    const parsed1 = await inspectProjectZip(
      new File([await zip1.blob.arrayBuffer()], 'jump1.zip', { type: 'application/zip' }),
    );
    assert.deepEqual(parsed1.project.runnerGame.character.jumpFrames, ['blob:jump-1']);
    const html1 = await buildStandaloneGameHtml(reloaded1);
    assert.ok(html1.html.includes('"blob:jump-1":"data:image/png;base64,'));

    // Case 2: 2-PNG Jump project
    p1.runnerGame.character.jumpFrames = ['blob:jump-1', 'blob:jump-2'];
    const reloaded2 = normalizeLoadedProject(JSON.parse(JSON.stringify(p1)));
    assert.deepEqual(reloaded2.runnerGame.character.jumpFrames, ['blob:jump-1', 'blob:jump-2']);
    const html2 = await buildStandaloneGameHtml(reloaded2);
    assert.ok(html2.html.includes('"blob:jump-2":"data:image/png;base64,'));

    // Case 3: Legacy multi-frame jump project (with jump-trim/jump-photoroom saved) still normalizes cleanly
    p1.runnerGame.character.lesson2Stage = 'jump-photoroom';
    p1.runnerGame.character.jumpFrames = ['blob:jump-1', 'blob:jump-2', 'blob:jump-1'];
    p1.runnerGame.character.motionMethods.jump = 'video';
    p1.runnerGame.character.motionVideoMeta!.jump!.source = 'video';
    const reloadedLegacy = normalizeLoadedProject(JSON.parse(JSON.stringify(p1)));
    assert.equal(reloadedLegacy.runnerGame.character.jumpFrames?.length, 3);
    assert.equal(evaluateFourMotionsReadiness(reloadedLegacy).motions.jump.ready, true);
    assert.equal(evaluateFourMotionsReadiness(reloadedLegacy).allReady, true);
  } finally {
    env.restore();
  }
});
