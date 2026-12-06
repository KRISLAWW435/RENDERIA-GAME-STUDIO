import type {
  EnemyAttackType,
  EnemyBehavior,
  EnemyProfileConfig,
  EnemyTier,
  ObjectItemSettings,
  ThemeId,
} from '../types/project';
import { svgToDataUri } from './platformSets';

export interface BuiltinEnemyDefinition {
  ref: string;
  id: string;
  title: string;
  description: string;
  tier: EnemyTier;
  themes: ThemeId[];
  profile: EnemyProfileConfig;
  svgMarkup: string;
}

export const ENEMY_TIER_LABELS: Record<EnemyTier, string> = {
  normal: 'Обычные',
  elite: 'Усиленные',
  boss: 'Боссы',
};

export const ENEMY_BEHAVIOR_LABELS: Record<EnemyBehavior, string> = {
  patrol: 'Патрулирует участок',
  fly: 'Летает и пикирует',
  guard: 'Охраняет и атакует вблизи',
  chase: 'Замечает и преследует героя',
  ranged: 'Стреляет издалека',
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
    description: 'Прыгучий слизень, патрулирует тропу',
    tier: 'normal',
    themes: ['forest', 'underwater', 'clouds'],
    profile: {
      name: 'Лесной слизень',
      description: 'Прыгучий слизень, патрулирует тропу',
      tier: 'normal',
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
    description: 'Парит в воздухе и пикирует на героя',
    tier: 'normal',
    themes: ['forest', 'clouds', 'ice', 'desert'],
    profile: {
      name: 'Летучая мышь',
      description: 'Парит в воздухе и пикирует на героя',
      tier: 'normal',
      hp: 1,
      maxHp: 1,
      speed: 118,
      damage: 1,
      detectRadius: 230,
      attackRange: 54,
      attackType: 'melee',
      behavior: 'fly',
      patrolSpan: 175,
      attackCooldown: 1.3,
      rewardPoints: 30,
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
      <path d="M48 44 C34 26, 12 24, 6 38 C14 44, 16 54, 12 62 C22 57, 30 60, 36 65 Z" fill="#6D28D9" stroke="#2E1065" stroke-width="3" stroke-linejoin="round"/>
      <path d="M48 44 C62 26, 84 24, 90 38 C82 44, 80 54, 84 62 C74 57, 66 60, 60 65 Z" fill="#6D28D9" stroke="#2E1065" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="35,34 39,16 46,30" fill="#7C3AED" stroke="#2E1065" stroke-width="2.5"/>
      <polygon points="61,34 57,16 50,30" fill="#7C3AED" stroke="#2E1065" stroke-width="2.5"/>
      <ellipse cx="48" cy="52" rx="18" ry="20" fill="#4C1D95" stroke="#2E1065" stroke-width="3"/>
      <ellipse cx="48" cy="57" rx="11" ry="12" fill="#8B5CF6" opacity="0.55"/>
      <circle cx="41" cy="48" r="4.5" fill="#FACC15"/>
      <circle cx="55" cy="48" r="4.5" fill="#FACC15"/>
      <circle cx="42" cy="48" r="1.8" fill="#1E1B4B"/>
      <circle cx="54" cy="48" r="1.8" fill="#1E1B4B"/>
      <polygon points="43,59 45,65 47,59" fill="#FFFFFF"/>
      <polygon points="49,59 51,65 53,59" fill="#FFFFFF"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:spark',
    id: 'spark',
    title: 'Кибер-искра',
    description: 'Шустрый энерго-враг, бросается к герою',
    tier: 'normal',
    themes: ['cyber'],
    profile: {
      name: 'Кибер-искра',
      description: 'Шустрый энерго-враг, бросается к герою',
      tier: 'normal',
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
      <polygon points="48,10 58,31 82,25 66,46 84,65 60,64 52,86 40,65 15,72 28,49 14,29 38,32" fill="#FACC15" stroke="#92400E" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="48" cy="48" r="17" fill="#F97316"/>
      <circle cx="42" cy="46" r="4" fill="#FFFFFF"/>
      <circle cx="54" cy="46" r="4" fill="#FFFFFF"/>
      <circle cx="43" cy="46" r="2" fill="#1E1B4B"/>
      <circle cx="55" cy="46" r="2" fill="#1E1B4B"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:golem',
    id: 'golem',
    title: 'Каменный голем',
    description: 'Бронированный страж с высокой прочностью',
    tier: 'elite',
    themes: ['forest', 'desert', 'ice', 'underwater'],
    profile: {
      name: 'Каменный голем',
      description: 'Бронированный страж с высокой прочностью',
      tier: 'elite',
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
      <ellipse cx="48" cy="88" rx="31" ry="6" fill="rgba(15,23,42,0.3)"/>
      <rect x="26" y="64" width="16" height="22" rx="5" fill="#475569" stroke="#1E293B" stroke-width="3"/>
      <rect x="54" y="64" width="16" height="22" rx="5" fill="#475569" stroke="#1E293B" stroke-width="3"/>
      <rect x="11" y="34" width="16" height="34" rx="7" fill="#64748B" stroke="#1E293B" stroke-width="3"/>
      <rect x="69" y="34" width="16" height="34" rx="7" fill="#64748B" stroke="#1E293B" stroke-width="3"/>
      <path d="M24 30 L34 18 L62 18 L72 30 L68 68 L28 68 Z" fill="#64748B" stroke="#1E293B" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M31 20 Q42 13 54 19 L50 26 L33 25 Z" fill="#22C55E" opacity="0.85"/>
      <rect x="33" y="29" width="30" height="12" rx="4" fill="#1E293B"/>
      <circle cx="41" cy="35" r="3.4" fill="#38BDF8"/>
      <circle cx="55" cy="35" r="3.4" fill="#38BDF8"/>
      <polygon points="48,46 57,54 48,62 39,54" fill="#20B5A7" stroke="#0F172A" stroke-width="2"/>
      <polygon points="48,49 53,54 48,59 43,54" fill="#99F6E4"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:bot',
    id: 'bot',
    title: 'Робот-страж',
    description: 'Замечает героя издалека и стреляет импульсами',
    tier: 'elite',
    themes: ['cyber', 'space'],
    profile: {
      name: 'Робот-страж',
      description: 'Замечает героя издалека и стреляет импульсами',
      tier: 'elite',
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
    description: 'Воздушный дрон с лазерным прицелом',
    tier: 'elite',
    themes: ['space', 'cyber'],
    profile: {
      name: 'Патрульный дрон',
      description: 'Воздушный дрон с лазерным прицелом',
      tier: 'elite',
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
      <rect x="14" y="26" width="22" height="5" rx="2.5" fill="#94A3B8"/>
      <rect x="60" y="26" width="22" height="5" rx="2.5" fill="#94A3B8"/>
      <line x1="25" y1="31" x2="25" y2="42" stroke="#475569" stroke-width="4"/>
      <line x1="71" y1="31" x2="71" y2="42" stroke="#475569" stroke-width="4"/>
      <ellipse cx="48" cy="50" rx="28" ry="18" fill="#1E293B" stroke="#38BDF8" stroke-width="3"/>
      <circle cx="48" cy="50" r="10" fill="#F43F5E" stroke="#FFFFFF" stroke-width="2.5"/>
      <circle cx="45" cy="47" r="3" fill="#FFE4E6"/>
      <path d="M35 68 L40 77 M61 68 L56 77" stroke="#64748B" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:crab',
    id: 'crab',
    title: 'Коралловый краб',
    description: 'Быстрый защитник рифа с клешнями',
    tier: 'elite',
    themes: ['underwater'],
    profile: {
      name: 'Коралловый краб',
      description: 'Быстрый защитник рифа с клешнями',
      tier: 'elite',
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
    description: 'Парит над уступами и мечет ледяные сферы',
    tier: 'elite',
    themes: ['ice', 'clouds'],
    profile: {
      name: 'Ледяной дух',
      description: 'Парит над уступами и мечет ледяные сферы',
      tier: 'elite',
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
    description: 'Быстро бежит по песку и таранит преграды',
    tier: 'elite',
    themes: ['desert'],
    profile: {
      name: 'Рогатый жук',
      description: 'Быстро бежит по песку и таранит преграды',
      tier: 'elite',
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
      <path d="M24 68 L14 80 M44 72 L40 84 M62 72 L66 84 M74 66 L84 78" stroke="#78350F" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M68 42 C78 36, 84 26, 86 20 C80 28, 72 30, 64 34 Z" fill="#F59E0B" stroke="#78350F" stroke-width="2.5"/>
      <ellipse cx="46" cy="54" rx="28" ry="20" fill="#B45309" stroke="#451A03" stroke-width="3"/>
      <path d="M22 49 C26 35, 58 32, 68 49" fill="#F59E0B" opacity="0.6"/>
      <circle cx="63" cy="48" r="4.5" fill="#FEF08A" stroke="#451A03" stroke-width="2"/>
      <circle cx="64" cy="48" r="2" fill="#0F172A"/>
    </svg>`,
  },
  // === BOSSES ===
  {
    ref: 'preset:enemy:boss-forest',
    id: 'boss-forest',
    title: 'Король Шипов',
    description: 'Босс леса: рывки, удары по арене и вторая фаза ярости',
    tier: 'boss',
    themes: ['forest', 'desert', 'underwater', 'clouds'],
    profile: {
      name: 'Король Шипов',
      description: 'Лесной босс: чередует патруль, рывки и залпы шипов',
      tier: 'boss',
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
    description: 'Бронированный босс с мощным натиском и тяжёлой защитой',
    tier: 'boss',
    themes: ['forest', 'desert', 'ice', 'underwater'],
    profile: {
      name: 'Древний Титан',
      description: 'Гигантский страж: бросается в таран и швыряет кристаллы',
      tier: 'boss',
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
      <ellipse cx="60" cy="110" rx="46" ry="8" fill="rgba(15,23,42,0.38)"/>
      <rect x="30" y="78" width="22" height="28" rx="6" fill="#334155" stroke="#0F172A" stroke-width="3.5"/>
      <rect x="68" y="78" width="22" height="28" rx="6" fill="#334155" stroke="#0F172A" stroke-width="3.5"/>
      <rect x="8" y="34" width="22" height="46" rx="9" fill="#475569" stroke="#0F172A" stroke-width="3.5"/>
      <rect x="90" y="34" width="22" height="46" rx="9" fill="#475569" stroke="#0F172A" stroke-width="3.5"/>
      <path d="M26 28 L42 12 L78 12 L94 28 L88 82 L32 82 Z" fill="#475569" stroke="#0F172A" stroke-width="4" stroke-linejoin="round"/>
      <polygon points="48,12 60,2 72,12" fill="#F59E0B" stroke="#0F172A" stroke-width="2.5"/>
      <rect x="36" y="32" width="48" height="16" rx="6" fill="#0F172A"/>
      <circle cx="48" cy="40" r="5" fill="#F43F5E"/>
      <circle cx="72" cy="40" r="5" fill="#F43F5E"/>
      <polygon points="60,54 74,66 60,78 46,66" fill="#38BDF8" stroke="#0F172A" stroke-width="2.5"/>
    </svg>`,
  },
  {
    ref: 'preset:enemy:boss-cyberlord',
    id: 'boss-cyberlord',
    title: 'Кибер-Повелитель',
    description: 'Космический босс с лазерными залпами и фазой ускорения',
    tier: 'boss',
    themes: ['cyber', 'space', 'ice', 'clouds'],
    profile: {
      name: 'Кибер-Повелитель',
      description: 'Босс высоких технологий: прицельные залпы и быстрые манёвры',
      tier: 'boss',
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
      projectileColor: '#EC4899',
    },
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
      <ellipse cx="60" cy="106" rx="40" ry="7" fill="rgba(236,72,153,0.3)"/>
      <polygon points="20,40 36,18 46,34" fill="#EC4899" stroke="#1E1B4B" stroke-width="3"/>
      <polygon points="100,40 84,18 74,34" fill="#EC4899" stroke="#1E1B4B" stroke-width="3"/>
      <rect x="28" y="24" width="64" height="44" rx="14" fill="#312E81" stroke="#0F172A" stroke-width="3.5"/>
      <rect x="35" y="34" width="50" height="20" rx="8" fill="#0F172A"/>
      <circle cx="48" cy="44" r="5.5" fill="#22D3EE"/>
      <circle cx="72" cy="44" r="5.5" fill="#EC4899"/>
      <rect x="34" y="68" width="52" height="30" rx="10" fill="#4338CA" stroke="#0F172A" stroke-width="3.5"/>
      <rect x="14" y="66" width="22" height="12" rx="5" fill="#EC4899" stroke="#0F172A" stroke-width="2.5"/>
      <rect x="84" y="66" width="22" height="12" rx="5" fill="#EC4899" stroke="#0F172A" stroke-width="2.5"/>
      <circle cx="60" cy="83" r="8" fill="#FACC15" stroke="#0F172A" stroke-width="2.5"/>
    </svg>`,
  },
];

const enemySvgDataUrlCache = new Map<string, string>();

export function getBuiltinEnemyByRef(ref: string): BuiltinEnemyDefinition | null {
  return BUILTIN_ENEMY_CATALOG.find((e) => e.ref === ref) ?? null;
}

export function getBuiltinEnemySvgDataUrl(ref: string): string {
  const cached = enemySvgDataUrlCache.get(ref);
  if (cached) return cached;
  const def = getBuiltinEnemyByRef(ref);
  if (!def) return '';
  const uri = svgToDataUri(def.svgMarkup);
  enemySvgDataUrlCache.set(ref, uri);
  return uri;
}

export function getDefaultEnemyProfile(ref: string): EnemyProfileConfig {
  const def = getBuiltinEnemyByRef(ref);
  if (def) return { ...def.profile };
  return {
    name: 'Игровой враг',
    description: 'Враг уровня',
    tier: 'normal',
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
  const base = getDefaultEnemyProfile(ref);
  const os = objectSettings?.[ref];
  const cfg = os?.enemyConfig;
  const merged: EnemyProfileConfig = {
    ...base,
    ...(os?.title ? { name: os.title } : {}),
    ...(cfg || {}),
    ...(cellOverride || {}),
  };
  merged.maxHp = Math.max(1, merged.hp || 1);
  merged.tier = merged.tier || (ref.includes('boss') ? 'boss' : 'normal');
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

