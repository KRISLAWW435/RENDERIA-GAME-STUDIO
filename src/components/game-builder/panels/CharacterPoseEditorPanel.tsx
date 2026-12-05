import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Eraser,
  ExternalLink,
  Film,
  Scissors,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  NEUTRAL_HERO_PRESETS,
  preloadStarterRasterAssets,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { saveAssetBlob } from '../../../storage/indexeddb';
import {
  appendBuildEvent,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type { PoseKey, Project } from '../../../types/project';
import { runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage } from '../../common/SpriteImage';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { VideoRunAnimationPanel } from '../../mission-runner/steps/VideoRunAnimationPanel';

export const POSE_SLOTS: Array<{ key: PoseKey; label: string; shortLabel: string }> = [
  { key: 'idle', label: 'Idle (спокойная)', shortLabel: 'Idle' },
  { key: 'runA', label: 'Run A (шаг 1)', shortLabel: 'Run A' },
  { key: 'runB', label: 'Run B (шаг 2)', shortLabel: 'Run B' },
  { key: 'jump', label: 'Jump (прыжок)', shortLabel: 'Jump' },
  { key: 'fall', label: 'Fall (бонус)', shortLabel: 'Fall' },
];

interface CharacterPoseEditorPanelProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenSpriteCutter: () => void;
  onPosesConfirmed?: () => void;
  posesConfirmed?: boolean;
  rasterUrls?: Record<string, string>;
  compact?: boolean;
}

