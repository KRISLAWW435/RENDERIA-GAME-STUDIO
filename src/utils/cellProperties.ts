import type {
  HazardBehaviorConfig,
  PlatformBehaviorConfig,
  PlatformBehaviorType,
  TilemapCell,
  TilemapLevelData,
} from '../types/project';
import type { PlatformerPassabilityReport } from './platformerPassability';

export const PLATFORM_BEHAVIOR_OPTIONS: Array<{
  type: PlatformBehaviorType;
  label: string;
  shortHint: string;
}> = [
  { type: 'normal', label: 'Обычная', shortHint: 'Прочная платформа без особых эффектов' },
  { type: 'moving', label: 'Движущаяся', shortHint: 'Плавно двигается в заданную сторону' },
  { type: 'breakable', label: 'Разрушающаяся', shortHint: 'Ломается после того, как герой наступит' },
  { type: 'disappearing', label: 'Исчезающая', shortHint: 'Исчезает на время, затем возвращается' },
  { type: 'slippery', label: 'Скользкая', shortHint: 'Герой скользит по поверхности как по льду' },
  { type: 'sticky', label: 'Липкая', shortHint: 'Замедляет шаг и удерживает на поверхности' },
  { type: 'bouncy', label: 'Пружинящая', shortHint: 'Подбрасывает героя выше обычного прыжка' },
];

export const HAZARD_BEHAVIOR_OPTIONS: Array<{
  type: string;
  label: string;
  shortHint: string;
}> = [
  { type: 'static', label: 'Обычная преграда', shortHint: 'Наносит урон при касании' },
  { type: 'bomb', label: 'Бомба с таймером', shortHint: 'Мигает при приближении и взрывается в радиусе' },
  { type: 'falling_meteor', label: 'Падающий метеор', shortHint: 'Появляется сверху с предупреждением' },
  { type: 'rolling_boulder', label: 'Катящийся валун', shortHint: 'Катится по площадке туда-обратно' },
  { type: 'roots', label: 'Колючие корни', shortHint: 'Неподвижная лесная преграда' },
];

export function resolveCellPlatformType(cell: TilemapCell): PlatformBehaviorType {
  if (cell.platformConfig?.type) {
    return cell.platformConfig.type;
  }
  if (cell.ref === 'preset:tile:cloud-moving') {
    return 'moving';
  }
  return 'normal';
}

export function buildPlatformConfigForType(
  type: PlatformBehaviorType,
  prev?: PlatformBehaviorConfig,
): PlatformBehaviorConfig {
  switch (type) {
    case 'moving':
      return {
        type: 'moving',
        direction: prev?.direction === 'horizontal' || prev?.direction === 'left' || prev?.direction === 'right'
          ? prev.direction
          : 'vertical',
        distanceCells: typeof prev?.distanceCells === 'number' ? prev.distanceCells : 3,
        speedPxSec: typeof prev?.speedPxSec === 'number' ? prev.speedPxSec : 75,
      };
    case 'breakable':
      return {
        type: 'breakable',
        breakDelaySec: typeof prev?.breakDelaySec === 'number' ? prev.breakDelaySec : 0.6,
        respawnDelaySec: typeof prev?.respawnDelaySec === 'number' ? prev.respawnDelaySec : 3,
      };
    case 'disappearing':
      return {
        type: 'disappearing',
        fadeDelaySec: typeof prev?.fadeDelaySec === 'number' ? prev.fadeDelaySec : 1.2,
        respawnDelaySec: typeof prev?.respawnDelaySec === 'number' ? prev.respawnDelaySec : 2.5,
      };
    case 'slippery':
      return {
        type: 'slippery',
        intensity: typeof prev?.intensity === 'number' ? prev.intensity : 0.7,
      };
    case 'sticky':
      return {
        type: 'sticky',
        holdDurationSec: typeof prev?.holdDurationSec === 'number' ? prev.holdDurationSec : 0.8,
        intensity: typeof prev?.intensity === 'number' ? prev.intensity : 0.65,
      };
    case 'bouncy':
      return {
        type: 'bouncy',
        bounceMultiplier: typeof prev?.bounceMultiplier === 'number' ? prev.bounceMultiplier : 1.4,
      };
    case 'normal':
    default:
      return { type: 'normal' };
  }
}

export function resolveCellPlatformConfig(cell: TilemapCell): PlatformBehaviorConfig {
  const type = resolveCellPlatformType(cell);
  return buildPlatformConfigForType(type, cell.platformConfig);
}

