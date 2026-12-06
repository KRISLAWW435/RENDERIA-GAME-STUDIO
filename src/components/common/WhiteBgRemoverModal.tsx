import { useEffect, useState } from 'react';
import { Check, Eraser, RotateCcw, Sparkles, X } from 'lucide-react';
import { removeWhiteBackgroundFromFile, type WhiteBgRemovalResult } from '../../utils/whiteBgRemover';
import { soundFx } from '../../utils/soundFx';

interface WhiteBgRemoverModalProps {
  isOpen: boolean;
  sourceFile: File | null;
  title?: string;
  onClose: () => void;
  onApply: (cleanedFile: File, originalFile: File) => void | Promise<void>;
}

export function WhiteBgRemoverModal({
  isOpen,
  sourceFile,
  title = 'Удалить белый фон (локальный резерв)',
  onClose,
  onApply,
}: WhiteBgRemoverModalProps) {
  const [tolerance, setTolerance] = useState(34);
  const [processing, setProcessing] = useState(false);
  const [originalUrl, setOriginalUrl] = useState('');
  const [cleanedUrl, setCleanedUrl] = useState('');
  const [cleanedFile, setCleanedFile] = useState<File | null>(null);
  const [stats, setStats] = useState<WhiteBgRemovalResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !sourceFile) return;
    const url = URL.createObjectURL(sourceFile);
    setOriginalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [isOpen, sourceFile]);

  useEffect(() => {
    if (!isOpen || !sourceFile) return;
    let cancelled = false;
    let currentCleanedUrl = '';

    setProcessing(true);
    setError('');
    removeWhiteBackgroundFromFile(sourceFile, tolerance)
      .then((res) => {
        if (cancelled) {
          URL.revokeObjectURL(res.previewUrl);
          return;
        }
        currentCleanedUrl = res.previewUrl;
        setCleanedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return res.previewUrl;
        });
        setCleanedFile(res.file);
        setStats(res.stats);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Ошибка обработки изображения');
        }
      })
      .finally(() => {
        if (!cancelled) setProcessing(false);
      });

    return () => {
      cancelled = true;
      if (currentCleanedUrl) URL.revokeObjectURL(currentCleanedUrl);
    };
  }, [isOpen, sourceFile, tolerance]);

  useEffect(() => {
    return () => {
      if (cleanedUrl) URL.revokeObjectURL(cleanedUrl);
    };
  }, [cleanedUrl]);

  if (!isOpen || !sourceFile) return null;

  const removedPct = stats && stats.totalPixels > 0
    ? Math.round((stats.removedPixels / stats.totalPixels) * 100)
    : 0;
  const remainingPct = stats && stats.totalPixels > 0
    ? Math.round((stats.remainingOpaquePixels / stats.totalPixels) * 100)
    : 100;
  const mightDamageSubject = remainingPct < 6;

  return (
    <div className="fixed inset-0 z-[90] bg-[#102127]/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-3xl bg-white border border-[#DFE9E7] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#F8FBFA] border-b border-[#DFE9E7] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#9679DD]/15 text-[#6E52B8] flex items-center justify-center">
              <Eraser className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                {title}
              </h3>
              <p className="text-[11px] text-[#667D82]">
                Удаляет только светлый фон от краёв картинки — белые глаза, зубы и блики внутри героя сохраняются.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border border-[#DFE9E7] bg-white flex items-center justify-center text-[#667D82] hover:text-[#263D45] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#667D82]">Исходный файл (сохранится как резерв)</div>
              <div className="aspect-square max-h-64 rounded-2xl border border-[#DFE9E7] bg-white flex items-center justify-center p-3 overflow-hidden">
                {originalUrl && (
                  <img src={originalUrl} alt="Исходник" className="max-h-full w-auto object-contain" />
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#168E86] flex items-center justify-between">
                <span>Результат на прозрачной сетке</span>
                {stats && (
                  <span className="text-[11px] font-semibold text-[#667D82]">
                    Убрано фона: {removedPct}% · Герой: {remainingPct}%
                  </span>
                )}
              </div>
              <div
                className="aspect-square max-h-64 rounded-2xl border-2 border-[#20B5A7]/50 flex items-center justify-center p-3 overflow-hidden relative"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #e5edeb 25%, transparent 25%), linear-gradient(-45deg, #e5edeb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5edeb 75%), linear-gradient(-45deg, transparent 75%, #e5edeb 75%)',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                }}
              >
                {processing && (
                  <div className="px-3 py-1.5 rounded-xl bg-white/90 text-xs font-bold text-[#263D45] shadow">
                    Обрабатываем края...
                  </div>
                )}
                {!processing && cleanedUrl && (
                  <img src={cleanedUrl} alt="Прозрачный результат" className="max-h-full w-auto object-contain" />
                )}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="font-extrabold text-[#263D45]">
                Чувствительность (допуск белого): <span className="text-[#168E86]">{tolerance}</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setTolerance(34);
                }}
                className="text-[11px] font-bold text-[#667D82] hover:text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Сбросить на 34</span>
              </button>
            </div>
            <input
              type="range"
              min={10}
              max={75}
              step={2}
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              className="w-full accent-[#20B5A7]"
            />
            <div className="flex justify-between text-[10px] text-[#667D82]">
              <span>Мягче (сохраняет светлую одежду)</span>
              <span>Сильнее (убирает серые тени по краю)</span>
            </div>
          </div>

          {mightDamageSubject && (
            <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs text-[#9A3412] flex items-start gap-2">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Похоже, высокий допуск задевает самого персонажа. Уменьши ползунок до 20–30, используй PhotoRoom для сложного фона или выбери готового героя студии.
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#667D82] cursor-pointer"
            >
              Отменить (оставить как есть)
            </button>
            <button
              type="button"
              disabled={processing || !cleanedFile}
              onClick={() => {
                if (!cleanedFile || !sourceFile) return;
                soundFx.playSuccess();
                void onApply(cleanedFile, sourceFile);
              }}
              className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs disabled:opacity-45"
            >
              <Check className="w-4 h-4" />
              <span>Применить прозрачный PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
