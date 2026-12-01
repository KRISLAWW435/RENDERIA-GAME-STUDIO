import { CheckCircle2, Sparkles } from 'lucide-react';
import type { SceneCardCategoryId } from '../../../types/project';
import type {
  CreatureAwareSceneCardGroups,
  SceneCardOptionItem,
} from '../../../utils/heroPromptBuilder';
import { soundFx } from '../../../utils/soundFx';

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

type CreatureSilhouetteKind = 'bird' | 'robot' | 'animal' | 'fantasy' | 'human';

function detectCreatureKind(creatureType = ''): CreatureSilhouetteKind {
  const norm = creatureType.trim().toLowerCase();
  if (
    norm.includes('птиц') ||
    norm.includes('крыл') ||
    norm.includes('сокол') ||
    norm.includes('орёл') ||
    norm.includes('орел') ||
    norm.includes('сова') ||
    norm.includes('дракон') ||
    norm.includes('фея')
  ) {
    return 'bird';
  }
  if (norm.includes('робот') || norm.includes('дрон') || norm.includes('андроид') || norm.includes('киборг')) {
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
    norm.includes('единорог')
  ) {
    return 'fantasy';
  }
  return 'human';
}

function getWorldPalette(world = ''): {
  skyTop: string;
  skyBottom: string;
  hillBack: string;
  hillFront: string;
  ground: string;
  glow: string;
} {
  const w = world.toLowerCase();
  if (w.includes('косм') || w.includes('кибер')) {
    return {
      skyTop: '#1E2547',
      skyBottom: '#3E4784',
      hillBack: '#31386B',
      hillFront: '#272C57',
      ground: '#1F2344',
      glow: '#7AE4D9',
    };
  }
  if (w.includes('пуст') || w.includes('каньон')) {
    return {
      skyTop: '#FDE68A',
      skyBottom: '#FCA5A5',
      hillBack: '#E59866',
      hillFront: '#D37A48',
      ground: '#B96033',
      glow: '#FEF08A',
    };
  }
  if (w.includes('подвод') || w.includes('океан') || w.includes('лед') || w.includes('лёд')) {
    return {
      skyTop: '#164E63',
      skyBottom: '#22D3EE',
      hillBack: '#155E75',
      hillFront: '#0E7490',
      ground: '#083344',
      glow: '#A5F3FC',
    };
  }
  return {
    skyTop: '#BAE6FD',
    skyBottom: '#E0F7F4',
    hillBack: '#74C69D',
    hillFront: '#52B788',
    ground: '#2D6A4F',
    glow: '#F3C54A',
  };
}

