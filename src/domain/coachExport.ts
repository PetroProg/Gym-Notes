import { formatDateRu, formatEntrySummary } from './repsAndE1rm';
import type { BodyMeasurement, WorkoutLog } from './types';

export interface CoachExportOptions {
  e1rmIncludeRir: boolean;
  latestMeasurement?: BodyMeasurement | null;
  previousMeasurement?: BodyMeasurement | null;
}

function formatDelta(current?: number, previous?: number, unit = ''): string {
  if (current === undefined) return '';
  const suffix = unit ? ` ${unit}` : '';
  if (previous === undefined) {
    return `${current}${suffix}`;
  }
  const diff = Math.round((current - previous) * 10) / 10;
  if (diff === 0) return `${current}${suffix} (=)`;
  const sign = diff > 0 ? '+' : '';
  return `${current}${suffix} (${sign}${diff})`;
}

export function buildCoachReport(
  log: WorkoutLog,
  options: CoachExportOptions
): string {
  const lines: string[] = [];
  const deloadTag = log.isDeload ? ' [DELOAD]' : '';

  lines.push(`## Тренировка: ${log.dayName} — ${formatDateRu(log.date)}${deloadTag}`);

  if (log.jointFeelNote.trim()) {
    lines.push(`**Самочувствие / суставы:** ${log.jointFeelNote.trim()}`);
  }

  lines.push('');

  for (const entry of log.entries) {
    if (entry.skipped) {
      lines.push(`- **${entry.exerciseName}:** пропущено`);
    } else {
      const currentSummary = formatEntrySummary(entry);
      const e1rmVal = options.e1rmIncludeRir ? entry.e1rmRir : entry.e1rmClassic;
      const e1rmPart =
        e1rmVal !== null
          ? ` · e1RM${options.e1rmIncludeRir ? '(RIR)' : ''} ${e1rmVal} кг`
          : '';

      if (entry.prevSummary && entry.prevSummary.trim() !== '') {
        lines.push(
          `- **${entry.exerciseName}:** ${entry.prevSummary} → **${currentSummary}**${e1rmPart}`
        );
      } else {
        lines.push(`- **${entry.exerciseName}:** **${currentSummary}**${e1rmPart}`);
      }
    }

    if (entry.newNextNote && entry.newNextNote.trim()) {
      lines.push(`  - *На след. раз:* ${entry.newNextNote.trim()}`);
    }
  }

  const m = options.latestMeasurement;
  if (m) {
    const prev = options.previousMeasurement ?? undefined;
    const parts: string[] = [];
    if (m.weightKg !== undefined) {
      parts.push(`Вес: ${formatDelta(m.weightKg, prev?.weightKg, 'кг')}`);
    }
    if (m.waistCm !== undefined) {
      parts.push(`Талия: ${formatDelta(m.waistCm, prev?.waistCm, 'см')}`);
    }
    if (m.chestCm !== undefined) {
      parts.push(`Грудь: ${formatDelta(m.chestCm, prev?.chestCm, 'см')}`);
    }
    if (m.bicepsCm !== undefined) {
      parts.push(`Бицепс: ${formatDelta(m.bicepsCm, prev?.bicepsCm, 'см')}`);
    }
    if (m.thighCm !== undefined) {
      parts.push(`Бедро: ${formatDelta(m.thighCm, prev?.thighCm, 'см')}`);
    }

    if (parts.length > 0) {
      lines.push('');
      lines.push(`### Последний замер тела (${formatDateRu(m.date)})`);
      lines.push(parts.join(' · '));
    }
  }

  return lines.join('\n');
}
