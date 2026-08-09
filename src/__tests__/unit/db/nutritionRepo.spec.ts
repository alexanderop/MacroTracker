import { describe, expect, it } from '@effect/vitest'
import { Effect } from 'effect'
import type { FoodEntryDraft, FoodLogItem } from '@/db/converters'
import { DatabaseError, NutritionInvalidError } from '@/db/errors'
import { GenerateId } from '@/db/generateId'
import { NutritionRepo, NutritionRepoTest } from '@/db/repositories/nutrition'

/**
 * The repository's own rules, run against the in-memory layer in the Node tier.
 *
 * Both layers share `validateBatch` and the same decoders, so what holds here
 * holds for the Dexie-backed one too — that is the point of the fake mirroring
 * production semantics rather than being a convenient stub. What this tier adds
 * over the browser one is the failure channel: `NutritionRepoTest.failNext` arms
 * a `DatabaseError` at the seam where `tryDb` fails in the wild, so the recovery
 * branches the components write are reachable without a broken IndexedDB.
 *
 * Ids come from the `GenerateId` reference, so a created row is fully determined
 * by the test: no uuid, no wall clock.
 */
const withRepo = <A, E>(program: Effect.Effect<A, E, NutritionRepo | NutritionRepoTest>) => {
  let issued = 0
  return program.pipe(
    Effect.provide(NutritionRepo.testLayer),
    Effect.provideService(GenerateId, () => `id-${++issued}`),
  )
}

const entry = (overrides: Partial<FoodEntryDraft> = {}): FoodEntryDraft => ({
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
  ...overrides,
})

const skyr = {
  name: 'Skyr',
  brand: 'Arla',
  per100g: { calories: 63, protein: 11, carbs: 4, fat: 0.2 },
  servingGrams: 150,
  createdAt: 1000,
  lastUsedAt: 1000,
}

const item = (overrides: Partial<FoodLogItem> = {}): FoodLogItem => ({
  entry: entry(),
  newFood: skyr,
  ...overrides,
})

describe('NutritionRepo.createFood', () => {
  it.effect('stamps a new entry from the id reference', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        const created = yield* repo.createFood(entry({ name: '  Oats  ' }))

        expect(created).toEqual({ ...entry(), id: 'id-1', name: 'Oats' })
        expect(yield* repo.listFood()).toEqual([created])
      }),
    ),
  )

  it.effect('rejects a nameless entry as data, not as a throw', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        const error = yield* Effect.flip(repo.createFood(entry({ name: '   ' })))

        expect(error).toBeInstanceOf(NutritionInvalidError)
        expect(error._tag).toBe('Db.NutritionInvalidError')
      }),
    ),
  )

  it.effect('does not store a rejected draft', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        yield* Effect.flip(repo.createFood(entry({ calories: -1 })))

        expect(yield* repo.listFood()).toHaveLength(0)
      }),
    ),
  )

  /** The exact shape `FoodLogSheet.vue` and `QuickAddWeightSheet.vue` write. */
  it.effect('recovers by tag, the way the sheets do', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        const recovered = yield* repo.createFood(entry({ name: '' })).pipe(
          Effect.catchTags({
            'Db.NutritionInvalidError': () => Effect.succeed('check the entry'),
            'Db.DatabaseError': () => Effect.succeed('storage failed'),
          }),
        )

        expect(recovered).toBe('check the entry')
      }),
    ),
  )
})

describe('NutritionRepo.createWeight', () => {
  it.effect('stores a realistic weigh-in', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        const created = yield* repo.createWeight({ kilograms: 112.4, loggedAt: 1 })

        expect(created).toEqual({ id: 'id-1', kilograms: 112.4, loggedAt: 1 })
      }),
    ),
  )

  /**
   * The assertion the insights chart depends on: a mistyped weigh-in must fail
   * at the write, not be smoothed into a trend line afterwards.
   */
  it.effect.each([12, 900, Number.NaN])('refuses %p kg and stores nothing', (kilograms) =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        const error = yield* Effect.flip(repo.createWeight({ kilograms, loggedAt: 1 }))

        expect(error).toBeInstanceOf(NutritionInvalidError)
        expect(yield* repo.listWeights()).toHaveLength(0)
      }),
    ),
  )
})

