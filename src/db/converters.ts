import { Result, Schema } from 'effect'

const Timestamp = Schema.Natural

/**
 * A macro figure as it is *logged*: whole units. Everything the app displays is
 * rounded anyway, and keeping the stored value integral is what lets a day's
 * totals be a plain sum rather than a sum-then-round — three entries of 10.4 g
 * protein must not read as 31 g in the timeline and 31.2 g in the header.
 */
const MacroAmount = Schema.Natural

/**
 * A macro figure per 100 g, which is a *rate* and genuinely fractional: Open
 * Food Facts reports protein to one decimal, and rounding a rate before scaling
 * it compounds — 10.6 g/100 g logged as 11 is a 4% error on every portion ever
 * weighed against it.
 */
const MacroRate = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))

/** A weighed portion. Zero grams is not a portion, it is a missing measurement. */
const Grams = Schema.Finite.check(Schema.isGreaterThan(0))

export const Meal = Schema.Literals(['breakfast', 'lunch', 'dinner', 'snack'])
export type Meal = typeof Meal.Type

/** The four macros per 100 g of a food — the shape a portion is scaled from. */
export const MacroRates = Schema.Struct({
  calories: MacroRate,
  protein: MacroRate,
  carbs: MacroRate,
  fat: MacroRate,
})

export interface MacroRates extends Schema.Schema.Type<typeof MacroRates> {}

/**
 * A food in the user's library: reusable, per 100 g, and *separate* from the
 * entries that reference it.
 *
 * The split is what makes logging the same yoghurt twice cheaper the second
 * time, and it is also why an entry carries its own macros rather than a
 * foreign key alone — see `FoodEntryDraft.foodId`.
 */
export const FoodDraft = Schema.Struct({
  name: Schema.Trim.check(Schema.isNonEmpty()),
  brand: Schema.NullOr(Schema.String),
  per100g: MacroRates,
  /** The portion offered first when this food is picked again. */
  servingGrams: Grams,
  createdAt: Timestamp,
  /** Drives the "recents" list the search panel opens on. */
  lastUsedAt: Timestamp,
})

export interface FoodDraft extends Schema.Schema.Type<typeof FoodDraft> {}

export const StoredFood = Schema.Struct({
  ...FoodDraft.fields,
  id: Schema.NonEmptyString,
  name: Schema.String,
})

export interface StoredFood extends Schema.Schema.Type<typeof StoredFood> {}
export type Food = StoredFood

export const decodeStoredFood = Schema.decodeUnknownEffect(StoredFood)
export const decodeFoodDraft = Schema.decodeUnknownEffect(FoodDraft)

export const FoodEntryDraft = Schema.Struct({
  name: Schema.Trim.check(Schema.isNonEmpty()),
  meal: Meal,
  calories: MacroAmount,
  protein: MacroAmount,
  carbs: MacroAmount,
  fat: MacroAmount,
  loggedAt: Timestamp,
  /**
   * The brand shown beside the name, when the food came from a library entry or
   * a scan. `null` for anything typed by hand.
   */
  brand: Schema.NullOr(Schema.String),
  /**
   * The portion the macros above were scaled from, or `null` for an entry whose
   * macros *are* the whole truth — a quick add, and every entry written before
   * portions existed.
   */
  grams: Schema.NullOr(Grams),
  /**
   * The library food this came from, when there is one.
   *
   * Provenance only: the macros above are a *snapshot*, deliberately copied
   * rather than read through this id. Correcting a food's per-100 g figures next
   * month must not silently rewrite what last month's days say you ate.
   */
  foodId: Schema.NullOr(Schema.NonEmptyString),
})

export interface FoodEntryDraft extends Schema.Schema.Type<typeof FoodEntryDraft> {}

/**
 * A stored row is its draft plus the id Dexie assigned. Spread rather than
 * restated so a macro added to the draft cannot be silently dropped on read.
 * `name` widens to a plain string because the write already trimmed it — a
 * stored row is not re-trimmed, it is checked for being there at all.
 *
 * The three v2 fields are `optionalKey` here and required in the draft, which is
 * the whole converter/migration contract: the Dexie `upgrade()` fills them in
 * for rows that were on disk when the app updated, and this accepts the v1 shape
 * for the rows that bypass it — a backup exported last month, or a row from a
 * future sync peer. `toFoodEntry` is what turns either into a complete object.
 */