export function inferHazardBehaviorType(cell: Pick<TilemapCell, 'ref' | 'hazardConfig'>): string {
  if (cell.hazardConfig?.type) return cell.hazardConfig.type;
  const ref = cell.ref || '';
  if (ref.includes('bomb') || ref.includes('mine')) return 'bomb';
  if (ref.includes('meteor')) return 'falling_meteor';
  if (ref.includes('desert-rock') || ref.includes('boulder')) return 'rolling_boulder';
  if (ref.includes('roots')) return 'roots';
  return 'static';
}

export function buildHazardConfigForType(
  type: string,
  prev?: HazardBehaviorConfig,
): HazardBehaviorConfig {
  const baseName = prev?.name;
  const damage = typeof prev?.damage === 'number' && prev.damage >= 1 ? prev.damage : 1;

  if (type === 'bomb') {
    const fuse =
      typeof prev?.fuseSeconds === 'number'
        ? prev.fuseSeconds
        : typeof prev?.fuseSec === 'number'
          ? prev.fuseSec
          : 1.8;
    const radiusCells =
      typeof prev?.blastRadiusCells === 'number' ? prev.blastRadiusCells : 2;
    const respawn =
      typeof prev?.respawnSeconds === 'number'
        ? prev.respawnSeconds
        : typeof prev?.respawnSec === 'number'
          ? prev.respawnSec
          : 5;
    return {
      ...(baseName !== undefined ? { name: baseName } : {}),
      type: 'bomb',
      fuseSec: fuse,
      fuseSeconds: fuse,
      blastRadiusCells: radiusCells,
      damage,
      respawnSec: respawn,
      respawnSeconds: respawn,
    };
  }

  if (type === 'falling_meteor') {
    const warn = typeof prev?.warningSec === 'number' ? prev.warningSec : 0.65;
    const speed = typeof prev?.fallSpeedPxSec === 'number' ? prev.fallSpeedPxSec : 340;
    const interval =
      typeof prev?.fallIntervalSec === 'number'
        ? prev.fallIntervalSec
        : typeof prev?.respawnSeconds === 'number'
          ? prev.respawnSeconds
          : typeof prev?.respawnSec === 'number'
            ? prev.respawnSec
            : 3.2;
    return {
      ...(baseName !== undefined ? { name: baseName } : {}),
      type: 'falling_meteor',
      warningSec: warn,
      fallSpeedPxSec: speed,
      fallIntervalSec: interval,
      respawnSeconds: interval,
      damage,
    };
  }

  if (type === 'rolling_boulder') {
    const span = typeof prev?.rollSpanCells === 'number' ? prev.rollSpanCells : 5;
    const speed = typeof prev?.rollSpeedPxSec === 'number' ? prev.rollSpeedPxSec : 110;
    return {
      ...(baseName !== undefined ? { name: baseName } : {}),
      type: 'rolling_boulder',
      rollSpanCells: span,
      rollSpeedPxSec: speed,
      damage,
    };
  }

  return {
    ...(baseName !== undefined ? { name: baseName } : {}),
    type: type || 'static',
    damage,
  };
}

export function resolveCellHazardConfig(
  cell: TilemapCell,
  fallbackTitle?: string,
): HazardBehaviorConfig {
  const type = inferHazardBehaviorType(cell);
  const built = buildHazardConfigForType(type, cell.hazardConfig);
  if (built.name === undefined && fallbackTitle) {
    built.name = fallbackTitle;
  }
  return built;
}

export function updateCellAtCoordinates(
  tilemap: TilemapLevelData,
  col: number,
  row: number,
  updater: (cell: TilemapCell) => TilemapCell,
  layer?: 'foreground' | 'decor',
): TilemapLevelData {
  let changed = false;
  const nextCells =
    layer === 'decor'
      ? tilemap.cells
      : tilemap.cells.map((cell) => {
          if (cell.col !== col || cell.row !== row) return cell;
          if (layer === 'foreground' && cell.kind === 'decor') return cell;
          changed = true;
          return updater(cell);
        });
  const nextDecorCells =
    layer === 'foreground' || !Array.isArray(tilemap.decorCells)
      ? tilemap.decorCells
      : tilemap.decorCells.map((cell) => {
          if (cell.col !== col || cell.row !== row) return cell;
          changed = true;
          return updater(cell);
        });
  return changed
    ? {
        ...tilemap,
        cells: nextCells,
        ...(nextDecorCells !== undefined ? { decorCells: nextDecorCells } : {}),
      }
    : tilemap;
}

