import type { EnemyCustomFrames } from '../types/project';

import batAttack from '../assets/enemies/bat/attack.png';
import batDeath from '../assets/enemies/bat/death.png';
import batHit from '../assets/enemies/bat/hit.png';
import batIdle from '../assets/enemies/bat/idle.png';
import batMove from '../assets/enemies/bat/move.png';

import beetleAttack from '../assets/enemies/beetle/attack.png';
import beetleDeath from '../assets/enemies/beetle/death.png';
import beetleHit from '../assets/enemies/beetle/hit.png';
import beetleIdle from '../assets/enemies/beetle/idle.png';
import beetleMove from '../assets/enemies/beetle/move.png';

import bossCyberlordAttack from '../assets/enemies/boss-cyberlord/attack.png';
import bossCyberlordDeath from '../assets/enemies/boss-cyberlord/death.png';
import bossCyberlordHit from '../assets/enemies/boss-cyberlord/hit.png';
import bossCyberlordIdle from '../assets/enemies/boss-cyberlord/idle.png';
import bossCyberlordMove from '../assets/enemies/boss-cyberlord/move.png';

import bossForestAttack from '../assets/enemies/boss-forest/attack.png';
import bossForestDeath from '../assets/enemies/boss-forest/death.png';
import bossForestHit from '../assets/enemies/boss-forest/hit.png';
import bossForestIdle from '../assets/enemies/boss-forest/idle.png';
import bossForestMove from '../assets/enemies/boss-forest/move.png';

import bossTitanAttack from '../assets/enemies/boss-titan/attack.png';
import bossTitanDeath from '../assets/enemies/boss-titan/death.png';
import bossTitanHit from '../assets/enemies/boss-titan/hit.png';
import bossTitanIdle from '../assets/enemies/boss-titan/idle.png';
import bossTitanMove from '../assets/enemies/boss-titan/move.png';

import botAttack from '../assets/enemies/bot/attack.png';
import botDeath from '../assets/enemies/bot/death.png';
import botHit from '../assets/enemies/bot/hit.png';
import botIdle from '../assets/enemies/bot/idle.png';
import botMove from '../assets/enemies/bot/move.png';

import crabAttack from '../assets/enemies/crab/attack.png';
import crabDeath from '../assets/enemies/crab/death.png';
import crabHit from '../assets/enemies/crab/hit.png';
import crabIdle from '../assets/enemies/crab/idle.png';
import crabMove from '../assets/enemies/crab/move.png';

import droneAttack from '../assets/enemies/drone/attack.png';
import droneDeath from '../assets/enemies/drone/death.png';
import droneHit from '../assets/enemies/drone/hit.png';
import droneIdle from '../assets/enemies/drone/idle.png';
import droneMove from '../assets/enemies/drone/move.png';

import forestMonsterAttack from '../assets/enemies/forest-monster/attack.png';
import forestMonsterDeath from '../assets/enemies/forest-monster/death.png';
import forestMonsterHit from '../assets/enemies/forest-monster/hit.png';
import forestMonsterIdle from '../assets/enemies/forest-monster/idle.png';
import forestMonsterMove from '../assets/enemies/forest-monster/move.png';

import ghostAttack from '../assets/enemies/ghost/attack.png';
import ghostDeath from '../assets/enemies/ghost/death.png';
import ghostHit from '../assets/enemies/ghost/hit.png';
import ghostIdle from '../assets/enemies/ghost/idle.png';
import ghostMove from '../assets/enemies/ghost/move.png';

import golemAttack from '../assets/enemies/golem/attack.png';
import golemDeath from '../assets/enemies/golem/death.png';
import golemHit from '../assets/enemies/golem/hit.png';
import golemIdle from '../assets/enemies/golem/idle.png';
import golemMove from '../assets/enemies/golem/move.png';

import guardDogAttack from '../assets/enemies/guard-dog/attack.png';
import guardDogDeath from '../assets/enemies/guard-dog/death.png';
import guardDogHit from '../assets/enemies/guard-dog/hit.png';
import guardDogIdle from '../assets/enemies/guard-dog/idle.png';
import guardDogMove from '../assets/enemies/guard-dog/move.png';

import miniDragonAttack from '../assets/enemies/mini-dragon/attack.png';
import miniDragonDeath from '../assets/enemies/mini-dragon/death.png';
import miniDragonHit from '../assets/enemies/mini-dragon/hit.png';
import miniDragonIdle from '../assets/enemies/mini-dragon/idle.png';
import miniDragonMove from '../assets/enemies/mini-dragon/move.png';

import skyGriffinAttack from '../assets/enemies/sky-griffin/attack.png';
import skyGriffinDeath from '../assets/enemies/sky-griffin/death.png';
import skyGriffinHit from '../assets/enemies/sky-griffin/hit.png';
import skyGriffinIdle from '../assets/enemies/sky-griffin/idle.png';
import skyGriffinMove from '../assets/enemies/sky-griffin/move.png';

import slimeAttack from '../assets/enemies/slime/attack.png';
import slimeDeath from '../assets/enemies/slime/death.png';
import slimeHit from '../assets/enemies/slime/hit.png';
import slimeIdle from '../assets/enemies/slime/idle.png';
import slimeMove from '../assets/enemies/slime/move.png';

import sparkAttack from '../assets/enemies/spark/attack.png';
import sparkDeath from '../assets/enemies/spark/death.png';
import sparkHit from '../assets/enemies/spark/hit.png';
import sparkIdle from '../assets/enemies/spark/idle.png';
import sparkMove from '../assets/enemies/spark/move.png';

