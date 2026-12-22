import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lock,
  Minimize2,
  Monitor,
  Pause,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Swords,
  Tablet,
  X,
} from 'lucide-react';
import {
  MIN_TOUCH_TARGET_PX,
  getMinModalScaleForDevice,
  getMinStartButtonScaleForDevice,
  resolveEffectiveBackgroundFit,
  resolveEffectiveIntroLayoutForDevice,
  resolveEffectiveModalScaleForDevice,
  resolveEffectiveScreenBgScaleForDevice,
  resolveEffectiveStartScreenForDevice,
  resolveEffectiveTouchLayoutForDevice,
} from '../../data/lesson4Config';
import {
  LOGICAL_STAGE_HEIGHT,
  LOGICAL_STAGE_WIDTH,
  computeStartScreenZones,
  resolveButtonMetrics,
} from '../../engine/startScreenLayout';
import type {
  DeviceIntroOverride,
  DeviceStartScreenOverride,
  DeviceTouchOverride,
  GameIntroVerticalAlign,
  Lesson4ProgressState,
  Project,
  RunnerBackgroundFitMode,
} from '../../types/project';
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

type EditorScreenPhase = 'menu' | 'intro' | 'level' | 'pause';

const EDITOR_STAGE_ORDER: EditorScreenPhase[] = ['menu', 'intro', 'level', 'pause'];

const EDITOR_STAGE_LABELS: Record<EditorScreenPhase, string> = {
  menu: 'Старт',
  intro: 'Описание',
  level: 'Уровень',
  pause: 'Пауза',
};

const STAGE_CHECKLIST_ITEMS: Record<EditorScreenPhase, Array<{ id: string; label: string }>> = {
  menu: [
    { id: 'bg', label: 'Фон стартового экрана заполняет экран без пустых полос' },
    { id: 'titleBtn', label: 'Заголовок и кнопка старта не обрезаны и хорошо видны' },
  ],
  intro: [
    { id: 'introBg', label: 'Фон экрана описания настроен под размер экрана' },
    { id: 'introCard', label: 'Текст описания легко читается и стоит удобно' },
  ],
  level: [
    { id: 'world', label: 'Платформы, герой и верхний счёт видны полностью' },
    { id: 'controls', label: 'Кнопки управления лежат удобно и не закрывают героя' },
  ],
  pause: [
    { id: 'pauseRead', label: 'Окно паузы и подсказки читаются ровно и крупно' },
    { id: 'pauseButtons', label: `По кнопкам в паузе легко попасть (не меньше ${MIN_TOUCH_TARGET_PX}px)` },
  ],
};

function buildInitialStageChecks(
  preConfirmed: boolean,
  savedChecks?: Partial<Record<EditorScreenPhase, Record<string, boolean>>>,
): Record<EditorScreenPhase, Record<string, boolean>> {
  return {
    menu: { bg: preConfirmed || Boolean(savedChecks?.menu?.bg), titleBtn: preConfirmed || Boolean(savedChecks?.menu?.titleBtn) },
    intro: { introBg: preConfirmed || Boolean(savedChecks?.intro?.introBg), introCard: preConfirmed || Boolean(savedChecks?.intro?.introCard) },
    level: { world: preConfirmed || Boolean(savedChecks?.level?.world), controls: preConfirmed || Boolean(savedChecks?.level?.controls) },
    pause: { pauseRead: preConfirmed || Boolean(savedChecks?.pause?.pauseRead), pauseButtons: preConfirmed || Boolean(savedChecks?.pause?.pauseButtons) },
  };
}

interface DevicePlaytestFrameProps {
  project: Project;
  activeLevelIndex?: number;
  previewTarget?: 'menu' | 'level';
  autoStartLevel?: boolean;
  initialDevice?: PlaytestDeviceMode;
  initialOrientation?: PhoneOrientationMode;
  initialScreenPhase?: 'menu' | 'intro' | 'level' | 'pause';
  enableLayoutEditor?: boolean;
  sequentialDeviceLock?: boolean;
  confirmedDevices?: PlaytestDeviceMode[];
  deviceScreenChecks?: Lesson4ProgressState['deviceScreenChecks'];
  onUpdateStageCheck?: (
    device: PlaytestDeviceMode,
    phase: EditorScreenPhase,
    checkId: string,
    checked: boolean,
  ) => void;
  onConfirmDevice?: (device: PlaytestDeviceMode) => void;
  onUpdateProject?: (updater: (prev: Project) => Project) => void;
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
  initialScreenPhase,
  enableLayoutEditor = false,
  sequentialDeviceLock = false,
  confirmedDevices = [],
  deviceScreenChecks,
  onUpdateStageCheck,
  onConfirmDevice,
  onUpdateProject,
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
  const effectiveTouchLayout = resolveEffectiveTouchLayoutForDevice(
    project.runnerGame?.display,
    device,
  );
  const [controlLayout, setControlLayout] = useState<TouchControlLayout>(
    effectiveTouchLayout.touchMoveSide === 'right'
      ? 'mirrored-left-attack'
      : 'standard-left-move',
  );
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [activeDir, setActiveDir] = useState<'left' | 'right' | null>(null);
  const [jumpPressed, setJumpPressed] = useState(false);
  const [attackPressed, setAttackPressed] = useState(false);
  const [isPlayingMode, setIsPlayingMode] = useState(
    Boolean(autoStartLevel || initialScreenPhase === 'level'),
  );
  const [isRealTouch, setIsRealTouch] = useState(false);
  const [stageBounds, setStageBounds] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const initialPhaseVal: 'menu' | 'intro' | 'level' | 'pause' =
    initialScreenPhase ?? (previewTarget === 'level' || autoStartLevel ? 'level' : 'menu');
  const [screenPhase, setScreenPhase] = useState<'menu' | 'intro' | 'level' | 'pause'>(
    initialPhaseVal,
  );
  const [phaseCmd, setPhaseCmd] = useState<{
    phase: 'menu' | 'intro' | 'level' | 'pause';
    nonce: number;
  } | null>(() =>
    initialScreenPhase &&
    initialScreenPhase !== (previewTarget === 'level' || autoStartLevel ? 'level' : 'menu')
      ? { phase: initialScreenPhase, nonce: Date.now() }
      : null,
  );
  const [editScope, setEditScope] = useState<'device' | 'all'>('device');
  const [visitedPhases, setVisitedPhases] = useState<Set<'menu' | 'intro' | 'level' | 'pause'>>(
    () => new Set([initialPhaseVal]),
  );
  const [stageChecks, setStageChecks] = useState<Record<EditorScreenPhase, Record<string, boolean>>>(
    () => buildInitialStageChecks(confirmedDevices.includes(initialDevice), deviceScreenChecks?.[initialDevice]),
  );
  const [minLimitAlertTarget, setMinLimitAlertTarget] = useState<'startBtn' | 'modal' | null>(null);

