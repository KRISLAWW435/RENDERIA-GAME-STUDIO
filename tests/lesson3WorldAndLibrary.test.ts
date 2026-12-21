import assert from 'node:assert/strict';
import test from 'node:test';

import { BACKGROUND_PRESETS } from '../src/assets/starterLibrary.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  createMemoryStoreSnapshotForTests,
  getAssetBlob,
  saveAssetBlob,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import {
  attachLibraryEntryToProject,
  deleteCustomLibraryAsset,
  LIBRARY_CATEGORIES,
  listProjectFallbackLibraryEntries,
  listUnifiedLibraryEntries,
  profileAssetToLibraryEntry,
  saveCustomAssetToLibrary,
  syncProjectAssetsToProfileLibrary,
} from '../src/storage/profileAssetLibrary.ts';
import {
  buildDefaultPlatformerTilemap,
  buildLesson1TestLevelForTheme,
  createNewProject,
  ensureLesson3CampaignLevels,
  ensureLesson3Level2FromLevel1,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { buildNarrationText, clampVoiceRate } from '../src/audio/introVoiceEngine.ts';
import { resolveProjectHeroIdleCandidates } from '../src/utils/heroConfig.ts';
import { sanitizeIntroStoryText } from '../src/utils/heroPromptBuilder.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  buildGameIntroStoryDraft,
  buildLesson3AttackPosePrompt,
  buildLevel2StoryDraft,
  calculatePanoramaSizing,
  evaluatePanoramaDimensions,
  generateLevel2StoryIntro,
  getCreatureAttackIdeas,
  inferLocomotionProfileFromHero,
  inferLocomotionProfileWithConfidence,
  LESSON3_LOCOMOTION_CARDS,
  resolveLesson3HeroDisplayName,
  STORY_TONE_PRESETS,
  SUPPORTED_BONUS_EFFECTS,
  validateStoryIntroInputs,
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
  });
  assert.equal(withLevel2.length, 2);
  assert.equal(withLevel2[1].introStory, undefined, 'Level 2 must not get a separate introStory');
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

