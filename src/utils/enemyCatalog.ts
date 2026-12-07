import type {
  EnemyAttackType,
  EnemyBehavior,
  EnemyMovementType,
  EnemyProfileConfig,
  EnemyTier,
  ObjectItemSettings,
  ThemeId,
} from '../types/project';
import { resolveCanonicalEnemyRef } from './enemySprites';
import { svgToDataUri } from './platformSets';

export interface BuiltinEnemyDefinition {
  ref: string;
  id: string;
  title: string;
  description: string;
  tier: EnemyTier;
  movementType: EnemyMovementType;
  canFly: boolean;
  allowedBehaviors: EnemyBehavior[];
  allowedAttackTypes: EnemyAttackType[];
  themes: ThemeId[];
  profile: EnemyProfileConfig;
  svgMarkup: string;
}

export interface EnemyCapabilities {
  canFly: boolean;
  movementType: EnemyMovementType;
  supportsRanged: boolean;
  allowedBehaviors: EnemyBehavior[];
  allowedAttackTypes: EnemyAttackType[];
}

export const ENEMY_TIER_LABELS: Record<EnemyTier, string> = {
  normal: 'Обычные',
  elite: 'Усиленные',
  boss: 'Боссы',
};

export const ENEMY_MOVEMENT_LABELS: Record<EnemyMovementType, string> = {
  ground: 'Наземные',
  air: 'Воздушные',
  boss: 'Боссы',
};

export const ENEMY_MOVEMENT_BADGES: Record<EnemyMovementType, string> = {
  ground: 'Наземный',
  air: 'Воздушный',
  boss: 'Босс',
};

export const ENEMY_BEHAVIOR_LABELS: Record<EnemyBehavior, string> = {
  patrol: 'Патрулирует участок',
  fly: 'Летает и пикирует',
  guard: 'Охраняет и атакует вблизи',
  chase: 'Замечает и преследует героя',
  ranged: 'Стреляет издалека',
};

export const ENEMY_BEHAVIOR_EXPLANATIONS: Record<EnemyBehavior, string> = {
  patrol: 'Ходит влево-вправо по своей платформе и сталкивается с героем при касании.',
  fly: 'Летает в воздухе по горизонтали и высоте, замечает героя, пикирует в погоню и плавно возвращается назад.',
  guard: 'Стоит на своём посту и следит за проходом; бросается на героя, если тот подходит близко, затем возвращается на пост.',
  chase: 'Замечает героя на расстоянии и быстро бежит за ним по своей площадке.',
  ranged: 'Держит дистанцию и стреляет в героя, когда он попадает в зону обзора.',
};

export const ENEMY_ATTACK_TYPE_LABELS: Record<EnemyAttackType, string> = {
  contact: 'Касание',
  melee: 'Ближний удар',
  ranged: 'Выстрел',
};

