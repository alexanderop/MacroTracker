import { expect, vi } from 'vitest'
import { page } from 'vitest/browser'
import { renderApp } from '../helpers/renderApp'
import { AppScreen } from './appScreen'
import { FoodLogSheet, type CustomFoodInput } from './foodLogSheet'
import { WeightSheet } from './weightSheet'

export class DashboardScreen extends AppScreen {
  /** Mounted app-wide in App.vue, so it is reachable from every screen. */
  readonly quickAdd = new FoodLogSheet()
  /** Mounted by the insights view; only reachable once `openInsights` ran. */
  readonly weight = new WeightSheet()

  static async open(): Promise<DashboardScreen> {
    const app = await renderApp('/')
    return new DashboardScreen(app.container, app.cleanup)
  }

  async openQuickAdd(): Promise<void> {
    await page.getByRole('button', { name: 'Log food' }).click()
    await this.quickAdd.expectReady()
  }

  /**
   * Log one food through the Custom tab, which is the path that also puts it in
   * the library — so a later spec can find it in the recents list.
   */
  async addFood(food: CustomFoodInput): Promise<void> {
    await this.openQuickAdd()
    await this.quickAdd.fillCustom(food)
    await this.quickAdd.addToMeal()
    await this.quickAdd.commit()
  }

  async openFoodLog(): Promise<void> {
    await page.getByRole('button', { name: 'Food log' }).click()
    await expect.element(page.getByRole('heading', { name: 'Food log' })).toBeVisible()
  }

  async openInsights(): Promise<void> {
    await page.getByRole('link', { name: 'Open weight insights' }).click()
    await expect.element(page.getByRole('heading', { name: 'Insights', exact: true })).toBeVisible()
  }

  async openWeightSheet(): Promise<void> {
    await page.getByRole('button', { name: 'Add weight' }).click()
    await this.weight.expectReady()
  }

  async openStrategy(): Promise<void> {
    await page.getByRole('button', { name: 'Strategy' }).click()
    await expect.element(page.getByRole('heading', { name: 'Strategy' })).toBeVisible()
  }

  readonly expectEmpty = vi.defineHelper(async (): Promise<void> => {
    await expect.element(page.getByText('Start with what you eat next')).toBeVisible()
  })

  readonly expectFood = vi.defineHelper(async (name: string): Promise<void> => {
    await expect.element(page.getByText(name, { exact: true })).toBeVisible()
  })
}