function CharacterSilhouette({
  kind,
  cx,
  cy,
  tiltDeg = 0,
  scale = 1,
  wingsOpen = false,
  jumping = false,
}: {
  kind: CreatureSilhouetteKind;
  cx: number;
  cy: number;
  tiltDeg?: number;
  scale?: number;
  wingsOpen?: boolean;
  jumping?: boolean;
}) {
  const tx = `translate(${cx}, ${cy}) rotate(${tiltDeg}) scale(${scale})`;

  if (kind === 'bird') {
    return (
      <g transform={tx}>
        <ellipse cx="0" cy="24" rx="14" ry="3.5" fill="rgba(15,28,34,0.22)" />
        {/* Wings */}
        <path
          d={
            wingsOpen
              ? 'M-2 0 C-14 -18 -30 -16 -34 -4 C-24 2 -12 4 -2 5 Z'
              : 'M-2 2 C-12 -8 -22 -4 -24 5 C-15 8 -8 8 -2 7 Z'
          }
          fill="#20B5A7"
          stroke="#134E4A"
          strokeWidth="1.5"
        />
        <path
          d={
            wingsOpen
              ? 'M4 0 C16 -18 32 -16 36 -4 C26 2 14 4 4 5 Z'
              : 'M4 2 C14 -6 22 -2 24 6 C16 8 9 8 4 7 Z'
          }
          fill="#2DD4BF"
          stroke="#134E4A"
          strokeWidth="1.5"
        />
        {/* Body */}
        <ellipse cx="1" cy="5" rx="9" ry="12" fill="#F59E0B" stroke="#1E293B" strokeWidth="1.6" />
        <ellipse cx="2" cy="8" rx="5.5" ry="7.5" fill="#FEF3C7" />
        {/* Head & Beak */}
        <circle cx="2" cy="-10" r="8" fill="#F59E0B" stroke="#1E293B" strokeWidth="1.6" />
        <polygon points="9,-11 17,-8 9,-5" fill="#F97316" stroke="#1E293B" strokeWidth="1.2" />
        <circle cx="5" cy="-12" r="2" fill="#0F172A" />
        <circle cx="5.6" cy="-12.6" r="0.7" fill="#FFFFFF" />
        {/* Claws */}
        <path d={jumping ? 'M-3 15 L-7 21 M5 15 L9 21' : 'M-2 16 V22 M4 16 V22'} stroke="#EA580C" strokeWidth="2" strokeLinecap="round" />
      </g>
    );
  }

  if (kind === 'robot') {
    return (
      <g transform={tx}>
        <ellipse cx="0" cy="25" rx="15" ry="3.5" fill="rgba(15,28,34,0.25)" />
        {/* Thruster flame when jumping */}
        {jumping && (
          <path d="M-7 21 L-4 29 L-1 21 M1 21 L4 29 L7 21" fill="#F59E0B" stroke="#FDE047" strokeWidth="1" />
        )}
        {/* Antenna */}
        <line x1="0" y1="-22" x2="0" y2="-29" stroke="#334155" strokeWidth="2" />
        <circle cx="0" cy="-30" r="3" fill="#20B5A7" />
        {/* Head visor */}
        <rect x="-12" y="-22" width="24" height="15" rx="6" fill="#E2E8F0" stroke="#1E293B" strokeWidth="1.6" />
        <rect x="-8" y="-18" width="16" height="8" rx="3.5" fill="#0F172A" />
        <circle cx="-3.5" cy="-14" r="2" fill="#38BDF8" />
        <circle cx="4.5" cy="-14" r="2" fill="#38BDF8" />
        {/* Torso */}
        <rect x="-10" y="-5" width="20" height="19" rx="5" fill="#9679DD" stroke="#1E293B" strokeWidth="1.6" />
        <circle cx="0" cy="4" r="4" fill="#7AE4D9" />
        {/* Arms & Legs */}
        <path d="M-11 0 L-18 6 M11 0 L19 -5" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
        <path d={jumping ? 'M-5 14 L-9 21 M5 14 L10 20' : 'M-5 14 V22 M5 14 V22'} stroke="#334155" strokeWidth="3.5" strokeLinecap="round" />
      </g>
    );
  }

  if (kind === 'animal') {
    return (
      <g transform={tx}>
        <ellipse cx="0" cy="24" rx="18" ry="3.5" fill="rgba(15,28,34,0.22)" />
        {/* Bushy tail */}
        <path d="M-12 6 C-24 2 -27 -10 -17 -12 C-11 -11 -9 -2 -10 5 Z" fill="#EA580C" stroke="#1E293B" strokeWidth="1.5" />
        <circle cx="-18" cy="-9" r="3.5" fill="#FFF7ED" />
        {/* Body */}
        <ellipse cx="-2" cy="7" rx="13" ry="8" fill="#F97316" stroke="#1E293B" strokeWidth="1.6" />
        {/* Paws */}
        <path
          d={jumping ? 'M-11 12 L-17 19 M-5 13 L-9 21 M6 12 L13 18 M10 11 L18 15' : 'M-10 13 V22 M-4 14 V22 M4 14 V22 M9 13 V22'}
          stroke="#9A3412"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Head + ears */}
        <polygon points="4,-14 8,-25 13,-14" fill="#EA580C" stroke="#1E293B" strokeWidth="1.4" />
        <polygon points="12,-14 17,-25 20,-13" fill="#EA580C" stroke="#1E293B" strokeWidth="1.4" />
        <circle cx="12" cy="-7" r="9.5" fill="#F97316" stroke="#1E293B" strokeWidth="1.6" />
        <ellipse cx="15" cy="-4.5" rx="6" ry="4.5" fill="#FFF7ED" />
        <circle cx="14" cy="-9" r="1.7" fill="#0F172A" />
        <circle cx="20.5" cy="-6" r="2" fill="#0F172A" />
      </g>
    );
  }

  // Human / Fantasy explorer with scarf & backpack
  const tunic = kind === 'fantasy' ? '#9679DD' : '#20B5A7';
  const accent = kind === 'fantasy' ? '#FDE047' : '#F3C54A';
  return (
    <g transform={tx}>
      <ellipse cx="0" cy="25" rx="14" ry="3.5" fill="rgba(15,28,34,0.22)" />
      {/* Scarf / cape */}
      <path d="M-4 -4 Q-18 -2 -22 6 Q-12 8 -3 2 Z" fill="#F28C69" stroke="#1E293B" strokeWidth="1.3" />
      {/* Backpack */}
      <rect x="-12" y="-5" width="7" height="14" rx="3" fill="#B45309" stroke="#1E293B" strokeWidth="1.4" />
      {/* Legs */}
      <path
        d={jumping ? 'M-2 11 L-9 20 M4 11 L12 16' : 'M-2 11 L-5 23 M4 11 L8 23'}
        stroke="#1E293B"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      {/* Torso */}
      <rect x="-7" y="-6" width="15" height="18" rx="6" fill={tunic} stroke="#1E293B" strokeWidth="1.6" />
      {/* Arm */}
      <path d="M4 -2 L13 4" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
      {/* Head & Hair/Hat */}
      <circle cx="1" cy="-14" r="8.5" fill="#FDE68A" stroke="#1E293B" strokeWidth="1.6" />
      <path d="M-8 -15 C-8 -24 9 -24 10 -15 C5 -18 -3 -18 -8 -15 Z" fill={accent} stroke="#1E293B" strokeWidth="1.4" />
      <circle cx="5" cy="-14" r="1.5" fill="#0F172A" />
    </g>
  );
}

