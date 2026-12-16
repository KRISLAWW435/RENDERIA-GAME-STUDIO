import { useMemo, useState, type ClipboardEvent } from 'react';
import { AlignLeft, Layers, Sparkles } from 'lucide-react';
import {
  PROMPT_ROLE_THEMES,
  analyzeLesson3PromptAnatomy,
  getPromptFormulaOverview,
  splitPromptKeywords,
  type PromptAnatomyKind,
  type PromptAnatomySegment,
} from '../../../utils/promptAnatomy';
import { soundFx } from '../../../utils/soundFx';

export interface VisualPromptAnatomyBoxProps {
  promptText: string;
  kind: PromptAnatomyKind;
  testId?: string;
  defaultViewMode?: 'blocks' | 'inline';
}

function HighlightedPromptText({
  text,
  highlightClassName,
}: {
  text: string;
  highlightClassName?: string;
}) {
  const tokens = useMemo(() => splitPromptKeywords(text), [text]);
  return (
    <>
      {tokens.map((tok, idx) =>
        tok.highlighted ? (
          <mark
            key={`${idx}-${tok.text}`}
            className={
              highlightClassName ||
              'bg-[#FEF3C7]/75 text-[#1E2E35] font-bold rounded-xs px-0.5'
            }
          >
            {tok.text}
          </mark>
        ) : (
          <span key={`${idx}-${tok.text}`}>{tok.text}</span>
        ),
      )}
    </>
  );
}

