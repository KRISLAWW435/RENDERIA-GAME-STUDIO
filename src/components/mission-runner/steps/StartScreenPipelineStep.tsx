import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crop,
  Eraser,
  ExternalLink,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Type,
  Upload,
  User,
} from 'lucide-react';
import {
  NEUTRAL_HERO_PRESETS,
  STUDIO_RASTER_BACKGROUNDS,
  STUDIO_SPLASH_ARTWORK_PRESET,
  THEME_PACKS,
  preloadStarterRasterAssets,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { STAGE_REWARDS } from '../../../data/rewardsConfig';
import {
  computeMirroredBgTiles,
  resolveBrightnessAlpha,
} from '../../../engine/startScreenLayout';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import {
  appendBuildEvent,
  awardCoinsIdempotent,
  createDefaultStartScreenPipeline,
} from '../../../storage/projectFactory';
import type {
  BackgroundBrightness,
  ButtonSkin,
  HeroAppearanceConfig,
  LayoutPresetId,
  Project,
  StartScreenPipelineState,
  StartScreenSceneConfig,
  TechnicalImageCheckResult,
  TitleEffectId,
  TitleFontId,
} from '../../../types/project';
import {
  appearanceToLegacyHeroDesign,
  buildCleanRussianHeroPrompt,
  buildCleanRussianStartScreenArtworkPrompt,
  createDefaultStartScreenSceneConfig,
  doesHeroTextConflictWithCreature,
  getCreatureAwareSceneOptions,
  isHumanoidCreatureType,
  resolveHeroAppearance,
  summarizeHeroAppearance,
} from '../../../utils/heroPromptBuilder';
import { runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { CodeLabModal } from '../../game-builder/CodeLabModal';
import { MishaCodeReveal } from '../../game-builder/MishaCodeReveal';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { StartScreenStaticPreview } from '../../game-builder/StartScreenStaticPreview';
import { HeroAppearanceEditor } from './HeroAppearanceEditor';

interface StartScreenPipelineStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenMoodboard?: () => void;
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
    hint: 'Крупный заголовок сверху, кнопка справа внизу',
    promptSpaceTip: 'Широкая спокойная верхняя область под крупный заголовок.',
  },
];

