import { useEffect } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Coins,
  Crown,
  Gamepad2,
  Home,
  Map as MapIcon,
  Rocket,
  Volume2,
} from 'lucide-react';
import {
  LESSON4_INTRO_TEXT,
  getLesson4State,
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
      stepId: 'm4-s6-release',
    },
    {
      id: 'intro',
      title: 'Вступительная история',
      subtitle: introEnabled ? 'Показывается перед стартом' : 'Отключена (по желанию)',
      badge: introEnabled ? 'Включена' : 'Необяз.',
      badgeClass: introEnabled
        ? 'bg-[#EAF8F6] text-[#116E67] border-[#20B5A7]/40'
        : 'bg-[#F4F8F7] text-[#667D82] border-[#DFE9E7]',
      icon: BookOpen,
      optional: true,
      stepId: 'm4-s4-sound',
    },
    {
      id: 'lvl1',
      title: 'Уровень 1',
      subtitle: 'Обучение и знакомство с управлением',
      badge: l4.level1Test?.passed ? 'Пройден ✓' : hasL1 ? 'Проверить' : 'Создать',
      badgeClass: l4.level1Test?.passed
        ? 'bg-[#EAF8F6] text-[#116E67] border-[#20B5A7]/40'
        : 'bg-[#FFF9E8] text-[#7D5700] border-[#F3C54A]/60',
      icon: Gamepad2,
      optional: false,
      stepId: 'm4-s2-playtest',
    },
    {
      id: 'lvl2',
      title: 'Уровень 2',
      subtitle: 'Основное испытание приключения',
      badge: l4.level2Test?.passed ? 'Пройден ✓' : hasL2 ? 'Проверить' : 'Добавим на Шаге 2',
      badgeClass: l4.level2Test?.passed
        ? 'bg-[#EAF8F6] text-[#116E67] border-[#20B5A7]/40'
        : 'bg-[#FFF9E8] text-[#7D5700] border-[#F3C54A]/60',
      icon: MapIcon,
      optional: false,
      stepId: 'm4-s2-playtest',
    },
    {
      id: 'lvl3',
      title: 'Уровень 3 · Босс',
      subtitle: 'Финальная битва (дополнительно)',
      badge: hasL3 ? (l4.level3Test?.passed ? 'Пройден ✓' : 'Создан') : 'Дополнительно',
      badgeClass: hasL3
        ? 'bg-[#F5F2FC] text-[#4B3687] border-[#9679DD]/50'
        : 'bg-[#F5F2FC]/60 text-[#6E52B8] border-[#9679DD]/30',
      icon: Crown,
      optional: true,
      stepId: 'm4-s3-boss-level',
    },
  ];

  const roadmapPreview = [
    { icon: Gamepad2, label: 'Проверить Уровень 1 и 2', tag: 'Обязательно', color: 'text-[#168E86]' },
    { icon: Crown, label: 'Создать Уровень 3 с боссом', tag: 'По желанию', color: 'text-[#6E52B8]' },
    { icon: Volume2, label: 'Добавить музыку и звуки', tag: 'Обязательно', color: 'text-[#168E86]' },
    { icon: Brain, label: '5 игровых испытаний Марка', tag: 'Обязательно', color: 'text-[#168E86]' },
    { icon: Rocket, label: 'Собрать HTML и забрать 15 ReCoins', tag: 'Финал', color: 'text-[#D97706]' },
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
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#20B5A7]/12 text-[#116E67] text-xs font-extrabold">
              <Coins className="w-3.5 h-3.5 text-[#D97706]" />
              <span>Финальная награда: +15 ReCoins</span>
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

        {/* Visual preview of today's plan */}
        <div className="mt-5 pt-4 border-t border-[#D7E8E5] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {roadmapPreview.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="rounded-2xl bg-white/90 border border-[#DFE9E7] p-3 flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <Icon className={`w-4 h-4 ${item.color} shrink-0`} />
                  <span className="text-[10px] font-bold text-[#667D82]">{item.tag}</span>
                </div>
                <div className="text-xs font-extrabold text-[#263D45] leading-snug">
                  {idx + 1}. {item.label}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Game Map Diagram */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-extrabold text-lg text-[#263D45]">
              Карта твоего приключения
            </h3>
            <p className="text-xs text-[#4C656C] mt-0.5">
              Хорошая игра развивается шаг за шагом. Посмотри, как игрок пройдёт через все экраны.
            </p>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5 overflow-x-auto pb-1">
          {mapNodes.map((node, idx) => {
            const Icon = node.icon;
            return (
              <div key={node.id} className="flex flex-col lg:flex-row items-center gap-2.5 flex-1 min-w-[165px]">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onGoToStepId(node.stepId);
                  }}
                  className={`w-full text-left rounded-2xl border p-3.5 transition-colors cursor-pointer space-y-2 ${
                    node.optional
                      ? 'bg-[#FAF9FE] border-dashed border-[#9679DD]/50 hover:border-[#6E52B8]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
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
                </button>
                {idx < mapNodes.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-[#93A9AE] shrink-0 rotate-90 lg:rotate-0" />
                )}
              </div>
            );
          })}
        </div>

        {/* Pedagogical Level Progression Explanation */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          <div className="rounded-2xl bg-[#F4FBF9] border border-[#20B5A7]/30 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#116E67]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Уровень 1 — обучение</span>
            </div>
            <p className="text-xs text-[#355059] leading-relaxed">
              Помогает игроку освоить управление, первые прыжки и понять правила игры.
            </p>
          </div>
          <div className="rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/50 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#7D5700]">
              <MapIcon className="w-4 h-4 shrink-0" />
              <span>Уровень 2 — испытание</span>
            </div>
            <p className="text-xs text-[#355059] leading-relaxed">
              Показывает новые испытания, твои предметы, панораму и делает приключение интереснее.
            </p>
          </div>
          <div className="rounded-2xl bg-[#FAF9FE] border border-[#9679DD]/35 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#4B3687]">
              <Crown className="w-4 h-4 shrink-0" />
              <span>Уровень 3 — финал (доп.)</span>
            </div>
            <p className="text-xs text-[#355059] leading-relaxed">
              Яркое завершение истории и встреча с боссом. Можно добавить позже — это не обязательно.
            </p>
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          data-testid="lesson4-start-playtest-btn"
          onClick={() => {
            soundFx.playSuccess();
            onGoToStepId('m4-s2-playtest');
          }}
          className="btn-game btn-game-primary min-h-[48px] px-6 py-2.5 text-sm inline-flex items-center gap-2"
        >
          <span>Начать проверку уровней</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
