import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileArchive,
  Upload,
  X,
} from 'lucide-react';
import {
  commitImportedProject,
  inspectProjectZip,
  type ParsedZipPreview,
} from '../../storage/zipImport';
import { buildProjectZipBlob, triggerBlobDownload } from '../../storage/zipExport';
import type { Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';

interface ZipImportModalProps {
  isOpen: boolean;
  currentProject: Project | null;
  onClose: () => void;
  onImported: (project: Project) => void;
}

export function ZipImportModal({
  isOpen,
  currentProject,
  onClose,
  onImported,
}: ZipImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedZipPreview | null>(null);
  const [importing, setImporting] = useState(false);

  if (!isOpen) return null;

  const handleFile = async (file: File) => {
    setLoading(true);
    setError(null);
    setPreview(null);
    try {
      const parsed = await inspectProjectZip(file);
      setPreview(parsed);
      soundFx.playSuccess();
    } catch (err) {
      soundFx.playError();
      setError(err instanceof Error ? err.message : 'Не удалось прочитать ZIP-архив.');
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async (mode: 'replace' | 'copy') => {
    if (!preview) return;
    setImporting(true);
    setError(null);
    try {
      const restored = await commitImportedProject(preview, mode);
      soundFx.playReward();
      setPreview(null);
      onImported(restored);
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
                Восстановит паспорт, картинки, прогресс, монеты и комментарии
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

        <div className="p-6 space-y-4">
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
                Перетащи файл RENDERIA_GAME_STUDIO_*.zip сюда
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
                <div className="font-bold">Импорт отменён</div>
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
                    <span className="text-[#667D82]">Автор:</span>{' '}
                    <strong>{preview.project.studentDisplayName}</strong> ({preview.project.badgeId})
                  </div>
                  <div className="tabular-nums">
                    <span className="text-[#667D82]">Монеты:</span>{' '}
                    <strong>{preview.project.coins.balance} ReCoins</strong>
                  </div>
                  <div>
                    <span className="text-[#667D82]">Уровней:</span>{' '}
                    <strong>{preview.project.runnerGame?.levels?.length ?? 3}</strong>
                  </div>
                  <div>
                    <span className="text-[#667D82]">Точка:</span>{' '}
                    <strong>{preview.manifest.checkpointId}</strong>
                  </div>
                  {preview.project.migratedFromV2 && (
                    <div className="col-span-2 text-xs font-bold text-[#6E52B8]">
                      Архив v2.1 автоматически обновлён до конструктора раннера v3.0 (монеты и достижения сохранены).
                    </div>
                  )}
                  <div className="col-span-2 text-xs text-[#667D82]">
                    Экспортировано: {new Date(preview.manifest.exportedAt).toLocaleString('ru-RU')}
                  </div>
                </div>
              </div>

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

              {preview.alreadyExistsLocally && (
                <div className="p-4 rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/40 space-y-3">
                  <div className="text-sm font-bold text-[#263D45]">
                    Проект с таким ID уже есть в этом браузере
                  </div>
                  <p className="text-xs text-[#667D82]">
                    Можно создать отдельную копию или заменить текущую локальную версию. Перед заменой рекомендуем сохранить текущий проект в ZIP.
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
                {preview.alreadyExistsLocally ? (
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
                      <span>Заменить текущую версию</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => void handleCommit('replace')}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{importing ? 'Восстанавливаем...' : 'Восстановить проект'}</span>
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
