import { STANDALONE_RUNNER_JS } from './runnerRuntimeScript';
import type { GamePlayMode, RunnerGameConfig } from '../types/project';

export interface BonusGoalSnapshotResult {
  label: string;
  achieved: boolean;
  rewardType: string;
  rewardPoints: number;
  isNote?: boolean;
}

export interface MissionTaskSnapshot {
  id: string;
  kind:
    | 'collect'
    | 'defeat_count'
    | 'defeat_all'
    | 'defeat_boss'
    | 'checkpoints'
    | 'key'
    | 'timer'
    | 'portal';
  label: string;
  shortHudLabel: string;
  current: number;
  target: number;
  done: boolean;
}

export interface RunnerEngineSnapshot {
  mode: 'menu' | 'ready' | 'playing' | 'paused' | 'levelComplete' | 'gameOver' | 'victory';
  gameplayMode?: GamePlayMode;
  animState?: string;
  isGrounded?: boolean;
  isAttacking?: boolean;
  isHit?: boolean;
  isDead?: boolean;
  facing?: number;
  hasHeroAttack?: boolean;
  hasBoss?: boolean;
  bossName?: string;
  bossHp?: number;
  bossMaxHp?: number;
  levelIndex: number;
  totalLevels: number;
  levelName: string;
  score: number;
  lives: number;
  maxLives: number;
  progress: number;
  collectedCount: number;
  coinsCount?: number;
  totalCoinsCount?: number;
  bonusPoints: number;
  earnedStar: boolean;
  bonusGoalsResults?: BonusGoalSnapshotResult[];
  primaryGoalLabel?: string;
  goalType?: string;
  goalCurrent?: number;
  goalTarget?: number;
  goalAchieved?: boolean;
  missionTasks?: MissionTaskSnapshot[];
  defeatedEnemyCount?: number;
  defeatableEnemyTotal?: number;
  bossDefeated?: boolean;
  checkpointsActivated?: number;
  checkpointsTotal?: number;
  allSubtasksDone?: boolean;
  portalUnlocked?: boolean;
  missionToastText?: string;
  collectTargetTitle?: string;
  portalHintText?: string;
  timeRemaining: number | null;
  timeElapsed: number;
  timeUp: boolean;
  levelCompleteReason?: string;
  heroMoved?: boolean;
  heroJumped?: boolean;
  attackCount?: number;
  enemyHitCount?: number;
  energyBoostSec?: number;
  keysCollectedCount?: number;
  keysRequiredCount?: number;
  checkpointActive?: boolean;
  checkpointToast?: string;
  portalTransitionActive?: boolean;
  checkpointSnapshot?: {
    activeCheckpointId: string;
    collectedCount: number;
    score: number;
    checkpointX: number;
    checkpointY: number;
  } | null;
}

export type StartArtworkLoadStatus = 'none' | 'unresolved' | 'loading' | 'loaded' | 'error';

export interface RunnerAssetStatus {
  startArtworkRef: string;
  startArtworkStatus: StartArtworkLoadStatus;
  errorRef?: string;
}

export interface PhysicsDiagnosticsSnapshot {
  active: boolean;
  standingPlatformId: string;
  isGrounded: boolean;
  playerX: number;
  playerY: number;
  playerVx: number;
  playerVy: number;
  animState: string;
  hitbox: { x: number; y: number; w: number; h: number };
  footSupportBox: { x: number; y: number; w: number; h: number; halfW: number };
  spriteRect: { x: number; y: number; w: number; h: number } | null;
  lastSupportLossEvent: {
    t: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    reason: string;
  } | null;
  lastFallFramesSnapshot: Array<{
    t: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    grounded: boolean;
    anim: string;
    platId: string;
  }> | null;
  recentFrames: Array<{
    t: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    grounded: boolean;
    anim: string;
    platId: string;
  }>;
}

export interface RunnerBgDisplayConfig {
  bgFit: 'cover-bleed' | 'soft-margin';
  menuBgScale: number;
  levelBgScale: number;
  edgeMarginPct?: number;
  activeScreenPhase?: 'menu' | 'intro' | 'level' | 'pause';
}

export interface RunnerEngineInstance {
  startGame: (fromLevelIdx?: number) => void;
  restartCurrentLevel?: () => void;
  returnToMenu: () => void;
  nextLevel: () => void;
  jump: () => void;
  attack?: () => void;
  setControl?: (dir: 'left' | 'right', active: boolean) => void;
  respawnAtCheckpoint?: () => void;
  togglePause: () => void;
  pauseGame?: () => void;
  unlockAudio?: () => void;
  setMusicDucked?: (ducked: boolean) => void;
  setShowHitboxes: (val: boolean) => void;
  setPrototypeMode?: (val: boolean) => void;
  setBgDisplayConfig?: (nextBgCfg: RunnerBgDisplayConfig) => void;
  getPhysicsDiagnostics?: () => PhysicsDiagnosticsSnapshot;
  updateConfig: (
    nextCfg: RunnerGameConfig,
    nextAssetUrls?: Record<string, string>,
    nextCustomAudio?: Record<string, string>,
  ) => void;
  reloadAssets: () => void;
  getAssetStatus: () => RunnerAssetStatus;
  selectLevelPreview: (idx: number) => void;
  destroy: () => void;
}

