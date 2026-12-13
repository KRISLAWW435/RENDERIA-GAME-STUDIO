import { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Feather,
  Footprints,
  Paintbrush,
  Plus,
  Shield,
  Skull,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import { restoreOriginalAssetFile } from '../../../storage/assetOriginalBackup';
import type {
  EnemyAttackType,
  EnemyBehavior,
  EnemyMovementType,
  EnemyProfileConfig,
  EnemyTier,
  Project,
} from '../../../types/project';
import {
  ENEMY_ATTACK_TYPE_LABELS,
  ENEMY_BEHAVIOR_EXPLANATIONS,
  ENEMY_BEHAVIOR_LABELS,
  BUILTIN_ENEMY_CATALOG,
  ENEMY_MOVEMENT_BADGES,
  ENEMY_MOVEMENT_LABELS,
  ENEMY_TIER_LABELS,
  getEnemyCapabilities,
  resolveConfiguredEnemyProfile,
} from '../../../utils/enemyCatalog';
import { getBuiltinEnemyFrameRefs } from '../../../utils/enemySprites';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage } from '../../common/SpriteImage';
import {
  UnifiedAssetTransformEditor,
  type UnifiedAssetTransformValue,
} from '../../common/UnifiedAssetTransformEditor';

interface EnemyStudioPanelProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onPlaceEnemyOnLevel: (ref: string, title: string) => void;
  onOpenCreateEnemyModal: () => void;
}

const TIER_TABS: Array<{ id: 'all' | EnemyTier; label: string; icon: typeof Shield }> = [
  { id: 'all', label: 'Все классы', icon: Sparkles },
  { id: 'normal', label: ENEMY_TIER_LABELS.normal, icon: Shield },
  { id: 'elite', label: ENEMY_TIER_LABELS.elite, icon: Swords },
  { id: 'boss', label: ENEMY_TIER_LABELS.boss, icon: Crown },
];

const MOVEMENT_FILTERS: Array<{ id: 'all' | EnemyMovementType; label: string; icon: typeof Footprints }> = [
  { id: 'all', label: 'Все типы', icon: Sparkles },
  { id: 'ground', label: ENEMY_MOVEMENT_LABELS.ground, icon: Footprints },
  { id: 'air', label: ENEMY_MOVEMENT_LABELS.air, icon: Feather },
  { id: 'boss', label: ENEMY_MOVEMENT_LABELS.boss, icon: Crown },
];

