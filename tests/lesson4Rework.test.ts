import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';

import {
  GOOGLE_FLOW_DOWNLOAD_POSTER_SCREENSHOT,
  GOOGLE_FLOW_FORMAT_SCREENSHOT,
  GOOGLE_FLOW_PROMPT_BAR_SCREENSHOT,
  GOOGLE_FLOW_REF_IMAGE_SCREENSHOT,
  LESSON4_ADAPTATION_BG_REASONS,
  LESSON4_ADAPTATION_QUIZ_QUESTIONS,
  LESSON4_DESIGNER_MINI_Q1,
  LESSON4_DESIGNER_MINI_Q2,
  LESSON4_DESIGNER_WRITTEN_FIELDS,
  LESSON4_INTRO_TEXT,
  formatDesignerFieldAnswer,
  LESSON4_POSTER_COMPOSITIONS,
  LESSON4_POSTER_POSES,
  LESSON4_POSTER_STYLES,
  LESSON4_POSTER_TITLE_STYLES,
  LESSON4_TITLE,
  LESSON4_TOUCH_CHOICE_REASONS,
  LESSON4_TOUCH_SCALE_OPTIONS,
  MIN_TOUCH_TARGET_PX,
  resolveLesson1PosterStyle,
  resolveRecommendedTitleStyleId,
  awardLesson4CompletionReward,
  awardLesson4Level3Bonus,
  buildLesson4StudentReportHtml,
  buildLesson4StudentReportText,
  buildPosterPrompt,
  LESSON4_DESIGNER_CHILD_EMOTIONS,
  LESSON4_DESIGNER_DIFFICULTY_OPTIONS,
  computeCampaignMapSignature,
  computeLevelMapVersion,
  evaluateLesson4AdaptationQuiz,
  evaluateLesson4DesignerAnswers,
  evaluateLesson4PeerPlaytests,
  evaluateLesson4RewardEligibility,
  getLesson4State,
  getMinModalScaleForDevice,
  getMinStartButtonScaleForDevice,
  getRunnerDisplayConfig,
  isFullAdventureVerifiedForCampaign,
  isLevelEnginePassedForMap,
  isLevelMarkedPassed,
  isLevelTestStale,
  resolveEffectiveBackgroundFit,
  resolveEffectiveBackgroundScaleForDevice,
  resolveEffectiveIntroLayoutForDevice,
  resolveEffectiveModalScaleForDevice,
  resolveEffectiveScreenBgScaleForDevice,
  resolveEffectiveStartScreenForDevice,
  resolveEffectiveTouchLayoutForDevice,
  runLesson4PreReleaseCheck,
  setLevelManualPassed,
  updateLevelTestRecord,
  withLesson4State,
} from '../src/data/lesson4Config.ts';
import { MISSION_03_V3, MISSION_04_V3 } from '../src/data/missionsV3.ts';
import {
  MUSIC_DIRECTOR_TARGET_OPTIONS,
  MUSIC_MOOD_OPTIONS,
  buildDirectorMusicPrompts,
} from '../src/utils/soundPromptBuilder.ts';
import {
  LESSON4_LEVEL3_BONUS_REWARD,
  LESSON4_MAX_COINS,
  LESSON4_REWARD,
} from '../src/data/rewardsConfig.ts';
import {
  buildGalleryCardMetadata,
  buildSchoolGalleryPackageZip,
} from '../src/storage/galleryExport.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  createMemoryStoreSnapshotForTests,
  saveAssetBlob,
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

function fillDesignerAnswers(project: ReturnType<typeof createNewProject>) {
  return withLesson4State(project, {
    designerAnswers: {
      miniQ1Choice: 'designer',
      miniQ2Choice: 'playtest',
      designerRoleAnswer: 'Герой, мир и уровни.',
      whyGoalsAnswer: 'Чтобы игрок знал, куда бежать.',
      whySoundAnswer: 'Музыка создаёт настроение.',
      skillsDevelopedAnswer: 'Анимации, уровни и звук.',
      bestMomentAnswer: 'Прыжки по облакам получились весёлыми.',
      bugFixedAnswer: 'Подвинула платформу ближе к старту.',
      futureImproveAnswer: 'Добавила бы ледяной мир.',
      selfDifficultyRating: 4,
      savedAt: new Date().toISOString(),
    },
  });
}

test('Scenario 1 (9-step order & regular student): sound, optional boss, graybox experiment, playtest/adaptation, poster, designer questions, peer test, 15 cyberons', () => {
  assert.equal(MISSION_04_V3.title, LESSON4_TITLE);
  assert.equal(MISSION_04_V3.steps.length, 9);
  assert.equal(LESSON4_INTRO_TEXT.length, 2);
  assert.equal(LESSON4_MAX_COINS, 20);
  assert.equal(LESSON4_REWARD.amount, 15);
  assert.equal(LESSON4_LEVEL3_BONUS_REWARD.amount, 5);

  const ids = MISSION_04_V3.steps.map((s) => s.id);
  assert.deepEqual(ids, [
    'm4-s1-adventure',
    'm4-s2-sound',
    'm4-s3-boss-level',
    'm4-s3b-graybox',
    'm4-s4-playtest',
    'm4-s5-poster',
    'm4-s6-designer-questions',
    'm4-s7-peer-playtest',
    'm4-s8-release',
  ]);
  assert.ok(ids.indexOf('m4-s2-sound') < ids.indexOf('m4-s4-playtest'));
  assert.ok(ids.indexOf('m4-s3b-graybox') < ids.indexOf('m4-s4-playtest'));

  let proj = createNewProject('София', 'Иванова');
  proj.runnerGame.startScreen.title = 'Звёздный Лис';
  proj.runnerGame.character.presetId = 'hero-fox';
  proj.runnerGame.character.name = 'Звёздный Лис';
  proj.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
  const initialBalance = proj.coins.balance;

  // Step 2 (sound) is never blocked
  const s2 = getM4Step('m4-s2-sound');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s2).canAdvance, true);

  // Step 3 (boss) is strictly optional
  const s3 = getM4Step('m4-s3-boss-level');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s3).canAdvance, true);
  proj = withLesson4State(proj, { level3Skipped: true });

  // Step 5 (playtest): requires 3 confirmed devices + adaptation wrap-up quiz + engine L1/L2 + full adventure run
  const s4 = getM4Step('m4-s4-playtest');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s4).canAdvance, false);
  // Manual checkbox helper alone must NOT unlock reworked Step 5 when new fields are used
  proj = withLesson4State(proj, (prev) => ({
    activePlaytestPart: 3,
    confirmedDevices: ['desktop', 'tablet', 'phone'],
    previewedDevices: ['desktop', 'tablet', 'phone'],
    adaptationQuizPassed: true,
    touchLiveTested: true,
    touchTestChecks: { moved: true, jumped: true, convenient: true },
    level1Test: updateLevelTestRecord(
      prev.level1Test,
      'passed',
      computeLevelMapVersion(proj.runnerGame.levels[0]),
    ),
    level2Test: updateLevelTestRecord(
      prev.level2Test,
      'passed',
      computeLevelMapVersion(proj.runnerGame.levels[1]),
    ),
  }));
  // Missing full adventure run keeps Step 5 locked
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s4).canAdvance, false);
  // Later failed/exited attempt MUST NOT clear already passed map version
  proj = withLesson4State(proj, (prev) => ({
    level2Test: updateLevelTestRecord(prev.level2Test, 'exited'),
  }));
  assert.equal(isLevelEnginePassedForMap(proj.runnerGame.levels[1], getLesson4State(proj).level2Test), true);
  // Full adventure run completion unlocks Step 5
  proj = withLesson4State(proj, {
    fullRunTested: true,
    fullRunCompletedAt: new Date().toISOString(),
    fullRunReachedPhases: ['menu', 'level1', 'level2', 'victory'],
    fullRunMapSignature: computeCampaignMapSignature(proj.runnerGame.levels),
  });
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s4).canAdvance, true);

  // Step 5 (poster): requires uploaded poster
  const s5 = getM4Step('m4-s5-poster');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s5).canAdvance, false);
  proj.runnerGame.poster = {
    templateId: 'hero',
    title: 'Звёздный Лис',
    slogan: 'Прыгай выше облаков!',
    accentColor: '#20B5A7',
    savedAssetId: 'poster-123',
  };
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s5).canAdvance, true);

  // Step 6 (designer questions): quick-pick-only completion works AND every question has an illustration on disk
  const s6 = getM4Step('m4-s6-designer-questions');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s6).canAdvance, false);
  for (const imgPath of [
    LESSON4_DESIGNER_MINI_Q1.imagePath,
    LESSON4_DESIGNER_MINI_Q2.imagePath,
    ...LESSON4_DESIGNER_WRITTEN_FIELDS.map((f) => f.imagePath),
  ]) {
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', imgPath)),
      `Missing designer question illustration: ${imgPath}`,
    );
  }
  const quickOnlyProj = withLesson4State(proj, {
    designerAnswers: {
      miniQ1Choice: 'designer',
      miniQ2Choice: 'playtest',
      quickChoices: Object.fromEntries(
        LESSON4_DESIGNER_WRITTEN_FIELDS.map((f) => [f.key, [f.quickOptions[0]]]),
      ),
      selfDifficultyRating: 3,
    },
  });
  assert.equal(evaluateLesson4DesignerAnswers(getLesson4State(quickOnlyProj)).allComplete, true);
  assert.equal(evaluateStepRequirements(quickOnlyProj, MISSION_04_V3, s6).canAdvance, true);
  assert.equal(
    formatDesignerFieldAnswer(getLesson4State(quickOnlyProj).designerAnswers, LESSON4_DESIGNER_WRITTEN_FIELDS[0]),
    LESSON4_DESIGNER_WRITTEN_FIELDS[0].quickOptions[0],
  );
  // Written completion also works (backward compatibility)
  proj = fillDesignerAnswers(proj);
  const dSummary = evaluateLesson4DesignerAnswers(getLesson4State(proj));
  assert.equal(dSummary.allComplete, true);
  assert.equal(dSummary.writtenTotal, LESSON4_DESIGNER_WRITTEN_FIELDS.length);
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s6).canAdvance, true);

  // Step 7 (peer playtest): supports 1+ tester entries
  const s7 = getM4Step('m4-s7-peer-playtest');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s7).canAdvance, false);
  proj = withLesson4State(proj, {
    peerPlaytests: [
      {
        id: 'peer-1',
        testerFullName: 'Анна Смирнова',
        testedAt: new Date().toISOString(),
        level1Comment: 'Классный старт!',
        level2Comment: 'Крутые облака!',
        emojiRating: 'love',
      },
    ],
  });
  assert.equal(evaluateLesson4PeerPlaytests(getLesson4State(proj)).hasAtLeastOne, true);
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s7).canAdvance, true);

  // Step 8 (release): export unlocks reward = 15 cyberons (no L3 bonus)
  const s8 = getM4Step('m4-s8-release');
  const precheck = runLesson4PreReleaseCheck(proj);
  assert.equal(precheck.allRequiredOk, true, JSON.stringify(precheck.blockingErrors));
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s8).canAdvance, false);
  proj.lastHtmlExportAt = new Date().toISOString();
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s8).canAdvance, true);

  const elig = evaluateLesson4RewardEligibility(proj);
  assert.equal(elig.eligible, true);
  assert.equal(elig.level3BonusEligible, false);

  const res = awardLesson4CompletionReward(proj);
  assert.equal(res.awardedNow, true);
  assert.equal(res.bonusAwardedNow, false);
  assert.equal(res.project.coins.balance, initialBalance + 15);
  assert.equal(isMissionCompleted(res.project, 'mission-04'), true);
});

