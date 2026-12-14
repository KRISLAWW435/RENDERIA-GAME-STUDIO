import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eraser,
  Eye,
  FolderOpen,
  Music,
  Play,
  Plus,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { studioAudio } from '../../audio/audioEngine';
import {
  LIBRARY_CATEGORIES,
  attachLibraryEntryToProject,
  deleteCustomLibraryAsset,
  isAudioEntryUsedInProject,
  listProjectFallbackLibraryEntries,
  listUnifiedLibraryEntries,
  replaceCustomLibraryAudioBlob,
  resolveLibraryEntryPreviewUrl,
  saveCustomAssetToLibrary,
  syncProjectAssetsToProfileLibrary,
  type UnifiedLibraryEntry,
} from '../../storage/profileAssetLibrary';
import {
  UNASSIGNED_PROFILE_ID,
  type AssetPurpose,
  type AssetRecord,
  type AudioSubcategory,
  type LibraryCategoryId,
  type ProfileLibraryAsset,
  type Project,
  type SfxEvent,
} from '../../types/project';
import {
  formatAudioDuration,
  formatAudioSize,
  validateUploadedAudioFile,
} from '../../utils/audioValidation';
import { SUPPORTED_BONUS_EFFECTS } from '../../utils/lesson3Prompts';
import { soundFx } from '../../utils/soundFx';
import { WhiteBgRemoverModal } from '../common/WhiteBgRemoverModal';

export interface UnifiedAssetLibraryModalProps {
  isOpen: boolean;
  project: Project;
  additionalProjects?: Project[];
  initialCategory?: LibraryCategoryId;
  initialAudioSubcategory?: AudioSubcategory | 'all';
  selectionMode?: boolean;
  selectionButtonLabel?: string;
  onClose: () => void;
  onSelectEntry?: (result: {
    ref: string;
    assetRecord?: AssetRecord;
    entry: UnifiedLibraryEntry;
  }) => void;
  onLibraryChanged?: () => void;
}

type SourceFilter = 'all' | 'custom' | 'standard' | 'recent';
type SortMode = 'newest' | 'name';

const AUDIO_SUBCATEGORY_LABELS: ReadonlyArray<{
  id: AudioSubcategory | 'all';
  label: string;
}> = [
  { id: 'all', label: 'Все звуки' },
  { id: 'music', label: 'Музыка' },
  { id: 'sfx', label: 'Эффекты' },
  { id: 'atmosphere', label: 'Атмосфера' },
  { id: 'voice', label: 'Голоса' },
];

const CATEGORY_PURPOSE_MAP: Record<LibraryCategoryId, AssetPurpose> = {
  characters: 'character',
  attacks: 'character',
  platforms: 'other',
  bonuses: 'collectible',
  decorations: 'other',
  backgrounds: 'background',
  enemies: 'enemy',
  audio: 'audio',
};

const CATEGORY_ROLE_MAP: Record<LibraryCategoryId, ProfileLibraryAsset['materialRole']> = {
  characters: 'character',
  attacks: 'attack',
  platforms: 'block',
  bonuses: 'collectible',
  decorations: 'decor',
  backgrounds: 'background',
  enemies: 'enemy',
  audio: 'audio',
};

