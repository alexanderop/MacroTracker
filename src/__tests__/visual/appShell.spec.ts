import { describe, expect } from 'vitest'
import { it } from '../fixtures'

/**
 * Screenshot baselines live in __screenshots__/ next to this file and are
 * platform-specific. Regenerate deliberately with `pnpm test:visual:update`
 * after intentional UI changes — see docs/testing-strategy.md.
 */
describe('visual regression', () => {
  it('app shell, light', async ({ dashboard, theme }) => {
    await dashboard.expectEmpty()
    await theme.light()

    await expect(dashboard.root).toMatchScreenshot('app-shell-light')
  })

  it('app shell, dark', async ({ dashboard, theme }) => {
    await dashboard.expectEmpty()

    await theme.dark()

    await expect(dashboard.root).toMatchScreenshot('app-shell-dark')
  })
})
