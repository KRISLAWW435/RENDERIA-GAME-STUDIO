export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  spriteKey?: string;
  accentColor: string;
  iconKind:
    | 'badge'
    | 'bulb'
    | 'hero'
    | 'layout'
    | 'run'
    | 'jump'
    | 'coin'
    | 'layers'
    | 'test'
    | 'trophy';
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'new-employee',
    title: 'Новый сотрудник',
    description: 'Регистрация в студии и получение именного бейджа.',
    spriteKey: 'medal-star',
    accentColor: '#F3C54A',
    iconKind: 'badge',
  },
  {
    id: 'idea-ready',
    title: 'Идея готова',
    description: 'Выбрана визуальная тема и оформлен паспорт игры.',
    spriteKey: 'medal-palette',
    accentColor: '#9679DD',
    iconKind: 'bulb',
  },
  {
    id: 'my-hero',
    title: 'Мой герой',
    description: 'Выбран или загружен главный персонаж игры.',
    accentColor: '#20B5A7',
    iconKind: 'hero',
  },
  {
    id: 'first-design',
    title: 'Первый дизайн',
    description: 'Собран стартовый экран игры и принят Урок 1.',
    spriteKey: 'medal-star',
    accentColor: '#F28C69',
    iconKind: 'layout',
  },
  {
    id: 'hero-alive',
    title: 'Герой ожил',
    description: 'Подключены позы бега, прыжка и падения персонажа.',
    accentColor: '#20B5A7',
    iconKind: 'run',
  },
  {
    id: 'first-jump',
    title: 'Первый прыжок',
    description: 'Запущен первый играбельный уровень в Play Preview.',
    accentColor: '#F3C54A',
    iconKind: 'jump',
  },
  {
    id: 'collector',
    title: 'Сборщик',
    description: 'Добавлены собираемые предметы и настроены очки.',
    accentColor: '#9679DD',
    iconKind: 'coin',
  },
  {
    id: 'level-master',
    title: 'Мастер уровней',
    description: 'Собраны 3 уровня игры и принят Урок 3.',
    spriteKey: 'medal-palette',
    accentColor: '#20B5A7',
    iconKind: 'layers',
  },
  {
    id: 'tester',
    title: 'Тестировщик',
    description: 'Проведено тестирование игры и записан отзыв.',
    accentColor: '#F28C69',
    iconKind: 'test',
  },
  {
    id: 'release',
    title: 'Релиз',
    description: 'Создана афиша, экспортирован автономный HTML и принят финал.',
    spriteKey: 'medal-star',
    accentColor: '#F3C54A',
    iconKind: 'trophy',
  },
];
