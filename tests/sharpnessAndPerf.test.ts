import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createNewProject } from '../src/storage/projectFactory';
import { VIDEO_RUN_CONFIG } from '../src/utils/videoRunConfig';
import { drawStartScreenCanvasFrame } from '../src/engine/startScreenLayout';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript';

function loadRunnerEngineInSandbox(devicePixelRatio = 1) {
  const listeners = new Map<string, Array<(e: unknown) => void>>();
  let rafCallback: ((ts: number) => void) | null = null;

  class MockImage {
    src = '';
    complete = true;
    naturalWidth = 1024;
    naturalHeight = 1024;
    decodeCount = 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    decode() {
      this.decodeCount += 1;
      return Promise.resolve();
    }
  }

  const sandbox: Record<string, unknown> = {
    Image: MockImage,
    devicePixelRatio,
    Audio: class {
      volume = 1;
      loop = false;
      currentTime = 0;
      play() {
        return Promise.resolve();
      }
      pause() {}
    },
    requestAnimationFrame: (cb: (ts: number) => void) => {
      rafCallback = cb;
      return 1;
    },
    cancelAnimationFrame: () => {},
    setInterval,
    clearInterval,
    setTimeout,
    clearTimeout,
    performance: { now: () => 0 },
    addEventListener: (ev: string, fn: (e: unknown) => void) => {
      const list = listeners.get(ev) || [];
      list.push(fn);
      listeners.set(ev, list);
    },
    removeEventListener: (ev: string, fn: (e: unknown) => void) => {
      const list = listeners.get(ev) || [];
      listeners.set(
        ev,
        list.filter((f) => f !== fn),
      );
    },
    document: {
      activeElement: null,
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          clearRect: () => {},
          drawImage: () => {},
          getImageData: (_x: number, _y: number, w: number, h: number) => {
            const data = new Uint8ClampedArray(w * h * 4);
            for (let i = 0; i < data.length; i += 4) data[i + 3] = 255;
            return { data };
          },
        }),
      }),
    },
    Math,
    JSON,
    Object,
    Array,
    Number,
    String,
    Boolean,
    Promise,
    WeakMap,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(STANDALONE_RUNNER_JS, sandbox);
  return {
    RenderiaRunnerEngine: sandbox.RenderiaRunnerEngine as {
      createRunnerEngine: (opts: Record<string, unknown>) => {
        startGame: (lvl?: number) => void;
        destroy: () => void;
        getState: () => Record<string, unknown>;
      };
    },
    stepFrame: (ts: number) => {
      const cb = rafCallback;
      rafCallback = null;
      if (cb) cb(ts);
    },
    MockImage,
  };
}

test('High-res upload & frame processing config preserves crisp detail (normalized >= 1024, crop >= 1920, png inspect >= 1536)', () => {
  assert.ok(VIDEO_RUN_CONFIG.normalizedMaxDim >= 1024, 'normalizedMaxDim raised to >= 1024');
  assert.ok(VIDEO_RUN_CONFIG.analysisMaxDim >= 1536, 'analysisMaxDim raised to >= 1536');

  const startStepSrc = fs.readFileSync(
    path.resolve('src/components/mission-runner/steps/StartScreenPipelineStep.tsx'),
    'utf8',
  );
  assert.match(startStepSrc, /Math\.min\(1920,\s*Math\.max\(960,\s*sw\)\)/);
  assert.match(startStepSrc, /imageSmoothingQuality\s*=\s*'high'/);

  const photoroomSrc = fs.readFileSync(
    path.resolve('src/utils/photoroomFramePipeline.ts'),
    'utf8',
  );
  assert.match(photoroomSrc, /inspectUploadedFramePng[\s\S]*?maxDim\s*=\s*1536/);
  assert.match(photoroomSrc, /inspectSingleJumpPosePng[\s\S]*?maxDim\s*=\s*1536/);

  const videoProcSrc = fs.readFileSync(
    path.resolve('src/utils/videoSpriteProcessor.ts'),
    'utf8',
  );
  assert.match(videoProcSrc, /imageFileToRgbaFrame[\s\S]*?1536/);
});

