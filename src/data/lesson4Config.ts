import type {
  Lesson4CourseFeedback,
  Lesson4LevelTestRecord,
  Lesson4ProgressState,
  Project,
} from '../types/project';
import { awardCoinsIdempotent, unlockAchievementOnce } from '../storage/projectFactory';
import { LESSON4_REWARD } from './rewardsConfig';
import { getProjectDisplayTitle } from '../utils/projectStatus';
import { getAllProjectBlobs } from '../storage/indexeddb';

export const LESSON4_MISSION_ID = 'mission-04' as const;

export const LESSON4_TITLE = 'Финальная мастерская: собери, проверь и выпусти свою игру!';

export const LESSON4_INTRO_TEXT = [
  'Ты уже придумал героя, создал игровой мир, построил уровни и научил героя новым способностям. Теперь пришло время собрать всё вместе!',
  'Сегодня ты станешь тестировщиком, звукорежиссёром и создателем собственной видеоигры. Проверишь, можно ли пройти твои уровни, добавишь музыку и звуки, найдёшь и исправишь ошибки, а затем подготовишь игру к выпуску.',
] as const;

export const LESSON4_SOUND_QUOTE =
  'Музыка создаёт настроение игры, голос помогает рассказать историю, а короткие звуки сообщают игроку, что произошло: герой атаковал или получил урон.';

export const LESSON4_TROUBLESHOOTING_TIPS = [
  'Вернись в редактор уровня и посмотри на место, где герой застрял или проиграл.',
  'Проверь расположение платформ — нет ли слишком узких или оборванных участков.',
  'Проверь высоту и длину прыжков: герой должен уверенно долетать до следующей платформы.',
  'Проверь препятствия и врагов — оставь игроку пространство для манёвра и реакции.',
  'Добавь чекпоинт (флажок сохранения) в середине длинного маршрута, если его ещё нет.',
  'Проверь, можно ли реально добраться до финишного портала, и запусти тест ещё раз.',
] as const;

export const LESSON4_CHALLENGE_IDS = [
  'ch1-hero',
  'ch2-materials',
  'ch3-world',
  'ch4-levels',
  'ch5-sound',
] as const;

export type Lesson4ChallengeId = (typeof LESSON4_CHALLENGE_IDS)[number];

export const LESSON4_CHALLENGE_TOPICS: Record<Lesson4ChallengeId, string> = {
  'ch1-hero': 'Герой и позы',
  'ch2-materials': 'Игровые материалы и слои',
  'ch3-world': 'Игровой мир и панорама',
  'ch4-levels': 'Уровни и сложность',
  'ch5-sound': 'Игровой звук',
};

export interface Lesson4RatingQuestion {
  key: keyof Pick<
    Lesson4CourseFeedback,
    'enjoyedCreating' | 'tasksClear' | 'editorConvenient' | 'aiInteresting' | 'gameDifficulty'
  >;
  label: string;
}

export const LESSON4_RATING_QUESTIONS: Lesson4RatingQuestion[] = [
  { key: 'enjoyedCreating', label: 'Насколько тебе понравилось создавать свою игру?' },
  { key: 'tasksClear', label: 'Насколько понятными были задания?' },
  { key: 'editorConvenient', label: 'Насколько удобным был редактор?' },
  { key: 'aiInteresting', label: 'Насколько интересно было работать с ИИ?' },
  { key: 'gameDifficulty', label: 'Насколько тебе понравилась твоя готовая игра?' },
];

export const LESSON4_LIKED_MOST_OPTIONS = [
  'Придумывать героя',
  'Создавать анимацию',
  'Рисовать / генерировать предметы',
  'Делать фон',
  'Строить уровни',
  'Создавать босса',
  'Добавлять музыку и звуки',
  'Тестировать игру',
] as const;

export const LESSON4_HARDEST_PART_OPTIONS = [
  'Делать героя',
  'Настраивать атаку',
  'Убирать фон у картинок',
  'Строить платформы',
  'Делать уровень проходимым',
  'Добавлять звук',
  'Исправлять ошибки',
  'Ничего не было сложным',
] as const;

