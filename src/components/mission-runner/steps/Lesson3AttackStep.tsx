import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eraser,
  FolderOpen,
  Sparkles,
  Swords,
  Upload,
  Zap,
} from 'lucide-react';
import { saveAssetBlob } from '../../../storage/indexeddb';
import { saveCustomAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { appendBuildEvent } from '../../../storage/projectFactory';
import {
  UNASSIGNED_PROFILE_ID,
  type LocomotionProfile,
  type Project,
  type RunnerLevelConfig,
} from '../../../types/project';
import { resolveEffectiveHeroConfig } from '../../../utils/heroConfig';
import { runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import {
  LOCOMOTION_PROFILE_OPTIONS,
  buildLesson3AttackPosePrompt,
  buildLesson3ProjectilePrompt,
  getLocomotionOption,
  inferLocomotionProfileFromHero,
} from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';

interface Lesson3AttackStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function Lesson3AttackStep({
  project,
  onUpdateProject,
}: Lesson3AttackStepProps) {
  const char = project.runnerGame.character;
  const lesson3State = project.missions?.['mission-03']?.lesson3;
  const inferredProfile = useMemo(
    () => inferLocomotionProfileFromHero(project.gameBrief),
    [project.gameBrief],
  );
  const locomotionProfile: LocomotionProfile =
    char.locomotionProfile || inferredProfile;
  const locomotionOpt = useMemo(
    () => getLocomotionOption(locomotionProfile),
    [locomotionProfile],
  );

  const currentAttacks =
    char.gameplay?.attacks && char.gameplay.attacks.length > 0
      ? char.gameplay.attacks
      : resolveEffectiveHeroConfig(project.runnerGame, 0).attacks;
  const activeAttackType: 'melee' | 'ranged' =
    lesson3State?.attackType ||
    (currentAttacks.includes('ranged') && !currentAttacks.includes('melee')
      ? 'ranged'
      : 'melee');

  const [customLocomotionLabel, setCustomLocomotionLabel] = useState(
    char.customLocomotionLabel || '',
  );
  const [attackActionIdea, setAttackActionIdea] = useState(
    activeAttackType === 'ranged'
      ? locomotionOpt.rangedIdeas[0] || ''
      : locomotionOpt.meleeIdeas[0] || '',
  );
  const [projectileIdea, setProjectileIdea] = useState(
    char.gameplay?.projectileTitle || 'энергетический заряд',
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [busy, setBusy] = useState(false);

  const [bgModalTarget, setBgModalTarget] = useState<'attack' | 'projectile' | null>(null);
  const [bgModalFile, setBgModalFile] = useState<File | null>(null);
  const [lastAttackFile, setLastAttackFile] = useState<File | null>(null);
  const [lastProjectileFile, setLastProjectileFile] = useState<File | null>(null);

  const [libraryOpenFor, setLibraryOpenFor] = useState<'attacks' | null>(null);

  const attackFileInputRef = useRef<HTMLInputElement>(null);
  const projectileFileInputRef = useRef<HTMLInputElement>(null);

  const attackPrompt = useMemo(
    () =>
      buildLesson3AttackPosePrompt({
        heroName: char.name || project.gameBrief.hero || 'Герой',
        brief: project.gameBrief,
        locomotionProfile,
        customLocomotionLabel,
        attackType: activeAttackType,
        attackActionIdea,
      }),
    [
      char.name,
      project.gameBrief,
      locomotionProfile,
      customLocomotionLabel,
      activeAttackType,
      attackActionIdea,
    ],
  );

  const projectilePrompt = useMemo(
    () =>
      buildLesson3ProjectilePrompt({
        heroName: char.name || 'Герой',
        brief: project.gameBrief,
        idea: projectileIdea,
      }),
    [char.name, project.gameBrief, projectileIdea],
  );

  const handleCopyPrompt = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      soundFx.playClick();
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      soundFx.playError();
    }
  };

  const updateAttackConfig = (
    nextLocomotion: LocomotionProfile,
    nextAttackType: 'melee' | 'ranged',
    customLabel?: string,
  ) => {
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const baseGameplay = resolveEffectiveHeroConfig(prev.runnerGame, 0);
      const nextAttacks: Array<'stomp' | 'melee' | 'ranged'> = ['stomp', nextAttackType];
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            locomotionProfile: nextLocomotion,
            ...(customLabel !== undefined
              ? { customLocomotionLabel: customLabel }
              : {}),
            gameplay: {
              ...baseGameplay,
              attacks: nextAttacks,
            },
          },
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              attackType: nextAttackType,
              attackConfigured: Boolean(prev.runnerGame.character.poses.attack),
            },
          },
        },
      };
    });
  };

  const persistAttackSpriteFile = async (
    file: File,
    target: 'attack' | 'projectile',
    skipBgCheck = false,
  ) => {
    setBusy(true);
    setUploadError('');
    try {
      const check = await runTechnicalImageCheck(file, 'character');
      if (!skipBgCheck && !check.hasAlpha && check.passed !== false) {
        setBgModalFile(file);
        setBgModalTarget(target);
        setBusy(false);
        return;
      }

      const id =
        target === 'attack'
          ? `l3-attack-${Date.now()}`
          : `l3-projectile-${Date.now()}`;
      const ref = `blob:${id}`;
      await saveAssetBlob(project.projectId, id, file, file.name);

      const ownerProfileId = project.ownerProfileId || UNASSIGNED_PROFILE_ID;
      await saveCustomAssetToLibrary({
        ownerProfileId,
        category: 'attacks',
        title:
          target === 'attack'
            ? `Атака: ${char.name || 'Герой'}`
            : `Снаряд: ${projectileIdea || 'Заряд'}`,
        tags: [locomotionOpt.title, activeAttackType === 'melee' ? 'Ближний удар' : 'Выстрел'],
        purpose: 'character',
        materialRole: target === 'attack' ? 'attack' : 'projectile',
        blob: file,
        fileName: file.name,
        width: check.width,
        height: check.height,
        hasAlpha: check.hasAlpha,
        source: 'lesson3-wizard',
        attackType: activeAttackType,
      });

      if (target === 'attack') {
        setLastAttackFile(file);
      } else {
        setLastProjectileFile(file);
      }

      const now = new Date().toISOString();
      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        const baseGameplay = resolveEffectiveHeroConfig(prev.runnerGame, 0);
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prev.runnerGame.character,
              locomotionProfile,
              ...(target === 'attack'
                ? {
                    poses: {
                      ...prev.runnerGame.character.poses,
                      attack: ref,
                    },
                    attackFrames: [ref],
                    poseWorkflow: {
                      ...(prev.runnerGame.character.poseWorkflow || {}),
                      attack: {
                        status: 'verified',
                        identityConfirmed: true,
                        technicalCheck: check,
                        updatedAt: now,
                        source: 'upload',
                      },
                    },
                  }
                : {
                    gameplay: {
                      ...baseGameplay,
                      attacks: ['stomp', activeAttackType],
                      projectileSpriteRef: ref,
                      projectileTitle: projectileIdea.trim() || 'Снаряд героя',
                    },
                  }),
            },
          },
          assets: [
            ...prev.assets.filter((a) => a.assetId !== id),
            {
              assetId: id,
              fileName: file.name,
              mimeType: file.type || 'image/png',
              size: file.size,
              width: check.width,
              height: check.height,
              hasAlpha: check.hasAlpha,
              alphaRatio: check.alphaRatio,
              ...(target === 'attack' ? { poseSlot: 'attack' as const } : {}),
              purpose: target === 'attack' ? ('character' as const) : ('other' as const),
              internalWorkshopOnly: true,
              label:
                target === 'attack'
                  ? `Поза атаки (${char.name || 'Герой'})`
                  : `Снаряд (${projectileIdea || 'Выстрел'})`,
              createdAt: now,
            },
          ],
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            target === 'attack' ? 'Добавлена поза атаки героя' : 'Добавлен снаряд героя',
            `${check.width}×${check.height} px`,
          ),
          missions: {
            ...prev.missions,
            'mission-03': {
              ...prevM3,
              lesson3: {
                ...(prevM3.lesson3 || {}),
                attackType: activeAttackType,
                attackConfigured:
                  target === 'attack' ? true : Boolean(prev.runnerGame.character.poses.attack),
              },
            },
          },
        };
      });
      soundFx.playSuccess();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось загрузить изображение',
      );
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  // Dedicated safe in-memory sandbox project for live Attack verification
  const sandboxProject = useMemo<Project>(() => {
    const baseLevel = project.runnerGame.levels[0];
    const themeId = project.runnerGame.themeId || 'forest';
    const groundRef = baseLevel?.groundRef || 'preset:tile:forest-ground';
    const enemyRef =
      baseLevel?.enemyRefs?.[0] || 'preset:enemy:forest-slime';
    const cells = [];
    for (let c = 0; c < 20; c++) {
      cells.push({
        col: c,
        row: 10,
        ref: groundRef,
        category: 'surface' as const,
        kind: 'solid' as const,
      });
    }
    cells.push({
      col: 10,
      row: 9,
      ref: enemyRef,
      category: 'object' as const,
      kind: 'enemy' as const,
      enemyConfig: {
        hp: 2,
        speed: 55,
        patrolSpan: 2,
        behavior: 'patrol' as const,
        movementType: 'ground' as const,
      },
    });
    cells.push({
      col: 14,
      row: 9,
      ref: enemyRef,
      category: 'object' as const,
      kind: 'enemy' as const,
      enemyConfig: {
        hp: 2,
        speed: 65,
        patrolSpan: 2,
        behavior: 'patrol' as const,
        movementType: 'ground' as const,
      },
    });
    const sandboxLevel: RunnerLevelConfig = {
      id: 'l3-attack-sandbox',
      name: 'Тренировка атаки',
      themeId,
      gameplayMode: 'platformer',
      backgroundRef: baseLevel?.backgroundRef || 'preset:bg:forest',
      groundRef,
      portalRef: baseLevel?.portalRef || 'preset:portal:magic',
      groundColor: baseLevel?.groundColor || '#4C7A49',
      groundAccentColor: baseLevel?.groundAccentColor || '#7BC46E',
      obstacleRefs: [],
      collectibleRefs: [],
      enemyRefs: [enemyRef],
      collectiblePoints: 5,
      speedPreset: 'normal',
      jumpPreset: 'standard',
      density: 'low',
      pattern: 'classic',
      durationSeconds: 60,
      targetScore: 10,
      tilemap: {
        cols: 20,
        rows: 12,
        tileSize: 45,
        cells,
        spawn: { col: 3, row: 9 },
        portal: { col: 18, row: 9 },
      },
    };
    return {
      ...project,
      runnerGame: {
        ...project.runnerGame,
        levels: [sandboxLevel],
      },
    };
  }, [project]);

  const hasAttackPose = Boolean(char.poses.attack);
  const testedAttack = Boolean(lesson3State?.attackTestedInSandbox);
  const enemyHit = Boolean(lesson3State?.attackEnemyHitInSandbox);

  return (
    <div className="space-y-6" data-testid="lesson3-attack-step">
      {/* 1A. Locomotion & Anatomy Rule */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            Шаг 1 · Форма тела и движение героя
          </div>
          <h3 className="font-display font-extrabold text-lg text-[#263D45]">
            Как устроен твой герой?
          </h3>
          <p className="text-xs text-[#667D82]">
            Мы подставили вариант из твоего описания («{project.gameBrief.hero || char.name}»). Если нужно, выбери точнее — это защитит позу атаки от лишних рук или превращения в человека.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {LOCOMOTION_PROFILE_OPTIONS.map((opt) => {
            const active = locomotionProfile === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const nextIdea =
                    activeAttackType === 'ranged'
                      ? opt.rangedIdeas[0] || ''
                      : opt.meleeIdeas[0] || '';
                  setAttackActionIdea(nextIdea);
                  updateAttackConfig(opt.id, activeAttackType, customLocomotionLabel);
                }}
                className={`p-3 rounded-2xl border text-left space-y-1 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#EAF8F6] border-[#20B5A7]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <div className="font-display font-extrabold text-sm text-[#263D45]">
                  {opt.title}
                </div>
                <p className="text-[11px] text-[#667D82] leading-snug">{opt.shortDesc}</p>
              </button>
            );
          })}
        </div>

        {locomotionProfile === 'custom' && (
          <input
            type="text"
            value={customLocomotionLabel}
            onChange={(e) => {
              setCustomLocomotionLabel(e.target.value);
              updateAttackConfig('custom', activeAttackType, e.target.value);
            }}
            placeholder="Опиши коротко, как двигается твой герой (например: на щупальцах или на колёсах)"
            className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
          />
        )}

        <div className="rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/35 px-4 py-3 text-xs text-[#43346D]">
          <strong>Правило анатомии для промпта:</strong> {locomotionOpt.anatomyRule}
        </div>
      </div>

      {/* 1B. Variant A (Melee) vs Variant B (Ranged) */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            Шаг 2 · Вариант атаки в игре
          </div>
          <h3 className="font-display font-extrabold text-lg text-[#263D45]">
            Выбери способ атаки
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setAttackActionIdea(locomotionOpt.meleeIdeas[0] || '');
              updateAttackConfig(locomotionProfile, 'melee');
            }}
            className={`p-4 rounded-2xl border-2 text-left flex items-start gap-3 cursor-pointer transition-colors ${
              activeAttackType === 'melee'
                ? 'bg-[#FFF4F1] border-[#E06B47]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#E06B47]/60'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-white border border-[#F28C69]/50 text-[#B54325] flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-display font-extrabold text-sm text-[#263D45]">
                Вариант А · Ближний удар
              </div>
              <p className="text-xs text-[#667D82]">
                Рывок или взмах прямо перед героем — сбивает врагов вблизи по клавише J / X.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setAttackActionIdea(locomotionOpt.rangedIdeas[0] || '');
              updateAttackConfig(locomotionProfile, 'ranged');
            }}
            className={`p-4 rounded-2xl border-2 text-left flex items-start gap-3 cursor-pointer transition-colors ${
              activeAttackType === 'ranged'
                ? 'bg-[#F5F2FC] border-[#9679DD]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#9679DD]/60'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-white border border-[#9679DD]/40 text-[#6E52B8] flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-display font-extrabold text-sm text-[#263D45]">
                Вариант Б · Дальний выстрел
              </div>
              <p className="text-xs text-[#667D82]">
                Запускает летящий снаряд вперёд по клавише J / X (и подходит для врагов на расстоянии).
              </p>
            </div>
          </button>
        </div>

        {/* Action Idea Chips */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#263D45]">
            Как выглядит движение атаки на картинке?
          </div>
          <div className="flex flex-wrap gap-2">
            {(activeAttackType === 'ranged'
              ? locomotionOpt.rangedIdeas
              : locomotionOpt.meleeIdeas
            ).map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setAttackActionIdea(idea);
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                  attackActionIdea === idea
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                {idea}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={attackActionIdea}
            onChange={(e) => setAttackActionIdea(e.target.value)}
            placeholder="Или напиши свою идею позы атаки..."
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs sm:text-sm text-[#263D45]"
          />
        </div>
      </div>

      {/* 1C. Attack Sprite Prompt, Upload & Side-by-Side Comparison */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Шаг 3 · Поза атаки (один статичный PNG)
            </div>
            <h3 className="font-display font-extrabold text-lg text-[#263D45]">
              Создай и сравни позу атаки с базовой позой
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyPrompt('attack', attackPrompt)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F2EE] border border-[#20B5A7]/50 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedKey === 'attack' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedKey === 'attack' ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
          </button>
        </div>

        <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 text-xs text-[#263D45] leading-relaxed select-all">
          {attackPrompt}
        </div>

        {/* Side-by-Side Comparison: Idle vs Attack */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-2">
            <div className="text-xs font-extrabold text-[#667D82]">
              Базовая поза (Idle) · образец внешности
            </div>
            <div className="h-44 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center p-3">
              {char.poses.idle ? (
                char.poses.idle.startsWith('blob:') ? (
                  <AssetBlobImage
                    projectId={project.projectId}
                    assetId={char.poses.idle.slice(5)}
                    alt="Idle героя"
                    className="max-h-full w-auto object-contain"
                  />
                ) : (
                  <SpriteImage
                    spriteKey={char.poses.idle.replace('preset:', '')}
                    alt="Idle героя"
                    className="max-h-full w-auto object-contain"
                  />
                )
              ) : (
                <span className="text-xs text-[#667D82]">Базовый спрайт не выбран</span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#20B5A7]/50 bg-[#F4FBF9] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#168E86]">
                Поза атаки (Attack)
              </span>
              {hasAttackPose && (
                <span className="text-[11px] font-bold text-[#168E86] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Загружена</span>
                </span>
              )}
            </div>
            <div
              className="h-44 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center p-3"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #f3f7f6 25%, transparent 25%), linear-gradient(-45deg, #f3f7f6 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f3f7f6 75%), linear-gradient(-45deg, transparent 75%, #f3f7f6 75%)',
                backgroundSize: '14px 14px',
                backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
              }}
            >
              {char.poses.attack ? (
                char.poses.attack.startsWith('blob:') ? (
                  <AssetBlobImage
                    projectId={project.projectId}
                    assetId={char.poses.attack.slice(5)}
                    alt="Поза атаки героя"
                    className="max-h-full w-auto object-contain"
                  />
                ) : (
                  <SpriteImage
                    spriteKey={char.poses.attack.replace('preset:', '')}
                    alt="Поза атаки героя"
                    className="max-h-full w-auto object-contain"
                  />
                )
              ) : (
                <div className="text-center space-y-1 px-4">
                  <Sparkles className="w-6 h-6 text-[#20B5A7] mx-auto" />
                  <div className="text-xs font-bold text-[#4C656C]">
                    Загрузи PNG позы атаки
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Upload / Bg Removal / Library Controls */}
        <input
          ref={attackFileInputRef}
          type="file"
          accept="image/png,image/webp,image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void persistAttackSpriteFile(file, 'attack');
          }}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            data-testid="lesson3-upload-attack-btn"
            onClick={() => attackFileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{char.poses.attack ? 'Заменить позу атаки PNG' : 'Загрузить позу атаки PNG'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setLibraryOpenFor('attacks');
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs sm:text-sm font-bold text-[#263D45] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-[#168E86]" />
            <span>Выбрать из библиотеки</span>
          </button>

          {lastAttackFile && (
            <button
              type="button"
              onClick={() => {
                setBgModalFile(lastAttackFile);
                setBgModalTarget('attack');
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#F3C54A] bg-[#FFFDF4] text-xs font-bold text-[#8A6108] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eraser className="w-4 h-4" />
              <span>Очистить белый фон</span>
            </button>
          )}
        </div>

        {uploadError && (
          <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}
      </div>

      {/* 1D. Optional Ranged Projectile */}
      {activeAttackType === 'ranged' && (
        <div className="rounded-3xl border border-[#9679DD]/45 bg-[#F9F7FE] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8]">
                Снаряд для выстрела (по желанию)
              </div>
              <p className="text-xs text-[#43346D]">
                Можешь загрузить свой PNG снаряда или оставить встроенный энергетический заряд.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyPrompt('projectile', projectilePrompt)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#9679DD]/40 text-xs font-bold text-[#6E52B8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'projectile' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'projectile' ? 'Скопировано' : 'Промпт снаряда'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={projectileIdea}
              onChange={(e) => setProjectileIdea(e.target.value)}
              placeholder="Например: огненная искра или ледяная звезда"
              className="flex-1 min-w-[220px] min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white text-xs sm:text-sm text-[#263D45]"
            />

            <input
              ref={projectileFileInputRef}
              type="file"
              accept="image/png,image/webp,image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void persistAttackSpriteFile(file, 'projectile');
              }}
            />

            <button
              type="button"
              onClick={() => projectileFileInputRef.current?.click()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#6E52B8] hover:bg-[#5B40A0] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{char.gameplay?.projectileSpriteRef ? 'Заменить снаряд PNG' : 'Загрузить снаряд PNG'}</span>
            </button>

            {lastProjectileFile && (
              <button
                type="button"
                onClick={() => {
                  setBgModalFile(lastProjectileFile);
                  setBgModalTarget('projectile');
                }}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-[#F3C54A] bg-white text-xs font-bold text-[#8A6108] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eraser className="w-4 h-4" />
                <span>Убрать фон</span>
              </button>
            )}
          </div>

          {char.gameplay?.projectileSpriteRef?.startsWith('blob:') && (
            <div className="flex items-center gap-3 pt-1">
              <div className="w-12 h-12 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center p-1">
                <AssetBlobImage
                  projectId={project.projectId}
                  assetId={char.gameplay.projectileSpriteRef.slice(5)}
                  alt="Снаряд героя"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <span className="text-xs font-bold text-[#168E86]">
                Свой снаряд подключён к дальнему выстрелу ✓
              </span>
            </div>
          )}
        </div>
      )}

      {/* 1E. Live Attack Sandbox Test */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Шаг 4 · Живая проверка атаки
            </div>
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              Попробуй ударить или выстрелить по цели (клавиши J / X / F или кнопка Атака)
            </h3>
          </div>
          <div className="text-xs font-bold text-[#168E86] tabular-nums">
            {enemyHit
              ? 'Цель поражена ✓'
              : testedAttack
                ? 'Атака нажата ✓ · попади по врагу для бонуса'
                : 'Запусти окно и нажми атаку'}
          </div>
        </div>

        <PlayPreviewStage
          project={sandboxProject}
          activeLevelIndex={0}
          previewTarget="level"
          allowDebugToggles={false}
          defaultShowSafeZones={false}
          onPlayProgress={(info) => {
            if (!info.attacked && !info.enemyHit) return;
            onUpdateProject((prev) => {
              const prevM3 = prev.missions['mission-03'] ?? {
                missionId: 'mission-03',
                status: 'in_progress' as const,
                steps: {},
              };
              const l3 = prevM3.lesson3 || {};
              const nextTested = Boolean(l3.attackTestedInSandbox || info.attacked);
              const nextHit = Boolean(l3.attackEnemyHitInSandbox || info.enemyHit);
              if (
                nextTested === Boolean(l3.attackTestedInSandbox) &&
                nextHit === Boolean(l3.attackEnemyHitInSandbox)
              ) {
                return prev;
              }
              return {
                ...prev,
                missions: {
                  ...prev.missions,
                  'mission-03': {
                    ...prevM3,
                    lesson3: {
                      ...l3,
                      attackConfigured: Boolean(prev.runnerGame.character.poses.attack),
                      attackType: activeAttackType,
                      attackTestedInSandbox: nextTested,
                      attackEnemyHitInSandbox: nextHit,
                    },
                  },
                },
              };
            });
          }}
        />
      </div>

      <WhiteBgRemoverModal
        isOpen={Boolean(bgModalTarget && bgModalFile)}
        sourceFile={bgModalFile}
        title="Удаление белого фона"
        onClose={() => {
          setBgModalTarget(null);
          setBgModalFile(null);
        }}
        onApply={async (cleanedFile) => {
          const target = bgModalTarget || 'attack';
          setBgModalTarget(null);
          setBgModalFile(null);
          await persistAttackSpriteFile(cleanedFile, target, true);
        }}
      />

      <UnifiedAssetLibraryModal
        isOpen={libraryOpenFor !== null}
        project={project}
        initialCategory="attacks"
        selectionMode
        selectionButtonLabel="Выбрать позу атаки"
        onClose={() => setLibraryOpenFor(null)}
        onSelectEntry={({ ref, assetRecord }) => {
          setLibraryOpenFor(null);
          const now = new Date().toISOString();
          onUpdateProject((prev) => {
            const prevM3 = prev.missions['mission-03'] ?? {
              missionId: 'mission-03',
              status: 'in_progress' as const,
              steps: {},
            };
            return {
              ...prev,
              runnerGame: {
                ...prev.runnerGame,
                character: {
                  ...prev.runnerGame.character,
                  poses: {
                    ...prev.runnerGame.character.poses,
                    attack: ref,
                  },
                  attackFrames: [ref],
                  poseWorkflow: {
                    ...(prev.runnerGame.character.poseWorkflow || {}),
                    attack: {
                      status: 'verified',
                      identityConfirmed: true,
                      updatedAt: now,
                      source: 'upload',
                    },
                  },
                },
              },
              assets: assetRecord
                ? [...prev.assets.filter((a) => a.assetId !== assetRecord.assetId), assetRecord]
                : prev.assets,
              missions: {
                ...prev.missions,
                'mission-03': {
                  ...prevM3,
                  lesson3: {
                    ...(prevM3.lesson3 || {}),
                    attackConfigured: true,
                    attackType: activeAttackType,
                  },
                },
              },
            };
          });
        }}
      />
    </div>
  );
}
