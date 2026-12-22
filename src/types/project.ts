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
  | 'save-checkpoint'
  | 'lesson3-intro'
  | 'lesson3-attack'
  | 'lesson3-asset-craft'
  | 'lesson3-panorama'
  | 'lesson3-sound'
  | 'lesson3-level2'
  | 'lesson3-complete'
  | 'lesson4-adventure'
  | 'lesson4-graybox'
  | 'lesson4-playtest'
  | 'lesson4-boss-level'
  | 'lesson4-sound'
  | 'lesson4-poster'
  | 'lesson4-designer-questions'
  | 'lesson4-peer-playtest'
  | 'lesson4-knowledge'
  | 'lesson4-release'
  | 'lesson4-reflection';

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
  | 'video'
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
export type CharacterStateKey = 'idle' | 'run' | 'jump' | 'fall' | 'attack' | 'hit' | 'death';
export type CharacterPoseSlotKey = PoseKey | 'attack' | 'hit' | 'death';
export type CharacterPosesMap = Record<PoseKey, string> & {
  attack?: string;
  hit?: string;
  death?: string;
  hurt?: string;
};
export type LayoutPresetId = 'hero-right' | 'hero-center' | 'hero-left' | 'hero-bottom';
export type ButtonSkin = 'rounded' | 'pill' | 'chunky' | 'square';
export type TitleStyle = 'playful' | 'bold' | 'clean';
export type TitleFontId = 'rubik' | 'nunito' | 'onest' | 'manrope' | 'jetbrains';
export type TitleEffectId = 'shadow-3d' | 'outline' | 'soft-shadow' | 'pill-backing';
export type SpeedPreset = 'calm' | 'normal' | 'fast';
export type JumpPreset = 'low' | 'standard' | 'high';
export type DensityPreset = 'low' | 'normal' | 'high';
export type PatternPreset = 'classic' | 'waves' | 'challenge';

export type GameGoalTemplateId =
  | 'portal'
  | 'collect_n'
  | 'collect_and_portal'
  | 'timed'
  | 'defeat_boss'
  | 'stars_bonus'
  | 'reach_zone'
  | 'custom';

export type TimerMode = 'off' | '30' | '45' | '60' | '90' | '120' | 'custom';
export type TimeUpOutcome = 'retry' | 'finish';
export type BonusRuleId = 'none' | 'collect_5' | 'collect_10' | 'score_50' | 'no_damage' | 'beat_timer';

export type PrimaryGoalType =
  | 'portal'
  | 'collect_n'
  | 'collect_and_portal'
  | 'timed'
  | 'defeat_boss'
  | 'custom';

export interface PrimaryGoalConfig {
  type: PrimaryGoalType;
  reachPortal?: boolean;
  targetCount?: number;
  collectCount?: number;
  collectObjectRef?: string;
  enemyGoalMode?: 'none' | 'count' | 'all';
  defeatEnemyCount?: number;
  defeatBoss?: boolean;
  activateAllCheckpoints?: boolean;
  collectKey?: boolean;
  timerSeconds?: number;
  label: string;
  customNote?: string;
}

export type BonusGoalRuleId =
  | 'collect_n'
  | 'no_damage'
  | 'beat_timer'
  | 'collect_rare'
  | 'score_target'
  | 'avoid_hazard'
  | 'collect_type'
  | 'custom';

export interface BonusGoalConfig {
  id: string;
  ruleId: BonusGoalRuleId;
  label: string;
  targetValue?: number;
  targetObjectRef?: string;
  rewardType: 'points' | 'star';
  rewardPoints: number;
  enabled?: boolean;
}

export type EnemyBehavior = 'patrol' | 'fly' | 'guard' | 'chase' | 'ranged';
export type EnemyAttackType = 'contact' | 'melee' | 'ranged';
export type EnemyTier = 'normal' | 'elite' | 'boss';
export type EnemyMovementType = 'ground' | 'air' | 'boss';

export interface EnemyCustomFrames {
  idle?: string[];
  run?: string[];
  attack?: string[];
  hit?: string[];
  death?: string[];
}

export interface EnemyProfileConfig {
  name: string;
  description?: string;
  tier?: EnemyTier;
  movementType?: EnemyMovementType;
  hp: number;
  maxHp?: number;
  speed: number;
  damage: number;
  detectRadius: number;
  attackRange: number;
  attackType: EnemyAttackType;
  behavior: EnemyBehavior;
  patrolSpan: number;
  attackCooldown: number;
  rewardPoints?: number;
  rewardDrop?: 'none' | 'coin' | 'heart';
  bossPhaseThreshold?: number;
  projectileColor?: string;
  customFrames?: EnemyCustomFrames;
}

export type DecorPlacementMode = 'ground' | 'platform' | 'background' | 'floating';

export type LevelBackgroundContrast = 'natural' | 'softer' | 'lighter';

export interface ObjectItemSettings {
  title?: string;
  effect?: 'points' | 'bonus' | 'life' | 'energy' | 'unlock_door' | 'lose_life' | 'lose_points';
  points?: number;
  energyDurationSec?: number;
  collectibleBehaviorNote?: string;
  behavior?: EnemyBehavior;
  density?: DensityPreset;
  hitboxScale?: number;
  hasAlphaWarning?: boolean;
  enemyConfig?: Partial<EnemyProfileConfig>;
  visualScale?: number;
  visualOffsetX?: number;
  visualOffsetY?: number;
  surfaceOffsetPx?: number;
  decorPlacement?: DecorPlacementMode;
  originalAssetId?: string;
}

export interface GameRulesConfig {
  goalTemplateId: GameGoalTemplateId;
  goalTargetCount: number;
  customGoalNote?: string;
  timerMode: TimerMode;
  timerSeconds: number;
  timeUpOutcome: TimeUpOutcome;
  bonusRuleId: BonusRuleId;
  levelClearBonusPoints: 0 | 50 | 100 | 150 | 250 | 500;
  primaryGoal?: PrimaryGoalConfig;
  bonusGoals?: BonusGoalConfig[];
  gameSetupConfigured?: boolean;
}

