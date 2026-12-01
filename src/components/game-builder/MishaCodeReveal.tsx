import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Code2, Cpu, Loader2, Play, Sparkles, Terminal } from 'lucide-react';
import { preloadStarterRasterAssets } from '../../assets/starterLibrary';
import { getAllProjectBlobs } from '../../storage/indexeddb';
import type { Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';

interface MishaCodeRevealProps {
  project: Project;
  mishaBuildDone: boolean;
  onBuildComplete: () => void;
  onOpenCodeLab: () => void;
  onLaunchPreview: () => void;
}

const BUILD_STEPS = [
  { id: 'assets', label: 'Загружаем ассеты', detail: 'Проверяем и подготавливаем файлы фона и героя проекта' },
  { id: 'settings', label: 'Применяем настройки', detail: 'Подключаем выбранный шрифт, цвет, эффект и кнопку старта' },
  { id: 'scene', label: 'Собираем сцену', detail: 'Расставляем зоны композиции 16:9, героя и объекты уровня' },
  { id: 'controls', label: 'Подключаем управление', detail: 'Настраиваем прыжок, паузу и игровые правила раннера' },
  { id: 'ready', label: 'Готовим игру', detail: 'Собираем финальный запуск стартового меню' },
] as const;

export function MishaCodeReveal({
  project,
  mishaBuildDone,
  onBuildComplete,
  onOpenCodeLab,
  onLaunchPreview,
}: MishaCodeRevealProps) {
  const [building, setBuilding] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(mishaBuildDone ? BUILD_STEPS.length : -1);
  const [activeSection, setActiveSection] = useState<'assets' | 'screen' | 'rules'>('screen');
  const [blobCount, setBlobCount] = useState<number>(0);

  useEffect(() => {
    setActiveStepIdx(mishaBuildDone ? BUILD_STEPS.length : -1);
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
        `// 1. Материалы твоего проекта (из Мудборда и Stage 2–3)`,
        `const projectAssets = {`,
        `  backgroundRef: "${sc.backgroundRef || 'preset:bg:forest-1'}",`,
        `  heroName: "${(hero.name || project.gameBrief.hero || 'Герой').replace(/"/g, '\\"')}",`,
        `  heroIdleRef: "${hero.poses.idle || 'preset:char:backup-hero:idle'}",`,
        `  uploadedFilesInDb: ${blobCount}`,
        `};`,
      ].join('\n'),
      screen: [
        `// 2. Визуальные настройки стартового экрана (Stage 1, 4, 5)`,
        `const startScreenConfig = {`,
        `  title: "${gameTitle.replace(/"/g, '\\"')}",`,
        `  layoutPreset: "${sc.layoutPreset}",`,
        `  titleFont: "${sc.titleFont || 'rubik'}",`,
        `  titleEffect: "${sc.titleEffect || 'shadow-3d'}",`,
        `  titleColor: "${sc.titleColor || '#FFFFFF'}",`,
        `  buttonText: "${(sc.buttonText || 'Начать игру').replace(/"/g, '\\"')}",`,
        `  buttonSkin: "${sc.buttonSkin}",`,
        `  buttonColor: "${sc.buttonColor || '#F3C54A'}"`,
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
  }, [sc, hero, project.gameBrief.hero, blobCount, gameTitle, project.runnerGame.levels.length, project.runnerGame.gameRules?.goalTemplateId, project.runnerGame.audio.enabled, lvl1]);

  const handleRunMishaBuild = async () => {
    if (building) return;
    soundFx.playClick();
    setBuilding(true);

    try {
      setActiveStepIdx(0);
      setActiveSection('assets');
      const presetRefs = [sc.backgroundRef, hero.poses.idle].filter((r) => r && r.startsWith('preset:'));
      await Promise.all([
        preloadStarterRasterAssets(presetRefs),
        getAllProjectBlobs(project.projectId).then((r) => setBlobCount(r.length)).catch(() => {}),
        new Promise((res) => setTimeout(res, 260)),
      ]);

      setActiveStepIdx(1);
      setActiveSection('screen');
      await new Promise((res) => setTimeout(res, 260));

      setActiveStepIdx(2);
      setActiveSection('rules');
      await new Promise((res) => setTimeout(res, 260));

      setActiveStepIdx(3);
      await new Promise((res) => setTimeout(res, 240));

      setActiveStepIdx(4);
      await new Promise((res) => setTimeout(res, 220));

      setActiveStepIdx(BUILD_STEPS.length);
      soundFx.playSuccess();
      onBuildComplete();
    } finally {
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
                Ты отвечаешь за визуальный дизайн, а Миша подключает твой фон, героя, заголовок и кнопку к игровому движку RENDERIA.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            {BUILD_STEPS.map((st, idx) => {
              const done = activeStepIdx > idx || (mishaBuildDone && !building);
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
              ? 'Этот блок подключает твой загруженный фон и спрайт героя с прозрачностью.'
              : activeSection === 'screen'
                ? 'Этот блок переносит твою композицию, шрифт заголовка и стиль кнопки в меню.'
                : 'Этот блок связывает собранные объекты, врагов и звук с 2D-движком.'}
          </div>
        </div>
      </div>

      {/* Action / Completion Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {!mishaBuildDone ? (
          <>
            <div className="text-xs text-[#4C656C]">
              Нажми кнопку, чтобы Миша подключил твой дизайн к игровому коду. После сборки игру можно будет запустить вручную.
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
                  Все текущие ассеты и настройки подключены. Теперь ты можешь сам запустить игру!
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
