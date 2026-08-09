<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { computed, defineAsyncComponent } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView } from 'vue-router'
import AppShell from '@/components/AppShell.vue'
import PwaInstallPrompt from '@/components/PwaInstallPrompt.vue'
import PwaUpdatePrompt from '@/components/PwaUpdatePrompt.vue'
import ToastViewport from '@/components/ToastViewport.vue'
import { useKeyboardInset } from '@/composables/useKeyboardInset'
import { useLocale } from '@/composables/useLocale'
import { useTheme } from '@/composables/useTheme'
import { NAV_ITEMS } from '@/router/navigation'
import { useQuickAddStore } from '@/stores/quickAdd'
import type { NavItem } from '@/types/navigation'

// Loaded on first use so the food-logging machinery — four panels, the search
// debounce, the food library atom — stays off the startup path.
const FoodLogSheet = defineAsyncComponent(
  () => import('@/features/nutrition/components/FoodLogSheet.vue'),
)

const { t } = useI18n()

useTheme()
useLocale()
useKeyboardInset()

const quickAdd = useQuickAddStore()

const navItems = computed<Array<NavItem>>(() =>
  NAV_ITEMS.map((item) => ({
    routeName: item.routeName,
    icon: item.icon,
    label: t(item.labelKey),
  })),
)
</script>

<template>
  <div data-testid="app" class="h-full">
    <AppShell :items="navItems">
      <RouterView />

      <template #center-action>
        <button
          type="button"
          class="flex flex-1 flex-col items-center justify-center px-2 py-2"
          :aria-label="t('quickAdd.open')"
          @click="quickAdd.open()"
        >
          <span
            class="flex size-11 items-center justify-center rounded-full bg-foreground text-background shadow-[0_3px_14px_rgb(0_0_0/0.28)] transition-transform active:scale-95"
          >
            <Plus :size="23" stroke-width="2.5" aria-hidden="true" />
          </span>
        </button>
      </template>
    </AppShell>

    <FoodLogSheet
      v-if="quickAdd.hasOpened"
      v-model:open="quickAdd.isOpen"
      :initial-meal="quickAdd.initialMeal"
      :initial-tab="quickAdd.initialTab"
    />
    <PwaUpdatePrompt />
    <PwaInstallPrompt />
    <ToastViewport />
  </div>
</template>
