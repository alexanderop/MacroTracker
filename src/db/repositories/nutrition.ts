import { Context, Effect, Layer, Option, Ref } from 'effect'
import {
  decodeFoodDraft,
  decodeFoodEntryDraft,
  decodeStoredFood,
  decodeStoredFoodEntry,
  decodeStoredWeightEntry,
  decodeWeightEntryDraft,
  toFoodEntry,
  type Food,
  type FoodEntry,
  type FoodEntryDraft,
  type FoodLogItem,
  type WeightEntry,
  type WeightEntryDraft,
} from '../converters'
import { DatabaseError, NutritionInvalidError } from '../errors'
import { GenerateId } from '../generateId'
import { db } from '../schema'

const tryDb = <A>(operation: string, run: () => Promise<A>): Effect.Effect<A, DatabaseError> =>
  Effect.tryPromise({
    try: run,
    catch: (cause) => new DatabaseError({ operation, cause }),
  })

const invalid = (error: { message: string }): NutritionInvalidError =>
  new NutritionInvalidError({ message: error.message })

const decodeFoodRow = (stored: unknown): Effect.Effect<Food, DatabaseError> =>
  decodeStoredFood(stored).pipe(
    Effect.mapError((cause) => new DatabaseError({ operation: 'decode food', cause })),
  )

const decodeFoodEntryRow = (stored: unknown): Effect.Effect<FoodEntry, DatabaseError> =>
  decodeStoredFoodEntry(stored).pipe(
    Effect.map(toFoodEntry),
    Effect.mapError((cause) => new DatabaseError({ operation: 'decode food entry', cause })),
  )

const decodeWeightRow = (stored: unknown): Effect.Effect<WeightEntry, DatabaseError> =>
  decodeStoredWeightEntry(stored).pipe(
    Effect.mapError((cause) => new DatabaseError({ operation: 'decode weight entry', cause })),
  )

/**
 * Validate a whole meal before any of it is written.
 *
 * Up front rather than per row inside the transaction: Dexie aborts a
 * transaction when the callback throws, but a program that has already written
 * two of five entries and then discovers the third is malformed has spent a
 * round trip to say no. The batch is small and the check is pure.
 */
const validateBatch = (items: ReadonlyArray<FoodLogItem>) =>
  Effect.gen(function* () {
    const generateId = yield* GenerateId
    return yield* Effect.forEach(items, (item) =>
      Effect.gen(function* () {
        const entry = yield* decodeFoodEntryDraft(item.entry).pipe(Effect.mapError(invalid))
        if (item.newFood === null) return { entry, newFood: null }
        const draft = yield* decodeFoodDraft(item.newFood).pipe(Effect.mapError(invalid))
        const newFood: Food = { id: generateId(), ...draft }
        // The entry's own `foodId` is overwritten rather than trusted: the
        // caller cannot know an id the repository has not assigned yet.
        return { entry: { ...entry, foodId: newFood.id }, newFood }
      }),
    )
  })

export class NutritionRepo extends Context.Service<
  NutritionRepo,
  {
    listFood: () => Effect.Effect<Array<FoodEntry>, DatabaseError>
    createFood: (
      draft: FoodEntryDraft,
    ) => Effect.Effect<FoodEntry, DatabaseError | NutritionInvalidError>
    removeFood: (id: string) => Effect.Effect<void, DatabaseError>
    putFood: (entries: ReadonlyArray<FoodEntry>) => Effect.Effect<void, DatabaseError>
    listFoods: () => Effect.Effect<Array<Food>, DatabaseError>
    putFoods: (foods: ReadonlyArray<Food>) => Effect.Effect<void, DatabaseError>
    commitFoodLog: (
      items: ReadonlyArray<FoodLogItem>,
    ) => Effect.Effect<number, DatabaseError | NutritionInvalidError>
    listWeights: () => Effect.Effect<Array<WeightEntry>, DatabaseError>
    createWeight: (
      draft: WeightEntryDraft,
    ) => Effect.Effect<WeightEntry, DatabaseError | NutritionInvalidError>
    putWeights: (entries: ReadonlyArray<WeightEntry>) => Effect.Effect<void, DatabaseError>
  }
