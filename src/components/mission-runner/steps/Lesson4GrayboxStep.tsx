import { useState } from 'react';
import {
  Box,
  CheckCircle2,
  CheckSquare,
  Heart,
  Layers,
  Maximize2,
  Palette,
  Play,
  Sparkles,
  Square,
  VolumeX,
} from 'lucide-react';
import {
  LESSON4_GRAYBOX_FAVORITE_PARTS,
  LESSON4_GRAYBOX_OBSERVATIONS,
  LESSON4_GRAYBOX_ROLE_LEGEND,
  LESSON4_GRAYBOX_TAKEAWAYS,
  getLesson4State,
  withLesson4State,
} from '../../../data/lesson4Config';
import type { Project, RunnerTouchMoveSide } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { DevicePlaytestFrame } from '../../game-builder/DevicePlaytestFrame';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';

interface Lesson4GrayboxStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function Lesson4GrayboxStep({
  project,
  onUpdateProject,
}: Lesson4GrayboxStepProps) {
  const l4 = getLesson4State(project);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [prototypeMode, setPrototypeMode] = useState(true);

  const observations = l4.grayboxObservations ?? [];
  const mainTakeaway = l4.grayboxMainTakeaway ?? '';
  const favoriteParts = l4.grayboxFavoriteParts ?? [];
  const reflectionText = l4.grayboxReflectionText ?? '';

  const experimentStarted = Boolean(
    l4.grayboxTested ||
      l4.fullCompareTested ||
      observations.length > 0 ||
      mainTakeaway ||
      favoriteParts.length > 0 ||
      reflectionText.trim().length > 0,
  );
  const takeawayUnlocked = Boolean(observations.length > 0 || mainTakeaway);
  const favoriteUnlocked = Boolean(
    mainTakeaway || favoriteParts.length > 0 || reflectionText.trim().length > 0,
  );

  const openPreview = (startAsPrototype: boolean) => {
    soundFx.playClick();
    setPrototypeMode(startAsPrototype);
    setPreviewOpen(true);
    onUpdateProject((prev) =>
      withLesson4State(prev, startAsPrototype ? { grayboxTested: true } : { fullCompareTested: true }),
    );
  };

  const handleTogglePrototype = (next: boolean) => {
    soundFx.playClick();
    setPrototypeMode(next);
    onUpdateProject((prev) =>
      withLesson4State(prev, next ? { grayboxTested: true } : { fullCompareTested: true }),
    );
  };

  const handleChangeTouchMoveSide = (side: RunnerTouchMoveSide) => {
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        display: {
          ...(prev.runnerGame.display ?? {}),
          touchMoveSide: side,
        },
      },
    }));
  };

  const toggleObservation = (id: string) => {
    soundFx.playClick();
    onUpdateProject((prev) =>
      withLesson4State(prev, (prevL4) => {
        const list = prevL4.grayboxObservations ?? [];
        const exists = list.includes(id);
        return {
          grayboxObservations: exists ? list.filter((x) => x !== id) : [...list, id],
        };
      }),
    );
  };

  const chooseTakeaway = (id: string) => {
    soundFx.playSuccess();
    onUpdateProject((prev) => withLesson4State(prev, { grayboxMainTakeaway: id }));
  };

  const toggleFavoritePart = (id: string) => {
    soundFx.playClick();
    onUpdateProject((prev) =>
      withLesson4State(prev, (prevL4) => {
        const list = prevL4.grayboxFavoriteParts ?? [];
        const exists = list.includes(id);
        return {
          grayboxFavoriteParts: exists ? list.filter((x) => x !== id) : [...list, id],
        };
      }),
    );
  };

  return (
    <div className="space-y-5" data-testid="lesson4-graybox-step">
      {/* Hero Experiment Card */}
      <section className="rounded-3xl bg-gradient-to-br from-[#F1F5F9] via-white to-[#EAF8F6] border border-[#CBD5E1] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-5">
          <div className="w-24 h-24 rounded-3xl bg-white border-2 border-[#20B5A7]/30 shadow-sm overflow-hidden shrink-0">
            <SpriteImage
              spriteKey={getMarkSpriteKey('thinking')}
              alt="Марк предлагает эксперимент без дизайна"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="space-y-2 flex-1 min-w-0">
            <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-200/80 text-slate-700 text-[11px] font-extrabold">
              <VolumeX className="w-3.5 h-3.5" />
              <span>Эксперимент геймдизайнера · без спрайтов, звука и эффектов</span>
            </div>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#263D45] leading-snug">
              А что, если убрать весь твой дизайн?
            </h2>
            <p className="text-xs sm:text-sm text-[#355059] leading-relaxed">
              Настоящие студии сначала проверяют игру на простых цветных блоках. Мы на время спрятали твои картинки, фон, музыку и эффекты — остались только правила и настоящие уровни. Сыграй так, а потом переключи на полную версию и сравни!
            </p>
          </div>
        </div>

        {/* Live Mode Switcher + Inline Playable Stage */}
        <div
          data-testid="lesson4-inline-compare-panel"
          className="rounded-2xl bg-white border border-[#CFE2DF] p-3 sm:p-4 space-y-3 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              role="group"
              aria-label="Переключатель режима сравнения"
              className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#EEF3F2] p-1 border border-[#D4E2DF]"
            >
              <button
                type="button"
                data-testid="lesson4-launch-graybox-btn"
                onClick={() => handleTogglePrototype(true)}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-all ${
                  prototypeMode
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-[#355059] hover:bg-white'
                }`}
              >
                <Box className="w-4 h-4" />
                <span>Заглушки (без дизайна)</span>
                {l4.grayboxTested && <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />}
              </button>

              <button
                type="button"
                data-testid="lesson4-launch-full-compare-btn"
                onClick={() => handleTogglePrototype(false)}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-all ${
                  !prototypeMode
                    ? 'bg-[#20B5A7] text-white shadow-sm'
                    : 'text-[#355059] hover:bg-white'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Мой дизайн и звук</span>
                {l4.fullCompareTested && <CheckCircle2 className="w-4 h-4 text-white" />}
              </button>
            </div>

            <button
              type="button"
              data-testid="lesson4-graybox-fullscreen-btn"
              onClick={() => openPreview(prototypeMode)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] text-[#263D45] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Во весь экран</span>
            </button>
          </div>

          <p className="text-xs text-[#4C656C] leading-snug">
            {prototypeMode
              ? 'Сейчас включены обычные заглушки без спрайтов, интерфейса и звука. Побегай немного и нажми «Мой дизайн и звук», чтобы увидеть разницу прямо на этом же месте!'
              : 'Сейчас включён твой настоящий дизайн, интерфейс, эффекты и звук! Можешь снова переключить на «Заглушки (без дизайна)» и сравнить.'}
          </p>

          {!previewOpen && (
            <PlayPreviewStage
              project={project}
              activeLevelIndex={0}
              previewTarget="level"
              autoStartLevel={true}
              allowDebugToggles={false}
              defaultShowSafeZones={false}
              prototypeMode={prototypeMode}
              hideToolbarControls={true}
              suppressPortraitOverlay={true}
              standaloneFullscreen={false}
              onPlayTested={() => {
                onUpdateProject((prev) =>
                  withLesson4State(
                    prev,
                    prototypeMode ? { grayboxTested: true } : { fullCompareTested: true },
                  ),
                );
              }}
            />
          )}
        </div>

        {/* Color-Coded Block Legend */}
        <div className="pt-4 border-t border-slate-200/80 space-y-2.5">
          <div className="text-xs font-extrabold text-[#263D45]">
            Что означают цветные блоки в режиме без дизайна:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {LESSON4_GRAYBOX_ROLE_LEGEND.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2.5 rounded-xl bg-white border border-[#DFE9E7] px-3 py-2"
              >
                <span
                  aria-hidden="true"
                  className="w-5 h-5 rounded-md shrink-0 border-2"
                  style={{ backgroundColor: item.color, borderColor: item.border }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#263D45] leading-tight">
                    {item.label}
                  </div>
                  <div className="text-[10px] text-[#667D82] leading-tight truncate">
                    {item.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Methodological Comparison: Mechanics vs Design */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-graybox-stage-compare"
        unlocked={experimentStarted}
        completed={Boolean(l4.fullCompareTested)}
        lockHint="Сначала попробуй игру выше в режиме «Заглушки (без дизайна)» — тогда откроется сравнение!"
      >
      <section
        data-testid="lesson4-graybox-methodology"
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
        <div className="rounded-3xl bg-slate-50 border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-extrabold text-base text-slate-800">
                Что осталось без дизайна
              </h3>
              <div className="text-[11px] font-semibold text-slate-500">
                Скелет игры (механика и правила)
              </div>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-disc list-inside">
            <li>Управление, прыжки, гравитация и движение платформ</li>
            <li>Столкновения с врагами, шипами и монетками</li>
            <li>Жизни, счёт, чекпоинты и переход к финишному порталу</li>
            <li>Главная цель уровня — в игру уже можно играть и побеждать!</li>
          </ul>
        </div>

        <div className="rounded-3xl bg-[#EAF8F6] border border-[#20B5A7]/40 p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#20B5A7] text-white flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-extrabold text-base text-[#116E67]">
                Что создал(а) ТЫ за эти уроки
              </h3>
              <div className="text-[11px] font-semibold text-[#168E86]">
                Душа игры (дизайн, звук и отклик)
              </div>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs text-[#263D45] leading-relaxed list-disc list-inside">
            <li>Собственный герой, его характер, позы и живые анимации</li>
            <li>Игровой мир, панорама, платформы, декор и стартовая заставка</li>
            <li>Музыка настроения, голосовая история и понятные звуки удара/урона</li>
            <li>Частицы, вспышки и понятные образы — сразу ясно, кто друг, а кто враг</li>
          </ul>
        </div>
      </section>
      </Lesson3SequentialStage>

      {/* Observations & Methodological Reflection Question */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-graybox-stage-reflection"
        unlocked={experimentStarted}
        completed={favoriteUnlocked}
        lockHint="Сначала нажми на сцену и сравни режимы выше — тогда откроются вопросы эксперимента!"
      >
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-2.5">
          <Sparkles className="w-5 h-5 text-[#20B5A7] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              Подведём итог эксперимента: на что влияет дизайн?
            </h3>
            <p className="text-xs text-[#5B737B] mt-0.5">
              Отметь, что ты заметил(а), и выбери главный вывод — он сохранится в твой отчёт ученика.
            </p>
          </div>
        </div>

        {/* Checklist */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-[#263D45]">
            1. Что изменилось, когда мы убрали дизайн и звук?
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {LESSON4_GRAYBOX_OBSERVATIONS.map((item) => {
              const checked = observations.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`lesson4-graybox-obs-${item.id}`}
                  onClick={() => toggleObservation(item.id)}
                  className={`min-h-[46px] px-3.5 py-2 rounded-2xl border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-[#20B5A7] shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-[#9AAEB2] shrink-0" />
                  )}
                  <span className="text-xs font-semibold leading-snug">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Takeaway Choice */}
        <Lesson3SequentialStage
          subtleLocked
          testId="lesson4-graybox-stage-takeaway"
          unlocked={takeawayUnlocked}
          completed={Boolean(mainTakeaway)}
          lockHint="Отметь хотя бы 1 наблюдение в пункте 1 — тогда откроется главный вывод!"
        >
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-[#263D45]">
            2. На что, по-твоему, сильнее всего повлиял твой дизайн?
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {LESSON4_GRAYBOX_TAKEAWAYS.map((choice) => {
              const selected = mainTakeaway === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  data-testid={`lesson4-graybox-takeaway-${choice.id}`}
                  onClick={() => chooseTakeaway(choice.id)}
                  className={`text-left rounded-2xl border p-3.5 space-y-1 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#FFFDF4] border-[#F3C54A] shadow-sm'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#263D45]">{choice.title}</span>
                    {selected && <CheckCircle2 className="w-4 h-4 text-[#D99B16] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-snug">{choice.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
        </Lesson3SequentialStage>

        {/* Positive Reflection: What do you like most in your design? */}
        <Lesson3SequentialStage
          subtleLocked
          testId="lesson4-graybox-stage-favorite"
          unlocked={favoriteUnlocked}
          lockHint="Выбери главный вывод в пункте 2 — тогда откроется финальный вопрос!"
        >
        <div className="rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/60 p-4 space-y-3">
          <div className="space-y-1">
            <label
              htmlFor="lesson4-graybox-reflection"
              className="text-xs sm:text-sm font-extrabold text-[#263D45] flex items-center gap-2"
            >
              <Heart className="w-4 h-4 text-[#E06D4A] fill-[#E06D4A]/20 shrink-0" />
              <span>3. Что тебе больше всего нравится в дизайне твоей игры и почему?</span>
            </label>
            <p className="text-[11px] text-[#6E5109]">
              Выбери то, чем ты больше всего гордишься, и расскажи своими словами, почему тебе это нравится.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {LESSON4_GRAYBOX_FAVORITE_PARTS.map((part) => {
              const selected = favoriteParts.includes(part.id);
              return (
                <button
                  key={part.id}
                  type="button"
                  data-testid={`lesson4-graybox-fav-${part.id}`}
                  onClick={() => toggleFavoritePart(part.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#20B5A7] border-[#168E86] text-white shadow-sm'
                      : 'bg-white border-[#E5D7B2] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  {selected ? '✓ ' : ''}
                  {part.label}
                </button>
              );
            })}
          </div>

          <textarea
            id="lesson4-graybox-reflection"
            data-testid="lesson4-graybox-reflection-input"
            rows={2}
            value={reflectionText}
            onChange={(e) => {
              const val = e.target.value;
              onUpdateProject((prev) => withLesson4State(prev, { grayboxReflectionText: val }));
            }}
            placeholder="Например: больше всего мне нравится мой герой и яркий фон — с ними игра сразу выглядит как настоящее приключение!"
            className="w-full rounded-xl border border-[#E5D7B2] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#263D45] focus:outline-none focus:border-[#20B5A7]"
          />
        </div>
        </Lesson3SequentialStage>
      </section>
      </Lesson3SequentialStage>

      {previewOpen && (
        <DevicePlaytestFrame
          project={project}
          activeLevelIndex={0}
          previewTarget="level"
          autoStartLevel={true}
          initialDevice="desktop"
          prototypeMode={prototypeMode}
          onTogglePrototypeMode={handleTogglePrototype}
          onChangeTouchMoveSide={handleChangeTouchMoveSide}
          title={
            prototypeMode
              ? 'Эксперимент: игра без дизайна (цветные блоки)'
              : 'Сравнение: твоя игра с дизайном и звуком'
          }
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}
