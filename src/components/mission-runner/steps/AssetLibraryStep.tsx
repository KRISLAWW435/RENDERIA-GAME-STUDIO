import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Eraser, Plus, Trash2, Upload } from 'lucide-react';
import {
  deleteAssetBlob,
  getAssetBlob,
  saveAssetBlob,
} from '../../../storage/indexeddb';
import { syncSingleProjectAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { unlockAchievementOnce } from '../../../storage/projectFactory';
import { triggerBlobDownload } from '../../../storage/zipExport';
import type { AssetPurpose, AssetRecord, Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import {
  BACKUP_STUDIO_ASSETS,
  createBackupAssetBlob,
  type BackupKitAssetItem,
} from '../../../utils/spriteAssets';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';

interface AssetLibraryStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

const PURPOSE_LABELS: Record<AssetPurpose, string> = {
  background: 'Фон уровня',
  character: 'Персонаж',
  obstacle: 'Препятствие',
  hazard: 'Опасность / бомба',
  enemy: 'Враг',
  collectible: 'Предмет',
  audio: 'Аудио',
  poster: 'Афиша',
  preview: 'Превью экрана',
  video: 'Видео',
  other: 'Другое',
};

async function inspectImageFile(
  file: Blob,
): Promise<{ width?: number; height?: number; hasAlpha?: boolean }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      let hasAlpha = file.type === 'image/png' || file.type === 'image/webp';
      try {
        const c = document.createElement('canvas');
        c.width = Math.min(64, img.naturalWidth);
        c.height = Math.min(64, img.naturalHeight);
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
          let foundTransparent = false;
          for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] < 250) {
              foundTransparent = true;
              break;
            }
          }
          hasAlpha = foundTransparent;
        }
      } catch {
        // ignore canvas errors
      }
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight, hasAlpha });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({});
    };
    img.src = url;
  });
}

