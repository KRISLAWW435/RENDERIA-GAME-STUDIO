import type {
  LegacyMigrationBackupRecord,
  ProfileLibraryAsset,
  Project,
  StudentProfile,
} from '../types/project';
import { UNASSIGNED_PROFILE_ID } from '../types/project';

const DB_NAME = 'renderia_game_studio_db';
const DB_VERSION = 3;

const STORE_PROJECTS = 'projects';
const STORE_PROFILES = 'profiles';
const STORE_BLOBS = 'blobs';
const STORE_FIGMA_BACKUPS = 'figmaBackups';
const STORE_MIGRATION_BACKUPS = 'migrationBackups';
const STORE_META = 'appMeta';
const STORE_PROFILE_LIBRARY_ASSETS = 'profileLibraryAssets';
const STORE_PROFILE_LIBRARY_BLOBS = 'profileLibraryBlobs';

export interface StoredBlobRecord {
  key: string;
  projectId: string;
  assetId: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  updatedAt: string;
}

export interface StoredFigmaBackup {
  projectId: string;
  fileName: string;
  size: number;
  blob: Blob;
  updatedAt: string;
}

export interface StoredProfileLibraryBlobRecord {
  key: string;
  ownerProfileId: string;
  assetId: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  updatedAt: string;
}

export interface MemoryStudioDatabaseSnapshot {
  projects: Record<string, Project>;
  profiles: Record<string, StudentProfile>;
  blobs: Record<string, StoredBlobRecord>;
  figmaBackups: Record<string, StoredFigmaBackup>;
  migrationBackups: Record<string, LegacyMigrationBackupRecord>;
  appMeta: Record<string, unknown>;
  profileLibraryAssets?: Record<string, ProfileLibraryAsset>;
  profileLibraryBlobs?: Record<string, StoredProfileLibraryBlobRecord>;
}

function createEmptyMemoryDb(): MemoryStudioDatabaseSnapshot {
  return {
    projects: {},
    profiles: {},
    blobs: {},
    figmaBackups: {},
    migrationBackups: {},
    appMeta: {},
    profileLibraryAssets: {},
    profileLibraryBlobs: {},
  };
}

let activeMemoryDb: MemoryStudioDatabaseSnapshot | null = null;

function shouldUseMemoryDb(): boolean {
  return activeMemoryDb !== null || typeof indexedDB === 'undefined';
}

function ensureMemoryDb(): MemoryStudioDatabaseSnapshot {
  if (!activeMemoryDb) {
    activeMemoryDb = createEmptyMemoryDb();
  }
  return activeMemoryDb;
}

/**
 * Enables/replaces an isolated in-memory database snapshot for Node unit/integration tests
 * (allowing simulated page reloads with the same snapshot or fresh resets).
 */
export function setMemoryStoreForTests(
  snapshot: MemoryStudioDatabaseSnapshot | null,
): MemoryStudioDatabaseSnapshot | null {
  activeMemoryDb = snapshot;
  return activeMemoryDb;
}

export function createMemoryStoreSnapshotForTests(): MemoryStudioDatabaseSnapshot {
  return createEmptyMemoryDb();
}

export function generateProfileId(): string {
  const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
  const stamp = Date.now().toString(36).toUpperCase().slice(-4);
  return `PRF-${stamp}-${rand}`;
}

