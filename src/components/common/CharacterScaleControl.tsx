import { Maximize2, RotateCcw } from 'lucide-react';
import { soundFx } from '../../utils/soundFx';

export const CHARACTER_SCALE_MIN_PCT = 70;
export const CHARACTER_SCALE_MAX_PCT = 140;
export const CHARACTER_SCALE_STEP_PCT = 5;
export const CHARACTER_SCALE_DEFAULT = 1;

export function clampCharacterScale(scale: number): number {
  const safe = Number.isFinite(scale) ? scale : CHARACTER_SCALE_DEFAULT;
  return Math.max(
    CHARACTER_SCALE_MIN_PCT / 100,
    Math.min(CHARACTER_SCALE_MAX_PCT / 100, Math.round(safe * 100) / 100),
  );
}

interface CharacterScaleControlProps {
  scale: number;
  onChangeScale: (nextScale: number) => void;
  className?: string;
}

export function CharacterScaleControl({
  scale,
  onChangeScale,
  className = '',
}: CharacterScaleControlProps) {
  const clampedScale = clampCharacterScale(scale);
  const percent = Math.round(clampedScale * 100);
  const isDefault = percent === 100;

  return (
    <div
      data-testid="character-scale-control"
      className={`p-3.5 sm:p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2.5 ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/30 flex items-center justify-center shrink-0">
            <Maximize2 className="w-3.5 h-3.5 text-[#168E86]" />
          </div>
          <span className="font-display font-extrabold text-sm text-[#263D45]">
            Размер героя в игре
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            data-testid="character-scale-value"
            className="px-2.5 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/35 text-xs font-extrabold text-[#168E86] tabular-nums"
          >
            {percent}%
          </span>
          <button
            type="button"
            data-testid="character-scale-reset"
            disabled={isDefault}
            onClick={() => {
              soundFx.playClick();
              onChangeScale(CHARACTER_SCALE_DEFAULT);
            }}
            className="min-h-[32px] px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-3 h-3 text-[#168E86]" />
            <span>Сбросить размер</span>
          </button>
        </div>
      </div>

      <p className="text-xs text-[#667D82] leading-relaxed">
        Сделай героя немного меньше или больше. Посмотри, как он помещается на игровой площадке и платформе.
      </p>

      <div className="space-y-1">
        <input
          type="range"
          data-testid="character-scale-slider"
          aria-label="Размер героя в игре"
          min={CHARACTER_SCALE_MIN_PCT}
          max={CHARACTER_SCALE_MAX_PCT}
          step={CHARACTER_SCALE_STEP_PCT}
          value={percent}
          onChange={(e) => {
            const nextPct = Math.max(
              CHARACTER_SCALE_MIN_PCT,
              Math.min(CHARACTER_SCALE_MAX_PCT, Number(e.target.value)),
            );
            onChangeScale(Math.round(nextPct) / 100);
          }}
          className="w-full accent-[#20B5A7] cursor-pointer"
        />
        <div className="flex items-center justify-between text-[11px] font-semibold text-[#667D82] tabular-nums">
          <span>70% (меньше)</span>
          <span>100%</span>
          <span>140% (больше)</span>
        </div>
      </div>
    </div>
  );
}
