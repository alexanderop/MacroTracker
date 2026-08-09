import { describe, expect, it } from 'vitest'
import type { MacroRates } from '@/db'
import {
  buildCommit,
  isAdjustable,
  scaleMacros,
  stagedTotals,
  type StagedItem,
} from '@/features/nutrition/staging'

const skyr: MacroRates = { calories: 63, protein: 11, carbs: 4, fat: 0.2 }

function staged(overrides: Partial<StagedItem> = {}): StagedItem {
  return {
    stageId: 'staged-1',
    source: 'new',
    name: 'Skyr',
    brand: 'Arla',
    per100g: skyr,
    grams: 150,
    ...overrides,
  } as StagedItem
}

describe('scaling a portion', () => {
  it('scales every macro by the portion', () => {
    expect(scaleMacros(skyr, 150)).toEqual({
      calories: 94.5,
      protein: 16.5,
      carbs: 6,
      fat: 0.30000000000000004,
    })
  })

  it('treats 100 g as the identity, which is what a quick add relies on', () => {
    expect(scaleMacros(skyr, 100)).toEqual(skyr)
  })
})

describe('the staging basket', () => {
  it('totals what is staged, unrounded', () => {
    const totals = stagedTotals([staged(), staged({ stageId: 'staged-2', grams: 50 })])
    expect(totals.calories).toBeCloseTo(126, 10)
    expect(totals.protein).toBeCloseTo(22, 10)
  })

  it('offers a grams stepper for foods but not for a quick add', () => {
    expect(isAdjustable(staged())).toBe(true)
    expect(isAdjustable(staged({ source: 'quick' }))).toBe(false)
  })
})

describe('building a commit', () => {
  it('creates a library food for something staged from a scan or a form', () => {
    const [item] = buildCommit([staged()], { meal: 'lunch', now: 1000 })

    expect(item?.newFood).toMatchObject({
      name: 'Skyr',
      brand: 'Arla',
      per100g: skyr,
      servingGrams: 150,
      createdAt: 1000,
      lastUsedAt: 1000,
    })
    // The id is the repository's to assign, so the entry cannot carry one yet.
    expect(item?.entry).toMatchObject({ meal: 'lunch', grams: 150, foodId: null, brand: 'Arla' })
  })

  it('points at an existing food instead of creating a second copy of it', () => {
    const [item] = buildCommit([staged({ source: 'library', foodId: 'food-7' } as never)], {
      meal: 'dinner',
      now: 1000,
    })

    expect(item?.newFood).toBeNull()
    expect(item?.entry.foodId).toBe('food-7')
  })

  it('records no portion for a quick add, because none was measured', () => {
    const [item] = buildCommit([staged({ source: 'quick', grams: 100 })], {
      meal: 'snack',
      now: 1000,
    })

    expect(item?.entry.grams).toBeNull()
    expect(item?.newFood).toBeNull()
  })

  /**
   * The interesting half of the rounding rule. `MacroAmount` is a natural
   * number, so the scaled figure has to land on one somewhere — and doing it
   * here, once, per entry is what keeps a day's total a plain sum of what the
   * timeline shows.
   */
  it('rounds each entry to whole units on the way to disk', () => {
    const [item] = buildCommit([staged()], { meal: 'lunch', now: 1000 })

    expect(item?.entry).toMatchObject({ calories: 95, protein: 17, carbs: 6, fat: 0 })
  })

  it('stamps every entry in one commit with the same meal and time', () => {
    const items = buildCommit([staged(), staged({ stageId: 'staged-2', name: 'Oats' })], {
      meal: 'breakfast',
      now: 4242,
    })

    expect(items.map((item) => item.entry.loggedAt)).toEqual([4242, 4242])
    expect(items.map((item) => item.entry.meal)).toEqual(['breakfast', 'breakfast'])
  })
})
