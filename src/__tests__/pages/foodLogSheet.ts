import { expect, vi } from 'vitest'
import type { Locator } from 'vitest/browser'
import { page } from 'vitest/browser'

/** A food typed out on the Custom tab — the path that also fills the library. */
export interface CustomFoodInput {
  name: string
  brand?: string
  grams?: string
  calories: string
  protein?: string
  carbs?: string
  fat?: string
}

/** Macros with no food behind them, from the Quick tab. */
export interface QuickMacrosInput {
  calories: string
  protein?: string
  carbs?: string
  fat?: string
}

/**
 * The food-logging sheet: four tabs over one staging basket.
 *
 * Mirrors `FoodLogSheet.vue`. The commit button carries its own count ("Log 3"),
 * so it is matched by a name pattern rather than an exact string — the count is
 * the thing under test in some specs, and an object that spelled it out would
 * have to be told the number before it could find the button.
 */
export class FoodLogSheet {
  get root(): Locator {
    return page.getByRole('dialog')
  }

  get searchField(): Locator {
    return this.root.getByRole('searchbox', { name: 'Search foods' })
  }

  get commitButton(): Locator {
    return this.root.getByRole('button', { name: /^Log/ })
  }

  tab(name: 'Search' | 'Scan' | 'Quick' | 'Custom'): Locator {
    return this.root.getByRole('button', { name, exact: true })
  }

  /** The "add this to the basket" button on a search result. */
  result(name: string): Locator {
    return this.root.getByRole('button', { name: `Add ${name}` })
  }

  /** A staged item's chip in the tray, which is also its editor toggle. */
  stagedChip(name: string): Locator {
    return this.root.getByRole('button', { name: `Adjust ${name}` })
  }

  async openTab(name: 'Search' | 'Scan' | 'Quick' | 'Custom'): Promise<void> {
    await this.tab(name).click()
  }

  async search(query: string): Promise<void> {
    await this.searchField.fill(query)
  }

  /** Stage a food that is already in the library, from the search results. */
  async stageFromLibrary(name: string): Promise<void> {
    await this.result(name).click()
  }

  async fillCustom(food: CustomFoodInput): Promise<void> {
    await this.openTab('Custom')
    await this.root.getByLabelText('Food', { exact: true }).fill(food.name)
    if (food.brand !== undefined) await this.root.getByLabelText('Brand').fill(food.brand)
    if (food.grams !== undefined) await this.root.getByLabelText('Serving (g)').fill(food.grams)
    await this.fillMacros(food)
  }

  async fillQuick(macros: QuickMacrosInput): Promise<void> {
    await this.openTab('Quick')
    await this.fillMacros(macros)
  }

  /** Stage what the open panel's form describes. Both panels label it the same. */
  async addToMeal(): Promise<void> {
    await this.root.getByRole('button', { name: 'Add to meal' }).click()
  }

  async setMeal(meal: string): Promise<void> {
    await this.root.getByLabelText('Meal').selectOptions(meal)
  }

  async adjustGrams(name: string, direction: 'More' | 'Less'): Promise<void> {
    await this.stagedChip(name).click()
    await this.root.getByRole('button', { name: `${direction} ${name}` }).click()
  }

  /**
   * Commit the basket and wait for the sheet to go.
   *
   * It closes only once the write has landed, which is what makes a second
   * `commit()` — or an assertion against IndexedDB — safe to run straight after.
   */
  async commit(): Promise<void> {
    await this.commitButton.click()
    await this.expectClosed()
  }

  private async fillMacros(macros: QuickMacrosInput): Promise<void> {
    await this.root.getByLabelText('Calories').fill(macros.calories)
    if (macros.protein !== undefined) {
      await this.root.getByLabelText('Protein (g)').fill(macros.protein)
    }
    if (macros.carbs !== undefined) await this.root.getByLabelText('Carbs (g)').fill(macros.carbs)
    if (macros.fat !== undefined) await this.root.getByLabelText('Fat (g)').fill(macros.fat)
  }

  readonly expectReady = vi.defineHelper(async (): Promise<void> => {
    await expect.element(this.root).toBeVisible()
    // In the viewport, not merely rendered: the sheet is 92dvh and the search
    // field is pinned to its bottom edge, which is the first thing to be clipped
    // if the layout regresses.
    await expect.element(this.searchField).toBeInViewport()
  })

  readonly expectClosed = vi.defineHelper(async (): Promise<void> => {
    await expect.element(this.root).not.toBeInTheDocument()
  })

  /**
   * The scanner is loaded on first use, so anything that grades the Scan tab
   * has to wait for the chunk. Cancel is the last control it renders and the
   * one that exists in both the working and the camera-unavailable branch.
   */
  readonly expectScannerReady = vi.defineHelper(async (): Promise<void> => {
    await expect.element(this.root.getByRole('button', { name: 'Cancel' })).toBeVisible()
  })

  readonly expectStaged = vi.defineHelper(async (name: string): Promise<void> => {
    await expect.element(this.stagedChip(name)).toBeVisible()
  })

  readonly expectResult = vi.defineHelper(async (name: string): Promise<void> => {
    await expect.element(this.result(name)).toBeVisible()
  })
}
