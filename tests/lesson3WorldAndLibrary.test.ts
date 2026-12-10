import assert from 'node:assert/strict';
import test from 'node:test';

import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  createMemoryStoreSnapshotForTests,
  getAssetBlob,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import {
  attachLibraryEntryToProject,
  deleteCustomLibraryAsset,
  LIBRARY_CATEGORIES,
  listUnifiedLibraryEntries,
  profileAssetToLibraryEntry,
  saveCustomAssetToLibrary,
} from '../src/storage/profileAssetLibrary.ts';
import {
  buildDefaultPlatformerTilemap,
  buildLesson1TestLevelForTheme,
  createNewProject,
  ensureLesson3CampaignLevels,
  ensureLesson3Level2FromLevel1,
} from '../src/storage/projectFactory.ts';
import {
  buildLesson3AttackPosePrompt,
  calculatePanoramaSizing,
  evaluatePanoramaDimensions,
  inferLocomotionProfileFromHero,
  SUPPORTED_BONUS_EFFECTS,
} from '../src/utils/lesson3Prompts.ts';

test('Lesson 3 Stage 1: locomotion inference and attack prompt preserve animal/creature anatomy', () => {
  assert.equal(
    inferLocomotionProfileFromHero({ hero: 'Огненная лиса с пушистым хвостом' }),
    'quadruped',
  );
  assert.equal(
    inferLocomotionProfileFromHero({ hero: 'Мудрая лесная сова' }),
    'flying',
  );
  assert.equal(
    inferLocomotionProfileFromHero({ hero: 'Зелёная змея' }),
    'serpentine',
  );

  const foxPrompt = buildLesson3AttackPosePrompt({
    heroName: 'Рыжик',
    brief: { hero: 'Быстрая лиса', visualStyle: 'Яркий 2D мультфильм' },
    locomotionProfile: 'quadruped',
    attackType: 'melee',
    attackActionIdea: '',
  });
  assert.ok(foxPrompt.includes('4 лапах'));
  assert.ok(foxPrompt.includes('не превращай животное/птицу/змею в двуногого человека'));
  assert.ok(foxPrompt.includes('не рисуй человеческие руки'));
  assert.ok(foxPrompt.includes('не добавляй вылетающие снаряды'));
  assert.ok(foxPrompt.includes('сетку спрайт-листа или текст'));

  const owlPrompt = buildLesson3AttackPosePrompt({
    heroName: 'Сплюшка',
    brief: { hero: 'Сова-защитница' },
    locomotionProfile: 'flying',
    attackType: 'ranged',
    attackActionIdea: 'Запуск светящегося пера вперёд',
  });
  assert.ok(owlPrompt.includes('Летающий'));
  assert.ok(owlPrompt.includes('крылья'));

  const snakePrompt = buildLesson3AttackPosePrompt({
    heroName: 'Шустрик',
    brief: { hero: 'Зелёная змея' },
    locomotionProfile: 'serpentine',
    attackType: 'melee',
    attackActionIdea: '',
  });
  assert.ok(snakePrompt.includes('Змееподобный'));
  assert.ok(snakePrompt.includes('без рук и ног'));
});

test('Lesson 3 Engine & Panorama: runtime supports projectileSpriteRef, energy boost, unlock_door, decor layer, and panorama validation', () => {
  // Real supported bonus effects match runtime
  assert.deepEqual(
    SUPPORTED_BONUS_EFFECTS.map((e) => e.id),
    ['points', 'life', 'energy', 'unlock_door', 'bonus'],
  );

  // Runtime contains real mechanics used in Lesson 3 UI
  assert.ok(STANDALONE_RUNNER_JS.includes('projectileSpriteRef'));
  assert.ok(STANDALONE_RUNNER_JS.includes('energyBoostTimer'));
  assert.ok(STANDALONE_RUNNER_JS.includes('energyJumpBoost'));
  assert.ok(STANDALONE_RUNNER_JS.includes("effect === 'unlock_door'"));
  assert.ok(STANDALONE_RUNNER_JS.includes('tm.decorCells'));
  assert.ok(STANDALONE_RUNNER_JS.includes("cfgOpts.scrollMode === 'panorama'"));

  // Panorama sizing calculator & dimension guard
  const proj = createNewProject('Мила', 'Орлова');
  proj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  const sizing4x1 = calculatePanoramaSizing(proj.runnerGame.levels[0], '4:1');
  assert.equal(sizing4x1.preset.id, '4:1');
  assert.equal(sizing4x1.idealRenderWidthPx, 2160);
  assert.equal(sizing4x1.idealRenderHeightPx, 540);

  const narrowCheck = evaluatePanoramaDimensions(1024, 1024, '4:1');
  assert.equal(narrowCheck.ok, true);
  assert.equal(narrowCheck.isNarrowWarning, true);
  assert.equal(narrowCheck.aspectRatio, 1);

  const wideCheck = evaluatePanoramaDimensions(2400, 600, '4:1');
  assert.equal(wideCheck.ok, true);
  assert.equal(wideCheck.isNarrowWarning, false);
  assert.equal(wideCheck.aspectRatio, 4);
});

