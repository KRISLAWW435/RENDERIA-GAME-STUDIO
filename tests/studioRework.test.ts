import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  buildBossArenaPlatformerTilemap,
  buildStarterManualPlatformerTilemap,
  createDefaultRunnerGame,
  createNewProject,
  ensureLesson3CampaignLevels,
  getDefaultBossRefForTheme,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import {
  BUILTIN_ENEMY_CATALOG,
  getBuiltinEnemyByRef,
  resolveConfiguredEnemyProfile,
} from '../src/utils/enemyCatalog.ts';
import {
  HERO_LIMITS,
  clampHeroGameplayConfig,
  computeJumpHeightCells,
  computeJumpVelocityForCells,
  resolveEffectiveHeroConfig,
  sanitizeHeroAttacks,
} from '../src/utils/heroConfig.ts';
import { buildLevelEditorCatalog } from '../src/utils/levelEditorLibrary.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('Stage 1 HeroConfig: jump height ↔ velocity math, clamping, and attack sanitization', () => {
  const v3 = computeJumpVelocityForCells(3.0, 45);
  const h3 = computeJumpHeightCells(v3, 45);
  assert.ok(Math.abs(h3 - 3.0) <= 0.1, `Expected ~3.0 cells, got ${h3}`);

  const clamped = clampHeroGameplayConfig(
    {
      widthCells: 99,
      heightCells: 0.1,
      moveSpeedPxSec: 5000,
      jumpHeightCells: 10,
      maxHp: 99,
      attacks: ['melee'],
      attackDamage: 50,
      attackCooldown: 0.01,
    },
    3,
    45,
  );
  assert.equal(clamped.widthCells, HERO_LIMITS.maxWidthCells);
  assert.equal(clamped.heightCells, HERO_LIMITS.minHeightCells);
  assert.equal(clamped.moveSpeedPxSec, HERO_LIMITS.maxSpeedPxSec);
  assert.equal(clamped.jumpHeightCells, HERO_LIMITS.maxJumpHeightCells);
  assert.equal(clamped.maxHp, HERO_LIMITS.maxHp);
  assert.equal(clamped.attackDamage, HERO_LIMITS.maxAttackDamage);
  assert.equal(clamped.attackCooldown, HERO_LIMITS.minAttackCooldown);
  assert.deepEqual(clamped.attacks, ['stomp', 'melee']);

  // Stomp is always retained
  assert.deepEqual(sanitizeHeroAttacks([]), ['stomp']);
  assert.deepEqual(sanitizeHeroAttacks(['ranged']), ['stomp', 'ranged']);

  const runner = createDefaultRunnerGame('forest', 'Test Game');
  const eff = resolveEffectiveHeroConfig(runner, 0);
  assert.ok(eff.widthCells >= HERO_LIMITS.minWidthCells);
  assert.ok(eff.attacks.includes('stomp'));
});

test('Stage 1 Enemy & Boss Catalog: 3 tiers, boss presets, and objectSettings merge', () => {
  const tiers = new Set(BUILTIN_ENEMY_CATALOG.map((e) => e.tier));
  assert.deepEqual(Array.from(tiers).sort(), ['boss', 'elite', 'normal']);

  const bosses = BUILTIN_ENEMY_CATALOG.filter((e) => e.tier === 'boss');
  assert.ok(bosses.length >= 3);
  assert.ok(getBuiltinEnemyByRef('preset:enemy:boss-forest'));
  assert.ok(getBuiltinEnemyByRef('preset:enemy:boss-titan'));
  assert.ok(getBuiltinEnemyByRef('preset:enemy:boss-cyberlord'));

  const resolved = resolveConfiguredEnemyProfile(
    'preset:enemy:boss-forest',
    {
      'preset:enemy:boss-forest': {
        title: 'Царь Корней',
        enemyConfig: {
          name: 'Царь Корней',
          hp: 12,
          speed: 130,
          damage: 2,
          attackType: 'ranged',
          behavior: 'chase',
          detectRadius: 360,
          attackRange: 250,
          attackCooldown: 1.5,
          tier: 'boss',
          rewardPoints: 250,
        },
      },
    },
  );
  assert.equal(resolved.name, 'Царь Корней');
  assert.equal(resolved.hp, 12);
  assert.equal(resolved.maxHp, 12);
  assert.equal(resolved.tier, 'boss');
  assert.equal(resolved.rewardPoints, 250);

  // Level editor catalog exposes bosses and enemyStats
  const catalog = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: false,
    assets: [],
  });
  assert.ok(catalog.enemies.some((e) => e.enemyTier === 'boss'));
});

