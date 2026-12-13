import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  db,
  DEFAULT_SETTINGS,
  exportDatabaseBackup,
  importDatabaseBackup
} from '../db/database';
import { resetToSeed } from '../db/seed';
import { buildCoachReport } from '../domain/coachExport';
import { formatDateRu, formatEntrySummary, getTodayIso } from '../domain/repsAndE1rm';
import {
  createId,
  MAX_BACKUP_BYTES,
  parseBackupJson,
  type Exercise,
  type LoadType,
  type WorkoutDay,
  type WorkoutLog
} from '../domain/types';

interface SettingsPageProps {
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

type SubSection = 'program' | 'archive' | 'data';

export function SettingsPage({ onNotify }: SettingsPageProps) {
  const days = useLiveQuery(() => db.workoutDays.orderBy('order').toArray(), []);
  const exercises = useLiveQuery(() => db.exercises.orderBy('order').toArray(), []);
  const logs = useLiveQuery(() => db.workoutLogs.orderBy('date').reverse().toArray(), []);
  const measurements = useLiveQuery(
    () => db.bodyMeasurements.orderBy('date').reverse().toArray(),
    []
  );
  const settings = useLiveQuery(() => db.settings.get('singleton'), []);
  const activeSettings = settings ?? DEFAULT_SETTINGS;

  const [section, setSection] = useState<SubSection>('program');
  const [expandedDayId, setExpandedDayId] = useState<string | null>('day_wed');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // Day modal state
  const [editingDay, setEditingDay] = useState<WorkoutDay | null>(null);
  const [isNewDay, setIsNewDay] = useState(false);

  // Exercise modal state
  const [editingEx, setEditingEx] = useState<Exercise | null>(null);
  const [isNewEx, setIsNewEx] = useState(false);
  const [exGoalDraft, setExGoalDraft] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- Day CRUD ---
  function openNewDayModal() {
    const order = days ? days.length : 0;
    setEditingDay({
      id: createId('day'),
      name: '',
      shortLabel: '',
      subtitle: '',
      order,
      dayNote: ''
    });
    setIsNewDay(true);
  }

  function openEditDayModal(day: WorkoutDay) {
    setEditingDay({ ...day });
    setIsNewDay(false);
  }

  async function saveDayModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDay) return;
    if (!editingDay.name.trim() || !editingDay.shortLabel.trim()) {
      onNotify('Заполни метку и название дня', 'error');
      return;
    }
    await db.workoutDays.put({
      ...editingDay,
      name: editingDay.name.trim(),
      shortLabel: editingDay.shortLabel.trim().slice(0, 12),
      subtitle: editingDay.subtitle.trim(),
      dayNote: editingDay.dayNote.trim()
    });
    setEditingDay(null);
    onNotify(isNewDay ? 'День добавлен' : 'День обновлён');
  }

  async function moveDay(index: number, delta: -1 | 1) {
    if (!days) return;
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= days.length) return;
    const current = days[index];
    const target = days[targetIndex];
    await db.transaction('rw', db.workoutDays, async () => {
      await db.workoutDays.update(current.id, { order: target.order });
      await db.workoutDays.update(target.id, { order: current.order });
    });
  }

  async function deleteDay(day: WorkoutDay) {
    if (!window.confirm(`Удалить «${day.name}» и его упражнения? (Архив сохранится.)`)) {
      return;
    }
    await db.transaction('rw', [db.workoutDays, db.exercises], async () => {
      await db.exercises.where('dayId').equals(day.id).delete();
      await db.workoutDays.delete(day.id);
    });
    onNotify('День удалён');
  }

  // --- Exercise CRUD ---
  function openNewExModal(dayId: string) {
    const dayExs = (exercises ?? []).filter((e) => e.dayId === dayId);
    setEditingEx({
      id: createId('ex'),
      dayId,
      name: '',
      order: dayExs.length,
      loadType: 'standard',
      restHint: '2 мин',
      techniqueCue: '',
      nextWorkoutNote: ''
    });
    setExGoalDraft('');
    setIsNewEx(true);
  }

  function openEditExModal(ex: Exercise) {
    setEditingEx({ ...ex });
    setExGoalDraft(ex.goalWeightKg !== undefined ? String(ex.goalWeightKg) : '');
    setIsNewEx(false);
  }

  async function saveExModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEx) return;
    if (!editingEx.name.trim()) {
      onNotify('Укажи название упражнения', 'error');
      return;
    }

    let goalWeightKg: number | undefined;
    const cleanedGoal = exGoalDraft.replace(',', '.').trim();
    if (cleanedGoal !== '') {
      const parsed = Number.parseFloat(cleanedGoal);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
        onNotify('Некорректный вес цели', 'error');
        return;
      }
      goalWeightKg = Math.round(parsed * 10) / 10;
    }

    await db.exercises.put({
      ...editingEx,
      name: editingEx.name.trim(),
      restHint: editingEx.restHint.trim(),
      goalWeightKg,
      techniqueCue: editingEx.techniqueCue.trim(),
      nextWorkoutNote: editingEx.nextWorkoutNote.trim()
    });
    setEditingEx(null);
    onNotify(isNewEx ? 'Упражнение добавлено' : 'Упражнение обновлено');
  }

  async function moveExercise(dayExs: Exercise[], index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= dayExs.length) return;
    const current = dayExs[index];
    const target = dayExs[targetIndex];
    await db.transaction('rw', db.exercises, async () => {
      await db.exercises.update(current.id, { order: target.order });
      await db.exercises.update(target.id, { order: current.order });
    });
  }

  async function deleteExercise(ex: Exercise) {
    if (!window.confirm(`Удалить «${ex.name}»?`)) return;
    await db.exercises.delete(ex.id);
    onNotify('Упражнение удалено');
  }

  // --- Archive actions ---
  async function copyLogReport(log: WorkoutLog) {
    const report = buildCoachReport(log, {
      e1rmIncludeRir: activeSettings.e1rmIncludeRir,
      latestMeasurement: activeSettings.includeBodyInExport ? measurements?.[0] : null,
      previousMeasurement: activeSettings.includeBodyInExport ? measurements?.[1] : null
    });
    try {
      await navigator.clipboard.writeText(report);
      onNotify(`Отчёт за ${formatDateRu(log.date)} скопирован`);
    } catch {
      onNotify('Не удалось скопировать', 'error');
    }
  }

  async function deleteLog(log: WorkoutLog) {
    if (!window.confirm(`Удалить «${log.dayName}» от ${formatDateRu(log.date)}?`)) {
      return;
    }
    await db.workoutLogs.delete(log.id);
    onNotify('Запись удалена');
  }

  // --- Backup & Settings ---
  async function handleExportJson() {
    const payload = await exportDatabaseBackup();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gym-notes-backup-${getTodayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('JSON-бэкап скачан');
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_BACKUP_BYTES) {
      onNotify('Файл больше 2 МБ', 'error');
      return;
    }

    const raw = await file.text();
    const parsed = parseBackupJson(raw);
    if (!parsed.ok) {
      onNotify(parsed.error, 'error');
      return;
    }

    const summary = `Дней: ${parsed.data.workoutDays.length}, упр.: ${parsed.data.exercises.length}, логов: ${parsed.data.workoutLogs.length}, замеров: ${parsed.data.bodyMeasurements.length}`;
    if (!window.confirm(`Заменить текущую базу бэкапом?\n${summary}`)) {
      return;
    }

    await importDatabaseBackup(parsed.data);
    onNotify('Бэкап восстановлен');
  }

  async function handleResetToSeed() {
    if (
      !window.confirm(
        'Сбросить базу к стартовой программе (13.12.2026)? Все добавленные логи и замеры будут удалены.'
      )
    ) {
      return;
    }
    await resetToSeed();
    onNotify('База сброшена');
  }

  return (
    <div className="mx-auto max-w-lg px-3.5 pt-3 pb-28">
      <header className="mb-3">
        <h1 className="text-lg font-bold tracking-tight text-zinc-100">План</h1>
      </header>

      {/* Sub-navigation */}
      <div className="mb-3.5 grid grid-cols-3 gap-1 rounded-2xl border border-[#26262A] bg-[#161618] p-1">
        {(
          [
            { id: 'program', label: 'Программа' },
            { id: 'archive', label: `Архив (${logs?.length ?? 0})` },
            { id: 'data', label: 'Данные' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`min-h-[36px] rounded-xl text-xs font-semibold transition ${
              section === tab.id
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SECTION 1: PROGRAM EDITOR */}
      {section === 'program' && (
        <div className="space-y-2.5">
          {(days ?? []).map((day, dayIdx) => {
            const dayExs = (exercises ?? [])
              .filter((e) => e.dayId === day.id)
              .sort((a, b) => a.order - b.order);
            const expanded = expandedDayId === day.id;

            return (
              <div
                key={day.id}
                className="overflow-hidden rounded-2xl border border-[#26262A] bg-[#161618]"
              >
                <div className="flex items-center justify-between gap-2 p-3">
                  <button
                    type="button"
                    onClick={() => setExpandedDayId(expanded ? null : day.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="rounded-lg bg-emerald-500/15 px-2 py-1 text-xs font-bold text-emerald-300">
                      {day.shortLabel}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-zinc-100">
                        {day.name}
                      </div>
                      <div className="text-[11px] text-zinc-500">{dayExs.length} упр.</div>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => moveDay(dayIdx, -1)}
                      disabled={dayIdx === 0}
                      className="rounded-lg p-1.5 text-zinc-400 disabled:opacity-25"
                      aria-label="Вверх"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveDay(dayIdx, 1)}
                      disabled={dayIdx === (days?.length ?? 0) - 1}
                      className="rounded-lg p-1.5 text-zinc-400 disabled:opacity-25"
                      aria-label="Вниз"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditDayModal(day)}
                      className="rounded-lg p-1.5 text-zinc-400 hover:text-emerald-300"
                      aria-label="Редактировать"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDay(day)}
                      className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-400"
                      aria-label="Удалить"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedDayId(expanded ? null : day.id)}
                      className="rounded-lg p-1.5 text-zinc-500"
                    >
                      {expanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="space-y-1.5 border-t border-[#26262A] bg-[#101012] p-2.5">
                    {dayExs.map((ex, exIdx) => (
                      <div
                        key={ex.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#26262A] bg-[#161618] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-zinc-100">
                            {exIdx + 1}. {ex.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] text-zinc-500">
                            <span>
                              {ex.loadType === 'standard'
                                ? 'кг'
                                : ex.loadType === 'added'
                                  ? '+вес'
                                  : 'резинка'}
                            </span>
                            {ex.restHint && <span>· {ex.restHint}</span>}
                            {ex.goalWeightKg !== undefined && (
                              <span className="text-amber-400/90">
                                · Цель {ex.goalWeightKg} кг
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => moveExercise(dayExs, exIdx, -1)}
                            disabled={exIdx === 0}
                            className="rounded-lg p-1.5 text-zinc-400 disabled:opacity-25"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveExercise(dayExs, exIdx, 1)}
                            disabled={exIdx === dayExs.length - 1}
                            className="rounded-lg p-1.5 text-zinc-400 disabled:opacity-25"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditExModal(ex)}
                            className="rounded-lg p-1.5 text-zinc-400 hover:text-emerald-300"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteExercise(ex)}
                            className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => openNewExModal(day.id)}
                      className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#323238] text-xs font-semibold text-emerald-400 hover:border-emerald-500/40 hover:bg-emerald-500/5"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Упражнение</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={openNewDayModal}
            className="flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-dashed border-emerald-500/40 bg-emerald-500/[0.06] text-sm font-semibold text-emerald-300"
          >
            <Plus className="h-4 w-4" />
            <span>Добавить день</span>
          </button>
        </div>
      )}

      {/* SECTION 2: WORKOUT ARCHIVE */}
      {section === 'archive' && (
        <div className="space-y-2">
          {(logs ?? []).length === 0 ? (
            <div className="rounded-2xl border border-[#26262A] bg-[#161618] p-6 text-center text-xs text-zinc-500">
              Архив пуст
            </div>
          ) : (
            (logs ?? []).map((log) => {
              const expanded = expandedLogId === log.id;
              return (
                <div
                  key={log.id}
                  className="overflow-hidden rounded-2xl border border-[#26262A] bg-[#161618]"
                >
                  <div className="flex items-center justify-between gap-2 p-3">
                    <button
                      type="button"
                      onClick={() => setExpandedLogId(expanded ? null : log.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold tabular-nums text-emerald-400">
                          {formatDateRu(log.date)}
                        </span>
                        {log.isDeload && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                            DELOAD
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-sm font-semibold text-zinc-100">
                        {log.dayName}
                      </div>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => copyLogReport(log)}
                        className="flex items-center gap-1 rounded-xl border border-[#2C2C32] bg-[#101012] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Отчёт</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteLog(log)}
                        className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-400"
                        aria-label="Удалить тренировку"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="space-y-2 border-t border-[#26262A] bg-[#101012] px-3.5 py-3 text-xs">
                      {log.jointFeelNote && (
                        <div className="rounded-xl border border-[#26262A] bg-[#161618] px-2.5 py-2 text-zinc-300">
                          {log.jointFeelNote}
                        </div>
                      )}
                      {log.entries.map((entry, idx) => (
                        <div
                          key={`${entry.exerciseId}_${idx}`}
                          className="border-b border-[#222226] pb-2 last:border-0 last:pb-0"
                        >
                          <div className="font-semibold text-zinc-200">{entry.exerciseName}</div>
                          <div className="tabular-nums text-zinc-400">
                            {formatEntrySummary(entry)}
                          </div>
                          {entry.newNextNote && (
                            <div className="mt-0.5 text-amber-200/80">→ {entry.newNextNote}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SECTION 3: SETTINGS & JSON BACKUP */}
      {section === 'data' && (
        <div className="space-y-3">
          {/* Preferences */}
          <div className="space-y-3 rounded-2xl border border-[#26262A] bg-[#161618] p-4">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-sm font-medium text-zinc-100">
                Учитывать RIR в 1ПМ
              </span>
              <input
                type="checkbox"
                checked={activeSettings.e1rmIncludeRir}
                onChange={() =>
                  db.settings.put({
                    ...activeSettings,
                    e1rmIncludeRir: !activeSettings.e1rmIncludeRir
                  })
                }
                className="h-5 w-5 accent-emerald-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#26262A] pt-3">
              <span className="text-sm font-medium text-zinc-100">
                Замеры тела в отчёте
              </span>
              <input
                type="checkbox"
                checked={activeSettings.includeBodyInExport}
                onChange={() =>
                  db.settings.put({
                    ...activeSettings,
                    includeBodyInExport: !activeSettings.includeBodyInExport
                  })
                }
                className="h-5 w-5 accent-emerald-500"
              />
            </label>
          </div>

          {/* JSON Backup */}
          <div className="space-y-2.5 rounded-2xl border border-[#26262A] bg-[#161618] p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Бэкап JSON
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-zinc-950"
              >
                <Download className="h-4 w-4" />
                <span>Экспорт</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#2C2C32] bg-[#101012] px-3 text-xs font-semibold text-zinc-200"
              >
                <Upload className="h-4 w-4" />
                <span>Импорт</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>

          {/* Danger Zone */}
          <div className="rounded-2xl border border-rose-500/25 bg-rose-950/15 p-4">
            <button
              type="button"
              onClick={handleResetToSeed}
              className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-xl border border-rose-500/35 px-3.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Сбросить базу к стартовой программе</span>
            </button>
          </div>
        </div>
      )}

      {/* DAY EDIT MODAL */}
      {editingDay && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
          <form
            onSubmit={saveDayModal}
            className="w-full max-w-lg rounded-3xl border border-[#2C2C32] bg-[#161618] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-100">
                {isNewDay ? 'Новый день' : 'Редактировать день'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="rounded-lg p-1.5 text-zinc-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-1">
                  <span className="mb-1 block text-xs text-zinc-400">Метка</span>
                  <input
                    type="text"
                    value={editingDay.shortLabel}
                    onChange={(e) =>
                      setEditingDay({ ...editingDay, shortLabel: e.target.value })
                    }
                    placeholder="Пн"
                    className="w-full min-h-[40px] rounded-xl border border-[#2C2C32] bg-[#101012] px-3 text-sm text-zinc-100"
                  />
                </label>
                <label className="col-span-2">
                  <span className="mb-1 block text-xs text-zinc-400">Название</span>
                  <input
                    type="text"
                    value={editingDay.name}
                    onChange={(e) => setEditingDay({ ...editingDay, name: e.target.value })}
                    placeholder="Понедельник — Верх"
                    className="w-full min-h-[40px] rounded-xl border border-[#2C2C32] bg-[#101012] px-3 text-sm text-zinc-100"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs text-zinc-400">Мышечные группы</span>
                <input
                  type="text"
                  value={editingDay.subtitle}
                  onChange={(e) => setEditingDay({ ...editingDay, subtitle: e.target.value })}
                  placeholder="Грудь + Трицепс"
                  className="w-full min-h-[40px] rounded-xl border border-[#2C2C32] bg-[#101012] px-3 text-sm text-zinc-100"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-zinc-400">Заметка на день</span>
                <textarea
                  rows={3}
                  value={editingDay.dayNote}
                  onChange={(e) => setEditingDay({ ...editingDay, dayNote: e.target.value })}
                  className="w-full rounded-xl border border-[#2C2C32] bg-[#101012] p-3 text-sm text-zinc-100"
                />
              </label>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="min-h-[46px] rounded-xl border border-zinc-700 px-4 text-sm text-zinc-300"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-xl bg-emerald-500 text-sm font-bold text-zinc-950"
              >
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EXERCISE EDIT MODAL */}
      {editingEx && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
          <form
            onSubmit={saveExModal}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#2C2C32] bg-[#161618] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-100">
                {isNewEx ? 'Новое упражнение' : 'Редактировать'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingEx(null)}
                className="rounded-lg p-1.5 text-zinc-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="block">
                <span className="mb-1 block text-xs text-zinc-400">Название</span>
                <input
                  type="text"
                  value={editingEx.name}
                  onChange={(e) => setEditingEx({ ...editingEx, name: e.target.value })}
                  placeholder="Жим штанги лёжа"
                  className="w-full min-h-[40px] rounded-xl border border-[#2C2C32] bg-[#101012] px-3 text-sm text-zinc-100"
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-1">
                  <span className="mb-1 block text-xs text-zinc-400">Нагрузка</span>
                  <select
                    value={editingEx.loadType}
                    onChange={(e) =>
                      setEditingEx({ ...editingEx, loadType: e.target.value as LoadType })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-[#2C2C32] bg-[#101012] px-2 text-xs text-zinc-100"
                  >
                    <option value="standard">Вес (кг)</option>
                    <option value="added">+Доп. вес</option>
                    <option value="band">Резинка</option>
                  </select>
                </label>

                <label className="col-span-1">
                  <span className="mb-1 block text-xs text-zinc-400">Отдых</span>
                  <input
                    type="text"
                    value={editingEx.restHint}
                    onChange={(e) => setEditingEx({ ...editingEx, restHint: e.target.value })}
                    placeholder="2–3 мин"
                    className="w-full min-h-[40px] rounded-xl border border-[#2C2C32] bg-[#101012] px-2.5 text-xs text-zinc-100"
                  />
                </label>

                <label className="col-span-1">
                  <span className="mb-1 block text-xs text-zinc-400">Цель (кг)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={exGoalDraft}
                    onChange={(e) => setExGoalDraft(e.target.value)}
                    placeholder="90"
                    className="w-full min-h-[40px] rounded-xl border border-[#2C2C32] bg-[#101012] px-2.5 text-xs tabular-nums text-zinc-100"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs text-amber-300">Заметка на след. раз</span>
                <textarea
                  rows={2}
                  value={editingEx.nextWorkoutNote}
                  onChange={(e) =>
                    setEditingEx({ ...editingEx, nextWorkoutNote: e.target.value })
                  }
                  placeholder="Вес, повторы, фокус..."
                  className="w-full rounded-xl border border-amber-500/30 bg-[#101012] p-2.5 text-sm text-zinc-100"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-zinc-400">Техника и суставы</span>
                <textarea
                  rows={2}
                  value={editingEx.techniqueCue}
                  onChange={(e) =>
                    setEditingEx({ ...editingEx, techniqueCue: e.target.value })
                  }
                  placeholder="Хват, колено, поясница..."
                  className="w-full rounded-xl border border-[#2C2C32] bg-[#101012] p-2.5 text-sm text-zinc-100"
                />
              </label>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setEditingEx(null)}
                className="min-h-[46px] rounded-xl border border-zinc-700 px-4 text-sm text-zinc-300"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-xl bg-emerald-500 text-sm font-bold text-zinc-950"
              >
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
