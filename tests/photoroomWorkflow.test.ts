import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';
import { MISSION_02_V3 } from '../src/data/missionsV3';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport';
import { createNewProject, normalizeLoadedProject } from '../src/storage/projectFactory';
import { buildProjectZipBlob } from '../src/storage/zipExport';
import { inspectProjectZip } from '../src/storage/zipImport';
import {
  JPG_REJECT_ERROR,
  PHOTOROOM_GUIDE_STEPS,
  PHOTOROOM_QUALITY_CHECKLIST,
  PHOTOROOM_URL,
  buildFramesZipBlobFromEntries,
  extractPngFilesFromZip,
  formatFrameExportFileName,
  inspectTransparentPngBuffer,
  inspectUploadedFramePng,
  matchUploadedFilesToFrameSlots,
  parseFrameOrdinalFromFileName,
} from '../src/utils/photoroomFramePipeline';
import { analyzeAndNormalizeFrames, type RgbaFrame } from '../src/utils/videoSpriteProcessor';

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
          close() {},
          transaction() {
            const tx: Record<string, unknown> = {
              oncomplete: null,
              onerror: null,
              objectStore() {
                return {
                  get(key: string) {
                    const r: Record<string, unknown> = {
                      result: blobStore.get(key),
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
        },
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        if (typeof fakeReq.onsuccess === 'function') (fakeReq.onsuccess as () => void)();
      });
      return fakeReq;
    },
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

function makeTransparentHeroRgba(width = 64, height = 64): RgbaFrame {
  const rgba = new Uint8ClampedArray(width * height * 4);
  // Hero sprite in center [20..44, 10..56], transparent background everywhere else
  for (let y = 10; y <= 56; y++) {
    for (let x = 20; x <= 44; x++) {
      const idx = (y * width + x) * 4;
      // Include white/silver hair at top (protected!) + teal tunic
      const isHair = y < 22;
      rgba[idx] = isHair ? 245 : 32;
      rgba[idx + 1] = isHair ? 248 : 181;
      rgba[idx + 2] = isHair ? 252 : 167;
      rgba[idx + 3] = 255;
    }
  }
  return { width, height, rgba, timeSec: 0 };
}

function makeOpaqueRgba(width = 64, height = 64): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = 255;
    rgba[i * 4 + 1] = 255;
    rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

test('PhotoRoom Step 4 UI contract: headings, 8-step guide, JPG warning, 3 backgrounds, 7 checklist items, and optional-only mask editor', () => {
  const stageSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/PhotoRoomFramesStage.tsx'),
    'utf8',
  );
  const workshopSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson2VideoWorkshop.tsx'),
    'utf8',
  );

  assert.equal(PHOTOROOM_URL, 'https://www.photoroom.com/tools/background-remover');
  assert.equal(PHOTOROOM_GUIDE_STEPS.length, 8);
  assert.equal(PHOTOROOM_QUALITY_CHECKLIST.length, 7);

  for (const requiredCopy of [
    'Шаг 4. Удали фон у своего героя',
    'Чтобы персонаж выглядел красиво в игре, нужно убрать белый фон вокруг него. Мы воспользуемся специальным инструментом PhotoRoom.',
    'Открыть PhotoRoom — удалить фон',
    'Как удалить фон:',
    'Важно: не использовать JPG. Для игры необходим PNG с прозрачностью.',
    'Скачать все кадры (ZIP)',
    'Загрузить несколько PNG',
    'Загрузить ZIP с PNG',
    'Ручное сопоставление кадров',
    'Проверь, хорошо ли удалён фон',
    'Шахматный',
    'Тёмный',
    'Светлый',
  ]) {
    assert.ok(stageSrc.includes(requiredCopy), `PhotoRoomFramesStage must contain "${requiredCopy}"`);
  }

  assert.ok(stageSrc.includes('useState(false)') && stageSrc.includes('advancedOpen'));
  assert.ok(workshopSrc.includes('PhotoRoomFramesStage'));
  assert.ok(workshopSrc.includes("'run-photoroom'") && workshopSrc.includes("'jump-photoroom'"));

  const step4 = MISSION_02_V3.steps.find((s) => s.id === 'm2-s4-frames');
  assert.ok(step4);
  assert.equal(step4.title, 'Удали фон у своего героя (PhotoRoom)');
});

