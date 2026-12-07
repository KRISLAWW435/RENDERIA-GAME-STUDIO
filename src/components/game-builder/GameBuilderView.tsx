import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  FileCode2,
  Gamepad2,
  Image as ImageIcon,
  Layers,
  Layout,
  LayoutGrid,
  Mountain,
  Music,
  Palette,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Type,
  User,
} from 'lucide-react';
import { BACKGROUND_PRESETS } from '../../assets/starterLibrary';
import {
  appendBuildEvent,
  unlockAchievementOnce,
} from '../../storage/projectFactory';
import type {
  BuilderSection,
  ButtonSkin,
  LayoutPresetId,
  Project,
  RunnerGameConfig,
  RunnerLevelConfig,
  SaveStatus,
  TitleFontId,
  TitleStyle,
} from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { GENERATED_IMAGES } from '../../utils/spriteAssets';
import { AssetBlobImage, SpriteImage } from '../common/SpriteImage';
import { MoodboardModal, MoodboardSidebar } from '../studio/MoodboardPanel';
import { CodeLabModal } from './CodeLabModal';
import { HtmlExportModal } from './HtmlExportModal';
import { PlayPreviewStage } from './PlayPreviewStage';
import { PosterBuilderModal } from './PosterBuilderModal';
import { SoundLabPanel } from './SoundLabPanel';
import { SpriteSheetCutterModal } from './SpriteSheetCutterModal';
import { CharacterPoseEditorPanel } from './panels/CharacterPoseEditorPanel';
import { GameUiStudioPanel } from './panels/GameUiStudioPanel';
import { LevelWorkspacePanel } from './panels/LevelWorkspacePanel';

interface GameBuilderViewProps {
  project: Project;
  saveStatus: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  initialSection?: BuilderSection;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onExportZip: () => void;
  onReturnToLesson?: () => void;
}

type GuidedStepId = 'layout' | 'title' | 'button' | 'hero' | 'world' | 'items' | 'obstacles';

const GUIDED_STEPS: Array<{
  id: GuidedStepId;
  label: string;
  target: 'menu' | 'level';
  tip: string;
}> = [
  {
    id: 'layout',
    label: '1. Экран',
    target: 'menu',
    tip: 'Выбери, где на стартовом экране стоит главный герой.',
  },
  {
    id: 'title',
    label: '2. Заголовок',
    target: 'menu',
    tip: 'Настрой название, цвет и стиль текста, чтобы его легко было прочитать.',
  },
  {
    id: 'button',
    label: '3. Кнопка',
    target: 'menu',
    tip: 'Сделай кнопку старта заметной: подбери форму, цвет и надпись.',
  },
  {
    id: 'hero',
    label: '4. Герой',
    target: 'menu',
    tip: 'Выбери своего героя и посмотри его 5 поз движения.',
  },
  {
    id: 'world',
    label: '5. Мир',
    target: 'level',
    tip: 'Выбери мир и фон для уровня. Можно загрузить и свою картинку!',
  },
  {
    id: 'items',
    label: '6. Предметы',
    target: 'level',
    tip: 'Выбери, что герой собирает на уровне и сколько очков это даёт.',
  },
  {
    id: 'obstacles',
    label: '7. Преграды',
    target: 'level',
    tip: 'Выбери препятствия на пути героя и проверь игру кнопкой Play.',
  },
];

const TITLE_COLORS = ['#FFFFFF', '#F3C54A', '#7AE4D9', '#263D45', '#C4B0F7'];
const BUTTON_COLORS = ['#F3C54A', '#20B5A7', '#9679DD', '#F28C69', '#263D45'];

function mapSectionToGuidedStep(sec: BuilderSection): GuidedStepId {
  switch (sec) {
    case 'character':
      return 'hero';
    case 'backgrounds':
      return 'world';
    case 'collectibles':
      return 'items';
    case 'obstacles':
      return 'obstacles';
    default:
      return 'layout';
  }
}

const SECTION_ITEMS: Array<{
  id: BuilderSection;
  label: string;
  icon: typeof Layout;
}> = [
  { id: 'start-screen', label: 'Стартовый экран', icon: Layout },
  { id: 'character', label: 'Персонаж и позы', icon: User },
  { id: 'backgrounds', label: 'Фон и тема', icon: Mountain },
  { id: 'collectibles', label: 'Предметы', icon: Sparkles },
  { id: 'obstacles', label: 'Препятствия', icon: ShieldAlert },
  { id: 'levels', label: 'Сложность', icon: Layers },
  { id: 'ui-theme', label: 'Интерфейс игры', icon: Palette },
  { id: 'sound-lab', label: 'Звук (Sound Lab)', icon: Music },
  { id: 'poster', label: 'Афиша', icon: ImageIcon },
];