export const LESSON4_MOOD_OPTIONS = [
  { id: 'want-more', emoji: '🚀', label: 'Хочу сделать ещё одну игру!' },
  { id: 'want-improve', emoji: '🛠️', label: 'Хочу улучшить эту игру' },
  { id: 'proud-done', emoji: '🏆', label: 'Мне понравилось, но я уже закончил(а)' },
  { id: 'hard-but-fun', emoji: '💪', label: 'Было сложно, но интересно' },
  { id: 'need-help', emoji: '🤝', label: 'Было сложновато, хотелось бы больше подсказок' },
] as const;

export const LESSON4_FEEDBACK_MOOD_LABELS: Record<string, string> = Object.fromEntries(
  LESSON4_MOOD_OPTIONS.map((o) => [o.id, `${o.emoji} ${o.label}`]),
);

export function getLesson4State(project: Project): Lesson4ProgressState {
  return project.missions?.[LESSON4_MISSION_ID]?.lesson4 ?? {};
}

export function withLesson4State(
  project: Project,
  patch:
    | Partial<Lesson4ProgressState>
    | ((prev: Lesson4ProgressState) => Partial<Lesson4ProgressState>),
): Project {
  const prevMission = project.missions?.[LESSON4_MISSION_ID] ?? {
    missionId: LESSON4_MISSION_ID,
    status: 'in_progress' as const,
    steps: {},
  };
  const prevL4 = prevMission.lesson4 ?? {};
  const delta = typeof patch === 'function' ? patch(prevL4) : patch;
  const nextL4: Lesson4ProgressState = { ...prevL4, ...delta };
  return {
    ...project,
    missions: {
      ...project.missions,
      [LESSON4_MISSION_ID]: {
        ...prevMission,
        status: prevMission.status === 'locked' ? 'in_progress' : prevMission.status,
        lesson4: nextL4,
      },
    },
  };
}

export function updateLevelTestRecord(
  prev: Lesson4LevelTestRecord | undefined,
  outcome: 'passed' | 'failed' | 'exited',
): Lesson4LevelTestRecord {
  const now = new Date().toISOString();
  const attempts = (prev?.attempts ?? 0) + 1;
  if (outcome === 'passed') {
    return {
      passed: true,
      attempts,
      failedAttempts: prev?.failedAttempts ?? 0,
      lastPassedAt: now,
      lastPlayedAt: now,
      lastOutcome: 'passed',
      editedSincePass: false,
    };
  }
  return {
    passed: Boolean(prev?.passed),
    attempts,
    failedAttempts: (prev?.failedAttempts ?? 0) + (outcome === 'failed' ? 1 : 0),
    ...(prev?.lastPassedAt ? { lastPassedAt: prev.lastPassedAt } : {}),
    lastPlayedAt: now,
    lastOutcome: outcome,
    ...(prev?.editedSincePass ? { editedSincePass: true } : {}),
  };
}

export interface Lesson4KnowledgeSummary {
  total: number;
  completed: number;
  firstTry: number;
  neededHelp: number;
  allSolved: boolean;
  masteredTopics: string[];
  reviewTopics: string[];
}

export function evaluateLesson4KnowledgeSummary(
  l4: Lesson4ProgressState,
): Lesson4KnowledgeSummary {
  const results = l4.knowledgeChallenges ?? {};
  let completed = 0;
  let firstTry = 0;
  let neededHelp = 0;
  const masteredTopics: string[] = [];
  const reviewTopics: string[] = [];

  for (const id of LESSON4_CHALLENGE_IDS) {
    const rec = results[id];
    if (rec?.solved) {
      completed += 1;
      masteredTopics.push(LESSON4_CHALLENGE_TOPICS[id]);
      if (rec.neededHelp || rec.attempts > 1) {
        neededHelp += 1;
        reviewTopics.push(LESSON4_CHALLENGE_TOPICS[id]);
      } else {
        firstTry += 1;
      }
    }
  }

  return {
    total: LESSON4_CHALLENGE_IDS.length,
    completed,
    firstTry,
    neededHelp,
    allSolved: completed === LESSON4_CHALLENGE_IDS.length,
    masteredTopics,
    reviewTopics,
  };
}

