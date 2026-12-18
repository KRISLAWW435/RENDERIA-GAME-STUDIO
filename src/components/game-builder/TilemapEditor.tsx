import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Eraser,
  Eye,
  Flag,
  Grid3x3,
  Hand,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  MoreHorizontal,
  MousePointer2,
  MoveHorizontal,
  Paintbrush,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Scan,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  Upload,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BACKGROUND_PRESETS,
  PORTAL_PRESETS,
  TILE_PRESETS,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import { getAllProjectBlobs } from '../../storage/indexeddb';
import {
  buildDefaultPlatformerTilemap,
  buildStarterManualPlatformerTilemap,
  createDefaultGameRules,
  migrateGameRulesToV5,
  primaryGoalToLegacyTemplate,
} from '../../storage/projectFactory';
import type {
  AssetPurpose,
  EnemyMovementType,
  HazardBehaviorConfig,
  HeroGameplayConfig,
  LibraryCategoryId,
  ObjectItemSettings,
  PlatformBehaviorConfig,
  PlatformerDifficultyPreset,
  PrimaryGoalConfig,
  Project,
  RunnerLevelConfig,
  SaveStatus,
  ThemeId,
  TileCategory,
  TilemapCell,
  TilemapLevelData,
  TimerMode,
} from '../../types/project';
import {
  resolveCellPlatformType,
  updateCellAtCoordinates,
} from '../../utils/cellProperties';
import {
  ENEMY_MOVEMENT_BADGES,
  ENEMY_MOVEMENT_LABELS,
  getEnemyCapabilities,
} from '../../utils/enemyCatalog';
import { getBuiltinEnemyFrameRefs } from '../../utils/enemySprites';
import {
  buildSpanPlatformCells,
  eraseTilemapCellByLayer,
  getSpanGroupCells,
  getTilemapDecorCells,
  getTilemapGameplayCells,
  placeDecorCellOnTilemap,
  placeGameplayCellsOnTilemap,
  resolveCellLayerKind,
  validateDecorPlacement,
} from '../../utils/tilemapLayers';
import {
  HERO_LIMITS,
  computeHeroWorldMetrics,
  computeJumpHeightCells,
  computeJumpVelocityForCells,
  resolveEffectiveHeroConfig,
} from '../../utils/heroConfig';
import {
  DECOR_TRANSFORM_LIMITS,
  computeProportionalPlatformFit,
  inferDefaultDecorPlacement,
  mapSampledBoundsToNaturalRect,
  resolveLevelBackgroundContrastVeil,
} from '../../utils/platformNormalization';
import {
  LEVEL_EDITOR_TABS,
  buildLevelEditorCatalog,
  getWorldTitle,
  inferThemeIdFromWorld,
  resolvePaletteItemTitle,
  type LevelEditorCatalogItem,
  type LevelEditorLibraryTab,
} from '../../utils/levelEditorLibrary';
import {
  PLATFORMER_PRESETS,
  analyzePlatformerPassability,
} from '../../utils/platformerPassability';
import { uploadAndAssignLevelBackground } from '../../utils/levelBackgroundUpload';
import { soundFx } from '../../utils/soundFx';
import { getMarkSpriteKey } from '../../utils/spriteAssets';
import {
  drawModularTileCell,
  getModularTileThumbDataUrl,
  isCloudTileRef,
  isModularTileRef,
} from '../../utils/tileRenderer';
import { clampCharacterScale } from '../common/CharacterScaleControl';
import { AssetBlobImage, SpriteImage } from '../common/SpriteImage';
import {
  LEVEL1_MAX_ENEMIES,
  canLaunchLesson2Playtest,
  canMoveEnemyToCell,
  canPlaceEnemyOnLevel,
  countTilemapEnemies,
  createDefaultLesson1Goal,
  describeLevelGoalForChild,
  findSupportedGroundEnemyAbove,
  getLevel1MaxEnemies,
  getNormalizedLesson2QuestState,
  isLesson2FreeBuildUnlocked,
  resolveLevelPrimaryGoal,
  verifyAndAdvanceLesson2Quest,
  type Lesson2QuestTargetTab,
} from '../../utils/lesson2MarkQuests';
import { LOGICAL_STAGE_HEIGHT, LOGICAL_STAGE_WIDTH } from '../../engine/startScreenLayout';
import {
  buildMissionBriefingItems,
  validateLevelMission,
} from '../../utils/missionConstructor';
import {
  LEVEL_EDITOR_TOUR_STORAGE_KEY,
  LevelEditorOnboarding,
} from './LevelEditorOnboarding';
import { Lesson2MarkQuestWidget } from './Lesson2MarkQuestWidget';
import { MissionBriefingOverlay, MissionTaskSvgIcon } from './MissionBriefingOverlay';
import { MissionConstructorPanel } from './MissionConstructorPanel';
import { PlayPreviewStage } from './PlayPreviewStage';
import { SelectedCellInspector } from './SelectedCellInspector';
import { GameUiStudioPanel } from './panels/GameUiStudioPanel';

interface TilemapEditorProps {
  project: Project;
  level: RunnerLevelConfig;
  levelIndex: number;
  onSelectLevelIndex?: (idx: number) => void;
  onUpdateLevel: (
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
  ) => void;
  onUpdateLives?: (lives: number) => void;
  onUpdateHeroConfig?: (patch: {
    scale?: number;
    gameplay?: Partial<HeroGameplayConfig>;
  }) => void;
  onUploadCustomTile?: (
    file: File,
    category: TileCategory,
    purposeOverride?: AssetPurpose,
  ) => Promise<string | null>;
  onOpenCustomCreator?: (
    initialCategory?: 'block' | 'collectible' | 'hazard' | 'decor' | 'enemy',
  ) => void;
  externalBrushSelection?: {
    ref: string;
    category: TileCategory;
    kind: NonNullable<TilemapCell['kind']>;
    title: string;
    brushSpanCols?: number;
    nonce: number;
  } | null;
  simplifiedLesson2?: boolean;
  lesson2Focus?: 'game-setup' | 'level-build' | 'items-hazards' | 'finish-play';
  lesson3Level2Mode?: boolean;
  defaultFullscreen?: boolean;
  fullscreenRequestNonce?: number;
  hideBackButtonInFullscreen?: boolean;
  onPlayTestRequest?: () => void;
  onPlayTested?: () => void;
  onPlaytestSessionEnded?: (info: { completed: boolean }) => void;
  onLevelSaved?: () => void;
  onExitFullscreen?: () => void;
  onLevelCompleted?: () => void;
  onPlayProgressExtra?: (info: {
    moved: boolean;
    jumped: boolean;
    attacked?: boolean;
    enemyHit?: boolean;
    completed: boolean;
  }) => void;
  onOpenAssetLibrary?: (category: LibraryCategoryId) => void;
  saveStatus?: SaveStatus;
  onSaveRequest?: () => Promise<void> | void;
  onUpdateProject?: (updater: (prev: Project) => Project) => void;
  onOpenUiTheme?: () => void;
  onContinueCreating?: () => void;
  onGoToStudio?: () => void;
  onLesson2CompletedGoToStep8?: () => void;
  taskOverlay?: ReactNode;
}

type EditorTool = 'select' | 'brush' | 'hand' | 'erase' | 'spawn' | 'portal';
type EditorSidebarTab = LevelEditorLibraryTab | 'hero' | 'goal' | 'background';

type SelectedPlacedTarget =
  | { type: 'cell'; col: number; row: number; layer?: 'foreground' | 'decor' }
  | { type: 'spawn' }
  | { type: 'portal' };

const ZOOM_STEPS = [20, 26, 32, 38, 44, 52, 60] as const;
const EDITOR_PALETTE_WIDTH_KEY = 'renderia_editor_palette_width_v1';
const EDITOR_PALETTE_COLLAPSED_KEY = 'renderia_editor_palette_collapsed_v1';

function readStoredPaletteWidth(): number {
  const fallback = typeof window !== 'undefined' && window.innerWidth >= 1280 ? 320 : 284;
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(EDITOR_PALETTE_WIDTH_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed >= 256 && parsed <= 420) {
      return Math.round(parsed);
    }
  } catch {
    // Ignore storage access failure
  }
  return fallback;
}

function readStoredPaletteCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(EDITOR_PALETTE_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

const WORLD_CANVAS_BACKGROUNDS: Record<ThemeId, string> = {
  forest: 'linear-gradient(180deg, #98DFD6 0%, #CFF0E7 62%, #B5DEC9 100%)',
  space: 'linear-gradient(180deg, #171F3A 0%, #242E54 70%, #151B32 100%)',
  desert: 'linear-gradient(180deg, #F7DFB2 0%, #FBEED2 70%, #DFBE8A 100%)',
  underwater: 'linear-gradient(180deg, #62C3D4 0%, #9EE2EC 70%, #4BA3B5 100%)',
  cyber: 'linear-gradient(180deg, #1B1734 0%, #2B2252 70%, #17122B 100%)',
  ice: 'linear-gradient(180deg, #B6DDF4 0%, #E1F3FC 70%, #A9CEE7 100%)',
  clouds: 'linear-gradient(180deg, #9AD1FA 0%, #DAF0FF 70%, #BBDDF6 100%)',
};

function resolveTileKind(
  cell: Pick<TilemapCell, 'ref' | 'category' | 'kind'>,
): NonNullable<TilemapCell['kind']> {
  if (cell.kind) return cell.kind;
  if (cell.category === 'surface' || cell.category === 'platform') return 'solid';
  if (cell.category === 'decor') return 'decor';
  if (cell.ref.includes('spring')) return 'spring';
  if (cell.ref.includes('checkpoint')) return 'checkpoint';
  if (cell.ref.includes(':col:')) return 'collectible';
  if (cell.ref.includes(':enm:') || cell.ref.includes(':enemy:')) return 'enemy';
  if (cell.ref.includes(':obs:') || cell.ref.includes('thorns')) return 'hazard';
  return 'decor';
}

function getOpaqueBoundsForImg(
  img: HTMLImageElement,
  cache: WeakMap<HTMLImageElement, { sx: number; sy: number; sw: number; sh: number }>,
): { sx: number; sy: number; sw: number; sh: number } {
  const cached = cache.get(img);
  if (cached) return cached;
  const w = Math.max(1, img.naturalWidth || 1);
  const h = Math.max(1, img.naturalHeight || 1);
  const fallback = { sx: 0, sy: 0, sw: w, sh: h };
  try {
    const scale = Math.min(1, 200 / Math.max(w, h));
    const sw = Math.max(1, Math.round(w * scale));
    const sh = Math.max(1, Math.round(h * scale));
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const g = c.getContext('2d');
    if (!g) return fallback;
    g.clearRect(0, 0, sw, sh);
    g.drawImage(img, 0, 0, sw, sh);
    const data = g.getImageData(0, 0, sw, sh).data;
    let minX = sw;
    let minY = sh;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (data[(y * sw + x) * 4 + 3] >= 24) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    const mapped = mapSampledBoundsToNaturalRect({
      minX,
      minY,
      maxX,
      maxY,
      sampleWidth: sw,
      sampleHeight: sh,
      naturalWidth: w,
      naturalHeight: h,
    });
    const res = {
      sx: mapped.x,
      sy: mapped.y,
      sw: mapped.w,
      sh: mapped.h,
    };
    cache.set(img, res);
    return res;
  } catch {
    cache.set(img, fallback);
    return fallback;
  }
}

export function TilemapEditor({
  project,
  level,
  levelIndex,
  onSelectLevelIndex,
  onUpdateLevel,
  onUpdateLives,
  onUpdateHeroConfig,
  onUploadCustomTile,
  onOpenCustomCreator,
  externalBrushSelection,
  simplifiedLesson2 = false,
  lesson2Focus,
  lesson3Level2Mode = false,
  defaultFullscreen = false,
  fullscreenRequestNonce = 0,
  hideBackButtonInFullscreen = false,
  onPlayTestRequest,
  onPlayTested,
  onPlaytestSessionEnded,
  onLevelSaved,
  onExitFullscreen,
  onLevelCompleted,
  onPlayProgressExtra,
  saveStatus = 'saved',
  onSaveRequest,
  onUpdateProject,
  onOpenUiTheme,
  onContinueCreating,
  onGoToStudio,
  onLesson2CompletedGoToStep8,
  taskOverlay,
}: TilemapEditorProps) {
  const activeThemeId: ThemeId = useMemo(
    () => level.themeId || inferThemeIdFromWorld(project.gameBrief.world, 'forest'),
    [level.themeId, project.gameBrief.world],
  );

  const tilemap: TilemapLevelData = useMemo(
    () =>
      level.tilemap ||
      (simplifiedLesson2
        ? buildStarterManualPlatformerTilemap(activeThemeId, 'easy')
        : buildDefaultPlatformerTilemap(activeThemeId, 'easy')),
    [level.tilemap, simplifiedLesson2, activeThemeId],
  );

  const [isFullscreen, setIsFullscreen] = useState(defaultFullscreen);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);
  const editorRootRef = useRef<HTMLDivElement>(null);
  const heroPreviewCanvasRef = useRef<HTMLCanvasElement>(null);
  const prevLesson2FocusRef = useRef(lesson2Focus);
  useEffect(() => {
    if (prevLesson2FocusRef.current !== lesson2Focus) {
      prevLesson2FocusRef.current = lesson2Focus;
      if (defaultFullscreen) {
        setIsFullscreen(true);
      }
    }
  }, [lesson2Focus, defaultFullscreen]);
  useEffect(() => {
    if (fullscreenRequestNonce > 0) {
      setIsFullscreen(true);
    }
  }, [fullscreenRequestNonce]);
  const [isPlayTesting, setIsPlayTesting] = useState(false);
  const [checkpointTipDismissed, setCheckpointTipDismissed] = useState(false);
  const enteredPlaytestFsRef = useRef(false);
  const isPlayTestingRef = useRef(false);
  const playtestCompletedInSessionRef = useRef(false);
  const playtestEndedCbRef = useRef(onPlaytestSessionEnded);
  useEffect(() => {
    playtestEndedCbRef.current = onPlaytestSessionEnded;
  }, [onPlaytestSessionEnded]);
  useEffect(() => {
    isPlayTestingRef.current = isPlayTesting;
  }, [isPlayTesting]);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => {
      const fsEl = document.fullscreenElement;
      setBrowserFullscreen(Boolean(fsEl && (!editorRootRef.current || fsEl === editorRootRef.current)));
      if (!fsEl && enteredPlaytestFsRef.current && isPlayTestingRef.current) {
        enteredPlaytestFsRef.current = false;
        setIsPlayTesting(false);
        playtestEndedCbRef.current?.({ completed: playtestCompletedInSessionRef.current });
        const saved = savedPlaytestScrollRef.current;
        if (saved) {
          requestAnimationFrame(() => {
            if (canvasScrollRef.current) {
              canvasScrollRef.current.scrollLeft = saved.left;
              canvasScrollRef.current.scrollTop = saved.top;
            }
          });
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);
  const [playTestNonce, setPlayTestNonce] = useState(0);
  const [activeTool, setActiveTool] = useState<EditorTool>('brush');
  const [activeTab, setActiveTab] = useState<EditorSidebarTab>(() =>
    simplifiedLesson2 && lesson2Focus === 'items-hazards' ? 'bonuses' : 'blocks',
  );
  const [showAllWorlds, setShowAllWorlds] = useState(false);
  const [enemyMovementFilter, setEnemyMovementFilter] = useState<'all' | EnemyMovementType>('all');
  const [enemyAnimStep, setEnemyAnimStep] = useState(-1);

  const catalog = useMemo(
    () =>
      buildLevelEditorCatalog({
        themeId: activeThemeId,
        showAllWorlds,
        assets: project.assets,
        objectSettings: project.runnerGame.objectSettings,
        customWorldName: project.gameBrief.isCustomWorld ? project.gameBrief.world : undefined,
        simplifiedLesson2,
        prioritizeUserMaterials: lesson3Level2Mode,
      }),
    [
      activeThemeId,
      showAllWorlds,
      project.assets,
      project.runnerGame.objectSettings,
      project.gameBrief.isCustomWorld,
      project.gameBrief.world,
      simplifiedLesson2,
      lesson3Level2Mode,
    ],
  );

  const [selectedBrush, setSelectedBrush] = useState<{
    ref: string;
    category: TileCategory;
    kind: NonNullable<TilemapCell['kind']>;
    title: string;
    brushSpanCols?: number;
    defaultPlatformConfig?: PlatformBehaviorConfig;
    defaultHazardConfig?: HazardBehaviorConfig;
  }>(() => {
    const initialList =
      simplifiedLesson2 && lesson2Focus === 'items-hazards'
        ? catalog.bonuses
        : catalog.blocks;
    const first = initialList[0] ?? catalog.blocks[0];
    return {
      ref: first?.ref || 'preset:tile:grass',
      category: first?.category || 'surface',
      kind: first?.kind || 'solid',
      title: first?.title || 'Трава и земля',
      brushSpanCols: first?.brushSpanCols,
      defaultPlatformConfig: first?.defaultPlatformConfig,
      defaultHazardConfig: first?.defaultHazardConfig,
    };
  });

  const [cellPx, setCellPx] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 1380) {
      return defaultFullscreen ? 38 : 34;
    }
    return defaultFullscreen ? 46 : 38;
  });
  const fitModeRef = useRef<'auto-height' | 'fit-all' | 'manual'>('auto-height');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [undoStack, setUndoStack] = useState<TilemapLevelData[]>([]);
  const [redoStack, setRedoStack] = useState<TilemapLevelData[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmTemplate, setConfirmTemplate] = useState(false);
  const [presetThumbs, setPresetThumbs] = useState<Record<string, string>>({});
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [imgDrawTick, setImgDrawTick] = useState(0);
  const [uploadingTile, setUploadingTile] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [bgUploadError, setBgUploadError] = useState<string | null>(null);
  const [uploadRole, setUploadRole] = useState<'block' | 'decor' | 'collectible' | 'hazard' | 'enemy'>('block');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [techSettingsOpen, setTechSettingsOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [uiThemeModalOpen, setUiThemeModalOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [missionPreviewOpen, setMissionPreviewOpen] = useState(false);
  const [missionBlockerOpen, setMissionBlockerOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const missionPreviewStageRef = useRef<HTMLDivElement>(null);
  const [missionPreviewScale, setMissionPreviewScale] = useState(0.55);

  useEffect(() => {
    if (!missionPreviewOpen) return;
    const el = missionPreviewStageRef.current;
    if (!el) return;
    const syncScale = () => {
      if (el.clientWidth > 0) {
        setMissionPreviewScale(el.clientWidth / LOGICAL_STAGE_WIDTH);
      }
    };
    syncScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncScale);
    return () => window.removeEventListener('resize', syncScale);
  }, [missionPreviewOpen]);

  useEffect(() => {
    if (
      simplifiedLesson2 &&
      (activeTab === 'hero' || activeTab === 'goal' || activeTab === 'background')
    ) {
      setActiveTab('blocks');
    }
  }, [simplifiedLesson2, activeTab]);
  const [isDraggingStroke, setIsDraggingStroke] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => readStoredPaletteCollapsed());
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => readStoredPaletteWidth());
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [hoveredCatalogItem, setHoveredCatalogItem] = useState<LevelEditorCatalogItem | null>(null);
  const sidebarResizingRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(EDITOR_PALETTE_WIDTH_KEY, String(sidebarWidth));
    } catch {
      // Ignore storage error
    }
  }, [sidebarWidth]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        EDITOR_PALETTE_COLLAPSED_KEY,
        sidebarCollapsed ? 'true' : 'false',
      );
    } catch {
      // Ignore storage error
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (activeTab !== 'enemies' && hoveredCatalogItem?.kind !== 'enemy') return;
    const id = window.setInterval(() => {
      setEnemyAnimStep((v) => (v + 1) % 4);
    }, 250);
    return () => window.clearInterval(id);
  }, [activeTab, hoveredCatalogItem?.kind]);

  const initialOnboardingDone = useMemo(() => {
    const qState = getNormalizedLesson2QuestState(project);
    if (qState.editorOnboardingCompleted) return true;
    if (simplifiedLesson2 && qState.completedIds.length > 0) return true;
    if (typeof window === 'undefined') return false;
    try {
      const scopedDone =
        window.localStorage.getItem(`${LEVEL_EDITOR_TOUR_STORAGE_KEY}:${project.projectId}`) ===
        'done';
      if (scopedDone) return true;
      if (!simplifiedLesson2) {
        return window.localStorage.getItem(LEVEL_EDITOR_TOUR_STORAGE_KEY) === 'done';
      }
    } catch {
      // Ignore storage restriction
    }
    return false;
    // Only evaluate initial mount state cleanly per project
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.projectId]);

  const [tourOpen, setTourOpen] = useState<boolean>(
    () => (defaultFullscreen || simplifiedLesson2) && !initialOnboardingDone,
  );
  const [openQuestAfterTourNonce, setOpenQuestAfterTourNonce] = useState(0);

  useEffect(() => {
    if (tourOpen) {
      setSidebarCollapsed(false);
    }
  }, [tourOpen]);

  const handleCloseTour = useCallback(
    (_completed = true) => {
      setTourOpen(false);
      try {
        window.localStorage.setItem(`${LEVEL_EDITOR_TOUR_STORAGE_KEY}:${project.projectId}`, 'done');
        window.localStorage.setItem(LEVEL_EDITOR_TOUR_STORAGE_KEY, 'done');
      } catch {
        // Ignore storage restriction
      }
      if (onUpdateProject) {
        onUpdateProject((prev) => {
          const prevM2 = prev.missions['mission-02'] ?? {
            missionId: 'mission-02',
            status: 'in_progress' as const,
            steps: {},
          };
          const prevQ = getNormalizedLesson2QuestState(prev);
          if (prevQ.editorOnboardingCompleted) return prev;
          return {
            ...prev,
            missions: {
              ...prev.missions,
              'mission-02': {
                ...prevM2,
                lesson2Quests: {
                  ...prevQ,
                  editorOnboardingCompleted: true,
                },
              },
            },
          };
        });
      }
      if (simplifiedLesson2) {
        setOpenQuestAfterTourNonce((n) => n + 1);
      }
    },
    [project.projectId, onUpdateProject, simplifiedLesson2],
  );

  const handleReplayOnboarding = useCallback(() => {
    setHelpModalOpen(false);
    setSidebarCollapsed(false);
    setTourOpen(true);
  }, []);

  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  const limitNoticeTimerRef = useRef<number | null>(null);
  const savedPlaytestScrollRef = useRef<{ left: number; top: number } | null>(null);

  const showLimitNotice = useCallback((msg: string) => {
    setLimitNotice(msg);
    if (limitNoticeTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(limitNoticeTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      limitNoticeTimerRef.current = window.setTimeout(() => {
        setLimitNotice(null);
        limitNoticeTimerRef.current = null;
      }, 4200);
    }
  }, []);

  const [selectedPlaced, setSelectedPlaced] = useState<SelectedPlacedTarget | null>(null);
  const [dragMoveTarget, setDragMoveTarget] = useState<{ col: number; row: number } | null>(null);
  const [hoverCell, setHoverCell] = useState<{ col: number; row: number } | null>(null);

  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
    setSelectedPlaced(null);
    setDragMoveTarget(null);
  }, [levelIndex]);
  const [spacePanHeld, setSpacePanHeld] = useState(false);
  const [viewportScroll, setViewportScroll] = useState({
    scrollLeft: 0,
    scrollWidth: tilemap.cols * (defaultFullscreen ? 44 : 36),
    clientWidth: 960,
  });

  const isDraggingRef = useRef(false);
  const dragModeRef = useRef<'paint' | 'erase' | 'move' | 'pan' | null>(null);
  const dragMoveOriginRef = useRef<SelectedPlacedTarget | null>(null);
  const strokeSnapshotPushedRef = useRef(false);
  const lastPaintedKeyRef = useRef<string | null>(null);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const bgUploadInputRef = useRef<HTMLInputElement>(null);
  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const mapCanvasRef = useRef<HTMLCanvasElement>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);
  const minimapDraggingRef = useRef(false);

  const htmlImgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const imgBoundsCacheRef = useRef<WeakMap<HTMLImageElement, { sx: number; sy: number; sw: number; sh: number }>>(new WeakMap());

  // Keep Lesson 2 active tab matched when stepping between Step 6 (blocks) and Step 7 (bonuses/hazards)
  // NEVER touches or resets tilemap.cells!
  useEffect(() => {
    if (!simplifiedLesson2) return;
    if (lesson2Focus === 'items-hazards') {
      setActiveTab('bonuses');
      const coin = catalog.bonuses[0];
      if (coin) {
        setSelectedBrush({
          ref: coin.ref,
          category: coin.category,
          kind: coin.kind,
          title: coin.title,
          brushSpanCols: coin.brushSpanCols,
          defaultPlatformConfig: coin.defaultPlatformConfig,
          defaultHazardConfig: coin.defaultHazardConfig,
        });
        setActiveTool('brush');
      }
    } else if (lesson2Focus === 'level-build') {
      setActiveTab('blocks');
      const firstBlock = catalog.blocks[0];
      if (firstBlock) {
        setSelectedBrush({
          ref: firstBlock.ref,
          category: firstBlock.category,
          kind: firstBlock.kind,
          title: firstBlock.title,
          brushSpanCols: firstBlock.brushSpanCols,
          defaultPlatformConfig: firstBlock.defaultPlatformConfig,
          defaultHazardConfig: firstBlock.defaultHazardConfig,
        });
        setActiveTool('brush');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simplifiedLesson2, lesson2Focus]);

  // Apply external brush selection (e.g. from EnemyStudioPanel or CustomObjectCreatorModal)
  useEffect(() => {
    if (!externalBrushSelection) return;
    setSelectedBrush({
      ref: externalBrushSelection.ref,
      category: externalBrushSelection.category,
      kind: externalBrushSelection.kind,
      title: externalBrushSelection.title,
      brushSpanCols: externalBrushSelection.brushSpanCols,
    });
    setActiveTool('brush');
    setSidebarCollapsed(false);
    if (externalBrushSelection.kind === 'enemy') {
      setActiveTab('enemies');
    } else if (externalBrushSelection.kind === 'collectible') {
      setActiveTab('bonuses');
    } else if (externalBrushSelection.kind === 'hazard') {
      setActiveTab('hazards');
    } else if (externalBrushSelection.kind === 'decor') {
      setActiveTab('decor');
    } else if (externalBrushSelection.kind === 'solid') {
      setActiveTab('blocks');
    } else if (externalBrushSelection.ref.startsWith('blob:')) {
      setActiveTab('my-materials');
    }
  }, [externalBrushSelection]);

  // Load IndexedDB blobs for custom sprites & world background
  useEffect(() => {
    let active = true;
    const created: string[] = [];
    getAllProjectBlobs(project.projectId)
      .then((records) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const r of records) {
          const url = URL.createObjectURL(r.blob);
          created.push(url);
          map[`blob:${r.assetId}`] = url;
        }
        setBlobUrls(map);
      })
      .catch(() => {});
    return () => {
      active = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [project.projectId, project.assets.length]);

  const bgRef = level.backgroundRef || project.runnerGame.startScreen.backgroundRef || 'preset:bg:forest-1';

  // Load high-res thumbnails for all catalog items, placed cells, hero, portal, and background
  useEffect(() => {
    let active = true;
    const allCatalogRefs = Object.values(catalog)
      .flat()
      .flatMap((item) => {
        if (item.kind === 'enemy' && item.ref.startsWith('preset:enemy:')) {
          const frames = getBuiltinEnemyFrameRefs(item.ref);
          return [item.ref, ...(frames?.idle ?? []), ...(frames?.run ?? [])].filter(Boolean);
        }
        return [item.ref];
      });
    const refs = Array.from(
      new Set([
        bgRef,
        ...BACKGROUND_PRESETS.map((b) => b.ref),
        ...TILE_PRESETS.map((t) => t.ref),
        ...allCatalogRefs,
        ...tilemap.cells.map((c) => c.ref),
        ...(tilemap.decorCells ?? []).map((c) => c.ref),
        project.runnerGame.character.poses.idle,
        level.portalRef || PORTAL_PRESETS[0].ref,
      ]),
    ).filter((r) => r && r.startsWith('preset:'));

    Promise.all(
      refs.map(async (ref) => [ref, await resolvePresetAssetDataUrlAsync(ref)] as const),
    )
      .then((pairs) => {
        if (!active) return;
        setPresetThumbs((prev) => {
          const next = { ...prev };
          for (const [k, v] of pairs) {
            if (v) next[k] = v;
          }
          return next;
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [catalog, tilemap.cells, tilemap.decorCells, project.runnerGame.character.poses.idle, level.portalRef, bgRef]);

  const resolveSrcForRef = useCallback(
    (ref: string): string => {
      if (!ref) return '';
      if (ref.startsWith('blob:')) return blobUrls[ref] || '';
      if (isModularTileRef(ref)) return getModularTileThumbDataUrl(ref) || presetThumbs[ref] || '';
      return presetThumbs[ref] || (ref.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : ref);
    },
    [blobUrls, presetThumbs],
  );

  const getCachedCanvasImg = useCallback((src: string): HTMLImageElement | null => {
    if (!src || typeof Image === 'undefined') return null;
    const existing = htmlImgCacheRef.current.get(src);
    if (existing) return existing;
    const img = new Image();
    img.onload = () => setImgDrawTick((t) => t + 1);
    img.src = src;
    htmlImgCacheRef.current.set(src, img);
    return img;
  }, []);

  const freeBuildUnlocked = useMemo(() => isLesson2FreeBuildUnlocked(project), [project]);
  const maxLevel1Enemies = useMemo(
    () =>
      getLevel1MaxEnemies({
        levelIndex,
        isLesson2: simplifiedLesson2,
        freeBuildUnlocked,
      }),
    [levelIndex, simplifiedLesson2, freeBuildUnlocked],
  );

  const decorCells = useMemo(() => getTilemapDecorCells(tilemap), [tilemap]);
  const gameplayCells = useMemo(() => getTilemapGameplayCells(tilemap), [tilemap]);

  const foregroundCellMap = useMemo(() => {
    const map = new Map<string, TilemapCell>();
    for (const c of gameplayCells) {
      map.set(`${c.col},${c.row}`, c);
    }
    return map;
  }, [gameplayCells]);

  const decorCellMap = useMemo(() => {
    const map = new Map<string, TilemapCell>();
    for (const c of decorCells) {
      map.set(`${c.col},${c.row}`, c);
    }
    return map;
  }, [decorCells]);

  const cellMap = useMemo(() => {
    const map = new Map<string, TilemapCell>();
    for (const c of decorCells) {
      map.set(`${c.col},${c.row}`, c);
    }
    for (const c of gameplayCells) {
      map.set(`${c.col},${c.row}`, c);
    }
    return map;
  }, [decorCells, gameplayCells]);

  const solidCellMap = useMemo(() => {
    const map = new Map<string, TilemapCell>();
    for (const c of gameplayCells) {
      if (resolveTileKind(c) === 'solid') {
        map.set(`${c.col},${c.row}`, c);
      }
    }
    return map;
  }, [gameplayCells]);

  const passability = useMemo(
    () =>
      analyzePlatformerPassability(tilemap, level, {
        gameplay: project.runnerGame?.character?.gameplay,
        scale: project.runnerGame?.character?.scale,
      }),
    [tilemap, level, project.runnerGame?.character?.gameplay, project.runnerGame?.character?.scale],
  );
  const selectedActiveLayer: 'foreground' | 'decor' | undefined =
    selectedPlaced?.type === 'cell'
      ? selectedPlaced.layer ??
        (foregroundCellMap.has(`${selectedPlaced.col},${selectedPlaced.row}`)
          ? 'foreground'
          : decorCellMap.has(`${selectedPlaced.col},${selectedPlaced.row}`)
            ? 'decor'
            : undefined)
      : undefined;
  const selectedCell = useMemo(() => {
    if (selectedPlaced?.type !== 'cell') return undefined;
    const key = `${selectedPlaced.col},${selectedPlaced.row}`;
    if (selectedPlaced.layer === 'decor') {
      return decorCellMap.get(key) ?? foregroundCellMap.get(key);
    }
    return foregroundCellMap.get(key) ?? decorCellMap.get(key);
  }, [selectedPlaced, foregroundCellMap, decorCellMap]);
  const selectedCoexistingCell = useMemo(() => {
    if (selectedPlaced?.type !== 'cell') return undefined;
    const key = `${selectedPlaced.col},${selectedPlaced.row}`;
    if (!foregroundCellMap.has(key) || !decorCellMap.has(key)) return undefined;
    return selectedActiveLayer === 'decor' ? foregroundCellMap.get(key) : decorCellMap.get(key);
  }, [selectedPlaced, selectedActiveLayer, foregroundCellMap, decorCellMap]);
  const selectedCellKind = selectedCell ? resolveTileKind(selectedCell) : null;
  const selectedCellTitle = selectedCell
    ? resolvePaletteItemTitle(selectedCell.ref, project.assets)
    : '';

  const commitTilemapChange = useCallback(
    (
      nextTilemap: TilemapLevelData,
      pushHistory = true,
      eventLabel?: string,
      eventDetail?: string,
    ) => {
      if (pushHistory) {
        setUndoStack((prev) => [...prev.slice(-29), tilemap]);
        setRedoStack([]);
      }
      const nextGameplay = getTilemapGameplayCells(nextTilemap);
      const placedCols = Array.from(
        new Set(
          nextGameplay
            .filter((c) => resolveTileKind(c) === 'collectible')
            .map((c) => c.ref),
        ),
      );
      const placedObs = Array.from(
        new Set(
          nextGameplay
            .filter((c) => resolveTileKind(c) === 'hazard')
            .map((c) => c.ref),
        ),
      );
      const placedEnemies = Array.from(
        new Set(
          nextGameplay
            .filter((c) => resolveTileKind(c) === 'enemy')
            .map((c) => c.ref),
        ),
      );

      onUpdateLevel(
        {
          gameplayMode: 'platformer',
          tilemap: nextTilemap,
          collectibleRefs: placedCols,
          obstacleRefs: placedObs,
          enemyRefs: placedEnemies,
        },
        eventLabel,
        eventDetail,
      );
    },
    [tilemap, onUpdateLevel],
  );

  const maxLevelCols = levelIndex === 0 ? 64 : 120;

  const handleExpandMapWidth = useCallback(
    (deltaCols = 16) => {
      const nextCols = Math.min(maxLevelCols, tilemap.cols + deltaCols);
      if (nextCols <= tilemap.cols) {
        showLimitNotice(`Достигнута максимальная длина уровня (${maxLevelCols} клеток).`);
        return;
      }
      soundFx.playSuccess();
      commitTilemapChange(
        {
          ...tilemap,
          cols: nextCols,
        },
        true,
        'Расширена длина уровня',
        `Уровень ${levelIndex + 1}: длина ${tilemap.cols} → ${nextCols} клеток.`,
      );
      requestAnimationFrame(() => {
        if (canvasScrollRef.current) {
          canvasScrollRef.current.scrollLeft = Math.max(
            0,
            canvasScrollRef.current.scrollWidth - canvasScrollRef.current.clientWidth,
          );
        }
      });
    },
    [tilemap, commitTilemapChange, levelIndex, maxLevelCols, showLimitNotice],
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    soundFx.playClick();
    const prevMap = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, tilemap]);
    setSelectedPlaced(null);
    commitTilemapChange(prevMap, false);
  }, [undoStack, tilemap, commitTilemapChange]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    soundFx.playClick();
    const nextMap = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, tilemap]);
    setSelectedPlaced(null);
    commitTilemapChange(nextMap, false);
  }, [redoStack, tilemap, commitTilemapChange]);

  const handleZoomDelta = useCallback((dir: -1 | 1) => {
    soundFx.playClick();
    fitModeRef.current = 'manual';
    setCellPx((curr) => {
      if (dir < 0) {
        const lower = [...ZOOM_STEPS].reverse().find((s) => s < curr);
        return lower ?? Math.max(16, curr - 4);
      }
      const higher = ZOOM_STEPS.find((s) => s > curr);
      return higher ?? Math.min(64, curr + 4);
    });
  }, []);

  const handleFitToScreen = useCallback(() => {
    soundFx.playClick();
    fitModeRef.current = 'fit-all';
    const el = canvasScrollRef.current;
    if (!el) {
      setCellPx(24);
      return;
    }
    const availW = Math.max(320, el.clientWidth - 20);
    const availH = Math.max(180, el.clientHeight - 20);
    const fitW = Math.floor(availW / tilemap.cols);
    const fitH = Math.floor(availH / tilemap.rows);
    const nextPx = Math.max(14, Math.min(54, Math.min(fitW, fitH)));
    setCellPx(nextPx);
    requestAnimationFrame(() => {
      if (canvasScrollRef.current) {
        canvasScrollRef.current.scrollLeft = 0;
        canvasScrollRef.current.scrollTop = 0;
      }
    });
  }, [tilemap.cols, tilemap.rows]);

  // Auto-fit level height to viewport on open / fullscreen / resize until child manually zooms
  useEffect(() => {
    fitModeRef.current = 'auto-height';
  }, [level.id, isFullscreen]);

  useEffect(() => {
    const el = canvasScrollRef.current;
    if (!el) return;
    const applyAutoFit = () => {
      if (fitModeRef.current !== 'auto-height') return;
      const availH = el.clientHeight - 20;
      if (availH < 140) return;
      const fitH = Math.floor(availH / Math.max(1, tilemap.rows));
      const nextPx = Math.max(24, Math.min(54, fitH));
      setCellPx((prev) => (prev === nextPx ? prev : nextPx));
    };
    applyAutoFit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(applyAutoFit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tilemap.rows, isFullscreen, sidebarCollapsed]);

  const handleCenterOnSpawn = useCallback(() => {
    soundFx.playClick();
    const el = canvasScrollRef.current;
    if (!el) return;
    const targetX = Math.max(0, tilemap.spawn.col * cellPx - el.clientWidth * 0.25);
    el.scrollTo({ left: targetX, top: 0, behavior: 'smooth' });
  }, [tilemap.spawn.col, cellPx]);

  const handleToggleBrowserFullscreen = useCallback(() => {
    soundFx.playClick();
    if (!isFullscreen) {
      setIsFullscreen(true);
    }
    const root = editorRootRef.current ?? document.documentElement;
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
      return;
    }
    if (root && typeof root.requestFullscreen === 'function') {
      void root.requestFullscreen().catch(() => {});
    }
  }, [isFullscreen]);

  const handleSaveNow = useCallback(async () => {
    setSavedFeedback(null);
    try {
      await onSaveRequest?.();
      onLevelSaved?.();
      soundFx.playSuccess();
      setSavedFeedback('Сохранено ✓');
      if (typeof window !== 'undefined') {
        window.setTimeout(() => setSavedFeedback(null), 2200);
      }
    } catch {
      soundFx.playError();
    }
  }, [onSaveRequest, onLevelSaved]);

  const commitMoveTarget = useCallback(
    (origin: SelectedPlacedTarget, destCol: number, destRow: number) => {
      if (destCol < 0 || destCol >= tilemap.cols || destRow < 0 || destRow >= tilemap.rows) {
        return;
      }
      if (origin.type === 'spawn') {
        if (tilemap.spawn.col === destCol && tilemap.spawn.row === destRow) return;
        soundFx.playClick();
        const cleanedCells = gameplayCells.filter((c) => !(c.col === destCol && c.row === destRow));
        const cleanedDecor = decorCells.filter((c) => !(c.col === destCol && c.row === destRow));
        commitTilemapChange(
          {
            ...tilemap,
            cells: cleanedCells,
            ...(cleanedDecor.length > 0 || tilemap.decorCells ? { decorCells: cleanedDecor } : {}),
            spawn: { col: destCol, row: destRow },
          },
          true,
          'Перенесён старт героя',
          `Старт: (${destCol + 1}, ${destRow + 1}).`,
        );
        setSelectedPlaced({ type: 'spawn' });
        return;
      }
      if (origin.type === 'portal') {
        if (tilemap.portal.col === destCol && tilemap.portal.row === destRow) return;
        soundFx.playClick();
        const cleanedCells = gameplayCells.filter((c) => !(c.col === destCol && c.row === destRow));
        const cleanedDecor = decorCells.filter((c) => !(c.col === destCol && c.row === destRow));
        const nextCols =
          freeBuildUnlocked && destCol >= tilemap.cols - 2 && tilemap.cols < maxLevelCols
            ? Math.min(maxLevelCols, tilemap.cols + 16)
            : tilemap.cols;
        commitTilemapChange(
          {
            ...tilemap,
            cols: nextCols,
            cells: cleanedCells,
            ...(cleanedDecor.length > 0 || tilemap.decorCells ? { decorCells: cleanedDecor } : {}),
            portal: { col: destCol, row: destRow },
          },
          true,
          'Перенесён портал финиша',
          `Финиш: (${destCol + 1}, ${destRow + 1}).`,
        );
        setSelectedPlaced({ type: 'portal' });
        return;
      }
      if (origin.col === destCol && origin.row === destRow) return;
      if (
        (destCol === tilemap.spawn.col && destRow === tilemap.spawn.row) ||
        (destCol === tilemap.portal.col && destRow === tilemap.portal.row)
      ) {
        return;
      }
      const movingKey = `${origin.col},${origin.row}`;
      const movingCell =
        origin.layer === 'decor'
          ? decorCellMap.get(movingKey)
          : foregroundCellMap.get(movingKey) ?? decorCellMap.get(movingKey);
      if (!movingCell) return;

      const movingKind = resolveTileKind(movingCell);
      if (movingKind === 'decor' || origin.layer === 'decor') {
        const title = resolvePaletteItemTitle(movingCell.ref, project.assets);
        const valid = validateDecorPlacement(tilemap, destCol, destRow, movingCell.ref, title);
        if (!valid.ok) {
          soundFx.playError();
          if (valid.reason) showLimitNotice(valid.reason);
          return;
        }
        soundFx.playClick();
        const nextDecor = decorCells.filter(
          (c) =>
            !(c.col === origin.col && c.row === origin.row) &&
            !(c.col === destCol && c.row === destRow),
        );
        nextDecor.push({
          ...movingCell,
          col: destCol,
          row: destRow,
          category: 'decor',
          kind: 'decor',
        });
        commitTilemapChange(
          {
            ...tilemap,
            cells: gameplayCells,
            decorCells: nextDecor,
          },
          true,
          'Декор перемещён',
          `(${origin.col + 1}, ${origin.row + 1}) → (${destCol + 1}, ${destRow + 1}).`,
        );
        setSelectedPlaced({ type: 'cell', col: destCol, row: destRow, layer: 'decor' });
        return;
      }

      if (movingKind === 'solid') {
        const originGroup = getSpanGroupCells(tilemap, origin.col, origin.row);
        const span = Math.max(1, originGroup[0]?.spanCols || originGroup.length || 1);
        const anchorOriginCol = originGroup[0]?.anchorCol ?? originGroup[0]?.col ?? origin.col;
        const clampedDestCol = Math.max(0, Math.min(destCol, tilemap.cols - span));
        if (anchorOriginCol === clampedDestCol && origin.row === destRow) return;

        for (let s = 0; s < span; s++) {
          const tc = clampedDestCol + s;
          if (
            (tc === tilemap.spawn.col && destRow === tilemap.spawn.row) ||
            (tc === tilemap.portal.col && destRow === tilemap.portal.row)
          ) {
            soundFx.playError();
            showLimitNotice('Платформу нельзя поставить поверх точки старта или финиша.');
            return;
          }
        }

        for (const oc of originGroup) {
          const supportedEnemy = findSupportedGroundEnemyAbove(tilemap, oc.col, oc.row);
          if (supportedEnemy) {
            soundFx.playError();
            showLimitNotice(
              `Марк: под наземным врагом нельзя убрать опору — сначала удали или перенеси врага («${resolvePaletteItemTitle(supportedEnemy.ref, project.assets)}»).`,
            );
            return;
          }
        }

        const anchorTemplate = originGroup.find((c) => !c.isSpanPart) ?? movingCell;
        const originColSet = new Set(originGroup.map((c) => c.col));
        soundFx.playClick();
        const withoutOrigin: TilemapLevelData = {
          ...tilemap,
          cells: gameplayCells.filter(
            (c) => !(c.row === origin.row && originColSet.has(c.col)),
          ),
          ...(decorCells.length > 0 || tilemap.decorCells ? { decorCells } : {}),
        };
        const {
          col: _dropCol,
          row: _dropRow,
          spanCols: _dropSpanCols,
          anchorCol: _dropAnchorCol,
          isSpanPart: _dropIsSpanPart,
          ...cleanMoveTemplate
        } = anchorTemplate;
        const movedCells =
          span > 1
            ? buildSpanPlatformCells({
                startCol: clampedDestCol,
                row: destRow,
                spanCols: span,
                template: {
                  ...cleanMoveTemplate,
                  platformPlacementMode: anchorTemplate.platformPlacementMode || 'single',
                },
              })
            : [{ ...anchorTemplate, col: clampedDestCol, row: destRow }];
        const movedCols = movedCells.map((c) => c.col);
        const movedMap = placeGameplayCellsOnTilemap(
          withoutOrigin,
          movedCells,
          movedCols,
          destRow,
        );
        commitTilemapChange(
          movedMap,
          true,
          span > 1 ? `Платформа ${span}×1 перемещена` : 'Объект перемещён',
          `(${anchorOriginCol + 1}, ${origin.row + 1}) → (${clampedDestCol + 1}, ${destRow + 1}).`,
        );
        setSelectedPlaced({
          type: 'cell',
          col: clampedDestCol,
          row: destRow,
          layer: 'foreground',
        });
        return;
      }

      if (movingKind === 'enemy') {
        const moveCheck = canMoveEnemyToCell(
          tilemap,
          origin.col,
          origin.row,
          destCol,
          destRow,
          {
            levelIndex,
            isLesson2: simplifiedLesson2,
            freeBuildUnlocked,
            enemyRef: movingCell.ref,
            enemyProfile:
              movingCell.enemyConfig ??
              project.runnerGame.objectSettings?.[movingCell.ref]?.enemyConfig,
          },
        );
        if (!moveCheck.allowed) {
          soundFx.playError();
          if (moveCheck.reason) showLimitNotice(moveCheck.reason);
          return;
        }
      }
      soundFx.playClick();
      const withoutOrigin: TilemapLevelData = {
        ...tilemap,
        cells: gameplayCells.filter((c) => !(c.col === origin.col && c.row === origin.row)),
        ...(decorCells.length > 0 || tilemap.decorCells ? { decorCells } : {}),
      };
      const movedMap = placeGameplayCellsOnTilemap(
        withoutOrigin,
        [{ ...movingCell, col: destCol, row: destRow }],
        [destCol],
        destRow,
      );
      commitTilemapChange(
        movedMap,
        true,
        'Объект перемещён',
        `(${origin.col + 1}, ${origin.row + 1}) → (${destCol + 1}, ${destRow + 1}).`,
      );
      setSelectedPlaced({ type: 'cell', col: destCol, row: destRow, layer: 'foreground' });
    },
    [
      tilemap,
      gameplayCells,
      decorCells,
      foregroundCellMap,
      decorCellMap,
      commitTilemapChange,
      levelIndex,
      maxLevelCols,
      simplifiedLesson2,
      freeBuildUnlocked,
      project.assets,
      showLimitNotice,
    ],
  );

  // Global pointer up / pan / drag-move / sidebar resize
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (sidebarResizingRef.current) {
        const deltaX = sidebarResizingRef.current.startX - e.clientX;
        const nextW = Math.max(256, Math.min(420, sidebarResizingRef.current.startWidth + deltaX));
        setSidebarWidth(nextW);
        return;
      }
      if (dragModeRef.current === 'pan' && panStartRef.current && canvasScrollRef.current) {
        const dx = e.clientX - panStartRef.current.clientX;
        const dy = e.clientY - panStartRef.current.clientY;
        canvasScrollRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
        canvasScrollRef.current.scrollTop = panStartRef.current.scrollTop - dy;
      }
    };
    const handleUp = () => {
      sidebarResizingRef.current = null;
      if (
        dragModeRef.current === 'move' &&
        dragMoveOriginRef.current &&
        dragMoveTarget
      ) {
        commitMoveTarget(
          dragMoveOriginRef.current,
          dragMoveTarget.col,
          dragMoveTarget.row,
        );
      }
      isDraggingRef.current = false;
      setIsDraggingStroke(false);
      dragModeRef.current = null;
      dragMoveOriginRef.current = null;
      panStartRef.current = null;
      strokeSnapshotPushedRef.current = false;
      lastPaintedKeyRef.current = null;
      minimapDraggingRef.current = false;
      setDragMoveTarget(null);
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragMoveTarget, commitMoveTarget]);

  // Close secondary header menu on outside click
  useEffect(() => {
    if (!moreMenuOpen) return;
    const onDocDown = (e: PointerEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDocDown);
    return () => window.removeEventListener('pointerdown', onDocDown);
  }, [moreMenuOpen]);

  // Keyboard shortcuts
  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isPlayTesting) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closePlayTest();
        }
        return;
      }
      if (isTyping(e.target)) return;

      const lower = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && lower === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && lower === 's') {
        e.preventDefault();
        handleSaveNow();
        return;
      }

      if (e.key === ' ') {
        if (isFullscreen || hoverCell) {
          e.preventDefault();
          setSpacePanHeld(true);
        }
        return;
      }

      if (e.key === 'Escape') {
        if (settingsModalOpen) setSettingsModalOpen(false);
        else if (helpModalOpen) setHelpModalOpen(false);
        else if (selectedPlaced) setSelectedPlaced(null);
        else if (isFullscreen) {
          setIsFullscreen(false);
          onExitFullscreen?.();
        }
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedPlaced?.type === 'cell') {
        e.preventDefault();
        if (selectedPlaced.layer !== 'decor') {
          const group = getSpanGroupCells(tilemap, selectedPlaced.col, selectedPlaced.row);
          const colsToCheck = group.length > 0 ? group.map((c) => c.col) : [selectedPlaced.col];
          for (const gc of colsToCheck) {
            const supportedEnemy = findSupportedGroundEnemyAbove(
              tilemap,
              gc,
              selectedPlaced.row,
            );
            if (supportedEnemy) {
              soundFx.playError();
              showLimitNotice(
                `Марк: под наземным врагом нельзя убрать платформу — сначала убери или перенеси врага («${resolvePaletteItemTitle(supportedEnemy.ref, project.assets)}»).`,
              );
              return;
            }
          }
        }
        const erased = eraseTilemapCellByLayer(
          tilemap,
          selectedPlaced.col,
          selectedPlaced.row,
          selectedPlaced.layer,
        );
        if (erased.erasedLayer) {
          commitTilemapChange(erased.tilemap, true, 'Удалён элемент с сетки');
        }
        setSelectedPlaced(null);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (lower === 'v' || lower === 'м') setActiveTool('select');
      else if (lower === 'b' || lower === 'и') setActiveTool('brush');
      else if (lower === 'h' || lower === 'р') setActiveTool('hand');
      else if (lower === 'e' || lower === 'у') setActiveTool('erase');
      else if (lower === 's' || lower === 'ы') setActiveTool('spawn');
      else if (lower === 'f' || lower === 'а') setActiveTool('portal');
      else if (lower === 'g' || lower === 'п') setShowGrid((g) => !g);
      else if (e.key === '0') handleFitToScreen();
      else if (e.key === '-' || e.key === '_') handleZoomDelta(-1);
      else if (e.key === '=' || e.key === '+') handleZoomDelta(1);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') setSpacePanHeld(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    isPlayTesting,
    isFullscreen,
    hoverCell,
    selectedPlaced,
    settingsModalOpen,
    helpModalOpen,
    tilemap,
    commitTilemapChange,
    handleUndo,
    handleRedo,
    handleSaveNow,
    handleFitToScreen,
    handleZoomDelta,
  ]);

  // Sync viewport scroll metrics for Minimap frame
  const syncScrollMetrics = useCallback(() => {
    const el = canvasScrollRef.current;
    if (!el) return;
    setViewportScroll({
      scrollLeft: el.scrollLeft,
      scrollWidth: Math.max(el.scrollWidth, tilemap.cols * cellPx),
      clientWidth: el.clientWidth,
    });
  }, [tilemap.cols, cellPx]);

  useEffect(() => {
    syncScrollMetrics();
    const el = canvasScrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncScrollMetrics);
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncScrollMetrics, isFullscreen, cellPx]);

  const applyCellAction = useCallback(
    (
      col: number,
      row: number,
      modeOverride?: 'paint' | 'erase',
      isInitialDown = false,
    ) => {
      if (col < 0 || col >= tilemap.cols || row < 0 || row >= tilemap.rows) return;
      const effectiveTool: EditorTool = modeOverride
        ? modeOverride === 'paint'
          ? 'brush'
          : 'erase'
        : activeTool;

      if (effectiveTool === 'spawn') {
        if (tilemap.spawn.col === col && tilemap.spawn.row === row) return;
        soundFx.playClick();
        const cleanedCells = gameplayCells.filter((c) => !(c.col === col && c.row === row));
        const cleanedDecor = decorCells.filter((c) => !(c.col === col && c.row === row));
        commitTilemapChange(
          {
            ...tilemap,
            cells: cleanedCells,
            ...(cleanedDecor.length > 0 || tilemap.decorCells ? { decorCells: cleanedDecor } : {}),
            spawn: { col, row },
          },
          true,
          'Перенесён старт героя',
          `Уровень ${levelIndex + 1}: старт (${col + 1}, ${row + 1}).`,
        );
        return;
      }

      if (effectiveTool === 'portal') {
        if (tilemap.portal.col === col && tilemap.portal.row === row) return;
        soundFx.playClick();
        const cleanedCells = gameplayCells.filter((c) => !(c.col === col && c.row === row));
        const cleanedDecor = decorCells.filter((c) => !(c.col === col && c.row === row));
        const nextCols =
          freeBuildUnlocked && col >= tilemap.cols - 2 && tilemap.cols < maxLevelCols
            ? Math.min(maxLevelCols, tilemap.cols + 16)
            : tilemap.cols;
        commitTilemapChange(
          {
            ...tilemap,
            cols: nextCols,
            cells: cleanedCells,
            ...(cleanedDecor.length > 0 || tilemap.decorCells ? { decorCells: cleanedDecor } : {}),
            portal: { col, row },
          },
          true,
          'Перенесён портал финиша',
          `Уровень ${levelIndex + 1}: финиш (${col + 1}, ${row + 1}).`,
        );
        return;
      }

      const pushHistoryOnce = !strokeSnapshotPushedRef.current;
      strokeSnapshotPushedRef.current = true;

      if (effectiveTool === 'erase') {
        const fgAtTarget = foregroundCellMap.get(`${col},${row}`);
        if (fgAtTarget && resolveCellLayerKind(fgAtTarget) === 'solid') {
          const group = getSpanGroupCells(tilemap, col, row);
          const colsToCheck = group.length > 0 ? group.map((c) => c.col) : [col];
          for (const gc of colsToCheck) {
            const supportedEnemy = findSupportedGroundEnemyAbove(tilemap, gc, row);
            if (supportedEnemy) {
              soundFx.playError();
              showLimitNotice(
                `Марк: под наземным врагом нельзя убрать платформу — сначала убери или перенеси врага («${resolvePaletteItemTitle(supportedEnemy.ref, project.assets)}»).`,
              );
              return;
            }
          }
        }
        const erased = eraseTilemapCellByLayer(tilemap, col, row);
        if (!erased.erasedLayer) return;
        commitTilemapChange(erased.tilemap, pushHistoryOnce);
        if (selectedPlaced?.type === 'cell' && selectedPlaced.row === row) {
          const anchorMatch = fgAtTarget?.anchorCol ?? fgAtTarget?.col;
          if (selectedPlaced.col === col || (anchorMatch !== undefined && selectedPlaced.col === anchorMatch)) {
            setSelectedPlaced(null);
          }
        }
        return;
      }

      // Decor Brush (independent visual layer with support rules; never deletes gameplay objects)
      if (selectedBrush.kind === 'decor') {
        const resolvedPlacement =
          project.runnerGame.objectSettings?.[selectedBrush.ref]?.decorPlacement ??
          inferDefaultDecorPlacement(`${selectedBrush.ref} ${selectedBrush.title}`);
        const res = placeDecorCellOnTilemap(
          tilemap,
          {
            col,
            row,
            ref: selectedBrush.ref,
            category: 'decor',
            kind: 'decor',
            decorPlacement: resolvedPlacement,
          },
          selectedBrush.title,
        );
        if (!res.ok) {
          soundFx.playError();
          if (res.reason) showLimitNotice(res.reason);
          return;
        }
        if (!res.changed) return;
        setLimitNotice(null);
        commitTilemapChange(res.tilemap, pushHistoryOnce);
        return;
      }

      // Foreground Gameplay Brush (blocks, bonuses, hazards, enemies, springs, checkpoints)
      const requestedSpan =
        selectedBrush.kind === 'solid' && selectedBrush.brushSpanCols && selectedBrush.brushSpanCols > 1
          ? Math.min(3, Math.max(1, selectedBrush.brushSpanCols))
          : isInitialDown && selectedBrush.brushSpanCols
            ? selectedBrush.brushSpanCols
            : 1;
      if (!isInitialDown && selectedBrush.kind === 'solid' && (selectedBrush.brushSpanCols || 1) > 1) {
        return;
      }
      const isCohesiveMultiCell = selectedBrush.kind === 'solid' && requestedSpan > 1;
      const startCol = isCohesiveMultiCell
        ? Math.max(0, Math.min(col, tilemap.cols - requestedSpan))
        : col;
      const targetCols: number[] = [];
      for (let s = 0; s < requestedSpan; s++) {
        if (startCol + s < tilemap.cols) targetCols.push(startCol + s);
      }

      if (isCohesiveMultiCell) {
        const hitsStartOrFinish = targetCols.some(
          (tc) =>
            (tc === tilemap.spawn.col && row === tilemap.spawn.row) ||
            (tc === tilemap.portal.col && row === tilemap.portal.row),
        );
        if (hitsStartOrFinish) {
          soundFx.playError();
          showLimitNotice('Платформу нельзя поставить поверх точки старта или финиша.');
          return;
        }
      }

      const brushAssetMeta = project.assets.find((a) => `blob:${a.assetId}` === selectedBrush.ref);
      const baseCellTemplate: Omit<TilemapCell, 'col' | 'row' | 'spanCols' | 'anchorCol' | 'isSpanPart'> = {
        ref: selectedBrush.ref,
        category: selectedBrush.category,
        kind: selectedBrush.kind,
        ...(selectedBrush.defaultPlatformConfig
          ? { platformConfig: { ...selectedBrush.defaultPlatformConfig } }
          : {}),
        ...(selectedBrush.defaultHazardConfig
          ? { hazardConfig: { ...selectedBrush.defaultHazardConfig } }
          : {}),
        ...(brushAssetMeta?.platformSize ? { platformSize: brushAssetMeta.platformSize } : {}),
        ...(brushAssetMeta?.platformShape ? { platformShape: brushAssetMeta.platformShape } : {}),
        ...(brushAssetMeta?.platformMaterial
          ? { platformMaterial: brushAssetMeta.platformMaterial }
          : {}),
        ...(brushAssetMeta?.platformPlacementMode
          ? { platformPlacementMode: brushAssetMeta.platformPlacementMode }
          : {}),
      };

      let replacements: TilemapCell[] = [];
      let changed = false;

      if (isCohesiveMultiCell) {
        replacements = buildSpanPlatformCells({
          startCol,
          row,
          spanCols: targetCols.length,
          template: baseCellTemplate,
        });
        changed = targetCols.some((tc, idx) => {
          const prev = foregroundCellMap.get(`${tc},${row}`);
          return (
            !prev ||
            prev.ref !== selectedBrush.ref ||
            (prev.spanCols || 1) !== targetCols.length ||
            (prev.anchorCol ?? prev.col) !== startCol ||
            Boolean(prev.isSpanPart) !== (idx > 0)
          );
        });
      } else {
        for (const tc of targetCols) {
          if (
            (tc === tilemap.spawn.col && row === tilemap.spawn.row) ||
            (tc === tilemap.portal.col && row === tilemap.portal.row)
          ) {
            continue;
          }
          const prev = foregroundCellMap.get(`${tc},${row}`);
          if (
            !prev ||
            prev.ref !== selectedBrush.ref ||
            resolveTileKind(prev) !== selectedBrush.kind ||
            (prev.spanCols || 1) > 1
          ) {
            changed = true;
          }
          replacements.push({
            col: tc,
            row,
            ...baseCellTemplate,
          });
        }
      }

      if (replacements.length === 0) return;

      if (selectedBrush.kind === 'enemy') {
        const enemyCheck = canPlaceEnemyOnLevel(tilemap, targetCols, row, {
          levelIndex,
          isLesson2: simplifiedLesson2,
          freeBuildUnlocked,
          enemyRef: selectedBrush.ref,
          enemyProfile: project.runnerGame.objectSettings?.[selectedBrush.ref]?.enemyConfig,
        });
        if (!enemyCheck.allowed) {
          soundFx.playError();
          if (enemyCheck.reason) showLimitNotice(enemyCheck.reason);
          return;
        }
      }

      const nextTilemap = placeGameplayCellsOnTilemap(tilemap, replacements, targetCols, row);

      if (simplifiedLesson2 && !freeBuildUnlocked && selectedBrush.kind === 'hazard') {
        const nextHazardCount = nextTilemap.cells.filter(
          (c) => resolveTileKind(c) === 'hazard',
        ).length;
        if (nextHazardCount > 3) {
          showLimitNotice(
            'В Уроке 2 можно поставить до 3 простых преград — так первый уровень останется лёгким!',
          );
          return;
        }
      }

      if (
        !changed &&
        nextTilemap.cells.length === tilemap.cells.length &&
        (nextTilemap.decorCells?.length ?? 0) === (tilemap.decorCells?.length ?? 0)
      ) {
        return;
      }
      setLimitNotice(null);
      commitTilemapChange(nextTilemap, pushHistoryOnce);
    },
    [
      tilemap,
      activeTool,
      levelIndex,
      maxLevelCols,
      gameplayCells,
      decorCells,
      foregroundCellMap,
      selectedPlaced,
      selectedBrush,
      project.assets,
      project.runnerGame.objectSettings,
      commitTilemapChange,
      simplifiedLesson2,
      freeBuildUnlocked,
      showLimitNotice,
    ],
  );

  // Render interactive map Canvas (mirrored seamless background + seamless tiles + flush objects/hero/portal + grid + selection)
  const bgImageSrc = resolveSrcForRef(bgRef);
  const heroIdleRef = project.runnerGame.character.poses.idle;
  const portalRef = level.portalRef || PORTAL_PRESETS[0].ref;
  const effectiveCursorMode: EditorTool = spacePanHeld ? 'hand' : activeTool;

  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const totalW = tilemap.cols * cellPx;
    const totalH = tilemap.rows * cellPx;
    ctx.clearRect(0, 0, totalW, totalH);

    // 0. World background: continuous panoramic scroll or alternating horizontal mirror
    const bgImg = bgImageSrc ? getCachedCanvasImg(bgImageSrc) : null;
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
      const bgAspect = bgImg.naturalWidth / bgImg.naturalHeight;
      const isPanorama =
        level.backgroundScrollMode === 'panorama' ||
        (bgAspect >= 2.0 && level.backgroundScrollMode !== 'mirror');
      const tileW = Math.max(160, Math.round(bgAspect * totalH));
      const count = Math.ceil(totalW / tileW) + 1;
      for (let i = 0; i < count; i++) {
        const dx = i * tileW;
        ctx.save();
        if (!isPanorama && i % 2 === 1) {
          ctx.translate(dx + tileW, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(bgImg, 0, 0, tileW + 1, totalH);
        } else {
          ctx.drawImage(bgImg, dx, 0, tileW + 1, totalH);
        }
        ctx.restore();
      }
      const contrastVeil = resolveLevelBackgroundContrastVeil(level.backgroundContrast ?? 'softer');
      if (contrastVeil.alpha > 0) {
        ctx.fillStyle = contrastVeil.color;
        ctx.fillRect(0, 0, totalW, totalH);
      }
    }

    // 1. Optional Grid overlay
    if (showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      for (let c = 1; c < tilemap.cols; c++) {
        const gx = c * cellPx + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, totalH);
        ctx.stroke();
      }
      for (let r = 1; r < tilemap.rows; r++) {
        const gy = r * cellPx + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(totalW, gy);
        ctx.stroke();
      }
      // Subtle floor horizon band at row 10
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(0, 10 * cellPx + 0.5);
      ctx.lineTo(totalW, 10 * cellPx + 0.5);
      ctx.stroke();
      ctx.restore();
    }

    const unitScale = cellPx / 96;
    const objSettings = project.runnerGame.objectSettings ?? {};

    const drawSpriteFlush = (
      ref: string,
      x: number,
      y: number,
      w: number,
      h: number,
      anchorBottom: boolean,
      cropOpaque = true,
      visualCfg?: {
        visualScale?: number;
        visualOffsetX?: number;
        visualOffsetY?: number;
        surfaceOffsetPx?: number;
        globalAlpha?: number;
        maxScale?: number;
        minScale?: number;
      },
    ) => {
      const src = resolveSrcForRef(ref);
      const img = getCachedCanvasImg(src);
      if (!img || !img.complete || img.naturalWidth <= 0) return false;
      const bounds = cropOpaque
        ? getOpaqueBoundsForImg(img, imgBoundsCacheRef.current)
        : { sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight };
      const minS = visualCfg?.minScale ?? 0.5;
      const maxS = visualCfg?.maxScale ?? 1.8;
      const vScale = Math.max(minS, Math.min(maxS, visualCfg?.visualScale ?? 1));
      const vOffX = (visualCfg?.visualOffsetX ?? 0) * unitScale;
      const vOffY = ((visualCfg?.visualOffsetY ?? 0) + (visualCfg?.surfaceOffsetPx ?? 0)) * unitScale;
      const scale = Math.min(w / Math.max(1, bounds.sw), h / Math.max(1, bounds.sh)) * vScale;
      const dw = bounds.sw * scale;
      const dh = bounds.sh * scale;
      const dx = x + (w - dw) / 2 + vOffX;
      const dy = (anchorBottom ? y + h - dh : y + (h - dh) / 2) + vOffY;
      ctx.save();
      if (typeof visualCfg?.globalAlpha === 'number') {
        ctx.globalAlpha = visualCfg.globalAlpha;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, bounds.sx, bounds.sy, bounds.sw, bounds.sh, dx, dy, dw, dh);
      ctx.restore();
      return true;
    };

    const resolveDecorPlacementForCell = (c: TilemapCell) =>
      c.decorPlacement ?? objSettings[c.ref]?.decorPlacement ?? inferDefaultDecorPlacement(c.ref);

    // 2A. Background Decor pass (behind solid terrain & platforms, bottom-anchored to match runtime)
    for (const c of decorCells) {
      if (resolveDecorPlacementForCell(c) !== 'background') continue;
      const os = objSettings[c.ref];
      drawSpriteFlush(c.ref, c.col * cellPx, c.row * cellPx, cellPx, cellPx, true, true, {
        visualScale: os?.visualScale,
        visualOffsetX: os?.visualOffsetX,
        visualOffsetY: os?.visualOffsetY,
        surfaceOffsetPx: os?.surfaceOffsetPx,
        globalAlpha: 0.88,
        minScale: DECOR_TRANSFORM_LIMITS.minScale,
        maxScale: DECOR_TRANSFORM_LIMITS.maxScale,
      });
    }

    // 3. Solid terrain & platforms (neighbor-aware seamless flat-top 2D tiles & organic clouds)
    const getMovingSig = (cell: TilemapCell) => {
      const pType = resolveCellPlatformType(cell);
      if (pType !== 'moving') return '';
      const cfg = cell.platformConfig;
      const dirMode =
        cfg?.direction === 'horizontal' || cfg?.direction === 'left' || cfg?.direction === 'right'
          ? 'horizontal'
          : 'vertical';
      const rawDir = cfg?.direction || (dirMode === 'vertical' ? 'vertical' : 'right');
      return `${dirMode}:${rawDir}`;
    };

    const matchesSolidNeighbor = (base: TilemapCell, neighborCol: number, neighborRow: number) => {
      const nc = solidCellMap.get(`${neighborCol},${neighborRow}`);
      if (!nc) return false;
      if (isCloudTileRef(base.ref) !== isCloudTileRef(nc.ref)) return false;
      const baseMoving = getMovingSig(base);
      const nMoving = getMovingSig(nc);
      if (baseMoving || nMoving) {
        return baseMoving !== '' && baseMoving === nMoving;
      }
      return true;
    };

    for (const c of gameplayCells) {
      if (resolveTileKind(c) !== 'solid') continue;
      if (c.isSpanPart) continue;
      const spanCols = Math.max(1, Math.min(3, c.spanCols || 1));
      const x = c.col * cellPx;
      const y = c.row * cellPx;
      const pSet = objSettings[c.ref];
      const pVisScale = Math.max(0.5, Math.min(1.8, pSet?.visualScale ?? 1));
      const pOffX = (pSet?.visualOffsetX ?? 0) * unitScale;
      const pOffY = ((pSet?.surfaceOffsetPx ?? 0) + (pSet?.visualOffsetY ?? 0)) * unitScale;

      if (spanCols > 1 && isCloudTileRef(c.ref)) {
        for (let sc = 0; sc < spanCols; sc++) {
          const segCol = c.col + sc;
          drawModularTileCell(
            ctx,
            x + sc * cellPx,
            y,
            cellPx,
            cellPx,
            c.ref,
            {
              top: matchesSolidNeighbor(c, segCol, c.row - 1),
              bottom: matchesSolidNeighbor(c, segCol, c.row + 1),
              left: sc === 0 ? matchesSolidNeighbor(c, c.col - 1, c.row) : true,
              right: sc === spanCols - 1 ? matchesSolidNeighbor(c, c.col + spanCols, c.row) : true,
            },
            { drawMovingBadge: false, colHint: segCol },
          );
        }
      } else if (spanCols > 1) {
        const spanW = spanCols * cellPx;
        const src = resolveSrcForRef(c.ref);
        const img = getCachedCanvasImg(src);
        if (img && img.complete && img.naturalWidth > 0) {
          const b = getOpaqueBoundsForImg(img, imgBoundsCacheRef.current);
          const fit = computeProportionalPlatformFit(b.sw, b.sh, spanW, cellPx);
          const drawW = fit.drawW * pVisScale;
          const drawH = fit.drawH * pVisScale;
          const drawX = x + (spanW - drawW) / 2 + pOffX;
          const drawY = y + pOffY;
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(
            img,
            b.sx,
            b.sy,
            b.sw,
            b.sh,
            drawX,
            drawY,
            drawW + 0.6,
            drawH,
          );
          ctx.restore();
        } else {
          ctx.fillStyle = '#3E6B48';
          ctx.fillRect(x, y, spanW + 0.6, cellPx + 0.6);
        }
      } else {
        const nTop = matchesSolidNeighbor(c, c.col, c.row - 1);
        const nBottom = matchesSolidNeighbor(c, c.col, c.row + 1);
        const nLeft = matchesSolidNeighbor(c, c.col - 1, c.row);
        const nRight = matchesSolidNeighbor(c, c.col + 1, c.row);
        const drewModular = drawModularTileCell(
          ctx,
          x,
          y,
          cellPx,
          cellPx,
          c.ref,
          {
            top: nTop,
            bottom: nBottom,
            left: nLeft,
            right: nRight,
          },
          { drawMovingBadge: false, colHint: c.col },
        );
        if (!drewModular) {
          const src = resolveSrcForRef(c.ref);
          const img = getCachedCanvasImg(src);
          if (img && img.complete && img.naturalWidth > 0) {
            const b = getOpaqueBoundsForImg(img, imgBoundsCacheRef.current);
            const fit = computeProportionalPlatformFit(b.sw, b.sh, cellPx, cellPx);
            const drawW = fit.drawW * pVisScale;
            const drawH = fit.drawH * pVisScale;
            const drawX = x + (cellPx - drawW) / 2 + pOffX;
            const drawY = y + pOffY;
            ctx.drawImage(
              img,
              b.sx,
              b.sy,
              b.sw,
              b.sh,
              drawX,
              drawY,
              drawW + 0.6,
              drawH + 0.6,
            );
          } else {
            ctx.fillStyle = '#3E6B48';
            ctx.fillRect(x, y, cellPx + 0.6, cellPx + 0.6);
          }
        }
      }
      const nTop = spanCols > 1 ? false : matchesSolidNeighbor(c, c.col, c.row - 1);
      const nLeft = spanCols > 1 ? false : matchesSolidNeighbor(c, c.col - 1, c.row);

      const pType = resolveCellPlatformType(c);
      if (pType !== 'normal') {
        const showMovingBadge = pType !== 'moving' || (!nLeft && !nTop);
        if (showMovingBadge) {
          const mSig = getMovingSig(c);
          const badgeGlyph =
            pType === 'moving'
              ? mSig.startsWith('vertical:')
                ? '↕'
                : '↔'
              : pType === 'breakable'
                ? '✕'
                : pType === 'disappearing'
                  ? '◌'
                  : pType === 'slippery'
                    ? '❄'
                    : pType === 'sticky'
                      ? '●'
                      : '▲';
          const badgeColor =
            pType === 'moving'
              ? '#0EA5E9'
              : pType === 'breakable'
                ? '#F97316'
                : pType === 'disappearing'
                  ? '#F59E0B'
                  : pType === 'slippery'
                    ? '#38BDF8'
                    : pType === 'sticky'
                      ? '#A855F7'
                      : '#10B981';
          ctx.save();
          ctx.fillStyle = 'rgba(11, 18, 24, 0.85)';
          ctx.fillRect(x + 2, y + 2, 13, 13);
          ctx.strokeStyle = badgeColor;
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x + 2, y + 2, 13, 13);
          ctx.fillStyle = badgeColor;
          ctx.font = '800 9px Onest, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeGlyph, x + 8.5, y + 8.5);
          ctx.restore();
        }
      }
    }

    // 3.5 Ground, Platform & Floating Decor pass (honors decorPlacement & full-range visual transforms)
    for (const c of decorCells) {
      const dPlacement = resolveDecorPlacementForCell(c);
      if (dPlacement === 'background') continue;
      const os = objSettings[c.ref];
      const isFloating = dPlacement === 'floating';
      drawSpriteFlush(
        c.ref,
        c.col * cellPx,
        c.row * cellPx,
        cellPx,
        cellPx,
        !isFloating,
        true,
        {
          visualScale: os?.visualScale,
          visualOffsetX: os?.visualOffsetX,
          visualOffsetY: os?.visualOffsetY,
          surfaceOffsetPx: os?.surfaceOffsetPx,
          minScale: DECOR_TRANSFORM_LIMITS.minScale,
          maxScale: DECOR_TRANSFORM_LIMITS.maxScale,
        },
      );
    }

    // 4. Collectibles, Hazards, Enemies, Springs, Checkpoints
    for (const c of gameplayCells) {
      const kind = resolveTileKind(c);
      if (kind === 'solid' || kind === 'decor') continue;
      const x = c.col * cellPx;
      const y = c.row * cellPx;
      const os = objSettings[c.ref];
      const visCfg = os
        ? {
            visualScale: os.visualScale,
            visualOffsetX: os.visualOffsetX,
            visualOffsetY: os.visualOffsetY,
          }
        : undefined;
      if (kind === 'collectible') {
        const pad = Math.round(cellPx * 0.2);
        drawSpriteFlush(c.ref, x + pad, y + pad, cellPx - pad * 2, cellPx - pad * 2, false, true, visCfg);
      } else if (kind === 'enemy') {
        const caps = getEnemyCapabilities(c.ref, c.enemyConfig);
        const isFlyer = caps.canFly;
        const sizeBoost = caps.movementType === 'boss' ? 1.62 : 1.36;
        const drawW = Math.round(cellPx * sizeBoost);
        const drawH = Math.round(cellPx * sizeBoost);
        const drawX = x + (cellPx - drawW) / 2;
        const drawY = isFlyer ? y + (cellPx - drawH) / 2 : y + cellPx - drawH;
        drawSpriteFlush(c.ref, drawX, drawY, drawW, drawH, !isFlyer, true, visCfg);
      } else {
        drawSpriteFlush(c.ref, x + 2, y + 2, cellPx - 4, cellPx - 2, true, true, visCfg);
        if (kind === 'checkpoint') {
          ctx.save();
          ctx.fillStyle = '#0F766E';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1;
          ctx.fillRect(x + cellPx - 20, y + 1, 19, 11);
          ctx.strokeRect(x + cellPx - 20, y + 1, 19, 11);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 7px Onest, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('ЧК', x + cellPx - 10.5, y + 9);
          ctx.restore();
        }
      }
    }

    // 5. Spawn Hero (green Start marker + boots flush at (spawn.row + 1) * cellPx)
    {
      const sx = tilemap.spawn.col * cellPx;
      const sy = tilemap.spawn.row * cellPx;
      ctx.save();
      const sGrad = ctx.createRadialGradient(
        sx + cellPx / 2,
        sy + cellPx * 0.55,
        4,
        sx + cellPx / 2,
        sy + cellPx * 0.55,
        cellPx * 0.85,
      );
      sGrad.addColorStop(0, 'rgba(16, 185, 129, 0.32)');
      sGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = sGrad;
      ctx.beginPath();
      ctx.arc(sx + cellPx / 2, sy + cellPx * 0.55, cellPx * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.88)';
      ctx.fillRect(sx + 4, sy + cellPx - 4, cellPx - 8, 4);
      ctx.restore();

      const charCfg = project.runnerGame.character;
      const resolvedHeroGp = resolveEffectiveHeroConfig(project, levelIndex);
      const heroScale = Math.max(0.6, Math.min(1.8, charCfg.scale ?? 1));
      const heroBaseY = charCfg.baselineOffset ?? charCfg.spriteSettings?.offsetY ?? 0;
      const heroOffX = charCfg.spriteSettings?.offsetX ?? 0;
      const heroBoxH = cellPx * resolvedHeroGp.heightCells * 1.06 * heroScale;
      const heroBoxW = Math.max(
        cellPx * resolvedHeroGp.widthCells * 1.48 * heroScale,
        heroBoxH * 1.02,
      );
      const drewHero = drawSpriteFlush(
        heroIdleRef,
        sx + (cellPx - heroBoxW) / 2,
        sy + cellPx - heroBoxH,
        heroBoxW,
        heroBoxH,
        true,
        true,
        {
          visualOffsetX: heroOffX,
          visualOffsetY: heroBaseY,
        },
      );
      if (!drewHero) {
        ctx.fillStyle = '#10B981';
        ctx.fillRect(sx + cellPx * 0.25, sy + 2, cellPx * 0.5, cellPx - 2);
      }
      ctx.save();
      ctx.fillStyle = '#059669';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.fillRect(sx + 1, sy - 2, Math.max(34, cellPx - 2), 14);
      ctx.strokeRect(sx + 1, sy - 2, Math.max(34, cellPx - 2), 14);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 8px Onest, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('СТАРТ', sx + Math.max(34, cellPx - 2) / 2 + 1, sy + 8);
      ctx.restore();
    }

    // 6. Yellow Finish Beacon (unmistakably distinct from decor, base flush at (portal.row + 1) * cellPx)
    {
      const px = tilemap.portal.col * cellPx;
      const py = tilemap.portal.row * cellPx;
      const pBoxW = cellPx * 1.35;
      const pBoxH = cellPx * 1.7;
      ctx.save();
      const grad = ctx.createRadialGradient(
        px + cellPx / 2,
        py + cellPx * 0.35,
        4,
        px + cellPx / 2,
        py + cellPx * 0.35,
        cellPx * 1.1,
      );
      grad.addColorStop(0, 'rgba(250, 204, 21, 0.72)');
      grad.addColorStop(0.55, 'rgba(245, 158, 11, 0.32)');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px + cellPx / 2, py + cellPx * 0.35, cellPx * 1.1, 0, Math.PI * 2);
      ctx.fill();

      // Golden beacon ring + pedestal line
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(px + cellPx / 2, py + cellPx * 0.42, cellPx * 0.42, cellPx * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(px + 3, py + cellPx - 5, cellPx - 6, 5);
      ctx.restore();

      const drewPortal = drawSpriteFlush(
        portalRef,
        px + (cellPx - pBoxW) / 2,
        py + cellPx - pBoxH,
        pBoxW,
        pBoxH,
        true,
      );
      if (!drewPortal) {
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.ellipse(px + cellPx / 2, py + cellPx * 0.42, cellPx * 0.35, cellPx * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.5;
      ctx.fillRect(px + 1, py - 2, Math.max(36, cellPx - 2), 14);
      ctx.strokeRect(px + 1, py - 2, Math.max(36, cellPx - 2), 14);
      ctx.fillStyle = '#1E293B';
      ctx.font = '800 8px Onest, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ФИНИШ', px + Math.max(36, cellPx - 2) / 2 + 1, py + 8);
      ctx.restore();
    }

    // 7. Hover / Selected / Drag-move overlays
    if (hoverCell && effectiveCursorMode === 'brush') {
      const span = Math.max(1, Math.min(3, selectedBrush.brushSpanCols || 1));
      const startCol =
        selectedBrush.kind === 'solid' && span > 1
          ? Math.max(0, Math.min(hoverCell.col, tilemap.cols - span))
          : hoverCell.col;
      const clampedSpan = Math.min(span, tilemap.cols - startCol);
      ctx.save();
      ctx.globalAlpha = 0.62;
      if (selectedBrush.kind === 'solid' && span > 1) {
        const hx = startCol * cellPx;
        const hy = hoverCell.row * cellPx;
        const spanW = clampedSpan * cellPx;
        const src = resolveSrcForRef(selectedBrush.ref);
        const img = getCachedCanvasImg(src);
        if (img && img.complete && img.naturalWidth > 0) {
          const b = getOpaqueBoundsForImg(img, imgBoundsCacheRef.current);
          const fit = computeProportionalPlatformFit(b.sw, b.sh, spanW, cellPx);
          ctx.drawImage(
            img,
            b.sx,
            b.sy,
            b.sw,
            b.sh,
            hx + fit.offsetX,
            hy + fit.offsetY,
            fit.drawW,
            fit.drawH,
          );
        } else {
          ctx.fillStyle = '#0F766E';
          ctx.fillRect(hx + 1, hy + 1, spanW - 2, cellPx - 2);
        }
      } else {
        for (let s = 0; s < clampedSpan; s++) {
          const hc = startCol + s;
          const hx = hc * cellPx;
          const hy = hoverCell.row * cellPx;
          if (selectedBrush.kind === 'solid' && isModularTileRef(selectedBrush.ref)) {
            drawModularTileCell(ctx, hx, hy, cellPx, cellPx, selectedBrush.ref, {
              top: false,
              bottom: false,
              left: s > 0,
              right: s < clampedSpan - 1,
            });
          } else {
            drawSpriteFlush(
              selectedBrush.ref,
              hx + 2,
              hy + 2,
              cellPx - 4,
              cellPx - 2,
              selectedBrush.kind !== 'collectible',
            );
          }
        }
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        startCol * cellPx + 1,
        hoverCell.row * cellPx + 1,
        clampedSpan * cellPx - 2,
        cellPx - 2,
      );
      ctx.restore();
    } else if (hoverCell && effectiveCursorMode === 'select') {
      const fgHover = foregroundCellMap.get(`${hoverCell.col},${hoverCell.row}`);
      const isHoverObj =
        (hoverCell.col === tilemap.spawn.col && hoverCell.row === tilemap.spawn.row) ||
        (hoverCell.col === tilemap.portal.col && hoverCell.row === tilemap.portal.row) ||
        cellMap.has(`${hoverCell.col},${hoverCell.row}`);
      if (isHoverObj) {
        const hoverSpan = fgHover && (fgHover.spanCols || 1) > 1 ? Math.max(1, fgHover.spanCols || 1) : 1;
        const hoverStartCol = fgHover && hoverSpan > 1 ? (fgHover.anchorCol ?? fgHover.col) : hoverCell.col;
        const hx = hoverStartCol * cellPx;
        const hy = hoverCell.row * cellPx;
        const hw = hoverSpan * cellPx;
        ctx.save();
        ctx.fillStyle = 'rgba(32, 181, 167, 0.16)';
        ctx.fillRect(hx + 1, hy + 1, hw - 2, cellPx - 2);
        ctx.strokeStyle = '#20B5A7';
        ctx.lineWidth = 2;
        ctx.strokeRect(hx + 1.5, hy + 1.5, hw - 3, cellPx - 3);
        ctx.restore();
      }
    } else if (hoverCell && effectiveCursorMode === 'erase') {
      const fgHover = foregroundCellMap.get(`${hoverCell.col},${hoverCell.row}`);
      const hoverSpan = fgHover && (fgHover.spanCols || 1) > 1 ? Math.max(1, fgHover.spanCols || 1) : 1;
      const hoverStartCol = fgHover && hoverSpan > 1 ? (fgHover.anchorCol ?? fgHover.col) : hoverCell.col;
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.fillRect(hoverStartCol * cellPx + 1, hoverCell.row * cellPx + 1, hoverSpan * cellPx - 2, cellPx - 2);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(hoverStartCol * cellPx + 1, hoverCell.row * cellPx + 1, hoverSpan * cellPx - 2, cellPx - 2);
      ctx.restore();
    } else if (hoverCell && (effectiveCursorMode === 'spawn' || effectiveCursorMode === 'portal')) {
      ctx.save();
      ctx.strokeStyle = effectiveCursorMode === 'spawn' ? '#10B981' : '#F59E0B';
      ctx.lineWidth = 2;
      ctx.strokeRect(hoverCell.col * cellPx + 1, hoverCell.row * cellPx + 1, cellPx - 2, cellPx - 2);
      ctx.restore();
    }

    if (selectedPlaced) {
      const selFg =
        selectedPlaced.type === 'cell' && selectedPlaced.layer !== 'decor'
          ? foregroundCellMap.get(`${selectedPlaced.col},${selectedPlaced.row}`)
          : undefined;
      const selSpan = selFg && (selFg.spanCols || 1) > 1 ? Math.max(1, selFg.spanCols || 1) : 1;
      const sc =
        selectedPlaced.type === 'spawn'
          ? tilemap.spawn.col
          : selectedPlaced.type === 'portal'
            ? tilemap.portal.col
            : selFg && selSpan > 1
              ? (selFg.anchorCol ?? selFg.col)
              : selectedPlaced.col;
      const sr =
        selectedPlaced.type === 'spawn'
          ? tilemap.spawn.row
          : selectedPlaced.type === 'portal'
            ? tilemap.portal.row
            : selectedPlaced.row;
      const sx = sc * cellPx;
      const sy = sr * cellPx;
      const sw = selSpan * cellPx;
      ctx.save();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
      ctx.fillRect(sx + 1, sy + 1, sw - 2, cellPx - 2);
      ctx.strokeStyle = '#0EA5E9';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(sx + 1.5, sy + 1.5, sw - 3, cellPx - 3);
      // Corner selection handles
      const handleSize = 6;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 1.5;
      for (const [hx, hy] of [
        [sx - 1, sy - 1],
        [sx + sw - handleSize + 1, sy - 1],
        [sx - 1, sy + cellPx - handleSize + 1],
        [sx + sw - handleSize + 1, sy + cellPx - handleSize + 1],
      ]) {
        ctx.fillRect(hx, hy, handleSize, handleSize);
        ctx.strokeRect(hx, hy, handleSize, handleSize);
      }
      ctx.restore();
    }

    if (dragMoveTarget && dragMoveOriginRef.current) {
      const origin = dragMoveOriginRef.current;
      const movingCell =
        origin.type === 'cell'
          ? origin.layer === 'decor'
            ? decorCellMap.get(`${origin.col},${origin.row}`)
            : foregroundCellMap.get(`${origin.col},${origin.row}`) ??
              decorCellMap.get(`${origin.col},${origin.row}`)
          : undefined;
      const moveSpan =
        movingCell && origin.type === 'cell' && origin.layer !== 'decor' && (movingCell.spanCols || 1) > 1
          ? Math.max(1, Math.min(3, movingCell.spanCols || 1))
          : 1;
      const clampedMoveCol =
        moveSpan > 1
          ? Math.max(0, Math.min(dragMoveTarget.col, tilemap.cols - moveSpan))
          : dragMoveTarget.col;
      const dx = clampedMoveCol * cellPx;
      const dy = dragMoveTarget.row * cellPx;
      const dw = moveSpan * cellPx;
      ctx.save();
      ctx.globalAlpha = 0.7;
      if (origin.type === 'spawn') {
        drawSpriteFlush(heroIdleRef, dx + 2, dy + 2, cellPx - 4, cellPx - 2, true);
      } else if (origin.type === 'portal') {
        drawSpriteFlush(portalRef, dx + 2, dy + 2, cellPx - 4, cellPx - 2, true);
      } else if (movingCell) {
        if (resolveTileKind(movingCell) === 'solid' && moveSpan > 1) {
          const src = resolveSrcForRef(movingCell.ref);
          const img = getCachedCanvasImg(src);
          if (img && img.complete && img.naturalWidth > 0) {
            const b = getOpaqueBoundsForImg(img, imgBoundsCacheRef.current);
            const fit = computeProportionalPlatformFit(b.sw, b.sh, dw, cellPx);
            ctx.drawImage(
              img,
              b.sx,
              b.sy,
              b.sw,
              b.sh,
              dx + fit.offsetX,
              dy + fit.offsetY,
              fit.drawW,
              fit.drawH,
            );
          } else {
            ctx.fillStyle = '#0F766E';
            ctx.fillRect(dx + 1, dy + 1, dw - 2, cellPx - 2);
          }
        } else if (resolveTileKind(movingCell) === 'solid' && isModularTileRef(movingCell.ref)) {
          drawModularTileCell(ctx, dx, dy, cellPx, cellPx, movingCell.ref, {
            top: false,
            bottom: false,
            left: false,
            right: false,
          });
        } else {
          drawSpriteFlush(
            movingCell.ref,
            dx + 2,
            dy + 2,
            cellPx - 4,
            cellPx - 2,
            resolveTileKind(movingCell) !== 'collectible',
          );
        }
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#F59E0B';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2.5;
      ctx.strokeRect(dx + 1.5, dy + 1.5, dw - 3, cellPx - 3);
      ctx.restore();
    }
  }, [
    tilemap,
    decorCells,
    gameplayCells,
    cellPx,
    showGrid,
    solidCellMap,
    cellMap,
    foregroundCellMap,
    decorCellMap,
    heroIdleRef,
    portalRef,
    hoverCell,
    effectiveCursorMode,
    selectedBrush,
    selectedPlaced,
    dragMoveTarget,
    resolveSrcForRef,
    getCachedCanvasImg,
    imgDrawTick,
    bgImageSrc,
    level.backgroundContrast,
    level.backgroundScrollMode,
    project.runnerGame.objectSettings,
    project.runnerGame.character.scale,
    project.runnerGame.character.baselineOffset,
    project.runnerGame.character.spriteSettings,
  ]);

  // Render live Minimap canvas
  useEffect(() => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cw = w / tilemap.cols;
    const ch = h / tilemap.rows;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B131B';
    ctx.fillRect(0, 0, w, h);

    // Subtle ground horizon band
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(0, 10 * ch, w, 2 * ch);

    for (const c of decorCells) {
      ctx.fillStyle = '#64748B';
      ctx.fillRect(c.col * cw, c.row * ch, Math.max(2, cw), Math.max(2, ch));
    }

    for (const c of gameplayCells) {
      const kind = resolveTileKind(c);
      ctx.fillStyle =
        kind === 'solid'
          ? c.ref.includes('ice')
            ? '#38BDF8'
            : c.ref.includes('wood') || c.ref.includes('plat-long')
              ? '#D97706'
              : '#4ADE80'
          : kind === 'collectible' || kind === 'spring' || kind === 'checkpoint'
            ? '#FBBF24'
            : kind === 'hazard'
              ? '#EF4444'
              : kind === 'enemy'
                ? '#C084FC'
                : '#64748B';
      ctx.fillRect(c.col * cw, c.row * ch, Math.max(2, cw), Math.max(2, ch));
    }

    // Spawn marker
    ctx.fillStyle = '#22D3EE';
    ctx.fillRect(tilemap.spawn.col * cw, tilemap.spawn.row * ch, Math.max(3, cw * 1.2), Math.max(3, ch * 1.2));

    // Portal marker
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(tilemap.portal.col * cw, tilemap.portal.row * ch, Math.max(3, cw * 1.2), Math.max(3, ch * 1.2));

    // Viewport indicator rectangle (white/amber Pixel style)
    const totalW = Math.max(1, viewportScroll.scrollWidth);
    const viewX = (viewportScroll.scrollLeft / totalW) * w;
    const viewW = Math.max(18, Math.min(w, (viewportScroll.clientWidth / totalW) * w));
    const clampedX = Math.min(w - viewW, Math.max(0.5, viewX));
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.fillRect(clampedX, 1, viewW - 1, h - 2);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(clampedX, 1, viewW - 1, h - 2);
  }, [tilemap, viewportScroll]);

  const panFromMinimapPointer = (clientX: number) => {
    const mini = minimapCanvasRef.current;
    const scroller = canvasScrollRef.current;
    if (!mini || !scroller) return;
    const rect = mini.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetCenter = ratio * scroller.scrollWidth;
    scroller.scrollLeft = Math.max(0, targetCenter - scroller.clientWidth / 2);
  };

  const getCellFromCanvasPointer = (clientX: number, clientY: number) => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const col = Math.floor((clientX - rect.left) / cellPx);
    const row = Math.floor((clientY - rect.top) / cellPx);
    if (col < 0 || col >= tilemap.cols || row < 0 || row >= tilemap.rows) return null;
    return { col, row };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || effectiveCursorMode === 'hand') {
      e.preventDefault();
      if (!canvasScrollRef.current) return;
      isDraggingRef.current = true;
      dragModeRef.current = 'pan';
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        scrollLeft: canvasScrollRef.current.scrollLeft,
        scrollTop: canvasScrollRef.current.scrollTop,
      };
      return;
    }

    const pos = getCellFromCanvasPointer(e.clientX, e.clientY);
    if (!pos) return;
    e.preventDefault();

    const { col, row } = pos;
    const rightBtn = e.button === 2;
    if (rightBtn) {
      isDraggingRef.current = true;
      setIsDraggingStroke(true);
      dragModeRef.current = 'erase';
      strokeSnapshotPushedRef.current = false;
      lastPaintedKeyRef.current = `${col},${row}`;
      applyCellAction(col, row, 'erase', true);
      return;
    }

    const isSpawn = tilemap.spawn.col === col && tilemap.spawn.row === row;
    const isPortal = tilemap.portal.col === col && tilemap.portal.row === row;
    const fgCell = foregroundCellMap.get(`${col},${row}`);
    const bgDecorCell = decorCellMap.get(`${col},${row}`);
    const pickedLayer: 'foreground' | 'decor' | undefined = fgCell
      ? 'foreground'
      : bgDecorCell
        ? 'decor'
        : undefined;
    const cell = fgCell ?? bgDecorCell;

    if (effectiveCursorMode === 'select') {
      if (isSpawn) {
        const origin: SelectedPlacedTarget = { type: 'spawn' };
        setSelectedPlaced(origin);
        dragMoveOriginRef.current = origin;
        dragModeRef.current = 'move';
        isDraggingRef.current = true;
        setIsDraggingStroke(true);
        setDragMoveTarget({ col, row });
      } else if (isPortal) {
        const origin: SelectedPlacedTarget = { type: 'portal' };
        setSelectedPlaced(origin);
        dragMoveOriginRef.current = origin;
        dragModeRef.current = 'move';
        isDraggingRef.current = true;
        setIsDraggingStroke(true);
        setDragMoveTarget({ col, row });
      } else if (cell) {
        const anchorCol =
          pickedLayer === 'foreground' && (cell.spanCols || 1) > 1
            ? (cell.anchorCol ?? col)
            : col;
        const origin: SelectedPlacedTarget = {
          type: 'cell',
          col: anchorCol,
          row,
          layer: pickedLayer,
        };
        setSelectedPlaced(origin);
        dragMoveOriginRef.current = origin;
        dragModeRef.current = 'move';
        isDraggingRef.current = true;
        setIsDraggingStroke(true);
        setDragMoveTarget({ col: anchorCol, row });
      } else {
        setSelectedPlaced(null);
      }
      return;
    }

    if (effectiveCursorMode === 'spawn' || effectiveCursorMode === 'portal') {
      applyCellAction(col, row, undefined, true);
      return;
    }

    const mode = effectiveCursorMode === 'erase' ? 'erase' : 'paint';
    isDraggingRef.current = true;
    setIsDraggingStroke(true);
    dragModeRef.current = mode;
    strokeSnapshotPushedRef.current = false;
    lastPaintedKeyRef.current = `${col},${row}`;
    applyCellAction(col, row, mode, true);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = getCellFromCanvasPointer(e.clientX, e.clientY);
    setHoverCell(pos);
    if (!pos || !isDraggingRef.current) return;
    if (dragModeRef.current === 'move') {
      setDragMoveTarget(pos);
      return;
    }
    if (dragModeRef.current === 'paint' || dragModeRef.current === 'erase') {
      const k = `${pos.col},${pos.row}`;
      if (lastPaintedKeyRef.current === k) return;
      lastPaintedKeyRef.current = k;
      applyCellAction(pos.col, pos.row, dragModeRef.current, false);
    }
  };

  const applyDifficultyPreset = (presetId: PlatformerDifficultyPreset) => {
    soundFx.playClick();
    const p = PLATFORMER_PRESETS[presetId];
    commitTilemapChange(
      {
        ...tilemap,
        difficultyPreset: presetId,
        moveSpeedPxSec: p.moveSpeedPxSec,
        jumpVelocityPxSec: p.jumpVelocityPxSec,
        animFps: p.animFps,
      },
      true,
      `Баланс: ${p.label}`,
      `Скорость ${p.moveSpeedPxSec} px/с, прыжок ${p.jumpVelocityPxSec} px/с.`,
    );
  };

  const handleLoadSampleTemplate = () => {
    soundFx.playSuccess();
    const preset = tilemap.difficultyPreset || 'easy';
    const nextMap = buildDefaultPlatformerTilemap(activeThemeId, preset, {
      collectibleRef: level.collectibleRefs[0],
      hazardRef: level.obstacleRefs[0],
      enemyRef: level.enemyRefs?.[0],
    });
    commitTilemapChange(
      nextMap,
      true,
      'Загружен готовый маршрут (пример)',
      `Уровень ${levelIndex + 1} обновлён по примеру.`,
    );
    setConfirmTemplate(false);
  };

  const handleClearLevel = () => {
    soundFx.playClick();
    const nextMap = buildStarterManualPlatformerTilemap(
      activeThemeId,
      tilemap.difficultyPreset || 'easy',
    );
    commitTilemapChange(
      nextMap,
      true,
      'Уровень сброшен к стартовому маршруту',
      'Восстановлен стартовый маршрут уровня.',
    );
    setConfirmClear(false);
    setSelectedPlaced(null);
  };

  const handleCustomUpload = async (file: File) => {
    if (!onUploadCustomTile || !file.type.startsWith('image/')) return;
    setUploadingTile(true);
    try {
      const targetCategory: TileCategory =
        uploadRole === 'block' ? 'platform' : uploadRole === 'decor' ? 'decor' : 'object';
      const targetPurpose: AssetPurpose =
        uploadRole === 'block' || uploadRole === 'decor'
          ? 'other'
          : uploadRole === 'collectible'
            ? 'collectible'
            : uploadRole === 'enemy'
              ? 'enemy'
              : 'hazard';

      const ref = await onUploadCustomTile(file, targetCategory, targetPurpose);
      if (ref) {
        const cleanTitle = file.name.replace(/\.[^.]+$/, '') || 'Мой элемент';
        const kind: NonNullable<TilemapCell['kind']> =
          uploadRole === 'block'
            ? 'solid'
            : uploadRole === 'decor'
              ? 'decor'
              : uploadRole === 'collectible'
                ? 'collectible'
                : uploadRole === 'enemy'
                  ? 'enemy'
                  : 'hazard';
        setSelectedBrush({
          ref,
          category: targetCategory,
          kind,
          title: cleanTitle,
        });
        setActiveTab(
          kind === 'solid'
            ? 'blocks'
            : kind === 'decor'
              ? 'decor'
              : kind === 'collectible'
                ? 'bonuses'
                : kind === 'enemy'
                  ? 'enemies'
                  : 'hazards',
        );
        setActiveTool('brush');
      }
    } finally {
      setUploadingTile(false);
    }
  };

  const handleLevelBackgroundUpload = async (file: File) => {
    setBgUploadError(null);
    setUploadingBg(true);
    try {
      const res = await uploadAndAssignLevelBackground({
        project,
        levelIndex,
        file,
        onUpdateProject,
        onUpdateLevel,
      });
      if (!res.ok) {
        soundFx.playError();
        setBgUploadError(res.error || 'Не удалось загрузить фоновую картинку.');
        return;
      }
      soundFx.playSuccess();
      setSavedFeedback(`Фон: ${res.label || 'обновлён'}`);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => setSavedFeedback(null), 2400);
      }
    } finally {
      setUploadingBg(false);
    }
  };

  const customBackgroundEntries = useMemo(() => {
    const items: Array<{ ref: string; label: string; isPanorama: boolean }> = [];
    const seen = new Set<string>();
    for (const a of project.assets) {
      if (
        a.purpose === 'background' ||
        a.assetId.startsWith('pano-') ||
        a.assetId.startsWith('bg-')
      ) {
        const ref = `blob:${a.assetId}`;
        if (!seen.has(ref)) {
          seen.add(ref);
          const isPano = Boolean(a.width && a.height && a.width / a.height >= 2.0);
          items.push({
            ref,
            label: a.label || a.fileName.replace(/\.[^.]+$/, '') || 'Мой фон',
            isPanorama: isPano,
          });
        }
      }
    }
    const panoRef = project.missions?.['mission-03']?.lesson3?.customPanoramaRef;
    if (panoRef && !seen.has(panoRef)) {
      seen.add(panoRef);
      items.unshift({
        ref: panoRef,
        label: 'Моя панорама (Урок 3)',
        isPanorama: true,
      });
    }
    return items;
  }, [project.assets, project.missions]);

  const visiblePresetBackgrounds = useMemo(() => {
    if (showAllWorlds) return BACKGROUND_PRESETS;
    const matched = BACKGROUND_PRESETS.filter((b) => b.themeId === activeThemeId);
    return matched.length > 0 ? matched : BACKGROUND_PRESETS;
  }, [showAllWorlds, activeThemeId]);

  const activeBackgroundTitle = useMemo(() => {
    const customMatch = customBackgroundEntries.find((item) => item.ref === bgRef);
    if (customMatch) return customMatch.label;
    const presetMatch = BACKGROUND_PRESETS.find((item) => item.ref === bgRef);
    if (presetMatch) return presetMatch.title;
    return 'Фон уровня';
  }, [customBackgroundEntries, bgRef]);

  const renderPaletteVisual = (
    ref: string,
    alt: string,
    className: string,
    animateMove = false,
  ) => {
    if (ref.startsWith('blob:')) {
      return (
        <AssetBlobImage
          projectId={project.projectId}
          assetId={ref.slice(5)}
          alt={alt}
          className={className}
        />
      );
    }
    const modularThumb = isModularTileRef(ref) ? getModularTileThumbDataUrl(ref) : '';
    let resolvedRef = ref;
    if (animateMove && ref.startsWith('preset:enemy:')) {
      const frames = getBuiltinEnemyFrameRefs(ref);
      const runRefs = frames?.run;
      if (runRefs && runRefs.length) {
        resolvedRef = runRefs[Math.max(0, enemyAnimStep) % runRefs.length] || ref;
      }
    }
    const src =
      modularThumb ||
      presetThumbs[resolvedRef] ||
      presetThumbs[ref] ||
      (resolvedRef.startsWith('preset:') ? resolvePresetAssetDataUrl(resolvedRef) : '') ||
      (ref.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : '');
    return <img src={src} alt={alt} className={className} />;
  };

  const handleSelectCatalogItem = (item: LevelEditorCatalogItem) => {
    soundFx.playClick();
    setSelectedBrush({
      ref: item.ref,
      category: item.category,
      kind: item.kind,
      title: item.title,
      brushSpanCols: item.brushSpanCols,
      defaultPlatformConfig: item.defaultPlatformConfig,
      defaultHazardConfig: item.defaultHazardConfig,
    });
    setActiveTool('brush');
  };

  const playtestGate = useMemo(
    () => (simplifiedLesson2 ? canLaunchLesson2Playtest(project) : { allowed: true }),
    [simplifiedLesson2, project],
  );

  const missionValidation = useMemo(
    () =>
      validateLevelMission(
        tilemap,
        level,
        project.runnerGame.gameRules,
        project.runnerGame.objectSettings,
        project.assets,
      ),
    [tilemap, level, project.runnerGame.gameRules, project.runnerGame.objectSettings, project.assets],
  );

  const missionBriefingTasks = useMemo(
    () =>
      buildMissionBriefingItems(
        missionValidation.normalized,
        project.runnerGame.objectSettings,
        project.assets,
        missionValidation.capabilities,
      ),
    [missionValidation, project.runnerGame.objectSettings, project.assets],
  );

  const launchPlayTest = () => {
    if (!playtestGate.allowed) {
      soundFx.playError();
      showLimitNotice(
        playtestGate.reason ||
          'Сначала выполни предыдущие задания Марка, и тогда откроется тест игры.',
      );
      return;
    }
    if (!missionValidation.valid && !tilemap.neutralTestMode) {
      soundFx.playError();
      setMissionBlockerOpen(true);
      return;
    }
    soundFx.playClick();
    if (canvasScrollRef.current) {
      savedPlaytestScrollRef.current = {
        left: canvasScrollRef.current.scrollLeft,
        top: canvasScrollRef.current.scrollTop,
      };
    }
    playtestCompletedInSessionRef.current = false;
    setPlayTestNonce((n) => n + 1);
    setIsPlayTesting(true);
    const fsRoot = editorRootRef.current;
    if (
      fsRoot &&
      typeof fsRoot.requestFullscreen === 'function' &&
      typeof document !== 'undefined' &&
      !document.fullscreenElement
    ) {
      enteredPlaytestFsRef.current = true;
      void fsRoot.requestFullscreen().catch(() => {
        enteredPlaytestFsRef.current = false;
      });
    }
    if (simplifiedLesson2 && onUpdateProject) {
      onUpdateProject((prev) => {
        const prevM2 = prev.missions['mission-02'] ?? {
          missionId: 'mission-02',
          status: 'in_progress' as const,
          steps: {},
        };
        const prevQ = prevM2.lesson2Quests ?? { completedIds: [] };
        if (prevQ.playtestLaunched) return prev;
        return {
          ...prev,
          missions: {
            ...prev.missions,
            'mission-02': {
              ...prevM2,
              lesson2Quests: {
                ...prevQ,
                playtestLaunched: true,
              },
            },
          },
        };
      });
    }
    onPlayTested?.();
    onPlayTestRequest?.();
  };

  const closePlayTest = useCallback(() => {
    soundFx.playClick();
    setIsPlayTesting(false);
    playtestEndedCbRef.current?.({ completed: playtestCompletedInSessionRef.current });
    if (
      enteredPlaytestFsRef.current &&
      typeof document !== 'undefined' &&
      document.fullscreenElement === editorRootRef.current
    ) {
      enteredPlaytestFsRef.current = false;
      void document.exitFullscreen?.().catch(() => {});
    } else {
      enteredPlaytestFsRef.current = false;
    }
    const saved = savedPlaytestScrollRef.current;
    if (saved) {
      requestAnimationFrame(() => {
        if (canvasScrollRef.current) {
          canvasScrollRef.current.scrollLeft = saved.left;
          canvasScrollRef.current.scrollTop = saved.top;
        }
      });
    }
  }, []);

  const currentFps = tilemap.animFps ?? project.runnerGame.character.runVideoMeta?.fps ?? 10;
  const zoomPercent = Math.round((cellPx / 44) * 100);
  const currentWorldName = getWorldTitle(
    activeThemeId,
    project.gameBrief.isCustomWorld ? project.gameBrief.world : undefined,
  );
  const visibleTabs = useMemo(() => LEVEL_EDITOR_TABS, []);
  const effectiveCatalogTab: LevelEditorLibraryTab =
    activeTab === 'hero' || activeTab === 'goal' || activeTab === 'background'
      ? 'blocks'
      : activeTab;
  const currentTabMeta = visibleTabs.find((t) => t.id === effectiveCatalogTab) ?? visibleTabs[0];
  const allCurrentTabItems = catalog[effectiveCatalogTab] ?? [];
  const currentTabItems = useMemo(() => {
    if (effectiveCatalogTab !== 'enemies' || enemyMovementFilter === 'all') {
      return allCurrentTabItems;
    }
    return allCurrentTabItems.filter((item) => item.enemyMovementType === enemyMovementFilter);
  }, [allCurrentTabItems, effectiveCatalogTab, enemyMovementFilter]);
  const placedEnemyCount = countTilemapEnemies(tilemap);
  const isLevel1EnemyLimited = simplifiedLesson2 || levelIndex === 0;
  const currentLevelGoal: PrimaryGoalConfig = useMemo(
    () =>
      level.primaryGoal?.type
        ? level.primaryGoal
        : simplifiedLesson2 || levelIndex === 0
          ? createDefaultLesson1Goal()
          : resolveLevelPrimaryGoal(level, project.runnerGame.gameRules),
    [level, project.runnerGame.gameRules, simplifiedLesson2, levelIndex],
  );
  const updateLevelPrimaryGoal = useCallback(
    (nextGoal: PrimaryGoalConfig) => {
      soundFx.playClick();
      onUpdateLevel(
        { primaryGoal: nextGoal },
        'Изменена цель уровня',
        describeLevelGoalForChild(nextGoal),
      );
      if (simplifiedLesson2 && onUpdateProject) {
        onUpdateProject((prev) => {
          const prevM2 = prev.missions['mission-02'] ?? {
            missionId: 'mission-02',
            status: 'in_progress' as const,
            steps: {},
          };
          const prevQ = getNormalizedLesson2QuestState(prev);
          const withGoalFlag: Project = {
            ...prev,
            missions: {
              ...prev.missions,
              'mission-02': {
                ...prevM2,
                lesson2Quests: {
                  ...prevQ,
                  goalConfigured: true,
                },
              },
            },
          };
          return withGoalFlag;
        });
      }
    },
    [onUpdateLevel, simplifiedLesson2, onUpdateProject],
  );

  const handleConfirmLevelGoal = useCallback(() => {
    soundFx.playSuccess();
    onUpdateLevel(
      { primaryGoal: currentLevelGoal },
      'Подтверждена цель уровня',
      describeLevelGoalForChild(currentLevelGoal),
    );
    if (simplifiedLesson2 && onUpdateProject) {
      onUpdateProject((prev) => {
        const prevM2 = prev.missions['mission-02'] ?? {
          missionId: 'mission-02',
          status: 'in_progress' as const,
          steps: {},
        };
        const prevQ = getNormalizedLesson2QuestState(prev);
        const prepared: Project = {
          ...prev,
          missions: {
            ...prev.missions,
            'mission-02': {
              ...prevM2,
              lesson2Quests: {
                ...prevQ,
                goalConfigured: true,
              },
            },
          },
        };
        return prepared;
      });
    }
  }, [onUpdateLevel, currentLevelGoal, simplifiedLesson2, onUpdateProject]);

  const effectiveHeroGameplay = useMemo(
    () => resolveEffectiveHeroConfig(project, levelIndex),
    [project, levelIndex],
  );
  const heroScale = clampCharacterScale(project.runnerGame.character.scale ?? 1);
  const heroTileSize = tilemap.tileSize || 45;
  const heroWorldMetrics = useMemo(
    () => computeHeroWorldMetrics(heroTileSize, effectiveHeroGameplay, heroScale),
    [heroTileSize, effectiveHeroGameplay, heroScale],
  );
  const heroJumpHeightCells = useMemo(
    () =>
      computeJumpHeightCells(
        effectiveHeroGameplay.jumpVelocityPxSec || tilemap.jumpVelocityPxSec || 730,
        heroTileSize,
      ),
    [effectiveHeroGameplay.jumpVelocityPxSec, tilemap.jumpVelocityPxSec, heroTileSize],
  );

  // Live hero scale mini-preview on canvas when "Мой герой" tab is open
  useEffect(() => {
    if (activeTab !== 'hero') return;
    const canvas = heroPreviewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    const sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#9AD7FA');
    sky.addColorStop(1, '#E6F5FF');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, ch);

    const pTs = 44;
    const scaleRatio = pTs / Math.max(20, heroTileSize);
    const groundY = ch - pTs;

    // Ground platform blocks (3 cells wide)
    const groundRef = catalog.blocks[0]?.ref || 'preset:tile:set:grass-dirt';
    const startBlockX = Math.round((cw - pTs * 3) / 2);
    for (let i = 0; i < 3; i++) {
      const bx = startBlockX + i * pTs;
      drawModularTileCell(ctx, bx, groundY, pTs, pTs, groundRef, {
        top: false,
        bottom: true,
        left: i > 0,
        right: i < 2,
      });
    }

    // Coin collectible next to hero (at 0.82 visual scale)
    const colRef = catalog.bonuses[0]?.ref || 'preset:col:coin';
    const colSrc = resolveSrcForRef(colRef);
    const colImg = colSrc ? getCachedCanvasImg(colSrc) : null;
    const coinPad = Math.round(pTs * 0.2);
    const coinSize = pTs - coinPad * 2;
    const coinX = startBlockX + pTs * 2 + coinPad;
    const coinY = groundY - pTs + coinPad;
    if (colImg && colImg.complete && colImg.naturalWidth > 0) {
      const b = getOpaqueBoundsForImg(colImg, imgBoundsCacheRef.current);
      const cs = Math.min(coinSize / Math.max(1, b.sw), coinSize / Math.max(1, b.sh));
      const dw = b.sw * cs;
      const dh = b.sh * cs;
      ctx.drawImage(
        colImg,
        b.sx,
        b.sy,
        b.sw,
        b.sh,
        coinX + (coinSize - dw) / 2,
        coinY + (coinSize - dh) / 2,
        dw,
        dh,
      );
    } else {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(coinX + coinSize / 2, coinY + coinSize / 2, coinSize * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hero standing flush on middle tile
    const heroBoxW = heroWorldMetrics.drawMaxW * scaleRatio;
    const heroBoxH = heroWorldMetrics.drawBoxH * scaleRatio;
    const hitBoxW = heroWorldMetrics.hitW * scaleRatio;
    const hitBoxH = heroWorldMetrics.hitH * scaleRatio;
    const heroCenterX = startBlockX + pTs * 0.85;

    const heroSrc = resolveSrcForRef(heroIdleRef);
    const heroImg = heroSrc ? getCachedCanvasImg(heroSrc) : null;
    const heroUnitScale = pTs / 96;
    const heroTabChar = project.runnerGame.character;
    const heroTabOffsetY =
      (heroTabChar.baselineOffset ?? heroTabChar.spriteSettings?.offsetY ?? 0) * heroUnitScale;
    const heroTabOffsetX = (heroTabChar.spriteSettings?.offsetX ?? 0) * heroUnitScale;
    if (heroImg && heroImg.complete && heroImg.naturalWidth > 0) {
      const hb = getOpaqueBoundsForImg(heroImg, imgBoundsCacheRef.current);
      const hs = Math.min(heroBoxW / Math.max(1, hb.sw), heroBoxH / Math.max(1, hb.sh));
      const dw = hb.sw * hs;
      const dh = hb.sh * hs;
      ctx.drawImage(
        heroImg,
        hb.sx,
        hb.sy,
        hb.sw,
        hb.sh,
        heroCenterX - dw / 2 + heroTabOffsetX,
        groundY + heroTabOffsetY - dh,
        dw,
        dh,
      );
    } else {
      ctx.fillStyle = '#20B5A7';
      ctx.fillRect(heroCenterX - hitBoxW / 2, groundY - hitBoxH, hitBoxW, hitBoxH);
    }

    // Subtle physical hitbox outline around hero feet for clear sizing feedback
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(
      heroCenterX - hitBoxW / 2,
      groundY - hitBoxH,
      hitBoxW,
      hitBoxH,
    );
    ctx.restore();
  }, [
    activeTab,
    catalog.blocks,
    catalog.bonuses,
    heroIdleRef,
    heroTileSize,
    heroWorldMetrics,
    project.runnerGame.character,
    resolveSrcForRef,
    getCachedCanvasImg,
    imgDrawTick,
  ]);

  const handleUpdateHeroScaleAndPhysics = (patch: {
    scale?: number;
    moveSpeedPxSec?: number;
    jumpHeightCells?: number;
  }) => {
    const nextMoveSpeed =
      patch.moveSpeedPxSec !== undefined
        ? patch.moveSpeedPxSec
        : effectiveHeroGameplay.moveSpeedPxSec;
    const nextJumpCells =
      patch.jumpHeightCells !== undefined
        ? patch.jumpHeightCells
        : heroJumpHeightCells;
    const nextJumpVel = computeJumpVelocityForCells(nextJumpCells, heroTileSize);

    if (onUpdateHeroConfig) {
      onUpdateHeroConfig({
        scale: patch.scale,
        gameplay: {
          moveSpeedPxSec: nextMoveSpeed,
          jumpHeightCells: nextJumpCells,
          jumpVelocityPxSec: nextJumpVel,
        },
      });
    } else if (patch.moveSpeedPxSec !== undefined || patch.jumpHeightCells !== undefined) {
      commitTilemapChange(
        {
          ...tilemap,
          moveSpeedPxSec: nextMoveSpeed,
          jumpVelocityPxSec: nextJumpVel,
        },
        false,
      );
    }
  };

  const handleResetHeroParams = () => {
    soundFx.playClick();
    const defaultVel = computeJumpVelocityForCells(3.2, heroTileSize);
    if (onUpdateHeroConfig) {
      onUpdateHeroConfig({
        scale: 1,
        gameplay: {
          moveSpeedPxSec: 265,
          jumpHeightCells: 3.2,
          jumpVelocityPxSec: defaultVel,
        },
      });
    } else {
      commitTilemapChange(
        {
          ...tilemap,
          moveSpeedPxSec: 265,
          jumpVelocityPxSec: defaultVel,
        },
        false,
      );
    }
  };

  // Sequential 1-at-a-time hint for Lesson 2 Level 1 builder
  const lesson2SequentialHint = useMemo(() => {
    if (!simplifiedLesson2) return null;
    const solidCount = tilemap.cells.filter((c) => resolveTileKind(c) === 'solid').length;
    const hazardCount = tilemap.cells.filter((c) => resolveTileKind(c) === 'hazard').length;
    const hasPortalGround = tilemap.cells.some(
      (c) => c.col === tilemap.portal.col && c.row === tilemap.portal.row + 1 && resolveTileKind(c) === 'solid',
    );
    const hasSpawnGround = tilemap.cells.some(
      (c) => c.col === tilemap.spawn.col && c.row === tilemap.spawn.row + 1 && resolveTileKind(c) === 'solid',
    );
    if (!hasSpawnGround) {
      return '1. Старт: убедись, что под стартом героя есть платформа.';
    }
    if (solidCount < 10) {
      return '2. Платформы и препятствия: выбери блоки справа и проложи маршрут вправо.';
    }
    if (hazardCount === 0 && passability.stats.collectibleCount === 0) {
      return '2. Платформы и препятствия: добавь монетки и до 3 простых преград.';
    }
    if (!hasPortalGround) {
      return '3. Финишный портал: убедись, что под порталом есть прочная площадка.';
    }
    return '4. Проверка игры: нажми «Тест игры» и проверь, сможет ли герой пройти весь маршрут!';
  }, [simplifiedLesson2, tilemap.cells, tilemap.portal, tilemap.spawn, passability]);

  const toolbarButtons: Array<{
    id: EditorTool;
    label: string;
    keyChar: string;
    shortHint: string;
    icon: typeof Paintbrush;
  }> = [
    { id: 'select', label: 'Выбор', keyChar: 'V', shortHint: 'Выбор и перетаскивание объектов (V)', icon: MousePointer2 },
    { id: 'brush', label: 'Кисть', keyChar: 'B', shortHint: 'Рисовать блоками и объектами (B)', icon: Paintbrush },
    { id: 'hand', label: 'Рука', keyChar: 'H', shortHint: 'Двигать карту (H или Пробел)', icon: Hand },
    { id: 'erase', label: 'Ластик', keyChar: 'E', shortHint: 'Стирать элементы (E или ПКМ)', icon: Eraser },
    { id: 'spawn', label: 'Старт', keyChar: 'S', shortHint: 'Поставить старт героя (S)', icon: Compass },
    { id: 'portal', label: 'Финиш', keyChar: 'F', shortHint: 'Поставить финиш уровня (F)', icon: Flag },
  ];

  const renderSettingsContent = (dark: boolean) => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`text-xs font-extrabold ${dark ? 'text-slate-100' : 'text-[#263D45]'}`}>
          Баланс движения и прыжка:
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['easy', 'medium', 'hard'] as const).map((pid) => {
            const p = PLATFORMER_PRESETS[pid];
            const active = (tilemap.difficultyPreset || 'easy') === pid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => applyDifficultyPreset(pid)}
                className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : dark
                      ? 'bg-[#182634] border-slate-700 text-slate-200 hover:border-[#20B5A7]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {!simplifiedLesson2 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#EDF3F2]">
          <div className="min-w-0">
            <div className={`text-xs font-extrabold ${dark ? 'text-slate-100' : 'text-[#263D45]'}`}>
              Фон уровня:
            </div>
            <div className={`text-[11px] truncate max-w-[240px] ${dark ? 'text-slate-300' : 'text-[#4C656C]'}`}>
              {activeBackgroundTitle}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => bgUploadInputRef.current?.click()}
              disabled={uploadingBg}
              className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingBg ? 'Загрузка…' : 'Загрузить фон'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setSettingsModalOpen(false);
                setSidebarCollapsed(false);
                setActiveTab('background');
              }}
              className={`min-h-[32px] px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                dark
                  ? 'bg-[#182634] border-slate-700 text-slate-200 hover:border-[#20B5A7]'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
              }`}
            >
              Все фоны
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`text-xs font-extrabold ${dark ? 'text-slate-100' : 'text-[#263D45]'}`}>
          Яркость фона уровня:
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'natural', label: 'Насыщенный' },
              { id: 'softer', label: 'Светлее' },
              { id: 'lighter', label: 'Очень светлый' },
            ] as const
          ).map((opt) => {
            const active = (level.backgroundContrast ?? 'softer') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onUpdateLevel({ backgroundContrast: opt.id }, `Яркость фона (${opt.label})`);
                }}
                className={`min-h-[32px] px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : dark
                      ? 'bg-[#182634] border-slate-700 text-slate-200 hover:border-[#20B5A7]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-3 text-xs">
        {onUpdateLives && (
          <div className="space-y-1">
            <div className={`flex justify-between font-semibold ${dark ? 'text-slate-200' : 'text-[#263D45]'}`}>
              <span>Жизни героя</span>
              <span className="tabular-nums text-[#20B5A7]">{project.runnerGame.lives}</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => onUpdateLives(lv)}
                  className={`min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer tabular-nums ${
                    project.runnerGame.lives === lv
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : dark
                        ? 'bg-[#182634] border-slate-700 text-slate-200'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>
          </div>
        )}

        {(!simplifiedLesson2 || techSettingsOpen) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <div className={`flex justify-between font-semibold ${dark ? 'text-slate-200' : 'text-[#263D45]'}`}>
                <span>Скорость бега</span>
                <span className="tabular-nums text-[#20B5A7]">
                  {Math.round(tilemap.moveSpeedPxSec || 265)} px/с
                </span>
              </div>
              <input
                type="range"
                min={200}
                max={380}
                step={5}
                value={tilemap.moveSpeedPxSec || 265}
                onChange={(e) =>
                  commitTilemapChange(
                    { ...tilemap, moveSpeedPxSec: Number(e.target.value) },
                    false,
                  )
                }
                className="w-full accent-[#20B5A7]"
              />
            </label>

            <label className="space-y-1 block">
              <div className={`flex justify-between font-semibold ${dark ? 'text-slate-200' : 'text-[#263D45]'}`}>
                <span>Сила прыжка</span>
                <span className="tabular-nums text-[#20B5A7]">
                  {Math.round(tilemap.jumpVelocityPxSec || 720)} px/с
                </span>
              </div>
              <input
                type="range"
                min={600}
                max={860}
                step={10}
                value={tilemap.jumpVelocityPxSec || 720}
                onChange={(e) =>
                  commitTilemapChange(
                    { ...tilemap, jumpVelocityPxSec: Number(e.target.value) },
                    false,
                  )
                }
                className="w-full accent-[#20B5A7]"
              />
            </label>

            <label className="space-y-1 block">
              <div className={`flex justify-between font-semibold ${dark ? 'text-slate-200' : 'text-[#263D45]'}`}>
                <span>Скорость анимации</span>
                <span className="tabular-nums text-[#20B5A7]">{currentFps} к/с</span>
              </div>
              <input
                type="range"
                min={6}
                max={16}
                step={1}
                value={currentFps}
                onChange={(e) =>
                  commitTilemapChange(
                    { ...tilemap, animFps: Number(e.target.value) },
                    false,
                  )
                }
                className="w-full accent-[#20B5A7]"
              />
            </label>
          </div>
        )}

        {simplifiedLesson2 && (
          <button
            type="button"
            onClick={() => setTechSettingsOpen((v) => !v)}
            className={`w-full px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between cursor-pointer ${
              dark
                ? 'bg-[#16212D] border-slate-700 text-slate-300'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
            }`}
          >
            <span>Технические параметры движения</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${techSettingsOpen ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      <div className={`pt-3 border-t flex flex-wrap items-center gap-2 ${dark ? 'border-slate-700/80' : 'border-[#EDF3F2]'}`}>
        {confirmTemplate ? (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleLoadSampleTemplate}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-[#20B5A7] text-white text-xs font-bold cursor-pointer"
            >
              Заменить карту на готовый пример?
            </button>
            <button
              type="button"
              onClick={() => setConfirmTemplate(false)}
              className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer ${
                dark ? 'border-slate-600 bg-slate-800 text-slate-200' : 'border-[#DFE9E7] bg-white text-[#4C656C]'
              }`}
            >
              Отмена
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmTemplate(true)}
            className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              dark
                ? 'border-slate-700 bg-[#182634] hover:border-[#20B5A7] text-[#5DE2D1]'
                : 'border-[#DFE9E7] bg-white hover:bg-[#EAF8F6] text-[#168E86]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Загрузить готовый пример уровня</span>
          </button>
        )}

        {confirmClear ? (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleClearLevel}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-[#EF4444] text-white text-xs font-bold cursor-pointer"
            >
              Точно очистить карту
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer ${
                dark ? 'border-slate-600 bg-slate-800 text-slate-200' : 'border-[#DFE9E7] bg-white text-[#4C656C]'
              }`}
            >
              Отмена
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              dark
                ? 'border-slate-700 bg-[#182634] hover:border-red-400 text-red-300'
                : 'border-[#DFE9E7] bg-white hover:border-[#F28C69] text-[#B54325]'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Сбросить до стартовых площадок</span>
          </button>
        )}
      </div>
    </div>
  );

  const hoverHasObject = Boolean(
    hoverCell &&
      ((hoverCell.col === tilemap.spawn.col && hoverCell.row === tilemap.spawn.row) ||
        (hoverCell.col === tilemap.portal.col && hoverCell.row === tilemap.portal.row) ||
        cellMap.has(`${hoverCell.col},${hoverCell.row}`)),
  );

  const canvasCursorClass =
    effectiveCursorMode === 'hand'
      ? 'cursor-grab active:cursor-grabbing'
      : effectiveCursorMode === 'select'
        ? dragMoveTarget
          ? 'cursor-grabbing'
          : hoverHasObject
            ? 'cursor-grab'
            : 'cursor-default'
        : effectiveCursorMode === 'erase'
          ? 'cursor-cell'
          : 'cursor-crosshair';

  const activeHintBarText =
    effectiveCursorMode === 'select'
      ? hoverHasObject
        ? 'Нажми на объект или потяни, чтобы переместить · Del — удалить'
        : 'Выбери блок, старт или финиш на карте'
      : effectiveCursorMode === 'hand'
        ? 'Зажми мышь и перетаскивай поле, чтобы осмотреть другие части уровня'
        : effectiveCursorMode === 'erase'
          ? 'Ластик (E) | ЛКМ или ПКМ — стереть объект'
          : effectiveCursorMode === 'spawn'
            ? 'Старт (S) | Нажми на клетку над платформой для старта героя'
            : effectiveCursorMode === 'portal'
              ? 'Финиш (F) | Нажми на клетку для жёлтой точки финиша'
              : `Кисть (B) | ЛКМ — ставить · ПКМ — удалить · Пробел+тянуть — обзор · G — сетка`;

  const gameDisplayTitle = project.gameBrief.title?.trim() || level.name || `Уровень ${levelIndex + 1}`;
  const saveStatusText =
    saveStatus === 'saving'
      ? 'Сохраняем…'
      : saveStatus === 'error'
        ? 'Ошибка сохранения — повторить'
        : savedFeedback || 'Сохранено';

  return (
    <div className="space-y-3">
      {/* Inline Launcher Banner when exited from fullscreen */}
      {!isFullscreen && (
        <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] text-[#263D45] flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className="font-display font-extrabold text-sm sm:text-base text-[#263D45] truncate max-w-[260px]"
                title={`${gameDisplayTitle} · ${level.name || `Уровень ${levelIndex + 1}`}`}
              >
                {gameDisplayTitle}
              </span>
              <span
                className="text-xs font-bold text-[#168E86] truncate max-w-[180px]"
                title={currentWorldName}
              >
                · {currentWorldName}
              </span>
            </div>
            <p className="text-xs text-[#4C656C] tabular-nums">
              Блоков: {gameplayCells.filter((c) => resolveTileKind(c) === 'solid').length} ·
              Бонусов: {passability.stats.collectibleCount} ·
              Опасностей: {passability.stats.hazardCount + passability.stats.enemyCount}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="inline-save-btn"
              onClick={() => void handleSaveNow()}
              disabled={saveStatus === 'saving'}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                saveStatus === 'error'
                  ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                  : 'bg-[#20B5A7] hover:bg-[#168E86] border-[#20B5A7] text-white'
              }`}
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              <span>{saveStatus === 'saving' ? 'Сохраняем…' : 'Сохранить'}</span>
            </button>
            <span className="text-[11px] font-bold text-[#4C656C] whitespace-nowrap">
              {saveStatusText}
            </span>
            <div className="flex flex-col items-end">
              <button
                type="button"
                onClick={launchPlayTest}
                disabled={!playtestGate.allowed}
                aria-disabled={!playtestGate.allowed}
                title={playtestGate.allowed ? 'Запустить тест игры' : playtestGate.reason}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  playtestGate.allowed
                    ? 'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#263D45] cursor-pointer'
                    : 'bg-[#E5ECEB] border border-[#CFDCD9] text-[#6E858C] cursor-not-allowed'
                }`}
              >
                {!playtestGate.allowed && <Lock className="w-3.5 h-3.5 shrink-0" />}
                {playtestGate.allowed && <Play className="w-4 h-4 fill-current" />}
                <span>Тест игры</span>
              </button>
              {!playtestGate.allowed && playtestGate.shortReason && (
                <span className="text-[10px] font-semibold text-[#6E858C] mt-0.5">
                  {playtestGate.shortReason}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setIsFullscreen(true);
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 hover:bg-[#D8F2EE] text-[#116E67] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-4 h-4" />
              <span>Открыть редактор</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Editor Root (Fullscreen in Lesson 2 or inline in Lesson 3 / full mode) */}
      {(isFullscreen || !simplifiedLesson2) && (
        <div
        ref={editorRootRef}
        className={
          isFullscreen || browserFullscreen
            ? 'fixed inset-0 z-50 w-full h-[100dvh] bg-[#F4F8F7] text-[#263D45] flex flex-col overflow-hidden'
            : 'relative h-[calc(100dvh-148px)] min-h-[440px] max-h-[820px] rounded-2xl border border-[#DFE9E7] bg-[#F4F8F7] text-[#263D45] overflow-hidden shadow-sm flex flex-col'
        }
        data-testid="level-editor-root"
        data-fullscreen={isFullscreen || browserFullscreen ? 'true' : 'false'}
      >
        {/* Clean 3-Zone Top Studio Bar (Left: Back & Title | Center: Core Tools | Right: Save & Playtest) */}
        <header className="relative z-30 px-2 sm:px-3 py-1.5 bg-white border-b border-[#DFE9E7] flex items-center justify-between gap-2 shrink-0 shadow-2xs min-w-0">
          {/* Zone 1 (Left): Back / Fullscreen + Readable Project & Level Title */}
          <div className="flex items-center gap-2 min-w-0 shrink">
            {isFullscreen && !hideBackButtonInFullscreen ? (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  if (typeof document !== 'undefined' && document.fullscreenElement) {
                    void document.exitFullscreen?.().catch(() => {});
                  }
                  setIsFullscreen(false);
                  onExitFullscreen?.();
                }}
                title="Вернуться в урок"
                className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F0EE] border border-[#DFE9E7] text-[#263D45] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">В урок</span>
                <span className="lg:hidden">Назад</span>
              </button>
            ) : !isFullscreen ? (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setIsFullscreen(true);
                }}
                title="Открыть редактор на весь экран"
                className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">На весь экран</span>
              </button>
            ) : null}

            <div
              className="hidden sm:flex flex-col min-w-0 max-w-[120px] md:max-w-[155px] xl:max-w-[205px]"
              title={`${gameDisplayTitle} · ${level.name || `Уровень ${levelIndex + 1}`} · ${currentWorldName}`}
            >
              <span className="font-display font-extrabold text-xs text-[#263D45] truncate leading-tight">
                {gameDisplayTitle}
              </span>
              <span className="text-[10px] font-bold text-[#168E86] truncate leading-tight">
                {level.name || `Уровень ${levelIndex + 1}`} · {currentWorldName}
              </span>
            </div>

            {project.runnerGame.levels.length > 1 && onSelectLevelIndex && (
              <div
                data-testid="editor-level-switcher"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] shrink-0"
              >
                {project.runnerGame.levels.map((lvlItem, idx) => {
                  const isActiveLvl = idx === levelIndex;
                  return (
                    <button
                      key={lvlItem.id || `lvl-${idx}`}
                      type="button"
                      data-testid={`editor-level-switch-${idx}`}
                      title={`Переключиться на ${lvlItem.name || `Уровень ${idx + 1}`}`}
                      onClick={() => {
                        if (isActiveLvl) return;
                        soundFx.playClick();
                        onSelectLevelIndex(idx);
                      }}
                      className={`min-h-[28px] px-2 py-0.5 rounded-lg text-[11px] font-extrabold cursor-pointer whitespace-nowrap shrink-0 transition-all ${
                        isActiveLvl
                          ? 'bg-[#20B5A7] text-white shadow-2xs'
                          : 'text-[#4C656C] hover:bg-white hover:text-[#263D45]'
                      }`}
                    >
                      Ур. {idx + 1}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Zone 2 (Center): Core Tools + Undo/Redo + Zoom/Grid/Fit + Rules/HUD + Overflow Menu */}
          <div className="flex items-center gap-1 min-w-0 shrink-0">
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] shrink-0">
              {toolbarButtons.map((tool) => {
                const Icon = tool.icon;
                const active = effectiveCursorMode === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    data-tour-target={`tool-${tool.id}`}
                    title={tool.shortHint}
                    aria-label={tool.label}
                    aria-pressed={active}
                    onClick={() => {
                      soundFx.playClick();
                      setActiveTool(tool.id);
                    }}
                    className={`min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all ${
                      active
                        ? tool.id === 'erase'
                          ? 'bg-[#EF4444] text-white shadow-2xs'
                          : 'bg-[#20B5A7] text-white shadow-2xs'
                        : 'text-[#263D45] hover:bg-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {active && <span className="hidden md:inline">{tool.label}</span>}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Отменить (Ctrl+Z)"
                aria-label="Отменить"
                className="min-h-[30px] min-w-[28px] px-1 rounded-lg text-[#263D45] hover:bg-white cursor-pointer disabled:opacity-35 inline-flex items-center justify-center shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="Повторить (Ctrl+Y)"
                aria-label="Повторить"
                className="min-h-[30px] min-w-[28px] px-1 rounded-lg text-[#263D45] hover:bg-white cursor-pointer disabled:opacity-35 inline-flex items-center justify-center shrink-0"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="hidden sm:inline-flex items-center rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => handleZoomDelta(-1)}
                title="Отдалить (-)"
                aria-label="Отдалить"
                className="min-h-[30px] px-1.5 inline-flex items-center justify-center hover:bg-white cursor-pointer text-[#263D45]"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1 text-[11px] font-bold tabular-nums select-none text-[#263D45]">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => handleZoomDelta(1)}
                title="Приблизить (+)"
                aria-label="Приблизить"
                className="min-h-[30px] px-1.5 inline-flex items-center justify-center hover:bg-white cursor-pointer text-[#263D45]"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              aria-pressed={showGrid}
              title="Показать или скрыть сетку (G)"
              aria-label="Сетка"
              className={`min-h-[32px] px-2 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                showGrid
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
              }`}
            >
              <Grid3x3 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleFitToScreen}
              title="Вместить весь уровень на экран (0)"
              aria-label="Вместить"
              className="min-h-[32px] px-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[#263D45] hover:border-[#20B5A7] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Scan className="w-3.5 h-3.5" />
            </button>

            {!simplifiedLesson2 && onUpdateProject && (
              <button
                type="button"
                data-testid="editor-ui-theme-btn"
                onClick={() => {
                  soundFx.playClick();
                  if (!isFullscreen && !browserFullscreen && onOpenUiTheme) {
                    onOpenUiTheme();
                  } else {
                    setUiThemeModalOpen(true);
                  }
                }}
                title="Оформление и интерфейс игры (HUD, монеты, пауза, победа)"
                aria-label="Интерфейс игры"
                className="min-h-[32px] px-2 rounded-xl border border-[#20B5A7]/45 bg-[#EAF8F6] hover:bg-[#D5F3EE] text-[#116E67] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Palette className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">HUD игры</span>
              </button>
            )}

            {simplifiedLesson2 && onUpdateProject && (
              <button
                type="button"
                data-testid="editor-compact-rules-btn"
                onClick={() => {
                  soundFx.playClick();
                  setRulesModalOpen(true);
                }}
                title="Правила игры: цель, жизни, таймер и сложность"
                aria-label="Правила игры"
                className="min-h-[32px] px-2 rounded-xl border border-[#20B5A7]/45 bg-[#EAF8F6] hover:bg-[#D5F3EE] text-[#116E67] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Правила</span>
              </button>
            )}

            {/* Structured Overflow Menu («Ещё») */}
            <div className="relative shrink-0" ref={moreMenuRef}>
              <button
                type="button"
                data-testid="editor-more-btn"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-expanded={moreMenuOpen}
                title="Дополнительные настройки карты и редактора"
                aria-label="Ещё"
                className={`min-h-[32px] px-2 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                  moreMenuOpen
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7] hover:text-[#263D45]'
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Ещё</span>
              </button>

              {moreMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-64 rounded-2xl bg-white border border-[#DFE9E7] shadow-xl p-1.5 z-50 space-y-1">
                  <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#667D82]">
                    Карта и уровень
                  </div>
                  {(freeBuildUnlocked || !simplifiedLesson2) && (
                    <button
                      type="button"
                      data-testid="expand-map-width-btn"
                      disabled={tilemap.cols >= maxLevelCols}
                      onClick={() => {
                        setMoreMenuOpen(false);
                        handleExpandMapWidth(16);
                      }}
                      className="w-full px-3 py-1.5 rounded-xl hover:bg-[#EAF8F6] text-left text-xs font-bold text-[#263D45] flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#168E86]" />
                      <span>
                        {tilemap.cols >= maxLevelCols
                          ? `Макс. длина (${maxLevelCols} кл.)`
                          : `Расширить карту (+16 кл., ${tilemap.cols})`}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setSettingsModalOpen(true);
                    }}
                    className="w-full px-3 py-1.5 rounded-xl hover:bg-[#EAF8F6] text-left text-xs font-bold text-[#263D45] flex items-center gap-2 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#168E86]" />
                    <span>Настройки, яркость фона и сброс</span>
                  </button>

                  <div className="my-1 border-t border-[#EDF3F2]" />
                  <div className="px-2.5 pt-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#667D82]">
                    Игра и окно
                  </div>
                  {simplifiedLesson2 && onUpdateProject && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setRulesModalOpen(true);
                      }}
                      className="w-full px-3 py-1.5 rounded-xl hover:bg-[#EAF8F6] text-left text-xs font-bold text-[#263D45] flex items-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#168E86]" />
                      <span>Правила игры</span>
                    </button>
                  )}
                  {!simplifiedLesson2 && onUpdateProject && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        if (!isFullscreen && !browserFullscreen && onOpenUiTheme) {
                          onOpenUiTheme();
                        } else {
                          setUiThemeModalOpen(true);
                        }
                      }}
                      className="w-full px-3 py-1.5 rounded-xl hover:bg-[#EAF8F6] text-left text-xs font-bold text-[#263D45] flex items-center gap-2 cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#168E86]" />
                      <span>Интерфейс игры (HUD)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handleToggleBrowserFullscreen();
                    }}
                    className="w-full px-3 py-1.5 rounded-xl hover:bg-[#EAF8F6] text-left text-xs font-bold text-[#263D45] flex items-center gap-2 cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-[#168E86]" />
                    <span>
                      {browserFullscreen ? 'Выйти из полного экрана' : 'Во весь экран браузера'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setHelpModalOpen(true);
                    }}
                    className="w-full px-3 py-1.5 rounded-xl hover:bg-[#EAF8F6] text-left text-xs font-bold text-[#263D45] flex items-center gap-2 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-[#168E86]" />
                    <span>Справка и горячие клавиши</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Zone 3 (Right): Materials Toggle + Save & Playtest */}
          <div
            data-testid="editor-persistent-actions"
            className="flex items-center gap-1.5 shrink-0"
          >
            <button
              type="button"
              data-testid="toggle-palette-btn"
              onClick={() => setSidebarCollapsed((v) => !v)}
              title={sidebarCollapsed ? 'Показать панель материалов' : 'Свернуть панель материалов'}
              aria-label={sidebarCollapsed ? 'Показать материалы' : 'Свернуть материалы'}
              className="hidden lg:inline-flex min-h-[32px] px-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[#263D45] text-xs font-extrabold items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelRightOpen className="w-3.5 h-3.5 text-[#168E86]" />
              ) : (
                <PanelRightClose className="w-3.5 h-3.5 text-[#4C656C]" />
              )}
              <span className="hidden xl:inline text-[11px]">Материалы</span>
            </button>

            <button
              type="button"
              onClick={() => setMobilePaletteOpen((v) => !v)}
              className={`lg:hidden min-h-[32px] px-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                mobilePaletteOpen
                  ? 'bg-[#F59E0B] border-[#F59E0B] text-[#263D45]'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Материалы</span>
            </button>

            <div className="inline-flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="editor-save-btn"
                onClick={() => void handleSaveNow()}
                disabled={saveStatus === 'saving'}
                title={`Сохранить уровень (Ctrl+S) · ${saveStatusText}`}
                aria-label="Сохранить"
                className={`min-h-[32px] px-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  saveStatus === 'error'
                    ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325] hover:bg-[#FFE6DF]'
                    : saveStatus === 'saving'
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] cursor-wait'
                      : 'bg-[#20B5A7] hover:bg-[#168E86] border-[#20B5A7] text-white'
                }`}
              >
                <Save className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {saveStatus === 'saving'
                    ? 'Сохраняем…'
                    : saveStatus === 'error'
                      ? 'Повторить'
                      : 'Сохранить'}
                </span>
              </button>
              <span
                data-testid="editor-save-status"
                className={`hidden 2xl:inline text-[11px] font-bold whitespace-nowrap ${
                  saveStatus === 'error'
                    ? 'text-[#B54325]'
                    : saveStatus === 'saving'
                      ? 'text-[#116E67]'
                      : 'text-[#4C656C]'
                }`}
              >
                {saveStatusText}
              </span>
            </div>

            <div className="flex flex-col items-end shrink-0">
              <button
                type="button"
                data-tour-target="playtest-btn"
                data-testid="editor-playtest-btn"
                onClick={launchPlayTest}
                disabled={!playtestGate.allowed}
                aria-disabled={!playtestGate.allowed}
                title={
                  playtestGate.allowed
                    ? 'Запустить тест уровня'
                    : playtestGate.reason || 'Сначала выполни задания 1–6'
                }
                className={`min-h-[32px] px-2.5 sm:px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-colors ${
                  playtestGate.allowed
                    ? 'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#263D45] cursor-pointer'
                    : 'bg-[#E5ECEB] border border-[#CFDCD9] text-[#6E858C] cursor-not-allowed'
                }`}
              >
                {!playtestGate.allowed ? (
                  <Lock className="w-3 h-3 shrink-0" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                )}
                <span>Тест игры</span>
              </button>
              {!playtestGate.allowed && playtestGate.shortReason && (
                <span
                  data-testid="playtest-lock-reason"
                  className="hidden 2xl:inline-block max-w-[165px] truncate text-[10px] font-semibold text-[#6E858C] leading-tight mt-0.5"
                  title={playtestGate.reason}
                >
                  {playtestGate.shortReason}
                </span>
              )}
            </div>
          </div>
        </header>

        {/* Mark's Sequential Quest Card inside Lesson 2 */}
        {simplifiedLesson2 && onUpdateProject && (
          <Lesson2MarkQuestWidget
            project={project}
            onUpdateProject={onUpdateProject}
            onReplayOnboarding={handleReplayOnboarding}
            onContinueCreating={() => {
              // После завершения Урока 2 оставляем ребёнка прямо в этом же редакторе
              // в режиме свободного строительства, не выкидывая в другой редактор.
            }}
            onGoToStudio={() => {
              if (document.fullscreenElement) {
                void document.exitFullscreen().catch(() => {});
              }
              setBrowserFullscreen(false);
              setIsFullscreen(false);
              onGoToStudio?.();
            }}
            onLesson2CompletedGoToStep8={() => {
              if (typeof document !== 'undefined' && document.fullscreenElement) {
                void document.exitFullscreen().catch(() => {});
              }
              setBrowserFullscreen(false);
              setIsFullscreen(false);
              onLesson2CompletedGoToStep8?.();
            }}
            openQuestAfterTourNonce={openQuestAfterTourNonce}
            insideFullscreenContainer={isFullscreen || browserFullscreen}
            suppressAutoPopup={tourOpen || isPlayTesting}
            suppressAutoVerify={tourOpen || isPlayTesting || isDraggingStroke}
            onNavigateEditorTarget={(targetTab: Lesson2QuestTargetTab, targetTool) => {
              setSidebarCollapsed(false);
              setActiveTab(targetTab);
              if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                setMobilePaletteOpen(true);
              }
              if (targetTool === 'brush' || targetTool === 'select') {
                setActiveTool(targetTool);
              }
              if (targetTab !== 'hero' && targetTab !== 'goal') {
                const firstItem = catalog[targetTab]?.[0];
                if (firstItem) {
                  setSelectedBrush({
                    ref: firstItem.ref,
                    category: firstItem.category,
                    kind: firstItem.kind,
                    title: firstItem.title,
                    brushSpanCols: firstItem.brushSpanCols,
                    defaultPlatformConfig: firstItem.defaultPlatformConfig,
                    defaultHazardConfig: firstItem.defaultHazardConfig,
                  });
                }
              }
            }}
          />
        )}
        {!isPlayTesting && taskOverlay}

        {/* Main Studio Split: Left Canvas + Bottom Minimap | Right Object Library */}
        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {/* Left + Center Column: Main Interactive Level Field + Minimap */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#E8F1EF] relative">
            {lesson2SequentialHint && !(simplifiedLesson2 && onUpdateProject) && (
              <div className="px-3 py-1.5 bg-[#EAF8F6] border-b border-[#BCE6E0] text-[11px] font-bold text-[#116E67] flex items-center justify-between gap-2 shrink-0">
                <span>{lesson2SequentialHint}</span>
                {limitNotice && (
                  <span className="px-2 py-0.5 rounded bg-[#FFF4DC] text-[#9A6300] font-extrabold">
                    {limitNotice}
                  </span>
                )}
              </div>
            )}
            {(simplifiedLesson2 && onUpdateProject ? Boolean(limitNotice) : !lesson2SequentialHint && Boolean(limitNotice)) && (
              <div
                data-testid="editor-limit-notice"
                className="px-3 py-2 bg-[#FFF4DC] border-b border-[#F3C54A] text-xs font-extrabold text-[#9A6300] shrink-0 flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#D97706]" />
                <span className="px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#111827] text-[10px] font-extrabold shrink-0">
                  Марк
                </span>
                <span>{limitNotice}</span>
              </div>
            )}

            {/* Always-Visible Player Mission Strip («Миссия игрока») — strictly single-line on laptops */}
            <div
              data-testid="editor-mission-bar"
              className="px-2.5 sm:px-3 py-1 bg-white border-b border-[#DFE9E7] flex items-center justify-between gap-2 shrink-0 min-w-0"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#168E86] shrink-0">
                  <Target className="w-3.5 h-3.5 shrink-0" />
                  <span>Миссия:</span>
                </span>
                <span className="text-xs font-extrabold text-[#263D45] truncate min-w-0" title={missionValidation.summaryLabel}>
                  {missionValidation.summaryLabel}
                </span>
                {missionBriefingTasks.length > 0 && (
                  <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#4C656C] shrink-0 tabular-nums">
                    <span>·</span>
                    {missionBriefingTasks.map((task, idx) => (
                      <span key={task.id} className="inline-flex items-center gap-1">
                        {idx > 0 && <span className="text-[#C2D4D1]">·</span>}
                        <span>{task.shortHudLabel}{task.targetCount ? `: ${task.targetCount}` : ''}</span>
                      </span>
                    ))}
                  </span>
                )}
                {!missionValidation.valid && missionValidation.issues[0] ? (
                  <button
                    type="button"
                    data-testid="editor-mission-quickfix-btn"
                    onClick={() => {
                      soundFx.playClick();
                      const issue = missionValidation.issues[0];
                      if (issue.fixTab === 'mission') {
                        if (simplifiedLesson2) setRulesModalOpen(true);
                        else {
                          setSidebarCollapsed(false);
                          setActiveTab('goal');
                        }
                      } else {
                        setSidebarCollapsed(false);
                        setActiveTab(issue.fixTab);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF4DC] border border-[#F3C54A] text-[11px] font-extrabold text-[#8A5300] hover:bg-[#FEEAB8] cursor-pointer shrink-0 whitespace-nowrap"
                    title={missionValidation.issues[0].message}
                  >
                    <AlertTriangle className="w-3 h-3 text-[#D97706] shrink-0" />
                    <span>{missionValidation.issues[0].fixLabel}</span>
                  </button>
                ) : (
                  <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-bold text-[#168E86] shrink-0 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Готово</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="editor-mission-edit-btn"
                  title="Изменить миссию игрока"
                  onClick={() => {
                    soundFx.playClick();
                    if (simplifiedLesson2) {
                      setRulesModalOpen(true);
                    } else {
                      setSidebarCollapsed(false);
                      setActiveTab('goal');
                    }
                  }}
                  className="min-h-[28px] px-2 py-0.5 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[11px] font-extrabold text-[#263D45] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Target className="w-3 h-3 text-[#168E86] shrink-0" />
                  <span>Изменить</span>
                </button>
                <button
                  type="button"
                  data-testid="editor-mission-preview-btn"
                  title="Как игрок увидит мою миссию?"
                  onClick={() => {
                    soundFx.playClick();
                    setMissionPreviewOpen(true);
                  }}
                  className="min-h-[28px] px-2 py-0.5 rounded-lg border border-[#20B5A7]/45 bg-[#EAF8F6] hover:bg-[#D8F2EE] text-[11px] font-extrabold text-[#116E67] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3 h-3 shrink-0" />
                  <span className="hidden sm:inline">Превью миссии</span>
                </button>
              </div>
            </div>

            {/* Contextual Hand Panning Helper Bar */}
            {effectiveCursorMode === 'hand' && (
              <div
                data-testid="hand-tool-hint"
                className="px-3 py-1.5 bg-[#FFFDF4] border-b border-[#F3C54A]/70 text-xs font-bold text-[#6E4900] flex flex-wrap items-center justify-between gap-2 shrink-0"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Hand className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                  <span>Зажми мышь и перетаскивай поле, чтобы осмотреть другие части уровня</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCenterOnSpawn}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] text-[11px] font-extrabold text-[#263D45] hover:bg-[#FEF6DC] cursor-pointer"
                  >
                    К старту
                  </button>
                  <button
                    type="button"
                    onClick={handleFitToScreen}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] text-[11px] font-extrabold text-[#263D45] hover:bg-[#FEF6DC] cursor-pointer"
                  >
                    Вместить всё
                  </button>
                </div>
              </div>
            )}

            {!simplifiedLesson2 &&
              levelIndex >= 1 &&
              !checkpointTipDismissed &&
              !gameplayCells.some((c) => resolveTileKind(c) === 'checkpoint') && (
                <div
                  data-testid="lesson3-checkpoint-tip"
                  className="px-3 py-1.5 bg-[#EAF8F6] border-b border-[#20B5A7]/40 text-xs font-bold text-[#116E67] flex flex-wrap items-center justify-between gap-2 shrink-0"
                >
                  <span>
                    Совет Марка: этот уровень длинный — поставь «Чекпоинт» из вкладки «Бонусы», чтобы игроки не начинали сначала!
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setSidebarCollapsed(false);
                        setActiveTab('bonuses');
                        const cp = catalog.bonuses.find((item) => item.kind === 'checkpoint');
                        if (cp) {
                          handleSelectCatalogItem(cp);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#20B5A7] hover:bg-[#168E86] text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      Выбрать Чекпоинт
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckpointTipDismissed(true)}
                      aria-label="Скрыть совет"
                      className="p-1 rounded-lg hover:bg-white text-[#4C656C] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

            {/* Interactive Canvas Viewport (Centered & Auto-Fit without dead bands or overlapping bars) */}
            <div
              ref={canvasScrollRef}
              data-tour-target="canvas"
              onScroll={syncScrollMetrics}
              onWheel={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  e.preventDefault();
                  handleZoomDelta(e.deltaY < 0 ? 1 : -1);
                }
              }}
              onContextMenu={(e) => e.preventDefault()}
              className={`flex-1 min-h-0 overflow-auto select-none p-2 sm:p-3 flex bg-[#E8F1EF] ${canvasCursorClass}`}
            >
              <div
                className="relative m-auto shrink-0 rounded-xl overflow-hidden shadow-xl border border-[#C6D8D5]"
                style={{
                  width: `${tilemap.cols * cellPx}px`,
                  height: `${tilemap.rows * cellPx}px`,
                  backgroundImage: WORLD_CANVAS_BACKGROUNDS[activeThemeId] || WORLD_CANVAS_BACKGROUNDS.forest,
                }}
              >
                <canvas
                  ref={mapCanvasRef}
                  width={tilemap.cols * cellPx}
                  height={tilemap.rows * cellPx}
                  data-testid="tilemap-canvas"
                  data-cols={tilemap.cols}
                  data-rows={tilemap.rows}
                  data-cell-px={cellPx}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerLeave={() => setHoverCell(null)}
                  className="relative z-10 block touch-none"
                  style={{
                    width: `${tilemap.cols * cellPx}px`,
                    height: `${tilemap.rows * cellPx}px`,
                  }}
                />
              </div>
            </div>

            {selectedCell && selectedCellKind && (
              <div className="pointer-events-none absolute right-3 top-3 z-20 flex justify-end max-w-[calc(100%-24px)] max-h-[calc(100%-110px)]">
                <SelectedCellInspector
                  cell={selectedCell}
                  kind={selectedCellKind}
                  fallbackTitle={selectedCellTitle}
                  layer={selectedActiveLayer}
                  objectSettings={project.runnerGame?.objectSettings}
                  tileSize={tilemap.tileSize}
                  replaceableVisuals={(() => {
                    const sourceList =
                      selectedCellKind === 'solid'
                        ? catalog.blocks
                        : selectedCellKind === 'collectible'
                          ? catalog.bonuses
                          : selectedCellKind === 'hazard'
                            ? catalog.hazards
                            : selectedCellKind === 'enemy'
                              ? catalog.enemies
                              : selectedCellKind === 'decor'
                                ? catalog.decor
                                : [];
                    return sourceList.map((item) => ({
                      ref: item.ref,
                      title: item.title,
                    }));
                  })()}
                  onReplaceCellVisual={(col, row, nextRef) => {
                    const targetsMap = new Map<string, { col: number; row: number }>();
                    targetsMap.set(`${col},${row}`, { col, row });
                    if (selectedActiveLayer !== 'decor') {
                      const spanGroup = getSpanGroupCells(tilemap, col, row);
                      for (const scCell of spanGroup) {
                        targetsMap.set(`${scCell.col},${scCell.row}`, {
                          col: scCell.col,
                          row: scCell.row,
                        });
                      }
                    }
                    let nextMap = tilemap;
                    for (const pt of targetsMap.values()) {
                      nextMap = updateCellAtCoordinates(
                        nextMap,
                        pt.col,
                        pt.row,
                        (prev) => ({
                          ...prev,
                          ref: nextRef,
                        }),
                        selectedActiveLayer,
                      );
                    }
                    soundFx.playClick();
                    commitTilemapChange(nextMap, true, 'Заменена картинка объекта');
                  }}
                  coexistingLayerLabel={
                    selectedCoexistingCell
                      ? selectedActiveLayer === 'decor'
                        ? 'Игровой объект'
                        : 'Декор (фон)'
                      : undefined
                  }
                  onSwitchLayer={
                    selectedCoexistingCell && selectedPlaced?.type === 'cell'
                      ? () =>
                          setSelectedPlaced({
                            type: 'cell',
                            col: selectedPlaced.col,
                            row: selectedPlaced.row,
                            layer: selectedActiveLayer === 'decor' ? 'foreground' : 'decor',
                          })
                      : undefined
                  }
                  onUpdateCell={(col, row, updater) => {
                    const targetsMap = new Map<string, { col: number; row: number }>();
                    targetsMap.set(`${col},${row}`, { col, row });
                    if (selectedActiveLayer !== 'decor') {
                      const spanGroup = getSpanGroupCells(tilemap, col, row);
                      for (const scCell of spanGroup) {
                        targetsMap.set(`${scCell.col},${scCell.row}`, {
                          col: scCell.col,
                          row: scCell.row,
                        });
                      }
                      const targetCell = foregroundCellMap.get(`${col},${row}`);
                      if (
                        targetCell &&
                        resolveTileKind(targetCell) === 'solid' &&
                        resolveCellPlatformType(targetCell) === 'moving'
                      ) {
                        const targetCloud = isCloudTileRef(targetCell.ref);
                        const targetDirMode =
                          targetCell.platformConfig?.direction === 'horizontal' ||
                          targetCell.platformConfig?.direction === 'left' ||
                          targetCell.platformConfig?.direction === 'right'
                            ? 'horizontal'
                            : 'vertical';
                        const targetRawDir =
                          targetCell.platformConfig?.direction ||
                          (targetDirMode === 'vertical' ? 'vertical' : 'right');
                        const targetSig = `${targetDirMode}:${targetRawDir}`;
                        const queue: Array<{ col: number; row: number }> = [{ col, row }];
                        while (queue.length > 0) {
                          const cur = queue.shift()!;
                          for (const [dc, dr] of [
                            [1, 0],
                            [-1, 0],
                            [0, 1],
                            [0, -1],
                          ]) {
                            const nc = cur.col + dc;
                            const nr = cur.row + dr;
                            const nk = `${nc},${nr}`;
                            if (targetsMap.has(nk)) continue;
                            const cand = foregroundCellMap.get(nk);
                            if (!cand || resolveTileKind(cand) !== 'solid') continue;
                            if (resolveCellPlatformType(cand) !== 'moving') continue;
                            if (isCloudTileRef(cand.ref) !== targetCloud) continue;
                            const candDirMode =
                              cand.platformConfig?.direction === 'horizontal' ||
                              cand.platformConfig?.direction === 'left' ||
                              cand.platformConfig?.direction === 'right'
                                ? 'horizontal'
                                : 'vertical';
                            const candRawDir =
                              cand.platformConfig?.direction ||
                              (candDirMode === 'vertical' ? 'vertical' : 'right');
                            if (`${candDirMode}:${candRawDir}` !== targetSig) continue;
                            targetsMap.set(nk, { col: nc, row: nr });
                            queue.push({ col: nc, row: nr });
                          }
                        }
                      }
                    }
                    let nextMap = tilemap;
                    for (const pt of targetsMap.values()) {
                      nextMap = updateCellAtCoordinates(
                        nextMap,
                        pt.col,
                        pt.row,
                        updater,
                        selectedActiveLayer,
                      );
                    }
                    commitTilemapChange(nextMap, true, 'Изменены свойства объекта');
                  }}
                  onUpdateObjectSetting={
                    onUpdateProject
                      ? (ref, patch) => {
                          onUpdateProject((prev) => ({
                            ...prev,
                            runnerGame: {
                              ...prev.runnerGame,
                              objectSettings: {
                                ...(prev.runnerGame.objectSettings ?? {}),
                                [ref]: {
                                  ...(prev.runnerGame.objectSettings?.[ref] ?? {}),
                                  ...patch,
                                },
                              },
                            },
                          }));
                        }
                      : undefined
                  }
                  onDeleteCell={(col, row) => {
                    if (selectedActiveLayer !== 'decor') {
                      const group = getSpanGroupCells(tilemap, col, row);
                      const colsToCheck = group.length > 0 ? group.map((c) => c.col) : [col];
                      for (const gc of colsToCheck) {
                        const supportedEnemy = findSupportedGroundEnemyAbove(tilemap, gc, row);
                        if (supportedEnemy) {
                          soundFx.playError();
                          showLimitNotice(
                            `Марк: под наземным врагом нельзя убрать платформу — сначала убери или перенеси врага («${resolvePaletteItemTitle(supportedEnemy.ref, project.assets)}»).`,
                          );
                          return;
                        }
                      }
                    }
                    const erased = eraseTilemapCellByLayer(
                      tilemap,
                      col,
                      row,
                      selectedActiveLayer,
                    );
                    if (erased.erasedLayer) {
                      commitTilemapChange(erased.tilemap, true, 'Удалён объект');
                    }
                    setSelectedPlaced(null);
                  }}
                  onClose={() => setSelectedPlaced(null)}
                />
              </div>
            )}

            {/* Bottom Full-Width Minimap Bar */}
            <div className="px-2.5 sm:px-3 py-1 bg-white border-t border-[#DFE9E7] flex items-center gap-2 sm:gap-3 shrink-0 h-[38px]">
              <button
                type="button"
                onClick={handleCenterOnSpawn}
                title="Перейти к старту героя"
                className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86] hover:text-[#116E67] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="hidden sm:inline">КАРТА:</span>
                <span className="sm:hidden">КАРТА:</span>
              </button>
              <canvas
                ref={minimapCanvasRef}
                width={tilemap.cols * 8}
                height={tilemap.rows * 5}
                onPointerDown={(e) => {
                  minimapDraggingRef.current = true;
                  panFromMinimapPointer(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (minimapDraggingRef.current) {
                    panFromMinimapPointer(e.clientX);
                  }
                }}
                className="flex-1 min-w-[120px] h-[26px] rounded-md border border-[#C6D8D5] cursor-pointer touch-none"
                title="Нажми или потяни, чтобы быстро перейти к другой части уровня"
              />
            </div>

            {/* Single Compact Non-Overlapping Bottom Hint & Status Bar */}
            <div
              data-testid="editor-status-bar"
              className="px-2.5 sm:px-3 py-1 bg-[#F8FBFA] border-t border-[#DFE9E7] flex items-center justify-between gap-2 text-[11px] shrink-0 min-w-0"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="text-[#168E86] font-extrabold whitespace-nowrap shrink-0">
                  {effectiveCursorMode === 'brush'
                    ? `Кисть: ${selectedBrush.title}`
                    : effectiveCursorMode === 'select'
                      ? 'Выбор (V)'
                      : effectiveCursorMode === 'hand'
                        ? 'Рука (H)'
                        : effectiveCursorMode === 'erase'
                          ? 'Ластик (E)'
                          : effectiveCursorMode === 'spawn'
                            ? 'Старт (S)'
                            : 'Финиш (F)'}
                </span>
                {selectedPlaced && selectedPlaced.type !== 'cell' && (
                  <span className="px-1.5 py-0.5 rounded bg-[#EAF8F6] border border-[#20B5A7]/40 text-[10px] font-extrabold text-[#116E67] whitespace-nowrap shrink-0">
                    {selectedPlaced.type === 'spawn' ? 'Выбран Старт' : 'Выбран Финиш'}
                  </span>
                )}
                <span className="hidden xl:inline text-[#C2D4D1] shrink-0">|</span>
                <span className="hidden xl:inline text-[#4C656C] truncate">{activeHintBarText}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono-code text-[#4C656C] tabular-nums shrink-0">
                <span className="text-[#263D45] font-bold">
                  X:{hoverCell ? hoverCell.col : '-'} Y:{hoverCell ? hoverCell.row : '-'}
                </span>
                <span className="hidden sm:inline text-[#C2D4D1]">·</span>
                <span className="hidden sm:inline">Блоки: {gameplayCells.filter((c) => resolveTileKind(c) === 'solid').length}</span>
                <span className="hidden sm:inline">Бонусы: {passability.stats.collectibleCount}</span>
                <span className="hidden sm:inline">Опасн.: {passability.stats.hazardCount + passability.stats.enemyCount}</span>
              </div>
            </div>
          </div>

          {/* Right Sidebar: Collapsible & Resizable Material Library */}
          <aside
            data-tour-target="library"
            style={{ '--sidebar-w': `${sidebarWidth}px` } as React.CSSProperties}
            className={`${
              sidebarCollapsed
                ? mobilePaletteOpen
                  ? 'flex fixed inset-y-0 right-0 top-[50px] z-30 shadow-2xl w-full sm:w-[316px] lg:hidden'
                  : 'hidden'
                : mobilePaletteOpen
                  ? 'flex fixed inset-y-0 right-0 top-[50px] z-30 shadow-2xl w-full sm:w-[316px] lg:static lg:inset-auto lg:z-auto lg:shadow-none lg:w-[var(--sidebar-w)]'
                  : 'hidden lg:flex lg:w-[var(--sidebar-w)]'
            } flex-col relative shrink-0 min-h-0 overflow-x-hidden bg-[#F9FCFB] border-l border-[#DFE9E7]`}
          >
            {/* Desktop Drag-to-Resize Handle */}
            <div
              role="separator"
              data-testid="sidebar-resize-handle"
              aria-orientation="vertical"
              aria-label="Изменить ширину панели материалов"
              title="Потяни, чтобы изменить ширину панели"
              onPointerDown={(e) => {
                e.preventDefault();
                sidebarResizingRef.current = {
                  startX: e.clientX,
                  startWidth: sidebarWidth,
                };
              }}
              className="hidden lg:flex absolute left-0 inset-y-0 w-1.5 -ml-0.5 cursor-col-resize hover:bg-[#20B5A7]/40 active:bg-[#20B5A7] z-20 transition-colors"
            />
            {/* World Header + All Worlds Filter + Resize Toggle */}
            <div className="p-2 bg-white border-b border-[#DFE9E7] space-y-1.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86] shrink-0">
                    Материалы
                  </span>
                  <span className="text-[11px] font-bold text-[#4C656C] truncate" title={currentWorldName}>
                    · {currentWorldName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4C656C] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showAllWorlds}
                      onChange={(e) => setShowAllWorlds(e.target.checked)}
                      className="accent-[#20B5A7] w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>Все миры</span>
                  </label>
                  <button
                    type="button"
                    data-testid="sidebar-width-toggle"
                    onClick={() => setSidebarWidth((w) => (w >= 330 ? 260 : 356))}
                    className="hidden lg:inline-flex p-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] text-[#4C656C] hover:text-[#263D45] hover:border-[#20B5A7] cursor-pointer"
                    title={sidebarWidth >= 330 ? 'Сделать панель компактнее' : 'Сделать панель шире'}
                    aria-label="Переключить ширину панели"
                  >
                    <MoveHorizontal className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePaletteOpen(false)}
                    className="lg:hidden p-1.5 rounded-lg bg-[#F4F8F7] text-[#4C656C] hover:text-[#263D45] cursor-pointer"
                    aria-label="Закрыть панель материалов"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Library Tabs (All 6 tabs including Enemies, plus Мой герой and Цель уровня) */}
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="Разделы библиотеки уровня">
                {visibleTabs.map((tab) => {
                  const active = activeTab === tab.id;
                  const count = catalog[tab.id]?.length ?? 0;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`editor-tab-${tab.id}`}
                      onClick={() => {
                        soundFx.playClick();
                        setActiveTab(tab.id);
                      }}
                      className={`min-h-[28px] px-2 py-0.5 rounded-lg border text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-2xs'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      {tab.label}
                      {tab.id === 'my-materials' && count > 0 ? ` (${count})` : ''}
                    </button>
                  );
                })}
                {!simplifiedLesson2 && (
                  <>
                    <button
                      key="hero"
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'hero'}
                      data-testid="editor-tab-hero"
                      onClick={() => {
                        soundFx.playClick();
                        setActiveTab('hero');
                      }}
                      className={`min-h-[28px] px-2 py-0.5 rounded-lg border text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                        activeTab === 'hero'
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-2xs'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      <User className="w-3 h-3 shrink-0" />
                      <span>Мой герой</span>
                    </button>
                    <button
                      key="goal"
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'goal'}
                      data-testid="editor-tab-goal"
                      onClick={() => {
                        soundFx.playClick();
                        setActiveTab('goal');
                      }}
                      className={`min-h-[28px] px-2 py-0.5 rounded-lg border text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                        activeTab === 'goal'
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-2xs'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      <Target className="w-3 h-3 shrink-0" />
                      <span>Цель уровня</span>
                    </button>
                    <button
                      key="background"
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'background'}
                      data-testid="editor-tab-background"
                      onClick={() => {
                        soundFx.playClick();
                        setActiveTab('background');
                      }}
                      className={`min-h-[28px] px-2 py-0.5 rounded-lg border text-[11px] font-extrabold cursor-pointer transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                        activeTab === 'background'
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-2xs'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      <ImageIcon className="w-3 h-3 shrink-0" />
                      <span>Фон</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Fallback Upload Bar only when CustomObjectCreatorModal isn't provided */}
            {activeTab === 'my-materials' && !onOpenCustomCreator && onUploadCustomTile && (
              <div className="p-3 bg-[#EAF8F6]/70 border-b border-[#DFE9E7] space-y-2 shrink-0">
                <div className="text-[11px] font-extrabold text-[#263D45]">
                  Роль загружаемого PNG:
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      { id: 'block', label: 'Блок' },
                      { id: 'decor', label: 'Декор' },
                      { id: 'collectible', label: 'Бонус' },
                      { id: 'hazard', label: 'Опасн.' },
                      { id: 'enemy', label: 'Враг' },
                    ] as const
                  ).map((role) => (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => setUploadRole(role.id)}
                      className={`min-h-[32px] px-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        uploadRole === role.id
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      {role.label}
                    </button>
                  ))}
                </div>
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleCustomUpload(f);
                    e.currentTarget.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingTile}
                  onClick={() => uploadInputRef.current?.click()}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingTile ? 'Загружаем...' : 'Загрузить свой PNG'}</span>
                </button>
              </div>
            )}

            {/* Right Sidebar Body: "Цель уровня", "Мой герой", or 2-Column Object Card Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2.5 space-y-2">
              {!simplifiedLesson2 && activeTab === 'goal' ? (
                <div className="space-y-3" data-testid="editor-goal-panel">
                  <MissionConstructorPanel
                    project={project}
                    level={level}
                    rules={project.runnerGame.gameRules}
                    simplifiedLesson2={simplifiedLesson2}
                    onChangePrimaryGoal={(nextGoal) => updateLevelPrimaryGoal(nextGoal)}
                    onJumpToEditorTab={(tab) => {
                      setSidebarCollapsed(false);
                      setActiveTab(tab);
                    }}
                  />

                  {simplifiedLesson2 && (
                    <button
                      type="button"
                      data-testid="confirm-level-goal-btn"
                      onClick={handleConfirmLevelGoal}
                      className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Подтвердить цель уровня</span>
                    </button>
                  )}
                </div>
              ) : !simplifiedLesson2 && activeTab === 'hero' ? (
                <div className="space-y-3" data-testid="editor-hero-panel">
                  <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
                    <div className="flex items-center gap-3">
                      {renderPaletteVisual(
                        heroIdleRef,
                        project.runnerGame.character.name || 'Мой герой',
                        'w-12 h-12 object-contain shrink-0 rounded-xl bg-[#EAF8F6] border border-[#C6E8E3] p-1',
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-[#263D45] truncate">
                          {project.runnerGame.character.name || 'Герой игры'}
                        </div>
                        <div className="text-[11px] font-semibold text-[#4C656C] tabular-nums">
                          Размер в игре: {heroWorldMetrics.hitW} × {heroWorldMetrics.hitH} px (~
                          {(heroWorldMetrics.drawBoxH / heroTileSize).toFixed(1)} кл.)
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl overflow-hidden border border-[#C6D8D5] bg-[#E8F5FD]">
                      <canvas
                        ref={heroPreviewCanvasRef}
                        width={288}
                        height={136}
                        className="w-full h-[136px] block"
                      />
                    </div>
                    <p className="text-[10px] text-[#667D82] leading-snug">
                      Сравнение в игре: герой стоит на блоке рядом с монеткой. Пунктир — хитбокс опоры.
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-3 text-xs">
                    <label className="space-y-1 block">
                      <div className="flex justify-between font-bold text-[#263D45]">
                        <span>Масштаб героя</span>
                        <span className="tabular-nums text-[#168E86]">
                          {Math.round(heroScale * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={70}
                        max={140}
                        step={5}
                        value={Math.round(heroScale * 100)}
                        onChange={(e) =>
                          handleUpdateHeroScaleAndPhysics({
                            scale: Number(e.target.value) / 100,
                          })
                        }
                        className="w-full accent-[#20B5A7] cursor-pointer"
                      />
                    </label>

                    <label className="space-y-1 block">
                      <div className="flex justify-between font-bold text-[#263D45]">
                        <span>Скорость движения</span>
                        <span className="tabular-nums text-[#168E86]">
                          {Math.round(effectiveHeroGameplay.moveSpeedPxSec)} px/с
                        </span>
                      </div>
                      <input
                        type="range"
                        min={180}
                        max={400}
                        step={5}
                        value={Math.round(effectiveHeroGameplay.moveSpeedPxSec)}
                        onChange={(e) =>
                          handleUpdateHeroScaleAndPhysics({
                            moveSpeedPxSec: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#20B5A7] cursor-pointer"
                      />
                    </label>

                    <label className="space-y-1 block">
                      <div className="flex justify-between font-bold text-[#263D45]">
                        <span>Высота прыжка</span>
                        <span className="tabular-nums text-[#168E86]">
                          {heroJumpHeightCells.toFixed(1)} кл.
                        </span>
                      </div>
                      <input
                        type="range"
                        min={HERO_LIMITS.minJumpHeightCells}
                        max={HERO_LIMITS.maxJumpHeightCells}
                        step={0.1}
                        value={heroJumpHeightCells}
                        onChange={(e) =>
                          handleUpdateHeroScaleAndPhysics({
                            jumpHeightCells: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#20B5A7] cursor-pointer"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={handleResetHeroParams}
                      className="w-full min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[#263D45] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Сбросить параметры</span>
                    </button>
                  </div>
                </div>
              ) : !simplifiedLesson2 && activeTab === 'background' ? (
                <div className="space-y-3" data-testid="editor-background-panel">
                  <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#263D45] truncate">
                        Фон · {level.name || `Уровень ${levelIndex + 1}`}
                      </span>
                      <span className="text-[11px] font-bold text-[#4C656C] shrink-0">
                        {level.backgroundScrollMode === 'panorama' ? 'Панорама' : 'Обычный фон'}
                      </span>
                    </div>

                    <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-[#C6D8D5] bg-[#132933]">
                      {bgRef ? (
                        renderPaletteVisual(
                          bgRef,
                          activeBackgroundTitle,
                          'w-full h-full object-cover',
                        )
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-slate-300">
                          Фон не выбран
                        </div>
                      )}
                    </div>

                    <div className="text-[11px] font-semibold text-[#4C656C] truncate">
                      {activeBackgroundTitle}
                    </div>

                    <button
                      type="button"
                      data-testid="editor-bg-upload-btn"
                      disabled={uploadingBg}
                      onClick={() => bgUploadInputRef.current?.click()}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span>{uploadingBg ? 'Загружаем картинку...' : 'Загрузить картинку фона'}</span>
                    </button>

                    {bgUploadError && (
                      <div className="p-2 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-[11px] font-bold text-[#B54325]">
                        {bgUploadError}
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2">
                    <div className="text-[11px] font-extrabold text-[#263D45]">
                      Яркость фона уровня:
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'natural', label: 'Насыщ.' },
                          { id: 'softer', label: 'Светлее' },
                          { id: 'lighter', label: 'Очень светл.' },
                        ] as const
                      ).map((opt) => {
                        const active = (level.backgroundContrast ?? 'softer') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              onUpdateLevel(
                                { backgroundContrast: opt.id },
                                `Яркость фона (${opt.label})`,
                              );
                            }}
                            className={`min-h-[30px] px-1.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              active
                                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {customBackgroundEntries.length > 0 && (
                    <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2">
                      <div className="text-[11px] font-extrabold text-[#263D45]">
                        Твои фоны и панорамы
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {customBackgroundEntries.map((item) => {
                          const selected = bgRef === item.ref;
                          return (
                            <button
                              key={item.ref}
                              type="button"
                              data-testid={`editor-custom-bg-${item.ref}`}
                              onClick={() => {
                                soundFx.playClick();
                                onUpdateLevel(
                                  {
                                    backgroundRef: item.ref,
                                    backgroundScrollMode: item.isPanorama ? 'panorama' : 'auto',
                                  },
                                  `Фон уровня ${levelIndex + 1}`,
                                  `Выбран фон «${item.label}».`,
                                );
                              }}
                              className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all ${
                                selected
                                  ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/35 bg-[#EAF8F6]'
                                  : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                              }`}
                            >
                              <div className="aspect-video w-full bg-[#132933] overflow-hidden">
                                {renderPaletteVisual(
                                  item.ref,
                                  item.label,
                                  'w-full h-full object-cover',
                                )}
                              </div>
                              <div className="px-2 py-1 text-[10px] font-extrabold text-[#263D45] truncate">
                                {item.label}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-[#263D45]">
                        Готовые фоны
                      </span>
                      <span className="text-[10px] font-semibold text-[#667D82]">
                        {showAllWorlds ? 'Все миры' : currentWorldName}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {visiblePresetBackgrounds.map((bg) => {
                        const selected = bgRef === bg.ref;
                        return (
                          <button
                            key={bg.ref}
                            type="button"
                            data-testid={`editor-preset-bg-${bg.ref}`}
                            onClick={() => {
                              soundFx.playClick();
                              onUpdateLevel(
                                {
                                  backgroundRef: bg.ref,
                                  groundColor: bg.groundColor,
                                  groundAccentColor: bg.groundAccentColor,
                                  backgroundScrollMode: 'auto',
                                },
                                `Фон уровня ${levelIndex + 1}`,
                                `Выбран фон «${bg.title}».`,
                              );
                            }}
                            className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all ${
                              selected
                                ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/35 bg-[#EAF8F6]'
                                : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                            }`}
                          >
                            <div className="aspect-video w-full bg-[#132933] overflow-hidden">
                              {renderPaletteVisual(
                                bg.ref,
                                bg.title,
                                'w-full h-full object-cover',
                              )}
                            </div>
                            <div className="px-2 py-1 text-[10px] font-extrabold text-[#263D45] truncate">
                              {bg.title}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : allCurrentTabItems.length === 0 && !onOpenCustomCreator ? (
                <div className="p-4 rounded-xl bg-white border border-dashed border-[#C6D8D5] text-xs text-[#4C656C] text-center leading-relaxed">
                  {currentTabMeta.emptyHint}
                </div>
              ) : (
                <div className="space-y-2">
                  {activeTab === 'enemies' && (
                    <div
                      data-testid="enemy-movement-filters"
                      className="flex flex-wrap gap-1"
                    >
                      {(
                        [
                          { id: 'all', label: 'Все' },
                          { id: 'ground', label: ENEMY_MOVEMENT_LABELS.ground },
                          { id: 'air', label: ENEMY_MOVEMENT_LABELS.air },
                          { id: 'boss', label: ENEMY_MOVEMENT_LABELS.boss },
                        ] as const
                      ).map((flt) => {
                        const active = enemyMovementFilter === flt.id;
                        const count =
                          flt.id === 'all'
                            ? allCurrentTabItems.length
                            : allCurrentTabItems.filter((it) => it.enemyMovementType === flt.id)
                                .length;
                        return (
                          <button
                            key={flt.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              setEnemyMovementFilter(flt.id);
                            }}
                            className={`min-h-[28px] px-2 py-0.5 rounded-lg border text-[10px] font-extrabold cursor-pointer transition-colors ${
                              active
                                ? flt.id === 'air'
                                  ? 'bg-[#0284C7] border-[#0284C7] text-white'
                                  : flt.id === 'boss'
                                    ? 'bg-[#C64528] border-[#C64528] text-white'
                                    : 'bg-[#20B5A7] border-[#20B5A7] text-white'
                                : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                            }`}
                          >
                            {flt.label} ({count})
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {activeTab === 'enemies' && isLevel1EnemyLimited && (
                    <div
                      data-testid="level1-enemy-limit-banner"
                      className="p-2.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-[11px] text-[#116E67] space-y-0.5"
                    >
                      <div className="font-extrabold">
                        Враги на Уровне 1: {placedEnemyCount} / {maxLevel1Enemies}
                      </div>
                      <div>
                        {maxLevel1Enemies > LEVEL1_MAX_ENEMIES
                          ? `Свободное строительство открыто! На расширенном Уровне 1 можно разместить до ${maxLevel1Enemies} противников.`
                          : 'Выбери любого противника и поставь одного на карту. На этом уровне можно разместить только одного врага.'}
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-1.5">
                    {onOpenCustomCreator &&
                      (() => {
                        const categoryButtonMeta: Record<
                          LevelEditorLibraryTab,
                          {
                            category: 'block' | 'decor' | 'collectible' | 'hazard' | 'enemy';
                            label: string;
                            hint: string;
                            testId: string;
                          }
                        > = {
                          blocks: {
                            category: 'block',
                            label: '+ Платформа',
                            hint: 'Создай или загрузи свою платформу с прозрачным фоном',
                            testId: 'add-custom-block-btn',
                          },
                          decor: {
                            category: 'decor',
                            label: lesson3Level2Mode ? '+ Украшение' : '+ Декор',
                            hint: 'Создай или загрузи своё украшение для уровня',
                            testId: 'add-custom-decor-btn',
                          },
                          bonuses: {
                            category: 'collectible',
                            label: lesson3Level2Mode ? '+ Монета / бонус' : '+ Бонус',
                            hint: 'Создай свою монету, кристалл или награду',
                            testId: 'add-custom-collectible-btn',
                          },
                          hazards: {
                            category: 'hazard',
                            label: lesson3Level2Mode ? '+ Препятствие' : '+ Опасность',
                            hint: 'Создай своё препятствие или ловушку',
                            testId: 'add-custom-hazard-btn',
                          },
                          enemies: {
                            category: 'enemy',
                            label: '+ Враг',
                            hint: 'Создай собственного противника с поведением ИИ',
                            testId: 'add-custom-enemy-btn',
                          },
                          'my-materials': {
                            category: 'collectible',
                            label: '+ Создать свой объект',
                            hint: 'Опиши идею, скопируй промпт для ИИ и загрузи готовый PNG',
                            testId: 'my-materials-create-card',
                          },
                        };
                        const cfg = categoryButtonMeta[effectiveCatalogTab];
                        return (
                          <button
                            type="button"
                            data-testid={
                              effectiveCatalogTab === 'my-materials'
                                ? 'my-materials-create-card'
                                : cfg.testId
                            }
                            title={cfg.hint}
                            onClick={() => {
                              soundFx.playClick();
                              if (typeof document !== 'undefined' && document.fullscreenElement) {
                                void document.exitFullscreen?.().catch(() => {});
                              }
                              onOpenCustomCreator(cfg.category);
                            }}
                            className="col-span-2 min-h-[34px] px-2.5 py-1.5 rounded-xl border border-dashed border-[#20B5A7] bg-[#EAF8F6]/80 hover:bg-[#EAF8F6] text-[#116E67] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span>{cfg.label.replace(/^\+\s*/, '')}</span>
                          </button>
                        );
                      })()}

                    {currentTabItems.map((item) => {
                      const selected = activeTool === 'brush' && selectedBrush.ref === item.ref;
                      const tooltipStr = item.tooltipText || item.description || item.roleLabel;
                      const isAnimatedEnemy =
                        item.kind === 'enemy' &&
                        (selected || hoveredCatalogItem?.ref === item.ref) &&
                        enemyAnimStep >= 0;
                      return (
                        <button
                          key={item.ref}
                          type="button"
                          data-testid={`palette-item-${item.ref}`}
                          title={tooltipStr}
                          aria-label={`${item.title}: ${tooltipStr}`}
                          onMouseEnter={() => setHoveredCatalogItem(item)}
                          onMouseLeave={() =>
                            setHoveredCatalogItem((prev) =>
                              prev?.ref === item.ref ? null : prev,
                            )
                          }
                          onFocus={() => setHoveredCatalogItem(item)}
                          onBlur={() =>
                            setHoveredCatalogItem((prev) =>
                              prev?.ref === item.ref ? null : prev,
                            )
                          }
                          onClick={() => handleSelectCatalogItem(item)}
                          className={`p-2 rounded-xl border flex flex-col items-center justify-between gap-1 text-center cursor-pointer transition-all min-h-[88px] h-full ${
                            selected
                              ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/30 shadow-xs'
                              : 'bg-white border-[#DFE9E7] hover:border-[#20B5A7]/70 hover:shadow-2xs'
                          }`}
                        >
                          <div className="w-10 h-10 rounded-lg bg-[#0F1822]/5 border border-[#EDF3F2] p-1 flex items-center justify-center shrink-0">
                            {renderPaletteVisual(
                              item.ref,
                              item.title,
                              'w-full h-full object-contain',
                              isAnimatedEnemy,
                            )}
                          </div>
                          <div className="w-full min-w-0 flex flex-col items-center gap-0.5">
                            <div className="text-[11px] font-extrabold text-[#263D45] leading-snug break-words w-full">
                              {item.title}
                            </div>
                            {item.kind === 'enemy' && item.enemyMovementType ? (
                              <span
                                className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                                  item.enemyMovementType === 'air'
                                    ? 'bg-[#E0F2FE] text-[#0369A1]'
                                    : item.enemyMovementType === 'boss'
                                      ? 'bg-[#FFF3EF] text-[#C64528]'
                                      : 'bg-[#EAF8F6] text-[#116E67]'
                                }`}
                              >
                                {ENEMY_MOVEMENT_BADGES[item.enemyMovementType]}
                              </span>
                            ) : (
                              <div className="text-[10px] font-semibold text-[#667D82] leading-tight break-words w-full">
                                {item.roleLabel}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {activeTab !== 'hero' && activeTab !== 'goal' && activeTab !== 'background' && (
              <div
                data-testid="catalog-item-tooltip"
                className="px-2.5 py-1.5 border-t border-[#DFE9E7] bg-[#F8FBFA] text-[11px] text-[#263D45] leading-snug shrink-0 min-h-[46px] flex items-center gap-2"
              >
                {(() => {
                  const previewItem =
                    hoveredCatalogItem ||
                    currentTabItems.find((it) => it.ref === selectedBrush.ref) ||
                    null;
                  if (!previewItem) {
                    return (
                      <span className="text-[#667D82]">
                        Наведи на объект — увидишь, как он работает в игре.
                      </span>
                    );
                  }
                  const animatePreview = previewItem.kind === 'enemy' && enemyAnimStep >= 0;
                  return (
                    <>
                      {previewItem.kind === 'enemy' && (
                        <div className="w-9 h-9 rounded-lg bg-[#0F1822] border border-slate-700 flex items-center justify-center p-1 shrink-0">
                          {renderPaletteVisual(
                            previewItem.ref,
                            previewItem.title,
                            'w-full h-full object-contain',
                            animatePreview,
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 flex flex-col justify-center">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-[#116E67] truncate">
                            {previewItem.title}
                          </span>
                          {previewItem.kind === 'enemy' && previewItem.enemyMovementType && (
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold shrink-0 ${
                                previewItem.enemyMovementType === 'air'
                                  ? 'bg-[#E0F2FE] text-[#0369A1]'
                                  : previewItem.enemyMovementType === 'boss'
                                    ? 'bg-[#FFF3EF] text-[#C64528]'
                                    : 'bg-[#EAF8F6] text-[#116E67]'
                              }`}
                            >
                              {ENEMY_MOVEMENT_BADGES[previewItem.enemyMovementType]}
                            </span>
                          )}
                        </div>
                        <span className="text-[#4C656C] line-clamp-2 mt-0.5">
                          {previewItem.tooltipText || previewItem.description || previewItem.roleLabel}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </aside>
        </div>

        {/* Fullscreen Popover Modals & Live Play Test inside editorRootRef so native requestFullscreen keeps them interactive */}
        {settingsModalOpen && (isFullscreen || !simplifiedLesson2) && (
          <div className={`${isFullscreen || browserFullscreen ? 'absolute' : 'fixed'} inset-0 z-[55] bg-[#14282E]/45 backdrop-blur-xs flex items-center justify-center p-4`}>
            <div className="w-full max-w-lg rounded-2xl bg-white border border-[#DFE9E7] text-[#263D45] p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-extrabold text-base text-[#263D45]">
                  Настройки уровня и сброс
                </h3>
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(false)}
                  className="p-1.5 rounded-xl bg-[#F4F8F7] text-[#4C656C] hover:text-[#263D45] cursor-pointer"
                  aria-label="Закрыть настройки"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSettingsContent(false)}
            </div>
          </div>
        )}

        {helpModalOpen && (
          <div className={`${isFullscreen || browserFullscreen ? 'absolute' : 'fixed'} inset-0 z-[55] bg-[#14282E]/45 backdrop-blur-xs flex items-center justify-center p-4`}>
            <div className="w-full max-w-md rounded-2xl bg-white border border-[#DFE9E7] text-[#263D45] p-5 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-extrabold text-base text-[#263D45]">
                  Управление редактором
                </h3>
                <button
                  type="button"
                  onClick={() => setHelpModalOpen(false)}
                  className="p-1.5 rounded-xl bg-[#F4F8F7] text-[#4C656C] hover:text-[#263D45] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ul className="space-y-1.5 text-xs text-[#4C656C]">
                <li>• <strong className="text-[#263D45]">Кисть (B)</strong> — нажми или проведи по сетке, чтобы поставить блоки и объекты.</li>
                <li>• <strong className="text-[#263D45]">Выбор (V)</strong> — нажми и перетащи любой блок, старт или портал; <kbd className="px-1.5 py-0.5 bg-[#F4F8F7] border border-[#DFE9E7] rounded text-[#263D45]">Del</kbd> удаляет.</li>
                <li>• <strong className="text-[#263D45]">Ластик (E) или Правая кнопка</strong> — быстрое удаление.</li>
                <li>• <strong className="text-[#263D45]">Рука (H) или Пробел+тянуть</strong> — перемещение по карте.</li>
                <li>• <strong className="text-[#263D45]">Мини-карта внизу</strong> — быстрый прыжок к любой части уровня.</li>
                <li>• <strong className="text-[#263D45]">G</strong> — сетка, <strong className="text-[#263D45]">+ / - / 0</strong> — масштаб и вместить, <strong className="text-[#263D45]">Ctrl+Z / Ctrl+Y</strong> — отмена и повтор.</li>
              </ul>
              <div className="pt-2 border-t border-[#E6EFED] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleReplayOnboarding}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#199C90] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Пройти обучение заново
                </button>
              </div>
            </div>
          </div>
        )}

        {uiThemeModalOpen && onUpdateProject && (
          <div
            className={`${isFullscreen || browserFullscreen ? 'absolute' : 'fixed'} inset-0 z-[55] bg-[#14282E]/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5`}
            role="dialog"
            aria-modal="true"
            onClick={() => setUiThemeModalOpen(false)}
          >
            <div
              className="w-full max-w-6xl max-h-[92vh] rounded-3xl bg-[#F8FBFA] border border-[#DFE9E7] text-[#263D45] shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3 bg-white border-b border-[#DFE9E7] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 text-sm font-display font-extrabold text-[#263D45]">
                  <Palette className="w-4 h-4 text-[#20B5A7]" />
                  <span>Интерфейс игры</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUiThemeModalOpen(false)}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Готово</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                <GameUiStudioPanel
                  project={project}
                  activeLevelIdx={levelIndex}
                  onUpdateProject={onUpdateProject}
                />
              </div>
            </div>
          </div>
        )}

        {simplifiedLesson2 && rulesModalOpen && onUpdateProject && (() => {
          const rules = migrateGameRulesToV5(
            project.runnerGame.gameRules || createDefaultGameRules(),
          );
          const currentLives = Math.max(1, Math.min(5, project.runnerGame.lives || 3));
          const currentTimerMode: TimerMode = rules.timerMode || 'off';
          const currentClearPts = rules.levelClearBonusPoints ?? 100;
          const currentDiff = (tilemap.difficultyPreset || 'easy') as PlatformerDifficultyPreset;
          const updateCompactRules = (
            nextGoal: PrimaryGoalConfig,
            nextTimerMode?: TimerMode,
            nextTimerSec?: number,
            nextClearPts?: number,
          ) => {
            onUpdateLevel(
              { primaryGoal: nextGoal },
              'Обновлены правила уровня',
              describeLevelGoalForChild(nextGoal),
            );
            onUpdateProject((prev) => {
              const prevR = migrateGameRulesToV5(
                prev.runnerGame.gameRules || createDefaultGameRules(),
              );
              return {
                ...prev,
                runnerGame: {
                  ...prev.runnerGame,
                  gameRules: {
                    ...prevR,
                    goalTemplateId: primaryGoalToLegacyTemplate(nextGoal.type),
                    primaryGoal: nextGoal,
                    timerMode: nextTimerMode ?? prevR.timerMode,
                    timerSeconds: nextTimerSec ?? prevR.timerSeconds,
                    levelClearBonusPoints:
                      (nextClearPts as typeof prevR.levelClearBonusPoints) ??
                      prevR.levelClearBonusPoints,
                    gameSetupConfigured: true,
                  },
                },
              };
            });
          };

          return (
            <div
              data-testid="editor-compact-rules-modal"
              role="dialog"
              aria-modal="true"
              className={`${isFullscreen || browserFullscreen ? 'absolute' : 'fixed'} inset-0 z-[56] bg-[#14282E]/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5`}
              onClick={() => setRulesModalOpen(false)}
            >
              <div
                className="w-full max-w-xl max-h-[90dvh] rounded-3xl bg-white border-2 border-[#20B5A7]/45 text-[#263D45] shadow-2xl flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-3.5 bg-[#EAF8F6] border-b border-[#BCE6E0] flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#168E86]" />
                    <h3 className="font-display font-extrabold text-base text-[#263D45]">
                      Правила игры
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRulesModalOpen(false)}
                    className="p-1.5 rounded-xl bg-white text-[#4C656C] hover:text-[#263D45] cursor-pointer"
                    aria-label="Закрыть правила игры"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
                  {/* Primary Goal Mission Constructor */}
                  <MissionConstructorPanel
                    project={project}
                    level={level}
                    rules={rules}
                    simplifiedLesson2={simplifiedLesson2}
                    compact
                    onChangePrimaryGoal={(nextGoal) => {
                      const hasGoalTimer = (Number(nextGoal.timerSeconds) || 0) > 0;
                      updateCompactRules(
                        nextGoal,
                        hasGoalTimer ? 'custom' : 'off',
                        hasGoalTimer ? nextGoal.timerSeconds : rules.timerSeconds,
                      );
                    }}
                    onJumpToEditorTab={(tab) => {
                      setRulesModalOpen(false);
                      setSidebarCollapsed(false);
                      setActiveTab(tab);
                    }}
                  />

                  {/* Lives & Clear Points */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
                      <div className="font-extrabold text-[#263D45] flex items-center gap-1.5">
                        <Heart className="w-4 h-4 text-[#EF4444]" />
                        <span>Жизни героя: {currentLives}</span>
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {[1, 2, 3, 4, 5].map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            onClick={() => onUpdateLives?.(lv)}
                            className={`min-h-[34px] rounded-lg border font-extrabold cursor-pointer tabular-nums ${
                              currentLives === lv
                                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                                : 'bg-white border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            {lv}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
                      <div className="font-extrabold text-[#263D45] flex items-center gap-1.5">
                        <Flag className="w-4 h-4 text-[#9679DD]" />
                        <span>Очки за победу</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {([100, 250, 500] as const).map((pts) => (
                          <button
                            key={pts}
                            type="button"
                            onClick={() => updateCompactRules(currentLevelGoal, undefined, undefined, pts)}
                            className={`min-h-[34px] rounded-lg border font-extrabold cursor-pointer tabular-nums ${
                              currentClearPts === pts
                                ? 'bg-[#9679DD] border-[#9679DD] text-white'
                                : 'bg-white border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            +{pts}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Timer */}
                  <div className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
                    <div className="font-extrabold text-[#263D45] flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#F28C69]" />
                      <span>Таймер уровня</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'off', label: 'Отключён', seconds: 60 },
                          { id: '60', label: '60 сек', seconds: 60 },
                          { id: '90', label: '90 сек', seconds: 90 },
                          { id: '120', label: '120 сек', seconds: 120 },
                          { id: 'custom', label: 'Своё время', seconds: 75 },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            const secs =
                              t.id === 'custom'
                                ? Math.max(15, Number(rules.timerSeconds) || 75)
                                : t.seconds;
                            const nextGoal =
                              currentLevelGoal.type === 'timed'
                                ? {
                                    ...currentLevelGoal,
                                    timerSeconds: secs,
                                    label: `Пройти маршрут за ${secs} сек`,
                                  }
                                : currentLevelGoal;
                            updateCompactRules(nextGoal, t.id, secs);
                          }}
                          className={`min-h-[34px] px-2.5 rounded-lg border font-extrabold cursor-pointer ${
                            currentTimerMode === t.id
                              ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                              : 'bg-white border-[#DFE9E7] text-[#263D45]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    {currentTimerMode === 'custom' && (
                      <div className="flex items-center gap-2 pt-1">
                        <span className="font-bold text-[#4C656C]">Секунд:</span>
                        <input
                          type="number"
                          min={15}
                          max={300}
                          value={rules.timerSeconds || 75}
                          onChange={(e) => {
                            const secs = Math.max(15, Math.min(300, Number(e.target.value) || 60));
                            const nextGoal =
                              currentLevelGoal.type === 'timed'
                                ? {
                                    ...currentLevelGoal,
                                    timerSeconds: secs,
                                    label: `Пройти маршрут за ${secs} сек`,
                                  }
                                : currentLevelGoal;
                            updateCompactRules(nextGoal, 'custom', secs);
                          }}
                          className="w-20 px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white font-extrabold tabular-nums"
                        />
                      </div>
                    )}
                  </div>

                  {/* Difficulty */}
                  <div className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
                    <div className="font-extrabold text-[#263D45]">Сложность игры</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'easy', label: 'Лёгкая' },
                          { id: 'medium', label: 'Средняя' },
                          { id: 'hard', label: 'Сложная' },
                        ] as const
                      ).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => applyDifficultyPreset(d.id)}
                          className={`min-h-[36px] rounded-xl border font-extrabold cursor-pointer ${
                            currentDiff === d.id
                              ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                              : 'bg-white border-[#DFE9E7] text-[#263D45]'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3 bg-white border-t border-[#DFE9E7] flex items-center justify-end shrink-0">
                  <button
                    type="button"
                    data-testid="compact-rules-done-btn"
                    onClick={() => setRulesModalOpen(false)}
                    className="min-h-[40px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Готово
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {missionPreviewOpen && (
          <div
            data-testid="editor-mission-preview-modal"
            role="dialog"
            aria-modal="true"
            className={`${isFullscreen || browserFullscreen ? 'absolute' : 'fixed'} inset-0 z-[57] bg-[#14282E]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5`}
            onClick={() => setMissionPreviewOpen(false)}
          >
            <div
              className="w-full max-w-3xl max-h-[92dvh] rounded-3xl bg-white border-2 border-[#20B5A7]/45 text-[#263D45] shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 bg-[#EAF8F6] border-b border-[#BCE6E0] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <Eye className="w-5 h-5 text-[#168E86]" />
                  <h3 className="font-display font-extrabold text-base text-[#263D45]">
                    Как игрок увидит миссию
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMissionPreviewOpen(false)}
                  className="p-1.5 rounded-xl bg-white text-[#4C656C] hover:text-[#263D45] cursor-pointer"
                  aria-label="Закрыть предпросмотр миссии"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div
                  ref={missionPreviewStageRef}
                  className="relative aspect-video w-full rounded-2xl overflow-hidden border-2 border-[#DFE9E7] bg-[#10222A] shadow-md select-none"
                >
                  <MissionBriefingOverlay
                    project={project}
                    levelIndex={levelIndex}
                    stageScale={missionPreviewScale}
                    previewOnly
                    onStart={() => setMissionPreviewOpen(false)}
                    onSkip={() => setMissionPreviewOpen(false)}
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
                  <div className="text-xs font-extrabold text-[#263D45]">
                    Так задачи отобразятся на экране во время игры (HUD):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {missionBriefingTasks.map((task) => (
                      <div
                        key={task.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-extrabold tabular-nums"
                      >
                        <MissionTaskSvgIcon kind={task.kind} className="w-4 h-4 shrink-0" />
                        <span>{task.shortHudLabel}</span>
                        {task.kind !== 'portal' && task.kind !== 'timer' && (
                          <span className="text-[#5EEAD4]">
                            0/{task.targetCount ?? 1}
                          </span>
                        )}
                        {task.kind === 'timer' && task.targetCount && (
                          <span className="text-[#7DD3FC]">{task.targetCount}с</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {missionBlockerOpen && (
          <div
            data-testid="editor-mission-blocker-modal"
            role="dialog"
            aria-modal="true"
            className={`${isFullscreen || browserFullscreen ? 'absolute' : 'fixed'} inset-0 z-[58] bg-[#14282E]/65 backdrop-blur-xs flex items-center justify-center p-4`}
            onClick={() => setMissionBlockerOpen(false)}
          >
            <div
              className="w-full max-w-lg rounded-3xl bg-white border-2 border-[#F3C54A] text-[#263D45] p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/30 overflow-hidden shrink-0 flex items-end justify-center">
                  <SpriteImage
                    spriteKey={getMarkSpriteKey('thinking')}
                    alt="Марк"
                    className="w-full h-full object-contain object-bottom"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#B45309]">
                    Проверка миссии перед тестом
                  </div>
                  <h3 className="font-display font-extrabold text-base text-[#263D45] leading-snug">
                    На карте ещё не хватает элементов для выбранной миссии
                  </h3>
                  <p className="text-xs text-[#4C656C] leading-relaxed">
                    Чтобы игрок мог выполнить все задания, добавь недостающие объекты на карту или измени условия миссии.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {missionValidation.issues.map((issue) => (
                  <div
                    key={issue.code}
                    className="p-3 rounded-2xl bg-[#FFF8EB] border border-[#F3C54A] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-bold text-[#6E4900] flex-1 min-w-[200px]">
                      {issue.message}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setMissionBlockerOpen(false);
                        if (issue.fixTab === 'mission') {
                          if (simplifiedLesson2) setRulesModalOpen(true);
                          else {
                            setSidebarCollapsed(false);
                            setActiveTab('goal');
                          }
                        } else {
                          setSidebarCollapsed(false);
                          setActiveTab(issue.fixTab);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#F3C54A] text-[#263D45] font-extrabold hover:bg-[#FFF3CC] cursor-pointer shrink-0"
                    >
                      {issue.fixLabel}
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setMissionBlockerOpen(false);
                    if (simplifiedLesson2) {
                      setRulesModalOpen(true);
                    } else {
                      setSidebarCollapsed(false);
                      setActiveTab('goal');
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-extrabold text-[#263D45] cursor-pointer"
                >
                  Изменить миссию
                </button>
                <button
                  type="button"
                  onClick={() => setMissionBlockerOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
                >
                  Вернуться к карте
                </button>
              </div>
            </div>
          </div>
        )}

        <LevelEditorOnboarding
          open={tourOpen && !isPlayTesting}
          containerRef={editorRootRef}
          onClose={(completed) => handleCloseTour(completed)}
        />

        {isPlayTesting && (
          <div
            className={`${isFullscreen || browserFullscreen ? 'absolute' : 'fixed'} inset-0 z-[60] bg-[#0B1218] text-white flex items-center justify-center p-2 sm:p-3 overflow-hidden`}
            data-testid="level-editor-playtest"
          >
            <div className="w-full h-full flex items-center justify-center relative">
              <PlayPreviewStage
                key={`editor-playtest-${levelIndex}-${playTestNonce}`}
                project={project}
                activeLevelIndex={levelIndex}
                previewTarget="level"
                autoStartLevel
                editorPlaytestMinimal
                onExitEditorPlaytest={closePlayTest}
                allowDebugToggles={project.experienceMode === 'pro'}
                defaultShowSafeZones={false}
                onPlayTested={() => {
                  onPlayTested?.();
                  onPlayTestRequest?.();
                }}
                onPlayProgress={(progressInfo) => {
                  onPlayProgressExtra?.(progressInfo);
                  const { moved, jumped, completed } = progressInfo;
                  if (completed) {
                    playtestCompletedInSessionRef.current = true;
                  }
                  if (!simplifiedLesson2 || !onUpdateProject) return;
                  if (!moved && !jumped && !completed) return;
                  onUpdateProject((prev) => {
                    const prevM2 = prev.missions['mission-02'] ?? {
                      missionId: 'mission-02',
                      status: 'in_progress' as const,
                      steps: {},
                    };
                    const prevQ = prevM2.lesson2Quests ?? { completedIds: [] };
                    const nextMovedOrJumped = Boolean(prevQ.playtestMovedOrJumped || moved || jumped);
                    const nextReached = Boolean(prevQ.playtestReachedFinish || completed);
                    const nextLaunched = Boolean(prevQ.playtestLaunched || true);
                    const shouldClearFreeBuildRetest = Boolean(
                      prevQ.freeBuildUnlocked && prevQ.freeBuildNeedsRetest,
                    );
                    if (
                      prevQ.playtestLaunched === nextLaunched &&
                      prevQ.playtestMovedOrJumped === nextMovedOrJumped &&
                      prevQ.playtestReachedFinish === nextReached &&
                      !shouldClearFreeBuildRetest
                    ) {
                      return prev;
                    }
                    return {
                      ...prev,
                      missions: {
                        ...prev.missions,
                        'mission-02': {
                          ...prevM2,
                          lesson2Quests: {
                            ...prevQ,
                            playtestLaunched: nextLaunched,
                            playtestMovedOrJumped: nextMovedOrJumped,
                            playtestReachedFinish: nextReached,
                            ...(shouldClearFreeBuildRetest ? { freeBuildNeedsRetest: false } : {}),
                          },
                        },
                      },
                    };
                  });
                }}
                onLevelCompleted={() => {
                  playtestCompletedInSessionRef.current = true;
                  onLevelCompleted?.();
                }}
              />
            </div>
          </div>
        )}
      </div>
      )}

      {/* Inline Collapsible Settings when outside Fullscreen */}
      {!isFullscreen && (
        <>

          <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setSettingsModalOpen((v) => !v)}
              className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4C656C] cursor-pointer"
            >
              <span>
                {simplifiedLesson2
                  ? 'Дополнительные настройки уровня (сложность, жизни, очистка)'
                  : 'Дополнительные настройки уровня (сложность, скорость, прыжок, очистка)'}
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${settingsModalOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {settingsModalOpen && (
              <div className="p-4 border-t border-[#EDF3F2]">{renderSettingsContent(false)}</div>
            )}
          </div>
        </>
      )}

      {/* Integrated Live Play Test Overlay fallback when compact inline Lesson 2 card is used */}
      {!(isFullscreen || !simplifiedLesson2) && isPlayTesting && (
        <div
          className="fixed inset-0 z-[60] bg-[#0B1218] text-white flex items-center justify-center p-2 sm:p-3 overflow-hidden"
          data-testid="level-editor-playtest"
        >
          <div className="w-full h-full flex items-center justify-center relative">
            <PlayPreviewStage
              key={`editor-playtest-${levelIndex}-${playTestNonce}`}
              project={project}
              activeLevelIndex={levelIndex}
              previewTarget="level"
              autoStartLevel
              editorPlaytestMinimal
              onExitEditorPlaytest={closePlayTest}
              allowDebugToggles={project.experienceMode === 'pro'}
              defaultShowSafeZones={false}
              onPlayTested={() => {
                onPlayTested?.();
                onPlayTestRequest?.();
              }}
              onPlayProgress={(progressInfo) => {
                onPlayProgressExtra?.(progressInfo);
                const { moved, jumped, completed } = progressInfo;
                if (completed) {
                  playtestCompletedInSessionRef.current = true;
                }
                if (!simplifiedLesson2 || !onUpdateProject) return;
                if (!moved && !jumped && !completed) return;
                onUpdateProject((prev) => {
                  const prevM2 = prev.missions['mission-02'] ?? {
                    missionId: 'mission-02',
                    status: 'in_progress' as const,
                    steps: {},
                  };
                  const prevQ = prevM2.lesson2Quests ?? { completedIds: [] };
                  const nextMovedOrJumped = Boolean(prevQ.playtestMovedOrJumped || moved || jumped);
                  const nextReached = Boolean(prevQ.playtestReachedFinish || completed);
                  const nextLaunched = Boolean(prevQ.playtestLaunched || true);
                  const shouldClearFreeBuildRetest = Boolean(
                    prevQ.freeBuildUnlocked && prevQ.freeBuildNeedsRetest,
                  );
                  if (
                    prevQ.playtestLaunched === nextLaunched &&
                    prevQ.playtestMovedOrJumped === nextMovedOrJumped &&
                    prevQ.playtestReachedFinish === nextReached &&
                    !shouldClearFreeBuildRetest
                  ) {
                    return prev;
                  }
                  return {
                    ...prev,
                    missions: {
                      ...prev.missions,
                      'mission-02': {
                        ...prevM2,
                        lesson2Quests: {
                          ...prevQ,
                          playtestLaunched: nextLaunched,
                          playtestMovedOrJumped: nextMovedOrJumped,
                          playtestReachedFinish: nextReached,
                          ...(shouldClearFreeBuildRetest ? { freeBuildNeedsRetest: false } : {}),
                        },
                      },
                    },
                  };
                });
              }}
              onLevelCompleted={() => {
                playtestCompletedInSessionRef.current = true;
                onLevelCompleted?.();
              }}
            />
          </div>
        </div>
      )}
      <input
        ref={bgUploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        data-testid="editor-bg-upload-input"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLevelBackgroundUpload(f);
          e.currentTarget.value = '';
        }}
      />
    </div>
  );
}
