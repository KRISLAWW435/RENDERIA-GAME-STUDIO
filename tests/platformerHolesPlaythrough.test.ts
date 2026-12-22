import assert from 'node:assert/strict';
import test from 'node:test';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import { createNewProject } from '../src/storage/projectFactory.ts';
import type { TilemapCell } from '../src/types/project.ts';

interface PlaythroughSimState {
  mode: string;
  playerX: number;
  playerY: number;
  playerVx: number;
  playerVy: number;
  scrollX: number;
  isGrounded: boolean;
  lives: number;
  ridingPlatformId: string | null;
  activeCheckpointId: string | null;
  solidTiles: Array<{
    col: number;
    row: number;
    x: number;
    y: number;
    w: number;
    h: number;
    platformType: string;
    platState: string;
    isSolidActive: boolean;
  }>;
  movingPlatforms: Array<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    dx: number;
    dy: number;
    cells: Array<{
      col: number;
      row: number;
      ox: number;
      oy: number;
      w: number;
      h: number;
      neighbors?: { top?: boolean; bottom?: boolean; left?: boolean; right?: boolean; spanRight?: boolean };
    }>;
  }>;
}

function createPlaythroughHarness() {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const drawnHeroRects: Array<{ x: number; y: number; w: number; h: number }> = [];

  const mockCtx: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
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
      if (this.strokeStyle === 'rgba(32, 181, 167, 0.95)') {
        drawnHeroRects.push({ x, y, w, h });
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
    scale() {},
    rotate() {},
    drawImage() {},
    fillText() {},
    setLineDash() {},
    measureText: (t: string) => ({ width: String(t || '').length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.max(1, w * h * 4)).fill(255),
    }),
  };

  const mockCanvas: Record<string, unknown> = {
    width: 960,
    height: 540,
    clientWidth: 960,
    clientHeight: 540,
    getContext: () => mockCtx,
    addEventListener(type: string, cb: (e: unknown) => void) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      if (listeners[type]) listeners[type] = listeners[type].filter((fn) => fn !== cb);
    },
  };

  let nowMs = 0;
  let rafCallback: ((t: number) => void) | null = null;
  const g = globalThis as Record<string, unknown>;
  const prev = {
    window: g.window,
    document: g.document,
    performance: g.performance,
    requestAnimationFrame: g.requestAnimationFrame,
    cancelAnimationFrame: g.cancelAnimationFrame,
    Image: g.Image,
    addEventListener: g.addEventListener,
    removeEventListener: g.removeEventListener,
    RenderiaRunnerEngine: g.RenderiaRunnerEngine,
  };

  g.window = g;
  g.document = {
    activeElement: mockCanvas,
    createElement: () => ({
      width: 64,
      height: 64,
      getContext: () => mockCtx,
    }),
  };
  g.performance = { now: () => nowMs };
  g.requestAnimationFrame = (cb: (t: number) => void) => {
    rafCallback = cb;
    return 1;
  };
  g.cancelAnimationFrame = () => {
    rafCallback = null;
  };
  g.Image = class MockImage {
    complete = false;
    naturalWidth = 0;
    naturalHeight = 0;
    src = '';
  };
  g.addEventListener = (type: string, cb: (e: unknown) => void) => {
    listeners[type] = listeners[type] || [];
    listeners[type].push(cb);
  };
  g.removeEventListener = (type: string, cb: (e: unknown) => void) => {
    if (listeners[type]) listeners[type] = listeners[type].filter((fn) => fn !== cb);
  };

  const fn = new Function(STANDALONE_RUNNER_JS);
  fn();

  const engineNs = g.RenderiaRunnerEngine as {
    createRunnerEngine: (opts: Record<string, unknown>) => {
      jump: () => void;
      getState: () => PlaythroughSimState;
      destroy: () => void;
    };
  };

  return {
    engineNs,
    mockCanvas,
    drawnHeroRects,
    dispatchKey(type: 'keydown' | 'keyup', code: string) {
      const evt = { code, key: code, preventDefault() {}, repeat: false };
      for (const cb of [...(listeners[type] || [])]) cb(evt);
    },
    stepFrames(count: number, dtMs = 16) {
      for (let i = 0; i < count; i++) {
        nowMs += dtMs;
        if (rafCallback) rafCallback(nowMs);
      }
    },
    restore() {
      g.window = prev.window;
      g.document = prev.document;
      g.performance = prev.performance;
      g.requestAnimationFrame = prev.requestAnimationFrame;
      g.cancelAnimationFrame = prev.cancelAnimationFrame;
      g.Image = prev.Image;
      g.addEventListener = prev.addEventListener;
      g.removeEventListener = prev.removeEventListener;
      g.RenderiaRunnerEngine = prev.RenderiaRunnerEngine;
    },
  };
}