test('Unified 8-Category Library: CRUD, strict per-profile isolation, reload persistence, and safe deletion snapshot', async () => {
  const snapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(snapshot);

  try {
    assert.equal(LIBRARY_CATEGORIES.length, 8);
    assert.deepEqual(
      LIBRARY_CATEGORIES.map((c) => c.id),
      [
        'characters',
        'attacks',
        'platforms',
        'bonuses',
        'decorations',
        'backgrounds',
        'enemies',
        'audio',
      ],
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

    // Standard library entries exist ONLY for game backgrounds, with all 21 slots unique (no duplicates or style cards)
    const stdEntriesA = entriesA.filter((e) => e.sourceKind === 'standard');
    assert.equal(stdEntriesA.length, BACKGROUND_PRESETS.length);
    assert.ok(stdEntriesA.every((e) => e.category === 'backgrounds'));
    const spriteKeys = BACKGROUND_PRESETS.map((bg) => bg.spriteKey);
    assert.equal(new Set(spriteKeys).size, BACKGROUND_PRESETS.length);
    assert.ok(spriteKeys.every((k) => Boolean(k) && !k!.startsWith('style-')));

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

test('Auto-Sync Project Assets: Lesson 1 background and Lesson 1-2 hero/animations appear under custom ("Мои") tab without masks or duplicates', async () => {
  const snapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(snapshot);

  try {
    const profileId = 'PRF-SYNC-TEST';
    const proj = createNewProject('Тимур', 'Волков', { ownerProfileId: profileId });
    proj.gameBrief = {
      ...proj.gameBrief,
      world: 'Серебряный лес',
      hero: 'Лисичка',
    };

    const bgBlob = new Blob(['bg-bytes'], { type: 'image/png' });
    const heroBlob = new Blob(['hero-bytes'], { type: 'image/png' });
    const run1Blob = new Blob(['run1-bytes'], { type: 'image/png' });
    const jumpBlob = new Blob(['jump-bytes'], { type: 'image/png' });
    const maskBlob = new Blob(['mask-bytes'], { type: 'image/png' });
    const libSnapBlob = new Blob(['snap-bytes'], { type: 'image/png' });

    await saveAssetBlob(proj.projectId, 'asset-bg-101', bgBlob, 'lesson1_bg.png');
    await saveAssetBlob(proj.projectId, 'asset-hero-101', heroBlob, 'lesson1_hero.png');
    await saveAssetBlob(proj.projectId, 'run-frame-101-1', run1Blob, 'run_1.png');
    await saveAssetBlob(proj.projectId, 'jump-pose-1-101', jumpBlob, 'jump_1.png');
    await saveAssetBlob(proj.projectId, 'run-auto-mask-101', maskBlob, 'auto_mask.png');
    await saveAssetBlob(proj.projectId, 'proj_lib_platforms_999', libSnapBlob, 'snap.png');

    proj.runnerGame.startScreen.backgroundRef = 'blob:asset-bg-101';
    proj.runnerGame.levels[0].backgroundRef = 'blob:asset-bg-101';
    proj.runnerGame.character.lesson1HeroRef = 'blob:asset-hero-101';
    proj.runnerGame.character.poses.idle = 'blob:asset-hero-101';
    proj.runnerGame.character.poses.runA = 'blob:run-frame-101-1';
    proj.runnerGame.character.poses.jump = 'blob:jump-pose-1-101';
    proj.runnerGame.character.runFrames = ['blob:run-frame-101-1'];

    proj.assets = [
      {
        assetId: 'asset-bg-101',
        fileName: 'lesson1_bg.png',
        mimeType: 'image/png',
        size: bgBlob.size,
        width: 1280,
        height: 720,
        hasAlpha: false,
        purpose: 'background',
        label: 'Фон игрового мира',
        createdAt: '2026-02-01T10:00:00.000Z',
      },
      {
        assetId: 'asset-hero-101',
        fileName: 'lesson1_hero.png',
        mimeType: 'image/png',
        size: heroBlob.size,
        width: 256,
        height: 256,
        hasAlpha: true,
        poseSlot: 'idle',
        purpose: 'character',
        label: 'Свой герой игры',
        createdAt: '2026-02-01T10:01:00.000Z',
      },
      {
        assetId: 'run-frame-101-1',
        fileName: 'run_1.png',
        mimeType: 'image/png',
        size: run1Blob.size,
        width: 256,
        height: 256,
        hasAlpha: true,
        purpose: 'character',
        label: 'Анимация бега · Кадр 1',
        createdAt: '2026-02-01T10:02:00.000Z',
      },
      {
        assetId: 'run-auto-mask-101',
        fileName: 'auto_mask.png',
        mimeType: 'image/png',
        size: maskBlob.size,
        purpose: 'other',
        label: 'Автоочистка (run)',
        createdAt: '2026-02-01T10:02:01.000Z',
      },
      {
        assetId: 'proj_lib_platforms_999',
        fileName: 'snap.png',
        mimeType: 'image/png',
        size: libSnapBlob.size,
        purpose: 'other',
        materialRole: 'block',
        userLevelMaterial: true,
        label: 'Снапшот из библиотеки',
        createdAt: '2026-02-01T10:03:00.000Z',
      },
    ];

    const firstSync = await syncProjectAssetsToProfileLibrary(proj);
    assert.equal(firstSync.syncedCount, 4);

    // Re-running sync must be idempotent (zero duplicates)
    const secondSync = await syncProjectAssetsToProfileLibrary(proj);
    assert.equal(secondSync.syncedCount, 0);

    const entries = await listUnifiedLibraryEntries(profileId);
    const customBgs = entries.filter(
      (e) => e.sourceKind === 'custom' && e.category === 'backgrounds',
    );
    const customChars = entries.filter(
      (e) => e.sourceKind === 'custom' && e.category === 'characters',
    );

    assert.equal(customBgs.length, 1);
    assert.match(customBgs[0].title, /Серебряный лес/);
    assert.equal(customChars.length, 3);
    assert.ok(customChars.some((e) => e.title === 'Свой герой игры'));
    assert.ok(customChars.some((e) => e.title === 'Анимация бега · Кадр 1'));
    assert.ok(customChars.some((e) => e.title.includes('Прыжок') || e.title.includes('Jump')));

    // Deleting a synced entry keeps it deleted even if sync runs again
    await deleteCustomLibraryAsset(profileId, customBgs[0].id);
    await syncProjectAssetsToProfileLibrary(proj);
    const afterDelete = await listUnifiedLibraryEntries(profileId);
    assert.equal(
      afterDelete.filter((e) => e.sourceKind === 'custom' && e.category === 'backgrounds').length,
      0,
    );

    // Fallback entries work cleanly even when a project has no ownerProfileId
    const guestProj = { ...proj, ownerProfileId: undefined };
    const fallbackEntries = await listProjectFallbackLibraryEntries(guestProj);
    assert.equal(fallbackEntries.filter((e) => e.category === 'backgrounds').length, 1);
    assert.equal(fallbackEntries.filter((e) => e.category === 'characters').length, 3);
  } finally {
    setMemoryStoreForTests(null);
  }
});

test('Lesson 3 Stage 0: 5 concrete story directions build personalized game-opening story from real project data and migrate legacy Level 2 stories cleanly', () => {
  assert.deepEqual(
    STORY_TONE_PRESETS.map((p) => p.id),
    ['explore', 'treasure', 'rescue', 'defend', 'escape'],
  );

  const proj = createNewProject('Даня', 'Соколов');
  proj.gameBrief = {
    ...proj.gameBrief,
    title: 'Тайна хрустального леса',
    hero: 'Смелый лисёнок Искринка',
    world: 'Серебряный лес',
    goal: 'Найти три лунных кристалла',
  };
  proj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    enemyRefs: ['preset:enemy:forest-slime'],
    collectibleRefs: ['preset:obj:star-gold'],
  };
  proj.runnerGame.levels[1] = {
    ...proj.runnerGame.levels[0],
    id: 'lvl-2',
    name: 'Уровень 2 · Новый мир',
  };
  proj.runnerGame.character.name = 'Искринка';

  for (const dir of STORY_TONE_PRESETS) {
    const draft0 = buildGameIntroStoryDraft({
      brief: proj.gameBrief,
      runnerGame: proj.runnerGame,
      presetId: dir.id,
      variantIndex: 0,
    });
    const draft1 = buildGameIntroStoryDraft({
      brief: proj.gameBrief,
      runnerGame: proj.runnerGame,
      presetId: dir.id,
      variantIndex: 1,
    });
    const draft2 = buildGameIntroStoryDraft({
      brief: proj.gameBrief,
      runnerGame: proj.runnerGame,
      presetId: dir.id,
      variantIndex: 2,
    });
    assert.ok(draft0.title.trim().length > 3);
    assert.ok(draft0.text.trim().length > 20);
    assert.notEqual(draft0.text, draft1.text);
    assert.notEqual(draft1.text, draft2.text);
    assert.ok(!draft0.text.includes('«»'), 'Story must never render empty quotes');
    assert.ok(!draft0.title.includes('«»'), 'Story title must never render empty quotes');
    assert.ok(!draft0.text.includes('Уровень 2'), 'Game intro must never mention Level 2');
    assert.ok(!draft0.title.includes('Уровень 2'), 'Game intro title must never mention Level 2');
    assert.ok(!draft0.text.toLowerCase().includes('оригинальный игровой герой'));
  }

  const exploreDraft = buildGameIntroStoryDraft({
    brief: proj.gameBrief,
    runnerGame: proj.runnerGame,
    presetId: 'explore',
    variantIndex: 0,
  });
  assert.ok(exploreDraft.text.includes('Искринка'));
  assert.ok(exploreDraft.text.includes('Серебряный лес'));
  assert.ok(!exploreDraft.text.includes('таинственный мир'));
  assert.ok(!exploreDraft.text.includes('вглубь мира'));

  // Unnamed hero uses natural phrasing ("наш герой"), never "оригинальный игровой герой"
  const genericProj = createNewProject('Рома', 'Ильин');
  genericProj.gameBrief = {
    ...genericProj.gameBrief,
    world: 'Таинственный мир',
    hero: '',
    heroAppearance: {
      creatureType: 'животное',
      ageFeel: 'Молодой взрослый',
      roleTrait: 'весёлый изобретатель',
      faceFeatures: [],
      hairOrHead: 'рыжая чёлка',
      clothing: 'кожаная куртка',
      accessories: ['рюкзак', 'очки'],
      primaryColor: 'рыжий',
      secondaryColor: 'синий',
      palette: 'яркая',
      standoutDetail: 'хвост или крылышки',
      moodExpression: 'улыбчивый',
    },
  };
  genericProj.runnerGame.character.name = 'оригинальный игровой герой';
  genericProj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  const genericWithLvl2 = ensureLesson3Level2FromLevel1(genericProj.runnerGame, {
    title: 'Уровень 2 · Новый мир',
  });
  assert.equal(genericWithLvl2[0].introStory, undefined, 'Level 1 must never auto-receive introStory');
  assert.equal(genericWithLvl2[1].introStory, undefined, 'Level 2 must never auto-receive introStory');

  const genericDraft = buildGameIntroStoryDraft({
    brief: genericProj.gameBrief,
    runnerGame: genericProj.runnerGame,
    presetId: 'explore',
  });
  assert.ok(genericDraft.text.toLowerCase().includes('наш ') || genericDraft.text.toLowerCase().includes('главный герой'));
  assert.ok(!genericDraft.text.toLowerCase().includes('животное'));
  assert.ok(!genericDraft.text.toLowerCase().includes('молодой взрослый'));
  assert.ok(!genericDraft.text.toLowerCase().includes('хвост или крылышки'));
  assert.ok(!genericDraft.text.toLowerCase().includes('рюкзак'));
  assert.ok(!genericDraft.text.toLowerCase().includes('кожаная куртка'));
  assert.ok(!genericDraft.text.toLowerCase().includes('таинственный мир'));
  assert.ok(!genericDraft.text.toLowerCase().includes('вглубь мира'));
  assert.ok(!genericDraft.text.toLowerCase().includes('оригинальный игровой герой'));
  assert.ok(!genericDraft.text.includes('«»'));
  assert.ok(genericDraft.title.length <= 45);
  assert.ok(genericDraft.text.length >= 90 && genericDraft.text.length <= 360);

  // Named hero keeps real proper name without visual dump; variants differ genuinely
  const namedDraft0 = buildGameIntroStoryDraft({
    brief: {
      ...genericProj.gameBrief,
      world: 'Облачный архипелаг',
      goal: 'Вернуть звёздный свет',
      hero: 'Луми',
    },
    runnerGame: {
      ...genericProj.runnerGame,
      character: { ...genericProj.runnerGame.character, name: 'Луми' },
    },
    presetId: 'rescue',
    variantIndex: 0,
  });
  const namedDraft3 = buildGameIntroStoryDraft({
    brief: {
      ...genericProj.gameBrief,
      world: 'Облачный архипелаг',
      goal: 'Вернуть звёздный свет',
      hero: 'Луми',
    },
    runnerGame: {
      ...genericProj.runnerGame,
      character: { ...genericProj.runnerGame.character, name: 'Луми' },
    },
    presetId: 'rescue',
    variantIndex: 3,
  });
  assert.ok(namedDraft0.text.includes('Луми'));
  assert.notEqual(namedDraft0.text, namedDraft3.text);
  assert.ok(!namedDraft0.text.includes('рюкзак'));
  assert.ok(!namedDraft0.text.includes('молодой взрослый'));

  // Migration of legacy Level 2 story -> runnerGame.introStory preserves text/title/background and clears level-level introStory
  const legacyProj = createNewProject('Катя', 'Белова');
  legacyProj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  legacyProj.runnerGame.levels[1] = {
    ...legacyProj.runnerGame.levels[0],
    id: 'lvl-2-legacy',
    name: 'Уровень 2 · Старый',
    backgroundRef: 'blob:legacy-bg-custom',
    introStory: {
      enabled: true,
      title: 'Древняя легенда',
      text: 'Старинная история, написанная ребёнком ранее.',
      presetId: 'treasure',
    },
  };
  const migrated = normalizeLoadedProject(legacyProj);
  assert.equal(migrated.runnerGame.introStory?.enabled, true);
  assert.equal(migrated.runnerGame.introStory?.title, 'Древняя легенда');
  assert.equal(
    migrated.runnerGame.introStory?.text,
    'Старинная история, написанная ребёнком ранее.',
  );
  assert.equal(migrated.runnerGame.introStory?.storyDirection, 'treasure');
  assert.equal(migrated.runnerGame.introStory?.backgroundAssetId, 'blob:legacy-bg-custom');
  assert.equal(migrated.runnerGame.introStory?.voiceEnabled, undefined);
  assert.equal(migrated.runnerGame.levels[0].introStory, undefined);
  assert.equal(migrated.runnerGame.levels[1].introStory, undefined);

  const voicedProj = createNewProject('Оля', 'Миронова');
  voicedProj.runnerGame.introStory = {
    enabled: true,
    title: 'Сказка',
    text: 'Наш герой готов к дороге.',
    voiceEnabled: true,
    voiceSource: 'tts',
    voiceRate: 1.8, // clamped to 1.25
  };
  const normalizedVoiced = normalizeLoadedProject(voicedProj);
  assert.equal(normalizedVoiced.runnerGame.introStory?.voiceEnabled, true);
  assert.equal(normalizedVoiced.runnerGame.introStory?.voiceRate, 1.25);

  // Soft length warnings work without mutating or truncating child-written stories
  const shortValidation = validateStoryIntroInputs('Тайна леса', 'Наш герой входит в лес. Впереди ждёт дорога.');
  assert.equal(shortValidation.titleWarning, undefined);
  assert.equal(shortValidation.textWarning, undefined);

  const longValidation = validateStoryIntroInputs(
    'Очень длинное название сказочной истории о невероятных приключениях',
    'Первое предложение. Второе предложение. Третье предложение. Четвёртое предложение. Пятое предложение, которое делает текст слишком длинным для компактного экрана вступления и точно превышает лимит в триста шестьдесят символов, чтобы проверить мягкое предупреждение для ребёнка без принудительной обрезки написанного вручную текста.',
  );
  assert.ok(longValidation.titleWarning);
  assert.ok(longValidation.textWarning);

  // Legacy preset IDs & helper aliases remain backward compatible
  const legacyText = generateLevel2StoryIntro(proj.gameBrief, 'adventure', {
    runnerGame: proj.runnerGame,
  });
  assert.ok(legacyText.includes('Искринка'));
  assert.equal(
    typeof buildLevel2StoryDraft({ brief: proj.gameBrief, runnerGame: proj.runnerGame }).text,
    'string',
  );
});

test('Intro story sanitizer cleans legacy raw hero descriptions without harming normal stories', () => {
  const legacyScreenshotStory =
    'В краю «Остров облаков» ходили легенды о далёких землях, куда ещё не ступала нога путника. Однажды животное, молодой взрослый, весёлый изобретатель, хвост или крылышки по имени Исследователь с рюкзаком решает проверить, какие чудеса и загадки прячутся за горизонтом. Говорят, среди древних троп встречаются редкие находки (золотая монета). Так начинается большое путешествие!';

  const cleaned = sanitizeIntroStoryText(legacyScreenshotStory);
  assert.equal(
    cleaned,
    'В краю «Остров облаков» ходили легенды о далёких землях, куда ещё не ступала нога путника. Однажды наш герой решает проверить, какие чудеса и загадки прячутся за горизонтом. Говорят, среди древних троп встречаются редкие находки (золотая монета). Так начинается большое путешествие!',
  );

  // Additional legacy shapes
  assert.equal(
    sanitizeIntroStoryText(
      'Животное, молодой взрослый, весёлый изобретатель по имени Исследователь с рюкзаком отправляется в путь.',
    ),
    'Наш герой отправляется в путь.',
  );
  assert.equal(
    sanitizeIntroStoryText(
      'Однажды Исследователь с рюкзаком решает проверить, что скрывается впереди.',
    ),
    'Однажды наш герой решает проверить, что скрывается впереди.',
  );
  assert.equal(
    sanitizeIntroStoryText(
      'Только весёлый изобретатель с рюкзаком может встать на пути угрозы.',
    ),
    'Только наш герой может встать на пути угрозы.',
  );
  assert.equal(
    sanitizeIntroStoryText(
      'Сможет ли животное, молодой взрослый по имени Исследователь с рюкзаком дойти до выхода?',
    ),
    'Сможет ли наш герой дойти до выхода?',
  );
  assert.equal(
    sanitizeIntroStoryText(
      'Однажды человек, подросток, в кожаной куртке и очках по имени Смелый исследователь отправился в пещеру.',
    ),
    'Однажды наш герой отправился в пещеру.',
  );

  // Normal child-written stories and clean proper names stay untouched
  const normalKidStories = [
    'Однажды лис Рыжик пошёл искать ключи.',
    'Однажды кот по имени Барсик нашёл старую карту.',
    'Друзья, наш герой решает проверить, куда ведёт тропа.',
    'Однажды, когда стемнело, герой вышел из дома.',
    'Старинная история, написанная ребёнком ранее.',
    'Далеко за горизонтом раскинулся Серебряный лес с удивительными открытиями. Искринка отправляется в путь, чтобы вернуть свет.',
    '',
  ];
  for (const story of normalKidStories) {
    assert.equal(sanitizeIntroStoryText(story), story);
  }

  // Already-saved project is automatically cleaned by normalizeLoadedProject
  const savedProj = createNewProject('Миша', 'Соколов');
  savedProj.runnerGame.introStory = {
    enabled: true,
    title: 'Тайны края «Остров облаков»',
    text: legacyScreenshotStory,
  };
  savedProj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: {
      storyText: legacyScreenshotStory,
    },
  };
  const normalized = normalizeLoadedProject(savedProj);
  assert.ok(normalized.runnerGame.introStory?.text.includes('Однажды наш герой решает проверить'));
  assert.ok(!normalized.runnerGame.introStory?.text.includes('молодой взрослый'));
  assert.ok(!normalized.runnerGame.introStory?.text.includes('Исследователь с рюкзаком'));
  assert.ok(
    normalized.missions['mission-03']?.lesson3?.storyText?.includes(
      'Однажды наш герой решает проверить',
    ),
  );
  assert.ok(
    !normalized.missions['mission-03']?.lesson3?.storyText?.includes('хвост или крылышки'),
  );

  // Generator itself never leaks descriptive brief/name strings
  const uglyBriefProj = createNewProject('Аня', 'Петрова');
  uglyBriefProj.gameBrief = {
    ...uglyBriefProj.gameBrief,
    world: 'Остров облаков',
    hero: 'животное, молодой взрослый, весёлый изобретатель, хвост или крылышки',
  };
  uglyBriefProj.runnerGame.character.name = 'Исследователь с рюкзаком';
  for (let v = 0; v < 5; v++) {
    const draft = buildGameIntroStoryDraft({
      brief: uglyBriefProj.gameBrief,
      runnerGame: uglyBriefProj.runnerGame,
      presetId: 'explore',
      variantIndex: v,
    });
    assert.ok(!draft.text.toLowerCase().includes('животное'));
    assert.ok(!draft.text.toLowerCase().includes('молодой взрослый'));
    assert.ok(!draft.text.toLowerCase().includes('изобретатель'));
    assert.ok(!draft.text.toLowerCase().includes('крылышк'));
    assert.ok(!draft.text.toLowerCase().includes('рюкзак'));
    assert.ok(!draft.text.toLowerCase().includes('по имени'));
  }
});

test('Lesson 3 Attack Workshop: 6 locomotion cards, confidence gating, creature-specific ideas, and single explicit background color', () => {
  assert.equal(LESSON3_LOCOMOTION_CARDS.length, 6);

  const catRes = inferLocomotionProfileWithConfidence({ hero: 'Рыжий котёнок' });
  assert.equal(catRes.profile, 'quadruped');
  assert.equal(catRes.confident, true);

  const ghostRes = inferLocomotionProfileWithConfidence({ hero: 'Добрый призрак' });
  assert.equal(ghostRes.profile, 'hovering');
  assert.equal(ghostRes.confident, true);

  // Ambiguous description must NOT pretend high confidence
  const ambiguousRes = inferLocomotionProfileWithConfidence({
    hero: 'Искра',
    heroAppearance: {
      creatureType: 'фантастическое существо',
      roleTrait: '',
      faceFeatures: [],
      hairOrHead: '',
      clothing: '',
      accessories: [],
      primaryColor: '',
      secondaryColor: '',
      palette: '',
      standoutDetail: '',
      moodExpression: '',
    },
  });
  assert.equal(ambiguousRes.confident, false);

  // Quadruped kitten ideas must never propose human swords/hands
  const kittenMelee = getCreatureAttackIdeas({
    locomotionProfile: 'quadruped',
    attackType: 'melee',
    heroName: 'Мурзик',
    brief: { hero: 'Пушистый котёнок' },
  });
  assert.ok(kittenMelee.some((idea) => idea.toLowerCase().includes('лап')));
  assert.ok(!kittenMelee.some((idea) => /меч|рукой|ладонь/i.test(idea)));

  // Robot gets robot-appropriate ideas, bird gets bird-appropriate ideas
  const robotMelee = getCreatureAttackIdeas({
    locomotionProfile: 'biped',
    attackType: 'melee',
    heroName: 'Бот-9',
    brief: { hero: 'Металлический робот' },
  });
  assert.ok(robotMelee.some((idea) => /манипулятор|инструмент/i.test(idea)));

  const owlRanged = getCreatureAttackIdeas({
    locomotionProfile: 'flying',
    attackType: 'ranged',
    heroName: 'Сплюшка',
    brief: { hero: 'Белая сова' },
  });
  assert.ok(owlRanged.some((idea) => /пер|клюв/i.test(idea)));

  // Prompt contains strictly ONE background color (never "прозрачном или")
  const darkHeroPrompt = buildLesson3AttackPosePrompt({
    heroName: 'Уголёк',
    brief: { hero: 'Чёрный кот', heroAppearance: { colors: 'чёрный и тёмно-синий' } as never },
    locomotionProfile: 'quadruped',
    attackType: 'melee',
    attackActionIdea: 'Удар передней лапой вперёд',
    sampledHeroColors: [[25, 25, 35]],
  });
  assert.ok(!darkHeroPrompt.includes('прозрачном или'));
  assert.ok(darkHeroPrompt.includes('#FFFFFF'));

  const whiteHeroPrompt = buildLesson3AttackPosePrompt({
    heroName: 'Снежок',
    brief: { hero: 'Белый котёнок', heroAppearance: { colors: 'белый и светло-серый' } as never },
    locomotionProfile: 'quadruped',
    attackType: 'melee',
    attackActionIdea: 'Удар передней лапой вперёд',
    sampledHeroColors: [[250, 250, 250]],
  });
  assert.ok(!whiteHeroPrompt.includes('прозрачном или'));
  assert.ok(!whiteHeroPrompt.includes('(#FFFFFF)'));
});

test('Lesson 3 Idle Resolution: resolves Idle from poses.idle, idleFrames, lesson1HeroRef, project.assets, or preset without grabbing attack assets', () => {
  const proj = createNewProject('Тимур', 'Волков');
  proj.runnerGame.character.poses = {
    ...proj.runnerGame.character.poses,
    idle: '',
  };
  proj.runnerGame.character.idleFrames = ['blob:idle-from-frames'];
  proj.runnerGame.character.lesson1HeroRef = 'blob:l1-hero-main';
  proj.assets = [
    {
      assetId: 'l3-attack-123',
      purpose: 'character',
      poseSlot: 'attack',
      label: 'Атака',
      fileName: 'attack.png',
      mimeType: 'image/png',
      size: 1024,
      width: 256,
      height: 256,
      hasAlpha: true,
      createdAt: new Date().toISOString(),
    },
    {
      assetId: 'l1-hero-extra',
      purpose: 'character',
      poseSlot: 'idle',
      label: 'Герой Урок 1',
      fileName: 'hero.png',
      mimeType: 'image/png',
      size: 1024,
      width: 256,
      height: 256,
      hasAlpha: true,
      createdAt: new Date().toISOString(),
    },
  ];

  const resolved = resolveProjectHeroIdleCandidates(proj, 'preset:hero-default');
  assert.deepEqual(
    resolved.map((c) => c.ref),
    ['blob:idle-from-frames', 'blob:l1-hero-main', 'blob:l1-hero-extra', 'preset:hero-default'],
  );
  assert.ok(!resolved.some((c) => c.ref.includes('l3-attack-123')));

  const emptyProj = createNewProject('Пустой', 'Тест');
  emptyProj.runnerGame.character.poses = {
    ...emptyProj.runnerGame.character.poses,
    idle: '',
  };
  emptyProj.runnerGame.character.idleFrames = [];
  emptyProj.runnerGame.character.lesson1HeroRef = undefined;
  emptyProj.assets = [];
  assert.equal(resolveProjectHeroIdleCandidates(emptyProj).length, 0);
});

test('Lesson 3 Stage 1 Confidence & Display: custom blob upload keeps uncertain status without false biped assumption, and hero name avoids duplicate phrasing', () => {
  const proj = createNewProject('Артём', 'Белов');
  proj.gameBrief = {
    ...proj.gameBrief,
    hero: '',
    heroAppearance: {
      creatureType: 'оригинальный игровой герой',
      roleTrait: '',
      faceFeatures: [],
      hairOrHead: '',
      clothing: '',
      accessories: [],
      primaryColor: '',
      secondaryColor: '',
      palette: '',
      standoutDetail: '',
      moodExpression: '',
    },
  };
  proj.runnerGame.character.name = 'оригинальный игровой герой';
  proj.runnerGame.character.presetId = 'hero-knight';
  proj.runnerGame.character.locomotionProfile = undefined;
  proj.runnerGame.character.poses.idle = 'blob:custom-idle-123';

  const customBlobRes = inferLocomotionProfileWithConfidence(
    proj.gameBrief,
    proj.runnerGame.character,
  );
  assert.equal(customBlobRes.confident, false);

  const displayName = resolveLesson3HeroDisplayName(proj);
  assert.ok(!displayName.toLowerCase().includes('оригинальный игровой герой'));

  const promptNoDup = buildLesson3AttackPosePrompt({
    heroName: 'оригинальный игровой герой',
    brief: proj.gameBrief,
    locomotionProfile: 'custom',
    attackType: 'melee',
    attackActionIdea: '',
  });
  assert.ok(!promptNoDup.includes('оригинальный игровой герой (оригинальный игровой герой)'));
});

test('Lesson 3 HTML Export: embeds game-opening introStory splash, Lower Story Panel scaling, and voice narration controls without menuLevelPicker', async () => {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).document = {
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
        arc: () => {},
        ellipse: () => {},
        fill: () => {},
        stroke: () => {},
        translate: () => {},
        scale: () => {},
        rotate: () => {},
        clip: () => {},
        rect: () => {},
        drawImage: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        measureText: (txt: string) => ({ width: (txt || '').length * 8 }),
      }),
    }),
  };

  try {
    const proj = createNewProject('Лиза', 'Громова');
    proj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
    proj.runnerGame.introStory = {
      enabled: true,
      title: 'Тайна Волшебного леса',
      text: 'В далёком Волшебном лесу исчезли светящиеся кристаллы, и наш герой отправляется на поиски.',
      panelContrast: 'strong',
      storyDirection: 'treasure',
      voiceEnabled: true,
      voiceSource: 'tts',
      voiceRate: 0.95,
    };

    const exported = await buildStandaloneGameHtml(proj);
    assert.ok(exported.html.includes('storyIntroModal'));
    assert.ok(exported.html.includes('storyVoiceControls'));
    assert.ok(exported.html.includes('startIntroVoice'));
    assert.ok(exported.html.includes('stopIntroVoice'));
    assert.ok(exported.html.includes('openMissionBriefingModal'));
    assert.ok(exported.html.includes('commitStartFromBriefing'));
    assert.ok(exported.html.includes('0.96'));
    assert.ok(!exported.html.includes("overflowY = len > 380 ? 'auto'"));
    assert.ok(exported.html.includes('launchLocked'));
    assert.ok(!exported.html.includes('menuLevelPicker'));
    assert.ok(exported.html.includes('Начать приключение'));
    assert.ok(exported.html.includes('Пропустить'));
    assert.ok(exported.html.includes('Тайна Волшебного леса'));

    // Voice narration helper & rate clamping tests (including live edited text)
    assert.equal(clampVoiceRate(0.2), 0.75);
    assert.equal(clampVoiceRate(2.0), 1.25);
    assert.equal(clampVoiceRate(undefined), 0.95);
    assert.equal(
      buildNarrationText('Тайна леса', 'Собственный текст ребёнка для озвучки.'),
      'Тайна леса. Собственный текст ребёнка для озвучки.',
    );
    assert.equal(
      buildNarrationText('Тайна леса', 'Тайна леса хранит немало загадок.'),
      'Тайна леса хранит немало загадок.',
    );

    // Disabled story preserves toggle state cleanly in embedded JSON
    proj.runnerGame.introStory = {
      enabled: false,
      title: 'Скрытая история',
      text: 'Не показывается',
    };
    const exportedDisabled = await buildStandaloneGameHtml(proj);
    assert.ok(exportedDisabled.html.includes('"enabled":false'));
  } finally {
    (globalThis as Record<string, unknown>).document = prevDoc;
  }
});

