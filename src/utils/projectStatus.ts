import type { MissionProgress, Project } from '../types/project';
import { LESSON2_MARK_QUESTS } from './lesson2MarkQuests';

export type StudioProjectStatus = 'ready' | 'in_progress';
export type PortfolioWorkStatus = 'completed' | 'in_progress';

export function isLesson2Completed(project: Project): boolean {
  const m2: MissionProgress | undefined = project.missions?.['mission-02'];
  if (!m2) return false;
  if (m2.status === 'completed') return true;
  const q = m2.lesson2Quests;
  if (!q) return false;
  if (q.freeBuildUnlocked) return true;
  return (q.completedIds?.length ?? 0) >= LESSON2_MARK_QUESTS.length;
}

export function isProjectGameCompleted(project: Project): boolean {
  if (isLesson2Completed(project)) return true;
  if (project.missions?.['mission-03']?.status === 'completed') return true;
  if (project.missions?.['mission-04']?.status === 'completed') return true;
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
  levelCount: number;
  platformsCount: number;
  collectiblesCount: number;
  hazardsCount: number;
  enemiesCount: number;
}

export function buildProjectSummaryHighlights(project: Project): ProjectSummaryHighlights {
  const level1 = project.runnerGame?.levels?.[0];
  const cells = level1?.tilemap?.cells ?? [];
  return {
    gameTitle: getProjectDisplayTitle(project),
    worldName: project.gameBrief?.world?.trim() || 'Игровой мир',
    heroName: project.runnerGame?.character?.name?.trim() || project.gameBrief?.hero?.trim() || 'Главный герой',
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
