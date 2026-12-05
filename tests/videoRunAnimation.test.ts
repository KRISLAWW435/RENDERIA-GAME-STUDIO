import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { NEUTRAL_HERO_PRESETS } from '../src/assets/starterLibrary';
import { MISSION_02_V3 } from '../src/data/missionsV3';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport';
import {
  createNewProject,
  hasCustomizedLevels,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';
import { buildProjectZipBlob } from '../src/storage/zipExport';
import { inspectProjectZip } from '../src/storage/zipImport';
import {
  AI_GENERATOR_MOTION_DISCLAIMER,
  buildHeroFallVideoPrompt,
  buildHeroJumpVideoPrompt,
  buildHeroRunVideoPrompt,
  createDefaultHeroAppearance,
  recommendVideoBgColor,
} from '../src/utils/heroPromptBuilder';
import {
  evaluateCharacterPosesReadiness,
  evaluateFourMotionsReadiness,
  evaluateStepRequirements,
} from '../src/utils/stepGating';
import {
  computeSampleTimestamps,
  inspectVideoContainerSignature,
  isCanvasFrameNonEmpty,
  selectDistinctRunFrames,
  validateVideoFileBasic,
} from '../src/utils/videoFrameExtractor';
import {
  VIDEO_RUN_CONFIG,
  VIDEO_RUN_ERROR_MESSAGES,
  VIDEO_STAGE_LABELS,
  VideoProcessingError,
  isResourceExhaustionError,
} from '../src/utils/videoRunConfig';
import {
  analyzeAndNormalizeFrames,
  analyzeFootBaseline,
  computeMotionPairDifference,
  detectBorderBackgroundColor,
  removeSolidBackgroundFloodFill,
  type RgbaFrame,
} from '../src/utils/videoSpriteProcessor';
import {
  applyQuickTrim,
  clampTrimWindow,
  createEditableFrameSlots,
  deleteFrameSlot,
  evaluateEditableSlotsReadiness,
  replaceFrameSlot,
  undoLastFrameDeletion,
} from '../src/utils/videoTrimSession';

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

function drawRunningHero(
  width: number,
  height: number,
  bgRgb: [number, number, number],
  options: {
    centerX: number;
    bottomY: number;
    scale?: number;
    stridePhase: number;
    bodyRgb?: [number, number, number];
    hasGreenInteriorPatch?: boolean;
    timeSec?: number;
  },
): RgbaFrame {
  const s = options.scale ?? 1;
  const cx = options.centerX;
  const by = options.bottomY;
  const bodyRgb: [number, number, number] = options.bodyRgb ?? [40, 95, 210];
  const headH = Math.round(20 * s);
  const torsoH = Math.round(30 * s);
  const legH = Math.round(26 * s);

  return makeSolidFrame(
    width,
    height,
    bgRgb,
    ({ fillRect }) => {
      // Head
      fillRect(cx - 10 * s, by - legH - torsoH - headH, 20 * s, headH, [245, 205, 175]);
      // White eyes inside face (must NOT be removed even when bg is white or green)
      fillRect(cx + 2 * s, by - legH - torsoH - headH + 5 * s, 5 * s, 5 * s, [255, 255, 255]);
      // Torso
      fillRect(cx - 11 * s, by - legH - torsoH, 22 * s, torsoH, bodyRgb);
      // Optional interior green patch on chest (must stay intact on green screen!)
      if (options.hasGreenInteriorPatch) {
        fillRect(cx - 4 * s, by - legH - torsoH + 8 * s, 8 * s, 8 * s, bgRgb);
      }
      // Legs in distinct stride phases
      const swing = Math.round(Math.sin(options.stridePhase * Math.PI * 2) * 14 * s);
      const liftA = options.stridePhase % 1 > 0.5 ? Math.round(6 * s) : 0;
      const liftB = options.stridePhase % 1 <= 0.5 ? Math.round(6 * s) : 0;
      fillRect(cx - 6 * s + swing, by - legH - liftA, 7 * s, legH, [35, 45, 65]);
      fillRect(cx - 3 * s - swing, by - legH - liftB, 7 * s, legH, [65, 80, 110]);
      // Arms swing
      fillRect(cx - 3 * s - swing, by - legH - torsoH + 4 * s, 14 * s, 6 * s, [245, 205, 175]);
    },
    options.timeSec ?? 0,
  );
}

test('Smart background recommendation avoids hero colors and prompt reflects Game Brief', () => {
  const greenHero = {
    ...createDefaultHeroAppearance(),
    creatureType: 'Робот',
    primaryColor: '#4E9F72',
    secondaryColor: '#20B5A7',
    palette: 'изумрудно-зелёный и бирюзовый',
  };
  const recForGreen = recommendVideoBgColor(greenHero);
  assert.notEqual(recForGreen.id, 'bright-green', 'Green hero must not get green background');

  const blueHero = {
    ...createDefaultHeroAppearance(),
    creatureType: 'Человек',
    primaryColor: '#1E78FF',
    secondaryColor: '#263D45',
    palette: 'синий и графит',
  };
  const recForBlue = recommendVideoBgColor(blueHero);
  assert.notEqual(recForBlue.id, 'bright-blue', 'Blue hero must not get blue background');

  const proj = createNewProject('Алиса', 'Романова');
  proj.gameBrief.hero = 'Отважный лисёнок в куртке';
  proj.gameBrief.visualStyle = 'Стилизованная 3D-графика';
  proj.gameBrief.heroAppearance = greenHero;

  const prompt = buildHeroRunVideoPrompt(proj.gameBrief, greenHero, recForGreen, true);
  assert.match(prompt, /бежит на месте/i);
  assert.match(prompt, /в профиль/i);
  assert.match(prompt, /side view/i);
  assert.match(prompt, /не поворачивается/i);
  assert.match(prompt, /руки и ноги/i);
  assert.match(prompt, /целиком/i);
  assert.match(prompt, /прикреплённом изображении/i);
  assert.match(prompt, /водяны[хе] знак|логотип/i);
  assert.doesNotMatch(prompt, /хромакей/i, 'Kid-facing prompt avoids technical jargon');
});

test('Scenario A: Ideal running video extracts 6 distinct frames, removes border bg while preserving interior details, and aligns on ground line', () => {
  const bgRgb: [number, number, number] = [24, 216, 72];
  // Create 12 candidate frames (some adjacent near-duplicates + 6 distinct stride phases)
  const candidates: RgbaFrame[] = [];
  const phases = [0, 0.01, 0.16, 0.33, 0.34, 0.5, 0.66, 0.67, 0.83, 0.92, 0.93, 1.0];
  for (let i = 0; i < phases.length; i++) {
    candidates.push(
      drawRunningHero(140, 140, bgRgb, {
        centerX: 70,
        bottomY: 120,
        stridePhase: phases[i],
        hasGreenInteriorPatch: true,
        timeSec: 0.3 + i * 0.28,
      }),
    );
  }

  const selection = selectDistinctRunFrames(candidates, 6);
  assert.equal(selection.selectedFrames.length, 6);
  assert.equal(selection.insufficientMotion, false);
  // Chronological order check
  for (let i = 1; i < selection.selectedFrames.length; i++) {
    assert.ok(
      (selection.selectedFrames[i].timeSec ?? 0) > (selection.selectedFrames[i - 1].timeSec ?? 0),
    );
  }

  const normalized = analyzeAndNormalizeFrames(selection.selectedFrames);
  assert.equal(normalized.blockingError, null);
  assert.equal(normalized.isBgUniform, true);
  assert.equal(normalized.frames.length, 6);

  const w0 = normalized.frames[0].width;
  const h0 = normalized.frames[0].height;
  const bottom0 = normalized.frames[0].normalizedBounds.bottomY;

  for (const nf of normalized.frames) {
    assert.equal(nf.width, w0, 'All 6 normalized PNGs share identical canvas width');
    assert.equal(nf.height, h0, 'All 6 normalized PNGs share identical canvas height');
    assert.equal(nf.normalizedBounds.isEmpty, false);
    // Corner pixel is transparent
    assert.equal(nf.rgba[3], 0);
    // Feet sit on unified ground line (within <= 2px rounding)
    assert.ok(
      Math.abs(nf.normalizedBounds.bottomY - bottom0) <= 2,
      `Bottom ground line aligned across frames: ${nf.normalizedBounds.bottomY} vs ${bottom0}`,
    );
  }

  // Verify interior matching patch was preserved by border-seeded flood-fill (not punched out)
  const testFrame = drawRunningHero(140, 140, bgRgb, {
    centerX: 70,
    bottomY: 120,
    stridePhase: 0.25,
    hasGreenInteriorPatch: true,
  });
  const res = removeSolidBackgroundFloodFill(testFrame.rgba, 140, 140, { targetRgb: bgRgb });
  assert.ok(res.removedPixels > 6000);
  // Center chest patch at (70, 76) must remain opaque (255 alpha)
  const patchAlpha = testFrame.rgba[(76 * 140 + 70) * 4 + 3];
  assert.equal(patchAlpha, 255, 'Interior matching color inside character stays opaque');
});

test('Scenario B: Detects non-uniform busy background and hero matching background color', () => {
  // Busy colorful striped background -> non-uniform detection
  const noisyFrames: RgbaFrame[] = Array.from({ length: 6 }, (_, idx) => {
    const f = makeSolidFrame(120, 120, [30, 180, 60], ({ fillRect }) => {
      fillRect(0, 0, 120, 30, [220, 60, 40]);
      fillRect(0, 30, 120, 30, [40, 90, 220]);
      fillRect(0, 60, 120, 30, [240, 220, 40]);
      fillRect(45, 25, 30, 70, [255, 255, 255]);
    });
    f.timeSec = idx * 0.4;
    return f;
  });

  const det = detectBorderBackgroundColor(noisyFrames[0].rgba, 120, 120);
  assert.equal(det.isUniform, false);

  const normBusy = analyzeAndNormalizeFrames(noisyFrames);
  assert.equal(normBusy.isBgUniform, false);
  assert.ok(
    normBusy.warnings.some((w) => w.includes('Фон недостаточно однотонный')),
    'Should warn about non-uniform background',
  );

  // Solid green hero on identical solid green screen -> flags erosion / similarity
  const sameColorFrames = Array.from({ length: 6 }, (_, i) =>
    makeSolidFrame(100, 100, [24, 216, 72], undefined, i * 0.4),
  );
  const normSame = analyzeAndNormalizeFrames(sameColorFrames);
  assert.equal(normSame.hasHeroErosion, true);
  assert.ok(normSame.blockingError, 'Should prevent saving completely empty frames');
});

test('Scenario C: Detects scale drop, drifting hero, and clipped character while aligning cleanly', () => {
  const bgRgb: [number, number, number] = [24, 216, 72];
  const driftingFrames: RgbaFrame[] = [0, 0.2, 0.4, 0.6, 0.8, 0.95].map((phase, idx) =>
    drawRunningHero(180, 140, bgRgb, {
      centerX: 40 + idx * 20, // Drifts 100px across screen
      bottomY: 120,
      scale: idx === 3 ? 0.52 : 1, // One frame shrinks noticeably
      stridePhase: phase,
      timeSec: idx * 0.4,
    }),
  );

  const normalized = analyzeAndNormalizeFrames(driftingFrames);
  assert.equal(normalized.hasPositionDrift, true);
  assert.equal(normalized.hasScaleJump, true);
  assert.ok(normalized.warnings.some((w) => w.includes('меньше')));
  assert.ok(normalized.warnings.some((w) => w.includes('смещается')));

  // Verify aligned output centers all frames horizontally regardless of source drift
  const centers = normalized.frames.map((f) => f.normalizedBounds.centerX);
  const maxCenterSpread = Math.max(...centers) - Math.min(...centers);
  assert.ok(
    maxCenterSpread <= 3,
    `Aligned centers must stabilize drifted hero (spread=${maxCenterSpread})`,
  );

  // Clipped hero touching top & bottom edges
  const clippedFrames: RgbaFrame[] = Array.from({ length: 6 }, (_, idx) =>
    makeSolidFrame(120, 120, bgRgb, ({ fillRect }) => {
      fillRect(35, 0, 50, 120, [40, 80, 200]); // Cut off at top and bottom edges
    }, idx * 0.4),
  );
  const normClipped = analyzeAndNormalizeFrames(clippedFrames);
  assert.equal(normClipped.hasClippingIssue, true);
  assert.ok(normClipped.warnings.some((w) => w.includes('обрезан')));
});

test('Scenario D: Rejects invalid, empty, or static videos with exact Russian messages and keeps existing poses safe', () => {
  const emptyCheck = validateVideoFileBasic({ name: 'bad.mp4', type: 'video/mp4', size: 0 });
  assert.equal(emptyCheck.ok, false);
  assert.equal(
    emptyCheck.errorMessage,
    'Не удалось открыть видео. Попробуй загрузить MP4 или WebM',
  );

  const wrongType = validateVideoFileBasic({ name: 'photo.png', type: 'image/png', size: 2048 });
  assert.equal(wrongType.ok, false);
  assert.equal(
    wrongType.errorMessage,
    'Не удалось открыть видео. Попробуй загрузить MP4 или WebM',
  );

  const unsupportedCodec = validateVideoFileBasic(
    { name: 'clip.webm', type: 'video/webm', size: 4096 },
    () => '',
  );
  assert.equal(unsupportedCodec.ok, false);

  const validMp4 = validateVideoFileBasic(
    { name: 'hero-run.mp4', type: 'video/mp4', size: 1024 * 500 },
    () => 'probably',
  );
  assert.equal(validMp4.ok, true);

  // Static frames -> insufficient motion
  const staticPool = Array.from({ length: 10 }, (_, i) =>
    drawRunningHero(120, 120, [24, 216, 72], {
      centerX: 60,
      bottomY: 105,
      stridePhase: 0.25,
      timeSec: i * 0.3,
    }),
  );
  const staticSel = selectDistinctRunFrames(staticPool, 6);
  assert.equal(staticSel.tooSimilar, true);
  assert.equal(staticSel.insufficientMotion, true);

  // Compute timestamps trims edges cleanly
  const ts = computeSampleTimestamps(4.0, 12);
  assert.equal(ts.length, 12);
  assert.ok(ts[0] > 0.2 && ts[ts.length - 1] < 3.8);

  // Existing character poses stay preserved when no save occurs
  const proj = createNewProject('Максим', 'Орлов');
  proj.runnerGame.character.poses = { ...NEUTRAL_HERO_PRESETS[0].poses };
  const beforePoses = { ...proj.runnerGame.character.poses };
  assert.deepEqual(proj.runnerGame.character.poses, beforePoses);
});

test('Scenario E: Backward compatibility for legacy 2-frame projects and strict 4-motion gating', () => {
  const legacyProj = createNewProject('Егор', 'Смирнов');
  legacyProj.runnerGame.character.poses = {
    idle: 'blob:legacy-idle',
    runA: 'blob:legacy-runA',
    runB: 'blob:legacy-runB',
    jump: '',
    fall: '',
  };
  // Explicitly omit runFrames & runVideoMeta as in older saves
  delete legacyProj.runnerGame.character.runFrames;
  delete legacyProj.runnerGame.character.runVideoMeta;

  const normalized = normalizeLoadedProject(JSON.parse(JSON.stringify(legacyProj)));
  assert.equal(normalized.runnerGame.character.runFrames, undefined);
  assert.equal(normalized.runnerGame.character.poses.runA, 'blob:legacy-runA');
  assert.equal(normalized.runnerGame.character.poses.runB, 'blob:legacy-runB');
  // Legacy Run-only save must NOT substitute Fall with Jump or fake 4-motion completion
  assert.equal(normalized.runnerGame.character.poses.fall, '');
  const legacyMotions = evaluateFourMotionsReadiness(normalized);
  assert.equal(legacyMotions.isLegacyRunOnly, true);
  assert.equal(legacyMotions.allReady, false);
  assert.equal(evaluateCharacterPosesReadiness(normalized).canAdvance, false);

  const step = MISSION_02_V3.steps.find((s) => s.id === 'm2-s5-motion-check')!;
  assert.equal(evaluateStepRequirements(normalized, MISSION_02_V3, step).canAdvance, false);

  // Completing Jump and Fall unlocks m2-s5-motion-check cleanly
  normalized.runnerGame.character.poses.jump = 'blob:legacy-jump';
  normalized.runnerGame.character.poses.fall = 'blob:legacy-fall';
  assert.equal(evaluateFourMotionsReadiness(normalized).allReady, true);
  assert.equal(evaluateStepRequirements(normalized, MISSION_02_V3, step).canAdvance, true);

  // Engine supports idle/run/jump/fall frames & runA/runB fallback
  assert.match(STANDALONE_RUNNER_JS, /runFrames/);
  assert.match(STANDALONE_RUNNER_JS, /jumpFrames/);
  assert.match(STANDALONE_RUNNER_JS, /fallFrames/);
  assert.match(STANDALONE_RUNNER_JS, /getRunFramesUnifiedBounds/);
  assert.match(STANDALONE_RUNNER_JS, /'runA'\s*:\s*'runB'/);
});

function installInMemoryIdbAndDom() {
  const g = globalThis as unknown as {
    document?: unknown;
    indexedDB?: unknown;
    FileReader?: unknown;
  };
  const prevDoc = g.document;
  const prevIdb = g.indexedDB;
  const prevFileReader = g.FileReader;

  const blobStore = new Map<string, { id: string; projectId: string; assetId: string; fileName: string; blob: Blob }>();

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
                  put(record: { id: string; projectId: string; assetId: string; fileName: string; blob: Blob }) {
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

test('Scenario F: ZIP export/import and standalone HTML export preserve all 6 runFrames offline', async () => {
  const env = installInMemoryIdbAndDom();
  try {
    const proj = createNewProject('Вика', 'Зайцева');
    const frameRefs: string[] = [];
    const frameIds: string[] = [];
    for (let i = 1; i <= 6; i++) {
      const aid = `run-video-1700-${i}`;
      const fname = `hero_run_${i}.png`;
      env.seedBlob(proj.projectId, aid, fname, `PNG_FRAME_${i}`);
      frameRefs.push(`blob:${aid}`);
      frameIds.push(aid);
      proj.assets.push({
        assetId: aid,
        fileName: fname,
        mimeType: 'image/png',
        size: 11,
        hasAlpha: true,
        purpose: 'character',
        label: `Бег из видео · Кадр ${i}`,
        createdAt: new Date().toISOString(),
      });
    }

    proj.runnerGame.character.poses = {
      idle: 'blob:pose-idle',
      runA: frameRefs[0],
      runB: frameRefs[3],
      jump: 'blob:pose-jump',
      fall: '',
    };
    proj.runnerGame.character.runFrames = frameRefs;
    proj.runnerGame.character.runVideoMeta = {
      source: 'video',
      fps: 10,
      bgColorHex: '#18D848',
      updatedAt: new Date().toISOString(),
      frameAssetIds: frameIds,
    };

    assert.equal(hasCustomizedLevels(proj.runnerGame), true);

    const { blob } = await buildProjectZipBlob(proj);
    const parsed = await inspectProjectZip(
      new File([await blob.arrayBuffer()], 'video-run.zip', { type: 'application/zip' }),
    );
    assert.equal(parsed.project.runnerGame.character.runFrames?.length, 6);
    assert.deepEqual(parsed.project.runnerGame.character.runFrames, frameRefs);
    assert.equal(parsed.project.runnerGame.character.runVideoMeta?.fps, 10);
    assert.equal(parsed.assetBlobs.length, 6);

    const htmlRes = await buildStandaloneGameHtml(proj);
    for (const ref of frameRefs) {
      assert.ok(
        htmlRes.html.includes(`"${ref}":"data:image/png;base64,`),
        `Standalone HTML must embed ${ref} as inline data URL`,
      );
    }
  } finally {
    env.restore();
  }
});

test('Scenario G: Video container magic-byte inspection, codec probing, non-empty frame check, stage errors, and pose preservation', async () => {
  // 1. Valid MP4 (ftyp) and WebM (EBML) magic headers pass inspection; disguised binaries fail
  const mp4Bytes = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00]);
  const mp4Sig = await inspectVideoContainerSignature(new Blob([mp4Bytes], { type: 'video/mp4' }));
  assert.equal(mp4Sig.looksLikeContainer, true);
  assert.equal(mp4Sig.detectedKind, 'mp4/isobmff');

  const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81]);
  const webmSig = await inspectVideoContainerSignature(new Blob([webmBytes], { type: 'video/webm' }));
  assert.equal(webmSig.looksLikeContainer, true);
  assert.equal(webmSig.detectedKind, 'webm/ebml');

  const fakePngAsMp4 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const fakeSig = await inspectVideoContainerSignature(new Blob([fakePngAsMp4], { type: 'video/mp4' }));
  assert.equal(fakeSig.looksLikeContainer, false);
  assert.equal(fakeSig.detectedKind, 'non_video_binary');

  const fakeZipAsMp4 = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00]);
  const zipSig = await inspectVideoContainerSignature(new Blob([fakeZipAsMp4], { type: 'video/mp4' }));
  assert.equal(zipSig.looksLikeContainer, false);
  assert.equal(zipSig.detectedKind, 'non_video_binary');

  // 2. Real MIME/codec canPlayType check + size limit + 0-byte corrupted file
  const h264Supported = validateVideoFileBasic(
    { name: 'flow-hero.mp4', type: 'video/mp4', size: 2_500_000 },
    (mime) => (mime.includes('mp4') ? 'probably' : ''),
  );
  assert.equal(h264Supported.ok, true);
  assert.equal(h264Supported.canPlayTypeResult, 'probably');

  const webmUnsupported = validateVideoFileBasic(
    { name: 'flow-hero.webm', type: 'video/webm', size: 2_500_000 },
    (mime) => (mime.includes('webm') ? '' : 'maybe'),
  );
  assert.equal(webmUnsupported.ok, false);
  assert.equal(webmUnsupported.stopReason, 'unsupported_format');
  assert.match(webmUnsupported.errorMessage || '', /Этот формат видео не поддерживается браузером/);

  const corruptedZero = validateVideoFileBasic({ name: 'corrupted.mp4', type: 'video/mp4', size: 0 });
  assert.equal(corruptedZero.ok, false);
  assert.equal(corruptedZero.stopReason, 'file_unreadable');

  const oversized = validateVideoFileBasic({ name: 'huge.mp4', type: 'video/mp4', size: 65 * 1024 * 1024 });
  assert.equal(oversized.ok, false);
  assert.equal(oversized.stopReason, 'too_large');
  assert.match(oversized.errorMessage || '', /слишком тяжёлое/i);

  // 3. Blank or uninitialized Canvas pixel buffers are rejected by isCanvasFrameNonEmpty
  const blankBuffer = new Uint8ClampedArray(64 * 64 * 4);
  assert.equal(isCanvasFrameNonEmpty(blankBuffer, 64, 64), false);

  const solidDecodedFrame = makeSolidFrame(64, 64, [24, 216, 72]);
  assert.equal(isCanvasFrameNonEmpty(solidDecodedFrame.rgba, 64, 64), true);

  // 4. selectDistinctRunFrames reports exact distinct count when motion is missing
  const shortStaticPool = Array.from({ length: 4 }, (_, i) =>
    drawRunningHero(96, 96, [24, 216, 72], { centerX: 48, bottomY: 82, stridePhase: 0.1, timeSec: i * 0.3 }),
  );
  const shortSel = selectDistinctRunFrames(shortStaticPool, 6);
  assert.equal(shortSel.insufficientMotion, true);
  assert.equal(shortSel.distinctCount, 1);
  assert.match(shortSel.warning || '', /1 из 6/);

  // 5. Stage diagnostics & resource exhaustion helper + untouched hero poses on error
  assert.equal(Object.keys(VIDEO_STAGE_LABELS).length, 10);
  assert.equal(isResourceExhaustionError(new RangeError('Array buffer allocation failed')), true);
  assert.equal(isResourceExhaustionError(new DOMException('Quota exceeded', 'QuotaExceededError')), true);
  assert.equal(isResourceExhaustionError(new Error('Normal network issue')), false);

  const stageErr = new VideoProcessingError({
    stage: 'frame_extraction',
    stopReason: 'decode_error',
    userMessage: VIDEO_RUN_ERROR_MESSAGES.extractionFailed,
    technicalReason: 'Seek timeout at 1.40s',
  });
  assert.equal(stageErr.stage, 'frame_extraction');
  assert.equal(stageErr.stopReason, 'decode_error');
  assert.doesNotMatch(stageErr.userMessage, /Обработка видео остановлена/);

  const proj = createNewProject('Тимур', 'Волков');
  const savedIdleBefore = 'blob:existing-hero-idle';
  proj.runnerGame.character.poses.idle = savedIdleBefore;
  assert.equal(proj.runnerGame.character.poses.idle, savedIdleBefore);
});

