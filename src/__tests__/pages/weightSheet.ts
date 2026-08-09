import { expect, vi } from 'vitest'
import type { Locator } from 'vitest/browser'
import { page } from 'vitest/browser'

/** Mirrors `QuickAddWeightSheet.vue`, opened from the insights screen. */
export class WeightSheet {
  get root(): Locator {
    return page.getByRole('dialog')
  }

  get field(): Locator {
    return this.root.getByLabelText('Scale weight')
  }

  get saveButton(): Locator {
    return this.root.getByRole('button', { name: 'Save' })
  }

  async save(kilograms: string): Promise<void> {
    await this.field.fill(kilograms)
    await this.saveButton.click()
    await this.expectClosed()
  }

  readonly expectReady = vi.defineHelper(async (): Promise<void> => {
    await expect.element(this.root).toBeVisible()
    await expect.element(this.saveButton).toBeInViewport()
  })

  readonly expectClosed = vi.defineHelper(async (): Promise<void> => {
    await expect.element(this.root).not.toBeInTheDocument()
  })
}
