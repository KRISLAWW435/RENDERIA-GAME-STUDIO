export type PromptAnatomyRole =
  | 'subject'
  | 'action'
  | 'camera'
  | 'style'
  | 'background'
  | 'guardrails';

export type PromptAnatomyKind =
  | 'attack'
  | 'projectile'
  | 'platform'
  | 'bonus'
  | 'decor'
  | 'panorama'
  | 'music'
  | 'generic';

export interface PromptAnatomySegment {
  id: string;
  role: PromptAnatomyRole;
  roleLabel: string;
  whyText: string;
  text: string;
}

export interface PromptRoleTheme {
  role: PromptAnatomyRole;
  shortLabel: string;
  formulaTitle: string;
  /** Subtle background tint for block mode */
  cardBgClass: string;
  /** Subtle border for block mode */
  cardBorderClass: string;
  /** Active highlight ring when focused from formula bar */
  activeRingClass: string;
  /** High-contrast label color (>= 4.5:1) */
  labelTextClass: string;
  /** Soft inline highlight for continuous text view */
  inlineBgClass: string;
  /** Bottom marker accent for continuous text view */
  inlineUnderlineClass: string;
  /** Segmented formula button active styling */
  formulaActiveClass: string;
  /** Colored marker dot/square inside legend */
  swatchClass: string;
}

export const PROMPT_ROLE_THEMES: Record<PromptAnatomyRole, PromptRoleTheme> = {
  subject: {
    role: 'subject',
    shortLabel: 'Кто / Что создаём',
    formulaTitle: '1. Кто / Что',
    cardBgClass: 'bg-[#F1FBF9]',
    cardBorderClass: 'border-[#BCE7E1]',
    activeRingClass: 'ring-2 ring-[#20B5A7] border-[#20B5A7]',
    labelTextClass: 'text-[#0E6B64]',
    inlineBgClass: 'bg-[#E3F7F4]',
    inlineUnderlineClass: 'decoration-[#20B5A7]',
    formulaActiveClass: 'bg-[#20B5A7] border-[#20B5A7] text-white',
    swatchClass: 'bg-[#20B5A7]',
  },
  action: {
    role: 'action',
    shortLabel: 'Детали, форма и действие',
    formulaTitle: '2. Детали',
    cardBgClass: 'bg-[#F6F3FD]',
    cardBorderClass: 'border-[#D7CCF5]',
    activeRingClass: 'ring-2 ring-[#6E52B8] border-[#6E52B8]',
    labelTextClass: 'text-[#523899]',
    inlineBgClass: 'bg-[#EEE8FC]',
    inlineUnderlineClass: 'decoration-[#6E52B8]',
    formulaActiveClass: 'bg-[#6E52B8] border-[#6E52B8] text-white',
    swatchClass: 'bg-[#6E52B8]',
  },
  camera: {
    role: 'camera',
    shortLabel: 'Формат и ракурс',
    formulaTitle: '3. Формат и вид',
    cardBgClass: 'bg-[#EFF6FF]',
    cardBorderClass: 'border-[#C5DDFC]',
    activeRingClass: 'ring-2 ring-[#2563EB] border-[#2563EB]',
    labelTextClass: 'text-[#1D4ED8]',
    inlineBgClass: 'bg-[#E2EEFE]',
    inlineUnderlineClass: 'decoration-[#2563EB]',
    formulaActiveClass: 'bg-[#2563EB] border-[#2563EB] text-white',
    swatchClass: 'bg-[#2563EB]',
  },
  style: {
    role: 'style',
    shortLabel: 'Стиль и цвета',
    formulaTitle: '4. Стиль и цвета',
    cardBgClass: 'bg-[#FFF9EB]',
    cardBorderClass: 'border-[#F4DCA0]',
    activeRingClass: 'ring-2 ring-[#D97706] border-[#D97706]',
    labelTextClass: 'text-[#8A4F04]',
    inlineBgClass: 'bg-[#FEF2D6]',
    inlineUnderlineClass: 'decoration-[#D97706]',
    formulaActiveClass: 'bg-[#D97706] border-[#D97706] text-white',
    swatchClass: 'bg-[#D97706]',
  },
  background: {
    role: 'background',
    shortLabel: 'Фон и чистота',
    formulaTitle: '5. Фон',
    cardBgClass: 'bg-[#EFFAF3]',
    cardBorderClass: 'border-[#BFE8CD]',
    activeRingClass: 'ring-2 ring-[#16884F] border-[#16884F]',
    labelTextClass: 'text-[#126B3E]',
    inlineBgClass: 'bg-[#E1F6E8]',
    inlineUnderlineClass: 'decoration-[#16884F]',
    formulaActiveClass: 'bg-[#16884F] border-[#16884F] text-white',
    swatchClass: 'bg-[#16884F]',
  },
  guardrails: {
    role: 'guardrails',
    shortLabel: 'Запреты (чего НЕ делать)',
    formulaTitle: '6. Запреты',
    cardBgClass: 'bg-[#FFF3F0]',
    cardBorderClass: 'border-[#F7C7BC]',
    activeRingClass: 'ring-2 ring-[#C8432B] border-[#C8432B]',
    labelTextClass: 'text-[#A6311C]',
    inlineBgClass: 'bg-[#FDE5DF]',
    inlineUnderlineClass: 'decoration-[#C8432B]',
    formulaActiveClass: 'bg-[#C8432B] border-[#C8432B] text-white',
    swatchClass: 'bg-[#C8432B]',
  },
};

