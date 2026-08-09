import { Effect } from 'effect'
import { describe, expect } from 'vitest'
import { listFoodEntries, listFoods, runDb } from '@/db'
import { it } from '../../fixtures'

const storedEntries = () => runDb(listFoodEntries.pipe(Effect.orDie))
const storedFoods = () => runDb(listFoods.pipe(Effect.orDie))

describe('food logging flow', () => {
  it('logs a food typed by hand and keeps it for next time', async ({ dashboard }) => {
    await dashboard.expectEmpty()

    await dashboard.addFood({
      name: 'Greek yoghurt',
      brand: 'Arla',
      grams: '200',
      calories: '170',
      protein: '20',
      carbs: '14',
      fat: '2',
    })

    await dashboard.expectToast('1 logged')
    expect(await storedEntries()).toMatchObject([
      { name: 'Greek yoghurt', brand: 'Arla', grams: 200, calories: 170, protein: 20 },
    ])
    // The point of the library: what was typed once is now a reusable food,
    // stored per 100 g so a different portion can be scaled from it.
    expect(await storedFoods()).toMatchObject([
      { name: 'Greek yoghurt', brand: 'Arla', servingGrams: 200, per100g: { calories: 85 } },
    ])

    await dashboard.openFoodLog()
    await dashboard.expectFood('Greek yoghurt')
  })

  it('offers a logged food back as a recent and scales the portion staged from it', async ({
    dashboard,
  }) => {
    await dashboard.addFood({ name: 'Skyr', grams: '100', calories: '63', protein: '11' })

    await dashboard.openQuickAdd()
    // No query typed: the panel opens on recents, which is what makes logging
    // the same food a second time one tap instead of a form.
    await dashboard.quickAdd.expectResult('Skyr')
    await dashboard.quickAdd.stageFromLibrary('Skyr')
    await dashboard.quickAdd.expectStaged('Skyr')
    await dashboard.quickAdd.adjustGrams('Skyr', 'More')
    await dashboard.quickAdd.commit()

    const entries = await storedEntries()
    expect(entries).toHaveLength(2)
    // 110 g of a 63 kcal/100 g food, rounded on the way to disk.
    expect(entries).toContainEqual(expect.objectContaining({ grams: 110, calories: 69 }))
    // Staged from the library, so nothing was added to it a second time.
    expect(await storedFoods()).toHaveLength(1)
  })

  it('stages several foods and commits them as one meal', async ({ dashboard }) => {
    await dashboard.openQuickAdd()
    await dashboard.quickAdd.setMeal('dinner')

    await dashboard.quickAdd.fillCustom({ name: 'Rice', grams: '150', calories: '200' })
    await dashboard.quickAdd.addToMeal()
    await dashboard.quickAdd.fillQuick({ calories: '90', fat: '10' })
    await dashboard.quickAdd.addToMeal()

    await dashboard.quickAdd.expectStaged('Rice')
    await dashboard.quickAdd.expectStaged('Quick add')
    await dashboard.quickAdd.commit()

    await dashboard.expectToast('2 logged')
    const entries = await storedEntries()
    expect(entries.map((entry) => entry.meal)).toEqual(['dinner', 'dinner'])
    // A quick add records macros, not a weighed portion — and stays out of the
    // library, since there is no food to reuse.
    expect(entries).toContainEqual(expect.objectContaining({ calories: 90, grams: null }))
    expect(await storedFoods()).toMatchObject([{ name: 'Rice' }])
  })

  it('keeps the basket when the sheet is closed mid-meal', async ({ dashboard }) => {
    await dashboard.openQuickAdd()
    await dashboard.quickAdd.fillCustom({ name: 'Rice', calories: '200' })
    await dashboard.quickAdd.addToMeal()
    await dashboard.quickAdd.expectStaged('Rice')

    await dashboard.quickAdd.root.getByRole('button', { name: 'Close' }).click()
    await dashboard.quickAdd.expectClosed()
    await dashboard.openQuickAdd()

    // Nothing was written, and nothing was thrown away either.
    expect(await storedEntries()).toEqual([])
    await dashboard.quickAdd.expectStaged('Rice')
  })

  it('logs a weigh-in from the insights screen', async ({ dashboard }) => {
    await dashboard.openInsights()
    await dashboard.openWeightSheet()

    await dashboard.weight.save('82.4')

    await dashboard.expectToast('Weight logged')
  })
})
