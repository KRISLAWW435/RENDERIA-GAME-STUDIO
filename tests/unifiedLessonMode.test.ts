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

test('Unified Lesson Mode: Lesson 3 campaign step (m3-s3-levels) enforces 3 varied levels and manual setup', () => {
  const proj = createNewProject('Егор', 'Смирнов');
  const step = MISSION_03_V3.steps.find((s) => s.id === 'm3-s3-levels')!;
  assert.ok(step);

  // Start with Lesson 1's single test level -> must block on 3-level requirement
  proj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  const oneLevelEval = evaluateStepRequirements(proj, MISSION_03_V3, step);
  assert.equal(oneLevelEval.canAdvance, false);
  assert.equal(oneLevelEval.checklistItems[0].done, false);

  // Add 3 identical levels -> count passes, variety check still fails
  const baseLvl = proj.runnerGame.levels[0];
  proj.runnerGame.levels = [
    { ...baseLvl, id: 'l1', name: 'Уровень 1' },
    { ...baseLvl, id: 'l2', name: 'Уровень 2' },
    { ...baseLvl, id: 'l3', name: 'Уровень 3' },
  ];
  const sameEval = evaluateStepRequirements(proj, MISSION_03_V3, step);
  assert.equal(sameEval.checklistItems[0].done, true);
  assert.equal(sameEval.checklistItems[1].done, false);
  assert.equal(sameEval.canAdvance, false);

  // Make levels distinct via theme levels + mark levelsConfigured
  proj.runnerGame.levels = buildDefaultLevelsForTheme('forest');
  proj.missions['mission-03'] ??= {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
  };
  proj.missions['mission-03'].steps['m3-s3-levels'] = {
    stepId: 'm3-s3-levels',
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { levelsConfigured: true },
    updatedAt: new Date().toISOString(),
  };
  const fullEval = evaluateStepRequirements(proj, MISSION_03_V3, step);
  assert.equal(fullEval.checklistItems[0].done, true);
  assert.equal(fullEval.checklistItems[1].done, true);
  assert.equal(fullEval.checklistItems[2].done, true);
  assert.equal(fullEval.canAdvance, true);
});

test('Unified Lesson Mode: Lesson 2 has 8 sequential steps, Sound focusEvents stay intact, and Mark never points to external Builder', () => {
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
  const m3Sound = MISSION_03_V3.steps.find((s) => s.id === 'm3-s4-sfx-states')!;
  assert.deepEqual(m3Sound.content.focusEvents, [
    'obstacle_hit',
    'life_lost',
    'level_complete',
    'victory',
    'game_over',
  ]);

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
