import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Image as ImageIcon, X } from 'lucide-react';
import { resolvePresetAssetDataUrl } from '../../assets/starterLibrary';
import { getAllProjectBlobs, saveAssetBlob } from '../../storage/indexeddb';
import { appendBuildEvent } from '../../storage/projectFactory';
import { triggerBlobDownload } from '../../storage/zipExport';
import type { PosterConfig, Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';

interface PosterBuilderModalProps {
  isOpen: boolean;
  project: Project;
  onClose: () => void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

const TEMPLATES: Array<{ id: PosterConfig['templateId']; label: string }> = [
  { id: 'arcade', label: 'Яркая аркада' },
  { id: 'hero', label: 'Герой на старте' },
  { id: 'cinema', label: 'Киноафиша' },
];

const ACCENTS = ['#20B5A7', '#F3C54A', '#9679DD', '#F28C69'];

export function PosterBuilderModal({
  isOpen,
  project,
  onClose,
  onUpdateProject,
}: PosterBuilderModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});

  const poster = project.runnerGame.poster;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const urls: string[] = [];
    getAllProjectBlobs(project.projectId)
      .then((recs) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const r of recs) {
          const u = URL.createObjectURL(r.blob);
          urls.push(u);
          map[`blob:${r.assetId}`] = u;
        }
        setBlobUrls(map);
      })
      .catch(() => {});
    return () => {
      active = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [isOpen, project.projectId]);

  const resolveUrl = (ref: string) => {
    if (!ref) return '';
    if (ref.startsWith('preset:')) return resolvePresetAssetDataUrl(ref);
    return blobUrls[ref] || ref;
  };

  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 720;
    const H = 960;

    const bgSrc = resolveUrl(project.runnerGame.startScreen.backgroundRef);
    const heroSrc = resolveUrl(project.runnerGame.character.poses.idle);

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement | null>((resolve) => {
        if (!src) return resolve(null);
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });

    void Promise.all([loadImg(bgSrc), loadImg(heroSrc)]).then(([bgImg, heroImg]) => {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#1E2D34';
      ctx.fillRect(0, 0, W, H);

      if (bgImg) {
        const scale = Math.max(W / bgImg.width, H / bgImg.height);
        const dw = bgImg.width * scale;
        const dh = bgImg.height * scale;
        ctx.drawImage(bgImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
      }

      const grad = ctx.createLinearGradient(0, 0, 0, H);
      if (poster.templateId === 'cinema') {
        grad.addColorStop(0, 'rgba(18, 28, 36, 0.72)');
        grad.addColorStop(0.5, 'rgba(18, 28, 36, 0.25)');
        grad.addColorStop(1, 'rgba(18, 28, 36, 0.92)');
      } else {
        grad.addColorStop(0, 'rgba(20, 35, 42, 0.65)');
        grad.addColorStop(0.6, 'rgba(20, 35, 42, 0.22)');
        grad.addColorStop(1, 'rgba(20, 35, 42, 0.85)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Decorative frame border
      ctx.strokeStyle = poster.accentColor;
      ctx.lineWidth = 14;
      ctx.strokeRect(20, 20, W - 40, H - 40);

      // Hero placement
      if (heroImg) {
        const targetH = poster.templateId === 'hero' ? 470 : 410;
        const targetW = (heroImg.width / Math.max(1, heroImg.height)) * targetH;
        const hx = poster.templateId === 'arcade' ? W - targetW - 55 : (W - targetW) / 2;
        const hy = poster.templateId === 'cinema' ? 280 : 250;
        ctx.drawImage(heroImg, hx, hy, targetW, targetH);
      }

      // Badge label
      ctx.fillStyle = poster.accentColor;
      ctx.fillRect(54, 58, 250, 42);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 18px Manrope, sans-serif';
      ctx.fillText('RENDERIA GAME STUDIO', 72, 85);

      // Title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 56px Nunito, Manrope, sans-serif';
      ctx.textAlign = poster.templateId === 'arcade' ? 'left' : 'center';
      const titleX = poster.templateId === 'arcade' ? 56 : W / 2;
      const titleY = poster.templateId === 'cinema' ? 185 : 175;
      ctx.fillText(poster.title || 'МОЯ ИГРА', titleX, titleY, W - 110);

      // Slogan + author at bottom
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F3C54A';
      ctx.font = '700 26px Manrope, sans-serif';
      ctx.fillText(
        poster.slogan || 'Беги, прыгай и побеждай!',
        W / 2,
        H - 135,
        W - 110,
      );

      ctx.fillStyle = '#E4F4F2';
      ctx.font = '600 20px Manrope, sans-serif';
      ctx.fillText(
        `Автор игры: ${project.studentDisplayName} · ${project.runnerGame.levels.length} уровня`,
        W / 2,
        H - 80,
      );
    });
  }, [
    isOpen,
    poster,
    project.runnerGame.startScreen.backgroundRef,
    project.runnerGame.character.poses.idle,
    project.studentDisplayName,
    project.runnerGame.levels.length,
    blobUrls,
  ]);

  if (!isOpen) return null;

  const updatePoster = (patch: Partial<PosterConfig>) => {
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        poster: { ...prev.runnerGame.poster, ...patch },
      },
    }));
  };

  const handleSaveAndDownloadPng = async () => {
    if (!canvasRef.current) return;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvasRef.current!.toBlob((b) => resolve(b), 'image/png'),
    );
    if (!blob) return;

    const assetId = `poster-${Date.now()}`;
    const fileName = `poster_${project.studentLastName || 'game'}.png`;
    await saveAssetBlob(project.projectId, assetId, blob, fileName);

    onUpdateProject((prev) => ({
      ...prev,
      assets: [
        {
          assetId,
          fileName,
          mimeType: 'image/png',
          size: blob.size,
          width: 720,
          height: 960,
          purpose: 'poster',
          label: `Афиша: ${prev.runnerGame.poster.title}`,
          createdAt: new Date().toISOString(),
        },
        ...prev.assets.filter((a) => a.purpose !== 'poster'),
      ],
      runnerGame: {
        ...prev.runnerGame,
        poster: { ...prev.runnerGame.poster, savedAssetId: assetId },
      },
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        'Афиша игры сохранена',
        'PNG-постер добавлен в проект и будет включён в ZIP.',
      ),
    }));

    triggerBlobDownload(blob, fileName);
    soundFx.playReward();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B2E35]/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl">
        <div className="px-6 py-4 border-b border-[#DFE9E7] flex items-center justify-between gap-4 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFF6DD] text-[#B87D14] flex items-center justify-center">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Конструктор афиши (Poster Builder)
              </h2>
              <p className="text-xs text-[#667D82]">
                Выбери шаблон, добавь слоган и скачай готовую афишу PNG (она также попадёт в ZIP)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-[#F4F8F7] flex items-center justify-center text-[#667D82] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-5 space-y-4">
            <div>
              <div className="text-xs font-bold text-[#263D45] mb-2">1. Шаблон афиши</div>
              <div className="grid grid-cols-1 gap-2">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updatePoster({ templateId: t.id })}
                    className={`min-h-[42px] px-4 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                      poster.templateId === t.id
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1.5">
                2. Заголовок на афише
              </label>
              <input
                type="text"
                value={poster.title}
                onChange={(e) => updatePoster({ title: e.target.value })}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1.5">
                3. Слоган (призыв к игроку)
              </label>
              <input
                type="text"
                value={poster.slogan}
                onChange={(e) => updatePoster({ slogan: e.target.value })}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
              />
            </div>

            <div>
              <div className="text-xs font-bold text-[#263D45] mb-2">4. Акцентный цвет</div>
              <div className="flex gap-2.5">
                {ACCENTS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updatePoster({ accentColor: c })}
                    style={{ backgroundColor: c }}
                    className={`w-10 h-10 rounded-xl cursor-pointer transition-transform ${
                      poster.accentColor === c
                        ? 'ring-2 ring-offset-2 ring-[#263D45] scale-105'
                        : ''
                    }`}
                    aria-label={`Цвет ${c}`}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveAndDownloadPng()}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>Скачать PNG и сохранить в проект</span>
            </button>

            {savedToast && (
              <div className="text-xs font-bold text-[#168E86] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Афиша скачана и сохранена в ZIP!</span>
              </div>
            )}
          </div>

          <div className="md:col-span-7 flex justify-center">
            <canvas
              ref={canvasRef}
              width={720}
              height={960}
              className="w-full max-w-[360px] h-auto rounded-2xl border border-[#DFE9E7] shadow-lg"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
