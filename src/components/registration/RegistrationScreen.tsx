import { useState } from 'react';
import { ArrowRight, ChevronDown, FolderUp, Sparkles } from 'lucide-react';
import type { Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { GENERATED_IMAGES } from '../../utils/spriteAssets';
import { StudioBadgeCard } from '../common/StudioBadgeCard';

interface RegistrationScreenProps {
  existingProjects: Project[];
  onCreateProject: (firstName: string, lastName: string) => void;
  onSelectExisting: (projectId: string) => void;
  onOpenZipImport: () => void;
}

const VALID_NAME_RE = /^[\p{L}\s-]+$/u;

export function RegistrationScreen({
  existingProjects,
  onCreateProject,
  onSelectExisting,
  onOpenZipImport,
}: RegistrationScreenProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [error, setError] = useState('');
  const [issuedBadge, setIssuedBadge] = useState<{
    firstName: string;
    lastName: string;
    previewBadgeId: string;
    issuedAt: string;
  } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFirst = firstName.trim().replace(/\s+/g, ' ');
    const cleanLast = lastName.trim().replace(/\s+/g, ' ');

    if (cleanFirst.length < 2 || cleanLast.length < 2) {
      setError('Напиши Имя и Фамилию (минимум по 2 буквы), чтобы мы выписали твой именной пропуск.');
      soundFx.playError();
      return;
    }

    if (!VALID_NAME_RE.test(cleanFirst) || !VALID_NAME_RE.test(cleanLast)) {
      setError('Используй только буквы, пробел или дефис — например, Артём или Анна-Мария.');
      soundFx.playError();
      return;
    }

    soundFx.playReward();
    setIssuedBadge({
      firstName: cleanFirst,
      lastName: cleanLast,
      previewBadgeId: `#${Math.floor(100 + Math.random() * 900)}`,
      issuedAt: new Date().toISOString(),
    });
  };

  const handleTakeBadge = () => {
    if (!issuedBadge) return;
    soundFx.playSuccess();
    if (
      typeof document !== 'undefined' &&
      document.documentElement.requestFullscreen &&
      !document.fullscreenElement
    ) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    onCreateProject(issuedBadge.firstName, issuedBadge.lastName);
  };

  return (
    <div className="min-h-screen w-full bg-[#F4F8F7] flex flex-col justify-center items-center p-4 md:p-8 relative overflow-hidden">
      <div className="w-full max-w-[1160px] bg-white rounded-3xl border border-[#DFE9E7] shadow-[0_20px_50px_rgba(38,61,69,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left: Bright Studio visual + 3:4 Mark portrait */}
        <div className="lg:col-span-6 relative min-h-[380px] lg:min-h-[620px] bg-[#E8F4F2] overflow-hidden flex flex-col justify-between p-5 md:p-7">
          <img
            src={GENERATED_IMAGES.studioBackground}
            alt="Интерьер игровой дизайн-студии RENDERIA"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />

          <div className="relative z-10 inline-flex items-center gap-3 self-start rounded-2xl bg-white/92 backdrop-blur-sm border border-[#DFE9E7] px-3.5 py-2.5 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-[#20B5A7] text-white flex items-center justify-center shadow-sm font-display font-extrabold text-lg">
              R
            </div>
            <div>
              <div className="font-display font-extrabold text-[#263D45] text-base tracking-tight leading-none">
                RENDERIA GAME STUDIO
              </div>
              <div className="text-[11px] font-semibold text-[#168E86] mt-1">
                Твоя игровая дизайн-студия
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-auto pt-6 flex flex-col sm:flex-row items-center sm:items-end gap-3.5">
            <div className="w-40 sm:w-48 aspect-[3/4] rounded-2xl bg-[#F5F1EE] border border-[#CFE7E4] shadow-[0_12px_28px_rgba(20,42,48,0.22)] overflow-hidden shrink-0 flex items-center justify-center">
              <img
                src={GENERATED_IMAGES.markPortrait}
                alt="Марк — директор студии"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain select-none"
              />
            </div>
            <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-lg border border-[#DFE9E7] flex-1 min-w-0">
              <div className="text-xs font-bold text-[#168E86] mb-1">
                Марк · Директор студии
              </div>
              <p className="text-sm text-[#263D45] leading-snug">
                {issuedBadge
                  ? `«Отлично, ${issuedBadge.firstName}! Твой пропуск готов. Забирай бейдж — на столе уже ждёт первый игровой заказ!»`
                  : '«Привет! Добро пожаловать в нашу дизайн-студию. Я Марк — директор студии. Подпиши свой пропуск и заходи: тебя уже ждёт место в команде!»'}
              </p>
            </div>
          </div>
        </div>

        {/* Right: State A (Name Form) OR State B (Animated Lanyard Badge Reveal) */}
        <div className="lg:col-span-6 p-6 sm:p-10 md:p-12 flex flex-col justify-center">
          {issuedBadge ? (
            <div className="flex flex-col items-center text-center space-y-6 py-2">
              <div className="space-y-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
                  Пропуск сотрудника оформлен
                </div>
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#263D45]">
                  Добро пожаловать в команду!
                </h2>
              </div>

              <StudioBadgeCard
                fullName={`${issuedBadge.firstName} ${issuedBadge.lastName}`}
                badgeId={issuedBadge.previewBadgeId}
                enrolledAt={issuedBadge.issuedAt}
                animated
              />

              <button
                type="button"
                onClick={handleTakeBadge}
                className="btn-game btn-game-primary w-full max-w-[310px] min-h-[54px] px-6 py-3 text-base"
              >
                <Sparkles className="w-5 h-5" />
                <span>Забрать бейдж</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <div className="text-sm font-bold text-[#168E86] mb-1.5">
                  Приём в команду студии
                </div>
                <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#263D45] leading-tight">
                  Твоё имя
                </h1>
                <p className="text-[#667D82] mt-2 text-base leading-relaxed">
                  Как к тебе обращаться в студии? Впиши имя и фамилию — мы оформим твой персональный пропуск дизайнера.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="designer-first-name"
                      className="block text-sm font-bold text-[#263D45] mb-1.5"
                    >
                      Имя
                    </label>
                    <input
                      id="designer-first-name"
                      type="text"
                      maxLength={28}
                      value={firstName}
                      onChange={(e) => {
                        setFirstName(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Например: Артём"
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[#263D45] text-base focus:outline-none focus:ring-2 focus:ring-[#20B5A7] focus:bg-white transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="designer-last-name"
                      className="block text-sm font-bold text-[#263D45] mb-1.5"
                    >
                      Фамилия
                    </label>
                    <input
                      id="designer-last-name"
                      type="text"
                      maxLength={28}
                      value={lastName}
                      onChange={(e) => {
                        setLastName(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Например: Соколов"
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[#263D45] text-base focus:outline-none focus:ring-2 focus:ring-[#20B5A7] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                {error && (
                  <p className="text-sm text-[#D15538] font-semibold">{error}</p>
                )}

                <button
                  type="submit"
                  className="btn-game btn-game-primary w-full min-h-[54px] px-6 py-3 text-base"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>Оформить пропуск</span>
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#DFE9E7] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-[#263D45]">
                      Уже есть файл проекта?
                    </div>
                    <div className="text-xs text-[#667D82]">
                      Загрузи сохранённый проект и продолжи с того же места.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onOpenZipImport();
                    }}
                    className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-sm shrink-0 whitespace-nowrap"
                  >
                    <FolderUp className="w-4 h-4 text-[#168E86]" />
                    <span>Продолжить из ZIP</span>
                  </button>
                </div>

                {existingProjects.length > 0 && (
                  <details className="group rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3">
                    <summary className="list-none flex items-center justify-between gap-2 cursor-pointer text-xs font-bold text-[#263D45]">
                      <span>
                        Мои сохранения на этом устройстве ({existingProjects.length})
                      </span>
                      <ChevronDown className="w-4 h-4 text-[#667D82] transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-3 space-y-2 max-h-40 overflow-y-auto pr-1">
                      {existingProjects.map((proj) => (
                        <button
                          key={proj.projectId}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            onSelectExisting(proj.projectId);
                          }}
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] hover:border-[#20B5A7] bg-white flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#263D45] truncate">
                              {proj.studentDisplayName} · {proj.gameBrief.title || 'Новый проект'}
                            </div>
                            <div className="text-xs text-[#667D82] font-mono-code">
                              {proj.badgeId} · {proj.coins.balance} ReCoins
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#20B5A7] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
