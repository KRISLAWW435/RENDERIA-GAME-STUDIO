import type {
  DeviceIntroOverride,
  DeviceStartScreenOverride,
  DeviceTouchOverride,
  GameIntroPanelPosition,
  GameIntroVerticalAlign,
  Lesson4CourseFeedback,
  Lesson4DesignerAnswers,
  Lesson4LevelTestRecord,
  Lesson4PeerEmojiRating,
  Lesson4ProgressState,
  NormalizedRunnerDisplayConfig,
  PlaytestDeviceMode,
  Project,
  RunnerBackgroundFitMode,
  RunnerDisplayConfig,
  RunnerLevelConfig,
  RunnerStartScreenConfig,
} from '../types/project';
import { computeStartScreenZones, LOGICAL_STAGE_HEIGHT, LOGICAL_STAGE_WIDTH } from '../engine/startScreenLayout';
import { awardCoinsIdempotent, unlockAchievementOnce } from '../storage/projectFactory';
import { LESSON4_LEVEL3_BONUS_REWARD, LESSON4_REWARD } from './rewardsConfig';
import { getProjectDisplayTitle } from '../utils/projectStatus';
import { getAllProjectBlobs } from '../storage/indexeddb';

export const LESSON4_MISSION_ID = 'mission-04' as const;

export const LESSON4_TITLE = 'Финальная мастерская: собери, проверь и выпусти свою игру!';

export const LESSON4_INTRO_TEXT = [
  'Ты уже придумал героя, создал игровой мир, построил уровни и научил героя новым способностям. Теперь пришло время собрать всё вместе!',
  'Сегодня ты станешь тестировщиком, звукорежиссёром и создателем собственной видеоигры. Проверишь, можно ли пройти твои уровни, добавишь музыку и звуки, найдёшь и исправишь ошибки, а затем подготовишь игру к выпуску.',
] as const;

export const LESSON4_SOUND_QUOTE =
  'Музыка создаёт настроение игры, голос помогает рассказать историю, а короткие звуки сообщают игроку, что произошло: герой атаковал или получил урон.';

export const LESSON4_TROUBLESHOOTING_TIPS = [
  'Вернись в редактор уровня и посмотри на место, где герой застрял или проиграл.',
  'Проверь расположение платформ — нет ли слишком узких или оборванных участков.',
  'Проверь высоту и длину прыжков: герой должен уверенно долетать до следующей платформы.',
  'Проверь препятствия и врагов — оставь игроку пространство для манёвра и реакции.',
  'Добавь чекпоинт (флажок сохранения) в середине длинного маршрута, если его ещё нет.',
  'Проверь, можно ли реально добраться до финишного портала, и запусти тест ещё раз.',
] as const;

export const LESSON4_CHALLENGE_IDS = [
  'ch1-hero',
  'ch2-materials',
  'ch3-world',
  'ch4-levels',
  'ch5-sound',
] as const;

export type Lesson4ChallengeId = (typeof LESSON4_CHALLENGE_IDS)[number];

export const LESSON4_CHALLENGE_TOPICS: Record<Lesson4ChallengeId, string> = {
  'ch1-hero': 'Герой и позы',
  'ch2-materials': 'Игровые материалы и слои',
  'ch3-world': 'Игровой мир и панорама',
  'ch4-levels': 'Уровни и сложность',
  'ch5-sound': 'Игровой звук',
};

export interface Lesson4RatingQuestion {
  key: keyof Pick<
    Lesson4CourseFeedback,
    'enjoyedCreating' | 'tasksClear' | 'editorConvenient' | 'aiInteresting' | 'gameDifficulty'
  >;
  label: string;
}

export const LESSON4_RATING_QUESTIONS: Lesson4RatingQuestion[] = [
  { key: 'enjoyedCreating', label: 'Насколько тебе понравилось создавать свою игру?' },
  { key: 'tasksClear', label: 'Насколько понятными были задания?' },
  { key: 'editorConvenient', label: 'Насколько удобным был редактор?' },
  { key: 'aiInteresting', label: 'Насколько интересно было работать с ИИ?' },
  { key: 'gameDifficulty', label: 'Насколько тебе понравилась твоя готовая игра?' },
];

export const LESSON4_LIKED_MOST_OPTIONS = [
  'Придумывать героя',
  'Создавать анимацию',
  'Рисовать / генерировать предметы',
  'Делать фон',
  'Строить уровни',
  'Создавать босса',
  'Добавлять музыку и звуки',
  'Тестировать игру',
] as const;

export const LESSON4_HARDEST_PART_OPTIONS = [
  'Делать героя',
  'Настраивать атаку',
  'Убирать фон у картинок',
  'Строить платформы',
  'Делать уровень проходимым',
  'Добавлять звук',
  'Исправлять ошибки',
  'Ничего не было сложным',
] as const;

export const LESSON4_MOOD_OPTIONS = [
  { id: 'want-more', emoji: '🚀', label: 'Хочу сделать ещё одну игру!' },
  { id: 'want-improve', emoji: '🛠️', label: 'Хочу улучшить эту игру' },
  { id: 'proud-done', emoji: '🏆', label: 'Мне понравилось, но я уже закончил(а)' },
  { id: 'hard-but-fun', emoji: '💪', label: 'Было сложно, но интересно' },
  { id: 'need-help', emoji: '🤝', label: 'Было сложновато, хотелось бы больше подсказок' },
] as const;

export const LESSON4_FEEDBACK_MOOD_LABELS: Record<string, string> = Object.fromEntries(
  LESSON4_MOOD_OPTIONS.map((o) => [o.id, `${o.emoji} ${o.label}`]),
);

export const DEFAULT_RUNNER_DISPLAY_CONFIG: NormalizedRunnerDisplayConfig = {
  backgroundFit: 'cover-bleed',
  startScreenFit: 'cover-fill',
  edgeMarginPct: 2,
  touchMoveSide: 'left',
  touchButtonScale: 'normal',
  touchButtonOpacity: 'medium',
  touchControlsEnabled: true,
  deviceBackgroundScope: 'all',
  deviceBackgroundFits: {},
};

function normalizeDeviceBackgroundFits(
  raw?: Partial<Record<PlaytestDeviceMode, RunnerBackgroundFitMode>>,
): Partial<Record<PlaytestDeviceMode, RunnerBackgroundFitMode>> {
  const out: Partial<Record<PlaytestDeviceMode, RunnerBackgroundFitMode>> = {};
  if (!raw) return out;
  for (const key of ['desktop', 'phone', 'tablet'] as const) {
    if (raw[key] === 'soft-margin' || raw[key] === 'cover-bleed') {
      out[key] = raw[key];
    }
  }
  return out;
}

export const MIN_TOUCH_TARGET_PX = 44;

