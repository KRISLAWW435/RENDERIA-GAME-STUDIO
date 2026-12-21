import { useEffect } from 'react';
import {
  ArrowRight,
  BookOpen,
  Box,
  Coins,
  Crown,
  Gamepad2,
  Home,
  Image,
  Map as MapIcon,
  MessageSquareText,
  Rocket,
  Users,
  Volume2,
} from 'lucide-react';
import {
  LESSON4_INTRO_TEXT,
  getLesson4State,
  isLevelMarkedPassed,
  withLesson4State,
} from '../../../data/lesson4Config';
import type { Project } from '../../../types/project';
import { getProjectDisplayTitle } from '../../../utils/projectStatus';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';

interface Lesson4AdventureStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onGoToStepId: (stepId: string) => void;
}

export function Lesson4AdventureStep({
  project,
  onUpdateProject,
  onGoToStepId,
}: Lesson4AdventureStepProps) {
  const l4 = getLesson4State(project);
  const levels = project.runnerGame.levels || [];
  const hasL1 = Boolean(levels[0]);
  const hasL2 = Boolean(levels[1]);
  const hasL3 = Boolean(levels[2]);
  const l1Done = isLevelMarkedPassed(l4.level1Test);
  const l2Done = isLevelMarkedPassed(l4.level2Test);
  const l3Done = isLevelMarkedPassed(l4.level3Test);
  const introEnabled = Boolean(project.runnerGame.introStory?.enabled);
  const gameTitle = getProjectDisplayTitle(project);

  useEffect(() => {
    if (l4.introViewed) return;
    onUpdateProject((prev) => withLesson4State(prev, { introViewed: true }));
  }, [l4.introViewed, onUpdateProject]);

  const mapNodes = [
    {
      id: 'menu',
      title: 'Главное меню',
      subtitle: gameTitle,
      badge: 'Готово',
      badgeClass: 'bg-[#EAF8F6] text-[#116E67] border-[#20B5A7]/40',
      icon: Home,
      optional: false,
      stepId: 'm4-s4-playtest',
    },
    {
      id: 'intro',
      title: 'Звук и история',
      subtitle: introEnabled ? 'Музыка + вступление' : 'Музыка и звуки',
      badge: 'Аудио',
      badgeClass: 'bg-[#EAF8F6] text-[#116E67] border-[#20B5A7]/40',
      icon: Volume2,
      optional: false,
    },
    {
      id: 'lvl1',
      title: 'Уровень 1',
      subtitle: 'Обучение и первые прыжки',
      badge: l1Done ? 'Пройден ✓' : hasL1 ? 'Создан' : 'В плане',
      badgeClass: l1Done
        ? 'bg-[#EAF8F6] text-[#116E67] border-[#20B5A7]/40'
        : 'bg-[#F8FBFA] text-[#5B737B] border-[#D5E3E0]',
      icon: Gamepad2,
      optional: false,
    },
    {
      id: 'lvl2',
      title: 'Уровень 2',
      subtitle: 'Основное испытание',
      badge: l2Done ? 'Пройден ✓' : hasL2 ? 'Создан' : 'В плане',
      badgeClass: l2Done
        ? 'bg-[#EAF8F6] text-[#116E67] border-[#20B5A7]/40'
        : 'bg-[#F8FBFA] text-[#5B737B] border-[#D5E3E0]',
      icon: MapIcon,
      optional: false,
    },
    ...(hasL3
      ? [
          {
            id: 'lvl3',
            title: 'Уровень 3 · Босс',
            subtitle: 'Дополнение (+5 киберонов)',
            badge: l3Done ? 'Бонус +5 ✓' : 'Включён',
            badgeClass: 'bg-[#F5F2FC] text-[#4B3687] border-[#9679DD]/50',
            icon: Crown,
            optional: true,
          },
        ]
      : []),
  ];

  const roadmapPreview = [
    { icon: BookOpen, label: 'Карта приключения', tag: '', color: 'text-[#168E86]' },
    { icon: Volume2, label: 'Музыка, озвучка и звуки', tag: '', color: 'text-[#168E86]' },
    { icon: Crown, label: 'Дополнение: босс (+5)', tag: 'По желанию', color: 'text-[#6E52B8]' },
    { icon: Box, label: 'Игра без дизайна (эксперимент)', tag: 'Новое', color: 'text-[#168E86]' },
    { icon: Gamepad2, label: 'Тест и адаптация экранов', tag: '', color: 'text-[#168E86]' },
    { icon: Image, label: 'Афиша игры (промпт + PNG)', tag: '', color: 'text-[#168E86]' },
    { icon: MessageSquareText, label: 'Вопросы геймдизайнера', tag: '', color: 'text-[#168E86]' },
    { icon: Users, label: 'Тест друга', tag: '', color: 'text-[#168E86]' },
    { icon: Rocket, label: 'HTML, галерея и до 20 кибер.', tag: 'Финал', color: 'text-[#D97706]' },
  ];

  return (
    <div className="space-y-5" data-testid="lesson4-adventure-step">
      {/* Intro Hero Card with Mark */}
      <section className="rounded-3xl bg-gradient-to-br from-[#EAF8F6] via-white to-[#FFFDF4] border border-[#20B5A7]/35 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-5">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-white border-2 border-[#20B5A7]/30 shadow-sm overflow-hidden shrink-0">
            <SpriteImage
              spriteKey={getMarkSpriteKey('celebrating')}
              alt="Марк поздравляет с финальным уроком"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="space-y-2.5 flex-1 min-w-0">
            <div className="inline-flex flex-wrap items-center gap-1.5 px-3 py-1 rounded-xl bg-[#20B5A7]/12 text-[#116E67] text-xs font-extrabold">
              <Coins className="w-3.5 h-3.5 text-[#D97706]" />
              <span>Награда: 15 киберонов (+5 бонус за Уровень 3 с боссом = до 20!)</span>
            </div>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#263D45] leading-snug">
              Соберём «{gameTitle}» в готовую игру!
            </h2>
            <div className="space-y-2 text-sm text-[#355059] leading-relaxed">
              {LESSON4_INTRO_TEXT.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
          </div>
        </div>

        {/* Static overview of today's plan (no step-switching buttons, no time labels) */}
        <div className="mt-5 pt-4 border-t border-[#D7E8E5] space-y-3">
          <div>
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              Вот что тебя ждёт сегодня
            </h3>
            <p className="text-xs sm:text-sm text-[#4C656C] mt-0.5">
              Цель урока: собрать свою игру целиком — добавить звук, проверить на компьютере и телефоне, сделать афишу и подготовить игру к выпуску.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {roadmapPreview.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="text-left rounded-2xl bg-white/90 border border-[#DFE9E7] p-3 flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <Icon className={`w-4 h-4 ${item.color} shrink-0`} />
                    {item.tag && (
                      <span
                        className={`text-[10px] font-bold ${
                          item.color === 'text-[#6E52B8]'
                            ? 'text-[#6E52B8]'
                            : item.color === 'text-[#D97706]'
                              ? 'text-[#B45309]'
                              : 'text-[#667D82]'
                        }`}
                      >
                        {item.tag}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-extrabold text-[#263D45] leading-snug">
                    {idx + 1}. {item.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Static Game Map Diagram */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div>
          <h3 className="font-display font-extrabold text-lg text-[#263D45]">
            Как устроена твоя игра
          </h3>
          <p className="text-xs text-[#4C656C] mt-0.5">
            Сначала добавим весь звук, потом проверим игру целиком с самого начала — на компьютере, телефоне и планшете.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5 overflow-x-auto pb-1">
          {mapNodes.map((node, idx) => {
            const Icon = node.icon;
            return (
              <div key={node.id} className="flex flex-col lg:flex-row items-center gap-2.5 flex-1 min-w-[160px]">
                <div
                  className={`w-full text-left rounded-2xl border p-3.5 space-y-2 ${
                    node.optional
                      ? 'bg-[#FAF9FE] border-dashed border-[#9679DD]/50'
                      : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-8 h-8 rounded-xl inline-flex items-center justify-center ${
                        node.optional ? 'bg-[#EFEAFB] text-[#6E52B8]' : 'bg-[#EAF8F6] text-[#168E86]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold whitespace-nowrap ${node.badgeClass}`}
                    >
                      {node.badge}
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-display font-extrabold text-[#263D45]">
                      {node.title}
                    </div>
                    <div className="text-[11px] text-[#5B737B] leading-snug mt-0.5 line-clamp-2">
                      {node.subtitle}
                    </div>
                  </div>
                </div>
                {idx < mapNodes.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-[#93A9AE] shrink-0 rotate-90 lg:rotate-0" />
                )}
              </div>
            );
          })}
        </div>

        {!hasL3 && (
          <div className="rounded-2xl bg-[#FAF9FE] border border-dashed border-[#9679DD]/45 px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs text-[#4B3687]">
            <Crown className="w-4 h-4 text-[#6E52B8] shrink-0" />
            <span>
              <strong>Основная игра — это 2 уровня.</strong> Уровень 3 с боссом не обязателен: его можно включить как дополнение на шаге 3 (+5 киберонов).
            </span>
          </div>
        )}
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          data-testid="lesson4-start-sound-btn"
          onClick={() => {
            soundFx.playSuccess();
            onGoToStepId('m4-s2-sound');
          }}
          className="btn-game btn-game-primary min-h-[48px] px-6 py-2.5 text-sm inline-flex items-center gap-2"
        >
          <span>Начать с настройки звука</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
