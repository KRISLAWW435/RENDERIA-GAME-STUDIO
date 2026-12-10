import JSZip from 'jszip';
import type { ProfileLibraryAsset, Project, StudentProfile } from '../types/project';
import {
  generateProfileId,
  getProfileRecord,
  getProjectRecord,
  saveAssetBlob,
  saveProfileLibraryAssetRecord,
  saveProfileRecord,
  saveProjectRecord,
} from './indexeddb';
import {
  CURRENT_SCHEMA_VERSION,
  generateProjectId,
  migrateProjectV2ToV3,
  normalizeLoadedProject,
} from './projectFactory';
import type { ProfileBackupZipManifest, ZipManifest } from './zipExport';

export type ProjectZipConflictType = 'none' | 'same-profile' | 'other-profile';

export interface ParsedZipPreview {
  manifest: ZipManifest;
  project: Project;
  assetRelativePaths: Record<string, string>;
  assetBlobs: Array<{ assetId: string; fileName: string; mimeType: string; blob: Blob }>;
  missingAssets: string[];
  checksumWarnings: string[];
  alreadyExistsLocally: boolean;
  conflictType: ProjectZipConflictType;
  existingOwnerName?: string;
  migratedFromV2: boolean;
}

export interface ParsedProfileBackupPreview {
  manifest: ProfileBackupZipManifest;
  profile: StudentProfile;
  projects: Array<{
    project: Project;
    assetBlobs: Array<{ assetId: string; fileName: string; mimeType: string; blob: Blob }>;
    missingAssets: string[];
  }>;
  libraryAssets?: Array<{ asset: ProfileLibraryAsset; blob?: Blob }>;
  checksumWarnings: string[];
  profileAlreadyExistsLocally: boolean;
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

async function allocateUniqueProjectId(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const candidate = generateProjectId();
    const exists = await getProjectRecord(candidate);
    if (!exists) return candidate;
  }
  return `RGS-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export async function inspectProjectZip(
  file: File,
  activeProfileId?: string | null,
): Promise<ParsedZipPreview> {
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
  if (!manifestEntry) {
    throw new Error('В архиве отсутствует обязательный файл manifest.json.');
  }

  let rawManifest: { format?: string; schemaVersion?: number; files?: ZipManifest['files'] };
  try {
    rawManifest = JSON.parse(await manifestEntry.async('string')) as {
      format?: string;
      schemaVersion?: number;
      files?: ZipManifest['files'];
    };
  } catch {
    throw new Error('Файл manifest.json повреждён.');
  }

  if (rawManifest.format === 'renderia-game-studio-profile-backup') {
    throw new Error(
      'Этот архив является полным бэкапом профиля ученика. Восстановите его через экран выбора профилей («Режим наставника» → «Восстановить профиль из ZIP»).',
    );
  }

  if (rawManifest.format !== 'renderia-game-studio-portable-project' || !projectEntry) {
    throw new Error('Этот ZIP-архив не является проектом RENDERIA GAME STUDIO.');
  }

  const manifest = rawManifest as ZipManifest;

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
  let conflictType: ProjectZipConflictType = 'none';
  let existingOwnerName: string | undefined;
  if (existing) {
    if (activeProfileId && existing.ownerProfileId === activeProfileId) {
      conflictType = 'same-profile';
    } else {
      conflictType = 'other-profile';
      existingOwnerName = existing.studentDisplayName;
    }
  }

  return {
    manifest,
    project: cleanProject,
    assetRelativePaths,
    assetBlobs,
    missingAssets,
    checksumWarnings,
    alreadyExistsLocally: Boolean(existing),
    conflictType,
    existingOwnerName,
    migratedFromV2: isLegacyV2,
  };
}

export async function commitImportedProject(
  parsed: ParsedZipPreview,
  mode: 'replace' | 'copy',
  targetProfile?: StudentProfile | null,
): Promise<Project> {
  const now = new Date().toISOString();

  // Never allow importing a project with an ID already owned by ANOTHER profile to overwrite that profile's project.
  const existingRecord = await getProjectRecord(parsed.project.projectId);
  const ownedByOther = Boolean(
    existingRecord &&
      (!targetProfile || existingRecord.ownerProfileId !== targetProfile.profileId),
  );

  const shouldGenerateFreshId = mode === 'copy' || ownedByOther;
  const targetProjectId = shouldGenerateFreshId
    ? await allocateUniqueProjectId()
    : parsed.project.projectId;

  const ownerFields = targetProfile
    ? {
        ownerProfileId: targetProfile.profileId,
        studentFirstName: targetProfile.firstName,
        studentLastName: targetProfile.lastName,
        studentDisplayName: targetProfile.displayName,
        badgeId: targetProfile.badgeId,
      }
    : {};

  const targetProject: Project = {
    ...parsed.project,
    ...ownerFields,
    projectId: targetProjectId,
    updatedAt: now,
  };

  for (const item of parsed.assetBlobs) {
    await saveAssetBlob(targetProject.projectId, item.assetId, item.blob, item.fileName);
  }

  await saveProjectRecord(targetProject, {
    updateActivePointer: Boolean(targetProfile),
  });
  return targetProject;
}

export async function inspectProfileBackupZip(file: File): Promise<ParsedProfileBackupPreview> {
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
  const profileEntry = zip.file('profile.json');
  if (!manifestEntry || !profileEntry) {
    throw new Error('В архиве профиля отсутствуют manifest.json или profile.json.');
  }

  let manifest: ProfileBackupZipManifest;
  try {
    manifest = JSON.parse(await manifestEntry.async('string')) as ProfileBackupZipManifest;
  } catch {
    throw new Error('Файл manifest.json повреждён.');
  }

  if (manifest.format !== 'renderia-game-studio-profile-backup') {
    throw new Error(
      'Этот ZIP-архив не является бэкапом профиля. Для отдельной игры используйте обычный импорт проекта ZIP.',
    );
  }

  let profile: StudentProfile;
  try {
    profile = JSON.parse(await profileEntry.async('string')) as StudentProfile;
  } catch {
    throw new Error('Файл profile.json повреждён.');
  }

  if (!profile.profileId || !profile.displayName) {
    throw new Error('В profile.json отсутствуют ключевые поля профиля.');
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
      if (!ok) checksumWarnings.push(item.path);
    }
  }

  const projects: ParsedProfileBackupPreview['projects'] = [];
  for (const pid of manifest.projectIds ?? []) {
    const pEntry = zip.file(`projects/${pid}/project.json`);
    if (!pEntry) continue;
    let rawProject: Record<string, unknown> & { assetRelativePaths?: Record<string, string> };
    try {
      rawProject = JSON.parse(await pEntry.async('string')) as Record<string, unknown> & {
        assetRelativePaths?: Record<string, string>;
      };
    } catch {
      continue;
    }

    const assetRelativePaths = rawProject.assetRelativePaths ?? {};
    const assetList = Array.isArray(rawProject.assets)
      ? (rawProject.assets as Project['assets'])
      : [];
    const assetBlobs: Array<{ assetId: string; fileName: string; mimeType: string; blob: Blob }> =
      [];
    const missingAssets: string[] = [];

    for (const asset of assetList) {
      const relPath = assetRelativePaths[asset.assetId];
      const fileInZip = relPath ? zip.file(relPath) : null;
      if (!fileInZip) {
        missingAssets.push(asset.fileName);
        continue;
      }
      const buf = await fileInZip.async('arraybuffer');
      assetBlobs.push({
        assetId: asset.assetId,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        blob: new Blob([buf], { type: asset.mimeType || 'image/png' }),
      });
    }

    const draft = { ...(rawProject as unknown as Project) };
    delete (draft as { assetRelativePaths?: unknown }).assetRelativePaths;
    projects.push({
      project: normalizeLoadedProject(draft),
      assetBlobs,
      missingAssets,
    });
  }

  const libraryAssets: Array<{ asset: ProfileLibraryAsset; blob?: Blob }> = [];
  const libIndexEntry = zip.file('library/assets.json');
  if (libIndexEntry) {
    try {
      const parsedLib = JSON.parse(await libIndexEntry.async('string')) as {
        assets?: ProfileLibraryAsset[];
        relativePaths?: Record<string, string>;
      };
      const paths = parsedLib.relativePaths ?? {};
      for (const libAsset of parsedLib.assets ?? []) {
        const relPath = paths[libAsset.id];
        const f = relPath ? zip.file(relPath) : null;
        let blob: Blob | undefined;
        if (f) {
          const buf = await f.async('arraybuffer');
          blob = new Blob([buf], { type: libAsset.mimeType || 'image/png' });
        }
        libraryAssets.push({ asset: libAsset, blob });
      }
    } catch {
      // ignore corrupted optional library payload
    }
  }

  const existingProfile = await getProfileRecord(profile.profileId);

  return {
    manifest,
    profile,
    projects,
    libraryAssets,
    checksumWarnings,
    profileAlreadyExistsLocally: Boolean(existingProfile),
  };
}

export async function commitProfileBackupRestore(
  parsed: ParsedProfileBackupPreview,
  mode: 'replace' | 'copy',
): Promise<{ profile: StudentProfile; projects: Project[] }> {
  const now = new Date().toISOString();
  const targetProfileId = mode === 'copy' ? generateProfileId() : parsed.profile.profileId;

  const restoredProjects: Project[] = [];
  let nextActiveProjectId: string | null = null;

  for (const entry of parsed.projects) {
    const existingProj = await getProjectRecord(entry.project.projectId);
    const mustRegenerateProjectId =
      mode === 'copy' ||
      Boolean(existingProj && existingProj.ownerProfileId !== targetProfileId);

    const targetProjectId = mustRegenerateProjectId
      ? await allocateUniqueProjectId()
      : entry.project.projectId;

    const cleanProject: Project = {
      ...entry.project,
      projectId: targetProjectId,
      ownerProfileId: targetProfileId,
      studentFirstName: parsed.profile.firstName,
      studentLastName: parsed.profile.lastName,
      studentDisplayName: parsed.profile.displayName,
      badgeId: parsed.profile.badgeId,
      updatedAt: now,
    };

    for (const blobItem of entry.assetBlobs) {
      await saveAssetBlob(
        cleanProject.projectId,
        blobItem.assetId,
        blobItem.blob,
        blobItem.fileName,
      );
    }

    await saveProjectRecord(cleanProject, { updateActivePointer: false });
    restoredProjects.push(cleanProject);

    if (parsed.profile.activeProjectId === entry.project.projectId) {
      nextActiveProjectId = cleanProject.projectId;
    }
  }

  for (const libItem of parsed.libraryAssets ?? []) {
    const cleanLibId =
      mode === 'copy'
        ? `${libItem.asset.id}_${targetProfileId.slice(-4)}`
        : libItem.asset.id;
    await saveProfileLibraryAssetRecord(
      {
        ...libItem.asset,
        id: cleanLibId,
        ownerProfileId: targetProfileId,
      },
      libItem.blob,
    );
  }

  const restoredProfile: StudentProfile = {
    ...parsed.profile,
    profileId: targetProfileId,
    activeProjectId: nextActiveProjectId ?? restoredProjects[0]?.projectId ?? null,
    updatedAt: now,
  };
  await saveProfileRecord(restoredProfile);

  return {
    profile: restoredProfile,
    projects: restoredProjects,
  };
}
