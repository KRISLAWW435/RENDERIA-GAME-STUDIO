import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  Monitor,
  Smartphone,
  X,
} from 'lucide-react';
import { buildStandaloneGameHtml, type HtmlExportResult } from '../../storage/htmlExport';
import { appendBuildEvent } from '../../storage/projectFactory';
import { triggerBlobDownload } from '../../storage/zipExport';
import type { Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';

interface HtmlExportModalProps {
  isOpen: boolean;
  project: Project;
  onClose: () => void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function HtmlExportModal({
  isOpen,
  project,
  onClose,
  onUpdateProject,
}: HtmlExportModalProps) {
  const [building, setBuilding] = useState(false);
  const [result, setResult] = useState<HtmlExportResult | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setDownloaded(false);
      setError(null);
      return;
    }
    let active = true;
    setBuilding(true);
    buildStandaloneGameHtml(project)
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Не удалось собрать HTML-файл.');
        }
      })
      .finally(() => {
        if (active) setBuilding(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, project]);

  if (!isOpen) return null;

  const sizeMb = result ? result.byteSize / (1024 * 1024) : 0;
  const isLarge = sizeMb > 10;

  const handleDownload = () => {
    if (!result) return;
    const blob = new Blob([result.html], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, result.fileName);
    const now = new Date().toISOString();
    onUpdateProject((prev) => ({
      ...prev,
      lastHtmlExportAt: now,
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        'Экспорт автономного HTML',
        `Собран файл ${result.fileName} (${Math.max(1, Math.round(result.byteSize / 1024))} КБ).`,
      ),
    }));
    soundFx.playReward();
    setDownloaded(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B2E35]/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="html-export-title"
    >
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-[#DFE9E7] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center">
              <FileCode2 className="w-5 h-5" />
            </div>
            <div>
              <h2 id="html-export-title" className="font-display font-extrabold text-lg text-[#263D45]">
                Скачать игру как отдельный HTML-файл
              </h2>
              <p className="text-xs text-[#667D82]">
                Вся графика, музыка, уровни и игровой движок упакованы в один файл без интернета
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-[#F4F8F7] flex items-center justify-center text-[#667D82] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-4 rounded-2xl bg-[#FFF3EF] border border-[#F28C69] text-sm text-[#8E351B]">
              {error}
            </div>
          )}

          {result && (
            <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#667D82]">Готовый файл релиза</div>
                <div className="font-display font-extrabold text-base text-[#263D45]">
                  {result.fileName}
                </div>
                <div className="text-xs text-[#168E86] font-semibold tabular-nums mt-0.5">
                  Размер: {sizeMb >= 1 ? `${sizeMb.toFixed(2)} МБ` : `${Math.max(1, Math.round(result.byteSize / 1024))} КБ`} ·{' '}
                  Уровней: {project.runnerGame.levels.length}
                </div>
              </div>

              <button
                type="button"
                disabled={building}
                onClick={handleDownload}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-sm inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>Скачать HTML-игру</span>
              </button>
            </div>
          )}

          {isLarge && (
            <div className="p-3.5 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] text-xs text-[#6E500B] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D99B16]" />
              <span>
                Файл получился больше 10 МБ (скорее всего из-за большого аудиотрека или крупных PNG). Он всё равно откроется, но пересылать через мессенджер проще лёгкий файл.
              </span>
            </div>
          )}

          {downloaded && (
            <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7] text-xs font-bold text-[#168E86] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Игра скачана! Теперь проверь её двойным кликом отдельно от студии.</span>
            </div>
          )}

          {/* Launch guide */}
          <div className="space-y-3">
            <h3 className="font-display font-extrabold text-sm text-[#263D45]">
              Как открыть скачанную игру:
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] space-y-1.5">
                <div className="font-bold text-[#263D45] flex items-center gap-1.5">
                  <Monitor className="w-4 h-4 text-[#20B5A7]" />
                  <span>На компьютере (Windows / Mac)</span>
                </div>
                <p className="text-[#667D82] leading-relaxed">
                  Открой папку «Загрузки» и нажми дважды на файл <strong>.html</strong> — игра запустится в Chrome или Edge полностью офлайн.
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] space-y-1.5">
                <div className="font-bold text-[#263D45] flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#9679DD]" />
                  <span>На телефоне (Android / iPhone)</span>
                </div>
                <p className="text-[#667D82] leading-relaxed">
                  Android: открой файл через Chrome или «Мои файлы». iPhone: в «Файлы» выбери «Поделиться → Открыть в браузере» (Safari) или размести в папке локально.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
