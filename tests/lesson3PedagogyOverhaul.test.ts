import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  LESSON3_FINAL_BLITZ_QUESTIONS,
  LESSON3_ORDERED_STEP_IDS,
  LESSON3_PNG_CHECK_QUESTION,
  LESSON3_STEP_WARMUPS,
  LESSON3_TERM_RECALL_QUESTIONS,
  buildLesson3TeacherSummary,
  isLesson3StepFeedbackComplete,
  recordQuizAttempt,
} from '../src/data/lesson3Pedagogy.ts';
import { MISSION_03_V3 } from '../src/data/missionsV3.ts';
import { createNewProject, normalizeLoadedProject } from '../src/storage/projectFactory.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('Lesson 3 Pedagogy Overhaul: 120-min schedule metadata, exact recall questions, warmups (steps 2-8), and 5-question blitz', () => {
  assert.equal(MISSION_03_V3.steps.length, 8);
  assert.ok(MISSION_03_V3.durationLabel.includes('120'));
  assert.ok(MISSION_03_V3.durationLabel.includes('15'));

  assert.equal(LESSON3_TERM_RECALL_QUESTIONS.length, 4);
  assert.deepEqual(
    LESSON3_TERM_RECALL_QUESTIONS.map((q) => q.topicLabel),
    ['Спрайт', 'Кадр анимации', 'Анимация', 'Интерфейс игры'],
  );
  assert.equal(LESSON3_PNG_CHECK_QUESTION.options.length, 3);

  const expectedWarmupSteps = [
    'm3-s1-attack',
    'm3-s2-platform',
    'm3-s3-bonus',
    'm3-s4-decor',
    'm3-s5-panorama',
    'm3-s5b-sound',
    'm3-s6-level2',
  ];
  for (const stepId of expectedWarmupSteps) {
    assert.ok(LESSON3_STEP_WARMUPS[stepId], `Warmup missing for ${stepId}`);
    assert.equal(LESSON3_STEP_WARMUPS[stepId].options.length, 3);
  }

  assert.equal(LESSON3_FINAL_BLITZ_QUESTIONS.length, 5);
  assert.equal(LESSON3_ORDERED_STEP_IDS.length, 8);
});

test('Lesson 3 Pedagogy Overhaul: quiz attempt tracking, teacher summary analytics, and backward-compatible project loading', () => {
  // First-try correct stays true across retries
  const firstRight = recordQuizAttempt(undefined, 'a', 'a');
  assert.equal(firstRight.attempts, 1);
  assert.equal(firstRight.correctOnFirstTry, true);
  assert.equal(firstRight.solved, true);

  // Wrong then right marks assisted (correctOnFirstTry = false, solved = true)
  const firstWrong = recordQuizAttempt(undefined, 'b', 'a');
  assert.equal(firstWrong.attempts, 1);
  assert.equal(firstWrong.correctOnFirstTry, false);
  assert.equal(firstWrong.solved, false);

  const corrected = recordQuizAttempt(firstWrong, 'a', 'a');
  assert.equal(corrected.attempts, 2);
  assert.equal(corrected.correctOnFirstTry, false);
  assert.equal(corrected.solved, true);

  const proj = createNewProject('Артём', 'Кристальный замок');
  proj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'completed',
    steps: {},
    lesson3: {
      termRecallQuiz: {
        recall_sprite: firstRight,
        recall_frame: corrected,
      },
      warmupAnswers: {
        'm3-s2-platform': firstRight,
        'm3-s4-decor': corrected,
      },
      finalKnowledgeBlitz: {
        blitz_sprite_frame: firstRight,
      },
      stepFeedback: {
        'm3-s1-attack': {
          difficulty: 'hard',
          mood: 'tired',
          topicTag: 'Убрать фон (PNG)',
          updatedAt: new Date().toISOString(),
        },
        'm3-s2-platform': {
          difficulty: 'easy',
          mood: 'great',
          updatedAt: new Date().toISOString(),
        },
      },
    },
  };

  const normalized = normalizeLoadedProject(proj);
  const summary = buildLesson3TeacherSummary(normalized);
  assert.equal(summary.recallTotal, 4);
  assert.equal(summary.recallSolved, 2);
  assert.equal(summary.recallFirstTry, 1);
  assert.equal(summary.warmupSolved, 2);
  assert.equal(summary.warmupFirstTry, 1);
  assert.equal(summary.blitzSolved, 1);
  assert.equal(summary.feedbackCount, 2);
  assert.equal(summary.hardSteps.length, 1);
  assert.equal(summary.hardSteps[0].stepId, 'm3-s1-attack');
  assert.equal(summary.tiredSteps.length, 1);
  assert.deepEqual(summary.troubleTopics, [
    'Кадр анимации (повторение)',
    'Слой декора и столкновения (разминка)',
  ]);
  assert.equal(summary.issueTagCounts[0].tag, 'Убрать фон (PNG)');
  assert.equal(summary.issueTagCounts[0].count, 1);

  assert.equal(isLesson3StepFeedbackComplete(normalized, 'm3-s1-attack'), true);
  assert.equal(isLesson3StepFeedbackComplete(normalized, 'm3-s3-bonus'), false);
});