function splitIntoSentencesPreservingWords(promptText: string): string[] {
  const trimmed = promptText.trim();
  if (!trimmed) return [];

  const sentences: string[] = [];
  let parenDepth = 0;
  let quoteDepth = 0;
  let start = 0;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '«') quoteDepth += 1;
    else if (ch === '»' && quoteDepth > 0) quoteDepth -= 1;

    if (
      parenDepth === 0 &&
      quoteDepth === 0 &&
      (ch === '.' || ch === '!' || ch === '?')
    ) {
      let j = i + 1;
      while (j < trimmed.length && /\s/.test(trimmed[j])) {
        j += 1;
      }
      if (j > i + 1 && j < trimmed.length && /[А-ЯЁA-Z«"0-9]/.test(trimmed[j])) {
        const chunk = trimmed.slice(start, i + 1).trim();
        if (chunk) sentences.push(chunk);
        start = j;
        i = j - 1;
      }
    }
  }

  const tail = trimmed.slice(start).trim();
  if (tail) sentences.push(tail);
  return sentences;
}

function classifySentence(
  sentence: string,
  kind: PromptAnatomyKind,
  index: number,
): { role: PromptAnatomyRole; roleLabel: string; whyText: string } {
  const lower = sentence.toLowerCase();

  // 1. Guardrails (always check explicit prohibitions first)
  if (
    /^строго запрещено|^запрещено|^без текста и логотипов|без вокала|только инструментальное исполнение|^музыка не должна отвлекать|^сделай композицию подходящей|^мелодия должна звучать органично/.test(
      lower,
    )
  ) {
    if (kind === 'music') {
      return {
        role: 'guardrails',
        roleLabel: 'Без слов и для повтора по кругу',
        whyText:
          'Слова и пение отвлекают от звуков прыжка и атаки, а ровная структура даёт треку повторяться без обрыва.',
      };
    }
    if (kind === 'panorama') {
      return {
        role: 'guardrails',
        roleLabel: 'Чего НЕ рисовать на фоне',
        whyText:
          'На фоне не должно быть героя, врагов и платформ — их ты сам расставишь в редакторе уровня.',
      };
    }
    if (kind === 'attack') {
      return {
        role: 'guardrails',
        roleLabel: 'Запреты (чтобы ИИ не ошибся)',
        whyText:
          'Не даёт нейросети дорисовать лишние руки, превратить животное в человека, добавить взрывы или сетку из нескольких поз.',
      };
    }
    return {
      role: 'guardrails',
      roleLabel: 'Запреты (чего НЕ добавлять)',
      whyText:
        'Убирает куски земли, чужих персонажей, текст и рамки, чтобы предмет получился чистым игровым спрайтом.',
    };
  }

  // 2. Background & transparency rules
  if (
    /^фон:|чистый однотонный|однотонный белый фон|объект полностью помещается.*белом фоне/.test(lower)
  ) {
    return {
      role: 'background',
      roleLabel: 'Чистый фон для вырезания в PNG',
      whyText:
        'Ровный однотонный фон нужен, чтобы в PhotoRoom за один клик убрать всё лишнее и получить прозрачный PNG без белого квадрата.',
    };
  }

  // 3. Style, palette, tempo, instruments
  if (
    /^стиль:|^художественный стиль:|^палитра проекта:|^мир игры:|^настроение:|^используй |темп|особое пожелание:/.test(
      lower,
    )
  ) {
    if (kind === 'music') {
      if (lower.startsWith('настроение:')) {
        return {
          role: 'action',
          roleLabel: 'Настроение мелодии',
          whyText: 'Задаёт эмоцию, которую почувствует игрок во время игры.',
        };
      }
      if (lower.startsWith('используй')) {
        return {
          role: 'style',
          roleLabel: 'Инструменты',
          whyText: 'Подсказывает нейросети, какие живые или электронные звуки должны звучать в треке.',
        };
      }
      if (lower.includes('темп')) {
        return {
          role: 'style',
          roleLabel: 'Скорость и ритм (темп)',
          whyText: 'Для меню подойдёт спокойный темп, а для активного уровня — более бодрый ритм.',
        };
      }
      return {
        role: 'action',
        roleLabel: 'Своя идея для музыки',
        whyText: 'Добавляет твою личную деталь, чтобы трек звучал уникально.',
      };
    }
    if (kind === 'panorama') {
      return {
        role: 'style',
        roleLabel: 'Стиль и спокойная палитра',
        whyText:
          'Подстраивает цвета под твой проект и делает фон спокойнее, чтобы герой и бонусы не потерялись.',
      };
    }
    return {
      role: 'style',
      roleLabel: 'Стиль и цвета твоего мира',
      whyText:
        'Связывает новый предмет с графикой и палитрой твоей игры, чтобы всё выглядело как единый набор.',
    };
  }

  // 4. Camera, aspect ratio, framing, tile edges, music target
  if (
    /^ракурс|^верхняя кромка|^формат|^размер на игровой сетке|^рекомендуемый формат|^требование к заполнению|^композиция:|^сделай бесшовные|^сделай одну цельную|^способ размещения|^не квадратный блок|^не создавать|один крупный компактный|^один компактный объект|^один высокий стройный объект|^один вытянутый по ширине объект/.test(
      lower,
    )
  ) {
    if (lower.includes('бесшовные') || lower.includes('неделимую платформу')) {
      return {
        role: 'camera',
        roleLabel: 'Стыковка или цельность на сетке',
        whyText:
          'Для блоков 1×1 края должны ровно стыковаться в дорожку, а широкая платформа 2×1/3×1 должна быть единым мостом.',
      };
    }
    if (lower.startsWith('способ размещения')) {
      return {
        role: 'camera',
        roleLabel: 'Как предмет ставится на уровне',
        whyText:
          'Подсказывает, нужно ли предмету ровное основание снизу (для земли) или он должен свободно парить в воздухе.',
      };
    }
    if (lower.startsWith('композиция:') || lower.startsWith('один крупный компактный')) {
      return {
        role: 'camera',
        roleLabel: 'Размер в кадре и отступы',
        whyText:
          'Предмет занимает центр кадра с отступом 10–12% от краёв, поэтому ничего не обрежется, а фон белый легко удалится.',
      };
    }
    if (kind === 'panorama') {
      return {
        role: 'camera',
        roleLabel: 'Широкий формат и вид сбоку',
        whyText:
          'Выбирает широкое полотно (21:9, 4:1 или 8:1) и правильный 2D вид сбоку без перспективы «сверху».',
      };
    }
    return {
      role: 'camera',
      roleLabel: 'Формат и вид сбоку (2D)',
      whyText:
        'Нужные пропорции и строгий вид сбоку не дают нейросети перевернуть картинку в 3D или вид сверху.',
    };
  }

  if (
    kind === 'music' &&
    /^музыка предназначена|^универсальная игровая тема/.test(lower)
  ) {
    return {
      role: 'camera',
      roleLabel: 'Где в игре звучит этот трек',
      whyText:
        'Объясняет ИИ назначение музыки: спокойное знакомство в меню или постоянный фон для прохождения уровня.',
    };
  }

  // 5. Details, anatomy, action, material, decor purpose, panorama story
  if (
    /^внешность сохраняется|^способ передвижения|^движение на картинке:|^силуэт:|^материал|^особенная деталь|^особая деталь|^особая идея|^настроение и эффект|^поддержи атмосферу|^сделай деталь|^назначение объекта:|^сюжет пейзажа/.test(
      lower,
    )
  ) {
    if (lower.startsWith('внешность сохраняется')) {
      return {
        role: 'subject',
        roleLabel: 'Точная внешность твоего героя',
        whyText:
          'Перечисляет черты, одежду и цвета твоего персонажа, чтобы в атаке он остался узнаваемым.',
      };
    }
    if (lower.startsWith('назначение объекта:')) {
      return {
        role: 'guardrails',
        roleLabel: 'Правило слоя декора',
        whyText:
          'Предупреждает ИИ, что украшение не должно быть похоже на твёрдую стену или опасный шип.',
      };
    }
    if (lower.startsWith('сюжет пейзажа')) {
      return {
        role: 'action',
        roleLabel: 'Что нарисовано на пейзаже',
        whyText: 'Описывает главную тему и детали твоего мира, которые увидит игрок вдалеке.',
      };
    }
    return {
      role: 'action',
      roleLabel:
        kind === 'attack'
          ? 'Движение атаки и строение тела'
          : kind === 'platform'
            ? 'Силуэт и материал платформы'
            : 'Детали и характер предмета',
      whyText:
        kind === 'attack'
          ? 'Уточняет, как двигается герой и чем именно атакует, сохраняя его лапы, крылья или колёса.'
          : kind === 'platform'
            ? 'Задаёт форму и текстуру опоры с ровным верхним краем, по которому побежит герой.'
            : 'Добавляет яркие отличительные детали, чтобы объект сразу узнавался в игре.',
    };
  }

  // 6. Opening task / Subject (usually index 0 or "Что изображено" / "Тип игрового бонуса" / "Категория декора")
  if (
    index === 0 ||
    /^создай |^маленький 2d-снаряд|^тип игрового бонуса:|^что изображено:|^категория декора:|^одна цельная непрерывная панорама|^изображение должно показывать|^сочини |^сгенерируй /.test(
      lower,
    )
  ) {
    if (kind === 'panorama') {
      return {
        role: 'subject',
        roleLabel: 'Главная задача: цельная панорама',
        whyText:
          'Просит сплошной длинный пейзаж слева направо без разрезов, чтобы фон плавно ехал за камерой.',
      };
    }
    if (kind === 'music') {
      return {
        role: 'subject',
        roleLabel: 'Главная задача и стиль музыки',
        whyText:
          'Задаёт ИИ формат инструментального саундтрека именно для 2D-игры и твоего мира.',
      };
    }
    if (kind === 'projectile') {
      return {
        role: 'subject',
        roleLabel: 'Снаряд, направление и формат',
        whyText:
          'Указывает, чем стреляет герой, куда летит снаряд (слева направо) и квадратный кадр 1:1.',
      };
    }
    return {
      role: 'subject',
      roleLabel: 'Главная задача: кого или что рисуем',
      whyText:
        'Сразу задаёт нейросети тип игрового объекта, чтобы она не рисовала лишнюю сцену вокруг.',
    };
  }

  return {
    role: 'action',
    roleLabel: 'Уточнение для нейросети',
    whyText: 'Помогает нейросети точнее понять задумку для твоей игры.',
  };
}

