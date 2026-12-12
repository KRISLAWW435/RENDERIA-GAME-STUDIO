import assert from 'node:assert/strict';
import test from 'node:test';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
} from '../src/storage/projectFactory.ts';
import type { TilemapCell } from '../src/types/project.ts';

interface RuntimeStub {
  engineNs: {
    createRunnerEngine: (opts: Record<string, unknown>) => {
      startGame: (lvlIdx?: number) => void;
      jump: () => void;
      attack?: () => void;
      getState: () => {
        mode: string;
        playerX: number;
        playerY: number;
        playerVx: number;
        playerVy: number;
        isGrounded: boolean;
        ridingPlatformId: string | null;
        lives: number;
        score: number;
        collectedCount: number;
        particles: Array<{ x: number; y: number; life: number }>;
        movingPlatforms: Array<{ id: string; x: number; y: number; dx: number; dy: number }>;
        obstacles: Array<Record<string, unknown>>;
        enemies: Array<Record<string, unknown>>;
      };
      destroy: () => void;
    };
  };
  mockCanvas: Record<string, unknown>;
  scaleCalls: Array<{ sx: number; sy: number }>;
  playerHitboxes: Array<{ x: number; y: number; w: number; h: number }>;
  sfxEvents: string[];
  stepFrames: (count: number, dtMs?: number) => void;
  dispatchKey: (type: 'keydown' | 'keyup', code: string) => void;
  restore: () => void;
}