export interface Lesson4PreReleaseCheckItem {
  id: string;
  label: string;
  status: 'ok' | 'error' | 'info';
  required: boolean;
  detail: string;
  fixStepId?: string;
}

export interface Lesson4PreReleaseReport {
  items: Lesson4PreReleaseCheckItem[];
  blockingErrors: Lesson4PreReleaseCheckItem[];
  allRequiredOk: boolean;
}

function collectProjectBlobRefs(project: Project): string[] {
  const refs = new Set<string>();
  const add = (val?: string | null) => {
    if (typeof val === 'string' && val.startsWith('blob:') && val.length > 5) {
      refs.add(val.slice(5));
    }
  };
  const rg = project.runnerGame;
  add(rg.startScreen?.backgroundRef);
  add(rg.startScreen?.startScreenArtworkRef);
  add(rg.introStory?.backgroundAssetId);
  if (rg.introStory?.enabled && rg.introStory?.voiceEnabled) {
    add(rg.introStory.audioAssetId);
  }
  const poses = rg.character?.poses;
  if (poses) {
    Object.values(poses).forEach((r) => add(r));
  }
  add(rg.character?.gameplay?.projectileSpriteRef);
  add(rg.audio?.menuMusicId);
  add(rg.audio?.gameplayMusicId);
  if (rg.audio?.sfxPresets) {
    Object.values(rg.audio.sfxPresets).forEach((r) => add(r));
  }
  for (const lvl of rg.levels || []) {
    add(lvl.backgroundRef);
    lvl.obstacleRefs?.forEach((r) => add(r));
    lvl.collectibleRefs?.forEach((r) => add(r));
    lvl.enemyRefs?.forEach((r) => add(r));
    lvl.tilemap?.cells?.forEach((c) => add(c.ref));
    lvl.tilemap?.decorCells?.forEach((c) => add(c.ref));
  }
  return Array.from(refs);
}

