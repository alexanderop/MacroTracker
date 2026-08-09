import type { Component } from 'vue'
import { CircleEllipsis, CookingPot, LayoutGrid, Sparkles } from '@lucide/vue'
import type { RouteName } from './index'
import { RouteNames } from './index'

/**
 * Bottom navigation, declared as data. Add a tab by adding an entry here —
 * the shell splits the items around the optional center action on its own.
 * `labelKey` is resolved through i18n in App.vue.
 */
export type NavItemConfig = {
  routeName: RouteName
  icon: Component
  labelKey: string
}

export const NAV_ITEMS: ReadonlyArray<NavItemConfig> = [
  { routeName: RouteNames.dashboard, icon: LayoutGrid, labelKey: 'nav.dashboard' },
  { routeName: RouteNames.foodLog, icon: CookingPot, labelKey: 'nav.foodLog' },
  { routeName: RouteNames.strategy, icon: Sparkles, labelKey: 'nav.strategy' },
  { routeName: RouteNames.settings, icon: CircleEllipsis, labelKey: 'nav.more' },
]