export interface TechnicalImageCheckBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  widthRatio: number;
  heightRatio: number;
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
  bounds?: TechnicalImageCheckBounds;
  isClipped?: boolean;
  nonEmptyPixels?: number;
  scaleWarning?: string;
  sharpnessScore?: number;
  qualityWarning?: string;
  warnings: string[];
  checkedAt: string;
}

export type HeroGenderOption = '' | 'Мальчик / юноша' | 'Девочка / девушка' | 'Нейтральный образ';

export type HeroAgeFeel = '' | 'Ребёнок' | 'Подросток' | 'Молодой взрослый' | 'Взрослый';

export interface HeroAppearanceConfig {
  creatureType: string;
  customCreatureType?: string;
  genderOption?: HeroGenderOption;
  ageFeel?: HeroAgeFeel;
  roleTrait: string;
  customRole?: string;
  faceFeatures: string[];
  customFaceFeature?: string;
  hairOrHead: string;
  customHairOrHead?: string;
  clothing: string;
  customClothing?: string;
  accessories: string[];
  customAccessories?: string;
  primaryColor: string;
  secondaryColor: string;
  palette: string;
  standoutDetail: string;
  customStandoutDetail?: string;
  moodExpression: string;
  customNotes?: string;
}

export interface HeroDesignState {
  baseType: string;
  customBase?: string;
  roleTrait: string;
  customRole?: string;
  feature: string;
  customFeature?: string;
  accessories: string[];
  customAccessories?: string;
  palette: string;
  mood: string;
  appearance?: HeroAppearanceConfig;
}

export type BackgroundBrightness = 'natural' | 'light' | 'lighter';

export type StartScreenStageId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type SceneCardCategoryId = 'action' | 'pose' | 'gaze' | 'emotion' | 'interaction';

export type ButtonEffectId = 'shadow-3d' | 'flat' | 'glow' | 'outline';

export interface StartScreenElementPos {
  /** Normalized 0..1 position relative to 960x540 stage width */
  x: number;
  /** Normalized 0..1 position relative to 960x540 stage height */
  y: number;
}

export interface StartScreenSceneConfig {
  action: string;
  pose: string;
  gaze: string;
  emotion: string;
  interaction: string;
  customDescription: string;
}

export type DecorativeEffectId =
  | 'sparks'
  | 'glow-particles'
  | 'portal-glow'
  | 'light-rays'
  | 'floating-elements';

export interface StartScreenDecorativeEffectsConfig {
  enabledEffects: DecorativeEffectId[];
  intensity: number;
  speed: number;
}

export interface StartScreenPipelineState {
  activeStage?: StartScreenStageId;
  compositionChosen: boolean;
  compositionQuizPassed?: boolean;
  compositionQuiz1?: string;
  compositionQuiz2?: string;
  backgroundPromptCopied: boolean;
  backgroundReady: boolean;
  backgroundCheck?: TechnicalImageCheckResult;
  heroPromptCopied: boolean;
  heroPromptCustom?: string;
  heroPromptBriefSnapshot?: string;
  heroReady: boolean;
  heroCheck?: TechnicalImageCheckResult;
  heroDesign?: HeroDesignState;
  artworkPromptCopied?: boolean;
  artworkPromptCustom?: string;
  artworkReady?: boolean;
  artworkCheck?: TechnicalImageCheckResult;
  artworkMode?: 'custom' | 'studio-preset';
  sceneConfig?: StartScreenSceneConfig;
  sceneCustomInputs?: Partial<Record<SceneCardCategoryId, string>>;
  titleEdited: boolean;
  subtitleEdited?: boolean;
  buttonEdited: boolean;
  placementReviewed?: boolean;
  migratedFromSixStage?: boolean;
  mishaBuildDone?: boolean;
  previewTested: boolean;
  celebrationCompleted?: boolean;
}

export type SfxEvent =
  | 'ui_click'
  | 'game_start'
  | 'jump'
  | 'shoot'
  | 'melee_attack'
  | 'collect'
  | 'coin_collect'
  | 'obstacle_hit'
  | 'player_damage'
  | 'life_lost'
  | 'bomb_warning'
  | 'bomb_explosion'
  | 'enemy_hit'
  | 'enemy_defeat'
  | 'portal_open'
  | 'level_complete'
  | 'victory'
  | 'game_over';

export interface GameBrief {
  title: string;
  genre: string;
  gameplayGenre?: '2d-auto-runner';
  legacyGenreTag?: string;
  hero: string;
  heroAppearance?: HeroAppearanceConfig;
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
  isCustomMood?: boolean;
  collectibleIds?: string[];
  hazardIds?: string[];
  enemyIds?: string[];
  heroIsAutoSummary?: boolean;
  heroNeedsReviewNotice?: boolean;
}

export interface RunnerStartScreenConfig {
  layoutPreset: LayoutPresetId;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonSkin: ButtonSkin;
  buttonColor?: string;
  buttonTextColor?: string;
  buttonOutline?: boolean;
  buttonEffect?: ButtonEffectId;
  titleColor?: string;
  titleStyle?: TitleStyle;
  titleFont?: TitleFontId;
  titleEffect?: TitleEffectId;
  titleBacking?: boolean;
  titleAlign?: 'left' | 'center' | 'right';
  titleScale: number;
  subtitleFontSize?: number;
  subtitleColor?: string;
  subtitleFont?: TitleFontId;
  subtitleWeight?: '600' | '700' | '800';
  subtitleItalic?: boolean;
  subtitleEffect?: TitleEffectId | 'none';
  subtitleGap?: number;
  heroScale: number;
  buttonScale: number;
  titlePos?: StartScreenElementPos;
  subtitlePos?: StartScreenElementPos;
  buttonPos?: StartScreenElementPos;
  backgroundRef: string;
  startScreenArtworkRef?: string;
  backgroundBrightness?: BackgroundBrightness;
  decorativeEffects?: StartScreenDecorativeEffectsConfig;
}

export type PoseWorkflowStatus =
  | 'todo'
  | 'prompt_ready'
  | 'checking'
  | 'needs_bg_removal'
  | 'verified'
  | 'error';

