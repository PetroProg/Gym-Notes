import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Edit3,
  FileText,
  History,
  Save,
  ShieldAlert,
  Sparkles,
  X
} from 'lucide-react';
import { db, DEFAULT_SETTINGS } from '../db/database';
import { buildCoachReport } from '../domain/coachExport';
import {
  calculateE1rm,
  formatDateRu,
  formatEntrySummary,
  getTodayIso,
  parseRepsInput
} from '../domain/repsAndE1rm';
import {
  createId,
  type Exercise,
  type ExerciseLogEntry,
  type WorkoutDay,
  type WorkoutLog
} from '../domain/types';

interface WorkoutPageProps {
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface DraftExerciseInput {
  weightInput: string;
  bandLabel: string;
  repsRaw: string;
  rir: number | null;
  newNextNote: string;
  skipped: boolean;
}

const BAND_PRESETS = ['тонкая 1 см', 'синяя 2 см', 'свой вес'];
const RIR_OPTIONS = [0, 1, 2, 3, 4, 5];

function pickInitialDayId(days: WorkoutDay[]): string | null {
  if (days.length === 0) return null;
  const weekday = new Date().getDay(); // 0=Sun, 3=Wed, 4=Thu, 6=Sat
  const map: Record<number, string> = {
    0: 'Вс',
    1: 'Пн',
    2: 'Вт',
    3: 'Ср',
    4: 'Чт',
    5: 'Пт',
    6: 'Сб'
  };
  const todayShort = map[weekday];
  const exact = days.find((d) => d.shortLabel.toLowerCase() === todayShort?.toLowerCase());
  return exact ? exact.id : days[0].id;
}

function getRirBadgeStyle(rir: number | null): string {
  if (rir === null) return 'bg-slate-800 text-slate-300 border-slate-700';
  if (rir <= 0.5) return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  if (rir <= 1.5) return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  if (rir <= 2.5) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
}

export function WorkoutPage({ onNotify }: WorkoutPageProps) {
  const days = useLiveQuery(() => db.workoutDays.orderBy('order').toArray(), []);
  const allExercises = useLiveQuery(() => db.exercises.orderBy('order').toArray(), []);
  const allLogs = useLiveQuery(() => db.workoutLogs.orderBy('date').reverse().toArray(), []);
  const measurements = useLiveQuery(
    () => db.bodyMeasurements.orderBy('date').reverse().toArray(),
    []
  );
  const settings = useLiveQuery(() => db.settings.get('singleton'), []);

  const activeSettings = settings ?? DEFAULT_SETTINGS;

  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [editingDayNote, setEditingDayNote] = useState(false);
  const [dayNoteDraft, setDayNoteDraft] = useState('');

  const [editingNoteExId, setEditingNoteExId] = useState<string | null>(null);
  const [exNoteDraft, setExNoteDraft] = useState('');

  const [expandedCueIds, setExpandedCueIds] = useState<Record<string, boolean>>({});

  // Post-workout logging state
  const [isLogging, setIsLogging] = useState(false);
  const [logDate, setLogDate] = useState(getTodayIso());
  const [isDeload, setIsDeload] = useState(false);
  const [jointFeelNote, setJointFeelNote] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DraftExerciseInput>>({});

  // Export modal after save
  const [exportedReport, setExportedReport] = useState<string | null>(null);
  const [copiedInModal, setCopiedInModal] = useState(false);

  useEffect(() => {
    if (!days || days.length === 0) return;
    if (!selectedDayId || !days.some((d) => d.id === selectedDayId)) {
      setSelectedDayId(pickInitialDayId(days));
    }
  }, [days, selectedDayId]);

  const currentDay = useMemo(
    () => days?.find((d) => d.id === selectedDayId) ?? null,
    [days, selectedDayId]
  );

  const dayExercises = useMemo(
    () =>
      (allExercises ?? [])
        .filter((e) => e.dayId === selectedDayId)
        .sort((a, b) => a.order - b.order),
    [allExercises, selectedDayId]
  );

  const dayLogs = useMemo(
    () => (allLogs ?? []).filter((l) => l.dayId === selectedDayId),
    [allLogs, selectedDayId]
  );

  // Latest entry per exerciseId across all logs
  const lastEntryByExercise = useMemo(() => {
    const map = new Map<string, { entry: ExerciseLogEntry; date: string; isDeload: boolean }>();
    for (const log of allLogs ?? []) {
      for (const entry of log.entries) {
        if (!map.has(entry.exerciseId)) {
          map.set(entry.exerciseId, { entry, date: log.date, isDeload: log.isDeload });
        }
      }
    }
    return map;
  }, [allLogs]);

  const latestDayLog = dayLogs[0] ?? null;

  async function copyText(text: string, label = 'Отчёт скопирован в буфер') {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(label);
      return true;
    } catch {
      onNotify('Не удалось скопировать автоматически — выдели текст вручную', 'error');
      return false;
    }
  }