function cloneRecord<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(val);
    } catch {
      // Fallback for Blob/complex values
    }
  }
  return val;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      const tx = request.transaction;

      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const projStore = db.createObjectStore(STORE_PROJECTS, { keyPath: 'projectId' });
        projStore.createIndex('byOwner', 'ownerProfileId', { unique: false });
      } else if (tx) {
        const projStore = tx.objectStore(STORE_PROJECTS);
        if (!projStore.indexNames.contains('byOwner')) {
          projStore.createIndex('byOwner', 'ownerProfileId', { unique: false });
        }
      }

      if (!db.objectStoreNames.contains(STORE_PROFILES)) {
        db.createObjectStore(STORE_PROFILES, { keyPath: 'profileId' });
      }

      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        const blobStore = db.createObjectStore(STORE_BLOBS, { keyPath: 'key' });
        blobStore.createIndex('byProject', 'projectId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_FIGMA_BACKUPS)) {
        db.createObjectStore(STORE_FIGMA_BACKUPS, { keyPath: 'projectId' });
      }

      if (!db.objectStoreNames.contains(STORE_MIGRATION_BACKUPS)) {
        db.createObjectStore(STORE_MIGRATION_BACKUPS, { keyPath: 'backupId' });
      }

      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }

      if (!db.objectStoreNames.contains(STORE_PROFILE_LIBRARY_ASSETS)) {
        const libStore = db.createObjectStore(STORE_PROFILE_LIBRARY_ASSETS, { keyPath: 'id' });
        libStore.createIndex('byOwner', 'ownerProfileId', { unique: false });
      } else if (tx) {
        const libStore = tx.objectStore(STORE_PROFILE_LIBRARY_ASSETS);
        if (!libStore.indexNames.contains('byOwner')) {
          libStore.createIndex('byOwner', 'ownerProfileId', { unique: false });
        }
      }

      if (!db.objectStoreNames.contains(STORE_PROFILE_LIBRARY_BLOBS)) {
        const libBlobStore = db.createObjectStore(STORE_PROFILE_LIBRARY_BLOBS, { keyPath: 'key' });
        libBlobStore.createIndex('byOwner', 'ownerProfileId', { unique: false });
      } else if (tx) {
        const libBlobStore = tx.objectStore(STORE_PROFILE_LIBRARY_BLOBS);
        if (!libBlobStore.indexNames.contains('byOwner')) {
          libBlobStore.createIndex('byOwner', 'ownerProfileId', { unique: false });
        }
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Не удалось открыть IndexedDB'));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Ошибка операции IndexedDB'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => reject(tx.error ?? new Error('Ошибка транзакции IndexedDB'));
      }),
  );
}

// ============================================================
// Student Profiles CRUD
// ============================================================

export async function saveProfileRecord(profile: StudentProfile): Promise<void> {
  const clean: StudentProfile = {
    ...profile,
    updatedAt: profile.updatedAt || new Date().toISOString(),
  };
  if (shouldUseMemoryDb()) {
    ensureMemoryDb().profiles[clean.profileId] = cloneRecord(clean);
    return;
  }
  await runTx(STORE_PROFILES, 'readwrite', (store) => store.put(clean));
}

export async function getProfileRecord(profileId: string): Promise<StudentProfile | undefined> {
  if (!profileId || profileId === UNASSIGNED_PROFILE_ID) return undefined;
  if (shouldUseMemoryDb()) {
    const found = ensureMemoryDb().profiles[profileId];
    return found ? cloneRecord(found) : undefined;
  }
  return runTx<StudentProfile | undefined>(STORE_PROFILES, 'readonly', (store) =>
    store.get(profileId),
  );
}

