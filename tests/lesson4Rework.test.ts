import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  LESSON4_CHALLENGE_IDS,
  LESSON4_INTRO_TEXT,
  LESSON4_TITLE,
  awardLesson4CompletionReward,
  buildLesson4StudentReportHtml,
  buildLesson4StudentReportText,
  evaluateLesson4KnowledgeSummary,
  evaluateLesson4RewardEligibility,
  getLesson4State,
  runLesson4PreReleaseCheck,
  updateLevelTestRecord,
  withLesson4State,
} from '../src/data/lesson4Config.ts';
import { MISSION_03_V3, MISSION_04_V3 } from '../src/data/missionsV3.ts';
import { LESSON4_MAX_COINS, LESSON4_REWARD } from '../src/data/rewardsConfig.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  createMemoryStoreSnapshotForTests,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import {
  buildLesson1TestLevelForTheme,
  createNewProject,
  ensureLesson3CampaignLevels,
  ensureLesson3Level2FromLevel1,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { buildProjectZipBlob } from '../src/storage/zipExport.ts';
import { resizeLevel2TilemapCols } from '../src/utils/lesson3Prompts.ts';
import { isMissionCompleted } from '../src/utils/projectStatus.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';

function readFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function installCanvasDocStub(): () => void {
  const g = globalThis as Record<string, unknown>;
  const prevDoc = g.document;
  g.document = {
    createElement: () => ({
      width: 64,
      height: 64,
      toDataURL: () => 'data:image/png;base64,AA==',
      getContext: () => ({
        save: () => {},
        restore: () => {},
        clearRect: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        fillText: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        bezierCurveTo: () => {},
        arc: () => {},
        ellipse: () => {},
        fill: () => {},
        stroke: () => {},
        translate: () => {},
        scale: () => {},
        rotate: () => {},
        clip: () => {},
        rect: () => {},
        roundRect: () => {},
        drawImage: () => {},
        setLineDash: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        measureText: (txt: string) => ({ width: (txt || '').length * 8 }),
      }),
    }),
  };
  return () => {
    if (prevDoc === undefined) delete g.document;
    else g.document = prevDoc;
  };
}

function getM4Step(id: string) {
  const step = MISSION_04_V3.steps.find((s) => s.id === id);
  assert.ok(step, `Missing Lesson 4 step: ${id}`);
  return step;
}

function solveAllKnowledge(project: ReturnType<typeof createNewProject>, neededHelpOnFirst = false) {
  const now = new Date().toISOString();
  return withLesson4State(project, {
    knowledgeChallenges: Object.fromEntries(
      LESSON4_CHALLENGE_IDS.map((id, idx) => [
        id,
        {
          solved: true,
          attempts: neededHelpOnFirst && idx === 0 ? 2 : 1,
          neededHelp: neededHelpOnFirst && idx === 0,
          updatedAt: now,
        },
      ]),
    ),
  });
}

test('Scenario 1 (Regular student): completes L1+L2, skips L3, keeps default sound/no voice, solves knowledge, exports HTML, gets exactly 15 ReCoins', () => {
  assert.equal(MISSION_04_V3.title, LESSON4_TITLE);
  assert.equal(MISSION_04_V3.steps.length, 7);
  assert.equal(LESSON4_INTRO_TEXT.length, 2);
  assert.equal(LESSON4_MAX_COINS, 15);
  assert.equal(LESSON4_REWARD.amount, 15);

  let proj = createNewProject('София', 'Иванова');
  proj.runnerGame.startScreen.title = 'Звёздный Лис';
  proj.runnerGame.character.presetId = 'hero-fox';
  proj.runnerGame.character.name = 'Звёздный Лис';
  proj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
  const initialBalance = proj.coins.balance;

  // Step 2: playtest blocked initially
  const s2 = getM4Step('m4-s2-playtest');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s2).canAdvance, false);

  // Clicking Play and exiting without finishing MUST NOT pass
  proj = withLesson4State(proj, {
    level1Test: updateLevelTestRecord(undefined, 'exited'),
  });
  assert.equal(getLesson4State(proj).level1Test?.passed, false);
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s2).canAdvance, false);

  // Real completion of L1 & L2 unlocks Step 2
  proj = withLesson4State(proj, (prev) => ({
    level1Test: updateLevelTestRecord(prev.level1Test, 'passed'),
    level2Test: updateLevelTestRecord(undefined, 'passed'),
  }));
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s2).canAdvance, true);

  // Step 3 (boss) is strictly optional
  const s3 = getM4Step('m4-s3-boss-level');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s3).canAdvance, true);
  proj = withLesson4State(proj, { level3Skipped: true });

  // Step 4 (sound) never requires custom uploads or voiceover
  const s4 = getM4Step('m4-s4-sound');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s4).canAdvance, true);

  // Step 5 (knowledge) requires all 5 challenges
  const s5 = getM4Step('m4-s5-knowledge');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s5).canAdvance, false);
  proj = solveAllKnowledge(proj, false);
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s5).canAdvance, true);

  // Step 6 (release): precheck passes without L3/voice/2nd music, then HTML export unlocks
  const s6 = getM4Step('m4-s6-release');
  const precheck = runLesson4PreReleaseCheck(proj);
  assert.equal(precheck.allRequiredOk, true, `Unexpected blocking errors: ${JSON.stringify(precheck.blockingErrors)}`);
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s6).canAdvance, false);
  proj.lastHtmlExportAt = new Date().toISOString();
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s6).canAdvance, true);

  // Step 7: award 15 ReCoins
  const elig = evaluateLesson4RewardEligibility(proj);
  assert.equal(elig.eligible, true);
  const res = awardLesson4CompletionReward(proj);
  assert.equal(res.awardedNow, true);
  assert.equal(res.project.coins.balance, initialBalance + 15);
  assert.equal(isMissionCompleted(res.project, 'mission-04'), true);
  assert.ok(res.project.achievements.some((a) => a.achievementId === 'release'));
  assert.ok(res.project.checkpoints.some((c) => c.checkpointId === 'CP06'));
});

