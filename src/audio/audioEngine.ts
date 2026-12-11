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
  shoot: 'Выстрел / атака героя',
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
  ],
  game_start: [{ id: 'start-chime', title: 'Аккорд старта', event: 'game_start' }],
  jump: [
    { id: 'jump-boing', title: 'Лёгкий прыжок', event: 'jump' },
    { id: 'jump-retro', title: 'Аркадный прыжок', event: 'jump' },
    { id: 'jump-air', title: 'Воздушный рывок', event: 'jump' },
  ],
  shoot: [
    { id: 'shoot-laser', title: 'Лазерный луч', event: 'shoot' },
    { id: 'shoot-magic', title: 'Магическая искра', event: 'shoot' },
    { id: 'shoot-fire', title: 'Огненный залп', event: 'shoot' },
    { id: 'shoot-plasma', title: 'Энерго-импульс', event: 'shoot' },
    { id: 'shoot-whoosh', title: 'Свист броска', event: 'shoot' },
  ],
  collect: [
    { id: 'collect-coin', title: 'Звон монеты', event: 'collect' },
    { id: 'collect-crystal', title: 'Искры кристалла', event: 'collect' },
    { id: 'collect-berry', title: 'Сочный сбор', event: 'collect' },
  ],
  coin_collect: [
    { id: 'coin-sparkle', title: 'Звонкая монетка', event: 'coin_collect' },
    { id: 'coin-chime', title: 'Двойной звон', event: 'coin_collect' },
  ],
  obstacle_hit: [{ id: 'hit-thud', title: 'Удар о преграду', event: 'obstacle_hit' }],
  player_damage: [
    { id: 'damage-crunch', title: 'Резкий урон', event: 'player_damage' },
    { id: 'damage-zap', title: 'Импульс урона', event: 'player_damage' },
  ],
  life_lost: [{ id: 'life-down', title: 'Минус сердце', event: 'life_lost' }],
  bomb_warning: [{ id: 'bomb-beep', title: 'Тревожный писк', event: 'bomb_warning' }],
  bomb_explosion: [{ id: 'bomb-boom', title: 'Басовый взрыв', event: 'bomb_explosion' }],
  enemy_hit: [{ id: 'enemy-tap', title: 'Попадание по врагу', event: 'enemy_hit' }],
  enemy_defeat: [{ id: 'enemy-pop', title: 'Победа над врагом', event: 'enemy_defeat' }],
  portal_open: [{ id: 'portal-whoosh', title: 'Сияние портала', event: 'portal_open' }],
  level_complete: [{ id: 'level-fanfare', title: 'Фанфары уровня', event: 'level_complete' }],
  victory: [{ id: 'victory-fanfare', title: 'Победный салют', event: 'victory' }],
  game_over: [{ id: 'gameover-soft', title: 'Мягкий финал', event: 'game_over' }],
};

export const BUILTIN_SHOOT_AUDIO_PATHS: Record<string, string> = {
  'shoot-laser': 'assets/aistudio/lasershot_709be124.mp3',
  'shoot-magic': 'assets/aistudio/mag_21ee8a0c.mp3',
  'shoot-fire': 'assets/aistudio/f2_9438cd1c.MP3',
  'shoot-plasma': 'assets/aistudio/im_bef35575.mp3',
  'shoot-whoosh': 'assets/aistudio/s_965af022.mp3',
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

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private currentMusicId: string | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private decodedBuffers = new Map<string, AudioBuffer>();
  private decodingUrls = new Set<string>();
  private config: AudioConfig = {
    enabled: true,
    musicVolume: 0.45,
    sfxVolume: 0.7,
    menuMusicId: 'calm',
    gameplayMusicId: 'adventure',
    sfxPresets: {
      ui_click: 'click-pop',
      game_start: 'start-chime',
      jump: 'jump-boing',
      shoot: 'shoot-laser',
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
      this.customAudioUrls = customUrls;
    }
    if (!nextConfig.enabled) {
      this.stopMusic();
    } else if (this.customAudioEl) {
      this.customAudioEl.volume = Math.max(0, Math.min(1, nextConfig.musicVolume));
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
      case 'collect':
        if (preset === 'collect-crystal') {
          this.playTone(880, 0.09, 0, v, 'sine');
          this.playTone(1318.5, 0.14, 0.06, v, 'sine');
        } else if (preset === 'collect-berry') {
          this.playTone(520, 0.08, 0, v, 'triangle', 780);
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
      case 'player_damage':
      case 'life_lost':
        this.playTone(preset === 'damage-zap' ? 240 : 190, 0.18, 0, v * 1.1, 'sawtooth', 85);
        break;
      case 'bomb_warning':
        this.playTone(880, 0.08, 0, v * 0.85, 'square', 660);
        break;
      case 'bomb_explosion':
        this.playTone(140, 0.32, 0, v * 1.35, 'sawtooth', 42);
        this.playTone(95, 0.36, 0.04, v * 1.1, 'triangle', 38);
        break;
      case 'enemy_hit':
        this.playTone(320, 0.09, 0, v, 'square', 180);
        break;
      case 'enemy_defeat':
        this.playTone(440, 0.08, 0, v, 'triangle', 660);
        this.playTone(880, 0.16, 0.07, v, 'sine');
        break;
      case 'portal_open':
        this.playTone(440, 0.14, 0, v * 0.9, 'sine', 659);
        this.playTone(659, 0.18, 0.09, v, 'sine', 987);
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

  startMusic(musicId: string) {
    if (!this.config.enabled) return;
    if (this.currentMusicId === musicId && (this.bgmTimer !== null || this.customAudioEl)) {
      return;
    }
    this.stopMusic();
    this.currentMusicId = musicId;

    if (musicId.startsWith('blob:') && this.customAudioUrls[musicId]) {
      const audio = new Audio(this.customAudioUrls[musicId]);
      audio.loop = true;
      audio.volume = Math.max(0, Math.min(1, this.config.musicVolume));
      this.customAudioEl = audio;
      void audio.play().catch(() => {});
      return;
    }

    const preset = MUSIC_PRESETS.find((m) => m.id === musicId) ?? MUSIC_PRESETS[0];
    const stepMs = Math.round((60 / preset.tempoBpm) * 500);
    this.bgmStep = 0;

    const tick = () => {
      if (!this.config.enabled || this.currentMusicId !== musicId) return;
      const mv = Math.max(0, Math.min(1, this.config.musicVolume));
      if (mv > 0.01) {
        const note = preset.notes[this.bgmStep % preset.notes.length];
        this.playTone(note, stepMs / 1000 * 0.85, 0, 0.055 * mv, 'sine');
        if (this.bgmStep % 2 === 0) {
          this.playTone(note * 0.5, stepMs / 1000 * 1.4, 0, 0.04 * mv, 'triangle');
        }
      }
      this.bgmStep += 1;
    };

    tick();
    this.bgmTimer = window.setInterval(tick, stepMs);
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
}

export const studioAudio = new StudioAudioEngine();
