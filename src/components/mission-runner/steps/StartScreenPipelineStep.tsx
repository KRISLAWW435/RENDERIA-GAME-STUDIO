import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Crop,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Lock,
  Play,
  Sparkles,
  Type,
  Upload,
  User,
} from 'lucide-react';
import {
  NEUTRAL_HERO_PRESETS,
  STUDIO_RASTER_BACKGROUNDS,
  THEME_PACKS,
  preloadStarterRasterAssets,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { STAGE_REWARDS } from '../../../data/rewardsConfig';
import { saveAssetBlob } from '../../../storage/indexeddb';
import {
  appendBuildEvent,
  awardCoinsIdempotent,
  createDefaultStartScreenPipeline,
} from '../../../storage/projectFactory';
import type {
  ButtonSkin,
  HeroAppearanceConfig,
  LayoutPresetId,
  Project,
  StartScreenPipelineState,
  TechnicalImageCheckResult,
  TitleEffectId,
  TitleFontId,
} from '../../../types/project';
import {
  appearanceToLegacyHeroDesign,
  buildCleanRussianHeroPrompt,
  isHumanoidCreatureType,
  resolveHeroAppearance,
  summarizeHeroAppearance,
} from '../../../utils/heroPromptBuilder';
import { runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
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
  bgPromptNote: string;
}> = [
  {
    id: 'hero-right',
    title: 'Герой справа',
    hint: 'Заголовок и кнопка слева',
    promptSpaceTip: 'Такой фон нужно генерировать со свободным спокойным пространством слева и ровной площадкой справа.',
    bgPromptNote:
      'главный герой будет находиться справа, поэтому оставь справа свободную ровную площадку на земле, а слева — спокойное не перегруженное деталями пространство для крупного названия игры и заметной кнопки',
  },
  {
    id: 'hero-left',
    title: 'Герой слева',
    hint: 'Заголовок и кнопка справа',
    promptSpaceTip: 'Такой фон нужно генерировать со свободным пространством справа под заголовок и кнопку.',
    bgPromptNote:
      'главный герой будет находиться слева, поэтому оставь слева свободную ровную площадку на земле, а справа — спокойное пространство без мелких деталей для названия игры и кнопки старта',
  },
  {
    id: 'hero-center',
    title: 'Герой в центре',
    hint: 'Заголовок сверху, кнопка внизу',
    promptSpaceTip: 'Такой фон нужно генерировать с чистым небом сверху и открытой площадкой по центру внизу.',
    bgPromptNote:
      'главный герой будет находиться в центре экрана, поэтому оставь сверху чистое светлое небо для заголовка и сбалансированную ровную площадку внизу по центру для героя и кнопки',
  },
  {
    id: 'hero-bottom',
    title: 'Герой внизу',
    hint: 'Крупный заголовок вверху, кнопка справа внизу',
    promptSpaceTip: 'Такой фон нужно генерировать с широкой верхней третью под заголовок и чистым нижним краем.',
    bgPromptNote:
      'главный герой будет стоять внизу по центру, поэтому оставь широкое чистое небо в верхней трети кадра под крупный заголовок и свободный передний план внизу',
  },
];

const PIPELINE_STAGES = [
  { id: 1, label: '1. Композиция', icon: Layers },
  { id: 2, label: '2. Фон', icon: ImageIcon },
  { id: 3, label: '3. Герой', icon: User },
  { id: 4, label: '4. Заголовок', icon: Type },
  { id: 5, label: '5. Кнопка', icon: Sparkles },
  { id: 6, label: '6. Превью', icon: Play },
] as const;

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
        (b) => (b ? resolve(b) : reject(new Error('Не удалось кадрировать фон'))),
        'image/png',
      );
    });
    const baseName = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}_16x9.png`, { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

function SceneCompositionCard({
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
        alt="Фон макета композиции"
        className="w-full h-full object-cover opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#102127]/65 via-transparent to-[#102127]/25" />

      {/* Title Zone */}
      <div
        className={`absolute flex flex-col gap-1 ${
          id === 'hero-right'
            ? 'left-[7%] top-[18%] items-start w-[45%]'
            : id === 'hero-left'
              ? 'right-[7%] top-[18%] items-end w-[45%]'
              : 'left-1/2 -translate-x-1/2 top-[10%] items-center w-[74%]'
        }`}
      >
        <div className="h-4 w-full rounded-md bg-[#263D45]/92 border border-white/40 flex items-center justify-center px-1.5 shadow-xs">
          <span className="text-[7px] font-extrabold text-white tracking-wide truncate">
            НАЗВАНИЕ ИГРЫ
          </span>
        </div>
        <div className="h-1.5 w-[66%] rounded bg-white/70" />
      </div>

      {/* CTA Button Zone */}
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
        <div className="px-2.5 py-1 rounded-full bg-[#F3C54A] border border-white/80 text-[7px] font-extrabold text-[#263D45] shadow-sm">
          ИГРАТЬ
        </div>
      </div>

      {/* Hero Zone */}
      <div
        className={`absolute flex flex-col items-center ${
          id === 'hero-right'
            ? 'right-[11%] bottom-[11%]'
            : id === 'hero-left'
              ? 'left-[11%] bottom-[11%]'
              : id === 'hero-center'
                ? 'left-1/2 -translate-x-1/2 bottom-[28%]'
                : 'left-1/2 -translate-x-1/2 bottom-[8%]'
        }`}
      >
        <div className="w-5 h-5 rounded-full bg-[#20B5A7] border-2 border-white shadow-sm" />
        <div className="w-7 h-7 rounded-t-xl rounded-b-lg bg-[#168E86] border-2 border-white -mt-0.5 shadow-sm" />
      </div>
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
    if (!pipeline.titleEdited) return 4;
    if (!pipeline.buttonEdited) return 5;
    return 6;
  });

  const [rasterUrls, setRasterUrls] = useState<Record<string, string>>({});
  const [stageNavNotice, setStageNavNotice] = useState<string>('');
  const [quizAnswer1, setQuizAnswer1] = useState<'title_btn' | 'decor' | null>(
    pipeline.compositionQuizPassed ? 'title_btn' : null,
  );
  const [quizAnswer2, setQuizAnswer2] = useState<'zones' | 'ai_text' | null>(
    pipeline.compositionQuizPassed ? 'zones' : null,
  );

  const [bgCopied, setBgCopied] = useState(false);
  const [heroCopied, setHeroCopied] = useState(false);
  const [checkingBg, setCheckingBg] = useState(false);
  const [checkingHero, setCheckingHero] = useState(false);
  const [rewardFlash, setRewardFlash] = useState<string | null>(null);
  const [promptHelpOpen, setPromptHelpOpen] = useState(true);

  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [pendingCropUrl, setPendingCropUrl] = useState<string>('');
  const [pendingCropMeta, setPendingCropMeta] = useState<TechnicalImageCheckResult | null>(null);
  const [cropFocusY, setCropFocusY] = useState<'top' | 'center' | 'bottom'>('center');

  const [playStageRevealed, setPlayStageRevealed] = useState<boolean>(
    Boolean(pipeline.previewTested),
  );
  const [codeLabOpen, setCodeLabOpen] = useState(false);

  const heroAppearance = resolveHeroAppearance(brief, pipeline.heroDesign);
  const worldSpriteKey =
    THEME_PACKS.find((t) => t.id === project.runnerGame.themeId)?.worldSpriteKey || 'world-forest';

  useEffect(() => {
    let active = true;
    preloadStarterRasterAssets()
      .then(async () => {
        if (!active) return;
        const pairs = await Promise.all([
          ...STUDIO_RASTER_BACKGROUNDS.map(async (b) => [b.ref, await resolvePresetAssetDataUrlAsync(b.ref)] as const),
          ...NEUTRAL_HERO_PRESETS.filter((h) => h.spriteKey).map(
            async (h) => [h.poses.idle, await resolvePresetAssetDataUrlAsync(h.poses.idle)] as const,
          ),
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

  const patchPipeline = (
    patch: Partial<StartScreenPipelineState>,
    runnerPatch?: Partial<Project['runnerGame']>,
    rewardConfig?: { id: string; amount: number; reason: string },
    logLabel?: string,
    logDetail?: string,
  ) => {
    let awardedNow = false;
    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      let nextCoins = prev.coins;
      if (rewardConfig) {
        const prevBalance = prev.coins.balance;
        nextCoins = awardCoinsIdempotent(
          prev.coins,
          rewardConfig.amount,
          rewardConfig.reason,
          rewardConfig.id,
          'mission-01',
          'm1-s6-start-screen',
        );
        if (nextCoins.balance > prevBalance) {
          awardedNow = true;
        }
      }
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

    if (awardedNow && rewardConfig) {
      soundFx.playReward();
      setRewardFlash(`+${rewardConfig.amount} ReCoins · ${rewardConfig.reason}`);
      setTimeout(() => setRewardFlash(null), 3500);
    }
  };

  const goToStage = (nextStage: 1 | 2 | 3 | 4 | 5 | 6) => {
    setStageNavNotice('');
    setStageState(nextStage);
    patchPipeline({ activeStage: nextStage });
    stageTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const patchStartScreen = (
    patch: Partial<Project['runnerGame']['startScreen']>,
    pipelinePatch?: Partial<StartScreenPipelineState>,
  ) => {
    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      return {
        ...prev,
        startScreenPipeline: pipelinePatch
          ? { ...currentP, ...pipelinePatch }
          : currentP,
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

  const updateHeroAppearanceSync = (nextAppearance: HeroAppearanceConfig) => {
    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const summary = summarizeHeroAppearance(prev.gameBrief.hero, nextAppearance);
      const nextHero = prev.gameBrief.hero.trim().length >= 2 ? prev.gameBrief.hero : summary;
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
        },
      };
    });
  };

  const selectedLayoutMeta =
    LAYOUT_CARDS.find((c) => c.id === sc.layoutPreset) || LAYOUT_CARDS[0];

  // Background prompt WITHOUT any '16:9' inside prompt text (aspect ratio is selected in generator settings)
  const bgPromptText = `Создай красочную игровую локацию для стартового экрана 2D-раннера. Мир: ${brief.world || 'Волшебный лес'}. Стиль: ${brief.visualStyle || 'аккуратная стилизованная 3D-графика'}. Настроение и атмосфера: ${brief.moodPalette || 'светлое, приключенческое и дружелюбное'}. Композиция: ${selectedLayoutMeta.bgPromptNote}. Не добавляй людей, животных, персонажей, надписи, буквы, логотипы, кнопки или элементы интерфейса.`;

  // Hero prompt: ONLY selected fields, NO gender for non-humanoids, NO PhotoRoom or 3:4 inside prompt text
  const heroPromptText = buildCleanRussianHeroPrompt(brief, heroAppearance);

  const isStageUnlocked = (id: number): boolean => {
    if (id === 1) return true;
    if (id === 2) return pipeline.compositionChosen && Boolean(pipeline.compositionQuizPassed);
    if (id === 3) return isStageUnlocked(2) && pipeline.backgroundReady;
    if (id === 4) return isStageUnlocked(3) && pipeline.heroReady;
    if (id === 5) return isStageUnlocked(4) && pipeline.titleEdited;
    if (id === 6) return isStageUnlocked(5) && pipeline.buttonEdited;
    return false;
  };

  const getLockReason = (id: number): string => {
    if (id === 2) return 'Сначала на этапе 1 выбери макет композиции и ответь на короткий вопрос.';
    if (id === 3) return 'Сначала на этапе 2 загрузи фон или выбери готовый фон студии.';
    if (id === 4) return 'Сначала на этапе 3 загрузи прозрачного героя или выбери заготовку.';
    if (id === 5) return 'Сначала на этапе 4 настрой заголовок игры и перейди дальше.';
    if (id === 6) return 'Сначала на этапе 5 настрой кнопку «Начать игру».';
    return '';
  };

  const commitUploadedBg = async (file: File, check: TechnicalImageCheckResult) => {
    const assetId = `asset-bg-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);

    onUpdateProject((prev) => {
      const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const prevBalance = prev.coins.balance;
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
      if (nextCoins.balance > prevBalance) {
        soundFx.playReward();
        setRewardFlash(`+${STAGE_REWARDS.m1BackgroundChecked.amount} ReCoins · Фон прошёл тех. проверку!`);
        setTimeout(() => setRewardFlash(null), 3500);
      } else {
        soundFx.playSuccess();
      }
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
            label: 'Свой фон старта',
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
          startScreen: {
            ...prev.runnerGame.startScreen,
            backgroundRef: `blob:${assetId}`,
          },
        },
        coins: nextCoins,
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Загружен фон стартового экрана',
          `${file.name} (${check.width}×${check.height})`,
        ),
      };
    });
  };

  const handleUploadBg = async (file: File) => {
    setCheckingBg(true);
    try {
      const check = await runTechnicalImageCheck(file, 'background');
      const w = check.width || 0;
      const h = check.height || 1;
      const ratio = w / h;
      // If aspect ratio differs notably from 16:9 (~1.778), offer interactive crop/fit preview before applying
      if (check.passed && (ratio < 1.52 || ratio > 2.02)) {
        if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
        setPendingCropFile(file);
        setPendingCropUrl(URL.createObjectURL(file));
        setPendingCropMeta(check);
        setCropFocusY('center');
        return;
      }
      await commitUploadedBg(file, check);
    } finally {
      setCheckingBg(false);
    }
  };

  const handleConfirmCropBg = async () => {
    if (!pendingCropFile) return;
    setCheckingBg(true);
    try {
      const cropped = await cropFileTo16by9(pendingCropFile, cropFocusY);
      const croppedCheck = await runTechnicalImageCheck(cropped, 'background');
      await commitUploadedBg(cropped, croppedCheck);
      setPendingCropFile(null);
      if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
      setPendingCropUrl('');
      setPendingCropMeta(null);
    } finally {
      setCheckingBg(false);
    }
  };

  const handleUploadHero = async (file: File) => {
    setCheckingHero(true);
    try {
      const check = await runTechnicalImageCheck(file, 'character');
      const assetId = `asset-hero-${Date.now()}`;
      await saveAssetBlob(project.projectId, assetId, file, file.name);

      onUpdateProject((prev) => {
        const currentP = prev.startScreenPipeline || createDefaultStartScreenPipeline();
        const prevBalance = prev.coins.balance;
        const nextCoins = check.passed
          ? awardCoinsIdempotent(
              prev.coins,
              STAGE_REWARDS.m1HeroChecked.amount,
              STAGE_REWARDS.m1HeroChecked.reason,
              STAGE_REWARDS.m1HeroChecked.id,
              'mission-01',
              'm1-s6-start-screen',
            )
          : prev.coins;
        if (nextCoins.balance > prevBalance) {
          soundFx.playReward();
          setRewardFlash(`+${STAGE_REWARDS.m1HeroChecked.amount} ReCoins · Герой прошёл тех. проверку!`);
          setTimeout(() => setRewardFlash(null), 3500);
        } else {
          soundFx.playSuccess();
        }
        const blobRef = `blob:${assetId}`;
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
              poseSlot: 'idle',
              purpose: 'character',
              label: 'Свой герой старта',
              createdAt: new Date().toISOString(),
            },
            ...prev.assets,
          ],
          startScreenPipeline: {
            ...currentP,
            heroReady: check.passed,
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
                runA: check.passed ? blobRef : prev.runnerGame.character.poses.runA,
                runB: check.passed ? blobRef : prev.runnerGame.character.poses.runB,
              },
            },
          },
          coins: nextCoins,
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            'Загружен герой стартового экрана',
            `${file.name} (${check.width}×${check.height}, прозрачность: ${check.hasAlpha ? 'да' : 'нет'})`,
          ),
        };
      });
    } finally {
      setCheckingHero(false);
    }
  };

  // Automatic title contrast warning heuristic for bright/high-luminance title colors without outline/backing
  const titleLum = getRelativeLuminance(sc.titleColor || '#FFFFFF');
  const titleEffectResolved: TitleEffectId = sc.titleEffect || 'shadow-3d';
  const needsContrastHelp =
    titleEffectResolved === 'soft-shadow' &&
    !sc.titleBacking &&
    (titleLum > 0.72 || titleLum < 0.08);

  const stage6Unlocked = isStageUnlocked(6);

  return (
    <div ref={stageTopRef} className="space-y-5 scroll-mt-6">
      {rewardFlash && (
        <div className="p-3 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] text-xs font-extrabold text-[#5D4408] flex items-center gap-2 animate-pulse">
          <Sparkles className="w-4 h-4 text-[#D99B16]" />
          <span>{rewardFlash}</span>
        </div>
      )}

      {/* Sequential 6-Stage Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {PIPELINE_STAGES.map((st) => {
          const unlocked = isStageUnlocked(st.id);
          const active = stage === st.id;
          const completed =
            (st.id === 1 && pipeline.compositionChosen && Boolean(pipeline.compositionQuizPassed)) ||
            (st.id === 2 && pipeline.backgroundReady) ||
            (st.id === 3 && pipeline.heroReady) ||
            (st.id === 4 && pipeline.titleEdited) ||
            (st.id === 5 && pipeline.buttonEdited) ||
            (st.id === 6 && pipeline.previewTested);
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
              className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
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
              <span className="truncate">{st.label}</span>
            </button>
          );
        })}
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

      {/* Stage Workspace */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 sm:p-5 space-y-4">
        {/* STAGE 1: COMPOSITION AS A LESSON */}
        {stage === 1 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                  Сначала решим, где всё будет находиться
                </h3>
                <p className="text-xs sm:text-sm text-[#4C656C] mt-1 leading-relaxed max-w-2xl">
                  <strong>Композиция</strong> — это то, как мы располагаем элементы на экране. Она помогает игроку сразу увидеть главное: героя, название игры и кнопку старта. Если всё поставить в одно место, элементы будут мешать друг другу. Поэтому сначала мы выбираем, где будет герой, а где останется спокойное место для текста и кнопки.
                </p>
              </div>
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

            {/* Bad vs Good visual example (Real paired raster illustrations + UI overlays) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="p-3.5 rounded-2xl bg-[#FFF5F2] border border-[#F28C69]/60 space-y-2">
                <div className="text-xs font-extrabold text-[#B54325]">
                  Плохой пример: элементы налезают друг на друга
                </div>
                <div className="relative aspect-video rounded-xl border border-[#F28C69]/50 overflow-hidden bg-[#263D45]">
                  <SpriteImage
                    spriteKey="comp-example-bad"
                    alt="Пример неудачной композиции с визуальным шумом"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-2 pointer-events-none">
                    <span className="font-display font-extrabold text-sm sm:text-base text-white bg-[#263D45]/45 px-2 py-0.5 rounded shadow">
                      Название на герое!
                    </span>
                    <span className="mt-1 px-2.5 py-0.5 rounded bg-white/65 text-[10px] font-bold text-[#4C656C] border border-white/60">
                      кнопка теряется
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-[#8E351B] leading-snug">
                  Текст и кнопка перекрывают героя и теряются среди мелких деталей в центре экрана.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/60 space-y-2">
                <div className="text-xs font-extrabold text-[#168E86]">
                  Хороший пример: у каждого элемента своё место
                </div>
                <div className="relative aspect-video rounded-xl border border-[#20B5A7]/50 overflow-hidden bg-[#1D353C]">
                  <SpriteImage
                    spriteKey="comp-example-good"
                    alt="Пример удачной композиции со спокойной зоной слева"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute left-3.5 top-4 space-y-1 pointer-events-none">
                    <div className="px-2.5 py-1 rounded-lg bg-[#263D45]/90 text-white font-display font-extrabold text-xs shadow">
                      Тайный лес
                    </div>
                    <div className="text-[9px] font-extrabold text-[#168E86] bg-white/85 px-1.5 py-0.5 rounded inline-block">
                      Спокойная зона слева
                    </div>
                  </div>
                  <div className="absolute left-3.5 bottom-3.5 px-3 py-1 rounded-full bg-[#F3C54A] text-[#263D45] font-display font-extrabold text-[10px] shadow">
                    Начать игру
                  </div>
                  <div className="absolute right-3 bottom-2 px-2 py-0.5 rounded-lg bg-[#20B5A7]/90 text-white text-[9px] font-bold shadow">
                    Герой справа →
                  </div>
                </div>
                <p className="text-[11px] text-[#168E86] leading-snug">
                  Спокойная зона слева выделена под заголовок и кнопку, а герой заметно стоит справа.
                </p>
              </div>
            </div>

            {/* Short reinforcement questions (2 exact questions per Spec 08) */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="text-xs font-extrabold text-[#263D45]">
                Быстрая проверка: закрепим идею композиции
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
                        patchPipeline({ compositionQuizPassed: true });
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
                    <div className="text-[11px] text-[#168E86] font-bold">
                      Верно! Так игрок мгновенно увидит и героя, и название, и кнопку старта.
                    </div>
                  )}
                  {quizAnswer1 === 'decor' && (
                    <div className="text-[11px] text-[#B54325] font-semibold">
                      Если всё сложить в одну точку, текст и кнопка начнут мешать герою. Попробуй другой ответ!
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
                    <div className="text-[11px] text-[#168E86] font-bold">
                      Точно! Схема подскажет, где на фоне нужен воздух, а где площадка для героя.
                    </div>
                  )}
                  {quizAnswer2 === 'ai_text' && (
                    <div className="text-[11px] text-[#B54325] font-semibold">
                      Нет, кнопка должна быть заметной и свободной от перекрытий!
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 4 Large Scene Composition Cards */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#263D45]">
                Выбери одну из 4 схем для твоей игры:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                      className={`group p-3 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                        selected
                          ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25 scale-[1.01]'
                          : 'bg-white border-[#DFE9E7] hover:border-[#20B5A7] hover:shadow-sm'
                      }`}
                    >
                      <SceneCompositionCard
                        id={card.id}
                        active={selected}
                        worldSpriteKey={worldSpriteKey}
                      />
                      <div>
                        <div className="font-display font-extrabold text-xs text-[#263D45] flex items-center justify-between">
                          <span>{card.title}</span>
                          {selected && <CheckCircle2 className="w-4 h-4 text-[#20B5A7]" />}
                        </div>
                        <div className="text-[11px] text-[#667D82] mt-0.5">{card.hint}</div>
                        <div className="text-[10px] text-[#168E86] mt-1 leading-snug">
                          {card.promptSpaceTip}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {!pipeline.compositionQuizPassed || !pipeline.compositionChosen ? (
                <span className="text-xs text-[#667D82]">
                  Ответь на вопрос 1 выше и выбери схему композиции, чтобы открыть этап 2.
                </span>
              ) : (
                <span className="text-xs font-bold text-[#168E86]">
                  ✓ Композиция «{selectedLayoutMeta.title}» сохранена в проекте и мудборде
                </span>
              )}
              <button
                type="button"
                disabled={!pipeline.compositionChosen || !pipeline.compositionQuizPassed}
                onClick={() => {
                  soundFx.playClick();
                  goToStage(2);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>К этапу 2: Фон</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 2: BACKGROUND */}
        {stage === 2 && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                Этап 2. Подготовь и загрузи фон стартового экрана
              </h3>
              <p className="text-xs text-[#4C656C] mt-0.5">
                <strong>Композиция «{selectedLayoutMeta.title}»:</strong> {selectedLayoutMeta.promptSpaceTip} Наш русский промпт уже настроен под эту схему!
              </p>
            </div>

            {/* Prompt explanation */}
            <div className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#168E86]">
                  Что такое промпт? Это понятное задание для нейросети словами
                </span>
                <button
                  type="button"
                  onClick={() => setPromptHelpOpen((v) => !v)}
                  className="text-[11px] font-bold text-[#168E86] underline cursor-pointer"
                >
                  {promptHelpOpen ? 'Скрыть 5 частей' : 'Показать 5 частей'}
                </button>
              </div>
              {promptHelpOpen && (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5 text-[11px] text-[#263D45]">
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>1. Локация:</strong> мир из мудборда</div>
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>2. Стиль:</strong> 3D или 2D графика</div>
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>3. Зона героя:</strong> ровная площадка</div>
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>4. Зона текста:</strong> спокойный участок</div>
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>5. Запрет:</strong> без текста, героев и кнопок</div>
                </div>
              )}
            </div>

            {/* Prompt + Always Visible 8-Step Guide */}
            <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Готовый русский промпт (без формата внутри текста):
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(bgPromptText).catch(() => {});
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
              <p className="text-xs text-[#263D45] bg-[#F4F8F7] p-3 rounded-xl border border-[#DFE9E7] leading-relaxed select-all">
                {bgPromptText}
              </p>

              {/* External generator links */}
              <div className="flex flex-wrap gap-2 text-[11px]">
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

              {/* Numbered step-by-step generator guide */}
              <div className="p-3 rounded-xl bg-[#FFFDF4] border border-[#F3C54A]/60 text-xs text-[#263D45] space-y-1.5">
                <div className="font-extrabold text-[#6E500B]">
                  Как сгенерировать фон по шагам:
                </div>
                <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 list-decimal pl-5 leading-snug">
                  <li>Нажми <strong>«Скопировать промпт»</strong> выше.</li>
                  <li>Открой генератор (Google Flow, Qwen Chat или Dola Chat).</li>
                  <li>Найди поле, куда вводят текстовый запрос.</li>
                  <li>Вставь текст: нажми <strong>Ctrl + V</strong> или правую кнопку мыши → «Вставить».</li>
                  <li>В настройках генератора отдельно выбери формат <strong>16:9 (горизонтальный)</strong>.</li>
                  <li>Запусти генерацию и дождись вариантов.</li>
                  <li>Открой лучший фон, нажми значок стрелки скачивания и выбери <strong>1K или 2K</strong>, если сервис предлагает.</li>
                  <li>Вернись сюда и нажми «Загрузить свой фон».</li>
                </ol>
              </div>
            </div>

            {/* Interactive 16:9 crop preview if non-16:9 uploaded */}
            {pendingCropFile && pendingCropUrl && (
              <div className="p-4 rounded-2xl bg-[#FFF9E8] border-2 border-[#F3C54A] space-y-3">
                <div className="flex items-start gap-2">
                  <Crop className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-extrabold text-[#5D4408]">
                      Пропорции изображения ({pendingCropMeta?.width}×{pendingCropMeta?.height}) отличаются от 16:9 — выбери удобное кадрирование
                    </div>
                    <p className="text-[11px] text-[#6E500B]">
                      Выбери, какая часть картинки важнее (верх, середина или низ), и посмотри итог перед сохранением:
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
                        onClick={() => void handleConfirmCropBg()}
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
            )}

            {/* Upload or Real Raster Studio Presets */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <label className="lg:col-span-4 p-4 rounded-2xl border-2 border-dashed border-[#20B5A7] bg-white hover:bg-[#EAF8F6]/50 transition-colors cursor-pointer flex flex-col justify-center items-center text-center gap-1.5">
                <Upload className="w-6 h-6 text-[#20B5A7]" />
                <span className="text-xs font-extrabold text-[#263D45]">
                  {checkingBg ? 'Проверяем файл...' : 'Загрузить свой фон (PNG / JPG / WEBP)'}
                </span>
                <span className="text-[11px] text-[#667D82]">
                  Авто-проверка размеров и пропорций 16:9
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadBg(f);
                    e.target.value = '';
                  }}
                />
              </label>

              <div className="lg:col-span-8 p-3.5 rounded-2xl border border-[#DFE9E7] bg-white space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#263D45]">
                    Готовые иллюстрации студии (работают офлайн):
                  </span>
                  <span className="text-[11px] text-[#667D82]">
                    Без векторных заглушек
                  </span>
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
                          patchPipeline(
                            {
                              backgroundReady: true,
                              backgroundCheck: {
                                passed: true,
                                fileName: `${bg.title} (фон студии)`,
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
                              startScreen: { ...sc, backgroundRef: bg.ref },
                            },
                            STAGE_REWARDS.m1BackgroundChecked,
                            'Выбран фон стартового экрана',
                            bg.title,
                          );
                        }}
                        className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all ${
                          active
                            ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/30 bg-[#EAF8F6]'
                            : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                        }`}
                      >
                        <img
                          src={src}
                          alt={bg.title}
                          className="w-full aspect-video object-cover"
                        />
                        <div className="px-2 py-1.5">
                          <div className="text-[11px] font-bold text-[#263D45] truncate">
                            {bg.title}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {pipeline.backgroundCheck && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  pipeline.backgroundCheck.passed
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                    : 'bg-[#FFF3EF] border-[#F28C69] text-[#9A3412]'
                }`}
              >
                {pipeline.backgroundCheck.passed ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="font-bold">
                    Техническая проверка фона: {pipeline.backgroundCheck.width}×{pipeline.backgroundCheck.height} px
                    {pipeline.backgroundCheck.passed ? ' · Фон готов' : ' · Нужна доработка'}
                  </div>
                  {pipeline.backgroundCheck.warnings.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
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
                <span>К этапу 3: Герой</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: HERO CONSTRUCTOR & ALWAYS-VISIBLE PHOTOROOM GUIDE */}
        {stage === 3 && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                Этап 3. Придумай своего героя и убери белый фон
              </h3>
              <p className="text-xs text-[#667D82]">
                Сначала собери образ героя и сгенерируй его в формате <strong>3:4</strong>, затем очисти белый фон в PhotoRoom или выбери нейтральную заготовку студии.
              </p>
            </div>

            {/* Shared Full Hero Appearance Wizard + Live Summary Card */}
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

              {/* Persistent Live Card: Твой герой */}
              <div className="lg:col-span-4 p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 flex flex-col justify-between gap-2.5 text-xs">
                <div>
                  <div className="font-display font-extrabold text-sm text-[#168E86]">
                    Твой герой
                  </div>
                  <p className="text-[11px] text-[#4C656C] mt-0.5">
                    Выбранные тобой детали сразу собираются в чистый русский промпт ниже:
                  </p>
                </div>
                <ul className="space-y-1.5 text-[11px] text-[#263D45] bg-white rounded-xl p-3 border border-[#DFE9E7]">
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
                  {heroAppearance.ageFeel && (
                    <li><strong>Возраст:</strong> {heroAppearance.ageFeel}</li>
                  )}
                  {heroAppearance.roleTrait && (
                    <li>
                      <strong>Роль:</strong>{' '}
                      {heroAppearance.roleTrait === 'Свой вариант'
                        ? heroAppearance.customRole || '—'
                        : heroAppearance.roleTrait}
                    </li>
                  )}
                  {(heroAppearance.faceFeatures.length > 0 || heroAppearance.customFaceFeature) && (
                    <li>
                      <strong>Лицо:</strong>{' '}
                      {[...heroAppearance.faceFeatures, heroAppearance.customFaceFeature]
                        .filter(Boolean)
                        .join(', ')}
                    </li>
                  )}
                  {heroAppearance.hairOrHead && (
                    <li>
                      <strong>Голова:</strong>{' '}
                      {heroAppearance.hairOrHead === 'Свой вариант'
                        ? heroAppearance.customHairOrHead || '—'
                        : heroAppearance.hairOrHead}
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
                  {(heroAppearance.accessories.length > 0 || heroAppearance.customAccessories) && (
                    <li>
                      <strong>Аксессуары:</strong>{' '}
                      {[...heroAppearance.accessories, heroAppearance.customAccessories]
                        .filter(Boolean)
                        .join(', ')}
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
                  В настройках генератора отдельно выбери вертикальный формат <strong>3:4</strong>.
                </div>
              </div>
            </div>

            {/* Hero Prompt Copy Box (STRICTLY NO PhotoRoom inside prompt text) */}
            <div className="p-3.5 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Русский промпт героя (на белом фоне для генерации в формате 3:4):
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
            </div>

            {/* ALWAYS VISIBLE PhotoRoom Guide Card (no accordion) */}
            <div className="p-4 rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/45 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-display font-extrabold text-sm text-[#6E52B8]">
                  Теперь уберём фон — инструкция PhotoRoom (8 шагов)
                </div>
                <a
                  href="https://www.photoroom.com/tools/background-remover"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-xl bg-[#9679DD] hover:bg-[#7F62C9] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <span>Открыть PhotoRoom</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 list-decimal pl-5 text-xs text-[#263D45] leading-snug">
                <li>Нажми <strong>«Открыть PhotoRoom»</strong> — сайт откроется в новой вкладке.</li>
                <li>На PhotoRoom нажми <strong>Start from a photo</strong> («Начать с фотографии» / «Загрузить фото»).</li>
                <li>Выбери только что скачанную картинку своего героя.</li>
                <li>Подожди, пока PhotoRoom уберёт белый фон и появится клетчатая прозрачность.</li>
                <li>Проверь героя: не исчезли ли глаза, обувь, волосы, уши или антенна.</li>
                <li>Нажми <strong>Download («Скачать»)</strong> и сохрани PNG с прозрачным фоном.</li>
                <li>Вернись в RENDERIA и нажми <strong>«Загрузить героя»</strong> ниже.</li>
                <li>Убедись, что появился статус <strong>«Прозрачный фон найден (Alpha PNG)»</strong>.</li>
              </ol>
            </div>

            {/* Upload Hero PNG or Neutral Reserve Characters */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <label className="md:col-span-5 p-4 rounded-2xl border-2 border-dashed border-[#9679DD] bg-white hover:bg-[#F5F2FC]/40 transition-colors cursor-pointer flex flex-col justify-center items-center text-center gap-1.5">
                <Upload className="w-5 h-5 text-[#9679DD]" />
                <span className="text-xs font-extrabold text-[#263D45]">
                  {checkingHero ? 'Проверяем прозрачность...' : 'Загрузить героя (прозрачный PNG)'}
                </span>
                <span className="text-[11px] text-[#667D82]">
                  Авто-проверка: alpha-канал, обрезка краёв и размер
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

              <div className="md:col-span-7 p-3.5 rounded-2xl border border-[#DFE9E7] bg-white space-y-2">
                <div className="text-xs font-bold text-[#263D45]">
                  Готовый герой — можно использовать или создать своего:
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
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
                                width: 240,
                                height: 300,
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
                            'Выбран герой стартового экрана',
                            char.name,
                          );
                        }}
                        className={`p-1.5 rounded-xl border text-center cursor-pointer transition-all ${
                          active ? 'border-[#20B5A7] bg-[#EAF8F6] ring-2 ring-[#20B5A7]/25' : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                        }`}
                        title={char.tagline}
                      >
                        <img
                          src={src}
                          alt={char.name}
                          className="h-14 w-auto mx-auto object-contain"
                        />
                        <div className="text-[10px] font-bold text-[#263D45] truncate mt-1">
                          {char.name.split(' ')[0]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {pipeline.heroCheck && (
              <div
                className={`p-3 rounded-xl border text-xs flex flex-wrap items-center gap-3 ${
                  pipeline.heroCheck.passed
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                    : 'bg-[#FFF3EF] border-[#F28C69] text-[#9A3412]'
                }`}
              >
                {pipeline.heroReady && project.runnerGame.character.poses.idle && (
                  <div
                    className="w-16 h-16 rounded-xl border border-[#DFE9E7] flex items-center justify-center p-1 shrink-0"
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
                )}
                <div className="space-y-0.5 flex-1 min-w-[200px]">
                  <div className="font-bold flex items-center gap-1.5">
                    {pipeline.heroCheck.passed ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      Техническая проверка героя: {pipeline.heroCheck.width}×{pipeline.heroCheck.height} px ·{' '}
                      {pipeline.heroCheck.hasAlpha ? 'Прозрачный фон найден (Alpha PNG)' : 'фон непрозрачный'}
                    </span>
                  </div>
                  {pipeline.heroCheck.warnings.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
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
                <span>К этапу 4: Заголовок</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 4: TITLE TYPOGRAPHY LESSON & EDITOR */}
        {stage === 4 && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 space-y-1">
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                Этап 4. Сделай заголовок заметным и читаемым
              </h3>
              <p className="text-xs text-[#263D45] leading-relaxed">
                Название — первое, что игрок должен заметить на заставке. Шрифт, цвет и размер помогают передать настроение игры. Но красивый текст бесполезен, если его трудно прочитать на фоне!
              </p>
            </div>

            {/* Inputs */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">Заголовок игры</label>
                <input
                  type="text"
                  value={sc.title}
                  onChange={(e) =>
                    patchStartScreen({ title: e.target.value }, { titleEdited: true, mishaBuildDone: false })
                  }
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm font-bold text-[#263D45]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">Подзаголовок</label>
                <input
                  type="text"
                  value={sc.subtitle}
                  onChange={(e) =>
                    patchStartScreen({ subtitle: e.target.value }, { titleEdited: true, mishaBuildDone: false })
                  }
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm text-[#263D45]"
                />
              </div>
            </div>

            {/* 5 Cyrillic Fonts visual cards */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#263D45]">
                Выбери шрифт с поддержкой кириллицы (посмотри, как меняется настроение):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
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
                      className={`p-3 rounded-2xl border text-left cursor-pointer transition-all space-y-1 ${
                        selected
                          ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25'
                          : 'bg-white border-[#DFE9E7] hover:border-[#20B5A7]'
                      }`}
                    >
                      <div className={`${tf.className} text-base text-[#263D45] truncate`}>
                        {sc.title || 'Тайный путь'}
                      </div>
                      <div className="text-[10px] font-bold text-[#168E86]">{tf.name} · {tf.vibe}</div>
                      <div className="text-[10px] text-[#667D82]">{tf.className.split(' ')[0]} · АБВ Я 123!</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Effects + Colors + Local Backing + Sliders */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              <div className="lg:col-span-6 space-y-2">
                <div className="text-xs font-bold text-[#263D45]">Эффект читаемости (фон не затемняем!):</div>
                <div className="grid grid-cols-2 gap-2">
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
                        className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                          active
                            ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                            : 'bg-white border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        <div className="text-xs font-bold">{ef.label}</div>
                        <div className={`text-[10px] ${active ? 'text-[#E4F7F5]' : 'text-[#667D82]'}`}>{ef.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#263D45] mb-1.5">
                    Цвет заголовка (пресеты или свой оттенок):
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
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
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                          (sc.titleColor || '#FFFFFF').toUpperCase() === c.hex
                            ? 'border-[#20B5A7] scale-110 ring-2 ring-[#20B5A7]/30'
                            : 'border-[#CBD5E1]'
                        }`}
                      />
                    ))}
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-[11px] font-bold text-[#263D45] cursor-pointer">
                      <span>Свой цвет</span>
                      <input
                        type="color"
                        value={sc.titleColor || '#FFFFFF'}
                        onChange={(e) =>
                          patchStartScreen({ titleColor: e.target.value }, { titleEdited: true, mishaBuildDone: false })
                        }
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#263D45] mb-1">
                      Размер заголовка ({Math.round((sc.titleScale || 1) * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.75}
                      max={1.3}
                      step={0.05}
                      value={sc.titleScale || 1}
                      onChange={(e) =>
                        patchStartScreen({ titleScale: Number(e.target.value) }, { titleEdited: true, mishaBuildDone: false })
                      }
                      className="w-full accent-[#20B5A7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#263D45] mb-1">
                      Размер героя ({Math.round(sc.heroScale * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.75}
                      max={1.3}
                      step={0.05}
                      value={sc.heroScale}
                      onChange={(e) =>
                        patchStartScreen({ heroScale: Number(e.target.value) }, { titleEdited: true, mishaBuildDone: false })
                      }
                      className="w-full accent-[#20B5A7]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {needsContrastHelp && (
              <div className="p-3 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-xs text-[#6E500B] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Подсказка по читаемости: на светлом фоне тонкая тень может сливаться. Добавь обводку или локальную подложку под текст!
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => patchStartScreen({ titleEffect: 'outline' }, { titleEdited: true })}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] font-bold cursor-pointer"
                  >
                    Включить обводку
                  </button>
                  <button
                    type="button"
                    onClick={() => patchStartScreen({ titleBacking: true }, { titleEdited: true })}
                    className="px-2.5 py-1 rounded-lg bg-[#263D45] text-white font-bold cursor-pointer"
                  >
                    Добавить подложку
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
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
                onClick={() => {
                  soundFx.playClick();
                  patchPipeline({ titleEdited: true });
                  goToStage(5);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs"
              >
                <span>К этапу 5: Кнопка</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 5: BUTTON DESIGN LESSON & INDEPENDENT EDITOR */}
        {stage === 5 && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 space-y-1">
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                Этап 5. Сделай кнопку старта заметной
              </h3>
              <p className="text-xs text-[#263D45] leading-relaxed">
                Кнопка показывает игроку, что нужно сделать дальше. Если она слишком маленькая, бледная или похожа на декорацию, игрок её не заметит. Поэтому мы подбираем понятную форму, контрастный цвет и уверенный размер.
              </p>
            </div>

            {/* Bad vs Good button comparison */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#FFF5F2] border border-[#F28C69]/60 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-[#B54325]">Плохой пример</div>
                  <div className="text-[11px] text-[#8E351B]">Слишком мелкая и бледная — теряется</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-white/60 border border-[#CBD5E1] text-[10px] text-[#94A3B8]">
                  старт
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/60 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-[#168E86]">Хороший пример</div>
                  <div className="text-[11px] text-[#263D45]">Крупная, контрастная, хочется нажать</div>
                </div>
                <span className="px-4 py-1.5 rounded-full bg-[#F3C54A] text-[#263D45] font-display font-extrabold text-xs shadow-sm">
                  Начать игру
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">Надпись на кнопке</label>
                <input
                  type="text"
                  value={sc.buttonText}
                  onChange={(e) =>
                    patchStartScreen({ buttonText: e.target.value }, { buttonEdited: true, mishaBuildDone: false })
                  }
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm font-bold text-[#263D45]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">Форма кнопки (4 варианта)</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'rounded', label: 'Мягкая' },
                      { id: 'pill', label: 'Капсула' },
                      { id: 'chunky', label: '3D-аркада' },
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
                      className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                        sc.buttonSkin === bs.id
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      {bs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#263D45]">Цвет заливки кнопки:</span>
                <div className="flex flex-wrap items-center gap-2">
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
                            buttonTextColor: c.hex === '#263D45' || c.hex === '#9679DD' ? '#FFFFFF' : '#263D45',
                          },
                          { buttonEdited: true, mishaBuildDone: false },
                        );
                      }}
                      style={{ backgroundColor: c.hex }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        (sc.buttonColor || '#F3C54A').toUpperCase() === c.hex
                          ? 'border-[#20B5A7] scale-110'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                  ))}
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-[11px] font-bold text-[#263D45] cursor-pointer">
                    <span>Свой</span>
                    <input
                      type="color"
                      value={sc.buttonColor || '#F3C54A'}
                      onChange={(e) =>
                        patchStartScreen({ buttonColor: e.target.value }, { buttonEdited: true, mishaBuildDone: false })
                      }
                      className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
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
                      patchStartScreen({ buttonScale: Number(e.target.value) }, { buttonEdited: true, mishaBuildDone: false })
                    }
                    className="w-full accent-[#20B5A7]"
                  />
                </div>
                <label className="min-h-[40px] px-3 rounded-xl border border-[#DFE9E7] bg-white flex items-center gap-2 text-xs font-bold text-[#263D45] cursor-pointer">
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

            <div className="flex items-center justify-between">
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
                onClick={() => {
                  soundFx.playClick();
                  patchPipeline({ buttonEdited: true });
                  goToStage(6);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs"
              >
                <span>К этапу 6: Сборка и запуск</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 6: MARK HANDOFF -> MISHA BUILD -> MANUAL PLAY PREVIEW LAUNCH */}
        {stage === 6 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#263D45]">
                  Этап 6. Финальная сборка через Мишу и запуск игры
                </h3>
                <p className="text-xs text-[#4C656C] mt-0.5">
                  <strong>Марк:</strong> «Отличная работа! Визуальная часть готова. Я отправил твой проект нашему разработчику Мише. Сейчас он подключит твой дизайн к игровому движку. Давай посмотрим, что происходит внутри!»
                </p>
              </div>
              <button
                type="button"
                onClick={() => goToStage(5)}
                className="min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Подправить кнопку</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className={`px-3 py-2 rounded-xl border font-bold ${pipeline.compositionChosen ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]' : 'bg-white border-[#DFE9E7] text-[#667D82]'}`}>
                ✓ Композиция выбрана
              </div>
              <div className={`px-3 py-2 rounded-xl border font-bold ${pipeline.backgroundReady ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]' : 'bg-white border-[#DFE9E7] text-[#667D82]'}`}>
                ✓ Фон готов
              </div>
              <div className={`px-3 py-2 rounded-xl border font-bold ${pipeline.heroReady ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]' : 'bg-white border-[#DFE9E7] text-[#667D82]'}`}>
                ✓ Герой проверен (Alpha)
              </div>
              <div className={`px-3 py-2 rounded-xl border font-bold ${pipeline.previewTested ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]' : 'bg-[#FFF9E8] border-[#F3C54A] text-[#5D4408]'}`}>
                {pipeline.previewTested ? '✓ Игра запущена и проверена' : pipeline.mishaBuildDone ? 'Нажми «Запустить игру»' : 'Собери игру с Мишей'}
              </div>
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
                  `Подключены фон, герой, заголовок «${sc.title}» и кнопка «${sc.buttonText}».`,
                );
              }}
              onOpenCodeLab={() => setCodeLabOpen(true)}
              onLaunchPreview={() => setPlayStageRevealed(true)}
            />
          </div>
        )}
      </div>

      {/* Persistent 16:9 Stage: Strictly Static Preview on Stages 1–5 AND on Stage 6 until explicit launch after Misha build */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-4 space-y-2 shadow-sm">
        <div className="flex items-center justify-between text-xs">
          <span className="font-extrabold text-[#263D45]">
            {stage === 6 && stage6Unlocked && pipeline.mishaBuildDone && playStageRevealed
              ? 'Живой Play Preview стартового экрана (16:9)'
              : 'Макет стартового экрана (16:9)'}
          </span>
          <span className="text-[#667D82]">
            {stage < 6
              ? 'Этап оформления — игровой запуск откроется после сборки с Мишей'
              : pipeline.mishaBuildDone && playStageRevealed
                ? 'Нажми кнопку старта, чтобы протестировать игру'
                : 'Сначала нажми «Собрать игру с Мишей», затем «Запустить игру»'}
          </span>
        </div>

        {stage === 6 && stage6Unlocked && pipeline.mishaBuildDone && playStageRevealed ? (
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
            allowPlaceholderZeroLeakage={true}
            backgroundReady={pipeline.backgroundReady}
            heroReady={pipeline.heroReady}
            showSafeZones={true}
            disabledButtonHint={
              stage < 6
                ? 'Сначала закончим оформление заставки'
                : 'Заверши сборку с Мишей и нажми «Запустить игру»'
            }
          />
        )}
      </div>

      <CodeLabModal
        isOpen={codeLabOpen}
        project={project}
        onClose={() => setCodeLabOpen(false)}
      />
    </div>
  );
}
