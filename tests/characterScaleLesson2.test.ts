import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  CHARACTER_SCALE_DEFAULT,
  CHARACTER_SCALE_MAX_PCT,
  CHARACTER_SCALE_MIN_PCT,
  CHARACTER_SCALE_STEP_PCT,
  clampCharacterScale,
} from '../src/components/common/CharacterScaleControl';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';
import { buildProjectZipBlob } from '../src/storage/zipExport';
import { inspectProjectZip } from '../src/storage/zipImport';
import { evaluateFourMotionsReadiness } from '../src/utils/stepGating';

function createStubCanvasCtx(
  onDraw?: (tag: string, w: number, h: number) => void,
  onStrokeRect?: (strokeStyle: string, x: number, y: number, w: number, h: number) => void,
) {
  const ctx: Record<string, unknown> = {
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
    strokeRect(x: number, y: number, w: number, h: number) {
      onStrokeRect?.(String(ctx.strokeStyle), x, y, w, h);
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    clip() {},
    stroke() {},
    fill() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage(img: { src?: string }, _dx: number, _dy: number, dw?: number, dh?: number) {
      if (img?.src && typeof dw === 'number' && typeof dh === 'number') {
        onDraw?.(img.src, dw, dh);
      }
    },
    fillText() {},
    measureText: (t: string) => ({ width: t.length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (_x: number, _y: number, w: number, h: number) => {
      const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      return { data };
    },
  };
  return ctx;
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
      width: 64,
      height: 64,
      getContext: () => createStubCanvasCtx(),
      toDataURL: () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    }),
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

  class MockFileReader {
    result: string | ArrayBuffer | null = null;
    error: unknown = null;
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
        .catch((err) => {
          this.error = err;
          this.onerror?.();
        });
    }
  }
  g.FileReader = MockFileReader;

  return {
    restore: () => {
      g.document = prevDoc;
      g.indexedDB = prevIdb;
      g.FileReader = prevFileReader;
    },
  };
}

