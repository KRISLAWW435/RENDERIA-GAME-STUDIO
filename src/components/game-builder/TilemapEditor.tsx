import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Compass,
  Eraser,
  Flag,
  Grid3x3,
  Hand,
  HelpCircle,
  Maximize2,
  Minimize2,
  MousePointer2,
  Paintbrush,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Scan,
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
} from '../../assets/starterLibrary';
import {
  buildDefaultPlatformerTilemap,
  buildStarterManualPlatformerTilemap,
} from '../../storage/projectFactory';
import type {
  AssetPurpose,
  PlatformerDifficultyPreset,
  Project,
  RunnerLevelConfig,
  ThemeId,
  TileCategory,
  TilemapCell,
  TilemapLevelData,
} from '../../types/project';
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
  onUploadCustomTile?: (
    file: File,
    category: TileCategory,
    purposeOverride?: AssetPurpose,
  ) => Promise<string | null>;
  simplifiedLesson2?: boolean;
  lesson2Focus?: 'level-build' | 'items-hazards' | 'finish-play';
  defaultFullscreen?: boolean;
  onPlayTestRequest?: () => void;
  onSaveRequest?: () => void;
}

type EditorTool = 'select' | 'brush' | 'hand' | 'erase' | 'spawn' | 'portal';

type SelectedPlacedTarget =
  | { type: 'cell'; col: number; row: number }
  | { type: 'spawn' }
  | { type: 'portal' };

const ZOOM_STEPS = [18, 24, 30, 36, 44, 52] as const;

