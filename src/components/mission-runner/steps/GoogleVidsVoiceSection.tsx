import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileAudio,
  Film,
  Loader2,
  MessageSquareText,
  Mic,
  RefreshCw,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  introVoice,
  type IntroVoiceProgressSnapshot,
} from '../../../audio/introVoiceEngine';
import {
  extractAudioFromVideoFile,
  formatAudioDuration,
  formatAudioFileSize,
  Mp4AudioExtractionError,
  type ExtractedAudioResult,
  type Mp4AudioExtractionProgress,
} from '../../../audio/mp4AudioExtractor';
import {
  GOOGLE_VIDS_GUIDE_STEPS,
  GOOGLE_VIDS_URL,
  resolveGuideImageUrl,
} from '../../../data/googleVidsGuide';
import { soundFx } from '../../../utils/soundFx';

interface GoogleVidsVoiceSectionProps {
  storyTitle: string;
  storyText: string;
  voiceEnabled: boolean;
  audioAssetId: string;
  audioFileName: string;
  audioDurationSec?: number;
  audioSizeBytes?: number;
  audioStoryTextSnapshot?: string;
  audioObjectUrl: string;
  onAudioExtracted: (result: ExtractedAudioResult) => Promise<void> | void;
  onRemoveAudio: () => Promise<void> | void;
  onChooseTextOnly: () => void;
  onChooseGoogleVids: () => void;
  onConfirmKeepOldAudio: () => void;
}

