import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Crop,
  Download,
  Eraser,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Lock,
  MousePointerClick,
  Move,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Type,
  Upload,
  User,
} from 'lucide-react';
import {
  GROUND_PRESETS,
  NEUTRAL_HERO_PRESETS,
  OBJECT_PRESETS,
  PORTAL_PRESETS,
  STUDIO_RASTER_BACKGROUNDS,
  STUDIO_SPLASH_ARTWORK_PRESET,
  THEME_PACKS,
  getDefaultGroundRefForTheme,
  getDefaultPortalRefForTheme,
  preloadStarterRasterAssets,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { STAGE_REWARDS } from '../../../data/rewardsConfig';
import {
  START_SCREEN_STAGES,
  computeStageCompletionMap,
  resolveDefaultActiveStage,
} from '../../../data/startScreenStages';
import {
  DECORATIVE_EFFECT_PRESETS,
  computeMirroredBgTiles,
  resolveBrightnessAlpha,
} from '../../../engine/startScreenLayout';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import {
  appendBuildEvent,
  awardCoinsIdempotent,
  createDefaultStartScreenPipeline,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type {
  BackgroundBrightness,
  ButtonEffectId,
  ButtonSkin,
  DecorativeEffectId,
  LayoutPresetId,
  Project,
  SceneCardCategoryId,
  StartScreenPipelineState,
  StartScreenSceneConfig,
  StartScreenStageId,
  TechnicalImageCheckResult,
  TitleEffectId,
  TitleFontId,
} from '../../../types/project';
import {
  buildCleanRussianHeroPrompt,
  buildCleanRussianStartScreenArtworkPrompt,
  computeHeroBriefSignature,
  createDefaultStartScreenSceneConfig,
  getCreatureAwareSceneCardGroups,
  isHumanoidCreatureType,
  isStudioSplashCompatibleWithHero,
  resolveHeroAppearance,
  summarizeHeroAppearance,
} from '../../../utils/heroPromptBuilder';
import {
  downloadCharacterSpriteRef,
  sanitizeDownloadBaseName,
} from '../../../utils/assetDownload';
import { runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { CodeLabModal } from '../../game-builder/CodeLabModal';
import { MishaCodeReveal } from '../../game-builder/MishaCodeReveal';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { StartScreenStaticPreview } from '../../game-builder/StartScreenStaticPreview';
import { LessonCompletionCelebration } from './LessonCompletionCelebration';
import { StartScreenCanvasPlacer } from './StartScreenCanvasPlacer';
import { StartScreenSceneCards } from './StartScreenSceneCards';

interface StartScreenPipelineStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenMoodboard?: () => void;
  onOpenGameBriefHero?: () => void;
}

const LAYOUT_CARDS: Array<{
  id: LayoutPresetId;
  title: string;
  hint: string;
  promptSpaceTip: string;
}> = [
  {
    id: 'hero-right',
    title: 'Герой справа',
    hint: 'Заголовок и кнопка слева',
    promptSpaceTip: 'Для заставки оставить спокойную зону слева и площадку справа.',
  },
  {
    id: 'hero-left',
    title: 'Герой слева',
    hint: 'Заголовок и кнопка справа',
    promptSpaceTip: 'Для заставки оставить свободное пространство справа.',
  },
  {
    id: 'hero-center',
    title: 'Герой в центре',
    hint: 'Заголовок сверху, кнопка снизу',
    promptSpaceTip: 'Чистая верхняя область под заголовок и пространство снизу.',
  },
  {
    id: 'hero-bottom',
    title: 'Герой внизу',
    hint: 'Крупный заголовок сверху, кнопка ниже',
    promptSpaceTip: 'Широкая спокойная верхняя область под крупный заголовок.',
  },
];

const STAGE_ICON_MAP: Record<StartScreenStageId, typeof Layers> = {
  1: Layers,
  2: ImageIcon,
  3: User,
  4: Sparkles,
  5: Type,
  6: MousePointerClick,
  7: Move,
  8: Play,
};

const PIPELINE_STAGES = START_SCREEN_STAGES.map((st) => ({
  ...st,
  icon: STAGE_ICON_MAP[st.id],
}));

const BRIGHTNESS_OPTIONS: Array<{
  id: BackgroundBrightness;
  label: string;
  note: string;
}> = [
  { id: 'natural', label: 'Естественный', note: 'Без осветления' },
  { id: 'light', label: 'Светлее (рекомендуется)', note: 'Мягкая вуаль ~10%' },
  { id: 'lighter', label: 'Ещё светлее', note: 'Лёгкая дымка ~18%' },
];

const TITLE_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#FFFFFF', label: 'Светлый контрастный' },
  { hex: '#F3C54A', label: 'Тёплый золотой' },
  { hex: '#7AE4D9', label: 'Бирюзовый мятный' },
  { hex: '#C4B5FD', label: 'Магический фиолетовый' },
  { hex: '#FF9E80', label: 'Коралловый' },
  { hex: '#263D45', label: 'Тёмный графит' },
];

const BUTTON_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#F3C54A', label: 'Золотой акцент' },
  { hex: '#20B5A7', label: 'Студийный бирюзовый' },
  { hex: '#F28C69', label: 'Коралловый' },
  { hex: '#9679DD', label: 'Фиолетовый' },
  { hex: '#263D45', label: 'Тёмный контраст' },
];

const TITLE_FONTS: Array<{
  id: TitleFontId;
  name: string;
  vibe: string;
  className: string;
}> = [
  { id: 'rubik', name: 'Rubik', vibe: 'Жирный игровой', className: 'font-title-rubik font-extrabold' },
  { id: 'nunito', name: 'Nunito', vibe: 'Округлый дружелюбный', className: 'font-title-nunito font-black' },
  { id: 'onest', name: 'Onest', vibe: 'Чистый современный', className: 'font-title-onest font-extrabold' },
  { id: 'manrope', name: 'Manrope', vibe: 'Уверенный геометричный', className: 'font-title-manrope font-extrabold' },
  { id: 'jetbrains', name: 'JetBrains Mono', vibe: 'Техно / кибер', className: 'font-title-jetbrains font-extrabold' },
];

const TITLE_EFFECTS: Array<{ id: TitleEffectId; label: string; desc: string }> = [
  { id: 'shadow-3d', label: 'Объёмный 3D', desc: 'Многослойная 3D-тень' },
  { id: 'outline', label: 'С обводкой', desc: 'Комиксный контур' },
  { id: 'soft-shadow', label: 'Мягкая тень', desc: 'Аккуратный контраст' },
  { id: 'pill-backing', label: 'Подложка', desc: 'Мягкая плашка под текст' },
];

const SUBTITLE_EFFECTS: Array<{ id: TitleEffectId | 'none'; label: string }> = [
  { id: 'none', label: 'Без эффекта' },
  { id: 'soft-shadow', label: 'Мягкая тень' },
  { id: 'outline', label: 'Контур' },
  { id: 'shadow-3d', label: '3D-тень' },
  { id: 'pill-backing', label: 'Плашка' },
];

const BUTTON_EFFECTS: Array<{ id: ButtonEffectId; label: string; desc: string }> = [
  { id: 'shadow-3d', label: 'Объёмная 3D', desc: 'Рельефная нижняя грань' },
  { id: 'flat', label: 'Плоская мягкая', desc: 'Чистый современный вид' },
  { id: 'glow', label: 'Свечение', desc: 'Неоновый ореол вокруг кнопки' },
  { id: 'outline', label: 'С рамкой', desc: 'Чёткая светлая обводка' },
];

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0.5;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

