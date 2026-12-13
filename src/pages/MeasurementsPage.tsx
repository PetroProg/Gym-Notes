import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Plus, Ruler, Trash2, X } from 'lucide-react';
import { db } from '../db/database';
import { formatDateRu, getTodayIso } from '../domain/repsAndE1rm';
import { createId, type BodyMeasurement } from '../domain/types';

interface MeasurementsPageProps {
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

type MetricKey = 'weightKg' | 'waistCm' | 'chestCm' | 'bicepsCm' | 'thighCm';
type ChartView = 'combo' | MetricKey;

const METRIC_META: {
  key: MetricKey;
  label: string;
  unit: string;
  color: string;
  goodDirection: 'up' | 'down' | 'neutral';
}[] = [
  { key: 'weightKg', label: 'Вес тела', unit: 'кг', color: '#38BDF8', goodDirection: 'neutral' },
  { key: 'waistCm', label: 'Талия (пупок)', unit: 'см', color: '#F59E0B', goodDirection: 'down' },
  { key: 'chestCm', label: 'Грудь', unit: 'см', color: '#34D399', goodDirection: 'up' },
  { key: 'bicepsCm', label: 'Бицепс', unit: 'см', color: '#A78BFA', goodDirection: 'up' },
  { key: 'thighCm', label: 'Бедро', unit: 'см', color: '#FB7185', goodDirection: 'up' }
];

function parseOptionalNumber(raw: string, min: number, max: number): number | undefined {
  const cleaned = raw.replace(',', '.').trim();
  if (!cleaned) return undefined;
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num < min || num > max) return undefined;
  return Math.round(num * 10) / 10;
}