test('Lesson 3 Projectile Customization & Always-Open Locomotion Cards: clamps size, preserves glow & shoot SFX in project & standalone runtime', async () => {
  const { clampHeroGameplayConfig, HERO_LIMITS } = await import('../src/utils/heroConfig.ts');
  const fs = await import('node:fs');
  const path = await import('node:path');

  const clamped = clampHeroGameplayConfig({
    attacks: ['stomp', 'ranged'],
    projectileSize: 9.5,
    projectileGlow: true,
    projectileGlowColor: '#A855F7',
    projectileSoundPreset: 'shoot-magic',
  });
  assert.equal(clamped.projectileSize, HERO_LIMITS.maxProjectileSize);
  assert.equal(clamped.projectileGlow, true);
  assert.equal(clamped.projectileGlowColor, '#A855F7');
  assert.equal(clamped.projectileSoundPreset, 'shoot-magic');

  const minClamped = clampHeroGameplayConfig({
    projectileSize: 0.1,
    projectileGlow: false,
  });
  assert.equal(minClamped.projectileSize, HERO_LIMITS.minProjectileSize);
  assert.equal(minClamped.projectileGlow, false);

  const proj = createNewProject('Аня', 'Волкова');
  proj.runnerGame.character.gameplay = clamped;
  const normalized = normalizeLoadedProject(proj);
  assert.equal(normalized.runnerGame.character.gameplay?.projectileSize, HERO_LIMITS.maxProjectileSize);
  assert.equal(normalized.runnerGame.character.gameplay?.projectileGlowColor, '#A855F7');
  assert.equal(normalized.runnerGame.character.gameplay?.projectileSoundPreset, 'shoot-magic');
  assert.equal(normalized.runnerGame.audio?.sfxPresets?.shoot, 'shoot-laser');

  assert.ok(STANDALONE_RUNNER_JS.includes('projectileSize'));
  assert.ok(STANDALONE_RUNNER_JS.includes('projectileGlow'));
  assert.ok(STANDALONE_RUNNER_JS.includes('projectileGlowColor'));
  assert.ok(STANDALONE_RUNNER_JS.includes('projectileSoundPreset'));
  assert.ok(STANDALONE_RUNNER_JS.includes("playSfx('shoot'"));

  const attackStepSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3AttackStep.tsx'),
    'utf8',
  );
  assert.ok(!attackStepSrc.includes('inferLocomotionProfileWithConfidence'));
  assert.ok(attackStepSrc.includes('data-testid="locomotion-cards-grid"'));
  assert.ok(attackStepSrc.includes('data-testid="projectile-size-slider"'));
  assert.ok(attackStepSrc.includes('data-testid="projectile-glow-toggle"'));
  assert.equal(attackStepSrc.includes('data-testid="projectile-test-sound-btn"'), false);

  const { BUILTIN_SHOOT_AUDIO_PATHS, getBuiltinShootAudioMap } = await import(
    '../src/audio/audioEngine.ts'
  );
  assert.deepEqual(BUILTIN_SHOOT_AUDIO_PATHS, {
    'shoot-laser': 'assets/aistudio/lasershot_709be124.mp3',
    'shoot-magic': 'assets/aistudio/mag_21ee8a0c.mp3',
    'shoot-fire': 'assets/aistudio/f2_9438cd1c.MP3',
    'shoot-plasma': 'assets/aistudio/im_bef35575.mp3',
    'shoot-whoosh': 'assets/aistudio/s_965af022.mp3',
  });
  for (const relPath of Object.values(BUILTIN_SHOOT_AUDIO_PATHS)) {
    assert.ok(
      fs.existsSync(path.resolve(process.cwd(), 'public', relPath)),
      `Missing shoot sound file: ${relPath}`,
    );
  }
  const shootMap = getBuiltinShootAudioMap();
  assert.equal(Object.keys(shootMap).length, 5);
});

