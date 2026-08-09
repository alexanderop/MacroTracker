import type { FoodDraft, FoodEntryDraft, FoodLogItem, MacroRates, Meal } from '@/db'
import type { MacroTotals } from './domain'

/**
 * Where a staged item came from, which is the only thing that decides what
 * committing it writes:
 *
 * - `library` — a food that already exists; the commit adds an entry and moves
 *   the food back to the top of the recents list.
 * - `new` — scanned, searched online, or typed by hand; the commit creates a
 *   reusable food alongside the entry, so the next search finds it locally.
 * - `quick` — macros with no food behind them. Nothing reaches the library.
 *
 * A discriminated union rather than a `createsFood` flag beside an optional
 * `foodId`: "creates a food *and* points at an existing one" is not a reachable
 * state, and a shape that can express it is a shape someone will eventually
 * construct.
 */
type StagedSource =
  | { readonly source: 'library'; readonly foodId: string }
  | { readonly source: 'new' }
  | { readonly source: 'quick' }

/**
 * An item as a caller describes it, before the basket gives it an identity.
 * Spelled out rather than `Omit<StagedItem, 'stageId'>`, which would collapse
 * the union above into one shape with an optional `foodId`.
 */
export type UnstagedItem = StagedSource & {
  readonly name: string
  readonly brand: string | null
  readonly per100g: MacroRates
  /**
   * Always concrete. A quick add pins this to 100 and stores its macros as the
   * per-100 g figure, so scaling is the identity and every item in the basket
   * sums the same way — one code path, not one per source.
   */
  readonly grams: number
}

export type StagedItem = UnstagedItem & {
  /** Identity within the basket only; never persisted. */
  readonly stageId: string
}

/** Grams are meaningless for a quick add — its macros are the whole truth. */
export function isAdjustable(item: StagedItem): boolean {
  return item.source !== 'quick'
}

/** A rate per 100 g, scaled to a portion. */
export function scaleMacros(per100g: MacroRates, grams: number): MacroTotals {
  const factor = grams / 100
  return {
    calories: per100g.calories * factor,
    protein: per100g.protein * factor,
    carbs: per100g.carbs * factor,
    fat: per100g.fat * factor,
  }
}

function stagedMacros(item: UnstagedItem): MacroTotals {
  return scaleMacros(item.per100g, item.grams)
}

export function stagedTotals(items: ReadonlyArray<UnstagedItem>): MacroTotals {
  return items.reduce<MacroTotals>(
    (totals, item) => {
      const macros = stagedMacros(item)
      return {
        calories: totals.calories + macros.calories,
        protein: totals.protein + macros.protein,
        carbs: totals.carbs + macros.carbs,
        fat: totals.fat + macros.fat,
      }
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

export interface BuildCommitOptions {
  readonly meal: Meal
  readonly now: number
}

/**
 * Turn a basket into exactly the rows one transaction has to write.
 *
 * Pure on purpose: whether the basket became the right diary is decidable in the
 * unit tier in milliseconds, which leaves the browser tier to prove only the
 * thing it alone can — that the write was atomic.
 *
 * Macros are rounded here, once, on the way to disk. An entry stores whole units
 * (`MacroAmount` is `Schema.Natural`), so rounding at the boundary is what keeps
 * a day's total a plain sum: round-then-sum and sum-then-round disagree, and the
 * header and the timeline would each pick a different one.
 */
export function buildCommit(
  items: ReadonlyArray<StagedItem>,
  { meal, now }: BuildCommitOptions,
): Array<FoodLogItem> {
  return items.map((item) => {
    const macros = stagedMacros(item)
    const entry: FoodEntryDraft = {
      name: item.name,
      meal,
      calories: Math.round(macros.calories),
      protein: Math.round(macros.protein),
      carbs: Math.round(macros.carbs),
      fat: Math.round(macros.fat),
      loggedAt: now,
      brand: item.brand,
      // A quick add was never weighed; saying "100 g" would put a measurement
      // in the timeline that nobody took.
      grams: item.source === 'quick' ? null : item.grams,
      foodId: item.source === 'library' ? item.foodId : null,
    }

    const newFood: FoodDraft | null =
      item.source === 'new'
        ? {
            name: item.name,
            brand: item.brand,
            per100g: item.per100g,
            servingGrams: item.grams,
            createdAt: now,
            lastUsedAt: now,
          }
        : null

    return { entry, newFood }
  })
}