export const BUILTIN_ENEMY_CATALOG: BuiltinEnemyDefinition[] = [
  {
    ref: 'preset:enemy:slime',
    id: 'slime',
    title: 'Лесной слизень',
    description: 'Живой изумрудный слизень с листком на макушке, патрулирует лесную тропу',
    tier: 'normal',
    movementType: 'ground',
    canFly: false,
    allowedBehaviors: ['patrol', 'chase', 'guard'],
    allowedAttackTypes: ['contact', 'melee'],
    themes: ['forest', 'underwater', 'clouds'],
    profile: {
      name: 'Лесной слизень',
      description: 'Прыгучий слизень, патрулирует тропу',
      tier: 'normal',
      movementType: 'ground',
      hp: 1,
      maxHp: 1,
      speed: 78,
      damage: 1,
      detectRadius: 150,
      attackRange: 38,
      attackType: 'contact',
      behavior: 'patrol',
      patrolSpan: 130,
      attackCooldown: 1.0,
      rewardPoints: 25,
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <ellipse cx="48" cy="84" rx="34" ry="7" fill="rgba(15,23,42,0.28)"/>
      <path d="M16 64 C16 36, 30 22, 48 22 C66 22, 80 36, 80 64 C80 77, 70 83, 48 83 C26 83, 16 77, 16 64 Z" fill="#22C55E" stroke="#14532D" stroke-width="3.5"/>
      <path d="M23 62 C23 41, 34 29, 48 29 C62 29, 73 41, 73 62 C73 71, 64 76, 48 76 C32 76, 23 71, 23 62 Z" fill="#4ADE80"/>
      <ellipse cx="35" cy="39" rx="9" ry="5" transform="rotate(-22 35 39)" fill="#BBF7D0" opacity="0.85"/>
      <path d="M47 23 C45 13, 52 7, 58 10 C55 15, 52 19, 49 23 Z" fill="#16A34A" stroke="#14532D" stroke-width="2.2"/>
      <circle cx="37" cy="54" r="7" fill="#FFFFFF" stroke="#14532D" stroke-width="2"/>
      <circle cx="59" cy="54" r="7" fill="#FFFFFF" stroke="#14532D" stroke-width="2"/>
      <circle cx="39" cy="54" r="3.4" fill="#0F172A"/>
      <circle cx="61" cy="54" r="3.4" fill="#0F172A"/>
      <path d="M42 66 Q48 70 54 66" fill="none" stroke="#14532D" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:bat',
    id: 'bat',
    title: 'Летучая мышь',
    description: 'Размашистые перепончатые крылья и острые клыки: парит в воздухе и пикирует на героя',
    tier: 'normal',
    movementType: 'air',
    canFly: true,
    allowedBehaviors: ['fly', 'chase'],
    allowedAttackTypes: ['melee', 'contact'],
    themes: ['forest', 'clouds', 'ice', 'desert'],
    profile: {
      name: 'Летучая мышь',
      description: 'Парит в воздухе и пикирует на героя',
      tier: 'normal',
      movementType: 'air',
      hp: 1,
      maxHp: 1,
      speed: 118,
      damage: 1,
      detectRadius: 245,
      attackRange: 54,
      attackType: 'melee',
      behavior: 'fly',
      patrolSpan: 180,
      attackCooldown: 1.2,
      rewardPoints: 30,
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <path d="M48 44 C34 24, 10 22, 4 38 C13 44, 15 55, 11 63 C22 57, 30 60, 36 65 Z" fill="#6D28D9" stroke="#2E1065" stroke-width="3" stroke-linejoin="round"/>
      <path d="M48 44 C62 24, 86 22, 92 38 C83 44, 81 55, 85 63 C74 57, 66 60, 60 65 Z" fill="#6D28D9" stroke="#2E1065" stroke-width="3" stroke-linejoin="round"/>
      <path d="M24 38 L16 54 M32 42 L26 57 M72 38 L80 54 M64 42 L70 57" stroke="#A78BFA" stroke-width="2" stroke-linecap="round"/>
      <polygon points="35,34 39,14 46,30" fill="#7C3AED" stroke="#2E1065" stroke-width="2.5"/>
      <polygon points="61,34 57,14 50,30" fill="#7C3AED" stroke="#2E1065" stroke-width="2.5"/>
      <ellipse cx="48" cy="52" rx="18" ry="20" fill="#4C1D95" stroke="#2E1065" stroke-width="3"/>
      <ellipse cx="48" cy="57" rx="11" ry="12" fill="#8B5CF6" opacity="0.55"/>
      <circle cx="41" cy="48" r="4.6" fill="#FACC15"/>
      <circle cx="55" cy="48" r="4.6" fill="#FACC15"/>
      <circle cx="42" cy="48" r="1.9" fill="#1E1B4B"/>
      <circle cx="54" cy="48" r="1.9" fill="#1E1B4B"/>
      <polygon points="43,59 45,65 47,59" fill="#FFFFFF"/>
      <polygon points="49,59 51,65 53,59" fill="#FFFFFF"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:guard-dog',
    id: 'guard-dog',
    title: 'Злая механическая собака',
    description: 'Зубастый робо-пёс в стальной броне с оранжевыми сенсорами: охраняет пост и бросается в рывок',
    tier: 'normal',
    movementType: 'ground',
    canFly: false,
    allowedBehaviors: ['guard', 'chase', 'patrol'],
    allowedAttackTypes: ['melee', 'contact'],
    themes: ['forest', 'desert', 'clouds', 'cyber'],
    profile: {
      name: 'Злая механическая собака',
      description: 'Сторожит участок и стремительно бросается на героя вблизи',
      tier: 'normal',
      movementType: 'ground',
      hp: 2,
      maxHp: 2,
      speed: 112,
      damage: 1,
      detectRadius: 215,
      attackRange: 52,
      attackType: 'melee',
      behavior: 'guard',
      patrolSpan: 155,
      attackCooldown: 1.15,
      rewardPoints: 40,
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <ellipse cx="48" cy="86" rx="30" ry="6" fill="rgba(15,23,42,0.28)"/>
      <path d="M18 54 C10 46, 10 34, 18 32 C20 40, 22 46, 26 52 Z" fill="#B45309" stroke="#451A03" stroke-width="3" stroke-linejoin="round"/>
      <rect x="26" y="64" width="12" height="19" rx="5" fill="#92400E" stroke="#451A03" stroke-width="2.8"/>
      <rect x="54" y="64" width="12" height="19" rx="5" fill="#92400E" stroke="#451A03" stroke-width="2.8"/>
      <ellipse cx="44" cy="58" rx="22" ry="16" fill="#D97706" stroke="#451A03" stroke-width="3"/>
      <ellipse cx="44" cy="61" rx="13" ry="9" fill="#FDE68A"/>
      <rect x="46" y="42" width="22" height="8" rx="4" fill="#EF4444" stroke="#451A03" stroke-width="2.2"/>
      <polygon points="52,42 55,36 58,42" fill="#FACC15" stroke="#451A03" stroke-width="1.4"/>
      <polygon points="60,42 63,36 66,42" fill="#FACC15" stroke="#451A03" stroke-width="1.4"/>
      <polygon points="44,32 49,14 58,28" fill="#B45309" stroke="#451A03" stroke-width="2.8" stroke-linejoin="round"/>
      <polygon points="64,30 72,14 75,32" fill="#B45309" stroke="#451A03" stroke-width="2.8" stroke-linejoin="round"/>
      <ellipse cx="62" cy="36" rx="18" ry="15" fill="#F59E0B" stroke="#451A03" stroke-width="3"/>
      <ellipse cx="74" cy="40" rx="11" ry="8" fill="#FDE68A" stroke="#451A03" stroke-width="2.5"/>
      <ellipse cx="82" cy="38" rx="4.5" ry="3.5" fill="#1E293B"/>
      <circle cx="62" cy="33" r="4.2" fill="#FFFFFF" stroke="#451A03" stroke-width="1.8"/>
      <circle cx="63.5" cy="33" r="2.2" fill="#0F172A"/>
      <path d="M56 26 L68 29" stroke="#451A03" stroke-width="3" stroke-linecap="round"/>
      <polygon points="71,44 74,49 77,44" fill="#FFFFFF"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:spark',
    id: 'spark',
    title: 'Кибер-искра',
    description: 'Шустрый плазменный элемент с молниями и визором, быстро бежит за героем',
    tier: 'normal',
    movementType: 'ground',
    canFly: false,
    allowedBehaviors: ['chase', 'patrol', 'guard'],
    allowedAttackTypes: ['contact', 'melee'],
    themes: ['cyber'],
    profile: {
      name: 'Кибер-искра',
      description: 'Шустрый энерго-враг, бросается к герою',
      tier: 'normal',
      movementType: 'ground',
      hp: 1,
      maxHp: 1,
      speed: 128,
      damage: 1,
      detectRadius: 210,
      attackRange: 44,
      attackType: 'melee',
      behavior: 'chase',
      patrolSpan: 150,
      attackCooldown: 1.0,
      rewardPoints: 30,
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <ellipse cx="48" cy="86" rx="22" ry="5" fill="rgba(56,189,248,0.28)"/>
      <polygon points="48,6 59,28 84,18 68,42 90,56 64,62 72,86 48,70 24,86 32,62 6,56 28,42 12,18 37,28" fill="#FACC15" stroke="#B45309" stroke-width="2.8" stroke-linejoin="round"/>
      <circle cx="48" cy="48" r="20" fill="#0F172A" stroke="#38BDF8" stroke-width="3"/>
      <circle cx="48" cy="48" r="14" fill="#F97316"/>
      <circle cx="42" cy="46" r="4.5" fill="#FFFFFF"/>
      <circle cx="54" cy="46" r="4.5" fill="#FFFFFF"/>
      <circle cx="43.5" cy="46" r="2" fill="#0F172A"/>
      <circle cx="55.5" cy="46" r="2" fill="#0F172A"/>
      <path d="M41 55 L48 59 L55 55" fill="none" stroke="#FEF08A" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:golem',
    id: 'golem',
    title: 'Каменный голем',
    description: 'Коренастый валунный страж с зелёным мхом и светящимися оранжевыми рунами',
    tier: 'elite',
    movementType: 'ground',
    canFly: false,
    allowedBehaviors: ['guard', 'patrol', 'chase'],
    allowedAttackTypes: ['melee', 'contact'],
    themes: ['forest', 'desert', 'ice', 'underwater'],
    profile: {
      name: 'Каменный голем',
      description: 'Бронированный мшистый страж с высокой прочностью',
      tier: 'elite',
      movementType: 'ground',
      hp: 3,
      maxHp: 3,
      speed: 70,
      damage: 1,
      detectRadius: 200,
      attackRange: 58,
      attackType: 'melee',
      behavior: 'guard',
      patrolSpan: 110,
      attackCooldown: 1.4,
      rewardPoints: 60,
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <ellipse cx="48" cy="88" rx="34" ry="6" fill="rgba(41,37,36,0.34)"/>
      <ellipse cx="33" cy="77" rx="11" ry="10" fill="#57534E" stroke="#292524" stroke-width="3"/>
      <ellipse cx="63" cy="77" rx="11" ry="10" fill="#57534E" stroke="#292524" stroke-width="3"/>
      <circle cx="17" cy="52" r="12" fill="#78716C" stroke="#292524" stroke-width="3"/>
      <circle cx="79" cy="52" r="12" fill="#78716C" stroke="#292524" stroke-width="3"/>
      <path d="M22 46 C18 26, 32 16, 48 16 C64 16, 78 26, 74 46 C72 64, 62 72, 48 72 C34 72, 24 64, 22 46 Z" fill="#A8A29E" stroke="#292524" stroke-width="3.5"/>
      <path d="M25 32 Q36 15 54 18 Q65 21 70 30 Q54 27 42 33 Z" fill="#22C55E" stroke="#14532D" stroke-width="2"/>
      <path d="M12 43 Q19 36 27 44" fill="none" stroke="#16A34A" stroke-width="4" stroke-linecap="round"/>
      <path d="M69 44 Q77 36 84 43" fill="none" stroke="#16A34A" stroke-width="4" stroke-linecap="round"/>
      <path d="M36 45 L45 52 L41 62" fill="none" stroke="#F59E0B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="40" cy="39" r="4.5" fill="#292524"/>
      <circle cx="56" cy="39" r="4.5" fill="#292524"/>
      <circle cx="40" cy="39" r="2.4" fill="#FBBF24"/>
      <circle cx="56" cy="39" r="2.4" fill="#FBBF24"/>
      <path d="M40 58 Q48 53 56 58" fill="none" stroke="#292524" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:forest-monster',
    id: 'forest-monster',
    title: 'Лесной монстр',
    description: 'Древний страж чащи из коры, рогов и светящихся спор: охраняет лесные платформы',
    tier: 'elite',
    movementType: 'ground',
    canFly: false,
    allowedBehaviors: ['guard', 'chase', 'patrol'],
    allowedAttackTypes: ['melee', 'contact'],
    themes: ['forest', 'clouds'],
    profile: {
      name: 'Лесной монстр',
      description: 'Сильный лесной дух из коры и мха, атакует когтями вблизи',
      tier: 'elite',
      movementType: 'ground',
      hp: 3,
      maxHp: 3,
      speed: 86,
      damage: 1,
      detectRadius: 215,
      attackRange: 56,
      attackType: 'melee',
      behavior: 'guard',
      patrolSpan: 135,
      attackCooldown: 1.35,
      rewardPoints: 60,
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <ellipse cx="48" cy="87" rx="30" ry="6" fill="rgba(20,83,45,0.3)"/>
      <path d="M30 28 C22 14, 14 14, 16 26 C22 28, 26 32, 30 34 Z" fill="#78350F" stroke="#451A03" stroke-width="2.5"/>
      <path d="M66 28 C74 14, 82 14, 80 26 C74 28, 70 32, 66 34 Z" fill="#78350F" stroke="#451A03" stroke-width="2.5"/>
      <path d="M24 44 C22 24, 34 18, 48 18 C62 18, 74 24, 72 44 L70 76 C60 82, 36 82, 26 76 Z" fill="#5C3A21" stroke="#2D1A0E" stroke-width="3"/>
      <path d="M26 34 Q48 22 70 34 Q62 42 48 39 Q34 42 26 34 Z" fill="#22C55E" stroke="#14532D" stroke-width="2"/>
      <circle cx="38" cy="48" r="4.5" fill="#A3E635"/>
      <circle cx="58" cy="48" r="4.5" fill="#A3E635"/>
      <path d="M40 62 L44 58 L48 63 L52 58 L56 62" fill="none" stroke="#FEF08A" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:mini-dragon',
    id: 'mini-dragon',
    title: 'Маленький дракон',
    description: 'Крылатый дракончик с пламенным гребнем: парит в небе и дышит огнём',
    tier: 'elite',
    movementType: 'air',
    canFly: true,
    allowedBehaviors: ['fly', 'chase', 'ranged'],
    allowedAttackTypes: ['ranged', 'melee', 'contact'],
    themes: ['forest', 'desert', 'ice', 'clouds'],
    profile: {
      name: 'Маленький дракон',
      description: 'Крылатый дракон: летает в небе, преследует героя и дышит огнём',
      tier: 'elite',
      movementType: 'air',
      hp: 2,
      maxHp: 2,
      speed: 116,
      damage: 1,
      detectRadius: 265,
      attackRange: 210,
      attackType: 'ranged',
      behavior: 'fly',
      patrolSpan: 190,
      attackCooldown: 1.75,
      rewardPoints: 55,
      projectileColor: '#F97316',
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <path d="M38 40 C20 20, 6 22, 8 42 C16 44, 24 48, 32 54 Z" fill="#FB923C" stroke="#7C2D12" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M56 36 C74 14, 88 18, 86 38 C78 40, 70 46, 62 52 Z" fill="#FB923C" stroke="#7C2D12" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M26 56 C16 64, 14 74, 24 78 L34 66 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="48" cy="58" rx="18" ry="18" fill="#EF4444" stroke="#7F1D1D" stroke-width="3"/>
      <ellipse cx="50" cy="62" rx="10" ry="11" fill="#FDE047"/>
      <polygon points="44,24 40,11 50,21" fill="#FACC15" stroke="#78350F" stroke-width="2"/>
      <polygon points="56,22 60,10 64,23" fill="#FACC15" stroke="#78350F" stroke-width="2"/>
      <path d="M36 36 C36 22, 52 18, 66 24 C76 28, 80 38, 72 44 C64 49, 44 48, 36 36 Z" fill="#DC2626" stroke="#7F1D1D" stroke-width="3"/>
      <circle cx="56" cy="31" r="4.5" fill="#FEF08A" stroke="#7F1D1D" stroke-width="1.8"/>
      <circle cx="57.5" cy="31" r="2.2" fill="#0F172A"/>
      <path d="M76 38 C84 34, 89 39, 85 45 C81 47, 77 44, 76 38 Z" fill="#F97316"/>
      <circle cx="84" cy="40" r="3" fill="#FEF08A"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:sky-griffin',
    id: 'sky-griffin',
    title: 'Небесный грифон',
    description: 'Крылатый лазурно-золотой хищник: парит высоко в небе и стремительно атакует с воздуха',
    tier: 'elite',
    movementType: 'air',
    canFly: true,
    allowedBehaviors: ['fly', 'chase', 'ranged'],
    allowedAttackTypes: ['melee', 'ranged', 'contact'],
    themes: ['clouds', 'forest', 'ice', 'desert'],
    profile: {
      name: 'Небесный грифон',
      description: 'Воздушный страж небесных платформ с быстрым пикирующим ударом',
      tier: 'elite',
      movementType: 'air',
      hp: 2,
      maxHp: 2,
      speed: 122,
      damage: 1,
      detectRadius: 270,
      attackRange: 64,
      attackType: 'melee',
      behavior: 'fly',
      patrolSpan: 200,
      attackCooldown: 1.5,
      rewardPoints: 55,
      projectileColor: '#38BDF8',
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <path d="M38 42 C18 16, 4 22, 8 42 C18 44, 26 48, 34 54 Z" fill="#38BDF8" stroke="#0C4A6E" stroke-width="2.8"/>
      <path d="M58 40 C78 14, 92 20, 88 40 C78 42, 70 46, 62 52 Z" fill="#38BDF8" stroke="#0C4A6E" stroke-width="2.8"/>
      <ellipse cx="48" cy="56" rx="18" ry="17" fill="#0284C7" stroke="#0C4A6E" stroke-width="3"/>
      <circle cx="48" cy="34" r="14" fill="#FDE68A" stroke="#78350F" stroke-width="2.8"/>
      <polygon points="56,34 72,38 56,43" fill="#F59E0B" stroke="#78350F" stroke-width="2"/>
      <circle cx="52" cy="32" r="3.5" fill="#0F172A"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:bot',
    id: 'bot',
    title: 'Робот-страж',
    description: 'Боевой мех в титановом корпусе с плазменной пушкой и голо-визором',
    tier: 'elite',
    movementType: 'ground',
    canFly: false,
    allowedBehaviors: ['ranged', 'guard', 'patrol', 'chase'],
    allowedAttackTypes: ['ranged', 'melee', 'contact'],
    themes: ['cyber', 'space'],
    profile: {
      name: 'Робот-страж',
      description: 'Замечает героя издалека и стреляет импульсами',
      tier: 'elite',
      movementType: 'ground',
      hp: 2,
      maxHp: 2,
      speed: 84,
      damage: 1,
      detectRadius: 310,
      attackRange: 270,
      attackType: 'ranged',
      behavior: 'ranged',
      patrolSpan: 145,
      attackCooldown: 1.85,
      rewardPoints: 50,
      projectileColor: '#38BDF8',
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <ellipse cx="48" cy="86" rx="26" ry="5.5" fill="rgba(56,189,248,0.28)"/>
      <line x1="48" y1="8" x2="48" y2="21" stroke="#38BDF8" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="48" cy="8" r="4.5" fill="#FACC15" stroke="#0F172A" stroke-width="2"/>
      <rect x="26" y="21" width="44" height="32" rx="11" fill="#334155" stroke="#0F172A" stroke-width="3"/>
      <rect x="31" y="28" width="34" height="16" rx="6" fill="#0F172A"/>
      <circle cx="41" cy="36" r="4" fill="#22D3EE"/>
      <circle cx="55" cy="36" r="4" fill="#22D3EE"/>
      <rect x="29" y="54" width="38" height="24" rx="8" fill="#475569" stroke="#0F172A" stroke-width="3"/>
      <rect x="65" y="54" width="18" height="10" rx="4" fill="#7C3AED" stroke="#0F172A" stroke-width="2.5"/>
      <circle cx="83" cy="59" r="3.5" fill="#38BDF8"/>
      <rect x="38" y="61" width="20" height="8" rx="4" fill="#22D3EE"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:drone',
    id: 'drone',
    title: 'Патрульный дрон',
    description: 'Аэродинамический реактивный дрон с неоновыми роторами и лазерным прицелом',
    tier: 'elite',
    movementType: 'air',
    canFly: true,
    allowedBehaviors: ['fly', 'ranged'],
    allowedAttackTypes: ['ranged', 'contact'],
    themes: ['space', 'cyber'],
    profile: {
      name: 'Патрульный дрон',
      description: 'Воздушный дрон с лазерным прицелом',
      tier: 'elite',
      movementType: 'air',
      hp: 2,
      maxHp: 2,
      speed: 112,
      damage: 1,
      detectRadius: 280,
      attackRange: 230,
      attackType: 'ranged',
      behavior: 'ranged',
      patrolSpan: 170,
      attackCooldown: 2.0,
      rewardPoints: 50,
      projectileColor: '#F43F5E',
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <ellipse cx="22" cy="28" rx="14" ry="5" fill="#38BDF8" opacity="0.45"/>
      <ellipse cx="74" cy="28" rx="14" ry="5" fill="#38BDF8" opacity="0.45"/>
      <rect x="10" y="25" width="24" height="5" rx="2.5" fill="#CBD5E1"/>
      <rect x="62" y="25" width="24" height="5" rx="2.5" fill="#CBD5E1"/>
      <line x1="22" y1="30" x2="26" y2="42" stroke="#475569" stroke-width="4"/>
      <line x1="74" y1="30" x2="70" y2="42" stroke="#475569" stroke-width="4"/>
      <path d="M18 52 L28 36 L68 36 L78 52 L66 68 L30 68 Z" fill="#1E293B" stroke="#38BDF8" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="48" cy="52" r="11" fill="#F43F5E" stroke="#FFFFFF" stroke-width="2.5"/>
      <circle cx="45" cy="49" r="3.5" fill="#FFE4E6"/>
      <path d="M35 68 L40 78 M61 68 L56 78" stroke="#64748B" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:crab',
    id: 'crab',
    title: 'Коралловый краб',
    description: 'Быстрый защитник рифа с коралловым панцирем и мощными клешнями',
    tier: 'elite',
    movementType: 'ground',
    canFly: false,
    allowedBehaviors: ['chase', 'patrol', 'guard'],
    allowedAttackTypes: ['melee', 'contact'],
    themes: ['underwater'],
    profile: {
      name: 'Коралловый краб',
      description: 'Быстрый защитник рифа с клешнями',
      tier: 'elite',
      movementType: 'ground',
      hp: 2,
      maxHp: 2,
      speed: 96,
      damage: 1,
      detectRadius: 190,
      attackRange: 50,
      attackType: 'melee',
      behavior: 'chase',
      patrolSpan: 140,
      attackCooldown: 1.15,
      rewardPoints: 45,
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <path d="M22 44 C10 34, 12 20, 24 22 C24 30, 29 33, 30 40 Z" fill="#FB7185" stroke="#881337" stroke-width="3"/>
      <path d="M74 44 C86 34, 84 20, 72 22 C72 30, 67 33, 66 40 Z" fill="#FB7185" stroke="#881337" stroke-width="3"/>
      <path d="M22 66 L12 78 M30 70 L24 83 M74 66 L84 78 M66 70 L72 83" stroke="#E11D48" stroke-width="4.5" stroke-linecap="round"/>
      <ellipse cx="48" cy="58" rx="28" ry="20" fill="#F43F5E" stroke="#881337" stroke-width="3.2"/>
      <circle cx="38" cy="46" r="6" fill="#FFFFFF" stroke="#881337" stroke-width="2"/>
      <circle cx="58" cy="46" r="6" fill="#FFFFFF" stroke="#881337" stroke-width="2"/>
      <circle cx="39" cy="46" r="2.8" fill="#0F172A"/>
      <circle cx="57" cy="46" r="2.8" fill="#0F172A"/>
      <path d="M40 62 Q48 67 56 62" fill="none" stroke="#881337" stroke-width="2.8" stroke-linecap="round"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:ghost',
    id: 'ghost',
    title: 'Ледяной дух',
    description: 'Полупрозрачный крио-дух со снежной короной: парит над уступами и мечет ледяные сферы',
    tier: 'elite',
    movementType: 'air',
    canFly: true,
    allowedBehaviors: ['fly', 'ranged'],
    allowedAttackTypes: ['ranged', 'contact'],
    themes: ['ice', 'clouds'],
    profile: {
      name: 'Ледяной дух',
      description: 'Парит над уступами и мечет ледяные сферы',
      tier: 'elite',
      movementType: 'air',
      hp: 2,
      maxHp: 2,
      speed: 95,
      damage: 1,
      detectRadius: 240,
      attackRange: 210,
      attackType: 'ranged',
      behavior: 'fly',
      patrolSpan: 170,
      attackCooldown: 2.1,
      rewardPoints: 50,
      projectileColor: '#67E8F9',
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <path d="M22 50 C22 25, 34 15, 48 15 C62 15, 74 25, 74 50 L74 79 L63 70 L53 80 L43 70 L33 80 L22 72 Z" fill="#BAE6FD" stroke="#0369A1" stroke-width="3" stroke-linejoin="round"/>
      <path d="M29 49 C29 30, 38 22, 48 22 C58 22, 67 30, 67 49 L67 66 L29 66 Z" fill="#E0F2FE" opacity="0.75"/>
      <circle cx="39" cy="45" r="5" fill="#0C4A6E"/>
      <circle cx="57" cy="45" r="5" fill="#0C4A6E"/>
      <circle cx="40.5" cy="43.5" r="1.8" fill="#67E8F9"/>
      <circle cx="58.5" cy="43.5" r="1.8" fill="#67E8F9"/>
      <ellipse cx="48" cy="57" rx="5" ry="4" fill="#0369A1"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:beetle',
    id: 'beetle',
    title: 'Рогатый жук',
    description: 'Изумрудно-золотой фантастический скарабей с ветвистым рогом и жвалами-тараном',
    tier: 'elite',
    movementType: 'ground',
    canFly: false,
    allowedBehaviors: ['chase', 'patrol', 'guard'],
    allowedAttackTypes: ['melee', 'contact'],
    themes: ['desert'],
    profile: {
      name: 'Рогатый жук',
      description: 'Быстро бежит по песку и таранит преграды',
      tier: 'elite',
      movementType: 'ground',
      hp: 2,
      maxHp: 2,
      speed: 108,
      damage: 1,
      detectRadius: 215,
      attackRange: 46,
      attackType: 'melee',
      behavior: 'chase',
      patrolSpan: 160,
      attackCooldown: 1.15,
      rewardPoints: 45,
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <ellipse cx="46" cy="84" rx="34" ry="6" fill="rgba(15,23,42,0.28)"/>
      <path d="M20 66 L10 78 M36 70 L28 82 M52 70 L50 82 M64 66 L72 78" stroke="#451A03" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M62 44 C78 36, 86 22, 90 14 C82 22, 72 26, 62 30 Z" fill="#FACC15" stroke="#78350F" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M68 54 C80 54, 88 47, 92 40 C83 45, 76 47, 68 47 Z" fill="#F59E0B" stroke="#78350F" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M12 58 C12 32, 34 24, 52 28 C66 32, 72 44, 70 60 C64 68, 22 70, 12 58 Z" fill="#0F766E" stroke="#134E4A" stroke-width="3.2"/>
      <path d="M16 54 C18 35, 36 30, 50 33 L44 62 C28 62, 18 59, 16 54 Z" fill="#14B8A6"/>
      <path d="M46 30 L56 62" stroke="#134E4A" stroke-width="2.8"/>
      <ellipse cx="32" cy="43" rx="9" ry="4" transform="rotate(-18 32 43)" fill="#99F6E4" opacity="0.7"/>
      <circle cx="62" cy="43" r="5" fill="#FEF08A" stroke="#78350F" stroke-width="2"/>
      <circle cx="63.5" cy="43" r="2.2" fill="#DC2626"/>
    </svg>`,
  },
  // === BOSSES ===
  {
    ref: 'preset:enemy:boss-forest',
    id: 'boss-forest',
    title: 'Король Шипов',
    description: 'Шипастый древесный король в золотой короне: рывки, удары по арене и вторая фаза ярости',
    tier: 'boss',
    movementType: 'boss',
    canFly: false,
    allowedBehaviors: ['chase', 'guard', 'ranged'],
    allowedAttackTypes: ['ranged', 'melee'],
    themes: ['forest', 'desert', 'underwater', 'clouds'],
    profile: {
      name: 'Король Шипов',
      description: 'Лесной босс: чередует патруль, рывки и залпы шипов',
      tier: 'boss',
      movementType: 'boss',
      hp: 8,
      maxHp: 8,
      speed: 96,
      damage: 1,
      detectRadius: 340,
      attackRange: 260,
      attackType: 'ranged',
      behavior: 'chase',
      patrolSpan: 240,
      attackCooldown: 1.6,
      rewardPoints: 150,
      rewardDrop: 'heart',
      bossPhaseThreshold: 0.5,
      projectileColor: '#F97316',
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
      <ellipse cx="60" cy="108" rx="44" ry="8" fill="rgba(15,23,42,0.35)"/>
      <polygon points="34,26 42,8 52,22 60,6 68,22 78,8 86,26" fill="#FACC15" stroke="#713F12" stroke-width="3" stroke-linejoin="round"/>
      <path d="M22 62 C22 30, 38 20, 60 20 C82 20, 98 30, 98 62 C98 88, 84 102, 60 102 C36 102, 22 88, 22 62 Z" fill="#B91C1C" stroke="#450A0A" stroke-width="4"/>
      <path d="M30 62 C30 38, 42 29, 60 29 C78 29, 90 38, 90 62 C90 80, 78 91, 60 91 C42 91, 30 80, 30 62 Z" fill="#EF4444"/>
      <polygon points="14,56 26,48 26,64" fill="#FACC15" stroke="#450A0A" stroke-width="2.5"/>
      <polygon points="106,56 94,48 94,64" fill="#FACC15" stroke="#450A0A" stroke-width="2.5"/>
      <rect x="34" y="45" width="20" height="10" rx="4" fill="#FFFFFF" stroke="#450A0A" stroke-width="2.5"/>
      <rect x="66" y="45" width="20" height="10" rx="4" fill="#FFFFFF" stroke="#450A0A" stroke-width="2.5"/>
      <circle cx="46" cy="50" r="3.8" fill="#1E1B4B"/>
      <circle cx="74" cy="50" r="3.8" fill="#1E1B4B"/>
      <path d="M40 72 L48 66 L56 73 L64 66 L72 73 L80 68" fill="none" stroke="#FEF08A" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:boss-titan',
    id: 'boss-titan',
    title: 'Древний Титан',
    description: 'Колоссальный рогатый владыка в золочёной тёмной броне с кристальным сердцем (не похож на голема)',
    tier: 'boss',
    movementType: 'boss',
    canFly: false,
    allowedBehaviors: ['guard', 'chase', 'ranged'],
    allowedAttackTypes: ['melee', 'ranged'],
    themes: ['forest', 'desert', 'ice', 'underwater'],
    profile: {
      name: 'Древний Титан',
      description: 'Гигантский страж: бросается в таран и швыряет кристаллы',
      tier: 'boss',
      movementType: 'boss',
      hp: 10,
      maxHp: 10,
      speed: 86,
      damage: 1,
      detectRadius: 360,
      attackRange: 250,
      attackType: 'melee',
      behavior: 'guard',
      patrolSpan: 220,
      attackCooldown: 1.5,
      rewardPoints: 200,
      rewardDrop: 'heart',
      bossPhaseThreshold: 0.5,
      projectileColor: '#38BDF8',
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
      <ellipse cx="60" cy="112" rx="48" ry="7" fill="rgba(15,23,42,0.42)"/>
      <path d="M22 30 L8 10 L36 22 Z" fill="#FACC15" stroke="#713F12" stroke-width="3" stroke-linejoin="round"/>
      <path d="M98 30 L112 10 L84 22 Z" fill="#FACC15" stroke="#713F12" stroke-width="3" stroke-linejoin="round"/>
      <rect x="31" y="84" width="22" height="26" rx="5" fill="#1E293B" stroke="#0F172A" stroke-width="3"/>
      <rect x="67" y="84" width="22" height="26" rx="5" fill="#1E293B" stroke="#0F172A" stroke-width="3"/>
      <path d="M6 38 L28 28 L34 62 L12 68 Z" fill="#334155" stroke="#F59E0B" stroke-width="3" stroke-linejoin="round"/>
      <path d="M114 38 L92 28 L86 62 L108 68 Z" fill="#334155" stroke="#F59E0B" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="24,36 60,18 96,36 86,88 34,88" fill="#1E293B" stroke="#F59E0B" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="42" y="16" width="36" height="26" rx="8" fill="#0F172A" stroke="#F59E0B" stroke-width="3"/>
      <polygon points="60,4 67,16 53,16" fill="#38BDF8" stroke="#0F172A" stroke-width="2"/>
      <path d="M46 29 L56 32 L56 26 Z" fill="#F43F5E"/>
      <path d="M74 29 L64 32 L64 26 Z" fill="#F43F5E"/>
      <polygon points="60,50 75,65 60,80 45,65" fill="#0EA5E9" stroke="#E0F2FE" stroke-width="2.5"/>
      <polygon points="60,56 68,65 60,74 52,65" fill="#BAE6FD"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:boss-cyberlord',
    id: 'boss-cyberlord',
    title: 'Кибер-Повелитель',
    description: 'Космический кибер-военачальник в энергетическом плаще с орбитальными турелями',
    tier: 'boss',
    movementType: 'boss',
    canFly: false,
    allowedBehaviors: ['ranged', 'chase', 'guard'],
    allowedAttackTypes: ['ranged', 'melee'],
    themes: ['cyber', 'space', 'ice', 'clouds'],
    profile: {
      name: 'Кибер-Повелитель',
      description: 'Босс высоких технологий: прицельные залпы и быстрые манёвры',
      tier: 'boss',
      movementType: 'boss',
      hp: 9,
      maxHp: 9,
      speed: 108,
      damage: 1,
      detectRadius: 380,
      attackRange: 330,
      attackType: 'ranged',
      behavior: 'ranged',
      patrolSpan: 250,
      attackCooldown: 1.4,
      rewardPoints: 200,
      rewardDrop: 'heart',
      bossPhaseThreshold: 0.5,
      projectileColor: '#22D3EE',
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
      <ellipse cx="60" cy="110" rx="40" ry="6" fill="rgba(34,211,238,0.34)"/>
      <path d="M24 44 L10 96 L38 86 L60 100 L82 86 L110 96 L96 44 Z" fill="#312E81" stroke="#06B6D4" stroke-width="2.8" stroke-linejoin="round"/>
      <circle cx="16" cy="36" r="8" fill="#0F172A" stroke="#22D3EE" stroke-width="2.5"/>
      <circle cx="16" cy="36" r="3.5" fill="#F43F5E"/>
      <circle cx="104" cy="36" r="8" fill="#0F172A" stroke="#22D3EE" stroke-width="2.5"/>
      <circle cx="104" cy="36" r="3.5" fill="#F43F5E"/>
      <polygon points="36,28 46,8 54,24 60,4 66,24 74,8 84,28" fill="#06B6D4" stroke="#0F172A" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M36 26 L84 26 L80 58 L60 66 L40 58 Z" fill="#0F172A" stroke="#A855F7" stroke-width="3"/>
      <path d="M43 38 L77 38 L72 50 L48 50 Z" fill="#06B6D4"/>
      <circle cx="52" cy="44" r="3.2" fill="#FFFFFF"/>
      <circle cx="68" cy="44" r="3.2" fill="#FFFFFF"/>
      <path d="M34 62 L86 62 L76 92 L44 92 Z" fill="#1E293B" stroke="#22D3EE" stroke-width="3"/>
      <circle cx="60" cy="76" r="9" fill="#F43F5E" stroke="#FDE047" stroke-width="2.5"/>
      <rect x="18" y="64" width="18" height="10" rx="4" fill="#A855F7" stroke="#0F172A" stroke-width="2"/>
      <rect x="84" y="64" width="18" height="10" rx="4" fill="#A855F7" stroke="#0F172A" stroke-width="2"/>
    </svg>`,
  },
];

const enemySvgDataUrlCache = new Map<string, string>();

export function getBuiltinEnemyByRef(ref: string): BuiltinEnemyDefinition | null {
  const canonical = resolveCanonicalEnemyRef(ref);
  return BUILTIN_ENEMY_CATALOG.find((e) => e.ref === canonical) ?? null;
}

export function getBuiltinEnemySvgDataUrl(ref: string): string {
  const canonical = resolveCanonicalEnemyRef(ref);
  const cached = enemySvgDataUrlCache.get(canonical);
  if (cached) return cached;
  const def = getBuiltinEnemyByRef(canonical);
  if (!def) return '';
  const uri = svgToDataUri(def.svgMarkup);
  enemySvgDataUrlCache.set(canonical, uri);
  return uri;
}

export function getEnemyMovementType(
  ref: string,
  profile?: Partial<EnemyProfileConfig> | null,
): EnemyMovementType {
  const def = getBuiltinEnemyByRef(ref);
  if (profile?.tier === 'boss' || def?.tier === 'boss' || def?.movementType === 'boss') {
    return 'boss';
  }
  if (def) {
    return def.movementType;
  }
  if (profile?.movementType) {
    return profile.movementType;
  }
  if (profile?.behavior === 'fly') {
    return 'air';
  }
  return 'ground';
}

export function getEnemyCapabilities(
  ref: string,
  profile?: Partial<EnemyProfileConfig> | null,
): EnemyCapabilities {
  const def = getBuiltinEnemyByRef(ref);
  if (def) {
    const movementType =
      profile?.tier === 'boss' ? 'boss' : def.movementType;
    return {
      canFly: def.canFly,
      movementType,
      supportsRanged: def.allowedBehaviors.includes('ranged') || def.allowedAttackTypes.includes('ranged'),
      allowedBehaviors: def.allowedBehaviors,
      allowedAttackTypes: def.allowedAttackTypes,
    };
  }
  const canFly = profile?.movementType === 'air' || profile?.behavior === 'fly';
  const movementType: EnemyMovementType =
    profile?.tier === 'boss' ? 'boss' : canFly ? 'air' : 'ground';
  return {
    canFly,
    movementType,
    supportsRanged: true,
    allowedBehaviors: canFly
      ? ['fly', 'chase', 'ranged']
      : ['patrol', 'guard', 'chase', 'ranged'],
    allowedAttackTypes: ['contact', 'melee', 'ranged'],
  };
}

export function getDefaultEnemyProfile(ref: string): EnemyProfileConfig {
  const def = getBuiltinEnemyByRef(ref);
  if (def) return { ...def.profile };
  return {
    name: 'Игровой враг',
    description: 'Враг уровня',
    tier: 'normal',
    movementType: 'ground',
    hp: 1,
    maxHp: 1,
    speed: 90,
    damage: 1,
    detectRadius: 200,
    attackRange: 48,
    attackType: 'contact',
    behavior: 'patrol',
    patrolSpan: 135,
    attackCooldown: 1.2,
    rewardPoints: 25,
  };
}

export function resolveConfiguredEnemyProfile(
  ref: string,
  objectSettings?: Record<string, ObjectItemSettings>,
  cellOverride?: Partial<EnemyProfileConfig>,
): EnemyProfileConfig {
  const canonical = resolveCanonicalEnemyRef(ref);
  const base = getDefaultEnemyProfile(canonical);
  const os = objectSettings?.[canonical] ?? objectSettings?.[ref];
  const cfg = os?.enemyConfig;
  const merged: EnemyProfileConfig = {
    ...base,
    ...(os?.title ? { name: os.title } : {}),
    ...(cfg || {}),
    ...(cellOverride || {}),
  };
  merged.maxHp = Math.max(1, merged.hp || 1);
  merged.tier = merged.tier || (canonical.includes('boss') ? 'boss' : 'normal');
  merged.movementType = getEnemyMovementType(canonical, merged);
  merged.rewardPoints =
    typeof merged.rewardPoints === 'number'
      ? Math.max(0, merged.rewardPoints)
      : merged.tier === 'boss'
        ? 150
        : merged.tier === 'elite'
          ? 50
          : 25;
  return merged;
}