async function cropFileTo16by9(file: File, focusY: 'top' | 'center' | 'bottom'): Promise<File> {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось прочитать изображение'));
      el.src = imgUrl;
    });
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const targetRatio = 16 / 9;
    let sx = 0;
    let sy = 0;
    let sw = w;
    let sh = h;
    const curRatio = w / Math.max(1, h);

    if (curRatio < targetRatio) {
      sh = Math.round(w / targetRatio);
      const slack = Math.max(0, h - sh);
      sy = focusY === 'top' ? 0 : focusY === 'bottom' ? slack : Math.round(slack / 2);
    } else if (curRatio > targetRatio) {
      sw = Math.round(h * targetRatio);
      sx = Math.round(Math.max(0, w - sw) / 2);
    }

    const outW = Math.min(1280, Math.max(960, sw));
    const outH = Math.round(outW / targetRatio);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Не удалось кадрировать изображение'))),
        'image/png',
      );
    });
    const baseName = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}_16x9.png`, { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

function SceneCompositionThumb({
  id,
  active,
  worldSpriteKey,
}: {
  id: LayoutPresetId;
  active: boolean;
  worldSpriteKey: string;
}) {
  return (
    <div
      className={`relative w-full aspect-video rounded-xl overflow-hidden border transition-transform duration-200 bg-[#1B2C33] ${
        active
          ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/30'
          : 'border-[#DFE9E7] group-hover:scale-[1.02]'
      }`}
    >
      <SpriteImage
        spriteKey={worldSpriteKey}
        alt="Схема композиции"
        className="w-full h-full object-cover opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#102127]/65 via-transparent to-[#102127]/25" />

      <div
        className={`absolute flex flex-col gap-0.5 ${
          id === 'hero-right'
            ? 'left-[7%] top-[18%] items-start w-[46%]'
            : id === 'hero-left'
              ? 'right-[7%] top-[18%] items-end w-[46%]'
              : 'left-1/2 -translate-x-1/2 top-[10%] items-center w-[74%]'
        }`}
      >
        <div className="h-3.5 w-full rounded bg-[#263D45]/92 border border-white/40 flex items-center justify-center px-1">
          <span className="text-[6.5px] font-extrabold text-white tracking-wide truncate">
            НАЗВАНИЕ
          </span>
        </div>
      </div>

      <div
        className={`absolute ${
          id === 'hero-right'
            ? 'left-[7%] top-[44%]'
            : id === 'hero-left'
              ? 'right-[7%] top-[44%]'
              : id === 'hero-center'
                ? 'left-1/2 -translate-x-1/2 top-[31%]'
                : 'left-1/2 -translate-x-1/2 top-[32%]'
        }`}
      >
        <div className="px-2 py-0.5 rounded-full bg-[#F3C54A] border border-white/80 text-[6.5px] font-extrabold text-[#263D45] shadow-xs">
          ИГРАТЬ
        </div>
      </div>

      <div
        className={`absolute flex flex-col items-center ${
          id === 'hero-right'
            ? 'right-[11%] bottom-[10%]'
            : id === 'hero-left'
              ? 'left-[11%] bottom-[10%]'
              : id === 'hero-center'
                ? 'left-1/2 -translate-x-1/2 bottom-[26%]'
                : 'left-1/2 -translate-x-1/2 bottom-[8%]'
        }`}
      >
        <div className="w-4 h-4 rounded-full bg-[#20B5A7] border border-white" />
        <div className="w-6 h-6 rounded-t-lg rounded-b bg-[#168E86] border border-white -mt-0.5" />
      </div>
    </div>
  );
}

/**
 * Live 16:9 mini-canvas verifying seamless alternating mirrored background scroll + lightness veil.
 */
function MirroredLevelBgPreview({
  projectId,
  assetRef,
  brightness,
  rasterUrls,
}: {
  projectId: string;
  assetRef?: string;
  brightness?: BackgroundBrightness;
  rasterUrls: Record<string, string>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [scrolling, setScrolling] = useState(true);

  useEffect(() => {
    let active = true;
    let revokeUrl = '';
    setImgEl(null);

    const load = async () => {
      if (!assetRef) return;
      let src = '';
      if (assetRef.startsWith('blob:')) {
        const rec = await getAssetBlob(projectId, assetRef.slice(5));
        if (rec && active) {
          src = URL.createObjectURL(rec.blob);
          revokeUrl = src;
        }
      } else if (assetRef.startsWith('preset:')) {
        src = rasterUrls[assetRef] || (await resolvePresetAssetDataUrlAsync(assetRef)) || resolvePresetAssetDataUrl(assetRef);
      } else {
        src = assetRef;
      }
      if (!src || !active) return;
      const img = new Image();
      img.onload = () => {
        if (active) setImgEl(img);
      };
      img.src = src;
    };

    void load();
    return () => {
      active = false;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [projectId, assetRef, rasterUrls]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let offset = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      if (scrolling) offset += dt * 78;

      const W = 480;
      const H = 270;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#DDF3EF';
      ctx.fillRect(0, 0, W, H);

      if (imgEl && imgEl.naturalWidth > 0) {
        const tiles = computeMirroredBgTiles(
          offset,
          imgEl.naturalWidth,
          imgEl.naturalHeight,
          W,
          H,
        );
        for (const tile of tiles) {
          ctx.save();
          if (tile.mirrored) {
            ctx.translate(tile.x + tile.w, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(imgEl, 0, 0, tile.w, H);
          } else {
            ctx.drawImage(imgEl, tile.x, 0, tile.w, H);
          }
          ctx.restore();
        }
        const veilAlpha = resolveBrightnessAlpha(brightness);
        if (veilAlpha > 0) {
          ctx.fillStyle = `rgba(255, 255, 255, ${veilAlpha})`;
          ctx.fillRect(0, 0, W, H);
        }
      }

      // Ground line preview
      ctx.fillStyle = '#1E343B';
      ctx.fillRect(0, H - 36, W, 36);
      ctx.fillStyle = '#20B5A7';
      ctx.fillRect(0, H - 36, W, 4);

      if (scrolling) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [imgEl, brightness, scrolling]);

  return (
    <div className="space-y-1.5">
      <div className="relative rounded-2xl overflow-hidden border border-[#DFE9E7] bg-[#EAF3F2] aspect-video">
        <canvas ref={canvasRef} width={480} height={270} className="w-full h-full block" />
        <button
          type="button"
          onClick={() => setScrolling((v) => !v)}
          className="absolute right-2.5 bottom-2.5 px-2.5 py-1 rounded-lg bg-[#263D45]/85 text-white text-[11px] font-bold cursor-pointer hover:bg-[#192A30]"
        >
          {scrolling ? 'Пауза прокрутки' : 'Проверить движение'}
        </button>
      </div>
      <p className="text-[11px] text-[#667D82]">
        Чередование обычной и зеркальной копии скрывает вертикальный стык при движении.
      </p>
    </div>
  );
}

function StepSummaryThumb({
  projectId,
  assetRef,
  alt,
  rasterUrls,
  checker = false,
}: {
  projectId: string;
  assetRef?: string;
  alt: string;
  rasterUrls: Record<string, string>;
  checker?: boolean;
}) {
  if (!assetRef) {
    return (
      <div className="w-12 h-8 rounded-lg bg-[#EDF3F2] border border-[#DFE9E7] flex items-center justify-center text-[10px] text-[#667D82] shrink-0">
        —
      </div>
    );
  }
  return (
    <div
      className="w-12 h-8 rounded-lg overflow-hidden border border-[#DFE9E7] bg-[#F4F8F7] flex items-center justify-center shrink-0"
      style={
        checker
          ? {
              backgroundImage:
                'linear-gradient(45deg, #eef3f2 25%, transparent 25%), linear-gradient(-45deg, #eef3f2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eef3f2 75%), linear-gradient(-45deg, transparent 75%, #eef3f2 75%)',
              backgroundSize: '10px 10px',
              backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
            }
          : undefined
      }
    >
      {assetRef.startsWith('blob:') ? (
        <AssetBlobImage
          projectId={projectId}
          assetId={assetRef.slice(5)}
          alt={alt}
          className={checker ? 'h-full w-auto object-contain' : 'w-full h-full object-cover'}
        />
      ) : (() => {
        const thumbSrc = assetRef.startsWith('preset:')
          ? rasterUrls[assetRef] || resolvePresetAssetDataUrl(assetRef)
          : assetRef;
        return thumbSrc ? (
          <img
            src={thumbSrc}
            alt={alt}
            className={checker ? 'h-full w-auto object-contain' : 'w-full h-full object-cover'}
          />
        ) : (
          <span className="text-[10px] text-[#667D82]">—</span>
        );
      })()}
    </div>
  );
}

export function StartScreenPipelineStep({
  project,
  onUpdateProject,
  onOpenMoodboard,
  onOpenGameBriefHero,
}: StartScreenPipelineStepProps) {
  const pipeline: StartScreenPipelineState =
    project.startScreenPipeline || createDefaultStartScreenPipeline();
  const sc = project.runnerGame.startScreen;
  const brief = project.gameBrief;
  const stageTopRef = useRef<HTMLDivElement>(null);

  const [stage, setStageState] = useState<StartScreenStageId>(() =>
    resolveDefaultActiveStage(project),
  );

  const [rasterUrls, setRasterUrls] = useState<Record<string, string>>({});
  const [stageNavNotice, setStageNavNotice] = useState<string>('');
  const [quizAnswer1, setQuizAnswer1] = useState<'title_btn' | 'decor' | null>(
    (pipeline.compositionQuiz1 as 'title_btn' | 'decor') ||
      (pipeline.compositionQuizPassed ? 'title_btn' : null),
  );
  const [quizAnswer2, setQuizAnswer2] = useState<'zones' | 'ai_text' | null>(
    (pipeline.compositionQuiz2 as 'zones' | 'ai_text') ||
      (pipeline.compositionQuizPassed ? 'zones' : null),
  );

  const [bgCopied, setBgCopied] = useState(false);
  const [heroCopied, setHeroCopied] = useState(false);
  const [artworkCopied, setArtworkCopied] = useState(false);
  const [checkingBg, setCheckingBg] = useState(false);
  const [checkingHero, setCheckingHero] = useState(false);
  const [checkingArtwork, setCheckingArtwork] = useState(false);
  const [rewardFlash, setRewardFlash] = useState<string | null>(null);
  const [buttonPressedPreview, setButtonPressedPreview] = useState(false);

  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [pendingCropUrl, setPendingCropUrl] = useState<string>('');
  const [pendingCropMeta, setPendingCropMeta] = useState<TechnicalImageCheckResult | null>(null);
  const [pendingCropTarget, setPendingCropTarget] = useState<'background' | 'artwork'>('background');
  const [cropFocusY, setCropFocusY] = useState<'top' | 'center' | 'bottom'>('center');

  const [rejectedHeroFile, setRejectedHeroFile] = useState<File | null>(null);
  const [rejectedHeroPreviewUrl, setRejectedHeroPreviewUrl] = useState<string>('');
  const [rejectedHeroCheck, setRejectedHeroCheck] = useState<TechnicalImageCheckResult | null>(null);
  const [bgRemoverFile, setBgRemoverFile] = useState<File | null>(null);
  const [titleValidationErr, setTitleValidationErr] = useState<string>('');
  const [buttonValidationErr, setButtonValidationErr] = useState<string>('');

  const [playStageRevealed, setPlayStageRevealed] = useState<boolean>(
    Boolean(pipeline.previewTested),
  );
  const [codeLabOpen, setCodeLabOpen] = useState(false);
  const [qaChecks, setQaChecks] = useState<{
    heroProportions: boolean;
    seamlessBg: boolean;
    textAndButton: boolean;
    mobileLandscape: boolean;
  }>({
    heroProportions: false,
    seamlessBg: false,
    textAndButton: false,
    mobileLandscape: false,
  });

  const heroAppearance = resolveHeroAppearance(brief, pipeline.heroDesign);
  const sceneConfig: StartScreenSceneConfig =
    pipeline.sceneConfig || createDefaultStartScreenSceneConfig();
  const creatureCardGroups = getCreatureAwareSceneCardGroups(
    heroAppearance.creatureType || brief.hero,
    brief.world,
  );
  const worldSpriteKey =
    THEME_PACKS.find((t) => t.id === project.runnerGame.themeId)?.worldSpriteKey || 'world-forest';

  useEffect(() => {
    let active = true;
    preloadStarterRasterAssets()
      .then(async () => {
        if (!active) return;
        const pairs = await Promise.all([
          ...STUDIO_RASTER_BACKGROUNDS.map(
            async (b) => [b.ref, await resolvePresetAssetDataUrlAsync(b.ref)] as const,
          ),
          ...NEUTRAL_HERO_PRESETS.filter((h) => h.spriteKey).map(
            async (h) => [h.poses.idle, await resolvePresetAssetDataUrlAsync(h.poses.idle)] as const,
          ),
          ...OBJECT_PRESETS.filter((o) => o.kind === 'obstacle').map(
            async (o) => [o.ref, await resolvePresetAssetDataUrlAsync(o.ref)] as const,
          ),
          ...GROUND_PRESETS.map(
            async (g) => [g.ref, await resolvePresetAssetDataUrlAsync(g.ref)] as const,
          ),
          ...PORTAL_PRESETS.map(
            async (p) => [p.ref, await resolvePresetAssetDataUrlAsync(p.ref)] as const,
          ),
          [
            STUDIO_SPLASH_ARTWORK_PRESET.ref,
            await resolvePresetAssetDataUrlAsync(STUDIO_SPLASH_ARTWORK_PRESET.ref),
          ] as const,
        ]);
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
    return () => {
      if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
    };
  }, [pendingCropUrl]);

  useEffect(() => {
    return () => {
      if (rejectedHeroPreviewUrl) URL.revokeObjectURL(rejectedHeroPreviewUrl);
    };
  }, [rejectedHeroPreviewUrl]);

  const awardedLocallyRef = useRef<Set<string>>(new Set());
  const rewardTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rewardTimerRef.current) {
        window.clearTimeout(rewardTimerRef.current);
      }
    };
  }, []);

  const showRewardFlashIfNew = (
    rewardConfig: { id: string; amount: number; reason: string },
    message?: string,
  ): boolean => {
    if (!rewardConfig || rewardConfig.amount <= 0) return false;
    const alreadyInWallet = project.coins.transactions.some(
      (tx) => tx.idempotencyKey === rewardConfig.id,
    );
    if (alreadyInWallet || awardedLocallyRef.current.has(rewardConfig.id)) {
      return false;
    }
    awardedLocallyRef.current.add(rewardConfig.id);
    soundFx.playReward();
    setRewardFlash(message || `+${rewardConfig.amount} ReCoins · ${rewardConfig.reason}`);
    if (rewardTimerRef.current) {
      window.clearTimeout(rewardTimerRef.current);
    }
    rewardTimerRef.current = window.setTimeout(() => setRewardFlash(null), 3500);
    return true;
  };

  const patchPipeline = (
    patch: Partial<StartScreenPipelineState>,
    runnerPatch?: Partial<Project['runnerGame']>,
    rewardConfig?: { id: string; amount: number; reason: string },
    logLabel?: string,
    logDetail?: string,
    unlockAchievementId?: string,
  ) => {
    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const nextCoins =
        rewardConfig && rewardConfig.amount > 0
          ? awardCoinsIdempotent(
              prev.coins,
              rewardConfig.amount,
              rewardConfig.reason,
              rewardConfig.id,
              'mission-01',
              'm1-s6-start-screen',
            )
          : prev.coins;
      const nextAchievements = unlockAchievementId
        ? unlockAchievementOnce(prev.achievements, unlockAchievementId, 'mission-01')
        : prev.achievements;
      return {
        ...prev,
        startScreenPipeline: { ...currentP, ...patch },
        runnerGame: runnerPatch ? { ...prev.runnerGame, ...runnerPatch } : prev.runnerGame,
        coins: nextCoins,
        achievements: nextAchievements,
        buildEvents: logLabel
          ? appendBuildEvent(prev.buildEvents, logLabel, logDetail || '')
          : prev.buildEvents,
      };
    });

    if (rewardConfig && rewardConfig.amount > 0) {
      showRewardFlashIfNew(rewardConfig);
    }
  };

  const goToStage = (nextStage: StartScreenStageId) => {
    setStageNavNotice('');
    setStageState(nextStage);
    patchPipeline({ activeStage: nextStage });
    setTimeout(() => {
      stageTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const patchStartScreen = (
    patch: Partial<Project['runnerGame']['startScreen']>,
    pipelinePatch?: Partial<StartScreenPipelineState>,
  ) => {
    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      return {
        ...prev,
        startScreenPipeline: pipelinePatch ? { ...currentP, ...pipelinePatch } : currentP,
        runnerGame: {
          ...prev.runnerGame,
          startScreen: {
            ...prev.runnerGame.startScreen,
            ...patch,
          },
        },
      };
    });
  };

  const patchSceneConfig = (
    patch: Partial<StartScreenSceneConfig>,
    customInputPatch?: Partial<Record<SceneCardCategoryId, string>>,
  ) => {
    const nextSceneConfig = {
      ...sceneConfig,
      ...patch,
    };
    const nextCustomInputs = customInputPatch
      ? { ...(pipeline.sceneCustomInputs || {}), ...customInputPatch }
      : pipeline.sceneCustomInputs;
    patchPipeline({
      sceneConfig: nextSceneConfig,
      ...(nextCustomInputs !== undefined ? { sceneCustomInputs: nextCustomInputs } : {}),
    });
  };

  const selectedLayoutMeta =
    LAYOUT_CARDS.find((c) => c.id === sc.layoutPreset) || LAYOUT_CARDS[0];

  // Stage 2 prompt: level background strictly WITHOUT characters, UI, or aspect ratio strings
  const levelBgPromptText = `Создай живописный горизонтальный фон игрового уровня для 2D-раннера (окружение и дорога/платформа для бега). Мир: ${
    brief.world || 'Волшебный лес'
  }. Стиль: ${brief.visualStyle || 'аккуратная стилизованная 3D-графика'}. Настроение: ${
    brief.moodPalette || 'светлое, приключенческое'
  }. Поверхность земли и линия горизонта должны выглядеть ровно и естественно, без резких контрастных столбов по самым краям кадра, чтобы фон плавно продолжался при движении. Строго без персонажей, животных, людей, надписей, букв, логотипов, кнопок и интерфейса.`;

  // Stage 3 prompt: isolated hero on white background (3:4 selected in generator), editable independently
  const heroPromptAuto = buildCleanRussianHeroPrompt(brief, heroAppearance);
  const heroBriefSig = computeHeroBriefSignature(brief, heroAppearance);
  const hasCustomHeroPrompt = Boolean(
    pipeline.heroPromptCustom && pipeline.heroPromptCustom.trim().length > 0,
  );
  const heroPromptValue = hasCustomHeroPrompt ? pipeline.heroPromptCustom! : heroPromptAuto;
  const heroPromptDiverged = Boolean(
    hasCustomHeroPrompt &&
      pipeline.heroPromptBriefSnapshot &&
      pipeline.heroPromptBriefSnapshot !== heroBriefSig &&
      pipeline.heroPromptCustom!.trim() !== heroPromptAuto.trim(),
  );

  // Stage 4 prompt: cohesive start-screen illustration (hero integrated inside world, editable independently)
  const artworkPromptAuto = buildCleanRussianStartScreenArtworkPrompt({
    brief,
    heroAppearance,
    sceneConfig,
    layoutPreset: sc.layoutPreset,
  });
  const hasCustomArtworkPrompt = Boolean(
    pipeline.artworkPromptCustom && pipeline.artworkPromptCustom.trim().length > 0,
  );
  const artworkPromptValue = hasCustomArtworkPrompt
    ? pipeline.artworkPromptCustom!
    : artworkPromptAuto;
  const artworkPromptDiverged = Boolean(
    hasCustomArtworkPrompt && pipeline.artworkPromptCustom!.trim() !== artworkPromptAuto.trim(),
  );

  const isTitleValid = sc.title.trim().length >= 2;
  const isButtonValid = sc.buttonText.trim().length >= 1;
  const studioSplashCompatible = isStudioSplashCompatibleWithHero(project);
  const isArtworkReady = Boolean(
    pipeline.artworkReady &&
      sc.startScreenArtworkRef &&
      (pipeline.artworkMode !== 'studio-preset' || studioSplashCompatible),
  );

  const doneMap = computeStageCompletionMap(project);

  const isStageCompleted = (id: StartScreenStageId): boolean => doneMap[id];

  const isStageUnlocked = (id: StartScreenStageId): boolean => {
    if (id === 1) return true;
    for (let i = 1; i < id; i++) {
      if (!doneMap[i as StartScreenStageId]) return false;
    }
    return true;
  };

  const getLockReason = (id: StartScreenStageId): string => {
    if (id === 2) return 'Сначала выбери схему композиции и ответь на оба вопроса на этапе 1.';
    if (id === 3) return 'Сначала загрузи или выбери фон игрового мира на этапе 2.';
    if (id === 4) return 'Сначала подготовь прозрачного героя (Alpha PNG) на этапе 3.';
    if (id === 5) return 'Сначала создай и загрузи цельную стартовую сцену на этапе 4.';
    if (id === 6) return 'Сначала оформи название игры (от 2 букв) на этапе 5.';
    if (id === 7) return 'Сначала настрой и проверь кнопку старта на этапе 6.';
    if (id === 8) return 'Сначала проверь и подтверди расположение элементов на холсте (этап 7).';
    return '';
  };

  const commitUploadedLevelBg = async (file: File, check: TechnicalImageCheckResult) => {
    const assetId = `asset-bg-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const blobRef = `blob:${assetId}`;

    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const nextCoins =
        check.passed && STAGE_REWARDS.m1BackgroundChecked.amount > 0
          ? awardCoinsIdempotent(
              prev.coins,
              STAGE_REWARDS.m1BackgroundChecked.amount,
              STAGE_REWARDS.m1BackgroundChecked.reason,
              STAGE_REWARDS.m1BackgroundChecked.id,
              'mission-01',
              'm1-s6-start-screen',
            )
          : prev.coins;
      const nextLevels = prev.runnerGame.levels.map((lvl, idx) =>
        idx === 0 ? { ...lvl, backgroundRef: blobRef } : lvl,
      );
      return {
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
            purpose: 'background',
            label: 'Фон игрового мира',
            createdAt: new Date().toISOString(),
          },
          ...prev.assets,
        ],
        startScreenPipeline: {
          ...currentP,
          backgroundReady: check.passed,
          backgroundCheck: check,
          mishaBuildDone: false,
        },
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
          startScreen: {
            ...prev.runnerGame.startScreen,
            backgroundRef: blobRef,
          },
        },
        coins: nextCoins,
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Загружен фон игрового мира',
          `${file.name} (${check.width}×${check.height})`,
        ),
      };
    });

    if (check.passed && STAGE_REWARDS.m1BackgroundChecked.amount > 0) {
      const flashed = showRewardFlashIfNew(
        STAGE_REWARDS.m1BackgroundChecked,
        `+${STAGE_REWARDS.m1BackgroundChecked.amount} ReCoins · Фон мира прошёл проверку!`,
      );
      if (!flashed) soundFx.playSuccess();
    } else {
      soundFx.playSuccess();
    }
  };

  const commitUploadedArtwork = async (file: File, check: TechnicalImageCheckResult) => {
    const assetId = `asset-splash-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const blobRef = `blob:${assetId}`;

    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const nextCoins =
        check.passed && STAGE_REWARDS.m1ArtworkChecked.amount > 0
          ? awardCoinsIdempotent(
              prev.coins,
              STAGE_REWARDS.m1ArtworkChecked.amount,
              STAGE_REWARDS.m1ArtworkChecked.reason,
              STAGE_REWARDS.m1ArtworkChecked.id,
              'mission-01',
              'm1-s6-start-screen',
            )
          : prev.coins;
      return {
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
            purpose: 'preview',
            label: 'Цельная заставка старта',
            createdAt: new Date().toISOString(),
          },
          ...prev.assets,
        ],
        startScreenPipeline: {
          ...currentP,
          artworkReady: check.passed,
          artworkCheck: check,
          artworkMode: 'custom',
          mishaBuildDone: false,
        },
        runnerGame: {
          ...prev.runnerGame,
          startScreen: {
            ...prev.runnerGame.startScreen,
            startScreenArtworkRef: blobRef,
          },
        },
        coins: nextCoins,
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Загружена цельная стартовая заставка',
          `${file.name} (${check.width}×${check.height})`,
        ),
      };
    });

    if (check.passed && STAGE_REWARDS.m1ArtworkChecked.amount > 0) {
      const flashed = showRewardFlashIfNew(
        STAGE_REWARDS.m1ArtworkChecked,
        `+${STAGE_REWARDS.m1ArtworkChecked.amount} ReCoins · Цельная заставка готова!`,
      );
      if (!flashed) soundFx.playSuccess();
    } else {
      soundFx.playSuccess();
    }
  };

  const handleUpload16by9 = async (file: File, target: 'background' | 'artwork') => {
    if (target === 'background') setCheckingBg(true);
    else setCheckingArtwork(true);

    try {
      const check = await runTechnicalImageCheck(file, target);
      const w = check.width || 0;
      const h = check.height || 1;
      const ratio = w / h;
      if (check.passed && (ratio < 1.52 || ratio > 2.02)) {
        if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
        setPendingCropTarget(target);
        setPendingCropFile(file);
        setPendingCropUrl(URL.createObjectURL(file));
        setPendingCropMeta(check);
        setCropFocusY('center');
        return;
      }
      if (target === 'background') await commitUploadedLevelBg(file, check);
      else await commitUploadedArtwork(file, check);
    } finally {
      if (target === 'background') setCheckingBg(false);
      else setCheckingArtwork(false);
    }
  };

  const handleConfirmCrop16by9 = async () => {
    if (!pendingCropFile) return;
    if (pendingCropTarget === 'background') setCheckingBg(true);
    else setCheckingArtwork(true);

    try {
      const cropped = await cropFileTo16by9(pendingCropFile, cropFocusY);
      const croppedCheck = await runTechnicalImageCheck(cropped, pendingCropTarget);
      if (pendingCropTarget === 'background') {
        await commitUploadedLevelBg(cropped, croppedCheck);
      } else {
        await commitUploadedArtwork(cropped, croppedCheck);
      }
      setPendingCropFile(null);
      if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
      setPendingCropUrl('');
      setPendingCropMeta(null);
    } finally {
      if (pendingCropTarget === 'background') setCheckingBg(false);
      else setCheckingArtwork(false);
    }
  };

  const commitApprovedHeroFile = async (
    file: File,
    check: TechnicalImageCheckResult,
    backupOriginalFile?: File,
  ) => {
    const assetId = `asset-hero-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);

    let backupAssetRecord: Project['assets'][number] | null = null;
    if (backupOriginalFile) {
      const backupId = `asset-hero-orig-${Date.now()}`;
      await saveAssetBlob(project.projectId, backupId, backupOriginalFile, backupOriginalFile.name);
      backupAssetRecord = {
        assetId: backupId,
        fileName: backupOriginalFile.name,
        mimeType: backupOriginalFile.type,
        size: backupOriginalFile.size,
        purpose: 'other',
        label: `Исходник героя до очистки: ${backupOriginalFile.name}`,
        createdAt: new Date().toISOString(),
      };
    }

    setRejectedHeroFile(null);
    if (rejectedHeroPreviewUrl) {
      URL.revokeObjectURL(rejectedHeroPreviewUrl);
      setRejectedHeroPreviewUrl('');
    }
    setRejectedHeroCheck(null);

    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const nextCoins = awardCoinsIdempotent(
        prev.coins,
        STAGE_REWARDS.m1HeroChecked.amount,
        STAGE_REWARDS.m1HeroChecked.reason,
        STAGE_REWARDS.m1HeroChecked.id,
        'mission-01',
        'm1-s6-start-screen',
      );
      const blobRef = `blob:${assetId}`;
      const newRecords = [
        {
          assetId,
          fileName: file.name,
          mimeType: file.type,
          size: file.size,
          width: check.width,
          height: check.height,
          hasAlpha: check.hasAlpha,
          alphaRatio: check.alphaRatio,
          poseSlot: 'idle' as const,
          purpose: 'character' as const,
          label: 'Свой герой игры',
          createdAt: new Date().toISOString(),
        },
        ...(backupAssetRecord ? [backupAssetRecord] : []),
      ];
      return {
        ...prev,
        assets: [...newRecords, ...prev.assets],
        startScreenPipeline: {
          ...currentP,
          heroReady: true,
          heroCheck: check,
          mishaBuildDone: false,
        },
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            lesson1HeroRef: blobRef,
            motionStatuses: {
              ...(prev.runnerGame.character.motionStatuses || {}),
              idle: 'not_started',
            },
            poses: {
              ...prev.runnerGame.character.poses,
              idle: blobRef,
              runA: blobRef,
              runB: blobRef,
              jump: blobRef,
              fall: blobRef,
            },
          },
        },
        coins: nextCoins,
        achievements: unlockAchievementOnce(prev.achievements, 'my-hero', 'mission-01'),
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Загружен спрайт героя',
          `${file.name} (${check.width}×${check.height}, прозрачность: да)`,
        ),
      };
    });

    const flashed = showRewardFlashIfNew(
      STAGE_REWARDS.m1HeroChecked,
      `+${STAGE_REWARDS.m1HeroChecked.amount} ReCoins и значок «Мой герой»!`,
    );
    if (!flashed) soundFx.playSuccess();
  };

  const handleUploadHero = async (file: File) => {
    setCheckingHero(true);
    try {
      const check = await runTechnicalImageCheck(file, 'character');
      if (!check.passed) {
        soundFx.playError();
        if (rejectedHeroPreviewUrl) URL.revokeObjectURL(rejectedHeroPreviewUrl);
        setRejectedHeroFile(file);
        setRejectedHeroPreviewUrl(URL.createObjectURL(file));
        setRejectedHeroCheck(check);
        onUpdateProject((prev) => {
          const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
          const hasExistingWorkingHero = Boolean(prev.runnerGame.character.poses.idle);
          return {
            ...prev,
            startScreenPipeline: {
              ...currentP,
              heroReady: hasExistingWorkingHero ? currentP.heroReady : false,
              heroCheck: check,
            },
          };
        });
        return;
      }
      await commitApprovedHeroFile(file, check);
    } finally {
      setCheckingHero(false);
    }
  };

  const titleLum = getRelativeLuminance(sc.titleColor || '#FFFFFF');
  const titleEffectResolved: TitleEffectId = sc.titleEffect || 'shadow-3d';
  const needsContrastHelp =
    titleEffectResolved === 'soft-shadow' &&
    !sc.titleBacking &&
    (titleLum > 0.72 || titleLum < 0.08);

  const stage8Unlocked = isStageUnlocked(8);
  const completedStages = PIPELINE_STAGES.filter((st) => st.id < stage);

  const renderCollapsedSummaryValue = (
    id: StartScreenStageId,
  ): { text: string; thumb?: string; checker?: boolean } => {
    if (id === 1) return { text: selectedLayoutMeta.title };
    if (id === 2) {
      const presetBg = STUDIO_RASTER_BACKGROUNDS.find((b) => b.ref === sc.backgroundRef);
      return {
        text: presetBg?.title || pipeline.backgroundCheck?.fileName || 'Фон мира',
        thumb: sc.backgroundRef,
      };
    }
    if (id === 3) {
      return {
        text: pipeline.heroCheck?.fileName || project.runnerGame.character.name || 'Герой',
        thumb: project.runnerGame.character.poses.idle,
        checker: true,
      };
    }
    if (id === 4) {
      const isStudioSplash = sc.startScreenArtworkRef === STUDIO_SPLASH_ARTWORK_PRESET.ref;
      return {
        text: isStudioSplash
          ? STUDIO_SPLASH_ARTWORK_PRESET.title
          : pipeline.artworkCheck?.fileName || 'Цельная сцена 16:9',
        thumb: sc.startScreenArtworkRef,
      };
    }
    if (id === 5) {
      return {
        text: sc.subtitle.trim()
          ? `«${sc.title || 'Без названия'}» · ${sc.subtitle}`
          : `«${sc.title || 'Без названия'}»`,
      };
    }
    if (id === 6) {
      return {
        text: `Кнопка «${sc.buttonText || 'Начать игру'}»`,
      };
    }
    if (id === 7) {
      const customCount = [sc.titlePos, sc.subtitlePos, sc.buttonPos].filter(Boolean).length;
      return {
        text: customCount > 0 ? `Свои позиции элементов (${customCount})` : 'Расположение по схеме',
      };
    }
    return { text: 'Проверено' };
  };

  const render16by9CropModalBox = (target: 'background' | 'artwork') => {
    if (!pendingCropFile || !pendingCropUrl || pendingCropTarget !== target) return null;
    return (
      <div className="p-4 rounded-2xl bg-[#FFF9E8] border-2 border-[#F3C54A] space-y-3">
        <div className="flex items-start gap-2">
          <Crop className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-extrabold text-[#5D4408]">
              Пропорции файла ({pendingCropMeta?.width}×{pendingCropMeta?.height}) отличаются от 16:9 — выбери кадр
            </div>
            <p className="text-[11px] text-[#6E500B]">
              Нажми, какая часть важнее (верх, середина или низ), чтобы сохранить аккуратный 16:9 без растяжения:
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-7 relative aspect-video rounded-xl overflow-hidden border-2 border-[#20B5A7] bg-black/10">
            {pendingCropUrl && (
              <img
                src={pendingCropUrl}
                alt="Предпросмотр 16:9"
                className={`w-full h-full object-cover ${
                  cropFocusY === 'top'
                    ? 'object-top'
                    : cropFocusY === 'bottom'
                      ? 'object-bottom'
                      : 'object-center'
                }`}
              />
            )}
          </div>
          <div className="md:col-span-5 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'top', label: 'Ближе к верху' },
                  { id: 'center', label: 'По центру' },
                  { id: 'bottom', label: 'Ближе к земле' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCropFocusY(opt.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                    cropFocusY === opt.id
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-white border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleConfirmCrop16by9()}
                className="btn-game btn-game-primary min-h-[38px] px-4 py-1.5 text-xs"
              >
                Применить кадр 16:9
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingCropFile(null);
                  if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
                  setPendingCropUrl('');
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#667D82] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div ref={stageTopRef} className="space-y-4 scroll-mt-6">
      {rewardFlash && (
        <div className="p-3 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] text-xs font-extrabold text-[#5D4408] flex items-center gap-2 animate-pulse">
          <Sparkles className="w-4 h-4 text-[#D99B16]" />
          <span>{rewardFlash}</span>
        </div>
      )}

      {/* Compact Stage Indicator + 8-Step Progress Strip */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/35 text-xs font-extrabold text-[#168E86] whitespace-nowrap shrink-0 tabular-nums">
            Этап {stage} из 8 · {PIPELINE_STAGES[stage - 1].shortLabel}
          </span>
          {onOpenMoodboard && (
            <button
              type="button"
              onClick={onOpenMoodboard}
              className="text-xs font-bold text-[#168E86] bg-white border border-[#DFE9E7] px-3 py-1.5 rounded-xl hover:border-[#20B5A7] cursor-pointer shrink-0"
            >
              Свериться с мудбордом
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
          {PIPELINE_STAGES.map((st) => {
            const unlocked = isStageUnlocked(st.id);
            const active = stage === st.id;
            const completed = isStageCompleted(st.id);
            const Icon = st.icon;

            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  if (!unlocked) {
                    soundFx.playError();
                    setStageNavNotice(getLockReason(st.id));
                    return;
                  }
                  soundFx.playClick();
                  goToStage(st.id);
                }}
                className={`min-h-[38px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-sm'
                    : completed
                      ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#168E86]'
                      : unlocked
                        ? 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                        : 'bg-[#F4F8F7] border-[#E7EFEF] text-[#9AAEB2] opacity-80'
                }`}
              >
                {unlocked ? (
                  completed && !active ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                  )
                ) : (
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {st.id}. {st.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {stageNavNotice && (
        <div className="p-3 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-xs font-bold text-[#6E500B] flex items-center justify-between gap-2">
          <span>{stageNavNotice}</span>
          <button
            type="button"
            onClick={() => setStageNavNotice('')}
            className="text-[11px] underline cursor-pointer shrink-0"
          >
            Понятно
          </button>
        </div>
      )}

      {/* Collapsed 1-Line Summary Rows for Already Passed Steps (< active stage) */}
      {completedStages.length > 0 && (
        <div className="space-y-1.5">
          {completedStages.map((st) => {
            const summary = renderCollapsedSummaryValue(st.id);
            const done = isStageCompleted(st.id);
            return (
              <div
                key={st.id}
                className="px-3.5 py-2 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {summary.thumb ? (
                    <StepSummaryThumb
                      projectId={project.projectId}
                      assetRef={summary.thumb}
                      alt={st.shortLabel}
                      rasterUrls={rasterUrls}
                      checker={summary.checker}
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-[#EAF8F6] text-[#168E86] font-extrabold text-xs flex items-center justify-center shrink-0">
                      {st.id}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-[#263D45]">
                        {st.id}. {st.shortLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${
                          done
                            ? 'bg-[#EAF8F6] text-[#168E86]'
                            : 'bg-[#FFF9E8] text-[#8A6108]'
                        }`}
                      >
                        {done ? 'Готово' : 'Нужно проверить'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#667D82] truncate">{summary.text}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    goToStage(st.id);
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] cursor-pointer shrink-0"
                >
                  Изменить
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ACTIVE STEP PANEL (ONLY ONE STEP EXPANDED AT A TIME) */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 sm:p-5 space-y-5">
        {/* ================= STAGE 1: COMPOSITION ================= */}
        {stage === 1 && (
          <div className="space-y-3.5">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Выбери расположение героя, названия и кнопки
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-0.5">
                Выбери одну из 4 схем в верхнем ряду — большой макет ниже сразу перестроится и покажет свободные зоны.
              </p>
            </div>

            {/* 4 Composition Cards in 1 Horizontal Row ABOVE the Large Live Mockup */}
            <div className="bg-white p-3.5 rounded-2xl border border-[#DFE9E7] space-y-3">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {LAYOUT_CARDS.map((card) => {
                  const selected = sc.layoutPreset === card.id && pipeline.compositionChosen;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        patchStartScreen(
                          { layoutPreset: card.id },
                          { compositionChosen: true, mishaBuildDone: false },
                        );
                      }}
                      className={`group p-2 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                        selected
                          ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                      }`}
                    >
                      <SceneCompositionThumb
                        id={card.id}
                        active={selected}
                        worldSpriteKey={worldSpriteKey}
                      />
                      <div className="font-display font-extrabold text-xs text-[#263D45] flex items-center justify-between gap-1">
                        <span className="truncate">{card.title}</span>
                        {selected && <CheckCircle2 className="w-3.5 h-3.5 text-[#20B5A7] shrink-0" />}
                      </div>
                      <div className="text-[10px] text-[#667D82] leading-tight">{card.hint}</div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2 pt-1 border-t border-[#EDF3F2]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#263D45]">
                    Макет выбранной композиции: «{selectedLayoutMeta.title}»
                  </span>
                  <span className="text-[11px] font-semibold text-[#168E86]">
                    {selectedLayoutMeta.promptSpaceTip}
                  </span>
                </div>
                <div className="max-w-3xl mx-auto">
                  <StartScreenStaticPreview
                    project={project}
                    mode="composition-mockup"
                    allowPlaceholderZeroLeakage={true}
                    backgroundReady={pipeline.backgroundReady}
                    heroReady={pipeline.heroReady}
                    showSafeZones={true}
                  />
                </div>
              </div>
            </div>

            {/* Compact Bad vs Good visual comparison */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-2xl bg-[#FFF5F2] border border-[#F28C69]/60 flex items-center gap-3">
                <div className="w-28 aspect-video rounded-xl border border-[#F28C69]/50 overflow-hidden relative shrink-0 bg-[#263D45]">
                  <SpriteImage
                    spriteKey="comp-example-bad"
                    alt="Неудачно: всё перекрыто"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-1 pointer-events-none">
                    <span className="text-[8px] font-extrabold text-white bg-[#263D45]/60 px-1.5 py-0.5 rounded">
                      Название на герое
                    </span>
                  </div>
                </div>
                <div className="text-[11px] leading-snug">
                  <div className="font-extrabold text-[#B54325]">Неудачно</div>
                  <div className="text-[#7C2D12] mt-0.5">
                    Герой, название и кнопка наложены друг на друга — детали мешают чтению.
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/60 flex items-center gap-3">
                <div className="w-28 aspect-video rounded-xl border border-[#20B5A7]/50 overflow-hidden relative shrink-0 bg-[#1D353C]">
                  <SpriteImage
                    spriteKey="comp-example-good"
                    alt="Удачно: спокойная зона слева"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute left-1.5 top-2 px-1.5 py-0.5 rounded bg-[#263D45]/90 text-white text-[7px] font-extrabold">
                    Тайный лес
                  </div>
                  <div className="absolute left-1.5 bottom-1.5 px-2 py-0.5 rounded-full bg-[#F3C54A] text-[#263D45] text-[7px] font-extrabold">
                    Играть
                  </div>
                </div>
                <div className="text-[11px] leading-snug">
                  <div className="font-extrabold text-[#168E86]">Удачно</div>
                  <div className="text-[#263D45] mt-0.5">
                    Герой отделён от заголовка и кнопки, для текста оставлена спокойная область.
                  </div>
                </div>
              </div>
            </div>

            {/* Compact 2-question check */}
            <div className="p-3.5 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
              <div className="text-xs font-extrabold text-[#263D45]">
                Быстрая проверка (нужно ответить на оба вопроса, чтобы пойти дальше):
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
                  <div className="font-bold text-[#263D45]">
                    1. Почему герою, названию и кнопке лучше не находиться в одном месте?
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSuccess();
                        setQuizAnswer1('title_btn');
                        patchPipeline({
                          compositionQuiz1: 'title_btn',
                          compositionQuizPassed: quizAnswer2 === 'zones',
                        });
                      }}
                      className={`text-left px-3 py-2 rounded-lg border font-semibold cursor-pointer ${
                        quizAnswer1 === 'title_btn'
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                          : 'bg-white border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      Чтобы элементы не перекрывали друг друга и экран легко читался
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playError();
                        setQuizAnswer1('decor');
                        patchPipeline({
                          compositionQuiz1: 'decor',
                          compositionQuizPassed: false,
                        });
                      }}
                      className={`text-left px-3 py-2 rounded-lg border font-semibold cursor-pointer ${
                        quizAnswer1 === 'decor'
                          ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                          : 'bg-white border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      Чтобы забить весь экран мелкими декорациями в центре
                    </button>
                  </div>
                  {quizAnswer1 === 'title_btn' && (
                    <div className="text-[11px] text-[#168E86] font-bold">Верно! Так экран читается сразу.</div>
                  )}
                  {quizAnswer1 === 'decor' && (
                    <div className="text-[11px] text-[#B54325] font-semibold">
                      Если всё сложить в одну точку, текст закроет героя. Выбери другой ответ!
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
                  <div className="font-bold text-[#263D45]">
                    2. Зачем выбрать расположение элементов до оформления фона?
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSuccess();
                        setQuizAnswer2('zones');
                        patchPipeline({
                          compositionQuiz2: 'zones',
                          compositionQuizPassed: quizAnswer1 === 'title_btn',
                        });
                      }}
                      className={`text-left px-3 py-2 rounded-lg border font-semibold cursor-pointer ${
                        quizAnswer2 === 'zones'
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                          : 'bg-white border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      Чтобы сразу оставить спокойное место для заголовка, кнопки и героя
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playError();
                        setQuizAnswer2('ai_text');
                        patchPipeline({
                          compositionQuiz2: 'ai_text',
                          compositionQuizPassed: false,
                        });
                      }}
                      className={`text-left px-3 py-2 rounded-lg border font-semibold cursor-pointer ${
                        quizAnswer2 === 'ai_text'
                          ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                          : 'bg-white border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      Чтобы спрятать кнопку «Начать игру» под ногами героя
                    </button>
                  </div>
                  {quizAnswer2 === 'zones' && (
                    <div className="text-[11px] text-[#168E86] font-bold">Точно! Схема задаёт свободные зоны.</div>
                  )}
                  {quizAnswer2 === 'ai_text' && (
                    <div className="text-[11px] text-[#B54325] font-semibold">
                      Кнопка должна быть открытой и заметной!
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs text-[#667D82]">
                {pipeline.compositionChosen && pipeline.compositionQuizPassed
                  ? `✓ Композиция «${selectedLayoutMeta.title}» сохранена`
                  : 'Выбери схему и ответь правильно на оба вопроса'}
              </span>
              <button
                type="button"
                disabled={!pipeline.compositionChosen || !pipeline.compositionQuizPassed}
                onClick={() => {
                  soundFx.playClick();
                  goToStage(2);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>Дальше: Фон мира</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STAGE 2: LEVEL BACKGROUND ================= */}
        {stage === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Создай фон игрового мира
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Создай окружение, по которому будет двигаться герой во время игры. Самого героя и надписи на этом фоне пока не должно быть.
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-bold text-[#168E86]">
              Этот фон будет прокручиваться во время забега. Не добавляй на него героя, текст или кнопки — цельную заставку с героем мы создадим на этапе 4.
            </div>

            {/* Clean prompt box + permanently expanded step-by-step instructions */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                  Промпт для фона уровня (в настройках выбери формат 16:9):
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(levelBgPromptText).catch(() => {});
                    setBgCopied(true);
                    soundFx.playSuccess();
                    patchPipeline({ backgroundPromptCopied: true });
                    setTimeout(() => setBgCopied(false), 2000);
                  }}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {bgCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{bgCopied ? 'Промпт скопирован!' : '1. Скопировать промпт'}</span>
                </button>
              </div>

              <p className="text-xs text-[#263D45] bg-[#F4F8F7] p-3 rounded-xl border border-[#DFE9E7] leading-relaxed select-all">
                {levelBgPromptText}
              </p>

              {/* Prominent Google Flow generator button with subtle pulse + backup generators */}
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href="https://labs.google/fx/tools/flow"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-sm ring-4 ring-[#20B5A7]/20 animate-[pulse_2.6s_ease-in-out_infinite] motion-reduce:animate-none"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Открыть Google Flow · перейти в генератор картинок</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
                <a
                  href="https://chat.qwen.ai/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[#263D45] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <span>Запасной: Qwen Chat</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href="https://www.dola.com/chat/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[#263D45] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <span>Запасной: Dola Chat</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Always-open 7-step kid-friendly guide for 16:9 background generation */}
              <div className="p-3.5 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/70 space-y-2">
                <div className="text-xs font-extrabold text-[#5D4408]">
                  Пошаговая инструкция — как сгенерировать фон (всегда открыта):
                </div>
                <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs text-[#263D45]">
                  {[
                    '1. Нажми «Скопировать промпт» выше.',
                    '2. Нажми зелёную кнопку и открой Google Flow.',
                    '3. Вставь скопированный текст в поле ввода (Ctrl+V).',
                    '4. В настройках формата выбери 16:9 (широкий экран).',
                    '5. Нажми генерацию и дождись готового пейзажа без героев.',
                    '6. Нажми «Скачать» и выбери качество 1K или 2K.',
                    '7. Вернись сюда и загрузи картинку в окно ниже.',
                  ].map((stepText) => (
                    <li
                      key={stepText}
                      className="p-2 rounded-xl bg-white border border-[#F3C54A]/40 font-semibold leading-snug"
                    >
                      {stepText}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {render16by9CropModalBox('background')}

            {/* Upload or Studio Raster Backgrounds */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              <label className="lg:col-span-4 p-4 rounded-2xl border-2 border-dashed border-[#20B5A7] bg-white hover:bg-[#EAF8F6]/50 transition-colors cursor-pointer flex flex-col justify-center items-center text-center gap-1.5">
                <Upload className="w-6 h-6 text-[#20B5A7]" />
                <span className="text-xs font-extrabold text-[#263D45]">
                  {checkingBg ? 'Проверяем фон...' : 'Загрузить свой фон (PNG / JPG)'}
                </span>
                <span className="text-[11px] text-[#667D82]">
                  Формат 16:9 (или поможем кадрировать)
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUpload16by9(f, 'background');
                    e.target.value = '';
                  }}
                />
              </label>

              <div className="lg:col-span-8 p-3.5 rounded-2xl border border-[#DFE9E7] bg-white space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#263D45]">
                    Готовые растровые фоны мира (офлайн):
                  </span>
                  <span className="text-[11px] text-[#667D82]">Без персонажей</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {STUDIO_RASTER_BACKGROUNDS.map((bg) => {
                    const active = sc.backgroundRef === bg.ref && pipeline.backgroundReady;
                    const src = rasterUrls[bg.ref] || resolvePresetAssetDataUrl(bg.ref);
                    return (
                      <button
                        key={bg.ref}
                        type="button"
                        onClick={() => {
                          const nextLevels = project.runnerGame.levels.map((lvl, idx) =>
                            idx === 0 ? { ...lvl, backgroundRef: bg.ref } : lvl,
                          );
                          patchPipeline(
                            {
                              backgroundReady: true,
                              backgroundCheck: {
                                passed: true,
                                fileName: bg.title,
                                width: 960,
                                height: 540,
                                aspectOk: true,
                                warnings: [],
                                checkedAt: new Date().toISOString(),
                              },
                              mishaBuildDone: false,
                            },
                            {
                              ...project.runnerGame,
                              levels: nextLevels,
                              startScreen: { ...sc, backgroundRef: bg.ref },
                            },
                            STAGE_REWARDS.m1BackgroundChecked,
                            'Выбран фон игрового мира',
                            bg.title,
                          );
                        }}
                        className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all ${
                          active
                            ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/30 bg-[#EAF8F6]'
                            : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                        }`}
                      >
                        {src ? (
                          <img src={src} alt={bg.title} className="w-full aspect-video object-cover" />
                        ) : (
                          <div className="w-full aspect-video bg-[#EAF3F2]" />
                        )}
                        <div className="px-2 py-1.5">
                          <div className="text-[11px] font-bold text-[#263D45] truncate">{bg.title}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Seamless Mirrored Scroll + Lightness Selector */}
            {pipeline.backgroundReady && sc.backgroundRef && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center p-4 rounded-2xl bg-white border border-[#DFE9E7]">
                <div className="lg:col-span-6">
                  <div className="text-xs font-extrabold text-[#263D45] mb-1.5">
                    Проверка бесшовной прокрутки и мягкости фона:
                  </div>
                  <MirroredLevelBgPreview
                    projectId={project.projectId}
                    assetRef={sc.backgroundRef}
                    brightness={sc.backgroundBrightness || 'light'}
                    rasterUrls={rasterUrls}
                  />
                </div>
                <div className="lg:col-span-6 space-y-3">
                  <div>
                    <div className="text-xs font-extrabold text-[#263D45] flex items-center gap-1.5">
                      <Sun className="w-4 h-4 text-[#F3C54A]" />
                      <span>Осветление игрового фона</span>
                    </div>
                    <p className="text-[11px] text-[#667D82] mt-0.5">
                      Лёгкое осветление помогает герою, монетам и препятствиям чётко выделяться во время бега.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {BRIGHTNESS_OPTIONS.map((opt) => {
                      const active = (sc.backgroundBrightness || 'light') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            patchStartScreen(
                              { backgroundBrightness: opt.id },
                              { mishaBuildDone: false },
                            );
                          }}
                          className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                            active
                              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86] ring-1 ring-[#20B5A7]/30'
                              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight">{opt.label}</div>
                          <div className="text-[10px] text-[#667D82] mt-0.5">{opt.note}</div>
                        </button>
                      );
                    })}
                  </div>
                  {pipeline.backgroundCheck && (
                    <div
                      className={`p-2.5 rounded-xl border text-[11px] flex items-center gap-2 ${
                        pipeline.backgroundCheck.passed
                          ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#168E86]'
                          : 'bg-[#FFF3EF] border-[#F28C69] text-[#9A3412]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Проверено: {pipeline.backgroundCheck.width}×{pipeline.backgroundCheck.height} px ·{' '}
                        {pipeline.backgroundCheck.warnings[0] || 'Готово к игре'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => goToStage(1)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Назад</span>
              </button>
              <button
                type="button"
                disabled={!pipeline.backgroundReady}
                onClick={() => {
                  soundFx.playClick();
                  goToStage(3);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>Дальше: Герой</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STAGE 3: HERO (READ-ONLY SUMMARY FROM GAME BRIEF + EDITABLE PROMPT) ================= */}
        {stage === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Подготовь отдельного героя для игры
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Твой герой уже описан в паспорте игры (Game Brief). Сгенерируй его 3:4 на белом фоне, очисти в PhotoRoom и загрузи прозрачный PNG — этот спрайт побежит внутри уровня.
              </p>
            </div>

            {/* Read-only Game Brief Hero Card (NO duplicated HeroAppearanceEditor) */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-14 h-16 rounded-xl border border-[#DFE9E7] flex items-center justify-center p-1 shrink-0"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, #eef3f2 25%, transparent 25%), linear-gradient(-45deg, #eef3f2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eef3f2 75%), linear-gradient(-45deg, transparent 75%, #eef3f2 75%)',
                      backgroundSize: '10px 10px',
                      backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                    }}
                  >
                    {(() => {
                      const idleRef = project.runnerGame.character.poses.idle;
                      if (idleRef?.startsWith('blob:')) {
                        return (
                          <AssetBlobImage
                            projectId={project.projectId}
                            assetId={idleRef.slice(5)}
                            alt="Твой герой"
                            className="max-h-14 w-auto object-contain"
                          />
                        );
                      }
                      const idleSrc = idleRef
                        ? rasterUrls[idleRef] || resolvePresetAssetDataUrl(idleRef)
                        : '';
                      if (idleSrc) {
                        return (
                          <img
                            src={idleSrc}
                            alt="Твой герой"
                            className="max-h-14 w-auto object-contain"
                          />
                        );
                      }
                      return <User className="w-6 h-6 text-[#667D82]" aria-label="Герой пока не выбран" />;
                    })()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold uppercase tracking-wide text-[#168E86]">
                      Твой герой (из Game Brief)
                    </div>
                    <div className="font-display font-extrabold text-sm sm:text-base text-[#263D45] truncate">
                      {summarizeHeroAppearance(brief.hero, heroAppearance) ||
                        brief.hero ||
                        'Оригинальный герой игры'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {project.runnerGame.character.poses.idle && (
                    <button
                      type="button"
                      data-testid="lesson1-brief-download-hero-btn"
                      onClick={() => {
                        soundFx.playClick();
                        void downloadCharacterSpriteRef(
                          project.projectId,
                          project.runnerGame.character.poses.idle,
                          `${sanitizeDownloadBaseName(project.runnerGame.character.name, 'hero')}_pose.png`,
                        );
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5 text-[#168E86]" />
                      <span>Скачать позу</span>
                    </button>
                  )}

                  {onOpenGameBriefHero && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onOpenGameBriefHero();
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#20B5A7] bg-[#EAF8F6] hover:bg-[#DDF4F0] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Изменить героя в паспорте игры</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {(heroAppearance.creatureType || brief.hero) && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] font-bold text-[#263D45]">
                    Тип:{' '}
                    {heroAppearance.creatureType === 'Свой вариант'
                      ? heroAppearance.customCreatureType || brief.hero
                      : heroAppearance.creatureType || brief.hero}
                  </span>
                )}
                {isHumanoidCreatureType(heroAppearance.creatureType) && heroAppearance.genderOption && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] font-bold text-[#263D45]">
                    {heroAppearance.genderOption}
                  </span>
                )}
                {heroAppearance.roleTrait && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] font-bold text-[#263D45]">
                    Роль:{' '}
                    {heroAppearance.roleTrait === 'Свой вариант'
                      ? heroAppearance.customRole || '—'
                      : heroAppearance.roleTrait}
                  </span>
                )}
                {heroAppearance.clothing && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] font-bold text-[#263D45]">
                    Образ:{' '}
                    {heroAppearance.clothing === 'Свой вариант'
                      ? heroAppearance.customClothing || '—'
                      : heroAppearance.clothing}
                  </span>
                )}
                {heroAppearance.standoutDetail && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] font-bold text-[#263D45]">
                    Деталь:{' '}
                    {heroAppearance.standoutDetail === 'Свой вариант'
                      ? heroAppearance.customStandoutDetail || '—'
                      : heroAppearance.standoutDetail}
                  </span>
                )}
                {(heroAppearance.primaryColor || heroAppearance.secondaryColor) && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] font-bold text-[#263D45] inline-flex items-center gap-1.5">
                    <span>Цвета:</span>
                    <span
                      className="w-3 h-3 rounded-full border border-black/20 inline-block"
                      style={{ backgroundColor: heroAppearance.primaryColor }}
                    />
                    <span
                      className="w-3 h-3 rounded-full border border-black/20 inline-block"
                      style={{ backgroundColor: heroAppearance.secondaryColor }}
                    />
                    <span>{heroAppearance.palette}</span>
                  </span>
                )}
              </div>

              <div className="text-[11px] font-bold text-[#6E500B] bg-[#FFFDF4] border border-[#F3C54A]/70 rounded-xl px-3 py-2">
                Формат генерации героя в настройках генератора: вертикальный <strong>3:4</strong> на ровном белом фоне (в текст промпта цифры пропорций не вставляются).
              </div>
            </div>

            {/* Editable Hero Prompt + Divergence Notice + PhotoRoom guide */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="hero-prompt-textarea" className="text-xs font-extrabold text-[#263D45]">
                  Промпт героя (можно свободно редактировать):
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {hasCustomHeroPrompt && heroPromptValue.trim() !== heroPromptAuto.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        patchPipeline({
                          heroPromptCustom: '',
                          heroPromptBriefSnapshot: heroBriefSig,
                        });
                      }}
                      className="min-h-[32px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] cursor-pointer"
                    >
                      Сбросить к Game Brief
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(heroPromptValue).catch(() => {});
                      setHeroCopied(true);
                      soundFx.playSuccess();
                      patchPipeline({ heroPromptCopied: true });
                      setTimeout(() => setHeroCopied(false), 2000);
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {heroCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{heroCopied ? 'Скопировано!' : 'Скопировать промпт'}</span>
                  </button>
                </div>
              </div>

              {heroPromptDiverged && (
                <div className="p-3 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-xs text-[#6E500B] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    Описание героя изменилось в паспорте игры — хочешь обновить текст промпта?
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSuccess();
                        patchPipeline({
                          heroPromptCustom: heroPromptAuto,
                          heroPromptBriefSnapshot: heroBriefSig,
                        });
                      }}
                      className="px-3 py-1 rounded-lg bg-[#20B5A7] text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      Обновить промпт
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        patchPipeline({
                          heroPromptBriefSnapshot: heroBriefSig,
                        });
                      }}
                      className="px-3 py-1 rounded-lg bg-white border border-[#F3C54A] text-[#5D4408] text-[11px] font-bold cursor-pointer"
                    >
                      Оставить мой текст
                    </button>
                  </div>
                </div>
              )}

              <textarea
                id="hero-prompt-textarea"
                rows={4}
                value={heroPromptValue}
                onChange={(e) =>
                  patchPipeline({
                    heroPromptCustom: e.target.value,
                    heroPromptBriefSnapshot: pipeline.heroPromptBriefSnapshot || heroBriefSig,
                  })
                }
                className="w-full p-3 rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] focus:bg-white text-xs text-[#263D45] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#20B5A7]/30"
              />
              {/* Prominent Google Flow + PhotoRoom CTAs */}
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href="https://labs.google/fx/tools/flow"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-sm ring-4 ring-[#20B5A7]/20 animate-[pulse_2.6s_ease-in-out_infinite] motion-reduce:animate-none"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Открыть Google Flow · перейти в генератор героя (3:4)</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
                <a
                  href="https://www.photoroom.com/tools/background-remover"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#9679DD] hover:bg-[#7D60C5] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Eraser className="w-4 h-4 shrink-0" />
                  <span>Убрать белый фон в PhotoRoom</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
                <a
                  href="https://chat.qwen.ai/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[#263D45] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <span>Запасной: Qwen Chat</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Always-open step-by-step Hero 3:4 + PhotoRoom PNG guide */}
              <div className="p-3.5 rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/35 space-y-2">
                <div className="text-xs font-extrabold text-[#5B3FA8]">
                  Пошаговая инструкция — от промпта 3:4 до прозрачного PNG (всегда открыта):
                </div>
                <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs text-[#263D45]">
                  {[
                    '1. Нажми «Скопировать промпт» выше.',
                    '2. Открой Google Flow (зелёная кнопка) и вставь текст.',
                    '3. В настройках формата выбери вертикальный 3:4.',
                    '4. Сгенерируй одного героя целиком на белом фоне и скачай (1K/2K).',
                    '5. Открой PhotoRoom и загрузи скачанную картинку.',
                    '6. Проверь, что фон стал в клеточку, а голова, глаза и ноги целы.',
                    '7. Скачай результат в формате PNG (Download PNG).',
                    '8. Вернись и загрузи готовый прозрачный PNG в окно ниже.',
                  ].map((stepText) => (
                    <li
                      key={stepText}
                      className="p-2 rounded-xl bg-white border border-[#9679DD]/25 font-semibold leading-snug"
                    >
                      {stepText}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Upload or Real Raster Heroes ONLY (no vector placeholders) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <label className="md:col-span-5 p-4 rounded-2xl border-2 border-dashed border-[#9679DD] bg-white hover:bg-[#F5F2FC]/40 transition-colors cursor-pointer flex flex-col justify-center items-center text-center gap-1.5">
                <Upload className="w-5 h-5 text-[#9679DD]" />
                <span className="text-xs font-extrabold text-[#263D45]">
                  {checkingHero ? 'Проверяем прозрачность...' : 'Загрузить героя (прозрачный PNG)'}
                </span>
                <span className="text-[11px] text-[#667D82]">
                  Проверка alpha-канала, границ и пропорций
                </span>
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadHero(f);
                    e.target.value = '';
                  }}
                />
              </label>

              <div className="md:col-span-7 p-3.5 rounded-2xl border border-[#DFE9E7] bg-white space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#263D45]">
                    Готовые растровые герои (прозрачный PNG):
                  </span>
                  <span className="text-[11px] text-[#667D82]">
                    Доступно 2 растровых героя · без векторных заглушек
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {NEUTRAL_HERO_PRESETS.map((char) => {
                    const active = project.runnerGame.character.presetId === char.id && pipeline.heroReady;
                    const src = rasterUrls[char.poses.idle] || resolvePresetAssetDataUrl(char.poses.idle);
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => {
                          patchPipeline(
                            {
                              heroReady: true,
                              heroCheck: {
                                passed: true,
                                fileName: char.name,
                                width: 300,
                                height: 400,
                                hasAlpha: true,
                                alphaRatio: 0.55,
                                aspectOk: true,
                                warnings: [],
                                checkedAt: new Date().toISOString(),
                              },
                              mishaBuildDone: false,
                            },
                            {
                              ...project.runnerGame,
                              character: {
                                ...project.runnerGame.character,
                                presetId: char.id,
                                name: char.name,
                                lesson1HeroRef: char.poses.idle,
                                motionStatuses: {
                                  ...(project.runnerGame.character.motionStatuses || {}),
                                  idle: 'not_started',
                                },
                                poses: { ...char.poses },
                              },
                            },
                            STAGE_REWARDS.m1HeroChecked,
                            'Выбран готовый спрайт героя',
                            char.name,
                            'my-hero',
                          );
                        }}
                        className={`p-2.5 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-all ${
                          active
                            ? 'border-[#20B5A7] bg-[#EAF8F6] ring-2 ring-[#20B5A7]/25'
                            : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                        }`}
                      >
                        <div
                          className="w-14 h-16 rounded-lg border border-[#DFE9E7] flex items-center justify-center p-1 shrink-0"
                          style={{
                            backgroundImage:
                              'linear-gradient(45deg, #eef3f2 25%, transparent 25%), linear-gradient(-45deg, #eef3f2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eef3f2 75%), linear-gradient(-45deg, transparent 75%, #eef3f2 75%)',
                            backgroundSize: '10px 10px',
                            backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                          }}
                        >
                          {src ? (
                            <img src={src} alt={char.name} className="h-full w-auto object-contain" />
                          ) : (
                            <User className="w-5 h-5 text-[#667D82]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#263D45] truncate">{char.name}</div>
                          <div className="text-[10px] text-[#667D82] mt-0.5 line-clamp-2">{char.tagline}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {rejectedHeroCheck && !rejectedHeroCheck.passed && (
              <div className="p-4 rounded-2xl bg-[#FFF3EF] border-2 border-[#F28C69] text-xs text-[#9A3412] space-y-3">
                <div className="flex flex-wrap items-start gap-3">
                  {rejectedHeroPreviewUrl && (
                    <img
                      src={rejectedHeroPreviewUrl}
                      alt="Непрошедший проверку файл"
                      className="w-16 h-16 rounded-xl border border-[#F28C69]/50 object-contain bg-white p-1 shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-[200px] space-y-1">
                    <div className="font-extrabold flex items-center gap-1.5 text-[#B54325]">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Вокруг героя остался фон — активный герой не изменён</span>
                    </div>
                    <p className="text-[11px] text-[#7C2D12]">
                      Очисти белый фон встроенным инструментом, в PhotoRoom или выбери готового героя выше.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {rejectedHeroFile && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setBgRemoverFile(rejectedHeroFile);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>Убрать белый фон здесь</span>
                    </button>
                  )}
                  <a
                    href="https://www.photoroom.com/tools/background-remover"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-white border border-[#9679DD]/50 text-[#6E52B8] font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Открыть PhotoRoom</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}

            {pipeline.heroReady && project.runnerGame.character.poses.idle && (
              <div className="p-3 rounded-xl border text-xs flex flex-wrap items-center gap-3 bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]">
                <div
                  className="w-14 h-16 rounded-xl border border-[#DFE9E7] flex items-center justify-center p-1 shrink-0"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #eef3f2 25%, transparent 25%), linear-gradient(-45deg, #eef3f2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eef3f2 75%), linear-gradient(-45deg, transparent 75%, #eef3f2 75%)',
                    backgroundSize: '12px 12px',
                    backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                  }}
                >
                  {(() => {
                    const idleRef = project.runnerGame.character.poses.idle;
                    if (idleRef?.startsWith('blob:')) {
                      return (
                        <AssetBlobImage
                          projectId={project.projectId}
                          assetId={idleRef.slice(5)}
                          alt="Предпросмотр героя"
                          className="max-h-14 w-auto object-contain"
                        />
                      );
                    }
                    const idleSrc = idleRef
                      ? rasterUrls[idleRef] || resolvePresetAssetDataUrl(idleRef)
                      : '';
                    if (idleSrc) {
                      return (
                        <img
                          src={idleSrc}
                          alt="Предпросмотр героя"
                          className="max-h-14 w-auto object-contain"
                        />
                      );
                    }
                    return <User className="w-6 h-6 text-[#667D82]" aria-label="Предпросмотр героя" />;
                  })()}
                </div>
                <div className="space-y-0.5 flex-1 min-w-[200px]">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Герой готов: {pipeline.heroCheck ? `${pipeline.heroCheck.width}×${pipeline.heroCheck.height} px · Alpha PNG` : project.runnerGame.character.name}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#263D45]">
                    Этот спрайт будет бегать и прыгать внутри самой игры.
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="lesson1-download-hero-btn"
                  onClick={() => {
                    soundFx.playClick();
                    void downloadCharacterSpriteRef(
                      project.projectId,
                      project.runnerGame.character.poses.idle,
                      `${sanitizeDownloadBaseName(project.runnerGame.character.name, 'hero')}_pose.png`,
                    );
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#20B5A7] hover:bg-[#DDF4F0] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Скачать позу героя</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => goToStage(2)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Назад</span>
              </button>
              <button
                type="button"
                disabled={!pipeline.heroReady}
                onClick={() => {
                  soundFx.playClick();
                  goToStage(4);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>Дальше: Цельная заставка</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STAGE 4: COHESIVE START SCREEN ARTWORK ================= */}
        {stage === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Покажи героя внутри его мира (цельная заставка 16:9)
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Выбери на визуальных карточках, что делает герой в сцене, и создай единую иллюстрацию 16:9, где герой уже вписан в свет и окружение мира.
              </p>
            </div>

            {pipeline.backgroundReady && pipeline.heroReady && !isArtworkReady && (
              <div className="p-3 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] text-xs text-[#6E500B] flex flex-wrap items-center justify-between gap-2.5">
                <span>
                  <strong>Важный шаг:</strong> фон мира и отдельный спрайт героя готовы для самой игры. На этом этапе ты создаёшь обложку-сцену 16:9 (поверх неё мы уже не клеим отдельный PNG).
                </span>
                {project.runnerGame.character.poses.idle && (
                  <button
                    type="button"
                    data-testid="lesson1-stage4-download-hero-btn"
                    onClick={() => {
                      soundFx.playClick();
                      void downloadCharacterSpriteRef(
                        project.projectId,
                        project.runnerGame.character.poses.idle,
                        `${sanitizeDownloadBaseName(project.runnerGame.character.name, 'hero')}_pose.png`,
                      );
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#F3C54A] hover:bg-[#FFFDF4] text-xs font-extrabold text-[#6E500B] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Скачать позу героя (PNG)</span>
                  </button>
                )}
              </div>
            )}

            {/* Visual SVG Scene Designer Cards (5 groups, creature-aware + custom inputs) */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Собери сюжет заставки для «{brief.world || 'Приключение'}» ({heroAppearance.creatureType || brief.hero || 'Герой'})
                </div>
                <span className="text-[11px] font-bold text-[#168E86] bg-[#EAF8F6] px-2.5 py-0.5 rounded-lg">
                  Композиция: {selectedLayoutMeta.title}
                </span>
              </div>

              <StartScreenSceneCards
                groups={creatureCardGroups}
                creatureType={heroAppearance.creatureType || brief.hero}
                world={brief.world}
                values={{
                  action: sceneConfig.action,
                  pose: sceneConfig.pose,
                  gaze: sceneConfig.gaze,
                  emotion: sceneConfig.emotion,
                  interaction: sceneConfig.interaction,
                }}
                customInputs={pipeline.sceneCustomInputs || {}}
                onSelectValue={(cat, val) => patchSceneConfig({ [cat]: val })}
                onChangeCustomInput={(cat, txt) =>
                  patchSceneConfig({ [cat]: txt }, { [cat]: txt })
                }
              />

              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">
                  Дополнительная деталь сюжета (попадает прямо в промпт):
                </label>
                <input
                  type="text"
                  value={sceneConfig.customDescription}
                  onChange={(e) => patchSceneConfig({ customDescription: e.target.value })}
                  placeholder="Например: герой держит светящийся фонарик перед входом в таинственный портал"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-xs text-[#263D45]"
                />
              </div>
            </div>

            {/* Editable Artwork Prompt (independent of Stage 3 heroPromptCustom) + Reference Workflow */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="artwork-prompt-textarea" className="text-xs font-extrabold text-[#263D45]">
                  Промпт цельной заставки (16:9, можно редактировать независимо от этапа 3):
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {artworkPromptDiverged && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        patchPipeline({ artworkPromptCustom: '' });
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] cursor-pointer"
                    >
                      Обновить по карточкам
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(artworkPromptValue).catch(() => {});
                      setArtworkCopied(true);
                      soundFx.playSuccess();
                      patchPipeline({ artworkPromptCopied: true });
                      setTimeout(() => setArtworkCopied(false), 2000);
                    }}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {artworkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{artworkCopied ? 'Скопировано!' : 'Скопировать промпт сцены'}</span>
                  </button>
                </div>
              </div>

              <textarea
                id="artwork-prompt-textarea"
                rows={4}
                value={artworkPromptValue}
                onChange={(e) => patchPipeline({ artworkPromptCustom: e.target.value })}
                className="w-full p-3 rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] focus:bg-white text-xs text-[#263D45] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#20B5A7]/30"
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 space-y-1">
                  <div className="font-extrabold text-[#168E86]">
                    С генератором по картинке-референсу (рекомендуется)
                  </div>
                  <p className="text-[11px] text-[#263D45] leading-snug">
                    Прикрепи PNG своего героя из этапа 3 в Google Flow / Qwen Chat, вставь этот промпт и выбери формат <strong>16:9</strong>. Герой сохранит свой облик и естественно встроится в мир!
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-1">
                  <div className="font-extrabold text-[#263D45]">
                    Если генератор не принимает картинку-референс
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-snug">
                    {studioSplashCompatible
                      ? 'Для героя «Исследователь с рюкзаком» можно подключить готовую сцену студии справа или сгенерировать свою 16:9-иллюстрацию.'
                      : 'У тебя свой герой или особый тип персонажа — обязательно сгенерируй сцену с референсом героя и загрузи её слева.'}
                  </p>
                </div>
              </div>
            </div>

            {render16by9CropModalBox('artwork')}

            {/* Upload 16:9 Cohesive Artwork OR Compatibility-Gated Studio Splash Preset */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              <label className="lg:col-span-6 p-5 rounded-2xl border-2 border-dashed border-[#20B5A7] bg-white hover:bg-[#EAF8F6]/50 transition-colors cursor-pointer flex flex-col justify-center items-center text-center gap-1.5">
                <Upload className="w-6 h-6 text-[#20B5A7]" />
                <span className="text-xs font-extrabold text-[#263D45]">
                  {checkingArtwork ? 'Проверяем заставку...' : 'Загрузить готовую цельную заставку (16:9)'}
                </span>
                <span className="text-[11px] text-[#667D82]">
                  Сюжетная картинка, где герой уже внутри мира (без текста и кнопок)
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUpload16by9(f, 'artwork');
                    e.target.value = '';
                  }}
                />
              </label>

              <div className="lg:col-span-6 p-3.5 rounded-2xl border border-[#DFE9E7] bg-white space-y-2.5 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-extrabold text-[#263D45]">
                    Готовая цельная сцена студии:
                  </div>
                  <p className="text-[11px] text-[#667D82] mt-0.5">
                    {studioSplashCompatible
                      ? 'Подходит к пресету героя «Исследователь с рюкзаком» (работает офлайн).'
                      : 'Внимание: на этой заставке изображён исследователь-человек — она не заменяет сцену для твоего собственного героя.'}
                  </p>
                </div>

                {!studioSplashCompatible && (
                  <div className="p-2.5 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-[11px] font-semibold text-[#9A3412]">
                    Эта готовая сцена подходит только для стандартного героя-исследователя. Для твоего героя загрузи свою 16:9-сцену слева.
                  </div>
                )}

                <button
                  type="button"
                  disabled={!studioSplashCompatible}
                  onClick={() => {
                    if (!studioSplashCompatible) return;
                    patchPipeline(
                      {
                        artworkReady: true,
                        artworkMode: 'studio-preset',
                        artworkCheck: {
                          passed: true,
                          fileName: STUDIO_SPLASH_ARTWORK_PRESET.title,
                          width: 960,
                          height: 540,
                          aspectOk: true,
                          warnings: [],
                          checkedAt: new Date().toISOString(),
                        },
                        mishaBuildDone: false,
                      },
                      {
                        ...project.runnerGame,
                        startScreen: {
                          ...sc,
                          startScreenArtworkRef: STUDIO_SPLASH_ARTWORK_PRESET.ref,
                        },
                      },
                      STAGE_REWARDS.m1ArtworkChecked,
                      'Подключена цельная стартовая заставка',
                      STUDIO_SPLASH_ARTWORK_PRESET.title,
                    );
                  }}
                  className={`rounded-xl border overflow-hidden text-left transition-all flex items-center gap-3 p-2 ${
                    !studioSplashCompatible
                      ? 'opacity-50 cursor-not-allowed border-[#DFE9E7] bg-[#F4F8F7]'
                      : sc.startScreenArtworkRef === STUDIO_SPLASH_ARTWORK_PRESET.ref && isArtworkReady
                        ? 'border-[#20B5A7] bg-[#EAF8F6] ring-2 ring-[#20B5A7]/30 cursor-pointer'
                        : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] cursor-pointer'
                  }`}
                >
                  {(() => {
                    const studioSplashSrc =
                      rasterUrls[STUDIO_SPLASH_ARTWORK_PRESET.ref] ||
                      resolvePresetAssetDataUrl(STUDIO_SPLASH_ARTWORK_PRESET.ref);
                    return studioSplashSrc ? (
                      <img
                        src={studioSplashSrc}
                        alt={STUDIO_SPLASH_ARTWORK_PRESET.title}
                        className="w-28 aspect-video rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-28 aspect-video rounded-lg bg-[#EAF3F2] shrink-0" />
                    );
                  })()}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#263D45]">
                      {STUDIO_SPLASH_ARTWORK_PRESET.title}
                    </div>
                    <div className="text-[11px] text-[#667D82] mt-0.5">
                      {STUDIO_SPLASH_ARTWORK_PRESET.subtitle}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Large Preview of Accepted Cohesive Artwork */}
            {isArtworkReady && sc.startScreenArtworkRef && (
              <div className="p-4 rounded-2xl bg-white border border-[#20B5A7]/50 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#168E86] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Цельная заставка загружена (отдельный герой поверх неё не накладывается)</span>
                  </span>
                  {pipeline.artworkCheck && (
                    <span className="text-[11px] text-[#667D82]">
                      {pipeline.artworkCheck.width}×{pipeline.artworkCheck.height} px
                    </span>
                  )}
                </div>
                <div className="aspect-video max-w-2xl mx-auto rounded-2xl overflow-hidden border border-[#DFE9E7] bg-[#162930]">
                  {sc.startScreenArtworkRef.startsWith('blob:') ? (
                    <AssetBlobImage
                      projectId={project.projectId}
                      assetId={sc.startScreenArtworkRef.slice(5)}
                      alt="Цельная стартовая заставка"
                      className="w-full h-full object-cover"
                    />
                  ) : (() => {
                    const artworkSrc =
                      rasterUrls[sc.startScreenArtworkRef] ||
                      resolvePresetAssetDataUrl(sc.startScreenArtworkRef);
                    return artworkSrc ? (
                      <img
                        src={artworkSrc}
                        alt="Цельная стартовая заставка"
                        className="w-full h-full object-cover"
                      />
                    ) : null;
                  })()}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => goToStage(3)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Назад</span>
              </button>
              <button
                type="button"
                disabled={!isArtworkReady}
                onClick={() => {
                  soundFx.playClick();
                  goToStage(5);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>Дальше: Название и подзаголовок</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STAGE 5: TITLE & INDEPENDENT SUBTITLE EDITOR ================= */}
        {stage === 5 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Сделай название и подзаголовок читаемыми
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Оформи заголовок игры и отдельно настрой подзаголовок: его размер, шрифт, цвет, эффект и отступ меняются независимо от заголовка.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Controls: Title & Subtitle ONLY */}
              <div className="lg:col-span-6 space-y-4">
                {/* Title Card */}
                <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-[#168E86]">
                    1. Название игры
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#263D45] mb-1">
                      Название игры (от 2 букв)
                    </label>
                    <input
                      type="text"
                      value={sc.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val.trim().length >= 2) setTitleValidationErr('');
                        patchStartScreen(
                          { title: val },
                          { titleEdited: val.trim().length >= 2, mishaBuildDone: false },
                        );
                      }}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm font-bold text-[#263D45]"
                    />
                  </div>

                  <div>
                    <div className="text-xs font-bold text-[#263D45] mb-1.5">
                      Шрифт заголовка (кириллица):
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {TITLE_FONTS.map((tf) => {
                        const selected = (sc.titleFont || 'rubik') === tf.id;
                        return (
                          <button
                            key={tf.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              patchStartScreen(
                                { titleFont: tf.id, titleStyle: tf.id === 'onest' ? 'clean' : 'playful' },
                                { titleEdited: isTitleValid, mishaBuildDone: false },
                              );
                            }}
                            className={`p-2 rounded-xl border text-left cursor-pointer transition-all ${
                              selected
                                ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                            }`}
                          >
                            <div className={`${tf.className} text-xs text-[#263D45] truncate`}>
                              {tf.name}
                            </div>
                            <div className="text-[10px] text-[#667D82] truncate">{tf.vibe}</div>
                          </button>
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
                            { id: 'center', label: 'По центру' },
                            { id: 'right', label: 'Справа' },
                          ] as const
                        ).map((al) => {
                          const defaultAl =
                            sc.layoutPreset === 'hero-center' || sc.layoutPreset === 'hero-bottom'
                              ? 'center'
                              : sc.layoutPreset === 'hero-left'
                                ? 'right'
                                : 'left';
                          const active = (sc.titleAlign || defaultAl) === al.id;
                          return (
                            <button
                              key={al.id}
                              type="button"
                              onClick={() => {
                                soundFx.playClick();
                                patchStartScreen(
                                  { titleAlign: al.id },
                                  { titleEdited: isTitleValid, mishaBuildDone: false },
                                );
                              }}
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

                    <div>
                      <label htmlFor="title-scale-range" className="block text-xs font-bold text-[#263D45] mb-1">
                        Размер заголовка ({Math.round((sc.titleScale || 1) * 100)}%)
                      </label>
                      <input
                        id="title-scale-range"
                        type="range"
                        min={0.75}
                        max={1.3}
                        step={0.05}
                        value={sc.titleScale || 1}
                        onChange={(e) =>
                          patchStartScreen(
                            { titleScale: Number(e.target.value) },
                            { titleEdited: isTitleValid, mishaBuildDone: false },
                          )
                        }
                        className="w-full accent-[#20B5A7] mt-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {TITLE_EFFECTS.map((ef) => {
                      const active = (sc.titleEffect || 'shadow-3d') === ef.id;
                      return (
                        <button
                          key={ef.id}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            patchStartScreen(
                              {
                                titleEffect: ef.id,
                                titleStyle: ef.id === 'outline' ? 'bold' : sc.titleStyle,
                              },
                              { titleEdited: isTitleValid, mishaBuildDone: false },
                            );
                          }}
                          className={`p-2 rounded-xl border text-left cursor-pointer ${
                            active
                              ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                          }`}
                        >
                          <div className="text-[11px] font-bold">{ef.label}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#263D45]">Цвет заголовка:</span>
                    {TITLE_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => {
                          soundFx.playClick();
                          patchStartScreen(
                            { titleColor: c.hex },
                            { titleEdited: isTitleValid, mishaBuildDone: false },
                          );
                        }}
                        style={{ backgroundColor: c.hex }}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                          (sc.titleColor || '#FFFFFF').toUpperCase() === c.hex
                            ? 'border-[#20B5A7] scale-110 ring-2 ring-[#20B5A7]/30'
                            : 'border-[#CBD5E1]'
                        }`}
                      />
                    ))}
                    <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] text-[11px] font-bold text-[#263D45] cursor-pointer">
                      <span>Свой</span>
                      <input
                        type="color"
                        value={sc.titleColor || '#FFFFFF'}
                        onChange={(e) =>
                          patchStartScreen(
                            { titleColor: e.target.value },
                            { titleEdited: isTitleValid, mishaBuildDone: false },
                          )
                        }
                        className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>

                  {needsContrastHelp && (
                    <div className="p-2.5 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-[11px] text-[#6E500B] flex flex-wrap items-center justify-between gap-2">
                      <span>Тонкая тень может сливаться с фоном — включи обводку или подложку!</span>
                      <button
                        type="button"
                        onClick={() =>
                          patchStartScreen(
                            { titleEffect: 'outline' },
                            { titleEdited: isTitleValid, mishaBuildDone: false },
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] font-bold cursor-pointer"
                      >
                        Включить обводку
                      </button>
                    </div>
                  )}
                </div>

                {/* Independent Subtitle Card */}
                <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-[#9679DD]">
                      2. Подзаголовок (независимые настройки)
                    </span>
                    <span className="text-[10px] font-bold text-[#667D82]">По желанию</span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#263D45] mb-1">
                      Текст подзаголовка
                    </label>
                    <input
                      type="text"
                      value={sc.subtitle}
                      onChange={(e) =>
                        patchStartScreen(
                          { subtitle: e.target.value },
                          {
                            titleEdited: isTitleValid,
                            subtitleEdited: true,
                            mishaBuildDone: false,
                          },
                        )
                      }
                      placeholder="Например: Собери кристаллы и найди портал"
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-xs font-semibold text-[#263D45]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="subtitle-size-range" className="block text-xs font-bold text-[#263D45] mb-1">
                        Размер подзаголовка ({sc.subtitleFontSize ?? 18} px)
                      </label>
                      <input
                        id="subtitle-size-range"
                        type="range"
                        min={12}
                        max={34}
                        step={1}
                        value={sc.subtitleFontSize ?? 18}
                        onChange={(e) =>
                          patchStartScreen(
                            { subtitleFontSize: Number(e.target.value) },
                            { subtitleEdited: true, mishaBuildDone: false },
                          )
                        }
                        className="w-full accent-[#9679DD]"
                      />
                    </div>
                    <div>
                      <label htmlFor="subtitle-gap-range" className="block text-xs font-bold text-[#263D45] mb-1">
                        Отступ от заголовка ({sc.subtitleGap ?? 10} px)
                      </label>
                      <input
                        id="subtitle-gap-range"
                        type="range"
                        min={0}
                        max={40}
                        step={2}
                        value={sc.subtitleGap ?? 10}
                        onChange={(e) =>
                          patchStartScreen(
                            { subtitleGap: Number(e.target.value) },
                            { subtitleEdited: true, mishaBuildDone: false },
                          )
                        }
                        className="w-full accent-[#9679DD]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-[#263D45] mb-1">Шрифт подзаголовка:</div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                      {TITLE_FONTS.map((tf) => {
                        const selected = (sc.subtitleFont || 'onest') === tf.id;
                        return (
                          <button
                            key={tf.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              patchStartScreen(
                                { subtitleFont: tf.id },
                                { subtitleEdited: true, mishaBuildDone: false },
                              );
                            }}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold truncate cursor-pointer ${
                              selected
                                ? 'bg-[#F5F2FC] border-[#9679DD] text-[#6E52B8]'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            {tf.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <div className="text-xs font-bold text-[#263D45] mb-1">Насыщенность и наклон</div>
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            { id: '600', label: 'Средний' },
                            { id: '700', label: 'Плотный' },
                            { id: '800', label: 'Жирный' },
                          ] as const
                        ).map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              patchStartScreen(
                                { subtitleWeight: w.id },
                                { subtitleEdited: true, mishaBuildDone: false },
                              );
                            }}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              (sc.subtitleWeight || '600') === w.id
                                ? 'bg-[#9679DD] border-[#9679DD] text-white'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            patchStartScreen(
                              { subtitleItalic: !sc.subtitleItalic },
                              { subtitleEdited: true, mishaBuildDone: false },
                            );
                          }}
                          className={`px-2 py-1 rounded-lg border text-[11px] font-bold italic cursor-pointer ${
                            sc.subtitleItalic
                              ? 'bg-[#9679DD] border-[#9679DD] text-white'
                              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                          }`}
                        >
                          Курсив
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[#263D45] mr-1">Цвет:</span>
                      {TITLE_COLORS.map((c) => (
                        <button
                          key={`sub-${c.hex}`}
                          type="button"
                          title={c.label}
                          onClick={() => {
                            soundFx.playClick();
                            patchStartScreen(
                              { subtitleColor: c.hex },
                              { subtitleEdited: true, mishaBuildDone: false },
                            );
                          }}
                          style={{ backgroundColor: c.hex }}
                          className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                            (sc.subtitleColor || '#FFFFFF').toUpperCase() === c.hex
                              ? 'border-[#9679DD] scale-110 ring-2 ring-[#9679DD]/30'
                              : 'border-[#CBD5E1]'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Свой цвет подзаголовка"
                        value={sc.subtitleColor || '#FFFFFF'}
                        onChange={(e) =>
                          patchStartScreen(
                            { subtitleColor: e.target.value },
                            { subtitleEdited: true, mishaBuildDone: false },
                          )
                        }
                        className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-[#263D45] mb-1">Эффект подзаголовка:</div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1">
                      {SUBTITLE_EFFECTS.map((ef) => {
                        const active = (sc.subtitleEffect || 'soft-shadow') === ef.id;
                        return (
                          <button
                            key={ef.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              patchStartScreen(
                                { subtitleEffect: ef.id },
                                { subtitleEdited: true, mishaBuildDone: false },
                              );
                            }}
                            className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                              active
                                ? 'bg-[#9679DD] border-[#9679DD] text-white'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            {ef.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Live Preview (Single Shared Renderer 960x540) */}
              <div className="lg:col-span-6 lg:sticky lg:top-20 rounded-2xl border border-[#DFE9E7] bg-white p-3.5 space-y-2 shadow-sm">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#263D45]">
                    Живой предпросмотр текста (16:9)
                  </span>
                  <span className="text-[11px] text-[#667D82]">Совпадает с игрой 1-в-1</span>
                </div>
                <StartScreenStaticPreview
                  project={project}
                  mode="full"
                  allowPlaceholderZeroLeakage={false}
                  backgroundReady={pipeline.backgroundReady}
                  heroReady={pipeline.heroReady}
                  artworkReady={isArtworkReady}
                  showSafeZones={false}
                />
                <p className="text-[11px] text-[#667D82]">
                  Заголовок и подзаголовок настраиваются полностью независимо — изменение размера заголовка не сдвигает стиль подзаголовка.
                </p>
              </div>
            </div>

            {titleValidationErr && (
              <div className="p-2.5 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325]">
                {titleValidationErr}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => goToStage(4)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Назад</span>
              </button>
              <button
                type="button"
                disabled={!isTitleValid}
                onClick={() => {
                  if (!isTitleValid) {
                    soundFx.playError();
                    setTitleValidationErr('Введи название игры (минимум 2 буквы).');
                    return;
                  }
                  soundFx.playClick();
                  patchPipeline({ titleEdited: true, subtitleEdited: true });
                  goToStage(6);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>Дальше: Кнопка старта</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STAGE 6: DEDICATED START BUTTON EDITOR ================= */}
        {stage === 6 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Настрой заметную кнопку старта
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Настрой надпись, форму, цвет, размер и эффект кнопки. Проверь нажатое состояние прямо здесь — игра от этого ещё не запустится.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-6 space-y-4">
                <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#263D45] mb-1">
                        Надпись на кнопке
                      </label>
                      <input
                        type="text"
                        value={sc.buttonText}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.trim().length >= 1) setButtonValidationErr('');
                          patchStartScreen(
                            { buttonText: val },
                            { buttonEdited: val.trim().length >= 1, mishaBuildDone: false },
                          );
                        }}
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm font-bold text-[#263D45]"
                      />
                    </div>

                    <div>
                      <div className="text-xs font-bold text-[#263D45] mb-1">Форма кнопки</div>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { id: 'rounded', label: 'Мягкая' },
                            { id: 'pill', label: 'Капсула' },
                            { id: 'chunky', label: '3D' },
                            { id: 'square', label: 'Квадрат' },
                          ] as Array<{ id: ButtonSkin; label: string }>
                        ).map((bs) => (
                          <button
                            key={bs.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              patchStartScreen(
                                { buttonSkin: bs.id },
                                { buttonEdited: isButtonValid, mishaBuildDone: false },
                              );
                            }}
                            className={`min-h-[38px] px-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              sc.buttonSkin === bs.id
                                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            {bs.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Button Effect Selector */}
                  <div>
                    <div className="text-xs font-bold text-[#263D45] mb-1.5">Эффект кнопки:</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {BUTTON_EFFECTS.map((be) => {
                        const active = (sc.buttonEffect || 'shadow-3d') === be.id;
                        return (
                          <button
                            key={be.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              patchStartScreen(
                                { buttonEffect: be.id },
                                { buttonEdited: isButtonValid, mishaBuildDone: false },
                              );
                            }}
                            className={`p-2 rounded-xl border text-left cursor-pointer ${
                              active
                                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86] ring-1 ring-[#20B5A7]/30'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            <div className="text-[11px] font-extrabold">{be.label}</div>
                            <div className="text-[10px] text-[#667D82] leading-tight mt-0.5">{be.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Colors */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#263D45]">Цвет кнопки:</span>
                      {BUTTON_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          title={c.label}
                          onClick={() => {
                            soundFx.playClick();
                            patchStartScreen(
                              {
                                buttonColor: c.hex,
                                buttonTextColor:
                                  c.hex === '#263D45' || c.hex === '#9679DD' ? '#FFFFFF' : '#263D45',
                              },
                              { buttonEdited: isButtonValid, mishaBuildDone: false },
                            );
                          }}
                          style={{ backgroundColor: c.hex }}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                            (sc.buttonColor || '#F3C54A').toUpperCase() === c.hex
                              ? 'border-[#20B5A7] scale-110'
                              : 'border-[#CBD5E1]'
                          }`}
                        />
                      ))}
                      <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] text-[11px] font-bold text-[#263D45] cursor-pointer">
                        <span>Свой</span>
                        <input
                          type="color"
                          value={sc.buttonColor || '#F3C54A'}
                          onChange={(e) => {
                            const hex = e.target.value;
                            const textCol = getRelativeLuminance(hex) < 0.36 ? '#FFFFFF' : '#263D45';
                            patchStartScreen(
                              { buttonColor: hex, buttonTextColor: textCol },
                              { buttonEdited: isButtonValid, mishaBuildDone: false },
                            );
                          }}
                          className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                      </label>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-[#263D45]">Текст:</span>
                      {(['#263D45', '#FFFFFF'] as const).map((tc) => (
                        <button
                          key={tc}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            patchStartScreen(
                              { buttonTextColor: tc },
                              { buttonEdited: isButtonValid, mishaBuildDone: false },
                            );
                          }}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            (sc.buttonTextColor || '#263D45').toUpperCase() === tc
                              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                              : 'bg-white border-[#DFE9E7] text-[#263D45]'
                          }`}
                        >
                          {tc === '#FFFFFF' ? 'Белый' : 'Тёмный'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Size & Outline */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-xs font-bold text-[#263D45] mb-1">
                        Размер кнопки ({Math.round(sc.buttonScale * 100)}%)
                      </label>
                      <input
                        type="range"
                        min={0.85}
                        max={1.25}
                        step={0.05}
                        value={sc.buttonScale}
                        onChange={(e) =>
                          patchStartScreen(
                            { buttonScale: Number(e.target.value) },
                            { buttonEdited: isButtonValid, mishaBuildDone: false },
                          )
                        }
                        className="w-full accent-[#20B5A7]"
                      />
                    </div>
                    <label className="min-h-[38px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center gap-2 text-xs font-bold text-[#263D45] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(sc.buttonOutline)}
                        onChange={(e) =>
                          patchStartScreen(
                            { buttonOutline: e.target.checked },
                            { buttonEdited: isButtonValid, mishaBuildDone: false },
                          )
                        }
                        className="w-4 h-4 accent-[#20B5A7]"
                      />
                      <span>Светлая обводка</span>
                    </label>
                  </div>

                  {/* Interactive Normal vs Pressed Tester */}
                  <div className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-[#263D45]">
                        Проверка состояния нажатия (без запуска игры):
                      </span>
                      <span className="text-[11px] font-bold text-[#168E86]">
                        {buttonPressedPreview ? 'Состояние: Нажата' : 'Состояние: Обычное'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setButtonPressedPreview((v) => !v);
                        }}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                          buttonPressedPreview
                            ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                            : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                        }`}
                      >
                        {buttonPressedPreview ? 'Показать обычное состояние' : 'Показать нажатое состояние'}
                      </button>
                      <button
                        type="button"
                        onPointerDown={() => {
                          soundFx.playClick();
                          setButtonPressedPreview(true);
                        }}
                        onPointerUp={() => setButtonPressedPreview(false)}
                        onPointerLeave={() => setButtonPressedPreview(false)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-xs font-bold text-[#5D4408] cursor-pointer select-none"
                      >
                        Удерживай для теста клика
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 lg:sticky lg:top-20 rounded-2xl border border-[#DFE9E7] bg-white p-3.5 space-y-2 shadow-sm">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#263D45]">
                    Живой предпросмотр кнопки (16:9)
                  </span>
                  <span className="text-[11px] text-[#667D82]">
                    {buttonPressedPreview ? 'Показано нажатое состояние' : 'Обычное состояние'}
                  </span>
                </div>
                <StartScreenStaticPreview
                  project={project}
                  mode="full"
                  allowPlaceholderZeroLeakage={false}
                  backgroundReady={pipeline.backgroundReady}
                  heroReady={pipeline.heroReady}
                  artworkReady={isArtworkReady}
                  buttonPressedPreview={buttonPressedPreview}
                  showSafeZones={false}
                />
              </div>
            </div>

            {buttonValidationErr && (
              <div className="p-2.5 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325]">
                {buttonValidationErr}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => goToStage(5)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Назад</span>
              </button>
              <button
                type="button"
                disabled={!isButtonValid}
                onClick={() => {
                  if (!isButtonValid) {
                    soundFx.playError();
                    setButtonValidationErr('Надпись на кнопке не может быть пустой.');
                    return;
                  }
                  soundFx.playClick();
                  patchPipeline({ buttonEdited: true });
                  goToStage(7);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>Дальше: Расстановка на холсте</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STAGE 7: INTERACTIVE ELEMENT PLACEMENT + DECORATIVE EFFECTS ================= */}
        {stage === 7 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Расставь элементы на холсте и добавь эффекты
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Свободно перемести название, подзаголовок и кнопку по экрану, по желанию включи лёгкие декоративные эффекты позади текста и сохрани композицию.
              </p>
            </div>

            {/* Optional Decorative Effects Panel (rendered strictly BEHIND hero/text/button) */}
            {(() => {
              const dec = sc.decorativeEffects || {
                enabledEffects: [],
                intensity: 0.55,
                speed: 1,
              };
              const toggleEffect = (effectId: DecorativeEffectId) => {
                soundFx.playClick();
                const exists = dec.enabledEffects.includes(effectId);
                const nextList = exists
                  ? dec.enabledEffects.filter((e) => e !== effectId)
                  : [...dec.enabledEffects, effectId];
                patchStartScreen(
                  { decorativeEffects: { ...dec, enabledEffects: nextList } },
                  { mishaBuildDone: false },
                );
              };

              return (
                <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-[#263D45] flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-[#9679DD]" />
                        <span>Декоративные эффекты заставки (по желанию)</span>
                      </div>
                      <p className="text-[11px] text-[#667D82] mt-0.5">
                        Рисуются на заднем плане позади героя, заголовка и кнопки старта — не мешают читать.
                      </p>
                    </div>
                    {dec.enabledEffects.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          patchStartScreen(
                            {
                              decorativeEffects: {
                                enabledEffects: [],
                                intensity: 0.55,
                                speed: 1,
                              },
                            },
                            { mishaBuildDone: false },
                          );
                        }}
                        className="min-h-[32px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#F28C69] text-[11px] font-bold text-[#667D82] hover:text-[#B54325] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Сбросить эффекты</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    {DECORATIVE_EFFECT_PRESETS.map((ef) => {
                      const active = dec.enabledEffects.includes(ef.id);
                      return (
                        <button
                          key={ef.id}
                          type="button"
                          onClick={() => toggleEffect(ef.id)}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'bg-[#F5F2FC] border-[#9679DD] text-[#5B3FA8] ring-2 ring-[#9679DD]/20'
                              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]/60'
                          }`}
                        >
                          <div className="text-xs font-extrabold flex items-center justify-between gap-1">
                            <span>{ef.label}</span>
                            {active && <CheckCircle2 className="w-3.5 h-3.5 text-[#9679DD] shrink-0" />}
                          </div>
                          <div className="text-[10px] text-[#667D82] leading-snug mt-0.5">
                            {ef.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {dec.enabledEffects.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#EDF3F2]">
                      <label className="block text-xs">
                        <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                          <span>Интенсивность сияния</span>
                          <span>{Math.round(dec.intensity * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={dec.intensity}
                          onChange={(e) =>
                            patchStartScreen(
                              {
                                decorativeEffects: { ...dec, intensity: Number(e.target.value) },
                              },
                              { mishaBuildDone: false },
                            )
                          }
                          className="w-full accent-[#9679DD]"
                        />
                      </label>
                      <label className="block text-xs">
                        <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                          <span>Скорость движения частиц</span>
                          <span>{dec.speed.toFixed(1)}×</span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={2}
                          step={0.1}
                          value={dec.speed}
                          onChange={(e) =>
                            patchStartScreen(
                              { decorativeEffects: { ...dec, speed: Number(e.target.value) } },
                              { mishaBuildDone: false },
                            )
                          }
                          className="w-full accent-[#9679DD]"
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })()}

            <StartScreenCanvasPlacer
              project={project}
              backgroundReady={pipeline.backgroundReady}
              heroReady={pipeline.heroReady}
              artworkReady={isArtworkReady}
              placementReviewed={Boolean(pipeline.placementReviewed)}
              onUpdatePosition={(el, pos) => {
                if (el === 'title') {
                  patchStartScreen({ titlePos: pos }, { mishaBuildDone: false });
                } else if (el === 'subtitle') {
                  patchStartScreen({ subtitlePos: pos }, { mishaBuildDone: false });
                } else {
                  patchStartScreen({ buttonPos: pos }, { mishaBuildDone: false });
                }
              }}
              onResetPositions={() => {
                patchStartScreen(
                  {
                    titlePos: undefined,
                    subtitlePos: undefined,
                    buttonPos: undefined,
                  },
                  {
                    placementReviewed: false,
                    mishaBuildDone: false,
                  },
                );
              }}
              onConfirmPlacement={() => {
                patchPipeline(
                  { placementReviewed: true },
                  undefined,
                  undefined,
                  'Подтверждено расположение элементов заставки',
                  'Позиции заголовка, подзаголовка и кнопки зафиксированы в пределах безопасной зоны.',
                );
              }}
            />

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => goToStage(6)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Назад</span>
              </button>
              <button
                type="button"
                disabled={!doneMap[7]}
                onClick={() => {
                  soundFx.playClick();
                  goToStage(8);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>Дальше: Проверка и запуск</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STAGE 8: VERIFY & LAUNCH ================= */}
        {stage === 8 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Проверь заставку и запусти игру
                </h2>
                <p className="text-xs sm:text-sm text-[#4C656C] mt-0.5">
                  Финальная проверка всех компонентов стартового экрана перед передачей Мише и запуском игры.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goToStage(7)}
                className="min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Поправить расположение</span>
              </button>
            </div>

            {/* Pre-flight Technical Verification Matrix */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
              <div className="text-xs font-extrabold text-[#263D45]">
                Проверка подключённых элементов игры:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                {[
                  {
                    label: 'Композиция',
                    ok: doneMap[1],
                    detail: selectedLayoutMeta.title,
                    stageTarget: 1 as StartScreenStageId,
                  },
                  {
                    label: 'Фон уровня (levelBackground)',
                    ok: doneMap[2],
                    detail: sc.backgroundRef ? 'Подключён' : 'Не выбран',
                    stageTarget: 2 as StartScreenStageId,
                  },
                  {
                    label: 'Герой (heroSprite PNG)',
                    ok: doneMap[3],
                    detail: project.runnerGame.character.poses.idle ? 'Проверен Alpha PNG' : 'Не загружен',
                    stageTarget: 3 as StartScreenStageId,
                  },
                  {
                    label: 'Цельная заставка 16:9',
                    ok: doneMap[4],
                    detail: sc.startScreenArtworkRef
                      ? studioSplashCompatible || pipeline.artworkMode !== 'studio-preset'
                        ? 'Подключена к заставке'
                        : 'Нужна своя сцена'
                      : 'Не загружена',
                    stageTarget: 4 as StartScreenStageId,
                  },
                  {
                    label: 'Название и подзаголовок',
                    ok: doneMap[5],
                    detail: sc.title.trim() || 'Не задано',
                    stageTarget: 5 as StartScreenStageId,
                  },
                  {
                    label: 'Кнопка старта',
                    ok: doneMap[6],
                    detail: `${sc.buttonText || 'Начать игру'} · ${sc.buttonEffect || 'shadow-3d'}`,
                    stageTarget: 6 as StartScreenStageId,
                  },
                  {
                    label: 'Позиции на холсте',
                    ok: doneMap[7],
                    detail:
                      sc.titlePos || sc.subtitlePos || sc.buttonPos
                        ? 'Настроены вручную (0..1)'
                        : 'Выровнены по схеме',
                    stageTarget: 7 as StartScreenStageId,
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => goToStage(item.stageTarget)}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      item.ok
                        ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#168E86]'
                        : 'bg-[#FFF3EF] border-[#F28C69] text-[#9A3412]'
                    }`}
                  >
                    <div className="font-extrabold flex items-center justify-between gap-1 text-[11px]">
                      <span className="truncate">{item.label}</span>
                      {item.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    </div>
                    <div className="text-[10px] opacity-85 truncate mt-0.5">{item.detail}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Lesson 1 Playable Test Level Setup: 1 obstacle + ground surface + finish portal */}
            {(() => {
              const level1 = project.runnerGame.levels[0];
              if (!level1) return null;
              const currentTheme = project.runnerGame.themeId;
              const allObstacles = OBJECT_PRESETS.filter((o) => o.kind === 'obstacle');
              const sortedObstacles = [
                ...allObstacles.filter((o) => o.themeId === currentTheme),
                ...allObstacles.filter((o) => o.themeId !== currentTheme),
              ];
              const activeObstacleRef = level1.obstacleRefs[0] || sortedObstacles[0]?.ref;
              const activeGroundRef = level1.groundRef || getDefaultGroundRefForTheme(currentTheme);
              const activePortalRef = level1.portalRef || getDefaultPortalRefForTheme(currentTheme);

              const updateLevel1 = (
                patch: Partial<Project['runnerGame']['levels'][number]>,
                logLabel: string,
                logDetail: string,
              ) => {
                onUpdateProject((prev) => {
                  const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
                  const nextLevels = prev.runnerGame.levels.map((lvl, idx) =>
                    idx === 0 ? { ...lvl, ...patch } : lvl,
                  );
                  const nextBrief =
                    patch.obstacleRefs !== undefined
                      ? {
                          ...prev.gameBrief,
                          hazardIds: Array.from(
                            new Set(nextLevels.flatMap((l) => l.obstacleRefs)),
                          ),
                          obstacle: logDetail || prev.gameBrief.obstacle,
                        }
                      : prev.gameBrief;
                  return {
                    ...prev,
                    gameBrief: nextBrief,
                    startScreenPipeline: { ...currentP, mishaBuildDone: false },
                    runnerGame: { ...prev.runnerGame, levels: nextLevels },
                    buildEvents: appendBuildEvent(prev.buildEvents, logLabel, logDetail),
                  };
                });
              };

              return (
                <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-[#263D45]">
                        Настройка твоего первого тестового уровня (Урок 1 — 1 уровень)
                      </div>
                      <p className="text-[11px] text-[#667D82] mt-0.5">
                        Выбери 1 препятствие под твой мир, покрытие земли под ногами героя и финишные врата-портал в конце трассы.
                      </p>
                    </div>
                  </div>

                  {/* 1. One Obstacle matching world */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[#263D45]">
                      1. Препятствие на трассе (выбрано 1):
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                      {sortedObstacles.slice(0, 8).map((obs) => {
                        const selected = activeObstacleRef === obs.ref;
                        const isNativeTheme = obs.themeId === currentTheme;
                        const obsSrc = rasterUrls[obs.ref] || resolvePresetAssetDataUrl(obs.ref);
                        return (
                          <button
                            key={obs.ref}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              updateLevel1(
                                { obstacleRefs: [obs.ref] },
                                'Выбрано препятствие тестового уровня',
                                obs.title,
                              );
                            }}
                            className={`p-2 rounded-xl border text-left flex items-center gap-2 cursor-pointer transition-all ${
                              selected
                                ? 'bg-[#FFF3EF] border-[#F28C69] ring-2 ring-[#F28C69]/25'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#F28C69]'
                            }`}
                          >
                            {obsSrc ? (
                              <img
                                src={obsSrc}
                                alt={obs.title}
                                className="w-10 h-10 object-contain shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-[#EDF3F2] shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-bold text-[#263D45] leading-tight">
                                {obs.title}
                              </div>
                              {isNativeTheme && (
                                <div className="text-[10px] font-semibold text-[#168E86]">
                                  Под твой мир
                                </div>
                              )}
                            </div>
                            {selected && <CheckCircle2 className="w-3.5 h-3.5 text-[#F28C69] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Ground surface */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[#263D45]">
                      2. Поверхность земли / дороги под ногами героя:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {GROUND_PRESETS.map((g) => {
                        const selected = activeGroundRef === g.ref;
                        return (
                          <button
                            key={g.ref}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              updateLevel1(
                                {
                                  groundRef: g.ref,
                                  groundColor: g.groundColor,
                                  groundAccentColor: g.groundAccentColor,
                                },
                                'Выбрано покрытие земли',
                                g.title,
                              );
                            }}
                            className={`p-2 rounded-xl border text-left space-y-1.5 cursor-pointer transition-all ${
                              selected
                                ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                            }`}
                          >
                            <div className="w-full h-10 rounded-lg overflow-hidden border border-[#DFE9E7] bg-[#1E343B]">
                              <SpriteImage
                                spriteKey={g.spriteKey}
                                alt={g.title}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-[#263D45]">
                              <span className="leading-tight">{g.title}</span>
                              {selected && <CheckCircle2 className="w-3.5 h-3.5 text-[#20B5A7] shrink-0" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Finish Portal Gate */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[#263D45]">
                      3. Финишный портал / врата в конце тестового уровня:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                      {PORTAL_PRESETS.map((p) => {
                        const selected = activePortalRef === p.ref;
                        return (
                          <button
                            key={p.ref}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              updateLevel1(
                                { portalRef: p.ref },
                                'Выбран финишный портал',
                                p.title,
                              );
                            }}
                            className={`p-2 rounded-xl border text-left flex items-center gap-2 cursor-pointer transition-all ${
                              selected
                                ? 'bg-[#F5F2FC] border-[#9679DD] ring-2 ring-[#9679DD]/25'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#9679DD]'
                            }`}
                          >
                            <div className="w-10 h-10 rounded-lg bg-[#162930] border border-[#DFE9E7] flex items-center justify-center p-0.5 shrink-0">
                              <SpriteImage
                                spriteKey={p.spriteKey}
                                alt={p.title}
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="min-w-0 flex-1 text-[11px] font-bold text-[#263D45] leading-tight">
                              {p.title}
                            </div>
                            {selected && <CheckCircle2 className="w-3.5 h-3.5 text-[#9679DD] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            <MishaCodeReveal
              project={project}
              mishaBuildDone={Boolean(pipeline.mishaBuildDone)}
              onBuildComplete={() => {
                patchPipeline(
                  { mishaBuildDone: true },
                  undefined,
                  undefined,
                  'Сборка у разработчика Миши завершена',
                  `Подключены цельная заставка, заголовок «${sc.title}» и кнопка «${sc.buttonText}».`,
                );
              }}
              onOpenCodeLab={() => setCodeLabOpen(true)}
              onLaunchPreview={() => setPlayStageRevealed(true)}
              onReturnToArtwork={() => goToStage(4)}
            />

            {/* Two modes clearly separated: Static Start Screen -> Explicit Launch -> Playable Game */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#263D45]">
                  {pipeline.mishaBuildDone && playStageRevealed
                    ? 'Режим игры (16:9) — нажми кнопку на заставке или «Тестировать во весь экран»'
                    : 'Режим 1: Стартовый экран в реальном масштабе (16:9)'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {pipeline.mishaBuildDone && !playStageRevealed && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setPlayStageRevealed(true);
                      }}
                      className="btn-game btn-game-primary min-h-[38px] px-4 py-1.5 text-xs"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Запустить игру</span>
                    </button>
                  )}
                  {pipeline.mishaBuildDone && playStageRevealed && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setPlayStageRevealed(false);
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Вернуться на стартовый экран</span>
                    </button>
                  )}
                </div>
              </div>

              {stage8Unlocked && pipeline.mishaBuildDone && playStageRevealed ? (
                <PlayPreviewStage
                  project={project}
                  activeLevelIndex={0}
                  previewTarget="menu"
                  allowDebugToggles={false}
                  defaultShowSafeZones={false}
                  onReturnToArtwork={() => goToStage(4)}
                  onPlayTested={() => {
                    if (!pipeline.previewTested) {
                      patchPipeline(
                        { previewTested: true },
                        undefined,
                        undefined,
                        'Протестирован стартовый экран',
                        'Запуск Play Preview после сборки с Мишей.',
                      );
                    }
                  }}
                />
              ) : (
                <StartScreenStaticPreview
                  project={project}
                  mode="full"
                  allowPlaceholderZeroLeakage={false}
                  backgroundReady={pipeline.backgroundReady}
                  heroReady={pipeline.heroReady}
                  artworkReady={isArtworkReady}
                  showSafeZones={false}
                />
              )}
            </div>

            {/* Post-Launch Verification Checklist */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
              <div className="text-xs font-extrabold text-[#263D45]">
                Контрольная проверка перед завершением:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { key: 'heroProportions' as const, label: 'Герой в игре отображается без сплющивания' },
                  { key: 'seamlessBg' as const, label: 'Фон уровня прокручивается без заметного шва' },
                  { key: 'textAndButton' as const, label: 'Название, подзаголовок и кнопка совпадают с редактором' },
                  { key: 'mobileLandscape' as const, label: 'Экран 16:9 адаптирован для горизонтальной игры' },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] cursor-pointer text-[#263D45]"
                  >
                    <input
                      type="checkbox"
                      checked={qaChecks[item.key]}
                      onChange={(e) =>
                        setQaChecks((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#20B5A7]"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Celebratory Stage 8 Final Screen: Tasks Checklist, Mark Congrats, Consolidation Quiz, Fireworks, Wallet Coin-Drop & Achievements */}
            {pipeline.mishaBuildDone && pipeline.previewTested && (
              <LessonCompletionCelebration
                project={project}
                onCompleteCelebration={() => {
                  if (!pipeline.celebrationCompleted) {
                    patchPipeline(
                      { celebrationCompleted: true },
                      undefined,
                      undefined,
                      'Пройден финальный квиз Урока 1',
                      'Ученик закрепил знания о композиции и запуске первого уровня.',
                    );
                  }
                }}
              />
            )}
          </div>
        )}
      </div>

      <CodeLabModal
        isOpen={codeLabOpen}
        project={project}
        onClose={() => setCodeLabOpen(false)}
        onUpdateProject={onUpdateProject}
      />

      <WhiteBgRemoverModal
        isOpen={Boolean(bgRemoverFile)}
        sourceFile={bgRemoverFile}
        title="Убрать белый фон у героя (локальный резерв)"
        onClose={() => setBgRemoverFile(null)}
        onApply={async (cleanedFile, originalFile) => {
          const check = await runTechnicalImageCheck(cleanedFile, 'character');
          setBgRemoverFile(null);
          if (check.passed) {
            await commitApprovedHeroFile(cleanedFile, check, originalFile);
          } else {
            if (rejectedHeroPreviewUrl) URL.revokeObjectURL(rejectedHeroPreviewUrl);
            setRejectedHeroFile(cleanedFile);
            setRejectedHeroPreviewUrl(URL.createObjectURL(cleanedFile));
            setRejectedHeroCheck(check);
          }
        }}
      />
    </div>
  );
}
