import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  createMemoryStoreSnapshotForTests,
  deleteProfileAndAllData,
  getAllProjectBlobs,
  getFigmaBackup,
  getProfileRecord,
  getProjectRecord,
  listMigrationBackups,
  listProfileRecords,
  listProjectRecords,
  listProjectsByProfile,
  listUnassignedProjects,
  saveAssetBlob,
  saveFigmaBackup,
  saveProfileRecord,
  saveProjectRecord,
  setActiveProfileId,
  setActiveProjectId,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import {
  assignProjectToProfile,
  countProjectsByProfileMap,
  runLegacyProfileMigration,
} from '../src/storage/profileMigration.ts';
import {
  createAutosaveCoordinator,
  deleteOwnedProjectInProfile,
  filterProjectsOwnedByProfile,
} from '../src/storage/profileSession.ts';
import { createNewProject, createStudentProfile } from '../src/storage/projectFactory.ts';
import { buildProfileBackupZipBlob, buildProjectZipBlob } from '../src/storage/zipExport.ts';
import {
  commitImportedProject,
  commitProfileBackupRestore,
  inspectProfileBackupZip,
  inspectProjectZip,
} from '../src/storage/zipImport.ts';
import { UNASSIGNED_PROFILE_ID, type Project } from '../src/types/project.ts';
import {
  DEFAULT_MENTOR_PIN,
  hasCustomMentorPin,
  setStoredMentorPin,
  verifyMentorPinAttempt,
} from '../src/utils/mentorAccess.ts';

function createMemoryLocalStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    key(idx: number) {
      return Array.from(map.keys())[idx] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
  };
}

function makeZipFile(blob: Blob, fileName: string): File {
  if (typeof File !== 'undefined') {
    return new File([blob], fileName, { type: 'application/zip' });
  }
  return Object.assign(blob, {
    name: fileName,
    lastModified: Date.now(),
  }) as unknown as File;
}

test('Test 1: Two student profiles in same browser stay strictly isolated across simulated reloads', async () => {
  const dbSnapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(dbSnapshot);

  try {
    // Even if two students share the same display name, permanent profileId isolates them completely.
    const studentA = createStudentProfile('Алиса', 'Иванова', { badgeId: 'B-01' });
    const studentB = createStudentProfile('Алиса', 'Иванова', { badgeId: 'B-02' });
    assert.notEqual(studentA.profileId, studentB.profileId);

    await saveProfileRecord(studentA);
    await saveProfileRecord(studentB);

    const projA1 = createNewProject('Алиса', 'Иванова', {
      ownerProfileId: studentA.profileId,
      badgeId: studentA.badgeId,
    });
    projA1.gameBrief.title = 'Лесной квест А1';
    projA1.coins.balance = 120;

    const projB1 = createNewProject('Алиса', 'Иванова', {
      ownerProfileId: studentB.profileId,
      badgeId: studentB.badgeId,
    });
    projB1.gameBrief.title = 'Космический прыжок Б1';
    projB1.coins.balance = 45;

    await saveProjectRecord(projA1, { updateActivePointer: true });
    await saveProjectRecord(projB1, { updateActivePointer: true });
    await setActiveProfileId(studentB.profileId);

    // Simulate full browser reload using persisted IndexedDB snapshot
    setMemoryStoreForTests(dbSnapshot);

    const loadedProfiles = await listProfileRecords();
    assert.equal(loadedProfiles.length, 2);

    const aProjects = await listProjectsByProfile(studentA.profileId);
    const bProjects = await listProjectsByProfile(studentB.profileId);

    assert.deepEqual(
      aProjects.map((p) => p.projectId),
      [projA1.projectId],
    );
    assert.deepEqual(
      bProjects.map((p) => p.projectId),
      [projB1.projectId],
    );
    assert.equal(aProjects[0].gameBrief.title, 'Лесной квест А1');
    assert.equal(bProjects[0].gameBrief.title, 'Космический прыжок Б1');

    // UI defense-in-depth filter never leaks cross-profile projects
    const mixed = [...aProjects, ...bProjects];
    assert.deepEqual(
      filterProjectsOwnedByProfile(mixed, studentA.profileId).map((p) => p.projectId),
      [projA1.projectId],
    );
    assert.deepEqual(
      filterProjectsOwnedByProfile(mixed, studentB.profileId).map((p) => p.projectId),
      [projB1.projectId],
    );
    assert.deepEqual(filterProjectsOwnedByProfile(mixed, null), []);
  } finally {
    setMemoryStoreForTests(null);
  }
});

