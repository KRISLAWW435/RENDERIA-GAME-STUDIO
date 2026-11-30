import {
  Compass,
  Crown,
  FlaskConical,
  Gamepad2,
  Layers,
  Lock,
  Palette,
  Rocket,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  UserCheck,
} from 'lucide-react';
import type { AchievementDefinition } from '../../data/achievements';
import { SpriteImage } from '../common/SpriteImage';

interface AchievementMedalIconProps {
  achievement: AchievementDefinition;
  unlocked: boolean;
  size?: 'sm' | 'lg';
}

const KIND_GRADIENTS: Record<AchievementDefinition['iconKind'], string> = {
  badge: 'from-[#FFE48D] via-[#F3C54A] to-[#D99B16]',
  bulb: 'from-[#C4B0F7] via-[#9679DD] to-[#6E52B8]',
  hero: 'from-[#7BE3D9] via-[#20B5A7] to-[#138379]',
  layout: 'from-[#FFB69E] via-[#F28C69] to-[#D15F3D]',
  run: 'from-[#7BE3D9] via-[#20B5A7] to-[#168E86]',
  jump: 'from-[#FFE48D] via-[#F3C54A] to-[#DF9F1A]',
  coin: 'from-[#C4B0F7] via-[#9679DD] to-[#6E52B8]',
  layers: 'from-[#7BE3D9] via-[#20B5A7] to-[#168E86]',
  test: 'from-[#FFB69E] via-[#F28C69] to-[#D15F3D]',
  trophy: 'from-[#FFE48D] via-[#F3C54A] to-[#D99B16]',
};

function renderKindIcon(kind: AchievementDefinition['iconKind'], className: string) {
  switch (kind) {
    case 'badge':
      return <UserCheck className={className} />;
    case 'bulb':
      return <Sparkles className={className} />;
    case 'hero':
      return <Gamepad2 className={className} />;
    case 'layout':
      return <Palette className={className} />;
    case 'run':
      return <Compass className={className} />;
    case 'jump':
      return <Rocket className={className} />;
    case 'coin':
      return <Star className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'test':
      return <FlaskConical className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    default:
      return <Crown className={className} />;
  }
}

export function AchievementMedalIcon({
  achievement,
  unlocked,
  size = 'sm',
}: AchievementMedalIconProps) {
  const boxSize = size === 'lg' ? 'w-16 h-16 rounded-2xl' : 'w-12 h-12 rounded-2xl';
  const spriteSize = size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';
  const iconSize = size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';

  if (!unlocked) {
    return (
      <div
        className={`${boxSize} bg-gradient-to-b from-[#EEF3F2] to-[#DCE6E4] border-2 border-[#CFDCD9] flex items-center justify-center relative shadow-inner shrink-0`}
      >
        <div className="w-7 h-7 rounded-full bg-white/55 flex items-center justify-center">
          <Lock className="w-4 h-4 text-[#8DA2A6]" />
        </div>
      </div>
    );
  }

  if (achievement.spriteKey) {
    return (
      <div
        className={`${boxSize} bg-gradient-to-b from-[#FFFDF4] to-[#FFF4D6] border-2 border-[#F3C54A]/70 flex items-center justify-center relative shadow-[0_6px_14px_rgba(243,197,74,0.22)] shrink-0 overflow-hidden`}
      >
        <SpriteImage
          spriteKey={achievement.spriteKey}
          alt={achievement.title}
          className={`${spriteSize} object-contain drop-shadow-sm`}
        />
      </div>
    );
  }

  const grad = KIND_GRADIENTS[achievement.iconKind];

  return (
    <div
      className={`${boxSize} bg-gradient-to-br ${grad} border-2 border-white flex items-center justify-center relative shadow-[0_6px_14px_rgba(38,61,69,0.16)] shrink-0`}
    >
      <div className="absolute inset-1 rounded-xl border border-white/40 pointer-events-none" />
      {renderKindIcon(achievement.iconKind, `${iconSize} text-white drop-shadow-sm`)}
      <ShieldCheck className="w-3.5 h-3.5 text-white/90 absolute -bottom-0.5 -right-0.5 drop-shadow" />
    </div>
  );
}
