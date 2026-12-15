import type { AudioConfig, SfxEvent } from '../types/project';

export interface MusicPresetMeta {
  id: string;
  title: string;
  mood: string;
  tempoBpm: number;
  notes: number[];
}

export interface SfxOptionMeta {
  id: string;
  title: string;
  event: SfxEvent;
}

export const MUSIC_PRESETS: MusicPresetMeta[] = [
  {
    id: 'adventure',
    title: 'Приключение в пути',
    mood: 'Бодрая и светлая',
    tempoBpm: 124,
    notes: [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 783.99],
  },
  {
    id: 'mystery',
    title: 'Загадочный лес',
    mood: 'Таинственная',
    tempoBpm: 102,
    notes: [440.0, 523.25, 659.25, 523.25, 493.88, 587.33, 783.99, 659.25],
  },
  {
    id: 'space',
    title: 'Космический пульс',
    mood: 'Технологичная',
    tempoBpm: 132,
    notes: [392.0, 587.33, 659.25, 783.99, 440.0, 659.25, 783.99, 987.77],
  },
  {
    id: 'calm',
    title: 'Спокойное утро',
    mood: 'Уютная',
    tempoBpm: 92,
    notes: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 392.0],
  },
];

export const SFX_LABELS: Record<SfxEvent, string> = {
  ui_click: 'Нажатие кнопки',
  game_start: 'Старт игры',
  jump: 'Прыжок героя',
  shoot: 'Выстрел / дальняя атака',
  melee_attack: 'Ближний удар героя',
  collect: 'Сбор предмета',
  coin_collect: 'Сбор монеты',
  obstacle_hit: 'Столкновение с препятствием',
  player_damage: 'Урон герою',
  life_lost: 'Потеря жизни',
  bomb_warning: 'Сигнал бомбы',
  bomb_explosion: 'Взрыв бомбы',
  enemy_hit: 'Удар по врагу',
  enemy_defeat: 'Победа над врагом',
  portal_open: 'Активация портала',
  level_complete: 'Уровень пройден',
  victory: 'Победа в игре',
  game_over: 'Игра окончена',
};

export const SFX_ALTERNATIVES: Record<SfxEvent, SfxOptionMeta[]> = {
  ui_click: [
    { id: 'click-pop', title: 'Мягкий клик', event: 'ui_click' },
    { id: 'click-wood', title: 'Деревянный стук', event: 'ui_click' },
    { id: 'click-confirm', title: 'Подтверждение', event: 'ui_click' },
    { id: 'click-menu', title: 'Открытие меню', event: 'ui_click' },
  ],
  game_start: [{ id: 'start-chime', title: 'Аккорд старта', event: 'game_start' }],
  jump: [
    { id: 'jump-boing', title: 'Лёгкий прыжок', event: 'jump' },
    { id: 'jump-retro', title: 'Аркадный прыжок', event: 'jump' },
    { id: 'jump-air', title: 'Воздушный рывок', event: 'jump' },
    { id: 'jump-spring', title: 'Отскок от пружины', event: 'jump' },
  ],
  shoot: [
    { id: 'shoot-laser', title: 'Лазерный луч', event: 'shoot' },
    { id: 'shoot-magic', title: 'Магическая искра', event: 'shoot' },
    { id: 'shoot-fire', title: 'Огненный залп', event: 'shoot' },
    { id: 'shoot-plasma', title: 'Энерго-импульс', event: 'shoot' },
    { id: 'shoot-whoosh', title: 'Свист броска', event: 'shoot' },
  ],
  melee_attack: [
    { id: 'melee-slash', title: 'Взмах клинка', event: 'melee_attack' },
    { id: 'melee-whoosh', title: 'Воздушный рывок', event: 'melee_attack' },
    { id: 'melee-punch', title: 'Мощный удар', event: 'melee_attack' },
    { id: 'melee-sparks', title: 'Искры и треск', event: 'melee_attack' },
    { id: 'melee-claw', title: 'Удар когтями', event: 'melee_attack' },
    { id: 'melee-magic', title: 'Магический удар', event: 'melee_attack' },
    { id: 'melee-heavy', title: 'Тяжёлый удар', event: 'melee_attack' },
  ],
  collect: [
    { id: 'collect-coin', title: 'Звон монеты', event: 'collect' },
    { id: 'collect-crystal', title: 'Искры кристалла', event: 'collect' },
    { id: 'collect-berry', title: 'Сочный сбор', event: 'collect' },
    { id: 'collect-heart', title: 'Сердце и лечение', event: 'collect' },
    { id: 'collect-key', title: 'Волшебный ключ', event: 'collect' },
    { id: 'collect-chest', title: 'Сундук с сокровищами', event: 'collect' },
    { id: 'collect-energy', title: 'Энергетический бонус', event: 'collect' },
  ],
  coin_collect: [
    { id: 'coin-sparkle', title: 'Звонкая монетка', event: 'coin_collect' },
    { id: 'coin-chime', title: 'Двойной звон', event: 'coin_collect' },
  ],
  obstacle_hit: [
    { id: 'hit-thud', title: 'Удар о преграду', event: 'obstacle_hit' },
    { id: 'hit-break', title: 'Треск платформы', event: 'obstacle_hit' },
  ],
  player_damage: [
    { id: 'damage-crunch', title: 'Резкий удар', event: 'player_damage' },
    { id: 'damage-zap', title: 'Магический импульс', event: 'player_damage' },
    { id: 'damage-soft', title: 'Мягкий сигнал', event: 'player_damage' },
  ],
  life_lost: [{ id: 'life-down', title: 'Минус сердце', event: 'life_lost' }],
  bomb_warning: [{ id: 'bomb-beep', title: 'Тревожный писк', event: 'bomb_warning' }],
  bomb_explosion: [{ id: 'bomb-boom', title: 'Басовый взрыв', event: 'bomb_explosion' }],
  enemy_hit: [
    { id: 'enemy-tap', title: 'Попадание по врагу', event: 'enemy_hit' },
    { id: 'enemy-hit-heavy', title: 'Мощное попадание', event: 'enemy_hit' },
  ],
  enemy_defeat: [
    { id: 'enemy-pop', title: 'Победа над врагом', event: 'enemy_defeat' },
    { id: 'enemy-fanfare', title: 'Звонкая победа', event: 'enemy_defeat' },
  ],
  portal_open: [
    { id: 'portal-whoosh', title: 'Сияние портала', event: 'portal_open' },
    { id: 'portal-checkpoint', title: 'Чекпоинт активирован', event: 'portal_open' },
  ],
  level_complete: [{ id: 'level-fanfare', title: 'Фанфары уровня', event: 'level_complete' }],
  victory: [{ id: 'victory-fanfare', title: 'Победный салют', event: 'victory' }],
  game_over: [{ id: 'gameover-soft', title: 'Мягкий финал', event: 'game_over' }],
};

