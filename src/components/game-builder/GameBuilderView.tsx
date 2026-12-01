import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Gamepad2,
  Image as ImageIcon,
  Layers,
  Layout,
  LayoutGrid,
  Mountain,
  Music,
  Plus,
  RotateCcw,
  Scissors,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  ALL_OBJECT_REFS,
  BACKGROUND_PRESETS,
  CHARACTER_PRESETS,
  GROUND_PRESETS,
  NEUTRAL_HERO_PRESETS,
  OBJECT_PRESETS,
  PORTAL_PRESETS,
  THEME_PACKS,
  getDefaultGroundRefForTheme,
  getDefaultPortalRefForTheme,
  preloadStarterRasterAssets,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import { saveAssetBlob } from '../../storage/indexeddb';
import {
  appendBuildEvent,
  buildDefaultLevelsForTheme,
  hasCustomizedLevels,
  unlockAchievementOnce,
} from '../../storage/projectFactory';
import type {
  AssetPurpose,
  BackgroundBrightness,
  BuilderSection,
  ButtonSkin,
  DensityPreset,
  JumpPreset,
  LayoutPresetId,
  ObjectItemSettings,
  PatternPreset,
  PoseKey,
  Project,
  RunnerGameConfig,
  RunnerLevelConfig,
  SaveStatus,
  SpeedPreset,
  ThemeId,
  TitleFontId,
  TitleStyle,
} from '../../types/project';
import { analyzeLevelBalance } from '../../utils/balanceCheck';
import { runTechnicalImageCheck } from '../../utils/imageTechnicalCheck';
import { soundFx } from '../../utils/soundFx';
import { GENERATED_IMAGES } from '../../utils/spriteAssets';
import { AssetBlobImage, SpriteImage } from '../common/SpriteImage';
import { GameRulesStep } from '../mission-runner/steps/GameRulesStep';
import { MoodboardModal, MoodboardSidebar } from '../studio/MoodboardPanel';
import { CodeLabModal } from './CodeLabModal';
import { HtmlExportModal } from './HtmlExportModal';
import { PlayPreviewStage } from './PlayPreviewStage';
import { PosterBuilderModal } from './PosterBuilderModal';
import { SoundLabPanel } from './SoundLabPanel';
import { SpriteSheetCutterModal } from './SpriteSheetCutterModal';

interface GameBuilderViewProps {
  project: Project;
  saveStatus: SaveStatus;
  initialSection?: BuilderSection;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onExportZip: () => void;
  onReturnToLesson?: () => void;
}

type GuidedStepId = 'layout' | 'title' | 'button' | 'hero' | 'world' | 'items' | 'obstacles';

const GUIDED_STEPS: Array<{
  id: GuidedStepId;
  label: string;
  target: 'menu' | 'level';
  tip: string;
}> = [
  {
    id: 'layout',
    label: '1. Экран',
    target: 'menu',
    tip: 'Выбери, где на стартовом экране стоит главный герой.',
  },
  {
    id: 'title',
    label: '2. Заголовок',
    target: 'menu',
    tip: 'Настрой название, цвет и стиль текста, чтобы его легко было прочитать.',
  },
  {
    id: 'button',
    label: '3. Кнопка',
    target: 'menu',
    tip: 'Сделай кнопку старта заметной: подбери форму, цвет и надпись.',
  },
  {
    id: 'hero',
    label: '4. Герой',
    target: 'menu',
    tip: 'Выбери своего героя и посмотри его 5 поз движения.',
  },
  {
    id: 'world',
    label: '5. Мир',
    target: 'level',
    tip: 'Выбери мир и фон для уровня. Можно загрузить и свою картинку!',
  },
  {
    id: 'items',
    label: '6. Предметы',
    target: 'level',
    tip: 'Выбери, что герой собирает на уровне и сколько очков это даёт.',
  },
  {
    id: 'obstacles',
    label: '7. Преграды',
    target: 'level',
    tip: 'Выбери препятствия на пути героя и проверь игру кнопкой Play.',
  },
];

const TITLE_COLORS = ['#FFFFFF', '#F3C54A', '#7AE4D9', '#263D45', '#C4B0F7'];
const BUTTON_COLORS = ['#F3C54A', '#20B5A7', '#9679DD', '#F28C69', '#263D45'];

function mapSectionToGuidedStep(sec: BuilderSection): GuidedStepId {
  switch (sec) {
    case 'character':
      return 'hero';
    case 'backgrounds':
      return 'world';
    case 'collectibles':
      return 'items';
    case 'obstacles':
      return 'obstacles';
    default:
      return 'layout';
  }
}

const SECTION_ITEMS: Array<{
  id: BuilderSection;
  label: string;
  icon: typeof Layout;
}> = [
  { id: 'start-screen', label: 'Стартовый экран', icon: Layout },
  { id: 'character', label: 'Персонаж и позы', icon: User },
  { id: 'backgrounds', label: 'Фон и тема', icon: Mountain },
  { id: 'collectibles', label: 'Предметы', icon: Sparkles },
  { id: 'obstacles', label: 'Препятствия', icon: ShieldAlert },
  { id: 'levels', label: 'Сложность', icon: Layers },
  { id: 'sound-lab', label: 'Звук (Sound Lab)', icon: Music },
  { id: 'poster', label: 'Афиша', icon: ImageIcon },
];

const POSE_SLOTS: Array<{ key: PoseKey; label: string }> = [
  { key: 'idle', label: 'Idle (стоит)' },
  { key: 'runA', label: 'Run A (шаг 1)' },
  { key: 'runB', label: 'Run B (шаг 2)' },
  { key: 'jump', label: 'Jump (прыжок)' },
  { key: 'fall', label: 'Fall (вниз)' },
];

