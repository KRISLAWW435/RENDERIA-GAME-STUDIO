import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRunnerEngineInstance } from '../src/engine/gameRuntime';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport';
import {
  buildDefaultPlatformerTilemap,
  createDefaultRunnerGame,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';
import type { GameUiThemeId, Project } from '../src/types/project';
import {
  GAME_UI_THEMES,
  applyThemePresetPreservingSettings,
  buildGameUiCss,
  createDefaultGameUiConfig,
  getGameUiSvgIconSpec,
  normalizeGameUiConfig,
  resetThemeToDefaults,
  resolveGameUiTokens,
  svgSpecToHtml,
} from '../src/utils/gameUiThemes';

function makeMockCanvas(width = 960, height = 540) {
  const ctx: Record<string, unknown> = {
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
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
  };
  return {
    width,
    height,
    getContext: () => ctx,
    toDataURL: () => 'data:image/png;base64,iVBORw0KGgo=',
    addEventListener: () => {},
    removeEventListener: () => {},
    focus: () => {},
  } as unknown as HTMLCanvasElement;
}

test('Game UI Library provides 6 distinct themes with bespoke SVG icons and CSS', () => {
  assert.equal(GAME_UI_THEMES.length >= 6, true);
  const expectedIds: GameUiThemeId[] = [
    'adventure',
    'fantasy',
    'pixel',
    'cyber',
    'cute',
    'minimal',
  ];
  for (const id of expectedIds) {
    assert.ok(GAME_UI_THEMES.some((t) => t.id === id), `Missing theme ${id}`);
    const cfg = createDefaultGameUiConfig(id);
    const tokens = resolveGameUiTokens(cfg);
    const css = buildGameUiCss(cfg);
    assert.ok(css.includes('.rgs-hud-wrap'));
    assert.ok(css.includes('@keyframes rgsCoinSpin'));
    assert.ok(css.includes('@keyframes rgsHeartLose'));
    assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));

    const coinSvg = svgSpecToHtml(getGameUiSvgIconSpec(id, 'coin', tokens));
    const heartSvg = svgSpecToHtml(getGameUiSvgIconSpec(id, 'heart-full', tokens));
    const victorySvg = svgSpecToHtml(getGameUiSvgIconSpec(id, 'victory', tokens));
    assert.ok(coinSvg.startsWith('<svg '));
    assert.ok(heartSvg.startsWith('<svg '));
    assert.ok(victorySvg.startsWith('<svg '));
  }

  // Distinct visual geometry between pixel, cyber, cute, adventure
  const pixelTokens = resolveGameUiTokens(createDefaultGameUiConfig('pixel'));
  const cuteTokens = resolveGameUiTokens(createDefaultGameUiConfig('cute'));
  const cyberTokens = resolveGameUiTokens(createDefaultGameUiConfig('cyber'));
  assert.equal(pixelTokens.radiusPx, '0px');
  assert.equal(cuteTokens.radiusPx, '999px');
  assert.notEqual(cyberTokens.clipPathCss, 'none');

  const cyberCss = buildGameUiCss({ ...createDefaultGameUiConfig('cyber'), hudScale: 1.25 });
  assert.ok(cyberCss.includes('width: calc(100% / var(--rgs-hud-scale))'));
  assert.ok(cyberCss.includes('drop-shadow('));
  assert.ok(cyberCss.includes('max-height: 100%'));
});

test('Theme switching preserves user HUD layout, visibility toggles, and resets cleanly on demand', () => {
  const initial = createDefaultGameUiConfig('adventure');
  const customized = {
    ...initial,
    hudLayout: 'top-bar' as const,
    healthMode: 'bar' as const,
    hudScale: 1.15,
    visibility: {
      ...initial.visibility,
      showTimer: false,
      showScore: false,
    },
  };

  const switched = applyThemePresetPreservingSettings(customized, 'cyber');
  assert.equal(switched.themeId, 'cyber');
  assert.equal(switched.hudLayout, 'top-bar');
  assert.equal(switched.healthMode, 'bar');
  assert.equal(switched.hudScale, 1.15);
  assert.equal(switched.visibility.showTimer, false);
  assert.equal(switched.visibility.showScore, false);

  const reset = resetThemeToDefaults('cyber');
  assert.equal(reset.themeId, 'cyber');
  assert.equal(reset.hudLayout, 'corners');
  assert.equal(reset.healthMode, 'hearts');
  assert.equal(reset.visibility.showTimer, true);
  assert.equal(reset.visibility.showScore, true);
});

test('Old saved projects without uiConfig normalize safely with backward-compatible defaults', () => {
  const proj = createNewProject('Алиса', 'Тестова');
  const legacyRaw = JSON.parse(JSON.stringify(proj)) as Project;
  delete legacyRaw.runnerGame.uiConfig;

  const normalized = normalizeLoadedProject(legacyRaw);
  assert.ok(normalized.runnerGame.uiConfig);
  const cfg = normalizeGameUiConfig(normalized.runnerGame.uiConfig);
  assert.ok(['adventure', 'fantasy', 'pixel', 'cyber', 'cute', 'minimal'].includes(cfg.themeId));
  assert.equal(cfg.visibility.showCoins, true);
  assert.equal(cfg.visibility.showPauseButton, true);

  const freshDefault = createDefaultRunnerGame('cyber', 'Неоновый забег');
  assert.equal(freshDefault.uiConfig?.themeId, 'cyber');
});

