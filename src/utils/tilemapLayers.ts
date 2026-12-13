import type { DecorPlacementMode, TilemapCell, TilemapLevelData } from '../types/project';

export type DecorSupportMode = 'ground' | 'air';

export function resolveCellLayerKind(
  cell: Pick<TilemapCell, 'ref' | 'category' | 'kind'>,
): NonNullable<TilemapCell['kind']> {
  if (cell.kind) return cell.kind;
  if (cell.category === 'surface' || cell.category === 'platform') return 'solid';
  if (cell.category === 'decor') return 'decor';
  if (cell.ref.includes('spring')) return 'spring';
  if (cell.ref.includes('checkpoint')) return 'checkpoint';
  if (cell.ref.includes(':col:')) return 'collectible';
  if (cell.ref.includes(':enm:') || cell.ref.includes(':enemy:')) return 'enemy';
  if (
    cell.ref.includes(':obs:') ||
    cell.ref.includes('thorns') ||
    cell.ref.includes('bomb') ||
    cell.ref.includes('meteor')
  ) {
    return 'hazard';
  }
  return 'decor';
}

/**
 * Combines dedicated `tilemap.decorCells` with any legacy decor stored inside `tilemap.cells`
 * so old saves keep working while new decor lives on an independent visual background layer.
 */
export function getTilemapDecorCells(
  tilemap?: Pick<TilemapLevelData, 'cells' | 'decorCells'> | null,
): TilemapCell[] {
  if (!tilemap) return [];
  const byCoord = new Map<string, TilemapCell>();
  for (const c of tilemap.cells || []) {
    if (!c || !c.ref) continue;
    if (resolveCellLayerKind(c) === 'decor') {
      byCoord.set(`${c.col},${c.row}`, c);
    }
  }
  for (const c of tilemap.decorCells || []) {
    if (!c || !c.ref) continue;
    byCoord.set(`${c.col},${c.row}`, {
      ...c,
      category: 'decor',
      kind: 'decor',
    });
  }
  return Array.from(byCoord.values());
}

/**
 * Returns only non-decor gameplay cells (solid blocks, hazards, collectibles, enemies, springs, checkpoints).
 */
export function getTilemapGameplayCells(
  tilemap?: Pick<TilemapLevelData, 'cells'> | null,
): TilemapCell[] {
  if (!tilemap?.cells) return [];
  return tilemap.cells.filter((c) => c && resolveCellLayerKind(c) !== 'decor');
}

export function getDecorSupportMode(
  ref: string,
  title?: string,
  decorPlacement?: DecorPlacementMode,
): DecorSupportMode {
  if (decorPlacement === 'floating' || decorPlacement === 'background') {
    return 'air';
  }
  if (decorPlacement === 'ground' || decorPlacement === 'platform') {
    return 'ground';
  }
  const lowerRef = (ref || '').toLowerCase();
  const lowerTitle = (title || '').toLowerCase();
  if (
    lowerRef.includes('decor-crystals') ||
    lowerRef.includes('decor-glow') ||
    lowerRef.includes('decor-lantern') ||
    /кристалл|crystal|glow|sparkle|effect|эффект|свеч|огон|фонар|облак|звезд|маги|aurora|particle|парящ|floating/i.test(
      lowerTitle,
    )
  ) {
    return 'air';
  }
  return 'ground';
}