function setupMockEngine() {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const drawnSprites: Array<{ tag: string; w: number; h: number }> = [];
  const playerHitboxes: Array<{ w: number; h: number }> = [];

  const mockCanvas = {
    width: 960,
    height: 540,
    getContext: () =>
      createStubCanvasCtx(
        (tag, w, h) => drawnSprites.push({ tag, w, h }),
        (strokeStyle, _x, _y, w, h) => {
          if (strokeStyle === 'rgba(32, 181, 167, 0.95)') {
            playerHitboxes.push({ w, h });
          }
        },
      ),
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
    createElement: () => ({
      width: 100,
      height: 140,
      getContext: () => createStubCanvasCtx(),
    }),
  };
  g.Image = mockWindow.Image;
  g.performance = mockWindow.performance;
  g.requestAnimationFrame = mockWindow.requestAnimationFrame;
  g.cancelAnimationFrame = mockWindow.cancelAnimationFrame;

  const runnerFn = new Function(
    'window',
    `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`,
  );
  const engineNs = runnerFn(mockWindow);

  return {
    engineNs: engineNs as {
      createRunnerEngine: (opts: Record<string, unknown>) => {
        updateConfig: (cfg: unknown, assetUrls?: Record<string, string>) => void;
        getState: () => {
          animState: string;
          isGrounded: boolean;
          playerX: number;
          playerY: number;
          playerVy: number;
        };
        destroy: () => void;
      };
    },
    mockCanvas,
    drawnSprites,
    playerHitboxes,
    stepFrames(count: number, dtMs = 20) {
      for (let i = 0; i < count; i++) {
        nowMs += dtMs;
        rafCb?.(nowMs);
      }
    },
    dispatchKey(type: 'keydown' | 'keyup', code: string) {
      for (const fn of listeners[type] || []) {
        fn({
          code,
          key: code,
          preventDefault() {},
        });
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

test('Lesson 2 Character Scale: shared control bounds, placements, single state, and route linearity', async () => {
  // 1. Control constants & clamping (70% - 140%, step 5%, default 100%)
  assert.equal(CHARACTER_SCALE_MIN_PCT, 70);
  assert.equal(CHARACTER_SCALE_MAX_PCT, 140);
  assert.equal(CHARACTER_SCALE_STEP_PCT, 5);
  assert.equal(CHARACTER_SCALE_DEFAULT, 1);

  assert.equal(clampCharacterScale(0.5), 0.7);
  assert.equal(clampCharacterScale(0.7), 0.7);
  assert.equal(clampCharacterScale(1), 1);
  assert.equal(clampCharacterScale(1.25), 1.25);
  assert.equal(clampCharacterScale(1.4), 1.4);
  assert.equal(clampCharacterScale(1.8), 1.4);
  assert.equal(clampCharacterScale(Number.NaN), 1);

  // 2. Shared UI source verification across required Lesson 2 views
  const scaleControlSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/common/CharacterScaleControl.tsx'),
    'utf8',
  );
  assert.match(scaleControlSrc, /Размер героя в игре/);
  assert.match(
    scaleControlSrc,
    /Сделай героя немного меньше или больше\. Посмотри, как он помещается на игровой площадке и платформе\./,
  );
  assert.match(scaleControlSrc, /Сбросить размер/);

  const photoRoomStageSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/PhotoRoomFramesStage.tsx'),
    'utf8',
  );
  assert.match(photoRoomStageSrc, /<CharacterScaleControl/);

  const workshopSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx'),
    'utf8',
  );
  const scaleMatches = workshopSrc.match(/<CharacterScaleControl/g) || [];
  assert.ok(
    scaleMatches.length >= 3,
    `Expected CharacterScaleControl in run-photoroom preview, run-check, and final-check, found ${scaleMatches.length}`,
  );
  assert.match(workshopSrc, /const handleChangeCharacterScale[\s\S]*scale:\s*clamped/);
  assert.doesNotMatch(workshopSrc, /animationMethod\??:\s*MotionCreationMethod/);
  assert.doesNotMatch(workshopSrc, /onSwitchAnimationMethod/);
  assert.doesNotMatch(workshopSrc, /renderVideoPromptStage\(['"](?:jump|fall)['"]\)/);
  assert.doesNotMatch(workshopSrc, /renderTrimAndFramesStage\(['"](?:jump|fall)['"]\)/);

  const posePanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/game-builder/panels/CharacterPoseEditorPanel.tsx'),
    'utf8',
  );
  assert.match(posePanelSrc, /<CharacterScaleControl/);

  // 3. Changing character.scale never mutates saved PNGs, offsets, or 4-motion readiness
  const project = createNewProject('Артём', 'Масштаб');
  project.runnerGame.levels = [
    {
      ...project.runnerGame.levels[0],
      gameplayMode: 'platformer',
      tilemap: buildDefaultPlatformerTilemap('forest', 'easy'),
    },
  ];
  project.runnerGame.character.poses = {
    idle: 'blob:idle-1',
    runA: 'blob:run-1',
    runB: 'blob:run-2',
    jump: 'blob:jump-1',
    fall: 'blob:fall-1',
  };
  project.runnerGame.character.idleFrames = ['blob:idle-1'];
  project.runnerGame.character.runFrames = ['blob:run-1', 'blob:run-2', 'blob:run-3'];
  project.runnerGame.character.jumpFrames = ['blob:jump-1'];
  project.runnerGame.character.fallFrames = ['blob:fall-1'];
  project.runnerGame.character.baselineOffset = 4;
  project.runnerGame.character.idleSidePoseConfirmed = true;
  project.runnerGame.character.runCheckConfirmed = true;
  project.runnerGame.character.motionVideoMeta = {
    idle: { source: 'manual-png', fps: 6, updatedAt: '2026-01-01T00:00:00Z', confirmedInStage5: true },
    run: {
      source: 'video',
      fps: 10,
      updatedAt: '2026-01-01T00:00:00Z',
      confirmedInStage5: true,
      globalVerticalOffset: -6,
    },
    jump: { source: 'manual-png', fps: 8, updatedAt: '2026-01-01T00:00:00Z', confirmedInStage5: true },
    fall: { source: 'manual-png', fps: 8, updatedAt: '2026-01-01T00:00:00Z', confirmedInStage5: true },
  };
  project.runnerGame.character.poseWorkflow = {
    idle: { status: 'verified', identityConfirmed: true, updatedAt: '2026-01-01T00:00:00Z', source: 'upload' },
    runA: { status: 'verified', identityConfirmed: true, updatedAt: '2026-01-01T00:00:00Z', source: 'video-run' },
    runB: { status: 'verified', identityConfirmed: true, updatedAt: '2026-01-01T00:00:00Z', source: 'video-run' },
    jump: { status: 'verified', identityConfirmed: true, updatedAt: '2026-01-01T00:00:00Z', source: 'upload' },
    fall: { status: 'verified', identityConfirmed: true, updatedAt: '2026-01-01T00:00:00Z', source: 'upload' },
  };

  const readinessBefore = evaluateFourMotionsReadiness(project);
  assert.equal(readinessBefore.allReady, true);

  for (const nextScale of [0.7, 1.35]) {
    project.runnerGame.character.scale = nextScale;
    const normalized = normalizeLoadedProject(project);
    assert.equal(normalized.runnerGame.character.scale, nextScale);
    assert.deepEqual(normalized.runnerGame.character.runFrames, ['blob:run-1', 'blob:run-2', 'blob:run-3']);
    assert.deepEqual(normalized.runnerGame.character.jumpFrames, ['blob:jump-1']);
    assert.deepEqual(normalized.runnerGame.character.fallFrames, ['blob:fall-1']);
    assert.equal(normalized.runnerGame.character.baselineOffset, 4);
    assert.equal(normalized.runnerGame.character.motionVideoMeta?.run?.globalVerticalOffset, -6);
    const readinessAfter = evaluateFourMotionsReadiness(normalized);
    assert.equal(readinessAfter.allReady, true);
  }

  // 4. ZIP Export/Import & Standalone HTML Export preserve character.scale
  const env = installInMemoryIdbAndDom();
  try {
    project.runnerGame.character.scale = 1.35;
    const htmlExport = await buildStandaloneGameHtml(project);
    assert.match(htmlExport.html, /"scale":\s*1\.35/);

    const zipRes = await buildProjectZipBlob(project, htmlExport.html);
    const zipFile = new File([zipRes.blob], zipRes.fileName, { type: 'application/zip' });
    const parsedZip = await inspectProjectZip(zipFile);
    assert.equal(parsedZip.project.runnerGame.character.scale, 1.35);
    assert.deepEqual(
      parsedZip.project.runnerGame.character.runFrames,
      project.runnerGame.character.runFrames,
    );
  } finally {
    env.restore();
  }
});

test('Lesson 2 Character Scale: runtime scales sprite size & hitbox synchronously across Idle, Run, Jump, Fall, and platforms', () => {
  const sim = setupMockEngine();
  try {
    const tilemap = buildDefaultPlatformerTilemap('forest', 'easy');
    tilemap.cols = 60;
    tilemap.cells = [];
    for (let col = 0; col < 60; col++) {
      tilemap.cells.push({
        col,
        row: 10,
        kind: 'solid',
        category: 'surface',
        ref: 'preset:tile:forest-ground',
      });
    }
    for (let col = 14; col <= 20; col++) {
      tilemap.cells.push({
        col,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:forest-ground',
      });
    }
    tilemap.spawn = { col: 2, row: 9 };
    tilemap.portal = { col: 58, row: 9 };

    const proj = createNewProject('Мила', 'Платформа');
    proj.runnerGame.levels = [
      {
        ...proj.runnerGame.levels[0],
        gameplayMode: 'platformer',
        tilemap,
      },
    ];
    proj.runnerGame.character.scale = 1;
    proj.runnerGame.character.poses = {
      idle: 'hero://idle',
      runA: 'hero://run1',
      runB: 'hero://run2',
      jump: 'hero://jump1',
      fall: 'hero://fall1',
    };
    proj.runnerGame.character.idleFrames = ['hero://idle'];
    proj.runnerGame.character.runFrames = ['hero://run1', 'hero://run2'];
    proj.runnerGame.character.jumpFrames = ['hero://jump1'];
    proj.runnerGame.character.fallFrames = ['hero://fall1'];

    const assetUrls = {
      'hero://idle': 'TAG_IDLE',
      'hero://run1': 'TAG_RUN1',
      'hero://run2': 'TAG_RUN2',
      'hero://jump1': 'TAG_JUMP',
      'hero://fall1': 'TAG_FALL',
    };

    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls,
      initialState: 'playing',
      showHitboxes: true,
    });

    const measureMotionAndHitbox = (scaleVal: number) => {
      proj.runnerGame.character.scale = scaleVal;
      eng.updateConfig(JSON.parse(JSON.stringify(proj.runnerGame)), assetUrls);
      sim.stepFrames(15, 20);
      sim.drawnSprites.length = 0;
      sim.playerHitboxes.length = 0;
      sim.stepFrames(3, 20);
      const idleSprite = sim.drawnSprites.find((s) => s.tag === 'TAG_IDLE');
      const idleBox = sim.playerHitboxes[sim.playerHitboxes.length - 1];

      // Run (left/right cleanly in open arena)
      sim.drawnSprites.length = 0;
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(8, 20);
      const runSprite = sim.drawnSprites.find((s) => s.tag === 'TAG_RUN1' || s.tag === 'TAG_RUN2');

      // Jump + Fall
      sim.drawnSprites.length = 0;
      sim.dispatchKey('keydown', 'Space');
      sim.stepFrames(4, 20);
      const jumpSprite = sim.drawnSprites.find((s) => s.tag === 'TAG_JUMP');
      sim.dispatchKey('keyup', 'Space');
      sim.dispatchKey('keyup', 'ArrowRight');
      let fallSprite: { tag: string; w: number; h: number } | undefined;
      for (let i = 0; i < 65; i++) {
        sim.stepFrames(1, 20);
        const foundFall = sim.drawnSprites.find((s) => s.tag === 'TAG_FALL');
        if (foundFall) fallSprite = foundFall;
        if (eng.getState().isGrounded && i > 6) break;
      }

      return { idleSprite, runSprite, jumpSprite, fallSprite, idleBox };
    };

    const m70 = measureMotionAndHitbox(0.7);
    const m100 = measureMotionAndHitbox(1.0);
    const m140 = measureMotionAndHitbox(1.4);

    assert.ok(m70.idleSprite && m70.runSprite && m70.jumpSprite && m70.fallSprite && m70.idleBox, '70% captures all 4 motions and hitbox');
    assert.ok(m100.idleSprite, '100% idleSprite');
    assert.ok(m100.runSprite, '100% runSprite');
    assert.ok(m100.jumpSprite, '100% jumpSprite');
    assert.ok(m100.fallSprite, '100% fallSprite');
    assert.ok(m100.idleBox, '100% idleBox');
    assert.ok(m140.idleSprite && m140.runSprite && m140.jumpSprite && m140.fallSprite && m140.idleBox, '140% captures all 4 motions and hitbox');

    // 70% < 100% < 140% for every single motion AND hitbox!
    assert.ok(m70.idleSprite.h < m100.idleSprite.h && m100.idleSprite.h < m140.idleSprite.h);
    assert.ok(m70.runSprite.h < m100.runSprite.h && m100.runSprite.h < m140.runSprite.h);
    assert.ok(m70.jumpSprite.h < m100.jumpSprite.h && m100.jumpSprite.h < m140.jumpSprite.h);
    assert.ok(m70.fallSprite.h < m100.fallSprite.h && m100.fallSprite.h < m140.fallSprite.h);

    assert.ok(m70.idleBox.w < m100.idleBox.w && m100.idleBox.w < m140.idleBox.w);
    assert.ok(m70.idleBox.h < m100.idleBox.h && m100.idleBox.h < m140.idleBox.h);

    // Exact 2x ratio between 70% and 140% for visual height and hitbox height; width scales monotonically within safe 1-tile gap bounds
    assert.ok(Math.abs(m140.idleSprite.h / m70.idleSprite.h - 2) < 0.05);
    assert.ok(Math.abs(m140.idleBox.h / m70.idleBox.h - 2) < 0.05);
    assert.ok(m140.idleBox.w > m70.idleBox.w && m140.idleBox.w / m70.idleBox.w >= 1.2);

    eng.destroy();
  } finally {
    sim.restore();
  }
});
