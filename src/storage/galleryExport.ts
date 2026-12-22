import JSZip from 'jszip';
import type { Project } from '../types/project';
import { getProjectDisplayTitle } from '../utils/projectStatus';
import { buildStandaloneGameHtml } from './htmlExport';
import { getAssetBlob } from './indexeddb';

export interface GalleryPackageInput {
  firstName: string;
  age: string;
  gameTitle?: string;
  tagline: string;
}

export interface GalleryCardMetadata {
  schemaVersion: 1;
  firstName: string;
  age: string;
  gameTitle: string;
  tagline: string;
  themeId: string;
  levelsCount: number;
  hasBossLevel: boolean;
  gameHtmlFile: 'game.html';
  posterFile: string | null;
  exportedAt: string;
}

/**
 * Strictly builds public gallery card metadata WITHOUT any private student fields:
 * NO last name, NO email, NO badge ID, NO peer-tester names, NO reflection answers.
 */
export function buildGalleryCardMetadata(
  project: Project,
  input: GalleryPackageInput,
  posterFile: string | null = null,
): GalleryCardMetadata {
  const firstNameOnly = (input.firstName || project.studentFirstName || 'Автор')
    .trim()
    .split(/\s+/)[0] || 'Автор';
  const cleanAge = (input.age || '').trim().slice(0, 16);
  const cleanTitle = (input.gameTitle || getProjectDisplayTitle(project) || 'Моя игра').trim();
  const cleanTagline = (input.tagline || project.runnerGame.poster?.slogan || '').trim();
  const levels = project.runnerGame.levels || [];

  return {
    schemaVersion: 1,
    firstName: firstNameOnly,
    age: cleanAge,
    gameTitle: cleanTitle,
    tagline: cleanTagline,
    themeId: project.runnerGame.themeId || 'forest',
    levelsCount: levels.length,
    hasBossLevel: levels.length >= 3,
    gameHtmlFile: 'game.html',
    posterFile,
    exportedAt: new Date().toISOString(),
  };
}

function buildTeacherReadme(meta: GalleryCardMetadata): string {
  return [
    'ПАКЕТ ДЛЯ ГАЛЕРЕИ ИГР ШКОЛЫ (RENDERIA GAME STUDIO)',
    '================================================',
    `Игра: ${meta.gameTitle}`,
    `Автор: ${meta.firstName}${meta.age ? `, ${meta.age}` : ''}`,
    meta.tagline ? `Слоган: ${meta.tagline}` : 'Слоган: —',
    `Уровней: ${meta.levelsCount}${meta.hasBossLevel ? ' (есть уровень с боссом)' : ''}`,
    '',
    'Содержимое архива для цифровой галереи:',
    '- game.html   — готовая автономная игра (герой, уровни, босс, история, музыка, озвучка, UI и настройки адаптации для ПК, планшета и телефона)',
    meta.posterFile
      ? `- ${meta.posterFile} — афиша игры для карточки на сайте`
      : '- (афиша не загружена)',
    '- card.json   — карточка игры (только имя, возраст, название и подпись; без фамилии и личных ответов)',
    '',
    'Как добавить игру на отдельный сайт цифровой галереи:',
    '1. Распакуй этот ZIP в папку с играми в проекте галереи (например, public/games/<slug>/).',
    '2. Подключи game.html, файл афиши (если есть) и данные из card.json на сайте галереи.',
    '3. Сервер не нужен — игра полностью автономна и открывается прямо в браузере на любом устройстве.',
    '',
    'Приватность проверена:',
    'В этом архиве НЕТ фамилии ученика, почты, личных ответов и имён тестировщиков.',
  ].join('\n');
}

function makeSafeSlug(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return cleaned || 'renderia-game';
}

export async function buildSchoolGalleryPackageZip(
  project: Project,
  input: GalleryPackageInput,
): Promise<{
  blob: Blob;
  fileName: string;
  metadata: GalleryCardMetadata;
  hasPoster: boolean;
}> {
  const zip = new JSZip();

  // 1. Standalone HTML game (with full mobile UX: auto-scale, rotate prompt, touch controls, beginner guide, exit fullscreen)
  const htmlResult = await buildStandaloneGameHtml(project);
  zip.file('game.html', htmlResult.html);

  // 2. Poster PNG/image if saved in IndexedDB
  let posterFile: string | null = null;
  const posterAssetId = project.runnerGame.poster?.savedAssetId;
  if (posterAssetId) {
    try {
      const rec = await getAssetBlob(project.projectId, posterAssetId);
      if (rec?.blob) {
        const mime = (rec.mimeType || rec.blob.type || 'image/png').toLowerCase();
        const ext = mime.includes('jpeg') || mime.includes('jpg')
          ? 'jpg'
          : mime.includes('webp')
            ? 'webp'
            : 'png';
        posterFile = `poster.${ext}`;
        zip.file(posterFile, rec.blob);
      }
    } catch {
      posterFile = null;
    }
  }

  // 3. Strictly sanitized public metadata JSON
  const metadata = buildGalleryCardMetadata(project, input, posterFile);
  zip.file('card.json', JSON.stringify(metadata, null, 2));

  // 4. Plain-language teacher instructions
  zip.file('README.txt', buildTeacherReadme(metadata));

  const blob = await zip.generateAsync({ type: 'blob' });
  const fileName = `gallery-pack-${makeSafeSlug(metadata.gameTitle)}.zip`;

  return {
    blob,
    fileName,
    metadata,
    hasPoster: Boolean(posterFile),
  };
}