test('Lesson 3 Levels: Level 2 deep-clones Level 1 without mutating it, and Level 3 boss arena preserves Levels 1 & 2', () => {
  const proj = createNewProject('Кирилл', 'Тимофеев');
  proj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  proj.runnerGame.levels[0].gameplayMode = 'platformer';
  proj.runnerGame.levels[0].tilemap = buildDefaultPlatformerTilemap('forest', 'easy');
  const lvl1OrigCellCount = proj.runnerGame.levels[0].tilemap!.cells.length;
  const lvl1OrigBg = proj.runnerGame.levels[0].backgroundRef;

  const withLevel2 = ensureLesson3Level2FromLevel1(proj.runnerGame, {
    title: 'Уровень 2 · Запретный лес',
    panoramaRef: 'blob:l3-panorama-forest',
    panoramaAspect: '4:1',
    introStory: {
      enabled: true,
      title: 'Глава 2',
      text: 'Герой выходит на панорамную тропу.',
    },
  });
  assert.equal(withLevel2.length, 2);
  assert.notEqual(withLevel2[0].id, withLevel2[1].id);
  assert.equal(withLevel2[1].backgroundRef, 'blob:l3-panorama-forest');
  assert.equal(withLevel2[1].backgroundScrollMode, 'panorama');

  // Mutate Level 2 tilemap & decorCells; Level 1 must stay untouched
  withLevel2[1].tilemap!.cells.push({
    col: 12,
    row: 8,
    ref: 'blob:l3-plat-custom',
    category: 'platform',
    kind: 'solid',
  });
  withLevel2[1].tilemap!.decorCells = [
    { col: 7, row: 9, ref: 'blob:l3-decor-custom', category: 'decor', kind: 'decor' },
  ];

  assert.equal(withLevel2[0].tilemap!.cells.length, lvl1OrigCellCount);
  assert.equal((withLevel2[0].tilemap!.decorCells || []).length, 0);
  assert.equal(withLevel2[0].backgroundRef, lvl1OrigBg);

  // Add optional Level 3 Boss Arena preserving Levels 1 and 2
  const withCampaign = ensureLesson3CampaignLevels({
    ...proj.runnerGame,
    levels: withLevel2,
  });
  assert.equal(withCampaign.length, 3);
  assert.equal(withCampaign[1].backgroundRef, 'blob:l3-panorama-forest');
  assert.equal(withCampaign[2].primaryGoal?.type, 'defeat_boss');
});

test('Unified 7-Category Library: CRUD, strict per-profile isolation, reload persistence, and safe deletion snapshot', async () => {
  const snapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(snapshot);

  try {
    assert.equal(LIBRARY_CATEGORIES.length, 7);
    assert.deepEqual(
      LIBRARY_CATEGORIES.map((c) => c.id),
      ['characters', 'attacks', 'platforms', 'bonuses', 'decorations', 'backgrounds', 'enemies'],
    );

    const profileA = 'PRF-STUDENT-A';
    const profileB = 'PRF-STUDENT-B';
    const blobA = new Blob(['fake-png-a'], { type: 'image/png' });
    const blobB = new Blob(['fake-png-b'], { type: 'image/png' });

    const assetA = await saveCustomAssetToLibrary({
      ownerProfileId: profileA,
      category: 'bonuses',
      title: 'Молния скорости',
      tags: ['бонус', 'энергия'],
      purpose: 'collectible',
      materialRole: 'collectible',
      blob: blobA,
      fileName: 'bolt.png',
      width: 128,
      height: 128,
      hasAlpha: true,
      source: 'lesson3-wizard',
      collectibleEffect: 'energy',
      collectiblePoints: 5,
    });

    await saveCustomAssetToLibrary({
      ownerProfileId: profileB,
      category: 'platforms',
      title: 'Ледяная балка B',
      tags: ['платформа'],
      purpose: 'other',
      materialRole: 'block',
      blob: blobB,
      fileName: 'ice.png',
      width: 128,
      height: 128,
      hasAlpha: true,
      source: 'user-upload',
    });

    // Simulate reload with the exact same IndexedDB snapshot
    setMemoryStoreForTests(snapshot);

    const entriesA = await listUnifiedLibraryEntries(profileA);
    const entriesB = await listUnifiedLibraryEntries(profileB);

    const customA = entriesA.filter((e) => e.sourceKind === 'custom');
    const customB = entriesB.filter((e) => e.sourceKind === 'custom');

    assert.equal(customA.length, 1);
    assert.equal(customA[0].title, 'Молния скорости');
    assert.equal(customA[0].collectibleEffect, 'energy');

    assert.equal(customB.length, 1);
    assert.equal(customB[0].title, 'Ледяная балка B');

    // Standard library entries are present for both profiles
    assert.ok(entriesA.some((e) => e.sourceKind === 'standard' && e.category === 'enemies'));

    // Attach Student A's asset to a project, then delete from Library: project blob must survive!
    const projA = createNewProject('Алиса', 'Краснова', { ownerProfileId: profileA });
    const attached = await attachLibraryEntryToProject({
      project: projA,
      entry: profileAssetToLibraryEntry(assetA),
    });
    assert.ok(attached.ref.startsWith('blob:proj_'));
    const snapAssetId = attached.ref.replace(/^blob:/, '');

    await deleteCustomLibraryAsset(profileA, assetA.id);
    const afterDeleteA = await listUnifiedLibraryEntries(profileA);
    assert.equal(afterDeleteA.filter((e) => e.sourceKind === 'custom').length, 0);

    const preservedBlob = await getAssetBlob(projA.projectId, snapAssetId);
    assert.ok(preservedBlob, 'Project-local snapshot blob must remain intact after Library deletion');
    assert.equal(await preservedBlob.blob.text(), 'fake-png-a');
  } finally {
    setMemoryStoreForTests(null);
  }
});
