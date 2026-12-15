import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { FLOW_MUSIC_DOWNLOAD_SCREENSHOT, FLOW_MUSIC_GUIDE_STEPS } from '../src/data/flowMusicGuide.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import { createMemoryStoreSnapshotForTests, setMemoryStoreForTests } from '../src/storage/indexeddb.ts';
import { createNewProject, ensureLesson3Level2FromLevel1 } from '../src/storage/projectFactory.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function installCanvasDocStub(): () => void {
  const g = globalThis as Record<string, unknown>;
  const prevDoc = g.document;
  g.document = {
    createElement: () => ({
      width: 64,
      height: 64,
      toDataURL: () => 'data:image/png;base64,AA==',
      getContext: () => ({
        save: () => {},
        restore: () => {},
        clearRect: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        fillText: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        arc: () => {},
        ellipse: () => {},
        fill: () => {},
        stroke: () => {},
        translate: () => {},
        scale: () => {},
        rotate: () => {},
        clip: () => {},
        rect: () => {},
        drawImage: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        measureText: (txt: string) => ({ width: (txt || '').length * 8 }),
      }),
    }),
  };
  return () => {
    g.document = prevDoc;
  };
}

test('Step 7 Sound Design: 3 music role buttons, Flow MP3 screenshot guide, and live attack preview synced with Step 2', () => {
  const soundSrc = readProjectFile('src/components/mission-runner/steps/Lesson3SoundStep.tsx');

  // 3 visual buttons instead of old "Для какого экрана" <select>
  assert.ok(soundSrc.includes('data-testid="music-role-buttons"'));
  assert.ok(soundSrc.includes('music-role-btn-'));
  assert.equal(soundSrc.includes('Для какого экрана'), false);

  // Flow Music MP3 screenshot & instructions embedded
  assert.ok(soundSrc.includes('FLOW_MUSIC_DOWNLOAD_SCREENSHOT'));
  assert.ok(soundSrc.includes('data-testid="flow-music-download-screenshot"'));
  assert.ok(soundSrc.includes('(•••) → Download → MP3'));
  assert.ok(
    FLOW_MUSIC_GUIDE_STEPS.some(
      (s) => s.description.includes('Download') && s.description.includes('MP3'),
    ),
  );
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public', FLOW_MUSIC_DOWNLOAD_SCREENSHOT)));

  // Old static damage image removed; live animated attack preview + Step 2 sync added
  assert.equal(soundSrc.includes('attackSparkImg'), false);
  assert.ok(soundSrc.includes('data-testid="lesson3-attack-live-preview"'));
  assert.ok(soundSrc.includes('data-testid="attack-live-preview-btn"'));
  assert.ok(soundSrc.includes('data-testid="step2-attack-sync-badge"'));
  assert.ok(soundSrc.includes('heroUsesRanged'));
});

test('Step 8 & TilemapEditor: no inline editor preview, no Library button, and header level switcher added', () => {
  const step8Src = readProjectFile('src/components/mission-runner/steps/Lesson3Level2Step.tsx');
  const editorSrc = readProjectFile('src/components/game-builder/TilemapEditor.tsx');
  const studioSrc = readProjectFile('src/components/game-builder/UnifiedStudioView.tsx');

  // Step 8 keeps only the primary launch button and mounts TilemapEditor only when editorOpen is true
  assert.ok(step8Src.includes('data-testid="start-level2-building-btn"'));
  assert.ok(step8Src.includes('{editorOpen && ('));
  assert.equal(step8Src.includes('save-level2-inline-btn'), false);
  assert.equal(step8Src.includes('UnifiedAssetLibraryModal'), false);

  // TilemapEditor removes Library buttons and adds header level switcher + state reset on levelIndex change
  assert.equal(editorSrc.includes('palette-open-library-btn'), false);
  assert.equal(editorSrc.includes('Библиотека ассетов'), false);
  assert.ok(editorSrc.includes('data-testid="editor-level-switcher"'));
  assert.ok(editorSrc.includes('editor-level-switch-'));
  assert.ok(editorSrc.includes('setUndoStack([]);'));

  // UnifiedStudioView wires onSelectLevelIndex
  assert.ok(studioSrc.includes('onSelectLevelIndex={onActiveLevelChange}'));
});

test('Playtest & Standalone HTML Export: Level Select menu appears when levels.length > 1 and starts chosen level', async () => {
  const playStageSrc = readProjectFile('src/components/game-builder/PlayPreviewStage.tsx');
  const overlaySrc = readProjectFile('src/components/game-builder/GameUiStageOverlay.tsx');

  assert.ok(playStageSrc.includes('data-testid="menu-level-select-btn"'));
  assert.ok(playStageSrc.includes('data-testid="stage-level-select-btn"'));
  assert.ok(playStageSrc.includes('data-testid="playtest-level-select-btn"'));
  assert.ok(playStageSrc.includes('data-testid="level-select-modal"'));
  assert.ok(overlaySrc.includes('data-testid="overlay-level-select-btn"'));

  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
    // Single-level export hides Level Select button on menu
    const singleProj = createNewProject('Алиса', 'Один уровень');
    singleProj.runnerGame.levels = [singleProj.runnerGame.levels[0]];
    const singleExport = await buildStandaloneGameHtml(singleProj);
    assert.equal(singleExport.html.includes('id="menuLevelSelectBtn"'), false);
    assert.ok(singleExport.html.includes('var HAS_MULTIPLE_LEVELS = false;'));

    // Multi-level export includes Level Select button, modal, and level names
    const multiProj = createNewProject('Алиса', 'Два уровня');
    multiProj.runnerGame.levels = ensureLesson3Level2FromLevel1(multiProj.runnerGame);
    multiProj.runnerGame.levels[0].name = 'Лесная тропа';
    multiProj.runnerGame.levels[1].name = 'Тайная пещера';
    const multiExport = await buildStandaloneGameHtml(multiProj);
    assert.ok(multiExport.html.includes('id="menuLevelSelectBtn"'));
    assert.ok(multiExport.html.includes('Выбор уровня (2)'));
    assert.ok(multiExport.html.includes('id="levelSelectModal"'));
    assert.ok(multiExport.html.includes('var HAS_MULTIPLE_LEVELS = true;'));
    assert.ok(multiExport.html.includes('openLevelSelectModal'));
    assert.ok(multiExport.html.includes('selectedStartLevelIdx'));
    assert.ok(multiExport.html.includes('Лесная тропа'));
    assert.ok(multiExport.html.includes('Тайная пещера'));
  } finally {
    restoreDoc();
  }
});