test('Lesson 3 UI & Safety Contracts: zero 18+ age warnings, direct pose actions, large instruction/link controls, break badge & feedback bar', () => {
  const filesToCheckNo18Plus = [
    'src/components/common/AssetBackgroundHelp.tsx',
    'src/components/mission-runner/steps/PromptBuilder.tsx',
    'src/components/mission-runner/steps/Lesson3AttackStep.tsx',
    'src/components/mission-runner/steps/Lesson3CraftAssetStep.tsx',
    'src/components/mission-runner/steps/Lesson3BonusStep.tsx',
    'src/components/mission-runner/steps/Lesson3DecorStep.tsx',
    'src/components/mission-runner/steps/Lesson3PanoramaStep.tsx',
    'src/components/mission-runner/steps/Lesson3SoundStep.tsx',
  ];

  for (const rel of filesToCheckNo18Plus) {
    const content = readSrc(rel);
    assert.equal(content.includes('18+'), false, `${rel} must not contain 18+ age notice`);
    assert.equal(
      /Возрастн\w*\s+огранич/i.test(content),
      false,
      `${rel} must not contain age restriction notice`,
    );
  }

  // Step 1: Review + Seesaw Lock + Vids + Я готов перейти
  const reviewSrc = readSrc('src/components/mission-runner/steps/Lesson3ReviewPage.tsx');
  assert.ok(reviewSrc.includes('lesson3-term-recall-quiz'));
  assert.ok(reviewSrc.includes('toggle-term-cheatsheet-btn'));
  assert.ok(reviewSrc.includes('Lesson3SequentialStage'));
  assert.ok(reviewSrc.includes('Я готов перейти'));
  assert.equal(reviewSrc.includes('Отметь для себя и учителя'), false);

  const introSrc = readSrc('src/components/mission-runner/steps/Lesson3IntroStep.tsx');
  assert.ok(introSrc.includes('Lesson3StepFeedbackBar'));
  assert.ok(introSrc.includes('Я готов перейти'));

  const feedbackBarSrc = readSrc('src/components/mission-runner/steps/Lesson3StepFeedbackBar.tsx');
  assert.equal(feedbackBarSrc.includes('Отметь для себя и учителя'), false);
  assert.ok(feedbackBarSrc.includes('step-note-'));

  const vidsSrc = readSrc('src/components/mission-runner/steps/GoogleVidsVoiceSection.tsx');
  assert.ok(vidsSrc.includes('vids-story-read-check'));
  assert.ok(vidsSrc.includes('min-h-[50px]'));
  assert.ok(vidsSrc.includes('Нажми, чтобы открыть Google Vids'));

  // Step 2: Direct card download/upload, PNG mini-lesson + check, visible projectile prompt, sequential locks
  const attackSrc = readSrc('src/components/mission-runner/steps/Lesson3AttackStep.tsx');
  assert.ok(attackSrc.includes('lesson3-card-download-idle-btn'));
  assert.ok(attackSrc.includes('lesson3-card-upload-attack-btn'));
  assert.ok(attackSrc.includes('PngTransparencyMiniLesson'));
  assert.ok(attackSrc.includes('Lesson3SequentialStage'));
  assert.equal(attackSrc.includes('Подсказка для снаряда'), false);
  assert.ok(attackSrc.includes('projectileCustomIdea'));

  const pngMiniSrc = readSrc('src/components/mission-runner/steps/PngTransparencyMiniLesson.tsx');
  assert.ok(pngMiniSrc.includes('png-mini-check-quiz'));

  // Steps 3-6 sequential locks
  for (const rel of [
    'src/components/mission-runner/steps/Lesson3CraftAssetStep.tsx',
    'src/components/mission-runner/steps/Lesson3BonusStep.tsx',
    'src/components/mission-runner/steps/Lesson3DecorStep.tsx',
    'src/components/mission-runner/steps/Lesson3PanoramaStep.tsx',
  ]) {
    assert.ok(readSrc(rel).includes('Lesson3SequentialStage'), `${rel} must use Lesson3SequentialStage`);
  }

  // Step 7: No tiny 38px header link for Google Flow Music + sequential locks
  const soundSrc = readSrc('src/components/mission-runner/steps/Lesson3SoundStep.tsx');
  assert.equal(soundSrc.includes('min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#6E52B8]'), false);
  assert.ok(soundSrc.includes('Нажми, чтобы открыть Google Flow Music'));
  assert.ok(soundSrc.includes('Lesson3WarmupCard'));
  assert.ok(soundSrc.includes('Lesson3SequentialStage'));

  // Step 8 & 9: Warmup, sequential locks, asset readiness, reviewable reflection, blitz, teacher summary
  const lvl2Src = readSrc('src/components/mission-runner/steps/Lesson3Level2Step.tsx');
  assert.ok(lvl2Src.includes('lesson3-assets-readiness-strip'));
  assert.ok(lvl2Src.includes('level2-reflection-summary'));
  assert.ok(lvl2Src.includes('Lesson3WarmupCard'));
  assert.ok(lvl2Src.includes('Lesson3SequentialStage'));

  const completeSrc = readSrc('src/components/mission-runner/steps/Lesson3CompleteStep.tsx');
  assert.ok(completeSrc.includes('lesson3-final-blitz'));
  assert.ok(completeSrc.includes('lesson3-final-feedback-card'));
  assert.ok(completeSrc.includes('Lesson3TeacherSummaryCard'));
  assert.ok(completeSrc.includes('Lesson3SequentialStage'));

  // MissionRunner: break badge after m3-s2-platform + step feedback bar + Я готов перейти across Lesson 3
  const runnerSrc = readSrc('src/components/mission-runner/MissionRunner.tsx');
  assert.ok(runnerSrc.includes('lesson3-break-badge'));
  assert.ok(runnerSrc.includes("s.id === 'm3-s2-platform'"));
  assert.ok(runnerSrc.includes('Lesson3StepFeedbackBar'));
  assert.ok(runnerSrc.includes('Я готов перейти'));
});
