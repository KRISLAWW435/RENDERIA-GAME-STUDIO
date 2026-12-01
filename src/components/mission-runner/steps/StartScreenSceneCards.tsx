import { useRef, useState } from 'react';
import { CheckCircle2, Pencil } from 'lucide-react';
import type { SceneCardCategoryId } from '../../../types/project';
import type {
  CreatureAwareSceneCardGroups,
  SceneCardOptionItem,
} from '../../../utils/heroPromptBuilder';
import { soundFx } from '../../../utils/soundFx';
import { SpriteImage } from '../../common/SpriteImage';

interface StartScreenSceneCardsProps {
  groups: CreatureAwareSceneCardGroups;
  creatureType?: string;
  world?: string;
  values: Record<SceneCardCategoryId, string>;
  customInputs: Partial<Record<SceneCardCategoryId, string>>;
  onSelectValue: (category: SceneCardCategoryId, value: string) => void;
  onChangeCustomInput: (category: SceneCardCategoryId, text: string) => void;
}

const CATEGORY_META: Array<{
  key: SceneCardCategoryId;
  number: number;
  question: string;
  placeholder: string;
}> = [
  {
    key: 'action',
    number: 1,
    question: 'Что делает герой?',
    placeholder: 'Например: перепрыгивает светящийся ручей на старте',
  },
  {
    key: 'pose',
    number: 2,
    question: 'Какая у него поза?',
    placeholder: 'Например: присел перед рывком, шарф развевается',
  },
  {
    key: 'gaze',
    number: 3,
    question: 'Куда он смотрит?',
    placeholder: 'Например: оглядывается на игрока с хитрой улыбкой',
  },
  {
    key: 'emotion',
    number: 4,
    question: 'Какая у него эмоция?',
    placeholder: 'Например: решительный восторг и готовность к тайне',
  },
  {
    key: 'interaction',
    number: 5,
    question: 'С чем он взаимодействует в сцене?',
    placeholder: 'Например: держит светящийся компас у входа в портал',
  },
];

type CreatureKind = 'bird' | 'robot' | 'animal' | 'fantasy' | 'human';

function detectCreatureKind(creatureType = ''): CreatureKind {
  const norm = creatureType.trim().toLowerCase();
  if (
    norm.includes('птиц') ||
    norm.includes('крыл') ||
    norm.includes('сокол') ||
    norm.includes('орёл') ||
    norm.includes('орел') ||
    norm.includes('сова') ||
    norm.includes('ворон') ||
    norm.includes('пегас') ||
    norm.includes('дракон') ||
    norm.includes('фея') ||
    norm.includes('летуч')
  ) {
    return 'bird';
  }
  if (
    norm.includes('робот') ||
    norm.includes('дрон') ||
    norm.includes('андроид') ||
    norm.includes('киборг')
  ) {
    return 'robot';
  }
  if (
    norm.includes('животн') ||
    norm.includes('звер') ||
    norm.includes('лис') ||
    norm.includes('кот') ||
    norm.includes('волк') ||
    norm.includes('пёс') ||
    norm.includes('пес') ||
    norm.includes('соб') ||
    norm.includes('медве') ||
    norm.includes('кролик') ||
    norm.includes('заяц')
  ) {
    return 'animal';
  }
  if (
    norm.includes('сказоч') ||
    norm.includes('волшеб') ||
    norm.includes('эльф') ||
    norm.includes('маг') ||
    norm.includes('фантастич') ||
    norm.includes('существ') ||
    norm.includes('единорог')
  ) {
    return 'fantasy';
  }
  return 'human';
}

