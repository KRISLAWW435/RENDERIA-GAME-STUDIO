import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  createMemoryStoreSnapshotForTests,
  getAssetBlob,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import { createNewProject, ensureLesson3CampaignLevels } from '../src/storage/projectFactory.ts';
import {
  inferPanoramaAspectFromDimensions,
  uploadAndAssignLevelBackground,
} from '../src/utils/levelBackgroundUpload.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function installBrowserImageStubs(width: number, height: number): () => void {
  const g = globalThis as Record<string, unknown>;
  const prevDoc = g.document;
  const prevFileReader = g.FileReader;
  const prevImage = g.Image;
  const prevLocalStorage = g.localStorage;

  const memoryLs = new Map<string, string>();
  g.localStorage = {
    getItem: (k: string) => memoryLs.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memoryLs.set(k, v);
    },
    removeItem: (k: string) => {
      memoryLs.delete(k);
    },
  };

  class MockFileReader {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    error: Error | null = null;
    readAsDataURL() {
      this.result = 'data:image/png;base64,AA==';
      setTimeout(() => this.onload?.(), 0);
    }
  }

  class MockImage {
    naturalWidth = width;
    naturalHeight = height;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_val: string) {
      setTimeout(() => this.onload?.(), 0);
    }
  }

  g.FileReader = MockFileReader;
  g.Image = MockImage;
  g.document = {
    createElement: () => ({
      width: 64,
      height: 64,
      getContext: () => ({
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
        clearRect: () => {},
        drawImage: () => {},
        getImageData: (_x: number, _y: number, sw: number, sh: number) => ({
          data: new Uint8ClampedArray(sw * sh * 4).fill(255),
        }),
      }),
    }),
  };

  return () => {
    g.document = prevDoc;
    g.FileReader = prevFileReader;
    g.Image = prevImage;
    g.localStorage = prevLocalStorage;
  };
}

test('inferPanoramaAspectFromDimensions classifies standard vs panoramic aspect ratios', () => {
  assert.equal(inferPanoramaAspectFromDimensions(1280, 720), undefined);
  assert.equal(inferPanoramaAspectFromDimensions(0, 720), undefined);
  assert.equal(inferPanoramaAspectFromDimensions(1400, 600), '21:9');
  assert.equal(inferPanoramaAspectFromDimensions(2160, 540), '4:1');
  assert.equal(inferPanoramaAspectFromDimensions(3840, 540), '8:1');
});

test('uploadAndAssignLevelBackground validates input and assigns Level 3 background without overwriting Levels 1-2', async () => {
  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());

  let project = createNewProject('Тест', 'Босс-арена');
  project.runnerGame.levels = ensureLesson3CampaignLevels(project.runnerGame);
  const lvl1BgBefore = project.runnerGame.levels[0].backgroundRef;
  const lvl2BgBefore = project.runnerGame.levels[1].backgroundRef;

  const badTypeFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
  const badRes = await uploadAndAssignLevelBackground({
    project,
    levelIndex: 2,
    file: badTypeFile,
    onUpdateProject: (updater) => {
      project = updater(project);
    },
  });
  assert.equal(badRes.ok, false);
  assert.ok(badRes.error?.includes('PNG'));

  const emptyFile = new File([], 'empty.png', { type: 'image/png' });
  const emptyRes = await uploadAndAssignLevelBackground({
    project,
    levelIndex: 2,
    file: emptyFile,
    onUpdateProject: (updater) => {
      project = updater(project);
    },
  });
  assert.equal(emptyRes.ok, false);
  assert.ok(emptyRes.error?.includes('пустой'));

  const restoreBrowser = installBrowserImageStubs(2160, 540);
  try {
    const validPng = new File([new Uint8Array([137, 80, 78, 71])], 'boss_cave.png', {
      type: 'image/png',
    });
    const okRes = await uploadAndAssignLevelBackground({
      project,
      levelIndex: 2,
      file: validPng,
      onUpdateProject: (updater) => {
        project = updater(project);
      },
    });

    assert.equal(okRes.ok, true);
    assert.equal(okRes.isPanorama, true);
    assert.ok(okRes.ref?.startsWith('blob:bg-'));

    const lvl3 = project.runnerGame.levels[2];
    assert.equal(lvl3.backgroundRef, okRes.ref);
    assert.equal(lvl3.backgroundScrollMode, 'panorama');
    assert.equal(lvl3.panoramicAspectPreset, '4:1');
    assert.equal(project.runnerGame.levels[0].backgroundRef, lvl1BgBefore);
    assert.equal(project.runnerGame.levels[1].backgroundRef, lvl2BgBefore);

    const addedAssetId = okRes.ref!.slice(5);
    assert.equal(project.assets[0]?.assetId, addedAssetId);
    assert.equal(project.assets[0]?.purpose, 'background');
    const savedBlob = await getAssetBlob(project.projectId, addedAssetId);
    assert.ok(savedBlob);
  } finally {
    restoreBrowser();
  }
});

test('Level 3 background editor UI & Step 8 boss card contracts', () => {
  const editorSrc = readProjectFile('src/components/game-builder/TilemapEditor.tsx');
  const step8Src = readProjectFile('src/components/mission-runner/steps/Lesson3Level2Step.tsx');

  const settingsSrc = readProjectFile('src/components/game-builder/EditorSettingsSidebar.tsx');
  // TilemapEditor + EditorSettingsSidebar have background tab, upload button, hidden input, and preserve removed library strings
  assert.ok(settingsSrc.includes('data-testid="editor-tab-background"'));
  assert.ok(settingsSrc.includes('data-testid="editor-background-panel"'));
  assert.ok(settingsSrc.includes('data-testid="editor-bg-upload-btn"'));
  assert.ok(editorSrc.includes('data-testid="editor-bg-upload-input"'));
  assert.ok(editorSrc.includes('bgUploadInputRef'));
  assert.ok(editorSrc.includes('uploadAndAssignLevelBackground'));
  assert.equal(editorSrc.includes('palette-open-library-btn'), false);
  assert.equal(editorSrc.includes('Библиотека ассетов'), false);

  // Step 8 renders Level 3 card after adding Level 3, lets user upload BG & open Level 3 in editor
  assert.ok(step8Src.includes('data-testid="lesson3-boss-level3-panel"'));
  assert.ok(step8Src.includes('data-testid="open-level3-editor-btn"'));
  assert.ok(step8Src.includes('data-testid="level3-upload-bg-btn"'));
  assert.ok(step8Src.includes('data-testid="level3-bg-upload-input"'));
  assert.ok(step8Src.includes('setEditingLevelIdx(2)'));
  assert.ok(step8Src.includes('setEditingLevelIdx(1)'));
  assert.equal(step8Src.includes('UnifiedAssetLibraryModal'), false);
});