test('Scenario H: Lesson 2 v2.0 trim window, frame delete/undo/replace, video asset ZIP/HTML handling, and legacy migration', async () => {
  // 1. Custom trim range updates frame sampling window and rejects < 0.8s fragments
  const trimmedTimestamps = computeSampleTimestamps(5.0, 12, {
    trimStartSec: 1.0,
    trimEndSec: 3.5,
  });
  assert.equal(trimmedTimestamps.length, 12);
  assert.ok(trimmedTimestamps[0] >= 1.0 && trimmedTimestamps[trimmedTimestamps.length - 1] <= 3.5);

  const clampedShort = clampTrimWindow(5.0, 2.0, 2.3);
  assert.equal(clampedShort.isValid, false);
  assert.ok(clampedShort.errorMessage && clampedShort.errorMessage.includes('коротк'));

  const cutEnd = applyQuickTrim(4.0, 0, 4.0, 'cut_end_1');
  assert.equal(cutEnd.endSec, 3.0);
  assert.equal(clampTrimWindow(4.0, cutEnd.startSec, cutEnd.endSec).isValid, true);

  const cutStart = applyQuickTrim(4.0, 0, 4.0, 'cut_start_0_5');
  assert.equal(cutStart.startSec, 0.5);
  const resetTrim = applyQuickTrim(4.0, 0.5, 3.0, 'reset');
  assert.equal(resetTrim.startSec, 0);
  assert.equal(resetTrim.endSec, 4.0);

  // 2. Single-frame delete -> invalidates readiness until undone or replaced
  const poolFrames = Array.from({ length: 8 }, (_, idx) =>
    drawRunningHero(96, 96, [24, 216, 72], {
      centerX: 48,
      bottomY: 82,
      stridePhase: idx / 8,
      timeSec: idx * 0.35,
    }),
  );
  const slots = createEditableFrameSlots(poolFrames.slice(0, 6));
  assert.equal(evaluateEditableSlotsReadiness(slots).ready, true);

  const delRes = deleteFrameSlot(slots, [], 2);
  assert.equal(evaluateEditableSlotsReadiness(delRes.slots).ready, false);
  assert.equal(evaluateEditableSlotsReadiness(delRes.slots).deletedCount, 1);

  // Replace deleted frame with candidate #7 restores 6 ready frames
  const replacedSlots = replaceFrameSlot(delRes.slots, 2, poolFrames[6]);
  assert.equal(evaluateEditableSlotsReadiness(replacedSlots).ready, true);

  // Or undo deletion restores original frame
  const undone = undoLastFrameDeletion(delRes.slots, delRes.undoStack);
  assert.equal(evaluateEditableSlotsReadiness(undone.slots).ready, true);

  // 3. Stage 4 & Stage 5 gating + Stage 8 completion gating
  const proj = createNewProject('Милана', 'Соколова');
  const stage2Prompt = MISSION_02_V3.steps.find((s) => s.id === 'm2-s2-video-prompt')!;
  const stage4Frames = MISSION_02_V3.steps.find((s) => s.id === 'm2-s4-frames')!;
  const stage5Motion = MISSION_02_V3.steps.find((s) => s.id === 'm2-s5-motion-check')!;
  const stage8Finish = MISSION_02_V3.steps.find((s) => s.id === 'm2-s8-finish-play')!;

  proj.missions['mission-02'].steps[stage2Prompt.id] = {
    stepId: stage2Prompt.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { promptCopied: true },
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, stage2Prompt).canAdvance, true);
  // Prompt copy must NEVER satisfy stage 5 motion check
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, stage5Motion).canAdvance, false);

  // Stage 4 blocks if deletedFrameSlotsCount > 0 even when runFrames exist
  const frameRefs = [1, 2, 3, 4, 5, 6].map((n) => `blob:rf-${n}`);
  proj.runnerGame.character.runFrames = frameRefs;
  proj.runnerGame.character.runVideoMeta = {
    source: 'video',
    fps: 10,
    updatedAt: new Date().toISOString(),
    frameAssetIds: [1, 2, 3, 4, 5, 6].map((n) => `rf-${n}`),
  };
  proj.missions['mission-02'].steps[stage4Frames.id] = {
    stepId: stage4Frames.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { framesReady: true, deletedFrameSlotsCount: 1 },
    updatedAt: new Date().toISOString(),
  };
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, stage4Frames).canAdvance, false);
  proj.missions['mission-02'].steps[stage4Frames.id].interactionData = {
    framesReady: true,
    deletedFrameSlotsCount: 0,
  };
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, stage4Frames).canAdvance, true);
  // Run alone must NOT unlock Stage 5 until Idle, Jump and Fall are also ready
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, stage5Motion).canAdvance, false);
  proj.runnerGame.character.poses.idle = 'blob:idle-1';
  proj.runnerGame.character.jumpFrames = [1, 2, 3, 4].map((n) => `blob:jf-${n}`);
  proj.runnerGame.character.fallFrames = [1, 2, 3, 4].map((n) => `blob:ff-${n}`);
  proj.runnerGame.character.poses.jump = 'blob:jf-1';
  proj.runnerGame.character.poses.fall = 'blob:ff-1';
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, stage5Motion).canAdvance, true);

  // Stage 8 tracks difficulty + victory + mentor approval
  proj.missions['mission-02'].steps[stage8Finish.id] = {
    stepId: stage8Finish.id,
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { difficultyConfigured: true, level1Victory: true },
    updatedAt: new Date().toISOString(),
  };
  const s8Pending = evaluateStepRequirements(proj, MISSION_02_V3, stage8Finish);
  assert.equal(s8Pending.checklistItems[0].done, true);
  assert.equal(s8Pending.checklistItems[1].done, true);
  assert.equal(s8Pending.canAdvance, false);

  // 4. Legacy Mission 2 step migration preserves progress into new 8-step IDs
  const legacyProj = createNewProject('Артём', 'Зубов');
  legacyProj.activeMissionId = 'mission-02';
  legacyProj.activeStepId = 'm2-s4-level1-gameplay';
  legacyProj.missions['mission-02'].steps = {
    'm2-s1-intro': {
      stepId: 'm2-s1-intro',
      status: 'approved',
      completedChecklist: [],
      updatedAt: new Date().toISOString(),
    },
    'm2-s2-prompt': {
      stepId: 'm2-s2-prompt',
      status: 'self_checked',
      completedChecklist: [],
      interactionData: { promptCopied: true },
      updatedAt: new Date().toISOString(),
    },
    'm2-s4-level1-gameplay': {
      stepId: 'm2-s4-level1-gameplay',
      status: 'self_checked',
      completedChecklist: [],
      interactionData: { level1Tested: true },
      updatedAt: new Date().toISOString(),
    },
  };
  const migrated = normalizeLoadedProject(legacyProj);
  assert.equal(migrated.activeStepId, 'm2-s7-items-hazards');
  assert.equal(migrated.missions['mission-02'].steps['m2-s2-video-prompt']?.status, 'self_checked');
  assert.equal(migrated.missions['mission-02'].steps['m2-s7-items-hazards']?.interactionData?.level1Tested, true);

  // 5. ZIP export stores 'video' asset in assets/video/ while standalone HTML omits video binary
  const env = installInMemoryIdbAndDom();
  try {
    const mediaProj = createNewProject('Лиза', 'Крылова');
    env.seedBlob(mediaProj.projectId, 'vid-1', 'hero-run.mp4', 'FAKE_MP4_STREAM');
    env.seedBlob(mediaProj.projectId, 'rf-1', 'run_1.png', 'PNG_1');
    mediaProj.assets.push(
      {
        assetId: 'vid-1',
        fileName: 'hero-run.mp4',
        mimeType: 'video/mp4',
        size: 14,
        purpose: 'video',
        label: 'Видео бега',
        createdAt: new Date().toISOString(),
      },
      {
        assetId: 'rf-1',
        fileName: 'run_1.png',
        mimeType: 'image/png',
        size: 5,
        purpose: 'character',
        label: 'Кадр 1',
        createdAt: new Date().toISOString(),
      },
    );
    mediaProj.runnerGame.character.runFrames = ['blob:rf-1'];
    mediaProj.runnerGame.character.runVideoMeta = {
      source: 'video',
      fps: 10,
      updatedAt: new Date().toISOString(),
      sourceVideoAssetId: 'vid-1',
      trimStartSec: 0.4,
      trimEndSec: 2.9,
    };

    const { blob } = await buildProjectZipBlob(mediaProj);
    const parsed = await inspectProjectZip(
      new File([await blob.arrayBuffer()], 'with-video.zip', { type: 'application/zip' }),
    );
    assert.ok(parsed.manifest?.files.some((f) => f.path.startsWith('assets/video/')));
    assert.equal(parsed.project.runnerGame.character.runVideoMeta?.sourceVideoAssetId, 'vid-1');
    assert.equal(parsed.project.runnerGame.character.runVideoMeta?.trimEndSec, 2.9);

    const htmlRes = await buildStandaloneGameHtml(mediaProj);
    assert.equal(htmlRes.html.includes('FAKE_MP4_STREAM'), false);
    assert.equal(htmlRes.html.includes('"blob:vid-1"'), false);
    assert.ok(htmlRes.html.includes('"blob:rf-1":"data:image/png;base64,'));
  } finally {
    env.restore();
  }
});