test('Test 2: Autosave race protection cancels pending Student A write when switching to Student B', async () => {
  const dbSnapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(dbSnapshot);

  try {
    const studentA = createStudentProfile('Максим', 'Орлов', { badgeId: 'B-01' });
    const studentB = createStudentProfile('София', 'Ли', { badgeId: 'B-03' });
    await saveProfileRecord(studentA);
    await saveProfileRecord(studentB);

    const projA = createNewProject(studentA.firstName, studentA.lastName, {
      ownerProfileId: studentA.profileId,
    });
    projA.gameBrief.title = 'Исходное имя А';
    const projB = createNewProject(studentB.firstName, studentB.lastName, {
      ownerProfileId: studentB.profileId,
    });
    projB.gameBrief.title = 'Игра Софии';

    await saveProjectRecord(projA);
    await saveProjectRecord(projB);

    const coordinator = createAutosaveCoordinator(studentA.profileId);
    const persistedWrites: Array<{ projectId: string; ownerProfileId?: string; title: string }> = [];

    const staleDraftA: Project = {
      ...projA,
      gameBrief: { ...projA.gameBrief, title: 'Поздний черновик А' },
    };

    // Student A edits and triggers debounced autosave (60ms)
    coordinator.schedule(staleDraftA, 60, async (snap) => {
      persistedWrites.push({
        projectId: snap.projectId,
        ownerProfileId: snap.ownerProfileId,
        title: snap.gameBrief.title,
      });
      await saveProjectRecord(snap);
    });

    // Before 60ms expires, user rapidly switches to Student B
    coordinator.setActiveProfile(studentB.profileId);

    // Wait past original timer to verify cancelled Student A save NEVER executes
    await new Promise((r) => setTimeout(r, 95));
    assert.equal(persistedWrites.length, 0);

    // Now Student B schedules their own save while active
    const draftB: Project = {
      ...projB,
      gameBrief: { ...projB.gameBrief, title: 'Обновлённая игра Софии' },
    };
    coordinator.schedule(draftB, 20, async (snap) => {
      persistedWrites.push({
        projectId: snap.projectId,
        ownerProfileId: snap.ownerProfileId,
        title: snap.gameBrief.title,
      });
      await saveProjectRecord(snap);
    });

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(persistedWrites.length, 1);
    assert.equal(persistedWrites[0].projectId, projB.projectId);
    assert.equal(persistedWrites[0].ownerProfileId, studentB.profileId);

    const storedA = await getProjectRecord(projA.projectId);
    const storedB = await getProjectRecord(projB.projectId);
    assert.equal(storedA?.gameBrief.title, 'Исходное имя А');
    assert.equal(storedB?.gameBrief.title, 'Обновлённая игра Софии');
    coordinator.dispose();
  } finally {
    setMemoryStoreForTests(null);
  }
});