export function validateDecorPlacement(
  tilemap: TilemapLevelData,
  col: number,
  row: number,
  ref: string,
  title?: string,
  decorPlacement?: DecorPlacementMode,
): { ok: boolean; reason?: string } {
  if (col < 0 || col >= tilemap.cols || row < 0 || row >= tilemap.rows) {
    return { ok: false, reason: 'Координаты выходят за пределы карты.' };
  }
  if (
    (col === tilemap.spawn.col && row === tilemap.spawn.row) ||
    (col === tilemap.portal.col && row === tilemap.portal.row)
  ) {
    return { ok: false, reason: 'Нельзя ставить декор на клетку старта или финиша.' };
  }
  const hasSolidAtTarget = (tilemap.cells || []).some(
    (c) => c.col === col && c.row === row && resolveCellLayerKind(c) === 'solid',
  );
  if (hasSolidAtTarget && decorPlacement !== 'background') {
    return {
      ok: false,
      reason: 'Нельзя поставить декор внутрь твёрдого блока — ставь его на поверхность или рядом с объектами.',
    };
  }
  if (getDecorSupportMode(ref, title, decorPlacement) === 'ground') {
    const hasSupportBelow = (tilemap.cells || []).some(
      (c) => c.col === col && c.row === row + 1 && resolveCellLayerKind(c) === 'solid',
    );
    if (!hasSupportBelow) {
      return {
        ok: false,
        reason: 'Наземный декор (куст, дерево, камень, указатель) ставится только на землю или платформу.',
      };
    }
  }
  return { ok: true };
}

/**
 * Places decor onto the dedicated `decorCells` layer without deleting or overwriting
 * bombs, hazards, collectibles, enemies, checkpoints, or springs at `(col, row)`.
 */
export function placeDecorCellOnTilemap(
  tilemap: TilemapLevelData,
  newCell: TilemapCell,
  title?: string,
): { ok: boolean; tilemap: TilemapLevelData; changed: boolean; reason?: string } {
  const validation = validateDecorPlacement(
    tilemap,
    newCell.col,
    newCell.row,
    newCell.ref,
    title,
    newCell.decorPlacement,
  );
  if (!validation.ok) {
    return { ok: false, tilemap, changed: false, reason: validation.reason };
  }

  const normalizedNew: TilemapCell = {
    ...newCell,
    category: 'decor',
    kind: 'decor',
  };

  const existingDecor = getTilemapDecorCells(tilemap);
  const alreadySame = existingDecor.some(
    (c) =>
      c.col === normalizedNew.col &&
      c.row === normalizedNew.row &&
      c.ref === normalizedNew.ref &&
      c.decorPlacement === normalizedNew.decorPlacement,
  );
  // Migrate any legacy decor out of `cells` while keeping ALL non-decor gameplay cells (bombs, coins, enemies, etc.) untouched
  const nextGameplayCells = getTilemapGameplayCells(tilemap);
  const nextDecorCells = [
    ...existingDecor.filter((c) => !(c.col === normalizedNew.col && c.row === normalizedNew.row)),
    normalizedNew,
  ];

  const hadLegacyDecor = nextGameplayCells.length !== (tilemap.cells || []).length;
  if (alreadySame && !hadLegacyDecor) {
    return { ok: true, tilemap, changed: false };
  }

  return {
    ok: true,
    changed: true,
    tilemap: {
      ...tilemap,
      cells: nextGameplayCells,
      decorCells: nextDecorCells,
    },
  };
}

export function getSpanGroupCells(
  tilemap: Pick<TilemapLevelData, 'cells'>,
  col: number,
  row: number,
): TilemapCell[] {
  const gameplayCells = getTilemapGameplayCells(tilemap);
  const target = gameplayCells.find((c) => c.col === col && c.row === row);
  if (!target) return [];
  const span = Math.max(1, Number(target.spanCols) || 1);
  if (span <= 1 || target.anchorCol === undefined) {
    return [target];
  }
  const anchor = target.anchorCol;
  const members = gameplayCells.filter(
    (c) =>
      c.row === row &&
      (Number(c.spanCols) || 1) > 1 &&
      c.anchorCol === anchor &&
      resolveCellLayerKind(c) === resolveCellLayerKind(target),
  );
  return members.length > 0 ? members.sort((a, b) => a.col - b.col) : [target];
}

