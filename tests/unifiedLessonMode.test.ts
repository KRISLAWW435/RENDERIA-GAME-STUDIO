import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MISSION_02_V3,
  MISSION_03_V3,
} from '../src/data/missionsV3.ts';
import {
  buildDefaultLevelsForTheme,
  buildLesson1TestLevelForTheme,
  createNewProject,
  ensureLesson3Level2FromLevel1,
} from '../src/storage/projectFactory.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';

test('Unified Lesson Mode: Lesson 2 setup (m2-s6-game-setup) & level build (m2-s7-level-build) enforce rules and quests', () => {
  const proj = createNewProject('Аня', 'Волкова');
  const setupStep = MISSION_02_V3.steps.find((s) => s.id === 'm2-s6-game-setup')!;
  const buildStep = MISSION_02_V3.steps.find((s) => s.id === 'm2-s7-level-build')!;
  assert.ok(setupStep && buildStep);

  // Step 6 blocks advancing until game rules setup is confirmed
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, setupStep).canAdvance, false);
  proj.runnerGame.gameRules = { ...proj.runnerGame.gameRules!, gameSetupConfigured: true };
  assert.equal(evaluateStepRequirements(proj, MISSION_02_V3, setupStep).canAdvance, true);

  // Step 7 requires all 7 quests + finish playthrough
  const partialEval = evaluateStepRequirements(proj, MISSION_02_V3, buildStep);
  assert.equal(partialEval.canAdvance, false);
  assert.equal(partialEval.checklistItems.length, 3);

  proj.missions['mission-02'] = {
    missionId: 'mission-02',
    status: 'in_progress',
    steps: {
      'm2-s7-level-build': {
        stepId: 'm2-s7-level-build',
        status: 'in_progress',
        completedChecklist: [],
        interactionData: { level1Victory: true },
        updatedAt: new Date().toISOString(),
      },
    },
    lesson2Quests: {
      completedIds: [
        'q1_route',
        'q2_platforms',
        'q3_decor',
        'q2_obstacle',
        'q4_collectible',
        'q5_enemy',
        'q6_playtest',
      ],
      playtestLaunched: true,
      playtestMovedOrJumped: true,
      playtestReachedFinish: true,
    },
  };
  const readyEval = evaluateStepRequirements(proj, MISSION_02_V3, buildStep);
  assert.equal(readyEval.canAdvance, true);
});

test('Unified Lesson Mode: Lesson 3 sequential pipeline (m3-s0-intro..m3-s7-complete) enforces attack, crafts, panorama, sound design, and Level 2 verification', () => {
  assert.equal(MISSION_03_V3.steps.length, 9);
  assert.deepEqual(
    MISSION_03_V3.steps.map((s) => s.id),
    [
      'm3-s0-intro',
      'm3-s1-attack',
      'm3-s2-platform',
      'm3-s3-bonus',
      'm3-s4-decor',
      'm3-s5-panorama',
      'm3-s5b-sound',
      'm3-s6-level2',
      'm3-s7-complete',
    ],
  );

  const proj = createNewProject('Егор', 'Смирнов');
  proj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');

  const attackStep = MISSION_03_V3.steps.find((s) => s.id === 'm3-s1-attack')!;
  const soundStep = MISSION_03_V3.steps.find((s) => s.id === 'm3-s5b-sound')!;
  const level2Step = MISSION_03_V3.steps.find((s) => s.id === 'm3-s6-level2')!;
  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, attackStep).canAdvance, false);
  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, soundStep).canAdvance, false);
  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, level2Step).canAdvance, false);

  proj.runnerGame.character.poses.attack = 'blob:l3-attack-1';
  proj.runnerGame.character.gameplay = {
    ...proj.runnerGame.character.gameplay!,
    attacks: ['stomp', 'melee'],
  };
  proj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: {
      attackConfigured: true,
      attackType: 'melee',
      attackTestedInSandbox: true,
      customPlatformRef: 'blob:l3-platform-1',
      customBonusRef: 'blob:l3-bonus-1',
      customBonusEffect: 'energy',
      customDecorRef: 'blob:l3-decor-1',
      customPanoramaRef: 'blob:l3-panorama-1',
      soundSkippedMusic: true,
      soundAssignedEvents: ['jump', 'collect', 'melee_attack'],
      soundTestedInSandbox: true,
      soundDesignConfigured: true,
      level2Verified: true,
    },
  };
  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, attackStep).canAdvance, true);
  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, soundStep).canAdvance, true);

  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame, {
    panoramaRef: 'blob:l3-panorama-1',
  });
  proj.runnerGame.levels[1].tilemap!.cells.push(
    { col: 8, row: 9, ref: 'blob:l3-platform-1', category: 'platform', kind: 'solid' },
    { col: 9, row: 8, ref: 'blob:l3-bonus-1', category: 'object', kind: 'collectible' },
  );
  proj.runnerGame.levels[1].tilemap!.decorCells = [
    { col: 6, row: 9, ref: 'blob:l3-decor-1', category: 'decor', kind: 'decor' },
  ];
  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, level2Step).canAdvance, true);
});

test('Unified Lesson Mode: Lesson 2 has 8 sequential steps and Mark never points to external Builder', () => {
  assert.equal(MISSION_02_V3.steps.length, 8);
  assert.deepEqual(
    MISSION_02_V3.steps.map((s) => s.id),
    [
      'm2-s1-intro',
      'm2-s2-video-prompt',
      'm2-s3-video-trim',
      'm2-s4-frames',
      'm2-s5-motion-check',
      'm2-s6-game-setup',
      'm2-s7-level-build',
      'm2-s8-finish-play',
    ],
  );

  const allCheckedSteps = [
    ...MISSION_02_V3.steps,
    ...MISSION_03_V3.steps,
  ];
  for (const s of allCheckedSteps) {
    assert.equal(
      s.mentorText.includes('Конструктор игры'),
      false,
      `Step ${s.id} mentorText must guide inside lesson without redirecting to external Builder`,
    );
    assert.equal(
      (s.hintText ?? '').includes('вкладка «Конструктор»'),
      false,
      `Step ${s.id} hintText must not point to removed Builder tab`,
    );
  }
});

test('Unified Lesson Mode: Lesson 3 hides left MoodboardSidebar and uses full 12-column task width', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/MissionRunner.tsx'),
    'utf8',
  );
  assert.match(source, /const\s+isLesson3\s*=\s*mission\.id\s*===\s*'mission-03'/);
  assert.match(
    source,
    /const\s+hideMoodboardSidebar\s*=\s*isStartScreenPipeline\s*\|\|\s*isLesson3/,
  );
  assert.match(
    source,
    /hideMoodboardSidebar\s*\?\s*'xl:col-span-12'\s*:\s*'xl:col-span-9'/,
  );
});
