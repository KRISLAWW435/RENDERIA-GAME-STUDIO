import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';
import type { SpriteNormalizationMeta } from '../src/types/project';
import {
  clampCharacterSpriteSettings,
  compactStateFrameMetaAt,
  getResolvedFrameNormalizationMeta,
  resolveOnionSkinCandidates,
  restoreStateFrameMetaAt,
  upsertStateFrameNormalizationMeta,
} from '../src/utils/characterSprites';
import {
  removeFrameAndCompact,
  undoCompactFrameRemoval,
  type EditableFrameSlot,
} from '../src/utils/videoTrimSession';

function makeNormMeta(
  overrides?: Partial<Pick<SpriteNormalizationMeta, 'offsetX' | 'offsetY' | 'scale'>>,
): SpriteNormalizationMeta {
  return {
    naturalWidth: 256,
    naturalHeight: 256,
    virtualSize: 128,
    bounds: {
      minX: 48,
      minY: 24,
      maxX: 207,
      maxY: 231,
      width: 160,
      height: 208,
      widthRatio: 160 / 256,
      heightRatio: 208 / 256,
      anchorXRatio: 0.5,
    },
    offsetX: overrides?.offsetX ?? 0,
    offsetY: overrides?.offsetY ?? 0,
    scale: overrides?.scale ?? 1,
  };
}

