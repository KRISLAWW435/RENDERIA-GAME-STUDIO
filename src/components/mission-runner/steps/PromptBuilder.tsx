import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Save, ShieldAlert } from 'lucide-react';
import type { Project, PromptRecord } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';

interface PromptBuilderProps {
  project: Project;
  missionId: string;
  defaultTarget: 'background' | 'character' | 'object';
  availableTargets: Array<'background' | 'character' | 'object'>;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onMarkCopied?: () => void;
  onMarkSkipped?: () => void;
  promptSkipped?: boolean;
}

const TARGET_LABELS: Record<'background' | 'character' | 'object', string> = {
  background: 'Фон уровня',
  character: 'Лист поз героя 2×2',
  object: 'Препятствие или предмет',
};

export function PromptBuilder({
  project,
  missionId,
  defaultTarget,
  availableTargets,
  onUpdateProject,
  onMarkCopied,
  onMarkSkipped,
  promptSkipped = false,
}: PromptBuilderProps) {
  const [targetType, setTargetType] = useState<'background' | 'character' | 'object'>(
    defaultTarget,
  );
  const [style, setStyle] = useState(
    project.gameBrief.visualStyle || 'Стилизованная 2.5D-графика для казуального платформера',
  );
  const [locationOrSubject, setLocationOrSubject] = useState('');
  const [mood, setMood] = useState(
    project.gameBrief.moodPalette || 'Яркая и приключенческая атмосфера',
  );
  const [details, setDetails] = useState('');
  const [generatorService, setGeneratorService] = useState<'flow' | 'qwen' | 'dola'>('flow');
  const [note, setNote] = useState('');
  const [finalPrompt, setFinalPrompt] = useState('');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (targetType === 'background') {
      const place =
        locationOrSubject.trim() ||
        project.gameBrief.world ||
        'волшебный лес с тропинкой и мягким солнечным светом';
      setFinalPrompt(
        `Создай широкую красочную игровую локацию для 2D auto-runner платформера в стиле «${style}». Локация: ${place}. ${details ? `Детали: ${details}. ` : ''}Настроение: ${mood}. Оставь ровную спокойную линию земли внизу и свободное небо сверху под интерфейс очков и жизней. Без персонажей, без текста, букв и логотипов.`,
      );
    } else if (targetType === 'character') {
      const heroDesc =
        locationOrSubject.trim() ||
        project.gameBrief.hero ||
        'дружелюбный юный исследователь с рюкзаком';
      setFinalPrompt(
        `Создай sprite sheet 2×2 (ровно 4 отдельные ячейки без линий и текста) одного и того же героя для 2D-раннера, вид сбоку вправо: ${heroDesc}. Стиль: ${style}. ${details ? `Детали: ${details}. ` : ''}Позы: 1) бег шаг А; 2) бег шаг Б; 3) прыжок вверх; 4) приземление. Одинаковый размер, одна линия пола, чистый однотонный белый фон без декораций и без посторонних предметов.`,
      );
    } else {
      const itemDesc =
        locationOrSubject.trim() ||
        project.gameBrief.item ||
        'светящийся кристалл';
      setFinalPrompt(
        `Создай отдельный игровой объект «${itemDesc}» для 2D-раннера в стиле «${style}». ${details ? `Детали: ${details}. ` : ''}Чёткий читаемый силуэт по центру кадра, ровный однотонный белый фон без декораций, без текста и рамок.`,
      );
    }
  }, [
    targetType,
    style,
    locationOrSubject,
    mood,
    details,
    project.gameBrief.world,
    project.gameBrief.hero,
    project.gameBrief.item,
  ]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(finalPrompt);
      setCopied(true);
      onMarkCopied?.();
      soundFx.playSuccess();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onMarkCopied?.();
      soundFx.playSuccess();
    }
  };

  const handleSavePrompt = () => {
    const newRecord: PromptRecord = {
      id: `prompt-${Date.now()}`,
      missionId,
      targetType,
      title: `${TARGET_LABELS[targetType]}: ${locationOrSubject || project.gameBrief.title || 'Запрос'}`,
      fields: {
        style,
        locationOrSubject,
        mood,
        details,
      },
      finalText: finalPrompt,
      generatorService,
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
    onUpdateProject((prev) => ({
      ...prev,
      prompts: [newRecord, ...prev.prompts],
    }));
    soundFx.playSuccess();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="space-y-5">
      {/* Kid-friendly 5-part prompt formula (expanded in PRO mode, collapsible in Base mode) */}
      <details
        open={project.experienceMode === 'pro'}
        className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 space-y-2"
      >
        <summary className="text-xs font-extrabold text-[#168E86] cursor-pointer list-none flex items-center justify-between gap-2">
          <span>Что такое промпт и как собрать идеальный запрос (формула из 5 частей)</span>
          <span className="text-[11px] font-bold underline">
            {project.experienceMode === 'pro' ? 'PRO-шпаргалка' : 'Подробнее'}
          </span>
        </summary>
        <p className="text-xs text-[#263D45] leading-relaxed pt-1">
          <strong>Промпт</strong> — это понятное задание для нейросети. Чем точнее описание, тем чище и красивее получится картинка для игры:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11px] text-[#263D45]">
          <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]">
            <strong className="text-[#168E86]">1. Что создаём</strong>
            <div>Фон, герой или предмет</div>
          </div>
          <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]">
            <strong className="text-[#168E86]">2. Как выглядит</strong>
            <div>Цвет, детали, одежда</div>
          </div>
          <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]">
            <strong className="text-[#168E86]">3. Стиль</strong>
            <div>Казуальная 2.5D / мультяшная</div>
          </div>
          <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]">
            <strong className="text-[#168E86]">4. Расположение</strong>
            <div>Сбоку, по центру, свободная зона</div>
          </div>
          <div className="p-2 rounded-xl bg-white border border-[#DFE9E7]">
            <strong className="text-[#168E86]">5. Что убрать</strong>
            <div>Без текста, кнопок и рамок</div>
          </div>
        </div>
      </details>

      {/* Target selector */}
      <div className="flex flex-wrap gap-2">
        {availableTargets.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              soundFx.playClick();
              setTargetType(t);
            }}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
              targetType === t
                ? 'bg-[#20B5A7] text-white border-[#20B5A7]'
                : 'bg-white text-[#263D45] border-[#DFE9E7] hover:border-[#20B5A7]'
            }`}
          >
            {TARGET_LABELS[t]}
          </button>
        ))}
      </div>

      {/* Builder inputs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-[#263D45] mb-1.5">
            {targetType === 'background'
              ? 'Место действия (что на локации?)'
              : targetType === 'character'
                ? 'Кто герой и как он одет?'
                : 'Какой предмет создаём?'}
          </label>
          <input
            type="text"
            value={locationOrSubject}
            onChange={(e) => setLocationOrSubject(e.target.value)}
            placeholder={
              targetType === 'background'
                ? project.gameBrief.world || 'Например: древняя библиотека с фонарями'
                : targetType === 'character'
                  ? project.gameBrief.hero || 'Например: девочка-изобретатель с очками'
                  : project.gameBrief.item || 'Например: сияющий кристалл-компас'
            }
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#263D45] mb-1.5">
            Стиль картинки
          </label>
          <input
            type="text"
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#263D45] mb-1.5">
            Настроение и освещение
          </label>
          <input
            type="text"
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#263D45] mb-1.5">
            Важные детали (по желанию)
          </label>
          <input
            type="text"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Например: тёплый золотой свет, без мрачных теней"
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
          />
        </div>
      </div>

      {/* Assembled prompt + Copy & Save */}
      <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#263D45]">
            Готовый промпт (можно подправить вручную):
          </span>
          <span className="text-[11px] text-[#667D82]">
            {targetType === 'background'
              ? 'Формат 16:9 выбери отдельно в настройках генератора'
              : 'Формат 3:4 / квадрат задаётся отдельно в настройках генератора'}
          </span>
        </div>
        <textarea
          rows={4}
          value={finalPrompt}
          onChange={(e) => setFinalPrompt(e.target.value)}
          className="w-full p-3 rounded-xl border border-[#DFE9E7] bg-white text-xs sm:text-sm text-[#263D45] leading-relaxed"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#667D82] mb-1">
              Выбранный генератор (для журнала)
            </label>
            <select
              value={generatorService}
              onChange={(e) =>
                setGeneratorService(e.target.value as 'flow' | 'qwen' | 'dola')
              }
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#DFE9E7] bg-white text-xs font-semibold text-[#263D45]"
            >
              <option value="flow">Google Flow (наставник)</option>
              <option value="qwen">Qwen Image (альтернатива)</option>
              <option value="dola">Dola Chat (альтернатива)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#667D82] mb-1">
              Заметка к генерации
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Например: сгенерировано на 2-й попытке"
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#DFE9E7] bg-white text-xs text-[#263D45]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
          </button>

          <button
            type="button"
            onClick={handleSavePrompt}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#9679DD] hover:bg-[#7F62C9] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Сохранить промпт в проект</span>
          </button>

          {onMarkSkipped && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onMarkSkipped();
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                promptSkipped
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                  : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
              }`}
            >
              {promptSkipped && <Check className="w-4 h-4" />}
              <span>Я использую готового героя студии</span>
            </button>
          )}

          {savedNotice && (
            <span className="text-xs font-bold text-[#168E86] self-center">
              Сохранено в «Моя игра»!
            </span>
          )}
        </div>
      </div>

      {/* Where to generate card (Flow / Qwen / Dola) */}
      <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              Где создать изображение?
            </h3>
            <p className="text-xs text-[#667D82] mt-0.5">
              Сайт не запрашивает логин и пароль от генераторов. Генерацию запускает наставник, а готовый файл загружается на следующем шаге.
            </p>
          </div>
          <ShieldAlert className="w-5 h-5 text-[#F28C69] shrink-0" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <a
            href="https://labs.google/fx/tools/flow"
            target="_blank"
            rel="noopener noreferrer"
            className="p-3.5 rounded-2xl border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#DCF3EF] transition-colors flex flex-col justify-between gap-2"
          >
            <div>
              <div className="text-sm font-bold text-[#168E86] flex items-center justify-between gap-2">
                <span>Google Flow</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </div>
              <p className="text-[11px] text-[#263D45] mt-1">
                Основной сервис · запускает наставник (18+).
              </p>
            </div>
          </a>

          <a
            href="https://chat.qwen.ai/"
            target="_blank"
            rel="noopener noreferrer"
            className="p-3.5 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] transition-colors flex flex-col justify-between gap-2"
          >
            <div>
              <div className="text-sm font-bold text-[#263D45] flex items-center justify-between gap-2">
                <span>Qwen Chat</span>
                <ExternalLink className="w-4 h-4 shrink-0 text-[#667D82]" />
              </div>
              <p className="text-[11px] text-[#667D82] mt-1">
                Генерация 2D/3D спрайтов и фонов · под контролем наставника.
              </p>
            </div>
          </a>

          <a
            href="https://www.dola.com/chat/"
            target="_blank"
            rel="noopener noreferrer"
            className="p-3.5 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] transition-colors flex flex-col justify-between gap-2"
          >
            <div>
              <div className="text-sm font-bold text-[#263D45] flex items-center justify-between gap-2">
                <span>Dola Chat</span>
                <ExternalLink className="w-4 h-4 shrink-0 text-[#667D82]" />
              </div>
              <p className="text-[11px] text-[#667D82] mt-1">
                Запасной генератор при очереди в Flow.
              </p>
            </div>
          </a>

          <a
            href="https://www.photoroom.com/tools/background-remover"
            target="_blank"
            rel="noopener noreferrer"
            className="p-3.5 rounded-2xl border border-[#9679DD]/50 bg-[#F8F5FD] hover:border-[#9679DD] transition-colors flex flex-col justify-between gap-2"
          >
            <div>
              <div className="text-sm font-bold text-[#6E52B8] flex items-center justify-between gap-2">
                <span>PhotoRoom</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </div>
              <p className="text-[11px] text-[#43346D] mt-1">
                Удаление фона перед нарезкой листа поз 2×2.
              </p>
            </div>
          </a>
        </div>
      </div>

      {/* Saved prompts list */}
      {project.prompts.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#667D82]">
            Сохранённые промпты проекта ({project.prompts.length}):
          </div>
          <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
            {project.prompts.map((p) => (
              <div
                key={p.id}
                className="p-3 rounded-xl bg-white border border-[#DFE9E7] text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2 font-bold text-[#263D45]">
                  <span>{p.title}</span>
                  <span className="text-[11px] font-medium text-[#168E86]">
                    {p.generatorService.toUpperCase()} ·{' '}
                    {new Date(p.createdAt).toLocaleTimeString('ru-RU', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-[#667D82] line-clamp-2">{p.finalText}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