const PROGRESS_STEPS: Array<{ step: 1 | 2 | 3 | 4; label: string }> = [
  { step: 1, label: '1. Проверяем видео' },
  { step: 2, label: '2. Извлекаем голос' },
  { step: 3, label: '3. Подготавливаем аудио' },
  { step: 4, label: '4. Готово!' },
];

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for iframe clipboard policies
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function GuideIllustration({
  imagePath,
  alt,
  caption,
}: {
  imagePath: string;
  alt: string;
  caption: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = resolveGuideImageUrl(imagePath);

  return (
    <figure className="space-y-1.5">
      <div className="relative w-full aspect-[16/9] rounded-xl overflow-hidden border border-[#DFE9E7] bg-[#F8FAFC]">
        {!failed ? (
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-contain bg-[#F8FAFC]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center bg-[#F4F8F7]">
            <Film className="w-7 h-7 text-[#6E52B8]" aria-hidden="true" />
            <span className="text-xs font-bold text-[#263D45]">{caption}</span>
          </div>
        )}
      </div>
      <figcaption className="text-[11px] font-medium text-[#4C656C] leading-snug">
        {caption}
      </figcaption>
    </figure>
  );
}

export function GoogleVidsVoiceSection({
  storyTitle,
  storyText,
  voiceEnabled,
  audioAssetId,
  audioFileName,
  audioDurationSec,
  audioSizeBytes,
  audioStoryTextSnapshot,
  audioObjectUrl,
  onAudioExtracted,
  onRemoveAudio,
  onChooseTextOnly,
  onChooseGoogleVids,
  onConfirmKeepOldAudio,
}: GoogleVidsVoiceSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [showReplaceUploader, setShowReplaceUploader] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<Mp4AudioExtractionProgress | null>(null);
  const [extractionError, setExtractionError] = useState<string | null>(null);
  const [playbackSnap, setPlaybackSnap] = useState<IntroVoiceProgressSnapshot>({
    state: 'idle',
    currentTimeSec: 0,
    durationSec: audioDurationSec || 0,
    ratio: 0,
  });

  useEffect(() => {
    return introVoice.subscribeProgress(setPlaybackSnap);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const hasSavedAudio = Boolean(audioAssetId);
  const textOnlyChosen = !voiceEnabled;
  const trimmedStory = storyText.trim();
  const hasStoryTextMismatch =
    hasSavedAudio &&
    typeof audioStoryTextSnapshot === 'string' &&
    audioStoryTextSnapshot.trim().length > 0 &&
    trimmedStory.length > 0 &&
    audioStoryTextSnapshot.trim() !== trimmedStory;

  const handleCopyStory = async () => {
    soundFx.playClick();
    const textToCopy = trimmedStory || storyTitle.trim();
    const ok = await copyTextWithFallback(textToCopy);
    if (ok) {
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2600);
    }
  };

  const handleVideoFile = async (file: File) => {
    if (isProcessing) return;
    soundFx.playClick();
    introVoice.stop();
    setExtractionError(null);
    setIsProcessing(true);
    setProgress({
      stage: 'checking',
      stepNumber: 1,
      label: 'Проверяем видео',
      percent: 10,
    });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await extractAudioFromVideoFile(file, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      if (controller.signal.aborted) return;
      await onAudioExtracted(result);
      soundFx.playSuccess();
      setShowReplaceUploader(false);
      setProgress(null);
    } catch (err) {
      if (err instanceof Mp4AudioExtractionError && err.code === 'cancelled') {
        setProgress(null);
        setExtractionError(err.message);
      } else if (err instanceof Mp4AudioExtractionError) {
        setProgress(null);
        setExtractionError(err.message);
      } else {
        setProgress(null);
        setExtractionError('Не удалось прочитать видео. Попробуй скачать MP4 ещё раз');
      }
    } finally {
      abortRef.current = null;
      setIsProcessing(false);
    }
  };

  const handleCancelExtraction = () => {
    soundFx.playClick();
    abortRef.current?.abort();
  };

  const handleTogglePlayReadyAudio = () => {
    soundFx.playClick();
    if (playbackSnap.state === 'speaking') {
      introVoice.stop();
      return;
    }
    if (!audioObjectUrl) return;
    introVoice.speak({
      title: storyTitle.trim(),
      text: trimmedStory,
      voiceSource: 'audio',
      audioUrl: audioObjectUrl,
    });
  };

  const totalDur = playbackSnap.durationSec || audioDurationSec || 0;
  const displayPercent =
    playbackSnap.state === 'speaking' ? Math.round(playbackSnap.ratio * 100) : 0;

  return (
    <section
      data-testid="intro-voice-panel"
      className="rounded-2xl border border-[#DFE9E7] bg-white p-5 space-y-5"
    >
      {/* Hidden MP4 / Audio File Input (shared for initial upload and replace) */}
      <input
        ref={fileInputRef}
        type="file"
        data-testid="google-vids-mp4-input"
        accept=".mp4,video/mp4,.m4v,.mov,.webm,video/quicktime,video/webm,.mp3,.m4a,.wav,.ogg,audio/*"
        disabled={isProcessing}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) {
            void handleVideoFile(picked);
          }
          e.target.value = '';
        }}
      />

      {/* Section 2: Header & Equal Two-Path Choice */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <Mic className="w-4 h-4 text-[#6E52B8] shrink-0" aria-hidden="true" />
              <h4 className="font-display font-extrabold text-base text-[#263D45]">
                Хочешь, чтобы историю рассказывал голос?
              </h4>
              <span className="px-2 py-0.5 rounded-lg bg-[#F5F2FC] border border-[#9679DD]/35 text-[11px] font-bold text-[#4B3687]">
                Необязательно
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
              Ты можешь добавить голосовую озвучку через Google Vids или оставить красивое текстовое предисловие без звука.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="voice-option-google-vids"
            onClick={() => {
              soundFx.playClick();
              onChooseGoogleVids();
            }}
            className={`min-h-[48px] px-4 py-3 rounded-2xl border-2 text-left flex items-center gap-3 cursor-pointer transition-colors ${
              !textOnlyChosen
                ? 'bg-[#F5F2FC] border-[#6E52B8] text-[#263D45]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#9679DD]'
            }`}
          >
            <Volume2
              className={`w-5 h-5 shrink-0 ${!textOnlyChosen ? 'text-[#6E52B8]' : 'text-[#667D82]'}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="font-display font-extrabold text-xs sm:text-sm text-[#263D45]">
                1. Создать озвучку через Google Vids
              </div>
              <div className="text-[11px] text-[#4C656C]">
                Голос рассказчика из видео MP4
              </div>
            </div>
          </button>

          <button
            type="button"
            data-testid="voice-option-text-only"
            onClick={() => {
              soundFx.playClick();
              introVoice.stop();
              onChooseTextOnly();
            }}
            className={`min-h-[48px] px-4 py-3 rounded-2xl border-2 text-left flex items-center gap-3 cursor-pointer transition-colors ${
              textOnlyChosen
                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#263D45]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
            }`}
          >
            <MessageSquareText
              className={`w-5 h-5 shrink-0 ${textOnlyChosen ? 'text-[#168E86]' : 'text-[#667D82]'}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="font-display font-extrabold text-xs sm:text-sm text-[#263D45]">
                2. Продолжить только с текстом
              </div>
              <div className="text-[11px] text-[#4C656C]">
                Красивое текстовое предисловие без звука
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Text-Only Confirmation Banner */}
      {textOnlyChosen && (
        <div
          data-testid="voice-text-only-summary"
          className="rounded-2xl border border-[#20B5A7]/40 bg-[#EAF8F6] p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-0.5 max-w-2xl">
            <div className="font-display font-extrabold text-sm text-[#116E67]">
              История будет показана игроку красивым текстом
            </div>
            <p className="text-xs text-[#263D45]">
              Это полноценный вариант вступления: можно переходить к следующему этапу урока или в любой момент добавить озвучку.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onChooseGoogleVids();
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-[#20B5A7] bg-white hover:bg-[#F8FBFA] text-xs font-extrabold text-[#116E67] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Добавить озвучку позже
          </button>
        </div>
      )}

      {/* Section 6: Compact Ready Voiceover Card */}
      {!textOnlyChosen && hasSavedAudio && (
        <div
          data-testid="ready-voiceover-card"
          className="rounded-2xl border-2 border-[#20B5A7]/55 bg-[#F4FBF9] p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#168E86] shrink-0" aria-hidden="true" />
              <h5 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                Твоя история теперь может звучать!
              </h5>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#4C656C] tabular-nums">
              <FileAudio className="w-3.5 h-3.5 text-[#168E86]" aria-hidden="true" />
              <span className="font-bold text-[#263D45] truncate max-w-[200px]">
                {audioFileName || 'Озвучка истории'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatAudioDuration(totalDur)}</span>
              {typeof audioSizeBytes === 'number' && audioSizeBytes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatAudioFileSize(audioSizeBytes)}</span>
                </>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={displayPercent}
              className="w-full h-2.5 rounded-full bg-[#DCEEEB] overflow-hidden cursor-pointer"
              onClick={(e) => {
                if (!totalDur || playbackSnap.state !== 'speaking') return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                introVoice.seek(ratio * totalDur);
              }}
            >
              <div
                className="h-full bg-[#20B5A7] transition-[width] duration-150"
                style={{ width: `${displayPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#4C656C] tabular-nums">
              <span>
                {playbackSnap.state === 'speaking'
                  ? formatAudioDuration(playbackSnap.currentTimeSec)
                  : '0:00'}
              </span>
              <span>{formatAudioDuration(totalDur)}</span>
            </div>
          </div>

          {/* Mismatch Warning when Story Text Was Edited After Audio Upload */}
          {hasStoryTextMismatch && (
            <div
              data-testid="audio-story-mismatch-warning"
              className="rounded-xl border border-[#F3C54A]/70 bg-[#FFF8EB] p-3 flex flex-wrap items-center justify-between gap-2.5"
            >
              <div className="flex items-start gap-2 text-xs text-[#7D570A]">
                <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Текст изменён. Текущая озвучка может не совпадать с историей.</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setShowReplaceUploader(true);
                    fileInputRef.current?.click();
                  }}
                  className="min-h-[32px] px-3 py-1 rounded-lg bg-white border border-[#F3C54A] text-[11px] font-extrabold text-[#7D570A] hover:bg-[#FFFDF7] whitespace-nowrap cursor-pointer"
                >
                  Заменить озвучку
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onConfirmKeepOldAudio();
                  }}
                  className="min-h-[32px] px-3 py-1 rounded-lg bg-white border border-[#DFE9E7] text-[11px] font-bold text-[#4C656C] hover:text-[#263D45] whitespace-nowrap cursor-pointer"
                >
                  Оставить старую запись
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="intro-voice-listen-btn"
                onClick={handleTogglePlayReadyAudio}
                disabled={!audioObjectUrl}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {playbackSnap.state === 'speaking' ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Остановить</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    <span>Прослушать</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="intro-voice-replace-btn"
                disabled={isProcessing}
                onClick={() => {
                  soundFx.playClick();
                  setShowReplaceUploader((prev) => !prev);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#6E52B8] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#6E52B8]" aria-hidden="true" />
                <span>Заменить озвучку</span>
              </button>

              <button
                type="button"
                data-testid="intro-voice-delete-btn"
                disabled={isProcessing}
                onClick={() => {
                  soundFx.playClick();
                  introVoice.stop();
                  void onRemoveAudio();
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#D95D39] text-xs font-bold text-[#8E351B] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Удалить озвучку</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Google Vids Creation Workflow + Visual 5-Step Guide + MP4 Upload */}
      {!textOnlyChosen && (!hasSavedAudio || showReplaceUploader) && (
        <div className="space-y-5">
          {/* Section 3: Prominent Google Vids Launch Card */}
          <div
            data-testid="google-vids-cta-card"
            className="rounded-2xl border-2 border-[#6E52B8]/35 bg-[#F5F2FC] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="space-y-1 max-w-xl">
              <h5 className="font-display font-extrabold text-base text-[#263D45]">
                Создать озвучку в Google Vids
              </h5>
              <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                Открой Google Vids, вставь свою историю, выбери голос рассказчика и создай аудио. Работа в RENDERIA останется открытой в этой вкладке.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                data-testid="copy-story-for-vids-top-btn"
                onClick={() => void handleCopyStory()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#9679DD]/50 bg-white hover:bg-[#FAF8FE] text-xs font-extrabold text-[#4B3687] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copiedNotice ? 'Текст скопирован!' : 'Скопировать текст для озвучки'}</span>
              </button>

              <a
                href={GOOGLE_VIDS_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="open-google-vids-btn"
                onClick={() => soundFx.playClick()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#6E52B8] hover:bg-[#5B41A1] text-white text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shadow-xs"
              >
                <span>Открыть Google Vids</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Section 4 & 9: Large, Always-Visible 5-Step Child-Friendly Guide */}
          <div data-testid="google-vids-5-step-guide" className="space-y-3.5">
            <h5 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              Как создать голос рассказчика? Всего 5 шагов!
            </h5>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {GOOGLE_VIDS_GUIDE_STEPS.map((step) => (
                <article
                  key={step.stepNumber}
                  data-testid={`google-vids-step-${step.stepNumber}`}
                  className={`rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 flex flex-col gap-3 ${
                    step.stepNumber === 5 ? 'md:col-span-2' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-[#6E52B8] text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0 tabular-nums">
                      {step.stepNumber}
                    </span>
                    <h6 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                      ШАГ {step.stepNumber}. {step.title}
                    </h6>
                  </div>

                  <div
                    className={
                      step.stepNumber === 5
                        ? 'grid grid-cols-1 md:grid-cols-12 gap-4 items-center'
                        : 'space-y-3'
                    }
                  >
                    <div className={step.stepNumber === 5 ? 'md:col-span-6' : ''}>
                      <GuideIllustration
                        imagePath={step.imagePath}
                        alt={step.imageAlt}
                        caption={step.imageCaption}
                      />
                    </div>

                    <div
                      className={`space-y-2 ${step.stepNumber === 5 ? 'md:col-span-6' : ''}`}
                    >
                      {step.paragraphs.map((p, idx) => (
                        <p key={idx} className="text-xs sm:text-sm text-[#263D45] leading-relaxed">
                          {p}
                        </p>
                      ))}

                      {step.bullets && (
                        <ul className="list-disc pl-5 space-y-1 text-xs text-[#4C656C]">
                          {step.bullets.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      )}

                      {step.hasCopyStoryAction && (
                        <div className="pt-1">
                          <button
                            type="button"
                            data-testid="copy-story-for-vids-btn"
                            onClick={() => void handleCopyStory()}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#EAF8F6] border border-[#20B5A7] hover:bg-[#DDF4F0] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                          >
                            <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>
                              {copiedNotice
                                ? 'История скопирована! Вставь её в Google Vids'
                                : 'Скопировать текст для озвучки'}
                            </span>
                          </button>
                        </div>
                      )}

                      {step.stepNumber === 5 && (
                        <p className="text-xs font-extrabold text-[#116E67] pt-1">
                          Готово! Возвращайся в RENDERIA и загрузи скачанный MP4 ниже.
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* Section 5: Large MP4 Upload & Automatic Audio Extraction Dropzone */}
          <div
            data-testid="mp4-audio-upload-zone"
            onDragOver={(e) => {
              e.preventDefault();
              if (!isProcessing) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (isProcessing) return;
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) {
                void handleVideoFile(dropped);
              }
            }}
            className={`rounded-2xl border-2 border-dashed p-5 space-y-4 transition-colors ${
              isDragging
                ? 'border-[#6E52B8] bg-[#F5F2FC]'
                : 'border-[#20B5A7]/55 bg-[#F4FBF9]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <h5 className="font-display font-extrabold text-base text-[#263D45]">
                  Загрузи видео с готовым голосом
                </h5>
                <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                  Выбери MP4 (или MOV / WebM / готовое аудио MP3 / M4A / WAV), которое ты только что скачал из Google Vids. Мы оставим только звуковую дорожку, а картинка из видео нам не понадобится.
                </p>
              </div>

              <button
                type="button"
                data-testid="select-mp4-video-btn"
                disabled={isProcessing}
                onClick={() => {
                  soundFx.playClick();
                  fileInputRef.current?.click();
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] disabled:opacity-55 text-white text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Обрабатываем видео...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>Выбрать видео MP4</span>
                  </>
                )}
              </button>
            </div>

            {/* Section 5.4: Clear 4-Step Processing Progress + Cancel */}
            {isProcessing && progress && (
              <div
                data-testid="mp4-extraction-progress"
                className="rounded-xl border border-[#DFE9E7] bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                    {progress.label}{' '}
                    <span className="text-[#168E86] tabular-nums">({progress.percent}%)</span>
                  </div>
                  <button
                    type="button"
                    data-testid="cancel-mp4-extraction-btn"
                    onClick={handleCancelExtraction}
                    className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#FFF4F0] hover:border-[#D95D39] text-xs font-bold text-[#8E351B] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Отменить</span>
                  </button>
                </div>

                <div className="w-full h-2.5 rounded-full bg-[#E8F1EF] overflow-hidden">
                  <div
                    className="h-full bg-[#20B5A7] transition-[width] duration-200"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {PROGRESS_STEPS.map((st) => {
                    const active = progress.stepNumber === st.step;
                    const done = progress.stepNumber > st.step;
                    return (
                      <div
                        key={st.step}
                        className={`font-bold ${
                          done
                            ? 'text-[#168E86]'
                            : active
                              ? 'text-[#6E52B8]'
                              : 'text-[#667D82]'
                        }`}
                      >
                        {st.label}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section 5.3: Friendly Error Banner */}
            {extractionError && !isProcessing && (
              <div
                data-testid="mp4-extraction-error"
                className="rounded-xl border border-[#E57352]/50 bg-[#FFF4F0] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[#8E351B]"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{extractionError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setExtractionError(null);
                    fileInputRef.current?.click();
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg border border-[#E57352]/60 bg-white hover:bg-[#FFF9F7] text-xs font-extrabold text-[#8E351B] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Выбрать другой файл
                </button>
              </div>
            )}
          </div>

          {/* Section 7: Mandatory Equal Alternative Card ("Продолжить без озвучки") */}
          <div
            data-testid="voice-fallback-no-audio-card"
            className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="space-y-1 max-w-xl">
              <h5 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                Не получилось создать голос? Ничего страшного!
              </h5>
              <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                Твоя история уже готова. Она будет показана игроку текстом, и ты всё равно можешь продолжить создание игры.
              </p>
            </div>

            <button
              type="button"
              data-testid="continue-without-voice-btn"
              disabled={isProcessing}
              onClick={() => {
                soundFx.playClick();
                introVoice.stop();
                setExtractionError(null);
                setShowReplaceUploader(false);
                onChooseTextOnly();
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#20B5A7] bg-white hover:bg-[#EAF8F6] text-xs sm:text-sm font-extrabold text-[#116E67] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Продолжить без озвучки
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
