import backupCaveBgUrl from '../assets/images/backup_game_cave_bg_1796050068185.jpg';
import backupHeroAndItemsUrl from '../assets/images/backup_game_hero_and_items_1796050069029.jpg';
import gameSplashSceneUrl from '../assets/images/casual_game_splash_scene_1796057915451.jpg';
import rewardsPackUrl from '../assets/images/casual_rewards_pack_1796050067671.jpg';
import compExampleBadUrl from '../assets/images/comp_example_bad_1796094528435.jpg';
import compExampleGoodUrl from '../assets/images/comp_example_good_1796094527891.jpg';
import markArtDirectorUrl from '../assets/images/mark_art_director_1796050066488.jpg';
import markExpressionsExtraUrl from '../assets/images/mark_3d_expressions_extra_1796057912068.png';
import markExpressionsPrimaryUrl from '../assets/images/mark_3d_expressions_primary_1796057912492.png';
import objectsCollectiblesGridUrl from '../assets/images/objects_collectibles_grid_1796094528361.png';
import objectsEnemiesGridUrl from '../assets/images/objects_enemies_grid_1796094527848.jpg';
import objectsHazardsGridUrl from '../assets/images/objects_hazards_grid_1796094527869.jpg';
import sceneActionsAnimalRobotUrl from '../assets/images/scene_actions_animal_robot_1796121293768.jpg';
import sceneActionsHumanFantasyUrl from '../assets/images/scene_actions_human_fantasy_1796121293211.jpg';
import sceneEnvironmentPropsUrl from '../assets/images/scene_environment_props_sheet_1796121294956.jpg';
import studioBackgroundUrl from '../assets/images/studio_background_1796050065217.jpg';
import visualStylesShowcaseUrl from '../assets/images/visual_styles_showcase_1796057916114.jpg';
import worldGroundsStripAUrl from '../assets/images/world_grounds_strip_a_1796121294897.jpg';
import worldGroundsStripBUrl from '../assets/images/world_grounds_strip_b_1796121296177.jpg';
import worldPortalsSheetUrl from '../assets/images/world_portals_sheet_1796121296808.jpg';
import worldsGalleryAUrl from '../assets/images/worlds_gallery_a_1796057913315.jpg';
import worldsGalleryBUrl from '../assets/images/worlds_gallery_b_1796057914967.jpg';
import worldsGalleryCUrl from '../assets/images/worlds_gallery_c_1797264543378.jpg';
import worldsGalleryDUrl from '../assets/images/worlds_gallery_d_1797264543928.jpg';
import worldsGalleryEUrl from '../assets/images/worlds_gallery_e_1797264544681.jpg';
import poseExampleIdleUrl from '../assets/images/pose_example_idle_1796125598490.jpg';
import poseExampleRunAUrl from '../assets/images/pose_example_run_a_1796125577825.jpg';
import poseExampleRunBUrl from '../assets/images/pose_example_run_b_1796125615996.jpg';
import poseExampleJumpUrl from '../assets/images/pose_example_jump_1796125577362.jpg';
import poseExampleFallUrl from '../assets/images/pose_example_fall_1796125578995.jpg';
import tilemapTerrainPlatformsUrl from '../assets/images/tilemap_terrain_platforms_1796390157759.jpg';
import tilemapDecorPropsUrl from '../assets/images/tilemap_decor_props_1796390157152.jpg';
import bonusSpeedBoltUrl from '../assets/images/bonus_speed_bolt_1797319403694.jpg';
import bonusDesertRelicUrl from '../assets/images/bonus_desert_relic_1797319404567.jpg';
import bonusOceanPearlUrl from '../assets/images/bonus_ocean_pearl_1797319405574.jpg';
import bonusCyberChipUrl from '../assets/images/bonus_cyber_chip_1797319405380.jpg';
import bonusIceGemUrl from '../assets/images/bonus_ice_gem_1797319405358.jpg';
import bonusWingedStarUrl from '../assets/images/bonus_winged_star_1797319405719.jpg';
import decorGalleryNatureUrl from '../assets/images/decor_gallery_nature_1797320710997.jpg';
import decorGalleryWorldUrl from '../assets/images/decor_gallery_world_1797320710909.jpg';
import decorVsObstacleCompareUrl from '../assets/images/decor_vs_obstacle_compare_1797320711369.jpg';
import type { AssetPurpose, MarkEmotion, PoseKey } from '../types/project';

