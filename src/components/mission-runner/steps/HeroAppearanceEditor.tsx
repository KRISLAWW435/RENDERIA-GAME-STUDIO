import { useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2 } from 'lucide-react';
import type { HeroAgeFeel, HeroAppearanceConfig, HeroGenderOption } from '../../../types/project';
import {
  HERO_ACCESSORY_OPTIONS,
  HERO_AGE_OPTIONS,
  HERO_CLOTHING_OPTIONS,
  HERO_COLOR_SWATCHES,
  HERO_CREATURE_TYPES,
  HERO_FACE_FEATURE_OPTIONS,
  HERO_GENDER_OPTIONS,
  HERO_HAIR_OR_HEAD_HUMAN_OPTIONS,
  HERO_HAIR_OR_HEAD_NONHUMAN_OPTIONS,
  HERO_MOOD_OPTIONS,
  HERO_ROLE_PRESETS,
  HERO_STANDOUT_OPTIONS,
  formatPaletteText,
  isHumanoidCreatureType,
} from '../../../utils/heroPromptBuilder';
import {
  validateHeroPart1,
  validateHeroPart2,
  validateHeroPart3,
} from '../../../utils/gameBriefValidation';
import { soundFx } from '../../../utils/soundFx';

interface HeroAppearanceEditorProps {
  appearance: HeroAppearanceConfig;
  heroIdeaText: string;
  onChangeHeroIdeaText?: (val: string) => void;
  onChange: (next: HeroAppearanceConfig) => void;
  onSaved?: () => void;
  compact?: boolean;
}

