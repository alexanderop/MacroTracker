import type { FoodEntry, Meal, WeightEntry } from '@/db'

export const DAILY_TARGETS = {
  calories: 2400,
  protein: 185,
  carbs: 250,
  fat: 75,
  fibre: 35,
  steps: 9000,
} as const

/** One calendar day in milliseconds. Day boundaries still go through
 * `startOfLocalDay`, since a DST day is 23 or 25 hours long. */
export const DAY_MS = 86_400_000

export interface MacroTotals {
  calories: number
  protein: number
  carbs: number
  fat: number
}

/** A calendar day's totals, keyed by the timestamp of its local midnight. */
export interface DayTotals extends MacroTotals {
  day: number
}

/**
 * Local midnight for a timestamp — the identity of a calendar day everywhere in
 * this feature, including the one the staging basket is pinned to.
 */
export function startOfLocalDay(timestamp: number): number {
  const date = new Date(timestamp)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function isSameLocalDay(left: number, right: number): boolean {
  return startOfLocalDay(left) === startOfLocalDay(right)
}

export function entriesForDay(
  entries: ReadonlyArray<FoodEntry>,
  timestamp: number,
): Array<FoodEntry> {
  return entries.filter((entry) => isSameLocalDay(entry.loggedAt, timestamp))
}

export function totalMacros(entries: ReadonlyArray<FoodEntry>): MacroTotals {
  return entries.reduce<MacroTotals>(
    (totals, entry) => ({
      calories: totals.calories + entry.calories,
      protein: totals.protein + entry.protein,
      carbs: totals.carbs + entry.carbs,
      fat: totals.fat + entry.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

export function groupByMeal(entries: ReadonlyArray<FoodEntry>): Record<Meal, Array<FoodEntry>> {
  const groups: Record<Meal, Array<FoodEntry>> = {
    breakfast: [],
    lunch: [],
    dinner: [],
    snack: [],
  }
  for (const entry of entries.toSorted((a, b) => b.loggedAt - a.loggedAt)) {
    groups[entry.meal].push(entry)
  }
  return groups
}

/**
 * The last `days` calendar days ending today, each with its macro totals —
 * including the days nothing was logged, which are the point of the window.
 *
 * All four macros rather than calories alone, because the same window backs the
 * dashboard's calorie columns and the strategy screen's protein row; two
 * callers building the same seven days from different helpers is how they end
 * up disagreeing about which days count.
 *
 * One pass over the entries, not one filter per day: the atom holds the whole
 * food history, so `entriesForDay` × 7 is 7 × N comparisons with four `Date`
 * allocations each. Bucketing by day index costs N.
 */
export function dailyTotals(
  entries: ReadonlyArray<FoodEntry>,
  today: number,
  days = 7,
): Array<DayTotals> {
  const firstDay = startOfLocalDay(today) - (days - 1) * DAY_MS
  const series = Array.from({ length: days }, (_, index) => ({
    day: firstDay + index * DAY_MS,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
  }))

  for (const entry of entries) {
    // Rounded, not floored: a DST boundary inside the window makes one day 23
    // or 25 hours long, which would otherwise shift every entry past it.
    const index = Math.round((startOfLocalDay(entry.loggedAt) - firstDay) / DAY_MS)
    const day = series[index]
    if (day === undefined) continue
    day.calories += entry.calories
    day.protein += entry.protein
    day.carbs += entry.carbs
    day.fat += entry.fat
  }

  return series
}

/** The days in a series the user actually logged something on. */
export function loggedDays(series: ReadonlyArray<DayTotals>): Array<DayTotals> {
  return series.filter((day) => day.calories > 0)
}

/**
 * Mean calories over the days that were logged.
 *
 * Untouched days are dropped rather than averaged in as zero — a week with
 * three of them would otherwise report an intake 40% below what was actually
 * eaten, which is exactly the direction that misleads. `undefined` rather than
 * `0` when nothing is logged, so a caller has to render a placeholder instead
 * of a number nobody ate.
 */
export function averageIntake(series: ReadonlyArray<DayTotals>): number | undefined {
  const logged = loggedDays(series)
  if (logged.length === 0) return undefined
  return logged.reduce((sum, day) => sum + day.calories, 0) / logged.length
}

/**
 * Exponentially smoothed weight, oldest first.
 *
 * The sort is this function's own contract rather than the caller's: it is a
 * pure function over a history, and a trend computed in scale-entry order
 * would be nonsense. `weightEntriesAtom` already hands over ascending rows, so
 * in practice this is a copy of an already-ordered array — cheap next to
 * getting it silently wrong for any caller that is not the atom.
 */
export function trendWeights(entries: ReadonlyArray<WeightEntry>): Array<number> {
  const sorted = entries.toSorted((a, b) => a.loggedAt - b.loggedAt)
  if (sorted.length === 0) return []
  const alpha = 0.35
  const trend = [sorted[0]!.kilograms]
  for (const entry of sorted.slice(1)) {
    const previous = trend.at(-1) ?? entry.kilograms
    trend.push(previous + alpha * (entry.kilograms - previous))
  }
  return trend
}

/**
 * Change across a smoothed trend, or `undefined` when there is not enough of
 * one to have a direction. Two readings is the minimum that can describe a
 * change; below that the honest answer is that we do not know yet.
 */
export function weightDelta(trend: ReadonlyArray<number>): number | undefined {
  if (trend.length < 2) return undefined
  return trend.at(-1)! - trend[0]!
}

export function percent(value: number, target: number): number {
  if (target <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((value / target) * 100)))
}

/** One macro's budget bar, split into what is logged and what is only staged. */
export interface BudgetSegments {
  /** Width of the already-logged segment, as a percentage of the bar. */
  readonly loggedPct: number
  /** Width of the staged-but-uncommitted segment, drawn after `loggedPct`. */
  readonly stagedPct: number
  /** Where the target sits. Below 100 exactly when the bar has grown past it. */
  readonly tickPct: number
  readonly over: boolean
}

/**
 * Lay out a macro budget bar so that going over target stays legible.
 *
 * The bar scales to `max(logged + staged, target)` and carries a tick *at* the
 * target rather than clamping there. A clamped bar draws 2410/2400 and 4000/2400
 * identically — it saturates at exactly the moment the logged-versus-staged
 * split is trying to answer the only question the basket raises: what does
 * committing this cost me?
 *
 * `percent` above deliberately still clamps. It feeds the dashboard's fill bars,
 * which are 0–100 by construction and have nowhere to grow.
 */
export function budgetSegments(logged: number, staged: number, target: number): BudgetSegments {
  const used = Math.max(0, logged)
  const pending = Math.max(0, staged)
  const total = used + pending
  if (target <= 0) return { loggedPct: 0, stagedPct: 0, tickPct: 0, over: total > 0 }
  const scale = Math.max(total, target)
  return {
    loggedPct: (used / scale) * 100,
    stagedPct: (pending / scale) * 100,
    tickPct: (target / scale) * 100,
    over: total > target,
  }
}