const WORLD_CANVAS_BACKGROUNDS: Record<ThemeId, string> = {
  forest: 'linear-gradient(180deg, #DDF2EC 0%, #EDF8F3 74%, #D2E6DA 100%)',
  space: 'linear-gradient(180deg, #1E2440 0%, #2A3358 76%, #1B2038 100%)',
  desert: 'linear-gradient(180deg, #F9ECCD 0%, #FCF4DE 76%, #E8D5AF 100%)',
  underwater: 'linear-gradient(180deg, #C9ECEE 0%, #DEF4F5 76%, #B4DFE2 100%)',
  cyber: 'linear-gradient(180deg, #211D3B 0%, #2D2650 76%, #1D1833 100%)',
  ice: 'linear-gradient(180deg, #DCEEF9 0%, #EFF8FD 76%, #CEE2F2 100%)',
  clouds: 'linear-gradient(180deg, #E2F1FD 0%, #F4FAFF 76%, #D9E8F6 100%)',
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

export function TilemapEditor({
  project,
  level,
  levelIndex,
  onUpdateLevel,
  onUpdateLives,
  onUploadCustomTile,
  simplifiedLesson2 = false,
  lesson2Focus,
  defaultFullscreen = false,
  onPlayTestRequest,
  onSaveRequest,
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
  const [activeTool, setActiveTool] = useState<EditorTool>('brush');
  const [activeTab, setActiveTab] = useState<LevelEditorLibraryTab>(() =>
    simplifiedLesson2 && lesson2Focus === 'items-hazards' ? 'bonuses' : 'blocks',
  );
  const [showAllWorlds, setShowAllWorlds] = useState(false);

  const catalog = useMemo(
    () =>
      buildLevelEditorCatalog({
        themeId: activeThemeId,
        showAllWorlds,
        assets: project.assets,
      }),
    [activeThemeId, showAllWorlds, project.assets],
  );

  const [selectedBrush, setSelectedBrush] = useState<{
    ref: string;
    category: TileCategory;
    kind: NonNullable<TilemapCell['kind']>;
    title: string;
    brushSpanCols?: number;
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
      title: first?.title || 'Лесная земля с травой',
      brushSpanCols: first?.brushSpanCols,
    };
  });

  const [cellPx, setCellPx] = useState<number>(36);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [undoStack, setUndoStack] = useState<TilemapLevelData[]>([]);
  const [redoStack, setRedoStack] = useState<TilemapLevelData[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmTemplate, setConfirmTemplate] = useState(false);
  const [presetThumbs, setPresetThumbs] = useState<Record<string, string>>({});
  const [uploadingTile, setUploadingTile] = useState(false);
  const [uploadRole, setUploadRole] = useState<'block' | 'collectible' | 'hazard' | 'enemy'>('block');
  const [advancedToolsOpen, setAdvancedToolsOpen] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(true);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  const [selectedPlaced, setSelectedPlaced] = useState<SelectedPlacedTarget | null>(null);
  const [dragMoveTarget, setDragMoveTarget] = useState<{ col: number; row: number } | null>(null);
  const [hoverCell, setHoverCell] = useState<{ col: number; row: number } | null>(null);
  const [spacePanHeld, setSpacePanHeld] = useState(false);
  const [viewportScroll, setViewportScroll] = useState({
    scrollLeft: 0,
    scrollWidth: tilemap.cols * 36,
    clientWidth: 720,
  });

  const isDraggingRef = useRef(false);
  const dragModeRef = useRef<'paint' | 'erase' | 'move' | 'pan' | null>(null);
  const dragMoveOriginRef = useRef<SelectedPlacedTarget | null>(null);
  const strokeSnapshotPushedRef = useRef(false);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);
  const minimapDraggingRef = useRef(false);

  // Sync active tab when moving between Lesson 2 Stage 6 (blocks) and Stage 7 (bonuses/hazards)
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
        });
        setActiveTool('brush');
      }
    }
    // Intentionally keyed ONLY on lesson2Focus/simplifiedLesson2 so user edits don't reset tab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simplifiedLesson2, lesson2Focus]);

  // Load high-res thumbnails for all catalog items, placed cells, hero, and portal
  useEffect(() => {
    let active = true;
    const allCatalogRefs = Object.values(catalog)
      .flat()
      .map((item) => item.ref);
    const refs = Array.from(
      new Set([
        ...TILE_PRESETS.map((t) => t.ref),
        ...allCatalogRefs,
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
  }, [catalog, tilemap.cells, project.runnerGame.character.poses.idle, level.portalRef]);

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
    },
    [tilemap, onUpdateLevel],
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
    setCellPx((curr) => {
      if (dir < 0) {
        const lower = [...ZOOM_STEPS].reverse().find((s) => s < curr);
        return lower ?? Math.max(14, curr - 4);
      }
      const higher = ZOOM_STEPS.find((s) => s > curr);
      return higher ?? Math.min(56, curr + 4);
    });
  }, []);

  const handleFitToScreen = useCallback(() => {
    soundFx.playClick();
    const el = canvasScrollRef.current;
    if (!el) {
      setCellPx(24);
      return;
    }
    const availW = Math.max(320, el.clientWidth - 20);
    const availH = Math.max(180, el.clientHeight - 20);
    const fitW = Math.floor(availW / tilemap.cols);
    const fitH = Math.floor(availH / tilemap.rows);
    const nextPx = Math.max(14, Math.min(48, Math.min(fitW, fitH)));
    setCellPx(nextPx);
    requestAnimationFrame(() => {
      if (canvasScrollRef.current) {
        canvasScrollRef.current.scrollLeft = 0;
        canvasScrollRef.current.scrollTop = 0;
      }
    });
  }, [tilemap.cols, tilemap.rows]);

  const handleSaveNow = useCallback(() => {
    soundFx.playSuccess();
    onSaveRequest?.();
    setSavedFeedback('Сохранено ✓');
    window.setTimeout(() => setSavedFeedback(null), 2200);
  }, [onSaveRequest]);

  // Execute move from dragMoveOriginRef to target (col, row)
  const commitMoveTarget = useCallback(
    (origin: SelectedPlacedTarget, destCol: number, destRow: number) => {
      if (destCol < 0 || destCol >= tilemap.cols || destRow < 0 || destRow >= tilemap.rows) {
        return;
      }
      if (origin.type === 'spawn') {
        if (origin && tilemap.spawn.col === destCol && tilemap.spawn.row === destRow) return;
        soundFx.playClick();
        const cleaned = tilemap.cells.filter((c) => !(c.col === destCol && c.row === destRow));
        commitTilemapChange(
          { ...tilemap, cells: cleaned, spawn: { col: destCol, row: destRow } },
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
        const cleaned = tilemap.cells.filter((c) => !(c.col === destCol && c.row === destRow));
        commitTilemapChange(
          { ...tilemap, cells: cleaned, portal: { col: destCol, row: destRow } },
          true,
          'Перенесён портал финиша',
          `Портал: (${destCol + 1}, ${destRow + 1}).`,
        );
        setSelectedPlaced({ type: 'portal' });
        return;
      }
      // Cell move
      if (origin.col === destCol && origin.row === destRow) return;
      if (
        (destCol === tilemap.spawn.col && destRow === tilemap.spawn.row) ||
        (destCol === tilemap.portal.col && destRow === tilemap.portal.row)
      ) {
        return;
      }
      const movingCell = cellMap.get(`${origin.col},${origin.row}`);
      if (!movingCell) return;
      soundFx.playClick();
      const nextCells = tilemap.cells.filter(
        (c) =>
          !(c.col === origin.col && c.row === origin.row) &&
          !(c.col === destCol && c.row === destRow),
      );
      nextCells.push({
        ...movingCell,
        col: destCol,
        row: destRow,
      });
      commitTilemapChange(
        { ...tilemap, cells: nextCells },
        true,
        'Объект перемещён',
        `(${origin.col + 1}, ${origin.row + 1}) → (${destCol + 1}, ${destRow + 1}).`,
      );
      setSelectedPlaced({ type: 'cell', col: destCol, row: destRow });
    },
    [tilemap, cellMap, commitTilemapChange],
  );

  // Global pointer & pan/drag-move listeners
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (dragModeRef.current === 'pan' && panStartRef.current && canvasScrollRef.current) {
        const dx = e.clientX - panStartRef.current.clientX;
        const dy = e.clientY - panStartRef.current.clientY;
        canvasScrollRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
        canvasScrollRef.current.scrollTop = panStartRef.current.scrollTop - dy;
      }
    };
    const handleUp = () => {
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
      dragModeRef.current = null;
      dragMoveOriginRef.current = null;
      panStartRef.current = null;
      strokeSnapshotPushedRef.current = false;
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

  // Keyboard shortcuts (V, B, H, E, S, F, G, 0, +/-, Ctrl+Z/Y/S, Del, Space, Esc)
  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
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
        if (selectedPlaced) {
          setSelectedPlaced(null);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        }
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedPlaced?.type === 'cell') {
        e.preventDefault();
        const nextCells = tilemap.cells.filter(
          (c) => !(c.col === selectedPlaced.col && c.row === selectedPlaced.row),
        );
        commitTilemapChange({ ...tilemap, cells: nextCells }, true, 'Удалён элемент с сетки');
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
    isFullscreen,
    hoverCell,
    selectedPlaced,
    tilemap,
    commitTilemapChange,
    handleUndo,
    handleRedo,
    handleSaveNow,
    handleFitToScreen,
    handleZoomDelta,
  ]);

  // Sync scroll metrics for Minimap viewport frame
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
    ctx.fillStyle = '#172830';
    ctx.fillRect(0, 0, w, h);

    // Subtle baseline row 10 guide
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, 10 * ch, w, 2 * ch);

    for (const c of tilemap.cells) {
      const kind = resolveTileKind(c);
      ctx.fillStyle =
        kind === 'solid'
          ? '#20B5A7'
          : kind === 'collectible' || kind === 'spring' || kind === 'checkpoint'
            ? '#F3C54A'
            : kind === 'hazard'
              ? '#F25C54'
              : kind === 'enemy'
                ? '#A482EE'
                : '#649D96';
      ctx.fillRect(c.col * cw, c.row * ch, Math.max(2, cw), Math.max(2, ch));
    }

    // Spawn marker
    ctx.fillStyle = '#00E5FF';
    ctx.fillRect(tilemap.spawn.col * cw, tilemap.spawn.row * ch, Math.max(3, cw), Math.max(3, ch));

    // Portal marker
    ctx.fillStyle = '#FFB703';
    ctx.fillRect(tilemap.portal.col * cw, tilemap.portal.row * ch, Math.max(3, cw), Math.max(3, ch));

    // Visible viewport indicator rectangle
    const totalW = Math.max(1, viewportScroll.scrollWidth);
    const viewX = (viewportScroll.scrollLeft / totalW) * w;
    const viewW = Math.max(18, Math.min(w, (viewportScroll.clientWidth / totalW) * w));
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.min(w - viewW, Math.max(0.5, viewX)), 1, viewW - 1, h - 2);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(Math.min(w - viewW, Math.max(0.5, viewX)), 1, viewW - 1, h - 2);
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

  const applyCellAction = (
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
        { ...tilemap, cells: cleaned, portal: { col: col, row: row } },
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
      if (selectedPlaced?.type === 'cell' && selectedPlaced.col === col && selectedPlaced.row === row) {
        setSelectedPlaced(null);
      }
      return;
    }

    // Brush tool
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
      'Уровень очищен до стартовых площадок',
      'Оставлены только стартовая и финишная площадки.',
    );
    setConfirmClear(false);
    setSelectedPlaced(null);
  };

  const handleCustomUpload = async (file: File) => {
    if (!onUploadCustomTile || !file.type.startsWith('image/')) return;
    setUploadingTile(true);
    try {
      const targetCategory: TileCategory = uploadRole === 'block' ? 'platform' : 'object';
      const targetPurpose: AssetPurpose =
        uploadRole === 'block'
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
        setActiveTab('my-materials');
        setActiveTool('brush');
      }
    } finally {
      setUploadingTile(false);
    }
  };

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

  const handleSelectCatalogItem = (item: LevelEditorCatalogItem) => {
    soundFx.playClick();
    setSelectedBrush({
      ref: item.ref,
      category: item.category,
      kind: item.kind,
      title: item.title,
      brushSpanCols: item.brushSpanCols,
    });
    setActiveTool('brush');
  };

  const heroIdleRef = project.runnerGame.character.poses.idle;
  const portalRef = level.portalRef || PORTAL_PRESETS[0].ref;
  const currentFps = tilemap.animFps ?? project.runnerGame.character.runVideoMeta?.fps ?? 10;
  const zoomPercent = Math.round((cellPx / 36) * 100);
  const currentWorldName = getWorldTitle(activeThemeId);
  const currentTabMeta = LEVEL_EDITOR_TABS.find((t) => t.id === activeTab) ?? LEVEL_EDITOR_TABS[0];
  const currentTabItems = catalog[activeTab] ?? [];
  const effectiveCursorMode: EditorTool = spacePanHeld ? 'hand' : activeTool;

  const toolbarButtons: Array<{
    id: EditorTool;
    label: string;
    shortHint: string;
    icon: typeof Paintbrush;
  }> = [
    { id: 'select', label: 'Выбор', shortHint: 'Выбор и перетаскивание (V)', icon: MousePointer2 },
    { id: 'brush', label: 'Кисть', shortHint: 'Рисовать блоками и объектами (B)', icon: Paintbrush },
    { id: 'hand', label: 'Рука', shortHint: 'Двигать карту (H или Пробел)', icon: Hand },
    { id: 'erase', label: 'Ластик', shortHint: 'Стирать элементы (E или ПКМ)', icon: Eraser },
    { id: 'spawn', label: 'Старт', shortHint: 'Поставить старт героя (S)', icon: Compass },
    { id: 'portal', label: 'Портал', shortHint: 'Поставить финишный портал (F)', icon: Flag },
  ];

  const editorWorkspace = (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-[100dvh] bg-[#16242A] flex flex-col overflow-hidden'
          : 'rounded-2xl border border-[#CEDEDD] bg-[#F4F8F7] overflow-hidden shadow-xs flex flex-col'
      }
      data-testid="level-editor-root"
      data-fullscreen={isFullscreen ? 'true' : 'false'}
    >
      {/* Top Studio Toolbar (All 12 Required Tools + Fullscreen/Test) */}
      <header
        className={`px-2.5 py-2 border-b flex flex-wrap items-center justify-between gap-1.5 shrink-0 ${
          isFullscreen
            ? 'bg-[#1D2F36] border-[#2C4650] text-white'
            : 'bg-white border-[#DFE9E7] text-[#263D45]'
        }`}
      >
        {/* Left: Primary Editing Tools (Select, Brush, Hand, Eraser, Spawn, Portal) */}
        <div className="flex flex-wrap items-center gap-1">
          {toolbarButtons.map((tool) => {
            const Icon = tool.icon;
            const active = effectiveCursorMode === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                title={tool.shortHint}
                aria-label={tool.label}
                aria-pressed={active}
                onClick={() => {
                  soundFx.playClick();
                  setActiveTool(tool.id);
                }}
                className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? tool.id === 'erase'
                      ? 'bg-[#D9553B] border-[#D9553B] text-white'
                      : 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : isFullscreen
                      ? 'bg-[#253C45] border-[#33505B] text-[#E3F1EF] hover:border-[#20B5A7]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{tool.label}</span>
              </button>
            );
          })}
        </div>

        {/* Center/Right: Undo, Redo, Zoom, Grid, Fit, Save, Fullscreen / Test */}
        <div className="flex flex-wrap items-center gap-1">
          {/* Undo & Redo */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Отменить (Ctrl+Z)"
            aria-label="Отменить"
            className={`min-h-[36px] min-w-[36px] px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-35 shrink-0 ${
              isFullscreen
                ? 'bg-[#253C45] border-[#33505B] text-[#E3F1EF] hover:border-[#20B5A7]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Повторить (Ctrl+Y)"
            aria-label="Повторить"
            className={`min-h-[36px] min-w-[36px] px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-35 shrink-0 ${
              isFullscreen
                ? 'bg-[#253C45] border-[#33505B] text-[#E3F1EF] hover:border-[#20B5A7]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
            }`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          {/* Zoom - / % / + */}
          <div
            className={`inline-flex items-center rounded-xl border overflow-hidden shrink-0 ${
              isFullscreen ? 'border-[#33505B] bg-[#253C45]' : 'border-[#DFE9E7] bg-[#F8FBFA]'
            }`}
          >
            <button
              type="button"
              onClick={() => handleZoomDelta(-1)}
              title="Отдалить (-)"
              aria-label="Отдалить"
              className="min-h-[34px] px-2 inline-flex items-center justify-center hover:bg-[#20B5A7]/20 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-bold tabular-nums select-none">
              {zoomPercent}%
            </span>
            <button
              type="button"
              onClick={() => handleZoomDelta(1)}
              title="Приблизить (+)"
              aria-label="Приблизить"
              className="min-h-[34px] px-2 inline-flex items-center justify-center hover:bg-[#20B5A7]/20 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Grid Toggle */}
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            aria-pressed={showGrid}
            title="Показать или скрыть сетку (G)"
            aria-label="Сетка"
            className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              showGrid
                ? 'bg-[#20B5A7]/15 border-[#20B5A7] text-[#20B5A7]'
                : isFullscreen
                  ? 'bg-[#253C45] border-[#33505B] text-[#C8DCDA]'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Сетка</span>
          </button>

          {/* Fit to Screen */}
          <button
            type="button"
            onClick={handleFitToScreen}
            title="Вместить весь уровень на экран (0)"
            aria-label="Вместить"
            className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              isFullscreen
                ? 'bg-[#253C45] border-[#33505B] text-[#E3F1EF] hover:border-[#20B5A7]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
            }`}
          >
            <Scan className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Вместить</span>
          </button>

          {/* Save */}
          <button
            type="button"
            onClick={handleSaveNow}
            title="Сохранить уровень (Ctrl+S)"
            aria-label="Сохранить"
            className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              savedFeedback
                ? 'bg-[#168E86] border-[#168E86] text-white'
                : isFullscreen
                  ? 'bg-[#253C45] border-[#33505B] text-[#E3F1EF] hover:border-[#20B5A7]'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{savedFeedback || 'Сохранить'}</span>
          </button>

          {/* Mobile quick palette toggle */}
          <button
            type="button"
            onClick={() => setMobilePaletteOpen((v) => !v)}
            className={`md:hidden min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              mobilePaletteOpen
                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                : 'bg-[#253C45] border-[#33505B] text-[#E3F1EF]'
            }`}
          >
            <span>Палитра</span>
          </button>

          {/* Fullscreen Play Test + Fullscreen Toggle */}
          {isFullscreen && onPlayTestRequest && (
            <button
              type="button"
              onClick={() => {
                setIsFullscreen(false);
                onPlayTestRequest();
              }}
              className="min-h-[36px] px-3 rounded-xl bg-[#F3C54A] hover:bg-[#F7D166] text-[#263D45] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>К проверке в игре</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setIsFullscreen((v) => !v);
            }}
            title={isFullscreen ? 'Свернуть из полного экрана (Esc)' : 'Открыть редактор на весь экран'}
            className={`min-h-[36px] px-3 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              isFullscreen
                ? 'bg-[#2E4852] hover:bg-[#3A5B67] text-white border border-[#446775]'
                : 'bg-[#263D45] hover:bg-[#1B2D33] text-white'
            }`}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Выйти</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>На весь экран</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Left Canvas + Minimap (~72%) | Right Library Panel (~28%) */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Left: Canvas Area + Minimap */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#1B2C32]">
          {/* Active Tool / Status Strip */}
          <div className="px-3 py-1.5 bg-[#20343B] border-b border-[#2D4750] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#CBE0DD] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-extrabold text-white truncate">
                {effectiveCursorMode === 'select'
                  ? 'Выбор: нажми или перетащи объект по сетке'
                  : effectiveCursorMode === 'hand'
                    ? 'Рука: потяни карту в сторону'
                    : effectiveCursorMode === 'erase'
                      ? 'Ластик: нажми или проведи, чтобы стереть'
                      : effectiveCursorMode === 'spawn'
                        ? 'Старт: выбери клетку появления героя'
                        : effectiveCursorMode === 'portal'
                          ? 'Портал: выбери клетку финиша'
                          : `Кисть: ${selectedBrush.title}`}
              </span>
              {selectedPlaced && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedPlaced.type === 'cell') {
                      const nextCells = tilemap.cells.filter(
                        (c) => !(c.col === selectedPlaced.col && c.row === selectedPlaced.row),
                      );
                      commitTilemapChange({ ...tilemap, cells: nextCells }, true, 'Удалён объект');
                      setSelectedPlaced(null);
                    }
                  }}
                  disabled={selectedPlaced.type !== 'cell'}
                  className="px-2 py-0.5 rounded bg-[#D9553B] disabled:opacity-40 text-white text-[10px] font-bold cursor-pointer shrink-0"
                >
                  {selectedPlaced.type === 'cell'
                    ? `Удалить (${selectedPlaced.col + 1},${selectedPlaced.row + 1})`
                    : selectedPlaced.type === 'spawn'
                      ? 'Выбран Старт'
                      : 'Выбран Портал'}
                </button>
              )}
            </div>
            <div className="text-[11px] text-[#9FC4BF] tabular-nums shrink-0">
              {tilemap.cols}×{tilemap.rows} · Проходимость:{' '}
              <strong
                className={
                  passability.status === 'passable'
                    ? 'text-[#5DE2D1]'
                    : passability.status === 'risky'
                      ? 'text-[#F3C54A]'
                      : 'text-[#FF8A75]'
                }
              >
                {passability.label}
              </strong>
            </div>
          </div>

          {/* Scrollable Tilemap Viewport */}
          <div
            ref={canvasScrollRef}
            onScroll={syncScrollMetrics}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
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
              }
            }}
            className={`flex-1 min-h-[240px] ${
              isFullscreen ? 'min-h-0' : 'max-h-[480px]'
            } overflow-auto select-none p-2.5 flex items-start justify-start bg-[#17262B] ${
              effectiveCursorMode === 'hand' ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            <div
              className="relative grid shrink-0 rounded-lg overflow-hidden shadow-inner border border-[#34545E]"
              style={{
                width: `${tilemap.cols * cellPx}px`,
                height: `${tilemap.rows * cellPx}px`,
                gridTemplateColumns: `repeat(${tilemap.cols}, ${cellPx}px)`,
                gridTemplateRows: `repeat(${tilemap.rows}, ${cellPx}px)`,
                backgroundImage:
                  WORLD_CANVAS_BACKGROUNDS[activeThemeId] || WORLD_CANVAS_BACKGROUNDS.forest,
              }}
            >
              {Array.from({ length: tilemap.rows }).map((_, row) =>
                Array.from({ length: tilemap.cols }).map((__, col) => {
                  const cell = cellMap.get(`${col},${row}`);
                  const isSpawn = tilemap.spawn.col === col && tilemap.spawn.row === row;
                  const isPortal = tilemap.portal.col === col && tilemap.portal.row === row;
                  const kind = cell ? resolveTileKind(cell) : null;
                  const isSelected =
                    (selectedPlaced?.type === 'cell' &&
                      selectedPlaced.col === col &&
                      selectedPlaced.row === row) ||
                    (selectedPlaced?.type === 'spawn' && isSpawn) ||
                    (selectedPlaced?.type === 'portal' && isPortal);
                  const isMoveDest =
                    dragMoveTarget?.col === col && dragMoveTarget?.row === row;
                  const isHover = hoverCell?.col === col && hoverCell?.row === row;

                  return (
                    <div
                      key={`${col}-${row}`}
                      data-col={col}
                      data-row={row}
                      onPointerDown={(e) => {
                        if (e.button === 1 || effectiveCursorMode === 'hand') {
                          return; // handled by scroll wrapper
                        }
                        e.preventDefault();
                        const rightBtn = e.button === 2;
                        if (rightBtn) {
                          isDraggingRef.current = true;
                          dragModeRef.current = 'erase';
                          strokeSnapshotPushedRef.current = false;
                          applyCellAction(col, row, 'erase', true);
                          return;
                        }

                        if (effectiveCursorMode === 'select') {
                          if (isSpawn) {
                            const origin: SelectedPlacedTarget = { type: 'spawn' };
                            setSelectedPlaced(origin);
                            dragMoveOriginRef.current = origin;
                            dragModeRef.current = 'move';
                            isDraggingRef.current = true;
                            setDragMoveTarget({ col, row });
                          } else if (isPortal) {
                            const origin: SelectedPlacedTarget = { type: 'portal' };
                            setSelectedPlaced(origin);
                            dragMoveOriginRef.current = origin;
                            dragModeRef.current = 'move';
                            isDraggingRef.current = true;
                            setDragMoveTarget({ col, row });
                          } else if (cell) {
                            const origin: SelectedPlacedTarget = { type: 'cell', col, row };
                            setSelectedPlaced(origin);
                            dragMoveOriginRef.current = origin;
                            dragModeRef.current = 'move';
                            isDraggingRef.current = true;
                            setDragMoveTarget({ col, row });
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
                        dragModeRef.current = mode;
                        strokeSnapshotPushedRef.current = false;
                        applyCellAction(col, row, mode, true);
                      }}
                      onPointerEnter={() => {
                        setHoverCell({ col, row });
                        if (!isDraggingRef.current) return;
                        if (dragModeRef.current === 'move') {
                          setDragMoveTarget({ col, row });
                          return;
                        }
                        if (dragModeRef.current === 'paint' || dragModeRef.current === 'erase') {
                          applyCellAction(col, row, dragModeRef.current, false);
                        }
                      }}
                      onPointerLeave={() => {
                        setHoverCell((curr) =>
                          curr && curr.col === col && curr.row === row ? null : curr,
                        );
                      }}
                      className={`relative transition-colors ${
                        showGrid ? 'border-r border-b border-[#263D45]/12' : ''
                      } ${row >= 10 ? 'bg-[#263D45]/[0.05]' : ''} ${
                        effectiveCursorMode === 'select'
                          ? 'cursor-pointer'
                          : effectiveCursorMode === 'hand'
                            ? 'cursor-grab'
                            : 'cursor-crosshair'
                      }`}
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
                            resolvePaletteItemTitle(cell.ref, project.assets),
                            kind === 'solid'
                              ? 'w-full h-full object-cover pointer-events-none'
                              : 'w-full h-full object-contain pointer-events-none',
                          )}
                        </div>
                      )}

                      {isSpawn && (
                        <div className="absolute inset-0 bg-[#20B5A7]/24 border-2 border-[#168E86] flex items-center justify-center pointer-events-none">
                          {renderTileVisual(
                            heroIdleRef,
                            'Старт героя',
                            'w-[84%] h-[84%] object-contain',
                          )}
                          <span className="absolute -top-0.5 left-0 right-0 text-center text-[7px] font-extrabold bg-[#168E86] text-white leading-tight">
                            СТАРТ
                          </span>
                        </div>
                      )}

                      {isPortal && (
                        <div className="absolute inset-0 bg-[#F3C54A]/25 border-2 border-[#D98B14] flex items-center justify-center pointer-events-none">
                          {renderTileVisual(
                            portalRef,
                            'Портал финиша',
                            'w-[84%] h-[84%] object-contain',
                          )}
                          <span className="absolute -top-0.5 left-0 right-0 text-center text-[7px] font-extrabold bg-[#D98B14] text-white leading-tight">
                            ФИНИШ
                          </span>
                        </div>
                      )}

                      {isSelected && (
                        <div className="absolute inset-0 border-2 border-[#00E5FF] bg-[#00E5FF]/15 pointer-events-none z-10" />
                      )}
                      {isMoveDest && (
                        <div className="absolute inset-0 border-2 border-dashed border-[#FFB703] bg-[#FFB703]/20 pointer-events-none z-10" />
                      )}
                      {isHover && !isSelected && !isMoveDest && effectiveCursorMode === 'brush' && (
                        <div className="absolute inset-0 ring-2 ring-inset ring-[#20B5A7]/70 pointer-events-none" />
                      )}
                    </div>
                  );
                }),
              )}
            </div>
          </div>

          {/* Interactive Bottom Minimap Bar */}
          <div className="px-3 py-2 bg-[#1D2F36] border-t border-[#2C4650] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8FB5B0] shrink-0">
                Мини-карта
              </span>
              <canvas
                ref={minimapCanvasRef}
                width={tilemap.cols * 6}
                height={tilemap.rows * 4}
                onPointerDown={(e) => {
                  minimapDraggingRef.current = true;
                  panFromMinimapPointer(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (minimapDraggingRef.current) {
                    panFromMinimapPointer(e.clientX);
                  }
                }}
                className="h-[42px] w-full max-w-[320px] rounded border border-[#355460] cursor-pointer touch-none"
                title="Нажми или потяни, чтобы быстро перейти к другой части уровня"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#B8D2CF] tabular-nums">
              <span>Блоков: {tilemap.cells.filter((c) => resolveTileKind(c) === 'solid').length}</span>
              <span>Бонусов: {passability.stats.collectibleCount}</span>
              <span>Опасностей: {passability.stats.hazardCount + passability.stats.enemyCount}</span>
            </div>
          </div>
        </div>

        {/* Right: Categorized 5-Tab Library Panel (~28% desktop, collapsible drawer on portrait mobile) */}
        <aside
          className={`${
            mobilePaletteOpen ? 'flex' : 'hidden md:flex'
          } flex-col w-full md:w-[270px] lg:w-[320px] xl:w-[360px] shrink-0 bg-white border-t md:border-t-0 md:border-l border-[#DFE9E7] ${
            isFullscreen ? 'max-h-[44dvh] md:max-h-none' : 'max-h-[460px] md:max-h-[545px]'
          }`}
        >
          {/* World Filter Header */}
          <div className="p-3 border-b border-[#EDF3F2] space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
                  Библиотека уровня
                </div>
                <div className="text-xs font-extrabold text-[#263D45] truncate">
                  Мир: «{currentWorldName}»
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#4C656C] cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={showAllWorlds}
                  onChange={(e) => setShowAllWorlds(e.target.checked)}
                  className="accent-[#20B5A7] w-3.5 h-3.5 cursor-pointer"
                />
                <span>Все миры</span>
              </label>
            </div>

            {/* 5 Library Tabs: Блоки / Бонусы / Опасности / Враги / Мои материалы */}
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="Разделы библиотеки уровня">
              {LEVEL_EDITOR_TABS.map((tab) => {
                const active = activeTab === tab.id;
                const count = catalog[tab.id]?.length ?? 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      soundFx.playClick();
                      setActiveTab(tab.id);
                    }}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#263D45] border-[#263D45] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    {tab.label}
                    {tab.id === 'my-materials' && count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* My Materials Custom PNG Upload Bar */}
          {activeTab === 'my-materials' && onUploadCustomTile && (
            <div className="p-3 bg-[#F4FBF9] border-b border-[#DCECE9] space-y-2 shrink-0">
              <div className="text-[11px] font-extrabold text-[#263D45]">
                Роль загружаемого PNG в игре:
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'block', label: 'Блок' },
                    { id: 'collectible', label: 'Бонус' },
                    { id: 'hazard', label: 'Опасн.' },
                    { id: 'enemy', label: 'Враг' },
                  ] as const
                ).map((role) => (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setUploadRole(role.id)}
                    className={`min-h-[30px] px-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      uploadRole === role.id
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C]'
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

          {/* Palette Grid (Deduplicated, Clean Single Titles) */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
            {currentTabItems.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F8FBFA] border border-dashed border-[#CFE0DD] text-xs text-[#4C656C] text-center leading-relaxed">
                {currentTabMeta.emptyHint}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-1.5">
                {currentTabItems.map((item) => {
                  const selected =
                    activeTool === 'brush' && selectedBrush.ref === item.ref;
                  return (
                    <button
                      key={item.ref}
                      type="button"
                      onClick={() => handleSelectCatalogItem(item)}
                      className={`p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                      }`}
                    >
                      {renderTileVisual(
                        item.ref,
                        item.title,
                        'w-8 h-8 object-contain shrink-0 rounded',
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-extrabold text-[#263D45] leading-tight line-clamp-2">
                          {item.title}
                        </div>
                        <div className="text-[10px] text-[#667D82] truncate">
                          {item.roleLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {editorWorkspace}

      {/* Passability Diagnostic Strip */}
      <div
        className={`p-3.5 rounded-2xl border space-y-2 ${
          passability.status === 'passable'
            ? 'bg-[#F4FBF9] border-[#A7E3DA]'
            : passability.status === 'risky'
              ? 'bg-[#FFFBF0] border-[#F3C54A]'
              : 'bg-[#FFF4F2] border-[#F28C69]'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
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
                Проверка маршрута: {passability.label}
              </div>
              <div className="text-xs text-[#4C656C]">{passability.summary}</div>
            </div>
          </div>
          <div className="text-[11px] font-bold text-[#263D45] tabular-nums shrink-0">
            Прыжок: ~{passability.jumpHeightTiles} кл. вверх · ~{passability.jumpReachTiles} кл. вперёд
          </div>
        </div>

        {passability.issues.length > 0 && (
          <ul className="space-y-1 text-xs text-[#8E351B] font-semibold">
            {passability.issues.map((issue, idx) => (
              <li key={idx}>• {issue}</li>
            ))}
          </ul>
        )}

        <div className="flex items-start gap-1.5 text-[11px] font-bold text-[#116E67] pt-0.5">
          <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#20B5A7]" />
          <span>{passability.markTip}</span>
        </div>
      </div>

      {/* Single Collapsible Advanced Controls (Physics, Presets, Clear, Optional Example Route) */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedToolsOpen((v) => !v)}
          className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4C656C] cursor-pointer"
        >
          <span>Дополнительные настройки уровня (сложность, скорость, прыжок, очистка)</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${advancedToolsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {advancedToolsOpen && (
          <div className="p-4 border-t border-[#EDF3F2] space-y-4">
            {/* Difficulty Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#263D45]">Баланс движения и прыжка:</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['easy', 'medium', 'hard'] as const).map((pid) => {
                  const p = PLATFORMER_PRESETS[pid];
                  const active = (tilemap.difficultyPreset || 'easy') === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => applyDifficultyPreset(pid)}
                      className={`min-h-[32px] px-3 py-1 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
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

            {/* Physics & Speed Sliders */}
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
                        className={`min-h-[32px] rounded-xl border text-xs font-bold cursor-pointer tabular-nums ${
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

            {/* Reset & Clear Actions */}
            <div className="pt-2 border-t border-[#EDF3F2] flex flex-wrap items-center gap-2">
              {confirmTemplate ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleLoadSampleTemplate}
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] text-white text-xs font-bold cursor-pointer"
                  >
                    Заменить карту на готовый пример?
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmTemplate(false)}
                    className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#4C656C] cursor-pointer"
                  >
                    Отмена
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmTemplate(true)}
                  className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#EAF8F6] text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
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
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F25C54] text-white text-xs font-bold cursor-pointer"
                  >
                    Точно очистить карту
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#4C656C] cursor-pointer"
                  >
                    Отмена
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#F28C69] text-xs font-bold text-[#B54325] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Очистить до стартовых площадок</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
