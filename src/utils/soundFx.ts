const MUTE_KEY = 'renderia_studio_muted';

class SoundEffects {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(value: boolean): void {
    this.muted = value;
    try {
      localStorage.setItem(MUTE_KEY, String(value));
    } catch {
      // ignore storage errors
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, startOffset = 0, volume = 0.08, type: OscillatorType = 'sine'): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick(): void {
    this.tone(520, 0.07, 0, 0.045, 'triangle');
  }

  playSuccess(): void {
    this.tone(523.25, 0.12, 0, 0.07, 'triangle');
    this.tone(659.25, 0.18, 0.08, 0.07, 'triangle');
  }

  playError(): void {
    this.tone(310, 0.12, 0, 0.06, 'sine');
    this.tone(250, 0.16, 0.09, 0.05, 'sine');
  }

  playReward(): void {
    this.tone(523.25, 0.12, 0, 0.07, 'triangle');
    this.tone(659.25, 0.12, 0.09, 0.07, 'triangle');
    this.tone(783.99, 0.15, 0.18, 0.08, 'triangle');
    this.tone(1046.5, 0.28, 0.27, 0.09, 'sine');
  }
}

export const soundFx = new SoundEffects();
