import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { MISSION_02_V3 } from '../src/data/missionsV3.ts';
import { LESSON2_MAX_COINS, STAGE_REWARDS } from '../src/data/rewardsConfig.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  buildStarterManualPlatformerTilemap,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import type { Project, TilemapLevelData } from '../src/types/project.ts';
import {
  LESSON2_MARK_QUESTS,
  awardLesson2CoinsWithCap,
  canLaunchLesson2Playtest,
  canMoveEnemyToCell,
  canPlaceEnemyOnLevel,
  createDefaultLesson1Goal,
  describeLevelGoalForChild,
  evaluateLesson2QuestCondition,
  getMission2CoinsEarned,
  getNormalizedLesson2QuestState,
  isQuestUnlocked,
  resolveLevelPrimaryGoal,
  syncLesson2QuestIntegrity,
  verifyAndAdvanceLesson2Quest,
} from '../src/utils/lesson2MarkQuests.ts';
import { buildLevelEditorCatalog } from '../src/utils/levelEditorLibrary.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function makeMinimalPlayableTilemap(): TilemapLevelData {
  const cells: TilemapLevelData['cells'] = [];
  for (let col = 0; col <= 16; col++) {
    cells.push({
      col,
      row: 10,
      ref: 'preset:tile:set:grass-dirt',
      category: 'surface',
      kind: 'solid',
    });
  }
  return {
    cols: 30,
    rows: 12,
    tileSize: 45,
    spawn: { col: 2, row: 9 },
    portal: { col: 15, row: 9 },
    moveSpeedPxSec: 265,
    jumpVelocityPxSec: 730,
    difficultyPreset: 'easy',
    cells,
  };
}

function makeLesson2TestProject(tilemap?: TilemapLevelData): Project {
  const proj = createNewProject('Милана', 'Тестова');
  proj.activeMissionId = 'mission-02';
  proj.activeStepId = 'm2-s7-level-build';
  proj.runnerGame.gameRules = {
    ...proj.runnerGame.gameRules!,
    gameSetupConfigured: true,
  };
  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: tilemap ?? makeMinimalPlayableTilemap(),
    primaryGoal: createDefaultLesson1Goal(),
  };
  return proj;
}

function installNodeDomStubsForHtmlExport() {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevIdb = (globalThis as Record<string, unknown>).indexedDB;

  const stubCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {},
    fillText() {},
    strokeText() {},
    measureText(text: string) {
      return { width: String(text || '').length * 14 };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
  });

  (globalThis as Record<string, unknown>).document = {
    createElement(tag: string) {
      if (tag === 'canvas') {
        return {
          width: 960,
          height: 540,
          getContext() {
            return stubCtx();
          },
          toDataURL() {
            return 'data:image/png;base64,iVBORw0KGgo=';
          },
        };
      }
      return {};
    },
  };

  (globalThis as Record<string, unknown>).indexedDB = {
    open() {
      const fakeReq: Record<string, unknown> = {
        result: {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction() {
            const tx: Record<string, unknown> = {
              oncomplete: null,
              onerror: null,
              objectStore() {
                return {
                  index() {
                    return {
                      getAll() {
                        const r: Record<string, unknown> = {
                          result: [],
                          onsuccess: null,
                          onerror: null,
                        };
                        queueMicrotask(() => {
                          if (typeof r.onsuccess === 'function') (r.onsuccess as () => void)();
                          if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                        });
                        return r;
                      },
                    };
                  },
                };
              },
            };
            return tx;
          },
        },
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        if (typeof fakeReq.onsuccess === 'function') (fakeReq.onsuccess as () => void)();
      });
      return fakeReq;
    },
  };

  return () => {
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).indexedDB = prevIdb;
  };
}

