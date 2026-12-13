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
      onNotify('Цель убрана');
      return;
    }
    const parsed = Number.parseFloat(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
      onNotify('Введи вес от 1 до 1000 кг', 'error');
      return;
    }
    await db.exercises.update(selectedEx.id, { goalWeightKg: Math.round(parsed * 10) / 10 });
    setEditingGoal(false);
    onNotify(`Цель: ${Math.round(parsed * 10) / 10} кг`);
  }

  const effectiveMetric = selectedEx?.loadType === 'standard' ? metric : 'weight';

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
        <h1 className="text-lg font-bold tracking-tight text-zinc-100">Прогресс</h1>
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
                    ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-300'
                    : 'border-[#26262A] bg-[#161618] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {ex.name.split('(')[0].trim()}
              </button>
            );
          })}
        </div>
      )}

      {/* Exercise selector */}
      <div className="mb-3">
        <select
          value={selectedExId}
          onChange={(e) => {
            setSelectedExId(e.target.value);
            setEditingGoal(false);
          }}
          className="w-full min-h-[42px] rounded-2xl border border-[#2C2C32] bg-[#161618] px-3.5 text-sm font-semibold text-zinc-100 focus:border-emerald-500/70 focus:outline-none"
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
            <div className="rounded-2xl border border-[#26262A] bg-[#161618] p-3">
              <span className="text-[11px] text-zinc-500">Последний</span>
              <div className="mt-1 text-base font-bold tabular-nums text-zinc-100">
                {stats.latestWeight !== null ? `${stats.latestWeight} кг` : '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-[#26262A] bg-[#161618] p-3">
              <span className="text-[11px] text-zinc-500">Макс</span>
              <div className="mt-1 text-base font-bold tabular-nums text-emerald-400">
                {stats.maxWeight !== null ? `${stats.maxWeight} кг` : '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-[#26262A] bg-[#161618] p-3">
              <span className="text-[11px] text-zinc-500">
                1ПМ{activeSettings.e1rmIncludeRir ? ' · RIR' : ''}
              </span>
              <div className="mt-1 text-base font-bold tabular-nums text-orange-300">
                {stats.bestE1rm !== null ? `${stats.bestE1rm} кг` : '—'}
              </div>
            </div>
          </div>

          {/* Chart Card */}
          <section className="mb-3.5 rounded-2xl border border-[#26262A] bg-[#161618] p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex rounded-xl bg-[#101012] p-1">
                <button
                  type="button"
                  onClick={() => setMetric('weight')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    effectiveMetric === 'weight'
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Вес
                </button>
                {selectedEx.loadType === 'standard' && (
                  <button
                    type="button"
                    onClick={() => setMetric('e1rm')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      effectiveMetric === 'e1rm'
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    1ПМ
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {selectedEx.loadType === 'standard' && effectiveMetric === 'e1rm' && (
                  <button
                    type="button"
                    onClick={toggleE1rmRir}
                    className="rounded-xl border border-[#2C2C32] bg-[#101012] px-2.5 py-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-200"
                  >
                    {activeSettings.e1rmIncludeRir ? 'с RIR' : 'без RIR'}
                  </button>
                )}

                {selectedEx.loadType !== 'band' && (
                  <>
                    {editingGoal ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={goalDraft}
                          onChange={(e) => setGoalDraft(e.target.value)}
                          placeholder="90"
                          className="w-16 rounded-lg border border-amber-500/50 bg-[#101012] px-2 py-1 text-xs tabular-nums text-amber-200 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={saveGoal}
                          className="rounded-lg bg-amber-400 p-1.5 text-zinc-950"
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
                            ? `${selectedEx.goalWeightKg} кг`
                            : 'Цель'}
                        </span>
                        <Edit3 className="h-3 w-3 opacity-75" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {chartData.filter((d) =>
              effectiveMetric === 'e1rm' ? d.e1rm !== null : d.weight !== null
            ).length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="#26262A" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#71717A"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      domain={yDomain}
                      stroke="#71717A"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      unit=" кг"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#161618',
                        borderColor: '#323238',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#F4F4F5'
                      }}
                      formatter={(val: unknown) => [
                        `${val} кг`,
                        effectiveMetric === 'e1rm' ? '1ПМ' : 'Вес'
                      ]}
                      labelFormatter={(lbl) => `${lbl}`}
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
                      stroke={effectiveMetric === 'e1rm' ? '#FB923C' : '#34D399'}
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#0C0C0E', strokeWidth: 2 }}
                      activeDot={{ r: 6 }}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-[#2C2C32] text-center text-xs text-zinc-500">
                <TrendingUp className="mb-1.5 h-5 w-5 opacity-50" />
                <span>Нет данных</span>
              </div>
            )}
          </section>

          {/* History list */}
          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              История ({history.length})
            </h2>
            {history.length === 0 ? (
              <div className="rounded-2xl border border-[#26262A] bg-[#161618] p-4 text-center text-xs text-zinc-500">
                Записей нет
              </div>
            ) : (
              <div className="space-y-2">
                {[...history].reverse().map(({ point, entry }, index) => (
                  <div
                    key={`${point.date}_${index}`}
                    className="rounded-2xl border border-[#26262A] bg-[#161618] px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold tabular-nums text-zinc-400">
                          {formatDateRu(point.date)}
                        </span>
                        {point.isDeload && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                            DELOAD
                          </span>
                        )}
                      </div>
                      {point.e1rm !== null && (
                        <span className="rounded-md bg-[#202024] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-300">
                          1ПМ {point.e1rm}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-zinc-100">
                      {formatEntrySummary(entry)}
                    </div>
                    {point.note && (
                      <p className="mt-1 text-xs text-amber-200/80">→ {point.note}</p>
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