  function startDayNoteEdit() {
    if (!currentDay) return;
    setDayNoteDraft(currentDay.dayNote);
    setEditingDayNote(true);
  }

  async function saveDayNote() {
    if (!currentDay) return;
    await db.workoutDays.update(currentDay.id, { dayNote: dayNoteDraft.trim() });
    setEditingDayNote(false);
    onNotify('Заметка на день обновлена');
  }

  function startExNoteEdit(ex: Exercise) {
    setEditingNoteExId(ex.id);
    setExNoteDraft(ex.nextWorkoutNote);
  }

  async function saveExNote(exId: string) {
    await db.exercises.update(exId, { nextWorkoutNote: exNoteDraft.trim() });
    setEditingNoteExId(null);
    onNotify('Заметка на след. раз обновлена');
  }

  function toggleCue(exId: string) {
    setExpandedCueIds((prev) => ({ ...prev, [exId]: !prev[exId] }));
  }

  function openLoggingForm() {
    if (!currentDay) return;
    const initialDrafts: Record<string, DraftExerciseInput> = {};

    for (const ex of dayExercises) {
      const prev = lastEntryByExercise.get(ex.id)?.entry;
      initialDrafts[ex.id] = {
        weightInput:
          prev && prev.weightKg !== null && !prev.skipped ? String(prev.weightKg) : '',
        bandLabel: prev?.bandLabel ?? (ex.loadType === 'band' ? 'тонкая 1 см' : ''),
        repsRaw: prev && !prev.skipped ? prev.repsRaw : '',
        rir: prev && !prev.skipped ? prev.rir : 2,
        newNextNote: '',
        skipped: false
      };
    }

    setDrafts(initialDrafts);
    setLogDate(getTodayIso());
    setIsDeload(false);
    setJointFeelNote('');
    setIsLogging(true);
  }

  function updateDraft(exId: string, patch: Partial<DraftExerciseInput>) {
    setDrafts((prev) => ({
      ...prev,
      [exId]: { ...prev[exId], ...patch }
    }));
  }

