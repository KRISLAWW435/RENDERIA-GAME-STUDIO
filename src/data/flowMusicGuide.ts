export interface FlowMusicGuideStep {
  stepNumber: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  description: string;
  highlightLabel: string;
  accentColor: string;
  badgeText: string;
}

export const FLOW_MUSIC_URL = 'https://www.flowmusic.app/';
export const FLOW_MUSIC_MENTOR_SESSION_URL =
  'https://www.flowmusic.app/session/4cbcf4f4-c012-4ebf-b75a-33e164321a3f?t=true';
export const FLOW_MUSIC_SUPPORT_URL = 'https://support.google.com/flow/answer/17084348';
export const FLOW_MUSIC_DOWNLOAD_SCREENSHOT =
  'assets/aistudio/________-20261215-150523_164b7a8e.jpg';

export const FLOW_MUSIC_GUIDE_STEPS: FlowMusicGuideStep[] = [
  {
    stepNumber: 1,
    title: 'Открой Google Flow Music',
    description: 'Нажми кнопку «Открыть Google Flow Music» — сервис откроется в новой вкладке, а все твои настройки в RENDERIA сохранятся.',
    highlightLabel: 'Новая вкладка: flowmusic.app',
    accentColor: '#20B5A7',
    badgeText: 'Открыть сайт',
  },
  {
    stepNumber: 2,
    title: 'Создай новую музыкальную сессию',
    description: 'Выбери New session (или начни новый трек), если такой пункт доступен в твоём интерфейсе. Не переходи в создание плагинов VST/AU и файлов .fmx — нам нужна обычная музыкальная композиция.',
    highlightLabel: 'New session → Музыкальный трек',
    accentColor: '#9679DD',
    badgeText: 'New session',
  },
  {
    stepNumber: 3,
    title: 'Вставь промпт',
    description: 'Вернись в RENDERIA, нажми «Скопировать промпт» и вставь готовое описание музыки в поле ввода в Google Flow Music.',
    highlightLabel: 'Копировать → Вставить описание',
    accentColor: '#38BDF8',
    badgeText: 'Вставить текст',
  },
  {
    stepNumber: 4,
    title: 'Создай композицию',
    description: 'Отправь запрос и дождись готовых музыкальных вариантов. Прослушай результат и выбери трек, который лучше всего подходит к твоему миру.',
    highlightLabel: 'Генерация → Прослушивание',
    accentColor: '#F3C54A',
    badgeText: 'Слушать',
  },
  {
    stepNumber: 5,
    title: 'Скачай MP3 через меню «•••»',
    description: 'Когда трек будет готов, нажми на три точки (•••) рядом с ним, выбери Download и нажми MP3.',
    highlightLabel: 'Три точки (•••) → Download → MP3',
    accentColor: '#F28C69',
    badgeText: '••• → Download → MP3',
  },
  {
    stepNumber: 6,
    title: 'Загрузи трек в RENDERIA',
    description: 'Вернись сюда и загрузи скачанный MP3-файл для меню, для уровня или сразу для всей игры, затем послушай результат внизу!',
    highlightLabel: 'Загрузить MP3 → Проверить → В игру',
    accentColor: '#34A87F',
    badgeText: 'В RENDERIA',
  },
];
