import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';
import {
  ATMOSPHERE_PRESETS,
  BUILTIN_MELEE_AUDIO_PATHS,
  SFX_ALTERNATIVES,
  SFX_LIBRARY_CATALOG,
  SFX_LIBRARY_CATEGORIES,
} from '../src/audio/audioEngine.ts';
import {
  FLOW_MUSIC_GUIDE_STEPS,
  FLOW_MUSIC_MENTOR_SESSION_URL,
  FLOW_MUSIC_SUPPORT_URL,
  FLOW_MUSIC_URL,
} from '../src/data/flowMusicGuide.ts';
import { MISSION_01_V3, MISSION_02_V3, MISSION_03_V3 } from '../src/data/missionsV3.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  createMemoryStoreSnapshotForTests,
  saveAssetBlob,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  attachLibraryEntryToProject,
  isAudioEntryUsedInProject,
  listUnifiedLibraryEntries,
  replaceCustomLibraryAudioBlob,
  saveCustomAssetToLibrary,
} from '../src/storage/profileAssetLibrary.ts';
import {
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { buildProjectZipBlob } from '../src/storage/zipExport.ts';
import { validateUploadedAudioFile } from '../src/utils/audioValidation.ts';
import {
  buildCustomSfxPrompt,
  buildMusicGenerationPrompt,
  MUSIC_MOOD_OPTIONS,
} from '../src/utils/soundPromptBuilder.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';

test('Lesson 3 Sound Design: Music and Custom SFX prompt builders produce natural language without placeholders', () => {
  const prompt0 = buildMusicGenerationPrompt({
    primaryMood: 'magic',
    secondaryMood: 'adventure',
    style: 'orchestral',
    instruments: ['piano', 'bells', 'flute'],
    tempo: 'medium',
    nuance: 'soft',
    target: 'level',
    description: 'Лёгкая мелодия для ночного леса с кристаллами',
    worldName: 'Магический лес',
    variantSeed: 0,
  });

  const prompt1 = buildMusicGenerationPrompt({
    primaryMood: 'magic',
    secondaryMood: 'adventure',
    style: 'orchestral',
    instruments: ['piano', 'bells', 'flute'],
    tempo: 'medium',
    nuance: 'soft',
    target: 'level',
    description: 'Лёгкая мелодия для ночного леса с кристаллами',
    worldName: 'Магический лес',
    variantSeed: 1,
  });

  assert.notEqual(prompt0, prompt1);
  assert.ok(prompt0.includes('волшебное'));
  assert.ok(prompt0.includes('пианино'));
  assert.ok(prompt0.includes('Магический лес'));
  assert.ok(prompt0.includes('Без вокала'));
  assert.equal(/undefined|null|\{|\}|\[|\]/.test(prompt0), false);

  const customStylePrompt = buildMusicGenerationPrompt({
    primaryMood: 'retro',
    style: 'custom',
    customStyle: 'космический синтвейв с колокольчиками',
    instruments: ['synths'],
    tempo: 'fast',
    target: 'boss',
    description: '',
    variantSeed: 0,
  });
  assert.ok(customStylePrompt.includes('космический синтвейв с колокольчиками'));
  assert.ok(customStylePrompt.includes('сражения'));

  const sfxPrompt = buildCustomSfxPrompt('Магический выстрел с переливом искр');
  assert.ok(sfxPrompt.includes('Магический выстрел с переливом искр'));
  assert.ok(sfxPrompt.includes('до 2 секунд'));
  assert.equal(sfxPrompt.includes('.fmx'), false);
  assert.equal(MUSIC_MOOD_OPTIONS.length >= 8, true);
});

test('Lesson 3 Sound Design: Google Flow Music guide warns against .fmx / VST plugins and includes official links', () => {
  assert.equal(FLOW_MUSIC_URL, 'https://www.flowmusic.app/');
  assert.ok(FLOW_MUSIC_MENTOR_SESSION_URL.includes('flowmusic.app/session/'));
  assert.ok(FLOW_MUSIC_SUPPORT_URL.includes('support.google.com/flow'));
  assert.equal(FLOW_MUSIC_GUIDE_STEPS.length, 6);
  const fullText = FLOW_MUSIC_GUIDE_STEPS.map((s) => `${s.title} ${s.description}`).join(' ');
  assert.ok(fullText.includes('MP3') || fullText.includes('WAV'));
  assert.ok(fullText.includes('.fmx'));
});

test('Lesson 3 Sound Design: Audio file validation accepts MP3/WAV and rejects .fmx, empty files, or non-audio files', async () => {
  const fmxFile = new File([new Uint8Array([1, 2, 3, 4])], 'plugin.fmx', {
    type: 'application/octet-stream',
  });
  const fmxRes = await validateUploadedAudioFile(fmxFile);
  assert.equal(fmxRes.valid, false);
  assert.ok(fmxRes.error?.includes('MP3') || fmxRes.error?.includes('WAV'));

  const emptyMp3 = new File([], 'empty.mp3', { type: 'audio/mpeg' });
  const emptyRes = await validateUploadedAudioFile(emptyMp3);
  assert.equal(emptyRes.valid, false);

  const realMp3Bytes = fs.readFileSync(
    path.resolve(process.cwd(), 'public', BUILTIN_MELEE_AUDIO_PATHS['melee-slash']),
  );
  const realMp3 = new File([realMp3Bytes], 'strike.mp3', { type: 'audio/mpeg' });
  const mp3Res = await validateUploadedAudioFile(realMp3);
  assert.equal(mp3Res.valid, true);
  assert.equal(mp3Res.formatLabel, 'MP3');
  assert.ok(mp3Res.sizeBytes > 100);

  const realOgg = new File([realMp3Bytes], 'forest.ogg', { type: 'audio/ogg' });
  const oggRes = await validateUploadedAudioFile(realOgg);
  assert.equal(oggRes.valid, true);
  assert.equal(oggRes.formatLabel, 'OGG');

  const realM4a = new File([realMp3Bytes], 'theme.m4a', { type: 'audio/mp4' });
  const m4aRes = await validateUploadedAudioFile(realM4a);
  assert.equal(m4aRes.valid, true);
  assert.equal(m4aRes.formatLabel, 'M4A');
});

test('Lesson 3 Sound Design: Ready SFX catalog, atmosphere presets, and preserved melee/ranged attack sounds', () => {
  assert.ok(SFX_LIBRARY_CATEGORIES.length >= 6);
  assert.ok(SFX_LIBRARY_CATALOG.length >= 15);
  assert.ok(ATMOSPHERE_PRESETS.some((a) => a.id === 'forest'));
  assert.ok(ATMOSPHERE_PRESETS.some((a) => a.id === 'space'));

  const meleeList = SFX_ALTERNATIVES.melee_attack.map((x) => x.id);
  assert.ok(meleeList.includes('melee-slash'));
  assert.ok(meleeList.includes('melee-sparks'));
  assert.ok(meleeList.includes('melee-heavy'));

  const shootList = SFX_ALTERNATIVES.shoot.map((x) => x.id);
  assert.ok(shootList.includes('shoot-laser'));
  assert.ok(shootList.includes('shoot-magic'));
  assert.ok(shootList.includes('shoot-fire'));

  const damageList = SFX_ALTERNATIVES.player_damage.map((x) => x.id);
  assert.deepEqual(damageList, ['damage-crunch', 'damage-zap', 'damage-soft']);
});

test('Lesson 3 Sound Design: Sequence, gating, backward compatibility for old saves, and untouched Lessons 1 & 2', () => {
  assert.equal(MISSION_01_V3.steps.length, 7);
  assert.equal(MISSION_02_V3.steps.length, 8);
  assert.equal(MISSION_03_V3.steps.length, 8);

  const stepIds = MISSION_03_V3.steps.map((s) => s.id);
  assert.equal(stepIds[5], 'm3-s5-panorama');
  assert.equal(stepIds[6], 'm3-s6-level2');
  assert.equal(stepIds[7], 'm3-s7-complete');

  // Old Lesson 3 project without sound fields must still normalize safely and preserve attack sound
  const legacyProj = createNewProject('Мила', 'Соколова');
  legacyProj.runnerGame.character.gameplay = {
    ...legacyProj.runnerGame.character.gameplay!,
    meleeSoundPreset: 'melee-sparks',
    projectileSoundPreset: 'shoot-magic',
  };
  delete (legacyProj.runnerGame.audio as unknown as Record<string, unknown>).atmosphereVolume;
  delete (legacyProj.runnerGame.audio as unknown as Record<string, unknown>).musicLoop;
  delete (legacyProj.runnerGame.audio as unknown as Record<string, unknown>).atmosphereId;

  const normalized = normalizeLoadedProject(legacyProj);
  assert.equal(normalized.runnerGame.audio.atmosphereVolume, 0.35);
  assert.equal(normalized.runnerGame.audio.musicLoop, true);
  assert.equal(normalized.runnerGame.audio.atmosphereId, 'none');
  assert.equal(normalized.runnerGame.character.gameplay?.meleeSoundPreset, 'melee-sparks');
  assert.equal(normalized.runnerGame.character.gameplay?.projectileSoundPreset, 'shoot-magic');

  // Legacy lesson3-sound gating branch remains backward-compatible for saved data
  const soundStep = {
    ...MISSION_03_V3.steps[5],
    id: 'm3-s5b-sound',
    interactionType: 'lesson3-sound' as const,
  };
  assert.equal(evaluateStepRequirements(normalized, MISSION_03_V3, soundStep).canAdvance, false);
  normalized.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: {
      soundSkippedMusic: true,
      soundAssignedEvents: ['jump', 'collect', 'melee_attack'],
      soundTestedInSandbox: true,
    },
  };
  assert.equal(evaluateStepRequirements(normalized, MISSION_03_V3, soundStep).canAdvance, true);

  // Simplified new sound flow gating: requires music choice + character attack sound selection
  const freshSoundProj = createNewProject('Тимур', 'Громов');
  assert.equal(evaluateStepRequirements(freshSoundProj, MISSION_03_V3, soundStep).canAdvance, false);
  freshSoundProj.missions['mission-03'] = {
    missionId: 'mission-03',
    status: 'in_progress',
    steps: {},
    lesson3: {
      soundMusicMode: 'single',
      soundMusicSelected: true,
      soundAttackSelected: false,
    },
  };
  assert.equal(evaluateStepRequirements(freshSoundProj, MISSION_03_V3, soundStep).canAdvance, false);
  freshSoundProj.missions['mission-03'].lesson3!.soundAttackSelected = true;
  assert.equal(evaluateStepRequirements(freshSoundProj, MISSION_03_V3, soundStep).canAdvance, true);
});

