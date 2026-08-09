import { describe, expect, onTestFinished, vi } from 'vitest'
import { it } from '../fixtures'

/**
 * ARIA snapshots (Vitest 4.1, experimental): the accessibility tree of a
 * region, as text, compared against a committed baseline in `__snapshots__/`.
 *
 * The sibling `a11y.spec.ts` sweeps for *violations* — rules axe can name. It
 * passes just as happily when a `<nav>` quietly becomes a `<div>`, a heading
 * drops a level, or a dialog loses its accessible name: nothing is wrong, the
 * structure is simply gone. That regression is what these catch, and they
 * catch it in the terms a screen reader uses rather than in pixels, so the
 * diff is readable and there are no per-platform baselines to maintain.
 *
 * Keep them scoped to a region whose semantics are a promise — navigation and
 * dialogs. A snapshot of the whole app root would be re-recorded on every
 * copy change, and a baseline nobody reads is a baseline nobody trusts.
 * Rebaseline deliberately with `pnpm test:a11y -- --update`.
 */
describe('accessibility tree', () => {
  it('the tab bar names both destinations', async ({ dashboard }) => {
    await expect.element(dashboard.tabBar).toMatchAriaSnapshot()
  })

  /**
   * The clock is frozen because the sheet's header names the day it is logging
   * against, and an ARIA snapshot records text. Without this the baseline is
   * correct for exactly one day and then fails every morning — which is how a
   * snapshot stops being read and starts being re-recorded.
   *
   * Only `Date` is faked: the spec still waits on a lazily-loaded component and
   * on CSS transitions, and a fake `setTimeout` would hang both.
   */
  it('the food sheet is a labelled dialog with a labelled search', async ({ dashboard }) => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 0, 15, 12))
    onTestFinished(() => {
      vi.useRealTimers()
    })

    await dashboard.openQuickAdd()

    await expect.element(dashboard.quickAdd.root).toMatchAriaSnapshot()
  })
})
