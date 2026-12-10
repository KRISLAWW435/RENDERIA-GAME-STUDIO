import { useEffect, useMemo, useRef, useState } from 'react';
import { LOGICAL_STAGE_HEIGHT, LOGICAL_STAGE_WIDTH } from '../../engine/startScreenLayout';
import type { RunnerEngineSnapshot } from '../../engine/gameRuntime';
import type { GameUiConfig } from '../../types/project';
import {
  buildGameUiCss,
  getGameUiSvgIconSpec,
  normalizeGameUiConfig,
  resolveGameUiTokens,
  type GameUiSvgIconKind,
  type ResolvedGameUiTokens,
} from '../../utils/gameUiThemes';

const SVG_ATTR_TO_REACT: Record<string, string> = {
  'stroke-width': 'strokeWidth',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'fill-rule': 'fillRule',
  'clip-rule': 'clipRule',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-dashoffset': 'strokeDashoffset',
  'stroke-opacity': 'strokeOpacity',
  'fill-opacity': 'fillOpacity',
};

function toReactSvgProps(attrs: Record<string, string | number>): Record<string, string | number> {
  const mapped: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(attrs)) {
    mapped[SVG_ATTR_TO_REACT[k] ?? k] = v;
  }
  return mapped;
}

export function GameUiSvgIcon({
  themeId,
  kind,
  tokens,
  className = '',
}: {
  themeId: GameUiConfig['themeId'];
  kind: GameUiSvgIconKind;
  tokens: ResolvedGameUiTokens;
  className?: string;
}) {
  const spec = useMemo(
    () => getGameUiSvgIconSpec(themeId, kind, tokens),
    [themeId, kind, tokens],
  );
  return (
    <svg
      viewBox={spec.viewBox}
      className={className}
      aria-hidden="true"
    >
      {spec.elements.map((el, idx) => {
        const reactProps = toReactSvgProps(el.attrs);
        if (el.tag === 'path') {
          return <path key={idx} {...(reactProps as React.SVGProps<SVGPathElement>)} />;
        }
        if (el.tag === 'circle') {
          return <circle key={idx} {...(reactProps as React.SVGProps<SVGCircleElement>)} />;
        }
        if (el.tag === 'rect') {
          return <rect key={idx} {...(reactProps as React.SVGProps<SVGRectElement>)} />;
        }
        if (el.tag === 'polygon') {
          return <polygon key={idx} {...(reactProps as React.SVGProps<SVGPolygonElement>)} />;
        }
        if (el.tag === 'ellipse') {
          return <ellipse key={idx} {...(reactProps as React.SVGProps<SVGEllipseElement>)} />;
        }
        return null;
      })}
    </svg>
  );
}

interface GameUiStageOverlayProps {
  uiConfig?: Partial<GameUiConfig> | null;
  snap: RunnerEngineSnapshot;
  stageScale: number;
  previewAllowNextOnVictory?: boolean;
  suppressPauseOverlay?: boolean;
  onTogglePause: () => void;
  onContinue: () => void;
  onRestartLevel: () => void;
  onNextLevel: () => void;
  onRestartGame: () => void;
  onReturnToMenu: () => void;
  onExitEditorPlaytest?: () => void;
}