function makeTestProject(
  cells: TilemapCell[],
  opts?: {
    cols?: number;
    spawn?: { col: number; row: number };
    portal?: { col: number; row: number };
    moveSpeedPxSec?: number;
    jumpVelocityPxSec?: number;
  },
) {
  const proj = createNewProject('Тестер', 'Playthrough Hole Test');
  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    primaryGoal: { type: 'portal', label: 'Доберись до финиша' },
    tilemap: {
      cols: opts?.cols ?? 48,
      rows: 12,
      tileSize: 45,
      cells,
      decorCells: [],
      spawn: opts?.spawn ?? { col: 2, row: 9 },
      portal: opts?.portal ?? { col: 44, row: 9 },
      moveSpeedPxSec: opts?.moveSpeedPxSec ?? 280,
      jumpVelocityPxSec: opts?.jumpVelocityPxSec ?? 730,
      animFps: 10,
      difficultyPreset: 'easy',
    },
  };
  return proj;
}

/** Asserts that hero never overlaps interior of any solid tile by > 1.5px */
function assertNoSolidPenetration(
  st: PlaythroughSimState,
  screenHb: { x: number; y: number; w: number; h: number },
  ctxLabel: string,
) {
  const hb = { ...screenHb, x: screenHb.x + st.scrollX };
  for (const tile of st.solidTiles) {
    if (!tile.isSolidActive) continue;
    const ox = Math.min(hb.x + hb.w, tile.x + tile.w) - Math.max(hb.x, tile.x);
    const oy = Math.min(hb.y + hb.h, tile.y + tile.h) - Math.max(hb.y, tile.y);
    assert.ok(
      ox <= 1.5 || oy <= 1.5,
      `${ctxLabel}: hero hitbox (${hb.x.toFixed(1)},${hb.y.toFixed(1)},${hb.w}x${hb.h}) penetrated active tile [${tile.col},${tile.row}] (${tile.x},${tile.y},${tile.w}x${tile.h}) by ${ox.toFixed(2)}x${oy.toFixed(2)}`,
    );
  }
}

