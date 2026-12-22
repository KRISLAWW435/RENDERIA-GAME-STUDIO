import { useEffect, useState } from 'react';
import { getAssetBlob } from '../../storage/indexeddb';
import { getExtractedSpriteUrl } from '../../utils/spriteAssets';

interface SpriteImageProps {
  spriteKey: string;
  alt: string;
  className?: string;
}

export function SpriteImage({ spriteKey, alt, className = '' }: SpriteImageProps) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    getExtractedSpriteUrl(spriteKey)
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch((err) => {
        if (import.meta.env.DEV) {
          console.error(`[SpriteImage] Ошибка подготовки спрайта "${spriteKey}":`, err);
        }
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [spriteKey]);

  if (failed || !src) {
    return (
      <div
        className={`flex items-center justify-center bg-[#EAF3F2] text-[#667D82] text-xs font-semibold rounded-xl ${className}`}
        aria-label={alt}
      >
        <span className="truncate px-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (import.meta.env.DEV) {
          console.error(`[SpriteImage] Не удалось отобразить изображение "${spriteKey}" (${src})`);
        }
        setFailed(true);
      }}
      className={className}
    />
  );
}

interface AssetBlobImageProps {
  projectId: string;
  assetId: string;
  alt: string;
  className?: string;
}

export function AssetBlobImage({
  projectId,
  assetId,
  alt,
  className = '',
}: AssetBlobImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const normalizedAssetId = assetId.startsWith('blob:') ? assetId.slice(5) : assetId;

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setMissing(false);

    if (!normalizedAssetId) {
      setMissing(true);
      return;
    }

    getAssetBlob(projectId, normalizedAssetId)
      .then((rec) =>
        rec || (normalizedAssetId !== assetId ? getAssetBlob(projectId, assetId) : undefined),
      )
      .then((rec) => {
        if (!active) return;
        if (!rec) {
          setMissing(true);
          return;
        }
        createdUrl = URL.createObjectURL(rec.blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setMissing(true);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [projectId, assetId, normalizedAssetId]);

  if (missing || !objectUrl) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EAF3F2] text-[#667D82] text-xs font-medium rounded-xl p-3 text-center ${className}`}
      >
        <span>{missing ? 'Файл не найден в архиве' : 'Загрузка...'}</span>
      </div>
    );
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setMissing(true)}
      className={className}
    />
  );
}