export function runLesson4PreReleaseCheck(
  project: Project,
  existingBlobIds?: Set<string>,
): Lesson4PreReleaseReport {
  const l4 = getLesson4State(project);
  const rg = project.runnerGame;
  const levels = rg.levels || [];
  const items: Lesson4PreReleaseCheckItem[] = [];

  const title = getProjectDisplayTitle(project);
  const hasMenu = Boolean(title && title !== 'Новая игра' && rg.startScreen);
  items.push({
    id: 'menu',
    label: 'Главное меню',
    status: rg.startScreen ? 'ok' : 'error',
    required: true,
    detail: hasMenu ? `Экран «${title}» готов к запуску.` : 'Стартовый экран настроен со стандартным заголовком.',
  });

  const intro = rg.introStory;
  const introEnabled = Boolean(intro?.enabled);
  const introHasText = Boolean(intro?.text?.trim());
  items.push({
    id: 'intro-story',
    label: 'Вступительная история',
    status: introEnabled && !introHasText ? 'info' : 'ok',
    required: false,
    detail: introEnabled
      ? introHasText
        ? intro?.audioAssetId && intro?.voiceEnabled
          ? 'Включена, есть текст и голосовая озвучка.'
          : 'Включена, есть текст (озвучка не обязательна).'
        : 'Включена, но текст пустой — можно добавить или отключить в разделе звука.'
      : 'Отключена — игра сразу перейдёт к Уровню 1.',
    fixStepId: 'm4-s4-sound',
  });

  const hasHero = Boolean(rg.character?.presetId || rg.character?.poses?.idle || rg.character?.poses?.runA);
  items.push({
    id: 'hero',
    label: 'Герой и управление',
    status: hasHero ? 'ok' : 'error',
    required: true,
    detail: hasHero
      ? `Герой «${rg.character?.name || 'Герой'}» готов, управление подключено.`
      : 'Не выбран главный герой игры.',
  });

  const lvl1 = levels[0];
  items.push({
    id: 'level-1',
    label: 'Уровень 1',
    status: lvl1 ? 'ok' : 'error',
    required: true,
    detail: lvl1 ? `«${lvl1.name || 'Уровень 1'}» присутствует в проекте.` : 'Уровень 1 отсутствует.',
    fixStepId: 'm4-s2-playtest',
  });

  const l1Passed = Boolean(l4.level1Test?.passed);
  items.push({
    id: 'level-1-pass',
    label: 'Уровень 1 пройден в тесте',
    status: l1Passed ? 'ok' : 'error',
    required: true,
    detail: l1Passed
      ? l4.level1Test?.editedSincePass
        ? 'Пройден ранее, но после этого редактировался — советуем проверить ещё раз.'
        : 'Подтверждено реальное прохождение до финиша.'
      : 'Нужно запустить Уровень 1 и дойти до финиша.',
    fixStepId: 'm4-s2-playtest',
  });

  const lvl2 = levels[1];
  items.push({
    id: 'level-2',
    label: 'Уровень 2',
    status: lvl2 ? 'ok' : 'error',
    required: true,
    detail: lvl2 ? `«${lvl2.name || 'Уровень 2'}» присутствует в проекте.` : 'Уровень 2 отсутствует — открой Шаг 2, чтобы создать его.',
    fixStepId: 'm4-s2-playtest',
  });

  const l2Passed = Boolean(l4.level2Test?.passed);
  items.push({
    id: 'level-2-pass',
    label: 'Уровень 2 пройден в тесте',
    status: l2Passed ? 'ok' : 'error',
    required: true,
    detail: l2Passed
      ? l4.level2Test?.editedSincePass
        ? 'Пройден ранее, но после этого редактировался — советуем проверить ещё раз.'
        : 'Подтверждено реальное прохождение до финиша.'
      : 'Нужно запустить Уровень 2 и дойти до финиша.',
    fixStepId: 'm4-s2-playtest',
  });

  const lvl3 = levels[2];
  items.push({
    id: 'level-3',
    label: 'Уровень 3 с боссом (дополнительно)',
    status: lvl3 ? 'ok' : 'info',
    required: false,
    detail: lvl3
      ? l4.level3Test?.passed
        ? `«${lvl3.name || 'Уровень 3'}» добавлен и пройден в тесте!`
        : `«${lvl3.name || 'Уровень 3'}» добавлен (прохождение не обязательно для выпуска).`
      : 'Не создан — это дополнительный шаг, на выпуск не влияет.',
    fixStepId: 'm4-s3-boss-level',
  });

  const knowledge = evaluateLesson4KnowledgeSummary(l4);
  items.push({
    id: 'knowledge',
    label: 'Игровая проверка знаний',
    status: knowledge.allSolved ? 'ok' : 'error',
    required: true,
    detail: knowledge.allSolved
      ? `Все ${knowledge.total} испытаний Марка пройдены.`
      : `Пройдено ${knowledge.completed} из ${knowledge.total} испытаний.`,
    fixStepId: 'm4-s5-knowledge',
  });

  const audioEnabled = rg.audio?.enabled !== false;
  const hasVoice = Boolean(intro?.voiceEnabled && intro?.audioAssetId);
  items.push({
    id: 'audio',
    label: 'Музыка, звуки и озвучка',
    status: 'ok',
    required: false,
    detail: audioEnabled
      ? `Музыка подключена (${rg.audio?.menuMusicId === rg.audio?.gameplayMusicId ? '1 трек на всю игру' : '2 трека'}), озвучка: ${hasVoice ? 'есть' : 'нет (доп.)'}.`
      : 'Звук отключён в настройках (это допустимо).',
    fixStepId: 'm4-s4-sound',
  });

  if (existingBlobIds) {
    const referenced = collectProjectBlobRefs(project);
    const missing = referenced.filter((id) => !existingBlobIds.has(id));
    items.push({
      id: 'assets-blobs',
      label: 'Сохранённые файлы и материалы',
      status: missing.length === 0 ? 'ok' : 'error',
      required: true,
      detail:
        missing.length === 0
          ? referenced.length > 0
            ? `Все ${referenced.length} пользовательских файлов найдены в хранилище.`
            : 'Используются встроенные материалы студии — все доступны.'
          : `Не найдено файлов: ${missing.length}. Замени их в редакторе или в разделе звука.`,
      fixStepId: 'm4-s4-sound',
    });
  } else {
    items.push({
      id: 'assets-blobs',
      label: 'Подключённые материалы',
      status: 'ok',
      required: false,
      detail: 'Открой Шаг 6 и нажми «Проверить файлы», чтобы выполнить полную сверку хранилища.',
    });
  }

  const hasTransitions = levels.length >= 2 && Boolean(lvl1 && lvl2);
  items.push({
    id: 'transitions',
    label: 'Переходы между экранами и уровнями',
    status: hasTransitions ? 'ok' : 'error',
    required: true,
    detail: hasTransitions
      ? `Цепочка: Меню${introEnabled ? ' → История' : ''} → Ур. 1 → Ур. 2${lvl3 ? ' → Ур. 3' : ''} → Победа.`
      : 'Нужны минимум Уровень 1 и Уровень 2 для последовательного прохождения.',
    fixStepId: 'm4-s2-playtest',
  });

  const blockingErrors = items.filter((i) => i.required && i.status === 'error');
  return {
    items,
    blockingErrors,
    allRequiredOk: blockingErrors.length === 0,
  };
}

