import type {
  HeroGameplayConfig,
  PlatformerDifficultyPreset,
  RunnerLevelConfig,
  TilemapCell,
  TilemapLevelData,
} from '../types/project';
import { computeHeroWorldMetrics } from './heroConfig';

export const PLATFORMER_ENGINE_GRAVITY = 1850;

export interface PlatformerPresetConfig {
  id: PlatformerDifficultyPreset;
  label: string;
  moveSpeedPxSec: number;
  jumpVelocityPxSec: number;
  animFps: number;
  description: string;
}

export const PLATFORMER_PRESETS: Record<PlatformerDifficultyPreset, PlatformerPresetConfig> = {
  easy: {
    id: 'easy',
    label: 'Легко',
    moveSpeedPxSec: 265,
    jumpVelocityPxSec: 730,
    animFps: 9,
    description: 'Спокойный темп и высокий прыжок — удобно знакомиться с управлением.',
  },
  medium: {
    id: 'medium',
    label: 'Средне',
    moveSpeedPxSec: 295,
    jumpVelocityPxSec: 710,
    animFps: 10,
    description: 'Классический ритм платформера с точными прыжками.',
  },
  hard: {
    id: 'hard',
    label: 'Сложно',
    moveSpeedPxSec: 335,
    jumpVelocityPxSec: 685,
    animFps: 12,
    description: 'Быстрый бег и испытания для опытных игроков.',
  },
};

export type PassabilityStatus = 'passable' | 'risky' | 'unpassable';

export interface PassabilityProblemCell {
  col: number;
  row: number;
  reason: string;
}

export interface PlatformerPassabilityReport {
  status: PassabilityStatus;
  label: string;
  summary: string;
  issues: string[];
  hints: string[];
  markTip: string;
  problemCells: PassabilityProblemCell[];
  portalReachable: boolean;
  reachablePercent: number;
  reachableCells: Array<{ col: number; row: number }>;
  routeMinCol: number;
  routeMaxCol: number;
  jumpHeightPx: number;
  jumpReachPx: number;
  jumpHeightTiles: number;
  jumpReachTiles: number;
  stats: {
    solidCount: number;
    maxConnectedSolidChain: number;
    collectibleCount: number;
    hazardCount: number;
    enemyCount: number;
    checkpointCount: number;
    springCount: number;
    maxPitTiles: number;
  };
}

function keyOf(col: number, row: number): string {
  return `${col},${row}`;
}

function resolveCellKind(cell: TilemapCell): NonNullable<TilemapCell['kind']> {
  if (cell.kind) return cell.kind;
  if (cell.category === 'surface' || cell.category === 'platform') return 'solid';
  if (cell.category === 'decor') return 'decor';
  if (cell.ref.includes('spring')) return 'spring';
  if (cell.ref.includes('checkpoint')) return 'checkpoint';
  if (cell.ref.includes(':col:')) return 'collectible';
  if (cell.ref.includes(':enemy:') || cell.ref.includes(':enm:')) return 'enemy';
  if (cell.ref.includes(':obs:') || cell.ref.includes('thorns')) return 'hazard';
  return 'decor';
}