test('drawStartScreenCanvasFrame enables high-quality smoothing for hi-res artwork and hero sprites', () => {
  const project = createNewProject('Test', 'Hero');
  const smoothingHistory: Array<{ enabled: boolean; quality: string }> = [];
  const drawCalls: number[] = [];

  const ctx = {
    canvas: { width: 1920, height: 1080 },
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    beginPath: () => {},
    arc: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    translate: () => {},
    rotate: () => {},
    measureText: (t: string) => ({ width: t.length * 14 }),
    fillText: () => {},
    strokeText: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    drawImage: () => {
      drawCalls.push(1);
      smoothingHistory.push({
        enabled: ctx.imageSmoothingEnabled,
        quality: ctx.imageSmoothingQuality,
      });
    },
  } as unknown as CanvasRenderingContext2D;

  const hiResBg = {
    complete: true,
    naturalWidth: 1920,
    naturalHeight: 1080,
  } as HTMLImageElement;
  const hiResHero = {
    complete: true,
    naturalWidth: 1024,
    naturalHeight: 1024,
  } as HTMLImageElement;

  drawStartScreenCanvasFrame(ctx, {
    startScreen: {
      ...project.runnerGame.startScreen,
      startScreenArtworkRef: '',
      backgroundRef: 'preset:bg:forest',
    },
    artworkImg: null,
    levelBgImg: hiResBg,
    heroImg: hiResHero,
    drawTitleAndSubtitle: true,
  });

  assert.ok(drawCalls.length >= 2, 'draws both backdrop and hero');
  assert.ok(
    smoothingHistory.every((s) => s.enabled && s.quality === 'high'),
    'uses high imageSmoothingQuality for hi-res start screen imagery',
  );
});