  async function handleSaveWorkout() {
    if (!currentDay) return;

    const entries: ExerciseLogEntry[] = [];
    const nextNoteUpdates: { id: string; note: string }[] = [];

    for (const ex of dayExercises) {
      const d = drafts[ex.id];
      if (!d) continue;

      const prevInfo = lastEntryByExercise.get(ex.id);
      const prevSummary = prevInfo ? formatEntrySummary(prevInfo.entry) : undefined;

      if (d.skipped) {
        entries.push({
          exerciseId: ex.id,
          exerciseName: ex.name,
          loadType: ex.loadType,
          weightKg: null,
          repsRaw: '',
          bestReps: null,
          rir: null,
          e1rmClassic: null,
          e1rmRir: null,
          prevSummary,
          noteUsed: ex.nextWorkoutNote,
          newNextNote: d.newNextNote.trim() || undefined,
          skipped: true
        });
      } else {
        const normalizedWeightStr = d.weightInput.replace(',', '.').trim();
        const parsedWeight =
          normalizedWeightStr === '' ? null : Number.parseFloat(normalizedWeightStr);
        const weightKg =
          parsedWeight !== null && Number.isFinite(parsedWeight) && parsedWeight >= 0
            ? Math.round(parsedWeight * 100) / 100
            : null;

        const parsedReps = parseRepsInput(d.repsRaw);
        const e1rmClassic = calculateE1rm(
          weightKg,
          parsedReps.bestReps,
          d.rir,
          false,
          ex.loadType
        );
        const e1rmRir = calculateE1rm(
          weightKg,
          parsedReps.bestReps,
          d.rir,
          true,
          ex.loadType
        );

        entries.push({
          exerciseId: ex.id,
          exerciseName: ex.name,
          loadType: ex.loadType,
          weightKg: ex.loadType === 'band' ? null : weightKg,
          bandLabel: ex.loadType === 'band' ? d.bandLabel.trim() || 'свой вес' : undefined,
          repsRaw: d.repsRaw.trim(),
          bestReps: parsedReps.bestReps,
          rir: d.rir,
          e1rmClassic,
          e1rmRir,
          prevSummary,
          noteUsed: ex.nextWorkoutNote,
          newNextNote: d.newNextNote.trim() || undefined,
          skipped: false
        });
      }

      if (d.newNextNote.trim()) {
        nextNoteUpdates.push({ id: ex.id, note: d.newNextNote.trim() });
      }
    }

    const newLog: WorkoutLog = {
      id: createId('log'),
      dayId: currentDay.id,
      dayName: currentDay.name,
      date: logDate || getTodayIso(),
      isDeload,
      jointFeelNote: jointFeelNote.trim(),
      dayNoteSnapshot: currentDay.dayNote,
      entries,
      createdAt: new Date().toISOString()
    };

    await db.transaction('rw', [db.workoutLogs, db.exercises], async () => {
      await db.workoutLogs.put(newLog);
      for (const upd of nextNoteUpdates) {
        await db.exercises.update(upd.id, { nextWorkoutNote: upd.note });
      }
    });

    const report = buildCoachReport(newLog, {
      e1rmIncludeRir: activeSettings.e1rmIncludeRir,
      latestMeasurement: activeSettings.includeBodyInExport ? measurements?.[0] : null,
      previousMeasurement: activeSettings.includeBodyInExport ? measurements?.[1] : null
    });

    setIsLogging(false);
    setCopiedInModal(false);
    setExportedReport(report);
    onNotify('Тренировка сохранена, заметки обновлены');
  }

  async function copyLatestDayReport() {
    if (!latestDayLog) return;
    const report = buildCoachReport(latestDayLog, {
      e1rmIncludeRir: activeSettings.e1rmIncludeRir,
      latestMeasurement: activeSettings.includeBodyInExport ? measurements?.[0] : null,
      previousMeasurement: activeSettings.includeBodyInExport ? measurements?.[1] : null
    });
    await copyText(report, `Отчёт за ${formatDateRu(latestDayLog.date)} скопирован`);
  }

  if (!days) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-400">
        Загрузка программы...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-3.5 pt-3 pb-28">
      {/* Header + Day Switcher */}
      <header className="mb-3">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-50">Gym-Notes</h1>
            <p className="text-xs text-slate-400">
              {currentDay ? currentDay.subtitle : 'Выбери тренировочный день'}
            </p>
          </div>
          {!isLogging && latestDayLog && (
            <button
              type="button"
              onClick={copyLatestDayReport}
              className="flex items-center gap-1.5 rounded-xl border border-[#252E3F] bg-[#141923] px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-sky-500/40 hover:text-sky-300 active:scale-[0.98]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Отчёт</span>
            </button>
          )}
        </div>