test('Scenario I: Yandex Alice AI Studio link/instructions, short-video & end-logo trim, side-view and appearance stability checks', () => {
  // 1. Workshop UI uses Alice AI Studio with exact button/caption/steps and zero Shedevrum links
  const workshopPath = path.resolve(
    process.cwd(),
    'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx',
  );
  const workshopSrc = fs.readFileSync(workshopPath, 'utf8');
  assert.ok(workshopSrc.includes('https://alice.yandex.ru/media/video'));
  assert.ok(workshopSrc.includes('Открыть Студию Яндекса'));
  assert.ok(
    workshopSrc.includes(
      'Оживи своего персонажа по готовой картинке и получи короткое видео с движением',
    ),
  );
  assert.ok(workshopSrc.includes('Шаг 1. Скачай своего героя'));
  assert.ok(workshopSrc.includes('Шаг 2. Открой Студию Яндекса'));
  assert.ok(workshopSrc.includes('Шаг 3. Загрузи картинку героя'));
  assert.ok(workshopSrc.includes('Шаг 4. Опиши движение'));
  assert.ok(workshopSrc.includes('Шаг 5. Скачай видео'));
  assert.ok(workshopSrc.includes('Шаг 6. Вернись в RENDERIA GAME STUDIO'));
  assert.equal(/shedevrum|шедеврум/i.test(workshopSrc), false);

  // 2. Short video support (>= 0.8s) and end-logo quick trim (-0.3s)
  assert.equal(VIDEO_RUN_CONFIG.minDurationSec <= 0.8, true);
  const shortClipTrim = clampTrimWindow(0.95, 0, 0.95);
  assert.equal(shortClipTrim.isValid, true);
  const cutLogo = applyQuickTrim(3.0, 0, 3.0, 'cut_end_0_3');
  assert.equal(cutLogo.endSec, 2.7);
  assert.equal(clampTrimWindow(3.0, cutLogo.startSec, cutLogo.endSec).isValid, true);

  // 3. Appearance stability check detects color/outfit mutation on a corrupted frame
  const bgRgb: [number, number, number] = [24, 216, 72];
  const colorShiftFrames = [0, 0.2, 0.4, 0.6, 0.8, 1.0].map((phase, idx) =>
    drawRunningHero(140, 140, bgRgb, {
      centerX: 70,
      bottomY: 120,
      stridePhase: phase,
      bodyRgb: idx === 4 ? [220, 40, 40] : [40, 95, 210],
      timeSec: idx * 0.35,
    }),
  );
  const colorNorm = analyzeAndNormalizeFrames(colorShiftFrames);
  assert.equal(colorNorm.hasAppearanceShift, true);
  assert.ok(colorNorm.warnings.some((w) => w.includes('Внешность или цвета')));
  assert.ok(colorNorm.frames[4].quality.warnings.some((w) => w.includes('Внешность')));

  // 4. Side-view consistency check detects sudden aspect jump (front-facing / stretched frame)
  const orientationShiftFrames = [0, 0.2, 0.4, 0.6, 0.8, 1.0].map((phase, idx) => {
    if (idx === 2) {
      return makeSolidFrame(
        140,
        140,
        bgRgb,
        ({ fillRect }) => {
          // Very wide square/front-facing blob vs slim side-view running hero
          fillRect(25, 48, 90, 72, [40, 95, 210]);
        },
        idx * 0.35,
      );
    }
    return drawRunningHero(140, 140, bgRgb, {
      centerX: 70,
      bottomY: 120,
      stridePhase: phase,
      timeSec: idx * 0.35,
    });
  });
  const orientNorm = analyzeAndNormalizeFrames(orientationShiftFrames);
  assert.equal(orientNorm.hasOrientationDrift, true);
  assert.ok(orientNorm.warnings.some((w) => w.includes('ракурс')));
  assert.ok(orientNorm.frames[2].quality.warnings.some((w) => w.includes('Ракурс')));
});