test('Double cloud + adjacent stepped grass blocks: hero never lands on internal cloud seam or walks inside upper cloud row', () => {
  const sim = createPlaythroughHarness();
  try {
    // Reproduces the exact screenshot geometry with continuous stepped grass next to the double cloud:
    // Left 2-row static cloud at cols 1..4, rows 7..8 (top y=315, seam y=360, bottom y=405)
    // Adjacent grass at col 5 row 8 (top y=360, flush with internal cloud seam!) + col 6 row 8 + col 7 row 7
    const cells: TilemapCell[] = [];
    for (let c = 1; c <= 4; c++) {
      cells.push({ col: c, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:cloud-soft' });
      cells.push({ col: c, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:cloud-soft' });
    }
    cells.push({ col: 5, row: 8, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });
    cells.push({ col: 6, row: 8, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });
    cells.push({ col: 7, row: 7, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });

    // Case A: Walking LEFT from grass (col 6 -> col 5, top y=360) directly into side of double cloud (row 7, y=315..360)
    {
      const proj = makeTestProject(cells, { spawn: { col: 6, row: 7 } }); // stands on y=360
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
        showHitboxes: true,
      });
      try {
        sim.stepFrames(2, 16);
        assert.equal(eng.getState().playerY, 360);

        sim.dispatchKey('keydown', 'ArrowLeft');
        for (let f = 0; f < 40; f++) {
          sim.stepFrames(1, 16);
          const st = eng.getState();
          const hb = sim.drawnHeroRects[sim.drawnHeroRects.length - 1];
          assertNoSolidPenetration(st, hb, `Case A frame ${f}`);
          // Hero must NOT cross inside col 4 row 7 (right wall x=225) while at y=360
          assert.ok(
            hb.x + st.scrollX >= 224,
            `Frame ${f}: walking left at y=${st.playerY} must stay blocked outside cloud right wall x=225 (hitbox left=${(hb.x + st.scrollX).toFixed(1)})`,
          );
        }
        sim.dispatchKey('keyup', 'ArrowLeft');

        // Now jump left to climb onto the TOP of the double cloud (row 7 top -> y=315)
        sim.dispatchKey('keydown', 'ArrowLeft');
        eng.jump();
        let landedTop = false;
        for (let f = 0; f < 55; f++) {
          sim.stepFrames(1, 16);
          const st = eng.getState();
          const hb = sim.drawnHeroRects[sim.drawnHeroRects.length - 1];
          assertNoSolidPenetration(st, hb, `Case A jump frame ${f}`);
          if (st.isGrounded && st.playerY === 315 && st.playerX < 225) {
            landedTop = true;
            sim.dispatchKey('keyup', 'ArrowLeft');
          }
        }
        sim.dispatchKey('keyup', 'ArrowLeft');
        assert.equal(landedTop, true, 'Hero must jump cleanly onto top of double cloud (y=315), never internal seam (y=360)');
      } finally {
        eng.destroy();
      }
    }

    // Case B: Falling downward along left or right edge of double cloud while holding inward direction
    {
      const proj = makeTestProject(cells, { spawn: { col: 3, row: 6 } });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
        showHitboxes: true,
      });
      try {
        const st0 = eng.getState();
        // Start just right of col 4 (x=242), falling past row 7 (y=345) while holding Left toward internal seam y=360
        st0.playerX = 246;
        st0.playerY = 345;
        st0.playerVy = 60;
        st0.isGrounded = false;
        sim.dispatchKey('keydown', 'ArrowLeft');
        for (let f = 0; f < 20; f++) {
          sim.stepFrames(1, 20);
          const st = eng.getState();
          const hb = sim.drawnHeroRects[sim.drawnHeroRects.length - 1];
          assertNoSolidPenetration(st, hb, `Case B fall frame ${f}`);
          assert.ok(
            !(st.isGrounded && Math.abs(st.playerY - 360) < 1 && st.playerX < 225),
            `Hero must NEVER land on internal cloud seam y=360 inside upper cloud (x=${st.playerX}, y=${st.playerY})`,
          );
        }
        sim.dispatchKey('keyup', 'ArrowLeft');
      } finally {
        eng.destroy();
      }
    }
  } finally {
    sim.restore();
  }
});