test('PhotoRoom validation strictly rejects JPG (extension, MIME, magic bytes) and opaque PNGs, preserving transparent pixels intact', async () => {
  const transparent = makeTransparentHeroRgba();
  const validCheck = inspectTransparentPngBuffer(
    transparent.rgba,
    transparent.width,
    transparent.height,
    'run_01-photoroom.png',
    'image/png',
  );
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.hasTransparency, true);

  // Opaque PNG must fail with clear Russian message
  const opaque = makeOpaqueRgba();
  const opaqueCheck = inspectTransparentPngBuffer(opaque, 64, 64, 'run_01.png', 'image/png');
  assert.equal(opaqueCheck.valid, false);
  assert.equal(opaqueCheck.hasTransparency, false);
  assert.ok(opaqueCheck.errorMessage && opaqueCheck.errorMessage.includes('непрозрачным'));

  // Empty PNG must fail
  const empty = new Uint8ClampedArray(64 * 64 * 4);
  const emptyCheck = inspectTransparentPngBuffer(empty, 64, 64, 'run_01.png', 'image/png');
  assert.equal(emptyCheck.valid, false);
  assert.equal(emptyCheck.isEmpty, true);

  // JPG extension / MIME / magic bytes renamed to .png must reject with JPG_REJECT_ERROR
  const jpgByExt = await inspectUploadedFramePng(
    new File([new Uint8Array([1, 2, 3])], 'run_01.jpg', { type: 'image/jpeg' }),
  );
  assert.equal(jpgByExt.inspection.valid, false);
  assert.equal(jpgByExt.inspection.errorMessage, JPG_REJECT_ERROR);

  const disguisedJpg = new File(
    [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])],
    'fake_transparent.png',
    { type: 'image/png' },
  );
  const jpgByBytes = await inspectUploadedFramePng(disguisedJpg);
  assert.equal(jpgByBytes.inspection.valid, false);
  assert.equal(jpgByBytes.inspection.errorMessage, JPG_REJECT_ERROR);

  // Normalization with skipBgRemoval=true preserves PhotoRoom interior white hair pixels verbatim
  const norm = analyzeAndNormalizeFrames([transparent], {
    motionType: 'run',
    precomputedMasks: [{ skipBgRemoval: true, status: 'processed' }],
  });
  assert.equal(norm.blockingError, null);
  assert.equal(norm.frames.length, 1);
  assert.ok(norm.frames[0].rgba.some((_, i) => i % 4 === 3 && norm.frames[0].rgba[i] === 255));
});

test('PhotoRoom batch filename parser & matcher routes preserved numbers cleanly and sends ambiguous/colliding files to manual mapping', () => {
  assert.equal(formatFrameExportFileName('run', 0), 'run_01.png');
  assert.equal(formatFrameExportFileName('jump', 8), 'jump_09.png');

  assert.deepEqual(parseFrameOrdinalFromFileName('run_01-photoroom.png', 'run'), {
    slotIndex: 0,
    confidence: 'exact',
  });
  assert.deepEqual(parseFrameOrdinalFromFileName('run_3_nobg (1).png', 'run'), {
    slotIndex: 2,
    confidence: 'exact',
  });
  assert.deepEqual(parseFrameOrdinalFromFileName('jump_02-removebg-preview.png', 'jump'), {
    slotIndex: 1,
    confidence: 'exact',
  });
  assert.deepEqual(parseFrameOrdinalFromFileName('jump_02.png', 'run'), {
    slotIndex: null,
    confidence: 'ambiguous',
  });

  const batch = matchUploadedFilesToFrameSlots(
    [
      { id: '1', fileName: 'run_01-photoroom.png' },
      { id: '2', fileName: 'run_02_nobg.png' },
      { id: '3', fileName: 'hero_cutout.png' }, // ambiguous
      { id: '4', fileName: 'run_11.png' }, // out of range for 8 slots
      { id: '5', fileName: 'run_04.png' }, // collision on slot 4
      { id: '6', fileName: 'run_04-photoroom.png' }, // collision on slot 4
    ],
    8,
    'run',
  );

  assert.deepEqual(
    batch.matched.map((m) => m.slotIndex),
    [0, 1],
  );
  assert.equal(batch.needsManualMapping.length, 4);
  assert.ok(batch.needsManualMapping.some((u) => u.entry.fileName === 'hero_cutout.png'));
  assert.ok(batch.needsManualMapping.some((u) => u.entry.fileName === 'run_11.png'));
  assert.ok(batch.needsManualMapping.filter((u) => u.suggestedSlotIndex === 3).length === 2);
});

test('PhotoRoom ZIP helper packages PNGs, extracts valid PNGs cleanly, skips macOS metadata, and rejects JPGs inside ZIP', async () => {
  const pngSig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const jpgSig = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

  const zipBlob = await buildFramesZipBlobFromEntries([
    { fileName: 'run_01-photoroom.png', data: pngSig },
    { fileName: 'run_02-photoroom.png', data: pngSig },
    { fileName: 'bad_frame.jpg', data: jpgSig },
    { fileName: 'sneaky_jpg.png', data: jpgSig },
  ]);

  // Verify ZIP includes __MACOSX skip logic cleanly via JSZip
  const jszip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
  jszip.file('__MACOSX/._run_01.png', pngSig);
  const augmentedZipBuf = await jszip.generateAsync({ type: 'arraybuffer' });
  const zipFile = new File([augmentedZipBuf], 'photoroom_results.zip', { type: 'application/zip' });

  const extracted = await extractPngFilesFromZip(zipFile);
  assert.deepEqual(
    extracted.pngFiles.map((f) => f.name),
    ['run_01-photoroom.png', 'run_02-photoroom.png'],
  );
  assert.equal(extracted.rejectedFiles.length, 2);
  assert.ok(extracted.rejectedFiles.every((r) => r.reason === JPG_REJECT_ERROR));
});