test('Test 3: ZIP import binds to target profile without cross-profile overwrite & Profile Backup ZIP restores cleanly', async () => {
  const dbSnapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(dbSnapshot);

  try {
    const studentA = createStudentProfile('Егор', 'Смирнов', { badgeId: 'B-01' });
    const studentB = createStudentProfile('Милана', 'Котова', { badgeId: 'B-04' });
    await saveProfileRecord(studentA);
    await saveProfileRecord(studentB);

    const projA = createNewProject(studentA.firstName, studentA.lastName, {
      ownerProfileId: studentA.profileId,
      badgeId: studentA.badgeId,
    });
    projA.gameBrief.title = 'Замок Егора';
    await saveAssetBlob(
      projA.projectId,
      'hero-img-1',
      new Blob(['png-bytes'], { type: 'image/png' }),
      'hero.png',
    );
    projA.assets.push({
      assetId: 'hero-img-1',
      purpose: 'character',
      label: 'Герой',
      fileName: 'hero.png',
      mimeType: 'image/png',
      size: 9,
      createdAt: new Date().toISOString(),
    });
    await saveProjectRecord(projA, { updateActivePointer: true });

    // Export single-project ZIP from Student A
    const projectZipExport = await buildProjectZipBlob(projA);
    const projectZipFile = makeZipFile(projectZipExport.blob, projectZipExport.fileName);

    // Inspect while Student B is active -> detects 'other-profile' conflict
    const previewForB = await inspectProjectZip(projectZipFile, studentB.profileId);
    assert.equal(previewForB.conflictType, 'other-profile');
    assert.equal(previewForB.alreadyExistsLocally, true);

    // Even if caller passes 'replace', commitImportedProject refuses to overwrite A's projectId and allocates fresh ID for B
    const importedIntoB = await commitImportedProject(previewForB, 'replace', studentB);
    assert.notEqual(importedIntoB.projectId, projA.projectId);
    assert.equal(importedIntoB.ownerProfileId, studentB.profileId);
    assert.equal(importedIntoB.studentDisplayName, studentB.displayName);

    // Student A's original project & blobs stay untouched
    const originalA = await getProjectRecord(projA.projectId);
    assert.equal(originalA?.ownerProfileId, studentA.profileId);
    assert.equal(originalA?.gameBrief.title, 'Замок Егора');

    // Importing a ZIP matching B's own projectId detects 'same-profile' and updates cleanly
    const bZipExport = await buildProjectZipBlob(importedIntoB);
    const repeatPreviewForB = await inspectProjectZip(
      makeZipFile(bZipExport.blob, bZipExport.fileName),
      studentB.profileId,
    );
    assert.equal(repeatPreviewForB.conflictType, 'same-profile');
    const updatedB = await commitImportedProject(repeatPreviewForB, 'replace', studentB);
    assert.equal(updatedB.projectId, importedIntoB.projectId);
    assert.equal(updatedB.ownerProfileId, studentB.profileId);
    const blobsForB = await getAllProjectBlobs(updatedB.projectId);
    assert.equal(blobsForB.length, 1);

    // Full Profile Backup ZIP cannot be imported as a single project, and restores via inspectProfileBackupZip
    const profileBackupExport = await buildProfileBackupZipBlob(studentA, [projA]);
    const profileBackupFile = makeZipFile(profileBackupExport.blob, profileBackupExport.fileName);
    await assert.rejects(() => inspectProjectZip(profileBackupFile, studentB.profileId), /бэкапом профиля/);

    const backupPreview = await inspectProfileBackupZip(profileBackupFile);
    assert.equal(backupPreview.profile.profileId, studentA.profileId);
    assert.equal(backupPreview.projects.length, 1);
    const restoredCopy = await commitProfileBackupRestore(backupPreview, 'copy');
    assert.notEqual(restoredCopy.profile.profileId, studentA.profileId);
    assert.equal(restoredCopy.projects[0].ownerProfileId, restoredCopy.profile.profileId);
    assert.notEqual(restoredCopy.projects[0].projectId, projA.projectId);
  } finally {
    setMemoryStoreForTests(null);
  }
});

test('Test 4: Permanent single-profile deletion removes target profile, owned projects & blobs while preserving others', async () => {
  const dbSnapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(dbSnapshot);

  try {
    const studentA = createStudentProfile('Артём', 'Волков', { badgeId: 'B-01' });
    const studentB = createStudentProfile('Дарья', 'Соколова', { badgeId: 'B-02' });
    await saveProfileRecord(studentA);
    await saveProfileRecord(studentB);

    const projA = createNewProject(studentA.firstName, studentA.lastName, {
      ownerProfileId: studentA.profileId,
    });
    const projB = createNewProject(studentB.firstName, studentB.lastName, {
      ownerProfileId: studentB.profileId,
    });

    await saveProjectRecord(projA, { updateActivePointer: true });
    await saveProjectRecord(projB, { updateActivePointer: true });
    await saveAssetBlob(projA.projectId, 'a-blob', new Blob(['aaa']), 'a.png');
    await saveAssetBlob(projB.projectId, 'b-blob', new Blob(['bbb']), 'b.png');
    await saveFigmaBackup(projA.projectId, new Blob(['fig-a']), 'a.fig');
    await saveFigmaBackup(projB.projectId, new Blob(['fig-b']), 'b.fig');
    await setActiveProfileId(studentA.profileId);

    const deletion = await deleteProfileAndAllData(studentA.profileId);
    assert.equal(deletion.deletedProfileId, studentA.profileId);
    assert.deepEqual(deletion.deletedProjectIds, [projA.projectId]);

    // Simulate browser reload
    setMemoryStoreForTests(dbSnapshot);

    assert.equal(await getProfileRecord(studentA.profileId), undefined);
    assert.equal(await getProjectRecord(projA.projectId), undefined);
    assert.equal((await getAllProjectBlobs(projA.projectId)).length, 0);
    assert.equal(await getFigmaBackup(projA.projectId), undefined);

    // Student B and all their projects & blobs remain 100% intact
    assert.equal((await getProfileRecord(studentB.profileId))?.displayName, studentB.displayName);
    assert.equal((await getProjectRecord(projB.projectId))?.ownerProfileId, studentB.profileId);
    assert.equal((await getAllProjectBlobs(projB.projectId)).length, 1);
    assert.ok(await getFigmaBackup(projB.projectId));
  } finally {
    setMemoryStoreForTests(null);
  }
});