export function MeasurementsPage({ onNotify }: MeasurementsPageProps) {
  const measurements = useLiveQuery(
    () => db.bodyMeasurements.orderBy('date').toArray(),
    []
  );

  const [chartView, setChartView] = useState<ChartView>('combo');
  const [showAddForm, setShowAddForm] = useState(false);

  const [date, setDate] = useState(getTodayIso());
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [chest, setChest] = useState('');
  const [biceps, setBiceps] = useState('');
  const [thigh, setThigh] = useState('');
  const [note, setNote] = useState('');

  const sortedAsc = useMemo(() => measurements ?? [], [measurements]);
  const sortedDesc = useMemo(() => [...sortedAsc].reverse(), [sortedAsc]);

  // Latest & previous value per metric
  const metricSummary = useMemo(() => {
    const map: Record<
      MetricKey,
      { latest?: number; latestDate?: string; delta?: number }
    > = {
      weightKg: {},
      waistCm: {},
      chestCm: {},
      bicepsCm: {},
      thighCm: {}
    };

    for (const meta of METRIC_META) {
      const entries = sortedAsc.filter((m) => m[meta.key] !== undefined);
      if (entries.length > 0) {
        const last = entries[entries.length - 1];
        const prev = entries.length > 1 ? entries[entries.length - 2] : undefined;
        const latestVal = last[meta.key]!;
        const prevVal = prev ? prev[meta.key] : undefined;
        map[meta.key] = {
          latest: latestVal,
          latestDate: last.date,
          delta:
            prevVal !== undefined
              ? Math.round((latestVal - prevVal) * 10) / 10
              : undefined
        };
      }
    }
    return map;
  }, [sortedAsc]);

  // Weekly weight pace (kg/week) between last two weight records
  const weightPacePerWeek = useMemo(() => {
    const withWeight = sortedAsc.filter((m) => m.weightKg !== undefined);
    if (withWeight.length < 2) return null;
    const prev = withWeight[withWeight.length - 2];
    const last = withWeight[withWeight.length - 1];
    const daysDiff =
      (new Date(last.date).getTime() - new Date(prev.date).getTime()) /
      (1000 * 60 * 60 * 24);
    if (daysDiff <= 0) return null;
    const weeks = daysDiff / 7;
    return Math.round(((last.weightKg! - prev.weightKg!) / weeks) * 100) / 100;
  }, [sortedAsc]);

  const chartData = useMemo(
    () =>
      sortedAsc.map((m) => ({
        date: m.date,
        label: formatDateRu(m.date).slice(0, 5),
        weightKg: m.weightKg ?? null,
        waistCm: m.waistCm ?? null,
        chestCm: m.chestCm ?? null,
        bicepsCm: m.bicepsCm ?? null,
        thighCm: m.thighCm ?? null
      })),
    [sortedAsc]
  );

  function openNewForm() {
    setDate(getTodayIso());
    setWeight(
      metricSummary.weightKg.latest !== undefined
        ? String(metricSummary.weightKg.latest)
        : ''
    );
    setWaist('');
    setChest('');
    setBiceps('');
    setThigh('');
    setNote('');
    setShowAddForm(true);
  }

  async function handleAddMeasurement(e: React.FormEvent) {
    e.preventDefault();
    const record: BodyMeasurement = {
      id: createId('bm'),
      date: date || getTodayIso(),
      weightKg: parseOptionalNumber(weight, 20, 300),
      waistCm: parseOptionalNumber(waist, 30, 250),
      chestCm: parseOptionalNumber(chest, 40, 250),
      bicepsCm: parseOptionalNumber(biceps, 15, 100),
      thighCm: parseOptionalNumber(thigh, 25, 150),
      note: note.trim() || undefined
    };

    const hasAnyMetric =
      record.weightKg !== undefined ||
      record.waistCm !== undefined ||
      record.chestCm !== undefined ||
      record.bicepsCm !== undefined ||
      record.thighCm !== undefined;

    if (!hasAnyMetric) {
      onNotify('Введи хотя бы один корректный замер', 'error');
      return;
    }

    await db.bodyMeasurements.put(record);
    setShowAddForm(false);
    onNotify('Замер сохранён');
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Удалить этот замер из истории?')) return;
    await db.bodyMeasurements.delete(id);
    onNotify('Замер удалён');
  }

  function renderDeltaBadge(delta: number | undefined, unit: string, goodDirection: 'up' | 'down' | 'neutral') {
    if (delta === undefined) return null;
    if (delta === 0) {
      return (
        <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[11px] tabular-nums text-slate-400">
          0 {unit}
        </span>
      );
    }
    const sign = delta > 0 ? '+' : '';
    let colorClass = 'bg-sky-500/15 text-sky-300';
    if (goodDirection === 'up') {
      colorClass =
        delta > 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300';
    } else if (goodDirection === 'down') {
      colorClass =
        delta < 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300';
    }

    return (
      <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${colorClass}`}>
        {sign}
        {delta} {unit}
      </span>
    );
  }

  const activeMetricMeta = METRIC_META.find((m) => m.key === chartView);

  return (
    <div className="mx-auto max-w-lg px-3.5 pt-3 pb-28">
      <header className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-50">Замеры тела</h1>
          <p className="text-xs text-slate-400">
            Вес, талия, грудь, бицепс, бедро и темп набора
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 text-xs font-bold text-slate-950 shadow-sm shadow-sky-500/20 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>Замер</span>
        </button>
      </header>

      {/* 5 Metric KPI Cards */}
      <section className="mb-3.5 space-y-2">
        {/* Weight featured full-width card */}
        <div className="rounded-2xl border border-sky-500/25 bg-[#121926] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-sky-300">Вес тела</span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums text-slate-50">
                  {metricSummary.weightKg.latest !== undefined
                    ? `${metricSummary.weightKg.latest} кг`
                    : '—'}
                </span>
                {renderDeltaBadge(metricSummary.weightKg.delta, 'кг', 'neutral')}
              </div>
            </div>
            <div className="text-right">
              {weightPacePerWeek !== null && (
                <div className="rounded-lg border border-[#253147] bg-[#0B0D11] px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-200">
                  {weightPacePerWeek > 0 ? '+' : ''}
                  {weightPacePerWeek} кг/нед
                </div>
              )}
              {metricSummary.weightKg.latestDate && (
                <div className="mt-1 text-[11px] tabular-nums text-slate-500">
                  от {formatDateRu(metricSummary.weightKg.latestDate)}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Remaining 4 body circumferences in 2x2 grid */}
        <div className="grid grid-cols-2 gap-2">
          {METRIC_META.slice(1).map((meta) => {
            const summary = metricSummary[meta.key];
            return (
              <div
                key={meta.key}
                className="rounded-2xl border border-[#1E2534] bg-[#131720] p-3"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-slate-400">{meta.label}</span>
                  {renderDeltaBadge(summary.delta, meta.unit, meta.goodDirection)}
                </div>
                <div className="mt-1.5 text-lg font-bold tabular-nums text-slate-50">
                  {summary.latest !== undefined ? `${summary.latest} ${meta.unit}` : '—'}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Trend Chart */}
      <section className="mb-4 rounded-2xl border border-[#1E2534] bg-[#131720] p-3.5">
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setChartView('combo')}
            className={`shrink-0 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
              chartView === 'combo'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-[#0B0D11] text-slate-400 hover:text-slate-200'
            }`}
          >
            Вес + Талия
          </button>
          {METRIC_META.map((meta) => (
            <button
              key={meta.key}
              type="button"
              onClick={() => setChartView(meta.key)}
              className={`shrink-0 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                chartView === meta.key
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-[#0B0D11] text-slate-400 hover:text-slate-200'
              }`}
            >
              {meta.label.split(' ')[0]}
            </button>
          ))}
        </div>

        {chartData.length > 0 ? (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#1E2534" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                {chartView === 'combo' ? (
                  <>
                    <YAxis
                      yAxisId="left"
                      domain={['dataMin - 2', 'dataMax + 2']}
                      stroke="#38BDF8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={['dataMin - 3', 'dataMax + 3']}
                      stroke="#F59E0B"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0E121B',
                        borderColor: '#273247',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#F8FAFC'
                      }}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="weightKg"
                      name="Вес (кг)"
                      stroke="#38BDF8"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#0B0D11', strokeWidth: 2 }}
                      connectNulls
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="waistCm"
                      name="Талия (см)"
                      stroke="#F59E0B"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#0B0D11', strokeWidth: 2 }}
                      connectNulls
                    />
                  </>
                ) : (
                  <>
                    <YAxis
                      domain={['dataMin - 2', 'dataMax + 2']}
                      stroke="#64748B"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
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
                        `${val} ${activeMetricMeta?.unit ?? ''}`,
                        activeMetricMeta?.label ?? ''
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey={chartView}
                      stroke={activeMetricMeta?.color ?? '#38BDF8'}
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#0B0D11', strokeWidth: 2 }}
                      connectNulls
                    />
                  </>
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-40 flex-col items-center justify-center text-xs text-slate-500">
            <Ruler className="mb-1.5 h-6 w-6 opacity-50" />
            Нет замеров для графика
          </div>
        )}
      </section>

      {/* History list */}
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          История замеров ({sortedDesc.length})
        </h2>
        <div className="space-y-2">
          {sortedDesc.map((m) => (
            <div
              key={m.id}
              className="rounded-2xl border border-[#1E2534] bg-[#131720] px-3.5 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold tabular-nums text-slate-300">
                  {formatDateRu(m.date)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(m.id)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                  aria-label="Удалить замер"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-slate-200">
                {m.weightKg !== undefined && (
                  <span>
                    <span className="text-slate-500">Вес:</span>{' '}
                    <strong className="text-sky-300">{m.weightKg} кг</strong>
                  </span>
                )}
                {m.waistCm !== undefined && (
                  <span>
                    <span className="text-slate-500">Талия:</span>{' '}
                    <strong className="text-amber-300">{m.waistCm} см</strong>
                  </span>
                )}
                {m.chestCm !== undefined && (
                  <span>
                    <span className="text-slate-500">Грудь:</span> {m.chestCm} см
                  </span>
                )}
                {m.bicepsCm !== undefined && (
                  <span>
                    <span className="text-slate-500">Бицепс:</span> {m.bicepsCm} см
                  </span>
                )}
                {m.thighCm !== undefined && (
                  <span>
                    <span className="text-slate-500">Бедро:</span> {m.thighCm} см
                  </span>
                )}
              </div>
              {m.note && <p className="mt-1 text-[11px] text-slate-400">{m.note}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* Add Measurement Modal */}
      {showAddForm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center">
          <form
            onSubmit={handleAddMeasurement}
            className="w-full max-w-lg rounded-3xl border border-[#263042] bg-[#131720] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-50">Новый замер тела</h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-3 text-xs text-slate-400">
              Можно заполнить только вес или все 5 параметров сразу.
            </p>

            <div className="space-y-2.5">
              <label className="block">
                <span className="mb-1 block text-xs text-slate-400">Дата</span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm tabular-nums text-slate-100"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label>
                  <span className="mb-1 block text-xs text-slate-400">Вес (кг)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    placeholder="91.5"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm tabular-nums text-slate-100"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs text-slate-400">Талия (см)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={waist}
                    onChange={(e) => setWaist(e.target.value)}
                    placeholder="100"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm tabular-nums text-slate-100"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs text-slate-400">Грудь (см)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={chest}
                    onChange={(e) => setChest(e.target.value)}
                    placeholder="110"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm tabular-nums text-slate-100"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs text-slate-400">Бицепс (см)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={biceps}
                    onChange={(e) => setBiceps(e.target.value)}
                    placeholder="40"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm tabular-nums text-slate-100"
                  />
                </label>
                <label className="col-span-2">
                  <span className="mb-1 block text-xs text-slate-400">Бедро (см)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={thigh}
                    onChange={(e) => setThigh(e.target.value)}
                    placeholder="65"
                    className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm tabular-nums text-slate-100"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs text-slate-400">Комментарий</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Например: утром натощак / без пампа"
                  className="w-full min-h-[42px] rounded-xl border border-[#273042] bg-[#0B0D11] px-3 text-sm text-slate-100"
                />
              </label>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[46px] rounded-xl border border-slate-700 px-4 text-sm text-slate-300"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-xl bg-sky-500 text-sm font-bold text-slate-950"
              >
                Сохранить замер
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
