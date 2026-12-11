export interface GoogleVidsGuideStep {
  stepNumber: 1 | 2 | 3 | 4 | 5;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  highlightLabel: string;
  imagePath: string;
  imageAlt: string;
  imageCaption: string;
  hasCopyStoryAction?: boolean;
}

export const GOOGLE_VIDS_URL = 'https://vids.google.com/';

/**
 * Declarative 5-step guide definition.
 * To replace any instruction screenshot when Google Vids UI updates,
 * replace the file in /public/assets/guides/google-vids/ or change imagePath below.
 */
export const GOOGLE_VIDS_GUIDE_STEPS: GoogleVidsGuideStep[] = [
  {
    stepNumber: 1,
    title: 'Открой Google Vids',
    paragraphs: [
      'Нажми большую кнопку «Открыть Google Vids».',
      'Откроется сервис, в котором мы создадим голос для твоей игры.',
    ],
    highlightLabel: 'Начало создания пустого видеопроекта',
    imagePath: 'assets/guides/google-vids/step-1.svg',
    imageAlt: 'Главная страница Google Vids с выделенной кнопкой создания пустого видеопроекта',
    imageCaption: 'Выбери пустой видеопроект на стартовом экране Google Vids',
  },
  {
    stepNumber: 2,
    title: 'Найди «Закадровая речь от ИИ»',
    paragraphs: [
      'Открой пустой видеопроект или создай новый. В правой боковой панели найди раздел «Закадровая речь от ИИ».',
      'Выбери одну сцену — достаточно «Сцена 1/1». Делать монтаж и картинки не нужно: Google Vids нужен только для создания голоса.',
    ],
    highlightLabel: 'Правая панель «Закадровая речь от ИИ» и «Сцена 1/1»',
    imagePath: 'assets/guides/google-vids/step-2.svg',
    imageAlt: 'Правая боковая панель Google Vids с выделенным разделом Закадровая речь от ИИ и Сцена 1/1',
    imageCaption: 'Открой «Закадровая речь от ИИ» и оставь только «Сцена 1/1»',
  },
  {
    stepNumber: 3,
    title: 'Вставь свою историю и выбери голос',
    paragraphs: [
      'В поле «Закадровая речь» вставь текст предисловия из RENDERIA — для этого нажми кнопку «Скопировать текст для озвучки» прямо здесь.',
      'Введи символ [ в поле текста, чтобы открыть меню аудиотегов и задать манеру рассказа (загадочно, спокойно или энергично). Затем выбери голос — например, Tova с лёгким и средним тоном — и при желании послушай образец.',
    ],
    highlightLabel: 'Поле «Закадровая речь», теги [ и голос Tova',
    imagePath: 'assets/guides/google-vids/step-3.svg',
    imageAlt: 'Панель Google Vids с полем закадровой речи, меню аудиотегов [ и выбором голоса Tova',
    imageCaption: 'Вставь текст, при желании добавь тег через [ и выбери голос (например, Tova)',
    hasCopyStoryAction: true,
  },
  {
    stepNumber: 4,
    title: 'Создай голос',
    paragraphs: [
      'Когда текст вставлен и голос выбран, нажми «Сгенерировать» и дождись окончания создания озвучки. Послушай, как звучит история.',
    ],
    bullets: [
      'выбери другой голос, если звучание не подошло;',
      'измени аудиотеги через [;',
      'повтори генерацию на той же одной сцене.',
    ],
    highlightLabel: 'Кнопка «Сгенерировать» и готовая аудиодорожка',
    imagePath: 'assets/guides/google-vids/step-4.svg',
    imageAlt: 'Кнопка Сгенерировать и готовая аудиодорожка на сцене 1/1 в Google Vids',
    imageCaption: 'Нажми «Сгенерировать» — аудиодорожка появится на «Сцена 1/1»',
  },
  {
    stepNumber: 5,
    title: 'Скачай видео',
    paragraphs: [
      'В левом верхнем углу Google Vids открой меню: Файл → Скачать как MP4 и дождись загрузки видео на компьютер.',
      'Не переживай: само видео не понадобится — RENDERIA автоматически заберёт из него только голос!',
    ],
    highlightLabel: 'Файл → Скачать как MP4',
    imagePath: 'assets/guides/google-vids/step-5.svg',
    imageAlt: 'Меню Файл в Google Vids с выделенным пунктом Скачать как MP4',
    imageCaption: 'Открой «Файл → Скачать как MP4» и загрузи полученный файл ниже',
  },
];

export function resolveGuideImageUrl(imagePath: string): string {
  const baseUrl =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const cleanRel = imagePath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanRel}`;
}
