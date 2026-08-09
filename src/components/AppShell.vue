<script setup lang="ts">
import { computed, useSlots } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import type { NavItem } from '@/types/navigation'

/**
 * Mobile app shell: fixed-height flex column with a scrollable main area and
 * a bottom tab bar. Navigation is config-driven — pass the tabs as `items`
 * (see src/router/navigation.ts). An optional #center-action slot renders a
 * floating action button between the two halves of the tab bar.
 *
 * Full-screen routes opt out of the tab bar with `meta: { hideNav: true }`.
 */
const { items } = defineProps<{
  items: ReadonlyArray<NavItem>
}>()

defineSlots<{
  default: () => unknown
  'center-action'?: () => unknown
}>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const slots = useSlots()

const hideNavigation = computed(() => route.meta.hideNav === true)
const hasCenterAction = computed(() => slots['center-action'] !== undefined)

// With a center action the tabs split around it; without one they form a
// plain tab bar and the right half stays empty.
const splitIndex = computed(() => Math.ceil(items.length / 2))
const leftItems = computed(() => (hasCenterAction.value ? items.slice(0, splitIndex.value) : items))
const rightItems = computed(() => (hasCenterAction.value ? items.slice(splitIndex.value) : []))

function isActive(routeName: string): boolean {
  return route.name === routeName
}

function navigate(routeName: string): void {
  void router.push({ name: routeName })
}
</script>

<template>
  <div class="flex h-dvh flex-col bg-background">
    <main tabindex="0" class="flex-1 overflow-y-auto focus-visible:outline-none">
      <slot />
    </main>

    <nav
      v-if="!hideNavigation"
      :aria-label="t('nav.ariaLabel')"
      class="sticky bottom-0 z-30 border-t border-border/80 bg-background/96 backdrop-blur-xl safe-area-bottom"
    >
      <div class="flex justify-around">
        <button
          v-for="item in leftItems"
          :key="item.routeName"
          type="button"
          class="relative flex min-h-touch-target flex-1 flex-col items-center justify-center px-2 py-2 transition-colors"
          :class="
            isActive(item.routeName)
              ? 'text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          "
          :aria-current="isActive(item.routeName) ? 'page' : undefined"
          @click="navigate(item.routeName)"
        >
          <component :is="item.icon" :size="20" class="mb-1" aria-hidden="true" />
          <span class="text-[0.625rem] font-semibold">{{ item.label }}</span>
        </button>

        <slot name="center-action" />

        <button
          v-for="item in rightItems"
          :key="item.routeName"
          type="button"
          class="relative flex min-h-touch-target flex-1 flex-col items-center justify-center px-2 py-2 transition-colors"
          :class="
            isActive(item.routeName)
              ? 'text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          "
          :aria-current="isActive(item.routeName) ? 'page' : undefined"
          @click="navigate(item.routeName)"
        >
          <component :is="item.icon" :size="20" class="mb-1" aria-hidden="true" />
          <span class="text-[0.625rem] font-semibold">{{ item.label }}</span>
        </button>
      </div>
    </nav>
  </div>
</template>
