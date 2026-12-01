import JSZip from 'jszip';
import type { Project } from '../types/project';
import { getProjectRecord, saveAssetBlob, saveProjectRecord } from './indexeddb';
import {
  CURRENT_SCHEMA_VERSION,
  generateProjectId,
  migrateProjectV2ToV3,
  normalizeLoadedProject,
} from './projectFactory';
import type { ZipManifest } from './zipExport';

export interface ParsedZipPreview {
  manifest: ZipManifest;
  project: Project;
  assetRelativePaths: Record<string, string>;
  assetBlobs: Array<{ assetId: string; fileName: string; mimeType: string; blob: Blob }>;
  missingAssets: string[];
  checksumWarnings: string[];
  alreadyExistsLocally: boolean;
  migratedFromV2: boolean;
}

function isUnsafeZipPath(entryPath: string): boolean {
  if (!entryPath) return true;
  if (entryPath.startsWith('/') || entryPath.startsWith('\\')) return true;
  if (/^[a-zA-Z]:/.test(entryPath)) return true;
  const parts = entryPath.split(/[\\/]/);
  return parts.some((p) => p === '..');
}

async function verifySha256(data: ArrayBuffer, expected: string): Promise<boolean> {
  if (!expected || expected.startsWith('len-')) return true;
  if (typeof crypto === 'undefined' || !crypto.subtle) return true;
  const digest = await crypto.subtle.digest('SHA-256', data);
  const actual = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return actual === expected;
}

export async function inspectProjectZip(file: File): Promise<ParsedZipPreview> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error('Файл не является корректным ZIP-архивом.');
  }

  for (const name of Object.keys(zip.files)) {
    if (isUnsafeZipPath(name)) {
      throw new Error(`Обнаружен недопустимый путь в архиве: ${name}`);
    }
  }

  const manifestEntry = zip.file('manifest.json');
  const projectEntry = zip.file('project.json');
  if (!manifestEntry || !projectEntry) {
    throw new Error('В архиве отсутствуют обязательные файлы manifest.json или project.json.');
  }

  let manifest: ZipManifest;
  try {
    manifest = JSON.parse(await manifestEntry.async('string')) as ZipManifest;
  } catch {
    throw new Error('Файл manifest.json повреждён.');
  }

  if (manifest.format !== 'renderia-game-studio-portable-project') {
    throw new Error('Этот ZIP-архив не является проектом RENDERIA GAME STUDIO.');
  }

  if (
    typeof manifest.schemaVersion !== 'number' ||
    manifest.schemaVersion > CURRENT_SCHEMA_VERSION
  ) {
    throw new Error(
      `Неподдерживаемая версия формата проекта (${manifest.schemaVersion}). Обновите приложение.`,
    );
  }

  let rawProject: Record<string, unknown> & { assetRelativePaths?: Record<string, string> };
  try {
    rawProject = JSON.parse(await projectEntry.async('string')) as Record<string, unknown> & {
      assetRelativePaths?: Record<string, string>;
    };
  } catch {
    throw new Error('Файл project.json повреждён.');
  }

  if (!rawProject.projectId || !rawProject.studentDisplayName) {
    throw new Error('В project.json отсутствуют ключевые поля проекта.');
  }

  const checksumWarnings: string[] = [];
  for (const item of manifest.files ?? []) {
    if (isUnsafeZipPath(item.path)) {
      throw new Error(`Недопустимый путь в manifest.json: ${item.path}`);
    }
    const zipFile = zip.file(item.path);
    if (zipFile) {
      const buf = await zipFile.async('arraybuffer');
      const ok = await verifySha256(buf, item.sha256);
      if (!ok) {
        checksumWarnings.push(item.path);
      }
    }
  }

  const assetRelativePaths = rawProject.assetRelativePaths ?? {};
  const assetList = Array.isArray(rawProject.assets)
    ? (rawProject.assets as Project['assets'])
    : [];
  const assetBlobs: Array<{
    assetId: string;
    fileName: string;
    mimeType: string;
    blob: Blob;
  }> = [];
  const missingAssets: string[] = [];

  for (const asset of assetList) {
    const relPath = assetRelativePaths[asset.assetId];
    const fileInZip = relPath ? zip.file(relPath) : null;
    if (!fileInZip) {
      missingAssets.push(asset.fileName);
      continue;
    }
    const buf = await fileInZip.async('arraybuffer');
    const blob = new Blob([buf], { type: asset.mimeType || 'image/png' });
    assetBlobs.push({
      assetId: asset.assetId,
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      blob,
    });
  }

  const isLegacyV2 = manifest.schemaVersion < 2 || !rawProject.runnerGame;
  let cleanProject: Project;
  if (isLegacyV2) {
    cleanProject = normalizeLoadedProject(migrateProjectV2ToV3(rawProject));
  } else {
    const draftProject = { ...(rawProject as unknown as Project) };
    delete (draftProject as { assetRelativePaths?: unknown }).assetRelativePaths;
    cleanProject = normalizeLoadedProject(draftProject);
  }

  const existing = await getProjectRecord(cleanProject.projectId);

  return {
    manifest,
    project: cleanProject,
    assetRelativePaths,
    assetBlobs,
    missingAssets,
    checksumWarnings,
    alreadyExistsLocally: Boolean(existing),
    migratedFromV2: isLegacyV2,
  };
}

export async function commitImportedProject(
  parsed: ParsedZipPreview,
  mode: 'replace' | 'copy',
): Promise<Project> {
  const now = new Date().toISOString();
  const targetProject: Project =
    mode === 'copy'
      ? {
          ...parsed.project,
          projectId: generateProjectId(),
          updatedAt: now,
        }
      : {
          ...parsed.project,
          updatedAt: now,
        };

  for (const item of parsed.assetBlobs) {
    await saveAssetBlob(targetProject.projectId, item.assetId, item.blob, item.fileName);
  }

  await saveProjectRecord(targetProject);
  return targetProject;
}
