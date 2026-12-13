import { describe, expect, it } from 'vitest';
import { calculateE1rm, formatEntrySummary, formatWeight, parseRepsInput } from './repsAndE1rm';
import { parseBackupJson, MAX_BACKUP_BYTES } from './types';
import { buildCoachReport } from './coachExport';
import type { WorkoutLog } from './types';

describe('parseRepsInput', () => {
  it('parses comma-separated sets', () => {
    expect(parseRepsInput('9, 9, 8')).toEqual({
      sets: [9, 9, 8],
      setCount: 3,
      bestReps: 9,
      avgReps: 8.7,
      totalReps: 26
    });
  });

  it('parses 3×10 and cyrillic 3х10 notations', () => {
    expect(parseRepsInput('3×10').sets).toEqual([10, 10, 10]);
    expect(parseRepsInput('3x12').bestReps).toBe(12);
    expect(parseRepsInput('4х8-10')).toEqual({
      sets: [10, 10, 10, 10],
      setCount: 4,
      bestReps: 10,
      avgReps: 10,
      totalReps: 40
    });
  });

  it('handles empty and invalid inputs gracefully', () => {
    expect(parseRepsInput('')).toEqual({
      sets: [],
      setCount: 0,
      bestReps: null,
      avgReps: null,
      totalReps: 0
    });
    expect(parseRepsInput('abc')).toEqual({
      sets: [],
      setCount: 0,
      bestReps: null,
      avgReps: null,
      totalReps: 0
    });
  });
});

describe('calculateE1rm', () => {
  it('calculates classic and RIR-adjusted Epley', () => {
    expect(calculateE1rm(80, 4, 1, false, 'standard')).toBe(90.7);
    expect(calculateE1rm(80, 4, 1, true, 'standard')).toBe(93.3);
    expect(calculateE1rm(90, 6, 3.5, true, 'standard')).toBe(118.5);
  });

  it('returns exact weight for a true 1RM single', () => {
    expect(calculateE1rm(90, 1, 0, true, 'standard')).toBe(90);
    expect(calculateE1rm(90, 1, 0, false, 'standard')).toBe(90);
  });

  it('returns null for added weight or band exercises', () => {
    expect(calculateE1rm(20, 10, 2, true, 'added')).toBeNull();
    expect(calculateE1rm(0, 8, 2, true, 'band')).toBeNull();
  });
});

describe('formatWeight and formatEntrySummary', () => {
  it('formats standard, added, and band loads cleanly', () => {
    expect(formatWeight('standard', 82.5)).toBe('82.5 кг');
    expect(formatWeight('added', 20)).toBe('+20 кг');
    expect(formatWeight('added', 0)).toBe('свой вес');
    expect(formatWeight('band', null, 'тонкая 1 см')).toBe('тонкая 1 см');
    expect(
      formatEntrySummary({
        loadType: 'standard',
        weightKg: 82.5,
        repsRaw: '3, 3, 3',
        rir: 1
      })
    ).toBe('82.5 кг × 3, 3, 3 · RIR 1');
  });
});

describe('parseBackupJson', () => {
  it('accepts valid v1 backup payload', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-13T12:00:00.000Z',
      workoutDays: [
        {
          id: 'day_1',
          name: 'Среда',
          shortLabel: 'Ср',
          subtitle: 'Верх',
          order: 0,
          dayNote: 'Разминка'
        }
      ],
      exercises: [],
      workoutLogs: [],
      bodyMeasurements: [
        { id: 'm1', date: '2026-12-13', weightKg: 91.5, waistCm: 100 }
      ]
    });

    const parsed = parseBackupJson(raw);
    expect(parsed.ok).toBe(true);
  });

  it('rejects malformed dates, invalid schema versions, and oversized payloads', () => {
    expect(parseBackupJson('{bad json').ok).toBe(false);
    expect(
      parseBackupJson(
        JSON.stringify({
          schemaVersion: 2,
          exportedAt: '2026-12-13',
          workoutDays: [],
          exercises: [],
          workoutLogs: [],
          bodyMeasurements: []
        })
      ).ok
    ).toBe(false);

    expect(
      parseBackupJson(
        JSON.stringify({
          schemaVersion: 1,
          exportedAt: '2026-12-13',
          workoutDays: [],
          exercises: [],
          workoutLogs: [],
          bodyMeasurements: [{ id: 'm1', date: '13.12.2026', weightKg: 91.5 }]
        })
      ).ok
    ).toBe(false);

    const huge = ' '.repeat(MAX_BACKUP_BYTES + 10);
    expect(parseBackupJson(huge).ok).toBe(false);
  });
});

describe('buildCoachReport', () => {
  it('generates compact markdown with deload badge, joints note, diffs, next notes, and measurements', () => {
    const log: WorkoutLog = {
      id: 'log_1',
      dayId: 'day_wed',
      dayName: 'Среда — Тяжёлый верх',
      date: '2026-12-16',
      isDeload: false,
      jointFeelNote: 'Запястья отлично, плечо без хруста',
      dayNoteSnapshot: 'Ротация плеча',
      createdAt: '2026-12-16T18:00:00.000Z',
      entries: [
        {
          exerciseId: 'ex_bench',
          exerciseName: 'Жим штанги лёжа',
          loadType: 'standard',
          weightKg: 82.5,
          repsRaw: '3, 3, 3',
          bestReps: 3,
          rir: 1,
          e1rmClassic: 90.8,
          e1rmRir: 93.5,
          prevSummary: '80 кг × 4, 4, 3, 3 · RIR 1',
          newNextNote: '23 дек — 85 кг 3×2'
        }
      ]
    };

    const md = buildCoachReport(log, {
      e1rmIncludeRir: true,
      latestMeasurement: {
        id: 'm2',
        date: '2026-12-13',
        weightKg: 91.5,
        waistCm: 100
      },
      previousMeasurement: {
        id: 'm1',
        date: '2026-11-13',
        weightKg: 92.5
      }
    });

    expect(md).toContain('## Тренировка: Среда — Тяжёлый верх — 16.12.2026');
    expect(md).toContain('**Самочувствие / суставы:** Запястья отлично');
    expect(md).toContain('80 кг × 4, 4, 3, 3 · RIR 1 → **82.5 кг × 3, 3, 3 · RIR 1** · e1RM(RIR) 93.5 кг');
    expect(md).toContain('*На след. раз:* 23 дек — 85 кг 3×2');
    expect(md).toContain('Вес: 91.5 кг (-1) · Талия: 100 см');
  });
});