interface DrawnCall {
  tag: string;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

function setupRuntimeSim(spriteDefs: Record<string, { w: number; h: number }>) {
  const g = globalThis as unknown as {
    document?: unknown;
    Image?: unknown;
    requestAnimationFrame?: (cb: (ts: number) => void) => number;
    cancelAnimationFrame?: (id: number) => void;
    performance?: { now: () => number };
    addEventListener?: (evt: string, fn: (e: unknown) => void) => void;
    removeEventListener?: (evt: string, fn: (e: unknown) => void) => void;
    RenderiaRunnerEngine?: {
      createRunnerEngine: (opts: Record<string, unknown>) => {
        startGame: (lvl?: number) => void;
        jump: () => void;
        getState: () => Record<string, unknown>;
        destroy: () => void;
      };
    };
  };

  const prevDoc = g.document;
  const prevImg = g.Image;
  const prevRaf = g.requestAnimationFrame;
  const prevCancelRaf = g.cancelAnimationFrame;
  const prevPerf = g.performance;
  const prevAdd = g.addEventListener;
  const prevRem = g.removeEventListener;
  const prevEngine = g.RenderiaRunnerEngine;

  let nowMs = 100;
  let rafSeq = 1;
  const rafQueue = new Map<number, (ts: number) => void>();
  const keyListeners = new Map<string, Set<(e: unknown) => void>>();
  const drawnSprites: DrawnCall[] = [];

  g.performance = { now: () => nowMs };
  g.requestAnimationFrame = (cb) => {
    const id = rafSeq++;
    rafQueue.set(id, cb);
    return id;
  };
  g.cancelAnimationFrame = (id) => {
    rafQueue.delete(id);
  };
  g.addEventListener = (evt, fn) => {
    const set = keyListeners.get(evt) || new Set();
    set.add(fn);
    keyListeners.set(evt, set);
  };
  g.removeEventListener = (evt, fn) => {
    keyListeners.get(evt)?.delete(fn);
  };

  class MockImage {
    src = '';
    complete = true;
    naturalWidth = 128;
    naturalHeight = 128;

    constructor() {
      return new Proxy(this, {
        set(target, prop, value) {
          (target as unknown as Record<string | symbol, unknown>)[prop] = value;
          if (prop === 'src' && typeof value === 'string') {
            const def = spriteDefs[value];
            if (def) {
              target.naturalWidth = def.w;
              target.naturalHeight = def.h;
            }
            target.complete = true;
          }
          return true;
        },
      });
    }
  }
  g.Image = MockImage;

  const createCtx = (ownerCanvas?: { width: number; height: number }) => {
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
      strokeRect() {},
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
      drawImage(img: MockImage, dx: number, dy: number, dw?: number, dh?: number) {
        if (!ownerCanvas && img?.src && typeof dw === 'number' && typeof dh === 'number') {
          drawnSprites.push({ tag: img.src, dx, dy, dw, dh });
        }
      },
      fillText() {},
      measureText: (t: string) => ({ width: t.length * 8 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: (_x: number, _y: number, w: number, h: number) => {
        const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
        for (let py = Math.floor(h * 0.1); py < Math.floor(h * 0.9); py++) {
          for (let px = Math.floor(w * 0.2); px < Math.floor(w * 0.8); px++) {
            data[(py * w + px) * 4 + 3] = 255;
          }
        }
        return { data };
      },
    };
    return ctx;
  };

  g.document = {
    createElement: () => {
      const c = {
        width: 128,
        height: 128,
        getContext: () => createCtx(c),
      };
      return c;
    },
  };

  const mockCanvas = {
    width: 960,
    height: 540,
    getContext: () => createCtx(),
    addEventListener() {},
    removeEventListener() {},
  };

  new Function(STANDALONE_RUNNER_JS)();

  return {
    engineNs: g.RenderiaRunnerEngine!,
    mockCanvas,
    drawnSprites,
    stepFrames(count: number, dtMs = 20) {
      for (let i = 0; i < count; i++) {
        nowMs += dtMs;
        const batch = Array.from(rafQueue.entries());
        rafQueue.clear();
        for (const [, cb] of batch) cb(nowMs);
      }
    },
    dispatchKey(type: 'keydown' | 'keyup', code: string) {
      for (const fn of keyListeners.get(type) || []) {
        fn({ code, preventDefault() {} });
      }
    },
    restore() {
      g.document = prevDoc;
      g.Image = prevImg;
      g.requestAnimationFrame = prevRaf;
      g.cancelAnimationFrame = prevCancelRaf;
      g.performance = prevPerf;
      g.addEventListener = prevAdd;
      g.removeEventListener = prevRem;
      g.RenderiaRunnerEngine = prevEngine;
    },
  };
}

test('Lesson 2 Frame Alignment: per-frame metadata clamping, multi-frame isolation, and save round-trip', () => {
  // Clamping out-of-range offsets & scales + trimming trailing undefineds
  const clamped = clampCharacterSpriteSettings({
    virtualSize: 128,
    perStateFrameMeta: {
      run: [
        makeNormMeta({ offsetX: 120, offsetY: -99, scale: 3.5 }),
        undefined,
        makeNormMeta({ offsetX: -12, offsetY: 6, scale: 0.4 }),
        undefined,
      ],
    },
  });

  assert.equal(clamped.perStateFrameMeta?.run?.length, 3);
  assert.equal(clamped.perStateFrameMeta?.run?.[0]?.offsetX, 48);
  assert.equal(clamped.perStateFrameMeta?.run?.[0]?.offsetY, -48);
  assert.equal(clamped.perStateFrameMeta?.run?.[0]?.scale, 1.5);
  assert.equal(clamped.perStateFrameMeta?.run?.[1], undefined);
  assert.equal(clamped.perStateFrameMeta?.run?.[2]?.offsetX, -12);
  assert.equal(clamped.perStateFrameMeta?.run?.[2]?.scale, 0.6);

  // Upserting multi-frame Run[0] must NOT populate perStateMeta.run or leak onto Run[1]
  let settings = clampCharacterSpriteSettings(undefined);
  settings = upsertStateFrameNormalizationMeta(
    settings,
    'run',
    0,
    makeNormMeta({ offsetX: 14, offsetY: -8, scale: 1.2 }),
  );
  assert.equal(settings.perStateMeta?.run, undefined);
  assert.equal(getResolvedFrameNormalizationMeta(settings, 'run', 0)?.offsetX, 14);
  assert.equal(getResolvedFrameNormalizationMeta(settings, 'run', 1), undefined);

  // Even if legacy perStateMeta.run exists, once perStateFrameMeta.run is edited, unedited sibling stays neutral
  const withLegacyPlusPerFrame = clampCharacterSpriteSettings({
    perStateMeta: { run: makeNormMeta({ offsetX: 9, offsetY: 9, scale: 1.15 }) },
    perStateFrameMeta: {
      run: [makeNormMeta({ offsetX: 20, offsetY: -4, scale: 1.25 }), undefined],
    },
  });
  assert.equal(getResolvedFrameNormalizationMeta(withLegacyPlusPerFrame, 'run', 0)?.offsetX, 20);
  assert.equal(getResolvedFrameNormalizationMeta(withLegacyPlusPerFrame, 'run', 1), undefined);

  // Single-frame pose (idle / fall) syncs index 0 to both perStateFrameMeta and perStateMeta
  settings = upsertStateFrameNormalizationMeta(
    settings,
    'idle',
    0,
    makeNormMeta({ offsetX: -5, offsetY: 3, scale: 0.92 }),
  );
  assert.equal(settings.perStateMeta?.idle?.offsetX, -5);
  assert.equal(settings.perStateFrameMeta?.idle?.[0]?.scale, 0.92);
  assert.equal(getResolvedFrameNormalizationMeta(settings, 'idle', 0)?.offsetY, 3);

  // Project normalization round-trip preserves perStateFrameMeta and works for legacy saves
  const project = createNewProject('Мила', 'Покадровая подгонка');
  project.runnerGame.character.spriteSettings = settings;
  const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(project)));
  assert.equal(
    reloaded.runnerGame.character.spriteSettings?.perStateFrameMeta?.run?.[0]?.offsetX,
    14,
  );
  assert.equal(
    reloaded.runnerGame.character.spriteSettings?.perStateFrameMeta?.idle?.[0]?.offsetX,
    -5,
  );

  const legacy = createNewProject('Старый', 'Без метаданных');
  delete legacy.runnerGame.character.spriteSettings;
  const normLegacy = normalizeLoadedProject(legacy);
  assert.equal(normLegacy.runnerGame.character.spriteSettings?.perStateFrameMeta, undefined);
});

