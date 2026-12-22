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
  cropXLogical?: number;
  cropYLogical?: number;
  overlayModalScale?: number;
  levels?: Array<{ id: string; name: string }>;
  previewAllowNextOnVictory?: boolean;
  suppressPauseOverlay?: boolean;
  neutralPrototypeMode?: boolean;
  onTogglePause: () => void;
  onContinue: () => void;
  onRestartLevel: () => void;
  onNextLevel: () => void;
  onRestartGame: () => void;
  onReturnToMenu: () => void;
  onOpenLevelSelect?: () => void;
  onExitEditorPlaytest?: () => void;
}

export function GameUiStageOverlay({
  uiConfig,
  snap,
  stageScale,
  cropXLogical = 0,
  cropYLogical = 0,
  overlayModalScale = 1,
  levels,
  previewAllowNextOnVictory = false,
  suppressPauseOverlay = false,
  neutralPrototypeMode = false,
  onTogglePause,
  onContinue,
  onRestartLevel,
  onNextLevel,
  onRestartGame,
  onReturnToMenu,
  onOpenLevelSelect,
  onExitEditorPlaytest,
}: GameUiStageOverlayProps) {
  const safeCropX = Math.max(0, Math.min(200, Math.round(cropXLogical)));
  const safeCropY = Math.max(0, Math.min(180, Math.round(cropYLogical)));
  const clampedModalScale = Math.max(0.85, Math.min(1.35, overlayModalScale || 1));
  const modalBtnMinHeightPx = Math.max(42, Math.round(44 * clampedModalScale));
  const modalBtnFontPx = Number((13.5 * Math.min(1.24, clampedModalScale)).toFixed(1));
  const modalBtnPadY = Math.max(8, Math.round(9 * clampedModalScale));
  const modalBtnPadX = Math.max(14, Math.round(18 * clampedModalScale));
  const modalCardMaxW = Math.round(490 * Math.min(1.28, clampedModalScale));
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

  const formatMmSs = (secRaw: number): string => {
    const s = Math.max(0, Math.round(secRaw || 0));
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  };

  const activeMissionTasks = (snap.missionTasks || []).filter((t) => t.kind !== 'timer');
  const activeSubtasks = activeMissionTasks.filter((t) => t.kind !== 'portal');
  const doneSubtasksCount = activeSubtasks.filter((t) => t.done).length;

  const hasGoalTarget = snap.goalType === 'collect_n' || snap.goalType === 'collect_and_portal';
  const goalCurrent = snap.goalCurrent ?? snap.collectedCount;
  const goalTarget = Math.max(1, snap.goalTarget ?? 5);
  const goalPct =
    activeSubtasks.length > 1
      ? Math.round((doneSubtasksCount / activeSubtasks.length) * 100)
      : activeSubtasks.length === 1
        ? Math.min(100, Math.round((activeSubtasks[0].current / Math.max(1, activeSubtasks[0].target)) * 100))
        : hasGoalTarget
          ? Math.min(100, Math.round((goalCurrent / goalTarget) * 100))
          : snap.goalAchieved
            ? 100
            : Math.min(95, Math.round(snap.progress * 100));

  const formatTaskHudChip = (t: NonNullable<RunnerEngineSnapshot['missionTasks']>[number]) => {
    if (t.kind === 'defeat_boss') {
      return `${t.shortHudLabel}: ${t.done ? '✓' : '0/1'}`;
    }
    if (t.kind === 'portal') {
      return snap.allSubtasksDone && activeSubtasks.length > 0 ? 'Портал открыт!' : 'Портал';
    }
    return `${t.shortHudLabel}: ${t.current}/${t.target}`;
  };

  const goalSummaryText =
    activeSubtasks.length === 1
      ? `${formatTaskHudChip(activeSubtasks[0])}${snap.allSubtasksDone ? ' → Портал!' : ' + портал'}`
      : activeSubtasks.length > 1
        ? snap.allSubtasksDone
          ? 'Всё готово → Портал!'
          : `Задания: ${doneSubtasksCount}/${activeSubtasks.length}`
        : hasGoalTarget
          ? `${goalCurrent}/${goalTarget}${snap.goalType === 'collect_and_portal' ? (snap.goalAchieved ? ' → Портал!' : ' + портал') : ''}`
          : snap.primaryGoalLabel || 'Доберись до портала';

  const totalCoinsForVictory =
    snap.mode === 'victory' ? (snap.totalCoinsCount ?? coinsVal) : coinsVal;

  const isOverlayOpen =
    (snap.mode === 'paused' && !suppressPauseOverlay) ||
    snap.mode === 'levelComplete' ||
    snap.mode === 'gameOver' ||
    snap.mode === 'victory';

  if (neutralPrototypeMode) {
    if (!isOverlayOpen) {
      return null;
    }
    return (
      <div
        className="pointer-events-auto absolute top-0 left-0 z-20 flex items-center justify-center bg-slate-900/55"
        data-testid="prototype-neutral-overlay"
        style={{
          width: `${LOGICAL_STAGE_WIDTH}px`,
          height: `${LOGICAL_STAGE_HEIGHT}px`,
          transform: `scale(${stageScale})`,
          transformOrigin: 'top left',
        }}
      >
        <div className="w-[380px] max-w-[90%] rounded-lg bg-white border-2 border-slate-500 p-6 text-center space-y-4 font-sans text-slate-900 shadow-none">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Режим заглушек (без дизайна)
          </div>
          <h3 className="text-xl font-bold text-slate-900">
            {snap.mode === 'paused'
              ? 'Пауза'
              : snap.mode === 'levelComplete'
                ? 'Уровень пройден'
                : snap.mode === 'gameOver'
                  ? snap.timeUp
                    ? 'Время вышло'
                    : 'Поражение'
                  : 'Все уровни пройдены'}
          </h3>
          <div className="text-sm text-slate-600 tabular-nums">
            Счёт: {snap.score} · Жизни: {livesClamped}/{maxLives}
          </div>
          <div className="flex flex-col gap-2">
            {snap.mode === 'paused' && (
              <button
                type="button"
                onClick={onContinue}
                className="w-full py-2.5 px-4 rounded bg-slate-800 hover:bg-slate-900 text-white text-sm font-bold cursor-pointer"
              >
                Продолжить
              </button>
            )}
            {(snap.mode === 'levelComplete' || (snap.mode === 'victory' && previewAllowNextOnVictory)) && (
              <button
                type="button"
                onClick={onNextLevel}
                className="w-full py-2.5 px-4 rounded bg-slate-800 hover:bg-slate-900 text-white text-sm font-bold cursor-pointer"
              >
                Следующий уровень →
              </button>
            )}
            <button
              type="button"
              onClick={snap.mode === 'victory' ? onRestartGame : onRestartLevel}
              className="w-full py-2.5 px-4 rounded bg-slate-200 hover:bg-slate-300 text-slate-900 text-sm font-bold cursor-pointer border border-slate-400"
            >
              {snap.mode === 'paused' ? 'Начать уровень заново' : 'Пройти заново'}
            </button>
            <button
              type="button"
              onClick={onReturnToMenu}
              className="w-full py-2 px-4 rounded bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer border border-slate-300"
            >
              Вернуться в меню
            </button>
          </div>
        </div>
      </div>
    );
  }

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
      <style>{`${cssText}
.rgs-overlay-card .rgs-btn-primary,
.rgs-overlay-card .rgs-btn-secondary {
  min-height: ${modalBtnMinHeightPx}px;
  padding: ${modalBtnPadY}px ${modalBtnPadX}px;
  font-size: ${modalBtnFontPx}px;
}
${clampedModalScale > 1.04 ? `
.rgs-overlay-card .rgs-overlay-title { font-size: ${Math.round(22 * Math.min(1.18, clampedModalScale))}px; }
.rgs-overlay-card .rgs-overlay-sub { font-size: ${Number((12.5 * Math.min(1.14, clampedModalScale)).toFixed(1))}px; }
` : ''}`}</style>

      {/* Active Gameplay HUD */}
      <div
        className="rgs-hud-wrap"
        data-layout={cfg.hudLayout}
        data-testid="game-themed-hud"
        style={{
          paddingTop: `${Math.round(10 + safeCropY)}px`,
          paddingBottom: `${Math.round(6 + safeCropY)}px`,
          paddingLeft: `${Math.round(14 + safeCropX)}px`,
          paddingRight: `${Math.round(14 + safeCropX)}px`,
        }}
      >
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
                      <span className="rgs-metric-val" style={{ fontSize: '11.5px', marginLeft: '2px', opacity: 0.82 }}>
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
                      <span className="rgs-metric-val" style={{ fontSize: '12px' }}>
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
                  <span className="rgs-metric-label">Миссия</span>
                  <span className="rgs-goal-text tabular-nums" title={snap.primaryGoalLabel || goalSummaryText}>
                    {goalSummaryText}
                  </span>
                  {activeSubtasks.length > 1 && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold tabular-nums opacity-90">
                      {activeSubtasks.map((task) => (
                        <span
                          key={task.id}
                          style={{ color: task.done ? '#4ADE80' : undefined }}
                        >
                          {task.done ? '✓ ' : ''}
                          {formatTaskHudChip(task)}
                        </span>
                      ))}
                    </div>
                  )}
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

          {/* Right Cluster: Grouped Stats (Coins + Score + Level Progress) + Pause */}
          <div className="rgs-hud-cluster rgs-hud-cluster-right">
            {(vis.showCoins ||
              vis.showScore ||
              (vis.showLevelProgress && cfg.hudLayout !== 'compact-split')) && (
              <div className="rgs-panel rgs-hud-group">
                {vis.showCoins && (
                  <div key={`coin-${coinPopKey}`} className="rgs-hud-group-item rgs-coin-pop" data-testid="hud-coins-panel">
                    <span className="rgs-ui-icon rgs-coin-spin">
                      <GameUiSvgIcon themeId={cfg.themeId} kind="coin" tokens={tokens} />
                    </span>
                    <div className="rgs-metric-col">
                      <span className="rgs-metric-label">Монеты</span>
                      <span className="rgs-metric-val">{coinsVal}</span>
                    </div>
                  </div>
                )}

                {vis.showCoins && (vis.showScore || (vis.showLevelProgress && cfg.hudLayout !== 'compact-split')) && (
                  <span className="rgs-hud-divider" aria-hidden="true" />
                )}

                {vis.showScore && (
                  <div className="rgs-hud-group-item" data-testid="hud-score-panel">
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

                {vis.showScore && vis.showLevelProgress && cfg.hudLayout !== 'compact-split' && (
                  <span className="rgs-hud-divider" aria-hidden="true" />
                )}

                {vis.showLevelProgress && cfg.hudLayout !== 'compact-split' && (
                  <div className="rgs-hud-group-item" data-testid="hud-level-panel" title={snap.levelName}>
                    <div className="rgs-level-prog-wrap">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="rgs-metric-label">Ур.</span>
                        <span className="rgs-level-name">
                          {snap.levelIndex + 1}/{snap.totalLevels}
                        </span>
                      </div>
                      <div className="rgs-goal-track" style={{ minWidth: '54px' }}>
                        <div
                          className="rgs-goal-fill"
                          style={{ width: `${Math.round(snap.progress * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}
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
                <span className="rgs-ui-icon" style={{ width: '15px', height: '15px' }}>
                  <GameUiSvgIcon
                    themeId={cfg.themeId}
                    kind={snap.mode === 'paused' ? 'play' : 'pause'}
                    tokens={tokens}
                  />
                </span>
                <span>{snap.mode === 'paused' ? 'Пауза...' : 'Пауза'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Boss Health Bar */}
        {snap.hasBoss && (
          <div
            className="rgs-panel rgs-boss-bar"
            data-testid="hud-boss-bar"
            style={{ bottom: `${Math.round(10 + safeCropY)}px` }}
          >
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

        {/* Energy boost / Door key / Portal Hint / Mission Toast / Checkpoint Toast */}
        {(snap.energyBoostSec ?? 0) > 0 && (
          <div className="rgs-panel rgs-toast-banner" style={{ borderColor: '#F59E0B', color: '#FEF3C7' }}>
            Ускорение: {Math.ceil(snap.energyBoostSec || 0)}с
          </div>
        )}
        {(snap.keysRequiredCount ?? 0) > 0 && !activeSubtasks.some((t) => t.kind === 'key') && (
          <div className="rgs-panel rgs-toast-banner" style={{ borderColor: (snap.keysCollectedCount ?? 0) >= (snap.keysRequiredCount ?? 1) ? '#10B981' : '#F59E0B' }}>
            Ключи: {snap.keysCollectedCount ?? 0}/{snap.keysRequiredCount ?? 1}
          </div>
        )}
        {snap.portalHintText && (
          <div className="rgs-panel rgs-toast-banner" data-testid="hud-portal-hint">{snap.portalHintText}</div>
        )}
        {!snap.portalHintText && snap.missionToastText && (
          <div
            className="rgs-panel rgs-toast-banner"
            style={{ borderColor: '#10B981', color: '#D1FAE5' }}
            data-testid="hud-mission-toast"
          >
            {snap.missionToastText}
          </div>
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
          style={{
            paddingTop: `${Math.round(12 + safeCropY)}px`,
            paddingBottom: `${Math.round(12 + safeCropY)}px`,
            paddingLeft: `${Math.round(14 + safeCropX)}px`,
            paddingRight: `${Math.round(14 + safeCropX)}px`,
          }}
        >
          <div
            className="rgs-overlay-card"
            data-testid="game-overlay-card"
            style={{
              maxWidth: `${modalCardMaxW}px`,
              padding:
                safeCropY > 24
                  ? `${Math.round(12 * Math.min(1.12, clampedModalScale))}px ${Math.round(18 * Math.min(1.14, clampedModalScale))}px`
                  : `${Math.round(16 * Math.min(1.14, clampedModalScale))}px ${Math.round(22 * Math.min(1.16, clampedModalScale))}px`,
              gap: safeCropY > 24 ? '8px' : '10px',
            }}
          >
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
              <>
                <div
                  className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2 text-left text-[11px] font-bold tabular-nums"
                  data-testid="victory-run-stats"
                >
                  <div className="rounded-xl px-2.5 py-1.5 bg-white/10">
                    <div className="opacity-75 text-[10px]">Предметы</div>
                    <div className="text-sm font-extrabold">{snap.collectedCount}</div>
                  </div>
                  <div className="rounded-xl px-2.5 py-1.5 bg-white/10">
                    <div className="opacity-75 text-[10px]">Побеждено врагов</div>
                    <div className="text-sm font-extrabold">{snap.defeatedEnemyCount ?? 0}</div>
                  </div>
                  <div className="rounded-xl px-2.5 py-1.5 bg-white/10">
                    <div className="opacity-75 text-[10px]">Время</div>
                    <div className="text-sm font-extrabold">{formatMmSs(snap.timeElapsed)}</div>
                  </div>
                  <div className="rounded-xl px-2.5 py-1.5 bg-white/10">
                    <div className="opacity-75 text-[10px]">Жизни</div>
                    <div className="text-sm font-extrabold">{livesClamped}/{maxLives}</div>
                  </div>
                </div>
                {snap.missionTasks && snap.missionTasks.length > 0 && (
                  <div className="rgs-bonus-list" data-testid="victory-mission-checklist">
                    {snap.missionTasks.map((mt) => (
                      <div
                        key={mt.id}
                        className="flex items-center justify-between gap-2 tabular-nums"
                        style={{
                          color: mt.done ? '#22C55E' : 'var(--rgs-muted)',
                          fontWeight: mt.done ? 700 : 500,
                        }}
                      >
                        <span>
                          {mt.done ? '✓' : '○'} {mt.label}
                        </span>
                        {mt.kind !== 'portal' && mt.kind !== 'timer' && (
                          <span>
                            {mt.current}/{mt.target}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <div className="w-full text-xs font-bold" style={{ color: 'var(--rgs-accent)' }}>
                  {snap.bonusPoints > 0 && `Бонус: +${snap.bonusPoints} · `}
                  {snap.earnedStar && '★ Звезда выполнена!'}
                </div>
              </>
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

              {levels && levels.length > 1 && onOpenLevelSelect && (
                <button
                  type="button"
                  data-testid="overlay-level-select-btn"
                  onClick={onOpenLevelSelect}
                  className="rgs-btn-secondary"
                >
                  <span>Выбор уровня</span>
                </button>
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
