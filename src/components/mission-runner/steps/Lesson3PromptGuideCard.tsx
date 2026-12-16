import { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  Eraser,
  ExternalLink,
  Eye,
  Sparkles,
  Square,
} from 'lucide-react';
import type { Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { GOOGLE_FLOW_URL, PHOTOROOM_REMOVER_URL } from '../../common/AssetBackgroundHelp';

export interface Lesson3PromptGuideCardProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  promptKey: 'attack' | 'projectile' | 'platform' | 'bonus' | 'decor' | 'panorama' | 'music';
  title: string;
  promptText: string;
  promptReadChecklist: string[];
  whatToDoBeforeLink: string[];
  aiQualityChecks?: string[];
  onCopyPrompt: () => Promise<void> | void;
  copied: boolean;
  flowUrl?: string;
  flowButtonLabel?: string;
  showPhotoroom?: boolean;
  photoroomButtonLabel?: string;
  onOpenInstructionGuide?: () => void;
  instructionButtonLabel?: string;
  onOpenBuiltInRemover?: () => void;
  hideExternalLinks?: boolean;
  promptTextTestId?: string;
  guideSteps?: string[];
  extraTopSlot?: React.ReactNode;
  extraBottomSlot?: React.ReactNode;
}

export function Lesson3PromptGuideCard({
  project,
  onUpdateProject,
  promptKey,
  title,
  promptText,
  promptReadChecklist,
  whatToDoBeforeLink,
  aiQualityChecks,
  onCopyPrompt,
  copied,
  flowUrl = GOOGLE_FLOW_URL,
  flowButtonLabel = 'Нажми, чтобы открыть Google Flow',
  showPhotoroom = true,
  photoroomButtonLabel = 'Открыть PhotoRoom и убрать фон',
  onOpenInstructionGuide,
  instructionButtonLabel = 'Открыть подробную инструкцию',
  onOpenBuiltInRemover,
  hideExternalLinks = false,
  promptTextTestId,
  guideSteps,
  extraTopSlot,
  extraBottomSlot,
}: Lesson3PromptGuideCardProps) {
  const confirmedInProject = Boolean(
    project.missions?.['mission-03']?.lesson3?.promptChecklistConfirmed?.[promptKey],
  );
  const aiConfirmedInProject = Boolean(
    project.missions?.['mission-03']?.lesson3?.aiSelfCheckConfirmed?.[promptKey],
  );

  const [checkedItems, setCheckedItems] = useState<number[]>(() =>
    confirmedInProject ? promptReadChecklist.map((_, idx) => idx) : [],
  );
  const [aiCheckedItems, setAiCheckedItems] = useState<number[]>(() =>
    aiConfirmedInProject && aiQualityChecks ? aiQualityChecks.map((_, idx) => idx) : [],
  );
  const [copyHintShown, setCopyHintShown] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const allPromptChecked =
    promptReadChecklist.length === 0 ||
    checkedItems.length >= promptReadChecklist.length ||
    confirmedInProject;

  const togglePromptItem = (idx: number) => {
    soundFx.playClick();
    setCopyHintShown(false);
    const next = checkedItems.includes(idx)
      ? checkedItems.filter((i) => i !== idx)
      : [...checkedItems, idx];
    setCheckedItems(next);
    const nowAll = next.length >= promptReadChecklist.length;
    if (nowAll) {
      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        return {
          ...prev,
          missions: {
            ...prev.missions,
            'mission-03': {
              ...prevM3,
              lesson3: {
                ...(prevM3.lesson3 || {}),
                promptChecklistConfirmed: {
                  ...(prevM3.lesson3?.promptChecklistConfirmed || {}),
                  [promptKey]: true,
                },
              },
            },
          },
        };
      });
    }
  };

  const toggleAiItem = (idx: number) => {
    soundFx.playClick();
    if (!aiQualityChecks) return;
    const next = aiCheckedItems.includes(idx)
      ? aiCheckedItems.filter((i) => i !== idx)
      : [...aiCheckedItems, idx];
    setAiCheckedItems(next);
    if (next.length >= aiQualityChecks.length) {
      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        return {
          ...prev,
          missions: {
            ...prev.missions,
            'mission-03': {
              ...prevM3,
              lesson3: {
                ...(prevM3.lesson3 || {}),
                aiSelfCheckConfirmed: {
                  ...(prevM3.lesson3?.aiSelfCheckConfirmed || {}),
                  [promptKey]: true,
                },
              },
            },
          },
        };
      });
    }
  };

  const handleCopyClick = async () => {
    if (!allPromptChecked) {
      setCopyHintShown(true);
    } else {
      setCopyHintShown(false);
    }
    await onCopyPrompt();
  };

  return (
    <div
      data-testid={`lesson3-prompt-guide-${promptKey}`}
      className="rounded-2xl border border-[#CBD8D7] bg-white p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="space-y-1">
        <h4 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
          {title}
        </h4>
        <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
          Сначала внимательно прочитай промпт и проверь, всё ли в нём подходит твоей игре — только потом копируй!
        </p>
      </div>

      {extraTopSlot}

      {/* 1. Readable Prompt Box */}
      <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#168E86]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Текст промпта — прочитай перед копированием:</span>
          </span>
          {allPromptChecked && (
            <span className="inline-flex items-center gap-1 text-[#116E67]">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Проверено</span>
            </span>
          )}
        </div>
        <div
          data-testid={promptTextTestId || `prompt-text-preview-${promptKey}`}
          className="rounded-xl bg-white border border-[#DFE9E7] p-3 text-xs sm:text-sm font-medium text-[#263D45] leading-relaxed whitespace-pre-wrap select-all"
        >
          {promptText}
        </div>
      </div>

      {/* 2. Read-First Micro Checklist (soft non-blocking guidance) */}
      {promptReadChecklist.length > 0 && (
        <div className="rounded-xl border border-[#9679DD]/35 bg-[#F8F5FE] p-3.5 space-y-2">
          <div className="text-xs sm:text-sm font-extrabold text-[#4B3687]">
            Проверь промпт глазами (отметь галочками):
          </div>
          <div className="space-y-1.5">
            {promptReadChecklist.map((item, idx) => {
              const checked = confirmedInProject || checkedItems.includes(idx);
              return (
                <button
                  key={item}
                  type="button"
                  data-testid={`prompt-check-${promptKey}-${idx}`}
                  onClick={() => togglePromptItem(idx)}
                  className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs sm:text-sm font-bold flex items-center gap-2.5 cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-[#168E86] shrink-0" aria-hidden="true" />
                  ) : (
                    <Square className="w-4 h-4 text-[#8DA2A6] shrink-0" aria-hidden="true" />
                  )}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Large Copy Button */}
      <div className="space-y-2">
        <button
          type="button"
          data-testid={`copy-prompt-btn-${promptKey}`}
          onClick={() => void handleCopyClick()}
          className={`w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            copied
              ? 'bg-[#168E86] text-white'
              : allPromptChecked
                ? 'bg-[#20B5A7] hover:bg-[#168E86] text-white shadow-xs'
                : 'bg-[#EAF8F6] border-2 border-[#20B5A7] text-[#116E67] hover:bg-[#DCF3EF]'
          }`}
        >
          {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
          <span>
            {copied
              ? 'Промпт скопирован!'
              : allPromptChecked
                ? 'Промпт проверен — скопировать!'
                : 'Скопировать промпт'}
          </span>
        </button>

        {copyHintShown && !allPromptChecked && (
          <p className="text-xs font-bold text-[#9A6300] leading-snug">
            Промпт уже в буфере! Перед вставкой обязательно отметь галочками пункты выше, чтобы точно знать, что будешь создавать.
          </p>
        )}
      </div>

      {/* 3. Pre-Link Clear Instructions + LARGE Action Buttons */}
      {!hideExternalLinks && (
        <div className="rounded-2xl border-2 border-[#20B5A7]/35 bg-[#F4FBF9] p-4 space-y-3.5">
          <div className="space-y-1">
            <div className="text-sm sm:text-base font-extrabold text-[#116E67]">
              Что нужно сделать дальше — прочитай перед нажатием кнопок:
            </div>
            <ol className="space-y-1.5 text-xs sm:text-sm text-[#263D45] font-semibold">
              {whatToDoBeforeLink.map((stepText, idx) => (
                <li key={stepText} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-md bg-[#20B5A7] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="leading-snug">{stepText}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-wrap items-stretch gap-3 pt-1">
            {(onOpenInstructionGuide || (guideSteps && guideSteps.length > 0)) && (
              <button
                type="button"
                data-testid={`guide-btn-${promptKey}`}
                onClick={() => {
                  soundFx.playClick();
                  if (onOpenInstructionGuide) {
                    onOpenInstructionGuide();
                  } else {
                    setGuideOpen((prev) => !prev);
                  }
                }}
                className="min-h-[50px] px-5 py-3 rounded-xl border-2 border-[#6E52B8] bg-white hover:bg-[#F5F2FC] text-sm font-extrabold text-[#4B3687] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 shrink-0 text-[#6E52B8]" aria-hidden="true" />
                <span>{guideOpen && !onOpenInstructionGuide ? 'Скрыть инструкцию' : instructionButtonLabel}</span>
              </button>
            )}

            <a
              href={flowUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`open-flow-btn-${promptKey}`}
              onClick={() => soundFx.playClick()}
              className="min-h-[50px] px-5 py-3 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-xs"
            >
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{flowButtonLabel}</span>
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>

            {showPhotoroom && (
              <a
                href={PHOTOROOM_REMOVER_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`open-photoroom-btn-${promptKey}`}
                onClick={() => soundFx.playClick()}
                className="min-h-[50px] px-5 py-3 rounded-xl bg-[#6E52B8] hover:bg-[#5B41A1] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-xs"
              >
                <Eraser className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{photoroomButtonLabel}</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>
            )}

            {onOpenBuiltInRemover && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onOpenBuiltInRemover();
                }}
                className="min-h-[50px] px-4 py-2.5 rounded-xl border border-[#9679DD]/50 bg-white hover:bg-[#F5F2FC] text-xs sm:text-sm font-extrabold text-[#4B3687] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Eraser className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Убрать белый фон в студии</span>
              </button>
            )}
          </div>

          {guideOpen && guideSteps && guideSteps.length > 0 && (
            <div
              data-testid={`guide-steps-${promptKey}`}
              className="rounded-xl border border-[#9679DD]/35 bg-white p-3.5 space-y-2"
            >
              <div className="text-xs sm:text-sm font-extrabold text-[#4B3687]">
                Подробная инструкция:
              </div>
              <ol className="space-y-1.5 text-xs sm:text-sm text-[#263D45] leading-snug list-decimal pl-5">
                {guideSteps.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* 4. AI Assistant Quality Self-Check */}
      {aiQualityChecks && aiQualityChecks.length > 0 && (
        <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 space-y-2">
          <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
            Нейросеть — твой помощник, а главный в игре — ты! Проверь готовую картинку:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {aiQualityChecks.map((checkLabel, idx) => {
              const checked = aiConfirmedInProject || aiCheckedItems.includes(idx);
              return (
                <button
                  key={checkLabel}
                  type="button"
                  onClick={() => toggleAiItem(idx)}
                  className={`min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-[#168E86] shrink-0" aria-hidden="true" />
                  ) : (
                    <Square className="w-4 h-4 text-[#8DA2A6] shrink-0" aria-hidden="true" />
                  )}
                  <span className="leading-snug">{checkLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {extraBottomSlot}
    </div>
  );
}
