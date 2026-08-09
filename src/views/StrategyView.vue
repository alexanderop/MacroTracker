<script setup lang="ts">
import { AsyncResult, useAtomValue } from '@effect/atom-vue'
import { Check, Dumbbell, Footprints, Pencil, Plus, RotateCw, Salad } from '@lucide/vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { foodEntriesAtom } from '@/features/nutrition/atoms'
import { DAILY_TARGETS, dailyTotals, loggedDays, percent } from '@/features/nutrition/domain'

const { t, locale } = useI18n()
const result = useAtomValue(() => foodEntriesAtom)
const entries = computed(() => AsyncResult.getOrElse(result.value, () => []))
const series = computed(() => dailyTotals(entries.value, Date.now()))
const trackedDays = computed(() => loggedDays(series.value).length)
const readiness = computed(() => percent(trackedDays.value, series.value.length))

// One formatter per locale rather than one per day: the constructor is the
// expensive half of `Intl.DateTimeFormat`, `format` is cheap.
const week = computed(() => {
  const weekday = new Intl.DateTimeFormat(locale.value, { weekday: 'narrow' })
  return series.value.map((day) => ({ ...day, label: weekday.format(day.day) }))
})
</script>

<template>
  <div class="mf-page gap-4">
    <header class="pt-1">
      <h1 class="mf-display text-[1.8rem] uppercase">{{ t('strategy.title') }}</h1>
      <div class="mt-3 flex flex-wrap gap-2">
        <span class="mf-chip"><Plus :size="12" aria-hidden="true" /> New Goal</span>
        <span class="mf-chip"><Pencil :size="12" aria-hidden="true" /> Edit Goal</span>
        <span class="mf-chip"><RotateCw :size="12" aria-hidden="true" /> New Program</span>
      </div>
    </header>

    <section class="flex flex-col items-center py-4 text-center">
      <div
        class="flex size-40 flex-col items-center justify-center rounded-full bg-foreground text-background shadow-[0_14px_40px_rgb(0_0_0/0.28)]"
      >
        <strong class="mf-display text-2xl">Check In</strong>
        <span class="mt-0.5 text-xs font-semibold opacity-60">
          {{ readiness === 100 ? "it's time" : `${trackedDays}/${week.length} days` }}
        </span>
      </div>
      <p class="mt-4 max-w-xs text-xs leading-relaxed text-muted-foreground">
        {{ t('strategy.checkIn.body') }}
      </p>
    </section>

    <div class="border-t mf-hairline" />

    <section>
      <h2 class="mb-3 text-base font-black">In Progress</h2>
      <div class="mf-panel">
        <div class="flex items-center justify-between border-b mf-hairline px-3.5 py-3">
          <div>
            <p class="text-sm font-bold">Coached Program</p>
            <p class="mt-0.5 text-[0.65rem] text-muted-foreground">
              Sustainable cut · weekly targets
            </p>
          </div>
          <span class="rounded-full bg-success/15 px-2 py-1 text-[0.6rem] font-bold text-success"
            >ACTIVE</span
          >
        </div>
        <!-- An unlogged day renders as a dash rather than falling back to the
             target: this is the screen that judges adherence, and printing the
             goal in the same style as a real reading would report a perfect
             week to someone who logged nothing. -->
        <div class="grid grid-cols-7 gap-1.5 px-3 py-3">
          <div v-for="day in week" :key="day.day" class="text-center">
            <p class="mb-1.5 text-[0.58rem] font-bold text-muted-foreground">{{ day.label }}</p>
            <div
              class="rounded px-0.5 py-1 text-[0.5rem] font-black"
              :class="
                day.calories > 0 ? 'bg-weight text-background' : 'bg-muted text-muted-foreground'
              "
            >
              {{ day.calories || '—' }}
            </div>
            <div
              class="mt-1 rounded px-0.5 py-1 text-[0.5rem] font-black"
              :class="
                day.calories > 0
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground'
              "
            >
              {{ day.calories > 0 ? `${day.protein} P` : '—' }}
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="mf-panel">
      <div class="flex items-center justify-between border-b mf-hairline px-3.5 py-3">
        <div>
          <p class="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            {{ t('strategy.plan.eyebrow') }}
          </p>
          <h2 class="mt-0.5 text-base font-black">{{ t('strategy.plan.title') }}</h2>
        </div>
        <span class="text-xs font-bold text-success">{{ t('strategy.plan.active') }}</span>
      </div>
      <div class="grid grid-cols-4 divide-x divide-border text-center">
        <div class="px-1 py-3">
          <strong class="block text-sm tabular-nums">{{ DAILY_TARGETS.calories }}</strong>
          <span class="text-[0.55rem] text-muted-foreground">KCAL</span>
        </div>
        <div class="px-1 py-3">
          <strong class="block text-sm tabular-nums">{{ DAILY_TARGETS.protein }}g</strong>
          <span class="text-[0.55rem] text-muted-foreground">PROTEIN</span>
        </div>
        <div class="px-1 py-3">
          <strong class="block text-sm tabular-nums">{{ DAILY_TARGETS.fibre }}g</strong>
          <span class="text-[0.55rem] text-muted-foreground">FIBRE</span>
        </div>
        <div class="px-1 py-3">
          <strong class="block text-sm tabular-nums"
            >{{ (DAILY_TARGETS.steps / 1000).toFixed(0) }}k</strong
          >
          <span class="text-[0.55rem] text-muted-foreground">STEPS</span>
        </div>
      </div>
    </section>

    <section>
      <h2 class="mb-3 text-base font-black">{{ t('strategy.habits.title') }}</h2>
      <div class="mf-panel divide-y divide-border">
        <div class="flex items-center gap-3 px-3.5 py-3">
          <Salad :size="17" class="text-protein" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <p class="text-sm font-bold">{{ t('strategy.habits.log') }}</p>
            <p class="text-[0.65rem] text-muted-foreground">{{ t('strategy.habits.logBody') }}</p>
          </div>
          <Check :size="16" class="text-success" aria-hidden="true" />
        </div>
        <div class="flex items-center gap-3 px-3.5 py-3">
          <Dumbbell :size="17" class="text-carbs" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <p class="text-sm font-bold">{{ t('strategy.habits.strength') }}</p>
            <p class="text-[0.65rem] text-muted-foreground">
              {{ t('strategy.habits.strengthBody') }}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-3 px-3.5 py-3">
          <Footprints :size="17" class="text-fat" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <p class="text-sm font-bold">{{ t('strategy.habits.steps') }}</p>
            <p class="text-[0.65rem] text-muted-foreground">{{ t('strategy.habits.stepsBody') }}</p>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
