import { z } from 'zod';

export const LOAD_TYPES = ['standard', 'added', 'band'] as const;
export type LoadType = (typeof LOAD_TYPES)[number];

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const workoutDaySchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  shortLabel: z.string().min(1).max(12),
  subtitle: z.string().max(180),
  order: z.number().int().min(0).max(100),
  dayNote: z.string().max(1000)
});

export const exerciseSchema = z.object({
  id: z.string().min(1).max(80),
  dayId: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  order: z.number().int().min(0).max(200),
  loadType: z.enum(LOAD_TYPES),
  restHint: z.string().max(60),
  goalWeightKg: z.number().min(0).max(1000).optional(),
  techniqueCue: z.string().max(1000),
  nextWorkoutNote: z.string().max(1000)
});

export const exerciseLogEntrySchema = z.object({
  exerciseId: z.string().min(1).max(80),
  exerciseName: z.string().min(1).max(160),
  loadType: z.enum(LOAD_TYPES),
  weightKg: z.number().min(0).max(1000).nullable(),
  bandLabel: z.string().max(120).optional(),
  repsRaw: z.string().max(80),
  bestReps: z.number().int().min(0).max(200).nullable(),
  rir: z.number().min(0).max(5).nullable(),
  e1rmClassic: z.number().min(0).max(2000).nullable(),
  e1rmRir: z.number().min(0).max(2000).nullable(),
  prevSummary: z.string().max(240).optional(),
  noteUsed: z.string().max(1000).optional(),
  newNextNote: z.string().max(1000).optional(),
  skipped: z.boolean().optional()
});

export const workoutLogSchema = z.object({
  id: z.string().min(1).max(80),
  dayId: z.string().min(1).max(80),
  dayName: z.string().min(1).max(120),
  date: z.string().regex(isoDateRegex, 'Дата должна быть в формате YYYY-MM-DD'),
  isDeload: z.boolean(),
  jointFeelNote: z.string().max(1000),
  dayNoteSnapshot: z.string().max(1000),
  entries: z.array(exerciseLogEntrySchema).max(60),
  createdAt: z.string().min(1).max(60)
});

export const bodyMeasurementSchema = z.object({
  id: z.string().min(1).max(80),
  date: z.string().regex(isoDateRegex, 'Дата должна быть в формате YYYY-MM-DD'),
  weightKg: z.number().min(20).max(300).optional(),
  waistCm: z.number().min(30).max(250).optional(),
  chestCm: z.number().min(40).max(250).optional(),
  bicepsCm: z.number().min(15).max(100).optional(),
  thighCm: z.number().min(25).max(150).optional(),
  note: z.string().max(500).optional()
});

export const appSettingsSchema = z.object({
  id: z.literal('singleton'),
  e1rmIncludeRir: z.boolean(),
  includeBodyInExport: z.boolean()
});

export const backupPayloadSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1).max(60),
  workoutDays: z.array(workoutDaySchema).max(30),
  exercises: z.array(exerciseSchema).max(300),
  workoutLogs: z.array(workoutLogSchema).max(5000),
  bodyMeasurements: z.array(bodyMeasurementSchema).max(2000),
  settings: appSettingsSchema.optional()
});

export type WorkoutDay = z.infer<typeof workoutDaySchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
export type ExerciseLogEntry = z.infer<typeof exerciseLogEntrySchema>;
export type WorkoutLog = z.infer<typeof workoutLogSchema>;
export type BodyMeasurement = z.infer<typeof bodyMeasurementSchema>;
export type AppSettings = z.infer<typeof appSettingsSchema>;
export type BackupPayload = z.infer<typeof backupPayloadSchema>;

export const MAX_BACKUP_BYTES = 2 * 1024 * 1024; // 2 MB

export type BackupParseResult =
  | { ok: true; data: BackupPayload }
  | { ok: false; error: string };

export function parseBackupJson(rawText: string): BackupParseResult {
  if (rawText.length === 0) {
    return { ok: false, error: 'Файл пустой.' };
  }
  if (new TextEncoder().encode(rawText).byteLength > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'Файл превышает лимит 2 МБ.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Некорректный JSON-синтаксис файла.' };
  }

  const result = backupPayloadSchema.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const path = firstIssue?.path.join('.') || 'root';
    return {
      ok: false,
      error: `Ошибка валидации (${path}): ${firstIssue?.message ?? 'неверная структура бэкапа'}`
    };
  }

  return { ok: true, data: result.data };
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