function resolveSceneSpriteKey(
  variant: SceneCardOptionItem['iconVariant'],
  creatureKind: CreatureKind,
  cardIndex: number,
): string {
  switch (variant) {
    case 'walk':
      if (creatureKind === 'animal') return 'scene-animal-run';
      if (creatureKind === 'robot') return 'scene-robot-dash';
      if (creatureKind === 'bird') return 'scene-fantasy-hover';
      if (creatureKind === 'fantasy') return 'scene-fantasy-hover';
      return 'scene-human-run';

    case 'jump':
      if (creatureKind === 'animal') return 'scene-animal-jump';
      if (creatureKind === 'robot') return 'scene-robot-hover';
      if (creatureKind === 'bird') return 'scene-fantasy-wings';
      return 'scene-human-jump';

    case 'hover':
      if (creatureKind === 'robot') return 'scene-robot-hover';
      if (creatureKind === 'bird') return 'scene-fantasy-hover';
      if (creatureKind === 'animal') return 'scene-animal-jump';
      if (creatureKind === 'fantasy') return 'scene-fantasy-wings';
      return 'scene-fantasy-hover';

    case 'scan':
    case 'look-world':
      if (creatureKind === 'robot') return 'scene-robot-scan';
      if (creatureKind === 'animal') return 'scene-animal-ready';
      return 'scene-human-gaze-horizon';

    case 'ready-pose':
      if (creatureKind === 'animal') return 'scene-animal-ready';
      if (creatureKind === 'robot') return 'scene-robot-scan';
      if (creatureKind === 'bird') return 'scene-fantasy-wings';
      if (creatureKind === 'fantasy') return cardIndex > 0 ? 'scene-fantasy-hover' : 'scene-human-ready';
      return 'scene-human-ready';

    case 'paws-pose':
      return 'scene-animal-ready';

    case 'wings-pose':
      return 'scene-fantasy-wings';

    case 'dynamic-pose':
      if (creatureKind === 'animal') return 'scene-animal-run';
      if (creatureKind === 'robot') return 'scene-robot-dash';
      if (creatureKind === 'bird') return 'scene-fantasy-wings';
      if (creatureKind === 'fantasy') return 'scene-fantasy-hover';
      return 'scene-human-run';

    case 'hero-3q':
      if (creatureKind === 'animal') return 'scene-animal-ready';
      if (creatureKind === 'robot') return 'scene-robot-hover';
      if (creatureKind === 'bird') return 'scene-fantasy-hover';
      return 'scene-human-gaze-player';

    case 'gaze-player':
      return 'scene-human-gaze-player';

    case 'gaze-horizon':
      if (creatureKind === 'robot') return 'scene-robot-scan';
      return 'scene-human-gaze-horizon';

    case 'gaze-target':
      return 'scene-gaze-target';

    case 'emotion-joy':
      return 'scene-emotion-joy';

    case 'emotion-brave':
      return 'scene-emotion-brave';

    case 'emotion-curious':
      return 'scene-emotion-curious';

    case 'emotion-calm':
      return 'scene-emotion-calm';

    case 'env-artifact':
      return 'scene-env-artifact';

    case 'env-portal':
      return 'scene-env-portal';

    case 'env-arch':
      return 'scene-env-arch';

    case 'env-particles':
      return 'scene-env-particles';

    default:
      return 'scene-human-ready';
  }
}