export const StoredFoodEntry = Schema.Struct({
  ...FoodEntryDraft.fields,
  id: Schema.NonEmptyString,
  name: Schema.String,
  brand: Schema.optionalKey(Schema.NullOr(Schema.String)),
  grams: Schema.optionalKey(Schema.NullOr(Grams)),
  foodId: Schema.optionalKey(Schema.NullOr(Schema.NonEmptyString)),
})

export interface StoredFoodEntry extends Schema.Schema.Type<typeof StoredFoodEntry> {}

/** A food entry as the app works with it: every field present. */
export interface FoodEntry extends Omit<StoredFoodEntry, 'brand' | 'grams' | 'foodId'> {
  readonly brand: string | null
  readonly grams: number | null
  readonly foodId: string | null
}

/**
 * Normalises any shape this app has ever written into a complete entry.
 *
 * A v1 row has no portion and no provenance, and `null` says exactly that —
 * inventing `grams: 100` would claim a measurement nobody took, and the timeline
 * would start showing "100 g" under entries that were typed as bare calories.
 */
export const toFoodEntry = (stored: StoredFoodEntry): FoodEntry => ({
  ...stored,
  brand: stored.brand ?? null,
  grams: stored.grams ?? null,
  foodId: stored.foodId ?? null,
})

/**
 * One line of a meal about to be written: the entry, plus the library food that
 * has to exist for it if this is the first time the user logged that food.
 *
 * The pair travels together because it is written together — a food whose entry
 * failed would sit in the library as a thing the user never ate, and an entry
 * pointing at a food that was never created would be a dangling reference in a
 * database with no foreign keys to catch it. `NutritionRepo.commitFoodLog`
 * writes a whole meal's worth in one transaction for exactly that reason.
 *
 * `newFood` set means "create this and point the entry at it"; the repository
 * assigns the id, so `entry.foodId` is ignored in that case and carries the
 * existing library id otherwise (or `null` for a quick add, which is macros with
 * no food behind them).
 */
// Stryker disable next-line ObjectLiteral: type-only — nothing decodes the pair, so emptying it changes no behavior. `validateBatch` decodes the two halves separately (it has to assign the food's id in between), and both of those decoders are asserted in src/__tests__/unit/db/nutritionConverters.spec.ts.
export const FoodLogItem = Schema.Struct({
  entry: FoodEntryDraft,
  newFood: Schema.NullOr(FoodDraft),
})

export interface FoodLogItem extends Schema.Schema.Type<typeof FoodLogItem> {}

export const decodeStoredFoodEntry = Schema.decodeUnknownEffect(StoredFoodEntry)
export const decodeFoodEntryDraft = Schema.decodeUnknownEffect(FoodEntryDraft)

const Kilograms = Schema.Finite.check(
  Schema.isGreaterThanOrEqualTo(30),
  Schema.isLessThanOrEqualTo(350),
)

export const WeightEntryDraft = Schema.Struct({
  kilograms: Kilograms,
  loggedAt: Timestamp,
})

export interface WeightEntryDraft extends Schema.Schema.Type<typeof WeightEntryDraft> {}

export const StoredWeightEntry = Schema.Struct({
  ...WeightEntryDraft.fields,
  id: Schema.NonEmptyString,
})

export interface StoredWeightEntry extends Schema.Schema.Type<typeof StoredWeightEntry> {}
export type WeightEntry = StoredWeightEntry

export const decodeStoredWeightEntry = Schema.decodeUnknownEffect(StoredWeightEntry)
export const decodeWeightEntryDraft = Schema.decodeUnknownEffect(WeightEntryDraft)
const parseWeightEntryDraft = Schema.decodeUnknownResult(WeightEntryDraft)

export const isWeightEntryDraft = (input: unknown): input is WeightEntryDraft =>
  Result.isSuccess(parseWeightEntryDraft(input))