test('Stage 2 & 3 Campaign Factory: Lesson 2 buildable 48-col starter + Lesson 3 3-level campaign with Boss Arena & backwards compatibility', () => {
  const starter = buildStarterManualPlatformerTilemap('forest', 'easy');
  assert.equal(starter.cols, 48);
  assert.deepEqual(starter.spawn, { col: 2, row: 9 });
  assert.deepEqual(starter.portal, { col: 14, row: 9 });
  assert.ok(starter.cells.filter((c) => c.kind === 'solid').length >= 16);

  const proj = createNewProject('Алиса', 'Демо');
  proj.runnerGame.levels = [
    {
      ...proj.runnerGame.levels[0],
      id: 'custom-l1',
      name: 'Мой первый лес',
      gameplayMode: 'platformer',
      tilemap: starter,
    },
  ];
  const campaign = ensureLesson3CampaignLevels(proj.runnerGame);
  assert.equal(campaign.length, 3);
  assert.equal(campaign[0].id, 'custom-l1');
  assert.equal(campaign[0].name, 'Мой первый лес');
  assert.equal(campaign[1].gameplayMode, 'platformer');
  assert.equal(campaign[2].primaryGoal?.type, 'defeat_boss');
  assert.ok((campaign[2].enemyRefs ?? []).includes(getDefaultBossRefForTheme('forest')));
  assert.ok(campaign[2].tilemap?.cells.some((c) => c.kind === 'enemy'));

  // Boss arena builder works independently
  const arena = buildBossArenaPlatformerTilemap('cyber');
  assert.ok(arena.cells.some((c) => c.kind === 'enemy' && c.ref.includes('boss')));

  // Legacy v2/v3 save migration preserves data cleanly without crashing
  const legacyRaw = createNewProject('Максим', 'Космос');
  legacyRaw.schemaVersion = 3;
  legacyRaw.runnerGame.themeId = 'space';
  legacyRaw.runnerGame.gameplayMode = 'auto-runner';
  legacyRaw.runnerGame.lives = 4;
  Reflect.deleteProperty(legacyRaw.runnerGame.character, 'gameplay');
  legacyRaw.runnerGame.levels = [
    {
      ...legacyRaw.runnerGame.levels[0],
      id: 'old-1',
      name: 'Космос 1',
      themeId: 'space',
      backgroundRef: 'preset:bg:space-orbit',
      collectibleRefs: ['preset:col:space-star'],
      obstacleRefs: ['preset:obs:space-laser'],
      speedPreset: 'normal',
      jumpPreset: 'standard',
      density: 'normal',
      pattern: 'classic',
      targetScore: 10,
      durationSeconds: 30,
    },
  ];
  const migrated = normalizeLoadedProject(legacyRaw);
  assert.equal(migrated.runnerGame.lives, 4);
  assert.equal(migrated.runnerGame.levels[0].id, 'old-1');
  assert.equal(migrated.runnerGame.character.gameplay?.maxHp, 4);
});

