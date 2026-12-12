import type {
  HeroAttackType,
  HeroGameplayConfig,
  MeleeVisualEffectType,
  Project,
  RunnerGameConfig,
  TilemapLevelData,
} from '../types/project';

export const HERO_ENGINE_GRAVITY = 1850;
export const DEFAULT_TILE_SIZE = 45;

export const HERO_LIMITS = {
  minWidthCells: 0.55,
  maxWidthCells: 1.15,
  minHeightCells: 1.0,
  maxHeightCells: 1.9,
  minSpeedPxSec: 150,
  maxSpeedPxSec: 420,
  minJumpHeightCells: 1.7,
  maxJumpHeightCells: 4.5,
  minJumpVelocityPxSec: 520,
  maxJumpVelocityPxSec: 940,
  minHp: 1,
  maxHp: 7,
  minAttackDamage: 1,
  maxAttackDamage: 3,
  minAttackCooldown: 0.25,
  maxAttackCooldown: 1.6,
  minProjectileSize: 0.5,
  maxProjectileSize: 2.5,
} as const;

export function clampNumber(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function computeJumpVelocityForCells(
  jumpHeightCells: number,
  tileSize: number = DEFAULT_TILE_SIZE,
): number {
  const safeCells = clampNumber(
    jumpHeightCells,
    HERO_LIMITS.minJumpHeightCells,
    HERO_LIMITS.maxJumpHeightCells,
  );
  const ts = Math.max(24, tileSize || DEFAULT_TILE_SIZE);
  const rawVel = Math.sqrt(2 * HERO_ENGINE_GRAVITY * safeCells * ts);
  return Math.round(
    clampNumber(rawVel, HERO_LIMITS.minJumpVelocityPxSec, HERO_LIMITS.maxJumpVelocityPxSec),
  );
}

export function computeJumpHeightCells(
  jumpVelocityPxSec: number,
  tileSize: number = DEFAULT_TILE_SIZE,
): number {
  const safeVel = clampNumber(
    Math.abs(jumpVelocityPxSec),
    HERO_LIMITS.minJumpVelocityPxSec,
    HERO_LIMITS.maxJumpVelocityPxSec,
  );
  const ts = Math.max(24, tileSize || DEFAULT_TILE_SIZE);
  const px = (safeVel * safeVel) / (2 * HERO_ENGINE_GRAVITY);
  return Number((px / ts).toFixed(2));
}

export function computeJumpDistanceCells(
  moveSpeedPxSec: number,
  jumpVelocityPxSec: number,
  tileSize: number = DEFAULT_TILE_SIZE,
): number {
  const safeSpeed = clampNumber(
    moveSpeedPxSec,
    HERO_LIMITS.minSpeedPxSec,
    HERO_LIMITS.maxSpeedPxSec,
  );
  const safeVel = clampNumber(
    Math.abs(jumpVelocityPxSec),
    HERO_LIMITS.minJumpVelocityPxSec,
    HERO_LIMITS.maxJumpVelocityPxSec,
  );
  const ts = Math.max(24, tileSize || DEFAULT_TILE_SIZE);
  const airTime = (2 * safeVel) / HERO_ENGINE_GRAVITY;
  return Number(((safeSpeed * airTime) / ts).toFixed(1));
}

export function computeSpeedForJumpDistance(
  jumpDistanceCells: number,
  jumpVelocityPxSec: number,
  tileSize: number = DEFAULT_TILE_SIZE,
): number {
  const safeVel = clampNumber(
    Math.abs(jumpVelocityPxSec),
    HERO_LIMITS.minJumpVelocityPxSec,
    HERO_LIMITS.maxJumpVelocityPxSec,
  );
  const ts = Math.max(24, tileSize || DEFAULT_TILE_SIZE);
  const airTime = Math.max(0.25, (2 * safeVel) / HERO_ENGINE_GRAVITY);
  const rawSpeed = (clampNumber(jumpDistanceCells, 2.2, 8.5) * ts) / airTime;
  return Math.round(
    clampNumber(rawSpeed, HERO_LIMITS.minSpeedPxSec, HERO_LIMITS.maxSpeedPxSec),
  );
}

export const MELEE_VISUAL_EFFECT_TYPES: readonly MeleeVisualEffectType[] = [
  'sparks',
  'arc',
  'slashes',
  'shockwave',
  'starburst',
  'none',
] as const;

export const MELEE_EFFECT_PRESETS: ReadonlyArray<{
  id: MeleeVisualEffectType;
  label: string;
  hint: string;
}> = [
  { id: 'sparks', label: 'Искры', hint: 'Разлетаются яркие искры удара' },
  { id: 'arc', label: 'Световая дуга', hint: 'Классическая волна взмаха' },
  { id: 'slashes', label: 'Двойной росчерк', hint: 'Два резких лезвия крест-накрест' },
  { id: 'shockwave', label: 'Ударная волна', hint: 'Энергетическое кольцо перед героем' },
  { id: 'starburst', label: 'Звёздная вспышка', hint: 'Яркая звезда в момент удара' },
  { id: 'none', label: 'Без эффекта', hint: 'Только анимация позы героя' },
];

export const MELEE_EFFECT_COLORS: ReadonlyArray<{
  id: string;
  label: string;
  hex: string;
}> = [
  { id: 'gold', label: 'Золотой', hex: '#FACC15' },
  { id: 'fire', label: 'Огненный', hex: '#F97316' },
  { id: 'cyan', label: 'Голубой', hex: '#38BDF8' },
  { id: 'violet', label: 'Фиолетовый', hex: '#A855F7' },
  { id: 'emerald', label: 'Изумрудный', hex: '#34D399' },
  { id: 'rose', label: 'Розовый', hex: '#FB7185' },
];

export const MELEE_SOUND_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
}> = [
  { id: 'melee-slash', label: 'Взмах клинка' },
  { id: 'melee-whoosh', label: 'Воздушный рывок' },
  { id: 'melee-punch', label: 'Мощный удар' },
  { id: 'melee-sparks', label: 'Искры и треск' },
  { id: 'melee-claw', label: 'Удар когтями' },
  { id: 'melee-magic', label: 'Магический удар' },
  { id: 'melee-heavy', label: 'Тяжёлый удар' },
  { id: 'none', label: 'Без звука' },
];

