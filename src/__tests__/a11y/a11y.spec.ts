import { describe } from 'vitest'
import { it } from '../fixtures'
import { assertNoViolations, assertNoPageLevelViolations } from '../helpers/a11y'
import { stubInstallPromptAvailable } from '../helpers/installEvent'
import { stubUpdateAvailable } from '../helpers/pwaUpdate'
import { SWEEPS } from './coverage'

/**
 * Every sweep runs in both themes.
 *
 * Contrast is the reason. `color-contrast` is the rule this tier reports most
 * often and the only one whose result depends on which palette is live, so a
 * single-theme sweep grades half the app: a token pair that fails only in dark
 * mode passes a light-only run, and dark mode is the one nobody screenshots by
 * accident. It doubles the tier's runtime, which for a handful of sweeps is
 * worth it. Structure sweeps are not repeated — landmarks do not change colour.
 */
const THEMES = ['light', 'dark'] as const

describe.each(THEMES)('accessibility, %s theme', (mode) => {
  /** The fixture puts the class back afterwards, so nothing here has to. */
  async function applyTheme(theme: { dark: () => Promise<void> }): Promise<void> {
    if (mode === 'dark') await theme.dark()
  }

  it(`${SWEEPS.dashboard} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)

    await assertNoViolations(dashboard.container)
  })

  it(`${SWEEPS.dashboardWithFood} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    await dashboard.addFood({ name: 'Greek yoghurt', calories: '240', protein: '25' })

    await assertNoViolations(dashboard.container)
  })

  it(`${SWEEPS.toast} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    // A toast is only ever on screen for a moment, which is exactly why it is
    // swept: it is the one piece of UI a reviewer never sits and looks at.
    await dashboard.addFood({ name: 'Groceries', calories: '100' })
    await dashboard.expectToast('1 logged')

    await assertNoViolations(dashboard.container)
  })

  it(`${SWEEPS.settings} has no violations`, async ({ settings, theme }) => {
    await applyTheme(theme)

    await assertNoViolations(settings.container)
  })

  it(`${SWEEPS.quickAdd} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    // openQuickAdd waits for the lazy-loaded sheet, so axe gets it mounted.
    await dashboard.openQuickAdd()

    await assertNoViolations(dashboard.quickAdd.root.element())
  })

  it(`${SWEEPS.foodSheetStaged} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    // A food in the library and one in the basket: the result row, the tray
    // chip, its grams editor and the staged half of the budget bars are all on
    // screen only in this state.
    await dashboard.addFood({ name: 'Skyr', grams: '150', calories: '95', protein: '17' })
    await dashboard.openQuickAdd()
    await dashboard.quickAdd.stageFromLibrary('Skyr')
    await dashboard.quickAdd.stagedChip('Skyr').click()

    await assertNoViolations(dashboard.quickAdd.root.element())
  })

  it(`${SWEEPS.foodSheetQuick} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    await dashboard.openQuickAdd()
    await dashboard.quickAdd.openTab('Quick')

    await assertNoViolations(dashboard.quickAdd.root.element())
  })

  it(`${SWEEPS.foodSheetCustom} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    await dashboard.openQuickAdd()
    await dashboard.quickAdd.openTab('Custom')

    await assertNoViolations(dashboard.quickAdd.root.element())
  })

  /**
   * The test browser has `BarcodeDetector` but no camera, so this renders the
   * scanner's camera-unavailable branch — which is also what a user who denied
   * the permission sees, and the one branch whose copy has to be readable.
   */
  it(`${SWEEPS.foodSheetScan} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    await dashboard.openQuickAdd()
    await dashboard.quickAdd.openTab('Scan')
    await dashboard.quickAdd.expectScannerReady()

    await assertNoViolations(dashboard.quickAdd.root.element())
  })

  it(`${SWEEPS.weightSheet} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    await dashboard.openInsights()
    await dashboard.openWeightSheet()

    await assertNoViolations(dashboard.weight.root.element())
  })

  it(`${SWEEPS.foodLog} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    await dashboard.openFoodLog()
    await assertNoViolations(dashboard.container)
  })

  it(`${SWEEPS.insights} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    await dashboard.openInsights()
    await assertNoViolations(dashboard.container)
  })

  it(`${SWEEPS.strategy} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    await dashboard.openStrategy()
    await assertNoViolations(dashboard.container)
  })

  it(`${SWEEPS.installBanner} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    stubInstallPromptAvailable()
    await dashboard.install.expectVisible()

    await assertNoViolations(dashboard.container)
  })

  it(`${SWEEPS.installDialog} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    stubInstallPromptAvailable()
    await dashboard.install.expectVisible()
    // openDialog waits for the lazy-loaded dialog, so axe gets it mounted.
    await dashboard.install.openDialog()

    await assertNoViolations(dashboard.install.dialog.element())
  })

  it(`${SWEEPS.updateBanner} has no violations`, async ({ dashboard, theme }) => {
    await applyTheme(theme)
    stubUpdateAvailable()
    await dashboard.update.expectVisible()

    await assertNoViolations(dashboard.container)
  })
})

// Container-scoped sweeps skip every rule axe classifies as page-level —
// landmark structure, heading-one, region. These run against the document
// so they actually execute; see the helper for what is and isn't included.
describe('page structure', () => {
  it('dashboard has a sound page structure', async ({ dashboard }) => {
    await assertNoPageLevelViolations(dashboard)
  })

  it('settings has a sound page structure', async ({ settings }) => {
    await assertNoPageLevelViolations(settings)
  })
})
