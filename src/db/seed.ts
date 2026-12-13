import { db, DEFAULT_SETTINGS } from './database';
import { calculateE1rm, parseRepsInput } from '../domain/repsAndE1rm';
import type {
  BodyMeasurement,
  Exercise,
  ExerciseLogEntry,
  LoadType,
  WorkoutDay,
  WorkoutLog
} from '../domain/types';

function makeEntry(params: {
  exerciseId: string;
  exerciseName: string;
  loadType: LoadType;
  weightKg: number | null;
  bandLabel?: string;
  repsRaw: string;
  rir: number | null;
  newNextNote?: string;
  skipped?: boolean;
}): ExerciseLogEntry {
  const parsed = parseRepsInput(params.repsRaw);
  return {
    exerciseId: params.exerciseId,
    exerciseName: params.exerciseName,
    loadType: params.loadType,
    weightKg: params.weightKg,
    bandLabel: params.bandLabel,
    repsRaw: params.repsRaw,
    bestReps: parsed.bestReps,
    rir: params.rir,
    e1rmClassic: calculateE1rm(
      params.weightKg,
      parsed.bestReps,
      params.rir,
      false,
      params.loadType
    ),
    e1rmRir: calculateE1rm(
      params.weightKg,
      parsed.bestReps,
      params.rir,
      true,
      params.loadType
    ),
    newNextNote: params.newNextNote,
    skipped: params.skipped
  };
}

export const SEED_DAYS: WorkoutDay[] = [
  {
    id: 'day_wed',
    name: 'Среда — Тяжёлый верх',
    shortLabel: 'Ср',
    subtitle: 'Грудь + Трицепс + Задняя дельта',
    order: 0,
    dayNote:
      'Перед тяжёлым жимом 2 разминочных подхода внешней ротации плеча; кистевые бинты, гриф на основании ладони без залома кисти.'
  },
  {
    id: 'day_thu',
    name: 'Четверг — Small muscles',
    shortLabel: 'Чт',
    subtitle: 'Вечерняя изоляция без ЦНС',
    order: 1,
    dayNote:
      'Утром школьный спорт (8:00–9:30) — доп. углеводы и вода; вечером допустимы суперсеты антагонистов (бицепс/трицепс, икры/пресс).'
  },
  {
    id: 'day_sat',
    name: 'Суббота — Тяжёлые ноги',
    shortLabel: 'Сб',
    subtitle: 'Присед + задняя цепь + икры',
    order: 2,
    dayNote:
      'Перед приседом 2 лёгких подхода сгибаний ног для колена; подкладка под пятки / штангетки + разворот носков. Тяжёлый жим ногами убран.'
  },
  {
    id: 'day_sun',
    name: 'Воскресенье — Верх',
    shortLabel: 'Вс',
    subtitle: 'Лёгкий жим + Спина + Средняя дельта',
    order: 3,
    dayNote:
      'Беречь поясницу (строго без раскачки), контроль лопаток и чистая техника на лёгком жиме.'
  }
];

