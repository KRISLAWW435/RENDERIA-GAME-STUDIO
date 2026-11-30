import { CheckCircle2, Cpu, MousePointerClick, Palette, Scale, XCircle } from 'lucide-react';
import type { Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';

interface SortCard {
  id: string;
  text: string;
  correctRole: 'designer' | 'developer' | 'both';
  explanation: string;
}

interface RolesSortStepProps {
  cards: SortCard[];
  stepId: string;
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

const ROLE_BUTTONS: Array<{
  id: 'designer' | 'developer' | 'both';
  label: string;
  icon: typeof Palette;
}> = [
  { id: 'designer', label: 'Дизайнер', icon: Palette },
  { id: 'developer', label: 'Разработчик', icon: Cpu },
  { id: 'both', label: 'Вместе', icon: Scale },
];

function getCardVisual(cardId: string) {
  if (cardId === 'r1') return { Icon: Palette, bg: 'bg-[#F5F2FC] text-[#6E52B8]' };
  if (cardId === 'r2') return { Icon: Cpu, bg: 'bg-[#EAF8F6] text-[#168E86]' };
  if (cardId === 'r3') return { Icon: MousePointerClick, bg: 'bg-[#FFF9E8] text-[#B37B0B]' };
  return { Icon: Scale, bg: 'bg-[#FFF3EF] text-[#C65232]' };
}

export function RolesSortStep({
  cards,
  stepId,
  project,
  onUpdateProject,
}: RolesSortStepProps) {
  const stepState = project.missions[project.activeMissionId]?.steps?.[stepId];
  const answers = (stepState?.interactionData?.answers as Record<string, string>) ?? {};

  const handleSelect = (cardId: string, role: string, isCorrect: boolean) => {
    if (isCorrect) {
      soundFx.playSuccess();
    } else {
      soundFx.playError();
    }

    onUpdateProject((prev) => {
      const mId = prev.activeMissionId;
      const prevMission = prev.missions[mId] ?? {
        missionId: mId,
        status: 'in_progress',
        steps: {},
      };
      const prevStep = prevMission.steps[stepId] ?? {
        stepId,
        status: 'in_progress',
        completedChecklist: [],
        updatedAt: new Date().toISOString(),
      };
      const nextAnswers = {
        ...((prevStep.interactionData?.answers as Record<string, string>) ?? {}),
        [cardId]: role,
      };
      const allCorrect = cards.every((c) => nextAnswers[c.id] === c.correctRole);

      return {
        ...prev,
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevMission,
            steps: {
              ...prevMission.steps,
              [stepId]: {
                ...prevStep,
                status: allCorrect ? 'self_checked' : 'in_progress',
                interactionData: { ...prevStep.interactionData, answers: nextAnswers },
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
  };

  const correctCount = cards.filter((c) => answers[c.id] === c.correctRole).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-bold text-[#667D82]">
        <span>Определи, кто в команде отвечает за каждую задачу:</span>
        <span className="text-[#168E86] tabular-nums bg-[#EAF8F6] px-2.5 py-1 rounded-lg border border-[#20B5A7]/30">
          Верно: {correctCount} из {cards.length}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cards.map((card) => {
          const picked = answers[card.id];
          const isCorrect = picked === card.correctRole;
          const visual = getCardVisual(card.id);
          const VisualIcon = visual.Icon;

          return (
            <div
              key={card.id}
              className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                picked
                  ? isCorrect
                    ? 'bg-[#F0FAF8] border-[#20B5A7] shadow-sm'
                    : 'bg-[#FFF5F2] border-[#F28C69]'
                  : 'bg-[#F8FBFA] border-[#DFE9E7]'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${visual.bg}`}
                >
                  <VisualIcon className="w-5 h-5" />
                </div>
                <div className="font-bold text-sm text-[#263D45] leading-snug pt-0.5">
                  {card.text}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {ROLE_BUTTONS.map((btn) => {
                  const RoleIcon = btn.icon;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() =>
                        handleSelect(card.id, btn.id, btn.id === card.correctRole)
                      }
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                        picked === btn.id
                          ? btn.id === card.correctRole
                            ? 'bg-[#20B5A7] text-white border-[#20B5A7] shadow-sm'
                            : 'bg-[#F28C69] text-white border-[#F28C69]'
                          : 'bg-white text-[#263D45] border-[#DFE9E7] hover:border-[#20B5A7]'
                      }`}
                    >
                      <RoleIcon className="w-3.5 h-3.5" />
                      <span>{btn.label}</span>
                    </button>
                  );
                })}
              </div>

              {picked && (
                <div
                  className={`text-xs font-medium flex items-start gap-1.5 ${
                    isCorrect ? 'text-[#168E86]' : 'text-[#B54325]'
                  }`}
                >
                  {isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>
                    {isCorrect
                      ? card.explanation
                      : 'Попробуй другой вариант — подумай, это про внешний вид, код или общий баланс?'}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