test('Double-row moving cloud (spanCols=2): X-wall blocking, underside ceiling collision, descending push, and zero seam landing', () => {
  const sim = createPlaythroughHarness();
  try {
    const cells: TilemapCell[] = [
      // Ground floor cols 0..14 row 10 (y=450) -> 90px clearance below row 7 bottom (y=360) for 70px tall hero
      ...Array.from({ length: 15 }, (_, c) => ({
        col: c,
        row: 10,
        kind: 'solid' as const,
        category: 'surface' as const,
        ref: 'preset:tile:grass',
      })),
      // Adjacent static ledge cols 7..9 row 7 (top y=315, flush with moving cloud internal seam)
      { col: 7, row: 7, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 8, row: 7, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 9, row: 7, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      // 2x2 moving cloud at cols 4..5, rows 6..7 using spanCols=2 (col 5 cells omitted to test synthesis!)
      {
        col: 4,
        row: 6,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        spanCols: 2,
        anchorCol: 4,
        platformConfig: { type: 'moving', direction: 'right', distanceCells: 1, speedPxSec: 60 },
      },
      {
        col: 4,
        row: 7,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        spanCols: 2,
        anchorCol: 4,
        platformConfig: { type: 'moving', direction: 'right', distanceCells: 1, speedPxSec: 60 },
      },
    ];

    const proj = makeTestProject(cells, { cols: 16, spawn: { col: 5, row: 9 }, portal: { col: 14, row: 9 } });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      showHitboxes: true,
    });
    try {
      sim.stepFrames(2, 16);
      const mp0 = eng.getState().movingPlatforms[0];
      assert.ok(mp0, '2x2 moving cloud created');
      const row7Cells = mp0.cells.filter((c) => c.row === 7);
      assert.equal(row7Cells.length, 2, 'Both col 4 and synthesized col 5 row 7 cells exist');
      assert.ok(
        row7Cells.every((c) => c.neighbors?.top === true),
        'All bottom-row cells including synthesized spanCols=2 sibling must detect top neighbor',
      );

      // 1. Jump directly underneath the 2x2 moving cloud (floor row 10 y=450, cloud bottom = row 7 bottom y=360)
      eng.jump();
      let sawBonkOrClamp = false;
      for (let f = 0; f < 30; f++) {
        sim.stepFrames(1, 16);
        const st = eng.getState();
        const hb = sim.drawnHeroRects[sim.drawnHeroRects.length - 1];
        if (hb.y >= 359.5 && hb.y <= 363) sawBonkOrClamp = true;
        assert.ok(
          hb.y >= 359.5,
          `Frame ${f}: jumping under double moving cloud must bonk underside y=360 (head y=${hb.y.toFixed(1)})`,
        );
        assert.ok(
          !(st.isGrounded && st.ridingPlatformId && Math.abs(st.playerY - 315) < 2),
          `Frame ${f}: hero must never land on internal moving cloud seam y=315`,
        );
      }
      assert.equal(sawBonkOrClamp, true, 'Hero jump reached underside y=360 and stopped cleanly at ceiling');

      // 2. Stand on row 7 ledge (cols 7..9 -> x=315..450, y=315) and walk LEFT directly into the 2x2 moving cloud (right edge <= 315)
      {
        const stInit = eng.getState();
        stInit.playerX = 365;
        stInit.playerY = 315;
        stInit.playerVx = 0;
        stInit.playerVy = 0;
        stInit.isGrounded = true;
      }
      sim.dispatchKey('keydown', 'ArrowLeft');
      for (let f = 0; f < 45; f++) {
        sim.stepFrames(1, 16);
        const st = eng.getState();
        const mp = st.movingPlatforms[0];
        const hb = sim.drawnHeroRects[sim.drawnHeroRects.length - 1];
        const mpRightEdge = mp.x + mp.w;
        assert.ok(
          hb.x + st.scrollX >= mpRightEdge - 2,
          `Frame ${f}: walking left into side of double moving cloud must block at right face ${mpRightEdge.toFixed(1)} (hitbox left=${(hb.x + st.scrollX).toFixed(1)}, y=${st.playerY.toFixed(1)})`,
        );
      }
      sim.dispatchKey('keyup', 'ArrowLeft');
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Corner landing & frame-spike physics: hero never flies off 1-tile platform on release and never tunnels at dt=50ms', () => {
  const sim = createPlaythroughHarness();
  try {
    // Island platforms: 1-tile landing pads + high-speed fall onto spring pad & 1-tile roof
    const cells: TilemapCell[] = [
      { col: 2, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
      { col: 3, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
      // Isolated 1-tile platform at col 6, row 8 (x=270..315, top y=360)
      { col: 6, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:plat-small' },
      // Isolated 1-tile spring & floor at col 10, row 9..10
      { col: 10, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 10, row: 9, kind: 'spring', category: 'object', ref: 'preset:tile:obj-spring' },
    ];
    const proj = makeTestProject(cells, { cols: 16, spawn: { col: 3, row: 8 }, portal: { col: 13, row: 9 } });

    // 1. Landing on leading edge of 1-tile platform at fast horizontal speed (moveDir=0 on touchdown) must stay on platform
    {
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const st0 = eng.getState();
        st0.playerX = 266; // left corner of col 6 (x=270..315)
        st0.playerY = 342;
        st0.playerVx = 310;
        st0.playerVy = 260;
        st0.isGrounded = false;
        sim.stepFrames(35, 16);
        const st = eng.getState();
        assert.equal(st.isGrounded, true, 'Hero landing on 1-tile platform corner without held key must settle grounded');
        assert.equal(st.playerY, 360, 'Hero must rest on 1-tile platform top y=360');
        assert.ok(
          st.playerX >= 270 && st.playerX <= 315,
          `Hero must remain atop 1-tile platform [270..315] instead of sliding/flying off (x=${st.playerX.toFixed(1)})`,
        );
      } finally {
        eng.destroy();
      }
    }

    // 2. High-dt (50ms) fast fall from high altitude onto 1-tile platform AND spring pad (zero tunneling)
    {
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const st0 = eng.getState();
        st0.playerX = 292.5;
        st0.playerY = 90;
        st0.playerVy = 950;
        st0.isGrounded = false;
        sim.stepFrames(15, 50); // 50ms frame spikes!
        const st = eng.getState();
        assert.equal(st.lives, 3, 'Fast fall at 50ms dt must not tunnel through 1-tile platform');
        assert.equal(st.isGrounded, true);
        assert.equal(st.playerY, 360);

        // Now fast-fall onto spring at col 10 row 9 (x=472.5, y=414..450)
        st.playerX = 472.5;
        st.playerY = 120;
        st.playerVy = 950;
        st.isGrounded = false;
        let bouncedUp = false;
        for (let f = 0; f < 12; f++) {
          sim.stepFrames(1, 50);
          if (eng.getState().playerVy < -700) {
            bouncedUp = true;
            break;
          }
        }
        assert.equal(bouncedUp, true, 'Fast fall at 50ms dt must trigger spring bounce without tunneling through');
      } finally {
        eng.destroy();
      }
    }
  } finally {
    sim.restore();
  }
});

test('Full playthrough simulation: double cloud, stairs, horizontal/vertical moving clouds, breakable bridge, checkpoint, and spring to portal victory', () => {
  const sim = createPlaythroughHarness();
  try {
    // Rich obstacle course from col 1 -> col 27:
    // - cols 1..4 row 10: start ground
    // - cols 4..6 rows 7..8: double cloud overlooking start (hero jumps onto row 7 top or climbs stairs)
    // - cols 5..8 row 9: step-up grass into col 9..11 row 8 (gap at 7..8? Let's keep playable pit-jumps!)
    //   * cols 1..5 row 10: ground
    //   * cols 6..8 rows 8..9: double cloud obstacle (hero must jump ONTO row 8 y=360, not enter row 9 seam)
    //   * cols 10..11 row 8: horizontal moving cloud (x: 450..540, dist 2 -> reaches cols 12..13)
    //   * cols 14..15 row 8: breakable bridge + checkpoint at col 15 row 7
    //   * cols 16..18 row 9: island with spring at col 18 row 8
    //   * cols 20..25 row 6: high sky bridge + portal at col 24 row 5
    const cells: TilemapCell[] = [];
    for (let c = 0; c <= 5; c++) {
      cells.push({ col: c, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });
      cells.push({ col: c, row: 11, kind: 'solid', category: 'surface', ref: 'preset:tile:dirt' });
    }
    // Double cloud cols 6..8 rows 8..9
    for (let c = 6; c <= 8; c++) {
      cells.push({ col: c, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:cloud-soft' });
      cells.push({ col: c, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:cloud-soft' });
    }
    // Moving cloud at col 10 row 8 (spanCols 2 -> cols 10..11, moves right 2 cells to 12..13)
    cells.push({
      col: 10,
      row: 8,
      kind: 'solid',
      category: 'platform',
      ref: 'preset:tile:cloud-moving',
      spanCols: 2,
      anchorCol: 10,
      platformConfig: { type: 'moving', direction: 'right', distanceCells: 2, speedPxSec: 90 },
    });
    // Breakable 2-tile bridge at cols 14..15 row 8 + solid safe pad cols 16..18 row 8
    cells.push({
      col: 14,
      row: 8,
      kind: 'solid',
      category: 'platform',
      ref: 'preset:tile:plat-breakable',
      spanCols: 2,
      anchorCol: 14,
      platformConfig: { type: 'breakable', breakDelaySec: 0.7, respawnDelaySec: 2.0 },
    });
    for (let c = 16; c <= 20; c++) {
      cells.push({ col: c, row: 9, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' });
    }
    cells.push({ col: 18, row: 8, kind: 'checkpoint', category: 'object', ref: 'preset:tile:obj-checkpoint' });
    cells.push({ col: 20, row: 8, kind: 'spring', category: 'object', ref: 'preset:tile:obj-spring' });
    // High sky terrace cols 22..27 row 6, portal at col 26 row 5
    for (let c = 22; c <= 27; c++) {
      cells.push({ col: c, row: 6, kind: 'solid', category: 'platform', ref: 'preset:tile:cloud-soft' });
    }

    const proj = makeTestProject(cells, {
      cols: 29,
      spawn: { col: 2, row: 9 },
      portal: { col: 26, row: 5 },
      moveSpeedPxSec: 280,
      jumpVelocityPxSec: 740,
    });

    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
      showHitboxes: true,
    });

    try {
      sim.stepFrames(2, 16);
      sim.dispatchKey('keydown', 'ArrowRight');

      let prevGroundY = eng.getState().playerY;
      let sawCheckpoint = false;
      let maxReachedX = 0;
      let holdingRight = true;

      for (let f = 0; f < 550; f++) {
        const stBefore = eng.getState();
        if (stBefore.mode === 'victory') break;

        const mp = stBefore.movingPlatforms[0];
        // Pause briefly before jumping from double cloud (x=385..405) if moving cloud is far away
        const needWaitOnCloud =
          stBefore.isGrounded &&
          !stBefore.ridingPlatformId &&
          stBefore.playerY === 360 &&
          stBefore.playerX >= 375 &&
          stBefore.playerX <= 405 &&
          mp &&
          mp.x > 495;
        // Release Right mid-air once aligned over the moving cloud or breakable bridge so bot drops cleanly onto top surface
        const overMovingCloudInAir =
          !stBefore.isGrounded &&
          mp &&
          stBefore.playerX >= mp.x + 25 &&
          stBefore.playerX <= mp.x + mp.w - 15 &&
          stBefore.playerX < 590;
        const overBreakableInAir =
          !stBefore.isGrounded &&
          stBefore.playerX >= 655 &&
          stBefore.playerX <= 705;
        // Wait near center of moving cloud until it nears right transfer zone (mp.x >= 525)
        const needWaitOnMp =
          stBefore.isGrounded &&
          Boolean(stBefore.ridingPlatformId) &&
          mp &&
          mp.x < 525 &&
          stBefore.playerX >= mp.x + 35;
        const reachedPortalX = stBefore.playerX >= 26 * 45 + 20 && stBefore.playerY <= 275;
        const wantRight = !(needWaitOnCloud || overMovingCloudInAir || overBreakableInAir || needWaitOnMp || reachedPortalX);
        if (wantRight && !holdingRight) {
          sim.dispatchKey('keydown', 'ArrowRight');
          holdingRight = true;
        } else if (!wantRight && holdingRight) {
          sim.dispatchKey('keyup', 'ArrowRight');
          holdingRight = false;
        }

        // Smart bot jump triggers at ledges/gaps/walls
        const shouldJump =
          stBefore.isGrounded &&
          wantRight &&
          (
            // Jump onto double cloud from col 4..5
            (stBefore.playerX >= 210 && stBefore.playerX <= 265 && stBefore.playerY >= 445) ||
            // Jump from double cloud col 8 (x=360..405) onto moving cloud
            (stBefore.playerX >= 380 && stBefore.playerX <= 406 && stBefore.playerY === 360) ||
            // Jump off moving cloud when near right transfer zone onto breakable bridge (cols 14..15)
            (stBefore.ridingPlatformId && mp && mp.x >= 525 && stBefore.playerX >= 585)
          );

        if (shouldJump) {
          eng.jump();
        }

        sim.stepFrames(1, 16);
        const st = eng.getState();
        const hb = sim.drawnHeroRects[sim.drawnHeroRects.length - 1];
        assertNoSolidPenetration(st, hb, `Playthrough frame ${f}`);

        // Never land on internal seam row 9 inside double cloud cols 6..8 (x=270..405, y=405)
        assert.ok(
          !(st.isGrounded && Math.abs(st.playerY - 405) < 1 && st.playerX >= 270 && st.playerX <= 405),
          `Frame ${f}: bot landed on internal cloud seam at (${st.playerX.toFixed(1)}, ${st.playerY})`,
        );

        if (st.activeCheckpointId) sawCheckpoint = true;
        maxReachedX = Math.max(maxReachedX, st.playerX);
        prevGroundY = st.playerY;
      }

      sim.dispatchKey('keyup', 'ArrowRight');
      const finalSt = eng.getState();
      assert.equal(
        sawCheckpoint,
        true,
        `Playthrough bot must activate checkpoint (mode=${finalSt.mode}, x=${finalSt.playerX.toFixed(1)}, y=${finalSt.playerY.toFixed(1)}, lives=${finalSt.lives}, maxX=${maxReachedX.toFixed(1)})`,
      );
      assert.equal(
        finalSt.mode,
        'victory',
        `Playthrough bot must reach finish portal without falling/clipping (mode=${finalSt.mode}, x=${finalSt.playerX.toFixed(1)}, y=${finalSt.playerY.toFixed(1)}, maxX=${maxReachedX.toFixed(1)}, prevY=${prevGroundY})`,
      );
      assert.equal(finalSt.lives, 3, 'Clean playthrough must finish with all 3 lives intact');
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Checkpoint respawn restores collapsed breakable bridge so player is never soft-locked after falling', () => {
  const sim = createPlaythroughHarness();
  try {
    const cells: TilemapCell[] = [
      { col: 1, row: 9, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 2, row: 9, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 2, row: 8, kind: 'checkpoint', category: 'object', ref: 'preset:tile:obj-checkpoint' },
      {
        col: 3,
        row: 9,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:plat-breakable',
        spanCols: 2,
        anchorCol: 3,
        platformConfig: { type: 'breakable', breakDelaySec: 0.2, respawnDelaySec: 8.0 },
      },
    ];
    const proj = makeTestProject(cells, { cols: 12, spawn: { col: 1, row: 8 }, portal: { col: 10, row: 8 } });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      sim.stepFrames(2, 16);
      // Walk onto checkpoint & breakable bridge, wait for bridge to collapse and hero to fall into pit
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(18, 20);
      sim.dispatchKey('keyup', 'ArrowRight');
      assert.ok(Boolean(eng.getState().activeCheckpointId), 'Checkpoint activated');

      // Wait until breakable bridge goes 'gone' and hero respawns at checkpoint with 2 lives
      for (let f = 0; f < 100; f++) {
        sim.stepFrames(1, 20);
        if (eng.getState().lives === 2) break;
      }
      const afterRespawn = eng.getState();
      assert.equal(afterRespawn.lives, 2, 'Hero respawned at checkpoint after falling through collapsed bridge');
      const breakableTiles = afterRespawn.solidTiles.filter((t) => t.platformType === 'breakable');
      assert.equal(breakableTiles.length, 2);
      assert.ok(
        breakableTiles.every((t) => t.platState === 'intact' && t.isSolidActive),
        'All breakable bridge segments must be immediately restored intact on checkpoint respawn',
      );
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});
