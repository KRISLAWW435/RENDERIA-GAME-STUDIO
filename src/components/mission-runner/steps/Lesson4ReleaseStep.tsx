import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  Image as ImageIcon,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Rocket,
  X,
} from 'lucide-react';
import {
  getLesson4State,
  loadProjectBlobIdSet,
  runLesson4PreReleaseCheck,
  withLesson4State,
} from '../../../data/lesson4Config';
import type { RunnerEngineSnapshot } from '../../../engine/gameRuntime';
import { buildStandaloneGameHtml } from '../../../storage/htmlExport';
import type { Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';

interface Lesson4ReleaseStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onGoToStepId: (stepId: string) => void;
  onOpenHtmlExport: () => void;
  onExportZip: () => void;
  onOpenPoster: () => void;
  onOpenCodeLab: () => void;
}

export function Lesson4ReleaseStep({
  project,
  onUpdateProject,
  onGoToStepId,
  onOpenHtmlExport,
  onExportZip,
  onOpenPoster,
  onOpenCodeLab,
}: Lesson4ReleaseStepProps) {
  const l4 = getLesson4State(project);
  const [blobIds, setBlobIds] = useState<Set<string> | undefined>(undefined);
  const [checkingBlobs, setCheckingBlobs] = useState(false);

  const [fullRunOpen, setFullRunOpen] = useState(false);
  const reachedRef = useRef<Set<string>>(new Set(l4.fullRunReachedPhases || []));

  const [buildingHtml, setBuildingHtml] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [htmlError, setHtmlError] = useState<string | null>(null);
  const [htmlByteSize, setHtmlByteSize] = useState<number | null>(null);

  const refreshBlobCheck = useCallback(async () => {
    setCheckingBlobs(true);
    try {
      const ids = await loadProjectBlobIdSet(project.projectId);
      setBlobIds(ids);
      onUpdateProject((prev) =>
        withLesson4State(prev, { releaseCheckedAt: new Date().toISOString() }),
      );
    } finally {
      setCheckingBlobs(false);
    }
  }, [project.projectId, onUpdateProject]);

  useEffect(() => {
    void refreshBlobCheck();
  }, [refreshBlobCheck]);

  const report = useMemo(
    () => runLesson4PreReleaseCheck(project, blobIds),
    [project, blobIds],
  );

  const hasIntro = Boolean(project.runnerGame.introStory?.enabled);
  const hasL3 = (project.runnerGame.levels || []).length >= 3;

  const expectedPhases = useMemo(() => {
    const list: Array<{ id: string; label: string }> = [{ id: 'menu', label: 'Меню' }];
    if (hasIntro) list.push({ id: 'intro', label: 'История' });
    list.push({ id: 'level-0', label: 'Уровень 1' });
    list.push({ id: 'level-1', label: 'Уровень 2' });
    if (hasL3) list.push({ id: 'level-2', label: 'Уровень 3' });
    list.push({ id: 'victory', label: 'Финал' });
    return list;
  }, [hasIntro, hasL3]);

  const markPhaseReached = useCallback(
    (phaseId: string) => {
      if (reachedRef.current.has(phaseId)) return;
      reachedRef.current.add(phaseId);
      const reachedArr = Array.from(reachedRef.current);
      const isVictory = phaseId === 'victory';
      onUpdateProject((prev) =>
        withLesson4State(prev, {
          fullRunReachedPhases: reachedArr,
          ...(isVictory
            ? { fullRunTested: true, fullRunCompletedAt: new Date().toISOString() }
            : {}),
        }),
      );
    },
    [onUpdateProject],
  );

  const handleLaunchPhaseChange = useCallback(
    (phase: 'menu' | 'intro' | 'level') => {
      if (phase === 'menu') markPhaseReached('menu');
      if (phase === 'intro') markPhaseReached('intro');
    },
    [markPhaseReached],
  );

  const handleEngineSnapshot = useCallback(
    (snap: RunnerEngineSnapshot) => {
      if (snap.mode === 'menu') markPhaseReached('menu');
      if (snap.mode === 'playing' || snap.mode === 'levelComplete') {
        markPhaseReached(`level-${snap.levelIndex}`);
      }
      if (snap.mode === 'victory') {
        markPhaseReached(`level-${snap.levelIndex}`);
        markPhaseReached('victory');
      }
    },
    [markPhaseReached],
  );

  const handlePreviewStandaloneHtml = async () => {
    setHtmlError(null);
    setBuildingHtml(true);
    try {
      const res = await buildStandaloneGameHtml(project);
      setPreviewHtml(res.html);
      setHtmlByteSize(res.byteSize);
      onUpdateProject((prev) => withLesson4State(prev, { htmlPreviewChecked: true }));
      soundFx.playSuccess();
    } catch (err) {
      setHtmlError(
        err instanceof Error && err.message
          ? `Не удалось собрать HTML-игру: ${err.message}`
          : 'Не удалось собрать HTML-игру. Проверь, что все обязательные пункты выше зелёные.',
      );
    } finally {
      setBuildingHtml(false);
    }
  };

  const reachedSet = new Set(l4.fullRunReachedPhases || []);
  const htmlReady = Boolean(project.lastHtmlExportAt || l4.htmlPreviewChecked);

  return (
    <div className="space-y-5" data-testid="lesson4-release-step">
      {/* 1. Automatic Pre-Release Check */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              1. Автоматическая проверка перед выпуском
            </h3>
            <p className="text-xs text-[#4C656C] mt-0.5">
              Уровень 3, второй трек музыки и озвучка не обязательны — они не блокируют релиз.
            </p>
          </div>
          <button
            type="button"
            disabled={checkingBlobs}
            onClick={() => void refreshBlobCheck()}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingBlobs ? 'animate-spin' : ''}`} />
            <span>Проверить снова</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {report.items.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl border p-3 flex items-start justify-between gap-2.5 ${
                item.status === 'ok'
                  ? 'bg-[#F4FBF9] border-[#20B5A7]/35'
                  : item.status === 'error'
                    ? 'bg-[#FFF2EC] border-[#F28C69]/70'
                    : 'bg-[#F8FBFA] border-[#DFE9E7]'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {item.status === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
                ) : item.status === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-[#D96B43] shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-[#667D82] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#263D45]">{item.label}</div>
                  <div className="text-[11px] text-[#4C656C] leading-snug mt-0.5">{item.detail}</div>
                </div>
              </div>
              {item.status === 'error' && item.fixStepId && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onGoToStepId(item.fixStepId!);
                  }}
                  className="min-h-[28px] px-2.5 py-1 rounded-lg bg-white border border-[#F28C69] text-[11px] font-extrabold text-[#9B3B1E] hover:bg-[#FFF9F6] shrink-0 cursor-pointer"
                >
                  Исправить
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2. Full Sequential Play-Test */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              2. Финальный тест полной игры
            </h3>
            <p className="text-xs text-[#4C656C] mt-0.5">
              Запусти игру с главного меню и проверь переходы между всеми экранами до финала.
            </p>
          </div>
          <button
            type="button"
            data-testid="lesson4-full-run-btn"
            onClick={() => {
              soundFx.playClick();
              reachedRef.current = new Set(l4.fullRunReachedPhases || []);
              setFullRunOpen(true);
            }}
            className="btn-game btn-game-primary min-h-[44px] px-5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{l4.fullRunTested ? 'Сыграть ещё раз' : 'Запустить полную игру'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {expectedPhases.map((p, idx) => {
            const done = reachedSet.has(p.id);
            return (
              <div key={p.id} className="inline-flex items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1 ${
                    done
                      ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#5B737B]'
                  }`}
                >
                  {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{p.label}</span>
                </span>
                {idx < expectedPhases.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-[#93A9AE]" />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Export & Release */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Rocket className="w-5 h-5 text-[#168E86]" />
          <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
            3. Сборка и экспорт готовой игры
          </h3>
        </div>

        {htmlError && (
          <div className="rounded-2xl bg-[#FFF2EC] border border-[#F28C69] p-3 text-xs font-bold text-[#9B3B1E]">
            {htmlError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#F4FBF9] border border-[#20B5A7]/45 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-display font-extrabold text-[#116E67]">
                Автономная HTML-игра
              </div>
              {htmlReady && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#20B5A7] text-white text-[10px] font-extrabold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Готово</span>
                </span>
              )}
            </div>
            <p className="text-xs text-[#355059] leading-relaxed">
              Единый файл <code className="font-bold">.html</code> с графикой, уровнями и звуками. Открывается в браузере даже без интернета!
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="lesson4-download-html-btn"
                onClick={() => {
                  soundFx.playClick();
                  onOpenHtmlExport();
                }}
                className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Скачать HTML-игру</span>
              </button>
              <button
                type="button"
                data-testid="lesson4-preview-html-btn"
                disabled={buildingHtml}
                onClick={() => void handlePreviewStandaloneHtml()}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#20B5A7]/50 bg-white hover:bg-[#EAF8F6] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {buildingHtml ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
                <span>Проверить HTML в окне</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-display font-extrabold text-[#263D45]">
                Резервная копия проекта (ZIP)
              </div>
              {project.lastZipExportAt && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EAF8F6] text-[#116E67] text-[10px] font-extrabold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Скачан</span>
                </span>
              )}
            </div>
            <p className="text-xs text-[#4C656C] leading-relaxed">
              Сохранит весь проект, ассеты и итоговый отчёт ученика. Этот архив можно снова загрузить в RENDERIA на другом компьютере.
            </p>
            <button
              type="button"
              data-testid="lesson4-download-zip-btn"
              onClick={() => {
                soundFx.playClick();
                onExportZip();
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#EAF1F0] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Archive className="w-4 h-4 text-[#168E86]" />
              <span>Скачать ZIP-проект</span>
            </button>
          </div>
        </div>

        {/* Optional legacy creative tools */}
        <div className="pt-2 border-t border-[#EDF3F2] flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-[#667D82] mr-1">
            Дополнительно (по желанию):
          </span>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onOpenPoster();
            }}
            className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#FAF9FE] text-xs font-bold text-[#4C656C] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#6E52B8]" />
            <span>Создать афишу (Poster Builder)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onOpenCodeLab();
            }}
            className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] text-xs font-bold text-[#4C656C] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-[#168E86]" />
            <span>Заглянуть под капот (Code Lab)</span>
          </button>
        </div>
      </section>

      {/* Full Sequential Playtest Modal */}
      {fullRunOpen && (
        <div className="fixed inset-0 z-50 bg-[#0d191e] flex flex-col">
          <PlayPreviewStage
            project={project}
            activeLevelIndex={0}
            previewTarget="menu"
            autoStartLevel={false}
            fullscreenOnly={true}
            standaloneFullscreen={true}
            showIntroStory={true}
            allowDebugToggles={false}
            defaultShowSafeZones={false}
            onCloseFullscreen={() => setFullRunOpen(false)}
            onLaunchPhaseChange={handleLaunchPhaseChange}
            onEngineSnapshot={handleEngineSnapshot}
          />
        </div>
      )}

      {/* Standalone HTML Sandboxed Preview Modal */}
      {previewHtml && (
        <div className="fixed inset-0 z-50 bg-[#102026]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl w-full max-w-5xl h-[86dvh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DFE9E7] flex items-center justify-between gap-2 bg-[#F8FBFA]">
              <div className="text-xs sm:text-sm font-display font-extrabold text-[#263D45]">
                Проверка автономного HTML-файла{' '}
                {htmlByteSize ? `(${(htmlByteSize / 1024).toFixed(0)} КБ)` : ''}
              </div>
              <button
                type="button"
                onClick={() => setPreviewHtml(null)}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#263D45] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Закрыть</span>
              </button>
            </div>
            <iframe
              title="Проверка автономной HTML-игры"
              sandbox="allow-scripts allow-same-origin"
              srcDoc={previewHtml}
              className="w-full flex-1 border-0 bg-[#0d191e]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
