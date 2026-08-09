import { describe, expect, it } from 'vitest'
import type { FoodEntry, WeightEntry } from '@/db'
import {
  averageIntake,
  budgetSegments,
  dailyTotals,
  entriesForDay,
  groupByMeal,
  loggedDays,
  percent,
  totalMacros,
  trendWeights,
  weightDelta,
} from '@/features/nutrition/domain'

const noon = (day: number): number => new Date(2026, 7, day, 12).getTime()

function food(overrides: Partial<FoodEntry> = {}): FoodEntry {
  return {
    id: 'food',
    name: 'Lunch',
    meal: 'lunch',
    calories: 500,
    protein: 30,
    carbs: 55,
    fat: 18,
    loggedAt: noon(8),
    brand: null,
    grams: null,
    foodId: null,
    ...overrides,
  }
}

describe('nutrition summaries', () => {
  it('totals the macros a user logged', () => {
    expect(totalMacros([food(), food({ id: 'second', calories: 250, protein: 15 })])).toEqual({
      calories: 750,
      protein: 45,
      carbs: 110,
      fat: 36,
    })
  })

  it('keeps entries on their local calendar day', () => {
    expect(entriesForDay([food(), food({ id: 'yesterday', loggedAt: noon(7) })], noon(8))).toEqual([
      food(),
    ])
  })

  it('groups a flexible timeline by meal without losing empty groups', () => {
    const grouped = groupByMeal([food({ meal: 'snack' })])
    expect(grouped.snack).toHaveLength(1)
    expect(grouped.breakfast).toEqual([])
  })

  it('builds a seven-day series including days with no food', () => {
    const series = dailyTotals([food()], noon(8))
    expect(series).toHaveLength(7)
    expect(series.at(-1)?.calories).toBe(500)
    expect(series.slice(0, -1).every((day) => day.calories === 0)).toBe(true)
  })

  it('totals every macro per day, not just calories', () => {
    const series = dailyTotals([food(), food({ id: 'second', loggedAt: noon(8) })], noon(8))
    expect(series.at(-1)).toMatchObject({ calories: 1000, protein: 60, carbs: 110, fat: 36 })
  })

  it('leaves entries outside the window out of the series', () => {
    const series = dailyTotals([food({ id: 'old', loggedAt: noon(1) })], noon(8))
    expect(series.every((day) => day.calories === 0)).toBe(true)
  })

  it('averages only the days that were logged, so blanks cannot drag it down', () => {
    const series = dailyTotals([food(), food({ id: 'second', loggedAt: noon(7) })], noon(8))
    expect(loggedDays(series)).toHaveLength(2)
    expect(averageIntake(series)).toBe(500)
  })

  it('has no average to report before anything is logged', () => {
    expect(averageIntake(dailyTotals([], noon(8)))).toBeUndefined()
  })

  it('reports no weight change until there are two readings to compare', () => {
    expect(weightDelta([])).toBeUndefined()
    expect(weightDelta([100])).toBeUndefined()
    expect(weightDelta([100, 99, 98])).toBe(-2)
  })

  it('smooths scale noise instead of presenting the latest reading as the trend', () => {
    const weights: Array<WeightEntry> = [
      { id: 'one', kilograms: 100, loggedAt: noon(6) },
      { id: 'two', kilograms: 102, loggedAt: noon(7) },
      { id: 'three', kilograms: 99, loggedAt: noon(8) },
    ]
    expect(trendWeights(weights)).toEqual([100, 100.7, 100.105])
  })

  it('clamps progress for display', () => {
    expect(percent(120, 100)).toBe(100)
    expect(percent(-10, 100)).toBe(0)
    expect(percent(10, 0)).toBe(0)
  })
})

describe('budget bars', () => {
  it('splits the bar into what is logged and what is only staged', () => {
    expect(budgetSegments(600, 400, 2000)).toEqual({
      loggedPct: 30,
      stagedPct: 20,
      tickPct: 100,
      over: false,
    })
  })

  /**
   * The whole reason this is not `percent`. A clamped bar draws 2010/2000 and
   * 4000/2000 identically — it saturates at exactly the moment the staged
   * segment is trying to answer "what does committing this cost me?".
   */
  it('grows past the target and marks where the target was', () => {
    const segments = budgetSegments(2000, 2000, 2000)

    expect(segments.over).toBe(true)
    expect(segments.tickPct).toBe(50)
    expect(segments.loggedPct + segments.stagedPct).toBe(100)
  })

  it('ignores negatives rather than drawing a bar backwards', () => {
    expect(budgetSegments(-100, -100, 2000)).toMatchObject({ loggedPct: 0, stagedPct: 0 })
  })

  it('reports being over when there is no target to be under', () => {
    expect(budgetSegments(10, 0, 0)).toEqual({
      loggedPct: 0,
      stagedPct: 0,
      tickPct: 0,
      over: true,
    })
  })
})