export function analyzePlatformerPassability(
  tilemap: TilemapLevelData,
  levelConfig?: Pick<RunnerLevelConfig, 'speedPreset' | 'jumpPreset'>,
  heroOptions?: {
    gameplay?: Partial<HeroGameplayConfig> | null;
    scale?: number;
  },
): PlatformerPassabilityReport {
  const cols = Math.max(16, tilemap.cols || 48);
  const rows = Math.max(8, tilemap.rows || 12);
  const ts = Math.max(24, tilemap.tileSize || 45);

  const fallbackSpeed =
    levelConfig?.speedPreset === 'fast' ? 330 : levelConfig?.speedPreset === 'normal' ? 295 : 265;
  const fallbackJump =
    levelConfig?.jumpPreset === 'high' ? 780 : levelConfig?.jumpPreset === 'low' ? 620 : 720;

  const moveSpeedPxSec = Math.max(120, Math.min(520, Number(tilemap.moveSpeedPxSec) || fallbackSpeed));
  const jumpVelocityPxSec = Math.max(420, Math.min(1050, Number(tilemap.jumpVelocityPxSec) || fallbackJump));

  const jumpHeightPx = Math.round((jumpVelocityPxSec * jumpVelocityPxSec) / (2 * PLATFORMER_ENGINE_GRAVITY));
  const flatAirTime = (2 * jumpVelocityPxSec) / PLATFORMER_ENGINE_GRAVITY;
  const jumpReachPx = Math.round(moveSpeedPxSec * flatAirTime);
  const jumpHeightTiles = Number((jumpHeightPx / ts).toFixed(1));
  const jumpReachTiles = Number((jumpReachPx / ts).toFixed(1));

  const solidSet = new Set<string>();
  const hazardSet = new Set<string>();
  const enemySet = new Set<string>();
  const springSet = new Set<string>();
  let collectibleCount = 0;
  let hazardCount = 0;
  let enemyCount = 0;
  let checkpointCount = 0;
  let springCount = 0;

  for (const cell of tilemap.cells || []) {
    if (!cell || !cell.ref) continue;
    const c = Math.floor(cell.col);
    const r = Math.floor(cell.row);
    if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
    const kind = resolveCellKind(cell);
    const k = keyOf(c, r);
    if (kind === 'solid') solidSet.add(k);
    else if (kind === 'hazard') {
      hazardSet.add(k);
      hazardCount += 1;
    } else if (kind === 'spring') {
      springSet.add(k);
      springCount += 1;
    } else if (kind === 'collectible') {
      collectibleCount += 1;
    } else if (kind === 'enemy') {
      enemySet.add(k);
      enemyCount += 1;
    } else if (kind === 'checkpoint') {
      checkpointCount += 1;
    }
  }

  // Largest connected component of solid blocks (horizontal, vertical, or diagonal steps)
  let maxConnectedSolidChain = 0;
  {
    const solidVisited = new Set<string>();
    for (const sk of solidSet) {
      if (solidVisited.has(sk)) continue;
      solidVisited.add(sk);
      const compQueue = [sk];
      let compSize = 0;
      while (compQueue.length > 0) {
        const curKey = compQueue.shift()!;
        compSize += 1;
        const [colStr, rowStr] = curKey.split(',');
        const cc = Number(colStr);
        const rr = Number(rowStr);
        for (let dc = -1; dc <= 1; dc++) {
          for (let dr = -1; dr <= 1; dr++) {
            if (dc === 0 && dr === 0) continue;
            const nk = keyOf(cc + dc, rr + dr);
            if (solidSet.has(nk) && !solidVisited.has(nk)) {
              solidVisited.add(nk);
              compQueue.push(nk);
            }
          }
        }
      }
      if (compSize > maxConnectedSolidChain) {
        maxConnectedSolidChain = compSize;
      }
    }
  }

  const sp = tilemap.spawn || { col: 2, row: rows - 3 };
  const pr = tilemap.portal || { col: cols - 4, row: rows - 3 };

  // Measure contiguous pits along the active route between spawn and finish portal
  const routeStartCol = Math.max(0, Math.min(cols - 1, Math.min(sp.col, pr.col)));
  const routeEndCol = Math.max(0, Math.min(cols - 1, Math.max(sp.col, pr.col)));
  let currentPit = 0;
  let maxPitTiles = 0;
  for (let c = routeStartCol; c <= routeEndCol; c++) {
    let colHasSolid = false;
    for (let r = 0; r < rows; r++) {
      if (solidSet.has(keyOf(c, r))) {
        colHasSolid = true;
        break;
      }
    }
    if (!colHasSolid) {
      currentPit += 1;
      if (currentPit > maxPitTiles) maxPitTiles = currentPit;
    } else {
      currentPit = 0;
    }
  }

  const issues: string[] = [];
  const hints: string[] = [];
  const problemCells: PassabilityProblemCell[] = [];
  const addedProblemKeys = new Set<string>();
  const addProblemCell = (col: number, row: number, reason: string) => {
    const safeC = Math.max(0, Math.min(cols - 1, Math.round(col)));
    const safeR = Math.max(0, Math.min(rows - 1, Math.round(row)));
    const k = keyOf(safeC, safeR);
    if (addedProblemKeys.has(k)) return;
    addedProblemKeys.add(k);
    problemCells.push({ col: safeC, row: safeR, reason });
  };

  // Record exact pit gap columns exceeding jump reach along the active route
  {
    const maxSafePit = Math.max(3, Math.floor(jumpReachTiles));
    let pitStart = -1;
    for (let c = routeStartCol; c <= routeEndCol; c++) {
      let colHasSolid = false;
      for (let r = 0; r < rows; r++) {
        if (solidSet.has(keyOf(c, r))) {
          colHasSolid = true;
          break;
        }
      }
      if (!colHasSolid) {
        if (pitStart === -1) pitStart = c;
      } else {
        if (pitStart !== -1 && c - pitStart > maxSafePit) {
          for (let pc = pitStart; pc < c; pc++) {
            addProblemCell(pc, Math.max(0, sp.row + 1), 'Слишком широкая пропасть — добавь сюда платформу');
          }
        }
        pitStart = -1;
      }
    }
    if (pitStart !== -1 && routeEndCol - pitStart + 1 > maxSafePit) {
      for (let pc = pitStart; pc <= routeEndCol; pc++) {
        addProblemCell(pc, Math.max(0, sp.row + 1), 'Слишком широкая пропасть — добавь сюда платформу');
      }
    }
  }

  const inBounds = (c: number, r: number) => c >= 0 && c < cols && r >= 0 && r < rows;
  const hasStandRoom = (c: number, r: number) =>
    inBounds(c, r) && !solidSet.has(keyOf(c, r)) && (r === 0 || !solidSet.has(keyOf(c, r - 1)));

  // Hero physical collider footprint at spawn (centered on (sp.col + 0.5) * ts)
  const heroMetrics = computeHeroWorldMetrics(ts, heroOptions?.gameplay, heroOptions?.scale ?? 1);
  const spawnCenterX = (sp.col + 0.5) * ts;
  const spawnFootLeft = spawnCenterX - heroMetrics.hitW * 0.5 + 3;
  const spawnFootRight = spawnCenterX + heroMetrics.hitW * 0.5 - 3;
  const footColMin = Math.max(0, Math.min(cols - 1, Math.floor(spawnFootLeft / ts)));
  const footColMax = Math.max(0, Math.min(cols - 1, Math.floor(spawnFootRight / ts)));
  const heroRowsHeight = Math.max(1, Math.ceil((heroMetrics.hitH - 4) / ts));

  const collectSpawnColliderCols = () => {
    const res: number[] = [];
    for (let c = footColMin; c <= footColMax; c++) {
      res.push(c);
    }
    return res.length > 0 ? res : [sp.col];
  };

  // Validate hero spawn position using actual collider dimensions, floor support & safe space
  let startNode: { col: number; row: number } | null = null;
  if (!inBounds(sp.col, sp.row)) {
    issues.push('Точка старта героя выходит за границы уровня.');
    addProblemCell(sp.col, sp.row, 'Старт за границами уровня');
  } else {
    const spanCols = collectSpawnColliderCols();
    const initialBodyTopRow = Math.max(0, sp.row - heroRowsHeight + 1);

    let solidInFootRow = false;
    let solidAboveHead = false;
    let hazardInSpawnBox: { col: number; row: number } | null = null;
    let enemyInSpawnBox: { col: number; row: number } | null = null;

    for (const c of spanCols) {
      if (solidSet.has(keyOf(c, sp.row))) {
        solidInFootRow = true;
      }
      for (let r = initialBodyTopRow; r < sp.row; r++) {
        if (solidSet.has(keyOf(c, r))) {
          solidAboveHead = true;
        }
      }
      for (let r = initialBodyTopRow; r <= sp.row; r++) {
        if (!hazardInSpawnBox && hazardSet.has(keyOf(c, r))) {
          hazardInSpawnBox = { col: c, row: r };
        }
        if (!enemyInSpawnBox && enemySet.has(keyOf(c, r))) {
          enemyInSpawnBox = { col: c, row: r };
        }
      }
    }

    // Check drop path from spawn down to supporting solid platform across hero foot span
    let landingRow: number | null = null;
    if (!solidInFootRow) {
      for (let r = sp.row; r < rows - 1; r++) {
        let blockedAtRow = false;
        let hasFloorBelow = false;
        for (const c of spanCols) {
          if (solidSet.has(keyOf(c, r))) {
            blockedAtRow = true;
            break;
          }
          if (solidSet.has(keyOf(c, r + 1))) {
            hasFloorBelow = true;
          }
        }
        if (blockedAtRow) break;
        if (hasFloorBelow) {
          landingRow = r;
          // Also check landing spot body collider for hazards/enemies/low ceiling
          const landTopRow = Math.max(0, r - heroRowsHeight + 1);
          for (const c of spanCols) {
            for (let br = landTopRow; br <= r; br++) {
              if (br < r && solidSet.has(keyOf(c, br))) {
                solidAboveHead = true;
              }
              if (!hazardInSpawnBox && hazardSet.has(keyOf(c, br))) {
                hazardInSpawnBox = { col: c, row: br };
              }
              if (!enemyInSpawnBox && enemySet.has(keyOf(c, br))) {
                enemyInSpawnBox = { col: c, row: br };
              }
            }
          }
          break;
        }
      }
    }

    if (solidInFootRow) {
      issues.push('Герой на старте застрял внутри твёрдого блока — убери блок со старта или перенеси старт выше.');
      addProblemCell(sp.col, sp.row, 'Старт внутри твёрдого блока');
    } else if (solidAboveHead) {
      issues.push('Над точкой старта слишком низкий блок — герою не хватает места в полный рост.');
      addProblemCell(sp.col, Math.max(0, sp.row - 1), 'Блок мешает герою на старте');
    }

    if (hazardInSpawnBox) {
      issues.push('В зоне старта стоит опасная преграда — убери шипы или ловушку рядом со стартом.');
      addProblemCell(hazardInSpawnBox.col, hazardInSpawnBox.row, 'Опасность в зоне старта');
    }

    if (enemyInSpawnBox) {
      issues.push('На точке старта стоит враг — переставь врага дальше по маршруту.');
      addProblemCell(enemyInSpawnBox.col, enemyInSpawnBox.row, 'Враг на клетке старта');
    }

    if (!solidInFootRow && landingRow === null) {
      issues.push('Под точкой старта нет твёрдой опоры — поставь платформу прямо под ногами героя.');
      addProblemCell(sp.col, Math.min(rows - 1, sp.row + 1), 'Нет опоры под стартом');
    }

    if (
      !solidInFootRow &&
      !solidAboveHead &&
      !hazardInSpawnBox &&
      !enemyInSpawnBox &&
      landingRow !== null
    ) {
      startNode = { col: sp.col, row: landingRow };
    }
  }

  // Validate portal tile & floor underneath
  const portalValidBase =
    inBounds(pr.col, pr.row) &&
    !solidSet.has(keyOf(pr.col, pr.row)) &&
    !hazardSet.has(keyOf(pr.col, pr.row));
  let portalHasFloor = false;
  if (!inBounds(pr.col, pr.row)) {
    issues.push('Финишный портал выходит за границы карты.');
    addProblemCell(pr.col, pr.row, 'Портал за границами карты');
  } else if (solidSet.has(keyOf(pr.col, pr.row))) {
    issues.push('Финишный портал замурован в твёрдом блоке — освободи для него место.');
    addProblemCell(pr.col, pr.row, 'Портал замурован в блоке');
  } else if (hazardSet.has(keyOf(pr.col, pr.row))) {
    issues.push('На клетке финишного портала стоят шипы — убери опасность с финиша.');
    addProblemCell(pr.col, pr.row, 'Опасность на клетке портала');
  } else {
    for (let r = pr.row; r < Math.min(rows - 1, pr.row + 3); r++) {
      if (solidSet.has(keyOf(pr.col, r + 1))) {
        portalHasFloor = true;
        break;
      }
    }
    if (!portalHasFloor) {
      issues.push('Финишный портал висит над пропастью — поставь платформу прямо под ним.');
      addProblemCell(pr.col, Math.min(rows - 1, pr.row + 1), 'Поставь платформу под порталом');
    }
  }

  // Standable graph nodes (c, r) where (c, r+1) is solid and headroom exists
  const standableSet = new Set<string>();
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows - 1; r++) {
      if (solidSet.has(keyOf(c, r + 1)) && hasStandRoom(c, r)) {
        standableSet.add(keyOf(c, r));
      }
    }
  }

  // Ballistic arc clearance test matching runtime physics
  const canJumpArc = (c1: number, r1: number, c2: number, r2: number, launchV: number): boolean => {
    const dc = c2 - c1;
    const absDc = Math.abs(dc);
    if (absDc > 9) return false;
    const dy = (r2 - r1) * ts; // negative = jumping higher
    const disc = launchV * launchV + 2 * PLATFORMER_ENGINE_GRAVITY * dy;
    if (disc < 0) return false;

    const tLand = (launchV + Math.sqrt(disc)) / PLATFORMER_ENGINE_GRAVITY;
    const startX = (c1 + 0.5) * ts;
    const targetX = (c2 + 0.5) * ts;
    const horizDist = Math.abs(targetX - startX);
    const maxHorizReach = moveSpeedPxSec * 0.94 * tLand + ts * 0.48;
    if (horizDist > maxHorizReach) return false;

    const startY = (r1 + 1) * ts;
    const steps = Math.max(10, absDc * 4);
    const heroHalfW = 12;
    const heroHitH = Math.min(64, ts * 1.42);

    const testCurve = (easeX: (frac: number) => number): boolean => {
      for (let s = 1; s < steps; s++) {
        const frac = s / steps;
        const t = tLand * frac;
        const cx = startX + (targetX - startX) * easeX(frac);
        const cy = startY - launchV * t + 0.5 * PLATFORMER_ENGINE_GRAVITY * t * t;

        const minCol = Math.floor((cx - heroHalfW) / ts);
        const maxCol = Math.floor((cx + heroHalfW) / ts);
        const minRow = Math.floor((cy - heroHitH + 4) / ts);
        const maxRow = Math.floor((cy - 4) / ts);

        for (let col = minCol; col <= maxCol; col++) {
          for (let row = minRow; row <= maxRow; row++) {
            if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
            if (solidSet.has(keyOf(col, row))) return false;
          }
        }
      }
      return true;
    };

    // Linear, rise-then-steer (onto elevated ledges), and clear-then-drop
    return (
      testCurve((f) => f) ||
      testCurve((f) => Math.pow(f, 1.8)) ||
      testCurve((f) => 1 - Math.pow(1 - f, 1.8))
    );
  };

  const visited = new Set<string>();
  const queue: Array<{ col: number; row: number }> = [];

  if (startNode) {
    const sk = keyOf(startNode.col, startNode.row);
    visited.add(sk);
    queue.push(startNode);
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const hasSpringHere = springSet.has(keyOf(cur.col, cur.row));
    const launchV = hasSpringHere ? jumpVelocityPxSec * 1.38 : jumpVelocityPxSec;
    const maxUpTiles = Math.floor(((launchV * launchV) / (2 * PLATFORMER_ENGINE_GRAVITY) - 2) / ts);

    // 1. Direct horizontal walk (-1, +1)
    for (const stepDir of [-1, 1]) {
      const nc = cur.col + stepDir;
      const nk = keyOf(nc, cur.row);
      if (standableSet.has(nk) && !hazardSet.has(nk) && !visited.has(nk)) {
        visited.add(nk);
        queue.push({ col: nc, row: cur.row });
      }
    }

    // 2. Jumps & drops to nearby standable platforms
    const minRow = Math.max(0, cur.row - maxUpTiles);
    const maxRow = rows - 2;
    const minCol = Math.max(0, cur.col - 8);
    const maxCol = Math.min(cols - 1, cur.col + 8);

    for (let nc = minCol; nc <= maxCol; nc++) {
      for (let nr = minRow; nr <= maxRow; nr++) {
        if (nc === cur.col && nr === cur.row) continue;
        const nk = keyOf(nc, nr);
        if (!standableSet.has(nk) || visited.has(nk)) continue;
        // Don't finish a jump directly onto spikes unless it's unavoidable? Avoiding landing squarely on hazards keeps check honest!
        if (hazardSet.has(nk)) continue;

        if (canJumpArc(cur.col, cur.row, nc, nr, launchV)) {
          visited.add(nk);
          queue.push({ col: nc, row: nr });
        }
      }
    }
  }

  // Check if portal hitbox overlaps any visited standable cell (portal is ~2 tiles tall & slightly wider than 1 col)
  let portalReachable = false;
  if (portalValidBase && portalHasFloor) {
    for (const vk of visited) {
      const [vcStr, vrStr] = vk.split(',');
      const vc = Number(vcStr);
      const vr = Number(vrStr);
      if (Math.abs(vc - pr.col) <= 1 && vr >= pr.row - 1 && vr <= pr.row + 1) {
        portalReachable = true;
        break;
      }
    }
    // Also check if hero can jump right through the portal air space from any visited cell
    if (!portalReachable) {
      for (const vk of visited) {
        const [vcStr, vrStr] = vk.split(',');
        const vc = Number(vcStr);
        const vr = Number(vrStr);
        if (Math.abs(vc - pr.col) <= 5) {
          const launchV = springSet.has(vk) ? jumpVelocityPxSec * 1.38 : jumpVelocityPxSec;
          if (canJumpArc(vc, vr, pr.col, pr.row, launchV)) {
            portalReachable = true;
            break;
          }
        }
      }
    }
  }

  const reachablePercent =
    standableSet.size > 0 ? Math.min(100, Math.round((visited.size / standableSet.size) * 100)) : 0;

  if (startNode && portalValidBase && portalHasFloor && !portalReachable) {
    issues.push(
      'Герой пока не может добраться от старта до финишного портала — проверь расстояние между платформами.',
    );
    hints.push('Сократи слишком широкие пропасти или поставь промежуточную платформу / пружину-батут.');
    // Flag rightmost reachable edge + portal cell if not already flagged
    let maxVisitedCol = startNode.col;
    let maxVisitedRow = startNode.row;
    for (const vk of visited) {
      const [vcStr, vrStr] = vk.split(',');
      const vc = Number(vcStr);
      const vr = Number(vrStr);
      if (vc > maxVisitedCol) {
        maxVisitedCol = vc;
        maxVisitedRow = vr;
      }
    }
    if (maxVisitedCol < pr.col - 1) {
      addProblemCell(maxVisitedCol + 1, Math.min(rows - 1, maxVisitedRow + 1), 'Дальше нет достижимой платформы');
    }
    addProblemCell(pr.col, pr.row, 'Финиш пока недостижим со старта');
  }

  if (maxPitTiles > Math.max(3, Math.floor(jumpReachTiles))) {
    issues.push('Между платформами слишком большой разрыв — герой не сможет его перепрыгнуть.');
    hints.push('Добавь промежуточную платформу, чтобы сократить расстояние прыжка.');
  }

  if (collectibleCount === 0) {
    hints.push('Добавь хотя бы 2–3 монетки или кристалла на платформы — так маршрут станет интереснее.');
  }

  if (hazardCount === 0 && enemyCount === 0) {
    hints.push('Поставь хотя бы 1 препятствие (шипы или стража), чтобы игроку было что преодолевать.');
  }

  let status: PassabilityStatus = 'passable';
  let label = 'Уровень проходим';
  if (issues.length > 0 && (!portalReachable || !startNode || !portalValidBase || !portalHasFloor)) {
    status = 'unpassable';
    label = 'Уровень непроходим';
  } else if (issues.length > 0 || reachablePercent < 55 || jumpHeightTiles < 2.1) {
    status = 'risky';
    label = 'Есть сложные места';
    if (jumpHeightTiles < 2.1) {
      hints.push('Для высоких платформ приподними силу прыжка или добавь пружину-батут.');
    }
  }

  const summary =
    status === 'passable'
      ? 'Маршрут от старта до финишного портала проходим!'
      : status === 'risky'
        ? issues[0] || 'Часть платформ труднодоступна — проверь расстояния в тестовой игре.'
        : issues[0] || 'От старта до финиша пока нет проходимого пути.';

  const markTip =
    status === 'passable'
      ? 'Отличный маршрут! Обязательно нажми «Запустить игру» и проверь уровень сам.'
      : status === 'risky'
        ? 'Уровень можно пройти, но некоторые прыжки впритык. Проверь высокие платформы.'
        : 'Марк подсказывает: поставь недостающую платформу или подвинь портал ближе, чтобы герой точно допрыгнул!';

  const reachableCells: Array<{ col: number; row: number }> = [];
  for (const vk of visited) {
    const [vcStr, vrStr] = vk.split(',');
    reachableCells.push({ col: Number(vcStr), row: Number(vrStr) });
  }

  return {
    status,
    label,
    summary,
    issues,
    hints,
    markTip,
    problemCells,
    portalReachable,
    reachablePercent,
    reachableCells,
    routeMinCol: routeStartCol,
    routeMaxCol: routeEndCol,
    jumpHeightPx,
    jumpReachPx,
    jumpHeightTiles,
    jumpReachTiles,
    stats: {
      solidCount: solidSet.size,
      maxConnectedSolidChain,
      collectibleCount,
      hazardCount,
      enemyCount,
      checkpointCount,
      springCount,
      maxPitTiles,
    },
  };
}

