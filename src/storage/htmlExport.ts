import { resolvePresetAssetDataUrlAsync } from '../assets/starterLibrary';
import { STANDALONE_RUNNER_JS } from '../engine/runnerRuntimeScript';
import type { Project } from '../types/project';
import { getAllProjectBlobs } from './indexeddb';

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
  refs.add(cfg.startScreen.backgroundRef);
  Object.values(cfg.character.poses).forEach((r) => refs.add(r));
  cfg.levels.forEach((lvl) => {
    refs.add(lvl.backgroundRef);
    lvl.obstacleRefs.forEach((r) => refs.add(r));
    lvl.collectibleRefs.forEach((r) => refs.add(r));
    (lvl.enemyRefs || []).forEach((r) => refs.add(r));
  });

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

  const safeTitle = escapeHtml(cfg.startScreen.title || 'Моя игра');
  const safeAuthor = escapeHtml(project.studentDisplayName);

  const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${safeTitle} — RENDERIA GAME STUDIO</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: 100%; height: 100%;
      background: #F4F8F7; color: #263D45;
      font-family: "Onest", "Rubik", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      overflow: hidden;
    }
    .shell {
      width: min(98vw, 1020px);
      display: flex; flex-direction: column; gap: 10px; padding: 12px;
    }
    .topbar {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      background: #FFFFFF; border: 1px solid #DFE9E7; border-radius: 16px;
      padding: 10px 16px;
    }
    .title-wrap { display: flex; flex-direction: column; min-width: 0; }
    .game-title { font-weight: 800; font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .author { font-size: 12px; color: #667D82; }
    .controls-row { display: flex; align-items: center; gap: 8px; }
    button {
      font: inherit; cursor: pointer; border: none; border-radius: 12px;
      min-height: 42px; padding: 8px 16px; font-weight: 700;
      transition: transform 0.12s ease, opacity 0.12s ease;
    }
    button:active { transform: scale(0.97); }
    .btn-primary { background: #20B5A7; color: #FFFFFF; }
    .btn-ghost { background: #F4F8F7; color: #263D45; border: 1px solid #DFE9E7; }
    .stage {
      position: relative; width: 100%; aspect-ratio: 16 / 9;
      background: #1B2C32; border-radius: 20px; overflow: hidden;
      border: 2px solid #DFE9E7; box-shadow: 0 18px 40px rgba(38,61,69,0.12);
    }
    canvas { width: 100%; height: 100%; display: block; }
    .overlay {
      position: absolute; inset: 0; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 14px;
      background: rgba(20, 34, 40, 0.58); color: #FFFFFF; text-align: center; padding: 20px;
    }
    .overlay.hidden { display: none; }
    .overlay h2 { margin: 0; font-size: clamp(22px, 4vw, 34px); }
    .overlay p { margin: 0; font-size: 15px; opacity: 0.92; max-width: 480px; }
    .btn-start {
      background: ${escapeHtml(cfg.startScreen.buttonColor || '#F3C54A')};
      color: ${escapeHtml(cfg.startScreen.buttonTextColor || '#263D45')};
      font-size: 18px; padding: 12px 30px;
      border-radius: ${cfg.startScreen.buttonSkin === 'pill' ? '999px' : cfg.startScreen.buttonSkin === 'chunky' ? '18px' : cfg.startScreen.buttonSkin === 'square' ? '6px' : '12px'};
      border: ${cfg.startScreen.buttonOutline ? '2px solid rgba(255,255,255,0.88)' : cfg.startScreen.buttonSkin === 'chunky' ? '2px solid rgba(38,61,69,0.22)' : 'none'};
      box-shadow: 0 6px 0 rgba(20,36,44,0.28);
      transform: scale(${cfg.startScreen.buttonScale || 1});
    }
    .touch-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
    }
    .jump-btn {
      flex: 1; min-height: 54px; font-size: 17px; background: #20B5A7; color: #FFFFFF;
      border-radius: 16px; touch-action: manipulation; user-select: none;
    }
  </style>
</head>
<body>
  <div class="shell">
    <div class="topbar">
      <div class="title-wrap">
        <div class="game-title">${safeTitle}</div>
        <div class="author">Автор: ${safeAuthor} · Создано в RENDERIA GAME STUDIO</div>
      </div>
      <div class="controls-row">
        <button id="muteBtn" class="btn-ghost" type="button">Звук: Вкл.</button>
        <button id="pauseBtn" class="btn-ghost" type="button">Пауза</button>
      </div>
    </div>

    <div class="stage">
      <canvas id="gameCanvas" width="960" height="540"></canvas>
      <div id="menuStartSlot" style="position:absolute; ${
        cfg.startScreen.layoutPreset === 'hero-center'
          ? 'left:50%; bottom:32px; transform:translateX(-50%);'
          : cfg.startScreen.layoutPreset === 'hero-bottom'
            ? 'right:44px; bottom:36px;'
            : cfg.startScreen.layoutPreset === 'hero-left'
              ? 'right:48px; bottom:40px;'
              : 'left:48px; bottom:40px;'
      } z-index:4;">
        <button id="menuPlayBtn" class="btn-start" type="button">${escapeHtml(cfg.startScreen.buttonText || 'Начать игру')}</button>
      </div>
      <div id="stateOverlay" class="overlay hidden">
        <h2 id="ovTitle"></h2>
        <p id="ovSub"></p>
        <button id="ovBtn" class="btn-start" type="button">Продолжить</button>
      </div>
    </div>

    <div class="touch-bar">
      <span style="font-size:13px; color:#667D82;">Клавиатура: Пробел / Стрелка вверх · Пауза: Esc</span>
      <button id="jumpBtn" class="jump-btn" type="button">ПРЫЖОК</button>
    </div>
  </div>

  <script>
    ${STANDALONE_RUNNER_JS}
  </script>
  <script>
    (function() {
      var GAME_CONFIG = ${JSON.stringify(cfg).replace(/</g, '\\u003c')};
      var ASSET_URLS = ${JSON.stringify(assetUrls).replace(/</g, '\\u003c')};
      var CUSTOM_AUDIO = ${JSON.stringify(customAudioData).replace(/</g, '\\u003c')};

      var canvas = document.getElementById('gameCanvas');
      var menuSlot = document.getElementById('menuStartSlot');
      var menuPlayBtn = document.getElementById('menuPlayBtn');
      var overlay = document.getElementById('stateOverlay');
      var ovTitle = document.getElementById('ovTitle');
      var ovSub = document.getElementById('ovSub');
      var ovBtn = document.getElementById('ovBtn');
      var muteBtn = document.getElementById('muteBtn');
      var pauseBtn = document.getElementById('pauseBtn');
      var jumpBtn = document.getElementById('jumpBtn');

      var currentMode = 'menu';
      var engine = window.RenderiaRunnerEngine.createRunnerEngine({
        canvas: canvas,
        config: GAME_CONFIG,
        assetUrls: ASSET_URLS,
        customAudioData: CUSTOM_AUDIO,
        initialState: 'menu',
        onStateChange: function(snap) {
          currentMode = snap.mode;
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

      menuPlayBtn.addEventListener('click', function() { engine.startGame(0); });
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

      muteBtn.textContent = GAME_CONFIG.audio.enabled ? 'Звук: Вкл.' : 'Звук: Выкл.';
      muteBtn.addEventListener('click', function() {
        GAME_CONFIG.audio.enabled = !GAME_CONFIG.audio.enabled;
        muteBtn.textContent = GAME_CONFIG.audio.enabled ? 'Звук: Вкл.' : 'Звук: Выкл.';
        engine.updateConfig(GAME_CONFIG, ASSET_URLS, CUSTOM_AUDIO);
      });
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
