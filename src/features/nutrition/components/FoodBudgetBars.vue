<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { budgetSegments, DAILY_TARGETS, type MacroTotals } from '../domain'

/**
 * The day's four budgets, with what is already logged and what the basket would
 * add drawn as two segments of one bar.
 *
 * This is the sheet's answer to the only question staging raises — what does
 * committing this cost me? — which is why the staged segment is a different
 * colour rather than simply a longer bar.
 */
const { logged, staged } = defineProps<{
  logged: MacroTotals
  staged: MacroTotals
}>()

const { t, n } = useI18n()

const bars = computed(() =>
  (
    [
      { key: 'calories', label: t('dashboard.macros.calories'), fill: 'bg-primary' },
      { key: 'protein', label: t('dashboard.macros.protein'), fill: 'bg-protein' },
      { key: 'fat', label: t('dashboard.macros.fat'), fill: 'bg-fat' },
      { key: 'carbs', label: t('dashboard.macros.carbs'), fill: 'bg-carbs' },
    ] as const
  ).map((macro) => ({
    ...macro,
    total: n(Math.round(logged[macro.key] + staged[macro.key])),
    target: n(DAILY_TARGETS[macro.key]),
    segments: budgetSegments(logged[macro.key], staged[macro.key], DAILY_TARGETS[macro.key]),
  })),
)
</script>

<template>
  <ul class="grid grid-cols-4 gap-2">
    <li v-for="bar in bars" :key="bar.key">
      <p class="text-[0.55rem] font-bold uppercase tracking-wide text-muted-foreground">
        {{ bar.label }}
      </p>
      <p
        class="text-[0.68rem] font-bold tabular-nums"
        :class="bar.segments.over && 'text-destructive'"
      >
        {{ bar.total }}<span class="text-muted-foreground">/{{ bar.target }}</span>
      </p>
      <div class="relative mt-1 flex h-1.5 overflow-hidden rounded-full bg-muted">
        <div class="h-full" :class="bar.fill" :style="{ width: `${bar.segments.loggedPct}%` }" />
        <!-- The staged segment reads as provisional on purpose: striped and
             half-opacity, so a glance separates "eaten" from "about to be". -->
        <div
          class="h-full opacity-45 [background-image:repeating-linear-gradient(45deg,transparent,transparent_2px,rgb(255_255_255/0.5)_2px,rgb(255_255_255/0.5)_4px)]"
          :class="bar.fill"
          :style="{ width: `${bar.segments.stagedPct}%` }"
        />
        <span
          v-if="bar.segments.over"
          aria-hidden="true"
          class="absolute inset-y-0 w-px bg-foreground"
          :style="{ left: `${bar.segments.tickPct}%` }"
        />
      </div>
    </li>
  </ul>
</template>
