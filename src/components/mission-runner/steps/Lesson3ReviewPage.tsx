import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Film,
  GripVertical,
  Layers,
  Layout,
  Lock,
  MessageSquareHeart,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
} from 'lucide-react';
import type {
  Lesson3QuizAnswerRecord,
  Lesson3ReviewReflectionRecord,
  Project,
} from '../../../types/project';
import {
  LESSON3_TERM_RECALL_QUESTIONS,
  isLesson3StepFeedbackComplete,
} from '../../../data/lesson3Pedagogy';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';
import { Lesson3StepFeedbackBar } from './Lesson3StepFeedbackBar';
import {
  CHALLENGE1_LABELS,
  CHALLENGE1_TARGETS,
  CHALLENGE2_QUESTION_OPTIONS,
  CHALLENGE2_STATE_BADGES,
  CHALLENGE2_TARGETS,
  CHALLENGE3_OPTIONS,
  evaluateChallenge1Matches,
  evaluateChallenge2Matches,
  evaluateChallenge3Selection,
  type Challenge1ItemId,
  type Challenge2PoseId,
  type Lesson3Challenge2QuestionChoice,
} from '../../../utils/lesson3ReviewChallenges';
import { soundFx } from '../../../utils/soundFx';
import { SpriteImage } from '../../common/SpriteImage';
import {
  Challenge1StartMenuDemo,
  Challenge2SpriteModeDemo,
  Challenge3RouteSimulation,
  ChallengeRefMedia,
} from './Lesson3ChallengeVisuals';

export type { Lesson3Challenge2QuestionChoice };

export interface Lesson3ReviewChallengesPatch {
  reviewChallenge1Done?: boolean;
  reviewChallenge1Matches?: Record<string, string>;
  reviewChallenge2Done?: boolean;
  reviewChallenge2Matches?: Record<string, string>;
  reviewChallenge2QuestionAnswer?: Lesson3Challenge2QuestionChoice;
  reviewChallenge3Done?: boolean;
  reviewChallenge3Answers?: string[];
}

interface Lesson3ReviewPageProps {
  project: Project;
  challenge1Done: boolean;
  challenge1Matches: Record<string, string>;
  challenge2Done: boolean;
  challenge2Matches: Record<string, string>;
  challenge2QuestionAnswer?: Lesson3Challenge2QuestionChoice;
  challenge3Done: boolean;
  challenge3Answers: string[];
  allChallengesDone: boolean;
  reflection: Lesson3ReviewReflectionRecord;
  termRecallQuiz?: Record<string, Lesson3QuizAnswerRecord>;
  onAnswerTermRecall?: (
    questionId: string,
    selectedId: 'a' | 'b' | 'c',
    correctId: 'a' | 'b' | 'c',
  ) => void;
  onUpdateChallenges: (patch: Lesson3ReviewChallengesPatch) => void;
  onUpdateReflection: (next: Lesson3ReviewReflectionRecord) => void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onProceedToStory: () => void;
}

const POSE_CARD_ORDER: Challenge2PoseId[] = ['idle', 'run', 'jump', 'fall'];
const POSE_NEUTRAL_LABELS: Record<Challenge2PoseId, string> = {
  idle: 'Поза 1',
  run: 'Поза 2',
  jump: 'Поза 3',
  fall: 'Поза 4',
};
const POSE_REVEALED_LABELS: Record<Challenge2PoseId, string> = {
  idle: 'Idle (стойка)',
  run: 'Run (бег)',
  jump: 'Jump (прыжок)',
  fall: 'Fall (падение)',
};

const REFLECTION_Q1_OPTIONS = [
  'придумывать идею и мир игры',
  'создавать героя',
  'делать анимацию и кадры движения',
  'настраивать стартовый экран',
  'строить игровой уровень',
  'размещать платформы, бонусы и препятствия',
  'тестировать и проверять игру',
] as const;

const REFLECTION_Q2_OPTIONS = [
  'идею игры',
  'героя',
  'движения и анимацию',
  'стартовый экран',
  'первый уровень',
  'препятствия и бонусы',
  'проверку и тестирование игры',
  'всё понравилось',
] as const;

const REFLECTION_Q3_OPTIONS = [
  'придумать идею',
  'сделать аккуратного героя',
  'настроить анимацию и кадры',
  'собрать стартовый экран',
  'построить удобный уровень',
  'исправить ошибки при тестировании',
  'всё было понятно',
] as const;

const CUSTOM_OPTION_KEY = '__custom__';

interface UpcomingCard {
  id: string;
  title: string;
  desc: string;
  renderPreview: () => React.ReactNode;
}