export function sanitizeMeleeVisualEffectType(raw?: string): MeleeVisualEffectType {
  if (
    raw === 'sparks' ||
    raw === 'arc' ||
    raw === 'slashes' ||
    raw === 'shockwave' ||
    raw === 'starburst' ||
    raw === 'none'
  ) {
    return raw;
  }
  return 'sparks';
}

export function sanitizeHeroAttacks(raw?: HeroAttackType[]): HeroAttackType[] {
  const set = new Set<HeroAttackType>(['stomp']);
  if (Array.isArray(raw)) {
    for (const a of raw) {
      if (a === 'stomp' || a === 'melee' || a === 'ranged') {
        set.add(a);
      }
    }
  }
  return Array.from(set);
}

export function clampHeroGameplayConfig(
  raw?: Partial<HeroGameplayConfig> | null,
  fallbackLives: number = 3,
  tileSize: number = DEFAULT_TILE_SIZE,
  fallbackTilemap?: Pick<TilemapLevelData, 'moveSpeedPxSec' | 'jumpVelocityPxSec'> | null,
): HeroGameplayConfig {
  const widthCells = Number(
    clampNumber(
      Number(raw?.widthCells) || 0.76,
      HERO_LIMITS.minWidthCells,
      HERO_LIMITS.maxWidthCells,
    ).toFixed(2),
  );
  const heightCells = Number(
    clampNumber(
      Number(raw?.heightCells) || 1.56,
      HERO_LIMITS.minHeightCells,
      HERO_LIMITS.maxHeightCells,
    ).toFixed(2),
  );

  const fallbackSpeed = Number(fallbackTilemap?.moveSpeedPxSec) || 265;
  const moveSpeedPxSec = Math.round(
    clampNumber(
      Number(raw?.moveSpeedPxSec) || fallbackSpeed,
      HERO_LIMITS.minSpeedPxSec,
      HERO_LIMITS.maxSpeedPxSec,
    ),
  );

  const fallbackVel = Number(fallbackTilemap?.jumpVelocityPxSec) || 730;
  const derivedHeightFromVel = computeJumpHeightCells(fallbackVel, tileSize);
  const jumpHeightCells = Number(
    clampNumber(
      Number(raw?.jumpHeightCells) || derivedHeightFromVel || 3.2,
      HERO_LIMITS.minJumpHeightCells,
      HERO_LIMITS.maxJumpHeightCells,
    ).toFixed(1),
  );

  const jumpVelocityPxSec = raw?.jumpVelocityPxSec
    ? Math.round(
        clampNumber(
          Number(raw.jumpVelocityPxSec),
          HERO_LIMITS.minJumpVelocityPxSec,
          HERO_LIMITS.maxJumpVelocityPxSec,
        ),
      )
    : computeJumpVelocityForCells(jumpHeightCells, tileSize);

  const maxHp = Math.round(
    clampNumber(Number(raw?.maxHp) || fallbackLives || 3, HERO_LIMITS.minHp, HERO_LIMITS.maxHp),
  );

  const attacks = sanitizeHeroAttacks(raw?.attacks);
  const attackDamage = Math.round(
    clampNumber(
      Number(raw?.attackDamage) || 1,
      HERO_LIMITS.minAttackDamage,
      HERO_LIMITS.maxAttackDamage,
    ),
  );
  const attackCooldown = Number(
    clampNumber(
      Number(raw?.attackCooldown) || 0.45,
      HERO_LIMITS.minAttackCooldown,
      HERO_LIMITS.maxAttackCooldown,
    ).toFixed(2),
  );

  const projectileSize = Number(
    clampNumber(
      Number(raw?.projectileSize) || 1,
      HERO_LIMITS.minProjectileSize,
      HERO_LIMITS.maxProjectileSize,
    ).toFixed(2),
  );
  const projectileGlow = raw?.projectileGlow !== undefined ? Boolean(raw.projectileGlow) : true;
  const projectileGlowColor = raw?.projectileGlowColor || raw?.projectileColor || '#38BDF8';
  const projectileSoundPreset = raw?.projectileSoundPreset || 'shoot-laser';
  const meleeEffectType = sanitizeMeleeVisualEffectType(raw?.meleeEffectType);
  const meleeEffectColor = raw?.meleeEffectColor || '#FACC15';
  const meleeSoundPreset = raw?.meleeSoundPreset || 'melee-slash';

  return {
    widthCells,
    heightCells,
    moveSpeedPxSec,
    jumpHeightCells,
    jumpVelocityPxSec,
    maxHp,
    attacks,
    attackDamage,
    attackCooldown,
    projectileColor: raw?.projectileColor || '#38BDF8',
    projectileSize,
    projectileGlow,
    projectileGlowColor,
    projectileSoundPreset,
    meleeEffectType,
    meleeEffectColor,
    meleeSoundPreset,
    ...(raw?.projectileSpriteRef ? { projectileSpriteRef: raw.projectileSpriteRef } : {}),
    ...(raw?.projectileTitle ? { projectileTitle: raw.projectileTitle } : {}),
  };
}