test('1. Level Goal configuration: defaults to portal on Level 1, supports collect/timed, and persists across reload', () => {
  const proj = makeLesson2TestProject();
  const lvl = proj.runnerGame.levels[0];
  assert.equal(lvl.primaryGoal?.type, 'portal');
  assert.ok(describeLevelGoalForChild(lvl.primaryGoal!).includes('портал'));

  proj.runnerGame.levels[0] = {
    ...lvl,
    primaryGoal: {
      type: 'collect_and_portal',
      targetCount: 4,
      label: 'Собрать 4 и дойти до портала',
    },
  };
  const resolved = resolveLevelPrimaryGoal(proj.runnerGame.levels[0], proj.runnerGame.gameRules);
  assert.equal(resolved.type, 'collect_and_portal');
  assert.equal(resolved.targetCount, 4);
  assert.ok(describeLevelGoalForChild(resolved).includes('4'));

  const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
  assert.deepEqual(reloaded.runnerGame.levels[0].primaryGoal, proj.runnerGame.levels[0].primaryGoal);

  const settingsSrc = readSrc('src/components/game-builder/EditorSettingsSidebar.tsx');
  assert.equal(settingsSrc.includes('data-testid="editor-tab-goal"'), true);
  assert.equal(settingsSrc.includes('data-testid="editor-goal-panel"'), true);
});

test('2. Route passability check (q1_route): requires >= 5 connected blocks and reachable route', () => {
  const shortMap = makeMinimalPlayableTilemap();
  // Only 4 blocks -> fails >= 5 connected blocks check
  shortMap.cells = shortMap.cells.slice(0, 4);
  const shortProj = makeLesson2TestProject(shortMap);
  assert.equal(evaluateLesson2QuestCondition(shortProj, 'q1_route').ok, false);

  const brokenMap = makeMinimalPlayableTilemap();
  // Carve an impassable 8-col pit between col 6 and col 13
  brokenMap.cells = brokenMap.cells.filter((c) => c.col < 6 || c.col > 13);
  const brokenProj = makeLesson2TestProject(brokenMap);

  const brokenCheck = evaluateLesson2QuestCondition(brokenProj, 'q1_route');
  assert.equal(brokenCheck.ok, false);

  // Starter map starts unbridged (Start & Finish visible with open gap) -> q1_route must NOT pass automatically
  const starterProj = makeLesson2TestProject(buildStarterManualPlatformerTilemap('forest', 'easy'));
  assert.equal(evaluateLesson2QuestCondition(starterProj, 'q1_route').ok, false);

  // Detached 5 blocks in a far corner cannot cheat q1_route even if Finish is moved onto Start pad
  const cheatedProj = structuredClone(starterProj);
  cheatedProj.runnerGame.levels[0].tilemap!.portal = { col: 3, row: 9 };
  for (let col = 35; col < 40; col++) {
    cheatedProj.runnerGame.levels[0].tilemap!.cells.push({
      col,
      row: 10,
      ref: 'preset:tile:set:grass-dirt',
      category: 'surface',
      kind: 'solid',
    });
  }
  assert.equal(evaluateLesson2QuestCondition(cheatedProj, 'q1_route').ok, false);

  // Bridging the open gap on starter map with >= 5 connected route blocks passes q1_route
  const bridgedProj = structuredClone(starterProj);
  for (let col = 4; col <= 11; col++) {
    bridgedProj.runnerGame.levels[0].tilemap!.cells.push({
      col,
      row: 10,
      ref: 'preset:tile:set:grass-dirt',
      category: 'surface',
      kind: 'solid',
    });
  }
  assert.equal(evaluateLesson2QuestCondition(bridgedProj, 'q1_route').ok, true);

  const validProj = makeLesson2TestProject(makeMinimalPlayableTilemap());
  const validCheck = evaluateLesson2QuestCondition(validProj, 'q1_route');
  assert.equal(validCheck.ok, true);
});

