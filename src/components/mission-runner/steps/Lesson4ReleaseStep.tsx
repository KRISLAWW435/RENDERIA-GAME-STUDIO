import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Award,
  CheckCircle2,
  Coins,
  Download,
  FileText,
  Home,
  Info,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  awardLesson4CompletionReward,
  buildLesson4StudentReportHtml,
  buildLesson4StudentReportText,
  evaluateLesson4RewardEligibility,
  getLesson4State,
  loadProjectBlobIdSet,
  runLesson4PreReleaseCheck,
  withLesson4State,
} from '../../../data/lesson4Config';
import { buildSchoolGalleryPackageZip } from '../../../storage/galleryExport';
import { buildStandaloneGameHtml } from '../../../storage/htmlExport';
import { getAssetBlob } from '../../../storage/indexeddb';
import type { Project } from '../../../types/project';
import { getProjectDisplayTitle } from '../../../utils/projectStatus';
import { soundFx } from '../../../utils/soundFx';
import { DevicePlaytestFrame } from '../../game-builder/DevicePlaytestFrame';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';

interface Lesson4ReleaseStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onGoToStepId: (stepId: string) => void;
  onOpenHtmlExport: () => void;
  onExportZip: () => void;
  onOpenPoster?: () => void;
  onOpenCodeLab?: () => void;
  onPlayGame?: () => void;
  onBackToDashboard?: () => void;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Lesson4ReleaseStep({
  project,
  onUpdateProject,
  onGoToStepId,
  onOpenHtmlExport,
  onExportZip,
  onBackToDashboard,
}: Lesson4ReleaseStepProps) {
  const l4 = getLesson4State(project);
  const gameTitle = getProjectDisplayTitle(project);

  const [blobIds, setBlobIds] = useState<Set<string> | undefined>(undefined);
  const [checkingBlobs, setCheckingBlobs] = useState(false);
  const [fullRunOpen, setFullRunOpen] = useState(false);

  const [downloadingHtml, setDownloadingHtml] = useState(false);
  const [htmlError, setHtmlError] = useState<string | null>(null);

  // Gallery Package (Variant B) public form — STRICTLY NO last name or email
  const defaultFirstName = (l4.galleryFirstName || project.studentFirstName || '')
    .trim()
    .split(/\s+/)[0] || '';
  const [galleryFirstName, setGalleryFirstName] = useState(defaultFirstName);
  const [galleryAge, setGalleryAge] = useState(l4.galleryAge || '');
  const [galleryTagline, setGalleryTagline] = useState(
    l4.galleryTagline || '',
  );
  const [exportingGallery, setExportingGallery] = useState(false);
  const [galleryNotice, setGalleryNotice] = useState<string | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);

  const [rewardToast, setRewardToast] = useState<string | null>(null);

  const refreshBlobCheck = useCallback(async () => {
    setCheckingBlobs(true);
    try {
      const ids = await loadProjectBlobIdSet(project.projectId);
      setBlobIds(ids);
      onUpdateProject((prev) =>
        withLesson4State(prev, { releaseCheckedAt: new Date().toISOString() }),
      );
    } finally {
      setCheckingBlobs(false);
    }
  }, [project.projectId, onUpdateProject]);

  useEffect(() => {
    void refreshBlobCheck();
  }, [refreshBlobCheck]);

  // Load poster thumbnail for gallery card preview
  useEffect(() => {
    const assetId = project.runnerGame.poster?.savedAssetId;
    if (!assetId) {
      setPosterPreviewUrl(null);
      return;
    }
    let alive = true;
    let objUrl: string | null = null;
    void (async () => {
      try {
        const rec = await getAssetBlob(project.projectId, assetId);
        if (!alive || !rec?.blob) return;
        objUrl = URL.createObjectURL(rec.blob);
        setPosterPreviewUrl(objUrl);
      } catch {
        // Ignore preview error
      }
    })();
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [project.projectId, project.runnerGame.poster?.savedAssetId]);

  const report = useMemo(
    () => runLesson4PreReleaseCheck(project, blobIds),
    [project, blobIds],
  );

  const eligibility = useMemo(
    () => evaluateLesson4RewardEligibility(project),
    [project],
  );

  const handleDownloadStandaloneHtml = async () => {
    setHtmlError(null);
    setDownloadingHtml(true);
    try {
      const res = await buildStandaloneGameHtml(project);
      const blob = new Blob([res.html], { type: 'text/html;charset=utf-8' });
      downloadBlob(blob, res.fileName);
      const now = new Date().toISOString();
      onUpdateProject((prev) => ({
        ...withLesson4State(prev, { htmlPreviewChecked: true }),
        lastHtmlExportAt: now,
      }));
      soundFx.playSuccess();
    } catch {
      setHtmlError('Не удалось собрать HTML-файл. Попробуй открыть расширенный экспорт ниже.');
    } finally {
      setDownloadingHtml(false);
    }
  };

  const handleExportGalleryPack = async () => {
    setGalleryError(null);
    setGalleryNotice(null);
    const cleanFirst = galleryFirstName.trim().split(/\s+/)[0] || '';
    if (!cleanFirst) {
      setGalleryError('Укажи имя (только имя, без фамилии) для подписи карточки в галерее.');
      return;
    }
    setExportingGallery(true);
    try {
      const res = await buildSchoolGalleryPackageZip(project, {
        firstName: cleanFirst,
        age: galleryAge.trim(),
        gameTitle,
        tagline: galleryTagline.trim(),
      });
      downloadBlob(res.blob, res.fileName);
      const now = new Date().toISOString();
      onUpdateProject((prev) =>
        withLesson4State(prev, {
          galleryFirstName: cleanFirst,
          galleryAge: galleryAge.trim(),
          galleryTagline: galleryTagline.trim(),
          galleryExportedAt: now,
        }),
      );
      setGalleryNotice(
        `Архив ${res.fileName} скачан! Внутри: game.html, ${res.hasPoster ? 'poster, ' : ''}card.json и README.txt для учителя.`,
      );
      soundFx.playSuccess();
    } catch {
      setGalleryError('Не удалось собрать пакет для галереи. Попробуй ещё раз.');
    } finally {
      setExportingGallery(false);
    }
  };

  const handleClaimReward = () => {
    onUpdateProject((prev) => {
      const res = awardLesson4CompletionReward(prev);
      if (res.awardedNow && res.bonusAwardedNow) {
        setRewardToast('Ура! Начислено +20 киберонов (15 за Урок 4 + 5 бонус за Уровень 3 с боссом)!');
      } else if (res.awardedNow) {
        setRewardToast('Ура! Начислено +15 киберонов за выпуск собственной игры!');
      } else if (res.bonusAwardedNow) {
        setRewardToast('Начислено +5 бонусных киберонов за Уровень 3 с боссом!');
      }
      return res.project;
    });
    soundFx.playSuccess();
  };

  const handleDownloadReportHtml = () => {
    const html = buildLesson4StudentReportHtml(project);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    downloadBlob(blob, `student-report-${project.projectId.slice(0, 6)}.html`);
    soundFx.playSuccess();
  };

  const handleDownloadReportTxt = () => {
    const txt = buildLesson4StudentReportText(project);
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `student-report-${project.projectId.slice(0, 6)}.txt`);
    soundFx.playSuccess();
  };

  return (
    <div className="space-y-5" data-testid="lesson4-release-step">
      {/* 1. Pre-Release Check */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-extrabold text-lg text-[#263D45]">
              1. Проверка готовности перед выпуском
            </h3>
            <p className="text-xs text-[#5B737B]">
              Если что-то не отмечено, нажми кнопку рядом — сразу попадёшь на нужный шаг.
            </p>
          </div>
          <button
            type="button"
            disabled={checkingBlobs}
            onClick={() => void refreshBlobCheck()}
            className="min-h-[38px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingBlobs ? 'animate-spin' : ''}`} />
            <span>Проверить файлы</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {report.items.map((item) => {
            const isOk = item.status === 'ok';
            const isErr = item.status === 'error';
            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-3 flex items-start justify-between gap-2 ${
                  isErr
                    ? 'bg-[#FFF2EC] border-[#F28C69]/60'
                    : isOk
                      ? 'bg-[#F4FBF9] border-[#20B5A7]/35'
                      : 'bg-[#F8FBFA] border-[#DFE9E7]'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {isErr ? (
                    <AlertCircle className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
                  ) : isOk ? (
                    <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-4 h-4 text-[#667D82] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#263D45]">{item.label}</div>
                    <div className="text-[11px] text-[#5B737B] leading-snug">{item.detail}</div>
                  </div>
                </div>
                {item.fixStepId && isErr && (
                  <button
                    type="button"
                    onClick={() => onGoToStepId(item.fixStepId!)}
                    className="shrink-0 min-h-[30px] px-2.5 rounded-lg bg-white border border-[#F28C69] text-[11px] font-bold text-[#9B3B1E] cursor-pointer"
                  >
                    Исправить
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Standalone HTML & Backup ZIP Downloads */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-release-stage-download"
        unlocked={report.allRequiredOk || eligibility.exportReady}
        completed={Boolean(project.lastHtmlExportAt || l4.htmlPreviewChecked)}
        lockHint="Сначала исправь все обязательные пункты проверки выше — тогда откроется скачивание игры!"
      >
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-extrabold text-lg text-[#263D45]">
              2. Скачай готовую игру и проверь на телефоне
            </h3>
            <p className="text-xs text-[#5B737B]">
              В HTML-игру уже встроены авто-масштаб, просьба повернуть телефон, сенсорные кнопки, подсказка «Как играть» и выход из полного экрана.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setFullRunOpen(true);
            }}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#263D45] hover:bg-[#1A2C32] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-[#4EE1D2]" />
            <span>Превью ПК / Телефон</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            data-testid="lesson4-download-html-btn"
            disabled={downloadingHtml}
            onClick={() => void handleDownloadStandaloneHtml()}
            className="btn-game btn-game-primary min-h-[46px] px-5 py-2 text-xs sm:text-sm inline-flex items-center gap-2 disabled:opacity-50"
          >
            {downloadingHtml ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Скачать HTML-игру</span>
          </button>
          <button
            type="button"
            onClick={onOpenHtmlExport}
            className="min-h-[46px] px-4 py-2 rounded-xl border border-[#20B5A7]/45 bg-[#EAF8F6] hover:bg-[#D8F2EE] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Rocket className="w-4 h-4" />
            <span>Окно HTML-экспорта</span>
          </button>
          <button
            type="button"
            onClick={onExportZip}
            className="min-h-[46px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF1F0] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Archive className="w-4 h-4 text-[#168E86]" />
            <span>Резервный ZIP проекта</span>
          </button>
        </div>

        {htmlError && (
          <p className="text-xs font-bold text-[#9B3B1E] bg-[#FFF2EC] border border-[#F28C69]/50 rounded-xl px-3 py-2">
            {htmlError}
          </p>
        )}
      </section>
      </Lesson3SequentialStage>

      {/* 3. School Gallery Package Exporter (Variant B — Privacy Safe!) */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-release-stage-gallery"
        unlocked={report.allRequiredOk || eligibility.exportReady}
        completed={Boolean(l4.galleryExportedAt)}
        lockHint="Сначала заверши обязательную проверку выше — тогда откроется пакет для галереи школы!"
      >
      <section
        data-testid="lesson4-gallery-export-section"
        className="rounded-3xl bg-gradient-to-br from-[#F4FBF9] via-white to-[#FAF9FE] border border-[#20B5A7]/45 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#116E67]">
              <ShieldCheck className="w-4 h-4 text-[#20B5A7]" />
              <span>Безопасный пакет для отдельного сайта галереи школы</span>
            </div>
            <h3 className="font-display font-extrabold text-lg text-[#263D45]">
              3. Архив для цифровой галереи сайта (ZIP)
            </h3>
            <p className="text-xs text-[#4C656C] max-w-2xl">
              В один архив соберутся все готовые материалы для публикации на сайте цифровой галереи: <strong>game.html</strong> (игра целиком со всеми уровнями, героем, звуком и настройками экранов), загруженная <strong>афиша 4:3</strong>, <strong>card.json</strong> и <strong>README.txt</strong> для учителя. Без фамилии, почты, личных ответов и имён тестировщиков!
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] text-[11px] font-bold text-[#5B737B]">
            <Lock className="w-3.5 h-3.5" />
            <span>Только имя и возраст</span>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-extrabold text-[#355059]">
                  Только имя автора (без фамилии)
                </span>
                <input
                  type="text"
                  data-testid="lesson4-gallery-firstname-input"
                  value={galleryFirstName}
                  onChange={(e) => setGalleryFirstName(e.target.value)}
                  placeholder="Например: София"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFE9E7] bg-white text-sm text-[#263D45]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-extrabold text-[#355059]">Возраст</span>
                <input
                  type="text"
                  data-testid="lesson4-gallery-age-input"
                  value={galleryAge}
                  onChange={(e) => setGalleryAge(e.target.value)}
                  placeholder="Например: 10 лет"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFE9E7] bg-white text-sm text-[#263D45]"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-extrabold text-[#355059]">
                Короткий слоган для карточки
              </span>
              <input
                type="text"
                data-testid="lesson4-gallery-tagline-input"
                value={galleryTagline}
                onChange={(e) => setGalleryTagline(e.target.value)}
                placeholder="Например: Прыгай выше облаков и победи босса!"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFE9E7] bg-white text-sm text-[#263D45]"
              />
            </label>

            <button
              type="button"
              data-testid="lesson4-export-gallery-pack-btn"
              disabled={exportingGallery}
              onClick={() => void handleExportGalleryPack()}
              className="btn-game btn-game-primary min-h-[46px] px-5 py-2 text-xs sm:text-sm inline-flex items-center gap-2 disabled:opacity-50"
            >
              {exportingGallery ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Archive className="w-4 h-4" />
              )}
              <span>Скачать пакет для галереи школы (ZIP)</span>
            </button>

            {galleryError && (
              <p className="text-xs font-bold text-[#9B3B1E] bg-[#FFF2EC] border border-[#F28C69]/50 rounded-xl px-3 py-2">
                {galleryError}
              </p>
            )}
            {galleryNotice && (
              <p className="text-xs font-bold text-[#116E67] bg-[#EAF8F6] border border-[#20B5A7]/45 rounded-xl px-3 py-2">
                {galleryNotice}
              </p>
            )}
          </div>

          {/* Public Card Preview */}
          <div className="lg:col-span-5 rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden shadow-sm">
            <div className="aspect-[4/3] bg-[#16272E] flex items-center justify-center overflow-hidden">
              {posterPreviewUrl ? (
                <img
                  src={posterPreviewUrl}
                  alt={`Афиша: ${gameTitle}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs font-bold text-white/60 px-4 text-center">
                  Афиша не загружена (добавить можно на Шаге 5)
                </span>
              )}
            </div>
            <div className="p-3.5 space-y-1.5">
              <div className="font-display font-extrabold text-sm text-[#263D45] truncate">
                {gameTitle}
              </div>
              {galleryTagline && (
                <div className="text-xs text-[#4C656C] line-clamp-2">{galleryTagline}</div>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-bold text-[#667D82]">
                  {galleryFirstName.trim().split(/\s+/)[0] || 'Имя'}
                  {galleryAge.trim() ? ` · ${galleryAge.trim()}` : ''}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#20B5A7] text-white text-[11px] font-extrabold">
                  <Play className="w-3 h-3 fill-current" />
                  <span>Поиграть</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
      </Lesson3SequentialStage>

      {/* 4. Reward Claim (15 base + up to +5 L3 Boss Bonus = 20!) & Student Report */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-release-stage-reward"
        unlocked={eligibility.eligible || eligibility.alreadyClaimed}
        completed={eligibility.alreadyClaimed}
        lockHint="Сначала скачай HTML-игру или пакет для галереи — тогда откроются награда и отчёт ученика!"
      >
      <section className="rounded-3xl bg-gradient-to-br from-[#FFFDF4] via-white to-[#EAF8F6] border border-[#F3C54A]/70 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF3C4] border border-[#F3C54A] flex items-center justify-center shrink-0">
              <Award className="w-6 h-6 text-[#B77900]" />
            </div>
            <div>
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                4. Награда и итоговый отчёт ученика
              </h3>
              <p className="text-xs text-[#4C656C]">
                15 киберонов за выпуск игры
                {eligibility.level3BonusEligible
                  ? ' + 5 бонусных киберонов за Уровень 3 с боссом = итого 20!'
                  : ' (создай и отметь Уровень 3 с боссом, чтобы получить +5 бонуса).'}
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#F3C54A]/70 text-xs font-extrabold text-[#6E5109]">
            <Coins className="w-4 h-4 text-[#D97706]" />
            <span>Баланс: {project.coins.balance}</span>
          </div>
        </div>

        {rewardToast && (
          <div className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/50 p-3 flex items-center gap-2 text-xs font-extrabold text-[#116E67]">
            <Sparkles className="w-4 h-4 text-[#20B5A7] shrink-0" />
            <span>{rewardToast}</span>
          </div>
        )}

        {!eligibility.eligible && !eligibility.alreadyClaimed && (
          <div className="rounded-2xl bg-[#FFF9E8] border border-[#F3C54A]/65 p-3 text-xs text-[#6E5109] space-y-1">
            <div className="font-extrabold">Чтобы забрать награду, осталось:</div>
            <ul className="list-disc pl-5 space-y-0.5">
              {eligibility.missing.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            data-testid="lesson4-claim-reward-btn"
            disabled={!eligibility.eligible && !eligibility.alreadyClaimed}
            onClick={handleClaimReward}
            className="btn-game btn-game-primary min-h-[48px] px-6 py-2.5 text-sm inline-flex items-center gap-2 disabled:opacity-45"
          >
            <Coins className="w-4 h-4" />
            <span>
              {eligibility.alreadyClaimed
                ? eligibility.level3BonusEligible && !eligibility.level3BonusClaimed
                  ? 'Забрать бонус +5 киберонов'
                  : 'Награда получена ✓'
                : eligibility.level3BonusEligible
                  ? 'Забрать 20 киберонов (15 + 5)'
                  : 'Забрать 15 киберонов'}
            </span>
          </button>

          <button
            type="button"
            data-testid="lesson4-download-report-html-btn"
            onClick={handleDownloadReportHtml}
            className="min-h-[48px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F8FBFA] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#168E86]" />
            <span>Отчёт ученика (.html)</span>
          </button>

          <button
            type="button"
            data-testid="lesson4-download-report-txt-btn"
            onClick={handleDownloadReportTxt}
            className="min-h-[48px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F8FBFA] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#5B737B]" />
            <span>Отчёт (.txt)</span>
          </button>

          {onBackToDashboard && eligibility.alreadyClaimed && (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="min-h-[48px] px-4 py-2 rounded-xl border border-[#20B5A7]/45 bg-[#EAF8F6] hover:bg-[#D8F2EE] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>В студию</span>
            </button>
          )}
        </div>
      </section>
      </Lesson3SequentialStage>

      {/* Full-Game Device Preview */}
      {fullRunOpen && (
        <DevicePlaytestFrame
          project={project}
          activeLevelIndex={0}
          previewTarget="menu"
          initialDevice="phone"
          title={`Финальное превью: ${gameTitle}`}
          onClose={() => setFullRunOpen(false)}
        />
      )}
    </div>
  );
}
