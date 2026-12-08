import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  CheckCircle2,
  Download,
  FolderKanban,
  KeyRound,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { deleteProfileAndAllData, deleteProjectRecord } from '../../storage/indexeddb';
import { assignProjectToProfile } from '../../storage/profileMigration';
import { buildProfileBackupZipBlob, triggerBlobDownload } from '../../storage/zipExport';
import {
  commitProfileBackupRestore,
  inspectProfileBackupZip,
  type ParsedProfileBackupPreview,
} from '../../storage/zipImport';
import type { Project, StudentProfile } from '../../types/project';
import { verifyMentorPinAttempt } from '../../utils/mentorAccess';
import { getProjectDisplayTitle, getProjectUpdatedLabel } from '../../utils/projectStatus';
import { soundFx } from '../../utils/soundFx';
import { ProjectPreviewThumb } from '../common/ProjectPreviewThumb';

export type ProfileManagementTab = 'manage' | 'mentor-recovery';

interface ProfileManagementModalProps {
  isOpen: boolean;
  initialTab?: ProfileManagementTab;
  profiles: StudentProfile[];
  projectCounts: Record<string, number>;
  unassignedProjects: Project[];
  onClose: () => void;
  onRefreshData: () => Promise<void>;
  onProfileDeleted: (profileId: string) => void;
  onCreateProfileQuick?: () => void;
}

