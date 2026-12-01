import type { DensityPreset, JumpPreset, RunnerLevelConfig, SpeedPreset } from '../types/project';

export const ENGINE_SPEED_MAP: Record<SpeedPreset, number> = {
  calm: 265,
  normal: 340,
  fast: 425,
};

export const ENGINE_JUMP_MAP: Record<JumpPreset, number> = {
  low: 610,
  standard: 710,
  high: 810,
};

export const ENGINE_GRAVITY = 1850;
export const OBSTACLE_AVG_HEIGHT = 58;
export const OBSTACLE_AVG_WIDTH = 44;
export const PLAYER_HITBOX_WIDTH = 44;

export type BalanceStatus = 'easy' | 'challenging' | 'risky';

export interface BalanceFeasibilityReport {
  status: BalanceStatus;
  label: string;
  speedPxSec: number;
  jumpVelocity: number;
  jumpHeightPx: number;
  jumpAirTimeSec: number;
  jumpReachPx: number;
  requestedGapPx: number;
  effectiveGapPx: number;
  engineAdjustedGap: boolean;
  reasons: string[];
  explanation: string;
  suggestions: Array<{
    id: 'slower' | 'higher_jump' | 'lower_density';
    label: string;
    patch: Partial<Pick<RunnerLevelConfig, 'speedPreset' | 'jumpPreset' | 'density'>>;
  }>;
}

export function getRequestedBaseGapPx(density: DensityPreset): number {
  if (density === 'low') return 520;
  if (density === 'high') return 330;
  return 410;
}

export function computeEngineMinSafeGapPx(
  speedPxSec: number,
  jumpVelocity: number,
  density: DensityPreset = 'normal',
): number {
  const fullAirTime = (2 * jumpVelocity) / ENGINE_GRAVITY;
  const densityGap =
    density === 'high'
      ? Math.max(330, Math.round(speedPxSec * 0.98))
      : density === 'low'
        ? Math.max(520, Math.round(speedPxSec * 1.45))
        : Math.max(410, Math.round(speedPxSec * 1.18));
  const jumpSafeGap = Math.max(240, Math.round(speedPxSec * fullAirTime * 0.92 + 72));
  return Math.max(densityGap, jumpSafeGap);
}

export function analyzeLevelBalance(level: {
  speedPreset: SpeedPreset;
  jumpPreset: JumpPreset;
  density: DensityPreset;
  enemyRefs?: string[];
  obstacleRefs?: string[];
}): BalanceFeasibilityReport {
  const speedPxSec = ENGINE_SPEED_MAP[level.speedPreset] || ENGINE_SPEED_MAP.normal;
  const jumpVelocity = ENGINE_JUMP_MAP[level.jumpPreset] || ENGINE_JUMP_MAP.standard;

  const jumpHeightPx = Math.round((jumpVelocity * jumpVelocity) / (2 * ENGINE_GRAVITY));
  const jumpAirTimeSec = Number(((2 * jumpVelocity) / ENGINE_GRAVITY).toFixed(2));
  const jumpReachPx = Math.round(speedPxSec * jumpAirTimeSec);

  const requestedGapPx = getRequestedBaseGapPx(level.density);
  const engineMinSafeGap = computeEngineMinSafeGapPx(speedPxSec, jumpVelocity, level.density);
  const engineAdjustedGap = requestedGapPx < engineMinSafeGap;
  const effectiveGapPx = Math.max(requestedGapPx, engineMinSafeGap);

  // Margin needed to clear obstacle width + player width + landing room
  const safeClearanceGap = Math.round(jumpReachPx * 0.95 + OBSTACLE_AVG_WIDTH + PLAYER_HITBOX_WIDTH);
  const heightClearanceRatio = jumpHeightPx / OBSTACLE_AVG_HEIGHT;

  const reasons: string[] = [];
  if (heightClearanceRatio < 1.8) {
    reasons.push('Низкий прыжок даёт маленький запас высоты над препятствиями.');
  }
  if (engineAdjustedGap) {
    reasons.push(
      `При «${level.density === 'high' ? 'Много' : 'Обычно'}» препятствий и скорости ${speedPxSec} px/с интервал ${requestedGapPx} px короче безопасного минимума (${engineMinSafeGap} px), поэтому движок автоматически раздвинет преграды до ${engineMinSafeGap} px.`,
    );
  }
  if (level.speedPreset === 'fast' && level.density === 'high') {
    reasons.push('Высокая скорость и высокая плотность дают игроку меньше секунды на реакцию.');
  }
  if ((level.enemyRefs?.length || 0) > 0 && level.jumpPreset === 'low' && level.speedPreset === 'fast') {
    reasons.push('Сочетание быстрого темпа, низкого прыжка и врагов резко усложняет уклонение.');
  }

  let status: BalanceStatus = 'easy';
  let label = 'Легко пройти';

  if (
    (level.speedPreset === 'fast' && level.jumpPreset === 'low') ||
    (level.speedPreset === 'fast' && level.density === 'high') ||
    requestedGapPx < engineMinSafeGap * 0.78 ||
    effectiveGapPx < safeClearanceGap * 0.72
  ) {
    status = 'risky';
    label = 'Может быть непроходимо';
  } else if (
    engineAdjustedGap ||
    level.speedPreset === 'fast' ||
    level.density === 'high' ||
    level.jumpPreset === 'low'
  ) {
    status = 'challenging';
    label = 'Сложно, но возможно';
  }

  const explanation =
    reasons[0] ||
    `Высота прыжка ${jumpHeightPx} px (~${jumpReachPx} px в длину) с запасом перекрывает препятствия (~${OBSTACLE_AVG_HEIGHT} px).`;

  const suggestions: BalanceFeasibilityReport['suggestions'] = [];
  if (level.speedPreset !== 'calm') {
    suggestions.push({
      id: 'slower',
      label: 'Уменьшить скорость',
      patch: { speedPreset: level.speedPreset === 'fast' ? 'normal' : 'calm' },
    });
  }
  if (level.jumpPreset !== 'high') {
    suggestions.push({
      id: 'higher_jump',
      label: 'Сделать прыжок выше',
      patch: { jumpPreset: level.jumpPreset === 'low' ? 'standard' : 'high' },
    });
  }
  if (level.density !== 'low') {
    suggestions.push({
      id: 'lower_density',
      label: 'Раздвинуть препятствия',
      patch: { density: level.density === 'high' ? 'normal' : 'low' },
    });
  }

  return {
    status,
    label,
    speedPxSec,
    jumpVelocity,
    jumpHeightPx,
    jumpAirTimeSec,
    jumpReachPx,
    requestedGapPx,
    effectiveGapPx,
    engineAdjustedGap,
    reasons,
    explanation,
    suggestions,
  };
}
