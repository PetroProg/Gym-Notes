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
      onNotify('Заполни название и короткую метку дня (например, Пн)', 'error');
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
    if (
      !window.confirm(
        `Удалить день «${day.name}» и все его упражнения из плана? (Архив прошлых логов сохранится.)`
      )
    ) {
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
    if (!window.confirm(`Удалить упражнение «${ex.name}» из дня?`)) return;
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
      onNotify('Не удалось скопировать в буфер', 'error');
    }
  }

  async function deleteLog(log: WorkoutLog) {
    if (!window.confirm(`Удалить запись тренировки «${log.dayName}» от ${formatDateRu(log.date)}?`)) {
      return;
    }
    await db.workoutLogs.delete(log.id);
    onNotify('Тренировка удалена из архива');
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
      onNotify('Файл слишком большой (максимум 2 МБ)', 'error');
      return;
    }

    const raw = await file.text();
    const parsed = parseBackupJson(raw);
    if (!parsed.ok) {
      onNotify(parsed.error, 'error');
      return;
    }

    const summary = `Дней: ${parsed.data.workoutDays.length}, упражнений: ${parsed.data.exercises.length}, логов: ${parsed.data.workoutLogs.length}, замеров: ${parsed.data.bodyMeasurements.length}`;
    if (!window.confirm(`Заменить текущую базу данными из бэкапа?\n${summary}`)) {
      return;
    }

    await importDatabaseBackup(parsed.data);
    onNotify('Бэкап успешно восстановлен');
  }

  async function handleResetToSeed() {
    if (
      !window.confirm(
        'Сбросить всю базу к исходной 4-дневной программе (13.12.2026)? Все добавленные логи и замеры будут удалены.'
      )
    ) {
      return;
    }
    await resetToSeed();
    onNotify('База сброшена к стартовой программе');
  }

  return (
    <div className="mx-auto max-w-lg px-3.5 pt-3 pb-28">
      <header className="mb-3">
        <h1 className="text-lg font-bold tracking-tight text-slate-50">План и данные</h1>
        <p className="text-xs text-slate-400">
          Редактор программы, архив тренировок и JSON-бэкапы
        </p>
      </header>

      {/* Sub-navigation */}
      <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-[#1E2534] bg-[#131720] p-1">
        {(
          [
            { id: 'program', label: 'Программа' },
            { id: 'archive', label: `Архив (${logs?.length ?? 0})` },
            { id: 'data', label: 'Бэкап' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`min-h-[38px] rounded-xl text-xs font-semibold transition ${
              section === tab.id
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SECTION 1: PROGRAM EDITOR */}
      {section === 'program' && (
        <div className="space-y-3">
          {(days ?? []).map((day, dayIdx) => {
            const dayExs = (exercises ?? [])
              .filter((e) => e.dayId === day.id)
              .sort((a, b) => a.order - b.order);
            const expanded = expandedDayId === day.id;

            return (
              <div
                key={day.id}
                className="overflow-hidden rounded-2xl border border-[#1E2534] bg-[#131720]"
              >
                <div className="flex items-center justify-between gap-2 p-3.5">
                  <button
                    type="button"
                    onClick={() => setExpandedDayId(expanded ? null : day.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span className="rounded-lg bg-sky-500/15 px-2 py-1 text-xs font-bold text-sky-300">
                      {day.shortLabel}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-100">
                        {day.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Упражнений: {dayExs.length}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveDay(dayIdx, -1)}
                      disabled={dayIdx === 0}
                      className="rounded-lg p-1.5 text-slate-400 disabled:opacity-30"
                      aria-label="Переместить день вверх"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveDay(dayIdx, 1)}
                      disabled={dayIdx === (days?.length ?? 0) - 1}
                      className="rounded-lg p-1.5 text-slate-400 disabled:opacity-30"
                      aria-label="Переместить день вниз"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditDayModal(day)}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-sky-300"
                      aria-label="Редактировать день"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDay(day)}
                      className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400"
                      aria-label="Удалить день"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedDayId(expanded ? null : day.id)}
                      className="rounded-lg p-1.5 text-slate-400"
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
                  <div className="border-t border-[#1E2534] bg-[#0E121A] p-3 space-y-2">
                    {dayExs.map((ex, exIdx) => (
                      <div
                        key={ex.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#1E2534] bg-[#131720] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-100">
                            {exIdx + 1}. {ex.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-2 text-[11px] text-slate-400">
                            <span>
                              {ex.loadType === 'standard'
                                ? 'Вес (кг)'
                                : ex.loadType === 'added'
                                  ? '+Доп. вес'
                                  : 'Резинка'}
                            </span>
                            {ex.restHint && <span>· {ex.restHint}</span>}
                            {ex.goalWeightKg !== undefined && (
                              <span className="text-amber-300">· Цель {ex.goalWeightKg} кг</span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => moveExercise(dayExs, exIdx, -1)}
                            disabled={exIdx === 0}
                            className="rounded-lg p-1.5 text-slate-400 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveExercise(dayExs, exIdx, 1)}
                            disabled={exIdx === dayExs.length - 1}
                            className="rounded-lg p-1.5 text-slate-400 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditExModal(ex)}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-sky-300"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteExercise(ex)}
                            className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => openNewExModal(day.id)}
                      className="flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#2C374C] text-xs font-semibold text-sky-400 hover:border-sky-500/50 hover:bg-sky-500/5"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Добавить упражнение</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={openNewDayModal}
            className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-dashed border-sky-500/40 bg-sky-500/[0.06] text-sm font-semibold text-sky-300"
          >
            <Plus className="h-4 w-4" />
            <span>Добавить тренировочный день</span>
          </button>
        </div>
      )}

      {/* SECTION 2: WORKOUT ARCHIVE */}
      {section === 'archive' && (
        <div className="space-y-2.5">
          {(logs ?? []).length === 0 ? (
            <div className="rounded-2xl border border-[#1E2534] bg-[#131720] p-6 text-center text-xs text-slate-500">
              Архив тренировок пуст.
            </div>
          ) : (
            (logs ?? []).map((log) => {
              const expanded = expandedLogId === log.id;
              return (
                <div
                  key={log.id}
                  className="overflow-hidden rounded-2xl border border-[#1E2534] bg-[#131720]"
                >
                  <div className="flex items-center justify-between gap-2 p-3.5">
                    <button
                      type="button"
                      onClick={() => setExpandedLogId(expanded ? null : log.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold tabular-nums text-sky-300">
                          {formatDateRu(log.date)}
                        </span>
                        {log.isDeload && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                            DELOAD
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-sm font-semibold text-slate-100">
                        {log.dayName}
                      </div>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => copyLogReport(log)}
                        className="flex items-center gap-1 rounded-xl border border-[#263042] bg-[#0B0D11] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/40 hover:text-sky-300"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Отчёт</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteLog(log)}
                        className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400"
                        aria-label="Удалить тренировку"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="border-t border-[#1E2534] bg-[#0E121A] px-3.5 py-3 text-xs space-y-2">
                      {log.jointFeelNote && (
                        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-2.5 py-2 text-emerald-200">
                          <strong>Самочувствие:</strong> {log.jointFeelNote}
                        </div>
                      )}
                      {log.entries.map((entry, idx) => (
                        <div key={`${entry.exerciseId}_${idx}`} className="border-b border-[#1A202E] pb-2 last:border-0 last:pb-0">
                          <div className="font-semibold text-slate-200">{entry.exerciseName}</div>
                          <div className="tabular-nums text-slate-300">
                            {formatEntrySummary(entry)}
                          </div>
                          {entry.newNextNote && (
                            <div className="mt-0.5 text-amber-200/80">
                              На след. раз: {entry.newNextNote}
                            </div>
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
          <div className="space-y-3 rounded-2xl border border-[#1E2534] bg-[#131720] p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Расчёты и экспорт
            </h2>

            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-100">
                  Учитывать RIR в расчёте 1ПМ
                </div>
                <div className="text-xs text-slate-400">
                  Epley: вес × (1 + (повторы + RIR) / 30)
                </div>
              </div>
              <input
                type="checkbox"
                checked={activeSettings.e1rmIncludeRir}
                onChange={() =>
                  db.settings.put({
                    ...activeSettings,
                    e1rmIncludeRir: !activeSettings.e1rmIncludeRir
                  })
                }
                className="h-5 w-5 accent-sky-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[#1E2534] pt-3">
              <div>
                <div className="text-sm font-medium text-slate-100">
                  Добавлять замер тела в отчёт тренеру
                </div>
                <div className="text-xs text-slate-400">
                  Включает последний вес/талию/объёмы и дельту
                </div>
              </div>
              <input
                type="checkbox"
                checked={activeSettings.includeBodyInExport}
                onChange={() =>
                  db.settings.put({
                    ...activeSettings,
                    includeBodyInExport: !activeSettings.includeBodyInExport
                  })
                }
                className="h-5 w-5 accent-sky-500"
              />
            </label>
          </div>

          {/* JSON Backup */}
          <div className="space-y-2.5 rounded-2xl border border-[#1E2534] bg-[#131720] p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Локальный бэкап (IndexedDB)
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              Все данные хранятся локально в браузере и работают 100% оффлайн. Регулярно
              скачивай JSON-бэкап для переноса между устройствами.
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-3 text-xs font-bold text-slate-950"
              >
                <Download className="h-4 w-4" />
                <span>Экспорт JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#2C374C] bg-[#0B0D11] px-3 text-xs font-semibold text-slate-200"
              >
                <Upload className="h-4 w-4" />
                <span>Импорт JSON</span>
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
            <h2 className="mb-1 text-xs font-semibold uppercase tracking-wider text-rose-300">
              Сброс данных
            </h2>
            <p className="mb-3 text-xs text-slate-400">
              Вернёт стартовую 4-дневную программу, веса и замеры от 13.12.2026.
            </p>
            <button
              type="button"
              onClick={handleResetToSeed}
              className="flex min-h-[42px] items-center gap-2 rounded-xl border border-rose-500/40 px-3.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Сбросить к стартовой программе</span>
            </button>
          </div>
        </div>
      )}

      {/* DAY EDIT MODAL */}
      {editingDay && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center">
          <form
            onSubmit={saveDayModal}
            className="w-full max-w-lg rounded-3xl border border-[#263042] bg-[#131720] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-50">
                {isNewDay ? 'Новый тренировочный день' : 'Редактировать день'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="rounded-lg p-1.5 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-1">
                  <span className="mb-1 block text-xs text-slate-400">Метка</span>
                  <input
                    type="text"
                    value={editingDay.shortLabel}
                    onChange={(e) =>
                      setEditingDay({ ...editingDay, shortLabel: e.target.value })
                    }
                    placeholder="Пн"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm text-slate-100"
                  />
                </label>
                <label className="col-span-2">
                  <span className="mb-1 block text-xs text-slate-400">Название дня</span>
                  <input
                    type="text"
                    value={editingDay.name}
                    onChange={(e) => setEditingDay({ ...editingDay, name: e.target.value })}
                    placeholder="Понедельник — Верх"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm text-slate-100"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs text-slate-400">Подзаголовок (мышечные группы)</span>
                <input
                  type="text"
                  value={editingDay.subtitle}
                  onChange={(e) => setEditingDay({ ...editingDay, subtitle: e.target.value })}
                  placeholder="Грудь + Трицепс + Дельты"
                  className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm text-slate-100"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-slate-400">Заметка на день</span>
                <textarea
                  rows={3}
                  value={editingDay.dayNote}
                  onChange={(e) => setEditingDay({ ...editingDay, dayNote: e.target.value })}
                  className="w-full rounded-xl border border-[#273042] bg-[#0B0D11] p-3 text-sm text-slate-100"
                />
              </label>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="min-h-[46px] rounded-xl border border-slate-700 px-4 text-sm text-slate-300"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-xl bg-sky-500 text-sm font-bold text-slate-950"
              >
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EXERCISE EDIT MODAL */}
      {editingEx && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center">
          <form
            onSubmit={saveExModal}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#263042] bg-[#131720] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-50">
                {isNewEx ? 'Новое упражнение' : 'Редактировать упражнение'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingEx(null)}
                className="rounded-lg p-1.5 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="block">
                <span className="mb-1 block text-xs text-slate-400">Название упражнения</span>
                <input
                  type="text"
                  value={editingEx.name}
                  onChange={(e) => setEditingEx({ ...editingEx, name: e.target.value })}
                  placeholder="Жим штанги лёжа"
                  className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm text-slate-100"
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-1">
                  <span className="mb-1 block text-xs text-slate-400">Тип нагрузки</span>
                  <select
                    value={editingEx.loadType}
                    onChange={(e) =>
                      setEditingEx({ ...editingEx, loadType: e.target.value as LoadType })
                    }
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-2 text-xs text-slate-100"
                  >
                    <option value="standard">Вес (кг)</option>
                    <option value="added">+Доп. вес</option>
                    <option value="band">Резинка</option>
                  </select>
                </label>

                <label className="col-span-1">
                  <span className="mb-1 block text-xs text-slate-400">Отдых</span>
                  <input
                    type="text"
                    value={editingEx.restHint}
                    onChange={(e) => setEditingEx({ ...editingEx, restHint: e.target.value })}
                    placeholder="2–3 мин"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-2.5 text-xs text-slate-100"
                  />
                </label>

                <label className="col-span-1">
                  <span className="mb-1 block text-xs text-slate-400">Цель (кг)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={exGoalDraft}
                    onChange={(e) => setExGoalDraft(e.target.value)}
                    placeholder="90"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-2.5 text-xs tabular-nums text-slate-100"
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
                  placeholder="Рабочий вес, повторы, фокус на следующую тренировку..."
                  className="w-full rounded-xl border border-amber-500/30 bg-[#0B0D11] p-2.5 text-sm text-slate-100"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-emerald-300">
                  Техника и суставы (постоянная подсказка)
                </span>
                <textarea
                  rows={2}
                  value={editingEx.techniqueCue}
                  onChange={(e) =>
                    setEditingEx({ ...editingEx, techniqueCue: e.target.value })
                  }
                  placeholder="Хват, плоскость лопатки, положение колена/поясницы..."
                  className="w-full rounded-xl border border-emerald-500/25 bg-[#0B0D11] p-2.5 text-sm text-slate-100"
                />
              </label>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setEditingEx(null)}
                className="min-h-[46px] rounded-xl border border-slate-700 px-4 text-sm text-slate-300"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-xl bg-sky-500 text-sm font-bold text-slate-950"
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
