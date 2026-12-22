import { resolvePresetAssetDataUrlAsync } from '../assets/starterLibrary';
import {
  BUILTIN_MELEE_AUDIO_PATHS,
  BUILTIN_SHOOT_AUDIO_PATHS,
  getBuiltinMeleeAudioUrl,
  getBuiltinShootAudioUrl,
} from '../audio/audioEngine';
import { STANDALONE_RUNNER_JS } from '../engine/runnerRuntimeScript';
import {
  LOGICAL_STAGE_HEIGHT,
  LOGICAL_STAGE_WIDTH,
  computeStartScreenZones,
  resolveButtonMetrics,
} from '../engine/startScreenLayout';
import {
  normalizeRunnerDisplayConfig,
  resolveEffectiveBackgroundFit,
  resolveEffectiveIntroLayoutForDevice,
  resolveEffectiveModalScaleForDevice,
  resolveEffectiveScreenBgScaleForDevice,
  resolveEffectiveStartScreenForDevice,
  resolveEffectiveTouchLayoutForDevice,
} from '../data/lesson4Config';
import type { Project } from '../types/project';
import { getBuiltinEnemyFrameRefs } from '../utils/enemySprites';
import { resolveGameIntroVisualStyle } from '../utils/gameIntroTheme';
import { buildExportedGameUiBundle } from '../utils/gameUiExportHtml';
import { resolveEffectiveHeroConfig } from '../utils/heroConfig';
import { sanitizeIntroStoryText } from '../utils/heroPromptBuilder';
import {
  describeLevelGoalForChild,
  resolveLevelPrimaryGoal,
} from '../utils/lesson2MarkQuests';
import {
  buildMissionBriefingItems,
  inspectLevelMissionCapabilities,
  resolveNormalizedMissionConfig,
} from '../utils/missionConstructor';
import { normalizeGameUiConfig, resolveGameUiTokens } from '../utils/gameUiThemes';
import { getAllProjectBlobs } from './indexeddb';
import { OFFLINE_EXPORT_FONT_CSS } from './offlineFonts';