export function resolveEffectiveHeroConfig(
  projectOrRunner: Project | RunnerGameConfig,
  levelIdx: number = 0,
): HeroGameplayConfig {
  const runner = 'runnerGame' in projectOrRunner ? projectOrRunner.runnerGame : projectOrRunner;
  const lvl = runner.levels[levelIdx] ?? runner.levels[0];
  const ts = lvl?.tilemap?.tileSize || DEFAULT_TILE_SIZE;
  return clampHeroGameplayConfig(
    runner.character?.gameplay,
    runner.lives,
    ts,
    lvl?.tilemap,
  );
}

export interface HeroWorldRenderMetrics {
  hitW: number;
  hitH: number;
  drawBoxH: number;
  drawMaxW: number;
}

export function computeHeroWorldMetrics(
  tileSize: number = DEFAULT_TILE_SIZE,
  gameplay?: Partial<Pick<HeroGameplayConfig, 'widthCells' | 'heightCells'>> | null,
  charScale: number = 1,
): HeroWorldRenderMetrics {
  const ts = Math.max(20, tileSize || DEFAULT_TILE_SIZE);
  const wCells = clampNumber(
    Number(gameplay?.widthCells) || 0.76,
    HERO_LIMITS.minWidthCells,
    HERO_LIMITS.maxWidthCells,
  );
  const hCells = clampNumber(
    Number(gameplay?.heightCells) || 1.56,
    HERO_LIMITS.minHeightCells,
    HERO_LIMITS.maxHeightCells,
  );
  const s = clampNumber(Number(charScale) || 1, 0.6, 1.8);
  const physWScale = clampNumber(s, 0.85, 1.15);
  return {
    hitW: Math.round(clampNumber(ts * wCells * physWScale, Math.round(ts * 0.48), Math.round(ts * 0.78))),
    hitH: Math.round(clampNumber(ts * hCells * s, Math.round(ts * 0.9), Math.round(ts * 2.4))),
    drawBoxH: Math.round(clampNumber(ts * hCells * 1.06 * s, Math.round(ts * 0.95), 240)),
    drawMaxW: Math.round(clampNumber(ts * wCells * 1.48 * s, Math.round(ts * 0.7), 240)),
  };
}

export interface HeroIdleCandidate {
  ref: string;
  source: 'poses.idle' | 'idleFrames' | 'lesson1HeroRef' | 'project.assets' | 'preset';
}

export function resolveProjectHeroIdleCandidates(
  project: Pick<Project, 'runnerGame' | 'assets'>,
  presetIdleRef?: string,
): HeroIdleCandidate[] {
  const char = project.runnerGame?.character;
  const seen = new Set<string>();
  const out: HeroIdleCandidate[] = [];

  const push = (ref: string | undefined, source: HeroIdleCandidate['source']) => {
    const clean = (ref || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push({ ref: clean, source });
  };

  push(char?.poses?.idle, 'poses.idle');
  push(char?.idleFrames?.[0], 'idleFrames');
  push(char?.lesson1HeroRef, 'lesson1HeroRef');

  const assets = project.assets || [];
  for (const a of assets) {
    if (a.poseSlot === 'idle') {
      push(`blob:${a.assetId}`, 'project.assets');
    }
  }
  for (const a of assets) {
    if (a.assetId.startsWith('l1-hero-')) {
      push(`blob:${a.assetId}`, 'project.assets');
    }
  }
  for (const a of assets) {
    if (
      a.purpose === 'character' &&
      (!a.poseSlot || a.poseSlot === 'idle') &&
      !a.assetId.startsWith('l3-attack-') &&
      !a.assetId.startsWith('l3-projectile-')
    ) {
      push(`blob:${a.assetId}`, 'project.assets');
    }
  }

  push(presetIdleRef, 'preset');
  return out;
}