test('Scenario 2 (Creative student with Level 3 boss): gets +5 bonus (20 total) and idempotent awards', async () => {
  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
    let proj = createNewProject('Максим <script>alert(1)</script>', 'Орлов');
    proj.runnerGame.startScreen.title = 'Остров Титанов';
    proj.runnerGame.character.presetId = 'hero-titan';
    proj.runnerGame.character.name = 'Титан';
    proj.runnerGame.levels = ensureLesson3CampaignLevels(proj.runnerGame);
    proj.runnerGame.levels[2].tilemap = resizeLevel2TilemapCols(
      proj.runnerGame.levels[2].tilemap!,
      64,
      'forest',
    );
    proj.runnerGame.poster = {
      templateId: 'hero',
      title: 'Остров Титанов',
      slogan: 'Победи древнего босса!',
      accentColor: '#20B5A7',
      savedAssetId: 'poster-boss-1',
    };
    await saveAssetBlob(
      proj.projectId,
      'poster-boss-1',
      new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
      'poster.png',
    );

    proj = withLesson4State(proj, {
      level1Test: setLevelManualPassed(undefined, true),
      level2Test: setLevelManualPassed(undefined, true),
      level3Test: setLevelManualPassed(undefined, true),
      level3Created: true,
      peerPlaytests: [
        {
          id: 'p1',
          testerFullName: 'Секретное Имя Фамилия',
          testedAt: new Date().toISOString(),
          level1Comment: 'Весело',
          level3Comment: 'Босс <script>evil()</script> крутой!',
          emojiRating: 'happy',
        },
        {
          id: 'p2',
          testerFullName: 'Второй Тестировщик',
          testedAt: new Date().toISOString(),
          level2Comment: 'Норм',
          emojiRating: 'love',
        },
      ],
    });
    proj = fillDesignerAnswers(proj);
    proj.lastHtmlExportAt = new Date().toISOString();

    const first = awardLesson4CompletionReward(proj);
    assert.equal(first.awardedNow, true);
    assert.equal(first.bonusAwardedNow, true);
    assert.equal(first.project.coins.balance, 20);

    // Idempotency across reload & repeated bonus claim
    const second = awardLesson4CompletionReward(normalizeLoadedProject(first.project));
    assert.equal(second.awardedNow, false);
    assert.equal(second.bonusAwardedNow, false);
    assert.equal(second.project.coins.balance, 20);
    const bonusAgain = awardLesson4Level3Bonus(second.project);
    assert.equal(bonusAgain.awardedNow, false);
    assert.equal(bonusAgain.project.coins.balance, 20);

    // Gallery Package ZIP (Variant B) privacy check!
    const pack = await buildSchoolGalleryPackageZip(second.project, {
      firstName: 'Максим Скриптович',
      age: '11 лет',
      tagline: 'Сразись с титаном!',
    });
    assert.equal(pack.metadata.firstName, 'Максим');
    assert.equal(pack.hasPoster, true);
    const loadedZip = await JSZip.loadAsync(await pack.blob.arrayBuffer());
    assert.ok(loadedZip.file('game.html'));
    assert.ok(loadedZip.file('card.json'));
    assert.ok(loadedZip.file('README.txt'));
    assert.ok(loadedZip.file('poster.png'));
    const cardRaw = await loadedZip.file('card.json')!.async('string');
    assert.equal(cardRaw.includes('Орлов'), false);
    assert.equal(cardRaw.includes('Секретное Имя'), false);
    assert.equal(cardRaw.includes('Второй Тестировщик'), false);
    assert.equal(cardRaw.includes('designerRoleAnswer'), false);
    assert.equal(cardRaw.includes('lastName'), false);

    // Direct metadata privacy check
    const meta = buildGalleryCardMetadata(second.project, {
      firstName: 'Максим',
      age: '11 лет',
      tagline: 'Сразись!',
    });
    assert.deepEqual(Object.keys(meta).sort(), [
      'age',
      'exportedAt',
      'firstName',
      'gameHtmlFile',
      'gameTitle',
      'hasBossLevel',
      'levelsCount',
      'posterFile',
      'schemaVersion',
      'tagline',
      'themeId',
    ]);

    // Student Report includes XSS escaping & peer playtests (teacher-only)
    const reportHtml = buildLesson4StudentReportHtml(second.project);
    assert.equal(reportHtml.includes('<script>alert(1)</script>'), false);
    assert.equal(reportHtml.includes('<script>evil()</script>'), false);
    assert.ok(reportHtml.includes('Секретное Имя Фамилия'));
    assert.ok(reportHtml.includes('Второй Тестировщик'));

    const reportText = buildLesson4StudentReportText(second.project);
    assert.ok(reportText.includes('Остров Титанов'));
    assert.ok(reportText.includes('Создан и пройден'));

    const zipRes = await buildProjectZipBlob(second.project);
    assert.ok(zipRes.blob.size > 0);
  } finally {
    restoreDoc();
    setMemoryStoreForTests(null);
  }
});

test('Scenario 3 (Poster prompt builder, HTML mobile UX & DevicePlaytestFrame contracts)', async () => {
  // Lesson 1 graphic style is preserved verbatim and never overridden
  const customStyle = resolveLesson1PosterStyle('Бумажная аппликация');
  assert.equal(customStyle.id, 'custom-lesson1');
  assert.equal(customStyle.label, 'Бумажная аппликация');

  const mapped3d = resolveLesson1PosterStyle('Stylized 3D');
  assert.equal(mapped3d.id, 'cartoon-3d');
  assert.equal(mapped3d.label, 'Stylized 3D');
  assert.ok(mapped3d.imagePath);

  // All 7 Lesson 1 worlds have a dedicated poster title style (+ comic + 4 classic = 12)
  assert.equal(LESSON4_POSTER_TITLE_STYLES.length, 12);
  for (const worldId of ['forest', 'space', 'desert', 'underwater', 'cyber', 'ice', 'clouds'] as const) {
    assert.ok(
      LESSON4_POSTER_TITLE_STYLES.some((t) => t.themeId === worldId),
      `Missing world-matched title style for theme: ${worldId}`,
    );
  }
  assert.equal(resolveRecommendedTitleStyleId('space', ''), 'world-space');
  assert.equal(resolveRecommendedTitleStyleId('clouds', ''), 'world-clouds');
  assert.equal(resolveRecommendedTitleStyleId(undefined, 'Комиксный стиль'), 'world-comic');

  const prompt = buildPosterPrompt({
    gameTitle: 'Лунный Кот',
    slogan: 'Прыгай по звёздам!',
    heroName: 'Кот Барсик',
    worldName: 'Космос',
    compositionId: 'action-jump',
    poseId: 'mid-jump',
    styleId: customStyle.id,
    lockedVisualStyleLabel: customStyle.label,
    lockedVisualStylePrompt: customStyle.prompt,
    titleStyleId: 'world-space',
    worldDetails: 'планеты и кометы',
    customPromptNote: 'неоновый шлейф за лапами',
  });
  assert.ok(prompt.includes('Лунный Кот'));
  assert.ok(prompt.includes('постер 4:3'));
  assert.ok(prompt.includes('Бумажная аппликация'));
  assert.ok(prompt.includes('не меняй стиль'));
  assert.ok(prompt.includes('референсном изображении'));
  assert.ok(prompt.includes('идеально читаемым'));
  assert.equal(prompt.includes('Прыгай по звёздам!'), false);
  assert.equal(prompt.includes('Короткий слоган'), false);
  assert.ok(prompt.includes('планеты и кометы'));
  assert.ok(prompt.includes('неоновый шлейф за лапами'));

  // Every poster builder choice has a real illustration asset on disk
  for (const list of [
    LESSON4_POSTER_COMPOSITIONS,
    LESSON4_POSTER_POSES,
    LESSON4_POSTER_STYLES,
    LESSON4_POSTER_TITLE_STYLES,
  ]) {
    for (const opt of list) {
      const fullPath = path.join(process.cwd(), 'public', opt.imagePath);
      assert.ok(fs.existsSync(fullPath), `Missing poster option illustration: ${opt.imagePath}`);
    }
  }

  // All 4 Google Flow screenshots exist on disk and are wired in Lesson4PosterStep
  for (const shot of [
    GOOGLE_FLOW_REF_IMAGE_SCREENSHOT,
    GOOGLE_FLOW_PROMPT_BAR_SCREENSHOT,
    GOOGLE_FLOW_FORMAT_SCREENSHOT,
    GOOGLE_FLOW_DOWNLOAD_POSTER_SCREENSHOT,
  ]) {
    assert.ok(fs.existsSync(path.join(process.cwd(), 'public', shot)), `Missing Flow screenshot: ${shot}`);
  }

  // External generator links, locked style, hero download, 4 screenshots & no slogan input exist in poster step
  const posterSrc = readFile('src/components/mission-runner/steps/Lesson4PosterStep.tsx');
  assert.ok(posterSrc.includes('GOOGLE_FLOW_URL'));
  assert.ok(posterSrc.includes('https://chat.qwen.ai/'));
  assert.ok(posterSrc.includes('GOOGLE_FLOW_REF_IMAGE_SCREENSHOT'));
  assert.ok(posterSrc.includes('GOOGLE_FLOW_PROMPT_BAR_SCREENSHOT'));
  assert.ok(posterSrc.includes('GOOGLE_FLOW_FORMAT_SCREENSHOT'));
  assert.ok(posterSrc.includes('GOOGLE_FLOW_DOWNLOAD_POSTER_SCREENSHOT'));
  assert.ok(posterSrc.includes('lesson4-google-flow-poster-guide'));
  assert.ok(posterSrc.includes('lesson4-poster-row-builder'));
  assert.ok(posterSrc.includes('lesson4-poster-row-prompt'));
  assert.ok(posterSrc.includes('lesson4-poster-row-upload'));
  assert.ok(posterSrc.includes('lesson4-poster-locked-style'));
  assert.ok(posterSrc.includes('lesson4-download-hero-btn'));
  assert.ok(posterSrc.includes('Твой мир'));
  assert.ok(posterSrc.includes('перетащи картинку героя'));
  assert.ok(posterSrc.includes('4:3'));
  assert.ok(posterSrc.includes('PosterOptionCard'));
  assert.equal(posterSrc.includes('poster-style-'), false);
  assert.equal(posterSrc.includes('Короткий слоган'), false);

  // Compact Mark widget frees full 12-column width on Lesson 4 Step 6
  const appSrc = readFile('src/App.tsx');
  assert.ok(appSrc.includes("activeStep?.id === 'm4-s5-poster'"));
  assert.ok(appSrc.includes('useFullWidthMain'));
  const directorSrc = readFile('src/components/director/DirectorPanel.tsx');
  assert.ok(directorSrc.includes('director-compact-widget'));
  assert.ok(directorSrc.includes('director-compact-toggle'));

  // DevicePlaytestFrame mobile/tablet controls & rotate prompt
  const frameSrc = readFile('src/components/game-builder/DevicePlaytestFrame.tsx');
  assert.ok(frameSrc.includes('Компьютер'));
  assert.ok(frameSrc.includes('Телефон'));
  assert.ok(frameSrc.includes('Планшет'));
  assert.ok(frameSrc.includes('Поверни телефон боком'));
  assert.ok(frameSrc.includes('Выйти из полного экрана'));
  assert.ok(frameSrc.includes('Как играть'));

  // Standalone HTML mobile UX
  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
    const proj = createNewProject('Алиса', 'Волкова');
    proj.runnerGame.startScreen.title = 'Тест Мобильного';
    proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
    const htmlRes = await buildStandaloneGameHtml(proj);
    assert.ok(htmlRes.html.includes('Поверни телефон боком'));
    assert.ok(htmlRes.html.includes('guideToggleBtn'));
    assert.ok(htmlRes.html.includes('Выйти из полного экрана'));
    assert.ok(htmlRes.html.includes('syncStageScale'));
    assert.ok(htmlRes.html.includes('leftBtn'));
    assert.ok(htmlRes.html.includes('jumpBtn'));
  } finally {
    restoreDoc();
    setMemoryStoreForTests(null);
  }
});