/**
 * Splits a prompt string into annotated semantic segments without altering a single character
 * of the underlying prompt text (joining segments with ' ' reproduces the exact trimmed prompt).
 */
export function analyzeLesson3PromptAnatomy(
  promptText: string,
  kind: PromptAnatomyKind = 'generic',
): PromptAnatomySegment[] {
  const sentences = splitIntoSentencesPreservingWords(promptText);
  if (sentences.length === 0) return [];

  const rawClassified = sentences.map((sentence, idx) => ({
    sentence,
    ...classifySentence(sentence, kind, idx),
  }));

  // Group immediately adjacent sentences that share the exact same role so blocks feel airy & natural,
  // while keeping segment concatenation 100% identical to the original text.
  const grouped: PromptAnatomySegment[] = [];
  for (const item of rawClassified) {
    const prev = grouped[grouped.length - 1];
    if (prev && prev.role === item.role && prev.roleLabel === item.roleLabel) {
      prev.text = `${prev.text} ${item.sentence}`;
    } else {
      grouped.push({
        id: `${kind}-seg-${grouped.length}`,
        role: item.role,
        roleLabel: item.roleLabel,
        whyText: item.whyText,
        text: item.sentence,
      });
    }
  }
  return grouped;
}

export interface PromptKeywordToken {
  text: string;
  highlighted: boolean;
}