test('Runner runtime dynamically scales backing buffer up to 2x HiDPI (1920x1080), keeps 960x540 fallback on stub canvases, and pre-decodes assets', () => {
  // Case 1: Retina 2x browser canvas -> backing store scales to 1920x1080, setTransform(2,0,0,2,0,0)
  {
    const { RenderiaRunnerEngine, stepFrame } = loadRunnerEngineInSandbox(2);
    const project = createNewProject('Sharp Runner', 'Hero');
    project.runnerGame.startScreen.startScreenArtworkRef = '';
    project.runnerGame.startScreen.backgroundRef = 'preset:bg:forest';
    const transforms: number[][] = [];
    const qualities: string[] = [];

    const mockCtx = {
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'low',
      setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
        transforms.push([a, b, c, d, e, f]);
      },
      clearRect: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      arc: () => {},
      ellipse: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      fill: () => {},
      stroke: () => {},
      measureText: (t: string) => ({ width: t.length * 10 }),
      fillText: () => {},
      strokeText: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      drawImage: () => {
        qualities.push(mockCtx.imageSmoothingQuality);
      },
    };
    const mockCanvas = {
      width: 960,
      height: 540,
      clientWidth: 960,
      getContext: () => mockCtx,
    };

    const engine = RenderiaRunnerEngine.createRunnerEngine({
      canvas: mockCanvas,
      config: project.runnerGame,
      assetUrls: {
        [project.runnerGame.character.poses.idle]: 'data:image/png;base64,iVBORw0KGgo=',
        [project.runnerGame.startScreen.backgroundRef || 'preset:bg:forest']:
          'data:image/png;base64,iVBORw0KGgo=',
      },
      initialState: 'menu',
    });

    stepFrame(16);
    assert.equal(mockCanvas.width, 1920);
    assert.equal(mockCanvas.height, 1080);
    assert.ok(
      transforms.some((t) => t[0] === 2 && t[3] === 2),
      'applies 2x DPR transform before drawing',
    );
    assert.ok(qualities.includes('high'), 'draws start screen artwork with high smoothing quality');

    engine.startGame(0);
    stepFrame(32);
    assert.ok(qualities.includes('high'), 'draws gameplay sprites with high smoothing quality');
    engine.destroy();
  }

  // Case 2: Extreme 4x DPR / ultrawide viewport caps backing buffer cleanly at 2x (1920x1080) to avoid GPU lag
  {
    const { RenderiaRunnerEngine, stepFrame } = loadRunnerEngineInSandbox(4);
    const project = createNewProject('Bounded DPR', 'Hero');
    const mockCanvas = {
      width: 960,
      height: 540,
      clientWidth: 1600,
      getContext: () => ({
        setTransform: () => {},
        clearRect: () => {},
        save: () => {},
        restore: () => {},
        translate: () => {},
        scale: () => {},
        rotate: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        beginPath: () => {},
        arc: () => {},
        ellipse: () => {},
        moveTo: () => {},
        lineTo: () => {},
        closePath: () => {},
        fill: () => {},
        stroke: () => {},
        measureText: (t: string) => ({ width: t.length * 10 }),
        fillText: () => {},
        strokeText: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        drawImage: () => {},
      }),
    };
    const engine = RenderiaRunnerEngine.createRunnerEngine({
      canvas: mockCanvas,
      config: project.runnerGame,
      initialState: 'menu',
    });
    stepFrame(16);
    assert.equal(mockCanvas.width, 1920);
    assert.equal(mockCanvas.height, 1080);
    engine.destroy();
  }

  // Case 3: Headless test canvas without clientWidth stays 960x540 cleanly
  {
    const { RenderiaRunnerEngine, stepFrame } = loadRunnerEngineInSandbox(2);
    const project = createNewProject('Headless Stub', 'Hero');
    const stubCanvas = {
      width: 960,
      height: 540,
      getContext: () => ({
        clearRect: () => {},
        save: () => {},
        restore: () => {},
        translate: () => {},
        scale: () => {},
        rotate: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        beginPath: () => {},
        arc: () => {},
        ellipse: () => {},
        moveTo: () => {},
        lineTo: () => {},
        closePath: () => {},
        fill: () => {},
        stroke: () => {},
        measureText: () => ({ width: 20 }),
        fillText: () => {},
        strokeText: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        drawImage: () => {},
      }),
    };
    const engine = RenderiaRunnerEngine.createRunnerEngine({
      canvas: stubCanvas,
      config: project.runnerGame,
      initialState: 'menu',
    });
    stepFrame(16);
    assert.equal(stubCanvas.width, 960);
    assert.equal(stubCanvas.height, 540);
    engine.destroy();
  }
});

test('UI components use HiDPI backing buffers and decoupled frame thumbnail caching', () => {
  const staticPreviewSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/StartScreenStaticPreview.tsx'),
    'utf8',
  );
  assert.match(staticPreviewSrc, /backingScale/);
  assert.match(staticPreviewSrc, /ctx\.setTransform\(backingScale/);
  assert.match(staticPreviewSrc, /img\.decode/);

  const normPreviewSrc = fs.readFileSync(
    path.resolve('src/components/mission-runner/steps/NormalizedSpritePreview.tsx'),
    'utf8',
  );
  assert.match(normPreviewSrc, /devicePixelRatio/);
  assert.match(normPreviewSrc, /ctx\.setTransform\(dpr/);

  const alignModalSrc = fs.readFileSync(
    path.resolve('src/components/mission-runner/steps/Lesson2FrameAlignmentModal.tsx'),
    'utf8',
  );
  assert.match(alignModalSrc, /canvasDpr/);
  assert.match(alignModalSrc, /ctx\.setTransform\(canvasDpr/);

  const photoroomStageSrc = fs.readFileSync(
    path.resolve('src/components/mission-runner/steps/PhotoRoomFramesStage.tsx'),
    'utf8',
  );
  assert.match(photoroomStageSrc, /encodedFrameUrlCacheRef/);
  assert.match(photoroomStageSrc, /\}, \[motion, slots\]\);/);
});
