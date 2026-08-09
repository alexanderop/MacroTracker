import type { RouteRecordRaw, Router, RouterHistory } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'

export const RouteNames = {
  dashboard: 'dashboard',
  foodLog: 'food-log',
  insights: 'insights',
  strategy: 'strategy',
  settings: 'settings',
} as const

export type RouteName = (typeof RouteNames)[keyof typeof RouteNames]

declare module 'vue-router' {
  interface RouteMeta {
    /**
     * Full-screen routes (media players, immersive editors, onboarding) can
     * opt out of the bottom navigation. AppShell reads this flag.
     */
    hideNav?: boolean
  }
}

const routes: Array<RouteRecordRaw> = [
  {
    path: '/',
    name: RouteNames.dashboard,
    component: () => import('@/views/DashboardView.vue'),
  },
  {
    path: '/food-log',
    name: RouteNames.foodLog,
    component: () => import('@/views/FoodLogView.vue'),
  },
  {
    path: '/insights',
    name: RouteNames.insights,
    component: () => import('@/views/InsightsView.vue'),
  },
  {
    path: '/strategy',
    name: RouteNames.strategy,
    component: () => import('@/views/StrategyView.vue'),
  },
  {
    path: '/settings',
    name: RouteNames.settings,
    component: () => import('@/views/SettingsView.vue'),
  },
]

/**
 * Router factory instead of a singleton: the app creates one with web
 * history in main.ts, tests create isolated instances with memory history.
 */
export function createAppRouter(
  history: RouterHistory = createWebHistory(import.meta.env.BASE_URL),
): Router {
  return createRouter({ history, routes })
}
