import { BadgeCheck, ShieldCheck, Sparkles } from 'lucide-react';

interface StudioBadgeCardProps {
  fullName: string;
  badgeId: string;
  enrolledAt?: string;
  animated?: boolean;
  gameTitle?: string;
}

export function StudioBadgeCard({
  fullName,
  badgeId,
  enrolledAt,
  animated = false,
  gameTitle,
}: StudioBadgeCardProps) {
  const formattedDate = enrolledAt
    ? new Date(enrolledAt).toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });

  return (
    <div className={`flex flex-col items-center select-none ${animated ? 'animate-badge-swing' : ''}`}>
      {/* Woven lanyard strap + silver clasp */}
      <div className="flex flex-col items-center -mb-2.5 z-10">
        <div
          className="w-12 h-14 rounded-t-md shadow-inner relative overflow-hidden border-x border-[#189A8E]/40"
          style={{
            background:
              'repeating-linear-gradient(135deg, #20B5A7 0px, #20B5A7 3px, #179A8E 3px, #179A8E 6px)',
          }}
        >
          <div className="w-2.5 h-2.5 rounded-full bg-white/85 border border-[#8AA6AB] shadow-sm mx-auto mt-9" />
        </div>
        {/* Metal ring & swivel clip */}
        <div className="w-7 h-3 rounded-full border-[2.5px] border-[#9EB2B6] bg-white/40 -mt-1 shadow-sm" />
        <div className="w-3.5 h-5 rounded-md bg-gradient-to-b from-[#E5ECEE] to-[#9EB2B6] border border-[#7E9499] -mt-1 shadow-sm" />
      </div>

      {/* Clear Frosted Acrylic Holder */}
      <div className="w-full max-w-[310px] rounded-[28px] p-2.5 bg-gradient-to-br from-white/80 via-[#EBF6F5]/70 to-[#D7ECEA]/75 border-2 border-white shadow-[0_22px_50px_rgba(25,50,57,0.18)] backdrop-blur-sm">
        {/* Acrylic top slot */}
        <div className="w-14 h-2 rounded-full bg-[#BFD7D4] mx-auto mb-2 shadow-inner" />

        {/* Inner Printed Studio Pass */}
        <div className="rounded-[20px] overflow-hidden bg-white border border-[#D4E4E2] shadow-sm">
          {/* Top bright section with Studio Seal */}
          <div className="relative px-5 pt-4 pb-5 bg-gradient-to-br from-[#F7FCFB] via-[#FFFFFF] to-[#EDF7F6] text-center">
            <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold tracking-wider text-[#168E86] uppercase">
              <span>RENDERIA STUDIO</span>
              <span className="font-mono-code text-[#667D82]">PROPASS</span>
            </div>

            {/* Decorative Studio Emblem */}
            <div className="my-3.5 relative flex items-center justify-center">
              <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-[#20B5A7]/20 via-[#9679DD]/20 to-[#F3C54A]/25 blur-[2px] absolute" />
              <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-br from-[#20B5A7] via-[#1B9E94] to-[#9679DD] text-white flex flex-col items-center justify-center shadow-[0_10px_24px_rgba(32,181,167,0.3)] border-2 border-white">
                <Sparkles className="w-7 h-7 mb-0.5 text-[#FFE58F]" />
                <span className="font-display font-extrabold text-[11px] tracking-wider leading-none">
                  RGS
                </span>
              </div>
            </div>

            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/35 text-[11px] font-bold text-[#147D76] ${
                animated ? 'animate-badge-detail' : ''
              }`}
              style={animated ? { animationDelay: '0.25s' } : undefined}
            >
              <BadgeCheck className="w-3.5 h-3.5 text-[#20B5A7]" />
              <span>Зачислен в команду студии</span>
            </div>
          </div>

          {/* Bottom signature teal/navy card band */}
          <div className="bg-gradient-to-br from-[#1E3B44] via-[#244A54] to-[#1A3138] text-white px-5 py-4 space-y-3">
            <div
              className={animated ? 'animate-badge-detail' : ''}
              style={animated ? { animationDelay: '0.35s' } : undefined}
            >
              <div className="text-[10px] font-mono-code text-[#8FDAD2] tracking-wider uppercase">
                ID {badgeId} · {formattedDate}
              </div>
              <div className="font-display font-extrabold text-xl leading-tight mt-1 break-words">
                {fullName}
              </div>
              <div className="text-xs font-semibold text-[#CBEBE7] mt-0.5">
                Junior Game Designer
              </div>
              {gameTitle && (
                <div className="text-[11px] text-[#F3C54A] font-semibold mt-1 truncate">
                  Проект: {gameTitle}
                </div>
              )}
            </div>

            <div
              className={`pt-2.5 border-t border-white/15 flex items-center justify-between gap-2 text-[11px] ${
                animated ? 'animate-badge-detail' : ''
              }`}
              style={animated ? { animationDelay: '0.45s' } : undefined}
            >
              <div className="flex items-center gap-1.5 text-[#CBEBE7]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#20B5A7]" />
                <span>RENDERIA GAME STUDIO</span>
              </div>
              <span className="font-display italic text-[#F3C54A] font-bold">
                Марк ✓
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
