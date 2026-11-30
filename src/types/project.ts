export type StepStatus =
  | 'not_started'
  | 'in_progress'
  | 'ready_for_check'
  | 'self_checked'
  | 'awaiting_mentor'
  | 'approved'
  | 'needs_revision';

export type InteractionType =
  | 'intro'
  | 'choice'
  | 'quiz'
  | 'sort'
  | 'brief-form'
  | 'visual-theme-pick'
  | 'start-screen-pipeline'
  | 'game-rules'
  | 'character-pose-step'
  | 'builder-action'
  | 'prompt-builder'
  | 'asset-upload'
  | 'sound-setup'
  | 'poster-step'
  | 'code-lab-step'
  | 'self-check'
  | 'mentor-review'
  | 'reward'
  | 'save-checkpoint';

export type MarkEmotion =
  | 'portrait'
  | 'welcome'
  | 'speaking'
  | 'explaining'
  | 'thinking'
  | 'interested'
  | 'waiting'
  | 'approved'
  | 'celebrating'
  | 'concerned';

export type AssetPurpose =
  | 'character'
  | 'background'
  | 'obstacle'
  | 'hazard'
  | 'enemy'
  | 'collectible'
  | 'audio'
  | 'poster'
  | 'preview'
  | 'other';

export type ThemeId =
  | 'forest'
  | 'space'
  | 'desert'
  | 'underwater'
  | 'cyber'
  | 'ice'
  | 'clouds';
export type PoseKey = 'idle' | 'runA' | 'runB' | 'jump' | 'fall';
export type LayoutPresetId = 'hero-right' | 'hero-center' | 'hero-left' | 'hero-bottom';
export type ButtonSkin = 'rounded' | 'pill' | 'chunky';
export type TitleStyle = 'playful' | 'bold' | 'clean';
export type SpeedPreset = 'calm' | 'normal' | 'fast';
export type JumpPreset = 'low' | 'standard' | 'high';
export type DensityPreset = 'low' | 'normal' | 'high';
export type PatternPreset = 'classic' | 'waves' | 'challenge';

export type GameGoalTemplateId =
  | 'portal'
  | 'collect_n'
  | 'collect_and_portal'
  | 'timed'
  | 'stars_bonus'
  | 'reach_zone'
  | 'custom';

export type TimerMode = 'off' | '30' | '45' | '60' | 'custom';
export type TimeUpOutcome = 'retry' | 'finish';
export type BonusRuleId = 'none' | 'collect_5' | 'collect_10' | 'score_50' | 'no_damage' | 'beat_timer';

export interface GameRulesConfig {
  goalTemplateId: GameGoalTemplateId;
  goalTargetCount: number;
  customGoalNote?: string;
  timerMode: TimerMode;
  timerSeconds: number;
  timeUpOutcome: TimeUpOutcome;
  bonusRuleId: BonusRuleId;
  levelClearBonusPoints: 0 | 50 | 100 | 150;
}

export interface TechnicalImageCheckResult {
  passed: boolean;
  fileName?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  alphaRatio?: number;
  aspectOk?: boolean;
  warnings: string[];
  checkedAt: string;
}

export interface StartScreenPipelineState {
  compositionChosen: boolean;
  backgroundPromptCopied: boolean;
  backgroundReady: boolean;
  backgroundCheck?: TechnicalImageCheckResult;
  heroPromptCopied: boolean;
  heroReady: boolean;
  heroCheck?: TechnicalImageCheckResult;
  titleEdited: boolean;
  buttonEdited: boolean;
  previewTested: boolean;
}

export type SfxEvent =
  | 'ui_click'
  | 'game_start'
  | 'jump'
  | 'collect'
  | 'obstacle_hit'
  | 'life_lost'
  | 'level_complete'
  | 'victory'
  | 'game_over';

export interface GameBrief {
  title: string;
  genre: string;
  hero: string;
  world: string;
  goal: string;
  goalTemplateId?: GameGoalTemplateId;
  obstacle: string;
  item: string;
  finale: string;
  visualStyle: string;
  moodPalette: string;
  isCustomWorld?: boolean;
  isCustomGenre?: boolean;
  isCustomStyle?: boolean;
}

export interface RunnerStartScreenConfig {
  layoutPreset: LayoutPresetId;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonSkin: ButtonSkin;
  buttonColor?: string;
  buttonTextColor?: string;
  titleColor?: string;
  titleStyle?: TitleStyle;
  titleScale: number;
  heroScale: number;
  buttonScale: number;
  backgroundRef: string;
}

export interface RunnerCharacterConfig {
  presetId: string;
  name: string;
  scale: number;
  baselineOffset: number;
  poses: Record<PoseKey, string>;
}

export interface RunnerLevelConfig {
  id: string;
  name: string;
  themeId: ThemeId;
  backgroundRef: string;
  groundColor: string;
  groundAccentColor: string;
  obstacleRefs: string[];
  collectibleRefs: string[];
  enemyRefs?: string[];
  enemyBehavior?: 'patrol' | 'fly' | 'guard';
  collectibleEffect?: 'points' | 'bonus' | 'life';
  hazardEffect?: 'lose_life' | 'lose_points';
  collectiblePoints: 1 | 5 | 10;
  speedPreset: SpeedPreset;
  jumpPreset: JumpPreset;
  density: DensityPreset;
  pattern: PatternPreset;
  durationSeconds: number;
  targetScore: number;
}