test('Lesson 2 Frame Alignment: onion-skin reference candidates and slot delete/undo meta compaction', () => {
  const idleMeta = makeNormMeta({ offsetX: 3, offsetY: -2, scale: 1.05 });
  const runMeta0 = makeNormMeta({ offsetX: 8, offsetY: -4, scale: 1.1 });
  const jumpMeta0 = makeNormMeta({ offsetX: -6, offsetY: 5, scale: 0.95 });

  // Run frame 0 -> Idle reference
  const run0Refs = resolveOnionSkinCandidates({
    motion: 'run',
    frameIndex: 0,
    frameRefs: ['blob:r0', 'blob:r1', 'blob:r2'],
    frameMetas: [runMeta0],
    idleRef: 'blob:idle',
    idleMeta,
  });
  assert.deepEqual(
    run0Refs.map((c) => c.id),
    ['idle'],
  );
  assert.equal(run0Refs[0].normMeta?.offsetX, 3);

  // Run frame 1 -> previous frame (Run #1) first with its live alignment, then Idle
  const run1Refs = resolveOnionSkinCandidates({
    motion: 'run',
    frameIndex: 1,
    frameRefs: ['blob:r0', 'blob:r1', 'blob:r2'],
    frameMetas: [runMeta0],
    idleRef: 'blob:idle',
    idleMeta,
  });
  assert.deepEqual(
    run1Refs.map((c) => c.id),
    ['prev-frame', 'idle'],
  );
  assert.equal(run1Refs[0].imageRef, 'blob:r0');
  assert.equal(run1Refs[0].normMeta?.offsetX, 8);

  // Jump frame 0 -> Idle; Jump frame 1 -> Jump #1 then Idle
  const jump0Refs = resolveOnionSkinCandidates({
    motion: 'jump',
    frameIndex: 0,
    frameRefs: ['blob:j0', 'blob:j1'],
    frameMetas: [jumpMeta0],
    idleRef: 'blob:idle',
    idleMeta,
  });
  assert.deepEqual(jump0Refs.map((c) => c.id), ['idle']);

  const jump1Refs = resolveOnionSkinCandidates({
    motion: 'jump',
    frameIndex: 1,
    frameRefs: ['blob:j0', 'blob:j1'],
    frameMetas: [jumpMeta0],
    idleRef: 'blob:idle',
    idleMeta,
  });
  assert.deepEqual(jump1Refs.map((c) => c.id), ['prev-frame', 'idle']);
  assert.equal(jump1Refs[0].normMeta?.offsetX, -6);

  // Fall -> last Jump pose then Idle
  const fallRefs = resolveOnionSkinCandidates({
    motion: 'fall',
    frameIndex: 0,
    frameRefs: ['blob:fall'],
    idleRef: 'blob:idle',
    idleMeta,
    jumpRefs: ['blob:j0', 'blob:j1'],
    jumpMetas: [jumpMeta0, makeNormMeta({ offsetX: 11, scale: 1.08 })],
  });
  assert.deepEqual(fallRefs.map((c) => c.id), ['jump', 'idle']);
  assert.equal(fallRefs[0].imageRef, 'blob:j1');
  assert.equal(fallRefs[0].normMeta?.offsetX, 11);

  // Idle -> Lesson 1 hero only if distinct
  assert.equal(
    resolveOnionSkinCandidates({
      motion: 'idle',
      frameIndex: 0,
      frameRefs: ['blob:idle'],
      lesson1HeroRef: 'blob:idle',
    }).length,
    0,
  );
  assert.equal(
    resolveOnionSkinCandidates({
      motion: 'idle',
      frameIndex: 0,
      frameRefs: ['blob:idle'],
      lesson1HeroRef: 'blob:l1-hero',
    })[0]?.id,
    'lesson1',
  );

  // Slot delete compaction & undo restoration of frameMetas
  const makeSlot = (slotIndex: number): EditableFrameSlot => ({
    slotIndex,
    frame: {
      rgba: new Uint8ClampedArray(16),
      width: 2,
      height: 2,
      timeSec: slotIndex,
    },
    deleted: false,
    sourceTimeSec: slotIndex,
  });
  const slots = [makeSlot(0), makeSlot(1), makeSlot(2)];
  const offsets = [
    { dx: 0, dy: 0 },
    { dx: 1, dy: 1 },
    { dx: 2, dy: 2 },
  ];
  const metas = [
    makeNormMeta({ offsetX: 1 }),
    makeNormMeta({ offsetX: 2 }),
    makeNormMeta({ offsetX: 3 }),
  ];

  const afterRemove = removeFrameAndCompact(slots, offsets, [], 1, metas);
  assert.equal(afterRemove.frameMetas.length, 2);
  assert.equal(afterRemove.frameMetas[0]?.offsetX, 1);
  assert.equal(afterRemove.frameMetas[1]?.offsetX, 3);

  const afterUndo = undoCompactFrameRemoval(
    afterRemove.slots,
    afterRemove.manualOffsets,
    afterRemove.undoStack,
    afterRemove.frameMetas,
  );
  assert.equal(afterUndo.frameMetas.length, 3);
  assert.equal(afterUndo.frameMetas[1]?.offsetX, 2);

  // Direct pure compact/restore helpers
  assert.equal(compactStateFrameMetaAt(metas, 0)[0]?.offsetX, 2);
  assert.equal(restoreStateFrameMetaAt(compactStateFrameMetaAt(metas, 0), 0, metas[0])[0]?.offsetX, 1);
});

