import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport';
import { saveAssetBlob } from '../src/storage/indexeddb';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';
import { buildProjectZipBlob } from '../src/storage/zipExport';
import { inspectProjectZip } from '../src/storage/zipImport';
import {
  DEFAULT_VIRTUAL_SPRITE_SIZE,
  analyzeUploadedCharacterSpriteFile,
  clampCharacterSpriteSettings,
  computeOpaqueBoundsFromRgba,
  computeVirtualSpriteDrawRect,
} from '../src/utils/characterSprites';
import { analyzeCharacterRasterPixels } from '../src/utils/imageTechnicalCheck';
import { evaluateFourMotionsReadiness } from '../src/utils/stepGating';

interface DrawnSpriteCall {
  tag: string;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

interface MockSpriteDef {
  naturalWidth: number;
  naturalHeight: number;
  opaqueBox?: { x0: number; y0: number; x1: number; y1: number };
}

function setupRuntimeSim(spriteDefs: Record<string, MockSpriteDef>) {
  const g = globalThis as unknown as {
    document?: unknown;
    Image?: unknown;
    requestAnimationFrame?: (cb: (ts: number) => void) => number;
    cancelAnimationFrame?: (id: number) => void;
    performance?: { now: () => number };
    addEventListener?: (evt: string, fn: (e: unknown) => void) => void;
    removeEventListener?: (evt: string, fn: (e: unknown) => void) => void;
    RenderiaRunnerEngine?: {
      createRunnerEngine: (opts: Record<string, unknown>) => {
        startGame: (lvl?: number) => void;
        jump: () => void;
        attack: () => void;
        getState: () => Record<string, unknown>;
        destroy: () => void;
      };
    };
  };

  const prevDoc = g.document;
  const prevImg = g.Image;
  const prevRaf = g.requestAnimationFrame;
  const prevCancelRaf = g.cancelAnimationFrame;
  const prevPerf = g.performance;
  const prevAdd = g.addEventListener;
  const prevRem = g.removeEventListener;
  const prevEngine = g.RenderiaRunnerEngine;

  let nowMs = 100;
  let rafSeq = 1;
  const rafQueue = new Map<number, (ts: number) => void>();
  const keyListeners = new Map<string, Set<(e: unknown) => void>>();
  const drawnSprites: DrawnSpriteCall[] = [];
  const playerHitboxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  const snapshots: Array<Record<string, unknown>> = [];

  g.performance = { now: () => nowMs };
  g.requestAnimationFrame = (cb) => {
    const id = rafSeq++;
    rafQueue.set(id, cb);
    return id;
  };
  g.cancelAnimationFrame = (id) => {
    rafQueue.delete(id);
  };
  g.addEventListener = (evt, fn) => {
    const set = keyListeners.get(evt) || new Set();
    set.add(fn);
    keyListeners.set(evt, set);
  };
  g.removeEventListener = (evt, fn) => {
    keyListeners.get(evt)?.delete(fn);
  };

  class MockImage {
    src = '';
    complete = true;
    naturalWidth = 128;
    naturalHeight = 128;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    constructor() {
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      const self = this;
      return new Proxy(self, {
        set(target, prop, value) {
          (target as unknown as Record<string | symbol, unknown>)[prop] = value;
          if (prop === 'src' && typeof value === 'string') {
            const def = spriteDefs[value];
            if (def) {
              target.naturalWidth = def.naturalWidth;
              target.naturalHeight = def.naturalHeight;
            }
            target.complete = true;
          }
          return true;
        },
      });
    }
  }
  g.Image = MockImage;

  const createCtx = (ownerCanvas?: { _drawnImg?: MockImage | null; width: number; height: number }) => {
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
        if (String(ctx.strokeStyle).includes('32, 181, 167')) {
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
      scale() {},
      rotate() {},
      drawImage(img: MockImage, dx: number, dy: number, dw?: number, dh?: number) {
        if (ownerCanvas) ownerCanvas._drawnImg = img;
        if (img?.src && typeof dw === 'number' && typeof dh === 'number') {
          drawnSprites.push({ tag: img.src, dx, dy, dw, dh });
        }
      },
      fillText() {},
      measureText: (t: string) => ({ width: t.length * 8 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: (_x: number, _y: number, w: number, h: number) => {
        const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
        const img = ownerCanvas?._drawnImg;
        const def = img?.src ? spriteDefs[img.src] : undefined;
        if (def?.opaqueBox) {
          const sx = w / Math.max(1, def.naturalWidth);
          const sy = h / Math.max(1, def.naturalHeight);
          const bx0 = Math.max(0, Math.floor(def.opaqueBox.x0 * sx));
          const by0 = Math.max(0, Math.floor(def.opaqueBox.y0 * sy));
          const bx1 = Math.min(w - 1, Math.floor(def.opaqueBox.x1 * sx));
          const by1 = Math.min(h - 1, Math.floor(def.opaqueBox.y1 * sy));
          for (let py = by0; py <= by1; py++) {
            for (let px = bx0; px <= bx1; px++) {
              data[(py * w + px) * 4 + 3] = 255;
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

  g.document = {
    createElement: () => {
      const c = {
        width: 128,
        height: 128,
        _drawnImg: null as MockImage | null,
        getContext: () => createCtx(c),
      };
      return c;
    },
  };

  const mockCanvas = {
    width: 960,
    height: 540,
    getContext: () => createCtx(),
    addEventListener() {},
    removeEventListener() {},
  };

  new Function(STANDALONE_RUNNER_JS)();

  const stepFrames = (count: number, dtMs = 16) => {
    for (let i = 0; i < count; i++) {
      nowMs += dtMs;
      const batch = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of batch) cb(nowMs);
    }
  };

  const dispatchKey = (type: 'keydown' | 'keyup', code: string) => {
    const evt = { code, preventDefault() {} };
    for (const fn of keyListeners.get(type) || []) {
      fn(evt);
    }
  };

  return {
    engineNs: g.RenderiaRunnerEngine!,
    mockCanvas,
    drawnSprites,
    playerHitboxes,
    snapshots,
    stepFrames,
    dispatchKey,
    restore() {
      g.document = prevDoc;
      g.Image = prevImg;
      g.requestAnimationFrame = prevRaf;
      g.cancelAnimationFrame = prevCancelRaf;
      g.performance = prevPerf;
      g.addEventListener = prevAdd;
      g.removeEventListener = prevRem;
      g.RenderiaRunnerEngine = prevEngine;
    },
  };
}

function makeFlatPlatformerProject() {
  const proj = createNewProject('Лев', 'Спрайты Урок 3');
  const tm = buildDefaultPlatformerTilemap('forest', 'easy');
  tm.cols = 60;
  tm.rows = 12;
  tm.tileSize = 45;
  tm.cells = [];
  for (let col = 0; col < 60; col++) {
    tm.cells.push({
      col,
      row: 10,
      kind: 'solid',
      category: 'surface',
      ref: 'preset:tile:forest-ground',
    });
  }
  tm.spawn = { col: 3, row: 9 };
  tm.portal = { col: 57, row: 9 };
  proj.runnerGame.lives = 3;
  proj.runnerGame.levels = [
    {
      ...proj.runnerGame.levels[0],
      gameplayMode: 'platformer',
      tilemap: tm,
    },
  ];
  return proj;
}

test('Lesson 3 Stage 1 (Unit): unified virtual container preserves aspect, anchors feet, and keeps wide attack body height', () => {
  const targetH = 74;
  const maxW = 50;
  const anchorX = 240;
  const groundY = 450;

  // 256x256 idle sprite with symmetric transparent margins (128x192 hero inside)
  const r256 = computeVirtualSpriteDrawRect({
    srcW: 256,
    srcH: 256,
    bounds: { x: 64, y: 32, w: 128, h: 192, anchorXRatio: 0.5 },
    maxW,
    targetH,
    anchorX,
    groundY,
    animState: 'idle',
    virtualSize: DEFAULT_VIRTUAL_SPRITE_SIZE,
  });

  // 512x384 run sprite with generous horizontal padding (220x288 hero inside)
  const r512 = computeVirtualSpriteDrawRect({
    srcW: 512,
    srcH: 384,
    bounds: { x: 140, y: 48, w: 220, h: 288, anchorXRatio: 0.5 },
    maxW,
    targetH,
    anchorX,
    groundY,
    animState: 'run',
    virtualSize: DEFAULT_VIRTUAL_SPRITE_SIZE,
  });

  // 300x500 tall jump sprite (160x360 hero inside)
  const r300 = computeVirtualSpriteDrawRect({
    srcW: 300,
    srcH: 500,
    bounds: { x: 70, y: 60, w: 160, h: 360, anchorXRatio: 0.5 },
    maxW,
    targetH,
    anchorX,
    groundY,
    animState: 'jump',
    virtualSize: DEFAULT_VIRTUAL_SPRITE_SIZE,
  });

  // 512x384 wide Attack pose with extended weapon (380x288 hero+sword, anchor at left-foot 0.32)
  const rAttack = computeVirtualSpriteDrawRect({
    srcW: 512,
    srcH: 384,
    bounds: { x: 40, y: 48, w: 380, h: 288, anchorXRatio: 0.32 },
    maxW,
    targetH,
    anchorX,
    groundY,
    animState: 'attack',
    virtualSize: DEFAULT_VIRTUAL_SPRITE_SIZE,
  });

  // Proportional aspect ratio never distorts
  assert.ok(Math.abs(r256.w / r256.h - 256 / 256) < 0.001);
  assert.ok(Math.abs(r512.w / r512.h - 512 / 384) < 0.001);
  assert.ok(Math.abs(r300.w / r300.h - 300 / 500) < 0.001);
  assert.ok(Math.abs(rAttack.w / rAttack.h - 512 / 384) < 0.001);

  // Visual body height remains consistent (~74px) across all 4 disparate resolutions & wide attack
  assert.ok(Math.abs(r256.visualH - targetH) < 0.5);
  assert.ok(Math.abs(r512.visualH - targetH) < 0.5);
  assert.ok(Math.abs(r300.visualH - targetH) < 0.5);
  assert.ok(Math.abs(rAttack.visualH - targetH) < 0.5);

  // Bottom opaque edge always sits exactly on groundY
  assert.ok(Math.abs(r256.y + (32 + 192) * r256.scale - groundY) < 0.01);
  assert.ok(Math.abs(r512.y + (48 + 288) * r512.scale - groundY) < 0.01);
  assert.ok(Math.abs(r300.y + (60 + 360) * r300.scale - groundY) < 0.01);
  assert.ok(Math.abs(rAttack.y + (48 + 288) * rAttack.scale - groundY) < 0.01);

  // Verify RGBA opaque bounds & asymmetric foot anchor detection
  const w = 100;
  const h = 100;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Hero torso + foot at x=25..45, sword extending to x=85
  for (let y = 20; y < 85; y++) {
    for (let x = 25; x < 45; x++) {
      rgba[(y * w + x) * 4 + 3] = 255;
    }
  }
  for (let y = 40; y < 55; y++) {
    for (let x = 45; x < 85; x++) {
      rgba[(y * w + x) * 4 + 3] = 255;
    }
  }
  const ob = computeOpaqueBoundsFromRgba(rgba, w, h);
  assert.equal(ob.isEmpty, false);
  assert.equal(ob.x, 25);
  assert.equal(ob.y, 20);
  assert.equal(ob.w, 60);
  assert.equal(ob.h, 65);
  assert.ok(ob.anchorXRatio < 0.35, `Expected foot-biased anchorRatio < 0.35, got ${ob.anchorXRatio}`);
});

test('Lesson 3 Stage 1 (Runtime): invariant collider & ground anchor across 256x256 / 512x384 / 300x500 sprites and all 7 states', () => {
  const sim = setupRuntimeSim({
    'TAG_IDLE': { naturalWidth: 256, naturalHeight: 256, opaqueBox: { x0: 68, y0: 28, x1: 188, y1: 230 } },
    'TAG_RUN1': { naturalWidth: 512, naturalHeight: 384, opaqueBox: { x0: 150, y0: 40, x1: 360, y1: 340 } },
    'TAG_RUN2': { naturalWidth: 512, naturalHeight: 384, opaqueBox: { x0: 140, y0: 42, x1: 370, y1: 342 } },
    'TAG_RUN3': { naturalWidth: 512, naturalHeight: 384, opaqueBox: { x0: 160, y0: 38, x1: 350, y1: 338 } },
    'TAG_JUMP': { naturalWidth: 300, naturalHeight: 500, opaqueBox: { x0: 70, y0: 50, x1: 230, y1: 420 } },
    'TAG_FALL': { naturalWidth: 300, naturalHeight: 500, opaqueBox: { x0: 72, y0: 55, x1: 228, y1: 425 } },
    'TAG_ATK': { naturalWidth: 512, naturalHeight: 384, opaqueBox: { x0: 80, y0: 40, x1: 460, y1: 340 } },
    'TAG_HIT': { naturalWidth: 256, naturalHeight: 256, opaqueBox: { x0: 55, y0: 35, x1: 200, y1: 225 } },
    'TAG_DEATH': { naturalWidth: 320, naturalHeight: 200, opaqueBox: { x0: 40, y0: 90, x1: 280, y1: 190 } },
  });

  try {
    const proj = makeFlatPlatformerProject();
    proj.runnerGame.character.poses = {
      idle: 'hero://idle',
      runA: 'hero://run1',
      runB: 'hero://run2',
      jump: 'hero://jump',
      fall: 'hero://fall',
      attack: 'hero://attack',
      hit: 'hero://hit',
      death: 'hero://death',
    };
    proj.runnerGame.character.runFrames = ['hero://run1', 'hero://run2', 'hero://run3'];
    proj.runnerGame.character.attackFrames = ['hero://attack'];
    proj.runnerGame.character.hitFrames = ['hero://hit'];
    proj.runnerGame.character.deathFrames = ['hero://death'];
    proj.runnerGame.character.spriteSettings = clampCharacterSpriteSettings({
      virtualSize: 128,
      animFps: 12,
      attackDurationSec: 0.24,
      hitDurationSec: 0.3,
      deathDurationSec: 0.5,
      offsetX: 0,
      offsetY: 0,
    });
    proj.runnerGame.character.gameplay = {
      widthCells: 0.76,
      heightCells: 1.56,
      moveSpeedPxSec: 265,
      jumpHeightCells: 3.2,
      jumpVelocityPxSec: 730,
      maxHp: 3,
      attacks: ['stomp', 'melee'],
      attackDamage: 1,
      attackCooldown: 0.45,
    };

    // Place a hazard ahead at col 14 so we can trigger Hit -> Death cleanly
    proj.runnerGame.levels[0].tilemap!.cells.push({
      col: 14,
      row: 9,
      kind: 'hazard',
      category: 'object',
      ref: 'preset:haz:thorn',
    });

    const assetUrls = {
      'hero://idle': 'TAG_IDLE',
      'hero://run1': 'TAG_RUN1',
      'hero://run2': 'TAG_RUN2',
      'hero://run3': 'TAG_RUN3',
      'hero://jump': 'TAG_JUMP',
      'hero://fall': 'TAG_FALL',
      'hero://attack': 'TAG_ATK',
      'hero://hit': 'TAG_HIT',
      'hero://death': 'TAG_DEATH',
    };

    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls,
      initialState: 'playing',
      showHitboxes: true,
      onStateChange: (s: Record<string, unknown>) => sim.snapshots.push(s),
    });

    try {
      // 1. Idle
      sim.stepFrames(5, 20);
      const hbIdle = sim.playerHitboxes[sim.playerHitboxes.length - 1];
      const stIdle = eng.getState();
      assert.equal(stIdle.animState, 'idle');
      assert.ok(sim.drawnSprites.some((d) => d.tag === 'TAG_IDLE'));

      // 2. Attack from Idle -> triggers attack, prevents duplicate spam, returns cleanly to Idle
      sim.drawnSprites.length = 0;
      eng.attack();
      sim.stepFrames(2, 20);
      assert.equal(eng.getState().animState, 'attack');
      const hbAttack = sim.playerHitboxes[sim.playerHitboxes.length - 1];
      assert.deepEqual(hbAttack.w, hbIdle.w, 'Attack wide sprite must not resize collider width');
      assert.deepEqual(hbAttack.h, hbIdle.h, 'Attack wide sprite must not resize collider height');
      assert.ok(sim.drawnSprites.some((d) => d.tag === 'TAG_ATK'));

      // Wait for attack duration (0.24s) to finish -> returns cleanly to idle
      sim.stepFrames(15, 20);
      assert.equal(eng.getState().animState, 'idle');

      // 3. Run cycling >= 3 frames FPS-independently
      sim.drawnSprites.length = 0;
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(20, 20); // 400ms at 12 FPS cycles through all 3 frames
      const runTags = new Set(sim.drawnSprites.map((d) => d.tag));
      assert.ok(runTags.has('TAG_RUN1') && runTags.has('TAG_RUN2') && runTags.has('TAG_RUN3'), 'Run cycles all 3 custom frames');
      const hbRun = sim.playerHitboxes[sim.playerHitboxes.length - 1];
      assert.equal(hbRun.w, hbIdle.w);
      assert.equal(hbRun.h, hbIdle.h);

      // 4. Attack while Running -> returns to Run smoothly while moving
      sim.stepFrames(12, 20); // ensure cooldown elapsed
      sim.drawnSprites.length = 0;
      eng.attack();
      sim.stepFrames(2, 20);
      assert.equal(eng.getState().animState, 'attack');
      sim.stepFrames(14, 20);
      assert.equal(eng.getState().animState, 'run', 'Returns cleanly to Run after mid-run Attack');

      // 5. Jump & Fall
      sim.drawnSprites.length = 0;
      sim.dispatchKey('keydown', 'Space');
      sim.stepFrames(4, 20);
      assert.equal(eng.getState().animState, 'jump');
      assert.ok(sim.drawnSprites.some((d) => d.tag === 'TAG_JUMP'));
      sim.dispatchKey('keyup', 'Space');
      sim.dispatchKey('keyup', 'ArrowRight');

      let sawFall = false;
      for (let i = 0; i < 60; i++) {
        sim.stepFrames(1, 20);
        if (eng.getState().animState === 'fall') sawFall = true;
        if (eng.getState().isGrounded && i > 6) break;
      }
      assert.equal(sawFall, true, 'Fall state triggers on downward velocity');
      const hbPostJump = sim.playerHitboxes[sim.playerHitboxes.length - 1];
      assert.equal(hbPostJump.w, hbIdle.w);
      assert.equal(hbPostJump.h, hbIdle.h);

      // 6. Hit priority: Hit must NOT be interrupted by Run/Jump/Attack
      sim.dispatchKey('keydown', 'ArrowRight');
      let hitTriggered = false;
      for (let i = 0; i < 120; i++) {
        sim.stepFrames(1, 20);
        if (eng.getState().animState === 'hit') {
          hitTriggered = true;
          break;
        }
      }
      assert.equal(hitTriggered, true, 'Touching hazard triggers Hit state');
      sim.dispatchKey('keyup', 'ArrowRight');
      // Try interrupting Hit with Attack and Jump
      eng.attack();
      eng.jump();
      sim.stepFrames(3, 20);
      assert.equal(eng.getState().animState, 'hit', 'Hit state cannot be interrupted by Attack or movement');

      // 7. Death priority: when lives reach 0, state enters death and stays uninterruptible
      const hazardCenterX = 14 * 45 + 22;
      for (let hitRound = 0; hitRound < 3 && eng.getState().mode !== 'gameOver'; hitRound++) {
        // Wait for invuln (1.1s) + landing to finish before approaching hazard again
        sim.stepFrames(60, 20);
        for (let step = 0; step < 90 && eng.getState().mode !== 'gameOver'; step++) {
          const px = eng.getState().playerX as number;
          sim.dispatchKey(px > hazardCenterX + 8 ? 'keydown' : 'keyup', 'ArrowLeft');
          sim.dispatchKey(px < hazardCenterX - 8 ? 'keydown' : 'keyup', 'ArrowRight');
          sim.stepFrames(1, 20);
          if (eng.getState().animState === 'hit' || eng.getState().mode === 'gameOver') {
            sim.dispatchKey('keyup', 'ArrowLeft');
            sim.dispatchKey('keyup', 'ArrowRight');
            break;
          }
        }
      }
      sim.dispatchKey('keyup', 'ArrowLeft');
      sim.dispatchKey('keyup', 'ArrowRight');
      assert.equal(eng.getState().mode, 'gameOver');
      assert.equal(eng.getState().animState, 'death');
      assert.equal(eng.getState().isDead, true);
      sim.drawnSprites.length = 0;
      eng.jump();
      eng.attack();
      sim.stepFrames(3, 20);
      assert.equal(eng.getState().animState, 'death', 'Death state cannot be interrupted');
      assert.ok(sim.drawnSprites.some((d) => d.tag === 'TAG_DEATH'), 'Death sprite rendered clearly');
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Lesson 3 Stage 1 (Validation & Persistence): rejects broken/opaque/clipped files cleanly, preserves legacy projects & ZIP/HTML export', async () => {
  // 1. Pixel validation errors in Russian
  const emptyRgba = new Uint8ClampedArray(160 * 160 * 4);
  const emptyCheck = analyzeCharacterRasterPixels(emptyRgba, 160, 160, 200, 200, { fileName: 'empty.png' });
  assert.equal(emptyCheck.passed, false);
  assert.match(emptyCheck.warnings[0], /пустое/i);

  const opaqueRgba = new Uint8ClampedArray(160 * 160 * 4);
  for (let i = 3; i < opaqueRgba.length; i += 4) opaqueRgba[i] = 255;
  const opaqueCheck = analyzeCharacterRasterPixels(opaqueRgba, 160, 160, 256, 256, { fileName: 'bg.png' });
  assert.equal(opaqueCheck.passed, false);
  assert.equal(opaqueCheck.hasAlpha, false);
  assert.match(opaqueCheck.warnings[0], /не прозрачный/i);

  // Invalid extension/mime via analyzeUploadedCharacterSpriteFile
  const badFile = new File(['not an image'], 'hero.txt', { type: 'text/plain' });
  const badRes = await analyzeUploadedCharacterSpriteFile(badFile);
  assert.equal(badRes.passed, false);
  assert.match(badRes.errorMessage || '', /PNG, JPG или WEBP/);

  // 2. Legacy project compatibility (no attack/hit/death, no spriteSettings)
  const legacy = createNewProject('Оля', 'Старый проект');
  delete legacy.runnerGame.character.spriteSettings;
  legacy.runnerGame.character.poses = {
    idle: 'preset:char:astro-cat:idle',
    runA: 'preset:char:astro-cat:runA',
    runB: 'preset:char:astro-cat:runB',
    jump: 'preset:char:astro-cat:jump',
    fall: 'preset:char:astro-cat:fall',
  };
  const normLegacy = normalizeLoadedProject(legacy);
  assert.equal(normLegacy.runnerGame.character.poses.idle, 'preset:char:astro-cat:idle');
  assert.equal(
    evaluateFourMotionsReadiness(normLegacy, { interactionData: { posesConfirmed: true } }).allReady,
    true,
  );
  normLegacy.runnerGame.character.poses = {
    idle: 'blob:legacy-idle',
    runA: 'blob:legacy-run-a',
    runB: 'blob:legacy-run-b',
    jump: 'blob:legacy-jump',
    fall: 'blob:legacy-fall',
  };
  assert.equal(evaluateFourMotionsReadiness(normLegacy).allReady, true);

  // 3. New spriteSettings + attack/hit/death + ZIP & HTML round-trip
  const g = globalThis as unknown as {
    document?: unknown;
    indexedDB?: unknown;
    FileReader?: unknown;
  };
  const prevDoc = g.document;
  const prevIdb = g.indexedDB;
  const prevFr = g.FileReader;
  const blobStore = new Map<string, { id: string; projectId: string; assetId: string; fileName: string; blob: Blob }>();

  g.document = {
    createElement: () => ({
      width: 64,
      height: 64,
      getContext: () => ({
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        globalAlpha: 1,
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
        measureText: (t: string) => ({ width: t.length * 8 }),
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
        }),
      }),
      toDataURL: () =>
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    }),
  };
  g.FileReader = class {
    result: string | ArrayBuffer | null = null;
    error: unknown = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(blob: Blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const mime = blob.type || 'application/octet-stream';
          const b64 = Buffer.from(buf).toString('base64');
          this.result = `data:${mime};base64,${b64}`;
          this.onload?.();
        })
        .catch((err) => {
          this.error = err;
          this.onerror?.();
        });
    }
  };
  const makeReq = <T>(fn: () => T) => {
    const req: { result?: T; onsuccess?: ((e: unknown) => void) | null; onerror?: ((e: unknown) => void) | null } = {};
    queueMicrotask(() => {
      req.result = fn();
      req.onsuccess?.({ target: req });
    });
    return req;
  };
  const fakeDb = {
    objectStoreNames: { contains: () => true },
    close() {},
    transaction: () => {
      const tx: Record<string, unknown> = {
        objectStore: () => ({
          put: (item: { id: string; projectId: string; assetId: string; fileName: string; blob: Blob }) => {
            blobStore.set(item.id, item);
            queueMicrotask(() => (tx.oncomplete as (() => void) | undefined)?.());
            return makeReq(() => item.id);
          },
          get: (id: string) => makeReq(() => blobStore.get(id)),
          getAll: () => makeReq(() => Array.from(blobStore.values())),
          delete: (id: string) => {
            blobStore.delete(id);
            queueMicrotask(() => (tx.oncomplete as (() => void) | undefined)?.());
            return makeReq(() => undefined);
          },
          index: () => ({
            getAll: (pid: string) => makeReq(() => Array.from(blobStore.values()).filter((v) => v.projectId === pid)),
          }),
        }),
      };
      return tx;
    },
  };
  g.indexedDB = {
    open: () => {
      const req: Record<string, unknown> = {};
      queueMicrotask(() => {
        req.result = fakeDb;
        (req.onsuccess as ((e: unknown) => void) | undefined)?.({ target: req });
      });
      return req;
    },
  };

  try {
    const proj = makeFlatPlatformerProject();
    const fakePng = new File([new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4])], 'hero_attack.png', {
      type: 'image/png',
    });
    await saveAssetBlob(proj.projectId, 'pose-attack-1', fakePng, 'hero_attack.png');
    await saveAssetBlob(proj.projectId, 'pose-hit-1', fakePng, 'hero_hit.png');
    await saveAssetBlob(proj.projectId, 'pose-death-1', fakePng, 'hero_death.png');

    proj.assets.push(
      {
        assetId: 'pose-attack-1',
        fileName: 'hero_attack.png',
        mimeType: 'image/png',
        size: fakePng.size,
        poseSlot: 'attack',
        purpose: 'character',
        label: 'Атака',
        createdAt: new Date().toISOString(),
      },
      {
        assetId: 'pose-hit-1',
        fileName: 'hero_hit.png',
        mimeType: 'image/png',
        size: fakePng.size,
        poseSlot: 'hit',
        purpose: 'character',
        label: 'Урон',
        createdAt: new Date().toISOString(),
      },
      {
        assetId: 'pose-death-1',
        fileName: 'hero_death.png',
        mimeType: 'image/png',
        size: fakePng.size,
        poseSlot: 'death',
        purpose: 'character',
        label: 'Поражение',
        createdAt: new Date().toISOString(),
      },
    );
    proj.runnerGame.character.poses.attack = 'blob:pose-attack-1';
    proj.runnerGame.character.poses.hit = 'blob:pose-hit-1';
    proj.runnerGame.character.poses.death = 'blob:pose-death-1';
    proj.runnerGame.character.attackFrames = ['blob:pose-attack-1'];
    proj.runnerGame.character.hitFrames = ['blob:pose-hit-1'];
    proj.runnerGame.character.deathFrames = ['blob:pose-death-1'];
    proj.runnerGame.character.spriteSettings = clampCharacterSpriteSettings({
      virtualSize: 128,
      animFps: 14,
      attackDurationSec: 0.34,
      offsetX: 4,
      offsetY: -3,
    });

    const htmlRes = await buildStandaloneGameHtml(proj);
    assert.match(htmlRes.html, /"attackDurationSec":\s*0\.34/);
    assert.match(htmlRes.html, /"animFps":\s*14/);
    assert.match(htmlRes.html, /"blob:pose-attack-1"/);
    assert.match(htmlRes.html, /"blob:pose-hit-1"/);
    assert.match(htmlRes.html, /"blob:pose-death-1"/);

    const zipRes = await buildProjectZipBlob(proj, htmlRes.html);
    const zipFile = new File([zipRes.blob], zipRes.fileName, { type: 'application/zip' });
    const parsedZip = await inspectProjectZip(zipFile);
    assert.equal(parsedZip.project.runnerGame.character.poses.attack, 'blob:pose-attack-1');
    assert.equal(parsedZip.project.runnerGame.character.poses.hit, 'blob:pose-hit-1');
    assert.equal(parsedZip.project.runnerGame.character.poses.death, 'blob:pose-death-1');
    assert.equal(parsedZip.project.runnerGame.character.spriteSettings?.animFps, 14);
    assert.equal(parsedZip.project.runnerGame.character.spriteSettings?.attackDurationSec, 0.34);
    assert.equal(parsedZip.project.runnerGame.character.spriteSettings?.offsetX, 4);
    assert.equal(parsedZip.project.runnerGame.character.spriteSettings?.offsetY, -3);
  } finally {
    g.document = prevDoc;
    g.indexedDB = prevIdb;
    g.FileReader = prevFr;
  }
});

test('Lesson 3 Stage 1 (UI Contracts): preview modal before save, animation settings, and attack/hit/death slots wired cleanly', () => {
  const posePanelSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/game-builder/panels/CharacterPoseEditorPanel.tsx'),
    'utf8',
  );
  const previewModalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/common/SpriteNormalizationPreviewModal.tsx'),
    'utf8',
  );
  const heroStudioSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/game-builder/panels/HeroStudioPanel.tsx'),
    'utf8',
  );

  assert.match(posePanelSrc, /SpriteNormalizationPreviewModal/);
  assert.match(posePanelSrc, /LESSON3_COMBAT_POSE_SLOTS/);
  assert.match(posePanelSrc, /Скорость анимации \(FPS\)/);
  assert.match(posePanelSrc, /Длительность позы атаки/);
  assert.match(posePanelSrc, /Смещение от земли \(Y\)/);
  assert.match(previewModalSrc, /computeVirtualSpriteDrawRect/);
  assert.match(previewModalSrc, /Отмена/);
  assert.match(previewModalSrc, /Сохранить в игру/);
  assert.match(heroStudioSrc, /Attack \/ Hit \/ Death/);
});