export const SEED_EXERCISES: Exercise[] = [
  // --- Среда ---
  {
    id: 'ex_wed_bench',
    dayId: 'day_wed',
    name: 'Жим штанги лёжа',
    order: 0,
    loadType: 'standard',
    restHint: '4–5 мин (подводка)',
    goalWeightKg: 90,
    techniqueCue:
      'Кистевые бинты, гриф на основании ладони без залома кисти; перед началом 2 подхода внешней ротации плеча.',
    nextWorkoutNote:
      '16 дек: 82.5 кг — 3×3 (отдых 4–5 мин, страхующий не касается грифа, только на подхвате).\n23 дек: 85 кг — 3×2 (или 85×2, 85×2, 87.5×1 — без отказа, сохранить свежую ЦНС).\n30 дек (проходка): разминка → 85×1 → 90 кг на макс чистых (минимум 90×1, если бодро — сразу 2-й).'
  },
  {
    id: 'ex_wed_incline_smith',
    dayId: 'day_wed',
    name: 'Наклонный жим в Смите (30°)',
    order: 1,
    loadType: 'standard',
    restHint: '2.5–3 мин',
    goalWeightKg: 60,
    techniqueCue: 'Кисти нейтрально, лопатки сведены, контролируемое опускание без отбива.',
    nextWorkoutNote: 'Все 3 подхода сразу 55.5 кг × 9–10.'
  },
  {
    id: 'ex_wed_rev_pec',
    dayId: 'day_wed',
    name: 'Обратная бабочка',
    order: 2,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue: 'Нейтральный хват (ладони внутрь) для комфорта левого плеча.',
    nextWorkoutNote: 'Все 3 подхода 27 кг × 12–14, нейтральный хват (ладони внутрь).'
  },
  {
    id: 'ex_wed_pec_deck',
    dayId: 'day_wed',
    name: 'Бабочка на грудь',
    order: 3,
    loadType: 'standard',
    restHint: '1.5–2 мин',
    techniqueCue: 'Плечи опущены, без читинга и рывков корпусом.',
    nextWorkoutNote: 'Вес НЕ повышать! Оставить 54 кг × 11–12 идеально чисто, без рывков.'
  },
  {
    id: 'ex_wed_tri_pushdown',
    dayId: 'day_wed',
    name: 'Разгибание на трицепс в блоке',
    order: 4,
    loadType: 'standard',
    restHint: '2.5–3 мин',
    techniqueCue: 'Локти прижаты к корпусу, полная фиксация в нижней точке.',
    nextWorkoutNote: 'Выбрать одну рукоять на все 3 подхода, отдых 2.5–3 мин.'
  },

  // --- Четверг ---
  {
    id: 'ex_thu_cable_lat',
    dayId: 'day_thu',
    name: 'Отведения на среднюю дельту (2 троса с манжетами)',
    order: 0,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue:
      'Строго в плоскости лопатки (~30°), большой палец не заворачивать вниз (беречь левое плечо).',
    nextWorkoutNote: 'Цель 7.5 кг × 13–14 (повышать вес только после чистых 3×15).'
  },
  {
    id: 'ex_thu_incline_curl',
    dayId: 'day_thu',
    name: 'Бицепс на наклонной (гантели)',
    order: 1,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue: 'Без прямого грифа (беречь запястья), локти отведены назад, растяжение внизу.',
    nextWorkoutNote: 'Цель 12 кг × 11–12.'
  },
  {
    id: 'ex_thu_drag_hammer',
    dayId: 'day_thu',
    name: 'Драг-кёрлы молотком (гантели)',
    order: 2,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue: 'Нейтральный хват, строго без раскачки корпусом и передней дельтой (работать брахиалисом; можно прижать спину к стене).',
    nextWorkoutNote: 'Снизить вес на 1 шаг (10 кг на руку / 20 кг в сумме) и строго без раскачки — прижать спину к стене или заменить на молотки с канатом в нижнем блоке.'
  },
  {
    id: 'ex_thu_oh_tri',
    dayId: 'day_thu',
    name: 'Трицепс из-за головы с канатом',
    order: 3,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue: 'Полное растяжение длинной головки, локти не разводить слишком широко.',
    nextWorkoutNote: 'Вести 17.5 кг к чистым 3×12.'
  },
  {
    id: 'ex_thu_calves_lp',
    dayId: 'day_thu',
    name: 'Икры в жиме ногами',
    order: 4,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue: 'Пауза 1–2 сек в нижней растяжке, без пружинистых отбивов.',
    nextWorkoutNote: 'Сразу 160 кг с паузой 1–2 сек в нижней растяжке.'
  },
  {
    id: 'ex_thu_cable_crunch',
    dayId: 'day_thu',
    name: 'Скручивания на коленях в блоке',
    order: 5,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue: 'Скручивать грудной отдел к тазу, не тянуть руками и не садиться на пятки.',
    nextWorkoutNote: '3×12 — делать в суперсете с икрами.'
  },

  // --- Суббота ---
  {
    id: 'ex_sat_squat',
    dayId: 'day_sat',
    name: 'Присед со штангой (подкладка под пятки)',
    order: 0,
    loadType: 'standard',
    restHint: '3–4 мин',
    goalWeightKg: 100,
    techniqueCue:
      'Подкладка под пятки / штангетки + разворот носков (для голени); без отбива внизу; перед началом 2 лёгких подхода сгибаний ног (для колена); 6 повторов берегут запястья.',
    nextWorkoutNote:
      '19 дек: 2 лёгких сгибания ног + разминка (гриф → 60×5 → 80×3) → 3 рабочих 95 кг × 6.\nЕсли 1-й легко (RIR 3+), 2-й и 3-й можно 100 кг × 6 — строго при идеальной технике, оценить поясницу, запястья и левое колено.'
  },
  {
    id: 'ex_sat_calves_lp',
    dayId: 'day_sat',
    name: 'Икры в жиме ногами',
    order: 1,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue: 'Пауза 1–2 сек в нижней точке на каждом повторе.',
    nextWorkoutNote: 'Если с паузой 1–2 сек внизу легко — поднять до 170–180 кг × 12–15.'
  },
  {
    id: 'ex_sat_hyperext',
    dayId: 'day_sat',
    name: 'Гиперэкстензия (акцент ягодицы/бицепс бедра)',
    order: 2,
    loadType: 'added',
    restHint: '2 мин',
    techniqueCue:
      'Низкая подушка, слегка округлённый верх спины, блин ниже груди, без прогиба поясницы наверху.',
    nextWorkoutNote: 'Вести +20 кг к 3×11–12.'
  },
  {
    id: 'ex_sat_leg_ext',
    dayId: 'day_sat',
    name: 'Разгибания ног сидя',
    order: 3,
    loadType: 'standard',
    restHint: '1.5–2 мин',
    techniqueCue: 'Плавно без резких рывков со старта (беречь колени).',
    nextWorkoutNote: 'Вести 76.5 кг к 4×11–12 плавно без рывков.'
  },
  {
    id: 'ex_sat_leg_curl',
    dayId: 'day_sat',
    name: 'Сгибания ног лёжа/сидя',
    order: 4,
    loadType: 'standard',
    restHint: '1.5–2 мин',
    techniqueCue: 'Таз плотно прижат к скамье на всём движении, не отрывать поясницу.',
    nextWorkoutNote: 'Все 3 подхода сразу 54 кг × 10–12, таз прижат к скамье.'
  },

  // --- Воскресенье ---
  {
    id: 'ex_sun_light_bench',
    dayId: 'day_sun',
    name: 'Лёгкий технический жим штанги лёжа',
    order: 0,
    loadType: 'standard',
    restHint: '2–3 мин',
    techniqueCue: 'Кисти ровно, гриф на основании ладони, чёткая траектория и контроль лопаток.',
    nextWorkoutNote: '3×8–10 (~62.5–65 кг, RIR 3, фокус на технику).'
  },
  {
    id: 'ex_sun_cable_row',
    dayId: 'day_sun',
    name: 'Горизонтальная тяга в блоке (узкий хват)',
    order: 1,
    loadType: 'standard',
    restHint: '2–3 мин',
    techniqueCue: 'Строго без раскачки поясницы, тяга к низу живота, сведение лопаток.',
    nextWorkoutNote: '4×10 (подобрать рабочий вес без раскачки поясницы).'
  },
  {
    id: 'ex_sun_pullups_band',
    dayId: 'day_sun',
    name: 'Подтягивания с резинкой (широкий нейтральный)',
    order: 2,
    loadType: 'band',
    restHint: '2–3 мин',
    techniqueCue: 'Опускать плечи вниз, грудь к перекладине, без рывков ногами.',
    nextWorkoutNote:
      '4 подхода: 2 подхода тонкая 1 см × 4–6 + 2 подхода синяя 2 см × 8–10 → выход на свой вес.'
  },
  {
    id: 'ex_sun_chest_row',
    dayId: 'day_sun',
    name: 'Тяга снизу с упором грудью (нейтральный хват)',
    order: 3,
    loadType: 'standard',
    restHint: '2–3 мин',
    techniqueCue: 'Грудь плотно прижата к упору — полная разгрузка поясницы.',
    nextWorkoutNote: '3×10 (подобрать рабочий вес, RIR 2).'
  },
  {
    id: 'ex_sun_db_lat',
    dayId: 'day_sun',
    name: 'Махи гантелями в стороны',
    order: 4,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue: 'Плоскость лопатки (~30°), большой палец не заворачивать вниз.',
    nextWorkoutNote: '4×12 (~14 кг; в сумме с Чт = 7 подходов/нед на среднюю дельту).'
  },
  {
    id: 'ex_sun_incline_curl',
    dayId: 'day_sun',
    name: 'Бицепс на наклонной (гантели)',
    order: 5,
    loadType: 'standard',
    restHint: '1.5 мин',
    techniqueCue: 'Контроль негативной фазы, без прямого грифа.',
    nextWorkoutNote: '2×12 (ориентир 12 кг).'
  }
];