test('Test 5: Idempotent legacy migration backs up DB, quarantines unowned projects, and allows Mentor recovery', async () => {
  const dbSnapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(dbSnapshot);

  try {
    const existingStudent = createStudentProfile('Кира', 'Громова', { badgeId: 'B-05' });
    await saveProfileRecord(existingStudent);

    // Seed an already-owned project plus two legacy v1 projects without ownerProfileId
    const ownedProj = createNewProject('Кира', 'Громова', {
      ownerProfileId: existingStudent.profileId,
    });
    const legacy1 = createNewProject('Тимур', 'Легаси');
    delete (legacy1 as { ownerProfileId?: string }).ownerProfileId;
    const legacy2 = createNewProject('Оля', 'Легаси');
    delete (legacy2 as { ownerProfileId?: string }).ownerProfileId;

    await saveProjectRecord(ownedProj);
    await saveProjectRecord(legacy1);
    await saveProjectRecord(legacy2);
    await setActiveProjectId(legacy1.projectId);

    const firstMigration = await runLegacyProfileMigration();
    assert.equal(firstMigration.ran, true);
    assert.ok(firstMigration.backupId);
    assert.equal(firstMigration.unassignedCount, 2);
    assert.equal(firstMigration.preservedOwnedCount, 1);

    // Full migration backup snapshot was saved before moving unowned projects
    const backups = await listMigrationBackups();
    assert.equal(backups.length, 1);
    assert.equal(backups[0].projectCount, 3);
    assert.equal(backups[0].activeProjectIdBefore, legacy1.projectId);

    // Legacy projects were NOT dumped into existingStudent's profile — they sit safely in UNASSIGNED
    assert.deepEqual(
      (await listProjectsByProfile(existingStudent.profileId)).map((p) => p.projectId),
      [ownedProj.projectId],
    );
    const unassigned = await listUnassignedProjects();
    assert.equal(unassigned.length, 2);
    assert.ok(unassigned.every((p) => p.ownerProfileId === UNASSIGNED_PROFILE_ID));

    // Running migration again is strictly idempotent
    const secondMigration = await runLegacyProfileMigration();
    assert.equal(secondMigration.ran, false);
    assert.equal((await listMigrationBackups()).length, 1);

    // Mentor assigns legacy1 to a newly created student profile for Timur
    const timurProfile = createStudentProfile('Тимур', 'Легаси', { badgeId: 'B-02' });
    await saveProfileRecord(timurProfile);
    await assignProjectToProfile(legacy1.projectId, timurProfile.profileId);

    assert.deepEqual(
      (await listProjectsByProfile(timurProfile.profileId)).map((p) => p.projectId),
      [legacy1.projectId],
    );
    assert.deepEqual(
      (await listUnassignedProjects()).map((p) => p.projectId),
      [legacy2.projectId],
    );

    const countMap = countProjectsByProfileMap(await listProjectRecords());
    assert.equal(countMap[existingStudent.profileId], 1);
    assert.equal(countMap[timurProfile.profileId], 1);
    assert.equal(countMap[UNASSIGNED_PROFILE_ID], undefined);
  } finally {
    setMemoryStoreForTests(null);
  }
});

