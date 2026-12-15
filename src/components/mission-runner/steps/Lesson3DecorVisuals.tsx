import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Grid,
  HelpCircle,
  Layers,
  Minus,
  Move,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getBuiltinMeleeAudioMap, getBuiltinShootAudioMap } from '../../../audio/audioEngine';
import {
  getDefaultGroundRefForTheme,
  getDefaultPortalRefForTheme,
  getDefaultSurfaceTileRefForTheme,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import {
  createRunnerEngineInstance,
  type RunnerEngineInstance,
  type RunnerEngineSnapshot,
} from '../../../engine/gameRuntime';
import { LOGICAL_STAGE_HEIGHT, LOGICAL_STAGE_WIDTH } from '../../../engine/startScreenLayout';
import { getAllProjectBlobs } from '../../../storage/indexeddb';
import type {
  DecorPlacementMode,
  Project,
  RunnerGameConfig,
  TilemapCell,
} from '../../../types/project';
import { getBuiltinEnemyFrameRefs } from '../../../utils/enemySprites';
import {
  DECOR_PLACEMENT_OPTIONS,
  getDecorPlacementSpec,
  type DecorFormatId,
} from '../../../utils/lesson3Prompts';
import { inferThemeIdFromWorld } from '../../../utils/levelEditorLibrary';
import { DECOR_TRANSFORM_LIMITS } from '../../../utils/platformNormalization';
import { soundFx } from '../../../utils/soundFx';
import type { UnifiedAssetTransformValue } from '../../common/UnifiedAssetTransformEditor';

interface CompareSceneCanvasProps {
  mode: 'decor' | 'obstacle';
  active: boolean;
  replayNonce: number;
  heroImageSrc?: string;
}

function drawStonePillar(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  groundY: number,
  showCollisionBox: boolean,
) {
  const pillarW = 42;
  const pillarH = 74;
  const x = Math.round(centerX - pillarW / 2);
  const y = Math.round(groundY - pillarH);

  // Base plinth
  ctx.fillStyle = '#9AA8B2';
  ctx.strokeStyle = '#334852';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 6, groundY - 12, pillarW + 12, 12, 3);
  ctx.fill();
  ctx.stroke();

  // Main carved stone shaft
  const shaftGrad = ctx.createLinearGradient(x, y + 10, x + pillarW, y + 10);
  shaftGrad.addColorStop(0, '#CBD5DC');
  shaftGrad.addColorStop(0.55, '#E4ECEF');
  shaftGrad.addColorStop(1, '#9BAAB4');
  ctx.fillStyle = shaftGrad;
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 12, pillarW - 8, pillarH - 22, 2);
  ctx.fill();
  ctx.stroke();

  // Top capital
  ctx.fillStyle = '#B7C4CD';
  ctx.beginPath();
  ctx.roundRect(x - 5, y, pillarW + 10, 14, 3);
  ctx.fill();
  ctx.stroke();

  // Carved rune / geometric motif on shaft
  ctx.strokeStyle = '#6A7E8A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(centerX, y + 22);
  ctx.lineTo(centerX + 8, y + 32);
  ctx.lineTo(centerX, y + 42);
  ctx.lineTo(centerX - 8, y + 32);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(centerX, y + 52, 4, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle moss accent (identical in both scenes)
  ctx.fillStyle = '#4CA66B';
  ctx.beginPath();
  ctx.ellipse(x + 5, y + 2, 8, 4, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Highlight collision area ONLY in obstacle mode
  if (showCollisionBox) {
    ctx.save();
    ctx.fillStyle = 'rgba(225, 88, 62, 0.18)';
    ctx.fillRect(x - 8, y - 3, pillarW + 16, pillarH + 3);
    ctx.strokeStyle = '#E1583E';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(x - 8, y - 3, pillarW + 16, pillarH + 3);
    ctx.setLineDash([]);

    // Corner markers
    ctx.fillStyle = '#E1583E';
    const corners: Array<[number, number]> = [
      [x - 10, y - 5],
      [x + pillarW + 4, y - 5],
      [x - 10, groundY - 4],
      [x + pillarW + 4, groundY - 4],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillRect(cx, cy, 6, 6);
    }

    ctx.fillStyle = '#B54325';
    ctx.fillRect(x - 24, y - 24, pillarW + 48, 17);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 10px Onest, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('КОЛЛИЗИЯ ВКЛ', centerX, y - 15.5);
    ctx.restore();
  }
}

function drawMiniHero(
  ctx: CanvasRenderingContext2D,
  heroImg: HTMLImageElement | null,
  x: number,
  groundY: number,
  bobY: number,
  stopped: boolean,
) {
  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(30, 46, 53, 0.16)';
  ctx.beginPath();
  ctx.ellipse(x, groundY + 1, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (heroImg && heroImg.complete && heroImg.naturalWidth > 0) {
    const targetH = 54;
    const ratio = heroImg.naturalWidth / Math.max(1, heroImg.naturalHeight);
    const drawH = targetH;
    const drawW = Math.min(56, Math.max(30, Math.round(targetH * ratio)));
    ctx.drawImage(heroImg, Math.round(x - drawW / 2), Math.round(groundY - drawH - bobY), drawW, drawH);
  } else {
    const hy = Math.round(groundY - 50 - bobY);
    // Clean stylized explorer character
    ctx.fillStyle = '#20B5A7';
    ctx.strokeStyle = '#14383F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 12, hy + 16, 24, 24, 7);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = '#FFE0BD';
    ctx.beginPath();
    ctx.arc(x, hy + 10, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair/Cap
    ctx.fillStyle = '#1E2E35';
    ctx.beginPath();
    ctx.arc(x - 1, hy + 7, 11, Math.PI, Math.PI * 2);
    ctx.fill();

    // Eye looking right
    ctx.fillStyle = '#1E2E35';
    ctx.beginPath();
    ctx.arc(x + 5, hy + 10, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Legs
    ctx.fillStyle = '#263D45';
    ctx.fillRect(x - 8, hy + 40, 6, 10);
    ctx.fillRect(x + 2, hy + 40, 6, 10);
  }

  if (stopped) {
    ctx.fillStyle = '#E1583E';
    ctx.fillRect(x - 24, groundY - 72, 48, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 10px Onest, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('СТОП', x, groundY - 64);
  }
  ctx.restore();
}

function CompareSceneCanvas({
  mode,
  active,
  replayNonce,
  heroImageSrc,
}: CompareSceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!heroImageSrc) {
      heroImgRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      heroImgRef.current = img;
    };
    img.onerror = () => {
      heroImgRef.current = null;
    };
    img.src = heroImageSrc;
  }, [heroImageSrc]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startTs = performance.now();
    const cycleMs = 3400;

    const drawFrame = (now: number) => {
      const elapsed = ((now - startTs) % cycleMs) / cycleMs;
      const w = canvas.width;
      const h = canvas.height;
      const groundY = h - 34;
      const pillarX = Math.round(w * 0.58);
      const startX = 36;
      const endX = w - 36;
      const hitStopX = pillarX - 42;

      ctx.clearRect(0, 0, w, h);

      // Sky background (shared composition across A & B)
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, mode === 'decor' ? '#ECF8F6' : '#FFF4F0');
      sky.addColorStop(1, '#FFFFFF');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, groundY);

      // Subtle grid lines
      ctx.strokeStyle = 'rgba(38, 61, 69, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= w; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, groundY);
        ctx.stroke();
      }
      for (let gy = 0; gy < groundY; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Distant hills
      ctx.fillStyle = 'rgba(183, 209, 205, 0.28)';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.quadraticCurveTo(w * 0.25, groundY - 38, w * 0.52, groundY - 12);
      ctx.quadraticCurveTo(w * 0.78, groundY - 46, w, groundY - 16);
      ctx.lineTo(w, groundY);
      ctx.closePath();
      ctx.fill();

      // Ground
      ctx.fillStyle = '#4E7E4C';
      ctx.fillRect(0, groundY, w, h - groundY);
      ctx.fillStyle = '#73BD66';
      ctx.fillRect(0, groundY, w, 6);

      // Compute hero X & state
      let heroX = startX;
      let bobY = 0;
      let stopped = false;

      if (mode === 'decor') {
        const moveT = Math.min(1, elapsed / 0.84);
        heroX = startX + (endX - startX) * moveT;
        bobY = moveT < 1 ? Math.abs(Math.sin(moveT * Math.PI * 10)) * 3.5 : 0;

        // Motion arrow showing unobstructed passage
        ctx.save();
        ctx.strokeStyle = 'rgba(22, 142, 134, 0.35)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(startX, groundY - 22);
        ctx.lineTo(endX, groundY - 22);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Draw stone pillar behind hero (decor never blocks or hides hero)
        drawStonePillar(ctx, pillarX, groundY, false);
        drawMiniHero(ctx, heroImgRef.current, heroX, groundY, bobY, false);
      } else {
        const contactProgress = (hitStopX - startX) / (endX - startX);
        const contactTime = contactProgress * 0.84;
        if (elapsed < contactTime) {
          const walkRatio = elapsed / contactTime;
          heroX = startX + (hitStopX - startX) * walkRatio;
          bobY = Math.abs(Math.sin(walkRatio * Math.PI * 4)) * 3.5;
          stopped = false;
        } else {
          const bumpElapsed = elapsed - contactTime;
          const recoil = bumpElapsed < 0.08 ? Math.sin((bumpElapsed / 0.08) * Math.PI) * -4 : 0;
          heroX = hitStopX + recoil;
          bobY = 0;
          stopped = true;
        }

        drawStonePillar(ctx, pillarX, groundY, true);
        drawMiniHero(ctx, heroImgRef.current, heroX, groundY, bobY, stopped);
      }

      // Top-left status badge inside canvas
      ctx.save();
      ctx.fillStyle = mode === 'decor' ? 'rgba(19, 89, 84, 0.9)' : 'rgba(181, 67, 37, 0.92)';
      ctx.fillRect(8, 8, mode === 'decor' ? 170 : 166, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 10px Onest, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        mode === 'decor'
          ? 'Коллизия: выкл · Идёт мимо'
          : stopped
            ? 'Коллизия: вкл · Остановлен'
            : 'Коллизия: вкл · Твёрдый блок',
        14,
        18,
      );
      ctx.restore();

      if (active) {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [mode, active, replayNonce]);

  return (
    <canvas
      ref={canvasRef}
      width={360}
      height={186}
      className="w-full h-auto block aspect-[360/186] rounded-xl border border-[#DFE9E7] bg-white"
    />
  );
}

interface DecorPurposeCompareCardsProps {
  heroReferenceUrl?: string;
}

export function DecorPurposeCompareCards({ heroReferenceUrl }: DecorPurposeCompareCardsProps) {
  const [activeCompareMode, setActiveCompareMode] = useState<'decor' | 'obstacle'>('decor');
  const [replayNonce, setReplayNonce] = useState(0);
  const [quizAnswer, setQuizAnswer] = useState<'pass' | 'block' | null>(null);

  const handleSwitchMode = (mode: 'decor' | 'obstacle') => {
    soundFx.playClick();
    setActiveCompareMode(mode);
    setReplayNonce((n) => n + 1);
  };

  return (
    <section
      data-testid="lesson3-decor-purpose-intro"
      className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
    >
      {/* Single high-contrast explanation block (no duplicated meaning in header or Why Needed) */}
      <div className="space-y-2">
        <div className="text-sm font-extrabold uppercase tracking-wider text-[#137972]">
          Часть 1 · Основы
        </div>
        <h3 className="font-display font-extrabold text-2xl text-[#1E2E35] leading-tight">
          Что такое декор?
        </h3>
        <p className="text-[15px] sm:text-base text-[#2D434C] leading-relaxed font-medium">
          Декор — это украшение игрового мира. Кусты, деревья, цветы, кристаллы и фонари делают
          уровень интереснее. У декора нет столкновений, поэтому герой может свободно проходить мимо.
        </p>
      </div>

      {/* Interactive comparison mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="text-sm font-bold text-[#1E2E35]">
          Сравни один и тот же каменный столб в двух режимах:
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="decor-compare-mode-decor"
            onClick={() => handleSwitchMode('decor')}
            className={`min-h-[40px] px-4 py-2 rounded-xl border-2 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20B5A7] ${
              activeCompareMode === 'decor'
                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#1E2E35] hover:border-[#20B5A7]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Посмотреть как декор</span>
          </button>
          <button
            type="button"
            data-testid="decor-compare-mode-obstacle"
            onClick={() => handleSwitchMode('obstacle')}
            className={`min-h-[40px] px-4 py-2 rounded-xl border-2 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E1583E] ${
              activeCompareMode === 'obstacle'
                ? 'bg-[#E1583E] border-[#E1583E] text-white'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#1E2E35] hover:border-[#E1583E]'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Посмотреть как препятствие</span>
          </button>
        </div>
      </div>

      {/* Two separate interactive scenes with the exact same stone pillar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          data-testid="decor-compare-scene-decor"
          onClick={() => handleSwitchMode('decor')}
          className={`rounded-2xl border-2 p-4 space-y-3 cursor-pointer transition-all duration-150 ${
            activeCompareMode === 'decor'
              ? 'border-[#20B5A7] bg-[#F0FBF9] shadow-sm'
              : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-extrabold text-base text-[#135954]">
              Сцена А. Декор
            </span>
            <span className="text-xs font-extrabold text-[#137972]">Коллизия выключена</span>
          </div>

          <CompareSceneCanvas
            mode="decor"
            active={activeCompareMode === 'decor'}
            replayNonce={activeCompareMode === 'decor' ? replayNonce : 0}
            heroImageSrc={heroReferenceUrl}
          />

          <p className="text-sm text-[#2D434C] font-medium leading-snug">
            Декор украшает мир. У него нет столкновений, поэтому герой свободно проходит мимо.
          </p>
        </div>

        <div
          data-testid="decor-compare-scene-obstacle"
          onClick={() => handleSwitchMode('obstacle')}
          className={`rounded-2xl border-2 p-4 space-y-3 cursor-pointer transition-all duration-150 ${
            activeCompareMode === 'obstacle'
              ? 'border-[#E1583E] bg-[#FFF6F3] shadow-sm'
              : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#E1583E]/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-extrabold text-base text-[#9E351B]">
              Сцена Б. Препятствие
            </span>
            <span className="text-xs font-extrabold text-[#B54325]">Коллизия включена</span>
          </div>

          <CompareSceneCanvas
            mode="obstacle"
            active={activeCompareMode === 'obstacle'}
            replayNonce={activeCompareMode === 'obstacle' ? replayNonce : 0}
            heroImageSrc={heroReferenceUrl}
          />

          <p className="text-sm text-[#2D434C] font-medium leading-snug">
            Препятствие блокирует путь. Когда герой касается твёрдого объекта, игра обнаруживает
            столкновение.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F4F8F7] px-4 py-3 text-sm sm:text-[15px] font-bold text-[#1E2E35]">
        Внешне предмет может выглядеть одинаково. Но его назначение и настройки определяют, как он
        работает в игре.
      </div>

      {/* Pedagogical micro-check */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-2.5">
        <div className="inline-flex items-center gap-2 font-display font-extrabold text-[15px] text-[#1E2E35]">
          <HelpCircle className="w-4 h-4 text-[#137972] shrink-0" />
          <span>
            Проверь себя: если поставить красивый фонарь или дерево на слой декора, сможет ли герой
            пробежать мимо без остановки?
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundFx.playSuccess();
              setQuizAnswer('pass');
            }}
            className={`min-h-[40px] px-4 py-2 rounded-xl border text-sm font-bold cursor-pointer transition-colors duration-150 ${
              quizAnswer === 'pass'
                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                : 'bg-white border-[#DFE9E7] text-[#1E2E35] hover:border-[#20B5A7]'
            }`}
          >
            Да, декор не мешает движению
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setQuizAnswer('block');
            }}
            className={`min-h-[40px] px-4 py-2 rounded-xl border text-sm font-bold cursor-pointer transition-colors duration-150 ${
              quizAnswer === 'block'
                ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                : 'bg-white border-[#DFE9E7] text-[#1E2E35] hover:border-[#F28C69]'
            }`}
          >
            Нет, герой упрётся в него как в стену
          </button>
        </div>
        {quizAnswer && (
          <div
            className={`p-3 rounded-xl border text-sm leading-relaxed ${
              quizAnswer === 'pass'
                ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#135954]'
                : 'bg-[#FFFDF4] border-[#F3C54A] text-[#5C4408]'
            }`}
          >
            {quizAnswer === 'pass' ? (
              <span>
                <strong>Точно!</strong> Декор живёт на отдельном слое без столкновений — он делает
                мир красивым и оставляет дорогу свободной.
              </span>
            ) : (
              <span>
                <strong>Не совсем!</strong> В стену упираются только твёрдые блоки и препятствия.
                Декор пропускает героя свободно!
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export function DecorFormatVisualFrame({
  formatId,
  selected,
}: {
  formatId: DecorFormatId;
  selected: boolean;
}) {
  const stroke = selected ? '#137972' : '#64748B';
  const fill = selected ? '#D5F2EE' : '#E2E8F0';
  const accent = selected ? '#20B5A7' : '#94A3B8';

  if (formatId === 'vertical') {
    return (
      <div className="w-16 h-16 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0 p-1.5">
        <svg viewBox="0 0 42 56" className="h-12 w-auto" aria-hidden="true">
          <rect
            x="2"
            y="2"
            width="38"
            height="52"
            rx="4"
            fill={selected ? '#F0FBF9' : '#F8FAFC'}
            stroke={accent}
            strokeWidth="2"
          />
          {/* Tall tree / column silhouette */}
          <rect x="18" y="31" width="6" height="17" rx="1.5" fill={stroke} />
          <circle cx="21" cy="21" r="11" fill={fill} stroke={stroke} strokeWidth="2" />
          <circle cx="15" cy="24" r="6" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="27" cy="24" r="6" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <line x1="10" y1="48" x2="32" y2="48" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (formatId === 'horizontal') {
    return (
      <div className="w-16 h-16 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0 p-1.5">
        <svg viewBox="0 0 64 36" className="w-13 h-auto" aria-hidden="true">
          <rect
            x="2"
            y="2"
            width="60"
            height="32"
            rx="4"
            fill={selected ? '#F0FBF9' : '#F8FAFC'}
            stroke={accent}
            strokeWidth="2"
          />
          {/* Wide ruins / stone hedge silhouette */}
          <path
            d="M9 28 L12 16 L22 14 L26 20 L34 11 L43 13 L47 19 L55 21 L56 28 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="8" y1="28" x2="56" y2="28" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  return (
    <div className="w-16 h-16 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0 p-1.5">
      <svg viewBox="0 0 48 48" className="w-11 h-11" aria-hidden="true">
        <rect
          x="2"
          y="2"
          width="44"
          height="44"
          rx="4"
          fill={selected ? '#F0FBF9' : '#F8FAFC'}
          stroke={accent}
          strokeWidth="2"
        />
        {/* Compact flower / lantern / mushroom silhouette */}
        <path
          d="M24 11 C29 11 33 15 33 20 C33 24 30 27 27 28 L27 35 L21 35 L21 28 C18 27 15 24 15 20 C15 15 19 11 24 11 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="20" r="3.5" fill={accent} />
        <line x1="15" y1="36" x2="33" y2="36" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function PlacementMiniDiagram({ mode, selected }: { mode: DecorPlacementMode; selected: boolean }) {
  const accent = selected ? '#137972' : '#20B5A7';
  const decorFill = selected ? '#20B5A7' : '#38BDF8';

  return (
    <svg
      viewBox="0 0 120 68"
      className="w-full h-20 rounded-xl border border-[#DFE9E7] bg-gradient-to-b from-[#F0F9F8] to-white"
      aria-hidden="true"
    >
      {/* Sky subtle grid */}
      <line x1="0" y1="34" x2="120" y2="34" stroke="#E2ECEA" strokeWidth="1" />
      <line x1="60" y1="0" x2="60" y2="54" stroke="#E2ECEA" strokeWidth="1" />

      {/* Ground strip */}
      <rect x="0" y="52" width="120" height="16" fill="#4E7E4C" />
      <rect x="0" y="52" width="120" height="4" fill="#73BD66" />

      {mode === 'ground' && (
        <>
          {/* Hero walking on ground */}
          <rect x="20" y="30" width="14" height="22" rx="4" fill="#94A3B8" opacity="0.65" />
          <circle cx="27" cy="25" r="5" fill="#94A3B8" opacity="0.65" />
          {/* Decor planted flush on ground */}
          <ellipse cx="76" cy="43" rx="15" ry="11" fill={decorFill} stroke="#14383F" strokeWidth="1.5" />
          <line x1="56" y1="52" x2="96" y2="52" stroke={accent} strokeWidth="2.5" />
        </>
      )}

      {mode === 'platform' && (
        <>
          {/* Raised platform */}
          <rect x="46" y="34" width="52" height="10" rx="3" fill="#8B6342" stroke="#5E4028" strokeWidth="1.5" />
          <rect x="46" y="34" width="52" height="3.5" rx="1.5" fill="#73BD66" />
          {/* Decor sitting flush on platform top */}
          <path d="M64 34 L68 20 L76 20 L80 34 Z" fill={decorFill} stroke="#14383F" strokeWidth="1.5" />
          <circle cx="72" cy="18" r="6" fill="#F3C54A" stroke="#14383F" strokeWidth="1.4" />
          <line x1="56" y1="34" x2="88" y2="34" stroke={accent} strokeWidth="2.5" />
        </>
      )}

      {mode === 'floating' && (
        <>
          {/* Floating crystal / glowing orb in mid-air */}
          <polygon
            points="66,12 76,24 66,36 56,24"
            fill={decorFill}
            stroke="#14383F"
            strokeWidth="1.5"
          />
          <circle cx="66" cy="24" r="14" fill="none" stroke={accent} strokeWidth="1.2" strokeDasharray="3 3" />
          <path d="M84 19 L84 29 M81 22 L84 19 L87 22 M81 26 L84 29 L87 26" stroke={accent} strokeWidth="1.5" fill="none" />
          {/* Hero below */}
          <rect x="22" y="32" width="13" height="20" rx="4" fill="#94A3B8" opacity="0.65" />
          <circle cx="28.5" cy="27" r="4.5" fill="#94A3B8" opacity="0.65" />
        </>
      )}

      {mode === 'background' && (
        <>
          {/* Distant background tree/column rendered BEHIND hero */}
          <g opacity="0.58">
            <rect x="52" y="25" width="9" height="27" rx="1.5" fill="#64748B" />
            <circle cx="56.5" cy="18" r="14" fill={decorFill} stroke="#334852" strokeWidth="1.3" />
          </g>
          {/* Bright foreground hero overlapping in front of background decor */}
          <rect x="44" y="30" width="16" height="22" rx="4" fill="#20B5A7" stroke="#14383F" strokeWidth="1.7" />
          <circle cx="52" cy="24" r="5.5" fill="#FFE0BD" stroke="#14383F" strokeWidth="1.7" />
        </>
      )}
    </svg>
  );
}

interface DecorPlacementSelectorProps {
  value: DecorPlacementMode;
  recommendedPlacement: DecorPlacementMode;
  onChange: (next: DecorPlacementMode) => void;
}

export function DecorPlacementSelector({
  value,
  recommendedPlacement,
  onChange,
}: DecorPlacementSelectorProps) {
  return (
    <div className="space-y-2.5" data-testid="decor-placement-selector">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-bold text-[#1E2E35]">
          Где разместится этот декор на уровне?
        </div>
        <span className="text-xs font-bold text-[#137972]">
          Без столкновений в любом варианте
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {DECOR_PLACEMENT_OPTIONS.map((opt) => {
          const selected = value === opt.id;
          const isRecommended = recommendedPlacement === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              data-testid={`decor-placement-card-${opt.id}`}
              onClick={() => {
                soundFx.playClick();
                onChange(opt.id);
              }}
              className={`p-3 rounded-2xl border-2 text-left flex flex-col gap-2.5 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20B5A7] ${
                selected
                  ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
              }`}
            >
              <PlacementMiniDiagram mode={opt.id} selected={selected} />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-display font-extrabold text-[15px] text-[#1E2E35]">
                    {opt.title}
                  </span>
                  {isRecommended && (
                    <span className="text-[11px] font-extrabold text-[#137972]">
                      Для категории
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#384E57] leading-snug">{opt.description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface DecorTestMiniStageProps {
  project: Project;
  decorRef?: string;
  decorTitle: string;
  decorPlacement: DecorPlacementMode;
  transformValue?: UnifiedAssetTransformValue;
  recommendedScale?: number;
  onChangeDecorPlacement?: (placement: DecorPlacementMode) => void;
  onChangeTransform?: (next: UnifiedAssetTransformValue) => void;
  onResetTransform?: () => void;
  onTestedOnGrid?: () => void;
}

const PLACEMENT_OPTIONS: Array<{ id: DecorPlacementMode; label: string }> = [
  { id: 'ground', label: 'На земле' },
  { id: 'platform', label: 'На платформе' },
  { id: 'floating', label: 'В воздухе' },
  { id: 'background', label: 'На заднем плане' },
];

function getDefaultGridCellForPlacement(placement: DecorPlacementMode): {
  col: number;
  row: number;
} {
  if (placement === 'platform') return { col: 12, row: 6 };
  if (placement === 'floating') return { col: 7, row: 7 };
  return { col: 7, row: 9 };
}

export function DecorTestMiniStage({
  project,
  decorRef,
  decorTitle,
  decorPlacement,
  transformValue,
  recommendedScale,
  onChangeDecorPlacement,
  onChangeTransform,
  onResetTransform,
  onTestedOnGrid,
}: DecorTestMiniStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RunnerEngineInstance | null>(null);
  const testedReportedRef = useRef(false);
  const hasMountedConfigEffectRef = useRef(false);

  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [presetUrls, setPresetUrls] = useState<Record<string, string>>({});
  const blobCacheRef = useRef<{ projectId: string; map: Record<string, string> }>({
    projectId: '',
    map: {},
  });

  const [snap, setSnap] = useState<RunnerEngineSnapshot | null>(null);
  const [showGridGuide, setShowGridGuide] = useState(true);
  const [passedDecor, setPassedDecor] = useState(false);
  const [decorCellPos, setDecorCellPos] = useState<{ col: number; row: number }>(() =>
    getDefaultGridCellForPlacement(decorPlacement),
  );

  // Sync default cell row/col cleanly when switching placement mode
  useEffect(() => {
    setDecorCellPos(getDefaultGridCellForPlacement(decorPlacement));
  }, [decorPlacement]);

  const latestDecorPropsRef = useRef({
    decorRef,
    onTestedOnGrid,
  });
  latestDecorPropsRef.current = {
    decorRef,
    onTestedOnGrid,
  };

  const activeThemeId =
    project.runnerGame.levels[0]?.themeId ||
    inferThemeIdFromWorld(project.gameBrief.world || '');

  const assetIdsSignature = useMemo(
    () => project.assets.map((a) => `${a.assetId}:${a.size}:${a.createdAt}`).join('|'),
    [project.assets],
  );

  const curScale = transformValue?.visualScale ?? 1;
  const curOffsetX = transformValue?.visualOffsetX ?? 0;
  const curOffsetY = transformValue?.visualOffsetY ?? 0;
  const placementLabel = getDecorPlacementSpec(decorPlacement).title;

  // Load project blobs so hero & uploaded decor PNG render inside the real canvas grid
  useEffect(() => {
    let active = true;
    getAllProjectBlobs(project.projectId)
      .then((records) => {
        if (!active) return;
        const prevMap = blobCacheRef.current.map;
        const nextMap: Record<string, string> = {};
        const keepKeys = new Set<string>();
        for (const r of records) {
          const key = `blob:${r.assetId}`;
          keepKeys.add(key);
          nextMap[key] = prevMap[key] || URL.createObjectURL(r.blob);
        }
        for (const [k, u] of Object.entries(prevMap)) {
          if (!keepKeys.has(k)) URL.revokeObjectURL(u);
        }
        blobCacheRef.current = { projectId: project.projectId, map: nextMap };
        setBlobUrls(nextMap);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [project.projectId, assetIdsSignature]);

  useEffect(() => {
    return () => {
      Object.values(blobCacheRef.current.map).forEach((u) => URL.revokeObjectURL(u));
      blobCacheRef.current = { projectId: '', map: {} };
    };
  }, []);

  const miniConfig = useMemo<RunnerGameConfig>(() => {
    const baseCfg = project.runnerGame;
    const baseLvl = baseCfg.levels[0];
    const theme = baseLvl?.themeId || activeThemeId;
    const surfaceSet = getDefaultSurfaceTileRefForTheme(theme);
    const groundTileRef =
      baseLvl?.tilemap?.cells.find((c) => c.kind === 'solid')?.ref ||
      surfaceSet.topRef ||
      'preset:tile:grass';
    const bgRef = baseLvl?.backgroundRef || `preset:bg:${theme}-1`;
    const portalRef = baseLvl?.portalRef || getDefaultPortalRefForTheme(theme);
    const groundRef = baseLvl?.groundRef || getDefaultGroundRefForTheme(theme);

    const cols = 21;
    const rows = 12;
    const cells: TilemapCell[] = [];
    for (let c = 0; c < cols; c++) {
      cells.push({
        col: c,
        row: 10,
        ref: groundTileRef,
        category: 'surface',
        kind: 'solid',
      });
      cells.push({
        col: c,
        row: 11,
        ref: surfaceSet.fillRef || groundTileRef,
        category: 'surface',
        kind: 'solid',
      });
    }
    // Upper platform at row 7 (2-tile headroom above ground) so hero walks underneath or jumps onto it
    for (let c = 11; c <= 14; c++) {
      cells.push({
        col: c,
        row: 7,
        ref: groundTileRef,
        category: 'platform',
        kind: 'solid',
      });
    }

    const decorCells: TilemapCell[] = [];
    if (decorRef) {
      decorCells.push({
        col: decorCellPos.col,
        row: decorCellPos.row,
        ref: decorRef,
        category: 'decor',
        kind: 'decor',
        decorPlacement,
      });
    }

    const curSettings = decorRef ? baseCfg.objectSettings?.[decorRef] : undefined;

    const stagePrimaryGoal = {
      type: 'portal' as const,
      label: 'Пройти мимо декора до портала',
      reachPortal: true,
      collectKey: false,
    };

    return {
      ...baseCfg,
      gameplayMode: 'platformer',
      audio: {
        ...baseCfg.audio,
        menuMusicId: 'none',
        gameplayMusicId: 'none',
        atmosphereId: 'none',
      },
      gameRules: {
        goalTemplateId: 'portal',
        goalTargetCount: 0,
        timerMode: 'off',
        timerSeconds: 0,
        timeUpOutcome: 'retry',
        bonusRuleId: 'none',
        levelClearBonusPoints: 0,
        primaryGoal: stagePrimaryGoal,
        bonusGoals: [],
      },
      objectSettings: {
        ...(baseCfg.objectSettings || {}),
        ...(decorRef
          ? {
              [decorRef]: {
                ...curSettings,
                title: decorTitle || curSettings?.title || 'Декор',
                decorPlacement,
                visualScale: curScale,
                visualOffsetX: curOffsetX,
                visualOffsetY: curOffsetY,
                surfaceOffsetPx: transformValue?.surfaceOffsetPx ?? curSettings?.surfaceOffsetPx ?? 0,
              },
            }
          : {}),
      },
      levels: [
        {
          id: 'decor-mini-test',
          name: 'Проверка декора на сетке',
          themeId: theme,
          gameplayMode: 'platformer',
          backgroundRef: bgRef,
          groundRef,
          portalRef,
          groundColor: baseLvl?.groundColor || '#3E6B48',
          groundAccentColor: baseLvl?.groundAccentColor || '#66B05E',
          obstacleRefs: [],
          collectibleRefs: [],
          enemyRefs: [],
          speedPreset: 'normal',
          jumpPreset: baseLvl?.jumpPreset || 'standard',
          durationSeconds: 30,
          density: 'low',
          pattern: 'classic',
          targetScore: 0,
          collectiblePoints: 5,
          primaryGoal: stagePrimaryGoal,
          tilemap: {
            cols,
            rows,
            tileSize: 45,
            cells,
            decorCells,
            spawn: { col: 2, row: 9 },
            portal: { col: 18, row: 9 },
          },
        },
      ],
    };
  }, [
    project.runnerGame,
    activeThemeId,
    decorRef,
    decorTitle,
    decorPlacement,
    decorCellPos,
    curScale,
    curOffsetX,
    curOffsetY,
  ]);

  useEffect(() => {
    let active = true;
    const lvl = miniConfig.levels[0];
    const ch = miniConfig.character;
    const rawRefs = [
      ch.gameplay?.projectileSpriteRef,
      ...Object.values(ch.poses),
      ...(ch.idleFrames || []),
      ...(ch.runFrames || []),
      ...(ch.jumpFrames || []),
      ...(ch.fallFrames || []),
      ...(ch.attackFrames || []),
      ...(ch.hitFrames || ch.hurtFrames || []),
      ...(ch.deathFrames || []),
      lvl.backgroundRef,
      lvl.groundRef,
      lvl.portalRef,
      ...(lvl.tilemap?.cells.map((c) => c.ref) || []),
    ];
    const expanded = rawRefs.flatMap((r) => {
      if (!r || !r.startsWith('preset:enemy:')) return [];
      const f = getBuiltinEnemyFrameRefs(r);
      return f ? [...f.idle, ...f.run, ...f.attack, ...f.hit, ...f.death] : [];
    });
    const presetRefs = Array.from(
      new Set([...rawRefs, ...expanded].filter((r): r is string => Boolean(r && r.startsWith('preset:')))),
    );
    if (!presetRefs.length) return;
    Promise.all(
      presetRefs.map(async (r) => [r, await resolvePresetAssetDataUrlAsync(r)] as const),
    )
      .then((pairs) => {
        if (!active) return;
        setPresetUrls((prev) => {
          const next = { ...prev };
          for (const [k, v] of pairs) {
            if (v) next[k] = v;
          }
          return next;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [miniConfig]);

  const assetUrlMap = useMemo(() => {
    const map: Record<string, string> = { ...blobUrls };
    const lvl = miniConfig.levels[0];
    const ch = miniConfig.character;
    const refs = [
      ...Object.values(ch.poses),
      ...(ch.idleFrames || []),
      ...(ch.runFrames || []),
      ...(ch.jumpFrames || []),
      ...(ch.fallFrames || []),
      lvl.backgroundRef,
      lvl.groundRef,
      lvl.portalRef,
      ...(lvl.tilemap?.cells.map((c) => c.ref) || []),
    ];
    for (const ref of refs) {
      if (ref && ref.startsWith('preset:')) {
        map[ref] = presetUrls[ref] || resolvePresetAssetDataUrl(ref);
      }
    }
    return map;
  }, [blobUrls, presetUrls, miniConfig]);

  const audioMap = useMemo(
    () => ({
      ...getBuiltinShootAudioMap(),
      ...getBuiltinMeleeAudioMap(),
      ...blobUrls,
    }),
    [blobUrls],
  );

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = createRunnerEngineInstance({
      canvas: canvasRef.current,
      config: miniConfig,
      assetUrls: assetUrlMap,
      customAudioData: audioMap,
      initialState: 'playing',
      initialLevelIndex: 0,
      useExternalThemedHud: true,
      requireFocusForKeyboard: true,
      onStateChange: (nextSnap) => {
        setSnap(nextSnap);
        const { decorRef: curDecorRef, onTestedOnGrid: reportTested } =
          latestDecorPropsRef.current;
        if (
          curDecorRef &&
          (nextSnap.progress >= 0.34 ||
            nextSnap.mode === 'victory' ||
            nextSnap.mode === 'levelComplete')
        ) {
          setPassedDecor(true);
          if (!testedReportedRef.current) {
            testedReportedRef.current = true;
            reportTested?.();
          }
        }
      },
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.projectId]);

  useEffect(() => {
    engineRef.current?.updateConfig(miniConfig, assetUrlMap, audioMap);
  }, [miniConfig, assetUrlMap, audioMap]);

  useEffect(() => {
    if (!hasMountedConfigEffectRef.current) {
      hasMountedConfigEffectRef.current = true;
      return;
    }
    setPassedDecor(false);
    testedReportedRef.current = false;
    if (engineRef.current) {
      engineRef.current.updateConfig(miniConfig, assetUrlMap, audioMap);
      engineRef.current.startGame(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decorRef, decorPlacement]);

  const handleStartOrRestart = () => {
    soundFx.playClick();
    setPassedDecor(false);
    engineRef.current?.startGame(0);
    canvasRef.current?.focus({ preventScroll: true });
  };

  const ensurePlayingThenControl = (dir: 'left' | 'right', active: boolean) => {
    if (active) {
      canvasRef.current?.focus({ preventScroll: true });
      if (snap?.mode === 'paused') {
        engineRef.current?.togglePause();
      } else if (snap?.mode !== 'playing') {
        setPassedDecor(false);
        engineRef.current?.startGame(0);
      }
    }
    engineRef.current?.setControl?.(dir, active);
  };

  const ensurePlayingThenJump = () => {
    canvasRef.current?.focus({ preventScroll: true });
    if (snap?.mode === 'paused') {
      engineRef.current?.togglePause();
    } else if (snap?.mode !== 'playing') {
      setPassedDecor(false);
      engineRef.current?.startGame(0);
    }
    engineRef.current?.jump();
  };

  const moveDecorCell = (dCol: number, dRow: number) => {
    soundFx.playClick();
    setDecorCellPos((prev) => ({
      col: Math.max(4, Math.min(16, prev.col + dCol)),
      row: Math.max(3, Math.min(9, prev.row + dRow)),
    }));
  };

  const updateTransform = (patch: Partial<UnifiedAssetTransformValue>) => {
    if (!onChangeTransform) return;
    onChangeTransform({
      visualScale: patch.visualScale ?? curScale,
      visualOffsetX: patch.visualOffsetX ?? curOffsetX,
      visualOffsetY: patch.visualOffsetY ?? curOffsetY,
      surfaceOffsetPx: patch.surfaceOffsetPx ?? transformValue?.surfaceOffsetPx ?? 0,
      decorPlacement,
    });
  };

  const handleResetAll = () => {
    soundFx.playClick();
    setDecorCellPos(getDefaultGridCellForPlacement(decorPlacement));
    onResetTransform?.();
  };

  const isPlaying = !snap || snap.mode === 'playing';
  const isFinished = snap?.mode === 'victory' || snap?.mode === 'levelComplete';

  return (
    <section
      data-testid="lesson3-decor-mini-stage"
      className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-sm font-extrabold text-[#137972]">
            Часть 4 · Проверка на сетке уровня
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#1E2E35]">
            Проверь, как твой декор работает на уровне!
          </h3>
          <p className="text-[15px] text-[#384E57] leading-snug">
            Проведи героя мимо декора, настрой размер и положение на сетке и убедись, что путь
            свободен.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="decor-grid-toggle-btn"
            onClick={() => {
              soundFx.playClick();
              setShowGridGuide((v) => !v);
            }}
            className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-150 ${
              showGridGuide
                ? 'bg-[#EAF8F6] border-[#20B5A7]/60 text-[#135954]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#384E57]'
            }`}
          >
            <Grid className="w-4 h-4" />
            <span>{showGridGuide ? 'Сетка: вкл' : 'Сетка: выкл'}</span>
          </button>

          <button
            type="button"
            data-testid="decor-replay-stage-btn"
            onClick={handleStartOrRestart}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-sm font-extrabold text-[#1E2E35] inline-flex items-center gap-2 cursor-pointer transition-colors duration-150"
          >
            <RotateCcw className="w-4 h-4 text-[#137972]" />
            <span>{isPlaying || isFinished ? 'Пройти ещё раз' : 'Запустить проверку'}</span>
          </button>
        </div>
      </div>

      {!decorRef && (
        <div className="p-3.5 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/80 text-sm text-[#5C4408] flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[#D98B14] shrink-0 mt-0.5" />
          <span>
            <strong>Сцена на сетке уже готова.</strong> Как только загрузишь свой прозрачный PNG
            декора в части 3, он сразу появится на уровне вместе с управлением размером и позицией.
          </span>
        </div>
      )}

      <div className="space-y-3">
        {/* Layer info + placement preview switcher */}
        <div
          data-testid="decor-stage-status-bar"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7]"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold text-[#1E2E35]">
            <span className="inline-flex items-center gap-1.5 text-[#137972]">
              <Layers className="w-4 h-4" />
              <span>Слой: Декор</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#135954]">
              <ShieldCheck className="w-4 h-4 text-[#20B5A7]" />
              <span>Коллизия: Нет</span>
            </span>
            <span className="text-[#1E2E35]">
              Размещение: <strong className="text-[#137972]">{placementLabel}</strong>
            </span>
          </div>

          {onChangeDecorPlacement && (
            <div className="flex flex-wrap items-center gap-1.5">
              {PLACEMENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`decor-stage-placement-${opt.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    onChangeDecorPlacement(opt.id);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors duration-150 ${
                    decorPlacement === opt.id
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-white border-[#DFE9E7] text-[#1E2E35] hover:border-[#20B5A7]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Canvas stage with optional subtle tile-grid overlay */}
        <div className="relative rounded-2xl overflow-hidden border border-[#DFE9E7] bg-[#0F172A]">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            width={LOGICAL_STAGE_WIDTH}
            height={LOGICAL_STAGE_HEIGHT}
            className="w-full h-auto block aspect-video outline-none cursor-pointer"
            onClick={() => {
              if (!isPlaying) handleStartOrRestart();
            }}
          />

          {showGridGuide && (
            <div
              aria-hidden="true"
              data-testid="decor-stage-grid-overlay"
              className="pointer-events-none absolute inset-0 opacity-25"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)',
                backgroundSize: '4.6875% 8.3333%',
              }}
            />
          )}

          {!isPlaying && (
            <div className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center gap-3">
              <div className="px-4 py-2.5 rounded-2xl bg-white/95 border border-[#DFE9E7] shadow-sm max-w-md space-y-1">
                <div className="font-display font-extrabold text-base text-[#1E2E35]">
                  {isFinished
                    ? 'Проверка пройдена! Декор не мешает герою.'
                    : `Проверка декора «${decorTitle}»`}
                </div>
                <p className="text-sm text-[#384E57]">
                  {isFinished
                    ? 'Можешь протестировать ещё раз или поменять положение на сетке.'
                    : 'Нажми «Запустить» и пробеги героем прямо мимо своего декора.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartOrRestart}
                className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-extrabold text-base inline-flex items-center gap-2 shadow-md cursor-pointer"
              >
                {isFinished ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                <span>{isFinished ? 'Пройти ещё раз' : 'Запустить проверку'}</span>
              </button>
            </div>
          )}
        </div>

        {/* On-screen + keyboard hero movement controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => ensurePlayingThenControl('left', true)}
              onPointerUp={() => ensurePlayingThenControl('left', false)}
              onPointerLeave={() => ensurePlayingThenControl('left', false)}
              onPointerCancel={() => ensurePlayingThenControl('left', false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] active:bg-[#EAF8F6] text-sm font-extrabold text-[#1E2E35] inline-flex items-center gap-1.5 select-none cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Влево</span>
            </button>
            <button
              type="button"
              onPointerDown={() => ensurePlayingThenControl('right', true)}
              onPointerUp={() => ensurePlayingThenControl('right', false)}
              onPointerLeave={() => ensurePlayingThenControl('right', false)}
              onPointerCancel={() => ensurePlayingThenControl('right', false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] active:bg-[#EAF8F6] text-sm font-extrabold text-[#1E2E35] inline-flex items-center gap-1.5 select-none cursor-pointer"
            >
              <span>Вправо</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={ensurePlayingThenJump}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] active:scale-[0.98] text-white text-sm font-extrabold inline-flex items-center gap-1.5 select-none cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" />
              <span>Прыжок</span>
            </button>
          </div>

          <div className="text-sm text-[#384E57] font-medium">
            Нажми на сцену или кнопки, чтобы управлять: ← → / A D и Пробел
          </div>
        </div>

        {/* Live object transform & grid position controls */}
        {decorRef && onChangeTransform && (
          <div
            data-testid="decor-stage-transform-controls"
            className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 font-display font-extrabold text-sm text-[#1E2E35]">
                <Move className="w-4 h-4 text-[#137972]" />
                <span>Настройка декора на сцене</span>
              </div>
              <button
                type="button"
                data-testid="decor-stage-reset-btn"
                onClick={handleResetAll}
                className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-extrabold text-[#1E2E35] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#137972]" />
                <span>Сбросить</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Move object on level grid */}
              <div className="rounded-xl border border-[#DFE9E7] bg-white p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#384E57]">
                  <span>Переместить по сетке</span>
                  <span className="text-[#137972]">
                    Кол. {decorCellPos.col + 1} · Ряд {decorCellPos.row + 1}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Сдвинуть декор влево по сетке"
                    onClick={() => moveDecorCell(-1, 0)}
                    className="min-h-[34px] flex-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 text-[#1E2E35]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Сдвинуть декор вверх по сетке"
                    onClick={() => moveDecorCell(0, -1)}
                    className="min-h-[34px] flex-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4 text-[#1E2E35]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Сдвинуть декор вниз по сетке"
                    onClick={() => moveDecorCell(0, 1)}
                    className="min-h-[34px] flex-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4 text-[#1E2E35]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Сдвинуть декор вправо по сетке"
                    onClick={() => moveDecorCell(1, 0)}
                    className="min-h-[34px] flex-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4 text-[#1E2E35]" />
                  </button>
                </div>
              </div>

              {/* Scale */}
              <div className="rounded-xl border border-[#DFE9E7] bg-white p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#384E57]">
                  <span>Масштаб</span>
                  <div className="flex items-center gap-2">
                    {typeof recommendedScale === 'number' && recommendedScale > 1.05 && (
                      <button
                        type="button"
                        data-testid="decor-stage-autofit-btn"
                        onClick={() => updateTransform({ visualScale: recommendedScale })}
                        className="px-2 py-0.5 rounded-md bg-[#EAF8F6] border border-[#20B5A7]/40 text-[11px] font-extrabold text-[#137972] hover:bg-[#D5F2EE] cursor-pointer"
                      >
                        Авто ({Math.round(recommendedScale * 100)}%)
                      </button>
                    )}
                    <span className="text-[#137972] tabular-nums">{Math.round(curScale * 100)}%</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Уменьшить масштаб"
                    onClick={() =>
                      updateTransform({
                        visualScale:
                          Math.round(
                            Math.max(DECOR_TRANSFORM_LIMITS.minScale, curScale - 0.25) * 100,
                          ) / 100,
                      })
                    }
                    className="min-h-[34px] w-9 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4 text-[#1E2E35]" />
                  </button>
                  <input
                    type="range"
                    min={Math.round(DECOR_TRANSFORM_LIMITS.minScale * 100)}
                    max={Math.round(DECOR_TRANSFORM_LIMITS.maxScale * 100)}
                    step={10}
                    value={Math.round(curScale * 100)}
                    onChange={(e) =>
                      updateTransform({
                        visualScale: Number(e.target.value) / 100,
                      })
                    }
                    className="flex-1 accent-[#20B5A7] cursor-pointer"
                  />
                  <button
                    type="button"
                    aria-label="Увеличить масштаб"
                    onClick={() =>
                      updateTransform({
                        visualScale:
                          Math.round(
                            Math.min(DECOR_TRANSFORM_LIMITS.maxScale, curScale + 0.25) * 100,
                          ) / 100,
                      })
                    }
                    className="min-h-[34px] w-9 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#1E2E35]" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {[1, 2.5, 4, 5.5].map((presetScale) => (
                    <button
                      key={presetScale}
                      type="button"
                      onClick={() => updateTransform({ visualScale: presetScale })}
                      className={`flex-1 min-h-[26px] px-1.5 rounded-md border text-[11px] font-extrabold cursor-pointer transition-colors ${
                        Math.abs(curScale - presetScale) < 0.08
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#384E57] hover:border-[#20B5A7]'
                      }`}
                    >
                      {Math.round(presetScale * 100)}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Fine horizontal & vertical offset */}
              <div className="rounded-xl border border-[#DFE9E7] bg-white p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#384E57]">
                  <span>Смещение</span>
                  <span className="text-[#137972] tabular-nums">
                    X: {curOffsetX} · Y: {curOffsetY}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Сместить декор левее"
                    onClick={() =>
                      updateTransform({
                        visualOffsetX: Math.max(DECOR_TRANSFORM_LIMITS.minOffset, curOffsetX - 8),
                      })
                    }
                    className="min-h-[34px] flex-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-extrabold text-[#1E2E35] cursor-pointer"
                  >
                    ← X
                  </button>
                  <button
                    type="button"
                    aria-label="Сместить декор правее"
                    onClick={() =>
                      updateTransform({
                        visualOffsetX: Math.min(DECOR_TRANSFORM_LIMITS.maxOffset, curOffsetX + 8),
                      })
                    }
                    className="min-h-[34px] flex-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-extrabold text-[#1E2E35] cursor-pointer"
                  >
                    X →
                  </button>
                  <button
                    type="button"
                    aria-label="Сместить декор выше"
                    onClick={() =>
                      updateTransform({
                        visualOffsetY: Math.max(DECOR_TRANSFORM_LIMITS.minOffset, curOffsetY - 8),
                      })
                    }
                    className="min-h-[34px] flex-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-extrabold text-[#1E2E35] cursor-pointer"
                  >
                    ↑ Y
                  </button>
                  <button
                    type="button"
                    aria-label="Сместить декор ниже"
                    onClick={() =>
                      updateTransform({
                        visualOffsetY: Math.min(DECOR_TRANSFORM_LIMITS.maxOffset, curOffsetY + 8),
                      })
                    }
                    className="min-h-[34px] flex-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-extrabold text-[#1E2E35] cursor-pointer"
                  >
                    Y ↓
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {passedDecor && (
          <div
            data-testid="lesson3-decor-passed-banner"
            className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/50 text-sm font-bold text-[#135954] flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-5 h-5 text-[#137972] shrink-0" />
            <span>
              Отлично! Герой свободно прошёл мимо декора «{decorTitle}» — столкновений нет, путь
              полностью открыт.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