export function VisualPromptAnatomyBox({
  promptText,
  kind,
  testId,
  defaultViewMode = 'blocks',
}: VisualPromptAnatomyBoxProps) {
  const [viewMode, setViewMode] = useState<'blocks' | 'inline'>(defaultViewMode);
  const [focusedSegmentId, setFocusedSegmentId] = useState<string | null>(null);

  const segments = useMemo(
    () => analyzeLesson3PromptAnatomy(promptText, kind),
    [promptText, kind],
  );
  const formulaOverview = useMemo(() => getPromptFormulaOverview(kind), [kind]);

  const focusedSegment: PromptAnatomySegment | undefined = useMemo(
    () => segments.find((s) => s.id === focusedSegmentId),
    [segments, focusedSegmentId],
  );

  // Normalize block-level newlines when copying manually so Ctrl+C produces clean single-paragraph prompt text
  const handleManualCopy = (e: ClipboardEvent<HTMLDivElement>) => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return;
    const rawSelected = selection.toString();
    if (!rawSelected.trim()) return;
    const cleaned = rawSelected
      .split(/\r?\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join(' ');
    if (cleaned) {
      e.preventDefault();
      e.clipboardData.setData('text/plain', cleaned);
    }
  };

  if (segments.length === 0) {
    return (
      <div
        data-testid={testId}
        className="rounded-xl bg-white border border-[#DFE9E7] p-3 text-xs sm:text-sm font-medium text-[#263D45] leading-relaxed whitespace-pre-wrap select-all"
      >
        {promptText}
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid={`visual-prompt-anatomy-${kind}`}>
      {/* Non-copyable Educational Toolbar & Formula Map */}
      <div className="select-none rounded-xl border border-[#DFE9E7] bg-white p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#355059] leading-snug">
            {formulaOverview}
          </div>

          <div
            role="group"
            aria-label="Режим показа промпта"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F2F7F6] border border-[#DFE9E7] shrink-0"
          >
            <button
              type="button"
              data-testid={`prompt-view-blocks-${kind}`}
              onClick={() => {
                soundFx.playClick();
                setViewMode('blocks');
              }}
              className={`min-h-[30px] px-2.5 py-1 rounded-md text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                viewMode === 'blocks'
                  ? 'bg-white text-[#116E67] shadow-2xs'
                  : 'text-[#52696E] hover:text-[#1E2E35]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>По частям</span>
            </button>

            <button
              type="button"
              data-testid={`prompt-view-inline-${kind}`}
              onClick={() => {
                soundFx.playClick();
                setViewMode('inline');
              }}
              className={`min-h-[30px] px-2.5 py-1 rounded-md text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                viewMode === 'inline'
                  ? 'bg-white text-[#116E67] shadow-2xs'
                  : 'text-[#52696E] hover:text-[#1E2E35]'
              }`}
            >
              <AlignLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Целым текстом</span>
            </button>
          </div>
        </div>

        {/* Interactive Formula Navigation (click a part to spotlight its words & purpose) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {segments.map((seg, idx) => {
            const theme = PROMPT_ROLE_THEMES[seg.role];
            const isFocused = focusedSegmentId === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
                data-testid={`prompt-formula-btn-${kind}-${idx}`}
                onClick={() => {
                  soundFx.playClick();
                  setFocusedSegmentId((prev) => (prev === seg.id ? null : seg.id));
                }}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  isFocused
                    ? theme.formulaActiveClass
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-xs shrink-0 ${
                    isFocused ? 'bg-white' : theme.swatchClass
                  }`}
                  aria-hidden="true"
                />
                <span className="tabular-nums">{idx + 1}.</span>
                <span>{seg.roleLabel}</span>
              </button>
            );
          })}
          {focusedSegmentId && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setFocusedSegmentId(null);
              }}
              className="min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-bold text-[#667D82] hover:text-[#1E2E35] cursor-pointer whitespace-nowrap"
            >
              Показать все
            </button>
          )}
        </div>
      </div>

      {/* Prompt Text Area: Copy-safe! Labels & explanations have select-none */}
      {viewMode === 'blocks' ? (
        <div
          data-testid={testId}
          onCopy={handleManualCopy}
          className="space-y-2.5"
        >
          {segments.map((seg, idx) => {
            const theme = PROMPT_ROLE_THEMES[seg.role];
            const isFocused = focusedSegmentId === seg.id;
            const dimmed = Boolean(focusedSegmentId) && !isFocused;
            return (
              <div
                key={seg.id}
                onClick={() =>
                  setFocusedSegmentId((prev) => (prev === seg.id ? null : seg.id))
                }
                className={`rounded-xl border p-3 sm:p-3.5 transition-opacity ${
                  theme.cardBgClass
                } ${isFocused ? theme.activeRingClass : theme.cardBorderClass} ${
                  dimmed ? 'opacity-55' : 'opacity-100'
                }`}
              >
                {/* Educational label & "Why?" — excluded from selection/copy */}
                <div className="select-none space-y-0.5 mb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className={`text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 ${theme.labelTextClass}`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-xs shrink-0 ${theme.swatchClass}`}
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">{idx + 1}.</span>
                      <span>{seg.roleLabel}</span>
                    </div>
                  </div>
                  <p className="text-xs text-[#384E57] leading-snug">
                    <span className="font-bold">Зачем пишем так:</span> {seg.whyText}
                  </p>
                </div>

                {/* Pure prompt text — selectable and clean */}
                <div className="select-text rounded-lg bg-white/90 border border-black/5 px-3 py-2 text-xs sm:text-sm font-medium text-[#1E2E35] leading-relaxed">
                  <HighlightedPromptText text={seg.text} />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div
            data-testid={testId}
            onCopy={handleManualCopy}
            className="select-text rounded-xl bg-white border border-[#DFE9E7] p-3.5 text-xs sm:text-sm font-medium text-[#1E2E35] leading-[1.85]"
          >
            {segments.map((seg, idx) => {
              const theme = PROMPT_ROLE_THEMES[seg.role];
              const isFocused = focusedSegmentId === seg.id;
              const dimmed = Boolean(focusedSegmentId) && !isFocused;
              return (
                <span key={seg.id}>
                  {idx > 0 && ' '}
                  <span
                    onClick={() =>
                      setFocusedSegmentId((prev) => (prev === seg.id ? null : seg.id))
                    }
                    className={`rounded-md px-1 py-0.5 cursor-pointer transition-opacity underline decoration-2 underline-offset-4 ${
                      theme.inlineBgClass
                    } ${theme.inlineUnderlineClass} ${dimmed ? 'opacity-45' : 'opacity-100'}`}
                  >
                    <HighlightedPromptText
                      text={seg.text}
                      highlightClassName="bg-white/80 text-[#1E2E35] font-extrabold rounded-xs px-0.5"
                    />
                  </span>
                </span>
              );
            })}
          </div>

          {focusedSegment && (
            <div
              className={`select-none rounded-xl border p-3 text-xs sm:text-sm space-y-0.5 ${PROMPT_ROLE_THEMES[focusedSegment.role].cardBgClass} ${PROMPT_ROLE_THEMES[focusedSegment.role].cardBorderClass}`}
            >
              <div
                className={`font-extrabold ${PROMPT_ROLE_THEMES[focusedSegment.role].labelTextClass}`}
              >
                {focusedSegment.roleLabel}
              </div>
              <div className="text-[#263D45] leading-snug">
                <span className="font-bold">Зачем пишем так:</span> {focusedSegment.whyText}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Clear reassurance that copying never grabs helper labels */}
      <div className="select-none flex items-center gap-1.5 text-[11px] font-semibold text-[#4C656C]">
        <Sparkles className="w-3.5 h-3.5 text-[#168E86] shrink-0" aria-hidden="true" />
        <span>
          Цветные блоки и пояснения помогают быстрее разобраться — при копировании в буфер попадает только чистый текст промпта.
        </span>
      </div>
    </div>
  );
}