test('Lesson 3 Sound Design: Runtime audio controller includes atmosphere, musicLoop, pause/stop cleanup, and Step 7 exposes prompt regeneration & attack SFX picker', () => {
  assert.ok(STANDALONE_RUNNER_JS.includes('ATMOSPHERE_MAP'));
  assert.ok(STANDALONE_RUNNER_JS.includes('startAtmosphere'));
  assert.ok(STANDALONE_RUNNER_JS.includes('stopAtmosphere'));
  assert.ok(STANDALONE_RUNNER_JS.includes('musicLoop'));
  assert.ok(STANDALONE_RUNNER_JS.includes('atmosphereVolume'));

  const soundStepSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/mission-runner/steps/Lesson3SoundStep.tsx'),
    'utf8',
  );
  assert.ok(soundStepSrc.includes('Выбери музыку для своей игры'));
  assert.ok(soundStepSrc.includes('Сгенерировать ещё вариант'));
  assert.ok(soundStepSrc.includes('FLOW_MUSIC_GUIDE_STEPS'));
  assert.ok(soundStepSrc.includes('Выбери звук атаки персонажа'));
  assert.ok(soundStepSrc.includes('Послушай свою игру'));
  assert.ok(soundStepSrc.includes('Режим А. Одна композиция для всей игры'));
  assert.ok(soundStepSrc.includes('Режим Б. Две композиции'));
  assert.ok(soundStepSrc.includes('SFX_ALTERNATIVES.melee_attack'));
  assert.ok(soundStepSrc.includes('SFX_ALTERNATIVES.shoot'));
  assert.ok(soundStepSrc.includes('meleeSoundPreset'));
  assert.ok(soundStepSrc.includes('projectileSoundPreset'));
  assert.equal(soundStepSrc.includes('SFX_LIBRARY_CATEGORIES'), false);
  assert.equal(soundStepSrc.includes('Создать свой звук'), false);
  assert.equal(soundStepSrc.includes('BINDING_EVENTS_ORDER'), false);
});