export async function listProfileRecords(): Promise<StudentProfile[]> {
  let rows: StudentProfile[];
  if (shouldUseMemoryDb()) {
    rows = Object.values(ensureMemoryDb().profiles).map((p) => cloneRecord(p));
  } else {
    rows = await runTx<StudentProfile[]>(STORE_PROFILES, 'readonly', (store) => store.getAll());
  }
  return rows.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function deleteProfileRecord(profileId: string): Promise<void> {
  if (shouldUseMemoryDb()) {
    delete ensureMemoryDb().profiles[profileId];
    return;
  }
  await runTx(STORE_PROFILES, 'readwrite', (store) => store.delete(profileId));
}

export async function setActiveProfileId(profileId: string | null): Promise<void> {
  await setAppMetaValue('activeProfileId', profileId);
}

export async function getActiveProfileId(): Promise<string | null> {
  return getAppMetaValue<string | null>('activeProfileId');
}

// ============================================================
// App Meta Helpers
// ============================================================

export async function setAppMetaValue<T>(key: string, value: T): Promise<void> {
  if (shouldUseMemoryDb()) {
    ensureMemoryDb().appMeta[key] = cloneRecord(value);
    return;
  }
  await runTx(STORE_META, 'readwrite', (store) => store.put({ key, value }));
}

export async function getAppMetaValue<T>(key: string): Promise<T | null> {
  if (shouldUseMemoryDb()) {
    const map = ensureMemoryDb().appMeta;
    return key in map ? (cloneRecord(map[key]) as T) : null;
  }
  const row = await runTx<{ key: string; value: T } | undefined>(
    STORE_META,
    'readonly',
    (store) => store.get(key),
  );
  return row ? row.value : null;
}

// ============================================================
// Projects CRUD (strictly owner-aware)
// ============================================================

export async function saveProjectRecord(
  project: Project,
  options?: { updateActivePointer?: boolean },
): Promise<void> {
  if (shouldUseMemoryDb()) {
    ensureMemoryDb().projects[project.projectId] = cloneRecord(project);
  } else {
    await runTx(STORE_PROJECTS, 'readwrite', (store) => store.put(project));
  }

  if (options?.updateActivePointer && project.ownerProfileId && project.ownerProfileId !== UNASSIGNED_PROFILE_ID) {
    const profile = await getProfileRecord(project.ownerProfileId);
    if (profile && profile.activeProjectId !== project.projectId) {
      await saveProfileRecord({
        ...profile,
        activeProjectId: project.projectId,
        updatedAt: new Date().toISOString(),
      });
    }
  }
}

export async function getProjectRecord(projectId: string): Promise<Project | undefined> {
  if (shouldUseMemoryDb()) {
    const found = ensureMemoryDb().projects[projectId];
    return found ? cloneRecord(found) : undefined;
  }
  return runTx<Project | undefined>(STORE_PROJECTS, 'readonly', (store) => store.get(projectId));
}

export async function listProjectRecords(): Promise<Project[]> {
  if (shouldUseMemoryDb()) {
    return Object.values(ensureMemoryDb().projects).map((p) => cloneRecord(p));
  }
  return runTx<Project[]>(STORE_PROJECTS, 'readonly', (store) => store.getAll());
}

export async function listProjectsByProfile(profileId: string): Promise<Project[]> {
  if (!profileId || profileId === UNASSIGNED_PROFILE_ID) return [];
  const all = await listProjectRecords();
  return all.filter((p) => p.ownerProfileId === profileId);
}

export async function listUnassignedProjects(): Promise<Project[]> {
  const all = await listProjectRecords();
  return all.filter((p) => !p.ownerProfileId || p.ownerProfileId === UNASSIGNED_PROFILE_ID);
}

export async function deleteProjectRecord(projectId: string): Promise<void> {
  if (shouldUseMemoryDb()) {
    delete ensureMemoryDb().projects[projectId];
  } else {
    await runTx(STORE_PROJECTS, 'readwrite', (store) => store.delete(projectId));
  }
  await deleteAllProjectBlobs(projectId);
  await deleteFigmaBackup(projectId);
  cleanupProjectBrowserStorage(projectId);
}

function cleanupProjectBrowserStorage(projectId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.removeItem(`renderia_level_editor_tour_v1:${projectId}`);
  } catch {
    // ignore storage access errors
  }
  try {
    window.sessionStorage?.removeItem(`renderia-edit-final:${projectId}`);
  } catch {
    // ignore storage access errors
  }
}

function cleanupProfileBrowserStorage(profileId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const prefix = `renderia_profile_${profileId}_`;
    const keysToRemove: string[] = [];
    for (let i = 0; i < (window.localStorage?.length ?? 0); i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) keysToRemove.push(k);
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore storage access errors
  }
}

/**
 * Permanently deletes ONLY the target student profile, all projects owned by that profile,
 * their IndexedDB blobs, Figma backups, and per-project/profile storage entries.
 * Never wipes the whole database and never touches other profiles or their projects.
 */
