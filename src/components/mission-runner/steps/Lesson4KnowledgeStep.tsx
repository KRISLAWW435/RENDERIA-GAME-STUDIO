import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  LESSON4_CHALLENGE_IDS,
  LESSON4_CHALLENGE_TOPICS,
  type Lesson4ChallengeId,
  evaluateLesson4KnowledgeSummary,
  getLesson4State,
  withLesson4State,
} from '../../../data/lesson4Config';
import type { Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';

interface Lesson4KnowledgeStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function Lesson4KnowledgeStep({
  project,
  onUpdateProject,
}: Lesson4KnowledgeStepProps) {
  const l4 = getLesson4State(project);
  const results = l4.knowledgeChallenges ?? {};
  const summary = evaluateLesson4KnowledgeSummary(l4);

  const [activeIdx, setActiveIdx] = useState<number>(() => {
    const firstUnsolved = LESSON4_CHALLENGE_IDS.findIndex((id) => !results[id]?.solved);
    return firstUnsolved === -1 ? 0 : firstUnsolved;
  });

  // Per-challenge interactive states
  const [ch1Pairs, setCh1Pairs] = useState<Record<string, string>>({});
  const [ch1SelectedPose, setCh1SelectedPose] = useState<string | null>(null);
  const [ch2BugsFound, setCh2BugsFound] = useState<string[]>([]);
  const [ch2Choice, setCh2Choice] = useState<string | null>(null);
  const [ch3Choice, setCh3Choice] = useState<string | null>(null);
  const [ch4Order, setCh4Order] = useState<Record<string, string>>({});
  const [ch4Choice, setCh4Choice] = useState<string | null>(null);
  const [ch5Pairs, setCh5Pairs] = useState<Record<string, string>>({});
  const [ch5SelectedSound, setCh5SelectedSound] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    kind: 'hint' | 'success';
    text: string;
  } | null>(null);

  const activeId: Lesson4ChallengeId = LESSON4_CHALLENGE_IDS[activeIdx];
  const isCurrentSolved = Boolean(results[activeId]?.solved);

  const recordAttempt = (id: Lesson4ChallengeId, correct: boolean, answerData?: unknown) => {
    if (correct) soundFx.playSuccess();
    else soundFx.playClick();
    onUpdateProject((prev) =>
      withLesson4State(prev, (prevL4) => {
        const prevMap = prevL4.knowledgeChallenges ?? {};
        const prevRec = prevMap[id];
        return {
          knowledgeChallenges: {
            ...prevMap,
            [id]: {
              solved: Boolean(prevRec?.solved || correct),
              attempts: (prevRec?.attempts ?? 0) + 1,
              neededHelp: Boolean(prevRec?.neededHelp || !correct),
              updatedAt: new Date().toISOString(),
              answerData,
            },
          },
        };
      }),
    );
  };

  const switchChallenge = (idx: number) => {
    soundFx.playClick();
    setActiveIdx(idx);
    setFeedback(null);
  };

  const markEmotion = feedback?.kind === 'success' || isCurrentSolved
    ? 'approved'
    : feedback?.kind === 'hint'
      ? 'thinking'
      : 'explaining';

  // Challenge 1: Hero pose matching (Idle vs Attack + Run + Jump)
  const checkCh1 = () => {
    const ok =
      ch1Pairs.idle === 'stand' &&
      ch1Pairs.run === 'move' &&
      ch1Pairs.jump === 'air' &&
      ch1Pairs.attack === 'hit';
    recordAttempt('ch1-hero', ok, ch1Pairs);
    setFeedback(
      ok
        ? {
            kind: 'success',
            text: 'Верно! Каждая поза показывает своё действие (Idle — стоит, Run — бежит, Jump — прыгает, Attack — атакует), и герой должен оставаться одним и тем же персонажем во всех позах.',
          }
        : {
            kind: 'hint',
            text: 'Подсказка Марка: проверь пары ещё раз! Idle — спокойная поза на месте, а Attack включается, когда ты нажимаешь кнопку удара или выстрела.',
          },
    );
  };

  // Challenge 2: Find the bug + flower situation
  const checkCh2 = () => {
    const foundBoth = ch2BugsFound.includes('flower-solid') && ch2BugsFound.includes('white-box');
    const ok = foundBoth && ch2Choice === 'decor-layer';
    recordAttempt('ch2-materials', ok, { ch2BugsFound, ch2Choice });
    if (!foundBoth) {
      setFeedback({
        kind: 'hint',
        text: 'Сначала найди 2 ошибки на мини-сцене: цветок, в который упирается герой, и спрайт с белым квадратом вместо прозрачного фона.',
      });
    } else if (ch2Choice !== 'decor-layer') {
      setFeedback({
        kind: 'hint',
        text: 'Подсказка: цветок не должен останавливать героя. Куда его нужно перенести, чтобы герой проходил мимо свободно?',
      });
    } else {
      setFeedback({
        kind: 'success',
        text: 'Точно! Украшения ставят на слой декора (герой проходит мимо), а у спрайтов обязательно должен быть прозрачный фон PNG, чтобы не было белых квадратов.',
      });
    }
  };

  // Challenge 3: World panorama visual choice
  const checkCh3 = (choice: string) => {
    setCh3Choice(choice);
    const ok = choice === 'wide-panorama';
    recordAttempt('ch3-world', ok, { choice });
    setFeedback(
      ok
        ? {
            kind: 'success',
            text: 'Отлично! Для длинного уровня нужна широкая панорама с правильными пропорциями — тогда фон плавно открывается до самого портала и не выглядит сплюснутым.',
          }
        : {
            kind: 'hint',
            text: 'Подумай: если сильно растянуть маленькую картинку, деревья и дома исказятся. А если оставить узкий фон, он оборвётся раньше портала. Выбери лучший вариант!',
          },
    );
  };

  // Challenge 4: Level roles + «Уровень 2 легче первого»
  const checkCh4 = () => {
    const orderOk =
      ch4Order.lvl1 === 'learn' &&
      ch4Order.lvl2 === 'challenge' &&
      ch4Order.lvl3 === 'boss';
    const ok = orderOk && ch4Choice === 'raise-challenge';
    recordAttempt('ch4-levels', ok, { ch4Order, ch4Choice });
    if (!orderOk) {
      setFeedback({
        kind: 'hint',
        text: 'Подбери роль для каждого уровня: сначала игрок учится, потом проходит испытание, а в финале встречает босса.',
      });
    } else if (ch4Choice !== 'raise-challenge') {
      setFeedback({
        kind: 'hint',
        text: 'Если второй уровень легче первого, игроку станет скучно! Подумай, как сделать переход между уровнями интересным.',
      });
    } else {
      setFeedback({
        kind: 'success',
        text: 'Молодец! Сложность растёт постепенно: обучение → испытание → финал. А каждый уровень обязательно проверяют в тесте на проходимость.',
      });
    }
  };

  // Challenge 5: Sound roles matching
  const checkCh5 = () => {
    const ok =
      ch5Pairs.music === 'mood' &&
      ch5Pairs.attack === 'hit-feedback' &&
      ch5Pairs.damage === 'hurt-feedback';
    recordAttempt('ch5-sound', ok, ch5Pairs);
    setFeedback(
      ok
        ? {
            kind: 'success',
            text: 'Супер! Музыка создаёт настроение, звук атаки подтверждает удар, а звук урона сразу предупреждает игрока, что он потерял здоровье.',
          }
        : {
            kind: 'hint',
            text: 'Ситуация: игрок не понимает, что получил урон! Какой именно короткий звук помогает ему мгновенно это заметить?',
          },
    );
  };

  const assignCh1 = (meaning: string) => {
    if (!ch1SelectedPose) return;
    soundFx.playClick();
    setCh1Pairs((prev) => ({ ...prev, [ch1SelectedPose]: meaning }));
    setCh1SelectedPose(null);
  };

  const assignCh5 = (meaning: string) => {
    if (!ch5SelectedSound) return;
    soundFx.playClick();
    setCh5Pairs((prev) => ({ ...prev, [ch5SelectedSound]: meaning }));
    setCh5SelectedSound(null);
  };

  const meaningLabelsCh1: Record<string, string> = {
    stand: 'Стоит на месте и ждёт',
    move: 'Бежит вперёд по платформе',
    air: 'Подпрыгивает в воздух',
    hit: 'Наносит удар или стреляет',
  };

  const meaningLabelsCh5: Record<string, string> = {
    mood: 'Создаёт настроение всей игры',
    'hit-feedback': 'Сообщает, что герой атаковал',
    'hurt-feedback': 'Решает проблему «игрок не понял, что получил урон»',
  };

  return (
    <div className="space-y-5" data-testid="lesson4-knowledge-step">
      {/* Challenge Stepper */}
      <div className="flex flex-wrap items-center gap-2">
        {LESSON4_CHALLENGE_IDS.map((id, idx) => {
          const solved = Boolean(results[id]?.solved);
          const active = idx === activeIdx;
          return (
            <button
              key={id}
              type="button"
              data-testid={`l4-challenge-tab-${idx + 1}`}
              onClick={() => switchChallenge(idx)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#20B5A7] border-[#168E86] text-white'
                  : solved
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                    : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
              }`}
            >
              {solved && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {idx + 1}. {LESSON4_CHALLENGE_TOPICS[id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Challenge Arena */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/30 overflow-hidden shrink-0">
            <SpriteImage
              spriteKey={getMarkSpriteKey(markEmotion)}
              alt="Марк"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="space-y-1 flex-1 min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#168E86]">
              Испытание {activeIdx + 1} из 5 · {LESSON4_CHALLENGE_TOPICS[activeId]}
            </div>
            {activeId === 'ch1-hero' && (
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                Соедини каждую позу героя с её действием!
              </h3>
            )}
            {activeId === 'ch2-materials' && (
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                Найди 2 ошибки на сцене и исправь ситуацию с цветком!
              </h3>
            )}
            {activeId === 'ch3-world' && (
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                Ситуация: «Фон закончился раньше, чем герой добежал до портала»
              </h3>
            )}
            {activeId === 'ch4-levels' && (
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                Расставь роли уровней и помоги, если «Уровень 2 оказался легче первого»
              </h3>
            )}
            {activeId === 'ch5-sound' && (
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                Подбери правильную роль для каждого звука!
              </h3>
            )}
          </div>
        </div>

        {/* Challenge 1 Content */}
        {activeId === 'ch1-hero' && (
          <div className="space-y-4">
            <p className="text-xs text-[#4C656C]">
              Нажми на карточку позы слева, а затем на её описание справа.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2">
                {[
                  { id: 'idle', label: 'Idle (покой)' },
                  { id: 'run', label: 'Run (бег)' },
                  { id: 'jump', label: 'Jump (прыжок)' },
                  { id: 'attack', label: 'Attack (атака)' },
                ].map((pose) => {
                  const selected = ch1SelectedPose === pose.id;
                  const paired = ch1Pairs[pose.id];
                  return (
                    <button
                      key={pose.id}
                      type="button"
                      onClick={() => setCh1SelectedPose(pose.id)}
                      className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'bg-[#20B5A7] border-[#168E86] text-white'
                          : paired
                            ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      <span>{pose.label}</span>
                      {paired && (
                        <span className="text-[10px] font-bold opacity-85 truncate max-w-[160px]">
                          → {meaningLabelsCh1[paired]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-2">
                {(['hit', 'stand', 'air', 'move'] as const).map((meaning) => (
                  <button
                    key={meaning}
                    type="button"
                    onClick={() => assignCh1(meaning)}
                    disabled={!ch1SelectedPose}
                    className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                      ch1SelectedPose
                        ? 'bg-[#FFFDF4] border-[#F3C54A] text-[#263D45] hover:bg-[#FFF9E8]'
                        : 'bg-white border-[#DFE9E7] text-[#5B737B] opacity-75 cursor-not-allowed'
                    }`}
                  >
                    {meaningLabelsCh1[meaning]}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={checkCh1}
              className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs"
            >
              Проверить ответ
            </button>
          </div>
        )}

        {/* Challenge 2 Content */}
        {activeId === 'ch2-materials' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-gradient-to-b from-[#DFF4FA] to-[#F4FBF9] border border-[#BCE6E0] p-4 space-y-3">
              <div className="text-xs font-extrabold text-[#116E67]">
                Нажми на 2 ошибки на этой игровой сцене ({ch2BugsFound.length}/2):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setCh2BugsFound((p) => (p.includes('flower-solid') ? p : [...p, 'flower-solid']))}
                  className={`rounded-2xl border p-3.5 text-left cursor-pointer ${
                    ch2BugsFound.includes('flower-solid')
                      ? 'bg-[#EAF8F6] border-[#20B5A7]'
                      : 'bg-white border-[#DFE9E7] hover:border-[#F28C69]'
                  }`}
                >
                  <div className="text-xl mb-1">🌸🧱</div>
                  <div className="text-xs font-extrabold text-[#263D45]">Цветок на слое стен</div>
                  <div className="text-[11px] text-[#5B737B]">Герой врезается в него и не может пройти</div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFeedback({
                      kind: 'hint',
                      text: 'Каменная платформа под ногами героя — это правильно! Поищи то, что мешает игре или выглядит неаккуратно.',
                    })
                  }
                  className="rounded-2xl border bg-white border-[#DFE9E7] p-3.5 text-left cursor-pointer hover:border-[#F3C54A]"
                >
                  <div className="text-xl mb-1">🟩🏃</div>
                  <div className="text-xs font-extrabold text-[#263D45]">Платформа под героем</div>
                  <div className="text-[11px] text-[#5B737B]">Герой уверенно стоит на ней</div>
                </button>
                <button
                  type="button"
                  onClick={() => setCh2BugsFound((p) => (p.includes('white-box') ? p : [...p, 'white-box']))}
                  className={`rounded-2xl border p-3.5 text-left cursor-pointer ${
                    ch2BugsFound.includes('white-box')
                      ? 'bg-[#EAF8F6] border-[#20B5A7]'
                      : 'bg-white border-[#DFE9E7] hover:border-[#F28C69]'
                  }`}
                >
                  <div className="text-xl mb-1">⬜⭐</div>
                  <div className="text-xs font-extrabold text-[#263D45]">Монетка в белом квадрате</div>
                  <div className="text-[11px] text-[#5B737B]">Непрозрачный фон вокруг предмета</div>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#263D45]">
                Герой упирается в цветок. Что нужно исправить?
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'delete-hero', label: 'Удалить героя с уровня' },
                  { id: 'decor-layer', label: 'Перенести цветок на слой декора' },
                  { id: 'make-hazard', label: 'Сделать цветок опасной ловушкой' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCh2Choice(opt.id)}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                      ch2Choice === opt.id
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={checkCh2}
              className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs"
            >
              Проверить ответ
            </button>
          </div>
        )}

        {/* Challenge 3 Content */}
        {activeId === 'ch3-world' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                id: 'stretch',
                title: 'Сильно растянуть квадрат',
                desc: 'Картинка сплюснется, деревья и горы станут неестественными.',
                visual: 'bg-gradient-to-r from-[#DCE7E5] via-[#C3D6D2] to-[#DCE7E5] tracking-[0.4em]',
                tag: 'Искажение',
              },
              {
                id: 'wide-panorama',
                title: 'Сделать широкую панораму',
                desc: 'Пейзаж сохраняет пропорции и плавно тянется от старта до портала.',
                visual: 'bg-gradient-to-r from-[#BCE8E2] via-[#DFF6F2] to-[#FFEFC7]',
                tag: 'Широкий мир',
              },
              {
                id: 'leave-gap',
                title: 'Оставить пустой обрыв фона',
                desc: 'В конце уровня герой будет бежать на пустом однотонном экране.',
                visual: 'bg-gradient-to-r from-[#BCE8E2] from-40% to-[#F1F5F4] to-40%',
                tag: 'Обрыв',
              },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => checkCh3(opt.id)}
                className={`rounded-2xl border p-4 text-left space-y-2.5 cursor-pointer transition-colors ${
                  ch3Choice === opt.id
                    ? opt.id === 'wide-panorama'
                      ? 'bg-[#EAF8F6] border-[#20B5A7]'
                      : 'bg-[#FFF9E8] border-[#F3C54A]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]/50'
                }`}
              >
                <div className={`h-14 rounded-xl border border-black/5 flex items-center justify-center text-[11px] font-extrabold text-[#263D45]/75 ${opt.visual}`}>
                  {opt.tag}
                </div>
                <div className="text-xs font-display font-extrabold text-[#263D45]">{opt.title}</div>
                <p className="text-[11px] text-[#5B737B] leading-snug">{opt.desc}</p>
              </button>
            ))}
          </div>
        )}

        {/* Challenge 4 Content */}
        {activeId === 'ch4-levels' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { key: 'lvl1', title: 'Уровень 1' },
                { key: 'lvl2', title: 'Уровень 2' },
                { key: 'lvl3', title: 'Уровень 3' },
              ].map((lvl) => (
                <div key={lvl.key} className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-3.5 space-y-2">
                  <div className="text-xs font-display font-extrabold text-[#263D45]">{lvl.title}</div>
                  <select
                    value={ch4Order[lvl.key] || ''}
                    onChange={(e) => setCh4Order((p) => ({ ...p, [lvl.key]: e.target.value }))}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45]"
                  >
                    <option value="">Выбери роль...</option>
                    <option value="boss">Финал с боссом</option>
                    <option value="learn">Обучение и первые шаги</option>
                    <option value="challenge">Новые испытания</option>
                  </select>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#263D45]">
                Второй уровень оказался легче первого. Как лучше поступить?
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'ignore', label: 'Ничего не менять — пусть будет проще' },
                  { id: 'raise-challenge', label: 'Добавить интересное испытание и проверить проходимость' },
                  { id: 'remove-portal', label: 'Убрать финишный портал' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCh4Choice(opt.id)}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                      ch4Choice === opt.id
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={checkCh4}
              className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs"
            >
              Проверить ответ
            </button>
          </div>
        )}

        {/* Challenge 5 Content */}
        {activeId === 'ch5-sound' && (
          <div className="space-y-4">
            <p className="text-xs text-[#4C656C]">
              Нажми на звук слева, затем на его задачу справа.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2">
                {[
                  { id: 'music', label: '🎵 Фоновая музыка' },
                  { id: 'attack', label: '⚔️ Звук атаки' },
                  { id: 'damage', label: '🛡️ Звук получения урона' },
                ].map((s) => {
                  const selected = ch5SelectedSound === s.id;
                  const paired = ch5Pairs[s.id];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setCh5SelectedSound(s.id)}
                      className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'bg-[#20B5A7] border-[#168E86] text-white'
                          : paired
                            ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      <span>{s.label}</span>
                      {paired && (
                        <span className="text-[10px] font-bold opacity-85 truncate max-w-[150px]">
                          → выбрано
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-2">
                {(['hurt-feedback', 'mood', 'hit-feedback'] as const).map((meaning) => (
                  <button
                    key={meaning}
                    type="button"
                    onClick={() => assignCh5(meaning)}
                    disabled={!ch5SelectedSound}
                    className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                      ch5SelectedSound
                        ? 'bg-[#FFFDF4] border-[#F3C54A] text-[#263D45] hover:bg-[#FFF9E8]'
                        : 'bg-white border-[#DFE9E7] text-[#5B737B] opacity-75 cursor-not-allowed'
                    }`}
                  >
                    {meaningLabelsCh5[meaning]}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={checkCh5}
              className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs"
            >
              Проверить ответ
            </button>
          </div>
        )}

        {/* Mark Feedback Banner */}
        {feedback && (
          <div
            className={`rounded-2xl border p-4 flex items-start justify-between gap-3 ${
              feedback.kind === 'success'
                ? 'bg-[#EAF8F6] border-[#20B5A7]/60 text-[#116E67]'
                : 'bg-[#FFFDF4] border-[#F3C54A] text-[#6E5109]'
            }`}
          >
            <div className="flex items-start gap-2 text-xs font-bold leading-relaxed">
              {feedback.kind === 'success' ? (
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#20B5A7]" />
              ) : (
                <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
              )}
              <span>{feedback.text}</span>
            </div>
            {feedback.kind === 'success' && activeIdx < LESSON4_CHALLENGE_IDS.length - 1 && (
              <button
                type="button"
                onClick={() => switchChallenge(activeIdx + 1)}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>Дальше</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </section>

      {/* Summary Progress Card */}
      <section className="rounded-3xl bg-[#F8FBFA] border border-[#DFE9E7] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#D97706]" />
          <h4 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
            Твои результаты в игре с Марком
          </h4>
        </div>
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl bg-white border border-[#DFE9E7] p-3">
            <div className="text-lg font-display font-extrabold text-[#116E67] tabular-nums">
              {summary.completed}/{summary.total}
            </div>
            <div className="text-[11px] font-bold text-[#5B737B]">Выполнено</div>
          </div>
          <div className="rounded-2xl bg-white border border-[#DFE9E7] p-3">
            <div className="text-lg font-display font-extrabold text-[#20B5A7] tabular-nums">
              {summary.firstTry}
            </div>
            <div className="text-[11px] font-bold text-[#5B737B]">С первой попытки</div>
          </div>
          <div className="rounded-2xl bg-white border border-[#DFE9E7] p-3">
            <div className="text-lg font-display font-extrabold text-[#6E52B8] tabular-nums">
              {summary.neededHelp}
            </div>
            <div className="text-[11px] font-bold text-[#5B737B]">С подсказкой</div>
          </div>
        </div>
        {summary.masteredTopics.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {summary.masteredTopics.map((topic) => (
              <span
                key={topic}
                className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] text-[#116E67] text-[11px] font-bold"
              >
                ✓ {topic}
              </span>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
