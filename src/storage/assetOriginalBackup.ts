import type { AssetRecord } from '../types/project';
import { getAssetBlob, saveAssetBlob } from './indexeddb';

export function getOriginalBackupAssetId(assetId: string): string {
  return assetId.startsWith('orig-') ? assetId : `orig-${assetId}`;
}

export async function saveOriginalAssetBackup(params: {
  projectId: string;
  targetAssetId: string;
  originalFile: File;
  label?: string;
}): Promise<{ originalAssetId: string; backupRecord: AssetRecord }> {
  const originalAssetId = getOriginalBackupAssetId(params.targetAssetId);
  await saveAssetBlob(
    params.projectId,
    originalAssetId,
    params.originalFile,
    params.originalFile.name || `${originalAssetId}.png`,
  );
  const backupRecord: AssetRecord = {
    assetId: originalAssetId,
    fileName: params.originalFile.name || `${originalAssetId}.png`,
    mimeType: params.originalFile.type || 'image/png',
    size: params.originalFile.size,
    purpose: 'other',
    label: params.label ? `Оригинал: ${params.label}` : 'Оригинал изображения',
    internalWorkshopOnly: true,
    createdAt: new Date().toISOString(),
  };
  return { originalAssetId, backupRecord };
}

export function upsertAssetRecord(
  assets: AssetRecord[],
  record: AssetRecord,
): AssetRecord[] {
  const exists = assets.some((a) => a.assetId === record.assetId);
  if (exists) {
    return assets.map((a) => (a.assetId === record.assetId ? { ...a, ...record } : a));
  }
  return [...assets, record];
}

export async function restoreOriginalAssetFile(params: {
  projectId: string;
  originalAssetId: string;
  fallbackAssetId?: string;
}): Promise<File | null> {
  const stored = await getAssetBlob(params.projectId, params.originalAssetId);
  if (stored?.blob) {
    return new File([stored.blob], stored.fileName || `${params.originalAssetId}.png`, {
      type: stored.mimeType || stored.blob.type || 'image/png',
    });
  }
  if (params.fallbackAssetId) {
    const fb = await getAssetBlob(params.projectId, params.fallbackAssetId);
    if (fb?.blob) {
      return new File([fb.blob], fb.fileName || `${params.fallbackAssetId}.png`, {
        type: fb.mimeType || fb.blob.type || 'image/png',
      });
    }
  }
  return null;
}