describe('NutritionRepo.commitFoodLog', () => {
  it.effect('points the entry at the food it actually created', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        // The caller's guess at a foodId is deliberately ignored: it cannot know
        // an id the repository has not assigned yet.
        const written = yield* repo.commitFoodLog([
          item({ entry: entry({ foodId: 'guessed-by-the-caller' }) }),
        ])

        expect(written).toBe(1)
        const [food] = yield* repo.listFoods()
        const [logged] = yield* repo.listFood()
        expect(food).toMatchObject({ name: 'Skyr', servingGrams: 150 })
        expect(logged?.foodId).toBe(food?.id)
      }),
    ),
  )

  /**
   * The `lastUsedAt` touch is what puts a food back at the top of the recents
   * list, and it is half the reason `commitFoodLog` takes a transaction — a fake
   * that skipped it would let the ordering rot with every test still green.
   */
  it.effect('touches lastUsedAt on a food logged again', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo
        yield* repo.commitFoodLog([item()])
        const [food] = yield* repo.listFoods()

        yield* repo.commitFoodLog([
          item({ entry: entry({ foodId: food!.id, loggedAt: 5000 }), newFood: null }),
        ])

        const library = yield* repo.listFoods()
        expect(library).toHaveLength(1)
        expect(library[0]?.lastUsedAt).toBe(5000)
      }),
    ),
  )

  it.effect('leaves a brand-new food at the lastUsedAt it was created with', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        yield* repo.commitFoodLog([item({ entry: entry({ loggedAt: 7000 }) })])

        expect((yield* repo.listFoods())[0]?.lastUsedAt).toBe(1000)
      }),
    ),
  )

  /**
   * A half-written meal is the failure mode this method exists to design
   * against: the user is mid-cooking and will not audit the timeline afterwards.
   * `flip` here says the failure *is* the assertion — `Effect.ignore` would pass
   * just as well against a `commitFoodLog` that silently dropped the bad line.
   */
  it.effect('writes nothing at all when one line of the meal is invalid', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        const error = yield* Effect.flip(
          repo.commitFoodLog([item(), item({ entry: entry({ name: '  ' }) })]),
        )

        expect(error).toBeInstanceOf(NutritionInvalidError)
        expect(yield* repo.listFoods()).toEqual([])
        expect(yield* repo.listFood()).toEqual([])
      }),
    ),
  )

  it.effect('rejects a meal whose new food is malformed', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        const error = yield* Effect.flip(
          repo.commitFoodLog([item({ newFood: { ...skyr, servingGrams: 0 } })]),
        )

        expect(error).toBeInstanceOf(NutritionInvalidError)
        expect(yield* repo.listFoods()).toEqual([])
      }),
    ),
  )

  it.effect('writes nothing for an empty meal', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo

        expect(yield* repo.commitFoodLog([])).toBe(0)
        expect(yield* repo.listFood()).toEqual([])
      }),
    ),
  )
})

describe('NutritionRepo.putFood', () => {
  /**
   * The import primitive, and it upserts rather than replaces — `bulkPut`, not
   * "clear then write". Importing a backup into a database that already has rows
   * must not drop the ones the file does not mention.
   */
  it.effect('merges rows by id instead of replacing the table', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo
        const existing = yield* repo.createFood(entry({ name: 'Oats' }))

        yield* repo.putFood([{ ...entry({ name: 'Imported' }), id: 'imported-1' }])

        expect(yield* repo.listFood()).toHaveLength(2)
        expect((yield* repo.listFood()).map((row) => row.id)).toContain(existing.id)
      }),
    ),
  )

  it.effect('overwrites a row whose id the import already knows', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo
        const existing = yield* repo.createFood(entry({ name: 'Oats' }))

        yield* repo.putFood([{ ...existing, name: 'Corrected' }])

        expect(yield* repo.listFood()).toEqual([{ ...existing, name: 'Corrected' }])
      }),
    ),
  )
})

describe('storage failure injection', () => {
  it.effect('fails the next operation with the armed error, then disarms', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo
        const control = yield* NutritionRepoTest

        yield* control.failNext(
          new DatabaseError({ operation: 'list food entries', cause: new Error('quota exceeded') }),
        )

        const error = yield* Effect.flip(repo.listFood())
        expect(error).toBeInstanceOf(DatabaseError)
        expect(error.operation).toBe('list food entries')

        // One failure, then normal service — like a transient quota error.
        expect(yield* repo.listFood()).toEqual([])
      }),
    ),
  )

  it.effect('drives the storage-failure branch a sheet writes', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo
        const control = yield* NutritionRepoTest

        yield* control.failNext(
          new DatabaseError({ operation: 'create food entry', cause: new Error('quota exceeded') }),
        )

        const recovered = yield* repo.createFood(entry()).pipe(
          Effect.catchTags({
            'Db.NutritionInvalidError': () => Effect.succeed('check the entry'),
            'Db.DatabaseError': () => Effect.succeed('storage failed'),
          }),
        )

        expect(recovered).toBe('storage failed')
        expect(yield* repo.listFood()).toHaveLength(0)
      }),
    ),
  )

  /** Validation runs before storage, so a bad draft never reaches the seam. */
  it.effect('reports the invalid draft even with a storage failure armed', () =>
    withRepo(
      Effect.gen(function* () {
        const repo = yield* NutritionRepo
        const control = yield* NutritionRepoTest

        yield* control.failNext(
          new DatabaseError({ operation: 'commit food log', cause: new Error('quota exceeded') }),
        )

        const error = yield* Effect.flip(repo.commitFoodLog([item({ entry: entry({ name: '' }) })]))

        expect(error).toBeInstanceOf(NutritionInvalidError)
      }),
    ),
  )
})