export interface AtmospherePresetMeta {
  id: string;
  title: string;
  description: string;
  baseFreq: number;
  filterFreq: number;
  shimmerFreq: number;
}

export const ATMOSPHERE_PRESETS: AtmospherePresetMeta[] = [
  { id: 'none', title: 'Без атмосферы', description: 'Только музыка и звуки действий', baseFreq: 0, filterFreq: 0, shimmerFreq: 0 },
  { id: 'forest', title: 'Лес', description: 'Лёгкий шелест ветра среди деревьев', baseFreq: 220, filterFreq: 680, shimmerFreq: 660 },
  { id: 'cave', title: 'Пещера', description: 'Глубокое каменное эхо и таинственные капли', baseFreq: 130, filterFreq: 380, shimmerFreq: 520 },
  { id: 'underwater', title: 'Подводный мир', description: 'Мягкая глубина воды и пузырьки', baseFreq: 165, filterFreq: 340, shimmerFreq: 440 },
  { id: 'space', title: 'Космос', description: 'Ровный космический гул звёздной тишины', baseFreq: 110, filterFreq: 460, shimmerFreq: 740 },
  { id: 'castle', title: 'Замок', description: 'Гуляющий ветер у башен древней крепости', baseFreq: 148, filterFreq: 420, shimmerFreq: 494 },
  { id: 'ice', title: 'Ледяной остров', description: 'Прохладный хрустальный ветер над льдом', baseFreq: 247, filterFreq: 980, shimmerFreq: 1046 },
  { id: 'clouds', title: 'Остров облаков', description: 'Воздушный высотный поток над облаками', baseFreq: 262, filterFreq: 820, shimmerFreq: 880 },
];

export type SfxLibraryCategoryId =
  | 'hero'
  | 'combat'
  | 'bonuses'
  | 'level_objects'
  | 'interface'
  | 'atmosphere';

export interface SfxLibraryCatalogEntry {
  id: string;
  presetId: string;
  event: SfxEvent | 'atmosphere';
  category: SfxLibraryCategoryId;
  title: string;
  description: string;
  purpose: string;
}

export const SFX_LIBRARY_CATEGORIES: ReadonlyArray<{
  id: SfxLibraryCategoryId;
  label: string;
}> = [
  { id: 'hero', label: 'Герой' },
  { id: 'combat', label: 'Бой' },
  { id: 'bonuses', label: 'Бонусы' },
  { id: 'level_objects', label: 'Объекты уровня' },
  { id: 'interface', label: 'Интерфейс' },
  { id: 'atmosphere', label: 'Атмосфера' },
];