test('Lesson 3 Melee Attack Customization: preserves visual effects (sparks/arc/slashes/shockwave/starburst/none), color, and 7 melee sounds', async () => {
  const {
    clampHeroGameplayConfig,
    MELEE_EFFECT_PRESETS,
    MELEE_SOUND_PRESETS,
  } = await import('../src/utils/heroConfig.ts');
  const {
    SFX_ALTERNATIVES,
    SFX_LABELS,
    BUILTIN_MELEE_AUDIO_PATHS,
    getBuiltinMeleeAudioMap,
  } = await import('../src/audio/audioEngine.ts');
  const fs = await import('node:fs');
  const path = await import('node:path');

  assert.ok(SFX_LABELS.melee_attack);
  assert.equal(SFX_ALTERNATIVES.melee_attack.length, 7);
  assert.equal(MELEE_EFFECT_PRESETS.length, 6);
  assert.equal(MELEE_SOUND_PRESETS.length, 8);
  assert.deepEqual(BUILTIN_MELEE_AUDIO_PATHS, {
    'melee-slash': 'assets/aistudio/strike_580502bc.mp3',
    'melee-punch': 'assets/aistudio/effects_0ff59be6.mp3',
    'melee-heavy': 'assets/aistudio/punch_e39d39c8.mp3',
  });
  for (const relPath of Object.values(BUILTIN_MELEE_AUDIO_PATHS)) {
    assert.ok(
      fs.existsSync(path.resolve(process.cwd(), 'public', relPath)),
      `Missing melee sound file: ${relPath}`,
    );
  }
  const meleeMap = getBuiltinMeleeAudioMap();
  assert.equal(Object.keys(meleeMap).length, 3);

  const clamped = clampHeroGameplayConfig({
    attacks: ['stomp', 'melee'],
    meleeEffectType: 'sparks',
    meleeEffectColor: '#F97316',
    meleeSoundPreset: 'melee-sparks',
  });
  assert.equal(clamped.meleeEffectType, 'sparks');
  assert.equal(clamped.meleeEffectColor, '#F97316');
  assert.equal(clamped.meleeSoundPreset, 'melee-sparks');

  const fallback = clampHeroGameplayConfig({
    attacks: ['stomp', 'melee'],
    meleeEffectType: 'invalid-effect' as never,
  });
  assert.equal(fallback.meleeEffectType, 'sparks');
  assert.equal(fallback.meleeEffectColor, '#FACC15');
  assert.equal(fallback.meleeSoundPreset, 'melee-slash');

  const proj = createNewProject('Тимур', 'Орлов');
  proj.runnerGame.character.gameplay = clamped;
  const normalized = normalizeLoadedProject(proj);
  assert.equal(normalized.runnerGame.character.gameplay?.meleeEffectType, 'sparks');
  assert.equal(normalized.runnerGame.character.gameplay?.meleeEffectColor, '#F97316');
  assert.equal(normalized.runnerGame.character.gameplay?.meleeSoundPreset, 'melee-sparks');
  assert.equal(normalized.runnerGame.audio?.sfxPresets?.melee_attack, 'melee-slash');

  assert.ok(STANDALONE_RUNNER_JS.includes('meleeEffectType'));
  assert.ok(STANDALONE_RUNNER_JS.includes('meleeEffectColor'));
  assert.ok(STANDALONE_RUNNER_JS.includes('meleeSoundPreset'));
  assert.ok(STANDALONE_RUNNER_JS.includes('spawnMeleeEffectParticles'));
  assert.ok(STANDALONE_RUNNER_JS.includes("playSfx('melee_attack'"));

  const attackStepSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3AttackStep.tsx'),
    'utf8',
  );
  assert.ok(attackStepSrc.includes('data-testid="lesson3-melee-card"'));
  assert.ok(attackStepSrc.includes('melee-effect-'));
  assert.equal(attackStepSrc.includes('data-testid="melee-test-sound-btn"'), false);
  assert.equal(attackStepSrc.includes('melee-sound-'), false);

  const soundStepSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3SoundStep.tsx'),
    'utf8',
  );
  assert.ok(soundStepSrc.includes('data-testid="lesson3-sound-step"'));
  assert.ok(soundStepSrc.includes('data-testid="sound-mode-single"'));
  assert.ok(soundStepSrc.includes('data-testid="sound-mode-dual"'));
  assert.ok(soundStepSrc.includes('data-testid={`attack-option-${opt.slot}-${opt.id}`}'));
  assert.ok(soundStepSrc.includes('meleeSoundPreset'));
  assert.ok(soundStepSrc.includes('projectileSoundPreset'));
  assert.ok(soundStepSrc.includes('Сгенерировать ещё вариант'));
});

