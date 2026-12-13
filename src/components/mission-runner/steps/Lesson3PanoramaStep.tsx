import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FolderOpen,
  Image as ImageIcon,
  Play,
  Square,
  Upload,
} from 'lucide-react';
import { resolvePresetAssetDataUrl } from '../../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import { saveCustomAssetToLibrary } from '../../../storage/profileAssetLibrary';
import {
  appendBuildEvent,
  ensureLesson3Level2FromLevel1,
} from '../../../storage/projectFactory';
import { UNASSIGNED_PROFILE_ID, type Project } from '../../../types/project';
import {
  PANORAMA_ASPECT_PRESETS,
  type PanoramaAspectPreset,
  buildLesson3PanoramaPrompt,
  calculatePanoramaSizing,
  evaluatePanoramaDimensions,
} from '../../../utils/lesson3Prompts';
import { resolveLevelBackgroundContrastVeil } from '../../../utils/platformNormalization';
import { soundFx } from '../../../utils/soundFx';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';

interface Lesson3PanoramaStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () =>
        resolve({ width: img.naturalWidth || 1280, height: img.naturalHeight || 540 });
      img.onerror = () => reject(new Error('Файл не распознан как изображение'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Lesson3PanoramaStep({
  project,
  onUpdateProject,
}: Lesson3PanoramaStepProps) {
  const l3 = project.missions?.['mission-03']?.lesson3;
  const level2 = project.runnerGame.levels[1];
  const [presetId, setPresetId] = useState<PanoramaAspectPreset>(
    l3?.customPanoramaAspect || level2?.panoramicAspectPreset || '4:1',
  );
  const [customScene, setCustomScene] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [autoPan, setAutoPan] = useState(true);
  const [previewSrc, setPreviewSrc] = useState('');
  const [previewDims, setPreviewDims] = useState<{ width: number; height: number } | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activePanoramaRef = l3?.customPanoramaRef || level2?.backgroundRef || '';
  const sizing = useMemo(
    () => calculatePanoramaSizing(level2 || project.runnerGame.levels[0], presetId),
    [level2, project.runnerGame.levels, presetId],
  );
  const promptText = useMemo(
    () =>
      buildLesson3PanoramaPrompt({
        presetId,
        customScene,
        brief: project.gameBrief,
      }),
    [presetId, customScene, project.gameBrief],
  );
  const dimsFeedback = useMemo(
    () =>
      evaluatePanoramaDimensions(previewDims?.width, previewDims?.height, presetId),
    [previewDims, presetId],
  );

  // Resolve active panorama preview URL & dimensions
  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';

    async function loadPreview() {
      if (!activePanoramaRef) {
        setPreviewSrc('');
        setPreviewDims(null);
        return;
      }
      if (activePanoramaRef.startsWith('blob:')) {
        const assetId = activePanoramaRef.slice(5);
        const assetMeta = project.assets.find((a) => a.assetId === assetId);
        const blob = await getAssetBlob(project.projectId, assetId);
        if (cancelled) return;
        if (blob) {
          objectUrl = URL.createObjectURL(blob.blob);
          setPreviewSrc(objectUrl);
          if (assetMeta?.width && assetMeta?.height) {
            setPreviewDims({ width: assetMeta.width, height: assetMeta.height });
          } else {
            const img = new Image();
            img.onload = () => {
              if (!cancelled) {
                setPreviewDims({ width: img.naturalWidth, height: img.naturalHeight });
              }
            };
            img.src = objectUrl;
          }
          return;
        }
      }
      const presetUrl = activePanoramaRef.startsWith('preset:')
        ? resolvePresetAssetDataUrl(activePanoramaRef)
        : activePanoramaRef;
      setPreviewSrc(presetUrl || '');
      if (presetUrl) {
        const img = new Image();
        img.onload = () => {
          if (!cancelled) {
            setPreviewDims({ width: img.naturalWidth, height: img.naturalHeight });
          }
        };
        img.src = presetUrl;
      }
    }

    void loadPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activePanoramaRef, project.projectId, project.assets]);

  // Smooth auto-pan animation
  useEffect(() => {
    if (!autoPan || !previewSrc) return;
    let raf = 0;
    let start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const cycle = (elapsed * 14) % 200;
      const pct = cycle <= 100 ? cycle : 200 - cycle;
      setScrollPct(pct);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoPan, previewSrc]);

  const applyPanoramaToProject = (
    ref: string,
    assetId: string,
    nextPreset: PanoramaAspectPreset,
    newAssetRecord?: Project['assets'][number],
  ) => {
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const ensuredLevels = ensureLesson3Level2FromLevel1(prev.runnerGame, {
        panoramaRef: ref,
        panoramaAspect: nextPreset,
      });
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensuredLevels,
        },
        assets: newAssetRecord
          ? [...prev.assets.filter((a) => a.assetId !== newAssetRecord.assetId), newAssetRecord]
          : prev.assets,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              customPanoramaAssetId: assetId,
              customPanoramaRef: ref,
              customPanoramaAspect: nextPreset,
              level2Created: true,
            },
          },
        },
      };
    });
  };

  const handleUploadPanorama = async (file: File) => {
    setBusy(true);
    setUploadError('');
    try {
      const dims = await readImageDimensions(file);
      const id = `l3-panorama-${Date.now()}`;
      const ref = `blob:${id}`;
      await saveAssetBlob(project.projectId, id, file, file.name);
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId || UNASSIGNED_PROFILE_ID,
        category: 'backgrounds',
        title: customScene.trim() || `Панорама Уровня 2 (${presetId})`,
        tags: [presetId, 'Панорама'],
        purpose: 'background',
        materialRole: 'background',
        blob: file,
        fileName: file.name,
        width: dims.width,
        height: dims.height,
        hasAlpha: false,
        source: 'lesson3-wizard',
        aspectPreset: presetId,
      });

      const now = new Date().toISOString();
      setPreviewDims(dims);
      applyPanoramaToProject(ref, id, presetId, {
        assetId: id,
        fileName: file.name,
        mimeType: file.type || 'image/png',
        size: file.size,
        width: dims.width,
        height: dims.height,
        hasAlpha: false,
        purpose: 'background',
        label: customScene.trim() || `Панорама Уровня 2 (${presetId})`,
        createdAt: now,
      });
      onUpdateProject((prev) => ({
        ...prev,
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Добавлена панорама Уровня 2',
          `${dims.width}×${dims.height} px · ${presetId}`,
        ),
      }));
      soundFx.playSuccess();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось загрузить панораму',
      );
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      soundFx.playClick();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      soundFx.playError();
    }
  };

  const activeContrast = level2?.backgroundContrast || 'natural';
  const contrastVeil = resolveLevelBackgroundContrastVeil(activeContrast);

  const updatePanoramaContrast = (nextContrast: 'natural' | 'softer' | 'lighter') => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const ensuredLevels = ensureLesson3Level2FromLevel1(prev.runnerGame, {
        panoramaRef: activePanoramaRef || undefined,
        panoramaAspect: presetId,
      }).map((lvl, idx) =>
        idx === 1 ? { ...lvl, backgroundContrast: nextContrast } : lvl,
      );
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensuredLevels,
        },
      };
    });
  };

  const containerAspect = previewDims && previewDims.height > 0 ? previewDims.width / previewDims.height : 4;
  const maxTravelFactor = Math.max(0, 1 - 1.777 / Math.max(1.777, containerAspect));

  return (
    <div className="space-y-6" data-testid="lesson3-panorama-step">
      {/* Aspect Preset + Sizing Calculator */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
        <div className="space-y-1">
          <div className="text-xs font-extrabold text-[#168E86]">
            Шаг 6 · Широкий фон без растяжения
          </div>
          <h3 className="font-display font-extrabold text-lg text-[#263D45]">
            Выбери ширину фона для Уровня 2
          </h3>
          <p className="text-xs text-[#667D82]">
            Фон сохраняет высоту игрового экрана и плавно движется за героем на всём пути до портала. Можно загрузить свою панораму или выбрать готовую в Библиотеке.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {PANORAMA_ASPECT_PRESETS.map((p) => {
            const active = presetId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setPresetId(p.id);
                }}
                className={`p-3.5 rounded-2xl border-2 text-left space-y-1 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#F5F2FC] border-[#9679DD]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#9679DD]'
                }`}
              >
                <div className="font-display font-extrabold text-sm text-[#263D45]">
                  {p.label}
                </div>
                <div className="text-[11px] font-bold text-[#6E52B8]">
                  {p.recommendedColsRange}
                </div>
                <p className="text-[11px] text-[#667D82] leading-snug">{p.hint}</p>
              </button>
            );
          })}
        </div>

        {/* Calculator Readout */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4">
          <div>
            <div className="text-[11px] font-bold text-[#667D82]">Окно игры (камера)</div>
            <div className="font-display font-extrabold text-base text-[#263D45] tabular-nums">
              {sizing.viewportWidth}×{sizing.viewportHeight} px
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#667D82]">Длина Уровня 2</div>
            <div className="font-display font-extrabold text-base text-[#263D45] tabular-nums">
              {sizing.levelCols} кол. · {sizing.levelLengthPx} px
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#168E86]">Идеальный размер фона</div>
            <div className="font-display font-extrabold text-base text-[#168E86] tabular-nums">
              {sizing.idealRenderWidthPx}×{sizing.idealRenderHeightPx} px
            </div>
          </div>
        </div>
      </div>

      {/* Prompt & Upload */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-display font-extrabold text-base text-[#263D45]">
            Промпт широкой панорамы
          </div>
          <button
            type="button"
            onClick={() => void handleCopyPrompt()}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F2EE] border border-[#20B5A7]/50 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Скопирован!' : 'Скопировать промпт'}</span>
          </button>
        </div>

        <input
          type="text"
          value={customScene}
          onChange={(e) => setCustomScene(e.target.value)}
          placeholder="Что видно на панораме? Например: от древних руин через мост к светящейся башне"
          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
        />

        <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 text-xs text-[#263D45] leading-relaxed select-all">
          {promptText}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleUploadPanorama(file);
          }}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            data-testid="lesson3-upload-panorama-btn"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{l3?.customPanoramaRef ? 'Заменить панораму' : 'Загрузить панораму'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setLibraryOpen(true);
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs sm:text-sm font-bold text-[#263D45] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-[#168E86]" />
            <span>Выбрать из библиотеки</span>
          </button>
        </div>

        {uploadError && (
          <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {previewSrc && (
          <div
            className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
              dimsFeedback.isNarrowWarning
                ? 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E5109]'
                : 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#168E86]'
            }`}
          >
            {dimsFeedback.isNarrowWarning ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#D99B16]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{dimsFeedback.message}</span>
          </div>
        )}
      </div>

      {/* Live Aspect-Preserving Scroll Preview */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-display font-extrabold text-sm text-[#263D45]">
            Живой просмотр прокрутки камеры (16:9 без растяжения)
          </div>
          {previewSrc && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setAutoPan((v) => !v);
              }}
              className="min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {autoPan ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoPan ? 'Пауза обзора' : 'Автопрокрутка'}</span>
            </button>
          )}
        </div>

        <div className="space-y-1.5" data-testid="lesson3-panorama-contrast">
          <div className="text-xs font-extrabold text-[#263D45]">
            Выразительность фона (влияет только на задний фон, персонаж и платформы остаются яркими)
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'natural', label: 'Естественный', hint: 'Как нарисовано' },
                { id: 'softer', label: 'Мягче', hint: 'Спокойнее для глаз' },
                { id: 'lighter', label: 'Светлее', hint: 'Чётче читается герой' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`panorama-contrast-${opt.id}`}
                onClick={() => updatePanoramaContrast(opt.id)}
                className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                  activeContrast === opt.id
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                    : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                <div className="text-xs font-extrabold">{opt.label}</div>
                <div className="text-[10px] text-[#667D82]">{opt.hint}</div>
              </button>
            ))}
          </div>
        </div>

        {previewSrc ? (
          <div className="space-y-3">
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-[#DFE9E7] bg-[#162B31]">
              <img
                src={previewSrc}
                alt="Превью панорамы Уровня 2"
                className="absolute top-0 left-0 h-full w-auto max-w-none select-none pointer-events-none"
                style={{
                  transform: `translateX(-${(scrollPct * maxTravelFactor).toFixed(2)}%)`,
                }}
              />
              {contrastVeil.alpha > 0 && (
                <div
                  data-testid="panorama-contrast-veil"
                  className="absolute inset-0 pointer-events-none"
                  style={{ backgroundColor: contrastVeil.color }}
                />
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] font-bold text-[#667D82] whitespace-nowrap">
                Позиция камеры:
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(scrollPct)}
                onChange={(e) => {
                  setAutoPan(false);
                  setScrollPct(Number(e.target.value));
                }}
                className="flex-1 accent-[#20B5A7]"
              />
              <span className="text-[11px] font-bold text-[#263D45] tabular-nums w-10 text-right">
                {Math.round(scrollPct)}%
              </span>
            </div>
          </div>
        ) : (
          <div className="aspect-video rounded-2xl border border-dashed border-[#B7D1CD] bg-white flex flex-col items-center justify-center gap-2 p-6 text-center">
            <ImageIcon className="w-8 h-8 text-[#20B5A7]" />
            <p className="text-xs text-[#667D82] max-w-md">
              Загрузи широкую панораму или выбери фон из Библиотеки — здесь сразу появится плавная горизонтальная прокрутка.
            </p>
          </div>
        )}
      </div>

      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        initialCategory="backgrounds"
        selectionMode
        selectionButtonLabel="Выбрать фоном Уровня 2"
        onClose={() => setLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord, entry }) => {
          setLibraryOpen(false);
          const nextPreset = entry.aspectPreset || presetId;
          setPresetId(nextPreset);
          applyPanoramaToProject(
            ref,
            assetRecord?.assetId || entry.id,
            nextPreset,
            assetRecord,
          );
        }}
      />
    </div>
  );
}