test('Test 6: Level Editor responsive layout, persisted palette & non-plaintext Mentor PIN contracts', () => {
  const editorSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/TilemapEditor.tsx'),
    'utf8',
  );
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const studioSrc = fs.readFileSync(path.resolve('src/components/studio/StudioDashboard.tsx'), 'utf8');
  const portfolioSrc = fs.readFileSync(path.resolve('src/components/studio/PortfolioView.tsx'), 'utf8');
  const mgmtSrc = fs.readFileSync(
    path.resolve('src/components/registration/ProfileManagementModal.tsx'),
    'utf8',
  );

  // Level Editor responsive layout & zero overlap contracts
  for (const token of [
    'renderia_editor_palette_width_v1',
    'renderia_editor_palette_collapsed_v1',
    'data-testid="sidebar-resize-handle"',
    'data-testid="toggle-palette-btn"',
    'data-testid="editor-more-btn"',
    'data-testid="editor-status-bar"',
    'fitModeRef',
    'relative m-auto shrink-0 rounded-xl overflow-hidden',
    'break-words w-full',
  ]) {
    assert.equal(editorSrc.includes(token), true, `TilemapEditor missing UX contract ${token}`);
  }

  // Palette cards no longer squeeze labels with CSS truncate on item titles
  const cardIdx = editorSrc.indexOf('data-testid={`palette-item-${item.ref}`}');
  assert.ok(cardIdx > 0);
  const cardSlice = editorSrc.slice(cardIdx, cardIdx + 1700);
  assert.equal(cardSlice.includes('truncate'), false, 'Palette cards must wrap titles without truncate');

  // Strict profile isolation wiring in App, Studio, Portfolio, and Management Modal
  assert.equal(appSrc.includes('filterProjectsOwnedByProfile'), true);
  assert.equal(appSrc.includes('createAutosaveCoordinator'), true);
  assert.equal(appSrc.includes('runLegacyProfileMigration'), true);
  assert.equal(appSrc.includes('data-testid="active-profile-indicator"'), true);
  assert.equal(studioSrc.includes('item.ownerProfileId === project.ownerProfileId'), true);
  assert.equal(portfolioSrc.includes('item.ownerProfileId === project.ownerProfileId'), true);
  assert.equal(
    mgmtSrc.includes('Другие профили и их проекты останутся без изменений.'),
    true,
  );

  // Non-plaintext salted SHA-256 Mentor PIN verification
  const localStorage = createMemoryLocalStorage();
  assert.equal(hasCustomMentorPin(localStorage), false);
  assert.equal(verifyMentorPinAttempt(DEFAULT_MENTOR_PIN, Date.now(), localStorage).ok, true);
  assert.equal(setStoredMentorPin('8391', localStorage).ok, true);
  assert.equal(hasCustomMentorPin(localStorage), true);
  assert.equal(verifyMentorPinAttempt('8391', Date.now(), localStorage).ok, true);
  assert.equal(verifyMentorPinAttempt(DEFAULT_MENTOR_PIN, Date.now(), localStorage).ok, false);
  const rawStored = localStorage.getItem('renderia_mentor_pin_hash_v2') ?? '';
  assert.ok(rawStored.includes('"v":2'));
  assert.equal(rawStored.includes('8391'), false);
});

