import { useEffect, useMemo, useState } from 'react';
import {
  Crown,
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
import type {
  EnemyAttackType,
  EnemyBehavior,
  EnemyProfileConfig,
  EnemyTier,
  Project,
} from '../../../types/project';
import {
  ENEMY_ATTACK_TYPE_LABELS,
  ENEMY_BEHAVIOR_EXPLANATIONS,
  ENEMY_BEHAVIOR_LABELS,
  BUILTIN_ENEMY_CATALOG,
  ENEMY_TIER_LABELS,
  getEnemyCapabilities,
  resolveConfiguredEnemyProfile,
} from '../../../utils/enemyCatalog';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage } from '../../common/SpriteImage';

interface EnemyStudioPanelProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onPlaceEnemyOnLevel: (ref: string, title: string) => void;
  onOpenCreateEnemyModal: () => void;
}

const TIER_TABS: Array<{ id: EnemyTier; label: string; icon: typeof Shield }> = [
  { id: 'normal', label: ENEMY_TIER_LABELS.normal, icon: Shield },
  { id: 'elite', label: ENEMY_TIER_LABELS.elite, icon: Swords },
  { id: 'boss', label: ENEMY_TIER_LABELS.boss, icon: Crown },
];

export function EnemyStudioPanel({
  project,
  onUpdateProject,
  onPlaceEnemyOnLevel,
  onOpenCreateEnemyModal,
}: EnemyStudioPanelProps) {
  const [tierTab, setTierTab] = useState<EnemyTier>('normal');
  const [selectedRef, setSelectedRef] = useState<string>(BUILTIN_ENEMY_CATALOG[0].ref);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    Promise.all(
      BUILTIN_ENEMY_CATALOG.map(async (e) => [e.ref, await resolvePresetAssetDataUrlAsync(e.ref)] as const),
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
    const builtIn = BUILTIN_ENEMY_CATALOG.map((item) => ({
      ref: item.ref,
      profile: resolveConfiguredEnemyProfile(item.ref, project.runnerGame.objectSettings),
      isCustom: false,
      assetId: '',
    }));
    const userOnes = customEnemies.map((asset) => {
      const ref = `blob:${asset.assetId}`;
      const base = resolveConfiguredEnemyProfile(ref, project.runnerGame.objectSettings);
      return {
        ref,
        profile: {
          ...base,
          name:
            project.runnerGame.objectSettings?.[ref]?.enemyConfig?.name ||
            project.runnerGame.objectSettings?.[ref]?.title ||
            asset.label ||
            base.name,
        },
        isCustom: true,
        assetId: asset.assetId,
      };
    });
    return [...userOnes, ...builtIn];
  }, [customEnemies, project.runnerGame.objectSettings]);

  const filteredEntries = useMemo(
    () => allEntries.filter((entry) => (entry.profile.tier || 'normal') === tierTab),
    [allEntries, tierTab],
  );

  const activeEntry =
    allEntries.find((e) => e.ref === selectedRef) ??
    filteredEntries[0] ??
    allEntries[0];

  const activeProfile = activeEntry.profile;
  const activeCapabilities = getEnemyCapabilities(activeEntry.ref, activeProfile);

  const updateEnemyProfile = (ref: string, patch: Partial<EnemyProfileConfig>) => {
    const merged: EnemyProfileConfig = {
      ...resolveConfiguredEnemyProfile(ref, project.runnerGame.objectSettings),
      ...patch,
    };
    onUpdateProject((prev) => ({
      ...prev,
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

  const renderSprite = (ref: string, name: string, className: string) => {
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
    const src = thumbUrls[ref] || resolvePresetAssetDataUrl(ref);
    return <img src={src} alt={name} className={className} />;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Классы противников">
          {TIER_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tierTab === tab.id;
            const count = allEntries.filter((e) => (e.profile.tier || 'normal') === tab.id).length;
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
                    (e) => (e.profile.tier || 'normal') === tab.id,
                  );
                  if (firstInTab) setSelectedRef(firstInTab.ref);
                }}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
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
              return (
                <button
                  key={entry.ref}
                  type="button"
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
                    {renderSprite(entry.ref, p.name, 'w-full h-full object-contain')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display font-extrabold text-xs text-[#263D45] truncate">
                        {p.name}
                      </span>
                      {entry.isCustom && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EAF8F6] text-[#168E86] text-[9px] font-bold">
                          Свой
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#667D82] mt-0.5 tabular-nums">
                      {p.hp} HP · Урон {p.damage} · +{p.rewardPoints ?? 25} очк.
                    </div>
                    <div className="text-[10px] font-semibold text-[#6E52B8] truncate">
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
              <div className="w-16 h-16 rounded-2xl bg-[#0F1822] border border-slate-700 flex items-center justify-center p-2 shrink-0">
                {renderSprite(activeEntry.ref, activeProfile.name, 'w-full h-full object-contain')}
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
                </div>
                <p className="text-xs text-[#667D82] mt-0.5">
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
                  Логика босса: 2 фазы боя + полоса здоровья в HUD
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
                Чтобы поставить этого противника на карту, нажми «Выбрать кистью на уровень» и кликни по клетке над платформой.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