export function GameBuilderView({
  project,
  saveStatus,
  initialSection = 'start-screen',
  onUpdateProject,
  onExportZip,
  onReturnToLesson,
}: GameBuilderViewProps) {
  const [builderMode, setBuilderMode] = useState<'guided' | 'advanced'>(() =>
    initialSection === 'levels' || initialSection === 'sound-lab' || initialSection === 'poster'
      ? 'advanced'
      : 'guided',
  );
  const [guidedStep, setGuidedStep] = useState<GuidedStepId>(() =>
    mapSectionToGuidedStep(initialSection),
  );
  const [section, setSection] = useState<BuilderSection>(initialSection);
  const [activeLevelIdx, setActiveLevelIdx] = useState(0);
  const [previewTarget, setPreviewTarget] = useState<'menu' | 'level'>('menu');
  const [focusPlay, setFocusPlay] = useState(false);

  const [codeLabOpen, setCodeLabOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [cutterOpen, setCutterOpen] = useState(false);
  const [htmlExportOpen, setHtmlExportOpen] = useState(false);
  const [moodboardOpen, setMoodboardOpen] = useState(false);
  const [guidedMoodboardMobile, setGuidedMoodboardMobile] = useState(false);

  const [customObjOpen, setCustomObjOpen] = useState<'collectible' | 'hazard' | 'enemy' | null>(null);
  const [customObjKind, setCustomObjKind] = useState<'collectible' | 'hazard' | 'enemy'>('collectible');
  const [customObjName, setCustomObjName] = useState('');
  const [customObjPromptCopied, setCustomObjPromptCopied] = useState(false);
  const [alphaWarning, setAlphaWarning] = useState<string | null>(null);
  const [editingObjRef, setEditingObjRef] = useState<string | null>(null);
  const [rasterUrls, setRasterUrls] = useState<Record<string, string>>({});

  const [renamingLevelId, setRenamingLevelId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [markOpen, setMarkOpen] = useState(true);
  const [activeMiniTask, setActiveMiniTask] = useState<0 | 1 | 2>(0);
  const [markUndoSnapshot, setMarkUndoSnapshot] = useState<RunnerGameConfig | null>(null);
  const [markUndoLabel, setMarkUndoLabel] = useState<string | null>(null);
  const [runPreviewTick, setRunPreviewTick] = useState(0);
  const [pendingThemeConfirm, setPendingThemeConfirm] = useState<ThemeId | null>(null);

  const poseUploadRef = useRef<HTMLInputElement>(null);
  const [uploadPoseTarget, setUploadPoseTarget] = useState<PoseKey>('idle');
  const assetUploadRef = useRef<HTMLInputElement>(null);
  const [assetUploadKind, setAssetUploadKind] = useState<
    'background' | 'obstacle' | 'collectible' | 'hazard' | 'enemy'
  >('background');

  useEffect(() => {
    let active = true;
    const targetRefs = Array.from(
      new Set([...ALL_OBJECT_REFS, ...BACKGROUND_PRESETS.map((b) => b.ref)]),
    );
    preloadStarterRasterAssets(targetRefs)
      .then(async () => {
        const pairs = await Promise.all(
          targetRefs.map(async (ref) => [ref, await resolvePresetAssetDataUrlAsync(ref)] as const),
        );
        if (!active) return;
        const map: Record<string, string> = {};
        for (const [k, v] of pairs) {
          if (v) map[k] = v;
        }
        setRasterUrls(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSection(initialSection);
    setGuidedStep(mapSectionToGuidedStep(initialSection));
    if (
      initialSection === 'levels' ||
      initialSection === 'sound-lab' ||
      initialSection === 'poster'
    ) {
      setBuilderMode('advanced');
    }
    if (initialSection === 'start-screen') {
      setPreviewTarget('menu');
    } else if (
      initialSection === 'backgrounds' ||
      initialSection === 'collectibles' ||
      initialSection === 'obstacles' ||
      initialSection === 'levels'
    ) {
      setPreviewTarget('level');
    }
  }, [initialSection]);

  useEffect(() => {
    if (activeLevelIdx >= project.runnerGame.levels.length) {
      setActiveLevelIdx(Math.max(0, project.runnerGame.levels.length - 1));
    }
  }, [activeLevelIdx, project.runnerGame.levels.length]);

  useEffect(() => {
    if (section !== 'character' && !(builderMode === 'guided' && guidedStep === 'hero')) return;
    const id = window.setInterval(() => setRunPreviewTick((t) => (t + 1) % 2), 280);
    return () => window.clearInterval(id);
  }, [section, builderMode, guidedStep]);

  const cfg = project.runnerGame;
  const currentLevel = cfg.levels[activeLevelIdx] ?? cfg.levels[0];

  const updateRunner = (
    updater: (prevCfg: typeof cfg) => typeof cfg,
    eventLabel?: string,
    eventDetail?: string,
    unlockAchId?: string,
  ) => {
    onUpdateProject((prev) => {
      const nextRunner = updater(prev.runnerGame);
      let nextAch = prev.achievements;
      if (unlockAchId) {
        nextAch = unlockAchievementOnce(nextAch, unlockAchId, prev.activeMissionId);
      }
      if (nextRunner.levels.length >= 3) {
        const distinctBgs = new Set(nextRunner.levels.map((l) => l.backgroundRef));
        if (distinctBgs.size >= 3) {
          nextAch = unlockAchievementOnce(nextAch, 'level-master', 'mission-03');
        }
      }
      return {
        ...prev,
        runnerGame: nextRunner,
        achievements: nextAch,
        buildEvents:
          eventLabel && eventDetail
            ? appendBuildEvent(prev.buildEvents, eventLabel, eventDetail)
            : prev.buildEvents,
      };
    });
  };

  const summarizeObjectRefs = (refs: string[], projectAssets: typeof project.assets) => {
    const labels: string[] = [];
    for (const r of refs) {
      if (r.startsWith('blob:')) {
        const asset = projectAssets.find((a) => `blob:${a.assetId}` === r);
        if (asset) labels.push(asset.label);
      } else {
        const preset = OBJECT_PRESETS.find((o) => o.ref === r);
        if (preset) labels.push(preset.title);
      }
    }
    return labels.join(', ');
  };

  const updateCurrentLevel = (
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
    unlockAchId?: string,
  ) => {
    if (!currentLevel) return;
    onUpdateProject((prev) => {
      const nextLevels = prev.runnerGame.levels.map((lvl, i) =>
        i === activeLevelIdx ? { ...lvl, ...patch } : lvl,
      );
      const allCols = Array.from(new Set(nextLevels.flatMap((l) => l.collectibleRefs)));
      const allObs = Array.from(new Set(nextLevels.flatMap((l) => l.obstacleRefs)));
      const allEnemies = Array.from(new Set(nextLevels.flatMap((l) => l.enemyRefs ?? [])));

      let nextAch = prev.achievements;
      if (unlockAchId) {
        nextAch = unlockAchievementOnce(nextAch, unlockAchId, prev.activeMissionId);
      }
      const nextBrief = { ...prev.gameBrief };
      if (patch.collectibleRefs !== undefined) {
        nextBrief.collectibleIds = allCols;
        const summary = summarizeObjectRefs(allCols, prev.assets);
        if (summary) nextBrief.item = summary;
      }
      if (patch.obstacleRefs !== undefined) {
        nextBrief.hazardIds = allObs;
        const summary = summarizeObjectRefs(allObs, prev.assets);
        if (summary) nextBrief.obstacle = summary;
      }
      if (patch.enemyRefs !== undefined) {
        nextBrief.enemyIds = allEnemies;
      }
      return {
        ...prev,
        gameBrief: nextBrief,
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
        },
        achievements: nextAch,
        buildEvents:
          eventLabel && eventDetail
            ? appendBuildEvent(prev.buildEvents, eventLabel, eventDetail)
            : prev.buildEvents,
      };
    });
  };

  const toggleObjectOnLevel = (
    levelIdx: number,
    kind: 'collectible' | 'obstacle' | 'enemy',
    ref: string,
  ) => {
    onUpdateProject((prev) => {
      const nextLevels = prev.runnerGame.levels.map((lvl, i) => {
        if (i !== levelIdx) return lvl;
        if (kind === 'collectible') {
          return { ...lvl, collectibleRefs: toggleMultiRef(lvl.collectibleRefs, ref, true) };
        }
        if (kind === 'obstacle') {
          return { ...lvl, obstacleRefs: toggleMultiRef(lvl.obstacleRefs, ref, true) };
        }
        return { ...lvl, enemyRefs: toggleMultiRef(lvl.enemyRefs ?? [], ref, true) };
      });
      const allCols = Array.from(new Set(nextLevels.flatMap((l) => l.collectibleRefs)));
      const allObs = Array.from(new Set(nextLevels.flatMap((l) => l.obstacleRefs)));
      const allEnemies = Array.from(new Set(nextLevels.flatMap((l) => l.enemyRefs ?? [])));
      return {
        ...prev,
        gameBrief: {
          ...prev.gameBrief,
          collectibleIds: allCols,
          hazardIds: allObs,
          enemyIds: allEnemies,
          item: summarizeObjectRefs(allCols, prev.assets) || prev.gameBrief.item,
          obstacle: summarizeObjectRefs(allObs, prev.assets) || prev.gameBrief.obstacle,
        },
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
        },
      };
    });
  };

  const updateObjectSetting = (ref: string, patch: Partial<ObjectItemSettings>) => {
    updateRunner((c) => ({
      ...c,
      objectSettings: {
        ...(c.objectSettings ?? {}),
        [ref]: {
          ...(c.objectSettings?.[ref] ?? {}),
          ...patch,
        },
      },
    }));
  };

  const handleSelectTheme = (themeId: ThemeId, rebuildLevels: boolean) => {
    soundFx.playClick();
    const theme = THEME_PACKS.find((t) => t.id === themeId) ?? THEME_PACKS[0];
    const hero =
      CHARACTER_PRESETS.find((c) => c.id === theme.defaultHeroPresetId) ??
      CHARACTER_PRESETS[0];

    updateRunner(
      (prevCfg) => {
        const nextLevels = rebuildLevels
          ? buildDefaultLevelsForTheme(themeId)
          : prevCfg.levels;
        const hasCustomHeroPoses = Object.values(prevCfg.character.poses).some((p) =>
          p.startsWith('blob:'),
        );
        return {
          ...prevCfg,
          themeId,
          startScreen: {
            ...prevCfg.startScreen,
            backgroundRef: nextLevels[0]?.backgroundRef || prevCfg.startScreen.backgroundRef,
          },
          character: hasCustomHeroPoses
            ? prevCfg.character
            : {
                ...prevCfg.character,
                presetId: hero.id,
                name: hero.name,
                poses: { ...hero.poses },
              },
          levels: nextLevels,
          poster: {
            ...prevCfg.poster,
            accentColor: theme.accentHex,
          },
        };
      },
      `Выбрана тема «${theme.title}»`,
      rebuildLevels
        ? 'Подключены тематические фоны и 3 стартовых уровня.'
        : 'Обновлена базовая тема и палитра игры.',
      'idea-ready',
    );
  };

  const requestSelectTheme = (themeId: ThemeId) => {
    if (cfg.themeId !== themeId && hasCustomizedLevels(cfg)) {
      soundFx.playClick();
      setPendingThemeConfirm(themeId);
      return;
    }
    handleSelectTheme(themeId, true);
  };

  const renderBalanceDiagnosticsCard = () => {
    if (!currentLevel) return null;
    const report = analyzeLevelBalance(currentLevel);
    const statusStyles =
      report.status === 'easy'
        ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#168E86]'
        : report.status === 'challenging'
          ? 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E500B]'
          : 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]';

    return (
      <div className={`p-3 rounded-2xl border space-y-2 ${statusStyles}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold">Проверка проходимости · {currentLevel.name}</span>
          <span className="px-2 py-0.5 rounded-lg bg-white/85 text-[11px] font-extrabold">
            {report.label}
          </span>
        </div>
        <div className="text-[11px] opacity-95">
          Высота прыжка: <strong>{report.jumpHeightPx} px</strong> · дальность:{' '}
          <strong>{report.jumpReachPx} px</strong> · шаг препятствий:{' '}
          <strong>{report.effectiveGapPx} px</strong>
        </div>
        <p className="text-[11px] leading-relaxed">{report.explanation}</p>
        {report.status !== 'easy' && report.suggestions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {report.suggestions.map((sug) => (
              <button
                key={sug.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  updateCurrentLevel(sug.patch, 'Баланс уровня', sug.label);
                }}
                className="px-2.5 py-1 rounded-lg bg-white border border-black/10 hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] cursor-pointer"
              >
                {sug.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const handleAddLevel = () => {
    soundFx.playSuccess();
    const nextNum = cfg.levels.length + 1;
    const bgs = BACKGROUND_PRESETS.filter((b) => b.themeId === cfg.themeId);
    const bg = bgs[(nextNum - 1) % bgs.length] ?? BACKGROUND_PRESETS[0];
    const base = currentLevel ?? cfg.levels[0];
    const newLevel: RunnerLevelConfig = {
      ...base,
      id: `lvl-${nextNum}-${Date.now()}`,
      name: `Уровень ${nextNum}`,
      backgroundRef: bg.ref,
      groundColor: bg.groundColor,
      groundAccentColor: bg.groundAccentColor,
      speedPreset: nextNum >= 3 ? 'fast' : 'normal',
      targetScore: base.targetScore + 10,
    };
    updateRunner(
      (prevCfg) => ({
        ...prevCfg,
        levels: [...prevCfg.levels, newLevel],
      }),
      'Добавлен новый уровень',
      `Создан «${newLevel.name}» (${cfg.levels.length + 1}-й по счёту).`,
    );
    setActiveLevelIdx(cfg.levels.length);
  };

  const handleDuplicateLevel = () => {
    if (!currentLevel) return;
    soundFx.playClick();
    const copy: RunnerLevelConfig = {
      ...currentLevel,
      id: `lvl-copy-${Date.now()}`,
      name: `${currentLevel.name} (копия)`,
    };
    const insertAt = activeLevelIdx + 1;
    updateRunner(
      (prevCfg) => {
        const next = [...prevCfg.levels];
        next.splice(insertAt, 0, copy);
        return { ...prevCfg, levels: next };
      },
      'Уровень дублирован',
      `Создана копия «${copy.name}».`,
    );
    setActiveLevelIdx(insertAt);
  };

  const handleDeleteLevel = (id: string) => {
    if (cfg.levels.length <= 1) return;
    soundFx.playClick();
    updateRunner(
      (prevCfg) => ({
        ...prevCfg,
        levels: prevCfg.levels.filter((l) => l.id !== id),
      }),
      'Уровень удалён',
      'Лишний уровень убран из кампании.',
    );
    setDeleteConfirmId(null);
    setActiveLevelIdx(0);
  };

  const handleSinglePoseUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const check = await runTechnicalImageCheck(file, 'character');
    if (!check.passed) {
      soundFx.playError();
      setAlphaWarning(
        check.warnings[0] ||
          `Файл «${file.name}» не прошёл проверку прозрачности/размера. Активная поза ${uploadPoseTarget} сохранена без изменений.`,
      );
      return;
    }
    setAlphaWarning(null);
    const assetId = `pose-${uploadPoseTarget}-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;
    onUpdateProject((prev) => ({
      ...prev,
      assets: [
        {
          assetId,
          fileName: file.name,
          mimeType: file.type,
          size: file.size,
          width: check.width,
          height: check.height,
          hasAlpha: check.hasAlpha,
          alphaRatio: check.alphaRatio,
          poseSlot: uploadPoseTarget,
          purpose: 'character',
          label: `Поза ${uploadPoseTarget}: ${file.name}`,
          createdAt: new Date().toISOString(),
        },
        ...prev.assets,
      ],
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          poses: {
            ...prev.runnerGame.character.poses,
            [uploadPoseTarget]: ref,
          },
        },
      },
      achievements: unlockAchievementOnce(
        unlockAchievementOnce(prev.achievements, 'my-hero', prev.activeMissionId),
        'hero-alive',
        'mission-02',
      ),
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        `Обновлена поза ${uploadPoseTarget}`,
        `Загружен файл «${file.name}» для слота ${uploadPoseTarget}.`,
      ),
    }));
    soundFx.playSuccess();
  };

  const handleCustomAssetUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const purpose: AssetPurpose = assetUploadKind;
    const assetId = `${purpose}-${Date.now()}`;
    const check = await runTechnicalImageCheck(
      file,
      purpose === 'background' ? 'background' : 'character',
    );
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;

    if (purpose !== 'background' && !check.hasAlpha) {
      setAlphaWarning(
        `Файл «${file.name}» загружен без прозрачного фона (alpha-канала). Он добавлен в проект, но если вокруг объекта есть прямоугольный фон — удали его через PhotoRoom и загрузи PNG с прозрачностью.`,
      );
    } else {
      setAlphaWarning(null);
    }

    onUpdateProject((prev) => {
      const nextLevels = prev.runnerGame.levels.map((l, idx) => {
        if (idx !== activeLevelIdx) return l;
        if (purpose === 'background') return { ...l, backgroundRef: ref };
        if (purpose === 'obstacle' || purpose === 'hazard') {
          return { ...l, obstacleRefs: [...l.obstacleRefs, ref] };
        }
        if (purpose === 'enemy') {
          return { ...l, enemyRefs: [...(l.enemyRefs ?? []), ref] };
        }
        return { ...l, collectibleRefs: [...l.collectibleRefs, ref] };
      });
      const allCols = Array.from(new Set(nextLevels.flatMap((l) => l.collectibleRefs)));
      const allObs = Array.from(new Set(nextLevels.flatMap((l) => l.obstacleRefs)));
      const allEnemies = Array.from(new Set(nextLevels.flatMap((l) => l.enemyRefs ?? [])));
      const label = customObjName.trim() || file.name.replace(/\.[^.]+$/, '');
      const nextAssets = [
        {
          assetId,
          fileName: file.name,
          mimeType: file.type,
          size: file.size,
          width: check.width,
          height: check.height,
          hasAlpha: check.hasAlpha,
          alphaRatio: check.alphaRatio,
          purpose,
          label,
          createdAt: new Date().toISOString(),
        },
        ...prev.assets,
      ];
      return {
        ...prev,
        assets: nextAssets,
        gameBrief: {
          ...prev.gameBrief,
          collectibleIds: allCols,
          hazardIds: allObs,
          enemyIds: allEnemies,
          item:
            purpose === 'collectible'
              ? summarizeObjectRefs(allCols, nextAssets) || prev.gameBrief.item
              : prev.gameBrief.item,
          obstacle:
            purpose === 'obstacle' || purpose === 'hazard'
              ? summarizeObjectRefs(allObs, nextAssets) || prev.gameBrief.obstacle
              : prev.gameBrief.obstacle,
        },
        runnerGame: {
          ...prev.runnerGame,
          startScreen:
            purpose === 'background' && activeLevelIdx === 0
              ? { ...prev.runnerGame.startScreen, backgroundRef: ref }
              : prev.runnerGame.startScreen,
          levels: nextLevels,
          objectSettings:
            purpose !== 'background'
              ? {
                  ...(prev.runnerGame.objectSettings ?? {}),
                  [ref]: {
                    ...(prev.runnerGame.objectSettings?.[ref] ?? {}),
                    title: label,
                    hasAlphaWarning: !check.hasAlpha,
                  },
                }
              : prev.runnerGame.objectSettings,
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Добавлен свой ассет',
          `Файл «${file.name}» подключён к уровню ${activeLevelIdx + 1}.`,
        ),
      };
    });
    soundFx.playSuccess();
  };

  const customBgs = project.assets.filter((a) => a.purpose === 'background');
  const customObs = project.assets.filter(
    (a) => a.purpose === 'obstacle' || a.purpose === 'hazard',
  );
  const customCols = project.assets.filter((a) => a.purpose === 'collectible');
  const customEnemies = project.assets.filter((a) => a.purpose === 'enemy');

  const resolveThumb = (ref: string): string | undefined => {
    if (!ref) return undefined;
    const resolved =
      rasterUrls[ref] || (ref.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : '');
    return resolved || undefined;
  };

  const resolveObjectTitle = (ref: string) => {
    const customTitle = cfg.objectSettings?.[ref]?.title;
    if (customTitle) return customTitle;
    if (ref.startsWith('blob:')) {
      return project.assets.find((a) => `blob:${a.assetId}` === ref)?.label || 'Свой объект';
    }
    return OBJECT_PRESETS.find((o) => o.ref === ref)?.title || ref;
  };

  const MINI_TASKS = [
    {
      title: '1. Герой должен быть заметен',
      question: 'Посмотри на экран: хорошо ли читается герой на фоне?',
      preview: 'Увеличим размер героя до 115% на обложке и в самой игре.',
      fixLabel: 'Сделать героя крупнее (115%)',
      applyFix: () => {
        setMarkUndoSnapshot(cfg);
        setMarkUndoLabel('Увеличение героя до 115%');
        updateRunner(
          (c) => ({
            ...c,
            startScreen: { ...c.startScreen, heroScale: 1.15 },
            character: { ...c.character, scale: 1.15 },
          }),
          'Мини-задание Марка',
          'Размер героя увеличен до 115% для лучшей читаемости.',
        );
      },
    },
    {
      title: '2. Создай заметную кнопку',
      question: 'Удобно ли игроку сразу увидеть кнопку старта?',
      preview: 'Сделаем кнопку округлой (Pill), ярко-жёлтой и увеличим её масштаб до 112%.',
      fixLabel: 'Сделать кнопку заметнее',
      applyFix: () => {
        setMarkUndoSnapshot(cfg);
        setMarkUndoLabel('Улучшение кнопки старта');
        updateRunner(
          (c) => ({
            ...c,
            startScreen: {
              ...c.startScreen,
              buttonSkin: 'pill',
              buttonColor: '#F3C54A',
              buttonTextColor: '#263D45',
              buttonScale: 1.12,
            },
          }),
          'Мини-задание Марка',
          'Кнопка старта сделана крупнее и заметнее.',
        );
      },
    },
    {
      title: '3. Не делай препятствие невидимым',
      question: 'Успеет ли игрок заметить препятствие заранее?',
      preview: 'Поставим комфортную спокойную скорость (Calm) и обычную плотность преград.',
      fixLabel: 'Поставить спокойную скорость (Calm)',
      applyFix: () => {
        setMarkUndoSnapshot(cfg);
        setMarkUndoLabel('Спокойный темп уровня');
        updateCurrentLevel(
          { speedPreset: 'calm', density: 'normal' },
          'Мини-задание Марка',
          'Скорость настроена на комфортный ритм для игрока.',
        );
      },
    },
  ];

  const markTask = MINI_TASKS[activeMiniTask];

  const guidedIdx = GUIDED_STEPS.findIndex((s) => s.id === guidedStep);
  const currentGuidedMeta = GUIDED_STEPS[Math.max(0, guidedIdx)];

  const selectGuidedStep = (id: GuidedStepId) => {
    soundFx.playClick();
    setGuidedStep(id);
    const meta = GUIDED_STEPS.find((s) => s.id === id);
    if (meta) setPreviewTarget(meta.target);
  };

  const renderTitleEditorControls = () => (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-bold text-[#263D45] mb-1">
          Название игры
        </label>
        <input
          type="text"
          value={cfg.startScreen.title}
          maxLength={40}
          onChange={(e) => {
            const title = e.target.value;
            onUpdateProject((prev) => ({
              ...prev,
              gameBrief: { ...prev.gameBrief, title },
              runnerGame: {
                ...prev.runnerGame,
                startScreen: { ...prev.runnerGame.startScreen, title },
                poster: { ...prev.runnerGame.poster, title },
              },
            }));
          }}
          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm font-bold text-[#263D45]"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-[#263D45] mb-1">
          Подзаголовок
        </label>
        <input
          type="text"
          value={cfg.startScreen.subtitle}
          maxLength={70}
          onChange={(e) =>
            updateRunner((c) => ({
              ...c,
              startScreen: { ...c.startScreen, subtitle: e.target.value },
            }))
          }
          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-xs"
        />
      </div>

      <div>
        <div className="text-xs font-bold text-[#263D45] mb-1.5">Шрифт заголовка (кириллица)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {(
            [
              { id: 'rubik', label: 'Rubik' },
              { id: 'nunito', label: 'Nunito' },
              { id: 'onest', label: 'Onest' },
              { id: 'manrope', label: 'Manrope' },
              { id: 'jetbrains', label: 'JetBrains' },
            ] as Array<{ id: TitleFontId; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() =>
                updateRunner((c) => ({
                  ...c,
                  startScreen: { ...c.startScreen, titleFont: f.id },
                }))
              }
              className={`min-h-[34px] px-2 rounded-xl border text-xs font-bold cursor-pointer font-title-${f.id} ${
                (cfg.startScreen.titleFont ?? 'rubik') === f.id
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="text-xs font-bold text-[#263D45] mb-1.5">Стиль заголовка</div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'playful', label: 'Игровой' },
              { id: 'bold', label: 'Контурный' },
              { id: 'clean', label: 'Строгий' },
            ] as Array<{ id: TitleStyle; label: string }>
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() =>
                updateRunner((c) => ({
                  ...c,
                  startScreen: { ...c.startScreen, titleStyle: st.id },
                }))
              }
              className={`min-h-[38px] px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                (cfg.startScreen.titleStyle ?? 'playful') === st.id
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="text-xs font-bold text-[#263D45] mb-1.5">Цвет заголовка</div>
        <div className="flex flex-wrap gap-2">
          {TITLE_COLORS.map((hex) => {
            const active = (cfg.startScreen.titleColor ?? '#FFFFFF').toUpperCase() === hex;
            return (
              <button
                key={hex}
                type="button"
                aria-label={`Цвет заголовка ${hex}`}
                onClick={() =>
                  updateRunner((c) => ({
                    ...c,
                    startScreen: { ...c.startScreen, titleColor: hex },
                  }))
                }
                style={{ backgroundColor: hex }}
                className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                  active ? 'border-[#20B5A7] scale-110 ring-2 ring-[#20B5A7]/30' : 'border-[#DFE9E7]'
                }`}
              />
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="text-xs font-bold text-[#263D45] mb-1">Выравнивание</div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'left', label: 'Слева' },
                { id: 'center', label: 'Центр' },
                { id: 'right', label: 'Справа' },
              ] as const
            ).map((al) => {
              const fallback =
                cfg.startScreen.layoutPreset === 'hero-center' ||
                cfg.startScreen.layoutPreset === 'hero-bottom'
                  ? 'center'
                  : cfg.startScreen.layoutPreset === 'hero-left'
                    ? 'right'
                    : 'left';
              const active = (cfg.startScreen.titleAlign ?? fallback) === al.id;
              return (
                <button
                  key={al.id}
                  type="button"
                  onClick={() =>
                    updateRunner((c) => ({
                      ...c,
                      startScreen: { ...c.startScreen, titleAlign: al.id },
                    }))
                  }
                  className={`min-h-[34px] px-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    active
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {al.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block text-xs">
          <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
            <span>Размер заголовка</span>
            <span>{Math.round(cfg.startScreen.titleScale * 100)}%</span>
          </div>
          <input
            type="range"
            min={75}
            max={135}
            value={Math.round(cfg.startScreen.titleScale * 100)}
            onChange={(e) =>
              updateRunner((c) => ({
                ...c,
                startScreen: {
                  ...c.startScreen,
                  titleScale: Number(e.target.value) / 100,
                },
              }))
            }
            className="w-full accent-[#20B5A7]"
          />
        </label>
      </div>
    </div>
  );

  const renderButtonEditorControls = () => (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-bold text-[#263D45] mb-1">
          Надпись на кнопке
        </label>
        <input
          type="text"
          value={cfg.startScreen.buttonText}
          maxLength={24}
          onChange={(e) =>
            updateRunner((c) => ({
              ...c,
              startScreen: { ...c.startScreen, buttonText: e.target.value },
            }))
          }
          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm font-bold text-[#263D45]"
        />
      </div>

      <div>
        <div className="text-xs font-bold text-[#263D45] mb-1.5">Форма кнопки</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              { id: 'rounded', label: 'Мягкая' },
              { id: 'pill', label: 'Капсула' },
              { id: 'chunky', label: '3D-аркада' },
              { id: 'square', label: 'Квадрат' },
            ] as Array<{ id: ButtonSkin; label: string }>
          ).map((skin) => (
            <button
              key={skin.id}
              type="button"
              onClick={() =>
                updateRunner((c) => ({
                  ...c,
                  startScreen: { ...c.startScreen, buttonSkin: skin.id },
                }))
              }
              className={`min-h-[40px] px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                cfg.startScreen.buttonSkin === skin.id
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
              }`}
            >
              {skin.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="text-xs font-bold text-[#263D45] mb-1.5">Цвет кнопки</div>
          <div className="flex flex-wrap gap-2">
            {BUTTON_COLORS.map((hex) => {
              const active = (cfg.startScreen.buttonColor ?? '#F3C54A').toUpperCase() === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Цвет кнопки ${hex}`}
                  onClick={() =>
                    updateRunner((c) => ({
                      ...c,
                      startScreen: {
                        ...c.startScreen,
                        buttonColor: hex,
                        buttonTextColor:
                          hex === '#F3C54A' ? '#263D45' : '#FFFFFF',
                      },
                    }))
                  }
                  style={{ backgroundColor: hex }}
                  className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                    active ? 'border-[#263D45] scale-110 ring-2 ring-[#20B5A7]/30' : 'border-[#DFE9E7]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-xs font-bold text-[#263D45] mb-1.5">Цвет текста</div>
          <div className="flex gap-2">
            {[
              { hex: '#263D45', label: 'Тёмный' },
              { hex: '#FFFFFF', label: 'Белый' },
            ].map((tc) => (
              <button
                key={tc.hex}
                type="button"
                onClick={() =>
                  updateRunner((c) => ({
                    ...c,
                    startScreen: { ...c.startScreen, buttonTextColor: tc.hex },
                  }))
                }
                className={`flex-1 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${
                  (cfg.startScreen.buttonTextColor ?? '#263D45').toUpperCase() === tc.hex
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                }`}
              >
                {tc.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <label className="block text-xs">
        <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
          <span>Размер кнопки</span>
          <span>{Math.round(cfg.startScreen.buttonScale * 100)}%</span>
        </div>
        <input
          type="range"
          min={80}
          max={135}
          value={Math.round(cfg.startScreen.buttonScale * 100)}
          onChange={(e) =>
            updateRunner((c) => ({
              ...c,
              startScreen: {
                ...c.startScreen,
                buttonScale: Number(e.target.value) / 100,
              },
            }))
          }
          className="w-full accent-[#20B5A7]"
        />
      </label>
    </div>
  );

  const customObjKindLabel =
    customObjKind === 'collectible'
      ? 'собираемый игровой предмет (кристалл, монета, сердце)'
      : customObjKind === 'hazard'
        ? 'опасное препятствие или бомба'
        : 'игровой враг для платформера, вид сбоку влево';

  const customObjPrompt = `Создай один отдельный объект для 2D-раннера — ${customObjKindLabel}: «${
    customObjName.trim() ||
    (customObjKind === 'collectible'
      ? 'золотой компас'
      : customObjKind === 'hazard'
        ? 'шипастая бомба'
        : 'весёлый мини-дрон')
  }». Стиль: «${project.gameBrief.visualStyle || 'Стилизованная 3D-графика'}». Чёткий читаемый силуэт по центру кадра, полностью помещается в рамку, на ровном чистом белом фоне. Без текста, без рамок и без земли.`;

  const renderCustomObjectBox = (defaultKind: 'collectible' | 'hazard' | 'enemy') => {
    const isOpen = customObjOpen === defaultKind;
    const categoryHeading =
      defaultKind === 'collectible'
        ? 'Создать свой предмет'
        : defaultKind === 'hazard'
          ? 'Создать своё препятствие или опасность'
          : 'Создать своего врага';

    return (
    <div className="p-3 rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/40 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-[#6E52B8]">
          {categoryHeading} (генератор + PhotoRoom + PNG)
        </span>
        <button
          type="button"
          onClick={() => {
            setCustomObjKind(defaultKind);
            setCustomObjOpen((prev) => (prev === defaultKind ? null : defaultKind));
          }}
          className="px-2.5 py-1 rounded-lg bg-white border border-[#9679DD]/40 text-[11px] font-bold text-[#6E52B8] cursor-pointer"
        >
          {isOpen ? 'Свернуть' : '+ Создать свой вариант'}
        </button>
      </div>

      {isOpen && (
        <div className="space-y-2.5 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'collectible', label: 'Предмет' },
                { id: 'hazard', label: 'Опасность / бомба' },
                { id: 'enemy', label: 'Враг' },
              ] as const
            ).map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setCustomObjKind(k.id)}
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                  customObjKind === k.id
                    ? 'bg-[#9679DD] border-[#9679DD] text-white'
                    : 'bg-white border-[#DFE9E7] text-[#263D45]'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={customObjName}
            onChange={(e) => setCustomObjName(e.target.value)}
            placeholder="Опиши объект по-русски (например: огненная шестерёнка или слайм)"
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs text-[#263D45]"
          />

          <div className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] text-[11px] text-[#263D45] leading-relaxed select-all">
            {customObjPrompt}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(customObjPrompt).catch(() => {});
                setCustomObjPromptCopied(true);
                soundFx.playSuccess();
                setTimeout(() => setCustomObjPromptCopied(false), 2000);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#20B5A7] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              {customObjPromptCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{customObjPromptCopied ? 'Скопировано' : 'Копировать промпт'}</span>
            </button>
            <a
              href="https://labs.google/fx/tools/flow"
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-[#EAF8F6] text-[#168E86] font-bold inline-flex items-center gap-1"
            >
              <span>Flow</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://chat.qwen.ai/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#DFE9E7] text-[#263D45] font-bold inline-flex items-center gap-1"
            >
              <span>Qwen Chat</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://www.dola.com/chat/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#DFE9E7] text-[#263D45] font-bold inline-flex items-center gap-1"
            >
              <span>Dola</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://www.photoroom.com/tools/background-remover"
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#9679DD]/50 text-[#6E52B8] font-bold inline-flex items-center gap-1"
            >
              <span>PhotoRoom</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setAssetUploadKind(customObjKind);
                assetUploadRef.current?.click();
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Загрузить PNG и поставить на уровень</span>
            </button>
            <span className="text-[11px] text-[#43346D]">
              После загрузки проверь размер и столкновения в Play Preview!
            </span>
          </div>
        </div>
      )}
    </div>
    );
  };

  const toggleMultiRef = (list: string[], ref: string, allowEmpty = true): string[] => {
    if (list.includes(ref)) {
      if (!allowEmpty && list.length <= 1) return list;
      return list.filter((x) => x !== ref);
    }
    return [...list, ref];
  };

  const renderObjectThumbChip = (ref: string) => {
    if (ref.startsWith('blob:')) {
      return (
        <AssetBlobImage
          projectId={project.projectId}
          assetId={ref.slice(5)}
          alt={resolveObjectTitle(ref)}
          className="w-8 h-8 object-contain shrink-0"
        />
      );
    }
    return (
      <img
        src={resolveThumb(ref)}
        alt={resolveObjectTitle(ref)}
        className="w-8 h-8 object-contain shrink-0"
      />
    );
  };

  const renderLevelScopeSwitcher = () => (
    <div className="flex flex-wrap items-center gap-1.5 pb-1">
      <span className="text-[11px] font-bold text-[#667D82]">Уровень:</span>
      {cfg.levels.map((lvl, idx) => (
        <button
          key={lvl.id}
          type="button"
          onClick={() => {
            soundFx.playClick();
            setActiveLevelIdx(idx);
          }}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
            idx === activeLevelIdx
              ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
          }`}
        >
          Ур. {idx + 1}
        </button>
      ))}
    </div>
  );

  const renderAlphaWarningBanner = () =>
    alphaWarning ? (
      <div className="p-3 rounded-2xl bg-[#FFF8E6] border border-[#F3C54A] text-[11px] text-[#6E5109] space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 font-semibold leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#D98B14] mt-0.5" />
            <span>{alphaWarning}</span>
          </div>
          <button
            type="button"
            aria-label="Закрыть предупреждение"
            onClick={() => setAlphaWarning(null)}
            className="p-0.5 rounded hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <a
          href="https://www.photoroom.com/tools/background-remover"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-bold text-[#6E52B8] underline"
        >
          <span>Открыть PhotoRoom для удаления фона</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    ) : null;

  const renderCollectiblesControlBlock = () => {
    if (!currentLevel) return null;
    const effect = currentLevel.collectibleEffect ?? 'points';
    const selectedCols = currentLevel.collectibleRefs;
    const allSelectedCols = Array.from(new Set(cfg.levels.flatMap((l) => l.collectibleRefs)));

    return (
      <div className="space-y-4">
        {renderLevelScopeSwitcher()}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-[#263D45]">
              1. Собираемые предметы (можно выбрать несколько)
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-[#EAF8F6] text-[#168E86] text-[11px] font-bold tabular-nums">
              На уровне {activeLevelIdx + 1}: {selectedCols.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCustomObjKind('collectible');
                setCustomObjOpen('collectible');
              }}
              className="px-2.5 py-1 rounded-lg bg-[#F8F5FD] border border-[#9679DD]/40 text-[#6E52B8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Добавить ещё один</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAssetUploadKind('collectible');
                assetUploadRef.current?.click();
              }}
              className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] text-[#168E86] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Свой PNG</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 max-h-[230px] overflow-y-auto pr-1">
          {OBJECT_PRESETS.filter((o) => o.kind === 'collectible').map((col) => {
            const selected = selectedCols.includes(col.ref);
            return (
              <button
                key={col.ref}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const nextRefs = toggleMultiRef(selectedCols, col.ref, true);
                  updateCurrentLevel(
                    {
                      collectibleRefs: nextRefs,
                      collectibleEffect:
                        (col.effect as 'points' | 'bonus' | 'life' | undefined) ??
                        currentLevel.collectibleEffect ??
                        'points',
                    },
                    selected ? 'Предмет убран' : 'Добавлен предмет',
                    `Уровень ${activeLevelIdx + 1}: выбрано предметов (${nextRefs.length}).`,
                    'collector',
                  );
                }}
                className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer relative ${
                  selected
                    ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <img src={resolveThumb(col.ref)} alt={col.title} className="w-9 h-9 object-contain shrink-0" />
                <span className="text-xs font-bold text-[#263D45] leading-tight flex-1">
                  {resolveObjectTitle(col.ref)}
                </span>
                {selected && <Check className="w-4 h-4 text-[#168E86] shrink-0" />}
              </button>
            );
          })}

          {customCols.map((a) => {
            const ref = `blob:${a.assetId}`;
            const selected = selectedCols.includes(ref);
            return (
              <button
                key={a.assetId}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const nextRefs = toggleMultiRef(selectedCols, ref, true);
                  updateCurrentLevel(
                    { collectibleRefs: nextRefs },
                    selected ? 'Свой предмет убран' : 'Добавлен свой предмет',
                    a.label,
                    'collector',
                  );
                }}
                className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                  selected ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40' : 'bg-[#F8FBFA] border-[#DFE9E7]'
                }`}
              >
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #eef3f2 25%, transparent 25%), linear-gradient(-45deg, #eef3f2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eef3f2 75%), linear-gradient(-45deg, transparent 75%, #eef3f2 75%)',
                    backgroundSize: '10px 10px',
                    backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                  }}
                >
                  <AssetBlobImage
                    projectId={project.projectId}
                    assetId={a.assetId}
                    alt={a.label}
                    className="w-8 h-8 object-contain"
                  />
                </div>
                <span className="text-xs font-bold text-[#263D45] truncate flex-1">
                  {resolveObjectTitle(ref)}
                </span>
                {selected && <Check className="w-4 h-4 text-[#168E86] shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Selected items summary, per-level assignment & per-item settings */}
        {allSelectedCols.length > 0 && (
          <div className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
            <div className="text-[11px] font-extrabold text-[#263D45]">
              Выбранные предметы и уровни появления
            </div>
            <div className="space-y-2">
              {allSelectedCols.map((ref) => {
                const setting = cfg.objectSettings?.[ref] ?? {};
                const presetMeta = OBJECT_PRESETS.find((o) => o.ref === ref);
                const isEditing = editingObjRef === ref;
                const itemEffect = (setting.effect ?? presetMeta?.effect ?? currentLevel.collectibleEffect ?? 'points') as 'points' | 'bonus' | 'life';
                const itemPts = setting.points ?? currentLevel.collectiblePoints ?? 1;
                return (
                  <div key={ref} className="p-2 rounded-xl bg-white border border-[#DFE9E7] space-y-2">
                    <div className="flex items-center gap-2">
                      {renderObjectThumbChip(ref)}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-[#263D45] truncate">
                          {resolveObjectTitle(ref)}
                        </div>
                        <div className="text-[10px] text-[#667D82]">
                          {itemEffect === 'life' ? '+1 жизнь' : itemEffect === 'bonus' ? `Бонус +${itemPts * 2}` : `+${itemPts} очк.`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {cfg.levels.map((lvl, lIdx) => {
                          const onLvl = lvl.collectibleRefs.includes(ref);
                          return (
                            <button
                              key={lvl.id}
                              type="button"
                              onClick={() => toggleObjectOnLevel(lIdx, 'collectible', ref)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                onLvl
                                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                                  : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#667D82]'
                              }`}
                            >
                              Ур.{lIdx + 1}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setEditingObjRef(isEditing ? null : ref)}
                          title="Настроить предмет"
                          className={`p-1 rounded-lg border cursor-pointer ${
                            isEditing
                              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#667D82]'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-2 border-t border-[#EDF3F2] grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                        <input
                          type="text"
                          value={setting.title ?? resolveObjectTitle(ref)}
                          onChange={(e) => updateObjectSetting(ref, { title: e.target.value })}
                          placeholder="Название предмета"
                          className="px-2 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
                        />
                        <select
                          value={itemEffect}
                          onChange={(e) =>
                            updateObjectSetting(ref, {
                              effect: e.target.value as 'points' | 'bonus' | 'life',
                            })
                          }
                          className="px-2 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
                        >
                          <option value="points">Очки</option>
                          <option value="bonus">Бонус ×2</option>
                          <option value="life">+1 жизнь</option>
                        </select>
                        <select
                          value={itemPts}
                          onChange={(e) =>
                            updateObjectSetting(ref, { points: Number(e.target.value) })
                          }
                          className="px-2 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
                        >
                          <option value={1}>+1 очко</option>
                          <option value={5}>+5 очков</option>
                          <option value={10}>+10 очков</option>
                          <option value={25}>+25 очков</option>
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="text-xs font-bold text-[#263D45] mb-1.5">Эффект по умолчанию на уровне</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'points', label: 'Очки' },
                  { id: 'bonus', label: 'Бонус ×2' },
                  { id: 'life', label: '+1 жизнь' },
                ] as const
              ).map((ef) => (
                <button
                  key={ef.id}
                  type="button"
                  onClick={() => updateCurrentLevel({ collectibleEffect: ef.id })}
                  className={`min-h-[36px] px-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                    effect === ef.id
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {ef.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-[#263D45] mb-1.5">Очки по умолчанию</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([1, 5, 10] as const).map((pts) => (
                <button
                  key={pts}
                  type="button"
                  onClick={() => updateCurrentLevel({ collectiblePoints: pts })}
                  className={`min-h-[36px] rounded-xl border text-[11px] font-bold cursor-pointer tabular-nums ${
                    currentLevel.collectiblePoints === pts
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  +{pts}
                </button>
              ))}
            </div>
          </div>
        </div>

        {renderAlphaWarningBanner()}
        {renderCustomObjectBox('collectible')}
      </div>
    );
  };

  const renderHazardsAndEnemiesBlock = () => {
    if (!currentLevel) return null;
    const hazardEffect = currentLevel.hazardEffect ?? 'lose_life';
    const enemyBehavior = currentLevel.enemyBehavior ?? 'patrol';
    const activeHazards = currentLevel.obstacleRefs;
    const activeEnemies = currentLevel.enemyRefs ?? [];
    const allSelectedHazards = Array.from(new Set(cfg.levels.flatMap((l) => l.obstacleRefs)));
    const allSelectedEnemies = Array.from(new Set(cfg.levels.flatMap((l) => l.enemyRefs ?? [])));

    return (
      <div className="space-y-4">
        {renderLevelScopeSwitcher()}

        {/* Category 2: Hazards & Bombs (multi-select) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[#263D45]">
                2. Опасности, преграды и бомбы (можно несколько)
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[#FFF3EF] text-[#B54325] text-[11px] font-bold tabular-nums">
                На Ур. {activeLevelIdx + 1}: {activeHazards.length}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCustomObjKind('hazard');
                  setCustomObjOpen('hazard');
                }}
                className="px-2.5 py-1 rounded-lg bg-[#F8F5FD] border border-[#9679DD]/40 text-[#6E52B8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Добавить ещё один</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssetUploadKind('hazard');
                  assetUploadRef.current?.click();
                }}
                className="px-2.5 py-1 rounded-lg bg-[#FFF3EF] text-[#B54325] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Свой PNG</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 max-h-[210px] overflow-y-auto pr-1">
            {OBJECT_PRESETS.filter((o) => o.kind === 'obstacle').map((obs) => {
              const selected = activeHazards.includes(obs.ref);
              return (
                <button
                  key={obs.ref}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    const nextRefs = toggleMultiRef(activeHazards, obs.ref, true);
                    updateCurrentLevel(
                      {
                        obstacleRefs: nextRefs,
                        hazardEffect:
                          obs.effect === 'lose_points'
                            ? 'lose_points'
                            : currentLevel.hazardEffect ?? 'lose_life',
                      },
                      selected ? 'Опасность убрана' : 'Добавлена опасность',
                      `Уровень ${activeLevelIdx + 1}: опасностей (${nextRefs.length}).`,
                    );
                  }}
                  className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                    selected
                      ? 'bg-[#FFF3EF] border-[#F28C69] ring-1 ring-[#F28C69]/40'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#F28C69]'
                  }`}
                >
                  <img src={resolveThumb(obs.ref)} alt={obs.title} className="w-9 h-9 object-contain shrink-0" />
                  <span className="text-xs font-bold text-[#263D45] leading-tight flex-1">
                    {resolveObjectTitle(obs.ref)}
                  </span>
                  {selected && <Check className="w-4 h-4 text-[#B54325] shrink-0" />}
                </button>
              );
            })}

            {customObs.map((a) => {
              const ref = `blob:${a.assetId}`;
              const selected = activeHazards.includes(ref);
              return (
                <button
                  key={a.assetId}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    const nextRefs = toggleMultiRef(activeHazards, ref, true);
                    updateCurrentLevel({ obstacleRefs: nextRefs }, 'Своя опасность', a.label);
                  }}
                  className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                    selected ? 'bg-[#FFF3EF] border-[#F28C69] ring-1 ring-[#F28C69]/40' : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  <AssetBlobImage
                    projectId={project.projectId}
                    assetId={a.assetId}
                    alt={a.label}
                    className="w-9 h-9 object-contain shrink-0"
                  />
                  <span className="text-xs font-bold text-[#263D45] truncate flex-1">
                    {resolveObjectTitle(ref)}
                  </span>
                  {selected && <Check className="w-4 h-4 text-[#B54325] shrink-0" />}
                </button>
              );
            })}
          </div>

          {allSelectedHazards.length > 0 && (
            <div className="p-2.5 rounded-2xl bg-[#FFF8F6] border border-[#F28C69]/30 space-y-1.5">
              <div className="text-[11px] font-extrabold text-[#263D45]">
                Выбранные опасности и уровни появления
              </div>
              {allSelectedHazards.map((ref) => {
                const setting = cfg.objectSettings?.[ref] ?? {};
                const isEditing = editingObjRef === ref;
                const itemEffect = (setting.effect ?? currentLevel.hazardEffect ?? 'lose_life') as 'lose_life' | 'lose_points';
                return (
                  <div key={ref} className="p-2 rounded-xl bg-white border border-[#DFE9E7] space-y-1.5">
                    <div className="flex items-center gap-2">
                      {renderObjectThumbChip(ref)}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-[#263D45] truncate">
                          {resolveObjectTitle(ref)}
                        </div>
                        <div className="text-[10px] text-[#667D82]">
                          {itemEffect === 'lose_points' ? 'Потеря 5 очков' : 'Минус 1 жизнь'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {cfg.levels.map((lvl, lIdx) => {
                          const onLvl = lvl.obstacleRefs.includes(ref);
                          return (
                            <button
                              key={lvl.id}
                              type="button"
                              onClick={() => toggleObjectOnLevel(lIdx, 'obstacle', ref)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                onLvl
                                  ? 'bg-[#F28C69] border-[#F28C69] text-white'
                                  : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#667D82]'
                              }`}
                            >
                              Ур.{lIdx + 1}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setEditingObjRef(isEditing ? null : ref)}
                          title="Настроить опасность"
                          className="p-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] text-[#667D82] cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-1.5 border-t border-[#EDF3F2] grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                        <input
                          type="text"
                          value={setting.title ?? resolveObjectTitle(ref)}
                          onChange={(e) => updateObjectSetting(ref, { title: e.target.value })}
                          placeholder="Название опасности"
                          className="px-2 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
                        />
                        <select
                          value={itemEffect}
                          onChange={(e) =>
                            updateObjectSetting(ref, {
                              effect: e.target.value as 'lose_life' | 'lose_points',
                            })
                          }
                          className="px-2 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
                        >
                          <option value="lose_life">Минус 1 жизнь</option>
                          <option value="lose_points">Потеря 5 очков</option>
                        </select>
                        <select
                          value={setting.hitboxScale ?? 1}
                          onChange={(e) =>
                            updateObjectSetting(ref, { hitboxScale: Number(e.target.value) })
                          }
                          className="px-2 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
                        >
                          <option value={0.8}>Хитбокс: компактный</option>
                          <option value={1}>Хитбокс: обычный</option>
                          <option value={1.15}>Хитбокс: широкий</option>
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#263D45]">Эффект по умолчанию:</span>
            {(
              [
                { id: 'lose_life', label: 'Минус 1 жизнь ❤️' },
                { id: 'lose_points', label: 'Потеря очков (-5)' },
              ] as const
            ).map((he) => (
              <button
                key={he.id}
                type="button"
                onClick={() => updateCurrentLevel({ hazardEffect: he.id })}
                className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                  hazardEffect === he.id
                    ? 'bg-[#F28C69] border-[#F28C69] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                }`}
              >
                {he.label}
              </button>
            ))}
          </div>

          {renderAlphaWarningBanner()}
          {renderCustomObjectBox('hazard')}
        </div>

        {/* Category 3: Enemies (multi-select supported across both modes) */}
        <div className="pt-3 border-t border-[#EDF3F2] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[#263D45]">
                3. Враги (можно несколько)
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[#F5F2FC] text-[#6E52B8] text-[11px] font-bold tabular-nums">
                На Ур. {activeLevelIdx + 1}: {activeEnemies.length}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {activeEnemies.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel({ enemyRefs: [] }, 'Враги убраны', 'Уровень без врагов.');
                  }}
                  className="px-2 py-1 rounded-lg bg-[#F4F8F7] text-[#667D82] text-[11px] font-bold cursor-pointer"
                >
                  Убрать всех
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCustomObjKind('enemy');
                  setCustomObjOpen('enemy');
                }}
                className="px-2.5 py-1 rounded-lg bg-[#F8F5FD] border border-[#9679DD]/40 text-[#6E52B8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Добавить</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssetUploadKind('enemy');
                  assetUploadRef.current?.click();
                }}
                className="px-2.5 py-1 rounded-lg bg-[#F5F2FC] text-[#6E52B8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Свой PNG</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 max-h-[210px] overflow-y-auto pr-1">
            {OBJECT_PRESETS.filter((o) => o.kind === 'enemy').map((en) => {
              const selected = activeEnemies.includes(en.ref);
              return (
                <button
                  key={en.ref}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    const nextRefs = toggleMultiRef(activeEnemies, en.ref, true);
                    updateCurrentLevel(
                      {
                        enemyRefs: nextRefs,
                        enemyBehavior: en.behavior ?? currentLevel.enemyBehavior ?? 'patrol',
                      },
                      selected ? 'Враг убран' : 'Добавлен враг',
                      `Уровень ${activeLevelIdx + 1}: врагов (${nextRefs.length}).`,
                    );
                  }}
                  className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                    selected
                      ? 'bg-[#F5F2FC] border-[#9679DD] ring-1 ring-[#9679DD]/40'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#9679DD]'
                  }`}
                >
                  <img src={resolveThumb(en.ref)} alt={en.title} className="w-9 h-9 object-contain shrink-0" />
                  <span className="text-xs font-bold text-[#263D45] leading-tight flex-1">
                    {resolveObjectTitle(en.ref)}
                  </span>
                  {selected && <Check className="w-4 h-4 text-[#6E52B8] shrink-0" />}
                </button>
              );
            })}

            {customEnemies.map((a) => {
              const ref = `blob:${a.assetId}`;
              const selected = activeEnemies.includes(ref);
              return (
                <button
                  key={a.assetId}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    const nextRefs = toggleMultiRef(activeEnemies, ref, true);
                    updateCurrentLevel({ enemyRefs: nextRefs }, 'Свой враг', a.label);
                  }}
                  className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                    selected ? 'bg-[#F5F2FC] border-[#9679DD] ring-1 ring-[#9679DD]/40' : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  <AssetBlobImage
                    projectId={project.projectId}
                    assetId={a.assetId}
                    alt={a.label}
                    className="w-9 h-9 object-contain shrink-0"
                  />
                  <span className="text-xs font-bold text-[#263D45] truncate flex-1">
                    {resolveObjectTitle(ref)}
                  </span>
                  {selected && <Check className="w-4 h-4 text-[#6E52B8] shrink-0" />}
                </button>
              );
            })}
          </div>

          {allSelectedEnemies.length > 0 && (
            <div className="p-2.5 rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/30 space-y-1.5">
              <div className="text-[11px] font-extrabold text-[#263D45]">
                Выбранные враги, поведение и уровни появления
              </div>
              {allSelectedEnemies.map((ref) => {
                const setting = cfg.objectSettings?.[ref] ?? {};
                const presetMeta = OBJECT_PRESETS.find((o) => o.ref === ref);
                const isEditing = editingObjRef === ref;
                const itemBehavior = setting.behavior ?? presetMeta?.behavior ?? enemyBehavior;
                const itemEffect = (setting.effect ?? 'lose_life') as 'lose_life' | 'lose_points';
                return (
                  <div key={ref} className="p-2 rounded-xl bg-white border border-[#DFE9E7] space-y-1.5">
                    <div className="flex items-center gap-2">
                      {renderObjectThumbChip(ref)}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-[#263D45] truncate">
                          {resolveObjectTitle(ref)}
                        </div>
                        <div className="text-[10px] text-[#667D82]">
                          {itemBehavior === 'fly'
                            ? 'Полёт'
                            : itemBehavior === 'guard'
                              ? 'Прыжок-охрана'
                              : 'Патруль'}{' '}
                          · {itemEffect === 'lose_points' ? '-5 очков' : '-1 жизнь'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {cfg.levels.map((lvl, lIdx) => {
                          const onLvl = (lvl.enemyRefs ?? []).includes(ref);
                          return (
                            <button
                              key={lvl.id}
                              type="button"
                              onClick={() => toggleObjectOnLevel(lIdx, 'enemy', ref)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                onLvl
                                  ? 'bg-[#9679DD] border-[#9679DD] text-white'
                                  : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#667D82]'
                              }`}
                            >
                              Ур.{lIdx + 1}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setEditingObjRef(isEditing ? null : ref)}
                          title="Настроить врага"
                          className="p-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] text-[#667D82] cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-1.5 border-t border-[#EDF3F2] grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                        <input
                          type="text"
                          value={setting.title ?? resolveObjectTitle(ref)}
                          onChange={(e) => updateObjectSetting(ref, { title: e.target.value })}
                          placeholder="Имя врага"
                          className="px-2 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
                        />
                        <select
                          value={itemBehavior}
                          onChange={(e) =>
                            updateObjectSetting(ref, {
                              behavior: e.target.value as 'patrol' | 'fly' | 'guard',
                            })
                          }
                          className="px-2 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
                        >
                          <option value="patrol">Патруль ↔</option>
                          <option value="fly">Полёт 〰</option>
                          <option value="guard">Прыжок-охрана ↕</option>
                        </select>
                        <select
                          value={itemEffect}
                          onChange={(e) =>
                            updateObjectSetting(ref, {
                              effect: e.target.value as 'lose_life' | 'lose_points',
                            })
                          }
                          className="px-2 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
                        >
                          <option value="lose_life">Минус 1 жизнь</option>
                          <option value="lose_points">Потеря 5 очков</option>
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {builderMode === 'guided' && activeEnemies.length > 2 && (
            <div className="p-2.5 rounded-xl bg-[#F5F2FC] border border-[#9679DD]/35 text-[11px] text-[#43346D]">
              Совет: на одном уровне уже {activeEnemies.length} вида врагов — проверь в предпросмотре, что игроку удобно их перепрыгивать.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-[#263D45]">Поведение в движке:</span>
            {(
              [
                { id: 'patrol', label: 'Патруль ↔' },
                { id: 'fly', label: 'Полёт 〰' },
                { id: 'guard', label: 'Прыжок-охрана ↕' },
              ] as const
            ).map((eb) => (
              <button
                key={eb.id}
                type="button"
                onClick={() => updateCurrentLevel({ enemyBehavior: eb.id })}
                className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold cursor-pointer ${
                  enemyBehavior === eb.id
                    ? 'bg-[#9679DD] border-[#9679DD] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                }`}
              >
                {eb.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#667D82]">
            Движок поддерживает три режима движения врагов: <strong>Патруль</strong>, <strong>Полёт</strong> и <strong>Прыжок-охрана</strong> — их можно задать отдельно для каждого врага кнопкой настройки.
          </p>
        </div>

        {renderAlphaWarningBanner()}
        {renderCustomObjectBox('enemy')}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Builder Bar */}
      <div className="bg-white rounded-3xl border border-[#DFE9E7] px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          {onReturnToLesson && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onReturnToLesson();
              }}
              className="btn-game btn-game-ghost min-h-[40px] px-3.5 py-1.5 text-xs"
            >
              <ArrowLeft className="w-4 h-4 text-[#168E86]" />
              <span>Вернуться к уроку</span>
            </button>
          )}

          <div className="w-9 h-9 rounded-xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center shrink-0">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <input
            type="text"
            value={cfg.startScreen.title}
            maxLength={40}
            aria-label="Название игры"
            onChange={(e) => {
              const title = e.target.value;
              onUpdateProject((prev) => ({
                ...prev,
                gameBrief: { ...prev.gameBrief, title },
                runnerGame: {
                  ...prev.runnerGame,
                  startScreen: { ...prev.runnerGame.startScreen, title },
                  poster: { ...prev.runnerGame.poster, title },
                },
              }));
            }}
            className="font-display font-extrabold text-base sm:text-lg text-[#263D45] bg-[#F8FBFA] hover:bg-white focus:bg-white border border-transparent focus:border-[#20B5A7] rounded-xl px-2.5 py-1 min-w-[160px] max-w-[230px]"
          />

          {/* Guided vs Advanced Toggle */}
          <div className="inline-flex rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] p-0.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setBuilderMode('guided');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                builderMode === 'guided'
                  ? 'bg-[#20B5A7] text-white shadow-xs'
                  : 'text-[#667D82] hover:text-[#263D45]'
              }`}
            >
              Пошагово
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setBuilderMode('advanced');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                builderMode === 'advanced'
                  ? 'bg-[#263D45] text-white shadow-xs'
                  : 'text-[#667D82] hover:text-[#263D45]'
              }`}
            >
              Все инструменты
            </button>
          </div>

          <span className="text-xs font-semibold text-[#168E86] hidden md:inline">
            {saveStatus === 'saving' ? 'Сохраняем…' : 'Сохранено'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {builderMode === 'advanced' && (
            <select
              aria-label="Выбор активного уровня"
              value={activeLevelIdx}
              onChange={(e) => setActiveLevelIdx(Number(e.target.value))}
              className="min-h-[38px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs font-bold text-[#263D45]"
            >
              {cfg.levels.map((lvl, i) => (
                <option key={lvl.id} value={i}>
                  {i + 1}. {lvl.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setFocusPlay((v) => !v);
            }}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
              focusPlay
                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
            }`}
          >
            {focusPlay ? 'Открыть редактор' : 'Режим игры'}
          </button>

          {builderMode === 'advanced' && (
            <>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setCodeLabOpen(true);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8F5FD] hover:border-[#9679DD] text-[#6E52B8] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Code2 className="w-4 h-4" />
                <span>Под капотом</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setPosterOpen(true);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#FFFDF4] hover:border-[#F3C54A] text-[#8E620C] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Афиша</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setHtmlExportOpen(true);
            }}
            className="btn-game btn-game-primary min-h-[38px] px-3.5 py-1.5 text-xs"
          >
            <FileCode2 className="w-4 h-4" />
            <span>Скачать HTML</span>
          </button>

          <button
            type="button"
            onClick={onExportZip}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[#263D45] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#168E86]" />
            <span>ZIP</span>
          </button>
        </div>
      </div>

      {/* Guided Step Navigation Bar + Mobile Moodboard Toggle */}
      {builderMode === 'guided' && !focusPlay && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex-1 min-w-0 bg-white rounded-2xl border border-[#DFE9E7] p-2.5 flex items-center gap-2 overflow-x-auto">
            {GUIDED_STEPS.map((gs) => {
              const active = gs.id === guidedStep;
              return (
                <button
                  key={gs.id}
                  type="button"
                  onClick={() => selectGuidedStep(gs.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#20B5A7] text-white shadow-sm'
                      : 'bg-[#F8FBFA] text-[#667D82] hover:text-[#263D45] hover:bg-[#EAF8F6]'
                  }`}
                >
                  {gs.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setGuidedMoodboardMobile((v) => !v);
            }}
            className="xl:hidden min-h-[44px] px-3 py-2 rounded-2xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <LayoutGrid className="w-4 h-4" />
            <span>Мудборд</span>
          </button>
        </div>
      )}

      {/* Main Builder Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left in Guided Mode: Persistent Live Moodboard Sidebar */}
        {!focusPlay && builderMode === 'guided' && (
          <div
            className={`${
              guidedMoodboardMobile ? 'block' : 'hidden'
            } xl:block xl:col-span-3 xl:sticky xl:top-20`}
          >
            <MoodboardSidebar
              project={project}
              onOpenFull={() => setMoodboardOpen(true)}
            />
          </div>
        )}

        {/* Left: Levels + Sections (Advanced Mode Only) */}
        {!focusPlay && builderMode === 'advanced' && (
          <aside className="xl:col-span-3 space-y-4">
            {/* Levels Manager */}
            <div className="bg-white rounded-3xl border border-[#DFE9E7] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-extrabold text-sm text-[#263D45]">
                  Уровни ({cfg.levels.length})
                </h2>
                <button
                  type="button"
                  onClick={handleAddLevel}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Добавить</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {cfg.levels.map((lvl, idx) => {
                  const selected = idx === activeLevelIdx;
                  return (
                    <div
                      key={lvl.id}
                      className={`rounded-xl border p-2.5 transition-colors ${
                        selected
                          ? 'bg-[#EAF8F6] border-[#20B5A7]'
                          : 'bg-[#F8FBFA] border-[#DFE9E7]'
                      }`}
                    >
                      {renamingLevelId === lvl.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            updateRunner((c) => ({
                              ...c,
                              levels: c.levels.map((item) =>
                                item.id === lvl.id
                                  ? { ...item, name: renameDraft.trim() || item.name }
                                  : item,
                              ),
                            }));
                            setRenamingLevelId(null);
                          }}
                          className="flex gap-1.5"
                        >
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            className="flex-1 px-2 py-1 rounded-lg border border-[#20B5A7] bg-white text-xs font-bold"
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="px-2 py-1 rounded-lg bg-[#20B5A7] text-white text-xs font-bold cursor-pointer"
                          >
                            OK
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              setActiveLevelIdx(idx);
                            }}
                            onDoubleClick={() => {
                              setRenamingLevelId(lvl.id);
                              setRenameDraft(lvl.name);
                            }}
                            className="flex-1 text-left text-xs font-bold text-[#263D45] truncate cursor-pointer"
                            title="Двойной клик — переименовать"
                          >
                            {idx + 1}. {lvl.name}
                          </button>
                          {selected && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={handleDuplicateLevel}
                                title="Дублировать уровень"
                                className="p-1 rounded-md hover:bg-white text-[#168E86] cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              {cfg.levels.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(lvl.id)}
                                  title="Удалить уровень"
                                  className="p-1 rounded-md hover:bg-[#FFF0EC] text-[#C64528] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {deleteConfirmId === lvl.id && (
                        <div className="mt-2 pt-2 border-t border-[#DFE9E7] flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#C64528] font-bold">Удалить уровень?</span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteLevel(lvl.id)}
                              className="px-2 py-0.5 rounded bg-[#C64528] text-white font-bold cursor-pointer"
                            >
                              Да
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="px-2 py-0.5 rounded bg-white border border-[#DFE9E7] cursor-pointer"
                            >
                              Нет
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="text-[11px] text-[#667D82]">
                {cfg.levels.length >= 3
                  ? '✓ База из 3 уровней готова. Можно добавлять ещё!'
                  : project.activeMissionId === 'mission-01' || cfg.levels.length === 1
                    ? 'Урок 1: активен 1 тестовый уровень (новые уровни добавляются в Уроке 3).'
                    : `Нужно минимум 3 уровня (сейчас ${cfg.levels.length}).`}
              </div>
            </div>

            {/* 8 Guided Editor Sections */}
            <div className="bg-white rounded-3xl border border-[#DFE9E7] p-3 space-y-1">
              {SECTION_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setSection(item.id);
                      if (item.id === 'start-screen') setPreviewTarget('menu');
                      else if (
                        item.id === 'backgrounds' ||
                        item.id === 'collectibles' ||
                        item.id === 'obstacles' ||
                        item.id === 'levels'
                      ) {
                        setPreviewTarget('level');
                      }
                    }}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#20B5A7] text-white'
                        : 'text-[#263D45] hover:bg-[#F4F8F7]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Center Stage + Mark Coaching Tip */}
        <div
          className={`${
            focusPlay
              ? 'xl:col-span-12'
              : builderMode === 'guided'
                ? 'xl:col-span-5'
                : 'xl:col-span-5'
          } space-y-4`}
        >
          <div className="bg-white rounded-3xl border border-[#DFE9E7] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#263D45]">
                Предпросмотр 16:9 · {previewTarget === 'menu' ? 'Стартовый экран' : currentLevel?.name}
              </span>
              <div className="flex rounded-xl border border-[#DFE9E7] p-0.5 bg-[#F8FBFA]">
                <button
                  type="button"
                  onClick={() => setPreviewTarget('menu')}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    previewTarget === 'menu' ? 'bg-white text-[#168E86] shadow-xs' : 'text-[#667D82]'
                  }`}
                >
                  Старт
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTarget('level')}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    previewTarget === 'level' ? 'bg-white text-[#168E86] shadow-xs' : 'text-[#667D82]'
                  }`}
                >
                  Уровень {activeLevelIdx + 1}
                </button>
              </div>
            </div>

            <PlayPreviewStage
              project={project}
              activeLevelIndex={activeLevelIdx}
              previewTarget={previewTarget}
              allowDebugToggles={builderMode === 'advanced'}
              defaultShowSafeZones={
                builderMode === 'advanced' ||
                guidedStep === 'layout' ||
                guidedStep === 'title' ||
                guidedStep === 'button'
              }
              onModeChange={(playing) => {
                if (playing) {
                  onUpdateProject((prev) => ({
                    ...prev,
                    achievements: unlockAchievementOnce(
                      prev.achievements,
                      'first-jump',
                      prev.activeMissionId,
                    ),
                  }));
                }
              }}
            />
          </div>

          {/* Collapsible Mark Coaching Card with Before/After Preview + Undo */}
          {!focusPlay && (
            <div className="bg-white rounded-3xl border border-[#DFE9E7] overflow-hidden">
              <button
                type="button"
                onClick={() => setMarkOpen((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-[#F8F5FD] text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#9679DD]" />
                  <span className="font-display font-extrabold text-xs sm:text-sm text-[#263D45]">
                    Подсказка Марка: {markTask.title}
                  </span>
                </div>
                {markOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {markOpen && (
                <div className="p-4 space-y-3 text-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-20 aspect-square rounded-xl bg-[#182B31] border border-[#DFE9E7] flex items-end justify-center shrink-0 overflow-hidden relative">
                      <img
                        src={GENERATED_IMAGES.studioBackground}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none select-none"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-[#102127]/35 pointer-events-none"
                      />
                      <SpriteImage
                        spriteKey="mark-explaining"
                        alt="Марк — наставник"
                        className="relative z-10 w-[92%] h-[92%] object-contain object-bottom select-none"
                      />
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {[0, 1, 2].map((i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setActiveMiniTask(i as 0 | 1 | 2)}
                            className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                              activeMiniTask === i
                                ? 'bg-[#9679DD] text-white'
                                : 'bg-[#F4F8F7] text-[#667D82]'
                            }`}
                          >
                            Совет {i + 1}
                          </button>
                        ))}
                      </div>
                      <p className="text-[#263D45] leading-relaxed font-medium">{markTask.question}</p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] px-3 py-2 text-[11px] text-[#4C6268]">
                    <strong className="text-[#263D45]">Что изменится:</strong> {markTask.preview}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSuccess();
                        markTask.applyFix();
                      }}
                      className="btn-game btn-game-primary min-h-[38px] px-4 py-1.5 text-xs"
                    >
                      {markTask.fixLabel}
                    </button>

                    {markUndoSnapshot && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          const restored = markUndoSnapshot;
                          setMarkUndoSnapshot(null);
                          setMarkUndoLabel(null);
                          updateRunner(
                            () => restored,
                            'Отмена правки Марка',
                            'Восстановлены предыдущие настройки экрана.',
                          );
                        }}
                        className="btn-game btn-game-ghost min-h-[38px] px-3 py-1.5 text-xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Отменить ({markUndoLabel || 'изменение'})</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Guided OR Advanced Properties Panel */}
        {!focusPlay && (
          <section
            className="xl:col-span-4 bg-white rounded-3xl border border-[#DFE9E7] p-5 space-y-4"
          >
            {/* GUIDED MODE CONTEXTUAL STEP */}
            {builderMode === 'guided' && (
              <div className="space-y-4">
                <div className="pb-3 border-b border-[#EDF3F2]">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#168E86]">
                    Пошаговый режим · Шаг {guidedIdx + 1} из {GUIDED_STEPS.length}
                  </div>
                  <h2 className="font-display font-extrabold text-lg text-[#263D45] mt-0.5">
                    {currentGuidedMeta.label}
                  </h2>
                  <p className="text-xs text-[#667D82] mt-1">{currentGuidedMeta.tip}</p>
                </div>

                {guidedStep === 'layout' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#263D45]">Где стоит герой на старте?</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            { id: 'hero-right', label: 'Герой справа' },
                            { id: 'hero-center', label: 'По центру' },
                            { id: 'hero-left', label: 'Герой слева' },
                            { id: 'hero-bottom', label: 'Герой внизу' },
                          ] as Array<{ id: LayoutPresetId; label: string }>
                        ).map((lp) => (
                          <button
                            key={lp.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              updateRunner((c) => ({
                                ...c,
                                startScreen: { ...c.startScreen, layoutPreset: lp.id },
                              }));
                            }}
                            className={`min-h-[46px] px-2 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                              cfg.startScreen.layoutPreset === lp.id
                                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86] ring-2 ring-[#20B5A7]/25'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            {lp.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {cfg.startScreen.startScreenArtworkRef ? (
                      <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs text-[#168E86]">
                        На стартовом экране подключена цельная иллюстрация (16:9) с героем внутри сцены — отдельный спрайт поверх неё не накладывается.
                      </div>
                    ) : (
                      <label className="block text-xs">
                        <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                          <span>Размер героя на обложке</span>
                          <span>{Math.round(cfg.startScreen.heroScale * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={70}
                          max={140}
                          value={Math.round(cfg.startScreen.heroScale * 100)}
                          onChange={(e) =>
                            updateRunner((c) => ({
                              ...c,
                              startScreen: {
                                ...c.startScreen,
                                heroScale: Number(e.target.value) / 100,
                              },
                            }))
                          }
                          className="w-full accent-[#20B5A7]"
                        />
                      </label>
                    )}
                  </div>
                )}

                {guidedStep === 'title' && renderTitleEditorControls()}

                {guidedStep === 'button' && renderButtonEditorControls()}

                {guidedStep === 'hero' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#263D45]">Выбери растрового героя:</span>
                      <button
                        type="button"
                        onClick={() => setCutterOpen(true)}
                        className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        <span>Свой лист 2×2</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {NEUTRAL_HERO_PRESETS.map((cp) => {
                        const selected = cfg.character.presetId === cp.id;
                        return (
                          <button
                            key={cp.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              updateRunner(
                                (c) => ({
                                  ...c,
                                  character: {
                                    ...c.character,
                                    presetId: cp.id,
                                    name: cp.name,
                                    poses: { ...cp.poses },
                                  },
                                }),
                                `Выбран герой ${cp.name}`,
                                'Подключён растровый спрайт персонажа с прозрачным фоном.',
                                'my-hero',
                              );
                            }}
                            className={`p-2.5 rounded-2xl border text-center space-y-1 cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                            }`}
                          >
                            <img
                              src={resolveThumb(cp.poses.idle)}
                              alt={cp.name}
                              className="h-14 w-auto mx-auto object-contain"
                            />
                            <div className="text-[11px] font-bold text-[#263D45] leading-tight">
                              {cp.name}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <label className="block text-xs">
                      <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                        <span>Размер героя в игре</span>
                        <span>{Math.round(cfg.character.scale * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={70}
                        max={140}
                        value={Math.round(cfg.character.scale * 100)}
                        onChange={(e) =>
                          updateRunner((c) => ({
                            ...c,
                            character: { ...c.character, scale: Number(e.target.value) / 100 },
                          }))
                        }
                        className="w-full accent-[#20B5A7]"
                      />
                    </label>
                  </div>
                )}

                {guidedStep === 'world' && currentLevel && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#263D45]">Выбери мир (7 миров):</div>
                      <div className="grid grid-cols-2 gap-2">
                        {THEME_PACKS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => requestSelectTheme(t.id)}
                            className={`p-2 rounded-xl border text-xs font-bold cursor-pointer text-left ${
                              cfg.themeId === t.id
                                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            {t.title}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#263D45]">Фон уровня:</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAssetUploadKind('background');
                          assetUploadRef.current?.click();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] text-[#168E86] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        <span>Свой фон</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 max-h-[200px] overflow-y-auto pr-1">
                      {BACKGROUND_PRESETS.filter((b) => b.themeId === cfg.themeId).map((bg) => (
                        <button
                          key={bg.ref}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            updateCurrentLevel({
                              backgroundRef: bg.ref,
                              groundColor: bg.groundColor,
                              groundAccentColor: bg.groundAccentColor,
                            });
                            if (activeLevelIdx === 0) {
                              updateRunner((c) => ({
                                ...c,
                                startScreen: { ...c.startScreen, backgroundRef: bg.ref },
                              }));
                            }
                          }}
                          className={`rounded-xl border overflow-hidden text-left cursor-pointer ${
                            currentLevel.backgroundRef === bg.ref
                              ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/40'
                              : 'border-[#DFE9E7]'
                          }`}
                        >
                          <img
                            src={resolveThumb(bg.ref)}
                            alt={bg.title}
                            className="w-full aspect-video object-cover"
                          />
                          <div className="px-2 py-1 text-[11px] font-bold text-[#263D45] truncate">
                            {bg.title}
                          </div>
                        </button>
                      ))}
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-[#263D45]">Осветление фона уровня:</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'natural', label: 'Естественный' },
                            { id: 'light', label: 'Светлее' },
                            { id: 'lighter', label: 'Ещё светлее' },
                          ] as Array<{ id: BackgroundBrightness; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updateRunner((c) => ({
                                ...c,
                                startScreen: { ...c.startScreen, backgroundBrightness: opt.id },
                              }))
                            }
                            className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                              (cfg.startScreen.backgroundBrightness || 'light') === opt.id
                                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
                      <div className="text-xs font-bold text-[#263D45]">Поверхность земли:</div>
                      <div className="grid grid-cols-2 gap-1.5 max-h-[160px] overflow-y-auto pr-1">
                        {GROUND_PRESETS.map((g) => {
                          const active =
                            (currentLevel.groundRef || getDefaultGroundRefForTheme(cfg.themeId)) ===
                            g.ref;
                          return (
                            <button
                              key={g.ref}
                              type="button"
                              onClick={() => {
                                soundFx.playClick();
                                updateCurrentLevel(
                                  {
                                    groundRef: g.ref,
                                    groundColor: g.groundColor,
                                    groundAccentColor: g.groundAccentColor,
                                  },
                                  'Покрытие земли',
                                  g.title,
                                );
                              }}
                              className={`p-1.5 rounded-xl border text-left space-y-1 cursor-pointer ${
                                active
                                  ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                                  : 'bg-[#F8FBFA] border-[#DFE9E7]'
                              }`}
                            >
                              <SpriteImage
                                spriteKey={g.spriteKey}
                                alt={g.title}
                                className="w-full h-7 rounded-md object-cover"
                              />
                              <div className="text-[10px] font-bold text-[#263D45] truncate">
                                {g.title}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
                      <div className="text-xs font-bold text-[#263D45]">Финишный портал уровня:</div>
                      <div className="grid grid-cols-2 gap-1.5 max-h-[160px] overflow-y-auto pr-1">
                        {PORTAL_PRESETS.map((p) => {
                          const active =
                            (currentLevel.portalRef || getDefaultPortalRefForTheme(cfg.themeId)) ===
                            p.ref;
                          return (
                            <button
                              key={p.ref}
                              type="button"
                              onClick={() => {
                                soundFx.playClick();
                                updateCurrentLevel(
                                  { portalRef: p.ref },
                                  'Финишный портал',
                                  p.title,
                                );
                              }}
                              className={`p-1.5 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                                active
                                  ? 'bg-[#F5F2FC] border-[#9679DD] ring-1 ring-[#9679DD]/40'
                                  : 'bg-[#F8FBFA] border-[#DFE9E7]'
                              }`}
                            >
                              <SpriteImage
                                spriteKey={p.spriteKey}
                                alt={p.title}
                                className="w-8 h-8 rounded bg-[#162930] object-contain shrink-0"
                              />
                              <div className="text-[10px] font-bold text-[#263D45] leading-tight">
                                {p.title}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {guidedStep === 'items' && renderCollectiblesControlBlock()}

                {guidedStep === 'obstacles' && (
                  <div className="space-y-4">
                    {renderHazardsAndEnemiesBlock()}
                    {renderBalanceDiagnosticsCard()}
                  </div>
                )}

                {/* Guided Mode Step Navigation Footer */}
                <div className="pt-3 border-t border-[#EDF3F2] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={guidedIdx <= 0}
                    onClick={() => {
                      if (guidedIdx > 0) selectGuidedStep(GUIDED_STEPS[guidedIdx - 1].id);
                    }}
                    className="btn-game btn-game-ghost min-h-[42px] px-3.5 py-1.5 text-xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Назад</span>
                  </button>

                  {guidedIdx < GUIDED_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => selectGuidedStep(GUIDED_STEPS[guidedIdx + 1].id)}
                      className="btn-game btn-game-primary min-h-[42px] px-4 py-1.5 text-xs"
                    >
                      <span>Следующий шаг</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : onReturnToLesson ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSuccess();
                        onReturnToLesson();
                      }}
                      className="btn-game btn-game-accent min-h-[42px] px-4 py-1.5 text-xs"
                    >
                      <span>Готово! Вернуться к уроку</span>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setBuilderMode('advanced');
                      }}
                      className="btn-game btn-game-accent min-h-[42px] px-4 py-1.5 text-xs"
                    >
                      <span>Открыть все инструменты</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ADVANCED MODE: 1. START SCREEN */}
            {builderMode === 'advanced' && section === 'start-screen' && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45] flex items-center gap-2">
                  <Type className="w-5 h-5 text-[#20B5A7]" />
                  <span>Стартовый экран</span>
                </h2>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#263D45]">Композиционный шаблон</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'hero-right', label: 'Герой справа' },
                        { id: 'hero-center', label: 'По центру' },
                        { id: 'hero-left', label: 'Герой слева' },
                        { id: 'hero-bottom', label: 'Герой внизу' },
                      ] as Array<{ id: LayoutPresetId; label: string }>
                    ).map((lp) => (
                      <button
                        key={lp.id}
                        type="button"
                        onClick={() =>
                          updateRunner((c) => ({
                            ...c,
                            startScreen: { ...c.startScreen, layoutPreset: lp.id },
                          }))
                        }
                        className={`min-h-[42px] px-2 py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          cfg.startScreen.layoutPreset === lp.id
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {lp.label}
                      </button>
                    ))}
                  </div>
                </div>

                {renderTitleEditorControls()}

                <div className="pt-2 border-t border-[#EDF3F2]">
                  {renderButtonEditorControls()}
                </div>

                {cfg.startScreen.startScreenArtworkRef ? (
                  <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs text-[#168E86]">
                    На стартовом экране подключена цельная заставка 16:9 с героем внутри мира.
                  </div>
                ) : (
                  <label className="block text-xs pt-1">
                    <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                      <span>Размер героя на обложке</span>
                      <span>{Math.round(cfg.startScreen.heroScale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={70}
                      max={140}
                      value={Math.round(cfg.startScreen.heroScale * 100)}
                      onChange={(e) =>
                        updateRunner((c) => ({
                          ...c,
                          startScreen: {
                            ...c.startScreen,
                            heroScale: Number(e.target.value) / 100,
                          },
                        }))
                      }
                      className="w-full accent-[#20B5A7]"
                    />
                  </label>
                )}
              </div>
            )}

            {/* 2. CHARACTER & POSES */}
            {builderMode === 'advanced' && section === 'character' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                    Персонаж и 5 поз
                  </h2>
                  <button
                    type="button"
                    onClick={() => setCutterOpen(true)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    <span>Нарезать 2×2 / PhotoRoom</span>
                  </button>
                </div>

                {/* Raster preset characters only (no procedural vector placeholders) */}
                <div className="grid grid-cols-2 gap-2.5">
                  {NEUTRAL_HERO_PRESETS.map((cp) => {
                    const selected = cfg.character.presetId === cp.id;
                    return (
                      <button
                        key={cp.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          updateRunner(
                            (c) => ({
                              ...c,
                              character: {
                                ...c.character,
                                presetId: cp.id,
                                name: cp.name,
                                poses: { ...cp.poses },
                              },
                            }),
                            `Выбран герой ${cp.name}`,
                            'Подключён растровый спрайт персонажа с прозрачным фоном.',
                            'my-hero',
                          );
                        }}
                        className={`p-2.5 rounded-2xl border text-center space-y-1 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#EAF8F6] border-[#20B5A7]'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                        }`}
                      >
                        <img
                          src={resolveThumb(cp.poses.idle)}
                          alt={cp.name}
                          className="h-14 w-auto mx-auto object-contain"
                        />
                        <div className="text-[11px] font-bold text-[#263D45] leading-tight">
                          {cp.name}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <label className="block text-xs">
                  <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                    <span>Масштаб героя в игре</span>
                    <span>{Math.round(cfg.character.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={70}
                    max={140}
                    value={Math.round(cfg.character.scale * 100)}
                    onChange={(e) =>
                      updateRunner((c) => ({
                        ...c,
                        character: { ...c.character, scale: Number(e.target.value) / 100 },
                      }))
                    }
                    className="w-full accent-[#20B5A7]"
                  />
                </label>

                {/* Align Poses Baseline Strip + Run Cycle */}
                <div className="p-3 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45]">
                    <span>Align Poses (единая линия земли)</span>
                    <span className="text-[#168E86]">
                      Бег: {runPreviewTick === 0 ? 'Run A' : 'Run B'}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 items-end bg-white rounded-xl p-2 border border-[#DFE9E7] relative">
                    {POSE_SLOTS.map((slot) => {
                      const ref = cfg.character.poses[slot.key];
                      const isBlob = ref.startsWith('blob:');
                      return (
                        <div key={slot.key} className="text-center space-y-1">
                          <div className="h-14 flex items-end justify-center border-b-2 border-[#20B5A7]">
                            {isBlob ? (
                              <AssetBlobImage
                                projectId={project.projectId}
                                assetId={ref.slice(5)}
                                alt={slot.label}
                                className="max-h-13 w-auto object-contain"
                              />
                            ) : (() => {
                              const poseSrc = ref ? resolvePresetAssetDataUrl(ref) : '';
                              return poseSrc ? (
                                <img
                                  src={poseSrc}
                                  alt={slot.label}
                                  className="max-h-13 w-auto object-contain"
                                />
                              ) : (
                                <span className="text-[10px] text-[#667D82] self-center">—</span>
                              );
                            })()}
                          </div>
                          <div className="text-[10px] font-bold text-[#667D82]">{slot.key}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {renderAlphaWarningBanner()}

                {/* Upload individual pose slot */}
                <input
                  ref={poseUploadRef}
                  type="file"
                  accept="image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSinglePoseUpload(f);
                    e.target.value = '';
                  }}
                />
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#263D45]">
                    Загрузить свою позу (прозрачный PNG):
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {POSE_SLOTS.map((slot) => {
                      const ref = cfg.character.poses[slot.key];
                      const isCustom = ref.startsWith('blob:');
                      return (
                        <div
                          key={slot.key}
                          className="px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-bold text-[#263D45]">{slot.label}</span>
                            <span className="ml-2 text-[11px] text-[#168E86]">
                              {isCustom ? 'Свой файл' : 'Preset'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setUploadPoseTarget(slot.key);
                              poseUploadRef.current?.click();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            <span>Заменить</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 3. BACKGROUNDS & THEME */}
            {builderMode === 'advanced' && section === 'backgrounds' && currentLevel && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Тема и фон ({currentLevel.name})
                </h2>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#263D45]">Сменить тему студии (7 миров):</div>
                  <div className="grid grid-cols-2 gap-2">
                    {THEME_PACKS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => requestSelectTheme(t.id)}
                        className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                          cfg.themeId === t.id
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#263D45]">
                      Выбрать фон для «{currentLevel.name}»
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAssetUploadKind('background');
                        assetUploadRef.current?.click();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] text-[#168E86] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Свой фон</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {BACKGROUND_PRESETS.map((bg) => {
                      const selected = currentLevel.backgroundRef === bg.ref;
                      return (
                        <button
                          key={bg.ref}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            updateCurrentLevel(
                              {
                                backgroundRef: bg.ref,
                                groundColor: bg.groundColor,
                                groundAccentColor: bg.groundAccentColor,
                              },
                              `Фон уровня ${activeLevelIdx + 1}`,
                              `Выбран фон «${bg.title}».`,
                            );
                            if (activeLevelIdx === 0) {
                              updateRunner((c) => ({
                                ...c,
                                startScreen: { ...c.startScreen, backgroundRef: bg.ref },
                              }));
                            }
                          }}
                          className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all ${
                            selected
                              ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/40'
                              : 'border-[#DFE9E7] hover:border-[#20B5A7]'
                          }`}
                        >
                          <img
                            src={resolveThumb(bg.ref)}
                            alt={bg.title}
                            className="w-full aspect-video object-cover"
                          />
                          <div className="px-2 py-1.5 text-[11px] font-bold text-[#263D45] truncate">
                            {bg.title}
                          </div>
                        </button>
                      );
                    })}

                    {customBgs.map((a) => {
                      const ref = `blob:${a.assetId}`;
                      const selected = currentLevel.backgroundRef === ref;
                      return (
                        <button
                          key={a.assetId}
                          type="button"
                          onClick={() =>
                            updateCurrentLevel({ backgroundRef: ref }, 'Свой фон', a.label)
                          }
                          className={`rounded-xl border overflow-hidden text-left cursor-pointer ${
                            selected ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/40' : 'border-[#DFE9E7]'
                          }`}
                        >
                          <AssetBlobImage
                            projectId={project.projectId}
                            assetId={a.assetId}
                            alt={a.label}
                            className="w-full aspect-video object-cover"
                          />
                          <div className="px-2 py-1.5 text-[11px] font-bold text-[#263D45] truncate">
                            {a.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#EDF3F2]">
                  <div className="text-xs font-bold text-[#263D45]">Осветление игрового фона:</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'natural', label: 'Естественный' },
                        { id: 'light', label: 'Светлее' },
                        { id: 'lighter', label: 'Ещё светлее' },
                      ] as Array<{ id: BackgroundBrightness; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateRunner((c) => ({
                            ...c,
                            startScreen: { ...c.startScreen, backgroundBrightness: opt.id },
                          }))
                        }
                        className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          (cfg.startScreen.backgroundBrightness || 'light') === opt.id
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
                  <div className="text-xs font-bold text-[#263D45]">Поверхность земли:</div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-[160px] overflow-y-auto pr-1">
                    {GROUND_PRESETS.map((g) => {
                      const active =
                        (currentLevel.groundRef || getDefaultGroundRefForTheme(cfg.themeId)) ===
                        g.ref;
                      return (
                        <button
                          key={g.ref}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            updateCurrentLevel(
                              {
                                groundRef: g.ref,
                                groundColor: g.groundColor,
                                groundAccentColor: g.groundAccentColor,
                              },
                              'Покрытие земли',
                              g.title,
                            );
                          }}
                          className={`p-1.5 rounded-xl border text-left space-y-1 cursor-pointer ${
                            active
                              ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                              : 'bg-[#F8FBFA] border-[#DFE9E7]'
                          }`}
                        >
                          <SpriteImage
                            spriteKey={g.spriteKey}
                            alt={g.title}
                            className="w-full h-7 rounded-md object-cover"
                          />
                          <div className="text-[10px] font-bold text-[#263D45] truncate">
                            {g.title}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
                  <div className="text-xs font-bold text-[#263D45]">Финишный портал уровня:</div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-[160px] overflow-y-auto pr-1">
                    {PORTAL_PRESETS.map((p) => {
                      const active =
                        (currentLevel.portalRef || getDefaultPortalRefForTheme(cfg.themeId)) ===
                        p.ref;
                      return (
                        <button
                          key={p.ref}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            updateCurrentLevel({ portalRef: p.ref }, 'Финишный портал', p.title);
                          }}
                          className={`p-1.5 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                            active
                              ? 'bg-[#F5F2FC] border-[#9679DD] ring-1 ring-[#9679DD]/40'
                              : 'bg-[#F8FBFA] border-[#DFE9E7]'
                          }`}
                        >
                          <SpriteImage
                            spriteKey={p.spriteKey}
                            alt={p.title}
                            className="w-8 h-8 rounded bg-[#162930] object-contain shrink-0"
                          />
                          <div className="text-[10px] font-bold text-[#263D45] leading-tight">
                            {p.title}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 4. COLLECTIBLES */}
            {builderMode === 'advanced' && section === 'collectibles' && currentLevel && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Предметы ({currentLevel.name})
                </h2>

                {renderCollectiblesControlBlock()}

                <div>
                  <div className="text-xs font-bold text-[#263D45] mb-1.5">Плотность на уровне</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'low', label: 'Мало' },
                        { id: 'normal', label: 'Обычно' },
                        { id: 'high', label: 'Много' },
                      ] as Array<{ id: DensityPreset; label: string }>
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => updateCurrentLevel({ density: d.id })}
                        className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                          currentLevel.density === d.id
                            ? 'bg-[#9679DD] border-[#9679DD] text-white'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 5. OBSTACLES & ENEMIES */}
            {builderMode === 'advanced' && section === 'obstacles' && currentLevel && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Опасности и враги ({currentLevel.name})
                </h2>
                {renderHazardsAndEnemiesBlock()}
              </div>
            )}

            {/* 6. DIFFICULTY & PATTERNS */}
            {builderMode === 'advanced' && section === 'levels' && currentLevel && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Сложность ({currentLevel.name})
                </h2>

                <div>
                  <div className="text-xs font-bold text-[#263D45] mb-1.5">Скорость бега</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'calm', label: 'Спокойная' },
                        { id: 'normal', label: 'Обычная' },
                        { id: 'fast', label: 'Быстрая' },
                      ] as Array<{ id: SpeedPreset; label: string }>
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => updateCurrentLevel({ speedPreset: s.id })}
                        className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                          currentLevel.speedPreset === s.id
                            ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-bold text-[#263D45] mb-1.5">Высота прыжка</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'low', label: 'Низкий' },
                        { id: 'standard', label: 'Стандарт' },
                        { id: 'high', label: 'Высокий' },
                      ] as Array<{ id: JumpPreset; label: string }>
                    ).map((j) => (
                      <button
                        key={j.id}
                        type="button"
                        onClick={() => updateCurrentLevel({ jumpPreset: j.id })}
                        className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                          currentLevel.jumpPreset === j.id
                            ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {j.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-bold text-[#263D45] mb-1.5">Паттерн расстановки</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'classic', label: 'Классика' },
                        { id: 'waves', label: 'Волны' },
                        { id: 'challenge', label: 'Испытание' },
                      ] as Array<{ id: PatternPreset; label: string }>
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => updateCurrentLevel({ pattern: p.id })}
                        className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                          currentLevel.pattern === p.id
                            ? 'bg-[#9679DD] border-[#9679DD] text-white'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block text-xs">
                  <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                    <span>Длительность уровня</span>
                    <span>{currentLevel.durationSeconds} сек</span>
                  </div>
                  <input
                    type="range"
                    min={18}
                    max={45}
                    value={currentLevel.durationSeconds}
                    onChange={(e) =>
                      updateCurrentLevel({ durationSeconds: Number(e.target.value) })
                    }
                    className="w-full accent-[#20B5A7]"
                  />
                </label>

                <label className="block text-xs">
                  <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                    <span>Жизни героя в игре</span>
                    <span>{cfg.lives} ❤️</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={cfg.lives}
                    onChange={(e) =>
                      updateRunner((c) => ({ ...c, lives: Number(e.target.value) }))
                    }
                    className="w-full accent-[#F28C69]"
                  />
                </label>

                {renderBalanceDiagnosticsCard()}

                <div className="pt-4 border-t border-[#EDF3F2]">
                  <GameRulesStep
                    compact
                    project={project}
                    onUpdateProject={onUpdateProject}
                  />
                </div>
              </div>
            )}

            {/* 7. SOUND LAB */}
            {builderMode === 'advanced' && section === 'sound-lab' && (
              <SoundLabPanel project={project} onUpdateProject={onUpdateProject} />
            )}

            {/* 8. POSTER */}
            {builderMode === 'advanced' && section === 'poster' && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Афиша твоей игры
                </h2>
                <p className="text-xs text-[#667D82] leading-relaxed">
                  Выбери шаблон обложки — твой герой и фон уже готовы. Сохрани постер PNG для портфолио и ZIP-архива.
                </p>
                {cfg.poster.savedAssetId && (
                  <div className="rounded-2xl border border-[#DFE9E7] overflow-hidden bg-[#F8FBFA] p-2">
                    <AssetBlobImage
                      projectId={project.projectId}
                      assetId={cfg.poster.savedAssetId}
                      alt="Сохранённая афиша"
                      className="w-full max-h-72 object-contain mx-auto rounded-xl"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setPosterOpen(true)}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-sm cursor-pointer"
                >
                  {cfg.poster.savedAssetId ? 'Изменить афишу' : 'Открыть Poster Builder'}
                </button>
              </div>
            )}
          </section>
        )}
      </div>

      <input
        ref={assetUploadRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleCustomAssetUpload(f);
          e.target.value = '';
        }}
      />

      <SpriteSheetCutterModal
        isOpen={cutterOpen}
        project={project}
        onClose={() => setCutterOpen(false)}
        onUpdateProject={onUpdateProject}
      />

      <CodeLabModal
        isOpen={codeLabOpen}
        project={project}
        onClose={() => setCodeLabOpen(false)}
        onUpdateProject={onUpdateProject}
      />

      <PosterBuilderModal
        isOpen={posterOpen}
        project={project}
        onClose={() => setPosterOpen(false)}
        onUpdateProject={onUpdateProject}
      />

      <HtmlExportModal
        isOpen={htmlExportOpen}
        project={project}
        onClose={() => setHtmlExportOpen(false)}
        onUpdateProject={onUpdateProject}
      />

      {moodboardOpen && (
        <MoodboardModal project={project} onClose={() => setMoodboardOpen(false)} />
      )}

      {pendingThemeConfirm && (
        <div
          className="fixed inset-0 z-50 bg-[#1B2E35]/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingThemeConfirm(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl border border-[#DFE9E7] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFF3EF] text-[#B54325] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-extrabold text-base text-[#263D45]">
                  Уровни уже настроены! Как поменять тему?
                </h3>
                <p className="text-xs text-[#667D82] mt-1 leading-relaxed">
                  Если просто сбросить уровни, пропадут твои объекты и настройки сложности. Выбери безопасный вариант:
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  const tId = pendingThemeConfirm;
                  setPendingThemeConfirm(null);
                  handleSelectTheme(tId, false);
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-xs text-left cursor-pointer"
              >
                Обновить только тему оформления (сохранить уровни и объекты)
              </button>
              <button
                type="button"
                onClick={() => {
                  const tId = pendingThemeConfirm;
                  setPendingThemeConfirm(null);
                  handleSelectTheme(tId, true);
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-[#B54325] font-bold text-xs text-left cursor-pointer"
              >
                Сбросить и собрать 3 уровня заново под новую тему
              </button>
              <button
                type="button"
                onClick={() => setPendingThemeConfirm(null)}
                className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-[#667D82] font-bold text-xs cursor-pointer"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
