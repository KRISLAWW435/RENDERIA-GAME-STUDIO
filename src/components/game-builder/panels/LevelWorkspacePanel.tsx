import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eraser,
  ExternalLink,
  Layers,
  Mountain,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ALL_OBJECT_REFS,
  BACKGROUND_PRESETS,
  CHARACTER_PRESETS,
  GROUND_PRESETS,
  OBJECT_PRESETS,
  PORTAL_PRESETS,
  THEME_PACKS,
  getDefaultGroundRefForTheme,
  getDefaultPortalRefForTheme,
  preloadStarterRasterAssets,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { saveAssetBlob } from '../../../storage/indexeddb';
import {
  appendBuildEvent,
  buildDefaultLevelsForTheme,
  buildDefaultPlatformerTilemap,
  hasCustomizedLevels,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type {
  AssetPurpose,
  BackgroundBrightness,
  DensityPreset,
  GamePlayMode,
  JumpPreset,
  ObjectItemSettings,
  PatternPreset,
  Project,
  RunnerLevelConfig,
  SpeedPreset,
  ThemeId,
  TileCategory,
} from '../../../types/project';
import { analyzeLevelBalance } from '../../../utils/balanceCheck';
import { runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import { buildLevel1AssetPlan } from '../../../utils/levelAssetPlan';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { GameRulesStep } from '../../mission-runner/steps/GameRulesStep';
import { TilemapEditor } from '../TilemapEditor';

export type LevelWorkspaceMode =
  | 'lesson2-basic'
  | 'lesson3-full'
  | 'builder-backgrounds'
  | 'builder-collectibles'
  | 'builder-obstacles'
  | 'builder-levels';

interface LevelWorkspacePanelProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  mode: LevelWorkspaceMode;
  activeLevelIdx: number;
  onActiveLevelChange: (idx: number) => void;
  onLevelEdited?: () => void;
  rasterUrls?: Record<string, string>;
  includeRulesInLesson3?: boolean;
  lesson2Stage?: 'level-build' | 'items-hazards' | 'finish-play';
}

function toggleMultiRef(list: string[], ref: string, allowEmpty = true): string[] {
  if (list.includes(ref)) {
    if (!allowEmpty && list.length <= 1) return list;
    return list.filter((x) => x !== ref);
  }
  return [...list, ref];
}

export function LevelWorkspacePanel({
  project,
  onUpdateProject,
  mode,
  activeLevelIdx,
  onActiveLevelChange,
  onLevelEdited,
  rasterUrls: externalRasterUrls,
  includeRulesInLesson3 = true,
  lesson2Stage,
}: LevelWorkspacePanelProps) {
  const cfg = project.runnerGame;
  const safeLevelIdx = Math.min(Math.max(0, activeLevelIdx), Math.max(0, cfg.levels.length - 1));
  const currentLevel = cfg.levels[safeLevelIdx] ?? cfg.levels[0];

  const [lesson3Tab, setLesson3Tab] = useState<'world' | 'objects' | 'difficulty'>('world');
  const [advancedOpen, setAdvancedOpen] = useState(() => project.experienceMode === 'pro');
  const [rulesOpen, setRulesOpen] = useState(false);

  const [customObjOpen, setCustomObjOpen] = useState<'collectible' | 'hazard' | 'enemy' | null>(null);
  const [customObjKind, setCustomObjKind] = useState<'collectible' | 'hazard' | 'enemy'>('collectible');
  const [customObjName, setCustomObjName] = useState('');
  const [customObjPromptCopied, setCustomObjPromptCopied] = useState(false);
  const [alphaWarning, setAlphaWarning] = useState<string | null>(null);
  const [pendingRawAsset, setPendingRawAsset] = useState<{
    file: File;
    purpose: AssetPurpose;
  } | null>(null);
  const [whiteBgOpen, setWhiteBgOpen] = useState(false);
  const [editingObjRef, setEditingObjRef] = useState<string | null>(null);

  const [renamingLevelId, setRenamingLevelId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [pendingThemeConfirm, setPendingThemeConfirm] = useState<ThemeId | null>(null);

  const [localRasterUrls, setLocalRasterUrls] = useState<Record<string, string>>({});
  const rasterUrls = externalRasterUrls ?? localRasterUrls;

  const assetUploadRef = useRef<HTMLInputElement>(null);
  const [assetUploadKind, setAssetUploadKind] = useState<
    'background' | 'obstacle' | 'collectible' | 'hazard' | 'enemy'
  >('collectible');

  useEffect(() => {
    if (externalRasterUrls) return;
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
        setLocalRasterUrls(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [externalRasterUrls]);

  // Automatically enable 2D Platformer starter grid on fresh Lesson 2 entry while keeping legacy 'auto-runner' projects intact
  useEffect(() => {
    if (mode !== 'lesson2-basic' || !currentLevel) return;
    if (currentLevel.gameplayMode === undefined) {
      const tm =
        currentLevel.tilemap ||
        buildDefaultPlatformerTilemap(currentLevel.themeId, 'easy', {
          collectibleRef: currentLevel.collectibleRefs[0],
          hazardRef: currentLevel.obstacleRefs[0],
          enemyRef: currentLevel.enemyRefs?.[0],
        });
      const placedCols = Array.from(
        new Set(tm.cells.filter((c) => c.kind === 'collectible').map((c) => c.ref)),
      );
      const placedObs = Array.from(
        new Set(tm.cells.filter((c) => c.kind === 'hazard').map((c) => c.ref)),
      );
      const placedEnemies = Array.from(
        new Set(tm.cells.filter((c) => c.kind === 'enemy').map((c) => c.ref)),
      );
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: prev.runnerGame.levels.map((l, idx) =>
            idx === safeLevelIdx
              ? {
                  ...l,
                  gameplayMode: 'platformer',
                  tilemap: tm,
                  collectibleRefs: placedCols.length ? placedCols : l.collectibleRefs,
                  obstacleRefs: placedObs.length ? placedObs : l.obstacleRefs,
                  enemyRefs: placedEnemies.length ? placedEnemies : l.enemyRefs,
                }
              : l,
          ),
        },
      }));
    }
  }, [mode, currentLevel, safeLevelIdx, onUpdateProject]);

  const resolveThumb = (ref: string): string | undefined => {
    if (!ref) return undefined;
    return rasterUrls[ref] || (ref.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : undefined) || undefined;
  };

  const resolveObjectTitle = (ref: string) => {
    const customTitle = cfg.objectSettings?.[ref]?.title;
    if (customTitle) return customTitle;
    if (ref.startsWith('blob:')) {
      return project.assets.find((a) => `blob:${a.assetId}` === ref)?.label || 'Свой объект';
    }
    return OBJECT_PRESETS.find((o) => o.ref === ref)?.title || ref;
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
    onLevelEdited?.();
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
        i === safeLevelIdx ? { ...lvl, ...patch } : lvl,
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
    onLevelEdited?.();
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
    onLevelEdited?.();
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
      CHARACTER_PRESETS.find((c) => c.id === theme.defaultHeroPresetId) ?? CHARACTER_PRESETS[0];

    updateRunner(
      (prevCfg) => {
        const nextLevels = rebuildLevels ? buildDefaultLevelsForTheme(themeId) : prevCfg.levels;
        const hasCustomHeroPoses = Object.values(prevCfg.character.poses).some((p) =>
          p.startsWith('blob:'),
        );
        return {
          ...prevCfg,
          themeId,
          startScreen: {
            ...prevCfg.startScreen,
            backgroundRef:
              project.startScreenPipeline?.backgroundReady
                ? prevCfg.startScreen.backgroundRef
                : nextLevels[0]?.backgroundRef || prevCfg.startScreen.backgroundRef,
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

  const handleAddLevel = () => {
    soundFx.playSuccess();
    const nextNum = cfg.levels.length + 1;
    const bgs = BACKGROUND_PRESETS.filter((b) => b.themeId === cfg.themeId);
    const fallbackPool = bgs.length > 0 ? bgs : BACKGROUND_PRESETS;
    // Prefer a background not yet used across existing levels so Level 2 and 3 look distinct
    const usedBgs = new Set(cfg.levels.map((l) => l.backgroundRef));
    const distinctBg =
      fallbackPool.find((b) => !usedBgs.has(b.ref)) ||
      BACKGROUND_PRESETS.find((b) => !usedBgs.has(b.ref)) ||
      fallbackPool[(nextNum - 1) % fallbackPool.length] ||
      BACKGROUND_PRESETS[0];

    const base = currentLevel ?? cfg.levels[0];
    const newLevel: RunnerLevelConfig = {
      ...base,
      id: `lvl-${nextNum}-${Date.now()}`,
      name: `Уровень ${nextNum}`,
      backgroundRef: distinctBg.ref,
      groundColor: distinctBg.groundColor,
      groundAccentColor: distinctBg.groundAccentColor,
      speedPreset: nextNum >= 3 ? 'fast' : nextNum === 2 ? 'normal' : 'calm',
      targetScore: base.targetScore + 10,
    };
    const nextIdx = cfg.levels.length;
    updateRunner(
      (prevCfg) => ({
        ...prevCfg,
        levels: [...prevCfg.levels, newLevel],
      }),
      'Добавлен новый уровень',
      `Создан «${newLevel.name}» (${nextIdx + 1}-й по счёту).`,
    );
    onActiveLevelChange(nextIdx);
  };

  const handleDuplicateLevel = () => {
    if (!currentLevel) return;
    soundFx.playClick();
    const copy: RunnerLevelConfig = {
      ...currentLevel,
      id: `lvl-copy-${Date.now()}`,
      name: `${currentLevel.name} (копия)`,
    };
    const insertAt = safeLevelIdx + 1;
    updateRunner(
      (prevCfg) => {
        const next = [...prevCfg.levels];
        next.splice(insertAt, 0, copy);
        return { ...prevCfg, levels: next };
      },
      'Уровень дублирован',
      `Создана копия «${copy.name}».`,
    );
    onActiveLevelChange(insertAt);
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
    onActiveLevelChange(0);
  };

  const commitUploadedAsset = async (file: File, purpose: AssetPurpose) => {
    const assetId = `${purpose}-${Date.now()}`;
    const check = await runTechnicalImageCheck(
      file,
      purpose === 'background' ? 'background' : 'character',
    );
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;

    if (purpose !== 'background' && !check.hasAlpha) {
      setPendingRawAsset({ file, purpose });
      setAlphaWarning(
        `Файл «${file.name}» загружен без прозрачного фона. Можешь убрать белый фон локально кнопкой ниже или через PhotoRoom.`,
      );
    } else {
      setPendingRawAsset(null);
      setAlphaWarning(null);
    }

    onUpdateProject((prev) => {
      const nextLevels = prev.runnerGame.levels.map((l, idx) => {
        if (idx !== safeLevelIdx) return l;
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
            purpose === 'background' &&
            safeLevelIdx === 0 &&
            !prev.startScreenPipeline?.backgroundReady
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
          `Файл «${file.name}» подключён к уровню ${safeLevelIdx + 1}.`,
        ),
      };
    });
    onLevelEdited?.();
    soundFx.playSuccess();
  };

  const handleCustomAssetUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    await commitUploadedAsset(file, assetUploadKind);
  };

  const handleUploadCustomTile = async (
    file: File,
    category: TileCategory,
  ): Promise<string | null> => {
    if (!file.type.startsWith('image/')) return null;
    const purpose: AssetPurpose = category === 'object' ? 'collectible' : 'other';
    const assetId = `tile-${Date.now()}`;
    const check = await runTechnicalImageCheck(file, 'character');
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;

    if (!check.hasAlpha) {
      setPendingRawAsset({ file, purpose });
      setAlphaWarning(
        `Спрайт «${file.name}» загружен без прозрачного фона. Можно очистить фон локально кнопкой ниже.`,
      );
    }

    const label = file.name.replace(/\.[^.]+$/, '') || 'Свой тайл';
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
          purpose,
          label,
          createdAt: new Date().toISOString(),
        },
        ...prev.assets,
      ],
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        'Добавлен свой спрайт для уровня',
        `Файл «${file.name}» добавлен в палитру редактора.`,
      ),
    }));
    onLevelEdited?.();
    soundFx.playSuccess();
    return ref;
  };

  const handleSwitchGameplayMode = (nextMode: GamePlayMode) => {
    if (!currentLevel) return;
    soundFx.playClick();
    if (nextMode === 'platformer') {
      const tm =
        currentLevel.tilemap ||
        buildDefaultPlatformerTilemap(currentLevel.themeId, 'easy', {
          collectibleRef: currentLevel.collectibleRefs[0],
          hazardRef: currentLevel.obstacleRefs[0],
          enemyRef: currentLevel.enemyRefs?.[0],
        });
      const placedCols = Array.from(
        new Set(tm.cells.filter((c) => c.kind === 'collectible').map((c) => c.ref)),
      );
      const placedObs = Array.from(
        new Set(tm.cells.filter((c) => c.kind === 'hazard').map((c) => c.ref)),
      );
      const placedEnemies = Array.from(
        new Set(tm.cells.filter((c) => c.kind === 'enemy').map((c) => c.ref)),
      );
      updateCurrentLevel(
        {
          gameplayMode: 'platformer',
          tilemap: tm,
          collectibleRefs: placedCols.length ? placedCols : currentLevel.collectibleRefs,
          obstacleRefs: placedObs.length ? placedObs : currentLevel.obstacleRefs,
          enemyRefs: placedEnemies.length ? placedEnemies : currentLevel.enemyRefs,
        },
        'Включён режим 2D-платформера',
        `Уровень ${safeLevelIdx + 1} переключён на редактор сетки и свободное управление.`,
      );
    } else {
      updateCurrentLevel(
        {
          gameplayMode: 'auto-runner',
          collectibleRefs: currentLevel.collectibleRefs.length
            ? currentLevel.collectibleRefs
            : ['preset:col:forest-berry'],
          obstacleRefs: currentLevel.obstacleRefs.length
            ? currentLevel.obstacleRefs
            : ['preset:obs:forest-roots'],
        },
        'Включён режим Авто-раннер',
        `Уровень ${safeLevelIdx + 1} переключён на классический бег вперёд.`,
      );
    }
  };

  if (!currentLevel) return null;

  const customBgs = project.assets.filter((a) => a.purpose === 'background');
  const customObs = project.assets.filter(
    (a) => a.purpose === 'obstacle' || a.purpose === 'hazard',
  );
  const customCols = project.assets.filter((a) => a.purpose === 'collectible');
  const customEnemies = project.assets.filter((a) => a.purpose === 'enemy');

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

  const renderAlphaWarningBanner = () =>
    alphaWarning ? (
      <div className="p-3 rounded-2xl bg-[#FFF8E6] border border-[#F3C54A] text-[11px] text-[#6E5109] space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 font-semibold leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#D98B14] mt-0.5" />
            <span>{alphaWarning}</span>
          </div>
          <button
            type="button"
            aria-label="Закрыть предупреждение"
            onClick={() => {
              setAlphaWarning(null);
              setPendingRawAsset(null);
            }}
            className="p-0.5 rounded hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pendingRawAsset && (
            <button
              type="button"
              onClick={() => setWhiteBgOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-[#9679DD] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Eraser className="w-3 h-3" />
              <span>Убрать белый фон прямо здесь</span>
            </button>
          )}
          <a
            href="https://www.photoroom.com/tools/background-remover"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-bold text-[#6E52B8] underline"
          >
            <span>Открыть PhotoRoom</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    ) : null;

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
    const heading =
      defaultKind === 'collectible'
        ? 'Создать свой предмет'
        : defaultKind === 'hazard'
          ? 'Создать своё препятствие'
          : 'Создать своего врага';
    return (
      <div className="p-3 rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/35 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#6E52B8]">
            {heading} (генератор + PhotoRoom + PNG)
          </span>
          <button
            type="button"
            onClick={() => {
              setCustomObjKind(defaultKind);
              setCustomObjOpen((prev) => (prev === defaultKind ? null : defaultKind));
            }}
            className="px-2.5 py-1 rounded-lg bg-white border border-[#9679DD]/40 text-[11px] font-bold text-[#6E52B8] cursor-pointer"
          >
            {isOpen ? 'Свернуть' : '+ Свой вариант'}
          </button>
        </div>

        {isOpen && (
          <div className="space-y-2.5 text-xs">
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
                href="https://www.photoroom.com/tools/background-remover"
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-white border border-[#9679DD]/50 text-[#6E52B8] font-bold inline-flex items-center gap-1"
              >
                <span>PhotoRoom</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setAssetUploadKind(customObjKind);
                  assetUploadRef.current?.click();
                }}
                className="px-3 py-1.5 rounded-lg bg-[#9679DD] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Загрузить PNG</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderBalanceDiagnosticsCard = () => {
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
          <span className="text-xs font-extrabold">
            Проверка проходимости · {currentLevel.name}
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-white/85 text-[11px] font-extrabold">
            {report.label}
          </span>
        </div>
        <div className="text-[11px] opacity-95">
          Высота прыжка: <strong>{report.jumpHeightPx} px</strong> · дальность:{' '}
          <strong>{report.jumpReachPx} px</strong> · шаг преград:{' '}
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

  const renderCollectiblesSection = (compactForLesson2 = false) => {
    const effect = currentLevel.collectibleEffect ?? 'points';
    const selectedCols = currentLevel.collectibleRefs;
    const allSelectedCols = Array.from(new Set(cfg.levels.flatMap((l) => l.collectibleRefs)));

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#20B5A7]" />
            <span className="text-xs font-extrabold text-[#263D45]">
              Собираемые предметы ({currentLevel.name})
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-[#EAF8F6] text-[#168E86] text-[11px] font-bold tabular-nums">
              Выбрано: {selectedCols.length}
            </span>
          </div>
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

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[210px] overflow-y-auto pr-1">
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
                    `Уровень ${safeLevelIdx + 1}: выбрано предметов (${nextRefs.length}).`,
                    'collector',
                  );
                }}
                className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                  selected
                    ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <img src={resolveThumb(col.ref)} alt={col.title} className="w-8 h-8 object-contain shrink-0" />
                <span className="text-xs font-bold text-[#263D45] leading-tight flex-1">
                  {resolveObjectTitle(col.ref)}
                </span>
                {selected && <Check className="w-3.5 h-3.5 text-[#168E86] shrink-0" />}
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
                  selected
                    ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                    : 'bg-[#F8FBFA] border-[#DFE9E7]'
                }`}
              >
                <AssetBlobImage
                  projectId={project.projectId}
                  assetId={a.assetId}
                  alt={a.label}
                  className="w-8 h-8 object-contain shrink-0"
                />
                <span className="text-xs font-bold text-[#263D45] truncate flex-1">
                  {resolveObjectTitle(ref)}
                </span>
                {selected && <Check className="w-3.5 h-3.5 text-[#168E86] shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Points & Effect Quick Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="text-[11px] font-bold text-[#263D45] mb-1">Очки за предмет:</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([1, 5, 10] as const).map((pts) => (
                <button
                  key={pts}
                  type="button"
                  onClick={() => updateCurrentLevel({ collectiblePoints: pts })}
                  className={`min-h-[34px] rounded-xl border text-[11px] font-bold cursor-pointer tabular-nums ${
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
          {(!compactForLesson2 || selectedCols.length >= 2) && (
            <div>
              <div className="text-[11px] font-bold text-[#263D45] mb-1">Эффект по умолчанию:</div>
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
                    className={`min-h-[34px] px-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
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
          )}
        </div>

        {(!compactForLesson2 || selectedCols.length >= 2) && allSelectedCols.length > 0 && (
          <div className="p-2.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-1.5">
            <div className="text-[11px] font-extrabold text-[#263D45]">
              Выбранные предметы по уровням (тонкая настройка через ⚙)
            </div>
            {allSelectedCols.map((ref) => {
              const setting = cfg.objectSettings?.[ref] ?? {};
              const presetMeta = OBJECT_PRESETS.find((o) => o.ref === ref);
              const isEditing = editingObjRef === ref;
              const itemEffect = (setting.effect ??
                presetMeta?.effect ??
                currentLevel.collectibleEffect ??
                'points') as 'points' | 'bonus' | 'life';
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
                        {itemEffect === 'life'
                          ? '+1 жизнь'
                          : itemEffect === 'bonus'
                            ? `Бонус +${itemPts * 2}`
                            : `+${itemPts} очк.`}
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
                        className="p-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] text-[#667D82] cursor-pointer"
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
                        onChange={(e) => updateObjectSetting(ref, { points: Number(e.target.value) })}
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
        )}
      </div>
    );
  };

  const renderObstaclesSection = (includeEnemies: boolean, includeHazards = true) => {
    const activeHazards = currentLevel.obstacleRefs;
    const activeEnemies = currentLevel.enemyRefs ?? [];
    const hazardEffect = currentLevel.hazardEffect ?? 'lose_life';
    const enemyBehavior = currentLevel.enemyBehavior ?? 'patrol';
    const allSelectedHazards = Array.from(new Set(cfg.levels.flatMap((l) => l.obstacleRefs)));
    const allSelectedEnemies = Array.from(new Set(cfg.levels.flatMap((l) => l.enemyRefs ?? [])));

    return (
      <div className="space-y-4">
        {includeHazards && (
          <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F28C69]" />
              <span className="text-xs font-extrabold text-[#263D45]">
                Препятствия и опасности ({currentLevel.name})
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[#FFF3EF] text-[#B54325] text-[11px] font-bold tabular-nums">
                Выбрано: {activeHazards.length}
              </span>
            </div>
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

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[210px] overflow-y-auto pr-1">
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
                      `Уровень ${safeLevelIdx + 1}: опасностей (${nextRefs.length}).`,
                    );
                  }}
                  className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                    selected
                      ? 'bg-[#FFF3EF] border-[#F28C69] ring-1 ring-[#F28C69]/40'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#F28C69]'
                  }`}
                >
                  <img src={resolveThumb(obs.ref)} alt={obs.title} className="w-8 h-8 object-contain shrink-0" />
                  <span className="text-xs font-bold text-[#263D45] leading-tight flex-1">
                    {resolveObjectTitle(obs.ref)}
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 text-[#B54325] shrink-0" />}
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
                    selected
                      ? 'bg-[#FFF3EF] border-[#F28C69] ring-1 ring-[#F28C69]/40'
                      : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  <AssetBlobImage
                    projectId={project.projectId}
                    assetId={a.assetId}
                    alt={a.label}
                    className="w-8 h-8 object-contain shrink-0"
                  />
                  <span className="text-xs font-bold text-[#263D45] truncate flex-1">
                    {resolveObjectTitle(ref)}
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 text-[#B54325] shrink-0" />}
                </button>
              );
            })}
          </div>

          {includeEnemies && allSelectedHazards.length > 0 && (
            <div className="p-2.5 rounded-2xl bg-[#FFF8F6] border border-[#F28C69]/30 space-y-1.5">
              <div className="text-[11px] font-extrabold text-[#263D45]">
                Опасности по уровням (настройка эффекта и хитбокса — ⚙)
              </div>
              {allSelectedHazards.map((ref) => {
                const setting = cfg.objectSettings?.[ref] ?? {};
                const isEditing = editingObjRef === ref;
                const itemEffect = (setting.effect ??
                  currentLevel.hazardEffect ??
                  'lose_life') as 'lose_life' | 'lose_points';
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
          </div>
        )}

        {/* Enemies (for Lesson 3 & Builder Obstacles) */}
        {includeEnemies && (
          <div className="pt-3 border-t border-[#EDF3F2] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Враги на уровне ({currentLevel.name})
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-[#F5F2FC] text-[#6E52B8] text-[11px] font-bold tabular-nums">
                  Выбрано: {activeEnemies.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {activeEnemies.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateCurrentLevel({ enemyRefs: [] }, 'Враги убраны', 'Без врагов.')}
                    className="px-2 py-1 rounded-lg bg-[#F4F8F7] text-[#667D82] text-[11px] font-bold cursor-pointer"
                  >
                    Убрать всех
                  </button>
                )}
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

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[200px] overflow-y-auto pr-1">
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
                        `Уровень ${safeLevelIdx + 1}: врагов (${nextRefs.length}).`,
                      );
                    }}
                    className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                      selected
                        ? 'bg-[#F5F2FC] border-[#9679DD] ring-1 ring-[#9679DD]/40'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#9679DD]'
                    }`}
                  >
                    <img src={resolveThumb(en.ref)} alt={en.title} className="w-8 h-8 object-contain shrink-0" />
                    <span className="text-xs font-bold text-[#263D45] leading-tight flex-1">
                      {resolveObjectTitle(en.ref)}
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#6E52B8] shrink-0" />}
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
                      selected
                        ? 'bg-[#F5F2FC] border-[#9679DD] ring-1 ring-[#9679DD]/40'
                        : 'bg-[#F8FBFA] border-[#DFE9E7]'
                    }`}
                  >
                    <AssetBlobImage
                      projectId={project.projectId}
                      assetId={a.assetId}
                      alt={a.label}
                      className="w-8 h-8 object-contain shrink-0"
                    />
                    <span className="text-xs font-bold text-[#263D45] truncate flex-1">
                      {resolveObjectTitle(ref)}
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#6E52B8] shrink-0" />}
                  </button>
                );
              })}
            </div>

            {allSelectedEnemies.length > 0 && (
              <div className="p-2.5 rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/30 space-y-1.5">
                <div className="text-[11px] font-extrabold text-[#263D45]">
                  Поведение врагов и уровни появления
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

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-[#263D45]">Эффект опасностей:</span>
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
                  className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold cursor-pointer ${
                    hazardEffect === he.id
                      ? 'bg-[#F28C69] border-[#F28C69] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {he.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderGroundAndPortalPickers = () => {
    const sortedGrounds = [...GROUND_PRESETS].sort(
      (a, b) => (b.themeId === cfg.themeId ? 1 : 0) - (a.themeId === cfg.themeId ? 1 : 0),
    );
    const sortedPortals = [...PORTAL_PRESETS].sort(
      (a, b) => (b.themeId === cfg.themeId ? 1 : 0) - (a.themeId === cfg.themeId ? 1 : 0),
    );

    return (
      <div className="space-y-4">
        {/* Ground surface */}
        <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#263D45]">
              Игровая поверхность / земля ({currentLevel.name}):
            </span>
            <span className="text-[11px] font-semibold text-[#168E86]">
              Подходит под мир «{THEME_PACKS.find((t) => t.id === cfg.themeId)?.title || cfg.themeId}»
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-[160px] overflow-y-auto pr-1">
            {sortedGrounds.map((g) => {
              const active =
                (currentLevel.groundRef || getDefaultGroundRefForTheme(cfg.themeId)) === g.ref;
              const matchesTheme = g.themeId === cfg.themeId;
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
                      : matchesTheme
                        ? 'bg-[#F3FBF9] border-[#20B5A7]/45'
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

        {/* Portal */}
        <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#263D45]">
              Финишный портал ({currentLevel.name}):
            </span>
            <span className="text-[11px] font-semibold text-[#6E52B8]">
              Точка финиша уровня
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[160px] overflow-y-auto pr-1">
            {sortedPortals.map((p) => {
              const active =
                (currentLevel.portalRef || getDefaultPortalRefForTheme(cfg.themeId)) === p.ref;
              const matchesTheme = p.themeId === cfg.themeId;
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
                      : matchesTheme
                        ? 'bg-[#FAF8FE] border-[#9679DD]/45'
                        : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  <SpriteImage
                    spriteKey={p.spriteKey}
                    alt={p.title}
                    className="w-8 h-8 rounded bg-[#162930] object-contain shrink-0"
                  />
                  <div className="text-[10px] font-bold text-[#263D45] leading-tight">{p.title}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderWorldBackgroundSection = () => (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-[#263D45]">
            Фон для «{currentLevel.name}»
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
            <span>Загрузить свой фон</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[280px] overflow-y-auto pr-1">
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
                    `Фон уровня ${safeLevelIdx + 1}`,
                    `Выбран фон «${bg.title}».`,
                  );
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
                onClick={() => updateCurrentLevel({ backgroundRef: ref }, 'Свой фон', a.label)}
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

      {renderGroundAndPortalPickers()}

      {/* Collapsible theme switcher + brightness */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          className="w-full px-4 py-2.5 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45] cursor-pointer"
        >
          <span>Дополнительные настройки: осветление фона и смена темы мира</span>
          <ChevronDown
            className={`w-4 h-4 text-[#667D82] transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
          />
        </button>
        {advancedOpen && (
          <div className="p-3.5 space-y-3 border-t border-[#EDF3F2]">
            <div className="space-y-1.5">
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

            <div className="space-y-1.5 pt-2 border-t border-[#EDF3F2]">
              <div className="text-xs font-bold text-[#263D45]">Сменить тему мира (7 миров):</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {THEME_PACKS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => requestSelectTheme(t.id)}
                    className={`p-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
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
          </div>
        )}
      </div>
    </div>
  );

  const renderDifficultySection = (basicOnly = false) => (
    <div className="space-y-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="text-xs font-bold text-[#263D45] mb-1.5">Скорость бега ({currentLevel.name})</div>
          <div className="grid grid-cols-3 gap-1.5">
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
                className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer ${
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
          <div className="grid grid-cols-3 gap-1.5">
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
                className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer ${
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
      </div>

      {!basicOnly && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-bold text-[#263D45] mb-1.5">Паттерн расстановки</div>
              <div className="grid grid-cols-3 gap-1.5">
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
                    className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer ${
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

            <div>
              <div className="text-xs font-bold text-[#263D45] mb-1.5">Плотность объектов</div>
              <div className="grid grid-cols-3 gap-1.5">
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
                    className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer ${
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7]">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                <span>Длительность уровня</span>
                <span>{currentLevel.durationSeconds} сек</span>
              </div>
              <input
                type="range"
                min={18}
                max={45}
                value={currentLevel.durationSeconds}
                onChange={(e) => updateCurrentLevel({ durationSeconds: Number(e.target.value) })}
                className="w-full accent-[#20B5A7]"
              />
            </label>

            <label className="block text-xs p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7]">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                <span>Жизни героя в игре</span>
                <span>{cfg.lives} ❤️</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                value={cfg.lives}
                onChange={(e) => updateRunner((c) => ({ ...c, lives: Number(e.target.value) }))}
                className="w-full accent-[#F28C69]"
              />
            </label>
          </div>
        </>
      )}

      {renderBalanceDiagnosticsCard()}
    </div>
  );

  const renderLevelManagerBar = () => {
    const needsMoreLevels = cfg.levels.length < 3;
    return (
      <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Менеджер уровней ({cfg.levels.length} из 3+ в кампании)
            </div>
            <p className="text-[11px] text-[#667D82]">
              {needsMoreLevels
                ? `У тебя пока ${cfg.levels.length} ур. Нажми «+ Добавить уровень», чтобы сам создать Уровень 2 и Уровень 3!`
                : 'Переключай уровни ниже, чтобы задать каждому свой фон, препятствия, врагов и темп.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handleAddLevel}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl font-bold text-xs inline-flex items-center gap-1 cursor-pointer ${
                needsMoreLevels
                  ? 'bg-[#20B5A7] hover:bg-[#168E86] text-white shadow-sm'
                  : 'bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {cfg.levels.length === 1
                  ? 'Добавить Уровень 2'
                  : cfg.levels.length === 2
                    ? 'Добавить Уровень 3'
                    : 'Добавить уровень'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDuplicateLevel}
              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-[#168E86]" />
              <span>Дублировать</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cfg.levels.map((lvl, idx) => {
            const selected = idx === safeLevelIdx;
            return (
              <div
                key={lvl.id}
                className={`rounded-xl border px-2.5 py-1.5 flex items-center gap-2 ${
                  selected ? 'bg-[#EAF8F6] border-[#20B5A7]' : 'bg-white border-[#DFE9E7]'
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
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      autoFocus
                      className="w-28 px-2 py-0.5 rounded border border-[#20B5A7] text-xs font-bold bg-white"
                    />
                    <button
                      type="submit"
                      className="px-2 py-0.5 rounded bg-[#20B5A7] text-white text-[10px] font-bold cursor-pointer"
                    >
                      OK
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onActiveLevelChange(idx);
                      }}
                      className="text-left cursor-pointer"
                    >
                      <div className="text-xs font-extrabold text-[#263D45]">
                        {idx + 1}. {lvl.name}
                      </div>
                      <div className="text-[10px] text-[#667D82]">
                        {lvl.speedPreset} · +{lvl.collectiblePoints} очк.
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingLevelId(lvl.id);
                        setRenameDraft(lvl.name);
                      }}
                      title="Переименовать уровень"
                      className="px-1.5 py-0.5 rounded bg-[#F8FBFA] border border-[#DFE9E7] text-[10px] font-bold text-[#667D82] hover:text-[#263D45] cursor-pointer"
                    >
                      ✎
                    </button>
                    {cfg.levels.length > 1 && (
                      deleteConfirmId === lvl.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteLevel(lvl.id)}
                          className="px-1.5 py-0.5 rounded bg-[#C64528] text-white text-[10px] font-bold cursor-pointer"
                        >
                          Удалить?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(lvl.id)}
                          title="Удалить уровень"
                          className="p-1 rounded text-[#9EB2B6] hover:text-[#C64528] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderLevel1AssetChecklistCard = () => {
    const plan = buildLevel1AssetPlan(project);
    const doneCount = plan.mandatoryTasks.filter((t) => t.done).length;
    const recCol = plan.recommendedCollectibles[0];
    const recObs = plan.recommendedObstacles[0];
    const recEnemy = plan.recommendedEnemies[0];
    const hasRecEnemy = Boolean(recEnemy && (currentLevel.enemyRefs ?? []).includes(recEnemy.ref));

    return (
      <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Что нужно подготовить для твоего уровня
            </div>
            <div className="text-[11px] text-[#667D82]">
              Собрано по твоему Game Brief · мир «{plan.themeTitle}»
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-xl text-xs font-extrabold tabular-nums ${
              plan.allMandatoryReady
                ? 'bg-[#EAF8F6] text-[#168E86] border border-[#20B5A7]/40'
                : 'bg-[#FFF9E8] text-[#8A6108] border border-[#F3C54A]'
            }`}
          >
            Обязательное: {doneCount} из {plan.mandatoryTasks.length}
          </span>
        </div>

        {/* Dynamic contextual guidance matching Марк */}
        <div className="p-2.5 rounded-xl bg-white border border-[#20B5A7]/30 text-xs text-[#263D45] flex items-start gap-2">
          <Sparkles className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
          <span>{plan.nextContextualHint}</span>
        </div>

        {/* Mandatory 5 tasks */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#168E86]">
            Обязательное для запуска уровня 1
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {plan.mandatoryTasks.map((task) => {
              const canQuickPickCol = task.id === 'collectible' && !task.done && recCol;
              const canQuickPickObs = task.id === 'obstacle' && !task.done && recObs;
              return (
                <div
                  key={task.id}
                  className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                    task.done
                      ? 'bg-[#EAF8F6] border-[#20B5A7]/45'
                      : 'bg-white border-[#DFE9E7]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {task.done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#168E86] shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border-2 border-[#C7D8D6] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#263D45] truncate">
                        {task.title}
                      </div>
                      <div className="text-[11px] text-[#4F686E] truncate">
                        По идее: <strong>{task.briefValue}</strong> · {task.helperText}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canQuickPickCol && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          updateCurrentLevel(
                            {
                              collectibleRefs: [recCol.ref],
                              collectibleEffect:
                                (recCol.effect as 'points' | 'bonus' | 'life' | undefined) ??
                                'points',
                            },
                            'Выбран предмет',
                            recCol.title,
                            'collector',
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#20B5A7] hover:bg-[#168E86] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Взять «{recCol.title}»
                      </button>
                    )}
                    {canQuickPickObs && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          updateCurrentLevel(
                            {
                              obstacleRefs: [recObs.ref],
                              hazardEffect: recObs.effect === 'lose_points' ? 'lose_points' : 'lose_life',
                            },
                            'Выбрано препятствие',
                            recObs.title,
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#F28C69] hover:bg-[#DC7350] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Взять «{recObs.title}»
                      </button>
                    )}
                    <span
                      className={`text-[11px] font-extrabold px-2 py-0.5 rounded-lg ${
                        task.done
                          ? 'bg-white text-[#168E86]'
                          : 'bg-[#FFF9E8] text-[#8A6108]'
                      }`}
                    >
                      {task.done ? 'Готово' : 'Нужно выбрать'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bonus tasks for fast finishers */}
        <div className="pt-2 border-t border-[#DFE9E7] space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#6E52B8]">
              Бонус для быстрых (по желанию)
            </span>
            <span className="text-[10px] text-[#667D82]">
              Не блокирует урок и не добавляет лишних ReCoins
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {plan.bonusTasks.map((bt) => (
              <div
                key={bt.id}
                className={`p-2 rounded-xl border text-[11px] flex items-start justify-between gap-2 ${
                  bt.done
                    ? 'bg-[#F5F2FC] border-[#9679DD]/50 text-[#43346D]'
                    : 'bg-white border-[#DFE9E7] text-[#4C656C]'
                }`}
              >
                <div className="flex items-start gap-1.5 min-w-0">
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      bt.done ? 'text-[#6E52B8]' : 'text-[#CBD9D7]'
                    }`}
                  />
                  <div>
                    <div className="font-bold text-[#263D45]">{bt.title}</div>
                    <div className="text-[10px] text-[#667D82]">{bt.helperText}</div>
                  </div>
                </div>
                {bt.id === 'simple_enemy' && recEnemy && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      const currentEnemies = currentLevel.enemyRefs ?? [];
                      const nextEnemies = hasRecEnemy
                        ? currentEnemies.filter((r) => r !== recEnemy.ref)
                        : [...currentEnemies, recEnemy.ref];
                      updateCurrentLevel(
                        {
                          enemyRefs: nextEnemies,
                          enemyBehavior: recEnemy.behavior ?? 'patrol',
                        },
                        hasRecEnemy ? 'Бонусный враг убран' : 'Добавлен бонусный враг',
                        recEnemy.title,
                      );
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer ${
                      hasRecEnemy
                        ? 'bg-[#6E52B8] text-white'
                        : 'bg-[#F5F2FC] border border-[#9679DD]/40 text-[#6E52B8]'
                    }`}
                  >
                    {hasRecEnemy ? 'Убрать врага' : `+ ${recEnemy.title}`}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Mode: Lesson 2 Basic (Simplified 2D Platformer Tilemap Editor + Advanced Auto-Runner / World Drawer) */}
      {mode === 'lesson2-basic' && (
        <div className="space-y-4">
          {currentLevel.gameplayMode === 'platformer' ? (
            <div className="space-y-3">
              <TilemapEditor
                project={project}
                level={currentLevel}
                levelIndex={safeLevelIdx}
                onUpdateLevel={(patch, label, detail) => updateCurrentLevel(patch, label, detail)}
                onUpdateLives={(lives) => updateRunner((c) => ({ ...c, lives }))}
                onUploadCustomTile={handleUploadCustomTile}
                simplifiedLesson2
                lesson2Focus={lesson2Stage}
              />

              {renderAlphaWarningBanner()}

              <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((v) => !v)}
                  className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4C656C] cursor-pointer"
                >
                  <span>Дополнительные настройки (фон неба, портал и режим авто-раннер)</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#667D82] transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {advancedOpen && (
                  <div className="p-4 border-t border-[#EDF3F2] space-y-4">
                    <div className="p-3 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2.5">
                      <div className="text-xs font-extrabold text-[#263D45]">
                        Механика уровня:
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSwitchGameplayMode('platformer')}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border bg-[#20B5A7] border-[#20B5A7] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          2D-платформер
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSwitchGameplayMode('auto-runner')}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Авто-раннер (классика)
                        </button>
                      </div>
                    </div>
                    {renderWorldBackgroundSection()}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2.5">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Механика уровня:
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSwitchGameplayMode('platformer')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7] text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Переключить в 2D-платформер
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchGameplayMode('auto-runner')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border bg-[#263D45] border-[#263D45] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Авто-раннер (классика)
                  </button>
                </div>
              </div>
              {renderLevel1AssetChecklistCard()}
              {renderCollectiblesSection(true)}
              <div className="pt-3 border-t border-[#EDF3F2]">{renderObstaclesSection(false)}</div>
              {renderGroundAndPortalPickers()}
              <div className="pt-3 border-t border-[#EDF3F2]">{renderDifficultySection(true)}</div>

              {renderAlphaWarningBanner()}

              <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((v) => !v)}
                  className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45] cursor-pointer"
                >
                  <span>Дополнительные настройки (плотность, паттерн, бонусный враг и свои PNG)</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#667D82] transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {advancedOpen && (
                  <div className="p-4 space-y-4 border-t border-[#EDF3F2]">
                    {renderDifficultySection(false)}
                    {renderObstaclesSection(true, false)}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {renderCustomObjectBox('collectible')}
                      {renderCustomObjectBox('hazard')}
                      {renderCustomObjectBox('enemy')}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode: Lesson 3 Full Campaign (Levels 1-3, World, Collectibles, Hazards, Enemies, Difficulty, Balance) */}
      {mode === 'lesson3-full' && (
        <div className="space-y-4">
          {renderLevelManagerBar()}

          <div className="p-3 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#263D45]">
              Механика уровня «{currentLevel.name}»:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSwitchGameplayMode('platformer')}
                className={`min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-extrabold cursor-pointer whitespace-nowrap shrink-0 ${
                  currentLevel.gameplayMode === 'platformer'
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : 'bg-white border-[#DFE9E7] text-[#263D45]'
                }`}
              >
                2D-платформер
              </button>
              <button
                type="button"
                onClick={() => handleSwitchGameplayMode('auto-runner')}
                className={`min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  currentLevel.gameplayMode !== 'platformer'
                    ? 'bg-[#263D45] border-[#263D45] text-white'
                    : 'bg-white border-[#DFE9E7] text-[#4C656C]'
                }`}
              >
                Авто-раннер
              </button>
            </div>
          </div>

          {currentLevel.gameplayMode === 'platformer' ? (
            <div className="space-y-4">
              <TilemapEditor
                project={project}
                level={currentLevel}
                levelIndex={safeLevelIdx}
                onUpdateLevel={(patch, label, detail) => updateCurrentLevel(patch, label, detail)}
                onUpdateLives={(lives) => updateRunner((c) => ({ ...c, lives }))}
                onUploadCustomTile={handleUploadCustomTile}
              />
              {renderAlphaWarningBanner()}
              <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-4">
                {renderWorldBackgroundSection()}
                {includeRulesInLesson3 && (
                  <div className="pt-3 border-t border-[#EDF3F2]">
                    <GameRulesStep compact project={project} onUpdateProject={onUpdateProject} />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Focused workspace sub-tabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'world', label: '1. Фон, земля и портал', icon: Mountain },
                    { id: 'objects', label: '2. Предметы, опасности и враги', icon: ShieldAlert },
                    { id: 'difficulty', label: '3. Сложность и баланс', icon: Layers },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = lesson3Tab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setLesson3Tab(tab.id);
                      }}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-xs'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-4">
                {lesson3Tab === 'world' && renderWorldBackgroundSection()}
                {lesson3Tab === 'objects' && (
                  <div className="space-y-4">
                    {renderCollectiblesSection(false)}
                    <div className="pt-3 border-t border-[#EDF3F2]">{renderObstaclesSection(true)}</div>
                    {renderAlphaWarningBanner()}
                    <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setAdvancedOpen((v) => !v)}
                        className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45] cursor-pointer"
                      >
                        <span>Дополнительные настройки: создать свой предмет, опасность или врага</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#667D82] transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {advancedOpen && (
                        <div className="p-3 space-y-2.5 border-t border-[#DFE9E7] bg-white">
                          {renderCustomObjectBox('collectible')}
                          {renderCustomObjectBox('hazard')}
                          {renderCustomObjectBox('enemy')}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {lesson3Tab === 'difficulty' && (
                  <div className="space-y-4">
                    {renderDifficultySection(false)}
                    {includeRulesInLesson3 && (
                      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setRulesOpen((v) => !v)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45] cursor-pointer"
                        >
                          <span>Дополнительные настройки: цели и бонусы для каждого уровня</span>
                          <ChevronDown
                            className={`w-4 h-4 text-[#667D82] transition-transform ${rulesOpen ? 'rotate-180' : ''}`}
                          />
                        </button>
                        {rulesOpen && (
                          <div className="p-4 border-t border-[#DFE9E7] bg-white">
                            <GameRulesStep
                              compact
                              project={project}
                              onUpdateProject={onUpdateProject}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Single-section modes for GameBuilderView parity */}
      {mode === 'builder-backgrounds' && renderWorldBackgroundSection()}

      {mode === 'builder-collectibles' && (
        <div className="space-y-4">
          {renderCollectiblesSection(false)}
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
          {renderAlphaWarningBanner()}
          {renderCustomObjectBox('collectible')}
        </div>
      )}

      {mode === 'builder-obstacles' && (
        <div className="space-y-4">
          {renderObstaclesSection(true)}
          {renderAlphaWarningBanner()}
          {renderCustomObjectBox('hazard')}
          {renderCustomObjectBox('enemy')}
        </div>
      )}

      {mode === 'builder-levels' && (
        <div className="space-y-4">
          {renderDifficultySection(false)}
          <div className="pt-4 border-t border-[#EDF3F2]">
            <GameRulesStep compact project={project} onUpdateProject={onUpdateProject} />
          </div>
        </div>
      )}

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

      <WhiteBgRemoverModal
        isOpen={whiteBgOpen}
        sourceFile={pendingRawAsset?.file ?? null}
        title="Удалить белый фон у объекта"
        onClose={() => setWhiteBgOpen(false)}
        onApply={async (cleanedFile) => {
          const purpose = pendingRawAsset?.purpose ?? 'collectible';
          setWhiteBgOpen(false);
          setAlphaWarning(null);
          setPendingRawAsset(null);
          await commitUploadedAsset(cleanedFile, purpose);
        }}
      />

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