export function GameBuilderView({
  project,
  saveStatus,
  onSaveProjectNow,
  initialSection = 'start-screen',
  onUpdateProject,
  onExportZip,
  onReturnToLesson,
}: GameBuilderViewProps) {
  const resolveBuilderMode = (sec: BuilderSection): 'studio' | 'guided' | 'ui-theme' | 'advanced' => {
    if (sec === 'ui-theme') return 'ui-theme';
    if (sec === 'sound-lab' || sec === 'poster') return 'advanced';
    if (
      sec === 'character' ||
      sec === 'backgrounds' ||
      sec === 'collectibles' ||
      sec === 'obstacles' ||
      sec === 'levels'
    ) {
      return 'studio';
    }
    return 'guided';
  };

  const [builderMode, setBuilderMode] = useState<'studio' | 'guided' | 'ui-theme' | 'advanced'>(() =>
    resolveBuilderMode(initialSection),
  );
  const [guidedStep, setGuidedStep] = useState<GuidedStepId>(() =>
    mapSectionToGuidedStep(initialSection),
  );
  const [section, setSection] = useState<BuilderSection>(initialSection);
  const [activeLevelIdx, setActiveLevelIdx] = useState(0);
  const [previewTarget, setPreviewTarget] = useState<'menu' | 'level'>('menu');
  const [focusPlay, setFocusPlay] = useState(false);

  const [codeLabOpen, setCodeLabOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [cutterOpen, setCutterOpen] = useState(false);
  const [htmlExportOpen, setHtmlExportOpen] = useState(false);
  const [moodboardOpen, setMoodboardOpen] = useState(false);
  const [guidedMoodboardMobile, setGuidedMoodboardMobile] = useState(false);

  const [renamingLevelId, setRenamingLevelId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [markOpen, setMarkOpen] = useState(true);
  const [activeMiniTask, setActiveMiniTask] = useState<0 | 1 | 2>(0);
  const [markUndoSnapshot, setMarkUndoSnapshot] = useState<RunnerGameConfig | null>(null);
  const [markUndoLabel, setMarkUndoLabel] = useState<string | null>(null);

  useEffect(() => {
    setSection(initialSection);
    setGuidedStep(mapSectionToGuidedStep(initialSection));
    setBuilderMode(resolveBuilderMode(initialSection));
    if (initialSection === 'start-screen') {
      setPreviewTarget('menu');
    } else if (
      initialSection === 'backgrounds' ||
      initialSection === 'collectibles' ||
      initialSection === 'obstacles' ||
      initialSection === 'levels'
    ) {
      setPreviewTarget('level');
    }
  }, [initialSection]);

  useEffect(() => {
    if (activeLevelIdx >= project.runnerGame.levels.length) {
      setActiveLevelIdx(Math.max(0, project.runnerGame.levels.length - 1));
    }
  }, [activeLevelIdx, project.runnerGame.levels.length]);

  const cfg = project.runnerGame;
  const currentLevel = cfg.levels[activeLevelIdx] ?? cfg.levels[0];

  const updateRunner = (
    updater: (prevCfg: typeof cfg) => typeof cfg,
    eventLabel?: string,
    eventDetail?: string,
    unlockAchId?: string,
  ) => {
    onUpdateProject((prev) => {
      const nextRunner = updater(prev.runnerGame);
      let nextAch = prev.achievements;
      if (unlockAchId) {
        nextAch = unlockAchievementOnce(nextAch, unlockAchId, prev.activeMissionId);
      }
      if (nextRunner.levels.length >= 3) {
        const distinctBgs = new Set(nextRunner.levels.map((l) => l.backgroundRef));
        if (distinctBgs.size >= 3) {
          nextAch = unlockAchievementOnce(nextAch, 'level-master', 'mission-03');
        }
      }
      return {
        ...prev,
        runnerGame: nextRunner,
        achievements: nextAch,
        buildEvents:
          eventLabel && eventDetail
            ? appendBuildEvent(prev.buildEvents, eventLabel, eventDetail)
            : prev.buildEvents,
      };
    });
  };

  const updateCurrentLevel = (
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
  ) => {
    if (!currentLevel) return;
    updateRunner(
      (c) => ({
        ...c,
        levels: c.levels.map((lvl, i) => (i === activeLevelIdx ? { ...lvl, ...patch } : lvl)),
      }),
      eventLabel,
      eventDetail,
    );
  };

  const handleAddLevel = () => {
    soundFx.playSuccess();
    const nextNum = cfg.levels.length + 1;
    const bgs = BACKGROUND_PRESETS.filter((b) => b.themeId === cfg.themeId);
    const usedBgs = new Set(cfg.levels.map((l) => l.backgroundRef));
    const bg =
      bgs.find((b) => !usedBgs.has(b.ref)) ??
      BACKGROUND_PRESETS.find((b) => !usedBgs.has(b.ref)) ??
      bgs[(nextNum - 1) % bgs.length] ??
      BACKGROUND_PRESETS[0];
    const base = currentLevel ?? cfg.levels[0];
    const newLevel: RunnerLevelConfig = {
      ...base,
      id: `lvl-${nextNum}-${Date.now()}`,
      name: `Уровень ${nextNum}`,
      backgroundRef: bg.ref,
      groundColor: bg.groundColor,
      groundAccentColor: bg.groundAccentColor,
      speedPreset: nextNum >= 3 ? 'fast' : 'normal',
      targetScore: base.targetScore + 10,
    };
    updateRunner(
      (prevCfg) => ({
        ...prevCfg,
        levels: [...prevCfg.levels, newLevel],
      }),
      'Добавлен новый уровень',
      `Создан «${newLevel.name}» (${cfg.levels.length + 1}-й по счёту).`,
    );
    setActiveLevelIdx(cfg.levels.length);
  };

  const handleDuplicateLevel = () => {
    if (!currentLevel) return;
    soundFx.playClick();
    const copy: RunnerLevelConfig = {
      ...currentLevel,
      id: `lvl-copy-${Date.now()}`,
      name: `${currentLevel.name} (копия)`,
    };
    const insertAt = activeLevelIdx + 1;
    updateRunner(
      (prevCfg) => {
        const next = [...prevCfg.levels];
        next.splice(insertAt, 0, copy);
        return { ...prevCfg, levels: next };
      },
      'Уровень дублирован',
      `Создана копия «${copy.name}».`,
    );
    setActiveLevelIdx(insertAt);
  };

  const handleDeleteLevel = (id: string) => {
    if (cfg.levels.length <= 1) return;
    soundFx.playClick();
    updateRunner(
      (prevCfg) => ({
        ...prevCfg,
        levels: prevCfg.levels.filter((l) => l.id !== id),
      }),
      'Уровень удалён',
      'Лишний уровень убран из кампании.',
    );
    setDeleteConfirmId(null);
    setActiveLevelIdx(0);
  };

  const MINI_TASKS = [
    {
      title: '1. Герой должен быть заметен',
      question: 'Посмотри на экран: хорошо ли читается герой на фоне?',
      preview: 'Увеличим размер героя до 115% на обложке и в самой игре.',
      fixLabel: 'Сделать героя крупнее (115%)',
      applyFix: () => {
        setMarkUndoSnapshot(cfg);
        setMarkUndoLabel('Увеличение героя до 115%');
        updateRunner(
          (c) => ({
            ...c,
            startScreen: { ...c.startScreen, heroScale: 1.15 },
            character: { ...c.character, scale: 1.15 },
          }),
          'Мини-задание Марка',
          'Размер героя увеличен до 115% для лучшей читаемости.',
        );
      },
    },
    {
      title: '2. Создай заметную кнопку',
      question: 'Удобно ли игроку сразу увидеть кнопку старта?',
      preview: 'Сделаем кнопку округлой (Pill), ярко-жёлтой и увеличим её масштаб до 112%.',
      fixLabel: 'Сделать кнопку заметнее',
      applyFix: () => {
        setMarkUndoSnapshot(cfg);
        setMarkUndoLabel('Улучшение кнопки старта');
        updateRunner(
          (c) => ({
            ...c,
            startScreen: {
              ...c.startScreen,
              buttonSkin: 'pill',
              buttonColor: '#F3C54A',
              buttonTextColor: '#263D45',
              buttonScale: 1.12,
            },
          }),
          'Мини-задание Марка',
          'Кнопка старта сделана крупнее и заметнее.',
        );
      },
    },
    {
      title: '3. Не делай препятствие невидимым',
      question: 'Успеет ли игрок заметить препятствие заранее?',
      preview: 'Поставим комфортную спокойную скорость (Calm) и обычную плотность преград.',
      fixLabel: 'Поставить спокойную скорость (Calm)',
      applyFix: () => {
        setMarkUndoSnapshot(cfg);
        setMarkUndoLabel('Спокойный темп уровня');
        updateCurrentLevel(
          { speedPreset: 'calm', density: 'normal' },
          'Мини-задание Марка',
          'Скорость настроена на комфортный ритм для игрока.',
        );
      },
    },
  ];

  const markTask = MINI_TASKS[activeMiniTask];

  const guidedIdx = GUIDED_STEPS.findIndex((s) => s.id === guidedStep);
  const currentGuidedMeta = GUIDED_STEPS[Math.max(0, guidedIdx)];

  const selectGuidedStep = (id: GuidedStepId) => {
    soundFx.playClick();
    setGuidedStep(id);
    const meta = GUIDED_STEPS.find((s) => s.id === id);
    if (meta) setPreviewTarget(meta.target);
  };

  const renderTitleEditorControls = () => (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-bold text-[#263D45] mb-1">
          Название игры
        </label>
        <input
          type="text"
          value={cfg.startScreen.title}
          maxLength={40}
          onChange={(e) => {
            const title = e.target.value;
            onUpdateProject((prev) => ({
              ...prev,
              gameBrief: { ...prev.gameBrief, title },
              runnerGame: {
                ...prev.runnerGame,
                startScreen: { ...prev.runnerGame.startScreen, title },
                poster: { ...prev.runnerGame.poster, title },
              },
            }));
          }}
          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm font-bold text-[#263D45]"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-[#263D45] mb-1">
          Подзаголовок
        </label>
        <input
          type="text"
          value={cfg.startScreen.subtitle}
          maxLength={70}
          onChange={(e) =>
            updateRunner((c) => ({
              ...c,
              startScreen: { ...c.startScreen, subtitle: e.target.value },
            }))
          }
          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-xs"
        />
      </div>

      <div>
        <div className="text-xs font-bold text-[#263D45] mb-1.5">Шрифт заголовка (кириллица)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {(
            [
              { id: 'rubik', label: 'Rubik' },
              { id: 'nunito', label: 'Nunito' },
              { id: 'onest', label: 'Onest' },
              { id: 'manrope', label: 'Manrope' },
              { id: 'jetbrains', label: 'JetBrains' },
            ] as Array<{ id: TitleFontId; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() =>
                updateRunner((c) => ({
                  ...c,
                  startScreen: { ...c.startScreen, titleFont: f.id },
                }))
              }
              className={`min-h-[34px] px-2 rounded-xl border text-xs font-bold cursor-pointer font-title-${f.id} ${
                (cfg.startScreen.titleFont ?? 'rubik') === f.id
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="text-xs font-bold text-[#263D45] mb-1.5">Стиль заголовка</div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'playful', label: 'Игровой' },
              { id: 'bold', label: 'Контурный' },
              { id: 'clean', label: 'Строгий' },
            ] as Array<{ id: TitleStyle; label: string }>
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() =>
                updateRunner((c) => ({
                  ...c,
                  startScreen: { ...c.startScreen, titleStyle: st.id },
                }))
              }
              className={`min-h-[38px] px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                (cfg.startScreen.titleStyle ?? 'playful') === st.id
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="text-xs font-bold text-[#263D45] mb-1.5">Цвет заголовка</div>
        <div className="flex flex-wrap gap-2">
          {TITLE_COLORS.map((hex) => {
            const active = (cfg.startScreen.titleColor ?? '#FFFFFF').toUpperCase() === hex;
            return (
              <button
                key={hex}
                type="button"
                aria-label={`Цвет заголовка ${hex}`}
                onClick={() =>
                  updateRunner((c) => ({
                    ...c,
                    startScreen: { ...c.startScreen, titleColor: hex },
                  }))
                }
                style={{ backgroundColor: hex }}
                className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                  active ? 'border-[#20B5A7] scale-110 ring-2 ring-[#20B5A7]/30' : 'border-[#DFE9E7]'
                }`}
              />
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="text-xs font-bold text-[#263D45] mb-1">Выравнивание</div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'left', label: 'Слева' },
                { id: 'center', label: 'Центр' },
                { id: 'right', label: 'Справа' },
              ] as const
            ).map((al) => {
              const fallback =
                cfg.startScreen.layoutPreset === 'hero-center' ||
                cfg.startScreen.layoutPreset === 'hero-bottom'
                  ? 'center'
                  : cfg.startScreen.layoutPreset === 'hero-left'
                    ? 'right'
                    : 'left';
              const active = (cfg.startScreen.titleAlign ?? fallback) === al.id;
              return (
                <button
                  key={al.id}
                  type="button"
                  onClick={() =>
                    updateRunner((c) => ({
                      ...c,
                      startScreen: { ...c.startScreen, titleAlign: al.id },
                    }))
                  }
                  className={`min-h-[34px] px-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    active
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {al.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block text-xs">
          <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
            <span>Размер заголовка</span>
            <span>{Math.round(cfg.startScreen.titleScale * 100)}%</span>
          </div>
          <input
            type="range"
            min={75}
            max={135}
            value={Math.round(cfg.startScreen.titleScale * 100)}
            onChange={(e) =>
              updateRunner((c) => ({
                ...c,
                startScreen: {
                  ...c.startScreen,
                  titleScale: Number(e.target.value) / 100,
                },
              }))
            }
            className="w-full accent-[#20B5A7]"
          />
        </label>
      </div>
    </div>
  );

  const renderButtonEditorControls = () => (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-bold text-[#263D45] mb-1">
          Надпись на кнопке
        </label>
        <input
          type="text"
          value={cfg.startScreen.buttonText}
          maxLength={24}
          onChange={(e) =>
            updateRunner((c) => ({
              ...c,
              startScreen: { ...c.startScreen, buttonText: e.target.value },
            }))
          }
          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm font-bold text-[#263D45]"
        />
      </div>

      <div>
        <div className="text-xs font-bold text-[#263D45] mb-1.5">Форма кнопки</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              { id: 'rounded', label: 'Мягкая' },
              { id: 'pill', label: 'Капсула' },
              { id: 'chunky', label: '3D-аркада' },
              { id: 'square', label: 'Квадрат' },
            ] as Array<{ id: ButtonSkin; label: string }>
          ).map((skin) => (
            <button
              key={skin.id}
              type="button"
              onClick={() =>
                updateRunner((c) => ({
                  ...c,
                  startScreen: { ...c.startScreen, buttonSkin: skin.id },
                }))
              }
              className={`min-h-[40px] px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                cfg.startScreen.buttonSkin === skin.id
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
              }`}
            >
              {skin.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="text-xs font-bold text-[#263D45] mb-1.5">Цвет кнопки</div>
          <div className="flex flex-wrap gap-2">
            {BUTTON_COLORS.map((hex) => {
              const active = (cfg.startScreen.buttonColor ?? '#F3C54A').toUpperCase() === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Цвет кнопки ${hex}`}
                  onClick={() =>
                    updateRunner((c) => ({
                      ...c,
                      startScreen: {
                        ...c.startScreen,
                        buttonColor: hex,
                        buttonTextColor:
                          hex === '#F3C54A' ? '#263D45' : '#FFFFFF',
                      },
                    }))
                  }
                  style={{ backgroundColor: hex }}
                  className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                    active ? 'border-[#263D45] scale-110 ring-2 ring-[#20B5A7]/30' : 'border-[#DFE9E7]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-xs font-bold text-[#263D45] mb-1.5">Цвет текста</div>
          <div className="flex gap-2">
            {[
              { hex: '#263D45', label: 'Тёмный' },
              { hex: '#FFFFFF', label: 'Белый' },
            ].map((tc) => (
              <button
                key={tc.hex}
                type="button"
                onClick={() =>
                  updateRunner((c) => ({
                    ...c,
                    startScreen: { ...c.startScreen, buttonTextColor: tc.hex },
                  }))
                }
                className={`flex-1 min-h-[36px] rounded-xl border text-xs font-bold cursor-pointer ${
                  (cfg.startScreen.buttonTextColor ?? '#263D45').toUpperCase() === tc.hex
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                }`}
              >
                {tc.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <label className="block text-xs">
        <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
          <span>Размер кнопки</span>
          <span>{Math.round(cfg.startScreen.buttonScale * 100)}%</span>
        </div>
        <input
          type="range"
          min={80}
          max={135}
          value={Math.round(cfg.startScreen.buttonScale * 100)}
          onChange={(e) =>
            updateRunner((c) => ({
              ...c,
              startScreen: {
                ...c.startScreen,
                buttonScale: Number(e.target.value) / 100,
              },
            }))
          }
          className="w-full accent-[#20B5A7]"
        />
      </label>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Builder Bar */}
      <div className="bg-white rounded-3xl border border-[#DFE9E7] px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          {onReturnToLesson && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onReturnToLesson();
              }}
              className="btn-game btn-game-ghost min-h-[40px] px-3.5 py-1.5 text-xs"
            >
              <ArrowLeft className="w-4 h-4 text-[#168E86]" />
              <span>Вернуться к уроку</span>
            </button>
          )}

          <div className="w-9 h-9 rounded-xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center shrink-0">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <input
            type="text"
            value={cfg.startScreen.title}
            maxLength={40}
            aria-label="Название игры"
            onChange={(e) => {
              const title = e.target.value;
              onUpdateProject((prev) => ({
                ...prev,
                gameBrief: { ...prev.gameBrief, title },
                runnerGame: {
                  ...prev.runnerGame,
                  startScreen: { ...prev.runnerGame.startScreen, title },
                  poster: { ...prev.runnerGame.poster, title },
                },
              }));
            }}
            className="font-display font-extrabold text-base sm:text-lg text-[#263D45] bg-[#F8FBFA] hover:bg-white focus:bg-white border border-transparent focus:border-[#20B5A7] rounded-xl px-2.5 py-1 min-w-[160px] max-w-[230px]"
          />

          {/* Unified Mode Switcher */}
          <div className="inline-flex flex-wrap rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setBuilderMode('studio');
                setFocusPlay(false);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                builderMode === 'studio'
                  ? 'bg-[#20B5A7] text-white shadow-xs'
                  : 'text-[#667D82] hover:text-[#263D45]'
              }`}
            >
              Студия 2D
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setBuilderMode('guided');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                builderMode === 'guided'
                  ? 'bg-[#20B5A7] text-white shadow-xs'
                  : 'text-[#667D82] hover:text-[#263D45]'
              }`}
            >
              Стартовый экран
            </button>
            <button
              type="button"
              data-testid="builder-tab-ui-theme"
              onClick={() => {
                soundFx.playClick();
                setBuilderMode('ui-theme');
                setSection('ui-theme');
                setFocusPlay(false);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                builderMode === 'ui-theme'
                  ? 'bg-[#20B5A7] text-white shadow-xs'
                  : 'text-[#667D82] hover:text-[#263D45]'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Интерфейс игры</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setBuilderMode('advanced');
                if (section === 'start-screen') {
                  setSection('sound-lab');
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                builderMode === 'advanced'
                  ? 'bg-[#263D45] text-white shadow-xs'
                  : 'text-[#667D82] hover:text-[#263D45]'
              }`}
            >
              Все инструменты
            </button>
          </div>

          <span className="text-xs font-semibold text-[#168E86] hidden md:inline">
            {saveStatus === 'saving' ? 'Сохраняем…' : 'Сохранено'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {builderMode === 'advanced' && (
            <select
              aria-label="Выбор активного уровня"
              value={activeLevelIdx}
              onChange={(e) => setActiveLevelIdx(Number(e.target.value))}
              className="min-h-[38px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs font-bold text-[#263D45]"
            >
              {cfg.levels.map((lvl, i) => (
                <option key={lvl.id} value={i}>
                  {i + 1}. {lvl.name}
                </option>
              ))}
            </select>
          )}

          {builderMode !== 'studio' && builderMode !== 'ui-theme' && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setFocusPlay((v) => !v);
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                focusPlay
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
              }`}
            >
              {focusPlay ? 'Открыть редактор' : 'Режим игры'}
            </button>
          )}

          {(builderMode === 'advanced' || builderMode === 'studio' || builderMode === 'ui-theme') && (
            <>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setCodeLabOpen(true);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8F5FD] hover:border-[#9679DD] text-[#6E52B8] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Code2 className="w-4 h-4" />
                <span>Под капотом</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setPosterOpen(true);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#FFFDF4] hover:border-[#F3C54A] text-[#8E620C] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Афиша</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setHtmlExportOpen(true);
            }}
            className="btn-game btn-game-primary min-h-[38px] px-3.5 py-1.5 text-xs"
          >
            <FileCode2 className="w-4 h-4" />
            <span>Скачать HTML</span>
          </button>

          <button
            type="button"
            onClick={onExportZip}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[#263D45] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#168E86]" />
            <span>ZIP</span>
          </button>
        </div>
      </div>

      {/* Guided Step Navigation Bar + Mobile Moodboard Toggle */}
      {builderMode === 'guided' && !focusPlay && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex-1 min-w-0 bg-white rounded-2xl border border-[#DFE9E7] p-2.5 flex items-center gap-2 overflow-x-auto">
            {GUIDED_STEPS.map((gs) => {
              const active = gs.id === guidedStep;
              return (
                <button
                  key={gs.id}
                  type="button"
                  onClick={() => selectGuidedStep(gs.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#20B5A7] text-white shadow-sm'
                      : 'bg-[#F8FBFA] text-[#667D82] hover:text-[#263D45] hover:bg-[#EAF8F6]'
                  }`}
                >
                  {gs.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setGuidedMoodboardMobile((v) => !v);
            }}
            className="xl:hidden min-h-[44px] px-3 py-2 rounded-2xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <LayoutGrid className="w-4 h-4" />
            <span>Мудборд</span>
          </button>
        </div>
      )}

      {/* Main Studio Mode (Unified 4-Tab Editor Full Width, Zero Duplicate Playtest) */}
      {builderMode === 'studio' && (
        <div className="bg-white rounded-3xl border border-[#DFE9E7] p-4 sm:p-5">
          <LevelWorkspacePanel
            project={project}
            saveStatus={saveStatus}
            onSaveProjectNow={onSaveProjectNow}
            onUpdateProject={onUpdateProject}
            mode="builder-studio"
            activeLevelIdx={activeLevelIdx}
            onActiveLevelChange={setActiveLevelIdx}
            initialStudioTab={initialSection === 'character' ? 'hero' : 'level'}
            onOpenSpriteCutter={() => setCutterOpen(true)}
          />
        </div>
      )}

      {/* Dedicated Game UI Theme Studio Mode (Full Width) */}
      {builderMode === 'ui-theme' && (
        <div className="bg-white rounded-3xl border border-[#DFE9E7] p-4 sm:p-5">
          <GameUiStudioPanel
            project={project}
            activeLevelIdx={activeLevelIdx}
            onUpdateProject={onUpdateProject}
          />
        </div>
      )}

      {/* Main Builder Layout (Guided Start Screen & Advanced Tools) */}
      {builderMode !== 'studio' && builderMode !== 'ui-theme' && (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left in Guided Mode: Persistent Live Moodboard Sidebar */}
        {!focusPlay && builderMode === 'guided' && (
          <div
            className={`${
              guidedMoodboardMobile ? 'block' : 'hidden'
            } xl:block xl:col-span-3 xl:sticky xl:top-20`}
          >
            <MoodboardSidebar
              project={project}
              onOpenFull={() => setMoodboardOpen(true)}
            />
          </div>
        )}

        {/* Left: Levels + Sections (Advanced Mode Only) */}
        {!focusPlay && builderMode === 'advanced' && (
          <aside className="xl:col-span-3 space-y-4">
            {/* Levels Manager */}
            <div className="bg-white rounded-3xl border border-[#DFE9E7] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-extrabold text-sm text-[#263D45]">
                  Уровни ({cfg.levels.length})
                </h2>
                <button
                  type="button"
                  onClick={handleAddLevel}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Добавить</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {cfg.levels.map((lvl, idx) => {
                  const selected = idx === activeLevelIdx;
                  return (
                    <div
                      key={lvl.id}
                      className={`rounded-xl border p-2.5 transition-colors ${
                        selected
                          ? 'bg-[#EAF8F6] border-[#20B5A7]'
                          : 'bg-[#F8FBFA] border-[#DFE9E7]'
                      }`}
                    >
                      {renamingLevelId === lvl.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            updateRunner((c) => ({
                              ...c,
                              levels: c.levels.map((item) =>
                                item.id === lvl.id
                                  ? { ...item, name: renameDraft.trim() || item.name }
                                  : item,
                              ),
                            }));
                            setRenamingLevelId(null);
                          }}
                          className="flex gap-1.5"
                        >
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            className="flex-1 px-2 py-1 rounded-lg border border-[#20B5A7] bg-white text-xs font-bold"
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="px-2 py-1 rounded-lg bg-[#20B5A7] text-white text-xs font-bold cursor-pointer"
                          >
                            OK
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              setActiveLevelIdx(idx);
                            }}
                            onDoubleClick={() => {
                              setRenamingLevelId(lvl.id);
                              setRenameDraft(lvl.name);
                            }}
                            className="flex-1 text-left text-xs font-bold text-[#263D45] truncate cursor-pointer"
                            title="Двойной клик — переименовать"
                          >
                            {idx + 1}. {lvl.name}
                          </button>
                          {selected && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={handleDuplicateLevel}
                                title="Дублировать уровень"
                                className="p-1 rounded-md hover:bg-white text-[#168E86] cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              {cfg.levels.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(lvl.id)}
                                  title="Удалить уровень"
                                  className="p-1 rounded-md hover:bg-[#FFF0EC] text-[#C64528] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {deleteConfirmId === lvl.id && (
                        <div className="mt-2 pt-2 border-t border-[#DFE9E7] flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#C64528] font-bold">Удалить уровень?</span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteLevel(lvl.id)}
                              className="px-2 py-0.5 rounded bg-[#C64528] text-white font-bold cursor-pointer"
                            >
                              Да
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="px-2 py-0.5 rounded bg-white border border-[#DFE9E7] cursor-pointer"
                            >
                              Нет
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="text-[11px] text-[#667D82]">
                {cfg.levels.length >= 3
                  ? '✓ База из 3 уровней готова. Можно добавлять ещё!'
                  : project.activeMissionId === 'mission-01' || cfg.levels.length === 1
                    ? 'Урок 1: активен 1 тестовый уровень (новые уровни добавляются в Уроке 3).'
                    : `Нужно минимум 3 уровня (сейчас ${cfg.levels.length}).`}
              </div>
            </div>

            {/* 8 Guided Editor Sections */}
            <div className="bg-white rounded-3xl border border-[#DFE9E7] p-3 space-y-1">
              {SECTION_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setSection(item.id);
                      if (item.id === 'start-screen') setPreviewTarget('menu');
                      else if (
                        item.id === 'backgrounds' ||
                        item.id === 'collectibles' ||
                        item.id === 'obstacles' ||
                        item.id === 'levels'
                      ) {
                        setPreviewTarget('level');
                      }
                    }}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#20B5A7] text-white'
                        : 'text-[#263D45] hover:bg-[#F4F8F7]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Center Stage + Mark Coaching Tip */}
        <div
          className={`${
            focusPlay
              ? 'xl:col-span-12'
              : builderMode === 'guided'
                ? 'xl:col-span-5'
                : 'xl:col-span-5'
          } space-y-4`}
        >
          <div className="bg-white rounded-3xl border border-[#DFE9E7] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#263D45]">
                Предпросмотр 16:9 · {previewTarget === 'menu' ? 'Стартовый экран' : currentLevel?.name}
              </span>
              <div className="flex rounded-xl border border-[#DFE9E7] p-0.5 bg-[#F8FBFA]">
                <button
                  type="button"
                  onClick={() => setPreviewTarget('menu')}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    previewTarget === 'menu' ? 'bg-white text-[#168E86] shadow-xs' : 'text-[#667D82]'
                  }`}
                >
                  Старт
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTarget('level')}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    previewTarget === 'level' ? 'bg-white text-[#168E86] shadow-xs' : 'text-[#667D82]'
                  }`}
                >
                  Уровень {activeLevelIdx + 1}
                </button>
              </div>
            </div>

            <PlayPreviewStage
              project={project}
              activeLevelIndex={activeLevelIdx}
              previewTarget={previewTarget}
              allowDebugToggles={builderMode === 'advanced'}
              defaultShowSafeZones={
                builderMode === 'advanced' ||
                guidedStep === 'layout' ||
                guidedStep === 'title' ||
                guidedStep === 'button'
              }
              onModeChange={(playing) => {
                if (playing) {
                  onUpdateProject((prev) => ({
                    ...prev,
                    achievements: unlockAchievementOnce(
                      prev.achievements,
                      'first-jump',
                      prev.activeMissionId,
                    ),
                  }));
                }
              }}
            />
          </div>

          {/* Collapsible Mark Coaching Card with Before/After Preview + Undo */}
          {!focusPlay && (
            <div className="bg-white rounded-3xl border border-[#DFE9E7] overflow-hidden">
              <button
                type="button"
                onClick={() => setMarkOpen((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-[#F8F5FD] text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#9679DD]" />
                  <span className="font-display font-extrabold text-xs sm:text-sm text-[#263D45]">
                    Подсказка Марка: {markTask.title}
                  </span>
                </div>
                {markOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {markOpen && (
                <div className="p-4 space-y-3 text-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-20 aspect-square rounded-xl bg-[#182B31] border border-[#DFE9E7] flex items-end justify-center shrink-0 overflow-hidden relative">
                      <img
                        src={GENERATED_IMAGES.studioBackground}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none select-none"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-[#102127]/35 pointer-events-none"
                      />
                      <SpriteImage
                        spriteKey="mark-explaining"
                        alt="Марк — наставник"
                        className="relative z-10 w-[92%] h-[92%] object-contain object-bottom select-none"
                      />
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {[0, 1, 2].map((i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setActiveMiniTask(i as 0 | 1 | 2)}
                            className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                              activeMiniTask === i
                                ? 'bg-[#9679DD] text-white'
                                : 'bg-[#F4F8F7] text-[#667D82]'
                            }`}
                          >
                            Совет {i + 1}
                          </button>
                        ))}
                      </div>
                      <p className="text-[#263D45] leading-relaxed font-medium">{markTask.question}</p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] px-3 py-2 text-[11px] text-[#4C6268]">
                    <strong className="text-[#263D45]">Что изменится:</strong> {markTask.preview}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSuccess();
                        markTask.applyFix();
                      }}
                      className="btn-game btn-game-primary min-h-[38px] px-4 py-1.5 text-xs"
                    >
                      {markTask.fixLabel}
                    </button>

                    {markUndoSnapshot && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          const restored = markUndoSnapshot;
                          setMarkUndoSnapshot(null);
                          setMarkUndoLabel(null);
                          updateRunner(
                            () => restored,
                            'Отмена правки Марка',
                            'Восстановлены предыдущие настройки экрана.',
                          );
                        }}
                        className="btn-game btn-game-ghost min-h-[38px] px-3 py-1.5 text-xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Отменить ({markUndoLabel || 'изменение'})</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Guided OR Advanced Properties Panel */}
        {!focusPlay && (
          <section
            className="xl:col-span-4 bg-white rounded-3xl border border-[#DFE9E7] p-5 space-y-4"
          >
            {/* GUIDED MODE CONTEXTUAL STEP */}
            {builderMode === 'guided' && (
              <div className="space-y-4">
                <div className="pb-3 border-b border-[#EDF3F2]">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#168E86]">
                    Пошаговый режим · Шаг {guidedIdx + 1} из {GUIDED_STEPS.length}
                  </div>
                  <h2 className="font-display font-extrabold text-lg text-[#263D45] mt-0.5">
                    {currentGuidedMeta.label}
                  </h2>
                  <p className="text-xs text-[#667D82] mt-1">{currentGuidedMeta.tip}</p>
                </div>

                {guidedStep === 'layout' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#263D45]">Где стоит герой на старте?</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            { id: 'hero-right', label: 'Герой справа' },
                            { id: 'hero-center', label: 'По центру' },
                            { id: 'hero-left', label: 'Герой слева' },
                            { id: 'hero-bottom', label: 'Герой внизу' },
                          ] as Array<{ id: LayoutPresetId; label: string }>
                        ).map((lp) => (
                          <button
                            key={lp.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              updateRunner((c) => ({
                                ...c,
                                startScreen: { ...c.startScreen, layoutPreset: lp.id },
                              }));
                            }}
                            className={`min-h-[46px] px-2 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                              cfg.startScreen.layoutPreset === lp.id
                                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86] ring-2 ring-[#20B5A7]/25'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                            }`}
                          >
                            {lp.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {cfg.startScreen.startScreenArtworkRef ? (
                      <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs text-[#168E86]">
                        На стартовом экране подключена цельная иллюстрация (16:9) с героем внутри сцены — отдельный спрайт поверх неё не накладывается.
                      </div>
                    ) : (
                      <label className="block text-xs">
                        <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                          <span>Размер героя на обложке</span>
                          <span>{Math.round(cfg.startScreen.heroScale * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={70}
                          max={140}
                          value={Math.round(cfg.startScreen.heroScale * 100)}
                          onChange={(e) =>
                            updateRunner((c) => ({
                              ...c,
                              startScreen: {
                                ...c.startScreen,
                                heroScale: Number(e.target.value) / 100,
                              },
                            }))
                          }
                          className="w-full accent-[#20B5A7]"
                        />
                      </label>
                    )}
                  </div>
                )}

                {guidedStep === 'title' && renderTitleEditorControls()}

                {guidedStep === 'button' && renderButtonEditorControls()}

                {guidedStep === 'hero' && (
                  <CharacterPoseEditorPanel
                    project={project}
                    onUpdateProject={onUpdateProject}
                    onOpenSpriteCutter={() => setCutterOpen(true)}
                    compact={false}
                  />
                )}

                {guidedStep === 'world' && currentLevel && (
                  <LevelWorkspacePanel
                    project={project}
                    onUpdateProject={onUpdateProject}
                    mode="builder-backgrounds"
                    activeLevelIdx={activeLevelIdx}
                    onActiveLevelChange={setActiveLevelIdx}
                  />
                )}

                {guidedStep === 'items' && currentLevel && (
                  <LevelWorkspacePanel
                    project={project}
                    onUpdateProject={onUpdateProject}
                    mode="builder-collectibles"
                    activeLevelIdx={activeLevelIdx}
                    onActiveLevelChange={setActiveLevelIdx}
                  />
                )}

                {guidedStep === 'obstacles' && currentLevel && (
                  <LevelWorkspacePanel
                    project={project}
                    onUpdateProject={onUpdateProject}
                    mode="builder-obstacles"
                    activeLevelIdx={activeLevelIdx}
                    onActiveLevelChange={setActiveLevelIdx}
                  />
                )}

                {/* Guided Mode Step Navigation Footer */}
                <div className="pt-3 border-t border-[#EDF3F2] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={guidedIdx <= 0}
                    onClick={() => {
                      if (guidedIdx > 0) selectGuidedStep(GUIDED_STEPS[guidedIdx - 1].id);
                    }}
                    className="btn-game btn-game-ghost min-h-[42px] px-3.5 py-1.5 text-xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Назад</span>
                  </button>

                  {guidedIdx < GUIDED_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => selectGuidedStep(GUIDED_STEPS[guidedIdx + 1].id)}
                      className="btn-game btn-game-primary min-h-[42px] px-4 py-1.5 text-xs"
                    >
                      <span>Следующий шаг</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : onReturnToLesson ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSuccess();
                        onReturnToLesson();
                      }}
                      className="btn-game btn-game-accent min-h-[42px] px-4 py-1.5 text-xs"
                    >
                      <span>Готово! Вернуться к уроку</span>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setBuilderMode('advanced');
                      }}
                      className="btn-game btn-game-accent min-h-[42px] px-4 py-1.5 text-xs"
                    >
                      <span>Открыть все инструменты</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ADVANCED MODE: 1. START SCREEN */}
            {builderMode === 'advanced' && section === 'start-screen' && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45] flex items-center gap-2">
                  <Type className="w-5 h-5 text-[#20B5A7]" />
                  <span>Стартовый экран</span>
                </h2>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#263D45]">Композиционный шаблон</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'hero-right', label: 'Герой справа' },
                        { id: 'hero-center', label: 'По центру' },
                        { id: 'hero-left', label: 'Герой слева' },
                        { id: 'hero-bottom', label: 'Герой внизу' },
                      ] as Array<{ id: LayoutPresetId; label: string }>
                    ).map((lp) => (
                      <button
                        key={lp.id}
                        type="button"
                        onClick={() =>
                          updateRunner((c) => ({
                            ...c,
                            startScreen: { ...c.startScreen, layoutPreset: lp.id },
                          }))
                        }
                        className={`min-h-[42px] px-2 py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          cfg.startScreen.layoutPreset === lp.id
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {lp.label}
                      </button>
                    ))}
                  </div>
                </div>

                {renderTitleEditorControls()}

                <div className="pt-2 border-t border-[#EDF3F2]">
                  {renderButtonEditorControls()}
                </div>

                {cfg.startScreen.startScreenArtworkRef ? (
                  <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs text-[#168E86]">
                    На стартовом экране подключена цельная заставка 16:9 с героем внутри мира.
                  </div>
                ) : (
                  <label className="block text-xs pt-1">
                    <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-1">
                      <span>Размер героя на обложке</span>
                      <span>{Math.round(cfg.startScreen.heroScale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={70}
                      max={140}
                      value={Math.round(cfg.startScreen.heroScale * 100)}
                      onChange={(e) =>
                        updateRunner((c) => ({
                          ...c,
                          startScreen: {
                            ...c.startScreen,
                            heroScale: Number(e.target.value) / 100,
                          },
                        }))
                      }
                      className="w-full accent-[#20B5A7]"
                    />
                  </label>
                )}
              </div>
            )}

            {/* 2. CHARACTER & POSES */}
            {builderMode === 'advanced' && section === 'character' && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Персонаж и 5 поз
                </h2>
                <CharacterPoseEditorPanel
                  project={project}
                  onUpdateProject={onUpdateProject}
                  onOpenSpriteCutter={() => setCutterOpen(true)}
                  compact={false}
                />
              </div>
            )}

            {/* 3. BACKGROUNDS & THEME */}
            {builderMode === 'advanced' && section === 'backgrounds' && currentLevel && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Тема и фон ({currentLevel.name})
                </h2>
                <LevelWorkspacePanel
                  project={project}
                  onUpdateProject={onUpdateProject}
                  mode="builder-backgrounds"
                  activeLevelIdx={activeLevelIdx}
                  onActiveLevelChange={setActiveLevelIdx}
                />
              </div>
            )}

            {/* 4. COLLECTIBLES */}
            {builderMode === 'advanced' && section === 'collectibles' && currentLevel && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Предметы ({currentLevel.name})
                </h2>
                <LevelWorkspacePanel
                  project={project}
                  onUpdateProject={onUpdateProject}
                  mode="builder-collectibles"
                  activeLevelIdx={activeLevelIdx}
                  onActiveLevelChange={setActiveLevelIdx}
                />
              </div>
            )}

            {/* 5. OBSTACLES & ENEMIES */}
            {builderMode === 'advanced' && section === 'obstacles' && currentLevel && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Опасности и враги ({currentLevel.name})
                </h2>
                <LevelWorkspacePanel
                  project={project}
                  onUpdateProject={onUpdateProject}
                  mode="builder-obstacles"
                  activeLevelIdx={activeLevelIdx}
                  onActiveLevelChange={setActiveLevelIdx}
                />
              </div>
            )}

            {/* 6. DIFFICULTY & PATTERNS */}
            {builderMode === 'advanced' && section === 'levels' && currentLevel && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Сложность ({currentLevel.name})
                </h2>
                <LevelWorkspacePanel
                  project={project}
                  onUpdateProject={onUpdateProject}
                  mode="builder-levels"
                  activeLevelIdx={activeLevelIdx}
                  onActiveLevelChange={setActiveLevelIdx}
                />
              </div>
            )}

            {/* 7. GAME UI THEME */}
            {builderMode === 'advanced' && section === 'ui-theme' && (
              <GameUiStudioPanel
                project={project}
                activeLevelIdx={activeLevelIdx}
                onUpdateProject={onUpdateProject}
              />
            )}

            {/* 8. SOUND LAB */}
            {builderMode === 'advanced' && section === 'sound-lab' && (
              <SoundLabPanel project={project} onUpdateProject={onUpdateProject} />
            )}

            {/* 8. POSTER */}
            {builderMode === 'advanced' && section === 'poster' && (
              <div className="space-y-4">
                <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                  Афиша твоей игры
                </h2>
                <p className="text-xs text-[#667D82] leading-relaxed">
                  Выбери шаблон обложки — твой герой и фон уже готовы. Сохрани постер PNG для портфолио и ZIP-архива.
                </p>
                {cfg.poster.savedAssetId && (
                  <div className="rounded-2xl border border-[#DFE9E7] overflow-hidden bg-[#F8FBFA] p-2">
                    <AssetBlobImage
                      projectId={project.projectId}
                      assetId={cfg.poster.savedAssetId}
                      alt="Сохранённая афиша"
                      className="w-full max-h-72 object-contain mx-auto rounded-xl"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setPosterOpen(true)}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-sm cursor-pointer"
                >
                  {cfg.poster.savedAssetId ? 'Изменить афишу' : 'Открыть Poster Builder'}
                </button>
              </div>
            )}
          </section>
        )}
      </div>
      )}

      <SpriteSheetCutterModal
        isOpen={cutterOpen}
        project={project}
        onClose={() => setCutterOpen(false)}
        onUpdateProject={onUpdateProject}
      />

      <CodeLabModal
        isOpen={codeLabOpen}
        project={project}
        onClose={() => setCodeLabOpen(false)}
        onUpdateProject={onUpdateProject}
      />

      <PosterBuilderModal
        isOpen={posterOpen}
        project={project}
        onClose={() => setPosterOpen(false)}
        onUpdateProject={onUpdateProject}
      />

      <HtmlExportModal
        isOpen={htmlExportOpen}
        project={project}
        onClose={() => setHtmlExportOpen(false)}
        onUpdateProject={onUpdateProject}
      />

      {moodboardOpen && (
        <MoodboardModal project={project} onClose={() => setMoodboardOpen(false)} />
      )}
    </div>
  );
}