test('Lesson 3 Stage 1 Two-Page Rework: enforces 3 review challenges, persists reflection with custom answers, preserves contrast & backwards compatibility, and removes mode switcher', async () => {
  const { MISSION_03_V3 } = await import('../src/data/missionsV3.ts');
  const { evaluateStepRequirements } = await import('../src/utils/stepGating.ts');
  const { resolveGameIntroVisualStyle } = await import('../src/utils/gameIntroTheme.ts');
  const fs = await import('node:fs');
  const path = await import('node:path');

  assert.equal(MISSION_03_V3.steps.length, 8);
  const introStep = MISSION_03_V3.steps[0];
  assert.equal(introStep.id, 'm3-s0-intro');
  assert.equal(introStep.title, 'Ты уже создал свою игру. Что дальше?');

  // Fresh project must complete all 3 review challenges before step gating marks Page 1 complete
  const freshProj = createNewProject('Мила', 'Соколова');
  freshProj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  const freshEval = evaluateStepRequirements(freshProj, MISSION_03_V3, introStep);
  assert.equal(freshEval.canAdvance, false);
  assert.equal(freshEval.checklistItems[0]?.id, 'l3-intro-review');
  assert.equal(freshEval.checklistItems[0]?.done, false);

  // Partial challenges (2 of 3) still keep Page 1 locked
  freshProj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: {
      introActivePage: 'review',
      reviewChallenge1Done: true,
      reviewChallenge1Matches: { bg: 'bg', title: 'title', play: 'play', hero: 'hero' },
      reviewChallenge2Done: true,
      reviewChallenge2Matches: { idle: 'idle', run: 'run', jump: 'jump', fall: 'fall' },
      reviewChallenge2QuestionAnswer: 'a',
      reviewChallenge3Done: false,
    },
  };
  assert.equal(evaluateStepRequirements(freshProj, MISSION_03_V3, introStep).canAdvance, false);

  // Completing all 3 challenges + structured reflection with custom answers persists across normalization without affecting coins
  const coinsBefore = freshProj.coins.balance;
  freshProj.missions['mission-03'].lesson3 = {
    ...freshProj.missions['mission-03'].lesson3,
    introActivePage: 'story',
    reviewChallenge3Done: true,
    reviewChallenge3Answers: ['add_platform', 'fix_obstacle'],
    reviewCompleted: true,
    storyPanelContrast: 'strong',
  };
  freshProj.lesson3ReviewReflection = {
    abilities: ['создавать героя', 'строить игровой уровень', '__custom__'],
    abilitiesCustom: 'Придумал историю про сову',
    likedMost: '__custom__',
    likedMostCustom: 'Настраивать прыжки и бонусы',
    hardestPart: 'настроить анимацию и кадры',
    updatedAt: '2026-12-14T10:00:00.000Z',
  };
  freshProj.runnerGame.introStory = {
    enabled: true,
    title: 'Тайна поляны',
    text: 'Наш герой выходит из леса навстречу приключениям.',
    panelContrast: 'strong',
    storyDirection: 'explore',
  };
  const reloaded = normalizeLoadedProject(freshProj);
  assert.equal(reloaded.coins.balance, coinsBefore);
  assert.equal(reloaded.missions['mission-03']?.lesson3?.reviewChallenge1Done, true);
  assert.equal(reloaded.missions['mission-03']?.lesson3?.reviewChallenge2Done, true);
  assert.equal(reloaded.missions['mission-03']?.lesson3?.reviewChallenge3Done, true);
  assert.deepEqual(reloaded.missions['mission-03']?.lesson3?.reviewChallenge3Answers, [
    'add_platform',
    'fix_obstacle',
  ]);
  assert.equal(reloaded.missions['mission-03']?.lesson3?.introActivePage, 'story');
  assert.equal(reloaded.lesson3ReviewReflection?.abilitiesCustom, 'Придумал историю про сову');
  assert.equal(reloaded.lesson3ReviewReflection?.likedMostCustom, 'Настраивать прыжки и бонусы');
  assert.equal(reloaded.lesson3ReviewReflection?.hardestPart, 'настроить анимацию и кадры');
  assert.equal(reloaded.runnerGame.introStory?.panelContrast, 'strong');
  assert.equal(evaluateStepRequirements(reloaded, MISSION_03_V3, introStep).canAdvance, true);

  // Legacy projects with reviewQuizSolved still pass gating seamlessly
  const legacyQuizProj = createNewProject('Илья', 'Новиков');
  legacyQuizProj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: { reviewQuizSolved: true },
  };
  assert.equal(evaluateStepRequirements(legacyQuizProj, MISSION_03_V3, introStep).canAdvance, true);

  // Panel contrast modifies panel opacity smoothly
  const softStyle = resolveGameIntroVisualStyle(reloaded.runnerGame.uiConfig, 'forest', 'soft');
  const strongStyle = resolveGameIntroVisualStyle(reloaded.runnerGame.uiConfig, 'forest', 'strong');
  assert.notEqual(softStyle.panelBgCss, strongStyle.panelBgCss);
  assert.ok(strongStyle.panelBgCss.includes('0.96'));
  assert.ok(softStyle.panelBgCss.includes('0.72'));

  // Verify Page 1 content, 3 challenges, structured reflection, updated 7 cards, and Page 2 isolation
  const reviewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3ReviewPage.tsx'),
    'utf8',
  );
  assert.ok(reviewSrc.includes('Вспомни, что ты уже умеешь'));
  assert.ok(reviewSrc.includes('А знаешь, как игра оживляет персонажа?'));
  assert.ok(reviewSrc.includes('Проверь, что ты запомнил!'));
  assert.ok(reviewSrc.includes('Из чего состоит стартовый экран игры?'));
  assert.ok(reviewSrc.includes('Соедини движение и позу героя'));
  assert.ok(
    reviewSrc.includes(
      'Представь, что мы оставили только одну картинку героя. Сможет ли он продолжать двигаться по уровню? Что изменится?',
    ),
  );
  assert.ok(reviewSrc.includes('Сможет ли герой добраться до финиша?'));
  assert.ok(reviewSrc.includes('Оглянись назад: что ты уже умеешь?'));
  assert.ok(reviewSrc.includes('Напиши, что именно тебе понравилось'));
  assert.ok(reviewSrc.includes('Создай позу атаки и научи героя побеждать противников'));
  assert.ok(reviewSrc.includes('Собери новое приключение из созданных материалов'));
  assert.ok(reviewSrc.includes('Я готов перейти'));
  assert.equal(reviewSrc.includes('GoogleVidsVoiceSection'), false);
  assert.equal(reviewSrc.includes('PlayPreviewStage'), false);

  const introSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3IntroStep.tsx'),
    'utf8',
  );
  assert.equal(introSrc.includes('Зачем нужно вступление?'), false);
  assert.equal(introSrc.includes('compose-from-game-btn'), false);
  assert.equal(introSrc.includes('intro-preview-tab-menu'), false);
  assert.equal(introSrc.includes('Лёгкая'), false);
  assert.ok(introSrc.includes('Контрастность текстовой панели'));
  assert.ok(introSrc.includes('Я готов перейти'));

  // Verify Базовый / PRO UI switcher is completely removed from MissionRunner, PromptBuilder, and HeroPoseWorkshopStep
  const missionRunnerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/MissionRunner.tsx'),
    'utf8',
  );
  assert.equal(missionRunnerSrc.includes('>Базовый<'), false);
  assert.equal(missionRunnerSrc.includes('>PRO<'), false);

  const promptBuilderSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/PromptBuilder.tsx'),
    'utf8',
  );
  assert.equal(promptBuilderSrc.includes('PRO-шпаргалка'), false);

  const poseWorkshopSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/HeroPoseWorkshopStep.tsx'),
    'utf8',
  );
  assert.equal(poseWorkshopSrc.includes('Бонус / PRO'), false);
});

