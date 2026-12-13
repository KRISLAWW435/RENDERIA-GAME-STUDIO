import { useMemo } from 'react';
import { LOGICAL_STAGE_HEIGHT, LOGICAL_STAGE_WIDTH } from '../../engine/startScreenLayout';
import type { Project } from '../../types/project';
import {
  buildMissionBriefingItems,
  inspectLevelMissionCapabilities,
  resolveNormalizedMissionConfig,
  type MissionBriefingTaskItem,
} from '../../utils/missionConstructor';
import { resolveGameUiTokens, normalizeGameUiConfig } from '../../utils/gameUiThemes';

export function MissionTaskSvgIcon({
  kind,
  className = 'w-5 h-5',
  accentColor = '#20B5A7',
}: {
  kind: MissionBriefingTaskItem['kind'];
  className?: string;
  accentColor?: string;
}) {
  if (kind === 'collect') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path
          d="M12 2.8L19.2 8.2L16.5 19.6H7.5L4.8 8.2L12 2.8Z"
          fill="#FACC15"
          stroke="#CA8A04"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M12 2.8V19.6M4.8 8.2H19.2" stroke="#FEF08A" strokeWidth="1.4" />
      </svg>
    );
  }
  if (kind === 'defeat_count' || kind === 'defeat_all') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path
          d="M17.5 3.5L20.5 6.5L10.5 16.5L7.5 13.5L17.5 3.5Z"
          fill="#FB7185"
          stroke="#BE123C"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M6.2 14.8L9.2 17.8M4.5 19.5L7.4 16.6" stroke="#F43F5E" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'defeat_boss') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path
          d="M4 18L5.5 7.5L9.5 11.5L12 5L14.5 11.5L18.5 7.5L20 18H4Z"
          fill="#F97316"
          stroke="#C2410C"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <circle cx="9.5" cy="14.5" r="1.2" fill="#FFF7ED" />
        <circle cx="14.5" cy="14.5" r="1.2" fill="#FFF7ED" />
      </svg>
    );
  }
  if (kind === 'checkpoints') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path d="M6 3.5V20.5" stroke="#14B8A6" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M6.8 4.5H18.5L15.8 8.5L18.5 12.5H6.8V4.5Z"
          fill="#2DD4BF"
          stroke="#0F766E"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'key') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <circle cx="8" cy="12" r="4.2" fill="#FDE047" stroke="#CA8A04" strokeWidth="1.8" />
        <circle cx="8" cy="12" r="1.4" fill="#854D0E" />
        <path d="M12.2 12H20.5M17.5 12V15.5M20 12V14.5" stroke="#EAB308" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'timer') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <circle cx="12" cy="13" r="7.5" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.8" />
        <path d="M12 9V13.2L14.8 14.8M9.5 3.5H14.5" stroke="#0369A1" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <ellipse cx="12" cy="12" rx="6.5" ry="9" fill={accentColor} fillOpacity="0.22" stroke={accentColor} strokeWidth="2" />
      <ellipse cx="12" cy="12" rx="3.2" ry="5.5" fill={accentColor} fillOpacity="0.48" />
    </svg>
  );
}

interface MissionBriefingOverlayProps {
  project: Project;
  levelIndex: number;
  stageScale: number;
  onStart: () => void;
  onSkip: () => void;
  previewOnly?: boolean;
}

