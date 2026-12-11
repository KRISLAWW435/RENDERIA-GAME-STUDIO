import JSZip from 'jszip';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../assets/starterLibrary';
import { getAssetBlob } from '../storage/indexeddb';
import { triggerBlobDownload } from '../storage/zipExport';

export interface ResolvedDownloadAsset {
  blob: Blob;
  fileName: string;
}

export function sanitizeDownloadBaseName(rawName: string | undefined, fallback = 'hero'): string {
  const cleaned = (rawName || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function inferExtFromMime(mimeType: string): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('svg')) return 'svg';
  return 'png';
}

function ensureFileNameExtension(fileName: string, mimeType: string): string {
  const trimmed = (fileName || '').trim() || 'pose';
  if (/\.[a-z0-9]{2,5}$/i.test(trimmed)) return trimmed;
  return `${trimmed}.${inferExtFromMime(mimeType)}`;
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx <= 0) return null;
  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const isBase64 = /;base64$/i.test(header) || header.toLowerCase().includes(';base64');
  const mimeMatch = header.match(/^([^;]+)/);
  const mimeType = mimeMatch?.[1] || 'image/png';

  if (isBase64) {
    const binaryStr = atob(payload);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }
  const decoded = decodeURIComponent(payload);
  return new Blob([decoded], { type: mimeType });
}

export async function resolveCharacterSpriteBlob(
  projectId: string,
  spriteRef: string,
  suggestedFileName = 'hero_pose.png',
): Promise<ResolvedDownloadAsset | null> {
  if (!spriteRef) return null;

  if (spriteRef.startsWith('blob:')) {
    const stored = await getAssetBlob(projectId, spriteRef.slice(5));
    if (!stored) return null;
    return {
      blob: stored.blob,
      fileName: ensureFileNameExtension(
        stored.fileName || suggestedFileName,
        stored.blob.type || 'image/png',
      ),
    };
  }

  if (spriteRef.startsWith('preset:')) {
    const dataUrl =
      (await resolvePresetAssetDataUrlAsync(spriteRef)) || resolvePresetAssetDataUrl(spriteRef);
    if (!dataUrl) return null;
    if (dataUrl.startsWith('data:')) {
      const blob = dataUrlToBlob(dataUrl);
      if (!blob) return null;
      return {
        blob,
        fileName: ensureFileNameExtension(suggestedFileName, blob.type),
      };
    }
    const res = await fetch(dataUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    return {
      blob,
      fileName: ensureFileNameExtension(suggestedFileName, blob.type),
    };
  }

  if (spriteRef.startsWith('data:')) {
    const blob = dataUrlToBlob(spriteRef);
    if (!blob) return null;
    return {
      blob,
      fileName: ensureFileNameExtension(suggestedFileName, blob.type),
    };
  }

  if (
    spriteRef.startsWith('http://') ||
    spriteRef.startsWith('https://') ||
    spriteRef.startsWith('/') ||
    spriteRef.startsWith('blob:http')
  ) {
    const res = await fetch(spriteRef);
    if (!res.ok) return null;
    const blob = await res.blob();
    return {
      blob,
      fileName: ensureFileNameExtension(suggestedFileName, blob.type),
    };
  }

  return null;
}

export async function downloadCharacterSpriteRef(
  projectId: string,
  spriteRef: string,
  suggestedFileName = 'hero_pose.png',
): Promise<boolean> {
  const resolved = await resolveCharacterSpriteBlob(projectId, spriteRef, suggestedFileName);
  if (!resolved) return false;
  triggerBlobDownload(resolved.blob, resolved.fileName);
  return true;
}

export async function downloadCharacterMotionFrames(
  projectId: string,
  frameRefs: string[],
  baseFileName: string,
): Promise<boolean> {
  const cleanRefs = frameRefs.filter(Boolean);
  if (cleanRefs.length === 0) return false;

  const safeBase = sanitizeDownloadBaseName(baseFileName, 'hero_pose');
  if (cleanRefs.length === 1) {
    return downloadCharacterSpriteRef(projectId, cleanRefs[0], `${safeBase}.png`);
  }

  const zip = new JSZip();
  let added = 0;
  for (let i = 0; i < cleanRefs.length; i++) {
    const frameName = `${safeBase}_${String(i + 1).padStart(2, '0')}.png`;
    const resolved = await resolveCharacterSpriteBlob(projectId, cleanRefs[i], frameName);
    if (resolved) {
      zip.file(frameName, resolved.blob);
      added += 1;
    }
  }
  if (added === 0) return false;
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, `${safeBase}_frames.zip`);
  return true;
}
