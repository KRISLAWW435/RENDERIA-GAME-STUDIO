import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Minimize2,
  Monitor,
  RotateCw,
  Smartphone,
  Sparkles,
  Swords,
  Tablet,
  X,
} from 'lucide-react';
import type { Project } from '../../types/project';
import type { RunnerEngineSnapshot } from '../../engine/gameRuntime';
import { PlayPreviewStage, type PlayPreviewControlsApi } from './PlayPreviewStage';

export type PlaytestDeviceMode = 'desktop' | 'phone' | 'tablet';
export type PhoneOrientationMode = 'landscape' | 'portrait';
export type TouchControlLayout = 'standard-left-move' | 'mirrored-left-attack';

interface DevicePreset {
  id: string;
  device: 'phone' | 'tablet';
  label: string;
  ratioLabel: string;
  landscapeW: number;
  landscapeH: number;
  cutout: 'island' | 'punch' | 'speaker' | 'dot';
}

const PHONE_PRESETS: DevicePreset[] = [
  {
    id: 'iphone15',
    device: 'phone',
    label: 'iPhone 15 Pro',
    ratioLabel: '19.5:9',
    landscapeW: 852,
    landscapeH: 393,
    cutout: 'island',
  },
  {
    id: 'android',
    device: 'phone',
    label: 'Android',
    ratioLabel: '20:9',
    landscapeW: 915,
    landscapeH: 412,
    cutout: 'punch',
  },
  {
    id: 'compact',
    device: 'phone',
    label: 'Компактный',
    ratioLabel: '16:9',
    landscapeW: 667,
    landscapeH: 375,
    cutout: 'speaker',
  },
];

const TABLET_PRESETS: DevicePreset[] = [
  {
    id: 'ipad',
    device: 'tablet',
    label: 'iPad',
    ratioLabel: '4:3',
    landscapeW: 1024,
    landscapeH: 768,
    cutout: 'dot',
  },
  {
    id: 'android-tab',
    device: 'tablet',
    label: 'Планшет',
    ratioLabel: '16:10',
    landscapeW: 1024,
    landscapeH: 640,
    cutout: 'dot',
  },
];

interface DevicePlaytestFrameProps {
  project: Project;
  activeLevelIndex?: number;
  previewTarget?: 'menu' | 'level';
  autoStartLevel?: boolean;
  initialDevice?: PlaytestDeviceMode;
  initialOrientation?: PhoneOrientationMode;
  prototypeMode?: boolean;
  onTogglePrototypeMode?: (next: boolean) => void;
  onChangeTouchMoveSide?: (side: 'left' | 'right') => void;
  onDeviceChange?: (device: PlaytestDeviceMode) => void;
  onTouchInteractionTested?: (action: 'move' | 'jump' | 'attack') => void;
  taskPanel?:
    | React.ReactNode
    | ((ctx: { device: PlaytestDeviceMode; close: () => void }) => React.ReactNode);
  onClose?: () => void;
  onEngineSnapshot?: (snap: RunnerEngineSnapshot) => void;
  onLevelCompleted?: () => void;
  onLaunchPhaseChange?: (phase: 'menu' | 'intro' | 'level') => void;
  title?: string;
}