export function MissionBriefingOverlay({
  project,
  levelIndex,
  stageScale,
  onStart,
  onSkip,
  previewOnly = false,
}: MissionBriefingOverlayProps) {
  const cfg = project.runnerGame;
  const level = cfg.levels[levelIndex] || cfg.levels[0];
  const uiCfg = useMemo(() => normalizeGameUiConfig(cfg.uiConfig), [cfg.uiConfig]);
  const tokens = useMemo(() => resolveGameUiTokens(uiCfg), [uiCfg]);

  const tasks = useMemo(() => {
    const normalized = resolveNormalizedMissionConfig(level, cfg.gameRules);
    const caps = inspectLevelMissionCapabilities(
      level?.tilemap,
      cfg.objectSettings,
      project.assets,
    );
    return buildMissionBriefingItems(normalized, cfg.objectSettings, project.assets, caps);
  }, [level, cfg.gameRules, cfg.objectSettings, project.assets]);

  const levelTitle = level?.name?.trim() || `Уровень ${levelIndex + 1}`;
  const subtasks = tasks.filter((t) => t.kind !== 'portal');
  const portalTask = tasks.find((t) => t.kind === 'portal');

  return (
    <div
      className="pointer-events-auto absolute top-0 left-0 z-30 overflow-hidden select-none"
      data-testid="mission-briefing-overlay"
      style={{
        width: `${LOGICAL_STAGE_WIDTH}px`,
        height: `${LOGICAL_STAGE_HEIGHT}px`,
        transform: `scale(${stageScale})`,
        transformOrigin: 'top left',
      }}
    >
      <div
        className="absolute inset-0 flex items-center justify-center p-6"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(16, 44, 52, 0.72) 0%, rgba(10, 22, 28, 0.88) 100%)',
          backdropFilter: 'blur(6px)',
        }}
      >
        <div
          className="w-full max-w-[600px] rounded-3xl p-6 text-left shadow-2xl"
          style={{
            backgroundColor: tokens.panelBg,
            color: tokens.panelText,
            border: `2px solid ${tokens.accentColor}`,
            boxShadow: '0 22px 55px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div className="flex items-start justify-between gap-4 border-b pb-3.5" style={{ borderColor: tokens.secondaryBorder }}>
            <div>
              <div
                className="text-[11px] font-extrabold tracking-[0.08em] uppercase"
                style={{ color: tokens.accentColor }}
              >
                {levelTitle} · Задание перед стартом
              </div>
              <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight leading-tight">
                ТВОЯ МИССИЯ
              </h2>
            </div>
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: tokens.accentSoft,
                border: `1.5px solid ${tokens.accentColor}`,
              }}
            >
              <MissionTaskSvgIcon kind="portal" className="w-6 h-6" accentColor={tokens.accentColor} />
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {subtasks.length > 0 && (
              <div className="space-y-2">
                {subtasks.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-2xl px-3.5 py-2.5"
                    style={{
                      backgroundColor: 'rgba(15, 23, 42, 0.24)',
                      border: `1px solid ${tokens.secondaryBorder}`,
                    }}
                  >
                    <span className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                      <MissionTaskSvgIcon kind={item.kind} className="w-5 h-5" accentColor={tokens.accentColor} />
                    </span>
                    <span className="text-sm font-bold leading-snug">{item.text}</span>
                  </div>
                ))}
              </div>
            )}

            {portalTask && (
              <div
                className="flex items-center gap-3 rounded-2xl px-3.5 py-2.5"
                style={{
                  backgroundColor: tokens.accentSoft,
                  border: `1.5px solid ${tokens.accentColor}`,
                }}
              >
                <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <MissionTaskSvgIcon kind="portal" className="w-5 h-5" accentColor={tokens.accentColor} />
                </span>
                <span className="text-sm font-extrabold leading-snug">{portalTask.text}</span>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5">
            {!previewOnly && (
              <button
                type="button"
                onClick={onSkip}
                data-testid="mission-briefing-skip-btn"
                className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-opacity hover:opacity-85"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.12)',
                  color: tokens.panelText,
                  border: `1px solid ${tokens.secondaryBorder}`,
                }}
              >
                Пропустить
              </button>
            )}
            <button
              type="button"
              onClick={onStart}
              data-testid="mission-briefing-start-btn"
              className="min-h-[44px] px-6 py-2 rounded-xl text-sm font-extrabold cursor-pointer shadow-lg transition-transform hover:brightness-105 active:translate-y-[1px]"
              style={{
                backgroundColor: tokens.accentColor,
                color: tokens.accentText,
              }}
            >
              {previewOnly ? 'Закрыть предпросмотр' : 'Начать приключение'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