function SceneCardIllustration({
  variant,
  creatureKind,
  worldPalette,
  active,
}: {
  variant: SceneCardOptionItem['iconVariant'];
  creatureKind: CreatureSilhouetteKind;
  worldPalette: ReturnType<typeof getWorldPalette>;
  active: boolean;
}) {
  const gradId = `sky-${variant}-${creatureKind}`;
  const isPortrait =
    variant === 'emotion-brave' ||
    variant === 'emotion-joy' ||
    variant === 'emotion-curious' ||
    variant === 'emotion-calm';
  const isGaze = variant === 'gaze-horizon' || variant === 'gaze-player' || variant === 'gaze-target';

  return (
    <div
      className={`w-full aspect-[16/9] rounded-xl overflow-hidden border transition-all relative ${
        active ? 'border-[#20B5A7] shadow-xs' : 'border-[#DFE9E7]'
      }`}
    >
      <svg viewBox="0 0 180 100" className="w-full h-full block" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={worldPalette.skyTop} />
            <stop offset="100%" stopColor={worldPalette.skyBottom} />
          </linearGradient>
        </defs>

        {/* Sky & Scenic Background */}
        <rect x="0" y="0" width="180" height="100" fill={`url(#${gradId})`} />
        <circle cx="146" cy="22" r="12" fill={worldPalette.glow} fillOpacity="0.45" />
        <path
          d="M0 74 Q45 56 92 68 T180 62 V100 H0 Z"
          fill={worldPalette.hillBack}
          fillOpacity="0.7"
        />
        <path
          d="M0 82 Q60 72 120 79 T180 76 V100 H0 Z"
          fill={worldPalette.hillFront}
        />
        <rect x="0" y="84" width="180" height="16" fill={worldPalette.ground} />

        {/* Variant-specific Visual Storytelling */}
        {variant === 'walk' && (
          <>
            <path d="M18 86 Q60 80 120 86" stroke="#FEF08A" strokeWidth="2" strokeDasharray="5 4" fill="none" />
            <path d="M108 52 H138 M131 46 L138 52 L131 58" stroke="#F3C54A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <CharacterSilhouette kind={creatureKind} cx={74} cy={58} tiltDeg={8} />
          </>
        )}

        {variant === 'jump' && (
          <>
            <path d="M24 80 Q86 24 148 76" stroke="#F3C54A" strokeWidth="2.4" strokeDasharray="4 4" fill="none" />
            <rect x="76" y="70" width="24" height="16" rx="4" fill="#92400E" stroke="#1E293B" strokeWidth="1.5" />
            <CharacterSilhouette kind={creatureKind} cx={88} cy={40} tiltDeg={-8} jumping wingsOpen />
          </>
        )}

        {variant === 'hover' && (
          <>
            <ellipse cx="88" cy="86" rx="22" ry="4" fill="rgba(15,28,34,0.28)" />
            <path d="M36 52 Q52 44 66 52 M112 52 Q128 44 142 52" stroke="#7AE4D9" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <CharacterSilhouette kind={creatureKind} cx={88} cy={44} wingsOpen jumping />
          </>
        )}

        {(variant === 'scan' || variant === 'look-world') && (
          <>
            <polygon points="72,44 152,20 152,66" fill="#FDE047" fillOpacity="0.24" />
            <circle cx="146" cy="43" r="8" fill="#20B5A7" stroke="#FFFFFF" strokeWidth="2" />
            <CharacterSilhouette kind={creatureKind} cx={54} cy={58} />
          </>
        )}

        {(variant === 'ready-pose' || variant === 'dynamic-pose' || variant === 'hero-3q' || variant === 'wings-pose' || variant === 'paws-pose') && (
          <>
            <circle cx="90" cy="54" r="30" fill="#FFFFFF" fillOpacity="0.22" />
            <CharacterSilhouette
              kind={creatureKind}
              cx={90}
              cy={56}
              tiltDeg={variant === 'dynamic-pose' ? 12 : variant === 'hero-3q' ? -4 : 0}
              scale={1.15}
              wingsOpen={variant === 'wings-pose' || creatureKind === 'bird'}
              jumping={variant === 'dynamic-pose'}
            />
          </>
        )}

        {isGaze && (
          <>
            <CharacterSilhouette kind={creatureKind} cx={56} cy={56} scale={1.1} />
            {variant === 'gaze-player' ? (
              <>
                <circle cx="122" cy="44" r="18" fill="#FFFFFF" fillOpacity="0.88" stroke="#20B5A7" strokeWidth="2" />
                <circle cx="122" cy="44" r="7" fill="#20B5A7" />
                <circle cx="122" cy="44" r="3" fill="#0F172A" />
                <path d="M76 42 L100 44" stroke="#F3C54A" strokeWidth="2.5" strokeDasharray="4 3" />
              </>
            ) : (
              <>
                <path
                  d={variant === 'gaze-target' ? 'M76 42 L144 26' : 'M76 44 L148 44'}
                  stroke="#F3C54A"
                  strokeWidth="3"
                  strokeDasharray="5 3"
                  strokeLinecap="round"
                />
                <circle
                  cx={variant === 'gaze-target' ? 148 : 152}
                  cy={variant === 'gaze-target' ? 25 : 44}
                  r="7"
                  fill="#F3C54A"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </>
            )}
          </>
        )}

        {isPortrait && (
          <>
            <circle cx="90" cy="50" r="33" fill="#FFFFFF" fillOpacity="0.92" stroke="#20B5A7" strokeWidth="2.5" />
            <circle cx="90" cy="50" r="24" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.8" />
            <circle cx="81" cy="45" r="3.2" fill="#0F172A" />
            <circle cx="99" cy="45" r="3.2" fill="#0F172A" />
            {variant === 'emotion-joy' && (
              <>
                <path d="M78 55 Q90 67 102 55" stroke="#1E293B" strokeWidth="2.8" fill="none" strokeLinecap="round" />
                <circle cx="74" cy="53" r="3.5" fill="#F28C69" fillOpacity="0.6" />
                <circle cx="106" cy="53" r="3.5" fill="#F28C69" fillOpacity="0.6" />
              </>
            )}
            {variant === 'emotion-brave' && (
              <>
                <path d="M74 37 L86 41 M106 37 L94 41" stroke="#1E293B" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M81 58 Q90 61 99 56" stroke="#1E293B" strokeWidth="2.6" fill="none" strokeLinecap="round" />
              </>
            )}
            {variant === 'emotion-curious' && (
              <>
                <circle cx="90" cy="58" r="4" fill="#F28C69" stroke="#1E293B" strokeWidth="1.8" />
                <text x="128" y="34" fontSize="16" fontWeight="900" fill="#9679DD">?</text>
              </>
            )}
            {variant === 'emotion-calm' && (
              <path d="M82 57 Q90 60 98 57" stroke="#1E293B" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            )}
          </>
        )}

        {variant === 'env-artifact' && (
          <>
            <CharacterSilhouette kind={creatureKind} cx={66} cy={58} />
            <polygon points="124,24 139,46 124,68 109,46" fill="#F3C54A" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx="124" cy="46" r="22" fill="#FDE047" fillOpacity="0.22" />
          </>
        )}

        {variant === 'env-portal' && (
          <>
            <ellipse cx="130" cy="52" rx="22" ry="30" fill="#9679DD" fillOpacity="0.4" stroke="#7AE4D9" strokeWidth="3" />
            <ellipse cx="130" cy="52" rx="12" ry="18" fill="#E0F7F4" fillOpacity="0.7" />
            <CharacterSilhouette kind={creatureKind} cx={62} cy={58} />
          </>
        )}

        {variant === 'env-arch' && (
          <>
            <path d="M98 84 V44 A28 28 0 0 1 154 44 V84" stroke="#475569" strokeWidth="9" fill="none" />
            <path d="M98 84 V44 A28 28 0 0 1 154 44 V84" stroke="#CBD5E1" strokeWidth="3" fill="none" strokeDasharray="6 4" />
            <CharacterSilhouette kind={creatureKind} cx={62} cy={58} />
          </>
        )}

        {variant === 'env-particles' && (
          <>
            <CharacterSilhouette kind={creatureKind} cx={84} cy={58} wingsOpen />
            <circle cx="38" cy="34" r="4" fill="#FDE047" />
            <circle cx="132" cy="28" r="5" fill="#7AE4D9" />
            <circle cx="144" cy="54" r="3.5" fill="#FDE047" />
            <circle cx="48" cy="60" r="3" fill="#FFFFFF" />
            <path d="M30 48 Q86 24 150 42" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.5" fill="none" strokeDasharray="3 3" />
          </>
        )}
      </svg>
    </div>
  );
}

