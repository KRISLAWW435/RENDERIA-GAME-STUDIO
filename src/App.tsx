import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Briefcase,
  CheckCircle2,
  Compass,
  Download,
  Home,
  LogOut,
  Maximize2,
  Menu,
  Minimize2,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { studioAudio } from './audio/audioEngine';
import { SpriteImage } from './components/common/SpriteImage';
import { DirectorPanel } from './components/director/DirectorPanel';
import { GameBuilderView } from './components/game-builder/GameBuilderView';
import { MissionRunner } from './components/mission-runner/MissionRunner';
import { ZipImportModal } from './components/project-transfer/ZipImportModal';
import { RegistrationScreen } from './components/registration/RegistrationScreen';
import { AchievementWallView } from './components/rewards/AchievementWallView';
import { PortfolioView } from './components/studio/PortfolioView';
import { StandaloneGamePlayer } from './components/studio/StandaloneGamePlayer';
import { StudioDashboard } from './components/studio/StudioDashboard';
import { getMissionById } from './data/missionsCatalog';
import { getStartScreenStageMeta, resolveDefaultActiveStage } from './data/startScreenStages';
import {
  getActiveProfileId,
  getAllProjectBlobs,
  getProfileRecord,
  getProjectRecord,
  listProfileRecords,
  listProjectRecords,
  listProjectsByProfile,
  saveProfileRecord,
  saveProjectRecord,
  setActiveProfileId,
} from './storage/indexeddb';
import {
  countProjectsByProfileMap,
  runLegacyProfileMigration,
} from './storage/profileMigration';
import {
  createAutosaveCoordinator,
  deleteOwnedProjectInProfile,
  filterProjectsOwnedByProfile,
} from './storage/profileSession';
import {
  CURRENT_SCHEMA_VERSION,
  createNewProject,
  createStudentProfile,
  isMissionUnlocked,
  migrateProjectV2ToV3,
  normalizeLoadedProject,
} from './storage/projectFactory';
import { getNormalizedLesson2QuestState } from './utils/lesson2MarkQuests';
import { buildProjectZipBlob, triggerBlobDownload } from './storage/zipExport';
import {
  UNASSIGNED_PROFILE_ID,
  type AppSection,
  type BuilderSection,
  type MarkEmotion,
  type Project,
  type SaveStatus,
  type StudentProfile,
} from './types/project';
import {
  dedupeAndSortProjects,
  hasPlatformerWorkspace,
  isLesson2Completed,
  upsertProjectRecordInList,
} from './utils/projectStatus';
import { soundFx } from './utils/soundFx';
import {
  evaluateFourMotionsReadiness,
  evaluateStepRequirements,
} from './utils/stepGating';