export function CharacterPoseEditorPanel({
  project,
  onUpdateProject,
  onOpenSpriteCutter,
  onPosesConfirmed,
  posesConfirmed = false,
  rasterUrls: externalRasterUrls,
  compact = false,
}: CharacterPoseEditorPanelProps) {
  const cfg = project.runnerGame;
  const poseUploadRef = useRef<HTMLInputElement>(null);
  const [uploadPoseTarget, setUploadPoseTarget] = useState<PoseKey>('idle');
  const [runPreviewTick, setRunPreviewTick] = useState(0);
  const [alphaWarning, setAlphaWarning] = useState<string | null>(null);
  const [rejectedPoseFile, setRejectedPoseFile] = useState<File | null>(null);
  const [whiteBgOpen, setWhiteBgOpen] = useState(false);
  const [videoRunOpen, setVideoRunOpen] = useState(false);
  const [advancedSlotsOpen, setAdvancedSlotsOpen] = useState(() => project.experienceMode === 'pro' || !compact);
  const [localRasterUrls, setLocalRasterUrls] = useState<Record<string, string>>({});

  const rasterUrls = externalRasterUrls ?? localRasterUrls;
  const multiRunFrames = cfg.character.runFrames && cfg.character.runFrames.length >= 2
    ? cfg.character.runFrames
    : null;
  const runFps = cfg.character.runVideoMeta?.fps || 10;

  useEffect(() => {
    const count = multiRunFrames ? multiRunFrames.length : 2;
    const ms = multiRunFrames ? Math.max(60, Math.round(1000 / runFps)) : 280;
    const id = window.setInterval(() => setRunPreviewTick((t) => (t + 1) % count), ms);
    return () => window.clearInterval(id);
  }, [multiRunFrames, runFps]);

  useEffect(() => {
    if (externalRasterUrls) return;
    let active = true;
    const refs = NEUTRAL_HERO_PRESETS.flatMap((h) => Object.values(h.poses));
    preloadStarterRasterAssets(refs)
      .then(async () => {
        const pairs = await Promise.all(
          Array.from(new Set(refs)).map(
            async (r) => [r, await resolvePresetAssetDataUrlAsync(r)] as const,
          ),
        );
        if (!active) return;
        const map: Record<string, string> = {};
        for (const [k, v] of pairs) {
          if (v) map[k] = v;
        }
        setLocalRasterUrls(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [externalRasterUrls]);

  const resolveThumb = (ref: string): string | undefined => {
    if (!ref) return undefined;
    return rasterUrls[ref] || (ref.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : undefined) || undefined;
  };

  const hasCustomPose = Object.values(cfg.character.poses).some((v) => v.startsWith('blob:'));

  const saveValidatedPoseFile = async (
    file: File,
    targetPose: PoseKey,
    technicalCheck?: Awaited<ReturnType<typeof runTechnicalImageCheck>>,
  ) => {
    const assetId = `pose-${targetPose}-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;
    const now = new Date().toISOString();
    onUpdateProject((prev) => ({
      ...prev,
      assets: [
        {
          assetId,
          fileName: file.name,
          mimeType: file.type || 'image/png',
          size: file.size,
          hasAlpha: technicalCheck?.hasAlpha,
          alphaRatio: technicalCheck?.alphaRatio,
          poseSlot: targetPose,
          purpose: 'character',
          label: `Поза ${targetPose}: ${file.name}`,
          createdAt: now,
        },
        ...prev.assets,
      ],
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          singlePoseMode: false,
          poses: {
            ...prev.runnerGame.character.poses,
            [targetPose]: ref,
          },
          poseWorkflow: {
            ...(prev.runnerGame.character.poseWorkflow || {}),
            [targetPose]: {
              status: 'verified',
              technicalCheck,
              updatedAt: now,
              source: 'upload',
            },
          },
        },
      },
      achievements: unlockAchievementOnce(
        unlockAchievementOnce(prev.achievements, 'my-hero', prev.activeMissionId),
        'hero-alive',
        'mission-02',
      ),
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        `Обновлена поза ${targetPose}`,
        `Загружен файл «${file.name}» для слота ${targetPose}.`,
      ),
    }));
    onPosesConfirmed?.();
    soundFx.playSuccess();
  };

  const handleSinglePoseUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const check = await runTechnicalImageCheck(file, 'character');
    if (!check.passed) {
      soundFx.playError();
      setRejectedPoseFile(file);
      const errText =
        check.warnings[0] ||
        `Файл «${file.name}» не прошёл проверку прозрачности/размера. Удали белый фон в PhotoRoom или нажми кнопку очистки ниже.`;
      setAlphaWarning(errText);
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            poseWorkflow: {
              ...(prev.runnerGame.character.poseWorkflow || {}),
              [uploadPoseTarget]: {
                ...(prev.runnerGame.character.poseWorkflow?.[uploadPoseTarget] || {}),
                status: !check.hasAlpha && !check.isClipped ? 'needs_bg_removal' : 'error',
                technicalCheck: check,
                errorMessage: errText,
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      }));
      return;
    }
    setAlphaWarning(null);
    setRejectedPoseFile(null);
    await saveValidatedPoseFile(file, uploadPoseTarget, check);
  };

  const handleApplyIdleToAllPoses = () => {
    const idleRef = cfg.character.poses.idle;
    if (!idleRef) return;
    const now = new Date().toISOString();
    soundFx.playSuccess();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          singlePoseMode: true,
          runFrames: undefined,
          runVideoMeta: undefined,
          poses: {
            idle: idleRef,
            runA: idleRef,
            runB: idleRef,
            jump: idleRef,
            fall: idleRef,
          },
          poseWorkflow: {
            idle: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
            runA: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
            runB: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
            jump: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
            fall: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
          },
        },
      },
      achievements: unlockAchievementOnce(prev.achievements, 'hero-alive', 'mission-02'),
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        'Единая поза героя для движения',
        'Базовый спрайт героя подключён ко всем слотам движения — движок добавит плавный прыжок и наклон.',
      ),
    }));
    onPosesConfirmed?.();
  };

  const renderPoseImage = (ref: string, alt: string, className: string) => {
    if (!ref) return <span className="text-[10px] text-[#667D82] self-center">—</span>;
    if (ref.startsWith('blob:')) {
      return (
        <AssetBlobImage
          projectId={project.projectId}
          assetId={ref.slice(5)}
          alt={alt}
          className={className}
        />
      );
    }
    const src = resolveThumb(ref);
    return src ? (
      <img src={src} alt={alt} className={className} />
    ) : (
      <span className="text-[10px] text-[#667D82] self-center">—</span>
    );
  };

  const activeRunRef = multiRunFrames
    ? multiRunFrames[runPreviewTick % multiRunFrames.length]
    : runPreviewTick % 2 === 0
      ? cfg.character.poses.runA || cfg.character.poses.idle
      : cfg.character.poses.runB || cfg.character.poses.idle;

  return (
    <div className="space-y-4">
      {/* 1. Kid-friendly run animation formula + live preview */}
      <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Текущий герой: {cfg.character.name}
            </div>
            <p className="text-xs text-[#667D82] mt-0.5">
              {multiRunFrames
                ? `Подключена плавная анимация из ${multiRunFrames.length} кадров бега из видео.`
                : (
                  <>
                    Когда кадры <strong className="text-[#263D45]">Шаг 1</strong> и{' '}
                    <strong className="text-[#263D45]">Шаг 2</strong> быстро меняются, герой оживает и бежит по трассе!
                  </>
                )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setVideoRunOpen((v) => !v);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Film className="w-3.5 h-3.5" />
              <span>
                {videoRunOpen ? 'Скрыть мастер видео' : 'Создать анимацию бега из видео'}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenSpriteCutter}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Нарезать лист 2×2 / PhotoRoom</span>
            </button>
            {onPosesConfirmed && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playSuccess();
                  onPosesConfirmed();
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer border ${
                  hasCustomPose || posesConfirmed
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                    : 'bg-white border-[#20B5A7] hover:bg-[#EAF8F6] text-[#168E86]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {hasCustomPose || posesConfirmed
                    ? 'Позы подтверждены ✓'
                    : 'Подтвердить текущего героя'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Visual Run Cycle + Align Poses Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <div className="lg:col-span-4 rounded-xl bg-white border border-[#DFE9E7] p-3 flex items-center gap-3">
            <div className="w-16 h-16 rounded-xl bg-[#EAF8F6] border-b-2 border-[#20B5A7] flex items-end justify-center p-1 shrink-0">
              {renderPoseImage(activeRunRef, 'Живой бег героя', 'max-h-14 w-auto object-contain')}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold text-[#168E86]">
                Живой цикл бега
              </div>
              <div className="text-xs font-bold text-[#263D45]">
                {multiRunFrames
                  ? `Видео-кадр ${(runPreviewTick % multiRunFrames.length) + 1} из ${multiRunFrames.length}`
                  : runPreviewTick % 2 === 0
                    ? 'Кадр Run A (Шаг 1)'
                    : 'Кадр Run B (Шаг 2)'}
              </div>
              <p className="text-[11px] text-[#667D82] leading-snug mt-0.5">
                Проверяй в Play Preview, как герой прыгает и не висит над землёй.
              </p>
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl bg-white border border-[#DFE9E7] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45]">
              <span>Align Poses (единая линия земли)</span>
              <span className="text-[#667D82]">Покой · Шаг 1 · Шаг 2 · Прыжок · Падение</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 items-end">
              {POSE_SLOTS.map((slot) => {
                const ref = cfg.character.poses[slot.key];
                return (
                  <div key={slot.key} className="text-center space-y-1">
                    <div className="h-14 flex items-end justify-center border-b-2 border-[#20B5A7] bg-[#F8FBFA] rounded-t-lg p-1">
                      {renderPoseImage(ref, slot.label, 'max-h-12 w-auto object-contain')}
                    </div>
                    <div className="text-[10px] font-bold text-[#263D45]">{slot.shortLabel}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {videoRunOpen && (
        <VideoRunAnimationPanel
          project={project}
          onUpdateProject={onUpdateProject}
          onSaved={() => {
            setVideoRunOpen(false);
            onPosesConfirmed?.();
          }}
          onCancel={() => setVideoRunOpen(false)}
        />
      )}

      {/* 2. Ready Studio Raster Presets */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#263D45]">
            Готовые герои студии (прозрачный PNG)
          </span>
          <button
            type="button"
            onClick={handleApplyIdleToAllPoses}
            className="text-[11px] font-bold text-[#6E52B8] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Быстрый вариант: одна поза для всех движений</span>
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {NEUTRAL_HERO_PRESETS.map((cp) => {
            const selected = cfg.character.presetId === cp.id && !hasCustomPose;
            return (
              <button
                key={cp.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const now = new Date().toISOString();
                  onUpdateProject((prev) => ({
                    ...prev,
                    runnerGame: {
                      ...prev.runnerGame,
                      character: {
                        ...prev.runnerGame.character,
                        presetId: cp.id,
                        name: cp.name,
                        singlePoseMode: false,
                        runFrames: undefined,
                        runVideoMeta: undefined,
                        poses: { ...cp.poses },
                        poseWorkflow: {
                          idle: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                          runA: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                          runB: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                          jump: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                          fall: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                        },
                      },
                    },
                    achievements: unlockAchievementOnce(
                      prev.achievements,
                      'my-hero',
                      prev.activeMissionId,
                    ),
                    buildEvents: appendBuildEvent(
                      prev.buildEvents,
                      `Выбран герой ${cp.name}`,
                      'Подключён растровый спрайт персонажа с прозрачным фоном.',
                    ),
                  }));
                  onPosesConfirmed?.();
                }}
                className={`p-2.5 rounded-2xl border text-center space-y-1 cursor-pointer transition-colors ${
                  selected
                    ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <img
                  src={resolveThumb(cp.poses.idle)}
                  alt={cp.name}
                  className="h-14 w-auto mx-auto object-contain"
                />
                <div className="text-[11px] font-bold text-[#263D45] leading-tight">
                  {cp.name}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Hero Scale Slider */}
      <label className="block text-xs p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7]">
        <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
          <span>Масштаб героя на трассе</span>
          <span>{Math.round(cfg.character.scale * 100)}%</span>
        </div>
        <input
          type="range"
          min={70}
          max={140}
          value={Math.round(cfg.character.scale * 100)}
          onChange={(e) =>
            onUpdateProject((prev) => ({
              ...prev,
              runnerGame: {
                ...prev.runnerGame,
                character: {
                  ...prev.runnerGame.character,
                  scale: Number(e.target.value) / 100,
                },
              },
            }))
          }
          className="w-full accent-[#20B5A7]"
        />
      </label>

      {alphaWarning && (
        <div className="p-3 rounded-2xl bg-[#FFF8E6] border border-[#F3C54A] text-[11px] text-[#6E5109] space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 font-semibold leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#D98B14] mt-0.5" />
              <span>{alphaWarning}</span>
            </div>
            <button
              type="button"
              aria-label="Закрыть предупреждение"
              onClick={() => {
                setAlphaWarning(null);
                setRejectedPoseFile(null);
              }}
              className="p-0.5 rounded hover:bg-black/5 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {rejectedPoseFile && (
              <button
                type="button"
                onClick={() => setWhiteBgOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-[#9679DD] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Eraser className="w-3 h-3" />
                <span>Убрать белый фон прямо здесь</span>
              </button>
            )}
            <a
              href="https://www.photoroom.com/tools/background-remover"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[#6E52B8] underline"
            >
              <span>Открыть PhotoRoom</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* 4. Collapsible Individual Slot Upload (Дополнительные настройки) */}
      <input
        ref={poseUploadRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleSinglePoseUpload(f);
          e.target.value = '';
        }}
      />

      <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedSlotsOpen((v) => !v)}
          className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45] cursor-pointer"
        >
          <span>Дополнительные настройки: загрузить отдельные PNG по позам (5 слотов)</span>
          <ChevronDown
            className={`w-4 h-4 text-[#667D82] transition-transform ${advancedSlotsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {advancedSlotsOpen && (
          <div className="p-3 space-y-1.5 border-t border-[#EDF3F2]">
            {POSE_SLOTS.map((slot) => {
              const ref = cfg.character.poses[slot.key];
              const isCustom = ref.startsWith('blob:');
              return (
                <div
                  key={slot.key}
                  className="px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0">
                      {renderPoseImage(ref, slot.label, 'max-h-6 w-auto object-contain')}
                    </div>
                    <span className="font-bold text-[#263D45]">{slot.label}</span>
                    <span className="text-[11px] text-[#168E86]">
                      {isCustom ? 'Свой PNG' : 'Готовая'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadPoseTarget(slot.key);
                      poseUploadRef.current?.click();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Заменить</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <WhiteBgRemoverModal
        isOpen={whiteBgOpen}
        sourceFile={rejectedPoseFile}
        title={`Убрать белый фон для позы «${uploadPoseTarget}»`}
        onClose={() => setWhiteBgOpen(false)}
        onApply={async (cleanedFile) => {
          setWhiteBgOpen(false);
          setAlphaWarning(null);
          setRejectedPoseFile(null);
          await saveValidatedPoseFile(cleanedFile, uploadPoseTarget);
        }}
      />
    </div>
  );
}