export async function loadProjectBlobIdSet(projectId: string): Promise<Set<string>> {
  const blobs = await getAllProjectBlobs(projectId);
  return new Set(blobs.map((b) => b.assetId));
}

export interface Lesson4RewardEligibility {
  level1Passed: boolean;
  level2Passed: boolean;
  knowledgeDone: boolean;
  releaseReady: boolean;
  exportReady: boolean;
  eligible: boolean;
  alreadyClaimed: boolean;
  missing: string[];
}

export function evaluateLesson4RewardEligibility(project: Project): Lesson4RewardEligibility {
  const l4 = getLesson4State(project);
  const level1Passed = Boolean(l4.level1Test?.passed);
  const level2Passed = Boolean(l4.level2Test?.passed);
  const knowledgeDone = evaluateLesson4KnowledgeSummary(l4).allSolved;
  const precheck = runLesson4PreReleaseCheck(project);
  const releaseReady = precheck.allRequiredOk;
  const exportReady = Boolean(project.lastHtmlExportAt || l4.htmlPreviewChecked);
  const alreadyClaimed = Boolean(
    l4.rewardClaimedAt ||
      project.coins.transactions.some((tx) => tx.idempotencyKey === LESSON4_REWARD.id),
  );

  const missing: string[] = [];
  if (!level1Passed) missing.push('Пройти Уровень 1 до финиша (Шаг 2)');
  if (!level2Passed) missing.push('Пройти Уровень 2 до финиша (Шаг 2)');
  if (!knowledgeDone) missing.push('Пройти 5 игровых испытаний Марка (Шаг 5)');
  if (!exportReady) missing.push('Собрать или скачать финальную HTML-игру (Шаг 6)');
  else if (!releaseReady) missing.push('Устранить ошибки предрелизной проверки (Шаг 6)');

  return {
    level1Passed,
    level2Passed,
    knowledgeDone,
    releaseReady,
    exportReady,
    eligible: level1Passed && level2Passed && knowledgeDone && releaseReady && exportReady,
    alreadyClaimed,
    missing,
  };
}