export const POSE_EXAMPLE_IMAGES: Record<PoseKey, string> = {
  idle: poseExampleIdleUrl,
  runA: poseExampleRunAUrl,
  runB: poseExampleRunBUrl,
  jump: poseExampleJumpUrl,
  fall: poseExampleFallUrl,
};

export const GENERATED_IMAGES = {
  studioBackground: studioBackgroundUrl,
  markPortrait: markArtDirectorUrl,
  markExpressionsPrimary: markExpressionsPrimaryUrl,
  markExpressionsExtra: markExpressionsExtraUrl,
  rewardsSheet: rewardsPackUrl,
  caveBackground: backupCaveBgUrl,
  heroAndItemsSheet: backupHeroAndItemsUrl,
  worldsGalleryA: worldsGalleryAUrl,
  worldsGalleryB: worldsGalleryBUrl,
  worldsGalleryC: worldsGalleryCUrl,
  worldsGalleryD: worldsGalleryDUrl,
  worldsGalleryE: worldsGalleryEUrl,
  visualStylesShowcase: visualStylesShowcaseUrl,
  gameSplashScene: gameSplashSceneUrl,
  compExampleBad: compExampleBadUrl,
  compExampleGood: compExampleGoodUrl,
  objectsCollectiblesGrid: objectsCollectiblesGridUrl,
  objectsHazardsGrid: objectsHazardsGridUrl,
  objectsEnemiesGrid: objectsEnemiesGridUrl,
  sceneActionsHumanFantasy: sceneActionsHumanFantasyUrl,
  sceneActionsAnimalRobot: sceneActionsAnimalRobotUrl,
  sceneEnvironmentProps: sceneEnvironmentPropsUrl,
  worldGroundsStripA: worldGroundsStripAUrl,
  worldGroundsStripB: worldGroundsStripBUrl,
  worldPortalsSheet: worldPortalsSheetUrl,
  poseExampleIdle: poseExampleIdleUrl,
  poseExampleRunA: poseExampleRunAUrl,
  poseExampleRunB: poseExampleRunBUrl,
  poseExampleJump: poseExampleJumpUrl,
  poseExampleFall: poseExampleFallUrl,
  tilemapTerrainPlatforms: tilemapTerrainPlatformsUrl,
  tilemapDecorProps: tilemapDecorPropsUrl,
  bonusSpeedBolt: bonusSpeedBoltUrl,
  bonusDesertRelic: bonusDesertRelicUrl,
  bonusOceanPearl: bonusOceanPearlUrl,
  bonusCyberChip: bonusCyberChipUrl,
  bonusIceGem: bonusIceGemUrl,
  bonusWingedStar: bonusWingedStarUrl,
  decorGalleryNature: decorGalleryNatureUrl,
  decorGalleryWorld: decorGalleryWorldUrl,
  decorVsObstacleCompare: decorVsObstacleCompareUrl,
} as const;

interface SpriteSliceSpec {
  src: string;
  col: number;
  row: number;
  gridCols?: number;
  gridRows?: number;
  removeWhiteBg: boolean;
  fullImage?: boolean;
  squareCrop?: boolean;
  alignBottom?: boolean;
  cropHeightRatio?: number;
  cropBoxRatio?: { x: number; y: number; w: number; h: number };
  edgePadPx?: number;
  padTopPx?: number;
}