test('Lesson 2 Frame Alignment: runtime applies perStateFrameMeta per frame cleanly without leaking across Run frames and exports to HTML', async () => {
  const sim = setupRuntimeSim({
    TAG_IDLE: { w: 200, h: 200 },
    TAG_RUN0: { w: 200, h: 200 },
    TAG_RUN1: { w: 200, h: 200 },
    TAG_JUMP0: { w: 200, h: 200 },
    TAG_FALL: { w: 200, h: 200 },
  });

  try {
    const tm = buildDefaultPlatformerTilemap('forest', 'easy');
    tm.cols = 50;
    tm.cells = [];
    for (let c = 0; c < 50; c++) {
      tm.cells.push({
        col: c,
        row: 10,
        kind: 'solid',
        category: 'surface',
        ref: 'preset:tile:forest-ground',
      });
    }
    tm.spawn = { col: 3, row: 9 };
    tm.portal = { col: 46, row: 9 };

    const proj = createNewProject('Рома', 'Выравнивание кадров');
    proj.runnerGame.levels = [
      {
        ...proj.runnerGame.levels[0],
        gameplayMode: 'platformer',
        tilemap: tm,
      },
    ];
    proj.runnerGame.character.poses = {
      idle: 'hero://idle',
      runA: 'hero://run0',
      runB: 'hero://run1',
      jump: 'hero://jump0',
      fall: 'hero://fall',
    };
    proj.runnerGame.character.idleFrames = ['hero://idle'];
    proj.runnerGame.character.runFrames = ['hero://run0', 'hero://run1'];
    proj.runnerGame.character.jumpFrames = ['hero://jump0'];
    proj.runnerGame.character.fallFrames = ['hero://fall'];
    proj.runnerGame.character.spriteSettings = clampCharacterSpriteSettings({
      virtualSize: 128,
      animFps: 10,
      perStateFrameMeta: {
        idle: [makeNormMeta({ offsetX: 12, offsetY: -10, scale: 1.25 })],
        run: [
          makeNormMeta({ offsetX: 20, offsetY: -14, scale: 1.3 }),
          undefined, // Run frame 1 stays neutral!
        ],
      },
    });

    const assetUrls = {
      'hero://idle': 'TAG_IDLE',
      'hero://run0': 'TAG_RUN0',
      'hero://run1': 'TAG_RUN1',
      'hero://jump0': 'TAG_JUMP0',
      'hero://fall': 'TAG_FALL',
    };

    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls,
      initialState: 'playing',
    });

    try {
      // Idle frame uses scale 1.25
      sim.stepFrames(4, 20);
      const idleDraw = sim.drawnSprites.find((d) => d.tag === 'TAG_IDLE');
      assert.ok(idleDraw, 'Idle frame drawn');

      // Run frames 0 & 1: TAG_RUN0 (scale 1.3) must render noticeably taller & shifted vs TAG_RUN1 (default scale 1)
      sim.drawnSprites.length = 0;
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(14, 20); // 280ms @ 10fps hits both frame 0 and frame 1
      sim.dispatchKey('keyup', 'ArrowRight');

      const run0Draw = sim.drawnSprites.find((d) => d.tag === 'TAG_RUN0');
      const run1Draw = sim.drawnSprites.find((d) => d.tag === 'TAG_RUN1');
      assert.ok(run0Draw && run1Draw, 'Both Run frame 0 and frame 1 drawn');
      assert.ok(
        Math.abs(run0Draw.dh / run1Draw.dh - 1.3) < 0.05,
        `Expected Run[0] height ratio ~1.3 vs neutral Run[1], got ${run0Draw.dh / run1Draw.dh}`,
      );
      assert.ok(
        run0Draw.dy < run1Draw.dy,
        `Expected negative offsetY (-14) on Run[0] to raise sprite above Run[1]`,
      );
    } finally {
      eng.destroy();
    }

    // Standalone HTML export bundles perStateFrameMeta cleanly
    const origDoc = (globalThis as unknown as { document?: unknown }).document;
    (globalThis as unknown as { document?: unknown }).document = {
      createElement: () => ({
        width: 32,
        height: 32,
        getContext: () => ({
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 1,
          globalAlpha: 1,
          save() {},
          restore() {},
          clearRect() {},
          fillRect() {},
          strokeRect() {},
          beginPath() {},
          closePath() {},
          moveTo() {},
          lineTo() {},
          arc() {},
          ellipse() {},
          quadraticCurveTo() {},
          bezierCurveTo() {},
          clip() {},
          stroke() {},
          fill() {},
          translate() {},
          scale() {},
          rotate() {},
          drawImage() {},
          createLinearGradient: () => ({ addColorStop() {} }),
          createRadialGradient: () => ({ addColorStop() {} }),
        }),
        toDataURL: () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      }),
    };
    try {
      const htmlOut = await buildStandaloneGameHtml(proj);
      assert.match(htmlOut.html, /perStateFrameMeta/);
      assert.match(htmlOut.html, /"offsetX":\s*20/);
    } finally {
      (globalThis as unknown as { document?: unknown }).document = origDoc;
    }
  } finally {
    sim.restore();
  }
});