export const SFX_LIBRARY_CATALOG: SfxLibraryCatalogEntry[] = [
  // Герой
  { id: 'lib-jump', presetId: 'jump-boing', event: 'jump', category: 'hero', title: 'Прыжок', description: 'Лёгкий и понятный отскок вверх', purpose: 'Прыжок героя' },
  { id: 'lib-jump-air', presetId: 'jump-air', event: 'jump', category: 'hero', title: 'Прыжок и приземление', description: 'Воздушный импульс для плавного прыжка', purpose: 'Прыжок и приземление' },
  { id: 'lib-damage', presetId: 'damage-crunch', event: 'player_damage', category: 'hero', title: 'Получение урона', description: 'Предупреждающий сигнал столкновения', purpose: 'Урон герою' },
  { id: 'lib-death', presetId: 'gameover-soft', event: 'game_over', category: 'hero', title: 'Смерть / поражение', description: 'Мягкий финальный аккорд при потере жизней', purpose: 'Конец попытки' },
  { id: 'lib-victory', presetId: 'victory-fanfare', event: 'victory', category: 'hero', title: 'Победа', description: 'Яркий праздничный салют победы', purpose: 'Победа в игре' },
  { id: 'lib-heal', presetId: 'collect-heart', event: 'collect', category: 'hero', title: 'Лечение', description: 'Тёплый восстанавливающий звон', purpose: 'Восстановление сердца' },
  // Бой
  { id: 'lib-melee-slash', presetId: 'melee-slash', event: 'melee_attack', category: 'combat', title: 'Взмах клинка (strike.mp3)', description: 'Быстрый рубящий взмах в ближнем бою', purpose: 'Ближняя атака' },
  { id: 'lib-melee-punch', presetId: 'melee-punch', event: 'melee_attack', category: 'combat', title: 'Мощный удар (effects.mp3)', description: 'Выразительный силовой удар', purpose: 'Ближняя атака' },
  { id: 'lib-melee-heavy', presetId: 'melee-heavy', event: 'melee_attack', category: 'combat', title: 'Тяжёлый удар (punch.mp3)', description: 'Мощный сокрушительный удар вблизи', purpose: 'Ближняя атака' },
  { id: 'lib-magic-shot', presetId: 'shoot-magic', event: 'shoot', category: 'combat', title: 'Магический выстрел', description: 'Переливчатый запуск волшебного заряда', purpose: 'Дальняя атака' },
  { id: 'lib-laser-shot', presetId: 'shoot-laser', event: 'shoot', category: 'combat', title: 'Лазерный выстрел', description: 'Чёткий импульс энергии вперёд', purpose: 'Дальняя атака' },
  { id: 'lib-enemy-hit', presetId: 'enemy-tap', event: 'enemy_hit', category: 'combat', title: 'Попадание по врагу', description: 'Отчётливый звук удара по цели', purpose: 'Удар по врагу' },
  { id: 'lib-enemy-damage', presetId: 'enemy-hit-heavy', event: 'enemy_hit', category: 'combat', title: 'Получение урона врагом', description: 'Плотный отклик при атаке врага', purpose: 'Урон врагу' },
  { id: 'lib-enemy-defeat', presetId: 'enemy-pop', event: 'enemy_defeat', category: 'combat', title: 'Поражение врага', description: 'Радостный эффект победы над противником', purpose: 'Победа над врагом' },
  { id: 'lib-explosion', presetId: 'bomb-boom', event: 'bomb_explosion', category: 'combat', title: 'Взрыв', description: 'Басовый взрыв бомбы или снаряда', purpose: 'Взрыв бомбы' },
  // Бонусы
  { id: 'lib-coin', presetId: 'coin-sparkle', event: 'coin_collect', category: 'bonuses', title: 'Золотая монета', description: 'Звонкий классический сбор монеты', purpose: 'Сбор монеты' },
  { id: 'lib-crystal', presetId: 'collect-crystal', event: 'collect', category: 'bonuses', title: 'Кристалл', description: 'Высокий перелив волшебного кристалла', purpose: 'Сбор кристалла' },
  { id: 'lib-heart', presetId: 'collect-heart', event: 'collect', category: 'bonuses', title: 'Сердце', description: 'Нежный сигнал пополнения здоровья', purpose: 'Сбор сердца' },
  { id: 'lib-key', presetId: 'collect-key', event: 'collect', category: 'bonuses', title: 'Ключ', description: 'Чистый звон открытия двери или замка', purpose: 'Сбор ключа' },
  { id: 'lib-chest', presetId: 'collect-chest', event: 'collect', category: 'bonuses', title: 'Сундук', description: 'Тройной радостный аккорд сокровища', purpose: 'Награда сундука' },
  { id: 'lib-energy', presetId: 'collect-energy', event: 'collect', category: 'bonuses', title: 'Энергетический бонус', description: 'Быстрый подъём энергии и скорости', purpose: 'Ускорение / энергия' },
  // Объекты уровня
  { id: 'lib-spring', presetId: 'jump-spring', event: 'jump', category: 'level_objects', title: 'Пружина', description: 'Упругий высокий подскок вверх', purpose: 'Прыжок с пружины' },
  { id: 'lib-breakable', presetId: 'hit-break', event: 'obstacle_hit', category: 'level_objects', title: 'Разрушаемая платформа', description: 'Короткий хруст и треск блока', purpose: 'Контакт с блоком' },
  { id: 'lib-moving-plat', presetId: 'hit-thud', event: 'obstacle_hit', category: 'level_objects', title: 'Движущаяся платформа', description: 'Мягкий отклик опоры под ногами', purpose: 'Опора и препятствие' },
  { id: 'lib-checkpoint', presetId: 'portal-checkpoint', event: 'portal_open', category: 'level_objects', title: 'Чекпоинт', description: 'Светлый сигнал сохранения точки', purpose: 'Чекпоинт / точка пути' },
  { id: 'lib-portal', presetId: 'portal-whoosh', event: 'portal_open', category: 'level_objects', title: 'Открытие портала', description: 'Магическое сияние открытого выхода', purpose: 'Активация портала' },
  // Интерфейс
  { id: 'lib-ui-click', presetId: 'click-pop', event: 'ui_click', category: 'interface', title: 'Нажатие кнопки', description: 'Лёгкий и аккуратный отклик кнопки', purpose: 'Клик по интерфейсу' },
  { id: 'lib-ui-confirm', presetId: 'click-confirm', event: 'ui_click', category: 'interface', title: 'Подтверждение', description: 'Уверенный двойной сигнал готовности', purpose: 'Подтверждение действия' },
  { id: 'lib-ui-menu', presetId: 'click-menu', event: 'ui_click', category: 'interface', title: 'Открытие меню', description: 'Плавный переход в меню и экраны', purpose: 'Переход меню' },
  { id: 'lib-level-complete', presetId: 'level-fanfare', event: 'level_complete', category: 'interface', title: 'Завершение уровня', description: 'Торжественные фанфары конца уровня', purpose: 'Уровень пройден' },
  // Атмосфера
  { id: 'lib-atmo-forest', presetId: 'forest', event: 'atmosphere', category: 'atmosphere', title: 'Лес', description: 'Живой лесной воздух и ветерок', purpose: 'Атмосфера уровня' },
  { id: 'lib-atmo-cave', presetId: 'cave', event: 'atmosphere', category: 'atmosphere', title: 'Пещера', description: 'Таинственное подземное эхо', purpose: 'Атмосфера уровня' },
  { id: 'lib-atmo-underwater', presetId: 'underwater', event: 'atmosphere', category: 'atmosphere', title: 'Подводный мир', description: 'Спокойная водная глубина', purpose: 'Атмосфера уровня' },
  { id: 'lib-atmo-space', presetId: 'space', event: 'atmosphere', category: 'atmosphere', title: 'Космос', description: 'Технологичный звёздный фон', purpose: 'Атмосфера уровня' },
  { id: 'lib-atmo-castle', presetId: 'castle', event: 'atmosphere', category: 'atmosphere', title: 'Замок', description: 'Ветер у старинных каменных стен', purpose: 'Атмосфера уровня' },
  { id: 'lib-atmo-ice', presetId: 'ice', event: 'atmosphere', category: 'atmosphere', title: 'Ледяной остров', description: 'Хрустальный морозный бриз', purpose: 'Атмосфера уровня' },
  { id: 'lib-atmo-clouds', presetId: 'clouds', event: 'atmosphere', category: 'atmosphere', title: 'Остров облаков', description: 'Высотный мягкий ветер в небе', purpose: 'Атмосфера уровня' },
];