function dispatchGameKey(code: string, key: string, type: 'keydown' | 'keyup') {
  try {
    const evt = new KeyboardEvent(type, {
      code,
      key,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(evt);
  } catch {
    // Ignore environments without KeyboardEvent constructor
  }
}

export function DevicePlaytestFrame({
  project,
  activeLevelIndex = 0,
  previewTarget = 'menu',
  autoStartLevel = false,
  initialDevice = 'desktop',
  initialOrientation = 'landscape',
  prototypeMode = false,
  onTogglePrototypeMode,
  onChangeTouchMoveSide,
  onDeviceChange,
  onTouchInteractionTested,
  taskPanel,
  onClose,
  onEngineSnapshot,
  onLevelCompleted,
  onLaunchPhaseChange,
  title,
}: DevicePlaytestFrameProps) {
  const [device, setDevice] = useState<PlaytestDeviceMode>(initialDevice);
  const [phonePresetId, setPhonePresetId] = useState<string>('iphone15');
  const [tabletPresetId, setTabletPresetId] = useState<string>('ipad');
  const [orientation, setOrientation] = useState<PhoneOrientationMode>(initialOrientation);
  const [controlLayout, setControlLayout] = useState<TouchControlLayout>(
    project.runnerGame?.display?.touchMoveSide === 'right'
      ? 'mirrored-left-attack'
      : 'standard-left-move',
  );
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [activeDir, setActiveDir] = useState<'left' | 'right' | null>(null);
  const [jumpPressed, setJumpPressed] = useState(false);
  const [attackPressed, setAttackPressed] = useState(false);
  const [isPlayingMode, setIsPlayingMode] = useState(false);
  const [isRealTouch, setIsRealTouch] = useState(false);
  const [stageBounds, setStageBounds] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const controlsApiRef = useRef<PlayPreviewControlsApi | null>(null);
  const dpadZoneRef = useRef<HTMLDivElement>(null);
  const mockupContainerRef = useRef<HTMLDivElement>(null);
  const dpadPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);
  const attackPointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    const saved = project.runnerGame?.display?.touchMoveSide === 'right'
      ? 'mirrored-left-attack'
      : 'standard-left-move';
    setControlLayout(saved);
  }, [project.runnerGame?.display?.touchMoveSide]);

  useEffect(() => {
    const el = mockupContainerRef.current;
    if (!el) return;
    const measure = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw > 0 && ch > 0) {
        setStageBounds((prev) => (prev.w === cw && prev.h === ch ? prev : { w: cw, h: ch }));
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [device, orientation, guideOpen]);

  useEffect(() => {
    const touchDetected =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window ||
        (navigator?.maxTouchPoints ?? 0) > 0 ||
        Boolean(window.matchMedia?.('(pointer: coarse)').matches));
    setIsRealTouch(touchDetected);
  }, []);

  const hasAttack = Boolean(
    project.runnerGame.character.poses?.attack ||
      project.runnerGame.character.gameplay?.attacks?.some(
        (a) => a === 'melee' || a === 'ranged',
      ),
  );

  const activePreset: DevicePreset =
    device === 'tablet'
      ? TABLET_PRESETS.find((p) => p.id === tabletPresetId) || TABLET_PRESETS[0]
      : PHONE_PRESETS.find((p) => p.id === phonePresetId) || PHONE_PRESETS[0];

  const handleEngineSnapshot = useCallback(
    (snap: RunnerEngineSnapshot) => {
      setIsPlayingMode(snap.mode === 'playing');
      onEngineSnapshot?.(snap);
    },
    [onEngineSnapshot],
  );

  const setMoveDirection = useCallback((next: 'left' | 'right' | null) => {
    setActiveDir((prev) => {
      if (prev === next) return prev;
      if (prev) {
        if (controlsApiRef.current) controlsApiRef.current.setControl(prev, false);
        else dispatchGameKey(prev === 'left' ? 'ArrowLeft' : 'ArrowRight', prev === 'left' ? 'ArrowLeft' : 'ArrowRight', 'keyup');
      }
      if (next) {
        if (controlsApiRef.current) controlsApiRef.current.setControl(next, true);
        else dispatchGameKey(next === 'left' ? 'ArrowLeft' : 'ArrowRight', next === 'left' ? 'ArrowLeft' : 'ArrowRight', 'keydown');
      }
      return next;
    });
  }, []);

  const releaseAllControls = useCallback(() => {
    dpadPointerIdRef.current = null;
    jumpPointerIdRef.current = null;
    attackPointerIdRef.current = null;
    setMoveDirection(null);
    setJumpPressed(false);
    setAttackPressed(false);
  }, [setMoveDirection]);

  useEffect(() => {
    return () => {
      controlsApiRef.current?.setControl('left', false);
      controlsApiRef.current?.setControl('right', false);
    };
  }, []);

  const resolveDpadDirFromClientX = (clientX: number): 'left' | 'right' => {
    const el = dpadZoneRef.current;
    if (!el) return 'left';
    const rect = el.getBoundingClientRect();
    return clientX < rect.left + rect.width / 2 ? 'left' : 'right';
  };

  const handleDpadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dpadPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    setMoveDirection(resolveDpadDirFromClientX(e.clientX));
    onTouchInteractionTested?.('move');
  };

  const handleDpadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== null && e.pointerId !== dpadPointerIdRef.current) return;
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    if (activeDir === null) return;
    setMoveDirection(resolveDpadDirFromClientX(e.clientX));
  };

  const handleDpadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== null && e.pointerId !== dpadPointerIdRef.current) return;
    dpadPointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    setMoveDirection(null);
  };

  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    jumpPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    setJumpPressed(true);
    if (controlsApiRef.current) controlsApiRef.current.jump();
    else dispatchGameKey('Space', ' ', 'keydown');
    onTouchInteractionTested?.('jump');
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (jumpPointerIdRef.current !== null && e.pointerId !== jumpPointerIdRef.current) return;
    jumpPointerIdRef.current = null;
    setJumpPressed(false);
    if (!controlsApiRef.current) dispatchGameKey('Space', ' ', 'keyup');
  };

  const handleAttackDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    attackPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    setAttackPressed(true);
    if (controlsApiRef.current) controlsApiRef.current.attack();
    else dispatchGameKey('KeyJ', 'j', 'keydown');
    onTouchInteractionTested?.('attack');
  };

  const handleAttackUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (attackPointerIdRef.current !== null && e.pointerId !== attackPointerIdRef.current) return;
    attackPointerIdRef.current = null;
    setAttackPressed(false);
    if (!controlsApiRef.current) dispatchGameKey('KeyJ', 'j', 'keyup');
  };

  const showRotatePrompt =
    device === 'phone' && orientation === 'portrait' && !portraitDismissed;
  const touchEnabled = project.runnerGame?.display?.touchControlsEnabled !== false;
  const showTouchOverlay =
    touchEnabled && isPlayingMode && (device === 'phone' || device === 'tablet') && !showRotatePrompt;

  // Figma-style fixed real device resolution scaled uniformly so bezels, notch & proportions never change
  const screenW = orientation === 'landscape' ? activePreset.landscapeW : activePreset.landscapeH;
  const screenH = orientation === 'landscape' ? activePreset.landscapeH : activePreset.landscapeW;
  const bezelPadX = device === 'tablet' ? 32 : 24;
  const bezelPadY = device === 'tablet' ? 32 : 24;
  const deviceOuterW = screenW + bezelPadX;
  const deviceOuterH = screenH + bezelPadY;
  const availW = Math.max(240, stageBounds.w - 28);
  const availH = Math.max(180, stageBounds.h - 48);
  const figmaScale =
    stageBounds.w > 0 && stageBounds.h > 0
      ? Math.min(1.08, availW / deviceOuterW, availH / deviceOuterH)
      : 0.85;
  const scaledOuterW = Math.round(deviceOuterW * figmaScale);
  const scaledOuterH = Math.round(deviceOuterH * figmaScale);
  // Figma-style inscribed 16:9 desktop monitor size so desktop preview never clips vertically or horizontally
  const deskAvailW = Math.max(300, stageBounds.w - 28);
  const deskAvailH = Math.max(170, stageBounds.h - 28);
  const deskRatio = 16 / 9;
  let deskScreenW = stageBounds.w > 0 ? Math.min(1120, deskAvailW) : 960;
  let deskScreenH = deskScreenW / deskRatio;
  if (stageBounds.h > 0 && deskScreenH > deskAvailH) {
    deskScreenH = deskAvailH;
    deskScreenW = deskScreenH * deskRatio;
  }
  const desktopFrameStyle = {
    width: `${Math.floor(deskScreenW)}px`,
    height: `${Math.floor(deskScreenH)}px`,
    flexShrink: 0,
  };

  const mockupFrameStyle = {
    width: `${deviceOuterW}px`,
    height: `${deviceOuterH}px`,
    transform: `scale(${figmaScale})`,
    transformOrigin: 'center center',
    flexShrink: 0,
  };

  const applyControlLayout = (next: TouchControlLayout) => {
    setControlLayout(next);
    onChangeTouchMoveSide?.(next === 'mirrored-left-attack' ? 'right' : 'left');
  };

  // Reusable translucent sliding Left / Right D-pad (supports tap AND horizontal thumb drag!)
  const renderSlidingDpad = () => (
    <div
      ref={dpadZoneRef}
      data-testid="mockup-touch-dpad"
      onPointerDown={handleDpadPointerDown}
      onPointerMove={handleDpadPointerMove}
      onPointerUp={handleDpadPointerUp}
      onPointerCancel={handleDpadPointerUp}
      className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-full bg-slate-950/35 backdrop-blur-md border border-white/35 shadow-[0_6px_24px_rgba(0,0,0,0.35)] touch-none select-none cursor-pointer"
      aria-label="Джойстик движения влево и вправо"
    >
      <div
        className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center border transition-all ${
          activeDir === 'left'
            ? 'bg-[#20B5A7]/85 border-white text-white scale-95 shadow-[0_0_16px_rgba(32,181,167,0.7)]'
            : 'bg-white/18 border-white/30 text-white/95'
        }`}
      >
        <ArrowLeft className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.6]" />
      </div>
      <div
        className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center border transition-all ${
          activeDir === 'right'
            ? 'bg-[#20B5A7]/85 border-white text-white scale-95 shadow-[0_0_16px_rgba(32,181,167,0.7)]'
            : 'bg-white/18 border-white/30 text-white/95'
        }`}
      >
        <ArrowRight className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.6]" />
      </div>
    </div>
  );

  // Translucent curved arcade Jump button
  const renderJumpButton = () => (
    <button
      type="button"
      data-testid="mockup-touch-jump"
      aria-label="Прыжок"
      onPointerDown={handleJumpDown}
      onPointerUp={handleJumpUp}
      onPointerCancel={handleJumpUp}
      className={`pointer-events-auto w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-full backdrop-blur-md border-2 flex flex-col items-center justify-center text-white touch-none select-none cursor-pointer shadow-[0_6px_24px_rgba(0,0,0,0.4)] transition-all ${
        jumpPressed
          ? 'bg-[#20B5A7]/90 border-white scale-90 shadow-[0_0_20px_rgba(32,181,167,0.85)]'
          : 'bg-[#20B5A7]/50 border-white/55 hover:bg-[#20B5A7]/65'
      }`}
    >
      <ArrowUp className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.8]" />
      <span className="text-[9px] sm:text-[10px] font-extrabold leading-none tracking-wide uppercase">
        Прыжок
      </span>
    </button>
  );

  // Translucent Attack button
  const renderAttackButton = () =>
    hasAttack ? (
      <button
        type="button"
        data-testid="mockup-touch-attack"
        aria-label="Атака"
        onPointerDown={handleAttackDown}
        onPointerUp={handleAttackUp}
        onPointerCancel={handleAttackUp}
        className={`pointer-events-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full backdrop-blur-md border-2 flex flex-col items-center justify-center text-white touch-none select-none cursor-pointer shadow-[0_6px_24px_rgba(0,0,0,0.4)] transition-all ${
          attackPressed
            ? 'bg-[#F28C69]/95 border-white scale-90 shadow-[0_0_20px_rgba(242,140,105,0.85)]'
            : 'bg-[#F28C69]/55 border-white/50 hover:bg-[#F28C69]/70'
        }`}
      >
        <Swords className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.4]" />
        <span className="text-[9px] font-extrabold leading-none uppercase mt-0.5">
          Атака
        </span>
      </button>
    ) : null;

  const presetsForDevice = device === 'tablet' ? TABLET_PRESETS : PHONE_PRESETS;
  const activePresetId = device === 'tablet' ? tabletPresetId : phonePresetId;

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col bg-[#0B1519] text-white overflow-hidden"
      data-testid="device-playtest-frame"
    >
      {/* Single-row compact Figma-style Top Toolbar */}
      <div className="shrink-0 z-30 flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-[#112026]/95 border-b border-white/10 backdrop-blur-md overflow-x-auto">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          {title && (
            <span className="text-xs font-extrabold text-white truncate max-w-[160px] hidden 2xl:inline">
              {title}
            </span>
          )}

          {/* Device Mode Switcher */}
          <div className="flex items-center gap-0.5 rounded-xl bg-white/10 p-0.5">
            <button
              type="button"
              onClick={() => {
                releaseAllControls();
                setDevice('desktop');
                setPortraitDismissed(false);
                onDeviceChange?.('desktop');
              }}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                device === 'desktop' ? 'bg-[#20B5A7] text-white' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Компьютер</span>
            </button>
            <button
              type="button"
              onClick={() => {
                releaseAllControls();
                setDevice('phone');
                setPortraitDismissed(false);
                onDeviceChange?.('phone');
              }}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                device === 'phone' ? 'bg-[#20B5A7] text-white' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Телефон</span>
            </button>
            <button
              type="button"
              onClick={() => {
                releaseAllControls();
                setDevice('tablet');
                setPortraitDismissed(false);
                onDeviceChange?.('tablet');
              }}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                device === 'tablet' ? 'bg-[#20B5A7] text-white' : 'text-white/80 hover:bg-white/10'
              }`}
            >
              <Tablet className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Планшет</span>
            </button>
          </div>

          {/* Popular Screen Format Presets */}
          {(device === 'phone' || device === 'tablet') && (
            <div className="flex items-center gap-1 rounded-xl bg-white/8 p-0.5 border border-white/10">
              {presetsForDevice.map((preset) => {
                const displayRatio =
                  orientation === 'portrait'
                    ? preset.ratioLabel.split(':').reverse().join(':')
                    : preset.ratioLabel;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (device === 'tablet') setTabletPresetId(preset.id);
                      else setPhonePresetId(preset.id);
                    }}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      activePresetId === preset.id
                        ? 'bg-white text-[#112026]'
                        : 'text-white/75 hover:bg-white/10'
                    }`}
                  >
                    {preset.label}{' '}
                    <span className="opacity-65 hidden md:inline">{displayRatio}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Orientation Toggle */}
          {(device === 'phone' || device === 'tablet') && (
            <button
              type="button"
              onClick={() => {
                releaseAllControls();
                setOrientation((o) => (o === 'landscape' ? 'portrait' : 'landscape'));
                setPortraitDismissed(false);
              }}
              className="min-h-[34px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              title="Повернуть экран устройства"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {orientation === 'landscape' ? 'Горизонтально' : 'Вертикально'}
              </span>
            </button>
          )}

          {/* Standard vs Mirrored Touch Control Layout Switcher */}
          {(device === 'phone' || device === 'tablet') && (
            <div className="flex items-center gap-0.5 rounded-xl bg-white/8 p-0.5 border border-white/10">
              <button
                type="button"
                onClick={() => applyControlLayout('standard-left-move')}
                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  controlLayout === 'standard-left-move'
                    ? 'bg-[#20B5A7]/90 text-white'
                    : 'text-white/70 hover:bg-white/10'
                }`}
                title="Стандарт мобильных игр: бег слева, прыжок и атака справа"
              >
                ← → слева
              </button>
              <button
                type="button"
                onClick={() => applyControlLayout('mirrored-left-attack')}
                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  controlLayout === 'mirrored-left-attack'
                    ? 'bg-[#F28C69]/90 text-white'
                    : 'text-white/70 hover:bg-white/10'
                }`}
                title="Альтернатива: атака слева, стрелки и прыжок справа"
              >
                ← → справа
              </button>
            </div>
          )}

          {/* Optional Prototype (No Design) vs Full Design live switcher */}
          {onTogglePrototypeMode && (
            <div
              data-testid="mockup-prototype-toggle"
              className="flex items-center gap-1 rounded-xl bg-white/15 p-1 border border-white/25 shadow-sm"
            >
              <button
                type="button"
                data-testid="mockup-toggle-stubs-btn"
                onClick={() => onTogglePrototypeMode(true)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  prototypeMode
                    ? 'bg-slate-100 text-slate-900 shadow-sm'
                    : 'text-white/80 hover:bg-white/10'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>Заглушки (без дизайна)</span>
              </button>
              <button
                type="button"
                data-testid="mockup-toggle-design-btn"
                onClick={() => onTogglePrototypeMode(false)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  !prototypeMode
                    ? 'bg-[#20B5A7] text-white shadow-sm'
                    : 'text-white/80 hover:bg-white/10'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Мой дизайн и звук</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-[#F3C54A]" />
            <span className="hidden sm:inline">Как играть</span>
            {guideOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] px-3.5 rounded-xl bg-[#F28C69] hover:bg-[#E17752] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
            >
              <Minimize2 className="w-4 h-4" />
              <span>Выйти из полного экрана</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Beginner Control Guide */}
      {guideOpen && (
        <div className="shrink-0 px-4 py-2.5 bg-[#152A33] border-b border-white/10 z-20">
          <div className="max-w-[1160px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-white/90">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 leading-relaxed">
              <span>
                <strong className="text-[#4EE1D2]">Как делают в настоящих мобильных играх:</strong>{' '}
                левый большой палец отвечает за <strong>движение ← →</strong> (можно нажимать или плавно водить пальцем), правый — за <strong>Прыжок ▲</strong> и <strong>Атаку</strong> дугой, как на геймпаде.
              </span>
              <span>
                <strong className="text-[#F3C54A]">Компьютер:</strong> A / D или ← / →, Пробел / ↑ — прыжок
                {hasAttack ? ', J / X / F — атака' : ''}, P — пауза.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              aria-label="Скрыть подсказку"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Stage Row (docked right task panel on md+ screens so device never shrinks vertically) */}
      <div className="flex-1 min-h-0 w-full flex flex-col md:flex-row overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#162C35_0%,#0B1519_75%)]">
      <div className="flex-1 min-h-0 min-w-0 flex flex-col items-center justify-center p-3 sm:p-4 gap-2 overflow-hidden">
        {device === 'desktop' ? (
          /* Desktop Mode — Inscribed 16:9 monitor viewport that always fits 100% on screen */
          <div
            ref={mockupContainerRef}
            className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden"
          >
            <div
              data-testid="realistic-desktop-mockup"
              style={desktopFrameStyle}
              className="relative rounded-2xl overflow-hidden bg-[#122026] border-[3px] border-[#3B4E56] shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
            >
              <PlayPreviewStage
                project={project}
                activeLevelIndex={activeLevelIndex}
                previewTarget={previewTarget}
                autoStartLevel={autoStartLevel}
                allowDebugToggles={false}
                defaultShowSafeZones={false}
                prototypeMode={prototypeMode}
                fillContainer={true}
                deviceMode="desktop"
                hideToolbarControls={true}
                hideBottomControls={true}
                suppressPortraitOverlay={true}
                standaloneFullscreen={false}
                onCloseFullscreen={onClose}
                onEngineSnapshot={handleEngineSnapshot}
                onLevelCompleted={onLevelCompleted}
                onLaunchPhaseChange={onLaunchPhaseChange}
                onControlsApiReady={(api) => {
                  controlsApiRef.current = api;
                }}
              />
            </div>
          </div>
        ) : (
          /* Realistic Fixed-Size Phone / Tablet Physical Mockup (scaled uniformly like Figma) */
          <div
            ref={mockupContainerRef}
            className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden"
          >
            <div
              style={{
                width: `${scaledOuterW}px`,
                height: `${scaledOuterH}px`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
            <div
              data-testid={device === 'tablet' ? 'realistic-tablet-mockup' : 'realistic-phone-mockup'}
              className={`relative flex items-center justify-center bg-gradient-to-b from-[#2A353B] via-[#1C2428] to-[#283238] shadow-[0_28px_80px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.22)] ${
                device === 'tablet'
                  ? 'rounded-[34px] p-4 border-[3px] border-[#4A5B63]'
                  : 'rounded-[42px] p-3 border-[3px] border-[#52656E]'
              }`}
              style={mockupFrameStyle}
            >
              {/* Physical Side Hardware Buttons on Phone */}
              {device === 'phone' && orientation === 'landscape' && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-[5px] left-[22%] w-10 h-[3px] rounded-t-sm bg-[#5A6D77]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-[5px] left-[33%] w-10 h-[3px] rounded-t-sm bg-[#5A6D77]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-[5px] left-[28%] w-14 h-[3px] rounded-b-sm bg-[#5A6D77]"
                  />
                </>
              )}
              {device === 'phone' && orientation === 'portrait' && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-[5px] top-[20%] w-[3px] h-9 rounded-l-sm bg-[#5A6D77]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-[5px] top-[31%] w-[3px] h-9 rounded-l-sm bg-[#5A6D77]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-[5px] top-[25%] w-[3px] h-14 rounded-r-sm bg-[#5A6D77]"
                  />
                </>
              )}

              {/* Edge-to-Edge Inner Screen Viewport */}
              <div
                className={`relative w-full h-full overflow-hidden bg-[#091318] ${
                  device === 'tablet' ? 'rounded-[22px]' : 'rounded-[32px]'
                }`}
              >
                {/* Dynamic Island / Punch-Hole Camera / Speaker Cutout */}
                {device === 'phone' && activePreset.cutout === 'island' && (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute z-50 bg-black flex items-center justify-end px-2 shadow-sm ${
                      orientation === 'landscape'
                        ? 'left-2.5 top-1/2 -translate-y-1/2 w-[18px] h-[64px] rounded-full flex-col py-2'
                        : 'top-2.5 left-1/2 -translate-x-1/2 h-[18px] w-[72px] rounded-full'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-[#192836] ring-1 ring-white/15" />
                  </div>
                )}
                {device === 'phone' && activePreset.cutout === 'punch' && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute z-50 w-3 h-3 rounded-full bg-black ring-1 ring-white/20 ${
                      orientation === 'landscape'
                        ? 'left-3 top-1/2 -translate-y-1/2'
                        : 'top-3 left-1/2 -translate-x-1/2'
                    }`}
                  />
                )}
                {device === 'phone' && activePreset.cutout === 'speaker' && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute z-50 bg-[#1B2428] rounded-full ${
                      orientation === 'landscape'
                        ? 'left-2 top-1/2 -translate-y-1/2 w-1 h-12'
                        : 'top-2 left-1/2 -translate-x-1/2 h-1 w-12'
                    }`}
                  />
                )}
                {device === 'tablet' && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute z-50 top-2 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-black/80 ring-1 ring-white/15"
                  />
                )}

                {/* Portrait Rotate Prompt Overlay inside the phone screen */}
                {showRotatePrompt ? (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center text-center p-6 gap-4 bg-[#101F26]">
                    <div className="w-16 h-16 rounded-2xl bg-[#20B5A7]/20 border border-[#20B5A7]/40 flex items-center justify-center">
                      <RotateCw className="w-8 h-8 text-[#4EE1D2]" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-base sm:text-lg font-extrabold text-white">
                        Поверни телефон боком, чтобы играть удобнее!
                      </h3>
                      <p className="text-xs text-white/75 leading-relaxed max-w-[240px] mx-auto">
                        В горизонтальном положении игра раскрывается во весь экран, а большие кнопки удобно лежат под пальцами.
                      </p>
                    </div>
                    <div className="flex flex-col w-full max-w-[240px] gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOrientation('landscape');
                          setPortraitDismissed(false);
                        }}
                        className="min-h-[42px] px-4 rounded-xl bg-[#20B5A7] hover:bg-[#19998D] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Повернуть горизонтально
                      </button>
                      <button
                        type="button"
                        onClick={() => setPortraitDismissed(true)}
                        className="min-h-[38px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 text-xs font-bold cursor-pointer"
                      >
                        Попробовать играть всё равно
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Full Edge-to-Edge Game Canvas inside the device screen */
                  <div className="absolute inset-0">
                    <PlayPreviewStage
                      project={project}
                      activeLevelIndex={activeLevelIndex}
                      previewTarget={previewTarget}
                      autoStartLevel={autoStartLevel}
                      allowDebugToggles={false}
                      defaultShowSafeZones={false}
                      prototypeMode={prototypeMode}
                      fillContainer={true}
                      deviceMode={device}
                      hideToolbarControls={true}
                      hideBottomControls={true}
                      suppressPortraitOverlay={true}
                      standaloneFullscreen={false}
                      onCloseFullscreen={onClose}
                      onEngineSnapshot={handleEngineSnapshot}
                      onLevelCompleted={onLevelCompleted}
                      onLaunchPhaseChange={onLaunchPhaseChange}
                      onControlsApiReady={(api) => {
                        controlsApiRef.current = api;
                      }}
                    />
                  </div>
                )}

                {/* Translucent Overlaid Mobile Game Controls (directly ON the bottom corners of the game!) */}
                {showTouchOverlay && (() => {
                  const disp = project.runnerGame?.display;
                  const btnScale =
                    disp?.touchButtonScale === 'compact'
                      ? 0.85
                      : disp?.touchButtonScale === 'large'
                        ? 1.18
                        : 1;
                  const baseOpacity =
                    disp?.touchButtonOpacity === 'light'
                      ? 0.62
                      : disp?.touchButtonOpacity === 'solid'
                        ? 1
                        : 0.85;
                  const effectiveOpacity = isPlayingMode ? baseOpacity : Math.max(0.5, baseOpacity * 0.8);
                  return (
                    <div
                      data-testid="mockup-touch-overlay"
                      style={{ opacity: effectiveOpacity }}
                      className={`pointer-events-none absolute inset-x-0 bottom-0 z-40 flex items-end justify-between transition-opacity duration-200 ${
                        orientation === 'landscape'
                          ? 'px-6 sm:px-9 pb-5 sm:pb-6'
                          : 'px-4 pb-7'
                      }`}
                    >
                      {controlLayout === 'standard-left-move' ? (
                        <>
                          {/* Left Thumb: Sliding D-pad (← / →) */}
                          <div
                            className="flex items-end origin-bottom-left transition-transform duration-150"
                            style={{ transform: `scale(${btnScale})` }}
                          >
                            {renderSlidingDpad()}
                          </div>
                          {/* Right Thumb: Curved Arcade Cluster (Attack up-left if hero has attack, Jump lower-right) */}
                          <div
                            className="flex items-end gap-2.5 sm:gap-3 origin-bottom-right transition-transform duration-150"
                            style={{ transform: `scale(${btnScale})` }}
                          >
                            {hasAttack && <div className="mb-4 sm:mb-5">{renderAttackButton()}</div>}
                            {renderJumpButton()}
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Mirrored Layout: Actions Left (Jump + Attack if hero has attack), D-pad Right */}
                          <div
                            className="flex items-end gap-2.5 sm:gap-3 origin-bottom-left transition-transform duration-150"
                            style={{ transform: `scale(${btnScale})` }}
                          >
                            {renderJumpButton()}
                            {hasAttack && <div className="mb-4 sm:mb-5">{renderAttackButton()}</div>}
                          </div>
                          <div
                            className="flex items-end origin-bottom-right transition-transform duration-150"
                            style={{ transform: `scale(${btnScale})` }}
                          >
                            {renderSlidingDpad()}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* Subtle Home Indicator Bar */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 z-50 h-1 w-24 rounded-full bg-white/40"
                />
              </div>
            </div>
            </div>
          </div>
        )}

        {/* Concise Status Caption Underneath */}
        <p className="shrink-0 text-[11px] text-white/70 text-center max-w-[780px] leading-snug">
          {onTogglePrototypeMode
            ? `Переключатель сверху меняет режим прямо во время игры: ${
                prototypeMode
                  ? 'сейчас показаны простые заглушки без спрайтов, интерфейса и звука.'
                  : 'сейчас включены твой дизайн, интерфейс, эффекты и звук!'
              }`
            : device === 'desktop'
              ? 'Режим «Компьютер». Переключи на «Телефон» или «Планшет» сверху, чтобы проверить реальный макет экрана и сенсорное управление.'
              : `${activePreset.label} (${screenW}×${screenH}, ${activePreset.ratioLabel}) · ${
                  orientation === 'landscape' ? 'горизонтально' : 'вертикально'
                } · ${
                  controlLayout === 'standard-left-move'
                    ? 'стандартная раскладка: ← → слева (можно водить пальцем), Атака и Прыжок справа'
                    : 'альтернативная раскладка: Атака слева, ← → и Прыжок справа'
                }${isRealTouch ? ' · обнаружен сенсорный экран' : ''}`}
        </p>
      </div>
      {taskPanel && (
        <aside
          data-testid="device-playtest-task-panel"
          className="shrink-0 w-full md:w-[270px] lg:w-[295px] xl:w-[310px] max-h-[34vh] md:max-h-full overflow-y-auto border-t md:border-t-0 md:border-l border-white/12 bg-[#0F1E24]/95 p-3.5 sm:p-4 backdrop-blur-md z-20"
        >
          {typeof taskPanel === 'function'
            ? taskPanel({ device, close: () => onClose?.() })
            : taskPanel}
        </aside>
      )}
      </div>
    </div>
  );
}