export function GameUiStageOverlay({
  uiConfig,
  snap,
  stageScale,
  previewAllowNextOnVictory = false,
  suppressPauseOverlay = false,
  onTogglePause,
  onContinue,
  onRestartLevel,
  onNextLevel,
  onRestartGame,
  onReturnToMenu,
  onExitEditorPlaytest,
}: GameUiStageOverlayProps) {
  const cfg = useMemo(() => normalizeGameUiConfig(uiConfig), [uiConfig]);
  const tokens = useMemo(() => resolveGameUiTokens(cfg), [cfg]);
  const cssText = useMemo(() => buildGameUiCss(cfg), [cfg]);

  // Smooth count-up interpolation for Score
  const [displayScore, setDisplayScore] = useState(snap.score);
  const [scorePopKey, setScorePopKey] = useState(0);
  const prevTargetScoreRef = useRef(snap.score);
  const currentDisplayScoreRef = useRef(snap.score);

  useEffect(() => {
    const target = snap.score;
    const prev = prevTargetScoreRef.current;
    prevTargetScoreRef.current = target;
    if (target > prev) {
      setScorePopKey((k) => k + 1);
    }
    if (target === currentDisplayScoreRef.current) return;

    const startVal = currentDisplayScoreRef.current;
    const diff = target - startVal;
    const startTs = performance.now();
    const duration = Math.min(260, Math.max(90, Math.abs(diff) * 14));
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + diff * eased);
      currentDisplayScoreRef.current = next;
      setDisplayScore(next);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [snap.score]);

  // Coin gain pop animation
  const coinsVal = snap.coinsCount ?? 0;
  const [coinPopKey, setCoinPopKey] = useState(0);
  const prevCoinsRef = useRef(coinsVal);
  useEffect(() => {
    if (coinsVal > prevCoinsRef.current) {
      setCoinPopKey((k) => k + 1);
    }
    prevCoinsRef.current = coinsVal;
  }, [coinsVal]);

  // Heart loss / heal animation tracking
  const prevLivesRef = useRef(snap.lives);
  const [lostSlotIdx, setLostSlotIdx] = useState<number | null>(null);
  const [healedSlotIdx, setHealedSlotIdx] = useState<number | null>(null);

  useEffect(() => {
    const prev = prevLivesRef.current;
    const curr = snap.lives;
    prevLivesRef.current = curr;
    if (curr < prev) {
      setLostSlotIdx(Math.max(0, curr));
      const timer = setTimeout(() => setLostSlotIdx(null), 460);
      return () => clearTimeout(timer);
    }
    if (curr > prev) {
      setHealedSlotIdx(Math.max(0, curr - 1));
      const timer = setTimeout(() => setHealedSlotIdx(null), 460);
      return () => clearTimeout(timer);
    }
  }, [snap.lives]);

  if (snap.mode === 'menu' || snap.mode === 'ready') {
    return null;
  }

  const maxLives = Math.max(1, snap.maxLives || 3);
  const livesClamped = Math.max(0, Math.min(maxLives, snap.lives));
  const hpPct = Math.round((livesClamped / maxLives) * 100);
  const vis = cfg.visibility;

  const hasGoalTarget = snap.goalType === 'collect_n' || snap.goalType === 'collect_and_portal';
  const goalCurrent = snap.goalCurrent ?? snap.collectedCount;
  const goalTarget = Math.max(1, snap.goalTarget ?? 5);
  const goalPct = hasGoalTarget
    ? Math.min(100, Math.round((goalCurrent / goalTarget) * 100))
    : snap.goalAchieved
      ? 100
      : Math.min(95, Math.round(snap.progress * 100));

  const goalSummaryText = hasGoalTarget
    ? `${goalCurrent}/${goalTarget}${snap.goalType === 'collect_and_portal' ? (snap.goalAchieved ? ' → Портал!' : ' + портал') : ''}`
    : snap.primaryGoalLabel || 'К финишу!';

  const totalCoinsForVictory =
    snap.mode === 'victory' ? (snap.totalCoinsCount ?? coinsVal) : coinsVal;

  const isOverlayOpen =
    (snap.mode === 'paused' && !suppressPauseOverlay) ||
    snap.mode === 'levelComplete' ||
    snap.mode === 'gameOver' ||
    snap.mode === 'victory';

  return (
    <div
      className="rgs-ui-root pointer-events-none absolute top-0 left-0 z-20 overflow-hidden"
      data-ui-theme={cfg.themeId}
      data-ui-shape={cfg.panelShape}
      style={{
        width: `${LOGICAL_STAGE_WIDTH}px`,
        height: `${LOGICAL_STAGE_HEIGHT}px`,
        transform: `scale(${stageScale})`,
        transformOrigin: 'top left',
      }}
    >
      <style>{cssText}</style>

      {/* Active Gameplay HUD */}
      <div className="rgs-hud-wrap" data-layout={cfg.hudLayout} data-testid="game-themed-hud">
        <div className="rgs-hud-row">
          {/* Left Cluster: Health / Lives + Goal */}
          <div className="rgs-hud-cluster rgs-hud-cluster-left">
            {(vis.showHealth || vis.showLives) && (
              <div className="rgs-panel" data-testid="hud-health-panel">
                {!vis.showHealth ? (
                  <div className="flex items-center gap-1.5" aria-label={`Жизни: ${livesClamped} из ${maxLives}`}>
                    <span className="rgs-ui-icon">
                      <GameUiSvgIcon
                        themeId={cfg.themeId}
                        kind={livesClamped > 0 ? 'heart-full' : 'heart-empty'}
                        tokens={tokens}
                      />
                    </span>
                    <div className="rgs-metric-col">
                      <span className="rgs-metric-label">Жизни</span>
                      <span className="rgs-metric-val">×{livesClamped}</span>
                    </div>
                  </div>
                ) : cfg.healthMode === 'hearts' ? (
                  <div className="rgs-hearts-list" aria-label={`Жизни: ${livesClamped} из ${maxLives}`}>
                    {Array.from({ length: maxLives }).map((_, idx) => {
                      const filled = idx < livesClamped;
                      const slotClass = [
                        'rgs-heart-slot',
                        !filled ? 'is-empty' : '',
                        lostSlotIdx === idx ? 'is-lost' : '',
                        healedSlotIdx === idx ? 'is-healed' : '',
                      ]
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <span key={idx} className={slotClass}>
                          <GameUiSvgIcon
                            themeId={cfg.themeId}
                            kind={filled ? 'heart-full' : 'heart-empty'}
                            tokens={tokens}
                          />
                        </span>
                      );
                    })}
                    {vis.showLives && cfg.hudLayout !== 'compact-split' && (
                      <span className="rgs-metric-val" style={{ fontSize: '13px', marginLeft: '3px' }}>
                        {livesClamped}/{maxLives}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="rgs-ui-icon">
                      <GameUiSvgIcon
                        themeId={cfg.themeId}
                        kind={livesClamped > 0 ? 'heart-full' : 'heart-empty'}
                        tokens={tokens}
                      />
                    </span>
                    <div className="rgs-metric-col">
                      <span className="rgs-metric-label">Здоровье</span>
                      <div className="rgs-hp-bar-track">
                        <div className="rgs-hp-bar-fill" style={{ width: `${hpPct}%` }} />
                      </div>
                    </div>
                    {vis.showLives && (
                      <span className="rgs-metric-val" style={{ fontSize: '13px' }}>
                        ×{livesClamped}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {vis.showGoal && cfg.hudLayout !== 'compact-split' && (
              <div
                className={`rgs-panel rgs-panel-goal ${snap.goalAchieved ? 'is-done' : ''}`}
                data-testid="hud-goal-panel"
              >
                <span className="rgs-ui-icon">
                  <GameUiSvgIcon themeId={cfg.themeId} kind="goal" tokens={tokens} />
                </span>
                <div className="rgs-metric-col">
                  <span className="rgs-metric-label">Цель уровня</span>
                  <span className="rgs-goal-text" title={snap.primaryGoalLabel || goalSummaryText}>
                    {goalSummaryText}
                  </span>
                  <div className="rgs-goal-track">
                    <div className="rgs-goal-fill" style={{ width: `${goalPct}%` }} />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Center Cluster: Timer + Compact Goal */}
          <div className="rgs-hud-cluster rgs-hud-cluster-center">
            {vis.showTimer && snap.timeRemaining !== null && (
              <div
                className="rgs-panel"
                style={{
                  borderColor:
                    Math.ceil(snap.timeRemaining) <= 10 ? '#EF4444' : undefined,
                }}
                data-testid="hud-timer-panel"
              >
                <span className="rgs-ui-icon">
                  <GameUiSvgIcon themeId={cfg.themeId} kind="timer" tokens={tokens} />
                </span>
                <div className="rgs-metric-col">
                  <span className="rgs-metric-label">Время</span>
                  <span className="rgs-metric-val">{Math.ceil(snap.timeRemaining)}с</span>
                </div>
              </div>
            )}

            {vis.showGoal && cfg.hudLayout === 'compact-split' && (
              <div
                className={`rgs-panel rgs-panel-goal ${snap.goalAchieved ? 'is-done' : ''}`}
                data-testid="hud-goal-panel"
              >
                <span className="rgs-ui-icon">
                  <GameUiSvgIcon themeId={cfg.themeId} kind="goal" tokens={tokens} />
                </span>
                <span className="rgs-goal-text">{goalSummaryText}</span>
              </div>
            )}
          </div>

          {/* Right Cluster: Coins + Score + Level Progress + Pause */}
          <div className="rgs-hud-cluster rgs-hud-cluster-right">
            {vis.showCoins && (
              <div key={`coin-${coinPopKey}`} className="rgs-panel rgs-coin-pop" data-testid="hud-coins-panel">
                <span className="rgs-ui-icon rgs-coin-spin">
                  <GameUiSvgIcon themeId={cfg.themeId} kind="coin" tokens={tokens} />
                </span>
                <div className="rgs-metric-col">
                  <span className="rgs-metric-label">Монеты</span>
                  <span className="rgs-metric-val">{coinsVal}</span>
                </div>
              </div>
            )}

            {vis.showScore && (
              <div className="rgs-panel" data-testid="hud-score-panel">
                <span className="rgs-ui-icon">
                  <GameUiSvgIcon themeId={cfg.themeId} kind="score" tokens={tokens} />
                </span>
                <div className="rgs-metric-col">
                  <span className="rgs-metric-label">Очки</span>
                  <span key={`sc-${scorePopKey}`} className="rgs-metric-val rgs-score-pop">
                    {displayScore}
                  </span>
                </div>
              </div>
            )}

            {vis.showLevelProgress && cfg.hudLayout !== 'compact-split' && (
              <div className="rgs-panel" data-testid="hud-level-panel">
                <div className="rgs-level-prog-wrap">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rgs-level-name">{snap.levelName}</span>
                    <span className="rgs-metric-label">
                      {snap.levelIndex + 1}/{snap.totalLevels}
                    </span>
                  </div>
                  <div className="rgs-goal-track">
                    <div
                      className="rgs-goal-fill"
                      style={{ width: `${Math.round(snap.progress * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {vis.showPauseButton && (
              <button
                type="button"
                onClick={onTogglePause}
                className="rgs-pause-btn"
                aria-label={snap.mode === 'paused' ? 'Продолжить игру' : 'Поставить на паузу'}
                title="Пауза (P)"
                data-testid="hud-pause-btn"
              >
                <span className="rgs-ui-icon" style={{ width: '16px', height: '16px' }}>
                  <GameUiSvgIcon
                    themeId={cfg.themeId}
                    kind={snap.mode === 'paused' ? 'play' : 'pause'}
                    tokens={tokens}
                  />
                </span>
                <span>{snap.mode === 'paused' ? 'Идет пауза' : 'Пауза'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Boss Health Bar */}
        {snap.hasBoss && (
          <div className="rgs-panel rgs-boss-bar" data-testid="hud-boss-bar">
            <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold">
              <span>БОСС: {snap.bossName || 'Босс'}</span>
              <span>
                {snap.bossHp ?? 0}/{snap.bossMaxHp ?? 1}
              </span>
            </div>
            <div className="rgs-goal-track" style={{ height: '8px', marginTop: 0 }}>
              <div
                className="rgs-goal-fill"
                style={{
                  width: `${Math.round(
                    ((snap.bossHp ?? 0) / Math.max(1, snap.bossMaxHp ?? 1)) * 100,
                  )}%`,
                  background:
                    (snap.bossHp ?? 0) <= Math.ceil((snap.bossMaxHp ?? 1) * 0.5)
                      ? '#F97316'
                      : '#EF4444',
                }}
              />
            </div>
          </div>
        )}

        {/* Energy boost / Door key / Portal Hint / Checkpoint Toast */}
        {(snap.energyBoostSec ?? 0) > 0 && (
          <div className="rgs-panel rgs-toast-banner" style={{ borderColor: '#F59E0B', color: '#FEF3C7' }}>
            ⚡ Ускорение: {Math.ceil(snap.energyBoostSec || 0)}с
          </div>
        )}
        {(snap.keysRequiredCount ?? 0) > 0 && (
          <div className="rgs-panel rgs-toast-banner" style={{ borderColor: (snap.keysCollectedCount ?? 0) >= (snap.keysRequiredCount ?? 1) ? '#10B981' : '#F59E0B' }}>
            🔑 Ключи: {snap.keysCollectedCount ?? 0}/{snap.keysRequiredCount ?? 1}
          </div>
        )}
        {snap.portalHintText && (
          <div className="rgs-panel rgs-toast-banner">{snap.portalHintText}</div>
        )}
        {snap.checkpointToast && (
          <div className="rgs-panel rgs-toast-banner">✓ {snap.checkpointToast}</div>
        )}
      </div>

      {/* Game State Overlays: Pause / Victory / LevelComplete / Defeat */}
      {isOverlayOpen && (
        <div
          className="rgs-overlay-backdrop pointer-events-auto"
          data-testid={`game-overlay-${snap.mode}`}
        >
          <div className="rgs-overlay-card">
            <div
              className={`rgs-overlay-emblem ${
                snap.mode === 'victory' || snap.mode === 'levelComplete' ? 'is-victory' : ''
              }`}
            >
              <span className="w-8 h-8 inline-flex">
                <GameUiSvgIcon
                  themeId={cfg.themeId}
                  kind={
                    snap.mode === 'paused'
                      ? 'pause'
                      : snap.mode === 'gameOver'
                        ? 'defeat'
                        : 'victory'
                  }
                  tokens={tokens}
                />
              </span>
            </div>

            <h3 className="rgs-overlay-title">
              {snap.mode === 'paused'
                ? 'Пауза'
                : snap.mode === 'levelComplete'
                  ? 'Уровень пройден!'
                  : snap.mode === 'gameOver'
                    ? snap.timeUp
                      ? 'Время вышло!'
                      : 'Поражение!'
                    : 'Победа! Все уровни пройдены!'}
            </h3>

            <p className="rgs-overlay-sub">
              {snap.mode === 'paused'
                ? `${snap.levelName} · ${snap.primaryGoalLabel || 'Доберись до финиша'}`
                : snap.mode === 'gameOver'
                  ? snap.timeUp
                    ? 'Таймер уровня истёк. Попробуй пройти маршрут быстрее!'
                    : `Закончились жизни (0 из ${maxLives}). Попробуй ещё раз — ты справишься!`
                  : snap.levelCompleteReason ||
                    'Отличная работа! Все испытания уровня выполнены.'}
            </p>

            {/* Stats Grid */}
            <div className="rgs-stats-grid">
              <div className="rgs-stat-box">
                <span className="w-6 h-6 inline-flex rgs-coin-spin shrink-0">
                  <GameUiSvgIcon themeId={cfg.themeId} kind="coin" tokens={tokens} />
                </span>
                <div className="rgs-metric-col text-left">
                  <span className="rgs-metric-label">Монеты</span>
                  <span className="rgs-metric-val">{totalCoinsForVictory}</span>
                </div>
              </div>
              <div className="rgs-stat-box">
                <span className="w-6 h-6 inline-flex shrink-0">
                  <GameUiSvgIcon themeId={cfg.themeId} kind="score" tokens={tokens} />
                </span>
                <div className="rgs-metric-col text-left">
                  <span className="rgs-metric-label">Очки</span>
                  <span className="rgs-metric-val">{snap.score}</span>
                </div>
              </div>
            </div>

            {(snap.mode === 'levelComplete' || snap.mode === 'victory') && (
              <div className="w-full text-xs font-bold" style={{ color: 'var(--rgs-accent)' }}>
                {snap.collectedCount !== totalCoinsForVictory &&
                  `Предметов собрано: ${snap.collectedCount} · `}
                {snap.bonusPoints > 0 && `Бонус: +${snap.bonusPoints} · `}
                {snap.earnedStar && '★ Звезда выполнена!'}
                {snap.timeElapsed > 0 && ` · Время: ${snap.timeElapsed}с`}
              </div>
            )}

            {snap.mode !== 'paused' &&
              snap.bonusGoalsResults &&
              snap.bonusGoalsResults.length > 0 && (
                <div className="rgs-bonus-list">
                  {snap.bonusGoalsResults.map((bg, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2"
                      style={{
                        color: bg.achieved ? '#22C55E' : 'var(--rgs-muted)',
                        fontWeight: bg.achieved ? 700 : 500,
                      }}
                    >
                      <span>
                        {bg.isNote ? '•' : bg.achieved ? '✓' : '○'} {bg.label}
                      </span>
                      {bg.achieved && bg.rewardPoints > 0 && (
                        <span>+{bg.rewardPoints}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

            {/* Action Buttons */}
            <div className="rgs-overlay-actions">
              {snap.mode === 'paused' && (
                <>
                  <button
                    type="button"
                    onClick={onContinue}
                    className="rgs-btn-primary"
                  >
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={cfg.themeId} kind="play" tokens={tokens} />
                    </span>
                    <span>Продолжить</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRestartLevel}
                    className="rgs-btn-secondary"
                  >
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={cfg.themeId} kind="restart" tokens={tokens} />
                    </span>
                    <span>Начать уровень заново</span>
                  </button>
                  <button
                    type="button"
                    onClick={onReturnToMenu}
                    className="rgs-btn-secondary"
                  >
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={cfg.themeId} kind="menu" tokens={tokens} />
                    </span>
                    <span>Вернуться в меню</span>
                  </button>
                </>
              )}

              {(snap.mode === 'levelComplete' || snap.mode === 'victory') && (
                <>
                  {(snap.mode === 'levelComplete' || previewAllowNextOnVictory) && (
                    <button
                      type="button"
                      onClick={onNextLevel}
                      className="rgs-btn-primary"
                    >
                      <span>Следующий уровень →</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={snap.mode === 'victory' ? onRestartGame : onRestartLevel}
                    className={
                      snap.mode === 'victory' && !previewAllowNextOnVictory
                        ? 'rgs-btn-primary'
                        : 'rgs-btn-secondary'
                    }
                  >
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={cfg.themeId} kind="restart" tokens={tokens} />
                    </span>
                    <span>Пройти заново</span>
                  </button>
                  <button
                    type="button"
                    onClick={onReturnToMenu}
                    className="rgs-btn-secondary"
                  >
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={cfg.themeId} kind="menu" tokens={tokens} />
                    </span>
                    <span>Вернуться в меню</span>
                  </button>
                </>
              )}

              {snap.mode === 'gameOver' && (
                <>
                  <button
                    type="button"
                    onClick={onRestartLevel}
                    className="rgs-btn-primary"
                  >
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={cfg.themeId} kind="restart" tokens={tokens} />
                    </span>
                    <span>Пройти заново</span>
                  </button>
                  <button
                    type="button"
                    onClick={onReturnToMenu}
                    className="rgs-btn-secondary"
                  >
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={cfg.themeId} kind="menu" tokens={tokens} />
                    </span>
                    <span>Вернуться в меню</span>
                  </button>
                </>
              )}

              {onExitEditorPlaytest && (
                <button
                  type="button"
                  onClick={onExitEditorPlaytest}
                  className="rgs-btn-secondary"
                >
                  <span>Вернуться в редактор</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