export function HeroAppearanceEditor({
  appearance,
  heroIdeaText,
  onChangeHeroIdeaText,
  onChange,
  onSaved,
  compact = false,
}: HeroAppearanceEditorProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [errorItems, setErrorItems] = useState<string[]>([]);
  const [savedNotice, setSavedNotice] = useState(false);

  const part1Check = validateHeroPart1(appearance);
  const part2Check = validateHeroPart2(appearance);
  const part3Check = validateHeroPart3(appearance);

  const humanoid = isHumanoidCreatureType(
    appearance.creatureType === 'Свой вариант'
      ? appearance.customCreatureType || ''
      : appearance.creatureType,
  );
  const headOptions = humanoid
    ? HERO_HAIR_OR_HEAD_HUMAN_OPTIONS
    : HERO_HAIR_OR_HEAD_NONHUMAN_OPTIONS;

  const patch = (partial: Partial<HeroAppearanceConfig>) => {
    const prevHumanoid = isHumanoidCreatureType(
      appearance.creatureType === 'Свой вариант'
        ? appearance.customCreatureType || ''
        : appearance.creatureType,
    );
    const next: HeroAppearanceConfig = { ...appearance, ...partial };
    const nextHumanoid = isHumanoidCreatureType(
      next.creatureType === 'Свой вариант' ? next.customCreatureType || '' : next.creatureType,
    );
    if (partial.creatureType !== undefined && !nextHumanoid) {
      next.genderOption = '';
    }
    if (partial.creatureType !== undefined && prevHumanoid !== nextHumanoid) {
      const targetList = nextHumanoid
        ? HERO_HAIR_OR_HEAD_HUMAN_OPTIONS
        : HERO_HAIR_OR_HEAD_NONHUMAN_OPTIONS;
      if (next.hairOrHead && next.hairOrHead !== 'Свой вариант' && !targetList.includes(next.hairOrHead)) {
        next.hairOrHead = '';
        next.customHairOrHead = '';
      }
    }
    if (partial.primaryColor !== undefined || partial.secondaryColor !== undefined) {
      next.palette = formatPaletteText(next.primaryColor, next.secondaryColor);
    }
    setErrorItems([]);
    setSavedNotice(false);
    onChange(next);
  };

  const handleStepForward = () => {
    if (step === 1) {
      if (!part1Check.isValid) {
        soundFx.playError();
        setErrorItems(part1Check.missingItems);
        return;
      }
      soundFx.playClick();
      setErrorItems([]);
      setSavedNotice(false);
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!part2Check.isValid) {
        soundFx.playError();
        setErrorItems(part2Check.missingItems);
        return;
      }
      soundFx.playClick();
      setErrorItems([]);
      setSavedNotice(false);
      setStep(3);
      return;
    }

    if (!part3Check.isValid) {
      soundFx.playError();
      setErrorItems(part3Check.missingItems);
      return;
    }
    soundFx.playSuccess();
    setErrorItems([]);
    setSavedNotice(true);
    onChange({ ...appearance });
    onSaved?.();
  };

  return (
    <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-extrabold text-[#263D45]">
            Внешность и образ героя (попадает в промпт и мудборд)
          </div>
          {!compact && (
            <p className="text-[11px] text-[#667D82]">
              Выбери только те детали, которые хочешь видеть у персонажа — пустые поля не попадут в промпт.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([1, 2, 3] as const).map((s) => {
            const done = s === 1 ? part1Check.isValid : s === 2 ? part2Check.isValid : part3Check.isValid;
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setErrorItems([]);
                  setSavedNotice(false);
                  setStep(s);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1 ${
                  step === s
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : done
                      ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#168E86]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                }`}
              >
                {done && step !== s && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                <span>
                  {s === 1 ? '1. Кто это и роль' : s === 2 ? '2. Лицо, причёска и одежда' : '3. Цвета и характер'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {onChangeHeroIdeaText && (
        <div>
          <label className="block text-[11px] font-bold text-[#667D82] mb-1">
            Короткое имя или описание героя (не зависит от выбранного мира):
          </label>
          <input
            type="text"
            value={heroIdeaText}
            onChange={(e) => onChangeHeroIdeaText(e.target.value)}
            placeholder="Например: лисёнок-астронавт или отважная исследовательница Мия"
            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-xs font-semibold text-[#263D45]"
          />
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3 text-xs">
          <div>
            <div className="font-bold text-[#667D82] mb-1.5">Тип существа:</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {HERO_CREATURE_TYPES.map((opt) => {
                const active = appearance.creatureType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patch({ creatureType: active ? '' : opt.id });
                    }}
                    className={`p-2 rounded-xl border text-left flex items-center gap-2 font-bold cursor-pointer ${
                      active
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    <span className="text-base">{opt.glyph}</span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            {appearance.creatureType === 'Свой вариант' && (
              <input
                type="text"
                value={appearance.customCreatureType || ''}
                onChange={(e) => patch({ customCreatureType: e.target.value })}
                placeholder="Напиши, кто это (например: звёздный дракончик или эльф-механик)"
                className="mt-2 w-full px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
              />
            )}
          </div>

          {humanoid && (
            <div className="p-3 rounded-xl bg-[#F8F5FD] border border-[#9679DD]/35 space-y-1.5">
              <div className="font-bold text-[#6E52B8]">
                Пол / образ человеческого персонажа:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {HERO_GENDER_OPTIONS.map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patch({ genderOption: g.id as HeroGenderOption });
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer ${
                      (appearance.genderOption || '') === g.id
                        ? 'bg-[#9679DD] border-[#9679DD] text-white'
                        : 'bg-white border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="font-bold text-[#667D82] mb-1.5">Возраст / ощущение героя (по желанию):</div>
            <div className="flex flex-wrap gap-1.5">
              {HERO_AGE_OPTIONS.map((age) => (
                <button
                  key={age.label}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    patch({ ageFeel: age.id as HeroAgeFeel });
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer ${
                    (appearance.ageFeel || '') === age.id
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {age.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="font-bold text-[#667D82] mb-1.5">Роль и характер в игре:</div>
            <div className="flex flex-wrap gap-1.5">
              {HERO_ROLE_PRESETS.map((r) => {
                const active = appearance.roleTrait === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patch({ roleTrait: active ? '' : r });
                    }}
                    className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                      active
                        ? 'bg-[#9679DD] border-[#9679DD] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
            {appearance.roleTrait === 'Свой вариант' && (
              <input
                type="text"
                value={appearance.customRole || ''}
                onChange={(e) => patch({ customRole: e.target.value })}
                placeholder="Например: изобретатель летающих ботинок"
                className="mt-2 w-full px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
              />
            )}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3 text-xs">
          <div>
            <div className="font-bold text-[#667D82] mb-1.5">Черты лица и глаза (можно несколько):</div>
            <div className="flex flex-wrap gap-1.5">
              {HERO_FACE_FEATURE_OPTIONS.map((f) => {
                const active = appearance.faceFeatures.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      const next = active
                        ? appearance.faceFeatures.filter((x) => x !== f)
                        : [...appearance.faceFeatures, f];
                      patch({ faceFeatures: next });
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer inline-flex items-center gap-1 ${
                      active
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    <span>{f}</span>
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={appearance.customFaceFeature || ''}
              onChange={(e) => patch({ customFaceFeature: e.target.value })}
              placeholder="Своя черта лица или взгляда (например: хитрая ухмылка и шрам на щеке)..."
              className="mt-2 w-full px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
            />
          </div>

          <div>
            <div className="font-bold text-[#667D82] mb-1.5">
              {humanoid ? 'Причёска или головной убор:' : 'Голова, ушки или антенны:'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {headOptions.map((h) => {
                const active = appearance.hairOrHead === h;
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patch({ hairOrHead: active ? '' : h });
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer ${
                      active
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {h}
                  </button>
                );
              })}
            </div>
            {appearance.hairOrHead === 'Свой вариант' && (
              <input
                type="text"
                value={appearance.customHairOrHead || ''}
                onChange={(e) => patch({ customHairOrHead: e.target.value })}
                placeholder="Опиши причёску, шляпу или шлем..."
                className="mt-2 w-full px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
              />
            )}
          </div>

          <div>
            <div className="font-bold text-[#667D82] mb-1.5">Одежда или корпус:</div>
            <div className="flex flex-wrap gap-1.5">
              {HERO_CLOTHING_OPTIONS.map((cl) => {
                const active = appearance.clothing === cl;
                return (
                  <button
                    key={cl}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patch({ clothing: active ? '' : cl });
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer ${
                      active
                        ? 'bg-[#9679DD] border-[#9679DD] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {cl}
                  </button>
                );
              })}
            </div>
            {appearance.clothing === 'Свой вариант' && (
              <input
                type="text"
                value={appearance.customClothing || ''}
                onChange={(e) => patch({ customClothing: e.target.value })}
                placeholder="Например: ярко-жёлтый дождевик и резиновые сапоги..."
                className="mt-2 w-full px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
              />
            )}
          </div>

          <div>
            <div className="font-bold text-[#667D82] mb-1.5">Аксессуары (можно несколько):</div>
            <div className="flex flex-wrap gap-1.5">
              {HERO_ACCESSORY_OPTIONS.map((acc) => {
                const active = appearance.accessories.includes(acc);
                return (
                  <button
                    key={acc}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      const next = active
                        ? appearance.accessories.filter((a) => a !== acc)
                        : [...appearance.accessories, acc];
                      patch({ accessories: next });
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer inline-flex items-center gap-1 ${
                      active
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    <span>{acc}</span>
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={appearance.customAccessories || ''}
              onChange={(e) => patch({ customAccessories: e.target.value })}
              placeholder="Или допиши аксессуар вручную..."
              className="mt-2 w-full px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
            />
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="font-bold text-[#667D82] mb-1.5">Главный цвет:</div>
              <div className="flex flex-wrap gap-1.5">
                {HERO_COLOR_SWATCHES.map((sw) => {
                  const active = appearance.primaryColor.toUpperCase() === sw.hex.toUpperCase();
                  return (
                    <button
                      key={`p-${sw.hex}`}
                      type="button"
                      title={sw.name}
                      onClick={() => {
                        soundFx.playClick();
                        patch({ primaryColor: sw.hex });
                      }}
                      style={{ backgroundColor: sw.hex }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        active ? 'border-[#263D45] scale-110 ring-2 ring-[#20B5A7]/40' : 'border-[#DFE9E7]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
            <div>
              <div className="font-bold text-[#667D82] mb-1.5">Дополнительный цвет:</div>
              <div className="flex flex-wrap gap-1.5">
                {HERO_COLOR_SWATCHES.map((sw) => {
                  const active = appearance.secondaryColor.toUpperCase() === sw.hex.toUpperCase();
                  return (
                    <button
                      key={`s-${sw.hex}`}
                      type="button"
                      title={sw.name}
                      onClick={() => {
                        soundFx.playClick();
                        patch({ secondaryColor: sw.hex });
                      }}
                      style={{ backgroundColor: sw.hex }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        active ? 'border-[#263D45] scale-110 ring-2 ring-[#9679DD]/40' : 'border-[#DFE9E7]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <input
            type="text"
            value={appearance.palette}
            onChange={(e) => patch({ palette: e.target.value })}
            placeholder="Палитра словами (например: бирюзовый, белый и золотой)"
            className="w-full px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
          />

          <div>
            <div className="font-bold text-[#667D82] mb-1.5">Главная заметная деталь силуэта:</div>
            <div className="flex flex-wrap gap-1.5">
              {HERO_STANDOUT_OPTIONS.map((st) => {
                const active = appearance.standoutDetail === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patch({ standoutDetail: active ? '' : st });
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border font-bold cursor-pointer ${
                      active
                        ? 'bg-[#9679DD] border-[#9679DD] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
            {appearance.standoutDetail === 'Свой вариант' && (
              <input
                type="text"
                value={appearance.customStandoutDetail || ''}
                onChange={(e) => patch({ customStandoutDetail: e.target.value })}
                placeholder="Например: светящиеся крылья бабочки"
                className="mt-2 w-full px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
              />
            )}
          </div>

          <div>
            <div className="font-bold text-[#667D82] mb-1.5">Настроение и мимика:</div>
            <div className="flex flex-wrap gap-1.5">
              {HERO_MOOD_OPTIONS.map((m) => {
                const active = appearance.moodExpression === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patch({ moodExpression: active ? '' : m });
                    }}
                    className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                      active
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="font-bold text-[#667D82] mb-1">Особые заметки о герое (необязательно):</div>
            <input
              type="text"
              value={appearance.customNotes || ''}
              onChange={(e) => patch({ customNotes: e.target.value })}
              placeholder="Например: держит в руке звёздный фонарик, на шапке маленький значок"
              className="w-full px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs"
            />
          </div>
        </div>
      )}

      {errorItems.length > 0 && (
        <div className="rounded-xl bg-[#FFF4F1] border border-[#E05232]/40 p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#B54325]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Чтобы перейти дальше, заполни в этом блоке:</span>
          </div>
          <ul className="list-disc pl-5 text-xs text-[#7E2D18] space-y-0.5">
            {errorItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {savedNotice && (
        <div className="rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 p-3 flex items-center gap-2 text-xs font-bold text-[#168E86]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Образ героя сохранён в паспорте и мудборде!</span>
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2.5 border-t border-[#EDF3F2]">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setErrorItems([]);
              setSavedNotice(false);
              setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1));
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EDF3F2] text-xs font-bold text-[#4C656C] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Назад</span>
          </button>
        ) : (
          <span className="text-[11px] text-[#667D82]">
            Часть {step} из 3 · выбери карточки и нажми кнопку справа
          </span>
        )}

        <button
          type="button"
          onClick={handleStepForward}
          className="btn-game btn-game-primary w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>
            {step === 1
              ? 'Дальше к деталям'
              : step === 2
                ? 'Дальше к цветам и характеру'
                : 'Сохранить образ героя'}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </div>
  );
}