export interface PoseSlotMeta {
  status: PoseWorkflowStatus;
  identityConfirmed?: boolean;
  technicalCheck?: TechnicalImageCheckResult;
  promptSignature?: string;
  promptCopiedAt?: string;
  updatedAt?: string;
  errorMessage?: string;
  source?: 'upload' | 'studio-preset' | 'single-pose' | 'sprite-cutter' | 'video-run';
}

export type MotionKey = 'idle' | 'run' | 'jump' | 'fall';

export type MotionCreationMethod = 'video' | 'manual-png';

export type MotionStatus = 'not_started' | 'in_progress' | 'needs_fix' | 'ready';

export type ExtractionDensity = 'less' | 'standard' | 'more';

export type FrameProcessingStatus = 'processed' | 'needs_review' | 'manual';

export type BgRemovalSource = 'photoroom' | 'auto' | 'manual';

export interface FrameMaskPersistenceRecord {
  slotIndex: number;
  width?: number;
  height?: number;
  originalAssetId?: string;
  autoMaskAssetId?: string;
  effectiveMaskAssetId?: string;
  manualTouchedAssetId?: string;
  hasManualEdits?: boolean;
  status?: FrameProcessingStatus;
  reviewReasons?: string[];
  bgRemovalSource?: BgRemovalSource;
  processedAssetId?: string;
  processedFileName?: string;
  transparentCheckPassed?: boolean;
  transparentCheckWarning?: string;
}

export interface RunVideoMeta {
  source: 'video' | 'manual-png';
  fps: number;
  bgColorHex?: string;
  recommendedBgHex?: string;
  updatedAt: string;
  warnings?: string[];
  frameAssetIds?: string[];
  frameMaskRecords?: FrameMaskPersistenceRecord[];
  sourceVideoAssetId?: string;
  sourceVideoFileName?: string;
  sourceVideoDurationSec?: number;
  trimStartSec?: number;
  trimEndSec?: number;
  extractionDensity?: ExtractionDensity;
  animationMethod?: 'video' | 'manual-png';
  confirmedInStage5?: boolean;
  footStatusLabel?: string;
  distinctFromRun?: boolean;
  distinctFromJump?: boolean;
  globalVerticalOffset?: number;
  appliedGlobalVerticalOffset?: number;
  manualOffsets?: Array<{ dx: number; dy: number }>;
  bgRemovalMethod?: BgRemovalSource;
  photoroomChecklistIds?: string[];
  photoroomChecklistConfirmed?: boolean;
}

export type Lesson2CharacterStage =
  | 'hero'
  | 'idle'
  | 'run-prompt'
  | 'run-trim'
  | 'run-photoroom'
  | 'run-check'
  | 'jump-pose'
  | 'jump-prompt'
  | 'jump-trim'
  | 'jump-photoroom'
  | 'fall'
  | 'final-check'
  | 'completed';

export type HeroAttackType = 'stomp' | 'melee' | 'ranged';

export type MeleeVisualEffectType =
  | 'sparks'
  | 'arc'
  | 'slashes'
  | 'shockwave'
  | 'starburst'
  | 'none';

export type LocomotionProfile =
  | 'biped'
  | 'quadruped'
  | 'flying'
  | 'crawling'
  | 'serpentine'
  | 'hovering'
  | 'custom';

export interface HeroGameplayConfig {
  widthCells: number;
  heightCells: number;
  moveSpeedPxSec: number;
  jumpHeightCells: number;
  jumpVelocityPxSec: number;
  maxHp: number;
  attacks: HeroAttackType[];
  attackDamage: number;
  attackCooldown: number;
  projectileColor?: string;
  projectileSpriteRef?: string;
  projectileTitle?: string;
  projectileSize?: number;
  projectileGlow?: boolean;
  projectileGlowColor?: string;
  projectileSoundPreset?: string;
  meleeEffectType?: MeleeVisualEffectType;
  meleeEffectColor?: string;
  meleeSoundPreset?: string;
}

export interface SpriteNormalizationMeta {
  naturalWidth: number;
  naturalHeight: number;
  virtualSize: number;
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
    widthRatio: number;
    heightRatio: number;
    anchorXRatio: number;
  };
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  updatedAt?: string;
}

export interface CharacterSpriteSettings {
  virtualSize: number;
  animFps: number;
  attackDurationSec: number;
  hitDurationSec: number;
  deathDurationSec: number;
  offsetX: number;
  offsetY: number;
  perStateMeta?: Partial<Record<CharacterStateKey | PoseKey, SpriteNormalizationMeta>>;
  perStateFrameMeta?: Partial<
    Record<CharacterStateKey | PoseKey, Array<SpriteNormalizationMeta | undefined>>
  >;
}

export interface RunnerCharacterConfig {
  presetId: string;
  name: string;
  scale: number;
  baselineOffset: number;
  poses: CharacterPosesMap;
  gameplay?: HeroGameplayConfig;
  spriteSettings?: CharacterSpriteSettings;
  lesson1HeroRef?: string;
  lesson2Stage?: Lesson2CharacterStage;
  idleSidePoseConfirmed?: boolean;
  runCheckConfirmed?: boolean;
  idleFrames?: string[];
  runFrames?: string[];
  jumpFrames?: string[];
  fallFrames?: string[];
  attackFrames?: string[];
  hitFrames?: string[];
  deathFrames?: string[];
  hurtFrames?: string[];
  runVideoMeta?: RunVideoMeta;
  motionMethods?: Partial<Record<MotionKey, MotionCreationMethod>>;
  motionVideoMeta?: Partial<Record<MotionKey, RunVideoMeta>>;
  motionStatuses?: Partial<Record<MotionKey, MotionStatus>>;
  poseWorkflow?: Partial<Record<CharacterPoseSlotKey, PoseSlotMeta>>;
  singlePoseMode?: boolean;
  lastPromptSignature?: string;
  locomotionProfile?: LocomotionProfile;
  customLocomotionLabel?: string;
}

export type GamePlayMode = 'auto-runner' | 'platformer';
export type TileCategory = 'surface' | 'platform' | 'decor' | 'object';
export type PlatformerDifficultyPreset = 'easy' | 'medium' | 'hard';

