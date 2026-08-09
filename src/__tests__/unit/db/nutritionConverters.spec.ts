import { describe, expect, it } from '@effect/vitest'
import { Effect } from 'effect'
import {
  decodeFoodDraft,
  decodeFoodEntryDraft,
  decodeStoredFood,
  decodeStoredFoodEntry,
  decodeStoredWeightEntry,
  decodeWeightEntryDraft,
  isWeightEntryDraft,
  Meal,
  toFoodEntry,
} from '@/db/converters'

/**
 * The trust boundary, from both sides.
 *
 * The *draft* decoders guard what the app is about to write; the *stored*
 * decoders guard what IndexedDB just handed back, which is untrusted input in
 * exactly the same sense — a row can predate a schema version, arrive from a
 * restored profile, or simply be damaged. Both halves are asserted here, and
 * every rejection is asserted as a value (`Effect.flip` → a `SchemaError`)
 * rather than as "something threw": `.rejects.toThrow()` passes just as happily
 * for a typo in the fixture as for the rule under test.
 */

const entryDraft = {
  name: '  Oats  ',
  meal: 'breakfast',
  calories: 420,
  protein: 22,
  carbs: 58,
  fat: 12,
  loggedAt: 1,
  brand: null,
  grams: 100,
  foodId: null,
}

const foodDraft = {
  name: 'Skyr',
  brand: 'Arla',
  per100g: { calories: 63, protein: 10.6, carbs: 4, fat: 0.2 },
  servingGrams: 150,
  createdAt: 1,
  lastUsedAt: 1,
}

describe('food entry drafts', () => {
  it.effect('normalizes a valid food name', () =>
    Effect.gen(function* () {
      const draft = yield* decodeFoodEntryDraft(entryDraft)
      expect(draft.name).toBe('Oats')
    }),
  )

  it.effect('rejects a nameless entry as data', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(decodeFoodEntryDraft({ ...entryDraft, name: '' }))
      expect(error._tag).toBe('SchemaError')
    }),
  )

  it.effect('rejects a negative macro', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(decodeFoodEntryDraft({ ...entryDraft, calories: -1 }))
      expect(error._tag).toBe('SchemaError')
    }),
  )

  /**
   * A logged macro is a whole unit — that is what makes a day's total a plain
   * sum of what the timeline shows, rather than a rounding argument between the
   * header and the rows.
   */
  it.effect('rejects a fractional logged macro', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(decodeFoodEntryDraft({ ...entryDraft, protein: 22.4 }))
      expect(error._tag).toBe('SchemaError')
    }),
  )

  it.effect.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects %p grams, which no scale ever read',
    (grams) =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(decodeFoodEntryDraft({ ...entryDraft, grams }))
        expect(error._tag).toBe('SchemaError')
      }),
  )

  it.effect('rejects a zero-gram portion, which is a missing measurement', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(decodeFoodEntryDraft({ ...entryDraft, grams: 0 }))
      expect(error._tag).toBe('SchemaError')
    }),
  )

  /**
   * Every meal the app offers has to survive the round trip, not just the first.
   * Spelled out rather than read from `Meal.literals`: a case list derived from
   * the schema is a list that agrees with whatever the schema currently says,
   * including a renamed or emptied literal.
   */
  it.effect.each(['breakfast', 'lunch', 'dinner', 'snack'] as const)(
    'accepts %s as a meal',
    (meal) =>
      Effect.gen(function* () {
        const draft = yield* decodeFoodEntryDraft({ ...entryDraft, meal })
        expect(draft.meal).toBe(meal)
      }),
  )

  /** The set is closed, and these are the four in it — no more. */
  it('offers exactly the four meals of the day', () => {
    expect(Meal.literals).toEqual(['breakfast', 'lunch', 'dinner', 'snack'])
  })

  it.effect('rejects a meal this app does not have', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(decodeFoodEntryDraft({ ...entryDraft, meal: 'brunch' }))
      expect(error._tag).toBe('SchemaError')
    }),
  )
})

describe('food drafts', () => {
  /**
   * A per-100 g figure is a rate, and rounding one before scaling it compounds:
   * 10.6 g/100 g stored as 11 is a 4% error on every portion weighed against it.
   */
  it.effect('keeps a fractional per-100 g rate', () =>
    Effect.gen(function* () {
      const food = yield* decodeFoodDraft(foodDraft)
      expect(food.per100g.protein).toBe(10.6)
    }),
  )

  it.effect('refuses a weightless serving', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(decodeFoodDraft({ ...foodDraft, servingGrams: 0 }))
      expect(error._tag).toBe('SchemaError')
    }),
  )

  /**
   * An `Infinity` rate is the one that does real damage downstream: it survives
   * arithmetic, and `scaleMacros` turns it into an entry that fails `Natural` at
   * write time — at the moment the user taps "Log", not here.
   */
  it.effect.each([Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects %p as a per-100 g rate',
    (calories) =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(
          decodeFoodDraft({ ...foodDraft, per100g: { ...foodDraft.per100g, calories } }),
        )
        expect(error._tag).toBe('SchemaError')
      }),
  )

  it.effect('rejects a negative per-100 g rate', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        decodeFoodDraft({ ...foodDraft, per100g: { ...foodDraft.per100g, fat: -0.1 } }),
      )
      expect(error._tag).toBe('SchemaError')
    }),
  )
})