export async function deleteProfileAndAllData(profileId: string): Promise<{
  deletedProfileId: string;
  deletedProjectIds: string[];
}> {
  if (!profileId || profileId === UNASSIGNED_PROFILE_ID) {
    throw new Error('Некорректный идентификатор профиля для удаления.');
  }
  const owned = await listProjectsByProfile(profileId);
  const deletedProjectIds: string[] = [];

  for (const proj of owned) {
    await deleteProjectRecord(proj.projectId);
    deletedProjectIds.push(proj.projectId);
  }

  await deleteAllProfileLibraryItems(profileId);
  await deleteProfileRecord(profileId);
  cleanupProfileBrowserStorage(profileId);

  const activeProfileId = await getActiveProfileId();
  if (activeProfileId === profileId) {
    await setActiveProfileId(null);
  }

  const legacyActiveProjectId = await getActiveProjectId();
  if (legacyActiveProjectId && deletedProjectIds.includes(legacyActiveProjectId)) {
    await setActiveProjectId(null);
  }

  return {
    deletedProfileId: profileId,
    deletedProjectIds,
  };
}

export async function setActiveProjectId(projectId: string | null): Promise<void> {
  await setAppMetaValue('activeProjectId', projectId);
}

export async function getActiveProjectId(): Promise<string | null> {
  return getAppMetaValue<string | null>('activeProjectId');
}

// ============================================================
// Migration Backups Store
// ============================================================

export async function saveMigrationBackup(backup: LegacyMigrationBackupRecord): Promise<void> {
  if (shouldUseMemoryDb()) {
    ensureMemoryDb().migrationBackups[backup.backupId] = cloneRecord(backup);
    return;
  }
  await runTx(STORE_MIGRATION_BACKUPS, 'readwrite', (store) => store.put(backup));
}

export async function listMigrationBackups(): Promise<LegacyMigrationBackupRecord[]> {
  if (shouldUseMemoryDb()) {
    return Object.values(ensureMemoryDb().migrationBackups).map((b) => cloneRecord(b));
  }
  return runTx<LegacyMigrationBackupRecord[]>(STORE_MIGRATION_BACKUPS, 'readonly', (store) =>
    store.getAll(),
  );
}

// ============================================================
// Blobs & Figma Backups
// ============================================================

export function makeBlobKey(projectId: string, assetId: string): string {
  return `${projectId}::${assetId}`;
}

export async function saveAssetBlob(
  projectId: string,
  assetId: string,
  blob: Blob,
  fileName: string,
): Promise<void> {
  const record: StoredBlobRecord = {
    key: makeBlobKey(projectId, assetId),
    projectId,
    assetId,
    fileName,
    mimeType: blob.type || 'application/octet-stream',
    size: blob.size,
    blob,
    updatedAt: new Date().toISOString(),
  };
  if (shouldUseMemoryDb()) {
    ensureMemoryDb().blobs[record.key] = record;
    return;
  }
  await runTx(STORE_BLOBS, 'readwrite', (store) => store.put(record));
}

export async function getAssetBlob(
  projectId: string,
  assetId: string,
): Promise<StoredBlobRecord | undefined> {
  const key = makeBlobKey(projectId, assetId);
  if (shouldUseMemoryDb()) {
    return ensureMemoryDb().blobs[key];
  }
  return runTx<StoredBlobRecord | undefined>(STORE_BLOBS, 'readonly', (store) => store.get(key));
}

export async function getAllProjectBlobs(projectId: string): Promise<StoredBlobRecord[]> {
  if (shouldUseMemoryDb()) {
    return Object.values(ensureMemoryDb().blobs).filter((b) => b.projectId === projectId);
  }
  const db = await openDb();
  return new Promise<StoredBlobRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const store = tx.objectStore(STORE_BLOBS);
    const index = store.index('byProject');
    const req = index.getAll(projectId);
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error ?? new Error('Не удалось прочитать ассеты'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteAssetBlob(projectId: string, assetId: string): Promise<void> {
  const key = makeBlobKey(projectId, assetId);
  if (shouldUseMemoryDb()) {
    delete ensureMemoryDb().blobs[key];
    return;
  }
  await runTx(STORE_BLOBS, 'readwrite', (store) => store.delete(key));
}

export async function deleteAllProjectBlobs(projectId: string): Promise<void> {
  const blobs = await getAllProjectBlobs(projectId);
  if (blobs.length === 0) return;
  if (shouldUseMemoryDb()) {
    const mem = ensureMemoryDb().blobs;
    for (const item of blobs) {
      delete mem[item.key];
    }
    return;
  }
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    const store = tx.objectStore(STORE_BLOBS);
    for (const item of blobs) {
      store.delete(item.key);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error ?? new Error('Не удалось удалить файлы проекта'));
  });
}