export interface AudioConfig {
  enabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  menuMusicId: string;
  gameplayMusicId: string;
  sfxPresets: Record<SfxEvent, string>;
  customAudioMeta?: Record<
    string,
    { fileName: string; sourceService?: string; createdAt: string }
  >;
}

export interface PosterConfig {
  templateId: 'arcade' | 'hero' | 'cinema';
  title: string;
  slogan: string;
  accentColor: string;
  savedAssetId?: string;
}

export interface RunnerGameConfig {
  themeId: ThemeId;
  lives: number;
  startScreen: RunnerStartScreenConfig;
  character: RunnerCharacterConfig;
  levels: RunnerLevelConfig[];
  audio: AudioConfig;
  poster: PosterConfig;
  gameRules?: GameRulesConfig;
}

export interface BuildEventRecord {
  id: string;
  label: string;
  detail: string;
  createdAt: string;
}

export interface PromptRecord {
  id: string;
  missionId: string;
  targetType: 'background' | 'character' | 'object' | 'music';
  title: string;
  fields: Record<string, string>;
  finalText: string;
  generatorService: 'flow' | 'qwen' | 'dola' | 'flow-music' | 'backup';
  note: string;
  createdAt: string;
}

export interface AssetRecord {
  assetId: string;
  fileName: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  alphaRatio?: number;
  poseSlot?: PoseKey;
  purpose: AssetPurpose;
  label: string;
  isBackupKit?: boolean;
  createdAt: string;
}

export interface StepState {
  stepId: string;
  status: StepStatus;
  completedChecklist: string[];
  interactionData?: Record<string, unknown>;
  updatedAt: string;
}

export interface MissionProgress {
  missionId: string;
  status: 'locked' | 'available' | 'in_progress' | 'completed';
  startedWithStarterKit?: boolean;
  steps: Record<string, StepState>;
}

export interface MentorApprovalRecord {
  id: string;
  missionId: string;
  stepId: string;
  checkpointId?: string;
  decision: 'approved' | 'needs_revision';
  comment: string;
  checkedCriteria: string[];
  bonusCoins: number;
  createdAt: string;
}

export interface MentorFeedbackRecord {
  id: string;
  missionId: string;
  stepId: string;
  author: 'mentor' | 'mark';
  text: string;
  createdAt: string;
}

export interface CoinTransaction {
  id: string;
  amount: number;
  reason: string;
  missionId?: string;
  stepId?: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface CoinWallet {
  balance: number;
  transactions: CoinTransaction[];
}

export interface AchievementRecord {
  achievementId: string;
  unlockedAt: string;
  missionId?: string;
}

export interface ReflectionRecord {
  id: string;
  missionId: string;
  likedMost: string;
  hardestPart: string;
  playtesterNote?: string;
  createdAt: string;
}

export interface CheckpointRecord {
  checkpointId: string;
  label: string;
  missionId: string;
  createdAt: string;
}

export interface Project {
  schemaVersion: number;
  projectId: string;
  createdAt: string;
  updatedAt: string;
  lastZipExportAt?: string;
  lastHtmlExportAt?: string;
  studentFirstName: string;
  studentLastName: string;
  studentDisplayName: string;
  badgeId: string;
  activeMissionId: string;
  activeStepId: string;
  gameBrief: GameBrief;
  runnerGame: RunnerGameConfig;
  startScreenPipeline?: StartScreenPipelineState;
  buildEvents: BuildEventRecord[];
  prompts: PromptRecord[];
  assets: AssetRecord[];
  missions: Record<string, MissionProgress>;
  mentorApprovals: MentorApprovalRecord[];
  mentorFeedback: MentorFeedbackRecord[];
  coins: CoinWallet;
  achievements: AchievementRecord[];
  reflections: ReflectionRecord[];
  checkpoints: CheckpointRecord[];
  migratedFromV2?: boolean;
}

export type BuilderSection =
  | 'start-screen'
  | 'character'
  | 'backgrounds'
  | 'collectibles'
  | 'obstacles'
  | 'levels'
  | 'sound-lab'
  | 'poster';

export interface MissionStepConfig {
  id: string;
  missionId: string;
  order: number;
  title: string;
  goalSummary: string;
  whyNeeded: string;
  mentorText: string;
  mentorEmotion: MarkEmotion;
  hintText: string;
  fastFinisherTask: string;
  interactionType: InteractionType;
  content: Record<string, unknown>;
  checklist?: string[];
  requiresMentorApproval: boolean;
  checkpointId?: string;
  checkpointLabel?: string;
  coinReward?: number;
  achievementId?: string;
}

export interface MissionConfig {
  id: string;
  numberLabel: string;
  title: string;
  childTitle: string;
  subtitle: string;
  durationLabel: string;
  statusInV1: 'active' | 'future';
  steps: MissionStepConfig[];
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export type AppSection =
  | 'studio'
  | 'mission'
  | 'builder'
  | 'achievements'
  | 'portfolio';