export type PlatformBehaviorType =
  | 'normal'
  | 'moving'
  | 'breakable'
  | 'disappearing'
  | 'slippery'
  | 'conveyor'
  | 'sticky'
  | 'bouncy';

export interface PlatformBehaviorConfig {
  type: PlatformBehaviorType;
  direction?: 'horizontal' | 'vertical' | 'left' | 'right';
  distanceCells?: number;
  speedPxSec?: number;
  breakDelaySec?: number;
  respawnDelaySec?: number;
  fadeDelaySec?: number;
  intensity?: number;
  holdDurationSec?: number;
  bounceMultiplier?: number;
}

export interface HazardBehaviorConfig {
  type?: 'bomb' | 'falling_meteor' | 'rolling_boulder' | 'roots' | 'static' | string;
  name?: string;
  fuseSec?: number;
  fuseSeconds?: number;
  warningSec?: number;
  blastRadiusPx?: number;
  blastRadiusCells?: number;
  damage?: number;
  respawnSec?: number;
  respawnSeconds?: number;
  fallIntervalSec?: number;
  fallSpeedPxSec?: number;
  rollSpeedPxSec?: number;
  rollSpanCells?: number;
}

export type PlatformSizeId = '1x1' | '2x1' | '3x1';

export type PlatformShapeId =
  | 'block'
  | 'island'
  | 'bridge'
  | 'floating-slab'
  | 'stepped'
  | 'custom';

export type PlatformMaterialId =
  | 'wood'
  | 'stone'
  | 'ice'
  | 'cloud'
  | 'crystal'
  | 'metal'
  | 'magic';

export type PlatformPlacementMode = 'modular' | 'single';

export interface TilemapCell {
  col: number;
  row: number;
  ref: string;
  category: TileCategory;
  kind?: 'solid' | 'decor' | 'collectible' | 'hazard' | 'enemy' | 'spring' | 'checkpoint';
  spanCols?: number;
  anchorCol?: number;
  isSpanPart?: boolean;
  platformSize?: PlatformSizeId;
  platformShape?: PlatformShapeId;
  platformMaterial?: PlatformMaterialId;
  platformPlacementMode?: PlatformPlacementMode;
  decorPlacement?: DecorPlacementMode;
  enemyConfig?: Partial<EnemyProfileConfig>;
  platformConfig?: PlatformBehaviorConfig;
  hazardConfig?: HazardBehaviorConfig;
}

export interface TilemapLevelData {
  cols: number;
  rows: number;
  tileSize: number;
  cells: TilemapCell[];
  decorCells?: TilemapCell[];
  spawn: { col: number; row: number };
  portal: { col: number; row: number };
  moveSpeedPxSec?: number;
  jumpVelocityPxSec?: number;
  animFps?: number;
  difficultyPreset?: PlatformerDifficultyPreset;
  neutralTestMode?: boolean;
  disableJump?: boolean;
}

export interface LevelIntroStoryConfig {
  enabled: boolean;
  title?: string;
  text: string;
  presetId?: string;
  backgroundAssetId?: string;
}

export type GameIntroPanelContrast = 'soft' | 'medium' | 'strong';

export type GameIntroStoryThemeId =
  | 'storybook'
  | 'magic'
  | 'cartoon'
  | 'scifi'
  | 'mystery'
  | 'retro';

export type GameIntroPanelPosition = 'center' | 'left';
export type GameIntroVerticalAlign = 'bottom' | 'center' | 'top';

export interface GameIntroStoryConfig {
  enabled: boolean;
  title: string;
  text: string;
  backgroundAssetId?: string;
  panelContrast?: GameIntroPanelContrast;
  storyThemeId?: GameIntroStoryThemeId;
  panelPosition?: GameIntroPanelPosition;
  panelVerticalAlign?: GameIntroVerticalAlign;
  panelOffsetY?: number;
  panelScale?: number;
  storyDirection?: string;
  voiceEnabled?: boolean;
  voiceSource?: 'tts' | 'audio';
  voiceName?: string;
  voiceLang?: string;
  voiceRate?: number;
  audioAssetId?: string;
  audioFileName?: string;
  audioDurationSec?: number;
  audioSizeBytes?: number;
  audioMimeType?: string;
  audioUpdatedAt?: string;
  audioStoryTextSnapshot?: string;
}

export interface RunnerLevelConfig {
  id: string;
  name: string;
  themeId: ThemeId;
  gameplayMode?: GamePlayMode;
  backgroundRef: string;
  backgroundScrollMode?: 'auto' | 'panorama' | 'mirror';
  backgroundContrast?: LevelBackgroundContrast;
  parallaxFactor?: number;
  panoramicAspectPreset?: '21:9' | '4:1' | '8:1';
  introStory?: LevelIntroStoryConfig;
  groundRef?: string;
  portalRef?: string;
  groundColor: string;
  groundAccentColor: string;
  obstacleRefs: string[];
  collectibleRefs: string[];
  enemyRefs?: string[];
  enemyBehavior?: EnemyBehavior;
  collectibleEffect?: 'points' | 'bonus' | 'life' | 'energy' | 'unlock_door';
  hazardEffect?: 'lose_life' | 'lose_points';
  collectiblePoints: 1 | 5 | 10;
  speedPreset: SpeedPreset;
  jumpPreset: JumpPreset;
  density: DensityPreset;
  pattern: PatternPreset;
  durationSeconds: number;
  targetScore: number;
  primaryGoal?: PrimaryGoalConfig;
  bonusGoals?: BonusGoalConfig[];
  tilemap?: TilemapLevelData;
}

export type AudioSubcategory = 'music' | 'sfx' | 'atmosphere' | 'voice';

export interface CustomAudioMetaEntry {
  fileName: string;
  title?: string;
  sourceService?: string;
  createdAt: string;
  durationSec?: number;
  sizeBytes?: number;
  mimeType?: string;
  category?: AudioSubcategory;
  targetRole?: string;
  loopSmoothChecked?: boolean;
}