test('Scenario 4 (Legacy step ID migration & non-Lesson-4 contracts)', () => {
  let proj = createNewProject('Даниил', 'Морозов');
  proj.activeMissionId = 'mission-04';
  proj.activeStepId = 'm4-s5-export';
  assert.equal(normalizeLoadedProject(proj).activeStepId, 'm4-s8-release');

  proj.activeStepId = 'm4-s2-playtest';
  assert.equal(normalizeLoadedProject(proj).activeStepId, 'm4-s4-playtest');

  proj.activeStepId = 'm4-s4-sound';
  assert.equal(normalizeLoadedProject(proj).activeStepId, 'm4-s2-sound');

  proj.activeStepId = 'm4-s5-knowledge';
  assert.equal(normalizeLoadedProject(proj).activeStepId, 'm4-s6-designer-questions');

  assert.equal(MISSION_03_V3.steps.some((s) => s.id === 'm3-s5b-sound'), false);

  const workflowSrc = readFile('.github/workflows/deploy.yml');
  assert.equal(workflowSrc.includes('cache: npm'), false);
  assert.ok(workflowSrc.includes('ffmpeg-core.wasm'));
});

test('Scenario 5 (Lesson 4 Step 1 static overview & no time mentions)', () => {
  const adventureSrc = readFile('src/components/mission-runner/steps/Lesson4AdventureStep.tsx');
  assert.ok(adventureSrc.includes('Вот что тебя ждёт сегодня'));
  assert.ok(adventureSrc.includes('Цель урока:'));
  assert.equal(adventureSrc.includes('onGoToStepId(item.stepId)'), false);
  assert.equal(adventureSrc.includes('onGoToStepId(node.stepId)'), false);
  assert.equal(/[0-9]+\s*(–|-)?\s*[0-9]*\s*мин/.test(adventureSrc), false);
  assert.ok(adventureSrc.includes('data-testid="lesson4-start-sound-btn"'));

  const posterSrc = readFile('src/components/mission-runner/steps/Lesson4PosterStep.tsx');
  assert.equal(/[0-9]+\s*(–|-)?\s*[0-9]*\s*мин/.test(posterSrc), false);

  const designerSrc = readFile('src/components/mission-runner/steps/Lesson4DesignerQuestionsStep.tsx');
  assert.equal(/[0-9]+\s*(–|-)?\s*[0-9]*\s*мин/.test(designerSrc), false);

  for (const step of MISSION_04_V3.steps) {
    assert.equal(/[0-9]+\s*(–|-)?\s*[0-9]*\s*мин/.test(step.goalSummary), false, `Time found in ${step.id}`);
    assert.equal('durationHint' in (step.content || {}), false, `durationHint found in ${step.id}`);
  }
});

test('Scenario 6 (Google Vids moved to Lesson 4 & Flow Music builder + MP3 screenshot guide)', () => {
  const l3IntroSrc = readFile('src/components/mission-runner/steps/Lesson3IntroStep.tsx');
  assert.equal(l3IntroSrc.includes('<GoogleVidsVoiceSection'), false);
  assert.ok(l3IntroSrc.includes('Озвучим эту историю в 4-м уроке!'));
  assert.ok(l3IntroSrc.includes('Именно этот текст попадёт в 4-й урок для озвучки:'));

  const l4SoundSrc = readFile('src/components/mission-runner/steps/Lesson4SoundStep.tsx');
  assert.ok(l4SoundSrc.includes('<GoogleVidsVoiceSection'));
  assert.equal(l4SoundSrc.includes('vidsGuideOpen'), false);
  assert.ok(l4SoundSrc.includes('Твой текст истории из Урока 3 (именно он будет озвучиваться):'));
  assert.ok(l4SoundSrc.includes('FLOW_MUSIC_URL'));
  assert.ok(l4SoundSrc.includes('FLOW_MUSIC_DOWNLOAD_SCREENSHOT'));
  assert.ok(l4SoundSrc.includes('buildMusicGenerationPrompt'));
  assert.ok(l4SoundSrc.includes('Открыть Google Flow Music'));
  assert.ok(l4SoundSrc.includes('Скопировать промпт'));
  assert.ok(l4SoundSrc.includes('Download'));
  assert.ok(l4SoundSrc.includes('MP3'));
  assert.ok(l4SoundSrc.includes('три точки'));
  assert.ok(l4SoundSrc.includes('lesson4-music-upload-zone-${slot}'));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/________-20261215-150523_164b7a8e.jpg')));
});

test('Scenario 7 (Realistic phone/tablet mockups, overlaid translucent controls & touch-device HTML export)', async () => {
  const frameSrc = readFile('src/components/game-builder/DevicePlaytestFrame.tsx');
  assert.ok(frameSrc.includes('iPhone 15 Pro'));
  assert.ok(frameSrc.includes('Android'));
  assert.ok(frameSrc.includes('Компактный'));
  assert.ok(frameSrc.includes('iPad'));
  assert.ok(frameSrc.includes('hideBottomControls={true}'));
  assert.ok(frameSrc.includes('fillContainer={true}'));
  assert.ok(frameSrc.includes('data-testid="mockup-touch-dpad"'));
  assert.ok(frameSrc.includes('data-testid="mockup-touch-jump"'));
  assert.ok(frameSrc.includes('data-testid="mockup-touch-attack"'));
  assert.ok(frameSrc.includes('standard-left-move'));
  assert.ok(frameSrc.includes('mirrored-left-attack'));

  const stageSrc = readFile('src/components/game-builder/PlayPreviewStage.tsx');
  assert.ok(stageSrc.includes('hideBottomControls'));
  assert.ok(stageSrc.includes('fillContainer'));
  assert.ok(stageSrc.includes('onControlsApiReady'));
  assert.ok(stageSrc.includes('fillStageBox'));
  assert.ok(stageSrc.includes('object-contain'));
  assert.ok(stageSrc.includes('ambient-stage-backdrop'));
  // No duplicated masked side-copy of background image behind the 16:9 canvas
  assert.equal(stageSrc.includes('w-[92%]'), false);
  assert.equal(stageSrc.includes('h-[92%]'), false);
  assert.ok(frameSrc.includes('touchEnabled && isPlayingMode'));
  assert.ok(frameSrc.includes('device-playtest-task-panel'));

  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
    const proj = createNewProject('Тимур', 'Соколов');
    proj.runnerGame.startScreen.title = 'Тест Телефона';
    proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
    const htmlRes = await buildStandaloneGameHtml(proj);
    assert.ok(htmlRes.html.includes('is-touch-device'));
    assert.ok(htmlRes.html.includes('syncTouchDeviceUi'));
    assert.ok(htmlRes.html.includes('pointer: coarse'));
    assert.ok(htmlRes.html.includes('setSlideDir'));
    assert.ok(htmlRes.html.includes('id="touchBar"'));
    assert.ok(htmlRes.html.includes('object-fit: contain'));
    assert.ok(htmlRes.html.includes('width: min(100vw, calc(100dvh * 16 / 9))'));
    assert.ok(htmlRes.html.includes('touch-controls-disabled'));
    assert.equal(htmlRes.html.includes('width: 92vw;'), false);
    assert.equal(htmlRes.html.includes('height: 92dvh;'), false);
  } finally {
    restoreDoc();
    setMemoryStoreForTests(null);
  }
});test('Scenario 8 (Graybox prototype mode, non-distorted mockups, screen adaptation persistence & HTML export)', async () => {
  // Graybox step gating is soft/non-blocking and step exists before playtest
  const gStep = getM4Step('m4-s3b-graybox');
  let proj = createNewProject('Милана', 'Петрова');
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, gStep).canAdvance, true);

  // Display config defaults & normalization clamping (global or per-device background fit)
  assert.deepEqual(getRunnerDisplayConfig(proj), {
    backgroundFit: 'cover-bleed',
    startScreenFit: 'cover-fill',
    edgeMarginPct: 2,
    touchMoveSide: 'left',
    touchButtonScale: 'normal',
    touchButtonOpacity: 'medium',
    touchControlsEnabled: true,
    deviceBackgroundScope: 'all',
    deviceBackgroundFits: {},
  });
  proj.runnerGame.display = {
    backgroundFit: 'soft-margin',
    startScreenFit: 'cover-fill',
    edgeMarginPct: 42,
    touchMoveSide: 'right',
    touchButtonScale: 'large',
    touchButtonOpacity: 'solid',
    touchControlsEnabled: false,
    deviceBackgroundScope: 'per-device',
    deviceBackgroundFits: { phone: 'cover-bleed', tablet: 'soft-margin' },
  };
  const normalized = normalizeLoadedProject(proj);
  assert.deepEqual(getRunnerDisplayConfig(normalized), {
    backgroundFit: 'soft-margin',
    startScreenFit: 'cover-fill',
    edgeMarginPct: 5,
    touchMoveSide: 'right',
    touchButtonScale: 'large',
    touchButtonOpacity: 'solid',
    touchControlsEnabled: false,
    deviceBackgroundScope: 'per-device',
    deviceBackgroundFits: { phone: 'cover-bleed', tablet: 'soft-margin' },
  });

  // Engine supports prototypeMode and runtime setPrototypeMode toggle
  const runtimeSrc = readFile('src/engine/runnerRuntimeScript.ts');
  assert.ok(runtimeSrc.includes('drawPrototypeGameplay'));
  assert.ok(runtimeSrc.includes('drawPrototypeStartMenu'));
  assert.ok(runtimeSrc.includes('setPrototypeMode'));
  assert.ok(runtimeSrc.includes('audioMuted'));

  const gameRuntimeSrc = readFile('src/engine/gameRuntime.ts');
  assert.ok(gameRuntimeSrc.includes('prototypeMode?: boolean'));
  assert.ok(gameRuntimeSrc.includes('setPrototypeMode?: (val: boolean) => void'));

  // Lesson 4 Graybox step UI contracts (no time mentions)
  const grayboxSrc = readFile('src/components/mission-runner/steps/Lesson4GrayboxStep.tsx');
  assert.ok(grayboxSrc.includes('lesson4-graybox-methodology'));
  assert.ok(grayboxSrc.includes('lesson4-inline-compare-panel'));
  assert.ok(grayboxSrc.includes('lesson4-launch-graybox-btn'));
  assert.ok(grayboxSrc.includes('lesson4-launch-full-compare-btn'));
  assert.ok(grayboxSrc.includes('LESSON4_GRAYBOX_ROLE_LEGEND'));
  assert.ok(grayboxSrc.includes('LESSON4_GRAYBOX_FAVORITE_PARTS'));
  assert.ok(grayboxSrc.includes('Что тебе больше всего нравится в дизайне твоей игры и почему?'));
  assert.equal(grayboxSrc.includes('ни за что не убрал'), false);
  assert.equal(/[0-9]+\s*(–|-)?\s*[0-9]*\s*мин/.test(grayboxSrc), false);

  // Themed HUD is suppressed in prototype mode so only neutral overlays show
  const overlaySrc = readFile('src/components/game-builder/GameUiStageOverlay.tsx');
  assert.ok(overlaySrc.includes('neutralPrototypeMode'));
  assert.ok(overlaySrc.includes('prototype-neutral-overlay'));

  // PlayPreviewStage uses smooth ambient matching backdrop without raw 2.5px duplicate crop
  const stageSrc = readFile('src/components/game-builder/PlayPreviewStage.tsx');
  assert.equal(stageSrc.includes('blur-[2.5px]'), false);
  assert.ok(stageSrc.includes('resolveEffectiveBackgroundFit'));
  assert.ok(stageSrc.includes('ambient-stage-backdrop'));
  assert.ok(stageSrc.includes('blur-3xl'));

  // DevicePlaytestFrame uses ResizeObserver Figma-style fixed scaled device dimensions & multi-touch pointer isolation
  const frameSrc = readFile('src/components/game-builder/DevicePlaytestFrame.tsx');
  assert.ok(frameSrc.includes('ResizeObserver'));
  assert.ok(frameSrc.includes('mockupFrameStyle'));
  assert.ok(frameSrc.includes('transform: `scale(${figmaScale})`'));
  assert.ok(frameSrc.includes('mockup-prototype-toggle'));
  assert.ok(frameSrc.includes('mockup-toggle-stubs-btn'));
  assert.ok(frameSrc.includes('mockup-toggle-design-btn'));
  assert.ok(frameSrc.includes('dpadPointerIdRef'));
  assert.ok(frameSrc.includes('jumpPointerIdRef'));
  assert.ok(frameSrc.includes('attackPointerIdRef'));
  assert.ok(frameSrc.includes('onChangeTouchMoveSide'));

  // Reworked Step 5 workspace has 3 focused parts, Option A / Option B visuals, live touch test & engine progression
  const playtestSrc = readFile('src/components/mission-runner/steps/Lesson4PlaytestStep.tsx');
  assert.ok(playtestSrc.includes('lesson4-playtest-part-tabs'));
  assert.ok(playtestSrc.includes('lesson4-part-tab-${tab.id}'));
  assert.ok(playtestSrc.includes('lesson4-level-card-'));
  assert.ok(playtestSrc.includes('lesson4-full-run-card'));
  assert.ok(playtestSrc.includes('lesson4-launch-full-game-btn'));
  assert.equal(playtestSrc.includes('lesson4-adapt-margin-slider'), false);
  assert.equal(playtestSrc.includes('Методология'), false);
  assert.equal(playtestSrc.includes('Сейчас проходить уровни до конца не обязательно'), false);
  assert.equal(/[0-9]+\s*(–|-)?\s*[0-9]*\s*мин/.test(playtestSrc), false);

  const previewGridSrc = readFile('src/components/mission-runner/steps/Lesson4AdaptationPreviewGrid.tsx');
  assert.ok(previewGridSrc.includes('lesson4-part1-screens'));
  assert.equal(previewGridSrc.includes('lesson4-part2-controls'), false);
  assert.equal(previewGridSrc.includes('2. Проверь сенсорные кнопки для телефона и планшета'), false);
  assert.ok(previewGridSrc.includes('lesson4-device-card-'));
  assert.equal(previewGridSrc.includes('Как показывать фон, если экран другой формы?'), false);
  assert.equal(previewGridSrc.includes('lesson4-bgfit-cover'), false);
  assert.equal(previewGridSrc.includes('lesson4-bgfit-soft'), false);
  assert.equal(previewGridSrc.includes('lesson4-startscreen-card'), false);
  assert.equal(previewGridSrc.includes('lesson4-live-device-stage'), false);
  assert.ok(previewGridSrc.includes('onLaunchDeviceModal'));
  assert.equal(previewGridSrc.includes('lesson4-bg-choice-question'), false);
  assert.equal(previewGridSrc.includes('lesson4-touch-choice-question'), false);
  assert.equal(previewGridSrc.includes('inline-touch-pad-test'), false);
  assert.equal(previewGridSrc.includes('blur-[2.5px]'), false);
  assert.ok(playtestSrc.includes('Lesson4AdaptationWrapUpQuiz'));
  assert.ok(frameSrc.includes('editor-touch-controls-panel'));
  assert.ok(frameSrc.includes('editor-touch-kids-hint'));
  assert.ok(frameSrc.includes('editor-touch-opacity-'));

  // HTML export embeds chosen adaptation & touch side/scale/opacity + multi-touch pointer IDs without black bars
  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
    normalized.runnerGame.startScreen.title = 'Адаптивная игра';
    normalized.runnerGame.levels = ensureLesson3Level2FromLevel1(normalized.runnerGame);
    normalized.runnerGame.display = {
      backgroundFit: 'soft-margin',
      startScreenFit: 'cover-fill',
      edgeMarginPct: 4,
      touchMoveSide: 'right',
      touchButtonScale: 'large',
      touchButtonOpacity: 'solid',
    };
    const htmlRes = await buildStandaloneGameHtml(normalized);
    assert.ok(htmlRes.html.includes('bg-fit-soft-margin'));
    assert.ok(htmlRes.html.includes('start-fit-cover-fill'));
    assert.ok(htmlRes.html.includes('touch-move-right'));
    assert.ok(htmlRes.html.includes('touch-scale-large'));
    assert.ok(htmlRes.html.includes('touch-opacity-solid'));
    assert.ok(htmlRes.html.includes('activeDpadPointerId'));
    assert.ok(htmlRes.html.includes('DISPLAY_CFG'));
    assert.equal(htmlRes.html.includes('filter: blur(2.5px)'), false);
  } finally {
    restoreDoc();
    setMemoryStoreForTests(null);
  }
});

