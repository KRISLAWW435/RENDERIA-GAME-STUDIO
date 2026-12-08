import {
  UNASSIGNED_PROFILE_ID,
  type LegacyMigrationBackupRecord,
  type Project,
  type StudentProfile,
} from '../types/project';
import {
  getActiveProfileId,
  getActiveProjectId,
  getAppMetaValue,
  getProfileRecord,
  listProfileRecords,
  listProjectRecords,
  saveMigrationBackup,
  saveProfileRecord,
  saveProjectRecord,
  setActiveProfileId,
  setActiveProjectId,
  setAppMetaValue,
} from './indexeddb';

const MIGRATION_META_KEY = 'profileIsolationMigrationV2';

export interface ProfileMigrationMeta {
  done: boolean;
  migratedAt: string;
  backupId: string | null;
  unassignedCount: number;
  preservedOwnedCount: number;
}

export interface ProfileMigrationResult {
  ran: boolean;
  backupId: string | null;
  unassignedCount: number;
  preservedOwnedCount: number;
}

/**
 * Idempotent safe migration from legacy flat projects DB (v1) to profile-isolated DB (v2).
 * 1. Creates a full backup snapshot BEFORE mutating any legacy projects.
 * 2. Preserves projects that already have a valid ownerProfileId matching an existing profile.
 * 3. Moves legacy projects without reliable ownerProfileId provenance into UNASSIGNED_PROFILE_ID
 *    so they are never lost and never mixed/auto-assigned to another child's profile.
 */
export async function runLegacyProfileMigration(): Promise<ProfileMigrationResult> {
  const existingMeta = await getAppMetaValue<ProfileMigrationMeta>(MIGRATION_META_KEY);
  const [allProjects, allProfiles, legacyActiveProjectId] = await Promise.all([
    listProjectRecords(),
    listProfileRecords(),
    getActiveProjectId(),
  ]);

  const profileIds = new Set(allProfiles.map((p) => p.profileId));
  const legacyProjectsNeedingAssignment = allProjects.filter(
    (p) =>
      p.ownerProfileId !== UNASSIGNED_PROFILE_ID &&
      (!p.ownerProfileId || !profileIds.has(p.ownerProfileId)),
  );

  // Even if migration ran before, ensure any newly injected unowned legacy projects get quarantined safely
  if (existingMeta?.done && legacyProjectsNeedingAssignment.length === 0) {
    return {
      ran: false,
      backupId: existingMeta.backupId,
      unassignedCount: allProjects.filter((p) => p.ownerProfileId === UNASSIGNED_PROFILE_ID).length,
      preservedOwnedCount: allProjects.filter(
        (p) => p.ownerProfileId && profileIds.has(p.ownerProfileId),
      ).length,
    };
  }

  let backupId: string | null = existingMeta?.backupId ?? null;
  if (allProjects.length > 0 && (!existingMeta || legacyProjectsNeedingAssignment.length > 0)) {
    backupId = `migration-v2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const backup: LegacyMigrationBackupRecord = {
      backupId,
      createdAt: new Date().toISOString(),
      schemaVersionFrom: allProjects.reduce(
        (max, p) => Math.max(max, p.schemaVersion || 1),
        1,
      ),
      projectCount: allProjects.length,
      activeProjectIdBefore: legacyActiveProjectId,
      projects: allProjects,
    };
    await saveMigrationBackup(backup);
  }

  let unassignedCount = 0;
  let preservedOwnedCount = 0;

  for (const proj of allProjects) {
    if (proj.ownerProfileId && profileIds.has(proj.ownerProfileId)) {
      preservedOwnedCount += 1;
      continue;
    }
    if (proj.ownerProfileId === UNASSIGNED_PROFILE_ID) {
      unassignedCount += 1;
      continue;
    }
    // Legacy project without reliable profile provenance: quarantine to unassigned for Mentor recovery
    const quarantined: Project = {
      ...proj,
      ownerProfileId: UNASSIGNED_PROFILE_ID,
    };
    await saveProjectRecord(quarantined, { updateActivePointer: false });
    unassignedCount += 1;
  }

  // Clear legacy global activeProjectId so boot won't open an unowned project into a random session
  const activeProfileId = await getActiveProfileId();
  if (!activeProfileId && legacyActiveProjectId) {
    await setActiveProjectId(null);
  }

  await setAppMetaValue<ProfileMigrationMeta>(MIGRATION_META_KEY, {
    done: true,
    migratedAt: new Date().toISOString(),
    backupId,
    unassignedCount,
    preservedOwnedCount,
  });

  return {
    ran: true,
    backupId,
    unassignedCount,
    preservedOwnedCount,
  };
}

/**
 * Mentor recovery action: explicitly assigns an unassigned (or selected) project
 * to a specific student profile ID without touching any other profile's records.
 */
export async function assignProjectToProfile(
  projectId: string,
  targetProfileId: string,
): Promise<{ project: Project; profile: StudentProfile }> {
  const allProjects = await listProjectRecords();
  const targetProject = allProjects.find((p) => p.projectId === projectId);
  if (!targetProject) {
    throw new Error('Проект не найден в хранилище.');
  }
  const targetProfile = await getProfileRecord(targetProfileId);
  if (!targetProfile) {
    throw new Error('Выбранный профиль ученика не найден.');
  }

  const now = new Date().toISOString();
  const updatedProject: Project = {
    ...targetProject,
    ownerProfileId: targetProfile.profileId,
    studentFirstName: targetProfile.firstName,
    studentLastName: targetProfile.lastName,
    studentDisplayName: targetProfile.displayName,
    badgeId: targetProfile.badgeId,
    updatedAt: now,
  };
  await saveProjectRecord(updatedProject, { updateActivePointer: false });

  const updatedProfile: StudentProfile = {
    ...targetProfile,
    activeProjectId: targetProfile.activeProjectId || updatedProject.projectId,
    updatedAt: now,
  };
  await saveProfileRecord(updatedProfile);

  return {
    project: updatedProject,
    profile: updatedProfile,
  };
}

/**
 * Computes live stats per profile purely from owned projects (strictly ownerProfileId === profileId).
 */
export function countProjectsByProfileMap(projects: Project[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const p of projects) {
    if (!p.ownerProfileId || p.ownerProfileId === UNASSIGNED_PROFILE_ID) continue;
    counts[p.ownerProfileId] = (counts[p.ownerProfileId] ?? 0) + 1;
  }
  return counts;
}

export async function switchActiveProfilePointer(profileId: string | null): Promise<void> {
  await setActiveProfileId(profileId);
}