describe('rows off disk', () => {
  const storedFood = { id: 'food-1', ...foodDraft }

  it.effect('reads a complete stored food back whole', () =>
    Effect.gen(function* () {
      expect(yield* decodeStoredFood(storedFood)).toEqual(storedFood)
    }),
  )

  it.effect.each(['id', 'name', 'per100g', 'servingGrams', 'createdAt', 'lastUsedAt'] as const)(
    'refuses a stored food with no %s',
    (field) =>
      Effect.gen(function* () {
        const { [field]: _dropped, ...incomplete } = storedFood
        const error = yield* Effect.flip(decodeStoredFood(incomplete))
        expect(error._tag).toBe('SchemaError')
      }),
  )

  const storedEntry = {
    id: 'entry-1',
    name: 'Oats',
    meal: 'breakfast' as const,
    calories: 420,
    protein: 22,
    carbs: 58,
    fat: 12,
    loggedAt: 1,
    brand: 'Arla',
    grams: 100,
    foodId: 'food-1',
  }

  it.effect('reads a complete stored entry back whole', () =>
    Effect.gen(function* () {
      expect(yield* decodeStoredFoodEntry(storedEntry)).toEqual(storedEntry)
    }),
  )

  it.effect.each([
    'id',
    'name',
    'meal',
    'calories',
    'protein',
    'carbs',
    'fat',
    'loggedAt',
  ] as const)('refuses a stored entry with no %s', (field) =>
    Effect.gen(function* () {
      const { [field]: _dropped, ...incomplete } = storedEntry
      const error = yield* Effect.flip(decodeStoredFoodEntry(incomplete))
      expect(error._tag).toBe('SchemaError')
    }),
  )

  /**
   * The three v2 fields are the *only* ones a stored entry may omit, and that is
   * the whole migration/converter contract: rows the Dexie upgrade never saw —
   * a backup exported last month, a restored profile — arrive without them.
   */
  it.effect('accepts a v1-shaped entry, which is the only shape allowed to be partial', () =>
    Effect.gen(function* () {
      const { brand: _b, grams: _g, foodId: _f, ...v1 } = storedEntry
      expect(yield* decodeStoredFoodEntry(v1)).toEqual(v1)
    }),
  )

  it.effect('refuses a stored entry whose id is empty', () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(decodeStoredFoodEntry({ ...storedEntry, id: '' }))
      expect(error._tag).toBe('SchemaError')
    }),
  )

  const storedWeight = { id: 'weight-1', kilograms: 112.4, loggedAt: 1 }

  it.effect('reads a complete stored weight back whole', () =>
    Effect.gen(function* () {
      expect(yield* decodeStoredWeightEntry(storedWeight)).toEqual(storedWeight)
    }),
  )

  it.effect.each(['id', 'kilograms', 'loggedAt'] as const)(
    'refuses a stored weight with no %s',
    (field) =>
      Effect.gen(function* () {
        const { [field]: _dropped, ...incomplete } = storedWeight
        const error = yield* Effect.flip(decodeStoredWeightEntry(incomplete))
        expect(error._tag).toBe('SchemaError')
      }),
  )
})

describe('completing a v1 row', () => {
  /**
   * `null`, not a guessed portion: a v1 entry recorded macros, not a weighed
   * serving, and inventing 100 g would put a measurement in the timeline that
   * nobody took.
   */
  it('completes a v1-shaped row without inventing a portion', () => {
    expect(
      toFoodEntry({
        id: 'legacy',
        name: 'Oats',
        meal: 'breakfast',
        calories: 420,
        protein: 22,
        carbs: 58,
        fat: 12,
        loggedAt: 1,
      }),
    ).toEqual({
      id: 'legacy',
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
    })
  })

  it('leaves a complete row exactly as it found it', () => {
    const complete = {
      id: 'entry-1',
      name: 'Skyr',
      meal: 'breakfast' as const,
      calories: 95,
      protein: 17,
      carbs: 6,
      fat: 0,
      loggedAt: 1,
      brand: 'Arla',
      grams: 150,
      foodId: 'food-1',
    }
    expect(toFoodEntry(complete)).toEqual(complete)
  })
})

describe('weight entries', () => {
  it.effect('accepts a realistic weight', () =>
    Effect.gen(function* () {
      const draft = yield* decodeWeightEntryDraft({ kilograms: 112.4, loggedAt: 1 })
      expect(draft.kilograms).toBe(112.4)
    }),
  )

  it.effect.each([29.9, 350.1, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects %p kg as a body weight',
    (kilograms) =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(decodeWeightEntryDraft({ kilograms, loggedAt: 1 }))
        expect(error._tag).toBe('SchemaError')
      }),
  )

  /** The bounds themselves, so a widened range is a deliberate edit. */
  it.effect.each([30, 350])('accepts %p kg, the edge of the allowed range', (kilograms) =>
    Effect.gen(function* () {
      const draft = yield* decodeWeightEntryDraft({ kilograms, loggedAt: 1 })
      expect(draft.kilograms).toBe(kilograms)
    }),
  )

  it('answers the same question synchronously for the form', () => {
    expect(isWeightEntryDraft({ kilograms: 112.4, loggedAt: 1 })).toBe(true)
    expect(isWeightEntryDraft({ kilograms: 12, loggedAt: 1 })).toBe(false)
    expect(isWeightEntryDraft({ kilograms: Number.NaN, loggedAt: 1 })).toBe(false)
  })
})
