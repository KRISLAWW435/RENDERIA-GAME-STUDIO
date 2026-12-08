import type { Project, StudentProfile } from '../types/project';
import { dedupeAndSortProjects } from '../utils/projectStatus';
import {
  deleteProjectRecord,
  getProjectRecord,
  listProjectsByProfile,
  saveProfileRecord,
  saveProjectRecord,
} from './indexeddb';
import { createNewProject } from './projectFactory';

export interface AutosaveGuardResult {
  saved: boolean;
  skippedReason?: 'stale_epoch' | 'profile_mismatch' | 'unowned_project';
}

export interface AutosaveCoordinator {
  getEpoch: () => number;
  getActiveProfileId: () => string | null;
  setActiveProfile: (profileId: string | null) => number;
  schedule: (
    project: Project,
    delayMs: number,
    persistFn: (project: Project) => Promise<void>,
    onAfterPersist?: (project: Project) => void,
    onError?: (err: unknown) => void,
  ) => void;
  flushOrCancelOnSwitch: (
    pendingProject: Project | null,
    expectedProfileId: string | null,
    persistFn: (project: Project) => Promise<void>,
  ) => Promise<void>;
  cancelPending: () => void;
  dispose: () => void;
}

/**
 * Prevents debounced or in-flight autosaves from Student A writing after switching
 * to Student B or overwriting another profile's state.
 */
export function createAutosaveCoordinator(initialProfileId: string | null = null): AutosaveCoordinator {
  let epoch = 1;
  let activeProfileId: string | null = initialProfileId;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const canCommit = (capturedEpoch: number, capturedProfileId: string | null, proj: Project): boolean => {
    if (capturedEpoch !== epoch) return false;
    if (!activeProfileId || activeProfileId !== capturedProfileId) return false;
    if (!proj.ownerProfileId || proj.ownerProfileId !== activeProfileId) return false;
    return true;
  };

  return {
    getEpoch: () => epoch,
    getActiveProfileId: () => activeProfileId,
    setActiveProfile: (profileId: string | null) => {
      clearTimer();
      epoch += 1;
      activeProfileId = profileId;
      return epoch;
    },
    schedule: (project, delayMs, persistFn, onAfterPersist, onError) => {
      clearTimer();
      const capturedEpoch = epoch;
      const capturedProfileId = activeProfileId;
      const snapshot = project;
      timerId = setTimeout(async () => {
        timerId = null;
        if (!canCommit(capturedEpoch, capturedProfileId, snapshot)) {
          return;
        }
        try {
          await persistFn(snapshot);
          if (canCommit(capturedEpoch, capturedProfileId, snapshot)) {
            onAfterPersist?.(snapshot);
          }
        } catch (err) {
          if (capturedEpoch === epoch && activeProfileId === capturedProfileId) {
            onError?.(err);
          }
        }
      }, delayMs);
    },
    flushOrCancelOnSwitch: async (pendingProject, expectedProfileId, persistFn) => {
      clearTimer();
      const capturedEpoch = epoch;
      if (
        pendingProject &&
        expectedProfileId &&
        activeProfileId === expectedProfileId &&
        pendingProject.ownerProfileId === expectedProfileId
      ) {
        try {
          await persistFn(pendingProject);
        } catch {
          // ignore best-effort flush error before switching
        }
      }
      if (capturedEpoch === epoch) {
        epoch += 1;
      }
    },
    cancelPending: () => {
      clearTimer();
      epoch += 1;
    },
    dispose: () => {
      clearTimer();
      epoch += 1;
    },
  };
}

/**
 * Strictly filters projects to ONLY those owned by the specified profileId.
 */
export function filterProjectsOwnedByProfile(
  projects: Project[],
  profileId: string | null | undefined,
): Project[] {
  if (!profileId) return [];
  return projects.filter((p) => p && p.ownerProfileId === profileId);
}

export interface DeleteOwnedProjectResult {
  deletedProjectId: string;
  remainingProjects: Project[];
  nextActiveProject: Project;
  updatedProfile: StudentProfile;
  createdFallbackStarter: boolean;
}

/**
 * Safely deletes a single project belonging strictly to `profile.profileId`, cleans up
 * all of its IndexedDB blobs / Figma backups, and resolves the next active project
 * for the student (creating a clean starter project only if none remain).
 */
export async function deleteOwnedProjectInProfile(
  profile: StudentProfile,
  targetProjectId: string,
  currentOpenProjectId?: string | null,
): Promise<DeleteOwnedProjectResult> {
  const existing = await getProjectRecord(targetProjectId);
  if (existing && existing.ownerProfileId !== profile.profileId) {
    throw new Error('Нельзя удалить проект другого ученика.');
  }

  await deleteProjectRecord(targetProjectId);

  let remaining = dedupeAndSortProjects(await listProjectsByProfile(profile.profileId)).filter(
    (p) => p.projectId !== targetProjectId,
  );
  let createdFallbackStarter = false;

  if (remaining.length === 0) {
    const starter = createNewProject(profile.firstName, profile.lastName, {
      ownerProfileId: profile.profileId,
      badgeId: profile.badgeId,
    });
    await saveProjectRecord(starter, { updateActivePointer: false });
    remaining = [starter];
    createdFallbackStarter = true;
  }

  const keepCurrentId =
    currentOpenProjectId && currentOpenProjectId !== targetProjectId
      ? remaining.find((p) => p.projectId === currentOpenProjectId)
      : undefined;
  const keepProfilePointer =
    profile.activeProjectId && profile.activeProjectId !== targetProjectId
      ? remaining.find((p) => p.projectId === profile.activeProjectId)
      : undefined;

  const nextActiveProject = keepCurrentId ?? keepProfilePointer ?? remaining[0];
  const updatedProfile: StudentProfile =
    profile.activeProjectId === nextActiveProject.projectId
      ? profile
      : {
          ...profile,
          activeProjectId: nextActiveProject.projectId,
          updatedAt: new Date().toISOString(),
        };

  if (updatedProfile !== profile) {
    await saveProfileRecord(updatedProfile);
  }

  return {
    deletedProjectId: targetProjectId,
    remainingProjects: remaining,
    nextActiveProject,
    updatedProfile,
    createdFallbackStarter,
  };
}