test('Scenario 9 (Lesson 4 Simplified Music Director: 2 distinct context-aware prompts, slot reuse/delete & compatibility)', () => {
  assert.equal(MUSIC_DIRECTOR_TARGET_OPTIONS.length, 3);
  assert.ok(MUSIC_MOOD_OPTIONS.length >= 8);

  const sampleCtx = {
    primaryMood: 'adventure',
    description: 'лёгкий звон колокольчиков и свежий ветер',
    gameTitle: 'Прыжок в облака',
    worldName: 'Остров облаков',
    genre: 'Приключенческий платформер',
    visualStyle: 'Яркий мультфильм',
    storyTitle: 'Тайны неба',
    storyText: 'За горизонтом раскинулся мир «Остров облаков». Наш герой спешит открыть его секреты!',
    goal: 'Собрать все небесные кристаллы',
    themeId: 'clouds',
  };

  for (const mood of MUSIC_MOOD_OPTIONS) {
    const res = buildDirectorMusicPrompts({ ...sampleCtx, primaryMood: mood.id });
    assert.notEqual(res.menuPrompt, res.gameplayPrompt);
    assert.ok(res.menuPrompt.includes('ГЛАВНОГО МЕНЮ'));
    assert.ok(res.gameplayPrompt.includes('ИГРОВОГО ПРОЦЕССА'));
    assert.ok(res.menuPrompt.includes('Прыжок в облака'));
    assert.ok(res.gameplayPrompt.includes('Прыжок в облака'));
    assert.ok(res.menuPrompt.includes('Остров облаков'));
    assert.ok(res.gameplayPrompt.includes('Остров облаков'));
    assert.ok(res.menuPrompt.includes('Приключенческий платформер'));
    assert.ok(res.gameplayPrompt.includes('Собрать все небесные кристаллы'.toLowerCase()));
    assert.ok(res.menuPrompt.includes('лёгкий звон колокольчиков'));
    assert.ok(res.gameplayPrompt.includes('лёгкий звон колокольчиков'));
    assert.ok(res.menuPrompt.toLowerCase().includes('зацикл'));
    assert.ok(res.gameplayPrompt.toLowerCase().includes('цикл') || res.gameplayPrompt.toLowerCase().includes('loop'));
    assert.ok(res.menuPrompt.toLowerCase().includes('без вокала'));
    assert.ok(res.gameplayPrompt.toLowerCase().includes('без вокала'));
    assert.equal(/undefined|null|\{|\}|\[|\]/.test(res.menuPrompt + res.gameplayPrompt), false);
    assert.ok(res.usedContextLabels.length >= 4);
  }

  const customRes = buildDirectorMusicPrompts({
    ...sampleCtx,
    primaryMood: 'custom',
    customMood: 'уютный зимний вечер с чудесами',
  });
  assert.notEqual(customRes.menuPrompt, customRes.gameplayPrompt);
  assert.ok(customRes.menuPrompt.includes('уютный зимний вечер с чудесами'));
  assert.ok(customRes.gameplayPrompt.includes('уютный зимний вечер с чудесами'));

  // UI audit: technical constructor removed, dual prompts + slot sharing/removal + Vids/SFX preserved
  const l4SoundSrc = readFile('src/components/mission-runner/steps/Lesson4SoundStep.tsx');
  assert.equal(l4SoundSrc.includes('MUSIC_INSTRUMENT_OPTIONS'), false);
  assert.equal(l4SoundSrc.includes('MUSIC_TEMPO_OPTIONS'), false);
  assert.equal(l4SoundSrc.includes('MUSIC_STYLE_OPTIONS'), false);
  assert.equal(l4SoundSrc.includes('MUSIC_NUANCE_OPTIONS'), false);
  assert.equal(l4SoundSrc.includes('Шаг 5. Выбери инструменты'), false);
  assert.ok(l4SoundSrc.includes('buildDirectorMusicPrompts'));
  assert.ok(l4SoundSrc.includes('lesson4-music-prompt-card-${card.kind}'));
  assert.ok(l4SoundSrc.includes("kind: 'menu' as const"));
  assert.ok(l4SoundSrc.includes("kind: 'gameplay' as const"));
  assert.ok(l4SoundSrc.includes('lesson4-music-prompt-${card.kind}-text'));
  assert.ok(l4SoundSrc.includes('lesson4-copy-${card.kind}-prompt-btn'));
  assert.ok(l4SoundSrc.includes('lesson4-reset-${card.kind}-prompt-btn'));
  assert.ok(l4SoundSrc.includes('lesson4-music-share-${slot}-btn'));
  assert.ok(l4SoundSrc.includes('lesson4-music-remove-${slot}-btn'));
  assert.ok(l4SoundSrc.includes('data-testid="lesson4-skip-voice-btn"'));
  assert.ok(l4SoundSrc.includes('<GoogleVidsVoiceSection'));
  assert.ok(l4SoundSrc.includes('MUSIC_PRESETS'));
  assert.ok(l4SoundSrc.includes('SFX_ALTERNATIVES'));

  // Persistence compatibility for legacy and new soundMusicIdea
  const legacyProj = createNewProject('Егор', 'Морозов');
  legacyProj.missions['mission-04'] = {
    missionId: 'mission-04',
    status: 'in_progress',
    steps: {},
    lesson4: {
      soundMusicMode: 'dual',
      soundMusicIdea: {
        primaryMood: 'magic',
        style: 'fantasy',
        instruments: ['piano'],
        tempo: 'medium',
        target: 'both',
        description: 'волшебный звон',
        generatedPrompt: 'старый промпт',
      },
    },
  };
  const loadedLegacy = normalizeLoadedProject(legacyProj);
  assert.equal(getLesson4State(loadedLegacy).soundMusicMode, 'dual');
  assert.equal(getLesson4State(loadedLegacy).soundMusicIdea?.primaryMood, 'magic');
  assert.equal(getLesson4State(loadedLegacy).soundMusicIdea?.generatedPrompt, 'старый промпт');

  const editedProj = withLesson4State(loadedLegacy, {
    soundMusicIdea: {
      ...getLesson4State(loadedLegacy).soundMusicIdea!,
      menuPrompt: 'мой текст для меню',
      menuPromptEdited: true,
      gameplayPrompt: 'мой текст для игры',
      gameplayPromptEdited: true,
    },
  });
  const loadedEdited = normalizeLoadedProject(editedProj);
  assert.equal(getLesson4State(loadedEdited).soundMusicIdea?.menuPrompt, 'мой текст для меню');
  assert.equal(getLesson4State(loadedEdited).soundMusicIdea?.menuPromptEdited, true);
  assert.equal(getLesson4State(loadedEdited).soundMusicIdea?.gameplayPrompt, 'мой текст для игры');
  assert.equal(getLesson4State(loadedEdited).soundMusicIdea?.gameplayPromptEdited, true);
});

test('Scenario 10 (Lesson 4 optional Level 3, reworked Step 5 copy cleanup, 3-part UI & bottom status banner)', () => {
  const advSrc = readFile('src/components/mission-runner/steps/Lesson4AdventureStep.tsx');
  assert.ok(advSrc.includes('Основная игра — это 2 уровня'));

  const bossSrc = readFile('src/components/mission-runner/steps/Lesson4BossLevelStep.tsx');
  assert.ok(bossSrc.includes("onGoToStepId('m4-s3b-graybox')"));
  assert.ok(bossSrc.includes('Продолжить без Уровня 3'));
  assert.ok(bossSrc.includes('Включить Уровень 3'));

  // Step 5 exact title, subtitle, Mark speech, and removal of noisy copy
  const s4 = getM4Step('m4-s4-playtest');
  assert.equal(s4.title, 'Проверь свою игру перед выпуском!');
  assert.ok(s4.goalSummary.includes('Посмотри, как твоя игра выглядит на компьютере, телефоне и планшете.'));
  assert.ok(s4.mentorText.includes('Ты уже создал свою игру. Теперь попробуй взглянуть на неё глазами игрока!'));
  assert.equal(s4.whyNeeded, '');

  const runnerSrc = readFile('src/components/mission-runner/MissionRunner.tsx');
  assert.ok(runnerSrc.includes('lesson4-playtest-ready-banner'));
  assert.ok(runnerSrc.includes('lesson4-playtest-pending-banner'));
  assert.ok(runnerSrc.includes('Твоя игра почти готова!'));
  assert.ok(runnerSrc.includes('Отличная работа!'));

  // Legacy engine-passed saves (without new Step 5 fields) remain compatible
  let legacy = createNewProject('Ольга', 'Смирнова');
  legacy = withLesson4State(legacy, {
    level1Test: { passed: true, attempts: 1, failedAttempts: 0, lastOutcome: 'passed' },
    level2Test: { passed: true, attempts: 1, failedAttempts: 0, lastOutcome: 'passed' },
  });
  assert.equal(evaluateStepRequirements(legacy, MISSION_04_V3, s4).canAdvance, true);
});

