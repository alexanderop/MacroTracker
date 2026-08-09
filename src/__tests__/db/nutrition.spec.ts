import { Effect } from 'effect'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  commitFoodLog,
  createFoodEntry,
  createWeightEntry,
  listFoodEntries,
  listFoods,
  listWeightEntries,
  resetDatabase,
  runDb,
  type FoodLogItem,
} from '@/db'
import { db } from '@/db/schema'

beforeEach(resetDatabase)

const skyr = { calories: 63, protein: 11, carbs: 4, fat: 0.2 }

function item(overrides: Partial<FoodLogItem> = {}): FoodLogItem {
  return {
    entry: {
      name: 'Skyr',
      meal: 'breakfast',
      calories: 95,
      protein: 17,
      carbs: 6,
      fat: 0,
      loggedAt: 1000,
      brand: 'Arla',
      grams: 150,
      foodId: null,
    },
    newFood: {
      name: 'Skyr',
      brand: 'Arla',
      per100g: skyr,
      servingGrams: 150,
      createdAt: 1000,
      lastUsedAt: 1000,
    },
    ...overrides,
  }
}

describe('nutrition repository', () => {
  it('persists validated food and weight entries in IndexedDB', async () => {
    await runDb(
      createFoodEntry({
        name: 'Oats',
        meal: 'breakfast',
        calories: 420,
        protein: 22,
        carbs: 58,
        fat: 12,
        loggedAt: 1,
        brand: null,
        grams: null,
        foodId: null,
      }).pipe(Effect.orDie),
    )
    await runDb(createWeightEntry({ kilograms: 112.4, loggedAt: 1 }).pipe(Effect.orDie))

    expect(await runDb(listFoodEntries.pipe(Effect.orDie))).toMatchObject([
      { name: 'Oats', calories: 420 },
    ])
    expect(await runDb(listWeightEntries.pipe(Effect.orDie))).toMatchObject([{ kilograms: 112.4 }])
  })

  it('writes a new food into the library and points its entry at it', async () => {
    expect(await runDb(commitFoodLog([item()]).pipe(Effect.orDie))).toBe(1)

    const [food] = await runDb(listFoods.pipe(Effect.orDie))
    const [entry] = await runDb(listFoodEntries.pipe(Effect.orDie))
    expect(food).toMatchObject({ name: 'Skyr', per100g: skyr, servingGrams: 150 })
    // The id the caller could not know: the entry must point at what was
    // actually created, not at whatever it guessed.
    expect(entry?.foodId).toBe(food?.id)
  })

  it('logs against an existing food without creating a second copy of it', async () => {
    await runDb(commitFoodLog([item()]).pipe(Effect.orDie))
    const [food] = await runDb(listFoods.pipe(Effect.orDie))

    await runDb(
      commitFoodLog([
        item({
          entry: { ...item().entry, foodId: food!.id, loggedAt: 5000 },
          newFood: null,
        }),
      ]).pipe(Effect.orDie),
    )

    expect(await runDb(listFoods.pipe(Effect.orDie))).toHaveLength(1)
    // Logging a food again is what moves it back up the recents list.
    expect((await runDb(listFoods.pipe(Effect.orDie)))[0]?.lastUsedAt).toBe(5000)
  })

  it('writes nothing at all when one line of the meal is invalid', async () => {
    const invalid = item({ entry: { ...item().entry, name: '  ' } })

    await runDb(commitFoodLog([item(), invalid]).pipe(Effect.ignore))

    expect(await runDb(listFoods.pipe(Effect.orDie))).toEqual([])
    expect(await runDb(listFoodEntries.pipe(Effect.orDie))).toEqual([])
  })

  /**
   * A row written before the food library existed. The Dexie upgrade only ever
   * sees rows that were in *this* browser, so the read path has to complete the
   * shape on its own — a restored profile or an old backup arrives this way.
   */
  it('reads a v1-shaped entry as a complete one', async () => {
    await db.foodEntries.add({
      id: 'legacy',
      name: 'Oats',
      meal: 'breakfast',
      calories: 420,
      protein: 22,
      carbs: 58,
      fat: 12,
      loggedAt: 1,
    })

    expect(await runDb(listFoodEntries.pipe(Effect.orDie))).toMatchObject([
      { id: 'legacy', brand: null, grams: null, foodId: null },
    ])
  })

  it('fails the read rather than hiding a damaged row', async () => {
    await db.foodEntries.add({ id: 'broken', name: 'Oats' } as never)

    // `flip` says the failure *is* the assertion; `orDie` after it says a read
    // that succeeded here would be the bug.
    await expect(runDb(listFoodEntries.pipe(Effect.flip, Effect.orDie))).resolves.toMatchObject({
      _tag: 'Db.DatabaseError',
    })
  })
})