test('Stage 1 Runtime Engine: Hero combat (attack), Boss 2-phase AI, Boss HUD snapshot & defeat_boss victory', () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;

  let rafCb: ((now: number) => void) | null = null;
  let nowMs = 0;
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    globalAlpha: 1,
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    clip() {},
    ellipse() {},
    arc() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {},
    getImageData(_x: number, _y: number, w: number, h: number) {
      return { data: new Uint8ClampedArray(w * h * 4) };
    },
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: (t: string) => ({ width: String(t || '').length * 10 }),
    fillText() {},
    strokeText() {},
  };

  try {
    const mockWin: Record<string, unknown> = {
      addEventListener() {},
      removeEventListener() {},
    };
    (globalThis as Record<string, unknown>).window = mockWin;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({ width: 64, height: 64, getContext: () => mockCtx }),
    };
    (globalThis as Record<string, unknown>).Image = class {
      complete = true;
      naturalWidth = 64;
      naturalHeight = 64;
      src = '';
    };
    globalThis.performance = { now: () => nowMs } as Performance;
    globalThis.requestAnimationFrame = ((cb: (t: number) => void) => {
      rafCb = cb;
      return 1;
    }) as unknown as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = () => {};

    const evalEngine = new Function(
      'window',
      `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`,
    );
    const engineNs = evalEngine(mockWin) as {
      createRunnerEngine: (opts: unknown) => {
        startGame: (idx?: number) => void;
        attack: () => void;
        getState: () => {
          mode: string;
          hasHeroAttack: boolean;
          hasBoss: boolean;
          bossName: string;
          bossHp: number;
          bossMaxHp: number;
        };
        destroy: () => void;
      };
    };

    const cfg = createDefaultRunnerGame('forest', 'Boss Fight');
    cfg.character.gameplay = clampHeroGameplayConfig({
      attacks: ['stomp', 'melee', 'ranged'],
      attackDamage: 2,
      attackCooldown: 0.25,
      maxHp: 5,
    });
    const arenaTm = buildBossArenaPlatformerTilemap('forest', {
      bossRef: 'preset:enemy:boss-forest',
    });
    // Place boss close enough right in front of spawn on the arena floor for deterministic melee/ranged test
    arenaTm.cells = arenaTm.cells.filter((c) => c.kind !== 'enemy');
    arenaTm.cells.push({
      col: arenaTm.spawn.col + 2,
      row: arenaTm.spawn.row,
      ref: 'preset:enemy:boss-forest',
      category: 'object',
      kind: 'enemy',
      enemyConfig: {
        name: 'Король Шипов',
        tier: 'boss',
        hp: 4,
        maxHp: 4,
        speed: 40,
        damage: 1,
        detectRadius: 300,
        attackRange: 200,
        attackType: 'ranged',
        behavior: 'chase',
        attackCooldown: 5,
        rewardPoints: 150,
      },
    });
    cfg.levels = [
      {
        ...cfg.levels[0],
        gameplayMode: 'platformer',
        tilemap: arenaTm,
        enemyRefs: ['preset:enemy:boss-forest'],
        primaryGoal: { type: 'defeat_boss', label: 'Победить босса уровня' },
      },
    ];

    type EngineSnapshot = {
      mode: string;
      hasHeroAttack: boolean;
      hasBoss: boolean;
      bossName: string;
      bossHp: number;
      bossMaxHp: number;
    };
    let latestSnap: EngineSnapshot = {
      mode: 'menu',
      hasHeroAttack: false,
      hasBoss: false,
      bossName: '',
      bossHp: 0,
      bossMaxHp: 0,
    };

    const engine = engineNs.createRunnerEngine({
      canvas: { getContext: () => mockCtx, addEventListener() {}, removeEventListener() {} },
      config: cfg,
      assetUrls: {},
      initialState: 'menu',
      onStateChange: (snap: EngineSnapshot) => {
        latestSnap = snap;
      },
    });

    try {
      engine.startGame(0);
      if (rafCb) (rafCb as (t: number) => void)((nowMs += 16));
      assert.equal(latestSnap.hasHeroAttack, true);
      assert.equal(latestSnap.hasBoss, true);
      assert.equal(latestSnap.bossName, 'Король Шипов');
      assert.equal(latestSnap.bossHp, 4);
      assert.equal(latestSnap.bossMaxHp, 4);

      // Attack 1: melee strike deals 2 damage (4 -> 2)
      engine.attack();
      for (let i = 0; i < 8; i++) {
        if (rafCb) (rafCb as (t: number) => void)((nowMs += 40));
      }
      assert.ok(latestSnap.bossHp <= 2, `Expected boss HP <= 2 after attack, got ${latestSnap.bossHp}`);

      // Attack 2+: defeat boss and trigger victory directly without needing portal
      engine.attack();
      for (let i = 0; i < 10; i++) {
        if (rafCb) (rafCb as (t: number) => void)((nowMs += 40));
      }
      assert.equal(latestSnap.bossHp, 0);
      assert.equal(latestSnap.mode, 'victory');
    } finally {
      engine.destroy();
    }
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Image = prevImg;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
  }
});

