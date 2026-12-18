import { useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Play,
  Plus,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import {
  LESSON4_PEER_EMOJI_OPTIONS,
  evaluateLesson4PeerPlaytests,
  getLesson4State,
  withLesson4State,
} from '../../../data/lesson4Config';
import type {
  Lesson4PeerEmojiRating,
  Lesson4PeerPlaytestEntry,
  Project,
} from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import {
  DevicePlaytestFrame,
  type PlaytestDeviceMode,
} from '../../game-builder/DevicePlaytestFrame';

interface Lesson4PeerPlaytestStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

function makeEmptyEntry(): Lesson4PeerPlaytestEntry {
  return {
    id: `peer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    testerFullName: '',
    testedAt: new Date().toISOString(),
    launchedFromStart: false,
    level1Comment: '',
    level2Comment: '',
    level3Comment: '',
    emojiRating: undefined,
  };
}

export function Lesson4PeerPlaytestStep({
  project,
  onUpdateProject,
}: Lesson4PeerPlaytestStepProps) {
  const l4 = getLesson4State(project);
  const hasL3 = (project.runnerGame.levels || []).length >= 3;
  const entries = l4.peerPlaytests && l4.peerPlaytests.length > 0
    ? l4.peerPlaytests
    : [];
  const summary = evaluateLesson4PeerPlaytests(l4);

  const [playSession, setPlaySession] = useState<{
    entryId: string;
    device: PlaytestDeviceMode;
    nonce: number;
  } | null>(null);

  const updateEntries = (nextEntries: Lesson4PeerPlaytestEntry[]) => {
    onUpdateProject((prev) => withLesson4State(prev, { peerPlaytests: nextEntries }));
  };

  const handleAddTester = () => {
    soundFx.playClick();
    updateEntries([...entries, makeEmptyEntry()]);
  };

  const handlePatchEntry = (
    id: string,
    patch: Partial<Lesson4PeerPlaytestEntry>,
  ) => {
    const exists = entries.some((e) => e.id === id);
    if (!exists) return;
    updateEntries(
      entries.map((e) => (e.id === id ? { ...e, ...patch, testedAt: new Date().toISOString() } : e)),
    );
  };

  const handleDeleteEntry = (id: string) => {
    soundFx.playClick();
    updateEntries(entries.filter((e) => e.id !== id));
  };

  const handleLaunchGame = (entryId: string, device: PlaytestDeviceMode) => {
    soundFx.playClick();
    handlePatchEntry(entryId, { launchedFromStart: true });
    setPlaySession({ entryId, device, nonce: Date.now() });
  };

  return (
    <div className="space-y-5" data-testid="lesson4-peer-playtest-step">
      {/* Status Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          summary.hasAtLeastOne
            ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
            : 'bg-[#FFFDF4] border-[#F3C54A]/65 text-[#6E5109]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {summary.hasAtLeastOne ? (
            <CheckCircle2 className="w-5 h-5 text-[#20B5A7] shrink-0" />
          ) : (
            <Users className="w-5 h-5 text-[#D97706] shrink-0" />
          )}
          <span className="text-xs sm:text-sm font-extrabold">
            {summary.hasAtLeastOne
              ? `Готово! Собрано отзывов от друзей: ${summary.validEntries}`
              : 'Попроси хотя бы 1 друга сыграть с самого начала и оставить отзыв.'}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold opacity-90">
          <Lock className="w-3.5 h-3.5" />
          <span>Имена друзей НЕ попадают в галерею школы</span>
        </span>
      </div>

      {/* Empty State Prompt */}
      {entries.length === 0 ? (
        <section className="rounded-3xl bg-white border border-dashed border-[#20B5A7]/55 p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF8F6] text-[#168E86] inline-flex items-center justify-center mx-auto">
            <Users className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Пригласи первого тестировщика!
            </h3>
            <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
              Позови одноклассника или друга. Он сыграет с самого начала, а ты запишешь его впечатления по каждому уровню и эмоцию-оценку.
            </p>
          </div>
          <button
            type="button"
            data-testid="lesson4-add-first-tester-btn"
            onClick={handleAddTester}
            className="btn-game btn-game-primary min-h-[48px] px-6 py-2.5 text-sm inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Добавить тестировщика</span>
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {entries.map((entry, idx) => {
            const isValid =
              entry.testerFullName.trim().length >= 2 &&
              Boolean(entry.emojiRating) &&
              Boolean(
                (entry.level1Comment || '').trim() ||
                  (entry.level2Comment || '').trim() ||
                  (entry.level3Comment || '').trim(),
              );
            return (
              <section
                key={entry.id}
                data-testid={`lesson4-peer-card-${idx + 1}`}
                className={`rounded-3xl bg-white border p-5 space-y-4 ${
                  isValid ? 'border-[#20B5A7]/55' : 'border-[#DFE9E7]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#EAF8F6] text-[#116E67] text-xs font-extrabold">
                      Тестировщик #{idx + 1}
                    </span>
                    {isValid && (
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#116E67]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Отзыв заполнен</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteEntry(entry.id)}
                    className="min-h-[34px] px-2.5 rounded-xl border border-[#F28C69]/40 bg-[#FFF2EC] text-[#9B3B1E] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Удалить</span>
                  </button>
                </div>

                {/* Tester Full Name + Launch Buttons */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                  <label className="lg:col-span-6 block space-y-1">
                    <span className="text-xs font-extrabold text-[#355059]">
                      Имя и фамилия тестировщика <span className="text-[#667D82] font-semibold">(только для отчёта учителя)</span>
                    </span>
                    <input
                      type="text"
                      data-testid={`lesson4-peer-name-${idx + 1}`}
                      value={entry.testerFullName}
                      onChange={(e) => handlePatchEntry(entry.id, { testerFullName: e.target.value })}
                      placeholder="Например: Анна Смирнова"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
                    />
                  </label>
                  <div className="lg:col-span-6 flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid={`lesson4-peer-launch-pc-${idx + 1}`}
                      onClick={() => handleLaunchGame(entry.id, 'desktop')}
                      className="flex-1 min-w-[160px] min-h-[42px] px-3.5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#19998D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Запустить игру с начала</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLaunchGame(entry.id, 'phone')}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#263D45] hover:bg-[#1A2C32] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[#4EE1D2]" />
                      <span>Телефон</span>
                    </button>
                  </div>
                </div>

                {/* Per-Level Comments */}
                <div className={`grid grid-cols-1 ${hasL3 ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-3`}>
                  <label className="block space-y-1">
                    <span className="text-xs font-extrabold text-[#355059]">Комментарий: Уровень 1</span>
                    <textarea
                      data-testid={`lesson4-peer-l1-${idx + 1}`}
                      value={entry.level1Comment || ''}
                      onChange={(e) => handlePatchEntry(entry.id, { level1Comment: e.target.value })}
                      placeholder="Что понравилось? Было ли понятно?"
                      rows={2}
                      className="w-full rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] px-3 py-2 text-xs text-[#263D45]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-extrabold text-[#355059]">Комментарий: Уровень 2</span>
                    <textarea
                      data-testid={`lesson4-peer-l2-${idx + 1}`}
                      value={entry.level2Comment || ''}
                      onChange={(e) => handlePatchEntry(entry.id, { level2Comment: e.target.value })}
                      placeholder="Где было интересно, а где сложно?"
                      rows={2}
                      className="w-full rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] px-3 py-2 text-xs text-[#263D45]"
                    />
                  </label>
                  {hasL3 && (
                    <label className="block space-y-1">
                      <span className="text-xs font-extrabold text-[#355059]">Комментарий: Уровень 3 (Босс)</span>
                      <textarea
                        data-testid={`lesson4-peer-l3-${idx + 1}`}
                        value={entry.level3Comment || ''}
                        onChange={(e) => handlePatchEntry(entry.id, { level3Comment: e.target.value })}
                        placeholder="Понравился ли финальный бой?"
                        rows={2}
                        className="w-full rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] px-3 py-2 text-xs text-[#263D45]"
                      />
                    </label>
                  )}
                </div>

                {/* 5-Emoji Rating Picker */}
                <div className="space-y-1.5">
                  <span className="text-xs font-extrabold text-[#355059]">Общая эмоция-оценка от друга</span>
                  <div className="flex flex-wrap gap-2">
                    {LESSON4_PEER_EMOJI_OPTIONS.map((opt) => {
                      const active = entry.emojiRating === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`lesson4-peer-emoji-${idx + 1}-${opt.id}`}
                          onClick={() => {
                            soundFx.playClick();
                            handlePatchEntry(entry.id, { emojiRating: opt.id as Lesson4PeerEmojiRating });
                          }}
                          className={`min-h-[42px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] ring-2 ring-[#20B5A7]/20'
                              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                          }`}
                        >
                          <span className="text-base">{opt.emoji}</span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            );
          })}

          <div className="flex justify-start">
            <button
              type="button"
              data-testid="lesson4-add-more-tester-btn"
              onClick={handleAddTester}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-dashed border-[#20B5A7] bg-[#F4FBF9] hover:bg-[#EAF8F6] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Добавить тестировщика</span>
            </button>
          </div>
        </div>
      )}

      {/* Full-Game Playtest Frame for Peer */}
      {playSession && (
        <DevicePlaytestFrame
          key={`peer-${playSession.entryId}-${playSession.nonce}`}
          project={project}
          activeLevelIndex={0}
          previewTarget="menu"
          initialDevice={playSession.device}
          title={`Тест друга: ${project.runnerGame.startScreen.title || 'Моя игра'}`}
          onClose={() => setPlaySession(null)}
        />
      )}
    </div>
  );
}
