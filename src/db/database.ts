import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  BackupPayload,
  BodyMeasurement,
  Exercise,
  WorkoutDay,
  WorkoutLog
} from '../domain/types';

export class GymNotesDB extends Dexie {
  workoutDays!: Table<WorkoutDay, string>;
  exercises!: Table<Exercise, string>;
  workoutLogs!: Table<WorkoutLog, string>;
  bodyMeasurements!: Table<BodyMeasurement, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('GymNotesDB');
    this.version(1).stores({
      workoutDays: 'id, order',
      exercises: 'id, dayId, order',
      workoutLogs: 'id, dayId, date, createdAt',
      bodyMeasurements: 'id, date',
      settings: 'id'
    });
  }
}

export const db = new GymNotesDB();

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'singleton',
  e1rmIncludeRir: true,
  includeBodyInExport: true
};

export async function exportDatabaseBackup(): Promise<BackupPayload> {
  const [workoutDays, exercises, workoutLogs, bodyMeasurements, settings] =
    await Promise.all([
      db.workoutDays.orderBy('order').toArray(),
      db.exercises.orderBy('order').toArray(),
      db.workoutLogs.orderBy('date').toArray(),
      db.bodyMeasurements.orderBy('date').toArray(),
      db.settings.get('singleton')
    ]);

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    workoutDays,
    exercises,
    workoutLogs,
    bodyMeasurements,
    settings: settings ?? DEFAULT_SETTINGS
  };
}

export async function importDatabaseBackup(payload: BackupPayload): Promise<void> {
  await db.transaction(
    'rw',
    [db.workoutDays, db.exercises, db.workoutLogs, db.bodyMeasurements, db.settings],
    async () => {
      await Promise.all([
        db.workoutDays.clear(),
        db.exercises.clear(),
        db.workoutLogs.clear(),
        db.bodyMeasurements.clear(),
        db.settings.clear()
      ]);

      if (payload.workoutDays.length > 0) {
        await db.workoutDays.bulkPut(payload.workoutDays);
      }
      if (payload.exercises.length > 0) {
        await db.exercises.bulkPut(payload.exercises);
      }
      if (payload.workoutLogs.length > 0) {
        await db.workoutLogs.bulkPut(payload.workoutLogs);
      }
      if (payload.bodyMeasurements.length > 0) {
        await db.bodyMeasurements.bulkPut(payload.bodyMeasurements);
      }
      await db.settings.put(payload.settings ?? DEFAULT_SETTINGS);
    }
  );
}