test('Lesson 3 Mark Challenges Enhancements: Challenge 1-3 evaluators, hidden Challenge 2 state names pre-match, multi-select checkboxes, and local animations', async () => {
  const {
    CHALLENGE1_TARGETS,
    CHALLENGE2_QUESTION_OPTIONS,
    CHALLENGE2_TARGETS,
    CHALLENGE3_OPTIONS,
    evaluateChallenge1Matches,
    evaluateChallenge2Matches,
    evaluateChallenge3Selection,
  } = await import('../src/utils/lesson3ReviewChallenges.ts');
  const fs = await import('node:fs');
  const path = await import('node:path');

  // Challenge 1 evaluator
  assert.equal(CHALLENGE1_TARGETS.length, 4);
  assert.equal(
    CHALLENGE1_TARGETS.find((t) => t.slotId === 'hero')?.description,
    'показывает, за кого будет играть пользователь',
  );
  assert.equal(
    evaluateChallenge1Matches({ bg: 'bg', title: 'title', play: 'play', hero: 'hero' }),
    true,
  );
  assert.equal(
    evaluateChallenge1Matches({ bg: 'title', title: 'bg', play: 'play', hero: 'hero' }),
    false,
  );

  // Challenge 2 evaluator & question options
  assert.equal(CHALLENGE2_TARGETS.length, 4);
  assert.equal(
    evaluateChallenge2Matches({ idle: 'idle', run: 'run', jump: 'jump', fall: 'fall' }),
    true,
  );
  assert.equal(
    evaluateChallenge2Matches({ idle: 'run', run: 'idle', jump: 'jump', fall: 'fall' }),
    false,
  );
  assert.deepEqual(
    CHALLENGE2_QUESTION_OPTIONS.map((o) => o.id),
    ['a', 'b', 'c'],
  );

  // Challenge 3 multi-select evaluator: must fix BOTH chasm AND landing obstacle, without change_bg
  assert.equal(CHALLENGE3_OPTIONS.length, 4);
  assert.deepEqual(evaluateChallenge3Selection([]), {
    solved: false,
    hasGapFix: false,
    hasObstacleFix: false,
    hasInvalidBgOption: false,
    status: 'empty',
  });
  assert.equal(evaluateChallenge3Selection(['add_platform']).solved, false);
  assert.equal(evaluateChallenge3Selection(['add_platform']).status, 'partial_gap_only');
  assert.equal(evaluateChallenge3Selection(['shorten_gap']).solved, false);
  assert.equal(evaluateChallenge3Selection(['shorten_gap']).status, 'partial_gap_only');
  assert.equal(evaluateChallenge3Selection(['fix_obstacle']).solved, false);
  assert.equal(evaluateChallenge3Selection(['fix_obstacle']).status, 'partial_obstacle_only');
  assert.equal(
    evaluateChallenge3Selection(['add_platform', 'fix_obstacle', 'change_bg']).solved,
    false,
  );
  assert.equal(
    evaluateChallenge3Selection(['add_platform', 'fix_obstacle', 'change_bg']).status,
    'invalid_bg',
  );
  assert.equal(evaluateChallenge3Selection(['change_bg']).status, 'invalid_bg');
  assert.equal(evaluateChallenge3Selection(['add_platform', 'fix_obstacle']).solved, true);
  assert.equal(evaluateChallenge3Selection(['shorten_gap', 'fix_obstacle']).solved, true);
  assert.equal(
    evaluateChallenge3Selection(['add_platform', 'shorten_gap', 'fix_obstacle']).solved,
    true,
  );

  // Verify UI copy, hidden state badges pre-match, checkboxes, and visual simulation controls
  const reviewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3ReviewPage.tsx'),
    'utf8',
  );
  const visualsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3ChallengeVisuals.tsx'),
    'utf8',
  );

  // Challenge 1 updated copy (no repetition) + visual simulation
  assert.equal(reviewSrc.includes('название знакомит игрока с названием'), false);
  assert.ok(
    reviewSrc.includes('Отлично! Ты правильно разобрался в устройстве игрового меню!'),
  );
  assert.ok(reviewSrc.includes('Название позволяет узнать, как называется твоя игра.'));
  assert.ok(reviewSrc.includes('Challenge1StartMenuDemo'));
  assert.ok(visualsSrc.includes('1. Появляется фон мира'));
  assert.ok(visualsSrc.includes('6. Открывается первый уровень игры'));
  assert.ok(visualsSrc.includes('Повторить'));
  assert.ok(visualsSrc.includes('Остановить'));

  // Challenge 2 hidden state names before match + Образец fallback badge + mode comparison demo
  assert.ok(reviewSrc.includes('const c2ShowPoseNames = c2PosesSolved || challenge2Done'));
  assert.ok(reviewSrc.includes('Образец'));
  assert.ok(
    reviewSrc.includes(
      'Верно! Движение героя по уровню и смена его поз — разные вещи. Игра может перемещать одну картинку, но для выразительного бега нужны разные кадры.',
    ),
  );
  assert.ok(reviewSrc.includes('Challenge2SpriteModeDemo'));
  assert.ok(visualsSrc.includes('Режим 1. Один кадр'));
  assert.ok(visualsSrc.includes('Режим 2. Несколько кадров'));

  // Challenge 3 multi-select notice, real <input type="checkbox">, hints, and route simulation
  assert.ok(
    reviewSrc.includes('Можно выбрать несколько ответов. Отметь все подходящие решения.'),
  );
  assert.ok(reviewSrc.includes('type="checkbox"'));
  assert.ok(
    reviewSrc.includes(
      'Ты уже исправил одну проблему. Но проверь ещё место, где герой должен приземлиться. Не забывай об опасности!',
    ),
  );
  assert.ok(
    reviewSrc.includes(
      'Изменение фона сделает игру красивее, но сможет ли оно помочь герою перепрыгнуть пропасть?',
    ),
  );
  assert.ok(
    reviewSrc.includes(
      'Отлично! Ты исправил маршрут и помог герою добраться до финиша. Геймдизайнер не только создаёт препятствия, но и проверяет, сможет ли игрок преодолеть их.',
    ),
  );
  assert.ok(reviewSrc.includes('Challenge3RouteSimulation'));
  assert.ok(visualsSrc.includes('Посмотреть ещё раз'));
  assert.ok(visualsSrc.includes('Проблемный участок уровня'));
  assert.ok(visualsSrc.includes('Исправленный маршрут'));
});

test('Lesson 3 Intro Workshop Redesign: 3-stage UI, 5 directions without hero appearance/stats, 6 themes, left/center position, Google Vids modal, persistence, and HTML export', async () => {
  const {
    STORY_TONE_PRESETS,
    buildGameIntroStoryDraft,
    validateStoryIntroInputs,
  } = await import('../src/utils/lesson3Prompts.ts');
  const {
    GAME_INTRO_THEME_PRESETS,
    normalizeIntroContrast,
    resolveGameIntroVisualStyle,
  } = await import('../src/utils/gameIntroTheme.ts');
  const { buildStandaloneGameHtml } = await import('../src/storage/htmlExport.ts');
  const fs = await import('node:fs');
  const path = await import('node:path');

  // 1. Five story directions each generate distinct literary variants without hero appearance/age/clothes/stats
  assert.deepEqual(
    STORY_TONE_PRESETS.map((p) => p.id),
    ['explore', 'treasure', 'rescue', 'defend', 'escape'],
  );
  const project = createNewProject('Мила', 'Орлова');
  project.gameBrief = {
    ...project.gameBrief,
    title: 'Тайна Облачного леса',
    world: 'Облачный лес',
    genre: 'Волшебное приключение',
    visualStyle: 'Сказка',
    goal: 'Найти древние кристаллы',
    hero: 'Мила',
    heroAppearance: {
      ...(project.gameBrief.heroAppearance || {
        creatureType: 'Человек',
        roleTrait: 'Исследователь',
        faceFeatures: [],
        hairOrHead: 'Короткие волосы',
        clothing: 'бирюзовая куртка и кеды',
        accessories: ['рюкзак'],
        primaryColor: '#20B5A7',
        secondaryColor: '#F3C54A',
        palette: 'яркая',
        standoutDetail: 'шарф',
        moodExpression: 'смелое',
      }),
      genderOption: 'Девочка / девушка',
      ageFeel: 'Подросток',
      clothing: 'бирюзовая куртка и кеды',
      accessories: ['рюкзак'],
    },
  };
  project.runnerGame.character.name = 'Лиса-исследователь, жёлтый шарф, рюкзак, 3 HP';
  project.runnerGame.levels = buildLesson1TestLevelForTheme('forest');

  const forbiddenAppearanceWords = /(куртк|рюкзак|кед|шарф|жёлт|бирюзов|подросток|hp|хп|возраст|хвост)/i;
  for (const dir of STORY_TONE_PRESETS) {
    assert.ok(dir.imageSrc, `Direction ${dir.id} must define an illustrated imageSrc`);
    const v0 = buildGameIntroStoryDraft({
      brief: project.gameBrief,
      runnerGame: project.runnerGame,
      presetId: dir.id,
      variantIndex: 0,
    });
    const v1 = buildGameIntroStoryDraft({
      brief: project.gameBrief,
      runnerGame: project.runnerGame,
      presetId: dir.id,
      variantIndex: 1,
    });
    assert.notEqual(v0.text, v1.text, `Direction ${dir.id} variants 0 and 1 must differ`);
    assert.ok(v0.text.length >= 120 && v0.text.length <= 350, `${dir.id} text length=${v0.text.length}`);
    assert.equal(forbiddenAppearanceWords.test(v0.text), false);
    assert.equal(forbiddenAppearanceWords.test(v1.text), false);
    const val = validateStoryIntroInputs(v0.title, v0.text);
    assert.ok(val.sentenceCount >= 2 && val.sentenceCount <= 4);
  }

  // 2. Six intro visual themes, contrast normalization (only medium/strong), and left/center positioning
  assert.deepEqual(
    GAME_INTRO_THEME_PRESETS.map((t) => t.id),
    ['storybook', 'magic', 'cartoon', 'scifi', 'mystery', 'retro'],
  );
  assert.equal(normalizeIntroContrast('soft'), 'medium');
  assert.equal(normalizeIntroContrast('medium'), 'medium');
  assert.equal(normalizeIntroContrast('strong'), 'strong');

  const styles = GAME_INTRO_THEME_PRESETS.map((t) =>
    resolveGameIntroVisualStyle(project.runnerGame.uiConfig, 'forest', 'medium', t.id, 'left'),
  );
  assert.equal(new Set(styles.map((s) => s.panelBgCss)).size, 6);
  assert.equal(new Set(styles.map((s) => s.panelPatternCss)).size, 6);
  assert.equal(new Set(styles.map((s) => `${s.panelRadiusCss}|${s.panelClipPathCss}`)).size, 6);
  assert.ok(new Set(styles.map((s) => s.displayFontCss)).size >= 5);
  assert.ok(styles.every((s) => s.panelPosition === 'left'));
  assert.ok(styles[0].scrimGradientCss.includes('90deg'));

  // 2b. Styles dynamically follow the child's chosen UI palette (e.g. Cyber dark neon vs Cute light pastel)
  const cyberStorybook = resolveGameIntroVisualStyle(
    { themeId: 'cyber', primaryColor: '#0B1829', accentColor: '#22D3EE' },
    'cyber',
    'medium',
    'storybook',
    'center',
  );
  const cuteStorybook = resolveGameIntroVisualStyle(
    { themeId: 'cute', primaryColor: '#FFF5F8', accentColor: '#FF5C93' },
    'clouds',
    'medium',
    'storybook',
    'center',
  );
  assert.equal(cyberStorybook.isLightUi, false);
  assert.equal(cuteStorybook.isLightUi, true);
  assert.notEqual(cyberStorybook.panelBgCss, cuteStorybook.panelBgCss);
  assert.notEqual(cyberStorybook.titleColor, cuteStorybook.titleColor);
  assert.equal(cuteStorybook.accentColor, '#FF5C93');
  assert.equal(cyberStorybook.accentColor, '#22D3EE');

  // 3. Persistence of storyThemeId, panelPosition, and panelContrast across normalizeLoadedProject without mutating level 1 bg or UI theme
  const level1BgBefore = project.runnerGame.levels[0]?.backgroundRef;
  const uiThemeBefore = project.runnerGame.uiConfig?.themeId;
  project.runnerGame.introStory = {
    enabled: true,
    title: 'Тайна Облачного леса',
    text: 'Среди просторов «Облачный лес» открылась новая тропа. Наш герой отправляется в путь.',
    backgroundAssetId: 'preset:bg:space',
    panelContrast: 'strong',
    storyThemeId: 'magic',
    panelPosition: 'left',
    storyDirection: 'explore',
    voiceEnabled: false,
  };
  const reloaded = normalizeLoadedProject(project);
  assert.equal(reloaded.runnerGame.introStory?.storyThemeId, 'magic');
  assert.equal(reloaded.runnerGame.introStory?.panelPosition, 'left');
  assert.equal(reloaded.runnerGame.introStory?.panelContrast, 'strong');
  assert.equal(reloaded.runnerGame.levels[0]?.backgroundRef, level1BgBefore);
  assert.equal(reloaded.runnerGame.uiConfig?.themeId, uiThemeBefore);

  // 4. Standalone HTML export renders theme, left positioning, and clean intro modal without audio and with audio
  const prevDoc = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({
      width: 640,
      height: 360,
      toDataURL: () => 'data:image/png;base64,AA==',
      getContext: () => ({
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        globalAlpha: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'top',
        fillRect: () => {},
        strokeRect: () => {},
        clearRect: () => {},
        fillText: () => {},
        strokeText: () => {},
        save: () => {},
        restore: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        arc: () => {},
        ellipse: () => {},
        fill: () => {},
        stroke: () => {},
        translate: () => {},
        scale: () => {},
        rotate: () => {},
        clip: () => {},
        rect: () => {},
        drawImage: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        measureText: (txt: string) => ({ width: (txt || '').length * 8 }),
      }),
    }),
  };

  try {
    const exportedSilent = await buildStandaloneGameHtml(reloaded);
    assert.ok(exportedSilent.html.includes('data-story-theme="magic"'));
    assert.ok(exportedSilent.html.includes('data-panel-position="left"'));
    assert.ok(exportedSilent.html.includes('left:36px;bottom:22px;'));
    assert.ok(exportedSilent.html.includes('Начать приключение'));

    const voicedProject = normalizeLoadedProject({
      ...reloaded,
      runnerGame: {
        ...reloaded.runnerGame,
        introStory: {
          ...reloaded.runnerGame.introStory!,
          voiceEnabled: true,
          voiceSource: 'audio',
          audioAssetId: 'blob:voice-123',
          audioFileName: 'intro.mp3',
        },
      },
    });
    const exportedVoiced = await buildStandaloneGameHtml(voicedProject);
    assert.ok(exportedVoiced.html.includes('storyVoiceControls'));
    assert.ok(exportedVoiced.html.includes('data-story-theme="magic"'));
  } finally {
    (globalThis as Record<string, unknown>).document = prevDoc;
  }

  // 5. Source verification of cleaned UI, 3-stage workshop, proposal confirmation, and Google Vids modal
  const missionRunnerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/MissionRunner.tsx'),
    'utf8',
  );
  assert.ok(missionRunnerSrc.includes('Придумай историю для своей игры'));
  assert.ok(missionRunnerSrc.includes("!(isLesson3Intro && lesson3IntroPage === 'story')"));

  const introSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3IntroStep.tsx'),
    'utf8',
  );
  assert.equal(introSrc.includes('1. Повторение и план урока'), false);
  assert.equal(introSrc.includes('2. Вступление и озвучка'), false);
  assert.equal(introSrc.includes('PlayPreviewStage'), false);
  assert.ok(introSrc.includes('lesson3-story-stage-indicator'));
  assert.ok(introSrc.includes('О чём будет твоя история?'));
  assert.ok(introSrc.includes('Оформление и результат'));
  assert.ok(introSrc.includes('Выбери стиль своей истории'));
  assert.ok(introSrc.includes('Посмотри результат'));
  assert.ok(introSrc.includes('workshop-result-panel'));
  assert.ok(introSrc.includes('Применить этот вариант'));
  assert.ok(introSrc.includes('Расположение текстовой панели'));
  assert.ok(introSrc.includes('По центру'));
  assert.ok(introSrc.includes('Слева'));

  const googleVidsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/GoogleVidsVoiceSection.tsx'),
    'utf8',
  );
  assert.ok(googleVidsSrc.includes('Открыть инструкцию'));
  assert.ok(googleVidsSrc.includes('data-testid="google-vids-guide-modal"'));
  assert.equal(googleVidsSrc.includes('data-testid="google-vids-5-step-guide"'), false);
});