const UPCOMING_FEATURES: UpcomingCard[] = [
  {
    id: 'attack',
    title: 'Атака героя',
    desc: 'Создай позу атаки и научи героя побеждать противников',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-br from-[#FFF4F0] to-[#FFE8DF] border border-[#F28C69]/35 flex items-center justify-center gap-2.5 px-3">
        <SpriteImage
          spriteKey="backup-hero"
          alt="Атака героя"
          className="h-16 w-16 object-contain shrink-0"
        />
        <Swords className="w-5 h-5 text-[#D95D39] shrink-0" aria-hidden="true" />
        <SpriteImage
          spriteKey="obj-enemy-slime"
          alt="Противник"
          className="h-11 w-11 object-contain shrink-0"
        />
      </div>
    ),
  },
  {
    id: 'platform',
    title: 'Своя платформа',
    desc: 'Придумай игровую поверхность, по которой будет двигаться герой',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-b from-[#EBF7F8] to-[#F7FCFC] border border-[#20B5A7]/30 flex items-center justify-center px-3">
        <div className="flex items-center">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-11 h-11 overflow-hidden">
              <SpriteImage
                spriteKey="tile-grass"
                alt="Блок платформы"
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: 'bonus',
    title: 'Свой бонус',
    desc: 'Создай особую награду для своей игры',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-br from-[#FFFBEB] to-[#FFF4D4] border border-[#F3C54A]/45 flex items-center justify-center gap-3 px-3">
        <SpriteImage spriteKey="obj-star-gold" alt="Бонус" className="w-12 h-12 object-contain" />
        <SpriteImage spriteKey="obj-heart-gem" alt="Сердце" className="w-10 h-10 object-contain" />
        <SpriteImage spriteKey="obj-key-gold" alt="Ключ" className="w-10 h-10 object-contain" />
      </div>
    ),
  },
  {
    id: 'decor',
    title: 'Свой декор',
    desc: 'Добавь украшения, которые сделают мир интереснее',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-b from-[#EEF8F5] to-[#E2F2EC] border border-[#20B5A7]/30 flex items-end justify-center gap-3 px-3 pb-2">
        <SpriteImage spriteKey="decor-plant" alt="Растение" className="w-12 h-12 object-contain" />
        <SpriteImage spriteKey="decor-crystals" alt="Кристаллы" className="w-12 h-12 object-contain" />
        <SpriteImage spriteKey="decor-lantern" alt="Фонарь" className="w-12 h-12 object-contain" />
      </div>
    ),
  },
  {
    id: 'panorama',
    title: 'Новый фон',
    desc: 'Создай большую панораму для новой локации',
    renderPreview: () => (
      <div className="relative w-full h-24 rounded-xl border border-[#9679DD]/35 overflow-hidden bg-[#1D3238]">
        <SpriteImage
          spriteKey="world-forest"
          alt="Новый фон"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-black/45 to-transparent" />
      </div>
    ),
  },
  {
    id: 'sound',
    title: 'Звуковой мир',
    desc: 'Подбери музыку и звуки для игровых событий',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-br from-[#F3EEFF] to-[#E6F8F5] border border-[#9679DD]/35 flex flex-col items-center justify-center gap-1.5 px-3">
        <div className="w-11 h-11 rounded-full bg-white border border-[#9679DD]/30 flex items-center justify-center shadow-2xs">
          <Music className="w-5 h-5 text-[#6E52B8]" aria-hidden="true" />
        </div>
        <span className="text-sm font-extrabold text-[#43346D]">Музыка и звуки</span>
      </div>
    ),
  },
  {
    id: 'level2',
    title: 'Новый уровень',
    desc: 'Собери новое приключение из созданных материалов',
    renderPreview: () => (
      <div className="relative w-full h-24 rounded-xl border border-[#2B6CB0]/30 overflow-hidden bg-[#EAF4FF] flex items-end justify-between px-3 pb-2">
        <SpriteImage
          spriteKey="world-clouds"
          alt="Второй уровень"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="relative z-10 flex items-end justify-between w-full">
          <SpriteImage spriteKey="backup-hero" alt="Герой" className="w-12 h-12 object-contain" />
          <SpriteImage
            spriteKey="obj-crystal-green"
            alt="Кристалл"
            className="w-9 h-9 object-contain mb-2"
          />
          <SpriteImage spriteKey="portal-forest" alt="Портал" className="w-12 h-14 object-contain" />
        </div>
      </div>
    ),
  },
];

export function Lesson3ReviewPage({
  project,
  challenge1Done,
  challenge1Matches,
  challenge2Done,
  challenge2Matches,
  challenge2QuestionAnswer,
  challenge3Done,
  challenge3Answers,
  allChallengesDone,
  reflection,
  termRecallQuiz = {},
  onAnswerTermRecall,
  onUpdateChallenges,
  onUpdateReflection,
  onUpdateProject,
  onProceedToStory,
}: Lesson3ReviewPageProps) {
  const challengesSectionRef = useRef<HTMLDivElement>(null);
  const [continueReminder, setContinueReminder] = useState(false);
  const allRecallSolved = LESSON3_TERM_RECALL_QUESTIONS.every((q) =>
    Boolean(termRecallQuiz[q.id]?.solved),
  );
  const recallAttemptedCount = Object.keys(termRecallQuiz).length;
  const [cheatSheetVisible, setCheatSheetVisible] = useState<boolean>(
    !allRecallSolved && recallAttemptedCount === 0,
  );
  const recallUnlocked = !cheatSheetVisible;
  const challengesStageUnlocked = recallUnlocked && allRecallSolved;
  const feedbackComplete = isLesson3StepFeedbackComplete(project, 'm3-s0-intro');
  const canProceedReview = challengesStageUnlocked && allChallengesDone && feedbackComplete;

  // Drag / Tap state for Challenge 1 and Challenge 2
  const [c1SelectedCard, setC1SelectedCard] = useState<Challenge1ItemId | null>(null);
  const [c1DraggingCard, setC1DraggingCard] = useState<Challenge1ItemId | null>(null);
  const [c2SelectedPose, setC2SelectedPose] = useState<Challenge2PoseId | null>(null);
  const [c2DraggingPose, setC2DraggingPose] = useState<Challenge2PoseId | null>(null);

  // Local animation replay triggers when a challenge completes
  const [c1AnimNonce, setC1AnimNonce] = useState(0);
  const [c2AnimNonce, setC2AnimNonce] = useState(0);
  const [c3AnimNonce, setC3AnimNonce] = useState(0);

  const cfg = project.runnerGame;
  const char = cfg.character;
  const level1 = cfg.levels[0];

  const startArtworkRef = cfg.startScreen.startScreenArtworkRef;
  const startBgRef = cfg.startScreen.backgroundRef;
  const heroIdleRef = char.poses.idle || char.idleFrames?.[0] || char.lesson1HeroRef;
  const heroRunFrames = useMemo(
    () => (char.runFrames || []).filter(Boolean),
    [char.runFrames],
  );
  const heroRunRef = heroRunFrames[0] || char.poses.runA || char.poses.runB;
  const heroJumpRef = char.poses.jump || char.jumpFrames?.[0];
  const heroFallRef = char.poses.fall || char.fallFrames?.[0];

  const gameTitleDisplay = cfg.startScreen.title?.trim() || 'Моя игра';

  const hasRealWorldWork = Boolean(
    startArtworkRef ||
      startBgRef?.startsWith('blob:') ||
      heroIdleRef?.startsWith('blob:') ||
      (cfg.startScreen.title?.trim() && cfg.startScreen.title.trim() !== 'Моя игра'),
  );

  const heroStates: Array<{
    id: Challenge2PoseId;
    key: string;
    shortLabel: string;
    ref?: string;
    fallback: string;
  }> = [
    { id: 'idle', key: 'Idle', shortLabel: 'Idle', ref: heroIdleRef, fallback: 'backup-hero' },
    { id: 'run', key: 'Run', shortLabel: 'Run', ref: heroRunRef, fallback: 'backup-hero' },
    { id: 'jump', key: 'Jump', shortLabel: 'Jump', ref: heroJumpRef, fallback: 'backup-hero' },
    { id: 'fall', key: 'Fall', shortLabel: 'Fall', ref: heroFallRef, fallback: 'backup-hero' },
  ];
  const heroRealStateCount = heroStates.filter((s) => Boolean(s.ref)).length;

  const level1PlatformRef =
    level1?.tilemap?.cells?.find((c) => c.category === 'platform')?.ref ||
    level1?.groundRef ||
    'preset:tile:grass';
  const level1CollectibleRef =
    level1?.tilemap?.cells?.find((c) => c.kind === 'collectible')?.ref ||
    level1?.collectibleRefs?.[0] ||
    'preset:obj:star-gold';
  const level1HazardRef =
    level1?.tilemap?.cells?.find((c) => c.kind === 'hazard' || c.kind === 'enemy')?.ref ||
    level1?.obstacleRefs?.[0] ||
    'preset:obj:spike';
  const level1PortalRef = level1?.portalRef || 'preset:portal:forest';
  const hasRealLevel1 = Boolean(
    (level1?.tilemap?.cells?.length || 0) > 0 ||
      level1?.backgroundRef?.startsWith('blob:') ||
      project.missions['mission-02']?.lesson2Quests?.completedIds?.length,
  );

  // Interactive Sprite -> Frame -> Animation live player
  const [animPlaying, setAnimPlaying] = useState(true);
  const [frameCursor, setFrameCursor] = useState(0);

  const demoFrames = useMemo(() => {
    if (heroRunFrames.length >= 2) {
      return heroRunFrames.slice(0, 6).map((ref, idx) => ({
        id: `run-${idx}`,
        label: `Кадр ${idx + 1}`,
        ref,
        poseHint: 'run' as const,
      }));
    }
    const baseRef = heroRunRef || heroIdleRef;
    return [
      { id: 's-1', label: 'Кадр 1', ref: heroIdleRef || baseRef, poseHint: 'step1' as const },
      { id: 's-2', label: 'Кадр 2', ref: heroRunRef || baseRef, poseHint: 'step2' as const },
      { id: 's-3', label: 'Кадр 3', ref: heroJumpRef || baseRef, poseHint: 'step3' as const },
      { id: 's-4', label: 'Кадр 4', ref: heroFallRef || baseRef, poseHint: 'step4' as const },
    ];
  }, [heroRunFrames, heroIdleRef, heroRunRef, heroJumpRef, heroFallRef]);

  useEffect(() => {
    if (!animPlaying) return;
    const timer = window.setInterval(() => {
      setFrameCursor((c) => (c + 1) % demoFrames.length);
    }, 180);
    return () => window.clearInterval(timer);
  }, [animPlaying, demoFrames.length]);

  const activeDemoFrame = demoFrames[frameCursor % demoFrames.length];
  const poseMotionClass =
    heroRunFrames.length >= 2
      ? ''
      : activeDemoFrame.poseHint === 'step2'
        ? '-translate-y-1 rotate-3 scale-[1.03]'
        : activeDemoFrame.poseHint === 'step3'
          ? '-translate-y-2 -rotate-3 scale-[1.04]'
          : activeDemoFrame.poseHint === 'step4'
            ? 'translate-y-0.5 rotate-1'
            : '';

  // Challenge 1 helpers
  const c1PlacedValues = new Set(Object.values(challenge1Matches));
  const c1AllFilled = CHALLENGE1_TARGETS.every((t) => Boolean(challenge1Matches[t.slotId]));
  const c1MismatchSlots = c1AllFilled
    ? CHALLENGE1_TARGETS.filter((t) => challenge1Matches[t.slotId] !== t.slotId).map(
        (t) => t.slotId,
      )
    : [];

  const placeChallenge1Item = (slotId: Challenge1ItemId, itemId: Challenge1ItemId) => {
    soundFx.playClick();
    setContinueReminder(false);
    const nextMatches: Record<string, string> = {};
    for (const [k, v] of Object.entries(challenge1Matches)) {
      if (v !== itemId && k !== slotId) {
        nextMatches[k] = v;
      }
    }
    nextMatches[slotId] = itemId;
    const isNowSolved = evaluateChallenge1Matches(nextMatches);
    if (isNowSolved) {
      soundFx.playSuccess();
      if (!challenge1Done) {
        setC1AnimNonce((n) => n + 1);
      }
    }
    setC1SelectedCard(null);
    setC1DraggingCard(null);
    onUpdateChallenges({
      reviewChallenge1Matches: nextMatches,
      reviewChallenge1Done: challenge1Done || isNowSolved,
    });
  };

  const clearChallenge1Slot = (slotId: Challenge1ItemId) => {
    if (!challenge1Matches[slotId]) return;
    soundFx.playClick();
    const nextMatches = { ...challenge1Matches };
    delete nextMatches[slotId];
    onUpdateChallenges({ reviewChallenge1Matches: nextMatches });
  };

  // Challenge 2 helpers
  const c2PlacedValues = new Set(Object.values(challenge2Matches));
  const c2AllFilled = CHALLENGE2_TARGETS.every((t) => Boolean(challenge2Matches[t.slotId]));
  const c2MismatchSlots = c2AllFilled
    ? CHALLENGE2_TARGETS.filter((t) => challenge2Matches[t.slotId] !== t.slotId).map(
        (t) => t.slotId,
      )
    : [];
  const c2PosesSolved = evaluateChallenge2Matches(challenge2Matches);
  const c2QuestionSolved = challenge2QuestionAnswer === 'a';
  const c2ShowPoseNames = c2PosesSolved || challenge2Done;

  const placeChallenge2Pose = (slotId: Challenge2PoseId, poseId: Challenge2PoseId) => {
    soundFx.playClick();
    setContinueReminder(false);
    const nextMatches: Record<string, string> = {};
    for (const [k, v] of Object.entries(challenge2Matches)) {
      if (v !== poseId && k !== slotId) {
        nextMatches[k] = v;
      }
    }
    nextMatches[slotId] = poseId;
    const posesDoneNow = evaluateChallenge2Matches(nextMatches);
    const solvedNow = posesDoneNow && c2QuestionSolved;
    if (solvedNow) {
      soundFx.playSuccess();
      if (!challenge2Done) {
        setC2AnimNonce((n) => n + 1);
      }
    }
    setC2SelectedPose(null);
    setC2DraggingPose(null);
    onUpdateChallenges({
      reviewChallenge2Matches: nextMatches,
      reviewChallenge2Done: challenge2Done || solvedNow,
    });
  };

  const clearChallenge2Slot = (slotId: Challenge2PoseId) => {
    if (!challenge2Matches[slotId]) return;
    soundFx.playClick();
    const nextMatches = { ...challenge2Matches };
    delete nextMatches[slotId];
    onUpdateChallenges({ reviewChallenge2Matches: nextMatches });
  };

  const handleSelectChallenge2Question = (choice: Lesson3Challenge2QuestionChoice) => {
    soundFx.playClick();
    setContinueReminder(false);
    const solvedNow = c2PosesSolved && choice === 'a';
    if (choice === 'a') {
      soundFx.playSuccess();
      setC2AnimNonce((n) => n + 1);
    }
    onUpdateChallenges({
      reviewChallenge2QuestionAnswer: choice,
      reviewChallenge2Done: challenge2Done || solvedNow,
    });
  };

  // Challenge 3 helpers
  const c3Eval = evaluateChallenge3Selection(challenge3Answers);

  const toggleChallenge3Option = (optionId: string) => {
    soundFx.playClick();
    setContinueReminder(false);
    const exists = challenge3Answers.includes(optionId);
    const nextAnswers = exists
      ? challenge3Answers.filter((id) => id !== optionId)
      : [...challenge3Answers, optionId];
    const nextEval = evaluateChallenge3Selection(nextAnswers);
    if (nextEval.solved && !c3Eval.solved) {
      soundFx.playSuccess();
      setC3AnimNonce((n) => n + 1);
    }
    onUpdateChallenges({
      reviewChallenge3Answers: nextAnswers,
      reviewChallenge3Done: nextEval.solved,
    });
  };

  const completedCount =
    (challenge1Done ? 1 : 0) + (challenge2Done ? 1 : 0) + (challenge3Done ? 1 : 0);

  const handleContinueClick = () => {
    if (!canProceedReview) {
      soundFx.playClick();
      setContinueReminder(true);
      challengesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    soundFx.playSuccess();
    onProceedToStory();
  };

  const renderChallenge1Thumbnail = (itemId: Challenge1ItemId, compact = false) => {
    if (itemId === 'bg') {
      return (
        <div
          className={`${compact ? 'w-14 h-10' : 'w-full h-20'} rounded-lg overflow-hidden border border-[#CBD8D7] bg-[#1D3238] shrink-0`}
        >
          <ChallengeRefMedia
            projectId={project.projectId}
            assetRef={startBgRef || level1?.backgroundRef || startArtworkRef}
            fallbackSpriteKey="world-forest"
            alt="Фон игры"
            className="w-full h-full object-cover"
          />
        </div>
      );
    }
    if (itemId === 'title') {
      return (
        <div
          className={`${compact ? 'w-14 h-10 px-1' : 'w-full h-20 px-2'} rounded-lg border border-[#CBD8D7] bg-gradient-to-br from-[#263746] to-[#3B5164] flex items-center justify-center text-center shrink-0`}
        >
          <span
            className={`font-display font-extrabold text-white truncate ${compact ? 'text-[10px]' : 'text-sm'}`}
          >
            {gameTitleDisplay}
          </span>
        </div>
      );
    }
    if (itemId === 'play') {
      return (
        <div
          className={`${compact ? 'w-14 h-10' : 'w-full h-20'} rounded-lg border border-[#CBD8D7] bg-[#F4F8F7] flex items-center justify-center shrink-0`}
        >
          <span
            className={`inline-flex items-center justify-center rounded-lg bg-[#F3C54A] border border-[#D99B16] font-display font-extrabold text-[#263746] shadow-2xs ${
              compact ? 'px-2 py-0.5 text-[10px]' : 'px-4 py-1.5 text-sm'
            }`}
          >
            PLAY
          </span>
        </div>
      );
    }
    return (
      <div
        className={`${compact ? 'w-14 h-10' : 'w-full h-20'} rounded-lg border border-[#CBD8D7] bg-[#F4F8F7] flex items-center justify-center p-1 shrink-0`}
      >
        <ChallengeRefMedia
          projectId={project.projectId}
          assetRef={heroIdleRef}
          fallbackSpriteKey="backup-hero"
          alt="Герой игры"
          className={compact ? 'w-8 h-8 object-contain' : 'w-14 h-14 object-contain'}
        />
      </div>
    );
  };

  const renderChallenge2Thumbnail = (poseId: Challenge2PoseId, compact = false) => {
    const stateObj = heroStates.find((s) => s.id === poseId) ?? heroStates[0];
    const isSample = !stateObj.ref;

    // Distinct visual framing so sample fallback poses are clearly distinguishable even before state names are revealed
    const sampleMotionClass = isSample
      ? poseId === 'run'
        ? '-rotate-6 translate-x-0.5'
        : poseId === 'jump'
          ? '-translate-y-1.5 -rotate-3'
          : poseId === 'fall'
            ? 'translate-y-0.5 rotate-12'
            : ''
      : '';

    return (
      <div
        className={`${compact ? 'w-14 h-10' : 'w-full h-24'} rounded-lg border border-[#CBD8D7] bg-gradient-to-b from-[#F4F8F7] to-[#EAF3F2] flex items-center justify-center p-1 relative overflow-hidden shrink-0`}
      >
        {/* Subtle ground line for grounded poses */}
        {(poseId === 'idle' || poseId === 'run') && (
          <div className="absolute inset-x-0 bottom-1.5 h-0.5 bg-[#77B98A]/60" aria-hidden="true" />
        )}

        {/* Subtle motion cue overlays when project uses sample sprite */}
        {isSample && poseId === 'run' && (
          <svg
            viewBox="0 0 24 24"
            className={`absolute left-1.5 ${compact ? 'w-4 h-4' : 'w-6 h-6'} text-[#20B5A7]/75`}
            aria-hidden="true"
          >
            <path d="M2 8h10M4 13h12M2 18h9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        )}
        {isSample && poseId === 'jump' && (
          <svg
            viewBox="0 0 24 24"
            className={`absolute right-1.5 top-1.5 ${compact ? 'w-4 h-4' : 'w-6 h-6'} text-[#147D76]/80`}
            fill="none"
            aria-hidden="true"
          >
            <path d="M12 19V5M7 10l5-5 5 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {isSample && poseId === 'fall' && (
          <svg
            viewBox="0 0 24 24"
            className={`absolute right-1.5 bottom-1.5 ${compact ? 'w-4 h-4' : 'w-6 h-6'} text-[#D98B14]/85`}
            fill="none"
            aria-hidden="true"
          >
            <path d="M12 5v14M7 14l5 5 5-5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}

        <ChallengeRefMedia
          projectId={project.projectId}
          assetRef={stateObj.ref}
          fallbackSpriteKey={stateObj.fallback}
          alt={c2ShowPoseNames ? `Поза ${CHALLENGE2_STATE_BADGES[poseId]}` : POSE_NEUTRAL_LABELS[poseId]}
          className={`${compact ? 'w-8 h-8' : 'w-14 h-14'} object-contain relative z-10 ${sampleMotionClass} ${
            isSample ? 'opacity-80' : ''
          }`}
        />

        {isSample && !compact && (
          <span
            data-testid={`c2-sample-badge-${poseId}`}
            className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-white/95 border border-[#CBD8D7] text-[10px] font-bold text-[#52616B] leading-none z-20"
          >
            Образец
          </span>
        )}

        {c2ShowPoseNames && (
          <span
            data-testid={`c2-state-badge-${poseId}`}
            className={`absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-white/95 border border-[#CBD8D7] font-extrabold text-[#263746] leading-none z-20 ${
              compact ? 'text-[9px]' : 'text-xs'
            }`}
          >
            {CHALLENGE2_STATE_BADGES[poseId]}
          </span>
        )}
      </div>
    );
  };

  // Reflection handlers
  const abilitiesHasCustom = reflection.abilities.includes(CUSTOM_OPTION_KEY);

  const toggleAbility = (item: string) => {
    soundFx.playClick();
    const exists = reflection.abilities.includes(item);
    const nextAbilities = exists
      ? reflection.abilities.filter((a) => a !== item)
      : [...reflection.abilities, item];
    onUpdateReflection({
      ...reflection,
      abilities: nextAbilities,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-8" data-testid="lesson3-review-page">
      {/* 1. Вспомни, что ты уже умеешь */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display font-extrabold text-[20px] sm:text-[22px] leading-snug text-[#263746]">
            Вспомни, что ты уже умеешь
          </h2>
          <span className="text-sm sm:text-[15px] text-[#52616B]">
            Всё, что ты сделал в первых двух уроках, остаётся в твоей игре
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Карточка 1. Твой игровой мир */}
          <article
            data-testid="review-card-world"
            className="h-full rounded-2xl border border-[#CBD8D7] bg-white p-4 flex flex-col gap-3.5 shadow-[0_2px_8px_rgba(38,55,70,0.04)]"
          >
            <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden border border-[#CBD8D7] bg-[#1D3238]">
              <ChallengeRefMedia
                projectId={project.projectId}
                assetRef={startArtworkRef || startBgRef}
                fallbackSpriteKey="world-forest"
                alt="Стартовый экран игры"
                className="w-full h-full object-cover"
              />
              {!startArtworkRef && (
                <>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D1E22]/70 via-transparent to-[#0D1E22]/25" />
                  <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-display font-extrabold text-white truncate drop-shadow">
                        {gameTitleDisplay}
                      </div>
                      <span className="inline-block px-3 py-0.5 rounded-lg bg-[#F3C54A] text-[#263746] text-xs font-extrabold shadow-xs">
                        PLAY
                      </span>
                    </div>
                    <ChallengeRefMedia
                      projectId={project.projectId}
                      assetRef={heroIdleRef}
                      fallbackSpriteKey="backup-hero"
                      alt="Герой на старте"
                      className="w-14 h-14 object-contain drop-shadow"
                    />
                  </div>
                </>
              )}
              {!hasRealWorldWork && (
                <span className="absolute top-2 right-2 px-2.5 py-0.5 rounded-md bg-black/65 text-white text-xs font-bold">
                  Образец
                </span>
              )}
            </div>
            <div className="space-y-1.5 flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] leading-snug text-[#263746]">
                  Твой игровой мир
                </h3>
                <span className="text-sm font-bold text-[#147D76] shrink-0">Урок 1</span>
              </div>
              <p className="text-[15px] text-[#263746] leading-relaxed">
                Ты придумал свою игру, выбрал её стиль, создал героя и оформил стартовое меню.
              </p>
            </div>
          </article>

          {/* Карточка 2. Оживший герой */}
          <article
            data-testid="review-card-hero"
            className="h-full rounded-2xl border border-[#CBD8D7] bg-white p-4 flex flex-col gap-3.5 shadow-[0_2px_8px_rgba(38,55,70,0.04)]"
          >
            <div className="relative aspect-[16/10] w-full rounded-xl border border-[#CBD8D7] bg-gradient-to-b from-[#F4F8F7] to-[#E8F3F1] p-2 grid grid-cols-4 gap-1.5 items-center">
              {heroStates.map((st) => (
                <div
                  key={st.key}
                  className="h-full rounded-lg bg-white/95 border border-[#CBD8D7] flex flex-col items-center justify-between p-1.5 overflow-hidden"
                >
                  <div className="flex-1 w-full flex items-center justify-center min-h-0">
                    <ChallengeRefMedia
                      projectId={project.projectId}
                      assetRef={st.ref}
                      fallbackSpriteKey={st.fallback}
                      alt={`Поза ${st.key}`}
                      className={`w-full h-11 object-contain ${!st.ref ? 'opacity-45 grayscale-[35%]' : ''}`}
                    />
                  </div>
                  <span className="text-xs font-extrabold text-[#263746] leading-none pt-0.5">
                    {st.key}
                  </span>
                </div>
              ))}
              {heroRealStateCount < 4 && (
                <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded bg-white/95 border border-[#CBD8D7] text-xs font-bold text-[#52616B]">
                  {heroRealStateCount === 0 ? 'Образец' : `Готово ${heroRealStateCount}/4`}
                </span>
              )}
            </div>
            <div className="space-y-1.5 flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] leading-snug text-[#263746]">
                  Оживший герой
                </h3>
                <span className="text-sm font-bold text-[#147D76] shrink-0">Урок 2</span>
              </div>
              <p className="text-[15px] text-[#263746] leading-relaxed">
                Ты подготовил позы и кадры движений героя. Теперь он умеет стоять, бегать, прыгать и падать.
              </p>
            </div>
          </article>

          {/* Карточка 3. Первый уровень */}
          <article
            data-testid="review-card-level1"
            className="h-full rounded-2xl border border-[#CBD8D7] bg-white p-4 flex flex-col gap-3.5 shadow-[0_2px_8px_rgba(38,55,70,0.04)]"
          >
            <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden border border-[#CBD8D7] bg-[#1D3238]">
              <ChallengeRefMedia
                projectId={project.projectId}
                assetRef={level1?.backgroundRef}
                fallbackSpriteKey="world-forest"
                alt="Фон первого уровня"
                className="w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
              <div className="absolute inset-x-2.5 bottom-2 flex items-end justify-between gap-1.5">
                <div className="flex flex-col items-center">
                  <ChallengeRefMedia
                    projectId={project.projectId}
                    assetRef={heroIdleRef}
                    fallbackSpriteKey="backup-hero"
                    alt="Герой"
                    className="w-10 h-10 object-contain"
                  />
                  <ChallengeRefMedia
                    projectId={project.projectId}
                    assetRef={level1PlatformRef}
                    fallbackSpriteKey="tile-grass"
                    alt="Платформа"
                    className="w-12 h-4 object-cover rounded-sm"
                  />
                </div>
                <ChallengeRefMedia
                  projectId={project.projectId}
                  assetRef={level1CollectibleRef}
                  fallbackSpriteKey="obj-star-gold"
                  alt="Бонус"
                  className="w-8 h-8 object-contain mb-4"
                />
                <ChallengeRefMedia
                  projectId={project.projectId}
                  assetRef={level1HazardRef}
                  fallbackSpriteKey="obj-spike"
                  alt="Препятствие"
                  className="w-8 h-8 object-contain mb-1"
                />
                <ChallengeRefMedia
                  projectId={project.projectId}
                  assetRef={level1PortalRef}
                  fallbackSpriteKey="portal-forest"
                  alt="Портал"
                  className="w-11 h-14 object-contain"
                />
              </div>
              {!hasRealLevel1 && (
                <span className="absolute top-2 right-2 px-2.5 py-0.5 rounded-md bg-black/65 text-white text-xs font-bold">
                  Образец
                </span>
              )}
            </div>
            <div className="space-y-1.5 flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] leading-snug text-[#263746]">
                  Первый уровень
                </h3>
                <span className="text-sm font-bold text-[#147D76] shrink-0">Урок 2</span>
              </div>
              <p className="text-[15px] text-[#263746] leading-relaxed">
                Ты построил первый игровой маршрут, разместил объекты и проверил, что герой может пройти уровень.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* 2. Объяснение понятия «Спрайт» и «Кадр анимации» */}
      <section
        data-testid="sprite-animation-explainer"
        className="rounded-3xl border border-[#CBD8D7] bg-[#F8FBFA] p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <Film className="w-6 h-6 text-[#6E52B8] shrink-0" aria-hidden="true" />
            <h2 className="font-display font-extrabold text-[20px] sm:text-[22px] leading-snug text-[#263746]">
              А знаешь, как игра оживляет персонажа?
            </h2>
          </div>
          <p className="text-[15px] sm:text-base text-[#263746] leading-relaxed max-w-4xl">
            В игре персонаж — это не одно видео, а набор отдельных картинок без фона. Эти картинки называются{' '}
            <strong>спрайтами</strong>. Когда герой бежит, игра очень быстро переключает кадры один за другим, и нам кажется, что персонаж ожил. А ещё поверх мира всегда работает <strong>игровой интерфейс (HUD)</strong> — сердечки, очки, таймер и кнопки управления.
          </p>
        </div>

        {/* Visual Comparison: Static Sprite -> Poses -> Rapid Frame Switch -> Running Animation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Stage 1: Single static sprite */}
          <div className="h-full rounded-2xl border border-[#CBD8D7] bg-white p-3.5 space-y-2.5 flex flex-col justify-between">
            <div className="text-sm font-extrabold text-[#52616B]">1. Одна картинка</div>
            <div className="h-24 rounded-xl bg-[#F4F8F7] border border-[#E4ECEB] flex items-center justify-center">
              <ChallengeRefMedia
                projectId={project.projectId}
                assetRef={heroIdleRef}
                fallbackSpriteKey="backup-hero"
                alt="Статичный спрайт героя"
                className="w-16 h-16 object-contain"
              />
            </div>
            <div className="text-sm text-[#52616B] leading-snug">
              Обычный спрайт сам по себе стоит на месте.
            </div>
          </div>

          {/* Stage 2: Multiple poses */}
          <div className="h-full rounded-2xl border border-[#CBD8D7] bg-white p-3.5 space-y-2.5 flex flex-col justify-between">
            <div className="text-sm font-extrabold text-[#52616B]">2. Несколько поз героя</div>
            <div className="h-24 rounded-xl bg-[#F4F8F7] border border-[#E4ECEB] px-2 flex items-center justify-center gap-1.5">
              {demoFrames.slice(0, 4).map((f, idx) => (
                <div
                  key={f.id}
                  className="w-12 h-16 rounded-lg bg-white border border-[#CBD8D7] flex flex-col items-center justify-center p-0.5"
                >
                  <ChallengeRefMedia
                    projectId={project.projectId}
                    assetRef={f.ref}
                    fallbackSpriteKey="backup-hero"
                    alt={f.label}
                    className={`w-10 h-10 object-contain ${
                      heroRunFrames.length < 2 && idx === 1
                        ? 'rotate-3'
                        : heroRunFrames.length < 2 && idx === 2
                          ? '-rotate-3'
                          : ''
                    }`}
                  />
                  <span className="text-[11px] font-bold text-[#52616B] leading-none">
                    #{idx + 1}
                  </span>
                </div>
              ))}
            </div>
            <div className="text-sm text-[#52616B] leading-snug">
              У каждого движения есть свои отдельные кадры.
            </div>
          </div>

          {/* Stage 3: Sequential frame switching */}
          <div className="h-full rounded-2xl border border-[#CBD8D7] bg-white p-3.5 space-y-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-[#5A42A0]">3. Смена кадров</span>
              <span className="text-xs font-bold text-[#5A42A0] tabular-nums">
                {(frameCursor % demoFrames.length) + 1}/{demoFrames.length}
              </span>
            </div>
            <div className="h-24 rounded-xl bg-[#F5F2FC] border border-[#9679DD]/35 px-2 flex items-center justify-center gap-1.5">
              {demoFrames.slice(0, 4).map((f, idx) => {
                const isCurrent = idx === frameCursor % demoFrames.length;
                return (
                  <div
                    key={f.id}
                    className={`w-12 h-16 rounded-lg border-2 flex flex-col items-center justify-center p-0.5 transition-all ${
                      isCurrent
                        ? 'bg-white border-[#6E52B8] scale-105 shadow-xs'
                        : 'bg-white/60 border-[#CBD8D7] opacity-55'
                    }`}
                  >
                    <ChallengeRefMedia
                      projectId={project.projectId}
                      assetRef={f.ref}
                      fallbackSpriteKey="backup-hero"
                      alt={f.label}
                      className="w-10 h-10 object-contain"
                    />
                    <span className="text-[11px] font-extrabold text-[#43346D] leading-none">
                      #{idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="text-sm text-[#52616B] leading-snug">
              Игра переключает кадр за кадром несколько раз в секунду.
            </div>
          </div>

          {/* Stage 4: Live final running animation */}
          <div className="h-full rounded-2xl border-2 border-[#20B5A7]/50 bg-white p-3.5 space-y-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-[#116E67]">4. Итоговая анимация</span>
              <button
                type="button"
                data-testid="toggle-sprite-anim-demo-btn"
                onClick={() => {
                  soundFx.playClick();
                  setAnimPlaying((v) => !v);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1 cursor-pointer"
              >
                {animPlaying ? (
                  <>
                    <Pause className="w-3 h-3" aria-hidden="true" />
                    <span>Пауза</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>Пуск</span>
                  </>
                )}
              </button>
            </div>
            <div className="relative h-24 rounded-xl bg-gradient-to-b from-[#EAF8F6] to-[#D6F1EC] border border-[#20B5A7]/30 overflow-hidden flex items-center justify-center">
              <div
                className={`transition-transform duration-100 ${animPlaying ? poseMotionClass : ''}`}
              >
                <ChallengeRefMedia
                  projectId={project.projectId}
                  assetRef={activeDemoFrame.ref}
                  fallbackSpriteKey="backup-hero"
                  alt="Живая анимация героя"
                  className="w-16 h-16 object-contain"
                />
              </div>
              <div className="absolute inset-x-0 bottom-0 h-3 bg-[#77B98A]/65 border-t border-[#4E9664]/50" />
            </div>
            <div className="text-sm text-[#52616B] leading-snug">
              Так неподвижные картинки превращаются в бег героя!
            </div>
          </div>
        </div>

        {/* 4 Clear Definitions (Strict Seesaw: Study vs Memory Check) */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-extrabold text-[#263746]">
              {cheatSheetVisible
                ? 'Запомни 4 главных понятия (при нажатии проверки подсказки скроются!):'
                : 'Подсказки спрятаны — ответь по памяти и открой задания ниже!'}
            </div>
            <button
              type="button"
              data-testid="toggle-term-cheatsheet-btn"
              onClick={() => {
                soundFx.playClick();
                setCheatSheetVisible((v) => !v);
              }}
              className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-extrabold cursor-pointer transition-colors ${
                cheatSheetVisible
                  ? 'border-[#6E52B8] bg-[#6E52B8] hover:bg-[#5A42A0] text-white shadow-xs'
                  : 'border-[#CBD8D7] bg-white hover:border-[#6E52B8] text-[#4B3687]'
              }`}
            >
              {cheatSheetVisible
                ? recallAttemptedCount > 0
                  ? 'Вернуться к проверке'
                  : 'Я запомнил — начать проверку!'
                : 'Посмотреть подсказки'}
            </button>
          </div>

          {cheatSheetVisible && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="h-full rounded-2xl bg-white border border-[#CBD8D7] p-4 space-y-2">
                <div className="flex items-center gap-2 font-display font-extrabold text-[17px] text-[#263746]">
                  <Layers className="w-5 h-5 text-[#20B5A7] shrink-0" aria-hidden="true" />
                  <span>Спрайт</span>
                </div>
                <p className="text-[14px] text-[#263746] leading-relaxed">
                  Отдельная картинка персонажа, предмета или врага без фона, которую двигает игра.
                </p>
              </div>

              <div className="h-full rounded-2xl bg-white border border-[#CBD8D7] p-4 space-y-2">
                <div className="flex items-center gap-2 font-display font-extrabold text-[17px] text-[#263746]">
                  <Film className="w-5 h-5 text-[#6E52B8] shrink-0" aria-hidden="true" />
                  <span>Кадр анимации</span>
                </div>
                <p className="text-[14px] text-[#263746] leading-relaxed">
                  Одна конкретная поза движения: шаг, замах, прыжок или стойка.
                </p>
              </div>

              <div className="h-full rounded-2xl bg-white border border-[#CBD8D7] p-4 space-y-2">
                <div className="flex items-center gap-2 font-display font-extrabold text-[17px] text-[#263746]">
                  <Sparkles className="w-5 h-5 text-[#D98B14] shrink-0" aria-hidden="true" />
                  <span>Анимация</span>
                </div>
                <p className="text-[14px] text-[#263746] leading-relaxed">
                  Быстрая смена кадров один за другим, из-за которой герой оживает.
                </p>
              </div>

              <div
                data-testid="hud-cheat-card"
                className="h-full rounded-2xl bg-white border border-[#CBD8D7] p-4 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-display font-extrabold text-[17px] text-[#263746]">
                    <Layout className="w-5 h-5 text-[#147D76] shrink-0" aria-hidden="true" />
                    <span>Интерфейс (HUD)</span>
                  </div>
                  <p className="text-[14px] text-[#263746] leading-relaxed">
                    Сердечки, очки, время и кнопки по краям экрана: они подсказывают игроку, как идут дела.
                  </p>
                </div>
                <div
                  aria-hidden="true"
                  className="rounded-xl border border-[#DFE9E7] bg-[#1D3238] px-2.5 py-2 flex items-center justify-between text-[11px] font-extrabold text-white"
                >
                  <span className="px-1.5 py-0.5 rounded bg-white/15 text-[#FF8CA3]">♥♥♥</span>
                  <span className="px-1.5 py-0.5 rounded bg-white/15 text-[#F8D66D] tabular-nums">
                    ★ 12 · 00:45
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Active Recall Mini-Quiz (hidden & locked while cheat-sheet is visible) */}
        <div
          data-testid="lesson3-term-recall-quiz"
          className={`rounded-2xl border-2 p-4 sm:p-5 space-y-4 transition-all ${
            cheatSheetVisible
              ? 'border-[#CBD8D7] bg-[#F4F8F7] opacity-60 pointer-events-none select-none'
              : 'border-[#9679DD]/40 bg-white'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] text-[#263746] flex items-center gap-2">
                {cheatSheetVisible && <Lock className="w-4 h-4 text-[#667D82]" aria-hidden="true" />}
                <span>Быстрая проверка по памяти: что ты запомнил?</span>
              </h3>
              <p className="text-xs sm:text-sm text-[#52616B]">
                {cheatSheetVisible
                  ? 'Варианты ответов скрыты, пока открыта шпаргалка выше.'
                  : 'Нажми на правильный вариант — Марк сразу подскажет, если перепутал.'}
              </p>
            </div>
            <span className="px-3 py-1 rounded-xl bg-[#F5F2FC] border border-[#9679DD]/35 text-xs font-extrabold text-[#4B3687] tabular-nums">
              Отвечено:{' '}
              {LESSON3_TERM_RECALL_QUESTIONS.filter((q) => termRecallQuiz[q.id]?.solved).length} /{' '}
              {LESSON3_TERM_RECALL_QUESTIONS.length}
            </span>
          </div>

          {cheatSheetVisible ? (
            <div
              data-testid="term-recall-locked-notice"
              className="rounded-xl border border-dashed border-[#CBD8D7] bg-white/80 p-5 text-center space-y-1.5"
            >
              <div className="text-sm font-extrabold text-[#263746]">
                Тест закрыт на время просмотра подсказок
              </div>
              <p className="text-xs sm:text-sm text-[#52616B]">
                Внимательно прочитай 4 карточки выше и нажми «Я запомнил — начать проверку!», чтобы открыть вопросы.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {LESSON3_TERM_RECALL_QUESTIONS.map((q) => {
                const saved = termRecallQuiz[q.id];
                const selectedId = saved?.selectedId;
                const isSolved = Boolean(saved?.solved);
                return (
                  <div
                    key={q.id}
                    data-testid={`term-recall-${q.id}`}
                    className={`rounded-2xl border p-3.5 space-y-2.5 ${
                      isSolved
                        ? 'bg-[#F4FBF9] border-[#20B5A7]/50'
                        : 'bg-[#F8FBFA] border-[#DFE9E7]'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#6E52B8]">{q.topicLabel}</div>
                    <div className="text-sm font-extrabold text-[#263746] leading-snug">
                      {q.question}
                    </div>
                    <div className="space-y-1.5">
                      {q.options.map((opt) => {
                        const chosen = selectedId === opt.id;
                        const isRight = chosen && opt.id === q.correctId;
                        const isWrong = chosen && opt.id !== q.correctId;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`term-recall-${q.id}-${opt.id}`}
                            onClick={() => {
                              setCheatSheetVisible(false);
                              if (opt.id === q.correctId) {
                                soundFx.playSuccess();
                              } else {
                                soundFx.playError();
                              }
                              onAnswerTermRecall?.(q.id, opt.id, q.correctId);
                            }}
                            className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs sm:text-[13px] font-bold flex items-start gap-2 cursor-pointer transition-colors ${
                              isRight
                                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                                : isWrong
                                  ? 'bg-[#FFF8EB] border-[#F3C54A] text-[#6E5109]'
                                  : 'bg-white border-[#CBD8D7] text-[#263746] hover:border-[#9679DD]'
                            }`}
                          >
                            <span className="uppercase font-extrabold shrink-0">{opt.id}.</span>
                            <span className="leading-snug">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    {selectedId && (
                      <div
                        className={`rounded-xl p-2.5 text-xs font-semibold leading-snug ${
                          selectedId === q.correctId
                            ? 'bg-[#EAF8F6] text-[#116E67]'
                            : 'bg-[#FFF8EB] text-[#6E5109]'
                        }`}
                      >
                        {selectedId === q.correctId ? q.markSuccessText : q.markHintText}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. Проверь, что ты запомнил! — 3 интерактивных испытания */}
      <Lesson3SequentialStage
        unlocked={challengesStageUnlocked}
        completed={allChallengesDone}
        lockHint="Спрячь подсказки и правильно ответь на все 4 вопроса по памяти выше — тогда откроются 3 испытания."
        testId="lesson3-challenges-stage"
      >
      <section
        ref={challengesSectionRef}
        id="lesson3-challenges-section"
        data-testid="lesson3-review-challenges"
        className="rounded-3xl border-2 border-[#20B5A7]/40 bg-[#F4FBF9] p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display font-extrabold text-[20px] sm:text-[22px] leading-snug text-[#263746]">
              Проверь, что ты запомнил!
            </h2>
            <p className="text-[15px] sm:text-base text-[#52616B] leading-relaxed">
              Ты уже многое умеешь. Давай проверим, как ты разобрался в создании игры!
            </p>
          </div>
          <div
            data-testid="challenges-progress-counter"
            className={`px-3.5 py-2 rounded-xl border text-sm font-extrabold ${
              allChallengesDone
                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                : 'bg-white border-[#CBD8D7] text-[#263746]'
            }`}
          >
            Выполнено испытаний: {completedCount} из 3
          </div>
        </div>

        {/* Испытание 1. Собери стартовый экран (Урок 1) */}
        <article
          data-testid="review-challenge-1"
          className="rounded-2xl border border-[#CBD8D7] bg-white p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-[#147D76]">
                Испытание 1 · Собери стартовый экран (Урок 1)
              </div>
              <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] leading-snug text-[#263746]">
                Из чего состоит стартовый экран игры?
              </h3>
              <p className="text-sm text-[#52616B] leading-relaxed">
                Перетащи каждый элемент на подходящее описание — или нажми сначала на карточку, а затем на её роль.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {challenge1Done && (
                <span
                  data-testid="challenge-1-done-badge"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7] text-sm font-extrabold text-[#116E67]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Пройдено</span>
                </span>
              )}
              {Object.keys(challenge1Matches).length > 0 && !challenge1Done && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setC1SelectedCard(null);
                    onUpdateChallenges({ reviewChallenge1Matches: {} });
                  }}
                  className="px-3 py-1 rounded-xl border border-[#CBD8D7] bg-[#F8FBFA] hover:bg-[#EDF3F2] text-sm font-bold text-[#52616B] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Сбросить</span>
                </button>
              )}
            </div>
          </div>

          {/* Draggable / Tappable Element Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {(['bg', 'title', 'play', 'hero'] as Challenge1ItemId[]).map((itemId) => {
              const isPlaced = c1PlacedValues.has(itemId);
              const isSelected = c1SelectedCard === itemId;
              return (
                <button
                  key={itemId}
                  type="button"
                  draggable
                  data-testid={`c1-card-${itemId}`}
                  onDragStart={(e) => {
                    setC1DraggingCard(itemId);
                    e.dataTransfer.setData('text/plain', itemId);
                  }}
                  onDragEnd={() => setC1DraggingCard(null)}
                  onClick={() => {
                    soundFx.playClick();
                    setC1SelectedCard((prev) => (prev === itemId ? null : itemId));
                  }}
                  className={`rounded-xl border-2 p-2.5 text-left flex flex-col gap-2 transition-all cursor-grab active:cursor-grabbing ${
                    isSelected
                      ? 'border-[#6E52B8] bg-[#F5F2FC] shadow-xs'
                      : isPlaced
                        ? 'border-[#CBD8D7] bg-[#F4F8F7] opacity-60'
                        : 'border-[#CBD8D7] bg-white hover:border-[#20B5A7]'
                  }`}
                >
                  {renderChallenge1Thumbnail(itemId)}
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[15px] font-extrabold text-[#263746]">
                      {CHALLENGE1_LABELS[itemId]}
                    </span>
                    <GripVertical className="w-4 h-4 text-[#52616B] shrink-0" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Matching Target Slots */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {CHALLENGE1_TARGETS.map((target) => {
              const assignedId = challenge1Matches[target.slotId] as Challenge1ItemId | undefined;
              const isMismatch = c1MismatchSlots.includes(target.slotId);
              const isCorrectInDone = challenge1Done && assignedId === target.slotId;
              return (
                <div
                  key={target.slotId}
                  data-testid={`c1-slot-${target.slotId}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const raw = (e.dataTransfer.getData('text/plain') ||
                      c1DraggingCard) as Challenge1ItemId | '';
                    if (raw && raw in CHALLENGE1_LABELS) {
                      placeChallenge1Item(target.slotId, raw);
                    }
                  }}
                  onClick={() => {
                    if (c1SelectedCard) {
                      placeChallenge1Item(target.slotId, c1SelectedCard);
                    } else if (assignedId && !challenge1Done) {
                      clearChallenge1Slot(target.slotId);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (c1SelectedCard) {
                        placeChallenge1Item(target.slotId, c1SelectedCard);
                      } else if (assignedId && !challenge1Done) {
                        clearChallenge1Slot(target.slotId);
                      }
                    }
                  }}
                  className={`rounded-xl border-2 p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isCorrectInDone
                      ? 'border-[#20B5A7] bg-[#EAF8F6]'
                      : isMismatch
                        ? 'border-[#F3C54A] bg-[#FFF8EB]'
                        : c1SelectedCard
                          ? 'border-dashed border-[#6E52B8] bg-[#F5F2FC]/40 hover:bg-[#F5F2FC]/70'
                          : 'border-[#CBD8D7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[15px] font-bold text-[#263746] leading-snug">
                      → {target.description}
                    </div>
                    <div className="text-sm text-[#52616B]">
                      {assignedId
                        ? `Выбрано: ${CHALLENGE1_LABELS[assignedId]}`
                        : c1SelectedCard
                          ? `Нажми, чтобы поставить «${CHALLENGE1_LABELS[c1SelectedCard]}»`
                          : 'Перетащи сюда нужный элемент'}
                    </div>
                  </div>
                  {assignedId ? (
                    <div className="flex items-center gap-2 shrink-0">
                      {renderChallenge1Thumbnail(assignedId, true)}
                    </div>
                  ) : (
                    <div className="w-14 h-10 rounded-lg border border-dashed border-[#CBD8D7] bg-white flex items-center justify-center text-sm font-bold text-[#52616B] shrink-0">
                      ?
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {c1AllFilled && c1MismatchSlots.length > 0 && !challenge1Done && (
            <div
              data-testid="c1-hint"
              className="rounded-xl bg-[#FFF8EB] border border-[#F3C54A] p-3.5 flex items-start gap-2.5 text-sm text-[#6E5109]"
            >
              <AlertCircle className="w-5 h-5 text-[#D98B14] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Почти готово! Проверь выделенные жёлтым пары: подумай, что помогает узнать игру по тексту, что задаёт мир позади, кто главный персонаж и какая кнопка начинает игру. Нажми на пару, чтобы переставить элемент.
              </span>
            </div>
          )}

          {challenge1Done && (
            <div className="space-y-4">
              <div
                data-testid="c1-explanation"
                className="rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 p-4 flex items-start gap-3 text-[15px] text-[#116E67]"
              >
                <CheckCircle2 className="w-5 h-5 text-[#147D76] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-2">
                  <div className="font-extrabold">
                    Отлично! Ты правильно разобрался в устройстве игрового меню!
                  </div>
                  <div className="space-y-1 leading-relaxed">
                    <div className="font-bold">У каждого элемента своя задача:</div>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>Фон помогает представить мир, в котором будет происходить игра.</li>
                      <li>Название позволяет узнать, как называется твоя игра.</li>
                      <li>Герой знакомит игрока с главным персонажем.</li>
                      <li>Кнопка PLAY запускает приключение.</li>
                    </ul>
                  </div>
                </div>
              </div>

              <Challenge1StartMenuDemo
                projectId={project.projectId}
                bgRef={startBgRef || startArtworkRef}
                levelBgRef={level1?.backgroundRef}
                heroRef={heroIdleRef}
                platformRef={level1PlatformRef}
                portalRef={level1PortalRef}
                gameTitle={gameTitleDisplay}
                justCompletedKey={c1AnimNonce}
              />
            </div>
          )}
        </article>

        {/* Испытание 2. Как оживает герой? (Урок 2) */}
        <Lesson3SequentialStage
          unlocked={challengesStageUnlocked && challenge1Done}
          completed={challenge2Done}
          lockHint="Сначала заверши Испытание 1 выше — и откроется Испытание 2."
        >
        <article
          data-testid="review-challenge-2"
          className="rounded-2xl border border-[#CBD8D7] bg-white p-4 sm:p-5 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-[#147D76]">
                Испытание 2 · Как оживает герой? (Урок 2)
              </div>
              <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] leading-snug text-[#263746]">
                Соедини движение и позу героя
              </h3>
              <p className="text-sm text-[#52616B] leading-relaxed">
                Перетащи картинку героя на подходящее действие — или нажми сначала на карточку позы, а затем на описание.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {challenge2Done && (
                <span
                  data-testid="challenge-2-done-badge"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7] text-sm font-extrabold text-[#116E67]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Пройдено</span>
                </span>
              )}
              {Object.keys(challenge2Matches).length > 0 && !challenge2Done && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setC2SelectedPose(null);
                    onUpdateChallenges({ reviewChallenge2Matches: {} });
                  }}
                  className="px-3 py-1 rounded-xl border border-[#CBD8D7] bg-[#F8FBFA] hover:bg-[#EDF3F2] text-sm font-bold text-[#52616B] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Сбросить позы</span>
                </button>
              )}
            </div>
          </div>

          {/* Pose Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {POSE_CARD_ORDER.map((poseId) => {
              const isPlaced = c2PlacedValues.has(poseId);
              const isSelected = c2SelectedPose === poseId;
              const poseCardLabel = c2ShowPoseNames
                ? POSE_REVEALED_LABELS[poseId]
                : POSE_NEUTRAL_LABELS[poseId];
              return (
                <button
                  key={poseId}
                  type="button"
                  draggable
                  data-testid={`c2-card-${poseId}`}
                  onDragStart={(e) => {
                    setC2DraggingPose(poseId);
                    e.dataTransfer.setData('text/plain', poseId);
                  }}
                  onDragEnd={() => setC2DraggingPose(null)}
                  onClick={() => {
                    soundFx.playClick();
                    setC2SelectedPose((prev) => (prev === poseId ? null : poseId));
                  }}
                  className={`rounded-xl border-2 p-2.5 text-left flex flex-col gap-2 transition-all cursor-grab active:cursor-grabbing ${
                    isSelected
                      ? 'border-[#6E52B8] bg-[#F5F2FC] shadow-xs'
                      : isPlaced
                        ? 'border-[#CBD8D7] bg-[#F4F8F7] opacity-60'
                        : 'border-[#CBD8D7] bg-white hover:border-[#20B5A7]'
                  }`}
                >
                  {renderChallenge2Thumbnail(poseId)}
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[15px] font-extrabold text-[#263746]">
                      {poseCardLabel}
                    </span>
                    <GripVertical className="w-4 h-4 text-[#52616B] shrink-0" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Pose Targets */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {CHALLENGE2_TARGETS.map((target) => {
              const assignedId = challenge2Matches[target.slotId] as Challenge2PoseId | undefined;
              const isMismatch = c2MismatchSlots.includes(target.slotId);
              const isCorrectPose = (challenge2Done || c2PosesSolved) && assignedId === target.slotId;
              const assignedLabel = assignedId
                ? c2ShowPoseNames
                  ? POSE_REVEALED_LABELS[assignedId]
                  : POSE_NEUTRAL_LABELS[assignedId]
                : '';
              const selectedLabel = c2SelectedPose
                ? c2ShowPoseNames
                  ? POSE_REVEALED_LABELS[c2SelectedPose]
                  : POSE_NEUTRAL_LABELS[c2SelectedPose]
                : '';
              return (
                <div
                  key={target.slotId}
                  data-testid={`c2-slot-${target.slotId}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const raw = (e.dataTransfer.getData('text/plain') ||
                      c2DraggingPose) as Challenge2PoseId | '';
                    if (raw && raw in POSE_NEUTRAL_LABELS) {
                      placeChallenge2Pose(target.slotId, raw);
                    }
                  }}
                  onClick={() => {
                    if (c2SelectedPose) {
                      placeChallenge2Pose(target.slotId, c2SelectedPose);
                    } else if (assignedId && !challenge2Done) {
                      clearChallenge2Slot(target.slotId);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (c2SelectedPose) {
                        placeChallenge2Pose(target.slotId, c2SelectedPose);
                      } else if (assignedId && !challenge2Done) {
                        clearChallenge2Slot(target.slotId);
                      }
                    }
                  }}
                  className={`rounded-xl border-2 p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isCorrectPose
                      ? 'border-[#20B5A7] bg-[#EAF8F6]'
                      : isMismatch
                        ? 'border-[#F3C54A] bg-[#FFF8EB]'
                        : c2SelectedPose
                          ? 'border-dashed border-[#6E52B8] bg-[#F5F2FC]/40 hover:bg-[#F5F2FC]/70'
                          : 'border-[#CBD8D7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[15px] font-bold text-[#263746] leading-snug">
                      → {target.description}
                    </div>
                    <div className="text-sm text-[#52616B]">
                      {assignedId
                        ? `Выбрано: ${assignedLabel}`
                        : c2SelectedPose
                          ? `Нажми, чтобы поставить «${selectedLabel}»`
                          : 'Перетащи сюда нужную позу'}
                    </div>
                  </div>
                  {assignedId ? (
                    renderChallenge2Thumbnail(assignedId, true)
                  ) : (
                    <div className="w-14 h-10 rounded-lg border border-dashed border-[#CBD8D7] bg-white flex items-center justify-center text-sm font-bold text-[#52616B] shrink-0">
                      ?
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {c2AllFilled && c2MismatchSlots.length > 0 && !challenge2Done && (
            <div
              data-testid="c2-poses-hint"
              className="rounded-xl bg-[#FFF8EB] border border-[#F3C54A] p-3.5 flex items-start gap-2.5 text-sm text-[#6E5109]"
            >
              <AlertCircle className="w-5 h-5 text-[#D98B14] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Некоторые позы перепутались. Обрати внимание на положение героя: стоит спокойно на опоре, наклонился вперёд в движении, взлетает вверх или опускается вниз. Нажми на пару, чтобы поменять позу.
              </span>
            </div>
          )}

          {/* Follow-up Question in Challenge 2 */}
          <div className="pt-3 border-t border-[#E4ECEB] space-y-3">
            <div className="text-[16px] font-extrabold text-[#263746]">
              Вопрос: Представь, что мы оставили только одну картинку героя. Сможет ли он продолжать двигаться по уровню? Что изменится?
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {CHALLENGE2_QUESTION_OPTIONS.map((opt) => {
                const isSelected = challenge2QuestionAnswer === opt.id;
                const isCorrectChosen = isSelected && opt.id === 'a';
                const isWrongChosen = isSelected && opt.id !== 'a';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`c2-question-option-${opt.id}`}
                    onClick={() => handleSelectChallenge2Question(opt.id)}
                    className={`w-full rounded-xl border-2 p-3.5 text-left flex items-center gap-3 cursor-pointer transition-colors ${
                      isCorrectChosen
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : isWrongChosen
                          ? 'bg-[#FFF8EB] border-[#F3C54A] text-[#6E5109]'
                          : 'bg-[#F8FBFA] border-[#CBD8D7] text-[#263746] hover:border-[#20B5A7]'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg border text-sm font-extrabold flex items-center justify-center shrink-0 ${
                        isCorrectChosen
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : isWrongChosen
                            ? 'bg-[#F3C54A] border-[#F3C54A] text-[#263746]'
                            : 'bg-white border-[#CBD8D7] text-[#263746]'
                      }`}
                    >
                      {opt.letter}
                    </span>
                    <span className="text-[15px] font-bold leading-snug">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {challenge2QuestionAnswer && challenge2QuestionAnswer !== 'a' && (
              <div
                data-testid="c2-question-hint"
                className="rounded-xl bg-[#FFF8EB] border border-[#F3C54A] p-3.5 flex items-start gap-2.5 text-sm text-[#6E5109]"
              >
                <AlertCircle className="w-5 h-5 text-[#D98B14] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Подумай: игра перемещает спрайт по экрану при нажатии клавиш, но не может сама нарисовать или додумать новые позы. Попробуй другой ответ!
                </span>
              </div>
            )}
          </div>

          {(challenge2Done || c2QuestionSolved) && (
            <div className="space-y-4">
              <div
                data-testid="c2-explanation"
                className="rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 p-4 flex items-start gap-3 text-[15px] text-[#116E67]"
              >
                <CheckCircle2 className="w-5 h-5 text-[#147D76] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Верно! Движение героя по уровню и смена его поз — разные вещи. Игра может перемещать одну картинку, но для выразительного бега нужны разные кадры.
                </span>
              </div>

              <Challenge2SpriteModeDemo
                projectId={project.projectId}
                heroIdleRef={heroIdleRef}
                heroRunFrames={heroRunFrames}
                heroRunFallbackRef={heroRunRef}
                justCompletedKey={c2AnimNonce}
              />
            </div>
          )}
        </article>
        </Lesson3SequentialStage>

        {/* Испытание 3. Найди ошибку на игровом уровне (Урок 2) */}
        <Lesson3SequentialStage
          unlocked={challengesStageUnlocked && challenge1Done && challenge2Done}
          completed={challenge3Done}
          lockHint="Сначала заверши Испытание 2 выше — и откроется Испытание 3."
        >
        <article
          data-testid="review-challenge-3"
          className="rounded-2xl border border-[#CBD8D7] bg-white p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-[#147D76]">
                Испытание 3 · Найди ошибку на игровом уровне (Урок 2)
              </div>
              <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] leading-snug text-[#263746]">
                Сможет ли герой добраться до финиша?
              </h3>
              <p className="text-sm text-[#52616B] leading-relaxed">
                Посмотри на проблемный участок уровня ниже: герой не перелетает широкую пропасть, а на месте приземления ещё и стоит опасный шип. Выбери решения, которые помогут исправить маршрут.
              </p>
            </div>
            {(challenge3Done || c3Eval.solved) && (
              <span
                data-testid="challenge-3-done-badge"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7] text-sm font-extrabold text-[#116E67] shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Пройдено</span>
              </span>
            )}
          </div>

          {/* Animated Broken vs Fixed Route Simulation */}
          <Challenge3RouteSimulation
            projectId={project.projectId}
            heroRef={heroIdleRef}
            hazardRef={level1HazardRef}
            portalRef={level1PortalRef}
            solved={c3Eval.solved}
            selectedAnswers={challenge3Answers}
            justSolvedKey={c3AnimNonce}
          />

          {/* Prominent Multi-select Banner BEFORE options */}
          <div
            data-testid="c3-multiselect-notice"
            className="rounded-xl bg-[#F5F2FC] border-2 border-[#9679DD]/55 px-4 py-3 text-[15px] sm:text-base font-extrabold text-[#43346D]"
          >
            Можно выбрать несколько ответов. Отметь все подходящие решения.
          </div>

          {/* Multi-select Checkbox Options */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {CHALLENGE3_OPTIONS.map((opt) => {
              const selected = challenge3Answers.includes(opt.id);
              const isInvalid = opt.id === 'change_bg';
              const showAsValid = selected && !isInvalid;
              const showAsWarning = selected && isInvalid;
              return (
                <label
                  key={opt.id}
                  data-testid={`c3-option-${opt.id}`}
                  className={`rounded-xl border-2 p-3.5 text-left flex items-start gap-3 cursor-pointer transition-colors ${
                    showAsValid
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : showAsWarning
                        ? 'bg-[#FFF8EB] border-[#F3C54A] text-[#6E5109]'
                        : 'bg-[#F8FBFA] border-[#CBD8D7] text-[#263746] hover:border-[#20B5A7]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleChallenge3Option(opt.id)}
                    className="mt-1 w-5 h-5 rounded border-[#CBD8D7] text-[#147D76] accent-[#20B5A7] shrink-0 cursor-pointer"
                  />
                  <span className="text-[15px] font-bold leading-snug">{opt.label}</span>
                </label>
              );
            })}
          </div>

          {c3Eval.status === 'invalid_bg' && (
            <div
              data-testid="c3-hint"
              className="rounded-xl bg-[#FFF8EB] border border-[#F3C54A] p-3.5 flex items-start gap-2.5 text-sm text-[#6E5109]"
            >
              <AlertCircle className="w-5 h-5 text-[#D98B14] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Изменение фона сделает игру красивее, но сможет ли оно помочь герою перепрыгнуть пропасть?
              </span>
            </div>
          )}

          {c3Eval.status === 'partial_gap_only' && (
            <div
              data-testid="c3-hint"
              className="rounded-xl bg-[#FFF8EB] border border-[#F3C54A] p-3.5 flex items-start gap-2.5 text-sm text-[#6E5109]"
            >
              <AlertCircle className="w-5 h-5 text-[#D98B14] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Ты уже исправил одну проблему. Но проверь ещё место, где герой должен приземлиться. Не забывай об опасности!
              </span>
            </div>
          )}

          {c3Eval.status === 'partial_obstacle_only' && (
            <div
              data-testid="c3-hint"
              className="rounded-xl bg-[#FFF8EB] border border-[#F3C54A] p-3.5 flex items-start gap-2.5 text-sm text-[#6E5109]"
            >
              <AlertCircle className="w-5 h-5 text-[#D98B14] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Ты убрал шип с места приземления! Но проверь: сможет ли герой перепрыгнуть такую широкую пропасть? Отметь ещё решение для прыжка.
              </span>
            </div>
          )}

          {c3Eval.solved && (
            <div
              data-testid="c3-explanation"
              className="rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 p-4 flex items-start gap-3 text-[15px] text-[#116E67]"
            >
              <CheckCircle2 className="w-5 h-5 text-[#147D76] shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-relaxed font-semibold">
                Отлично! Ты исправил маршрут и помог герою добраться до финиша. Геймдизайнер не только создаёт препятствия, но и проверяет, сможет ли игрок преодолеть их.
              </span>
            </div>
          )}
        </article>
        </Lesson3SequentialStage>

        {continueReminder && !allChallengesDone && (
          <div
            data-testid="challenges-incomplete-reminder"
            className="rounded-xl bg-[#FFF8EB] border border-[#F3C54A] p-3.5 flex items-center gap-2.5 text-[15px] text-[#6E5109]"
          >
            <AlertCircle className="w-5 h-5 shrink-0 text-[#D99B14]" aria-hidden="true" />
            <span>
              Осталось пройти: {!challenge1Done ? 'Испытание 1' : ''}
              {!challenge1Done && (!challenge2Done || !challenge3Done) ? ', ' : ''}
              {!challenge2Done ? 'Испытание 2' : ''}
              {!challenge2Done && !challenge3Done ? ', ' : ''}
              {!challenge3Done ? 'Испытание 3' : ''}. После этого откроется создание вступления!
            </span>
          </div>
        )}
      </section>
      </Lesson3SequentialStage>

      {/* 4. Рефлексия: Оглянись назад: что ты уже умеешь? */}
      <Lesson3SequentialStage
        unlocked={challengesStageUnlocked && allChallengesDone}
        lockHint="Заверши все 3 испытания выше, чтобы открыть рефлексию и план урока."
      >
      <section
        data-testid="lesson3-reflection-block"
        className="rounded-3xl border border-[#CBD8D7] bg-white p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <MessageSquareHeart className="w-6 h-6 text-[#6E52B8] shrink-0" aria-hidden="true" />
            <h2 className="font-display font-extrabold text-[20px] sm:text-[22px] leading-snug text-[#263746]">
              Оглянись назад: что ты уже умеешь?
            </h2>
          </div>
          <span className="text-sm font-semibold text-[#52616B]">по желанию</span>
        </div>

        {/* Вопрос 1 (множественный выбор + Свой вариант) */}
        <div className="space-y-3" data-testid="reflection-q1">
          <div className="space-y-0.5">
            <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] text-[#263746]">
              1. Что ты теперь умеешь создавать?
            </h3>
            <p className="text-sm text-[#52616B]">Можно отметить сразу несколько вариантов.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {REFLECTION_Q1_OPTIONS.map((opt) => {
              const active = reflection.abilities.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  data-testid={`reflection-q1-${opt}`}
                  onClick={() => toggleAbility(opt)}
                  className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border-2 text-[15px] font-bold text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#F5F2FC] border-[#6E52B8] text-[#3B2A70]'
                      : 'bg-[#F8FBFA] border-[#CBD8D7] text-[#263746] hover:border-[#9679DD]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                        : 'bg-white border-[#CBD8D7] text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <span className="leading-snug">{opt}</span>
                </button>
              );
            })}
            <button
              type="button"
              data-testid="reflection-q1-custom-toggle"
              onClick={() => toggleAbility(CUSTOM_OPTION_KEY)}
              className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border-2 text-[15px] font-bold text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                abilitiesHasCustom
                  ? 'bg-[#F5F2FC] border-[#6E52B8] text-[#3B2A70]'
                  : 'bg-[#F8FBFA] border-[#CBD8D7] text-[#263746] hover:border-[#9679DD]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                  abilitiesHasCustom
                    ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                    : 'bg-white border-[#CBD8D7] text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </span>
              <span className="leading-snug">Свой вариант</span>
            </button>
          </div>
          {abilitiesHasCustom && (
            <input
              type="text"
              data-testid="reflection-q1-custom-input"
              value={reflection.abilitiesCustom || ''}
              onChange={(e) =>
                onUpdateReflection({
                  ...reflection,
                  abilitiesCustom: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
              placeholder="Напиши, чему ещё ты научился..."
              className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#9679DD] bg-[#F8FBFA] focus:bg-white text-[15px] text-[#263746] focus:outline-hidden"
            />
          )}
        </div>

        {/* Вопрос 2 (одиночный выбор + Свой вариант) */}
        <div className="space-y-3 pt-2 border-t border-[#E8EFEF]" data-testid="reflection-q2">
          <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] text-[#263746]">
            2. Что тебе больше всего понравилось создавать?
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {REFLECTION_Q2_OPTIONS.map((opt) => {
              const active = reflection.likedMost === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  data-testid={`reflection-q2-${opt}`}
                  onClick={() => {
                    soundFx.playClick();
                    onUpdateReflection({
                      ...reflection,
                      likedMost: opt,
                      updatedAt: new Date().toISOString(),
                    });
                  }}
                  className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border-2 text-[15px] font-bold text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-[#F8FBFA] border-[#CBD8D7] text-[#263746] hover:border-[#20B5A7]'
                  }`}
                >
                  <span className="leading-snug">{opt}</span>
                  {active && <CheckCircle2 className="w-5 h-5 text-[#147D76] shrink-0" />}
                </button>
              );
            })}
            <button
              type="button"
              data-testid="reflection-q2-custom-toggle"
              onClick={() => {
                soundFx.playClick();
                onUpdateReflection({
                  ...reflection,
                  likedMost: CUSTOM_OPTION_KEY,
                  updatedAt: new Date().toISOString(),
                });
              }}
              className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border-2 text-[15px] font-bold text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                reflection.likedMost === CUSTOM_OPTION_KEY
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                  : 'bg-[#F8FBFA] border-[#CBD8D7] text-[#263746] hover:border-[#20B5A7]'
              }`}
            >
              <span className="leading-snug">Свой вариант</span>
              {reflection.likedMost === CUSTOM_OPTION_KEY && (
                <CheckCircle2 className="w-5 h-5 text-[#147D76] shrink-0" />
              )}
            </button>
          </div>
          {reflection.likedMost === CUSTOM_OPTION_KEY && (
            <input
              type="text"
              data-testid="reflection-q2-custom-input"
              value={reflection.likedMostCustom || ''}
              onChange={(e) =>
                onUpdateReflection({
                  ...reflection,
                  likedMostCustom: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
              placeholder="Напиши, что именно тебе понравилось"
              className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#20B5A7] bg-[#F8FBFA] focus:bg-white text-[15px] text-[#263746] focus:outline-hidden"
            />
          )}
        </div>

        {/* Вопрос 3 (одиночный выбор + Свой вариант) */}
        <div className="space-y-3 pt-2 border-t border-[#E8EFEF]" data-testid="reflection-q3">
          <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] text-[#263746]">
            3. Что оказалось самым сложным?
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {REFLECTION_Q3_OPTIONS.map((opt) => {
              const active = reflection.hardestPart === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  data-testid={`reflection-q3-${opt}`}
                  onClick={() => {
                    soundFx.playClick();
                    onUpdateReflection({
                      ...reflection,
                      hardestPart: opt,
                      updatedAt: new Date().toISOString(),
                    });
                  }}
                  className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border-2 text-[15px] font-bold text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#FFF8EB] border-[#D98B14] text-[#6E5109]'
                      : 'bg-[#F8FBFA] border-[#CBD8D7] text-[#263746] hover:border-[#D98B14]'
                  }`}
                >
                  <span className="leading-snug">{opt}</span>
                  {active && <CheckCircle2 className="w-5 h-5 text-[#D98B14] shrink-0" />}
                </button>
              );
            })}
            <button
              type="button"
              data-testid="reflection-q3-custom-toggle"
              onClick={() => {
                soundFx.playClick();
                onUpdateReflection({
                  ...reflection,
                  hardestPart: CUSTOM_OPTION_KEY,
                  updatedAt: new Date().toISOString(),
                });
              }}
              className={`min-h-[46px] px-3.5 py-2.5 rounded-xl border-2 text-[15px] font-bold text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                reflection.hardestPart === CUSTOM_OPTION_KEY
                  ? 'bg-[#FFF8EB] border-[#D98B14] text-[#6E5109]'
                  : 'bg-[#F8FBFA] border-[#CBD8D7] text-[#263746] hover:border-[#D98B14]'
              }`}
            >
              <span className="leading-snug">Свой вариант</span>
              {reflection.hardestPart === CUSTOM_OPTION_KEY && (
                <CheckCircle2 className="w-5 h-5 text-[#D98B14] shrink-0" />
              )}
            </button>
          </div>
          {reflection.hardestPart === CUSTOM_OPTION_KEY && (
            <input
              type="text"
              data-testid="reflection-q3-custom-input"
              value={reflection.hardestPartCustom || ''}
              onChange={(e) =>
                onUpdateReflection({
                  ...reflection,
                  hardestPartCustom: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
              placeholder="Напиши, что показалось самым сложным..."
              className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#D98B14] bg-[#F8FBFA] focus:bg-white text-[15px] text-[#263746] focus:outline-hidden"
            />
          )}
        </div>
      </section>

      {/* 5. А теперь создадим новые возможности для твоей игры! */}
      <section className="space-y-4" data-testid="lesson3-upcoming-features">
        <div className="space-y-1">
          <h2 className="font-display font-extrabold text-[20px] sm:text-[22px] leading-snug text-[#263746]">
            А теперь создадим новые возможности для твоей игры!
          </h2>
          <p className="text-[15px] sm:text-base text-[#52616B] leading-relaxed">
            В этом уроке ты создашь собственные игровые элементы и соберёшь второй уровень
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {UPCOMING_FEATURES.map((card) => (
            <article
              key={card.id}
              className="h-full rounded-2xl border border-[#CBD8D7] bg-white p-3.5 flex flex-col gap-3 shadow-[0_2px_8px_rgba(38,55,70,0.04)]"
            >
              {card.renderPreview()}
              <div className="space-y-1 px-0.5 flex-1">
                <h3 className="font-display font-extrabold text-[17px] sm:text-[18px] leading-snug text-[#263746]">
                  {card.title}
                </h3>
                <p className="text-[15px] text-[#263746] leading-relaxed">{card.desc}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      </Lesson3SequentialStage>

      {/* 6. Как прошёл шаг (строго над кнопкой перехода) */}
      <Lesson3StepFeedbackBar
        project={project}
        stepId="m3-s0-intro"
        onUpdateProject={onUpdateProject}
        locked={!(challengesStageUnlocked && allChallengesDone)}
        lockHint="Сначала закончи проверку понятий и все 3 испытания выше — потом оцени, как прошёл этот шаг."
      />

      {/* 7. Переход на страницу 2 */}
      <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#E4ECEB]">
        <p className="text-sm sm:text-[15px] text-[#52616B]">
          {canProceedReview
            ? 'Отлично, повторение пройдено! На следующей странице придумаем вступление к твоей игре.'
            : challengesStageUnlocked && allChallengesDone
              ? 'Выбери настроение и сложность выше, чтобы перейти к следующему экрану.'
              : 'Пройди проверку понятий и все 3 испытания выше, чтобы открыть создание вступления.'}
        </p>
        <button
          type="button"
          data-testid="lesson3-review-continue-btn"
          disabled={!canProceedReview}
          onClick={handleContinueClick}
          className={`btn-game min-h-[48px] px-6 py-3 text-[15px] sm:text-base whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
            canProceedReview ? 'btn-game-primary' : 'bg-[#DFE9E7] text-[#263746]'
          }`}
        >
          <span>Я готов перейти</span>
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