export interface PlaytestRouteDialogContent {
  hasProblem: boolean;
  title: string;
  message: string;
  solutionHint?: string;
}

export function buildPlaytestRouteFeedback(
  report: PlatformerPassabilityReport,
  isLesson2: boolean,
): PlaytestRouteDialogContent {
  const hasProblem = report.status === 'unpassable' || report.issues.length > 0;
  if (!hasProblem) {
    return {
      hasProblem: false,
      title: 'Маршрут проверен',
      message: 'Путь от старта до финишного портала открыт — удачного забега!',
    };
  }

  if (!isLesson2) {
    return {
      hasProblem: true,
      title: 'Проверка маршрута: нужна доработка',
      message:
        'Кажется, сейчас герой не может добраться от старта до финишного портала. Проверь карту уровня и попробуй найти проблемный участок самостоятельно.',
    };
  }

  // Lesson 2: friendly message + concrete solution suggestion, without technical jump math
  const issuesText = report.issues.join(' ').toLowerCase();
  const spawnIssue = report.issues.find((iss) => iss.toLowerCase().includes('старт')) || '';
  const spawnIssueLower = spawnIssue.toLowerCase();
  let message =
    'Кажется, между платформами слишком большое расстояние. Попробуй добавить промежуточную платформу.';
  let solutionHint =
    'Поставь 1–2 блока платформы между разрывом, чтобы герой спокойно перепрыгнул к цели.';

  if (spawnIssue) {
    if (spawnIssueLower.includes('границ')) {
      message = 'Точка старта героя выходит за пределы уровня.';
      solutionHint = 'Перемести зелёный маркер старта внутрь карты над твёрдой платформой.';
    } else if (spawnIssueLower.includes('полный рост') || spawnIssueLower.includes('низкий блок')) {
      message = 'Над точкой старта висит блок — герою не хватает высоты, чтобы встать.';
      solutionHint = 'Удали блок прямо над зелёным маркером старта, чтобы над головой героя было свободно.';
    } else if (spawnIssueLower.includes('застрял') || spawnIssueLower.includes('внутри')) {
      message = 'Точка старта пересекается с твёрдым блоком — герой застрянет на месте.';
      solutionHint = 'Убери блок с клетки старта или переставь зелёный маркер старта на свободное место над платформой.';
    } else if (spawnIssueLower.includes('враг')) {
      message = 'В точке появления героя стоит враг — герой сразу столкнётся с ним на старте.';
      solutionHint = 'Переставь врага дальше по маршруту, чтобы у героя было безопасное место на старте.';
    } else if (spawnIssueLower.includes('опасн') || spawnIssueLower.includes('шип') || spawnIssueLower.includes('ловушк')) {
      message = 'В зоне старта стоит опасная преграда — герой получит урон сразу при появлении.';
      solutionHint = 'Убери шипы или ловушку с клетки старта и соседних клеток перед героем.';
    } else if (spawnIssueLower.includes('опор') || spawnIssueLower.includes('пропаст')) {
      message = 'Под ногами героя на старте нет твёрдой платформы — он сразу упадёт вниз.';
      solutionHint = 'Поставь прочную платформу прямо под зелёным маркером старта.';
    } else {
      message = spawnIssue;
      solutionHint = report.hints[0] || 'Проверь зелёную точку старта: под ногами должна быть платформа, а вокруг — свободно.';
    }
  } else if (issuesText.includes('портал') || issuesText.includes('финиш')) {
    if (issuesText.includes('шипы') || issuesText.includes('опасност') || issuesText.includes('замурован')) {
      message = 'Путь к финишному порталу перекрыт. Освободи клетку финиша от блоков или преград!';
      solutionHint = 'Удали лишний объект с клетки портала, чтобы герой смог зайти в него.';
    } else if (issuesText.includes('пропаст') || issuesText.includes('висит')) {
      message = 'Финишный портал висит над пропастью — под ним нужна платформа.';
      solutionHint = 'Подставь твёрдую площадку прямо под финишным порталом.';
    } else {
      message =
        'Кажется, между платформами слишком большое расстояние. Попробуй добавить промежуточную платформу.';
      solutionHint = report.hints[0] || solutionHint;
    }
  } else if (report.hints[0]) {
    solutionHint = report.hints[0];
  }

  return {
    hasProblem: true,
    title: 'Марк проверил маршрут',
    message,
    solutionHint,
  };
}
