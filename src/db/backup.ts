import { DateTime, Effect, Schema } from 'effect'
import { StoredFood, StoredFoodEntry, StoredWeightEntry } from './converters'
import { BackupInvalidError, type DatabaseError } from './errors'
import { NutritionRepo } from './repositories/nutrition'

/** What `exportData` writes. Older versions are still *read* — see below. */
const BACKUP_VERSION = 2 as const

/**
 * Every payload version this app has ever written, in one schema.
 *
 * The version is a literal union and `foods` is optional rather than there being
 * a schema per version, because a backup is the one path that reaches the
 * database *around* the Dexie migration: a file exported before the food library
 * existed can be imported tomorrow, and refusing it would strand the user's own
 * data behind a version number. `StoredFoodEntry` already accepts the v1 entry
 * shape for the same reason, so the only thing v2 added here is the table.
 */
const BackupSchema = Schema.Struct({
  app: Schema.Literal('macro-tracker'),
  version: Schema.Literals([1, BACKUP_VERSION]),
  exportedAt: Schema.String,
  foods: Schema.optionalKey(Schema.Array(StoredFood)),
  foodEntries: Schema.Array(StoredFoodEntry),
  weightEntries: Schema.Array(StoredWeightEntry),
})

export type BackupPayload = typeof BackupSchema.Type
const decodePayload = Schema.decodeUnknownEffect(BackupSchema)

export const decodeBackup = (payload: unknown): Effect.Effect<BackupPayload, BackupInvalidError> =>
  decodePayload(payload).pipe(
    Effect.mapError((error) => new BackupInvalidError({ message: error.message })),
  )

export const exportData: Effect.Effect<BackupPayload, DatabaseError, NutritionRepo> = Effect.gen(
  function* () {
    const nutrition = yield* NutritionRepo
    const foods = yield* nutrition.listFoods()
    const foodEntries = yield* nutrition.listFood()
    const weightEntries = yield* nutrition.listWeights()
    const now = yield* DateTime.now
    return BackupSchema.make({
      app: 'macro-tracker',
      version: BACKUP_VERSION,
      exportedAt: DateTime.formatIso(now),
      foods,
      foodEntries,
      weightEntries,
    })
  },
).pipe(Effect.withSpan('Backup.exportData'))

export const importData = Effect.fn('Backup.importData')(function* (payload: unknown) {
  const backup = yield* decodeBackup(payload)
  const nutrition = yield* NutritionRepo
  // The library first: an entry restored ahead of the food it names would point
  // at nothing for as long as the two writes are apart.
  yield* nutrition.putFoods(backup.foods ?? [])
  yield* nutrition.putFood(backup.foodEntries.map((entry) => ({ ...entry, ...defaults(entry) })))
  yield* nutrition.putWeights(backup.weightEntries)
  return backup.foodEntries.length + backup.weightEntries.length
})

/**
 * Fill the v2 fields a v1 file has none of, so what lands on disk is already the
 * current shape. The read path normalises anyway — this only spares every future
 * read of an imported row from doing it again.
 */
function defaults(entry: typeof StoredFoodEntry.Type) {
  return {
    brand: entry.brand ?? null,
    grams: entry.grams ?? null,
    foodId: entry.foodId ?? null,
  }
}
