import type { MissionProgress, Project } from '../types/project';
import { getGameUiThemePreset } from './gameUiThemes';
import { describeLevelGoalForChild, LESSON2_MARK_QUESTS, resolveLevelPrimaryGoal } from './lesson2MarkQuests';

export type StudioProjectStatus = 'ready' | 'in_progress';
export type PortfolioWorkStatus = 'completed' | 'in_progress';

export function isLesson2Completed(project: Project): boolean {
  const m2: MissionProgress | undefined = project.missions?.['mission-02'];
  if (!m2) return false;
  const q = m2.lesson2Quests;
  const step6Done = Boolean(
    project.runnerGame?.gameRules?.gameSetupConfigured ||
      m2.steps?.['m2-s6-game-setup']?.status === 'self_checked' ||
      m2.steps?.['m2-s6-game-setup']?.status === 'approved' ||
      m2.steps?.['m2-s6-game-setup']?.interactionData?.gameSetupConfigured,
  );
  const allQuestsDone = Boolean(
    q && LESSON2_MARK_QUESTS.every((def) => q.completedIds?.includes(def.id)),
  );
  const levelVerified = Boolean(
    q?.playtestReachedFinish ||
      m2.steps?.['m2-s7-level-build']?.interactionData?.level1Victory ||
      m2.steps?.['m2-s8-finish-play']?.interactionData?.level1Victory ||
      m2.steps?.['m2-s8-finish-play']?.status === 'approved',
  );
  if (step6Done && allQuestsDone && levelVerified) return true;
  if (
    m2.status === 'completed' &&
    levelVerified &&
    (allQuestsDone || m2.steps?.['m2-s8-finish-play']?.status === 'approved')
  ) {
    return true;
  }
  return false;
}

export function isMissionCompleted(project: Project, missionId: string): boolean {
  const m = project.missions?.[missionId];
  if (m?.status === 'completed') return true;
  if (missionId === 'mission-01') {
    return m?.steps?.['m1-s8-mentor']?.status === 'approved';
  }
  if (missionId === 'mission-02') {
    return isLesson2Completed(project);
  }
  if (missionId === 'mission-03') {
    const st = m?.steps?.['m3-s7-complete']?.status;
    return st === 'self_checked' || st === 'approved';
  }
  if (missionId === 'mission-04') {
    const st = m?.steps?.['m4-s8-release']?.status;
    const legacySt = m?.steps?.['m4-s7-reflection']?.status;
    return Boolean(
      m?.lesson4?.completedAt ||
        m?.lesson4?.rewardClaimedAt ||
        st === 'self_checked' ||
        st === 'approved' ||
        legacySt === 'self_checked' ||
        legacySt === 'approved' ||
        m?.steps?.['m4-s6-mentor']?.status === 'approved',
    );
  }
  return false;
}

export function isProjectGameCompleted(project: Project): boolean {
  if (isLesson2Completed(project)) return true;
  if (isMissionCompleted(project, 'mission-03')) return true;
  if (isMissionCompleted(project, 'mission-04')) return true;
  return false;
}

export function getStudioProjectStatus(project: Project): StudioProjectStatus {
  return isProjectGameCompleted(project) ? 'ready' : 'in_progress';
}

export function getStudioProjectStatusLabel(project: Project): string {
  return getStudioProjectStatus(project) === 'ready' ? 'Готова' : 'В процессе';
}

export function getPortfolioWorkStatus(project: Project): PortfolioWorkStatus {
  return isProjectGameCompleted(project) ? 'completed' : 'in_progress';
}

export function getPortfolioWorkStatusLabel(project: Project): string {
  return getPortfolioWorkStatus(project) === 'completed' ? 'Завершена' : 'В процессе';
}

export function getProjectDisplayTitle(project: Project): string {
  return (
    project.runnerGame?.startScreen?.title?.trim() ||
    project.gameBrief?.title?.trim() ||
    'Новая игра'
  );
}

export function getProjectCreationDateLabel(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function getProjectUpdatedLabel(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function getProjectEarnedCoinsForMission(
  project: Project,
  missionId: string,
): number {
  return project.coins.transactions
    .filter((tx) => tx.missionId === missionId)
    .reduce((sum, tx) => sum + tx.amount, 0);
}

export interface ProjectSummaryHighlights {
  gameTitle: string;
  worldName: string;
  heroName: string;
  uiThemeName: string;
  primaryGoalLabel: string;
  levelName: string;
  levelCount: number;
  platformsCount: number;
  collectiblesCount: number;
  hazardsCount: number;
  enemiesCount: number;
}

export function buildProjectSummaryHighlights(project: Project): ProjectSummaryHighlights {
  const level1 = project.runnerGame?.levels?.[0];
  const cells = level1?.tilemap?.cells ?? [];
  const uiThemeName = getGameUiThemePreset(project.runnerGame?.uiConfig?.themeId).name;
  const primaryGoal = resolveLevelPrimaryGoal(level1, project.runnerGame?.gameRules);
  return {
    gameTitle: getProjectDisplayTitle(project),
    worldName: project.gameBrief?.world?.trim() || 'Игровой мир',
    heroName: project.runnerGame?.character?.name?.trim() || project.gameBrief?.hero?.trim() || 'Главный герой',
    uiThemeName,
    primaryGoalLabel: describeLevelGoalForChild(primaryGoal),
    levelName: level1?.name?.trim() || 'Уровень 1',
    levelCount: project.runnerGame?.levels?.length ?? 1,
    platformsCount: cells.filter((c) => c.kind === 'solid' || c.category === 'platform' || c.category === 'surface').length,
    collectiblesCount: cells.filter((c) => c.kind === 'collectible').length,
    hazardsCount: cells.filter((c) => c.kind === 'hazard').length,
    enemiesCount: cells.filter((c) => c.kind === 'enemy').length,
  };
}

/**
 * Deduplicates projects by projectId (keeping the newest updatedAt copy)
 * and sorts descending by updatedAt -> createdAt.
 */
export function dedupeAndSortProjects(projects: Project[]): Project[] {
  const byId = new Map<string, Project>();
  for (const p of projects) {
    if (!p?.projectId) continue;
    const prev = byId.get(p.projectId);
    if (!prev || (p.updatedAt || '') >= (prev.updatedAt || '')) {
      byId.set(p.projectId, p);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const uCmp = (b.updatedAt || '').localeCompare(a.updatedAt || '');
    if (uCmp !== 0) return uCmp;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

export function upsertProjectRecordInList(
  projects: Project[],
  project: Project,
): Project[] {
  return dedupeAndSortProjects([project, ...projects]);
}

export function hasPlatformerWorkspace(project: Project): boolean {
  return Boolean(
    project.runnerGame?.levels?.some(
      (lvl) => lvl.gameplayMode === 'platformer' || Boolean(lvl.tilemap),
    ),
  );
}