test('3. Sequential Mark quest unlocking: quests 2..7 cannot skip ahead and playtest gates on q5_enemy', () => {
  const proj = makeLesson2TestProject();
  const state = getNormalizedLesson2QuestState(proj);

  assert.equal(LESSON2_MARK_QUESTS.length, 7);
  assert.equal(isQuestUnlocked(state, 'q1_route'), true);
  assert.equal(isQuestUnlocked(state, 'q2_platforms'), false);
  assert.equal(isQuestUnlocked(state, 'q2_obstacle'), false);
  assert.equal(isQuestUnlocked(state, 'q5_enemy'), false);
  assert.equal(isQuestUnlocked(state, 'q6_playtest'), false);
  assert.equal(canLaunchLesson2Playtest(proj).allowed, false);

  const skipAttempt = verifyAndAdvanceLesson2Quest(proj, 'q3_decor');
  assert.equal(skipAttempt.result.ok, false);
  assert.equal(skipAttempt.coinsAwarded, 0);
  assert.equal(skipAttempt.nextProject.coins.balance, 0);
});

test('4. All 7 Mark quests validate real level state, physics & finish playthrough, and broken completed quests flag recheck without deducting ReCoins', () => {
  let proj = makeLesson2TestProject();

  // Quest 1: valid route (>= 5 connected blocks)
  let stepRes = verifyAndAdvanceLesson2Quest(proj, 'q1_route');
  assert.equal(stepRes.result.ok, true);
  assert.equal(stepRes.coinsAwarded, 2);
  proj = stepRes.nextProject;

  // Quest 2: additional platforms on another height (fails when flat, passes when raised platform added)
  assert.equal(evaluateLesson2QuestCondition(proj, 'q2_platforms').ok, false);
  proj.runnerGame.levels[0].tilemap!.cells.push(
    { col: 8, row: 7, ref: 'preset:tile:plat-floating', category: 'platform', kind: 'solid' },
    { col: 9, row: 7, ref: 'preset:tile:plat-floating', category: 'platform', kind: 'solid' },
  );
  stepRes = verifyAndAdvanceLesson2Quest(proj, 'q2_platforms');
  assert.equal(stepRes.result.ok, true);
  assert.equal(stepRes.coinsAwarded, 1);
  proj = stepRes.nextProject;

  // Quest 3: decor
  assert.equal(evaluateLesson2QuestCondition(proj, 'q3_decor').ok, false);
  proj.runnerGame.levels[0].tilemap!.cells.push({
    col: 4,
    row: 9,
    ref: 'preset:tile:decor-bush',
    category: 'decor',
    kind: 'decor',
  });
  stepRes = verifyAndAdvanceLesson2Quest(proj, 'q3_decor');
  assert.equal(stepRes.result.ok, true);
  assert.equal(stepRes.coinsAwarded, 1);
  proj = stepRes.nextProject;

  // Before all 7 quests complete, breaking an earlier completed quest marks it for recheck without losing coins
  const savedDecorCells = proj.runnerGame.levels[0].tilemap!.cells.filter((c) => c.kind === 'decor');
  proj.runnerGame.levels[0].tilemap!.cells = proj.runnerGame.levels[0].tilemap!.cells.filter(
    (c) => c.kind !== 'decor',
  );
  assert.deepEqual(syncLesson2QuestIntegrity(proj).needsRecheckIds, ['q3_decor']);
  assert.equal(getMission2CoinsEarned(proj.coins), 4);
  proj.runnerGame.levels[0].tilemap!.cells.push(...savedDecorCells);

  // Quest 4: hazard placed off-route fails, on-route passes
  proj.runnerGame.levels[0].tilemap!.cells.push({
    col: 28,
    row: 1,
    ref: 'preset:obs:forest-thorns',
    category: 'object',
    kind: 'hazard',
  });
  const q4Fail = verifyAndAdvanceLesson2Quest(proj, 'q2_obstacle');
  assert.equal(q4Fail.result.ok, false);
  assert.equal(q4Fail.coinsAwarded, 0);

  proj.runnerGame.levels[0].tilemap!.cells = proj.runnerGame.levels[0].tilemap!.cells.filter(
    (c) => !(c.col === 28 && c.row === 1),
  );
  proj.runnerGame.levels[0].tilemap!.cells.push({
    col: 7,
    row: 9,
    ref: 'preset:obs:forest-thorns',
    category: 'object',
    kind: 'hazard',
  });
  stepRes = verifyAndAdvanceLesson2Quest(proj, 'q2_obstacle');
  assert.equal(stepRes.result.ok, true);
  assert.equal(stepRes.coinsAwarded, 1);
  proj = stepRes.nextProject;

  // Quest 5: collectible reachable from route
  proj.runnerGame.levels[0].tilemap!.cells.push({
    col: 28,
    row: 0,
    ref: 'preset:col:forest-berry',
    category: 'object',
    kind: 'collectible',
  });
  assert.equal(evaluateLesson2QuestCondition(proj, 'q4_collectible').ok, false);
  proj.runnerGame.levels[0].tilemap!.cells.push({
    col: 5,
    row: 8,
    ref: 'preset:col:forest-berry',
    category: 'object',
    kind: 'collectible',
  });
  stepRes = verifyAndAdvanceLesson2Quest(proj, 'q4_collectible');
  assert.equal(stepRes.result.ok, true);
  assert.equal(stepRes.coinsAwarded, 2);
  proj = stepRes.nextProject;

  // Quest 6: exactly 1 enemy unlocks Playtest
  assert.equal(canLaunchLesson2Playtest(proj).allowed, false);
  assert.equal(evaluateLesson2QuestCondition(proj, 'q5_enemy').ok, false);
  proj.runnerGame.levels[0].tilemap!.cells.push({
    col: 11,
    row: 9,
    ref: 'preset:enemy:slime-patrol',
    category: 'object',
    kind: 'enemy',
  });
  stepRes = verifyAndAdvanceLesson2Quest(proj, 'q5_enemy');
  assert.equal(stepRes.result.ok, true);
  assert.equal(stepRes.coinsAwarded, 1);
  proj = stepRes.nextProject;
  assert.equal(canLaunchLesson2Playtest(proj).allowed, true);

  // Quest 7: requires playtest launch + movement/jump + actual finish victory
  assert.equal(evaluateLesson2QuestCondition(proj, 'q6_playtest').ok, false);
  proj.missions['mission-02']!.lesson2Quests!.playtestLaunched = true;
  assert.equal(evaluateLesson2QuestCondition(proj, 'q6_playtest').ok, false);
  proj.missions['mission-02']!.lesson2Quests!.playtestMovedOrJumped = true;
  assert.equal(evaluateLesson2QuestCondition(proj, 'q6_playtest').ok, false);
  proj.missions['mission-02']!.lesson2Quests!.playtestReachedFinish = true;
  stepRes = verifyAndAdvanceLesson2Quest(proj, 'q6_playtest');
  assert.equal(stepRes.result.ok, true);
  assert.equal(stepRes.coinsAwarded, 2);
  assert.equal(stepRes.allCompleted, true);
  proj = stepRes.nextProject;

  assert.equal(getMission2CoinsEarned(proj.coins), 10);

  // Once all 7 quests complete (Free Build unlocked), editing/removing decor never reverts progress or flags recheck
  proj.runnerGame.levels[0].tilemap!.cells = proj.runnerGame.levels[0].tilemap!.cells.filter(
    (c) => c.kind !== 'decor',
  );
  const synced = syncLesson2QuestIntegrity(proj);
  assert.deepEqual(synced.needsRecheckIds, []);
  assert.equal(synced.freeBuildUnlocked, true);
  assert.equal(synced.completedIds.length, 7);
  assert.equal(getMission2CoinsEarned(proj.coins), 10);
});