export interface AudioConfig {
  enabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  atmosphereVolume?: number;
  musicLoop?: boolean;
  menuMusicId: string;
  gameplayMusicId: string;
  atmosphereId?: string;
  sfxPresets: Record<SfxEvent, string>;
  customAudioMeta?: Record<string, CustomAudioMetaEntry>;
}

export interface PosterConfig {
  templateId: 'arcade' | 'hero' | 'cinema';
  title: string;
  slogan: string;
  accentColor: string;
  savedAssetId?: string;
  composition?: string;
  heroPose?: string;
  visualStyle?: string;
  titleStyle?: string;
  worldDetails?: string;
  customPromptNote?: string;
  assembledPrompt?: string;
  updatedAt?: string;
}

export type GameUiThemeId =
  | 'adventure'
  | 'fantasy'
  | 'pixel'
  | 'cyber'
  | 'cute'
  | 'minimal';

export type GameUiPanelShape = 'rounded' | 'sharp' | 'chamfer' | 'pixel' | 'pill';

export type GameUiLayoutPreset = 'corners' | 'top-bar' | 'compact-split';

export type GameUiHealthMode = 'hearts' | 'bar';

export interface GameUiVisibility {
  showHealth: boolean;
  showLives: boolean;
  showCoins: boolean;
  showScore: boolean;
  showGoal: boolean;
  showTimer: boolean;
  showLevelProgress: boolean;
  showPauseButton: boolean;
}

export interface GameUiConfig {
  themeId: GameUiThemeId;
  primaryColor: string;
  accentColor: string;
  panelShape: GameUiPanelShape;
  hudScale: number;
  iconScale: number;
  panelOpacity: number;
  hudLayout: GameUiLayoutPreset;
  healthMode: GameUiHealthMode;
  visibility: GameUiVisibility;
}

export type RunnerBackgroundFitMode = 'cover-bleed' | 'soft-margin';
export type RunnerStartScreenFitMode = 'ambient-fill' | 'cover-fill';
export type RunnerTouchMoveSide = 'left' | 'right';
export type RunnerTouchButtonScale = 'compact' | 'normal' | 'large';
export type RunnerTouchButtonOpacity = 'light' | 'medium' | 'solid';
export type PlaytestDeviceMode = 'desktop' | 'phone' | 'tablet';
export type RunnerDeviceBackgroundScope = 'all' | 'per-device';

export interface DeviceStartScreenOverride {
  titleScale?: number;
  titleAlign?: 'left' | 'center' | 'right';
  titleOffsetX?: number;
  titleOffsetY?: number;
  buttonScale?: number;
  buttonOffsetX?: number;
  buttonOffsetY?: number;
  heroScale?: number;
  subtitleFontSize?: number;
  subtitleOffsetX?: number;
  subtitleOffsetY?: number;
}

export interface DeviceIntroOverride {
  panelPosition?: GameIntroPanelPosition;
  panelVerticalAlign?: GameIntroVerticalAlign;
  panelOffsetY?: number;
  panelScale?: number;
}

export interface DeviceTouchOverride {
  touchMoveSide?: RunnerTouchMoveSide;
  touchButtonScale?: RunnerTouchButtonScale;
  touchButtonBottomPx?: number;
  touchButtonSidePx?: number;
}

export interface NormalizedRunnerDisplayConfig {
  backgroundFit: RunnerBackgroundFitMode;
  startScreenFit: RunnerStartScreenFitMode;
  edgeMarginPct: number;
  touchMoveSide: RunnerTouchMoveSide;
  touchButtonScale: RunnerTouchButtonScale;
  touchButtonOpacity: RunnerTouchButtonOpacity;
  touchControlsEnabled: boolean;
  deviceBackgroundScope: RunnerDeviceBackgroundScope;
  deviceBackgroundFits: Partial<Record<PlaytestDeviceMode, RunnerBackgroundFitMode>>;
  backgroundScale?: number;
  deviceBackgroundScales?: Partial<Record<PlaytestDeviceMode, number>>;
  introBackgroundScale?: number;
  deviceIntroBgScales?: Partial<Record<PlaytestDeviceMode, number>>;
  levelBackgroundScale?: number;
  deviceLevelBgScales?: Partial<Record<PlaytestDeviceMode, number>>;
  modalScale?: number;
  deviceModalScales?: Partial<Record<PlaytestDeviceMode, number>>;
  deviceStartScreenOverrides?: Partial<Record<PlaytestDeviceMode, DeviceStartScreenOverride>>;
  deviceIntroOverrides?: Partial<Record<PlaytestDeviceMode, DeviceIntroOverride>>;
  deviceTouchOverrides?: Partial<Record<PlaytestDeviceMode, DeviceTouchOverride>>;
}

export interface RunnerDisplayConfig {
  backgroundFit?: RunnerBackgroundFitMode;
  startScreenFit?: RunnerStartScreenFitMode;
  edgeMarginPct?: number;
  touchMoveSide?: RunnerTouchMoveSide;
  touchButtonScale?: RunnerTouchButtonScale;
  touchButtonOpacity?: RunnerTouchButtonOpacity;
  touchControlsEnabled?: boolean;
  deviceBackgroundScope?: RunnerDeviceBackgroundScope;
  deviceBackgroundFits?: Partial<Record<PlaytestDeviceMode, RunnerBackgroundFitMode>>;
  backgroundScale?: number;
  deviceBackgroundScales?: Partial<Record<PlaytestDeviceMode, number>>;
  introBackgroundScale?: number;
  deviceIntroBgScales?: Partial<Record<PlaytestDeviceMode, number>>;
  levelBackgroundScale?: number;
  deviceLevelBgScales?: Partial<Record<PlaytestDeviceMode, number>>;
  modalScale?: number;
  deviceModalScales?: Partial<Record<PlaytestDeviceMode, number>>;
  deviceStartScreenOverrides?: Partial<Record<PlaytestDeviceMode, DeviceStartScreenOverride>>;
  deviceIntroOverrides?: Partial<Record<PlaytestDeviceMode, DeviceIntroOverride>>;
  deviceTouchOverrides?: Partial<Record<PlaytestDeviceMode, DeviceTouchOverride>>;
}