>()('macro-tracker/db/NutritionRepo') {
  static readonly layer = Layer.effect(
    NutritionRepo,
    Effect.gen(function* () {
      const generateId = yield* GenerateId

      return NutritionRepo.of({
        listFood: Effect.fn('NutritionRepo.listFood')(function* () {
          const rows = yield* tryDb('list food entries', () => db.foodEntries.toArray())
          return yield* Effect.forEach(rows, decodeFoodEntryRow)
        }),
        createFood: Effect.fn('NutritionRepo.createFood')(function* (draft) {
          const valid = yield* decodeFoodEntryDraft(draft).pipe(Effect.mapError(invalid))
          const entry: FoodEntry = { id: generateId(), ...valid }
          yield* tryDb('create food entry', () => db.foodEntries.add(entry))
          return entry
        }),
        removeFood: Effect.fn('NutritionRepo.removeFood')(function* (id) {
          yield* tryDb('delete food entry', () => db.foodEntries.delete(id))
        }),
        putFood: Effect.fn('NutritionRepo.putFood')(function* (entries) {
          yield* tryDb('import food entries', () => db.foodEntries.bulkPut([...entries]))
        }),
        listFoods: Effect.fn('NutritionRepo.listFoods')(function* () {
          const rows = yield* tryDb('list foods', () => db.foods.toArray())
          return yield* Effect.forEach(rows, decodeFoodRow)
        }),
        putFoods: Effect.fn('NutritionRepo.putFoods')(function* (foods) {
          yield* tryDb('import foods', () => db.foods.bulkPut([...foods]))
        }),
        /**
         * Write a whole meal at once: the library foods it introduced, the
         * entries themselves, and the `lastUsedAt` touch that puts a food back
         * at the top of the recents list.
         *
         * One Dexie transaction across both tables, because a half-written meal
         * is the failure mode worth designing against — the user is mid-cooking
         * and will not audit the timeline afterwards.
         */
        commitFoodLog: Effect.fn('NutritionRepo.commitFoodLog')(function* (items) {
          const validated = yield* validateBatch(items)
          if (validated.length === 0) return 0

          const foods = validated
            .map(({ newFood }) => newFood)
            .filter((food): food is Food => food !== null)
          const entries = validated.map(({ entry }) => ({ id: generateId(), ...entry }))
          // Only foods that already existed need touching; the new ones were
          // just built with `lastUsedAt` set.
          const newIds = new Set(foods.map((food) => food.id))
          const touched = [
            ...new Set(
              validated
                .map(({ entry }) => entry.foodId)
                .filter((id): id is string => id !== null && !newIds.has(id)),
            ),
          ]
          const usedAt = entries[0]?.loggedAt ?? 0

          yield* tryDb('commit food log', () =>
            db.transaction('rw', db.foods, db.foodEntries, async () => {
              if (foods.length > 0) await db.foods.bulkAdd(foods)
              await db.foodEntries.bulkAdd(entries)
              if (touched.length > 0) {
                await db.foods.where('id').anyOf(touched).modify({ lastUsedAt: usedAt })
              }
            }),
          )
          return entries.length
        }),
        listWeights: Effect.fn('NutritionRepo.listWeights')(function* () {
          const rows = yield* tryDb('list weight entries', () => db.weightEntries.toArray())
          return yield* Effect.forEach(rows, decodeWeightRow)
        }),
        createWeight: Effect.fn('NutritionRepo.createWeight')(function* (draft) {
          const valid = yield* decodeWeightEntryDraft(draft).pipe(Effect.mapError(invalid))
          const entry: WeightEntry = { id: generateId(), ...valid }
          yield* tryDb('create weight entry', () => db.weightEntries.add(entry))
          return entry
        }),
        putWeights: Effect.fn('NutritionRepo.putWeights')(function* (entries) {
          yield* tryDb('import weight entries', () => db.weightEntries.bulkPut([...entries]))
        }),
      })
    }),
  )

  /**
   * Ref-backed in-memory fake — no IndexedDB, so whole programs (exportData,
   * importData, anything composed over the repo) run in the Node unit tier.
   *
   * The semantics mirror the production layer rather than being whatever is
   * convenient, because a fake that diverges is a test that agrees with itself:
   * rows live in a `Map` keyed by id so `put*` upserts the way `bulkPut` does
   * instead of replacing the table, and `commitFoodLog` applies the `lastUsedAt`
   * touch that is half the reason that method takes a transaction at all.
   *
   * One object backs two tags: production code sees it as `NutritionRepo`, tests
   * additionally reach it as `NutritionRepoTest` to arm a storage failure — the
   * fake's stand-in for the seam where `tryDb` fails in the wild. Provide with
   * `Effect.provide(NutritionRepo.testLayer)`.
   */
  static readonly testLayer = Layer.effectContext(
    Effect.gen(function* () {
      const generateId = yield* GenerateId
      const foodLibrary = yield* Ref.make<ReadonlyMap<string, Food>>(new Map())
      const food = yield* Ref.make<ReadonlyMap<string, FoodEntry>>(new Map())
      const weights = yield* Ref.make<ReadonlyMap<string, WeightEntry>>(new Map())
      const nextFailure = yield* Ref.make<Option.Option<DatabaseError>>(Option.none())

      // Every operation passes through here first, the way every production
      // operation passes through `tryDb` — armed via `NutritionRepoTest.failNext`,
      // disarmed after one failure.
      const maybeFail = Effect.gen(function* () {
        const failure = yield* Ref.getAndSet(nextFailure, Option.none())
        if (Option.isSome(failure)) return yield* Effect.fail(failure.value)
      })

      const upsert = <A extends { readonly id: string }>(
        ref: Ref.Ref<ReadonlyMap<string, A>>,
        rows: ReadonlyArray<A>,
      ) =>
        Ref.update(ref, (current) => {
          const next = new Map(current)
          for (const row of rows) next.set(row.id, row)
          return next
        })

      const service = {
        listFood: Effect.fn('NutritionRepo.Test.listFood')(function* () {
          yield* maybeFail
          return [...(yield* Ref.get(food)).values()]
        }),
        createFood: Effect.fn('NutritionRepo.Test.createFood')(function* (draft: FoodEntryDraft) {
          const valid = yield* decodeFoodEntryDraft(draft).pipe(Effect.mapError(invalid))
          yield* maybeFail
          const entry: FoodEntry = { id: generateId(), ...valid }
          yield* upsert(food, [entry])
          return entry
        }),
        removeFood: Effect.fn('NutritionRepo.Test.removeFood')(function* (id: string) {
          yield* maybeFail
          yield* Ref.update(food, (current) => {
            const next = new Map(current)
            next.delete(id)
            return next
          })
        }),
        putFood: Effect.fn('NutritionRepo.Test.putFood')(function* (
          entries: ReadonlyArray<FoodEntry>,
        ) {
          yield* maybeFail
          yield* upsert(food, entries)
        }),
        listFoods: Effect.fn('NutritionRepo.Test.listFoods')(function* () {
          yield* maybeFail
          return [...(yield* Ref.get(foodLibrary)).values()]
        }),
        putFoods: Effect.fn('NutritionRepo.Test.putFoods')(function* (foods: ReadonlyArray<Food>) {
          yield* maybeFail
          yield* upsert(foodLibrary, foods)
        }),
        commitFoodLog: Effect.fn('NutritionRepo.Test.commitFoodLog')(function* (
          items: ReadonlyArray<FoodLogItem>,
        ) {
          const validated = yield* validateBatch(items)
          if (validated.length === 0) return 0
          yield* maybeFail

          const foods = validated
            .map(({ newFood }) => newFood)
            .filter((entry): entry is Food => entry !== null)
          const entries = validated.map(({ entry }) => ({ id: generateId(), ...entry }))
          const newIds = new Set(foods.map((entry) => entry.id))
          const touched = new Set(
            validated
              .map(({ entry }) => entry.foodId)
              .filter((id): id is string => id !== null && !newIds.has(id)),
          )
          const usedAt = entries[0]?.loggedAt ?? 0

          yield* upsert(foodLibrary, foods)
          yield* upsert(food, entries)
          yield* Ref.update(foodLibrary, (current) => {
            const next = new Map(current)
            for (const id of touched) {
              const existing = next.get(id)
              if (existing) next.set(id, { ...existing, lastUsedAt: usedAt })
            }
            return next
          })
          return entries.length
        }),
        listWeights: Effect.fn('NutritionRepo.Test.listWeights')(function* () {
          yield* maybeFail
          return [...(yield* Ref.get(weights)).values()]
        }),
        createWeight: Effect.fn('NutritionRepo.Test.createWeight')(function* (
          draft: WeightEntryDraft,
        ) {
          const valid = yield* decodeWeightEntryDraft(draft).pipe(Effect.mapError(invalid))
          yield* maybeFail
          const entry: WeightEntry = { id: generateId(), ...valid }
          yield* upsert(weights, [entry])
          return entry
        }),
        putWeights: Effect.fn('NutritionRepo.Test.putWeights')(function* (
          entries: ReadonlyArray<WeightEntry>,
        ) {
          yield* maybeFail
          yield* upsert(weights, entries)
        }),
        failNext: Effect.fn('NutritionRepo.Test.failNext')(function* (error: DatabaseError) {
          yield* Ref.set(nextFailure, Option.some(error))
        }),
      }

      return Context.empty().pipe(
        Context.add(NutritionRepo, service),
        Context.add(NutritionRepoTest, service),
      )
    }),
  )
}