function normalizeDeviceScaleMap(
  raw: Partial<Record<PlaytestDeviceMode, number>> | undefined,
  minVal: number,
  maxVal: number,
): Partial<Record<PlaytestDeviceMode, number>> | undefined {
  if (!raw) return undefined;
  const out: Partial<Record<PlaytestDeviceMode, number>> = {};
  let hasAny = false;
  for (const key of ['desktop', 'phone', 'tablet'] as const) {
    const val = raw[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = Number(Math.max(minVal, Math.min(maxVal, val)).toFixed(2));
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

export function normalizeRunnerDisplayConfig(raw?: RunnerDisplayConfig): NormalizedRunnerDisplayConfig {
  const marginRaw = typeof raw?.edgeMarginPct === 'number' && Number.isFinite(raw.edgeMarginPct)
    ? raw.edgeMarginPct
    : DEFAULT_RUNNER_DISPLAY_CONFIG.edgeMarginPct;
  const scaleRaw = raw?.touchButtonScale;
  const opacityRaw = raw?.touchButtonOpacity;
  const isSoftMargin = raw?.backgroundFit === 'soft-margin';
  const normalizedBgScales = normalizeDeviceScaleMap(raw?.deviceBackgroundScales, 0.75, 1.4);
  const normalizedIntroBgScales = normalizeDeviceScaleMap(raw?.deviceIntroBgScales, 0.75, 1.4);
  const normalizedLevelBgScales = normalizeDeviceScaleMap(raw?.deviceLevelBgScales, 0.75, 1.4);
  const normalizedModalScales = normalizeDeviceScaleMap(raw?.deviceModalScales, 0.85, 1.35);
  return {
    backgroundFit: isSoftMargin ? 'soft-margin' : 'cover-bleed',
    startScreenFit:
      raw?.startScreenFit === 'ambient-fill'
        ? 'ambient-fill'
        : raw?.startScreenFit === 'cover-fill'
          ? 'cover-fill'
          : isSoftMargin
            ? 'ambient-fill'
            : 'cover-fill',
    edgeMarginPct: Math.max(1, Math.min(5, Math.round(marginRaw))),
    touchMoveSide: raw?.touchMoveSide === 'right' ? 'right' : 'left',
    touchButtonScale: scaleRaw === 'compact' || scaleRaw === 'large' ? scaleRaw : 'normal',
    touchButtonOpacity: opacityRaw === 'light' || opacityRaw === 'solid' ? opacityRaw : 'medium',
    touchControlsEnabled: raw?.touchControlsEnabled !== false,
    deviceBackgroundScope: raw?.deviceBackgroundScope === 'per-device' ? 'per-device' : 'all',
    deviceBackgroundFits: normalizeDeviceBackgroundFits(raw?.deviceBackgroundFits),
    ...(typeof raw?.backgroundScale === 'number' && Number.isFinite(raw.backgroundScale)
      ? { backgroundScale: Number(Math.max(0.75, Math.min(1.4, raw.backgroundScale)).toFixed(2)) }
      : {}),
    ...(normalizedBgScales ? { deviceBackgroundScales: normalizedBgScales } : {}),
    ...(typeof raw?.introBackgroundScale === 'number' && Number.isFinite(raw.introBackgroundScale)
      ? { introBackgroundScale: Number(Math.max(0.75, Math.min(1.4, raw.introBackgroundScale)).toFixed(2)) }
      : {}),
    ...(normalizedIntroBgScales ? { deviceIntroBgScales: normalizedIntroBgScales } : {}),
    ...(typeof raw?.levelBackgroundScale === 'number' && Number.isFinite(raw.levelBackgroundScale)
      ? { levelBackgroundScale: Number(Math.max(0.75, Math.min(1.4, raw.levelBackgroundScale)).toFixed(2)) }
      : {}),
    ...(normalizedLevelBgScales ? { deviceLevelBgScales: normalizedLevelBgScales } : {}),
    ...(typeof raw?.modalScale === 'number' && Number.isFinite(raw.modalScale)
      ? { modalScale: Number(Math.max(0.85, Math.min(1.35, raw.modalScale)).toFixed(2)) }
      : {}),
    ...(normalizedModalScales ? { deviceModalScales: normalizedModalScales } : {}),
    ...(raw?.deviceStartScreenOverrides
      ? { deviceStartScreenOverrides: raw.deviceStartScreenOverrides }
      : {}),
    ...(raw?.deviceIntroOverrides
      ? { deviceIntroOverrides: raw.deviceIntroOverrides }
      : {}),
    ...(raw?.deviceTouchOverrides
      ? { deviceTouchOverrides: raw.deviceTouchOverrides }
      : {}),
  };
}

export function resolveEffectiveBackgroundFit(
  rawDisplay?: RunnerDisplayConfig,
  deviceMode?: PlaytestDeviceMode,
): RunnerBackgroundFitMode {
  const norm = normalizeRunnerDisplayConfig(rawDisplay);
  if (deviceMode && norm.deviceBackgroundScope === 'per-device') {
    const override = norm.deviceBackgroundFits[deviceMode];
    if (override === 'soft-margin' || override === 'cover-bleed') {
      return override;
    }
  }
  return norm.backgroundFit;
}

export function resolveEffectiveBackgroundScaleForDevice(
  rawDisplay?: RunnerDisplayConfig,
  deviceMode?: PlaytestDeviceMode,
): number {
  const devScale = deviceMode ? rawDisplay?.deviceBackgroundScales?.[deviceMode] : undefined;
  if (typeof devScale === 'number' && Number.isFinite(devScale)) {
    return Number(clampLayoutNum(devScale, 0.75, 1.4).toFixed(2));
  }
  if (typeof rawDisplay?.backgroundScale === 'number' && Number.isFinite(rawDisplay.backgroundScale)) {
    return Number(clampLayoutNum(rawDisplay.backgroundScale, 0.75, 1.4).toFixed(2));
  }
  return 1;
}

export function resolveEffectiveScreenBgScaleForDevice(
  rawDisplay: RunnerDisplayConfig | undefined,
  deviceMode: PlaytestDeviceMode | undefined,
  screenPhase: 'menu' | 'intro' | 'level' | 'pause',
): number {
  if (screenPhase === 'intro') {
    const devIntro = deviceMode ? rawDisplay?.deviceIntroBgScales?.[deviceMode] : undefined;
    if (typeof devIntro === 'number' && Number.isFinite(devIntro)) {
      return Number(clampLayoutNum(devIntro, 0.75, 1.4).toFixed(2));
    }
    if (typeof rawDisplay?.introBackgroundScale === 'number' && Number.isFinite(rawDisplay.introBackgroundScale)) {
      return Number(clampLayoutNum(rawDisplay.introBackgroundScale, 0.75, 1.4).toFixed(2));
    }
  } else if (screenPhase === 'level' || screenPhase === 'pause') {
    const devLevel = deviceMode ? rawDisplay?.deviceLevelBgScales?.[deviceMode] : undefined;
    if (typeof devLevel === 'number' && Number.isFinite(devLevel)) {
      return Number(clampLayoutNum(devLevel, 0.75, 1.4).toFixed(2));
    }
    if (typeof rawDisplay?.levelBackgroundScale === 'number' && Number.isFinite(rawDisplay.levelBackgroundScale)) {
      return Number(clampLayoutNum(rawDisplay.levelBackgroundScale, 0.75, 1.4).toFixed(2));
    }
  }
  return resolveEffectiveBackgroundScaleForDevice(rawDisplay, deviceMode);
}

export function resolveEffectiveModalScaleForDevice(
  rawDisplay?: RunnerDisplayConfig,
  deviceMode?: PlaytestDeviceMode,
): number {
  const devScale = deviceMode ? rawDisplay?.deviceModalScales?.[deviceMode] : undefined;
  if (typeof devScale === 'number' && Number.isFinite(devScale)) {
    return Number(clampLayoutNum(devScale, 0.85, 1.35).toFixed(2));
  }
  if (typeof rawDisplay?.modalScale === 'number' && Number.isFinite(rawDisplay.modalScale)) {
    return Number(clampLayoutNum(rawDisplay.modalScale, 0.85, 1.35).toFixed(2));
  }
  if (deviceMode === 'phone') return 1.16;
  if (deviceMode === 'tablet') return 1.06;
  return 1;
}

export function getMinModalScaleForDevice(
  deviceMode: PlaytestDeviceMode | undefined,
  stageScaleApprox = 1,
): number {
  if (deviceMode === 'phone' || deviceMode === 'tablet') {
    const effectiveScale = Math.max(0.55, stageScaleApprox);
    const needed = MIN_TOUCH_TARGET_PX / (42 * effectiveScale);
    return Number(clampLayoutNum(needed, 0.9, 1.25).toFixed(2));
  }
  return 0.85;
}

export function getMinStartButtonScaleForDevice(
  baseHeightLogical: number,
  deviceMode: PlaytestDeviceMode | undefined,
  stageScaleApprox = 1,
): number {
  if (deviceMode === 'phone' || deviceMode === 'tablet') {
    const effectiveScale = Math.max(0.55, stageScaleApprox);
    const h = Math.max(36, baseHeightLogical);
    const needed = MIN_TOUCH_TARGET_PX / (h * effectiveScale);
    return Number(clampLayoutNum(needed, 0.78, 1.2).toFixed(2));
  }
  return 0.75;
}

function clampLayoutNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function resolveEffectiveStartScreenForDevice(
  startScreen: RunnerStartScreenConfig,
  display?: RunnerDisplayConfig,
  deviceMode?: PlaytestDeviceMode,
): RunnerStartScreenConfig {
  const ov: DeviceStartScreenOverride | undefined =
    deviceMode && display?.deviceStartScreenOverrides?.[deviceMode];
  if (!ov) return startScreen;

  const mergedBase: RunnerStartScreenConfig = {
    ...startScreen,
    ...(typeof ov.titleScale === 'number' && Number.isFinite(ov.titleScale)
      ? { titleScale: clampLayoutNum(ov.titleScale, 0.65, 1.35) }
      : {}),
    ...(ov.titleAlign === 'left' || ov.titleAlign === 'center' || ov.titleAlign === 'right'
      ? { titleAlign: ov.titleAlign }
      : {}),
    ...(typeof ov.buttonScale === 'number' && Number.isFinite(ov.buttonScale)
      ? { buttonScale: clampLayoutNum(ov.buttonScale, 0.7, 1.4) }
      : {}),
    ...(typeof ov.heroScale === 'number' && Number.isFinite(ov.heroScale)
      ? { heroScale: clampLayoutNum(ov.heroScale, 0.65, 1.4) }
      : {}),
    ...(typeof ov.subtitleFontSize === 'number' && Number.isFinite(ov.subtitleFontSize)
      ? { subtitleFontSize: clampLayoutNum(ov.subtitleFontSize, 12, 34) }
      : {}),
  };

  const zones = computeStartScreenZones(mergedBase);
  const titleOx = typeof ov.titleOffsetX === 'number' && Number.isFinite(ov.titleOffsetX) ? ov.titleOffsetX : 0;
  const titleOy = typeof ov.titleOffsetY === 'number' && Number.isFinite(ov.titleOffsetY) ? ov.titleOffsetY : 0;
  const btnOx = typeof ov.buttonOffsetX === 'number' && Number.isFinite(ov.buttonOffsetX) ? ov.buttonOffsetX : 0;
  const btnOy = typeof ov.buttonOffsetY === 'number' && Number.isFinite(ov.buttonOffsetY) ? ov.buttonOffsetY : 0;
  const subOx = typeof ov.subtitleOffsetX === 'number' && Number.isFinite(ov.subtitleOffsetX) ? ov.subtitleOffsetX : 0;
  const subOy = typeof ov.subtitleOffsetY === 'number' && Number.isFinite(ov.subtitleOffsetY) ? ov.subtitleOffsetY : 0;

  let nextTitlePos = mergedBase.titlePos;
  if (titleOx !== 0 || titleOy !== 0) {
    const baseTx = mergedBase.titlePos
      ? mergedBase.titlePos.x * LOGICAL_STAGE_WIDTH
      : zones.titleAlign === 'left'
        ? zones.titleX + 120
        : zones.titleAlign === 'right'
          ? zones.titleX - 120
          : zones.titleX;
    const baseTy = mergedBase.titlePos
      ? mergedBase.titlePos.y * LOGICAL_STAGE_HEIGHT
      : zones.titleY - zones.baseFontSize * 0.35;
    nextTitlePos = {
      x: Number(clampLayoutNum((baseTx + titleOx) / LOGICAL_STAGE_WIDTH, 0.08, 0.92).toFixed(4)),
      y: Number(clampLayoutNum((baseTy + titleOy) / LOGICAL_STAGE_HEIGHT, 0.08, 0.9).toFixed(4)),
    };
  }

  let nextBtnPos = mergedBase.buttonPos;
  if (btnOx !== 0 || btnOy !== 0) {
    const baseBx = mergedBase.buttonPos ? mergedBase.buttonPos.x * LOGICAL_STAGE_WIDTH : zones.buttonCenterX;
    const baseBy = mergedBase.buttonPos ? mergedBase.buttonPos.y * LOGICAL_STAGE_HEIGHT : zones.buttonCenterY;
    nextBtnPos = {
      x: Number(clampLayoutNum((baseBx + btnOx) / LOGICAL_STAGE_WIDTH, 0.08, 0.92).toFixed(4)),
      y: Number(clampLayoutNum((baseBy + btnOy) / LOGICAL_STAGE_HEIGHT, 0.1, 0.9).toFixed(4)),
    };
  }

  let nextSubPos = mergedBase.subtitlePos;
  if (subOx !== 0 || subOy !== 0) {
    const baseSx = mergedBase.subtitlePos ? mergedBase.subtitlePos.x * LOGICAL_STAGE_WIDTH : zones.subtitleDefaultCenterX;
    const baseSy = mergedBase.subtitlePos ? mergedBase.subtitlePos.y * LOGICAL_STAGE_HEIGHT : zones.subtitleDefaultTopY;
    nextSubPos = {
      x: Number(clampLayoutNum((baseSx + subOx) / LOGICAL_STAGE_WIDTH, 0.08, 0.92).toFixed(4)),
      y: Number(clampLayoutNum((baseSy + subOy) / LOGICAL_STAGE_HEIGHT, 0.1, 0.92).toFixed(4)),
    };
  }

  return {
    ...mergedBase,
    ...(nextTitlePos ? { titlePos: nextTitlePos } : {}),
    ...(nextBtnPos ? { buttonPos: nextBtnPos } : {}),
    ...(nextSubPos ? { subtitlePos: nextSubPos } : {}),
  };
}

export interface EffectiveIntroLayout {
  panelPosition: GameIntroPanelPosition;
  panelVerticalAlign: GameIntroVerticalAlign;
  panelOffsetY: number;
  panelScale: number;
}

export function resolveEffectiveIntroLayoutForDevice(
  project: Project,
  deviceMode?: PlaytestDeviceMode,
): EffectiveIntroLayout {
  const intro = project.runnerGame?.introStory;
  const legacyPos = project.missions?.['mission-03']?.lesson3?.storyPanelPosition;
  const ov: DeviceIntroOverride | undefined =
    deviceMode && project.runnerGame?.display?.deviceIntroOverrides?.[deviceMode];

  const rawPos = ov?.panelPosition ?? intro?.panelPosition ?? legacyPos;
  const rawVAlign = ov?.panelVerticalAlign ?? intro?.panelVerticalAlign;
  const rawOffY = ov?.panelOffsetY ?? intro?.panelOffsetY ?? 0;
  const rawScale = ov?.panelScale ?? intro?.panelScale ?? 1;

  return {
    panelPosition: rawPos === 'left' ? 'left' : 'center',
    panelVerticalAlign:
      rawVAlign === 'center' || rawVAlign === 'top' ? rawVAlign : 'bottom',
    panelOffsetY:
      typeof rawOffY === 'number' && Number.isFinite(rawOffY)
        ? Math.round(clampLayoutNum(rawOffY, -180, 180))
        : 0,
    panelScale:
      typeof rawScale === 'number' && Number.isFinite(rawScale)
        ? Number(clampLayoutNum(rawScale, 0.78, 1.2).toFixed(2))
        : 1,
  };
}

export interface EffectiveTouchLayout {
  touchMoveSide: 'left' | 'right';
  touchButtonScale: 'compact' | 'normal' | 'large';
  touchButtonOpacity: 'light' | 'medium' | 'solid';
  touchControlsEnabled: boolean;
  touchButtonBottomPx: number;
  touchButtonSidePx: number;
}

export function resolveEffectiveTouchLayoutForDevice(
  display?: RunnerDisplayConfig,
  deviceMode?: PlaytestDeviceMode,
): EffectiveTouchLayout {
  const base = normalizeRunnerDisplayConfig(display);
  const ov: DeviceTouchOverride | undefined =
    deviceMode && display?.deviceTouchOverrides?.[deviceMode];

  const rawScale = ov?.touchButtonScale ?? base.touchButtonScale;
  const rawBottom = ov?.touchButtonBottomPx ?? 20;
  const rawSide = ov?.touchButtonSidePx ?? 24;

  return {
    touchMoveSide: (ov?.touchMoveSide ?? base.touchMoveSide) === 'right' ? 'right' : 'left',
    touchButtonScale:
      rawScale === 'compact' || rawScale === 'large' ? rawScale : 'normal',
    touchButtonOpacity: base.touchButtonOpacity,
    touchControlsEnabled: base.touchControlsEnabled,
    touchButtonBottomPx:
      typeof rawBottom === 'number' && Number.isFinite(rawBottom)
        ? Math.round(clampLayoutNum(rawBottom, 8, 96))
        : 20,
    touchButtonSidePx:
      typeof rawSide === 'number' && Number.isFinite(rawSide)
        ? Math.round(clampLayoutNum(rawSide, 12, 96))
        : 24,
  };
}

export const LESSON4_ADAPTATION_BG_REASONS = [
  {
    id: 'cover-centered',
    label: 'Выбрал(а) «Заполнить экран» — погружает целиком, а заголовок, кнопку и описание я проверил(а) ближе к центру',
  },
  {
    id: 'full-art',
    label: 'Выбрал(а) «Показать весь фон» — мне важно, чтобы вся картинка по краям сохранилась на планшете и телефоне',
  },
  {
    id: 'per-device',
    label: 'Настроил(а) по-разному: для каждого экрана выбрал(а) самый аккуратный способ',
  },
] as const;

export const LESSON4_TOUCH_CHOICE_REASONS = [
  {
    id: 'left-move-comfort',
    label: 'Оставил(а) движение слева и прыжок справа — привычнее для больших пальцев',
  },
  {
    id: 'right-move-comfort',
    label: 'Перенёс(ла) движение вправо — так мне удобнее управлять героем',
  },
  {
    id: 'large-adjusted',
    label: 'Сделал(а) кнопки крупнее или подвинул(а) от края, чтобы точно попадать и не закрывать героя',
  },
] as const;

export const LESSON4_TOUCH_SCALE_OPTIONS = [
  { id: 'normal' as const, label: 'Обычный размер', cssScale: 1, desc: 'Удобно на большинстве телефонов, меньше закрывает сцену' },
  { id: 'large' as const, label: 'Крупные кнопки', cssScale: 1.18, desc: 'Легче попадать пальцами, но занимают чуть больше места' },
] as const;

export const LESSON4_TOUCH_OPACITY_OPTIONS = [
  { id: 'light' as const, label: 'Лёгкие', cssOpacity: 0.62, desc: 'Меньше закрывают фон' },
  { id: 'medium' as const, label: 'Средние', cssOpacity: 0.85, desc: 'И видно, и удобно' },
  { id: 'solid' as const, label: 'Чёткие', cssOpacity: 1, desc: 'Максимально яркие' },
] as const;

export function getRunnerDisplayConfig(project: Project): NormalizedRunnerDisplayConfig {
  return normalizeRunnerDisplayConfig(project.runnerGame?.display);
}

export const LESSON4_GRAYBOX_ROLE_LEGEND = [
  { id: 'hero', label: 'Герой', color: '#14B8A6', border: '#0F766E', desc: 'Бирюзовый блок (ты им управляешь)' },
  { id: 'ground', label: 'Земля и платформы', color: '#78716C', border: '#57534E', desc: 'Серые твёрдые блоки' },
  { id: 'enemy', label: 'Враги и опасности', color: '#EF4444', border: '#B91C1C', desc: 'Красные / оранжевые блоки' },
  { id: 'collectible', label: 'Монетки и бонусы', color: '#FACC15', border: '#CA8A04', desc: 'Жёлтые ромбики / кружки' },
  { id: 'portal', label: 'Финиш / портал', color: '#8B5CF6', border: '#6D28D9', desc: 'Фиолетовый блок выхода' },
  { id: 'attack', label: 'Удар / снаряд', color: '#0EA5E9', border: '#0369A1', desc: 'Голубая фигура атаки' },
] as const;

export const LESSON4_GRAYBOX_OBSERVATIONS = [
  { id: 'harder-to-read', label: 'Без картинок сложнее сразу понять, что опасно, а что полезно' },
  { id: 'less-emotion', label: 'Без музыки и звуков игра кажется тихой и не передаёт настроение' },
  { id: 'mechanics-work', label: 'Прыжки, платформы и цели работают даже на простых блоках' },
  { id: 'no-hit-feel', label: 'Без эффектов и звуков удара хуже чувствуется попадание' },
  { id: 'proud-of-design', label: 'Стало видно, как много работы я вложил(а) в стиль, героя и мир!' },
] as const;

export const LESSON4_GRAYBOX_TAKEAWAYS = [
  {
    id: 'atmosphere',
    title: 'Настроение и живой мир',
    desc: 'Фон, герой, музыка и история превращают сухие блоки в настоящее приключение.',
  },
  {
    id: 'clarity',
    title: 'Понятность для игрока',
    desc: 'Дизайн подсказывает без слов, где опасность, что собирать и куда бежать.',
  },
  {
    id: 'feedback',
    title: 'Отклик и эмоции',
    desc: 'Звуки удара, урона, монеток и эффекты дают почувствовать каждое действие.',
  },
  {
    id: 'all',
    title: 'Всё вместе!',
    desc: 'Механика — это скелет игры, а мой дизайн и звук делают её любимой игрой.',
  },
] as const;

export const LESSON4_GRAYBOX_FAVORITE_PARTS = [
  { id: 'hero', label: 'Мой герой и его анимации' },
  { id: 'world', label: 'Мир, фон и краски' },
  { id: 'objects', label: 'Платформы, враги и предметы' },
  { id: 'start-screen', label: 'Стартовая заставка и кнопка' },
  { id: 'ui-hud', label: 'Интерфейс (сердечки, очки, меню)' },
  { id: 'sound-fx', label: 'Музыка, голос и звуки ударов' },
] as const;

export const LESSON4_ADAPTATION_CHECKLIST = [
  { id: 'bg-no-gaps', label: 'Фон и заставка выглядят аккуратно, без дублирования и обрезанных краёв' },
  { id: 'hero-not-stretched', label: 'На телефоне и планшете герой и платформы не растянуты' },
  { id: 'start-screen-ok', label: 'Стартовая заставка аккуратно смотрится и на ПК, и на телефоне' },
  { id: 'touch-side-tested', label: 'Кнопки управления включены, удобны и не закрывают героя' },
] as const;

export const LESSON4_TOUCH_PLACEMENT_QUESTION = {
  question: 'Почему сенсорные кнопки не ставят сверху или посередине экрана?',
  options: [
    {
      id: 'thumbs-and-view',
      label: 'Чтобы большие пальцы удобно доставали, а центр экрана с героем оставался открытым',
      correct: true,
      feedback: 'Точно! Большие пальцы сами ложатся в нижние углы, а сверху находятся сердечки и счёт. В центре всегда должно быть видно героя и препятствия!',
    },
    {
      id: 'only-style',
      label: 'Просто потому что круглые кнопки красивее смотрятся в углах',
      correct: false,
      feedback: 'Дело не только в красоте — главное, чтобы до кнопок было удобно доставать пальцами и они не закрывали игру.',
    },
    {
      id: 'center-better',
      label: 'На самом деле удобнее поставить их прямо на героя в центре',
      correct: false,
      feedback: 'Если кнопки будут посередине, рука закроет героя и врагов — игрок не успеет вовремя прыгнуть!',
    },
  ],
} as const;

export function getLesson4State(project: Project): Lesson4ProgressState {
  return project.missions?.[LESSON4_MISSION_ID]?.lesson4 ?? {};
}

export function withLesson4State(
  project: Project,
  patch:
    | Partial<Lesson4ProgressState>
    | ((prev: Lesson4ProgressState) => Partial<Lesson4ProgressState>),
): Project {
  const prevMission = project.missions?.[LESSON4_MISSION_ID] ?? {
    missionId: LESSON4_MISSION_ID,
    status: 'in_progress' as const,
    steps: {},
  };
  const prevL4 = prevMission.lesson4 ?? {};
  const delta = typeof patch === 'function' ? patch(prevL4) : patch;
  const nextL4: Lesson4ProgressState = { ...prevL4, ...delta };
  return {
    ...project,
    missions: {
      ...project.missions,
      [LESSON4_MISSION_ID]: {
        ...prevMission,
        status: prevMission.status === 'locked' ? 'in_progress' : prevMission.status,
        lesson4: nextL4,
      },
    },
  };
}

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeLevelMapVersion(level?: RunnerLevelConfig): string {
  if (!level) return 'none';
  const sortedCells = (level.tilemap?.cells || [])
    .map((c) => `${c.col},${c.row},${c.kind},${c.ref},${c.category}`)
    .sort();
  const sortedDecor = (level.tilemap?.decorCells || [])
    .map((c) => `${c.col},${c.row},${c.ref}`)
    .sort();
  const payload = JSON.stringify({
    id: level.id,
    gameplayMode: level.gameplayMode || 'platformer',
    cols: level.tilemap?.cols || 0,
    rows: level.tilemap?.rows || 0,
    spawn: level.tilemap?.spawn || null,
    portal: level.tilemap?.portal || null,
    moveSpeedPxSec: level.tilemap?.moveSpeedPxSec ?? null,
    jumpVelocityPxSec: level.tilemap?.jumpVelocityPxSec ?? null,
    difficultyPreset: level.tilemap?.difficultyPreset ?? null,
    disableJump: level.tilemap?.disableJump ?? false,
    primaryGoal: level.primaryGoal || null,
    bonusGoals: level.bonusGoals || [],
    speedPreset: level.speedPreset,
    jumpPreset: level.jumpPreset,
    density: level.density,
    pattern: level.pattern,
    durationSeconds: level.durationSeconds,
    targetScore: level.targetScore,
    cells: sortedCells,
    decorCells: sortedDecor,
    collectibleRefs: level.collectibleRefs || [],
    obstacleRefs: level.obstacleRefs || [],
    enemyRefs: level.enemyRefs || [],
  });
  return `mv-${fnv1aHash(payload)}`;
}

export function computeCampaignMapSignature(levels?: RunnerLevelConfig[]): string {
  const list = levels || [];
  const parts = list.slice(0, 3).map((lvl, idx) => `${idx}:${computeLevelMapVersion(lvl)}`);
  return `cmp-${fnv1aHash(parts.join('|'))}`;
}

export function updateLevelTestRecord(
  prev: Lesson4LevelTestRecord | undefined,
  outcome: 'passed' | 'failed' | 'exited',
  mapVersion?: string,
): Lesson4LevelTestRecord {
  const now = new Date().toISOString();
  const attempts = (prev?.attempts ?? 0) + 1;
  if (outcome === 'passed') {
    return {
      passed: true,
      attempts,
      failedAttempts: prev?.failedAttempts ?? 0,
      lastPassedAt: now,
      lastPlayedAt: now,
      lastOutcome: 'passed',
      editedSincePass: false,
      ...(mapVersion ? { testedMapVersion: mapVersion } : {}),
    };
  }
  return {
    passed: Boolean(prev?.passed || prev?.manualPassed),
    ...(prev?.manualPassed !== undefined ? { manualPassed: prev.manualPassed } : {}),
    ...(prev?.manualPassedAt ? { manualPassedAt: prev.manualPassedAt } : {}),
    attempts,
    failedAttempts: (prev?.failedAttempts ?? 0) + (outcome === 'failed' ? 1 : 0),
    ...(prev?.lastPassedAt ? { lastPassedAt: prev.lastPassedAt } : {}),
    lastPlayedAt: now,
    lastOutcome: outcome,
    ...(prev?.editedSincePass ? { editedSincePass: true } : {}),
    ...(prev?.testedMapVersion ? { testedMapVersion: prev.testedMapVersion } : {}),
  };
}

export function setLevelManualPassed(
  prev: Lesson4LevelTestRecord | undefined,
  checked: boolean,
): Lesson4LevelTestRecord {
  const now = new Date().toISOString();
  return {
    ...(prev ?? { passed: false, attempts: 0, failedAttempts: 0 }),
    manualPassed: checked,
    manualPassedAt: checked ? now : prev?.manualPassedAt,
    passed: checked ? true : Boolean(prev?.lastOutcome === 'passed'),
    ...(checked ? { lastPassedAt: prev?.lastPassedAt || now } : {}),
  };
}

export function isLevelMarkedPassed(record?: Lesson4LevelTestRecord): boolean {
  return Boolean(record?.manualPassed || record?.passed);
}

export function isLevelEnginePassedForMap(
  level: RunnerLevelConfig | undefined,
  record: Lesson4LevelTestRecord | undefined,
): boolean {
  if (!level || !record) return false;
  if (!record.passed || record.editedSincePass) return false;
  if (!record.testedMapVersion && record.lastOutcome !== 'passed') return false;
  if (record.testedMapVersion) {
    return record.testedMapVersion === computeLevelMapVersion(level);
  }
  return true;
}

export function isLevelTestStale(
  level: RunnerLevelConfig | undefined,
  record: Lesson4LevelTestRecord | undefined,
): boolean {
  if (!level || !record) return false;
  if (!record.passed && record.lastOutcome !== 'passed') return false;
  if (record.editedSincePass) return true;
  if (record.testedMapVersion && record.testedMapVersion !== computeLevelMapVersion(level)) {
    return true;
  }
  return false;
}

export function isFullAdventureVerifiedForCampaign(
  l4: Lesson4ProgressState,
  levels: RunnerLevelConfig[],
): boolean {
  if (!l4.fullRunTested || !l4.fullRunCompletedAt) return false;
  const sig = computeCampaignMapSignature(levels);
  if (l4.fullRunMapSignature && l4.fullRunMapSignature !== sig) return false;
  const reached = new Set(l4.fullRunReachedPhases || []);
  return reached.has('menu') && reached.has('level1') && reached.has('level2') && reached.has('victory');
}

export const LESSON4_POSTER_COMPOSITIONS = [
  { id: 'hero-center', label: 'Герой в центре на фоне мира', prompt: 'hero positioned boldly in the center foreground with the expansive game world behind' },
  { id: 'action-jump', label: 'Динамичный прыжок вперёд', prompt: 'dynamic diagonal action composition with the hero leaping across platforms toward the viewer' },
  { id: 'boss-vs', label: 'Герой против босса / врага', prompt: 'dramatic split composition showing the hero facing a looming boss silhouette across the arena' },
  { id: 'panorama-horizon', label: 'Широкий мир и далёкий портал', prompt: 'epic wide cinematic composition with the hero looking toward a glowing finish portal on the horizon' },
] as const;

export const LESSON4_POSTER_POSES = [
  { id: 'confident-smile', label: 'Уверенная улыбка', prompt: 'confident heroic stance, bright friendly smile, ready for adventure' },
  { id: 'mid-jump', label: 'Прыжок в воздухе', prompt: 'energetic mid-air jump pose with scarf or cape flowing in the wind' },
  { id: 'magic-attack', label: 'Атака / вспышка силы', prompt: 'dynamic attack pose releasing a glowing energy spark' },
  { id: 'victory-wave', label: 'Радостная победа', prompt: 'joyful victory pose raising one hand high with sparkling stars around' },
] as const;

export const LESSON4_POSTER_STYLES = [
  { id: 'cartoon-3d', label: 'Яркий 3D-мультфильм', prompt: 'vibrant stylized 3D animated movie poster art, soft rim lighting, rich textures' },
  { id: 'hand-drawn-2d', label: 'Красивая 2D-иллюстрация', prompt: 'hand-drawn colorful 2D adventure game key art, crisp clean linework, warm gradients' },
  { id: 'pixel-art', label: 'Сочный пиксель-арт', prompt: 'high-craft detailed retro pixel-art poster, glowing highlights, crisp pixel shading' },
  { id: 'storybook-magic', label: 'Сказочная книга', prompt: 'whimsical storybook gouache illustration, magical glowing atmosphere, layered depth' },
] as const;

export const LESSON4_POSTER_TITLE_STYLES = [
  { id: '3d-gold', label: 'Объёмный 3D золотой', prompt: 'bold chunky 3D extruded golden game logo lettering with subtle sparkle and dark outline' },
  { id: 'neon-arcade', label: 'Яркий аркадный', prompt: 'playful glowing cyan-and-coral arcade game title lettering with crisp shadow' },
  { id: 'hand-crafted', label: 'Сказочный резной', prompt: 'ornate whimsical carved adventure game logo lettering integrated cleanly at the top' },
  { id: 'minimal-clean', label: 'Чистый современный', prompt: 'clean high-contrast modern rounded game title typography placed in clear sky space' },
] as const;

export interface BuildPosterPromptInput {
  gameTitle: string;
  slogan: string;
  heroName: string;
  worldName: string;
  compositionId: string;
  poseId: string;
  styleId: string;
  titleStyleId: string;
  worldDetails?: string;
  customPromptNote?: string;
}

export function buildPosterPrompt(input: BuildPosterPromptInput): string {
  const comp = LESSON4_POSTER_COMPOSITIONS.find((c) => c.id === input.compositionId) ?? LESSON4_POSTER_COMPOSITIONS[0];
  const pose = LESSON4_POSTER_POSES.find((p) => p.id === input.poseId) ?? LESSON4_POSTER_POSES[0];
  const style = LESSON4_POSTER_STYLES.find((s) => s.id === input.styleId) ?? LESSON4_POSTER_STYLES[0];
  const tStyle = LESSON4_POSTER_TITLE_STYLES.find((t) => t.id === input.titleStyleId) ?? LESSON4_POSTER_TITLE_STYLES[0];
  const title = input.gameTitle.trim() || 'Моя игра';
  const hero = input.heroName.trim() || 'главный герой';
  const world = input.worldName.trim() || 'красочный игровой мир';
  const details = input.worldDetails?.trim();
  const custom = input.customPromptNote?.trim();
  const slogan = input.slogan.trim();

  const lines = [
    `Создай яркую вертикально-универсальную или квадратную афишу (постер 4:3) для детской видеоигры «${title}».`,
    `Стиль: ${style.label} (${style.prompt}).`,
    `Композиция: ${comp.label} (${comp.prompt}).`,
    `Главный герой: ${hero} — поза и эмоция: ${pose.label} (${pose.prompt}).`,
    `Мир и фон: ${world}${details ? `, детали: ${details}` : ''}.`,
    `Заголовок игры на постере: «${title}» — оформление: ${tStyle.label} (${tStyle.prompt}).`,
  ];
  if (slogan) {
    lines.push(`Короткий слоган внизу: «${slogan}» (мелким чистым шрифтом).`);
  }
  if (custom) {
    lines.push(`Моя особая идея: ${custom}.`);
  }
  lines.push('Чистая дружелюбная композиция, насыщенные цвета, без водяных знаков, без лишнего мелкого текста и без обрезки героя.');
  return lines.join('\n');
}

export const LESSON4_DESIGNER_MINI_Q1 = {
  question: 'Кто в команде придумывает правила игры, цели, уровни и проверяет, чтобы играть было весело?',
  options: [
    { id: 'designer', label: 'Геймдизайнер', correct: true, hint: 'Точно! Именно геймдизайнер соединяет идею, правила, уровни и впечатления игрока.' },
    { id: 'printer', label: 'Только принтер для бумаги', correct: false, hint: 'Принтер печатает картинки, а правила и уровни придумывает геймдизайнер.' },
    { id: 'wifi', label: 'Роутер Wi-Fi', correct: false, hint: 'Роутер передаёт интернет — а игру проектирует человек-геймдизайнер!' },
  ],
} as const;

export const LESSON4_DESIGNER_MINI_Q2 = {
  question: 'Что важнее всего сделать после того, как ты собрал уровни и добавил звук?',
  options: [
    { id: 'playtest', label: 'Проверить игру самому и дать сыграть другу', correct: true, hint: 'Отлично! Тестирование помогает найти ошибки и сделать игру удобной для игроков.' },
    { id: 'hide', label: 'Никому не показывать и не запускать', correct: false, hint: 'Без теста можно пропустить сложный прыжок или ошибку!' },
    { id: 'delete', label: 'Удалить первый уровень', correct: false, hint: 'Уровни удалять не нужно — лучше проверить их и улучшить.' },
  ],
} as const;

export interface Lesson4DesignerWrittenFieldDef {
  key: keyof Pick<
    Lesson4DesignerAnswers,
    | 'designerRoleAnswer'
    | 'skillsDevelopedAnswer'
    | 'bestMomentAnswer'
    | 'bugFixedAnswer'
    | 'futureImproveAnswer'
  >;
  title: string;
  placeholder: string;
  hint: string;
  minChars: number;
}

export const LESSON4_DESIGNER_WRITTEN_FIELDS: Lesson4DesignerWrittenFieldDef[] = [
  {
    key: 'designerRoleAnswer',
    title: '1. Кто такой геймдизайнер и за что ты отвечал(а) в своей игре?',
    placeholder: 'Например: Геймдизайнер придумывает мир и правила. Я сам(а) придумал(а) героя, цели и уровни...',
    hint: 'Расскажи своими словами о своей роли создателя.',
    minChars: 12,
  },
  {
    key: 'skillsDevelopedAnswer',
    title: '2. Какие навыки ты прокачал(а) за эти 4 урока?',
    placeholder: 'Например: Научился(лась) делать анимации, строить уровни, настраивать звук и проверять игру...',
    hint: 'Вспомни хотя бы 2 вещи, которые теперь умеешь.',
    minChars: 10,
  },
  {
    key: 'bestMomentAnswer',
    title: '3. Какой момент в твоей игре получился самым классным и почему?',
    placeholder: 'Например: Прыжки по облакам и бой с боссом, потому что там крутая музыка и надо думать...',
    hint: 'Чем ты больше всего гордишься?',
    minChars: 10,
  },
  {
    key: 'bugFixedAnswer',
    title: '4. Какую ошибку или сложность ты заметил(а) и как её исправил(а)?',
    placeholder: 'Например: На Уровне 2 герой не долетал до платформы — я сдвинул её ближе...',
    hint: 'Если ошибок не было, напиши, какое место ты сделал(а) удобнее.',
    minChars: 10,
  },
  {
    key: 'futureImproveAnswer',
    title: '5. Что бы ты добавил(а) или улучшил(а), если бы делал(а) вторую часть?',
    placeholder: 'Например: Новый ледяной уровень, двойной прыжок и секретную комнату...',
    hint: 'Помечтай о развитии своей игры!',
    minChars: 8,
  },
];

export interface Lesson4DesignerSummary {
  miniQ1Correct: boolean;
  miniQ2Correct: boolean;
  writtenCompleted: number;
  writtenTotal: number;
  difficultyRated: boolean;
  allComplete: boolean;
}

export function evaluateLesson4DesignerAnswers(l4: Lesson4ProgressState): Lesson4DesignerSummary {
  const ans = l4.designerAnswers;
  const miniQ1Correct = ans?.miniQ1Choice === 'designer';
  const miniQ2Correct = ans?.miniQ2Choice === 'playtest';
  const writtenCompleted = LESSON4_DESIGNER_WRITTEN_FIELDS.filter(
    (f) => ((ans?.[f.key] || '').trim().length >= f.minChars),
  ).length;
  const writtenTotal = LESSON4_DESIGNER_WRITTEN_FIELDS.length;
  const difficultyRated = Boolean(ans?.selfDifficultyRating && ans.selfDifficultyRating >= 1);
  return {
    miniQ1Correct,
    miniQ2Correct,
    writtenCompleted,
    writtenTotal,
    difficultyRated,
    allComplete: miniQ1Correct && miniQ2Correct && writtenCompleted === writtenTotal,
  };
}

export const LESSON4_PEER_EMOJI_OPTIONS: Array<{
  id: Lesson4PeerEmojiRating;
  emoji: string;
  label: string;
}> = [
  { id: 'love', emoji: '🤩', label: 'Восторг!' },
  { id: 'happy', emoji: '😄', label: 'Очень весело' },
  { id: 'neutral', emoji: '🙂', label: 'Нормально' },
  { id: 'hard', emoji: '😅', label: 'Сложновато' },
  { id: 'buggy', emoji: '🛠️', label: 'Нужно поправить' },
];

export function evaluateLesson4PeerPlaytests(l4: Lesson4ProgressState): {
  totalEntries: number;
  validEntries: number;
  hasAtLeastOne: boolean;
} {
  const list = l4.peerPlaytests ?? [];
  const validEntries = list.filter(
    (e) =>
      e.testerFullName.trim().length >= 2 &&
      Boolean(e.emojiRating) &&
      Boolean((e.level1Comment || '').trim() || (e.level2Comment || '').trim() || (e.level3Comment || '').trim()),
  ).length;
  return {
    totalEntries: list.length,
    validEntries,
    hasAtLeastOne: validEntries >= 1,
  };
}

export interface Lesson4KnowledgeSummary {
  total: number;
  completed: number;
  firstTry: number;
  neededHelp: number;
  allSolved: boolean;
  masteredTopics: string[];
  reviewTopics: string[];
}

export function evaluateLesson4KnowledgeSummary(
  l4: Lesson4ProgressState,
): Lesson4KnowledgeSummary {
  const results = l4.knowledgeChallenges ?? {};
  let completed = 0;
  let firstTry = 0;
  let neededHelp = 0;
  const masteredTopics: string[] = [];
  const reviewTopics: string[] = [];

  for (const id of LESSON4_CHALLENGE_IDS) {
    const rec = results[id];
    if (rec?.solved) {
      completed += 1;
      masteredTopics.push(LESSON4_CHALLENGE_TOPICS[id]);
      if (rec.neededHelp || rec.attempts > 1) {
        neededHelp += 1;
        reviewTopics.push(LESSON4_CHALLENGE_TOPICS[id]);
      } else {
        firstTry += 1;
      }
    }
  }

  return {
    total: LESSON4_CHALLENGE_IDS.length,
    completed,
    firstTry,
    neededHelp,
    allSolved: completed === LESSON4_CHALLENGE_IDS.length,
    masteredTopics,
    reviewTopics,
  };
}

export interface Lesson4PreReleaseCheckItem {
  id: string;
  label: string;
  status: 'ok' | 'error' | 'info';
  required: boolean;
  detail: string;
  fixStepId?: string;
}

export interface Lesson4PreReleaseReport {
  items: Lesson4PreReleaseCheckItem[];
  blockingErrors: Lesson4PreReleaseCheckItem[];
  allRequiredOk: boolean;
}

function collectProjectBlobRefs(project: Project): string[] {
  const refs = new Set<string>();
  const add = (val?: string | null) => {
    if (typeof val === 'string' && val.startsWith('blob:') && val.length > 5) {
      refs.add(val.slice(5));
    }
  };
  const rg = project.runnerGame;
  add(rg.startScreen?.backgroundRef);
  add(rg.startScreen?.startScreenArtworkRef);
  add(rg.introStory?.backgroundAssetId);
  if (rg.introStory?.enabled && rg.introStory?.voiceEnabled) {
    add(rg.introStory.audioAssetId);
  }
  const poses = rg.character?.poses;
  if (poses) {
    Object.values(poses).forEach((r) => add(r));
  }
  add(rg.character?.gameplay?.projectileSpriteRef);
  add(rg.audio?.menuMusicId);
  add(rg.audio?.gameplayMusicId);
  if (rg.audio?.sfxPresets) {
    Object.values(rg.audio.sfxPresets).forEach((r) => add(r));
  }
  for (const lvl of rg.levels || []) {
    add(lvl.backgroundRef);
    lvl.obstacleRefs?.forEach((r) => add(r));
    lvl.collectibleRefs?.forEach((r) => add(r));
    lvl.enemyRefs?.forEach((r) => add(r));
    lvl.tilemap?.cells?.forEach((c) => add(c.ref));
    lvl.tilemap?.decorCells?.forEach((c) => add(c.ref));
  }
  return Array.from(refs);
}

export function runLesson4PreReleaseCheck(
  project: Project,
  existingBlobIds?: Set<string>,
): Lesson4PreReleaseReport {
  const l4 = getLesson4State(project);
  const rg = project.runnerGame;
  const levels = rg.levels || [];
  const items: Lesson4PreReleaseCheckItem[] = [];

  const title = getProjectDisplayTitle(project);
  const hasMenu = Boolean(title && title !== 'Новая игра' && rg.startScreen);
  items.push({
    id: 'menu',
    label: 'Главное меню',
    status: rg.startScreen ? 'ok' : 'error',
    required: true,
    detail: hasMenu ? `Экран «${title}» готов к запуску.` : 'Стартовый экран настроен со стандартным заголовком.',
  });

  const intro = rg.introStory;
  const introEnabled = Boolean(intro?.enabled);
  const introHasText = Boolean(intro?.text?.trim());
  items.push({
    id: 'intro-story',
    label: 'Вступительная история',
    status: introEnabled && !introHasText ? 'info' : 'ok',
    required: false,
    detail: introEnabled
      ? introHasText
        ? intro?.audioAssetId && intro?.voiceEnabled
          ? 'Включена, есть текст и голосовая озвучка.'
          : 'Включена, есть текст (озвучка не обязательна).'
        : 'Включена, но текст пустой — можно добавить или отключить в разделе звука.'
      : 'Отключена — игра сразу перейдёт к Уровню 1.',
    fixStepId: 'm4-s2-sound',
  });

  const hasHero = Boolean(rg.character?.presetId || rg.character?.poses?.idle || rg.character?.poses?.runA);
  items.push({
    id: 'hero',
    label: 'Герой и управление',
    status: hasHero ? 'ok' : 'error',
    required: true,
    detail: hasHero
      ? `Герой «${rg.character?.name || 'Герой'}» готов, управление подключено.`
      : 'Не выбран главный герой игры.',
  });

  const lvl1 = levels[0];
  items.push({
    id: 'level-1',
    label: 'Уровень 1',
    status: lvl1 ? 'ok' : 'error',
    required: true,
    detail: lvl1 ? `«${lvl1.name || 'Уровень 1'}» присутствует в проекте.` : 'Уровень 1 отсутствует.',
    fixStepId: 'm4-s4-playtest',
  });

  const l1Passed =
    isLevelEnginePassedForMap(lvl1, l4.level1Test) ||
    (!l4.level1Test?.testedMapVersion && isLevelMarkedPassed(l4.level1Test));
  items.push({
    id: 'level-1-pass',
    label: 'Уровень 1 пройден до финиша',
    status: l1Passed ? 'ok' : 'error',
    required: true,
    detail: l1Passed
      ? 'Подтверждено реальное прохождение Уровня 1 до финиша.'
      : isLevelTestStale(lvl1, l4.level1Test)
        ? 'Уровень 1 изменился после проверки — пройди его снова на шаге 5.'
        : 'Запусти и пройди Уровень 1 на шаге 5.',
    fixStepId: 'm4-s4-playtest',
  });

  const lvl2 = levels[1];
  items.push({
    id: 'level-2',
    label: 'Уровень 2',
    status: lvl2 ? 'ok' : 'error',
    required: true,
    detail: lvl2 ? `«${lvl2.name || 'Уровень 2'}» присутствует в проекте.` : 'Уровень 2 отсутствует.',
    fixStepId: 'm4-s4-playtest',
  });

  const l2Passed =
    isLevelEnginePassedForMap(lvl2, l4.level2Test) ||
    (!l4.level2Test?.testedMapVersion && isLevelMarkedPassed(l4.level2Test));
  items.push({
    id: 'level-2-pass',
    label: 'Уровень 2 пройден до финиша',
    status: l2Passed ? 'ok' : 'error',
    required: true,
    detail: l2Passed
      ? 'Подтверждено реальное прохождение Уровня 2 до финиша.'
      : isLevelTestStale(lvl2, l4.level2Test)
        ? 'Уровень 2 изменился после проверки — пройди его снова на шаге 5.'
        : 'Запусти и пройди Уровень 2 на шаге 5.',
    fixStepId: 'm4-s4-playtest',
  });

  const lvl3 = levels[2];
  const l3Passed = isLevelMarkedPassed(l4.level3Test);
  items.push({
    id: 'level-3',
    label: 'Уровень 3 с боссом (бонус +5 киберонов)',
    status: lvl3 ? (l3Passed ? 'ok' : 'info') : 'info',
    required: false,
    detail: lvl3
      ? l3Passed
        ? `«${lvl3.name || 'Уровень 3'}» создан и пройден — доступен бонус +5 киберонов!`
        : `«${lvl3.name || 'Уровень 3'}» создан. Отметь его пройденным, чтобы получить +5 киберонов.`
      : 'Не создан — это дополнительный шаг, на выпуск не влияет.',
    fixStepId: 'm4-s3-boss-level',
  });

  const hasPoster = Boolean(rg.poster?.savedAssetId || l4.posterCompletedAt);
  items.push({
    id: 'poster',
    label: 'Афиша игры',
    status: hasPoster ? 'ok' : 'error',
    required: true,
    detail: hasPoster
      ? 'Афиша загружена и готова для карточки галереи.'
      : 'Загрузи PNG-афишу игры на шаге «Афиша игры».',
    fixStepId: 'm4-s5-poster',
  });

  const designer = evaluateLesson4DesignerAnswers(l4);
  items.push({
    id: 'designer-questions',
    label: 'Вопросы геймдизайнера',
    status: designer.allComplete ? 'ok' : 'error',
    required: true,
    detail: designer.allComplete
      ? `Все мини-вопросы и ${designer.writtenTotal} письменных ответа готовы.`
      : `Заполнено ответов: ${designer.writtenCompleted}/${designer.writtenTotal}.`,
    fixStepId: 'm4-s6-designer-questions',
  });

  const peers = evaluateLesson4PeerPlaytests(l4);
  items.push({
    id: 'peer-playtest',
    label: 'Тест друга',
    status: peers.hasAtLeastOne ? 'ok' : 'info',
    required: false,
    detail: peers.hasAtLeastOne
      ? `Оставлено отзывов от друзей: ${peers.validEntries}.`
      : 'Рекомендуем пригласить друга на шаге «Тест друга».',
    fixStepId: 'm4-s7-peer-playtest',
  });

  const audioEnabled = rg.audio?.enabled !== false;
  const hasVoice = Boolean(intro?.voiceEnabled && intro?.audioAssetId);
  items.push({
    id: 'audio',
    label: 'Музыка, звуки и озвучка',
    status: 'ok',
    required: false,
    detail: audioEnabled
      ? `Музыка подключена (${rg.audio?.menuMusicId === rg.audio?.gameplayMusicId ? '1 трек на всю игру' : '2 трека'}), озвучка: ${hasVoice ? 'есть' : 'нет (доп.)'}.`
      : 'Звук отключён в настройках (это допустимо).',
    fixStepId: 'm4-s2-sound',
  });

  if (existingBlobIds) {
    const referenced = collectProjectBlobRefs(project);
    const missing = referenced.filter((id) => !existingBlobIds.has(id));
    items.push({
      id: 'assets-blobs',
      label: 'Сохранённые файлы и материалы',
      status: missing.length === 0 ? 'ok' : 'error',
      required: true,
      detail:
        missing.length === 0
          ? referenced.length > 0
            ? `Все ${referenced.length} пользовательских файлов найдены в хранилище.`
            : 'Используются встроенные материалы студии — все доступны.'
          : `Не найдено файлов: ${missing.length}. Замени их в редакторе или в разделе звука.`,
      fixStepId: 'm4-s2-sound',
    });
  } else {
    items.push({
      id: 'assets-blobs',
      label: 'Подключённые материалы',
      status: 'ok',
      required: false,
      detail: 'Нажми «Проверить файлы», чтобы выполнить полную сверку хранилища.',
    });
  }

  const hasTransitions = levels.length >= 2 && Boolean(lvl1 && lvl2);
  items.push({
    id: 'transitions',
    label: 'Переходы между экранами и уровнями',
    status: hasTransitions ? 'ok' : 'error',
    required: true,
    detail: hasTransitions
      ? `Цепочка: Меню${introEnabled ? ' → История' : ''} → Ур. 1 → Ур. 2${lvl3 ? ' → Ур. 3' : ''} → Победа.`
      : 'Нужны минимум Уровень 1 и Уровень 2 для последовательного прохождения.',
    fixStepId: 'm4-s4-playtest',
  });

  const blockingErrors = items.filter((i) => i.required && i.status === 'error');
  return {
    items,
    blockingErrors,
    allRequiredOk: blockingErrors.length === 0,
  };
}

export async function loadProjectBlobIdSet(projectId: string): Promise<Set<string>> {
  const blobs = await getAllProjectBlobs(projectId);
  return new Set(blobs.map((b) => b.assetId));
}

export interface Lesson4RewardEligibility {
  level1Passed: boolean;
  level2Passed: boolean;
  level3BonusEligible: boolean;
  level3BonusClaimed: boolean;
  posterDone: boolean;
  designerQuestionsDone: boolean;
  knowledgeDone: boolean;
  releaseReady: boolean;
  exportReady: boolean;
  eligible: boolean;
  alreadyClaimed: boolean;
  missing: string[];
}

export function isLevel3BonusEligible(project: Project): boolean {
  const l4 = getLesson4State(project);
  return (project.runnerGame.levels || []).length >= 3 && isLevelMarkedPassed(l4.level3Test);
}

export function awardLesson4Level3Bonus(project: Project): {
  project: Project;
  awardedNow: boolean;
} {
  if (!isLevel3BonusEligible(project)) {
    return { project, awardedNow: false };
  }
  const now = new Date().toISOString();
  const prevBalance = project.coins.balance;
  const nextCoins = awardCoinsIdempotent(
    project.coins,
    LESSON4_LEVEL3_BONUS_REWARD.amount,
    LESSON4_LEVEL3_BONUS_REWARD.reason,
    LESSON4_LEVEL3_BONUS_REWARD.id,
    LESSON4_MISSION_ID,
    'm4-s3-boss-level',
  );
  const awardedNow = nextCoins.balance > prevBalance;
  const prevMission = project.missions?.[LESSON4_MISSION_ID] ?? {
    missionId: LESSON4_MISSION_ID,
    status: 'in_progress' as const,
    steps: {},
  };
  const prevL4 = prevMission.lesson4 ?? {};
  return {
    awardedNow,
    project: {
      ...project,
      coins: nextCoins,
      missions: {
        ...project.missions,
        [LESSON4_MISSION_ID]: {
          ...prevMission,
          lesson4: {
            ...prevL4,
            level3BonusClaimedAt: prevL4.level3BonusClaimedAt || now,
          },
        },
      },
    },
  };
}

export function evaluateLesson4RewardEligibility(project: Project): Lesson4RewardEligibility {
  const l4 = getLesson4State(project);
  const levels = project.runnerGame.levels || [];
  const level1Passed =
    isLevelEnginePassedForMap(levels[0], l4.level1Test) ||
    (!l4.level1Test?.testedMapVersion && isLevelMarkedPassed(l4.level1Test));
  const level2Passed =
    isLevelEnginePassedForMap(levels[1], l4.level2Test) ||
    (!l4.level2Test?.testedMapVersion && isLevelMarkedPassed(l4.level2Test));
  const level3BonusEligible = isLevel3BonusEligible(project);
  const level3BonusClaimed = Boolean(
    l4.level3BonusClaimedAt ||
      project.coins.transactions.some((tx) => tx.idempotencyKey === LESSON4_LEVEL3_BONUS_REWARD.id),
  );
  const posterDone = Boolean(project.runnerGame.poster?.savedAssetId || l4.posterCompletedAt);
  const designerQuestionsDone = evaluateLesson4DesignerAnswers(l4).allComplete;
  const knowledgeDone = designerQuestionsDone || evaluateLesson4KnowledgeSummary(l4).allSolved;
  const precheck = runLesson4PreReleaseCheck(project);
  const releaseReady = precheck.allRequiredOk;
  const exportReady = Boolean(project.lastHtmlExportAt || l4.htmlPreviewChecked || l4.galleryExportedAt);
  const alreadyClaimed = Boolean(
    l4.rewardClaimedAt ||
      project.coins.transactions.some((tx) => tx.idempotencyKey === LESSON4_REWARD.id),
  );

  const missing: string[] = [];
  if (!level1Passed) missing.push('Пройти Уровень 1 до финиша (Шаг 5)');
  if (!level2Passed) missing.push('Пройти Уровень 2 до финиша (Шаг 5)');
  if (!posterDone) missing.push('Загрузить афишу игры (Шаг 6)');
  if (!designerQuestionsDone) missing.push('Заполнить ответы геймдизайнера (Шаг 7)');
  if (!exportReady) missing.push('Скачать финальную HTML-игру или пакет для галереи (Шаг 9)');
  else if (!releaseReady) missing.push('Устранить ошибки предрелизной проверки (Шаг 9)');

  return {
    level1Passed,
    level2Passed,
    level3BonusEligible,
    level3BonusClaimed,
    posterDone,
    designerQuestionsDone,
    knowledgeDone,
    releaseReady,
    exportReady,
    eligible: level1Passed && level2Passed && posterDone && designerQuestionsDone && releaseReady && exportReady,
    alreadyClaimed,
    missing,
  };
}

export function awardLesson4CompletionReward(project: Project): {
  project: Project;
  awardedNow: boolean;
  bonusAwardedNow: boolean;
} {
  const eligibility = evaluateLesson4RewardEligibility(project);
  if (!eligibility.eligible) {
    return { project, awardedNow: false, bonusAwardedNow: false };
  }

  const now = new Date().toISOString();
  const prevBalance = project.coins.balance;
  let nextCoins = awardCoinsIdempotent(
    project.coins,
    LESSON4_REWARD.amount,
    LESSON4_REWARD.reason,
    LESSON4_REWARD.id,
    LESSON4_MISSION_ID,
    'm4-s8-release',
  );
  const awardedNow = nextCoins.balance > prevBalance;

  let bonusAwardedNow = false;
  if (eligibility.level3BonusEligible) {
    const beforeBonus = nextCoins.balance;
    nextCoins = awardCoinsIdempotent(
      nextCoins,
      LESSON4_LEVEL3_BONUS_REWARD.amount,
      LESSON4_LEVEL3_BONUS_REWARD.reason,
      LESSON4_LEVEL3_BONUS_REWARD.id,
      LESSON4_MISSION_ID,
      'm4-s3-boss-level',
    );
    bonusAwardedNow = nextCoins.balance > beforeBonus;
  }

  const nextAchievements = unlockAchievementOnce(
    unlockAchievementOnce(project.achievements, 'tester', LESSON4_MISSION_ID),
    'release',
    LESSON4_MISSION_ID,
  );

  const hasCp06 = project.checkpoints.some((c) => c.checkpointId === 'CP06');
  const nextCheckpoints = hasCp06
    ? project.checkpoints
    : [
        ...project.checkpoints,
        {
          checkpointId: 'CP06',
          label: 'Финальный релиз игры (Урок 4)',
          missionId: LESSON4_MISSION_ID,
          createdAt: now,
        },
      ];

  const prevMission = project.missions?.[LESSON4_MISSION_ID] ?? {
    missionId: LESSON4_MISSION_ID,
    status: 'in_progress' as const,
    steps: {},
  };
  const prevL4 = prevMission.lesson4 ?? {};
  const prevStep = prevMission.steps?.['m4-s8-release'];

  const updated: Project = {
    ...project,
    coins: nextCoins,
    achievements: nextAchievements,
    checkpoints: nextCheckpoints,
    missions: {
      ...project.missions,
      [LESSON4_MISSION_ID]: {
        ...prevMission,
        status: 'completed',
        completedAt: prevMission.completedAt || now,
        lesson4: {
          ...prevL4,
          ...(eligibility.level3BonusEligible
            ? { level3BonusClaimedAt: prevL4.level3BonusClaimedAt || now }
            : {}),
          rewardClaimedAt: prevL4.rewardClaimedAt || now,
          completedAt: prevL4.completedAt || now,
        },
        steps: {
          ...prevMission.steps,
          'm4-s8-release': {
            stepId: 'm4-s8-release',
            status: prevStep?.status === 'approved' ? 'approved' : 'self_checked',
            completedChecklist: prevStep?.completedChecklist ?? [],
            interactionData: {
              ...(prevStep?.interactionData ?? {}),
              rewardClaimedAt: prevL4.rewardClaimedAt || now,
            },
            updatedAt: now,
          },
        },
      },
    },
  };

  return { project: updated, awardedNow, bonusAwardedNow };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateRu(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ru-RU');
  } catch {
    return iso;
  }
}

export function buildLesson4StudentReportText(project: Project): string {
  const l4 = getLesson4State(project);
  const designer = l4.designerAnswers;
  const peers = l4.peerPlaytests ?? [];
  const fb = l4.feedback;
  const student = `${project.studentFirstName || ''} ${project.studentLastName || ''}`.trim() || 'Ученик';
  const gameTitle = getProjectDisplayTitle(project);
  const levels = project.runnerGame.levels || [];
  const hasL3 = levels.length >= 3;
  const hasPoster = Boolean(project.runnerGame.poster?.savedAssetId || l4.posterCompletedAt);
  const l1Ok =
    isLevelEnginePassedForMap(levels[0], l4.level1Test) ||
    (!l4.level1Test?.testedMapVersion && isLevelMarkedPassed(l4.level1Test));
  const l2Ok =
    isLevelEnginePassedForMap(levels[1], l4.level2Test) ||
    (!l4.level2Test?.testedMapVersion && isLevelMarkedPassed(l4.level2Test));
  const l3Ok = isLevelMarkedPassed(l4.level3Test);

  const lines: string[] = [
    'RENDERIA GAME STUDIO — Итоговый отчёт ученика (Урок 4)',
    '======================================================',
    `Ученик: ${student} (бейдж ${project.badgeId || '—'})`,
    `Название игры: ${gameTitle}`,
    `Дата формирования: ${formatDateRu(new Date().toISOString())}`,
    `Статус Урока 4: ${l4.completedAt ? `Завершён (${formatDateRu(l4.completedAt)})` : 'В процессе'}`,
    `Баланс киберонов (ReCoins): ${project.coins.balance}`,
    `Бонус за Уровень 3 с боссом (+5): ${l4.level3BonusClaimedAt ? 'Получен' : isLevel3BonusEligible(project) ? 'Доступен' : 'Не начислен'}`,
    '',
    '1. Звук и афиша',
    `   - Режим музыки: ${l4.soundMusicMode === 'dual' ? '2 композиции' : '1 композиция на всю игру'}`,
    `   - Голосовая озвучка вступления: ${project.runnerGame.introStory?.audioAssetId && project.runnerGame.introStory?.voiceEnabled ? 'Добавлена' : 'Не добавлена (доп.)'}`,
    `   - Афиша игры (PNG): ${hasPoster ? 'Загружена' : 'Не загружена'}`,
    `   - Пакет для галереи школы: ${l4.galleryExportedAt ? `Экспортирован (${formatDateRu(l4.galleryExportedAt)})` : 'Ещё не экспортирован'}`,
    '',
    '2. Проверка уровней и эксперимент «без дизайна»',
    `   - Уровень 1: ${l1Ok ? 'Пройден до финиша' : 'Не пройден'}`,
    `   - Уровень 2: ${l2Ok ? 'Пройден до финиша' : 'Не пройден'}`,
    `   - Уровень 3 (босс, +5): ${hasL3 ? (l3Ok ? 'Создан и пройден' : 'Создан') : 'Не создавался'}`,
    `   - Эксперимент без дизайна: ${l4.grayboxTested ? 'Выполнен' : 'Не запускался'}`,
    ...(l4.grayboxMainTakeaway ? [`   - Главный вывод про дизайн: ${LESSON4_GRAYBOX_TAKEAWAYS.find((t) => t.id === l4.grayboxMainTakeaway)?.title || l4.grayboxMainTakeaway}`] : []),
    ...(l4.grayboxFavoriteParts?.length
      ? [
          `   - Больше всего нравится в дизайне: ${l4.grayboxFavoriteParts
            .map((id) => LESSON4_GRAYBOX_FAVORITE_PARTS.find((p) => p.id === id)?.label || id)
            .join(', ')}`,
        ]
      : []),
    ...(l4.grayboxReflectionText?.trim() ? [`   - Что нравится в дизайне (своими словами): ${l4.grayboxReflectionText.trim()}`] : []),
    `   - Адаптация экранов: фон=${getRunnerDisplayConfig(project).backgroundFit}, заставка=${getRunnerDisplayConfig(project).startScreenFit}, кнопки=${getRunnerDisplayConfig(project).touchMoveSide === 'right' ? 'справа' : 'слева'} (размер: ${getRunnerDisplayConfig(project).touchButtonScale}, прозрачность: ${getRunnerDisplayConfig(project).touchButtonOpacity})`,
    `   - Полный тест игры: ${l4.fullRunTested ? 'Выполнен' : 'Не выполнялся'}`,
    '',
    '3. Вопросы геймдизайнера',
  ];

  if (!designer) {
    lines.push('   Ответы ещё не заполнены.');
  } else {
    for (const f of LESSON4_DESIGNER_WRITTEN_FIELDS) {
      lines.push(`   - ${f.title}`);
      lines.push(`     ${(designer[f.key] || '—').trim()}`);
    }
    lines.push(`   - Самооценка сложности создания: ${designer.selfDifficultyRating ? `${designer.selfDifficultyRating} / 5` : '—'}`);
  }

  lines.push('', '4. Тест друга (приватно — только для отчёта учителя)');
  if (peers.length === 0) {
    lines.push('   Отзывы друзей ещё не добавлены.');
  } else {
    peers.forEach((p, idx) => {
      const emoji = LESSON4_PEER_EMOJI_OPTIONS.find((e) => e.id === p.emojiRating);
      lines.push(`   ${idx + 1}. ${p.testerFullName || 'Без имени'} — ${emoji ? `${emoji.emoji} ${emoji.label}` : 'без оценки'}`);
      if (p.level1Comment?.trim()) lines.push(`      Уровень 1: ${p.level1Comment.trim()}`);
      if (p.level2Comment?.trim()) lines.push(`      Уровень 2: ${p.level2Comment.trim()}`);
      if (p.level3Comment?.trim()) lines.push(`      Уровень 3: ${p.level3Comment.trim()}`);
    });
  }

  if (fb) {
    lines.push('', '5. Дополнительная обратная связь');
    if (fb.commentImprove?.trim()) lines.push(`   - Что хочется улучшить: ${fb.commentImprove.trim()}`);
    if (fb.commentLearned?.trim()) lines.push(`   - Чему научился(лась): ${fb.commentLearned.trim()}`);
    if (fb.continueMood) lines.push(`   - Настроение в финале: ${LESSON4_FEEDBACK_MOOD_LABELS[fb.continueMood] || fb.continueMood}`);
  }

  return lines.join('\n');
}

export function buildLesson4StudentReportHtml(project: Project): string {
  const l4 = getLesson4State(project);
  const designer = l4.designerAnswers;
  const designerSummary = evaluateLesson4DesignerAnswers(l4);
  const peers = l4.peerPlaytests ?? [];
  const fb = l4.feedback;
  const student = escapeHtml(
    `${project.studentFirstName || ''} ${project.studentLastName || ''}`.trim() || 'Ученик',
  );
  const badge = escapeHtml(project.badgeId || '—');
  const gameTitle = escapeHtml(getProjectDisplayTitle(project));
  const hasL3 = (project.runnerGame.levels || []).length >= 3;
  const hasPoster = Boolean(project.runnerGame.poster?.savedAssetId || l4.posterCompletedAt);
  const l1Ok = isLevelMarkedPassed(l4.level1Test);
  const l2Ok = isLevelMarkedPassed(l4.level2Test);
  const l3Ok = isLevelMarkedPassed(l4.level3Test);

  const designerHtml = LESSON4_DESIGNER_WRITTEN_FIELDS.map(
    (f) =>
      `<p><b>${escapeHtml(f.title)}</b><br/>${escapeHtml((designer?.[f.key] || '—').trim())}</p>`,
  ).join('');

  const peerHtml = peers.length
    ? peers
        .map((p, idx) => {
          const emoji = LESSON4_PEER_EMOJI_OPTIONS.find((e) => e.id === p.emojiRating);
          return `<div class="stat" style="margin-bottom:8px;">
            <b>${idx + 1}. ${escapeHtml(p.testerFullName || 'Без имени')} · ${escapeHtml(emoji ? `${emoji.emoji} ${emoji.label}` : 'без оценки')}</b>
            ${p.level1Comment?.trim() ? `<div class="meta">Уровень 1: ${escapeHtml(p.level1Comment.trim())}</div>` : ''}
            ${p.level2Comment?.trim() ? `<div class="meta">Уровень 2: ${escapeHtml(p.level2Comment.trim())}</div>` : ''}
            ${p.level3Comment?.trim() ? `<div class="meta">Уровень 3: ${escapeHtml(p.level3Comment.trim())}</div>` : ''}
          </div>`;
        })
        .join('')
    : '<p class="meta">Отзывы друзей ещё не добавлены.</p>';

  const legacyImprove = fb?.commentImprove?.trim();

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Отчёт ученика — ${gameTitle} · RENDERIA</title>
  <style>
    body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #F4F8F7; color: #263D45; margin: 0; padding: 24px; }
    .card { max-width: 780px; margin: 0 auto 16px; background: #fff; border: 1px solid #d7e5e2; border-radius: 16px; padding: 20px 24px; }
    h1 { margin: 0 0 6px; font-size: 24px; color: #1d3239; }
    h2 { margin: 0 0 12px; font-size: 17px; color: #20B5A7; }
    .meta { color: #5b737b; font-size: 14px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
    .stat { background: #F4F8F7; border-radius: 12px; padding: 12px; }
    .stat b { display: block; font-size: 16px; margin-top: 4px; }
    p { margin: 8px 0 12px; line-height: 1.5; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Итоговый отчёт ученика · Урок 4</h1>
    <div class="meta">Ученик: <b>${student}</b> (${badge}) · Игра: <b>${gameTitle}</b> · Баланс: <b>${project.coins.balance} киберонов</b></div>
    <div class="meta" style="margin-top:4px;">Статус: ${escapeHtml(l4.completedAt ? `Завершён (${formatDateRu(l4.completedAt)})` : 'В процессе')} · Бонус за Ур. 3: ${l4.level3BonusClaimedAt ? '+5 получен' : 'не начислялся'}</div>
  </div>
  <div class="card">
    <h2>1. Готовность игры</h2>
    <div class="grid">
      <div class="stat">Уровень 1<b>${l1Ok ? 'Пройден ✓' : 'Не пройден'}</b></div>
      <div class="stat">Уровень 2<b>${l2Ok ? 'Пройден ✓' : 'Не пройден'}</b></div>
      <div class="stat">Уровень 3 (босс)<b>${hasL3 ? (l3Ok ? 'Создан и пройден' : 'Создан') : 'Пропущен'}</b></div>
      <div class="stat">Афиша игры<b>${hasPoster ? 'Загружена ✓' : 'Нет'}</b></div>
      <div class="stat">Ответы геймдизайнера<b>${designerSummary.writtenCompleted} / ${designerSummary.writtenTotal}</b></div>
      <div class="stat">Тест друга<b>${peers.length} отзыв(ов)</b></div>
    </div>
  </div>
  <div class="card">
    <h2>2. Вопросы геймдизайнера</h2>
    ${designer ? designerHtml : '<p class="meta">Ответы ещё не заполнены.</p>'}
    ${designer?.selfDifficultyRating ? `<p><b>Самооценка сложности:</b> ${designer.selfDifficultyRating} / 5</p>` : ''}
    ${legacyImprove ? `<p><b>Комментарий:</b> ${escapeHtml(legacyImprove)}</p>` : ''}
  </div>
  <div class="card">
    <h2>3. Тест друга (только для отчёта учителя)</h2>
    ${peerHtml}
  </div>
</body>
</html>`;
}