test('Stage 6 HTML Export: includes attack button, J/X/F hint, multi-level campaign & defeat_boss config offline', async () => {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const mockCtx = new Proxy(
    {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      globalAlpha: 1,
      createLinearGradient: () => gradStub,
      createRadialGradient: () => gradStub,
      measureText: () => ({ width: 20 }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
        return noop;
      },
    },
  );
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({
      width: 96,
      height: 96,
      getContext: () => mockCtx,
      toDataURL: () => 'data:image/png;base64,AA==',
    }),
  };

  try {
    const proj = createNewProject('Даня', 'Бой с Боссом');
    proj.runnerGame.character.gameplay = clampHeroGameplayConfig({
      attacks: ['stomp', 'ranged'],
      attackDamage: 2,
      maxHp: 4,
    });
    proj.runnerGame.levels = ensureLesson3CampaignLevels(proj.runnerGame);

    const exported = await buildStandaloneGameHtml(proj);
    assert.ok(exported.html.includes('id="attackBtn"'));
    assert.ok(exported.html.includes('J/X/F — атака'));
    assert.ok(exported.html.includes('defeat_boss'));
    assert.ok(exported.html.includes('attackBtn.style.display'));
    assert.ok(exported.byteSize > 10000);
  } finally {
    (globalThis as Record<string, unknown>).document = prevDoc;
  }
});

test('Stage 1-5 UI Architecture Contracts: 4-tab UnifiedStudioView, no duplicate Playtest in MissionRunner, quality validation in CustomObjectCreatorModal', () => {
  const studioSrc = readSrc('src/components/game-builder/UnifiedStudioView.tsx');
  assert.ok(studioSrc.includes("id: 'level', label: '1. Уровень'"));
  assert.ok(studioSrc.includes("id: 'hero', label: '2. Герой'"));
  assert.ok(studioSrc.includes("id: 'enemies', label: '3. Противники'"));
  assert.ok(studioSrc.includes("id: 'rules', label: '4. Правила игры'"));
  assert.ok(studioSrc.includes("STUDIO_TABS.filter((tab) => tab.id === 'level')"));
  // Keeps TilemapEditor mounted across tabs with CSS hidden so tilemap & scroll state never reset
  assert.ok(studioSrc.includes("effectiveTab === 'level' ? 'block space-y-3' : 'hidden'"));

  const missionRunnerSrc = readSrc('src/components/mission-runner/MissionRunner.tsx');
  const builderSectionStart = missionRunnerSrc.indexOf("currentStep.interactionType === 'builder-action'");
  const soundSectionStart = missionRunnerSrc.indexOf("currentStep.interactionType === 'sound-setup'");
  assert.ok(builderSectionStart > 0 && soundSectionStart > builderSectionStart);
  const builderSlice = missionRunnerSrc.slice(builderSectionStart, soundSectionStart);
  assert.ok(
    builderSlice.includes('isAutoRunnerLegacy &&'),
    'MissionRunner must only render bottom PlayPreviewStage for legacy auto-runner levels',
  );

  const creatorSrc = readSrc('src/components/game-builder/CustomObjectCreatorModal.tsx');
  assert.ok(creatorSrc.includes('бесшовные левый и правый края'));
  assert.ok(creatorSrc.includes('analyzeCustomObjectImage'));
  assert.ok(creatorSrc.includes('computeBlobForegroundRatio'));
  assert.ok(creatorSrc.includes('ENEMY_TIER_LABELS'));
});