export function awardLesson4CompletionReward(project: Project): {
  project: Project;
  awardedNow: boolean;
} {
  const eligibility = evaluateLesson4RewardEligibility(project);
  if (!eligibility.eligible) {
    return { project, awardedNow: false };
  }

  const now = new Date().toISOString();
  const prevBalance = project.coins.balance;
  const nextCoins = awardCoinsIdempotent(
    project.coins,
    LESSON4_REWARD.amount,
    LESSON4_REWARD.reason,
    LESSON4_REWARD.id,
    LESSON4_MISSION_ID,
    'm4-s7-reflection',
  );
  const awardedNow = nextCoins.balance > prevBalance;

  const nextAchievements = unlockAchievementOnce(
    unlockAchievementOnce(project.achievements, 'tester', LESSON4_MISSION_ID),
    'release',
    LESSON4_MISSION_ID,
  );

  const hasCp06 = project.checkpoints.some((c) => c.checkpointId === 'CP06');
  const nextCheckpoints = hasCp06
    ? project.checkpoints
    : [
        ...project.checkpoints,
        {
          checkpointId: 'CP06',
          label: 'Финальный релиз игры (Урок 4)',
          missionId: LESSON4_MISSION_ID,
          createdAt: now,
        },
      ];

  const prevMission = project.missions?.[LESSON4_MISSION_ID] ?? {
    missionId: LESSON4_MISSION_ID,
    status: 'in_progress' as const,
    steps: {},
  };
  const prevL4 = prevMission.lesson4 ?? {};
  const prevStep = prevMission.steps?.['m4-s7-reflection'];

  const updated: Project = {
    ...project,
    coins: nextCoins,
    achievements: nextAchievements,
    checkpoints: nextCheckpoints,
    missions: {
      ...project.missions,
      [LESSON4_MISSION_ID]: {
        ...prevMission,
        status: 'completed',
        completedAt: prevMission.completedAt || now,
        lesson4: {
          ...prevL4,
          rewardClaimedAt: prevL4.rewardClaimedAt || now,
          completedAt: prevL4.completedAt || now,
        },
        steps: {
          ...prevMission.steps,
          'm4-s7-reflection': {
            stepId: 'm4-s7-reflection',
            status: prevStep?.status === 'approved' ? 'approved' : 'self_checked',
            completedChecklist: prevStep?.completedChecklist ?? [],
            interactionData: {
              ...(prevStep?.interactionData ?? {}),
              rewardClaimedAt: prevL4.rewardClaimedAt || now,
            },
            updatedAt: now,
          },
        },
      },
    },
  };

  return { project: updated, awardedNow };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateRu(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ru-RU');
  } catch {
    return iso;
  }
}