export const SEED_LOGS: WorkoutLog[] = [
  {
    id: 'log_seed_wed_20261209',
    dayId: 'day_wed',
    dayName: 'Среда — Тяжёлый верх',
    date: '2026-12-09',
    isDeload: false,
    jointFeelNote: 'Запястья на 80 кг жима без боли, бинты держат отлично.',
    dayNoteSnapshot: SEED_DAYS[0].dayNote,
    createdAt: '2026-12-09T19:30:00.000Z',
    entries: [
      makeEntry({
        exerciseId: 'ex_wed_bench',
        exerciseName: 'Жим штанги лёжа',
        loadType: 'standard',
        weightKg: 80,
        repsRaw: '4, 4, 3, 3',
        rir: 1,
        newNextNote:
          '16 дек — 82.5 кг 3×3 чисто без помощи страхующего (отдых 4–5 мин); 23 дек — 85 кг 3×2; 30 дек — проходка 90 кг × 1–2.'
      }),
      makeEntry({
        exerciseId: 'ex_wed_incline_smith',
        exerciseName: 'Наклонный жим в Смите (30°)',
        loadType: 'standard',
        weightKg: 55.5,
        repsRaw: '9, 9, 8',
        rir: 1,
        newNextNote: 'Все 3 подхода сразу 55.5 кг × 9–10.'
      }),
      makeEntry({
        exerciseId: 'ex_wed_rev_pec',
        exerciseName: 'Обратная бабочка',
        loadType: 'standard',
        weightKg: 27,
        repsRaw: '15, 12, 12',
        rir: 1,
        newNextNote: 'Все 3 подхода 27 кг × 12–14, нейтральный хват (ладони внутрь).'
      }),
      makeEntry({
        exerciseId: 'ex_wed_pec_deck',
        exerciseName: 'Бабочка на грудь',
        loadType: 'standard',
        weightKg: 54,
        repsRaw: '12, 12, 12',
        rir: 0,
        newNextNote: 'Вес НЕ повышать! Оставить 54 кг × 11–12 идеально чисто, без рывков.'
      }),
      makeEntry({
        exerciseId: 'ex_wed_tri_pushdown',
        exerciseName: 'Разгибание на трицепс в блоке',
        loadType: 'standard',
        weightKg: 32.5,
        repsRaw: '10, 8, 10',
        rir: 1,
        newNextNote: 'Выбрать одну рукоять на все 3 подхода, отдых 2.5–3 мин.'
      })
    ]
  },
  {
    id: 'log_seed_thu_20261210',
    dayId: 'day_thu',
    dayName: 'Четверг — Small muscles',
    date: '2026-12-10',
    isDeload: false,
    jointFeelNote: 'После утреннего спорта энергия нормальная; драг-кёрлы 24 кг тяжело с читингом.',
    dayNoteSnapshot: SEED_DAYS[1].dayNote,
    createdAt: '2026-12-10T20:00:00.000Z',
    entries: [
      makeEntry({
        exerciseId: 'ex_thu_cable_lat',
        exerciseName: 'Отведения на среднюю дельту (2 троса с манжетами)',
        loadType: 'standard',
        weightKg: 7.5,
        repsRaw: '12, 12, 12',
        rir: 1,
        newNextNote: 'Цель 7.5 кг × 13–14 (повышать вес только после чистых 3×15).'
      }),
      makeEntry({
        exerciseId: 'ex_thu_incline_curl',
        exerciseName: 'Бицепс на наклонной (гантели)',
        loadType: 'standard',
        weightKg: 12,
        repsRaw: '10, 10, 10',
        rir: 1,
        newNextNote: 'Цель 12 кг × 11–12.'
      }),
      makeEntry({
        exerciseId: 'ex_thu_drag_hammer',
        exerciseName: 'Драг-кёрлы молотком (гантели)',
        loadType: 'standard',
        weightKg: 24,
        repsRaw: '10, 10, 10',
        rir: 0,
        newNextNote: 'Снизить вес на 1 шаг и делать строго без раскачки.'
      }),
      makeEntry({
        exerciseId: 'ex_thu_oh_tri',
        exerciseName: 'Трицепс из-за головы с канатом',
        loadType: 'standard',
        weightKg: 17.5,
        repsRaw: '10, 9, 9',
        rir: 1,
        newNextNote: 'Вести 17.5 кг к чистым 3×12.'
      }),
      makeEntry({
        exerciseId: 'ex_thu_calves_lp',
        exerciseName: 'Икры в жиме ногами',
        loadType: 'standard',
        weightKg: 160,
        repsRaw: '15, 15, 20',
        rir: 1,
        newNextNote: 'Сразу 160 кг с паузой 1–2 сек в нижней растяжке.'
      }),
      makeEntry({
        exerciseId: 'ex_thu_cable_crunch',
        exerciseName: 'Скручивания на коленях в блоке',
        loadType: 'standard',
        weightKg: null,
        repsRaw: '',
        rir: null,
        skipped: true,
        newNextNote: '3×12 — делать в суперсете с икрами.'
      })
    ]
  },
  {
    id: 'log_seed_sat_20261212',
    dayId: 'day_sat',
    dayName: 'Суббота — Тяжёлые ноги',
    date: '2026-12-12',
    isDeload: false,
    jointFeelNote: 'Колено и запястья на приседе 90×6 отлично, без боли. Гиперэкстензия отлично зашла в ноги.',
    dayNoteSnapshot: SEED_DAYS[2].dayNote,
    createdAt: '2026-12-12T17:30:00.000Z',
    entries: [
      makeEntry({
        exerciseId: 'ex_sat_squat',
        exerciseName: 'Присед со штангой (подкладка под пятки)',
        loadType: 'standard',
        weightKg: 90,
        repsRaw: '6',
        rir: 3.5,
        newNextNote:
          'Короткая разминка + 3 рабочих 95 кг × 6 (если RIR 3+, 2–3-й подходы 100 кг × 6), без отбива внизу.'
      }),
      makeEntry({
        exerciseId: 'ex_sat_calves_lp',
        exerciseName: 'Икры в жиме ногами',
        loadType: 'standard',
        weightKg: 160,
        repsRaw: '15, 15, 15',
        rir: 2,
        newNextNote: 'Если с паузой 1–2 сек внизу легко — поднять до 170–180 кг × 12–15.'
      }),
      makeEntry({
        exerciseId: 'ex_sat_hyperext',
        exerciseName: 'Гиперэкстензия (акцент ягодицы/бицепс бедра)',
        loadType: 'added',
        weightKg: 20,
        repsRaw: '10, 10, 10',
        rir: 2,
        newNextNote: 'Вести +20 кг к 3×11–12.'
      }),
      makeEntry({
        exerciseId: 'ex_sat_leg_ext',
        exerciseName: 'Разгибания ног сидя',
        loadType: 'standard',
        weightKg: 76.5,
        repsRaw: '10, 10, 10, 10',
        rir: 1,
        newNextNote: 'Вести 76.5 кг к 4×11–12 плавно без рывков.'
      }),
      makeEntry({
        exerciseId: 'ex_sat_leg_curl',
        exerciseName: 'Сгибания ног лёжа/сидя',
        loadType: 'standard',
        weightKg: 54,
        repsRaw: '10, 10, 10',
        rir: 1,
        newNextNote: 'Все 3 подхода сразу 54 кг × 10–12, таз прижат к скамье.'
      })
    ]
  }
];