export interface RunnerGameConfig {
  themeId: ThemeId;
  gameplayMode?: GamePlayMode;
  lives: number;
  startLives?: number;
  startScreen: RunnerStartScreenConfig;
  character: RunnerCharacterConfig;
  levels: RunnerLevelConfig[];
  audio: AudioConfig;
  poster: PosterConfig;
  gameRules?: GameRulesConfig;
  objectSettings?: Record<string, ObjectItemSettings>;
  uiConfig?: GameUiConfig;
  introStory?: GameIntroStoryConfig;
  display?: RunnerDisplayConfig;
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
  generatorService: 'yandex-alice' | 'flow' | 'qwen' | 'dola' | 'flow-music' | 'backup';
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
  poseSlot?: CharacterPoseSlotKey;
  purpose: AssetPurpose;
  label: string;
  isBackupKit?: boolean;
  internalWorkshopOnly?: boolean;
  userLevelMaterial?: boolean;
  materialRole?: 'block' | 'collectible' | 'hazard' | 'decor' | 'enemy' | 'audio';
  platformSize?: PlatformSizeId;
  spanCols?: number;
  widthCells?: number;
  heightCells?: number;
  platformShape?: PlatformShapeId;
  platformMaterial?: PlatformMaterialId;
  platformPlacementMode?: PlatformPlacementMode;
  decorPlacement?: DecorPlacementMode;
  originalAssetId?: string;
  visualScale?: number;
  visualOffsetX?: number;
  visualOffsetY?: number;
  surfaceOffsetPx?: number;
  enemyProfile?: Partial<EnemyProfileConfig>;
  createdAt: string;
}

export interface StepState {
  stepId: string;
  status: StepStatus;
  completedChecklist: string[];
  interactionData?: Record<string, unknown>;
  updatedAt: string;
}

export type Lesson2QuestId =
  | 'q1_route'
  | 'q2_platforms'
  | 'q3_decor'
  | 'q2_obstacle'
  | 'q4_collectible'
  | 'q5_enemy'
  | 'q6_goal'
  | 'q6_playtest';

export interface Lesson2QuestProgressState {
  completedIds: Lesson2QuestId[];
  needsRecheckIds?: Lesson2QuestId[];
  activeQuestId?: Lesson2QuestId;
  dismissedPopupQuestId?: Lesson2QuestId | null;
  editorOnboardingCompleted?: boolean;
  goalConfigured?: boolean;
  playtestLaunched?: boolean;
  playtestMovedOrJumped?: boolean;
  playtestReachedFinish?: boolean;
  freeBuildUnlocked?: boolean;
  freeBuildIntroShown?: boolean;
  freeBuildNeedsRetest?: boolean;
  lastFeedback?: {
    questId: Lesson2QuestId;
    ok: boolean;
    message: string;
    markEmotion: MarkEmotion;
    coinsAwarded?: number;
    checkedAt: string;
  };
}

export type LibraryCategoryId =
  | 'characters'
  | 'attacks'
  | 'platforms'
  | 'bonuses'
  | 'decorations'
  | 'backgrounds'
  | 'enemies'
  | 'audio';

export interface ProfileLibraryAsset {
  id: string;
  ownerProfileId: string;
  category: LibraryCategoryId;
  title: string;
  tags: string[];
  purpose: AssetPurpose;
  materialRole?:
    | 'block'
    | 'collectible'
    | 'hazard'
    | 'decor'
    | 'enemy'
    | 'attack'
    | 'projectile'
    | 'background'
    | 'character'
    | 'audio';
  fileName: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  source: 'user-upload' | 'lesson3-wizard' | 'custom-creator' | 'imported';
  createdAt: string;
  lastUsedAt?: string;
  collectibleEffect?: 'points' | 'bonus' | 'life' | 'energy' | 'unlock_door';
  collectiblePoints?: number;
  platformStyle?: string;
  platformSize?: PlatformSizeId;
  spanCols?: number;
  widthCells?: number;
  heightCells?: number;
  platformShape?: PlatformShapeId;
  platformMaterial?: PlatformMaterialId;
  platformPlacementMode?: PlatformPlacementMode;
  decorPlacement?: DecorPlacementMode;
  visualScale?: number;
  visualOffsetX?: number;
  visualOffsetY?: number;
  surfaceOffsetPx?: number;
  originalAssetId?: string;
  attackType?: 'melee' | 'ranged';
  aspectPreset?: '21:9' | '4:1' | '8:1';
  audioSubcategory?: AudioSubcategory;
  audioDurationSec?: number;
  audioTargetRole?: string;
  sourceProjectId?: string;
  sourceAssetId?: string;
}

export type Lesson3QuestId =
  | 'l3_q1_platform'
  | 'l3_q2_bonus'
  | 'l3_q3_decor'
  | 'l3_q4_panorama'
  | 'l3_q5_route'
  | 'l3_q6_playtest'
  | 'l3_s8_goal'
  | 'l3_s8_length'
  | 'l3_s8_route'
  | 'l3_s8_challenges'
  | 'l3_s8_playtest';

export interface Lesson3MusicIdeaState {
  primaryMood: string;
  customMood?: string;
  secondaryMood?: string;
  style: string;
  customStyle?: string;
  instruments: string[];
  customInstruments?: string;
  tempo: string;
  customTempo?: string;
  nuance?: string;
  customNuance?: string;
  target: 'menu' | 'level' | 'both' | 'boss' | 'finale' | 'custom';
  customTarget?: string;
  description: string;
  generatedPrompt: string;
  variantSeed?: number;
  menuPrompt?: string;
  gameplayPrompt?: string;
  menuPromptEdited?: boolean;
  gameplayPromptEdited?: boolean;
}

export interface Lesson3QuizAnswerRecord {
  selectedId: string;
  correctOnFirstTry: boolean;
  attempts: number;
  solved: boolean;
  updatedAt?: string;
}

export interface Lesson3StepFeedbackRecord {
  difficulty?: 'easy' | 'normal' | 'hard';
  mood?: 'great' | 'ok' | 'tired';
  topicTag?: string;
  note?: string;
  updatedAt: string;
}

export interface Lesson3FinalFeedbackRecord {
  rating: 1 | 2 | 3 | 4 | 5;
  likedMost?: string;
  hardestPart?: string;
  updatedAt: string;
}