test('Lesson 2 Frame Alignment: UI wiring contracts for Lesson 2 stages and onion-skin modal', () => {
  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson2FrameAlignmentModal.tsx'),
    'utf8',
  );
  const photoRoomSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/PhotoRoomFramesStage.tsx'),
    'utf8',
  );
  const jumpSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/JumpPoseStage.tsx'),
    'utf8',
  );
  const workshopSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx'),
    'utf8',
  );

  assert.match(modalSrc, /computeVirtualSpriteDrawRect/);
  assert.match(modalSrc, /resolveOnionSkinCandidates/);
  assert.match(modalSrc, /Полупрозрачный предыдущий кадр/);
  assert.match(modalSrc, /Прозрачность/);

  assert.match(photoRoomSrc, /onOpenFrameAlignment/);
  assert.match(photoRoomSrc, /NormalizedSpritePreview/);
  assert.match(photoRoomSrc, /Подогнать к пред\. кадру/);

  assert.match(jumpSrc, /onOpenFrameAlignment/);
  assert.match(jumpSrc, /NormalizedSpritePreview/);
  assert.match(jumpSrc, /jump-align-frame1-btn/);
  assert.match(jumpSrc, /jump-align-frame2-btn/);

  assert.match(workshopSrc, /Lesson2FrameAlignmentModal/);
  assert.match(workshopSrc, /lesson2-align-idle-btn/);
  assert.match(workshopSrc, /lesson2-align-fall-btn/);
  assert.match(workshopSrc, /upsertStateFrameNormalizationMeta/);
});
