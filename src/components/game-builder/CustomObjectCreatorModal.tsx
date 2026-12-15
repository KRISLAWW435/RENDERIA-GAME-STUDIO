import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eraser,
  ExternalLink,
  Film,
  HelpCircle,
  Plus,
  Scissors,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../storage/indexeddb';
import { saveOriginalAssetBackup } from '../../storage/assetOriginalBackup';
import { saveCustomAssetToLibrary } from '../../storage/profileAssetLibrary';
import {
  UNASSIGNED_PROFILE_ID,
  type AssetPurpose,
  type AssetRecord,
  type DecorPlacementMode,
  type EnemyAttackType,
  type EnemyBehavior,
  type EnemyCustomFrames,
  type EnemyMovementType,
  type EnemyProfileConfig,
  type EnemyTier,
  type ObjectItemSettings,
  type PlatformMaterialId,
  type PlatformShapeId,
  type PlatformSizeId,
  type Project,
} from '../../types/project';
import { ENEMY_BEHAVIOR_LABELS, ENEMY_TIER_LABELS } from '../../utils/enemyCatalog';
import {
  computeLaplacianSharpness,
  isJpegImageFile,
  runTechnicalImageCheck,
} from '../../utils/imageTechnicalCheck';
import {
  PLATFORM_MATERIAL_OPTIONS,
  PLATFORM_SHAPE_OPTIONS,
  PLATFORM_SIZE_OPTIONS,
  SUPPORTED_BONUS_EFFECTS,
  buildLesson3PlatformPrompt,
  getPlatformSizeSpec,
  getRecommendedPlatformMaterials,
} from '../../utils/lesson3Prompts';
import { inferThemeIdFromWorld } from '../../utils/levelEditorLibrary';
import {
  getPlatformMaterialSvgDataUrl,
  getPlatformShapeSvgDataUrl,
  getPlatformSizeSvgDataUrl,
} from '../../utils/platformVisuals';
import { resolveEffectiveHeroConfig } from '../../utils/heroConfig';
import {
  computeSmartDefaultDecorScale,
  inferDefaultDecorPlacement,
  normalizeObjectSpriteFile,
  normalizePlatformImageFile,
} from '../../utils/platformNormalization';
import { soundFx } from '../../utils/soundFx';
import { AssetBackgroundHelp } from '../common/AssetBackgroundHelp';
import { PlatformFormatGuideModal } from '../common/PlatformFormatGuideModal';
import {
  UnifiedAssetTransformEditor,
  type UnifiedAssetTransformValue,
} from '../common/UnifiedAssetTransformEditor';
import { WhiteBgRemoverModal } from '../common/WhiteBgRemoverModal';
import { PlatformPreviewPanel } from './PlatformPreviewPanel';

export type CustomMaterialCategory =
  | 'block'
  | 'collectible'
  | 'hazard'
  | 'decor'
  | 'enemy';

interface CustomObjectCreatorModalProps {
  isOpen: boolean;
  project: Project;
  worldTitle: string;
  initialCategory?: CustomMaterialCategory;
  onClose: () => void;
  onCreated: (created: {
    assetRecord: AssetRecord;
    backupRecord?: AssetRecord;
    ref: string;
    category: CustomMaterialCategory;
    objectUrl: string;
    extraObjectUrls: Record<string, string>;
    enemyProfile?: Partial<EnemyProfileConfig>;
    collectibleEffect?: ObjectItemSettings['effect'];
  }) => void;
}

const CATEGORY_CARDS: Array<{
  id: CustomMaterialCategory;
  title: string;
  hint: string;
  purpose: AssetPurpose;
}> = [
  {
    id: 'block',
    title: 'Блок или платформа',
    hint: 'Твёрдая опора или мостик',
    purpose: 'other',
  },
  {
    id: 'collectible',
    title: 'Бонус',
    hint: 'Монета, кристалл или сердце',
    purpose: 'collectible',
  },
  {
    id: 'hazard',
    title: 'Опасность',
    hint: 'Шипы, ловушка или преграда',
    purpose: 'hazard',
  },
  {
    id: 'decor',
    title: 'Декорация',
    hint: 'Украшение для атмосферы',
    purpose: 'other',
  },
  {
    id: 'enemy',
    title: 'Враг',
    hint: 'Живой противник с ИИ',
    purpose: 'enemy',
  },
];

type EnemyPoseSlot = 'idle' | 'run' | 'attack' | 'hit';

const ENEMY_POSE_SLOTS: Array<{ key: EnemyPoseSlot; title: string; hint: string }> = [
  { key: 'idle', title: 'Покой (Idle)', hint: 'Стоит или парит' },
  { key: 'run', title: 'Движение (Run)', hint: 'Патруль / бег' },
  { key: 'attack', title: 'Атака (Attack)', hint: 'Рывок или выстрел' },
  { key: 'hit', title: 'Урон (Hit)', hint: 'Когда герой прыгнул сверху' },
];