export interface Lesson3ProgressState {
  introActivePage?: 'review' | 'story';
  reviewCompleted?: boolean;
  reviewQuizAnswer?: 'a' | 'b' | 'c';
  reviewQuizSolved?: boolean;
  reviewReflectionFavorite?: 'hero' | 'motions' | 'world' | 'level1';
  reviewChallenge1Done?: boolean;
  reviewChallenge1Matches?: Record<string, string>;
  reviewChallenge2Done?: boolean;
  reviewChallenge2Matches?: Record<string, string>;
  reviewChallenge2QuestionAnswer?: 'a' | 'b' | 'c';
  reviewChallenge3Done?: boolean;
  reviewChallenge3Answers?: string[];
  termRecallQuiz?: Record<string, Lesson3QuizAnswerRecord>;
  pngMiniQuiz?: Lesson3QuizAnswerRecord;
  warmupAnswers?: Record<string, Lesson3QuizAnswerRecord>;
  promptChecklistConfirmed?: Record<string, boolean>;
  aiSelfCheckConfirmed?: Record<string, boolean>;
  projectileCustomIdea?: string;
  projectilePresetId?: string;
  stepFeedback?: Record<string, Lesson3StepFeedbackRecord>;
  finalKnowledgeBlitz?: Record<string, Lesson3QuizAnswerRecord>;
  finalLessonFeedback?: Lesson3FinalFeedbackRecord;
  storyEnabled?: boolean;
  storyTitle?: string;
  storyText?: string;
  storyPresetId?: string;
  storyBackgroundAssetId?: string;
  storyPanelContrast?: GameIntroPanelContrast;
  storyThemeId?: GameIntroStoryThemeId;
  storyPanelPosition?: GameIntroPanelPosition;
  storyVoiceEnabled?: boolean;
  storyVoiceSource?: 'tts' | 'audio';
  storyVoiceName?: string;
  storyVoiceLang?: string;
  storyVoiceRate?: number;
  storyAudioAssetId?: string;
  storyAudioFileName?: string;
  storyAudioDurationSec?: number;
  storyAudioSizeBytes?: number;
  storyAudioMimeType?: string;
  storyAudioUpdatedAt?: string;
  storyAudioTextSnapshot?: string;
  attackConfigured?: boolean;
  attackType?: 'melee' | 'ranged';
  attackTestedInSandbox?: boolean;
  attackEnemyHitInSandbox?: boolean;
  customPlatformAssetId?: string;
  customPlatformRef?: string;
  customPlatformSize?: PlatformSizeId;
  customPlatformShape?: PlatformShapeId;
  customPlatformMaterial?: PlatformMaterialId;
  customPlatformPlacementMode?: PlatformPlacementMode;
  customBonusAssetId?: string;
  customBonusRef?: string;
  customBonusEffect?: 'points' | 'bonus' | 'life' | 'energy' | 'unlock_door';
  customBonusPoints?: 1 | 5 | 10;
  customBonusShapeId?: string;
  customBonusTitle?: string;
  customBonusTestedInSandbox?: boolean;
  customDecorAssetId?: string;
  customDecorRef?: string;
  customDecorCategoryId?: string;
  customDecorTitle?: string;
  customDecorFormat?: 'square' | 'vertical' | 'horizontal';
  customDecorPlacement?: DecorPlacementMode;
  customDecorTestedInGrid?: boolean;
  customPanoramaAssetId?: string;
  customPanoramaRef?: string;
  customPanoramaAspect?: '21:9' | '4:1' | '8:1';
  customPanoramaThemeId?: string;
  customPanoramaCustomScene?: string;
  customPanoramaOriginalAssetId?: string;
  customPanoramaFraming?: {
    zoom: number;
    offsetX: number;
    offsetY: number;
  };
  customPanoramaCameraChecked?: boolean;
  soundDesignConfigured?: boolean;
  soundMusicMode?: 'single' | 'dual';
  soundMusicSelected?: boolean;
  soundDamageSelected?: boolean;
  soundAttackSelected?: boolean;
  soundAttackSlot?: 'melee' | 'ranged';
  soundAttackPresetId?: string;
  soundMusicIdea?: Lesson3MusicIdeaState;
  soundAssignedEvents?: SfxEvent[];
  soundTestedInSandbox?: boolean;
  soundSkippedMusic?: boolean;
  level2Created?: boolean;
  level2CompletedQuests?: Lesson3QuestId[];
  level2ActiveQuestId?: Lesson3QuestId;
  level2Verified?: boolean;
  level2LengthPreset?: 'short' | 'standard' | 'long';
  level2GoalConfigured?: boolean;
  level2Edited?: boolean;
  level2Saved?: boolean;
  level2PlaytestLaunched?: boolean;
  level2PlaytestCompleted?: boolean;
  level2FreeBuildUnlocked?: boolean;
  level2Reflection?: {
    diffFromLevel1?: string;
    passedAsPlanned?: string;
    nextImprovement?: string;
    skipped?: boolean;
    savedAt?: string;
  };
}

export interface Lesson3ReviewReflectionRecord {
  abilities: string[];
  abilitiesCustom?: string;
  likedMost?: string;
  likedMostCustom?: string;
  hardestPart?: string;
  hardestPartCustom?: string;
  updatedAt?: string;
}

export interface Lesson4LevelTestRecord {
  passed: boolean;
  manualPassed?: boolean;
  manualPassedAt?: string;
  attempts: number;
  failedAttempts: number;
  lastPassedAt?: string;
  lastPlayedAt?: string;
  lastOutcome?: 'passed' | 'failed' | 'exited';
  editedSincePass?: boolean;
  testedMapVersion?: string;
}

export interface Lesson4ChallengeResult {
  solved: boolean;
  attempts: number;
  neededHelp: boolean;
  updatedAt: string;
  answerData?: unknown;
}

