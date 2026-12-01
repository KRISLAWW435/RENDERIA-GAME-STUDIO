import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Scissors,
  Upload,
  X,
} from 'lucide-react';
import { saveAssetBlob } from '../../storage/indexeddb';
import { appendBuildEvent, unlockAchievementOnce } from '../../storage/projectFactory';
import type { AssetRecord, PoseKey, Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { WhiteBgRemoverModal } from '../common/WhiteBgRemoverModal';

interface SpriteSheetCutterModalProps {
  isOpen: boolean;
  project: Project;
  onClose: () => void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onPosesApplied?: () => void;
}

interface CutPreview {
  pose: PoseKey;
  label: string;
  dataUrl: string;
  blob: Blob;
  alphaRatio: number;
  clippedEdge: boolean;
}

const POSES_ORDER: Array<{ pose: PoseKey; label: string }> = [
  { pose: 'runA', label: 'Run A (шаг 1)' },
  { pose: 'runB', label: 'Run B (шаг 2)' },
  { pose: 'jump', label: 'Jump (прыжок)' },
  { pose: 'fall', label: 'Fall (падение)' },
];

export function SpriteSheetCutterModal({
  isOpen,
  project,
  onClose,
  onUpdateProject,
  onPosesApplied,
}: SpriteSheetCutterModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [splitX, setSplitX] = useState(50);
  const [splitY, setSplitY] = useState(50);
  const [hasTransparency, setHasTransparency] = useState<boolean | null>(null);
  const [cuts, setCuts] = useState<CutPreview[]>([]);
  const [saving, setSaving] = useState(false);
  const [bgRemoverOpen, setBgRemoverOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    if (!sourceImg) return;
    let active = true;

    const buildCuts = async () => {
      const w = sourceImg.naturalWidth;
      const h = sourceImg.naturalHeight;
      const midX = Math.round((w * splitX) / 100);
      const midY = Math.round((h * splitY) / 100);

      const regions = [
        { x: 0, y: 0, rw: midX, rh: midY },
        { x: midX, y: 0, rw: w - midX, rh: midY },
        { x: 0, y: midY, rw: midX, rh: h - midY },
        { x: midX, y: midY, rw: w - midX, rh: h - midY },
      ];

      const results: CutPreview[] = [];
      let anyAlpha = false;

      for (let i = 0; i < 4; i++) {
        const reg = regions[i];
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(32, reg.rw);
        canvas.height = Math.max(32, reg.rh);
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(
          sourceImg,
          reg.x,
          reg.y,
          reg.rw,
          reg.rh,
          0,
          0,
          canvas.width,
          canvas.height,
        );

        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let transparentCount = 0;
        let touchesBorder = false;
        const totalPx = canvas.width * canvas.height;

        for (let py = 0; py < canvas.height; py++) {
          for (let px = 0; px < canvas.width; px++) {
            const a = data[(py * canvas.width + px) * 4 + 3];
            if (a < 220) {
              transparentCount++;
            } else if (
              px === 0 ||
              py === 0 ||
              px === canvas.width - 1 ||
              py === canvas.height - 1
            ) {
              touchesBorder = true;
            }
          }
        }

        const alphaRatio = transparentCount / Math.max(1, totalPx);
        if (alphaRatio > 0.08) anyAlpha = true;

        const blob = await new Promise<Blob>((resolve) => {
          canvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png');
        });

        results.push({
          pose: POSES_ORDER[i].pose,
          label: POSES_ORDER[i].label,
          dataUrl: canvas.toDataURL('image/png'),
          blob,
          alphaRatio,
          clippedEdge: alphaRatio > 0.08 && touchesBorder,
        });
      }

      if (active) {
        setHasTransparency(anyAlpha);
        setCuts(results);
      }
    };

    void buildCuts();
    return () => {
      active = false;
    };
  }, [sourceImg, splitX, splitY]);

  if (!isOpen) return null;

  const handleLoadSheet = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceFile(file);
    const url = URL.createObjectURL(file);
    setSourceUrl(url);
    const img = new Image();
    img.onload = () => setSourceImg(img);
    img.src = url;
  };

  const handleCleanWhiteBg = async (cleanedFile: File) => {
    if (sourceFile) {
      const backupId = `sheet-orig-${Date.now()}`;
      await saveAssetBlob(project.projectId, backupId, sourceFile, sourceFile.name);
      onUpdateProject((prev) => ({
        ...prev,
        assets: [
          {
            assetId: backupId,
            fileName: sourceFile.name,
            mimeType: sourceFile.type || 'image/png',
            size: sourceFile.size,
            hasAlpha: false,
            purpose: 'other',
            label: `${sourceFile.name.replace(/\.[^.]+$/, '')} (оригинал 2×2)`,
            createdAt: new Date().toISOString(),
          },
          ...prev.assets,
        ],
      }));
    }
    setBgRemoverOpen(false);
    handleLoadSheet(cleanedFile);
  };

  const handleApplyAllPoses = async () => {
    if (cuts.length !== 4) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const addedAssets: AssetRecord[] = [];
      const nextPoses: Partial<Record<PoseKey, string>> = {};

      for (const cut of cuts) {
        const assetId = `pose-${cut.pose}-${Date.now()}`;
        const fileName = `hero_${cut.pose}.png`;
        await saveAssetBlob(project.projectId, assetId, cut.blob, fileName);
        addedAssets.push({
          assetId,
          fileName,
          mimeType: 'image/png',
          size: cut.blob.size,
          hasAlpha: cut.alphaRatio > 0.08,
          alphaRatio: cut.alphaRatio,
          poseSlot: cut.pose,
          purpose: 'character',
          label: `Поза ${cut.label}`,
          createdAt: now,
        });
        nextPoses[cut.pose] = `blob:${assetId}`;
      }

      onUpdateProject((prev) => ({
        ...prev,
        assets: [...addedAssets, ...prev.assets],
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            singlePoseMode: false,
            poses: {
              ...prev.runnerGame.character.poses,
              ...nextPoses,
              idle: nextPoses.runA || prev.runnerGame.character.poses.idle,
            },
            poseWorkflow: {
              ...(prev.runnerGame.character.poseWorkflow || {}),
              idle: {
                status: 'verified',
                identityConfirmed: true,
                source: 'sprite-cutter',
                updatedAt: now,
              },
              runA: { status: 'verified', identityConfirmed: true, source: 'sprite-cutter', updatedAt: now },
              runB: { status: 'verified', identityConfirmed: true, source: 'sprite-cutter', updatedAt: now },
              jump: { status: 'verified', identityConfirmed: true, source: 'sprite-cutter', updatedAt: now },
              fall: { status: 'verified', identityConfirmed: true, source: 'sprite-cutter', updatedAt: now },
            },
          },
        },
        achievements: unlockAchievementOnce(
          unlockAchievementOnce(prev.achievements, 'my-hero', 'mission-02'),
          'hero-alive',
          'mission-02',
        ),
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Лист поз 2×2 нарезан',
          'Созданы 4 отдельные позы runA, runB, jump, fall и подключены к герою.',
        ),
      }));

      onPosesApplied?.();
      soundFx.playReward();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B2E35]/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl">
        <div className="px-6 py-4 border-b border-[#DFE9E7] flex items-center justify-between gap-4 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center">
              <Scissors className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                PhotoRoom + Нарезка листа поз 2×2
              </h2>
              <p className="text-xs text-[#667D82]">
                Удали фон в PhotoRoom, загрузи лист 2×2 — и мы разрежем его на 4 позы для бега и прыжка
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
          {/* PhotoRoom external workflow */}
          <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <div className="text-xs font-bold text-[#168E86]">
                Шаг 1 · Сначала удали фон (если картинка с белым или цветным фоном)
              </div>
              <p className="text-xs text-[#263D45] leading-relaxed">
                Открой PhotoRoom → перетащи картинку → скачай прозрачный PNG → вернись сюда и загрузи файл.
              </p>
            </div>
            <a
              href="https://www.photoroom.com/tools/background-remover"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#20B5A7] text-[#168E86] font-bold text-xs inline-flex items-center gap-2 shrink-0"
            >
              <span>Открыть PhotoRoom</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          {/* Upload Sheet */}
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleLoadSheet(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Загрузить лист 2×2 (PNG)</span>
            </button>

            {sourceFile && (
              <button
                type="button"
                onClick={() => setBgRemoverOpen(true)}
                className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  hasTransparency === false
                    ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325] hover:bg-[#FFE5DC]'
                    : 'bg-[#F5F2FC] border-[#9679DD]/50 text-[#6E52B8] hover:bg-[#EAE3FA]'
                }`}
              >
                <span>Удалить белый фон (встроенный)</span>
              </button>
            )}

            {hasTransparency === false && (
              <div className="px-3.5 py-2 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-semibold text-[#9D371B] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Фон ещё не удалён! Пропусти файл через PhotoRoom или нажми «Удалить белый фон» выше.</span>
              </div>
            )}

            {hasTransparency === true && (
              <div className="px-3.5 py-2 rounded-xl bg-[#EAF8F6] border border-[#20B5A7] text-xs font-bold text-[#168E86] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Прозрачный фон обнаружен! Проверь линии разреза.</span>
              </div>
            )}
          </div>

          {sourceUrl && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 space-y-3">
                <div className="relative rounded-2xl border border-[#DFE9E7] overflow-hidden bg-[linear-gradient(45deg,#eef3f2_25%,transparent_25%),linear-gradient(-45deg,#eef3f2_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#eef3f2_75%),linear-gradient(-45deg,transparent_75%,#eef3f2_75%)] bg-[length:20px_20px] bg-[position:0_0,0_10px,10px_-10px,-10px_0]">
                  <img src={sourceUrl} alt="Лист поз 2x2" className="w-full h-auto block" />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#20B5A7]"
                    style={{ left: `${splitX}%` }}
                  />
                  <div
                    className="absolute left-0 right-0 h-0.5 bg-[#20B5A7]"
                    style={{ top: `${splitY}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-bold text-[#263D45] tabular-nums">
                      Вертикальный разрез: {splitX}%
                    </span>
                    <input
                      type="range"
                      min={35}
                      max={65}
                      value={splitX}
                      onChange={(e) => setSplitX(Number(e.target.value))}
                      className="w-full accent-[#20B5A7]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-[#263D45] tabular-nums">
                      Горизонтальный разрез: {splitY}%
                    </span>
                    <input
                      type="range"
                      min={35}
                      max={65}
                      value={splitY}
                      onChange={(e) => setSplitY(Number(e.target.value))}
                      className="w-full accent-[#20B5A7]"
                    />
                  </label>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3">
                <div className="text-xs font-bold text-[#263D45]">
                  Предпросмотр 4 поз:
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {cuts.map((c) => (
                    <div
                      key={c.pose}
                      className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-2.5 text-center space-y-1.5"
                    >
                      <div className="text-[11px] font-bold text-[#168E86]">{c.label}</div>
                      {c.dataUrl && (
                        <img
                          src={c.dataUrl}
                          alt={c.label}
                          className="h-28 w-auto mx-auto object-contain"
                        />
                      )}
                      {c.clippedEdge && (
                        <div className="text-[10px] font-semibold text-[#C64528]">
                          Край фигуры близко к разрезу — сдвинь ползунок
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={saving || cuts.length !== 4}
                  onClick={() => void handleApplyAllPoses()}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  {saving
                    ? 'Сохраняем позы...'
                    : 'Нарезать и подключить позы герою'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {bgRemoverOpen && sourceFile && (
        <WhiteBgRemoverModal
          isOpen
          sourceFile={sourceFile}
          title="Удалить белый фон с листа поз 2×2"
          onClose={() => setBgRemoverOpen(false)}
          onApply={(cleaned) => void handleCleanWhiteBg(cleaned)}
        />
      )}
    </div>
  );
}
