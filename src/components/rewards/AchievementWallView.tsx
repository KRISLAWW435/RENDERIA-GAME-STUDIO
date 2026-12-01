import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { ACHIEVEMENTS } from '../../data/achievements';
import type { Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { SpriteImage } from '../common/SpriteImage';
import { AchievementMedalIcon } from './AchievementMedalIcon';

interface AchievementWallViewProps {
  project: Project;
  onBackToStudio?: () => void;
}

export function AchievementWallView({ project, onBackToStudio }: AchievementWallViewProps) {
  const unlockedMap = new Map(
    project.achievements.map((a) => [a.achievementId, a.unlockedAt]),
  );

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-[#DFE9E7] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          {onBackToStudio && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onBackToStudio();
              }}
              className="btn-game btn-game-ghost min-h-[42px] px-4 py-2 text-xs sm:text-sm shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 text-[#168E86]" />
              <span>В студию</span>
            </button>
          )}
          <div>
            <h1 className="font-display font-extrabold text-2xl text-[#263D45]">
              Стена достижений и ReCoins
            </h1>
            <p className="text-sm text-[#667D82] mt-1">
              Значки открываются за реальные результаты, а ReCoins начисляются после приёмки наставником.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-[#FFF9E8] border border-[#F3C54A]/60 rounded-2xl px-4 py-2.5">
          <SpriteImage spriteKey="recoin" alt="Монета ReCoin" className="w-9 h-9 object-contain" />
          <div>
            <div className="text-xs text-[#6E500B] font-semibold">Баланс студии</div>
            <div className="font-display font-extrabold text-xl text-[#263D45] tabular-nums">
              {project.coins.balance} ReCoins
            </div>
          </div>
        </div>
      </div>

      {/* Achievements Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {ACHIEVEMENTS.map((ach) => {
          const unlockedAt = unlockedMap.get(ach.id);
          const isUnlocked = Boolean(unlockedAt);

          return (
            <div
              key={ach.id}
              className={`rounded-3xl border p-5 flex items-start gap-4 transition-colors ${
                isUnlocked
                  ? 'bg-white border-[#F3C54A]/70 shadow-sm'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] opacity-75'
              }`}
            >
              <AchievementMedalIcon achievement={ach} unlocked={isUnlocked} size="lg" />

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-display font-extrabold text-base text-[#263D45]">
                    {ach.title}
                  </h2>
                  {isUnlocked && <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />}
                </div>
                <p className="text-xs text-[#667D82] leading-relaxed">{ach.description}</p>
                <div className="text-[11px] font-semibold pt-1">
                  {isUnlocked && unlockedAt ? (
                    <span className="text-[#168E86]">
                      Получено: {new Date(unlockedAt).toLocaleDateString('ru-RU')}
                    </span>
                  ) : (
                    <span className="text-[#8DA2A6]">Пока закрыто</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Coin Ledger */}
      <div className="bg-white rounded-3xl border border-[#DFE9E7] p-6 space-y-4">
        <h2 className="font-display font-extrabold text-lg text-[#263D45]">
          Журнал начислений ReCoins
        </h2>
        {project.coins.transactions.length === 0 ? (
          <p className="text-sm text-[#667D82]">
            Пока начислений нет. Выполняй задания урока и проходи приёмку наставника, чтобы заработать первые ReCoins!
          </p>
        ) : (
          <div className="divide-y divide-[#EDF3F2]">
            {project.coins.transactions.map((tx) => (
              <div
                key={tx.id}
                className="py-3 flex items-center justify-between gap-4 text-sm"
              >
                <div>
                  <div className="font-semibold text-[#263D45]">{tx.reason}</div>
                  <div className="text-xs text-[#667D82]">
                    {new Date(tx.createdAt).toLocaleString('ru-RU')}
                  </div>
                </div>
                <div className="font-display font-extrabold text-[#168E86] tabular-nums shrink-0">
                  +{tx.amount} ReCoins
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