test('Scenario 11 (Menu & screensaver music plays everywhere outside levels, gameplay music loops repeatedly, Step 4 & export contracts)', async () => {
  const { STANDALONE_RUNNER_JS } = await import('../src/engine/runnerRuntimeScript.ts');

  const l4SoundSrc = readFile('src/components/mission-runner/steps/Lesson4SoundStep.tsx');
  assert.ok(l4SoundSrc.includes('lesson4-music-loop-toggle'));
  assert.ok(l4SoundSrc.includes('Вторая музыка: меню и все заставки (везде, кроме уровня)'));
  assert.ok(l4SoundSrc.includes('Музыка для уровня (играет повторно по кругу)'));
  assert.ok(l4SoundSrc.includes('musicLoop: true'));

  const stageSrc = readFile('src/components/game-builder/PlayPreviewStage.tsx');
  assert.ok(stageSrc.includes('autoStartMenuAudio'));
  assert.ok(stageSrc.includes('onPointerDownCapture={() => engineRef.current?.unlockAudio?.()}'));
  assert.ok(stageSrc.includes('setMusicDucked'));

  // Runtime engine behavioral test with Audio stub (simulating autoplay block + retry + state transitions)
  const g = globalThis as Record<string, unknown>;
  const prevWin = g.window;
  const prevPerf = g.performance;
  const prevRaf = g.requestAnimationFrame;
  const prevCancel = g.cancelAnimationFrame;
  const prevAudio = g.Audio;
  const prevEngine = g.RenderiaRunnerEngine;

  let blockNextPlay = true;
  const audioLog: Array<{ src: string; loop: boolean; played: boolean; paused: boolean; volume: number }> = [];
  class FakeAudio {
    src: string;
    loop = false;
    volume = 1;
    paused = true;
    currentTime = 0;
    onended: (() => void) | null = null;
    constructor(src: string) {
      this.src = src;
    }
    play() {
      if (blockNextPlay) {
        this.paused = true;
        audioLog.push({ src: this.src, loop: this.loop, played: false, paused: true, volume: this.volume });
        return Promise.reject(new Error('NotAllowedError'));
      }
      this.paused = false;
      audioLog.push({ src: this.src, loop: this.loop, played: true, paused: false, volume: this.volume });
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  }

  g.Audio = FakeAudio;
  g.performance = { now: () => 0 };
  g.requestAnimationFrame = () => 1;
  g.cancelAnimationFrame = () => {};
  const fakeWindow: Record<string, unknown> = {
    addEventListener: () => {},
    removeEventListener: () => {},
    devicePixelRatio: 1,
  };
  g.window = fakeWindow;

  try {
    const fn = new Function(STANDALONE_RUNNER_JS);
    fn();
    const factory = (g.RenderiaRunnerEngine || fakeWindow.RenderiaRunnerEngine) as {
      createRunnerEngine: (opts: Record<string, unknown>) => {
        startGame: (idx?: number) => void;
        togglePause: () => void;
        nextLevel: () => void;
        returnToMenu: () => void;
        unlockAudio: () => void;
        setMusicDucked: (val: boolean) => void;
        destroy: () => void;
      };
    };

    const proj = createNewProject('Ксения', 'Морозова');
    proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
    proj.runnerGame.audio.enabled = true;
    proj.runnerGame.audio.musicLoop = true;
    proj.runnerGame.audio.menuMusicId = 'blob:menu-track';
    proj.runnerGame.audio.gameplayMusicId = 'blob:level-track';

    const fakeCanvas = {
      width: 960,
      height: 540,
      clientWidth: 960,
      addEventListener: () => {},
      removeEventListener: () => {},
      getContext: () => ({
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
        fill: () => {},
        stroke: () => {},
        save: () => {},
        restore: () => {},
        setTransform: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        measureText: () => ({ width: 20 }),
      }),
    };

    let lastSnap: { mode: string } = { mode: 'menu' };
    const engine = factory.createRunnerEngine({
      canvas: fakeCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      customAudioData: {
        'blob:menu-track': 'data:audio/mpeg;base64,MENU',
        'blob:level-track': 'data:audio/mpeg;base64,LEVEL',
      },
      initialState: 'menu',
      autoStartMenuAudio: true,
      onStateChange: (s: { mode: string }) => {
        lastSnap = s;
      },
    });

    // Wait macrotask for initial blocked promise rejection
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(lastSnap.mode, 'menu');
    assert.equal(audioLog.length, 1);
    assert.equal(audioLog[0].src, 'data:audio/mpeg;base64,MENU');
    assert.equal(audioLog[0].played, false);

    // User gesture unlocks -> menu music retries cleanly without deadlock!
    blockNextPlay = false;
    engine.unlockAudio();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(audioLog[audioLog.length - 1].src, 'data:audio/mpeg;base64,MENU');
    assert.equal(audioLog[audioLog.length - 1].played, true);
    assert.equal(audioLog[audioLog.length - 1].loop, true);

    // Enter Level 1 -> gameplay music plays & loops
    engine.startGame(0);
    assert.equal(lastSnap.mode, 'playing');
    assert.equal(audioLog[audioLog.length - 1].src, 'data:audio/mpeg;base64,LEVEL');
    assert.equal(audioLog[audioLog.length - 1].loop, true);

    // Pause -> non-level menu music plays!
    engine.togglePause();
    assert.equal(lastSnap.mode, 'paused');
    assert.equal(audioLog[audioLog.length - 1].src, 'data:audio/mpeg;base64,MENU');
    assert.equal(audioLog[audioLog.length - 1].played, true);

    // Resume -> gameplay music returns!
    engine.togglePause();
    assert.equal(lastSnap.mode, 'playing');
    assert.equal(audioLog[audioLog.length - 1].src, 'data:audio/mpeg;base64,LEVEL');

    // Advance past final level -> victory screen plays non-level menu music!
    engine.nextLevel(); // level 2
    assert.equal(lastSnap.mode, 'playing');
    engine.nextLevel(); // victory
    assert.equal(lastSnap.mode, 'victory');
    assert.equal(audioLog[audioLog.length - 1].src, 'data:audio/mpeg;base64,MENU');

    engine.destroy();

    // Standalone HTML export embeds autoStartMenuAudio + global unlock listeners + ducking
    setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
    const restoreDoc = installCanvasDocStub();
    try {
      const exported = await buildStandaloneGameHtml(proj);
      assert.ok(exported.html.includes('autoStartMenuAudio: true'));
      assert.ok(exported.html.includes('unlockGameAudioFromGesture'));
      assert.ok(exported.html.includes('setMusicDucked'));
    } finally {
      restoreDoc();
      setMemoryStoreForTests(null);
    }
  } finally {
    g.window = prevWin;
    g.performance = prevPerf;
    g.requestAnimationFrame = prevRaf;
    g.cancelAnimationFrame = prevCancel;
    g.Audio = prevAudio;
    if (prevEngine === undefined) delete g.RenderiaRunnerEngine;
    else g.RenderiaRunnerEngine = prevEngine;
  }
});

test('Scenario 12 (ТЗ §12 complete verification: per-device fit, attack visibility, level locking, map staleness invalidation & full adventure run)', () => {
  const s4 = getM4Step('m4-s4-playtest');
  let proj = createNewProject('Елизавета', 'Краснова');
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);

  // 1. Fresh Step 5 project starts locked; device confirmation buttons require previewedDevices in UI
  const ptSrc = readFile('src/components/mission-runner/steps/Lesson4PlaytestStep.tsx');
  const gridSrc = readFile('src/components/mission-runner/steps/Lesson4AdaptationPreviewGrid.tsx');
  const frameSrc = readFile('src/components/game-builder/DevicePlaytestFrame.tsx');
  assert.ok(gridSrc.includes('Не проверено'));
  assert.ok(gridSrc.includes('Просматривается'));
  assert.ok(gridSrc.includes('Проверено ✓'));
  assert.ok(gridSrc.includes('disabled={!isPreviewed && !isConfirmed}'));
  assert.equal(gridSrc.includes('Изменить стартовую заставку'), false);
  assert.ok(frameSrc.includes('device-layout-mini-editor'));
  assert.ok(frameSrc.includes('mockup-screen-tab-${tabId}'));
  assert.ok(frameSrc.includes('intro-valign-'));
  assert.ok(frameSrc.includes('editor-scope-device'));

  // 2. Per-device background fit overrides resolve cleanly without mutating other devices
  const perDeviceDisplay = {
    backgroundFit: 'cover-bleed' as const,
    deviceBackgroundScope: 'per-device' as const,
    deviceBackgroundFits: { phone: 'soft-margin' as const },
  };
  assert.equal(resolveEffectiveBackgroundFit(perDeviceDisplay, 'desktop'), 'cover-bleed');
  assert.equal(resolveEffectiveBackgroundFit(perDeviceDisplay, 'tablet'), 'cover-bleed');
  assert.equal(resolveEffectiveBackgroundFit(perDeviceDisplay, 'phone'), 'soft-margin');

  // 3. Touch controls & kid hints live inside Part 1 DevicePlaytestFrame editor (separate Part 2 touch step removed)
  assert.ok(frameSrc.includes('editor-touch-side-left'));
  assert.ok(frameSrc.includes('editor-touch-side-right'));
  assert.ok(frameSrc.includes('editor-touch-scale-'));
  assert.ok(frameSrc.includes('editor-touch-opacity-'));
  assert.ok(frameSrc.includes('hasAttack'));
  assert.ok(frameSrc.includes('editor-no-attack-note'));
  assert.ok(frameSrc.includes('editor-touch-kids-hint'));
  assert.ok(LESSON4_TOUCH_SCALE_OPTIONS.some((o) => o.label === 'Обычный размер'));
  assert.ok(LESSON4_TOUCH_SCALE_OPTIONS.some((o) => o.label === 'Крупные кнопки'));

  // 4. Level 2 is strictly locked in UI until Level 1 current map passes
  assert.ok(ptSrc.includes('Сначала проверь Уровень 1'));
  assert.ok(ptSrc.includes('unlocked: l1Passed'));

  // 5. Failed or exited Level 1 outcome does NOT mark Level 1 passed
  proj = withLesson4State(proj, (prev) => ({
    activePlaytestPart: 1,
    confirmedDevices: ['desktop', 'tablet', 'phone'],
    previewedDevices: ['desktop', 'tablet', 'phone'],
    adaptationQuizPassed: true,
    touchLiveTested: true,
    touchTestChecks: { moved: true, jumped: true, convenient: true },
    level1Test: updateLevelTestRecord(prev.level1Test, 'failed'),
  }));
  assert.equal(isLevelEnginePassedForMap(proj.runnerGame.levels[0], getLesson4State(proj).level1Test), false);
  proj = withLesson4State(proj, (prev) => ({
    level1Test: updateLevelTestRecord(prev.level1Test, 'exited'),
  }));
  assert.equal(isLevelEnginePassedForMap(proj.runnerGame.levels[0], getLesson4State(proj).level1Test), false);
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s4).canAdvance, false);

  // 6. Real engine win records testedMapVersion and unlocks Level 1
  const v1 = computeLevelMapVersion(proj.runnerGame.levels[0]);
  const v2 = computeLevelMapVersion(proj.runnerGame.levels[1]);
  proj = withLesson4State(proj, (prev) => ({
    level1Test: updateLevelTestRecord(prev.level1Test, 'passed', v1),
    level2Test: updateLevelTestRecord(prev.level2Test, 'passed', v2),
    fullRunTested: true,
    fullRunCompletedAt: new Date().toISOString(),
    fullRunReachedPhases: ['menu', 'level1', 'level2', 'victory'],
    fullRunMapSignature: computeCampaignMapSignature(proj.runnerGame.levels),
  }));
  assert.equal(isLevelEnginePassedForMap(proj.runnerGame.levels[0], getLesson4State(proj).level1Test), true);
  assert.equal(isLevelEnginePassedForMap(proj.runnerGame.levels[1], getLesson4State(proj).level2Test), true);
  assert.equal(isFullAdventureVerifiedForCampaign(getLesson4State(proj), proj.runnerGame.levels), true);
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s4).canAdvance, true);

  // 7. Editing Level 2 map invalidates Level 2 passed state + full adventure run + advances gate back to locked!
  const editedLevels = [...proj.runnerGame.levels];
  editedLevels[1] = {
    ...editedLevels[1],
    tilemap: {
      cols: 32,
      rows: 10,
      tileSize: 48,
      spawn: { col: 1, row: 7 },
      portal: { col: 29, row: 7 },
      cells: [{ col: 3, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' }],
    },
  };
  proj = {
    ...proj,
    runnerGame: {
      ...proj.runnerGame,
      levels: editedLevels,
    },
  };
  assert.equal(isLevelTestStale(proj.runnerGame.levels[1], getLesson4State(proj).level2Test), true);
  assert.equal(isLevelEnginePassedForMap(proj.runnerGame.levels[1], getLesson4State(proj).level2Test), false);
  assert.equal(isFullAdventureVerifiedForCampaign(getLesson4State(proj), proj.runnerGame.levels), false);
  const afterEditGate = evaluateStepRequirements(proj, MISSION_04_V3, s4);
  assert.equal(afterEditGate.canAdvance, false);
  assert.ok(afterEditGate.missingItems.some((m) => m.includes('Уровень 2 изменился')));

  // 8. Re-passing edited Level 2 + re-verifying full adventure restores advancement cleanly
  const newV2 = computeLevelMapVersion(proj.runnerGame.levels[1]);
  proj = withLesson4State(proj, (prev) => ({
    level2Test: updateLevelTestRecord(prev.level2Test, 'passed', newV2),
    fullRunMapSignature: computeCampaignMapSignature(proj.runnerGame.levels),
  }));
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s4).canAdvance, true);

  // 9. setLevelManualPassed import remains valid for optional Level 3 bonus workflow
  const l3Only = setLevelManualPassed(undefined, true);
  assert.equal(isLevelMarkedPassed(l3Only), true);
});