export function StartScreenSceneCards({
  groups,
  creatureType = '',
  world = '',
  values,
  customInputs,
  onSelectValue,
  onChangeCustomInput,
}: StartScreenSceneCardsProps) {
  const creatureKind = detectCreatureKind(creatureType);
  const worldPalette = getWorldPalette(world);

  return (
    <div className="space-y-4">
      {CATEGORY_META.map((cat) => {
        const cards = groups[cat.key];
        const currentVal = values[cat.key] || '';
        const customText = customInputs[cat.key] || '';
        const matchesPreset = cards.some((c) => c.value === currentVal);
        const isCustomActive = Boolean(!matchesPreset && (currentVal || customText !== undefined));
        const customSelected = !matchesPreset && Boolean(currentVal || customInputs[cat.key] !== undefined);

        return (
          <div
            key={cat.key}
            className="p-3.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#263D45]">
                {cat.number}. {cat.question}
              </div>
              {currentVal && (
                <span className="text-[11px] font-semibold text-[#168E86] truncate max-w-full sm:max-w-[60%]">
                  Выбрано: {currentVal}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {cards.map((card) => {
                const active = currentVal === card.value;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onSelectValue(cat.key, card.value);
                    }}
                    className={`p-2 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-2 ${
                      active
                        ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25 shadow-xs'
                        : 'bg-white border-[#DFE9E7] hover:border-[#20B5A7]'
                    }`}
                  >
                    <SceneCardIllustration
                      variant={card.iconVariant}
                      creatureKind={creatureKind}
                      worldPalette={worldPalette}
                      active={active}
                    />
                    <div className="min-w-0 px-0.5 pb-0.5">
                      <div className="text-xs font-extrabold text-[#263D45] leading-tight flex items-center justify-between gap-1">
                        <span className="truncate">{card.shortLabel}</span>
                        {active && <CheckCircle2 className="w-3.5 h-3.5 text-[#20B5A7] shrink-0" />}
                      </div>
                      <div className="text-[10px] text-[#667D82] leading-snug mt-0.5 line-clamp-2">
                        {card.value}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* "Свой вариант" visual card */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const seed = customText.trim() || currentVal || '';
                  onChangeCustomInput(cat.key, seed);
                }}
                className={`p-2 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-2 ${
                  customSelected
                    ? 'bg-[#F5F2FC] border-[#9679DD] ring-2 ring-[#9679DD]/25 shadow-xs'
                    : 'bg-white border-dashed border-[#9679DD]/60 hover:border-[#9679DD]'
                }`}
              >
                <div
                  className={`w-full aspect-[16/9] rounded-xl flex flex-col items-center justify-center gap-1 border ${
                    customSelected
                      ? 'bg-[#9679DD] border-[#9679DD] text-white'
                      : 'bg-gradient-to-br from-[#F8F5FD] to-[#EFE9FA] border-[#9679DD]/30 text-[#6E52B8]'
                  }`}
                >
                  <Sparkles className="w-6 h-6" />
                  <span className="text-[10px] font-extrabold">Придумай сам</span>
                </div>
                <div className="min-w-0 px-0.5 pb-0.5">
                  <div className="text-xs font-extrabold text-[#263D45] leading-tight flex items-center justify-between gap-1">
                    <span>Свой вариант</span>
                    {customSelected && <CheckCircle2 className="w-3.5 h-3.5 text-[#6E52B8] shrink-0" />}
                  </div>
                  <div className="text-[10px] text-[#667D82] leading-snug mt-0.5">
                    Написать свою идею для этой детали
                  </div>
                </div>
              </button>
            </div>

            {(customSelected || (isCustomActive && customInputs[cat.key] !== undefined)) && (
              <div className="pt-1">
                <input
                  type="text"
                  value={customText || (!matchesPreset ? currentVal : '')}
                  onChange={(e) => onChangeCustomInput(cat.key, e.target.value)}
                  placeholder={cat.placeholder}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#9679DD]/60 bg-white text-xs font-semibold text-[#263D45] focus:outline-none focus:ring-2 focus:ring-[#9679DD]/30"
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