export function buildLesson4StudentReportText(project: Project): string {
  const l4 = getLesson4State(project);
  const knowledge = evaluateLesson4KnowledgeSummary(l4);
  const fb = l4.feedback;
  const student = `${project.studentFirstName || ''} ${project.studentLastName || ''}`.trim() || 'Ученик';
  const gameTitle = getProjectDisplayTitle(project);
  const hasL3 = (project.runnerGame.levels || []).length >= 3;

  const lines: string[] = [
    'RENDERIA GAME STUDIO — Итоговый отчёт ученика (Урок 4)',
    '======================================================',
    `Ученик: ${student} (бейдж ${project.badgeId || '—'})`,
    `Название игры: ${gameTitle}`,
    `Дата формирования: ${formatDateRu(new Date().toISOString())}`,
    `Статус Урока 4: ${l4.completedAt ? `Завершён (${formatDateRu(l4.completedAt)})` : 'В процессе'}`,
    `Баланс ReCoins: ${project.coins.balance}`,
    '',
    '1. Проверка уровней',
    `   - Уровень 1: ${l4.level1Test?.passed ? 'Пройден' : 'Не пройден'} (попыток: ${l4.level1Test?.attempts ?? 0})`,
    `   - Уровень 2: ${l4.level2Test?.passed ? 'Пройден' : 'Не пройден'} (попыток: ${l4.level2Test?.attempts ?? 0})`,
    `   - Уровень 3 (босс, доп.): ${hasL3 ? (l4.level3Test?.passed ? 'Создан и пройден' : 'Создан') : 'Не создавался'}`,
    `   - Полный тест игры: ${l4.fullRunTested ? 'Выполнен' : 'Не выполнялся'}`,
    '',
    '2. Звуковое оформление',
    `   - Режим музыки: ${l4.soundMusicMode === 'dual' ? '2 композиции' : '1 композиция на всю игру'}`,
    `   - Голосовая озвучка вступления: ${project.runnerGame.introStory?.audioAssetId && project.runnerGame.introStory?.voiceEnabled ? 'Добавлена' : 'Не добавлена (доп.)'}`,
    '',
    '3. Игровая проверка знаний',
    `   - Выполнено испытаний: ${knowledge.completed} / ${knowledge.total}`,
    `   - С первой попытки: ${knowledge.firstTry}`,
    `   - С подсказкой: ${knowledge.neededHelp}`,
    `   - Освоенные темы: ${knowledge.masteredTopics.join(', ') || '—'}`,
    '',
    '4. Обратная связь ученика',
  ];

  if (!fb) {
    lines.push('   Анкета рефлексии ещё не заполнена.');
  } else {
    for (const q of LESSON4_RATING_QUESTIONS) {
      const val = fb[q.key];
      lines.push(`   - ${q.label}: ${val ? `${val} / 5` : 'без оценки'}`);
    }
    const liked = [...(fb.likedMost || []), ...(fb.likedMostOther?.trim() ? [`Другое: ${fb.likedMostOther.trim()}`] : [])];
    const hard = [...(fb.hardestPart || []), ...(fb.hardestPartOther?.trim() ? [`Другое: ${fb.hardestPartOther.trim()}`] : [])];
    lines.push(`   - Что понравилось больше всего: ${liked.join(', ') || '—'}`);
    lines.push(`   - Что было самым сложным: ${hard.join(', ') || '—'}`);
    lines.push(`   - Что хочется улучшить: ${fb.commentImprove?.trim() || '—'}`);
    lines.push(`   - Чему научился(лась): ${fb.commentLearned?.trim() || '—'}`);
    lines.push(`   - Что бы сделал(а) по-другому: ${fb.commentReplay?.trim() || '—'}`);
    lines.push(`   - Настроение в финале: ${fb.continueMood ? LESSON4_FEEDBACK_MOOD_LABELS[fb.continueMood] || fb.continueMood : '—'}`);
  }

  return lines.join('\n');
}