export const SEED_MEASUREMENTS: BodyMeasurement[] = [
  {
    id: 'bm_seed_20261113',
    date: '2026-11-13',
    weightKg: 92.5,
    note: 'Ориентир месяц назад (92–93 кг)'
  },
  {
    id: 'bm_seed_20261213',
    date: '2026-12-13',
    weightKg: 91.5,
    waistCm: 100,
    chestCm: 110,
    bicepsCm: 40,
    thighCm: 65,
    note: 'Без пампа, после еды'
  }
];

let seedPromise: Promise<void> | null = null;

export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      await db.transaction(
        'rw',
        [db.workoutDays, db.exercises, db.workoutLogs, db.bodyMeasurements, db.settings],
        async () => {
          const dayCount = await db.workoutDays.count();
          if (dayCount > 0) {
            const settings = await db.settings.get('singleton');
            if (!settings) {
              await db.settings.put(DEFAULT_SETTINGS);
            }

            // Non-destructive sync: update notes on existing installs only if still matching old seed text
            const legacyNotePatches: Record<
              string,
              { oldNote: string; newNote: string; oldCue?: string; newCue?: string }
            > = {
              ex_wed_bench: {
                oldNote:
                  '16 дек — 82.5 кг 3×3 чисто без помощи страхующего (отдых 4–5 мин); 23 дек — 85 кг 3×2; 30 дек — проходка 90 кг × 1–2.',
                newNote:
                  '16 дек: 82.5 кг — 3×3 (отдых 4–5 мин, страхующий не касается грифа, только на подхвате).\n23 дек: 85 кг — 3×2 (или 85×2, 85×2, 87.5×1 — без отказа, сохранить свежую ЦНС).\n30 дек (проходка): разминка → 85×1 → 90 кг на макс чистых (минимум 90×1, если бодро — сразу 2-й).'
              },
              ex_thu_drag_hammer: {
                oldNote: 'Снизить вес на 1 шаг и делать строго без раскачки.',
                newNote:
                  'Снизить вес на 1 шаг (10 кг на руку / 20 кг в сумме) и строго без раскачки — прижать спину к стене или заменить на молотки с канатом в нижнем блоке.',
                oldCue: 'Нейтральный хват, строго без раскачки корпусом.',
                newCue:
                  'Нейтральный хват, строго без раскачки корпусом и передней дельтой (работать брахиалисом; можно прижать спину к стене).'
              },
              ex_sat_squat: {
                oldNote:
                  'Короткая разминка + 3 рабочих 95 кг × 6 (если RIR 3+, 2–3-й подходы 100 кг × 6), без отбива внизу.',
                newNote:
                  '19 дек: 2 лёгких сгибания ног + разминка (гриф → 60×5 → 80×3) → 3 рабочих 95 кг × 6.\nЕсли 1-й легко (RIR 3+), 2-й и 3-й можно 100 кг × 6 — строго при идеальной технике, оценить поясницу, запястья и левое колено.'
              }
            };

            for (const [exId, patch] of Object.entries(legacyNotePatches)) {
              const existing = await db.exercises.get(exId);
              if (!existing) continue;
              const updates: Partial<Exercise> = {};
              if (existing.nextWorkoutNote === patch.oldNote) {
                updates.nextWorkoutNote = patch.newNote;
              }
              if (patch.oldCue && patch.newCue && existing.techniqueCue === patch.oldCue) {
                updates.techniqueCue = patch.newCue;
              }
              if (Object.keys(updates).length > 0) {
                await db.exercises.update(exId, updates);
              }
            }
            return;
          }

          await db.workoutDays.bulkPut(SEED_DAYS);
          await db.exercises.bulkPut(SEED_EXERCISES);
          await db.workoutLogs.bulkPut(SEED_LOGS);
          await db.bodyMeasurements.bulkPut(SEED_MEASUREMENTS);
          await db.settings.put(DEFAULT_SETTINGS);
        }
      );
    })();
  }
  return seedPromise;
}

export async function resetToSeed(): Promise<void> {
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

      await db.workoutDays.bulkPut(SEED_DAYS);
      await db.exercises.bulkPut(SEED_EXERCISES);
      await db.workoutLogs.bulkPut(SEED_LOGS);
      await db.bodyMeasurements.bulkPut(SEED_MEASUREMENTS);
      await db.settings.put(DEFAULT_SETTINGS);
    }
  );
}