export const SPRITE_SPECS: Record<string, SpriteSliceSpec> = {
  // Unified 3D Mark 1:1 transparent RGBA PNG sheets (2x2 grid, native alpha preserved)
  'mark-fullbody': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 0,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-welcome': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 0,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-speaking': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 1,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-explaining': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 1,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-thinking': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 0,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  'mark-approved': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 1,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  'mark-interested': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 0,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-waiting': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 1,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-concerned': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 0,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  'mark-revision': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 0,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  'mark-celebrating': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 1,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  // Rewards
  recoin: {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 0,
    row: 0,
    removeWhiteBg: true,
  },
  'save-chest': {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 1,
    row: 0,
    removeWhiteBg: true,
  },
  'medal-star': {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 0,
    row: 1,
    removeWhiteBg: true,
  },
  'medal-palette': {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 1,
    row: 1,
    removeWhiteBg: true,
  },
  // Backup kit items
  'backup-hero': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 0,
    row: 0,
    removeWhiteBg: true,
  },
  'backup-robot': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 1,
    row: 0,
    removeWhiteBg: true,
  },
  'backup-key': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 0,
    row: 1,
    removeWhiteBg: true,
  },
  'backup-map': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 1,
    row: 1,
    removeWhiteBg: true,
  },
  // Illustrated 16:9 game worlds (no white keying)
  'world-forest': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 0,
    row: 0,
    removeWhiteBg: false,
  },
  'world-space': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 1,
    row: 0,
    removeWhiteBg: false,
  },
  'world-desert': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 0,
    row: 1,
    removeWhiteBg: false,
  },
  'world-underwater': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 1,
    row: 1,
    removeWhiteBg: false,
  },
  'world-cyber': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 0,
    row: 0,
    removeWhiteBg: false,
  },
  'world-ice': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 1,
    row: 0,
    removeWhiteBg: false,
  },
  'world-clouds': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 0,
    row: 1,
    removeWhiteBg: false,
  },
  'world-amusement': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 1,
    row: 1,
    removeWhiteBg: false,
  },
  // Additional unique 16:9 game worlds (2x2 grids, zero characters/text)
  'world-forest-valley': {
    src: GENERATED_IMAGES.worldsGalleryC,
    col: 0,
    row: 0,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-space-sunset': {
    src: GENERATED_IMAGES.worldsGalleryC,
    col: 1,
    row: 0,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-space-portal': {
    src: GENERATED_IMAGES.worldsGalleryC,
    col: 0,
    row: 1,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-desert-ruins': {
    src: GENERATED_IMAGES.worldsGalleryC,
    col: 1,
    row: 1,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-desert-temple': {
    src: GENERATED_IMAGES.worldsGalleryD,
    col: 0,
    row: 0,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-underwater-temple': {
    src: GENERATED_IMAGES.worldsGalleryD,
    col: 1,
    row: 0,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-underwater-grotto': {
    src: GENERATED_IMAGES.worldsGalleryD,
    col: 0,
    row: 1,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-cyber-datacenter': {
    src: GENERATED_IMAGES.worldsGalleryD,
    col: 1,
    row: 1,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-ice-arch': {
    src: GENERATED_IMAGES.worldsGalleryE,
    col: 0,
    row: 0,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-ice-peak': {
    src: GENERATED_IMAGES.worldsGalleryE,
    col: 1,
    row: 0,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-clouds-city': {
    src: GENERATED_IMAGES.worldsGalleryE,
    col: 0,
    row: 1,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  'world-clouds-sunset': {
    src: GENERATED_IMAGES.worldsGalleryE,
    col: 1,
    row: 1,
    gridCols: 2,
    gridRows: 2,
    removeWhiteBg: false,
    edgePadPx: 4,
  },
  // Visual art styles showcase (16:9 quadrants)
  'style-3d': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 0,
    row: 0,
    removeWhiteBg: false,
  },
  'style-2d': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 1,
    row: 0,
    removeWhiteBg: false,
  },
  'style-pixel': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 0,
    row: 1,
    removeWhiteBg: false,
  },
  'style-fairytale': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 1,
    row: 1,
    removeWhiteBg: false,
  },
  // Raster transparent PNG object sheets (3x3 grids)
  'obj-coin-gold': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: false, squareCrop: true, edgePadPx: 6 },
  'obj-coin-silver': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: false, squareCrop: true, edgePadPx: 6 },
  'obj-crystal-green': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: false, squareCrop: true, edgePadPx: 6 },
  'obj-crystal-red': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: false, squareCrop: true, edgePadPx: 6 },
  'obj-berry-magic': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: false, squareCrop: true, edgePadPx: 6 },
  'obj-star-gold': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: false, squareCrop: true, edgePadPx: 6 },
  'obj-key-gold': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: false, squareCrop: true, edgePadPx: 6 },
  'obj-chest-treasure': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: false, squareCrop: true, edgePadPx: 6 },
  'obj-heart-gem': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: false, squareCrop: true, edgePadPx: 6 },
  // Dedicated 1:1 transparent collectibles replacing former duplicates/placeholders
  'obj-speed-bolt': { src: GENERATED_IMAGES.bonusSpeedBolt, col: 0, row: 0, fullImage: true, removeWhiteBg: true },
  'obj-desert-relic': { src: GENERATED_IMAGES.bonusDesertRelic, col: 0, row: 0, fullImage: true, removeWhiteBg: true },
  'obj-ocean-pearl': { src: GENERATED_IMAGES.bonusOceanPearl, col: 0, row: 0, fullImage: true, removeWhiteBg: true },
  'obj-cyber-chip': { src: GENERATED_IMAGES.bonusCyberChip, col: 0, row: 0, fullImage: true, removeWhiteBg: true },
  'obj-ice-gem': { src: GENERATED_IMAGES.bonusIceGem, col: 0, row: 0, fullImage: true, removeWhiteBg: true },
  'obj-winged-star': { src: GENERATED_IMAGES.bonusWingedStar, col: 0, row: 0, fullImage: true, removeWhiteBg: true },

  'obj-spikes-wood': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-spikes-ice': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-bomb-classic': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-mine-space': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-cactus': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-laser-gate': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-trap-jaw': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-boulder-moss': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-storm-cloud': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },

  'obj-enemy-slime': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-drone': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-crab': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-ghost': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-spark': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-beetle': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-bot': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-bat': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-golem': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },

  // Stage 4 raster scene card illustrations (16:9 panels, edge-to-edge)
  'scene-human-run': { src: GENERATED_IMAGES.sceneActionsHumanFantasy, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-human-jump': { src: GENERATED_IMAGES.sceneActionsHumanFantasy, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-human-ready': { src: GENERATED_IMAGES.sceneActionsHumanFantasy, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-human-gaze-player': { src: GENERATED_IMAGES.sceneActionsHumanFantasy, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-human-gaze-horizon': { src: GENERATED_IMAGES.sceneActionsHumanFantasy, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-fantasy-hover': { src: GENERATED_IMAGES.sceneActionsHumanFantasy, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-fantasy-wings': { src: GENERATED_IMAGES.sceneActionsHumanFantasy, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-emotion-joy': { src: GENERATED_IMAGES.sceneActionsHumanFantasy, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-emotion-brave': { src: GENERATED_IMAGES.sceneActionsHumanFantasy, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },

  'scene-animal-run': { src: GENERATED_IMAGES.sceneActionsAnimalRobot, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-animal-jump': { src: GENERATED_IMAGES.sceneActionsAnimalRobot, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-animal-ready': { src: GENERATED_IMAGES.sceneActionsAnimalRobot, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-robot-hover': { src: GENERATED_IMAGES.sceneActionsAnimalRobot, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-robot-scan': { src: GENERATED_IMAGES.sceneActionsAnimalRobot, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-robot-dash': { src: GENERATED_IMAGES.sceneActionsAnimalRobot, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-gaze-target': { src: GENERATED_IMAGES.sceneActionsAnimalRobot, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-emotion-curious': { src: GENERATED_IMAGES.sceneActionsAnimalRobot, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 6 },
  'scene-emotion-calm': { src: GENERATED_IMAGES.sceneActionsAnimalRobot, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: false, edgePadPx: 4, cropBoxRatio: { x: 0.52, y: 0.04, w: 0.46, h: 0.92 } },

  'scene-env-artifact': { src: GENERATED_IMAGES.sceneEnvironmentProps, col: 0, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.04, y: 0.06, w: 0.92, h: 0.88 } },
  'scene-env-portal': { src: GENERATED_IMAGES.sceneEnvironmentProps, col: 1, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.04, y: 0.06, w: 0.92, h: 0.88 } },
  'scene-env-arch': { src: GENERATED_IMAGES.sceneEnvironmentProps, col: 0, row: 1, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.04, y: 0.06, w: 0.92, h: 0.88 } },
  'scene-env-particles': { src: GENERATED_IMAGES.sceneEnvironmentProps, col: 1, row: 1, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.04, y: 0.06, w: 0.92, h: 0.88 } },

  // Raster world ground surface strips (seamless side-view floor tiles)
  'ground-forest': { src: GENERATED_IMAGES.worldGroundsStripA, col: 0, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.02, y: 0.30, w: 0.96, h: 0.68 } },
  'ground-space': { src: GENERATED_IMAGES.worldGroundsStripA, col: 1, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.02, y: 0.19, w: 0.96, h: 0.79 } },
  'ground-desert': { src: GENERATED_IMAGES.worldGroundsStripA, col: 0, row: 1, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.02, y: 0.14, w: 0.96, h: 0.84 } },
  'ground-underwater': { src: GENERATED_IMAGES.worldGroundsStripA, col: 1, row: 1, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.02, y: 0.25, w: 0.96, h: 0.73 } },
  'ground-cyber': { src: GENERATED_IMAGES.worldGroundsStripB, col: 0, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.02, y: 0.13, w: 0.96, h: 0.84 } },
  'ground-ice': { src: GENERATED_IMAGES.worldGroundsStripB, col: 1, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.02, y: 0.22, w: 0.96, h: 0.76 } },
  'ground-clouds': { src: GENERATED_IMAGES.worldGroundsStripB, col: 0, row: 1, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.02, y: 0.20, w: 0.96, h: 0.78 } },
  'ground-temple': { src: GENERATED_IMAGES.worldGroundsStripB, col: 1, row: 1, gridCols: 2, gridRows: 2, removeWhiteBg: false, cropBoxRatio: { x: 0.02, y: 0.16, w: 0.96, h: 0.82 } },

  // Raster transparent finish portals (3x3 sheet on solid white)
  'portal-forest': { src: GENERATED_IMAGES.worldPortalsSheet, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 10 },
  'portal-space': { src: GENERATED_IMAGES.worldPortalsSheet, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 10 },
  'portal-desert': { src: GENERATED_IMAGES.worldPortalsSheet, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 10 },
  'portal-underwater': { src: GENERATED_IMAGES.worldPortalsSheet, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 10 },
  'portal-cyber': { src: GENERATED_IMAGES.worldPortalsSheet, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 10 },
  'portal-ice': { src: GENERATED_IMAGES.worldPortalsSheet, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 10 },
  'portal-clouds': { src: GENERATED_IMAGES.worldPortalsSheet, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 10 },
  'portal-victory': { src: GENERATED_IMAGES.worldPortalsSheet, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 10 },
  'portal-crystal': { src: GENERATED_IMAGES.worldPortalsSheet, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 10 },

  // Raster 2D platformer tilemap terrain & platforms (3x3 sheet on solid white)
  'tile-dirt': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },
  'tile-grass': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },
  'tile-stone': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },
  'tile-ice': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },
  'tile-wood': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },
  'plat-small': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },
  'plat-medium': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },
  'plat-long': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },
  'plat-floating': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },
  'plat-steps': { src: GENERATED_IMAGES.tilemapTerrainPlatforms, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 2 },

  // Raster 2D platformer decor & gameplay props (3x3 sheet on solid white)
  'decor-plant': { src: GENERATED_IMAGES.tilemapDecorProps, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 4 },
  'decor-rock': { src: GENERATED_IMAGES.tilemapDecorProps, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 4 },
  'decor-glow': { src: GENERATED_IMAGES.tilemapDecorProps, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 4 },
  'decor-lantern': { src: GENERATED_IMAGES.tilemapDecorProps, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 4 },
  'obj-spring-pad': { src: GENERATED_IMAGES.tilemapDecorProps, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 4 },
  'obj-checkpoint-flag': { src: GENERATED_IMAGES.tilemapDecorProps, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 4 },
  'decor-crystals': { src: GENERATED_IMAGES.tilemapDecorProps, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 4 },
  'decor-sign': { src: GENERATED_IMAGES.tilemapDecorProps, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 4 },
  'obj-thorns-strip': { src: GENERATED_IMAGES.tilemapDecorProps, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 4 },

  // Lesson 3 Step 5 inspiration gallery (visual examples only, not usable as preset game objects)
  'decor-inspire-grass': { src: GENERATED_IMAGES.decorGalleryNature, col: 0, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 6 },
  'decor-inspire-flowers': { src: GENERATED_IMAGES.decorGalleryNature, col: 1, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 6 },
  'decor-inspire-trees': { src: GENERATED_IMAGES.decorGalleryNature, col: 0, row: 1, gridCols: 2, gridRows: 2, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 6 },
  'decor-inspire-mushrooms': { src: GENERATED_IMAGES.decorGalleryNature, col: 1, row: 1, gridCols: 2, gridRows: 2, removeWhiteBg: true, squareCrop: true, alignBottom: true, edgePadPx: 6 },
  'decor-inspire-stones': { src: GENERATED_IMAGES.decorGalleryWorld, col: 0, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: true, squareCrop: true, alignBottom: true, cropBoxRatio: { x: 0.03, y: 0.03, w: 0.92, h: 0.92 } },
  'decor-inspire-lanterns': { src: GENERATED_IMAGES.decorGalleryWorld, col: 1, row: 0, gridCols: 2, gridRows: 2, removeWhiteBg: true, squareCrop: true, alignBottom: true, cropBoxRatio: { x: 0.05, y: 0.03, w: 0.92, h: 0.92 } },
  'decor-inspire-signs': { src: GENERATED_IMAGES.decorGalleryWorld, col: 0, row: 1, gridCols: 2, gridRows: 2, removeWhiteBg: true, squareCrop: true, alignBottom: true, cropBoxRatio: { x: 0.03, y: 0.05, w: 0.92, h: 0.92 } },
  'decor-compare-decor': { src: GENERATED_IMAGES.decorVsObstacleCompare, col: 0, row: 0, gridCols: 1, gridRows: 1, removeWhiteBg: false, fullImage: true, cropBoxRatio: { x: 0.048, y: 0.068, w: 0.415, h: 0.86 } },
  'decor-compare-obstacle': { src: GENERATED_IMAGES.decorVsObstacleCompare, col: 0, row: 0, gridCols: 1, gridRows: 1, removeWhiteBg: false, fullImage: true, cropBoxRatio: { x: 0.537, y: 0.068, w: 0.415, h: 0.86 } },
};