let runtimeBooted = false;

function ensureRuntimeLoaded() {
  if (runtimeBooted) return;
  const win = window as unknown as { RenderiaRunnerEngine?: unknown };
  if (!win.RenderiaRunnerEngine) {
    // Evaluate the exact same runtime string embedded in standalone HTML export
    const fn = new Function(STANDALONE_RUNNER_JS);
    fn();
  }
  runtimeBooted = true;
}

export function createRunnerEngineInstance(options: {
  canvas: HTMLCanvasElement;
  bgCanvas?: HTMLCanvasElement | null;
  bgDisplayConfig?: RunnerBgDisplayConfig;
  config: RunnerGameConfig;
  assetUrls: Record<string, string>;
  customAudioData: Record<string, string>;
  initialState?: 'menu' | 'playing';
  initialLevelIndex?: number;
  autoStartMenuAudio?: boolean;
  showHitboxes?: boolean;
  prototypeMode?: boolean;
  allowPhysicsDiagnostics?: boolean;
  useExternalThemedHud?: boolean;
  requireFocusForKeyboard?: boolean;
  onStateChange: (snap: RunnerEngineSnapshot) => void;
  onAssetStatusChange?: (status: RunnerAssetStatus) => void;
  onSfx?: (event: string) => void;
}): RunnerEngineInstance {
  ensureRuntimeLoaded();
  const win = window as unknown as {
    RenderiaRunnerEngine: {
      createRunnerEngine: (opts: typeof options) => RunnerEngineInstance;
    };
  };
  return win.RenderiaRunnerEngine.createRunnerEngine(options);
}

export const CODE_LAB_SNIPPETS = [
  {
    id: 'jump-physics',
    title: '1. Физика прыжка и гравитация',
    explanation:
      'Когда игрок нажимает Пробел или кнопку Прыжок, движок задаёт герою начальную скорость вверх (JUMP_MAP) и каждый кадр притягивает его обратно силой гравитации.',
    code: `const JUMP_MAP = { low: -610, standard: -710, high: -810 };
const GRAVITY = 1850;

function triggerJump() {
  if (!state.isGrounded) return;
  state.playerVy = JUMP_MAP[level.jumpPreset] || -710;
  state.isGrounded = false;
  audio.playSfx('jump');
}`,
  },
  {
    id: 'pose-animation',
    title: '2. Переключение поз персонажа',
    explanation:
      'Во время бега по земле движок плавно пролистывает серию кадров бега (6 кадров из видео или позы runA/runB), в полёте вверх показывает jump, а при снижении — fall.',
    code: `let sprite = character.poses.idle;
if (!state.isGrounded) {
  const poseKey = state.playerVy < 0 ? 'jump' : 'fall';
  sprite = character.poses[poseKey] || character.poses.jump || character.poses.idle;
} else if (character.runFrames?.length >= 2) {
  const idx = Math.floor(state.runTimer * 10) % character.runFrames.length;
  sprite = character.runFrames[idx];
} else {
  const poseKey = Math.floor(state.runTimer * 7) % 2 === 0 ? 'runA' : 'runB';
  sprite = character.poses[poseKey] || character.poses.idle;
}`,
  },
  {
    id: 'safe-patterns',
    title: '3. Безопасная расстановка препятствий',
    explanation:
      'Движок автоматически вычисляет минимальный безопасный интервал (minSafeGap) на основе скорости уровня и высоты прыжка, чтобы преграды всегда можно было перепрыгнуть.',
    code: `const minSafeGap =
  level.density === 'high' ? Math.max(330, speed * 0.98) :
  level.density === 'low'  ? Math.max(520, speed * 1.45) :
                             Math.max(410, speed * 1.18);`,
  },
  {
    id: 'audio-events',
    title: '4. Звуковые события игры',
    explanation:
      'Каждый сбор предмета, столкновение и финиш вызывает назначенный звук из SOUND LAB с учётом выбранной громкости.',
    code: `if (collidedWithCollectible) {
  state.score += item.points;
  audio.playSfx('collect');
}
if (collidedWithObstacle) {
  state.lives -= 1;
  audio.playSfx('obstacle_hit');
}`,
  },
];