test('5. Enemy placement limit on Level 1: max 1 enemy enforced, replacement/move allowed, Level 2+ unrestricted', () => {
  const tm = makeMinimalPlayableTilemap();

  // First enemy allowed on Level 1
  const firstPlace = canPlaceEnemyOnLevel(tm, [8], 9, { levelIndex: 0, isLesson2: true });
  assert.equal(firstPlace.allowed, true);
  tm.cells.push({
    col: 8,
    row: 9,
    ref: 'preset:enemy:slime-patrol',
    category: 'object',
    kind: 'enemy',
  });

  // Second enemy blocked on Level 1 with friendly explanation
  const secondPlace = canPlaceEnemyOnLevel(tm, [12], 9, { levelIndex: 0, isLesson2: true });
  assert.equal(secondPlace.allowed, false);
  assert.ok(secondPlace.reason && secondPlace.reason.includes('одного'));

  // Replacing existing enemy at same coordinates allowed
  const replaceSame = canPlaceEnemyOnLevel(tm, [8], 9, { levelIndex: 0, isLesson2: true });
  assert.equal(replaceSame.allowed, true);

  // Moving the 1 existing enemy to another cell allowed
  const moveExisting = canMoveEnemyToCell(tm, 8, 9, 12, 9, { levelIndex: 0, isLesson2: true });
  assert.equal(moveExisting.allowed, true);

  // Level 2+ (Lesson 3) allows placing multiple enemies freely
  const level2Place = canPlaceEnemyOnLevel(tm, [12], 9, { levelIndex: 1, isLesson2: false });
  assert.equal(level2Place.allowed, true);
});