export function buildLesson4StudentReportHtml(project: Project): string {
  const l4 = getLesson4State(project);
  const knowledge = evaluateLesson4KnowledgeSummary(l4);
  const fb = l4.feedback;
  const student = escapeHtml(
    `${project.studentFirstName || ''} ${project.studentLastName || ''}`.trim() || 'Ученик',
  );
  const badge = escapeHtml(project.badgeId || '—');
  const gameTitle = escapeHtml(getProjectDisplayTitle(project));
  const hasL3 = (project.runnerGame.levels || []).length >= 3;

  const ratingsRows = LESSON4_RATING_QUESTIONS.map((q) => {
    const val = fb?.[q.key];
    const stars = val ? '★'.repeat(val) + '☆'.repeat(5 - val) : 'без оценки';
    return `<tr><td>${escapeHtml(q.label)}</td><td style="text-align:right;font-weight:700;color:#d97706;">${escapeHtml(stars)}</td></tr>`;
  }).join('');

  const likedItems = [
    ...(fb?.likedMost || []),
    ...(fb?.likedMostOther?.trim() ? [`Другое: ${fb.likedMostOther.trim()}`] : []),
  ];
  const hardItems = [
    ...(fb?.hardestPart || []),
    ...(fb?.hardestPartOther?.trim() ? [`Другое: ${fb.hardestPartOther.trim()}`] : []),
  ];
  const moodLabel = fb?.continueMood
    ? LESSON4_FEEDBACK_MOOD_LABELS[fb.continueMood] || fb.continueMood
    : 'Не выбрано';

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Отчёт ученика — ${gameTitle} · RENDERIA</title>
  <style>
    body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #F4F8F7; color: #263D45; margin: 0; padding: 24px; }
    .card { max-width: 780px; margin: 0 auto 16px; background: #fff; border: 1px solid #d7e5e2; border-radius: 16px; padding: 20px 24px; }
    h1 { margin: 0 0 6px; font-size: 24px; color: #1d3239; }
    h2 { margin: 0 0 12px; font-size: 17px; color: #20B5A7; }
    .meta { color: #5b737b; font-size: 14px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
    .stat { background: #F4F8F7; border-radius: 12px; padding: 12px; }
    .stat b { display: block; font-size: 18px; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    td { padding: 8px 4px; border-bottom: 1px solid #eef4f2; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .chip { background: #e8f7f5; color: #157d73; border-radius: 999px; padding: 4px 10px; font-size: 13px; }
    p { margin: 6px 0 10px; line-height: 1.5; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Итоговый отчёт ученика · Урок 4</h1>
    <div class="meta">Ученик: <b>${student}</b> (${badge}) · Игра: <b>${gameTitle}</b> · Баланс: <b>${project.coins.balance} ReCoins</b></div>
    <div class="meta" style="margin-top:4px;">Статус: ${escapeHtml(l4.completedAt ? `Завершён (${formatDateRu(l4.completedAt)})` : 'В процессе')}</div>
  </div>
  <div class="card">
    <h2>1. Результаты создания и проверки</h2>
    <div class="grid">
      <div class="stat">Уровень 1<b>${l4.level1Test?.passed ? 'Пройден ✓' : 'Не пройден'}</b></div>
      <div class="stat">Уровень 2<b>${l4.level2Test?.passed ? 'Пройден ✓' : 'Не пройден'}</b></div>
      <div class="stat">Уровень 3 (босс)<b>${hasL3 ? (l4.level3Test?.passed ? 'Пройден ✓' : 'Создан') : 'Пропущен'}</b></div>
      <div class="stat">Проверка знаний<b>${knowledge.completed} / ${knowledge.total}</b></div>
    </div>
    <p style="margin-top:12px;">С первой попытки: <b>${knowledge.firstTry}</b> · С подсказкой: <b>${knowledge.neededHelp}</b> · Полный прогон игры: <b>${l4.fullRunTested ? 'Да' : 'Нет'}</b></p>
  </div>
  <div class="card">
    <h2>2. Оценки и впечатления</h2>
    ${
      fb
        ? `<table>${ratingsRows}</table>
    <p style="margin-top:12px;"><b>Что понравилось больше всего:</b></p>
    <div class="chips">${likedItems.length ? likedItems.map((x) => `<span class="chip">${escapeHtml(x)}</span>`).join('') : '<span class="meta">Не выбрано</span>'}</div>
    <p style="margin-top:12px;"><b>Что было самым сложным:</b></p>
    <div class="chips">${hardItems.length ? hardItems.map((x) => `<span class="chip">${escapeHtml(x)}</span>`).join('') : '<span class="meta">Не выбрано</span>'}</div>
    <p style="margin-top:12px;"><b>Что хочется улучшить:</b> ${escapeHtml(fb.commentImprove?.trim() || '—')}</p>
    <p><b>Чему научился(лась):</b> ${escapeHtml(fb.commentLearned?.trim() || '—')}</p>
    <p><b>Что бы сделал(а) по-другому:</b> ${escapeHtml(fb.commentReplay?.trim() || '—')}</p>
    <p><b>Итоговое настроение:</b> ${escapeHtml(moodLabel)}</p>`
        : '<p class="meta">Анкета рефлексии ещё не заполнена.</p>'
    }
  </div>
</body>
</html>`;
}