        {/* Day Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {days.map((day) => {
            const active = day.id === selectedDayId;
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => {
                  setSelectedDayId(day.id);
                  setIsLogging(false);
                  setEditingDayNote(false);
                  setEditingNoteExId(null);
                }}
                className={`flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                  active
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-300 shadow-sm shadow-sky-950/50'
                    : 'border-[#1E2534] bg-[#12161F] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span>{day.shortLabel}</span>
                <span className="text-xs font-normal opacity-80">
                  {day.name.split('—')[1]?.trim() ?? day.name}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {currentDay && (
        <>
          {/* Day Note Banner */}
          <section className="mb-3.5 rounded-2xl border border-sky-500/25 bg-[#121926] p-3.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-400">
                <FileText className="h-3.5 w-3.5" />
                <span>Заметка на день</span>
              </div>
              {!editingDayNote && (
                <button
                  type="button"
                  onClick={startDayNoteEdit}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                  aria-label="Редактировать заметку на день"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {editingDayNote ? (
              <div className="space-y-2">
                <textarea
                  value={dayNoteDraft}
                  onChange={(e) => setDayNoteDraft(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl border border-sky-500/40 bg-[#0B0D11] p-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  placeholder="Напоминание перед тренировкой (разминка, суставы, питание)..."
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingDayNote(false)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    onClick={saveDayNote}
                    className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Сохранить
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-slate-200">
                {currentDay.dayNote || (
                  <span className="italic text-slate-500">
                    Нет заметки на день. Нажми карандаш, чтобы добавить.
                  </span>
                )}
              </p>
            )}
          </section>

          {/* MODE 1: CHEAT SHEET (IN THE GYM) */}
          {!isLogging ? (
            <>
              <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
                <span>Упражнений: {dayExercises.length}</span>
                {latestDayLog ? (
                  <span className="flex items-center gap-1 tabular-nums">
                    <History className="h-3.5 w-3.5 text-slate-500" />
                    Прошлая: {formatDateRu(latestDayLog.date)}
                    {latestDayLog.isDeload && (
                      <span className="ml-1 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                        DELOAD
                      </span>
                    )}
                  </span>
                ) : (
                  <span>Ещё не логировалась</span>
                )}
              </div>

              <div className="space-y-3">
                {dayExercises.map((ex, idx) => {
                  const prevInfo = lastEntryByExercise.get(ex.id);
                  const prevE1rm = prevInfo
                    ? activeSettings.e1rmIncludeRir
                      ? prevInfo.entry.e1rmRir
                      : prevInfo.entry.e1rmClassic
                    : null;
                  const cueExpanded = Boolean(expandedCueIds[ex.id]);

                  return (
                    <article
                      key={ex.id}
                      className="rounded-2xl border border-[#1E2534] bg-[#131720] p-3.5 shadow-sm"
                    >
                      {/* Title row */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold tabular-nums text-slate-500">
                              {idx + 1}.
                            </span>
                            <h2 className="text-[15px] font-semibold leading-snug text-slate-50">
                              {ex.name}
                            </h2>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {ex.restHint && (
                              <span className="rounded-md bg-[#1C2230] px-2 py-0.5 text-[11px] text-slate-400">
                                Отдых: {ex.restHint}
                              </span>
                            )}
                            {ex.loadType === 'added' && (
                              <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                                +доп. вес
                              </span>
                            )}
                            {ex.loadType === 'band' && (
                              <span className="rounded-md bg-violet-500/15 px-2 py-0.5 text-[11px] text-violet-300">
                                резинка
                              </span>
                            )}
                            {ex.goalWeightKg !== undefined && (
                              <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] tabular-nums text-amber-300">
                                Цель: {ex.goalWeightKg} кг
                              </span>
                            )}
                          </div>
                        </div>

                        {editingNoteExId !== ex.id && (
                          <button
                            type="button"
                            onClick={() => startExNoteEdit(ex)}
                            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-300"
                            aria-label="Редактировать заметку на след. раз"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {/* Prominent NEXT WORKOUT NOTE */}
                      <div className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2.5">
                        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                          <Sparkles className="h-3 w-3" />
                          <span>Заметка на след. раз</span>
                        </div>
                        {editingNoteExId === ex.id ? (
                          <div className="space-y-2">
                            <textarea
                              value={exNoteDraft}
                              onChange={(e) => setExNoteDraft(e.target.value)}
                              rows={2}
                              autoFocus
                              className="w-full rounded-lg border border-amber-500/40 bg-[#0B0D11] p-2 text-sm text-amber-50 focus:outline-none"
                              placeholder="Что сделать на следующей тренировке..."
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingNoteExId(null)}
                                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300"
                              >
                                Отмена
                              </button>
                              <button
                                type="button"
                                onClick={() => saveExNote(ex.id)}
                                className="rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-semibold text-slate-950"
                              >
                                Сохранить
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[14px] font-medium leading-snug text-amber-100">
                            {ex.nextWorkoutNote || (
                              <span className="font-normal italic text-amber-200/50">
                                Заметка пуста — нажми карандаш, чтобы добавить
                              </span>
                            )}
                          </p>
                        )}
                      </div>

                      {/* Last result row */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0D1017] px-3 py-2 text-xs">
                        <div className="flex items-center gap-1.5 text-slate-300 tabular-nums">
                          <span className="text-slate-500">Прошлый:</span>
                          {prevInfo ? (
                            <span className="font-semibold text-slate-100">
                              {formatEntrySummary(prevInfo.entry)}
                            </span>
                          ) : (
                            <span className="text-slate-500">первый запуск</span>
                          )}
                        </div>
                        {prevE1rm !== null && (
                          <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-sky-300">
                            e1RM {prevE1rm} кг
                          </span>
                        )}
                      </div>

                      {/* Technique & Joints collapsible cue */}
                      {ex.techniqueCue && (
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() => toggleCue(ex.id)}
                            className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-left text-xs font-medium text-slate-400 hover:text-slate-200"
                          >
                            <span className="flex items-center gap-1.5">
                              <ShieldAlert className="h-3.5 w-3.5 text-emerald-400/80" />
                              <span>Техника и суставы</span>
                            </span>
                            {cueExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {cueExpanded && (
                            <p className="mt-1 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2 text-xs leading-relaxed text-emerald-100/90">
                              {ex.techniqueCue}
                            </p>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {/* Primary CTA to log post-workout */}
              <div className="mt-5">
                <button
                  type="button"
                  onClick={openLoggingForm}
                  className="flex w-full min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 active:scale-[0.99]"
                >
                  <ClipboardCheck className="h-5 w-5" />
                  <span>Записать тренировку после зала</span>
                </button>
              </div>
            </>
          ) : (
            /* MODE 2: POST-WORKOUT FAST WEEKLY LOGGER */
            <div className="space-y-3.5">
              <div className="flex items-center justify-between rounded-2xl border border-sky-500/30 bg-[#121926] p-3.5">
                <div>
                  <h2 className="text-sm font-bold text-sky-300">Запись тренировки</h2>
                  <p className="text-xs text-slate-400">
                    1 рабочий итог по каждому упражнению + новая заметка
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLogging(false)}
                  className="rounded-xl border border-slate-700 bg-[#0B0D11] p-2 text-slate-400 hover:text-slate-100"
                  aria-label="Закрыть ввод"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Session meta: Date, Deload, Joints */}
              <div className="space-y-3 rounded-2xl border border-[#1E2534] bg-[#131720] p-3.5">
                <div className="flex items-center gap-3">
                  <label className="flex-1">
                    <span className="mb-1 block text-xs font-medium text-slate-400">Дата</span>
                    <input
                      type="date"
                      value={logDate}
                      onChange={(e) => setLogDate(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm tabular-nums text-slate-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>

                  <div className="pt-5">
                    <button
                      type="button"
                      onClick={() => setIsDeload((v) => !v)}
                      className={`min-h-[42px] rounded-xl border px-3.5 text-xs font-bold transition ${
                        isDeload
                          ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                          : 'border-[#273042] bg-[#0B0D11] text-slate-400'
                      }`}
                    >
                      {isDeload ? 'DELOAD: ВКЛ' : 'Deload'}
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-400">
                    Самочувствие / суставы (запястья, колено, левое плечо, поясница)
                  </span>
                  <input
                    type="text"
                    value={jointFeelNote}
                    onChange={(e) => setJointFeelNote(e.target.value)}
                    placeholder="Например: запястья ок, колено отлично, бодрое состояние"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>

              {/* Exercise log cards */}
              {dayExercises.map((ex, idx) => {
                const draft = drafts[ex.id];
                if (!draft) return null;
                const prevInfo = lastEntryByExercise.get(ex.id);

                const parsedWeight = Number.parseFloat(draft.weightInput.replace(',', '.'));
                const safeWeight =
                  Number.isFinite(parsedWeight) && parsedWeight >= 0 ? parsedWeight : null;
                const parsedReps = parseRepsInput(draft.repsRaw);
                const liveE1rm = calculateE1rm(
                  safeWeight,
                  parsedReps.bestReps,
                  draft.rir,
                  activeSettings.e1rmIncludeRir,
                  ex.loadType
                );

                return (
                  <div
                    key={ex.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      draft.skipped
                        ? 'border-slate-800 bg-[#0F1219] opacity-65'
                        : 'border-[#1E2534] bg-[#131720]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-100">
                          {idx + 1}. {ex.name}
                        </h3>
                        {prevInfo && (
                          <p className="mt-0.5 text-xs tabular-nums text-slate-400">
                            Было: {formatEntrySummary(prevInfo.entry)}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => updateDraft(ex.id, { skipped: !draft.skipped })}
                        className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                          draft.skipped
                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                            : 'border-slate-700 bg-[#0B0D11] text-slate-400'
                        }`}
                      >
                        {draft.skipped ? 'Пропущено' : 'Пропустить'}
                      </button>
                    </div>

                    {ex.nextWorkoutNote && (
                      <div className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.05] px-2.5 py-1.5 text-xs text-amber-200/90">
                        План на сегодня: {ex.nextWorkoutNote}
                      </div>
                    )}

                    {!draft.skipped && (
                      <div className="mt-3 space-y-2.5">
                        {/* Weight / Band + Reps */}
                        <div className="grid grid-cols-2 gap-2.5">
                          {ex.loadType === 'band' ? (
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                                Резинка / нагрузка
                              </label>
                              <input
                                type="text"
                                value={draft.bandLabel}
                                onChange={(e) =>
                                  updateDraft(ex.id, { bandLabel: e.target.value })
                                }
                                placeholder="тонкая 1 см"
                                className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                              />
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {BAND_PRESETS.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => updateDraft(ex.id, { bandLabel: preset })}
                                    className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                                      draft.bandLabel === preset
                                        ? 'bg-violet-500/30 text-violet-200'
                                        : 'bg-slate-800 text-slate-400'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                                {ex.loadType === 'added'
                                  ? 'Доп. вес (+кг)'
                                  : 'Рабочий вес (кг)'}
                              </label>
                              <div className="relative">
                                {ex.loadType === 'added' && (
                                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-emerald-400">
                                    +
                                  </span>
                                )}
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={draft.weightInput}
                                  onChange={(e) =>
                                    updateDraft(ex.id, { weightInput: e.target.value })
                                  }
                                  placeholder="0"
                                  className={`w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] pr-3 text-sm font-semibold tabular-nums text-slate-100 focus:border-sky-500 focus:outline-none ${
                                    ex.loadType === 'added' ? 'pl-7' : 'pl-3'
                                  }`}
                                />
                              </div>
                            </div>
                          )}

                          <div>
                            <div className="mb-1 flex items-center justify-between">
                              <label className="text-[11px] font-medium text-slate-400">
                                Повторы (9, 9, 8 / 3×10)
                              </label>
                              {liveE1rm !== null && (
                                <span className="text-[11px] font-semibold tabular-nums text-sky-400">
                                  1ПМ {liveE1rm}
                                </span>
                              )}
                            </div>
                            <input
                              type="text"
                              value={draft.repsRaw}
                              onChange={(e) => updateDraft(ex.id, { repsRaw: e.target.value })}
                              placeholder="10, 10, 10"
                              className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm font-semibold tabular-nums text-slate-100 focus:border-sky-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        {/* RIR Picker */}
                        <div>
                          <span className="mb-1 block text-[11px] font-medium text-slate-400">
                            Общее ощущение RIR (запас повторов)
                          </span>
                          <div className="grid grid-cols-6 gap-1.5">
                            {RIR_OPTIONS.map((val) => {
                              const selected = draft.rir === val;
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() =>
                                    updateDraft(ex.id, { rir: selected ? null : val })
                                  }
                                  className={`min-h-[38px] rounded-xl border text-xs font-bold tabular-nums transition ${
                                    selected
                                      ? getRirBadgeStyle(val) + ' ring-1 ring-current'
                                      : 'border-[#252E3F] bg-[#0B0D11] text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  {val}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* New Next Workout Note */}
                    <div className="mt-2.5">
                      <div className="mb-1 flex items-center justify-between">
                        <label className="text-[11px] font-medium text-amber-400/90">
                          Новая заметка на след. раз (оставь пустой — сохранится старая)
                        </label>
                      </div>
                      <input
                        type="text"
                        value={draft.newNextNote}
                        onChange={(e) => updateDraft(ex.id, { newNextNote: e.target.value })}
                        placeholder="Например: поднять до 57.5 кг × 9–10"
                        className="w-full min-h-[40px] rounded-xl border border-amber-500/25 bg-[#0B0D11] px-3 text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}

              {/* Sticky Save Controls */}
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLogging(false)}
                  className="min-h-[50px] rounded-2xl border border-slate-700 bg-[#131720] px-4 text-sm font-semibold text-slate-300"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={handleSaveWorkout}
                  className="flex flex-1 min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 active:scale-[0.99]"
                >
                  <Save className="h-4 w-4" />
                  <span>Сохранить и создать отчёт</span>
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Post-Save AI Coach Export Modal */}
      {exportedReport && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-lg rounded-3xl border border-[#263042] bg-[#131720] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-bold text-slate-50">Отчёт для ИИ-тренера</h3>
              </div>
              <button
                type="button"
                onClick={() => setExportedReport(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <pre className="max-h-[45vh] overflow-auto whitespace-pre-wrap rounded-2xl border border-[#1E2534] bg-[#0B0D11] p-3 font-mono text-xs leading-relaxed text-slate-200">
              {exportedReport}
            </pre>

            <div className="mt-3.5 flex gap-2">
              <button
                type="button"
                onClick={() => setExportedReport(null)}
                className="min-h-[46px] rounded-xl border border-slate-700 px-4 text-sm font-medium text-slate-300"
              >
                Закрыть
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyText(exportedReport);
                  if (ok) setCopiedInModal(true);
                }}
                className="flex flex-1 min-h-[46px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 text-sm font-bold text-slate-950"
              >
                {copiedInModal ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Скопировано!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Скопировать отчёт</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {days.length === 0 && (
        <div className="mt-10 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-center text-sm text-amber-200">
          <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-amber-400" />
          Нет тренировочных дней. Добавь их во вкладке «План».
        </div>
      )}
    </div>
  );
}