export interface Lesson4DesignerAnswers {
  miniQ1Choice?: string;
  miniQ2Choice?: string;
  designerRoleAnswer?: string;
  whyGoalsAnswer?: string;
  whySoundAnswer?: string;
  skillsDevelopedAnswer?: string;
  bestMomentAnswer?: string;
  bugFixedAnswer?: string;
  futureImproveAnswer?: string;
  quickChoices?: Record<string, string[]>;
  selfDifficultyRating?: number;
  childEmotion?: string;
  savedAt?: string;
}

export type Lesson4PeerEmojiRating = 'love' | 'happy' | 'neutral' | 'hard' | 'buggy';

export interface Lesson4PeerPlaytestEntry {
  id: string;
  testerFullName: string;
  testedAt: string;
  launchedFromStart?: boolean;
  level1Comment?: string;
  level2Comment?: string;
  level3Comment?: string;
  emojiRating?: Lesson4PeerEmojiRating;
}

export interface Lesson4CourseFeedback {
  enjoyedCreating?: number;
  tasksClear?: number;
  editorConvenient?: number;
  aiInteresting?: number;
  gameDifficulty?: number;
  likedMost: string[];
  likedMostOther?: string;
  hardestPart: string[];
  hardestPartOther?: string;
  commentImprove?: string;
  commentLearned?: string;
  commentReplay?: string;
  continueMood?: string;
  savedAt: string;
}

export interface Lesson4ProgressState {
  introViewed?: boolean;
  grayboxTested?: boolean;
  fullCompareTested?: boolean;
  grayboxObservations?: string[];
  grayboxMainTakeaway?: string;
  grayboxFavoriteParts?: string[];
  grayboxReflectionText?: string;
  adaptationTaskChecked?: string[];
  adaptationBgChoiceReason?: string;
  adaptationLayoutNotes?: string[];
  touchChoiceReason?: string;
  touchPlacementAnswer?: string;
  testedDevices?: Array<'desktop' | 'phone' | 'tablet'>;
  previewedDevices?: Array<'desktop' | 'phone' | 'tablet'>;
  confirmedDevices?: Array<'desktop' | 'phone' | 'tablet'>;
  deviceScreenChecks?: Partial<
    Record<
      'desktop' | 'phone' | 'tablet',
      Partial<Record<'menu' | 'intro' | 'level' | 'pause', Record<string, boolean>>>
    >
  >;
  adaptationQuizAnswers?: Record<string, string[]>;
  adaptationQuizPassed?: boolean;
  touchLiveTested?: boolean;
  touchTestChecks?: {
    moved?: boolean;
    jumped?: boolean;
    attacked?: boolean;
    convenient?: boolean;
  };
  activePlaytestPart?: 1 | 2 | 3;
  fullGamePlayableConfirmed?: boolean;
  level1Test?: Lesson4LevelTestRecord;
  level2Test?: Lesson4LevelTestRecord;
  level3Test?: Lesson4LevelTestRecord;
  level3Created?: boolean;
  level3Skipped?: boolean;
  level3BonusClaimedAt?: string;
  soundMusicMode?: 'single' | 'dual';
  soundMusicIdea?: Lesson3MusicIdeaState;
  soundReviewed?: boolean;
  posterCompletedAt?: string;
  knowledgeChallenges?: Record<string, Lesson4ChallengeResult>;
  designerAnswers?: Lesson4DesignerAnswers;
  peerPlaytests?: Lesson4PeerPlaytestEntry[];
  fullRunTested?: boolean;
  fullRunReachedPhases?: string[];
  fullRunCompletedAt?: string;
  fullRunStartedAt?: string;
  fullRunMapSignature?: string;
  releaseCheckedAt?: string;
  htmlPreviewChecked?: boolean;
  galleryFirstName?: string;
  galleryAge?: string;
  galleryTagline?: string;
  galleryExportedAt?: string;
  feedback?: Lesson4CourseFeedback;
  rewardClaimedAt?: string;
  completedAt?: string;
}

export interface MissionProgress {
  missionId: string;
  status: 'locked' | 'available' | 'in_progress' | 'completed';
  completedAt?: string;
  startedWithStarterKit?: boolean;
  steps: Record<string, StepState>;
  lesson2Quests?: Lesson2QuestProgressState;
  lesson3?: Lesson3ProgressState;
  lesson4?: Lesson4ProgressState;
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

export type DesignerReflectionFormat =
  | 'single-choice'
  | 'short-text'
  | 'choice-with-why';

export type DesignerReflectionTrigger =
  | 'mission_configured'
  | 'objects_placed'
  | 'first_playtest'
  | 'level_completed';

export interface DesignerReflectionEntry {
  id: string;
  trigger: DesignerReflectionTrigger;
  missionId: string;
  levelIndex?: number;
  format: DesignerReflectionFormat;
  question: string;
  selectedOptionId?: string;
  selectedOptionLabel?: string;
  answerText?: string;
  markFeedback: string;
  createdAt: string;
}

export interface CheckpointRecord {
  checkpointId: string;
  label: string;
  missionId: string;
  createdAt: string;
}

export const UNASSIGNED_PROFILE_ID = 'unassigned' as const;

export interface StudentProfileSettings {
  lastOpenedSection?: AppSection;
}

export interface StudentProfile {
  profileId: string;
  firstName: string;
  lastName: string;
  displayName: string;
  badgeId: string;
  avatarRef?: string;
  createdAt: string;
  updatedAt: string;
  activeProjectId: string | null;
  settings?: StudentProfileSettings;
}

export interface LegacyMigrationBackupRecord {
  backupId: string;
  createdAt: string;
  schemaVersionFrom: number;
  projectCount: number;
  activeProjectIdBefore: string | null;
  projects: Project[];
}

export interface Project {
  schemaVersion: number;
  projectId: string;
  ownerProfileId?: string;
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
  lesson3ReviewReflection?: Lesson3ReviewReflectionRecord;
  designerReflections?: DesignerReflectionEntry[];
  checkpoints: CheckpointRecord[];
  experienceMode?: 'base' | 'pro';
  migratedFromV2?: boolean;
}

export type BuilderSection =
  | 'start-screen'
  | 'character'
  | 'backgrounds'
  | 'collectibles'
  | 'obstacles'
  | 'levels'
  | 'ui-theme'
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
  helpSteps?: string[];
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