test('Test 7: Deleting unwanted projects from Studio removes only owned data and keeps active session consistent', async () => {
  const dbSnapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(dbSnapshot);

  try {
    const studentA = createStudentProfile('Влад', 'Соколов', { badgeId: 'V-11' });
    const studentB = createStudentProfile('Маша', 'Орлова', { badgeId: 'M-22' });
    await saveProfileRecord(studentA);
    await saveProfileRecord(studentB);

    const projA1 = createNewProject('Влад', 'Соколов', {
      ownerProfileId: studentA.profileId,
      badgeId: studentA.badgeId,
    });
    projA1.gameBrief.title = 'Догони меня кирпич';
    projA1.updatedAt = '2026-04-02T10:00:00.000Z';

    const projA2 = createNewProject('Влад', 'Соколов', {
      ownerProfileId: studentA.profileId,
      badgeId: studentA.badgeId,
    });
    projA2.gameBrief.title = 'Черновик 2';
    projA2.updatedAt = '2026-04-03T10:00:00.000Z';

    const projB1 = createNewProject('Маша', 'Орлова', {
      ownerProfileId: studentB.profileId,
      badgeId: studentB.badgeId,
    });
    projB1.gameBrief.title = 'Гремучий лес';
    projB1.updatedAt = '2026-04-04T10:00:00.000Z';

    await saveProjectRecord(projA1, { updateActivePointer: false });
    await saveProjectRecord(projA2, { updateActivePointer: false });
    await saveProjectRecord(projB1, { updateActivePointer: false });
    await saveAssetBlob(
      projA2.projectId,
      'hero',
      new Blob(['a2-hero'], { type: 'text/plain' }),
      'a2-hero.txt',
    );
    await saveAssetBlob(
      projB1.projectId,
      'hero',
      new Blob(['b1-hero'], { type: 'text/plain' }),
      'b1-hero.txt',
    );
    await saveFigmaBackup(
      projA2.projectId,
      new Blob(['{"title":"A2"}'], { type: 'application/json' }),
      'backup.fig',
    );

    const profileAWithPointer = { ...studentA, activeProjectId: projA1.projectId };
    await saveProfileRecord(profileAWithPointer);

    // 1. Cross-profile protection: Student A cannot delete Student B's project
    await assert.rejects(
      () => deleteOwnedProjectInProfile(profileAWithPointer, projB1.projectId, projA1.projectId),
      /Нельзя удалить проект другого ученика/,
    );
    assert.ok(await getProjectRecord(projB1.projectId));
    assert.equal((await getAllProjectBlobs(projB1.projectId)).length, 1);

    // 2. Delete non-active extra project (projA2) -> keeps projA1 active, cleans projA2 blobs/backups
    const res1 = await deleteOwnedProjectInProfile(profileAWithPointer, projA2.projectId, projA1.projectId);
    assert.equal(res1.createdFallbackStarter, false);
    assert.equal(res1.nextActiveProject.projectId, projA1.projectId);
    assert.equal(res1.remainingProjects.length, 1);
    assert.equal(await getProjectRecord(projA2.projectId), undefined);
    assert.equal((await getAllProjectBlobs(projA2.projectId)).length, 0);
    assert.equal(await getFigmaBackup(projA2.projectId), undefined);
    assert.ok(await getProjectRecord(projB1.projectId));

    // 3. Add another project (projA3), make projA1 active, and delete the currently active project (projA1)
    const projA3 = createNewProject('Влад', 'Соколов', {
      ownerProfileId: studentA.profileId,
      badgeId: studentA.badgeId,
    });
    projA3.gameBrief.title = 'Запасной уровень';
    await saveProjectRecord(projA3, { updateActivePointer: false });

    const res2 = await deleteOwnedProjectInProfile(res1.updatedProfile, projA1.projectId, projA1.projectId);
    assert.equal(res2.createdFallbackStarter, false);
    assert.equal(res2.nextActiveProject.projectId, projA3.projectId);
    assert.equal(res2.updatedProfile.activeProjectId, projA3.projectId);
    assert.equal((await listProjectsByProfile(studentA.profileId)).length, 1);

    // 4. Delete the last remaining project -> provisions fresh blank starter owned by studentA
    const res3 = await deleteOwnedProjectInProfile(res2.updatedProfile, projA3.projectId, projA3.projectId);
    assert.equal(res3.createdFallbackStarter, true);
    assert.equal(res3.remainingProjects.length, 1);
    assert.notEqual(res3.nextActiveProject.projectId, projA3.projectId);
    assert.equal(res3.nextActiveProject.ownerProfileId, studentA.profileId);
    assert.equal(res3.updatedProfile.activeProjectId, res3.nextActiveProject.projectId);
    assert.ok(await getProjectRecord(projB1.projectId));

    // 5. Studio UI & App handler contracts
    const root = process.cwd();
    const studioSrc = fs.readFileSync(path.join(root, 'src/components/studio/StudioDashboard.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    assert.equal(studioSrc.includes('studio-delete-btn-'), true);
    assert.equal(studioSrc.includes('delete-studio-project-modal'), true);
    assert.equal(studioSrc.includes('confirm-delete-studio-project-btn'), true);
    assert.equal(appSrc.includes('handleDeleteStudioProject'), true);
    assert.equal(appSrc.includes('onDeleteProject='), true);
  } finally {
    setMemoryStoreForTests(null);
  }
});

