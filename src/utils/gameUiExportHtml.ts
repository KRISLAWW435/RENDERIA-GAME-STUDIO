import type { GameUiConfig } from '../types/project';
import {
  buildGameUiCss,
  getGameUiSvgIconSpec,
  normalizeGameUiConfig,
  resolveGameUiTokens,
  svgSpecToHtml,
} from './gameUiThemes';

export function buildExportedGameUiBundle(rawUiConfig?: Partial<GameUiConfig> | null): {
  css: string;
  markupHtml: string;
  iconsJson: string;
  configJson: string;
} {
  const cfg = normalizeGameUiConfig(rawUiConfig);
  const tokens = resolveGameUiTokens(cfg);
  const css = buildGameUiCss(cfg);

  const iconSvgMap = {
    heartFull: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'heart-full', tokens)),
    heartEmpty: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'heart-empty', tokens)),
    coin: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'coin', tokens)),
    score: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'score', tokens)),
    goal: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'goal', tokens)),
    pause: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'pause', tokens)),
    play: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'play', tokens)),
    restart: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'restart', tokens)),
    menu: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'menu', tokens)),
    victory: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'victory', tokens)),
    defeat: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'defeat', tokens)),
    timer: svgSpecToHtml(getGameUiSvgIconSpec(cfg.themeId, 'timer', tokens)),
  };

  const markupHtml = `
  <div id="rgsUiRoot" class="rgs-ui-root" data-ui-theme="${cfg.themeId}" data-ui-shape="${cfg.panelShape}" style="position:absolute;inset:0;pointer-events:none;z-index:12;display:none;">
    <div id="rgsHudWrap" class="rgs-hud-wrap" data-layout="${cfg.hudLayout}">
      <div class="rgs-hud-row">
        <div class="rgs-hud-cluster rgs-hud-cluster-left">
          <div id="rgsHealthPanel" class="rgs-panel"></div>
          <div id="rgsGoalPanel" class="rgs-panel rgs-panel-goal">
            <span class="rgs-ui-icon">${iconSvgMap.goal}</span>
            <div class="rgs-metric-col">
              <span class="rgs-metric-label">Миссия</span>
              <span id="rgsGoalText" class="rgs-goal-text"></span>
              <div id="rgsMissionSubtasks" style="display:none;flex-wrap:wrap;gap:8px;margin-top:2px;font-size:10px;font-weight:700;"></div>
              <div class="rgs-goal-track"><div id="rgsGoalFill" class="rgs-goal-fill" style="width:0%"></div></div>
            </div>
          </div>
        </div>
        <div class="rgs-hud-cluster rgs-hud-cluster-center">
          <div id="rgsTimerPanel" class="rgs-panel" style="display:none;">
            <span class="rgs-ui-icon">${iconSvgMap.timer}</span>
            <div class="rgs-metric-col">
              <span class="rgs-metric-label">Время</span>
              <span id="rgsTimerVal" class="rgs-metric-val"></span>
            </div>
          </div>
          <div id="rgsCompactGoalPanel" class="rgs-panel rgs-panel-goal" style="display:none;">
            <span class="rgs-ui-icon">${iconSvgMap.goal}</span>
            <span id="rgsCompactGoalText" class="rgs-goal-text"></span>
          </div>
        </div>
        <div class="rgs-hud-cluster rgs-hud-cluster-right">
          <div id="rgsStatsGroup" class="rgs-panel rgs-hud-group">
            <div id="rgsCoinsPanel" class="rgs-hud-group-item">
              <span class="rgs-ui-icon rgs-coin-spin">${iconSvgMap.coin}</span>
              <div class="rgs-metric-col">
                <span class="rgs-metric-label">Монеты</span>
                <span id="rgsCoinsVal" class="rgs-metric-val">0</span>
              </div>
            </div>
            <span id="rgsCoinsScoreDiv" class="rgs-hud-divider" aria-hidden="true"></span>
            <div id="rgsScorePanel" class="rgs-hud-group-item">
              <span class="rgs-ui-icon">${iconSvgMap.score}</span>
              <div class="rgs-metric-col">
                <span class="rgs-metric-label">Очки</span>
                <span id="rgsScoreVal" class="rgs-metric-val">0</span>
              </div>
            </div>
            <span id="rgsScoreLevelDiv" class="rgs-hud-divider" aria-hidden="true"></span>
            <div id="rgsLevelPanel" class="rgs-hud-group-item">
              <div class="rgs-level-prog-wrap">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                  <span id="rgsLevelName" class="rgs-metric-label">Ур.</span>
                  <span id="rgsLevelRatio" class="rgs-level-name"></span>
                </div>
                <div class="rgs-goal-track" style="min-width:54px;"><div id="rgsLevelFill" class="rgs-goal-fill" style="width:0%"></div></div>
              </div>
            </div>
          </div>
          <button id="rgsHudPauseBtn" type="button" class="rgs-pause-btn" title="Пауза (P)">
            <span class="rgs-ui-icon" style="width:15px;height:15px;">${iconSvgMap.pause}</span>
            <span>Пауза</span>
          </button>
        </div>
      </div>
      <div id="rgsBossBar" class="rgs-panel rgs-boss-bar" style="display:none;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;font-weight:800;">
          <span id="rgsBossName"></span>
          <span id="rgsBossHpRatio"></span>
        </div>
        <div class="rgs-goal-track" style="height:8px;margin-top:0;"><div id="rgsBossFill" class="rgs-goal-fill" style="width:100%;background:#EF4444;"></div></div>
      </div>
      <div id="rgsToastBanner" class="rgs-panel rgs-toast-banner" style="display:none;"></div>
    </div>

    <div id="stateOverlay" class="rgs-overlay-backdrop" style="display:none;pointer-events:auto;">
      <div class="rgs-overlay-card">
        <div id="ovEmblem" class="rgs-overlay-emblem"></div>
        <h2 id="ovTitle" class="rgs-overlay-title"></h2>
        <p id="ovSub" class="rgs-overlay-sub"></p>
        <div class="rgs-stats-grid">
          <div class="rgs-stat-box">
            <span class="rgs-coin-spin" style="width:24px;height:24px;display:inline-flex;">${iconSvgMap.coin}</span>
            <div class="rgs-metric-col" style="text-align:left;">
              <span class="rgs-metric-label">Монеты</span>
              <span id="ovCoinsVal" class="rgs-metric-val">0</span>
            </div>
          </div>
          <div class="rgs-stat-box">
            <span style="width:24px;height:24px;display:inline-flex;">${iconSvgMap.score}</span>
            <div class="rgs-metric-col" style="text-align:left;">
              <span class="rgs-metric-label">Очки</span>
              <span id="ovScoreVal" class="rgs-metric-val">0</span>
            </div>
          </div>
        </div>
        <div id="ovMissionStats" style="display:none;width:100%;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;text-align:left;font-size:11px;font-weight:700;"></div>
        <div id="ovMissionList" class="rgs-bonus-list" style="display:none;"></div>
        <div id="ovBonusMeta" style="font-size:12px;font-weight:700;color:var(--rgs-accent);display:none;"></div>
        <div id="ovBonusList" class="rgs-bonus-list" style="display:none;"></div>
        <div id="ovActions" class="rgs-overlay-actions"></div>
      </div>
    </div>
  </div>`;

  return {
    css,
    markupHtml,
    iconsJson: JSON.stringify(iconSvgMap).replace(/</g, '\\u003c'),
    configJson: JSON.stringify(cfg).replace(/</g, '\\u003c'),
  };
}
