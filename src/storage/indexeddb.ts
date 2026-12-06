import type { Project } from '../types/project';

const DB_NAME = 'renderia_game_studio_db';
const DB_VERSION = 1;

const STORE_PROJECTS = 'projects';
const STORE_BLOBS = 'blobs';
const STORE_FIGMA_BACKUPS = 'figmaBackups';
const STORE_META = 'appMeta';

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

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'projectId' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        const blobStore = db.createObjectStore(STORE_BLOBS, { keyPath: 'key' });
        blobStore.createIndex('byProject', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_FIGMA_BACKUPS)) {
        db.createObjectStore(STORE_FIGMA_BACKUPS, { keyPath: 'projectId' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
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

export async function saveProjectRecord(project: Project): Promise<void> {
  await runTx(STORE_PROJECTS, 'readwrite', (store) => store.put(project));
  await setActiveProjectId(project.projectId);
}

export async function getProjectRecord(projectId: string): Promise<Project | undefined> {
  return runTx<Project | undefined>(STORE_PROJECTS, 'readonly', (store) => store.get(projectId));
}

export async function listProjectRecords(): Promise<Project[]> {
  return runTx<Project[]>(STORE_PROJECTS, 'readonly', (store) => store.getAll());
}

export async function deleteProjectRecord(projectId: string): Promise<void> {
  await runTx(STORE_PROJECTS, 'readwrite', (store) => store.delete(projectId));
  await deleteAllProjectBlobs(projectId);
  await deleteFigmaBackup(projectId);
}

export async function setActiveProjectId(projectId: string | null): Promise<void> {
  await runTx(STORE_META, 'readwrite', (store) =>
    store.put({ key: 'activeProjectId', value: projectId }),
  );
}

export async function getActiveProjectId(): Promise<string | null> {
  const row = await runTx<{ key: string; value: string | null } | undefined>(
    STORE_META,
    'readonly',
    (store) => store.get('activeProjectId'),
  );
  return row?.value ?? null;
}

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
  await runTx(STORE_BLOBS, 'readwrite', (store) => store.put(record));
}

export async function getAssetBlob(
  projectId: string,
  assetId: string,
): Promise<StoredBlobRecord | undefined> {
  return runTx<StoredBlobRecord | undefined>(STORE_BLOBS, 'readonly', (store) =>
    store.get(makeBlobKey(projectId, assetId)),
  );
}

export async function getAllProjectBlobs(projectId: string): Promise<StoredBlobRecord[]> {
  if (typeof indexedDB === 'undefined') return [];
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
  await runTx(STORE_BLOBS, 'readwrite', (store) => store.delete(makeBlobKey(projectId, assetId)));
}

export async function deleteAllProjectBlobs(projectId: string): Promise<void> {
  const blobs = await getAllProjectBlobs(projectId);
  if (blobs.length === 0) return;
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
  await runTx(STORE_FIGMA_BACKUPS, 'readwrite', (store) => store.put(record));
}

export async function getFigmaBackup(
  projectId: string,
): Promise<StoredFigmaBackup | undefined> {
  return runTx<StoredFigmaBackup | undefined>(STORE_FIGMA_BACKUPS, 'readonly', (store) =>
    store.get(projectId),
  );
}

export async function deleteFigmaBackup(projectId: string): Promise<void> {
  await runTx(STORE_FIGMA_BACKUPS, 'readwrite', (store) => store.delete(projectId));
}