test('Lesson 3 Step 6 Panorama Rework: dynamic format math (21:9/4:1/8:1), themes, non-seamless prompt, dimension warnings, persistence & HTML export', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { MISSION_03_V3 } = await import('../src/data/missionsV3.ts');
  const {
    PANORAMA_FLOW_URL,
    PANORAMA_THEME_IDEAS,
    MARK_PANORAMA_ENDS_EARLY_MESSAGE,
    buildLesson3PanoramaPrompt,
  } = await import('../src/utils/lesson3Prompts.ts');

  // 1. Step 6 header & copy in MISSION_03_V3
  const panoStep = MISSION_03_V3.steps.find((s) => s.id === 'm3-s5-panorama')!;
  assert.equal(panoStep.order, 6);
  assert.equal(panoStep.title, 'Создай широкий фон для своего мира!');
  assert.ok(panoStep.goalSummary.includes('Камера последует за ним'));

  // 2. Dynamic format recommendation across short (28), standard (48), and long (96) levels
  const baseProj = createNewProject('Алиса', 'Романова');
  baseProj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  const baseLvl = baseProj.runnerGame.levels[0];

  const shortLvl = {
    ...baseLvl,
    tilemap: { ...baseLvl.tilemap!, cols: 28, tileSize: 45 },
  };
  const mediumLvl = {
    ...baseLvl,
    tilemap: { ...baseLvl.tilemap!, cols: 48, tileSize: 45 },
  };
  const longLvl = {
    ...baseLvl,
    tilemap: { ...baseLvl.tilemap!, cols: 96, tileSize: 45 },
  };

  const shortSizing = calculatePanoramaSizing(shortLvl);
  assert.equal(shortSizing.recommendedPresetId, '21:9');
  assert.equal(shortSizing.recommendedWidthPx, 1260);
  assert.equal(shortSizing.recommendedCols, 28);

  const mediumSizing = calculatePanoramaSizing(mediumLvl);
  assert.equal(mediumSizing.recommendedPresetId, '4:1');
  assert.equal(mediumSizing.recommendedWidthPx, 2160);
  assert.equal(mediumSizing.recommendedCols, 48);
  assert.equal(mediumSizing.coveragePercent, 100);

  const longSizing = calculatePanoramaSizing(longLvl);
  assert.equal(longSizing.recommendedPresetId, '8:1');
  assert.equal(longSizing.recommendedWidthPx, 4320);
  assert.equal(longSizing.recommendedCols, 96);

  // 3. Dimension evaluation: ends-early Mark warning, exact fit, and excessive width warning
  const shortImgOnMedium = evaluatePanoramaDimensions(1260, 540, '4:1', mediumLvl);
  assert.equal(shortImgOnMedium.isEndsEarlyWarning, true);
  assert.equal(shortImgOnMedium.markMessage, MARK_PANORAMA_ENDS_EARLY_MESSAGE);

  const exactFitOnMedium = evaluatePanoramaDimensions(2160, 540, '4:1', mediumLvl);
  assert.equal(exactFitOnMedium.isEndsEarlyWarning, false);
  assert.equal(exactFitOnMedium.isTooWideWarning, false);
  assert.equal(exactFitOnMedium.routeCoveragePct, 100);

  const tooWideOnMedium = evaluatePanoramaDimensions(4320, 540, '4:1', mediumLvl);
  assert.equal(tooWideOnMedium.isTooWideWarning, true);

  // 4. 7 illustrated theme cards + prompt without seamless wording + full restrictions
  assert.equal(PANORAMA_THEME_IDEAS.length, 7);
  assert.deepEqual(
    PANORAMA_THEME_IDEAS.map((t) => t.title),
    [
      'Парящие острова',
      'Волшебный лес',
      'Космическая станция',
      'Подводный мир',
      'Древняя пустыня',
      'Неоновый город',
      'Своя идея',
    ],
  );
  const prompt = buildLesson3PanoramaPrompt({
    presetId: '4:1',
    customScene: 'от золотой опушки к облачному замку',
    brief: { world: 'Хрустальный лес', visualStyle: '2D мультфильм', moodPalette: 'бирюзовая и золотая' },
    themeId: 'floating_islands',
    sizing: mediumSizing,
  });
  assert.equal(/бесшовн/i.test(prompt), false);
  assert.ok(prompt.includes('Одна цельная непрерывная панорама игрового мира'));
  assert.ok(prompt.includes('без главного героя'));
  assert.ok(prompt.includes('без врагов'));
  assert.ok(prompt.includes('без отдельных игровых бонусов'));
  assert.ok(prompt.includes('без игровых платформ переднего плана'));
  assert.ok(prompt.includes('без текста и интерфейсов'));
  assert.ok(prompt.includes('без повторяющихся одинаковых участков'));

  // 5. Settings persistence across normalizeLoadedProject & HTML export compatibility
  baseProj.runnerGame.levels = ensureLesson3Level2FromLevel1(baseProj.runnerGame, {
    panoramaRef: 'blob:pano-test-4x1',
    panoramaAspect: '4:1',
  });
  baseProj.runnerGame.levels[1].backgroundContrast = 'lighter';
  baseProj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: {
      customPanoramaAssetId: 'pano-test-4x1',
      customPanoramaRef: 'blob:pano-test-4x1',
      customPanoramaAspect: '4:1',
      customPanoramaThemeId: 'magic_forest',
      customPanoramaCustomScene: 'древний мост и светлячки',
      customPanoramaOriginalAssetId: 'orig-pano-test-4x1',
      customPanoramaFraming: { zoom: 1.15, offsetX: 40, offsetY: 55 },
      customPanoramaCameraChecked: true,
    },
  };
  const restored = normalizeLoadedProject(baseProj);
  assert.equal(restored.runnerGame.levels[1].backgroundRef, 'blob:pano-test-4x1');
  assert.equal(restored.runnerGame.levels[1].backgroundScrollMode, 'panorama');
  assert.equal(restored.runnerGame.levels[1].panoramicAspectPreset, '4:1');
  assert.equal(restored.runnerGame.levels[1].backgroundContrast, 'lighter');
  assert.equal(restored.missions['mission-03']?.lesson3?.customPanoramaThemeId, 'magic_forest');
  assert.equal(restored.missions['mission-03']?.lesson3?.customPanoramaFraming?.zoom, 1.15);

  const prevDoc = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({
      width: 64,
      height: 64,
      toDataURL: () => 'data:image/png;base64,AA==',
      getContext: () => ({
        save: () => {}, restore: () => {}, clearRect: () => {}, fillRect: () => {},
        strokeRect: () => {}, fillText: () => {}, beginPath: () => {}, closePath: () => {},
        moveTo: () => {}, lineTo: () => {}, quadraticCurveTo: () => {}, arc: () => {},
        ellipse: () => {}, fill: () => {}, stroke: () => {}, translate: () => {},
        scale: () => {}, rotate: () => {}, clip: () => {}, rect: () => {}, drawImage: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        measureText: (txt: string) => ({ width: (txt || '').length * 8 }),
      }),
    }),
  };
  try {
    const htmlOut = await buildStandaloneGameHtml(restored);
    assert.ok(htmlOut.html.includes('"backgroundScrollMode":"panorama"'));
    assert.ok(htmlOut.html.includes('"panoramicAspectPreset":"4:1"'));
    assert.ok(htmlOut.html.includes('"backgroundContrast":"lighter"'));
    assert.ok(htmlOut.html.includes('panoDrawW = Math.max(W, Math.round(H * imgAspect))'));
  } finally {
    (globalThis as Record<string, unknown>).document = prevDoc;
  }

  // 6. UI contract: Google Flow link, zero 18+ notice, MissionRunner duplicate 'Почему это важно?' excluded
  const panoStepSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3PanoramaStep.tsx'),
    'utf8',
  );
  assert.ok(panoStepSrc.includes('PANORAMA_FLOW_URL'));
  assert.equal(PANORAMA_FLOW_URL, 'https://labs.google/fx/tools/flow');
  assert.equal(panoStepSrc.includes('Возрастное ограничение'), false);
  assert.equal(panoStepSrc.includes('panorama-age-restriction-notice'), false);
  assert.ok(panoStepSrc.includes('Дополнительная справка'));

  const missionRunnerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/MissionRunner.tsx'),
    'utf8',
  );
  assert.ok(missionRunnerSrc.includes("currentStep.id !== 'm3-s5-panorama'"));
});