export async function saveFigmaBackup(
  projectId: string,
  blob: Blob,
  fileName: string,
): Promise<void> {
  const record: StoredFigmaBackup = {
    projectId,
    fileName,
    size: blob.size,
    blob,
    updatedAt: new Date().toISOString(),
  };
  if (shouldUseMemoryDb()) {
    ensureMemoryDb().figmaBackups[projectId] = record;
    return;
  }
  await runTx(STORE_FIGMA_BACKUPS, 'readwrite', (store) => store.put(record));
}

export async function getFigmaBackup(
  projectId: string,
): Promise<StoredFigmaBackup | undefined> {
  if (shouldUseMemoryDb()) {
    return ensureMemoryDb().figmaBackups[projectId];
  }
  return runTx<StoredFigmaBackup | undefined>(STORE_FIGMA_BACKUPS, 'readonly', (store) =>
    store.get(projectId),
  );
}

export async function deleteFigmaBackup(projectId: string): Promise<void> {
  if (shouldUseMemoryDb()) {
    delete ensureMemoryDb().figmaBackups[projectId];
    return;
  }
  await runTx(STORE_FIGMA_BACKUPS, 'readwrite', (store) => store.delete(projectId));
}

// ============================================================
// Per-Profile Reusable Asset Library CRUD
// ============================================================

export function makeProfileLibraryBlobKey(ownerProfileId: string, assetId: string): string {
  return `${ownerProfileId}::${assetId}`;
}

export async function saveProfileLibraryAssetRecord(
  asset: ProfileLibraryAsset,
  blob?: Blob,
): Promise<void> {
  if (!asset.ownerProfileId || asset.ownerProfileId === UNASSIGNED_PROFILE_ID) {
    throw new Error('Для сохранения в библиотеку требуется активный профиль ученика.');
  }
  if (shouldUseMemoryDb()) {
    const db = ensureMemoryDb();
    db.profileLibraryAssets ??= {};
    db.profileLibraryBlobs ??= {};
    db.profileLibraryAssets[asset.id] = cloneRecord(asset);
    if (blob) {
      const key = makeProfileLibraryBlobKey(asset.ownerProfileId, asset.id);
      db.profileLibraryBlobs[key] = {
        key,
        ownerProfileId: asset.ownerProfileId,
        assetId: asset.id,
        fileName: asset.fileName,
        mimeType: asset.mimeType || blob.type || 'image/png',
        size: blob.size,
        blob,
        updatedAt: new Date().toISOString(),
      };
    }
    return;
  }
  await runTx(STORE_PROFILE_LIBRARY_ASSETS, 'readwrite', (store) => store.put(asset));
  if (blob) {
    const record: StoredProfileLibraryBlobRecord = {
      key: makeProfileLibraryBlobKey(asset.ownerProfileId, asset.id),
      ownerProfileId: asset.ownerProfileId,
      assetId: asset.id,
      fileName: asset.fileName,
      mimeType: asset.mimeType || blob.type || 'image/png',
      size: blob.size,
      blob,
      updatedAt: new Date().toISOString(),
    };
    await runTx(STORE_PROFILE_LIBRARY_BLOBS, 'readwrite', (store) => store.put(record));
  }
}