export function ProfileManagementModal({
  isOpen,
  initialTab = 'manage',
  profiles,
  projectCounts,
  unassignedProjects,
  onClose,
  onRefreshData,
  onProfileDeleted,
  onCreateProfileQuick,
}: ProfileManagementModalProps) {
  const [tab, setTab] = useState<ProfileManagementTab>(initialTab);
  const [deleteTarget, setDeleteTarget] = useState<StudentProfile | null>(null);
  const [deleteNameConfirm, setDeleteNameConfirm] = useState('');
  const [deletePin, setDeletePin] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [backingUpProfileId, setBackingUpProfileId] = useState<string | null>(null);

  const [mentorUnlocked, setMentorUnlocked] = useState(false);
  const [mentorPinInput, setMentorPinInput] = useState('');
  const [mentorPinError, setMentorPinError] = useState('');

  const [assignTargets, setAssignTargets] = useState<Record<string, string>>({});
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);

  const backupInputRef = useRef<HTMLInputElement>(null);
  const [backupPreview, setBackupPreview] = useState<ParsedProfileBackupPreview | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3500);
  };

  const handleDownloadProfileBackup = async (profile: StudentProfile) => {
    setBackingUpProfileId(profile.profileId);
    try {
      const { blob, fileName } = await buildProfileBackupZipBlob(profile);
      triggerBlobDownload(blob, fileName);
      soundFx.playSuccess();
      showToast(`Бэкап профиля ${profile.displayName} скачан.`);
    } catch {
      soundFx.playError();
      showToast('Не удалось сформировать бэкап профиля.');
    } finally {
      setBackingUpProfileId(null);
    }
  };

  const handleConfirmDeleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget || deleting) return;

    const normalizedInput = deleteNameConfirm.trim().replace(/\s+/g, ' ').toLowerCase();
    const expectedName = deleteTarget.displayName.trim().replace(/\s+/g, ' ').toLowerCase();
    if (!normalizedInput || normalizedInput !== expectedName) {
      setDeleteError(`Введите точное имя профиля: «${deleteTarget.displayName}».`);
      soundFx.playError();
      return;
    }

    const pinRes = verifyMentorPinAttempt(deletePin);
    if (!pinRes.ok) {
      setDeleteError(pinRes.error || 'Неверный код наставника.');
      soundFx.playError();
      return;
    }

    setDeleting(true);
    setDeleteError('');
    try {
      const deletedId = deleteTarget.profileId;
      await deleteProfileAndAllData(deletedId);
      soundFx.playSuccess();
      setDeleteTarget(null);
      setDeleteNameConfirm('');
      setDeletePin('');
      await onRefreshData();
      onProfileDeleted(deletedId);
    } catch (err) {
      soundFx.playError();
      setDeleteError(err instanceof Error ? err.message : 'Не удалось удалить профиль.');
    } finally {
      setDeleting(false);
    }
  };

  const handleVerifyMentor = (e: React.FormEvent) => {
    e.preventDefault();
    const res = verifyMentorPinAttempt(mentorPinInput);
    if (!res.ok) {
      setMentorPinError(res.error || 'Неверный код доступа.');
      soundFx.playError();
      return;
    }
    soundFx.playSuccess();
    setMentorUnlocked(true);
    setMentorPinInput('');
    setMentorPinError('');
  };

  const handleAssignProject = async (projectId: string) => {
    const targetId = assignTargets[projectId] || profiles[0]?.profileId;
    if (!targetId) {
      showToast('Сначала создайте профиль ученика.');
      return;
    }
    setAssigningId(projectId);
    try {
      const { profile } = await assignProjectToProfile(projectId, targetId);
      soundFx.playSuccess();
      await onRefreshData();
      showToast(`Проект назначен ученику ${profile.displayName}.`);
    } catch (err) {
      soundFx.playError();
      showToast(err instanceof Error ? err.message : 'Ошибка назначения проекта.');
    } finally {
      setAssigningId(null);
    }
  };

  const handleDeleteUnassigned = async (projectId: string) => {
    await deleteProjectRecord(projectId);
    soundFx.playClick();
    await onRefreshData();
    showToast('Нераспределённый проект удалён.');
  };

  const handleBackupFile = async (file: File) => {
    setBackupError(null);
    setBackupPreview(null);
    try {
      const parsed = await inspectProfileBackupZip(file);
      setBackupPreview(parsed);
      soundFx.playSuccess();
    } catch (err) {
      soundFx.playError();
      setBackupError(err instanceof Error ? err.message : 'Не удалось открыть бэкап профиля.');
    }
  };

  const handleCommitBackup = async (mode: 'replace' | 'copy') => {
    if (!backupPreview || restoringBackup) return;
    setRestoringBackup(true);
    try {
      const { profile, projects } = await commitProfileBackupRestore(backupPreview, mode);
      soundFx.playReward();
      setBackupPreview(null);
      await onRefreshData();
      showToast(`Профиль ${profile.displayName} восстановлен (${projects.length} игр).`);
    } catch (err) {
      soundFx.playError();
      setBackupError(err instanceof Error ? err.message : 'Ошибка восстановления бэкапа.');
    } finally {
      setRestoringBackup(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#182E34]/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Управление профилями и восстановление"
    >
      <div
        className="bg-white rounded-3xl border border-[#DFE9E7] max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#DFE9E7] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center shrink-0">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Управление профилями учеников
              </h2>
              <p className="text-xs text-[#667D82]">
                Изолированные профили, бэкапы и восстановление проектов наставником
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть управление профилями"
            className="w-9 h-9 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F3F1] flex items-center justify-center text-[#263D45] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-[#EDF3F2] flex flex-wrap items-center gap-2 bg-[#F8FBFA]">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setTab('manage');
            }}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
              tab === 'manage'
                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
            }`}
          >
            Профили ({profiles.length})
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setTab('mentor-recovery');
            }}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'mentor-recovery'
                ? 'bg-[#9679DD] border-[#9679DD] text-white'
                : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Режим наставника</span>
            {unassignedProjects.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#FFF3EF] text-[#C64528] text-[10px] font-extrabold">
                {unassignedProjects.length}
              </span>
            )}
          </button>
        </div>

        {actionToast && (
          <div className="mx-6 mt-3 px-4 py-2.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-bold text-[#168E86] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionToast}</span>
          </div>
        )}

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {tab === 'manage' && !deleteTarget && (
            <>
              {profiles.length === 0 ? (
                <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-6 text-center space-y-3">
                  <p className="text-sm font-bold text-[#263D45]">
                    На этом устройстве пока нет сохранённых профилей учеников.
                  </p>
                  {onCreateProfileQuick && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateProfileQuick();
                      }}
                      className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Создать новый профиль</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {profiles.map((prof) => {
                    const count = projectCounts[prof.profileId] ?? 0;
                    return (
                      <div
                        key={prof.profileId}
                        data-testid={`manage-profile-row-${prof.profileId}`}
                        className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display font-extrabold text-base text-[#263D45]">
                              {prof.displayName}
                            </span>
                            <span className="text-[11px] font-mono-code font-bold text-[#168E86] bg-[#EAF8F6] px-2 py-0.5 rounded-lg">
                              {prof.badgeId}
                            </span>
                          </div>
                          <div className="text-xs text-[#667D82] mt-1">
                            Проектов: <strong className="text-[#263D45]">{count}</strong> · Создан:{' '}
                            {new Date(prof.createdAt).toLocaleDateString('ru-RU')}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={backingUpProfileId === prof.profileId}
                            onClick={() => void handleDownloadProfileBackup(prof)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[#168E86]" />
                            <span>
                              {backingUpProfileId === prof.profileId ? 'Готовим…' : 'Бэкап ZIP'}
                            </span>
                          </button>

                          <button
                            type="button"
                            data-testid={`delete-profile-btn-${prof.profileId}`}
                            onClick={() => {
                              soundFx.playClick();
                              setDeleteTarget(prof);
                              setDeleteNameConfirm('');
                              setDeletePin('');
                              setDeleteError('');
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#F28C69]/60 bg-[#FFF3EF] hover:bg-[#FFE4DC] text-xs font-bold text-[#C64528] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Удалить профиль</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Multi-step Permanent Profile Deletion Confirmation */}
          {tab === 'manage' && deleteTarget && (
            <form
              onSubmit={handleConfirmDeleteProfile}
              data-testid="delete-profile-confirm-modal"
              className="rounded-3xl border border-[#F28C69] bg-[#FFF8F6] p-5 space-y-4"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-[#C64528] shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <h3 className="font-display font-extrabold text-lg text-[#8E2B14]">
                    Удалить профиль {deleteTarget.displayName}?
                  </h3>
                  <p className="text-xs text-[#6E3423] leading-relaxed">
                    Будут удалены: профиль ученика; все его проекты (
                    <strong>{projectCounts[deleteTarget.profileId] ?? 0}</strong>); собственные
                    изображения и материалы; прогресс уроков; награды и достижения; портфолио.
                    Другие профили и их проекты останутся без изменений.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#DFE9E7] p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#667D82]">
                  Перед удалением можно скачать полную резервную копию этого профиля:
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadProfileBackup(deleteTarget)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#20B5A7]/50 bg-[#EAF8F6] text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Скачать бэкап профиля ZIP</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="confirm-delete-profile-name"
                    className="block text-xs font-bold text-[#263D45] mb-1"
                  >
                    Введите имя профиля: <strong>{deleteTarget.displayName}</strong>
                  </label>
                  <input
                    id="confirm-delete-profile-name"
                    type="text"
                    value={deleteNameConfirm}
                    onChange={(e) => {
                      setDeleteNameConfirm(e.target.value);
                      if (deleteError) setDeleteError('');
                    }}
                    placeholder={deleteTarget.displayName}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="confirm-delete-mentor-pin"
                    className="block text-xs font-bold text-[#263D45] mb-1"
                  >
                    Код наставника (PIN)
                  </label>
                  <input
                    id="confirm-delete-mentor-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={16}
                    value={deletePin}
                    onChange={(e) => {
                      setDeletePin(e.target.value);
                      if (deleteError) setDeleteError('');
                    }}
                    placeholder="Код наставника"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm font-mono-code"
                  />
                </div>
              </div>

              {deleteError && (
                <p className="text-xs font-bold text-[#C64528]">{deleteError}</p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="btn-game btn-game-ghost min-h-[42px] px-4 py-2 text-xs"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={deleting}
                  data-testid="confirm-delete-profile-submit"
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#C64528] hover:bg-[#A6351C] text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{deleting ? 'Удаляем…' : 'Удалить безвозвратно'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Mentor Recovery & Profile Backup Restore */}
          {tab === 'mentor-recovery' && (
            <>
              {!mentorUnlocked ? (
                <form
                  onSubmit={handleVerifyMentor}
                  className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-5 space-y-3"
                >
                  <div className="flex items-center gap-2 text-[#263D45]">
                    <KeyRound className="w-5 h-5 text-[#9679DD]" />
                    <h3 className="font-display font-extrabold text-base">
                      Вход для наставника
                    </h3>
                  </div>
                  <p className="text-xs text-[#667D82]">
                    Введите локальный PIN-код наставника, чтобы распределить старые проекты или восстановить профиль ученика из бэкапа.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={16}
                      value={mentorPinInput}
                      onChange={(e) => {
                        setMentorPinInput(e.target.value);
                        if (mentorPinError) setMentorPinError('');
                      }}
                      placeholder="Код наставника"
                      className="flex-1 min-w-[180px] min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm font-mono-code"
                    />
                    <button
                      type="submit"
                      className="btn-game btn-game-lavender min-h-[42px] px-5 py-2 text-xs"
                    >
                      Открыть доступ
                    </button>
                  </div>
                  {mentorPinError && (
                    <p className="text-xs font-bold text-[#C64528]">{mentorPinError}</p>
                  )}
                </form>
              ) : (
                <div className="space-y-5">
                  {/* Unassigned Legacy Projects */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-extrabold text-base text-[#263D45]">
                        Нераспределённые проекты ({unassignedProjects.length})
                      </h3>
                      {profiles.length === 0 && onCreateProfileQuick && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onCreateProfileQuick();
                          }}
                          className="text-xs font-bold text-[#168E86] underline cursor-pointer"
                        >
                          + Создать профиль ученика
                        </button>
                      )}
                    </div>

                    {unassignedProjects.length === 0 ? (
                      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 text-xs text-[#667D82]">
                        Нераспределённых проектов нет — все игры привязаны к своим владельцам.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {unassignedProjects.map((proj) => {
                          const selectedOwner =
                            assignTargets[proj.projectId] ?? profiles[0]?.profileId ?? '';
                          return (
                            <div
                              key={proj.projectId}
                              data-testid={`unassigned-project-row-${proj.projectId}`}
                              className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5"
                            >
                              <ProjectPreviewThumb
                                project={proj}
                                className="w-full sm:w-32 aspect-video rounded-xl border border-[#DFE9E7] shrink-0"
                              />
                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="font-display font-extrabold text-sm text-[#263D45] truncate">
                                  {getProjectDisplayTitle(proj)}
                                </div>
                                <div className="text-xs text-[#667D82]">
                                  Старая подпись автора:{' '}
                                  <strong className="text-[#263D45]">
                                    {proj.studentDisplayName || 'Не указана'}
                                  </strong>{' '}
                                  ({proj.badgeId})
                                </div>
                                <div className="text-[11px] text-[#8DA2A6]">
                                  Обновлён: {getProjectUpdatedLabel(proj.updatedAt)} · Уровней:{' '}
                                  {proj.runnerGame?.levels?.length ?? 1}
                                </div>
                              </div>

                              <div className="flex flex-col gap-2 shrink-0 min-w-[200px]">
                                <select
                                  value={selectedOwner}
                                  onChange={(e) =>
                                    setAssignTargets((prev) => ({
                                      ...prev,
                                      [proj.projectId]: e.target.value,
                                    }))
                                  }
                                  disabled={profiles.length === 0}
                                  className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-semibold text-[#263D45]"
                                >
                                  {profiles.length === 0 ? (
                                    <option value="">Нет профилей</option>
                                  ) : (
                                    profiles.map((p) => (
                                      <option key={p.profileId} value={p.profileId}>
                                        {p.displayName} ({p.badgeId})
                                      </option>
                                    ))
                                  )}
                                </select>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={
                                      profiles.length === 0 || assigningId === proj.projectId
                                    }
                                    onClick={() => void handleAssignProject(proj.projectId)}
                                    className="flex-1 min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>Назначить</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteUnassigned(proj.projectId)}
                                    title="Удалить проект"
                                    className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#F28C69]/50 bg-white hover:bg-[#FFF3EF] text-[#C64528] text-xs font-bold cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Full Profile Backup ZIP Restore */}
                  <section className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display font-extrabold text-sm text-[#263D45] flex items-center gap-1.5">
                          <ArchiveRestore className="w-4 h-4 text-[#9679DD]" />
                          <span>Восстановить профиль из ZIP-бэкапа</span>
                        </h3>
                        <p className="text-xs text-[#667D82] mt-0.5">
                          Отдельно от одиночного проекта: восстанавливает профиль ученика и все его игры.
                        </p>
                      </div>
                      <input
                        ref={backupInputRef}
                        type="file"
                        accept=".zip,application/zip"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleBackupFile(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => backupInputRef.current?.click()}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#9679DD]/50 bg-[#F5F2FC] hover:bg-[#EAE3FA] text-[#6E52B8] text-xs font-bold cursor-pointer"
                      >
                        Выбрать бэкап профиля
                      </button>
                    </div>

                    {backupError && (
                      <p className="text-xs font-bold text-[#C64528]">{backupError}</p>
                    )}

                    {backupPreview && (
                      <div className="rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] p-3.5 space-y-3">
                        <div className="text-xs text-[#263D45]">
                          <strong>{backupPreview.profile.displayName}</strong> (
                          {backupPreview.profile.badgeId}) · Проектов:{' '}
                          <strong>{backupPreview.projects.length}</strong>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {backupPreview.profileAlreadyExistsLocally ? (
                            <>
                              <button
                                type="button"
                                disabled={restoringBackup}
                                onClick={() => void handleCommitBackup('copy')}
                                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#9679DD] text-white text-xs font-bold cursor-pointer"
                              >
                                Восстановить как новый профиль
                              </button>
                              <button
                                type="button"
                                disabled={restoringBackup}
                                onClick={() => void handleCommitBackup('replace')}
                                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] text-white text-xs font-bold cursor-pointer"
                              >
                                Обновить существующий
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={restoringBackup}
                              onClick={() => void handleCommitBackup('replace')}
                              className="min-h-[36px] px-4 py-1.5 rounded-xl bg-[#20B5A7] text-white text-xs font-bold cursor-pointer"
                            >
                              Восстановить профиль
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