test('6. Full enemy library stays visible in TilemapEditor and catalog in Lesson 2', () => {
  const catalogL2 = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: true,
    assets: [],
    simplifiedLesson2: true,
  });
  const catalogFull = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: true,
    assets: [],
    simplifiedLesson2: false,
  });
  assert.ok(catalogL2.enemies.length >= 4);
  assert.equal(catalogL2.enemies.length, catalogFull.enemies.length);

  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  assert.equal(editorSrc.includes("simplifiedLesson2 && tab.id === 'enemies'"), false);
  assert.equal(editorSrc.includes('level1-enemy-limit-banner'), true);
});

test('7. Quest progress, feedback, and playtest flags persist across JSON serialization & normalizeLoadedProject', () => {
  let proj = makeLesson2TestProject();
  proj = verifyAndAdvanceLesson2Quest(proj, 'q1_route').nextProject;
  proj.missions['mission-02']!.lesson2Quests!.playtestLaunched = true;
  proj.missions['mission-02']!.lesson2Quests!.playtestMovedOrJumped = true;

  const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
  const qState = reloaded.missions['mission-02']?.lesson2Quests;
  assert.ok(qState);
  assert.deepEqual(qState.completedIds, ['q1_route']);
  assert.equal(qState.playtestLaunched, true);
  assert.equal(qState.playtestMovedOrJumped, true);
  assert.equal(qState.lastFeedback?.questId, 'q1_route');
  assert.equal(qState.lastFeedback?.ok, true);
});

test('8. Lesson 2 ReCoins economy totals strictly 15 ReCoins (5 hero motions + 10 quests + 0 mentor extra)', () => {
  assert.equal(LESSON2_MAX_COINS, 15);
  const questSum = LESSON2_MARK_QUESTS.reduce((sum, q) => sum + q.rewardCoins, 0);
  assert.equal(STAGE_REWARDS.m2HeroMotions.amount, 5);
  assert.equal(questSum, 10);
  assert.equal(STAGE_REWARDS.m2HeroMotions.amount + questSum, 15);

  const step8 = MISSION_02_V3.steps.find((s) => s.id === 'm2-s8-finish-play')!;
  assert.equal(step8.coinReward, 0);

  let proj = makeLesson2TestProject();
  // Grant 5 ReCoins for hero motions
  proj.coins = awardLesson2CoinsWithCap(
    proj.coins,
    STAGE_REWARDS.m2HeroMotions.amount,
    STAGE_REWARDS.m2HeroMotions.reason,
    STAGE_REWARDS.m2HeroMotions.id,
    'm2-s5-motion-check',
  ).wallet;

  // Populate valid elements for all 7 quests
  const cells = proj.runnerGame.levels[0].tilemap!.cells;
  cells.push(
    { col: 8, row: 7, ref: 'preset:tile:plat-floating', category: 'platform', kind: 'solid' },
    { col: 9, row: 7, ref: 'preset:tile:plat-floating', category: 'platform', kind: 'solid' },
    { col: 7, row: 9, ref: 'preset:obs:forest-thorns', category: 'object', kind: 'hazard' },
    { col: 4, row: 9, ref: 'preset:tile:decor-bush', category: 'decor', kind: 'decor' },
    { col: 5, row: 8, ref: 'preset:col:forest-berry', category: 'object', kind: 'collectible' },
    { col: 11, row: 9, ref: 'preset:enemy:slime-patrol', category: 'object', kind: 'enemy' },
  );
  proj.missions['mission-02']!.lesson2Quests = {
    completedIds: [],
    goalConfigured: true,
    playtestLaunched: true,
    playtestMovedOrJumped: true,
    playtestReachedFinish: true,
  };

  for (const q of LESSON2_MARK_QUESTS) {
    proj = verifyAndAdvanceLesson2Quest(proj, q.id).nextProject;
  }

  assert.equal(getMission2CoinsEarned(proj.coins), 15);
  assert.equal(proj.coins.balance, 15);

  // Attempting to award additional Lesson 2 coins (e.g., approval) awards 0
  const extraAttempt = awardLesson2CoinsWithCap(
    proj.coins,
    15,
    'Extra mentor attempt',
    'approve-mission-02-m2-s8-finish-play',
    'm2-s8-finish-play',
  );
  assert.equal(extraAttempt.awarded, 0);
  assert.equal(getMission2CoinsEarned(extraAttempt.wallet), 15);
});

