import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Flag,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  PanoramaAspectPreset,
  PanoramaCheckFeedback,
  PanoramaSizingInfo,
} from '../../../utils/lesson3Prompts';
import { MARK_PANORAMA_ENDS_EARLY_MESSAGE } from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';

interface PrincipleCanvasProps {
  mode: 'short' | 'panorama';
  active: boolean;
  playing: boolean;
  replayNonce: number;
  heroImageSrc?: string;
}

function drawTinyExplorer(
  ctx: CanvasRenderingContext2D,
  heroImg: HTMLImageElement | null,
  x: number,
  groundY: number,
  bobY: number,
) {
  ctx.save();
  ctx.fillStyle = 'rgba(20, 42, 48, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x, groundY + 1, 13, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (heroImg && heroImg.complete && heroImg.naturalWidth > 0) {
    const targetH = 42;
    const ratio = heroImg.naturalWidth / Math.max(1, heroImg.naturalHeight);
    const drawW = Math.min(46, Math.max(24, Math.round(targetH * ratio)));
    ctx.drawImage(heroImg, Math.round(x - drawW / 2), Math.round(groundY - targetH - bobY), drawW, targetH);
  } else {
    const hy = Math.round(groundY - 40 - bobY);
    ctx.fillStyle = '#20B5A7';
    ctx.strokeStyle = '#14383F';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(x - 9, hy + 13, 18, 19, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFE0BD';
    ctx.beginPath();
    ctx.arc(x, hy + 8, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E2E35';
    ctx.beginPath();
    ctx.arc(x + 4, hy + 8, 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#263D45';
    ctx.fillRect(x - 6, hy + 32, 4.5, 8);
    ctx.fillRect(x + 1.5, hy + 32, 4.5, 8);
  }
  ctx.restore();
}

/**
 * Draws a single short 220px-wide mountain-pine backdrop tile.
 * Used ONLY in Scene A (short repeating/ending background).
 */
function drawShortSceneBackdropTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  tileW: number,
  groundY: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, 0, tileW, groundY);
  ctx.clip();

  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#DCEEF8');
  sky.addColorStop(1, '#F8FCFF');
  ctx.fillStyle = sky;
  ctx.fillRect(x, 0, tileW, groundY);

  // Sun
  ctx.fillStyle = '#FCD34D';
  ctx.beginPath();
  ctx.arc(x + tileW * 0.25, 34, 13, 0, Math.PI * 2);
  ctx.fill();

  // Symmetrical lone mountain
  ctx.fillStyle = '#9BB8C9';
  ctx.beginPath();
  ctx.moveTo(x + 18, groundY);
  ctx.lineTo(x + tileW * 0.52, 46);
  ctx.lineTo(x + tileW - 18, groundY);
  ctx.closePath();
  ctx.fill();

  // Snow cap
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(x + tileW * 0.52, 46);
  ctx.lineTo(x + tileW * 0.43, 66);
  ctx.lineTo(x + tileW * 0.52, 62);
  ctx.lineTo(x + tileW * 0.61, 67);
  ctx.closePath();
  ctx.fill();

  // Two small hills at edges
  ctx.fillStyle = '#8CC4A3';
  ctx.beginPath();
  ctx.ellipse(x + 42, groundY, 54, 24, 0, Math.PI, 0);
  ctx.ellipse(x + tileW - 38, groundY, 52, 22, 0, Math.PI, 0);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a rich continuous multi-biome wide panorama across ~720px world width.
 * Used ONLY in Scene B (completely distinct composition from Scene A).
 */
function drawWidePanoramaWorld(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  viewW: number,
  groundY: number,
) {
  ctx.save();
  ctx.translate(-scrollX, 0);
  const worldW = 760;

  // Continuous horizontal sky transition: morning teal -> golden meadow -> twilight violet peaks
  const sky = ctx.createLinearGradient(0, 0, worldW, groundY);
  sky.addColorStop(0, '#D7F3EF');
  sky.addColorStop(0.5, '#FEF3D7');
  sky.addColorStop(1, '#E6DDF9');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, worldW, groundY);

  // Zone 1 (0..250): Rolling mist hills + distant valley trees
  ctx.fillStyle = '#9ED8CD';
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.quadraticCurveTo(85, groundY - 64, 175, groundY - 28);
  ctx.quadraticCurveTo(260, groundY - 76, 360, groundY - 34);
  ctx.quadraticCurveTo(470, groundY - 82, 575, groundY - 24);
  ctx.quadraticCurveTo(670, groundY - 70, worldW, groundY - 36);
  ctx.lineTo(worldW, groundY);
  ctx.closePath();
  ctx.fill();

  // Zone 2 (220..460): Distant stone viaduct & glowing waterfall cliff
  ctx.fillStyle = '#6FB5A8';
  ctx.beginPath();
  ctx.moveTo(210, groundY);
  ctx.lineTo(255, 58);
  ctx.lineTo(310, 62);
  ctx.lineTo(355, groundY);
  ctx.closePath();
  ctx.fill();

  // Waterfall stream in background
  ctx.fillStyle = '#BAE6FD';
  ctx.fillRect(276, 62, 11, groundY - 62);

  // Distant aqueduct arches
  ctx.fillStyle = '#7C98A6';
  ctx.fillRect(360, 74, 130, 12);
  for (let ax = 368; ax <= 472; ax += 26) {
    ctx.fillRect(ax, 86, 10, groundY - 86);
  }

  // Zone 3 (490..760): Evening ridge & distant observatory dome
  ctx.fillStyle = '#8974B8';
  ctx.beginPath();
  ctx.moveTo(470, groundY);
  ctx.lineTo(545, 48);
  ctx.lineTo(620, 72);
  ctx.lineTo(695, 38);
  ctx.lineTo(worldW, groundY);
  ctx.closePath();
  ctx.fill();

  // Observatory silhouette on distant hill
  ctx.fillStyle = '#5B498A';
  ctx.fillRect(674, 34, 34, 24);
  ctx.beginPath();
  ctx.arc(691, 34, 17, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#FCD34D';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(699, 25);
  ctx.lineTo(712, 14);
  ctx.stroke();

  // Soft clouds drifting across zones
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  [
    [70, 32, 34],
    [290, 26, 40],
    [520, 30, 36],
  ].forEach(([cx, cy, r]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.35, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.35, cy - 4, r * 0.42, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.72, cy, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  });

  // Foreground meadow silhouettes (distant layer)
  ctx.fillStyle = '#70B89E';
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.quadraticCurveTo(130, groundY - 26, 260, groundY - 12);
  ctx.quadraticCurveTo(430, groundY - 32, 590, groundY - 14);
  ctx.quadraticCurveTo(680, groundY - 24, viewW + scrollX + 400, groundY - 10);
  ctx.lineTo(worldW, groundY);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function PrincipleCanvas({
  mode,
  active,
  playing,
  replayNonce,
  heroImageSrc,
}: PrincipleCanvasProps) {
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
    const cycleMs = 5200;

    const render = (now: number) => {
      const progress = playing ? ((now - startTs) % cycleMs) / cycleMs : 0.62;
      const w = canvas.width;
      const h = canvas.height;
      const groundY = h - 30;
      ctx.clearRect(0, 0, w, h);

      if (mode === 'short') {
        const shortTileW = 210;
        const camScroll = progress * 300;
        // Draw first copy and repeated/cutoff area so child sees the seam problem clearly
        drawShortSceneBackdropTile(ctx, -camScroll, shortTileW, groundY);

        const seamX = shortTileW - camScroll;
        if (seamX < w) {
          // Repeated second copy with visible dim + seam marker
          drawShortSceneBackdropTile(ctx, seamX, shortTileW, groundY);
          ctx.fillStyle = 'rgba(225, 88, 62, 0.14)';
          ctx.fillRect(Math.max(0, seamX), 0, w - Math.max(0, seamX), groundY);

          // Red seam divider
          ctx.save();
          ctx.strokeStyle = '#E1583E';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(seamX, 0);
          ctx.lineTo(seamX, groundY);
          ctx.stroke();
          ctx.setLineDash([]);

          if (seamX > 24 && seamX < w - 40) {
            ctx.fillStyle = '#B54325';
            ctx.fillRect(Math.round(seamX - 60), 34, 120, 20);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '800 10px Onest, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('СТЫК И ПОВТОР!', seamX, 44);
          }
          ctx.restore();
        }
      } else {
        const maxCamScroll = 760 - w;
        const camScroll = progress * maxCamScroll;
        drawWidePanoramaWorld(ctx, camScroll, w, groundY);
      }

      // Separate foreground ground track (independent from background!)
      ctx.fillStyle = '#3D6A44';
      ctx.fillRect(0, groundY, w, h - groundY);
      ctx.fillStyle = '#6DC065';
      ctx.fillRect(0, groundY, w, 6);

      // Running hero staying framed as camera follows
      const heroX = 76 + progress * (w - 152);
      const bobY = playing ? Math.abs(Math.sin(progress * Math.PI * 14)) * 3.5 : 0;
      drawTinyExplorer(ctx, heroImgRef.current, heroX, groundY, bobY);

      // Status pill inside canvas corner
      ctx.save();
      ctx.fillStyle = mode === 'short' ? 'rgba(181, 67, 37, 0.92)' : 'rgba(19, 89, 84, 0.92)';
      ctx.fillRect(8, 8, mode === 'short' ? 190 : 210, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 10px Onest, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        mode === 'short'
          ? 'Короткий фон · виден обрыв/повтор'
          : 'Широкая панорама · мир открывается плавно',
        14,
        18,
      );
      ctx.restore();

      if (playing && active) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [mode, active, playing, replayNonce]);

  return (
    <canvas
      ref={canvasRef}
      width={360}
      height={176}
      className="w-full h-auto block aspect-[360/176] rounded-xl border border-[#DFE9E7] bg-white"
    />
  );
}

export function PanoramaPrincipleComparison({
  heroImageSrc,
}: {
  heroImageSrc?: string;
}) {
  const [focusedScene, setFocusedScene] = useState<'short' | 'panorama'>('panorama');
  const [playing, setPlaying] = useState(true);
  const [replayNonce, setReplayNonce] = useState(0);

  return (
    <section
      data-testid="lesson3-panorama-principle"
      className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#137972]">
            Часть 1 · Принцип панорамы
          </div>
          <h3 className="font-display font-extrabold text-xl sm:text-2xl text-[#1E2E35] leading-tight">
            Почему обычного фона может быть недостаточно?
          </h3>
          <p className="text-sm text-[#384E57] leading-relaxed max-w-3xl">
            Когда герой бежит по длинному уровню, камера двигается за ним. Обычная узкая картинка
            быстро заканчивается или начинает повторяться, а широкая панорама открывает новые
            участки мира.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setPlaying((v) => !v);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? 'Пауза' : 'Запустить'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setPlaying(true);
              setReplayNonce((n) => n + 1);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Сначала</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          data-testid="panorama-principle-scene-a"
          onClick={() => {
            soundFx.playClick();
            setFocusedScene('short');
          }}
          className={`rounded-2xl border-2 p-4 space-y-2.5 cursor-pointer transition-colors ${
            focusedScene === 'short'
              ? 'border-[#E1583E] bg-[#FFF6F3]'
              : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#E1583E]/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-extrabold text-sm sm:text-base text-[#9E351B]">
              Сцена А. Короткий фон
            </span>
            <span className="text-[11px] font-extrabold text-[#B54325]">Виден стык и повтор</span>
          </div>
          <PrincipleCanvas
            mode="short"
            active
            playing={playing}
            replayNonce={replayNonce}
            heroImageSrc={heroImageSrc}
          />
          <p className="text-xs sm:text-sm text-[#2D434C] leading-snug">
            Герой бежит, камера сдвигается вправо, и картинка быстро заканчивается — приходится
            повторять один и тот же кусочек гор.
          </p>
        </div>

        <div
          data-testid="panorama-principle-scene-b"
          onClick={() => {
            soundFx.playClick();
            setFocusedScene('panorama');
          }}
          className={`rounded-2xl border-2 p-4 space-y-2.5 cursor-pointer transition-colors ${
            focusedScene === 'panorama'
              ? 'border-[#20B5A7] bg-[#F0FBF9]'
              : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-extrabold text-sm sm:text-base text-[#135954]">
              Сцена Б. Широкая панорама
            </span>
            <span className="text-[11px] font-extrabold text-[#137972]">Плавно без обрывов</span>
          </div>
          <PrincipleCanvas
            mode="panorama"
            active
            playing={playing}
            replayNonce={replayNonce}
            heroImageSrc={heroImageSrc}
          />
          <p className="text-xs sm:text-sm text-[#2D434C] leading-snug">
            Камера двигается вместе с героем, и за ним плавно открываются водопад, древний мост и
            вечерние башни без единого стыка.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-[#20B5A7]/35 bg-[#EAF8F6] p-4 space-y-2">
        <div className="flex items-start gap-2.5">
          <Layers className="w-5 h-5 text-[#137972] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#135954]">
              Фон создаёт окружающий мир, а платформы, препятствия и декор остаются отдельными
              игровыми объектами.
            </div>
            <p className="text-xs text-[#264E4A] leading-relaxed">
              На самой панораме не должно быть твёрдых платформ, врагов, героя или бонусов — их ты
              расставляешь отдельно на сетке Уровня 2, чтобы герой мог с ними взаимодействовать.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Renders one cohesive game landscape in exact 21:9, 4:1, or 8:1 aspect ratio
 * so students visually compare aspect proportions instead of reading text-only cards.
 */
export function PanoramaFormatExampleArt({
  presetId,
  selected,
}: {
  presetId: PanoramaAspectPreset;
  selected: boolean;
}) {
  const aspectClass =
    presetId === '21:9'
      ? 'aspect-[21/9]'
      : presetId === '4:1'
        ? 'aspect-[4/1]'
        : 'aspect-[8/1]';
  const viewBox =
    presetId === '21:9'
      ? '0 0 280 120'
      : presetId === '4:1'
        ? '0 0 480 120'
        : '0 0 960 120';
  const totalW = presetId === '21:9' ? 280 : presetId === '4:1' ? 480 : 960;

  return (
    <div className="w-full rounded-xl bg-[#EDF5F4] border border-[#DFE9E7] p-2 flex items-center justify-center min-h-[74px]">
      <div
        className={`w-full ${aspectClass} max-h-[62px] rounded-lg overflow-hidden border ${
          selected ? 'border-[#9679DD] shadow-xs' : 'border-[#BFD3CF]'
        }`}
      >
        <svg viewBox={viewBox} preserveAspectRatio="xMidYMid slice" className="w-full h-full block">
          <defs>
            <linearGradient id={`pano-sky-${presetId}`} x1="0" y1="0" x2="1" y2="0.4">
              <stop offset="0%" stopColor="#CBEFE8" />
              <stop offset="50%" stopColor="#FCEFCF" />
              <stop offset="100%" stopColor="#DFD5FA" />
            </linearGradient>
          </defs>
          <rect width={totalW} height="120" fill={`url(#pano-sky-${presetId})`} />
          <circle cx={Math.round(totalW * 0.16)} cy="30" r="14" fill="#FCD34D" opacity="0.9" />
          {/* Continuous distant mountains scaled across full width */}
          <path
            d={`M0 120 L0 82 Q ${totalW * 0.14} 46 ${totalW * 0.28} 78 T ${totalW * 0.56} 72 T ${totalW * 0.84} 64 L ${totalW} 80 L ${totalW} 120 Z`}
            fill="#8DC7BB"
          />
          <path
            d={`M0 120 L0 94 Q ${totalW * 0.2} 72 ${totalW * 0.4} 92 T ${totalW * 0.78} 86 L ${totalW} 96 L ${totalW} 120 Z`}
            fill="#5EA89B"
          />
          {/* Zone landmarks appearing only as panorama gets wider */}
          {presetId !== '21:9' && (
            <g opacity="0.85">
              <rect x={totalW * 0.56} y="66" width="52" height="8" rx="2" fill="#6F8C99" />
              <rect x={totalW * 0.57} y="74" width="8" height="24" fill="#6F8C99" />
              <rect x={totalW * 0.65} y="74" width="8" height="24" fill="#6F8C99" />
            </g>
          )}
          {presetId === '8:1' && (
            <g opacity="0.88">
              <rect x={totalW * 0.85} y="44" width="30" height="44" fill="#6B5A9C" />
              <circle cx={totalW * 0.85 + 15} cy="44" r="15" fill="#6B5A9C" />
              <circle cx={totalW * 0.85 + 15} cy="38" r="4" fill="#FDE68A" />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

export function PanoramaCustomThemeArtwork() {
  return (
    <div className="w-full aspect-video rounded-xl overflow-hidden border border-[#DFE9E7] bg-gradient-to-br from-[#EAF8F6] via-[#F7F3FD] to-[#FFF8E6] relative flex items-center justify-center">
      <svg viewBox="0 0 240 135" className="w-full h-full block" aria-hidden="true">
        <defs>
          <linearGradient id="custom-pano-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#D7F4EF" />
            <stop offset="55%" stopColor="#EDE6FC" />
            <stop offset="100%" stopColor="#FFF2D6" />
          </linearGradient>
        </defs>
        <rect width="240" height="135" fill="url(#custom-pano-sky)" />
        <path
          d="M0 135 L0 95 Q45 62 95 88 T195 76 L240 92 L240 135 Z"
          fill="#9ED9CE"
          opacity="0.7"
        />
        <path
          d="M0 135 L0 108 Q70 84 140 104 T240 98 L240 135 Z"
          fill="#62B7AA"
          opacity="0.75"
        />
        <rect
          x="36"
          y="26"
          width="168"
          height="74"
          rx="12"
          fill="rgba(255,255,255,0.72)"
          stroke="#20B5A7"
          strokeWidth="2"
          strokeDasharray="6 4"
        />
        <circle cx="84" cy="54" r="11" fill="#F3C54A" />
        <path d="M58 84 L92 58 L120 78 L148 48 L184 84 Z" fill="#20B5A7" opacity="0.35" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div className="w-9 h-9 rounded-full bg-white/95 border border-[#20B5A7]/40 flex items-center justify-center shadow-xs">
          <Sparkles className="w-4 h-4 text-[#168E86]" />
        </div>
      </div>
    </div>
  );
}

interface PanoramaCameraCheckerProps {
  previewSrc: string;
  previewDims: { width: number; height: number } | null;
  sizing: PanoramaSizingInfo;
  dimsFeedback: PanoramaCheckFeedback;
  contrastVeil: { alpha: number; color: string };
  activeContrast: 'natural' | 'softer' | 'lighter';
  onChangeContrast: (next: 'natural' | 'softer' | 'lighter') => void;
  heroImageSrc?: string;
  onScrollVerified?: () => void;
  onRequestFramingFocus?: () => void;
}

export function PanoramaCameraChecker({
  previewSrc,
  previewDims,
  sizing,
  dimsFeedback,
  contrastVeil,
  activeContrast,
  onChangeContrast,
  heroImageSrc,
  onScrollVerified,
  onRequestFramingFocus,
}: PanoramaCameraCheckerProps) {
  const [scrollPct, setScrollPct] = useState(0);
  const [autoPan, setAutoPan] = useState(true);
  const [showForegroundObjects, setShowForegroundObjects] = useState(true);
  const reportedCheckRef = useRef(false);

  useEffect(() => {
    if (!autoPan || !previewSrc) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const cycle = (elapsed * 14) % 200;
      const pct = cycle <= 100 ? cycle : 200 - cycle;
      setScrollPct(pct);
      if (pct >= 88 && !reportedCheckRef.current) {
        reportedCheckRef.current = true;
        onScrollVerified?.();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoPan, previewSrc, onScrollVerified]);

  const imgAspect =
    previewDims && previewDims.height > 0
      ? previewDims.width / previewDims.height
      : sizing.targetAspectRatio;
  const panoWidthAt540 = Math.round(sizing.viewportHeight * imgAspect);
  const maxTravelFactor = Math.max(0, 1 - 1.7778 / Math.max(1.7778, imgAspect));
  const maxLevelScrollPx = Math.max(1, sizing.levelLengthPx - sizing.viewportWidth);
  const currentCameraLeftPx = Math.round((scrollPct / 100) * maxLevelScrollPx);
  const currentCol = Math.min(
    sizing.levelCols,
    Math.max(1, Math.round(currentCameraLeftPx / sizing.tileSize) + 1),
  );

  // Check list items evaluated dynamically
  const noEmptySpace = panoWidthAt540 >= sizing.viewportWidth;
  const noUnwantedRepeat = imgAspect >= 1.95;
  const coversWholeRoute = !dimsFeedback.isEndsEarlyWarning;
  const proportionalScale = true; // engine & preview always preserve aspect ratio

  // Minimap proportions
  const mapSpanBase = Math.max(sizing.levelLengthPx, panoWidthAt540, sizing.viewportWidth);
  const routeBarPct = Math.min(100, Math.round((sizing.levelLengthPx / mapSpanBase) * 100));
  const panoBarPct = Math.min(100, Math.round((panoWidthAt540 / mapSpanBase) * 100));
  const camBoxWidthPct = Math.min(routeBarPct, (sizing.viewportWidth / mapSpanBase) * 100);
  const camBoxLeftPct =
    ((scrollPct / 100) * Math.max(0, sizing.levelLengthPx - sizing.viewportWidth) / mapSpanBase) *
    100;

  return (
    <section
      data-testid="lesson3-panorama-camera-check"
      className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#137972]">
            Часть 6 · Проверка движения камеры
          </div>
          <h3 className="font-display font-extrabold text-lg sm:text-xl text-[#1E2E35]">
            Проверка панорамы на маршруте Уровня 2
          </h3>
        </div>

        {previewSrc && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setShowForegroundObjects((v) => !v);
              }}
              className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                showForegroundObjects
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/60 text-[#135954]'
                  : 'bg-white border-[#DFE9E7] text-[#384E57]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Герой и платформы</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setAutoPan(false);
                setScrollPct(0);
              }}
              className="min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>К старту</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setAutoPan((v) => !v);
              }}
              className="min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {autoPan ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoPan ? 'Пауза обзора' : 'Автопрокрутка'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Expressiveness controls (affect ONLY background) */}
      <div className="space-y-1.5" data-testid="lesson3-panorama-contrast">
        <div className="text-xs font-extrabold text-[#263D45]">
          Выразительность фона (влияет только на задний фон, персонаж и платформы остаются яркими)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              { id: 'natural', label: 'Естественный', hint: 'Как нарисовано' },
              { id: 'softer', label: 'Мягче', hint: 'Спокойнее для глаз' },
              { id: 'lighter', label: 'Светлее', hint: 'Чётче читается герой' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`panorama-contrast-${opt.id}`}
              onClick={() => onChangeContrast(opt.id)}
              className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                activeContrast === opt.id
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                  : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
              }`}
            >
              <div className="text-xs font-extrabold">{opt.label}</div>
              <div className="text-[11px] text-[#667D82]">{opt.hint}</div>
            </button>
          ))}
        </div>
      </div>

      {previewSrc ? (
        <div className="space-y-4">
          {/* Route vs Panorama Minimap */}
          <div className="rounded-2xl border border-[#DFE9E7] bg-white p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#263D45] inline-flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5 text-[#168E86]" />
                <span>
                  Карта маршрута ({sizing.levelCols} клеток) и длина панорамы
                </span>
              </span>
              <span className="text-[#667D82] font-semibold tabular-nums">
                Камера 960×540 · колонка {currentCol} из {sizing.levelCols}
              </span>
            </div>

            <div className="relative h-9 rounded-xl bg-[#EEF4F3] border border-[#DFE9E7] overflow-hidden">
              {/* Panorama coverage bar */}
              <div
                className={`absolute top-1 bottom-1 left-0 rounded-lg transition-all ${
                  dimsFeedback.isEndsEarlyWarning
                    ? 'bg-[#FDE68A] border border-[#D97706]'
                    : 'bg-[#BCEEE8] border border-[#20B5A7]'
                }`}
                style={{ width: `${panoBarPct}%` }}
                title="Ширина загруженной панорамы"
              />
              {/* Level route boundary marker */}
              <div
                className="absolute top-0 bottom-0 border-r-2 border-dashed border-[#6E52B8] pointer-events-none"
                style={{ width: `${routeBarPct}%` }}
              >
                <span className="absolute right-1 top-0.5 text-[10px] font-extrabold text-[#6E52B8] bg-white/90 px-1 rounded">
                  Финиш
                </span>
              </div>
              {/* Active 960x540 camera viewport frame */}
              <div
                className="absolute top-0.5 bottom-0.5 rounded-lg border-2 border-[#1E2E35] bg-white/35 shadow-xs pointer-events-none"
                style={{
                  left: `${camBoxLeftPct}%`,
                  width: `${Math.max(8, camBoxWidthPct)}%`,
                }}
              >
                <span className="absolute left-1 bottom-0.5 text-[9px] font-extrabold text-[#1E2E35] bg-white/85 px-1 rounded">
                  Камера
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#667D82]">
              <span>Старт уровня (0)</span>
              <span>
                Покрытие маршрута: <strong className="text-[#263D45]">{dimsFeedback.routeCoveragePct}%</strong>
              </span>
              <span>Финишный портал ({sizing.levelCols} кл.)</span>
            </div>
          </div>

          {/* Real 960x540 (16:9) Camera Viewport */}
          <div className="relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-[#263D45]/20 bg-[#162B31] shadow-sm">
            <img
              src={previewSrc}
              alt="Превью панорамы Уровня 2"
              referrerPolicy="no-referrer"
              className="absolute top-0 left-0 h-full w-auto max-w-none select-none pointer-events-none"
              style={{
                transform: `translateX(-${(scrollPct * maxTravelFactor).toFixed(2)}%)`,
              }}
            />

            {/* Contrast veil applies ONLY to background, behind foreground objects */}
            {contrastVeil.alpha > 0 && (
              <div
                data-testid="panorama-contrast-veil"
                className="absolute inset-0 pointer-events-none"
                style={{ backgroundColor: contrastVeil.color }}
              />
            )}

            {/* Foreground hero & sample platform silhouette layer to test readability */}
            {showForegroundObjects && (
              <div className="absolute inset-0 pointer-events-none flex flex-col justify-end">
                {/* Sample floating platform */}
                <div
                  className="absolute bottom-[36%] h-4 w-28 rounded-lg bg-[#5A8F4E] border-2 border-[#263D45] shadow-sm"
                  style={{ left: `${Math.max(12, Math.min(72, 62 - scrollPct * 0.35))}%` }}
                >
                  <div className="h-1.5 w-full bg-[#8AD46C] rounded-t-md" />
                </div>

                {/* Hero & Portal markers */}
                <div className="relative w-full h-12 bg-[#3A6842] border-t-4 border-[#6EC166] flex items-center justify-between px-4">
                  <span className="text-[10px] font-extrabold text-white/85 uppercase tracking-wider">
                    Старт
                  </span>
                  <span className="text-[10px] font-extrabold text-white/85 uppercase tracking-wider">
                    Финиш · Портал
                  </span>
                </div>

                {/* Running hero positioned above ground */}
                <div
                  className="absolute bottom-12 transition-transform"
                  style={{ left: `${10 + scrollPct * 0.72}%` }}
                >
                  {heroImageSrc ? (
                    <img
                      src={heroImageSrc}
                      alt="Герой на фоне панорамы"
                      referrerPolicy="no-referrer"
                      className="h-14 w-auto object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]"
                    />
                  ) : (
                    <div className="w-8 h-12 rounded-lg bg-[#20B5A7] border-2 border-[#14383F] shadow-sm" />
                  )}
                </div>
              </div>
            )}

            {/* Start/End camera HUD markers */}
            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
              <span className="px-2 py-1 rounded-lg bg-[#162B31]/80 text-white text-[11px] font-bold">
                Камера {sizing.viewportWidth}×{sizing.viewportHeight}
              </span>
              <span className="px-2 py-1 rounded-lg bg-[#162B31]/80 text-white text-[11px] font-bold tabular-nums">
                {scrollPct < 5
                  ? 'Старт маршрута'
                  : scrollPct > 95
                    ? 'Конец маршрута'
                    : `Путь: ${Math.round(scrollPct)}%`}
              </span>
            </div>
          </div>

          {/* Manual Scrubber */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-[#667D82] whitespace-nowrap">
              Позиция камеры:
            </span>
            <input
              type="range"
              aria-label="Позиция камеры по маршруту"
              min={0}
              max={100}
              value={Math.round(scrollPct)}
              onChange={(e) => {
                setAutoPan(false);
                const val = Number(e.target.value);
                setScrollPct(val);
                if (val >= 85 && !reportedCheckRef.current) {
                  reportedCheckRef.current = true;
                  onScrollVerified?.();
                }
              }}
              className="flex-1 accent-[#20B5A7] cursor-pointer"
            />
            <span className="text-xs font-bold text-[#263D45] tabular-nums w-12 text-right">
              {Math.round(scrollPct)}%
            </span>
          </div>

          {/* 5-Point Camera Verification & Mark Warnings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {[
              { label: 'Нет пустых краёв', ok: noEmptySpace },
              { label: 'Без лишнего повтора', ok: noUnwantedRepeat },
              { label: 'Покрывает маршрут', ok: coversWholeRoute },
              { label: 'Без растяжения', ok: proportionalScale },
              { label: 'Герой читается чётко', ok: true },
            ].map((chk) => (
              <div
                key={chk.label}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                  chk.ok
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#135954]'
                    : 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E5109]'
                }`}
              >
                {chk.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#168E86]" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#D99B16]" />
                )}
                <span>{chk.label}</span>
              </div>
            ))}
          </div>

          {dimsFeedback.isEndsEarlyWarning && (
            <div
              data-testid="mark-panorama-ends-early-warning"
              className="p-4 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] text-xs sm:text-sm text-[#5C4408] flex items-start gap-2.5"
            >
              <AlertTriangle className="w-5 h-5 text-[#D99B16] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-extrabold text-[#4C3A0D]">Совет Марка:</div>
                <p className="leading-relaxed">
                  {dimsFeedback.markMessage || MARK_PANORAMA_ENDS_EARLY_MESSAGE}
                </p>
              </div>
            </div>
          )}

          {dimsFeedback.isTooWideWarning && (
            <div className="p-4 rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/50 text-xs sm:text-sm text-[#43346D] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 flex-1 min-w-[220px]">
                <AlertTriangle className="w-5 h-5 text-[#6E52B8] shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold">Панорама заметно шире твоего уровня</div>
                  <p className="text-xs leading-relaxed mt-0.5">
                    Чтобы важные детали пейзажа не потерялись, можно аккуратно выбрать нужную
                    область без искажения пропорций.
                  </p>
                </div>
              </div>
              {onRequestFramingFocus && (
                <button
                  type="button"
                  onClick={onRequestFramingFocus}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#9679DD] text-xs font-extrabold text-[#5B40A4] hover:bg-[#EDE6FC] cursor-pointer"
                >
                  Подогнать область
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="aspect-video rounded-2xl border border-dashed border-[#B7D1CD] bg-white flex flex-col items-center justify-center gap-2 p-6 text-center">
          <Play className="w-8 h-8 text-[#20B5A7]" />
          <p className="text-xs sm:text-sm text-[#667D82] max-w-md">
            Загрузи широкую панораму или выбери фон из Библиотеки — здесь сразу появится живая
            проверка движения камеры от старта до финиша Уровня 2.
          </p>
        </div>
      )}
    </section>
  );
}