const KEYWORD_HIGHLIGHT_PATTERN =
  /(#[0-9A-Fa-f]{6}\b|\b\d+(?:[.,]\d+)?\s*%|\b\d+(?:[.,]\d+)?\s*(?:px|сек|с)\b|\b(?:1:1|16:9|3:4|4:1|8:1|21:9|2:1|3:1|1×1|2×1|3×1|2D|PNG)\b|«[^»]{2,42}»|строго вид сбоку|прямой 2D вид сбоку|вид сбоку|слева направо|вправо|по центру кадра|однотонн\w*\s+бел\w*\s+фон\w*|бел\w*\s+фон\w*|СТРОГО ЗАПРЕЩЕНО|Запрещено|Без вокала)/gi;

/**
 * Splits a segment text into plain and highlighted inline keyword spans without mutating characters.
 */
export function splitPromptKeywords(segmentText: string): PromptKeywordToken[] {
  if (!segmentText) return [];
  const tokens: PromptKeywordToken[] = [];
  let lastIndex = 0;

  for (const match of segmentText.matchAll(KEYWORD_HIGHLIGHT_PATTERN)) {
    const idx = match.index ?? 0;
    const matched = match[0];
    if (idx > lastIndex) {
      tokens.push({ text: segmentText.slice(lastIndex, idx), highlighted: false });
    }
    tokens.push({ text: matched, highlighted: true });
    lastIndex = idx + matched.length;
  }

  if (lastIndex < segmentText.length) {
    tokens.push({ text: segmentText.slice(lastIndex), highlighted: false });
  }

  return tokens.length > 0 ? tokens : [{ text: segmentText, highlighted: false }];
}

export function getPromptFormulaOverview(kind: PromptAnatomyKind): string {
  switch (kind) {
    case 'attack':
      return 'Формула промпта: Кто (твой герой) → Какое движение → Формат и вид сбоку → Стиль → Что запретить → Чистый фон.';
    case 'projectile':
      return 'Формула промпта: Что за снаряд и куда летит → Стиль → Размер в центре и белый фон.';
    case 'platform':
      return 'Формула промпта: Какая платформа и размер → Форма и материал → Цвета мира → Вид сбоку и ровный верх → Белый фон и запреты.';
    case 'bonus':
      return 'Формула промпта: Какой бонус и что даёт → Формат 1:1 в центре → Стиль и цвета → Белый фон → Запреты.';
    case 'decor':
      return 'Формула промпта: Что за украшение → Формат и крепление → Стиль мира → Правило декора и запреты → Белый фон.';
    case 'panorama':
      return 'Формула промпта: Цельный длинный пейзаж → Сюжет мира → Широкий формат и вид сбоку → Спокойные цвета → Что убрать со сцены.';
    case 'music':
      return 'Формула промпта: Стиль трека → Настроение → Инструменты и темп → Где звучит (меню/уровень) → Без вокала и для повтора.';
    default:
      return 'Формула промпта: Кто/Что → Детали → Формат → Стиль → Фон → Запреты.';
  }
}