test('Scenario 2 (Creative student): creates Level 3 boss, resizes length, saves dual music & all 5 reflection blocks, builds standalone HTML and safe ZIP report', async () => {
  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
  let proj = createNewProject('Максим <script>alert(1)</script>', 'Орлов');
  proj.runnerGame.startScreen.title = 'Остров Титанов';
  proj.runnerGame.character.presetId = 'hero-titan';
  proj.runnerGame.character.name = 'Титан';
  proj.runnerGame.levels = ensureLesson3CampaignLevels(proj.runnerGame);
  assert.equal(proj.runnerGame.levels.length, 3);
  assert.equal(proj.runnerGame.levels[2].primaryGoal?.type, 'defeat_boss');

  // Resize L3 tilemap to 64 cols
  proj.runnerGame.levels[2].tilemap = resizeLevel2TilemapCols(
    proj.runnerGame.levels[2].tilemap!,
    64,
    'forest',
  );
  assert.equal(proj.runnerGame.levels[2].tilemap.cols, 64);

  // Dual music + SFX presets + reflection with XSS probe
  proj.runnerGame.audio.menuMusicId = 'mystery';
  proj.runnerGame.audio.gameplayMusicId = 'space';
  proj.runnerGame.audio.sfxPresets.player_damage = 'damage-zap';
  proj = withLesson4State(proj, {
    level1Test: updateLevelTestRecord(undefined, 'passed'),
    level2Test: updateLevelTestRecord(undefined, 'passed'),
    level3Test: updateLevelTestRecord(undefined, 'passed'),
    level3Created: true,
    soundMusicMode: 'dual',
    fullRunTested: true,
    feedback: {
      enjoyedCreating: 5,
      tasksClear: 5,
      editorConvenient: 4,
      aiInteresting: 5,
      gameDifficulty: 5,
      likedMost: ['Создавать босса', 'Добавлять музыку и звуки'],
      hardestPart: ['Ничего не было сложным'],
      commentImprove: 'Добавить <b>секретную</b> комнату <script>bad()</script>',
      commentLearned: 'Проверять уровни и собирать игру',
      continueMood: 'want-more',
      savedAt: new Date().toISOString(),
    },
  });
  proj = solveAllKnowledge(proj, true);

  const summary = evaluateLesson4KnowledgeSummary(getLesson4State(proj));
  assert.equal(summary.completed, 5);
  assert.equal(summary.firstTry, 4);
  assert.equal(summary.neededHelp, 1);

  const htmlRes = await buildStandaloneGameHtml(proj);
  assert.ok(htmlRes.html.length > 1000);
  assert.ok(htmlRes.html.includes('Остров Титанов'));

  const reportHtml = buildLesson4StudentReportHtml(proj);
  assert.equal(reportHtml.includes('<script>alert(1)</script>'), false);
  assert.equal(reportHtml.includes('<script>bad()</script>'), false);
  assert.ok(reportHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const reportText = buildLesson4StudentReportText(proj);
  assert.ok(reportText.includes('Остров Титанов'));
  assert.ok(reportText.includes('Создан и пройден'));

  const zipRes = await buildProjectZipBlob(proj);
  assert.ok(zipRes.blob.size > 0);
  const zipBytesText = new TextDecoder('latin1').decode(await zipRes.blob.arrayBuffer());
  assert.ok(zipBytesText.includes('learning/lesson4-report.json'));
  assert.ok(zipBytesText.includes('learning/student-report.html'));
  } finally {
    restoreDoc();
    setMemoryStoreForTests(null);
  }
});