test('9. Re-checking completed quests and repeating rewards never duplicates ReCoins', () => {
  let proj = makeLesson2TestProject();
  const r1 = awardLesson2CoinsWithCap(
    proj.coins,
    STAGE_REWARDS.m2HeroMotions.amount,
    STAGE_REWARDS.m2HeroMotions.reason,
    STAGE_REWARDS.m2HeroMotions.id,
  );
  const r2 = awardLesson2CoinsWithCap(
    r1.wallet,
    STAGE_REWARDS.m2HeroMotions.amount,
    STAGE_REWARDS.m2HeroMotions.reason,
    STAGE_REWARDS.m2HeroMotions.id,
  );
  assert.equal(r1.awarded, 5);
  assert.equal(r2.awarded, 0);
  proj.coins = r2.wallet;

  const qFirst = verifyAndAdvanceLesson2Quest(proj, 'q1_route');
  const qRepeat = verifyAndAdvanceLesson2Quest(qFirst.nextProject, 'q1_route');
  assert.equal(qFirst.coinsAwarded, 2);
  assert.equal(qRepeat.coinsAwarded, 0);
  assert.equal(getMission2CoinsEarned(qRepeat.nextProject.coins), 7);
});

test('10. Level Goal persists into standalone HTML export and runtime HUD renders simple/collect goals', async () => {
  const restore = installNodeDomStubsForHtmlExport();
  try {
    const proj = makeLesson2TestProject();
    proj.runnerGame.levels[0].primaryGoal = {
      type: 'portal',
      label: 'Добраться до финиша',
    };

    const exported = await buildStandaloneGameHtml(proj);
    assert.equal(exported.html.includes('"primaryGoal":{"type":"portal","label":"Добраться до финиша"}'), true);
    assert.equal(STANDALONE_RUNNER_JS.includes('getLevelPrimaryGoal(lvl, getRules())'), true);
    assert.equal(STANDALONE_RUNNER_JS.includes("simpleGoalLabel = pgHud.label"), true);
    assert.equal(STANDALONE_RUNNER_JS.includes('hasMoved: false'), true);
    assert.equal(STANDALONE_RUNNER_JS.includes('hasJumped: false'), true);
  } finally {
    restore();
  }
});