export type EnemySpriteState = 'idle' | 'move' | 'attack' | 'hit' | 'death';

export interface EnemySpriteSet {
  idle: string;
  move: string;
  attack: string;
  hit: string;
  death: string;
}

export const ENEMY_REF_ALIASES: Record<string, string> = {
  'preset:enemy:slime-patrol': 'preset:enemy:slime',
  'preset:enemy:dog': 'preset:enemy:guard-dog',
  'preset:enemy:dragon': 'preset:enemy:mini-dragon',
  'preset:enemy:forest': 'preset:enemy:forest-monster',
  'preset:enemy:griffin': 'preset:enemy:sky-griffin',
};

export function resolveCanonicalEnemyRef(ref: string): string {
  if (!ref) return '';
  return ENEMY_REF_ALIASES[ref] ?? ref;
}

export const ENEMY_SPRITE_SETS: Record<string, EnemySpriteSet> = {
  bat: { idle: batIdle, move: batMove, attack: batAttack, hit: batHit, death: batDeath },
  beetle: { idle: beetleIdle, move: beetleMove, attack: beetleAttack, hit: beetleHit, death: beetleDeath },
  'boss-cyberlord': {
    idle: bossCyberlordIdle,
    move: bossCyberlordMove,
    attack: bossCyberlordAttack,
    hit: bossCyberlordHit,
    death: bossCyberlordDeath,
  },
  'boss-forest': {
    idle: bossForestIdle,
    move: bossForestMove,
    attack: bossForestAttack,
    hit: bossForestHit,
    death: bossForestDeath,
  },
  'boss-titan': {
    idle: bossTitanIdle,
    move: bossTitanMove,
    attack: bossTitanAttack,
    hit: bossTitanHit,
    death: bossTitanDeath,
  },
  bot: { idle: botIdle, move: botMove, attack: botAttack, hit: botHit, death: botDeath },
  crab: { idle: crabIdle, move: crabMove, attack: crabAttack, hit: crabHit, death: crabDeath },
  drone: { idle: droneIdle, move: droneMove, attack: droneAttack, hit: droneHit, death: droneDeath },
  'forest-monster': {
    idle: forestMonsterIdle,
    move: forestMonsterMove,
    attack: forestMonsterAttack,
    hit: forestMonsterHit,
    death: forestMonsterDeath,
  },
  ghost: { idle: ghostIdle, move: ghostMove, attack: ghostAttack, hit: ghostHit, death: ghostDeath },
  golem: { idle: golemIdle, move: golemMove, attack: golemAttack, hit: golemHit, death: golemDeath },
  'guard-dog': {
    idle: guardDogIdle,
    move: guardDogMove,
    attack: guardDogAttack,
    hit: guardDogHit,
    death: guardDogDeath,
  },
  'mini-dragon': {
    idle: miniDragonIdle,
    move: miniDragonMove,
    attack: miniDragonAttack,
    hit: miniDragonHit,
    death: miniDragonDeath,
  },
  'sky-griffin': {
    idle: skyGriffinIdle,
    move: skyGriffinMove,
    attack: skyGriffinAttack,
    hit: skyGriffinHit,
    death: skyGriffinDeath,
  },
  slime: { idle: slimeIdle, move: slimeMove, attack: slimeAttack, hit: slimeHit, death: slimeDeath },
  spark: { idle: sparkIdle, move: sparkMove, attack: sparkAttack, hit: sparkHit, death: sparkDeath },
};

export const BUILTIN_ENEMY_IDS = Object.keys(ENEMY_SPRITE_SETS);

export function getEnemyIdFromRef(ref: string): string {
  const canonical = resolveCanonicalEnemyRef(ref);
  if (canonical.startsWith('preset:enemy:')) {
    return canonical.slice('preset:enemy:'.length);
  }
  if (canonical.startsWith('preset:enemy-frame:')) {
    const parts = canonical.split(':');
    return parts[2] || '';
  }
  return '';
}

export function getBuiltinEnemyFrameRefs(ref: string): Required<EnemyCustomFrames> | null {
  const id = getEnemyIdFromRef(ref);
  if (!id || !ENEMY_SPRITE_SETS[id]) return null;
  const idleRef = `preset:enemy-frame:${id}:idle`;
  const moveRef = `preset:enemy-frame:${id}:move`;
  const attackRef = `preset:enemy-frame:${id}:attack`;
  const hitRef = `preset:enemy-frame:${id}:hit`;
  const deathRef = `preset:enemy-frame:${id}:death`;
  return {
    idle: [idleRef],
    run: [moveRef, idleRef],
    attack: [attackRef],
    hit: [hitRef],
    death: [deathRef],
  };
}

export function resolveBuiltinEnemySpriteUrl(ref: string): string {
  if (!ref) return '';
  if (ref.startsWith('preset:enemy-frame:')) {
    const parts = ref.split(':');
    const id = parts[2] || '';
    const state = (parts[3] || 'idle') as EnemySpriteState;
    const set = ENEMY_SPRITE_SETS[id];
    if (!set) return '';
    return set[state] || set.idle;
  }
  const canonical = resolveCanonicalEnemyRef(ref);
  if (canonical.startsWith('preset:enemy:')) {
    const id = canonical.slice('preset:enemy:'.length);
    return ENEMY_SPRITE_SETS[id]?.idle || '';
  }
  return '';
}