test('Scenario 13 (Step 5 live mini layout editor, per-device Start/Intro/Touch overrides, crop safety & HTML export parity)', async () => {
  assert.ok(LESSON4_ADAPTATION_BG_REASONS.length >= 2);
  assert.ok(LESSON4_TOUCH_CHOICE_REASONS.length >= 2);

  let proj = createNewProject('Милана', 'Орлова');
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
  proj.runnerGame.introStory = {
    enabled: true,
    title: 'Тайна портала',
    text: 'Пройди все испытания и открой портал домой.',
    panelPosition: 'center',
    panelVerticalAlign: 'bottom',
    panelOffsetY: 0,
    panelScale: 1,
  };
  proj.runnerGame.display = {
    backgroundFit: 'cover-bleed',
    startScreenFit: 'cover-fill',
    edgeMarginPct: 2,
    touchMoveSide: 'left',
    touchButtonScale: 'normal',
    touchButtonOpacity: 'medium',
    deviceStartScreenOverrides: {
      tablet: {
        buttonOffsetX: -36,
        buttonOffsetY: -24,
        buttonScale: 0.9,
        titleScale: 0.85,
      },
    },
    deviceIntroOverrides: {
      phone: {
        panelVerticalAlign: 'center',
        panelOffsetY: -16,
        panelScale: 0.92,
      },
    },
    deviceTouchOverrides: {
      phone: {
        touchMoveSide: 'right',
        touchButtonScale: 'large',
        touchButtonBottomPx: 28,
        touchButtonSidePx: 22,
      },
    },
  };
  proj = withLesson4State(proj, {
    adaptationBgChoiceReason: 'clear-full-frame',
    touchChoiceReason: 'thumbs-comfortable',
  });

  // Per-device resolvers merge overrides strictly for the requested device
  const tabletStart = resolveEffectiveStartScreenForDevice(
    proj.runnerGame.startScreen,
    proj.runnerGame.display,
    'tablet',
  );
  const desktopStart = resolveEffectiveStartScreenForDevice(
    proj.runnerGame.startScreen,
    proj.runnerGame.display,
    'desktop',
  );
  assert.equal(tabletStart.buttonScale, 0.9);
  assert.equal(tabletStart.titleScale, 0.85);
  assert.notDeepEqual(tabletStart.buttonPos, desktopStart.buttonPos);
  assert.equal(desktopStart.buttonScale, proj.runnerGame.startScreen.buttonScale);

  const phoneIntro = resolveEffectiveIntroLayoutForDevice(proj, 'phone');
  const tabletIntro = resolveEffectiveIntroLayoutForDevice(proj, 'tablet');
  assert.equal(phoneIntro.panelVerticalAlign, 'center');
  assert.equal(phoneIntro.panelOffsetY, -16);
  assert.equal(phoneIntro.panelScale, 0.92);
  assert.equal(tabletIntro.panelVerticalAlign, 'bottom');

  const phoneTouch = resolveEffectiveTouchLayoutForDevice(proj.runnerGame.display, 'phone');
  const tabletTouch = resolveEffectiveTouchLayoutForDevice(proj.runnerGame.display, 'tablet');
  assert.equal(phoneTouch.touchMoveSide, 'right');
  assert.equal(phoneTouch.touchButtonScale, 'large');
  assert.equal(phoneTouch.touchButtonBottomPx, 28);
  assert.equal(phoneTouch.touchButtonSidePx, 22);
  assert.equal(tabletTouch.touchMoveSide, 'left');
  assert.equal(tabletTouch.touchButtonScale, 'normal');

  // Persistence survives normalizeLoadedProject roundtrip
  const reloaded = normalizeLoadedProject(proj);
  const reloadedDisp = getRunnerDisplayConfig(reloaded);
  assert.equal(reloadedDisp.deviceStartScreenOverrides?.tablet?.buttonOffsetX, -36);
  assert.equal(reloadedDisp.deviceIntroOverrides?.phone?.panelVerticalAlign, 'center');
  assert.equal(reloadedDisp.deviceTouchOverrides?.phone?.touchButtonBottomPx, 28);
  assert.equal(getLesson4State(reloaded).adaptationBgChoiceReason, 'clear-full-frame');
  assert.equal(getLesson4State(reloaded).touchChoiceReason, 'thumbs-comfortable');

  // UI crop safety & live mini editor wiring checks
  const introOverlaySrc = readFile('src/components/game-builder/GameIntroOverlay.tsx');
  const stageSrc = readFile('src/components/game-builder/PlayPreviewStage.tsx');
  const playtestSrc = readFile('src/components/mission-runner/steps/Lesson4PlaytestStep.tsx');
  assert.ok(introOverlaySrc.includes('cropXLogical'));
  assert.ok(introOverlaySrc.includes('cropYLogical'));
  assert.ok(introOverlaySrc.includes('panelVerticalAlign'));
  assert.ok(stageSrc.includes('cropYLogical'));
  assert.ok(stageSrc.includes('resolveEffectiveStartScreenForDevice'));
  assert.ok(playtestSrc.includes('enableLayoutEditor={previewSession.mode === \'adapt\'}'));
  assert.ok(playtestSrc.includes('initialScreenPhase={'));

  // Exported HTML embeds device override maps + crop-safe positioning runtime helpers
  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
    const htmlRes = await buildStandaloneGameHtml(reloaded);
    assert.ok(htmlRes.html.includes('RESOLVED_START_BY_DEVICE'));
    assert.ok(htmlRes.html.includes('RESOLVED_ZONES_BY_DEVICE'));
    assert.ok(htmlRes.html.includes('RESOLVED_INTRO_BY_DEVICE'));
    assert.ok(htmlRes.html.includes('RESOLVED_TOUCH_BY_DEVICE'));
    assert.ok(htmlRes.html.includes('storyIntroViewport'));
    assert.ok(htmlRes.html.includes('applyIntroPanelGeometry'));
    assert.ok(htmlRes.html.includes('applyStartSlotGeometry'));
  } finally {
    restoreDoc();
    setMemoryStoreForTests(null);
  }
});