export const BUILTIN_SHOOT_AUDIO_PATHS: Record<string, string> = {
  'shoot-laser': 'assets/aistudio/lasershot_709be124.mp3',
  'shoot-magic': 'assets/aistudio/mag_21ee8a0c.mp3',
  'shoot-fire': 'assets/aistudio/f2_9438cd1c.MP3',
  'shoot-plasma': 'assets/aistudio/im_bef35575.mp3',
  'shoot-whoosh': 'assets/aistudio/s_965af022.mp3',
};

export const BUILTIN_MELEE_AUDIO_PATHS: Record<string, string> = {
  'melee-slash': 'assets/aistudio/strike_580502bc.mp3',
  'melee-punch': 'assets/aistudio/effects_0ff59be6.mp3',
  'melee-heavy': 'assets/aistudio/punch_e39d39c8.mp3',
};

export function resolvePublicAudioUrl(relativePath: string): string {
  const baseUrl =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const cleanRel = relativePath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanRel}`;
}

export function getBuiltinShootAudioUrl(presetId: string): string | null {
  const rel = BUILTIN_SHOOT_AUDIO_PATHS[presetId];
  return rel ? resolvePublicAudioUrl(rel) : null;
}

export function getBuiltinShootAudioMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [presetId, rel] of Object.entries(BUILTIN_SHOOT_AUDIO_PATHS)) {
    map[presetId] = resolvePublicAudioUrl(rel);
  }
  return map;
}

export function getBuiltinMeleeAudioUrl(presetId: string): string | null {
  const rel = BUILTIN_MELEE_AUDIO_PATHS[presetId];
  return rel ? resolvePublicAudioUrl(rel) : null;
}

export function getBuiltinMeleeAudioMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [presetId, rel] of Object.entries(BUILTIN_MELEE_AUDIO_PATHS)) {
    map[presetId] = resolvePublicAudioUrl(rel);
  }
  return map;
}

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private currentMusicId: string | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private atmoTimer: number | null = null;
  private activeAtmoId: string | null = null;
  private customAtmoEl: HTMLAudioElement | null = null;
  private decodedBuffers = new Map<string, AudioBuffer>();
  private decodingUrls = new Set<string>();
  private config: AudioConfig = {
    enabled: true,
    musicVolume: 0.45,
    sfxVolume: 0.7,
    atmosphereVolume: 0.45,
    musicLoop: true,
    menuMusicId: 'calm',
    gameplayMusicId: 'adventure',
    atmosphereId: 'none',
    sfxPresets: {
      ui_click: 'click-pop',
      game_start: 'start-chime',
      jump: 'jump-boing',
      shoot: 'shoot-laser',
      melee_attack: 'melee-slash',
      collect: 'collect-coin',
      coin_collect: 'coin-sparkle',
      obstacle_hit: 'hit-thud',
      player_damage: 'damage-crunch',
      life_lost: 'life-down',
      bomb_warning: 'bomb-beep',
      bomb_explosion: 'bomb-boom',
      enemy_hit: 'enemy-tap',
      enemy_defeat: 'enemy-pop',
      portal_open: 'portal-whoosh',
      level_complete: 'level-fanfare',
      victory: 'victory-fanfare',
      game_over: 'gameover-soft',
    },
  };
  private customAudioUrls: Record<string, string> = {};

  updateConfig(nextConfig: AudioConfig, customUrls?: Record<string, string>) {
    this.config = nextConfig;
    if (customUrls) {
      this.customAudioUrls = { ...this.customAudioUrls, ...customUrls };
    }
    if (!nextConfig.enabled) {
      this.stopMusic();
      this.stopAtmosphere();
    } else {
      if (this.customAudioEl) {
        this.customAudioEl.volume = Math.max(0, Math.min(1, nextConfig.musicVolume * 0.78));
        this.customAudioEl.loop = nextConfig.musicLoop !== false;
      }
      if (this.customAtmoEl) {
        const av = typeof nextConfig.atmosphereVolume === 'number' ? nextConfig.atmosphereVolume : 0.45;
        this.customAtmoEl.volume = Math.max(0, Math.min(1, av * 0.55));
      }
    }
  }

  removeCustomUrl(ref: string) {
    if (this.customAudioUrls[ref]) {
      delete this.customAudioUrls[ref];
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.config.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playAudioUrl(url: string, volume: number): boolean {
    if (typeof window === 'undefined' || !url) return false;
    const ctx = this.ensureContext();
    const cached = this.decodedBuffers.get(url);
    if (ctx && cached) {
      try {
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        src.buffer = cached;
        gain.gain.setValueAtTime(Math.max(0.001, Math.min(1, volume)), ctx.currentTime);
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(0);
        return true;
      } catch {
        // fallback to HTMLAudioElement below
      }
    }

    if (ctx && !this.decodingUrls.has(url) && typeof fetch === 'function') {
      this.decodingUrls.add(url);
      void fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) {
            this.decodedBuffers.set(url, decoded);
          }
        })
        .catch(() => {})
        .finally(() => {
          this.decodingUrls.delete(url);
        });
    }

    if (typeof Audio !== 'undefined') {
      try {
        const a = new Audio(url);
        a.volume = Math.max(0, Math.min(1, volume));
        void a.play().catch(() => {});
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private playTone(
    freq: number,
    duration: number,
    delay = 0,
    gainLevel = 0.12,
    type: OscillatorType = 'triangle',
    endFreq?: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    const scaled = Math.max(0.0001, gainLevel);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(scaled, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    duration: number,
    delay = 0,
    gainLevel = 0.12,
    filterFreqStart = 2400,
    filterFreqEnd = 600,
    filterType: BiquadFilterType = 'bandpass',
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const sampleRate = ctx.sampleRate || 44100;
      const frameCount = Math.max(128, Math.floor(sampleRate * duration));
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const now = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.setValueAtTime(1.4, now);
      filter.frequency.setValueAtTime(Math.max(60, filterFreqStart), now);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(60, filterFreqEnd),
        now + duration,
      );

      const gain = ctx.createGain();
      const scaled = Math.max(0.0001, gainLevel);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(scaled, now + Math.min(0.014, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.02);
    } catch {
      // Ignore WebAudio noise errors in restricted environments
    }
  }

  playSfx(event: SfxEvent, overridePresetId?: string) {
    if (!this.config.enabled) return;
    const vol = Math.max(0, Math.min(1, this.config.sfxVolume));
    if (vol <= 0.01) return;

    const preset = overridePresetId || this.config.sfxPresets[event];
    // Custom uploaded audio blob for SFX
    if (preset?.startsWith('blob:') && this.customAudioUrls[preset]) {
      this.playAudioUrl(this.customAudioUrls[preset], vol);
      return;
    }

    const v = 0.16 * vol;
    switch (event) {
      case 'ui_click':
        if (preset === 'click-wood') {
          this.playTone(340, 0.06, 0, v, 'sine', 220);
        } else if (preset === 'click-confirm') {
          this.playTone(580, 0.06, 0, v * 0.85, 'triangle', 760);
          this.playTone(860, 0.09, 0.05, v * 0.85, 'sine');
        } else if (preset === 'click-menu') {
          this.playTone(420, 0.09, 0, v * 0.75, 'sine', 640);
        } else {
          this.playTone(580, 0.06, 0, v * 0.8, 'triangle', 740);
        }
        break;
      case 'game_start':
        this.playTone(440, 0.1, 0, v, 'triangle');
        this.playTone(554.37, 0.1, 0.07, v, 'triangle');
        this.playTone(659.25, 0.18, 0.14, v, 'triangle');
        break;
      case 'jump':
        if (preset === 'jump-retro') {
          this.playTone(260, 0.16, 0, v, 'square', 620);
        } else if (preset === 'jump-air') {
          this.playTone(380, 0.18, 0, v, 'sine', 820);
        } else if (preset === 'jump-spring') {
          this.playTone(280, 0.22, 0, v * 1.1, 'triangle', 980);
          this.playTone(520, 0.16, 0.04, v * 0.7, 'sine', 1240);
        } else {
          this.playTone(300, 0.16, 0, v, 'triangle', 680);
        }
        break;
      case 'shoot': {
        if (preset === 'none') {
          break;
        }
        const shootUrl = getBuiltinShootAudioUrl(preset || 'shoot-laser');
        if (shootUrl && this.playAudioUrl(shootUrl, vol)) {
          break;
        }
        if (preset === 'shoot-magic') {
          this.playTone(720, 0.11, 0, v * 0.9, 'sine', 1360);
          this.playTone(1080, 0.14, 0.04, v * 0.65, 'triangle', 1620);
        } else if (preset === 'shoot-fire') {
          this.playTone(320, 0.18, 0, v * 1.15, 'sawtooth', 90);
          this.playTone(220, 0.15, 0.02, v * 0.85, 'triangle', 75);
        } else if (preset === 'shoot-plasma') {
          this.playTone(540, 0.14, 0, v * 0.95, 'square', 210);
          this.playTone(860, 0.09, 0.02, v * 0.6, 'sine', 420);
        } else if (preset === 'shoot-whoosh') {
          this.playTone(620, 0.12, 0, v * 0.85, 'triangle', 260);
        } else {
          this.playTone(920, 0.14, 0, v * 0.95, 'triangle', 240);
          this.playTone(680, 0.1, 0.02, v * 0.55, 'sawtooth', 200);
        }
        break;
      }
      case 'melee_attack': {
        if (preset === 'none') {
          break;
        }
        const meleeUrl = getBuiltinMeleeAudioUrl(preset || 'melee-slash');
        if (meleeUrl && this.playAudioUrl(meleeUrl, vol)) {
          break;
        }
        if (preset === 'melee-whoosh') {
          this.playNoise(0.16, 0, v * 1.1, 2100, 420, 'bandpass');
          this.playTone(540, 0.12, 0, v * 0.65, 'triangle', 190);
        } else if (preset === 'melee-punch') {
          this.playTone(195, 0.13, 0, v * 1.25, 'triangle', 58);
          this.playNoise(0.06, 0, v * 0.9, 1300, 320, 'lowpass');
        } else if (preset === 'melee-sparks') {
          this.playNoise(0.09, 0, v * 0.95, 5200, 1800, 'highpass');
          this.playNoise(0.08, 0.05, v * 0.75, 4200, 1400, 'bandpass');
          this.playTone(1760, 0.05, 0.01, v * 0.65, 'sine', 2480);
          this.playTone(2340, 0.06, 0.04, v * 0.55, 'triangle', 1420);
        } else if (preset === 'melee-claw') {
          this.playNoise(0.07, 0, v * 0.95, 3600, 1100, 'bandpass');
          this.playTone(980, 0.06, 0, v * 0.7, 'sawtooth', 360);
          this.playNoise(0.07, 0.06, v * 0.85, 4000, 1300, 'bandpass');
          this.playTone(1160, 0.06, 0.06, v * 0.6, 'sawtooth', 420);
        } else if (preset === 'melee-magic') {
          this.playNoise(0.12, 0, v * 0.6, 3400, 1600, 'bandpass');
          this.playTone(660, 0.11, 0, v * 0.85, 'sine', 1320);
          this.playTone(990, 0.13, 0.03, v * 0.65, 'triangle', 1760);
        } else if (preset === 'melee-heavy') {
          this.playTone(145, 0.2, 0, v * 1.35, 'sawtooth', 46);
          this.playTone(96, 0.22, 0.02, v * 1.1, 'sine', 38);
          this.playNoise(0.14, 0, v * 0.95, 850, 170, 'lowpass');
        } else {
          // Default 'melee-slash'
          this.playNoise(0.13, 0, v * 1.05, 4200, 950, 'highpass');
          this.playTone(1380, 0.09, 0, v * 0.75, 'triangle', 540);
        }
        break;
      }
      case 'collect':
        if (preset === 'collect-crystal') {
          this.playTone(880, 0.09, 0, v, 'sine');
          this.playTone(1318.5, 0.14, 0.06, v, 'sine');
        } else if (preset === 'collect-berry') {
          this.playTone(520, 0.08, 0, v, 'triangle', 780);
        } else if (preset === 'collect-heart') {
          this.playTone(587.33, 0.08, 0, v, 'sine');
          this.playTone(880, 0.16, 0.06, v, 'sine');
        } else if (preset === 'collect-key') {
          this.playTone(987.77, 0.08, 0, v, 'triangle');
          this.playTone(1396.91, 0.16, 0.05, v, 'sine');
        } else if (preset === 'collect-chest') {
          this.playTone(523.25, 0.08, 0, v, 'triangle');
          this.playTone(659.25, 0.08, 0.06, v, 'triangle');
          this.playTone(1046.5, 0.2, 0.12, v * 1.05, 'sine');
        } else if (preset === 'collect-energy') {
          this.playTone(440, 0.14, 0, v, 'triangle', 1120);
          this.playTone(880, 0.12, 0.05, v * 0.85, 'sine', 1560);
        } else {
          this.playTone(740, 0.07, 0, v, 'triangle');
          this.playTone(1046.5, 0.14, 0.06, v, 'triangle');
        }
        break;
      case 'coin_collect':
        if (preset === 'coin-chime') {
          this.playTone(987.77, 0.06, 0, v, 'triangle');
          this.playTone(1318.5, 0.14, 0.05, v, 'sine');
        } else {
          this.playTone(1046.5, 0.06, 0, v, 'sine');
          this.playTone(1567.98, 0.14, 0.05, v * 0.9, 'triangle');
        }
        break;
      case 'obstacle_hit':
        if (preset === 'hit-break') {
          this.playNoise(0.14, 0, v * 1.1, 1600, 280, 'bandpass');
          this.playTone(165, 0.12, 0, v * 1.1, 'sawtooth', 62);
        } else {
          this.playTone(190, 0.18, 0, v * 1.1, 'sawtooth', 85);
        }
        break;
      case 'player_damage':
      case 'life_lost':
        if (preset === 'damage-zap') {
          this.playTone(340, 0.16, 0, v * 1.0, 'square', 110);
          this.playTone(520, 0.12, 0.02, v * 0.65, 'triangle', 180);
        } else if (preset === 'damage-soft') {
          this.playTone(392, 0.13, 0, v * 0.85, 'sine', 294);
          this.playTone(294, 0.18, 0.09, v * 0.75, 'triangle', 220);
        } else {
          this.playTone(185, 0.17, 0, v * 1.15, 'sawtooth', 75);
          this.playNoise(0.08, 0, v * 0.65, 1100, 260, 'lowpass');
        }
        break;
      case 'bomb_warning':
        this.playTone(880, 0.08, 0, v * 0.85, 'square', 660);
        break;
      case 'bomb_explosion':
        this.playTone(140, 0.32, 0, v * 1.35, 'sawtooth', 42);
        this.playTone(95, 0.36, 0.04, v * 1.1, 'triangle', 38);
        break;
      case 'enemy_hit':
        if (preset === 'enemy-hit-heavy') {
          this.playTone(220, 0.12, 0, v * 1.15, 'sawtooth', 92);
          this.playNoise(0.07, 0, v * 0.75, 1400, 380, 'lowpass');
        } else {
          this.playTone(320, 0.09, 0, v, 'square', 180);
        }
        break;
      case 'enemy_defeat':
        if (preset === 'enemy-fanfare') {
          this.playTone(523.25, 0.08, 0, v, 'triangle');
          this.playTone(783.99, 0.12, 0.05, v, 'sine');
          this.playTone(1046.5, 0.18, 0.11, v, 'sine');
        } else {
          this.playTone(440, 0.08, 0, v, 'triangle', 660);
          this.playTone(880, 0.16, 0.07, v, 'sine');
        }
        break;
      case 'portal_open':
        if (preset === 'portal-checkpoint') {
          this.playTone(587.33, 0.1, 0, v * 0.9, 'sine');
          this.playTone(880, 0.18, 0.07, v, 'sine');
        } else {
          this.playTone(440, 0.14, 0, v * 0.9, 'sine', 659);
          this.playTone(659, 0.18, 0.09, v, 'sine', 987);
        }
        break;
      case 'level_complete':
        this.playTone(523.25, 0.11, 0, v, 'triangle');
        this.playTone(659.25, 0.11, 0.09, v, 'triangle');
        this.playTone(783.99, 0.22, 0.18, v, 'triangle');
        break;
      case 'victory':
        this.playTone(523.25, 0.11, 0, v, 'triangle');
        this.playTone(659.25, 0.11, 0.09, v, 'triangle');
        this.playTone(783.99, 0.11, 0.18, v, 'triangle');
        this.playTone(1046.5, 0.3, 0.27, v * 1.1, 'sine');
        break;
      case 'game_over':
        this.playTone(392, 0.16, 0, v, 'sine');
        this.playTone(329.63, 0.16, 0.14, v, 'sine');
        this.playTone(261.63, 0.28, 0.28, v, 'sine');
        break;
    }
  }

  startMusic(musicId: string, overrideLoop?: boolean) {
    if (!this.config.enabled) return;
    if (this.currentMusicId === musicId && (this.bgmTimer !== null || this.customAudioEl)) {
      return;
    }
    this.stopMusic();
    this.currentMusicId = musicId;

    const shouldLoop = overrideLoop ?? this.config.musicLoop ?? true;

    if (musicId.startsWith('blob:') && this.customAudioUrls[musicId]) {
      const audio = new Audio(this.customAudioUrls[musicId]);
      audio.loop = shouldLoop;
      audio.volume = Math.max(0, Math.min(1, this.config.musicVolume * 0.78));
      this.customAudioEl = audio;
      audio.onended = () => {
        if (!audio.loop && this.customAudioEl === audio) {
          this.customAudioEl = null;
          this.currentMusicId = null;
        }
      };
      void audio.play().catch(() => {});
      return;
    }

    const preset = MUSIC_PRESETS.find((m) => m.id === musicId) ?? MUSIC_PRESETS[0];
    const stepMs = Math.round((60 / preset.tempoBpm) * 500);
    this.bgmStep = 0;

    const tick = () => {
      if (!this.config.enabled || this.currentMusicId !== musicId) return;
      if (!shouldLoop && this.bgmStep >= preset.notes.length * 2) {
        this.stopMusic();
        return;
      }
      const mv = Math.max(0, Math.min(1, this.config.musicVolume));
      if (mv > 0.01) {
        const note = preset.notes[this.bgmStep % preset.notes.length];
        this.playTone(note, stepMs / 1000 * 0.85, 0, 0.05 * mv, 'sine');
        if (this.bgmStep % 2 === 0) {
          this.playTone(note * 0.5, stepMs / 1000 * 1.4, 0, 0.036 * mv, 'triangle');
        }
      }
      this.bgmStep += 1;
    };

    tick();
    this.bgmTimer = window.setInterval(tick, stepMs);
  }

  previewMusicLoopSeam(musicId: string) {
    if (!this.config.enabled) return;
    this.stopMusic();
    if (musicId.startsWith('blob:') && this.customAudioUrls[musicId]) {
      this.currentMusicId = musicId;
      const audio = new Audio(this.customAudioUrls[musicId]);
      audio.loop = true;
      audio.volume = Math.max(0, Math.min(1, this.config.musicVolume * 0.78));
      this.customAudioEl = audio;
      audio.onloadedmetadata = () => {
        if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 4.5) {
          try {
            audio.currentTime = Math.max(0, audio.duration - 3.5);
          } catch {
            // ignore seek restrictions
          }
        }
      };
      void audio.play().catch(() => {});
      return;
    }
    this.startMusic(musicId, true);
  }

  stopMusic() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.currentTime = 0;
      this.customAudioEl = null;
    }
    this.currentMusicId = null;
  }

  startAtmosphere(atmoId: string) {
    if (!this.config.enabled || !atmoId || atmoId === 'none') {
      this.stopAtmosphere();
      return;
    }
    if (this.activeAtmoId === atmoId && (this.atmoTimer !== null || this.customAtmoEl)) {
      return;
    }
    this.stopAtmosphere();
    this.activeAtmoId = atmoId;

    const av = Math.max(
      0,
      Math.min(1, typeof this.config.atmosphereVolume === 'number' ? this.config.atmosphereVolume : 0.45),
    );
    if (atmoId.startsWith('blob:') && this.customAudioUrls[atmoId]) {
      const audio = new Audio(this.customAudioUrls[atmoId]);
      audio.loop = true;
      audio.volume = Math.max(0, Math.min(1, av * 0.55));
      this.customAtmoEl = audio;
      void audio.play().catch(() => {});
      return;
    }

    const preset = ATMOSPHERE_PRESETS.find((a) => a.id === atmoId);
    if (!preset || preset.id === 'none') return;

    const pulse = () => {
      if (!this.config.enabled || this.activeAtmoId !== atmoId) return;
      const curAv = Math.max(
        0,
        Math.min(1, typeof this.config.atmosphereVolume === 'number' ? this.config.atmosphereVolume : 0.45),
      );
      if (curAv <= 0.01) return;
      this.playNoise(1.4, 0, 0.032 * curAv, preset.filterFreq, Math.max(120, preset.filterFreq * 0.6), 'lowpass');
      if (preset.shimmerFreq > 0) {
        this.playTone(preset.shimmerFreq, 0.35, 0.25, 0.018 * curAv, 'sine', preset.shimmerFreq * 1.06);
      }
    };

    pulse();
    this.atmoTimer = window.setInterval(pulse, 1500);
  }

  stopAtmosphere() {
    if (this.atmoTimer !== null) {
      window.clearInterval(this.atmoTimer);
      this.atmoTimer = null;
    }
    if (this.customAtmoEl) {
      this.customAtmoEl.pause();
      this.customAtmoEl.currentTime = 0;
      this.customAtmoEl = null;
    }
    this.activeAtmoId = null;
  }
}

export const studioAudio = new StudioAudioEngine();
