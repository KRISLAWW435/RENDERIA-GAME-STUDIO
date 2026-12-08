import { useEffect, useState } from 'react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import type { Project } from '../../types/project';
import { getProjectDisplayTitle } from '../../utils/projectStatus';
import { AssetBlobImage } from './SpriteImage';

function useResolvedAssetRef(assetRef?: string): string | undefined {
  const [asyncUrl, setAsyncUrl] = useState<string | undefined>(() =>
    assetRef?.startsWith('preset:') ? resolvePresetAssetDataUrl(assetRef) : assetRef,
  );

  useEffect(() => {
    let active = true;
    if (!assetRef) {
      setAsyncUrl(undefined);
      return;
    }
    if (!assetRef.startsWith('preset:')) {
      setAsyncUrl(assetRef);
      return;
    }
    setAsyncUrl(resolvePresetAssetDataUrl(assetRef));
    resolvePresetAssetDataUrlAsync(assetRef)
      .then((url) => {
        if (active && url) setAsyncUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [assetRef]);

  return asyncUrl;
}

export function ResolvedRefImage({
  projectId,
  assetRef,
  alt,
  className = '',
}: {
  projectId: string;
  assetRef?: string;
  alt: string;
  className?: string;
}) {
  const resolved = useResolvedAssetRef(assetRef);

  if (!assetRef || !assetRef.trim()) {
    return null;
  }
  if (assetRef.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={assetRef.slice(5)}
        alt={alt}
        className={className}
      />
    );
  }
  if (!resolved) return null;
  return (
    <img
      src={resolved}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
    />
  );
}

interface ProjectPreviewThumbProps {
  project: Project;
  className?: string;
  preferPoster?: boolean;
  showTitleOverlay?: boolean;
}

/**
 * Renders a visual game cover thumbnail for any saved Project record
 * (resolving saved poster, start screen artwork, or level background + hero composite).
 */
export function ProjectPreviewThumb({
  project,
  className = '',
  preferPoster = false,
  showTitleOverlay = false,
}: ProjectPreviewThumbProps) {
  const title = getProjectDisplayTitle(project);
  const cfg = project.runnerGame;
  const posterAssetId = cfg?.poster?.savedAssetId;
  const artworkRef = cfg?.startScreen?.startScreenArtworkRef;
  const bgRef =
    cfg?.levels?.[0]?.backgroundRef || cfg?.startScreen?.backgroundRef;
  const heroRef = cfg?.character?.poses?.idle;

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#1C3841] via-[#205860] to-[#1D353C] select-none ${className}`}
    >
      {preferPoster && posterAssetId ? (
        <AssetBlobImage
          projectId={project.projectId}
          assetId={posterAssetId}
          alt={`Афиша игры «${title}»`}
          className="w-full h-full object-cover"
        />
      ) : artworkRef ? (
        <ResolvedRefImage
          projectId={project.projectId}
          assetRef={artworkRef}
          alt={`Заставка игры «${title}»`}
          className="w-full h-full object-cover"
        />
      ) : posterAssetId ? (
        <AssetBlobImage
          projectId={project.projectId}
          assetId={posterAssetId}
          alt={`Обложка игры «${title}»`}
          className="w-full h-full object-cover"
        />
      ) : (
        <>
          {bgRef && (
            <ResolvedRefImage
              projectId={project.projectId}
              assetRef={bgRef}
              alt={`Мир игры «${title}»`}
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#162C33]/80 to-transparent" />
          {heroRef && (
            <div className="absolute inset-y-3 right-4 flex items-end justify-end pointer-events-none">
              <ResolvedRefImage
                projectId={project.projectId}
                assetRef={heroRef}
                alt={cfg?.character?.name || 'Герой игры'}
                className="h-full max-h-[82%] w-auto object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.35)]"
              />
            </div>
          )}
        </>
      )}

      {showTitleOverlay && (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-[#102328]/80 via-transparent to-transparent pointer-events-none" />
          <div className="absolute bottom-2.5 left-3 right-3 text-white font-display font-extrabold text-sm leading-tight truncate drop-shadow">
            {title}
          </div>
        </>
      )}
    </div>
  );
}