test('Lesson 3 Sound Design: Library audio category isolation, replace/delete protection, ZIP and offline HTML export embed custom audio', async () => {
  const snapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(snapshot);

  const profileA = 'PRF-AUDIO-A';
  const profileB = 'PRF-AUDIO-B';

  const realMp3Bytes = fs.readFileSync(
    path.resolve(process.cwd(), 'public', BUILTIN_MELEE_AUDIO_PATHS['melee-slash']),
  );
  const trackBlobA = new Blob([realMp3Bytes], { type: 'audio/mpeg' });
  const sfxBlobA = new Blob([realMp3Bytes], { type: 'audio/mpeg' });
  const trackBlobB = new Blob([realMp3Bytes], { type: 'audio/mpeg' });

  const libMusicA = await saveCustomAssetToLibrary({
    ownerProfileId: profileA,
    category: 'audio',
    audioSubcategory: 'music',
    audioDurationSec: 12.4,
    audioTargetRole: 'Музыка уровней',
    title: 'Тема Волшебного Леса',
    tags: ['музыка', 'лес'],
    purpose: 'audio',
    materialRole: 'audio',
    blob: trackBlobA,
    fileName: 'forest_theme.mp3',
    source: 'user-upload',
  });

  await saveCustomAssetToLibrary({
    ownerProfileId: profileB,
    category: 'audio',
    audioSubcategory: 'sfx',
    audioDurationSec: 1.1,
    audioTargetRole: 'Эффект',
    title: 'Секретный звук B',
    tags: ['эффекты'],
    purpose: 'audio',
    materialRole: 'audio',
    blob: trackBlobB,
    fileName: 'secret_b.mp3',
    source: 'user-upload',
  });

  const entriesA = await listUnifiedLibraryEntries(profileA);
  const entriesB = await listUnifiedLibraryEntries(profileB);
  assert.ok(entriesA.some((e) => e.id === libMusicA.id));
  assert.equal(entriesA.some((e) => e.title === 'Секретный звук B'), false);
  assert.equal(entriesB.some((e) => e.id === libMusicA.id), false);

  // Replace audio file in Library A
  const newAudioBytes = new Blob([new Uint8Array([...realMp3Bytes, 0, 1, 2])], {
    type: 'audio/mpeg',
  });
  const replaced = await replaceCustomLibraryAudioBlob({
    ownerProfileId: profileA,
    asset: libMusicA,
    blob: newAudioBytes,
    fileName: 'forest_theme_v2.mp3',
    audioDurationSec: 14.0,
  });
  assert.equal(replaced.fileName, 'forest_theme_v2.mp3');
  assert.equal(replaced.audioDurationSec, 14.0);

  // Attach library music + custom SFX to project
  const projA = createNewProject('Аня', 'Звукова', { ownerProfileId: profileA });
  const attachedMusic = await attachLibraryEntryToProject({
    project: projA,
    entry: (await listUnifiedLibraryEntries(profileA)).find((e) => e.id === libMusicA.id)!,
  });
  if (attachedMusic.assetRecord) {
    projA.assets.push(attachedMusic.assetRecord);
  }
  projA.runnerGame.audio.gameplayMusicId = attachedMusic.ref;
  projA.runnerGame.audio.musicLoop = true;
  projA.runnerGame.audio.musicVolume = 0.72;
  projA.runnerGame.audio.sfxVolume = 0.85;
  projA.runnerGame.audio.atmosphereId = 'forest';
  projA.runnerGame.audio.atmosphereVolume = 0.4;

  // Also add custom SFX asset
  const customSfxId = 'custom_sfx_jump_1';
  await saveAssetBlob(projA.projectId, customSfxId, sfxBlobA, 'jump_custom.mp3');
  projA.assets.push({
    assetId: customSfxId,
    fileName: 'jump_custom.mp3',
    mimeType: 'audio/mpeg',
    size: sfxBlobA.size,
    width: 0,
    height: 0,
    hasAlpha: false,
    purpose: 'audio',
    label: 'Свой прыжок',
    materialRole: 'audio',
    createdAt: new Date().toISOString(),
  });
  projA.runnerGame.audio.sfxPresets.jump = `blob:${customSfxId}`;

  // Library delete warning detects active usage in project
  const refreshedLibMusicA = (await listUnifiedLibraryEntries(profileA)).find(
    (e) => e.id === libMusicA.id,
  )!;
  assert.equal(isAudioEntryUsedInProject(projA, refreshedLibMusicA), true);

  // Offline HTML export embeds both custom music and custom SFX blob data
  const htmlExport = await buildStandaloneGameHtml(projA);
  const musicBlobId = attachedMusic.ref.replace(/^blob:/, '');
  assert.ok(htmlExport.html.includes(musicBlobId));
  assert.ok(htmlExport.html.includes(customSfxId));
  assert.ok(htmlExport.html.includes('data:audio/mpeg;base64,'));
  assert.ok(htmlExport.html.includes('"atmosphereId":"forest"'));

  // ZIP export places custom audio files into assets/audio/
  const zipRes = await buildProjectZipBlob(projA, htmlExport.html);
  const zip = await JSZip.loadAsync(await zipRes.blob.arrayBuffer());
  const zipPaths = Object.keys(zip.files);
  assert.ok(zipPaths.some((p) => p.startsWith('assets/audio/') && p.includes(customSfxId)));
  assert.ok(zipPaths.some((p) => p.startsWith('assets/audio/') && p.includes(musicBlobId)));
});