  const controlsApiRef = useRef<PlayPreviewControlsApi | null>(null);
  const dpadZoneRef = useRef<HTMLDivElement>(null);
  const mockupContainerRef = useRef<HTMLDivElement>(null);
  const dpadPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);
  const attackPointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    const saved =
      effectiveTouchLayout.touchMoveSide === 'right'
        ? 'mirrored-left-attack'
        : 'standard-left-move';
    setControlLayout(saved);
  }, [effectiveTouchLayout.touchMoveSide]);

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
      if (snap.mode === 'paused') {
        setScreenPhase((prev) => (prev === 'level' ? 'pause' : prev));
        setVisitedPhases((prev) => (prev.has('pause') ? prev : new Set([...prev, 'pause'])));
      } else if (snap.mode === 'playing') {
        setScreenPhase((prev) => (prev === 'pause' ? 'level' : prev));
      }
      onEngineSnapshot?.(snap);
    },
    [onEngineSnapshot],
  );

  const handleStagePhaseChange = useCallback(
    (phase: 'menu' | 'intro' | 'level') => {
      const canAutoFollowPhase =
        !sequentialDeviceLock ||
        confirmedDevices.includes(device) ||
        EDITOR_STAGE_ORDER.slice(0, EDITOR_STAGE_ORDER.indexOf(phase)).every((prevPhase) =>
          STAGE_CHECKLIST_ITEMS[prevPhase].every((item) => Boolean(stageChecks[prevPhase]?.[item.id])),
        );
      if (canAutoFollowPhase) {
        setScreenPhase((prev) => (phase === 'level' && prev === 'pause' ? 'pause' : phase));
        setVisitedPhases((prev) => (prev.has(phase) ? prev : new Set([...prev, phase])));
      }
      onLaunchPhaseChange?.(phase);
    },
    [confirmedDevices, device, onLaunchPhaseChange, sequentialDeviceLock, stageChecks],
  );

  const switchScreenPhase = useCallback((phase: 'menu' | 'intro' | 'level' | 'pause') => {
    setScreenPhase(phase);
    setVisitedPhases((prev) => (prev.has(phase) ? prev : new Set([...prev, phase])));
    setMinLimitAlertTarget(null);
    setPhaseCmd({ phase, nonce: Date.now() + Math.random() });
  }, []);

  const selectDevice = useCallback(
    (nextDev: PlaytestDeviceMode, nextPhase?: 'menu' | 'intro' | 'level' | 'pause') => {
      releaseAllControls();
      setDevice(nextDev);
      setPortraitDismissed(false);
      setMinLimitAlertTarget(null);
      const alreadyDone = confirmedDevices.includes(nextDev);
      setStageChecks(buildInitialStageChecks(alreadyDone, deviceScreenChecks?.[nextDev]));
      if (nextPhase) {
        setVisitedPhases(new Set([nextPhase]));
        switchScreenPhase(nextPhase);
      } else {
        setVisitedPhases((prev) => new Set([screenPhase, ...prev]));
      }
      onDeviceChange?.(nextDev);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [confirmedDevices, deviceScreenChecks, onDeviceChange, screenPhase, switchScreenPhase],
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
    const nextSide = next === 'mirrored-left-attack' ? 'right' : 'left';
    if (editScope === 'device' && onUpdateProject && (device === 'phone' || device === 'tablet')) {
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...(prev.runnerGame.display || {}),
            deviceTouchOverrides: {
              ...(prev.runnerGame.display?.deviceTouchOverrides || {}),
              [device]: {
                ...(prev.runnerGame.display?.deviceTouchOverrides?.[device] || {}),
                touchMoveSide: nextSide,
              },
            },
          },
        },
      }));
    } else {
      onChangeTouchMoveSide?.(nextSide);
    }
  };

  const deviceLabel =
    device === 'desktop' ? 'Компьютер' : device === 'tablet' ? 'Планшет' : 'Телефон';
  const showEditorPanel = Boolean(enableLayoutEditor && onUpdateProject);

  const updateStartScreenLayout = (
    updater: (
      base: Project['runnerGame']['startScreen'],
      curOv: DeviceStartScreenOverride,
    ) => { startPatch?: Partial<Project['runnerGame']['startScreen']>; ovPatch?: Partial<DeviceStartScreenOverride> },
  ) => {
    if (!onUpdateProject) return;
    onUpdateProject((prev) => {
      const base = prev.runnerGame.startScreen;
      const curOv = prev.runnerGame.display?.deviceStartScreenOverrides?.[device] || {};
      const res = updater(base, curOv);
      if (editScope === 'all') {
        const cleanOverrides = { ...(prev.runnerGame.display?.deviceStartScreenOverrides || {}) };
        delete cleanOverrides[device];
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            startScreen: {
              ...base,
              ...(res.startPatch || {}),
            },
            ...(prev.runnerGame.display
              ? {
                  display: {
                    ...prev.runnerGame.display,
                    deviceStartScreenOverrides: cleanOverrides,
                  },
                }
              : {}),
          },
        };
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...(prev.runnerGame.display || {}),
            deviceStartScreenOverrides: {
              ...(prev.runnerGame.display?.deviceStartScreenOverrides || {}),
              [device]: {
                ...curOv,
                ...(res.ovPatch || {}),
              },
            },
          },
        },
      };
    });
  };

  const resetStartScreenForScope = () => {
    if (!onUpdateProject) return;
    onUpdateProject((prev) => {
      if (editScope === 'all') {
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            startScreen: {
              ...prev.runnerGame.startScreen,
              titleScale: 1,
              buttonScale: 1,
              heroScale: 1,
              titlePos: undefined,
              buttonPos: undefined,
              subtitlePos: undefined,
            },
            ...(prev.runnerGame.display
              ? {
                  display: {
                    ...prev.runnerGame.display,
                    deviceStartScreenOverrides: {},
                  },
                }
              : {}),
          },
        };
      }
      const nextOv = { ...(prev.runnerGame.display?.deviceStartScreenOverrides || {}) };
      delete nextOv[device];
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...(prev.runnerGame.display || {}),
            deviceStartScreenOverrides: nextOv,
          },
        },
      };
    });
  };

  const updateIntroLayout = (patch: Partial<DeviceIntroOverride>) => {
    if (!onUpdateProject) return;
    onUpdateProject((prev) => {
      const prevIntro = prev.runnerGame.introStory;
      if (editScope === 'all') {
        const nextOv = { ...(prev.runnerGame.display?.deviceIntroOverrides || {}) };
        delete nextOv[device];
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            ...(prevIntro
              ? {
                  introStory: {
                    ...prevIntro,
                    ...patch,
                  },
                }
              : {}),
            ...(prev.runnerGame.display
              ? {
                  display: {
                    ...prev.runnerGame.display,
                    deviceIntroOverrides: nextOv,
                  },
                }
              : {}),
          },
        };
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...(prev.runnerGame.display || {}),
            deviceIntroOverrides: {
              ...(prev.runnerGame.display?.deviceIntroOverrides || {}),
              [device]: {
                ...(prev.runnerGame.display?.deviceIntroOverrides?.[device] || {}),
                ...patch,
              },
            },
          },
        },
      };
    });
  };

  const resetIntroForScope = () => {
    if (!onUpdateProject) return;
    onUpdateProject((prev) => {
      if (editScope === 'all') {
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            ...(prev.runnerGame.introStory
              ? {
                  introStory: {
                    ...prev.runnerGame.introStory,
                    panelPosition: 'center',
                    panelVerticalAlign: 'bottom',
                    panelOffsetY: 0,
                    panelScale: 1,
                  },
                }
              : {}),
            ...(prev.runnerGame.display
              ? {
                  display: {
                    ...prev.runnerGame.display,
                    deviceIntroOverrides: {},
                  },
                }
              : {}),
          },
        };
      }
      const nextOv = { ...(prev.runnerGame.display?.deviceIntroOverrides || {}) };
      delete nextOv[device];
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...(prev.runnerGame.display || {}),
            deviceIntroOverrides: nextOv,
          },
        },
      };
    });
  };

  const updateTouchLayout = (patch: Partial<DeviceTouchOverride>) => {
    if (!onUpdateProject) return;
    onUpdateProject((prev) => {
      const disp = prev.runnerGame.display || {};
      if (editScope === 'all') {
        const nextOv = { ...(disp.deviceTouchOverrides || {}) };
        delete nextOv[device];
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            display: {
              ...disp,
              ...(patch.touchMoveSide ? { touchMoveSide: patch.touchMoveSide } : {}),
              ...(patch.touchButtonScale ? { touchButtonScale: patch.touchButtonScale } : {}),
              deviceTouchOverrides: {
                ...nextOv,
                ...(typeof patch.touchButtonBottomPx === 'number' || typeof patch.touchButtonSidePx === 'number'
                  ? {
                      phone: {
                        ...(nextOv.phone || {}),
                        ...(typeof patch.touchButtonBottomPx === 'number'
                          ? { touchButtonBottomPx: patch.touchButtonBottomPx }
                          : {}),
                        ...(typeof patch.touchButtonSidePx === 'number'
                          ? { touchButtonSidePx: patch.touchButtonSidePx }
                          : {}),
                      },
                      tablet: {
                        ...(nextOv.tablet || {}),
                        ...(typeof patch.touchButtonBottomPx === 'number'
                          ? { touchButtonBottomPx: patch.touchButtonBottomPx }
                          : {}),
                        ...(typeof patch.touchButtonSidePx === 'number'
                          ? { touchButtonSidePx: patch.touchButtonSidePx }
                          : {}),
                      },
                    }
                  : {}),
              },
            },
          },
        };
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...disp,
            deviceTouchOverrides: {
              ...(disp.deviceTouchOverrides || {}),
              [device]: {
                ...(disp.deviceTouchOverrides?.[device] || {}),
                ...patch,
              },
            },
          },
        },
      };
    });
  };

  const updateBackgroundFitMode = (mode: RunnerBackgroundFitMode) => {
    if (!onUpdateProject) return;
    const startFit = mode === 'soft-margin' ? 'ambient-fill' : 'cover-fill';
    onUpdateProject((prev) => {
      const disp = prev.runnerGame.display || {};
      if (editScope === 'all') {
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            display: {
              ...disp,
              backgroundFit: mode,
              startScreenFit: startFit,
              deviceBackgroundScope: 'all',
            },
          },
        };
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...disp,
            deviceBackgroundScope: 'per-device',
            deviceBackgroundFits: {
              ...(disp.deviceBackgroundFits || {}),
              [device]: mode,
            },
            ...(device === 'desktop' ? { backgroundFit: mode, startScreenFit: startFit } : {}),
          },
        },
      };
    });
  };

  const updateScreenBgScale = (screenKey: 'menu' | 'intro' | 'level', nextScaleRaw: number) => {
    if (!onUpdateProject) return;
    const nextScale = Number(Math.max(0.75, Math.min(1.4, nextScaleRaw)).toFixed(2));
    const scalarField =
      screenKey === 'intro'
        ? 'introBackgroundScale'
        : screenKey === 'level'
          ? 'levelBackgroundScale'
          : 'backgroundScale';
    const mapField =
      screenKey === 'intro'
        ? 'deviceIntroBgScales'
        : screenKey === 'level'
          ? 'deviceLevelBgScales'
          : 'deviceBackgroundScales';
    onUpdateProject((prev) => {
      const disp = prev.runnerGame.display || {};
      if (editScope === 'all') {
        const cleanMap = { ...(disp[mapField] || {}) };
        delete cleanMap[device];
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            display: {
              ...disp,
              [scalarField]: nextScale,
              [mapField]: cleanMap,
            },
          },
        };
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...disp,
            [mapField]: {
              ...(disp[mapField] || {}),
              [device]: nextScale,
            },
          },
        },
      };
    });
  };

  const updateModalScale = (nextScaleRaw: number) => {
    if (!onUpdateProject) return;
    const nextScale = Number(Math.max(0.85, Math.min(1.35, nextScaleRaw)).toFixed(2));
    onUpdateProject((prev) => {
      const disp = prev.runnerGame.display || {};
      if (editScope === 'all') {
        const cleanMap = { ...(disp.deviceModalScales || {}) };
        delete cleanMap[device];
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            display: {
              ...disp,
              modalScale: nextScale,
              deviceModalScales: cleanMap,
            },
          },
        };
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...disp,
            deviceModalScales: {
              ...(disp.deviceModalScales || {}),
              [device]: nextScale,
            },
          },
        },
      };
    });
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
        className={`w-[50px] h-[50px] sm:w-14 sm:h-14 rounded-full flex items-center justify-center border transition-all ${
          activeDir === 'left'
            ? 'bg-[#20B5A7]/85 border-white text-white scale-95 shadow-[0_0_16px_rgba(32,181,167,0.7)]'
            : 'bg-white/18 border-white/30 text-white/95'
        }`}
      >
        <ArrowLeft className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.6]" />
      </div>
      <div
        className={`w-[50px] h-[50px] sm:w-14 sm:h-14 rounded-full flex items-center justify-center border transition-all ${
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

          {/* Device Mode Switcher (in strict sequence Desktop -> Tablet -> Phone when sequentialDeviceLock is active) */}
          <div className="flex items-center gap-0.5 rounded-xl bg-white/10 p-0.5">
            {([
              { id: 'desktop' as const, label: 'Компьютер', icon: Monitor },
              { id: 'tablet' as const, label: 'Планшет', icon: Tablet },
              { id: 'phone' as const, label: 'Телефон', icon: Smartphone },
            ]).map((item) => {
              const Icon = item.icon;
              const isDone = confirmedDevices.includes(item.id);
              const isLocked =
                Boolean(sequentialDeviceLock) &&
                !isDone &&
                ((item.id === 'tablet' && !confirmedDevices.includes('desktop')) ||
                  (item.id === 'phone' && !confirmedDevices.includes('tablet')));
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`mockup-device-tab-${item.id}`}
                  disabled={isLocked}
                  title={isLocked ? 'Сначала проверь и подтверди предыдущий экран' : item.label}
                  onClick={() => selectDevice(item.id)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    isLocked
                      ? 'text-white/35 cursor-not-allowed'
                      : device === item.id
                        ? 'bg-[#20B5A7] text-white cursor-pointer'
                        : 'text-white/80 hover:bg-white/10 cursor-pointer'
                  }`}
                >
                  {isLocked ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">{item.label}</span>
                  {isDone && <CheckCircle2 className="w-3 h-3 text-[#8BF4E9]" />}
                </button>
              );
            })}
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
                previewPhaseCommand={phaseCmd}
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
                onLaunchPhaseChange={handleStagePhaseChange}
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
                      previewPhaseCommand={phaseCmd}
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
                      onLaunchPhaseChange={handleStagePhaseChange}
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
                    effectiveTouchLayout.touchButtonScale === 'compact'
                      ? 0.92
                      : effectiveTouchLayout.touchButtonScale === 'large'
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
                      style={{
                        opacity: effectiveOpacity,
                        paddingLeft: `${effectiveTouchLayout.touchButtonSidePx}px`,
                        paddingRight: `${effectiveTouchLayout.touchButtonSidePx}px`,
                        paddingBottom: `${effectiveTouchLayout.touchButtonBottomPx}px`,
                      }}
                      className="pointer-events-none absolute inset-x-0 bottom-0 z-40 flex items-end justify-between transition-all duration-150"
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
      {(taskPanel || showEditorPanel) && (() => {
        const effectiveStart = resolveEffectiveStartScreenForDevice(
          project.runnerGame.startScreen,
          project.runnerGame.display,
          device,
        );
        const startOv = project.runnerGame.display?.deviceStartScreenOverrides?.[device] || {};
        const zones = computeStartScreenZones(effectiveStart);
        const startMetricsAt1 = resolveButtonMetrics({ ...effectiveStart, buttonScale: 1 });
        const startMetricsEffective = resolveButtonMetrics(effectiveStart);
        const effectiveIntro = resolveEffectiveIntroLayoutForDevice(project, device);
        const effectiveFit = resolveEffectiveBackgroundFit(project.runnerGame.display, device);
        const menuBgScale = resolveEffectiveScreenBgScaleForDevice(project.runnerGame.display, device, 'menu');
        const introBgScale = resolveEffectiveScreenBgScaleForDevice(project.runnerGame.display, device, 'intro');
        const levelBgScale = resolveEffectiveScreenBgScaleForDevice(project.runnerGame.display, device, 'level');
        const effectiveModalScale = resolveEffectiveModalScaleForDevice(project.runnerGame.display, device);
        const isDeviceConfirmed = confirmedDevices.includes(device);
        const hasArtworkOverlay = Boolean(project.runnerGame.startScreen.startScreenArtworkRef);

        // Foreground world, platforms, HUD, Start UI, Intro Card & Pause Modal ALWAYS use strict contain 16:9 scale
        const approxStageScale = (() => {
          if (device === 'desktop') return 1;
          const marginFactor = effectiveFit === 'soft-margin' ? 0.96 : 1;
          const fitW = Math.min(screenW * marginFactor, screenH * marginFactor * (16 / 9));
          return fitW / LOGICAL_STAGE_WIDTH;
        })();

        const startBtnMinScale = getMinStartButtonScaleForDevice(
          startMetricsAt1.estimatedHeight,
          device,
          approxStageScale,
        );
        const startBtnRealPx = Math.round(startMetricsEffective.estimatedHeight * approxStageScale);

        const modalMinScale = getMinModalScaleForDevice(device, approxStageScale);
        const modalBtnLogicalH = Math.max(42, Math.round(44 * effectiveModalScale));
        const modalBtnRealPx = Math.round(modalBtnLogicalH * approxStageScale);

        const touchScaleFactor =
          effectiveTouchLayout.touchButtonScale === 'compact'
            ? 0.92
            : effectiveTouchLayout.touchButtonScale === 'large'
              ? 1.18
              : 1;
        const dpadRealPx = Math.round(50 * touchScaleFactor);
        const jumpRealPx = Math.round(64 * touchScaleFactor);

        const isStageChecklistDone = (phase: EditorScreenPhase) =>
          isDeviceConfirmed ||
          STAGE_CHECKLIST_ITEMS[phase].every((item) => Boolean(stageChecks[phase]?.[item.id]));

        const isStageUnlocked = (phase: EditorScreenPhase) => {
          if (!sequentialDeviceLock || isDeviceConfirmed) return true;
          const idx = EDITOR_STAGE_ORDER.indexOf(phase);
          for (let i = 0; i < idx; i += 1) {
            if (!isStageChecklistDone(EDITOR_STAGE_ORDER[i])) return false;
          }
          return true;
        };

        const completedStageCount = EDITOR_STAGE_ORDER.filter(isStageChecklistDone).length;
        const allStagesReady = completedStageCount === EDITOR_STAGE_ORDER.length;

        const nextSequentialDevice: PlaytestDeviceMode | null =
          device === 'desktop' ? 'tablet' : device === 'tablet' ? 'phone' : null;
        const nextDeviceLabel =
          nextSequentialDevice === 'tablet'
            ? 'Планшет'
            : nextSequentialDevice === 'phone'
              ? 'Телефон'
              : null;

        const handleConfirmAndAdvance = () => {
          if (!onConfirmDevice) return;
          onConfirmDevice(device);
          if (sequentialDeviceLock && nextSequentialDevice) {
            selectDevice(nextSequentialDevice, 'menu');
          } else if (sequentialDeviceLock && device === 'phone') {
            onClose?.();
          }
        };

        const renderBackgroundScaleControls = (screenKey: 'menu' | 'intro' | 'level') => {
          const curBgScale =
            screenKey === 'intro'
              ? introBgScale
              : screenKey === 'level'
                ? levelBgScale
                : menuBgScale;
          const cardTitle =
            screenKey === 'intro'
              ? 'Фон экрана описания'
              : screenKey === 'level'
                ? 'Фон уровня'
                : 'Фон стартового экрана';
          return (
            <div className="rounded-xl bg-white/6 border border-white/10 p-2.5 space-y-2" data-testid="editor-bg-scale-card">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-white">{cardTitle}</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-[#7AE4D9] tabular-nums">
                    {Math.round(curBgScale * 100)}%
                  </span>
                  {curBgScale !== 1 && (
                    <button
                      type="button"
                      onClick={() => updateScreenBgScale(screenKey, 1)}
                      className="text-[10px] font-bold text-white/70 hover:text-white underline cursor-pointer"
                    >
                      100%
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="editor-bgfit-cover"
                  onClick={() => updateBackgroundFitMode('cover-bleed')}
                  className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold cursor-pointer ${
                    effectiveFit === 'cover-bleed' ? 'bg-[#20B5A7] text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  Заполнить экран
                </button>
                <button
                  type="button"
                  data-testid="editor-bgfit-soft"
                  onClick={() => updateBackgroundFitMode('soft-margin')}
                  className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold cursor-pointer ${
                    effectiveFit === 'soft-margin' ? 'bg-[#20B5A7] text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  Вся рамка 16:9
                </button>
              </div>
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="editor-bg-scale-dec"
                    onClick={() => updateScreenBgScale(screenKey, curBgScale - 0.05)}
                    className="px-2.5 min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 font-extrabold cursor-pointer"
                    title="Уменьшить только картинку фона"
                  >
                    −
                  </button>
                  <input
                    type="range"
                    aria-label="Масштаб только фоновой картинки"
                    data-testid="editor-bg-scale-slider"
                    min={75}
                    max={140}
                    step={5}
                    value={Math.round(curBgScale * 100)}
                    onChange={(e) => updateScreenBgScale(screenKey, Number(e.target.value) / 100)}
                    className="flex-1 accent-[#20B5A7] cursor-pointer"
                  />
                  <button
                    type="button"
                    data-testid="editor-bg-scale-inc"
                    onClick={() => updateScreenBgScale(screenKey, curBgScale + 0.05)}
                    className="px-2.5 min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 font-extrabold cursor-pointer"
                    title="Увеличить только картинку фона"
                  >
                    +
                  </button>
                </div>
                <p className="text-[10px] text-white/65 leading-snug">
                  Меняется только размер картинки фона — герой, платформы, текст и кнопки не сдвигаются.
                </p>
              </div>
            </div>
          );
        };

        const moveTitle = (dx: number, dy: number) =>
          updateStartScreenLayout((base, curOv) => {
            if (editScope === 'all') {
              const curX = base.titlePos ? base.titlePos.x * LOGICAL_STAGE_WIDTH : zones.titleX;
              const curY = base.titlePos ? base.titlePos.y * LOGICAL_STAGE_HEIGHT : zones.titleY;
              return {
                startPatch: {
                  titlePos: {
                    x: Number(Math.max(0.1, Math.min(0.9, (curX + dx) / LOGICAL_STAGE_WIDTH)).toFixed(4)),
                    y: Number(Math.max(0.1, Math.min(0.88, (curY + dy) / LOGICAL_STAGE_HEIGHT)).toFixed(4)),
                  },
                },
              };
            }
            return {
              ovPatch: {
                titleOffsetX: Math.max(-220, Math.min(220, (curOv.titleOffsetX || 0) + dx)),
                titleOffsetY: Math.max(-160, Math.min(160, (curOv.titleOffsetY || 0) + dy)),
              },
            };
          });

        const moveStartBtn = (dx: number, dy: number) =>
          updateStartScreenLayout((base, curOv) => {
            if (editScope === 'all') {
              const curX = base.buttonPos ? base.buttonPos.x * LOGICAL_STAGE_WIDTH : zones.buttonCenterX;
              const curY = base.buttonPos ? base.buttonPos.y * LOGICAL_STAGE_HEIGHT : zones.buttonCenterY;
              return {
                startPatch: {
                  buttonPos: {
                    x: Number(Math.max(0.12, Math.min(0.88, (curX + dx) / LOGICAL_STAGE_WIDTH)).toFixed(4)),
                    y: Number(Math.max(0.14, Math.min(0.88, (curY + dy) / LOGICAL_STAGE_HEIGHT)).toFixed(4)),
                  },
                },
              };
            }
            return {
              ovPatch: {
                buttonOffsetX: Math.max(-260, Math.min(260, (curOv.buttonOffsetX || 0) + dx)),
                buttonOffsetY: Math.max(-180, Math.min(180, (curOv.buttonOffsetY || 0) + dy)),
              },
            };
          });

        const centerStartBtn = () =>
          updateStartScreenLayout((base) => {
            if (editScope === 'all') {
              return {
                startPatch: {
                  buttonPos: {
                    x: 0.5,
                    y: base.buttonPos?.y ?? Number((zones.buttonCenterY / LOGICAL_STAGE_HEIGHT).toFixed(4)),
                  },
                },
              };
            }
            const baseBx = base.buttonPos ? base.buttonPos.x * LOGICAL_STAGE_WIDTH : zones.buttonCenterX;
            return {
              ovPatch: {
                buttonOffsetX: Math.round(LOGICAL_STAGE_WIDTH / 2 - baseBx),
              },
            };
          });

        const phaseHintText =
          screenPhase === 'menu'
            ? 'Проверь заголовок и кнопку старта — чтобы на этом экране ничего не обрезалось.'
            : screenPhase === 'intro'
              ? 'Проверь блок описания — подними выше или уменьши, если закрывает фон.'
              : screenPhase === 'pause'
                ? 'Проверь окно паузы: кнопки должны быть крупными (от 44px), чтобы игрок легко попадал.'
                : device === 'desktop'
                  ? 'Проверь уровень на широком экране — видны ли герой и счёт сверху.'
                  : 'Настрой только фон (герой, платформы и кнопки остаются одного размера) и сенсорные кнопки так, чтобы пальцу было удобно.';

        return (
          <aside
            data-testid="device-playtest-task-panel"
            className="shrink-0 w-full md:w-[305px] lg:w-[330px] xl:w-[345px] max-h-[42vh] md:max-h-full overflow-y-auto border-t md:border-t-0 md:border-l border-white/12 bg-[#0F1E24]/95 p-3.5 sm:p-4 backdrop-blur-md z-20 space-y-3"
          >
            {taskPanel && (
              <div>
                {typeof taskPanel === 'function'
                  ? taskPanel({ device, close: () => onClose?.() })
                  : taskPanel}
              </div>
            )}

            {showEditorPanel && (
              <div data-testid="device-layout-mini-editor" className="space-y-3 text-xs">
                {/* 4 Screen Tabs: Старт · Описание · Уровень · Пауза */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#7AE4D9] inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Экраны игры</span>
                    </span>
                    <span className="text-[10px] font-bold text-white/75">{deviceLabel}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/8 p-1 border border-white/10">
                    {EDITOR_STAGE_ORDER.map((tabId, tabIdx) => {
                      const done = isStageChecklistDone(tabId);
                      const unlocked = isStageUnlocked(tabId);
                      return (
                        <button
                          key={tabId}
                          type="button"
                          data-testid={`mockup-screen-tab-${tabId}`}
                          disabled={!unlocked}
                          title={!unlocked ? 'Сначала отметь чек-лист предыдущего экрана' : EDITOR_STAGE_LABELS[tabId]}
                          onClick={() => switchScreenPhase(tabId)}
                          className={`min-h-[30px] px-1 rounded-lg text-[10px] font-extrabold transition-colors inline-flex items-center justify-center gap-0.5 ${
                            !unlocked
                              ? 'text-white/30 bg-white/[0.03] cursor-not-allowed'
                              : screenPhase === tabId
                                ? 'bg-[#20B5A7] text-white shadow-sm cursor-pointer'
                                : done
                                  ? 'bg-[#20B5A7]/20 text-[#9CF2E8] hover:bg-[#20B5A7]/30 cursor-pointer'
                                  : 'text-white/75 hover:bg-white/10 cursor-pointer'
                          }`}
                        >
                          {!unlocked && <Lock className="w-2.5 h-2.5 shrink-0" />}
                          <span>
                            {tabIdx + 1}.{EDITOR_STAGE_LABELS[tabId]}
                          </span>
                          {done && screenPhase !== tabId && (
                            <span className="text-[9px] text-[#7AE4D9]">✓</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#BEEAE5] bg-[#16313B] border border-[#20B5A7]/30 rounded-lg px-2.5 py-1.5 leading-snug">
                    {phaseHintText}
                  </p>
                </div>

                {/* Edit Scope Switcher */}
                <div className="rounded-xl bg-white/6 border border-white/10 p-2 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/65">
                    Куда применять правки?
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      data-testid="editor-scope-device"
                      onClick={() => setEditScope('device')}
                      className={`min-h-[28px] px-2 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                        editScope === 'device'
                          ? 'bg-white text-[#112026]'
                          : 'bg-white/8 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      Только {deviceLabel}
                    </button>
                    <button
                      type="button"
                      data-testid="editor-scope-all"
                      onClick={() => setEditScope('all')}
                      className={`min-h-[28px] px-2 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                        editScope === 'all'
                          ? 'bg-white text-[#112026]'
                          : 'bg-white/8 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      Для всех экранов
                    </button>
                  </div>
                </div>

                {/* Menu Start Screen Editor Controls */}
                {screenPhase === 'menu' && (
                  <div className="space-y-2.5" data-testid="editor-controls-menu">
                    <div className="rounded-xl bg-white/6 border border-white/10 p-2.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-white">Заголовок игры</span>
                        <span className="text-[10px] text-white/60">
                          {Math.round((effectiveStart.titleScale || 1) * 100)}%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateStartScreenLayout((base, cur) => {
                              const nextVal = Math.max(0.7, Number(((cur.titleScale ?? base.titleScale ?? 1) - 0.08).toFixed(2)));
                              return { startPatch: { titleScale: nextVal }, ovPatch: { titleScale: nextVal } };
                            })
                          }
                          className="min-h-[30px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                        >
                          Меньше −
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateStartScreenLayout((base, cur) => {
                              const nextVal = Math.min(1.35, Number(((cur.titleScale ?? base.titleScale ?? 1) + 0.08).toFixed(2)));
                              return { startPatch: { titleScale: nextVal }, ovPatch: { titleScale: nextVal } };
                            })
                          }
                          className="min-h-[30px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                        >
                          Больше +
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { id: 'left' as const, icon: AlignLeft, lbl: 'Лево' },
                          { id: 'center' as const, icon: AlignCenter, lbl: 'Центр' },
                          { id: 'right' as const, icon: AlignRight, lbl: 'Право' },
                        ].map((a) => {
                          const Icon = a.icon;
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() =>
                                updateStartScreenLayout(() => ({
                                  startPatch: { titleAlign: a.id },
                                  ovPatch: { titleAlign: a.id },
                                }))
                              }
                              className={`min-h-[28px] rounded-lg text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                                zones.titleAlign === a.id
                                  ? 'bg-[#20B5A7] text-white'
                                  : 'bg-white/10 text-white/80 hover:bg-white/20'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              <span>{a.lbl}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        <button type="button" onClick={() => moveTitle(-14, 0)} className="min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer" title="Заголовок левее"><ArrowLeft className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => moveTitle(0, -14)} className="min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer" title="Заголовок выше"><ArrowUp className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => moveTitle(0, 14)} className="min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer" title="Заголовок ниже"><ArrowDown className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => moveTitle(14, 0)} className="min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer" title="Заголовок правее"><ArrowRight className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/6 border border-white/10 p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-white">Кнопка старта</span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-bold tabular-nums ${
                              startBtnRealPx >= MIN_TOUCH_TARGET_PX || device === 'desktop'
                                ? 'text-[#7AE4D9]'
                                : 'text-[#F3C54A]'
                            }`}
                          >
                            {startBtnRealPx}px
                          </span>
                          <button
                            type="button"
                            onClick={centerStartBtn}
                            className="text-[10px] font-bold text-[#7AE4D9] hover:underline cursor-pointer"
                          >
                            По центру
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          data-testid="startbtn-scale-dec"
                          onClick={() => {
                            const curScale = startOv.buttonScale ?? effectiveStart.buttonScale ?? 1;
                            const candidate = Number((curScale - 0.08).toFixed(2));
                            if (candidate < startBtnMinScale) {
                              setMinLimitAlertTarget('startBtn');
                              updateStartScreenLayout(() => ({
                                startPatch: { buttonScale: startBtnMinScale },
                                ovPatch: { buttonScale: startBtnMinScale },
                              }));
                              return;
                            }
                            setMinLimitAlertTarget(null);
                            updateStartScreenLayout(() => ({
                              startPatch: { buttonScale: candidate },
                              ovPatch: { buttonScale: candidate },
                            }));
                          }}
                          className="min-h-[30px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                        >
                          Меньше −
                        </button>
                        <button
                          type="button"
                          data-testid="startbtn-scale-inc"
                          onClick={() => {
                            setMinLimitAlertTarget(null);
                            updateStartScreenLayout((base, cur) => {
                              const nextVal = Math.min(1.35, Number(((cur.buttonScale ?? base.buttonScale ?? 1) + 0.08).toFixed(2)));
                              return { startPatch: { buttonScale: nextVal }, ovPatch: { buttonScale: nextVal } };
                            });
                          }}
                          className="min-h-[30px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                        >
                          Больше +
                        </button>
                      </div>
                      {minLimitAlertTarget === 'startBtn' && (device === 'phone' || device === 'tablet') && (
                        <div
                          data-testid="startbtn-min-size-warning"
                          className="rounded-lg bg-[#FFF3CD]/15 border border-[#F3C54A]/60 px-2 py-1.5 text-[10px] text-[#FFE59A] font-semibold flex items-start gap-1.5 leading-snug"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#F3C54A] mt-0.5" />
                          <span>
                            Критический минимум {MIN_TOUCH_TARGET_PX}px: меньше делать нельзя, иначе палец игрока не попадёт по кнопке старта.
                          </span>
                        </div>
                      )}
                      <div className="grid grid-cols-4 gap-1">
                        <button type="button" data-testid="nudge-startbtn-left" onClick={() => moveStartBtn(-14, 0)} className="min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer" title="Кнопку левее"><ArrowLeft className="w-3.5 h-3.5" /></button>
                        <button type="button" data-testid="nudge-startbtn-up" onClick={() => moveStartBtn(0, -14)} className="min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer" title="Кнопку выше"><ArrowUp className="w-3.5 h-3.5" /></button>
                        <button type="button" data-testid="nudge-startbtn-down" onClick={() => moveStartBtn(0, 14)} className="min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer" title="Кнопку ниже"><ArrowDown className="w-3.5 h-3.5" /></button>
                        <button type="button" data-testid="nudge-startbtn-right" onClick={() => moveStartBtn(14, 0)} className="min-h-[28px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer" title="Кнопку правее"><ArrowRight className="w-3.5 h-3.5" /></button>
                      </div>
                      {!hasArtworkOverlay && (
                        <div className="pt-1 flex items-center justify-between gap-1.5 border-t border-white/10">
                          <span className="text-[11px] font-bold text-white/85">Герой:</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateStartScreenLayout((base, cur) => {
                                  const nextVal = Math.max(0.7, Number(((cur.heroScale ?? base.heroScale ?? 1) - 0.08).toFixed(2)));
                                  return { startPatch: { heroScale: nextVal }, ovPatch: { heroScale: nextVal } };
                                })
                              }
                              className="px-2.5 min-h-[26px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                            >
                              −
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateStartScreenLayout((base, cur) => {
                                  const nextVal = Math.min(1.35, Number(((cur.heroScale ?? base.heroScale ?? 1) + 0.08).toFixed(2)));
                                  return { startPatch: { heroScale: nextVal }, ovPatch: { heroScale: nextVal } };
                                })
                              }
                              className="px-2.5 min-h-[26px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {renderBackgroundScaleControls('menu')}

                    {(Object.keys(startOv).length > 0 || editScope === 'all') && (
                      <button
                        type="button"
                        onClick={resetStartScreenForScope}
                        className="w-full min-h-[30px] rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-bold text-white/80 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Сбросить правки заставки</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Intro Story Overlay Mini Editor Controls */}
                {screenPhase === 'intro' && (
                  <div className="space-y-2.5" data-testid="editor-controls-intro">
                    <div className="rounded-xl bg-white/6 border border-white/10 p-2.5 space-y-2.5">
                      <div>
                        <div className="font-extrabold text-white">Где стоит описание?</div>
                        <p className="text-[11px] text-white/65 mt-0.5 leading-snug">
                          Если блок упал слишком низко или мешает картинке — подними его в центр или выше.
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { id: 'bottom' as GameIntroVerticalAlign, label: 'Снизу' },
                          { id: 'center' as GameIntroVerticalAlign, label: 'По центру' },
                          { id: 'top' as GameIntroVerticalAlign, label: 'Выше' },
                        ].map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            data-testid={`intro-valign-${pos.id}`}
                            onClick={() => updateIntroLayout({ panelVerticalAlign: pos.id, panelOffsetY: 0 })}
                            className={`min-h-[30px] rounded-lg text-[11px] font-extrabold cursor-pointer ${
                              effectiveIntro.panelVerticalAlign === pos.id
                                ? 'bg-[#20B5A7] text-white'
                                : 'bg-white/10 text-white/80 hover:bg-white/20'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          data-testid="intro-nudge-up"
                          onClick={() =>
                            updateIntroLayout({
                              panelOffsetY: Math.max(-160, effectiveIntro.panelOffsetY - 14),
                            })
                          }
                          className="min-h-[30px] rounded-lg bg-white/10 hover:bg-white/20 font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                          <span>Поднять</span>
                        </button>
                        <button
                          type="button"
                          data-testid="intro-nudge-down"
                          onClick={() =>
                            updateIntroLayout({
                              panelOffsetY: Math.min(160, effectiveIntro.panelOffsetY + 14),
                            })
                          }
                          className="min-h-[30px] rounded-lg bg-white/10 hover:bg-white/20 font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                          <span>Опустить</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateIntroLayout({ panelPosition: 'center' })}
                          className={`min-h-[28px] rounded-lg text-[11px] font-bold cursor-pointer ${
                            effectiveIntro.panelPosition === 'center'
                              ? 'bg-[#20B5A7] text-white'
                              : 'bg-white/10 text-white/80 hover:bg-white/20'
                          }`}
                        >
                          Широко по центру
                        </button>
                        <button
                          type="button"
                          onClick={() => updateIntroLayout({ panelPosition: 'left' })}
                          className={`min-h-[28px] rounded-lg text-[11px] font-bold cursor-pointer ${
                            effectiveIntro.panelPosition === 'left'
                              ? 'bg-[#20B5A7] text-white'
                              : 'bg-white/10 text-white/80 hover:bg-white/20'
                          }`}
                        >
                          Компактно слева
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-white/10">
                        <span className="text-[11px] font-bold text-white/85">
                          Размер ({Math.round(effectiveIntro.panelScale * 100)}%):
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateIntroLayout({
                                panelScale: Math.max(0.8, Number((effectiveIntro.panelScale - 0.06).toFixed(2))),
                              })
                            }
                            className="px-2.5 min-h-[26px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                          >
                            −
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateIntroLayout({
                                panelScale: Math.min(1.16, Number((effectiveIntro.panelScale + 0.06).toFixed(2))),
                              })
                            }
                            className="px-2.5 min-h-[26px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    {renderBackgroundScaleControls('intro')}

                    <button
                      type="button"
                      onClick={resetIntroForScope}
                      className="w-full min-h-[30px] rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-bold text-white/80 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Сбросить правки описания</span>
                    </button>
                  </div>
                )}

                {/* Level / Background Scaling / Touch Controls Editor */}
                {screenPhase === 'level' && (
                  <div className="space-y-2.5" data-testid="editor-controls-level">
                    {renderBackgroundScaleControls('level')}

                    {device === 'desktop' ? (
                      <div className="rounded-xl bg-white/6 border border-white/10 p-2.5 space-y-1.5">
                        <div className="font-extrabold text-white">Управление (ПК)</div>
                        <p className="text-[11px] text-white/70 leading-snug">
                          Проверь, виден ли герой и счёт сверху. Для движения нажимай A / D или ← →, Пробел — прыжок.
                        </p>
                        <p className="text-[10px] text-[#7AE4D9]/85 leading-snug">
                          Сенсорные кнопки на компьютере скрыты автоматически — их можно будет настроить на планшете и телефоне.
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-white/6 border border-white/10 p-2.5 space-y-2.5" data-testid="editor-touch-controls-panel">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-white">Сенсорные кнопки</span>
                          <span className="text-[10px] font-bold text-[#7AE4D9] tabular-nums">
                            {dpadRealPx}–{jumpRealPx}px ✓
                          </span>
                        </div>

                        <div
                          data-testid="editor-touch-kids-hint"
                          className="rounded-lg bg-[#20B5A7]/12 border border-[#20B5A7]/30 px-2.5 py-2 text-[10.5px] text-[#D8F9F4] leading-snug space-y-0.5"
                        >
                          <div className="font-extrabold text-[#7AE4D9]">Подсказка для удобства игрока:</div>
                          <div>• Обычно слева бегают, справа прыгают — как на джойстике.</div>
                          <div>• Следи, чтобы кнопки не закрывали героя и платформы.</div>
                        </div>

                        <div className="space-y-1">
                          <div className="text-[10px] font-bold text-white/65">С какой стороны бегать:</div>
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              data-testid="editor-touch-side-left"
                              onClick={() => applyControlLayout('standard-left-move')}
                              className={`min-h-[28px] rounded-lg text-[11px] font-bold cursor-pointer ${
                                controlLayout === 'standard-left-move'
                                  ? 'bg-[#20B5A7] text-white'
                                  : 'bg-white/10 text-white/80'
                              }`}
                            >
                              ← → слева
                            </button>
                            <button
                              type="button"
                              data-testid="editor-touch-side-right"
                              onClick={() => applyControlLayout('mirrored-left-attack')}
                              className={`min-h-[28px] rounded-lg text-[11px] font-bold cursor-pointer ${
                                controlLayout === 'mirrored-left-attack'
                                  ? 'bg-[#F28C69] text-white'
                                  : 'bg-white/10 text-white/80'
                              }`}
                            >
                              ← → справа
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="text-[10px] font-bold text-white/65">Размер кнопок:</div>
                          <div className="grid grid-cols-3 gap-1">
                            {[
                              { id: 'compact' as const, label: 'Компакт' },
                              { id: 'normal' as const, label: 'Обычные' },
                              { id: 'large' as const, label: 'Крупные' },
                            ].map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                data-testid={`editor-touch-scale-${s.id}`}
                                onClick={() => updateTouchLayout({ touchButtonScale: s.id })}
                                className={`min-h-[28px] rounded-lg text-[10px] font-extrabold cursor-pointer ${
                                  effectiveTouchLayout.touchButtonScale === s.id
                                    ? 'bg-[#20B5A7] text-white'
                                    : 'bg-white/10 text-white/80'
                                }`}
                              >
                                {s.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <p className="text-[10px] text-white/60 leading-snug">
                          Даже «Компакт» не опускается ниже {MIN_TOUCH_TARGET_PX}px, чтобы палец точно попадал.
                        </p>

                        <div className="space-y-1">
                          <div className="text-[10px] font-bold text-white/65">Заметность кнопок:</div>
                          <div className="grid grid-cols-3 gap-1">
                            {[
                              { id: 'light' as const, label: 'Прозрач.' },
                              { id: 'medium' as const, label: 'Средние' },
                              { id: 'solid' as const, label: 'Чёткие' },
                            ].map((op) => {
                              const currentOpacity = project.runnerGame?.display?.touchButtonOpacity || 'medium';
                              return (
                                <button
                                  key={op.id}
                                  type="button"
                                  data-testid={`editor-touch-opacity-${op.id}`}
                                  onClick={() => {
                                    if (!onUpdateProject) return;
                                    onUpdateProject((prev) => ({
                                      ...prev,
                                      runnerGame: {
                                        ...prev.runnerGame,
                                        display: {
                                          ...(prev.runnerGame.display || {}),
                                          touchButtonOpacity: op.id,
                                        },
                                      },
                                    }));
                                  }}
                                  className={`min-h-[28px] rounded-lg text-[10px] font-extrabold cursor-pointer ${
                                    currentOpacity === op.id
                                      ? 'bg-[#20B5A7] text-white'
                                      : 'bg-white/10 text-white/80'
                                  }`}
                                >
                                  {op.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {!hasAttack && (
                          <p className="text-[10px] text-white/60 leading-snug" data-testid="editor-no-attack-note">
                            У героя нет атаки — кнопка удара скрыта, чтобы не занимать экран.
                          </p>
                        )}

                        <div className="space-y-1.5 pt-1 border-t border-white/10">
                          <div className="flex items-center justify-between text-[11px] text-white/80">
                            <span>Высота снизу ({effectiveTouchLayout.touchButtonBottomPx}px)</span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                data-testid="touch-nudge-up"
                                onClick={() =>
                                  updateTouchLayout({
                                    touchButtonBottomPx: Math.min(84, effectiveTouchLayout.touchButtonBottomPx + 8),
                                  })
                                }
                                className="px-2 min-h-[24px] rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                              >
                                ↑ Выше
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateTouchLayout({
                                    touchButtonBottomPx: Math.max(8, effectiveTouchLayout.touchButtonBottomPx - 8),
                                  })
                                }
                                className="px-2 min-h-[24px] rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                              >
                                ↓ Ниже
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-white/80">
                            <span>Отступ сбоку ({effectiveTouchLayout.touchButtonSidePx}px)</span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateTouchLayout({
                                    touchButtonSidePx: Math.max(12, effectiveTouchLayout.touchButtonSidePx - 8),
                                  })
                                }
                                className="px-2 min-h-[24px] rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                              >
                                К краю
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateTouchLayout({
                                    touchButtonSidePx: Math.min(84, effectiveTouchLayout.touchButtonSidePx + 8),
                                  })
                                }
                                className="px-2 min-h-[24px] rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                              >
                                К центру
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Pause & Victory/Defeat Modal Editor + 44px Critical Minimum Guard */}
                {screenPhase === 'pause' && (
                  <div className="space-y-2.5" data-testid="editor-controls-pause">
                    <div className="rounded-xl bg-white/6 border border-white/10 p-2.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-white inline-flex items-center gap-1.5">
                          <Pause className="w-3.5 h-3.5 text-[#7AE4D9]" />
                          <span>Окно «Пауза» и меню</span>
                        </span>
                        <span className="text-[10px] font-bold text-[#7AE4D9] tabular-nums">
                          {Math.round(effectiveModalScale * 100)}%
                        </span>
                      </div>

                      <div className="rounded-lg bg-white/6 px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                        <span className="text-white/75">Высота кнопок:</span>
                        <span
                          data-testid="modal-btn-real-px"
                          className={`font-extrabold tabular-nums ${
                            modalBtnRealPx >= MIN_TOUCH_TARGET_PX || device === 'desktop'
                              ? 'text-[#7AE4D9]'
                              : 'text-[#F3C54A]'
                          }`}
                        >
                          ~{modalBtnRealPx}px{' '}
                          {modalBtnRealPx >= MIN_TOUCH_TARGET_PX || device === 'desktop'
                            ? '✓ Удобно'
                            : '⚠ Мелко'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          data-testid="modal-scale-dec-btn"
                          onClick={() => {
                            const candidate = Number((effectiveModalScale - 0.06).toFixed(2));
                            if (candidate < modalMinScale) {
                              setMinLimitAlertTarget('modal');
                              updateModalScale(modalMinScale);
                              return;
                            }
                            setMinLimitAlertTarget(null);
                            updateModalScale(candidate);
                          }}
                          className="min-h-[32px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                        >
                          Меньше −
                        </button>
                        <button
                          type="button"
                          data-testid="modal-scale-inc-btn"
                          onClick={() => {
                            setMinLimitAlertTarget(null);
                            updateModalScale(Math.min(1.35, Number((effectiveModalScale + 0.06).toFixed(2))));
                          }}
                          className="min-h-[32px] rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
                        >
                          Больше +
                        </button>
                      </div>

                      <input
                        type="range"
                        aria-label="Размер окна паузы и кнопок"
                        data-testid="modal-scale-slider"
                        min={Math.round(modalMinScale * 100)}
                        max={135}
                        step={2}
                        value={Math.round(Math.max(modalMinScale, effectiveModalScale) * 100)}
                        onChange={(e) => {
                          const val = Number(e.target.value) / 100;
                          if (val <= modalMinScale && (device === 'phone' || device === 'tablet')) {
                            setMinLimitAlertTarget('modal');
                          } else {
                            setMinLimitAlertTarget(null);
                          }
                          updateModalScale(Math.max(modalMinScale, val));
                        }}
                        className="w-full accent-[#20B5A7] cursor-pointer"
                      />

                      {minLimitAlertTarget === 'modal' && (device === 'phone' || device === 'tablet') && (
                        <div
                          data-testid="modal-min-size-warning"
                          className="rounded-lg bg-[#FFF3CD]/15 border border-[#F3C54A]/60 px-2.5 py-2 text-[10.5px] text-[#FFE59A] font-semibold flex items-start gap-1.5 leading-snug"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#F3C54A] mt-0.5" />
                          <span>
                            Критический минимум {MIN_TOUCH_TARGET_PX}px: меньше делать нельзя — в настоящей игре игрок на экране промахнётся мимо кнопки!
                          </span>
                        </div>
                      )}

                      <p className="text-[10px] text-white/65 leading-snug">
                        На телефоне и планшете кнопки в «Паузе» и «Победе» должны быть от {MIN_TOUCH_TARGET_PX}px, чтобы палец не нажимал соседнюю кнопку.
                      </p>
                    </div>
                  </div>
                )}

                {/* Stage-by-Stage Guided Checklists + Next Stage CTA + Sequential Device Confirm */}
                {onConfirmDevice && (() => {
                  const stageIdx = EDITOR_STAGE_ORDER.indexOf(screenPhase);
                  const nextStage =
                    stageIdx >= 0 && stageIdx < EDITOR_STAGE_ORDER.length - 1
                      ? EDITOR_STAGE_ORDER[stageIdx + 1]
                      : null;
                  const activeItems = STAGE_CHECKLIST_ITEMS[screenPhase].map((item) =>
                    screenPhase === 'level' && item.id === 'controls' && device === 'desktop'
                      ? { ...item, label: 'Герой уверенно бежит и прыгает с клавиатуры' }
                      : item,
                  );
                  const activeStageReady = isStageChecklistDone(screenPhase);
                  return (
                    <div className="pt-2.5 border-t border-white/12 space-y-2.5" data-testid="mockup-verify-checklist">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider">
                        <span className="text-[#7AE4D9]">
                          Чек-лист: {stageIdx + 1}. {EDITOR_STAGE_LABELS[screenPhase]}
                        </span>
                        <span className="text-white/70 tabular-nums">
                          Этапов: {completedStageCount}/{EDITOR_STAGE_ORDER.length}
                        </span>
                      </div>

                      {!isDeviceConfirmed && (
                        <div className="space-y-1.5" data-testid={`stage-checklist-${screenPhase}`}>
                          {activeItems.map((chk) => {
                            const checked = Boolean(stageChecks[screenPhase]?.[chk.id]);
                            return (
                              <label
                                key={chk.id}
                                className={`flex items-start gap-2 rounded-lg px-2 py-1.5 border text-[11px] leading-snug cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-[#20B5A7]/15 border-[#20B5A7]/50 text-[#D8F9F4]'
                                    : 'bg-white/5 border-white/10 text-white/85 hover:bg-white/10'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  data-testid={`stage-check-${screenPhase}-${chk.id}`}
                                  checked={checked}
                                  onChange={(e) => {
                                    const nextChecked = e.target.checked;
                                    setStageChecks((prev) => ({
                                      ...prev,
                                      [screenPhase]: {
                                        ...(prev[screenPhase] || {}),
                                        [chk.id]: nextChecked,
                                      },
                                    }));
                                    onUpdateStageCheck?.(device, screenPhase, chk.id, nextChecked);
                                  }}
                                  className="mt-0.5 accent-[#20B5A7] shrink-0"
                                />
                                <span>{chk.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      {nextStage && (
                        <button
                          type="button"
                          data-testid={`stage-next-${screenPhase}-btn`}
                          disabled={!activeStageReady}
                          onClick={() => switchScreenPhase(nextStage)}
                          className={`w-full min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors ${
                            activeStageReady
                              ? 'bg-[#20B5A7] hover:bg-[#19998D] text-white cursor-pointer'
                              : 'bg-white/8 text-white/35 cursor-not-allowed'
                          }`}
                        >
                          <span>
                            {activeStageReady
                              ? `Дальше: ${EDITOR_STAGE_ORDER.indexOf(nextStage) + 1}. ${EDITOR_STAGE_LABELS[nextStage]} →`
                              : 'Отметь пункты выше, чтобы идти дальше'}
                          </span>
                        </button>
                      )}

                      {(screenPhase === 'pause' || allStagesReady || isDeviceConfirmed) && (
                        <button
                          type="button"
                          data-testid={`mockup-confirm-device-${device}`}
                          disabled={!allStagesReady}
                          onClick={handleConfirmAndAdvance}
                          className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors ${
                            isDeviceConfirmed
                              ? 'bg-[#20B5A7]/25 border border-[#4EE1D2] text-[#B8F5ED] cursor-pointer'
                              : allStagesReady
                                ? 'bg-[#F3C54A] hover:bg-[#F7D166] text-[#1D3138] cursor-pointer'
                                : 'bg-white/10 text-white/40 cursor-not-allowed'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            {isDeviceConfirmed
                              ? sequentialDeviceLock && nextDeviceLabel
                                ? `«${deviceLabel}» готов ✓ → К «${nextDeviceLabel}»`
                                : `Экран «${deviceLabel}» подтверждён ✓`
                              : allStagesReady
                                ? sequentialDeviceLock && nextDeviceLabel
                                  ? `Подтвердить «${deviceLabel}» → «${nextDeviceLabel}»`
                                  : `Подтвердить «${deviceLabel}» ✓`
                                : 'Отметь пункты экрана «Пауза»'}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </aside>
        );
      })()}
      </div>
    </div>
  );
}
