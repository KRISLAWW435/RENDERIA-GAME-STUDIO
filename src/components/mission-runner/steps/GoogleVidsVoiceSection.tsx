import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CheckSquare,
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
import { Square as UncheckedSquare } from 'lucide-react';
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
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [guideStepIdx, setGuideStepIdx] = useState(0);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [storyReadChecked, setStoryReadChecked] = useState(false);
  const [copyReadHint, setCopyReadHint] = useState(false);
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
    if (!guideModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideModalOpen]);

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
          {/* Section 3: Clear Pre-Action Plan (left) + Inline Visual Instruction (right) */}
          <div
            data-testid="google-vids-cta-card"
            className="rounded-2xl border-2 border-[#6E52B8]/40 bg-[#F5F2FC] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
          >
            {/* Left column: steps, read check & launch actions */}
            <div className="lg:col-span-5 space-y-4">
              <div className="space-y-2">
                <h5 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                  Создать озвучку в Google Vids — сначала прочитай план действий!
                </h5>
                <ol className="space-y-2 text-xs sm:text-sm font-semibold text-[#263D45]">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-[#6E52B8] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      1
                    </span>
                    <span>Проверь свой текст истории выше и отметь галочку, что прочитал(а) его перед копированием.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-[#6E52B8] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      2
                    </span>
                    <span>Пролистай инструкцию <strong>прямо справа</strong> (или открой её крупно кнопкой ниже) — там пошагово показано, куда нажимать.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-[#6E52B8] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      3
                    </span>
                    <span>Нажми <strong>«Нажми, чтобы открыть Google Vids»</strong>, озвучь историю и скачай видео MP4, затем загрузи его ниже.</span>
                  </li>
                </ol>
              </div>

              {/* Soft Read-Before-Copy Check */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  data-testid="vids-story-read-check"
                  onClick={() => {
                    soundFx.playClick();
                    setCopyReadHint(false);
                    setStoryReadChecked((v) => !v);
                  }}
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl border text-left text-xs sm:text-sm font-bold flex items-center gap-2.5 cursor-pointer transition-colors ${
                    storyReadChecked
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-white border-[#9679DD]/45 text-[#263D45] hover:border-[#6E52B8]'
                  }`}
                >
                  {storyReadChecked ? (
                    <CheckSquare className="w-4 h-4 text-[#168E86] shrink-0" aria-hidden="true" />
                  ) : (
                    <UncheckedSquare className="w-4 h-4 text-[#6E52B8] shrink-0" aria-hidden="true" />
                  )}
                  <span>Я прочитал(а) текст истории и проверил(а), что в нём нет ошибок</span>
                </button>
                {copyReadHint && !storyReadChecked && (
                  <p className="text-xs font-bold text-[#9A6300]">
                    Текст скопирован! Не забудь перечитать его, чтобы озвучка звучала без опечаток.
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row flex-wrap items-stretch gap-2.5">
                <button
                  type="button"
                  data-testid="copy-story-for-vids-top-btn"
                  onClick={() => {
                    if (!storyReadChecked) setCopyReadHint(true);
                    void handleCopyStory();
                  }}
                  className={`min-h-[46px] px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                    storyReadChecked
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white hover:bg-[#168E86]'
                      : 'border-[#9679DD]/60 bg-white hover:bg-[#FAF8FE] text-[#4B3687]'
                  }`}
                >
                  <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{copiedNotice ? 'Текст скопирован!' : 'Скопировать текст'}</span>
                </button>

                <a
                  href={GOOGLE_VIDS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-google-vids-btn"
                  onClick={() => soundFx.playClick()}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#6E52B8] hover:bg-[#5B41A1] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs"
                >
                  <span>Нажми, чтобы открыть Google Vids</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  data-testid="open-google-vids-guide-btn"
                  onClick={() => {
                    soundFx.playClick();
                    setGuideModalOpen(true);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#6E52B8]/60 bg-white hover:bg-[#FAF8FE] text-xs font-extrabold text-[#4B3687] inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 shrink-0 text-[#6E52B8]" aria-hidden="true" />
                  <span>Открыть инструкцию крупно</span>
                </button>
              </div>
            </div>

            {/* Right column: inline visual 5-step instruction right beside the steps */}
            {(() => {
              const inlineStep =
                GOOGLE_VIDS_GUIDE_STEPS[guideStepIdx] ?? GOOGLE_VIDS_GUIDE_STEPS[0];
              const totalInlineSteps = GOOGLE_VIDS_GUIDE_STEPS.length;
              return (
                <div
                  data-testid="google-vids-inline-instruction"
                  className="lg:col-span-7 rounded-2xl border border-[#D8CDF2] bg-white p-4 space-y-3 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EFEAFB]">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#6E52B8] shrink-0" aria-hidden="true" />
                      <span className="font-display font-extrabold text-sm text-[#263D45]">
                        Инструкция: шаг {inlineStep.stepNumber} из {totalInlineSteps}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {GOOGLE_VIDS_GUIDE_STEPS.map((st, idx) => {
                        const isCurrent = idx === guideStepIdx;
                        return (
                          <button
                            key={st.stepNumber}
                            type="button"
                            data-testid={`google-vids-inline-step-btn-${st.stepNumber}`}
                            onClick={() => {
                              soundFx.playClick();
                              setGuideStepIdx(idx);
                            }}
                            aria-label={`Шаг ${st.stepNumber}: ${st.title}`}
                            className={`w-7 h-7 rounded-lg text-xs font-extrabold tabular-nums border cursor-pointer transition-colors ${
                              isCurrent
                                ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#9679DD]'
                            }`}
                          >
                            {st.stepNumber}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-[#6E52B8] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 tabular-nums">
                        {inlineStep.stepNumber}
                      </span>
                      <h6 className="font-display font-extrabold text-sm text-[#263D45]">
                        {inlineStep.title}
                      </h6>
                    </div>

                    <GuideIllustration
                      imagePath={inlineStep.imagePath}
                      alt={inlineStep.imageAlt}
                      caption={inlineStep.imageCaption}
                    />

                    <div className="space-y-1.5">
                      {inlineStep.paragraphs.map((p, idx) => (
                        <p key={idx} className="text-xs text-[#263D45] leading-relaxed">
                          {p}
                        </p>
                      ))}
                      {inlineStep.bullets && (
                        <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-[#4C656C]">
                          {inlineStep.bullets.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFEAFB]">
                    <button
                      type="button"
                      disabled={guideStepIdx === 0}
                      onClick={() => {
                        soundFx.playClick();
                        setGuideStepIdx((i) => Math.max(0, i - 1));
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#6E52B8] disabled:opacity-45 text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Назад</span>
                    </button>

                    {inlineStep.hasCopyStoryAction && (
                      <button
                        type="button"
                        onClick={() => void handleCopyStory()}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-[#EAF8F6] border border-[#20B5A7] text-[11px] font-extrabold text-[#116E67] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedNotice ? 'Скопировано!' : 'Скопировать текст'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={guideStepIdx >= totalInlineSteps - 1}
                      onClick={() => {
                        soundFx.playClick();
                        setGuideStepIdx((i) => Math.min(totalInlineSteps - 1, i + 1));
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-[#6E52B8] hover:bg-[#5B41A1] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span>Следующий шаг</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })()}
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

      {/* 5-Step Google Vids Instruction Modal */}
      {guideModalOpen && (() => {
        const activeStep =
          GOOGLE_VIDS_GUIDE_STEPS[guideStepIdx] ?? GOOGLE_VIDS_GUIDE_STEPS[0];
        const totalSteps = GOOGLE_VIDS_GUIDE_STEPS.length;
        return (
          <div
            data-testid="google-vids-guide-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="google-vids-guide-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#142329]/65 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setGuideModalOpen(false);
            }}
          >
            <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[#DFE9E7] bg-white shadow-2xl p-5 sm:p-6 space-y-4">
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EDF3F2]">
                <div className="space-y-0.5">
                  <div className="text-xs font-extrabold text-[#6E52B8]">
                    Инструкция · Шаг {activeStep.stepNumber} из {totalSteps}
                  </div>
                  <h4
                    id="google-vids-guide-modal-title"
                    className="font-display font-extrabold text-lg text-[#263D45]"
                  >
                    Как создать голос рассказчика в Google Vids
                  </h4>
                </div>
                <button
                  type="button"
                  data-testid="close-google-vids-guide-btn"
                  aria-label="Закрыть инструкцию"
                  onClick={() => {
                    soundFx.playClick();
                    setGuideModalOpen(false);
                  }}
                  className="w-9 h-9 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EDF3F2] text-[#263D45] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Compact Step Pills Navigator (interactive step buttons) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {GOOGLE_VIDS_GUIDE_STEPS.map((st, idx) => {
                  const isCurrent = idx === guideStepIdx;
                  return (
                    <button
                      key={st.stepNumber}
                      type="button"
                      data-testid={`google-vids-modal-step-btn-${st.stepNumber}`}
                      onClick={() => {
                        soundFx.playClick();
                        setGuideStepIdx(idx);
                      }}
                      className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#9679DD]'
                      }`}
                    >
                      {st.stepNumber}. {st.title}
                    </button>
                  );
                })}
              </div>

              {/* Active Step Card */}
              <article
                data-testid={`google-vids-step-${activeStep.stepNumber}`}
                className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-3.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[#6E52B8] text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0 tabular-nums">
                    {activeStep.stepNumber}
                  </span>
                  <h5 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                    ШАГ {activeStep.stepNumber}. {activeStep.title}
                  </h5>
                </div>

                <GuideIllustration
                  imagePath={activeStep.imagePath}
                  alt={activeStep.imageAlt}
                  caption={activeStep.imageCaption}
                />

                <div className="space-y-2">
                  {activeStep.paragraphs.map((p, idx) => (
                    <p key={idx} className="text-xs sm:text-sm text-[#263D45] leading-relaxed">
                      {p}
                    </p>
                  ))}

                  {activeStep.bullets && (
                    <ul className="list-disc pl-5 space-y-1 text-xs text-[#4C656C]">
                      {activeStep.bullets.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {activeStep.hasCopyStoryAction && (
                    <button
                      type="button"
                      data-testid="copy-story-for-vids-btn"
                      onClick={() => void handleCopyStory()}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7] hover:bg-[#DDF4F0] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {copiedNotice
                          ? 'История скопирована! Вставь её в Google Vids'
                          : 'Скопировать текст для озвучки'}
                      </span>
                    </button>
                  )}

                  {activeStep.stepNumber === 1 && (
                    <a
                      href={GOOGLE_VIDS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => soundFx.playClick()}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#6E52B8] hover:bg-[#5B41A1] text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Открыть Google Vids</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </article>

              {/* Modal Footer Navigation */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
                <button
                  type="button"
                  disabled={guideStepIdx === 0}
                  onClick={() => {
                    soundFx.playClick();
                    setGuideStepIdx((i) => Math.max(0, i - 1));
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#6E52B8] disabled:opacity-45 text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Назад</span>
                </button>

                {guideStepIdx < totalSteps - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setGuideStepIdx((i) => Math.min(totalSteps - 1, i + 1));
                    }}
                    className="min-h-[40px] px-5 py-2 rounded-xl bg-[#6E52B8] hover:bg-[#5B41A1] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Далее</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setGuideModalOpen(false);
                    }}
                    className="min-h-[40px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Понятно, загрузить файл</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