const cachedDataUrls = new Map<string, Promise<string>>();
const imageLoadCache = new Map<string, Promise<HTMLImageElement>>();

function isExternalCrossOriginUrl(src: string): boolean {
  if (!src || src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('/')) {
    return false;
  }
  if (typeof window === 'undefined' || !window.location) {
    return false;
  }
  try {
    const parsed = new URL(src, window.location.href);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return parsed.origin !== window.location.origin;
  } catch {
    return false;
  }
}

function loadImageDirectly(src: string, useAnonymousCors: boolean): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    if (useAnonymousCors) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Не удалось загрузить изображение ${src}`));
    img.src = src;
  });
}

async function loadImageViaCredentialedFetch(src: string): Promise<HTMLImageElement> {
  if (
    typeof fetch !== 'function' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    throw new Error(`Не удалось загрузить изображение ${src}`);
  }
  const response = await fetch(src, { credentials: 'include' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} при загрузке изображения ${src}`);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    return await loadImageDirectly(objectUrl, false);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  const existing = imageLoadCache.get(src);
  if (existing) return existing;

  const useCors = isExternalCrossOriginUrl(src);
  const promise = loadImageDirectly(src, useCors)
    .catch(async (err) => {
      if (!useCors && !src.startsWith('data:') && !src.startsWith('blob:')) {
        try {
          return await loadImageViaCredentialedFetch(src);
        } catch {
          // fall through to throw original error below
        }
      }
      imageLoadCache.delete(src);
      throw err;
    });
  imageLoadCache.set(src, promise);
  return promise;
}