function buildCategoryPrompt(params: {
  category: CustomMaterialCategory;
  name: string;
  idea: string;
  worldTitle: string;
  visualStyle: string;
  moodPalette: string;
  platformSize?: PlatformSizeId;
  platformShape?: PlatformShapeId;
  customShapeNote?: string;
  platformMaterial?: PlatformMaterialId;
  projectBrief?: Project['gameBrief'];
}): string {
  const {
    category,
    name,
    idea,
    worldTitle,
    visualStyle,
    moodPalette,
    platformSize = '2x1',
    platformShape = 'bridge',
    customShapeNote = '',
    platformMaterial = 'wood',
    projectBrief,
  } = params;
  const cleanName = name.trim() || 'Новый игровой объект';
  const cleanIdea = idea.trim() || cleanName;
  const stylePart = [
    worldTitle ? `мир игры: ${worldTitle}` : '',
    visualStyle ? `стиль: ${visualStyle}` : 'стиль: яркая стилизованная 2D-графика для игры',
    moodPalette ? `палитра: ${moodPalette}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  if (category === 'block') {
    return buildLesson3PlatformPrompt({
      sizeId: platformSize,
      shapeId: platformShape,
      customShapeNote,
      styleId: platformMaterial,
      customIdea: idea.trim() || name.trim(),
      brief: projectBrief || {
        world: worldTitle,
        visualStyle,
        moodPalette,
      },
    });
  }
  if (category === 'collectible') {
    return `Игровой 2D-бонус (квадратный формат 1:1) для платформера: «${cleanName}» (${cleanIdea}). Назначение: собираемая награда для игрока. Ракурс: чистый вид спереди/слегка сбоку для 2D-игры, яркий читаемый силуэт с отступом 12% от краёв, ${stylePart}. Один изолированный объект строго по центру на чистом сплошном белом или прозрачном фоне, без теней, текста, рук и лишнего окружения.`;
  }
  if (category === 'hazard') {
    return `Игровое 2D-препятствие (квадратный формат 1:1) для платформера: «${cleanName}» (${cleanIdea}). Назначение: опасная преграда, которую нужно перепрыгивать. Ракурс: строго вид сбоку (side-view), хорошо заметный силуэт с чётким контуром и отступом от краёв кадра, ${stylePart}. Один изолированный объект строго на чистом белом или прозрачном фоне, без земли под ним, без текста и водяных знаков.`;
  }
  if (category === 'decor') {
    return `Декоративный 2D-элемент окружения (квадратный формат 1:1) для платформера: «${cleanName}» (${cleanIdea}). Назначение: украшение уровня (не мешает движению). Ракурс: вид сбоку, выразительная деталь мира, ${stylePart}. Один изолированный объект на чистом белом или прозрачном фоне, без текста и рамок.`;
  }
  return `Персонаж-враг (квадратный формат 1:1) для 2D-платформера: «${cleanName}» (${cleanIdea}). Назначение: противник на уровне. Ракурс: вид строго сбоку (смотрит вправо), полный рост с головы до ног с отступом 10% от краёв кадра, чёткие контуры, ${stylePart}. Один персонаж строго по центру на чистом сплошном белом или прозрачном фоне, без пола, теней, текста и других объектов.`;
}

function buildEnemyPoseSheetPrompt(params: {
  name: string;
  idea: string;
  worldTitle: string;
  visualStyle: string;
}): string {
  const cleanName = params.name.trim() || 'Игровой враг';
  const cleanIdea = params.idea.trim() || cleanName;
  const styleText = params.visualStyle || 'стилизованная 2D-графика';
  return `Спрайт-лист (сетка 2x2 из 4 равных кадров) того же самого персонажа-врага «${cleanName}» (${cleanIdea}) для 2D-платформера, сохраняя точно те же цвета, пропорции и детали внешности. Вид сбоку (смотрит вправо), мир: ${params.worldTitle}, стиль: ${styleText}. Кадр 1 (верх-лево): спокойная поза (Idle). Кадр 2 (верх-право): движение / шаг (Run). Кадр 3 (низ-лево): замах или атака (Attack). Кадр 4 (низ-право): получение удара (Hit). Все 4 позы одинакового масштаба, внутри своих квадратов, на чистом сплошном белом фоне #FFFFFF, без линий сетки, подписей и цифр.`;
}

interface ImageQualityReport {
  width: number;
  height: number;
  hasAlpha: boolean;
  sharpnessScore?: number;
  isJpeg?: boolean;
  warnings: Array<{
    code: 'white_bg' | 'edge_clipping' | 'aspect_or_res' | 'frames_imbalance' | 'low_sharpness' | 'jpeg_forbidden';
    message: string;
  }>;
}

async function analyzeCustomObjectImage(
  file: File,
  category: CustomMaterialCategory,
  expectedPlatformSize?: PlatformSizeId,
): Promise<ImageQualityReport> {
  const isJpeg = isJpegImageFile(file);
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Не удалось прочитать изображение'));
      i.src = url;
    });
    const natW = img.naturalWidth || 128;
    const natH = img.naturalHeight || 128;
    const maxSampleDim = 256;
    const sampleScale = Math.min(1, maxSampleDim / Math.max(natW, natH, 1));
    const cw = Math.max(1, Math.round(natW * sampleScale));
    const ch = Math.max(1, Math.round(natH * sampleScale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    let hasAlpha = false;
    let brightOpaqueCornerPixels = 0;
    let totalCornerSamples = 0;
    let borderOpaqueCount = 0;
    let borderTotal = 0;
    let sharpnessScore = 0;

    if (ctx) {
      ctx.imageSmoothingEnabled = sampleScale < 1;
      if (sampleScale < 1) {
        ctx.imageSmoothingQuality = 'high';
      }
      ctx.drawImage(img, 0, 0, cw, ch);
      const data = ctx.getImageData(0, 0, cw, ch).data;
      sharpnessScore = computeLaplacianSharpness(data, cw, ch);
      for (let idx = 3; idx < data.length; idx += 4) {
        if (data[idx] < 245) {
          hasAlpha = true;
          break;
        }
      }
      const cornerSpan = Math.max(4, Math.round(Math.min(cw, ch) * 0.08));
      // Sample corners & border ring
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const isBorder = x <= 1 || y <= 1 || x >= cw - 2 || y >= ch - 2;
          if (!isBorder) continue;
          const off = (y * cw + x) * 4;
          const r = data[off];
          const g = data[off + 1];
          const b = data[off + 2];
          const a = data[off + 3];
          borderTotal++;
          const isLightOpaque = a > 235 && r > 228 && g > 228 && b > 228;
          if ((x < cornerSpan || x >= cw - cornerSpan) && (y < cornerSpan || y >= ch - cornerSpan)) {
            totalCornerSamples++;
            if (isLightOpaque) brightOpaqueCornerPixels++;
          }
          if (a > 120 && !isLightOpaque) {
            borderOpaqueCount++;
          }
        }
      }
    }

    const warnings: ImageQualityReport['warnings'] = [];
    if (isJpeg) {
      warnings.push({
        code: 'jpeg_forbidden',
        message:
          'Картинка в формате JPG не поддерживает прозрачность — фон останется квадратом. Сделай прозрачный PNG через PhotoRoom или загрузи PNG.',
      });
    }
    if (
      !isJpeg &&
      !hasAlpha &&
      totalCornerSamples > 0 &&
      brightOpaqueCornerPixels / totalCornerSamples >= 0.45
    ) {
      warnings.push({
        code: 'white_bg',
        message: 'Похоже, у картинки остался белый фон — убери однотонный фон встроенным инструментом или используй PhotoRoom.',
      });
    }
    if (
      category !== 'block' &&
      borderTotal > 0 &&
      borderOpaqueCount / borderTotal >= 0.42
    ) {
      warnings.push({
        code: 'edge_clipping',
        message: 'Объект касается краёв кадра — в игре он может выглядеть обрезанным.',
      });
    }
    const aspect = natW / Math.max(1, natH);
    const maxAspect = category === 'block' ? 4.5 : 3.2;
    if (natW < 40 || natH < 40 || aspect > maxAspect || aspect < 0.31) {
      warnings.push({
        code: 'aspect_or_res',
        message: `Необычный размер или пропорции (${natW}×${natH}px) — объект может вытянуться в клетке.`,
      });
    } else if (
      category === 'block' &&
      expectedPlatformSize &&
      expectedPlatformSize !== '1x1' &&
      aspect < 1.25
    ) {
      warnings.push({
        code: 'aspect_or_res',
        message: `Выбрана широкая платформа ${expectedPlatformSize.replace('x', '×')}, а картинка квадратная (${natW}×${natH}px). Для длинной платформы лучше сделать горизонтальный PNG или переключить размер на 1×1.`,
      });
    } else if (natW < 180 || natH < 120) {
      warnings.push({
        code: 'low_sharpness',
        message: `Исходный спрайт невысокого разрешения (${natW}×${natH}px) — для чётких контуров без размытия лучше загрузить PNG от 220px.`,
      });
    } else if (sharpnessScore > 0 && sharpnessScore < 4.5) {
      warnings.push({
        code: 'low_sharpness',
        message: 'Спрайт выглядит недостаточно чётким (слегка размыт) — для лучшего качества лучше загрузить более резкий PNG без сжатия.',
      });
    }

    return {
      width: natW,
      height: natH,
      hasAlpha,
      sharpnessScore,
      isJpeg,
      warnings,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function computeBlobForegroundRatio(blob: Blob): Promise<number> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('frame load error'));
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    ctx.drawImage(img, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;
    let filled = 0;
    const total = 48 * 48;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      const isNearWhite = data[i] > 238 && data[i + 1] > 238 && data[i + 2] > 238;
      if (a > 40 && !isNearWhite) filled++;
    }
    return filled / total;
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface SheetCutCell {
  index: number;
  blob: Blob;
  previewUrl: string;
  file: File;
}