const PIPELINE_STAGES = [
  { id: 1, shortLabel: 'Композиция', title: 'Выбери расположение элементов', icon: Layers },
  { id: 2, shortLabel: 'Фон мира', title: 'Создай фон игрового мира', icon: ImageIcon },
  { id: 3, shortLabel: 'Герой', title: 'Создай своего героя', icon: User },
  { id: 4, shortLabel: 'Цельная заставка', title: 'Создай общую сцену с героем', icon: Sparkles },
  { id: 5, shortLabel: 'Название и кнопка', title: 'Добавь название и кнопку', icon: Type },
  { id: 6, shortLabel: 'Проверка и запуск', title: 'Проверь стартовый экран и запусти игру', icon: Play },
] as const;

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
            ? 'left-[7%] bottom-[14%]'
            : id === 'hero-left'
              ? 'right-[7%] bottom-[14%]'
              : id === 'hero-center'
                ? 'left-1/2 -translate-x-1/2 bottom-[8%]'
                : 'right-[7%] bottom-[12%]'
        }`}
      >
        <div className="px-2 py-0.5 rounded-full bg-[#F3C54A] border border-white/80 text-[6.5px] font-extrabold text-[#263D45]">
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
      ) : (
        <img
          src={
            assetRef.startsWith('preset:')
              ? rasterUrls[assetRef] || resolvePresetAssetDataUrl(assetRef)
              : assetRef
          }
          alt={alt}
          className={checker ? 'h-full w-auto object-contain' : 'w-full h-full object-cover'}
        />
      )}
    </div>
  );
}

export function StartScreenPipelineStep({
  project,
  onUpdateProject,
  onOpenMoodboard,
}: StartScreenPipelineStepProps) {
  const pipeline: StartScreenPipelineState =
    project.startScreenPipeline || createDefaultStartScreenPipeline();
  const sc = project.runnerGame.startScreen;
  const brief = project.gameBrief;
  const stageTopRef = useRef<HTMLDivElement>(null);

  const [stage, setStageState] = useState<1 | 2 | 3 | 4 | 5 | 6>(() => {
    if (pipeline.activeStage) return pipeline.activeStage;
    if (!pipeline.compositionChosen || !pipeline.compositionQuizPassed) return 1;
    if (!pipeline.backgroundReady) return 2;
    if (!pipeline.heroReady) return 3;
    if (!pipeline.artworkReady || !sc.startScreenArtworkRef) return 4;
    if (!pipeline.titleEdited || !pipeline.buttonEdited) return 5;
    return 6;
  });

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
  const [promptHelpOpen, setPromptHelpOpen] = useState(false);
  const [photoRoomOpen, setPhotoRoomOpen] = useState(false);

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
  const creatureSceneOptions = getCreatureAwareSceneOptions(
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
  ) => {
    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const nextCoins = rewardConfig
        ? awardCoinsIdempotent(
            prev.coins,
            rewardConfig.amount,
            rewardConfig.reason,
            rewardConfig.id,
            'mission-01',
            'm1-s6-start-screen',
          )
        : prev.coins;
      return {
        ...prev,
        startScreenPipeline: { ...currentP, ...patch },
        runnerGame: runnerPatch ? { ...prev.runnerGame, ...runnerPatch } : prev.runnerGame,
        coins: nextCoins,
        buildEvents: logLabel
          ? appendBuildEvent(prev.buildEvents, logLabel, logDetail || '')
          : prev.buildEvents,
      };
    });

    if (rewardConfig) {
      showRewardFlashIfNew(rewardConfig);
    }
  };

  const goToStage = (nextStage: 1 | 2 | 3 | 4 | 5 | 6) => {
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

  const patchSceneConfig = (patch: Partial<StartScreenSceneConfig>) => {
    patchPipeline({
      sceneConfig: {
        ...sceneConfig,
        ...patch,
      },
    });
  };

  const updateHeroAppearanceSync = (nextAppearance: HeroAppearanceConfig) => {
    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const prevAppearance = resolveHeroAppearance(prev.gameBrief, currentP.heroDesign);
      const prevAutoSummary = summarizeHeroAppearance('', prevAppearance);
      const currentHero = prev.gameBrief.hero.trim();
      const targetCreature =
        nextAppearance.creatureType === 'Свой вариант'
          ? nextAppearance.customCreatureType || ''
          : nextAppearance.creatureType;
      const shouldRegenerate =
        currentHero.length < 2 ||
        currentHero === prevAutoSummary ||
        doesHeroTextConflictWithCreature(currentHero, targetCreature);
      const nextHero = shouldRegenerate
        ? summarizeHeroAppearance('', nextAppearance)
        : summarizeHeroAppearance(prev.gameBrief.hero, nextAppearance);
      let nextSceneConfig = currentP.sceneConfig || createDefaultStartScreenSceneConfig();
      if (prevAppearance.creatureType !== nextAppearance.creatureType) {
        const prevOpts = getCreatureAwareSceneOptions(
          prevAppearance.creatureType || prev.gameBrief.hero,
          prev.gameBrief.world,
        );
        const nextOpts = getCreatureAwareSceneOptions(
          targetCreature || nextAppearance.creatureType,
          prev.gameBrief.world,
        );
        const defScene = createDefaultStartScreenSceneConfig();
        const pickSynced = (
          currVal: string,
          defVal: string,
          prevList: string[],
          nextList: string[],
        ): string => {
          if (!currVal || currVal === defVal || prevList.includes(currVal)) {
            return nextList[0] || currVal;
          }
          return currVal;
        };
        nextSceneConfig = {
          ...nextSceneConfig,
          action: pickSynced(nextSceneConfig.action, defScene.action, prevOpts.actions, nextOpts.actions),
          pose: pickSynced(nextSceneConfig.pose, defScene.pose, prevOpts.poses, nextOpts.poses),
          gaze: pickSynced(nextSceneConfig.gaze, defScene.gaze, prevOpts.gazes, nextOpts.gazes),
          emotion: pickSynced(nextSceneConfig.emotion, defScene.emotion, prevOpts.emotions, nextOpts.emotions),
          interaction: pickSynced(
            nextSceneConfig.interaction,
            defScene.interaction,
            prevOpts.interactions,
            nextOpts.interactions,
          ),
        };
      }

      return {
        ...prev,
        gameBrief: {
          ...prev.gameBrief,
          heroAppearance: nextAppearance,
          hero: nextHero,
        },
        startScreenPipeline: {
          ...currentP,
          heroDesign: appearanceToLegacyHeroDesign(nextAppearance),
          sceneConfig: nextSceneConfig,
        },
      };
    });
  };

  const selectedLayoutMeta =
    LAYOUT_CARDS.find((c) => c.id === sc.layoutPreset) || LAYOUT_CARDS[0];

  // Step 2 prompt: level background strictly WITHOUT characters, UI, or aspect ratio strings
  const levelBgPromptText = `Создай живописный горизонтальный фон игрового уровня для 2D-раннера (окружение и дорога/платформа для бега). Мир: ${
    brief.world || 'Волшебный лес'
  }. Стиль: ${brief.visualStyle || 'аккуратная стилизованная 3D-графика'}. Настроение: ${
    brief.moodPalette || 'светлое, приключенческое'
  }. Поверхность земли и линия горизонта должны выглядеть ровно и естественно, без резких контрастных столбов по самым краям кадра, чтобы фон плавно продолжался при движении. Строго без персонажей, животных, людей, надписей, букв, логотипов, кнопок и интерфейса.`;

  // Step 3 prompt: isolated hero on white background (3:4 selected in generator)
  const heroPromptText = buildCleanRussianHeroPrompt(brief, heroAppearance);

  // Step 4 prompt: cohesive start-screen illustration (hero integrated inside world, no UI text)
  const artworkPromptText = buildCleanRussianStartScreenArtworkPrompt({
    brief,
    heroAppearance,
    sceneConfig,
    layoutPreset: sc.layoutPreset,
  });

  const isTitleValid = sc.title.trim().length >= 2;
  const isButtonValid = sc.buttonText.trim().length >= 1;
  const isArtworkReady = Boolean(pipeline.artworkReady && sc.startScreenArtworkRef);

  const isStageCompleted = (id: number): boolean => {
    if (id === 1) return pipeline.compositionChosen && Boolean(pipeline.compositionQuizPassed);
    if (id === 2) return pipeline.backgroundReady;
    if (id === 3) return pipeline.heroReady;
    if (id === 4) return isArtworkReady;
    if (id === 5) return Boolean(pipeline.titleEdited && isTitleValid && pipeline.buttonEdited && isButtonValid);
    if (id === 6) return Boolean(pipeline.mishaBuildDone && pipeline.previewTested);
    return false;
  };

  const isStageUnlocked = (id: number): boolean => {
    if (id === 1) return true;
    if (id === 2) return isStageCompleted(1);
    if (id === 3) return isStageUnlocked(2) && isStageCompleted(2);
    if (id === 4) return isStageUnlocked(3) && isStageCompleted(3);
    if (id === 5) return isStageUnlocked(4) && isStageCompleted(4);
    if (id === 6) return isStageUnlocked(5) && isStageCompleted(5);
    return false;
  };

  const getLockReason = (id: number): string => {
    if (id === 2) return 'Сначала выбери схему композиции и ответь на оба вопроса на этапе 1.';
    if (id === 3) return 'Сначала загрузи или выбери фон игрового мира на этапе 2.';
    if (id === 4) return 'Сначала подготовь прозрачного героя (Alpha PNG) на этапе 3.';
    if (id === 5) return 'Сначала создай и загрузи цельную стартовую сцену на этапе 4.';
    if (id === 6) return 'Сначала введи название игры (от 2 букв) и настрой кнопку на этапе 5.';
    return '';
  };

  const commitUploadedLevelBg = async (file: File, check: TechnicalImageCheckResult) => {
    const assetId = `asset-bg-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const blobRef = `blob:${assetId}`;

    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const nextCoins = check.passed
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

    if (check.passed) {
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
      const nextCoins = check.passed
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

    if (check.passed) {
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
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Загружен спрайт героя',
          `${file.name} (${check.width}×${check.height}, прозрачность: да)`,
        ),
      };
    });

    const flashed = showRewardFlashIfNew(
      STAGE_REWARDS.m1HeroChecked,
      `+${STAGE_REWARDS.m1HeroChecked.amount} ReCoins · Герой прошёл проверку!`,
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

  const stage6Unlocked = isStageUnlocked(6);
  const usesStudioHeroPreset = NEUTRAL_HERO_PRESETS.some(
    (p) => p.id === project.runnerGame.character.presetId,
  );
  const completedStages = PIPELINE_STAGES.filter((st) => st.id < stage);

  const renderCollapsedSummaryValue = (id: number): { text: string; thumb?: string; checker?: boolean } => {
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
        text: `«${sc.title || 'Без названия'}» · Кнопка «${sc.buttonText || 'Начать игру'}»`,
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

      {/* Compact Stage Indicator + 6-Step Progress Strip */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/35 text-xs font-extrabold text-[#168E86] whitespace-nowrap shrink-0">
            Этап {stage} из 6 · {PIPELINE_STAGES[stage - 1].shortLabel}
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

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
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
                className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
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
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Выбери расположение элементов
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Композиция помогает игроку сразу увидеть героя, название и кнопку. Выбери, где будет герой, а где останется свободное место для текста.
              </p>
            </div>

            {/* Unified Mockup + 4 Cards right beside each other */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start bg-white p-4 rounded-2xl border border-[#DFE9E7]">
              <div className="lg:col-span-7 space-y-2">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Макет выбранной композиции: «{selectedLayoutMeta.title}»
                </div>
                <StartScreenStaticPreview
                  project={project}
                  mode="composition-mockup"
                  allowPlaceholderZeroLeakage={true}
                  backgroundReady={pipeline.backgroundReady}
                  heroReady={pipeline.heroReady}
                  showSafeZones={true}
                />
              </div>

              <div className="lg:col-span-5 space-y-2.5">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Четыре схемы — выбери одну:
                </div>
                <div className="grid grid-cols-2 gap-2.5">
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
                        className={`group p-2.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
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
                <div className="p-2.5 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-[11px] text-[#168E86] font-semibold">
                  {selectedLayoutMeta.promptSpaceTip} Эта схема пригодится на этапе 4 при создании заставки.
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

            {/* Clean prompt box + collapsible guide */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Промпт для фона уровня (в настройках генератора выбери 16:9):
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPromptHelpOpen((v) => !v)}
                    className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[11px] font-bold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Подсказка</span>
                    <ChevronDown className={`w-3 h-3 transition-transform ${promptHelpOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(levelBgPromptText).catch(() => {});
                      setBgCopied(true);
                      soundFx.playSuccess();
                      patchPipeline({ backgroundPromptCopied: true });
                      setTimeout(() => setBgCopied(false), 2000);
                    }}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {bgCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{bgCopied ? 'Скопировано!' : 'Скопировать промпт'}</span>
                  </button>
                </div>
              </div>

              <p className="text-xs text-[#263D45] bg-[#F4F8F7] p-3 rounded-xl border border-[#DFE9E7] leading-relaxed select-all">
                {levelBgPromptText}
              </p>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <a
                  href="https://labs.google/fx/tools/flow"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#EAF8F6] text-[#168E86] font-bold inline-flex items-center gap-1"
                >
                  <span>Google Flow</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href="https://chat.qwen.ai/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#DFE9E7] text-[#263D45] font-bold inline-flex items-center gap-1"
                >
                  <span>Qwen Chat</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href="https://www.dola.com/chat/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#DFE9E7] text-[#263D45] font-bold inline-flex items-center gap-1"
                >
                  <span>Dola Chat</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {promptHelpOpen && (
                <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 list-decimal pl-5 text-xs text-[#263D45] bg-[#FFFDF4] border border-[#F3C54A]/60 p-3 rounded-xl">
                  <li>Нажми «Скопировать промпт» выше.</li>
                  <li>Открой генератор и вставь текст (Ctrl+V).</li>
                  <li>Отдельно в настройках выбери горизонтальный формат 16:9.</li>
                  <li>Скачай готовый фон без персонажей и загрузи его ниже.</li>
                </ol>
              )}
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
                        <img src={src} alt={bg.title} className="w-full aspect-video object-cover" />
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

        {/* ================= STAGE 3: HERO ================= */}
        {stage === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Создай своего героя
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Сначала создай отдельный образ героя (3:4 на белом фоне, затем прозрачный PNG). Он понадобится для игрового процесса. На следующем шаге мы поместим его в настоящую сцену стартового экрана.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              <div className="lg:col-span-8">
                <HeroAppearanceEditor
                  appearance={heroAppearance}
                  heroIdeaText={brief.hero}
                  onChangeHeroIdeaText={(val) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      gameBrief: { ...prev.gameBrief, hero: val },
                    }))
                  }
                  onChange={updateHeroAppearanceSync}
                />
              </div>

              <div className="lg:col-span-4 p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 flex flex-col justify-between gap-2.5 text-xs">
                <div>
                  <div className="font-display font-extrabold text-sm text-[#168E86]">
                    Образ твоего героя
                  </div>
                  <p className="text-[11px] text-[#4C656C] mt-0.5">
                    Выбранные параметры сразу собираются в чистый русский промпт:
                  </p>
                </div>
                <ul className="space-y-1 text-[11px] text-[#263D45] bg-white rounded-xl p-3 border border-[#DFE9E7]">
                  {(brief.hero.trim() || heroAppearance.creatureType) && (
                    <li>
                      <strong>Кто:</strong>{' '}
                      {heroAppearance.creatureType === 'Свой вариант'
                        ? heroAppearance.customCreatureType || brief.hero || '—'
                        : heroAppearance.creatureType || brief.hero}
                    </li>
                  )}
                  {isHumanoidCreatureType(heroAppearance.creatureType) && heroAppearance.genderOption && (
                    <li><strong>Образ:</strong> {heroAppearance.genderOption}</li>
                  )}
                  {heroAppearance.roleTrait && (
                    <li>
                      <strong>Роль:</strong>{' '}
                      {heroAppearance.roleTrait === 'Свой вариант'
                        ? heroAppearance.customRole || '—'
                        : heroAppearance.roleTrait}
                    </li>
                  )}
                  {heroAppearance.clothing && (
                    <li>
                      <strong>Одежда:</strong>{' '}
                      {heroAppearance.clothing === 'Свой вариант'
                        ? heroAppearance.customClothing || '—'
                        : heroAppearance.clothing}
                    </li>
                  )}
                  {heroAppearance.palette && (
                    <li><strong>Цвета:</strong> {heroAppearance.palette}</li>
                  )}
                  {heroAppearance.moodExpression && (
                    <li><strong>Настроение:</strong> {heroAppearance.moodExpression}</li>
                  )}
                </ul>
                <div className="text-[11px] font-bold text-[#6E500B] bg-[#FFFDF4] border border-[#F3C54A] rounded-xl px-3 py-2">
                  В настройках генератора выбери вертикальный формат <strong>3:4</strong>.
                </div>
              </div>
            </div>

            {/* Prompt + PhotoRoom collapsible guide */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Промпт героя (в полный рост на белом фоне, 3:4 в настройках генератора):
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(heroPromptText).catch(() => {});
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
              <p className="text-xs text-[#263D45] bg-[#F4F8F7] p-2.5 rounded-xl border border-[#DFE9E7] leading-relaxed select-all">
                {heroPromptText}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap gap-2">
                  <a
                    href="https://labs.google/fx/tools/flow"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-[#EAF8F6] text-[#168E86] font-bold inline-flex items-center gap-1"
                  >
                    <span>Google Flow</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://chat.qwen.ai/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#DFE9E7] text-[#263D45] font-bold inline-flex items-center gap-1"
                  >
                    <span>Qwen Chat</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://www.photoroom.com/tools/background-remover"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-[#9679DD] text-white font-bold inline-flex items-center gap-1"
                  >
                    <span>Убрать фон в PhotoRoom</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => setPhotoRoomOpen((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border border-[#9679DD]/40 bg-[#F8F5FD] text-[#6E52B8] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Как убрать белый фон</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${photoRoomOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {photoRoomOpen && (
                <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 list-decimal pl-5 text-xs text-[#263D45] bg-[#F8F5FD] border border-[#9679DD]/35 p-3 rounded-xl">
                  <li>Скачай сгенерированного героя (3:4, на ровном белом фоне).</li>
                  <li>Открой PhotoRoom и загрузи картинку.</li>
                  <li>Дождись клетчатой прозрачности и проверь, что не исчезли глаза/обувь.</li>
                  <li>Нажми Download (PNG) и загрузи файл ниже — или очисти прямо в студии.</li>
                </ol>
              )}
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
                                poses: { ...char.poses },
                              },
                            },
                            STAGE_REWARDS.m1HeroChecked,
                            'Выбран готовый спрайт героя',
                            char.name,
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
                          <img src={src} alt={char.name} className="h-full w-auto object-contain" />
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
                  {project.runnerGame.character.poses.idle.startsWith('blob:') ? (
                    <AssetBlobImage
                      projectId={project.projectId}
                      assetId={project.runnerGame.character.poses.idle.slice(5)}
                      alt="Предпросмотр героя"
                      className="max-h-14 w-auto object-contain"
                    />
                  ) : (
                    <img
                      src={
                        rasterUrls[project.runnerGame.character.poses.idle] ||
                        resolvePresetAssetDataUrl(project.runnerGame.character.poses.idle)
                      }
                      alt="Предпросмотр героя"
                      className="max-h-14 w-auto object-contain"
                    />
                  )}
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

        {/* ================= STAGE 4: COHESIVE START SCREEN ARTWORK (NEW MANDATORY) ================= */}
        {stage === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Создай общую сцену с героем
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Теперь отдельный портрет нужно превратить в настоящую сцену. Покажи, что делает герой в своём мире: с чем взаимодействует, куда смотрит и что происходит вокруг.
              </p>
            </div>

            {pipeline.backgroundReady && pipeline.heroReady && !isArtworkReady && (
              <div className="p-3 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] text-xs text-[#6E500B]">
                <strong>Важный шаг:</strong> фон мира и отдельный спрайт героя готовы для самой игры. Чтобы стартовый экран выглядел как настоящая обложка, создай отдельную цельную 16:9-иллюстрацию, где герой уже вписан в свет, тени и окружение мира (поверх неё мы не будем клеить отдельный PNG).
              </div>
            )}

            {/* Scene Designer Controls (action, pose, gaze, emotion, interaction, customDescription) */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Собери сюжет заставки для твоего героя и мира «{brief.world || 'Приключение'}»
                </div>
                <span className="text-[11px] font-bold text-[#168E86] bg-[#EAF8F6] px-2.5 py-0.5 rounded-lg">
                  Композиция: {selectedLayoutMeta.title}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-[#263D45] mb-1">Действие героя</label>
                  <select
                    value={sceneConfig.action}
                    onChange={(e) => patchSceneConfig({ action: e.target.value })}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
                  >
                    {sceneConfig.action && !creatureSceneOptions.actions.includes(sceneConfig.action) && (
                      <option value={sceneConfig.action}>{sceneConfig.action}</option>
                    )}
                    {creatureSceneOptions.actions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#263D45] mb-1">Поза тела</label>
                  <select
                    value={sceneConfig.pose}
                    onChange={(e) => patchSceneConfig({ pose: e.target.value })}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
                  >
                    {sceneConfig.pose && !creatureSceneOptions.poses.includes(sceneConfig.pose) && (
                      <option value={sceneConfig.pose}>{sceneConfig.pose}</option>
                    )}
                    {creatureSceneOptions.poses.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#263D45] mb-1">Куда смотрит</label>
                  <select
                    value={sceneConfig.gaze}
                    onChange={(e) => patchSceneConfig({ gaze: e.target.value })}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
                  >
                    {sceneConfig.gaze && !creatureSceneOptions.gazes.includes(sceneConfig.gaze) && (
                      <option value={sceneConfig.gaze}>{sceneConfig.gaze}</option>
                    )}
                    {creatureSceneOptions.gazes.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#263D45] mb-1">Эмоция и настрой</label>
                  <select
                    value={sceneConfig.emotion}
                    onChange={(e) => patchSceneConfig({ emotion: e.target.value })}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
                  >
                    {sceneConfig.emotion && !creatureSceneOptions.emotions.includes(sceneConfig.emotion) && (
                      <option value={sceneConfig.emotion}>{sceneConfig.emotion}</option>
                    )}
                    {creatureSceneOptions.emotions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block font-bold text-[#263D45] mb-1">С чем взаимодействует в сцене и свет</label>
                  <select
                    value={sceneConfig.interaction}
                    onChange={(e) => patchSceneConfig({ interaction: e.target.value })}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
                  >
                    {sceneConfig.interaction && !creatureSceneOptions.interactions.includes(sceneConfig.interaction) && (
                      <option value={sceneConfig.interaction}>{sceneConfig.interaction}</option>
                    )}
                    {creatureSceneOptions.interactions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">
                  Что происходит на картинке? (добавляется прямо в промпт)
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

            {/* Artwork Prompt + Reference Workflow */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Промпт цельной заставки (16:9 в настройках генератора, без текста на картинке):
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(artworkPromptText).catch(() => {});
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
              <p className="text-xs text-[#263D45] bg-[#F4F8F7] p-3 rounded-xl border border-[#DFE9E7] leading-relaxed select-all">
                {artworkPromptText}
              </p>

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
                    {usesStudioHeroPreset
                      ? 'Для встроенного героя студии можно выбрать готовую цельную заставку ниже или сгенерировать сцену в сервисе с референсом.'
                      : 'Чтобы не потерять внешность твоего собственного героя, лучше использовать генератор с загрузкой референса (например, Google Flow или Qwen Chat).'}
                  </p>
                </div>
              </div>
            </div>

            {render16by9CropModalBox('artwork')}

            {/* Upload 16:9 Cohesive Artwork OR Studio Built-in Splash (honest preset option) */}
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
                    Готовая цельная сцена студии (для быстрого старта / теста):
                  </div>
                  <p className="text-[11px] text-[#667D82] mt-0.5">
                    Единая 16:9-иллюстрация с героем внутри окружения (работает офлайн).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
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
                  className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all flex items-center gap-3 p-2 ${
                    sc.startScreenArtworkRef === STUDIO_SPLASH_ARTWORK_PRESET.ref
                      ? 'border-[#20B5A7] bg-[#EAF8F6] ring-2 ring-[#20B5A7]/30'
                      : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                  }`}
                >
                  <img
                    src={
                      rasterUrls[STUDIO_SPLASH_ARTWORK_PRESET.ref] ||
                      resolvePresetAssetDataUrl(STUDIO_SPLASH_ARTWORK_PRESET.ref)
                    }
                    alt={STUDIO_SPLASH_ARTWORK_PRESET.title}
                    className="w-28 aspect-video rounded-lg object-cover shrink-0"
                  />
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
                  ) : (
                    <img
                      src={
                        rasterUrls[sc.startScreenArtworkRef] ||
                        resolvePresetAssetDataUrl(sc.startScreenArtworkRef)
                      }
                      alt="Цельная стартовая заставка"
                      className="w-full h-full object-cover"
                    />
                  )}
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
                <span>Дальше: Название и кнопка</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STAGE 5: COMBINED TITLE + BUTTON EDITOR ================= */}
        {stage === 5 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Добавь название и кнопку
              </h2>
              <p className="text-xs sm:text-sm text-[#4C656C] mt-1">
                Иллюстрация уже готова. Теперь добавь поверх неё название игры и заметную кнопку, по которой игрок начнёт приключение.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Controls: Title + Button together */}
              <div className="lg:col-span-6 space-y-4">
                {/* Title Section */}
                <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-[#168E86]">
                    1. Название и подзаголовок
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                      <label className="block text-xs font-bold text-[#263D45] mb-1">
                        Подзаголовок
                      </label>
                      <input
                        type="text"
                        value={sc.subtitle}
                        onChange={(e) =>
                          patchStartScreen(
                            { subtitle: e.target.value },
                            { titleEdited: sc.title.trim().length >= 2, mishaBuildDone: false },
                          )
                        }
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-xs text-[#263D45]"
                      />
                    </div>
                  </div>

                  {/* 5 Cyrillic fonts */}
                  <div>
                    <div className="text-xs font-bold text-[#263D45] mb-1.5">
                      Шрифт (кириллица):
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
                                { titleEdited: true, mishaBuildDone: false },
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

                  {/* Align + Effect */}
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
                                  { titleEdited: true, mishaBuildDone: false },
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
                      <div className="text-xs font-bold text-[#263D45] mb-1">
                        Размер ({Math.round((sc.titleScale || 1) * 100)}%)
                      </div>
                      <input
                        type="range"
                        min={0.75}
                        max={1.3}
                        step={0.05}
                        value={sc.titleScale || 1}
                        onChange={(e) =>
                          patchStartScreen(
                            { titleScale: Number(e.target.value) },
                            { titleEdited: true, mishaBuildDone: false },
                          )
                        }
                        className="w-full accent-[#20B5A7] mt-2"
                      />
                    </div>
                  </div>

                  {/* Effects */}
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
                              { titleEdited: true, mishaBuildDone: false },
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

                  {/* Colors */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#263D45]">Цвет:</span>
                    {TITLE_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => {
                          soundFx.playClick();
                          patchStartScreen({ titleColor: c.hex }, { titleEdited: true, mishaBuildDone: false });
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
                          patchStartScreen({ titleColor: e.target.value }, { titleEdited: true, mishaBuildDone: false })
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
                          patchStartScreen({ titleEffect: 'outline' }, { titleEdited: isTitleValid, mishaBuildDone: false })
                        }
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] font-bold cursor-pointer"
                      >
                        Включить обводку
                      </button>
                    </div>
                  )}
                </div>

                {/* Button Section */}
                <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-[#9679DD]">
                    2. Кнопка старта
                  </div>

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
                              patchStartScreen({ buttonSkin: bs.id }, { buttonEdited: true, mishaBuildDone: false });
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

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#263D45]">Цвет:</span>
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
                              { buttonEdited: true, mishaBuildDone: false },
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
                              { buttonEdited: true, mishaBuildDone: false },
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
                          onClick={() =>
                            patchStartScreen({ buttonTextColor: tc }, { buttonEdited: true, mishaBuildDone: false })
                          }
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

                  <div className="grid grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-xs font-bold text-[#263D45] mb-1">
                        Размер ({Math.round(sc.buttonScale * 100)}%)
                      </label>
                      <input
                        type="range"
                        min={0.85}
                        max={1.25}
                        step={0.05}
                        value={sc.buttonScale}
                        onChange={(e) =>
                          patchStartScreen({ buttonScale: Number(e.target.value) }, { buttonEdited: true, mishaBuildDone: false })
                        }
                        className="w-full accent-[#20B5A7]"
                      />
                    </div>
                    <label className="min-h-[38px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center gap-2 text-xs font-bold text-[#263D45] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(sc.buttonOutline)}
                        onChange={(e) =>
                          patchStartScreen({ buttonOutline: e.target.checked }, { buttonEdited: true, mishaBuildDone: false })
                        }
                        className="w-4 h-4 accent-[#20B5A7]"
                      />
                      <span>Светлая обводка</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Right Live Preview (Single Shared Renderer 960x540) */}
              <div className="lg:col-span-6 lg:sticky lg:top-20 rounded-2xl border border-[#DFE9E7] bg-white p-3.5 space-y-2 shadow-sm">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#263D45]">
                    Живой предпросмотр стартового экрана (16:9)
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
                  Длинное название автоматически переносится и подстраивается по размеру в безопасной зоне.
                </p>
              </div>
            </div>

            {(titleValidationErr || buttonValidationErr) && (
              <div className="p-2.5 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325]">
                {titleValidationErr || buttonValidationErr}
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
                disabled={!isTitleValid || !isButtonValid}
                onClick={() => {
                  if (!isTitleValid) {
                    soundFx.playError();
                    setTitleValidationErr('Введи название игры (минимум 2 буквы).');
                    return;
                  }
                  if (!isButtonValid) {
                    soundFx.playError();
                    setButtonValidationErr('Надпись на кнопке не может быть пустой.');
                    return;
                  }
                  soundFx.playClick();
                  patchPipeline({ titleEdited: true, buttonEdited: true });
                  goToStage(6);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>Дальше: Проверка и запуск</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STAGE 6: VERIFY & LAUNCH ================= */}
        {stage === 6 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Проверь стартовый экран и запусти игру
                </h2>
                <p className="text-xs sm:text-sm text-[#4C656C] mt-0.5">
                  Посмотри, как заставка выглядит в настоящем размере. Затем запусти игру и проверь, что всё работает так, как задумано.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goToStage(5)}
                className="min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Подправить текст и кнопку</span>
              </button>
            </div>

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
            />

            {/* Two modes clearly separated: Static Start Screen -> Explicit Launch -> Playable Game */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#263D45]">
                  {pipeline.mishaBuildDone && playStageRevealed
                    ? 'Режим игры (16:9) — нажми кнопку на заставке для старта'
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

              {stage6Unlocked && pipeline.mishaBuildDone && playStageRevealed ? (
                <PlayPreviewStage
                  project={project}
                  activeLevelIndex={0}
                  previewTarget="menu"
                  allowDebugToggles={false}
                  defaultShowSafeZones={false}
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
                  { key: 'textAndButton' as const, label: 'Название и кнопка читаются и совпадают с редактором' },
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
