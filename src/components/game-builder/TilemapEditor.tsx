import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Eraser,
  Flag,
  HelpCircle,
  Paintbrush,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PORTAL_PRESETS,
  TILE_PRESETS,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
  type TilePresetMeta,
} from '../../assets/starterLibrary';
import { buildDefaultPlatformerTilemap } from '../../storage/projectFactory';
import type {
  AssetPurpose,
  PlatformerDifficultyPreset,
  Project,
  RunnerLevelConfig,
  TileCategory,
  TilemapCell,
  TilemapLevelData,
} from '../../types/project';
import {
  PLATFORMER_PRESETS,
  analyzePlatformerPassability,
} from '../../utils/platformerPassability';
import { soundFx } from '../../utils/soundFx';
import { AssetBlobImage } from '../common/SpriteImage';

interface TilemapEditorProps {
  project: Project;
  level: RunnerLevelConfig;
  levelIndex: number;
  onUpdateLevel: (
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
  ) => void;
  onUpdateLives?: (lives: number) => void;
  onUploadCustomTile?: (file: File, category: TileCategory) => Promise<string | null>;
  simplifiedLesson2?: boolean;
  lesson2Focus?: 'level-build' | 'items-hazards' | 'finish-play';
}

type EditorTool = 'paint' | 'erase' | 'spawn' | 'portal';

const CATEGORY_TABS: Array<{ id: TileCategory; label: string }> = [
  { id: 'surface', label: 'Поверхность' },
  { id: 'platform', label: 'Платформы' },
  { id: 'decor', label: 'Декор' },
  { id: 'object', label: 'Объекты' },
];

const ZOOM_LEVELS = [
  { id: 0.75, label: '75%', cellPx: 28 },
  { id: 1, label: '100%', cellPx: 36 },
  { id: 1.25, label: '125%', cellPx: 44 },
] as const;

