import type { MissionConfig } from '../types/project';
import {
  MISSION_01_V3,
  MISSION_02_V3,
  MISSION_03_V3,
  MISSION_04_V3,
} from './missionsV3';

export const ALL_MISSIONS: MissionConfig[] = [
  MISSION_01_V3,
  MISSION_02_V3,
  MISSION_03_V3,
  MISSION_04_V3,
];

export function getMissionById(missionId: string): MissionConfig {
  return ALL_MISSIONS.find((m) => m.id === missionId) ?? MISSION_01_V3;
}