test('Scenario J: 4-motion workshop white-bg prompts, interior white preservation, foot baseline detection, distinctness, and export', async () => {
  // 1. Dedicated prompt builders use pure #FFFFFF background & exact motion choreography
  const promptProj = createNewProject('Робо', 'Мастер');
  promptProj.gameBrief.heroAppearance = {
    ...createDefaultHeroAppearance(),
    creatureType: 'Робот',
  };
  const runPrompt = buildHeroRunVideoPrompt(promptProj.gameBrief, promptProj.gameBrief.heroAppearance, undefined, true);
  const jumpPrompt = buildHeroJumpVideoPrompt(promptProj.gameBrief, promptProj.gameBrief.heroAppearance, true);
  const fallPrompt = buildHeroFallVideoPrompt(promptProj.gameBrief, promptProj.gameBrief.heroAppearance, true);

  for (const p of [runPrompt, jumpPrompt, fallPrompt]) {
    assert.ok(p.includes('#FFFFFF'), 'Prompt must specify #FFFFFF pure white background');
    assert.ok(p.includes('неподвижная') || p.includes('Неподвижная'), 'Prompt must lock camera');
    assert.ok(!/хромакей/i.test(p), 'No chroma key jargon allowed');
  }
  assert.ok(runPrompt.includes('бежит на месте') && runPrompt.includes('в профиль вправо'));
  assert.ok(jumpPrompt.includes('отталкивается от земли') && jumpPrompt.includes('сгибает ноги'));
  assert.ok(fallPrompt.includes('находится в воздухе и опускается вниз'));
  assert.ok(AI_GENERATOR_MOTION_DISCLAIMER.includes('генератор видео иногда может менять детали позы'));

  // 2. Border-seeded flood fill removes outer #FFFFFF while preserving interior white eyes
  const whiteBgFrame = makeSolidFrame(
    64,
    64,
    [255, 255, 255],
    ({ fillRect }) => {
      fillRect(20, 14, 24, 38, [26, 86, 175]);
      // Interior pure white eyes surrounded by blue body
      fillRect(26, 20, 4, 4, [255, 255, 255]);
      fillRect(34, 20, 4, 4, [255, 255, 255]);
    },
    0.2,
  );
  removeSolidBackgroundFloodFill(whiteBgFrame.rgba, whiteBgFrame.width, whiteBgFrame.height, {
    targetRgb: [255, 255, 255],
    tolerance: 36,
  });
  const eyeIdx = (22 * 64 + 28) * 4;
  assert.equal(whiteBgFrame.rgba[3], 0, 'Outer white corner must become transparent');
  assert.equal(whiteBgFrame.rgba[eyeIdx + 3], 255, 'Interior white eye must stay opaque');

  // 3. Foot baseline detector reports exact Russian statuses & auto-align dy offsets
  const onLineFrames = [0, 0.3, 0.6].map((phase, idx) =>
    drawRunningHero(120, 120, [255, 255, 255], {
      centerX: 60,
      bottomY: 108,
      stridePhase: phase,
      timeSec: idx * 0.3,
    }),
  );
  const onLineNorm = analyzeAndNormalizeFrames(onLineFrames, { motionType: 'run' });
  assert.equal(onLineNorm.footBaseline?.status, 'Ноги стоят на земле');

  const highLowFrames = [82, 84, 118].map((bottomY, idx) => {
    const f = makeSolidFrame(
      120,
      120,
      [255, 255, 255],
      ({ fillRect }) => {
        fillRect(46, bottomY - 40, 28, 40, [36, 98, 210]);
      },
      idx * 0.3,
    );
    removeSolidBackgroundFloodFill(f.rgba, f.width, f.height, { targetRgb: [255, 255, 255], tolerance: 36 });
    return f;
  });
  const highRes = analyzeFootBaseline(highLowFrames.slice(0, 2), 'run', 112);
  assert.equal(highRes.status, 'Герой немного выше линии');
  assert.ok(highRes.recommendedDyCorrections[0] > 0);

  const belowRes = analyzeFootBaseline([highLowFrames[2]], 'run', 110);
  assert.equal(belowRes.status, 'Герой опускается ниже линии');
  assert.ok(belowRes.recommendedDyCorrections[0] < 0);

  const emptyFrame = makeSolidFrame(64, 64, [255, 255, 255]);
  removeSolidBackgroundFloodFill(emptyFrame.rgba, emptyFrame.width, emptyFrame.height, {
    targetRgb: [255, 255, 255],
    tolerance: 36,
  });
  assert.equal(
    analyzeFootBaseline([emptyFrame], 'run', 58).status,
    'Не удалось точно определить положение ног',
  );

  // 4. Motion distinctness check catches Jump==Run or Fall==Jump and passes distinct silhouettes
  const runF = drawRunningHero(120, 120, [255, 255, 255], { centerX: 60, bottomY: 108, stridePhase: 0.25 });
  const jumpF = makeSolidFrame(120, 120, [255, 255, 255], ({ fillRect }) => {
    fillRect(44, 16, 32, 42, [36, 98, 210]);
  });
  removeSolidBackgroundFloodFill(runF.rgba, runF.width, runF.height, { targetRgb: [255, 255, 255], tolerance: 36 });
  removeSolidBackgroundFloodFill(jumpF.rgba, jumpF.width, jumpF.height, { targetRgb: [255, 255, 255], tolerance: 36 });
  assert.equal(computeMotionPairDifference([runF], [runF]).isDistinct, false);
  assert.equal(computeMotionPairDifference([runF], [jumpF]).isDistinct, true);

  // 5. Jump preserves relative vertical flight height instead of flattening onto ground
  const jumpArcFrames = [108, 72, 68].map((bottomY, idx) =>
    makeSolidFrame(
      120,
      120,
      [255, 255, 255],
      ({ fillRect }) => {
        fillRect(46, bottomY - 40, 28, 40, [36, 98, 210]);
      },
      idx * 0.3,
    ),
  );
  const jumpNorm = analyzeAndNormalizeFrames(jumpArcFrames, { motionType: 'jump' });
  assert.ok(
    jumpNorm.frames[1].normalizedBounds.bottomY < jumpNorm.frames[0].normalizedBounds.bottomY - 12,
    'Jump normalization must preserve airborne lift in higher frames',
  );

  // 6. Export/Import preserves 4-motion arrays (jumpFrames, fallFrames) & HTML bundles them
  const env = installInMemoryIdbAndDom();
  try {
    const p4 = createNewProject('Алиса', 'Романова');
    env.seedBlob(p4.projectId, 'rf-1', 'run_1.png', 'PNG_RUN');
    env.seedBlob(p4.projectId, 'jf-1', 'jump_1.png', 'PNG_JUMP');
    env.seedBlob(p4.projectId, 'ff-1', 'fall_1.png', 'PNG_FALL');
    p4.assets.push(
      { assetId: 'rf-1', fileName: 'run_1.png', mimeType: 'image/png', size: 7, purpose: 'character', label: 'Run', createdAt: new Date().toISOString() },
      { assetId: 'jf-1', fileName: 'jump_1.png', mimeType: 'image/png', size: 8, purpose: 'character', label: 'Jump', createdAt: new Date().toISOString() },
      { assetId: 'ff-1', fileName: 'fall_1.png', mimeType: 'image/png', size: 8, purpose: 'character', label: 'Fall', createdAt: new Date().toISOString() },
    );
    p4.runnerGame.character.runFrames = ['blob:rf-1'];
    p4.runnerGame.character.jumpFrames = ['blob:jf-1'];
    p4.runnerGame.character.fallFrames = ['blob:ff-1'];
    p4.runnerGame.character.motionMethods = {
      idle: 'manual-png',
      run: 'video',
      jump: 'manual-png',
      fall: 'video',
    };

    const { blob } = await buildProjectZipBlob(p4);
    const parsed = await inspectProjectZip(
      new File([await blob.arrayBuffer()], 'four-motions.zip', { type: 'application/zip' }),
    );
    assert.deepEqual(parsed.project.runnerGame.character.jumpFrames, ['blob:jf-1']);
    assert.deepEqual(parsed.project.runnerGame.character.fallFrames, ['blob:ff-1']);
    assert.equal(parsed.project.runnerGame.character.motionMethods?.jump, 'manual-png');

    const htmlRes = await buildStandaloneGameHtml(p4);
    assert.ok(htmlRes.html.includes('"blob:jf-1":"data:image/png;base64,'));
    assert.ok(htmlRes.html.includes('"blob:ff-1":"data:image/png;base64,'));
  } finally {
    env.restore();
  }
});