test('11. Onboarding runs before Quest 1, compact quest bar omits inline strip, real save & + Create Object card & laptop layout present', () => {
  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  const questWidgetSrc = readSrc('src/components/game-builder/Lesson2MarkQuestWidget.tsx');
  const creatorSrc = readSrc('src/components/game-builder/CustomObjectCreatorModal.tsx');
  const appSrc = readSrc('src/App.tsx');

  // Onboarding initializes synchronously (no 180ms race) and suppresses Mark's auto-popup until closed
  assert.equal(editorSrc.includes('initialOnboardingDone'), true);
  assert.equal(editorSrc.includes('openQuestAfterTourNonce'), true);
  assert.equal(editorSrc.includes('suppressAutoPopup={tourOpen || isPlayTesting}'), true);
  assert.equal(editorSrc.includes('setTimeout(() => setTourOpen(true), 180)'), false);

  // Compact quest card shows single mission + progress + Help + Replay onboarding, without 6/7-step inline list
  assert.equal(questWidgetSrc.includes('Задание ${currentQuest.order} из ${totalQuests}'), true);
  assert.equal(questWidgetSrc.includes('replay-onboarding-btn'), true);
  assert.equal(questWidgetSrc.includes('mark-quest-recoin-celebration'), true);
  assert.equal(questWidgetSrc.includes('LESSON2_MARK_QUESTS.map('), false);

  // Real save status + Playtest gating + + Create Object card + Laptop collapsible sidebar
  assert.equal(appSrc.includes('handleSaveProjectNow'), true);
  assert.equal(editorSrc.includes('Сохраняем…'), true);
  assert.equal(editorSrc.includes('Ошибка сохранения — повторить'), true);
  assert.equal(editorSrc.includes('canLaunchLesson2Playtest(project)'), true);
  assert.equal(
    editorSrc.includes("'my-materials-create-card'") ||
      editorSrc.includes('data-testid="my-materials-create-card"'),
    true,
  );
  assert.equal(editorSrc.includes('+ Создать свой объект'), true);
  assert.equal(editorSrc.includes('setSidebarCollapsed'), true);
  const settingsSrc11 = readSrc('src/components/game-builder/EditorSettingsSidebar.tsx');
  assert.equal(settingsSrc11.includes('confirm-level-goal-btn'), true);

  // CustomObjectCreatorModal transparent PNG explanation + dual cleanup paths
  assert.equal(creatorSrc.includes('Прозрачный фон нужен'), true);
  assert.equal(creatorSrc.includes('Убрать белый фон'), true);
  assert.equal(creatorSrc.includes('PhotoRoom (сложный фон)'), true);

  // Strict legacy migration: removes obsolete q6_goal and requires real finish victory for q6_playtest
  const legacyProj = makeLesson2TestProject();
  legacyProj.missions['mission-02']!.lesson2Quests = {
    completedIds: [
      'q1_route',
      'q2_platforms',
      'q3_decor',
      'q2_obstacle',
      'q4_collectible',
      'q5_enemy',
      'q6_goal' as never,
      'q6_playtest',
    ],
  };
  const migratedWithoutVictory = normalizeLoadedProject(JSON.parse(JSON.stringify(legacyProj)));
  assert.equal(migratedWithoutVictory.missions['mission-02']?.lesson2Quests?.completedIds.includes('q6_goal' as never), false);
  assert.equal(migratedWithoutVictory.missions['mission-02']?.lesson2Quests?.completedIds.includes('q6_playtest'), false);
  assert.equal(canLaunchLesson2Playtest(migratedWithoutVictory).allowed, true);

  legacyProj.missions['mission-02']!.lesson2Quests.playtestReachedFinish = true;
  const migratedWithVictory = normalizeLoadedProject(JSON.parse(JSON.stringify(legacyProj)));
  assert.equal(migratedWithVictory.missions['mission-02']?.lesson2Quests?.completedIds.includes('q6_playtest'), true);
});

