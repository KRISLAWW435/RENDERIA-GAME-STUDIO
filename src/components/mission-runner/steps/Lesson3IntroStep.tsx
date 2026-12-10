import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Coins,
  Flower2,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Sparkles,
  Swords,
} from 'lucide-react';
import { ensureLesson3Level2FromLevel1 } from '../../../storage/projectFactory';
import type { Project } from '../../../types/project';
import {
  STORY_TONE_PRESETS,
  generateLevel2StoryIntro,
} from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';

interface Lesson3IntroStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStartLesson: () => void;
}

const DELIVERABLE_CARDS = [
  {
    id: 'attack',
    title: 'Атака героя',
    desc: 'Своя поза атаки и удар или выстрел, подходящий под форму героя',
    icon: Swords,
    accentBg: 'bg-[#FFF3EE]',
    accentText: 'text-[#B54325]',
  },
  {
    id: 'platform',
    title: 'Своя платформа',
    desc: 'Авторский блок уровня 1×1 с ровной кромкой для бега и прыжков',
    icon: Layers,
    accentBg: 'bg-[#EAF8F6]',
    accentText: 'text-[#168E86]',
  },
  {
    id: 'bonus',
    title: 'Свой бонус',
    desc: 'Предмет на выбор: очки, сердце, энергия ускорения или ключ от портала',
    icon: Coins,
    accentBg: 'bg-[#FFF9E8]',
    accentText: 'text-[#8A6108]',
  },
  {
    id: 'decor',
    title: 'Свой декор',
    desc: 'Украшение мира на отдельном слое, через которое герой пробегает свободно',
    icon: Flower2,
    accentBg: 'bg-[#EAF8F6]',
    accentText: 'text-[#168E86]',
  },
  {
    id: 'panorama',
    title: 'Широкая панорама',
    desc: 'Цельный широкий фон без склеек для плавного движения камеры',
    icon: ImageIcon,
    accentBg: 'bg-[#F5F2FC]',
    accentText: 'text-[#6E52B8]',
  },
  {
    id: 'level2',
    title: 'Уровень 2 + Сюжет',
    desc: 'Новая локация с твоими объектами, историей на старте и живым тестом',
    icon: BookOpen,
    accentBg: 'bg-[#EEF6FF]',
    accentText: 'text-[#1D5F9E]',
  },
];

