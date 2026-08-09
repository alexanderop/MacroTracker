import Dexie, { type Table } from 'dexie'
import type { StoredFood, StoredFoodEntry, StoredWeightEntry } from './converters'

/** A `foodEntries` row mid-upgrade: the v2 fields present, absent, or being set. */
interface UpgradableFoodEntry {
  brand?: string | null
  grams?: number | null
  foodId?: string | null
}

class MacroTrackerDatabase extends Dexie {
  foods!: Table<StoredFood, string>
  foodEntries!: Table<StoredFoodEntry, string>
  weightEntries!: Table<StoredWeightEntry, string>

  constructor() {
    super('macro-tracker')
    this.version(1).stores({
      foodEntries: 'id, loggedAt, meal',
      weightEntries: 'id, loggedAt',
    })

    /**
     * v2 — the reusable food library, and the provenance an entry needs to have
     * come from one.
     *
     * `foods` is a new table, so it only has to appear in the current version's
     * `stores()`; there is nothing on disk to rewrite. `foodEntries` is the
     * changed one, and the `upgrade()` below is only half of the answer: it sees
     * exactly the rows that were in this browser at update time. A v1 backup
     * imported next week, or a row from a future sync peer, never passes through
     * it — which is why `StoredFoodEntry` keeps these three fields optional and
     * `toFoodEntry` fills them on every read. Migration and converter, always
     * both; see docs/local-first.md.
     */
    this.version(2)
      .stores({
        foods: 'id, lastUsedAt, name',
        foodEntries: 'id, loggedAt, meal, foodId',
        weightEntries: 'id, loggedAt',
      })
      .upgrade((transaction) =>
        transaction
          .table('foodEntries')
          .toCollection()
          // Typed as the mutable v1 shape rather than `StoredFoodEntry`, whose
          // fields are readonly by way of the schema: rewriting rows in place is
          // exactly what an upgrade does, and the row on the way in is by
          // definition not yet the current type.
          .modify((entry: UpgradableFoodEntry) => {
            // `null`, not a guessed portion: a v1 entry recorded macros, not a
            // weighed serving, and there is no honest number to invent here.
            entry.brand ??= null
            entry.grams ??= null
            entry.foodId ??= null
          }),
      )
  }
}

export const db = new MacroTrackerDatabase()

export async function resetDatabase(): Promise<void> {
  await db.delete()
  await db.open()
}
