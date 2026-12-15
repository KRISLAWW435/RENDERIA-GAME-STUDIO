import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BACKGROUND_PRESETS,
  OBJECT_PRESETS,
  OBJECT_SPRITE_LOOKUP,
} from '../src/assets/starterLibrary.ts';
import { SPRITE_SPECS } from '../src/utils/spriteAssets.ts';
import { MISSION_03_V3 } from '../src/data/missionsV3.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  createMemoryStoreSnapshotForTests,
  getAssetBlob,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import {
  attachLibraryEntryToProject,
  deleteCustomLibraryAsset,
  listUnifiedLibraryEntries,
  profileAssetToLibraryEntry,
  saveCustomAssetToLibrary,
} from '../src/storage/profileAssetLibrary.ts';
import { createNewProject } from '../src/storage/projectFactory.ts';
import type { TilemapCell } from '../src/types/project.ts';
import {
  BONUS_APPEARANCE_OPTIONS,
  SUPPORTED_BONUS_EFFECTS,
  buildLesson3BonusPrompt,
  getBonusEffectSummarySentence,
  getRecommendedBonusAppearances,
} from '../src/utils/lesson3Prompts.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';

function createBonusRuntimeHarness() {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const sfxEvents: string[] = [];

  const makeCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    lineCap: 'butt',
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
    drawImage() {},
    fillText() {},
    setLineDash() {},
    measureText: (t: string) => ({ width: String(t || '').length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (_x: number, _y: number, w: number, h: number) => {
      const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      return { data };
    },
  });

  const mockCanvas = {
    width: 960,
    height: 540,
    getContext: () => makeCtx(),
    addEventListener() {},
    removeEventListener() {},
  };

  let rafCb: ((t: number) => void) | null = null;
  let nowMs = 0;

  class MockImage {
    complete = true;
    naturalWidth = 100;
    naturalHeight = 140;
    width = 100;
    height = 140;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private _src = '';
    get src() {
      return this._src;
    }
    set src(value: string) {
      this._src = value;
      queueMicrotask(() => {
        if (this.onload) this.onload();
      });
    }
  }

  const mockWindow: Record<string, unknown> = {
    Image: MockImage,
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

  const g = globalThis as Record<string, unknown>;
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
      getContext: () => makeCtx(),
      toDataURL: () => 'data:image/png;base64,',
    }),
  };
  g.Image = MockImage;
  g.performance = mockWindow.performance;
  g.requestAnimationFrame = mockWindow.requestAnimationFrame;
  g.cancelAnimationFrame = mockWindow.cancelAnimationFrame;

  const runnerFn = new Function(
    'window',
    `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`,
  );
  const engineNs = runnerFn(mockWindow) as {
    createRunnerEngine: (opts: Record<string, unknown>) => {
      startGame: (lvlIdx?: number) => void;
      setControl?: (dir: 'left' | 'right', active: boolean) => void;
      getState: () => {
        mode: string;
        lives: number;
        maxLives: number;
        score: number;
        collectedCount: number;
        energyBoostTimer: number;
        keysCollectedCount: number;
        keysRequiredCount: number;
        portalHintText: string;
        particles: Array<{ kind?: string; color?: string }>;
        popups: Array<{ text?: string }>;
      };
      destroy: () => void;
    };
  };

  return {
    engineNs,
    mockCanvas,
    sfxEvents,
    stepFrames(count: number, dtMs = 16.6667) {
      for (let i = 0; i < count; i++) {
        nowMs += dtMs;
        if (rafCb) {
          const cb = rafCb;
          rafCb = null;
          cb(nowMs);
        }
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

function makeTestBonusProject(opts: {
  effect: 'points' | 'life' | 'energy' | 'unlock_door' | 'bonus';
  points?: 1 | 5 | 10;
  startLives?: number;
  lives?: number;
  collectibleCols?: number[];
}) {
  const proj = createNewProject('Тест', 'Бонус');
  const cols = 16;
  const rows = 12;
  const bonusRef = 'blob:l3-bonus-test';
  const cells: TilemapCell[] = [];
  for (let c = 0; c < cols; c++) {
    cells.push({ col: c, row: 10, ref: 'preset:tile:grass', category: 'surface', kind: 'solid' });
    cells.push({ col: c, row: 11, ref: 'preset:tile:dirt', category: 'surface', kind: 'solid' });
  }
  for (const col of opts.collectibleCols || [4]) {
    cells.push({
      col,
      row: 9,
      ref: bonusRef,
      category: 'object',
      kind: 'collectible',
    });
  }

  proj.runnerGame.gameplayMode = 'platformer';
  proj.runnerGame.lives = opts.lives ?? 3;
  proj.runnerGame.startLives = opts.startLives;
  if (proj.runnerGame.character.gameplay) {
    proj.runnerGame.character.gameplay.maxHp = opts.lives ?? 3;
  }
  proj.runnerGame.objectSettings = {
    ...(proj.runnerGame.objectSettings || {}),
    [bonusRef]: {
      title: 'Тестовый бонус',
      effect: opts.effect,
      points: opts.points ?? 5,
      energyDurationSec: 6,
    },
  };
  proj.runnerGame.levels = [
    {
      ...proj.runnerGame.levels[0],
      gameplayMode: 'platformer',
      collectibleRefs: [bonusRef],
      collectibleEffect: opts.effect,
      collectiblePoints: opts.points ?? 5,
      primaryGoal: {
        type: 'portal',
        label: opts.effect === 'unlock_door' ? 'Найти ключ' : 'Дойти до портала',
        reachPortal: true,
        collectKey: opts.effect === 'unlock_door',
      },
      tilemap: {
        cols,
        rows,
        tileSize: 45,
        cells,
        decorCells: [],
        spawn: { col: 1, row: 9 },
        portal: { col: 12, row: 9 },
      },
    },
  ];
  return { proj, bonusRef };
}

test('Lesson 3 Step 4: mission copy, non-duplicated cards, world recommendations, and clean 1:1 prompt without grass leakage', () => {
  const step4 = MISSION_03_V3.steps.find((s) => s.id === 'm3-s3-bonus');
  assert.ok(step4);
  assert.equal(step4.title, 'Создай свой игровой бонус!');
  assert.ok(step4.goalSummary.includes('Придумай награду'));

  // Strict 5 supported effects and zero duplicate life/medkit cards
  assert.deepEqual(
    SUPPORTED_BONUS_EFFECTS.map((e) => e.id),
    ['points', 'life', 'energy', 'unlock_door', 'bonus'],
  );
  assert.equal(
    BONUS_APPEARANCE_OPTIONS.filter((o) => o.id === 'heart').length,
    1,
  );

  // Summary sentences
  assert.equal(
    getBonusEffectSummarySentence('points', 1),
    'Твой бонус будет давать игроку +1 очко.',
  );
  assert.equal(
    getBonusEffectSummarySentence('points', 5),
    'Твой бонус будет давать игроку +5 очков.',
  );
  assert.equal(
    getBonusEffectSummarySentence('points', 10),
    'Твой бонус будет давать игроку +10 очков.',
  );
  assert.ok(getBonusEffectSummarySentence('energy').includes('6 секунд'));
  assert.ok(getBonusEffectSummarySentence('unlock_door').includes('портал'));

  // World recommendations adapt by world
  const spaceRec = getRecommendedBonusAppearances('Космическая станция', 'space');
  assert.ok(spaceRec.appearanceIds.includes('crystal'));
  assert.ok(spaceRec.appearanceIds.includes('star'));

  const forestRec = getRecommendedBonusAppearances('Волшебный лес', 'forest');
  assert.ok(forestRec.appearanceIds.includes('berry'));

  // Prompt sanitizes cross-step leaked directionId='grass' and never mentions grass
  const prompt = buildLesson3BonusPrompt({
    directionId: 'grass',
    effectId: 'energy',
    bonusTitle: 'Космический орб',
    customIdea: 'внутри искрится молния',
    brief: {
      world: 'Космическая станция',
      visualStyle: '2D-мультфильм',
      moodPalette: 'бирюзовый и золотой',
    },
    themeId: 'space',
  });
  assert.ok(!prompt.toLowerCase().includes('grass'));
  assert.ok(!prompt.toLowerCase().includes('трава'));
  assert.ok(prompt.includes('1:1'));
  assert.ok(prompt.includes('75–85%'));
  assert.ok(prompt.includes('#FFFFFF'));
  assert.ok(prompt.includes('Космическая станция'));
  assert.ok(prompt.includes('бирюзовый и золотой'));
  assert.ok(prompt.includes('внутри искрится молния'));
});

test('Lesson 3 Step 4 Engine (1/5): points = +10 adds exact points and fires collect SFX', () => {
  const h = createBonusRuntimeHarness();
  try {
    const { proj } = makeTestBonusProject({ effect: 'points', points: 10, collectibleCols: [4] });
    const engine = h.engineNs.createRunnerEngine({
      canvas: h.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      customAudioData: {},
      initialState: 'playing',
      onStateChange() {},
      onSfx: (e: string) => h.sfxEvents.push(e),
    });
    engine.startGame(0);
    engine.setControl?.('right', true);
    h.stepFrames(55);
    const st = engine.getState();
    assert.equal(st.collectedCount, 1);
    assert.equal(st.score, 10);
    assert.ok(h.sfxEvents.includes('collect'));
    engine.destroy();
  } finally {
    h.restore();
  }
});

test('Lesson 3 Step 4 Engine (2/5): life restores +1 from 2/3 to 3/3 and caps strictly at maxLives', () => {
  const h = createBonusRuntimeHarness();
  try {
    const { proj } = makeTestBonusProject({
      effect: 'life',
      points: 5,
      lives: 3,
      startLives: 2,
      collectibleCols: [3, 5],
    });
    const seenParticleKinds = new Set<string>();
    const engine = h.engineNs.createRunnerEngine({
      canvas: h.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      customAudioData: {},
      initialState: 'playing',
      onStateChange(st: { particles?: Array<{ kind?: string }> }) {
        for (const p of st?.particles || []) {
          if (p.kind) seenParticleKinds.add(p.kind);
        }
      },
      onSfx: (e: string) => h.sfxEvents.push(e),
    });
    engine.startGame(0);
    assert.equal(engine.getState().lives, 2);
    assert.equal(engine.getState().maxLives, 3);
    engine.setControl?.('right', true);
    for (let f = 0; f < 75; f++) {
      h.stepFrames(1);
      for (const p of engine.getState().particles) {
        if (p.kind) seenParticleKinds.add(p.kind);
      }
    }
    const st = engine.getState();
    assert.equal(st.collectedCount, 2);
    assert.equal(st.lives, 3, 'Lives must never exceed maxLives (3)');
    assert.ok(seenParticleKinds.has('heart') && seenParticleKinds.has('ring'));
    engine.destroy();
  } finally {
    h.restore();
  }
});

test('Lesson 3 Step 4 Engine (3/5): energy grants 6s speed boost with shockwave ring and spark particles', () => {
  const h = createBonusRuntimeHarness();
  try {
    const { proj } = makeTestBonusProject({ effect: 'energy', points: 5, collectibleCols: [4] });
    const seenParticleKinds = new Set<string>();
    const engine = h.engineNs.createRunnerEngine({
      canvas: h.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      customAudioData: {},
      initialState: 'playing',
      onStateChange() {},
    });
    engine.startGame(0);
    engine.setControl?.('right', true);
    for (let f = 0; f < 50; f++) {
      h.stepFrames(1);
      for (const p of engine.getState().particles) {
        if (p.kind) seenParticleKinds.add(p.kind);
      }
    }
    const st = engine.getState();
    assert.equal(st.collectedCount, 1);
    assert.ok(st.energyBoostTimer > 4.5 && st.energyBoostTimer <= 6.0);
    assert.ok(seenParticleKinds.has('ring') && seenParticleKinds.has('spark'));
    engine.destroy();
  } finally {
    h.restore();
  }
});

test('Lesson 3 Step 4 Engine (4/5): unlock_door key locks portal until collected and unlocks on pickup', () => {
  const h = createBonusRuntimeHarness();
  try {
    const { proj } = makeTestBonusProject({ effect: 'unlock_door', points: 10, collectibleCols: [4] });
    const engine = h.engineNs.createRunnerEngine({
      canvas: h.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      customAudioData: {},
      initialState: 'playing',
      onStateChange() {},
      onSfx: (e: string) => h.sfxEvents.push(e),
    });
    engine.startGame(0);
    assert.equal(engine.getState().keysRequiredCount, 1);
    assert.equal(engine.getState().keysCollectedCount, 0);
    engine.setControl?.('right', true);
    h.stepFrames(50);
    assert.equal(engine.getState().keysCollectedCount, 1);
    assert.ok(h.sfxEvents.includes('portal_open'));
    // Continue running to finish portal at col 12
    h.stepFrames(130);
    assert.equal(engine.getState().mode, 'victory');
    engine.destroy();
  } finally {
    h.restore();
  }
});

test('Lesson 3 Step 4 Engine (5/5): rare bonus grants 2x points and starburst FX, plus HTML export parity', async () => {
  const { proj } = makeTestBonusProject({ effect: 'bonus', points: 5, collectibleCols: [4] });
  const h = createBonusRuntimeHarness();
  try {
    const seenParticleKinds = new Set<string>();
    const engine = h.engineNs.createRunnerEngine({
      canvas: h.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      customAudioData: {},
      initialState: 'playing',
      onStateChange() {},
    });
    engine.startGame(0);
    engine.setControl?.('right', true);
    for (let f = 0; f < 50; f++) {
      h.stepFrames(1);
      for (const p of engine.getState().particles) {
        if (p.kind) seenParticleKinds.add(p.kind);
      }
    }
    const st = engine.getState();
    assert.equal(st.score, 10);
    assert.ok(seenParticleKinds.has('star') && seenParticleKinds.has('ring'));
    const exported = await buildStandaloneGameHtml(proj);
    assert.ok(exported.html.includes('spawnCollectiblePickupFx'));
    assert.ok(exported.html.includes('Math.min(state.maxLives || 3, state.lives + 1)'));
    engine.destroy();
  } finally {
    h.restore();
  }
});

test('Lesson 3 Step 4 Library: custom bonus safe delete preserves project snapshot and keeps standard list invariant', async () => {
  const prevStore = createMemoryStoreSnapshotForTests();
  try {
    setMemoryStoreForTests(null);
    const proj = createNewProject('Алиса', 'Тестова');
    const ownerProfileId = 'profile_test_bonus_1';
    proj.ownerProfileId = ownerProfileId;
    const saved = await saveCustomAssetToLibrary({
      ownerProfileId,
      category: 'bonuses',
      title: 'Неоновая звезда',
      tags: ['Звезда', 'Ускорение'],
      purpose: 'collectible',
      materialRole: 'collectible',
      blob: new Blob(['fake-png'], { type: 'image/png' }),
      fileName: 'neon-star.png',
      width: 256,
      height: 256,
      hasAlpha: true,
      source: 'lesson3-wizard',
      collectibleEffect: 'energy',
      collectiblePoints: 5,
    });

    const entry = profileAssetToLibraryEntry(saved);
    const attached = await attachLibraryEntryToProject({ project: proj, entry });
    assert.equal(attached.ref, `blob:proj_${saved.id}`);

    // Standard entries count invariant stays strictly BACKGROUND_PRESETS.length
    const beforeDelete = await listUnifiedLibraryEntries(ownerProfileId);
    const stdCount = beforeDelete.filter((e) => e.sourceKind === 'standard').length;
    assert.equal(stdCount, BACKGROUND_PRESETS.length);
    assert.ok(beforeDelete.some((e) => e.id === saved.id));

    // Deleting custom bonus removes it from profile library while project snapshot blob stays intact
    await deleteCustomLibraryAsset(ownerProfileId, saved.id);
    const afterDelete = await listUnifiedLibraryEntries(ownerProfileId);
    assert.equal(afterDelete.some((e) => e.id === saved.id), false);
    const preservedBlob = await getAssetBlob(proj.projectId, `proj_${saved.id}`);
    assert.ok(preservedBlob?.blob);

    // Step gating remains compatible
    proj.missions['mission-03'] = {
      missionId: 'mission-03',
      status: 'in_progress',
      steps: {},
      lesson3: {
        customBonusRef: attached.ref,
        customBonusEffect: 'energy',
      },
    };
    const bonusStep = MISSION_03_V3.steps.find((s) => s.id === 'm3-s3-bonus')!;
    const gate = evaluateStepRequirements(proj, MISSION_03_V3, bonusStep);
    assert.equal(gate.canAdvance, true);
  } finally {
    setMemoryStoreForTests(prevStore);
  }
});

test('Lesson 3 Step 4 Library Presets: all 15 collectible bonuses have distinct sprite icons and Энергоорб is replaced by Молния ускорения', () => {
  const collectibles = OBJECT_PRESETS.filter((o) => o.kind === 'collectible');
  assert.equal(collectibles.length, 15);

  // Every collectible has a unique sprite key in OBJECT_SPRITE_LOOKUP and a valid SPRITE_SPECS entry
  const mappedSpriteKeys = collectibles.map((c) => OBJECT_SPRITE_LOOKUP[c.ref]);
  assert.ok(
    mappedSpriteKeys.every((k) => Boolean(k) && Boolean(SPRITE_SPECS[k])),
    'Every collectible preset must resolve to a registered sprite spec',
  );
  assert.equal(
    new Set(mappedSpriteKeys).size,
    collectibles.length,
    'Every collectible preset must use its own distinct icon without duplicate sprites',
  );

  // Энергоорб is gone; space-orb is Молния ускорения (energy) and gold-key is unlock_door
  assert.equal(
    collectibles.some((c) => c.title.toLowerCase().includes('энергоорб')),
    false,
  );
  const bolt = collectibles.find((c) => c.ref === 'preset:col:space-orb');
  assert.equal(bolt?.title, 'Молния ускорения');
  assert.equal(bolt?.effect, 'energy');
  assert.equal(OBJECT_SPRITE_LOOKUP['preset:col:space-orb'], 'obj-speed-bolt');

  const goldKey = collectibles.find((c) => c.ref === 'preset:col:gold-key');
  assert.equal(goldKey?.title, 'Золотой ключ');
  assert.equal(goldKey?.effect, 'unlock_door');

  // Specific replacements requested for mismatched presets
  assert.equal(OBJECT_SPRITE_LOOKUP['preset:col:desert-relic'], 'obj-desert-relic');
  assert.equal(OBJECT_SPRITE_LOOKUP['preset:col:underwater-pearl'], 'obj-ocean-pearl');
  assert.equal(OBJECT_SPRITE_LOOKUP['preset:col:cyber-chip'], 'obj-cyber-chip');
  assert.equal(OBJECT_SPRITE_LOOKUP['preset:col:ice-gem'], 'obj-ice-gem');
  assert.equal(OBJECT_SPRITE_LOOKUP['preset:col:clouds-feather'], 'obj-winged-star');
});
