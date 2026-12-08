import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  FolderUp,
  Settings,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import type { Project, StudentProfile } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { GENERATED_IMAGES } from '../../utils/spriteAssets';
import { StudioBadgeCard } from '../common/StudioBadgeCard';
import {
  ProfileManagementModal,
  type ProfileManagementTab,
} from './ProfileManagementModal';

interface RegistrationScreenProps {
  profiles: StudentProfile[];
  projectCounts: Record<string, number>;
  unassignedProjects: Project[];
  onCreateProfile: (firstName: string, lastName: string) => void;
  onSelectProfile: (profileId: string) => void;
  onOpenZipImport: () => void;
  onRefreshProfiles: () => Promise<void>;
  onProfileDeleted: (profileId: string) => void;
}

const VALID_NAME_RE = /^[\p{L}\s-]+$/u;

export function RegistrationScreen({
  profiles,
  projectCounts,
  unassignedProjects,
  onCreateProfile,
  onSelectProfile,
  onOpenZipImport,
  onRefreshProfiles,
  onProfileDeleted,
}: RegistrationScreenProps) {
  const [createMode, setCreateMode] = useState(() => profiles.length === 0);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [error, setError] = useState('');
  const [issuedBadge, setIssuedBadge] = useState<{
    firstName: string;
    lastName: string;
    previewBadgeId: string;
    issuedAt: string;
  } | null>(null);
  const [manageModalOpen, setManageModalOpen] = useState(false);
  const [manageInitialTab, setManageInitialTab] = useState<ProfileManagementTab>('manage');

  const showProfileHub = profiles.length > 0 && !createMode && !issuedBadge;

  const openManageModal = (tab: ProfileManagementTab) => {
    soundFx.playClick();
    setManageInitialTab(tab);
    setManageModalOpen(true);
  };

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
    onCreateProfile(issuedBadge.firstName, issuedBadge.lastName);
  };

  return (
    <div className="min-h-screen w-full bg-[#F4F8F7] flex flex-col justify-center items-center p-4 md:p-8 relative overflow-hidden">
      <div className="w-full max-w-[1160px] bg-white rounded-3xl border border-[#DFE9E7] shadow-[0_20px_50px_rgba(38,61,69,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left: Bright Studio visual + 3:4 Mark portrait */}
        <div className="lg:col-span-5 relative min-h-[340px] lg:min-h-[620px] bg-[#E8F4F2] overflow-hidden flex flex-col justify-between p-5 md:p-7">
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

          <div className="relative z-10 mt-auto pt-6 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center sm:items-end gap-3.5">
            <div className="w-36 sm:w-44 aspect-[3/4] rounded-2xl bg-[#F5F1EE] border border-[#CFE7E4] shadow-[0_12px_28px_rgba(20,42,48,0.22)] overflow-hidden shrink-0 flex items-center justify-center">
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
                  ? `«Отлично, ${issuedBadge.firstName}! Твой пропуск готов. Забирай бейдж — на столе уже ждёт твой личный профиль и игровой заказ!»`
                  : showProfileHub
                    ? '«С возвращением в студию! Выбери свой именной пропуск, чтобы открыть только свои игры и проекты.»'
                    : '«Привет! Добро пожаловать в нашу дизайн-студию. Я Марк — директор студии. Подпиши свой личный пропуск и заходи!»'}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Profile Picker Hub OR Create New Profile Badge Flow */}
        <div className="lg:col-span-7 p-6 sm:p-8 md:p-10 flex flex-col justify-between gap-6">
          {issuedBadge ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6 py-2">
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
          ) : showProfileHub ? (
            <div className="space-y-5 flex-1 flex flex-col justify-between" data-testid="profile-picker-hub">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
                      Профили студии ({profiles.length})
                    </div>
                    <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#263D45] mt-0.5">
                      Выбери свой профиль
                    </h1>
                    <p className="text-sm text-[#667D82] mt-1">
                      У каждого ученика своё рабочее пространство, игры, награды и портфолио.
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid="create-new-profile-btn"
                    onClick={() => {
                      soundFx.playClick();
                      setFirstName('');
                      setLastName('');
                      setError('');
                      setCreateMode(true);
                    }}
                    className="btn-game btn-game-primary min-h-[44px] px-4 py-2 text-xs whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Создать новый профиль</span>
                  </button>
                </div>

                {unassignedProjects.length > 0 && (
                  <div className="rounded-2xl border border-[#9679DD]/45 bg-[#F5F2FC] p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-[#4C3584]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#7E60C9]" />
                      <div>
                        <strong>Найдены нераспределённые проекты ({unassignedProjects.length})</strong> из прошлой версии. Наставник может назначить им владельца.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openManageModal('mentor-recovery')}
                      className="min-h-[34px] px-3 py-1 rounded-xl bg-[#9679DD] hover:bg-[#7E60C9] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      Открыть восстановление
                    </button>
                  </div>
                )}

                {/* Student Profile Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
                  {profiles.map((prof) => {
                    const count = projectCounts[prof.profileId] ?? 0;
                    return (
                      <button
                        key={prof.profileId}
                        type="button"
                        data-testid={`profile-card-${prof.profileId}`}
                        onClick={() => {
                          soundFx.playClick();
                          onSelectProfile(prof.profileId);
                        }}
                        className="group rounded-2xl border border-[#DFE9E7] hover:border-[#20B5A7] bg-[#F8FBFA] hover:bg-white p-4 text-left flex items-center justify-between gap-3 transition-all shadow-2xs hover:shadow-md cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#20B5A7] to-[#1E3B44] text-white flex flex-col items-center justify-center shrink-0 shadow-xs">
                            <BadgeCheck className="w-5 h-5 text-[#FFE58F]" />
                            <span className="text-[9px] font-mono-code font-bold leading-none mt-0.5">
                              {prof.badgeId}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="font-display font-extrabold text-base text-[#263D45] truncate">
                              {prof.displayName}
                            </div>
                            <div className="text-xs text-[#667D82] tabular-nums mt-0.5">
                              Проектов: <strong className="text-[#168E86]">{count}</strong>
                            </div>
                          </div>
                        </div>

                        <div className="min-h-[34px] px-3 py-1 rounded-xl bg-[#EAF8F6] group-hover:bg-[#20B5A7] text-[#168E86] group-hover:text-white text-xs font-extrabold inline-flex items-center gap-1 transition-colors shrink-0">
                          <span>Продолжить</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="open-profile-management-btn"
                    onClick={() => openManageModal('manage')}
                    className="btn-game btn-game-ghost min-h-[40px] px-3.5 py-1.5 text-xs"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#667D82]" />
                    <span>Управление профилями</span>
                  </button>

                  <button
                    type="button"
                    data-testid="open-mentor-recovery-btn"
                    onClick={() => openManageModal('mentor-recovery')}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#9679DD]/40 bg-[#F5F2FC] hover:bg-[#EAE3FA] text-[#6E52B8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Режим наставника</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onOpenZipImport();
                  }}
                  className="btn-game btn-game-ghost min-h-[40px] px-3.5 py-1.5 text-xs"
                >
                  <FolderUp className="w-3.5 h-3.5 text-[#168E86]" />
                  <span>Загрузить ZIP</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-center">
              {profiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setCreateMode(false);
                  }}
                  className="self-start mb-4 min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>К списку профилей ({profiles.length})</span>
                </button>
              )}

              <div className="mb-6">
                <div className="text-sm font-bold text-[#168E86] mb-1.5">
                  Новый личный профиль ученика
                </div>
                <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#263D45] leading-tight">
                  Твоё имя
                </h1>
                <p className="text-[#667D82] mt-2 text-base leading-relaxed">
                  Впиши имя и фамилию — мы создадим твой отдельный профиль и персональный пропуск дизайнера.
                </p>
              </div>

              {unassignedProjects.length > 0 && profiles.length === 0 && (
                <div className="mb-5 rounded-2xl border border-[#9679DD]/45 bg-[#F5F2FC] p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#4C3584]">
                    В браузере есть старые нераспределённые проекты ({unassignedProjects.length}). После создания профиля наставник сможет назначить владельца.
                  </div>
                  <button
                    type="button"
                    onClick={() => openManageModal('mentor-recovery')}
                    className="text-xs font-bold text-[#6E52B8] underline cursor-pointer"
                  >
                    Открыть режим наставника
                  </button>
                </div>
              )}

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

                {error && <p className="text-sm text-[#D15538] font-semibold">{error}</p>}

                <button
                  type="submit"
                  className="btn-game btn-game-primary w-full min-h-[54px] px-6 py-3 text-base"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>Оформить пропуск</span>
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => openManageModal('mentor-recovery')}
                  className="text-xs font-bold text-[#667D82] hover:text-[#263D45] underline decoration-dotted cursor-pointer"
                >
                  Режим наставника / восстановление
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onOpenZipImport();
                  }}
                  className="btn-game btn-game-ghost min-h-[42px] px-4 py-2 text-xs shrink-0 whitespace-nowrap"
                >
                  <FolderUp className="w-4 h-4 text-[#168E86]" />
                  <span>Продолжить из ZIP</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ProfileManagementModal
        isOpen={manageModalOpen}
        initialTab={manageInitialTab}
        profiles={profiles}
        projectCounts={projectCounts}
        unassignedProjects={unassignedProjects}
        onClose={() => setManageModalOpen(false)}
        onRefreshData={onRefreshProfiles}
        onProfileDeleted={onProfileDeleted}
        onCreateProfileQuick={() => setCreateMode(true)}
      />
    </div>
  );
}