export function StartScreenSceneCards({
  groups,
  creatureType = '',
  values,
  customInputs,
  onSelectValue,
  onChangeCustomInput,
}: StartScreenSceneCardsProps) {
  const creatureKind = detectCreatureKind(creatureType);
  const [openCustomCats, setOpenCustomCats] = useState<Partial<Record<SceneCardCategoryId, boolean>>>(
    {},
  );
  const customInputRefs = useRef<Partial<Record<SceneCardCategoryId, HTMLInputElement | null>>>({});

  return (
    <div className="space-y-4">
      {CATEGORY_META.map((cat) => {
        const cards = groups[cat.key];
        const currentVal = values[cat.key] || '';
        const customText = customInputs[cat.key] ?? '';
        const matchesPreset = cards.some((c) => c.value === currentVal);
        const customSelected = Boolean(
          openCustomCats[cat.key] || (!matchesPreset && (currentVal.trim() !== '' || customInputs[cat.key] !== undefined)),
        );

        return (
          <div
            key={cat.key}
            className="p-3.5 sm:p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                {cat.number}. {cat.question}
              </div>
              {currentVal.trim() && (
                <span className="text-[11px] font-semibold text-[#168E86] leading-snug max-w-full sm:max-w-[65%]">
                  Выбрано: {currentVal}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {cards.map((card, cardIdx) => {
                const active = !openCustomCats[cat.key] && currentVal === card.value;
                const spriteKey = resolveSceneSpriteKey(card.iconVariant, creatureKind, cardIdx);

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setOpenCustomCats((prev) => ({ ...prev, [cat.key]: false }));
                      onSelectValue(cat.key, card.value);
                    }}
                    className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-2.5 ${
                      active
                        ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25 shadow-xs'
                        : 'bg-white border-[#DFE9E7] hover:border-[#20B5A7]'
                    }`}
                  >
                    <div
                      className={`w-full aspect-[16/9] rounded-xl overflow-hidden border relative bg-[#1D3239] ${
                        active ? 'border-[#20B5A7]' : 'border-[#DFE9E7]'
                      }`}
                    >
                      <SpriteImage
                        spriteKey={spriteKey}
                        alt={card.shortLabel}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 px-0.5 pb-0.5 space-y-1">
                      <div className="text-xs font-extrabold text-[#263D45] leading-snug flex items-start justify-between gap-1.5">
                        <span>{card.shortLabel}</span>
                        {active && (
                          <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
                        )}
                      </div>
                      <div className="text-[11px] text-[#4C656C] leading-snug">
                        {card.value}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* "Свой вариант" card */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setOpenCustomCats((prev) => ({ ...prev, [cat.key]: true }));
                  const seed = customText.trim()
                    ? customText
                    : !matchesPreset && currentVal.trim()
                      ? currentVal
                      : '';
                  onChangeCustomInput(cat.key, seed);
                  requestAnimationFrame(() => {
                    customInputRefs.current[cat.key]?.focus();
                  });
                }}
                className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-2.5 ${
                  customSelected
                    ? 'bg-[#F5F2FC] border-[#9679DD] ring-2 ring-[#9679DD]/25 shadow-xs'
                    : 'bg-white border-dashed border-[#9679DD]/60 hover:border-[#9679DD]'
                }`}
              >
                <div
                  className={`w-full aspect-[16/9] rounded-xl overflow-hidden border relative ${
                    customSelected ? 'border-[#9679DD]' : 'border-[#9679DD]/35'
                  }`}
                >
                  <SpriteImage
                    spriteKey="scene-env-particles"
                    alt="Свой вариант сюжета"
                    className="w-full h-full object-cover opacity-55"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#2C1E56]/75 via-[#2C1E56]/35 to-transparent flex flex-col items-center justify-center p-2 text-center">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/92 text-[#5B3FA8] text-xs font-extrabold shadow-xs">
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Придумай сам</span>
                    </span>
                  </div>
                </div>
                <div className="min-w-0 px-0.5 pb-0.5 space-y-1">
                  <div className="text-xs font-extrabold text-[#263D45] leading-snug flex items-start justify-between gap-1.5">
                    <span>Свой вариант</span>
                    {customSelected && (
                      <CheckCircle2 className="w-4 h-4 text-[#6E52B8] shrink-0 mt-0.5" />
                    )}
                  </div>
                  <div className="text-[11px] text-[#4C656C] leading-snug">
                    Написать свою идею — текст сразу попадёт в промпт
                  </div>
                </div>
              </button>
            </div>

            {customSelected && (
              <div className="pt-1 space-y-1">
                <label
                  htmlFor={`scene-custom-${cat.key}`}
                  className="block text-[11px] font-bold text-[#6E52B8]"
                >
                  Твой вариант (попадает в промпт заставки):
                </label>
                <input
                  id={`scene-custom-${cat.key}`}
                  ref={(el) => {
                    customInputRefs.current[cat.key] = el;
                  }}
                  type="text"
                  value={customText || (!matchesPreset ? currentVal : '')}
                  onChange={(e) => {
                    setOpenCustomCats((prev) => ({ ...prev, [cat.key]: true }));
                    onChangeCustomInput(cat.key, e.target.value);
                  }}
                  placeholder={cat.placeholder}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border-2 border-[#9679DD]/60 bg-white text-xs font-semibold text-[#263D45] focus:outline-none focus:ring-2 focus:ring-[#9679DD]/30"
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
