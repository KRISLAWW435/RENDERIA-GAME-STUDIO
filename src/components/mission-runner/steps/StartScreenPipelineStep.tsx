import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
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
  BACKGROUND_PRESETS,
  CHARACTER_PRESETS,
  resolvePresetAssetDataUrl,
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
  LayoutPresetId,
  Project,
  StartScreenPipelineState,
  TitleStyle,
} from '../../../types/project';
import { runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage } from '../../common/SpriteImage';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { StartScreenStaticPreview } from '../../game-builder/StartScreenStaticPreview';

interface StartScreenPipelineStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenMoodboard?: () => void;
}

const LAYOUT_CARDS: Array<{
  id: LayoutPresetId;
  title: string;
  hint: string;
  bgPromptNote: string;
}> = [
  {
    id: 'hero-right',
    title: 'Герой справа',
    hint: 'Заголовок и кнопка слева',
    bgPromptNote:
      'оставь спокойное свободное небо или пространство слева для названия и кнопки старта, а справа — ровную площадку на земле для главного героя',
  },
  {
    id: 'hero-left',
    title: 'Герой слева',
    hint: 'Заголовок и кнопка справа',
    bgPromptNote:
      'оставь спокойное свободное небо или пространство справа для названия и кнопки старта, а слева — ровную площадку на земле для главного героя',
  },
  {
    id: 'hero-center',
    title: 'Герой в центре',
    hint: 'Заголовок сверху, кнопка внизу',
    bgPromptNote:
      'оставь чистое светлое небо вверху для крупного заголовка и открытую сбалансированную площадку по центру внизу для героя и кнопки',
  },
  {
    id: 'hero-bottom',
    title: 'Герой внизу',
    hint: 'Крупный заголовок вверху, кнопка справа внизу',
    bgPromptNote:
      'оставь широкое чистое небо в верхней трети кадра под крупный заголовок и ровный передний план внизу по центру для героя',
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

const TITLE_COLORS = ['#FFFFFF', '#F3C54A', '#7AE4D9', '#FFDDD2', '#263D45'];
const BUTTON_COLORS = ['#F3C54A', '#20B5A7', '#F28C69', '#9679DD', '#263D45'];

function LayoutWireframe({ id, active }: { id: LayoutPresetId; active: boolean }) {
  const stroke = active ? '#20B5A7' : '#94A3B8';
  const fillTitle = active ? '#263D45' : '#64748B';
  const fillHero = active ? '#20B5A7' : '#94A3B8';
  const fillBtn = '#F3C54A';

  return (
    <svg viewBox="0 0 160 90" className="w-full aspect-video rounded-xl bg-[#F4F8F7] border border-[#DFE9E7]">
      <rect x="8" y="8" width="144" height="74" rx="8" fill="#FFFFFF" stroke={stroke} strokeWidth="1.5" strokeDasharray="3 2" />
      {id === 'hero-right' && (
        <>
          <rect x="16" y="24" width="58" height="12" rx="4" fill={fillTitle} />
          <rect x="16" y="40" width="44" height="6" rx="3" fill="#CBD5E1" />
          <rect x="16" y="54" width="46" height="16" rx="8" fill={fillBtn} />
          <rect x="96" y="20" width="42" height="54" rx="10" fill={fillHero} opacity="0.85" />
          <circle cx="117" cy="34" r="10" fill="#FFFFFF" opacity="0.55" />
        </>
      )}
      {id === 'hero-left' && (
        <>
          <rect x="20" y="20" width="42" height="54" rx="10" fill={fillHero} opacity="0.85" />
          <circle cx="41" cy="34" r="10" fill="#FFFFFF" opacity="0.55" />
          <rect x="84" y="24" width="58" height="12" rx="4" fill={fillTitle} />
          <rect x="98" y="40" width="44" height="6" rx="3" fill="#CBD5E1" />
          <rect x="96" y="54" width="46" height="16" rx="8" fill={fillBtn} />
        </>
      )}
      {id === 'hero-center' && (
        <>
          <rect x="44" y="14" width="72" height="10" rx="4" fill={fillTitle} />
          <rect x="62" y="28" width="36" height="32" rx="9" fill={fillHero} opacity="0.85" />
          <rect x="55" y="64" width="50" height="14" rx="7" fill={fillBtn} />
        </>
      )}
      {id === 'hero-bottom' && (
        <>
          <rect x="34" y="14" width="92" height="12" rx="4" fill={fillTitle} />
          <rect x="52" y="30" width="56" height="5" rx="2.5" fill="#CBD5E1" />
          <rect x="61" y="40" width="38" height="38" rx="9" fill={fillHero} opacity="0.85" />
          <rect x="108" y="60" width="38" height="16" rx="8" fill={fillBtn} />
        </>
      )}
    </svg>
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

  const [stage, setStage] = useState<1 | 2 | 3 | 4 | 5 | 6>(() => {
    if (!pipeline.compositionChosen) return 1;
    if (!pipeline.backgroundReady) return 2;
    if (!pipeline.heroReady) return 3;
    if (!pipeline.titleEdited) return 4;
    if (!pipeline.buttonEdited) return 5;
    return 6;
  });

  const [bgCopied, setBgCopied] = useState(false);
  const [heroCopied, setHeroCopied] = useState(false);
  const [checkingBg, setCheckingBg] = useState(false);
  const [checkingHero, setCheckingHero] = useState(false);
  const [rewardFlash, setRewardFlash] = useState<string | null>(null);
  const [promptHelpOpen, setPromptHelpOpen] = useState(false);
  const [photoroomOpen, setPhotoroomOpen] = useState(false);

  const [heroKind, setHeroKind] = useState<'Человек' | 'Животное' | 'Робот' | 'Существо' | 'Свой вариант'>('Человек');
  const [heroKindCustom, setHeroKindCustom] = useState('');
  const [heroFeature, setHeroFeature] = useState<'Шлем' | 'Очки' | 'Крылья' | 'Рюкзак' | 'Свой вариант'>('Рюкзак');
  const [heroFeatureCustom, setHeroFeatureCustom] = useState('');
  const [heroColorNote, setHeroColorNote] = useState('');

  const selectedLayoutMeta =
    LAYOUT_CARDS.find((c) => c.id === sc.layoutPreset) || LAYOUT_CARDS[0];

  const bgPromptText = `Создай яркий фон 16:9 для стартового экрана казуальной игры в стиле «${brief.visualStyle || 'Стилизованная 3D-графика'}». Игровой мир: ${brief.world || 'волшебный приключенческий мир'}. Настроение и цвета: ${brief.moodPalette || 'яркая приключенческая атмосфера'}. Композиция: ${selectedLayoutMeta.bgPromptNote}. Важно: БЕЗ персонажей, БЕЗ текста, БЕЗ логотипов и БЕЗ кнопок интерфейса.`;

  const resolvedHeroType =
    heroKind === 'Свой вариант'
      ? heroKindCustom.trim() || brief.hero || 'сказочный герой'
      : `${heroKind.toLowerCase()} (${brief.hero || 'дружелюбный исследователь'})`;
  const resolvedFeature =
    heroFeature === 'Свой вариант'
      ? heroFeatureCustom.trim()
      : heroFeature.toLowerCase();

  const heroPromptText = `Создай ОДНОГО главного героя игры в полный рост с головы до ног, развёрнут вправо, в казуальном стиле «${brief.visualStyle || 'Стилизованная 3D-графика'}»: ${resolvedHeroType}${resolvedFeature ? `, отличительная деталь — ${resolvedFeature}` : ''}${heroColorNote.trim() ? `, цвета и аксессуары — ${heroColorNote.trim()}` : ''}. Чёткий читаемый силуэт, руки и ботинки полностью помещаются в кадр (не обрезаны по краям), на чистом однотонном белом фоне для удаления фона в PhotoRoom. Без декораций, без других персонажей и без текста.`;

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

  const isStageUnlocked = (id: number): boolean => {
    if (id === 1) return true;
    if (id === 2) return pipeline.compositionChosen;
    if (id === 3) return pipeline.compositionChosen && pipeline.backgroundReady;
    if (id === 4) return pipeline.compositionChosen && pipeline.backgroundReady && pipeline.heroReady;
    if (id === 5) return isStageUnlocked(4) && pipeline.titleEdited;
    if (id === 6) return isStageUnlocked(5) && pipeline.buttonEdited;
    return false;
  };

  const handleUploadBg = async (file: File) => {
    setCheckingBg(true);
    try {
      const check = await runTechnicalImageCheck(file, 'background');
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
          },
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prev.runnerGame.character,
              poses: {
                ...prev.runnerGame.character.poses,
                idle: blobRef,
                // If character still uses default preset on run/jump, keep custom hero consistent until lesson 2 pose sheet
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

  const themeBackgrounds = BACKGROUND_PRESETS.filter(
    (b) => b.themeId === project.runnerGame.themeId,
  );

  return (
    <div className="space-y-5">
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
            (st.id === 1 && pipeline.compositionChosen) ||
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
              disabled={!unlocked}
              onClick={() => {
                soundFx.playClick();
                setStage(st.id);
              }}
              className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                active
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-sm cursor-pointer'
                  : completed
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#168E86] cursor-pointer'
                    : unlocked
                      ? 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7] cursor-pointer'
                      : 'bg-[#F4F8F7] border-[#E7EFEF] text-[#9AAEB2] opacity-75 cursor-not-allowed'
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

      {/* Stage Workspace */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 sm:p-5 space-y-4">
        {/* STAGE 1: COMPOSITION */}
        {stage === 1 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#263D45]">
                  Этап 1. Выбери шаблон композиции экрана
                </h3>
                <p className="text-xs text-[#667D82]">
                  Схема сразу задаёт безопасные зоны — твой промпт для фона автоматически подстроится под неё!
                </p>
              </div>
              {onOpenMoodboard && (
                <button
                  type="button"
                  onClick={onOpenMoodboard}
                  className="text-xs font-bold text-[#168E86] bg-white border border-[#DFE9E7] px-3 py-1.5 rounded-xl hover:border-[#20B5A7] cursor-pointer"
                >
                  Свериться с мудбордом
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {LAYOUT_CARDS.map((card) => {
                const selected = sc.layoutPreset === card.id && pipeline.compositionChosen;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patchStartScreen({ layoutPreset: card.id }, { compositionChosen: true });
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                      selected
                        ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25'
                        : 'bg-white border-[#DFE9E7] hover:border-[#20B5A7]'
                    }`}
                  >
                    <LayoutWireframe id={card.id} active={selected} />
                    <div>
                      <div className="font-display font-extrabold text-xs text-[#263D45] flex items-center justify-between">
                        <span>{card.title}</span>
                        {selected && <CheckCircle2 className="w-4 h-4 text-[#20B5A7]" />}
                      </div>
                      <div className="text-[11px] text-[#667D82] mt-0.5">{card.hint}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!pipeline.compositionChosen}
                onClick={() => {
                  soundFx.playClick();
                  setStage(2);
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
                Этап 2. Подготовь и проверь фон (16:9)
              </h3>
              <p className="text-xs text-[#667D82]">
                Скопируй промпт под выбранную композицию «{selectedLayoutMeta.title}», загрузи свой файл с проверкой размеров или выбери фон студии.
              </p>
            </div>

            {/* Kid-friendly prompt helper */}
            <div className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#168E86]">
                  Что такое промпт? Формула из 5 частей
                </span>
                <button
                  type="button"
                  onClick={() => setPromptHelpOpen((v) => !v)}
                  className="text-[11px] font-bold text-[#168E86] underline cursor-pointer"
                >
                  {promptHelpOpen ? 'Скрыть подсказку' : 'Показать формулу'}
                </button>
              </div>
              {promptHelpOpen && (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5 text-[11px] text-[#263D45]">
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>1. Что:</strong> фон 16:9</div>
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>2. Мир:</strong> локация и свет</div>
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>3. Стиль:</strong> 2.5D / 3D</div>
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>4. Зоны:</strong> место под текст</div>
                  <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]"><strong>5. Запрет:</strong> без текста и героев</div>
                </div>
              )}
            </div>

            {/* Prompt Box */}
            <div className="p-3.5 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Персональный русский промпт для фона:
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
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {bgCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{bgCopied ? 'Скопировано!' : 'Скопировать промпт'}</span>
                </button>
              </div>
              <p className="text-xs text-[#263D45] bg-[#F4F8F7] p-2.5 rounded-xl border border-[#DFE9E7] leading-relaxed select-all">
                {bgPromptText}
              </p>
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
            </div>

            {/* Upload or Studio Presets */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="p-4 rounded-2xl border-2 border-dashed border-[#20B5A7] bg-white hover:bg-[#EAF8F6]/50 transition-colors cursor-pointer flex flex-col justify-center items-center text-center gap-1.5">
                <Upload className="w-5 h-5 text-[#20B5A7]" />
                <span className="text-xs font-extrabold text-[#263D45]">
                  {checkingBg ? 'Проверяем файл...' : 'Загрузить свой фон (PNG / JPG / WEBP)'}
                </span>
                <span className="text-[11px] text-[#667D82]">
                  Авто-проверка: формат, размеры, пропорции 16:9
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

              <div className="p-3.5 rounded-2xl border border-[#DFE9E7] bg-white space-y-2">
                <div className="text-xs font-bold text-[#263D45]">
                  Или выбери готовый фон студии:
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {themeBackgrounds.map((bg) => {
                    const active = sc.backgroundRef === bg.ref && pipeline.backgroundReady;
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
                                fileName: `${bg.title} (готовый фон)`,
                                width: 960,
                                height: 540,
                                aspectOk: true,
                                warnings: [],
                                checkedAt: new Date().toISOString(),
                              },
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
                        className={`rounded-xl border overflow-hidden cursor-pointer ${
                          active ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/30' : 'border-[#DFE9E7]'
                        }`}
                      >
                        <img
                          src={resolvePresetAssetDataUrl(bg.ref)}
                          alt={bg.title}
                          className="w-full aspect-video object-cover"
                        />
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
                    {pipeline.backgroundCheck.passed ? ' · Готов к экрану старта' : ' · Нужна доработка'}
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
                onClick={() => setStage(1)}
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
                  setStage(3);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>К этапу 3: Герой</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: HERO */}
        {stage === 3 && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                Этап 3. Добавь героя на прозрачном фоне
              </h3>
              <p className="text-xs text-[#667D82]">
                Герой привязывается к твоей идее независимо от мира. Очисти фон в PhotoRoom или выбери готовый спрайт студии!
              </p>
            </div>

            {/* Hero Mini-Constructor + Russian Prompt */}
            <div className="p-3.5 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Мини-конструктор промпта героя (на русском)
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

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <div className="font-bold text-[#667D82] mb-1">Кто герой</div>
                  <div className="flex flex-wrap gap-1">
                    {(['Человек', 'Животное', 'Робот', 'Существо', 'Свой вариант'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setHeroKind(k)}
                        className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                          heroKind === k
                            ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                  {heroKind === 'Свой вариант' && (
                    <input
                      type="text"
                      value={heroKindCustom}
                      onChange={(e) => setHeroKindCustom(e.target.value)}
                      placeholder="Например: кот-космонавт"
                      className="mt-1.5 w-full px-2.5 py-1.5 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
                    />
                  )}
                </div>

                <div>
                  <div className="font-bold text-[#667D82] mb-1">Особенность</div>
                  <div className="flex flex-wrap gap-1">
                    {(['Шлем', 'Очки', 'Крылья', 'Рюкзак', 'Свой вариант'] as const).map((ft) => (
                      <button
                        key={ft}
                        type="button"
                        onClick={() => setHeroFeature(ft)}
                        className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                          heroFeature === ft
                            ? 'bg-[#9679DD] border-[#9679DD] text-white'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {ft}
                      </button>
                    ))}
                  </div>
                  {heroFeature === 'Свой вариант' && (
                    <input
                      type="text"
                      value={heroFeatureCustom}
                      onChange={(e) => setHeroFeatureCustom(e.target.value)}
                      placeholder="Например: светящийся плащ"
                      className="mt-1.5 w-full px-2.5 py-1.5 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-bold text-[#667D82] mb-1">
                    Цвет или аксессуар (свой текст)
                  </label>
                  <input
                    type="text"
                    value={heroColorNote}
                    onChange={(e) => setHeroColorNote(e.target.value)}
                    placeholder="Например: бирюзовая куртка и жёлтые кеды"
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
                  />
                </div>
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
                <a
                  href="https://www.photoroom.com/tools/background-remover"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#F5F2FC] border border-[#9679DD]/40 text-[#6E52B8] font-bold inline-flex items-center gap-1"
                >
                  <span>Удалить фон в PhotoRoom</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setPhotoroomOpen((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-[#FFFDF4] border border-[#F3C54A] text-[#6E5109] font-bold cursor-pointer"
                >
                  {photoroomOpen ? 'Скрыть 8 шагов PhotoRoom' : 'Как убрать фон (8 шагов)'}
                </button>
              </div>

              {photoroomOpen && (
                <div className="p-3 rounded-xl bg-[#F8F5FD] border border-[#9679DD]/35 text-xs text-[#263D45] space-y-1.5">
                  <div className="font-extrabold text-[#6E52B8]">
                    Пошаговая инструкция по очистке фона в PhotoRoom:
                  </div>
                  <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 list-decimal pl-5">
                    <li>Открой сайт PhotoRoom по фиолетовой кнопке выше.</li>
                    <li>Нажми «Start from a photo» (Загрузить фото).</li>
                    <li>Выбери картинку героя с белым фоном.</li>
                    <li>Подожди 2 секунды — фон станет прозрачным в клеточку.</li>
                    <li>Проверь, не исчезли ли ботинки, глаза или антенна героя.</li>
                    <li>Нажми «Download» (Скачать) в формате PNG без фона.</li>
                    <li>Вернись на этот экран и нажми «Загрузить героя».</li>
                    <li>Убедись, что ниже горит «Прозрачный фон (Alpha PNG)».</li>
                  </ol>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="p-4 rounded-2xl border-2 border-dashed border-[#9679DD] bg-white hover:bg-[#F5F2FC]/40 transition-colors cursor-pointer flex flex-col justify-center items-center text-center gap-1.5">
                <Upload className="w-5 h-5 text-[#9679DD]" />
                <span className="text-xs font-extrabold text-[#263D45]">
                  {checkingHero ? 'Проверяем прозрачность...' : 'Загрузить героя (прозрачный PNG)'}
                </span>
                <span className="text-[11px] text-[#667D82]">
                  Авто-проверка: alpha-канал и размеры спрайта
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

              <div className="p-3.5 rounded-2xl border border-[#DFE9E7] bg-white space-y-2">
                <div className="text-xs font-bold text-[#263D45]">
                  Или выбери готового героя студии:
                </div>
                <div className="grid grid-cols-4 gap-2 max-h-36 overflow-y-auto">
                  {CHARACTER_PRESETS.map((char) => {
                    const active = project.runnerGame.character.presetId === char.id && pipeline.heroReady;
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
                        className={`p-1.5 rounded-xl border text-center cursor-pointer ${
                          active ? 'border-[#20B5A7] bg-[#EAF8F6]' : 'border-[#DFE9E7] bg-[#F8FBFA]'
                        }`}
                        title={char.name}
                      >
                        <img
                          src={resolvePresetAssetDataUrl(char.poses.idle)}
                          alt={char.name}
                          className="h-12 w-auto mx-auto object-contain"
                        />
                        <div className="text-[10px] font-bold text-[#263D45] truncate mt-0.5">
                          {char.name.split(' ').slice(-1)[0]}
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
                        src={resolvePresetAssetDataUrl(project.runnerGame.character.poses.idle)}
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
                      {pipeline.heroCheck.hasAlpha ? 'прозрачный фон (Alpha PNG)' : 'фон непрозрачный'}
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
                onClick={() => setStage(2)}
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
                  setStage(4);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
              >
                <span>К этапу 4: Заголовок</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 4: TITLE EDITOR */}
        {stage === 4 && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                Этап 4. Оформи заголовок и подзаголовок
              </h3>
              <p className="text-xs text-[#667D82]">
                Подбери шрифт, цвет и масштаб текста, чтобы название чётко читалось на твоём фоне.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">Заголовок игры</label>
                <input
                  type="text"
                  value={sc.title}
                  onChange={(e) => patchStartScreen({ title: e.target.value }, { titleEdited: true })}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm font-bold text-[#263D45]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">Подзаголовок</label>
                <input
                  type="text"
                  value={sc.subtitle}
                  onChange={(e) => patchStartScreen({ subtitle: e.target.value }, { titleEdited: true })}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm text-[#263D45]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">Стиль шрифта</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'playful', label: 'Игровой' },
                      { id: 'bold', label: 'С обводкой' },
                      { id: 'clean', label: 'Чёткий' },
                    ] as Array<{ id: TitleStyle; label: string }>
                  ).map((ts) => (
                    <button
                      key={ts.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        patchStartScreen({ titleStyle: ts.id }, { titleEdited: true });
                      }}
                      className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer ${
                        (sc.titleStyle || 'playful') === ts.id
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      {ts.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#263D45] mb-1">Цвет текста</label>
                  <div className="flex items-center gap-2">
                    {TITLE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          patchStartScreen({ titleColor: c }, { titleEdited: true });
                        }}
                        style={{ backgroundColor: c }}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                          (sc.titleColor || '#FFFFFF') === c
                            ? 'border-[#20B5A7] scale-110'
                            : 'border-[#CBD5E1]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex-1 min-w-[140px]">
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
                      patchStartScreen({ heroScale: Number(e.target.value) }, { titleEdited: true })
                    }
                    className="w-full accent-[#20B5A7]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStage(3)}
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
                  setStage(5);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs"
              >
                <span>К этапу 5: Кнопка</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 5: BUTTON EDITOR */}
        {stage === 5 && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                Этап 5. Настрой кнопку «Начать игру»
              </h3>
              <p className="text-xs text-[#667D82]">
                Кнопка должна быть яркой и заметной, чтобы игрок сразу увидел, куда нажать.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">Текст кнопки</label>
                <input
                  type="text"
                  value={sc.buttonText}
                  onChange={(e) => patchStartScreen({ buttonText: e.target.value }, { buttonEdited: true })}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm font-bold text-[#263D45]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#263D45] mb-1">Форма кнопки</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'rounded', label: 'Мягкая' },
                      { id: 'pill', label: 'Капсула' },
                      { id: 'chunky', label: '3D-аркада' },
                    ] as Array<{ id: ButtonSkin; label: string }>
                  ).map((bs) => (
                    <button
                      key={bs.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        patchStartScreen({ buttonSkin: bs.id }, { buttonEdited: true });
                      }}
                      className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer ${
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

              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-[#263D45]">Цвет кнопки:</span>
                {BUTTON_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patchStartScreen(
                        {
                          buttonColor: c,
                          buttonTextColor: c === '#263D45' || c === '#9679DD' ? '#FFFFFF' : '#263D45',
                        },
                        { buttonEdited: true },
                      );
                    }}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                      (sc.buttonColor || '#F3C54A') === c
                        ? 'border-[#20B5A7] scale-110'
                        : 'border-[#CBD5E1]'
                    }`}
                  />
                ))}
              </div>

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
                    patchStartScreen({ buttonScale: Number(e.target.value) }, { buttonEdited: true })
                  }
                  className="w-full accent-[#20B5A7]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStage(4)}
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
                  setStage(6);
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs"
              >
                <span>К этапу 6: Живой предпросмотр</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 6: LIVE PREVIEW CHECK */}
        {stage === 6 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#263D45]">
                  Этап 6. Проверь готовый стартовый экран и нажми Play!
                </h3>
                <p className="text-xs text-[#667D82]">
                  Нажми кнопку запуска прямо на экране или «Запустить игру (Play)», чтобы протестировать старт и первый прыжок.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStage(5)}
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
                ✓ Фон технически проверен
              </div>
              <div className={`px-3 py-2 rounded-xl border font-bold ${pipeline.heroReady ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]' : 'bg-white border-[#DFE9E7] text-[#667D82]'}`}>
                ✓ Герой проверен (Alpha)
              </div>
              <div className={`px-3 py-2 rounded-xl border font-bold ${pipeline.previewTested ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]' : 'bg-[#FFF9E8] border-[#F3C54A] text-[#5D4408]'}`}>
                {pipeline.previewTested ? '✓ Play Preview протестирован' : 'Нажми Play на превью'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Persistent 16:9 Stage: Static Composition on Stages 1–5, Interactive Play Preview on Stage 6 */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-4 space-y-2 shadow-sm">
        <div className="flex items-center justify-between text-xs">
          <span className="font-extrabold text-[#263D45]">
            {stage < 6
              ? 'Макет стартового экрана (16:9)'
              : 'Живой Play Preview стартового экрана (16:9)'}
          </span>
          <span className="text-[#667D82]">
            {stage < 6
              ? 'Этап оформления — кнопка Play заработает на Этапе 6'
              : 'Нажми Play, чтобы протестировать запуск игры'}
          </span>
        </div>

        {stage < 6 ? (
          <StartScreenStaticPreview
            project={project}
            allowPlaceholderZeroLeakage={true}
            backgroundReady={pipeline.backgroundReady}
            heroReady={pipeline.heroReady}
            showSafeZones={true}
          />
        ) : (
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
                  'Запуск Play Preview из встроенного конструктора Урока 1.',
                );
              }
            }}
          />
        )}
      </div>
    </div>
  );
}
