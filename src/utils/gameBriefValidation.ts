import type { GameBrief, HeroAppearanceConfig, Project } from '../types/project';
import { resolveHeroAppearance } from './heroPromptBuilder';

export interface ValidationResult {
  isValid: boolean;
  missingItems: string[];
}

export interface FullGameBriefValidationResult {
  isValid: boolean;
  tab1: ValidationResult;
  tab2: ValidationResult;
  tab3: ValidationResult;
  missingItems: string[];
}

function dedupe(items: string[]): string[] {
  return Array.from(new Set(items.filter((x) => x.trim().length > 0)));
}

/**
 * Tab 1: Стиль, формат и атмосфера.
 * Жанр (2D-раннер) фиксирован студией — не требуется выбирать.
 */
export function validateBriefTab1(brief: GameBrief): ValidationResult {
  const missing: string[] = [];
  const style = (brief.visualStyle || '').trim();
  const mood = (brief.moodPalette || '').trim();

  if (brief.isCustomStyle) {
    if (style.length < 2 || style === 'Свой вариант') {
      missing.push('Визуальный стиль (напиши свой вариант)');
    }
  } else if (style.length < 2 || style === 'Свой вариант') {
    missing.push('Визуальный стиль игры');
  }

  if (brief.isCustomMood) {
    if (mood.length < 2 || mood === 'Свой вариант') {
      missing.push('Атмосфера приключения (напиши свой вариант)');
    }
  } else if (mood.length < 2 || mood === 'Свой вариант') {
    missing.push('Атмосфера приключения');
  }

  return {
    isValid: missing.length === 0,
    missingItems: missing,
  };
}

/**
 * HeroAppearanceEditor Часть 1: Кто это и роль.
 * Возраст и пол не обязательны.
 */
export function validateHeroPart1(app: HeroAppearanceConfig): ValidationResult {
  const missing: string[] = [];
  const creature = (app.creatureType || '').trim();
  const customCreature = (app.customCreatureType || '').trim();
  const role = (app.roleTrait || '').trim();
  const customRole = (app.customRole || '').trim();

  if (!creature) {
    missing.push('Тип существа героя');
  } else if (creature === 'Свой вариант' && customCreature.length < 2) {
    missing.push('Тип существа (напиши свой вариант)');
  }

  if (!role) {
    missing.push('Роль или характер героя');
  } else if (role === 'Свой вариант' && customRole.length < 2) {
    missing.push('Роль или характер героя (напиши свой вариант)');
  }

  return {
    isValid: missing.length === 0,
    missingItems: missing,
  };
}

/**
 * HeroAppearanceEditor Часть 2: Лицо, причёска и одежда.
 * Аксессуары необязательны.
 */
export function validateHeroPart2(app: HeroAppearanceConfig): ValidationResult {
  const missing: string[] = [];
  const hasFaceFeature =
    (app.faceFeatures?.length ?? 0) >= 1 ||
    (app.customFaceFeature || '').trim().length >= 2;
  const hairOrHead = (app.hairOrHead || '').trim();
  const customHairOrHead = (app.customHairOrHead || '').trim();
  const clothing = (app.clothing || '').trim();
  const customClothing = (app.customClothing || '').trim();

  if (!hasFaceFeature) {
    missing.push('Черты лица или глаза (выбери хотя бы 1 вариант или опиши свой)');
  }

  if (!hairOrHead) {
    missing.push('Причёска, голова или ушки');
  } else if (hairOrHead === 'Свой вариант' && customHairOrHead.length < 2) {
    missing.push('Причёска, голова или ушки (напиши свой вариант)');
  }

  if (!clothing) {
    missing.push('Одежда или корпус героя');
  } else if (clothing === 'Свой вариант' && customClothing.length < 2) {
    missing.push('Одежда или корпус героя (напиши свой вариант)');
  }

  return {
    isValid: missing.length === 0,
    missingItems: missing,
  };
}

/**
 * HeroAppearanceEditor Часть 3: Цвета и характер.
 * Особые заметки и необязательные характеристики не блокируют.
 * Если выбран «Свой вариант» для детали силуэта, текстовое поле обязательно.
 */
export function validateHeroPart3(app: HeroAppearanceConfig): ValidationResult {
  const missing: string[] = [];
  const hasPalette = Boolean(
    (app.palette || '').trim() ||
      ((app.primaryColor || '').trim() && (app.secondaryColor || '').trim()),
  );
  const moodExpression = (app.moodExpression || '').trim();
  const standoutDetail = (app.standoutDetail || '').trim();
  const customStandoutDetail = (app.customStandoutDetail || '').trim();

  if (!hasPalette) {
    missing.push('Цвета / палитра героя');
  }

  if (standoutDetail === 'Свой вариант' && customStandoutDetail.length < 2) {
    missing.push('Заметная деталь силуэта (напиши свой вариант)');
  }

  if (!moodExpression) {
    missing.push('Настроение и мимика героя');
  }

  return {
    isValid: missing.length === 0,
    missingItems: missing,
  };
}

/**
 * Tab 2: Внешность героя и мир.
 */
export function validateBriefTab2(project: Project): ValidationResult {
  const brief = project.gameBrief;
  const app = resolveHeroAppearance(brief, project.startScreenPipeline?.heroDesign);
  const missing: string[] = [];

  if ((brief.hero || '').trim().length < 2) {
    missing.push('Описание главного героя');
  }

  missing.push(...validateHeroPart1(app).missingItems);
  missing.push(...validateHeroPart2(app).missingItems);
  missing.push(...validateHeroPart3(app).missingItems);

  const world = (brief.world || '').trim();
  if (world.length < 2) {
    missing.push(brief.isCustomWorld ? 'Игровой мир (опиши свой вариант)' : 'Игровой мир');
  }

  const deduped = dedupe(missing);
  return {
    isValid: deduped.length === 0,
    missingItems: deduped,
  };
}

/**
 * Tab 3: Цель, предметы и название.
 * Бонусные цели и необязательные поля не требуются.
 */
export function validateBriefTab3(project: Project): ValidationResult {
  const brief = project.gameBrief;
  const missing: string[] = [];

  const goal = (brief.goal || '').trim();
  if (goal.length < 2) {
    missing.push(
      brief.goalTemplateId === 'custom'
        ? 'Основная цель игры (напиши свой вариант)'
        : 'Основная цель игры',
    );
  }

  if ((brief.title || '').trim().length < 2) {
    missing.push('Название игры');
  }

  if ((brief.item || '').trim().length < 2) {
    missing.push('Собираемый предмет (хотя бы 1)');
  }

  if ((brief.obstacle || '').trim().length < 2) {
    missing.push('Опасность или препятствие (хотя бы 1)');
  }

  if ((brief.finale || '').trim().length < 2) {
    missing.push('Финал игры');
  }

  return {
    isValid: missing.length === 0,
    missingItems: missing,
  };
}

export function validateFullGameBrief(project: Project): FullGameBriefValidationResult {
  const tab1 = validateBriefTab1(project.gameBrief);
  const tab2 = validateBriefTab2(project);
  const tab3 = validateBriefTab3(project);
  const missingItems = dedupe([...tab1.missingItems, ...tab2.missingItems, ...tab3.missingItems]);

  return {
    isValid: tab1.isValid && tab2.isValid && tab3.isValid,
    tab1,
    tab2,
    tab3,
    missingItems,
  };
}