export function buildSpanPlatformCells(params: {
  startCol: number;
  row: number;
  spanCols: number;
  template: Omit<TilemapCell, 'col' | 'row' | 'spanCols' | 'anchorCol' | 'isSpanPart'>;
}): TilemapCell[] {
  const span = Math.max(1, Math.min(3, Math.floor(params.spanCols || 1)));
  if (span === 1) {
    return [
      {
        ...params.template,
        col: params.startCol,
        row: params.row,
      },
    ];
  }
  const cells: TilemapCell[] = [];
  for (let i = 0; i < span; i++) {
    cells.push({
      ...params.template,
      col: params.startCol + i,
      row: params.row,
      spanCols: span,
      anchorCol: params.startCol,
      isSpanPart: i > 0,
    });
  }
  return cells;
}

/**
 * Places non-decor gameplay cells (solid blocks or foreground objects) onto `cells`
 * while preserving the separate `decorCells` visual layer for non-solid objects.
 * Background decor survives even when solid blocks are placed over it.
 */
export function placeGameplayCellsOnTilemap(
  tilemap: TilemapLevelData,
  replacements: TilemapCell[],
  targetCols: number[],
  row: number,
): TilemapLevelData {
  const allDecor = getTilemapDecorCells(tilemap);
  const placesSolid = replacements.some((c) => resolveCellLayerKind(c) === 'solid');

  const colsToClear = new Set<number>(targetCols);
  for (const tc of targetCols) {
    const group = getSpanGroupCells(tilemap, tc, row);
    for (const member of group) {
      colsToClear.add(member.col);
    }
  }

  // Preserve non-decor cells outside replaced target coordinates (and overlapping span groups)
  const nextCells = getTilemapGameplayCells(tilemap).filter(
    (c) => !(c.row === row && colsToClear.has(c.col)),
  );

  for (const rep of replacements) {
    nextCells.push(rep);
  }

  const nextDecorCells = placesSolid
    ? allDecor.filter(
        (d) =>
          !(d.row === row && targetCols.includes(d.col) && d.decorPlacement !== 'background'),
      )
    : allDecor;

  return {
    ...tilemap,
    cells: nextCells,
    ...(nextDecorCells.length > 0 || tilemap.decorCells ? { decorCells: nextDecorCells } : {}),
  };
}

/**
 * Erases a single layer at `(col, row)`: foreground gameplay objects first (preserving decor),
 * or decor if no foreground object is present (or if `layer === 'decor'` is explicitly requested).
 */
export function eraseTilemapCellByLayer(
  tilemap: TilemapLevelData,
  col: number,
  row: number,
  layer?: 'foreground' | 'decor',
): { tilemap: TilemapLevelData; erasedLayer: 'foreground' | 'decor' | null } {
  const gameplayCells = getTilemapGameplayCells(tilemap);
  const allDecor = getTilemapDecorCells(tilemap);
  const hasForeground = gameplayCells.some((c) => c.col === col && c.row === row);
  const hasDecor = allDecor.some((c) => c.col === col && c.row === row);

  const targetLayer: 'foreground' | 'decor' | null =
    layer === 'decor'
      ? hasDecor
        ? 'decor'
        : null
      : layer === 'foreground'
        ? hasForeground
          ? 'foreground'
          : null
        : hasForeground
          ? 'foreground'
          : hasDecor
            ? 'decor'
            : null;

  if (!targetLayer) {
    return { tilemap, erasedLayer: null };
  }

  if (targetLayer === 'foreground') {
    const group = getSpanGroupCells({ cells: gameplayCells }, col, row);
    const colsToErase = new Set<number>(
      group.length > 0 ? group.map((g) => g.col) : [col],
    );
    const nextCells = gameplayCells.filter(
      (c) => !(c.row === row && colsToErase.has(c.col)),
    );
    return {
      erasedLayer: 'foreground',
      tilemap: {
        ...tilemap,
        cells: nextCells,
        ...(allDecor.length > 0 || tilemap.decorCells ? { decorCells: allDecor } : {}),
      },
    };
  }

  const nextDecor = allDecor.filter((c) => !(c.col === col && c.row === row));
  return {
    erasedLayer: 'decor',
    tilemap: {
      ...tilemap,
      cells: gameplayCells,
      ...(nextDecor.length > 0 || tilemap.decorCells ? { decorCells: nextDecor } : {}),
    },
  };
}
