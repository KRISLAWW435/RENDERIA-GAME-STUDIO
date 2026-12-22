import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import type { PhysicsDiagnosticsSnapshot } from '../src/engine/gameRuntime.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
} from '../src/storage/projectFactory.ts';
import type { TilemapCell } from '../src/types/project.ts';

interface SimEngine {
  jump: () => void;
  getState: () => {
    mode: string;
    playerX: number;
    playerY: number;
    playerVx: number;
    playerVy: number;
    isGrounded: boolean;
    lives: number;
    animState: string;
    facing: number;
    ridingPlatformId: string | null;
    scrollX: number;
  };
  getPhysicsDiagnostics: () => PhysicsDiagnosticsSnapshot;
  setShowHitboxes: (v: boolean) => void;
  respawnAtCheckpoint: (preserveHitState?: boolean) => void;
  destroy: () => void;
}

interface MockSpriteSpec {
  width: number;
  height: number;
  drawPixels?: (rgba: Uint8ClampedArray, w: number, h: number) => void;
}

function createDecoupledPhysicsHarness(spriteSpecs: Record<string, MockSpriteSpec> = {}) {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const recordedHitboxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  const recordedFootBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  const assetUrls: Record<string, string> = {};
  for (const key of Object.keys(spriteSpecs)) {
    assetUrls[key] = key;
  }

  class MockImage {
    complete = true;
    naturalWidth = 128;
    naturalHeight = 128;
    _src = '';
    spec?: MockSpriteSpec;
    get src() {
      return this._src;
    }
    set src(val: string) {
      this._src = val;
      const spec = spriteSpecs[val];
      if (spec) {
        this.spec = spec;
        this.naturalWidth = spec.width;
        this.naturalHeight = spec.height;
        this.complete = true;
      } else {
        this.complete = false;
        this.naturalWidth = 0;
        this.naturalHeight = 0;
      }
    }
  }

  function create2dContext() {
    let lastDrawnSprite: MockImage | null = null;
    const ctxObj: Record<string, unknown> = {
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
      clearRect() {
        lastDrawnSprite = null;
      },
      fillRect() {},
      strokeRect(x: number, y: number, w: number, h: number) {
        if (ctxObj.strokeStyle === 'rgba(32, 181, 167, 0.95)') {
          recordedHitboxes.push({ x, y, w, h });
        } else if (ctxObj.strokeStyle === 'rgba(236, 72, 153, 0.98)') {
          recordedFootBoxes.push({ x, y, w, h });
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
      fillText() {},
      setLineDash() {},
      measureText: (t: string) => ({ width: String(t || '').length * 7 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      drawImage(img: unknown) {
        if (img instanceof MockImage) {
          lastDrawnSprite = img;
        }
      },
      getImageData(_x: number, _y: number, w: number, h: number) {
        const safeW = Math.max(1, Math.floor(w));
        const safeH = Math.max(1, Math.floor(h));
        const rgba = new Uint8ClampedArray(safeW * safeH * 4);
        if (lastDrawnSprite?.spec?.drawPixels) {
          lastDrawnSprite.spec.drawPixels(rgba, safeW, safeH);
        } else {
          for (let py = Math.floor(safeH * 0.1); py < Math.floor(safeH * 0.9); py++) {
            for (let px = Math.floor(safeW * 0.25); px < Math.floor(safeW * 0.75); px++) {
              const idx = (py * safeW + px) * 4;
              rgba[idx] = 200;
              rgba[idx + 1] = 120;
              rgba[idx + 2] = 60;
              rgba[idx + 3] = 255;
            }
          }
        }
        return { data: rgba };
      },
    };
    return ctxObj;
  }

  const mockCanvas: Record<string, unknown> = {
    width: 960,
    height: 540,
    clientWidth: 960,
    clientHeight: 540,
    addEventListener(type: string, cb: (e: unknown) => void) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      if (listeners[type]) listeners[type] = listeners[type].filter((fn) => fn !== cb);
    },
  };
  mockCanvas.getContext = () => create2dContext();

  let nowMs = 0;
  let nextRafId = 1;
  const rafCallbacks = new Map<number, (t: number) => void>();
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
    createElement() {
      const c: { width: number; height: number; getContext?: () => Record<string, unknown> } = {
        width: 128,
        height: 128,
      };
      c.getContext = () => create2dContext();
      return c;
    },
  };
  g.performance = { now: () => nowMs };
  g.requestAnimationFrame = (cb: (t: number) => void) => {
    const id = nextRafId++;
    rafCallbacks.set(id, cb);
    return id;
  };
  g.cancelAnimationFrame = (id: number) => {
    rafCallbacks.delete(id);
  };
  g.Image = MockImage;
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
    createRunnerEngine: (opts: Record<string, unknown>) => SimEngine;
  };

  return {
    engineNs,
    mockCanvas,
    assetUrls,
    recordedHitboxes,
    recordedFootBoxes,
    stepFrames(count: number, dtMs = 16) {
      for (let i = 0; i < count; i++) {
        nowMs += dtMs;
        const pending = Array.from(rafCallbacks.entries());
        for (const [id, cb] of pending) {
          rafCallbacks.delete(id);
          cb(nowMs);
        }
      }
    },
    dispatchKey(type: 'keydown' | 'keyup', code: string) {
      for (const cb of [...(listeners[type] || [])]) {
        cb({ code, preventDefault() {} });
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

function makePlatformerProject(cells: TilemapCell[], spawn: { col: number; row: number }, charScale = 1) {
  const proj = createNewProject('Tester', 'Platform Support Test');
  const baseMap = buildDefaultPlatformerTilemap('forest');
  proj.runnerGame.character.scale = charScale;
  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: {
      ...baseMap,
      cols: 40,
      rows: 12,
      tileSize: 45,
      spawn,
      portal: { col: 36, row: 9 },
      cells,
      decorCells: [],
    },
  };
  return proj;
}

function paintRect(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  x0Frac: number,
  y0Frac: number,
  x1Frac: number,
  y1Frac: number,
) {
  const x0 = Math.max(0, Math.floor(w * x0Frac));
  const y0 = Math.max(0, Math.floor(h * y0Frac));
  const x1 = Math.min(w - 1, Math.floor(w * x1Frac));
  const y1 = Math.min(h - 1, Math.floor(h * y1Frac));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = 228;
      rgba[idx + 1] = 110;
      rgba[idx + 2] = 48;
      rgba[idx + 3] = 255;
    }
  }
}

test('Scene A: Single platform walk left/right, slow approach, stop near edges, and crisp left/right drop', () => {
  const sim = createDecoupledPhysicsHarness();
  try {
    // Platform cols 5..7 row 8 => x = 225..360, y = 360
    const cells: TilemapCell[] = [
      { col: 5, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:wood' },
      { col: 6, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:wood' },
      { col: 7, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:wood' },
    ];
    const proj = makePlatformerProject(cells, { col: 6, row: 7 });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: sim.assetUrls,
      initialState: 'playing',
    });

    try {
      // Walk to near right edge and stop cleanly on platform edge without sliding off
      sim.dispatchKey('keydown', 'ArrowRight');
      for (let i = 0; i < 40; i++) {
        sim.stepFrames(1, 10);
        if (eng.getState().playerX >= 332) break;
      }
      sim.dispatchKey('keyup', 'ArrowRight');
      for (let i = 0; i < 30; i++) {
        sim.stepFrames(1, 16);
      }
      const nearRight = eng.getState();
      assert.ok(nearRight.playerX > 335 && nearRight.playerX <= 363, `Stopped near right edge at x=${nearRight.playerX}`);
      assert.equal(nearRight.isGrounded, true, `Hero at x=${nearRight.playerX} must stay grounded over right edge x=360`);

      // Walk cleanly off right edge past x=363 -> must lose ground promptly right at edge
      sim.dispatchKey('keydown', 'ArrowRight');
      let fellRightAt: number | null = null;
      for (let i = 0; i < 30; i++) {
        sim.stepFrames(1, 10);
        const st = eng.getState();
        if (!st.isGrounded && st.playerVy > 0) {
          fellRightAt = st.playerX;
          break;
        }
      }
      sim.dispatchKey('keyup', 'ArrowRight');
      assert.ok(fellRightAt !== null && fellRightAt > 360 && fellRightAt <= 382, `Right edge fall at x=${fellRightAt}`);

      // Respawn on col 6 and walk off left edge (x = 225)
      eng.respawnAtCheckpoint(false);
      sim.dispatchKey('keydown', 'ArrowLeft');
      let fellLeftAt: number | null = null;
      for (let i = 0; i < 60; i++) {
        sim.stepFrames(1, 10);
        const st = eng.getState();
        if (!st.isGrounded && st.playerVy > 0) {
          fellLeftAt = st.playerX;
          break;
        }
      }
      sim.dispatchKey('keyup', 'ArrowLeft');
      assert.ok(fellLeftAt !== null && fellLeftAt < 225 && fellLeftAt >= 203, `Left edge fall at x=${fellLeftAt}`);
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Scene B: Platform-to-platform jump and trailing/leading corner landing on 1x1 platforms', () => {
  const sim = createDecoupledPhysicsHarness();
  try {
    // Ground col 1..3 row 9, plus elevated 1x1 chest platforms at (5,8) and (8,7)
    const cells: TilemapCell[] = [
      { col: 1, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
      { col: 2, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
      { col: 3, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
      { col: 5, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:wood' },
      { col: 8, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:wood' },
    ];
    const proj = makePlatformerProject(cells, { col: 2, row: 8 });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: sim.assetUrls,
      initialState: 'playing',
    });

    try {
      // Run right until col 3 edge (x ~ 160), jump toward 1x1 chest (5,8) at x=225..270, release above chest to land on top
      sim.dispatchKey('keydown', 'ArrowRight');
      for (let i = 0; i < 30; i++) {
        sim.stepFrames(1, 12);
        if (eng.getState().playerX >= 160) break;
      }
      eng.jump();
      let landedChest1 = false;
      let releasedAir1 = false;
      for (let i = 0; i < 80; i++) {
        sim.stepFrames(1, 12);
        const st = eng.getState();
        if (!releasedAir1 && st.playerX >= 220) {
          sim.dispatchKey('keyup', 'ArrowRight');
          releasedAir1 = true;
        }
        const d = eng.getPhysicsDiagnostics();
        if (d.isGrounded && d.standingPlatformId === 'tile:5,8') {
          landedChest1 = true;
          sim.dispatchKey('keyup', 'ArrowRight');
          break;
        }
      }
      assert.equal(landedChest1, true, 'Hero must jump from platform edge and land cleanly on 1x1 chest at col 5, row 8');

      // Now jump from chest 1 (5,8) to chest 2 (8,7) at x=360..405
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(3, 12);
      eng.jump();
      let landedChest2 = false;
      let releasedAir2 = false;
      for (let i = 0; i < 90; i++) {
        sim.stepFrames(1, 12);
        const st = eng.getState();
        if (!releasedAir2 && st.playerX >= 352) {
          sim.dispatchKey('keyup', 'ArrowRight');
          releasedAir2 = true;
        }
        const d = eng.getPhysicsDiagnostics();
        if (d.isGrounded && d.standingPlatformId === 'tile:8,7') {
          landedChest2 = true;
          sim.dispatchKey('keyup', 'ArrowRight');
          break;
        }
      }
      assert.equal(landedChest2, true, 'Hero must jump from 1x1 chest (5,8) and land cleanly on 1x1 chest (8,7)');
      sim.stepFrames(10, 16);
      assert.equal(eng.getState().isGrounded, true, 'Hero must remain stably grounded after landing on 1x1 chest');
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Scene C & D: Hitbox and foot support remain proportional across 0.7x/1.0x/1.4x scales and invariant across disparate animation frame sizes', () => {
  const disparateSprites: Record<string, MockSpriteSpec> = {
    'hero:idle': {
      width: 128,
      height: 128,
      drawPixels: (rgba, w, h) => paintRect(rgba, w, h, 0.35, 0.1, 0.65, 0.95),
    },
    'hero:run0': {
      width: 256,
      height: 192,
      drawPixels: (rgba, w, h) => paintRect(rgba, w, h, 0.1, 0.08, 0.9, 0.96),
    },
    'hero:jump': {
      width: 180,
      height: 240,
      drawPixels: (rgba, w, h) => paintRect(rgba, w, h, 0.05, 0.05, 0.95, 0.94),
    },
    'hero:fall': {
      width: 220,
      height: 220,
      drawPixels: (rgba, w, h) => paintRect(rgba, w, h, 0.08, 0.08, 0.92, 0.95),
    },
    'hero:attack': {
      width: 320,
      height: 180,
      drawPixels: (rgba, w, h) => paintRect(rgba, w, h, 0.2, 0.1, 0.98, 0.95),
    },
  };

  const sim = createDecoupledPhysicsHarness(disparateSprites);
  try {
    const cells: TilemapCell[] = Array.from({ length: 12 }, (_, col) => ({
      col,
      row: 9,
      kind: 'solid' as const,
      category: 'surface' as const,
      ref: 'preset:tile:grass',
    }));

    const boxesByScale: Record<number, { w: number; h: number; supportHalf: number }> = {};
    for (const scale of [0.7, 1.0, 1.4]) {
      const proj = makePlatformerProject(cells, { col: 4, row: 8 }, scale);
      proj.runnerGame.character.poses = {
        idle: 'hero:idle',
        runA: 'hero:run0',
        runB: 'hero:run0',
        jump: 'hero:jump',
        fall: 'hero:fall',
        attack: 'hero:attack',
      };
      proj.runnerGame.character.runFrames = ['hero:run0'];
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: sim.assetUrls,
        initialState: 'playing',
      });
      try {
        sim.stepFrames(3, 16);
        const idleDiag = eng.getPhysicsDiagnostics();
        boxesByScale[scale] = {
          w: idleDiag.hitbox.w,
          h: idleDiag.hitbox.h,
          supportHalf: idleDiag.footSupportBox.halfW,
        };

        // Switch into run, jump, fall, attack and verify hitbox size & foot support NEVER drift
        sim.dispatchKey('keydown', 'ArrowRight');
        sim.stepFrames(5, 16);
        const runDiag = eng.getPhysicsDiagnostics();
        assert.equal(runDiag.animState, 'run');
        assert.equal(runDiag.hitbox.w, idleDiag.hitbox.w, 'Run pose keeps exact physical hitbox width');
        assert.equal(runDiag.hitbox.h, idleDiag.hitbox.h, 'Run pose keeps exact physical hitbox height');
        assert.equal(runDiag.footSupportBox.halfW, idleDiag.footSupportBox.halfW, 'Run pose keeps exact foot support width');

        eng.jump();
        sim.stepFrames(3, 16);
        const jumpDiag = eng.getPhysicsDiagnostics();
        assert.equal(jumpDiag.animState, 'jump');
        assert.equal(jumpDiag.hitbox.w, idleDiag.hitbox.w, 'Jump pose keeps exact physical hitbox width');
        assert.equal(jumpDiag.hitbox.h, idleDiag.hitbox.h, 'Jump pose keeps exact physical hitbox height');

        sim.dispatchKey('keydown', 'KeyJ');
        sim.stepFrames(1, 16);
        const atkDiag = eng.getPhysicsDiagnostics();
        assert.equal(atkDiag.hitbox.w, idleDiag.hitbox.w, 'Attack pose keeps exact physical hitbox width');

        sim.dispatchKey('keyup', 'ArrowRight');
        sim.dispatchKey('keyup', 'KeyJ');
      } finally {
        eng.destroy();
      }
    }

    assert.ok(boxesByScale[1.4].w > boxesByScale[1.0].w && boxesByScale[1.0].w > boxesByScale[0.7].w);
    assert.ok(boxesByScale[1.4].h > boxesByScale[1.0].h && boxesByScale[1.0].h > boxesByScale[0.7].h);
    assert.ok(boxesByScale[1.4].w / boxesByScale[0.7].w >= 1.2, 'Hitbox width scales monotonically with clamped physWScale');
    assert.ok(Math.abs(boxesByScale[1.4].h / boxesByScale[0.7].h - 2) <= 0.1, 'Hitbox height scales linearly with scale');
  } finally {
    sim.restore();
  }
});

test('Scene E: Fox hero with massive low fluffy tail & wide arms keeps body feet centered on 1x1 chests and tail gives zero phantom support', () => {
  // Narrow torso + boots at x=0.58..0.80 (center x~0.69), huge low fluffy tail filling x=0.05..0.57 down to bottom y=0.92!
  const foxTailDraw = (rgba: Uint8ClampedArray, w: number, h: number) => {
    paintRect(rgba, w, h, 0.58, 0.08, 0.80, 0.94);
    paintRect(rgba, w, h, 0.05, 0.48, 0.57, 0.92);
  };
  const foxWideJumpDraw = (rgba: Uint8ClampedArray, w: number, h: number) => {
    paintRect(rgba, w, h, 0.50, 0.10, 0.72, 0.94);
    paintRect(rgba, w, h, 0.04, 0.30, 0.49, 0.88);
    paintRect(rgba, w, h, 0.73, 0.25, 0.94, 0.46);
  };

  const simFox = createDecoupledPhysicsHarness({
    'fox:idle': { width: 160, height: 160, drawPixels: foxTailDraw },
    'fox:run': { width: 160, height: 160, drawPixels: foxTailDraw },
    'fox:jump': { width: 180, height: 180, drawPixels: foxWideJumpDraw },
    'fox:fall': { width: 180, height: 180, drawPixels: foxWideJumpDraw },
  });

  try {
    // 1x1 chest at col 4 row 8 (x = 180..225)
    const cells: TilemapCell[] = [
      { col: 4, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:wood' },
    ];

    const projPlain = makePlatformerProject(cells, { col: 4, row: 7 });
    const projFox = makePlatformerProject(cells, { col: 4, row: 7 });
    projFox.runnerGame.character.poses = {
      idle: 'fox:idle',
      runA: 'fox:run',
      runB: 'fox:run',
      jump: 'fox:jump',
      fall: 'fox:fall',
    };
    projFox.runnerGame.character.runFrames = ['fox:run'];

    const engPlain = simFox.engineNs.createRunnerEngine({
      canvas: simFox.mockCanvas,
      config: projPlain.runnerGame,
      assetUrls: simFox.assetUrls,
      initialState: 'playing',
    });
    const engFox = simFox.engineNs.createRunnerEngine({
      canvas: simFox.mockCanvas,
      config: projFox.runnerGame,
      assetUrls: simFox.assetUrls,
      initialState: 'playing',
    });

    try {
      simFox.stepFrames(4, 12);
      const diagPlain = engPlain.getPhysicsDiagnostics();
      const diagFox = engFox.getPhysicsDiagnostics();

      // 1. Physical hitbox and foot support must be 100% identical despite fluffy tail!
      assert.deepEqual(diagFox.hitbox, diagPlain.hitbox, 'Tail sprite must never inflate physical hitbox');
      assert.deepEqual(diagFox.footSupportBox, diagPlain.footSupportBox, 'Tail sprite must never widen foot support box');

      // 2. Visual sprite rect overlaps playerX cleanly without inflating hitbox/support
      const vr = diagFox.spriteRect;
      assert.ok(vr !== null && vr.w > 0 && vr.h > 0, 'Fox visual sprite rect must be recorded');
      assert.ok(
        vr.x <= diagFox.playerX && vr.x + vr.w >= diagFox.playerX,
        `Fox visual rect [${vr.x.toFixed(1)}, ${(vr.x + vr.w).toFixed(1)}] must cover playerX (${diagFox.playerX.toFixed(1)})`,
      );

      // 3. Walk fox right past chest right edge (x = 225): tail still overhangs above chest (vr.x < 225),
      //    but once feet exit edge, fox MUST fall (no tail ledge support!)
      simFox.dispatchKey('keydown', 'ArrowRight');
      let foxFellAt: number | null = null;
      let plainFellAt: number | null = null;
      for (let i = 0; i < 40; i++) {
        simFox.stepFrames(1, 10);
        if (foxFellAt === null && !engFox.getState().isGrounded && engFox.getState().playerVy > 0) {
          foxFellAt = engFox.getState().playerX;
        }
        if (plainFellAt === null && !engPlain.getState().isGrounded && engPlain.getState().playerVy > 0) {
          plainFellAt = engPlain.getState().playerX;
        }
        if (foxFellAt !== null && plainFellAt !== null) break;
      }
      simFox.dispatchKey('keyup', 'ArrowRight');
      assert.equal(foxFellAt, plainFellAt, 'Fox with overhanging fluffy tail must fall at exact same edge X as plain hero');
      const postFallVr = engFox.getPhysicsDiagnostics().spriteRect;
      assert.ok(postFallVr && postFallVr.x < 225, 'Fox tail visually still trails near x=225 while feet have stepped off and fallen');
    } finally {
      engPlain.destroy();
      engFox.destroy();
    }
  } finally {
    simFox.restore();
  }
});

test('Scene F: Moving cloud ride + walk/jump off + abyss respawn safety & dev-only diagnostics gating', () => {
  const sim = createDecoupledPhysicsHarness();
  try {
    const cells: TilemapCell[] = [
      { col: 2, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
      {
        col: 4,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'horizontal', distanceCells: 3, speedPxSec: 65 },
      },
      {
        col: 5,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'horizontal', distanceCells: 3, speedPxSec: 65 },
      },
    ];
    const proj = makePlatformerProject(cells, { col: 4, row: 7 });

    // 1) Dev preview mode (allowPhysicsDiagnostics = true)
    const engDev = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: sim.assetUrls,
      initialState: 'playing',
      showHitboxes: true,
      allowPhysicsDiagnostics: true,
    });

    try {
      sim.stepFrames(15, 16);
      const rideDiag = engDev.getPhysicsDiagnostics();
      const rideState = engDev.getState();
      assert.equal(rideDiag.active, true);
      assert.equal(rideDiag.isGrounded, true, 'Hero stays grounded riding horizontally moving cloud');
      assert.ok(rideState.ridingPlatformId && rideDiag.standingPlatformId.startsWith('mp:'));
      assert.ok(sim.recordedHitboxes.length > 0 && sim.recordedFootBoxes.length > 0, 'Debug overlays render when showHitboxes + allowPhysicsDiagnostics are true');

      // Walk off moving cloud and let hero fall into abyss -> verify single life loss & clean respawn reset
      const livesBefore = engDev.getState().lives;
      sim.dispatchKey('keydown', 'ArrowRight');
      for (let i = 0; i < 160; i++) {
        sim.stepFrames(1, 16);
        if (engDev.getState().lives < livesBefore) {
          sim.dispatchKey('keyup', 'ArrowRight');
          break;
        }
      }
      const afterFall = engDev.getState();
      assert.equal(afterFall.lives, livesBefore - 1, 'Abyss fall must deduct exactly 1 life');
      assert.equal(afterFall.playerVx, 0, 'Respawn must zero horizontal velocity');
      assert.equal(afterFall.playerVy, 0, 'Respawn must zero vertical velocity');
      assert.equal(afterFall.ridingPlatformId, 'mpg-4,8', 'Respawn onto moving cloud spawn re-binds to reset cloud mpg-4,8');
      assert.equal(afterFall.isGrounded, true, 'Respawn on moving cloud spawn re-verifies real support');
      const postFallDiag = engDev.getPhysicsDiagnostics();
      assert.ok(postFallDiag.lastFallFramesSnapshot && postFallDiag.lastFallFramesSnapshot.length > 0, 'Dev diagnostics captures last pre-fall frames');
    } finally {
      engDev.destroy();
    }

    // 1b) Static spawn while riding a moving platform into abyss must clear stale ridingPlatformId to null on respawn
    const staticSpawnProj = makePlatformerProject(cells, { col: 2, row: 7 });
    const engStaticRespawn = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: staticSpawnProj.runnerGame,
      assetUrls: sim.assetUrls,
      initialState: 'playing',
    });
    try {
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(3, 16);
      engStaticRespawn.jump();
      let boardedCloud = false;
      for (let i = 0; i < 80; i++) {
        sim.stepFrames(1, 16);
        if (engStaticRespawn.getState().ridingPlatformId === 'mpg-4,8') {
          boardedCloud = true;
          break;
        }
      }
      assert.equal(boardedCloud, true, 'Hero jumps from static tile (2,8) and boards moving cloud mpg-4,8');
      const livesBeforeStatic = engStaticRespawn.getState().lives;
      for (let i = 0; i < 160; i++) {
        sim.stepFrames(1, 16);
        if (engStaticRespawn.getState().lives < livesBeforeStatic) {
          sim.dispatchKey('keyup', 'ArrowRight');
          break;
        }
      }
      const afterStaticRespawn = engStaticRespawn.getState();
      assert.equal(afterStaticRespawn.ridingPlatformId, null, 'Respawn onto static spawn must clear stale ridingPlatformId');
      assert.equal(afterStaticRespawn.isGrounded, true, 'Static spawn has solid support after respawn');
      assert.equal(afterStaticRespawn.playerVx, 0);
      assert.equal(afterStaticRespawn.playerVy, 0);
    } finally {
      engStaticRespawn.destroy();
    }

    // 2) Student / Standalone / Export mode (allowPhysicsDiagnostics = false): must block diagnostics & debug overlay even if showHitboxes passed
    sim.recordedHitboxes.length = 0;
    sim.recordedFootBoxes.length = 0;
    const engProd = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: sim.assetUrls,
      initialState: 'playing',
      showHitboxes: true,
      allowPhysicsDiagnostics: false,
    });
    try {
      engProd.setShowHitboxes(true);
      sim.stepFrames(5, 16);
      assert.equal(sim.recordedHitboxes.length, 0, 'Production/Export mode must NEVER draw debug hitboxes');
      assert.equal(sim.recordedFootBoxes.length, 0, 'Production/Export mode must NEVER draw debug foot support box');
      const prodDiag = engProd.getPhysicsDiagnostics();
      assert.equal(prodDiag.active, false);
      assert.equal(prodDiag.recentFrames.length, 0);
    } finally {
      engProd.destroy();
    }

    // 3) Verify HTML Export and StandaloneGamePlayer strictly disable physics diagnostics
    const htmlExportSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/storage/htmlExport.ts'), 'utf8');
    const standalonePlayerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/studio/StandaloneGamePlayer.tsx'), 'utf8');
    assert.equal(htmlExportSrc.includes('allowPhysicsDiagnostics: false'), true);
    assert.equal(standalonePlayerSrc.includes('allowDebugToggles={false}'), true);
  } finally {
    sim.restore();
  }
});