test('12. Manual-testing workflow fixes: Finish rename, permanent Save/Playtest, sidebar resize, reactive quest check & in-category custom materials', () => {
  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  const questWidgetSrc = readSrc('src/components/game-builder/Lesson2MarkQuestWidget.tsx');

  // Top bar compacted + Finish rename + no "Маршрут не проверен" badge + More menu
  assert.equal(editorSrc.includes('editor-more-btn'), true);
  assert.equal(editorSrc.includes('Финиш (F)'), true);
  assert.equal(editorSrc.includes('Маршрут не проверен'), false);

  // Permanent Save + Playtest always mounted in non-hiding header cluster + lock reason
  assert.equal(editorSrc.includes('data-testid="editor-persistent-actions"'), true);
  assert.equal(editorSrc.includes('data-testid="editor-save-btn"'), true);
  assert.equal(editorSrc.includes('data-testid="editor-playtest-btn"'), true);
  assert.equal(editorSrc.includes('data-testid="playtest-lock-reason"'), true);

  // Resizable + collapsible sidebar & Mark dialog strictly above sidebar (z-[70]) + wrapping compact text
  assert.equal(editorSrc.includes('data-testid="sidebar-resize-handle"'), true);
  assert.equal(editorSrc.includes('data-testid="sidebar-width-toggle"'), true);
  assert.equal(questWidgetSrc.includes('z-[70]'), true);
  assert.equal(questWidgetSrc.includes('applyQuestCompletion'), true);
  assert.equal(questWidgetSrc.includes('whitespace-normal break-words'), true);

  // Contextual in-category add buttons
  for (const id of [
    'add-custom-block-btn',
    'add-custom-decor-btn',
    'add-custom-collectible-btn',
    'add-custom-hazard-btn',
    'add-custom-enemy-btn',
  ]) {
    assert.equal(editorSrc.includes(id), true, `Missing contextual create button ${id}`);
  }

  // Custom user materials appear in both their matching category tab AND my-materials without duplicates
  const now = new Date().toISOString();
  const customCatalog = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: false,
    assets: [
      {
        assetId: 'c-block',
        fileName: 'b.png',
        mimeType: 'image/png',
        size: 100,
        width: 64,
        height: 64,
        hasAlpha: true,
        alphaRatio: 0.3,
        purpose: 'other',
        materialRole: 'block',
        userLevelMaterial: true,
        label: 'Мой камень',
        createdAt: now,
      },
      {
        assetId: 'c-decor',
        fileName: 'd.png',
        mimeType: 'image/png',
        size: 100,
        width: 64,
        height: 64,
        hasAlpha: true,
        alphaRatio: 0.3,
        purpose: 'other',
        materialRole: 'decor',
        userLevelMaterial: true,
        label: 'Мой фонарь',
        createdAt: now,
      },
      {
        assetId: 'c-bonus',
        fileName: 'bon.png',
        mimeType: 'image/png',
        size: 100,
        width: 64,
        height: 64,
        hasAlpha: true,
        alphaRatio: 0.3,
        purpose: 'collectible',
        materialRole: 'collectible',
        userLevelMaterial: true,
        label: 'Мой рубин',
        createdAt: now,
      },
      {
        assetId: 'c-haz',
        fileName: 'h.png',
        mimeType: 'image/png',
        size: 100,
        width: 64,
        height: 64,
        hasAlpha: true,
        alphaRatio: 0.3,
        purpose: 'hazard',
        materialRole: 'hazard',
        userLevelMaterial: true,
        label: 'Мои пики',
        createdAt: now,
      },
      {
        assetId: 'c-enemy',
        fileName: 'e.png',
        mimeType: 'image/png',
        size: 100,
        width: 64,
        height: 64,
        hasAlpha: true,
        alphaRatio: 0.3,
        purpose: 'enemy',
        materialRole: 'enemy',
        userLevelMaterial: true,
        label: 'Мой робот',
        createdAt: now,
      },
    ],
  });

  assert.ok(customCatalog.blocks.some((i) => i.ref === 'blob:c-block'));
  assert.ok(customCatalog.decor.some((i) => i.ref === 'blob:c-decor'));
  assert.ok(customCatalog.bonuses.some((i) => i.ref === 'blob:c-bonus'));
  assert.ok(customCatalog.hazards.some((i) => i.ref === 'blob:c-haz'));
  assert.ok(customCatalog.enemies.some((i) => i.ref === 'blob:c-enemy'));
  assert.equal(customCatalog['my-materials'].length, 5);
});