export function AssetLibraryStep({
  project,
  onUpdateProject,
}: AssetLibraryStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadPurpose, setUploadPurpose] = useState<AssetPurpose>('background');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bgRemoveTarget, setBgRemoveTarget] = useState<{
    asset: AssetRecord;
    file: File;
  } | null>(null);

  const hasHeroOrBg =
    project.assets.some((a) => a.purpose === 'character') ||
    project.assets.some((a) => a.purpose === 'background');

  useEffect(() => {
    if (
      hasHeroOrBg &&
      !project.achievements.some((a) => a.achievementId === 'my-hero')
    ) {
      onUpdateProject((prev) => ({
        ...prev,
        achievements: unlockAchievementOnce(prev.achievements, 'my-hero', prev.activeMissionId),
      }));
    }
  }, [hasHeroOrBg, onUpdateProject, project.achievements]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);

    try {
      const addedRecords: AssetRecord[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) {
          setError(`Файл «${file.name}» не является изображением (нужен PNG, JPG или WebP).`);
          continue;
        }
        const assetId = `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const meta = await inspectImageFile(file);
        await saveAssetBlob(project.projectId, assetId, file, file.name);
        const label = file.name.replace(/\.[^.]+$/, '');
        const libCategory =
          uploadPurpose === 'background'
            ? 'backgrounds'
            : uploadPurpose === 'character'
              ? 'characters'
              : uploadPurpose === 'enemy'
                ? 'enemies'
                : uploadPurpose === 'collectible'
                  ? 'bonuses'
                  : uploadPurpose === 'audio'
                    ? 'audio'
                    : 'decorations';
        void syncSingleProjectAssetToLibrary({
          project,
          assetId,
          category: libCategory,
          title: label,
          tags: [libCategory],
          purpose: uploadPurpose,
          materialRole:
            uploadPurpose === 'background'
              ? 'background'
              : uploadPurpose === 'character'
                ? 'character'
                : uploadPurpose === 'enemy'
                  ? 'enemy'
                  : uploadPurpose === 'collectible'
                    ? 'collectible'
                    : uploadPurpose === 'audio'
                      ? 'audio'
                      : 'decor',
          blob: file,
          fileName: file.name,
          width: meta.width,
          height: meta.height,
          hasAlpha: meta.hasAlpha,
          source: 'user-upload',
        }).catch(() => {});
        addedRecords.push({
          assetId,
          fileName: file.name,
          mimeType: file.type,
          size: file.size,
          width: meta.width,
          height: meta.height,
          hasAlpha: meta.hasAlpha,
          purpose: uploadPurpose,
          label,
          createdAt: new Date().toISOString(),
        });
      }

      if (addedRecords.length > 0) {
        onUpdateProject((prev) => ({
          ...prev,
          assets: [...addedRecords, ...prev.assets],
        }));
        soundFx.playSuccess();
      }
    } catch {
      soundFx.playError();
      setError('Не удалось сохранить изображение в локальное хранилище.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddBackupAsset = async (item: BackupKitAssetItem) => {
    setBusy(true);
    setError(null);
    try {
      const { blob, width, height, hasAlpha } = await createBackupAssetBlob(item);
      const assetId = `asset-kit-${item.id}-${Date.now()}`;
      await saveAssetBlob(project.projectId, assetId, blob, item.fileName);
      const record: AssetRecord = {
        assetId,
        fileName: item.fileName,
        mimeType: blob.type || 'image/png',
        size: blob.size,
        width,
        height,
        hasAlpha,
        purpose: item.purpose,
        label: item.label,
        isBackupKit: true,
        createdAt: new Date().toISOString(),
      };
      onUpdateProject((prev) => ({
        ...prev,
        assets: [record, ...prev.assets],
      }));
      soundFx.playSuccess();
    } catch {
      soundFx.playError();
      setError('Не удалось добавить резервный ассет.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    await deleteAssetBlob(project.projectId, assetId);
    onUpdateProject((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => a.assetId !== assetId),
    }));
    soundFx.playClick();
  };

  const handleDownloadAsset = async (asset: AssetRecord) => {
    const rec = await getAssetBlob(project.projectId, asset.assetId);
    if (!rec) return;
    triggerBlobDownload(rec.blob, asset.fileName);
    soundFx.playClick();
  };

  const handleOpenWhiteBgRemover = async (asset: AssetRecord) => {
    const rec = await getAssetBlob(project.projectId, asset.assetId);
    if (!rec) return;
    const file = new File([rec.blob], asset.fileName, {
      type: rec.blob.type || asset.mimeType || 'image/png',
    });
    setBgRemoveTarget({ asset, file });
  };

  const handleApplyWhiteBgRemoval = async (cleanedFile: File) => {
    if (!bgRemoveTarget) return;
    const orig = bgRemoveTarget.asset;
    const cleanId = `asset-nobg-${Date.now()}`;
    const meta = await inspectImageFile(cleanedFile);
    await saveAssetBlob(project.projectId, cleanId, cleanedFile, cleanedFile.name);
    const oldRef = `blob:${orig.assetId}`;
    const newRef = `blob:${cleanId}`;

    const cleanRecord: AssetRecord = {
      assetId: cleanId,
      fileName: cleanedFile.name,
      mimeType: 'image/png',
      size: cleanedFile.size,
      width: meta.width ?? orig.width,
      height: meta.height ?? orig.height,
      hasAlpha: true,
      poseSlot: orig.poseSlot,
      purpose: orig.purpose,
      label: `${orig.label} (без фона)`,
      createdAt: new Date().toISOString(),
    };

    onUpdateProject((prev) => ({
      ...prev,
      assets: [cleanRecord, ...prev.assets],
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          poses: {
            idle: prev.runnerGame.character.poses.idle === oldRef ? newRef : prev.runnerGame.character.poses.idle,
            runA: prev.runnerGame.character.poses.runA === oldRef ? newRef : prev.runnerGame.character.poses.runA,
            runB: prev.runnerGame.character.poses.runB === oldRef ? newRef : prev.runnerGame.character.poses.runB,
            jump: prev.runnerGame.character.poses.jump === oldRef ? newRef : prev.runnerGame.character.poses.jump,
            fall: prev.runnerGame.character.poses.fall === oldRef ? newRef : prev.runnerGame.character.poses.fall,
          },
        },
        levels: prev.runnerGame.levels.map((lvl) => ({
          ...lvl,
          collectibleRefs: lvl.collectibleRefs.map((r) => (r === oldRef ? newRef : r)),
          obstacleRefs: lvl.obstacleRefs.map((r) => (r === oldRef ? newRef : r)),
          enemyRefs: (lvl.enemyRefs ?? []).map((r) => (r === oldRef ? newRef : r)),
        })),
      },
    }));
    setBgRemoveTarget(null);
    soundFx.playSuccess();
  };

  return (
    <div className="space-y-5">
      {/* Upload box */}
      <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#263D45]">Тип картинки:</span>
            {(['background', 'character', 'obstacle', 'collectible'] as AssetPurpose[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setUploadPurpose(p);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  uploadPurpose === p
                    ? 'bg-[#20B5A7] text-white border-[#20B5A7]'
                    : 'bg-white text-[#263D45] border-[#DFE9E7]'
                }`}
              >
                {PURPOSE_LABELS[p]}
              </button>
            ))}
          </div>

          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{busy ? 'Сохраняем...' : 'Загрузить готовое изображение'}</span>
          </button>
        </div>

        {error && <div className="text-xs font-semibold text-[#C64528]">{error}</div>}
      </div>

      {/* Uploaded Assets Gallery */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-extrabold text-base text-[#263D45]">
            Загруженные ассеты проекта ({project.assets.length})
          </h3>
          {hasHeroOrBg && (
            <span className="text-xs font-bold text-[#168E86] inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              <span>Визуал сохранён в IndexedDB</span>
            </span>
          )}
        </div>

        {project.assets.length === 0 ? (
          <div className="p-5 rounded-2xl border border-dashed border-[#CFE0DD] text-center text-sm text-[#667D82]">
            Пока нет загруженных картинок. Загрузи файлы от наставника или выбери готовые ниже.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {project.assets.map((asset) => (
              <div
                key={asset.assetId}
                className="rounded-2xl border border-[#DFE9E7] bg-white p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="aspect-video rounded-xl overflow-hidden bg-[#F4F8F7] border border-[#EDF3F2] flex items-center justify-center">
                  <AssetBlobImage
                    projectId={project.projectId}
                    assetId={asset.assetId}
                    alt={asset.label}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-xs text-[#263D45] truncate">
                    {asset.label}
                  </div>
                  <div className="text-[11px] text-[#667D82] tabular-nums">
                    {PURPOSE_LABELS[asset.purpose]} ·{' '}
                    {asset.width && asset.height ? `${asset.width}×${asset.height} · ` : ''}
                    {Math.max(1, Math.round(asset.size / 1024))} КБ
                    {asset.hasAlpha ? ' · Прозрачный фон' : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-[#EDF3F2]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDownloadAsset(asset)}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#EAF8F6] text-[#168E86] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PNG</span>
                    </button>
                    {asset.purpose !== 'background' && asset.purpose !== 'audio' && asset.purpose !== 'poster' && (
                      <button
                        type="button"
                        onClick={() => void handleOpenWhiteBgRemover(asset)}
                        className="min-h-[34px] px-2 py-1 rounded-lg bg-[#F5F2FC] text-[#6E52B8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        title="Удалить белый фон (оригинал сохранится)"
                      >
                        <Eraser className="w-3 h-3" />
                        <span>Убрать фон</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAsset(asset.assetId)}
                    className="min-h-[34px] px-2 py-1 rounded-lg hover:bg-[#FFF0EC] text-[#C64528] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    aria-label={`Удалить ${asset.label}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Backup Studio Library */}
      <div className="p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3">
        <div>
          <h3 className="font-display font-extrabold text-sm text-[#263D45]">
            Резервный набор студии (если генерация ещё не готова)
          </h3>
          <p className="text-xs text-[#667D82] mt-0.5">
            Нажми «Добавить в проект», чтобы использовать готовый казуальный ассет прямо сейчас — а свою картинку сможешь загрузить позже!
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BACKUP_STUDIO_ASSETS.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#DFE9E7] bg-white p-3 flex items-center gap-3"
            >
              <SpriteImage
                spriteKey={item.spriteKey}
                alt={item.label}
                className="w-14 h-14 rounded-lg object-contain bg-[#F4F8F7] shrink-0 p-1"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-bold text-[#263D45] truncate">
                  {item.label}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAddBackupAsset(item)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Добавить в проект</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {bgRemoveTarget && (
        <WhiteBgRemoverModal
          isOpen
          sourceFile={bgRemoveTarget.file}
          title="Удалить белый фон со своего объекта"
          onClose={() => setBgRemoveTarget(null)}
          onApply={(cleanedFile) => void handleApplyWhiteBgRemoval(cleanedFile)}
        />
      )}
    </div>
  );
}