/**
 * Control surface of the in-memory fake, behind its own tag so production code
 * cannot see it: only `NutritionRepo.testLayer` provides it, and only tests ask
 * for it. `failNext` makes the fake's next operation fail with the given
 * `DatabaseError`, which is what lets the unit tier exercise the recovery
 * branches (`Effect.catchTag('Db.DatabaseError', …)`) that otherwise only fire
 * against a broken real IndexedDB.
 */
export class NutritionRepoTest extends Context.Service<
  NutritionRepoTest,
  {
    failNext: (error: DatabaseError) => Effect.Effect<void>
  }
>()('macro-tracker/db/NutritionRepoTest') {}

export const listFoodEntries = NutritionRepo.use((repo) => repo.listFood())
export const createFoodEntry = (draft: FoodEntryDraft) =>
  NutritionRepo.use((repo) => repo.createFood(draft))
export const deleteFoodEntry = (id: string) => NutritionRepo.use((repo) => repo.removeFood(id))
export const listFoods = NutritionRepo.use((repo) => repo.listFoods())
export const commitFoodLog = (items: ReadonlyArray<FoodLogItem>) =>
  NutritionRepo.use((repo) => repo.commitFoodLog(items))
export const listWeightEntries = NutritionRepo.use((repo) => repo.listWeights())
export const createWeightEntry = (draft: WeightEntryDraft) =>
  NutritionRepo.use((repo) => repo.createWeight(draft))
