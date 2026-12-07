import { resolvePresetAssetDataUrlAsync } from '../assets/starterLibrary';
import { STANDALONE_RUNNER_JS } from '../engine/runnerRuntimeScript';
import {
  LOGICAL_STAGE_HEIGHT,
  LOGICAL_STAGE_WIDTH,
  computeStartScreenZones,
  resolveButtonMetrics,
} from '../engine/startScreenLayout';
import type { Project } from '../types/project';
import { getBuiltinEnemyFrameRefs } from '../utils/enemySprites';
import { resolveEffectiveHeroConfig } from '../utils/heroConfig';
import { getAllProjectBlobs } from './indexeddb';
import { OFFLINE_EXPORT_FONT_CSS } from './offlineFonts';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error ?? new Error('Ошибка чтения файла'));
    reader.readAsDataURL(blob);
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface HtmlExportResult {
  html: string;
  fileName: string;
  byteSize: number;
}

export async function buildStandaloneGameHtml(project: Project): Promise<HtmlExportResult> {
  const cfg = project.runnerGame;
  const blobs = await getAllProjectBlobs(project.projectId);
  const blobMap = new Map(blobs.map((b) => [b.assetId, b]));

  const refs = new Set<string>();
  if (cfg.startScreen.startScreenArtworkRef) {
    refs.add(cfg.startScreen.startScreenArtworkRef);
  }
  refs.add(cfg.startScreen.backgroundRef);
  Object.values(cfg.character.poses).forEach((r) => refs.add(r));
  (cfg.character.idleFrames || []).forEach((r) => refs.add(r));
  (cfg.character.runFrames || []).forEach((r) => refs.add(r));
  (cfg.character.jumpFrames || []).forEach((r) => refs.add(r));
  (cfg.character.fallFrames || []).forEach((r) => refs.add(r));
  const addCustomEnemyFrames = (frames?: {
    idle?: string[];
    run?: string[];
    attack?: string[];
    hit?: string[];
    death?: string[];
  }) => {
    if (!frames) return;
    [
      ...(frames.idle || []),
      ...(frames.run || []),
      ...(frames.attack || []),
      ...(frames.hit || []),
      ...(frames.death || []),
    ].forEach((r) => {
      if (r) refs.add(r);
    });
  };
  const addEnemyRefWithFrames = (enemyRef: string) => {
    if (!enemyRef) return;
    refs.add(enemyRef);
    const frameRefs = getBuiltinEnemyFrameRefs(enemyRef);
    if (frameRefs) {
      addCustomEnemyFrames(frameRefs);
    }
  };
  Object.keys(cfg.objectSettings || {}).forEach((objRef) => {
    if (objRef.startsWith('preset:enemy:')) {
      addEnemyRefWithFrames(objRef);
    }
  });
  Object.values(cfg.objectSettings || {}).forEach((os) => addCustomEnemyFrames(os?.enemyConfig?.customFrames));
  (project.assets || []).forEach((a) => addCustomEnemyFrames(a?.enemyProfile?.customFrames));
  cfg.levels.forEach((lvl) => {
    refs.add(lvl.backgroundRef);
    if (lvl.groundRef) refs.add(lvl.groundRef);
    if (lvl.portalRef) refs.add(lvl.portalRef);
    lvl.obstacleRefs.forEach((r) => refs.add(r));
    lvl.collectibleRefs.forEach((r) => refs.add(r));
    (lvl.enemyRefs || []).forEach((r) => addEnemyRefWithFrames(r));
    (lvl.tilemap?.cells || []).forEach((cell) => {
      if (cell.ref.startsWith('preset:enemy:')) {
        addEnemyRefWithFrames(cell.ref);
      } else {
        refs.add(cell.ref);
      }
      addCustomEnemyFrames(cell.enemyConfig?.customFrames);
    });
    (lvl.tilemap?.decorCells || []).forEach((cell) => {
      refs.add(cell.ref);
    });
  });

  const hasPlatformerLevel =
    cfg.gameplayMode === 'platformer' ||
    cfg.levels.some((l) => l.gameplayMode === 'platformer' && Boolean(l.tilemap));
  const hasHeroAttack = resolveEffectiveHeroConfig(cfg, 0).attacks.some(
    (a) => a === 'melee' || a === 'ranged',
  );

  const assetUrls: Record<string, string> = {};
  for (const ref of refs) {
    if (!ref) continue;
    if (ref.startsWith('preset:')) {
      assetUrls[ref] = await resolvePresetAssetDataUrlAsync(ref);
    } else if (ref.startsWith('blob:')) {
      const id = ref.slice(5);
      const rec = blobMap.get(id);
      if (rec) {
        assetUrls[ref] = await blobToDataUrl(rec.blob);
      }
    }
  }

  const customAudioData: Record<string, string> = {};
  const audioIds = new Set<string>([
    cfg.audio.menuMusicId,
    cfg.audio.gameplayMusicId,
    ...Object.values(cfg.audio.sfxPresets),
  ]);
  for (const aid of audioIds) {
    if (aid && aid.startsWith('blob:')) {
      const rec = blobMap.get(aid.slice(5));
      if (rec) {
        customAudioData[aid] = await blobToDataUrl(rec.blob);
      }
    }
  }

  const zones = computeStartScreenZones(cfg.startScreen);
  const btnMetrics = resolveButtonMetrics(cfg.startScreen);
  const slotPosStyles = [
    'position:absolute;',
    zones.buttonSlotStyle.left ? `left:${zones.buttonSlotStyle.left};` : '',
    zones.buttonSlotStyle.right ? `right:${zones.buttonSlotStyle.right};` : '',
    zones.buttonSlotStyle.top ? `top:${zones.buttonSlotStyle.top};` : '',
    zones.buttonSlotStyle.bottom ? `bottom:${zones.buttonSlotStyle.bottom};` : '',
    zones.buttonSlotStyle.transform ? `transform:${zones.buttonSlotStyle.transform};` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const safeTitle = escapeHtml(cfg.startScreen.title || 'Моя игра');
  const safeAuthor = escapeHtml(project.studentDisplayName);

  const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>${safeTitle} — RENDERIA GAME STUDIO</title>
  <style>
    ${OFFLINE_EXPORT_FONT_CSS}
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
      width: 100%; height: 100%;
      background: #F4F8F7; color: #263D45;
      font-family: "Onest", "Rubik", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      overflow: hidden;
    }
    .shell {
      width: min(98vw, 1140px);
      max-height: 100dvh;
      display: flex; flex-direction: column; gap: 10px; padding: 10px;
      align-items: center;
    }
    .shell:fullscreen,
    .shell:-webkit-full-screen,
    .shell.is-fullscreen {
      width: 100vw;
      height: 100dvh;
      max-width: none;
      max-height: none;
      background: #0B1218;
      color: #F8FAFC;
      padding: 10px 16px;
      justify-content: space-between;
    }
    .shell:fullscreen .topbar,
    .shell:-webkit-full-screen .topbar,
    .shell.is-fullscreen .topbar {
      background: #111A24;
      border-color: #26384B;
      color: #F8FAFC;
    }
    .shell:fullscreen .author,
    .shell:-webkit-full-screen .author,
    .shell.is-fullscreen .author {
      color: #94A3B8;
    }
    .shell:fullscreen .btn-ghost,
    .shell:-webkit-full-screen .btn-ghost,
    .shell.is-fullscreen .btn-ghost {
      background: #1B2836;
      color: #F8FAFC;
      border-color: #33485E;
    }
    .shell:fullscreen .stage,
    .shell:-webkit-full-screen .stage,
    .shell.is-fullscreen .stage {
      width: min(100%, calc((100dvh - 144px) * 16 / 9));
      max-width: none;
      border-color: #33485E;
    }
    .topbar {
      width: 100%;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      background: #FFFFFF; border: 1px solid #DFE9E7; border-radius: 16px;
      padding: 8px 14px;
    }
    .title-wrap { display: flex; flex-direction: column; min-width: 0; }
    .game-title { font-weight: 800; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .author { font-size: 12px; color: #667D82; }
    .controls-row { display: flex; align-items: center; gap: 8px; flex-shrink: 0; flex-wrap: wrap; }
    button {
      font: inherit; cursor: pointer; border: none; border-radius: 12px;
      min-height: 40px; padding: 8px 14px; font-weight: 700;
      transition: transform 0.12s ease, opacity 0.12s ease;
    }
    button:active { transform: scale(0.97); }
    .btn-ghost { background: #F4F8F7; color: #263D45; border: 1px solid #DFE9E7; }
    .stage {
      position: relative;
      width: 100%;
      max-width: min(100%, calc((100dvh - 150px) * 16 / 9));
      aspect-ratio: 16 / 9;
      background: #1B2C32; border-radius: 20px; overflow: hidden;
      border: 2px solid #DFE9E7; box-shadow: 0 18px 40px rgba(38,61,69,0.12);
      touch-action: none; user-select: none;
    }
    canvas { width: 100%; height: 100%; display: block; touch-action: none; }
    .logical-layer {
      position: absolute; top: 0; left: 0;
      width: ${LOGICAL_STAGE_WIDTH}px;
      height: ${LOGICAL_STAGE_HEIGHT}px;
      transform: scale(var(--stage-scale, 1));
      transform-origin: top left;
      pointer-events: none;
      z-index: 4;
    }
    .overlay {
      position: absolute; inset: 0; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 14px;
      background: rgba(20, 34, 40, 0.72); color: #FFFFFF; text-align: center; padding: 20px;
      z-index: 10;
    }
    .overlay.hidden { display: none; }
    .overlay h2 { margin: 0; font-size: clamp(22px, 4vw, 34px); }
    .overlay p { margin: 0; font-size: 15px; opacity: 0.92; max-width: 480px; }
    .rotate-overlay {
      position: fixed; inset: 0; z-index: 50;
      background: rgba(20, 34, 40, 0.92); color: #FFFFFF;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; padding: 24px; gap: 12px;
    }
    .rotate-overlay.hidden { display: none; }
    .btn-start-scale {
      transform: scale(${btnMetrics.scale});
      transform-origin: ${zones.buttonSlotStyle.transformOrigin};
    }
    .btn-start {
      pointer-events: auto;
      background: ${escapeHtml(btnMetrics.bg)};
      color: ${escapeHtml(btnMetrics.fg)};
      font-family: "Rubik", "Onest", sans-serif;
      font-weight: 800;
      font-size: ${btnMetrics.fontSizePx}px;
      line-height: 1.2;
      padding: ${btnMetrics.paddingCss};
      max-width: ${btnMetrics.maxWidthPx}px;
      border-radius: ${btnMetrics.radiusPx}px;
      border: ${btnMetrics.borderCss};
      box-shadow: ${btnMetrics.boxShadowCss};
      white-space: normal;
      text-align: center;
      overflow-wrap: anywhere;
    }
    .btn-start:active {
      transform: translateY(3px);
      filter: brightness(0.95);
    }
    .touch-bar {
      width: 100%;
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    }
    .touch-dpad {
      display: flex; align-items: center; gap: 8px;
    }
    .dir-btn {
      min-width: 68px; min-height: 50px; font-size: 16px; background: #FFFFFF; color: #263D45;
      border: 2px solid #DFE9E7; border-radius: 16px; touch-action: manipulation; user-select: none;
    }
    .dir-btn:active { background: #EAF8F6; border-color: #20B5A7; }
    .jump-btn {
      flex: 1; min-width: 140px; min-height: 50px; font-size: 16px; background: #20B5A7; color: #FFFFFF;
      border-radius: 16px; touch-action: manipulation; user-select: none;
    }
    .attack-btn {
      min-width: 112px; min-height: 50px; font-size: 15px; background: #F28C69; color: #FFFFFF;
      border-radius: 16px; touch-action: manipulation; user-select: none;
    }
    .attack-btn:active { background: #DD724F; }
    @media (max-height: 540px) and (orientation: landscape) {
      .shell { padding: 4px 8px; gap: 6px; }
      .topbar { padding: 4px 10px; border-radius: 12px; }
      .author { display: none; }
      .stage { max-width: min(100%, calc((100dvh - 102px) * 16 / 9)); border-radius: 12px; }
      .touch-bar { gap: 8px; }
      .jump-btn, .attack-btn { min-height: 40px; font-size: 14px; }
    }
  </style>
</head>
<body>
  <div id="gameShell" class="shell">
    <div class="topbar">
      <div class="title-wrap">
        <div class="game-title">${safeTitle}</div>
        <div class="author">Автор: ${safeAuthor} · Создано в RENDERIA GAME STUDIO</div>
      </div>
      <div class="controls-row">
        <button id="muteBtn" class="btn-ghost" type="button">Звук: Вкл.</button>
        <button id="pauseBtn" class="btn-ghost" type="button">Пауза</button>
        <button id="fullscreenBtn" class="btn-ghost" type="button">На весь экран</button>
      </div>
    </div>

    <div id="gameStage" class="stage">
      <canvas id="gameCanvas" width="${LOGICAL_STAGE_WIDTH}" height="${LOGICAL_STAGE_HEIGHT}"></canvas>
      <div id="logicalLayer" class="logical-layer">
        <div id="menuStartSlot" style="${slotPosStyles}">
          <div class="btn-start-scale">
            <button id="menuPlayBtn" class="btn-start" type="button">${escapeHtml(cfg.startScreen.buttonText || 'Начать игру')}</button>
          </div>
        </div>
      </div>
      <div id="stateOverlay" class="overlay hidden">
        <h2 id="ovTitle"></h2>
        <p id="ovSub"></p>
        <button id="ovBtn" class="btn-start" type="button">Продолжить</button>
      </div>
    </div>

    <div class="touch-bar">
      <div id="dpadWrap" class="touch-dpad" style="display:${hasPlatformerLevel ? 'flex' : 'none'};">
        <button id="leftBtn" class="dir-btn" type="button">← Влево</button>
        <button id="rightBtn" class="dir-btn" type="button">Вправо →</button>
      </div>
      <span id="controlsHint" style="font-size:12px; color:#667D82;">${
        hasPlatformerLevel
          ? `Клавиатура: ←/→ или A/D — движение · Пробел/↑ — прыжок${hasHeroAttack ? ' · J/X/F — атака' : ''} · Пауза: P`
          : 'Клавиатура: Пробел / Стрелка вверх / Тап по экрану · Пауза: P'
      }</span>
      <button id="attackBtn" class="attack-btn" type="button" style="display:${hasHeroAttack ? 'inline-flex' : 'none'}; align-items:center; justify-content:center;">АТАКА</button>
      <button id="jumpBtn" class="jump-btn" type="button">ПРЫЖОК</button>
    </div>
  </div>

  <div id="rotateHint" class="rotate-overlay hidden">
    <div style="font-size:36px;">📱↻</div>
    <h2 style="margin:0; font-size:20px;">Поверни телефон горизонтально, чтобы играть</h2>
    <p style="margin:0; font-size:14px; opacity:0.86; max-width:300px;">В широком формате 16:9 лучше видны препятствия и удобнее нажимать прыжок.</p>
    <button id="dismissRotateBtn" class="btn-ghost" type="button">Продолжить так</button>
  </div>

  <script>
    ${STANDALONE_RUNNER_JS}
  </script>
  <script>
    (function() {
      var GAME_CONFIG = ${JSON.stringify(cfg).replace(/</g, '\\u003c')};
      var ASSET_URLS = ${JSON.stringify(assetUrls).replace(/</g, '\\u003c')};
      var CUSTOM_AUDIO = ${JSON.stringify(customAudioData).replace(/</g, '\\u003c')};

      var gameShell = document.getElementById('gameShell');
      var stage = document.getElementById('gameStage');
      var canvas = document.getElementById('gameCanvas');
      var menuSlot = document.getElementById('menuStartSlot');
      var menuPlayBtn = document.getElementById('menuPlayBtn');
      var overlay = document.getElementById('stateOverlay');
      var ovTitle = document.getElementById('ovTitle');
      var ovSub = document.getElementById('ovSub');
      var ovBtn = document.getElementById('ovBtn');
      var muteBtn = document.getElementById('muteBtn');
      var pauseBtn = document.getElementById('pauseBtn');
      var fullscreenBtn = document.getElementById('fullscreenBtn');
      var jumpBtn = document.getElementById('jumpBtn');
      var attackBtn = document.getElementById('attackBtn');
      var leftBtn = document.getElementById('leftBtn');
      var rightBtn = document.getElementById('rightBtn');
      var dpadWrap = document.getElementById('dpadWrap');
      var controlsHint = document.getElementById('controlsHint');
      var rotateHint = document.getElementById('rotateHint');
      var dismissRotateBtn = document.getElementById('dismissRotateBtn');
      var rotateDismissed = false;

      function syncStageScale() {
        if (!stage) return;
        var w = stage.clientWidth;
        if (w > 0) {
          stage.style.setProperty('--stage-scale', String(w / ${LOGICAL_STAGE_WIDTH}));
        }
      }
      syncStageScale();
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(syncStageScale).observe(stage);
      } else {
        window.addEventListener('resize', syncStageScale);
      }

      function syncOrientationHint() {
        var portraitPhone = window.innerWidth < 768 && window.innerHeight > window.innerWidth;
        if (!portraitPhone) rotateDismissed = false;
        if (portraitPhone && !rotateDismissed) rotateHint.classList.remove('hidden');
        else rotateHint.classList.add('hidden');
      }
      syncOrientationHint();
      window.addEventListener('resize', syncOrientationHint);
      window.addEventListener('orientationchange', syncOrientationHint);
      dismissRotateBtn.addEventListener('click', function() {
        rotateDismissed = true;
        rotateHint.classList.add('hidden');
      });

      var currentMode = 'menu';
      var engine = window.RenderiaRunnerEngine.createRunnerEngine({
        canvas: canvas,
        config: GAME_CONFIG,
        assetUrls: ASSET_URLS,
        customAudioData: CUSTOM_AUDIO,
        initialState: 'menu',
        onStateChange: function(snap) {
          currentMode = snap.mode;
          if (dpadWrap && controlsHint) {
            var isPlat = snap.gameplayMode === 'platformer';
            dpadWrap.style.display = isPlat ? 'flex' : 'none';
            if (attackBtn) {
              attackBtn.style.display = isPlat && snap.hasHeroAttack ? 'inline-flex' : 'none';
            }
            controlsHint.textContent = isPlat
              ? 'Клавиатура: ←/→ или A/D — движение · Пробел/↑ — прыжок' + (snap.hasHeroAttack ? ' · J/X/F — атака' : '') + ' · Пауза: P'
              : 'Клавиатура: Пробел / Стрелка вверх / Тап по экрану · Пауза: P';
          }
          menuSlot.style.display = snap.mode === 'menu' ? 'block' : 'none';
          if (snap.mode === 'paused') {
            ovTitle.textContent = 'Пауза';
            ovSub.textContent = 'Уровень: ' + snap.levelName;
            ovBtn.textContent = 'Продолжить';
            overlay.classList.remove('hidden');
          } else if (snap.mode === 'levelComplete') {
            ovTitle.textContent = 'Уровень пройден!';
            var lcGoals = (snap.bonusGoalsResults || []).map(function(g) {
              return (g.isNote ? '• ' : g.achieved ? '✓ ' : '○ ') + g.label;
            });
            var lcParts = [
              'Собрано предметов: ' + (snap.collectedCount || 0),
              'Игровые очки: ' + snap.score,
              snap.bonusPoints ? ('Бонус уровня: +' + snap.bonusPoints + ' игр. очков') : '',
              snap.earnedStar ? '★ Бонусная звезда!' : ''
            ].concat(lcGoals).filter(Boolean);
            ovSub.textContent = lcParts.join(' · ');
            ovBtn.textContent = 'Следующий уровень';
            overlay.classList.remove('hidden');
          } else if (snap.mode === 'gameOver') {
            ovTitle.textContent = snap.timeUp ? 'Время вышло!' : 'Попробуй ещё раз!';
            ovSub.textContent = (snap.timeUp ? 'Таймер закончился. ' : 'Закончились жизни. ') + 'Игровые очки: ' + snap.score;
            ovBtn.textContent = 'Сыграть заново';
            overlay.classList.remove('hidden');
          } else if (snap.mode === 'victory') {
            ovTitle.textContent = 'Победа! Все уровни пройдены!';
            var vGoals = (snap.bonusGoalsResults || []).map(function(g) {
              return (g.isNote ? '• ' : g.achieved ? '✓ ' : '○ ') + g.label;
            });
            var vParts = [
              'Итоговый счёт: ' + snap.score + ' игр. очков',
              'Предметов собрано: ' + (snap.collectedCount || 0),
              snap.bonusPoints ? ('Бонус: +' + snap.bonusPoints) : '',
              snap.earnedStar ? '★ Звезда выполнена!' : ''
            ].concat(vGoals).filter(Boolean);
            ovSub.textContent = vParts.join(' · ');
            ovBtn.textContent = 'Сыграть снова';
            overlay.classList.remove('hidden');
          } else {
            overlay.classList.add('hidden');
          }
        }
      });

      menuPlayBtn.addEventListener('click', function() {
        try {
          if (screen.orientation && typeof screen.orientation.lock === 'function') {
            screen.orientation.lock('landscape').catch(function(){});
          }
        } catch(e) {}
        engine.startGame(0);
      });
      ovBtn.addEventListener('click', function() {
        if (currentMode === 'paused') engine.togglePause();
        else if (currentMode === 'levelComplete') engine.nextLevel();
        else engine.startGame(0);
      });
      pauseBtn.addEventListener('click', function() { engine.togglePause(); });
      jumpBtn.addEventListener('pointerdown', function(e) {
        e.preventDefault();
        engine.jump();
      });
      if (attackBtn) {
        attackBtn.addEventListener('pointerdown', function(e) {
          e.preventDefault();
          if (engine.attack) engine.attack();
        });
      }
      function bindHoldBtn(el, dir) {
        if (!el) return;
        el.addEventListener('pointerdown', function(e) {
          e.preventDefault();
          if (engine.setControl) engine.setControl(dir, true);
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(function(evt) {
          el.addEventListener(evt, function() {
            if (engine.setControl) engine.setControl(dir, false);
          });
        });
      }
      bindHoldBtn(leftBtn, 'left');
      bindHoldBtn(rightBtn, 'right');

      muteBtn.textContent = GAME_CONFIG.audio.enabled ? 'Звук: Вкл.' : 'Звук: Выкл.';
      muteBtn.addEventListener('click', function() {
        GAME_CONFIG.audio.enabled = !GAME_CONFIG.audio.enabled;
        muteBtn.textContent = GAME_CONFIG.audio.enabled ? 'Звук: Вкл.' : 'Звук: Выкл.';
        engine.updateConfig(GAME_CONFIG, ASSET_URLS, CUSTOM_AUDIO);
      });

      function syncFullscreenUi() {
        var nativeFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        var fallbackFs = Boolean(gameShell && gameShell.classList.contains('is-fullscreen'));
        var isFs = nativeFs || fallbackFs;
        if (fullscreenBtn) {
          fullscreenBtn.textContent = isFs ? 'Свернуть экран' : 'На весь экран';
        }
        syncStageScale();
      }
      if (fullscreenBtn) {
        fullscreenBtn.addEventListener('click', function() {
          var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
          if (fsEl) {
            if (document.exitFullscreen) {
              document.exitFullscreen().catch(function(){});
            } else if (document.webkitExitFullscreen) {
              document.webkitExitFullscreen();
            }
            if (gameShell) gameShell.classList.remove('is-fullscreen');
            syncFullscreenUi();
            return;
          }
          if (gameShell && gameShell.classList.contains('is-fullscreen')) {
            gameShell.classList.remove('is-fullscreen');
            syncFullscreenUi();
            return;
          }
          var target = gameShell || document.documentElement;
          if (target && target.requestFullscreen) {
            target.requestFullscreen().catch(function() {
              if (gameShell) gameShell.classList.add('is-fullscreen');
              syncFullscreenUi();
            });
          } else if (target && target.webkitRequestFullscreen) {
            target.webkitRequestFullscreen();
          } else if (gameShell) {
            gameShell.classList.add('is-fullscreen');
            syncFullscreenUi();
          }
        });
      }
      document.addEventListener('fullscreenchange', syncFullscreenUi);
      document.addEventListener('webkitfullscreenchange', syncFullscreenUi);
    })();
  </script>
</body>
</html>`;

  const safeSlug = (cfg.startScreen.title || 'renderia_game')
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40);

  return {
    html,
    fileName: `${safeSlug || 'Renderia_Game'}.html`,
    byteSize: new Blob([html]).size,
  };
}