export function Lesson3IntroStep({
  project,
  onUpdateProject,
  onStartLesson,
}: Lesson3IntroStepProps) {
  const m3Lesson = project.missions?.['mission-03']?.lesson3;
  const lvl2Story = project.runnerGame.levels[1]?.introStory;
  const [presetId, setPresetId] = useState<string>(
    m3Lesson?.storyPresetId || lvl2Story?.presetId || 'adventure',
  );
  const [storyEnabled, setStoryEnabled] = useState<boolean>(
    m3Lesson?.storyEnabled ?? lvl2Story?.enabled ?? true,
  );
  const [storyText, setStoryText] = useState<string>(
    m3Lesson?.storyText ??
      lvl2Story?.text ??
      generateLevel2StoryIntro(project.gameBrief, presetId),
  );

  const persistStory = (nextEnabled: boolean, nextText: string, nextPreset: string) => {
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const nextLevels = [...prev.runnerGame.levels];
      if (nextLevels[1]) {
        nextLevels[1] = {
          ...nextLevels[1],
          introStory: {
            enabled: nextEnabled,
            text: nextText.trim(),
            presetId: nextPreset,
          },
        };
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            status: prevM3.status === 'completed' ? 'completed' : 'in_progress',
            lesson3: {
              ...(prevM3.lesson3 || {}),
              storyEnabled: nextEnabled,
              storyText: nextText,
              storyPresetId: nextPreset,
            },
          },
        },
      };
    });
  };

  const handleSelectTone = (nextPresetId: string) => {
    soundFx.playClick();
    const regenerated = generateLevel2StoryIntro(project.gameBrief, nextPresetId);
    setPresetId(nextPresetId);
    setStoryEnabled(true);
    setStoryText(regenerated);
    persistStory(true, regenerated, nextPresetId);
  };

  const handleRegenerate = () => {
    soundFx.playClick();
    const regenerated = generateLevel2StoryIntro(project.gameBrief, presetId);
    setStoryText(regenerated);
    persistStory(storyEnabled, regenerated, presetId);
  };

  const handleBegin = () => {
    soundFx.playSuccess();
    const cleanText = storyText.trim() || generateLevel2StoryIntro(project.gameBrief, presetId);
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const ensuredLevels = ensureLesson3Level2FromLevel1(prev.runnerGame, {
        introStory: {
          enabled: storyEnabled,
          text: cleanText,
          presetId,
        },
      });
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensuredLevels,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            status: prevM3.status === 'completed' ? 'completed' : 'in_progress',
            lesson3: {
              ...(prevM3.lesson3 || {}),
              storyEnabled,
              storyText: cleanText,
              storyPresetId: presetId,
              level2Created: true,
            },
          },
        },
      };
    });
    onStartLesson();
  };

  return (
    <div className="space-y-6" data-testid="lesson3-intro-step">
      {/* Mark Welcome & Overview */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-gradient-to-br from-[#F4FBF9] via-white to-[#F7F4FD] p-5 flex flex-col sm:flex-row items-center sm:items-start gap-4">
        <div className="w-20 h-20 rounded-2xl bg-white border border-[#C6E8E3] overflow-hidden shrink-0 flex items-end justify-center">
          <SpriteImage
            spriteKey={getMarkSpriteKey('welcome')}
            alt="Марк приглашает в Урок 3"
            className="w-full h-full object-contain object-bottom"
          />
        </div>
        <div className="space-y-1.5 text-center sm:text-left">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            Этап 0 · Обзор Урока 3
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#263D45]">
            Делаем свой игровой мир и Уровень 2
          </h3>
          <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
            Уровень 1 из прошлого урока останется в безопасности. Сейчас ты шаг за шагом создашь 6 новых элементов, а затем соберёшь из них Уровень 2!
          </p>
        </div>
      </div>

      {/* 6 Visual Deliverables Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {DELIVERABLE_CARDS.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              className="rounded-2xl border border-[#DFE9E7] bg-white p-4 flex items-start gap-3"
            >
              <div
                className={`w-10 h-10 rounded-xl ${card.accentBg} ${card.accentText} flex items-center justify-center shrink-0`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-[11px] font-bold text-[#667D82] tabular-nums">
                  Шаг {idx + 1} · {card.title}
                </div>
                <p className="text-xs text-[#263D45] leading-snug font-medium">
                  {card.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Level 2 Short Story Intro */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 font-display font-extrabold text-base text-[#263D45]">
              <Sparkles className="w-4 h-4 text-[#6E52B8]" />
              <span>Короткий сюжет перед Уровнем 2</span>
            </div>
            <p className="text-xs text-[#667D82]">
              Перед стартом Уровня 2 игрок увидит 1–2 предложения истории с кнопкой «Начать уровень» (можно пропустить).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                const next = !storyEnabled;
                setStoryEnabled(next);
                persistStory(next, storyText, presetId);
              }}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                storyEnabled
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                  : 'bg-white border-[#DFE9E7] text-[#667D82]'
              }`}
            >
              {storyEnabled ? 'Показывать в игре: Да' : 'Пропустить (без истории)'}
            </button>
          </div>
        </div>

        {storyEnabled && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {STORY_TONE_PRESETS.map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => handleSelectTone(tone.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      presetId === tone.id
                        ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                    }`}
                  >
                    {tone.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleRegenerate}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Обновить по брифу</span>
              </button>
            </div>

            <textarea
              rows={3}
              value={storyText}
              onChange={(e) => {
                const val = e.target.value;
                setStoryText(val);
                persistStory(storyEnabled, val, presetId);
              }}
              maxLength={280}
              placeholder="Напиши 1–2 предложения, что ждёт героя на втором уровне..."
              className="w-full px-4 py-3 rounded-2xl border border-[#DFE9E7] bg-white text-sm text-[#263D45] focus:outline-hidden focus:border-[#20B5A7]"
            />
            <div className="text-[11px] text-[#667D82]">
              Сюжет появится в модальном окне перед Уровнем 2 и не помешает управлению.
            </div>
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
    </div>
  );
}
