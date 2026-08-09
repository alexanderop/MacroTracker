/**
 * Which a11y sweep covers which component.
 *
 * The a11y tier sweeps whole *screens*, not components in isolation, so
 * "this component has an a11y test" is not something the tier can be asked
 * directly — a component only gets swept if some sweep actually renders it,
 * and a component behind a conditional (a toast, an install banner, a note
 * card on an empty list) is not rendered by the default screen sweeps at all.
 *
 * This file is the answer written down: every component in the app names the
 * sweep that renders it, or names why it is not swept. `architecture/
 * a11yCoverage.test.ts` holds it to that — add a component without an entry
 * here and the arch tier fails, which is the whole point. Adding the entry is
 * a deliberate act; adding it dishonestly is on you.
 */

/**
 * The sweeps `a11y.spec.ts` runs, as ids so the maps below cannot name one
 * that does not exist — that check is the type system's, not a string match.
 * The values are noun phrases: the spec appends "has no violations".
 */
export const SWEEPS = {
  dashboard: 'dashboard',
  dashboardWithFood: 'dashboard with logged food',
  foodLog: 'food log',
  insights: 'insights',
  strategy: 'strategy',
  toast: 'a toast',
  settings: 'settings',
  quickAdd: 'the food sheet',
  foodSheetStaged: 'the food sheet with a staged food',
  foodSheetQuick: 'the food sheet’s quick tab',
  foodSheetCustom: 'the food sheet’s custom tab',
  foodSheetScan: 'the food sheet’s scan tab',
  weightSheet: 'the weight sheet',
  installBanner: 'the install banner',
  installDialog: 'the install dialog',
  updateBanner: 'the update banner',
} as const

export type SweepId = keyof typeof SWEEPS

/**
 * Component path (relative to `src/`) → the sweep that renders it.
 *
 * Where more than one sweep renders a component, name the one whose state is
 * the interesting one: `ToastViewport` is mounted in every sweep, but only
 * the `toast` sweep has a toast *in* it, and an empty live region is not what
 * anyone wants checked.
 */
export const A11Y_COVERAGE: Readonly<Record<string, SweepId>> = {
  'App.vue': 'dashboard',
  'components/AppShell.vue': 'dashboard',
  'components/PageHeader.vue': 'settings',
  'components/PageLayout.vue': 'settings',
  'components/PwaInstallDialog.vue': 'installDialog',
  'components/PwaInstallPrompt.vue': 'installBanner',
  'components/PwaUpdatePrompt.vue': 'updateBanner',
  'components/ToastViewport.vue': 'toast',
  'features/nutrition/components/FoodLogSheet.vue': 'quickAdd',
  'features/nutrition/components/FoodSearchPanel.vue': 'quickAdd',
  // Swept in the state that has something in it: an empty tray is a line of
  // text, and an empty budget bar is four zeroes.
  'features/nutrition/components/FoodResultRow.vue': 'foodSheetStaged',
  'features/nutrition/components/FoodBasketTray.vue': 'foodSheetStaged',
  'features/nutrition/components/FoodBudgetBars.vue': 'foodSheetStaged',
  'features/nutrition/components/FoodQuickAddPanel.vue': 'foodSheetQuick',
  'features/nutrition/components/FoodCustomPanel.vue': 'foodSheetCustom',
  'features/nutrition/components/FoodMacroFields.vue': 'foodSheetCustom',
  'features/nutrition/components/FoodBarcodeScanner.vue': 'foodSheetScan',
  'features/nutrition/components/QuickAddWeightSheet.vue': 'weightSheet',
  'views/DashboardView.vue': 'dashboard',
  'views/FoodLogView.vue': 'foodLog',
  'views/InsightsView.vue': 'insights',
  'views/StrategyView.vue': 'strategy',
  'views/SettingsView.vue': 'settings',
}

/**
 * Components deliberately left out of the a11y tier, each with the reason.
 *
 * A reason is not "it is hard to mount". If a component renders for a user,
 * it can be swept — the entries that belong here are the ones where the sweep
 * would grade something other than the shipped UI. Keep this map short; a
 * growing skip list is the finding, not the fix.
 */
export const A11Y_SKIPPED: Readonly<Record<string, string>> = {}
