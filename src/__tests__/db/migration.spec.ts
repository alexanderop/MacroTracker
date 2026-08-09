import Dexie from 'dexie'
import { Effect } from 'effect'
import { beforeEach, describe, expect, it } from 'vitest'
import { listFoodEntries, listWeightEntries, runDb } from '@/db'
import { db } from '@/db/schema'

/**
 * Proves the v1→v2 upgrade path end-to-end: a database written by the old schema
 * opens under the current one with every row backfilled.
 *
 * The load-bearing assertions here are the ones against `db.foodEntries.get(…)`
 * directly. Everything the app reads goes through `toFoodEntry`, which completes
 * a v1 shape on the way past — so a broken `upgrade()` is invisible from the
 * repository, and stays invisible until an index query or an export reads the
 * stored row itself. This is the only tier that can see the difference between
 * "the row was migrated" and "the read path covered for it".
 *
 * Migration and converter, always both; see docs/local-first.md.
 */

const v1Entry = {
  id: 'legacy-1',
  name: 'Oats',
  meal: 'breakfast',
  calories: 420,
  protein: 22,
  carbs: 58,
  fat: 12,
  loggedAt: 111,
}

/** Writes rows with a throwaway Dexie instance pinned to schema v1. */
async function seedV1(entries: ReadonlyArray<Record<string, unknown>>) {
  const legacy = new Dexie('macro-tracker')
  legacy.version(1).stores({
    foodEntries: 'id, loggedAt, meal',
    weightEntries: 'id, loggedAt',
  })
  await legacy.open()
  await legacy.table('foodEntries').bulkAdd([...entries])
  await legacy.table('weightEntries').add({ id: 'weight-1', kilograms: 112.4, loggedAt: 111 })
  legacy.close()
}

describe('schema migration v1 → v2', () => {
  beforeEach(async () => {
    await db.delete()
  })

  it('backfills brand, grams and foodId on rows written by schema v1', async () => {
    await seedV1([v1Entry])

    // Opening the app database (v2) runs the upgrade.
    await db.open()

    expect(await runDb(listFoodEntries.pipe(Effect.orDie))).toEqual([
      { ...v1Entry, brand: null, grams: null, foodId: null },
    ])

    // The upgrade rewrote the stored row itself — not just the converter view.
    expect(await db.foodEntries.get('legacy-1')).toEqual({
      ...v1Entry,
      brand: null,
      grams: null,
      foodId: null,
    })
  })

  /**
   * `??=`, not `=`. A row that already carries the v2 fields — written by a peer
   * ahead of this browser, or by a half-completed earlier upgrade — must come
   * through untouched. Overwriting here would silently wipe a real brand and a
   * real weighed portion, and the read path would never let on.
   */
  it('leaves fields that are already there alone', async () => {
    const complete = {
      ...v1Entry,
      id: 'ahead-1',
      brand: 'Arla',
      grams: 150,
      foodId: 'food-1',
    }
    await seedV1([v1Entry, complete])

    await db.open()

    expect(await db.foodEntries.get('ahead-1')).toEqual(complete)
  })

  it('carries the weight table across the upgrade untouched', async () => {
    await seedV1([v1Entry])

    await db.open()

    expect(await runDb(listWeightEntries.pipe(Effect.orDie))).toEqual([
      { id: 'weight-1', kilograms: 112.4, loggedAt: 111 },
    ])
  })

  it('adds the empty food library the new version declares', async () => {
    await seedV1([v1Entry])

    await db.open()

    expect(await db.foods.toArray()).toEqual([])
  })

  /**
   * The `foodId` index is new in v2 and is what a "what did I log this food as"
   * query will run on. A `where()` against a field Dexie has no index for throws
   * rather than quietly scanning, so this asserts the index exists — and the
   * backfill above is what keeps migrated rows answerable by it at all.
   */
  it('indexes foodId, so migrated rows stay reachable by query', async () => {
    await seedV1([
      v1Entry,
      { ...v1Entry, id: 'ahead-1', brand: null, grams: 150, foodId: 'food-1' },
    ])

    await db.open()

    expect(await db.foodEntries.where('foodId').equals('food-1').toArray()).toMatchObject([
      { id: 'ahead-1' },
    ])
  })
})