async function blobToDataUrl(blob: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error ?? new Error('Ошибка чтения файла'));
      reader.readAsDataURL(blob);
    });
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const mime = blob.type || 'application/octet-stream';
  return `data:${mime};base64,${btoa(binary)}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface HtmlExportResult {
  html: string;
  fileName: string;
  byteSize: number;
}

export async function buildStandaloneGameHtml(project: Project): Promise<HtmlExportResult> {
  const cfg = project.runnerGame;
  const blobs = await getAllProjectBlobs(project.projectId);
  const blobMap = new Map(blobs.map((b) => [b.assetId, b]));

  const refs = new Set<string>();
  if (cfg.startScreen.startScreenArtworkRef) {
    refs.add(cfg.startScreen.startScreenArtworkRef);
  }
  refs.add(cfg.startScreen.backgroundRef);
  if (cfg.introStory?.backgroundAssetId) {
    refs.add(cfg.introStory.backgroundAssetId);
  }
  if (cfg.character.gameplay?.projectileSpriteRef) {
    refs.add(cfg.character.gameplay.projectileSpriteRef);
  }
  Object.values(cfg.character.poses).forEach((r) => {
    if (r) refs.add(r);
  });
  (cfg.character.idleFrames || []).forEach((r) => refs.add(r));
  (cfg.character.runFrames || []).forEach((r) => refs.add(r));
  (cfg.character.jumpFrames || []).forEach((r) => refs.add(r));
  (cfg.character.fallFrames || []).forEach((r) => refs.add(r));
  (cfg.character.attackFrames || []).forEach((r) => refs.add(r));
  (cfg.character.hitFrames || cfg.character.hurtFrames || []).forEach((r) => refs.add(r));
  (cfg.character.deathFrames || []).forEach((r) => refs.add(r));
  const addCustomEnemyFrames = (frames?: {
    idle?: string[];
    run?: string[];
    attack?: string[];
    hit?: string[];
    death?: string[];
  }) => {
    if (!frames) return;
    [
      ...(frames.idle || []),
      ...(frames.run || []),
      ...(frames.attack || []),
      ...(frames.hit || []),
      ...(frames.death || []),
    ].forEach((r) => {
      if (r) refs.add(r);
    });
  };
  const addEnemyRefWithFrames = (enemyRef: string) => {
    if (!enemyRef) return;
    refs.add(enemyRef);
    const frameRefs = getBuiltinEnemyFrameRefs(enemyRef);
    if (frameRefs) {
      addCustomEnemyFrames(frameRefs);
    }
  };
  Object.keys(cfg.objectSettings || {}).forEach((objRef) => {
    if (objRef.startsWith('preset:enemy:')) {
      addEnemyRefWithFrames(objRef);
    }
  });
  Object.values(cfg.objectSettings || {}).forEach((os) => addCustomEnemyFrames(os?.enemyConfig?.customFrames));
  (project.assets || []).forEach((a) => addCustomEnemyFrames(a?.enemyProfile?.customFrames));
  cfg.levels.forEach((lvl) => {
    refs.add(lvl.backgroundRef);
    if (lvl.groundRef) refs.add(lvl.groundRef);
    if (lvl.portalRef) refs.add(lvl.portalRef);
    lvl.obstacleRefs.forEach((r) => refs.add(r));
    lvl.collectibleRefs.forEach((r) => refs.add(r));
    (lvl.enemyRefs || []).forEach((r) => addEnemyRefWithFrames(r));
    (lvl.tilemap?.cells || []).forEach((cell) => {
      if (cell.ref.startsWith('preset:enemy:')) {
        addEnemyRefWithFrames(cell.ref);
      } else {
        refs.add(cell.ref);
      }
      addCustomEnemyFrames(cell.enemyConfig?.customFrames);
    });
    (lvl.tilemap?.decorCells || []).forEach((cell) => {
      refs.add(cell.ref);
    });
  });

  const hasPlatformerLevel =
    cfg.gameplayMode === 'platformer' ||
    cfg.levels.some((l) => l.gameplayMode === 'platformer' && Boolean(l.tilemap));
  const hasHeroAttack =
    resolveEffectiveHeroConfig(cfg, 0).attacks.some(
      (a) => a === 'melee' || a === 'ranged',
    ) ||
    Boolean(cfg.character.poses?.attack || (cfg.character.attackFrames && cfg.character.attackFrames.length > 0));

  const assetUrls: Record<string, string> = {};
  for (const ref of refs) {
    if (!ref) continue;
    if (ref.startsWith('preset:')) {
      assetUrls[ref] = await resolvePresetAssetDataUrlAsync(ref);
    } else if (ref.startsWith('blob:')) {
      const id = ref.slice(5);
      const rec = blobMap.get(id);
      if (rec) {
        assetUrls[ref] = await blobToDataUrl(rec.blob);
      }
    }
  }

  const customAudioData: Record<string, string> = {};
  const audioIds = new Set<string>([
    cfg.audio.menuMusicId,
    cfg.audio.gameplayMusicId,
    ...(cfg.audio.atmosphereId ? [cfg.audio.atmosphereId] : []),
    ...(cfg.character.gameplay?.meleeSoundPreset ? [cfg.character.gameplay.meleeSoundPreset] : []),
    ...(cfg.character.gameplay?.projectileSoundPreset ? [cfg.character.gameplay.projectileSoundPreset] : []),
    ...(cfg.introStory?.audioAssetId ? [cfg.introStory.audioAssetId] : []),
    ...Object.values(cfg.audio.sfxPresets),
    ...Object.keys(cfg.audio.customAudioMeta || {}),
    ...(project.assets || [])
      .filter((a) => a.purpose === 'audio')
      .map((a) => `blob:${a.assetId}`),
  ]);
  for (const aid of audioIds) {
    if (aid && aid.startsWith('blob:')) {
      const rec = blobMap.get(aid.slice(5));
      if (rec) {
        customAudioData[aid] = await blobToDataUrl(rec.blob);
      }
    }
  }

  const effectiveHero = resolveEffectiveHeroConfig(cfg, 0);
  const shootPresetsToEmbed = new Set<string>([
    effectiveHero.projectileSoundPreset || 'shoot-laser',
    cfg.audio.sfxPresets?.shoot || 'shoot-laser',
    ...(hasHeroAttack ? ['shoot-whoosh'] : []),
  ]);
  for (const presetId of shootPresetsToEmbed) {
    if (!presetId || presetId === 'none' || customAudioData[presetId]) continue;
    if (!BUILTIN_SHOOT_AUDIO_PATHS[presetId]) continue;
    const url = getBuiltinShootAudioUrl(presetId);
    if (!url || typeof fetch !== 'function') continue;
    try {
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        customAudioData[presetId] = await blobToDataUrl(blob);
      }
    } catch {
      // Ignore fetch errors in non-browser/test environments without HTTP server
    }
  }

  const meleePresetsToEmbed = new Set<string>([
    effectiveHero.meleeSoundPreset || 'melee-slash',
    cfg.audio.sfxPresets?.melee_attack || 'melee-slash',
  ]);
  for (const presetId of meleePresetsToEmbed) {
    if (!presetId || presetId === 'none' || customAudioData[presetId]) continue;
    if (!BUILTIN_MELEE_AUDIO_PATHS[presetId]) continue;
    const url = getBuiltinMeleeAudioUrl(presetId);
    if (!url || typeof fetch !== 'function') continue;
    try {
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        customAudioData[presetId] = await blobToDataUrl(blob);
      }
    } catch {
      // Ignore fetch errors in non-browser/test environments without HTTP server
    }
  }

  const zones = computeStartScreenZones(cfg.startScreen);
  const btnMetrics = resolveButtonMetrics(cfg.startScreen);
  const slotPosStyles = [
    'position:absolute;',
    zones.buttonSlotStyle.left ? `left:${zones.buttonSlotStyle.left};` : '',
    zones.buttonSlotStyle.right ? `right:${zones.buttonSlotStyle.right};` : '',
    zones.buttonSlotStyle.top ? `top:${zones.buttonSlotStyle.top};` : '',
    zones.buttonSlotStyle.bottom ? `bottom:${zones.buttonSlotStyle.bottom};` : '',
    zones.buttonSlotStyle.transform ? `transform:${zones.buttonSlotStyle.transform};` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const safeTitle = escapeHtml(cfg.startScreen.title || 'Моя игра');
  const safeAuthor = escapeHtml(project.studentDisplayName);
  const exportedUi = buildExportedGameUiBundle(cfg.uiConfig);
  const uiTokens = resolveGameUiTokens(normalizeGameUiConfig(cfg.uiConfig));
  const missionBriefings = cfg.levels.map((lvl, idx) => {
    const normalized = resolveNormalizedMissionConfig(lvl, cfg.gameRules);
    const caps = inspectLevelMissionCapabilities(lvl.tilemap, cfg.objectSettings, project.assets);
    return {
      levelName: lvl.name?.trim() || `Уровень ${idx + 1}`,
      goalLabel: describeLevelGoalForChild(resolveLevelPrimaryGoal(lvl, cfg.gameRules)),
      tasks: buildMissionBriefingItems(normalized, cfg.objectSettings, project.assets, caps),
    };
  });
  const hasMultipleLevels = cfg.levels.length > 1;
  const resolvedPanelContrast =
    cfg.introStory?.panelContrast ||
    project.missions?.['mission-03']?.lesson3?.storyPanelContrast ||
    'medium';
  const resolvedStoryThemeId =
    cfg.introStory?.storyThemeId ||
    project.missions?.['mission-03']?.lesson3?.storyThemeId;
  const resolvedPanelPosition =
    cfg.introStory?.panelPosition ||
    project.missions?.['mission-03']?.lesson3?.storyPanelPosition ||
    'center';
  const introVisual = resolveGameIntroVisualStyle(
    cfg.uiConfig,
    cfg.levels[0]?.themeId || cfg.themeId || 'forest',
    resolvedPanelContrast,
    resolvedStoryThemeId,
    resolvedPanelPosition,
  );
  const isLeftIntroPanel = introVisual.panelPosition === 'left';
  const initialPanelPosCss = isLeftIntroPanel
    ? 'left:36px;bottom:22px;width:500px;max-width:58%;'
    : 'left:50%;bottom:20px;transform:translateX(-50%);width:700px;max-width:74%;';
  const resolvedIntroBgRef =
    cfg.introStory?.backgroundAssetId ||
    cfg.levels[0]?.backgroundRef ||
    cfg.startScreen.backgroundRef ||
    'preset:bg:forest';
  const displayCfg = normalizeRunnerDisplayConfig(cfg.display);
  const resolvedStartByDevice = {
    desktop: resolveEffectiveStartScreenForDevice(cfg.startScreen, displayCfg, 'desktop'),
    tablet: resolveEffectiveStartScreenForDevice(cfg.startScreen, displayCfg, 'tablet'),
    phone: resolveEffectiveStartScreenForDevice(cfg.startScreen, displayCfg, 'phone'),
  };
  const resolvedZonesByDevice = {
    desktop: {
      zones: computeStartScreenZones(resolvedStartByDevice.desktop),
      metrics: resolveButtonMetrics(resolvedStartByDevice.desktop),
    },
    tablet: {
      zones: computeStartScreenZones(resolvedStartByDevice.tablet),
      metrics: resolveButtonMetrics(resolvedStartByDevice.tablet),
    },
    phone: {
      zones: computeStartScreenZones(resolvedStartByDevice.phone),
      metrics: resolveButtonMetrics(resolvedStartByDevice.phone),
    },
  };
  const resolvedIntroByDevice = {
    desktop: resolveEffectiveIntroLayoutForDevice(project, 'desktop'),
    tablet: resolveEffectiveIntroLayoutForDevice(project, 'tablet'),
    phone: resolveEffectiveIntroLayoutForDevice(project, 'phone'),
  };
  const resolvedTouchByDevice = {
    desktop: resolveEffectiveTouchLayoutForDevice(displayCfg, 'desktop'),
    tablet: resolveEffectiveTouchLayoutForDevice(displayCfg, 'tablet'),
    phone: resolveEffectiveTouchLayoutForDevice(displayCfg, 'phone'),
  };
  const resolvedBgFitByDevice = {
    desktop: resolveEffectiveBackgroundFit(displayCfg, 'desktop'),
    tablet: resolveEffectiveBackgroundFit(displayCfg, 'tablet'),
    phone: resolveEffectiveBackgroundFit(displayCfg, 'phone'),
  };
  const resolvedBgScaleByDevice = {
    desktop: resolveEffectiveScreenBgScaleForDevice(displayCfg, 'desktop', 'menu'),
    tablet: resolveEffectiveScreenBgScaleForDevice(displayCfg, 'tablet', 'menu'),
    phone: resolveEffectiveScreenBgScaleForDevice(displayCfg, 'phone', 'menu'),
  };
  const resolvedIntroBgScaleByDevice = {
    desktop: resolveEffectiveScreenBgScaleForDevice(displayCfg, 'desktop', 'intro'),
    tablet: resolveEffectiveScreenBgScaleForDevice(displayCfg, 'tablet', 'intro'),
    phone: resolveEffectiveScreenBgScaleForDevice(displayCfg, 'phone', 'intro'),
  };
  const resolvedLevelBgScaleByDevice = {
    desktop: resolveEffectiveScreenBgScaleForDevice(displayCfg, 'desktop', 'level'),
    tablet: resolveEffectiveScreenBgScaleForDevice(displayCfg, 'tablet', 'level'),
    phone: resolveEffectiveScreenBgScaleForDevice(displayCfg, 'phone', 'level'),
  };
  const resolvedModalScaleByDevice = {
    desktop: resolveEffectiveModalScaleForDevice(displayCfg, 'desktop'),
    tablet: resolveEffectiveModalScaleForDevice(displayCfg, 'tablet'),
    phone: resolveEffectiveModalScaleForDevice(displayCfg, 'phone'),
  };

  const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>${safeTitle} — RENDERIA GAME STUDIO</title>
  <style>
    ${OFFLINE_EXPORT_FONT_CSS}
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
      width: 100%; height: 100%;
      background: #F4F8F7; color: #263D45;
      font-family: "Onest", "Rubik", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      overflow: hidden;
    }
    .shell {
      width: min(98vw, 1180px);
      max-height: 100dvh;
      display: flex; flex-direction: column; gap: 8px; padding: 8px;
      align-items: center; justify-content: center;
    }
    .shell:fullscreen,
    .shell:-webkit-full-screen,
    .shell.is-fullscreen {
      position: relative;
      overflow: hidden;
      width: 100vw;
      height: 100dvh;
      max-width: none;
      max-height: none;
      background: #0B1218;
      color: #F8FAFC;
      padding: 0;
      gap: 0;
      justify-content: center;
      align-items: center;
    }
    .shell:fullscreen .stage,
    .shell:-webkit-full-screen .stage,
    .shell.is-fullscreen .stage {
      position: relative;
      z-index: 2;
      width: min(100vw, calc(100dvh * 16 / 9));
      height: min(100dvh, calc(100vw * 9 / 16));
      max-width: none;
      max-height: none;
      background: transparent;
      border: none;
      border-radius: 0;
      box-shadow: none;
      overflow: visible;
    }
    .fs-modal-scrim {
      display: none;
      position: fixed;
      inset: 0;
      z-index: 3;
      background: radial-gradient(circle at 50% 35%, rgba(16, 44, 52, 0.72) 0%, rgba(10, 22, 28, 0.90) 100%);
      backdrop-filter: blur(5px);
      -webkit-backdrop-filter: blur(5px);
      pointer-events: none;
    }
    .shell:fullscreen #missionBriefingModal,
    .shell:-webkit-full-screen #missionBriefingModal,
    .shell.is-fullscreen #missionBriefingModal,
    .shell:fullscreen #levelSelectModal,
    .shell:-webkit-full-screen #levelSelectModal,
    .shell.is-fullscreen #levelSelectModal {
      position: fixed !important;
      inset: 0 !important;
      overflow: visible !important;
    }
    .shell:fullscreen #missionBriefingModal .logical-layer,
    .shell:-webkit-full-screen #missionBriefingModal .logical-layer,
    .shell.is-fullscreen #missionBriefingModal .logical-layer,
    .shell:fullscreen #levelSelectModal .logical-layer,
    .shell:-webkit-full-screen #levelSelectModal .logical-layer,
    .shell.is-fullscreen #levelSelectModal .logical-layer,
    .shell:fullscreen #stateOverlay.rgs-overlay-backdrop,
    .shell:-webkit-full-screen #stateOverlay.rgs-overlay-backdrop,
    .shell.is-fullscreen #stateOverlay.rgs-overlay-backdrop {
      background: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }
    .shell:fullscreen #missionBriefingModal .logical-layer,
    .shell:-webkit-full-screen #missionBriefingModal .logical-layer,
    .shell.is-fullscreen #missionBriefingModal .logical-layer,
    .shell:fullscreen #levelSelectModal .logical-layer,
    .shell:-webkit-full-screen #levelSelectModal .logical-layer,
    .shell.is-fullscreen #levelSelectModal .logical-layer {
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%) scale(var(--stage-scale, 1));
      transform-origin: center center;
    }
    .bottom-bar {
      width: 100%;
      max-width: min(98vw, calc((100dvh - 70px) * 16 / 9));
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 2px 4px;
    }
    .utility-dock {
      position: relative;
      display: flex; align-items: center; gap: 6px; flex-shrink: 0; margin-left: auto;
    }
    .utility-menu-items {
      display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    }
    .fs-menu-toggle {
      display: none;
    }
    .shell:fullscreen .bottom-bar,
    .shell:-webkit-full-screen .bottom-bar,
    .shell.is-fullscreen .bottom-bar {
      position: fixed;
      right: max(12px, env(safe-area-inset-right));
      bottom: max(10px, env(safe-area-inset-bottom));
      width: auto;
      max-width: none;
      z-index: 44;
      padding: 4px 6px;
      border-radius: 9999px;
      background: rgba(15, 23, 42, 0.54);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1px solid rgba(255, 255, 255, 0.2);
      opacity: 0.72;
      transition: opacity 0.16s ease;
    }
    .shell:fullscreen .bottom-bar:hover,
    .shell:-webkit-full-screen .bottom-bar:hover,
    .shell.is-fullscreen .bottom-bar:hover,
    .shell.is-fullscreen .bottom-bar.is-expanded {
      opacity: 1;
    }
    .shell:fullscreen .bottom-bar #controlsHint,
    .shell:-webkit-full-screen .bottom-bar #controlsHint,
    .shell.is-fullscreen .bottom-bar #controlsHint {
      display: none;
    }
    .shell:fullscreen .fs-menu-toggle,
    .shell:-webkit-full-screen .fs-menu-toggle,
    .shell.is-fullscreen .fs-menu-toggle {
      display: inline-flex; align-items: center; justify-content: center;
      min-height: 30px; padding: 4px 10px; font-size: 11px; border-radius: 9999px;
      background: rgba(255, 255, 255, 0.14); color: #F8FAFC;
      border: 1px solid rgba(255, 255, 255, 0.22);
    }
    .shell:fullscreen .utility-menu-items,
    .shell:-webkit-full-screen .utility-menu-items,
    .shell.is-fullscreen .utility-menu-items {
      display: none;
      position: absolute;
      bottom: calc(100% + 8px);
      right: 0;
      flex-direction: column;
      align-items: stretch;
      min-width: 158px;
      padding: 6px;
      border-radius: 16px;
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.2);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
    }
    .shell:fullscreen .bottom-bar.is-expanded .utility-menu-items,
    .shell:-webkit-full-screen .bottom-bar.is-expanded .utility-menu-items,
    .shell.is-fullscreen .bottom-bar.is-expanded .utility-menu-items {
      display: flex;
    }
    .shell:fullscreen .bottom-bar .btn-ghost,
    .shell:-webkit-full-screen .bottom-bar .btn-ghost,
    .shell.is-fullscreen .bottom-bar .btn-ghost {
      min-height: 30px; padding: 4px 10px; font-size: 11px; border-radius: 9999px;
      background: rgba(255, 255, 255, 0.14); color: #F8FAFC;
      border: 1px solid rgba(255, 255, 255, 0.22);
    }
    .shell:fullscreen .bottom-bar.is-expanded .utility-menu-items .btn-ghost,
    .shell:-webkit-full-screen .bottom-bar.is-expanded .utility-menu-items .btn-ghost,
    .shell.is-fullscreen .bottom-bar.is-expanded .utility-menu-items .btn-ghost {
      border-radius: 10px;
      text-align: left;
      width: 100%;
    }
    .shell:fullscreen #fullscreenBtn,
    .shell:-webkit-full-screen #fullscreenBtn,
    .shell.is-fullscreen #fullscreenBtn {
      background: rgba(242, 140, 105, 0.92) !important;
      color: #FFFFFF !important;
      border-color: rgba(255, 255, 255, 0.3) !important;
    }
    .shell.is-touch-device:fullscreen .bottom-bar,
    .shell.is-touch-device:-webkit-full-screen .bottom-bar,
    .shell.is-touch-device.is-fullscreen .bottom-bar {
      right: auto;
      left: 50%;
      transform: translateX(-50%);
      bottom: max(8px, env(safe-area-inset-bottom));
    }
    .shell.is-touch-device:fullscreen .utility-menu-items,
    .shell.is-touch-device.is-fullscreen .utility-menu-items {
      left: 50%;
      right: auto;
      transform: translateX(-50%);
    }
    .welcome-modal {
      position: fixed;
      inset: 0;
      z-index: 48;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: radial-gradient(circle at 50% 35%, rgba(16, 44, 52, 0.72) 0%, rgba(9, 19, 24, 0.92) 100%);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }
    .welcome-modal.hidden { display: none; }
    .welcome-card {
      width: 100%;
      max-width: 520px;
      max-height: calc(100dvh - 32px);
      overflow-y: auto;
      border-radius: 24px;
      padding: 22px 24px;
      background: ${escapeHtml(uiTokens.panelBg)};
      color: ${escapeHtml(uiTokens.panelText)};
      border: 2px solid ${escapeHtml(uiTokens.accentColor)};
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.48);
      display: flex;
      flex-direction: column;
      gap: 14px;
      text-align: left;
    }
    button {
      font: inherit; cursor: pointer; border: none; border-radius: 12px;
      min-height: 38px; padding: 7px 13px; font-weight: 700;
      transition: transform 0.12s ease, opacity 0.12s ease;
    }
    button:active { transform: scale(0.97); }
    .btn-ghost { background: #FFFFFF; color: #263D45; border: 1px solid #DFE9E7; font-size: 12.5px; }
    .stage {
      position: relative;
      width: 100%;
      max-width: min(100%, calc((100dvh - 70px) * 16 / 9));
      aspect-ratio: 16 / 9;
      background: #1B2C32; border-radius: 20px; overflow: hidden;
      border: 2px solid #DFE9E7; box-shadow: 0 18px 40px rgba(38,61,69,0.12);
      touch-action: none; user-select: none;
    }
    .stage-bg-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 0;
      display: block;
    }
    .shell.is-fullscreen .stage-bg-canvas,
    .shell:fullscreen .stage-bg-canvas,
    .shell:-webkit-full-screen .stage-bg-canvas {
      z-index: 1;
    }
    .shell.is-fullscreen.is-story-open .stage-bg-canvas,
    .shell:fullscreen.is-story-open .stage-bg-canvas,
    .shell:-webkit-full-screen.is-story-open .stage-bg-canvas {
      visibility: hidden;
    }
    .story-intro-ext-bg {
      display: none;
      position: absolute;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
      z-index: 1;
      background: #091318;
    }
    .shell.is-fullscreen.is-story-open .story-intro-ext-bg,
    .shell:fullscreen.is-story-open .story-intro-ext-bg,
    .shell:-webkit-full-screen.is-story-open .story-intro-ext-bg {
      display: block;
    }
    .shell.is-fullscreen #storyIntroBgLayer,
    .shell:fullscreen #storyIntroBgLayer,
    .shell:-webkit-full-screen #storyIntroBgLayer,
    .shell.is-fullscreen .story-intro-inner-scrim,
    .shell:fullscreen .story-intro-inner-scrim,
    .shell:-webkit-full-screen .story-intro-inner-scrim {
      display: none;
    }
    canvas { width: 100%; height: 100%; display: block; object-fit: contain; touch-action: none; }
    #gameCanvas { position: relative; z-index: 2; background: transparent; }
    .logical-layer {
      position: absolute; top: 0; left: 0;
      width: ${LOGICAL_STAGE_WIDTH}px;
      height: ${LOGICAL_STAGE_HEIGHT}px;
      transform: scale(var(--stage-scale, 1));
      transform-origin: top left;
      pointer-events: none;
      z-index: 4;
    }
    ${exportedUi.css}
    .rotate-overlay {
      position: fixed; inset: 0; z-index: 50;
      background: rgba(20, 34, 40, 0.92); color: #FFFFFF;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; padding: 24px; gap: 12px;
    }
    .rotate-overlay.hidden { display: none; }
    .btn-start-scale {
      transform: scale(${btnMetrics.scale});
      transform-origin: ${zones.buttonSlotStyle.transformOrigin};
    }
    .btn-start {
      pointer-events: auto;
      background: ${escapeHtml(btnMetrics.bg)};
      color: ${escapeHtml(btnMetrics.fg)};
      font-family: "Rubik", "Onest", sans-serif;
      font-weight: 800;
      font-size: ${btnMetrics.fontSizePx}px;
      line-height: 1.2;
      padding: ${btnMetrics.paddingCss};
      max-width: ${btnMetrics.maxWidthPx}px;
      border-radius: ${btnMetrics.radiusPx}px;
      border: ${btnMetrics.borderCss};
      box-shadow: ${btnMetrics.boxShadowCss};
      white-space: normal;
      text-align: center;
      overflow-wrap: anywhere;
    }
    .btn-start:active {
      transform: translateY(3px);
      filter: brightness(0.95);
    }
    .touch-bar {
      width: 100%;
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    }
    .touch-dpad {
      display: flex; align-items: center; gap: 8px;
    }
    .dir-btn {
      min-width: 68px; min-height: 50px; font-size: 16px; background: #FFFFFF; color: #263D45;
      border: 2px solid #DFE9E7; border-radius: 16px; touch-action: manipulation; user-select: none;
    }
    .dir-btn:active { background: #EAF8F6; border-color: #20B5A7; }
    .jump-btn {
      flex: 1; min-width: 140px; min-height: 50px; font-size: 16px; background: #20B5A7; color: #FFFFFF;
      border-radius: 16px; touch-action: manipulation; user-select: none;
    }
    .attack-btn {
      min-width: 112px; min-height: 50px; font-size: 15px; background: #F28C69; color: #FFFFFF;
      border-radius: 16px; touch-action: manipulation; user-select: none;
    }
    .attack-btn:active { background: #DD724F; }
    @keyframes rgsMotePulse {
      0%, 100% { opacity: 0.35; transform: scale(0.95); }
      50% { opacity: 0.72; transform: scale(1.15); }
    }
    .rgs-intro-mote {
      position: absolute;
      border-radius: 9999px;
      pointer-events: none;
      animation: rgsMotePulse 2.8s ease-in-out infinite;
    }
    @keyframes rgsCaretBlink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.15; }
    }
    .rgs-type-caret {
      display: inline-block;
      width: 2px;
      height: 0.95em;
      margin-left: 1px;
      vertical-align: -0.12em;
      border-radius: 9999px;
      animation: rgsCaretBlink 0.75s ease-in-out infinite;
    }
    .touch-actions {
      display: flex; align-items: flex-end; gap: 10px;
    }
    .shell.is-touch-device #controlsHint { display: none; }
    .shell.is-touch-device .stage {
      border-radius: 14px;
    }
    .shell.is-touch-device .touch-bar {
      position: absolute;
      left: 0; right: 0; bottom: 0;
      z-index: 32;
      padding: 0 max(16px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
      pointer-events: none;
      align-items: flex-end;
      justify-content: space-between;
      flex-wrap: nowrap;
    }
    .shell.is-touch-device .touch-dpad {
      pointer-events: auto;
      gap: 4px;
      padding: 6px;
      border-radius: 9999px;
      background: rgba(12, 24, 30, 0.36);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1px solid rgba(255, 255, 255, 0.36);
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.35);
      touch-action: none;
    }
    .shell.is-touch-device .dir-btn {
      min-width: 52px; width: 52px; min-height: 52px; height: 52px;
      padding: 0;
      border-radius: 9999px;
      background: rgba(255, 255, 255, 0.18);
      color: #FFFFFF;
      border: 1px solid rgba(255, 255, 255, 0.32);
      font-size: 20px;
      font-weight: 800;
      display: inline-flex; align-items: center; justify-content: center;
      touch-action: none;
    }
    .shell.is-touch-device .dir-btn.is-active,
    .shell.is-touch-device .dir-btn:active {
      background: rgba(32, 181, 167, 0.88);
      border-color: #FFFFFF;
      box-shadow: 0 0 16px rgba(32, 181, 167, 0.72);
    }
    .shell.is-touch-device .touch-actions {
      pointer-events: none;
      gap: 10px;
      align-items: flex-end;
    }
    .shell.is-touch-device .attack-btn {
      pointer-events: auto;
      min-width: 58px; width: 58px; min-height: 58px; height: 58px;
      padding: 0;
      border-radius: 9999px;
      margin-bottom: 18px;
      background: rgba(242, 140, 105, 0.58);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 2px solid rgba(255, 255, 255, 0.52);
      color: #FFFFFF;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.02em;
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.38);
    }
    .shell.is-touch-device .attack-btn:active {
      background: rgba(242, 140, 105, 0.94);
      border-color: #FFFFFF;
      transform: scale(0.92);
    }
    .shell.is-touch-device .jump-btn {
      pointer-events: auto;
      flex: none;
      min-width: 68px; width: 68px; min-height: 68px; height: 68px;
      padding: 0;
      border-radius: 9999px;
      background: rgba(32, 181, 167, 0.54);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 2px solid rgba(255, 255, 255, 0.58);
      color: #FFFFFF;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.02em;
      box-shadow: 0 6px 24px rgba(0, 0, 0, 0.42);
      display: inline-flex; flex-direction: column; align-items: center; justify-content: center;
    }
    .shell.is-touch-device .jump-btn:active {
      background: rgba(32, 181, 167, 0.92);
      border-color: #FFFFFF;
      transform: scale(0.92);
    }
    .ambient-bg {
      display: none;
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100dvh;
      object-fit: cover;
      object-position: center;
      transform: scale(1.25);
      filter: blur(28px);
      opacity: 0.72;
      pointer-events: none;
      z-index: 0;
    }
    .shell.is-fullscreen .topbar,
    .shell:fullscreen .topbar,
    .shell:-webkit-full-screen .topbar {
      position: relative;
      z-index: 40;
    }
    .shell.is-touch-device.is-fullscreen,
    .shell.is-touch-device:fullscreen {
      overflow: hidden;
      position: relative;
    }
    .shell.is-touch-device.is-fullscreen .stage,
    .shell.is-touch-device:fullscreen .stage {
      position: relative;
      z-index: 2;
      flex-shrink: 0;
      width: min(100vw, calc(100dvh * 16 / 9));
      height: min(100dvh, calc(100vw * 9 / 16));
      max-width: none;
      max-height: none;
      background: transparent;
      border-radius: 0;
      border: none;
      box-shadow: none;
      overflow: visible;
    }
    .shell.is-touch-device.is-fullscreen .touch-bar,
    .shell.is-touch-device:fullscreen .touch-bar {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 32;
    }
    @media (max-height: 540px) and (orientation: landscape) {
      .shell { padding: 4px 6px; gap: 4px; }
      .stage { max-width: min(100%, calc((100dvh - 48px) * 16 / 9)); border-radius: 12px; }
      .bottom-bar { max-width: min(98vw, calc((100dvh - 48px) * 16 / 9)); }
      .touch-bar { gap: 8px; }
      .shell:not(.is-touch-device) .jump-btn,
      .shell:not(.is-touch-device) .attack-btn { min-height: 40px; font-size: 14px; }
    }
    /* Strict 16:9 contain stage: background zooms independently on #bgCanvas and NEVER scales gameplay/UI/text */
    .shell.is-touch-device.is-fullscreen.bg-fit-soft-margin .stage,
    .shell.is-touch-device:fullscreen.bg-fit-soft-margin .stage {
      width: min(calc(100vw - ${displayCfg.edgeMarginPct * 2}vw), calc((100dvh - ${displayCfg.edgeMarginPct * 2}dvh) * 16 / 9));
      height: min(calc(100dvh - ${displayCfg.edgeMarginPct * 2}dvh), calc((100vw - ${displayCfg.edgeMarginPct * 2}vw) * 9 / 16));
      background: transparent;
      border-radius: 0;
      border: none;
    }
    #stateOverlay .rgs-overlay-card {
      max-width: var(--rgs-card-maxw, 490px);
      padding: var(--rgs-card-pady, 16px) var(--rgs-card-padx, 22px);
      gap: var(--rgs-card-gap, 10px);
    }
    #stateOverlay .rgs-overlay-title {
      font-size: var(--rgs-modal-title-fs, 22px);
    }
    #stateOverlay .rgs-overlay-sub {
      font-size: var(--rgs-modal-sub-fs, 12.5px);
    }
    #stateOverlay .rgs-btn-primary,
    #stateOverlay .rgs-btn-secondary {
      min-height: var(--rgs-modal-btn-minh, 44px);
      padding: var(--rgs-modal-btn-pady, 9px) var(--rgs-modal-btn-padx, 18px);
      font-size: var(--rgs-modal-btn-font, 13.5px);
    }
    .shell.is-touch-device.touch-move-right .touch-bar {
      flex-direction: row-reverse;
    }
    .shell.is-touch-device.touch-move-right .touch-actions {
      flex-direction: row-reverse;
    }
    .shell.is-touch-device.touch-scale-compact .touch-bar {
      transform: scale(0.92);
      transform-origin: bottom center;
    }
    .shell.is-touch-device.touch-scale-large .touch-bar {
      transform: scale(1.18);
      transform-origin: bottom center;
    }
    .shell.is-touch-device.touch-opacity-light .touch-bar {
      opacity: 0.62;
    }
    .shell.is-touch-device.touch-opacity-medium .touch-bar {
      opacity: 0.85;
    }
    .shell.is-touch-device.touch-opacity-solid .touch-bar {
      opacity: 1;
    }
    .shell.touch-controls-disabled .touch-bar {
      display: none !important;
    }
  </style>
</head>
<body>
  <div id="gameShell" class="shell is-menu-mode bg-fit-${displayCfg.backgroundFit} start-fit-${displayCfg.startScreenFit} touch-move-${displayCfg.touchMoveSide} touch-scale-${displayCfg.touchButtonScale} touch-opacity-${displayCfg.touchButtonOpacity}${displayCfg.touchControlsEnabled ? '' : ' touch-controls-disabled'}">
    <div id="fullscreenModalScrim" class="fs-modal-scrim" aria-hidden="true"></div>
    <img id="ambientBg" class="ambient-bg" alt="" aria-hidden="true" />
    <div id="storyIntroExtBgLayer" class="story-intro-ext-bg" aria-hidden="true">
      <img id="storyIntroExtBgAmbient" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;transform:scale(1.3);filter:blur(32px);opacity:0.65;display:none;pointer-events:none;" />
      <img id="storyIntroExtBg" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;transform-origin:center center;display:none;pointer-events:none;" />
      <div style="position:absolute;inset:0;background:${escapeHtml(introVisual.scrimGradientCss)};"></div>
    </div>
    <div id="gameStage" class="stage">
      <canvas id="bgCanvas" class="stage-bg-canvas" aria-hidden="true"></canvas>
      <canvas id="gameCanvas" width="${LOGICAL_STAGE_WIDTH}" height="${LOGICAL_STAGE_HEIGHT}"></canvas>
      <div id="logicalLayer" class="logical-layer">
        <div id="menuStartSlot" style="${slotPosStyles}">
          <div class="btn-start-scale">
            <button id="menuPlayBtn" class="btn-start" type="button">${escapeHtml(cfg.startScreen.buttonText || 'Начать игру')}</button>
          </div>
        </div>
        ${
          hasMultipleLevels
            ? `<div id="menuLevelSelectWrap" style="position:absolute;top:16px;right:20px;pointer-events:auto;">
          <button id="menuLevelSelectBtn" type="button" style="min-height:36px;padding:7px 14px;border-radius:14px;background:${escapeHtml(uiTokens.panelBg)};color:${escapeHtml(uiTokens.panelText)};border:2px solid ${escapeHtml(uiTokens.accentColor)};box-shadow:0 8px 22px rgba(0,0,0,0.32);font-family:'Rubik','Onest',sans-serif;font-size:12px;font-weight:800;">Выбор уровня (${cfg.levels.length})</button>
        </div>`
            : ''
        }
        ${exportedUi.markupHtml}
      </div>
          <div id="storyIntroModal" role="dialog" aria-modal="true" style="display:none;position:absolute;inset:0;z-index:35;overflow:hidden;font-family:${escapeHtml(introVisual.fontFamilyCss)};">
        <div id="storyIntroBgLayer" aria-hidden="true" style="position:absolute;inset:0;overflow:hidden;pointer-events:none;background:#091318;">
          <img id="storyIntroBgAmbient" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;transform:scale(1.3);filter:blur(32px);opacity:0.65;display:none;pointer-events:none;" />
          <img id="storyIntroBg" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;transform-origin:center center;display:none;pointer-events:none;" />
        </div>
        <div class="story-intro-inner-scrim" style="position:absolute;inset:0;background:${escapeHtml(introVisual.scrimGradientCss)};"></div>
        <span class="rgs-intro-mote" style="top:14%;left:14%;width:8px;height:8px;background:${escapeHtml(introVisual.moteColor)};filter:blur(0.5px);"></span>
        <span class="rgs-intro-mote" style="top:20%;right:18%;width:10px;height:10px;background:${escapeHtml(introVisual.moteColor)};filter:blur(1px);animation-delay:0.65s;"></span>
        <div class="logical-layer" style="z-index:10;">
          <div id="storyIntroViewport" style="position:absolute;left:0;top:0;width:${LOGICAL_STAGE_WIDTH}px;height:${LOGICAL_STAGE_HEIGHT}px;pointer-events:none;">
            <div id="storyIntroPanel" data-story-theme="${escapeHtml(introVisual.storyThemeId)}" data-panel-position="${escapeHtml(introVisual.panelPosition)}" style="pointer-events:auto;position:absolute;${initialPanelPosCss}overflow:hidden;backdrop-filter:blur(10px);background:${escapeHtml(introVisual.panelBgCss)};border:${escapeHtml(introVisual.panelBorderCss)};${introVisual.panelLeftBorderCss ? `border-left:${escapeHtml(introVisual.panelLeftBorderCss)};` : ''}border-radius:${escapeHtml(introVisual.panelRadiusCss)};${introVisual.panelClipPathCss !== 'none' ? `clip-path:${escapeHtml(introVisual.panelClipPathCss)};` : ''}box-shadow:${escapeHtml(introVisual.panelShadowCss)};padding:${introVisual.hasLeftSpineAccent ? '16px 22px 16px 28px' : '16px 22px'};text-align:left;">
            <div aria-hidden="true" style="pointer-events:none;position:absolute;inset:0;background-image:${escapeHtml(introVisual.panelPatternCss)};background-size:${escapeHtml(introVisual.panelPatternSizeCss)};border-radius:inherit;"></div>
            ${introVisual.panelClipPathCss === 'none' ? `<div aria-hidden="true" style="pointer-events:none;position:absolute;inset:5px;border:${escapeHtml(introVisual.panelInnerBorderCss)};border-radius:calc(${escapeHtml(introVisual.panelRadiusCss)} - 4px);opacity:${introVisual.decorationKind === 'cartoon' ? '0.65' : '0.85'};"></div>` : ''}
            ${introVisual.hasLeftSpineAccent ? `<div aria-hidden="true" style="pointer-events:none;position:absolute;left:11px;top:14px;bottom:14px;width:4px;border-radius:9999px;opacity:0.85;background:${escapeHtml(introVisual.accentColor)};"></div>` : ''}
            ${
              introVisual.decorationKind === 'scifi'
                ? `<svg aria-hidden="true" style="pointer-events:none;position:absolute;top:0;left:0;" width="18" height="18" viewBox="0 0 18 18"><line x1="0" y1="16.5" x2="16.5" y2="0" stroke="${escapeHtml(introVisual.accentColor)}" stroke-width="3" /></svg><svg aria-hidden="true" style="pointer-events:none;position:absolute;top:0;right:0;" width="18" height="18" viewBox="0 0 18 18"><line x1="1.5" y1="0" x2="18" y2="16.5" stroke="${escapeHtml(introVisual.accentColor)}" stroke-width="3" /></svg><svg aria-hidden="true" style="pointer-events:none;position:absolute;bottom:0;right:0;" width="18" height="18" viewBox="0 0 18 18"><line x1="18" y1="1.5" x2="1.5" y2="18" stroke="${escapeHtml(introVisual.accentColor)}" stroke-width="3" /></svg><svg aria-hidden="true" style="pointer-events:none;position:absolute;bottom:0;left:0;" width="18" height="18" viewBox="0 0 18 18"><line x1="0" y1="1.5" x2="16.5" y2="18" stroke="${escapeHtml(introVisual.accentColor)}" stroke-width="3" /></svg><span aria-hidden="true" style="pointer-events:none;position:absolute;top:10px;left:16px;width:12px;height:12px;border-top:2px solid ${escapeHtml(introVisual.accentColor)};border-left:2px solid ${escapeHtml(introVisual.accentColor)};opacity:0.8;"></span><span aria-hidden="true" style="pointer-events:none;position:absolute;bottom:10px;right:16px;width:12px;height:12px;border-bottom:2px solid ${escapeHtml(introVisual.accentColor)};border-right:2px solid ${escapeHtml(introVisual.accentColor)};opacity:0.8;"></span>`
                : introVisual.decorationKind === 'retro'
                  ? `<span aria-hidden="true" style="pointer-events:none;position:absolute;top:6px;left:6px;width:6px;height:6px;background:${escapeHtml(introVisual.accentColor)};"></span><span aria-hidden="true" style="pointer-events:none;position:absolute;top:6px;right:6px;width:6px;height:6px;background:${escapeHtml(introVisual.accentColor)};"></span><span aria-hidden="true" style="pointer-events:none;position:absolute;bottom:6px;left:6px;width:6px;height:6px;background:${escapeHtml(introVisual.accentColor)};"></span><span aria-hidden="true" style="pointer-events:none;position:absolute;bottom:6px;right:6px;width:6px;height:6px;background:${escapeHtml(introVisual.accentColor)};"></span>`
                  : introVisual.decorationKind === 'storybook'
                    ? `<span aria-hidden="true" style="pointer-events:none;position:absolute;top:10px;right:14px;font-size:11px;line-height:1;opacity:0.85;color:${escapeHtml(introVisual.accentColor)};">✦</span><span aria-hidden="true" style="pointer-events:none;position:absolute;bottom:10px;left:20px;font-size:10px;line-height:1;opacity:0.65;color:${escapeHtml(introVisual.accentColor)};">✦</span>`
                    : introVisual.decorationKind === 'magic'
                      ? `<span aria-hidden="true" style="pointer-events:none;position:absolute;top:10px;right:16px;font-size:12px;line-height:1;letter-spacing:0.1em;opacity:0.85;color:${escapeHtml(introVisual.accentColor)};">✦✧</span>`
                      : introVisual.decorationKind === 'cartoon'
                        ? `<span aria-hidden="true" style="pointer-events:none;position:absolute;top:8px;left:32px;right:32px;height:3px;border-radius:9999px;opacity:0.35;background:${introVisual.isLightUi ? '#FFFFFF' : escapeHtml(introVisual.accentColor)};"></span>`
                        : `<span aria-hidden="true" style="pointer-events:none;position:absolute;top:10px;right:14px;font-size:10px;line-height:1;opacity:0.75;color:${escapeHtml(introVisual.accentColor)};">◆</span>`
            }
            <div style="position:relative;display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:6px;">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <span style="display:inline-block;width:8px;height:8px;border-radius:${introVisual.decorationKind === 'retro' || introVisual.decorationKind === 'scifi' ? '1px' : '9999px'};${introVisual.decorationKind === 'mystery' ? 'transform:rotate(45deg);' : ''}background:${escapeHtml(introVisual.eyebrowColor)};flex-shrink:0;"></span>
                <div id="storyIntroMeta" style="font-size:11px;font-weight:700;letter-spacing:${escapeHtml(introVisual.eyebrowLetterSpacingCss)};text-transform:${escapeHtml(introVisual.eyebrowTextTransformCss)};color:${escapeHtml(introVisual.eyebrowColor)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
              </div>
              <div id="storyVoiceControls" style="display:none;align-items:center;gap:6px;flex-shrink:0;">
                <button id="storyVoiceToggleBtn" type="button" style="min-height:26px;height:26px;padding:0 10px;border-radius:${escapeHtml(introVisual.ctaRadiusCss)};background:${escapeHtml(introVisual.skipBgCss)};color:${escapeHtml(introVisual.skipFgColor)};border:${escapeHtml(introVisual.skipBorderCss)};font-size:11px;font-weight:700;">Озвучка вкл.</button>
                <button id="storyVoiceReplayBtn" type="button" style="min-height:26px;height:26px;padding:0 8px;border-radius:${escapeHtml(introVisual.ctaRadiusCss)};background:${escapeHtml(introVisual.skipBgCss)};color:${escapeHtml(introVisual.skipFgColor)};border:${escapeHtml(introVisual.skipBorderCss)};font-size:11px;font-weight:700;">Повтор</button>
              </div>
            </div>
            <h3 id="storyIntroTitle" style="position:relative;margin:0 0 6px 0;font-family:${escapeHtml(introVisual.displayFontCss)};letter-spacing:${escapeHtml(introVisual.titleLetterSpacingCss)};font-style:${escapeHtml(introVisual.titleFontStyleCss)};font-size:21px;line-height:1.2;font-weight:800;color:${escapeHtml(introVisual.titleColor)};display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;"></h3>
            <div style="position:relative;height:2px;width:64px;border-radius:9999px;background:${escapeHtml(introVisual.dividerCss)};margin-bottom:8px;"></div>
            <p id="storyIntroText" style="position:relative;margin:0 0 12px 0;font-size:15px;line-height:1.46;font-weight:500;color:${escapeHtml(introVisual.textColor)};white-space:pre-line;"></p>
            <div style="position:relative;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
              <button id="storySkipBtn" type="button" style="min-height:34px;height:34px;padding:0 14px;border-radius:${escapeHtml(introVisual.ctaRadiusCss)};background:${escapeHtml(introVisual.skipBgCss)};color:${escapeHtml(introVisual.skipFgColor)};border:${escapeHtml(introVisual.skipBorderCss)};font-size:12px;font-weight:800;">Пропустить</button>
              <button id="storyStartBtn" type="button" style="min-height:36px;height:36px;padding:0 18px;border-radius:${escapeHtml(introVisual.ctaRadiusCss)};background:${escapeHtml(introVisual.ctaBgCss)};color:${escapeHtml(introVisual.ctaFgColor)};border:${escapeHtml(introVisual.ctaBorderCss)};box-shadow:${escapeHtml(introVisual.ctaShadowCss)};font-size:13px;font-weight:800;">Начать приключение</button>
            </div>
          </div>
          </div>
        </div>
      </div>
      <div id="missionBriefingModal" role="dialog" aria-modal="true" style="display:none;position:absolute;inset:0;z-index:34;overflow:hidden;">
        <div class="logical-layer" style="pointer-events:auto;display:flex;align-items:center;justify-content:center;padding:24px;background:radial-gradient(circle at 50% 35%, rgba(16,44,52,0.72) 0%, rgba(10,22,28,0.88) 100%);">
          <div style="width:100%;max-width:600px;border-radius:24px;padding:24px;background:${escapeHtml(uiTokens.panelBg)};color:${escapeHtml(uiTokens.panelText)};border:2px solid ${escapeHtml(uiTokens.accentColor)};box-shadow:0 22px 55px rgba(0,0,0,0.45);text-align:left;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding-bottom:14px;border-bottom:1px solid ${escapeHtml(uiTokens.secondaryBorder)};">
              <div>
                <div id="missionBriefingMeta" style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:${escapeHtml(uiTokens.accentColor)};"></div>
                <h2 style="margin:4px 0 0 0;font-size:24px;line-height:1.15;font-weight:800;">ТВОЯ МИССИЯ</h2>
              </div>
            </div>
            <div id="missionBriefingList" style="margin-top:16px;display:flex;flex-direction:column;gap:8px;"></div>
            <div style="margin-top:20px;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
              <button id="missionBriefingSkipBtn" type="button" style="min-height:40px;padding:8px 16px;border-radius:12px;background:rgba(255,255,255,0.12);color:${escapeHtml(uiTokens.panelText)};border:1px solid ${escapeHtml(uiTokens.secondaryBorder)};font-size:12px;font-weight:800;">Пропустить</button>
              <button id="missionBriefingStartBtn" type="button" style="min-height:42px;padding:8px 22px;border-radius:12px;background:${escapeHtml(uiTokens.accentColor)};color:${escapeHtml(uiTokens.accentText)};font-size:14px;font-weight:800;">Начать приключение</button>
            </div>
          </div>
        </div>
      </div>
      <div id="levelSelectModal" role="dialog" aria-modal="true" style="display:none;position:absolute;inset:0;z-index:36;overflow:hidden;">
        <div class="logical-layer" style="pointer-events:auto;display:flex;align-items:center;justify-content:center;padding:24px;background:radial-gradient(circle at 50% 35%, rgba(16,44,52,0.74) 0%, rgba(10,22,28,0.9) 100%);">
          <div style="width:100%;max-width:680px;max-height:470px;border-radius:24px;padding:20px;display:flex;flex-direction:column;gap:14px;background:${escapeHtml(uiTokens.panelBg)};color:${escapeHtml(uiTokens.panelText)};border:2px solid ${escapeHtml(uiTokens.accentColor)};box-shadow:0 22px 55px rgba(0,0,0,0.45);text-align:left;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding-bottom:12px;border-bottom:1px solid ${escapeHtml(uiTokens.secondaryBorder)};">
              <div>
                <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:${escapeHtml(uiTokens.accentColor)};">Карта приключения</div>
                <h2 style="margin:4px 0 0 0;font-size:22px;line-height:1.15;font-weight:800;">Выбор уровня</h2>
              </div>
              <button id="levelSelectCloseBtn" type="button" style="min-height:34px;padding:6px 12px;border-radius:12px;background:rgba(255,255,255,0.12);color:${escapeHtml(uiTokens.panelText)};border:1px solid ${escapeHtml(uiTokens.secondaryBorder)};font-size:12px;font-weight:800;">Закрыть</button>
            </div>
            <div id="levelSelectList" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;overflow-y:auto;"></div>
          </div>
        </div>
      </div>
    </div>
    <div id="touchBar" class="touch-bar">
      <div id="dpadWrap" class="touch-dpad" style="display:${hasPlatformerLevel ? 'flex' : 'none'};">
        <button id="leftBtn" class="dir-btn" type="button" aria-label="Влево">←</button>
        <button id="rightBtn" class="dir-btn" type="button" aria-label="Вправо">→</button>
      </div>
      <div class="touch-actions">
        <button id="attackBtn" class="attack-btn" type="button" style="display:${hasHeroAttack ? 'inline-flex' : 'none'}; align-items:center; justify-content:center;">АТАКА</button>
        <button id="jumpBtn" class="jump-btn" type="button">▲ ПРЫЖОК</button>
      </div>
    </div>
    <div id="bottomUtilityBar" class="bottom-bar">
      <span id="controlsHint" style="font-size:11.5px; color:#5B737B; line-height:1.3;">${
        hasPlatformerLevel
          ? `Клавиатура: ←/→ или A/D — движение · Пробел/↑ — прыжок${hasHeroAttack ? ' · J/X/F — атака' : ''} · Пауза: P`
          : 'Клавиатура: Пробел / Стрелка вверх / Тап по экрану · Пауза: P'
      }</span>
      <div class="utility-dock">
        <div id="utilityMenuItems" class="utility-menu-items">
          <button id="guideToggleBtn" class="btn-ghost" type="button">Как играть</button>
          <button id="muteBtn" class="btn-ghost" type="button">Звук: Вкл.</button>
          <button id="pauseBtn" class="btn-ghost" type="button">Пауза</button>
        </div>
        <button id="fsMenuToggleBtn" class="btn-ghost fs-menu-toggle" type="button" aria-label="Настройки игры">⚙ Меню</button>
        <button id="fullscreenBtn" class="btn-ghost" type="button">На весь экран</button>
      </div>
    </div>

    <div id="welcomeIntroModal" class="welcome-modal" role="dialog" aria-modal="true">
      <div class="welcome-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid ${escapeHtml(uiTokens.secondaryBorder)};padding-bottom:12px;">
          <div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:${escapeHtml(uiTokens.accentColor)};">RENDERIA GAME STUDIO</div>
            <h2 style="margin:4px 0 0 0;font-size:22px;line-height:1.2;font-weight:800;">${safeTitle}</h2>
            <div style="margin-top:4px;font-size:13px;opacity:0.86;font-weight:600;">Автор игры: <strong>${safeAuthor}</strong></div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;line-height:1.45;">
          <div style="font-weight:800;color:${escapeHtml(uiTokens.accentColor)};">Как играть:</div>
          <div style="border-radius:14px;padding:10px 12px;background:rgba(15,23,42,0.22);border:1px solid ${escapeHtml(uiTokens.secondaryBorder)};">
            <div><strong>На компьютере:</strong> стрелки <strong>← / →</strong> или <strong>A / D</strong> — движение, <strong>Пробел / ↑</strong> — прыжок${hasHeroAttack ? ', <strong>J / X / F</strong> — атака' : ''}, <strong>P</strong> — пауза.</div>
            <div style="margin-top:6px;"><strong>На телефоне или планшете:</strong> поверни экран боком (горизонтально) и нажимай большие сенсорные кнопки внизу.</div>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px;">
          <button id="welcomeUnderstandBtn" type="button" style="min-height:44px;padding:10px 24px;border-radius:14px;background:${escapeHtml(uiTokens.accentColor)};color:${escapeHtml(uiTokens.accentText)};font-size:15px;font-weight:800;">Понял</button>
        </div>
      </div>
    </div>
  </div>

  <div id="rotateHint" class="rotate-overlay hidden">
    <div style="font-size:40px;">↻</div>
    <h2 style="margin:0; font-size:20px;">Поверни телефон боком, чтобы играть удобнее!</h2>
    <p style="margin:0; font-size:14px; opacity:0.88; max-width:340px;">Эта горизонтальная игра рассчитана на экран телефона или планшета в альбомном режиме — так видны все платформы и удобнее нажимать кнопки.</p>
    <button id="rotateFullscreenBtn" type="button" style="min-height:44px;padding:10px 20px;border-radius:14px;background:${escapeHtml(uiTokens.accentColor)};color:${escapeHtml(uiTokens.accentText)};font-size:14px;font-weight:800;">Перевернуть и открыть на весь экран</button>
    <button id="dismissRotateBtn" class="btn-ghost" type="button" style="background:rgba(255,255,255,0.14);color:#FFFFFF;border-color:rgba(255,255,255,0.28);">Попробовать играть всё равно</button>
  </div>

  <script>
    ${STANDALONE_RUNNER_JS}
  </script>
  <script>
    (function() {
      var GAME_CONFIG = ${JSON.stringify(
        cfg.introStory?.text
          ? {
              ...cfg,
              introStory: {
                ...cfg.introStory,
                text: sanitizeIntroStoryText(cfg.introStory.text),
              },
            }
          : cfg,
      ).replace(/</g, '\\u003c')};
      var ASSET_URLS = ${JSON.stringify(assetUrls).replace(/</g, '\\u003c')};
      var CUSTOM_AUDIO = ${JSON.stringify(customAudioData).replace(/</g, '\\u003c')};
      var DISPLAY_CFG = ${JSON.stringify(displayCfg).replace(/</g, '\\u003c')};
      var RESOLVED_START_BY_DEVICE = ${JSON.stringify(resolvedStartByDevice).replace(/</g, '\\u003c')};
      var RESOLVED_ZONES_BY_DEVICE = ${JSON.stringify(resolvedZonesByDevice).replace(/</g, '\\u003c')};
      var RESOLVED_INTRO_BY_DEVICE = ${JSON.stringify(resolvedIntroByDevice).replace(/</g, '\\u003c')};
      var RESOLVED_TOUCH_BY_DEVICE = ${JSON.stringify(resolvedTouchByDevice).replace(/</g, '\\u003c')};
      var RESOLVED_BGFIT_BY_DEVICE = ${JSON.stringify(resolvedBgFitByDevice).replace(/</g, '\\u003c')};
      var RESOLVED_BGSCALE_BY_DEVICE = ${JSON.stringify(resolvedBgScaleByDevice).replace(/</g, '\\u003c')};
      var RESOLVED_INTRO_BGSCALE_BY_DEVICE = ${JSON.stringify(resolvedIntroBgScaleByDevice).replace(/</g, '\\u003c')};
      var RESOLVED_LEVEL_BGSCALE_BY_DEVICE = ${JSON.stringify(resolvedLevelBgScaleByDevice).replace(/</g, '\\u003c')};
      var RESOLVED_MODALSCALE_BY_DEVICE = ${JSON.stringify(resolvedModalScaleByDevice).replace(/</g, '\\u003c')};
      var UI_CFG = ${exportedUi.configJson};
      var UI_ICONS = ${exportedUi.iconsJson};

      var gameShell = document.getElementById('gameShell');
      var stage = document.getElementById('gameStage');
      var bgCanvas = document.getElementById('bgCanvas');
      var canvas = document.getElementById('gameCanvas');
      var menuSlot = document.getElementById('menuStartSlot');
      var menuPlayBtn = document.getElementById('menuPlayBtn');
      var menuLevelSelectWrap = document.getElementById('menuLevelSelectWrap');
      var menuLevelSelectBtn = document.getElementById('menuLevelSelectBtn');
      var rgsUiRoot = document.getElementById('rgsUiRoot');
      var rgsHealthPanel = document.getElementById('rgsHealthPanel');
      var MISSION_BRIEFINGS = ${JSON.stringify(missionBriefings).replace(/</g, '\\u003c')};
      var HAS_MULTIPLE_LEVELS = ${JSON.stringify(hasMultipleLevels)};
      var rgsGoalPanel = document.getElementById('rgsGoalPanel');
      var rgsGoalText = document.getElementById('rgsGoalText');
      var rgsMissionSubtasks = document.getElementById('rgsMissionSubtasks');
      var rgsGoalFill = document.getElementById('rgsGoalFill');
      var rgsTimerPanel = document.getElementById('rgsTimerPanel');
      var rgsTimerVal = document.getElementById('rgsTimerVal');
      var rgsCompactGoalPanel = document.getElementById('rgsCompactGoalPanel');
      var rgsCompactGoalText = document.getElementById('rgsCompactGoalText');
      var rgsStatsGroup = document.getElementById('rgsStatsGroup');
      var rgsCoinsPanel = document.getElementById('rgsCoinsPanel');
      var rgsCoinsScoreDiv = document.getElementById('rgsCoinsScoreDiv');
      var rgsCoinsVal = document.getElementById('rgsCoinsVal');
      var rgsScorePanel = document.getElementById('rgsScorePanel');
      var rgsScoreLevelDiv = document.getElementById('rgsScoreLevelDiv');
      var rgsScoreVal = document.getElementById('rgsScoreVal');
      var rgsLevelPanel = document.getElementById('rgsLevelPanel');
      var rgsLevelName = document.getElementById('rgsLevelName');
      var rgsLevelRatio = document.getElementById('rgsLevelRatio');
      var rgsLevelFill = document.getElementById('rgsLevelFill');
      var rgsHudPauseBtn = document.getElementById('rgsHudPauseBtn');
      var rgsBossBar = document.getElementById('rgsBossBar');
      var rgsBossName = document.getElementById('rgsBossName');
      var rgsBossHpRatio = document.getElementById('rgsBossHpRatio');
      var rgsBossFill = document.getElementById('rgsBossFill');
      var rgsToastBanner = document.getElementById('rgsToastBanner');
      var overlay = document.getElementById('stateOverlay');
      var ovEmblem = document.getElementById('ovEmblem');
      var ovTitle = document.getElementById('ovTitle');
      var ovSub = document.getElementById('ovSub');
      var ovCoinsVal = document.getElementById('ovCoinsVal');
      var ovScoreVal = document.getElementById('ovScoreVal');
      var ovMissionStats = document.getElementById('ovMissionStats');
      var ovMissionList = document.getElementById('ovMissionList');
      var ovBonusMeta = document.getElementById('ovBonusMeta');
      var ovBonusList = document.getElementById('ovBonusList');
      var ovActions = document.getElementById('ovActions');
      var muteBtn = document.getElementById('muteBtn');
      var guideToggleBtn = document.getElementById('guideToggleBtn');
      var pauseBtn = document.getElementById('pauseBtn');
      var fullscreenBtn = document.getElementById('fullscreenBtn');
      var bottomUtilityBar = document.getElementById('bottomUtilityBar');
      var fsMenuToggleBtn = document.getElementById('fsMenuToggleBtn');
      var welcomeIntroModal = document.getElementById('welcomeIntroModal');
      var welcomeUnderstandBtn = document.getElementById('welcomeUnderstandBtn');
      var jumpBtn = document.getElementById('jumpBtn');
      var attackBtn = document.getElementById('attackBtn');
      var leftBtn = document.getElementById('leftBtn');
      var rightBtn = document.getElementById('rightBtn');
      var dpadWrap = document.getElementById('dpadWrap');
      var controlsHint = document.getElementById('controlsHint');
      var rotateHint = document.getElementById('rotateHint');
      var rotateFullscreenBtn = document.getElementById('rotateFullscreenBtn');
      var dismissRotateBtn = document.getElementById('dismissRotateBtn');
      var rotateDismissed = false;
      function isTouchDeviceDetected() {
        var coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        return Boolean(('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0) || coarse);
      }
      function tryLockLandscapeOrientation() {
        try {
          if (screen.orientation && typeof screen.orientation.lock === 'function') {
            var p = screen.orientation.lock('landscape');
            if (p && typeof p.catch === 'function') p.catch(function(){});
          }
        } catch (err) {}
      }
      function tryUnlockOrientation() {
        try {
          if (screen.orientation && typeof screen.orientation.unlock === 'function') {
            screen.orientation.unlock();
          }
        } catch (err) {}
      }
      function openWelcomeModal() {
        if (!welcomeIntroModal) return;
        welcomeIntroModal.classList.remove('hidden');
        if (bottomUtilityBar) bottomUtilityBar.classList.remove('is-expanded');
      }
      if (guideToggleBtn) {
        guideToggleBtn.addEventListener('click', openWelcomeModal);
      }
      if (fsMenuToggleBtn && bottomUtilityBar) {
        fsMenuToggleBtn.addEventListener('click', function(e) {
          e.stopPropagation();
          bottomUtilityBar.classList.toggle('is-expanded');
        });
      }
      document.addEventListener('click', function(e) {
        if (bottomUtilityBar && bottomUtilityBar.classList.contains('is-expanded')) {
          if (!bottomUtilityBar.contains(e.target)) {
            bottomUtilityBar.classList.remove('is-expanded');
          }
        }
      });

      var ambientBgEl = document.getElementById('ambientBg');
      function setAmbientBgByRef(ref) {
        if (!ambientBgEl) return;
        var resolved = (ref && ASSET_URLS[ref]) || (INTRO_BG_REF && ASSET_URLS[INTRO_BG_REF]) || '';
        if (resolved) {
          if (ambientBgEl.getAttribute('src') !== resolved) ambientBgEl.src = resolved;
          ambientBgEl.style.visibility = 'visible';
        } else {
          ambientBgEl.style.visibility = 'hidden';
        }
      }
      setAmbientBgByRef(
        (GAME_CONFIG.startScreen && (GAME_CONFIG.startScreen.startScreenArtworkRef || GAME_CONFIG.startScreen.backgroundRef)) || INTRO_BG_REF
      );
      var activeExportDevice = 'desktop';
      var lastCropXLogical = 0;
      var lastCropYLogical = 0;
      function detectExportDeviceMode() {
        var coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        var isTouch = Boolean(('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0) || coarse);
        var vw = window.innerWidth || ${LOGICAL_STAGE_WIDTH};
        var vh = window.innerHeight || ${LOGICAL_STAGE_HEIGHT};
        var maxDim = Math.max(vw, vh);
        var minDim = Math.min(vw, vh);
        var ratio = maxDim / Math.max(1, minDim);
        if (isTouch) {
          if (minDim >= 600 && ratio < 1.68) return 'tablet';
          return 'phone';
        }
        if (vh > 0 && (vw / vh) < 1.5 && vw <= 1180) return 'tablet';
        return 'desktop';
      }
      function applyIntroPanelGeometry(cropX, cropY, dev) {
        var vp = document.getElementById('storyIntroViewport');
        var panel = document.getElementById('storyIntroPanel');
        var introLayout = (RESOLVED_INTRO_BY_DEVICE && RESOLVED_INTRO_BY_DEVICE[dev]) || {
          panelPosition: 'center',
          panelVerticalAlign: 'bottom',
          panelOffsetY: 0,
          panelScale: 1
        };
        var safeCropX = Math.max(0, Math.min(200, Math.round(cropX || 0)));
        var safeCropY = Math.max(0, Math.min(180, Math.round(cropY || 0)));
        var visibleW = ${LOGICAL_STAGE_WIDTH} - safeCropX * 2;
        var visibleH = ${LOGICAL_STAGE_HEIGHT} - safeCropY * 2;
        if (vp) {
          vp.style.left = safeCropX + 'px';
          vp.style.top = safeCropY + 'px';
          vp.style.width = visibleW + 'px';
          vp.style.height = visibleH + 'px';
        }
        if (!panel) return;
        var isLeftPos = introLayout.panelPosition === 'left';
        var len = (storyIntroText && storyIntroText.textContent) ? storyIntroText.textContent.length : 0;
        var vAlign = introLayout.panelVerticalAlign || 'bottom';
        var offsetY = Number(introLayout.panelOffsetY || 0);
        var pScale = Number(introLayout.panelScale || 1);
        panel.style.left = isLeftPos ? '28px' : '50%';
        panel.style.width = isLeftPos ? (len > 340 ? '540px' : '500px') : (len > 340 ? '748px' : '700px');
        panel.style.maxWidth = isLeftPos
          ? (safeCropX > 20 ? 'calc(100% - 44px)' : '58%')
          : (safeCropX > 20 ? 'calc(100% - 36px)' : (len > 340 ? '82%' : '74%'));
        if (vAlign === 'top') {
          panel.style.bottom = '';
          panel.style.top = Math.max(12, Math.min(visibleH - 130, 22 + offsetY)) + 'px';
        } else if (vAlign === 'center') {
          panel.style.bottom = '';
          panel.style.top = Math.max(70, Math.min(visibleH - 70, Math.round(visibleH / 2) + offsetY)) + 'px';
        } else {
          panel.style.top = '';
          panel.style.bottom = Math.max(14, Math.min(visibleH - 140, 20 - offsetY)) + 'px';
        }
        var tParts = [];
        if (!isLeftPos) tParts.push('translateX(-50%)');
        if (vAlign === 'center') tParts.push('translateY(-50%)');
        if (pScale !== 1) tParts.push('scale(' + pScale + ')');
        panel.style.transform = tParts.length ? tParts.join(' ') : 'none';
        panel.style.transformOrigin = (isLeftPos ? 'left' : 'center') + ' ' + (vAlign === 'center' ? 'center' : (vAlign === 'top' ? 'top' : 'bottom'));
      }
      function applyStartSlotGeometry(cropX, cropY, dev) {
        if (!menuSlot) return;
        var data = (RESOLVED_ZONES_BY_DEVICE && RESOLVED_ZONES_BY_DEVICE[dev]) || null;
        if (!data || !data.zones || !data.metrics) return;
        var halfW = (data.metrics.estimatedWidth || 180) / 2;
        var halfH = (data.metrics.estimatedHeight || 52) / 2;
        var cx = Math.max(cropX + halfW + 14, Math.min(${LOGICAL_STAGE_WIDTH} - cropX - halfW - 14, data.zones.buttonCenterX));
        var cy = Math.max(cropY + halfH + 14, Math.min(${LOGICAL_STAGE_HEIGHT} - cropY - halfH - 14, data.zones.buttonCenterY));
        menuSlot.style.left = Math.round(cx) + 'px';
        menuSlot.style.top = Math.round(cy) + 'px';
        menuSlot.style.right = '';
        menuSlot.style.bottom = '';
        menuSlot.style.transform = 'translate(-50%, -50%)';
        var scaleEl = menuSlot.querySelector('.btn-start-scale');
        if (scaleEl) {
          scaleEl.style.transform = 'scale(' + (data.metrics.scale || 1) + ')';
          scaleEl.style.transformOrigin = 'center center';
        }
      }
      function clampBgScale(v) {
        var n = Number(v);
        if (!Number.isFinite(n)) return 1;
        return Math.max(0.75, Math.min(1.4, n));
      }
      function isExportFullscreenActive() {
        var nativeFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        var fallbackFs = Boolean(gameShell && gameShell.classList.contains('is-fullscreen'));
        return nativeFs || fallbackFs;
      }
      function syncModalScrim() {
        var scrim = document.getElementById('fullscreenModalScrim');
        if (!scrim) return;
        var ovOpen = Boolean(overlay && overlay.style.display && overlay.style.display !== 'none');
        var show = isExportFullscreenActive() && (briefingOpen || levelSelectOpen || ovOpen);
        scrim.style.display = show ? 'block' : 'none';
      }
      function syncBgCanvasParent() {
        if (!bgCanvas || !gameShell || !stage) return;
        var fs = isExportFullscreenActive();
        if (fs) {
          if (bgCanvas.parentElement !== gameShell) {
            gameShell.insertBefore(bgCanvas, stage);
          }
        } else {
          if (bgCanvas.parentElement !== stage) {
            stage.insertBefore(bgCanvas, canvas || stage.firstChild);
          }
        }
        syncModalScrim();
      }
      function applyIntroBgStyle(dev) {
        var bgFit = (RESOLVED_BGFIT_BY_DEVICE && RESOLVED_BGFIT_BY_DEVICE[dev]) || DISPLAY_CFG.backgroundFit || 'cover-bleed';
        var introBgScale = clampBgScale((RESOLVED_INTRO_BGSCALE_BY_DEVICE && RESOLVED_INTRO_BGSCALE_BY_DEVICE[dev]) != null ? RESOLVED_INTRO_BGSCALE_BY_DEVICE[dev] : 1);
        var marginPct = Math.max(1, Math.min(5, Number(DISPLAY_CFG.edgeMarginPct || 2)));
        var isSoft = bgFit === 'soft-margin';
        var showAmbient = isSoft || introBgScale < 1;
        var imgIds = ['storyIntroBg', 'storyIntroExtBg'];
        var ambIds = ['storyIntroBgAmbient', 'storyIntroExtBgAmbient'];
        for (var i = 0; i < imgIds.length; i++) {
          var imgEl = document.getElementById(imgIds[i]);
          if (imgEl) {
            if (isSoft) {
              imgEl.style.inset = marginPct + '%';
              imgEl.style.width = (100 - marginPct * 2) + '%';
              imgEl.style.height = (100 - marginPct * 2) + '%';
              imgEl.style.objectFit = 'contain';
              imgEl.style.borderRadius = '10px';
            } else {
              imgEl.style.inset = '0';
              imgEl.style.width = '100%';
              imgEl.style.height = '100%';
              imgEl.style.objectFit = 'cover';
              imgEl.style.borderRadius = '0';
            }
            imgEl.style.transform = introBgScale !== 1 ? ('scale(' + introBgScale + ')') : 'none';
            imgEl.style.transformOrigin = 'center center';
          }
          var ambEl = document.getElementById(ambIds[i]);
          if (ambEl) {
            var hasSrc = Boolean(ambEl.getAttribute('src'));
            ambEl.style.display = (showAmbient && hasSrc) ? 'block' : 'none';
          }
        }
      }
      function applyDeviceAdaptation(cropX, cropY) {
        var dev = detectExportDeviceMode();
        var prevDev = activeExportDevice;
        activeExportDevice = dev;
        var bgFit = (RESOLVED_BGFIT_BY_DEVICE && RESOLVED_BGFIT_BY_DEVICE[dev]) || DISPLAY_CFG.backgroundFit || 'cover-bleed';
        var menuBgScale = clampBgScale((RESOLVED_BGSCALE_BY_DEVICE && RESOLVED_BGSCALE_BY_DEVICE[dev]) != null ? RESOLVED_BGSCALE_BY_DEVICE[dev] : 1);
        var levelBgScale = clampBgScale((RESOLVED_LEVEL_BGSCALE_BY_DEVICE && RESOLVED_LEVEL_BGSCALE_BY_DEVICE[dev]) != null ? RESOLVED_LEVEL_BGSCALE_BY_DEVICE[dev] : 1);
        var modalScale = Math.max(0.85, Math.min(1.35, Number((RESOLVED_MODALSCALE_BY_DEVICE && RESOLVED_MODALSCALE_BY_DEVICE[dev]) || 1)));
        var touchCfg = (RESOLVED_TOUCH_BY_DEVICE && RESOLVED_TOUCH_BY_DEVICE[dev]) || DISPLAY_CFG;
        syncBgCanvasParent();
        if (gameShell) {
          gameShell.classList.toggle('bg-fit-cover-bleed', bgFit === 'cover-bleed');
          gameShell.classList.toggle('bg-fit-soft-margin', bgFit === 'soft-margin');
          gameShell.classList.toggle('touch-move-right', touchCfg.touchMoveSide === 'right');
          gameShell.classList.toggle('touch-move-left', touchCfg.touchMoveSide !== 'right');
          gameShell.classList.toggle('touch-scale-compact', touchCfg.touchButtonScale === 'compact');
          gameShell.classList.toggle('touch-scale-normal', touchCfg.touchButtonScale === 'normal');
          gameShell.classList.toggle('touch-scale-large', touchCfg.touchButtonScale === 'large');
          var tOpacity = touchCfg.touchButtonOpacity || DISPLAY_CFG.touchButtonOpacity || 'medium';
          gameShell.classList.toggle('touch-opacity-light', tOpacity === 'light');
          gameShell.classList.toggle('touch-opacity-medium', tOpacity === 'medium');
          gameShell.classList.toggle('touch-opacity-solid', tOpacity === 'solid');
        }
        if (typeof engine !== 'undefined' && engine && engine.setBgDisplayConfig) {
          engine.setBgDisplayConfig({
            bgFit: bgFit,
            menuBgScale: menuBgScale,
            levelBgScale: levelBgScale,
            edgeMarginPct: Number(DISPLAY_CFG.edgeMarginPct || 2)
          });
        }
        applyIntroBgStyle(dev);
        var hudWrapEl = document.getElementById('rgsHudWrap');
        if (hudWrapEl) {
          hudWrapEl.style.paddingTop = Math.max(12, cropY + 10) + 'px';
          hudWrapEl.style.paddingLeft = Math.max(14, cropX + 12) + 'px';
          hudWrapEl.style.paddingRight = Math.max(14, cropX + 12) + 'px';
        }
        if (rgsBossBar) {
          rgsBossBar.style.bottom = Math.max(12, cropY + 12) + 'px';
        }
        if (overlay) {
          overlay.style.paddingTop = Math.max(14, cropY + 10) + 'px';
          overlay.style.paddingBottom = Math.max(14, cropY + 10) + 'px';
          overlay.style.paddingLeft = Math.max(14, cropX + 12) + 'px';
          overlay.style.paddingRight = Math.max(14, cropX + 12) + 'px';
          overlay.style.setProperty('--rgs-card-maxw', Math.round(490 * Math.min(1.28, modalScale)) + 'px');
          overlay.style.setProperty('--rgs-card-pady', Math.max(12, Math.round(16 * modalScale)) + 'px');
          overlay.style.setProperty('--rgs-card-padx', Math.max(16, Math.round(22 * modalScale)) + 'px');
          overlay.style.setProperty('--rgs-card-gap', Math.max(8, Math.round(10 * modalScale)) + 'px');
          overlay.style.setProperty('--rgs-modal-title-fs', Math.round(22 * Math.min(1.2, modalScale)) + 'px');
          overlay.style.setProperty('--rgs-modal-sub-fs', Number((12.5 * Math.min(1.18, modalScale)).toFixed(1)) + 'px');
          overlay.style.setProperty('--rgs-modal-btn-minh', Math.max(44, Math.round(44 * modalScale)) + 'px');
          overlay.style.setProperty('--rgs-modal-btn-pady', Math.max(8, Math.round(9 * modalScale)) + 'px');
          overlay.style.setProperty('--rgs-modal-btn-padx', Math.max(14, Math.round(18 * modalScale)) + 'px');
          overlay.style.setProperty('--rgs-modal-btn-font', Number((13.5 * Math.min(1.24, modalScale)).toFixed(1)) + 'px');
        }
        var tb = document.getElementById('touchBar');
        if (tb && gameShell && gameShell.classList.contains('is-touch-device')) {
          var bPx = Number(touchCfg.touchButtonBottomPx || 14);
          var sPx = Number(touchCfg.touchButtonSidePx || 16);
          tb.style.paddingBottom = 'max(' + bPx + 'px, env(safe-area-inset-bottom))';
          tb.style.paddingLeft = 'max(' + sPx + 'px, env(safe-area-inset-left))';
          tb.style.paddingRight = 'max(' + sPx + 'px, env(safe-area-inset-right))';
        } else if (tb) {
          tb.style.paddingBottom = '';
          tb.style.paddingLeft = '';
          tb.style.paddingRight = '';
        }
        if (dev !== prevDev && RESOLVED_START_BY_DEVICE && RESOLVED_START_BY_DEVICE[dev]) {
          GAME_CONFIG.startScreen = RESOLVED_START_BY_DEVICE[dev];
          if (typeof engine !== 'undefined' && engine && engine.updateConfig) {
            engine.updateConfig(GAME_CONFIG, ASSET_URLS, CUSTOM_AUDIO);
          }
        }
        applyStartSlotGeometry(cropX, cropY, dev);
        applyIntroPanelGeometry(cropX, cropY, dev);
      }
      function syncStageScale() {
        if (!stage) return;
        var w = stage.clientWidth;
        var h = stage.clientHeight;
        var stageScale = w > 0 ? (w / ${LOGICAL_STAGE_WIDTH}) : 1;
        if (w > 0) {
          stage.style.setProperty('--stage-scale', String(stageScale));
        }
        var visW = window.innerWidth || w;
        var visH = window.innerHeight || h;
        var cropX = stageScale > 0 && w > visW + 2 ? Math.max(0, Math.min(200, Math.round((w - visW) / 2 / stageScale))) : 0;
        var cropY = stageScale > 0 && h > visH + 2 ? Math.max(0, Math.min(180, Math.round((h - visH) / 2 / stageScale))) : 0;
        lastCropXLogical = cropX;
        lastCropYLogical = cropY;
        if (gameShell && window.innerHeight > 0) {
          var vRatio = window.innerWidth / window.innerHeight;
          var targetR = ${LOGICAL_STAGE_WIDTH} / ${LOGICAL_STAGE_HEIGHT};
          gameShell.classList.toggle('is-wider-than-16-9', vRatio > targetR + 0.04);
          gameShell.classList.toggle('is-taller-than-16-9', vRatio < targetR - 0.04);
        }
        applyDeviceAdaptation(cropX, cropY);
      }
      syncStageScale();
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(syncStageScale).observe(stage);
      } else {
        window.addEventListener('resize', syncStageScale);
      }
      window.addEventListener('resize', syncStageScale);

      function syncOrientationHint() {
        var portraitMobileOrTablet = (isTouchDeviceDetected() && window.innerHeight > window.innerWidth) || (window.innerWidth < 768 && window.innerHeight > window.innerWidth);
        if (!portraitMobileOrTablet) rotateDismissed = false;
        if (portraitMobileOrTablet && !rotateDismissed) rotateHint.classList.remove('hidden');
        else rotateHint.classList.add('hidden');
      }
      syncOrientationHint();
      window.addEventListener('resize', syncOrientationHint);
      window.addEventListener('orientationchange', syncOrientationHint);
      dismissRotateBtn.addEventListener('click', function() {
        rotateDismissed = true;
        rotateHint.classList.add('hidden');
      });

      var storyIntroModal = document.getElementById('storyIntroModal');
      var storyIntroBg = document.getElementById('storyIntroBg');
      var storyIntroBgAmbient = document.getElementById('storyIntroBgAmbient');
      var storyIntroExtBg = document.getElementById('storyIntroExtBg');
      var storyIntroExtBgAmbient = document.getElementById('storyIntroExtBgAmbient');
      var storyIntroMeta = document.getElementById('storyIntroMeta');
      var storyIntroTitle = document.getElementById('storyIntroTitle');
      var storyIntroText = document.getElementById('storyIntroText');
      var storyVoiceControls = document.getElementById('storyVoiceControls');
      var storyVoiceToggleBtn = document.getElementById('storyVoiceToggleBtn');
      var storyVoiceReplayBtn = document.getElementById('storyVoiceReplayBtn');
      var storySkipBtn = document.getElementById('storySkipBtn');
      var storyStartBtn = document.getElementById('storyStartBtn');
      var missionBriefingModal = document.getElementById('missionBriefingModal');
      var missionBriefingMeta = document.getElementById('missionBriefingMeta');
      var missionBriefingList = document.getElementById('missionBriefingList');
      var missionBriefingSkipBtn = document.getElementById('missionBriefingSkipBtn');
      var missionBriefingStartBtn = document.getElementById('missionBriefingStartBtn');
      var levelSelectModal = document.getElementById('levelSelectModal');
      var levelSelectList = document.getElementById('levelSelectList');
      var levelSelectCloseBtn = document.getElementById('levelSelectCloseBtn');
      var INTRO_BG_REF = ${JSON.stringify(resolvedIntroBgRef).replace(/</g, '\\u003c')};
      var storyOpen = false;
      var briefingOpen = false;
      var levelSelectOpen = false;
      var levelSelectFromMenu = true;
      var selectedStartLevelIdx = 0;
      var lastSnapRef = null;
      var launchLocked = false;
      var introVoiceMuted = false;
      var introVoiceAudio = null;
      var introVoiceNonce = 0;

      function stopIntroVoice() {
        introVoiceNonce += 1;
        if (introVoiceAudio) {
          try {
            introVoiceAudio.pause();
            introVoiceAudio.currentTime = 0;
          } catch(e) {}
          introVoiceAudio = null;
        }
        if (typeof engine !== 'undefined' && engine && engine.setMusicDucked) {
          engine.setMusicDucked(false);
        }
      }

      function updateIntroVoiceBtnLabel() {
        if (storyVoiceToggleBtn) {
          storyVoiceToggleBtn.textContent = introVoiceMuted ? 'Озвучка выкл.' : 'Озвучка вкл.';
        }
      }

      function startIntroVoice() {
        stopIntroVoice();
        var intro = GAME_CONFIG.introStory;
        if (!intro || !intro.voiceEnabled || introVoiceMuted) return;
        if (GAME_CONFIG.audio && GAME_CONFIG.audio.enabled === false) return;
        var audioRef = intro.audioAssetId;
        if (!audioRef || !CUSTOM_AUDIO[audioRef]) return;
        var myNonce = introVoiceNonce;
        try {
          var audio = new Audio(CUSTOM_AUDIO[audioRef]);
          introVoiceAudio = audio;
          audio.onended = function() {
            if (introVoiceNonce === myNonce) {
              introVoiceAudio = null;
              if (typeof engine !== 'undefined' && engine && engine.setMusicDucked) {
                engine.setMusicDucked(false);
              }
            }
          };
          if (typeof engine !== 'undefined' && engine && engine.setMusicDucked) {
            engine.setMusicDucked(true);
          }
          audio.play().catch(function(){
            if (typeof engine !== 'undefined' && engine && engine.setMusicDucked) {
              engine.setMusicDucked(false);
            }
          });
        } catch(e) {}
      }
      var prevLives = -1;
      var prevCoins = 0;
      var prevScoreTarget = 0;
      var displayedScore = 0;
      var scoreAnimRaf = 0;

      function animateScoreTo(target) {
        if (target > prevScoreTarget && rgsScoreVal) {
          rgsScoreVal.classList.remove('rgs-score-pop');
          void rgsScoreVal.offsetWidth;
          rgsScoreVal.classList.add('rgs-score-pop');
        }
        prevScoreTarget = target;
        if (target === displayedScore) {
          if (rgsScoreVal) rgsScoreVal.textContent = String(target);
          return;
        }
        if (scoreAnimRaf) cancelAnimationFrame(scoreAnimRaf);
        var startVal = displayedScore;
        var diff = target - startVal;
        var startTs = performance.now();
        var dur = Math.min(260, Math.max(90, Math.abs(diff) * 14));
        function step(now) {
          var t = Math.min(1, (now - startTs) / dur);
          var eased = 1 - Math.pow(1 - t, 3);
          displayedScore = Math.round(startVal + diff * eased);
          if (rgsScoreVal) rgsScoreVal.textContent = String(displayedScore);
          if (t < 1) scoreAnimRaf = requestAnimationFrame(step);
        }
        scoreAnimRaf = requestAnimationFrame(step);
      }

      function makeOvBtn(cls, iconHtml, label, onClick) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = cls;
        btn.innerHTML = (iconHtml ? '<span style="width:16px;height:16px;display:inline-flex;">' + iconHtml + '</span>' : '') + '<span></span>';
        btn.querySelector('span:last-child').textContent = label;
        btn.addEventListener('click', onClick);
        return btn;
      }

      var initialExportDev = detectExportDeviceMode();
      activeExportDevice = initialExportDev;
      if (RESOLVED_START_BY_DEVICE && RESOLVED_START_BY_DEVICE[initialExportDev]) {
        GAME_CONFIG.startScreen = RESOLVED_START_BY_DEVICE[initialExportDev];
      }
      var engine = window.RenderiaRunnerEngine.createRunnerEngine({
        canvas: canvas,
        bgCanvas: bgCanvas,
        bgDisplayConfig: {
          bgFit: (RESOLVED_BGFIT_BY_DEVICE && RESOLVED_BGFIT_BY_DEVICE[initialExportDev]) || DISPLAY_CFG.backgroundFit || 'cover-bleed',
          menuBgScale: clampBgScale((RESOLVED_BGSCALE_BY_DEVICE && RESOLVED_BGSCALE_BY_DEVICE[initialExportDev]) != null ? RESOLVED_BGSCALE_BY_DEVICE[initialExportDev] : 1),
          levelBgScale: clampBgScale((RESOLVED_LEVEL_BGSCALE_BY_DEVICE && RESOLVED_LEVEL_BGSCALE_BY_DEVICE[initialExportDev]) != null ? RESOLVED_LEVEL_BGSCALE_BY_DEVICE[initialExportDev] : 1),
          edgeMarginPct: Number(DISPLAY_CFG.edgeMarginPct || 2)
        },
        config: GAME_CONFIG,
        assetUrls: ASSET_URLS,
        customAudioData: CUSTOM_AUDIO,
        initialState: 'menu',
        autoStartMenuAudio: true,
        allowPhysicsDiagnostics: false,
        useExternalThemedHud: true,
        onStateChange: function(snap) {
          lastSnapRef = snap;
          if (dpadWrap && controlsHint) {
            var isPlat = snap.gameplayMode === 'platformer';
            dpadWrap.style.display = isPlat ? 'flex' : 'none';
            if (attackBtn) {
              attackBtn.style.display = isPlat && snap.hasHeroAttack ? 'inline-flex' : 'none';
            }
            controlsHint.textContent = isPlat
              ? 'Клавиатура: ←/→ или A/D — движение · Пробел/↑ — прыжок' + (snap.hasHeroAttack ? ' · J/X/F — атака' : '') + ' · Пауза: P'
              : 'Клавиатура: Пробел / Стрелка вверх / Тап по экрану · Пауза: P';
          }
          menuSlot.style.display = snap.mode === 'menu' ? 'block' : 'none';
          if (gameShell) {
            gameShell.classList.toggle('is-menu-mode', snap.mode === 'menu' || snap.mode === 'ready');
          }
          if (menuLevelSelectWrap) {
            menuLevelSelectWrap.style.display = snap.mode === 'menu' ? 'block' : 'none';
          }
          if (rgsUiRoot) {
            rgsUiRoot.style.display = (snap.mode === 'menu' || snap.mode === 'ready') ? 'none' : 'block';
          }
          if (snap.mode === 'menu' || snap.mode === 'ready') {
            launchLocked = false;
            storyOpen = false;
            briefingOpen = false;
            if (gameShell) gameShell.classList.remove('is-story-open');
            stopIntroVoice();
            if (storyIntroModal) storyIntroModal.style.display = 'none';
            if (missionBriefingModal) missionBriefingModal.style.display = 'none';
            prevLives = snap.lives;
            prevCoins = 0;
            displayedScore = snap.score;
            prevScoreTarget = snap.score;
            return;
          }
          if (storyOpen) {
            storyOpen = false;
            if (gameShell) gameShell.classList.remove('is-story-open');
            if (storyIntroModal) storyIntroModal.style.display = 'none';
          }
          if (briefingOpen) {
            briefingOpen = false;
            if (missionBriefingModal) missionBriefingModal.style.display = 'none';
          }

          var vis = UI_CFG.visibility || {};
          var maxL = Math.max(1, snap.maxLives || 3);
          var curL = Math.max(0, Math.min(maxL, snap.lives));
          if (rgsHealthPanel) {
            rgsHealthPanel.style.display = (vis.showHealth !== false || vis.showLives !== false) ? 'inline-flex' : 'none';
            if (vis.showHealth === false) {
              rgsHealthPanel.innerHTML =
                '<span class="rgs-ui-icon">' + (curL > 0 ? UI_ICONS.heartFull : UI_ICONS.heartEmpty) + '</span>' +
                '<div class="rgs-metric-col"><span class="rgs-metric-label">Жизни</span><span class="rgs-metric-val">×' + curL + '</span></div>';
            } else if (UI_CFG.healthMode === 'bar') {
              var hpPct = Math.round((curL / maxL) * 100);
              rgsHealthPanel.innerHTML =
                '<span class="rgs-ui-icon">' + (curL > 0 ? UI_ICONS.heartFull : UI_ICONS.heartEmpty) + '</span>' +
                '<div class="rgs-metric-col"><span class="rgs-metric-label">Здоровье</span><div class="rgs-hp-bar-track"><div class="rgs-hp-bar-fill" style="width:' + hpPct + '%"></div></div></div>' +
                (vis.showLives !== false ? '<span class="rgs-metric-val" style="font-size:13px;">×' + curL + '</span>' : '');
            } else {
              var heartsHtml = '<div class="rgs-hearts-list">';
              for (var hi = 0; hi < maxL; hi++) {
                var filled = hi < curL;
                var lostCls = (prevLives >= 0 && curL < prevLives && hi === curL) ? ' is-lost' : '';
                var healCls = (prevLives >= 0 && curL > prevLives && hi === curL - 1) ? ' is-healed' : '';
                heartsHtml += '<span class="rgs-heart-slot' + (filled ? '' : ' is-empty') + lostCls + healCls + '">' + (filled ? UI_ICONS.heartFull : UI_ICONS.heartEmpty) + '</span>';
              }
              if (vis.showLives !== false && UI_CFG.hudLayout !== 'compact-split') {
                heartsHtml += '<span class="rgs-metric-val" style="font-size:11.5px;margin-left:2px;opacity:0.82;">' + curL + '/' + maxL + '</span>';
              }
              heartsHtml += '</div>';
              rgsHealthPanel.innerHTML = heartsHtml;
            }
          }
          prevLives = curL;

          var mTasksAll = (snap.missionTasks || []).filter(function(t) { return t.kind !== 'timer'; });
          var mSubtasks = mTasksAll.filter(function(t) { return t.kind !== 'portal'; });
          var doneSubCnt = mSubtasks.filter(function(t) { return t.done; }).length;
          var hasGoalTgt = snap.goalType === 'collect_n' || snap.goalType === 'collect_and_portal';
          var gCur = snap.goalCurrent != null ? snap.goalCurrent : (snap.collectedCount || 0);
          var gTgt = Math.max(1, snap.goalTarget || 5);
          var gPct = mSubtasks.length > 1
            ? Math.round((doneSubCnt / mSubtasks.length) * 100)
            : mSubtasks.length === 1
              ? Math.min(100, Math.round((mSubtasks[0].current / Math.max(1, mSubtasks[0].target)) * 100))
              : hasGoalTgt
                ? Math.min(100, Math.round((gCur / gTgt) * 100))
                : (snap.goalAchieved ? 100 : Math.min(95, Math.round((snap.progress || 0) * 100)));
          function fmtSubChip(t) {
            if (t.kind === 'defeat_boss') return t.shortHudLabel + ': ' + (t.done ? '✓' : '0/1');
            return t.shortHudLabel + ': ' + t.current + '/' + t.target;
          }
          var gLabel = mSubtasks.length === 1
            ? (fmtSubChip(mSubtasks[0]) + (snap.allSubtasksDone ? ' → Портал!' : ' + портал'))
            : mSubtasks.length > 1
              ? (snap.allSubtasksDone ? 'Всё готово → Портал!' : ('Задания: ' + doneSubCnt + '/' + mSubtasks.length))
              : hasGoalTgt
                ? (gCur + '/' + gTgt + (snap.goalType === 'collect_and_portal' ? (snap.goalAchieved ? ' → Портал!' : ' + портал') : ''))
                : (snap.primaryGoalLabel || 'Доберись до портала');

          if (rgsGoalPanel && rgsGoalText && rgsGoalFill) {
            rgsGoalPanel.style.display = (vis.showGoal !== false && UI_CFG.hudLayout !== 'compact-split') ? 'inline-flex' : 'none';
            rgsGoalText.textContent = gLabel;
            rgsGoalFill.style.width = gPct + '%';
            rgsGoalPanel.classList.toggle('is-done', Boolean(snap.goalAchieved));
            if (rgsMissionSubtasks) {
              if (mSubtasks.length > 1) {
                rgsMissionSubtasks.innerHTML = '';
                mSubtasks.forEach(function(st) {
                  var sp = document.createElement('span');
                  sp.textContent = (st.done ? '✓ ' : '') + fmtSubChip(st);
                  if (st.done) sp.style.color = '#4ADE80';
                  rgsMissionSubtasks.appendChild(sp);
                });
                rgsMissionSubtasks.style.display = 'flex';
              } else {
                rgsMissionSubtasks.style.display = 'none';
              }
            }
          }
          if (rgsCompactGoalPanel && rgsCompactGoalText) {
            rgsCompactGoalPanel.style.display = (vis.showGoal !== false && UI_CFG.hudLayout === 'compact-split') ? 'inline-flex' : 'none';
            rgsCompactGoalText.textContent = gLabel;
            rgsCompactGoalPanel.classList.toggle('is-done', Boolean(snap.goalAchieved));
          }

          if (rgsTimerPanel && rgsTimerVal) {
            if (vis.showTimer !== false && snap.timeRemaining !== null) {
              var secsLeft = Math.ceil(snap.timeRemaining);
              rgsTimerPanel.style.display = 'inline-flex';
              rgsTimerPanel.style.borderColor = secsLeft <= 10 ? '#EF4444' : '';
              rgsTimerVal.textContent = secsLeft + 'с';
            } else {
              rgsTimerPanel.style.display = 'none';
            }
          }

          var showCoinsFlag = vis.showCoins !== false;
          var showScoreFlag = vis.showScore !== false;
          var showLevelFlag = vis.showLevelProgress !== false && UI_CFG.hudLayout !== 'compact-split';
          if (rgsStatsGroup) {
            rgsStatsGroup.style.display = (showCoinsFlag || showScoreFlag || showLevelFlag) ? 'inline-flex' : 'none';
          }
          if (rgsCoinsScoreDiv) {
            rgsCoinsScoreDiv.style.display = (showCoinsFlag && (showScoreFlag || showLevelFlag)) ? 'inline-block' : 'none';
          }
          if (rgsScoreLevelDiv) {
            rgsScoreLevelDiv.style.display = (showScoreFlag && showLevelFlag) ? 'inline-block' : 'none';
          }

          var cVal = snap.coinsCount || 0;
          if (rgsCoinsPanel && rgsCoinsVal) {
            rgsCoinsPanel.style.display = showCoinsFlag ? 'inline-flex' : 'none';
            rgsCoinsVal.textContent = String(cVal);
            if (cVal > prevCoins) {
              rgsCoinsPanel.classList.remove('rgs-coin-pop');
              void rgsCoinsPanel.offsetWidth;
              rgsCoinsPanel.classList.add('rgs-coin-pop');
            }
          }
          prevCoins = cVal;

          if (rgsScorePanel) {
            rgsScorePanel.style.display = showScoreFlag ? 'inline-flex' : 'none';
            animateScoreTo(snap.score || 0);
          }

          if (rgsLevelPanel && rgsLevelName && rgsLevelRatio && rgsLevelFill) {
            rgsLevelPanel.style.display = showLevelFlag ? 'inline-flex' : 'none';
            rgsLevelPanel.title = snap.levelName || '';
            rgsLevelName.textContent = 'Ур.';
            rgsLevelRatio.textContent = (snap.levelIndex + 1) + '/' + snap.totalLevels;
            rgsLevelFill.style.width = Math.round((snap.progress || 0) * 100) + '%';
          }

          if (rgsHudPauseBtn) {
            rgsHudPauseBtn.style.display = vis.showPauseButton !== false ? 'inline-flex' : 'none';
            rgsHudPauseBtn.querySelector('span:last-child').textContent = snap.mode === 'paused' ? 'Пауза...' : 'Пауза';
          }
          if (pauseBtn) {
            pauseBtn.textContent = snap.mode === 'paused' ? 'Продолжить' : 'Пауза';
          }

          if (rgsBossBar && rgsBossName && rgsBossHpRatio && rgsBossFill) {
            if (snap.hasBoss) {
              rgsBossBar.style.display = 'flex';
              rgsBossName.textContent = 'БОСС: ' + (snap.bossName || 'Босс');
              rgsBossHpRatio.textContent = (snap.bossHp || 0) + '/' + (snap.bossMaxHp || 1);
              rgsBossFill.style.width = Math.round(((snap.bossHp || 0) / Math.max(1, snap.bossMaxHp || 1)) * 100) + '%';
            } else {
              rgsBossBar.style.display = 'none';
            }
          }

          if (rgsToastBanner) {
            var extraBadges = [];
            if ((snap.energyBoostSec || 0) > 0) extraBadges.push('Ускорение: ' + Math.ceil(snap.energyBoostSec) + 'с');
            if ((snap.keysRequiredCount || 0) > 0 && !mSubtasks.some(function(t) { return t.kind === 'key'; })) {
              extraBadges.push('Ключи: ' + (snap.keysCollectedCount || 0) + '/' + snap.keysRequiredCount);
            }
            var toastMsg = snap.portalHintText || snap.missionToastText || (snap.checkpointToast ? ('✓ ' + snap.checkpointToast) : '') || extraBadges.join(' · ');
            if (toastMsg) {
              rgsToastBanner.style.display = 'inline-flex';
              rgsToastBanner.textContent = toastMsg;
            } else {
              rgsToastBanner.style.display = 'none';
            }
          }

          if (!overlay) return;
          if (!storyOpen && !briefingOpen && (snap.mode === 'paused' || snap.mode === 'levelComplete' || snap.mode === 'gameOver' || snap.mode === 'victory')) {
            overlay.style.display = 'flex';
            var totalCoins = snap.mode === 'victory' ? (snap.totalCoinsCount != null ? snap.totalCoinsCount : cVal) : cVal;
            if (ovCoinsVal) ovCoinsVal.textContent = String(totalCoins);
            if (ovScoreVal) ovScoreVal.textContent = String(snap.score || 0);
            if (ovEmblem) {
              ovEmblem.className = 'rgs-overlay-emblem' + ((snap.mode === 'victory' || snap.mode === 'levelComplete') ? ' is-victory' : '');
              ovEmblem.innerHTML = '<span style="width:32px;height:32px;display:inline-flex;">' + (snap.mode === 'paused' ? UI_ICONS.pause : snap.mode === 'gameOver' ? UI_ICONS.defeat : UI_ICONS.victory) + '</span>';
            }
            function fmtMmSsExport(secRaw) {
              var s = Math.max(0, Math.round(secRaw || 0));
              var mm = Math.floor(s / 60);
              var ss = s % 60;
              return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
            }
            if (ovMissionStats) {
              if (snap.mode === 'levelComplete' || snap.mode === 'victory') {
                ovMissionStats.innerHTML = '';
                var statItems = [
                  { k: 'Предметы', v: String(snap.collectedCount || 0) },
                  { k: 'Враги', v: String(snap.defeatedEnemyCount || 0) },
                  { k: 'Время', v: fmtMmSsExport(snap.timeElapsed) },
                  { k: 'Жизни', v: curL + '/' + maxL }
                ];
                statItems.forEach(function(si) {
                  var box = document.createElement('div');
                  box.style.cssText = 'border-radius:12px;padding:6px 10px;background:rgba(255,255,255,0.1);';
                  box.innerHTML = '<div style="opacity:0.75;font-size:10px;"></div><div style="font-size:13px;font-weight:800;"></div>';
                  box.children[0].textContent = si.k;
                  box.children[1].textContent = si.v;
                  ovMissionStats.appendChild(box);
                });
                ovMissionStats.style.display = 'grid';
              } else {
                ovMissionStats.style.display = 'none';
              }
            }
            if (ovMissionList) {
              if ((snap.mode === 'levelComplete' || snap.mode === 'victory') && snap.missionTasks && snap.missionTasks.length) {
                ovMissionList.innerHTML = '';
                snap.missionTasks.forEach(function(mt) {
                  var row = document.createElement('div');
                  row.style.cssText = 'display:flex;justify-content:space-between;gap:8px;color:' + (mt.done ? '#22C55E' : 'var(--rgs-muted)') + ';font-weight:' + (mt.done ? '700' : '500');
                  var lbl = document.createElement('span');
                  lbl.textContent = (mt.done ? '✓ ' : '○ ') + mt.label;
                  row.appendChild(lbl);
                  if (mt.kind !== 'portal' && mt.kind !== 'timer') {
                    var cntEl = document.createElement('span');
                    cntEl.textContent = mt.current + '/' + mt.target;
                    row.appendChild(cntEl);
                  }
                  ovMissionList.appendChild(row);
                });
                ovMissionList.style.display = 'flex';
              } else {
                ovMissionList.style.display = 'none';
              }
            }
            if (ovBonusMeta) {
              if (snap.mode === 'levelComplete' || snap.mode === 'victory') {
                var metaParts = [];
                if (snap.bonusPoints) metaParts.push('Бонус: +' + snap.bonusPoints);
                if (snap.earnedStar) metaParts.push('★ Звезда выполнена!');
                ovBonusMeta.textContent = metaParts.join(' · ');
                ovBonusMeta.style.display = metaParts.length ? 'block' : 'none';
              } else {
                ovBonusMeta.style.display = 'none';
              }
            }
            if (ovBonusList) {
              if (snap.mode !== 'paused' && snap.bonusGoalsResults && snap.bonusGoalsResults.length) {
                ovBonusList.innerHTML = '';
                snap.bonusGoalsResults.forEach(function(g) {
                  var row = document.createElement('div');
                  row.style.cssText = 'display:flex;justify-content:space-between;gap:8px;color:' + (g.achieved ? '#22C55E' : 'var(--rgs-muted)') + ';font-weight:' + (g.achieved ? '700' : '500');
                  var lbl = document.createElement('span');
                  lbl.textContent = (g.isNote ? '• ' : g.achieved ? '✓ ' : '○ ') + g.label;
                  row.appendChild(lbl);
                  if (g.achieved && g.rewardPoints > 0) {
                    var pts = document.createElement('span');
                    pts.textContent = '+' + g.rewardPoints;
                    row.appendChild(pts);
                  }
                  ovBonusList.appendChild(row);
                });
                ovBonusList.style.display = 'flex';
              } else {
                ovBonusList.style.display = 'none';
              }
            }
            if (ovActions) ovActions.innerHTML = '';

            if (snap.mode === 'paused') {
              ovTitle.textContent = 'Пауза';
              ovSub.textContent = snap.levelName + ' · ' + (snap.primaryGoalLabel || 'Доберись до финиша');
              ovActions.appendChild(makeOvBtn('rgs-btn-primary', UI_ICONS.play, 'Продолжить', function() { engine.togglePause(); }));
              ovActions.appendChild(makeOvBtn('rgs-btn-secondary', UI_ICONS.restart, 'Начать уровень заново', function() {
                if (engine.restartCurrentLevel) engine.restartCurrentLevel();
                else engine.startGame(snap.levelIndex || 0);
              }));
              if (HAS_MULTIPLE_LEVELS) {
                ovActions.appendChild(makeOvBtn('rgs-btn-secondary', '', 'Выбор уровня', function() { openLevelSelectModal(false); }));
              }
              ovActions.appendChild(makeOvBtn('rgs-btn-secondary', UI_ICONS.menu, 'Вернуться в меню', function() { engine.returnToMenu(); }));
            } else if (snap.mode === 'levelComplete') {
              ovTitle.textContent = 'Уровень пройден!';
              ovSub.textContent = snap.levelCompleteReason || 'Отличная работа! Все испытания уровня выполнены.';
              ovActions.appendChild(makeOvBtn('rgs-btn-primary', '', 'Следующий уровень →', function() { engine.nextLevel(); }));
              ovActions.appendChild(makeOvBtn('rgs-btn-secondary', UI_ICONS.restart, 'Пройти заново', function() {
                if (engine.restartCurrentLevel) engine.restartCurrentLevel();
                else engine.startGame(snap.levelIndex || 0);
              }));
              if (HAS_MULTIPLE_LEVELS) {
                ovActions.appendChild(makeOvBtn('rgs-btn-secondary', '', 'Выбор уровня', function() { openLevelSelectModal(false); }));
              }
              ovActions.appendChild(makeOvBtn('rgs-btn-secondary', UI_ICONS.menu, 'Вернуться в меню', function() { engine.returnToMenu(); }));
            } else if (snap.mode === 'gameOver') {
              ovTitle.textContent = snap.timeUp ? 'Время вышло!' : 'Поражение!';
              ovSub.textContent = snap.timeUp
                ? 'Таймер уровня истёк. Попробуй пройти маршрут быстрее!'
                : 'Закончились жизни (0 из ' + maxL + '). Попробуй ещё раз — ты справишься!';
              ovActions.appendChild(makeOvBtn('rgs-btn-primary', UI_ICONS.restart, 'Пройти заново', function() {
                if (engine.restartCurrentLevel) engine.restartCurrentLevel();
                else engine.startGame(snap.levelIndex || 0);
              }));
              if (HAS_MULTIPLE_LEVELS) {
                ovActions.appendChild(makeOvBtn('rgs-btn-secondary', '', 'Выбор уровня', function() { openLevelSelectModal(false); }));
              }
              ovActions.appendChild(makeOvBtn('rgs-btn-secondary', UI_ICONS.menu, 'Вернуться в меню', function() { engine.returnToMenu(); }));
            } else {
              ovTitle.textContent = 'Победа! Все уровни пройдены!';
              ovSub.textContent = snap.levelCompleteReason || 'Ты успешно прошёл всю игру!';
              ovActions.appendChild(makeOvBtn('rgs-btn-primary', UI_ICONS.restart, 'Пройти заново', function() { engine.startGame(0); }));
              if (HAS_MULTIPLE_LEVELS) {
                ovActions.appendChild(makeOvBtn('rgs-btn-secondary', '', 'Выбор уровня', function() { openLevelSelectModal(false); }));
              }
              ovActions.appendChild(makeOvBtn('rgs-btn-secondary', UI_ICONS.menu, 'Вернуться в меню', function() { engine.returnToMenu(); }));
            }
          } else {
            overlay.style.display = 'none';
          }
          syncModalScrim();
        }
      });

      function unlockGameAudioFromGesture() {
        if (engine && engine.unlockAudio) {
          engine.unlockAudio();
        }
      }
      document.addEventListener('pointerdown', unlockGameAudioFromGesture, true);
      document.addEventListener('keydown', unlockGameAudioFromGesture, true);

      function closeLevelSelectModal() {
        levelSelectOpen = false;
        if (levelSelectModal) levelSelectModal.style.display = 'none';
        syncModalScrim();
      }

      function openLevelSelectModal(fromMenu) {
        if (!HAS_MULTIPLE_LEVELS || !levelSelectModal || !levelSelectList) return;
        levelSelectFromMenu = Boolean(fromMenu);
        levelSelectOpen = true;
        levelSelectList.innerHTML = '';
        var currentIdx = lastSnapRef && lastSnapRef.mode !== 'menu' ? (lastSnapRef.levelIndex || 0) : -1;
        GAME_CONFIG.levels.forEach(function(lvl, idx) {
          var mb = (MISSION_BRIEFINGS && MISSION_BRIEFINGS[idx]) || null;
          var isCur = currentIdx === idx;
          var card = document.createElement('div');
          card.style.cssText = 'border-radius:16px;padding:14px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;background:' +
            (isCur ? 'rgba(32,181,167,0.16)' : 'rgba(15,23,42,0.28)') +
            ';border:1.5px solid ' + (isCur ? '${escapeHtml(uiTokens.accentColor)}' : '${escapeHtml(uiTokens.secondaryBorder)}') + ';';
          var top = document.createElement('div');
          var badge = document.createElement('div');
          badge.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:${escapeHtml(uiTokens.accentColor)};';
          badge.textContent = 'Уровень ' + (idx + 1) + (isCur ? ' · Сейчас' : '');
          var nameEl = document.createElement('div');
          nameEl.style.cssText = 'font-size:16px;font-weight:800;margin-top:4px;';
          nameEl.textContent = (mb && mb.levelName) || lvl.name || ('Уровень ' + (idx + 1));
          var goalEl = document.createElement('div');
          goalEl.style.cssText = 'font-size:12px;opacity:0.86;margin-top:4px;line-height:1.35;';
          goalEl.textContent = (mb && mb.goalLabel) || 'Доберись до финиша';
          top.appendChild(badge);
          top.appendChild(nameEl);
          top.appendChild(goalEl);
          var playLevelBtn = document.createElement('button');
          playLevelBtn.type = 'button';
          playLevelBtn.style.cssText = 'width:100%;min-height:38px;padding:8px 14px;border-radius:12px;background:${escapeHtml(uiTokens.accentColor)};color:${escapeHtml(uiTokens.accentText)};font-size:12px;font-weight:800;';
          playLevelBtn.textContent = isCur ? 'Пройти ещё раз' : 'Играть уровень';
          playLevelBtn.addEventListener('click', function() {
            closeLevelSelectModal();
            if (levelSelectFromMenu) {
              openMissionBriefingModal(idx);
            } else {
              launchLocked = false;
              storyOpen = false;
              briefingOpen = false;
              if (overlay) overlay.style.display = 'none';
              engine.startGame(idx);
            }
          });
          card.appendChild(top);
          card.appendChild(playLevelBtn);
          levelSelectList.appendChild(card);
        });
        levelSelectModal.style.display = 'block';
        syncModalScrim();
        syncStageScale();
      }

      if (menuLevelSelectBtn) {
        menuLevelSelectBtn.addEventListener('click', function() {
          openLevelSelectModal(true);
        });
      }
      if (levelSelectCloseBtn) {
        levelSelectCloseBtn.addEventListener('click', closeLevelSelectModal);
      }

      function commitStartFromBriefing() {
        if (launchLocked) return;
        launchLocked = true;
        storyOpen = false;
        briefingOpen = false;
        if (gameShell) gameShell.classList.remove('is-story-open');
        closeLevelSelectModal();
        stopIntroVoice();
        if (storyIntroModal) storyIntroModal.style.display = 'none';
        if (missionBriefingModal) missionBriefingModal.style.display = 'none';
        syncModalScrim();
        var startIdx = selectedStartLevelIdx || 0;
        var lvlObj = GAME_CONFIG.levels && GAME_CONFIG.levels[startIdx];
        setAmbientBgByRef((lvlObj && lvlObj.backgroundRef) || (GAME_CONFIG.startScreen && GAME_CONFIG.startScreen.backgroundRef) || INTRO_BG_REF);
        engine.startGame(startIdx);
      }

      var storyTypeTimer = null;
      var storyTypeFullText = '';
      var storyTypeTypedEl = null;
      var storyTypeCaretEl = null;
      function stopStoryTypewriter(revealAll) {
        if (storyTypeTimer !== null) {
          clearTimeout(storyTypeTimer);
          storyTypeTimer = null;
        }
        if (storyTypeCaretEl && storyTypeCaretEl.parentNode) {
          storyTypeCaretEl.parentNode.removeChild(storyTypeCaretEl);
        }
        storyTypeCaretEl = null;
        if (revealAll && storyTypeTypedEl) {
          storyTypeTypedEl.textContent = storyTypeFullText;
        }
      }
      function startStoryTypewriter(containerEl, text) {
        stopStoryTypewriter(false);
        storyTypeFullText = String(text || '');
        if (!containerEl) return;
        containerEl.innerHTML = '';
        var reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        if (!storyTypeFullText || reduced) {
          containerEl.textContent = storyTypeFullText;
          storyTypeTypedEl = null;
          return;
        }
        var reserve = document.createElement('span');
        reserve.setAttribute('aria-hidden', 'true');
        reserve.style.visibility = 'hidden';
        reserve.textContent = storyTypeFullText;
        var overlay = document.createElement('span');
        overlay.style.cssText = 'position:absolute;inset:0;';
        var typedNode = document.createElement('span');
        var caret = document.createElement('span');
        caret.setAttribute('aria-hidden', 'true');
        caret.className = 'rgs-type-caret';
        caret.style.background = ${JSON.stringify(introVisual.accentColor)};
        overlay.appendChild(typedNode);
        overlay.appendChild(caret);
        containerEl.appendChild(reserve);
        containerEl.appendChild(overlay);
        containerEl.style.cursor = 'pointer';
        storyTypeTypedEl = typedNode;
        storyTypeCaretEl = caret;
        var idx = 0;
        function step() {
          idx += 1;
          typedNode.textContent = storyTypeFullText.slice(0, idx);
          if (idx >= storyTypeFullText.length) {
            storyTypeTimer = null;
            if (caret.parentNode) caret.parentNode.removeChild(caret);
            storyTypeCaretEl = null;
            containerEl.style.cursor = 'default';
            return;
          }
          var ch = storyTypeFullText[idx - 1];
          var nextCh = storyTypeFullText[idx];
          var isEnd = (ch === '.' || ch === '!' || ch === '?') && (nextCh === ' ' || nextCh === '\\n');
          var isPause = (ch === ',' || ch === ';' || ch === ':' || ch === '—') && nextCh === ' ';
          storyTypeTimer = setTimeout(step, isEnd ? 115 : (isPause ? 60 : 28));
        }
        storyTypeTimer = setTimeout(step, 120);
      }

      function openMissionBriefingModal(levelIdx) {
        if (typeof levelIdx === 'number' && levelIdx >= 0) {
          selectedStartLevelIdx = levelIdx;
        }
        var idx = selectedStartLevelIdx || 0;
        var mb = (MISSION_BRIEFINGS && MISSION_BRIEFINGS[idx]) || (MISSION_BRIEFINGS && MISSION_BRIEFINGS[0]) || null;
        if (!mb || !missionBriefingModal || !missionBriefingList) {
          commitStartFromBriefing();
          return;
        }
        storyOpen = false;
        briefingOpen = true;
        if (gameShell) gameShell.classList.remove('is-story-open');
        closeLevelSelectModal();
        stopStoryTypewriter(true);
        stopIntroVoice();
        if (storyIntroModal) storyIntroModal.style.display = 'none';
        if (missionBriefingMeta) {
          missionBriefingMeta.textContent = mb.levelName + ' · Задание перед стартом';
        }
        missionBriefingList.innerHTML = '';
        mb.tasks.forEach(function(item) {
          var row = document.createElement('div');
          var isPortal = item.kind === 'portal';
          row.style.cssText = 'display:flex;align-items:center;gap:10px;border-radius:14px;padding:10px 14px;background:' +
            (isPortal ? 'rgba(32,181,167,0.14)' : 'rgba(15,23,42,0.24)') +
            ';border:1.5px solid ' + (isPortal ? '${escapeHtml(uiTokens.accentColor)}' : '${escapeHtml(uiTokens.secondaryBorder)}') + ';font-size:14px;font-weight:' + (isPortal ? '800' : '700') + ';';
          var mark = document.createElement('span');
          mark.textContent = isPortal ? '◎' : '◆';
          mark.style.color = '${escapeHtml(uiTokens.accentColor)}';
          var txt = document.createElement('span');
          txt.textContent = item.text;
          row.appendChild(mark);
          row.appendChild(txt);
          missionBriefingList.appendChild(row);
        });
        missionBriefingModal.style.display = 'block';
        syncModalScrim();
        syncStageScale();
      }

      menuPlayBtn.addEventListener('click', function() {
        selectedStartLevelIdx = 0;
        closeLevelSelectModal();
        tryLockLandscapeOrientation();
        var intro = GAME_CONFIG.introStory;
        var hasIntro = Boolean(intro && intro.enabled && (String(intro.text || '').trim() || String(intro.title || '').trim()));
        if (hasIntro && storyIntroModal) {
          if (storyOpen || briefingOpen || launchLocked) return;
          storyOpen = true;
          if (gameShell) gameShell.classList.add('is-story-open');
          var gameTitle = (GAME_CONFIG.startScreen && GAME_CONFIG.startScreen.title) ? GAME_CONFIG.startScreen.title : 'Начало приключения';
          var bgRef = (intro && intro.backgroundAssetId) || INTRO_BG_REF;
          setAmbientBgByRef(bgRef);
          var resolvedStoryBgUrl = (bgRef && ASSET_URLS[bgRef]) || '';
          if (storyIntroBg) {
            if (resolvedStoryBgUrl) {
              storyIntroBg.src = resolvedStoryBgUrl;
              storyIntroBg.style.display = 'block';
            } else {
              storyIntroBg.removeAttribute('src');
              storyIntroBg.style.display = 'none';
            }
          }
          if (storyIntroExtBg) {
            if (resolvedStoryBgUrl) {
              storyIntroExtBg.src = resolvedStoryBgUrl;
              storyIntroExtBg.style.display = 'block';
            } else {
              storyIntroExtBg.removeAttribute('src');
              storyIntroExtBg.style.display = 'none';
            }
          }
          if (storyIntroBgAmbient) {
            if (resolvedStoryBgUrl) storyIntroBgAmbient.src = resolvedStoryBgUrl;
            else storyIntroBgAmbient.removeAttribute('src');
          }
          if (storyIntroExtBgAmbient) {
            if (resolvedStoryBgUrl) storyIntroExtBgAmbient.src = resolvedStoryBgUrl;
            else storyIntroExtBgAmbient.removeAttribute('src');
          }
          applyIntroBgStyle(activeExportDevice);
          if (storyIntroMeta) storyIntroMeta.textContent = gameTitle;
          var displayTitle = (intro && intro.title) ? intro.title : gameTitle;
          var displayText = (intro && intro.text) ? intro.text : '';
          if (storyIntroTitle) {
            storyIntroTitle.textContent = displayTitle;
            storyIntroTitle.style.fontSize = displayTitle.length > 34 ? '19px' : '22px';
          }
          var storyIntroPanel = document.getElementById('storyIntroPanel');
          var introDevLayout = (RESOLVED_INTRO_BY_DEVICE && RESOLVED_INTRO_BY_DEVICE[activeExportDevice]) || { panelPosition: ${JSON.stringify(resolvedPanelPosition)} };
          var isLeftPanelPos = introDevLayout.panelPosition === 'left';
          if (storyIntroText) {
            storyIntroText.textContent = displayText;
            var len = displayText.length;
            storyIntroText.style.fontSize = (isLeftPanelPos
              ? (len > 320 ? 12.5 : (len > 230 ? 13.5 : 14.5))
              : (len > 420 ? 12 : (len > 320 ? 13 : (len > 230 ? 14 : 15)))) + 'px';
            storyIntroText.style.lineHeight = len > 340 ? '1.38' : '1.46';
            storyIntroText.style.maxHeight = '';
            storyIntroText.style.overflowY = 'visible';
            if (storyIntroPanel) {
              storyIntroPanel.style.padding = ${JSON.stringify(introVisual.hasLeftSpineAccent)}
                ? (len > 340 ? '14px 20px 14px 26px' : '16px 22px 16px 28px')
                : (len > 340 ? '14px 20px' : '16px 22px');
            }
          }
          applyIntroPanelGeometry(lastCropXLogical, lastCropYLogical, activeExportDevice);
          if (storyVoiceControls) {
            var hasVoiceAudio = Boolean(intro && intro.voiceEnabled && intro.audioAssetId && CUSTOM_AUDIO[intro.audioAssetId]);
            storyVoiceControls.style.display = hasVoiceAudio ? 'flex' : 'none';
          }
          introVoiceMuted = false;
          updateIntroVoiceBtnLabel();
          storyIntroModal.style.display = 'block';
          syncStageScale();
          if (storyIntroText) startStoryTypewriter(storyIntroText, displayText);
          startIntroVoice();
          return;
        }
        if (briefingOpen || launchLocked) return;
        openMissionBriefingModal();
      });
      if (storyVoiceToggleBtn) {
        storyVoiceToggleBtn.addEventListener('click', function() {
          introVoiceMuted = !introVoiceMuted;
          updateIntroVoiceBtnLabel();
          if (introVoiceMuted) stopIntroVoice();
          else startIntroVoice();
        });
      }
      if (storyVoiceReplayBtn) {
        storyVoiceReplayBtn.addEventListener('click', function() {
          introVoiceMuted = false;
          updateIntroVoiceBtnLabel();
          startIntroVoice();
        });
      }
      if (storyIntroText) {
        storyIntroText.addEventListener('click', function() {
          if (storyTypeTimer !== null) {
            stopStoryTypewriter(true);
            storyIntroText.style.cursor = 'default';
          }
        });
      }
      if (storySkipBtn) storySkipBtn.addEventListener('click', openMissionBriefingModal);
      if (storyStartBtn) storyStartBtn.addEventListener('click', openMissionBriefingModal);
      if (missionBriefingSkipBtn) missionBriefingSkipBtn.addEventListener('click', commitStartFromBriefing);
      if (missionBriefingStartBtn) missionBriefingStartBtn.addEventListener('click', commitStartFromBriefing);
      if (rgsHudPauseBtn) {
        rgsHudPauseBtn.addEventListener('click', function() { engine.togglePause(); });
      }
      pauseBtn.addEventListener('click', function() { engine.togglePause(); });
      jumpBtn.addEventListener('pointerdown', function(e) {
        e.preventDefault();
        engine.jump();
      });
      if (attackBtn) {
        attackBtn.addEventListener('pointerdown', function(e) {
          e.preventDefault();
          if (engine.attack) engine.attack();
        });
      }
      var touchBarEl = document.getElementById('touchBar');
      function syncTouchDeviceUi() {
        var coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        var isTouch = Boolean(('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0) || coarse);
        if (gameShell) gameShell.classList.toggle('is-touch-device', isTouch);
        if (touchBarEl && gameStage && gameShell) {
          var isFsTouch = isTouch && isExportFullscreenActive();
          if (isTouch && !isFsTouch && touchBarEl.parentElement !== gameStage) {
            gameStage.appendChild(touchBarEl);
          } else if ((!isTouch || isFsTouch) && touchBarEl.parentElement !== gameShell) {
            gameShell.appendChild(touchBarEl);
          }
        }
        if (controlsHint && !isTouch) {
          controlsHint.style.display = '';
        }
        applyDeviceAdaptation(lastCropXLogical, lastCropYLogical);
      }
      syncTouchDeviceUi();
      if (window.matchMedia) {
        try {
          var mq = window.matchMedia('(pointer: coarse)');
          if (mq.addEventListener) mq.addEventListener('change', syncTouchDeviceUi);
        } catch (err) {}
      }

      var dpadWrap = document.getElementById('dpadWrap');
      var activeSlideDir = null;
      var activeDpadPointerId = null;
      function setSlideDir(nextDir) {
        if (activeSlideDir === nextDir) return;
        if (activeSlideDir && engine.setControl) engine.setControl(activeSlideDir, false);
        if (leftBtn) leftBtn.classList.toggle('is-active', nextDir === 'left');
        if (rightBtn) rightBtn.classList.toggle('is-active', nextDir === 'right');
        activeSlideDir = nextDir;
        if (nextDir && engine.setControl) engine.setControl(nextDir, true);
      }
      function resolveDpadDir(clientX) {
        if (!dpadWrap) return 'left';
        var rect = dpadWrap.getBoundingClientRect();
        return clientX < rect.left + rect.width / 2 ? 'left' : 'right';
      }
      if (dpadWrap) {
        dpadWrap.addEventListener('pointerdown', function(e) {
          e.preventDefault();
          activeDpadPointerId = e.pointerId;
          try { dpadWrap.setPointerCapture(e.pointerId); } catch (err) {}
          setSlideDir(resolveDpadDir(e.clientX));
        });
        dpadWrap.addEventListener('pointermove', function(e) {
          if (!activeSlideDir) return;
          if (activeDpadPointerId !== null && e.pointerId !== activeDpadPointerId) return;
          setSlideDir(resolveDpadDir(e.clientX));
        });
        ['pointerup', 'pointercancel'].forEach(function(evt) {
          dpadWrap.addEventListener(evt, function(e) {
            if (activeDpadPointerId !== null && e.pointerId !== activeDpadPointerId) return;
            activeDpadPointerId = null;
            setSlideDir(null);
          });
        });
      }
      function bindHoldBtn(el, dir) {
        if (!el) return;
        var btnPointerId = null;
        el.addEventListener('pointerdown', function(e) {
          e.preventDefault();
          btnPointerId = e.pointerId;
          try { el.setPointerCapture(e.pointerId); } catch (err) {}
          setSlideDir(dir);
        });
        ['pointerup', 'pointercancel'].forEach(function(evt) {
          el.addEventListener(evt, function(e) {
            if (btnPointerId !== null && e.pointerId !== btnPointerId) return;
            btnPointerId = null;
            setSlideDir(null);
          });
        });
      }
      bindHoldBtn(leftBtn, 'left');
      bindHoldBtn(rightBtn, 'right');

      muteBtn.textContent = GAME_CONFIG.audio.enabled ? 'Звук: Вкл.' : 'Звук: Выкл.';
      muteBtn.addEventListener('click', function() {
        GAME_CONFIG.audio.enabled = !GAME_CONFIG.audio.enabled;
        muteBtn.textContent = GAME_CONFIG.audio.enabled ? 'Звук: Вкл.' : 'Звук: Выкл.';
        if (!GAME_CONFIG.audio.enabled) stopIntroVoice();
        engine.updateConfig(GAME_CONFIG, ASSET_URLS, CUSTOM_AUDIO);
      });

      function syncFullscreenUi() {
        var nativeFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        var fallbackFs = Boolean(gameShell && gameShell.classList.contains('is-fullscreen'));
        var isFs = nativeFs || fallbackFs;
        if (fullscreenBtn) {
          fullscreenBtn.textContent = isFs ? 'Выйти из полного экрана' : 'На весь экран';
        }
        if (bottomUtilityBar && !isFs) {
          bottomUtilityBar.classList.remove('is-expanded');
        }
        syncBgCanvasParent();
        syncTouchDeviceUi();
        syncStageScale();
        syncOrientationHint();
      }
      function requestFullscreenAndLandscape() {
        var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsEl) {
          tryLockLandscapeOrientation();
          syncFullscreenUi();
          return;
        }
        var target = gameShell || document.documentElement;
        if (target && target.requestFullscreen) {
          target.requestFullscreen().then(function() {
            tryLockLandscapeOrientation();
            syncFullscreenUi();
          }).catch(function() {
            if (gameShell) gameShell.classList.add('is-fullscreen');
            tryLockLandscapeOrientation();
            syncFullscreenUi();
          });
        } else if (target && target.webkitRequestFullscreen) {
          try {
            target.webkitRequestFullscreen();
          } catch (err) {
            if (gameShell) gameShell.classList.add('is-fullscreen');
          }
          tryLockLandscapeOrientation();
          syncFullscreenUi();
        } else if (gameShell) {
          gameShell.classList.add('is-fullscreen');
          tryLockLandscapeOrientation();
          syncFullscreenUi();
        }
      }
      if (welcomeUnderstandBtn && welcomeIntroModal) {
        welcomeUnderstandBtn.addEventListener('click', function() {
          welcomeIntroModal.classList.add('hidden');
          unlockGameAudioFromGesture();
          if (isTouchDeviceDetected()) {
            requestFullscreenAndLandscape();
          }
        });
      }
      if (rotateFullscreenBtn) {
        rotateFullscreenBtn.addEventListener('click', function() {
          requestFullscreenAndLandscape();
          setTimeout(function() {
            syncOrientationHint();
          }, 250);
        });
      }
      if (fullscreenBtn) {
        fullscreenBtn.addEventListener('click', function() {
          var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
          if (fsEl) {
            if (document.exitFullscreen) {
              document.exitFullscreen().catch(function(){});
            } else if (document.webkitExitFullscreen) {
              document.webkitExitFullscreen();
            }
            if (gameShell) gameShell.classList.remove('is-fullscreen');
            tryUnlockOrientation();
            syncFullscreenUi();
            return;
          }
          if (gameShell && gameShell.classList.contains('is-fullscreen')) {
            gameShell.classList.remove('is-fullscreen');
            tryUnlockOrientation();
            syncFullscreenUi();
            return;
          }
          requestFullscreenAndLandscape();
        });
      }
      document.addEventListener('fullscreenchange', syncFullscreenUi);
      document.addEventListener('webkitfullscreenchange', syncFullscreenUi);
    })();
  </script>
</body>
</html>`;

  const safeSlug = (cfg.startScreen.title || 'renderia_game')
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40);

  return {
    html,
    fileName: `${safeSlug || 'Renderia_Game'}.html`,
    byteSize: new Blob([html]).size,
  };
}