/**
 * Flood-fill near-white background connected to cell edges so interior white details
 * (like Mark's t-shirt, eyes, or crystal highlights) stay intact while outer backdrop becomes transparent.
 */
function keyOuterWhiteBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isNearWhite = (idx: number) => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r > 232 && g > 232 && b > 232 && maxC - minC < 24;
  };

  const pushIfBg = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (isNearWhite(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    pushIfBg(0, y);
    pushIfBg(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    const p = idx * 4;
    data[p + 3] = 0;

    if (x > 0) pushIfBg(x - 1, y);
    if (x < width - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < height - 1) pushIfBg(x, y + 1);
  }

  // Soft 1px edge feathering next to transparent pixels
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      if (data[p + 3] === 0) continue;
      const hasTransparentNeighbor =
        data[((y - 1) * width + x) * 4 + 3] === 0 ||
        data[((y + 1) * width + x) * 4 + 3] === 0 ||
        data[(y * width + x - 1) * 4 + 3] === 0 ||
        data[(y * width + x + 1) * 4 + 3] === 0;
      if (hasTransparentNeighbor && data[p] > 210 && data[p + 1] > 210 && data[p + 2] > 210) {
        data[p + 3] = 90;
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

async function sliceSpriteCanvas(spec: SpriteSliceSpec): Promise<HTMLCanvasElement> {
  const img = await loadHtmlImage(spec.src);
  const canvas = document.createElement('canvas');

  if (spec.fullImage) {
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D недоступен');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (spec.removeWhiteBg) {
      keyOuterWhiteBackground(ctx, canvas.width, canvas.height);
    }
    if (spec.cropBoxRatio) {
      const rx = Math.max(0, Math.min(1, spec.cropBoxRatio.x));
      const ry = Math.max(0, Math.min(1, spec.cropBoxRatio.y));
      const rw = Math.max(0.01, Math.min(1 - rx, spec.cropBoxRatio.w));
      const rh = Math.max(0.01, Math.min(1 - ry, spec.cropBoxRatio.h));
      const sx = Math.round(canvas.width * rx);
      const sy = Math.round(canvas.height * ry);
      const sw = Math.max(1, Math.round(canvas.width * rw));
      const sh = Math.max(1, Math.round(canvas.height * rh));
      const cropped = document.createElement('canvas');
      cropped.width = sw;
      cropped.height = sh;
      const cCtx = cropped.getContext('2d');
      if (!cCtx) throw new Error('Canvas 2D недоступен');
      cCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      return cropped;
    }
    if (spec.cropHeightRatio && spec.cropHeightRatio > 0 && spec.cropHeightRatio < 1) {
      const cropped = document.createElement('canvas');
      cropped.width = canvas.width;
      cropped.height = Math.max(1, Math.floor(canvas.height * spec.cropHeightRatio));
      const cCtx = cropped.getContext('2d');
      if (!cCtx) throw new Error('Canvas 2D недоступен');
      cCtx.drawImage(
        canvas,
        0,
        0,
        canvas.width,
        cropped.height,
        0,
        0,
        cropped.width,
        cropped.height,
      );
      return cropped;
    }
    return canvas;
  }

  const cols = spec.gridCols ?? 2;
  const rows = spec.gridRows ?? 2;
  const cellW = Math.floor(img.naturalWidth / cols);
  const cellH = Math.floor(img.naturalHeight / rows);
  const pad = spec.edgePadPx ?? (spec.removeWhiteBg ? Math.floor(Math.min(cellW, cellH) * 0.015) : 2);
  const padTop = spec.padTopPx ?? 0;

  let srcW = Math.max(1, cellW - pad * 2);
  let srcH = Math.max(1, cellH - pad * 2 - padTop);
  let srcX = spec.col * cellW + pad;
  let srcY = spec.row * cellH + pad + padTop;

  if (spec.cropBoxRatio) {
    srcX = Math.round(spec.col * cellW + cellW * spec.cropBoxRatio.x);
    srcY = Math.round(spec.row * cellH + cellH * spec.cropBoxRatio.y);
    srcW = Math.max(1, Math.round(cellW * spec.cropBoxRatio.w));
    srcH = Math.max(1, Math.round(cellH * spec.cropBoxRatio.h));
  }

  if (spec.squareCrop) {
    const side = Math.max(srcW, srcH);
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D недоступен');
    const drawX = Math.floor((side - srcW) / 2);
    const drawY = spec.alignBottom ? side - srcH : Math.floor((side - srcH) / 2);
    ctx.drawImage(img, srcX, srcY, srcW, srcH, drawX, drawY, srcW, srcH);
    if (spec.removeWhiteBg) {
      keyOuterWhiteBackground(ctx, side, side);
    }
    return canvas;
  }

  canvas.width = srcW;
  canvas.height = srcH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступен');

  ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);

  if (spec.removeWhiteBg) {
    keyOuterWhiteBackground(ctx, canvas.width, canvas.height);
  }
  return canvas;
}

export function getExtractedSpriteUrl(spriteKey: string): Promise<string> {
  if (spriteKey === 'mark-portrait') {
    return Promise.resolve(GENERATED_IMAGES.markPortrait);
  }
  if (spriteKey === 'backup-cave') {
    return Promise.resolve(GENERATED_IMAGES.caveBackground);
  }
  if (spriteKey === 'game-splash-scene') {
    return Promise.resolve(GENERATED_IMAGES.gameSplashScene);
  }
  if (spriteKey === 'comp-example-bad') {
    return Promise.resolve(GENERATED_IMAGES.compExampleBad);
  }
  if (spriteKey === 'comp-example-good') {
    return Promise.resolve(GENERATED_IMAGES.compExampleGood);
  }

  const existing = cachedDataUrls.get(spriteKey);
  if (existing) return existing;

  const spec = SPRITE_SPECS[spriteKey];
  if (!spec) {
    const error = new Error(`Неизвестный spriteKey "${spriteKey}" — ассет не зарегистрирован.`);
    if (import.meta.env?.DEV) {
      console.error('[spriteAssets]', error.message);
    }
    return Promise.reject(error);
  }

  const promise = sliceSpriteCanvas(spec)
    .then((canvas) => canvas.toDataURL('image/png'))
    .catch((err) => {
      cachedDataUrls.delete(spriteKey);
      if (import.meta.env?.DEV) {
        console.error(
          `[spriteAssets] Не удалось загрузить или подготовить спрайт "${spriteKey}" (${spec.src}):`,
          err,
        );
      }
      throw err;
    });

  cachedDataUrls.set(spriteKey, promise);
  return promise;
}

export function getMarkSpriteKey(emotion: MarkEmotion): string {
  switch (emotion) {
    case 'portrait':
      return 'mark-portrait';
    case 'welcome':
      return 'mark-welcome';
    case 'speaking':
    case 'explaining':
      return 'mark-explaining';
    case 'thinking':
      return 'mark-thinking';
    case 'interested':
      return 'mark-interested';
    case 'waiting':
      return 'mark-waiting';
    case 'concerned':
      return 'mark-revision';
    case 'approved':
      return 'mark-approved';
    case 'celebrating':
      return 'mark-celebrating';
    default:
      return 'mark-welcome';
  }
}

export interface BackupKitAssetItem {
  id: string;
  spriteKey: string;
  fileName: string;
  label: string;
  purpose: AssetPurpose;
  description: string;
}

export const BACKUP_STUDIO_ASSETS: BackupKitAssetItem[] = [
  {
    id: 'cave-bg',
    spriteKey: 'backup-cave',
    fileName: 'crystal_cave_location.jpg',
    label: 'Кристальная пещера (фон 16:9)',
    purpose: 'background',
    description: 'Готовая локация с древней аркой, факелом и свободным низом под диалог.',
  },
  {
    id: 'explorer-boy',
    spriteKey: 'backup-hero',
    fileName: 'explorer_leo_character.png',
    label: 'Исследователь Лео (персонаж)',
    purpose: 'character',
    description: 'Главный герой-путешественник на прозрачном фоне для Figma.',
  },
  {
    id: 'helper-robot',
    spriteKey: 'backup-robot',
    fileName: 'helper_pixel_robot.png',
    label: 'Робот-помощник Пиксель (персонаж)',
    purpose: 'character',
    description: 'Компаньон героя на прозрачном фоне.',
  },
  {
    id: 'golden-key',
    spriteKey: 'backup-key',
    fileName: 'ancient_golden_key.png',
    label: 'Золотой ключ (предмет)',
    purpose: 'collectible',
    description: 'Собираемый предмет для уровня раннера.',
  },
  {
    id: 'treasure-map',
    spriteKey: 'backup-map',
    fileName: 'rolled_treasure_map.png',
    label: 'Карта сокровищ (предмет)',
    purpose: 'collectible',
    description: 'Бонусный предмет-артефакт для уровня.',
  },
];

export async function createBackupAssetBlob(
  item: BackupKitAssetItem,
): Promise<{ blob: Blob; width: number; height: number; hasAlpha: boolean }> {
  if (item.spriteKey === 'backup-cave') {
    const res = await fetch(GENERATED_IMAGES.caveBackground);
    const blob = await res.blob();
    const img = await loadHtmlImage(GENERATED_IMAGES.caveBackground);
    return {
      blob,
      width: img.naturalWidth,
      height: img.naturalHeight,
      hasAlpha: false,
    };
  }

  const spec = SPRITE_SPECS[item.spriteKey];
  if (!spec) {
    throw new Error('Неизвестный резервный ассет');
  }
  const canvas = await sliceSpriteCanvas(spec);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Не удалось сформировать PNG'))),
      'image/png',
    );
  });
  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    hasAlpha: true,
  };
}
