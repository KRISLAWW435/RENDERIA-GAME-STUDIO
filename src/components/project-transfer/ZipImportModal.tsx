import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileArchive,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  commitImportedProject,
  inspectProjectZip,
  type ParsedZipPreview,
} from '../../storage/zipImport';
import { buildProjectZipBlob, triggerBlobDownload } from '../../storage/zipExport';
import type { Project, StudentProfile } from '../../types/project';
import { soundFx } from '../../utils/soundFx';

interface ZipImportModalProps {
  isOpen: boolean;
  currentProject: Project | null;
  activeProfile: StudentProfile | null;
  profiles?: StudentProfile[];
  onCreateProfileForImport?: (firstName: string, lastName: string) => Promise<StudentProfile>;
  onClose: () => void;
  onImported: (project: Project, targetProfile: StudentProfile) => void;
}

export function ZipImportModal({
  isOpen,
  currentProject,
  activeProfile,
  profiles = [],
  onCreateProfileForImport,
  onClose,
  onImported,
}: ZipImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedZipPreview | null>(null);
  const [importing, setImporting] = useState(false);

  const [selectedProfileId, setSelectedProfileId] = useState<string>(() =>
    activeProfile?.profileId ?? profiles[0]?.profileId ?? '__new__',
  );
  const [newFirst, setNewFirst] = useState('');
  const [newLast, setNewLast] = useState('');

  useEffect(() => {
    if (activeProfile) {
      setSelectedProfileId(activeProfile.profileId);
    } else if (profiles.length > 0) {
      setSelectedProfileId(profiles[0].profileId);
    } else {
      setSelectedProfileId('__new__');
    }
  }, [activeProfile, profiles, isOpen]);

  if (!isOpen) return null;

  const resolvedTargetProfile =
    activeProfile ??
    (selectedProfileId !== '__new__'
      ? profiles.find((p) => p.profileId === selectedProfileId) ?? null
      : null);

  const handleFile = async (file: File) => {
    setLoading(true);
    setError(null);
    setPreview(null);
    try {
      const parsed = await inspectProjectZip(file, resolvedTargetProfile?.profileId ?? null);
      setPreview(parsed);
      if (!activeProfile && profiles.length === 0) {
        setNewFirst(parsed.project.studentFirstName || '');
        setNewLast(parsed.project.studentLastName || '');
      }
      soundFx.playSuccess();
    } catch (err) {
      soundFx.playError();
      setError(err instanceof Error ? err.message : 'Не удалось прочитать ZIP-архив.');
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async (mode: 'replace' | 'copy') => {
    if (!preview || importing) return;
    setImporting(true);
    setError(null);
    try {
      let targetProfile = resolvedTargetProfile;
      if (!targetProfile) {
        const cleanFirst = newFirst.trim();
        const cleanLast = newLast.trim();
        if (cleanFirst.length < 2 || cleanLast.length < 2) {
          throw new Error(
            'Выберите профиль ученика или введите Имя и Фамилию для нового профиля.',
          );
        }
        if (!onCreateProfileForImport) {
          throw new Error('Не удалось создать профиль для импорта.');
        }
        targetProfile = await onCreateProfileForImport(cleanFirst, cleanLast);
      }

      const restored = await commitImportedProject(preview, mode, targetProfile);
      soundFx.playReward();
      setPreview(null);
      onImported(restored, targetProfile);
      onClose();
    } catch (err) {
      soundFx.playError();
      setError(
        err instanceof Error ? err.message : 'Не удалось восстановить проект в хранилище.',
      );
    } finally {
      setImporting(false);
    }
  };

  const handleExportCurrentFirst = async () => {
    if (!currentProject) return;
    try {
      const { blob, fileName } = await buildProjectZipBlob(currentProject);
      triggerBlobDownload(blob, fileName);
      soundFx.playSuccess();
    } catch {
      soundFx.playError();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B2E35]/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zip-import-title"
    >
      <div className="w-full max-w-xl bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DFE9E7] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8F7F5] text-[#168E86] flex items-center justify-center">
              <FileArchive className="w-5 h-5" />
            </div>
            <div>
              <h2 id="zip-import-title" className="font-display font-bold text-lg text-[#263D45]">
                Продолжить проект из файла ZIP
              </h2>
              <p className="text-xs text-[#667D82]">
                {activeProfile
                  ? `Проект будет сохранён строго в профиль: ${activeProfile.displayName}`
                  : 'Выберите профиль ученика или создайте новый для этого проекта'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              setError(null);
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-[#F4F8F7] flex items-center justify-center text-[#667D82] cursor-pointer"
            aria-label="Закрыть окно импорта"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {!preview && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                dragOver
                  ? 'border-[#20B5A7] bg-[#EAF8F6]'
                  : 'border-[#CFE0DD] bg-[#F8FBFA]'
              }`}
            >
              <Upload className="w-10 h-10 text-[#20B5A7] mx-auto mb-3" />
              <p className="font-display font-bold text-base text-[#263D45]">
                Перетащи ZIP-файл проекта сюда
              </p>
              <p className="text-sm text-[#667D82] mt-1 mb-4">
                или выбери архив со своего компьютера / флешки
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Проверяем архив...' : 'Выбрать ZIP-файл'}
              </button>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-2xl bg-[#FFF3EF] border border-[#F28C69] text-[#8E351B] flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[#F28C69]" />
              <div className="text-sm">
                <div className="font-bold">Внимание</div>
                <div className="mt-0.5">{error}</div>
              </div>
            </div>
          )}

          {preview && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#168E86]">
                    Предпросмотр проекта из ZIP
                  </span>
                  <span className="text-xs font-mono-code text-[#667D82]">
                    {preview.project.projectId}
                  </span>
                </div>
                <div className="font-display font-bold text-lg text-[#263D45]">
                  {preview.project.runnerGame?.startScreen?.title ||
                    preview.project.gameBrief.title ||
                    'Игра без названия'}
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm text-[#263D45] pt-1">
                  <div>
                    <span className="text-[#667D82]">Автор в архиве:</span>{' '}
                    <strong>{preview.project.studentDisplayName}</strong> ({preview.project.badgeId})
                  </div>
                  <div className="tabular-nums">
                    <span className="text-[#667D82]">Монеты:</span>{' '}
                    <strong>{preview.project.coins.balance} ReCoins</strong>
                  </div>
                  <div>
                    <span className="text-[#667D82]">Уровней:</span>{' '}
                    <strong>{preview.project.runnerGame?.levels?.length ?? 1}</strong>
                  </div>
                  <div>
                    <span className="text-[#667D82]">Точка:</span>{' '}
                    <strong>{preview.manifest.checkpointId}</strong>
                  </div>
                </div>
              </div>

              {/* Target Profile Selector when opened without an active profile */}
              {!activeProfile && (
                <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
                    <UserCheck className="w-4 h-4 text-[#168E86]" />
                    <span>В какой профиль загрузить эту игру?</span>
                  </div>
                  <select
                    value={selectedProfileId}
                    onChange={(e) => setSelectedProfileId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm font-semibold text-[#263D45]"
                  >
                    {profiles.map((p) => (
                      <option key={p.profileId} value={p.profileId}>
                        {p.displayName} ({p.badgeId})
                      </option>
                    ))}
                    <option value="__new__">+ Создать новый профиль ученика</option>
                  </select>

                  {selectedProfileId === '__new__' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newFirst}
                        onChange={(e) => setNewFirst(e.target.value)}
                        placeholder="Имя ученика"
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm"
                      />
                      <input
                        type="text"
                        value={newLast}
                        onChange={(e) => setNewLast(e.target.value)}
                        placeholder="Фамилия ученика"
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm"
                      />
                    </div>
                  )}
                </div>
              )}

              {(preview.missingAssets.length > 0 || preview.checksumWarnings.length > 0) && (
                <div className="p-3 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-xs text-[#6E500B] space-y-1">
                  {preview.missingAssets.length > 0 && (
                    <div>
                      <strong>Не найдены файлы:</strong> {preview.missingAssets.join(', ')}. Остальные данные восстановятся.
                    </div>
                  )}
                  {preview.checksumWarnings.length > 0 && (
                    <div>
                      <strong>Внимание к контрольной сумме:</strong> {preview.checksumWarnings.join(', ')}.
                    </div>
                  )}
                </div>
              )}

              {preview.conflictType === 'other-profile' && (
                <div className="p-4 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] space-y-1.5">
                  <div className="text-sm font-bold text-[#6E500B]">
                    Защита чужих проектов
                  </div>
                  <p className="text-xs text-[#6E500B]">
                    Проект с таким ID уже есть у другого профиля ({preview.existingOwnerName || 'другой ученик'}). Импорт создаст независимую копию строго внутри вашего профиля и не затронет чужие сохранения.
                  </p>
                </div>
              )}

              {preview.conflictType === 'same-profile' && (
                <div className="p-4 rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/40 space-y-3">
                  <div className="text-sm font-bold text-[#263D45]">
                    Этот проект уже есть в вашем профиле
                  </div>
                  <p className="text-xs text-[#667D82]">
                    Можно обновить текущую версию без создания дубликата или сохранить отдельную копию.
                  </p>
                  {currentProject && (
                    <button
                      type="button"
                      onClick={handleExportCurrentFirst}
                      className="min-h-[40px] px-3 py-2 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-semibold text-[#263D45] inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#168E86]" />
                      <span>Сначала скачать текущий ZIP</span>
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] text-sm font-semibold text-[#667D82] hover:text-[#263D45] cursor-pointer"
                >
                  Выбрать другой файл
                </button>
                {preview.conflictType === 'same-profile' ? (
                  <>
                    <button
                      type="button"
                      disabled={importing}
                      onClick={() => void handleCommit('copy')}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#9679DD] hover:bg-[#7E60C9] text-white text-sm font-bold cursor-pointer"
                    >
                      Создать копию
                    </button>
                    <button
                      type="button"
                      disabled={importing}
                      onClick={() => void handleCommit('replace')}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Обновить проект</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() =>
                      void handleCommit(preview.conflictType === 'other-profile' ? 'copy' : 'replace')
                    }
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{importing ? 'Восстанавливаем...' : 'Импортировать в профиль'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
