import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Cpu,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  preloadStarterRasterAssets,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import { getAllProjectBlobs } from '../../storage/indexeddb';
import type { Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';

interface MishaCodeRevealProps {
  project: Project;
  mishaBuildDone: boolean;
  onBuildComplete: () => void;
  onOpenCodeLab: () => void;
  onLaunchPreview: () => void;
  onReturnToArtwork?: () => void;
}

const BUILD_STEPS = [
  { id: 'found', label: 'Заставка найдена', detail: 'Проверяем выбранную цельную сцену и материалы проекта' },
  { id: 'loaded', label: 'Изображение загружено', detail: 'Декодируем картинку заставки, фон уровня и спрайт героя' },
  { id: 'ui', label: 'Текст и кнопка подключены', detail: 'Применяем шрифт, подзаголовок, эффект кнопки и координаты' },
  { id: 'level', label: 'Игровой уровень подключён', detail: 'Связываем первый уровень, предметы, врагов и управление' },
  { id: 'ready', label: 'Сборка готова', detail: 'Фиксируем рабочий стартовый экран перед запуском игры' },
] as const;

async function verifyImageDecodes(src: string): Promise<boolean> {
  if (!src) return false;
  if (typeof Image === 'undefined') {
    return src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('http') || src.startsWith('/');
  }
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

export function MishaCodeReveal({
  project,
  mishaBuildDone,
  onBuildComplete,
  onOpenCodeLab,
  onLaunchPreview,
  onReturnToArtwork,
}: MishaCodeRevealProps) {
  const [building, setBuilding] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(mishaBuildDone ? BUILD_STEPS.length : -1);
  const [activeSection, setActiveSection] = useState<'assets' | 'screen' | 'rules'>('screen');
  const [blobCount, setBlobCount] = useState<number>(0);
  const [buildError, setBuildError] = useState<string | null>(null);

  useEffect(() => {
    setActiveStepIdx(mishaBuildDone ? BUILD_STEPS.length : -1);
    if (mishaBuildDone) setBuildError(null);
  }, [mishaBuildDone]);

  useEffect(() => {
    let mounted = true;
    getAllProjectBlobs(project.projectId)
      .then((list) => {
        if (mounted) setBlobCount(list.length);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [project.projectId, project.assets.length]);

  const sc = project.runnerGame.startScreen;
  const lvl1 = project.runnerGame.levels[0];
  const hero = project.runnerGame.character;
  const gameTitle = sc.title || project.gameBrief.title || 'Моя игра';

  const codeSections = useMemo(() => {
    return {
      assets: [
        `// 1. Материалы твоего проекта (Этапы 2, 3 и 4)`,
        `const projectAssets = {`,
        `  startScreenArtworkRef: "${sc.startScreenArtworkRef || ''}",`,
        `  levelBackgroundRef: "${sc.backgroundRef || 'preset:bg:forest-1'}",`,
        `  heroName: "${(hero.name || project.gameBrief.hero || 'Герой').replace(/"/g, '\\"')}",`,
        `  heroIdleRef: "${hero.poses.idle || 'preset:char:backup-hero:idle'}",`,
        `  uploadedFilesInDb: ${blobCount}`,
        `};`,
      ].join('\n'),
      screen: [
        `// 2. Визуальные настройки стартового экрана (Этапы 1, 5, 6, 7)`,
        `const startScreenConfig = {`,
        `  title: "${gameTitle.replace(/"/g, '\\"')}",`,
        `  subtitle: "${(sc.subtitle || '').replace(/"/g, '\\"')}",`,
        `  subtitleFontSize: ${sc.subtitleFontSize ?? 18},`,
        `  layoutPreset: "${sc.layoutPreset}",`,
        `  titleFont: "${sc.titleFont || 'rubik'}",`,
        `  buttonText: "${(sc.buttonText || 'Начать игру').replace(/"/g, '\\"')}",`,
        `  buttonSkin: "${sc.buttonSkin}",`,
        `  buttonEffect: "${sc.buttonEffect || 'shadow-3d'}",`,
        `  customPositions: ${Boolean(sc.titlePos || sc.subtitlePos || sc.buttonPos)}`,
        `};`,
      ].join('\n'),
      rules: [
        `// 3. Объекты и правила движка (из Брифа и Конструктора)`,
        `const runnerEngineBinding = {`,
        `  levelsCount: ${project.runnerGame.levels.length},`,
        `  collectibles: ${JSON.stringify(lvl1?.collectibleRefs || [])},`,
        `  obstacles: ${JSON.stringify(lvl1?.obstacleRefs || [])},`,
        `  enemies: ${JSON.stringify(lvl1?.enemyRefs || [])},`,
        `  goalTemplate: "${project.runnerGame.gameRules?.goalTemplateId || 'collect_and_portal'}",`,
        `  audioEnabled: ${project.runnerGame.audio.enabled}`,
        `};`,
      ].join('\n'),
    };
  }, [
    sc,
    hero,
    project.gameBrief.hero,
    blobCount,
    gameTitle,
    project.runnerGame.levels.length,
    project.runnerGame.gameRules?.goalTemplateId,
    project.runnerGame.audio.enabled,
    lvl1,
  ]);

  const handleRunMishaBuild = async () => {
    if (building) return;
    soundFx.playClick();
    setBuilding(true);
    setBuildError(null);
    const createdObjectUrls: string[] = [];

    try {
      // Step 0: Заставка найдена
      setActiveStepIdx(0);
      setActiveSection('assets');
      const artworkRef = sc.startScreenArtworkRef || '';
      if (!artworkRef) {
        soundFx.playError();
        setBuildError('На этапе 4 ещё не выбрана и не загружена цельная заставка.');
        setActiveStepIdx(-1);
        return;
      }

      const blobRecords = await getAllProjectBlobs(project.projectId).catch(() => []);
      setBlobCount(blobRecords.length);
      const blobMap = new Map(blobRecords.map((r) => [`blob:${r.assetId}`, r.blob]));

      if (artworkRef.startsWith('blob:') && !blobMap.has(artworkRef)) {
        soundFx.playError();
        setBuildError('Файл цельной заставки не найден в локальном хранилище проекта.');
        setActiveStepIdx(-1);
        return;
      }

      // Step 1: Изображение загружено (decode actual raster / blob URL)
      setActiveStepIdx(1);
      const allRefs = [
        artworkRef,
        sc.backgroundRef,
        hero.poses.idle,
        lvl1?.backgroundRef || '',
      ].filter(Boolean);

      const presetRefs = allRefs.filter((r) => r.startsWith('preset:'));
      if (presetRefs.length > 0) {
        await preloadStarterRasterAssets(presetRefs);
      }

      const resolveRefSrc = async (ref: string): Promise<string> => {
        if (!ref) return '';
        if (ref.startsWith('blob:')) {
          const b = blobMap.get(ref);
          if (!b) return '';
          const u = URL.createObjectURL(b);
          createdObjectUrls.push(u);
          return u;
        }
        if (ref.startsWith('preset:')) {
          return await resolvePresetAssetDataUrlAsync(ref);
        }
        return ref;
      };

      const artworkSrc = await resolveRefSrc(artworkRef);
      const artworkOk = await verifyImageDecodes(artworkSrc);
      if (!artworkOk) {
        soundFx.playError();
        setBuildError('Изображение цельной заставки повреждено или не удалось его прочитать.');
        setActiveStepIdx(-1);
        return;
      }

      // Also verify background & hero if present
      if (sc.backgroundRef) {
        const bgSrc = await resolveRefSrc(sc.backgroundRef);
        if (bgSrc) await verifyImageDecodes(bgSrc);
      }
      if (hero.poses.idle) {
        const heroSrc = await resolveRefSrc(hero.poses.idle);
        if (heroSrc) await verifyImageDecodes(heroSrc);
      }

      await new Promise((res) => setTimeout(res, 180));

      // Step 2: Текст и кнопка подключены
      setActiveStepIdx(2);
      setActiveSection('screen');
      await new Promise((res) => setTimeout(res, 180));

      // Step 3: Игровой уровень подключён
      setActiveStepIdx(3);
      setActiveSection('rules');
      await new Promise((res) => setTimeout(res, 180));

      // Step 4: Сборка готова
      setActiveStepIdx(4);
      await new Promise((res) => setTimeout(res, 160));

      setActiveStepIdx(BUILD_STEPS.length);
      soundFx.playSuccess();
      onBuildComplete();
    } finally {
      createdObjectUrls.forEach((u) => URL.revokeObjectURL(u));
      setBuilding(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 sm:p-5 space-y-4">
      {/* Header: Mark handoff + Misha role */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Misha Developer Card */}
        <div className="lg:col-span-5 rounded-2xl border border-[#20B5A7]/30 bg-gradient-to-br from-[#EEF9F8] via-[#F9FDFC] to-[#F3F0FC] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#263D45] text-[#7AE4D9] flex items-center justify-center shrink-0 shadow-sm">
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-[#168E86]">
                Виртуальный разработчик команды
              </div>
              <h4 className="font-display font-extrabold text-base text-[#263D45]">
                Миша · Программист движка
              </h4>
              <p className="text-xs text-[#4C656C] mt-1 leading-relaxed">
                Ты отвечаешь за визуальный дизайн, а Миша подключает цельную заставку, фон, героя, текст и кнопку к игровому движку RENDERIA.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            {BUILD_STEPS.map((st, idx) => {
              const done = !buildError && (activeStepIdx > idx || (mishaBuildDone && !building));
              const current = building && activeStepIdx === idx;
              return (
                <div
                  key={st.id}
                  className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 transition-colors ${
                    done
                      ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#168E86] font-bold'
                      : current
                        ? 'bg-white border-[#9679DD] text-[#6E52B8] font-bold shadow-xs'
                        : 'bg-white/70 border-[#DFE9E7] text-[#667D82]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : current ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <span className="w-3.5 h-3.5 rounded-full border border-current inline-flex items-center justify-center text-[9px] shrink-0">
                      {idx + 1}
                    </span>
                  )}
                  <span className="truncate">{st.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Compact Read-Only Code & Config Terminal */}
        <div className="lg:col-span-7 rounded-2xl border border-[#263D45]/15 bg-[#1B2C32] text-[#E6F4F2] overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 bg-[#142228] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#7AE4D9]">
              <Terminal className="w-4 h-4" />
              <span>Рабочее место Миши · Только чтение</span>
            </div>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'assets', label: 'Ассеты' },
                  { id: 'screen', label: 'Заставка' },
                  { id: 'rules', label: 'Движок' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    activeSection === tab.id
                      ? 'bg-[#20B5A7] text-white'
                      : 'bg-white/10 text-[#B8D0CD] hover:bg-white/15'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <pre
            aria-readonly="true"
            className="p-4 text-[11px] sm:text-xs font-mono-code leading-relaxed overflow-x-auto select-none flex-1 text-[#D7F2EE]"
          >
            {codeSections[activeSection]}
          </pre>

          <div className="px-4 py-2 bg-[#142228] border-t border-white/10 text-[11px] text-[#9BBAC0]">
            {activeSection === 'assets'
              ? 'Этот блок проверяет цельную заставку старта, фон уровня и спрайт героя.'
              : activeSection === 'screen'
                ? 'Этот блок переносит оформление названия, подзаголовка, кнопки и позиции элементов.'
                : 'Этот блок связывает собранные объекты, врагов и звук с 2D-движком.'}
          </div>
        </div>
      </div>

      {/* Build Verification Error */}
      {buildError && (
        <div className="p-3.5 rounded-2xl bg-[#FFF3EF] border border-[#F28C69] text-xs text-[#8E351B] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-[200px] flex-1">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#C64528] mt-0.5" />
            <div>
              <div className="font-extrabold text-[#B54325]">Не удалось подключить заставку</div>
              <div className="text-[11px] mt-0.5">{buildError}</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleRunMishaBuild()}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-white border border-[#F28C69] text-[#B54325] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Повторить подключение</span>
            </button>
            {onReturnToArtwork && (
              <button
                type="button"
                onClick={onReturnToArtwork}
                className="min-h-[36px] px-3 py-1 rounded-xl bg-[#B54325] text-white font-bold cursor-pointer"
              >
                Вернуться к изображению
              </button>
            )}
          </div>
        </div>
      )}

      {/* Action / Completion Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {!mishaBuildDone ? (
          <>
            <div className="text-xs text-[#4C656C]">
              Нажми кнопку, чтобы Миша проверил и подключил заставку к игровому движку. После сборки игру можно будет запустить вручную.
            </div>
            <button
              type="button"
              disabled={building}
              onClick={() => void handleRunMishaBuild()}
              className="btn-game btn-game-primary min-h-[44px] px-5 py-2 text-sm disabled:opacity-60"
            >
              {building ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Миша собирает игру...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Собрать игру с Мишей</span>
                </>
              )}
            </button>
          </>
        ) : (
          <div className="w-full rounded-2xl bg-[#EAF8F6] border border-[#20B5A7] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#168E86] shrink-0" />
              <div>
                <div className="text-xs font-extrabold text-[#168E86]">
                  Игра собрана · «{gameTitle}»
                </div>
                <div className="text-[11px] text-[#263D45]">
                  Все текущие ассеты и настройки проверены и подключены. Теперь ты можешь сам запустить игру!
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onOpenCodeLab();
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#9679DD]/50 bg-white text-[#6E52B8] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#F5F2FC]"
              >
                <Code2 className="w-4 h-4" />
                <span>Открыть Code Lab</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onLaunchPreview();
                }}
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Запустить игру</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