export function EnemyStudioPanel({
  project,
  onUpdateProject,
  onPlaceEnemyOnLevel,
  onOpenCreateEnemyModal,
}: EnemyStudioPanelProps) {
  const [tierTab, setTierTab] = useState<'all' | EnemyTier>('all');
  const [movementFilter, setMovementFilter] = useState<'all' | EnemyMovementType>('all');
  const [selectedRef, setSelectedRef] = useState<string>(BUILTIN_ENEMY_CATALOG[0].ref);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const [resolvedCustomUrls, setResolvedCustomUrls] = useState<Record<string, string>>({});
  const [heroRefUrl, setHeroRefUrl] = useState<string | undefined>(undefined);
  const [surfaceRefUrl, setSurfaceRefUrl] = useState<string | undefined>(undefined);
  const [revertingOriginal, setRevertingOriginal] = useState(false);
  const [animFrameIdx, setAnimFrameIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setAnimFrameIdx((v) => (v + 1) % 4);
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const refsToLoad = Array.from(
      new Set(
        BUILTIN_ENEMY_CATALOG.flatMap((e) => {
          const frames = getBuiltinEnemyFrameRefs(e.ref);
          return [e.ref, ...(frames?.idle ?? []), ...(frames?.run ?? [])].filter(Boolean);
        }),
      ),
    );
    Promise.all(
      refsToLoad.map(async (r) => [r, await resolvePresetAssetDataUrlAsync(r)] as const),
    )
      .then((pairs) => {
        if (!active) return;
        const next: Record<string, string> = {};
        for (const [k, v] of pairs) {
          if (v) next[k] = v;
        }
        setThumbUrls(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const customEnemies = useMemo(
    () => project.assets.filter((a) => a.purpose === 'enemy'),
    [project.assets],
  );

  const allEntries = useMemo(() => {
    const builtIn = BUILTIN_ENEMY_CATALOG.map((item) => {
      const profile = resolveConfiguredEnemyProfile(item.ref, project.runnerGame.objectSettings);
      const caps = getEnemyCapabilities(item.ref, profile);
      return {
        ref: item.ref,
        profile,
        caps,
        isCustom: false,
        assetId: '',
      };
    });
    const userOnes = customEnemies.map((asset) => {
      const ref = `blob:${asset.assetId}`;
      const base = resolveConfiguredEnemyProfile(ref, project.runnerGame.objectSettings);
      const profile: EnemyProfileConfig = {
        ...base,
        name:
          project.runnerGame.objectSettings?.[ref]?.enemyConfig?.name ||
          project.runnerGame.objectSettings?.[ref]?.title ||
          asset.label ||
          base.name,
      };
      return {
        ref,
        profile,
        caps: getEnemyCapabilities(ref, profile),
        isCustom: true,
        assetId: asset.assetId,
      };
    });
    return [...userOnes, ...builtIn];
  }, [customEnemies, project.runnerGame.objectSettings]);

  const filteredEntries = useMemo(
    () =>
      allEntries.filter((entry) => {
        const tierOk = tierTab === 'all' || (entry.profile.tier || 'normal') === tierTab;
        const moveOk = movementFilter === 'all' || entry.caps.movementType === movementFilter;
        return tierOk && moveOk;
      }),
    [allEntries, tierTab, movementFilter],
  );

  const activeEntry =
    allEntries.find((e) => e.ref === selectedRef) ??
    filteredEntries[0] ??
    allEntries[0];

  const activeProfile = activeEntry.profile;
  const activeCapabilities = activeEntry.caps;

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];
    const resolveAny = async (ref?: string): Promise<string | undefined> => {
      if (!ref) return undefined;
      if (ref.startsWith('blob:')) {
        const rec = await getAssetBlob(project.projectId, ref.slice(5));
        if (!rec?.blob) return undefined;
        const url = URL.createObjectURL(rec.blob);
        objectUrls.push(url);
        return url;
      }
      if (ref.startsWith('preset:')) {
        return (await resolvePresetAssetDataUrlAsync(ref)) || resolvePresetAssetDataUrl(ref);
      }
      return ref;
    };

    const firstSolidRef =
      project.runnerGame.levels[0]?.tilemap?.cells.find((c) => c.kind === 'solid')?.ref || '';
    const surfaceRef =
      project.runnerGame.levels[0]?.groundRef || firstSolidRef || 'preset:tile:forest-ground';

    void (async () => {
      const [enemyUrl, heroUrl, surfUrl] = await Promise.all([
        resolveAny(activeEntry.ref),
        resolveAny(project.runnerGame.character.poses.idle),
        resolveAny(surfaceRef),
      ]);
      if (!active) {
        objectUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      if (enemyUrl) {
        setResolvedCustomUrls((prev) => ({ ...prev, [activeEntry.ref]: enemyUrl }));
      }
      setHeroRefUrl(heroUrl);
      setSurfaceRefUrl(surfUrl);
    })();

    return () => {
      active = false;
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [
    project.projectId,
    project.assets.length,
    activeEntry.ref,
    project.runnerGame.character.poses.idle,
    project.runnerGame.levels,
  ]);

  const updateEnemyProfile = (ref: string, patch: Partial<EnemyProfileConfig>) => {
    const merged: EnemyProfileConfig = {
      ...resolveConfiguredEnemyProfile(ref, project.runnerGame.objectSettings),
      ...patch,
    };
    onUpdateProject((prev) => ({
      ...prev,
      assets: prev.assets.map((a) =>
        `blob:${a.assetId}` === ref
          ? {
              ...a,
              label: merged.name,
              enemyProfile: merged,
            }
          : a,
      ),
      runnerGame: {
        ...prev.runnerGame,
        objectSettings: {
          ...(prev.runnerGame.objectSettings ?? {}),
          [ref]: {
            ...(prev.runnerGame.objectSettings?.[ref] ?? {}),
            title: merged.name,
            behavior:
              merged.behavior === 'fly'
                ? 'fly'
                : merged.behavior === 'guard'
                  ? 'guard'
                  : 'patrol',
            enemyConfig: merged,
          },
        },
      },
    }));
  };

  const renderSprite = (ref: string, name: string, className: string, animated = false) => {
    if (ref.startsWith('blob:')) {
      return (
        <AssetBlobImage
          projectId={project.projectId}
          assetId={ref.slice(5)}
          alt={name}
          className={className}
        />
      );
    }
    const frameRefs = getBuiltinEnemyFrameRefs(ref);
    const runRefs = frameRefs?.run;
    const activeFrameRef =
      animated && runRefs && runRefs.length
        ? runRefs[animFrameIdx % runRefs.length] || ref
        : ref;
    const src =
      thumbUrls[activeFrameRef] ||
      thumbUrls[ref] ||
      resolvePresetAssetDataUrl(activeFrameRef) ||
      resolvePresetAssetDataUrl(ref);
    return <img src={src} alt={name} className={className} />;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Классы противников">
            {TIER_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = tierTab === tab.id;
              const count =
                tab.id === 'all'
                  ? allEntries.length
                  : allEntries.filter((e) => (e.profile.tier || 'normal') === tab.id).length;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    soundFx.playClick();
                    setTierTab(tab.id);
                    const firstInTab = allEntries.find(
                      (e) =>
                        (tab.id === 'all' || (e.profile.tier || 'normal') === tab.id) &&
                        (movementFilter === 'all' || e.caps.movementType === movementFilter),
                    );
                    if (firstInTab) setSelectedRef(firstInTab.ref);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? tab.id === 'boss'
                        ? 'bg-[#C64528] border-[#C64528] text-white'
                        : 'bg-[#9679DD] border-[#9679DD] text-white'
                      : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  <span className="text-[10px] opacity-80">({count})</span>
                </button>
              );
            })}
          </div>

          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Категории движения врагов"
            data-testid="enemy-studio-movement-filters"
          >
            {MOVEMENT_FILTERS.map((mf) => {
              const Icon = mf.icon;
              const active = movementFilter === mf.id;
              const count =
                mf.id === 'all'
                  ? allEntries.length
                  : allEntries.filter((e) => e.caps.movementType === mf.id).length;
              return (
                <button
                  key={mf.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setMovementFilter(mf.id);
                    const firstInFilter = allEntries.find(
                      (e) =>
                        (tierTab === 'all' || (e.profile.tier || 'normal') === tierTab) &&
                        (mf.id === 'all' || e.caps.movementType === mf.id),
                    );
                    if (firstInFilter) setSelectedRef(firstInFilter.ref);
                  }}
                  className={`min-h-[32px] px-2.5 py-1 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? mf.id === 'air'
                        ? 'bg-[#0284C7] border-[#0284C7] text-white'
                        : mf.id === 'boss'
                          ? 'bg-[#C64528] border-[#C64528] text-white'
                          : 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{mf.label}</span>
                  <span className="text-[10px] opacity-80">({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            onOpenCreateEnemyModal();
          }}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Создать своего врага / босса</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Categorized Enemy Cards */}
        <div className="xl:col-span-5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredEntries.map((entry) => {
              const selected = activeEntry.ref === entry.ref;
              const p = entry.profile;
              const isBoss = p.tier === 'boss';
              const moveType = entry.caps.movementType;
              const tooltipText = `${p.name} (${ENEMY_MOVEMENT_BADGES[moveType]} · ${p.hp} HP). ${p.description || ENEMY_BEHAVIOR_EXPLANATIONS[p.behavior]}`;
              return (
                <button
                  key={entry.ref}
                  type="button"
                  title={tooltipText}
                  onClick={() => {
                    soundFx.playClick();
                    setSelectedRef(entry.ref);
                  }}
                  className={`p-3 rounded-2xl border text-left flex items-center gap-3 cursor-pointer transition-all ${
                    selected
                      ? isBoss
                        ? 'bg-[#FFF3EF] border-[#C64528] ring-2 ring-[#C64528]/25'
                        : 'bg-[#F8F5FD] border-[#9679DD] ring-2 ring-[#9679DD]/25'
                      : 'bg-white border-[#DFE9E7] hover:border-[#9679DD]'
                  }`}
                >
                  <div className="w-12 h-12 rounded-xl bg-[#0F1822] flex items-center justify-center p-1 shrink-0">
                    {renderSprite(entry.ref, p.name, 'w-full h-full object-contain', selected)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-display font-extrabold text-xs text-[#263D45] truncate">
                        {p.name}
                      </span>
                      {entry.isCustom && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EAF8F6] text-[#168E86] text-[9px] font-bold">
                          Свой
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                          moveType === 'air'
                            ? 'bg-[#E0F2FE] text-[#0369A1]'
                            : moveType === 'boss'
                              ? 'bg-[#FFF3EF] text-[#C64528]'
                              : 'bg-[#EAF8F6] text-[#116E67]'
                        }`}
                      >
                        {ENEMY_MOVEMENT_BADGES[moveType]}
                      </span>
                      <span className="text-[11px] text-[#667D82] tabular-nums">
                        {p.hp} HP · +{p.rewardPoints ?? 25}
                      </span>
                    </div>
                    <div className="text-[10px] font-semibold text-[#6E52B8] truncate mt-0.5">
                      {ENEMY_BEHAVIOR_LABELS[p.behavior]}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Active Enemy / Boss Inspector & Live Test Bridge */}
        <div className="xl:col-span-7 p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EDF3F2]">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-16 h-16 rounded-2xl bg-[#0F1822] border border-slate-700 flex items-center justify-center p-2 shrink-0 relative"
                title="Предпросмотр анимации Idle / Move"
              >
                {renderSprite(activeEntry.ref, activeProfile.name, 'w-full h-full object-contain', true)}
                {!activeEntry.isCustom && (
                  <span className="absolute -bottom-1.5 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-600 text-[8px] font-extrabold uppercase tracking-wider text-cyan-300">
                    {`move ${animFrameIdx === 3 ? 2 : animFrameIdx + 1}`}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-extrabold text-base text-[#263D45] truncate">
                    {activeProfile.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      activeProfile.tier === 'boss'
                        ? 'bg-[#FFF3EF] text-[#C64528] border border-[#F28C69]'
                        : activeProfile.tier === 'elite'
                          ? 'bg-[#F8F5FD] text-[#6E52B8] border border-[#9679DD]/40'
                          : 'bg-[#F4F8F7] text-[#168E86] border border-[#DFE9E7]'
                    }`}
                  >
                    {ENEMY_TIER_LABELS[activeProfile.tier || 'normal']}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      activeCapabilities.canFly
                        ? 'bg-[#E0F2FE] text-[#0369A1] border border-[#7DD3FC]'
                        : activeCapabilities.movementType === 'boss'
                          ? 'bg-[#FFF3EF] text-[#C64528] border border-[#F28C69]'
                          : 'bg-[#EAF8F6] text-[#116E67] border border-[#20B5A7]/30'
                    }`}
                  >
                    {ENEMY_MOVEMENT_BADGES[activeCapabilities.movementType]}
                  </span>
                </div>
                {activeProfile.description && (
                  <p className="text-xs font-semibold text-[#263D45] mt-1">
                    {activeProfile.description}
                  </p>
                )}
                <p className="text-[11px] text-[#667D82] mt-0.5">
                  Настрой поведение и характеристики — изменения сразу действуют на уровне и в HTML-экспорте.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFx.playSuccess();
                onPlaceEnemyOnLevel(activeEntry.ref, activeProfile.name);
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
            >
              <Paintbrush className="w-4 h-4" />
              <span>Выбрать кистью на уровень</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="font-bold text-[#263D45]">Название противника</span>
              <input
                type="text"
                value={activeProfile.name}
                onChange={(e) => updateEnemyProfile(activeEntry.ref, { name: e.target.value })}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] font-semibold text-[#263D45]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-[#263D45]">Роль и размер (класс)</span>
              <select
                value={activeProfile.tier || 'normal'}
                onChange={(e) => {
                  const nextTier = e.target.value as EnemyTier;
                  updateEnemyProfile(activeEntry.ref, {
                    tier: nextTier,
                    hp: nextTier === 'boss' ? Math.max(6, activeProfile.hp) : activeProfile.hp,
                    rewardPoints:
                      nextTier === 'boss'
                        ? Math.max(150, activeProfile.rewardPoints ?? 150)
                        : activeProfile.rewardPoints,
                  });
                }}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] font-bold text-[#263D45]"
              >
                <option value="normal">Обычный враг (1x)</option>
                <option value="elite">Усиленный враг (1.2x)</option>
                <option value="boss">Босс уровня (1.56x + полоса HP)</option>
              </select>
            </label>

            <label className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                <span>Здоровье (HP)</span>
                <span className="text-[#C64528]">{activeProfile.hp} HP</span>
              </div>
              <input
                type="range"
                min={1}
                max={activeProfile.tier === 'boss' ? 25 : 10}
                step={1}
                value={activeProfile.hp}
                onChange={(e) =>
                  updateEnemyProfile(activeEntry.ref, { hp: Number(e.target.value) })
                }
                className="w-full accent-[#C64528]"
              />
            </label>

            <label className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                <span>Скорость передвижения</span>
                <span className="text-[#168E86]">{activeProfile.speed} px/с</span>
              </div>
              <input
                type="range"
                min={40}
                max={220}
                step={5}
                value={activeProfile.speed}
                onChange={(e) =>
                  updateEnemyProfile(activeEntry.ref, { speed: Number(e.target.value) })
                }
                className="w-full accent-[#20B5A7]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-[#263D45]">Поведение (ИИ)</span>
              <select
                value={
                  activeCapabilities.allowedBehaviors.includes(activeProfile.behavior)
                    ? activeProfile.behavior
                    : activeCapabilities.allowedBehaviors[0]
                }
                onChange={(e) =>
                  updateEnemyProfile(activeEntry.ref, {
                    behavior: e.target.value as EnemyBehavior,
                  })
                }
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] font-bold text-[#263D45]"
              >
                {activeCapabilities.allowedBehaviors.map((b) => (
                  <option key={b} value={b}>
                    {ENEMY_BEHAVIOR_LABELS[b]}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-[#667D82] leading-snug">
                {ENEMY_BEHAVIOR_EXPLANATIONS[activeProfile.behavior]}
              </span>
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-[#263D45]">Тип атаки</span>
              <select
                value={
                  activeCapabilities.allowedAttackTypes.includes(activeProfile.attackType)
                    ? activeProfile.attackType
                    : activeCapabilities.allowedAttackTypes[0]
                }
                onChange={(e) =>
                  updateEnemyProfile(activeEntry.ref, {
                    attackType: e.target.value as EnemyAttackType,
                  })
                }
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] font-bold text-[#263D45]"
              >
                {activeCapabilities.allowedAttackTypes.map((at) => (
                  <option key={at} value={at}>
                    {ENEMY_ATTACK_TYPE_LABELS[at]}
                  </option>
                ))}
              </select>
            </label>

            <label className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                <span>Расстояние патрулирования</span>
                <span className="text-[#168E86]">
                  {activeProfile.patrolSpan ?? 140} px (≈{Math.max(2, Math.round((activeProfile.patrolSpan ?? 140) / 45))} кл.)
                </span>
              </div>
              <input
                type="range"
                aria-label="Расстояние патрулирования"
                min={70}
                max={420}
                step={15}
                value={activeProfile.patrolSpan ?? 140}
                onChange={(e) =>
                  updateEnemyProfile(activeEntry.ref, { patrolSpan: Number(e.target.value) })
                }
                className="w-full accent-[#20B5A7]"
              />
            </label>

            <label className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                <span>Радиус обнаружения героя</span>
                <span className="text-[#6E52B8]">
                  {activeProfile.detectRadius ?? 210} px (≈{Math.max(2, Math.round((activeProfile.detectRadius ?? 210) / 45))} кл.)
                </span>
              </div>
              <input
                type="range"
                aria-label="Радиус обнаружения героя"
                min={100}
                max={480}
                step={15}
                value={activeProfile.detectRadius ?? 210}
                onChange={(e) =>
                  updateEnemyProfile(activeEntry.ref, { detectRadius: Number(e.target.value) })
                }
                className="w-full accent-[#9679DD]"
              />
            </label>

            {activeEntry.isCustom && activeProfile.tier !== 'boss' && (
              <label className="space-y-1 block sm:col-span-2">
                <span className="font-bold text-[#263D45]">Среда передвижения (для своего врага)</span>
                <div className="flex gap-2">
                  {(
                    [
                      { id: 'ground', label: 'Наземный (ставится на платформу)' },
                      { id: 'air', label: 'Воздушный (можно ставить в воздухе)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateEnemyProfile(activeEntry.ref, {
                          movementType: opt.id,
                          behavior:
                            opt.id === 'air' && (activeProfile.behavior === 'patrol' || activeProfile.behavior === 'guard')
                              ? 'fly'
                              : opt.id === 'ground' && activeProfile.behavior === 'fly'
                                ? 'patrol'
                                : activeProfile.behavior,
                        })
                      }
                      className={`flex-1 min-h-[36px] px-3 rounded-xl border text-xs font-extrabold cursor-pointer ${
                        activeCapabilities.movementType === opt.id
                          ? opt.id === 'air'
                            ? 'bg-[#0284C7] border-[#0284C7] text-white'
                            : 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </label>
            )}

            <label className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                <span>Урон по герою</span>
                <span>{activeProfile.damage} ♥</span>
              </div>
              <input
                type="range"
                min={1}
                max={3}
                step={1}
                value={activeProfile.damage}
                onChange={(e) =>
                  updateEnemyProfile(activeEntry.ref, { damage: Number(e.target.value) })
                }
                className="w-full accent-[#F28C69]"
              />
            </label>

            <label className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                <span>Награда за победу</span>
                <span className="text-[#D99B16]">+{activeProfile.rewardPoints ?? 25} очк.</span>
              </div>
              <input
                type="range"
                min={10}
                max={300}
                step={5}
                value={activeProfile.rewardPoints ?? 25}
                onChange={(e) =>
                  updateEnemyProfile(activeEntry.ref, { rewardPoints: Number(e.target.value) })
                }
                className="w-full accent-[#F3C54A]"
              />
            </label>
          </div>

          {activeProfile.tier === 'boss' ? (
            <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs text-[#8E351B] flex items-start gap-2">
              <Skull className="w-4 h-4 shrink-0 mt-0.5 text-[#C64528]" />
              <div>
                <div className="font-extrabold text-[#B54325]">
                  Логика босса: 2 фазы боя + полоса здоровья в HUD (ставится на платформу/арену)
                </div>
                <p className="text-[11px] mt-0.5 leading-relaxed">
                  Босс патрулирует арену, предупреждает перед рывком или выстрелом, а при падении HP ниже 50% ускоряется и пускает веер из 3 снарядов. В разделе «Правила игры» можно выбрать цель уровня «Победить босса».
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/35 text-xs text-[#168E86] flex items-start gap-2">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {activeCapabilities.canFly
                  ? 'Воздушный враг: выбери кистью и поставь в любую свободную клетку в воздухе или над платформой.'
                  : 'Наземный враг: выбери кистью и поставь на клетку над твёрдой платформой (в пустоту ставить нельзя).'}
              </span>
            </div>
          )}

          {(() => {
            const activeObjSetting = project.runnerGame.objectSettings?.[activeEntry.ref];
            const customAsset = activeEntry.isCustom
              ? project.assets.find((a) => a.assetId === activeEntry.assetId)
              : undefined;
            const enemyImageUrl = activeEntry.isCustom
              ? resolvedCustomUrls[activeEntry.ref]
              : resolvedCustomUrls[activeEntry.ref] ||
                thumbUrls[activeEntry.ref] ||
                resolvePresetAssetDataUrl(activeEntry.ref);
            const transformValue: UnifiedAssetTransformValue = {
              visualScale: activeObjSetting?.visualScale ?? customAsset?.visualScale ?? 1,
              visualOffsetX: activeObjSetting?.visualOffsetX ?? customAsset?.visualOffsetX ?? 0,
              visualOffsetY: activeObjSetting?.visualOffsetY ?? customAsset?.visualOffsetY ?? 0,
            };
            const canRevert = Boolean(activeEntry.isCustom && customAsset?.originalAssetId);

            return (
              <UnifiedAssetTransformEditor
                mode="enemy"
                compact
                title="Размер и положение врага относительно героя и опоры"
                imageSrc={enemyImageUrl}
                imageAlt={activeProfile.name}
                heroReferenceSrc={heroRefUrl}
                platformSurfaceSrc={surfaceRefUrl}
                enemyMovementType={activeCapabilities.movementType}
                value={transformValue}
                canRevertOriginal={canRevert}
                revertingOriginal={revertingOriginal}
                onChange={(next) => {
                  onUpdateProject((prev) => ({
                    ...prev,
                    assets: prev.assets.map((a) =>
                      `blob:${a.assetId}` === activeEntry.ref
                        ? {
                            ...a,
                            visualScale: next.visualScale,
                            visualOffsetX: next.visualOffsetX,
                            visualOffsetY: next.visualOffsetY,
                          }
                        : a,
                    ),
                    runnerGame: {
                      ...prev.runnerGame,
                      objectSettings: {
                        ...(prev.runnerGame.objectSettings ?? {}),
                        [activeEntry.ref]: {
                          ...(prev.runnerGame.objectSettings?.[activeEntry.ref] ?? {}),
                          title: activeProfile.name,
                          visualScale: next.visualScale,
                          visualOffsetX: next.visualOffsetX,
                          visualOffsetY: next.visualOffsetY,
                        },
                      },
                    },
                  }));
                }}
                onRevertOriginal={
                  canRevert && customAsset?.originalAssetId
                    ? async () => {
                        setRevertingOriginal(true);
                        try {
                          const restored = await restoreOriginalAssetFile({
                            projectId: project.projectId,
                            originalAssetId: customAsset.originalAssetId!,
                            fallbackAssetId: activeEntry.assetId,
                          });
                          if (!restored) return;
                          await saveAssetBlob(
                            project.projectId,
                            activeEntry.assetId,
                            restored,
                            restored.name,
                          );
                          const objUrl = URL.createObjectURL(restored);
                          setResolvedCustomUrls((prev) => ({
                            ...prev,
                            [activeEntry.ref]: objUrl,
                          }));
                          onUpdateProject((prev) => ({
                            ...prev,
                            assets: prev.assets.map((a) =>
                              a.assetId === activeEntry.assetId
                                ? {
                                    ...a,
                                    fileName: restored.name,
                                    size: restored.size,
                                    visualScale: 1,
                                    visualOffsetX: 0,
                                    visualOffsetY: 0,
                                  }
                                : a,
                            ),
                            runnerGame: {
                              ...prev.runnerGame,
                              objectSettings: {
                                ...(prev.runnerGame.objectSettings ?? {}),
                                [activeEntry.ref]: {
                                  ...(prev.runnerGame.objectSettings?.[activeEntry.ref] ?? {}),
                                  visualScale: 1,
                                  visualOffsetX: 0,
                                  visualOffsetY: 0,
                                },
                              },
                            },
                          }));
                          soundFx.playSuccess();
                        } finally {
                          setRevertingOriginal(false);
                        }
                      }
                    : undefined
                }
              />
            );
          })()}
        </div>
      </div>
    </div>
  );
}
