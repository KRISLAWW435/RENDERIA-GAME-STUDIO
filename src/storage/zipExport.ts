import JSZip from 'jszip';
import type { Project } from '../types/project';
import { getAllProjectBlobs } from './indexeddb';

export interface ZipManifestFileEntry {
  path: string;
  size: number;
  sha256: string;
}

export interface ZipManifest {
  format: 'renderia-game-studio-portable-project';
  schemaVersion: number;
  projectId: string;
  exportedAt: string;
  checkpointId: string;
  files: ZipManifestFileEntry[];
}

async function computeSha256(data: ArrayBuffer | Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buffer =
      data instanceof Uint8Array
        ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
        : data;
    const digest = await crypto.subtle.digest('SHA-256', buffer as ArrayBuffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `len-${data.byteLength}`;
}

function getAssetFolder(purpose: string): string {
  switch (purpose) {
    case 'character':
      return 'character';
    case 'background':
      return 'backgrounds';
    case 'obstacle':
    case 'hazard':
      return 'obstacles';
    case 'enemy':
      return 'enemies';
    case 'collectible':
      return 'collectibles';
    case 'audio':
      return 'audio';
    case 'poster':
      return 'posters';
    case 'video':
      return 'video';
    case 'preview':
    case 'artwork':
      return 'ui';
    default:
      return 'ui';
  }
}

function sanitizeFileSegment(name: string): string {
  return name
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 48);
}

export async function buildProjectZipBlob(
  project: Project,
  optionalStandaloneHtml?: string,
): Promise<{ blob: Blob; fileName: string; exportedAt: string; checkpointId: string }> {
  const zip = new JSZip();
  const exportedAt = new Date().toISOString();
  const latestCheckpoint =
    project.checkpoints[project.checkpoints.length - 1]?.checkpointId ?? 'CP01';

  const blobs = await getAllProjectBlobs(project.projectId);
  const blobMap = new Map(blobs.map((b) => [b.assetId, b]));

  const manifestFiles: ZipManifestFileEntry[] = [];
  const assetRelativePaths: Record<string, string> = {};

  for (const asset of project.assets) {
    const folder = getAssetFolder(asset.purpose);
    const safeName = sanitizeFileSegment(`${asset.assetId}_${asset.fileName}`) || asset.assetId;
    const relPath = `assets/${folder}/${safeName}`;
    assetRelativePaths[asset.assetId] = relPath;

    const stored = blobMap.get(asset.assetId);
    if (stored) {
      const arrayBuf = await stored.blob.arrayBuffer();
      zip.file(relPath, arrayBuf);
      manifestFiles.push({
        path: relPath,
        size: arrayBuf.byteLength,
        sha256: await computeSha256(arrayBuf),
      });
    }
  }

  const addJsonFile = async (relPath: string, payload: unknown) => {
    const bytes = new TextEncoder().encode(JSON.stringify(payload, null, 2));
    zip.file(relPath, bytes);
    manifestFiles.push({
      path: relPath,
      size: bytes.byteLength,
      sha256: await computeSha256(bytes),
    });
  };

  const portableProjectPayload = {
    ...project,
    lastZipExportAt: exportedAt,
    assetRelativePaths,
  };

  await addJsonFile('project.json', portableProjectPayload);
  await addJsonFile('game/levels.json', project.runnerGame.levels);
  await addJsonFile('game/runtime-config.json', {
    themeId: project.runnerGame.themeId,
    lives: project.runnerGame.lives,
    startScreen: project.runnerGame.startScreen,
    startScreenPipeline: project.startScreenPipeline,
    character: project.runnerGame.character,
    audio: project.runnerGame.audio,
    gameRules: project.runnerGame.gameRules,
    objectSettings: project.runnerGame.objectSettings,
  });
  await addJsonFile('learning/missions.json', project.missions);
  await addJsonFile('learning/achievements.json', project.achievements);
  await addJsonFile('learning/reflections.json', project.reflections);
  await addJsonFile('mentor/approvals.json', project.mentorApprovals);
  await addJsonFile('mentor/feedback.json', project.mentorFeedback);

  if (optionalStandaloneHtml) {
    const htmlBytes = new TextEncoder().encode(optionalStandaloneHtml);
    zip.file('exports/game.html', htmlBytes);
    manifestFiles.push({
      path: 'exports/game.html',
      size: htmlBytes.byteLength,
      sha256: await computeSha256(htmlBytes),
    });
  }

  const readmeText = [
    'RENDERIA GAME STUDIO v3.0 — Переносимая копия проекта',
    '=====================================================',
    `Сотрудник: ${project.studentLastName} ${project.studentFirstName} (${project.badgeId})`,
    `Название игры: ${project.runnerGame.startScreen.title || 'Без названия'}`,
    `Уровней: ${project.runnerGame.levels.length}`,
    `Контрольная точка: ${latestCheckpoint}`,
    `Дата экспорта: ${new Date(exportedAt).toLocaleString('ru-RU')}`,
    '',
    'Как продолжить работу на другом компьютере или в другом браузере:',
    '1. Открой RENDERIA GAME STUDIO.',
    '2. Нажми «Продолжить из файла» и выбери этот ZIP.',
    '3. Подтверди восстановление — откроются все уровни, позы, звуки и награды.',
    '',
  ].join('\n');
  const readmeBytes = new TextEncoder().encode(readmeText);
  zip.file('README.txt', readmeBytes);
  manifestFiles.push({
    path: 'README.txt',
    size: readmeBytes.byteLength,
    sha256: await computeSha256(readmeBytes),
  });

  const manifest: ZipManifest = {
    format: 'renderia-game-studio-portable-project',
    schemaVersion: project.schemaVersion,
    projectId: project.projectId,
    exportedAt,
    checkpointId: latestCheckpoint,
    files: manifestFiles,
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const safeLast = sanitizeFileSegment(project.studentLastName) || 'Designer';
  const safeFirst = sanitizeFileSegment(project.studentFirstName) || 'Studio';
  const datePart = exportedAt.slice(0, 10);
  const safeCp = sanitizeFileSegment(latestCheckpoint) || 'CP01';
  const fileName = `${safeLast}_${safeFirst}_RenderiaGame_${safeCp}_${datePart}.zip`;

  return { blob, fileName, exportedAt, checkpointId: latestCheckpoint };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
