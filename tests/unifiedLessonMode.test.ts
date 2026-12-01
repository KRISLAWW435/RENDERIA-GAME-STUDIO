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

test('Unified Lesson Mode: Lesson 2 Level 1 step (m2-s4-level1-gameplay) checks real objects & playtest', () => {
  const proj = createNewProject('Аня', 'Волкова');
  const step = MISSION_02_V3.steps.find((s) => s.id === 'm2-s4-level1-gameplay')!;
  assert.ok(step);

  // Reset Level 1 objects to empty -> must fail step gating
  proj.runnerGame.levels = [
    {
      ...buildLesson1TestLevelForTheme('forest')[0],
      collectibleRefs: [],
      obstacleRefs: [],
    },
  ];
  const emptyEval = evaluateStepRequirements(proj, MISSION_02_V3, step);
  assert.equal(emptyEval.canAdvance, false);
  assert.equal(emptyEval.checklistItems.length, 3);

  // Populate collectible + obstacle, but not yet playtested -> 2/3 done, not complete
  proj.runnerGame.levels[0].collectibleRefs = ['preset:col:gem-blue'];
  proj.runnerGame.levels[0].obstacleRefs = ['preset:obs:stone'];
  const partialEval = evaluateStepRequirements(proj, MISSION_02_V3, step);
  assert.equal(partialEval.canAdvance, false);
  assert.equal(partialEval.checklistItems[0].done, true);
  assert.equal(partialEval.checklistItems[1].done, true);
  assert.equal(partialEval.checklistItems[2].done, false);

  // Mark level1Tested inside Lesson 2 -> all checklist items pass
  proj.missions['mission-02'] ??= {
    missionId: 'mission-02',
    status: 'in_progress',
    steps: {},
  };
  proj.missions['mission-02'].steps['m2-s4-level1-gameplay'] = {
    stepId: 'm2-s4-level1-gameplay',
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { level1Tested: true },
    updatedAt: new Date().toISOString(),
  };
  const readyEval = evaluateStepRequirements(proj, MISSION_02_V3, step);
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

test('Unified Lesson Mode: Sound focusEvents and in-lesson Mark instructions do not point to external Builder', () => {
  const m2Sound = MISSION_02_V3.steps.find((s) => s.id === 'm2-s5-sound')!;
  const m3Sound = MISSION_03_V3.steps.find((s) => s.id === 'm3-s4-sfx-states')!;
  assert.deepEqual(m2Sound.content.focusEvents, ['jump', 'collect', 'game_start']);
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
