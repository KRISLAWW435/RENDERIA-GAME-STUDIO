export type IntroVoicePlaybackState = 'idle' | 'speaking';

export interface IntroVoiceProgressSnapshot {
  state: IntroVoicePlaybackState;
  currentTimeSec: number;
  durationSec: number;
  ratio: number;
}

export interface IntroSpeakParams {
  title?: string;
  text: string;
  voiceSource?: 'tts' | 'audio';
  audioUrl?: string;
  voiceName?: string;
  voiceLang?: string;
  rate?: number;
}

export interface IntroSpeakResult {
  ok: boolean;
  mode?: 'audio';
  reason?: 'empty' | 'no-audio' | 'playback-failed';
}

export function buildNarrationText(title: string | undefined, text: string): string {
  const cleanText = (text || '').trim();
  const cleanTitle = (title || '').trim();
  if (!cleanText && !cleanTitle) return '';
  if (!cleanText) return cleanTitle;
  if (!cleanTitle) return cleanText;
  if (cleanText.toLowerCase().startsWith(cleanTitle.toLowerCase())) {
    return cleanText;
  }
  const hasTerminal = /[.!?…]$/.test(cleanTitle);
  return `${cleanTitle}${hasTerminal ? '' : '.'} ${cleanText}`;
}

export function clampVoiceRate(rate?: number): number {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return 0.95;
  return Math.max(0.75, Math.min(1.25, Math.round(rate * 100) / 100));
}

class IntroVoiceController {
  private audioEl: HTMLAudioElement | null = null;
  private activeAudioUrl: string | null = null;
  private playbackNonce = 0;
  private state: IntroVoicePlaybackState = 'idle';
  private currentTimeSec = 0;
  private durationSec = 0;
  private stateListeners = new Set<(state: IntroVoicePlaybackState) => void>();
  private progressListeners = new Set<(snap: IntroVoiceProgressSnapshot) => void>();

  private emitProgress() {
    const ratio =
      this.durationSec > 0 && Number.isFinite(this.durationSec)
        ? Math.max(0, Math.min(1, this.currentTimeSec / this.durationSec))
        : 0;
    const snap: IntroVoiceProgressSnapshot = {
      state: this.state,
      currentTimeSec: this.currentTimeSec,
      durationSec: this.durationSec,
      ratio,
    };
    this.progressListeners.forEach((cb) => cb(snap));
  }

  private setState(next: IntroVoicePlaybackState) {
    if (this.state !== next) {
      this.state = next;
      this.stateListeners.forEach((cb) => cb(next));
    }
    this.emitProgress();
  }

  getState(): IntroVoicePlaybackState {
    return this.state;
  }

  isPlayingAudioUrl(audioUrl?: string): boolean {
    return (
      Boolean(audioUrl) &&
      this.state === 'speaking' &&
      this.activeAudioUrl === audioUrl &&
      this.audioEl !== null
    );
  }

  subscribe(listener: (state: IntroVoicePlaybackState) => void): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  subscribeProgress(listener: (snap: IntroVoiceProgressSnapshot) => void): () => void {
    this.progressListeners.add(listener);
    listener({
      state: this.state,
      currentTimeSec: this.currentTimeSec,
      durationSec: this.durationSec,
      ratio:
        this.durationSec > 0
          ? Math.max(0, Math.min(1, this.currentTimeSec / this.durationSec))
          : 0,
    });
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  seek(seconds: number): void {
    if (!this.audioEl || !Number.isFinite(seconds)) return;
    try {
      const dur = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : this.durationSec;
      const clamped = Math.max(0, Math.min(dur || seconds, seconds));
      this.audioEl.currentTime = clamped;
      this.currentTimeSec = clamped;
      this.emitProgress();
    } catch {
      // ignore seek failure
    }
  }

  stop(): void {
    this.playbackNonce += 1;
    if (this.audioEl) {
      try {
        this.audioEl.ontimeupdate = null;
        this.audioEl.onloadedmetadata = null;
        this.audioEl.ondurationchange = null;
        this.audioEl.onended = null;
        this.audioEl.onerror = null;
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch {
        // ignore audio reset issues
      }
      this.audioEl = null;
    }
    this.activeAudioUrl = null;
    this.currentTimeSec = 0;
    this.durationSec = 0;
    this.setState('idle');
  }

  speak(params: IntroSpeakParams): IntroSpeakResult {
    this.stop();
    const myNonce = this.playbackNonce;

    if (!params.audioUrl) {
      return { ok: false, reason: 'no-audio' };
    }
    if (typeof Audio === 'undefined') {
      return { ok: false, reason: 'playback-failed' };
    }

    try {
      const audio = new Audio(params.audioUrl);
      audio.preload = 'auto';
      this.audioEl = audio;
      this.activeAudioUrl = params.audioUrl;
      this.currentTimeSec = 0;
      this.durationSec = Number.isFinite(audio.duration) ? audio.duration : 0;
      this.setState('speaking');

      const syncDuration = () => {
        if (this.playbackNonce !== myNonce) return;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          this.durationSec = audio.duration;
          this.emitProgress();
        }
      };

      audio.onloadedmetadata = syncDuration;
      audio.ondurationchange = syncDuration;

      audio.ontimeupdate = () => {
        if (this.playbackNonce !== myNonce) return;
        this.currentTimeSec = audio.currentTime || 0;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          this.durationSec = audio.duration;
        }
        this.emitProgress();
      };

      audio.onended = () => {
        if (this.playbackNonce === myNonce) {
          this.audioEl = null;
          this.activeAudioUrl = null;
          this.currentTimeSec = 0;
          this.setState('idle');
        }
      };

      audio.onerror = () => {
        if (this.playbackNonce === myNonce) {
          this.audioEl = null;
          this.activeAudioUrl = null;
          this.currentTimeSec = 0;
          this.setState('idle');
        }
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (this.playbackNonce === myNonce) {
            this.audioEl = null;
            this.activeAudioUrl = null;
            this.currentTimeSec = 0;
            this.setState('idle');
          }
        });
      }
      return { ok: true, mode: 'audio' };
    } catch {
      this.activeAudioUrl = null;
      this.setState('idle');
      return { ok: false, reason: 'playback-failed' };
    }
  }
}

export const introVoice = new IntroVoiceController();