function createRuntimeHarness(options?: {
  opaqueBounds?: {
    imgW: number;
    imgH: number;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
  withAudioContext?: boolean;
}): RuntimeStub {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const scaleCalls: Array<{ sx: number; sy: number }> = [];
  const playerHitboxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  const sfxEvents: string[] = [];

  const bounds = options?.opaqueBounds;

  const makeCtx = () => {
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
        if (ctx.strokeStyle === 'rgba(32, 181, 167, 0.95)') {
          playerHitboxes.push({ x, y, w, h });
        }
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
      scale(sx: number, sy: number) {
        scaleCalls.push({ sx, sy });
      },
      rotate() {},
      drawImage() {},
      fillText() {},
      measureText: (t: string) => ({ width: String(t || '').length * 8 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: (_x: number, _y: number, w: number, h: number) => {
        const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
        if (bounds) {
          const sxScale = w / bounds.imgW;
          const syScale = h / bounds.imgH;
          const minPx = Math.floor(bounds.x0 * sxScale);
          const maxPx = Math.ceil(bounds.x1 * sxScale);
          const minPy = Math.floor(bounds.y0 * syScale);
          const maxPy = Math.ceil(bounds.y1 * syScale);
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (x >= minPx && x <= maxPx && y >= minPy && y <= maxPy) {
                data[(y * w + x) * 4 + 3] = 255;
              }
            }
          }
        } else {
          for (let i = 3; i < data.length; i += 4) data[i] = 255;
        }
        return { data };
      },
    };
    return ctx;
  };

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
    naturalWidth = bounds ? bounds.imgW : 100;
    naturalHeight = bounds ? bounds.imgH : 140;
    width = this.naturalWidth;
    height = this.naturalHeight;
    src = '';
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

  if (options?.withAudioContext) {
    mockWindow.AudioContext = class MockAudioContext {
      currentTime = 0;
      state = 'running';
      destination = {};
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
          start() {},
          stop() {},
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
        };
      }
    };
  }

  const g = globalThis as Record<string, unknown>;
  const prevDoc = g.document;
  const prevImg = g.Image;
  const prevPerf = g.performance;
  const prevRaf = g.requestAnimationFrame;
  const prevCaf = g.cancelAnimationFrame;

  g.document = {
    activeElement: mockCanvas,
    createElement: () => ({
      width: bounds ? bounds.imgW : 100,
      height: bounds ? bounds.imgH : 140,
      getContext: () => makeCtx(),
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
  const engineNs = runnerFn(mockWindow) as RuntimeStub['engineNs'];

  return {
    engineNs,
    mockCanvas,
    scaleCalls,
    playerHitboxes,
    sfxEvents,
    stepFrames(count: number, dtMs = 20) {
      for (let i = 0; i < count; i++) {
        nowMs += dtMs;
        rafCb?.(nowMs);
      }
    },
    dispatchKey(type: 'keydown' | 'keyup', code: string) {
      for (const fn of listeners[type] || []) {
        fn({ code, key: code, preventDefault() {} });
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

function makePlatformerProject(cells: TilemapCell[], opts?: {
  spawn?: { col: number; row: number };
  portal?: { col: number; row: number };
  audioEnabled?: boolean;
}) {
  const proj = createNewProject('Тестер', 'Этап 1');
  const tm = buildDefaultPlatformerTilemap('forest', 'easy');
  tm.cols = 40;
  tm.rows = 12;
  tm.tileSize = 45;
  tm.cells = cells;
  tm.spawn = opts?.spawn || { col: 2, row: 9 };
  tm.portal = opts?.portal || { col: 36, row: 9 };
  proj.runnerGame.levels = [
    {
      ...proj.runnerGame.levels[0],
      gameplayMode: 'platformer',
      tilemap: tm,
    },
  ];
  proj.runnerGame.audio.enabled = opts?.audioEnabled ?? true;
  proj.runnerGame.audio.sfxVolume = 0.8;
  return proj;
}

test('Stage 1 Physics: hero falls cleanly when stepping off platform edge, no corner snagging, and tight hitbox despite PNG padding', () => {
  // Narrow 36x140 hero centered inside a 200x200 PNG with huge transparent borders
  const sim = createRuntimeHarness({
    opaqueBounds: { imgW: 200, imgH: 200, x0: 82, y0: 30, x1: 118, y1: 170 },
  });
  try {
    // Platform only from col 0 to col 4 at row 10 (ends at x = 225)
    const cells: TilemapCell[] = [];
    for (let col = 0; col <= 4; col++) {
      cells.push({ col, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });
    }
    const proj = makePlatformerProject(cells, { spawn: { col: 3, row: 9 } });
    proj.runnerGame.character.poses = {
      ...proj.runnerGame.character.poses,
      idle: 'hero://padded',
    };
    proj.runnerGame.character.idleFrames = ['hero://padded'];

    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: { 'hero://padded': 'data:image/png;base64,AA==' },
      initialState: 'playing',
      showHitboxes: true,
    });

    try {
      sim.stepFrames(2, 20);
      const hb = sim.playerHitboxes[sim.playerHitboxes.length - 1];
      assert.ok(hb, 'Hitbox drawn for hero');
      // 200x200 image with narrow hero must have hitbox narrower than 1 tile (~20-34px), never bloated to PNG width
      assert.ok(hb.w <= 36, `Expected tight hitbox width <= 36, got ${hb.w}`);

      assert.equal(eng.getState().isGrounded, true);
      assert.equal(eng.getState().playerY, 450);

      // Walk right off the platform edge (x > 225 + halfW)
      sim.dispatchKey('keydown', 'ArrowRight');
      let steppedOff = false;
      for (let i = 0; i < 40; i++) {
        sim.stepFrames(1, 20);
        const st = eng.getState();
        if (!st.isGrounded && st.playerY > 450) {
          steppedOff = true;
          break;
        }
      }
      assert.equal(steppedOff, true, 'Hero immediately leaves grounded state and falls past platform edge');

      // Press Left right below ledge corner -> must NOT snap upward onto row 10 corner!
      sim.dispatchKey('keyup', 'ArrowRight');
      sim.dispatchKey('keydown', 'ArrowLeft');
      sim.stepFrames(6, 20);
      assert.equal(eng.getState().isGrounded, false, 'Hero must not snag or re-snap onto corner while falling');
      assert.ok(eng.getState().playerY > 455);
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Stage 1 Physics: moving platforms carry standing hero horizontally & vertically, stop carrying on leave, and allow jump after landing', () => {
  const sim = createRuntimeHarness();
  try {
    const cells: TilemapCell[] = [
      // Horizontal moving platform at col 2, row 10
      {
        col: 2,
        row: 10,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'right', distanceCells: 4, speedPxSec: 120 },
      },
      // Landing ground further right at col 6..12, row 10
      ...Array.from({ length: 7 }, (_, idx) => ({
        col: 6 + idx,
        row: 10,
        kind: 'solid' as const,
        category: 'surface' as const,
        ref: 'preset:tile:grass',
      })),
    ];
    const proj = makePlatformerProject(cells, { spawn: { col: 2, row: 9 } });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      onSfx: (evt: string) => sim.sfxEvents.push(evt),
    });

    try {
      const xBefore = eng.getState().playerX;
      assert.equal(eng.getState().isGrounded, true);
      assert.ok(eng.getState().ridingPlatformId, 'Spawned atop moving platform');

      // Stand still (no input) -> horizontal moving platform carries hero smoothly
      sim.stepFrames(15, 20);
      const stCarried = eng.getState();
      assert.equal(stCarried.isGrounded, true);
      assert.equal(stCarried.playerVx, 0);
      assert.ok(stCarried.playerX - xBefore > 20, `Hero carried horizontally from ${xBefore} to ${stCarried.playerX}`);

      // Jump off moving platform -> stops carrying immediately
      eng.jump();
      assert.equal(eng.getState().isGrounded, false);
      assert.equal(eng.getState().ridingPlatformId, null);

      // Move right onto static floor and confirm jumping works immediately upon landing
      sim.dispatchKey('keydown', 'ArrowRight');
      let landedStatic = false;
      for (let i = 0; i < 60; i++) {
        sim.stepFrames(1, 20);
        if (eng.getState().isGrounded && eng.getState().ridingPlatformId === null) {
          landedStatic = true;
          break;
        }
      }
      sim.dispatchKey('keyup', 'ArrowRight');
      assert.equal(landedStatic, true, 'Hero landed cleanly on static floor');

      sim.sfxEvents.length = 0;
      eng.jump();
      assert.equal(eng.getState().isGrounded, false);
      assert.ok(eng.getState().playerVy < -400, 'Jump works immediately after landing');
      assert.ok(sim.sfxEvents.includes('jump'));
    } finally {
      eng.destroy();
    }

    // Vertical moving platform carries standing hero vertically and stops carrying on jump
    const vertCells: TilemapCell[] = [
      {
        col: 2,
        row: 10,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 3, speedPxSec: 100 },
      },
    ];
    const projV = makePlatformerProject(vertCells, { spawn: { col: 2, row: 9 } });
    const engV = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: projV.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });
    try {
      const yStart = engV.getState().playerY;
      sim.stepFrames(15, 20);
      const stV = engV.getState();
      assert.equal(stV.isGrounded, true);
      assert.ok(stV.playerY < yStart - 15, `Hero carried vertically upward from ${yStart} to ${stV.playerY}`);
      engV.jump();
      assert.equal(engV.getState().ridingPlatformId, null);
    } finally {
      engV.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Stage 1 Hazards: bomb transitions idle -> warning -> exploded, deals damage only inside blast radius, and stays spent', () => {
  const sim = createRuntimeHarness({ withAudioContext: true });
  try {
    // Test A: Hero stays inside blast radius -> takes damage once
    const cellsA: TilemapCell[] = [];
    for (let col = 0; col < 14; col++) {
      cellsA.push({ col, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });
    }
    cellsA.push({
      col: 4,
      row: 9,
      kind: 'hazard',
      category: 'object',
      ref: 'preset:obs:forest-bomb',
      hazardConfig: { type: 'bomb', fuseSeconds: 0.6, blastRadiusCells: 2.5, damage: 1 },
    });
    const projA = makePlatformerProject(cellsA, { spawn: { col: 3, row: 9 } });
    const engA = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: projA.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      onSfx: (evt: string) => sim.sfxEvents.push(evt),
    });

    try {
      const initialLives = engA.getState().lives;
      assert.equal(engA.getState().obstacles[0].bombState, 'idle');

      sim.stepFrames(2, 20); // hero within triggerRadiusPx -> warning
      assert.equal(engA.getState().obstacles[0].bombState, 'warning');
      assert.ok(sim.sfxEvents.includes('bomb_warning'));

      // Step through fuse (0.6s = 30 frames * 20ms)
      sim.stepFrames(34, 20);
      const bombAfter = engA.getState().obstacles[0];
      assert.equal(bombAfter.bombState, 'exploded');
      assert.equal(sim.sfxEvents.filter((e) => e === 'bomb_explosion').length, 1);
      assert.ok(sim.sfxEvents.includes('player_damage'));
      assert.equal(engA.getState().lives, initialLives - 1);
      assert.ok(engA.getState().particles.length > 0, 'Bomb explosion spawns particles');

      // Subsequent frames never re-explode or re-damage
      sim.stepFrames(30, 20);
      assert.equal(engA.getState().obstacles[0].bombState, 'exploded');
      assert.equal(sim.sfxEvents.filter((e) => e === 'bomb_explosion').length, 1);
      assert.equal(engA.getState().lives, initialLives - 1);
    } finally {
      engA.destroy();
    }

    // Test B: Hero triggers bomb then retreats outside blast radius -> 0 damage
    sim.sfxEvents.length = 0;
    const projB = makePlatformerProject(cellsA, { spawn: { col: 3, row: 9 } });
    const engB = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: projB.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      onSfx: (evt: string) => sim.sfxEvents.push(evt),
    });

    try {
      const startLives = engB.getState().lives;
      sim.stepFrames(2, 20); // trigger warning
      assert.equal(engB.getState().obstacles[0].bombState, 'warning');
      // Run left well outside blastRadiusCells (2.5 * 45 = 112.5px)
      sim.dispatchKey('keydown', 'ArrowLeft');
      sim.stepFrames(36, 20);
      sim.dispatchKey('keyup', 'ArrowLeft');
      assert.equal(engB.getState().obstacles[0].bombState, 'exploded');
      assert.equal(engB.getState().lives, startLives, 'Hero outside blast radius takes zero damage');
    } finally {
      engB.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Stage 1 Hazards: falling meteor warns, falls, stops exiting field; rolling boulder moves along trajectory and stops cleanly', () => {
  const sim = createRuntimeHarness();
  try {
    const cells: TilemapCell[] = [];
    for (let col = 0; col < 20; col++) {
      // Leave a gap at col 8..9 so meteor can fall past bottom if spawned above gap
      if (col !== 8) {
        cells.push({ col, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:stone' });
      }
    }
    // Wall at col 11 row 9 to stop rolling boulder
    cells.push({ col: 11, row: 9, kind: 'solid', category: 'surface', ref: 'preset:tile:stone' });
    cells.push({
      col: 8,
      row: 9,
      kind: 'hazard',
      category: 'object',
      ref: 'preset:obs:space-meteor',
      hazardConfig: { type: 'falling_meteor', warningSec: 0.2, fallSpeedPxSec: 500, fallIntervalSec: 0 },
    });
    cells.push({
      col: 13,
      row: 9,
      kind: 'hazard',
      category: 'object',
      ref: 'preset:obs:desert-rock',
      hazardConfig: { type: 'rolling_boulder', rollSpeedPxSec: 180, rollSpanCells: 5 },
    });

    const proj = makePlatformerProject(cells, { spawn: { col: 6, row: 9 } });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      onSfx: (evt: string) => sim.sfxEvents.push(evt),
    });

    try {
      sim.stepFrames(2, 20);
      const meteor = eng.getState().obstacles[0];
      assert.equal(meteor.meteorState, 'warning');
      assert.equal(eng.getState().obstacles[1].boulderState, 'rolling', 'Boulder starts rolling immediately on approach');

      // Step through warning (0.2s) -> falling
      sim.stepFrames(20, 20);
      assert.equal(eng.getState().obstacles[0].meteorState, 'falling');
      assert.ok(Number(eng.getState().obstacles[0].y) > 0);

      // Step until meteor leaves lower playfield cleanly (does NOT fall infinitely)
      sim.stepFrames(60, 20);
      assert.equal(eng.getState().obstacles[0].meteorState, 'done');
      assert.ok(Number(eng.getState().obstacles[0].y) < 0, 'Completed meteor stops cleanly instead of falling infinitely');

      // Boulder stops cleanly at wall col 11
      assert.equal(eng.getState().obstacles[1].boulderState, 'stopped');
      assert.ok(Number(eng.getState().obstacles[1].x) >= 12 * 45 - 2);
    } finally {
      eng.destroy();
    }

    // Separate check: rolling boulder collides with hero on open flat floor and deals damage
    const flatCells: TilemapCell[] = [];
    for (let col = 0; col < 16; col++) {
      flatCells.push({ col, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });
    }
    flatCells.push({
      col: 10,
      row: 9,
      kind: 'hazard',
      category: 'object',
      ref: 'preset:obs:desert-rock',
      hazardConfig: { type: 'rolling_boulder', rollSpeedPxSec: 200, rollSpanCells: 5 },
    });
    const projRoll = makePlatformerProject(flatCells, { spawn: { col: 6, row: 9 } });
    const engRoll = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: projRoll.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      onSfx: (evt: string) => sim.sfxEvents.push(evt),
    });
    try {
      sim.sfxEvents.length = 0;
      const startLives = engRoll.getState().lives;
      sim.stepFrames(50, 20);
      assert.equal(engRoll.getState().lives, startLives - 1, 'Rolling boulder damages hero on collision');
      assert.ok(sim.sfxEvents.includes('player_damage'));
    } finally {
      engRoll.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Stage 1 Collectibles & Audio: coins spin/bob, spawn particles, count strictly once, fire SfxEvents, and mute safely', () => {
  const sim = createRuntimeHarness({ withAudioContext: true });
  try {
    const cells: TilemapCell[] = [];
    for (let col = 0; col < 16; col++) {
      cells.push({ col, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });
    }
    cells.push({ col: 4, row: 9, kind: 'collectible', category: 'object', ref: 'preset:col:desert-coin' });
    cells.push({
      col: 10,
      row: 9,
      kind: 'enemy',
      category: 'object',
      ref: 'preset:enemy:slime',
      enemyConfig: { hp: 2, speed: 40 },
    });

    const proj = makePlatformerProject(cells, { spawn: { col: 3, row: 9 } });
    if (proj.runnerGame.gameRules) {
      proj.runnerGame.gameRules.goalTemplateId = 'collect_and_portal';
      proj.runnerGame.gameRules.goalTargetCount = 1;
    }
    proj.runnerGame.levels[0].primaryGoal = { type: 'collect_and_portal', targetCount: 1, label: 'Монета + портал' };
    proj.runnerGame.character.gameplay = {
      widthCells: 0.76,
      heightCells: 1.56,
      moveSpeedPxSec: 260,
      jumpHeightCells: 3,
      jumpVelocityPxSec: 700,
      maxHp: 3,
      attacks: ['stomp', 'ranged'],
      attackDamage: 1,
      attackCooldown: 0.25,
    };

    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      onSfx: (evt: string) => sim.sfxEvents.push(evt),
    });

    try {
      // Coin render triggers horizontal spin via ctx.scale
      sim.scaleCalls.length = 0;
      sim.stepFrames(3, 20);
      assert.ok(sim.scaleCalls.some((s) => s.sy === 1 && Math.abs(s.sx) < 0.999), 'Coin draws with spin scaleX animation');

      // Walk right into coin at col 4
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(15, 20);
      sim.dispatchKey('keyup', 'ArrowRight');

      assert.equal(eng.getState().collectedCount, 1);
      assert.equal(eng.getState().score, 1);
      assert.ok(eng.getState().particles.length > 0, 'Coin pickup spawns particles');
      assert.equal(sim.sfxEvents.filter((e) => e === 'coin_collect').length, 1);
      assert.equal(sim.sfxEvents.filter((e) => e === 'portal_open').length, 1);

      // Walk back across coin spot -> must remain collectedCount === 1
      sim.dispatchKey('keydown', 'ArrowLeft');
      sim.stepFrames(15, 20);
      sim.dispatchKey('keyup', 'ArrowLeft');
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(15, 20);
      sim.dispatchKey('keyup', 'ArrowRight');
      assert.equal(eng.getState().collectedCount, 1);
      assert.equal(eng.getState().score, 1);
      assert.equal(sim.sfxEvents.filter((e) => e === 'coin_collect').length, 1);

      // Ranged attacks hit enemy (2 HP) -> enemy_hit then enemy_defeat
      eng.attack?.();
      sim.stepFrames(25, 20);
      eng.attack?.();
      sim.stepFrames(25, 20);
      assert.ok(sim.sfxEvents.includes('enemy_hit'));
      assert.ok(sim.sfxEvents.includes('enemy_defeat'));
    } finally {
      eng.destroy();
    }

    // Muted audio safety: audio.enabled = false never fires SFX or throws
    sim.sfxEvents.length = 0;
    const mutedProj = makePlatformerProject(cells, { spawn: { col: 3, row: 9 }, audioEnabled: false });
    const engMuted = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: mutedProj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      onSfx: (evt: string) => sim.sfxEvents.push(evt),
    });
    try {
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(15, 20);
      sim.dispatchKey('keyup', 'ArrowRight');
      engMuted.jump();
      sim.stepFrames(5, 20);
      assert.equal(engMuted.getState().collectedCount, 1);
      assert.equal(sim.sfxEvents.length, 0, 'Muted audio emits zero SFX');
    } finally {
      engMuted.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('TZ Runtime Physics: connected moving cloud cells form 1 unified vertical group (<= 3 cells) and 1.4x hero falls cleanly at edge', () => {
  const sim = createRuntimeHarness();
  try {
    const cells: TilemapCell[] = [
      // 3 adjacent moving cloud tiles at cols 3,4,5 row 9 with excessive distanceCells=9 (must clamp to 3)
      {
        col: 3,
        row: 9,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 9, speedPxSec: 80 },
      },
      {
        col: 4,
        row: 9,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 9, speedPxSec: 80 },
      },
      {
        col: 5,
        row: 9,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 9, speedPxSec: 80 },
      },
      // Static edge test ledge from col 12..14 at row 10 (ends at x = 675)
      { col: 12, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 13, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 14, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
    ];
    const proj = makePlatformerProject(cells, { spawn: { col: 3, row: 8 } });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      const st0 = eng.getState();
      assert.equal(st0.movingPlatforms.length, 1, 'Adjacent moving cloud tiles merge into 1 unified group');
      assert.ok(st0.ridingPlatformId && st0.ridingPlatformId.startsWith('mpg-'));

      // Track vertical travel of unified moving cloud group for ~120 frames (2.4s)
      let minY = st0.movingPlatforms[0].y;
      let maxY = minY;
      for (let i = 0; i < 120; i++) {
        sim.stepFrames(1, 20);
        const st = eng.getState();
        const mp = st.movingPlatforms[0];
        if (mp.y < minY) minY = mp.y;
        if (mp.y > maxY) maxY = mp.y;
        assert.equal(st.isGrounded, true, 'Hero stays carried vertically by moving cloud');
      }
      const travelPx = maxY - minY;
      assert.ok(travelPx > 45 && travelPx <= 136, `Vertical travel ${travelPx}px must be bounded <= 3 cells (135px)`);
    } finally {
      eng.destroy();
    }

    // Separate run: hero at 1.4x scale stepping off edge at col 14 (x = 675)
    const edgeProj = makePlatformerProject(cells, { spawn: { col: 13, row: 9 } });
    edgeProj.runnerGame.character.scale = 1.4;
    const engEdge = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: edgeProj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });
    try {
      sim.dispatchKey('keydown', 'ArrowRight');
      let fellCleanly = false;
      for (let i = 0; i < 45; i++) {
        sim.stepFrames(1, 20);
        const st = engEdge.getState();
        if (!st.isGrounded && st.playerY > 450) {
          // Verify hero started falling before center moved more than 20px past edge (x=675)
          assert.ok(st.playerX <= 695, `1.4x hero fell cleanly at x=${st.playerX} without floating past edge x=675`);
          fellCleanly = true;
          break;
        }
      }
      assert.equal(fellCleanly, true, '1.4x scaled hero falls cleanly when feet leave platform edge');
    } finally {
      engEdge.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Melee Attack Runtime: sparks visual effect spawns directional spark particles, fires melee_attack SFX, and respects none mode', () => {
  const sim = createRuntimeHarness({ withAudioContext: true });
  try {
    const cells: TilemapCell[] = [];
    for (let col = 0; col < 14; col++) {
      cells.push({ col, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });
    }
    const proj = makePlatformerProject(cells, { spawn: { col: 3, row: 9 } });
    proj.runnerGame.character.gameplay = {
      widthCells: 0.76,
      heightCells: 1.56,
      moveSpeedPxSec: 260,
      jumpHeightCells: 3,
      jumpVelocityPxSec: 700,
      maxHp: 3,
      attacks: ['stomp', 'melee'],
      attackDamage: 1,
      attackCooldown: 0.25,
      meleeEffectType: 'sparks',
      meleeEffectColor: '#F97316',
      meleeSoundPreset: 'melee-sparks',
    };

    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      onSfx: (evt: string) => sim.sfxEvents.push(evt),
    });

    try {
      eng.attack?.();
      sim.stepFrames(2, 20);
      const st = eng.getState() as unknown as {
        heroSlashBox?: { effectType?: string; effectColor?: string };
        particles: Array<{ kind?: string }>;
      };
      assert.ok(sim.sfxEvents.includes('melee_attack'), 'Melee attack fires melee_attack SFX');
      assert.ok(st.heroSlashBox && st.heroSlashBox.effectType === 'sparks');
      assert.equal(st.heroSlashBox.effectColor, '#F97316');
      assert.ok(
        st.particles.some((p) => p.kind === 'spark'),
        'Sparks melee effect spawns spark particles',
      );
    } finally {
      eng.destroy();
    }

    // Verify 'none' visual effect spawns no spark particles
    sim.sfxEvents.length = 0;
    const noneProj = makePlatformerProject(cells, { spawn: { col: 3, row: 9 } });
    noneProj.runnerGame.character.gameplay = {
      widthCells: 0.76,
      heightCells: 1.56,
      moveSpeedPxSec: 260,
      jumpHeightCells: 3,
      jumpVelocityPxSec: 700,
      maxHp: 3,
      attacks: ['stomp', 'melee'],
      attackDamage: 1,
      attackCooldown: 0.25,
      meleeEffectType: 'none',
      meleeSoundPreset: 'none',
    };
    const engNone = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: noneProj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      onSfx: (evt: string) => sim.sfxEvents.push(evt),
    });
    try {
      engNone.attack?.();
      sim.stepFrames(2, 20);
      const stNone = engNone.getState() as unknown as {
        particles: Array<{ kind?: string }>;
      };
      assert.equal(
        stNone.particles.some((p) => p.kind === 'spark'),
        false,
        'Effect type none spawns no spark particles',
      );
      assert.equal(sim.sfxEvents.includes('melee_attack'), false, 'Sound preset none skips melee_attack SFX');
    } finally {
      engNone.destroy();
    }
  } finally {
    sim.restore();
  }
});