test('Runtime tracks coinsCount separately and restartCurrentLevel preserves active level index', () => {
  const prevWin = (globalThis as Record<string, unknown>).window;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancelRaf = globalThis.cancelAnimationFrame;

  const fakeWin = {
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  (globalThis as Record<string, unknown>).window = fakeWin;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  try {
    const runnerCfg = createDefaultRunnerGame('forest', 'Тест монет');
    const tm = buildDefaultPlatformerTilemap('forest', 'easy', {
      collectibleRef: 'preset:col:desert-coin',
    });
    // Place coin right on player spawn col=2, row=9 so player picks it up cleanly or verify state API
    tm.cells.push({
      col: 2,
      row: 9,
      ref: 'preset:col:desert-coin',
      category: 'object',
      kind: 'collectible',
    });
    runnerCfg.levels[0] = {
      ...runnerCfg.levels[0],
      gameplayMode: 'platformer',
      tilemap: tm,
    };
    runnerCfg.levels[1] = {
      ...runnerCfg.levels[1],
      gameplayMode: 'platformer',
      tilemap: buildDefaultPlatformerTilemap('forest', 'medium'),
    };

    let latestSnap: Record<string, unknown> = {};
    const engine = createRunnerEngineInstance({
      canvas: makeMockCanvas(),
      config: runnerCfg,
      assetUrls: {},
      customAudioData: {},
      initialState: 'playing',
      initialLevelIndex: 1,
      useExternalThemedHud: true,
      onStateChange: (snap) => {
        latestSnap = snap as unknown as Record<string, unknown>;
      },
    });

    assert.equal(latestSnap.levelIndex, 1);
    assert.equal(latestSnap.coinsCount, 0);
    engine.togglePause();
    assert.equal(latestSnap.mode, 'paused');
    engine.restartCurrentLevel?.();
    assert.equal(latestSnap.mode, 'playing');
    assert.equal(latestSnap.levelIndex, 1);

    engine.destroy();
  } finally {
    (globalThis as Record<string, unknown>).window = prevWin;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancelRaf;
  }
});

test('HTML export embeds active UI theme, HUD elements, and Pause/Victory/Defeat buttons', async () => {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).document = {
    createElement: () => makeMockCanvas(64, 64),
  };
  try {
    const proj = createNewProject('Максим', 'Смирнов');
    proj.runnerGame = createDefaultRunnerGame('cyber', 'Кибер Раннер');
    proj.runnerGame.uiConfig = createDefaultGameUiConfig('fantasy');
    proj.runnerGame.uiConfig.hudLayout = 'top-bar';

    const exported = await buildStandaloneGameHtml(proj);
    assert.ok(exported.html.includes('data-ui-theme="fantasy"'));
    assert.ok(exported.html.includes('data-layout="top-bar"'));
    assert.ok(exported.html.includes('rgs-coin-spin'));
    assert.ok(exported.html.includes('useExternalThemedHud: true'));
    assert.ok(exported.html.includes('Начать уровень заново'));
    assert.ok(exported.html.includes('Следующий уровень'));
    assert.ok(exported.html.includes('Пройти заново'));
    assert.ok(exported.html.includes('Вернуться в меню'));
  } finally {
    (globalThis as Record<string, unknown>).document = prevDoc;
  }
});

test('Studio, Builder, TilemapEditor, and MissionRunner expose Интерфейс игры', () => {
  const studioSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/UnifiedStudioView.tsx'),
    'utf8',
  );
  const builderSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/GameBuilderView.tsx'),
    'utf8',
  );
  const editorSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/TilemapEditor.tsx'),
    'utf8',
  );
  const missionSrc = fs.readFileSync(
    path.resolve('src/components/mission-runner/MissionRunner.tsx'),
    'utf8',
  );
  assert.ok(studioSrc.includes("id: 'ui-theme', label: '5. Интерфейс игры'"));
  assert.ok(studioSrc.includes('<GameUiStudioPanel'));
  assert.ok(builderSrc.includes("id: 'ui-theme', label: 'Интерфейс игры'"));
  assert.ok(builderSrc.includes('data-testid="builder-tab-ui-theme"'));
  assert.ok(builderSrc.includes('<GameUiStudioPanel'));
  const settingsSidebarSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/EditorSettingsSidebar.tsx'),
    'utf8',
  );
  assert.ok(editorSrc.includes('EditorSettingsSidebar'));
  assert.ok(settingsSidebarSrc.includes('data-testid="editor-ui-theme-btn"'));
  assert.ok(editorSrc.includes('uiThemeModalOpen'));
  assert.ok(missionSrc.includes("id: 'ui-theme'"));
  assert.ok(missionSrc.includes('<GameUiStudioPanel'));
});