test('PhotoRoom state persistence: normalization, ZIP export/import roundtrip, and standalone HTML embeds only processed PNGs', async () => {
  const env = installInMemoryIdbAndDom();
  try {
    const project = createNewProject('Милана', 'Соколова');
    env.seedBlob(project.projectId, 'run-orig-1', 'run_01.png', 'ORIG_RAW_FRAME_1');
    env.seedBlob(project.projectId, 'run-photoroom-1', 'run_01-photoroom.png', 'PHOTOROOM_TRANSPARENT_1');
    env.seedBlob(project.projectId, 'run-final-1', 'hero_run_1.png', 'PROCESSED_ENGINE_PNG_1');

    project.assets.push(
      {
        assetId: 'run-orig-1',
        fileName: 'run_01.png',
        mimeType: 'image/png',
        size: 16,
        width: 128,
        height: 128,
        hasAlpha: false,
        purpose: 'other',
        label: 'Исходный кадр run #1',
        createdAt: new Date().toISOString(),
      },
      {
        assetId: 'run-photoroom-1',
        fileName: 'run_01-photoroom.png',
        mimeType: 'image/png',
        size: 23,
        width: 128,
        height: 128,
        hasAlpha: true,
        purpose: 'other',
        label: 'PhotoRoom run #1',
        createdAt: new Date().toISOString(),
      },
      {
        assetId: 'run-final-1',
        fileName: 'hero_run_1.png',
        mimeType: 'image/png',
        size: 22,
        width: 128,
        height: 128,
        hasAlpha: true,
        purpose: 'character',
        label: 'Бег (Run) · Кадр 1',
        createdAt: new Date().toISOString(),
      },
    );

    const allChecklistIds = PHOTOROOM_QUALITY_CHECKLIST.map((item) => item.id);
    project.runnerGame.character.lesson2Stage = 'run-photoroom';
    project.runnerGame.character.runFrames = ['blob:run-final-1'];
    project.runnerGame.character.motionVideoMeta = {
      run: {
        source: 'video',
        fps: 10,
        updatedAt: new Date().toISOString(),
        bgRemovalMethod: 'photoroom',
        photoroomChecklistIds: allChecklistIds,
        photoroomChecklistConfirmed: true,
        frameAssetIds: ['run-final-1'],
        frameMaskRecords: [
          {
            slotIndex: 0,
            width: 128,
            height: 128,
            originalAssetId: 'run-orig-1',
            processedAssetId: 'run-photoroom-1',
            processedFileName: 'run_01-photoroom.png',
            bgRemovalSource: 'photoroom',
            transparentCheckPassed: true,
            hasManualEdits: false,
            status: 'processed',
          },
        ],
      },
    };

    const normalized = normalizeLoadedProject(project);
    assert.equal(normalized.runnerGame.character.lesson2Stage, 'run-photoroom');
    assert.equal(normalized.runnerGame.character.motionVideoMeta?.run?.bgRemovalMethod, 'photoroom');
    assert.equal(
      normalized.runnerGame.character.motionVideoMeta?.run?.photoroomChecklistConfirmed,
      true,
    );
    assert.deepEqual(
      normalized.runnerGame.character.motionVideoMeta?.run?.photoroomChecklistIds,
      allChecklistIds,
    );
    assert.equal(
      normalized.runnerGame.character.motionVideoMeta?.run?.frameMaskRecords?.[0]?.processedAssetId,
      'run-photoroom-1',
    );
    assert.equal(
      normalized.runnerGame.character.motionVideoMeta?.run?.frameMaskRecords?.[0]?.bgRemovalSource,
      'photoroom',
    );

    // ZIP roundtrip preserves untouched original, PhotoRoom PNG, and checklist state
    const { blob } = await buildProjectZipBlob(normalized);
    const parsedZip = await inspectProjectZip(
      new File([await blob.arrayBuffer()], 'photoroom-project.zip', { type: 'application/zip' }),
    );
    const importedRunMeta = parsedZip.project.runnerGame.character.motionVideoMeta?.run;
    assert.equal(importedRunMeta?.bgRemovalMethod, 'photoroom');
    assert.equal(importedRunMeta?.photoroomChecklistConfirmed, true);
    assert.equal(importedRunMeta?.frameMaskRecords?.[0]?.originalAssetId, 'run-orig-1');
    assert.equal(importedRunMeta?.frameMaskRecords?.[0]?.processedAssetId, 'run-photoroom-1');

    // Standalone HTML embeds ONLY processed PNG (run-final-1), never raw original (run-orig-1)
    const htmlRes = await buildStandaloneGameHtml(normalized);
    assert.ok(htmlRes.html.includes('"blob:run-final-1":"data:image/png;base64,'));
    assert.equal(htmlRes.html.includes('"blob:run-orig-1"'), false);
  } finally {
    env.restore();
  }
});
