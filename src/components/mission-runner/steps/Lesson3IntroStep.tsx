import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  FolderOpen,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Swords,
} from 'lucide-react';
import { ensureLesson3Level2FromLevel1 } from '../../../storage/projectFactory';
import type { Project } from '../../../types/project';
import {
  STORY_TONE_PRESETS,
  buildGameIntroStoryDraft,
} from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { SpriteImage } from '../../common/SpriteImage';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';

interface Lesson3IntroStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStartLesson: () => void;
}

interface DeliverablePreviewCard {
  id: string;
  stepNum: number;
  title: string;
  desc: string;
  renderPreview: () => React.ReactNode;
}

const DELIVERABLE_CARDS: DeliverablePreviewCard[] = [
  {
    id: 'attack',
    stepNum: 1,
    title: 'Атака героя',
    desc: 'Научим героя бить вблизи или стрелять, чтобы давать отпор врагам.',
    renderPreview: () => (
      <div className="relative w-full h-24 rounded-xl bg-gradient-to-br from-[#FFF4F0] to-[#FFE8DF] border border-[#F28C69]/35 flex items-center justify-center gap-2.5 overflow-hidden px-3">
        <SpriteImage
          spriteKey="backup-hero"
          alt="Атака героя"
          className="h-16 w-16 object-contain shrink-0"
        />
        <Swords className="w-6 h-6 text-[#D95D39] shrink-0" aria-hidden="true" />
        <SpriteImage
          spriteKey="obj-enemy-slime"
          alt="Тренировочная цель"
          className="h-10 w-10 object-contain shrink-0 opacity-90"
        />
      </div>
    ),
  },
  {
    id: 'platform',
    stepNum: 2,
    title: 'Своя платформа',
    desc: 'Сделаем блок, по которому удобно бегать и прыгать на уровне.',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-b from-[#EBF7F8] to-[#F7FCFC] border border-[#20B5A7]/30 flex flex-col items-center justify-center px-3">
        <div className="flex items-center justify-center">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-11 h-11 overflow-hidden">
              <SpriteImage
                spriteKey="tile-grass"
                alt="Блок платформы"
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: 'bonus',
    stepNum: 3,
    title: 'Свой бонус',
    desc: 'Придумаем награду: очки, сердце, ускорение или ключ от портала.',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-br from-[#FFFBEB] to-[#FFF4D4] border border-[#F3C54A]/45 flex items-center justify-center gap-3 px-3">
        <SpriteImage
          spriteKey="obj-star-gold"
          alt="Золотая звезда"
          className="w-12 h-12 object-contain"
        />
        <SpriteImage
          spriteKey="obj-heart-gem"
          alt="Сердце бонус"
          className="w-10 h-10 object-contain"
        />
        <SpriteImage
          spriteKey="obj-key-gold"
          alt="Ключ от портала"
          className="w-10 h-10 object-contain"
        />
      </div>
    ),
  },
  {
    id: 'decor',
    stepNum: 4,
    title: 'Свой декор',
    desc: 'Украсим уровень цветами, кристаллами или фонарями без помех для бега.',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-b from-[#EEF8F5] to-[#E2F2EC] border border-[#20B5A7]/30 flex items-end justify-center gap-3 px-3 pb-2">
        <SpriteImage
          spriteKey="decor-plant"
          alt="Растение декора"
          className="w-12 h-12 object-contain"
        />
        <SpriteImage
          spriteKey="decor-crystals"
          alt="Кристаллы декора"
          className="w-12 h-12 object-contain"
        />
        <SpriteImage
          spriteKey="decor-lantern"
          alt="Фонарь декора"
          className="w-12 h-12 object-contain"
        />
      </div>
    ),
  },
  {
    id: 'panorama',
    stepNum: 5,
    title: 'Новый фон',
    desc: 'Создадим широкую панораму, которая плавно движется за героем.',
    renderPreview: () => (
      <div className="relative w-full h-24 rounded-xl border border-[#9679DD]/35 overflow-hidden bg-[#1D3238]">
        <SpriteImage
          spriteKey="world-forest"
          alt="Широкий панорамный фон"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-black/45 to-transparent" />
      </div>
    ),
  },
  {
    id: 'level2',
    stepNum: 6,
    title: 'Второй уровень',
    desc: 'Соберём новую локацию с твоей платформой, бонусом, декором и панорамой.',
    renderPreview: () => (
      <div className="relative w-full h-24 rounded-xl border border-[#2B6CB0]/30 overflow-hidden bg-[#EAF4FF] flex items-end justify-between px-3 pb-2">
        <SpriteImage
          spriteKey="world-clouds"
          alt="Сцена нового уровня"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="relative z-10 flex items-end justify-between w-full">
          <SpriteImage
            spriteKey="backup-hero"
            alt="Герой на старте"
            className="w-12 h-12 object-contain"
          />
          <SpriteImage
            spriteKey="obj-crystal-green"
            alt="Бонус на уровне"
            className="w-8 h-8 object-contain mb-2"
          />
          <SpriteImage
            spriteKey="portal-forest"
            alt="Портал выхода"
            className="w-12 h-14 object-contain"
          />
        </div>
      </div>
    ),
  },
];

function resolveInitialDirection(raw?: string): string {
  if (raw === 'adventure') return 'explore';
  if (raw === 'mystery') return 'treasure';
  if (raw === 'challenge') return 'defend';
  if (raw && STORY_TONE_PRESETS.some((p) => p.id === raw)) return raw;
  return 'explore';
}

export function Lesson3IntroStep({
  project,
  onUpdateProject,
  onStartLesson,
}: Lesson3IntroStepProps) {
  const m3Lesson = project.missions?.['mission-03']?.lesson3;
  const savedIntro = project.runnerGame.introStory;

  const initialPreset = resolveInitialDirection(
    savedIntro?.storyDirection || m3Lesson?.storyPresetId,
  );
  const initialDraft = buildGameIntroStoryDraft({
    brief: project.gameBrief,
    runnerGame: project.runnerGame,
    presetId: initialPreset,
    variantIndex: 0,
  });

  const [presetId, setPresetId] = useState<string>(initialPreset);
  const [variantIndex, setVariantIndex] = useState<number>(0);
  const [storyEnabled, setStoryEnabled] = useState<boolean>(
    savedIntro?.enabled ?? m3Lesson?.storyEnabled ?? true,
  );
  const [storyTitle, setStoryTitle] = useState<string>(
    savedIntro?.title || m3Lesson?.storyTitle || initialDraft.title,
  );
  const [storyText, setStoryText] = useState<string>(
    savedIntro?.text || m3Lesson?.storyText || initialDraft.text,
  );
  const [storyBgRef, setStoryBgRef] = useState<string>(
    savedIntro?.backgroundAssetId || m3Lesson?.storyBackgroundAssetId || '',
  );
  const [bgLibraryOpen, setBgLibraryOpen] = useState<boolean>(false);

  const [launchPhase, setLaunchPhase] = useState<'menu' | 'intro' | 'level'>('menu');
  const [phaseCmd, setPhaseCmd] = useState<{
    phase: 'menu' | 'intro' | 'level';
    nonce: number;
  } | null>(null);

  const sendPreviewPhase = (phase: 'menu' | 'intro' | 'level') => {
    setLaunchPhase(phase);
    setPhaseCmd((prev) => ({ phase, nonce: (prev?.nonce ?? 0) + 1 }));
  };

  const persistStory = (
    nextEnabled: boolean,
    nextTitle: string,
    nextText: string,
    nextPreset: string,
    nextBgRef: string,
  ) => {
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          introStory: {
            enabled: nextEnabled,
            title: nextTitle.trim() || 'Начало приключения',
            text: nextText.trim(),
            ...(nextBgRef ? { backgroundAssetId: nextBgRef } : {}),
            storyDirection: nextPreset,
          },
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            status: prevM3.status === 'completed' ? 'completed' : 'in_progress',
            lesson3: {
              ...(prevM3.lesson3 || {}),
              storyEnabled: nextEnabled,
              storyTitle: nextTitle,
              storyText: nextText,
              storyPresetId: nextPreset,
              ...(nextBgRef
                ? { storyBackgroundAssetId: nextBgRef }
                : { storyBackgroundAssetId: undefined }),
            },
          },
        },
      };
    });
  };

  const applyDraft = (nextPresetId: string, nextVariant: number, nextEnabled = true) => {
    const draft = buildGameIntroStoryDraft({
      brief: project.gameBrief,
      runnerGame: project.runnerGame,
      presetId: nextPresetId,
      variantIndex: nextVariant,
    });
    setPresetId(nextPresetId);
    setVariantIndex(nextVariant);
    setStoryEnabled(nextEnabled);
    setStoryTitle(draft.title);
    setStoryText(draft.text);
    persistStory(nextEnabled, draft.title, draft.text, nextPresetId, storyBgRef);
  };

  const handleSelectDirection = (nextPresetId: string) => {
    soundFx.playClick();
    applyDraft(nextPresetId, 0, true);
  };

  const handleAnotherStory = () => {
    soundFx.playClick();
    applyDraft(presetId, variantIndex + 1, storyEnabled);
  };

  const handleComposeFromGame = () => {
    soundFx.playClick();
    applyDraft(presetId, 0, storyEnabled);
  };

  const handleBegin = () => {
    soundFx.playSuccess();
    const fallbackDraft = buildGameIntroStoryDraft({
      brief: project.gameBrief,
      runnerGame: project.runnerGame,
      presetId,
      variantIndex,
    });
    const cleanTitle = storyTitle.trim() || fallbackDraft.title;
    const cleanText = storyText.trim() || fallbackDraft.text;
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const ensuredLevels = ensureLesson3Level2FromLevel1(prev.runnerGame);
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensuredLevels,
          introStory: {
            enabled: storyEnabled,
            title: cleanTitle,
            text: cleanText,
            ...(storyBgRef ? { backgroundAssetId: storyBgRef } : {}),
            storyDirection: presetId,
          },
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            status: prevM3.status === 'completed' ? 'completed' : 'in_progress',
            lesson3: {
              ...(prevM3.lesson3 || {}),
              storyEnabled,
              storyTitle: cleanTitle,
              storyText: cleanText,
              storyPresetId: presetId,
              ...(storyBgRef
                ? { storyBackgroundAssetId: storyBgRef }
                : { storyBackgroundAssetId: undefined }),
              level2Created: true,
            },
          },
        },
      };
    });
    onStartLesson();
  };

  const previewProject = useMemo<Project>(
    () => ({
      ...project,
      runnerGame: {
        ...project.runnerGame,
        introStory: {
          enabled: storyEnabled,
          title: storyTitle.trim() || 'Начало приключения',
          text: storyText.trim(),
          ...(storyBgRef ? { backgroundAssetId: storyBgRef } : {}),
          storyDirection: presetId,
        },
      },
    }),
    [project, storyEnabled, storyTitle, storyText, storyBgRef, presetId],
  );

  return (
    <div className="space-y-6" data-testid="lesson3-intro-step">
      {/* 6 Visual Deliverable Cards with Distinct Game Previews */}
      <div className="space-y-2.5">
        <div className="text-sm font-display font-extrabold text-[#263D45]">
          Что появится в твоей игре:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {DELIVERABLE_CARDS.map((card) => (
            <div
              key={card.id}
              className="rounded-2xl border border-[#DFE9E7] bg-white p-3.5 flex flex-col gap-2.5 shadow-[0_2px_8px_rgba(38,61,69,0.03)]"
            >
              {card.renderPreview()}
              <div className="space-y-1 px-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-extrabold text-sm text-[#263D45]">
                    {card.title}
                  </span>
                  <span className="text-[11px] font-bold text-[#667D82] tabular-nums shrink-0">
                    Шаг {card.stepNum}
                  </span>
                </div>
                <p className="text-xs text-[#4C656C] leading-snug">{card.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Game Opening Story Builder + Live Start-Menu -> Intro -> Level 1 Preview */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 font-display font-extrabold text-base text-[#263D45]">
              <BookOpen className="w-4 h-4 text-[#6E52B8] shrink-0" />
              <span>История перед началом игры</span>
            </div>
            <p className="text-xs text-[#4C656C] leading-relaxed">
              Когда игрок нажмёт PLAY, перед началом приключения появится небольшая история. Расскажи, кто твой герой, в каком мире он живёт и что ему предстоит сделать.
            </p>
            <p className="text-xs font-bold text-[#168E86]">
              Придумай историю, которую игрок увидит перед началом твоей игры
            </p>
          </div>

          <button
            type="button"
            data-testid="toggle-game-intro-story-btn"
            onClick={() => {
              soundFx.playClick();
              const next = !storyEnabled;
              setStoryEnabled(next);
              if (!next && launchPhase === 'intro') {
                sendPreviewPhase('menu');
              }
              persistStory(next, storyTitle, storyText, presetId, storyBgRef);
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              storyEnabled
                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                : 'bg-white border-[#DFE9E7] text-[#667D82]'
            }`}
          >
            {storyEnabled
              ? 'Показывать вступление перед началом игры: Вкл.'
              : 'Показывать вступление перед началом игры: Выкл.'}
          </button>
        </div>

        {storyEnabled ? (
          <div className="space-y-5">
            {/* 5 Illustrated Story Direction Cards */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#263D45]">
                Выбери направление истории:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {STORY_TONE_PRESETS.map((tone) => {
                  const selected = presetId === tone.id;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      data-testid={`story-direction-${tone.id}`}
                      onClick={() => handleSelectDirection(tone.id)}
                      className={`rounded-2xl border-2 p-2.5 text-left flex flex-col gap-2 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#F5F2FC] border-[#6E52B8] shadow-xs'
                          : 'bg-white border-[#DFE9E7] hover:border-[#9679DD]'
                      }`}
                    >
                      <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden bg-[#1D3238]">
                        <SpriteImage
                          spriteKey={tone.spriteKey}
                          alt={tone.label}
                          className="w-full h-full object-cover"
                        />
                        {selected && (
                          <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#6E52B8] text-white flex items-center justify-center shadow-sm">
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                      <div className="space-y-0.5 px-0.5">
                        <div className="font-display font-extrabold text-xs text-[#263D45] leading-snug">
                          {tone.label}
                        </div>
                        <p className="text-[11px] text-[#4C656C] leading-snug">
                          {tone.hint}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Story Title + Body + Generator Buttons + Backdrop Option */}
              <div className="lg:col-span-5 space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#263D45]">Название истории</span>
                  <input
                    type="text"
                    value={storyTitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStoryTitle(val);
                      persistStory(storyEnabled, val, storyText, presetId, storyBgRef);
                    }}
                    maxLength={80}
                    placeholder="Например: Тайна Волшебного леса"
                    className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm font-bold text-[#263D45] focus:outline-hidden focus:border-[#20B5A7]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#263D45]">
                    Текст предисловия (2–4 коротких предложения)
                  </span>
                  <textarea
                    rows={4}
                    value={storyText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStoryText(val);
                      persistStory(storyEnabled, storyTitle, val, presetId, storyBgRef);
                    }}
                    maxLength={420}
                    placeholder="Напиши 2–4 коротких предложения о мире, герое и начале приключения..."
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#DFE9E7] bg-white text-sm text-[#263D45] leading-relaxed focus:outline-hidden focus:border-[#20B5A7]"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAnotherStory}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#9679DD]/50 bg-white hover:bg-[#F5F2FC] text-xs font-bold text-[#6E52B8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Предложить другую историю</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleComposeFromGame}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Составить историю по моей игре</span>
                  </button>
                </div>

                {/* Optional Intro Scene Backdrop Selector (defaults to Level 1 background) */}
                <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[#4C656C] font-semibold">
                    Фон заставки:{' '}
                    <strong className="text-[#263D45]">
                      {storyBgRef ? 'Выбранный фон из библиотеки' : 'Фон первого уровня'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setBgLibraryOpen(true);
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#168E86]" />
                    <span>Выбрать фон</span>
                  </button>
                  {storyBgRef && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setStoryBgRef('');
                        persistStory(storyEnabled, storyTitle, storyText, presetId, '');
                      }}
                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[11px] font-bold text-[#667D82] cursor-pointer"
                    >
                      Сбросить на фон игры
                    </button>
                  )}
                </div>
              </div>

              {/* Authentic 3-Screen Launch Preview: Start Menu -> Intro Story -> Level 1 */}
              <div className="lg:col-span-7 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#263D45]">
                    <Eye className="w-3.5 h-3.5 text-[#168E86]" />
                    <span>Так игрок увидит начало твоей игры</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="intro-preview-tab-menu"
                      onClick={() => {
                        soundFx.playClick();
                        sendPreviewPhase('menu');
                      }}
                      className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
                        launchPhase === 'menu'
                          ? 'bg-[#263D45] border-[#263D45] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                      }`}
                    >
                      1. Главное меню
                    </button>
                    <button
                      type="button"
                      data-testid="intro-preview-tab-intro"
                      onClick={() => {
                        soundFx.playClick();
                        sendPreviewPhase('intro');
                      }}
                      className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
                        launchPhase === 'intro'
                          ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#6E52B8]'
                      }`}
                    >
                      2. Предисловие
                    </button>
                    <button
                      type="button"
                      data-testid="intro-preview-tab-level"
                      onClick={() => {
                        soundFx.playClick();
                        sendPreviewPhase('level');
                      }}
                      className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
                        launchPhase === 'level'
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                      }`}
                    >
                      3. Первый уровень
                    </button>
                  </div>
                </div>

                <div
                  data-testid="game-intro-launch-preview"
                  className="space-y-2"
                >
                  <PlayPreviewStage
                    project={previewProject}
                    activeLevelIndex={0}
                    previewTarget="menu"
                    allowDebugToggles={false}
                    defaultShowSafeZones={false}
                    hideToolbarControls
                    previewPhaseCommand={phaseCmd}
                    onLaunchPhaseChange={setLaunchPhase}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4C656C] px-1">
                    <span>
                      Нажми кнопку запуска на стартовом экране — откроется предисловие, а затем первый уровень.
                    </span>
                    {launchPhase !== 'menu' && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          sendPreviewPhase('menu');
                        }}
                        className="inline-flex items-center gap-1 font-bold text-[#168E86] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Повторить с главного меню</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 text-xs text-[#4C656C]">
            Вступление отключено: после нажатия кнопки запуска на главном экране сразу откроется первый игровой уровень.
          </div>
        )}
      </div>

      {/* Primary Action */}
      <div className="flex justify-end">
        <button
          type="button"
          data-testid="lesson3-intro-start-btn"
          onClick={handleBegin}
          className="btn-game btn-game-primary min-h-[48px] px-6 py-3 text-sm sm:text-base whitespace-nowrap shrink-0"
        >
          <span>Начать создание мира</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>

      <UnifiedAssetLibraryModal
        isOpen={bgLibraryOpen}
        project={project}
        initialCategory="backgrounds"
        selectionMode
        selectionButtonLabel="Выбрать фон для вступления"
        onClose={() => setBgLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord }) => {
          setBgLibraryOpen(false);
          setStoryBgRef(ref);
          if (assetRecord) {
            onUpdateProject((prev) => ({
              ...prev,
              assets: [...prev.assets.filter((a) => a.assetId !== assetRecord.assetId), assetRecord],
            }));
          }
          persistStory(storyEnabled, storyTitle, storyText, presetId, ref);
        }}
      />
    </div>
  );
}
