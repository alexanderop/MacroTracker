<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { MacroRates } from '@/db'
import { scaleMacros } from '../staging'

/**
 * One tappable search result.
 *
 * Shared by the library list and the online list so that both read identically
 * at arm's length: where a hit came from changes what committing it writes, not
 * what it looks like. The one visible difference is the section it sits under.
 */
const { per100g, grams, brand } = defineProps<{
  name: string
  brand: string | null
  /** The portion the macros below are shown for. */
  grams: number
  per100g: MacroRates
}>()
const emit = defineEmits<{ stage: [] }>()

const { t, n } = useI18n()

/** "240 kcal · P 44 · F 1 · C 14" — one line, scannable without stopping. */
const macroLine = computed(() => {
  const serving = scaleMacros(per100g, grams)
  const round = (value: number): string => n(Math.round(value))
  return [
    `${round(serving.calories)} ${t('nutrition.units.calories')}`,
    `${t('nutrition.short.protein')} ${round(serving.protein)}`,
    `${t('nutrition.short.fat')} ${round(serving.fat)}`,
    `${t('nutrition.short.carbs')} ${round(serving.carbs)}`,
  ].join(' · ')
})

const servingLine = computed(() => {
  const serving = t('nutrition.sheet.perServing', { grams: n(Math.round(grams)) })
  return brand === null ? serving : `${serving} · ${brand}`
})
</script>

<template>
  <li class="flex items-center gap-3 border-b mf-hairline px-4 py-2.5 last:border-b-0">
    <div class="min-w-0 flex-1">
      <p class="truncate text-sm font-semibold">{{ name }}</p>
      <p class="truncate text-[0.68rem] tabular-nums text-muted-foreground">{{ macroLine }}</p>
      <p class="truncate text-[0.68rem] text-muted-foreground">{{ servingLine }}</p>
    </div>
    <button
      type="button"
      class="flex size-10 shrink-0 items-center justify-center rounded-full border border-border transition-colors hover:bg-foreground hover:text-background"
      :aria-label="t('nutrition.sheet.stage', { name })"
      @click="emit('stage')"
    >
      <Plus :size="16" aria-hidden="true" />
    </button>
  </li>
</template>
