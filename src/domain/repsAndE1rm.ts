import type { ExerciseLogEntry, LoadType } from './types';

export interface ParsedReps {
  sets: number[];
  setCount: number;
  bestReps: number | null;
  avgReps: number | null;
  totalReps: number;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Parses gym rep strings such as:
 * - "9, 9, 8" -> [9, 9, 8]
 * - "3×10" / "3x10" / "3х10" / "3*10" -> [10, 10, 10]
 * - "3×8–10" -> [10, 10, 10] (uses upper achieved reps)
 * - "10 / 9 / 8" -> [10, 9, 8]
 * - "6" -> [6]
 */
export function parseRepsInput(raw: string): ParsedReps {
  const cleaned = raw.trim();
  if (!cleaned) {
    return { sets: [], setCount: 0, bestReps: null, avgReps: null, totalReps: 0 };
  }

  // Pattern: "<sets> x <reps>" or "<sets> x <min>-<max>" (supports x, X, ×, Cyrillic х/Х, *)
  const multMatch = cleaned.match(
    /^(\d{1,2})\s*[xX×хХ*]\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?$/
  );
  if (multMatch) {
    const setCount = Math.min(Math.max(Number(multMatch[1]), 1), 20);
    const low = Number(multMatch[2]);
    const high = multMatch[3] ? Number(multMatch[3]) : low;
    const repVal = Math.max(low, high);
    if (repVal > 0 && repVal <= 200) {
      const sets = Array.from({ length: setCount }, () => repVal);
      return {
        sets,
        setCount,
        bestReps: repVal,
        avgReps: repVal,
        totalReps: repVal * setCount
      };
    }
  }

  // Comma / slash / space / semicolon separated list of rep counts
  const tokens = cleaned
    .split(/[,;/\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const sets: number[] = [];
  for (const token of tokens) {
    // Allow range like "8-10"
    const rangeMatch = token.match(/^(\d{1,3})[-–—](\d{1,3})$/);
    if (rangeMatch) {
      const val = Math.max(Number(rangeMatch[1]), Number(rangeMatch[2]));
      if (val > 0 && val <= 200) {
        sets.push(val);
      }
      continue;
    }

    if (/^\d{1,3}$/.test(token)) {
      const val = Number(token);
      if (val > 0 && val <= 200) {
        sets.push(val);
      }
    }
  }

  if (sets.length === 0) {
    return { sets: [], setCount: 0, bestReps: null, avgReps: null, totalReps: 0 };
  }

  const totalReps = sets.reduce((sum, n) => sum + n, 0);
  const bestReps = Math.max(...sets);
  const avgReps = round1(totalReps / sets.length);

  return {
    sets,
    setCount: sets.length,
    bestReps,
    avgReps,
    totalReps
  };
}

/**
 * Epley e1RM formula:
 * - Classic: weight * (1 + bestReps / 30)
 * - RIR-adjusted: weight * (1 + (bestReps + rir) / 30)
 * Returns exact weight when effectiveReps === 1.
 * Returns null for non-standard loads (added weight / resistance bands).
 */
export function calculateE1rm(
  weightKg: number | null,
  bestReps: number | null,
  rir: number | null,
  includeRir: boolean,
  loadType: LoadType = 'standard'
): number | null {
  if (loadType !== 'standard') return null;
  if (weightKg === null || weightKg <= 0) return null;
  if (bestReps === null || bestReps <= 0) return null;

  const safeRir = includeRir && rir !== null && rir >= 0 ? Math.min(rir, 5) : 0;
  const effectiveReps = bestReps + safeRir;

  if (effectiveReps <= 1) {
    return round1(weightKg);
  }

  return round1(weightKg * (1 + effectiveReps / 30));
}

export function formatWeight(
  loadType: LoadType,
  weightKg: number | null,
  bandLabel?: string
): string {
  if (loadType === 'band') {
    const label = bandLabel?.trim();
    if (label) return label;
    if (weightKg !== null && weightKg > 0) return `+${weightKg} кг`;
    return 'свой вес';
  }

  if (loadType === 'added') {
    if (weightKg === null || weightKg === 0) return 'свой вес';
    return `+${weightKg} кг`;
  }

  if (weightKg === null) return '—';
  return `${weightKg} кг`;
}

export function formatEntrySummary(
  entry: Pick<ExerciseLogEntry, 'loadType' | 'weightKg' | 'bandLabel' | 'repsRaw' | 'rir' | 'skipped'>
): string {
  if (entry.skipped) return 'пропущено';
  const loadStr = formatWeight(entry.loadType, entry.weightKg, entry.bandLabel);
  const repsStr = entry.repsRaw.trim();
  const base = repsStr ? `${loadStr} × ${repsStr}` : loadStr;
  if (entry.rir !== null) {
    return `${base} · RIR ${entry.rir}`;
  }
  return base;
}

export function formatDateRu(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