async function ensureProjectV3(raw: Project): Promise<Project> {
  if (raw.runnerGame && (raw.schemaVersion ?? 1) >= 2) {
    const normalized = normalizeLoadedProject(raw);
    if ((raw.schemaVersion ?? 1) < CURRENT_SCHEMA_VERSION) {
      await saveProjectRecord(normalized, { updateActivePointer: false });
    }
    return normalized;
  }
  const migrated = normalizeLoadedProject(
    migrateProjectV2ToV3(raw as unknown as Record<string, unknown>),
  );
  await saveProjectRecord(migrated, { updateActivePointer: false });
  return migrated;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [profiles, setProfiles] = useState<StudentProfile[]>([]);
  const [projectCounts, setProjectCounts] = useState<Record<string, number>>({});
  const [unassignedProjects, setUnassignedProjects] = useState<Project[]>([]);
  const [activeProfile, setActiveProfile] = useState<StudentProfile | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [profileProjects, setProfileProjects] = useState<Project[]>([]);

  const [section, setSection] = useState<AppSection>('studio');
  const [builderSection, setBuilderSection] = useState<BuilderSection>('start-screen');
  const [builderReturnContext, setBuilderReturnContext] = useState<{
    missionId: string;
    stepId: string;
  } | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [zipModalOpen, setZipModalOpen] = useState(false);
  const [muted, setMuted] = useState(() => soundFx.isMuted());
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pendingExitSection, setPendingExitSection] = useState<AppSection | null>(null);
  const [switchProfileConfirmOpen, setSwitchProfileConfirmOpen] = useState(false);
  const [portfolioSelectedWorkId, setPortfolioSelectedWorkId] = useState<string | null>(null);
  const [standalonePlay, setStandalonePlay] = useState<{
    project: Project;
    returnSection: AppSection;
    returnWorkId?: string | null;
  } | null>(null);

  const autosaveRef = useRef(createAutosaveCoordinator(null));
  const needsPersistRef = useRef(false);
  const latestProjectRef = useRef<Project | null>(null);
  const activeProfileRef = useRef<StudentProfile | null>(null);

  useEffect(() => {
    latestProjectRef.current = project;
  }, [project]);

  useEffect(() => {
    activeProfileRef.current = activeProfile;
  }, [activeProfile]);

  useEffect(() => {
    const coordinator = autosaveRef.current;
    return () => {
      coordinator.dispose();
    };
  }, []);

  useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  const isStandaloneOpen = Boolean(standalonePlay);
  const activeProfileId = activeProfile?.profileId ?? null;
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }, [section, isStandaloneOpen, activeProfileId]);

  const refreshHubState = useCallback(async () => {
    const [allProfiles, allProjects] = await Promise.all([
      listProfileRecords(),
      listProjectRecords(),
    ]);
    setProfiles(allProfiles);
    setProjectCounts(countProjectsByProfileMap(allProjects));
    setUnassignedProjects(
      dedupeAndSortProjects(
        allProjects.filter(
          (p) => !p.ownerProfileId || p.ownerProfileId === UNASSIGNED_PROFILE_ID,
        ),
      ),
    );
    return { allProfiles, allProjects };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await runLegacyProfileMigration();
        const [{ allProfiles, allProjects }, storedActiveProfileId] = await Promise.all([
          refreshHubState(),
          getActiveProfileId(),
        ]);
        if (!active) return;

        if (storedActiveProfileId) {
          const foundProfile = allProfiles.find((p) => p.profileId === storedActiveProfileId);
          if (foundProfile) {
            autosaveRef.current.setActiveProfile(foundProfile.profileId);
            const owned = dedupeAndSortProjects(
              filterProjectsOwnedByProfile(allProjects, foundProfile.profileId),
            );
            let targetRaw =
              owned.find((p) => p.projectId === foundProfile.activeProjectId) ?? owned[0];
            if (!targetRaw) {
              targetRaw = createNewProject(foundProfile.firstName, foundProfile.lastName, {
                ownerProfileId: foundProfile.profileId,
                badgeId: foundProfile.badgeId,
              });
              await saveProjectRecord(targetRaw, { updateActivePointer: true });
            }
            const normalized = await ensureProjectV3({
              ...targetRaw,
              ownerProfileId: foundProfile.profileId,
            });
            if (!active) return;
            const nextProfile: StudentProfile =
              foundProfile.activeProjectId === normalized.projectId
                ? foundProfile
                : {
                    ...foundProfile,
                    activeProjectId: normalized.projectId,
                    updatedAt: new Date().toISOString(),
                  };
            if (nextProfile !== foundProfile) {
              await saveProfileRecord(nextProfile);
            }
            setActiveProfile(nextProfile);
            setProfileProjects(upsertProjectRecordInList(owned, normalized));
            latestProjectRef.current = normalized;
            setProject(normalized);
          } else {
            await setActiveProfileId(null);
          }
        }
      } catch {
        // fallback cleanly to profile hub
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshHubState]);

  // Keep studioAudio synced with active project's audio config and custom audio blobs
  useEffect(() => {
    if (!project) {
      studioAudio.stopMusic();
      return;
    }
    let active = true;
    const urls: string[] = [];
    getAllProjectBlobs(project.projectId)
      .then((records) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const r of records) {
          if (r.mimeType.startsWith('audio/') || r.assetId.startsWith('audio-')) {
            const url = URL.createObjectURL(r.blob);
            urls.push(url);
            map[`blob:${r.assetId}`] = url;
          }
        }
        studioAudio.updateConfig(
          {
            ...project.runnerGame.audio,
            enabled: muted ? false : project.runnerGame.audio.enabled,
          },
          map,
        );
      })
      .catch(() => {
        studioAudio.updateConfig({
          ...project.runnerGame.audio,
          enabled: muted ? false : project.runnerGame.audio.enabled,
        });
      });

    return () => {
      active = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [project?.projectId, project?.runnerGame.audio, project?.assets.length, muted]);

  const persistProjectDebounced = useCallback((nextProject: Project) => {
    const profile = activeProfileRef.current;
    if (!profile || nextProject.ownerProfileId !== profile.profileId) {
      return;
    }
    setSaveStatus('saving');
    autosaveRef.current.schedule(
      nextProject,
      450,
      async (snapshot) => {
        await saveProjectRecord(snapshot, { updateActivePointer: true });
      },
      (savedSnap) => {
        setProfileProjects((prev) =>
          filterProjectsOwnedByProfile(
            upsertProjectRecordInList(prev, savedSnap),
            activeProfileRef.current?.profileId,
          ),
        );
        setSaveStatus('saved');
      },
      () => {
        setSaveStatus('error');
      },
    );
  }, []);

  useEffect(() => {
    if (!project || !needsPersistRef.current) return;
    needsPersistRef.current = false;
    persistProjectDebounced(project);
  }, [project, persistProjectDebounced]);

  const handleUpdateProject = useCallback((updater: (prev: Project) => Project) => {
    const currentProfile = activeProfileRef.current;
    needsPersistRef.current = true;
    if (latestProjectRef.current) {
      const updated = updater(latestProjectRef.current);
      const next: Project = {
        ...updated,
        ownerProfileId: updated.ownerProfileId || currentProfile?.profileId,
        updatedAt: new Date().toISOString(),
      };
      latestProjectRef.current = next;
      setProject(next);
      return;
    }
    setProject((prev) => {
      if (!prev) return prev;
      const updated = updater(prev);
      const next: Project = {
        ...updated,
        ownerProfileId: updated.ownerProfileId || currentProfile?.profileId,
        updatedAt: new Date().toISOString(),
      };
      latestProjectRef.current = next;
      return next;
    });
  }, []);

  const handleSaveProjectNow = useCallback(async () => {
    const target = latestProjectRef.current;
    const currentProfile = activeProfileRef.current;
    if (!target || !currentProfile || target.ownerProfileId !== currentProfile.profileId) return;
    autosaveRef.current.cancelPending();
    needsPersistRef.current = false;
    setSaveStatus('saving');
    try {
      await saveProjectRecord(target, { updateActivePointer: true });
      setProfileProjects((prev) =>
        filterProjectsOwnedByProfile(
          upsertProjectRecordInList(prev, target),
          currentProfile.profileId,
        ),
      );
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      throw err;
    }
  }, []);

  const openProjectInProfile = useCallback(
    async (profile: StudentProfile, rawProject: Project, ownedList: Project[]) => {
      const normalized = await ensureProjectV3({
        ...rawProject,
        ownerProfileId: profile.profileId,
        studentFirstName: profile.firstName,
        studentLastName: profile.lastName,
        studentDisplayName: profile.displayName,
        badgeId: profile.badgeId,
      });
      const updatedProfile: StudentProfile = {
        ...profile,
        activeProjectId: normalized.projectId,
        updatedAt: new Date().toISOString(),
      };
      await Promise.all([
        saveProjectRecord(normalized, { updateActivePointer: false }),
        saveProfileRecord(updatedProfile),
        setActiveProfileId(updatedProfile.profileId),
      ]);
      autosaveRef.current.setActiveProfile(updatedProfile.profileId);
      setActiveProfile(updatedProfile);
      latestProjectRef.current = normalized;
      setProject(normalized);
      setProfileProjects(
        filterProjectsOwnedByProfile(
          upsertProjectRecordInList(ownedList, normalized),
          updatedProfile.profileId,
        ),
      );
      setPortfolioSelectedWorkId(null);
      setBuilderReturnContext(null);
      setStandalonePlay(null);
      setSection('studio');
      setSaveStatus('saved');
      await refreshHubState();
    },
    [refreshHubState],
  );

  const handleCreateProfile = async (firstName: string, lastName: string) => {
    const newProfile = createStudentProfile(firstName, lastName);
    const freshProject = createNewProject(newProfile.firstName, newProfile.lastName, {
      ownerProfileId: newProfile.profileId,
      badgeId: newProfile.badgeId,
    });
    newProfile.activeProjectId = freshProject.projectId;
    await openProjectInProfile(newProfile, freshProject, []);
  };

  const handleCreateProfileForImport = async (
    firstName: string,
    lastName: string,
  ): Promise<StudentProfile> => {
    const profile = createStudentProfile(firstName, lastName);
    await saveProfileRecord(profile);
    await refreshHubState();
    return profile;
  };

  const handleSelectProfile = async (profileId: string) => {
    const foundProfile = await getProfileRecord(profileId);
    if (!foundProfile) return;

    // Protect against any pending autosave from a previously open session
    await autosaveRef.current.flushOrCancelOnSwitch(
      needsPersistRef.current ? latestProjectRef.current : null,
      activeProfileRef.current?.profileId ?? null,
      async (p) => saveProjectRecord(p, { updateActivePointer: true }),
    );
    needsPersistRef.current = false;

    const owned = dedupeAndSortProjects(await listProjectsByProfile(foundProfile.profileId));
    let target =
      owned.find((p) => p.projectId === foundProfile.activeProjectId) ?? owned[0];
    if (!target) {
      target = createNewProject(foundProfile.firstName, foundProfile.lastName, {
        ownerProfileId: foundProfile.profileId,
        badgeId: foundProfile.badgeId,
      });
    }
    await openProjectInProfile(foundProfile, target, owned);
  };

  const executeSwitchProfile = async () => {
    setSwitchProfileConfirmOpen(false);
    setNavDrawerOpen(false);
    soundFx.playClick();
    studioAudio.stopMusic();

    await autosaveRef.current.flushOrCancelOnSwitch(
      needsPersistRef.current ? latestProjectRef.current : null,
      activeProfileRef.current?.profileId ?? null,
      async (p) => saveProjectRecord(p, { updateActivePointer: true }),
    );
    needsPersistRef.current = false;
    autosaveRef.current.setActiveProfile(null);

    await setActiveProfileId(null);
    setStandalonePlay(null);
    setPortfolioSelectedWorkId(null);
    setBuilderReturnContext(null);
    latestProjectRef.current = null;
    setProject(null);
    setProfileProjects([]);
    setActiveProfile(null);
    await refreshHubState();
  };

  const handleSwitchProfile = async () => {
    if (!project) return;
    const hasWork =
      Boolean(project.gameBrief.title.trim()) ||
      Boolean(project.gameBrief.world.trim()) ||
      project.assets.length > 0 ||
      Object.keys(project.missions['mission-01']?.steps || {}).length > 1;
    const zipUpToDate =
      Boolean(project.lastZipExportAt) &&
      project.lastZipExportAt! >= project.updatedAt;

    if (hasWork && !zipUpToDate) {
      soundFx.playClick();
      setSwitchProfileConfirmOpen(true);
      return;
    }
    await executeSwitchProfile();
  };

  const handleProfileDeleted = (deletedId: string) => {
    if (activeProfileRef.current?.profileId === deletedId) {
      autosaveRef.current.setActiveProfile(null);
      needsPersistRef.current = false;
      latestProjectRef.current = null;
      setProject(null);
      setProfileProjects([]);
      setActiveProfile(null);
      setStandalonePlay(null);
      setPortfolioSelectedWorkId(null);
    }
    void refreshHubState();
  };

  const handleStartNewProjectSameStudent = async (gameTitle?: string) => {
    const profile = activeProfileRef.current;
    if (!profile) return;
    if (latestProjectRef.current && latestProjectRef.current.ownerProfileId === profile.profileId) {
      await handleSaveProjectNow().catch(() => {});
    }
    const baseFresh = createNewProject(profile.firstName, profile.lastName, {
      ownerProfileId: profile.profileId,
      badgeId: profile.badgeId,
    });
    const cleanTitle = gameTitle?.trim();
    const fresh: Project = cleanTitle
      ? {
          ...baseFresh,
          gameBrief: {
            ...baseFresh.gameBrief,
            title: cleanTitle,
          },
          runnerGame: {
            ...baseFresh.runnerGame,
            startScreen: {
              ...baseFresh.runnerGame.startScreen,
              title: cleanTitle,
            },
            poster: {
              ...baseFresh.runnerGame.poster,
              title: cleanTitle,
            },
          },
        }
      : baseFresh;
    await openProjectInProfile(profile, fresh, profileProjects);
  };

  const handleDeleteStudioProject = async (targetProjectId: string) => {
    const profile = activeProfileRef.current;
    if (!profile) return;
    const current = latestProjectRef.current ?? project;
    const deletingCurrent = Boolean(current && current.projectId === targetProjectId);

    if (deletingCurrent) {
      autosaveRef.current.cancelPending();
      needsPersistRef.current = false;
    }

    const res = await deleteOwnedProjectInProfile(
      profile,
      targetProjectId,
      current?.projectId ?? null,
    );

    if (portfolioSelectedWorkId === targetProjectId) {
      setPortfolioSelectedWorkId(null);
    }

    if (deletingCurrent || !current) {
      const normalizedNext = await ensureProjectV3({
        ...res.nextActiveProject,
        ownerProfileId: profile.profileId,
      });
      setActiveProfile(res.updatedProfile);
      latestProjectRef.current = normalizedNext;
      setProject(normalizedNext);
      setProfileProjects(
        filterProjectsOwnedByProfile(
          upsertProjectRecordInList(res.remainingProjects, normalizedNext),
          profile.profileId,
        ),
      );
      setSaveStatus('saved');
    } else {
      setActiveProfile(res.updatedProfile);
      setProfileProjects(
        filterProjectsOwnedByProfile(res.remainingProjects, profile.profileId),
      );
    }

    await refreshHubState();
    soundFx.playClick();
    setExportToast(
      res.createdFallbackStarter
        ? 'Проект удалён. Создан чистый стартовый проект.'
        : 'Лишний проект удалён из студии.',
    );
    setTimeout(() => setExportToast(null), 3500);
  };

  const handleExportZip = async () => {
    if (!project) return;
    try {
      const { blob, fileName, exportedAt } = await buildProjectZipBlob(project);
      triggerBlobDownload(blob, fileName);
      const updated = {
        ...project,
        lastZipExportAt: exportedAt,
        updatedAt: exportedAt,
      };
      latestProjectRef.current = updated;
      setProject(updated);
      await saveProjectRecord(updated, { updateActivePointer: true });
      setProfileProjects((prev) =>
        filterProjectsOwnedByProfile(
          upsertProjectRecordInList(prev, updated),
          activeProfileRef.current?.profileId,
        ),
      );
      soundFx.playSuccess();
      setExportToast(`Архив ${fileName} скачан!`);
      setTimeout(() => setExportToast(null), 3500);
    } catch {
      soundFx.playError();
      setExportToast('Не удалось сформировать ZIP-архив.');
      setTimeout(() => setExportToast(null), 3500);
    }
  };

  const toggleFullscreen = () => {
    soundFx.playClick();
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const handleOpenMission = (missionId: string) => {
    const current = latestProjectRef.current ?? project;
    if (current && !isMissionUnlocked(current, missionId)) return;
    const mission = getMissionById(missionId);
    if (mission.steps.length === 0) return;

    handleUpdateProject((prev) => {
      const existingProgress = prev.missions[missionId];
      const completedMission =
        existingProgress?.status === 'completed' ||
        (missionId === 'mission-02' && isLesson2Completed(prev));

      const firstUnfinished =
        mission.steps.find((s) => {
          const st = existingProgress?.steps?.[s.id]?.status;
          return st !== 'approved' && st !== 'self_checked';
        }) ?? mission.steps[0];

      let targetStepId: string;
      if (completedMission) {
        if (missionId === 'mission-02') {
          const keepCurrent =
            prev.activeMissionId === missionId &&
            mission.steps.some((s) => s.id === prev.activeStepId) &&
            prev.activeStepId !== 'm2-s1-intro' &&
            prev.activeStepId !== 'm2-s8-finish-play';
          targetStepId = keepCurrent
            ? prev.activeStepId
            : (mission.steps.find((s) => s.id === 'm2-s7-level-build')?.id ??
              mission.steps[mission.steps.length - 1].id);
        } else {
          const keepCurrent =
            prev.activeMissionId === missionId &&
            mission.steps.some((s) => s.id === prev.activeStepId);
          targetStepId = keepCurrent
            ? prev.activeStepId
            : mission.steps[mission.steps.length - 1].id;
        }
      } else {
        targetStepId =
          prev.activeMissionId === missionId &&
          mission.steps.some((s) => s.id === prev.activeStepId)
            ? prev.activeStepId
            : firstUnfinished.id;
      }

      return {
        ...prev,
        activeMissionId: missionId,
        activeStepId: targetStepId,
        missions: {
          ...prev.missions,
          [missionId]: existingProgress
            ? {
                ...existingProgress,
                status: completedMission ? 'completed' : existingProgress.status,
              }
            : {
                missionId,
                status: 'in_progress',
                steps: {},
              },
        },
      };
    });
    setSection('mission');
    setNavDrawerOpen(false);
  };

  const handleContinueCreating = () => {
    const current = latestProjectRef.current ?? project;
    if (!current) return;
    if (current.activeMissionId === 'mission-02') {
      handleUpdateProject((prev) => {
        const prevM2 = prev.missions['mission-02'] ?? {
          missionId: 'mission-02',
          status: 'completed' as const,
          steps: {},
        };
        const prevQ = getNormalizedLesson2QuestState(prev);
        return {
          ...prev,
          activeMissionId: 'mission-02',
          activeStepId: 'm2-s7-level-build',
          missions: {
            ...prev.missions,
            'mission-02': {
              ...prevM2,
              status: 'completed',
              completedAt: prevM2.completedAt || new Date().toISOString(),
              lesson2Quests: {
                ...prevQ,
                freeBuildUnlocked: true,
                freeBuildIntroShown: true,
              },
            },
          },
        };
      });
      setNavDrawerOpen(false);
      setSection('mission');
      return;
    }
    setBuilderSection(hasPlatformerWorkspace(current) ? 'levels' : 'start-screen');
    setBuilderReturnContext(null);
    setNavDrawerOpen(false);
    setSection('builder');
  };

  const handleEditProject = async (projectId: string) => {
    const profile = activeProfileRef.current;
    if (!profile) return;
    let target = latestProjectRef.current ?? project;
    if (!target || target.projectId !== projectId) {
      if (target && target.ownerProfileId === profile.profileId) {
        await handleSaveProjectNow().catch(() => {});
      }
      const found = await getProjectRecord(projectId);
      if (!found || found.ownerProfileId !== profile.profileId) return;
      target = await ensureProjectV3(found);
      const updatedProfile: StudentProfile = {
        ...profile,
        activeProjectId: target.projectId,
        updatedAt: new Date().toISOString(),
      };
      await saveProfileRecord(updatedProfile);
      setActiveProfile(updatedProfile);
      latestProjectRef.current = target;
      setProject(target);
      setProfileProjects((prev) =>
        filterProjectsOwnedByProfile(
          upsertProjectRecordInList(prev, target!),
          profile.profileId,
        ),
      );
    }
    setBuilderSection(hasPlatformerWorkspace(target) ? 'levels' : 'start-screen');
    setBuilderReturnContext(null);
    setNavDrawerOpen(false);
    setSection('builder');
  };

  const handlePlayProject = async (
    projectId: string,
    returnSection: AppSection,
    returnWorkId?: string | null,
  ) => {
    const profile = activeProfileRef.current;
    if (!profile) return;
    studioAudio.stopMusic();
    setNavDrawerOpen(false);
    if (typeof document !== 'undefined' && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
    const current = latestProjectRef.current ?? project;
    if (current && current.projectId === projectId && current.ownerProfileId === profile.profileId) {
      setStandalonePlay({
        project: normalizeLoadedProject(current),
        returnSection,
        returnWorkId: returnWorkId ?? null,
      });
      return;
    }
    const found = await getProjectRecord(projectId);
    const fallback = profileProjects.find((p) => p.projectId === projectId);
    const source = found ?? fallback;
    if (!source || source.ownerProfileId !== profile.profileId) return;
    const normalized = normalizeLoadedProject(source);
    setStandalonePlay({
      project: normalized,
      returnSection,
      returnWorkId: returnWorkId ?? null,
    });
  };

  const handleOpenBuilderSection = (
    target?: BuilderSection,
    returnContext?: { missionId: string; stepId: string },
  ) => {
    if (target) setBuilderSection(target);
    setBuilderReturnContext(returnContext ?? null);
    setSection('builder');
  };

  const handleUnlockMissionEarly = (missionId: string) => {
    const mission = getMissionById(missionId);
    const firstStep = mission.steps[0];
    if (!firstStep) return;

    handleUpdateProject((prev) => {
      const existingProgress = prev.missions[missionId];
      return {
        ...prev,
        activeMissionId: missionId,
        activeStepId: firstStep.id,
        missions: {
          ...prev.missions,
          [missionId]: {
            missionId,
            status: existingProgress?.status === 'completed' ? 'completed' : 'in_progress',
            startedWithStarterKit: true,
            steps: existingProgress?.steps ?? {},
          },
        },
        buildEvents: [
          {
            id: `evt-unlock-${Date.now()}`,
            label: `Досрочно открыт ${mission.numberLabel}`,
            detail: 'Наставник открыл доступ со стартовым набором материалов.',
            createdAt: new Date().toISOString(),
          },
          ...prev.buildEvents,
        ].slice(0, 25),
      };
    });
    setSection('mission');
  };

  const handleReturnFromBuilderToLesson = () => {
    if (!builderReturnContext) {
      setSection('mission');
      return;
    }
    const { missionId, stepId } = builderReturnContext;
    handleUpdateProject((prev) => ({
      ...prev,
      activeMissionId: missionId,
      activeStepId: stepId,
    }));
    setBuilderReturnContext(null);
    setSection('mission');
  };

  const toggleMute = () => {
    const next = !muted;
    soundFx.setMuted(next);
    setMuted(next);
    if (next) studioAudio.stopMusic();
    else soundFx.playClick();
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F4F8F7] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl border border-[#DFE9E7] px-8 py-6 text-center space-y-2 shadow-sm">
          <div className="font-display font-extrabold text-xl text-[#263D45]">
            RENDERIA GAME STUDIO
          </div>
          <div className="text-sm text-[#667D82]">Открываем профили студии...</div>
        </div>
      </div>
    );
  }

  if (!activeProfile || !project) {
    return (
      <>
        <RegistrationScreen
          profiles={profiles}
          projectCounts={projectCounts}
          unassignedProjects={unassignedProjects}
          onCreateProfile={(first, last) => void handleCreateProfile(first, last)}
          onSelectProfile={(profileId) => void handleSelectProfile(profileId)}
          onOpenZipImport={() => setZipModalOpen(true)}
          onRefreshProfiles={async () => {
            await refreshHubState();
          }}
          onProfileDeleted={handleProfileDeleted}
        />
        <ZipImportModal
          isOpen={zipModalOpen}
          currentProject={null}
          activeProfile={null}
          profiles={profiles}
          onCreateProfileForImport={handleCreateProfileForImport}
          onClose={() => setZipModalOpen(false)}
          onImported={(restored, targetProfile) => {
            void listProjectsByProfile(targetProfile.profileId).then((owned) =>
              openProjectInProfile(targetProfile, restored, owned),
            );
          }}
        />
      </>
    );
  }

  if (standalonePlay) {
    return (
      <StandaloneGamePlayer
        project={standalonePlay.project}
        onExit={() => {
          const targetSection = standalonePlay.returnSection;
          const targetWorkId = standalonePlay.returnWorkId ?? null;
          if (typeof document !== 'undefined' && document.fullscreenElement) {
            void document.exitFullscreen?.().catch(() => {});
          }
          setStandalonePlay(null);
          setSection(targetSection);
          if (targetSection === 'portfolio') {
            setPortfolioSelectedWorkId(targetWorkId);
          }
        }}
      />
    );
  }

  // Contextual Mark state
  const activeMission = getMissionById(project.activeMissionId);
  const activeStep =
    activeMission.steps.find((s) => s.id === project.activeStepId) ??
    activeMission.steps[0];

  const activeStepState = activeStep
    ? project.missions[activeMission.id]?.steps?.[activeStep.id]
    : undefined;
  const activeStepDone =
    activeStepState?.status === 'self_checked' || activeStepState?.status === 'approved';

  const stepEval =
    section === 'mission' && activeStep
      ? evaluateStepRequirements(project, activeMission, activeStep)
      : null;

  const handleToggleMarkChecklistItem = (itemId: string) => {
    if (!activeStep) return;
    const checklist = activeStep.checklist ?? (activeStep.content.checklist as string[] | undefined) ?? [];
    handleUpdateProject((prev) => {
      const mId = activeMission.id;
      const prevM = prev.missions[mId] ?? {
        missionId: mId,
        status: 'in_progress' as const,
        steps: {},
      };
      const prevS = prevM.steps[activeStep.id] ?? {
        stepId: activeStep.id,
        status: 'in_progress' as const,
        completedChecklist: [],
        updatedAt: new Date().toISOString(),
      };
      const exists = prevS.completedChecklist.includes(itemId);
      const nextList = exists
        ? prevS.completedChecklist.filter((x) => x !== itemId)
        : [...prevS.completedChecklist, itemId];
      const allDone =
        checklist.length > 0 && checklist.every((c) => nextList.includes(c));
      return {
        ...prev,
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevM,
            steps: {
              ...prevM.steps,
              [activeStep.id]: {
                ...prevS,
                completedChecklist: nextList,
                status:
                  prevS.status === 'approved'
                    ? 'approved'
                    : allDone
                      ? 'self_checked'
                      : 'in_progress',
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
  };

  let markEmotion: MarkEmotion = 'welcome';
  let markMessage = `Привет, ${activeProfile.displayName}! Выбери текущий заказ или проверь свой прогресс в студии.`;
  let markTaskTitle: string | undefined = activeMission.childTitle;
  let markHint: string | undefined;
  let markBonus: string | undefined;

  if (section === 'mission' && activeStep) {
    markEmotion = activeStep.mentorEmotion;
    markMessage = activeStep.mentorText;
    markTaskTitle = activeStep.title;
    markHint = activeStep.hintText;
    markBonus = activeStepDone ? activeStep.fastFinisherTask : undefined;

    if (activeStep.interactionType === 'start-screen-pipeline') {
      const stageId = resolveDefaultActiveStage(project);
      const stageMeta = getStartScreenStageMeta(stageId);
      const layout = project.runnerGame.startScreen.layoutPreset;
      markEmotion = stageMeta.directorEmotion;
      markTaskTitle = stageMeta.directorTask;
      markMessage = stageMeta.getDirectorMessage(layout);
      markHint = stageMeta.directorHint;
    } else if (activeStep.id === 'm2-s1-intro') {
      markEmotion = project.runnerGame.character.poses.idle ? 'welcome' : 'thinking';
      markHint = project.runnerGame.character.poses.idle
        ? 'Твой герой из Урока 1 готов. Можешь скачать его картинку как референс или заменить, а затем нажать «Начать оживление героя».'
        : 'Выбери или загрузи героя, чтобы начать оживление.';
    } else if (
      activeStep.id === 'm2-s2-video-prompt' ||
      activeStep.id === 'm2-s3-video-trim' ||
      activeStep.id === 'm2-s4-frames' ||
      activeStep.id === 'm2-s5-motion-check'
    ) {
      const stage = project.runnerGame.character.lesson2Stage;
      if (stage === 'idle') {
        markEmotion = 'explaining';
        markTaskTitle = 'Создай позу своего героя';
        markHint = 'Скопируй промпт, сгенерируй боковую позу покоя (PNG) на белом фоне #FFFFFF и загрузи её прямо под промптом.';
      } else if (stage === 'run-prompt') {
        markEmotion = 'explaining';
        markTaskTitle = 'Теперь научим героя бегать!';
        markHint = 'Используй сохранённую боковую позу, сгенерируй видео бега и загрузи его на этой же странице.';
      } else if (stage === 'run-trim') {
        markEmotion = 'thinking';
        markTaskTitle = 'Выбери лучшие моменты бега';
        markHint = 'Сначала выбери нужный отрезок на ленте, потом посмотри результат, а затем извлеки кадры.';
      } else if (stage === 'run-photoroom') {
        markEmotion = 'explaining';
        markTaskTitle = 'Шаг 4. Удали фон у своего героя';
        markHint = 'Скачай кадры, удали фон в PhotoRoom и загрузи прозрачные PNG (не JPG). Затем проверь их по 7 пунктам.';
      } else if (stage === 'run-check') {
        markEmotion = 'celebrating';
        markTaskTitle = 'Попробуй управлять своим героем!';
        markHint = 'Нажимай ← / → или кнопки на экране, чтобы проверить бег и возврат в спокойную позу.';
      } else if (
        stage === 'jump-pose' ||
        stage === 'jump-prompt' ||
        stage === 'jump-trim' ||
        stage === 'jump-photoroom'
      ) {
        markEmotion = 'explaining';
        markTaskTitle = 'Создадим позу прыжка!';
        markHint =
          'Подготовь одну статичную PNG-картинку позы прыжка в воздухе, при необходимости убери фон в PhotoRoom и загрузи готовый PNG.';
      } else if (stage === 'fall') {
        markEmotion = 'explaining';
        markTaskTitle = 'Подготовим героя к приземлению';
        markHint = 'Для падения нужна одна статичная PNG-поза в воздухе (лучше с прозрачным фоном из PhotoRoom).';
      } else {
        const four = evaluateFourMotionsReadiness(project, activeStepState);
        markEmotion = four.allReady ? 'celebrating' : 'explaining';
        markTaskTitle = 'Финальная проверка героя';
        markHint = four.allReady
          ? 'Проверь все движения на ровной площадке и переходи к созданию своего уровня!'
          : 'Заверши оставшееся движение, чтобы открыть финальную проверку.';
      }
    } else if (activeStep.id === 'm2-s6-game-setup') {
      markEmotion = 'explaining';
      markTaskTitle = 'Подготовим правила твоей игры!';
      markHint =
        'Выбери главную цель, количество жизней, таймер, награду, сложность и стиль интерфейса, затем нажми «Всё готово! Перейти к созданию уровня».';
    } else if (activeStep.id === 'm2-s7-level-build') {
      if (isLesson2Completed(project)) {
        markEmotion = 'celebrating';
        markTaskTitle = 'Урок 2 завершён · Свободное строительство!';
        markHint =
          'Все обязательные задания выполнены! Можешь спокойно дорабатывать уровень, добавлять детали и проверять новые идеи в «Тесте игры».';
      } else {
        markEmotion = 'explaining';
        markTaskTitle = 'Создай свой первый уровень!';
        markHint =
          'Выполняй задания Марка по порядку, а если нужно подправить цель или жизни — открой «Правила игры» в редакторе.';
      }
    } else if (activeStep.id === 'm2-s8-finish-play') {
      markEmotion = 'celebrating';
      markTaskTitle = 'Твой первый уровень готов!';
      markHint =
        'Поздравляю с завершением второго урока! Сыграй в свою игру прямо сейчас или продолжай её улучшать.';
    } else if (activeStep.id === 'm3-s0-intro') {
      const l3 = project.missions?.['mission-03']?.lesson3;
      const hasLegacyStory = Boolean(
        project.runnerGame.introStory || l3?.storyText?.trim() || l3?.level2Created,
      );
      const activePage =
        l3?.introActivePage ?? (hasLegacyStory ? 'story' : 'review');
      if (activePage === 'story') {
        markEmotion = 'explaining';
        markTaskTitle = 'Создай вступление к игре';
        markMessage =
          'Игрок сначала увидит название и красивое вступление, а затем отправится в твою игру. Выбери направление сюжета, проверь контрастность панели и по желанию добавь озвучку.';
        markHint =
          'Нажми на кнопку запуска в предпросмотре, чтобы проверить переход от главного меню через вступление в первый уровень.';
      } else {
        markEmotion = l3?.reviewQuizSolved ? 'celebrating' : 'welcome';
        markTaskTitle = 'Вспомни свои прошлые шаги';
        markMessage =
          'Отличная работа! Ты уже создал героя, оживил его и построил первый уровень. Теперь давай добавим в игру новые способности, собственные предметы и звуки. А сначала вспомним, как устроена твоя игра, и подготовимся к новому приключению!';
        markHint =
          'Посмотри, как отдельные спрайты превращаются в бег героя, и ответь на вопрос внизу, чтобы открыть создание вступления.';
      }
    }
  } else if (section === 'achievements') {
    markEmotion = 'celebrating';
    markTaskTitle = 'Стена достижений';
    markMessage =
      'Отличная коллекция! Всего в студии 10 значков — открывай их за шаги в конструкторе и приёмки наставника.';
  } else if (section === 'portfolio') {
    markEmotion = 'explaining';
    markTaskTitle = 'Релиз и портфолио';
    markMessage =
      'Здесь собраны только твои игры: афиша, уровни, автономный HTML-файл для запуска на любом устройстве и резервный ZIP!';
  }

  const navItems: Array<{ id: AppSection; label: string; icon: typeof Home }> = [
    { id: 'studio', label: 'Студия', icon: Home },
    { id: 'mission', label: 'Уроки', icon: Compass },
    { id: 'achievements', label: 'Награды', icon: Award },
    { id: 'portfolio', label: 'Портфолио', icon: Briefcase },
  ];

  const isBuilder = section === 'builder';
  const isCompactMarkStep = section === 'mission' && activeStep?.id === 'm4-s5-poster';
  const useFullWidthMain = isBuilder || isCompactMarkStep;
  const latestRevisionFeedback =
    section === 'mission' && activeStep && activeStepState?.status === 'needs_revision'
      ? project.mentorFeedback.find(
          (fb) => fb.missionId === activeMission.id && fb.stepId === activeStep.id,
        )?.text
      : undefined;

  const requestNavigateSection = (target: AppSection) => {
    setNavDrawerOpen(false);
    if (target === section) return;
    if (target === 'builder') {
      setBuilderReturnContext(null);
    }
    if (target === 'portfolio') {
      setPortfolioSelectedWorkId(null);
    }
    const activeMissionCompleted =
      project.missions[activeMission.id]?.status === 'completed' ||
      (activeMission.id === 'mission-02' && isLesson2Completed(project));

    const leavingUnfinishedStep =
      section === 'mission' &&
      target !== 'mission' &&
      target !== 'builder' &&
      !activeMissionCompleted &&
      activeStep &&
      activeStep.interactionType !== 'intro' &&
      !activeStepDone;

    if (leavingUnfinishedStep) {
      setPendingExitSection(target);
      return;
    }
    if (section === 'builder' && target !== 'builder') {
      void handleSaveProjectNow().catch(() => {});
    }
    if (
      target === 'mission' &&
      project.activeMissionId === 'mission-02' &&
      isLesson2Completed(project) &&
      (project.activeStepId === 'm2-s1-intro' || project.activeStepId === 'm2-s8-finish-play')
    ) {
      handleUpdateProject((prev) => ({
        ...prev,
        activeStepId: 'm2-s7-level-build',
      }));
    }
    setSection(target);
  };

  const confirmSaveAndExit = async () => {
    if (!project || !pendingExitSection) return;
    const nextTarget = pendingExitSection;
    setPendingExitSection(null);
    try {
      await handleSaveProjectNow();
    } catch {
      setSaveStatus('error');
    }
    setSection(nextTarget);
  };

  const ownedProfileProjects = filterProjectsOwnedByProfile(
    profileProjects,
    activeProfile.profileId,
  );

  return (
    <div className="min-h-screen bg-[#F4F8F7] text-[#263D45] flex flex-col">
      {/* Top Studio Bar */}
      <header className="sticky top-0 z-30 bg-white/95 border-b border-[#DFE9E7] px-4 lg:px-6 py-3">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setNavDrawerOpen((v) => !v);
              }}
              aria-label="Меню навигации"
              aria-expanded={navDrawerOpen}
              className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7] flex items-center justify-center gap-1.5 text-[#263D45] font-bold text-xs cursor-pointer shrink-0"
            >
              {navDrawerOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              <span className="hidden sm:inline">Меню</span>
            </button>

            <div className="w-9 h-9 rounded-xl bg-[#20B5A7] text-white font-display font-extrabold text-base flex items-center justify-center shrink-0">
              R
            </div>
            <div className="font-display font-extrabold text-base sm:text-lg tracking-tight text-[#263D45] whitespace-nowrap truncate">
              RENDERIA GAME STUDIO
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div
              data-testid="active-profile-indicator"
              className="hidden md:flex items-center gap-2 text-xs text-[#667D82] pr-2 border-r border-[#DFE9E7]"
            >
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/30 font-bold text-[#168E86]">
                <UserCheck className="w-3.5 h-3.5" />
                <span>{activeProfile.displayName}</span>
              </span>
              <span className="font-mono-code">{activeProfile.badgeId}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  saveStatus === 'error'
                    ? 'text-[#C64528] font-bold'
                    : 'text-[#168E86] font-semibold'
                }
              >
                {saveStatus === 'saving'
                  ? 'Сохраняем…'
                  : saveStatus === 'error'
                    ? 'Ошибка сохранения'
                    : 'Сохранено'}
              </span>
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FFF9E8] border border-[#F3C54A]/60">
              <SpriteImage
                spriteKey="recoin"
                alt="ReCoins"
                className="w-6 h-6 object-contain"
              />
              <span className="font-display font-extrabold text-sm text-[#263D45] tabular-nums whitespace-nowrap">
                {project.coins.balance} ReCoins
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleExportZip()}
              className="hidden sm:inline-flex min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-xs items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Скачать ZIP</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Обычный экран' : 'На весь экран'}
              aria-label={isFullscreen ? 'Обычный экран' : 'На весь экран'}
              className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] flex items-center justify-center gap-1.5 text-[#263D45] text-xs font-bold cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span className="hidden xl:inline">
                {isFullscreen ? 'Обычный экран' : 'На весь экран'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Включить звук' : 'Выключить звук'}
              aria-label={muted ? 'Включить звук' : 'Выключить звук'}
              className="min-w-[40px] min-h-[40px] rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF3F2] flex items-center justify-center text-[#263D45] cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              data-testid="switch-profile-btn"
              onClick={() => void handleSwitchProfile()}
              title="Сменить профиль"
              aria-label="Сменить профиль"
              className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#FFF0EC] flex items-center justify-center gap-1.5 text-[#667D82] hover:text-[#C64528] text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden lg:inline">Сменить профиль</span>
            </button>
          </div>
        </div>
      </header>

      {/* Collapsible Navigation Drawer */}
      {navDrawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#182E34]/45 backdrop-blur-[2px] flex"
          onClick={() => setNavDrawerOpen(false)}
        >
          <nav
            aria-label="Навигация студии"
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] bg-white h-full border-r border-[#DFE9E7] shadow-2xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DFE9E7]">
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-base text-[#263D45]">
                    Разделы студии
                  </div>
                  <div className="text-[11px] font-bold text-[#168E86] truncate">
                    {activeProfile.displayName} ({activeProfile.badgeId})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNavDrawerOpen(false)}
                  aria-label="Закрыть меню"
                  className="w-9 h-9 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F3F1] flex items-center justify-center text-[#263D45] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        requestNavigateSection(item.id);
                      }}
                      className={`w-full min-h-[48px] px-4 py-2.5 rounded-2xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-sm'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span className="text-sm font-bold">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[#DFE9E7] space-y-2">
              <button
                type="button"
                onClick={() => {
                  setNavDrawerOpen(false);
                  void handleExportZip();
                }}
                className="btn-game btn-game-primary w-full min-h-[44px] px-4 py-2 text-xs"
              >
                <Download className="w-4 h-4" />
                <span>Скачать проект ZIP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNavDrawerOpen(false);
                  void handleSwitchProfile();
                }}
                className="btn-game btn-game-ghost w-full min-h-[42px] px-4 py-2 text-xs"
              >
                <LogOut className="w-4 h-4" />
                <span>Сменить профиль</span>
              </button>
            </div>
          </nav>
        </div>
      )}

      {exportToast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#263D45] text-white px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#20B5A7]" />
          <span>{exportToast}</span>
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <main className={useFullWidthMain ? 'lg:col-span-12 min-w-0' : 'lg:col-span-9 min-w-0'}>
          {section === 'studio' && (
            <StudioDashboard
              project={project}
              projects={ownedProfileProjects}
              saveStatus={saveStatus}
              onOpenMission={handleOpenMission}
              onUnlockMissionEarly={handleUnlockMissionEarly}
              onOpenMentorBuilder={() =>
                handleOpenBuilderSection('start-screen', {
                  missionId: project.activeMissionId,
                  stepId: project.activeStepId,
                })
              }
              onPlayProject={(projectId) => void handlePlayProject(projectId, 'studio')}
              onCreateNewProject={(title) => handleStartNewProjectSameStudent(title)}
              onDeleteProject={(projectId) => handleDeleteStudioProject(projectId)}
              onExportZip={() => void handleExportZip()}
              onOpenZipImport={() => setZipModalOpen(true)}
              onOpenAchievements={() => requestNavigateSection('achievements')}
            />
          )}

          {section === 'mission' && (
            <MissionRunner
              project={project}
              saveStatus={saveStatus}
              onSaveProjectNow={handleSaveProjectNow}
              onUpdateProject={handleUpdateProject}
              onExportZip={() => void handleExportZip()}
              onContinueCreating={handleContinueCreating}
              onPlayGame={() => void handlePlayProject(project.projectId, 'mission')}
              onOpenMission={handleOpenMission}
              onBackToDashboard={() => requestNavigateSection('studio')}
            />
          )}

          {section === 'builder' && (
            <GameBuilderView
              project={project}
              saveStatus={saveStatus}
              onSaveProjectNow={handleSaveProjectNow}
              initialSection={builderSection}
              onUpdateProject={handleUpdateProject}
              onExportZip={() => void handleExportZip()}
              onReturnToLesson={
                builderReturnContext ? handleReturnFromBuilderToLesson : undefined
              }
              onGoToStudio={() => requestNavigateSection('studio')}
            />
          )}

          {section === 'achievements' && (
            <AchievementWallView
              project={project}
              onBackToStudio={() => requestNavigateSection('studio')}
            />
          )}

          {section === 'portfolio' && (
            <PortfolioView
              project={project}
              projects={ownedProfileProjects}
              saveStatus={saveStatus}
              selectedWorkId={portfolioSelectedWorkId}
              onSelectWorkId={setPortfolioSelectedWorkId}
              onPlayProject={(projectId) =>
                void handlePlayProject(projectId, 'portfolio', projectId)
              }
              onEditProject={(projectId) => void handleEditProject(projectId)}
              onUpdateProject={handleUpdateProject}
              onReturnToLessons={() => requestNavigateSection('mission')}
              onExportZip={() => void handleExportZip()}
              onOpenZipImport={() => setZipModalOpen(true)}
              onStartNewProject={() => void handleStartNewProjectSameStudent()}
            />
          )}
        </main>

        {!isBuilder && !isCompactMarkStep && (
          <div className="lg:col-span-3 lg:sticky lg:top-20">
            <DirectorPanel
              emotion={markEmotion}
              message={markMessage}
              taskTitle={markTaskTitle}
              checklistItems={stepEval?.checklistItems ?? []}
              onToggleChecklistItem={
                section === 'mission' ? handleToggleMarkChecklistItem : undefined
              }
              hintText={markHint}
              fastFinisherTask={markBonus}
              revisionFeedback={latestRevisionFeedback}
            />
          </div>
        )}
      </div>

      {isCompactMarkStep && (
        <DirectorPanel
          compact
          emotion={markEmotion}
          message={markMessage}
          taskTitle={markTaskTitle}
          checklistItems={stepEval?.checklistItems ?? []}
          onToggleChecklistItem={handleToggleMarkChecklistItem}
          hintText={markHint}
          fastFinisherTask={markBonus}
          revisionFeedback={latestRevisionFeedback}
        />
      )}

      {/* Confirmation dialog when leaving an unfinished active mission step */}
      {pendingExitSection && (
        <div
          className="fixed inset-0 z-50 bg-[#182E34]/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingExitSection(null)}
        >
          <div
            className="bg-white rounded-3xl border border-[#DFE9E7] max-w-md w-full p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Сохранить и выйти?
            </h3>
            <p className="text-sm text-[#667D82] leading-relaxed">
              Ты ещё не закончил это задание. Прогресс автоматически сохранится, и ты сможешь вернуться с этого же места.
            </p>
            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingExitSection(null)}
                className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-xs"
              >
                Продолжить задание
              </button>
              <button
                type="button"
                onClick={() => void confirmSaveAndExit()}
                className="btn-game btn-game-primary min-h-[44px] px-5 py-2 text-xs"
              >
                Сохранить и выйти
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation dialog before switching profile with unexported progress */}
      {switchProfileConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#182E34]/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSwitchProfileConfirmOpen(false)}
        >
          <div
            className="bg-white rounded-3xl border border-[#DFE9E7] max-w-lg w-full p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Сменить профиль или выйти к списку учеников?
            </h3>
            <p className="text-sm text-[#667D82] leading-relaxed">
              Твой текущий проект <strong className="text-[#263D45]">{project.gameBrief.title || activeProfile.displayName}</strong> сохраняется в твоём профиле, но свежий переносимый ZIP-архив ещё не скачан.
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSwitchProfileConfirmOpen(false)}
                className="btn-game btn-game-ghost min-h-[42px] px-4 py-2 text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => void executeSwitchProfile()}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] cursor-pointer"
              >
                Выйти без ZIP (останется в профиле)
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleExportZip();
                  await executeSwitchProfile();
                }}
                className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs"
              >
                <Download className="w-4 h-4" />
                <span>Скачать ZIP и выйти</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ZipImportModal
        isOpen={zipModalOpen}
        currentProject={project}
        activeProfile={activeProfile}
        profiles={profiles}
        onCreateProfileForImport={handleCreateProfileForImport}
        onClose={() => setZipModalOpen(false)}
        onImported={(restored, targetProfile) => {
          void listProjectsByProfile(targetProfile.profileId).then((owned) =>
            openProjectInProfile(targetProfile, restored, owned),
          );
        }}
      />
    </div>
  );
}
