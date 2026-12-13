import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Check, Edit3, Target, TrendingUp } from 'lucide-react';
import { db, DEFAULT_SETTINGS } from '../db/database';
import { formatDateRu, formatEntrySummary } from '../domain/repsAndE1rm';
import type { ExerciseLogEntry } from '../domain/types';

interface ProgressPageProps {
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface ChartPoint {
  date: string;
  label: string;
  weight: number | null;
  e1rm: number | null;
  rir: number | null;
  repsRaw: string;
  isDeload: boolean;
  note?: string;
}

export function ProgressPage({ onNotify }: ProgressPageProps) {
  const days = useLiveQuery(() => db.workoutDays.orderBy('order').toArray(), []);
  const exercises = useLiveQuery(() => db.exercises.orderBy('order').toArray(), []);
  const logs = useLiveQuery(() => db.workoutLogs.orderBy('date').toArray(), []);
  const settings = useLiveQuery(() => db.settings.get('singleton'), []);
  const activeSettings = settings ?? DEFAULT_SETTINGS;

  const [selectedExId, setSelectedExId] = useState<string>('');
  const [metric, setMetric] = useState<'weight' | 'e1rm'>('weight');
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');

  useEffect(() => {
    if (!exercises || exercises.length === 0) return;
    if (!selectedExId || !exercises.some((e) => e.id === selectedExId)) {
      setSelectedExId(exercises[0].id);
    }
  }, [exercises, selectedExId]);

  const selectedEx = useMemo(
    () => exercises?.find((e) => e.id === selectedExId) ?? null,
    [exercises, selectedExId]
  );

  const history = useMemo(() => {
    if (!selectedExId || !logs) return [];
    const points: { point: ChartPoint; entry: ExerciseLogEntry }[] = [];

    for (const log of logs) {
      const entry = log.entries.find((e) => e.exerciseId === selectedExId && !e.skipped);
      if (!entry) continue;
      const e1rm = activeSettings.e1rmIncludeRir ? entry.e1rmRir : entry.e1rmClassic;
      points.push({
        entry,
        point: {
          date: log.date,
          label: formatDateRu(log.date).slice(0, 5),
          weight: entry.weightKg,
          e1rm,
          rir: entry.rir,
          repsRaw: entry.repsRaw,
          isDeload: log.isDeload,
          note: entry.newNextNote
        }
      });
    }
    return points;
  }, [logs, selectedExId, activeSettings.e1rmIncludeRir]);

  const chartData = useMemo(() => history.map((h) => h.point), [history]);

  const stats = useMemo(() => {
    const weights = chartData
      .map((p) => p.weight)
      .filter((v): v is number => v !== null && v > 0);
    const e1rms = chartData
      .map((p) => p.e1rm)
      .filter((v): v is number => v !== null && v > 0);

    return {
      latestWeight: weights.length > 0 ? weights[weights.length - 1] : null,
      maxWeight: weights.length > 0 ? Math.max(...weights) : null,
      bestE1rm: e1rms.length > 0 ? Math.max(...e1rms) : null
    };
  }, [chartData]);

  const quickHighlightExercises = useMemo(() => {
    if (!exercises) return [];
    const prioritized = exercises.filter(
      (e) =>
        e.goalWeightKg !== undefined ||
        e.name.toLowerCase().includes('жим штанги лёжа') ||
        e.name.toLowerCase().includes('присед')
    );
    return prioritized.slice(0, 4);
  }, [exercises]);

  async function toggleE1rmRir() {
    await db.settings.put({
      ...activeSettings,
      e1rmIncludeRir: !activeSettings.e1rmIncludeRir
    });
  }

  async function saveGoal() {
    if (!selectedEx) return;
    const cleaned = goalDraft.replace(',', '.').trim();
    if (cleaned === '') {
      await db.exercises.update(selectedEx.id, { goalWeightKg: undefined });
      setEditingGoal(false);
      onNotify('Линия цели убрана');
      return;
    }
    const parsed = Number.parseFloat(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
      onNotify('Введи корректный вес цели (от 1 до 1000 кг)', 'error');
      return;
    }
    await db.exercises.update(selectedEx.id, { goalWeightKg: Math.round(parsed * 10) / 10 });
    setEditingGoal(false);
    onNotify(`Цель обновлена: ${Math.round(parsed * 10) / 10} кг`);
  }

  const effectiveMetric = selectedEx?.loadType === 'standard' ? metric : 'weight';

  // Compute comfortable Y-axis domain including goal line
  const yDomain = useMemo<[number, number] | ['auto', 'auto']>(() => {
    const values = chartData
      .map((p) => (effectiveMetric === 'e1rm' ? p.e1rm : p.weight))
      .filter((v): v is number => v !== null);

    if (selectedEx?.goalWeightKg !== undefined) {
      values.push(selectedEx.goalWeightKg);
    }
    if (values.length === 0) return ['auto', 'auto'];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(5, Math.round((max - min) * 0.25));
    return [Math.max(0, Math.floor(min - pad)), Math.ceil(max + pad)];
  }, [chartData, effectiveMetric, selectedEx]);

  return (
    <div className="mx-auto max-w-lg px-3.5 pt-3 pb-28">
      <header className="mb-3">
        <h1 className="text-lg font-bold tracking-tight text-slate-50">Прогрессия весов</h1>
        <p className="text-xs text-slate-400">Динамика рабочих весов, 1ПМ и цель по упражнениям</p>
      </header>

      {/* Quick chips for key lifts */}
      {quickHighlightExercises.length > 0 && (
        <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1">
          {quickHighlightExercises.map((ex) => {
            const active = ex.id === selectedExId;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  setSelectedExId(ex.id);
                  setEditingGoal(false);
                }}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                    : 'border-[#1E2534] bg-[#131720] text-slate-400 hover:text-slate-200'
                }`}
              >
                {ex.name.split('(')[0].trim()}
              </button>
            );
          })}
        </div>
      )}

      {/* Full grouped exercise selector */}
      <div className="mb-3">
        <select
          value={selectedExId}
          onChange={(e) => {
            setSelectedExId(e.target.value);
            setEditingGoal(false);
          }}
          className="w-full min-h-[44px] rounded-2xl border border-[#232B3B] bg-[#131720] px-3.5 text-sm font-semibold text-slate-100 focus:border-sky-500 focus:outline-none"
        >
          {(days ?? []).map((day) => {
            const list = (exercises ?? []).filter((e) => e.dayId === day.id);
            if (list.length === 0) return null;
            return (
              <optgroup key={day.id} label={day.name}>
                {list.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
      </div>

      {selectedEx && (
        <>
          {/* KPI Summary Cards */}
          <div className="mb-3 grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-[#1E2534] bg-[#131720] p-3">
              <span className="text-[11px] text-slate-400">Последний</span>
              <div className="mt-1 text-base font-bold tabular-nums text-slate-50">
                {stats.latestWeight !== null ? `${stats.latestWeight} кг` : '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-[#1E2534] bg-[#131720] p-3">
              <span className="text-[11px] text-slate-400">Макс. вес</span>
              <div className="mt-1 text-base font-bold tabular-nums text-emerald-300">
                {stats.maxWeight !== null ? `${stats.maxWeight} кг` : '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-[#1E2534] bg-[#131720] p-3">
              <span className="text-[11px] text-slate-400">
                1ПМ {activeSettings.e1rmIncludeRir ? '(RIR)' : ''}
              </span>
              <div className="mt-1 text-base font-bold tabular-nums text-sky-300">
                {stats.bestE1rm !== null ? `${stats.bestE1rm} кг` : '—'}
              </div>
            </div>
          </div>

          {/* Chart Card */}
          <section className="mb-3.5 rounded-2xl border border-[#1E2534] bg-[#131720] p-3.5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex rounded-xl bg-[#0B0D11] p-1">
                <button
                  type="button"
                  onClick={() => setMetric('weight')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    effectiveMetric === 'weight'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Рабочий вес
                </button>
                {selectedEx.loadType === 'standard' && (
                  <button
                    type="button"
                    onClick={() => setMetric('e1rm')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      effectiveMetric === 'e1rm'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    1ПМ (e1RM)
                  </button>
                )}
              </div>

              {/* Goal editor */}
              {selectedEx.loadType !== 'band' && (
                <div className="flex items-center gap-1.5">
                  {editingGoal ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={goalDraft}
                        onChange={(e) => setGoalDraft(e.target.value)}
                        placeholder="90"
                        className="w-16 rounded-lg border border-amber-500/50 bg-[#0B0D11] px-2 py-1 text-xs tabular-nums text-amber-200 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={saveGoal}
                        className="rounded-lg bg-amber-400 p-1.5 text-slate-950"
                        aria-label="Сохранить цель"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setGoalDraft(
                          selectedEx.goalWeightKg !== undefined
                            ? String(selectedEx.goalWeightKg)
                            : ''
                        );
                        setEditingGoal(true);
                      }}
                      className="flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium tabular-nums text-amber-300"
                    >
                      <Target className="h-3.5 w-3.5" />
                      <span>
                        {selectedEx.goalWeightKg !== undefined
                          ? `Цель: ${selectedEx.goalWeightKg} кг`
                          : '+ Цель'}
                      </span>
                      <Edit3 className="h-3 w-3 opacity-75" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {selectedEx.loadType === 'standard' && (
              <div className="mb-2 flex items-center justify-end">
                <button
                  type="button"
                  onClick={toggleE1rmRir}
                  className="text-[11px] text-slate-400 underline decoration-slate-600 underline-offset-2 hover:text-sky-300"
                >
                  Формула 1ПМ:{' '}
                  {activeSettings.e1rmIncludeRir
                    ? 'Epley с учётом RIR'
                    : 'Классический Epley'}
                </button>
              </div>
            )}

            {chartData.filter((d) =>
              effectiveMetric === 'e1rm' ? d.e1rm !== null : d.weight !== null
            ).length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="#1E2534" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#64748B"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      domain={yDomain}
                      stroke="#64748B"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      unit=" кг"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0E121B',
                        borderColor: '#273247',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#F8FAFC'
                      }}
                      formatter={(val: unknown) => [
                        `${val} кг`,
                        effectiveMetric === 'e1rm' ? '1ПМ (e1RM)' : 'Рабочий вес'
                      ]}
                      labelFormatter={(lbl) => `Дата: ${lbl}`}
                    />
                    {selectedEx.goalWeightKg !== undefined && (
                      <ReferenceLine
                        y={selectedEx.goalWeightKg}
                        stroke="#F59E0B"
                        strokeDasharray="5 5"
                        label={{
                          value: `Цель ${selectedEx.goalWeightKg} кг`,
                          position: 'insideTopRight',
                          fill: '#FBBF24',
                          fontSize: 11
                        }}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey={effectiveMetric === 'e1rm' ? 'e1rm' : 'weight'}
                      stroke={effectiveMetric === 'e1rm' ? '#38BDF8' : '#34D399'}
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#0B0D11', strokeWidth: 2 }}
                      activeDot={{ r: 6 }}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-[#242D3E] text-center text-xs text-slate-500">
                <TrendingUp className="mb-1.5 h-6 w-6 opacity-50" />
                <p>Пока нет числовых записей для графика.</p>
                <p className="mt-0.5">Запиши тренировку — и кривая прогрессии появится здесь.</p>
              </div>
            )}
          </section>

          {/* History Table */}
          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              История по упражнению ({history.length})
            </h2>
            {history.length === 0 ? (
              <div className="rounded-2xl border border-[#1E2534] bg-[#131720] p-4 text-center text-xs text-slate-500">
                Записей пока нет.
              </div>
            ) : (
              <div className="space-y-2">
                {[...history].reverse().map(({ point, entry }, index) => (
                  <div
                    key={`${point.date}_${index}`}
                    className="rounded-2xl border border-[#1E2534] bg-[#131720] px-3.5 py-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold tabular-nums text-slate-400">
                          {formatDateRu(point.date)}
                        </span>
                        {point.isDeload && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                            DELOAD
                          </span>
                        )}
                      </div>
                      {point.e1rm !== null && (
                        <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-sky-300">
                          e1RM {point.e1rm} кг
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-slate-100">
                      {formatEntrySummary(entry)}
                    </div>
                    {point.note && (
                      <p className="mt-1.5 text-xs text-amber-200/80">
                        На след. раз: {point.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