test('Scenario 3 (Student with errors): failed test keeps step locked until real pass; missing blob caught in precheck', () => {
  let proj = createNewProject('Алиса', 'Волкова');
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
  proj.runnerGame.audio.menuMusicId = 'blob:missing-audio-123';

  proj = withLesson4State(proj, {
    level1Test: updateLevelTestRecord(undefined, 'failed'),
  });
  const l1 = getLesson4State(proj).level1Test!;
  assert.equal(l1.passed, false);
  assert.equal(l1.failedAttempts, 1);
  assert.equal(l1.lastOutcome, 'failed');

  const precheck = runLesson4PreReleaseCheck(proj, new Set<string>());
  assert.ok(precheck.blockingErrors.some((e) => e.id === 'assets-blobs'));
  assert.ok(precheck.blockingErrors.some((e) => e.id === 'level-1-pass'));

  // Retry passes L1 and L2, and reward stays locked until all conditions met
  proj = withLesson4State(proj, (prev) => ({
    level1Test: updateLevelTestRecord(prev.level1Test, 'passed'),
    level2Test: updateLevelTestRecord(undefined, 'passed'),
  }));
  const attemptEarly = awardLesson4CompletionReward(proj);
  assert.equal(attemptEarly.awardedNow, false);
  assert.equal(attemptEarly.project.coins.balance, 0);
});

test('Scenario 4 (Reload & migration): preserves lesson3/lesson4 state, remaps legacy step IDs, and prevents duplicate ReCoins', () => {
  let proj = createNewProject('Даниил', 'Морозов');
  proj.runnerGame.character.presetId = 'hero-ranger';
  proj.runnerGame.character.name = 'Следопыт';
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
  proj.activeMissionId = 'mission-03';
  proj.activeStepId = 'm3-s5b-sound';
  proj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: { customPlatformRef: 'blob:keep-me', soundMusicMode: 'single' },
  };
  proj = withLesson4State(proj, {
    level1Test: updateLevelTestRecord(undefined, 'passed'),
    level2Test: updateLevelTestRecord(undefined, 'passed'),
    htmlPreviewChecked: true,
    feedback: {
      enjoyedCreating: 5,
      likedMost: ['Тестировать игру'],
      hardestPart: [],
      savedAt: new Date().toISOString(),
    },
  });
  proj = solveAllKnowledge(proj);

  const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
  assert.equal(reloaded.activeStepId, 'm3-s6-level2');
  assert.equal(reloaded.missions['mission-03'].lesson3?.customPlatformRef, 'blob:keep-me');
  assert.equal(getLesson4State(reloaded).feedback?.enjoyedCreating, 5);

  // Legacy Lesson 4 step ID remap
  reloaded.activeMissionId = 'mission-04';
  reloaded.activeStepId = 'm4-s5-export';
  const reloadedM4 = normalizeLoadedProject(reloaded);
  assert.equal(reloadedM4.activeStepId, 'm4-s6-release');

  // Idempotent 15 ReCoins across multiple claims / reload
  const first = awardLesson4CompletionReward(reloadedM4);
  assert.equal(first.awardedNow, true);
  assert.equal(first.project.coins.balance, 15);

  const second = awardLesson4CompletionReward(normalizeLoadedProject(first.project));
  assert.equal(second.awardedNow, false);
  assert.equal(second.project.coins.balance, 15);
  assert.equal(
    second.project.coins.transactions.filter((tx) => tx.idempotencyKey === LESSON4_REWARD.id).length,
    1,
  );
});

test('Scenario 5 (UI & workflow contracts): simplified sound step has no 6-category wall, TilemapEditor fixes Escape & overlay, deploy.yml handles missing lockfile', () => {
  assert.equal(MISSION_03_V3.steps.some((s) => s.id === 'm3-s5b-sound'), false);

  const soundSrc = readFile('src/components/mission-runner/steps/Lesson4SoundStep.tsx');
  assert.equal(soundSrc.includes('SFX_LIBRARY_CATEGORIES'), false);
  assert.ok(soundSrc.includes('Звук атаки героя'));
  assert.ok(soundSrc.includes('Звук получения урона'));
  assert.ok(soundSrc.includes('extractAudioFromVideoFile'));

  const editorSrc = readFile('src/components/game-builder/TilemapEditor.tsx');
  assert.ok(editorSrc.includes('taskOverlay?: ReactNode'));
  assert.ok(editorSrc.includes('{!isPlayTesting && taskOverlay}'));
  assert.ok(editorSrc.includes('onExitFullscreen?.()'));

  const workflowSrc = readFile('.github/workflows/deploy.yml');
  assert.equal(workflowSrc.includes('cache: npm'), false);
  assert.ok(workflowSrc.includes('package-lock.json'));
  assert.ok(workflowSrc.includes('npm install --no-audit --no-fund'));
  assert.ok(workflowSrc.includes('ffmpeg-core.wasm'));
});