export function CustomObjectCreatorModal({
  isOpen,
  project,
  worldTitle,
  initialCategory = 'block',
  onClose,
  onCreated,
}: CustomObjectCreatorModalProps) {
  const mainFileRef = useRef<HTMLInputElement>(null);
  const sheetFileRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<CustomMaterialCategory>(initialCategory);
  const [name, setName] = useState('');
  const [idea, setIdea] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);

  const [mainFile, setMainFile] = useState<File | null>(null);
  const [mainPreviewUrl, setMainPreviewUrl] = useState('');
  const [bgModalTarget, setBgModalTarget] = useState<'main' | number | null>(null);

  const activeThemeId =
    project.runnerGame.levels[0]?.themeId ||
    inferThemeIdFromWorld(worldTitle || project.gameBrief.world || '');
  const recommendedMaterials = useMemo(
    () => getRecommendedPlatformMaterials(worldTitle || project.gameBrief.world || '', activeThemeId),
    [worldTitle, project.gameBrief.world, activeThemeId],
  );
  const [platformSize, setPlatformSize] = useState<PlatformSizeId>('2x1');
  const [platformShape, setPlatformShape] = useState<PlatformShapeId>('bridge');
  const [customShapeNote, setCustomShapeNote] = useState('');
  const [platformMaterial, setPlatformMaterial] = useState<PlatformMaterialId>(
    recommendedMaterials.materialIds[0] || 'wood',
  );
  const sizeSpec = useMemo(() => getPlatformSizeSpec(platformSize), [platformSize]);

  // Enemy settings (decoupled from sprite visuals)
  const [enemyTier, setEnemyTier] = useState<EnemyTier>('normal');
  const [enemyMovementType, setEnemyMovementType] = useState<'ground' | 'air'>('ground');
  const [enemyBehavior, setEnemyBehavior] = useState<EnemyBehavior>('patrol');
  const [enemyHp, setEnemyHp] = useState(2);
  const [enemyDamage, setEnemyDamage] = useState(1);
  const [enemySpeed, setEnemySpeed] = useState(95);
  const [enemyPatrolSpan, setEnemyPatrolSpan] = useState(145);
  const [enemyDetectRadius, setEnemyDetectRadius] = useState(220);
  const [collectibleEffect, setCollectibleEffect] =
    useState<NonNullable<ObjectItemSettings['effect']>>('points');
  const [qualityReport, setQualityReport] = useState<ImageQualityReport | null>(null);
  const [framesWarning, setFramesWarning] = useState<string | null>(null);

  // Optional enemy pose-sheet animation wizard
  const [animWizardOpen, setAnimWizardOpen] = useState(false);
  const [posePromptCopied, setPosePromptCopied] = useState(false);
  const [sheetFile, setSheetFile] = useState<File | null>(null);
  const [sheetImg, setSheetImg] = useState<HTMLImageElement | null>(null);
  const [splitX, setSplitX] = useState(50);
  const [splitY, setSplitY] = useState(50);
  const [cutCells, setCutCells] = useState<SheetCutCell[]>([]);
  const [slotMap, setSlotMap] = useState<Record<EnemyPoseSlot, number>>({
    idle: 0,
    run: 1,
    attack: 2,
    hit: 3,
  });
  const [previewPose, setPreviewPose] = useState<EnemyPoseSlot>('run');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [formatGuideOpen, setFormatGuideOpen] = useState(false);
  const [normalizedBlockFile, setNormalizedBlockFile] = useState<File | null>(null);
  const [normalizedBlockUrl, setNormalizedBlockUrl] = useState('');
  const [normalizedBlockDims, setNormalizedBlockDims] = useState<{
    width: number;
    height: number;
    note: string;
    aspectWarning?: string;
  } | null>(null);
  const [normalizedSpriteFile, setNormalizedSpriteFile] = useState<File | null>(null);
  const [normalizedSpriteUrl, setNormalizedSpriteUrl] = useState('');
  const [heroRefUrl, setHeroRefUrl] = useState<string | undefined>(undefined);
  const [surfaceRefUrl, setSurfaceRefUrl] = useState<string | undefined>(undefined);
  const rawMainFileRef = useRef<File | null>(null);
  const skipAutoNormRef = useRef(false);
  const [transformValue, setTransformValue] = useState<UnifiedAssetTransformValue>({
    visualScale: 1,
    visualOffsetX: 0,
    visualOffsetY: 0,
    surfaceOffsetPx: 0,
    decorPlacement: 'ground',
  });

  useEffect(() => {
    if (isOpen) {
      setCategory(initialCategory);
      setErrorMsg('');
      setTransformValue({
        visualScale: 1,
        visualOffsetX: 0,
        visualOffsetY: 0,
        surfaceOffsetPx: 0,
        decorPlacement:
          initialCategory === 'decor'
            ? inferDefaultDecorPlacement(name || idea || mainFile?.name)
            : undefined,
      });
    }
  }, [isOpen, initialCategory]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const objectUrls: string[] = [];
    const resolveAny = async (ref?: string): Promise<string | undefined> => {
      if (!ref) return undefined;
      if (ref.startsWith('blob:')) {
        const rec = await getAssetBlob(project.projectId, ref.slice(5));
        if (!rec?.blob) return undefined;
        const u = URL.createObjectURL(rec.blob);
        objectUrls.push(u);
        return u;
      }
      if (ref.startsWith('preset:')) {
        return (await resolvePresetAssetDataUrlAsync(ref)) || resolvePresetAssetDataUrl(ref);
      }
      return ref;
    };
    const firstSolidRef =
      project.runnerGame.levels[0]?.tilemap?.cells.find((c) => c.kind === 'solid')?.ref || '';
    const surfaceRef =
      project.runnerGame.levels[0]?.groundRef || firstSolidRef || 'preset:tile:forest-ground';

    void (async () => {
      const [heroUrl, surfUrl] = await Promise.all([
        resolveAny(project.runnerGame.character.poses.idle),
        resolveAny(surfaceRef),
      ]);
      if (!active) {
        objectUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setHeroRefUrl(heroUrl);
      setSurfaceRefUrl(surfUrl);
    })();
    return () => {
      active = false;
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [isOpen, project.projectId, project.runnerGame.character.poses.idle, project.runnerGame.levels]);

  useEffect(() => {
    if (!mainFile) {
      setMainPreviewUrl('');
      setQualityReport(null);
      setNormalizedBlockFile(null);
      setNormalizedBlockUrl('');
      setNormalizedBlockDims(null);
      setNormalizedSpriteFile(null);
      setNormalizedSpriteUrl('');
      return;
    }
    const url = URL.createObjectURL(mainFile);
    setMainPreviewUrl(url);
    let active = true;
    let createdNormUrl = '';
    let createdSpriteNormUrl = '';

    void (async () => {
      try {
        const rep = await analyzeCustomObjectImage(
          mainFile,
          category,
          category === 'block' ? platformSize : undefined,
        );
        if (!active) return;
        setQualityReport(rep);
        if (skipAutoNormRef.current) {
          skipAutoNormRef.current = false;
          setNormalizedBlockFile(null);
          setNormalizedBlockUrl('');
          setNormalizedBlockDims(null);
          setNormalizedSpriteFile(null);
          setNormalizedSpriteUrl('');
          return;
        }
        if (category === 'block' && !rep.isJpeg && rep.hasAlpha) {
          const norm = await normalizePlatformImageFile(mainFile, platformSize);
          if (!active) return;
          createdNormUrl = URL.createObjectURL(norm.file);
          setNormalizedBlockFile(norm.file);
          setNormalizedBlockUrl(createdNormUrl);
          setNormalizedSpriteFile(null);
          setNormalizedSpriteUrl('');
          const curSpec = getPlatformSizeSpec(platformSize);
          setNormalizedBlockDims({
            width: norm.normalizedWidth,
            height: norm.normalizedHeight,
            note:
              norm.trimmedMarginPercent > 3
                ? `Лишние прозрачные поля обрезаны (−${norm.trimmedMarginPercent}%), пропорции сохранены (${norm.normalizedWidth}×${norm.normalizedHeight} px под ${curSpec.ratioLabel}).`
                : `Платформа нормализована с сохранением пропорций (${norm.normalizedWidth}×${norm.normalizedHeight} px под ${curSpec.ratioLabel}).`,
            aspectWarning: norm.aspectEvaluation.warning,
          });
        } else if (category !== 'block' && !rep.isJpeg && rep.hasAlpha) {
          const normObj = await normalizeObjectSpriteFile(
            mainFile,
            category === 'decor' ? 768 : 512,
          );
          if (!active) return;
          createdSpriteNormUrl = URL.createObjectURL(normObj.file);
          setNormalizedSpriteFile(normObj.file);
          setNormalizedSpriteUrl(createdSpriteNormUrl);
          setNormalizedBlockFile(null);
          setNormalizedBlockUrl('');
          setNormalizedBlockDims(null);
          if (category === 'decor') {
            const smartScale = computeSmartDefaultDecorScale(
              normObj.normalizedWidth,
              normObj.normalizedHeight,
            );
            setTransformValue((prev) => ({
              ...prev,
              visualScale: smartScale,
              visualOffsetX: 0,
              visualOffsetY: 0,
            }));
          }
        } else {
          setNormalizedBlockFile(null);
          setNormalizedBlockUrl('');
          setNormalizedBlockDims(null);
          setNormalizedSpriteFile(null);
          setNormalizedSpriteUrl('');
        }
      } catch {
        if (active) {
          setQualityReport(null);
          setNormalizedBlockFile(null);
          setNormalizedBlockUrl('');
          setNormalizedBlockDims(null);
          setNormalizedSpriteFile(null);
          setNormalizedSpriteUrl('');
        }
      }
    })();

    return () => {
      active = false;
      URL.revokeObjectURL(url);
      if (createdNormUrl) URL.revokeObjectURL(createdNormUrl);
      if (createdSpriteNormUrl) URL.revokeObjectURL(createdSpriteNormUrl);
    };
  }, [mainFile, category, platformSize]);

  useEffect(() => {
    if (!sheetFile) {
      setSheetImg(null);
      return;
    }
    const url = URL.createObjectURL(sheetFile);
    const img = new Image();
    img.onload = () => setSheetImg(img);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [sheetFile]);

  // Slice 2x2 sheet whenever sheetImg or splitX/splitY updates
  useEffect(() => {
    if (!sheetImg) {
      setCutCells([]);
      return;
    }
    let active = true;
    const slice = async () => {
      const w = sheetImg.naturalWidth;
      const h = sheetImg.naturalHeight;
      const mx = Math.round((w * splitX) / 100);
      const my = Math.round((h * splitY) / 100);
      const regions = [
        { x: 0, y: 0, rw: mx, rh: my },
        { x: mx, y: 0, rw: w - mx, rh: my },
        { x: 0, y: my, rw: mx, rh: h - my },
        { x: mx, y: my, rw: w - mx, rh: h - my },
      ];
      const next: SheetCutCell[] = [];
      for (let i = 0; i < regions.length; i++) {
        const reg = regions[i];
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(32, reg.rw);
        canvas.height = Math.max(32, reg.rh);
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.drawImage(sheetImg, reg.x, reg.y, reg.rw, reg.rh, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
        if (!blob) continue;
        const f = new File([blob], `enemy-pose-${i + 1}.png`, { type: 'image/png' });
        const previewUrl = URL.createObjectURL(blob);
        next.push({ index: i, blob, previewUrl, file: f });
      }
      if (!active) {
        next.forEach((c) => URL.revokeObjectURL(c.previewUrl));
        return;
      }
      setCutCells((prev) => {
        prev.forEach((c) => URL.revokeObjectURL(c.previewUrl));
        return next;
      });
      if (next.length === 4) {
        const ratios = await Promise.all(next.map((c) => computeBlobForegroundRatio(c.blob)));
        if (!active) return;
        const maxR = Math.max(...ratios);
        const minR = Math.min(...ratios);
        if (minR < 0.015) {
          setFramesWarning('Один из 4 кадров почти пустой — сдвинь ползунки «Центр X / Y».');
        } else if (maxR / Math.max(0.01, minR) > 3.2) {
          setFramesWarning('Кадры сильно отличаются по масштабу — поправь линии нарезки 2×2.');
        } else {
          setFramesWarning(null);
        }
      } else {
        setFramesWarning(null);
      }
    };
    void slice();
    return () => {
      active = false;
    };
  }, [sheetImg, splitX, splitY]);

  const generatedPrompt = useMemo(
    () =>
      buildCategoryPrompt({
        category,
        name,
        idea,
        worldTitle,
        visualStyle: project.gameBrief.visualStyle,
        moodPalette: project.gameBrief.moodPalette,
        platformSize,
        platformShape,
        customShapeNote,
        platformMaterial,
        projectBrief: project.gameBrief,
      }),
    [
      category,
      name,
      idea,
      worldTitle,
      project.gameBrief,
      platformSize,
      platformShape,
      customShapeNote,
      platformMaterial,
    ],
  );

  const poseSheetPrompt = useMemo(
    () =>
      buildEnemyPoseSheetPrompt({
        name,
        idea,
        worldTitle,
        visualStyle: project.gameBrief.visualStyle,
      }),
    [name, idea, worldTitle, project.gameBrief.visualStyle],
  );

  if (!isOpen) return null;

  const handleCopyPrompt = async (text: string, isPose: boolean) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
    soundFx.playClick();
    if (isPose) {
      setPosePromptCopied(true);
      window.setTimeout(() => setPosePromptCopied(false), 1800);
    } else {
      setPromptCopied(true);
      window.setTimeout(() => setPromptCopied(false), 1800);
    }
  };

  const handleSaveMaterial = async () => {
    if (!mainFile) {
      setErrorMsg('Сначала загрузи прозрачный PNG-файл объекта!');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const techCheck = await runTechnicalImageCheck(
        mainFile,
        category === 'block' ? 'platform' : 'object',
        category === 'block' ? { expectedPlatformSize: platformSize } : undefined,
      );
      if (!techCheck.passed) {
        setErrorMsg(
          techCheck.warnings[0] ||
            'Картинки JPG не подходят, потому что не поддерживают прозрачность. Сделай прозрачный PNG через PhotoRoom.',
        );
        soundFx.playError();
        setSaving(false);
        return;
      }
      let fileToSave = mainFile;
      let dims =
        qualityReport ??
        (await analyzeCustomObjectImage(
          mainFile,
          category,
          category === 'block' ? platformSize : undefined,
        ));
      if (category === 'block') {
        if (normalizedBlockFile && normalizedBlockDims) {
          fileToSave = normalizedBlockFile;
          dims = {
            ...dims,
            width: normalizedBlockDims.width,
            height: normalizedBlockDims.height,
          };
        } else if (mainFile !== rawMainFileRef.current) {
          const norm = await normalizePlatformImageFile(mainFile, platformSize);
          fileToSave = norm.file;
          dims = {
            ...dims,
            width: norm.normalizedWidth,
            height: norm.normalizedHeight,
            hasAlpha: norm.hasAlpha || dims.hasAlpha,
          };
        }
      } else if (normalizedSpriteFile) {
        fileToSave = normalizedSpriteFile;
      }
      const assetId = `custom-${category}-${Date.now()}`;
      const selectedMeta = CATEGORY_CARDS.find((c) => c.id === category)!;
      const label = name.trim() || mainFile.name.replace(/\.[^.]+$/, '') || selectedMeta.title;
      const resolvedDecorPlacement: DecorPlacementMode | undefined =
        category === 'decor'
          ? transformValue.decorPlacement || inferDefaultDecorPlacement(label || mainFile.name)
          : undefined;

      const rawOriginal = rawMainFileRef.current || mainFile;
      await saveAssetBlob(project.projectId, assetId, fileToSave, fileToSave.name);
      const { originalAssetId, backupRecord } = await saveOriginalAssetBackup({
        projectId: project.projectId,
        targetAssetId: assetId,
        originalFile: rawOriginal,
        label,
      });
      const objectUrl = URL.createObjectURL(fileToSave);
      const ref = `blob:${assetId}`;
      const extraObjectUrls: Record<string, string> = {};
      let enemyProfile: Partial<EnemyProfileConfig> | undefined;

      if (category === 'enemy') {
        const attackType: EnemyAttackType =
          enemyBehavior === 'ranged'
            ? 'ranged'
            : enemyBehavior === 'patrol'
              ? 'contact'
              : 'melee';
        let customFrames: EnemyCustomFrames | undefined;
        if (animWizardOpen && cutCells.length > 0) {
          customFrames = {};
          for (const slot of ENEMY_POSE_SLOTS) {
            const cellIdx = slotMap[slot.key];
            const cell = cutCells[cellIdx];
            if (!cell) continue;
            const frameId = `${assetId}-frame-${slot.key}`;
            await saveAssetBlob(project.projectId, frameId, cell.blob, cell.file.name);
            const frameRef = `blob:${frameId}`;
            extraObjectUrls[frameRef] = URL.createObjectURL(cell.blob);
            customFrames[slot.key] = [frameRef];
          }
        }
        const resolvedMovementType: EnemyMovementType =
          enemyTier === 'boss'
            ? 'boss'
            : enemyBehavior === 'fly'
              ? 'air'
              : enemyMovementType;
        enemyProfile = {
          name: label,
          description: idea.trim() || 'Свой враг, созданный с помощью ИИ',
          tier: enemyTier,
          movementType: resolvedMovementType,
          hp: enemyHp,
          maxHp: enemyHp,
          damage: enemyDamage,
          speed: enemySpeed,
          detectRadius: enemyTier === 'boss' ? Math.max(260, enemyDetectRadius) : enemyDetectRadius,
          attackRange: enemyBehavior === 'ranged' ? 255 : 54,
          attackType,
          behavior: enemyBehavior,
          patrolSpan: enemyTier === 'boss' ? Math.max(200, enemyPatrolSpan) : enemyPatrolSpan,
          attackCooldown: enemyBehavior === 'ranged' ? 1.85 : 1.25,
          rewardPoints: enemyTier === 'boss' ? 150 : enemyTier === 'elite' ? 50 : 25,
          ...(enemyTier === 'boss' ? { bossPhaseThreshold: 0.5, rewardDrop: 'heart' as const } : {}),
          projectileColor: '#38BDF8',
          ...(customFrames ? { customFrames } : {}),
        };
      }

      const assetRecord: AssetRecord = {
        assetId,
        fileName: fileToSave.name,
        mimeType: fileToSave.type || 'image/png',
        size: fileToSave.size,
        width: dims.width,
        height: dims.height,
        hasAlpha: dims.hasAlpha,
        purpose: selectedMeta.purpose,
        label,
        userLevelMaterial: true,
        materialRole: category,
        originalAssetId,
        visualScale: transformValue.visualScale,
        visualOffsetX: transformValue.visualOffsetX,
        visualOffsetY: transformValue.visualOffsetY,
        surfaceOffsetPx: transformValue.surfaceOffsetPx ?? 0,
        ...(resolvedDecorPlacement ? { decorPlacement: resolvedDecorPlacement } : {}),
        ...(category === 'block'
          ? {
              platformSize,
              spanCols: sizeSpec.widthCells,
              widthCells: sizeSpec.widthCells,
              heightCells: sizeSpec.heightCells,
              platformShape,
              platformMaterial,
              platformPlacementMode: sizeSpec.placementMode,
            }
          : {}),
        ...(enemyProfile ? { enemyProfile } : {}),
        createdAt: new Date().toISOString(),
      };

      if (
        project.ownerProfileId &&
        project.ownerProfileId !== UNASSIGNED_PROFILE_ID &&
        category !== 'hazard'
      ) {
        const libCat =
          category === 'block'
            ? 'platforms'
            : category === 'collectible'
              ? 'bonuses'
              : category === 'decor'
                ? 'decorations'
                : 'enemies';
        await saveCustomAssetToLibrary({
          ownerProfileId: project.ownerProfileId,
          category: libCat,
          title: label,
          tags: [
            worldTitle,
            category,
            idea.trim(),
            ...(category === 'block' ? [sizeSpec.ratioLabel, platformShape, platformMaterial] : []),
          ].filter(Boolean),
          purpose: selectedMeta.purpose,
          materialRole: category,
          blob: fileToSave,
          fileName: fileToSave.name,
          width: dims.width,
          height: dims.height,
          hasAlpha: dims.hasAlpha,
          source: 'custom-creator',
          originalAssetId,
          visualScale: transformValue.visualScale,
          visualOffsetX: transformValue.visualOffsetX,
          visualOffsetY: transformValue.visualOffsetY,
          surfaceOffsetPx: transformValue.surfaceOffsetPx ?? 0,
          ...(resolvedDecorPlacement ? { decorPlacement: resolvedDecorPlacement } : {}),
          ...(category === 'block'
            ? {
                platformStyle: platformMaterial,
                platformSize,
                spanCols: sizeSpec.widthCells,
                widthCells: sizeSpec.widthCells,
                heightCells: sizeSpec.heightCells,
                platformShape,
                platformMaterial,
                platformPlacementMode: sizeSpec.placementMode,
              }
            : {}),
          ...(category === 'collectible'
            ? {
                collectibleEffect:
                  collectibleEffect === 'lose_life' || collectibleEffect === 'lose_points'
                    ? 'points'
                    : collectibleEffect,
              }
            : {}),
        }).catch(() => {});
      }

      soundFx.playSuccess();
      onCreated({
        assetRecord,
        backupRecord,
        ref,
        category,
        objectUrl,
        extraObjectUrls,
        enemyProfile,
        ...(category === 'collectible' ? { collectibleEffect } : {}),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось сохранить объект');
    } finally {
      setSaving(false);
    }
  };

  const bgTargetFile =
    bgModalTarget === 'main'
      ? mainFile
      : typeof bgModalTarget === 'number'
        ? (cutCells[bgModalTarget]?.file ?? null)
        : null;

  return (
    <div className="fixed inset-0 z-[75] bg-[#0B1218]/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-3xl bg-[#111A24] border border-[#26384B] text-[#F1F5F9] shadow-2xl overflow-hidden my-auto max-h-[94dvh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-[#152230] border-b border-[#26384B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FBBF24] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-extrabold text-base sm:text-lg text-white">
                Создать свой объект с помощью ИИ
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Выбери тип, опиши идею на русском и загрузи картинку прямо в свой уровень
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] w-10 rounded-xl bg-[#1C2B3A] border border-[#2F455C] text-[#CBD5E1] hover:text-white flex items-center justify-center cursor-pointer"
            title="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* 1. Category */}
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8] mb-2">
              1. Что создаём для уровня?
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {CATEGORY_CARDS.map((card) => {
                const active = category === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setCategory(card.id);
                      if (card.id === 'decor') {
                        setTransformValue((prev) => ({
                          ...prev,
                          decorPlacement: inferDefaultDecorPlacement(name || idea || mainFile?.name),
                        }));
                      }
                    }}
                    className={`min-h-[64px] text-left rounded-2xl p-3 border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#20B5A7]/15 border-[#20B5A7] text-white'
                        : 'bg-[#172330] border-[#26384B] text-[#CBD5E1] hover:border-[#3B556E]'
                    }`}
                  >
                    <div className="font-extrabold text-xs leading-tight">{card.title}</div>
                    <div className="text-[11px] text-[#94A3B8] mt-1 leading-tight">{card.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Platform Size, Shape & Material (when creating a platform) */}
          {category === 'block' && (
            <div className="space-y-4 bg-[#15202C] border border-[#25374A] rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#FBBF24]">
                    Размер, форма и материал платформы
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    Выбери 1×1 (модульный блок), 2×1 (широкая цельная платформа) или 3×1 (длинный мост).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setFormatGuideOpen(true);
                  }}
                  className="min-h-[32px] px-3 py-1 rounded-xl border border-[#20B5A7]/50 bg-[#12232B] hover:border-[#20B5A7] text-[11px] font-extrabold text-[#5EEAD4] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Как выбрать формат?</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {PLATFORM_SIZE_OPTIONS.map((opt) => {
                  const active = platformSize === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setPlatformSize(opt.id);
                      }}
                      className={`rounded-xl p-2.5 border text-left transition-all cursor-pointer flex flex-col gap-2 ${
                        active
                          ? 'bg-[#20B5A7]/15 border-[#20B5A7] text-white'
                          : 'bg-[#0D1620] border-[#2C4157] text-[#CBD5E1] hover:border-[#3B556E]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={getPlatformSizeSvgDataUrl(opt.id)}
                          alt={opt.title}
                          className="w-16 h-12 rounded-lg bg-white/95 p-1 object-contain shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold leading-tight">
                            {opt.title} — {opt.ratioLabel}
                          </div>
                          <div className="text-[10px] text-[#5EEAD4] mt-0.5">{opt.placementLabel}</div>
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#0B1218]/75 border border-[#25374A] px-2 py-1.5 text-[10px] leading-snug space-y-0.5">
                        <div className="font-extrabold text-[#5EEAD4]">
                          {opt.generationFormatHint}
                        </div>
                        <div className="text-[#94A3B8]">{opt.generationFormatExplanation}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {PLATFORM_SHAPE_OPTIONS.map((shape) => {
                  const active = platformShape === shape.id;
                  return (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setPlatformShape(shape.id);
                      }}
                      className={`rounded-xl p-2 border text-left transition-all cursor-pointer space-y-1.5 ${
                        active
                          ? 'bg-[#20B5A7]/15 border-[#20B5A7] text-white'
                          : 'bg-[#0D1620] border-[#2C4157] text-[#CBD5E1] hover:border-[#3B556E]'
                      }`}
                    >
                      <img
                        src={getPlatformShapeSvgDataUrl(shape.id)}
                        alt={shape.title}
                        className="w-full h-11 rounded-lg bg-white/95 p-1 object-contain"
                      />
                      <div className="text-[11px] font-bold leading-tight">{shape.title}</div>
                    </button>
                  );
                })}
              </div>

              {platformShape === 'custom' && (
                <input
                  type="text"
                  value={customShapeNote}
                  onChange={(e) => setCustomShapeNote(e.target.value)}
                  placeholder="Опиши свою форму платформы (сбоку, с ровным верхом)"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0D1620] border border-[#20B5A7] text-xs text-white placeholder-[#64748B]"
                />
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {PLATFORM_MATERIAL_OPTIONS.map((mat) => {
                  const active = platformMaterial === mat.id;
                  const isWorldRec = recommendedMaterials.materialIds.includes(mat.id);
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setPlatformMaterial(mat.id);
                      }}
                      className={`rounded-xl p-2 border text-left transition-all cursor-pointer space-y-1 ${
                        active
                          ? 'bg-[#20B5A7]/15 border-[#20B5A7] text-white'
                          : isWorldRec
                            ? 'bg-[#0D1620] border-[#20B5A7]/45 text-[#CBD5E1]'
                            : 'bg-[#0D1620] border-[#2C4157] text-[#CBD5E1] hover:border-[#3B556E]'
                      }`}
                    >
                      <img
                        src={getPlatformMaterialSvgDataUrl(mat.id)}
                        alt={mat.title}
                        className="w-full h-11 rounded-lg bg-white/95 p-0.5 object-contain"
                      />
                      <div className="text-[11px] font-bold leading-tight">{mat.title}</div>
                      {isWorldRec && (
                        <div className="text-[9px] font-extrabold text-[#5EEAD4]">К миру</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. Name & Idea + Auto Prompt */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3 bg-[#15202C] border border-[#25374A] rounded-2xl p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                2. Назови и опиши идею
              </p>
              <div>
                <label className="block text-xs font-bold text-[#CBD5E1] mb-1">
                  Название
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    category === 'enemy'
                      ? 'Например: Кристальный жук'
                      : category === 'collectible'
                        ? 'Например: Звёздная ягода'
                        : 'Например: Светящийся мостик'
                  }
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#0D1620] border border-[#2C4157] text-sm text-white placeholder-[#64748B] focus:outline-none focus:border-[#20B5A7]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#CBD5E1] mb-1">
                  Краткое описание идеи (каким его нарисовать ИИ)
                </label>
                <textarea
                  rows={3}
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder="Например: светящийся изумрудный жук с маленькими крыльями и золотыми глазами"
                  className="w-full px-3 py-2 rounded-xl bg-[#0D1620] border border-[#2C4157] text-sm text-white placeholder-[#64748B] focus:outline-none focus:border-[#20B5A7] resize-none"
                />
              </div>
              {category === 'collectible' && (
                <div>
                  <label className="block text-xs font-bold text-[#CBD5E1] mb-1">
                    Что делает бонус при сборе?
                  </label>
                  <select
                    value={collectibleEffect}
                    onChange={(e) =>
                      setCollectibleEffect(e.target.value as NonNullable<ObjectItemSettings['effect']>)
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#0D1620] border border-[#2C4157] text-xs font-bold text-white focus:outline-none focus:border-[#20B5A7]"
                  >
                    {SUPPORTED_BONUS_EFFECTS.map((eff) => (
                      <option key={eff.id} value={eff.id}>
                        {eff.title} — {eff.description}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="bg-[#15202C] border border-[#25374A] rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#FBBF24]">
                    Готовый промпт для нейросети
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt(generatedPrompt, false)}
                    className="min-h-[36px] px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {promptCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{promptCopied ? 'Скопировано!' : 'Копировать промпт'}</span>
                  </button>
                </div>
                <p className="text-xs text-[#E2E8F0] leading-relaxed bg-[#0D1620] border border-[#25374A] rounded-xl p-3">
                  {generatedPrompt}
                </p>
              </div>
              <p className="text-[11px] text-[#94A3B8]">
                Прозрачный фон нужен, чтобы объект не закрывал фон мира белым квадратом. Для блоков 1×1 делай бесшовные левый и правый края, а фон очищай встроенным инструментом или через PhotoRoom (сложный фон).
              </p>
            </div>
          </div>

          {/* 3. Upload PNG + Unified Background Guide + Live Platform Preview */}
          <div className="bg-[#15202C] border border-[#25374A] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                3. Загрузи прозрачный PNG-объект
              </p>
              {qualityReport && (
                <span
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold ${
                    qualityReport.isJpeg
                      ? 'bg-rose-500/20 text-rose-200'
                      : qualityReport.hasAlpha
                        ? 'bg-[#123A36] text-[#5EEAD4]'
                        : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  {qualityReport.isJpeg
                    ? 'JPG не подходит — нужен PNG'
                    : qualityReport.hasAlpha
                      ? 'Прозрачный PNG готов ✓'
                      : 'Есть непрозрачный фон'}
                </span>
              )}
            </div>

            <AssetBackgroundHelp
              variant="dark"
              compact
              objectLabel={
                category === 'block'
                  ? 'твоя платформа'
                  : category === 'collectible'
                    ? 'твой бонус'
                    : category === 'enemy'
                      ? 'твой враг'
                      : category === 'hazard'
                        ? 'опасная преграда'
                        : 'твоя декорация'
              }
              onOpenBuiltInRemover={mainFile ? () => setBgModalTarget('main') : undefined}
              platformFormatInfo={
                category === 'block'
                  ? {
                      sizeLabel: sizeSpec.ratioLabel,
                      formatRatio: sizeSpec.generationFormatRatio,
                      formatName: sizeSpec.generationFormatName,
                      explanation: sizeSpec.generationFormatExplanation,
                      onOpenFormatGuide: () => {
                        soundFx.playClick();
                        setFormatGuideOpen(true);
                      },
                    }
                  : undefined
              }
            />

            <div className="flex flex-wrap items-center gap-4">
              {category !== 'block' && (
                <div className="w-24 h-24 rounded-2xl bg-[#0D1620] border border-[#2C4157] flex items-center justify-center overflow-hidden shrink-0">
                  {mainPreviewUrl ? (
                    <img
                      src={mainPreviewUrl}
                      alt={name || 'Превью'}
                      className="w-20 h-20 object-contain"
                    />
                  ) : (
                    <span className="text-[11px] text-[#64748B] text-center px-2">Нет картинки</span>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <input
                  ref={mainFileRef}
                  type="file"
                  accept="image/png,image/webp,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (isJpegImageFile(f)) {
                        setErrorMsg(
                          'Картинки JPG не поддерживают прозрачность — фон останется квадратом. Сделай прозрачный PNG через PhotoRoom и загрузи снова.',
                        );
                        soundFx.playError();
                      } else {
                        setErrorMsg('');
                        rawMainFileRef.current = f;
                        skipAutoNormRef.current = false;
                        setMainFile(f);
                        if (category === 'decor') {
                          setTransformValue((prev) => ({
                            ...prev,
                            decorPlacement: inferDefaultDecorPlacement(name || idea || f.name),
                          }));
                        }
                      }
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => mainFileRef.current?.click()}
                  className="min-h-[42px] px-4 rounded-xl bg-[#20B5A7] hover:bg-[#19998D] text-[#071318] font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{mainFile ? 'Заменить PNG' : 'Загрузить PNG'}</span>
                </button>
                <button
                  type="button"
                  disabled={!mainFile}
                  onClick={() => setBgModalTarget('main')}
                  className={`min-h-[42px] px-4 rounded-xl border font-bold text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    qualityReport && !qualityReport.hasAlpha
                      ? 'bg-[#9679DD] border-[#B49DF2] text-white'
                      : 'bg-[#1C2B3A] border-[#344B63] hover:border-[#20B5A7] text-[#E2E8F0]'
                  }`}
                >
                  <Eraser className="w-4 h-4" />
                  <span>Убрать однотонный фон</span>
                </button>
              </div>
            </div>

            {category === 'block' && (
              <PlatformPreviewPanel
                project={project}
                previewSrc={(normalizedBlockUrl || mainPreviewUrl) || undefined}
                sizeId={platformSize}
                hasAlpha={qualityReport?.hasAlpha}
                width={normalizedBlockDims?.width ?? qualityReport?.width}
                height={normalizedBlockDims?.height ?? qualityReport?.height}
                themeId={activeThemeId}
                variant="dark"
                defaultTab="grid"
                normalizationNote={normalizedBlockDims?.note}
                aspectWarning={normalizedBlockDims?.aspectWarning}
                transformOverride={transformValue}
              />
            )}

            {mainFile && (
              <div className="rounded-2xl bg-white p-3 text-[#263D45]">
                <UnifiedAssetTransformEditor
                  compact
                  mode={
                    category === 'block'
                      ? 'platform'
                      : category === 'collectible'
                        ? 'collectible'
                        : category === 'hazard'
                          ? 'hazard'
                          : category === 'enemy'
                            ? 'enemy'
                            : 'decor'
                  }
                  title="Настройка размера, положения и опоры на игровой сетке"
                  imageSrc={normalizedBlockUrl || normalizedSpriteUrl || mainPreviewUrl}
                  imageAlt={name || 'Объект'}
                  heroReferenceSrc={heroRefUrl}
                  heroReferenceMetrics={(() => {
                    const hgp = resolveEffectiveHeroConfig(project, 0);
                    const ch = project.runnerGame.character;
                    return {
                      scale: ch.scale ?? 1,
                      widthCells: hgp.widthCells,
                      heightCells: hgp.heightCells,
                      baselineOffset: ch.baselineOffset ?? ch.spriteSettings?.offsetY ?? 0,
                      stateScale: ch.spriteSettings?.perStateMeta?.idle?.scale ?? 1,
                    };
                  })()}
                  platformSurfaceSrc={surfaceRefUrl}
                  platformSize={category === 'block' ? platformSize : undefined}
                  enemyMovementType={
                    category === 'enemy'
                      ? enemyTier === 'boss'
                        ? 'boss'
                        : enemyBehavior === 'fly'
                          ? 'air'
                          : enemyMovementType
                      : undefined
                  }
                  value={transformValue}
                  onChange={setTransformValue}
                  canRevertOriginal={Boolean(
                    rawMainFileRef.current &&
                      (normalizedBlockFile ||
                        normalizedSpriteFile ||
                        mainFile !== rawMainFileRef.current),
                  )}
                  onRevertOriginal={() => {
                    if (!rawMainFileRef.current) return;
                    skipAutoNormRef.current = true;
                    setNormalizedBlockFile(null);
                    setNormalizedBlockUrl('');
                    setNormalizedBlockDims(null);
                    setNormalizedSpriteFile(null);
                    setNormalizedSpriteUrl('');
                    setMainFile(rawMainFileRef.current);
                    setTransformValue({
                      visualScale: 1,
                      visualOffsetX: 0,
                      visualOffsetY: 0,
                      surfaceOffsetPx: 0,
                      decorPlacement:
                        category === 'decor'
                          ? inferDefaultDecorPlacement(name || idea || rawMainFileRef.current.name)
                          : undefined,
                    });
                    soundFx.playSuccess();
                  }}
                />
              </div>
            )}

            {qualityReport && qualityReport.warnings.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 space-y-2">
                {qualityReport.warnings.map((w) => (
                  <div
                    key={w.code}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200 font-semibold"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{w.message}</span>
                    </span>
                    {w.code === 'white_bg' && mainFile && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBgModalTarget('main')}
                          className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-[11px] cursor-pointer"
                        >
                          Убрать белый фон
                        </button>
                        <a
                          href="https://www.photoroom.com/tools/background-remover"
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-[#1C2B3A] border border-amber-300/40 text-amber-100 font-bold text-[11px] inline-flex items-center gap-1"
                        >
                          <span>PhotoRoom</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Enemy behavior & optional animation wizard */}
          {category === 'enemy' && (
            <div className="space-y-4 bg-[#15202C] border border-[#2B3E54] rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#FBBF24]">
                    4. Настрой класс, поведение и силу противника
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    Работает сразу с одной картинкой! Меняй параметры в любой момент.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {(['normal', 'elite', 'boss'] as EnemyTier[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setEnemyTier(t);
                        if (t === 'boss' && enemyHp < 6) setEnemyHp(8);
                        if (t === 'elite' && enemyHp < 2) setEnemyHp(3);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                        enemyTier === t
                          ? t === 'boss'
                            ? 'bg-[#C64528] border-[#C64528] text-white'
                            : 'bg-[#20B5A7] border-[#20B5A7] text-[#071318]'
                          : 'bg-[#0D1620] border-[#2C4157] text-[#CBD5E1]'
                      }`}
                    >
                      {ENEMY_TIER_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                    Поведение в игре
                  </label>
                  <select
                    value={enemyBehavior}
                    onChange={(e) => {
                      const nextBeh = e.target.value as EnemyBehavior;
                      setEnemyBehavior(nextBeh);
                      if (nextBeh === 'fly' && enemyTier !== 'boss') {
                        setEnemyMovementType('air');
                      }
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D1620] border border-[#2C4157] text-xs font-bold text-white"
                  >
                    {(Object.keys(ENEMY_BEHAVIOR_LABELS) as EnemyBehavior[]).map((beh) => (
                      <option key={beh} value={beh}>
                        {ENEMY_BEHAVIOR_LABELS[beh]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                    Здоровье (HP): {enemyHp}
                  </label>
                  <div className="flex gap-1.5">
                    {(enemyTier === 'boss' ? [6, 8, 10, 12] : [1, 2, 3, 4]).map((hpVal) => (
                      <button
                        key={hpVal}
                        type="button"
                        onClick={() => setEnemyHp(hpVal)}
                        className={`flex-1 min-h-[40px] rounded-xl font-extrabold text-xs border cursor-pointer ${
                          enemyHp === hpVal
                            ? 'bg-[#20B5A7] border-[#20B5A7] text-[#071318]'
                            : 'bg-[#0D1620] border-[#2C4157] text-[#CBD5E1]'
                        }`}
                      >
                        {hpVal}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                    Урон герою: {enemyDamage}
                  </label>
                  <div className="flex gap-1.5">
                    {[1, 2].map((dmgVal) => (
                      <button
                        key={dmgVal}
                        type="button"
                        onClick={() => setEnemyDamage(dmgVal)}
                        className={`flex-1 min-h-[40px] rounded-xl font-extrabold text-xs border cursor-pointer ${
                          enemyDamage === dmgVal
                            ? 'bg-[#F59E0B] border-[#F59E0B] text-[#111827]'
                            : 'bg-[#0D1620] border-[#2C4157] text-[#CBD5E1]'
                        }`}
                      >
                        -{dmgVal} ❤️
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                    Скорость: {enemySpeed}
                  </label>
                  <input
                    type="range"
                    min={50}
                    max={170}
                    step={5}
                    value={enemySpeed}
                    onChange={(e) => setEnemySpeed(Number(e.target.value))}
                    className="w-full accent-[#20B5A7] h-9"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                {enemyTier !== 'boss' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                      Тип размещения
                    </label>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'ground', label: 'Наземный' },
                          { id: 'air', label: 'Воздушный' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setEnemyMovementType(opt.id);
                            if (opt.id === 'air' && (enemyBehavior === 'patrol' || enemyBehavior === 'guard')) {
                              setEnemyBehavior('fly');
                            } else if (opt.id === 'ground' && enemyBehavior === 'fly') {
                              setEnemyBehavior('patrol');
                            }
                          }}
                          className={`flex-1 min-h-[36px] rounded-xl font-extrabold text-xs border cursor-pointer ${
                            enemyMovementType === opt.id
                              ? opt.id === 'air'
                                ? 'bg-[#0284C7] border-[#0284C7] text-white'
                                : 'bg-[#20B5A7] border-[#20B5A7] text-[#071318]'
                              : 'bg-[#0D1620] border-[#2C4157] text-[#CBD5E1]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                    Зона патруля: {enemyPatrolSpan} px
                  </label>
                  <input
                    type="range"
                    min={70}
                    max={360}
                    step={10}
                    value={enemyPatrolSpan}
                    onChange={(e) => setEnemyPatrolSpan(Number(e.target.value))}
                    className="w-full accent-[#F59E0B]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1] mb-1">
                    Радиус обнаружения: {enemyDetectRadius} px
                  </label>
                  <input
                    type="range"
                    min={110}
                    max={440}
                    step={10}
                    value={enemyDetectRadius}
                    onChange={(e) => setEnemyDetectRadius(Number(e.target.value))}
                    className="w-full accent-[#9679DD]"
                  />
                </div>
              </div>

              {/* Optional Pose-Sheet Animation Wizard */}
              <div className="border-t border-[#25374A] pt-3">
                <button
                  type="button"
                  onClick={() => setAnimWizardOpen((v) => !v)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#1C2A3A] border border-[#344B63] hover:border-[#A78BFA] text-xs font-extrabold text-[#E2E8F0] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Film className="w-4 h-4 text-[#A78BFA]" />
                  <span>
                    {animWizardOpen
                      ? 'Скрыть мастер анимации (по желанию)'
                      : '+ Добавить анимацию врага (4 позы — по желанию)'}
                  </span>
                </button>

                {animWizardOpen && (
                  <div className="mt-3 p-4 rounded-2xl bg-[#0E1722] border border-[#2C4157] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-white">
                          Шаг A. Сгенерируй лист 2×2 с 4 позами твоего врага
                        </div>
                        <div className="text-[11px] text-[#94A3B8]">
                          Idle (покой), Run (патруль), Attack (атака), Hit (удар)
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt(poseSheetPrompt, true)}
                        className="min-h-[38px] px-3 rounded-xl bg-[#A78BFA] text-[#0F172A] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {posePromptCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{posePromptCopied ? 'Скопировано!' : 'Копировать промпт поз'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        ref={sheetFileRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setSheetFile(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => sheetFileRef.current?.click()}
                        className="min-h-[40px] px-4 rounded-xl bg-[#20B5A7] text-[#071318] font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Scissors className="w-4 h-4" />
                        <span>{sheetFile ? 'Заменить лист 2×2' : 'Шаг B. Загрузить лист 2×2 и нарезать'}</span>
                      </button>
                      {sheetImg && (
                        <div className="flex items-center gap-3 text-[11px] text-[#CBD5E1]">
                          <label className="flex items-center gap-1.5">
                            <span>Центр X: {splitX}%</span>
                            <input
                              type="range"
                              min={35}
                              max={65}
                              value={splitX}
                              onChange={(e) => setSplitX(Number(e.target.value))}
                              className="w-20 accent-[#20B5A7]"
                            />
                          </label>
                          <label className="flex items-center gap-1.5">
                            <span>Центр Y: {splitY}%</span>
                            <input
                              type="range"
                              min={35}
                              max={65}
                              value={splitY}
                              onChange={(e) => setSplitY(Number(e.target.value))}
                              className="w-20 accent-[#20B5A7]"
                            />
                          </label>
                        </div>
                      )}
                    </div>

                    {framesWarning && (
                      <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs font-semibold text-amber-200 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>{framesWarning}</span>
                      </div>
                    )}

                    {cutCells.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="grid grid-cols-2 gap-2">
                          {cutCells.map((cell, idx) => (
                            <div
                              key={idx}
                              className="rounded-xl bg-[#152230] border border-[#26384B] p-2 flex flex-col items-center gap-1.5"
                            >
                              <img
                                src={cell.previewUrl}
                                alt={`Кадр ${idx + 1}`}
                                className="w-16 h-16 object-contain"
                              />
                              <div className="flex items-center gap-1.5 w-full justify-between">
                                <span className="text-[11px] font-bold text-[#94A3B8]">
                                  Кадр #{idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setBgModalTarget(idx)}
                                  className="px-2 py-1 rounded-lg bg-[#1E2E40] text-[10px] font-bold text-[#CBD5E1] hover:text-white cursor-pointer"
                                >
                                  Фон
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="space-y-2 bg-[#152230] border border-[#26384B] rounded-xl p-3">
                          <div className="text-xs font-extrabold text-white">
                            Шаг C. Назначь кадры и проверь
                          </div>
                          {ENEMY_POSE_SLOTS.map((slot) => (
                            <div key={slot.key} className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setPreviewPose(slot.key)}
                                className={`text-left text-xs font-bold cursor-pointer ${
                                  previewPose === slot.key ? 'text-[#20B5A7]' : 'text-[#CBD5E1]'
                                }`}
                              >
                                {slot.title}
                              </button>
                              <select
                                value={slotMap[slot.key]}
                                onChange={(e) =>
                                  setSlotMap((prev) => ({
                                    ...prev,
                                    [slot.key]: Number(e.target.value),
                                  }))
                                }
                                className="min-h-[34px] px-2 rounded-lg bg-[#0D1620] border border-[#2C4157] text-xs text-white"
                              >
                                {cutCells.map((_, ci) => (
                                  <option key={ci} value={ci}>
                                    Кадр #{ci + 1}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                          {cutCells[slotMap[previewPose]] && (
                            <div className="pt-2 border-t border-[#26384B] flex items-center gap-3">
                              <img
                                src={cutCells[slotMap[previewPose]].previewUrl}
                                alt="Превью позы"
                                className="w-12 h-12 object-contain bg-[#0D1620] rounded-lg p-1"
                              />
                              <span className="text-[11px] text-[#94A3B8]">
                                Предпросмотр позы «{ENEMY_POSE_SLOTS.find((s) => s.key === previewPose)?.title}»
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-[#F43F5E]/15 border border-[#F43F5E]/40 px-4 py-2.5 text-xs font-bold text-[#FDA4AF]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#152230] border-t border-[#26384B] flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl bg-[#1C2B3A] border border-[#2F455C] text-xs font-bold text-[#CBD5E1] hover:text-white cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveMaterial()}
            className="min-h-[42px] px-5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-60 text-[#111827] font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Сохраняем...' : 'Добавить в «Мои материалы»'}</span>
          </button>
        </div>
      </div>

      <WhiteBgRemoverModal
        isOpen={bgModalTarget !== null && Boolean(bgTargetFile)}
        sourceFile={bgTargetFile}
        title="Убрать белый фон у объекта"
        onClose={() => setBgModalTarget(null)}
        onApply={async (cleanedFile) => {
          if (bgModalTarget === 'main') {
            setMainFile(cleanedFile);
          } else if (typeof bgModalTarget === 'number') {
            const idx = bgModalTarget;
            const nextUrl = URL.createObjectURL(cleanedFile);
            setCutCells((prev) =>
              prev.map((c, i) => {
                if (i !== idx) return c;
                URL.revokeObjectURL(c.previewUrl);
                return {
                  ...c,
                  blob: cleanedFile,
                  file: cleanedFile,
                  previewUrl: nextUrl,
                };
              }),
            );
          }
          setBgModalTarget(null);
        }}
      />
      <PlatformFormatGuideModal
        isOpen={formatGuideOpen}
        selectedSizeId={platformSize}
        variant="dark"
        onClose={() => setFormatGuideOpen(false)}
      />
    </div>
  );
}