function resolveTileKind(cell: Pick<TilemapCell, 'ref' | 'category' | 'kind'>): NonNullable<TilemapCell['kind']> {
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

function purposeMatchesCategory(purpose: AssetPurpose, category: TileCategory): boolean {
  if (category === 'surface' || category === 'platform') {
    return purpose === 'other' || purpose === 'obstacle';
  }
  if (category === 'decor') return purpose === 'other';
  return purpose === 'collectible' || purpose === 'obstacle' || purpose === 'hazard' || purpose === 'enemy';
}

function assetPurposeToKind(purpose: AssetPurpose, category: TileCategory): NonNullable<TilemapCell['kind']> {
  if (category === 'surface' || category === 'platform') return 'solid';
  if (category === 'decor') return 'decor';
  if (purpose === 'collectible') return 'collectible';
  if (purpose === 'enemy') return 'enemy';
  if (purpose === 'obstacle' || purpose === 'hazard') return 'hazard';
  return 'collectible';
}

export function TilemapEditor({
  project,
  level,
  levelIndex,
  onUpdateLevel,
  onUpdateLives,
  onUploadCustomTile,
  simplifiedLesson2 = false,
  lesson2Focus,
}: TilemapEditorProps) {
  const tilemap: TilemapLevelData = useMemo(
    () => level.tilemap || buildDefaultPlatformerTilemap(level.themeId, 'easy'),
    [level.tilemap, level.themeId],
  );

  const [activeTool, setActiveTool] = useState<EditorTool>('paint');
  const [activeCategory, setActiveCategory] = useState<TileCategory>(() =>
    simplifiedLesson2 && lesson2Focus === 'items-hazards' ? 'object' : 'surface',
  );
  const [selectedBrush, setSelectedBrush] = useState<{
    ref: string;
    category: TileCategory;
    kind: NonNullable<TilemapCell['kind']>;
    title: string;
    brushSpanCols?: number;
  }>(() => {
    const first =
      simplifiedLesson2 && lesson2Focus === 'items-hazards'
        ? TILE_PRESETS.find((t) => t.category === 'object' && t.kind === 'collectible') ?? TILE_PRESETS[0]
        : TILE_PRESETS[0];
    return {
      ref: first.ref,
      category: first.category,
      kind: first.kind,
      title: first.title,
      brushSpanCols: first.brushSpanCols,
    };
  });

  const [zoomScale, setZoomScale] = useState<0.75 | 1 | 1.25>(1);
  const [undoStack, setUndoStack] = useState<TilemapLevelData[]>([]);
  const [redoStack, setRedoStack] = useState<TilemapLevelData[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [presetThumbs, setPresetThumbs] = useState<Record<string, string>>({});
  const [uploadingTile, setUploadingTile] = useState(false);
  const [bonusPaletteOpen, setBonusPaletteOpen] = useState(false);
  const [advancedToolsOpen, setAdvancedToolsOpen] = useState(false);

  useEffect(() => {
    if (!simplifiedLesson2) return;
    if (lesson2Focus === 'items-hazards') {
      setActiveCategory('object');
      const coin = TILE_PRESETS.find((t) => t.category === 'object' && t.kind === 'collectible');
      if (coin) {
        setSelectedBrush({
          ref: coin.ref,
          category: coin.category,
          kind: coin.kind,
          title: coin.title,
          brushSpanCols: coin.brushSpanCols,
        });
        setActiveTool('paint');
      }
    } else if (lesson2Focus === 'level-build') {
      setActiveCategory('platform');
      const plat = TILE_PRESETS.find((t) => t.category === 'platform');
      if (plat) {
        setSelectedBrush({
          ref: plat.ref,
          category: plat.category,
          kind: plat.kind,
          title: plat.title,
          brushSpanCols: plat.brushSpanCols,
        });
        setActiveTool('paint');
      }
    }
  }, [simplifiedLesson2, lesson2Focus]);

  const isDraggingRef = useRef(false);
  const dragModeRef = useRef<'paint' | 'erase' | null>(null);
  const strokeSnapshotPushedRef = useRef(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const cellPx = ZOOM_LEVELS.find((z) => z.id === zoomScale)?.cellPx || 36;

  // Load high-res thumbnails for palette items, hero, portal, and placed cells
  useEffect(() => {
    let active = true;
    const refs = Array.from(
      new Set([
        ...TILE_PRESETS.map((t) => t.ref),
        ...tilemap.cells.map((c) => c.ref),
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
  }, [tilemap.cells, project.runnerGame.character.poses.idle, level.portalRef]);

  // Global pointerup stops painting cleanly
  useEffect(() => {
    const handleUp = () => {
      isDraggingRef.current = false;
      dragModeRef.current = null;
      strokeSnapshotPushedRef.current = false;
    };
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, []);

  const cellMap = useMemo(() => {
    const map = new Map<string, TilemapCell>();
    for (const c of tilemap.cells) {
      map.set(`${c.col},${c.row}`, c);
    }
    return map;
  }, [tilemap.cells]);

  const passability = useMemo(
    () => analyzePlatformerPassability(tilemap, level),
    [tilemap, level],
  );

  const commitTilemapChange = (
    nextTilemap: TilemapLevelData,
    pushHistory = true,
    eventLabel?: string,
    eventDetail?: string,
  ) => {
    if (pushHistory) {
      setUndoStack((prev) => [...prev.slice(-24), tilemap]);
      setRedoStack([]);
    }
    const placedCols = Array.from(
      new Set(
        nextTilemap.cells
          .filter((c) => resolveTileKind(c) === 'collectible')
          .map((c) => c.ref),
      ),
    );
    const placedObs = Array.from(
      new Set(
        nextTilemap.cells
          .filter((c) => resolveTileKind(c) === 'hazard')
          .map((c) => c.ref),
      ),
    );
    const placedEnemies = Array.from(
      new Set(
        nextTilemap.cells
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
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    soundFx.playClick();
    const prevMap = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, tilemap]);
    commitTilemapChange(prevMap, false);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    soundFx.playClick();
    const nextMap = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, tilemap]);
    commitTilemapChange(nextMap, false);
  };

  const applyCellAction = (
    col: number,
    row: number,
    modeOverride?: 'paint' | 'erase',
    isInitialDown = false,
  ) => {
    if (col < 0 || col >= tilemap.cols || row < 0 || row >= tilemap.rows) return;
    const effectiveTool: EditorTool = modeOverride || activeTool;

    if (effectiveTool === 'spawn') {
      if (tilemap.spawn.col === col && tilemap.spawn.row === row) return;
      soundFx.playClick();
      const cleaned = tilemap.cells.filter((c) => !(c.col === col && c.row === row));
      commitTilemapChange(
        { ...tilemap, cells: cleaned, spawn: { col, row } },
        true,
        'Перенесён старт героя',
        `Уровень ${levelIndex + 1}: старт (${col + 1}, ${row + 1}).`,
      );
      return;
    }

    if (effectiveTool === 'portal') {
      if (tilemap.portal.col === col && tilemap.portal.row === row) return;
      soundFx.playClick();
      const cleaned = tilemap.cells.filter((c) => !(c.col === col && c.row === row));
      commitTilemapChange(
        { ...tilemap, cells: cleaned, portal: { col, row } },
        true,
        'Перенесён портал финиша',
        `Уровень ${levelIndex + 1}: финиш (${col + 1}, ${row + 1}).`,
      );
      return;
    }

    const pushHistoryOnce = !strokeSnapshotPushedRef.current;
    strokeSnapshotPushedRef.current = true;

    if (effectiveTool === 'erase') {
      if (!cellMap.has(`${col},${row}`)) return;
      const nextCells = tilemap.cells.filter((c) => !(c.col === col && c.row === row));
      commitTilemapChange({ ...tilemap, cells: nextCells }, pushHistoryOnce);
      return;
    }

    // Paint tool
    const span = isInitialDown && selectedBrush.brushSpanCols ? selectedBrush.brushSpanCols : 1;
    const targetCols: number[] = [];
    for (let s = 0; s < span; s++) {
      if (col + s < tilemap.cols) targetCols.push(col + s);
    }

    let changed = false;
    const nextCells = tilemap.cells.filter((c) => {
      if (c.row === row && targetCols.includes(c.col)) {
        return false;
      }
      return true;
    });

    for (const tc of targetCols) {
      if (
        (tc === tilemap.spawn.col && row === tilemap.spawn.row) ||
        (tc === tilemap.portal.col && row === tilemap.portal.row)
      ) {
        continue;
      }
      const prev = cellMap.get(`${tc},${row}`);
      if (!prev || prev.ref !== selectedBrush.ref || resolveTileKind(prev) !== selectedBrush.kind) {
        changed = true;
      }
      nextCells.push({
        col: tc,
        row,
        ref: selectedBrush.ref,
        category: selectedBrush.category,
        kind: selectedBrush.kind,
      });
    }

    if (!changed && nextCells.length === tilemap.cells.length) return;
    commitTilemapChange({ ...tilemap, cells: nextCells }, pushHistoryOnce);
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

  const handleResetTemplate = () => {
    soundFx.playSuccess();
    const preset = tilemap.difficultyPreset || 'easy';
    const nextMap = buildDefaultPlatformerTilemap(level.themeId, preset, {
      collectibleRef: level.collectibleRefs[0],
      hazardRef: level.obstacleRefs[0],
      enemyRef: level.enemyRefs?.[0],
    });
    commitTilemapChange(
      nextMap,
      true,
      'Загружен стартовый шаблон уровня',
      `Уровень ${levelIndex + 1} восстановлен по шаблону (${preset}).`,
    );
  };

  const handleClearLevel = () => {
    soundFx.playClick();
    // Leave minimal spawn pad so level isn't broken immediately, or truly minimal floor
    const { topRef } = buildDefaultPlatformerTilemap(level.themeId, 'easy').cells.find(
      (c) => c.row === 10,
    )
      ? { topRef: buildDefaultPlatformerTilemap(level.themeId, 'easy').cells.find((c) => c.row === 10)!.ref }
      : { topRef: 'preset:tile:grass' };
    const starterPad: TilemapCell[] = [
      { col: 1, row: 10, ref: topRef, category: 'surface', kind: 'solid' },
      { col: 2, row: 10, ref: topRef, category: 'surface', kind: 'solid' },
      { col: 3, row: 10, ref: topRef, category: 'surface', kind: 'solid' },
      { col: 43, row: 10, ref: topRef, category: 'surface', kind: 'solid' },
      { col: 44, row: 10, ref: topRef, category: 'surface', kind: 'solid' },
      { col: 45, row: 10, ref: topRef, category: 'surface', kind: 'solid' },
    ];
    commitTilemapChange(
      {
        ...tilemap,
        cells: starterPad,
        spawn: { col: 2, row: 9 },
        portal: { col: 44, row: 9 },
      },
      true,
      'Уровень очищен',
      'Оставлены только стартовая и финишная площадки.',
    );
    setConfirmClear(false);
  };

  const handleCustomUpload = async (file: File) => {
    if (!onUploadCustomTile || !file.type.startsWith('image/')) return;
    setUploadingTile(true);
    try {
      const ref = await onUploadCustomTile(file, activeCategory);
      if (ref) {
        const cleanTitle = file.name.replace(/\.[^.]+$/, '') || 'Свой спрайт';
        const kind: NonNullable<TilemapCell['kind']> =
          activeCategory === 'surface' || activeCategory === 'platform'
            ? 'solid'
            : activeCategory === 'decor'
              ? 'decor'
              : 'collectible';
        setSelectedBrush({
          ref,
          category: activeCategory,
          kind,
          title: cleanTitle,
        });
        setActiveTool('paint');
      }
    } finally {
      setUploadingTile(false);
    }
  };

  const categoryPresets: TilePresetMeta[] = useMemo(() => {
    const base = TILE_PRESETS.filter((t) => t.category === activeCategory);
    if (!simplifiedLesson2) return base;
    if (activeCategory === 'object') {
      return base.filter((t) => t.kind === 'collectible' || t.kind === 'hazard');
    }
    return base;
  }, [activeCategory, simplifiedLesson2]);

  const bonusLesson2Presets: TilePresetMeta[] = useMemo(
    () =>
      TILE_PRESETS.filter(
        (t) =>
          t.category === 'decor' ||
          t.kind === 'enemy' ||
          t.kind === 'spring' ||
          t.kind === 'checkpoint',
      ),
    [],
  );

  const customCategoryAssets = useMemo(
    () => project.assets.filter((a) => purposeMatchesCategory(a.purpose, activeCategory)),
    [project.assets, activeCategory],
  );

  const resolveThumb = (ref: string) =>
    presetThumbs[ref] || (ref.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : '');

  const renderTileVisual = (ref: string, alt: string, className: string) => {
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
    return <img src={resolveThumb(ref)} alt={alt} className={className} />;
  };

  const heroIdleRef = project.runnerGame.character.poses.idle;
  const portalRef = level.portalRef || PORTAL_PRESETS[0].ref;
  const currentFps = tilemap.animFps ?? project.runnerGame.character.runVideoMeta?.fps ?? 10;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'paint', label: 'Рисовать', icon: Paintbrush },
              { id: 'erase', label: 'Ластик', icon: Eraser },
              { id: 'spawn', label: 'Старт героя', icon: Compass },
              { id: 'portal', label: 'Портал финиша', icon: Flag },
            ] as const
          ).map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveTool(tool.id);
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? tool.id === 'erase'
                      ? 'bg-[#FFF0EC] border-[#F28C69] text-[#B54325]'
                      : 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] disabled:opacity-40 text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            title="Отменить последнее действие"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Отменить</span>
          </button>

          {!simplifiedLesson2 && (
            <>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] disabled:opacity-40 text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title="Повторить действие"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center border border-[#DFE9E7] rounded-xl overflow-hidden bg-[#F8FBFA]">
                {ZOOM_LEVELS.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setZoomScale(z.id)}
                    className={`min-h-[34px] px-2.5 text-[11px] font-bold cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                      zoomScale === z.id
                        ? 'bg-[#263D45] text-white'
                        : 'text-[#4C656C] hover:bg-[#EAF8F6]'
                    }`}
                  >
                    {z.id === 0.75 ? (
                      <span className="inline-flex items-center gap-0.5">
                        <ZoomOut className="w-3 h-3" />
                        {z.label}
                      </span>
                    ) : z.id === 1.25 ? (
                      <span className="inline-flex items-center gap-0.5">
                        <ZoomIn className="w-3 h-3" />
                        {z.label}
                      </span>
                    ) : (
                      z.label
                    )}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleResetTemplate}
                className="min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#EAF8F6] text-xs font-bold text-[#168E86] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Шаблон</span>
              </button>

              {confirmClear ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleClearLevel}
                    className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F25C54] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Точно очистить
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#4C656C] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Отмена
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#F28C69] text-xs font-bold text-[#B54325] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Очистить</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Main Editor Workspace: Scrollable Grid + Palette */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
        {/* Horizontal Tilemap Canvas */}
        <div className="rounded-2xl border border-[#DFE9E7] bg-white p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4C656C]">
            <div>
              <strong className="text-[#263D45]">Сетка уровня</strong>{' '}
              <span className="tabular-nums">
                ({tilemap.cols} × {tilemap.rows} кл.)
              </span>{' '}
              · ЛКМ — поставить · ПКМ или «Ластик» — стереть
            </div>
            <div className="text-[11px] font-bold text-[#168E86] tabular-nums">
              Кисть:{' '}
              {activeTool === 'erase'
                ? 'Ластик'
                : activeTool === 'spawn'
                  ? 'Старт героя'
                  : activeTool === 'portal'
                    ? 'Портал финиша'
                    : selectedBrush.title}
            </div>
          </div>

          <div
            className="overflow-x-auto rounded-xl border border-[#CBDAD8] bg-[#E8F4F8] select-none touch-pan-x"
            onContextMenu={(e) => e.preventDefault()}
          >
            <div
              className="relative grid"
              style={{
                width: `${tilemap.cols * cellPx}px`,
                height: `${tilemap.rows * cellPx}px`,
                gridTemplateColumns: `repeat(${tilemap.cols}, ${cellPx}px)`,
                gridTemplateRows: `repeat(${tilemap.rows}, ${cellPx}px)`,
                backgroundImage:
                  'linear-gradient(180deg, #DFF0F8 0%, #EFF8F5 76%, #D6E7DC 100%)',
              }}
            >
              {Array.from({ length: tilemap.rows }).map((_, row) =>
                Array.from({ length: tilemap.cols }).map((__, col) => {
                  const cell = cellMap.get(`${col},${row}`);
                  const isSpawn = tilemap.spawn.col === col && tilemap.spawn.row === row;
                  const isPortal = tilemap.portal.col === col && tilemap.portal.row === row;
                  const kind = cell ? resolveTileKind(cell) : null;

                  return (
                    <div
                      key={`${col}-${row}`}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        const rightBtn = e.button === 2;
                        const mode = rightBtn ? 'erase' : activeTool === 'erase' ? 'erase' : 'paint';
                        isDraggingRef.current = true;
                        dragModeRef.current = activeTool === 'spawn' || activeTool === 'portal' ? null : mode;
                        strokeSnapshotPushedRef.current = false;
                        applyCellAction(col, row, rightBtn ? 'erase' : undefined, true);
                      }}
                      onPointerEnter={() => {
                        if (!isDraggingRef.current || !dragModeRef.current) return;
                        applyCellAction(col, row, dragModeRef.current, false);
                      }}
                      className={`relative border-r border-b border-[#263D45]/10 cursor-crosshair transition-colors ${
                        row >= 10 ? 'bg-[#263D45]/[0.03]' : ''
                      } hover:bg-[#20B5A7]/18`}
                      style={{ width: `${cellPx}px`, height: `${cellPx}px` }}
                    >
                      {cell && (
                        <div
                          className={`w-full h-full flex items-center justify-center ${
                            kind === 'solid' ? '' : 'p-0.5'
                          }`}
                        >
                          {renderTileVisual(
                            cell.ref,
                            cell.ref,
                            kind === 'solid'
                              ? 'w-full h-full object-cover pointer-events-none'
                              : 'w-full h-full object-contain pointer-events-none',
                          )}
                        </div>
                      )}

                      {isSpawn && (
                        <div className="absolute inset-0 bg-[#20B5A7]/22 border-2 border-[#168E86] flex items-center justify-center pointer-events-none">
                          {renderTileVisual(
                            heroIdleRef,
                            'Старт',
                            'w-[85%] h-[85%] object-contain',
                          )}
                          <span className="absolute -top-0.5 left-0 right-0 text-center text-[8px] font-extrabold bg-[#168E86] text-white leading-tight">
                            СТАРТ
                          </span>
                        </div>
                      )}

                      {isPortal && (
                        <div className="absolute inset-0 bg-[#F3C54A]/25 border-2 border-[#D98B14] flex items-center justify-center pointer-events-none">
                          {renderTileVisual(
                            portalRef,
                            'Финиш',
                            'w-[85%] h-[85%] object-contain',
                          )}
                          <span className="absolute -top-0.5 left-0 right-0 text-center text-[8px] font-extrabold bg-[#D98B14] text-white leading-tight">
                            ФИНИШ
                          </span>
                        </div>
                      )}
                    </div>
                  );
                }),
              )}
            </div>
          </div>
        </div>

        {/* Categorized Tile Palette + Upload */}
        <div className="rounded-2xl border border-[#DFE9E7] bg-white p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#263D45]">Палитра элементов</span>
            {!simplifiedLesson2 && onUploadCustomTile && (
              <>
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
                  className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#EAF8F6] hover:bg-[#D8F2EE] text-[#116E67] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3 h-3" />
                  <span>{uploadingTile ? 'Загрузка...' : 'Свой PNG'}</span>
                </button>
              </>
            )}
          </div>

          <div className={simplifiedLesson2 ? 'grid grid-cols-3 gap-1.5' : 'grid grid-cols-2 gap-1.5'}>
            {CATEGORY_TABS.filter((cat) => !simplifiedLesson2 || cat.id !== 'decor').map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveCategory(cat.id);
                }}
                className={`min-h-[34px] px-2 py-1 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeCategory === cat.id
                    ? 'bg-[#263D45] border-[#263D45] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                {simplifiedLesson2 && cat.id === 'surface'
                  ? 'Земля'
                  : simplifiedLesson2 && cat.id === 'object'
                    ? 'Монеты/шипы'
                    : cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5 max-h-[310px] overflow-y-auto pr-0.5">
            {categoryPresets.map((item) => {
              const selected = activeTool === 'paint' && selectedBrush.ref === item.ref;
              return (
                <button
                  key={item.ref}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setSelectedBrush({
                      ref: item.ref,
                      category: item.category,
                      kind: item.kind,
                      title: item.title,
                      brushSpanCols: item.brushSpanCols,
                    });
                    setActiveTool('paint');
                  }}
                  className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                    selected
                      ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  {renderTileVisual(item.ref, item.title, 'w-8 h-8 object-contain shrink-0 rounded')}
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold text-[#263D45] leading-tight line-clamp-2">
                      {item.title}
                    </div>
                    {item.brushSpanCols && item.brushSpanCols > 1 && (
                      <div className="text-[9px] text-[#667D82] tabular-nums">
                        {item.brushSpanCols} кл.
                      </div>
                    )}
                  </div>
                </button>
              );
            })}

            {customCategoryAssets.map((asset) => {
              const ref = `blob:${asset.assetId}`;
              const kind = assetPurposeToKind(asset.purpose, activeCategory);
              const selected = activeTool === 'paint' && selectedBrush.ref === ref;
              return (
                <button
                  key={asset.assetId}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setSelectedBrush({
                      ref,
                      category: activeCategory,
                      kind,
                      title: asset.label,
                    });
                    setActiveTool('paint');
                  }}
                  className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                    selected
                      ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  {renderTileVisual(ref, asset.label, 'w-8 h-8 object-contain shrink-0 rounded')}
                  <div className="text-[11px] font-bold text-[#263D45] leading-tight line-clamp-2 flex-1">
                    {asset.label}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Balance Controls + Passability Diagnostic (or Lesson 2 Simplified Collapsible Bonus & Advanced) */}
      {simplifiedLesson2 ? (
        <div className="space-y-3">
          {/* Compact Passability Status Card */}
          <div
            className={`p-3.5 rounded-2xl border space-y-2 ${
              passability.status === 'passable'
                ? 'bg-[#F4FBF9] border-[#A7E3DA]'
                : passability.status === 'risky'
                  ? 'bg-[#FFFBF0] border-[#F3C54A]'
                  : 'bg-[#FFF4F2] border-[#F28C69]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {passability.status === 'passable' ? (
                  <CheckCircle2 className="w-5 h-5 text-[#168E86] shrink-0" />
                ) : passability.status === 'risky' ? (
                  <HelpCircle className="w-5 h-5 text-[#C58610] shrink-0" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-[#C64528] shrink-0" />
                )}
                <div>
                  <div className="text-xs sm:text-sm font-display font-extrabold text-[#263D45]">
                    Проверка уровня: {passability.label}
                  </div>
                  <div className="text-xs text-[#4C656C]">{passability.summary}</div>
                </div>
              </div>
              <div className="text-[11px] font-bold text-[#263D45] tabular-nums shrink-0">
                Предметы: {passability.stats.collectibleCount} · Преграды: {passability.stats.hazardCount + passability.stats.enemyCount}
              </div>
            </div>

            {passability.issues.length > 0 && (
              <ul className="space-y-1 text-xs text-[#8E351B] font-semibold">
                {passability.issues.map((issue, idx) => (
                  <li key={idx}>• {issue}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Collapsible Bonus Items (Decor, Enemies, Springs, Checkpoints, Custom PNG) */}
          <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setBonusPaletteOpen((v) => !v)}
              className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#6E52B8] cursor-pointer"
            >
              <span>Бонусные задания (декор, пружины, флаги, враги и свои PNG)</span>
              <span className="text-[11px] font-bold">{bonusPaletteOpen ? 'Скрыть ▲' : 'Открыть ▼'}</span>
            </button>
            {bonusPaletteOpen && (
              <div className="p-4 border-t border-[#EDF3F2] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#667D82]">
                    Нажми на элемент, чтобы рисовать им на сетке уровня.
                  </span>
                  {onUploadCustomTile && (
                    <>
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
                        className="min-h-[34px] px-3 py-1 rounded-xl bg-[#EAF8F6] hover:bg-[#D8F2EE] text-[#116E67] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingTile ? 'Загрузка...' : 'Загрузить свой PNG'}</span>
                      </button>
                    </>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {bonusLesson2Presets.map((item) => {
                    const selected = activeTool === 'paint' && selectedBrush.ref === item.ref;
                    return (
                      <button
                        key={item.ref}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setSelectedBrush({
                            ref: item.ref,
                            category: item.category,
                            kind: item.kind,
                            title: item.title,
                            brushSpanCols: item.brushSpanCols,
                          });
                          setActiveTool('paint');
                        }}
                        className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                          selected
                            ? 'bg-[#F5F2FC] border-[#9679DD] ring-1 ring-[#9679DD]/40'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#9679DD]'
                        }`}
                      >
                        {renderTileVisual(item.ref, item.title, 'w-7 h-7 object-contain shrink-0 rounded')}
                        <span className="text-[11px] font-bold text-[#263D45] leading-tight line-clamp-2">
                          {item.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Advanced Editor Controls (Template, Clear, Zoom, Raw Physics) */}
          <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setAdvancedToolsOpen((v) => !v)}
              className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4C656C] cursor-pointer"
            >
              <span>Дополнительные настройки (масштаб сетки, шаблон, скорость и прыжок)</span>
              <span className="text-[11px] font-bold">{advancedToolsOpen ? 'Скрыть ▲' : 'Открыть ▼'}</span>
            </button>
            {advancedToolsOpen && (
              <div className="p-4 border-t border-[#EDF3F2] space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center border border-[#DFE9E7] rounded-xl overflow-hidden bg-[#F8FBFA]">
                    {ZOOM_LEVELS.map((z) => (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => setZoomScale(z.id)}
                        className={`min-h-[34px] px-2.5 text-[11px] font-bold cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                          zoomScale === z.id
                            ? 'bg-[#263D45] text-white'
                            : 'text-[#4C656C] hover:bg-[#EAF8F6]'
                        }`}
                      >
                        {z.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleResetTemplate}
                    className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#EAF8F6] text-xs font-bold text-[#168E86] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Вернуть шаблон</span>
                  </button>
                  {confirmClear ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleClearLevel}
                        className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#F25C54] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Точно очистить
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#4C656C] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Отмена
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#F28C69] text-xs font-bold text-[#B54325] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Очистить</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1 block">
                    <div className="flex justify-between font-semibold text-[#263D45]">
                      <span>Скорость бега</span>
                      <span className="tabular-nums text-[#168E86]">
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
                    <div className="flex justify-between font-semibold text-[#263D45]">
                      <span>Сила прыжка</span>
                      <span className="tabular-nums text-[#168E86]">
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
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Physics & Balance Controls */}
        <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[#263D45]">
              Баланс движения и прыжка
            </div>
            <div className="flex items-center gap-1.5">
              {(['easy', 'medium', 'hard'] as const).map((pid) => {
                const p = PLATFORMER_PRESETS[pid];
                const active = (tilemap.difficultyPreset || 'easy') === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => applyDifficultyPreset(pid)}
                    className={`min-h-[30px] px-2.5 py-1 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <div className="flex justify-between font-semibold text-[#263D45]">
                <span>Скорость бега</span>
                <span className="tabular-nums text-[#168E86]">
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
              <div className="flex justify-between font-semibold text-[#263D45]">
                <span>Сила прыжка</span>
                <span className="tabular-nums text-[#168E86]">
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
              <div className="flex justify-between font-semibold text-[#263D45]">
                <span>Скорость анимации бега</span>
                <span className="tabular-nums text-[#168E86]">{currentFps} к/с</span>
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

            {onUpdateLives && (
              <div className="space-y-1">
                <div className="flex justify-between font-semibold text-[#263D45]">
                  <span>Жизни героя</span>
                  <span className="tabular-nums text-[#168E86]">{project.runnerGame.lives}</span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => onUpdateLives(lv)}
                      className={`min-h-[30px] rounded-xl border text-xs font-bold cursor-pointer tabular-nums ${
                        project.runnerGame.lives === lv
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      {lv}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Passability Checker Panel */}
        <div
          className={`p-4 rounded-2xl border space-y-2.5 ${
            passability.status === 'passable'
              ? 'bg-[#F4FBF9] border-[#A7E3DA]'
              : passability.status === 'risky'
                ? 'bg-[#FFFBF0] border-[#F3C54A]'
                : 'bg-[#FFF4F2] border-[#F28C69]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              {passability.status === 'passable' ? (
                <CheckCircle2 className="w-5 h-5 text-[#168E86] shrink-0" />
              ) : passability.status === 'risky' ? (
                <HelpCircle className="w-5 h-5 text-[#C58610] shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-[#C64528] shrink-0" />
              )}
              <div>
                <div className="text-sm font-display font-extrabold text-[#263D45]">
                  Проверка проходимости: {passability.label}
                </div>
                <div className="text-xs text-[#4C656C]">{passability.summary}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-white/80 rounded-xl p-2 border border-[#DFE9E7]/80 tabular-nums">
            <div>
              <div className="text-[#667D82]">Прыжок вверх</div>
              <div className="font-extrabold text-[#263D45]">~{passability.jumpHeightTiles} кл.</div>
            </div>
            <div>
              <div className="text-[#667D82]">Дальность прыжка</div>
              <div className="font-extrabold text-[#263D45]">~{passability.jumpReachTiles} кл.</div>
            </div>
            <div>
              <div className="text-[#667D82]">Предметы</div>
              <div className="font-extrabold text-[#263D45]">{passability.stats.collectibleCount}</div>
            </div>
            <div>
              <div className="text-[#667D82]">Преграды / враги</div>
              <div className="font-extrabold text-[#263D45]">
                {passability.stats.hazardCount + passability.stats.enemyCount}
              </div>
            </div>
          </div>

          {passability.issues.length > 0 && (
            <ul className="space-y-1 text-xs text-[#8E351B] font-semibold">
              {passability.issues.map((issue, idx) => (
                <li key={idx}>• {issue}</li>
              ))}
            </ul>
          )}

          {passability.hints.length > 0 && (
            <ul className="space-y-1 text-[11px] text-[#4C656C]">
              {passability.hints.map((hint, idx) => (
                <li key={idx}>→ {hint}</li>
              ))}
            </ul>
          )}

          <div className="flex items-start gap-1.5 text-[11px] font-bold text-[#116E67] pt-0.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#20B5A7]" />
            <span>{passability.markTip}</span>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