export async function listProfileLibraryAssetsByOwner(
  ownerProfileId: string,
): Promise<ProfileLibraryAsset[]> {
  if (!ownerProfileId || ownerProfileId === UNASSIGNED_PROFILE_ID) return [];
  if (shouldUseMemoryDb()) {
    const map = ensureMemoryDb().profileLibraryAssets ?? {};
    return Object.values(map)
      .filter((a) => a.ownerProfileId === ownerProfileId)
      .map((a) => cloneRecord(a))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }
  const db = await openDb();
  return new Promise<ProfileLibraryAsset[]>((resolve, reject) => {
    const tx = db.transaction(STORE_PROFILE_LIBRARY_ASSETS, 'readonly');
    const store = tx.objectStore(STORE_PROFILE_LIBRARY_ASSETS);
    const index = store.index('byOwner');
    const req = index.getAll(ownerProfileId);
    req.onsuccess = () => {
      const rows = (req.result ?? []) as ProfileLibraryAsset[];
      resolve(rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    };
    req.onerror = () => reject(req.error ?? new Error('Не удалось загрузить библиотеку ассетов'));
    tx.oncomplete = () => db.close();
  });
}

export async function getProfileLibraryBlob(
  ownerProfileId: string,
  assetId: string,
): Promise<StoredProfileLibraryBlobRecord | undefined> {
  if (!ownerProfileId || ownerProfileId === UNASSIGNED_PROFILE_ID) return undefined;
  const key = makeProfileLibraryBlobKey(ownerProfileId, assetId);
  if (shouldUseMemoryDb()) {
    return (ensureMemoryDb().profileLibraryBlobs ?? {})[key];
  }
  return runTx<StoredProfileLibraryBlobRecord | undefined>(
    STORE_PROFILE_LIBRARY_BLOBS,
    'readonly',
    (store) => store.get(key),
  );
}

export async function getAllProfileLibraryBlobsByOwner(
  ownerProfileId: string,
): Promise<StoredProfileLibraryBlobRecord[]> {
  if (!ownerProfileId || ownerProfileId === UNASSIGNED_PROFILE_ID) return [];
  if (shouldUseMemoryDb()) {
    const map = ensureMemoryDb().profileLibraryBlobs ?? {};
    return Object.values(map).filter((b) => b.ownerProfileId === ownerProfileId);
  }
  const db = await openDb();
  return new Promise<StoredProfileLibraryBlobRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_PROFILE_LIBRARY_BLOBS, 'readonly');
    const store = tx.objectStore(STORE_PROFILE_LIBRARY_BLOBS);
    const index = store.index('byOwner');
    const req = index.getAll(ownerProfileId);
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error ?? new Error('Не удалось загрузить файлы библиотеки'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteProfileLibraryAssetRecord(
  ownerProfileId: string,
  assetId: string,
): Promise<void> {
  if (!ownerProfileId || ownerProfileId === UNASSIGNED_PROFILE_ID) return;
  const key = makeProfileLibraryBlobKey(ownerProfileId, assetId);
  if (shouldUseMemoryDb()) {
    const db = ensureMemoryDb();
    if (db.profileLibraryAssets?.[assetId]?.ownerProfileId === ownerProfileId) {
      delete db.profileLibraryAssets[assetId];
    }
    if (db.profileLibraryBlobs?.[key]) {
      delete db.profileLibraryBlobs[key];
    }
    return;
  }
  await runTx(STORE_PROFILE_LIBRARY_ASSETS, 'readwrite', (store) => store.delete(assetId));
  await runTx(STORE_PROFILE_LIBRARY_BLOBS, 'readwrite', (store) => store.delete(key));
}

export async function deleteAllProfileLibraryItems(ownerProfileId: string): Promise<void> {
  const assets = await listProfileLibraryAssetsByOwner(ownerProfileId);
  const blobs = await getAllProfileLibraryBlobsByOwner(ownerProfileId);
  if (assets.length === 0 && blobs.length === 0) return;
  if (shouldUseMemoryDb()) {
    const db = ensureMemoryDb();
    for (const a of assets) {
      if (db.profileLibraryAssets) delete db.profileLibraryAssets[a.id];
    }
    for (const b of blobs) {
      if (db.profileLibraryBlobs) delete db.profileLibraryBlobs[b.key];
    }
    return;
  }
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_PROFILE_LIBRARY_ASSETS, STORE_PROFILE_LIBRARY_BLOBS],
      'readwrite',
    );
    const assetStore = tx.objectStore(STORE_PROFILE_LIBRARY_ASSETS);
    const blobStore = tx.objectStore(STORE_PROFILE_LIBRARY_BLOBS);
    for (const a of assets) assetStore.delete(a.id);
    for (const b of blobs) blobStore.delete(b.key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error ?? new Error('Не удалось удалить библиотеку профиля'));
  });
}