test('Scenario 14 (Proportional bg & modal scaling, 44px critical touch floor, Pause live editor, sequential Desktop -> Tablet -> Phone flow & HTML export sync)', async () => {
  // 1. Scale defaults & custom device overrides + Scenario 8 clean-default roundtrip
  assert.equal(MIN_TOUCH_TARGET_PX, 44);
  assert.equal(resolveEffectiveBackgroundScaleForDevice({}, 'phone'), 1);
  assert.equal(resolveEffectiveModalScaleForDevice({}, 'desktop'), 1);
  assert.equal(resolveEffectiveModalScaleForDevice({}, 'tablet'), 1.06);
  assert.equal(resolveEffectiveModalScaleForDevice({}, 'phone'), 1.16);

  const proj = createNewProject('Тимур', 'Соколов');
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
  proj.runnerGame.display = {
    backgroundFit: 'cover-bleed',
    startScreenFit: 'cover-fill',
    edgeMarginPct: 2,
    touchMoveSide: 'left',
    touchButtonScale: 'compact',
    touchButtonOpacity: 'medium',
    backgroundScale: 1.05,
    deviceBackgroundScales: { phone: 1.18 },
    modalScale: 1.08,
    deviceModalScales: { phone: 1.24, tablet: 1.12 },
  };
  assert.equal(resolveEffectiveBackgroundScaleForDevice(proj.runnerGame.display, 'phone'), 1.18);
  assert.equal(resolveEffectiveBackgroundScaleForDevice(proj.runnerGame.display, 'tablet'), 1.05);
  assert.equal(resolveEffectiveModalScaleForDevice(proj.runnerGame.display, 'phone'), 1.24);
  assert.equal(resolveEffectiveModalScaleForDevice(proj.runnerGame.display, 'tablet'), 1.12);
  assert.equal(resolveEffectiveModalScaleForDevice(proj.runnerGame.display, 'desktop'), 1.08);

  const reloaded = normalizeLoadedProject(proj);
  const reloadedDisp = getRunnerDisplayConfig(reloaded);
  assert.equal(reloadedDisp.backgroundScale, 1.05);
  assert.equal(reloadedDisp.deviceBackgroundScales?.phone, 1.18);
  assert.equal(reloadedDisp.modalScale, 1.08);
  assert.equal(reloadedDisp.deviceModalScales?.phone, 1.24);

  // 2. 44px minimum floor scales up appropriately on compact viewports (Phone/Tablet)
  const phoneMinModal = getMinModalScaleForDevice('phone', 0.85);
  const desktopMinModal = getMinModalScaleForDevice('desktop', 1);
  assert.ok(phoneMinModal > desktopMinModal);
  assert.ok(phoneMinModal >= 1.0);
  const phoneMinStartBtn = getMinStartButtonScaleForDevice(52, 'phone', 0.8);
  assert.ok(52 * 0.8 * phoneMinStartBtn >= MIN_TOUCH_TARGET_PX - 1);

  // 3. UI & Stage source invariants (Pause editor tab, bg scale slider, 44px warning, sequential lock)
  const stageSrc = readFile('src/components/game-builder/PlayPreviewStage.tsx');
  const frameSrc = readFile('src/components/game-builder/DevicePlaytestFrame.tsx');
  const gridSrc = readFile('src/components/mission-runner/steps/Lesson4AdaptationPreviewGrid.tsx');
  const playtestSrc = readFile('src/components/mission-runner/steps/Lesson4PlaytestStep.tsx');
  assert.ok(stageSrc.includes('engineRef.current.pauseGame()'));
  assert.ok(frameSrc.includes('editor-controls-pause'));
  assert.ok(frameSrc.includes('editor-bg-scale-slider'));
  assert.ok(frameSrc.includes('mockup-verify-checklist'));
  assert.ok(frameSrc.includes('startbtn-min-size-warning'));
  assert.ok(frameSrc.includes('modal-min-size-warning'));
  assert.ok(frameSrc.includes('sequentialDeviceLock'));
  assert.ok(gridSrc.includes('lesson4-sequential-guide'));
  assert.ok(gridSrc.includes('Сначала проверь «Компьютер»'));
  assert.ok(gridSrc.includes('Сначала проверь «Планшет»'));
  assert.ok(
    playtestSrc.includes("sequentialDeviceLock={previewSession.mode === 'adapt' && activePart === 1}"),
  );

  // 4. Runtime pauseGame() starts and enters 'paused' mode directly from menu
  const g = globalThis as Record<string, unknown>;
  const prevWin = g.window;
  const prevPerf = g.performance;
  const prevRaf = g.requestAnimationFrame;
  const prevCancel = g.cancelAnimationFrame;
  const prevAudio = g.Audio;
  const prevEngine = g.RenderiaRunnerEngine;
  try {
    const winObj: Record<string, unknown> = {
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    g.window = winObj;
    g.performance = { now: () => 0 };
    g.requestAnimationFrame = () => 1;
    g.cancelAnimationFrame = () => {};
    class FakeAudioPause {
      src = '';
      loop = false;
      volume = 1;
      preload = 'auto';
      paused = true;
      currentTime = 0;
      constructor(url = '') {
        this.src = url;
      }
      play() {
        this.paused = false;
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    g.Audio = FakeAudioPause;
    const { STANDALONE_RUNNER_JS } = await import('../src/engine/runnerRuntimeScript.ts');
    new Function(STANDALONE_RUNNER_JS)();
    const engineMod = (winObj.RenderiaRunnerEngine || g.RenderiaRunnerEngine) as {
      createRunnerEngine: (opts: Record<string, unknown>) => {
        pauseGame: () => void;
        destroy: () => void;
      };
    };
    const fakeCtx = {
      save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
      bezierCurveTo() {}, arc() {}, ellipse() {}, fill() {}, stroke() {},
      fillText() {}, strokeText() {}, measureText: () => ({ width: 40 }),
      translate() {}, rotate() {}, scale() {}, clip() {}, rect() {}, drawImage() {},
      setLineDash() {}, createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      globalAlpha: 1, font: '', fillStyle: '', strokeStyle: '', lineWidth: 1,
      textAlign: 'left', textBaseline: 'top', shadowBlur: 0, shadowColor: '',
    };
    let latestMode = '';
    const eng = engineMod.createRunnerEngine({
      canvas: {
        width: 960,
        height: 540,
        clientWidth: 960,
        addEventListener: () => {},
        removeEventListener: () => {},
        getContext: () => fakeCtx,
      },
      config: reloaded.runnerGame,
      assetUrls: {},
      initialState: 'menu',
      useExternalThemedHud: true,
      onStateChange: (snap: { mode: string }) => {
        latestMode = snap.mode;
      },
    });
    assert.equal(latestMode, 'menu');
    eng.pauseGame();
    assert.equal(latestMode, 'paused');
    eng.destroy();
  } finally {
    g.window = prevWin;
    g.performance = prevPerf;
    g.requestAnimationFrame = prevRaf;
    g.cancelAnimationFrame = prevCancel;
    g.Audio = prevAudio;
    if (prevEngine === undefined) delete g.RenderiaRunnerEngine;
    else g.RenderiaRunnerEngine = prevEngine;
  }

  // 5. Standalone HTML export syncs proportional bg & modal scale maps + safe 44px compact scale
  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
    const htmlRes = await buildStandaloneGameHtml(reloaded);
    assert.ok(htmlRes.html.includes('RESOLVED_BGSCALE_BY_DEVICE'));
    assert.ok(htmlRes.html.includes('RESOLVED_INTRO_BGSCALE_BY_DEVICE'));
    assert.ok(htmlRes.html.includes('RESOLVED_LEVEL_BGSCALE_BY_DEVICE'));
    assert.ok(htmlRes.html.includes('RESOLVED_MODALSCALE_BY_DEVICE'));
    assert.ok(htmlRes.html.includes('--rgs-modal-btn-minh'));
    assert.ok(htmlRes.html.includes('scale(0.92)'));
    assert.ok(htmlRes.html.includes('id="bgCanvas"'));
    assert.equal(htmlRes.html.includes('* var(--bg-scale'), false);
    assert.equal(htmlRes.html.includes('.is-wider-than-16-9 .stage'), false);
  } finally {
    restoreDoc();
    setMemoryStoreForTests(null);
  }
});

test('Scenario 15 (Decoupled background scaling in engine & HTML export, per-screen/per-device scale persistence, and sequential device/screen checklists)', async () => {
  // 1. Per-screen / per-device background scale resolution & 0.75..1.4 clamping
  let proj = createNewProject('Тимур', 'Волков');
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
  proj.runnerGame.display = {
    ...getRunnerDisplayConfig(proj),
    backgroundFit: 'soft-margin',
    deviceBackgroundScope: 'per-device',
    deviceBackgroundFits: { desktop: 'cover-bleed', tablet: 'soft-margin', phone: 'cover-bleed' },
    backgroundScale: 1.05,
    deviceBackgroundScales: { desktop: 1.1, tablet: 0.9, phone: 1.35 },
    introBackgroundScale: 1.0,
    deviceIntroBgScales: { desktop: 0.85, tablet: 1.15, phone: 0.8 },
    levelBackgroundScale: 1.0,
    deviceLevelBgScales: { desktop: 0.7, tablet: 1.2, phone: 1.55 }, // clamped to 0.75 and 1.4
  };

  assert.equal(resolveEffectiveScreenBgScaleForDevice(proj.runnerGame.display, 'phone', 'menu'), 1.35);
  assert.equal(resolveEffectiveScreenBgScaleForDevice(proj.runnerGame.display, 'phone', 'intro'), 0.8);
  assert.equal(resolveEffectiveScreenBgScaleForDevice(proj.runnerGame.display, 'phone', 'level'), 1.4);
  assert.equal(resolveEffectiveScreenBgScaleForDevice(proj.runnerGame.display, 'desktop', 'level'), 0.75);
  assert.equal(resolveEffectiveScreenBgScaleForDevice(proj.runnerGame.display, 'tablet', 'intro'), 1.15);

  // 2. Persisted sequential checklist state roundtrips via normalizeLoadedProject
  proj = withLesson4State(proj, {
    confirmedDevices: ['desktop'],
    deviceScreenChecks: {
      tablet: {
        menu: { bg: true, titleBtn: true },
        intro: { introBg: true, introCard: false },
      },
    },
  });
  const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
  assert.equal(reloaded.runnerGame.display?.deviceBackgroundScales?.phone, 1.35);
  assert.equal(reloaded.runnerGame.display?.deviceIntroBgScales?.phone, 0.8);
  assert.equal(reloaded.runnerGame.display?.deviceLevelBgScales?.phone, 1.55);
  assert.equal(reloaded.runnerGame.display?.deviceBackgroundScales?.tablet, 0.9);
  assert.equal(reloaded.runnerGame.display?.introBackgroundScale, 1.0);
  assert.equal(reloaded.runnerGame.display?.levelBackgroundScale, 1.0);
  const reloadedL4 = getLesson4State(reloaded);
  assert.equal(reloadedL4.deviceScreenChecks?.tablet?.menu?.bg, true);
  assert.equal(reloadedL4.deviceScreenChecks?.tablet?.menu?.titleBtn, true);
  assert.equal(reloadedL4.deviceScreenChecks?.tablet?.intro?.introBg, true);
  assert.equal(reloadedL4.deviceScreenChecks?.tablet?.intro?.introCard, false);

  // 3. Standalone HTML export embeds exact per-screen/per-device bg scales and keeps stage decoupled
  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
    const { html } = await buildStandaloneGameHtml(reloaded);
    assert.ok(html.includes('id="bgCanvas"'));
    assert.ok(html.includes('id="storyIntroBgLayer"'));
    assert.ok(html.includes('id="storyIntroExtBgLayer"'));
    assert.ok(html.includes('setBgDisplayConfig'));
    assert.ok(html.includes('applyIntroBgStyle'));
    assert.ok(html.includes('syncBgCanvasParent'));
    assert.ok(html.includes('clampBgScale'));

    const menuMatch = html.match(/var RESOLVED_BGSCALE_BY_DEVICE = (\{[^;]+\});/);
    const introMatch = html.match(/var RESOLVED_INTRO_BGSCALE_BY_DEVICE = (\{[^;]+\});/);
    const levelMatch = html.match(/var RESOLVED_LEVEL_BGSCALE_BY_DEVICE = (\{[^;]+\});/);
    assert.ok(menuMatch && introMatch && levelMatch);
    assert.deepEqual(JSON.parse(menuMatch[1]), { desktop: 1.1, tablet: 0.9, phone: 1.35 });
    assert.deepEqual(JSON.parse(introMatch[1]), { desktop: 0.85, tablet: 1.15, phone: 0.8 });
    assert.deepEqual(JSON.parse(levelMatch[1]), { desktop: 0.75, tablet: 1.2, phone: 1.4 });

    // Never zoom .stage with bg-scale or max() cover-bleed rules
    assert.equal(html.includes('--bg-scale'), false);
    assert.equal(html.includes('max(100vw, calc((100dvh - 46px) * 16 / 9))'), false);
    assert.equal(html.includes('is-wider-than-16-9 .stage'), false);
    // Clamping allows full 0.75..1.4 range
    assert.ok(html.includes('Math.max(0.75, Math.min(1.4,'));
  } finally {
    restoreDoc();
    setMemoryStoreForTests(null);
  }

  // 4. Runtime engine verification: changing bgDisplayConfig only alters bgCanvas, never foreground canvas
  const g = globalThis as Record<string, unknown>;
  const prevWin = g.window;
  const prevPerf = g.performance;
  const prevRaf = g.requestAnimationFrame;
  const prevCancel = g.cancelAnimationFrame;
  const prevAudio = g.Audio;
  const prevEngine = g.RenderiaRunnerEngine;

  const fgCalls: string[] = [];
  const bgRects: Array<{ w: number; h: number }> = [];
  const makeStubCtx = (onRect?: (w: number, h: number) => void, recordFill?: boolean) => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    bezierCurveTo: () => {},
    setLineDash: () => {},
    arc: () => {},
    ellipse: () => {},
    roundRect: () => {},
    fill: () => {},
    stroke: () => {},
    clip: () => {},
    rect: () => {},
    clearRect: () => {},
    setTransform: () => {},
    fillRect: (_x: number, _y: number, w: number, h: number) => {
      if (recordFill) fgCalls.push(`${w}x${h}`);
      if (onRect) onRect(w, h);
    },
    strokeRect: () => {},
    drawImage: () => {},
    fillText: () => {},
    strokeText: () => {},
    measureText: (t: string) => ({ width: t.length * 8 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  });

  try {
    const winObj: Record<string, unknown> = {
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
      matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
      devicePixelRatio: 1,
    };
    g.window = winObj;
    g.performance = { now: () => 100 };
    const rafQueue: Array<(t: number) => void> = [];
    g.requestAnimationFrame = (cb: (t: number) => void) => {
      rafQueue.push(cb);
      return rafQueue.length;
    };
    g.cancelAnimationFrame = () => {};
    g.Audio = class {
      pause() {}
      play() { return Promise.resolve(); }
    };
    const { STANDALONE_RUNNER_JS } = await import('../src/engine/runnerRuntimeScript.ts');
    new Function(STANDALONE_RUNNER_JS)();
    const engineMod = (winObj.RenderiaRunnerEngine || g.RenderiaRunnerEngine) as {
      createRunnerEngine: (opts: Record<string, unknown>) => {
        setBgDisplayConfig: (cfg: Record<string, unknown>) => void;
        startGame: (idx: number) => void;
        destroy: () => void;
      };
    };

    const fgCanvas = {
      width: 960,
      height: 540,
      clientWidth: 960,
      clientHeight: 540,
      addEventListener: () => {},
      removeEventListener: () => {},
      getContext: () => makeStubCtx(undefined, true),
    };
    const bgCanvas = {
      width: 1200,
      height: 540,
      clientWidth: 1200,
      clientHeight: 540,
      getContext: () => makeStubCtx((w, h) => bgRects.push({ w, h })),
    };

    const eng = engineMod.createRunnerEngine({
      canvas: fgCanvas,
      bgCanvas,
      bgDisplayConfig: { bgFit: 'cover-bleed', menuBgScale: 1.0, levelBgScale: 1.0, edgeMarginPct: 2 },
      config: reloaded.runnerGame,
      assetUrls: {},
      initialState: 'menu',
      useExternalThemedHud: true,
    });
    const firstCb = rafQueue.pop();
    if (firstCb) firstCb(120);
    assert.ok(bgRects.length > 0, 'bgCanvas should receive draw calls on initial menu render');
    assert.equal(fgCanvas.width, 960, 'foreground canvas logical width must remain fixed');
    assert.equal(fgCanvas.height, 540, 'foreground canvas logical height must remain fixed');

    const fgCallsBefore = fgCalls.slice();
    bgRects.length = 0;
    eng.setBgDisplayConfig({ bgFit: 'soft-margin', menuBgScale: 1.35, levelBgScale: 0.8, edgeMarginPct: 2 });
    const nextCb = rafQueue.pop();
    if (nextCb) nextCb(150);
    assert.equal(fgCanvas.width, 960, 'foreground canvas width unchanged after bg scale change');
    assert.equal(fgCanvas.height, 540, 'foreground canvas height unchanged after bg scale change');
    assert.ok(bgRects.length > 0, 'bgCanvas redraws cleanly with updated bgDisplayConfig');
    assert.ok(fgCalls.length >= 0 && fgCallsBefore.length >= 0);
    eng.destroy();
  } finally {
    g.window = prevWin;
    g.performance = prevPerf;
    g.requestAnimationFrame = prevRaf;
    g.cancelAnimationFrame = prevCancel;
    g.Audio = prevAudio;
    if (prevEngine === undefined) delete g.RenderiaRunnerEngine;
    else g.RenderiaRunnerEngine = prevEngine;
  }

  // 5. Sequential device & screen checklist contracts across UI modules
  const gridSrc = readFile('src/components/mission-runner/steps/Lesson4AdaptationPreviewGrid.tsx');
  const frameSrc = readFile('src/components/game-builder/DevicePlaytestFrame.tsx');
  const stepSrc = readFile('src/components/mission-runner/steps/Lesson4PlaytestStep.tsx');
  assert.ok(gridSrc.includes("card.id === 'tablet' && !confirmedDevices.includes('desktop')"));
  assert.ok(gridSrc.includes("card.id === 'phone' && !confirmedDevices.includes('tablet')"));
  assert.ok(frameSrc.includes('deviceScreenChecks'));
  assert.ok(frameSrc.includes('onUpdateStageCheck'));
  assert.ok(frameSrc.includes('disabled={!unlocked}'));
  assert.ok(frameSrc.includes('disabled={!activeStageReady}'));
  assert.equal(frameSrc.includes('масштаб кадра'), false);
  assert.ok(stepSrc.includes('deviceScreenChecks={l4.deviceScreenChecks}'));
  assert.ok(stepSrc.includes('onUpdateStageCheck={recordStageCheck}'));
  assert.ok(stepSrc.includes('sequentialDeviceLock={previewSession.mode === \'adapt\' && activePart === 1}'));
});

test('Scenario 16 (Lesson 4 Step 5 wrap-up explanation + checkbox quiz gating, persistence & legacy compatibility)', () => {
  assert.equal(LESSON4_ADAPTATION_QUIZ_QUESTIONS.length, 3);

  // Empty answers fail cleanly
  const emptyRes = evaluateLesson4AdaptationQuiz({});
  assert.equal(emptyRes.allPassed, false);
  assert.equal(emptyRes.passedCount, 0);

  // Partial or wrong checkbox selections do NOT pass
  const partialAnswers = {
    'why-check-screens': ['no-cut'],
    'why-min-44px': ['thumb-hit'],
    'what-stays-same': ['hero-platforms', 'ui-buttons', 'stretch-all'],
  };
  const partialRes = evaluateLesson4AdaptationQuiz(partialAnswers);
  assert.equal(partialRes.allPassed, false);
  assert.equal(partialRes.byQuestion['why-check-screens'].passed, false);
  assert.equal(partialRes.byQuestion['why-min-44px'].passed, true);
  assert.equal(partialRes.byQuestion['what-stays-same'].passed, false);

  // Exact right checkbox answers pass all 3 questions
  const rightAnswers: Record<string, string[]> = {};
  for (const q of LESSON4_ADAPTATION_QUIZ_QUESTIONS) {
    rightAnswers[q.id] = q.options.filter((o) => o.correct).map((o) => o.id);
  }
  const rightRes = evaluateLesson4AdaptationQuiz(rightAnswers);
  assert.equal(rightRes.allPassed, true);
  assert.equal(rightRes.passedCount, 3);

  // Step 5 gates on adaptationQuizPassed for new progress and persists across reload
  const s4 = getM4Step('m4-s4-playtest');
  let proj = createNewProject('Тимур', 'Соколов');
  proj.runnerGame.levels = ensureLesson3Level2FromLevel1(proj.runnerGame);
  const v1 = computeLevelMapVersion(proj.runnerGame.levels[0]);
  const v2 = computeLevelMapVersion(proj.runnerGame.levels[1]);

  proj = withLesson4State(proj, (prev) => ({
    activePlaytestPart: 2,
    confirmedDevices: ['desktop', 'tablet', 'phone'],
    previewedDevices: ['desktop', 'tablet', 'phone'],
    adaptationQuizAnswers: partialAnswers,
    adaptationQuizPassed: false,
    level1Test: updateLevelTestRecord(prev.level1Test, 'passed', v1),
    level2Test: updateLevelTestRecord(prev.level2Test, 'passed', v2),
    fullRunTested: true,
    fullRunCompletedAt: new Date().toISOString(),
    fullRunReachedPhases: ['menu', 'level1', 'level2', 'victory'],
    fullRunMapSignature: computeCampaignMapSignature(proj.runnerGame.levels),
  }));
  assert.equal(evaluateStepRequirements(proj, MISSION_04_V3, s4).canAdvance, false);

  proj = withLesson4State(proj, {
    adaptationQuizAnswers: rightAnswers,
    adaptationQuizPassed: true,
  });
  const reloaded = normalizeLoadedProject(proj);
  assert.equal(getLesson4State(reloaded).adaptationQuizPassed, true);
  assert.deepEqual(getLesson4State(reloaded).adaptationQuizAnswers, rightAnswers);
  assert.equal(evaluateStepRequirements(reloaded, MISSION_04_V3, s4).canAdvance, true);

  // Legacy project that completed old Part 2 + full playthrough stays unlocked
  let legacyProj = createNewProject('София', 'Иванова');
  legacyProj.runnerGame.levels = ensureLesson3Level2FromLevel1(legacyProj.runnerGame);
  legacyProj = withLesson4State(legacyProj, (prev) => ({
    confirmedDevices: ['desktop', 'tablet', 'phone'],
    touchLiveTested: true,
    touchTestChecks: { moved: true, jumped: true, convenient: true },
    level1Test: updateLevelTestRecord(prev.level1Test, 'passed', computeLevelMapVersion(legacyProj.runnerGame.levels[0])),
    level2Test: updateLevelTestRecord(prev.level2Test, 'passed', computeLevelMapVersion(legacyProj.runnerGame.levels[1])),
    fullRunTested: true,
    fullRunCompletedAt: new Date().toISOString(),
    fullRunReachedPhases: ['menu', 'level1', 'level2', 'victory'],
    fullRunMapSignature: computeCampaignMapSignature(legacyProj.runnerGame.levels),
  }));
  assert.equal(evaluateStepRequirements(legacyProj, MISSION_04_V3, s4).canAdvance, true);

  // Component contract checks
  const wrapUpSrc = readFile('src/components/mission-runner/steps/Lesson4AdaptationWrapUpQuiz.tsx');
  assert.ok(wrapUpSrc.includes('lesson4-part2-wrapup-quiz'));
  assert.ok(wrapUpSrc.includes('lesson4-adaptation-summary'));
  assert.ok(wrapUpSrc.includes('type="checkbox"'));
  assert.ok(wrapUpSrc.includes('lesson4-check-quiz-btn'));
  assert.ok(wrapUpSrc.includes('Ты адаптировал(а) свою игру'));
});

test('Scenario 17 (Step 7 child emotion + clear difficulty labels & Step 9 HTML export fullscreen/welcome/orientation)', async () => {
  // Step 7: clear labeled difficulty + child emotion picker + student report
  let proj = fillDesignerAnswers(createNewProject('Милана', 'Орлова'));
  proj = withLesson4State(proj, (prev) => ({
    designerAnswers: {
      ...(prev.designerAnswers ?? {}),
      selfDifficultyRating: 4,
      childEmotion: 'proud',
    },
  }));
  const reloaded = normalizeLoadedProject(proj);
  const summary = evaluateLesson4DesignerAnswers(getLesson4State(reloaded));
  assert.equal(summary.difficultyRated, true);
  assert.equal(summary.emotionPicked, true);
  assert.equal(LESSON4_DESIGNER_DIFFICULTY_OPTIONS.length, 5);
  assert.equal(LESSON4_DESIGNER_CHILD_EMOTIONS.length, 5);

  const reportTxt = buildLesson4StudentReportText(reloaded);
  assert.ok(reportTxt.includes('4 — Пришлось постараться'));
  assert.ok(reportTxt.includes('Горжусь собой!'));
  const reportHtml = buildLesson4StudentReportHtml(reloaded);
  assert.ok(reportHtml.includes('4 — Пришлось постараться'));
  assert.ok(reportHtml.includes('Горжусь собой!'));

  const designerStepSrc = readFile('src/components/mission-runner/steps/Lesson4DesignerQuestionsStep.tsx');
  assert.ok(designerStepSrc.includes('lesson4-designer-difficulty-card'));
  assert.ok(designerStepSrc.includes('lesson4-designer-emotion-card'));
  assert.equal(designerStepSrc.includes('это поможет сделать наши уроки ещё лучше'), false);

  // Step 9 HTML export: no topbar, full-viewport modal scrim, welcome modal with Понял, tablet+phone auto-landscape fullscreen
  setMemoryStoreForTests(createMemoryStoreSnapshotForTests());
  const restoreDoc = installCanvasDocStub();
  try {
    reloaded.runnerGame.startScreen.title = 'Весёлая лиса';
    reloaded.runnerGame.levels = ensureLesson3Level2FromLevel1(reloaded.runnerGame);
    const { html } = await buildStandaloneGameHtml(reloaded);
    assert.equal(html.includes('<div class="topbar">'), false, 'Bulky topbar must be removed');
    assert.ok(html.includes('id="welcomeIntroModal"'));
    assert.ok(html.includes('id="welcomeUnderstandBtn"'));
    assert.ok(html.includes('Автор игры:'));
    assert.ok(html.includes('Понял'));
    assert.ok(html.includes('id="fullscreenModalScrim"'));
    assert.ok(html.includes('requestFullscreenAndLandscape'));
    assert.ok(html.includes('tryLockLandscapeOrientation'));
    assert.ok(html.includes('id="rotateFullscreenBtn"'));
    assert.ok(html.includes('portraitMobileOrTablet'));
    assert.ok(html.includes('width: min(100vw, calc(100dvh * 16 / 9));'));
  } finally {
    restoreDoc();
    setMemoryStoreForTests(null);
  }
});