async function inspectImageFile(file: File): Promise<{
  width: number;
  height: number;
  hasAlpha: boolean;
}> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Не удалось прочитать изображение'));
      i.src = url;
    });
    const width = img.naturalWidth || 128;
    const height = img.naturalHeight || 128;
    const canvas = document.createElement('canvas');
    const cw = Math.min(128, Math.max(1, width));
    const ch = Math.min(128, Math.max(1, height));
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    let hasAlpha = false;
    if (ctx) {
      ctx.drawImage(img, 0, 0, cw, ch);
      const data = ctx.getImageData(0, 0, cw, ch).data;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 245) {
          hasAlpha = true;
          break;
        }
      }
    }
    return { width, height, hasAlpha };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function UnifiedAssetLibraryModal({
  isOpen,
  project,
  additionalProjects,
  initialCategory = 'platforms',
  initialAudioSubcategory = 'all',
  selectionMode = false,
  selectionButtonLabel = 'Использовать',
  onClose,
  onSelectEntry,
  onLibraryChanged,
}: UnifiedAssetLibraryModalProps) {
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const replaceAudioInputRef = useRef<HTMLInputElement>(null);
  const activeAudioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const [activeCategory, setActiveCategory] = useState<LibraryCategoryId>(initialCategory);
  const [audioSubFilter, setAudioSubFilter] = useState<AudioSubcategory | 'all'>(
    initialAudioSubcategory,
  );
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [entries, setEntries] = useState<UnifiedLibraryEntry[]>([]);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<UnifiedLibraryEntry | null>(null);

  // Preview & Delete confirmation modals
  const [previewEntry, setPreviewEntry] = useState<UnifiedLibraryEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedLibraryEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Add custom asset drawer
  const [addOpen, setAddOpen] = useState(false);
  const [addTitle, setAddTitle] = useState('');
  const [addTags, setAddTags] = useState('');
  const [addFile, setAddFile] = useState<File | null>(null);
  const [addPreviewUrl, setAddPreviewUrl] = useState('');
  const [addImageInfo, setAddImageInfo] = useState<{
    width: number;
    height: number;
    hasAlpha: boolean;
  } | null>(null);
  const [addAudioInfo, setAddAudioInfo] = useState<{
    durationSec: number;
    mimeType: string;
  } | null>(null);
  const [addAudioSubcategory, setAddAudioSubcategory] = useState<AudioSubcategory>('music');
  const [addAudioTargetRole, setAddAudioTargetRole] = useState('');
  const [addBonusEffect, setAddBonusEffect] = useState<
    NonNullable<ProfileLibraryAsset['collectibleEffect']>
  >('points');
  const [addPanoramaPreset, setAddPanoramaPreset] = useState<'21:9' | '4:1' | '8:1'>('4:1');
  const [addBgRemoverOpen, setAddBgRemoverOpen] = useState(false);
  const [savingNew, setSavingNew] = useState(false);

  const ownerProfileId = project.ownerProfileId;
  const hasProfile = Boolean(ownerProfileId && ownerProfileId !== UNASSIGNED_PROFILE_ID);

  const stopLibraryAudioPlayback = useCallback(() => {
    if (activeAudioPlayerRef.current) {
      activeAudioPlayerRef.current.pause();
      activeAudioPlayerRef.current.currentTime = 0;
      activeAudioPlayerRef.current = null;
    }
    studioAudio.stopMusic();
    studioAudio.stopAtmosphere();
    setPlayingAudioId(null);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveCategory(initialCategory);
      setAudioSubFilter(initialAudioSubcategory);
      if (initialCategory !== 'backgrounds') {
        setSourceFilter((prev) => (prev === 'standard' ? 'all' : prev));
      }
      setErrorMsg('');
      setAddFile(null);
      setAddAudioInfo(null);
    } else {
      stopLibraryAudioPlayback();
    }
  }, [isOpen, initialCategory, initialAudioSubcategory, stopLibraryAudioPlayback]);

  useEffect(() => {
    return () => {
      stopLibraryAudioPlayback();
    };
  }, [stopLibraryAudioPlayback]);

  const loadEntries = useCallback(async () => {
    if (!isOpen) return;
    setLoading(true);
    try {
      if (hasProfile) {
        const projectsToSync = [
          project,
          ...(additionalProjects || []).filter((p) => p.projectId !== project.projectId),
        ];
        for (const projItem of projectsToSync) {
          await syncProjectAssetsToProfileLibrary(projItem).catch(() => {});
        }
        const list = await listUnifiedLibraryEntries(ownerProfileId);
        setEntries(list);
      } else {
        const [stdList, fallbackEntries] = await Promise.all([
          listUnifiedLibraryEntries(ownerProfileId),
          listProjectFallbackLibraryEntries(project),
        ]);
        setEntries([...fallbackEntries, ...stdList]);
      }
    } catch {
      setErrorMsg('Не удалось загрузить библиотеку ассетов');
    } finally {
      setLoading(false);
    }
  }, [isOpen, ownerProfileId, hasProfile, project, additionalProjects]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  // Resolve previews for currently visible entries
  const categoryFilteredBase = useMemo(() => {
    return entries.filter((e) => e.category === activeCategory);
  }, [entries, activeCategory]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const createdBlobUrls: string[] = [];

    const resolveAll = async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        categoryFilteredBase.map(async (entry) => {
          const url = await resolveLibraryEntryPreviewUrl(entry, ownerProfileId, project.projectId);
          if (url) {
            if (url.startsWith('blob:')) createdBlobUrls.push(url);
            next[entry.id] = url;
          }
        }),
      );
      if (!active) {
        createdBlobUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setPreviewUrls((prev) => ({ ...prev, ...next }));
    };

    void resolveAll();

    return () => {
      active = false;
      createdBlobUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [isOpen, categoryFilteredBase, ownerProfileId]);

  useEffect(() => {
    if (!addFile) {
      setAddPreviewUrl('');
      setAddImageInfo(null);
      return;
    }
    const url = URL.createObjectURL(addFile);
    setAddPreviewUrl(url);
    let active = true;
    if (activeCategory !== 'audio') {
      void inspectImageFile(addFile)
        .then((info) => {
          if (active) setAddImageInfo(info);
        })
        .catch(() => {
          if (active) setAddImageInfo(null);
        });
    }
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [addFile, activeCategory]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const cat of LIBRARY_CATEGORIES) map[cat.id] = 0;
    for (const e of entries) {
      map[e.category] = (map[e.category] || 0) + 1;
    }
    return map;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = categoryFilteredBase.filter((e) => {
      if (activeCategory === 'audio' && audioSubFilter !== 'all') {
        if ((e.audioSubcategory || 'sfx') !== audioSubFilter) return false;
      }
      if (sourceFilter === 'custom' && e.sourceKind !== 'custom') return false;
      if (sourceFilter === 'standard' && e.sourceKind !== 'standard') return false;
      if (sourceFilter === 'recent' && !e.lastUsedAt) return false;
      if (!q) return true;
      const hay = `${e.title} ${e.tags.join(' ')} ${e.statusLabel} ${e.audioTargetRole || ''}`.toLowerCase();
      return hay.includes(q);
    });

    list = [...list].sort((a, b) => {
      if (sortMode === 'name') {
        return a.title.localeCompare(b.title, 'ru');
      }
      if (sourceFilter === 'recent') {
        return (b.lastUsedAt || b.createdAt).localeCompare(a.lastUsedAt || a.createdAt);
      }
      if (a.sourceKind !== b.sourceKind) {
        return a.sourceKind === 'custom' ? -1 : 1;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
    return list;
  }, [categoryFilteredBase, activeCategory, audioSubFilter, sourceFilter, searchQuery, sortMode]);

  if (!isOpen) return null;

  const currentCategoryMeta =
    LIBRARY_CATEGORIES.find((c) => c.id === activeCategory) ?? LIBRARY_CATEGORIES[0];

  const handleToggleAudioEntry = async (entry: UnifiedLibraryEntry) => {
    if (playingAudioId === entry.id) {
      stopLibraryAudioPlayback();
      return;
    }
    stopLibraryAudioPlayback();
    studioAudio.updateConfig({
      ...project.runnerGame.audio,
      enabled: true,
    });

    if (entry.sourceKind === 'standard') {
      if (entry.ref.startsWith('preset:audio:music:')) {
        const musicId = entry.ref.slice('preset:audio:music:'.length);
        studioAudio.startMusic(musicId);
        setPlayingAudioId(entry.id);
        return;
      }
      if (entry.ref.startsWith('preset:audio:atmo:')) {
        const atmoId = entry.ref.slice('preset:audio:atmo:'.length);
        studioAudio.startAtmosphere(atmoId);
        setPlayingAudioId(entry.id);
        return;
      }
      if (entry.ref.startsWith('preset:audio:sfx:')) {
        const parts = entry.ref.split(':');
        const evt = (parts[3] || 'ui_click') as SfxEvent;
        const presetId = parts[4] || '';
        studioAudio.playSfx(evt, presetId);
        setPlayingAudioId(entry.id);
        window.setTimeout(() => {
          setPlayingAudioId((cur) => (cur === entry.id ? null : cur));
        }, 900);
        return;
      }
    }

    const previewUrl =
      previewUrls[entry.id] || (await resolveLibraryEntryPreviewUrl(entry, ownerProfileId));
    if (!previewUrl) {
      setErrorMsg('Не удалось воспроизвести аудиофайл');
      return;
    }
    const player = new Audio(previewUrl);
    player.volume = 0.8;
    player.onended = () => {
      setPlayingAudioId((cur) => (cur === entry.id ? null : cur));
      activeAudioPlayerRef.current = null;
    };
    activeAudioPlayerRef.current = player;
    setPlayingAudioId(entry.id);
    player.play().catch(() => {
      setPlayingAudioId(null);
      setErrorMsg('Не удалось запустить воспроизведение аудио');
    });
  };

  const handlePickAddAudioFile = async (file: File) => {
    setErrorMsg('');
    const result = await validateUploadedAudioFile(file);
    if (!result.valid) {
      soundFx.playError();
      setErrorMsg(result.error || 'Не удалось проверить аудиофайл');
      return;
    }
    setAddFile(file);
    setAddAudioInfo({
      durationSec: result.durationSec,
      mimeType: result.mimeType,
    });
    if (!addTitle.trim()) {
      setAddTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleReplaceAudioFile = async (file: File) => {
    if (!replaceTarget?.profileAsset || !ownerProfileId) return;
    setErrorMsg('');
    const result = await validateUploadedAudioFile(file);
    if (!result.valid) {
      soundFx.playError();
      setErrorMsg(result.error || 'Не удалось проверить аудиофайл');
      setReplaceTarget(null);
      return;
    }
    try {
      stopLibraryAudioPlayback();
      await replaceCustomLibraryAudioBlob({
        ownerProfileId,
        asset: replaceTarget.profileAsset,
        blob: file,
        fileName: file.name,
        audioDurationSec: result.durationSec,
      });
      soundFx.playSuccess();
      setReplaceTarget(null);
      await loadEntries();
      onLibraryChanged?.();
    } catch (err) {
      soundFx.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось заменить аудиофайл');
      setReplaceTarget(null);
    }
  };

  const handleUseEntry = async (entry: UnifiedLibraryEntry) => {
    if (!onSelectEntry || attachingId) return;
    setAttachingId(entry.id);
    setErrorMsg('');
    try {
      const attached = await attachLibraryEntryToProject({ project, entry });
      soundFx.playSuccess();
      stopLibraryAudioPlayback();
      onSelectEntry(attached);
      onClose();
    } catch (err) {
      soundFx.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось подключить ассет к проекту');
    } finally {
      setAttachingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !deleteTarget.canDelete || !ownerProfileId || deleting) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      stopLibraryAudioPlayback();
      await deleteCustomLibraryAsset(ownerProfileId, deleteTarget.id);
      setEntries((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (previewEntry?.id === deleteTarget.id) setPreviewEntry(null);
      setDeleteTarget(null);
      soundFx.playClick();
      onLibraryChanged?.();
    } catch (err) {
      soundFx.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось удалить ассет');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveNewAsset = async () => {
    if (!hasProfile || !ownerProfileId) {
      setErrorMsg('Чтобы сохранять свои ассеты в библиотеку, войди в профиль ученика.');
      return;
    }
    if (!addFile) {
      setErrorMsg(
        activeCategory === 'audio'
          ? 'Сначала выбери MP3 или WAV файл.'
          : 'Сначала выбери PNG, JPG или WEBP файл.',
      );
      return;
    }
    setSavingNew(true);
    setErrorMsg('');
    try {
      const cleanTitle =
        addTitle.trim() ||
        addFile.name.replace(/\.[^.]+$/, '') ||
        currentCategoryMeta.shortTitle;
      const tags = addTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      let saved: ProfileLibraryAsset;
      if (activeCategory === 'audio') {
        const audioRes = await validateUploadedAudioFile(addFile);
        if (!audioRes.valid) {
          throw new Error(audioRes.error || 'Не удалось проверить аудиофайл');
        }
        saved = await saveCustomAssetToLibrary({
          ownerProfileId,
          category: 'audio',
          title: cleanTitle,
          tags,
          purpose: 'audio',
          materialRole: 'audio',
          blob: addFile,
          fileName: addFile.name,
          source: 'user-upload',
          audioSubcategory: addAudioSubcategory,
          audioDurationSec: addAudioInfo?.durationSec ?? audioRes.durationSec,
          audioTargetRole:
            addAudioTargetRole.trim() ||
            AUDIO_SUBCATEGORY_LABELS.find((s) => s.id === addAudioSubcategory)?.label ||
            'Звуковой файл',
        });
      } else {
        const info = addImageInfo ?? (await inspectImageFile(addFile));
        saved = await saveCustomAssetToLibrary({
          ownerProfileId,
          category: activeCategory,
          title: cleanTitle,
          tags,
          purpose: CATEGORY_PURPOSE_MAP[activeCategory],
          materialRole: CATEGORY_ROLE_MAP[activeCategory],
          blob: addFile,
          fileName: addFile.name,
          width: info.width,
          height: info.height,
          hasAlpha: info.hasAlpha,
          source: 'user-upload',
          ...(activeCategory === 'bonuses' ? { collectibleEffect: addBonusEffect } : {}),
          ...(activeCategory === 'backgrounds' && info.width / Math.max(1, info.height) >= 1.9
            ? { aspectPreset: addPanoramaPreset }
            : {}),
        });
      }

      soundFx.playSuccess();
      setAddOpen(false);
      setAddTitle('');
      setAddTags('');
      setAddFile(null);
      setAddAudioInfo(null);
      setAddAudioTargetRole('');
      await loadEntries();
      onLibraryChanged?.();

      if (selectionMode && onSelectEntry) {
        const entry = entries.find((e) => e.id === saved.id) ?? {
          id: saved.id,
          category: saved.category,
          title: saved.title,
          tags: saved.tags,
          sourceKind: 'custom',
          ref: `lib:${saved.id}`,
          purpose: saved.purpose,
          materialRole: saved.materialRole,
          createdAt: saved.createdAt,
          lastUsedAt: saved.lastUsedAt,
          statusLabel:
            saved.category === 'audio' ? 'Свой аудиофайл' : 'Загружен тобой',
          width: saved.width,
          height: saved.height,
          hasAlpha: saved.hasAlpha,
          canDelete: true,
          profileAsset: saved,
          collectibleEffect: saved.collectibleEffect,
          aspectPreset: saved.aspectPreset,
          audioSubcategory: saved.audioSubcategory,
          audioDurationSec: saved.audioDurationSec,
          audioTargetRole: saved.audioTargetRole,
          mimeType: saved.mimeType,
          size: saved.size,
        };
        const attached = await attachLibraryEntryToProject({ project, entry });
        stopLibraryAudioPlayback();
        onSelectEntry(attached);
        onClose();
      }
    } catch (err) {
      soundFx.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось сохранить ассет в библиотеку');
    } finally {
      setSavingNew(false);
    }
  };

  const deleteTargetUsedInProject = deleteTarget
    ? isAudioEntryUsedInProject(project, deleteTarget)
    : false;

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#0F1E24]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      data-testid="unified-asset-library-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Библиотека ассетов"
    >
      <div className="w-full max-w-6xl h-[min(90dvh,780px)] rounded-3xl bg-[#F8FBFA] border border-[#D4E6E3] shadow-2xl flex flex-col overflow-hidden text-[#1F373F]">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/35 text-[#168E86] flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-lg text-[#1F373F] truncate">
                Библиотека ассетов
              </h2>
              <p className="text-xs text-[#597278] truncate">
                Профиль: {project.studentDisplayName} · {currentCategoryMeta.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="library-add-custom-btn"
              onClick={() => {
                soundFx.playClick();
                setAddFile(null);
                setAddAudioInfo(null);
                setAddOpen((v) => !v);
                setErrorMsg('');
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{activeCategory === 'audio' ? '+ Загрузить звук' : '+ Добавить свой'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopLibraryAudioPlayback();
                onClose();
              }}
              aria-label="Закрыть библиотеку"
              className="min-h-[40px] w-10 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F0EE] border border-[#DFE9E7] text-[#355059] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div
          className="px-5 py-2.5 bg-white border-b border-[#DFE9E7] flex items-center gap-1.5 overflow-x-auto shrink-0"
          role="tablist"
          aria-label="Категории библиотеки"
        >
          {LIBRARY_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`library-tab-${cat.id}`}
                onClick={() => {
                  soundFx.playClick();
                  stopLibraryAudioPlayback();
                  setActiveCategory(cat.id);
                  if (cat.id !== 'backgrounds' && sourceFilter === 'standard') {
                    setSourceFilter('all');
                  }
                  setAddFile(null);
                  setAddAudioInfo(null);
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#20B5A7] text-white shadow-2xs'
                    : 'bg-[#F4F8F7] text-[#355059] hover:bg-[#EAF4F2]'
                }`}
              >
                {cat.title} ({categoryCounts[cat.id] ?? 0})
              </button>
            );
          })}
        </div>

        {/* Audio Subsection Filter Pills (only when 'audio' is active) */}
        {activeCategory === 'audio' && (
          <div className="px-5 py-2 bg-[#FAF8FE] border-b border-[#E5DDF7] flex flex-wrap items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-extrabold text-[#6E52B8] mr-1">
              Подразделы:
            </span>
            {AUDIO_SUBCATEGORY_LABELS.map((sub) => {
              const active = audioSubFilter === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  data-testid={`library-audio-sub-${sub.id}`}
                  onClick={() => setAudioSubFilter(sub.id)}
                  className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#6E52B8] text-white'
                      : 'bg-white border border-[#E5DDF7] text-[#43346D] hover:bg-[#F1ECFC]'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Search, Filter & Sort Toolbar */}
        <div className="px-5 py-3 bg-[#F4F8F7] border-b border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#667D82] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeCategory === 'audio'
                  ? 'Поиск по названию, категории или назначению...'
                  : 'Поиск по названию или тегу...'
              }
              aria-label="Поиск по библиотеке"
              className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl bg-white border border-[#D4E6E3] text-xs font-semibold text-[#1F373F] placeholder-[#7C9398] focus:outline-none focus:border-[#20B5A7]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#D4E6E3] gap-0.5">
              {(
                activeCategory === 'backgrounds'
                  ? ([
                      { id: 'all', label: 'Все' },
                      { id: 'custom', label: 'Мои' },
                      { id: 'standard', label: 'Стандартные' },
                      { id: 'recent', label: 'Недавно использованные' },
                    ] as const)
                  : ([
                      { id: 'all', label: 'Все' },
                      { id: 'custom', label: 'Мои' },
                      { id: 'recent', label: 'Недавно использованные' },
                    ] as const)
              ).map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  data-testid={`library-filter-${flt.id}`}
                  onClick={() => setSourceFilter(flt.id)}
                  className={`min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    sourceFilter === flt.id
                      ? 'bg-[#EAF8F6] text-[#116E67]'
                      : 'text-[#597278] hover:text-[#1F373F]'
                  }`}
                >
                  {flt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Сортировка"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#D4E6E3] text-xs font-bold text-[#1F373F] cursor-pointer focus:outline-none focus:border-[#20B5A7]"
            >
              <option value="newest">Сначала мои / новые</option>
              <option value="name">По алфавиту</option>
            </select>
          </div>
        </div>

        {/* Hidden Replace Audio Input */}
        <input
          ref={replaceAudioInputRef}
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.currentTarget.value = '';
            if (f) void handleReplaceAudioFile(f);
          }}
        />

        {/* Error banner */}
        {errorMsg && (
          <div className="mx-5 mt-3 p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#A5381D] shrink-0">
            {errorMsg}
          </div>
        )}

        {/* Inline Upload Custom Asset Panel */}
        {addOpen && (
          <div className="mx-5 mt-3 p-4 rounded-2xl bg-white border border-[#20B5A7]/50 shadow-sm space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-display font-extrabold text-[#1F373F]">
                {activeCategory === 'audio'
                  ? 'Загрузить MP3 или WAV в «Звуки и музыка»'
                  : `Добавить свой ассет в раздел «${currentCategoryMeta.title}»`}
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="text-xs font-bold text-[#597278] hover:text-[#1F373F] cursor-pointer"
              >
                Скрыть
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-3 flex flex-col items-center justify-center p-3 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] min-h-[112px]">
                {activeCategory === 'audio' ? (
                  addPreviewUrl && addFile ? (
                    <div className="w-full space-y-2 text-center">
                      <div className="text-[11px] font-bold text-[#168E86] truncate">
                        {addFile.name}
                      </div>
                      <audio controls src={addPreviewUrl} className="w-full h-8" />
                      {addAudioInfo && (
                        <div className="text-[11px] text-[#597278] tabular-nums">
                          {formatAudioDuration(addAudioInfo.durationSec)} ·{' '}
                          {formatAudioSize(addFile.size)}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center space-y-1">
                      <Music className="w-6 h-6 text-[#6E52B8] mx-auto" />
                      <span className="text-xs text-[#667D82] block">
                        Выбери MP3 или WAV
                      </span>
                    </div>
                  )
                ) : addPreviewUrl ? (
                  <img
                    src={addPreviewUrl}
                    alt={addTitle || 'Превью'}
                    className="max-h-24 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-[#667D82] text-center">
                    Выбери PNG, JPG или WEBP
                  </span>
                )}
              </div>

              <div className="md:col-span-9 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#4C656C] mb-1">
                      Название
                    </label>
                    <input
                      type="text"
                      value={addTitle}
                      onChange={(e) => setAddTitle(e.target.value)}
                      placeholder={
                        activeCategory === 'audio'
                          ? 'Например: Главная тема космоса'
                          : `Например: Мой ${currentCategoryMeta.shortTitle.toLowerCase()}`
                      }
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F8FBFA] border border-[#D4E6E3] text-xs font-semibold text-[#1F373F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#4C656C] mb-1">
                      Теги (через запятую)
                    </label>
                    <input
                      type="text"
                      value={addTags}
                      onChange={(e) => setAddTags(e.target.value)}
                      placeholder={
                        activeCategory === 'audio'
                          ? 'бодрая, уровень 2, цикл'
                          : 'космос, светящийся, кристалл'
                      }
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F8FBFA] border border-[#D4E6E3] text-xs font-semibold text-[#1F373F]"
                    />
                  </div>
                </div>

                {activeCategory === 'audio' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#4C656C] mb-1">
                        Подраздел
                      </label>
                      <select
                        value={addAudioSubcategory}
                        onChange={(e) =>
                          setAddAudioSubcategory(e.target.value as AudioSubcategory)
                        }
                        className="w-full min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F8FBFA] border border-[#D4E6E3] text-xs font-bold text-[#1F373F]"
                      >
                        <option value="music">Музыка</option>
                        <option value="sfx">Эффекты</option>
                        <option value="atmosphere">Атмосфера</option>
                        <option value="voices">Голоса</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#4C656C] mb-1">
                        Назначение (необязательно)
                      </label>
                      <input
                        type="text"
                        value={addAudioTargetRole}
                        onChange={(e) => setAddAudioTargetRole(e.target.value)}
                        placeholder="Например: Музыка уровня 2 / Прыжок"
                        className="w-full min-h-[36px] px-3 py-1 rounded-xl bg-[#F8FBFA] border border-[#D4E6E3] text-xs font-semibold text-[#1F373F]"
                      />
                    </div>
                  </div>
                )}

                {activeCategory === 'bonuses' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#4C656C]">Эффект предмета:</span>
                    <select
                      value={addBonusEffect}
                      onChange={(e) =>
                        setAddBonusEffect(
                          e.target.value as NonNullable<ProfileLibraryAsset['collectibleEffect']>,
                        )
                      }
                      className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#F8FBFA] border border-[#D4E6E3] text-xs font-bold"
                    >
                      {SUPPORTED_BONUS_EFFECTS.map((eff) => (
                        <option key={eff.id} value={eff.id}>
                          {eff.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {activeCategory === 'backgrounds' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#4C656C]">Формат фона:</span>
                    {(['21:9', '4:1', '8:1'] as const).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAddPanoramaPreset(preset)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                          addPanoramaPreset === preset
                            ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                            : 'bg-[#F8FBFA] border-[#D4E6E3] text-[#355059]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    ref={uploadInputRef}
                    type="file"
                    accept={
                      activeCategory === 'audio'
                        ? '.mp3,.wav,audio/mpeg,audio/wav'
                        : 'image/png,image/jpeg,image/webp'
                    }
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.currentTarget.value = '';
                      if (!f) return;
                      if (activeCategory === 'audio') {
                        void handlePickAddAudioFile(f);
                      } else {
                        setAddFile(f);
                        if (!addTitle.trim()) {
                          setAddTitle(f.name.replace(/\.[^.]+$/, ''));
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#20B5A7] bg-[#EAF8F6] hover:bg-[#D8F2EE] text-[#116E67] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {addFile
                        ? 'Заменить файл'
                        : activeCategory === 'audio'
                          ? 'Выбрать MP3 / WAV'
                          : 'Выбрать картинку'}
                    </span>
                  </button>

                  {addFile && activeCategory !== 'backgrounds' && activeCategory !== 'audio' && (
                    <button
                      type="button"
                      onClick={() => setAddBgRemoverOpen(true)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#D4E6E3] bg-white hover:bg-[#F4F8F7] text-[#355059] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eraser className="w-4 h-4 text-[#6E52B8]" />
                      <span>Убрать белый фон</span>
                    </button>
                  )}

                  {addImageInfo && activeCategory !== 'audio' && (
                    <span className="text-xs text-[#597278] tabular-nums">
                      {addImageInfo.width}×{addImageInfo.height} px ·{' '}
                      {addImageInfo.hasAlpha ? 'прозрачный фон' : 'без прозрачности'}
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={!addFile || savingNew || !hasProfile}
                    onClick={() => void handleSaveNewAsset()}
                    className="ml-auto min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{savingNew ? 'Сохраняем...' : 'Сохранить в библиотеку'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main Card Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#597278]">
              Загружаем ассеты библиотеки...
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="py-12 px-6 rounded-2xl bg-white border border-dashed border-[#C6D8D5] text-center space-y-3">
              <div className="font-display font-extrabold text-base text-[#1F373F]">
                {activeCategory !== 'backgrounds' && !searchQuery.trim() && sourceFilter === 'all'
                  ? 'В этом разделе пока нет твоих работ'
                  : 'В этом разделе пока пусто'}
              </div>
              <p className="text-xs text-[#597278] max-w-md mx-auto">
                {activeCategory !== 'backgrounds' && !searchQuery.trim() && sourceFilter === 'all'
                  ? `Здесь хранятся только созданные или загруженные тобой ассеты. Нажми «${
                      activeCategory === 'audio' ? '+ Загрузить звук' : '+ Добавить свой'
                    }», чтобы добавить свою работу.`
                  : `Попробуй сбросить фильтр или добавь свой файл кнопкой «${
                      activeCategory === 'audio' ? '+ Загрузить звук' : '+ Добавить свой'
                    }».`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSourceFilter('all');
                  setAudioSubFilter('all');
                  setSearchQuery('');
                  setAddOpen(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold cursor-pointer"
              >
                Добавить ассет в этот раздел
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredEntries.map((entry) => {
                const thumbUrl = previewUrls[entry.id];
                const isBg = entry.category === 'backgrounds';
                const isAudio = entry.category === 'audio';
                const isPlayingAudio = playingAudioId === entry.id;
                const usedInProject = isAudio && isAudioEntryUsedInProject(project, entry);
                const dimsText =
                  entry.width && entry.height ? `${entry.width}×${entry.height}` : null;

                return (
                  <article
                    key={entry.id}
                    data-testid={`library-card-${entry.id}`}
                    className={`rounded-2xl bg-white border transition-colors flex flex-col overflow-hidden ${
                      usedInProject
                        ? 'border-[#20B5A7] ring-1 ring-[#20B5A7]/25'
                        : 'border-[#DFE9E7] hover:border-[#20B5A7]'
                    }`}
                  >
                    {isAudio ? (
                      <div className="h-32 bg-gradient-to-br from-[#F4F8F7] via-[#FAF8FE] to-[#EAF8F6] border-b border-[#EDF3F2] flex flex-col items-center justify-center p-3 gap-2 relative">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            data-testid={`library-audio-play-${entry.id}`}
                            onClick={() => void handleToggleAudioEntry(entry)}
                            aria-label={`${isPlayingAudio ? 'Остановить' : 'Прослушать'} ${entry.title}`}
                            className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs cursor-pointer transition-colors ${
                              isPlayingAudio
                                ? 'bg-[#6E52B8] text-white'
                                : 'bg-white border border-[#D4E6E3] text-[#168E86] hover:bg-[#EAF8F6]'
                            }`}
                          >
                            {isPlayingAudio ? (
                              <Square className="w-5 h-5 fill-current" />
                            ) : (
                              <Play className="w-5 h-5 fill-current ml-0.5" />
                            )}
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold text-[#4C656C]">
                          <span className="px-2 py-0.5 rounded-md bg-white border border-[#DFE9E7]">
                            {entry.audioFormatLabel || 'Аудио'}
                          </span>
                          {entry.audioDurationSec !== undefined && (
                            <span className="px-2 py-0.5 rounded-md bg-white border border-[#DFE9E7] tabular-nums">
                              {formatAudioDuration(entry.audioDurationSec)}
                            </span>
                          )}
                          {usedInProject && (
                            <span
                              data-testid={`library-used-badge-${entry.id}`}
                              className="px-2 py-0.5 rounded-md bg-[#EAF8F6] border border-[#20B5A7]/40 text-[#116E67]"
                            >
                              Используется в проекте
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="h-36 bg-[#F4F8F7] border-b border-[#EDF3F2] flex items-center justify-center p-2.5 overflow-hidden">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={entry.title}
                            className={
                              isBg
                                ? 'w-full h-full object-cover rounded-lg'
                                : 'max-h-28 max-w-full object-contain'
                            }
                          />
                        ) : (
                          <span className="text-xs text-[#7C9398]">Загрузка...</span>
                        )}
                      </div>
                    )}

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <h3 className="font-display font-extrabold text-sm text-[#1F373F] truncate">
                          {entry.title}
                        </h3>
                        <div className="text-xs text-[#597278] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{entry.statusLabel}</span>
                          {isAudio && entry.audioTargetRole && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{entry.audioTargetRole}</span>
                            </>
                          )}
                          {dimsText && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{dimsText}</span>
                            </>
                          )}
                          {entry.hasAlpha && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>PNG</span>
                            </>
                          )}
                        </div>
                        {entry.tags.length > 0 && (
                          <div className="text-[11px] text-[#7C9398] truncate">
                            {entry.tags.slice(0, 4).join(' · ')}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 pt-2 border-t border-[#EDF3F2]">
                        {onSelectEntry && (
                          <button
                            type="button"
                            data-testid={`library-use-${entry.id}`}
                            disabled={attachingId === entry.id}
                            onClick={() => void handleUseEntry(entry)}
                            className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
                          >
                            {attachingId === entry.id ? 'Подключаем...' : selectionButtonLabel}
                          </button>
                        )}
                        {isAudio ? (
                          <button
                            type="button"
                            onClick={() => void handleToggleAudioEntry(entry)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4E6E3] bg-[#F8FBFA] hover:bg-[#EAF4F2] text-[#355059] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                              onSelectEntry ? '' : 'flex-1'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5 text-[#6E52B8]" />
                            {!onSelectEntry && (
                              <span>{isPlayingAudio ? 'Стоп' : 'Слушать'}</span>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid={`library-preview-${entry.id}`}
                            onClick={() => setPreviewEntry(entry)}
                            title="Посмотреть крупно"
                            aria-label={`Посмотреть ${entry.title}`}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D4E6E3] bg-[#F8FBFA] hover:bg-[#EAF4F2] text-[#355059] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                              onSelectEntry ? '' : 'flex-1'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {!onSelectEntry && <span>Посмотреть</span>}
                          </button>
                        )}
                        {isAudio && entry.canDelete && (
                          <button
                            type="button"
                            data-testid={`library-replace-${entry.id}`}
                            onClick={() => {
                              setReplaceTarget(entry);
                              replaceAudioInputRef.current?.click();
                            }}
                            title="Заменить аудиофайл"
                            aria-label={`Заменить ${entry.title}`}
                            className="min-h-[38px] w-[38px] rounded-xl border border-[#D4E6E3] bg-white hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-[#168E86] inline-flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {entry.canDelete && (
                          <button
                            type="button"
                            data-testid={`library-delete-${entry.id}`}
                            onClick={() => setDeleteTarget(entry)}
                            title="Удалить из библиотеки"
                            aria-label={`Удалить ${entry.title}`}
                            className="min-h-[38px] w-[38px] rounded-xl border border-[#D4E6E3] bg-white hover:border-[#F28C69] hover:bg-[#FFF3EF] text-[#B54325] inline-flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* White Background Remover Submodal */}
      {addFile && activeCategory !== 'audio' && (
        <WhiteBgRemoverModal
          isOpen={addBgRemoverOpen}
          sourceFile={addFile}
          title="Убрать белый фон"
          onClose={() => setAddBgRemoverOpen(false)}
          onApply={(cleanedFile) => {
            setAddFile(cleanedFile);
            setAddBgRemoverOpen(false);
          }}
        />
      )}

      {/* Enlarged Asset Preview Modal */}
      {previewEntry && (
        <div
          className="fixed inset-0 z-[90] bg-[#0B1218]/75 flex items-center justify-center p-4"
          onClick={() => setPreviewEntry(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-[#D4E6E3] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#1F373F]">
                  {previewEntry.title}
                </h3>
                <div className="text-xs text-[#597278] mt-0.5">
                  {previewEntry.statusLabel}
                  {previewEntry.width && previewEntry.height
                    ? ` · ${previewEntry.width}×${previewEntry.height} px`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                className="w-9 h-9 rounded-xl bg-[#F4F8F7] border border-[#D4E6E3] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="h-60 rounded-xl bg-[#1C2A32] border border-[#DFE9E7] flex items-center justify-center p-4 overflow-hidden">
              {previewUrls[previewEntry.id] ? (
                <img
                  src={previewUrls[previewEntry.id]}
                  alt={previewEntry.title}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-xs text-white/70">Изображение не загружено</span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {previewEntry.canDelete && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(previewEntry)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#F28C69] bg-[#FFF3EF] text-[#B54325] text-xs font-extrabold cursor-pointer"
                >
                  Удалить из библиотеки
                </button>
              )}
              {onSelectEntry && (
                <button
                  type="button"
                  onClick={() => void handleUseEntry(previewEntry)}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
                >
                  {selectionButtonLabel}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Safe Deletion Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[95] bg-[#0B1218]/75 flex items-center justify-center p-4"
          data-testid="library-delete-confirm-modal"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#DFE9E7] p-5 space-y-4 shadow-2xl">
            <h3 className="font-display font-extrabold text-base text-[#1F373F]">
              Удалить «{deleteTarget.title}» из библиотеки?
            </h3>
            {deleteTargetUsedInProject ? (
              <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs text-[#8E351B] flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#C64528]" />
                <span>
                  Этот звук сейчас используется в твоём проекте! При удалении из библиотеки уже настроенная копия в текущей игре сохранится, но звук больше нельзя будет выбрать заново в новых проектах.
                </span>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-[#597278]">
                Объект исчезнет из твоей личной библиотеки, но все уже сохранённые уровни продолжат работать — в проекте остаётся безопасная копия файла.
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] text-[#355059] text-xs font-bold cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                data-testid="library-confirm-delete-btn"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#C64528] hover:bg-[#A6351C] text-white text-xs font-extrabold cursor-pointer"
              >
                {deleting ? 'Удаляем...' : 'Удалить'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