/**
 * Checks whether a target grid cell (e.g. a collectible) is reachable by the player's
 * movement & jump physics from any visited standable cell along the playable route.
 */
export function isGridCellAccessibleFromRoute(
  tilemap: TilemapLevelData,
  targetCol: number,
  targetRow: number,
  report: Pick<PlatformerPassabilityReport, 'reachableCells' | 'jumpHeightTiles' | 'jumpReachTiles'>,
): boolean {
  const cols = Math.max(16, tilemap.cols || 48);
  const rows = Math.max(8, tilemap.rows || 12);
  const c = Math.floor(targetCol);
  const r = Math.floor(targetRow);
  if (c < 0 || c >= cols || r < 0 || r >= rows) return false;

  // Reject items buried inside a solid block
  const solidSet = new Set<string>();
  const springSet = new Set<string>();
  for (const cell of tilemap.cells || []) {
    if (!cell || !cell.ref) continue;
    const kind = resolveCellKind(cell);
    const k = keyOf(Math.floor(cell.col), Math.floor(cell.row));
    if (kind === 'solid') solidSet.add(k);
    else if (kind === 'spring') springSet.add(k);
  }
  if (solidSet.has(keyOf(c, r))) return false;

  const maxJumpUp = Math.max(2, report.jumpHeightTiles + 0.9);
  const maxJumpHoriz = Math.max(3, Math.ceil(report.jumpReachTiles * 0.72));

  for (const rc of report.reachableCells) {
    // Directly reachable by walking/standing (hero is ~1.5-2 tiles tall)
    if (Math.abs(rc.col - c) <= 1 && r >= rc.row - 2 && r <= rc.row) {
      return true;
    }
    // Reachable mid-jump or drop from a visited platform tile
    const hasSpring = springSet.has(keyOf(rc.col, rc.row));
    const effJumpUp = hasSpring ? maxJumpUp * 1.45 : maxJumpUp;
    const dc = Math.abs(rc.col - c);
    const upTiles = rc.row - r;
    const downTiles = r - rc.row;
    if (dc <= maxJumpHoriz && upTiles >= -2 && upTiles <= effJumpUp) {
      return true;
    }
    if (dc <= 2 && downTiles > 0 && downTiles <= 3) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether a hazard cell is placed on or near the playable route (not isolated off-map
 * and not overlapping spawn/portal directly).
 */
export function isHazardOnPlayableRoute(
  tilemap: TilemapLevelData,
  hazardCol: number,
  hazardRow: number,
  report: Pick<PlatformerPassabilityReport, 'reachableCells' | 'jumpHeightTiles' | 'routeMinCol' | 'routeMaxCol'>,
): boolean {
  const cols = Math.max(16, tilemap.cols || 48);
  const rows = Math.max(8, tilemap.rows || 12);
  const c = Math.floor(hazardCol);
  const r = Math.floor(hazardRow);
  if (c < 0 || c >= cols || r < 0 || r >= rows) return false;
  if (c === tilemap.spawn.col && r === tilemap.spawn.row) return false;
  if (c === tilemap.portal.col && r === tilemap.portal.row) return false;

  const solidSet = new Set<string>();
  for (const cell of tilemap.cells || []) {
    if (!cell || !cell.ref) continue;
    if (resolveCellKind(cell) === 'solid') {
      solidSet.add(keyOf(Math.floor(cell.col), Math.floor(cell.row)));
    }
  }
  if (solidSet.has(keyOf(c, r))) return false;

  // Must sit within/near the active route column corridor and near reachable platforms
  const nearRouteCorridor =
    c >= Math.max(0, report.routeMinCol - 1) && c <= Math.min(cols - 1, report.routeMaxCol + 1);
  if (!nearRouteCorridor) return false;

  const maxVerticalDelta = Math.max(3, Math.ceil(report.jumpHeightTiles + 1));
  for (const rc of report.reachableCells) {
    if (Math.abs(rc.col - c) <= 4 && Math.abs(rc.row - r) <= maxVerticalDelta) {
      return true;
    }
  }
  return false;
}