test('Lesson 3 Step 8 Rework: 3-level progression, Level 2 resize preserving Level 1, 15 ReCoins cap, non-blocking gating, prioritized custom catalog & smooth camera', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { MISSION_03_V3 } = await import('../src/data/missionsV3.ts');
  const { LESSON3_MAX_COINS, LESSON3_STAGE_REWARDS } = await import('../src/data/rewardsConfig.ts');
  const { STANDALONE_RUNNER_JS } = await import('../src/engine/runnerRuntimeScript.ts');
  const { buildLevelEditorCatalog } = await import('../src/utils/levelEditorLibrary.ts');
  const {
    LEVEL2_LENGTH_PRESETS,
    LESSON3_STEP8_QUESTS,
    awardLesson3CoinsWithCap,
    getMission3CoinsEarned,
    resizeLevel2TilemapCols,
  } = await import('../src/utils/lesson3Prompts.ts');
  const { evaluateStepRequirements } = await import('../src/utils/stepGating.ts');

  // 1. Copy & rewards metadata
  const step8 = MISSION_03_V3.steps.find((s) => s.id === 'm3-s6-level2')!;
  const step9 = MISSION_03_V3.steps.find((s) => s.id === 'm3-s7-complete')!;
  assert.equal(step8.title, 'Собери второй уровень своей игры!');
  assert.equal(step9.coinReward, 15);
  assert.equal(LESSON3_MAX_COINS, 15);
  assert.equal(
    LESSON3_STAGE_REWARDS.goalParams.amount +
      LESSON3_STAGE_REWARDS.level2Save.amount +
      LESSON3_STAGE_REWARDS.playtestComplete.amount,
    15,
  );
  assert.equal(LEVEL2_LENGTH_PRESETS.map((p) => p.cols).join(','), '32,48,64');
  assert.equal(LESSON3_STEP8_QUESTS.length, 5);

  // 2. Level 2 resize preserves Level 1 untouched
  const proj = createNewProject('Мила', 'Соколова');
  proj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame, {
    panoramaRef: 'blob:pano-test',
    panoramaAspect: '4:1',
  });
  const lvl1Snapshot = JSON.stringify(proj.runnerGame.levels[0]);

  const lvl2Long = resizeLevel2TilemapCols(proj.runnerGame.levels[1].tilemap!, 64, 'forest');
  assert.equal(lvl2Long.cols, 64);
  assert.ok(lvl2Long.portal.col >= 58);

  const lvl2Short = resizeLevel2TilemapCols(lvl2Long, 32, 'forest');
  assert.equal(lvl2Short.cols, 32);
  assert.ok(lvl2Short.portal.col < 32);
  assert.equal(JSON.stringify(proj.runnerGame.levels[0]), lvl1Snapshot);

  // 3. Strict 15 ReCoins cap across Lesson 3 (3 + 7 + 5) & no +20 payout in Lesson3CompleteStep
  let wallet = proj.coins;
  const r1 = awardLesson3CoinsWithCap(
    wallet,
    LESSON3_STAGE_REWARDS.goalParams.amount,
    LESSON3_STAGE_REWARDS.goalParams.reason,
    LESSON3_STAGE_REWARDS.goalParams.id,
    'm3-s6-level2',
  );
  wallet = r1.wallet;
  assert.equal(r1.awarded, 3);

  const r2 = awardLesson3CoinsWithCap(
    wallet,
    LESSON3_STAGE_REWARDS.level2Save.amount,
    LESSON3_STAGE_REWARDS.level2Save.reason,
    LESSON3_STAGE_REWARDS.level2Save.id,
    'm3-s6-level2',
  );
  wallet = r2.wallet;
  assert.equal(r2.awarded, 7);

  const r3 = awardLesson3CoinsWithCap(
    wallet,
    LESSON3_STAGE_REWARDS.playtestComplete.amount,
    LESSON3_STAGE_REWARDS.playtestComplete.reason,
    LESSON3_STAGE_REWARDS.playtestComplete.id,
    'm3-s6-level2',
  );
  wallet = r3.wallet;
  assert.equal(r3.awarded, 5);
  assert.equal(getMission3CoinsEarned(wallet), 15);

  const rExtra = awardLesson3CoinsWithCap(
    wallet,
    20,
    'Extra bonus attempt',
    'lesson3-extra-attempt',
    'm3-s7-complete',
  );
  assert.equal(rExtra.awarded, 0);
  assert.equal(getMission3CoinsEarned(rExtra.wallet), 15);

  // 4. Non-blocking Step 8 gating: completes once saved + playtest completed (even without fixed item counts/decor)
  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, step8).canAdvance, false);
  proj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: {
      level2Edited: true,
      level2Saved: true,
      level2PlaytestLaunched: true,
      level2PlaytestCompleted: true,
      level2FreeBuildUnlocked: true,
    },
  };
  assert.equal(evaluateStepRequirements(proj, MISSION_03_V3, step8).canAdvance, true);

  // 5. User materials prioritized in catalog when prioritizeUserMaterials = true
  proj.assets.push(
    {
      assetId: 'custom_plat_1',
      fileName: 'plat.png',
      mimeType: 'image/png',
      size: 1200,
      width: 64,
      height: 64,
      hasAlpha: true,
      purpose: 'other',
      materialRole: 'block',
      userLevelMaterial: true,
      label: 'Кристальный мост',
      createdAt: '2026-12-15T00:00:00.000Z',
    },
    {
      assetId: 'custom_bonus_1',
      fileName: 'gem.png',
      mimeType: 'image/png',
      size: 900,
      width: 64,
      height: 64,
      hasAlpha: true,
      purpose: 'collectible',
      materialRole: 'collectible',
      label: 'Сияющий рубин',
      createdAt: '2026-12-15T00:00:00.000Z',
    },
  );
  const prioritizedCatalog = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: false,
    assets: proj.assets,
    prioritizeUserMaterials: true,
  });
  assert.equal(prioritizedCatalog.blocks[0]?.ref, 'blob:custom_plat_1');
  assert.equal(prioritizedCatalog.bonuses[0]?.ref, 'blob:custom_bonus_1');

  // 6. Camera damping & source UI contracts
  assert.ok(STANDALONE_RUNNER_JS.includes('Math.exp(-10 * Math.min(dt, 0.05))'));
  assert.equal(STANDALONE_RUNNER_JS.includes('Math.round(camX * 0.35)'), false);

  const step8Src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3Level2Step.tsx'),
    'utf8',
  );
  assert.ok(step8Src.includes('Большое испытание'));
  assert.ok(step8Src.includes('Пример на будущее'));
  assert.ok(step8Src.includes('Начать строительство'));
  assert.ok(step8Src.includes('Чем твой второй уровень отличается от первого?'));
  assert.ok(step8Src.includes('Удалось ли пройти уровень так, как ты задумал?'));
  assert.ok(step8Src.includes('Что ты хотел бы улучшить в своей игре дальше?'));

  const completeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3CompleteStep.tsx'),
    'utf8',
  );
  assert.equal(completeSrc.includes('lesson3-complete-reward'), false);
  assert.ok(completeSrc.includes('getMission3CoinsEarned'));

  const inspectorSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/game-builder/SelectedCellInspector.tsx'),
    'utf8',
  );
  assert.ok(inspectorSrc.includes('Заменить картинку (поведение сохранится)'));

  const missionRunnerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/MissionRunner.tsx'),
    'utf8',
  );
  assert.ok(missionRunnerSrc.includes("currentStep.id !== 'm3-s6-level2'"));
});





